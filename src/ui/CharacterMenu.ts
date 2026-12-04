/**
 * Charaktermenü: Status (Attribute verteilen), Inventar (Ausrüsten/Benutzen), Essenz (Mastery), Quests.
 */
import { PALETTE, css } from '../config/art';
import { ESSENCES } from '../data/essences';
import { ITEMS, RARITY_LABEL, getItem } from '../data/items';
import { QUESTS } from '../data/quests';
import { masteryToNext } from '../config/balance';
import { ATTRIBUTE_IDS, ATTRIBUTE_INFO } from '../player/PlayerStats';
import type { Game } from '../core/Game';
import { abilityIcon, itemIcon } from './Icons';
import { el, escapeHtml, onTap } from './dom';
import { ModalWindow } from './Window';

export type MenuTab = 'status' | 'inventory' | 'essence' | 'quests';

const TAB_LABELS: Record<MenuTab, string> = { status: 'Status', inventory: 'Inventar', essence: 'Essenz', quests: 'Quests' };

export class CharacterMenu extends ModalWindow {
  tab: MenuTab = 'status';
  private tabsEl: HTMLDivElement;
  private selected = -1;

  constructor(parent: HTMLElement, private game: Game) {
    super(parent, 'Abenteurer');
    this.tabsEl = el('div', 'tabs');
    this.win.insertBefore(this.tabsEl, this.body);
    for (const t of Object.keys(TAB_LABELS) as MenuTab[]) {
      const b = el('button', 'tab', this.tabsEl, TAB_LABELS[t]);
      b.dataset.tab = t;
      onTap(b, () => {
        this.game.audio.play('click');
        this.open(t);
      });
    }
  }

  open(tab: MenuTab = this.tab): void {
    this.tab = tab;
    for (const b of Array.from(this.tabsEl.children) as HTMLElement[]) b.classList.toggle('active', b.dataset.tab === tab);
    this.render();
    this.show();
  }

  render(): void {
    this.body.innerHTML = '';
    if (this.tab === 'status') this.renderStatus();
    else if (this.tab === 'inventory') this.renderInventory();
    else if (this.tab === 'essence') this.renderEssence();
    else this.renderQuests();
  }

  private renderStatus(): void {
    const s = this.game.stats;
    const wrap = el('div', 'grid2', this.body);
    const left = el('div', 'card', wrap);
    el('h3', '', left, 'Attribute');
    el('div', 'row', left, `<span>Freie Statuspunkte</span><span class="points-badge">${s.statPoints}</span>`);
    for (const id of ATTRIBUTE_IDS) {
      const r = el('div', 'attr-row', left);
      el('div', '', r, `<div>${ATTRIBUTE_INFO[id].label}</div><div class="muted">${ATTRIBUTE_INFO[id].hint}</div>`);
      el('div', 'v', r, String(s.attrs[id]));
      const plus = el('button', 'plus', r, '+');
      plus.disabled = s.statPoints <= 0;
      onTap(plus, () => {
        if (s.allocate(id, 1)) {
          this.game.audio.play('click');
          this.game.requestSave();
          this.render();
        }
      });
    }

    const right = el('div', 'card', wrap);
    el('h3', '', right, 'Werte');
    const w = this.game.inv.weapon;
    const rows: [string, string][] = [
      ['Level', `${s.level}`],
      ['Erfahrung', `${s.xp} / ${s.xpToNext}`],
      ['Lebenspunkte', `${Math.ceil(s.hp)} / ${s.maxHp}`],
      ['Energie', `${Math.floor(s.energy)} / ${s.maxEnergy}`],
      ['Rüstung', `${s.armor} (−${Math.round((1 - 100 / (100 + s.armor)) * 100)} % Schaden)`],
      ['Angriffskraft', `+${s.attackPower.toFixed(1)}`],
      ['Waffe', `${w.name} (${w.weapon!.damage} Schaden)`],
      ['Schwert-Bonus', `×${s.weaponMultiplier('sword').toFixed(2)}`],
      ['Nahkampf-Bonus', `×${s.weaponMultiplier('fist').toFixed(2)}`],
      ['Fernkampf-Bonus', `×${s.weaponMultiplier('ranged').toFixed(2)}`],
      ['Kraft-Bonus', `×${s.powerMultiplier.toFixed(2)}`],
      ['Gold / Perlen', `${s.gold} / ${s.pearls}`],
    ];
    for (const [k, v] of rows) el('div', 'row', right, `<span class="muted">${k}</span><b>${escapeHtml(v)}</b>`);
  }

