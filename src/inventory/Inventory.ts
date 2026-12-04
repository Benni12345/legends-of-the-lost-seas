/**
 * Inventar mit Slots, Stapeln und Ausrüstung. Keine Grafik.
 */
import { ECONOMY } from '../config/balance';
import type { EventBus } from '../core/EventBus';
import { ITEMS, getItem, type ItemDef } from '../data/items';

export interface Slot {
  itemId: string;
  qty: number;
}

export interface InventoryData {
  slots: (Slot | null)[];
  equippedWeapon: string;
}

export class Inventory {
  slots: (Slot | null)[];
  equippedWeapon = 'fists';

  constructor(public capacity = ECONOMY.inventorySlots, private bus?: EventBus) {
    this.slots = new Array(capacity).fill(null);
  }

  count(itemId: string): number {
    let n = 0;
    for (const s of this.slots) if (s && s.itemId === itemId) n += s.qty;
    return n;
  }

  /** Prüft, ob `qty` Stück hineinpassen. */
  canAdd(itemId: string, qty = 1): boolean {
    const def = getItem(itemId);
    let remaining = qty;
    for (const s of this.slots) {
      if (!s) remaining -= def.stackable ? def.maxStack : 1;
      else if (def.stackable && s.itemId === itemId) remaining -= def.maxStack - s.qty;
      if (remaining <= 0) return true;
    }
    return remaining <= 0;
  }

  /** Fügt Items hinzu. Gibt die tatsächlich hinzugefügte Menge zurück. */
  add(itemId: string, qty = 1): number {
    const def = getItem(itemId);
    let remaining = qty;
    if (def.stackable) {
      for (const s of this.slots) {
        if (remaining <= 0) break;
        if (s && s.itemId === itemId && s.qty < def.maxStack) {
          const take = Math.min(def.maxStack - s.qty, remaining);
          s.qty += take;
          remaining -= take;
        }
      }
    }
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (this.slots[i]) continue;
      const take = def.stackable ? Math.min(def.maxStack, remaining) : 1;
      this.slots[i] = { itemId, qty: take };
      remaining -= take;
    }
    const added = qty - remaining;
    if (added > 0) this.bus?.emit('itemAdded', { itemId, qty: added });
    return added;
  }

  /** Entfernt Items. Gibt true zurück, wenn genug vorhanden war. */
  remove(itemId: string, qty = 1): boolean {
    if (this.count(itemId) < qty) return false;
    let remaining = qty;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const s = this.slots[i];
      if (!s || s.itemId !== itemId) continue;
      const take = Math.min(s.qty, remaining);
      s.qty -= take;
      remaining -= take;
      if (s.qty <= 0) this.slots[i] = null;
    }
    return true;
  }

  removeAt(index: number, qty = 1): Slot | null {
    const s = this.slots[index];
    if (!s) return null;
    const take = Math.min(qty, s.qty);
    s.qty -= take;
    if (s.qty <= 0) this.slots[index] = null;
    return { itemId: s.itemId, qty: take };
  }

  equip(itemId: string): boolean {
    const def = ITEMS[itemId];
    if (!def || def.type !== 'weapon') return false;
    if (itemId !== 'fists' && this.count(itemId) === 0) return false;
    this.equippedWeapon = itemId;
    return true;
  }

  get weapon(): ItemDef {
    return getItem(this.equippedWeapon);
  }

  /** Erstes Heilitem (für Schnelltaste) */
  findPotionIndex(): number {
    let best = -1;
    let bestHeal = Infinity;
    this.slots.forEach((s, i) => {
      if (!s) return;
      const d = ITEMS[s.itemId];
      if (d?.healPercent && d.healPercent < bestHeal) {
        best = i;
        bestHeal = d.healPercent;
      }
    });
    return best;
  }

  toData(): InventoryData {
    return { slots: this.slots.map((s) => (s ? { ...s } : null)), equippedWeapon: this.equippedWeapon };
  }

  load(d: Partial<InventoryData>): void {
    this.slots = new Array(this.capacity).fill(null);
    (d.slots ?? []).forEach((s, i) => {
      if (i < this.capacity && s && ITEMS[s.itemId] && s.qty > 0) this.slots[i] = { itemId: s.itemId, qty: s.qty };
    });
    this.equippedWeapon = 'fists';
    if (d.equippedWeapon) this.equip(d.equippedWeapon);
  }
}
