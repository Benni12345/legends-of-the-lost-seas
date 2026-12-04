/**
 * Händlerfenster (Kaufen/Verkaufen) und Essenz-Auswahl am Schrein.
 */
import { PALETTE, css } from '../config/art';
import { ECONOMY } from '../config/balance';
import { ESSENCES, ESSENCE_LIST, type ElementId } from '../data/essences';
import { RARITY_LABEL, getItem } from '../data/items';
import { sellPrice } from '../inventory/Shop';
import type { Game } from '../core/Game';
import { elementIcon, itemIcon } from './Icons';
import { el, escapeHtml, onTap } from './dom';
import { ModalWindow } from './Window';

export class ShopWindow extends ModalWindow {
  private stock: string[] = [];

  constructor(parent: HTMLElement, private game: Game) {
    super(parent, 'Händler');
  }

  open(title: string, stock: string[]): void {
    this.titleEl.textContent = title;
    this.stock = stock;
    this.render();
    this.show();
  }

  render(): void {
    const g = this.game;
    this.body.innerHTML = '';
    el('div', 'row', this.body, `<span class="muted">Dein Gold</span><span class="price"><i class="coin"></i>${g.stats.gold}</span>`);
    const wrap = el('div', 'grid2', this.body);
    const buy = el('div', 'card', wrap);
    el('h3', '', buy, 'Kaufen');
    for (const id of this.stock) {
      const def = getItem(id);
      const col = PALETTE.rarity[def.rarity];
      const r = el('div', 'shop-row', buy);
      const ico = el('div', 'ico', r, itemIcon(def, def.weapon?.color ?? col));
      ico.style.borderColor = css(col);
      el('div', '', r, `<div><b>${escapeHtml(def.name)}</b></div><div class="muted"><span style="color:${css(col)}">${RARITY_LABEL[def.rarity]}</span>${def.weapon ? ` · ${def.weapon.damage} Schaden` : ''} · ${escapeHtml(def.description)}</div>`);
      const b = el('button', 'btn small', r, `<span class="price"><i class="coin"></i>${def.value}</span>`);
      b.disabled = g.stats.gold < def.value;
      onTap(b, () => {
        g.buy(id);
        this.render();
      });
    }
    const sell = el('div', 'card', wrap);
    el('h3', '', sell, 'Verkaufen');
    let any = false;
    g.inv.slots.forEach((slot, i) => {
      if (!slot) return;
      const def = getItem(slot.itemId);
      if (def.value <= 0) return;
      any = true;
      const col = PALETTE.rarity[def.rarity];
      const r = el('div', 'shop-row', sell);
      const ico = el('div', 'ico', r, itemIcon(def, def.weapon?.color ?? col));
      ico.style.borderColor = css(col);
      const eq = def.type === 'weapon' && g.inv.equippedWeapon === def.id ? ' (ausgerüstet)' : '';
      el('div', '', r, `<b>${escapeHtml(def.name)}</b>${slot.qty > 1 ? ` ×${slot.qty}` : ''}<div class="muted">${escapeHtml(eq)}</div>`);
      const b = el('button', 'btn secondary small', r, `<span class="price"><i class="coin"></i>${sellPrice(def.id)}</span>`);
      onTap(b, () => {
        g.sell(i);
        this.render();
      });
    });
    if (!any) el('div', 'muted', sell, 'Nichts zu verkaufen.');
  }
}

export class EssenceWindow extends ModalWindow {
  constructor(parent: HTMLElement, private game: Game) {
    super(parent, 'Schrein der Essenzen');
  }

  open(): void {
    const g = this.game;
    this.body.innerHTML = '';
    const current = g.stats.essence;
    el('p', 'muted', this.body, current
      ? `Du trägst die ${escapeHtml(ESSENCES[current].name)}. Ein Wechsel kostet ${ECONOMY.essenceSwapCost} Gold. Deine Mastery bleibt pro Essenz erhalten.`
      : 'Wähle deine erste Essenz. Sie ist ein Geschenk – später kannst du hier gegen Gold wechseln.');
    const grid = el('div', 'essence-choice', this.body);
    for (const id of ESSENCE_LIST) {
      const ess = ESSENCES[id];
      const card = el('div', 'essence-card', grid);
      card.style.borderColor = css(ess.colors.mid);
      const icon = el('div', '', card, elementIcon(id, ess.colors.mid));
      icon.style.width = '44px';
      icon.style.height = '44px';
      el('h3', '', card, escapeHtml(ess.name)).style.color = css(ess.colors.mid);
      el('div', 'muted', card, escapeHtml(ess.title));
      el('p', '', card, escapeHtml(ess.description));
      el('div', 'stat-line', card, ess.abilities.map((a) => escapeHtml(a.name)).join(' · '));
      const m = g.stats.mastery[id as ElementId]?.level ?? 1;
      el('div', 'stat-line', card, `Mastery: <b>${m}</b>`).style.margin = '6px 0 10px';
      const isCur = current === id;
      const label = isCur ? 'Aktiv' : current ? `Wechseln (${ECONOMY.essenceSwapCost} Gold)` : 'Diese Essenz wählen';
      const b = el('button', 'btn small', card, label);
      b.disabled = isCur || (!!current && g.stats.gold < ECONOMY.essenceSwapCost);
      onTap(b, () => {
        g.chooseEssence(id);
        this.open();
      });
    }
    this.show();
  }
}

export interface DialogOption {
  label: string;
  primary?: boolean;
  action: () => void;
}

export class DialogBox {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'dialog', parent);
  }

  get isOpen(): boolean {
    return this.root.classList.contains('show');
  }

  show(name: string, title: string, text: string, options: DialogOption[], reward?: string): void {
    this.root.innerHTML = '';
    el('div', 'who', this.root, `${escapeHtml(name)}<small>${escapeHtml(title)}</small>`);
    el('div', 'text', this.root, escapeHtml(text));
    if (reward) el('div', 'reward', this.root, escapeHtml(reward));
    const opts = el('div', 'options', this.root);
    for (const o of options) {
      const b = el('button', `btn small ${o.primary ? '' : 'secondary'}`, opts, escapeHtml(o.label));
      onTap(b, () => o.action());
    }
    this.root.classList.add('show');
  }

  hide(): void {
    this.root.classList.remove('show');
  }
}
