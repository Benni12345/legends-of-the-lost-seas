/**
 * Zentrale Spielklasse: erzeugt alle Systeme, verbindet sie über den EventBus
 * und führt die Spielschleife aus.
 */
import * as THREE from 'three';
import { ADS, COMBAT, ECONOMY, MASTERY } from '../config/balance';
import { AbilitySystem } from '../abilities/AbilitySystem';
import { AudioManager } from '../audio/AudioManager';
import { CombatSystem, type Damageable } from '../combat/CombatSystem';
import { ESSENCES, type ElementId } from '../data/essences';
import { getItem } from '../data/items';
import { getIsland } from '../data/islands';
import { NPCS } from '../data/npcs';
import { QUESTS, getQuest } from '../data/quests';
import type { Boss } from '../enemies/Boss';
import type { Enemy } from '../enemies/Enemy';
import { EnemyManager } from '../enemies/EnemyManager';
import { Inventory } from '../inventory/Inventory';
import { buyItem, sellSlot } from '../inventory/Shop';
import { Npc } from '../npc/Npc';
import type { Platform } from '../platform/Platform';
import { Player } from '../player/Player';
import { PlayerCombat } from '../player/PlayerCombat';
import { PlayerStats } from '../player/PlayerStats';
import { QuestManager } from '../quests/QuestManager';
import { CameraRig } from '../render/CameraRig';
import { GameRenderer } from '../render/Renderer';
import { Sky } from '../render/Sky';
import { VFX } from '../render/VFX';
import { Water } from '../render/Water';
import { SaveManager } from '../save/SaveManager';
import { UIManager } from '../ui/UIManager';
import { Boat } from '../world/Boat';
import { World } from '../world/World';
import { EventBus } from './EventBus';
import { InputManager } from './InputManager';
import { Settings, keyLabel } from './Settings';

export type GameMode = 'loading' | 'title' | 'playing' | 'dead';

/** Geplanter Gesamtumfang an Quests (für reportGameCompletedPercentage) */
const PLANNED_TOTAL_QUESTS = 40;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

interface Interaction {
  label: string;
  run: () => void;
}

export class Game {
  readonly bus = new EventBus();
  readonly settings: Settings;
  readonly renderer: GameRenderer;
  readonly input: InputManager;
  readonly audio = new AudioManager();
  readonly stats: PlayerStats;
  readonly inv: Inventory;
  readonly quests: QuestManager;
  readonly saves: SaveManager;
  world!: World;
  vfx!: VFX;
  combat!: CombatSystem;
  cameraRig!: CameraRig;
  water!: Water;
  sky!: Sky;
  player!: Player;
  playerCombat!: PlayerCombat;
  abilities!: AbilitySystem;
  enemies!: EnemyManager;
  boat!: Boat;
  npcs: Npc[] = [];
  ui!: UIManager;
  mode: GameMode = 'loading';
  isTouch = false;

  private flags: Record<string, boolean> = {};
  private time = 0;
  private lastFrame = 0;
  private hitstop = 0;
  private autosaveTimer = 30;
  private saveDebounce = -1;
  private lastAdTime = Date.now();
  private interaction: Interaction | null = null;
  private slowFrames = 0;
  private autoLowered = false;
  private titleAngle = 0;

  constructor(canvas: HTMLCanvasElement, private uiRoot: HTMLElement, private platform: Platform) {
    const mobile = platform.deviceType() !== 'desktop';
    this.settings = new Settings(mobile ? 'low' : 'high');
    this.renderer = new GameRenderer(canvas);
    this.input = new InputManager(canvas, this.settings);
    this.stats = new PlayerStats(this.bus);
    this.inv = new Inventory(ECONOMY.inventorySlots, this.bus);
    this.quests = new QuestManager(this.bus, this.stats, this.inv);
    this.saves = new SaveManager(platform.storage());
  }

  get saveBackendName(): string {
    return this.saves.backendName;
  }

