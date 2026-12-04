/**
 * Effekte: GPU-Partikel (1 Draw Call für alle Partikel) + kurzlebige Effekt-Meshes
 * (Ringe, Blitze, Kugeln, Boden-Telegraphen). Partikelzahl ist begrenzt (Performance).
 */
import * as THREE from 'three';

const pVert = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const pFrag = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5 || vAlpha <= 0.0) discard;
    float a = smoothstep(0.5, 0.15, d) * vAlpha;
    vec3 col = mix(vColor, vec3(1.0), smoothstep(0.25, 0.0, d) * 0.6);
    gl_FragColor = vec4(col * a, a);
  }
`;

export interface BurstOptions {
  count: number;
  colors: number[];
  speed?: number;
  size?: number;
  life?: number;
  gravity?: number;
  up?: number;
  spread?: number;
  drag?: number;
}

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

class ParticleSystem {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private baseSize: Float32Array;
  private alpha: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private next = 0;
  private material: THREE.ShaderMaterial;
  private geo: THREE.BufferGeometry;

  constructor(private capacity: number) {
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.baseSize = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: pVert,
      fragmentShader: pFrag,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setScale(viewportHeight: number, fovDeg: number): void {
    this.material.uniforms.uScale.value = viewportHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, size: number, life: number, gravity: number, drag: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    const [r, g, b] = hexToRgb(color);
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.baseSize[i] = size;
    this.size[i] = size;
    this.alpha[i] = 1;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = gravity;
    this.drag[i] = drag;
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.min(1, t * 2);
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * t);
    }
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) {
      (this.geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

interface ActiveEffect {
  obj: THREE.Object3D;
  age: number;
  life: number;
  tick: (t: number, dt: number) => void;
  onEnd?: () => void;
  materials: THREE.Material[];
}

export interface Telegraph {
  /** 0..1 Fortschritt */
  progress: number;
  cancel(): void;
}

export class VFX {
  private particles: ParticleSystem;
  private effects: ActiveEffect[] = [];
  private ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
  private discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private sphereGeo = new THREE.IcosahedronGeometry(1, 2);
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private shardGeo = new THREE.OctahedronGeometry(1, 0);
  /** Qualitätsfaktor für Partikelanzahl (Low-Quality = 0.5) */
  density = 1;

  constructor(private scene: THREE.Scene, capacity = 900) {
    this.particles = new ParticleSystem(capacity);
    scene.add(this.particles.points);
  }

  setViewport(height: number, fov: number): void {
    this.particles.setScale(height, fov);
  }

  private addMat(color: number, opacity = 1, additive = true): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
    });
  }

  private add(obj: THREE.Object3D, life: number, materials: THREE.Material[], tick: ActiveEffect['tick'], onEnd?: () => void): void {
    this.scene.add(obj);
    this.effects.push({ obj, age: 0, life, tick, materials, onEnd });
  }

  burst(at: THREE.Vector3, o: BurstOptions): void {
    const n = Math.max(1, Math.round(o.count * this.density));
    const speed = o.speed ?? 6;
    const spread = o.spread ?? 1;
    for (let i = 0; i < n; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.4 + Math.random() * 0.6);
      const vx = Math.sin(phi) * Math.cos(theta) * s * spread;
      const vy = Math.abs(Math.cos(phi)) * s * 0.6 + (o.up ?? 2);
      const vz = Math.sin(phi) * Math.sin(theta) * s * spread;
      const color = o.colors[i % o.colors.length];
      this.particles.spawn(at.x, at.y, at.z, vx, vy, vz, color, (o.size ?? 0.5) * (0.6 + Math.random() * 0.8),
        (o.life ?? 0.6) * (0.6 + Math.random() * 0.6), o.gravity ?? 6, o.drag ?? 2.5);
    }
  }

  /** Einzelnes Partikel (z. B. Spur eines Projektils) */
  trail(at: THREE.Vector3, color: number, size = 0.5, life = 0.35): void {
    if (Math.random() > this.density) return;
    this.particles.spawn(at.x + (Math.random() - 0.5) * 0.2, at.y + (Math.random() - 0.5) * 0.2, at.z + (Math.random() - 0.5) * 0.2,
      (Math.random() - 0.5) * 1.2, Math.random() * 1.2, (Math.random() - 0.5) * 1.2, color, size, life, -1, 2);
  }

  ring(at: THREE.Vector3, color: number, fromR: number, toR: number, life = 0.45, y = 0.15): void {
    const mat = this.addMat(color, 0.9);
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(at.x, at.y + y, at.z);
    this.add(m, life, [mat], (t) => {
      const r = fromR + (toR - fromR) * (1 - Math.pow(1 - t, 3));
      m.scale.setScalar(r);
      mat.opacity = 0.9 * (1 - t);
    });
  }

  sphere(at: THREE.Vector3, color: number, radius: number, life = 0.3): void {
    const mat = this.addMat(color, 0.8);
    const m = new THREE.Mesh(this.sphereGeo, mat);
    m.position.copy(at);
    this.add(m, life, [mat], (t) => {
      m.scale.setScalar(radius * (0.4 + t * 0.8));
      mat.opacity = 0.8 * (1 - t);
    });
  }

  /** Gezackter Blitz zwischen zwei Punkten */
  bolt(from: THREE.Vector3, to: THREE.Vector3, color: number, life = 0.25, width = 0.18): void {
    const group = new THREE.Group();
    const mat = this.addMat(color, 1);
    const coreMat = this.addMat(0xffffff, 1);
    const segs = 7;
    let prev = from.clone();
    const dir = new THREE.Vector3();
    for (let i = 1; i <= segs; i++) {
      const p = from.clone().lerp(to, i / segs);
      if (i < segs) p.add(new THREE.Vector3((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.1));
      dir.subVectors(p, prev);
      const len = dir.length();
      for (const [m, w] of [[mat, width], [coreMat, width * 0.4]] as [THREE.Material, number][]) {
        const seg = new THREE.Mesh(this.boxGeo, m);
        seg.scale.set(w, w, len);
        seg.position.copy(prev).addScaledVector(dir, 0.5);
        seg.lookAt(p);
        group.add(seg);
      }
      prev = p;
    }
    this.add(group, life, [mat, coreMat], (t) => {
      mat.opacity = 1 - t;
      coreMat.opacity = 1 - t;
    });
  }

  /** Eis- oder Kristallsplitter, die aus dem Boden brechen */
  shards(at: THREE.Vector3, color: number, count: number, radius: number, life = 0.9): void {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const items: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.shardGeo, mat);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const r = radius * (0.35 + Math.random() * 0.65);
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.rotation.set((Math.random() - 0.5) * 0.6, a, (Math.random() - 0.5) * 0.6);
      m.userData.h = 0.8 + Math.random() * 1.2;
      group.add(m);
      items.push(m);
    }
    group.position.copy(at);
    this.add(group, life, [mat], (t) => {
      const grow = Math.min(1, t * 6);
      const fade = t > 0.7 ? (1 - t) / 0.3 : 1;
      for (const m of items) m.scale.set(0.35 * grow, m.userData.h * grow * fade, 0.35 * grow);
      mat.opacity = 0.95 * fade;
    });
  }

  /** Roter Kreis am Boden, der sich füllt: sichtbare Angriffsvorbereitung */
  telegraph(at: THREE.Vector3, radius: number, duration: number, color: number): Telegraph {
    const group = new THREE.Group();
    const edgeMat = this.addMat(color, 0.9, false);
    const fillMat = this.addMat(color, 0.35, false);
    const edge = new THREE.Mesh(this.ringGeo, edgeMat);
    edge.scale.setScalar(radius);
    const fill = new THREE.Mesh(this.discGeo, fillMat);
    group.add(edge, fill);
    group.position.set(at.x, at.y + 0.12, at.z);
    group.renderOrder = 3;
    const handle: Telegraph = {
      progress: 0,
      cancel: () => {
        handle.progress = -1;
        group.visible = false;
      },
    };
    this.add(group, duration, [edgeMat, fillMat], (t) => {
      if (handle.progress < 0) return;
      handle.progress = t;
      fill.scale.setScalar(Math.max(0.01, radius * t));
      edgeMat.opacity = 0.6 + Math.sin(t * 30) * 0.3;
    });
    return handle;
  }

  /** Projektil-Kern (vom Kampfsystem bewegt, hier nur erzeugt/entfernt) */
  createOrb(color: number, radius: number): THREE.Mesh {
    const mat = this.addMat(color, 0.95);
    const m = new THREE.Mesh(this.sphereGeo, mat);
    m.scale.setScalar(radius);
    this.scene.add(m);
    return m;
  }

  createShard(color: number, length: number): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({ color });
    const m = new THREE.Mesh(this.shardGeo, mat);
    m.scale.set(0.18, 0.18, length);
    this.scene.add(m);
    return m;
  }

  removeObject(m: THREE.Mesh): void {
    this.scene.remove(m);
    (m.material as THREE.Material).dispose();
  }

  levelUp(at: THREE.Vector3): void {
    this.ring(at, 0xffc94a, 0.5, 6, 0.8);
    this.ring(at, 0xffffff, 0.3, 4, 0.6, 0.6);
    const p = at.clone();
    p.y += 1;
    this.burst(p, { count: 50, colors: [0xffc94a, 0xffffff, 0xfff27a], speed: 7, up: 6, gravity: -2, life: 1.2, size: 0.55 });
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const t = Math.min(1, e.age / e.life);
      e.tick(t, dt);
      if (e.age >= e.life) {
        this.scene.remove(e.obj);
        for (const m of e.materials) m.dispose();
        e.onEnd?.();
        this.effects.splice(i, 1);
      }
    }
  }
}
