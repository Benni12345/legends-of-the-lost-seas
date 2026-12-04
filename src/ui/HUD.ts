/**
 * Ingame-HUD: Lebens-/Energie-/XP-Balken, Level, Währungen, Fähigkeiten mit Cooldowns,
 * Questtracker, Boss-Balken, Inselbanner, Toasts, Schadenszahlen, Gegner-Lebensbalken, NPC-Marker.
 */
import * as THREE from 'three';
import { css } from '../config/art';
import { keyLabel, type Action } from '../core/Settings';
import { getQuest } from '../data/quests';
import { getIsland, SEAS } from '../data/islands';
import type { Enemy } from '../enemies/Enemy';
import type { Game } from '../core/Game';
import { abilityIcon, UI_ICONS } from './Icons';
import { el, escapeHtml, onTap, setHtml, setText } from './dom';

interface FloatText {
  e: HTMLDivElement;
  pos: THREE.Vector3;
  age: number;
  life: number;
  vy: number;
}

const SLOT_ACTIONS: Action[] = ['ability1', 'ability2', 'ability3', 'ability4'];

export class HUD {
  readonly root: HTMLDivElement;
  private hpFill: HTMLElement;
  private hpLag: HTMLElement;
  private hpLabel: HTMLElement;
  private enFill: HTMLElement;
  private enLabel: HTMLElement;
  private lvl: HTMLElement;
  private essenceTag: HTMLElement;
  private gold: HTMLElement;
  private pearls: HTMLElement;
  private xpFill: HTMLElement;
  private xpText: HTMLElement;
  private abilityEls: { root: HTMLElement; cd: HTMLElement; cdText: HTMLElement; icon: HTMLElement; cost: HTMLElement }[] = [];
  private potionEl: { root: HTMLElement; count: HTMLElement; key: HTMLElement };
  private questEl: HTMLElement;
  private promptEl: HTMLElement;
  private promptAction: (() => void) | null = null;
  private bannerEl: HTMLElement;
  private bannerTimer = 0;
  private bossEl: HTMLElement;
  private bossFill: HTMLElement;
  private bossName: HTMLElement;
  private toastsEl: HTMLElement;
  private worldLayer: HTMLElement;
  private floats: FloatText[] = [];
  private ebarPool: HTMLDivElement[] = [];
  private markerPool: HTMLDivElement[] = [];
  private mouseHint: HTMLElement;
  private boatHint: HTMLElement;
  private fpsEl: HTMLElement;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private lastEssence: string | null = '__';
  private boss: Enemy | null = null;
  private tmp = new THREE.Vector3();
  private lastKeyLabels = '';

