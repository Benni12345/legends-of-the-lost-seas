/**
 * Kauf- und Verkaufslogik. Keine Grafik.
 */
import { ECONOMY } from '../config/balance';
import { getItem } from '../data/items';
import type { PlayerStats } from '../player/PlayerStats';
import type { Inventory } from './Inventory';

export type ShopResult = { ok: true; message: string } | { ok: false; message: string };

export function sellPrice(itemId: string): number {
  return Math.max(1, Math.floor(getItem(itemId).value * ECONOMY.sellRatio));
}

export function buyItem(stats: PlayerStats, inv: Inventory, itemId: string, qty = 1): ShopResult {
  const def = getItem(itemId);
  const cost = def.value * qty;
  if (stats.gold < cost) return { ok: false, message: 'Nicht genug Gold.' };
  if (!inv.canAdd(itemId, qty)) return { ok: false, message: 'Inventar ist voll.' };
  stats.addGold(-cost);
  inv.add(itemId, qty);
  return { ok: true, message: `${def.name} gekauft.` };
}

export function sellSlot(stats: PlayerStats, inv: Inventory, index: number): ShopResult {
  const slot = inv.slots[index];
  if (!slot) return { ok: false, message: 'Leerer Platz.' };
  const def = getItem(slot.itemId);
  if (def.type === 'weapon' && inv.equippedWeapon === slot.itemId && inv.count(slot.itemId) <= 1) {
    return { ok: false, message: 'Ausgerüstete Waffe kann nicht verkauft werden.' };
  }
  inv.removeAt(index, 1);
  const price = sellPrice(def.id);
  stats.addGold(price);
  return { ok: true, message: `${def.name} für ${price} Gold verkauft.` };
}
