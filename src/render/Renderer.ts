/**
 * Renderer, Szene, Licht, Nebel. Qualitätsstufen für Desktop und Mobile.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import type { Quality } from '../core/Settings';

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly sunDir = new THREE.Vector3(0.45, 0.8, 0.35).normalize();
  private quality: Quality = 'high';
  private resizeListeners: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);

    this.scene.background = new THREE.Color(PALETTE.skyHorizon);
    this.scene.fog = new THREE.Fog(PALETTE.fog, 140, 680);

    const hemi = new THREE.HemisphereLight(0xdff3ff, 0x7aa36a, 1.2);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(PALETTE.sun, 2.0);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -45;
    cam.right = 45;
    cam.top = 45;
    cam.bottom = -45;
    cam.near = 1;
    cam.far = 200;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(q: Quality, mobile: boolean): void {
    this.quality = q;
    const maxDpr = q === 'high' ? (mobile ? 1.5 : 2) : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    // Niedrig: keine Echtzeitschatten (größter Performance-Gewinn auf Mobilgeräten).
    // light.castShadow zu ändern ist sicher: three.js kompiliert die Shader dann automatisch neu.
    this.sun.castShadow = q === 'high';
    const size = 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }

  get currentQuality(): Quality {
    return this.quality;
  }

  onResize(cb: () => void): void {
    this.resizeListeners.push(cb);
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    for (const l of this.resizeListeners) l();
  }

  /** Schattenkamera folgt dem Fokuspunkt (Spieler/Boot). */
  followShadow(focus: THREE.Vector3): void {
    // Auf Texel-Raster runden -> kein Flimmern der Schatten
    const step = 2;
    const fx = Math.round(focus.x / step) * step;
    const fz = Math.round(focus.z / step) * step;
    this.sun.position.set(fx + this.sunDir.x * 80, this.sunDir.y * 80, fz + this.sunDir.z * 80);
    this.sun.target.position.set(fx, 0, fz);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
