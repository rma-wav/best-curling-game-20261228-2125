// Boot + fixed-step loop. ?seed= replays a match, ?shot=cover|aim|takeout|end stages a
// still frame for screenshots, ?difficulty=1|2|3 picks the AI skip.
import { FIELD, STEP } from './config.js';
import { PHASE, World } from './world.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') ?? 'aurora-1';
const difficulty = Math.max(0, Math.min(2, (Number(params.get('difficulty')) || 2) - 1));
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const world = new World(seed, difficulty);
const input = new Input(canvas);
const audio = new AudioEngine();
const ui = { paused: false, muted: false };

function resize() {
  const scale = Math.min(innerWidth / FIELD.width, innerHeight / FIELD.height);
  canvas.width = Math.round(FIELD.width * scale * devicePixelRatio);
  canvas.height = Math.round(FIELD.height * scale * devicePixelRatio);
  canvas.style.width = `${FIELD.width * scale}px`;
  canvas.style.height = `${FIELD.height * scale}px`;
}
addEventListener('resize', resize);
resize();

if (shot) {
  stageShot(shot, world);
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  draw(ctx, world, ui);
  // One still frame is the whole point of shot mode; still expose the world for checks.
  window.__curling = { world };
} else {
  let last = performance.now(), acc = 0, lastPhase = world.phase, lastHitAt = -1;
  const frame = (now) => {
    requestAnimationFrame(frame);
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    handleActions();
    while (acc >= STEP) {
      acc -= STEP;
      if (!ui.paused && world.phase !== PHASE.TITLE) {
        if (world.phase === PHASE.AIM) {
          const [dAim, dPower] = input.heldAdjust(STEP);
          if (dAim || dPower) world.adjustAim(dAim, dPower, 0);
          else world.aim = input.mouseAim();
        }
        world.step(STEP, { sweep: input.sweeping });
      }
    }
    // Sound follows the delivered stone; clicks and chimes fire on events.
    const s = world.deliveredStone;
    audio.update(s && s.moving ? Math.hypot(s.vx, s.vy) : 0, world.sweeping);
    if (world.lastHit && world.lastHit.at !== lastHitAt) {
      lastHitAt = world.lastHit.at;
      audio.click(world.lastHit.force);
    }
    if (world.phase !== lastPhase) {
      if (world.phase === PHASE.END) audio.chime(world.banner.startsWith('RED'));
      if (world.phase === PHASE.OVER) audio.chime(world.score[0] > world.score[1]);
      lastPhase = world.phase;
      status.textContent = `${world.message} End ${world.end}, score ${world.score[0]} to ${world.score[1]}.`;
    }
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
    draw(ctx, world, ui);
    input.clearPressed();
  };
  requestAnimationFrame(frame);
  window.__curling = { world };
}

function handleActions() {
  if (input.take('mute')) ui.muted = audio.toggleMute();
  if (input.take('pause')) ui.paused = !ui.paused;
  if (input.take('restart')) { world.reset(); world.phase = PHASE.AIM; world.beginThrow(); ui.paused = false; }
  for (let d = 1; d <= 3; d++) {
    if (input.take('difficulty' + d) && world.phase === PHASE.TITLE) world.difficulty = d - 1;
  }
  if (world.phase === PHASE.AIM) {
    if (input.take('spin-')) world.adjustAim(0, 0, -0.5);
    if (input.take('spin+')) world.adjustAim(0, 0, 0.5);
    if (input.take('power+')) world.adjustAim(0, 8, 0);
    if (input.take('power-')) world.adjustAim(0, -8, 0);
  }
  if (input.take('deliver')) {
    audio.ensure();
    if (world.phase === PHASE.TITLE) {
      world.phase = PHASE.AIM;
      world.beginThrow();
    } else if (world.phase === PHASE.AIM && !ui.paused) {
      world.deliver({ aim: world.aim, power: world.power, spin: world.spin });
    } else if (world.phase === PHASE.OVER) {
      world.reset();
      world.phase = PHASE.AIM;
      world.beginThrow();
    }
  }
}
