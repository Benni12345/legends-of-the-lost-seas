/**
 * Stilisiertes Meer: Wellen im Vertex-Shader, Schaumlinien im Fragment-Shader.
 * Halbtransparent, damit der flache Meeresboden türkis durchscheint.
 * Die Wasserfläche folgt dem Spieler (in Rasterschritten -> kein "Schwimmen" der Wellen).
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';

export const WATER_LEVEL = 0;

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying float vWave;
  #include <fog_pars_vertex>
  float waveAt(vec2 p, float t) {
    return sin(p.x * 0.08 + t * 1.1) * 0.22
         + sin(p.y * 0.11 + t * 0.9) * 0.18
         + sin((p.x + p.y) * 0.045 + t * 0.6) * 0.28;
  }
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    float w = waveAt(world.xz, uTime);
    world.y += w;
    vWave = w;
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uFoam;
  varying vec3 vWorld;
  varying float vWave;
  #include <fog_pars_fragment>
  void main() {
    float t = clamp(vWave * 1.3 + 0.5, 0.0, 1.0);
    vec3 col = mix(uDeep, uMid, t);
    // stilisierte Schaumstreifen auf Wellenkämmen
    float band = sin(vWorld.x * 0.33 + sin(vWorld.z * 0.21 + uTime * 0.8) * 2.2 + uTime * 1.4);
    float foam = smoothstep(0.93, 1.0, band) * smoothstep(0.05, 0.35, vWave);
    // Glitzern
    float sparkle = step(0.985, sin(vWorld.x * 1.7 + uTime * 2.0) * sin(vWorld.z * 1.9 - uTime * 1.6));
    col = mix(col, uFoam, clamp(foam * 0.8 + sparkle * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(col, 0.8);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export class Water {
  readonly mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private readonly cell: number;

  constructor(size = 1400, segments = 110) {
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    this.cell = size / segments;
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(PALETTE.oceanDeep) },
          uMid: { value: new THREE.Color(PALETTE.oceanMid) },
          uFoam: { value: new THREE.Color(PALETTE.foam) },
        },
      ]),
      transparent: true,
      fog: true,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = WATER_LEVEL;
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  /** Gleiche Wellenformel wie im Shader (für Boot und schwimmenden Spieler). */
  static waveHeight(x: number, z: number, time: number): number {
    return (
      Math.sin(x * 0.08 + time * 1.1) * 0.22 +
      Math.sin(z * 0.11 + time * 0.9) * 0.18 +
      Math.sin((x + z) * 0.045 + time * 0.6) * 0.28
    );
  }

  update(time: number, followX: number, followZ: number): void {
    this.material.uniforms.uTime.value = time;
    this.mesh.position.x = Math.round(followX / this.cell) * this.cell;
    this.mesh.position.z = Math.round(followZ / this.cell) * this.cell;
  }
}
