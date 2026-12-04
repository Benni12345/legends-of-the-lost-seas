/**
 * Kampfsystem: Treffererkennung (Kugel, Kegel, Linie), Projektile, Schadensrollen.
 * Spieler und Gegner nutzen dieselben Funktionen -> konsistentes Verhalten.
 */
import * as THREE from 'three';
import { COMBAT } from '../config/balance';
import type { ElementId } from '../data/essences';
import type { VFX } from '../render/VFX';
import type { World } from '../world/World';

export type Team = 'player' | 'enemy';

export interface DamageInfo {
  amount: number;
  crit: boolean;
  team: Team;
  /** Rückstoß in Metern */
  knockback?: number;
  /** Ursprung (für Rückstoß-Richtung) */
  from?: THREE.Vector3;
  slow?: { amount: number; duration: number };
  /** Essenz, die den Schaden verursacht hat (für Mastery) */
  essence?: ElementId;
  color?: number;
}

export interface Damageable {
  readonly position: THREE.Vector3;
  readonly radius: number;
  readonly height: number;
  readonly team: Team;
  isAlive(): boolean;
  /** Gibt den tatsächlich erlittenen Schaden zurück */
  takeDamage(info: DamageInfo): number;
}

export interface ProjectileOptions {
  from: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  range: number;
  radius: number;
  info: DamageInfo;
  color: number;
  trail: number;
  style: 'orb' | 'shard' | 'bolt';
  pierce?: boolean;
  explodeRadius?: number;
  onExplode?: (at: THREE.Vector3) => void;
}

interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  traveled: number;
  range: number;
  radius: number;
  info: DamageInfo;
  mesh: THREE.Mesh;
  trail: number;
  pierce: boolean;
  hit: Set<Damageable>;
  explodeRadius?: number;
  onExplode?: (at: THREE.Vector3) => void;
  color: number;
}

export function rollDamage(base: number, critChance = COMBAT.critChance): { amount: number; crit: boolean } {
  const crit = Math.random() < critChance;
  const variance = 0.9 + Math.random() * 0.2;
  return { amount: Math.max(1, Math.round(base * variance * (crit ? COMBAT.critMultiplier : 1))), crit };
}

export class CombatSystem {
  private projectiles: Projectile[] = [];
  private targets: () => Damageable[] = () => [];
  /** wird nach jedem Treffer aufgerufen (Schadenszahlen, Mastery, Sound, Hitstop) */
  onHit: (target: Damageable, dealt: number, info: DamageInfo) => void = () => {};
  private tmp = new THREE.Vector3();

  constructor(private vfx: VFX, private world: World) {}

  setTargets(fn: () => Damageable[]): void {
    this.targets = fn;
  }

  private opponents(team: Team): Damageable[] {
    return this.targets().filter((t) => t.team !== team && t.isAlive());
  }

  private apply(target: Damageable, info: DamageInfo): number {
    const dealt = target.takeDamage(info);
    if (dealt > 0) this.onHit(target, dealt, info);
    return dealt;
  }

  /** Alle Gegner in einer Kugel */
  hitSphere(center: THREE.Vector3, radius: number, info: DamageInfo, exclude?: Set<Damageable>): Damageable[] {
    const hits: Damageable[] = [];
    for (const t of this.opponents(info.team)) {
      if (exclude?.has(t)) continue;
      const dy = Math.abs(t.position.y + t.height * 0.5 - center.y);
      const dxz = Math.hypot(t.position.x - center.x, t.position.z - center.z);
      if (dxz <= radius + t.radius && dy <= radius + t.height) {
        hits.push(t);
        this.apply(t, { ...info, from: info.from ?? center });
      }
    }
    return hits;
  }

  /** Kegel vor `origin` in Richtung `dir` (horizontal) */
  hitCone(origin: THREE.Vector3, dir: THREE.Vector3, range: number, angleDeg: number, info: DamageInfo): Damageable[] {
    const hits: Damageable[] = [];
    const cosHalf = Math.cos(((angleDeg / 2) * Math.PI) / 180);
    for (const t of this.opponents(info.team)) {
      this.tmp.set(t.position.x - origin.x, 0, t.position.z - origin.z);
      const d = this.tmp.length();
      if (d > range + t.radius) continue;
      if (Math.abs(t.position.y - origin.y) > 3 + t.height) continue;
      if (d > t.radius) {
        this.tmp.divideScalar(d);
        if (this.tmp.dot(dir) < cosHalf) continue;
      }
      hits.push(t);
      this.apply(t, { ...info, from: info.from ?? origin });
    }
    return hits;
  }

