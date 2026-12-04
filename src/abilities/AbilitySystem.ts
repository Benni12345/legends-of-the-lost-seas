/**
 * Führt Essenz-Fähigkeiten aus (Q/E/R/F): Cooldowns, Energie, Freischaltung, Effekte.
 * Die Fähigkeiten selbst sind Daten (data/essences.ts); hier steckt nur die Logik je Effekttyp.
 */
import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { InputManager } from '../core/InputManager';
import type { Action } from '../core/Settings';
import { ESSENCES, type AbilityDef, type EssenceDef } from '../data/essences';
import { rollDamage, type CombatSystem, type DamageInfo, type Damageable } from '../combat/CombatSystem';
import type { AudioManager, Sfx } from '../audio/AudioManager';
import type { CameraRig } from '../render/CameraRig';
import type { VFX } from '../render/VFX';
import type { World } from '../world/World';
import type { Player } from '../player/Player';
import type { RigAction } from '../models/HumanoidRig';

interface Timed {
  at: number;
  fn: () => void;
}

const SLOT_ACTIONS: Action[] = ['ability1', 'ability2', 'ability3', 'ability4'];

export class AbilitySystem {
  readonly cooldowns = [0, 0, 0, 0];
  private timers: Timed[] = [];
  private clock = 0;
  private lastWarn = 0;

  constructor(
    private player: Player,
    private combat: CombatSystem,
    private vfx: VFX,
    private audio: AudioManager,
    private cam: CameraRig,
    private world: World,
    private bus: EventBus,
  ) {}

  get essence(): EssenceDef | null {
    const id = this.player.stats.essence;
    return id ? ESSENCES[id] : null;
  }

  cooldownFraction(slot: number): number {
    const ess = this.essence;
    if (!ess) return 0;
    return Math.max(0, this.cooldowns[slot]) / ess.abilities[slot].cooldown;
  }

  resetCooldowns(): void {
    this.cooldowns.fill(0);
  }