  // ======================================================================
  // Laden
  // ======================================================================
  async load(progress: (p: number, text: string) => void): Promise<void> {
    const scene = this.renderer.scene;
    progress(0.05, 'Himmel und Meer');
    this.sky = new Sky(this.renderer.sunDir);
    scene.add(this.sky.group);
    this.water = new Water();
    scene.add(this.water.mesh);
    this.vfx = new VFX(scene);
    await nextFrame();

    this.world = new World(this.bus);
    scene.add(this.world.group);
    let step = 0;
    for (const label of this.world.build()) {
      step++;
      progress(0.1 + step * 0.07, label);
      await nextFrame();
    }

    this.cameraRig = new CameraRig(this.renderer.camera, (x, z) => this.world.heightAt(x, z));
    this.combat = new CombatSystem(this.vfx, this.world);
    this.player = new Player(this.stats, this.inv, this.world, this.bus, this.audio, this.vfx, scene);
    this.playerCombat = new PlayerCombat(this.player, this.combat, this.vfx, this.audio, this.cameraRig);
    this.abilities = new AbilitySystem(this.player, this.combat, this.vfx, this.audio, this.cameraRig, this.world, this.bus);
    progress(0.75, 'Bewohner und Gegner');
    await nextFrame();

    for (const def of NPCS) this.npcs.push(new Npc(def, this.world, scene));
    this.enemies = new EnemyManager(
      {
        world: this.world, vfx: this.vfx, combat: this.combat, audio: this.audio,
        cameraRig: this.cameraRig, scene, onDeath: (e) => this.onEnemyDeath(e),
      },
      {
        onEngage: (b) => this.onBossEngage(b),
        onDisengage: () => this.ui.hud.setBoss(null),
        onPhase: (b) => this.bus.emit('toast', { text: `${b.name} wird rasend!`, kind: 'warn' }),
      },
    );
    this.enemies.setTarget(this.player);
    this.combat.setTargets(() => {
      const list: Damageable[] = this.enemies.enemies;
      return this.player ? [...list, this.player] : list;
    });
    this.combat.onHit = (t, dealt, info) => this.onHit(t, dealt, info.crit, info.team, info.essence);

    this.boat = new Boat(this.world, this.vfx, scene);
    this.boat.place(this.world.dock.boatSpawn, this.world.dock.boatYaw);

    this.ui = new UIManager(this.uiRoot, this);
    this.wireEvents();
    this.applySettings();
    this.renderer.onResize(() => this.vfx.setViewport(this.renderer.renderer.domElement.height, this.renderer.camera.fov));
    this.vfx.setViewport(this.renderer.renderer.domElement.height, this.renderer.camera.fov);

    this.platform.onSettingsChange(() => this.audio.setPlatformMuted(this.platform.isAudioMuted()));
    this.audio.setPlatformMuted(this.platform.isAudioMuted());

    this.input.wantsPointerLock = () => !this.isTouch && this.mode === 'playing' && !this.ui.isModalOpen;
    this.input.onUiAction = (a) => {
      if (this.mode !== 'playing') return;
      if (a === 'menu') this.ui.toggleMenu();
      else if (a === 'map') this.ui.toggleMap();
      else if (a === 'settings') this.ui.toggleSettings();
    };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.ui.isModalOpen) this.ui.closeAll();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode !== 'title' && this.mode !== 'loading') this.saveGame(false);
    });
    // iOS: AudioContext bei jeder Geste fortsetzen (Vorgabe aus den CrazyGames-Anforderungen)
    const resume = () => this.audio.unlock();
    window.addEventListener('pointerup', resume);
    window.addEventListener('touchend', resume);
    window.addEventListener('keydown', resume);

    if (import.meta.env.DEV) this.installDevCheats();

    progress(0.9, 'Shader vorbereiten');
    this.player.teleport(this.world.spawnPoint);
    this.cameraRig.snapTo(this.player.position);
    this.renderer.renderer.compile(scene, this.renderer.camera);
    await nextFrame();
    progress(1, 'Bereit');

    this.mode = 'title';
    this.lastFrame = performance.now();
    requestAnimationFrame(this.loop);
  }

  // ======================================================================
  // Start / Speichern
  // ======================================================================
  showTitle(): void {
    this.mode = 'title';
    this.input.gameplayEnabled = false;
    this.ui.hud.show(false);
    this.ui.touch.show(false);
    this.ui.showTitle(this.saves.hasSave(), (fresh) => this.start(fresh));
  }

  start(fresh: boolean): void {
    this.audio.unlock();
    this.audio.play('click');
    if (fresh) this.newGame();
    else if (!this.loadGame()) this.newGame();
    this.ui.hideTitle();
    this.ui.hud.show(true);
    this.ui.touch.show(this.isTouch);
    this.mode = 'playing';
    this.input.gameplayEnabled = true;
    this.cameraRig.yaw = Math.PI;
    this.cameraRig.snapTo(this.player.position);
    this.platform.gameplayStart();
    this.reportProgress();
    const isl = this.world.islandAt(this.player.position.x, this.player.position.z);
    if (isl) {
      this.world.currentIsland = isl;
      this.ui.hud.islandBanner(isl.id);
    }
    if (fresh) {
      setTimeout(() => this.bus.emit('toast', { text: 'Sprich mit Mira im Dorf – sie hat eine Aufgabe für dich.', kind: 'info' }), 3800);
    }
  }

  private newGame(): void {
    this.saves.clear();
    this.stats.load({ gold: 50 });
    this.inv.load({});
    this.inv.add('driftwood_blade', 1);
    this.inv.add('potion_small', 3);
    this.inv.equip('driftwood_blade');
    this.quests.load({});
    this.flags = {};
    this.player.refreshWeapon();
    this.player.respawn(this.world.spawnPoint);
    this.boat.place(this.world.dock.boatSpawn, this.world.dock.boatYaw);
    this.saveGame(false);
  }

  private loadGame(): boolean {
    const d = this.saves.load();
    if (!d) return false;
    this.stats.load(d.stats);
    this.inv.load(d.inventory);
    this.quests.load(d.quests, d.trackedQuest);
    this.flags = d.flags ?? {};
    this.player.refreshWeapon();
    let spawn = this.world.spawnPoint.clone();
    if (d.position) {
      const h = this.world.heightAt(d.position.x, d.position.z);
      if (h > 0.3) spawn = new THREE.Vector3(d.position.x, h, d.position.z);
    }
    this.player.respawn(spawn);
    this.stats.hp = this.stats.maxHp;
    return true;
  }

  saveGame(showToast: boolean): void {
    if (this.mode === 'loading') return;
    const p = this.player.position;
    const onLand = !this.player.onBoat && !this.player.swimming && this.world.heightAt(p.x, p.z) > 0.3;
    const ok = this.saves.save({
      stats: this.stats.toData(),
      inventory: this.inv.toData(),
      quests: this.quests.toData(),
      trackedQuest: this.quests.trackedId,
      flags: this.flags,
      position: onLand ? { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 } : undefined,
    });
    if (showToast) this.bus.emit('toast', { text: ok ? 'Spiel gespeichert.' : 'Speichern fehlgeschlagen.', kind: ok ? 'good' : 'warn' });
  }

  /** Speichern mit kurzer Verzögerung bündeln */
  requestSave(): void {
    this.saveDebounce = 1;
  }

  resetSave(): void {
    this.saves.clear();
    this.ui.closeAll();
    this.platform.gameplayStop();
    this.showTitle();
  }

  private reportProgress(): void {
    this.platform.reportProgress(Math.min(100, (this.quests.completedCount() / PLANNED_TOTAL_QUESTS) * 100));
  }

  // ======================================================================
  // Ereignisse
  // ======================================================================
  private wireEvents(): void {
    const b = this.bus;
    const hud = this.ui.hud;
    b.on('toast', (t) => hud.toast(t.text, t.kind));
    b.on('levelUp', (e) => {
      hud.levelUp(e.level);
      this.vfx.levelUp(this.player.position);
      this.audio.play('levelup');
      hud.toast(`Level ${e.level}! +3 Statuspunkte (Tab)`, 'good');
      this.requestSave();
    });
    b.on('islandEntered', (e) => {
      hud.islandBanner(e.islandId);
      const isl = getIsland(e.islandId);
      if (!isl.hasContent) setTimeout(() => hud.toast('Diese Insel wird in einer späteren Phase mit Inhalten gefüllt.'), 2000);
    });
    b.on('questAccepted', (e) => {
      hud.toast(`Neue Quest: ${getQuest(e.questId).title}`, 'good');
      this.audio.play('quest');
      this.requestSave();
    });
    b.on('questCompleted', (e) => {
      const q = getQuest(e.questId);
      hud.toast(`Quest abgeschlossen: ${q.title}`, 'good');
      this.audio.play('quest');
      this.reportProgress();
      this.requestSave();
    });
    b.on('masteryUp', (e) => hud.toast(`${ESSENCES[e.essence as ElementId].name}: Mastery ${e.level}`, 'good'));
    b.on('abilityUnlocked', (e) => {
      hud.toast(`Neue Fähigkeit: ${e.name}`, 'good');
      this.audio.play('levelup', 0.6);
    });
    b.on('playerDied', () => {
      this.mode = 'dead';
      this.ui.closeAll();
      this.ui.showDeath(true);
      this.input.exitPointerLock();
      this.platform.gameplayStop();
    });
    b.on('goldChanged', (e) => {
      if (e.delta > 0) this.audio.play('coin', 0.5);
    });
  }

  private onHit(t: Damageable, dealt: number, crit: boolean, team: 'player' | 'enemy', essence?: ElementId): void {
    const head = t.position.clone();
    head.y += t.height + 0.3;
    if (team === 'player') {
      this.ui.hud.floatText(head, String(dealt), crit ? 'crit' : 'normal');
      this.audio.play(crit ? 'crit' : 'hit', 0.8);
      this.hitstop = Math.max(this.hitstop, crit ? COMBAT.hitstop * 1.6 : COMBAT.hitstop);
      if (crit) this.cameraRig.shake(0.15, 0.12);
      if (essence) this.stats.addMasteryXp(essence, dealt * MASTERY.xpPerDamage);
      const p = t.position.clone();
      p.y += t.height * 0.5;
      this.vfx.burst(p, { count: crit ? 10 : 5, colors: [0xffffff, 0xffe08a], speed: 6, size: 0.35, life: 0.3, up: 1 });
    } else {
      this.ui.hud.floatText(head, `-${dealt}`, 'player');
      this.cameraRig.shake(0.2, 0.15);
    }
  }

  private onEnemyDeath(e: Enemy): void {
    const def = e.def;
    this.stats.addXp(def.xp);
    this.stats.addGold(def.gold);
    if (def.pearls) this.stats.addPearls(def.pearls);
    const head = e.position.clone();
    head.y += e.height + 0.8;
    this.ui.hud.floatText(head, `+${def.xp} XP  +${def.gold} Gold`, 'info');
    this.enemies.dropLoot(e);
    this.bus.emit('enemyKilled', { enemyId: def.id, isBoss: !!def.boss, x: e.position.x, y: e.position.y, z: e.position.z });
    if (def.boss) {
      this.ui.hud.setBoss(null);
      this.platform.happytime();
      this.bus.emit('bossDefeated', { enemyId: def.id });
      this.ui.hud.toast(`${def.name} besiegt!${def.pearls ? ` +${def.pearls} Perlen` : ''}`, 'good');
      this.vfx.levelUp(e.position);
      this.requestSave();
    }
  }

  private onBossEngage(b: Boss): void {
    this.ui.hud.setBoss(b);
    this.bus.emit('bossEngaged', { enemyId: b.def.id });
    this.ui.hud.toast(`${b.name} erwacht!`, 'warn');
  }

  /** Wird vom UIManager aufgerufen, wenn sich der Modal-Zustand ändert. */
  onModalChange(open: boolean): void {
    this.input.gameplayEnabled = !open;
    if (open) {
      this.input.exitPointerLock();
      this.platform.gameplayStop();
    } else if (this.mode === 'playing') {
      this.platform.gameplayStart();
    }
  }

  // ======================================================================
  // Aktionen (von UI und Eingabe)
  // ======================================================================
  applySettings(): void {
    const d = this.settings.data;
    const deviceMobile = this.platform.deviceType() !== 'desktop';
    this.isTouch = d.touchMode === 'on' || (d.touchMode === 'auto' && deviceMobile);
    this.renderer.setQuality(d.quality, deviceMobile);
    this.vfx.density = d.quality === 'high' ? 1 : 0.5;
    this.audio.setVolume(d.volume);
    this.cameraRig.sensitivity = d.sensitivity;
    this.cameraRig.invertY = d.invertY;
    if (this.ui) this.ui.touch.show(this.isTouch && this.mode !== 'title' && this.mode !== 'loading');
    this.vfx.setViewport(this.renderer.renderer.domElement.height, this.renderer.camera.fov);
  }

  equip(itemId: string): void {
    if (this.inv.equip(itemId)) {
      this.player.refreshWeapon();
      this.audio.play('pickup');
      this.bus.emit('toast', { text: `${getItem(itemId).name} ausgerüstet.` });
      this.requestSave();
    }
  }

  useSlot(index: number): void {
    const slot = this.inv.slots[index];
    if (!slot) return;
    const def = getItem(slot.itemId);
    if (!def.healPercent) return;
    if (this.stats.hp >= this.stats.maxHp) {
      this.bus.emit('toast', { text: 'Du bist bereits vollständig geheilt.' });
      return;
    }
    this.inv.removeAt(index, 1);
    const amount = Math.round(this.stats.maxHp * def.healPercent);
    this.player.heal(amount);
    const head = this.player.position.clone();
    head.y += 2.4;
    this.ui.hud.floatText(head, `+${amount}`, 'heal');
    this.vfx.burst(this.player.position.clone().setY(this.player.position.y + 1), { count: 16, colors: [0x6fdc6f, 0xffffff], speed: 3, up: 3, gravity: -2, size: 0.45 });
    this.audio.play('pickup');
  }

  usePotion(): void {
    if (this.mode !== 'playing' || this.player.dead) return;
    const idx = this.inv.findPotionIndex();
    if (idx < 0) {
      this.bus.emit('toast', { text: 'Keine Heiltränke. Okko verkauft welche.', kind: 'warn' });
      return;
    }
    this.useSlot(idx);
  }

  buy(itemId: string): void {
    const r = buyItem(this.stats, this.inv, itemId);
    this.bus.emit('toast', { text: r.message, kind: r.ok ? 'good' : 'warn' });
    this.audio.play(r.ok ? 'coin' : 'error');
    if (r.ok) this.requestSave();
  }

  sell(index: number): void {
    const r = sellSlot(this.stats, this.inv, index);
    this.bus.emit('toast', { text: r.message, kind: r.ok ? 'good' : 'warn' });
    if (r.ok) this.requestSave();
    else this.audio.play('error');
  }

  chooseEssence(id: ElementId): void {
    const s = this.stats;
    if (s.essence === id) return;
    if (s.essence) {
      if (!s.addGold(-ECONOMY.essenceSwapCost)) {
        this.bus.emit('toast', { text: 'Nicht genug Gold.', kind: 'warn' });
        return;
      }
    }
    s.essence = id;
    s.getMastery(id);
    this.abilities.resetCooldowns();
    const ess = ESSENCES[id];
    this.vfx.ring(this.player.position, ess.colors.mid, 0.5, 5, 0.8);
    this.vfx.burst(this.player.position.clone().setY(this.player.position.y + 1.2), { count: 40, colors: [ess.colors.core, ess.colors.mid], speed: 6, up: 4, gravity: -1, size: 0.6, life: 1 });
    this.audio.play('levelup');
    const hint = this.isTouch ? 'Fähigkeit 1 ist bereit.' : `Fähigkeit 1 ist bereit (Taste ${keyLabel(this.settings.data.bindings.ability1)}).`;
    this.bus.emit('toast', { text: `Du trägst nun die ${ess.name}. ${hint}`, kind: 'good' });
    this.requestSave();
  }

  respawnPlayer(): void {
    if (this.mode !== 'dead') return;
    const doRespawn = () => {
      this.ui.showDeath(false);
      this.player.respawn(this.world.spawnPoint);
      this.cameraRig.snapTo(this.player.position);
      if (this.boat.position.distanceTo(this.world.dock.boatSpawn) > 60 && !this.boat.occupied) {
        this.boat.place(this.world.dock.boatSpawn, this.world.dock.boatYaw);
        this.bus.emit('toast', { text: 'Mira hat dein Boot zum Steg zurückgebracht.' });
      }
      this.mode = 'playing';
      this.platform.gameplayStart();
    };
    // Midgame-Werbung nur an natürlichen Pausen und höchstens alle 3 Minuten
    if (Date.now() - this.lastAdTime > ADS.midgameMinIntervalMs) {
      this.lastAdTime = Date.now();
      this.platform.requestMidgameAd({
        onStart: () => this.audio.setAdMuted(true),
        onEnd: () => {
          this.audio.setAdMuted(false);
          doRespawn();
        },
      });
    } else {
      doRespawn();
    }
  }

  // ---------- Interaktion ----------
  private boardBoat(): void {
    this.player.onBoat = true;
    this.boat.occupied = true;
    this.player.velocity.set(0, 0, 0);
    this.cameraRig.targetDistance = 14;
    this.cameraRig.heightOffset = 3;
    this.audio.play('splash', 0.6);
  }

  private leaveBoat(): void {
    const land = this.world.findLandingPoint(this.boat.position, 10);
    if (!land) {
      this.bus.emit('toast', { text: 'Kein Land in der Nähe zum Aussteigen.', kind: 'warn' });
      return;
    }
    this.boat.speed = 0;
    this.boat.occupied = false;
    this.player.onBoat = false;
    this.player.teleport(land.add(new THREE.Vector3(0, 0.2, 0)));
    this.cameraRig.targetDistance = 8;
    this.cameraRig.heightOffset = 1.6;
  }

  private talkTo(npc: Npc): void {
    const d = npc.def;
    const close = () => this.ui.hideDialog();
    if (d.role === 'shop') {
      this.ui.showDialog(d.name, d.title, d.greeting, [
        { label: 'Handeln', primary: true, action: () => this.ui.openShop(`${d.name}s Laden`, d.shopStock ?? []) },
        { label: 'Tschüss', action: close },
      ]);
      return;
    }
    if (d.role === 'essence') {
      const text = this.stats.essence
        ? `Die ${ESSENCES[this.stats.essence].name} brennt hell in dir. Möchtest du eine andere Kraft spüren?`
        : d.greeting;
      this.ui.showDialog(d.name, d.title, text, [
        { label: 'Essenzen ansehen', primary: true, action: () => this.ui.openEssence() },
        { label: 'Später', action: close },
      ]);
      return;
    }
    // Questgeberin
    const qs = this.quests.questsFor(d.id);
    if (qs.ready.length) {
      const q = qs.ready[0];
      const r = q.rewards;
      const reward = `Belohnung: ${r.xp} XP, ${r.gold} Gold${r.pearls ? `, ${r.pearls} Perlen` : ''}${r.items?.length ? `, ${r.items.map((i) => `${i.qty}× ${getItem(i.itemId).name}`).join(', ')}` : ''}`;
      this.ui.showDialog(d.name, d.title, q.dialogDone, [
        { label: 'Belohnung annehmen', primary: true, action: () => {
          this.quests.turnIn(q.id);
          this.talkTo(npc);
        } },
      ], reward);
      return;
    }
    if (qs.available.length) {
      const q = qs.available[0];
      const hint = !this.stats.essence ? ' (Tipp: Bei Saya am Schrein auf dem Hügel bekommst du eine Essenz – eine besondere Kraft.)' : '';
      this.ui.showDialog(d.name, d.title, q.dialogOffer + hint, [
        { label: 'Annehmen', primary: true, action: () => {
          this.quests.accept(q.id);
          close();
        } },
        { label: 'Später', action: close },
      ], `Belohnung: ${q.rewards.xp} XP, ${q.rewards.gold} Gold`);
      return;
    }
    if (qs.active.length) {
      this.ui.showDialog(d.name, d.title, qs.active[0].dialogProgress, [{ label: 'Bis bald', action: close }]);
      return;
    }
    const locked = this.quests.lockedByLevel(d.id);
    if (locked) {
      this.ui.showDialog(d.name, d.title, `Für die nächste Aufgabe solltest du stärker sein. Komm mit Level ${locked.requires.level} wieder.`, [{ label: 'Verstanden', action: close }]);
      return;
    }
    const allDone = QUESTS.filter((q) => q.giver === d.id).every((q) => this.quests.status(q.id) === 'completed');
    this.ui.showDialog(d.name, d.title, allDone
      ? 'Du hast Morgenriff gerettet! Hinter der Sturmwand warten neue Meere – sobald die Wege frei sind.'
      : d.greeting, [{ label: 'Bis bald', action: close }]);
  }

  private updateInteraction(): void {
    this.interaction = null;
    if (this.mode !== 'playing' || this.ui.isModalOpen) {
      this.ui.hud.setPrompt(null, '', null);
      return;
    }
    const p = this.player.position;
    if (this.player.onBoat) {
      this.interaction = { label: 'Aussteigen', run: () => this.leaveBoat() };
    } else {
      let best: Npc | null = null;
      let bestD = Infinity;
      for (const n of this.npcs) {
        const d = n.distanceTo(p);
        if (d < n.interactRadius && d < bestD) {
          best = n;
          bestD = d;
        }
      }
      if (best) {
        const npc = best;
        this.interaction = { label: `Mit ${npc.def.name} sprechen`, run: () => this.talkTo(npc) };
      } else if (Math.hypot(this.boat.position.x - p.x, this.boat.position.z - p.z) < 5 && !this.player.dead) {
        this.interaction = { label: 'Boot betreten', run: () => this.boardBoat() };
      }
    }
    const it = this.interaction;
    this.ui.hud.setPrompt(it?.label ?? null, this.settings.data.bindings.interact, it ? () => it.run() : null);
  }

  // ======================================================================
  // Spielschleife
  // ======================================================================
  private loop = (now: number) => {
    requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    try {
      this.update(rawDt);
    } catch (err) {
      console.error('[Game] Fehler in der Spielschleife', err);
    }
    this.renderer.render();
    this.input.endFrame();
  };

  private update(dt: number): void {
    this.time += dt;
    this.trackPerformance(dt);

    if (this.mode === 'title') {
      // Kamerafahrt um das Dorf als Hintergrund
      this.titleAngle += dt * 0.06;
      const cam = this.renderer.camera;
      cam.position.set(Math.sin(this.titleAngle) * 42, 18, Math.cos(this.titleAngle) * 42);
      cam.lookAt(0, 4, 0);
      this.water.update(this.time, cam.position.x, cam.position.z);
      this.sky.update(dt, cam.position);
      this.renderer.followShadow(new THREE.Vector3(0, 0, 0));
      this.world.update(dt);
      for (const n of this.npcs) n.update(dt, this.player.position);
      this.player.update(dt, this.input, this.cameraRig);
      this.boat.update(dt, null);
      return;
    }

    const modal = this.ui.isModalOpen;
    let sim = modal ? 0 : dt;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      sim *= 0.08;
    }

    const look = this.input.consumeLook();
    if (!modal) this.cameraRig.rotate(look.x, look.y);

    if (this.mode === 'playing' && !modal) {
      if (this.input.wasPressed('interact')) this.interaction?.run();
      if (this.input.wasPressed('potion')) this.usePotion();
    }

    if (sim > 0) {
      if (this.player.onBoat) {
        this.boat.update(sim, this.mode === 'playing' ? this.input : null);
        if (this.boat.hitStormWall) this.bus.emit('toast', { text: 'Die Sturmwand lässt dich noch nicht passieren (Zweites Meer ab Level 60).', kind: 'warn' });
        this.player.position.copy(this.boat.seat());
        this.player.yaw = this.boat.yaw;
      } else {
        this.boat.update(sim, null);
      }
      this.player.update(sim, this.input, this.cameraRig);
      if (this.mode === 'playing') {
        this.playerCombat.update(sim, this.input);
        this.abilities.update(sim, this.input);
      }
      this.enemies.update(sim, this.player.position, this.inv, (itemId, qty) => {
        const def = getItem(itemId);
        this.audio.play('pickup');
        const head = this.player.position.clone();
        head.y += 2.5;
        this.ui.hud.floatText(head, `+${qty} ${def.name}`, 'info');
      });
      this.combat.update(sim);
      this.vfx.update(sim);
      this.world.update(sim);
      for (const n of this.npcs) n.update(sim, this.player.position);
      this.world.updateIsland(this.player.position.x, this.player.position.z);
    }

    const focus = this.player.onBoat ? this.boat.position.clone().setY(this.boat.model.root.position.y) : this.player.position;
    this.cameraRig.update(dt, focus);
    const cam = this.renderer.camera.position;
    this.water.update(this.time, cam.x, cam.z);
    this.sky.update(dt, cam);
    this.renderer.followShadow(focus);
    this.audio.setAmbienceLevel(this.player.onBoat || this.player.swimming ? 1.6 : 1);

    this.updateInteraction();
    this.ui.update(dt);

    // Speichern
    if (this.saveDebounce > 0) {
      this.saveDebounce -= dt;
      if (this.saveDebounce <= 0) {
        this.saveDebounce = -1;
        this.saveGame(false);
      }
    }
    this.autosaveTimer -= dt;
    if (this.autosaveTimer <= 0) {
      this.autosaveTimer = 30;
      if (this.mode === 'playing') this.saveGame(false);
    }
  }

  /** Bei dauerhaft niedriger Framerate automatisch auf "Niedrig" schalten (einmalig). */
  private trackPerformance(dt: number): void {
    if (this.autoLowered || this.settings.data.quality === 'low' || this.mode !== 'playing') return;
    this.slowFrames = dt > 1 / 32 ? this.slowFrames + dt : Math.max(0, this.slowFrames - dt * 0.5);
    if (this.slowFrames > 6) {
      this.autoLowered = true;
      this.settings.set('quality', 'low');
      this.applySettings();
      this.bus.emit('toast', { text: 'Grafik auf "Niedrig" gestellt für flüssigeres Spielen.' });
    }
  }

  private installDevCheats(): void {
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'playing') return;
      if (e.code === 'F9') this.stats.addXp(1000);
      if (e.code === 'F10') this.stats.addGold(1000);
      if (e.code === 'F8' && this.stats.essence) this.stats.addMasteryXp(this.stats.essence, 2000);
      if (e.code === 'F7') {
        const f = getIsland('crystal_cliff').flatten[0];
        this.player.teleport(new THREE.Vector3(f.x - 15, f.h + 1, f.z));
      }
    });
    console.info('[Dev] Cheats: F7 Bossinsel, F8 Mastery, F9 +1000 XP, F10 +1000 Gold');
  }
}
