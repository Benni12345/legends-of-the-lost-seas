/**
 * Zentrales Balancing. Alle Formeln und Zahlen, die das Spielgefühl bestimmen,
 * stehen hier – so kannst du das Balancing ändern, ohne Systemcode anzufassen.
 */

export const XP_CURVE = {
  /** benötigte XP = base * level^exponent + linear * level */
  base: 25,
  exponent: 1.55,
  linear: 15,
  maxLevel: 300,
};

/** Benötigte Erfahrung, um von `level` auf `level + 1` zu kommen. */
export function xpToNextLevel(level: number): number {
  const { base, exponent, linear } = XP_CURVE;
  return Math.floor(base * Math.pow(level, exponent) + linear * level);
}

export const LEVEL_UP = {
  statPointsPerLevel: 3,
  hpPerLevel: 12,
  energyPerLevel: 3,
  attackPerLevel: 1.5,
};

export const ATTRIBUTES = {
  /** Jeder Punkt Nahkampf erhöht Faust-/Speerschaden um diesen Anteil */
  meleePerPoint: 0.04,
  swordPerPoint: 0.04,
  rangedPerPoint: 0.04,
  powerPerPoint: 0.05,
  /** Verteidigung: +HP und Schadensreduktion */
  defenseHpPerPoint: 10,
  defenseArmorPerPoint: 2,
  /** Spezialkräfte: +Energie */
  powerEnergyPerPoint: 4,
};

export const BASE_STATS = {
  hp: 100,
  energy: 100,
  energyRegen: 9,
  hpRegenOutOfCombat: 0.02, // Anteil max HP pro Sekunde
  outOfCombatDelay: 5,
};

export const COMBAT = {
  comboWindow: 0.55,
  comboMultipliers: [1.0, 1.1, 1.6],
  heavyMultiplier: 2.2,
  heavyCooldown: 1.4,
  heavyWindup: 0.45,
  dodgeEnergy: 12,
  dodgeCooldown: 0.55,
  dodgeDuration: 0.32,
  dodgeSpeed: 19,
  dodgeIFrames: 0.3,
  critChance: 0.07,
  critMultiplier: 1.6,
  hitstop: 0.045,
  armorConstant: 100,
  enemyLevelDamageScale: 0.08,
};

export const MOVEMENT = {
  walkSpeed: 7,
  sprintSpeed: 11,
  swimSpeed: 4.2,
  jumpSpeed: 11.5,
  gravity: 32,
  coyoteTime: 0.12,
  turnSpeed: 14,
};

export const MASTERY = {
  /** Mastery-XP pro verursachtem Schadenspunkt */
  xpPerDamage: 0.6,
  base: 60,
  exponent: 1.3,
  maxLevel: 100,
};

export function masteryToNext(level: number): number {
  return Math.floor(MASTERY.base * Math.pow(level, MASTERY.exponent));
}

/** Schadensreduktion durch Rüstung (0..1 Multiplikator). */
export function armorMultiplier(armor: number): number {
  return COMBAT.armorConstant / (COMBAT.armorConstant + Math.max(0, armor));
}

export const ECONOMY = {
  sellRatio: 0.4,
  essenceSwapCost: 300,
  inventorySlots: 30,
};

export const ADS = {
  /** CrazyGames: übliches Midgame-Intervall 3 Minuten */
  midgameMinIntervalMs: 3 * 60 * 1000,
};