  private renderInventory(): void {
    const inv = this.game.inv;
    const wrap = el('div', 'grid2', this.body);
    const left = el('div', 'card', wrap);
    el('h3', '', left, `Inventar (${inv.slots.filter(Boolean).length}/${inv.capacity})`);
    const grid = el('div', 'inv-grid', left);
    inv.slots.forEach((slot, i) => {
      const b = el('button', 'slot', grid);
      if (slot) {
        const def = getItem(slot.itemId);
        const col = PALETTE.rarity[def.rarity];
        b.classList.add('filled');
        b.style.borderColor = css(col);
        b.innerHTML = itemIcon(def, def.weapon?.color ?? col) + (slot.qty > 1 ? `<span class="q">${slot.qty}</span>` : '') +
          (def.type === 'weapon' && inv.equippedWeapon === def.id ? '<span class="eq">AUSG.</span>' : '');
        b.title = def.name;
        if (i === this.selected) b.classList.add('sel');
        onTap(b, () => {
          this.selected = i;
          this.game.audio.play('click');
          this.render();
        });
      }
    });

    const right = el('div', 'card', wrap);
    const sel = this.selected >= 0 ? inv.slots[this.selected] : null;
    const eqDef = inv.weapon;
    el('h3', '', right, 'Ausgerüstet');
    el('div', 'row', right, `<span>${escapeHtml(eqDef.name)}</span><span class="rarity" style="color:${css(PALETTE.rarity[eqDef.rarity])}">${RARITY_LABEL[eqDef.rarity]}</span>`);
    if (eqDef.id !== 'fists') {
      const un = el('button', 'btn secondary small', right, 'Ablegen');
      onTap(un, () => {
        this.game.equip('fists');
        this.render();
      });
    }
    el('h3', '', right, 'Gegenstand').style.marginTop = '16px';
    if (!sel) {
      el('div', 'muted', right, 'Wähle einen Gegenstand aus.');
      return;
    }
    const def = ITEMS[sel.itemId];
    el('div', 'item-name', right, escapeHtml(def.name));
    el('div', 'rarity', right, `<span style="color:${css(PALETTE.rarity[def.rarity])}">${RARITY_LABEL[def.rarity]}</span>`);
    el('p', 'muted', right, escapeHtml(def.description));
    if (def.weapon) {
      const w = def.weapon;
      el('div', 'stat-line', right, `Schaden <b>${w.damage}</b> · Tempo <b>${w.speed.toFixed(2)}</b> · Reichweite <b>${w.range} m</b>`);
    }
    el('div', 'stat-line', right, `Wert: <b>${def.value} Gold</b>`);
    const btns = el('div', '', right);
    btns.style.marginTop = '12px';
    btns.style.display = 'flex';
    btns.style.gap = '8px';
    if (def.type === 'weapon' && inv.equippedWeapon !== def.id) {
      const b = el('button', 'btn small', btns, 'Ausrüsten');
      onTap(b, () => {
        this.game.equip(def.id);
        this.render();
      });
    }
    if (def.type === 'consumable') {
      const b = el('button', 'btn small', btns, 'Benutzen');
      onTap(b, () => {
        this.game.useSlot(this.selected);
        if (!inv.slots[this.selected]) this.selected = -1;
        this.render();
      });
    }
  }

