// Match state machine: title -> aim -> sliding -> (next throw | end banner) -> game over.
// Owns stones, score, hammer, throw order, brush trail and particles. Rendering and input
// read this state; they never mutate rules directly.
import { MATCH, SHEET, TEAMS, THROW } from './config.js';
import { distToButton, releaseVelocity, scoreEnd, stepStones } from './physics.js';
import { planThrow } from './ai.js';
import { makeRng } from './random.js';

export const PHASE = { TITLE: 'title', AIM: 'aim', AI_AIM: 'ai-aim', SLIDING: 'sliding', END: 'end', OVER: 'over' };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class World {
  constructor(seed, difficulty = 1) {
    this.seed = seed;
    this.difficulty = difficulty;
    this.reset();
  }

  reset() {
    this.rng = makeRng(this.seed);
    this.phase = PHASE.TITLE;
    this.end = 1;
    this.endsTotal = MATCH.ends;
    this.stonesPerEnd = MATCH.stonesPerEnd;
    this.score = [0, 0];
    this.endScores = [];
    this.hammer = 0; // player throws last in end 1
    this.banner = '';
    this.bannerSub = '';
    this.message = '';
    this.time = 0;
    this.startEnd();
  }

  /** Team to throw next: the non-hammer team leads, then they alternate. */
  get turnTeam() { return this.throwIndex % 2 === 0 ? 1 - this.hammer : this.hammer; }
  get stonesLeft() {
    const thrownBy = [0, 0];
    for (let i = 0; i < this.throwIndex; i++) thrownBy[i % 2 === 0 ? 1 - this.hammer : this.hammer]++;
    return [this.stonesPerEnd - thrownBy[0], this.stonesPerEnd - thrownBy[1]];
  }

  startEnd() {
    this.stones = [];
    this.throwIndex = 0;
    this.trail = [];
    this.particles = [];
    this.sweeping = false;
    this.aim = 0;
    this.power = THROW.drawPower;
    this.spin = 1;
    this.aiPlan = null;
    this.phaseTimer = 0;
    this.beginThrow();
  }

  beginThrow() {
    this.trail = [];
    this.sweeping = false;
    if (this.turnTeam === 0) {
      this.phase = PHASE.AIM;
      this.message = this.throwIndex === this.stonesPerEnd * 2 - 1 && this.hammer === 0
        ? 'LAST STONE — HAMMER IN HAND' : 'YOUR STONE — AIM, THEN DELIVER';
    } else {
      this.aiPlan = planThrow(this, this.difficulty);
      this.phase = PHASE.AI_AIM;
      this.phaseTimer = 1.15;
      this.message = `AURORA AI CALLS: ${this.aiPlan.label}`;
    }
  }

  /** Deliver the current throw (player spec from input, AI spec from its plan). */
  deliver(spec) {
    const { vx, vy } = releaseVelocity(spec.aim, spec.power);
    const stone = {
      x: SHEET.hackX, y: SHEET.centreY, vx, vy, spin: spec.spin,
      team: this.turnTeam, moving: true, delivered: true, angle: 0, out: false,
    };
    for (const s of this.stones) s.delivered = false;
    this.stones.push(stone);
    this.deliveredStone = stone;
    this.sweeping = false;
    this.aiSweeps = spec.sweep === true;
    this.phase = PHASE.SLIDING;
    this.message = this.turnTeam === 0 ? 'SWEEP! HOLD SPACE / MOUSE' : 'AURORA STONE AWAY…';
    return stone;
  }

  /** One fixed step. `input.sweep` is the player's broom; the AI sweeps its own stone. */
  step(dt, input = {}) {
    this.time += dt;
    this.updateParticles(dt);
    if (this.phase === PHASE.AI_AIM) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.deliver(this.aiPlan);
      return;
    }
    if (this.phase === PHASE.END) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.nextEnd();
      return;
    }
    if (this.phase !== PHASE.SLIDING) return;
    const playerStone = this.deliveredStone && this.deliveredStone.team === 0;
    this.sweeping = playerStone ? input.sweep === true
      : (this.aiSweeps && this.deliveredStone.moving && this.deliveredStone.x < SHEET.hogFarX - 100);
    const events = [];
    const moving = stepStones(this.stones, dt, this.sweeping, events);
    for (const e of events) {
      if (e.type === 'hit') {
        this.lastHit = { ...e, at: this.time };
        this.spray(e.x, e.y, Math.min(26, 6 + e.force * 0.08), '#ffffff');
      }
    }
    if (this.deliveredStone && this.deliveredStone.moving) {
      this.trail.push({ x: this.deliveredStone.x, y: this.deliveredStone.y, swept: this.sweeping, at: this.time });
      if (this.trail.length > 900) this.trail.shift();
      if (this.sweeping) this.spray(this.deliveredStone.x + 14, this.deliveredStone.y, 2, '#dff2ff');
    }
    if (!moving) this.finishThrow();
  }

  finishThrow() {
    // Hog-line rule, simplified: a delivered stone that never reached the far hog line
    // and touched nothing is removed.
    const s = this.deliveredStone;
    if (s && !s.out && s.x < SHEET.hogFarX && !this.stones.some((o) => o !== s && !o.out)) {
      // (only enforced when the sheet was empty — a guard must cross the hog line)
      s.out = true;
      this.message = 'HOGGED — STONE REMOVED';
    }
    for (const o of this.stones) if (o.x - 16 > SHEET.backX) o.out = true; // past the back line
    this.stones = this.stones.filter((o) => !o.out);
    for (const o of this.stones) { o.moving = false; o.delivered = false; }
    this.sweeping = false;
    this.throwIndex++;
    if (this.throwIndex >= this.stonesPerEnd * 2) this.finishEnd();
    else this.beginThrow();
  }

  finishEnd() {
    const result = scoreEnd(this.stones);
    this.endScores.push(result.team === -1 ? [0, 0] : result.team === 0 ? [result.points, 0] : [0, result.points]);
    if (result.team !== -1) this.score[result.team] += result.points;
    const steal = result.team !== -1 && result.team !== this.hammer;
    if (result.team === -1) {
      this.banner = `END ${this.end} — BLANKED`;
      this.bannerSub = `${TEAMS[this.hammer].name} KEEPS THE HAMMER`;
    } else {
      this.banner = `${TEAMS[result.team].short} SCORES ${result.points}${steal ? ' — A STEAL!' : ''}`;
      this.bannerSub = `END ${this.end} OF ${this.endsTotal} · ${TEAMS[0].short} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].short}`;
      this.hammer = 1 - result.team; // scored team gives up the hammer
    }
    this.counting = result.counting;
    this.phase = PHASE.END;
    this.phaseTimer = 3.2;
  }

  nextEnd() {
    if (this.end >= this.endsTotal) {
      if (this.score[0] === this.score[1] && MATCH.extraEndOnTie) {
        this.endsTotal++;
        this.banner = 'TIED — EXTRA END!';
        this.bannerSub = 'WINNER TAKES THE AURORA CUP';
        this.end++;
        this.startEnd();
        return;
      }
      this.phase = PHASE.OVER;
      const won = this.score[0] > this.score[1];
      this.banner = won ? 'YOU WIN THE AURORA CUP!' : 'AURORA AI TAKES THE CUP';
      this.bannerSub = `FINAL · ${TEAMS[0].short} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].short} · PRESS R TO PLAY AGAIN`;
      return;
    }
    this.end++;
    this.startEnd();
  }

  spray(x, y, count, colour) {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2), v = this.rng.range(20, 130);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: this.rng.range(0.3, 0.8), colour });
    }
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  updateParticles(dt) {
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Player aim adjustments from input, clamped to legal ranges. */
  adjustAim(dAim, dPower, dSpin) {
    this.aim = clamp(this.aim + dAim, -THROW.maxAim, THROW.maxAim);
    this.power = clamp(this.power + dPower, THROW.minPower, THROW.maxPower);
    this.spin = clamp(Math.round((this.spin + dSpin) * 2) / 2, -THROW.maxSpin, THROW.maxSpin);
  }

  /** Live "who is counting" for the HUD. */
  countingNow() {
    const r = scoreEnd(this.stones.filter((s) => !s.out));
    return r;
  }

  closestStone() {
    const live = this.stones.filter((s) => !s.out);
    if (!live.length) return null;
    return live.reduce((a, b) => (distToButton(a) < distToButton(b) ? a : b));
  }
}
