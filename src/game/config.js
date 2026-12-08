// Tunable numbers for the whole game live here, so balance changes are easy.

export const ARENA_RADIUS = 6.3;
export const MIN_SEPARATION = 1.05;

export const GRAVITY = 24;
export const JUMP_VELOCITY = 8.6;
export const WALK_SPEED = 4.6;
export const BLOCK_WALK_SPEED = 2.0;
export const TURN_RATE = 14;

export const DASH_SPEED = 10.5;
export const DASH_TIME = 0.17;
export const DASH_COOLDOWN = 0.7;
export const DASH_COST = 18;

export const INPUT_BUFFER = 0.18;
export const COMBO_WINDOW = 1.0;
export const LIGHT_CHAIN_WINDOW = 0.75;

export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_ROUNDS = 5;

export const START_DISTANCE = 5.0;

export const DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ label: 'EASY', reaction: 0.5, aggression: 0.32, blockChance: 0.14, dashChance: 0.05, speed: 0.72 }),
  normal: Object.freeze({ label: 'NORMAL', reaction: 0.3, aggression: 0.55, blockChance: 0.34, dashChance: 0.14, speed: 0.88 }),
  hard: Object.freeze({ label: 'HARD', reaction: 0.17, aggression: 0.78, blockChance: 0.56, dashChance: 0.28, speed: 1.0 })
});

export const CHARACTERS = Object.freeze({
  kai: Object.freeze({ id: 'kai', name: 'KAI', title: 'STREET PRODIGY', accent: 0x35e4e8 }),
  vex: Object.freeze({ id: 'vex', name: 'VEX', title: 'ARENA CHAMPION', accent: 0xff527e })
});
