// SALT TIDE — small deterministic helpers. No dependencies.

// mulberry32: a tiny seeded PRNG so the world is the same every load.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }

// Deterministic per-tile speckle: same tile, same value, every frame.
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 1000) / 1000;
}

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

function fmtClock(daySeconds) {
  // A day is 150s: dawn 00:00-02:30, day, dusk, night. Show it as a 24h clock.
  const frac = daySeconds / TUNE.dayLength;
  const hour = Math.floor(frac * 24);
  const min = Math.floor((frac * 24 - hour) * 60);
  return String(hour).padStart(2, '0') + ':' + String(min).padStart(2, '0');
}

function phaseName(daySeconds) {
  if (daySeconds < 15) return 'Dawn';
  if (daySeconds < 75) return 'Day';
  if (daySeconds < 90) return 'Dusk';
  return 'Night';
}

function isNight(daySeconds) { return daySeconds >= 90; }

function tidePhase(tideSeconds) {
  if (tideSeconds < 25) return { name: 'LOW TIDE', level: 0, rising: false };
  if (tideSeconds < 37) return { name: 'RISING', level: (tideSeconds - 25) / 12, rising: true };
  if (tideSeconds < 62) return { name: 'HIGH TIDE', level: 1, rising: false };
  return { name: 'FALLING', level: 1 - (tideSeconds - 62) / 13, rising: false };
}
