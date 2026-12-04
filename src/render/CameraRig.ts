/**
 * Third-Person-Kamera: folgt weich, lässt sich mit Maus/Touch drehen,
 * weicht dem Gelände aus und kann wackeln (Treffer, Boss-Schläge).
 */
import * as THREE from 'three';
import { clamp, damp } from '../core/Random';

export class CameraRig {
  yaw = Math.PI;
  pitch = 0.32;
  distance = 8;
  targetDistance = 8;
  heightOffset = 1.6;
  sensitivity = 1;
  invertY = false;
  private focus = new THREE.Vector3();
  private shakeAmount = 0;
  private shakeTime = 0;

  constructor(private camera: THREE.PerspectiveCamera, private groundAt: (x: number, z: number) => number) {}

  /** Blickrichtung (horizontal) als Einheitsvektor */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  right(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  rotate(dx: number, dy: number): void {
    const s = 0.0026 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch += dy * s * (this.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -0.35, 1.2);
  }

  shake(amount: number, duration = 0.25): void {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  snapTo(target: THREE.Vector3): void {
    this.focus.copy(target);
    this.focus.y += this.heightOffset;
  }

  update(dt: number, target: THREE.Vector3): void {
    this.focus.x = damp(this.focus.x, target.x, 14, dt);
    this.focus.z = damp(this.focus.z, target.z, 14, dt);
    this.focus.y = damp(this.focus.y, target.y + this.heightOffset, 9, dt);
    this.distance = damp(this.distance, this.targetDistance, 5, dt);

    const cp = Math.cos(this.pitch);
    const offX = Math.sin(this.yaw) * cp * this.distance;
    const offZ = Math.cos(this.yaw) * cp * this.distance;
    const offY = Math.sin(this.pitch) * this.distance;

    const cam = this.camera.position;
    cam.set(this.focus.x + offX, this.focus.y + offY, this.focus.z + offZ);

    // Gelände-Kollision: Kamera nie unter den Boden
    const ground = Math.max(this.groundAt(cam.x, cam.z), -0.2) + 0.6;
    if (cam.y < ground) cam.y = ground;

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const a = this.shakeAmount * Math.max(0, this.shakeTime) * 4;
      cam.x += (Math.random() - 0.5) * a;
      cam.y += (Math.random() - 0.5) * a;
      cam.z += (Math.random() - 0.5) * a;
      if (this.shakeTime <= 0) this.shakeAmount = 0;
    }
    this.camera.lookAt(this.focus.x, this.focus.y, this.focus.z);
  }
}
