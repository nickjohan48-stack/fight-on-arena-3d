// -----------------------------------------------------------------------------
// Combat rules: attack data and pure helper functions (no graphics code).
// hitAt is the fraction of the attack animation at which the hit lands.
// -----------------------------------------------------------------------------

export const ATTACKS = Object.freeze({
  light: Object.freeze({
    damage: 8, cooldown: 0.32, duration: 0.28, energyGain: 8, range: 2.15, guardEfficiency: 0.78,
    hitAt: 0.4, knockback: 3.2, hitstun: 0.26, lunge: 0.45
  }),
  heavy: Object.freeze({
    damage: 16, cooldown: 0.62, duration: 0.48, energyGain: 13, range: 2.45, guardEfficiency: 0.78,
    hitAt: 0.5, knockback: 6.5, hitstun: 0.38, lunge: 0.7
  }),
  special: Object.freeze({
    damage: 25, cooldown: 1.05, duration: 0.62, energyCost: 50, energyGain: 0, range: 3.1, guardEfficiency: 0.78,
    hitAt: 0.5, knockback: 10, hitstun: 0.55, lunge: 1.1
  })
});

export const ATTACK_KINDS = Object.freeze(['light', 'heavy', 'special']);

export function canStartAttack(kind, energy = 0) {
  const attack = ATTACKS[kind];
  if (!attack) return false;
  return kind !== 'special' || energy >= attack.energyCost;
}

export function calculateDamage(kind, options = {}) {
  const attack = ATTACKS[kind];
  if (!attack) return 0;
  const base = attack.damage;
  if (!options.blocked) return Math.round(base * (1 + Math.min(options.combo ?? 0, 5) * 0.035));
  const efficiency = Math.max(0, Math.min(0.95, options.guardEfficiency ?? attack.guardEfficiency));
  return Math.max(1, Math.round(base * (1 - efficiency)));
}

export function advanceCombo(combo, remaining) {
  return remaining > 0 ? combo + 1 : 1;
}
