import { ATTACKS, canStartAttack } from '../combat.js';
import {
  ARENA_RADIUS, GRAVITY, JUMP_VELOCITY, WALK_SPEED, BLOCK_WALK_SPEED, TURN_RATE,
  DASH_SPEED, DASH_TIME, DASH_COOLDOWN, DASH_COST, INPUT_BUFFER, COMBO_WINDOW, LIGHT_CHAIN_WINDOW
} from './config.js';

export const NO_INTENT = Object.freeze({
  moveX: 0, moveZ: 0, block: false, dash: false, jump: false, attack: null, sprint: false
});

const GROUND_TOLERANCE = 0.4;   // how far above the floor still counts as standing
const SPRINT_MULTIPLIER = 1.75;
const SPRINT_DRAIN = 12;       // stamina per second

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// A fighter is pure game logic: position, health, timers and states.
// It knows nothing about graphics. The 3D model just reads these values.
export class Fighter {
  constructor({ id, name, maxHp = 100 }) {
    this.id = id;
    this.name = name;
    this.maxHp = maxHp;
    // Optional tuning used by the open-world mode (defaults keep the arena unchanged).
    this.damageScale = 1;      // multiplies damage this fighter deals
    this.speedScale = 1;       // multiplies walking speed
    this.boundsRadius = ARENA_RADIUS;
    this.groundAt = null;      // function (x, z) -> ground height, or null for a flat floor
    this.blocked = null;       // function (x, z) -> true where the fighter cannot walk (water, cliffs)
    this.reset(0, 0, 0);
  }

  reset(x, z, facing) {
    this.x = x; this.z = z; this.vy = 0;
    this.floor = this.groundAt ? this.groundAt(x, z) : 0;
    this.y = this.floor;
    this.facing = facing;
    this.hp = this.maxHp;
    this.stamina = 100; this.energy = 0;
    this.combo = 0; this.comboTimer = 0;
    this.hitstun = 0; this.invuln = 0; this.cooldown = 0;
    this.dashTimer = 0; this.dashCooldown = 0; this.dashX = 0; this.dashZ = 0;
    this.guardBreak = 0;
    this.blocking = false;
    this.attack = null;
    this.buffered = null;
    this.chainStep = 0; this.chainTimer = 0;
    this.kbx = 0; this.kbz = 0;
    this.dead = false; this.koTime = 0;
    this.speed = 0; this.moveX = 0; this.moveZ = 0;
    this.sprinting = false;
  }

  get grounded() {
    return this.vy <= 0 && this.y - this.floor < GROUND_TOLERANCE;
  }

  // One word describing what the fighter is doing (used by the HUD).
  get state() {
    if (this.dead) return 'KO';
    if (this.guardBreak > 0) return 'GUARD BREAK';
    if (this.hitstun > 0) return 'STUNNED';
    if (this.attack) return 'ATTACKING';
    if (this.dashTimer > 0) return 'DASHING';
    if (this.blocking) return 'BLOCKING';
    if (!this.grounded) return 'AIRBORNE';
    return 'READY';
  }

  update(dt, intent, foe, events) {
    const startX = this.x; const startZ = this.z;
    this._update(dt, intent, foe, events);
    if (this.blocked && (this.x !== startX || this.z !== startZ) && this.blocked(this.x, this.z)) {
      // Slide along the obstacle instead of stopping dead.
      if (!this.blocked(this.x, startZ)) this.z = startZ;
      else if (!this.blocked(startX, this.z)) this.x = startX;
      else { this.x = startX; this.z = startZ; }
      this.kbx = 0; this.kbz = 0;
    }
  }

