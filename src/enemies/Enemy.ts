/**
 * Gegner mit Zustandsautomat: IDLE -> PATROL -> CHASE -> ATTACK -> RETURN -> DEAD.
 * Angriffe haben eine sichtbare Ausholphase (Telegraph), damit der Spieler ausweichen kann.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { COMBAT, armorMultiplier } from '../config/balance';
import { angleDiff, damp } from '../core/Random';
import type { EnemyDef } from '../data/enemies';
import { GolemModel, type GolemPose } from '../models/GolemModel';
import type { CombatSystem, DamageInfo, Damageable } from '../combat/CombatSystem';
import type { VFX, Telegraph } from '../render/VFX';
import type { World } from '../world/World';
import type { AudioManager } from '../audio/AudioManager';
import type { CameraRig } from '../render/CameraRig';

export type EnemyState = 'IDLE' | 'PATROL' | 'CHASE' | 'ATTACK' | 'RETURN' | 'DEAD';

export interface EnemyContext {
  world: World;
  vfx: VFX;
  combat: CombatSystem;
  audio: AudioManager;
  cameraRig: CameraRig;
  scene: THREE.Scene;
  /** wird beim Tod aufgerufen (Belohnungen, Quests) */
  onDeath: (e: Enemy) => void;
}

export class Enemy implements Damageable {
  readonly team = 'enemy' as const;
  readonly position = new THREE.Vector3();
  readonly radius: number;
  readonly height: number;
  readonly model: GolemModel;
  readonly home: THREE.Vector3;
  hp: number;
  maxHp: number;
  state: EnemyState = 'IDLE';
  yaw = Math.random() * Math.PI * 2;
  /** zuletzt Schaden erhalten (für Lebensbalken-Anzeige) */
  lastHitTime = -100;
  protected target: Damageable | null = null;
  protected stateTime = 0;
  protected attackCooldown = 0;
  protected attackPhase: 'windup' | 'recover' = 'windup';
  protected telegraph: Telegraph | null = null;
  protected patrolTarget = new THREE.Vector3();
  protected idleTimer = 1 + Math.random() * 2;
  protected flash = 0;
  protected slowTimer = 0;
  protected slowAmount = 0;
  protected knock = new THREE.Vector3();
  protected hitstun = 0;
  protected respawnTimer = 0;
  protected pose: GolemPose = 'idle';
  protected poseT = 0;
  protected time = 0;

  constructor(public def: EnemyDef, home: THREE.Vector3, protected ctx: EnemyContext) {
    this.home = home.clone();
    this.maxHp = def.hp;
    this.hp = def.hp;
    this.radius = 0.75 * def.scale;
    this.height = 2.2 * def.scale;
    this.model = new GolemModel(def.colors, def.scale, !!def.boss);
    this.position.copy(home);
    this.position.y = ctx.world.heightAt(home.x, home.z);
    ctx.scene.add(this.model.root);
    this.syncModel();
  }

  get name(): string {
    return this.def.name;
  }

  isAlive(): boolean {
    return this.state !== 'DEAD';
  }

  get speedMul(): number {
    return this.slowTimer > 0 ? 1 - this.slowAmount : 1;
  }

  setTarget(t: Damageable): void {
    this.target = t;
  }

  takeDamage(info: DamageInfo): number {
    if (this.state === 'DEAD') return 0;
    const dealt = Math.max(1, Math.round(info.amount * armorMultiplier(this.def.defense * 2)));
    this.hp -= dealt;
    this.flash = 1;
    this.lastHitTime = this.time;
    if (info.slow) {
      this.slowAmount = Math.max(this.slowAmount, info.slow.amount);
      this.slowTimer = Math.max(this.slowTimer, info.slow.duration);
    }
    if (info.knockback && info.from && !this.def.boss) {
      this.knock.set(this.position.x - info.from.x, 0, this.position.z - info.from.z);
      if (this.knock.lengthSq() > 1e-4) this.knock.normalize().multiplyScalar(info.knockback * 6);
      if (info.knockback >= 1 && this.state === 'ATTACK' && this.attackPhase === 'windup') {
        this.cancelAttack();
        this.hitstun = 0.35;
      }
    }
    if (this.state === 'IDLE' || this.state === 'PATROL') this.setState('CHASE');
    if (this.hp <= 0) this.die();
    return dealt;
  }

