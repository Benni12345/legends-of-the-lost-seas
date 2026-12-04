/**
 * Einstellungen inkl. frei belegbarer Tasten.
 * Bindings verwenden KeyboardEvent.code (z. B. "KeyW") oder "Mouse0"/"Mouse2".
 */
export type Action =
  | 'forward' | 'back' | 'left' | 'right'
  | 'jump' | 'sprint' | 'dodge'
  | 'attack' | 'heavy'
  | 'ability1' | 'ability2' | 'ability3' | 'ability4'
  | 'interact' | 'menu' | 'map' | 'potion' | 'settings';

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Vorwärts', back: 'Rückwärts', left: 'Links', right: 'Rechts',
  jump: 'Springen', sprint: 'Sprinten', dodge: 'Ausweichen',
  attack: 'Angriff', heavy: 'Schwerer Angriff',
  ability1: 'Fähigkeit 1', ability2: 'Fähigkeit 2', ability3: 'Fähigkeit 3', ability4: 'Fähigkeit 4',
  interact: 'Interagieren', menu: 'Charaktermenü', map: 'Karte', potion: 'Heiltrank', settings: 'Einstellungen',
};

export const DEFAULT_BINDINGS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', sprint: 'ShiftLeft', dodge: 'KeyC',
  attack: 'Mouse0', heavy: 'Mouse2',
  ability1: 'KeyQ', ability2: 'KeyE', ability3: 'KeyR', ability4: 'KeyF',
  interact: 'KeyG', menu: 'Tab', map: 'KeyM', potion: 'KeyH', settings: 'KeyO',
};

export type Quality = 'low' | 'high';
export type TouchMode = 'auto' | 'on' | 'off';

export interface SettingsData {
  bindings: Record<Action, string>;
  volume: number;
  quality: Quality;
  sensitivity: number;
  invertY: boolean;
  touchMode: TouchMode;
  showFps: boolean;
}

const KEY = 'lols_settings';

export class Settings {
  data: SettingsData;
  private listeners = new Set<() => void>();

  constructor(defaultQuality: Quality) {
    this.data = {
      bindings: { ...DEFAULT_BINDINGS },
      volume: 0.7,
      quality: defaultQuality,
      sensitivity: 1,
      invertY: false,
      touchMode: 'auto',
      showFps: false,
    };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SettingsData>;
        this.data = { ...this.data, ...parsed, bindings: { ...DEFAULT_BINDINGS, ...(parsed.bindings ?? {}) } };
      }
    } catch {
      /* Standardwerte */
    }
  }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    this.data[key] = value;
    this.persist();
  }

  bind(action: Action, code: string): void {
    // Doppelte Belegung auflösen: alte Aktion bekommt die bisherige Taste dieser Aktion
    const previous = this.data.bindings[action];
    for (const a of Object.keys(this.data.bindings) as Action[]) {
      if (a !== action && this.data.bindings[a] === code) this.data.bindings[a] = previous;
    }
    this.data.bindings[action] = code;
    this.persist();
  }

  resetBindings(): void {
    this.data.bindings = { ...DEFAULT_BINDINGS };
    this.persist();
  }

  onChange(cb: () => void): void {
    this.listeners.add(cb);
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignorieren */
    }
    for (const l of this.listeners) l();
  }
}

/** Anzeigename einer Taste */
export function keyLabel(code: string): string {
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse1') return 'MMB';
  if (code === 'Mouse2') return 'RMB';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Leer', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Strg', AltLeft: 'Alt',
    Tab: 'Tab', Escape: 'Esc', Enter: 'Enter', ArrowUp: 'Hoch', ArrowDown: 'Runter',
    ArrowLeft: 'Links', ArrowRight: 'Rechts', CapsLock: 'Caps',
  };
  return map[code] ?? code;
}