  _update(dt, intent, foe, events) {
    const i = intent || NO_INTENT;

    this.cooldown = Math.max(0, this.cooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hitstun = Math.max(0, this.hitstun - dt);
    this.guardBreak = Math.max(0, this.guardBreak - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.chainTimer = Math.max(0, this.chainTimer - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer === 0) this.combo = 0;

    if (this.dead) {
      this.koTime += dt;
      this.blocking = false;
      this.attack = null;
      this.speed = 0;
      this._physics(dt, events);
      return;
    }

    // Always face the opponent (smoothly).
    const desired = Math.atan2(foe.x - this.x, foe.z - this.z);
    const diff = wrapAngle(desired - this.facing);
    const maxTurn = TURN_RATE * dt;
    this.facing = wrapAngle(this.facing + Math.max(-maxTurn, Math.min(maxTurn, diff)));

    this.energy = Math.min(100, this.energy + 2 * dt);

    if (this.hitstun > 0) {
      this.blocking = false;
      this.attack = null;
      this.buffered = null;
      this.speed = 0;
      this._physics(dt, events);
      return;
    }

    this._control(dt, i, foe, events);
    this._physics(dt, events);
  }

  _control(dt, i, foe, events) {
    // Input buffer: an attack pressed slightly early still happens.
    if (this.buffered) {
      this.buffered.timer -= dt;
      if (this.buffered.timer <= 0) this.buffered = null;
    }
    if (i.attack) this.buffered = { kind: i.attack, timer: INPUT_BUFFER };

    // Progress the current attack.
    if (this.attack) {
      const def = ATTACKS[this.attack.kind];
      this.attack.t += dt;
      if (!this.attack.hitDone && this.attack.t >= def.duration * def.hitAt) {
        this.attack.hitDone = true;
        events.push({ type: 'attackActive', fighter: this, kind: this.attack.kind, step: this.attack.step });
      }
      if (this.attack.t >= def.duration) this.attack = null;
    }

    // Start a new attack.
    if (!this.attack && this.buffered && this.cooldown <= 0 && this.dashTimer <= 0) {
      const kind = this.buffered.kind;
      this.buffered = null;
      if (!canStartAttack(kind, this.energy)) {
        events.push({ type: 'noEnergy', fighter: this });
      } else {
        const def = ATTACKS[kind];
        if (kind === 'special') this.energy -= def.energyCost;
        let step = 0;
        if (kind === 'light') {
          step = this.chainTimer > 0 ? (this.chainStep + 1) % 3 : 0;
          this.chainStep = step;
          this.chainTimer = LIGHT_CHAIN_WINDOW;
        }
        this.attack = { kind, t: 0, hitDone: false, step };
        this.cooldown = def.cooldown;
        events.push({ type: 'attackStart', fighter: this, kind, step });
      }
    }

    // Movement vector.
    let mx = i.moveX; let mz = i.moveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    this.speed = Math.min(1, len);
    this.moveX = mx; this.moveZ = mz;

    // Block.
    this.blocking = Boolean(
      i.block && this.grounded && !this.attack && this.dashTimer <= 0 &&
      this.stamina > 0 && this.guardBreak <= 0
    );

    // Dash (back-step when no direction is held).
    if (i.dash && this.dashCooldown <= 0 && this.stamina >= DASH_COST && !this.attack) {
      let dx = mx; let dz = mz;
      let dlen = Math.hypot(dx, dz);
      if (dlen < 0.2) { dx = this.x - foe.x; dz = this.z - foe.z; dlen = Math.hypot(dx, dz) || 1; }
      this.dashX = dx / dlen; this.dashZ = dz / dlen;
      this.dashTimer = DASH_TIME;
      this.dashCooldown = DASH_COOLDOWN;
      this.stamina -= DASH_COST;
      this.invuln = Math.max(this.invuln, DASH_TIME);
      this.blocking = false;
      events.push({ type: 'dash', fighter: this });
    }

    // Jump.
    if (i.jump && this.grounded && !this.attack && !this.blocking) {
      this.vy = JUMP_VELOCITY;
      events.push({ type: 'jump', fighter: this });
    }

    // Horizontal motion.
    if (this.dashTimer > 0) {
      this.x += this.dashX * DASH_SPEED * dt;
      this.z += this.dashZ * DASH_SPEED * dt;
    } else if (this.attack) {
      const def = ATTACKS[this.attack.kind];
      const windup = def.duration * def.hitAt;
      if (this.attack.t < windup) {
        const dist = Math.hypot(foe.x - this.x, foe.z - this.z);
        if (dist > 1.25) {
          const lunge = def.lunge / windup;
          this.x += Math.sin(this.facing) * lunge * dt;
          this.z += Math.cos(this.facing) * lunge * dt;
        }
      }
      this.x += mx * WALK_SPEED * 0.22 * dt;
      this.z += mz * WALK_SPEED * 0.22 * dt;
    } else {
      this.sprinting = Boolean(i.sprint && !this.blocking && len > 0.1 && this.stamina > 8);
      let s = (this.blocking ? BLOCK_WALK_SPEED : WALK_SPEED) * this.speedScale;
      if (this.sprinting) s *= SPRINT_MULTIPLIER;
      this.x += mx * s * dt;
      this.z += mz * s * dt;
    }
    if (this.dashTimer > 0 || this.attack) this.sprinting = false;

    // Stamina recovers unless guarding, dashing or sprinting.
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - SPRINT_DRAIN * dt);
    } else if (!this.blocking && this.dashTimer <= 0) {
      this.stamina = Math.min(100, this.stamina + (len > 0.1 ? 14 : 22) * dt);
    }
  }

  _physics(dt, events) {
    this.x += this.kbx * dt;
    this.z += this.kbz * dt;
    const decay = Math.exp(-9 * dt);
    this.kbx *= decay;
    this.kbz *= decay;

    // Keep inside the play area first, so the ground is sampled at a valid spot.
    const r = Math.hypot(this.x, this.z);
    if (r > this.boundsRadius) {
      this.x *= this.boundsRadius / r;
      this.z *= this.boundsRadius / r;
    }

    const floor = this.groundAt ? this.groundAt(this.x, this.z) : 0;
    this.floor = floor;

    if (this.vy !== 0 || this.y > floor + GROUND_TOLERANCE) {
      // In the air: gravity until we meet the ground again.
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= floor && this.vy <= 0) {
        this.y = floor;
        if (this.vy < -4) events.push({ type: 'land', fighter: this });
        this.vy = 0;
      }
    } else {
      // On the ground: follow the terrain smoothly (slopes, steps).
      this.vy = 0;
      this.y += (floor - this.y) * Math.min(1, 26 * dt);
      if (Math.abs(floor - this.y) < 0.002) this.y = floor;
    }
  }
}

// Keeps two fighters from standing inside each other.
export function separate(a, b, minDistance) {
  const dx = b.x - a.x; const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= minDistance) return;
  const nx = dist > 0.0001 ? dx / dist : 1;
  const nz = dist > 0.0001 ? dz / dist : 0;
  const push = (minDistance - dist) / 2;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
}

export { COMBO_WINDOW };
