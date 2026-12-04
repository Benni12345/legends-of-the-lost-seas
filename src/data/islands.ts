export type Biome = 'tropical' | 'forest' | 'desert' | 'snow' | 'volcano' | 'crystal';

export interface SpawnDef {
  enemyId: string;
  x: number;
  z: number;
  count: number;
  radius: number;
}

export interface FlattenZone {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface IslandDef {
  id: string;
  name: string;
  sea: 1 | 2 | 3;
  recommendedLevel: number;
  biome: Biome;
  x: number;
  z: number;
  radius: number;
  /** maximale Hügelhöhe */
  height: number;
  /** Stärke der Küstenverformung (0 = rund) */
  coastWarp: number;
  seed: number;
  description: string;
  landmark: string;
  mood: string;
  spawns: SpawnDef[];
  flatten: FlattenZone[];
  /** true = hat bereits Inhalte (NPCs, Gegner, Quests) */
  hasContent: boolean;
}

export interface SeaDef {
  id: 1 | 2 | 3;
  name: string;
  minLevel: number;
  description: string;
  unlocked: boolean;
}

export const SEAS: SeaDef[] = [
  { id: 1, name: 'Azurgürtel', minLevel: 1, description: 'Ruhige, türkisfarbene Gewässer voller junger Abenteurer.', unlocked: true },
  { id: 2, name: 'Sturmweite', minLevel: 60, description: 'Große Städte, Festungen und Ruinen hinter der Sturmwand.', unlocked: false },
  { id: 3, name: 'Abyssale Krone', minLevel: 150, description: 'Das Ende der Karten. Hier warten die mächtigsten Wesen.', unlocked: false },
];

/** Radius des ersten Meeres. Dahinter liegt die Sturmwand. */
export const FIRST_SEA_RADIUS = 480;

export const ISLANDS: IslandDef[] = [
  {
    id: 'dawnreef', name: 'Morgenriff', sea: 1, recommendedLevel: 1, biome: 'tropical',
    x: 0, z: 0, radius: 78, height: 7, coastWarp: 0.12, seed: 11,
    description: 'Eine sonnige Insel mit Hafendorf. Hier beginnt jede Legende.',
    landmark: 'Der Steinbogen am Weststrand', mood: 'warm, Möwen, sanfte Wellen',
    spawns: [
      { enemyId: 'golemling', x: -36, z: -26, count: 5, radius: 9 },
      { enemyId: 'golemling', x: 22, z: 42, count: 4, radius: 8 },
    ],
    flatten: [{ x: 0, z: 0, r: 22, h: 2.2 }, { x: 0, z: -44, r: 8, h: 5.5 }],
    hasContent: true,
  },
  {
    id: 'crystal_cliff', name: 'Kristallklippe', sea: 1, recommendedLevel: 7, biome: 'crystal',
    x: 175, z: -120, radius: 48, height: 9, coastWarp: 0.18, seed: 23,
    description: 'Eine zerklüftete Insel, durchzogen von leuchtenden Kristallen. Ein Koloss bewacht sie.',
    landmark: 'Die Kristallarena', mood: 'mystisch, Kristallklingen, tiefes Grollen',
    spawns: [{ enemyId: 'moss_golem', x: 158, z: -92, count: 3, radius: 6 }],
    flatten: [{ x: 178, z: -124, r: 21, h: 3.2 }],
    hasContent: true,
  },
  {
    id: 'emerald_grove', name: 'Smaragdhain', sea: 1, recommendedLevel: 10, biome: 'forest',
    x: -235, z: 70, radius: 88, height: 12, coastWarp: 0.2, seed: 37,
    description: 'Dichte Wälder und verborgene Pfade.', landmark: 'Der Uralte Baum',
    mood: 'Vogelgezwitscher, rauschende Blätter', spawns: [], flatten: [], hasContent: false,
  },
  {
    id: 'sunridge', name: 'Sonnenkamm', sea: 1, recommendedLevel: 20, biome: 'desert',
    x: 60, z: 285, radius: 92, height: 8, coastWarp: 0.22, seed: 41,
    description: 'Dünen, Oasen und versunkene Tempel.', landmark: 'Die Oase der Säulen',
    mood: 'heißer Wind, Trommeln', spawns: [], flatten: [], hasContent: false,
  },
  {
    id: 'frostwatch', name: 'Frostwacht', sea: 1, recommendedLevel: 30, biome: 'snow',
    x: -150, z: -280, radius: 82, height: 24, coastWarp: 0.16, seed: 53,
    description: 'Verschneite Gipfel mit einem Bergdorf.', landmark: 'Die Gletscherfestung',
    mood: 'Schneesturm, Glocken', spawns: [], flatten: [], hasContent: false,
  },
  {
    id: 'emberfang', name: 'Glutschlund', sea: 1, recommendedLevel: 40, biome: 'volcano',
    x: 320, z: 140, radius: 76, height: 36, coastWarp: 0.14, seed: 67,
    description: 'Ein aktiver Vulkan. Lava und Asche.', landmark: 'Der Krater',
    mood: 'Grollen, Feuer, Trommeln', spawns: [], flatten: [], hasContent: false,
  },
];

export function getIsland(id: string): IslandDef {
  const i = ISLANDS.find((x) => x.id === id);
  if (!i) throw new Error(`Unbekannte Insel: ${id}`);
  return i;
}
