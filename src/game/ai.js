import { ATTACKS } from '../combat.js';
import { NO_INTENT } from './fighter.js';

// The CPU opponent. It produces the same kind of "intent" a human player does,
// so it plays by exactly the same rules as the player.
export class CpuBrain {
  constructor(difficulty, rng = Math.random) {
    this.d = difficulty;
    this.rng = rng;
    this.thinkTimer = 0.6;
    this.strafeDir = rng() < 0.5 ? -1 : 1;
    this.strafeTimer = 1;
    this.blockTimer = 0;
    this.reactTimer = 0;
    this.reactPending = false;
    this.seenAttack = null;
  }

  setDifficulty(difficulty) {
    this.d = difficulty;
  }

  decide(dt, self, foe) {
    if (self.dead || self.hitstun > 0) return NO_INTENT;
    const rng = this.rng;
    const d = this.d;

    const dx = foe.x - self.x; const dz = foe.z - self.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist; const nz = dz / dist;

    this.thinkTimer -= dt;
    this.strafeTimer -= dt;
    this.blockTimer = Math.max(0, this.blockTimer - dt);

    const intent = { moveX: 0, moveZ: 0, block: false, dash: false, jump: false, attack: null };

    // React to a new incoming attack after a short human-like delay.
    if (foe.attack && foe.attack !== this.seenAttack) {
      this.seenAttack = foe.attack;
      this.reactPending = true;
      this.reactTimer = d.reaction * (0.7 + rng() * 0.6);
    }
    if (!foe.attack) this.seenAttack = null;
    if (this.reactPending) {
      this.reactTimer -= dt;
      if (this.reactTimer <= 0) {
        this.reactPending = false;
        const reach = foe.attack ? ATTACKS[foe.attack.kind].range + 0.5 : 0;
        if (foe.attack && dist < reach) {
          const roll = rng();
          if (roll < d.blockChance) this.blockTimer = 0.5;
          else if (roll < d.blockChance + d.dashChance) intent.dash = true;
        }
      }
    }
    if (this.blockTimer > 0 && !self.attack) intent.block = true;

    // Positioning: approach, keep spacing, and circle the opponent.
    if (this.strafeTimer <= 0) {
      this.strafeDir = rng() < 0.5 ? -1 : 1;
      this.strafeTimer = 0.8 + rng() * 1.4;
    }
    const speedScale = d.speed;
    if (!intent.block) {
      if (dist > 2.0) {
        intent.moveX = nx * speedScale; intent.moveZ = nz * speedScale;
      } else if (dist < 1.3) {
        intent.moveX = -nx * 0.6; intent.moveZ = -nz * 0.6;
      } else if (!self.attack) {
        intent.moveX = -nz * this.strafeDir * 0.35; intent.moveZ = nx * this.strafeDir * 0.35;
      }
    }

    // Attack decisions.
    if (this.thinkTimer <= 0 && !intent.block && !self.attack) {
      this.thinkTimer = (1.05 - d.aggression * 0.6) * (0.5 + rng());
      const canSpecial = d.allowSpecial !== false && self.energy >= ATTACKS.special.energyCost && dist < ATTACKS.special.range - 0.2;
      if (dist <= 2.1 || canSpecial) {
        if (rng() < d.aggression + 0.25) {
          if (canSpecial && rng() < 0.5 + d.aggression * 0.3) intent.attack = 'special';
          else if (dist <= 2.1) intent.attack = rng() < (d.heavyBias ?? 0.28) + d.aggression * 0.1 ? 'heavy' : 'light';
        }
      }
    }

    if (self.hp < 30 && dist < 1.6 && rng() < dt * d.dashChance * 4) intent.dash = true;
    if (rng() < dt * 0.04) intent.jump = true;

    return intent;
  }
}
