/**
 * Einstellungen: Lautstärke, Grafik, Kamera, Touch, Tastenbelegung, Spielstand.
 */
import { ACTION_LABELS, keyLabel, type Action, type Quality, type TouchMode } from '../core/Settings';
import type { Game } from '../core/Game';
import { el, escapeHtml, onTap } from './dom';
import { ModalWindow } from './Window';

export class SettingsWindow extends ModalWindow {
  private confirmReset = false;

  constructor(parent: HTMLElement, private game: Game) {
    super(parent, 'Einstellungen');
  }

  open(): void {
    this.confirmReset = false;
    this.render();
    this.show();
  }

  render(): void {
    const g = this.game;
    const s = g.settings;
    this.body.innerHTML = '';
    const wrap = el('div', 'grid2', this.body);

    const a = el('div', 'card', wrap);
    el('h3', '', a, 'Allgemein');
    const vol = this.row(a, 'Lautstärke');
    const volIn = el('input', '', vol) as HTMLInputElement;
    volIn.type = 'range';
    volIn.min = '0';
    volIn.max = '1';
    volIn.step = '0.05';
    volIn.value = String(s.data.volume);
    volIn.addEventListener('input', () => {
      s.set('volume', Number(volIn.value));
      g.applySettings();
    });

    const q = this.row(a, 'Grafikqualität');
    const qSel = el('select', '', q, '<option value="high">Hoch</option><option value="low">Niedrig (schneller)</option>') as HTMLSelectElement;
    qSel.value = s.data.quality;
    qSel.addEventListener('change', () => {
      s.set('quality', qSel.value as Quality);
      g.applySettings();
    });

    const sens = this.row(a, 'Kamera-Empfindlichkeit');
    const sensIn = el('input', '', sens) as HTMLInputElement;
    sensIn.type = 'range';
    sensIn.min = '0.3';
    sensIn.max = '2.5';
    sensIn.step = '0.1';
    sensIn.value = String(s.data.sensitivity);
    sensIn.addEventListener('input', () => {
      s.set('sensitivity', Number(sensIn.value));
      g.applySettings();
    });

    this.checkbox(a, 'Kamera Y invertieren', s.data.invertY, (v) => {
      s.set('invertY', v);
      g.applySettings();
    });
    this.checkbox(a, 'FPS anzeigen', s.data.showFps, (v) => s.set('showFps', v));

    const t = this.row(a, 'Touch-Steuerung');
    const tSel = el('select', '', t, '<option value="auto">Automatisch</option><option value="on">An</option><option value="off">Aus</option>') as HTMLSelectElement;
    tSel.value = s.data.touchMode;
    tSel.addEventListener('change', () => {
      s.set('touchMode', tSel.value as TouchMode);
      g.applySettings();
    });

    el('h3', '', a, 'Spielstand').style.marginTop = '14px';
    el('div', 'muted', a, `Gespeichert über: ${escapeHtml(g.saveBackendName)}. Automatisches Speichern alle 30 Sekunden.`);
    const btns = el('div', '', a);
    btns.style.display = 'flex';
    btns.style.gap = '8px';
    btns.style.marginTop = '8px';
    const save = el('button', 'btn small', btns, 'Jetzt speichern');
    onTap(save, () => {
      g.saveGame(true);
    });
    const reset = el('button', 'btn secondary small', btns, this.confirmReset ? 'Wirklich löschen?' : 'Spielstand löschen');
    onTap(reset, () => {
      if (!this.confirmReset) {
        this.confirmReset = true;
        this.render();
        return;
      }
      g.resetSave();
    });

    const k = el('div', 'card', wrap);
    el('h3', '', k, 'Tastenbelegung');
    if (g.isTouch) el('div', 'muted', k, 'Im Touch-Modus werden die Bildschirmtasten verwendet.');
    for (const action of Object.keys(ACTION_LABELS) as Action[]) {
      const r = this.row(k, ACTION_LABELS[action]);
      const b = el('button', 'keybind', r, escapeHtml(keyLabel(s.data.bindings[action])));
      onTap(b, () => {
        b.classList.add('listening');
        b.textContent = 'Taste drücken ...';
        g.input.captureNextKey((code) => {
          if (code) s.bind(action, code);
          this.render();
        });
      });
    }
    const rb = el('button', 'btn secondary small', k, 'Standard wiederherstellen');
    rb.style.marginTop = '10px';
    onTap(rb, () => {
      s.resetBindings();
      this.render();
    });
  }

  private row(parent: HTMLElement, label: string): HTMLDivElement {
    const r = el('div', 'setting', parent);
    el('span', '', r, escapeHtml(label));
    const right = el('div', '', r);
    return right;
  }

  private checkbox(parent: HTMLElement, label: string, value: boolean, cb: (v: boolean) => void): void {
    const r = this.row(parent, label);
    const c = el('input', '', r) as HTMLInputElement;
    c.type = 'checkbox';
    c.checked = value;
    c.addEventListener('change', () => cb(c.checked));
  }
}