  constructor(parent: HTMLElement, private game: Game) {
    this.root = el('div', 'hud hidden', parent);
    this.worldLayer = el('div', 'world-layer', this.root);

    // Spielerrahmen
    const frame = el('div', 'player-frame', this.root);
    const badge = el('div', 'level-badge', frame, '<small>LV</small><span>1</span>');
    this.lvl = badge.querySelector('span')!;
    const bars = el('div', 'bars', frame);
    const hp = el('div', 'bar hp', bars, '<div class="lag"></div><div class="fill"></div><div class="label"></div>');
    this.hpFill = hp.querySelector('.fill')!;
    this.hpLag = hp.querySelector('.lag')!;
    this.hpLabel = hp.querySelector('.label')!;
    const en = el('div', 'bar energy', bars, '<div class="fill"></div><div class="label"></div>');
    this.enFill = en.querySelector('.fill')!;
    this.enLabel = en.querySelector('.label')!;
    this.essenceTag = el('div', 'essence-tag', bars);

    // Währungen + Knöpfe
    const cur = el('div', 'currency', this.root);
    const g = el('div', 'chip', cur, '<i class="coin"></i><span>0</span>');
    this.gold = g.querySelector('span')!;
    const p = el('div', 'chip', cur, '<i class="pearl"></i><span>0</span>');
    this.pearls = p.querySelector('span')!;
    const bagBtn = el('button', 'icon-btn interactive', cur, UI_ICONS.bag);
    bagBtn.title = 'Charaktermenü (Tab)';
    onTap(bagBtn, () => game.ui.toggleMenu());
    const mapBtn = el('button', 'icon-btn interactive', cur, UI_ICONS.map);
    mapBtn.title = 'Karte (M)';
    onTap(mapBtn, () => game.ui.toggleMap());
    const gearBtn = el('button', 'icon-btn interactive', cur, UI_ICONS.gear);
    gearBtn.title = 'Einstellungen (O)';
    onTap(gearBtn, () => game.ui.toggleSettings());

    this.questEl = el('div', 'quest-tracker', this.root);

    // Inselbanner, Boss, Toasts
    this.bannerEl = el('div', 'island-banner', this.root);
    this.bossEl = el('div', 'boss-bar', this.root, '<div class="boss-name"></div><div class="bar"><div class="lag"></div><div class="fill"></div></div>');
    this.bossFill = this.bossEl.querySelector('.fill')!;
    this.bossName = this.bossEl.querySelector('.boss-name')!;
    this.toastsEl = el('div', 'toasts', this.root);

    // XP + Fähigkeiten
    const xp = el('div', 'xp-wrap', this.root, '<div class="bar xp"><div class="fill"></div></div><div class="xp-text"></div>');
    this.xpFill = xp.querySelector('.fill')!;
    this.xpText = xp.querySelector('.xp-text')!;
    const ab = el('div', 'ability-bar', this.root);
    for (let i = 0; i < 4; i++) {
      const a = el('div', 'ability interactive', ab, '<div class="icon"></div><div class="cd"></div><div class="cd-text"></div><div class="key"></div><div class="cost"></div>');
      onTap(a, () => game.abilities.tryCast(i));
      this.abilityEls.push({
        root: a,
        cd: a.querySelector('.cd')!,
        cdText: a.querySelector('.cd-text')!,
        icon: a.querySelector('.icon')!,
        cost: a.querySelector('.cost')!,
      });
    }
    const pot = el('div', 'ability small interactive', ab, `${UI_ICONS.potion}<div class="key"></div><div class="count"></div>`);
    onTap(pot, () => game.usePotion());
    this.potionEl = { root: pot, count: pot.querySelector('.count')!, key: pot.querySelector('.key')! };

    this.promptEl = el('div', 'prompt', this.root);
    onTap(this.promptEl, () => this.promptAction?.());
    this.mouseHint = el('div', 'mouse-hint', this.root, 'Klicke ins Spiel, um die Kamera mit der Maus zu steuern');
    this.boatHint = el('div', 'boat-hint', this.root);
    this.fpsEl = el('div', 'fps', this.root);
  }

  show(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
  }

  // ---------- Ereignisse ----------
  toast(text: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    const t = el('div', `toast ${kind}`, this.toastsEl, escapeHtml(text));
    setTimeout(() => t.remove(), 2700);
    while (this.toastsEl.children.length > 4) this.toastsEl.firstChild?.remove();
  }

  levelUp(level: number): void {
    const f = el('div', 'levelup-flash', this.root, `LEVEL ${level}!`);
    setTimeout(() => f.remove(), 2300);
  }

  islandBanner(islandId: string): void {
    const isl = getIsland(islandId);
    const sea = SEAS.find((s) => s.id === isl.sea)!;
    this.bannerEl.innerHTML = `<div class="sea">${escapeHtml(sea.name)}</div><div class="name">${escapeHtml(isl.name)}</div><div class="lvl">Empfohlen: Level ${isl.recommendedLevel}</div>`;
    this.bannerEl.classList.add('show');
    this.bannerTimer = 3.5;
  }

  setBoss(e: Enemy | null): void {
    this.boss = e;
    this.bossEl.classList.toggle('show', !!e);
    if (e) this.bossName.innerHTML = `${escapeHtml(e.name)}<small>Lv ${e.def.level}</small>`;
  }

  setPrompt(text: string | null, key: string, action: (() => void) | null): void {
    this.promptAction = action;
    if (!text) {
      this.promptEl.classList.remove('show');
      return;
    }
    const html = `<kbd>${escapeHtml(this.game.isTouch ? 'Tippen' : keyLabel(key))}</kbd>${escapeHtml(text)}`;
    setHtml(this.promptEl, html);
    this.promptEl.classList.add('show');
  }

