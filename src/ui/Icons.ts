/**
 * Eigene, einfache SVG-Icons (keine Emojis, keine fremden Assets).
 */
import { css } from '../config/art';
import type { EffectType } from '../data/essences';
import type { ItemDef } from '../data/items';

const svg = (inner: string, vb = '0 0 32 32') =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export function abilityIcon(effect: EffectType, color: number, core: number): string {
  const c = css(color);
  const k = css(core);
  switch (effect) {
    case 'projectile':
      return svg(`<path d="M4 22 L14 16" stroke="${c}" stroke-width="3" opacity=".6"/><path d="M6 27 L15 20" stroke="${c}" stroke-width="2" opacity=".4"/><circle cx="20" cy="12" r="7" fill="${c}"/><circle cx="21" cy="11" r="3.5" fill="${k}"/>`);
    case 'cone':
      return svg(`<path d="M5 16 L28 5 Q31 16 28 27 Z" fill="${c}" opacity=".85"/><path d="M5 16 L22 10 Q24 16 22 22 Z" fill="${k}"/>`);
    case 'aoe_self':
      return svg(`<circle cx="16" cy="16" r="12" stroke="${c}" stroke-width="3"/><circle cx="16" cy="16" r="6" stroke="${k}" stroke-width="3"/><circle cx="16" cy="16" r="2" fill="${k}"/>`);
    case 'aoe_target':
      return svg(`<ellipse cx="16" cy="25" rx="11" ry="4" stroke="${c}" stroke-width="2.5"/><circle cx="21" cy="9" r="6" fill="${c}"/><circle cx="22" cy="8" r="3" fill="${k}"/><path d="M17 13 L12 22" stroke="${c}" stroke-width="3"/>`);
    case 'line':
      return svg(`<path d="M4 28 L26 6" stroke="${c}" stroke-width="5"/><path d="M26 6 L18 8 M26 6 L24 14" stroke="${k}" stroke-width="3"/>`);
    case 'zone':
      return svg(`<path d="M6 14 Q6 7 13 8 Q15 3 21 5 Q28 5 27 12 Q30 17 24 18 L9 18 Q4 18 6 14Z" fill="${c}"/><path d="M10 23 l2 4 M16 22 l2 5 M22 23 l2 4" stroke="${k}" stroke-width="2.5"/>`);
    case 'dash':
      return svg(`<path d="M5 8 L13 16 L5 24" stroke="${c}" stroke-width="3.5"/><path d="M13 8 L21 16 L13 24" stroke="${k}" stroke-width="3.5"/><path d="M21 8 L29 16 L21 24" stroke="${c}" stroke-width="3.5"/>`);
    case 'chain':
      return svg(`<path d="M3 20 L10 12 L15 19 L22 9 L29 15" stroke="${c}" stroke-width="3"/><circle cx="10" cy="12" r="2.5" fill="${k}"/><circle cx="22" cy="9" r="2.5" fill="${k}"/><circle cx="29" cy="15" r="2.5" fill="${k}"/>`);
    case 'multi_strike':
      return svg(`<path d="M9 3 L6 13 L10 13 L7 22" stroke="${c}" stroke-width="2.5"/><path d="M20 4 L16 15 L21 15 L17 27" stroke="${k}" stroke-width="3"/><path d="M27 8 L25 15 L28 15 L26 21" stroke="${c}" stroke-width="2.2"/>`);
  }
}

export function elementIcon(id: 'ember' | 'frost' | 'storm', color: number): string {
  const c = css(color);
  if (id === 'ember') return svg(`<path d="M16 3 C22 10 26 14 24 21 C22 28 10 29 8 21 C7 16 11 14 11 9 C14 12 14 15 16 15 C17 11 15 7 16 3Z" fill="${c}"/>`);
  if (id === 'frost') return svg(`<path d="M16 3 V29 M4.7 9.5 L27.3 22.5 M4.7 22.5 L27.3 9.5 M12 5 L16 9 L20 5 M12 27 L16 23 L20 27" stroke="${c}" stroke-width="2.6"/>`);
  return svg(`<path d="M19 2 L7 18 L15 18 L12 30 L25 13 L17 13 Z" fill="${c}"/>`);
}

