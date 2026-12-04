/**
 * Stilisierter Anime-Charakter aus Grundformen (großer Kopf, klare Silhouette, Outline).
 * Wird für den Helden und alle NPCs verwendet -> einheitlicher Stil.
 * Animationen sind prozedural (keine Animationsdateien nötig).
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { damp } from '../core/Random';
import type { WeaponType } from '../data/items';
import { addOutlines, toon } from '../render/Toon';

export interface HumanoidLook {
  skin: number;
  hair: number;
  coat: number;
  trim: number;
  scarf: number;
  pants: number;
  boots: number;
  hairStyle: 'spiky' | 'long' | 'bald';
  scale: number;
}

export type RigAction = 'none' | 'attack' | 'heavy' | 'cast_forward' | 'cast_up' | 'slam' | 'dash' | 'dodge' | 'hurt' | 'dead' | 'shoot';

export interface RigState {
  /** 0 = steht, 1 = läuft, >1 = sprintet */
  speed: number;
  grounded: boolean;
  swimming: boolean;
  action: RigAction;
  /** Fortschritt der Aktion 0..1 */
  actionT: number;
  combo: number;
}

export class HumanoidRig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private weaponHolder = new THREE.Group();
  private weaponMesh: THREE.Object3D | null = null;
  private materials: THREE.MeshToonMaterial[] = [];
  private phase = 0;
  private time = 0;
  private bodyRollX = 0;

  constructor(look: HumanoidLook) {
    const m = (c: number) => {
      const mat = toon(c);
      this.materials.push(mat);
      return mat;
    };
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      return o;
    };

    const skin = m(look.skin);
    const coat = m(look.coat);
    const trim = m(look.trim);
    const scarf = m(look.scarf);
    const pants = m(look.pants);
    const boots = m(look.boots);
    const hair = m(look.hair);

    // Beine
    for (const [leg, x] of [[this.legL, -0.15], [this.legR, 0.15]] as [THREE.Group, number][]) {
      leg.position.set(x, 0.78, 0);
      leg.add(mesh(new THREE.CapsuleGeometry(0.11, 0.42, 3, 8), pants, 0, -0.36, 0));
      leg.add(mesh(new THREE.BoxGeometry(0.22, 0.2, 0.34), boots, 0, -0.7, 0.04));
      this.body.add(leg);
    }
    this.body.add(mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.26, 10), pants, 0, 0.84, 0));

    // Oberkörper
    this.torso.position.set(0, 0.84, 0);
    this.torso.add(mesh(new THREE.CapsuleGeometry(0.25, 0.26, 4, 10), coat, 0, 0.34, 0));
    const skirt = mesh(new THREE.CylinderGeometry(0.27, 0.37, 0.5, 10, 1, true), coat, 0, 0.02, 0);
    (skirt.material as THREE.Material).side = THREE.DoubleSide;
    this.torso.add(skirt);
    this.torso.add(mesh(new THREE.TorusGeometry(0.265, 0.045, 6, 16).rotateX(Math.PI / 2), trim, 0, 0.2, 0));
    this.torso.add(mesh(new THREE.BoxGeometry(0.1, 0.42, 0.04), trim, 0, 0.36, 0.245));
    this.torso.add(mesh(new THREE.TorusGeometry(0.19, 0.075, 6, 14).rotateX(Math.PI / 2), scarf, 0, 0.62, 0));
    const tail = mesh(new THREE.BoxGeometry(0.14, 0.42, 0.05), scarf, 0.08, 0.42, -0.24);
    tail.rotation.set(0.25, 0, 0.12);
    this.torso.add(tail);
    this.body.add(this.torso);

    // Arme
    for (const [arm, x] of [[this.armL, -0.36], [this.armR, 0.36]] as [THREE.Group, number][]) {
      arm.position.set(x, 0.56, 0);
      arm.add(mesh(new THREE.CapsuleGeometry(0.095, 0.24, 3, 8), coat, 0, -0.16, 0));
      arm.add(mesh(new THREE.CapsuleGeometry(0.075, 0.16, 3, 8), skin, 0, -0.38, 0));
      arm.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), skin, 0, -0.5, 0));
      this.torso.add(arm);
    }
    this.weaponHolder.position.set(0, -0.5, 0.02);
    this.armR.add(this.weaponHolder);

    // Kopf
    this.head.position.set(0, 0.74, 0);
    const headMesh = mesh(new THREE.SphereGeometry(0.34, 16, 12), skin, 0, 0.3, 0);
    headMesh.scale.set(1, 0.95, 0.95);
    this.head.add(headMesh);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1426 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const x of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.03), eyeMat);
      eye.position.set(x, 0.29, 0.31);
      eye.userData.noOutline = true;
      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.02), shineMat);
      shine.position.set(x + 0.015, 0.33, 0.325);
      shine.userData.noOutline = true;
      this.head.add(eye, shine);
    }
    this.buildHair(look, hair, scarf, mesh);
    this.torso.add(this.head);

    this.root.add(this.body);
    this.root.scale.setScalar(look.scale);
    addOutlines(this.root);
  }

  private buildHair(
    look: HumanoidLook,
    hair: THREE.Material,
    band: THREE.Material,
    mesh: (g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number) => THREE.Mesh,
  ): void {
    if (look.hairStyle === 'bald') {
      const b = mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 18).rotateX(Math.PI / 2), band, 0, 0.42, 0);
      this.head.add(b);
      return;
    }
    // Haarkappe
    const cap = mesh(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.33, -0.02);
    this.head.add(cap);
    if (look.hairStyle === 'spiky') {
      const spikes: [number, number, number, number, number][] = [
        [0, 0.66, -0.05, -0.3, 0], [0.18, 0.6, 0.02, -0.2, -0.6], [-0.18, 0.6, 0.02, -0.2, 0.6],
        [0.1, 0.55, -0.25, -1.0, -0.3], [-0.1, 0.55, -0.25, -1.0, 0.3], [0, 0.45, -0.33, -1.5, 0],
        [0.13, 0.5, 0.26, 0.7, -0.3], [-0.05, 0.52, 0.28, 0.8, 0.2],
      ];
      for (const [x, y, z, rx, rz] of spikes) {
        const s = mesh(new THREE.ConeGeometry(0.11, 0.38, 5), hair, x, y, z);
        s.rotation.set(rx, 0, rz);
        this.head.add(s);
      }
      // Stirnband (Markenzeichen des Helden)
      this.head.add(mesh(new THREE.TorusGeometry(0.335, 0.04, 6, 20).rotateX(Math.PI / 2 - 0.15), band, 0, 0.43, 0.02));
    } else {
      const back = mesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 10), hair, 0, 0.12, -0.2);
      back.scale.set(1.25, 1, 0.6);
      this.head.add(back);
      for (const x of [-0.24, 0.24]) {
        const side = mesh(new THREE.CapsuleGeometry(0.08, 0.36, 3, 8), hair, x, 0.18, 0.12);
        this.head.add(side);
      }
      const bang = mesh(new THREE.BoxGeometry(0.5, 0.12, 0.14), hair, 0, 0.52, 0.27);
      bang.rotation.x = 0.4;
      this.head.add(bang);
    }
  }

  /** Waffe in der rechten Hand anzeigen */
  setWeapon(type: WeaponType, color: number): void {
    if (this.weaponMesh) {
      this.weaponHolder.remove(this.weaponMesh);
      this.weaponMesh.traverse((o) => {
        const mm = o as THREE.Mesh;
        if (mm.isMesh && !mm.userData.isOutline) mm.geometry.dispose();
      });
    }
    const g = new THREE.Group();
    const grip = toon(PALETTE.woodDark);
    const metal = toon(color);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
      return o;
    };
    if (type === 'sword') {
      add(new THREE.BoxGeometry(0.06, 0.06, 0.24), grip, 0, 0, 0.02);
      add(new THREE.BoxGeometry(0.34, 0.06, 0.07), toon(PALETTE.heroCoatTrim), 0, 0, 0.16);
      add(new THREE.BoxGeometry(0.05, 0.13, 0.95), metal, 0, 0, 0.66);
      const tip = add(new THREE.ConeGeometry(0.075, 0.2, 4), metal, 0, 0, 1.22);
      tip.rotation.x = Math.PI / 2;
    } else if (type === 'spear') {
      add(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6).rotateX(Math.PI / 2), grip, 0, 0, 0.5);
      const tip = add(new THREE.ConeGeometry(0.1, 0.45, 4), metal, 0, 0, 1.9);
      tip.rotation.x = Math.PI / 2;
    } else if (type === 'ranged') {
      add(new THREE.BoxGeometry(0.1, 0.1, 0.6), grip, 0, 0, 0.25);
      const bow = add(new THREE.TorusGeometry(0.32, 0.03, 4, 10, Math.PI), metal, 0, 0, 0.45);
      bow.rotation.set(Math.PI / 2, 0, 0);
    }
    addOutlines(g);
    this.weaponMesh = g;
    this.weaponHolder.add(g);
  }

  setFlash(v: number, color = 0xffffff): void {
    const c = new THREE.Color(color).multiplyScalar(v);
    for (const mat of this.materials) mat.emissive.copy(c);
  }

  /** Prozedurale Pose pro Frame */
  animate(dt: number, s: RigState): void {
    this.time += dt;
    const moving = Math.min(1.6, s.speed);
    this.phase += dt * (6 + moving * 5) * (moving > 0.05 ? 1 : 0);

    let legSwing = Math.sin(this.phase) * 0.75 * Math.min(1, moving);
    let armSwingL = -legSwing * 0.8;
    let armSwingR = legSwing * 0.8;
    let armZL = 0.12;
    let armZR = -0.12;
    let torsoX = moving * 0.08;
    let torsoY = 0;
    let bodyY = Math.abs(Math.sin(this.phase)) * 0.06 * Math.min(1, moving);
    let headX = 0;
    let rollTarget = 0;
    let bodyZ = 0;

    // Idle-Atmen
    if (moving < 0.05) {
      const br = Math.sin(this.time * 2.2);
      bodyY = br * 0.015;
      armZL = 0.12 + br * 0.03;
      armZR = -0.12 - br * 0.03;
    }

    if (!s.grounded && !s.swimming) {
      legSwing = 0;
      this.legL.rotation.x = -0.6;
      this.legR.rotation.x = 0.3;
      armZL = 0.9;
      armZR = -0.9;
    }

    if (s.swimming) {
      torsoX = 0.6;
      armSwingL = Math.sin(this.phase * 0.8) * 1.4 - 1.5;
      armSwingR = -Math.sin(this.phase * 0.8) * 1.4 - 1.5;
      legSwing = Math.sin(this.phase * 1.5) * 0.4;
      bodyY = -0.9;
    }

    const t = s.actionT;
    switch (s.action) {
      case 'attack': {
        // Ausholen -> Schlag. Kombo variiert die Richtung
        const swing = t < 0.35 ? -2.5 * (t / 0.35) : -2.5 + 3.1 * Math.min(1, (t - 0.35) / 0.3);
        if (s.combo === 1) {
          armSwingR = -1.4;
          armZR = -1.4 + Math.min(1, t * 1.6) * 2.4;
          torsoY = 0.6 - t * 1.2;
        } else {
          armSwingR = swing;
          torsoY = s.combo === 2 ? -0.5 + t * 1.0 : -0.2 + t * 0.4;
          torsoX = 0.15 + t * 0.15;
        }
        armSwingL = -0.4;
        break;
      }
      case 'heavy': {
        armSwingR = t < 0.5 ? -2.8 * (t / 0.5) : -2.8 + 3.3 * Math.min(1, (t - 0.5) / 0.2);
        armSwingL = armSwingR * 0.8;
        torsoY = t > 0.5 ? (t - 0.5) * Math.PI * 4 : 0;
        torsoX = 0.25;
        break;
      }
      case 'shoot':
        armSwingR = -1.5;
        armSwingL = -1.3;
        armZL = -0.4;
        break;
      case 'cast_forward':
        armSwingR = -1.55;
        armSwingL = -1.55;
        armZR = 0.15;
        armZL = -0.15;
        torsoX = 0.1 - Math.sin(t * Math.PI) * 0.15;
        break;
      case 'cast_up':
        armSwingR = -2.9;
        armSwingL = -2.9;
        armZR = -0.3;
        armZL = 0.3;
        headX = -0.3;
        break;
      case 'slam':
        armSwingR = t < 0.4 ? -2.9 : 0.4;
        armSwingL = armSwingR;
        torsoX = t < 0.4 ? -0.2 : 0.5;
        bodyY = t < 0.4 ? 0.2 : -0.15;
        break;
      case 'dash':
        torsoX = 0.7;
        armSwingR = 1.2;
        armSwingL = 1.2;
        break;
      case 'dodge':
        rollTarget = t * Math.PI * 2;
        bodyY = Math.sin(t * Math.PI) * 0.4;
        break;
      case 'hurt':
        torsoX = -0.35 * Math.sin(t * Math.PI);
        headX = -0.3 * Math.sin(t * Math.PI);
        break;
      case 'dead':
        bodyZ = Math.min(1, t * 2) * (Math.PI / 2);
        bodyY = 0.1;
        armZL = 1.2;
        armZR = -1.2;
        legSwing = 0;
        break;
    }

    if (s.grounded || s.swimming) {
      this.legL.rotation.x = legSwing;
      this.legR.rotation.x = -legSwing;
    }
    this.armL.rotation.x = damp(this.armL.rotation.x, armSwingL, 22, dt);
    this.armR.rotation.x = s.action === 'attack' || s.action === 'heavy' ? armSwingR : damp(this.armR.rotation.x, armSwingR, 22, dt);
    this.armL.rotation.z = damp(this.armL.rotation.z, armZL, 18, dt);
    this.armR.rotation.z = s.action === 'attack' ? armZR : damp(this.armR.rotation.z, armZR, 18, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, torsoX, 14, dt);
    this.torso.rotation.y = s.action === 'heavy' || s.action === 'attack' ? torsoY : damp(this.torso.rotation.y, torsoY, 14, dt);
    this.head.rotation.x = damp(this.head.rotation.x, headX, 10, dt);
    this.body.position.y = damp(this.body.position.y, bodyY, 18, dt);
    this.bodyRollX = s.action === 'dodge' ? rollTarget : damp(this.bodyRollX, 0, 20, dt);
    this.body.rotation.x = this.bodyRollX;
    this.body.rotation.z = damp(this.body.rotation.z, bodyZ, 8, dt);
  }

  /** NPC: Kopf zum Spieler drehen (Winkel relativ zur Blickrichtung) */
  lookYaw(angle: number, dt: number): void {
    const a = Math.max(-0.9, Math.min(0.9, angle));
    this.head.rotation.y = damp(this.head.rotation.y, a, 6, dt);
  }
}
