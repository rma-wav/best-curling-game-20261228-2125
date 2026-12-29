// All drawing: arena, sheet, house, stones, brooms, brush trail, HUD scoreboard.
// Everything is code-drawn on one canvas; no images, no fonts beyond system-ui.
import { FIELD, FONT, MATCH, PALETTE, SHEET, STONE_R, TEAMS, THROW } from './config.js';
import { PHASE } from './world.js';
import { distToButton, releaseVelocity, stepStones } from './physics.js';
import { makeRng } from './random.js';

const pebble = makeRng('pebbled-ice');
const SPECKS = Array.from({ length: 900 }, () => ({
  x: SHEET.left + pebble.next() * (SHEET.right - SHEET.left),
  y: SHEET.top + pebble.next() * (SHEET.bottom - SHEET.top),
  r: 0.6 + pebble.next() * 1.5, a: 0.05 + pebble.next() * 0.12,
}));
const CROWD = Array.from({ length: 260 }, (_, i) => {
  const rng = makeRng('crowd' + i);
  return { x: rng.next() * FIELD.width, y: 104 + rng.next() * 10, c: ['#3d4a86', '#5b6bb3', '#8b4a5a', '#4a7a6b', '#c9b458'][i % 5] };
});

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, colour, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function draw(ctx, world, ui) {
  drawArena(ctx, world);
  drawSheet(ctx, world);
  drawTrail(ctx, world);
  if (world.phase === PHASE.AIM) drawAim(ctx, world);
  if (world.phase === PHASE.AI_AIM && world.aiPlan) drawAiAim(ctx, world);
  for (const s of world.stones) if (!s.out) drawStone(ctx, s, world);
  drawPeople(ctx, world);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world);
  drawBottomBar(ctx, world, ui);
  if (world.phase === PHASE.TITLE) drawTitle(ctx, world);
  if (world.phase === PHASE.END || world.phase === PHASE.OVER) drawBanner(ctx, world);
  if (ui.paused) drawBannerText(ctx, 'PAUSED', 'PRESS P TO RESUME');
}

function drawArena(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, PALETTE.arena2); g.addColorStop(0.5, PALETTE.arena); g.addColorStop(1, '#070b1e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Aurora ribbons over the arena roof — the club's namesake.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 16) {
      const y = 96 + band * 7 + Math.sin(x / 190 + band * 1.7 + world.time * 0.25) * 6;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['rgba(84,255,190,0.20)', 'rgba(96,200,255,0.16)', 'rgba(190,120,255,0.12)'][band];
    ctx.lineWidth = 5 - band; ctx.stroke();
  }
  for (const c of CROWD) { ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, c.y, 2.4, 0, 7); ctx.fill(); }
  // Floodlight glows.
  for (const x of [120, 640, 1160]) {
    const glow = ctx.createRadialGradient(x, 108, 4, x, 108, 190);
    glow.addColorStop(0, 'rgba(190,225,255,0.20)'); glow.addColorStop(1, 'rgba(190,225,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(x - 190, 0, 380, 320);
  }
}

