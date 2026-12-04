/**
 * Low-Poly-Props als eingefärbte, zusammengeführte Geometrien.
 * Jede Funktion liefert EINE Geometrie -> per InstancedMesh hundertfach mit 1 Draw Call nutzbar.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { colorize, mergeColored, place } from '../render/Toon';

const G = THREE;

export function palmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // gebogener Stamm aus Segmenten
  let x = 0;
  let y = 0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const r = 0.28 - i * 0.025;
    const seg = new G.CylinderGeometry(r * 0.9, r, 1.05, 6);
    const lean = i * 0.07;
    parts.push(colorize(place(seg, x, y + 0.5, 0, 0, 0, -lean), i % 2 ? PALETTE.wood : 0x8c5530));
    x += Math.sin(lean) * 1.0;
    y += Math.cos(lean) * 1.0;
  }
  // Blätter
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new G.ConeGeometry(0.55, 3.2, 4, 1);
    leaf.translate(0, 1.6, 0); // Basis in den Ursprung
    leaf.scale(1, 1, 0.25); // flaches Blatt
    leaf.rotateX(Math.PI / 2 + 0.35); // nach außen und leicht hängend
    leaf.rotateY(a);
    leaf.translate(x, y + 0.1, 0);
    parts.push(colorize(leaf, i % 2 ? PALETTE.grass : PALETTE.grassDark, 0.15));
  }
  for (let i = 0; i < 3; i++) {
    const nut = new G.IcosahedronGeometry(0.2, 0);
    const a = (i / 3) * Math.PI * 2;
    parts.push(colorize(place(nut, x + Math.cos(a) * 0.3, y - 0.25, Math.sin(a) * 0.3), 0x6b4a2a));
  }
  return mergeColored(parts);
}

export function bushGeometry(flowers = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blobs: [number, number, number, number][] = [
    [0, 0.5, 0, 0.75], [0.6, 0.4, 0.2, 0.55], [-0.55, 0.38, -0.1, 0.55], [0.1, 0.35, 0.6, 0.5],
  ];
  for (const [x, y, z, r] of blobs) {
    parts.push(colorize(place(new G.IcosahedronGeometry(r, 0), x, y, z), PALETTE.grassDark, 0.2));
  }
  if (flowers) {
    const cols = [0xff5a6e, 0xffffff, 0xffd23f];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7;
      parts.push(colorize(place(new G.IcosahedronGeometry(0.13, 0), Math.cos(a) * 0.65, 0.75 + (i % 2) * 0.2, Math.sin(a) * 0.55), cols[i % 3]));
    }
  }
  return mergeColored(parts);
}

export function roundTreeGeometry(leaf: number = PALETTE.forest): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.CylinderGeometry(0.3, 0.45, 3, 6), 0, 1.5, 0), PALETTE.woodDark));
  const blobs: [number, number, number, number][] = [[0, 3.8, 0, 1.9], [1.1, 3.2, 0.3, 1.3], [-1.0, 3.3, -0.4, 1.3], [0.2, 4.8, -0.3, 1.2]];
  for (const [x, y, z, r] of blobs) parts.push(colorize(place(new G.IcosahedronGeometry(r, 0), x, y, z), leaf, 0.18));
  return mergeColored(parts);
}

export function pineGeometry(leaf: number = PALETTE.forest, snowy = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.CylinderGeometry(0.22, 0.32, 1.6, 6), 0, 0.8, 0), PALETTE.woodDark));
  for (let i = 0; i < 3; i++) {
    const r = 1.7 - i * 0.45;
    parts.push(colorize(place(new G.ConeGeometry(r, 2.0, 7), 0, 2.1 + i * 1.15, 0), leaf, 0.12));
    if (snowy) parts.push(colorize(place(new G.ConeGeometry(r * 0.6, 0.8, 7), 0, 2.6 + i * 1.15, 0), PALETTE.snow));
  }
  return mergeColored(parts);
}

export function cactusGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const c = 0x4f9e4a;
  parts.push(colorize(place(new G.CapsuleGeometry(0.42, 2.6, 3, 8), 0, 1.7, 0), c));
  parts.push(colorize(place(new G.CapsuleGeometry(0.28, 0.9, 3, 8), 0.75, 1.9, 0), c));
  parts.push(colorize(place(new G.CapsuleGeometry(0.28, 0.6, 3, 8), 0.4, 1.55, 0, 0, 0, Math.PI / 2), c));
  parts.push(colorize(place(new G.CapsuleGeometry(0.26, 0.7, 3, 8), -0.7, 2.4, 0), c));
  parts.push(colorize(place(new G.CapsuleGeometry(0.26, 0.5, 3, 8), -0.4, 2.1, 0, 0, 0, Math.PI / 2), c));
  parts.push(colorize(place(new G.IcosahedronGeometry(0.16, 0), 0, 3.4, 0), 0xff7aa8));
  return mergeColored(parts);
}

export function rockGeometry(color: number = PALETTE.rock): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.DodecahedronGeometry(1, 0), 0, 0.45, 0, 0.3, 0.2, 0, 1.2, 0.75, 1), color, 0.15));
  parts.push(colorize(place(new G.DodecahedronGeometry(0.6, 0), 0.9, 0.25, 0.3, 0.5, 0, 0.2), color, 0.15));
  return mergeColored(parts);
}

export function deadTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const c = 0x3a2a2a;
  parts.push(colorize(place(new G.CylinderGeometry(0.18, 0.35, 3.2, 5), 0, 1.6, 0), c));
  parts.push(colorize(place(new G.CylinderGeometry(0.08, 0.14, 1.6, 5), 0.5, 2.6, 0, 0, 0, -0.8), c));
  parts.push(colorize(place(new G.CylinderGeometry(0.07, 0.12, 1.3, 5), -0.45, 2.2, 0.2, 0.3, 0, 0.9), c));
  return mergeColored(parts);
}

/** Leuchtende Kristallgruppe (mit MeshBasicMaterial + vertexColors rendern) */
export function crystalGeometry(color: number = PALETTE.crystalPink): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spikes: [number, number, number, number, number][] = [
    [0, 1.2, 0, 0, 1.6], [0.5, 0.8, 0.2, -0.4, 1.0], [-0.45, 0.7, -0.1, 0.45, 0.9], [0.1, 0.6, -0.5, 0.2, 0.8],
  ];
  const c2 = new THREE.Color(color).multiplyScalar(0.7).getHex();
  spikes.forEach(([x, y, z, tilt, s], i) => {
    const g = new G.OctahedronGeometry(0.45, 0);
    parts.push(colorize(place(g, x, y, z, tilt, i, -tilt, 0.6 * s, 1.8 * s, 0.6 * s), i % 2 ? color : c2));
  });
  return mergeColored(parts);
}

