/** Basis für modale Fenster (Charaktermenü, Shop, Karte, Einstellungen). */
import { el, onTap } from './dom';

export class ModalWindow {
  readonly backdrop: HTMLDivElement;
  readonly win: HTMLDivElement;
  readonly head: HTMLDivElement;
  readonly titleEl: HTMLHeadingElement;
  body: HTMLDivElement;
  onClose: () => void = () => {};

  constructor(parent: HTMLElement, title: string, bodyClass = 'window-body') {
    this.backdrop = el('div', 'modal-backdrop', parent);
    this.win = el('div', 'window', this.backdrop);
    this.head = el('div', 'window-head', this.win);
    this.titleEl = el('h2', '', this.head, title);
    const close = el('button', 'close-btn', this.head, '×');
    close.setAttribute('aria-label', 'Schließen');
    onTap(close, () => this.onClose());
    this.body = el('div', bodyClass, this.win);
    // Klick auf den Hintergrund schließt
    this.backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === this.backdrop) this.onClose();
    });
  }

  get isOpen(): boolean {
    return this.backdrop.classList.contains('show');
  }

  show(): void {
    this.backdrop.classList.add('show');
  }

  hide(): void {
    this.backdrop.classList.remove('show');
  }
}
