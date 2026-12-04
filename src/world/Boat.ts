/**
 * Einfaches Boot: Beschleunigen, Bremsen, Drehen, Kollision mit Land, Wellenbewegung.
 * Werte als Daten, damit später verschiedene Schiffe ergänzt werden können.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import type { InputManager } from '../core/InputManager';
import { clamp, damp } from '../core/Random';
import { ShipModel } from '../models/ShipModel';
import type { VFX } from '../render/VFX';
import { Water } from '../render/Water';
import type { World } from './World';

export interface ShipStats {
  name: string;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
}

export const STARTER_SHIP: ShipStats = {
  name: 'Möwenschwinge',
  maxSpeed: 17,
  reverseSpeed: 5,
  accel: 5.5,
  brake: 9,
  turnRate: 1.25,
};

export class Boat {
  readonly model = new ShipModel();
  readonly position = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  occupied = false;
  private time = 0;
  private wakeTimer = 0;
  /** true, wenn das Boot gerade an die Sturmwand gestoßen ist */
  hitStormWall = false;

  constructor(private world: World, private vfx: VFX, scene: THREE.Scene, public stats: ShipStats = STARTER_SHIP) {
    scene.add(this.model.root);
  }

  place(at: THREE.Vector3, yaw: number): void {
    this.position.set(at.x, 0, at.z);
    this.yaw = yaw;
    this.speed = 0;
  }

  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  /** Position auf dem Deck für den Spieler */
  seat(out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.forward();
    return out.copy(this.position).addScaledVector(f, -1.3).setY(this.model.root.position.y + 0.62);
  }

  private blockedAt(x: number, z: number): boolean {
    return this.world.heightAt(x, z) > -0.35;
  }

  update(dt: number, input: InputManager | null): void {
    this.time += dt;
    this.hitStormWall = false;
    const s = this.stats;
    if (this.occupied && input) {
      const mv = input.getMove();
      if (mv.y > 0.1) this.speed = Math.min(s.maxSpeed, this.speed + s.accel * mv.y * dt);
      else if (mv.y < -0.1) this.speed = Math.max(-s.reverseSpeed, this.speed - s.brake * -mv.y * dt);
      else this.speed = damp(this.speed, 0, 0.35, dt);
      const turnFactor = clamp(Math.abs(this.speed) / 6, 0.35, 1) * (this.speed < 0 ? -1 : 1);
      this.yaw -= mv.x * s.turnRate * turnFactor * dt;
    } else {
      this.speed = damp(this.speed, 0, 1.2, dt);
    }

    const f = this.forward();
    const nx = this.position.x + f.x * this.speed * dt;
    const nz = this.position.z + f.z * this.speed * dt;
    const dirSign = this.speed >= 0 ? 1 : -1;
    const probeX = nx + f.x * 3.2 * dirSign;
    const probeZ = nz + f.z * 3.2 * dirSign;
    if (this.blockedAt(probeX, probeZ) || this.blockedAt(nx, nz)) {
      // auf Grund gelaufen: abprallen
      this.speed *= -0.25;
    } else {
      this.position.x = nx;
      this.position.z = nz;
      if (this.world.clampToSea(this.position)) {
        this.speed *= -0.4;
        this.hitStormWall = true;
      }
    }

    // Wellenbewegung
    const t = this.time;
    const h = Water.waveHeight(this.position.x, this.position.z, t);
    const hf = Water.waveHeight(this.position.x + f.x * 2.5, this.position.z + f.z * 2.5, t);
    const hs = Water.waveHeight(this.position.x + f.z * 1.2, this.position.z - f.x * 1.2, t);
    const root = this.model.root;
    root.position.set(this.position.x, h * 0.9 + 0.05, this.position.z);
    root.rotation.set(0, 0, 0);
    root.rotateY(this.yaw);
    root.rotateX(-(hf - h) * 0.25 - this.speed * 0.004);
    root.rotateZ((hs - h) * 0.3 + (this.occupied ? -this.speed * 0.002 * (input?.getMove().x ?? 0) * 4 : 0));
    this.model.sail.scale.z = 1 + Math.abs(this.speed) / this.stats.maxSpeed * 0.6;

    // Kielwasser
    if (Math.abs(this.speed) > 3) {
      this.wakeTimer -= dt;
      if (this.wakeTimer <= 0) {
        this.wakeTimer = 0.05;
        const back = this.position.clone().addScaledVector(f, -2.8);
        back.y = 0.1;
        this.vfx.trail(back, PALETTE.foam, 0.9, 0.9);
        const bow = this.position.clone().addScaledVector(f, 3.2);
        bow.y = 0.2;
        this.vfx.trail(bow.add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(Math.random() > 0.5 ? 1 : -1)), 0xffffff, 0.6, 0.5);
      }
    }
  }
}
