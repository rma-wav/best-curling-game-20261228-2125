// Deterministic screenshot scenes behind ?shot=cover|aim|takeout|end. Each stages a real
// match position through the world's own state (stones, score, hammer, brush trail) and
// lets the normal renderer draw it — no compositing, same seed, same frame.
import { SHEET } from './config.js';
import { PHASE } from './world.js';

function stone(world, team, x, y, angle = 0.6) {
  const s = { x, y, vx: 0, vy: 0, spin: 0, team, moving: false, delivered: false, angle, out: false };
  world.stones.push(s);
  return s;
}
function trailTo(world, x, y, sweptFrom) {
  world.trail = [];
  for (let t = 0; t <= 1; t += 0.012) {
    const px = SHEET.hackX + (x - SHEET.hackX) * t;
    const py = SHEET.centreY + (y - SHEET.centreY) * t + Math.sin(t * Math.PI) * -34;
    world.trail.push({ x: px, y: py, swept: px > sweptFrom, at: t });
  }
}

/** A crowded house late in end 3: red counting two, gold guard up, red stone sliding
 *  in with the sweepers on it and a bright brush trail behind. This is the cover. */
function cover(world) {
  world.end = 3; world.score = [3, 2]; world.hammer = 0; world.throwIndex = 9;
  stone(world, 1, SHEET.houseX - 148, SHEET.houseY - 30, 0.4);       // gold guard
  stone(world, 0, SHEET.houseX - 14, SHEET.houseY + 16, 1.1);        // red counting
  stone(world, 1, SHEET.houseX + 44, SHEET.houseY - 38, 2.0);        // gold in the 8ft
  stone(world, 0, SHEET.houseX + 30, SHEET.houseY + 52, 0.2);        // red second counter
  stone(world, 1, SHEET.houseX - 70, SHEET.houseY + 66, 1.6);        // gold biting
  const sliding = stone(world, 0, SHEET.houseX - 205, SHEET.houseY - 58, 0.9);
  sliding.moving = true; sliding.delivered = true; sliding.vx = 120; sliding.vy = 26; sliding.spin = 1;
  world.deliveredStone = sliding;
  world.sweeping = true;
  world.phase = PHASE.SLIDING;
  world.message = 'SWEEP! HOLD SPACE / MOUSE';
  trailTo(world, sliding.x, sliding.y, 560);
  world.spray(sliding.x + 16, sliding.y, 22, '#dff2ff');
}

/** The aiming moment: dotted curl path, ghost stone on the button, weight meter set. */
function aim(world) {
  world.end = 2; world.score = [1, 1]; world.hammer = 1; world.throwIndex = 4;
  stone(world, 1, SHEET.houseX - 8, SHEET.houseY - 20, 1.4);
  stone(world, 0, SHEET.houseX - 128, SHEET.houseY + 44, 0.3);
  stone(world, 1, SHEET.houseX + 58, SHEET.houseY + 30, 2.4);
  world.aim = -0.028; world.power = 358; world.spin = 1.5;
  world.phase = PHASE.AIM;
  world.message = 'YOUR STONE — AIM, THEN DELIVER';
}

/** Takeout weight: red stone arriving at the gold counter, ice spraying. */
function takeout(world) {
  world.end = 4; world.score = [4, 3]; world.hammer = 1; world.throwIndex = 7;
  stone(world, 1, SHEET.houseX - 4, SHEET.houseY + 6, 0.8);
  stone(world, 0, SHEET.houseX + 66, SHEET.houseY - 54, 1.9);
  stone(world, 1, SHEET.houseX - 160, SHEET.houseY + 20, 0.1);
  const striker = stone(world, 0, SHEET.houseX - 46, SHEET.houseY + 2, 1.2);
  striker.moving = true; striker.delivered = true; striker.vx = 210; striker.vy = 8; striker.spin = 0.5;
  world.deliveredStone = striker;
  world.sweeping = true;
  world.phase = PHASE.SLIDING;
  world.message = 'TAKEOUT WEIGHT — SWEEP!';
  trailTo(world, striker.x, striker.y, 700);
  world.spray(striker.x + 20, striker.y, 30, '#ffffff');
}

/** End banner over the final house: a steal of two. */
function end(world) {
  world.end = 4; world.score = [5, 3]; world.hammer = 0; world.throwIndex = 12;
  stone(world, 0, SHEET.houseX - 10, SHEET.houseY + 8, 0.7);
  stone(world, 0, SHEET.houseX + 34, SHEET.houseY - 26, 1.8);
  stone(world, 1, SHEET.houseX - 58, SHEET.houseY - 44, 0.2);
  stone(world, 1, SHEET.houseX + 74, SHEET.houseY + 40, 2.6);
  stone(world, 0, SHEET.houseX - 138, SHEET.houseY - 18, 1.0);
  world.counting = world.stones.slice(0, 2);
  world.banner = 'RED SCORES 2 — A STEAL!';
  world.bannerSub = 'END 4 OF 4 · RED 5 — 3 GOLD';
  world.phase = PHASE.END;
  world.message = '';
}

export function stageShot(name, world) {
  world.reset();
  world.time = 12.4; // fixed animation phase
  ({ cover, aim, takeout, end }[name] ?? cover)(world);
  return world;
}