  /** Durchdringende Linie */
  hitLine(origin: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, info: DamageInfo): Damageable[] {
    const hits: Damageable[] = [];
    for (const t of this.opponents(info.team)) {
      const dx = t.position.x - origin.x;
      const dz = t.position.z - origin.z;
      const along = dx * dir.x + dz * dir.z;
      if (along < -t.radius || along > length + t.radius) continue;
      const across = Math.abs(dx * dir.z - dz * dir.x);
      if (across > width / 2 + t.radius) continue;
      if (Math.abs(t.position.y - origin.y) > 3 + t.height) continue;
      hits.push(t);
      this.apply(t, { ...info, from: info.from ?? origin });
    }
    return hits;
  }

  /** Alle lebenden Gegner im Umkreis */
  inRange(from: THREE.Vector3, team: Team, range: number): Damageable[] {
    return this.opponents(team).filter((t) => Math.hypot(t.position.x - from.x, t.position.z - from.z) <= range);
  }

  /** Nächster lebender Gegner (für Zielhilfe und Kettenblitz) */
  nearest(from: THREE.Vector3, team: Team, maxDist: number, exclude?: Set<Damageable>, dir?: THREE.Vector3, minDot = -1): Damageable | null {
    let best: Damageable | null = null;
    let bestD = maxDist;
    for (const t of this.opponents(team)) {
      if (exclude?.has(t)) continue;
      const dx = t.position.x - from.x;
      const dz = t.position.z - from.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD) continue;
      if (dir && d > 0.5 && (dx * dir.x + dz * dir.z) / d < minDot) continue;
      best = t;
      bestD = d;
    }
    return best;
  }

  spawnProjectile(o: ProjectileOptions): void {
    let mesh: THREE.Mesh;
    if (o.style === 'shard') mesh = this.vfx.createShard(o.color, 0.9);
    else mesh = this.vfx.createOrb(o.color, o.style === 'bolt' ? o.radius * 0.6 : o.radius);
    const dir = o.dir.clone().normalize();
    mesh.position.copy(o.from);
    mesh.lookAt(o.from.clone().add(dir));
    this.projectiles.push({
      pos: o.from.clone(),
      vel: dir.multiplyScalar(o.speed),
      traveled: 0,
      range: o.range,
      radius: o.radius,
      info: o.info,
      mesh,
      trail: o.trail,
      pierce: !!o.pierce,
      hit: new Set(),
      explodeRadius: o.explodeRadius,
      onExplode: o.onExplode,
      color: o.color,
    });
  }

  private explode(p: Projectile): void {
    if (p.explodeRadius) {
      this.hitSphere(p.pos, p.explodeRadius, p.info, p.hit);
    }
    p.onExplode?.(p.pos);
  }

  update(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const step = p.vel.length() * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.traveled += step;
      p.mesh.position.copy(p.pos);
      this.vfx.trail(p.pos, p.trail, p.radius * 1.4);

      let done = p.traveled >= p.range;
      // Gelände
      if (!done && this.world.heightAt(p.pos.x, p.pos.z) > p.pos.y) done = true;
      // Ziele
      if (!done) {
        for (const t of this.opponents(p.info.team)) {
          if (p.hit.has(t)) continue;
          const dxz = Math.hypot(t.position.x - p.pos.x, t.position.z - p.pos.z);
          const yIn = p.pos.y >= t.position.y - p.radius && p.pos.y <= t.position.y + t.height + p.radius;
          if (dxz <= t.radius + p.radius && yIn) {
            p.hit.add(t);
            this.apply(t, { ...p.info, from: p.pos.clone() });
            if (!p.pierce) {
              done = true;
              break;
            }
          }
        }
      }
      if (done) {
        this.explode(p);
        this.vfx.burst(p.pos, { count: 10, colors: [p.color, p.trail], speed: 5, size: 0.45, life: 0.4 });
        this.vfx.removeObject(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const p of this.projectiles) this.vfx.removeObject(p.mesh);
    this.projectiles = [];
  }
}
