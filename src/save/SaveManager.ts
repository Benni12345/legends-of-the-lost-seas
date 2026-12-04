/**
 * Speichern & Laden.
 * Das Backend ist austauschbar: localStorage (lokal), CrazyGames Data Module (Cloud-Sync für
 * eingeloggte Spieler) oder später ein eigener Server.
 *
 * Hinweis Multiplayer: Diese Speicherung ist clientseitig und damit manipulierbar.
 * Für echtes Multiplayer/PvP muss ein autoritativer Server die Werte halten.
 */
import type { InventoryData } from '../inventory/Inventory';
import type { PlayerStatsData } from '../player/PlayerStats';
import type { QuestSaveData } from '../quests/QuestManager';

export interface StorageBackend {
  readonly name: string;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class LocalStorageBackend implements StorageBackend {
  readonly name = 'localStorage';
  private memory = new Map<string, string>();

  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return this.memory.get(key) ?? null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      this.memory.set(key, value);
    }
  }

  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      this.memory.delete(key);
    }
  }
}

export const SAVE_VERSION = 1;
const SAVE_KEY = 'lols_save';
/** CrazyGames Data Module: max. 1 MB als JSON-String */
const MAX_SAVE_BYTES = 1_000_000;

export interface SaveData {
  version: number;
  savedAt: number;
  stats: PlayerStatsData;
  inventory: InventoryData;
  quests: QuestSaveData;
  trackedQuest: string | null;
  flags: Record<string, boolean>;
  position?: { x: number; z: number };
}

export class SaveManager {
  constructor(private backend: StorageBackend) {}

  get backendName(): string {
    return this.backend.name;
  }

  hasSave(): boolean {
    return this.backend.getItem(SAVE_KEY) !== null;
  }

  load(): SaveData | null {
    const raw = this.backend.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw) as SaveData;
      return this.migrate(data);
    } catch (err) {
      console.warn('[Save] Spielstand beschädigt, wird ignoriert.', err);
      return null;
    }
  }

  save(data: Omit<SaveData, 'version' | 'savedAt'>): boolean {
    const full: SaveData = { ...data, version: SAVE_VERSION, savedAt: Date.now() };
    const json = JSON.stringify(full);
    if (json.length > MAX_SAVE_BYTES) {
      console.error('[Save] Spielstand zu groß:', json.length);
      return false;
    }
    try {
      this.backend.setItem(SAVE_KEY, json);
      return true;
    } catch (err) {
      console.error('[Save] Speichern fehlgeschlagen', err);
      return false;
    }
  }

  clear(): void {
    this.backend.removeItem(SAVE_KEY);
  }

  /** Alte Spielstände auf das aktuelle Format bringen. */
  private migrate(data: SaveData): SaveData {
    if (!data.version) data.version = 1;
    // Zukünftige Versionen: if (data.version === 1) { ...; data.version = 2; }
    data.flags = data.flags ?? {};
    data.quests = data.quests ?? {};
    return data;
  }
}
