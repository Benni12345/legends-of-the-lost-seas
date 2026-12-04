/**
 * Himmel mit Farbverlauf + Sonne und stilisierte Wolken (1 Draw Call).
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { mulberry32 } from '../core/Random';
import { colorize, getGradientMap, mergeColored, place } from './Toon';

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFrag = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = h > 0.0
      ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.6, h), 0.8))
      : mix(uHorizon, uBottom, smoothstep(0.0, -0.15, h));
    float sun = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * (smoothstep(0.9975, 0.999, sun) * 1.2 + pow(sun, 64.0) * 0.35);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export class Sky {
  readonly group = new THREE.Group();
  private clouds: THREE.Mesh;

  constructor(sunDir: THREE.Vector3) {
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.skyTop) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uBottom: { value: new THREE.Color(PALETTE.oceanDeep) },
        uSunDir: { value: sunDir.clone().normalize() },
        uSunColor: { value: new THREE.Color(PALETTE.sun) },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this.group.add(dome);

    // Wolken: Gruppen aus Ikosaedern, zu einer Geometrie zusammengeführt
    const rand = mulberry32(7);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const r = 260 + rand() * 380;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const cy = 70 + rand() * 70;
      const s = 8 + rand() * 10;
      const puffs = 4 + Math.floor(rand() * 4);
      for (let p = 0; p < puffs; p++) {
        const g = new THREE.IcosahedronGeometry(s * (0.6 + rand() * 0.5), 1);
        place(g, cx + (p - puffs / 2) * s * 0.9, cy + rand() * s * 0.4, cz + (rand() - 0.5) * s, 0, rand() * 3, 0, 1, 0.65, 1);
        parts.push(colorize(g, p % 3 === 0 ? 0xe8f2ff : 0xffffff));
      }
    }
    const cloudMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: 0x5a6a80,
      gradientMap: getGradientMap(),
      fog: false,
    });
    this.clouds = new THREE.Mesh(mergeColored(parts), cloudMat);
    this.clouds.frustumCulled = false;
    this.group.add(this.clouds);
  }

  update(dt: number, camPos: THREE.Vector3): void {
    this.group.position.set(camPos.x, 0, camPos.z);
    this.clouds.rotation.y += dt * 0.004;
  }
}
