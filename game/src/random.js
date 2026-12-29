// One seeded RNG (mulberry32) so ?seed= replays a match exactly and screenshots are stable.
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function makeRng(seedText) {
  let a = hashSeed(String(seedText ?? 'aurora')) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    // Roughly normal error for AI throws: mean of three uniforms, scaled to +/- spread.
    gauss: (spread) => ((next() + next() + next()) / 1.5 - 1) * spread,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}
