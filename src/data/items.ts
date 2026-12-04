export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Gewöhnlich',
  uncommon: 'Ungewöhnlich',
  rare: 'Selten',
  epic: 'Episch',
  legendary: 'Legendär',
  mythic: 'Mythisch',
};

export type WeaponType = 'fist' | 'sword' | 'spear' | 'ranged';

export interface WeaponStats {
  type: WeaponType;
  damage: number;
  /** Multiplikator auf die Angriffsgeschwindigkeit (1 = normal) */
  speed: number;
  /** Reichweite in Metern (bei Fernkampf: Projektil-Reichweite) */
  range: number;
  /** Farbe der Klinge / des Projektils */
  color: number;
  /** Optionaler Zusatzeffekt beim dritten Kombotreffer */
  special?: 'shockwave' | 'pierce' | 'cleave';
}

export type ItemType = 'weapon' | 'consumable' | 'material';

export interface ItemDef {
  id: string;
  name: string;
  type: ItemType;
  rarity: Rarity;
  description: string;
  /** Kaufpreis in Gold (Verkauf = value * sellRatio) */
  value: number;
  stackable: boolean;
  maxStack: number;
  weapon?: WeaponStats;
  /** Heilung in Prozent der max. HP */
  healPercent?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  fists: {
    id: 'fists', name: 'Bloße Fäuste', type: 'weapon', rarity: 'common',
    description: 'Kein Schwert, kein Problem.', value: 0, stackable: false, maxStack: 1,
    weapon: { type: 'fist', damage: 6, speed: 1.25, range: 1.9, color: 0xffd9b8 },
  },
  driftwood_blade: {
    id: 'driftwood_blade', name: 'Treibholzklinge', type: 'weapon', rarity: 'common',
    description: 'Ein grob geschliffenes Kurzschwert. Besser als nichts.', value: 50, stackable: false, maxStack: 1,
    weapon: { type: 'sword', damage: 10, speed: 1.0, range: 2.4, color: 0xd8dde6 },
  },
  coral_sabre: {
    id: 'coral_sabre', name: 'Korallensäbel', type: 'weapon', rarity: 'uncommon',
    description: 'Leicht und schnell. Der dritte Hieb trifft im weiten Bogen.', value: 420, stackable: false, maxStack: 1,
    weapon: { type: 'sword', damage: 15, speed: 1.15, range: 2.6, color: 0xff8fa8, special: 'cleave' },
  },
  tide_spear: {
    id: 'tide_spear', name: 'Gezeitenspeer', type: 'weapon', rarity: 'rare',
    description: 'Große Reichweite. Der dritte Stoß durchbohrt mehrere Gegner.', value: 900, stackable: false, maxStack: 1,
    weapon: { type: 'spear', damage: 19, speed: 0.9, range: 3.6, color: 0x5fe0ff, special: 'pierce' },
  },
  shell_crossbow: {
    id: 'shell_crossbow', name: 'Muschelarmbrust', type: 'weapon', rarity: 'uncommon',
    description: 'Fernkampfwaffe. Skaliert mit dem Attribut Fernkampf.', value: 550, stackable: false, maxStack: 1,
    weapon: { type: 'ranged', damage: 11, speed: 1.0, range: 32, color: 0xffe08a },
  },
  crystal_blade: {
    id: 'crystal_blade', name: 'Kristallklinge', type: 'weapon', rarity: 'epic',
    description: 'Aus dem Herzen des Kristallkolosses geschlagen. Der dritte Hieb löst eine Schockwelle aus.',
    value: 2500, stackable: false, maxStack: 1,
    weapon: { type: 'sword', damage: 28, speed: 1.05, range: 2.8, color: 0xff5fa2, special: 'shockwave' },
  },
  potion_small: {
    id: 'potion_small', name: 'Kleiner Heiltrank', type: 'consumable', rarity: 'common',
    description: 'Stellt 35 % der Lebenspunkte wieder her.', value: 25, stackable: true, maxStack: 20, healPercent: 0.35,
  },
  potion_large: {
    id: 'potion_large', name: 'Großer Heiltrank', type: 'consumable', rarity: 'uncommon',
    description: 'Stellt 70 % der Lebenspunkte wieder her.', value: 70, stackable: true, maxStack: 20, healPercent: 0.7,
  },
  crystal_shard: {
    id: 'crystal_shard', name: 'Kristallsplitter', type: 'material', rarity: 'common',
    description: 'Glimmt schwach. Von Golemlingen fallen gelassen.', value: 8, stackable: true, maxStack: 99,
  },
  colossus_core: {
    id: 'colossus_core', name: 'Kolosskern', type: 'material', rarity: 'rare',
    description: 'Pulsierendes Kristallherz. Wertvoll für Schmiede (später).', value: 300, stackable: true, maxStack: 99,
  },
};

export function getItem(id: string): ItemDef {
  const def = ITEMS[id];
  if (!def) throw new Error(`Unbekanntes Item: ${id}`);
  return def;
}
