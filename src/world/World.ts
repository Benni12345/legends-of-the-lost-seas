/**
 * Die Spielwelt: Inseln, Props, Dorf, Steg, Landmarken, Kollisionen, Inselerkennung.
 * Alle Inseln kommen aus data/islands.ts -> neue Inseln = neue Daten.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import type { EventBus } from '../core/EventBus';
import { mulberry32 } from '../core/Random';
import { FIRST_SEA_RADIUS, ISLANDS, type IslandDef } from '../data/islands';
import {
  archGeometry, barrelGeometry, bushGeometry, cactusGeometry, crystalGeometry, deadTreeGeometry,
  houseGeometry, lanternGeometry, palmGeometry, pillarRuinGeometry, pineGeometry, rockGeometry,
  roundTreeGeometry, shrineGeometry, stallGeometry,
} from '../models/Props';
import { colorize, mergeColored, place, sharedToon } from '../render/Toon';
import { IslandTerrain, OCEAN_FLOOR } from './Terrain';

interface Collider {
  x: number;
  z: number;
  r: number;
}

/** Begehbare Fläche (z. B. Steg) als gedrehtes Rechteck */
interface Platform {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  halfLen: number;
  halfWidth: number;
  h: number;
}

interface PropBatch {
  geo: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow: boolean;
}

export interface DockInfo {
  start: THREE.Vector3;
  end: THREE.Vector3;
  boatSpawn: THREE.Vector3;
  boatYaw: number;
}

const CELL = 16;

export class World {
  readonly group = new THREE.Group();
  readonly islands: IslandTerrain[] = [];
  private colliders: Collider[] = [];
  private platforms: Platform[] = [];
  private grid = new Map<string, Collider[]>();
  private batches = new Map<string, PropBatch>();
  currentIsland: IslandDef | null = null;
  spawnPoint = new THREE.Vector3(0, 2.2, 5);
  dock!: DockInfo;
  readonly crystalGlowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private shrineCrystal: THREE.Mesh | null = null;
  private time = 0;

  constructor(private bus: EventBus) {}

  /** Baut die Welt schrittweise (für den Ladebalken). */
  *build(): Generator<string> {
    for (const def of ISLANDS) {
      const t = new IslandTerrain(def);
      this.islands.push(t);
      this.group.add(t.build());
      yield `Insel ${def.name}`;
    }
    for (const t of this.islands) this.scatterProps(t);
    yield 'Vegetation';
    this.buildStartVillage();
    this.buildCrystalArena();
    this.buildStormWall();
    yield 'Dorf und Landmarken';
    this.flushBatches();
    yield 'Fertig';
  }

  // ---------- Abfragen ----------
  heightAt(x: number, z: number): number {
    let h = OCEAN_FLOOR;
    for (const t of this.islands) {
      if (t.contains(x, z)) {
        const ih = t.heightAt(x, z);
        if (ih > h) h = ih;
      }
    }
    for (const p of this.platforms) {
      const dx = x - p.x;
      const dz = z - p.z;
      const along = dx * p.dirX + dz * p.dirZ;
      const across = dx * p.dirZ - dz * p.dirX;
      if (Math.abs(along) <= p.halfLen && Math.abs(across) <= p.halfWidth && p.h > h) h = p.h;
    }
    return h;
  }

  islandAt(x: number, z: number): IslandDef | null {
    for (const t of this.islands) {
      if (t.contains(x, z) && t.coastDistance(x, z) < 1.05) return t.def;
    }
    return null;
  }

  /** Inselerkennung (für Banner, Quests, Musikstimmung) */
  updateIsland(x: number, z: number): void {
    const isl = this.islandAt(x, z);
    if (isl && isl !== this.currentIsland) {
      this.currentIsland = isl;
      this.bus.emit('islandEntered', { islandId: isl.id });
    } else if (!isl && this.currentIsland) {
      // erst als "verlassen" werten, wenn man klar auf dem Meer ist
      const t = this.islands.find((i) => i.def === this.currentIsland);
      if (t && t.coastDistance(x, z) > 1.25) this.currentIsland = null;
    }
  }

