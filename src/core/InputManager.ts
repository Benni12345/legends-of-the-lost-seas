/**
 * Eingaben: Tastatur, Maus (Pointer Lock) und virtuelle Touch-Eingaben.
 * Das Gameplay fragt nur Aktionen ab (z. B. "jump"), nie konkrete Tasten.
 */
import type { Action, Settings } from './Settings';

export class InputManager {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private virtualDown = new Set<Action>();
  private virtualPressed = new Set<Action>();
  private joystick = { x: 0, y: 0, active: false };
  private lookX = 0;
  private lookY = 0;
  private captureCb: ((code: string) => void) | null = null;
  private dragging = false;
  private lastLockRequest = -1e9;
  /** true, wenn der Browser Pointer Lock verweigert (z. B. iframe ohne Erlaubnis) */
  private lockUnavailable = false;

  /** false, solange ein Menü offen ist (Gameplay-Eingaben werden ignoriert) */
  gameplayEnabled = true;
  /** wird von Game gesetzt: darf ein Klick Pointer Lock anfordern? */
  wantsPointerLock: () => boolean = () => false;
  /** Callback für Aktionen, die auch bei offenen Menüs funktionieren sollen (Tab, M, O ...) */
  onUiAction: (action: Action) => void = () => {};

  constructor(private canvas: HTMLCanvasElement, private settings: Settings) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockerror', () => {
      this.lockUnavailable = true;
    });
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    if (this.pointerLocked) return;
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
    } catch {
      /* z. B. in iframes ohne Erlaubnis – Fallback: Ziehen mit gedrückter Maus */
    }
  }

  exitPointerLock(): void {
    if (this.pointerLocked) document.exitPointerLock();
  }

  /** Nächsten Tastendruck abfangen (für Tastenbelegung). */
  captureNextKey(cb: (code: string) => void): void {
    this.captureCb = cb;
  }

  private codeFor(action: Action): string {
    return this.settings.data.bindings[action];
  }

  private actionsFor(code: string): Action[] {
    const res: Action[] = [];
    const b = this.settings.data.bindings;
    for (const a of Object.keys(b) as Action[]) if (b[a] === code) res.push(a);
    return res;
  }

  private press(code: string): void {
    if (!this.down.has(code)) this.pressedThisFrame.add(code);
    this.down.add(code);
    for (const a of this.actionsFor(code)) {
      if (a === 'menu' || a === 'map' || a === 'settings') this.onUiAction(a);
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (this.captureCb) {
      e.preventDefault();
      const cb = this.captureCb;
      this.captureCb = null;
      if (e.code !== 'Escape') cb(e.code);
      else cb('');
      return;
    }
    const bound = this.actionsFor(e.code).length > 0;
    if (bound || ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.press(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.down.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.captureCb) {
      e.preventDefault();
      const cb = this.captureCb;
      this.captureCb = null;
      cb('Mouse' + e.button);
      return;
    }
    if (!this.pointerLocked && !this.lockUnavailable && this.wantsPointerLock()) {
      const now = performance.now();
      // Der Klick, der die Maus sperrt, löst keinen Angriff aus. Klappt die Sperre nicht,
      // zählen weitere Klicks normal (Fallback: Kamera mit gedrückter Maustaste drehen).
      if (now - this.lastLockRequest > 2000) {
        this.lastLockRequest = now;
        this.requestPointerLock();
        this.dragging = true;
        return;
      }
    }
    this.dragging = true;
    this.press('Mouse' + e.button);
  };

  private onMouseUp = (e: MouseEvent) => {
    this.down.delete('Mouse' + e.button);
    this.dragging = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.pointerLocked || (this.dragging && e.buttons !== 0)) {
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    }
  };

  // ---------- Abfragen ----------
  isDown(action: Action): boolean {
    if (!this.gameplayEnabled) return false;
    return this.down.has(this.codeFor(action)) || this.virtualDown.has(action);
  }

  wasPressed(action: Action): boolean {
    if (!this.gameplayEnabled) return false;
    return this.pressedThisFrame.has(this.codeFor(action)) || this.virtualPressed.has(action);
  }

  /** Bewegung: x = rechts, y = vorwärts, Länge <= 1 */
  getMove(): { x: number; y: number } {
    if (!this.gameplayEnabled) return { x: 0, y: 0 };
    if (this.joystick.active) return { x: this.joystick.x, y: this.joystick.y };
    let x = 0;
    let y = 0;
    if (this.isDown('forward')) y += 1;
    if (this.isDown('back')) y -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('left')) x -= 1;
    const len = Math.hypot(x, y);
    return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }

  consumeLook(): { x: number; y: number } {
    const r = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return this.gameplayEnabled ? r : { x: 0, y: 0 };
  }

  // ---------- virtuelle Eingaben (Touch) ----------
  setJoystick(x: number, y: number, active: boolean): void {
    this.joystick.x = x;
    this.joystick.y = y;
    this.joystick.active = active;
  }

  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  setVirtual(action: Action, isDown: boolean): void {
    if (isDown) {
      if (!this.virtualDown.has(action)) this.virtualPressed.add(action);
      this.virtualDown.add(action);
    } else {
      this.virtualDown.delete(action);
    }
  }

  tapVirtual(action: Action): void {
    this.virtualPressed.add(action);
  }

  endFrame(): void {
    this.pressedThisFrame.clear();
    this.virtualPressed.clear();
  }
}
