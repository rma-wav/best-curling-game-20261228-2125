// Button & Broom — Aurora Curling: every tuning number and colour in one place.
// The sheet is drawn side-on from above: stones are delivered from the hack on the left
// toward the house on the right. Logical field is 1280x720; the renderer scales it.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

// Sheet geometry (logical pixels). The house centre is the "button".
export const SHEET = {
  left: 56, right: 1224, top: 118, bottom: 612,
  hackX: 128, centreY: 365,
  hogNearX: 300, hogFarX: 856, teeX: 1046, backX: 1162,
  houseX: 1046, houseY: 365,
  rings: [112, 82, 52, 24], // 12ft, 8ft, 4ft, button
};
export const STONE_R = 16;

export const MATCH = { ends: 4, stonesPerEnd: 6, extraEndOnTie: true };
export const TEAMS = [
  { id: 0, name: 'YOU', short: 'RED', colour: '#d92632', dark: '#8f1420', light: '#ff6b74' },
  { id: 1, name: 'AURORA AI', short: 'GOLD', colour: '#f2b705', dark: '#9a7200', light: '#ffd94d' },
];

// Ice physics. Friction is a constant deceleration; curl is a sideways acceleration that
// grows as the stone slows (the late break curlers play for). Sweeping warms the ice:
// less friction, less curl, a few extra feet of slide.
export const ICE = {
  friction: 68,          // px/s^2
  sweptFriction: 0.72,   // multiplier while sweeping
  curlAccel: 11,         // px/s^2 at full spin, late in the slide
  sweptCurl: 0.45,       // multiplier while sweeping
  stopSpeed: 4,          // below this a stone is at rest
  restitution: 0.92,     // stone-on-stone elasticity
  wallBounce: 0.35,
};
export const THROW = {
  minPower: 190, maxPower: 620, // px/s at release
  drawPower: 353,                // about button weight from the hack
  maxAim: 0.16,                  // radians either side of straight
  maxSpin: 2,                    // -2..2 in half steps for the player
};
export const DIFFICULTY = [
  { name: 'CLUB', aimErr: 0.020, powerErr: 26, sweepSkill: 0.35 },
  { name: 'PROVINCIAL', aimErr: 0.011, powerErr: 15, sweepSkill: 0.65 },
  { name: 'SKIP', aimErr: 0.005, powerErr: 8, sweepSkill: 0.9 },
];
export const PALETTE = {
  arena: '#0b1026', arena2: '#141b3d', crowd: '#232c5c',
  ice: '#eef4fb', iceEdge: '#c9d9ec', line: '#7fa6c9', hog: '#d92632',
  ringBlue: '#2456a6', ringRed: '#d92632',
  ink: '#10182e', panel: 'rgba(10,16,38,0.88)', panelEdge: '#3d4a86',
  text: '#f4f7ff', muted: '#a9b6dd', accent: '#7fe7ff', gold: '#ffd94d',
};
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const BEST_KEY = 'button-and-broom.best';
