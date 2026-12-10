import { WORLD_SEED, WORLD_RADIUS, WATER_LEVEL, flatZones } from './config.js';

// -----------------------------------------------------------------------------
// Procedural terrain. Everything here is pure maths (no graphics), so the same
// seed always makes the same world and the game logic can ask "how high is the
// ground here?" without touching the 3D mesh.
// -----------------------------------------------------------------------------

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function valueNoise(x, z, seed) {
  const ix = Math.floor(x); const iz = Math.floor(z);
  const fx = smooth(x - ix); const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed); const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed); const d = hash2(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

export function fbm(x, z, seed, octaves = 5) {
  let amp = 0.5; let freq = 1; let sum = 0; let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}

export function createTerrain(seed = WORLD_SEED) {
  const zones = flatZones();

  // The ground before any flat areas are carved out.
  function rawHeight(x, z) {
    const r = Math.hypot(x, z);
    const hills = fbm(x * 0.0075, z * 0.0075, seed);                 // 0..1 rolling hills
    const detail = fbm(x * 0.05, z * 0.05, seed + 7, 3) - 0.5;
    const ridge = 1 - Math.abs(fbm(x * 0.011 + 40, z * 0.011 - 17, seed + 3, 4) * 2 - 1); // ridged mountains
    const edge = smooth(clamp01((r - (WORLD_RADIUS - 28)) / 40));    // 0 inland .. 1 at the sea
    const mountainMask = smooth(clamp01((r - 55) / 90)) * (1 - edge); // mountains grow away from the centre, fade at the coast
    let h = (hills - 0.42) * 30 + detail * 3.2 + Math.pow(ridge, 3) * 30 * mountainMask;

    // Lakes: carve basins where a low-frequency noise is high (never near the spawn).
    const lake = smooth(clamp01((fbm(x * 0.013 - 60, z * 0.013 + 35, seed + 19, 3) - 0.6) / 0.16));
    h -= lake * 11 * smooth(clamp01((r - 30) / 25));

    // The world ends in a coast: land sinks into the sea toward the edge.
    h -= edge * 46;
    return h;
  }

  const zoneHeights = zones.map((zn) => zn.h ?? Math.max(rawHeight(zn.x, zn.z), WATER_LEVEL + 2.2));

  function heightAt(x, z) {
    let h = rawHeight(x, z);
    for (let i = 0; i < zones.length; i += 1) {
      const zn = zones[i];
      const d = Math.hypot(x - zn.x, z - zn.z);
      const outer = zn.r * 1.8;
      if (d >= outer) continue;
      const w = 1 - smooth(clamp01((d - zn.r) / (outer - zn.r)));
      h = lerp(h, zoneHeights[i], w);
    }
    return h;
  }

  function slopeAt(x, z) {
    const e = 1.2;
    const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  }

  // 0..1 "how forested is this spot" used for placing trees.
  function forestAt(x, z) {
    return fbm(x * 0.02 + 200, z * 0.02 - 120, seed + 31, 3);
  }

  function inZone(x, z, margin = 0) {
    return zones.some((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.r + margin);
  }

  // Deep water and sheer cliffs cannot be walked through (shallows can be waded).
  function blockedAt(x, z) {
    const h = heightAt(x, z);
    if (h < WATER_LEVEL - 0.9) return true;
    return h > WATER_LEVEL + 2 && slopeAt(x, z) > 1.15;
  }

  return { seed, heightAt, slopeAt, forestAt, inZone, blockedAt, zones, waterLevel: WATER_LEVEL, radius: WORLD_RADIUS };
}

// Ground colour from height and steepness (grass, sand, rock, snow).
export function terrainColor(h, slope, noise) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sand = [0.78, 0.7, 0.5]; const grassLow = [0.33, 0.55, 0.26]; const grassHigh = [0.22, 0.42, 0.22];
  const rock = [0.42, 0.4, 0.42]; const snow = [0.93, 0.95, 0.98]; const wet = [0.45, 0.4, 0.3];
  let c;
  if (h < WATER_LEVEL + 0.5) c = mix(wet, sand, clamp01((h - (WATER_LEVEL - 1.5)) / 2));
  else if (h < WATER_LEVEL + 1.7) c = mix(sand, grassLow, clamp01((h - (WATER_LEVEL + 0.5)) / 1.2));
  else c = mix(grassLow, grassHigh, clamp01((h - 3) / 14));
  c = mix(c, rock, clamp01((slope - 0.5) / 0.35));
  if (h > 20) c = mix(c, rock, clamp01((h - 20) / 6));
  if (h > 27) c = mix(c, snow, clamp01((h - 27) / 5));
  const v = 0.88 + noise * 0.24;
  return [c[0] * v, c[1] * v, c[2] * v];
}