  protected die(): void {
    this.hp = 0;
    this.cancelAttack();
    this.setState('DEAD');
    this.respawnTimer = this.def.respawn;
    const c = this.position.clone();
    c.y += this.height * 0.5;
    this.ctx.vfx.burst(c, { count: 24, colors: [this.def.colors.crystal, this.def.colors.body, 0xffffff], speed: 7, up: 4, life: 0.8, size: 0.6 });
    this.ctx.onDeath(this);
  }

  protected setState(s: EnemyState): void {
    this.state = s;
    this.stateTime = 0;
  }

  protected cancelAttack(): void {
    this.telegraph?.cancel();
    this.telegraph = null;
    this.model.setCrystalIntensity(0);
  }

  protected respawn(): void {
    this.hp = this.maxHp;
    this.position.copy(this.home);
    this.position.y = this.ctx.world.heightAt(this.home.x, this.home.z);
    this.model.root.visible = true;
    this.model.root.scale.setScalar(this.def.scale);
    this.setState('IDLE');
    this.ctx.vfx.ring(this.position, this.def.colors.crystal, 0.5, 3, 0.6);
  }

  protected distTo(p: THREE.Vector3): number {
    return Math.hypot(p.x - this.position.x, p.z - this.position.z);
  }

  protected faceTowards(p: THREE.Vector3, dt: number, speed = 8): void {
    const target = Math.atan2(p.x - this.position.x, p.z - this.position.z);
    this.yaw += angleDiff(this.yaw, target) * Math.min(1, speed * dt);
  }

