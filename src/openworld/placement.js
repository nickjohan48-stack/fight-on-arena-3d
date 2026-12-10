import { mulberry32 } from './terrain.js';
import { CAMPS, SHRINES, BOSS, TOWER, WORLD_RADIUS } from './config.js';

// Decides where trees, rocks and other scenery go. Pure functions, so the rules
// ("no trees in lakes, none on cliffs, none inside camps") can be tested.

function blocked(terrain, x, z, margin) {
  if (terrain.inZone(x, z, margin)) return true;
  return false;
}

export function scatterTrees(terrain, count, seed = 11) {
  const rng = mulberry32(seed);
  const trees = [];
  let attempts = 0;
  while (trees.length < count && attempts < count * 40) {
    attempts += 1;
    const x = (rng() * 2 - 1) * (WORLD_RADIUS - 6);
    const z = (rng() * 2 - 1) * (WORLD_RADIUS - 6);
    if (Math.hypot(x, z) > WORLD_RADIUS - 8) continue;
    const y = terrain.heightAt(x, z);
    if (y < terrain.waterLevel + 1.4 || y > 24) continue;
    if (terrain.slopeAt(x, z) > 0.55) continue;
    if (blocked(terrain, x, z, 3)) continue;
    const forest = terrain.forestAt(x, z);
    if (rng() > Math.pow(forest, 2.2) * 2.6) continue; // denser in forest patches
    trees.push({ x, z, y, scale: 0.8 + rng() * 0.9, rot: rng() * Math.PI * 2, pine: y > 8 || rng() < 0.55 });
  }
  return trees;
}

export function scatterRocks(terrain, count, seed = 23) {
  const rng = mulberry32(seed);
  const rocks = [];
  let attempts = 0;
  while (rocks.length < count && attempts < count * 40) {
    attempts += 1;
    const x = (rng() * 2 - 1) * (WORLD_RADIUS - 6);
    const z = (rng() * 2 - 1) * (WORLD_RADIUS - 6);
    if (Math.hypot(x, z) > WORLD_RADIUS - 8) continue;
    const y = terrain.heightAt(x, z);
    if (y < terrain.waterLevel + 0.3) continue;
    if (blocked(terrain, x, z, 2)) continue;
    const steep = terrain.slopeAt(x, z);
    if (steep < 0.25 && rng() < 0.6) continue; // rocks like slopes
    rocks.push({ x, z, y, scale: 0.5 + rng() * 1.6, rot: rng() * Math.PI * 2, tilt: rng() * 0.6 });
  }
  return rocks;
}

export function scatterFlowers(terrain, count, seed = 37) {
  const rng = mulberry32(seed);
  const out = [];
  let attempts = 0;
  const palette = [0xf4d35e, 0xee6c8f, 0xc7a8f0, 0xffffff, 0xff9b54];
  while (out.length < count && attempts < count * 30) {
    attempts += 1;
    const x = (rng() * 2 - 1) * 120;
    const z = (rng() * 2 - 1) * 120;
    const y = terrain.heightAt(x, z);
    if (y < terrain.waterLevel + 1.5 || y > 14 || terrain.slopeAt(x, z) > 0.35) continue;
    if (terrain.forestAt(x, z) > 0.62) continue;
    out.push({ x, z, y, color: palette[Math.floor(rng() * palette.length)], scale: 0.7 + rng() * 0.6 });
  }
  return out;
}

// Houses in the starting village, ringed around the shrine.
export function villageHouses(terrain) {
  const houses = [];
  const ring = 15;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * ring; const z = Math.sin(a) * ring + 2;
    houses.push({ x, z, y: terrain.heightAt(x, z), rot: -a + Math.PI / 2, w: 4.2 + (i % 3) * 0.5, d: 3.6 + (i % 2) * 0.6 });
  }
  return houses;
}

export function landmarks() {
  return { camps: CAMPS, shrines: SHRINES, boss: BOSS, tower: TOWER };
}
