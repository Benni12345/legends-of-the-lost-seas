/**
 * Plattform-Abstraktion. Das Gameplay kennt nur dieses Interface –
 * so läuft das Spiel lokal ohne CrazyGames und auf CrazyGames mit SDK.
 */
import { LocalStorageBackend, type StorageBackend } from '../save/SaveManager';

export type DeviceType = 'desktop' | 'tablet' | 'mobile';

export interface AdCallbacks {
  onStart: () => void;
  onEnd: () => void;
}

export interface Platform {
  readonly name: string;
  init(): Promise<void>;
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;
  reportProgress(percent: number): void;
  /** Midgame-Werbung an einer natürlichen Pause. Ruft onStart/onEnd auf (auch bei Fehlern). */
  requestMidgameAd(cb: AdCallbacks): void;
  isAudioMuted(): boolean;
  onSettingsChange(cb: () => void): void;
  deviceType(): DeviceType;
  storage(): StorageBackend;
}

/** Fallback ohne SDK (lokale Entwicklung, eigene Website). */
export class LocalPlatform implements Platform {
  readonly name: string = 'local';
  private backend = new LocalStorageBackend();
  private playing = false;

  async init(): Promise<void> {}
  loadingStart(): void {}
  loadingStop(): void {}

  gameplayStart(): void {
    if (this.playing) return;
    this.playing = true;
    if (import.meta.env.DEV) console.debug('[Platform] gameplayStart');
  }

  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    if (import.meta.env.DEV) console.debug('[Platform] gameplayStop');
  }

  happytime(): void {}
  reportProgress(): void {}

  requestMidgameAd(cb: AdCallbacks): void {
    // Keine Werbung lokal: sofort weiter
    cb.onStart();
    cb.onEnd();
  }

  isAudioMuted(): boolean {
    return false;
  }

  onSettingsChange(): void {}

  deviceType(): DeviceType {
    // Nur als Fallback außerhalb von CrazyGames. Auf CrazyGames kommt der Wert aus dem SDK.
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (!coarse) return 'desktop';
    return Math.min(window.innerWidth, window.innerHeight) > 700 ? 'tablet' : 'mobile';
  }

  storage(): StorageBackend {
    return this.backend;
  }
}
