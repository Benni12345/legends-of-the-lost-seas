/**
 * NPC im selben Charakterstil wie der Held. Dreht den Kopf zum Spieler, wenn er nah ist.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import type { NpcDef } from '../data/npcs';
import { angleDiff } from '../core/Random';
import { HumanoidRig } from '../models/HumanoidRig';
import type { World } from '../world/World';

export class Npc {
  readonly rig: HumanoidRig;
  readonly position = new THREE.Vector3();
  readonly interactRadius = 3.2;

  constructor(public def: NpcDef, world: World, scene: THREE.Scene) {
    this.rig = new HumanoidRig({
      skin: PALETTE.skin,
      hair: def.look.hair,
      coat: def.look.coat,
      trim: def.look.trim,
      scarf: def.look.scarf,
      pants: def.look.pants,
      boots: PALETTE.boots,
      hairStyle: def.look.hairStyle,
      scale: def.look.scale,
    });
    this.position.set(def.x, world.heightAt(def.x, def.z), def.z);
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = def.facing;
    scene.add(this.rig.root);
    world.addCollider(def.x, def.z, 0.6);
  }

  distanceTo(p: THREE.Vector3): number {
    return Math.hypot(p.x - this.position.x, p.z - this.position.z);
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    const d = this.distanceTo(playerPos);
    if (d < 9) {
      const toPlayer = Math.atan2(playerPos.x - this.position.x, playerPos.z - this.position.z);
      this.rig.lookYaw(angleDiff(this.def.facing, toPlayer), dt);
    } else {
      this.rig.lookYaw(0, dt);
    }
    this.rig.root.visible = d < 80;
    if (d < 60) this.rig.animate(dt, { speed: 0, grounded: true, swimming: false, action: 'none', actionT: 0, combo: 0 });
  }
}