  private renderEssence(): void {
    const s = this.game.stats;
    const id = s.essence;
    if (!id) {
      const c = el('div', 'card', this.body);
      el('h3', '', c, 'Keine Essenz');
      el('p', 'muted', c, 'Saya, die Hüterin der Essenzen, wartet am Schrein auf dem Hügel nördlich des Dorfes. Dort kannst du deine erste Kraft wählen.');
      return;
    }
    const ess = ESSENCES[id];
    const m = s.getMastery(id);
    const c = el('div', 'card', this.body);
    el('h3', '', c, `${escapeHtml(ess.name)} – ${escapeHtml(ess.title)}`);
    el('p', 'muted', c, escapeHtml(ess.description));
    const need = masteryToNext(m.level);
    el('div', 'row', c, `<span>Mastery-Stufe</span><b>${m.level}</b>`);
    el('div', '', c, `<div class="bar xp" style="height:10px"><div class="fill" style="transform:scaleX(${Math.min(1, m.xp / need)})"></div></div><div class="muted" style="margin-top:4px">${Math.floor(m.xp)} / ${need} Mastery-Punkte · Mastery steigt durch Schaden mit dieser Essenz</div>`);
    const list = el('div', 'card', this.body);
    list.style.marginTop = '12px';
    el('h3', '', list, 'Fähigkeiten');
    ess.abilities.forEach((ab, i) => {
      const unlocked = s.isAbilityUnlocked(id, i);
      const key = this.game.settings.data.bindings[(['ability1', 'ability2', 'ability3', 'ability4'] as const)[i]];
      const row = el('div', 'ability-card', list);
      const icon = el('div', `ability ${unlocked ? '' : 'locked'}`, row, abilityIcon(ab.effect, ess.colors.mid, ess.colors.core));
      icon.dataset.lock = `M${ab.unlockMastery}`;
      el('div', '', row, `<div><b>${escapeHtml(ab.name)}</b> <span class="muted">[${escapeHtml(key.replace('Key', ''))}]</span>${unlocked ? '' : ` <span class="muted">– ab Mastery ${ab.unlockMastery}</span>`}</div>
        <div class="muted">${escapeHtml(ab.description)}</div>
        <div class="stat-line">Schaden <b>${ab.damage}</b> · Abklingzeit <b>${ab.cooldown}s</b> · Energie <b>${ab.energy}</b>${ab.radius && ab.effect !== 'projectile' ? ` · Radius <b>${ab.radius} m</b>` : ''}</div>`);
    });
  }

  private renderQuests(): void {
    const q = this.game.quests;
    const active = q.activeQuests();
    const c = el('div', 'card', this.body);
    el('h3', '', c, 'Aktive Quests');
    if (!active.length) el('div', 'muted', c, 'Keine aktiven Quests. Achte auf das ! über NPCs.');
    for (const def of active) {
      const box = el('div', '', c);
      box.style.padding = '8px 0';
      box.style.borderTop = '1px solid rgba(255,255,255,0.08)';
      const tracked = q.trackedId === def.id;
      el('div', '', box, `<b>${escapeHtml(def.title)}</b> ${q.status(def.id) === 'ready' ? '<span style="color:#6fdc6f">· Bereit zur Abgabe</span>' : ''}`);
      el('div', 'muted', box, escapeHtml(def.description));
      def.objectives.forEach((o, i) => el('div', 'stat-line', box, `${escapeHtml(o.label)}: <b>${q.objectiveProgress(def.id, i)}/${o.count}</b>`));
      el('div', 'stat-line', box, `Belohnung: <b>${def.rewards.xp} XP</b>, <b>${def.rewards.gold} Gold</b>${def.rewards.pearls ? `, <b>${def.rewards.pearls} Perlen</b>` : ''}`);
      if (!tracked) {
        const b = el('button', 'btn secondary small', box, 'Verfolgen');
        b.style.marginTop = '6px';
        onTap(b, () => {
          q.trackedId = def.id;
          this.render();
        });
      }
    }
    const done = el('div', 'card', this.body);
    done.style.marginTop = '12px';
    el('h3', '', done, `Abgeschlossen (${q.completedCount()}/${QUESTS.length})`);
    for (const def of QUESTS) if (q.status(def.id) === 'completed') el('div', 'row', done, `<span>${escapeHtml(def.title)}</span><span style="color:#6fdc6f">erledigt</span>`);
  }
}
