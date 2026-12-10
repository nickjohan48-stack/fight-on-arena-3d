import { ATTACKS, calculateDamage, advanceCombo } from '../combat.js';
import { COMBO_WINDOW } from './config.js';

// Decides what happens when an attack's active frame arrives.
// Pushes events (hit, block, whiff, dodge, guardBreak, ko) for the game to react to.
export function resolveAttack(attacker, defender, events) {
  const atk = attacker.attack;
  if (!atk) return;
  const kind = atk.kind;
  const def = ATTACKS[kind];

  const dx = defender.x - attacker.x;
  const dz = defender.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  const inRange = dist <= def.range && Math.abs(defender.y - attacker.y) < 1.6;
  const dot = dist > 0.001 ? (Math.sin(attacker.facing) * dx + Math.cos(attacker.facing) * dz) / dist : 1;

  if (defender.dead || !inRange || dot < 0.25) {
    events.push({ type: 'whiff', fighter: attacker, kind });
    return;
  }
  if (defender.invuln > 0) {
    events.push({ type: 'dodge', fighter: defender, attacker, kind });
    return;
  }

  const nx = dist > 0.001 ? dx / dist : Math.sin(attacker.facing);
  const nz = dist > 0.001 ? dz / dist : Math.cos(attacker.facing);
  const blocked = defender.blocking;
  const rawDamage = calculateDamage(kind, { blocked, combo: attacker.combo, guardEfficiency: def.guardEfficiency });
  const damage = Math.max(1, Math.round(rawDamage * (attacker.damageScale ?? 1)));
  const point = { x: defender.x - nx * 0.35, y: defender.y + 1.55, z: defender.z - nz * 0.35 };

  defender.hp = Math.max(0, defender.hp - damage);

  if (blocked) {
    defender.stamina = Math.max(0, defender.stamina - def.damage * 1.1);
    defender.kbx = nx * def.knockback * 0.35;
    defender.kbz = nz * def.knockback * 0.35;
    defender.invuln = 0.1;
    defender.hitstun = 0.08;
    attacker.energy = Math.min(100, attacker.energy + 3);
    events.push({ type: 'block', attacker, defender, kind, damage, point });
    if (defender.stamina <= 0) {
      defender.guardBreak = 1.0;
      defender.hitstun = 1.0;
      defender.blocking = false;
      events.push({ type: 'guardBreak', attacker, defender, point });
    }
  } else {
    const scale = Math.max(0.45, 1 - attacker.combo * 0.12);
    defender.hitstun = def.hitstun * scale;
    defender.invuln = 0.1;
    defender.attack = null;
    defender.buffered = null;
    defender.blocking = false;
    defender.kbx = nx * def.knockback;
    defender.kbz = nz * def.knockback;
    if (kind === 'special') defender.vy = Math.max(defender.vy, 4);
    attacker.energy = Math.min(100, attacker.energy + (def.energyGain ?? 0));
    defender.energy = Math.min(100, defender.energy + damage * 0.4);
    attacker.combo = advanceCombo(attacker.combo, attacker.comboTimer);
    attacker.comboTimer = COMBO_WINDOW;
    defender.combo = 0;
    defender.comboTimer = 0;
    events.push({ type: 'hit', attacker, defender, kind, step: atk.step, damage, combo: attacker.combo, point });
  }

  if (defender.hp <= 0 && !defender.dead) {
    defender.dead = true;
    defender.kbx = nx * 7;
    defender.kbz = nz * 7;
    defender.vy = 5;
    events.push({ type: 'ko', attacker, defender, point });
  }
}

// True when the attacker's current attack could touch this defender.
export function canReach(attacker, defender) {
  const atk = attacker.attack;
  if (!atk || defender.dead) return false;
  const def = ATTACKS[atk.kind];
  const dx = defender.x - attacker.x;
  const dz = defender.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  if (dist > def.range || Math.abs(defender.y - attacker.y) >= 1.6) return false;
  const dot = dist > 0.001 ? (Math.sin(attacker.facing) * dx + Math.cos(attacker.facing) * dz) / dist : 1;
  return dot >= 0.25;
}

// Open-world version: an attack may have several possible targets.
// Light and heavy attacks hit the nearest one; the special hits everyone in reach.
export function resolveAttackAgainst(attacker, defenders, events) {
  const atk = attacker.attack;
  if (!atk) return;
  const reachable = defenders
    .filter((d) => canReach(attacker, d))
    .sort((a, b) => Math.hypot(a.x - attacker.x, a.z - attacker.z) - Math.hypot(b.x - attacker.x, b.z - attacker.z));
  if (reachable.length === 0) {
    events.push({ type: 'whiff', fighter: attacker, kind: atk.kind });
    return;
  }
  const targets = atk.kind === 'special' ? reachable : [reachable[0]];
  targets.forEach((target) => resolveAttack(attacker, target, events));
}
