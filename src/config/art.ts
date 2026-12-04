/**
 * Zentrale Farbpalette ("Sunlit Toon Seas").
 * Alle Modelle, Inseln, Effekte und das HUD greifen auf diese Werte zu,
 * damit das Spiel aus einem Guss wirkt. Siehe docs/ART_DIRECTION.md.
 */
export const PALETTE = {
  // Himmel & Licht
  skyTop: 0x3d9be9,
  skyHorizon: 0xcdeeff,
  skyBottom: 0x9fd8f0,
  sun: 0xfff3d6,
  fog: 0xbfe6f7,

  // Meer
  oceanDeep: 0x0b5e8c,
  oceanMid: 0x1fa4c9,
  oceanShallow: 0x3fe0d0,
  foam: 0xeafcff,

  // Land
  seabed: 0xe8d6a3,
  sand: 0xf4d9a0,
  sandDark: 0xe0bf7d,
  grass: 0x6ccb5f,
  grassDark: 0x3e9e4f,
  forest: 0x2f8a4a,
  rock: 0x9a8877,
  rockDark: 0x6f6258,
  cliff: 0xb79b7e,
  snow: 0xf3f8ff,
  ice: 0xa9e4ff,
  desert: 0xf0c27b,
  desertDark: 0xd99a55,
  volcanic: 0x4a3a3f,
  lava: 0xff6a2a,

  // Bauwerke
  wood: 0xa0643a,
  woodDark: 0x6e4226,
  plank: 0xc98d55,
  roofRed: 0xd9534f,
  roofTeal: 0x2bb3a8,
  wall: 0xfff2dc,
  stone: 0xc9c2b5,

  // Charaktere
  skin: 0xffd9b8,
  hair: 0x3b2a26,
  heroCoat: 0x1f7a8c,
  heroCoatTrim: 0xffc94a,
  heroScarf: 0xff7a3d,
  heroPants: 0x2b2f45,
  boots: 0x5a3a26,
  outline: 0x1a1426,

  // Gegner
  golemStone: 0x6b7a8f,
  golemStoneDark: 0x4a5566,
  crystalPink: 0xff5fa2,
  crystalCyan: 0x5ff2ff,
  mossGreen: 0x5c9e4a,
  eyeGlow: 0xfff27a,

  // Elemente (Kräfte)
  emberCore: 0xffd23f,
  emberMid: 0xff7a1a,
  emberDark: 0xd8321e,
  frostCore: 0xffffff,
  frostMid: 0x8fe3ff,
  frostDark: 0x3b8fd9,
  stormCore: 0xfff27a,
  stormMid: 0xb98cff,
  stormDark: 0x6a3df0,

  // Telegraphen / Gefahr
  danger: 0xff3b4e,
  dangerSoft: 0xff8a5c,

  // Seltenheiten
  rarity: {
    common: 0xb8c2cc,
    uncommon: 0x6fdc6f,
    rare: 0x4fa8ff,
    epic: 0xb46bff,
    legendary: 0xffb02e,
    mythic: 0xff4d6d,
  },
} as const;

/** Hex-Zahl zu CSS-Farbstring. */
export function css(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0');
}