export function houseGeometry(roof: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.BoxGeometry(6, 3.6, 5), 0, 1.8, 0), PALETTE.wall));
  parts.push(colorize(place(new G.BoxGeometry(6.4, 0.5, 5.4), 0, 0.25, 0), PALETTE.stone));
  // Fachwerk-Balken
  for (const x of [-2.9, 2.9]) parts.push(colorize(place(new G.BoxGeometry(0.3, 3.6, 0.3), x, 1.8, 2.52), PALETTE.woodDark));
  parts.push(colorize(place(new G.BoxGeometry(6, 0.3, 0.3), 0, 3.5, 2.52), PALETTE.woodDark));
  // Satteldach (dreiseitiges Prisma)
  const roofGeo = new G.CylinderGeometry(3.4, 3.4, 7, 3, 1);
  roofGeo.rotateZ(Math.PI / 2); // Achse entlang X
  roofGeo.rotateX(-Math.PI / 2); // Spitze nach oben
  roofGeo.scale(1, 0.75, 1);
  roofGeo.translate(0, 3.6 + 1.275, 0);
  parts.push(colorize(roofGeo, roof, 0.05));
  // Tür & Fenster
  parts.push(colorize(place(new G.BoxGeometry(1.2, 2, 0.2), 0, 1.0, 2.55), PALETTE.woodDark));
  for (const x of [-1.9, 1.9]) {
    parts.push(colorize(place(new G.BoxGeometry(1, 0.9, 0.2), x, 2.1, 2.55), 0x7fd3ff));
    parts.push(colorize(place(new G.BoxGeometry(1.25, 0.15, 0.3), x, 1.6, 2.6), PALETTE.wood));
  }
  parts.push(colorize(place(new G.BoxGeometry(0.7, 1.6, 0.7), 1.8, 5.6, -1), PALETTE.stone));
  return mergeColored(parts);
}

