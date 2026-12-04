/**
 * Typisierter Event-Bus. Systeme kommunizieren darüber, ohne sich direkt zu kennen
 * (z. B. Gegner stirbt -> Quest-Fortschritt, XP, Sound, UI).
 */
export interface GameEvents {
  enemyKilled: { enemyId: string; isBoss: boolean; x: number; y: number; z: number };
  itemAdded: { itemId: string; qty: number };
  islandEntered: { islandId: string };
  levelUp: { level: number };
  xpGained: { amount: number };
  goldChanged: { gold: number; delta: number };
  questAccepted: { questId: string };
  questCompleted: { questId: string };
  questProgress: { questId: string };
  playerDamaged: { amount: number };
  playerDied: Record<string, never>;
  playerRespawned: Record<string, never>;
  masteryUp: { essence: string; level: number };
  abilityUnlocked: { abilityId: string; name: string };
  bossEngaged: { enemyId: string };
  bossDefeated: { enemyId: string };
  toast: { text: string; kind?: 'info' | 'good' | 'warn' };
  saveRequested: Record<string, never>;
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(type: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as Handler<unknown>);
    return () => set!.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const h of [...set]) {
      try {
        h(payload);
      } catch (err) {
        console.error(`[EventBus] Fehler in Handler für "${String(type)}"`, err);
      }
    }
  }
}
