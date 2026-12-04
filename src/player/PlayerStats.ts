/**
 * Reine Spielwerte des Spielers (keine Grafik).
 * Level, Erfahrung, Attribute, Währungen, Essenz und Mastery.
 */
import {
  ATTRIBUTES, BASE_STATS, LEVEL_UP, MASTERY, XP_CURVE, masteryToNext, xpToNextLevel,
} from '../config/balance';
import type { EventBus } from '../core/EventBus';
import { ESSENCES, type ElementId } from '../data/essences';
import type { WeaponType } from '../data/items';

export type AttributeId = 'melee' | 'defense' | 'sword' | 'ranged' | 'power';

export const ATTRIBUTE_INFO: Record<AttributeId, { label: string; hint: string }> = {
  melee: { label: 'Nahkampf', hint: 'Mehr Schaden mit Fäusten und Speeren.' },
  defense: { label: 'Verteidigung', hint: 'Mehr Lebenspunkte und weniger erlittener Schaden.' },
  sword: { label: 'Schwert', hint: 'Mehr Schaden mit Schwertern.' },
  ranged: { label: 'Fernkampf', hint: 'Mehr Schaden mit Fernkampfwaffen.' },
  power: { label: 'Spezialkräfte', hint: 'Mehr Schaden der Essenz-Fähigkeiten und mehr Energie.' },
};

export const ATTRIBUTE_IDS: AttributeId[] = ['melee', 'defense', 'sword', 'ranged', 'power'];

export interface MasteryState {
  level: number;
  xp: number;
}

export interface PlayerStatsData {
  level: number;
  xp: number;
  statPoints: number;
  attrs: Record<AttributeId, number>;
  gold: number;
  pearls: number;
  essence: ElementId | null;
  mastery: Partial<Record<ElementId, MasteryState>>;
}

export class PlayerStats {
  level = 1;
  xp = 0;
  statPoints = 0;
  attrs: Record<AttributeId, number> = { melee: 0, defense: 0, sword: 0, ranged: 0, power: 0 };
  gold = 0;
  pearls = 0;
  essence: ElementId | null = null;
  mastery: Partial<Record<ElementId, MasteryState>> = {};

  hp = BASE_STATS.hp;
  energy = BASE_STATS.energy;

  constructor(private bus?: EventBus) {}

  // ---------- abgeleitete Werte ----------
  get xpToNext(): number {
    return xpToNextLevel(this.level);
  }

  get maxHp(): number {
    return Math.round(
      BASE_STATS.hp + (this.level - 1) * LEVEL_UP.hpPerLevel + this.attrs.defense * ATTRIBUTES.defenseHpPerPoint,
    );
  }

  get maxEnergy(): number {
    return Math.round(
      BASE_STATS.energy + (this.level - 1) * LEVEL_UP.energyPerLevel + this.attrs.power * ATTRIBUTES.powerEnergyPerPoint,
    );
  }

  /** Rüstungswert für die Schadensreduktion */
  get armor(): number {
    return this.attrs.defense * ATTRIBUTES.defenseArmorPerPoint + this.level;
  }

  /** Grundangriffskraft durch Level */
  get attackPower(): number {
    return (this.level - 1) * LEVEL_UP.attackPerLevel;
  }

  /** Schadensmultiplikator für einen Waffentyp */
  weaponMultiplier(type: WeaponType): number {
    switch (type) {
      case 'sword': return 1 + this.attrs.sword * ATTRIBUTES.swordPerPoint;
      case 'ranged': return 1 + this.attrs.ranged * ATTRIBUTES.rangedPerPoint;
      case 'fist':
      case 'spear':
      default: return 1 + this.attrs.melee * ATTRIBUTES.meleePerPoint;
    }
  }

  get powerMultiplier(): number {
    return 1 + this.attrs.power * ATTRIBUTES.powerPerPoint;
  }

  // ---------- Fortschritt ----------
  /** Gibt die Anzahl erreichter Level-ups zurück. */
  addXp(amount: number): number {
    if (amount <= 0 || this.level >= XP_CURVE.maxLevel) return 0;
    this.xp += Math.round(amount);
    this.bus?.emit('xpGained', { amount: Math.round(amount) });
    let ups = 0;
    while (this.level < XP_CURVE.maxLevel && this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.statPoints += LEVEL_UP.statPointsPerLevel;
      ups++;
    }
    if (this.level >= XP_CURVE.maxLevel) this.xp = 0;
    if (ups > 0) {
      this.hp = this.maxHp;
      this.energy = this.maxEnergy;
      this.bus?.emit('levelUp', { level: this.level });
    }
    return ups;
  }

  allocate(attr: AttributeId, points = 1): boolean {
    if (points <= 0 || this.statPoints < points) return false;
    const hpRatio = this.hp / this.maxHp;
    this.attrs[attr] += points;
    this.statPoints -= points;
    // Prozentuale Lebenspunkte beibehalten, wenn max HP steigt
    this.hp = Math.min(this.maxHp, Math.round(this.maxHp * hpRatio));
    return true;
  }

  addGold(delta: number): boolean {
    if (this.gold + delta < 0) return false;
    this.gold += delta;
    this.bus?.emit('goldChanged', { gold: this.gold, delta });
    return true;
  }

  addPearls(delta: number): boolean {
    if (this.pearls + delta < 0) return false;
    this.pearls += delta;
    return true;
  }

  // ---------- Essenz & Mastery ----------
  getMastery(id: ElementId): MasteryState {
    let m = this.mastery[id];
    if (!m) {
      m = { level: 1, xp: 0 };
      this.mastery[id] = m;
    }
    return m;
  }

  addMasteryXp(id: ElementId, amount: number): void {
    const m = this.getMastery(id);
    if (m.level >= MASTERY.maxLevel) return;
    const before = m.level;
    m.xp += amount;
    while (m.level < MASTERY.maxLevel && m.xp >= masteryToNext(m.level)) {
      m.xp -= masteryToNext(m.level);
      m.level++;
    }
    if (m.level > before) {
      this.bus?.emit('masteryUp', { essence: id, level: m.level });
      for (const ab of ESSENCES[id].abilities) {
        if (ab.unlockMastery > before && ab.unlockMastery <= m.level) {
          this.bus?.emit('abilityUnlocked', { abilityId: ab.id, name: ab.name });
        }
      }
    }
  }

  isAbilityUnlocked(id: ElementId, slot: number): boolean {
    const ab = ESSENCES[id].abilities[slot];
    return !!ab && this.getMastery(id).level >= ab.unlockMastery;
  }

  // ---------- Speichern ----------
  toData(): PlayerStatsData {
    return {
      level: this.level,
      xp: this.xp,
      statPoints: this.statPoints,
      attrs: { ...this.attrs },
      gold: this.gold,
      pearls: this.pearls,
      essence: this.essence,
      mastery: JSON.parse(JSON.stringify(this.mastery)),
    };
  }

  load(d: Partial<PlayerStatsData>): void {
    this.level = Math.max(1, Math.min(XP_CURVE.maxLevel, d.level ?? 1));
    this.xp = Math.max(0, d.xp ?? 0);
    this.statPoints = Math.max(0, d.statPoints ?? 0);
    this.attrs = { melee: 0, defense: 0, sword: 0, ranged: 0, power: 0, ...(d.attrs ?? {}) };
    this.gold = Math.max(0, d.gold ?? 0);
    this.pearls = Math.max(0, d.pearls ?? 0);
    this.essence = d.essence && d.essence in ESSENCES ? d.essence : null;
    this.mastery = d.mastery ?? {};
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
  }
}
