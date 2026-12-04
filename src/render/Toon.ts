/**
 * Anime-Toon-Look: 3-stufige Schattierung, Outlines (Inverted Hull), Vertex-Farben.
 * Gemeinsame Materialien = weniger Shader-Wechsel und Draw Calls.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from '../config/art';

let gradientMap: THREE.DataTexture | null = null;

/** 3 harte Lichtstufen für den Cel-Shading-Look */
export function getGradientMap(): THREE.DataTexture {
  if (!gradientMap) {
    const data = new Uint8Array([90, 175, 255]);
    gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

const toonCache = new Map<string, THREE.MeshToonMaterial>();

/** Geteiltes Toon-Material (für statische Welt). Nicht verändern! */
export function sharedToon(color: number, opts: { vertexColors?: boolean; emissive?: number } = {}): THREE.MeshToonMaterial {
  const key = `${color}|${opts.vertexColors ? 1 : 0}|${opts.emissive ?? 0}`;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: getGradientMap(),
      vertexColors: !!opts.vertexColors,
      emissive: opts.emissive ?? 0x000000,
    });
    toonCache.set(key, m);
  }
  return m;
}

/** Eigenes Toon-Material (für Figuren, die aufblitzen können). */
export function toon(color: number, emissive = 0x000000): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: getGradientMap(), emissive });
}

/** Leuchtendes, unbeleuchtetes Material (Kristalle, Augen) */
export function glow(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color });
}

let outlineMat: THREE.MeshBasicMaterial | null = null;

/** Outline-Material: Vertices entlang der Normalen nach außen schieben, Rückseiten rendern. */
export function getOutlineMaterial(): THREE.MeshBasicMaterial {
  if (!outlineMat) {
    outlineMat = new THREE.MeshBasicMaterial({ color: PALETTE.outline, side: THREE.BackSide });
    outlineMat.onBeforeCompile = (shader: { vertexShader: string }) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 transformed = vec3( position ) + normalize( normal ) * 0.035;',
      );
    };
    outlineMat.customProgramCacheKey = () => 'toon-outline';
  }
  return outlineMat;
}

/** Fügt allen Meshes einer Gruppe eine Outline hinzu (nicht für Glow-Meshes). */
export function addOutlines(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.userData.noOutline) meshes.push(m);
  });
  const mat = getOutlineMaterial();
  for (const m of meshes) {
    const o = new THREE.Mesh(m.geometry, mat);
    o.userData.noOutline = true;
    o.userData.isOutline = true;
    o.castShadow = false;
    o.receiveShadow = false;
    m.add(o);
  }
}

/** Färbt eine Geometrie per Vertex-Farbe ein und macht sie mergebar. */
export function colorize(geo: THREE.BufferGeometry, color: number, jitter = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i += 3) {
    // Pro Dreieck leichte Variation -> lebendigere Flächen
    const j = jitter ? 1 + (Math.random() - 0.5) * jitter : 1;
    for (let k = 0; k < 3 && i + k < count; k++) {
      colors[(i + k) * 3] = c.r * j;
      colors[(i + k) * 3 + 1] = c.g * j;
      colors[(i + k) * 3 + 2] = c.b * j;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Transformiert eine Geometrie (Position, Rotation, Skalierung). */
export function place(
  geo: THREE.BufferGeometry,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
  sx = 1, sy = sx, sz = sx,
): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  geo.applyMatrix4(m);
  return geo;
}

/** Fügt eingefärbte Geometrien zu einer zusammen (1 Draw Call). */
export function mergeColored(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('mergeGeometries fehlgeschlagen');
  merged.computeVertexNormals();
  return merged;
}
