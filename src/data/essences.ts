/**
 * Essenzen = die besonderen Kräfte des Spiels.
 * Eine Essenz hat 4 Fähigkeiten (Q/E/R/F), die über Mastery freigeschaltet werden.
 * Neue Essenzen (Wind, Erde, Schatten, Licht, ...) werden einfach hier als Daten ergänzt.
 */
import { PALETTE } from '../config/art';

export type ElementId = 'ember' | 'frost' | 'storm';

export type EffectType =
  | 'projectile'   // fliegt geradeaus, explodiert optional
  | 'cone'         // Kegel vor dem Spieler
  | 'aoe_self'     // Fläche um den Spieler
  | 'aoe_target'   // verzögerter Einschlag am Zielpunkt
  | 'line'         // durchdringende Linie
  | 'zone'         // bleibende Schadenszone mit Ticks
  | 'dash'         // Sprint mit Schaden entlang des Weges
  | 'chain'        // springt zwischen Gegnern
  | 'multi_strike';// mehrere Einschläge im Umkreis

export type AbilityAnim = 'cast_forward' | 'cast_up' | 'slam' | 'dash';

export interface AbilityDef {
  id: string;
  name: string;
  description: string;
  damage: number;
  cooldown: number;
  energy: number;
  range: number;
  radius: number;
  effect: EffectType;
  anim: AbilityAnim;
  /** benötigte Mastery-Stufe der Essenz */
  unlockMastery: number;
  projectileSpeed?: number;
  projectileCount?: number;
  spreadDeg?: number;
  explodeRadius?: number;
  delay?: number;
  ticks?: number;
  tickInterval?: number;
  chainCount?: number;
  chainFalloff?: number;
  strikes?: number;
  coneAngleDeg?: number;
  width?: number;
  slow?: { amount: number; duration: number };
}

export interface EssenceDef {
  id: ElementId;
  name: string;
  title: string;
  description: string;
  colors: { core: number; mid: number; dark: number };
  abilities: [AbilityDef, AbilityDef, AbilityDef, AbilityDef];
}

export const ESSENCES: Record<ElementId, EssenceDef> = {
  ember: {
    id: 'ember',
    name: 'Glutessenz',
    title: 'Herz des Leuchtfeuers',
    description: 'Hoher Flächenschaden und explosive Treffer. Ideal gegen Gruppen.',
    colors: { core: PALETTE.emberCore, mid: PALETTE.emberMid, dark: PALETTE.emberDark },
    abilities: [
      { id: 'ember_q', name: 'Glutkugel', description: 'Schleudert eine Feuerkugel, die beim Aufprall explodiert.',
        damage: 28, cooldown: 1.2, energy: 12, range: 30, radius: 0.6, effect: 'projectile', anim: 'cast_forward',
        unlockMastery: 1, projectileSpeed: 28, explodeRadius: 2.4 },
      { id: 'ember_e', name: 'Flammenstoß', description: 'Ein Feuerkegel versengt alles direkt vor dir.',
        damage: 42, cooldown: 5, energy: 20, range: 7, radius: 7, effect: 'cone', anim: 'cast_forward',
        unlockMastery: 2, coneAngleDeg: 70 },
      { id: 'ember_r', name: 'Feuerkreis', description: 'Ein Ring aus Flammen bricht um dich herum aus.',
        damage: 58, cooldown: 9, energy: 30, range: 0, radius: 5.5, effect: 'aoe_self', anim: 'slam',
        unlockMastery: 4 },
      { id: 'ember_f', name: 'Meteorfall', description: 'Ruft einen Meteor herab, der nach kurzer Zeit einschlägt.',
        damage: 125, cooldown: 16, energy: 45, range: 14, radius: 5, effect: 'aoe_target', anim: 'cast_up',
        unlockMastery: 6, delay: 0.9 },
    ],
  },
  frost: {
    id: 'frost',
    name: 'Frostessenz',
    title: 'Atem des Gletschers',
    description: 'Verlangsamt Gegner und kontrolliert das Schlachtfeld.',
    colors: { core: PALETTE.frostCore, mid: PALETTE.frostMid, dark: PALETTE.frostDark },
    abilities: [
      { id: 'frost_q', name: 'Eissplitter', description: 'Drei Splitter im Fächer. Verlangsamt kurz.',
        damage: 15, cooldown: 1.4, energy: 12, range: 26, radius: 0.45, effect: 'projectile', anim: 'cast_forward',
        unlockMastery: 1, projectileSpeed: 32, projectileCount: 3, spreadDeg: 14, slow: { amount: 0.3, duration: 2 } },
      { id: 'frost_e', name: 'Frostnova', description: 'Eine Kältewelle um dich herum verlangsamt Gegner stark.',
        damage: 30, cooldown: 7, energy: 25, range: 0, radius: 5, effect: 'aoe_self', anim: 'slam',
        unlockMastery: 2, slow: { amount: 0.6, duration: 3 } },
      { id: 'frost_r', name: 'Gletscherlanze', description: 'Eine Eislanze durchbohrt alle Gegner in einer Linie.',
        damage: 64, cooldown: 8, energy: 28, range: 16, radius: 0.8, effect: 'line', anim: 'cast_forward',
        unlockMastery: 4, width: 1.8 },
      { id: 'frost_f', name: 'Eissturm', description: 'Ein Schneesturm wütet am Zielort und trifft mehrfach.',
        damage: 18, cooldown: 18, energy: 50, range: 12, radius: 5.5, effect: 'zone', anim: 'cast_up',
        unlockMastery: 6, ticks: 8, tickInterval: 0.5, slow: { amount: 0.5, duration: 1 } },
    ],
  },
  storm: {
    id: 'storm',
    name: 'Sturmessenz',
    title: 'Ruf des Donnervogels',
    description: 'Extrem schnell und beweglich. Springt zwischen Gegnern hin und her.',
    colors: { core: PALETTE.stormCore, mid: PALETTE.stormMid, dark: PALETTE.stormDark },
    abilities: [
      { id: 'storm_q', name: 'Funkenpfeil', description: 'Ein blitzschnelles Geschoss mit kurzer Abklingzeit.',
        damage: 22, cooldown: 0.8, energy: 10, range: 34, radius: 0.5, effect: 'projectile', anim: 'cast_forward',
        unlockMastery: 1, projectileSpeed: 48 },
      { id: 'storm_e', name: 'Blitzschritt', description: 'Du wirst zum Blitz und triffst alles auf deinem Weg.',
        damage: 36, cooldown: 6, energy: 20, range: 10, radius: 1.8, effect: 'dash', anim: 'dash',
        unlockMastery: 2 },
      { id: 'storm_r', name: 'Kettenblitz', description: 'Springt auf bis zu 4 Gegner über.',
        damage: 52, cooldown: 8, energy: 30, range: 14, radius: 9, effect: 'chain', anim: 'cast_forward',
        unlockMastery: 4, chainCount: 4, chainFalloff: 0.8 },
      { id: 'storm_f', name: 'Donnergericht', description: 'Sechs Blitze schlagen um dich herum ein.',
        damage: 46, cooldown: 17, energy: 50, range: 9, radius: 2.6, effect: 'multi_strike', anim: 'cast_up',
        unlockMastery: 6, strikes: 6, delay: 0.25 },
    ],
  },
};

export const ESSENCE_LIST: ElementId[] = ['ember', 'frost', 'storm'];
