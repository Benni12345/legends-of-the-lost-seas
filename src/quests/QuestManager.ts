/**
 * Quest-System: Annahme, Fortschritt, Abgabe, Belohnungen. Keine Grafik.
 * Fortschritt kommt über den EventBus (Gegner besiegt, Insel erreicht).
 */
import type { EventBus } from '../core/EventBus';
import { QUESTS, getQuest, type QuestDef } from '../data/quests';
import type { Inventory } from '../inventory/Inventory';
import type { PlayerStats } from '../player/PlayerStats';

export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'completed';

interface QuestRecord {
  state: 'active' | 'completed';
  progress: number[];
}

export type QuestSaveData = Record<string, QuestRecord>;

export class QuestManager {
  private records: Record<string, QuestRecord> = {};
  /** vom Spieler im HUD verfolgte Quest */
  trackedId: string | null = null;

  constructor(private bus: EventBus, private stats: PlayerStats, private inv: Inventory) {
    bus.on('enemyKilled', (e) => this.advance('kill', e.enemyId));
    bus.on('islandEntered', (e) => this.advance('reach', e.islandId));
    bus.on('itemAdded', () => this.notifyCollect());
  }

  status(id: string): QuestStatus {
    const rec = this.records[id];
    if (rec?.state === 'completed') return 'completed';
    if (rec?.state === 'active') return this.isComplete(id) ? 'ready' : 'active';
    return this.requirementsMet(getQuest(id)) ? 'available' : 'locked';
  }

  requirementsMet(q: QuestDef): boolean {
    if (q.requires.level && this.stats.level < q.requires.level) return false;
    return (q.requires.quests ?? []).every((r) => this.records[r]?.state === 'completed');
  }

  /** Fortschritt eines Ziels (bei Sammelzielen aus dem Inventar berechnet) */
  objectiveProgress(id: string, index: number): number {
    const q = getQuest(id);
    const o = q.objectives[index];
    if (o.type === 'collect') return Math.min(o.count, this.inv.count(o.target));
    return Math.min(o.count, this.records[id]?.progress[index] ?? 0);
  }

  isComplete(id: string): boolean {
    const q = getQuest(id);
    return q.objectives.every((o, i) => this.objectiveProgress(id, i) >= o.count);
  }

  accept(id: string): boolean {
    if (this.status(id) !== 'available') return false;
    const q = getQuest(id);
    this.records[id] = { state: 'active', progress: q.objectives.map(() => 0) };
    this.trackedId = id;
    this.bus.emit('questAccepted', { questId: id });
    return true;
  }

  turnIn(id: string): boolean {
    if (this.status(id) !== 'ready') return false;
    const q = getQuest(id);
    for (const o of q.objectives) {
      if (o.type === 'collect') this.inv.remove(o.target, o.count);
    }
    this.records[id].state = 'completed';
    const r = q.rewards;
    if (r.gold) this.stats.addGold(r.gold);
    if (r.pearls) this.stats.addPearls(r.pearls);
    for (const it of r.items ?? []) this.inv.add(it.itemId, it.qty);
    this.stats.addXp(r.xp);
    if (this.trackedId === id) this.trackedId = this.activeQuests()[0]?.id ?? null;
    this.bus.emit('questCompleted', { questId: id });
    return true;
  }

  activeQuests(): QuestDef[] {
    return QUESTS.filter((q) => this.records[q.id]?.state === 'active');
  }

  completedCount(): number {
    return Object.values(this.records).filter((r) => r.state === 'completed').length;
  }

  /** Quests eines NPCs nach Status gruppiert */
  questsFor(npcId: string): { available: QuestDef[]; active: QuestDef[]; ready: QuestDef[] } {
    const res = { available: [] as QuestDef[], active: [] as QuestDef[], ready: [] as QuestDef[] };
    for (const q of QUESTS) {
      if (q.giver !== npcId) continue;
      const s = this.status(q.id);
      if (s === 'available') res.available.push(q);
      else if (s === 'active') res.active.push(q);
      else if (s === 'ready') res.ready.push(q);
    }
    return res;
  }

  /** Nächste Quest, die wegen Level noch gesperrt ist (für Hinweise) */
  lockedByLevel(npcId: string): QuestDef | null {
    for (const q of QUESTS) {
      if (q.giver !== npcId || this.records[q.id]) continue;
      const questsOk = (q.requires.quests ?? []).every((r) => this.records[r]?.state === 'completed');
      if (questsOk && q.requires.level && this.stats.level < q.requires.level) return q;
    }
    return null;
  }

  private advance(type: 'kill' | 'reach', target: string): void {
    for (const q of this.activeQuests()) {
      const rec = this.records[q.id];
      let changed = false;
      q.objectives.forEach((o, i) => {
        if (o.type === type && o.target === target && rec.progress[i] < o.count) {
          rec.progress[i]++;
          changed = true;
        }
      });
      if (changed) {
        this.bus.emit('questProgress', { questId: q.id });
        if (this.isComplete(q.id)) {
          this.bus.emit('toast', { text: `Quest bereit zur Abgabe: ${q.title}`, kind: 'good' });
        }
      }
    }
  }

  private notifyCollect(): void {
    for (const q of this.activeQuests()) {
      if (q.objectives.some((o) => o.type === 'collect')) this.bus.emit('questProgress', { questId: q.id });
    }
  }

  toData(): QuestSaveData {
    return JSON.parse(JSON.stringify(this.records));
  }

  load(d: QuestSaveData | undefined, tracked?: string | null): void {
    this.records = {};
    for (const [id, rec] of Object.entries(d ?? {})) {
      const q = QUESTS.find((x) => x.id === id);
      if (!q || (rec.state !== 'active' && rec.state !== 'completed')) continue;
      const progress = q.objectives.map((_, i) => Number(rec.progress?.[i] ?? 0));
      this.records[id] = { state: rec.state, progress };
    }
    this.trackedId = tracked && this.records[tracked]?.state === 'active' ? tracked : this.activeQuests()[0]?.id ?? null;
  }
}
