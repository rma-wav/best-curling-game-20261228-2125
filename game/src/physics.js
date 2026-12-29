// Ice physics: friction, curl, sweeping and elastic stone collisions.
// Pure functions over plain stone objects {x,y,vx,vy,spin,team,moving} so the same code
// runs in the browser, in the AI's shot planner and in the headless tests.
import { ICE, SHEET, STONE_R } from './config.js';

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const distToButton = (s) => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
export const inHouse = (s) => distToButton(s) <= SHEET.rings[0] + STONE_R;

/** Release velocity for a throw: aim angle (rad, 0 = straight at the house) and power. */
export function releaseVelocity(aim, power) {
  return { vx: Math.cos(aim) * power, vy: Math.sin(aim) * power };
}

/** Power that stops a stone after travelling `distance` px, unswept. v = sqrt(2 a d). */
export function powerForDistance(distance) {
  return Math.sqrt(2 * ICE.friction * Math.max(0, distance));
}

/**
 * Advance every moving stone by dt. `sweeping` applies to the delivered stone only
 * (the one the sweepers run with); `events` collects {type:'hit', force, x, y}.
 * Returns true while anything is still moving.
 */
export function stepStones(stones, dt, sweeping, events) {
  let anyMoving = false;
  for (const s of stones) {
    if (!s.moving) continue;
    const speed = speedOf(s);
    if (speed < ICE.stopSpeed) { s.moving = false; s.vx = 0; s.vy = 0; continue; }
    anyMoving = true;
    const isDelivered = s.delivered === true;
    const swept = sweeping && isDelivered;
    // Curl: sideways acceleration perpendicular to travel, stronger as speed falls.
    const curlScale = Math.min(1, 150 / Math.max(speed, 40));
    const curl = s.spin * ICE.curlAccel * curlScale * (swept ? ICE.sweptCurl : 1);
    const px = -s.vy / speed, py = s.vx / speed; // left-hand perpendicular
    s.vx += px * curl * dt;
    s.vy += py * curl * dt;
    // Friction opposes travel.
    const friction = ICE.friction * (swept ? ICE.sweptFriction : 1);
    const drop = Math.min(speed, friction * dt);
    s.vx -= (s.vx / speed) * drop;
    s.vy -= (s.vy / speed) * drop;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle = (s.angle ?? 0) + s.spin * dt * 0.9;
    // Side boards: a stone that leaves the sheet sideways is out of play.
    if (s.y < SHEET.top + STONE_R || s.y > SHEET.bottom - STONE_R) {
      if (speed > 60) { s.out = true; }
      s.y = Math.max(SHEET.top + STONE_R, Math.min(SHEET.bottom - STONE_R, s.y));
      s.vy = -s.vy * ICE.wallBounce;
    }
    if (s.x > SHEET.right - STONE_R) { s.out = true; s.moving = false; s.vx = 0; s.vy = 0; } // through the house and out
    if (s.x < SHEET.left + STONE_R) { s.x = SHEET.left + STONE_R; s.vx = -s.vx * ICE.wallBounce; }
  }
  collide(stones, events);
  return anyMoving || stones.some((s) => s.moving);
}

/** Equal-mass elastic collisions with a little energy loss; positional de-overlap. */
function collide(stones, events) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = (rel * (1 + ICE.restitution)) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = speedOf(a) >= ICE.stopSpeed;
      b.moving = speedOf(b) >= ICE.stopSpeed;
      // A struck stone takes some of the striker's rotation.
      b.spin = (b.spin ?? 0) * 0.4 + (a.spin ?? 0) * 0.25;
      if (events) events.push({ type: 'hit', force: rel, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
}

/**
 * Simulate a candidate throw on cloned stones until rest (no sweeping).
 * Used by the AI planner and the player's dotted aim preview. Returns final stones.
 */
export function simulateThrow(stones, throwSpec, maxSeconds = 14) {
  const clones = stones.map((s) => ({ ...s, moving: false, delivered: false }));
  const { vx, vy } = releaseVelocity(throwSpec.aim, throwSpec.power);
  const fresh = {
    x: SHEET.hackX, y: SHEET.centreY, vx, vy, spin: throwSpec.spin,
    team: throwSpec.team, moving: true, delivered: true, angle: 0,
  };
  clones.push(fresh);
  const dt = 1 / 120;
  for (let t = 0; t < maxSeconds; t += dt) {
    const sweeping = throwSpec.sweep === true && fresh.x < SHEET.hogFarX - 100;
    if (!stepStones(clones, dt, sweeping, null)) break;
  }
  return clones;
}

/** Score an end: the team with the closest stone counts every stone nearer than the
 *  opponent's closest. Returns {team, points} or {team:-1, points:0} for a blank. */
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.out && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length === 0) return { team: -1, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}
