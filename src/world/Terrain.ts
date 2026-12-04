/**
 * Prozedurales Inselgelände. Die Höhenfunktion ist analytisch – dieselbe Funktion wird
 * für das Mesh und für Physik (Boden, Wasser, Boot-Kollision) verwendet.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { fbm, lerp, smoothstep } from '../core/Random';
import type { IslandDef } from '../data/islands';
import { sharedToon } from '../render/Toon';

export const OCEAN_FLOOR = -12;

export class IslandTerrain {
  readonly maxR: number;
  mesh: THREE.Mesh | null = null;

  constructor(public def: IslandDef) {
    this.maxR = def.radius * 1.45;
  }

  contains(x: number, z: number, margin = 0): boolean {
    const dx = x - this.def.x;
    const dz = z - this.def.z;
    return dx * dx + dz * dz < (this.maxR + margin) * (this.maxR + margin);
  }

  /** Normalisierter Abstand zur (verformten) Küste: <1 = Land, >1 = Meer */
  coastDistance(x: number, z: number): number {
    const d = this.def;
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.hypot(dx, dz);
    const a = Math.atan2(dz, dx);
    const warp = 1 + d.coastWarp * (fbm(Math.cos(a) * 1.7 + 10, Math.sin(a) * 1.7 + 10, d.seed, 3) * 2 - 1) * 1.6;
    return dist / (d.radius * warp);
  }

  heightAt(x: number, z: number): number {
    const d = this.def;
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist > this.maxR) return OCEAN_FLOOR;

    const cd = this.coastDistance(x, z);
    const coast = smoothstep(1.0, 0.72, cd);
    const seabed = lerp(-1.1, -9, smoothstep(1.0, 1.42, cd));
    const inland = smoothstep(0.8, 0.35, cd);
    const n = fbm(x * 0.022 + d.seed, z * 0.022, d.seed, 4);
    const H = d.height;

    let hills = 0;
    switch (d.biome) {
      case 'tropical':
        hills = n * H * inland * 1.2;
        break;
      case 'forest':
        hills = Math.pow(n, 1.2) * H * inland * 1.5;
        break;
      case 'desert': {
        const dune = 0.5 + 0.5 * Math.sin(x * 0.07 + n * 7);
        hills = (dune * 0.45 + n * 0.55) * H * inland;
        break;
      }
      case 'snow':
        hills = (Math.pow(n, 1.4) * 0.8 + smoothstep(0.65, 0.0, cd) * 0.7) * H * inland;
        break;
      case 'volcano': {
        let cone = smoothstep(0.9, 0.12, cd) * H;
        if (cd < 0.14) cone -= ((0.14 - cd) / 0.14) * H * 0.45;
        hills = cone + n * 3 * inland;
        break;
      }
      case 'crystal': {
        const raw = n * H * inland * 1.3;
        hills = lerp(raw, Math.floor(raw / 2.2) * 2.2, 0.6);
        break;
      }
    }

    let h = lerp(seabed, 0.9 + hills, coast);

    for (const f of d.flatten) {
      const fd = Math.hypot(x - f.x, z - f.z);
      const w = smoothstep(f.r + 7, f.r, fd);
      if (w > 0) h = lerp(h, f.h, w);
    }
    return h;
  }

  /** Erzeugt das Gelände-Mesh mit Vertex-Farben je nach Höhe, Neigung und Biom. */
  build(): THREE.Mesh {
    const d = this.def;
    const size = this.maxR * 2;
    const seg = d.radius > 60 ? 120 : 90;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + d.x;
      const wz = pos.getZ(i) + d.z;
      pos.setY(i, this.heightAt(wx, wz));
    }
    geo.computeVertexNormals();
    const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;

    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const tmp = new THREE.Color();
    const ground = this.groundColors();
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + d.x;
      const wz = pos.getZ(i) + d.z;
      const h = pos.getY(i);
      const slope = 1 - nrm.getY(i);
      const n = fbm(wx * 0.08, wz * 0.08, d.seed + 5, 2);
      const sandLine = 1.25 + n * 0.7;

      if (h < -0.3) {
        c.setHex(PALETTE.seabed).lerp(tmp.setHex(0x2a9aae), smoothstep(-0.3, -7, h));
      } else if (h < sandLine) {
        c.setHex(PALETTE.sand).lerp(tmp.setHex(PALETTE.sandDark), n * 0.5);
      } else {
        c.setHex(ground[0]).lerp(tmp.setHex(ground[1]), smoothstep(0.35, 0.7, n));
        if (d.biome === 'snow' && h > d.height * 0.35) c.lerp(tmp.setHex(PALETTE.snow), 0.85);
        if (d.biome === 'volcano' && h > d.height * 0.75) c.lerp(tmp.setHex(PALETTE.lava), smoothstep(0.75, 0.95, h / d.height) * 0.7);
      }
      if (slope > 0.32 && h > 0.2) {
        const rockC = d.biome === 'snow' ? 0x8fa3b8 : d.biome === 'volcano' ? 0x2e2528 : PALETTE.cliff;
        c.lerp(tmp.setHex(rockC), smoothstep(0.32, 0.5, slope));
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mesh = new THREE.Mesh(geo, sharedToon(0xffffff, { vertexColors: true }));
    mesh.position.set(d.x, 0, d.z);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.mesh = mesh;
    return mesh;
  }

  private groundColors(): [number, number] {
    switch (this.def.biome) {
      case 'tropical': return [PALETTE.grass, PALETTE.grassDark];
      case 'forest': return [PALETTE.grassDark, PALETTE.forest];
      case 'desert': return [PALETTE.desert, PALETTE.desertDark];
      case 'snow': return [0xdfe9f2, PALETTE.snow];
      case 'volcano': return [PALETTE.volcanic, 0x5e4a46];
      case 'crystal': return [0x7c9e6a, 0x8a7fa0];
    }
  }
}
