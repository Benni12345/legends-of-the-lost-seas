import { PALETTE } from '../config/art';

export interface DropDef {
  itemId: string;
  chance: number;
  min: number;
  max: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  level: number;
  hp: number;
  damage: number;
  defense: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  /** Ausholzeit = sichtbare Angriffsvorbereitung */
  attackWindup: number;
  aggroRange: number;
  leashRange: number;
  xp: number;
  gold: number;
  pearls?: number;
  respawn: number;
  model: 'golem';
  scale: number;
  colors: { body: number; dark: number; crystal: number };
  drops: DropDef[];
  boss?: boolean;
}

export const ENEMIES: Record<string, EnemyDef> = {
  golemling: {
    id: 'golemling', name: 'Golemling', level: 2,
    hp: 60, damage: 8, defense: 4, speed: 3.4,
    attackRange: 1.9, attackCooldown: 1.6, attackWindup: 0.55,
    aggroRange: 13, leashRange: 26,
    xp: 30, gold: 12, respawn: 14,
    model: 'golem', scale: 0.85,
    colors: { body: PALETTE.golemStone, dark: PALETTE.golemStoneDark, crystal: PALETTE.crystalCyan },
    drops: [
      { itemId: 'crystal_shard', chance: 0.7, min: 1, max: 2 },
      { itemId: 'potion_small', chance: 0.08, min: 1, max: 1 },
    ],
  },
  moss_golem: {
    id: 'moss_golem', name: 'Moosgolem', level: 6,
    hp: 170, damage: 15, defense: 10, speed: 3.0,
    attackRange: 2.3, attackCooldown: 1.9, attackWindup: 0.7,
    aggroRange: 14, leashRange: 28,
    xp: 60, gold: 26, respawn: 18,
    model: 'golem', scale: 1.15,
    colors: { body: PALETTE.mossGreen, dark: 0x3c6b33, crystal: PALETTE.crystalPink },
    drops: [
      { itemId: 'crystal_shard', chance: 0.9, min: 1, max: 3 },
      { itemId: 'potion_small', chance: 0.15, min: 1, max: 1 },
    ],
  },
  crystal_colossus: {
    id: 'crystal_colossus', name: 'Brakka, der Kristallkoloss', level: 8,
    hp: 1900, damage: 26, defense: 14, speed: 3.2,
    attackRange: 4.2, attackCooldown: 2.2, attackWindup: 1.0,
    aggroRange: 26, leashRange: 34,
    xp: 1200, gold: 600, pearls: 10, respawn: 120,
    model: 'golem', scale: 3.1,
    colors: { body: 0x55607a, dark: 0x343c4f, crystal: PALETTE.crystalPink },
    drops: [
      { itemId: 'crystal_blade', chance: 1, min: 1, max: 1 },
      { itemId: 'colossus_core', chance: 1, min: 1, max: 1 },
      { itemId: 'potion_large', chance: 1, min: 2, max: 3 },
    ],
    boss: true,
  },
};
