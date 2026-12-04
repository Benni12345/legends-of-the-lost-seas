/**
 * Spielfigur: Bewegung (Laufen, Sprinten, Springen, Fallen, Schwimmen, Ausweichen),
 * Lebenspunkte/Energie, Tod und Respawn, Animation.
 * Angriffe: PlayerCombat. Kräfte: AbilitySystem.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { BASE_STATS, COMBAT, MOVEMENT, armorMultiplier } from '../config/balance';
import type { EventBus } from '../core/EventBus';
import type { InputManager } from '../core/InputManager';
import { angleDiff, damp } from '../core/Random';
import type { DamageInfo, Damageable } from '../combat/CombatSystem';
import type { Inventory } from '../inventory/Inventory';
import { HumanoidRig, type RigAction } from '../models/HumanoidRig';
import type { AudioManager } from '../audio/AudioManager';
import type { CameraRig } from '../render/CameraRig';
import type { VFX } from '../render/VFX';
import { Water, WATER_LEVEL } from '../render/Water';
import type { World } from '../world/World';
import type { PlayerStats } from './PlayerStats';

export class Player implements Damageable {
  readonly team = 'player' as const;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly radius = 0.45;
  readonly height = 2.1;
  readonly rig: HumanoidRig;
  yaw = 0;
  grounded = true;
  swimming = false;
  dead = false;
  onBoat = false;

  action: RigAction = 'none';
  private actionTime = 0;
  private actionDuration = 0;
  private actionLocksMove = false;
  private coyote = 0;
  private dodgeTime = 0;
  private dodgeCooldown = 0;
  private dodgeDir = new THREE.Vector3();
  private iframes = 0;
  private flash = 0;
  private lastDamageTime = -100;
  private time = 0;
  private deadTime = 0;
  /** Dash-Fähigkeit (Blitzschritt) */
  private dashVel = new THREE.Vector3();
  private dashTime = 0;
  private tmpF = new THREE.Vector3();
  private tmpR = new THREE.Vector3();

  constructor(
    public stats: PlayerStats,
    public inv: Inventory,
    private world: World,
    private bus: EventBus,
    private audio: AudioManager,
    private vfx: VFX,
    scene: THREE.Scene,
  ) {
    this.rig = new HumanoidRig({
      skin: PALETTE.skin, hair: PALETTE.hair, coat: PALETTE.heroCoat, trim: PALETTE.heroCoatTrim,
      scarf: PALETTE.heroScarf, pants: PALETTE.heroPants, boots: PALETTE.boots, hairStyle: 'spiky', scale: 1,
    });
    scene.add(this.rig.root);
    this.refreshWeapon();
  }

  refreshWeapon(): void {
    const w = this.inv.weapon.weapon!;
    this.rig.setWeapon(w.type, w.color);
  }

  isAlive(): boolean {
    return !this.dead;
  }

  get isBusy(): boolean {
    return this.action !== 'none' && this.action !== 'hurt';
  }

  get canAct(): boolean {
    return !this.dead && !this.onBoat && this.dodgeTime <= 0 && this.dashTime <= 0;
  }

  get inCombat(): boolean {
    return this.time - this.lastDamageTime < BASE_STATS.outOfCombatDelay;
  }

  facing(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  faceDirection(dir: THREE.Vector3): void {
    if (dir.x * dir.x + dir.z * dir.z > 1e-4) this.yaw = Math.atan2(dir.x, dir.z);
  }

  startAction(a: RigAction, duration: number, locksMove: boolean): void {
    this.action = a;
    this.actionTime = 0;
    this.actionDuration = duration;
    this.actionLocksMove = locksMove;
  }

  /** Für Blitzschritt: kurzer, schneller Sprint mit Unverwundbarkeit */
  dash(dir: THREE.Vector3, distance: number, duration: number): void {
    this.dashVel.copy(dir).setY(0).normalize().multiplyScalar(distance / duration);
    this.dashTime = duration;
    this.iframes = Math.max(this.iframes, duration + 0.05);
    this.faceDirection(dir);
    this.startAction('dash', duration, true);
  }

  takeDamage(info: DamageInfo): number {
    if (this.dead || this.iframes > 0) return 0;
    const dealt = Math.max(1, Math.round(info.amount * armorMultiplier(this.stats.armor)));
    this.stats.hp = Math.max(0, this.stats.hp - dealt);
    this.flash = 1;
    this.lastDamageTime = this.time;
    this.iframes = 0.25;
    if (info.knockback && info.from && !this.onBoat) {
      const k = new THREE.Vector3(this.position.x - info.from.x, 0, this.position.z - info.from.z);
      if (k.lengthSq() > 1e-4) {
        k.normalize().multiplyScalar(info.knockback * 7);
        this.velocity.x += k.x;
        this.velocity.z += k.z;
        if (info.knockback >= 1 && this.grounded) this.velocity.y = 4;
      }
    }
    this.audio.play('hurt');
    this.bus.emit('playerDamaged', { amount: dealt });
    if (this.stats.hp <= 0) this.die();
    else if (!this.isBusy) this.startAction('hurt', 0.3, false);
    return dealt;
  }

  heal(amount: number): void {
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
  }

  private die(): void {
    this.dead = true;
    this.deadTime = 0;
    this.startAction('dead', 999, true);
    this.audio.play('death');
    this.bus.emit('playerDied', {});
  }

  respawn(at: THREE.Vector3): void {
    this.dead = false;
    this.stats.hp = this.stats.maxHp;
    this.stats.energy = this.stats.maxEnergy;
    this.position.copy(at);
    this.velocity.set(0, 0, 0);
    this.action = 'none';
    this.iframes = 2;
    this.vfx.ring(this.position, PALETTE.heroCoatTrim, 0.5, 3, 0.6);
    this.bus.emit('playerRespawned', {});
  }

  teleport(at: THREE.Vector3): void {
    this.position.copy(at);
    this.velocity.set(0, 0, 0);
  }

  update(dt: number, input: InputManager, cam: CameraRig): void {
    this.time += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 5);
    if (this.iframes > 0) this.iframes -= dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;

    // Regeneration
    const s = this.stats;
    if (!this.dead) {
      s.energy = Math.min(s.maxEnergy, s.energy + BASE_STATS.energyRegen * dt);
      if (!this.inCombat) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * BASE_STATS.hpRegenOutOfCombat * dt);
    }

    // Aktions-Timer
    if (this.action !== 'none') {
      this.actionTime += dt;
      if (this.action !== 'dead' && this.actionTime >= this.actionDuration) {
        this.action = 'none';
        this.actionLocksMove = false;
      }
    }

    if (this.onBoat) {
      this.animate(dt, 0);
      return;
    }

    if (this.dead) {
      this.deadTime += dt;
      this.applyPhysics(dt, new THREE.Vector3());
      this.animate(dt, 0);
      return;
    }

    // Wunschrichtung relativ zur Kamera
    const mv = input.getMove();
    const f = cam.forward(this.tmpF);
    const r = cam.right(this.tmpR);
    const wish = new THREE.Vector3().addScaledVector(f, mv.y).addScaledVector(r, mv.x);
    const wishLen = Math.min(1, wish.length());
    if (wishLen > 0.01) wish.normalize();

    // Ausweichen
    if (input.wasPressed('dodge') && this.dodgeCooldown <= 0 && this.dashTime <= 0 && !this.swimming) {
      if (s.energy >= COMBAT.dodgeEnergy) {
        s.energy -= COMBAT.dodgeEnergy;
        this.dodgeDir.copy(wishLen > 0.1 ? wish : this.facing());
        this.dodgeTime = COMBAT.dodgeDuration;
        this.dodgeCooldown = COMBAT.dodgeCooldown;
        this.iframes = Math.max(this.iframes, COMBAT.dodgeIFrames);
        this.faceDirection(this.dodgeDir);
        this.startAction('dodge', COMBAT.dodgeDuration, true);
        this.audio.play('dodge');
      } else {
        this.audio.play('error', 0.5);
      }
    }

    let speed = this.swimming ? MOVEMENT.swimSpeed : input.isDown('sprint') ? MOVEMENT.sprintSpeed : MOVEMENT.walkSpeed;
    if (this.actionLocksMove) speed *= this.action === 'attack' ? 0.25 : 0.05;
    const target = wish.multiplyScalar(speed * wishLen);

    if (this.dodgeTime > 0) {
      this.dodgeTime -= dt;
      target.copy(this.dodgeDir).multiplyScalar(COMBAT.dodgeSpeed);
      this.velocity.x = target.x;
      this.velocity.z = target.z;
    } else if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.velocity.x = this.dashVel.x;
      this.velocity.z = this.dashVel.z;
    } else {
      const accel = this.grounded || this.swimming ? 14 : 4;
      this.velocity.x = damp(this.velocity.x, target.x, accel, dt);
      this.velocity.z = damp(this.velocity.z, target.z, accel, dt);
      if (wishLen > 0.1 && !this.actionLocksMove) {
        const targetYaw = Math.atan2(target.x, target.z);
        this.yaw += angleDiff(this.yaw, targetYaw) * Math.min(1, MOVEMENT.turnSpeed * dt);
      }
    }

    // Springen (mit Coyote-Time)
    if (this.grounded) this.coyote = MOVEMENT.coyoteTime;
    else this.coyote -= dt;
    if (input.wasPressed('jump') && !this.actionLocksMove) {
      if (this.swimming) {
        this.velocity.y = MOVEMENT.jumpSpeed * 0.6;
      } else if (this.coyote > 0) {
        this.velocity.y = MOVEMENT.jumpSpeed;
        this.coyote = 0;
        this.grounded = false;
        this.audio.play('jump');
      }
    }

    this.applyPhysics(dt, target);
    const horiz = Math.hypot(this.velocity.x, this.velocity.z);
    this.animate(dt, horiz / MOVEMENT.walkSpeed);
  }

  private applyPhysics(dt: number, _target: THREE.Vector3): void {
    const prevX = this.position.x;
    const prevZ = this.position.z;
    const prevY = this.position.y;

    if (!this.grounded && !this.swimming) this.velocity.y -= MOVEMENT.gravity * dt;
    this.position.addScaledVector(this.velocity, dt);
    this.world.resolveCollision(this.position, this.radius);
    this.world.clampToSea(this.position);

    let ground = this.world.heightAt(this.position.x, this.position.z);
    // zu steile Wände blockieren
    const run = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    if (this.grounded && run > 1e-4 && ground - prevY > Math.max(0.35, run * 1.6)) {
      this.position.x = prevX;
      this.position.z = prevZ;
      ground = this.world.heightAt(prevX, prevZ);
    }

    const waveY = WATER_LEVEL + Water.waveHeight(this.position.x, this.position.z, this.time) * 0.6;
    const swimY = waveY - 0.35;
    const wasSwimming = this.swimming;
    if (ground < swimY - 1.0 && this.position.y <= swimY + 0.05) {
      // tiefes Wasser: schwimmen
      this.swimming = true;
      this.grounded = false;
      if (this.velocity.y <= 0) {
        this.position.y = damp(this.position.y, swimY, 10, dt);
        this.velocity.y = 0;
      }
      if (!wasSwimming) {
        this.audio.play('splash');
        this.vfx.burst(this.position.clone().setY(WATER_LEVEL), { count: 14, colors: [0xffffff, PALETTE.oceanShallow], speed: 4, up: 4, size: 0.5 });
      }
    } else {
      this.swimming = false;
      if (this.position.y <= ground) {
        if (!this.grounded && this.velocity.y < -14) this.vfx.ring(this.position.clone().setY(ground), 0xffffff, 0.3, 1.6, 0.3);
        this.position.y = ground;
        this.velocity.y = 0;
        this.grounded = true;
      } else if (this.grounded && this.position.y - ground < 0.5 && this.velocity.y <= 0) {
        // bergab am Boden bleiben
        this.position.y = ground;
      } else {
        this.grounded = false;
      }
    }
    if (this.position.y < -30) this.position.y = ground;
  }

  private animate(dt: number, speed: number): void {
    const show = this.dead ? 1 : this.iframes > 0 && this.action !== 'dodge' && this.action !== 'dash' ? 0.5 + 0.5 * Math.sin(this.time * 40) : 1;
    this.rig.setFlash(this.flash * 0.8 + (show < 1 ? 0.15 : 0), this.flash > 0 ? 0xff4d6d : 0xffffff);
    this.rig.animate(dt, {
      speed: this.onBoat ? 0 : speed,
      grounded: this.grounded || this.onBoat,
      swimming: this.swimming,
      action: this.action,
      actionT: this.action === 'dead' ? this.deadTime : Math.min(1, this.actionTime / Math.max(0.001, this.actionDuration)),
      combo: this.comboForAnim,
    });
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
  }

  /** wird von PlayerCombat gesetzt */
  comboForAnim = 0;
}
