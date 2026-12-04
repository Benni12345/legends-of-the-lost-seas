import { PALETTE } from '../config/art';

export type NpcRole = 'quest' | 'shop' | 'essence';

export interface NpcLook {
  coat: number;
  trim: number;
  scarf: number;
  hair: number;
  pants: number;
  hairStyle: 'spiky' | 'long' | 'bald';
  scale: number;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  role: NpcRole;
  x: number;
  z: number;
  /** Blickrichtung in Radiant */
  facing: number;
  greeting: string;
  look: NpcLook;
  shopStock?: string[];
}

export const NPCS: NpcDef[] = [
  {
    id: 'mira', name: 'Mira', title: 'Hafenmeisterin', role: 'quest',
    x: 9, z: 6, facing: -2.4,
    greeting: 'Willkommen in Morgenriff, Abenteurer!',
    look: { coat: 0xc8463d, trim: PALETTE.heroCoatTrim, scarf: 0xffffff, hair: 0xe07b39, pants: 0x3a3247, hairStyle: 'long', scale: 0.95 },
  },
  {
    id: 'okko', name: 'Okko', title: 'Händler', role: 'shop',
    x: -11, z: 9, facing: 2.2,
    greeting: 'Klingen, Tränke, alles fair! Na ja, fast alles.',
    look: { coat: 0x6c8f3a, trim: 0xf2e2b0, scarf: 0xd9534f, hair: 0x2a2a2a, pants: 0x4a3a2a, hairStyle: 'bald', scale: 1.1 },
    shopStock: ['potion_small', 'potion_large', 'driftwood_blade', 'coral_sabre', 'shell_crossbow', 'tide_spear'],
  },
  {
    id: 'saya', name: 'Saya', title: 'Hüterin der Essenzen', role: 'essence',
    x: 0, z: -41, facing: 0,
    greeting: 'Die Essenzen spüren dich. Welche Kraft ruft nach dir?',
    look: { coat: 0x5b3fa8, trim: 0x8fe3ff, scarf: 0xb98cff, hair: 0xeef3ff, pants: 0x2b2448, hairStyle: 'long', scale: 0.92 },
  },
];
