// Tunable numbers and the hand-placed layout of the open world.

export const WORLD_SEED = 20261208;
export const WORLD_RADIUS = 160;        // where the player is stopped (the coast)
export const WORLD_HALF = 190;          // half-size of the terrain mesh
export const WATER_LEVEL = 0;
export const DAY_LENGTH = 360;          // seconds for a full day and night
export const START_TIME = 0.28;         // 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
export const SAVE_KEY = 'fightOn.world.v1';
export const UPDATE_RADIUS = 85;        // enemies farther than this sleep (saves performance)

// Flat areas where the terrain is levelled: { x, z, r (flat radius), h (optional height) }.
export const SPAWN = Object.freeze({ x: 0, z: 0 });

export const SHRINES = Object.freeze([
  { id: 'village', name: 'Village Shrine', x: 0, z: 8 },
  { id: 'circle', name: 'Stone Circle', x: -58, z: -18 },
  { id: 'ridge', name: 'Ridge Shrine', x: 52, z: 72 }
]);

// Bandit camps: each is cleared when all its fighters are defeated.
export const CAMPS = Object.freeze([
  { id: 'hollow', name: 'Hollow Camp', x: 62, z: -34, grunts: 3, brutes: 0 },
  { id: 'ashen', name: 'Ashen Ridge', x: -72, z: 44, grunts: 3, brutes: 1 },
  { id: 'fork', name: 'Red Fork', x: 24, z: 100, grunts: 4, brutes: 0 },
  { id: 'mire', name: 'Mire Outpost', x: -38, z: -92, grunts: 3, brutes: 1 }
]);

export const BOSS = Object.freeze({ id: 'warden', name: 'The Warden', x: -98, z: -70 });
export const TOWER = Object.freeze({ x: -22, z: 64 });
export const ROAMERS = Object.freeze([
  { x: 34, z: 22 }, { x: -30, z: 4 }, { x: 32, z: -64 }, { x: 106, z: 42 }
]);

export function flatZones() {
  return [
    { x: SPAWN.x, z: SPAWN.z, r: 24, h: 2.4 },
    ...SHRINES.filter((s) => s.id !== 'village').map((s) => ({ x: s.x, z: s.z, r: 9 })),
    ...CAMPS.map((c) => ({ x: c.x, z: c.z, r: 15 })),
    { x: BOSS.x, z: BOSS.z, r: 24, h: 7 },
    { x: TOWER.x, z: TOWER.z, r: 8 }
  ];
}

export const PLAYER_START_MAX_HP = 100;
export const XP_PER_LEVEL = (level) => 40 + level * 35;
export const MAX_LEVEL = 10;
