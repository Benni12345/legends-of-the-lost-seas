/**
 * Stein-Golem mit leuchtenden Kristallen. Normale Gegner und der Boss nutzen dasselbe
 * Modell mit anderen Farben/Skalierung -> einheitlicher Stil, wenig Code.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { damp } from '../core/Random';
import { addOutlines, glow, toon } from '../render/Toon';

export type GolemPose = 'idle' | 'walk' | 'windup' | 'strike' | 'dead' | 'roar';

export class GolemModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private materials: THREE.MeshToonMaterial[] = [];
  private crystalMat: THREE.MeshBasicMaterial;
  private crystalBase: THREE.Color;
  private white = new THREE.Color(0xffffff);
  private phase = 0;
  private time = 0;

  constructor(colors: { body: number; dark: number; crystal: number }, scale: number, boss = false) {
    const stone = toon(colors.body);
    const dark = toon(colors.dark);
    this.materials.push(stone, dark);
    this.crystalMat = glow(colors.crystal);
    this.crystalBase = new THREE.Color(colors.crystal);
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    for (const [leg, x] of [[this.legL, -0.32], [this.legR, 0.32]] as [THREE.Group, number][]) {
      leg.position.set(x, 0.62, 0);
      mk(new THREE.DodecahedronGeometry(0.3, 0), dark, 0, -0.32, 0, leg).scale.set(1, 1.15, 1);
      this.body.add(leg);
    }

    this.torso.position.set(0, 0.75, 0);
    const chest = mk(new THREE.IcosahedronGeometry(0.75, 0), stone, 0, 0.55, 0, this.torso);
    chest.scale.set(1.15, 0.95, 0.9);
    mk(new THREE.DodecahedronGeometry(0.32, 0), dark, 0, 1.25, 0.2, this.torso); // Kopf
    const eyeMat = glow(boss ? PALETTE.danger : PALETTE.eyeGlow);
    for (const x of [-0.12, 0.12]) {
      const eye = mk(new THREE.BoxGeometry(0.1, 0.06, 0.05), eyeMat, x, 1.28, 0.48, this.torso);
      eye.userData.noOutline = true;
    }

    // Kristalle auf dem Rücken
    const spikes = boss ? 9 : 4;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI - Math.PI / 2;
      const c = mk(new THREE.OctahedronGeometry(0.22, 0), this.crystalMat,
        Math.sin(a) * 0.55, 0.9 + Math.cos(a) * 0.35, -0.45 - Math.random() * 0.15, this.torso);
      c.scale.set(0.8, 2 + Math.random() * 1.3, 0.8);
      c.rotation.set(-0.6, 0, -a * 0.6);
      c.userData.noOutline = true;
    }
    if (boss) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 4) * Math.PI - Math.PI / 2;
        const c = mk(new THREE.OctahedronGeometry(0.12, 0), this.crystalMat, Math.sin(a) * 0.25, 1.6, 0.15 + Math.cos(a) * 0.1, this.torso);
        c.scale.set(0.7, 2.4, 0.7);
        c.userData.noOutline = true;
      }
    }

    for (const [arm, x] of [[this.armL, -0.95], [this.armR, 0.95]] as [THREE.Group, number][]) {
      arm.position.set(x, 0.85, 0);
      mk(new THREE.DodecahedronGeometry(0.32, 0), dark, 0, 0, 0, arm);
      mk(new THREE.CapsuleGeometry(0.22, 0.4, 3, 6), stone, 0, -0.45, 0, arm);
      const fist = mk(new THREE.DodecahedronGeometry(0.38, 0), dark, 0, -0.95, 0.05, arm);
      fist.scale.set(1, 0.9, 1);
      const knuckle = mk(new THREE.OctahedronGeometry(0.12, 0), this.crystalMat, 0, -1.05, 0.32, arm);
      knuckle.userData.noOutline = true;
      this.torso.add(arm);
    }

    this.body.add(this.torso);
    this.root.add(this.body);
    this.root.scale.setScalar(scale);
    addOutlines(this.root);
  }

  setFlash(v: number, color = 0xffffff): void {
    const c = new THREE.Color(color).multiplyScalar(v);
    for (const m of this.materials) m.emissive.copy(c);
  }

  /** Telegraph-Glühen der Kristalle bei Angriffsvorbereitung */
  setCrystalIntensity(v: number): void {
    this.crystalMat.color.copy(this.crystalBase).lerp(this.white, Math.max(0, Math.min(1, v)));
  }

  animate(dt: number, pose: GolemPose, speed: number, t: number): void {
    this.time += dt;
    this.phase += dt * 6 * Math.min(1.5, speed);
    let legX = 0;
    let armLX = Math.sin(this.time * 1.8) * 0.05;
    let armRX = armLX;
    let torsoX = 0;
    let bodyY = Math.sin(this.time * 1.8) * 0.02;
    let bodyZ = 0;
    let sink = 0;

    if (pose === 'walk') {
      legX = Math.sin(this.phase) * 0.55;
      armLX = -legX * 0.6;
      armRX = legX * 0.6;
      bodyY = Math.abs(Math.sin(this.phase)) * 0.08;
      bodyZ = Math.sin(this.phase) * 0.06;
    } else if (pose === 'windup') {
      armLX = -2.6 * Math.min(1, t * 1.5);
      armRX = armLX;
      torsoX = -0.3 * t;
    } else if (pose === 'strike') {
      armLX = 0.6;
      armRX = 0.6;
      torsoX = 0.45;
      bodyY = -0.1;
    } else if (pose === 'roar') {
      armLX = -1.2;
      armRX = -1.2;
      torsoX = -0.4;
      bodyZ = Math.sin(this.time * 30) * 0.03;
    } else if (pose === 'dead') {
      torsoX = 0.9 * Math.min(1, t * 2);
      sink = Math.min(1, t) * 0.7;
      armLX = 0.8;
      armRX = 0.8;
    }

    const k = pose === 'strike' ? 40 : 14;
    this.legL.rotation.x = damp(this.legL.rotation.x, legX, 14, dt);
    this.legR.rotation.x = damp(this.legR.rotation.x, -legX, 14, dt);
    this.armL.rotation.x = damp(this.armL.rotation.x, armLX, k, dt);
    this.armR.rotation.x = damp(this.armR.rotation.x, armRX, k, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, torsoX, k, dt);
    this.body.position.y = damp(this.body.position.y, bodyY - sink, 12, dt);
    this.body.rotation.z = damp(this.body.rotation.z, bodyZ, 10, dt);
  }
}
