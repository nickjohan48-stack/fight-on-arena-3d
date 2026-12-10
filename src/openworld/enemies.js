import { Fighter, NO_INTENT } from '../game/fighter.js';
import { CpuBrain } from '../game/ai.js';
import { UPDATE_RADIUS } from './config.js';

// -----------------------------------------------------------------------------
// Enemy types and the behaviour that makes them live in the world:
// idle and wander -> notice the player -> chase and fight -> give up and return.
// Pure logic: the game attaches a 3D model to each agent separately.
// -----------------------------------------------------------------------------

export const ENEMY_TYPES = Object.freeze({
  grunt: {
    name: 'Bandit', maxHp: 60, damageScale: 0.55, speedScale: 0.85, xp: 22, aggro: 15, scale: 1,
    ai: { reaction: 0.45, aggression: 0.45, blockChance: 0.16, dashChance: 0.05, speed: 0.85, allowSpecial: false, heavyBias: 0.15 }
  },
  brute: {
    name: 'Brute', maxHp: 160, damageScale: 0.85, speedScale: 0.72, xp: 60, aggro: 14, scale: 1.3,
    ai: { reaction: 0.5, aggression: 0.5, blockChance: 0.1, dashChance: 0, speed: 0.75, allowSpecial: false, heavyBias: 0.7 }
  },
  warden: {
    name: 'The Warden', maxHp: 480, damageScale: 1.1, speedScale: 0.95, xp: 450, aggro: 26, scale: 1.55, startEnergy: 50,
    ai: { reaction: 0.2, aggression: 0.72, blockChance: 0.4, dashChance: 0.2, speed: 0.95, allowSpecial: true, heavyBias: 0.4 }
  }
});

const LEASH = 42;        // farther than this from home and the enemy gives up
const FORGET = 36;       // farther than this from the player and the enemy gives up
const CAMP_ALERT = 24;   // allies this close join the fight

export class EnemyAgent {
  constructor({ id, type, home, campId = null, rng = Math.random, wander = 4 }) {
    const def = ENEMY_TYPES[type];
    this.id = id;
    this.type = type;
    this.def = def;
    this.campId = campId;
    this.home = { x: home.x, z: home.z };
    this.rng = rng;
    this.wanderRadius = wander;

    this.fighter = new Fighter({ id, name: def.name, maxHp: def.maxHp });
    this.fighter.damageScale = def.damageScale;
    this.fighter.speedScale = def.speedScale;
    this.fighter.reset(home.x, home.z, rng() * Math.PI * 2);
    if (def.startEnergy) this.fighter.energy = def.startEnergy;

    this.brain = new CpuBrain(def.ai, rng);
    this.state = 'idle';
    this.wanderTarget = { x: home.x, z: home.z };
    this.wanderTimer = 1 + rng() * 3;
    this.lastHp = this.fighter.hp;
    this.rewarded = false;
  }

  get dead() { return this.fighter.dead; }

  alert() { if (!this.dead && this.state !== 'alert') this.state = 'alert'; }

  resetToHome() {
    const f = this.fighter;
    if (this.dead) return;
    f.reset(this.home.x, this.home.z, f.facing);
    if (this.def.startEnergy) f.energy = this.def.startEnergy;
    this.state = 'idle';
    this.lastHp = f.hp;
  }

  update(dt, player, events) {
    const f = this.fighter;
    if (this.dead) { this.state = 'dead'; f.update(dt, NO_INTENT, player, events); return; }

    const toPlayer = Math.hypot(player.x - f.x, player.z - f.z);
    const fromHome = Math.hypot(this.home.x - f.x, this.home.z - f.z);
    const hurt = f.hp < this.lastHp;
    this.lastHp = f.hp;

    if (this.state === 'idle') {
      if (!player.dead && (toPlayer < this.def.aggro || hurt)) this.state = 'alert';
    } else if (this.state === 'alert') {
      if (player.dead || toPlayer > FORGET || fromHome > LEASH) this.state = 'return';
    } else if (this.state === 'return') {
      if (fromHome < 2) this.state = 'idle';
      else if (!player.dead && toPlayer < this.def.aggro * 0.6 && fromHome < LEASH * 0.7) this.state = 'alert';
    }

    if (this.state === 'alert') {
      f.update(dt, this.brain.decide(dt, f, player), player, events);
    } else if (this.state === 'return') {
      this._walkTo(dt, this.home, 0.8, events, player);
      f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.08 * dt);
    } else {
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) {
        const a = this.rng() * Math.PI * 2; const r = this.rng() * this.wanderRadius;
        this.wanderTarget = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
        this.wanderTimer = 3 + this.rng() * 4;
      }
      this._walkTo(dt, this.wanderTarget, 0.3, events, player);
    }
  }

  _walkTo(dt, target, speed, events, player) {
    const f = this.fighter;
    const dx = target.x - f.x; const dz = target.z - f.z;
    const d = Math.hypot(dx, dz);
    const near = d < 0.6;
    const intent = near ? NO_INTENT : { ...NO_INTENT, moveX: (dx / d) * speed, moveZ: (dz / d) * speed };
    // Face where we are walking (a point ahead), or the player when standing guard.
    const look = near ? player : { x: f.x + dx, z: f.z + dz };
    f.update(dt, intent, look, events);
  }
}

// Owns every enemy: wakes the nearby ones, shares alerts inside a camp,
// reports defeats and camp clearances, and resets after the player falls.
export class EnemyManager {
  constructor() {
    this.agents = [];
  }

  add(agent) { this.agents.push(agent); return agent; }

  get alive() { return this.agents.filter((a) => !a.dead); }

  campAgents(campId) { return this.agents.filter((a) => a.campId === campId); }

  update(dt, player, events, awake = UPDATE_RADIUS) {
    const results = [];
    for (const a of this.agents) {
      const near = Math.hypot(a.fighter.x - player.x, a.fighter.z - player.z) < awake;
      a.awake = near || a.state === 'alert';
      if (a.awake || a.dead) a.update(dt, player, events);
    }
    // One alerted camp member rallies the rest.
    for (const a of this.agents) {
      if (a.state !== 'alert' || a.dead) continue;
      for (const b of this.agents) {
        if (b === a || b.dead || b.state === 'alert' || a.campId !== b.campId) continue;
        if (Math.hypot(a.fighter.x - b.fighter.x, a.fighter.z - b.fighter.z) < CAMP_ALERT) b.alert();
      }
    }
    // Rewards and camp clearances (each reported exactly once).
    for (const a of this.agents) {
      if (a.dead && !a.rewarded) {
        a.rewarded = true;
        results.push({ type: 'enemyDefeated', agent: a, xp: a.def.xp });
        if (a.campId) {
          const camp = this.campAgents(a.campId);
          if (camp.length && camp.every((c) => c.dead)) results.push({ type: 'campCleared', campId: a.campId });
        }
      }
    }
    return results;
  }

  resetLiving() { this.agents.forEach((a) => a.resetToHome()); }

  // Everyone awake and fighting (used to pick lock-on targets and the HUD).
  engaged() { return this.agents.filter((a) => !a.dead && a.state === 'alert'); }
}
