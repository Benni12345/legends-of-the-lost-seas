/**
 * Verwaltet alle Gegner der Welt (Spawns aus den Inseldaten), den Boss und Beute.
 */
import * as THREE from 'three';
import { ENEMIES } from '../data/enemies';
import { ISLANDS } from '../data/islands';
import { ITEMS } from '../data/items';
import { PALETTE } from '../config/art';
import { mulberry32 } from '../core/Random';
import type { Damageable } from '../combat/CombatSystem';
import type { Inventory } from '../inventory/Inventory';
import { Boss, type BossHooks } from './Boss';
import { Enemy, type EnemyContext } from './Enemy';

interface Pickup {
  itemId: string;
  qty: number;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
}

export class EnemyManager {
  readonly enemies: Enemy[] = [];
  boss: Boss | null = null;
  private pickups: Pickup[] = [];
  private pickupGeo = new THREE.OctahedronGeometry(0.28, 0);

  constructor(private ctx: EnemyContext, bossHooks: BossHooks) {
    const rand = mulberry32(99);
    for (const isl of ISLANDS) {
      for (const sp of isl.spawns) {
        const def = ENEMIES[sp.enemyId];
        for (let i = 0; i < sp.count; i++) {
          const a = (i / sp.count) * Math.PI * 2 + rand();
          const r = sp.radius * (0.3 + rand() * 0.7);
          this.enemies.push(new Enemy(def, new THREE.Vector3(sp.x + Math.cos(a) * r, 0, sp.z + Math.sin(a) * r), ctx));
        }
      }
    }
    const cliff = ISLANDS.find((i) => i.id === 'crystal_cliff');
    if (cliff) {
      const f = cliff.flatten[0];
      this.boss = new Boss(ENEMIES.crystal_colossus, new THREE.Vector3(f.x, 0, f.z), ctx, { x: f.x, z: f.z, r: f.r }, bossHooks);
      this.enemies.push(this.boss);
    }
  }

  setTarget(t: Damageable): void {
    for (const e of this.enemies) e.setTarget(t);
  }

  alive(): Enemy[] {
    return this.enemies.filter((e) => e.isAlive());
  }

  dropLoot(e: Enemy): void {
    for (const d of e.def.drops) {
      if (Math.random() > d.chance) continue;
      const qty = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      const item = ITEMS[d.itemId];
      const color = item ? PALETTE.rarity[item.rarity] : 0xffffff;
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(this.pickupGeo, mat);
      const pos = e.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2));
      pos.y = Math.max(this.ctx.world.heightAt(pos.x, pos.z), 0) + 0.6;
      mesh.position.copy(pos);
      this.ctx.scene.add(mesh);
      this.pickups.push({ itemId: d.itemId, qty, mesh, pos, age: 0 });
    }
  }

  /** Aktualisiert Gegner (nur in der Nähe des Spielers -> Performance) und Beute. */
  update(dt: number, playerPos: THREE.Vector3, inv: Inventory, onPickup: (itemId: string, qty: number) => void): void {
    for (const e of this.enemies) {
      const far = Math.hypot(e.position.x - playerPos.x, e.position.z - playerPos.z) > 90;
      e.model.root.visible = !far && (e.isAlive() || e.model.root.visible);
      if (far && e.state !== 'DEAD') continue;
      e.update(dt);
    }
    // Gegner nicht ineinander laufen lassen
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.isAlive()) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.isAlive()) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const push = (min - d) * 0.5;
          a.position.x -= (dx / d) * push;
          a.position.z -= (dz / d) * push;
          b.position.x += (dx / d) * push;
          b.position.z += (dz / d) * push;
        }
      }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      p.mesh.rotation.y += dt * 3;
      p.mesh.position.y = p.pos.y + Math.sin(p.age * 4) * 0.15;
      const d = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
      if (d < 2.2 && Math.abs(p.pos.y - playerPos.y) < 3) {
        const added = inv.add(p.itemId, p.qty);
        if (added > 0) {
          onPickup(p.itemId, added);
          p.qty -= added;
        }
        if (p.qty <= 0) {
          this.removePickup(i);
          continue;
        }
      }
      if (p.age > 120) this.removePickup(i);
    }
  }

  private removePickup(i: number): void {
    const p = this.pickups[i];
    this.ctx.scene.remove(p.mesh);
    (p.mesh.material as THREE.Material).dispose();
    this.pickups.splice(i, 1);
  }
}