  /** Schiebt eine Position aus Hindernissen heraus. */
  resolveCollision(pos: THREE.Vector3, radius: number): void {
    const cx = Math.floor(pos.x / CELL);
    const cz = Math.floor(pos.z / CELL);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const list = this.grid.get(`${ix},${iz}`);
        if (!list) continue;
        for (const c of list) {
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const min = c.r + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < min * min && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            pos.x = c.x + (dx / d) * min;
            pos.z = c.z + (dz / d) * min;
          }
        }
      }
    }
  }

  /** Grenze des ersten Meeres (Sturmwand) */
  clampToSea(pos: THREE.Vector3): boolean {
    const d = Math.hypot(pos.x, pos.z);
    if (d > FIRST_SEA_RADIUS) {
      pos.x *= FIRST_SEA_RADIUS / d;
      pos.z *= FIRST_SEA_RADIUS / d;
      return true;
    }
    return false;
  }

  /** Erster Punkt Richtung `angle`, an dem das Gelände unter `level` fällt. */
  coastPoint(t: IslandTerrain, angle: number, level: number): THREE.Vector3 {
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    for (let r = 0; r < t.maxR; r += 0.5) {
      const x = t.def.x + dx * r;
      const z = t.def.z + dz * r;
      if (t.heightAt(x, z) < level) return new THREE.Vector3(x, t.heightAt(x, z), z);
    }
    return new THREE.Vector3(t.def.x + dx * t.def.radius, 0, t.def.z + dz * t.def.radius);
  }

  /** Nächster begehbarer Landpunkt (zum Aussteigen aus dem Boot). */
  findLandingPoint(from: THREE.Vector3, maxDist = 9): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      for (let r = 2; r <= maxDist; r += 1) {
        const x = from.x + Math.cos(a) * r;
        const z = from.z + Math.sin(a) * r;
        const h = this.heightAt(x, z);
        if (h > 0.35) {
          if (r < bestD) {
            bestD = r;
            best = new THREE.Vector3(x, h, z);
          }
          break;
        }
      }
    }
    return best;
  }

  update(dt: number): void {
    this.time += dt;
    if (this.shrineCrystal) {
      this.shrineCrystal.rotation.y += dt * 0.8;
      this.shrineCrystal.position.y = this.shrineCrystal.userData.baseY + Math.sin(this.time * 1.5) * 0.25;
    }
  }

  // ---------- Aufbau ----------
  addCollider(x: number, z: number, r: number): void {
    const c = { x, z, r };
    this.colliders.push(c);
    const minX = Math.floor((x - r) / CELL);
    const maxX = Math.floor((x + r) / CELL);
    const minZ = Math.floor((z - r) / CELL);
    const maxZ = Math.floor((z + r) / CELL);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const k = `${ix},${iz}`;
        let list = this.grid.get(k);
        if (!list) {
          list = [];
          this.grid.set(k, list);
        }
        list.push(c);
      }
    }
  }

  private batch(key: string, make: () => THREE.BufferGeometry, material: THREE.Material, castShadow = true): PropBatch {
    let b = this.batches.get(key);
    if (!b) {
      b = { geo: make(), material, matrices: [], castShadow };
      this.batches.set(key, b);
    }
    return b;
  }

  private placeProp(key: string, make: () => THREE.BufferGeometry, x: number, z: number, opts: {
    rotY?: number; scale?: number; y?: number; collider?: number; material?: THREE.Material; castShadow?: boolean;
  } = {}): void {
    const mat = opts.material ?? sharedToon(0xffffff, { vertexColors: true });
    const b = this.batch(key, make, mat, opts.castShadow ?? true);
    const y = opts.y ?? this.heightAt(x, z);
    const s = opts.scale ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.rotY ?? 0),
      new THREE.Vector3(s, s, s),
    );
    b.matrices.push(m);
    if (opts.collider) this.addCollider(x, z, opts.collider * s);
  }

  private flushBatches(): void {
    for (const b of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(b.geo, b.material, b.matrices.length);
      b.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
    this.batches.clear();
  }

  private inFlatten(def: IslandDef, x: number, z: number, margin: number): boolean {
    return def.flatten.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + margin);
  }

  private scatterProps(t: IslandTerrain): void {
    const def = t.def;
    const rand = mulberry32(def.seed * 31);
    const area = Math.PI * def.radius * def.radius;
    const tries = Math.floor(area / 38);
    for (let i = 0; i < tries; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * def.radius * 1.05;
      const x = def.x + Math.cos(a) * r;
      const z = def.z + Math.sin(a) * r;
      const h = t.heightAt(x, z);
      if (h < 0.6) continue;
      const slope = Math.abs(t.heightAt(x + 1, z) - h) + Math.abs(t.heightAt(x, z + 1) - h);
      if (slope > 1.1) continue;
      if (this.inFlatten(def, x, z, 4)) continue;
      // Gegner-Lager frei halten
      if (def.spawns.some((s) => Math.hypot(x - s.x, z - s.z) < s.radius + 2)) continue;
      const rotY = rand() * Math.PI * 2;
      const roll = rand();
      const sc = 0.8 + rand() * 0.5;
      const beach = h < 1.8;
      switch (def.biome) {
        case 'tropical':
          if (beach && roll < 0.35) this.placeProp('palm', palmGeometry, x, z, { rotY, scale: sc, collider: 0.45 });
          else if (!beach && roll < 0.25) this.placeProp('palm', palmGeometry, x, z, { rotY, scale: sc, collider: 0.45 });
          else if (!beach && roll < 0.6) this.placeProp('bush', () => bushGeometry(true), x, z, { rotY, scale: sc, castShadow: false });
          else if (roll < 0.66) this.placeProp('rock', () => rockGeometry(), x, z, { rotY, scale: sc, collider: 1.0 });
          break;
        case 'forest':
          if (beach) { if (roll < 0.2) this.placeProp('rock', () => rockGeometry(), x, z, { rotY, scale: sc, collider: 1 }); break; }
          if (roll < 0.45) this.placeProp('roundTree', () => roundTreeGeometry(), x, z, { rotY, scale: sc * 1.2, collider: 0.5 });
          else if (roll < 0.75) this.placeProp('pine', () => pineGeometry(), x, z, { rotY, scale: sc * 1.3, collider: 0.45 });
          else this.placeProp('bushPlain', () => bushGeometry(false), x, z, { rotY, scale: sc, castShadow: false });
          break;
        case 'desert':
          if (roll < 0.12) this.placeProp('cactus', cactusGeometry, x, z, { rotY, scale: sc, collider: 0.5 });
          else if (roll < 0.2) this.placeProp('sandRock', () => rockGeometry(PALETTE.desertDark), x, z, { rotY, scale: sc * 1.6, collider: 1.5 });
          else if (beach && roll < 0.3) this.placeProp('palm', palmGeometry, x, z, { rotY, scale: sc, collider: 0.45 });
          break;
        case 'snow':
          if (roll < 0.4) this.placeProp('snowPine', () => pineGeometry(0x2f6e5a, true), x, z, { rotY, scale: sc * 1.3, collider: 0.45 });
          else if (roll < 0.5) this.placeProp('iceRock', () => rockGeometry(0xb9d6ea), x, z, { rotY, scale: sc * 1.3, collider: 1.2 });
          break;
        case 'volcano':
          if (roll < 0.18) this.placeProp('deadTree', deadTreeGeometry, x, z, { rotY, scale: sc, collider: 0.4 });
          else if (roll < 0.35) this.placeProp('darkRock', () => rockGeometry(0x3a3034), x, z, { rotY, scale: sc * 1.4, collider: 1.3 });
          break;
        case 'crystal':
          if (roll < 0.14) this.placeProp('crystal', () => crystalGeometry(), x, z, { rotY, scale: sc * 1.4, collider: 0.9, material: this.crystalGlowMat, castShadow: false });
          else if (roll < 0.4) this.placeProp('mossRock', () => rockGeometry(0x8a7fa0), x, z, { rotY, scale: sc * 1.2, collider: 1.1 });
          else if (roll < 0.55) this.placeProp('bushPlain', () => bushGeometry(false), x, z, { rotY, scale: sc, castShadow: false });
          break;
      }
    }
  }

  private buildStartVillage(): void {
    const t = this.islands.find((i) => i.def.id === 'dawnreef')!;
    const def = t.def;
    const vy = def.flatten[0].h;

    // Häuser rund um den Dorfplatz (Tür zeigt zur Mitte)
    const houses: [number, number, number][] = [
      [-16, -9, PALETTE.roofRed], [15, -12, PALETTE.roofTeal], [-20, 3, PALETTE.roofTeal], [17, 13, PALETTE.roofRed], [-4, -19, PALETTE.roofRed],
    ];
    for (const [x, z, roof] of houses) {
      const rotY = Math.atan2(-x, -z);
      this.placeProp(`house${roof}`, () => houseGeometry(roof), x, z, { rotY, y: vy, collider: 0 });
      this.addCollider(x, z, 3.4);
    }
    this.placeProp('stall', stallGeometry, -13.5, 11.5, { rotY: Math.atan2(13.5, -11.5), y: vy });
    this.addCollider(-13.5, 11.5, 1.9);

    // Brunnen in der Mitte
    const wellParts = [
      colorize(place(new THREE.CylinderGeometry(1.6, 1.8, 0.9, 12), 0, 0.45, 0), PALETTE.stone),
      colorize(place(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 12), 0, 0.85, 0), PALETTE.oceanShallow),
      colorize(place(new THREE.BoxGeometry(0.2, 2.2, 0.2), -1.2, 1.5, 0), PALETTE.wood),
      colorize(place(new THREE.BoxGeometry(0.2, 2.2, 0.2), 1.2, 1.5, 0), PALETTE.wood),
      colorize(place(new THREE.CylinderGeometry(1.6, 1.6, 2.8, 4, 1).rotateZ(Math.PI / 2), 0, 2.9, 0, 0, 0, 0, 1, 0.35, 0.6), PALETTE.roofRed),
    ];
    this.placeProp('well', () => mergeColored(wellParts), 0, -4, { y: vy });
    this.addCollider(0, -4, 1.9);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      this.placeProp('lantern', lanternGeometry, Math.cos(a) * 11, Math.sin(a) * 11, { y: vy, collider: 0.25 });
    }
    for (const [x, z] of [[-9, 13], [12, 8], [-18, -4]]) {
      this.placeProp('barrel', barrelGeometry, x, z, { y: vy, rotY: x, collider: 0.8 });
    }

    // Schrein der Essenzen auf dem Hügel
    const sf = def.flatten[1];
    this.placeProp('shrine', shrineGeometry, sf.x, sf.z - 3, { y: sf.h });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      this.addCollider(sf.x + Math.cos(a) * 4, sf.z - 3 + Math.sin(a) * 4, 0.6);
    }
    const crystal = new THREE.Mesh(crystalGeometry(PALETTE.stormMid), this.crystalGlowMat);
    crystal.position.set(sf.x, sf.h + 2.2, sf.z - 3);
    crystal.userData.baseY = crystal.position.y;
    this.shrineCrystal = crystal;
    this.group.add(crystal);

    // Steg Richtung Kristallklippe
    const target = ISLANDS.find((i) => i.id === 'crystal_cliff')!;
    const angle = Math.atan2(target.z - def.z, target.x - def.x);
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const shore = this.coastPoint(t, angle, 0.4);
    const start = shore.clone().addScaledVector(dir, -5);
    const end = shore.clone().addScaledVector(dir, 16);
    const yaw = Math.atan2(dir.x, dir.z);
    const len = start.distanceTo(end);
    const dockParts: THREE.BufferGeometry[] = [];
    const planks = Math.floor(len / 0.9);
    for (let i = 0; i < planks; i++) {
      dockParts.push(colorize(place(new THREE.BoxGeometry(3, 0.18, 0.8), 0, 1.3, i * 0.9), i % 2 ? PALETTE.plank : 0xb87d48, 0.08));
      if (i % 4 === 0) {
        for (const sx of [-1.4, 1.4]) dockParts.push(colorize(place(new THREE.CylinderGeometry(0.16, 0.16, 4.5, 6), sx, -0.8, i * 0.9), PALETTE.woodDark));
      }
    }
    const dockGeo = mergeColored(dockParts);
    const dockMesh = new THREE.Mesh(dockGeo, sharedToon(0xffffff, { vertexColors: true }));
    dockMesh.position.set(start.x, 0, start.z);
    dockMesh.rotation.y = yaw;
    dockMesh.castShadow = true;
    dockMesh.receiveShadow = true;
    this.group.add(dockMesh);
    this.placeProp('barrel', barrelGeometry, start.x + dir.z * 2.5, start.z - dir.x * 2.5, { rotY: 1, collider: 0.8 });

    const mid = start.clone().lerp(end, 0.5);
    this.platforms.push({ x: mid.x, z: mid.z, dirX: dir.x, dirZ: dir.z, halfLen: len / 2, halfWidth: 1.5, h: 1.39 });
    const side = new THREE.Vector3(dir.z, 0, -dir.x);
    this.dock = {
      start,
      end,
      boatSpawn: end.clone().addScaledVector(side, 3.2).setY(0),
      boatYaw: yaw,
    };

    // Landmarke: Steinbogen am Weststrand
    const archPos = this.coastPoint(t, Math.PI * 0.95, 0.9);
    this.placeProp('arch', archGeometry, archPos.x, archPos.z, { rotY: Math.PI / 2 + 0.15, y: archPos.y - 0.6, castShadow: true });
    this.addCollider(archPos.x, archPos.z - 6.5, 2.4);
    this.addCollider(archPos.x, archPos.z + 6.5, 2.4);
  }

  private buildCrystalArena(): void {
    const t = this.islands.find((i) => i.def.id === 'crystal_cliff')!;
    const f = t.def.flatten[0];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = f.x + Math.cos(a) * (f.r - 1);
      const z = f.z + Math.sin(a) * (f.r - 1);
      if (i % 2 === 0) this.placeProp('pillar', pillarRuinGeometry, x, z, { y: f.h, rotY: a, collider: 0.9 });
      else this.placeProp('crystal', () => crystalGeometry(), x, z, { y: f.h, rotY: a, scale: 2, collider: 1.6, material: this.crystalGlowMat, castShadow: false });
    }
    // Bodenmuster in der Arena
    const ring = new THREE.Mesh(new THREE.RingGeometry(f.r - 6, f.r - 5.4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PALETTE.crystalPink, transparent: true, opacity: 0.5 }));
    ring.position.set(f.x, f.h + 0.05, f.z);
    this.group.add(ring);
  }

  private buildStormWall(): void {
    // Sichtbare Grenze des ersten Meeres: rotierende Sturmwand
    const geo = new THREE.CylinderGeometry(FIRST_SEA_RADIUS + 8, FIRST_SEA_RADIUS + 8, 90, 64, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0x5a6f8c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const wall = new THREE.Mesh(geo, mat);
    wall.position.y = 40;
    this.group.add(wall);
  }
}