  protected moveTowards(p: THREE.Vector3, speed: number, dt: number): boolean {
    const dx = p.x - this.position.x;
    const dz = p.z - this.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) return true;
    const step = Math.min(d, speed * this.speedMul * dt);
    const nx = this.position.x + (dx / d) * step;
    const nz = this.position.z + (dz / d) * step;
    // Gegner gehen nicht ins tiefe Wasser
    if (this.ctx.world.heightAt(nx, nz) > -0.4) {
      this.position.x = nx;
      this.position.z = nz;
    }
    this.faceTowards(p, dt);
    this.pose = 'walk';
    return false;
  }

  update(dt: number): void {
    this.time += dt;
    this.stateTime += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 6);
    if (this.slowTimer > 0) this.slowTimer -= dt;
    else this.slowAmount = 0;
    this.attackCooldown -= dt;
    this.pose = 'idle';

    if (this.state === 'DEAD') {
      this.poseT = this.stateTime;
      this.model.animate(dt, 'dead', 0, Math.min(1, this.stateTime));
      if (this.stateTime > 1.4) {
        const s = Math.max(0.001, 1 - (this.stateTime - 1.4) * 2);
        this.model.root.scale.setScalar(this.def.scale * s);
        if (s <= 0.01) this.model.root.visible = false;
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.respawn();
      this.syncModel();
      return;
    }

    // Rückstoß
    if (this.knock.lengthSq() > 0.01) {
      const nx = this.position.x + this.knock.x * dt;
      const nz = this.position.z + this.knock.z * dt;
      if (this.ctx.world.heightAt(nx, nz) > -0.4) {
        this.position.x = nx;
        this.position.z = nz;
      }
      this.knock.multiplyScalar(Math.max(0, 1 - dt * 10));
    }

    if (this.hitstun > 0) {
      this.hitstun -= dt;
    } else {
      this.think(dt);
    }

    this.ctx.world.resolveCollision(this.position, this.radius * 0.8);
    const ground = this.ctx.world.heightAt(this.position.x, this.position.z);
    this.position.y = damp(this.position.y, Math.max(ground, -0.5), 20, dt);
    this.model.setFlash(this.flash * 0.9, this.slowTimer > 0 ? PALETTE.frostMid : 0xffffff);
    if (this.slowTimer > 0 && this.flash <= 0) this.model.setFlash(0.35, PALETTE.frostMid);
    const pose = this.pose as GolemPose;
    this.model.animate(dt, pose, pose === 'walk' ? this.speedMul : 0, this.poseT);
    this.syncModel();
  }

  protected think(dt: number): void {
    const t = this.target;
    const playerNear = t && t.isAlive() ? this.distTo(t.position) : Infinity;
    const fromHome = this.distTo(this.home);

    switch (this.state) {
      case 'IDLE':
        this.idleTimer -= dt;
        if (playerNear < this.def.aggroRange) this.setState('CHASE');
        else if (this.idleTimer <= 0) {
          const a = Math.random() * Math.PI * 2;
          const r = 2 + Math.random() * 5;
          this.patrolTarget.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.setState('PATROL');
        }
        break;
      case 'PATROL':
        if (playerNear < this.def.aggroRange) this.setState('CHASE');
        else if (this.moveTowards(this.patrolTarget, this.def.speed * 0.45, dt) || this.stateTime > 6) {
          this.idleTimer = 2 + Math.random() * 3;
          this.setState('IDLE');
        }
        break;
      case 'CHASE':
        if (!t || !t.isAlive() || fromHome > this.def.leashRange) {
          this.setState('RETURN');
          break;
        }
        if (playerNear <= this.def.attackRange + t.radius) {
          this.faceTowards(t.position, dt);
          if (this.attackCooldown <= 0) this.beginAttack();
        } else {
          this.moveTowards(t.position, this.def.speed, dt);
        }
        break;
      case 'ATTACK':
        this.updateAttack(dt);
        break;
      case 'RETURN':
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4 * dt);
        if (this.moveTowards(this.home, this.def.speed * 1.3, dt)) {
          this.hp = this.maxHp;
          this.setState('IDLE');
        }
        break;
    }
  }

  protected beginAttack(): void {
    this.setState('ATTACK');
    this.attackPhase = 'windup';
    this.model.setCrystalIntensity(0);
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const at = this.position.clone().addScaledVector(fwd, this.def.attackRange * 0.6);
    at.y = this.ctx.world.heightAt(at.x, at.z);
    this.telegraph = this.ctx.vfx.telegraph(at, this.def.attackRange * 0.75, this.def.attackWindup, PALETTE.danger);
  }

  /** Standard-Nahkampfangriff. Der Boss überschreibt das. */
  protected updateAttack(dt: number): void {
    const t = this.target;
    if (this.attackPhase === 'windup') {
      this.pose = 'windup';
      this.poseT = this.stateTime / this.def.attackWindup;
      this.model.setCrystalIntensity(this.poseT);
      if (t && this.poseT < 0.6) this.faceTowards(t.position, dt, 4);
      if (this.stateTime >= this.def.attackWindup) {
        this.strike();
        this.attackPhase = 'recover';
        this.stateTime = 0;
      }
    } else {
      this.pose = 'strike';
      if (this.stateTime > 0.45) {
        this.attackCooldown = this.def.attackCooldown;
        this.setState('CHASE');
      }
    }
  }

  protected strike(): void {
    this.cancelAttack();
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const center = this.position.clone().addScaledVector(fwd, this.def.attackRange * 0.6);
    center.y += 1;
    this.ctx.combat.hitSphere(center, this.def.attackRange * 0.75, {
      amount: this.scaledDamage(1),
      crit: false,
      team: 'enemy',
      knockback: 0.6,
      from: this.position.clone(),
    });
    this.ctx.vfx.ring(center.setY(this.position.y), this.def.colors.crystal, 0.3, this.def.attackRange, 0.3);
    this.ctx.audio.play('hit', 0.6);
  }

  protected scaledDamage(mult: number): number {
    return this.def.damage * mult * (1 + this.def.level * COMBAT.enemyLevelDamageScale * 0.25);
  }

  protected syncModel(): void {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
  }

  dispose(): void {
    this.cancelAttack();
    this.ctx.scene.remove(this.model.root);
  }
}
