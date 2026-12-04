/**
 * Verwaltet alle UI-Teile und den Modal-Zustand.
 * Ist ein Fenster offen, pausiert das Gameplay (gameplayStop für CrazyGames).
 */
import type { Game } from '../core/Game';
import { CharacterMenu, type MenuTab } from './CharacterMenu';
import { HUD } from './HUD';
import { MapWindow } from './MapWindow';
import { SettingsWindow } from './SettingsWindow';
import { DialogBox, EssenceWindow, ShopWindow, type DialogOption } from './ShopWindow';
import { TouchControls } from './TouchControls';
import { el, onTap } from './dom';
import type { ModalWindow } from './Window';

export class UIManager {
  readonly hud: HUD;
  readonly menu: CharacterMenu;
  readonly shop: ShopWindow;
  readonly essence: EssenceWindow;
  readonly map: MapWindow;
  readonly settings: SettingsWindow;
  readonly dialog: DialogBox;
  readonly touch: TouchControls;
  private title: HTMLDivElement;
  private death: HTMLDivElement;
  private deathBtn: HTMLButtonElement;
  private windows: ModalWindow[];
  private wasModal = false;
  private mapTimer = 0;

  constructor(root: HTMLElement, private game: Game) {
    this.hud = new HUD(root, game);
    this.touch = new TouchControls(root, game);
    this.dialog = new DialogBox(root);
    this.menu = new CharacterMenu(root, game);
    this.shop = new ShopWindow(root, game);
    this.essence = new EssenceWindow(root, game);
    this.map = new MapWindow(root, game);
    this.settings = new SettingsWindow(root, game);
    this.windows = [this.menu, this.shop, this.essence, this.map, this.settings];
    for (const w of this.windows) w.onClose = () => this.closeAll();

    this.death = el('div', 'death-screen', root, '<h1>Du wurdest besiegt</h1><div class="title-sub">Deine Reise ist noch nicht zu Ende.</div>');
    this.deathBtn = el('button', 'btn', this.death, 'Im Dorf erwachen');
    onTap(this.deathBtn, () => game.respawnPlayer());

    this.title = el('div', 'title-screen', root);
  }

  get isModalOpen(): boolean {
    return this.windows.some((w) => w.isOpen) || this.dialog.isOpen;
  }

  get isPlayingView(): boolean {
    return this.game.mode === 'playing' && !this.isModalOpen;
  }

  /** Nach jeder Änderung prüfen, ob Gameplay pausiert/fortgesetzt werden muss. */
  private sync(): void {
    const modal = this.isModalOpen;
    if (modal !== this.wasModal) {
      this.wasModal = modal;
      this.game.onModalChange(modal);
    }
  }

  closeAll(): void {
    for (const w of this.windows) w.hide();
    this.dialog.hide();
    this.sync();
  }

  private openWindow(w: ModalWindow, openFn: () => void): void {
    if (this.game.mode !== 'playing') return;
    if (w.isOpen) {
      this.closeAll();
      return;
    }
    for (const o of this.windows) if (o !== w) o.hide();
    this.dialog.hide();
    openFn();
    this.game.audio.play('click');
    this.sync();
  }

  toggleMenu(tab?: MenuTab): void {
    this.openWindow(this.menu, () => this.menu.open(tab));
  }

  toggleMap(): void {
    this.openWindow(this.map, () => this.map.open());
  }

  toggleSettings(): void {
    this.openWindow(this.settings, () => this.settings.open());
  }

  openShop(title: string, stock: string[]): void {
    this.dialog.hide();
    this.openWindow(this.shop, () => this.shop.open(title, stock));
  }

  openEssence(): void {
    this.dialog.hide();
    this.openWindow(this.essence, () => this.essence.open());
  }

  showDialog(name: string, title: string, text: string, options: DialogOption[], reward?: string): void {
    for (const w of this.windows) w.hide();
    this.dialog.show(name, title, text, options, reward);
    this.sync();
  }

  hideDialog(): void {
    this.dialog.hide();
    this.sync();
  }

  showDeath(v: boolean): void {
    this.death.classList.toggle('show', v);
    this.deathBtn.disabled = true;
    if (v) setTimeout(() => (this.deathBtn.disabled = false), 1500);
  }

  showTitle(hasSave: boolean, onStart: (fresh: boolean) => void): void {
    this.title.innerHTML = '';
    this.title.style.display = 'flex';
    el('div', 'logo', this.title, '<span class="logo-small">Legends of the</span><span class="logo-big">Lost Seas</span>');
    el('div', 'title-sub', this.title, 'Ein Anime-Abenteuer auf hoher See');
    const btns = el('div', 'title-buttons', this.title);
    let confirmNew = false;
    if (hasSave) {
      const cont = el('button', 'btn', btns, 'Abenteuer fortsetzen');
      onTap(cont, () => onStart(false));
      const fresh = el('button', 'btn secondary', btns, 'Neues Spiel');
      onTap(fresh, () => {
        if (!confirmNew) {
          confirmNew = true;
          fresh.textContent = 'Spielstand überschreiben?';
          return;
        }
        onStart(true);
      });
    } else {
      const start = el('button', 'btn', btns, 'Abenteuer beginnen');
      onTap(start, () => onStart(true));
    }
    el('div', 'title-hint', this.title, this.game.isTouch
      ? 'Linker Stick: Bewegen · Rechts wischen: Kamera · Knöpfe: Angriff, Ausweichen, Fähigkeiten'
      : 'WASD Bewegen · Maus Kamera · Linksklick Angriff · Rechtsklick Schwerer Angriff · C Ausweichen · Q/E/R/F Fähigkeiten · G Interagieren · Tab Menü · M Karte');
  }

  hideTitle(): void {
    this.title.style.display = 'none';
  }

  update(dt: number): void {
    this.hud.update(dt, this.game.renderer.camera);
    if (this.game.isTouch) this.touch.update();
    if (this.map.isOpen) {
      this.mapTimer -= dt;
      if (this.mapTimer <= 0) {
        this.mapTimer = 0.25;
        this.map.draw();
      }
    }
  }
}
