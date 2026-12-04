/**
 * Kleines Segelboot im Spielstil (Toon + Outline). Bug zeigt nach +Z.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { addOutlines, toon } from '../render/Toon';

function hullShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-1.0 * scale, 2.6 * scale);
  s.lineTo(1.0 * scale, 2.6 * scale);
  s.quadraticCurveTo(1.45 * scale, 0.5 * scale, 1.3 * scale, -0.8 * scale);
  s.quadraticCurveTo(0.9 * scale, -2.6 * scale, 0, -3.3 * scale);
  s.quadraticCurveTo(-0.9 * scale, -2.6 * scale, -1.3 * scale, -0.8 * scale);
  s.quadraticCurveTo(-1.45 * scale, 0.5 * scale, -1.0 * scale, 2.6 * scale);
  return s;
}

export class ShipModel {
  readonly root = new THREE.Group();
  readonly sail: THREE.Mesh;

  constructor() {
    const hullGeo = new THREE.ExtrudeGeometry(hullShape(), { depth: 1.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 8 });
    hullGeo.rotateX(-Math.PI / 2);
    hullGeo.translate(0, -0.5, 0);
    const hull = new THREE.Mesh(hullGeo, toon(PALETTE.woodDark));
    hull.castShadow = true;
    this.root.add(hull);

    const trimGeo = new THREE.ExtrudeGeometry(hullShape(1.05), { depth: 0.16, bevelEnabled: false, curveSegments: 8 });
    trimGeo.rotateX(-Math.PI / 2);
    trimGeo.translate(0, 0.6, 0);
    this.root.add(new THREE.Mesh(trimGeo, toon(PALETTE.roofTeal)));

    const deckGeo = new THREE.ShapeGeometry(hullShape(0.9), 8);
    deckGeo.rotateX(-Math.PI / 2);
    deckGeo.translate(0, 0.63, 0);
    const deck = new THREE.Mesh(deckGeo, toon(PALETTE.plank));
    deck.receiveShadow = true;
    deck.userData.noOutline = true;
    this.root.add(deck);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 8), toon(PALETTE.wood));
    mast.position.set(0, 3.3, 0.4);
    mast.castShadow = true;
    this.root.add(mast);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6).rotateZ(Math.PI / 2), toon(PALETTE.wood));
    boom.position.set(0, 1.7, 0.4);
    this.root.add(boom);

    // Segel: gewölbte Fläche
    const sailGeo = new THREE.PlaneGeometry(2.6, 3.4, 8, 8);
    const sp = sailGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const y = sp.getY(i);
      sp.setZ(i, Math.cos((x / 2.6) * Math.PI) * 0.35 * (0.6 + (y + 1.7) / 6.8));
    }
    sailGeo.computeVertexNormals();
    const sailMat = toon(0xfff4dc);
    sailMat.side = THREE.DoubleSide;
    this.sail = new THREE.Mesh(sailGeo, sailMat);
    this.sail.position.set(0, 3.5, 0.55);
    this.sail.castShadow = true;
    this.root.add(this.sail);

    // Emblem: Kompassrose (eigenes Symbol des Spiels)
    const emblemMat = new THREE.MeshBasicMaterial({ color: PALETTE.roofTeal, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 24), emblemMat);
    ring.position.set(0, 3.6, 0.93);
    ring.userData.noOutline = true;
    this.root.add(ring);
    const star = new THREE.Mesh(new THREE.CircleGeometry(0.38, 4), emblemMat);
    star.position.set(0, 3.6, 0.94);
    star.userData.noOutline = true;
    this.root.add(star);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.7), toon(PALETTE.heroScarf));
    flag.position.set(0, 6.1, 0.1);
    this.root.add(flag);

    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.6), toon(PALETTE.wood));
    rudder.position.set(0, 0.0, -2.75);
    this.root.add(rudder);

    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    lantern.position.set(0.7, 1.2, -2.3);
    lantern.userData.noOutline = true;
    this.root.add(lantern);

    addOutlines(this.root);
  }
}
