/**
 * Virtuelle Touch-Steuerung: Joystick links, Kamera-Wischen rechts, Aktionsknöpfe.
 */
import type { Action } from '../core/Settings';
import type { Game } from '../core/Game';
import { abilityIcon, UI_ICONS } from './Icons';
import { el } from './dom';

interface TButton {
  e: HTMLDivElement;
  action: Action;
  cd?: HTMLDivElement;
  slot?: number;
}

export class TouchControls {
  readonly root: HTMLDivElement;
  private knob: HTMLDivElement;
  private base: HTMLDivElement;
  private stickId: number | null = null;
  private stickCenter = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private buttons: TButton[] = [];
  private lastEssence: string | null = '__';

  constructor(parent: HTMLElement, private game: Game) {
    this.root = el('div', 'touch', parent);
    const look = el('div', 'look-zone', this.root);
    const stickZone = el('div', 'stick-zone', this.root);
    this.base = el('div', 'stick-base', this.root);
    this.knob = el('div', 'stick-knob', this.base);

    stickZone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      this.stickId = e.pointerId;
      stickZone.setPointerCapture(e.pointerId);
      const r = this.base.getBoundingClientRect();
      this.stickCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      this.moveStick(e.clientX, e.clientY);
    });
    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.knob.style.transform = '';
      game.input.setJoystick(0, 0, false);
    };
    stickZone.addEventListener('pointerup', endStick);
    stickZone.addEventListener('pointercancel', endStick);

    look.addEventListener('pointerdown', (e) => {
      if (this.lookId !== null) return;
      this.lookId = e.pointerId;
      look.setPointerCapture(e.pointerId);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      game.input.addLook((e.clientX - this.lookLast.x) * 1.6, (e.clientY - this.lookLast.y) * 1.6);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    // Knöpfe: Position relativ zum Angriffsknopf unten rechts
    const R = (px: number) => `calc(${px}px + var(--safe-right))`;
    const B = (px: number) => `calc(${px}px + var(--safe-bottom))`;
    this.addButton('attack', UI_ICONS.sword, { right: R(26), bottom: B(36) }, 86, 'attack');
    this.addButton('heavy', UI_ICONS.heavy, { right: R(128), bottom: B(26) }, 56);
    this.addButton('dodge', UI_ICONS.dodge, { right: R(124), bottom: B(96) }, 52);
    this.addButton('jump', UI_ICONS.jump, { right: R(30), bottom: B(140) }, 56);
    const abilityPos = [
      { right: R(196), bottom: B(30) },
      { right: R(190), bottom: B(100) },
      { right: R(150), bottom: B(160) },
      { right: R(92), bottom: B(196) },
    ];
    (['ability1', 'ability2', 'ability3', 'ability4'] as Action[]).forEach((a, i) => {
      const b = this.addButton(a, '', abilityPos[i], 52);
      b.cd = el('div', 'cd', b.e);
      b.slot = i;
    });
    this.addButton('potion', UI_ICONS.potion, { left: `calc(30px + var(--safe-left))`, bottom: B(196) }, 46);
  }

  private addButton(action: Action, icon: string, pos: Record<string, string>, size: number, extra = ''): TButton {
    const e = el('div', `tbtn ${extra}`, this.root, icon);
    e.style.width = `${size}px`;
    e.style.height = `${size}px`;
    Object.assign(e.style, pos);
    const b: TButton = { e, action };
    e.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      e.setPointerCapture(ev.pointerId);
      e.classList.add('pressed');
      this.game.audio.unlock();
      if (action === 'potion') this.game.usePotion();
      else this.game.input.setVirtual(action, true);
    });
    const up = () => {
      e.classList.remove('pressed');
      if (action !== 'potion') this.game.input.setVirtual(action, false);
    };
    e.addEventListener('pointerup', up);
    e.addEventListener('pointercancel', up);
    this.buttons.push(b);
    return b;
  }

  private moveStick(x: number, y: number): void {
    const max = 50;
    let dx = x - this.stickCenter.x;
    let dy = y - this.stickCenter.y;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / max;
    const ny = -dy / max;
    const len = Math.hypot(nx, ny);
    this.game.input.setJoystick(len < 0.12 ? 0 : nx, len < 0.12 ? 0 : ny, true);
  }

  show(v: boolean): void {
    this.root.classList.toggle('show', v);
    document.body.classList.toggle('touch-mode', v);
  }

  update(): void {
    const g = this.game;
    const ess = g.abilities.essence;
    if ((ess?.id ?? null) !== this.lastEssence) {
      this.lastEssence = ess?.id ?? null;
      for (const b of this.buttons) {
        if (b.slot === undefined) continue;
        const icon = ess ? abilityIcon(ess.abilities[b.slot].effect, ess.colors.mid, ess.colors.core) : '';
        b.e.innerHTML = icon;
        b.cd = el('div', 'cd', b.e);
      }
    }
    for (const b of this.buttons) {
      if (b.slot === undefined) continue;
      const unlocked = !!ess && g.stats.isAbilityUnlocked(ess.id, b.slot);
      b.e.classList.toggle('locked', !unlocked);
      b.cd?.style.setProperty('--p', `${g.abilities.cooldownFraction(b.slot) * 100}%`);
    }
    // Auf dem Boot: Kampfknöpfe ausblenden
    const onBoat = g.player.onBoat;
    for (const b of this.buttons) b.e.style.display = onBoat && b.action !== 'jump' ? 'none' : 'flex';
  }
}
