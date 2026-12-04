/**
 * CrazyGames HTML5 SDK v3 Integration.
 * Verwendet ausschließlich dokumentierte Funktionen (docs.crazygames.com, Stand 12/2026):
 *  - SDK.init(), SDK.environment
 *  - game.loadingStart/loadingStop/gameplayStart/gameplayStop/happytime
 *  - game.reportGameCompletedPercentage, game.settings, game.addSettingsChangeListener
 *  - ad.requestAd('midgame', { adStarted, adFinished, adError })
 *  - data.getItem/setItem/removeItem
 *  - user.systemInfo.device.type
 */
import { LocalStorageBackend, type StorageBackend } from '../save/SaveManager';
import { LocalPlatform, type AdCallbacks, type DeviceType, type Platform } from './Platform';

interface CrazySDK {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled';
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    reportGameCompletedPercentage(percent: number): void;
    settings: { disableChat: boolean; muteAudio: boolean };
    addSettingsChangeListener(listener: (settings: unknown) => void): void;
  };
  ad: {
    requestAd(
      type: 'midgame' | 'rewarded',
      callbacks: { adStarted?: () => void; adFinished?: () => void; adError?: (error: unknown) => void },
    ): void;
  };
  data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
  user: {
    systemInfo?: { device?: { type?: string } };
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK: CrazySDK };
  }
}

/** Speicher über das CrazyGames Data Module (synchronisiert für eingeloggte Spieler). */
class CrazyDataBackend implements StorageBackend {
  readonly name = 'CrazyGames Data';
  private local = new LocalStorageBackend();

  constructor(private sdk: CrazySDK) {}

  getItem(key: string): string | null {
    try {
      const v = this.sdk.data.getItem(key);
      if (v !== null && v !== undefined) return v;
      // Einmalige Migration eines älteren localStorage-Spielstands
      const legacy = this.local.getItem(key);
      if (legacy !== null) this.sdk.data.setItem(key, legacy);
      return legacy;
    } catch (err) {
      console.warn('[CrazyGames] data.getItem fehlgeschlagen, nutze localStorage', err);
      return this.local.getItem(key);
    }
  }

  setItem(key: string, value: string): void {
    try {
      this.sdk.data.setItem(key, value);
    } catch (err) {
      console.warn('[CrazyGames] data.setItem fehlgeschlagen, nutze localStorage', err);
      this.local.setItem(key, value);
    }
  }

  removeItem(key: string): void {
    try {
      this.sdk.data.removeItem(key);
    } catch {
      /* ignorieren */
    }
    this.local.removeItem(key);
  }
}

export class CrazyGamesPlatform implements Platform {
  readonly name = 'crazygames';
  private fallback = new LocalPlatform();
  private backend: StorageBackend | null = null;
  private playing = false;

  constructor(private sdk: CrazySDK) {}

  async init(): Promise<void> {
    await this.sdk.init();
    this.backend = new CrazyDataBackend(this.sdk);
  }

  private safe(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      console.warn('[CrazyGames] SDK-Aufruf fehlgeschlagen', err);
    }
  }

  loadingStart(): void {
    this.safe(() => this.sdk.game.loadingStart());
  }

  loadingStop(): void {
    this.safe(() => this.sdk.game.loadingStop());
  }

  gameplayStart(): void {
    if (this.playing) return;
    this.playing = true;
    this.safe(() => this.sdk.game.gameplayStart());
  }

  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.safe(() => this.sdk.game.gameplayStop());
  }

  happytime(): void {
    this.safe(() => this.sdk.game.happytime());
  }

  reportProgress(percent: number): void {
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    this.safe(() => this.sdk.game.reportGameCompletedPercentage(p));
  }

  requestMidgameAd(cb: AdCallbacks): void {
    let started = false;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      cb.onEnd();
    };
    try {
      this.sdk.ad.requestAd('midgame', {
        adStarted: () => {
          started = true;
          cb.onStart();
        },
        adFinished: end,
        adError: (e) => {
          if (import.meta.env.DEV) console.debug('[CrazyGames] adError', e);
          if (!started) cb.onStart();
          end();
        },
      });
    } catch {
      cb.onStart();
      end();
    }
  }

  isAudioMuted(): boolean {
    try {
      return !!this.sdk.game.settings?.muteAudio;
    } catch {
      return false;
    }
  }

  onSettingsChange(cb: () => void): void {
    this.safe(() => this.sdk.game.addSettingsChangeListener(() => cb()));
  }

  deviceType(): DeviceType {
    const t = this.sdk.user?.systemInfo?.device?.type;
    if (t === 'desktop' || t === 'tablet' || t === 'mobile') return t;
    return this.fallback.deviceType();
  }

  storage(): StorageBackend {
    return this.backend ?? this.fallback.storage();
  }
}

/**
 * Erzeugt die passende Plattform. Ohne SDK (oder in der Umgebung "disabled",
 * in der jeder SDK-Aufruf einen Fehler wirft) wird die lokale Plattform verwendet.
 */
export async function createPlatform(timeoutMs = 5000): Promise<Platform> {
  const sdk = window.CrazyGames?.SDK;
  if (!sdk) return new LocalPlatform();
  try {
    const platform = new CrazyGamesPlatform(sdk);
    await Promise.race([
      platform.init(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('SDK init timeout')), timeoutMs)),
    ]);
    if (sdk.environment === 'disabled') return new LocalPlatform();
    console.info('[CrazyGames] SDK bereit, Umgebung:', sdk.environment);
    return platform;
  } catch (err) {
    console.warn('[CrazyGames] SDK nicht verfügbar, lokaler Modus', err);
    return new LocalPlatform();
  }
}