  floatText(pos: THREE.Vector3, text: string, kind: 'normal' | 'crit' | 'player' | 'heal' | 'info' = 'normal'): void {
    if (this.floats.length > 40) {
      const old = this.floats.shift()!;
      old.e.remove();
    }
    const e = el('div', `dmg ${kind === 'normal' ? '' : kind}`, this.worldLayer, escapeHtml(text));
    this.floats.push({ e, pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8)), age: 0, life: kind === 'info' ? 1.6 : 0.9, vy: kind === 'info' ? 1.2 : 2.2 });
  }

  // ---------- pro Frame ----------
  update(dt: number, camera: THREE.PerspectiveCamera): void {
    const g = this.game;
    const s = g.stats;

    this.hpFill.style.transform = `scaleX(${s.hp / s.maxHp})`;
    this.hpLag.style.transform = `scaleX(${s.hp / s.maxHp})`;
    setText(this.hpLabel, `${Math.ceil(s.hp)} / ${s.maxHp}`);
    this.enFill.style.transform = `scaleX(${s.energy / s.maxEnergy})`;
    setText(this.enLabel, `${Math.floor(s.energy)}`);
    setText(this.lvl, String(s.level));
    setText(this.gold, s.gold.toLocaleString('de-DE'));
    setText(this.pearls, String(s.pearls));
    this.xpFill.style.transform = `scaleX(${Math.min(1, s.xp / s.xpToNext)})`;
    setText(this.xpText, `Level ${s.level}  ·  ${s.xp} / ${s.xpToNext} XP${s.statPoints ? `  ·  ${s.statPoints} Statuspunkte frei (Tab)` : ''}`);

    // Essenz + Fähigkeitenleiste
    const ess = g.abilities.essence;
    const keySig = SLOT_ACTIONS.map((a) => g.settings.data.bindings[a]).join() + g.settings.data.bindings.potion;
    if ((ess?.id ?? null) !== this.lastEssence || keySig !== this.lastKeyLabels) {
      this.lastEssence = ess?.id ?? null;
      this.lastKeyLabels = keySig;
      if (ess) {
        this.essenceTag.innerHTML = `<i class="essence-dot" style="background:${css(ess.colors.mid)}"></i><b>${escapeHtml(ess.name)}</b>`;
      } else {
        this.essenceTag.innerHTML = '<span>Keine Essenz – besuche Saya</span>';
      }
      this.abilityEls.forEach((a, i) => {
        a.icon.innerHTML = ess ? abilityIcon(ess.abilities[i].effect, ess.colors.mid, ess.colors.core) : '';
        setText(a.root.querySelector('.key')!, keyLabel(g.settings.data.bindings[SLOT_ACTIONS[i]]));
        a.cost.textContent = ess ? String(ess.abilities[i].energy) : '';
        a.root.title = ess ? `${ess.abilities[i].name}: ${ess.abilities[i].description}` : '';
      });
      setText(this.potionEl.key, keyLabel(g.settings.data.bindings.potion));
    }
    if (ess) {
      const m = s.getMastery(ess.id).level;
      const tag = this.essenceTag.querySelector('b');
      if (tag) setText(tag, `${ess.name} · Mastery ${m}`);
    }
    this.abilityEls.forEach((a, i) => {
      const ab = ess?.abilities[i];
      const unlocked = !!ess && s.isAbilityUnlocked(ess.id, i);
      a.root.classList.toggle('locked', !unlocked);
      a.root.dataset.lock = ab ? `M${ab.unlockMastery}` : '';
      const frac = g.abilities.cooldownFraction(i);
      a.cd.style.setProperty('--p', `${frac * 100}%`);
      setText(a.cdText, frac > 0 ? Math.ceil(g.abilities.cooldowns[i]).toString() : '');
      a.root.classList.toggle('no-energy', !!ab && unlocked && s.energy < ab.energy);
      a.root.classList.toggle('ready', !!ab && unlocked && frac === 0 && s.energy >= ab.energy);
    });
    const pots = g.inv.count('potion_small') + g.inv.count('potion_large');
    setText(this.potionEl.count, String(pots));
    this.potionEl.root.classList.toggle('locked', pots === 0);

    this.updateQuests();

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.remove('show');
    }
    if (this.boss) this.bossFill.style.transform = `scaleX(${Math.max(0, this.boss.hp / this.boss.maxHp)})`;

    this.mouseHint.classList.toggle('show', !g.isTouch && !g.input.pointerLocked && g.ui.isPlayingView);
    const onBoat = g.player.onBoat;
    this.boatHint.classList.toggle('show', onBoat);
    if (onBoat) {
      const b = g.settings.data.bindings;
      setText(this.boatHint, g.isTouch
        ? `Steuern mit dem Stick · ${Math.round(Math.abs(g.boat.speed) * 3.6)} km/h`
        : `${keyLabel(b.forward)}/${keyLabel(b.back)} Segeln · ${keyLabel(b.left)}/${keyLabel(b.right)} Lenken · ${keyLabel(b.interact)} Aussteigen · ${Math.round(Math.abs(g.boat.speed) * 3.6)} km/h`);
    }

    // FPS
    this.fpsEl.classList.toggle('show', g.settings.data.showFps);
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      setText(this.fpsEl, `${Math.round(this.fpsFrames / this.fpsAcc)} FPS`);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    this.updateWorldLayer(dt, camera);
  }

  private updateQuests(): void {
    const q = this.game.quests;
    const id = q.trackedId;
    if (!id) {
      const npcHint = this.game.stats.essence ? '' : '<h4>Tipp</h4><div class="obj">Sprich mit Mira im Dorf (Markierung !)</div>';
      setHtml(this.questEl, npcHint);
      return;
    }
    const def = getQuest(id);
    const status = q.status(id);
    let html = `<h4>${escapeHtml(def.title)}</h4>`;
    def.objectives.forEach((o, i) => {
      const prog = q.objectiveProgress(id, i);
      html += `<div class="obj ${prog >= o.count ? 'done' : ''}"><span>${escapeHtml(o.label)}</span><span>${prog}/${o.count}</span></div>`;
    });
    if (status === 'ready') html += '<div class="hint">Kehre zu Mira zurück, um die Belohnung abzuholen.</div>';
    setHtml(this.questEl, html);
  }

  private project(pos: THREE.Vector3, camera: THREE.PerspectiveCamera): { x: number; y: number; visible: boolean } {
    this.tmp.copy(pos).project(camera);
    const visible = this.tmp.z < 1 && this.tmp.z > -1 && Math.abs(this.tmp.x) < 1.2 && Math.abs(this.tmp.y) < 1.2;
    return { x: (this.tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-this.tmp.y * 0.5 + 0.5) * window.innerHeight, visible };
  }

  private updateWorldLayer(dt: number, camera: THREE.PerspectiveCamera): void {
    // Schadenszahlen
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.age += dt;
      f.pos.y += f.vy * dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.e.remove();
        this.floats.splice(i, 1);
        continue;
      }
      const p = this.project(f.pos, camera);
      f.e.style.display = p.visible ? 'block' : 'none';
      const scale = t < 0.15 ? 0.6 + t * 4 : 1.2 - t * 0.3;
      f.e.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${scale})`;
      f.e.style.left = '0';
      f.e.style.top = '0';
      f.e.style.opacity = String(t > 0.7 ? (1 - t) / 0.3 : 1);
    }

    // Gegner-Lebensbalken (nur verletzte / nahe Gegner)
    const g = this.game;
    const pp = g.player.position;
    let bi = 0;
    for (const e of g.enemies.enemies) {
      if (!e.isAlive() || e === this.boss) continue;
      const d = Math.hypot(e.position.x - pp.x, e.position.z - pp.z);
      if (d > 28) continue;
      const head = this.tmp.set(e.position.x, e.position.y + e.height + 0.4, e.position.z);
      const p = this.project(head, camera);
      if (!p.visible) continue;
      const bar = this.ebarPool[bi] ?? this.makeEbar(bi);
      bi++;
      bar.style.display = 'block';
      bar.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      setText(bar.firstChild as HTMLElement, `${e.name} · Lv ${e.def.level}`);
      ((bar.lastChild as HTMLElement).firstChild as HTMLElement).style.width = `${(e.hp / e.maxHp) * 100}%`;
    }
    for (let i = bi; i < this.ebarPool.length; i++) this.ebarPool[i].style.display = 'none';

    // NPC-Namen und Quest-Marker
    let mi = 0;
    for (const npc of g.npcs) {
      const d = npc.distanceTo(pp);
      if (d > 40) continue;
      const head = this.tmp.set(npc.position.x, npc.position.y + 2.6 * npc.def.look.scale, npc.position.z);
      const p = this.project(head, camera);
      if (!p.visible) continue;
      const qs = g.quests.questsFor(npc.def.id);
      const marker = qs.ready.length ? '?' : qs.available.length ? '!' : '';
      const m = this.markerPool[mi] ?? this.makeMarker(mi);
      mi++;
      m.style.display = 'block';
      m.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      const nameHtml = `${marker ? `<div class="npc-marker ${qs.ready.length ? 'ready' : ''}" style="position:relative;transform:none">${marker}</div>` : ''}<div class="npc-name" style="position:relative;transform:none">${escapeHtml(npc.def.name)}<small>${escapeHtml(npc.def.title)}</small></div>`;
      setHtml(m, nameHtml);
    }
    for (let i = mi; i < this.markerPool.length; i++) this.markerPool[i].style.display = 'none';
  }

  private makeEbar(i: number): HTMLDivElement {
    const b = el('div', 'ebar', this.worldLayer, '<div class="n"></div><div class="b"><i></i></div>');
    b.style.left = '0';
    b.style.top = '0';
    this.ebarPool[i] = b;
    return b;
  }

  private makeMarker(i: number): HTMLDivElement {
    const m = el('div', '', this.worldLayer);
    m.style.position = 'absolute';
    m.style.left = '0';
    m.style.top = '0';
    m.style.textAlign = 'center';
    this.markerPool[i] = m;
    return m;
  }
}