export function stallGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-1.6, -0.9], [1.6, -0.9], [-1.6, 0.9], [1.6, 0.9]]) {
    parts.push(colorize(place(new G.BoxGeometry(0.2, 2.6, 0.2), x, 1.3, z), PALETTE.wood));
  }
  parts.push(colorize(place(new G.BoxGeometry(3.6, 1, 1.4), 0, 0.5, 0.4), PALETTE.plank));
  for (let i = 0; i < 5; i++) {
    parts.push(colorize(place(new G.BoxGeometry(0.76, 0.12, 2.4), -1.52 + i * 0.76, 2.75, 0, 0.22, 0, 0), i % 2 ? 0xffffff : PALETTE.roofRed));
  }
  parts.push(colorize(place(new G.BoxGeometry(0.5, 0.5, 0.5), -0.8, 1.25, 0.4), 0xff8c42));
  parts.push(colorize(place(new G.IcosahedronGeometry(0.28, 0), 0.6, 1.25, 0.3), 0x8bd450));
  return mergeColored(parts);
}

export function barrelGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.CylinderGeometry(0.45, 0.4, 1.1, 8), 0, 0.55, 0), PALETTE.wood));
  for (const y of [0.2, 0.9]) parts.push(colorize(place(new G.CylinderGeometry(0.47, 0.47, 0.08, 8), 0, y, 0), 0x555a66));
  parts.push(colorize(place(new G.BoxGeometry(0.9, 0.9, 0.9), 1.0, 0.45, 0.2, 0, 0.4, 0), PALETTE.plank));
  return mergeColored(parts);
}

export function lanternGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.CylinderGeometry(0.08, 0.1, 2.6, 5), 0, 1.3, 0), PALETTE.woodDark));
  parts.push(colorize(place(new G.BoxGeometry(0.4, 0.5, 0.4), 0, 2.7, 0), 0xffe08a));
  parts.push(colorize(place(new G.ConeGeometry(0.36, 0.3, 4), 0, 3.1, 0, 0, Math.PI / 4, 0), PALETTE.woodDark));
  return mergeColored(parts);
}

export function archGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const arch = new G.TorusGeometry(6.5, 1.7, 6, 14, Math.PI);
  parts.push(colorize(arch, PALETTE.cliff, 0.15));
  for (let i = 0; i < 6; i++) {
    const a = 0.3 + (i / 5) * (Math.PI - 0.6);
    parts.push(colorize(place(new G.IcosahedronGeometry(0.9, 0), Math.cos(a) * 6.5, Math.sin(a) * 6.5 + 1.3, 0), PALETTE.grassDark, 0.2));
  }
  parts.push(colorize(place(new G.DodecahedronGeometry(2.2, 0), -6.5, 0.2, 0, 0, 0, 0, 1.2, 0.8, 1.2), PALETTE.cliff, 0.1));
  parts.push(colorize(place(new G.DodecahedronGeometry(2.2, 0), 6.5, 0.2, 0, 0, 1, 0, 1.2, 0.8, 1.2), PALETTE.cliff, 0.1));
  return mergeColored(parts);
}

export function shrineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.CylinderGeometry(5, 5.4, 0.6, 12), 0, 0.3, 0), PALETTE.stone));
  parts.push(colorize(place(new G.CylinderGeometry(3.6, 3.6, 0.3, 12), 0, 0.75, 0), 0xe6e0d4));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    parts.push(colorize(place(new G.CylinderGeometry(0.45, 0.55, 4.2, 6), Math.cos(a) * 4, 2.6, Math.sin(a) * 4), PALETTE.stone));
    parts.push(colorize(place(new G.BoxGeometry(1.3, 0.4, 1.3), Math.cos(a) * 4, 4.8, Math.sin(a) * 4), 0xe6e0d4));
  }
  return mergeColored(parts);
}

export function pillarRuinGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(colorize(place(new G.BoxGeometry(1.6, 0.5, 1.6), 0, 0.25, 0), 0x9a92a8));
  parts.push(colorize(place(new G.CylinderGeometry(0.6, 0.65, 4.5, 6), 0, 2.7, 0), 0xb3abc0, 0.1));
  parts.push(colorize(place(new G.CylinderGeometry(0.6, 0.6, 1.2, 6), 0.4, 5.3, 0, 0.3, 0, 0.35), 0xb3abc0, 0.1));
  return mergeColored(parts);
}