function drawSheet(ctx, world) {
  const { left, right, top, bottom } = SHEET;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#f4f9ff'); ice.addColorStop(0.55, PALETTE.ice); ice.addColorStop(1, '#dfeaf7');
  ctx.fillStyle = ice;
  rr(ctx, left, top, right - left, bottom - top, 18); ctx.fill();
  ctx.restore();
  ctx.save();
  rr(ctx, left, top, right - left, bottom - top, 18); ctx.clip();
  for (const s of SPECKS) {
    ctx.fillStyle = `rgba(120,160,205,${s.a})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
  }
  // Faint skate/sweep lanes along the sheet.
  ctx.strokeStyle = 'rgba(140,175,220,0.16)'; ctx.lineWidth = 22;
  for (const y of [250, 365, 480]) { ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); }
  // Centre line and tee line.
  ctx.strokeStyle = PALETTE.line; ctx.lineWidth = 2;
  line(ctx, left, SHEET.centreY, right, SHEET.centreY);
  line(ctx, SHEET.teeX, top, SHEET.teeX, bottom);
  // Hog lines (thick red) and back line.
  ctx.fillStyle = 'rgba(217,38,50,0.85)';
  ctx.fillRect(SHEET.hogNearX - 5, top, 10, bottom - top);
  ctx.fillRect(SHEET.hogFarX - 5, top, 10, bottom - top);
  ctx.fillStyle = 'rgba(36,86,166,0.7)';
  ctx.fillRect(SHEET.backX - 3, top, 6, bottom - top);
  text(ctx, 'HOG', SHEET.hogFarX, top + 16, 13, 'rgba(143,20,32,0.8)', 'center', 800);
  // The house: 12ft blue, 8ft white, 4ft red, button white.
  const ringColours = [PALETTE.ringBlue, '#ffffff', PALETTE.ringRed, '#ffffff'];
  SHEET.rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, r, 0, 7);
    ctx.fillStyle = ringColours[i]; ctx.fill();
    ctx.strokeStyle = 'rgba(16,24,46,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, 5, 0, 7);
  ctx.fillStyle = PALETTE.ink; ctx.fill();
  // Hack at the delivery end.
  ctx.fillStyle = '#33415e';
  rr(ctx, SHEET.hackX - 26, SHEET.centreY - 30, 12, 60, 4); ctx.fill();
  text(ctx, 'HACK', SHEET.hackX - 20, SHEET.centreY + 52, 12, 'rgba(51,65,94,0.75)', 'center', 800);
  // Club crest watermark frozen into the ice at centre sheet.
  ctx.save(); ctx.translate(578, SHEET.centreY); ctx.rotate(-Math.PI / 2);
  text(ctx, 'AURORA', 0, 0, 54, 'rgba(36,86,166,0.13)', 'center', 900);
  ctx.restore();
  text(ctx, '12 FT', SHEET.houseX, SHEET.houseY - SHEET.rings[0] + 14, 12, 'rgba(255,255,255,0.85)', 'center', 800);
  text(ctx, 'BUTTON', SHEET.houseX, SHEET.houseY + 42, 11, 'rgba(143,20,32,0.75)', 'center', 800);
  ctx.restore();
  ctx.strokeStyle = PALETTE.iceEdge; ctx.lineWidth = 3;
  rr(ctx, left, top, right - left, bottom - top, 18); ctx.stroke();
  // Counting-stone halos.
  const counting = world.phase === PHASE.END ? (world.counting ?? []) : world.countingNow().counting;
  for (const s of counting) {
    if (s.out) continue;
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 7 + Math.sin(world.time * 4) * 1.5, 0, 7);
    ctx.strokeStyle = 'rgba(255,190,40,0.95)'; ctx.lineWidth = 3; ctx.stroke();
  }
}

function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

function drawTrail(ctx, world) {
  // The brush trail: swept ice shines cyan-white, the plain slide path stays faint.
  for (let i = 1; i < world.trail.length; i++) {
    const a = world.trail[i - 1], b = world.trail[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 26) continue;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    if (b.swept) { ctx.strokeStyle = 'rgba(64,190,235,0.55)'; ctx.lineWidth = 30; }
    else { ctx.strokeStyle = 'rgba(110,150,200,0.20)'; ctx.lineWidth = 12; }
    ctx.lineCap = 'round'; ctx.stroke();
  }
  // Broom-head streaks across the swept path.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  for (let i = 4; i < world.trail.length; i += 5) {
    const p = world.trail[i];
    if (!p.swept) continue;
    line(ctx, p.x - 4, p.y - 15, p.x + 8, p.y + 15);
  }
}

/** Dotted predicted path from the real physics, ending in a ghost stone. */
function previewPath(world, spec) {
  const clones = world.stones.filter((s) => !s.out).map((s) => ({ ...s, moving: false, delivered: false }));
  const { vx, vy } = releaseVelocity(spec.aim, spec.power);
  const fresh = { x: SHEET.hackX, y: SHEET.centreY, vx, vy, spin: spec.spin, team: spec.team, moving: true, delivered: true, angle: 0 };
  clones.push(fresh);
  const points = [];
  for (let i = 0; i < 60 * 14; i++) {
    const moving = stepStones(clones, 1 / 60, false, null);
    if (i % 9 === 0 && fresh.x < SHEET.hogFarX + 30) points.push({ x: fresh.x, y: fresh.y });
    if (!moving) break;
  }
  return { points, end: { x: fresh.x, y: fresh.y } };
}

function drawAim(ctx, world) {
  const { points } = previewPath(world, { aim: world.aim, power: world.power, spin: world.spin, team: 0 });
  points.forEach((p, i) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, i % 3 === 0 ? 5 : 3.4, 0, 7);
    ctx.fillStyle = `rgba(217,38,50,${0.85 - i / points.length * 0.45})`; ctx.fill();
  });
  drawStoneAt(ctx, SHEET.hackX, SHEET.centreY, 0, world.spin * 0.4, 1);
  // The skip's broom is the aim point on the house; weight is judged from the meter.
  const aimY = SHEET.centreY + Math.tan(world.aim) * (SHEET.houseX - SHEET.hackX);
  text(ctx, '▼ BROOM', SHEET.houseX, aimY - STONE_R - 18, 14, TEAMS[0].dark, 'center', 900);
}

function drawAiAim(ctx, world) {
  const { points } = previewPath(world, { ...world.aiPlan, team: 1 });
  points.forEach((p) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 7);
    ctx.fillStyle = 'rgba(200,145,0,0.55)'; ctx.fill();
  });
  drawStoneAt(ctx, SHEET.hackX, SHEET.centreY, 1, world.aiPlan.spin * 0.4, 1);
}

function drawStone(ctx, s, world) {
  drawStoneAt(ctx, s.x, s.y, s.team, s.angle ?? 0, 1);
  if (s.delivered && s.moving) {
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 5, 0, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawStoneAt(ctx, x, y, team, angle, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.ellipse(x + 3, y + 6, STONE_R, STONE_R * 0.82, 0, 0, 7);
  ctx.fillStyle = 'rgba(30,50,90,0.30)'; ctx.fill();
  const granite = ctx.createRadialGradient(x - 6, y - 7, 3, x, y, STONE_R + 2);
  granite.addColorStop(0, '#c8ccd4'); granite.addColorStop(0.6, '#8d939f'); granite.addColorStop(1, '#5d636e');
  ctx.beginPath(); ctx.arc(x, y, STONE_R, 0, 7); ctx.fillStyle = granite; ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,40,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Coloured band + handle, rotated by the stone's spin angle.
  ctx.beginPath(); ctx.arc(x, y, STONE_R - 3.5, 0, 7);
  ctx.strokeStyle = TEAMS[team].colour; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = TEAMS[team].dark;
  rr(ctx, -3.5, -10, 7, 20, 3); ctx.fill();
  ctx.fillStyle = TEAMS[team].light;
  rr(ctx, -10, -3.5, 20, 7, 3.5); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x - 6, y - 7, 4, 0, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  ctx.restore();
}

function drawPeople(ctx, world) {
  const s = world.deliveredStone;
  if (world.phase === PHASE.SLIDING && s && s.moving) {
    // Two sweepers running with the stone, brooms scrubbing the ice ahead of it.
    const scrub = world.sweeping ? Math.sin(world.time * 34) * 7 : 0;
    for (const side of [-1, 1]) {
      const bx = s.x + 30 + scrub, by = s.y + side * 26;
      drawBroom(ctx, bx, by, side, world.sweeping);
      drawFigure(ctx, s.x + 6, s.y + side * 44, TEAMS[s.team].colour, world.time);
    }
    if (world.sweeping) text(ctx, 'SWEEPING!', s.x + 30, s.y - 72, 17, '#0b7ea8', 'center', 900);
  }
  if (world.phase === PHASE.AIM || world.phase === PHASE.AI_AIM) {
    drawFigure(ctx, SHEET.hackX - 34, SHEET.centreY + 6, TEAMS[world.turnTeam].colour, world.time);
  }
  // The skip stands at the house holding the broom target.
  drawFigure(ctx, SHEET.houseX + 52, SHEET.houseY - 96, TEAMS[world.turnTeam].colour, world.time + 2);
}

function drawFigure(ctx, x, y, colour, t) {
  const bob = Math.sin(t * 3.2) * 1.6;
  ctx.beginPath(); ctx.ellipse(x, y + 17, 11, 4, 0, 0, 7);
  ctx.fillStyle = 'rgba(30,50,90,0.28)'; ctx.fill();
  ctx.fillStyle = '#22304f'; // legs
  rr(ctx, x - 8, y + 4 + bob * 0.3, 6, 13, 3); ctx.fill();
  rr(ctx, x + 2, y + 4 - bob * 0.3, 6, 13, 3); ctx.fill();
  ctx.fillStyle = colour; // team jacket
  rr(ctx, x - 9, y - 12 + bob, 18, 18, 6); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 19 + bob, 7, 0, 7);
  ctx.fillStyle = '#e8b98f'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 22 + bob, 7.4, Math.PI, 0); // toque
  ctx.fillStyle = colour; ctx.fill();
}

function drawBroom(ctx, x, y, side, active) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(side * 0.5);
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  line(ctx, 0, 0, -16, side * -34);
  ctx.fillStyle = active ? '#12b5e5' : '#3d7ea6';
  rr(ctx, -17, -6, 34, 12, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (let i = -13; i <= 13; i += 6) line(ctx, i, 5, i + 3, 11);
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, world) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, 18, 12, FIELD.width - 36, 82, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'BUTTON & BROOM', 40, 38, 27, PALETTE.text, 'left', 900);
  text(ctx, 'AURORA CURLING CLUB', 40, 68, 14, PALETTE.accent, 'left', 800);
  // Team score blocks with hammer marker and stones remaining.
  const left = world.stonesLeft;
  [0, 1].forEach((team, i) => {
    const x = 470 + i * 300;
    ctx.fillStyle = TEAMS[team].colour;
    rr(ctx, x, 22, 270, 62, 10); ctx.fill();
    text(ctx, TEAMS[team].name, x + 16, 42, 19, '#ffffff', 'left', 900);
    text(ctx, String(world.score[team]), x + 248, 53, 44, '#ffffff', 'right', 900);
    for (let k = 0; k < MATCH.stonesPerEnd; k++) {
      ctx.beginPath(); ctx.arc(x + 22 + k * 22, 70, 7, 0, 7);
      ctx.fillStyle = k < left[team] ? '#ffffff' : 'rgba(255,255,255,0.28)'; ctx.fill();
    }
    if (world.hammer === team) text(ctx, '🔨 HAMMER', x + 160, 70, 15, '#ffffff', 'left', 900);
  });
  text(ctx, `END ${world.end}/${world.endsTotal}`, 1120, 38, 26, PALETTE.gold, 'center', 900);
  const counting = world.countingNow();
  const call = counting.points > 0
    ? `${TEAMS[counting.team].short} COUNTING ${counting.points}`
    : 'NO SCORE YET';
  text(ctx, call, 1120, 70, 15, PALETTE.muted, 'center', 800);
}

function drawBottomBar(ctx, world, ui) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, 18, 626, FIELD.width - 36, 80, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, world.message || '', 40, 650, 21, PALETTE.text, 'left', 900);
  const hints = world.phase === PHASE.AIM
    ? 'MOUSE aim · W/S power · Q/E curl · CLICK / ENTER deliver'
    : world.phase === PHASE.SLIDING
      ? 'HOLD SPACE / MOUSE to sweep — sweeping carries the stone farther & straighter'
      : 'R restart · P pause · M mute';
  text(ctx, hints, 40, 684, 16, PALETTE.muted, 'left', 700);
  if (world.phase === PHASE.AIM) {
    // Power meter with draw / takeout weight markers.
    const x = 820, y = 646, w = 300;
    text(ctx, 'WEIGHT', x, y - 4, 13, PALETTE.muted, 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y + 6, w, 16, 8); ctx.fill();
    const frac = (world.power - THROW.minPower) / (THROW.maxPower - THROW.minPower);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#37d67a'); grad.addColorStop(0.62, '#ffd94d'); grad.addColorStop(1, '#ff5347');
    ctx.fillStyle = grad; rr(ctx, x, y + 6, Math.max(16, w * frac), 16, 8); ctx.fill();
    for (const [p, label, dy] of [[322, 'GUARD', 40], [353, 'DRAW', 40], [490, 'TAKEOUT', 40]]) {
      const mx = x + w * (p - THROW.minPower) / (THROW.maxPower - THROW.minPower);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 1, y + 2, 2, 24);
      text(ctx, label, mx + (label === 'GUARD' ? -22 : label === 'DRAW' ? 20 : 0), y + dy, 11, PALETTE.muted, 'center', 800);
    }
    text(ctx, `CURL ${world.spin > 0 ? '↷' : world.spin < 0 ? '↶' : '—'} ${Math.abs(world.spin).toFixed(1)}`, 1160, 662, 19, PALETTE.accent, 'center', 900);
  } else if (world.phase === PHASE.SLIDING && world.deliveredStone) {
    const s = world.deliveredStone;
    const speed = Math.hypot(s.vx, s.vy);
    text(ctx, `STONE ${speed.toFixed(0)} px/s · ${Math.max(0, distToButton(s) - 0).toFixed(0)} TO BUTTON`,
      1010, 662, 18, PALETTE.accent, 'center', 900);
  }
  if (ui.muted) text(ctx, 'MUTED', 1215, 684, 13, PALETTE.muted, 'right', 800);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,10,28,0.55)'; ctx.fillRect(0, 104, FIELD.width, 522);
  ctx.fillStyle = PALETTE.panel; rr(ctx, 300, 168, 680, 372, 22); ctx.fill();
  ctx.strokeStyle = PALETTE.accent; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'BUTTON & BROOM', 640, 228, 56, PALETTE.text, 'center', 900);
  text(ctx, 'AURORA CURLING CLUB · 4 ENDS · 6 STONES A SIDE', 640, 272, 19, PALETTE.accent, 'center', 800);
  const lines = [
    'Out-draw, out-guard and out-takeout the Aurora AI skip.',
    'Closest stone to the button scores — every stone nearer',
    'than their best counts. The hammer throws last.',
    '',
    'MOUSE aim · W/S weight · Q/E curl · CLICK deliver',
    'HOLD SPACE while it slides to sweep it farther & straighter',
  ];
  lines.forEach((l, i) => text(ctx, l, 640, 316 + i * 27, 19, i >= 4 ? PALETTE.gold : PALETTE.muted, 'center', i >= 4 ? 800 : 600));
  text(ctx, `DIFFICULTY  1 CLUB · 2 PROVINCIAL · 3 SKIP   (now: ${['CLUB', 'PROVINCIAL', 'SKIP'][world.difficulty]})`,
    640, 492, 16, PALETTE.muted, 'center', 800);
  text(ctx, 'CLICK OR PRESS ENTER TO PLAY', 640, 522, 22, '#ffffff', 'center', 900);
}

function drawBanner(ctx, world) { drawBannerText(ctx, world.banner, world.bannerSub); }
function drawBannerText(ctx, title, sub) {
  ctx.fillStyle = 'rgba(6,10,28,0.30)'; ctx.fillRect(0, 104, FIELD.width, 522);
  ctx.fillStyle = PALETTE.panel; rr(ctx, 290, 282, 700, 150, 20); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, title, 640, 338, 42, PALETTE.text, 'center', 900);
  text(ctx, sub, 640, 390, 19, PALETTE.accent, 'center', 800);
}
