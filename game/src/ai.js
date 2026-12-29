// The Aurora AI skip: reads the house, calls a shot (draw, guard, freeze, takeout,
// hit-and-roll, clear) and plans it by simulating candidate throws on the real physics,
// keeping the one whose resting position best matches the call. Difficulty is execution
// error plus how wide it searches, never different rules.
import { DIFFICULTY, SHEET, STONE_R, THROW } from './config.js';
import { distToButton, inHouse, powerForDistance, scoreEnd, simulateThrow } from './physics.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Where the AI wants its stone to finish, and how hard it may hit things getting there. */
export function callShot(state) {
  const me = 1, foe = 0;
  const live = state.stones.filter((s) => !s.out);
  const mine = live.filter((s) => s.team === me);
  const theirs = live.filter((s) => s.team === foe);
  const thrown = state.throwIndex; // 0-based within the end
  const lastStone = thrown === state.stonesPerEnd * 2 - 1;
  const standing = scoreEnd(live);
  const foeBest = theirs.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b))[0];
  const myBest = mine.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b))[0];

  // Last stone with the hammer: draw for the win if nothing counts against us.
  if (lastStone && state.hammer === me && (!foeBest || (myBest && distToButton(myBest) < distToButton(foeBest)))) {
    return { kind: 'draw', label: 'HAMMER DRAW', tx: SHEET.houseX, ty: SHEET.houseY, weight: 1 };
  }
  // Opponent counting and reachable: take it out (harder if it sits behind a guard).
  if (foeBest && standing.team === foe) {
    const guarded = live.some((s) => s !== foeBest && s.x < foeBest.x - STONE_R
      && Math.abs(s.y - foeBest.y) < STONE_R * 1.6 && s.x > SHEET.hogFarX - 60);
    if (!guarded || thrown >= 6) {
      return { kind: 'takeout', label: 'TAKEOUT', tx: foeBest.x, ty: foeBest.y, target: foeBest, weight: 1.55 };
    }
    return { kind: 'draw', label: 'DRAW AROUND', tx: SHEET.houseX - 18, ty: SHEET.houseY + (foeBest.y < SHEET.houseY ? 44 : -44), weight: 1 };
  }
  // Early in the end with nothing counting: put a guard up in front of the house.
  if (thrown < 4 && mine.length === 0 && theirs.length > 0) {
    return { kind: 'guard', label: 'CENTRE GUARD', tx: SHEET.hogFarX + 70, ty: SHEET.houseY + (state.rng.next() < 0.5 ? -26 : 26), weight: 1 };
  }
  // We count but it is exposed: freeze onto our own stone / tuck behind it.
  if (myBest && standing.team === me && thrown >= 4) {
    return { kind: 'freeze', label: 'FREEZE', tx: myBest.x - STONE_R * 2 - 2, ty: myBest.y, weight: 1 };
  }
  // Default: draw to the button, offset to the open side.
  const side = foeBest && foeBest.y < SHEET.houseY ? 30 : -30;
  return { kind: 'draw', label: 'DRAW TO THE BUTTON', tx: SHEET.houseX - 6, ty: SHEET.houseY + (mine.length ? side : 0), weight: 1 };
}

/** Plan the called shot: search aim/power/spin around the geometric solution, simulate
 *  each candidate on the real physics, keep the best resting outcome, then add the
 *  difficulty's execution error. */
export function planThrow(state, difficultyIndex) {
  const diff = DIFFICULTY[difficultyIndex];
  const call = callShot(state);
  const dx = call.tx - SHEET.hackX, dy = call.ty - SHEET.centreY;
  const baseAim = Math.atan2(dy, dx);
  const basePower = powerForDistance(Math.hypot(dx, dy)) * call.weight;
  const willSweep = state.rng.next() < diff.sweepSkill;
  let best = null;
  const spins = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
  for (const spin of spins) {
    for (let ai = -3; ai <= 3; ai++) {
      for (let pi = -2; pi <= 2; pi++) {
        const spec = {
          aim: baseAim + ai * 0.006 - spin * 0.008,
          power: clamp(basePower + pi * 7, THROW.minPower, THROW.maxPower),
          spin, team: 1, sweep: willSweep,
        };
        const result = simulateThrow(state.stones, spec);
        const fresh = result[result.length - 1];
        let cost = Math.hypot(fresh.x - call.tx, fresh.y - call.ty);
        if (call.kind === 'takeout') {
          const targetAfter = result.find((s) => Math.abs(s.x - call.target.x) < 1 && Math.abs(s.y - call.target.y) < 1);
          const moved = targetAfter ? 0 : 260; // target still sitting there = failed takeout
          const targetStone = result[state.stones.indexOf(call.target)];
          const knockedOut = !targetStone || targetStone.out || !inHouse(targetStone);
          cost = (knockedOut ? 0 : 300 + moved) + Math.hypot(fresh.x - SHEET.houseX, fresh.y - SHEET.houseY) * 0.4;
        }
        if (fresh.out) cost += 400;
        if (!best || cost < best.cost) best = { ...spec, cost };
      }
    }
  }
  // Execution error: this is the whole of the difficulty.
  best.aim += state.rng.gauss(diff.aimErr);
  best.power = clamp(best.power + state.rng.gauss(diff.powerErr), THROW.minPower, THROW.maxPower);
  best.label = call.label;
  best.kind = call.kind;
  best.sweep = willSweep;
  return best;
}