export function itemIcon(item: ItemDef, color: number): string {
  const c = css(color);
  if (item.type === 'weapon') {
    switch (item.weapon?.type) {
      case 'sword':
        return svg(`<path d="M24 4 L28 4 L28 8 L12 24 L8 20 Z" fill="${c}"/><path d="M6 18 L14 26" stroke="#ffc94a" stroke-width="3"/><path d="M5 27 L9 23" stroke="#6e4226" stroke-width="4"/>`);
      case 'spear':
        return svg(`<path d="M5 27 L22 10" stroke="#a0643a" stroke-width="3"/><path d="M20 6 L28 4 L26 12 L21 13 Z" fill="${c}"/>`);
      case 'ranged':
        return svg(`<path d="M8 6 Q26 6 26 24" stroke="${c}" stroke-width="3"/><path d="M8 6 L26 24" stroke="#fff" stroke-width="1.2"/><path d="M6 26 L20 12" stroke="#a0643a" stroke-width="3"/>`);
      default:
        return svg(`<path d="M10 12 Q10 6 16 6 Q22 6 22 12 L22 20 Q22 26 16 26 Q10 26 10 20 Z" fill="${c}"/><path d="M10 14 H22 M10 18 H22" stroke="#00000044" stroke-width="2"/>`);
    }
  }
  if (item.type === 'consumable') {
    return svg(`<path d="M13 4 H19 V9 Q26 12 26 19 Q26 28 16 28 Q6 28 6 19 Q6 12 13 9 Z" fill="${c}" stroke="#fff" stroke-width="1.5"/><path d="M8 19 Q16 15 24 19 Q24 26 16 26 Q8 26 8 19Z" fill="#ff4d6d"/>`);
  }
  if (item.id === 'colossus_core') {
    return svg(`<path d="M16 3 L26 12 L22 27 L10 27 L6 12 Z" fill="${c}"/><path d="M16 3 L16 27 M6 12 L26 12" stroke="#ffffff66" stroke-width="1.5"/>`);
  }
  return svg(`<path d="M16 3 L23 14 L16 29 L9 14 Z" fill="${c}"/><path d="M16 3 L16 29" stroke="#ffffff88" stroke-width="1.5"/>`);
}

export const UI_ICONS = {
  map: svg(`<path d="M4 7 L11 4 L21 8 L28 5 V25 L21 28 L11 24 L4 27 Z" stroke="#fff" stroke-width="2.2"/><path d="M11 4 V24 M21 8 V28" stroke="#fff" stroke-width="2"/>`),
  gear: svg(`<circle cx="16" cy="16" r="5" stroke="#fff" stroke-width="2.4"/><path d="M16 3 V8 M16 24 V29 M3 16 H8 M24 16 H29 M6.8 6.8 L10.3 10.3 M21.7 21.7 L25.2 25.2 M6.8 25.2 L10.3 21.7 M21.7 10.3 L25.2 6.8" stroke="#fff" stroke-width="2.6"/>`),
  bag: svg(`<path d="M7 11 H25 L23 28 H9 Z" stroke="#fff" stroke-width="2.2"/><path d="M12 11 Q12 4 16 4 Q20 4 20 11" stroke="#fff" stroke-width="2.2"/>`),
  sword: svg(`<path d="M24 4 L28 4 L28 8 L12 24 L8 20 Z" fill="#fff"/><path d="M6 18 L14 26" stroke="#ffc94a" stroke-width="3"/>`),
  heavy: svg(`<circle cx="16" cy="16" r="11" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M22 6 L26 6 L26 10 L14 22 L10 18 Z" fill="#fff"/>`),
  dodge: svg(`<path d="M6 22 Q16 2 26 14" stroke="#fff" stroke-width="3"/><path d="M26 14 L19 13 M26 14 L25 7" stroke="#fff" stroke-width="3"/>`),
  jump: svg(`<path d="M16 27 V7 M8 14 L16 6 L24 14" stroke="#fff" stroke-width="3.2"/>`),
  potion: svg(`<path d="M13 4 H19 V9 Q26 12 26 19 Q26 28 16 28 Q6 28 6 19 Q6 12 13 9 Z" fill="#ff4d6d" stroke="#fff" stroke-width="1.8"/>`),
  talk: svg(`<path d="M5 7 H27 V21 H14 L8 27 V21 H5 Z" stroke="#fff" stroke-width="2.4"/>`),
};