  update(dt: number, input: InputManager): void {
    this.clock += dt;
    for (let i = 0; i < 4; i++) this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (this.clock >= this.timers[i].at) {
        const t = this.timers.splice(i, 1)[0];
        t.fn();
      }
    }
    for (let i = 0; i < 4; i++) if (input.wasPressed(SLOT_ACTIONS[i])) this.tryCast(i);
  }

  private warn(text: string): void {
    if (this.clock - this.lastWarn < 0.8) return;
    this.lastWarn = this.clock;
    this.bus.emit('toast', { text, kind: 'warn' });
    this.audio.play('error', 0.6);
  }

  tryCast(slot: number): boolean {
    const p = this.player;
    const ess = this.essence;
    if (!ess) {
      this.warn('Du besitzt noch keine Essenz. Besuche Saya am Schrein.');
      return false;
    }
    if (!p.canAct || p.isBusy || p.swimming) return false;
    const ab = ess.abilities[slot];
    if (!p.stats.isAbilityUnlocked(ess.id, slot)) {
      this.warn(`${ab.name} wird mit Mastery ${ab.unlockMastery} freigeschaltet.`);
      return false;
    }
    if (this.cooldowns[slot] > 0) return false;
    if (p.stats.energy < ab.energy) {
      this.warn('Nicht genug Energie.');
      return false;
    }
    p.stats.energy -= ab.energy;
    this.cooldowns[slot] = ab.cooldown;
    this.execute(ess, ab);
    return true;
  }

  private damageInfo(ess: EssenceDef, ab: AbilityDef, mult = 1): DamageInfo {
    const s = this.player.stats;
    const base = (ab.damage * s.powerMultiplier + s.level * 1.5) * mult;
    return { ...rollDamage(base), team: 'player', essence: ess.id, slow: ab.slow, color: ess.colors.mid, knockback: 0.4 };
  }

  private later(delay: number, fn: () => void): void {
    this.timers.push({ at: this.clock + delay, fn });
  }

  /** Zielrichtung: Kamera-Blick mit Zielhilfe auf Gegner in Blickrichtung */
  private aim(range: number): { dir: THREE.Vector3; target: Damageable | null } {
    const p = this.player;
    const camF = this.cam.forward();
    const target = this.combat.nearest(p.position, 'player', range, undefined, camF, 0.75);
    const dir = target
      ? new THREE.Vector3(target.position.x - p.position.x, 0, target.position.z - p.position.z).normalize()
      : camF.clone();
    p.faceDirection(dir);
    return { dir, target };
  }

  private sfxFor(ess: EssenceDef): Sfx {
    return ess.id === 'ember' ? 'fire' : ess.id === 'frost' ? 'frost' : 'storm';
  }

  private execute(ess: EssenceDef, ab: AbilityDef): void {
    const p = this.player;
    const c = ess.colors;
    const castTime = ab.anim === 'cast_up' ? 0.55 : 0.42;
    if (ab.effect !== 'dash') p.startAction(ab.anim as RigAction, castTime, true);
    this.audio.play(this.sfxFor(ess));
    const chest = () => p.position.clone().add(new THREE.Vector3(0, 1.3, 0));

    switch (ab.effect) {
      case 'projectile': {
        const { dir, target } = this.aim(ab.range);
        const count = ab.projectileCount ?? 1;
        const spread = ((ab.spreadDeg ?? 0) * Math.PI) / 180;
        this.later(0.12, () => {
          const from = chest().addScaledVector(dir, 0.8);
          for (let i = 0; i < count; i++) {
            const off = (i - (count - 1) / 2) * spread;
            const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
            if (target && count === 1) {
              d.set(target.position.x - from.x, target.position.y + target.height * 0.5 - from.y, target.position.z - from.z).normalize();
            }
            this.combat.spawnProjectile({
              from, dir: d, speed: ab.projectileSpeed ?? 30, range: ab.range, radius: ab.radius,
              info: this.damageInfo(ess, ab), color: c.core, trail: c.mid,
              style: ess.id === 'frost' ? 'shard' : ess.id === 'storm' ? 'bolt' : 'orb',
              explodeRadius: ab.explodeRadius,
              onExplode: ab.explodeRadius
                ? (at) => {
                    this.vfx.burst(at, { count: 22, colors: [c.core, c.mid, c.dark], speed: 8, up: 3, size: 0.7, life: 0.6 });
                    this.vfx.sphere(at, c.mid, ab.explodeRadius!, 0.3);
                    this.audio.play('explosion', 0.5);
                  }
                : undefined,
            });
          }
        });
        break;
      }
      case 'cone': {
        const { dir } = this.aim(ab.range);
        this.later(0.12, () => {
          const origin = chest();
          this.combat.hitCone(origin, dir, ab.range, ab.coneAngleDeg ?? 60, this.damageInfo(ess, ab));
          for (let i = 0; i < 40 * this.vfx.density; i++) {
            const spread = ((Math.random() - 0.5) * (ab.coneAngleDeg ?? 60) * Math.PI) / 180;
            const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
            const at = origin.clone().addScaledVector(d, 0.8);
            this.vfx.burst(at, { count: 1, colors: [i % 3 ? c.mid : c.core], speed: 0, up: 0, size: 0.9, life: 0.5, gravity: -2 });
            const far = origin.clone().addScaledVector(d, ab.range * (0.3 + Math.random() * 0.7));
            this.vfx.trail(far, i % 2 ? c.mid : c.dark, 0.9, 0.45);
          }
          this.cam.shake(0.15, 0.2);
        });
        break;
      }
      case 'aoe_self': {
        this.later(ab.anim === 'slam' ? 0.18 : 0.1, () => {
          const center = chest();
          this.combat.hitSphere(center, ab.radius, { ...this.damageInfo(ess, ab), knockback: 1.2, from: p.position.clone() });
          this.vfx.ring(p.position, c.mid, 0.5, ab.radius + 0.5, 0.5);
          this.vfx.ring(p.position, c.core, 0.3, ab.radius * 0.7, 0.35, 0.5);
          if (ess.id === 'frost') this.vfx.shards(p.position, c.mid, 14, ab.radius);
          else this.vfx.burst(center, { count: 40, colors: [c.core, c.mid, c.dark], speed: 12, up: 2, size: 0.7, life: 0.6, spread: 1.4 });
          this.cam.shake(0.35, 0.3);
          this.audio.play('explosion', 0.6);
        });
        break;
      }
      case 'aoe_target':
      case 'zone': {
        const { dir, target } = this.aim(ab.range);
        const at = target ? target.position.clone() : p.position.clone().addScaledVector(dir, ab.range * 0.7);
        at.y = Math.max(this.world.heightAt(at.x, at.z), 0);
        if (ab.effect === 'aoe_target') {
          const delay = ab.delay ?? 0.8;
          this.vfx.telegraph(at, ab.radius, delay, c.mid);
          // Meteor fällt vom Himmel
          const orb = this.vfx.createOrb(c.core, 1.3);
          const start = at.clone().add(new THREE.Vector3(-6, 22, -6));
          orb.position.copy(start);
          const t0 = this.clock;
          const fall = () => {
            const k = Math.min(1, (this.clock - t0) / delay);
            orb.position.lerpVectors(start, at, k * k);
            this.vfx.trail(orb.position, c.mid, 1.4, 0.4);
            if (k < 1) this.later(0, fall);
            else {
              this.vfx.removeObject(orb);
              this.combat.hitSphere(at.clone().setY(at.y + 1), ab.radius, { ...this.damageInfo(ess, ab), knockback: 1.5, from: at.clone() });
              this.vfx.sphere(at, c.mid, ab.radius, 0.45);
              this.vfx.ring(at, c.core, 1, ab.radius + 2, 0.6);
              this.vfx.burst(at.clone().setY(at.y + 0.5), { count: 60, colors: [c.core, c.mid, c.dark, 0x3a2a2a], speed: 14, up: 6, size: 0.9, life: 0.9 });
              this.cam.shake(0.7, 0.45);
              this.audio.play('explosion');
            }
          };
          this.later(0, fall);
        } else {
          const ticks = ab.ticks ?? 6;
          const interval = ab.tickInterval ?? 0.5;
          this.vfx.ring(at, c.mid, ab.radius, ab.radius, ticks * interval, 0.1);
          for (let i = 0; i < ticks; i++) {
            this.later(0.2 + i * interval, () => {
              this.combat.hitSphere(at.clone().setY(at.y + 1), ab.radius, this.damageInfo(ess, ab));
              for (let k = 0; k < 12 * this.vfx.density; k++) {
                const a = Math.random() * Math.PI * 2;
                const r = Math.random() * ab.radius;
                this.vfx.trail(new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.5 + Math.random() * 4, at.z + Math.sin(a) * r), k % 2 ? c.core : c.mid, 0.6, 0.7);
              }
              if (i % 2 === 0) this.vfx.shards(at, c.mid, 5, ab.radius * 0.8, 0.5);
            });
          }
        }
        break;
      }
      case 'line': {
        const { dir } = this.aim(ab.range);
        this.later(0.15, () => {
          const origin = chest();
          this.combat.hitLine(origin, dir, ab.range, ab.width ?? 1.5, { ...this.damageInfo(ess, ab), knockback: 0.8 });
          const steps = 6;
          for (let i = 1; i <= steps; i++) {
            const at = p.position.clone().addScaledVector(dir, (ab.range * i) / steps);
            at.y = Math.max(this.world.heightAt(at.x, at.z), 0);
            this.later(i * 0.03, () => this.vfx.shards(at, c.mid, 4, 1.2, 0.8));
          }
          this.cam.shake(0.2, 0.2);
        });
        break;
      }
      case 'dash': {
        const { dir } = this.aim(ab.range);
        const start = p.position.clone();
        start.y += 1;
        p.dash(dir, ab.range, 0.2);
        this.combat.hitLine(start, dir, ab.range, ab.radius * 2, { ...this.damageInfo(ess, ab), knockback: 0.8 });
        const end = start.clone().addScaledVector(dir, ab.range);
        this.vfx.bolt(start, end, c.mid, 0.35, 0.35);
        this.vfx.burst(end, { count: 16, colors: [c.core, c.mid], speed: 8, size: 0.5 });
        break;
      }
      case 'chain': {
        const { target } = this.aim(ab.range);
        if (!target) {
          const end = chest().addScaledVector(this.cam.forward(), ab.range * 0.6);
          this.vfx.bolt(chest(), end, c.mid);
          break;
        }
        const hit = new Set<Damageable>();
        let from = chest();
        let current: Damageable | null = target;
        let mult = 1;
        for (let i = 0; i < (ab.chainCount ?? 3) && current; i++) {
          const tgt: Damageable = current;
          const to = tgt.position.clone().add(new THREE.Vector3(0, tgt.height * 0.5, 0));
          const fromCopy = from.clone();
          const m = mult;
          this.later(i * 0.09, () => {
            this.vfx.bolt(fromCopy, to, c.mid, 0.3, 0.22);
            this.vfx.burst(to, { count: 10, colors: [c.core, c.mid], speed: 6, size: 0.4 });
            if (tgt.isAlive()) this.combat.hitSphere(to, 0.5, this.damageInfo(ess, ab, m));
          });
          hit.add(tgt);
          from = to;
          mult *= ab.chainFalloff ?? 0.8;
          current = this.combat.nearest(tgt.position, 'player', ab.radius, hit);
        }
        break;
      }
      case 'multi_strike': {
        const strikes = ab.strikes ?? 5;
        for (let i = 0; i < strikes; i++) {
          this.later(0.2 + i * (ab.delay ?? 0.25), () => {
            const enemies = this.combat.inRange(p.position, 'player', ab.range + 4);
            let at: THREE.Vector3;
            const near = enemies.length ? enemies[Math.floor(Math.random() * enemies.length)] : null;
            if (near && Math.random() < 0.75) {
              at = near.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2));
            } else {
              const a = Math.random() * Math.PI * 2;
              const r = 2 + Math.random() * ab.range;
              at = p.position.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
            }
            at.y = Math.max(this.world.heightAt(at.x, at.z), 0);
            this.vfx.bolt(at.clone().setY(at.y + 20), at, c.mid, 0.3, 0.4);
            this.vfx.ring(at, c.core, 0.3, ab.radius + 0.5, 0.35);
            this.vfx.burst(at.clone().setY(at.y + 0.3), { count: 14, colors: [c.core, c.mid, 0xffffff], speed: 7, up: 3, size: 0.5 });
            this.combat.hitSphere(at.clone().setY(at.y + 1), ab.radius, { ...this.damageInfo(ess, ab), knockback: 0.6, from: at.clone() });
            this.cam.shake(0.2, 0.15);
            this.audio.play('storm', 0.7);
          });
        }
        break;
      }
    }
  }
}
