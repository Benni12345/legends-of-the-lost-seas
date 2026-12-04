/**
 * Boss "Brakka, der Kristallkoloss".
 * Mehrere Angriffe, sichtbare Telegraphen, zwei Kampfphasen, Arena-Logik.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import type { EnemyDef } from '../data/enemies';
import type { DamageInfo, Damageable } from '../combat/CombatSystem';
import type { Telegraph } from '../render/VFX';
import { Enemy, type EnemyContext } from './Enemy';

type BossAttack = 'slam' | 'barrage' | 'spikeRing' | 'charge';

export interface BossHooks {
  onEngage(b: Boss): void;
  onDisengage(b: Boss): void;
  onPhase(b: Boss, phase: number): void;
}

export class Boss extends Enemy {
  phase: 1 | 2 = 1;
  engaged = false;
  private outOfArena = 0;
  private current: BossAttack | null = null;
  private telegraphs: { t: Telegraph; at: THREE.Vector3; r: number }[] = [];
  private volleys = 0;
  private volleyTimer = 0;
  private chargeDir = new THREE.Vector3();
  private chargeHit = new Set<Damageable>();
  private roarTime = 0;
  private sequence = 0;

  constructor(def: EnemyDef, home: THREE.Vector3, ctx: EnemyContext, private arena: { x: number; z: number; r: number }, private hooks: BossHooks) {
    super(def, home, ctx);
    this.yaw = 0;
  }

  get windup(): number {
    return this.phase === 2 ? 0.8 : 1.05;
  }

  takeDamage(info: DamageInfo): number {
    if (this.roarTime > 0 || !this.engaged) return 0;
    const dealt = super.takeDamage(info);
    if (this.state !== 'DEAD' && this.phase === 1 && this.hp < this.maxHp * 0.5) {
      this.phase = 2;
      this.roarTime = 1.6;
      this.clearTelegraphs();
      this.current = null;
      this.setState('CHASE');
      this.ctx.audio.play('roar');
      this.ctx.cameraRig.shake(0.5, 1.2);
      this.ctx.vfx.ring(this.position, PALETTE.crystalPink, 1, 14, 1.0);
      this.hooks.onPhase(this, 2);
    }
    return dealt;
  }

  protected die(): void {
    this.clearTelegraphs();
    this.engaged = false;
    super.die();
    this.hooks.onDisengage(this);
  }

  protected respawn(): void {
    super.respawn();
    this.phase = 1;
    this.engaged = false;
  }

  private playerInArena(): boolean {
    const t = this.target;
    if (!t || !t.isAlive()) return false;
    return Math.hypot(t.position.x - this.arena.x, t.position.z - this.arena.z) < this.arena.r + 1;
  }

  private clearTelegraphs(): void {
    for (const tg of this.telegraphs) tg.t.cancel();
    this.telegraphs = [];
  }

  protected think(dt: number): void {
    const t = this.target;
    if (this.roarTime > 0) {
      this.roarTime -= dt;
      this.pose = 'roar';
      return;
    }

    if (!this.engaged) {
      if (this.playerInArena()) {
        this.engaged = true;
        this.roarTime = 1.2;
        this.ctx.audio.play('roar');
        this.ctx.cameraRig.shake(0.35, 0.8);
        this.hooks.onEngage(this);
        this.setState('CHASE');
        this.attackCooldown = 1.0;
      } else if (this.distTo(this.home) > 1) {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.5 * dt);
        this.moveTowards(this.home, this.def.speed, dt);
      } else if (t) {
        this.faceTowards(t.position, dt, 2);
      }
      return;
    }

    // Spieler hat die Arena verlassen -> zurücksetzen
    if (!this.playerInArena()) {
      this.outOfArena += dt;
      if (this.outOfArena > 4) {
        this.engaged = false;
        this.phase = 1;
        this.clearTelegraphs();
        this.current = null;
        this.hp = this.maxHp;
        this.setState('RETURN');
        this.hooks.onDisengage(this);
        return;
      }
    } else {
      this.outOfArena = 0;
    }

    if (this.state === 'ATTACK') {
      this.updateAttack(dt);
      return;
    }
    if (!t) return;
    const d = this.distTo(t.position);
    if (this.attackCooldown <= 0) {
      this.startAttack(d);
    } else if (d > 5) {
      this.moveTowards(t.position, this.def.speed * (this.phase === 2 ? 1.25 : 1), dt);
    } else {
      this.faceTowards(t.position, dt, 3);
    }
  }

  private startAttack(dist: number): void {
    const pattern1: BossAttack[] = ['slam', 'barrage', 'slam', 'spikeRing'];
    const pattern2: BossAttack[] = ['charge', 'slam', 'barrage', 'spikeRing', 'slam', 'charge'];
    const list = this.phase === 1 ? pattern1 : pattern2;
    let atk = list[this.sequence % list.length];
    this.sequence++;
    if (atk === 'spikeRing' && dist > 9) atk = 'slam';
    this.current = atk;
    this.setState('ATTACK');
    this.volleys = 0;
    this.volleyTimer = 0;
    const t = this.target!;
    const ground = (v: THREE.Vector3) => v.setY(this.ctx.world.heightAt(v.x, v.z));

    switch (atk) {
      case 'slam': {
        const spots = [t.position.clone()];
        if (this.phase === 2) {
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * Math.PI * 2;
            spots.push(t.position.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)));
          }
        }
        for (const s of spots) {
          ground(s);
          this.telegraphs.push({ t: this.ctx.vfx.telegraph(s, 4.5, this.windup, PALETTE.danger), at: s, r: 4.5 });
        }
        break;
      }
      case 'spikeRing': {
        const c = ground(this.position.clone());
        this.telegraphs.push({ t: this.ctx.vfx.telegraph(c, 9, this.windup + 0.35, PALETTE.danger), at: c, r: 9 });
        break;
      }
      case 'charge': {
        this.chargeDir.set(t.position.x - this.position.x, 0, t.position.z - this.position.z).normalize();
        this.yaw = Math.atan2(this.chargeDir.x, this.chargeDir.z);
        for (let i = 1; i <= 5; i++) {
          const p = ground(this.position.clone().addScaledVector(this.chargeDir, i * 3.2));
          this.telegraphs.push({ t: this.ctx.vfx.telegraph(p, 2.6, this.windup, PALETTE.dangerSoft), at: p, r: 2.6 });
        }
        this.chargeHit.clear();
        break;
      }
      case 'barrage':
        break;
    }
  }

  protected updateAttack(dt: number): void {
    const t = this.target;
    const w = this.windup;
    switch (this.current) {
      case 'slam': {
        this.pose = this.stateTime < w ? 'windup' : 'strike';
        this.poseT = this.stateTime / w;
        this.model.setCrystalIntensity(Math.min(1, this.poseT));
        if (this.stateTime >= w && this.telegraphs.length) {
          for (const tg of this.telegraphs) {
            tg.t.cancel();
            this.ctx.combat.hitSphere(tg.at.clone().setY(tg.at.y + 1), tg.r, { amount: this.scaledDamage(1), crit: false, team: 'enemy', knockback: 1.2, from: tg.at });
            this.ctx.vfx.shards(tg.at, PALETTE.crystalPink, 9, tg.r * 0.8);
            this.ctx.vfx.ring(tg.at, PALETTE.crystalPink, 0.5, tg.r + 1, 0.5);
          }
          this.telegraphs = [];
          this.ctx.cameraRig.shake(0.6, 0.4);
          this.ctx.audio.play('explosion', 0.8);
        }
        if (this.stateTime >= w + 0.7) this.finishAttack(2.0);
        break;
      }
      case 'spikeRing': {
        const tt = w + 0.35;
        this.pose = this.stateTime < tt ? 'windup' : 'strike';
        this.poseT = this.stateTime / tt;
        if (this.stateTime >= tt && this.telegraphs.length) {
          const tg = this.telegraphs[0];
          tg.t.cancel();
          this.ctx.combat.hitSphere(tg.at.clone().setY(tg.at.y + 1), tg.r, { amount: this.scaledDamage(1.3), crit: false, team: 'enemy', knockback: 2, from: this.position.clone() });
          this.ctx.vfx.shards(tg.at, PALETTE.crystalCyan, 22, tg.r);
          this.ctx.vfx.ring(tg.at, PALETTE.crystalPink, 1, tg.r + 2, 0.6);
          this.telegraphs = [];
          this.ctx.cameraRig.shake(0.8, 0.5);
          this.ctx.audio.play('explosion');
        }
        if (this.stateTime >= tt + 0.8) this.finishAttack(2.4);
        break;
      }
      case 'barrage': {
        this.pose = 'roar';
        if (t) this.faceTowards(t.position, dt, 5);
        this.model.setCrystalIntensity(0.5 + Math.sin(this.stateTime * 20) * 0.5);
        if (this.stateTime > 0.6) {
          this.volleyTimer -= dt;
          const maxVolleys = this.phase === 2 ? 4 : 3;
          if (this.volleyTimer <= 0 && this.volleys < maxVolleys && t) {
            this.volleys++;
            this.volleyTimer = 0.38;
            const from = this.position.clone();
            from.y += this.height * 0.55;
            const base = Math.atan2(t.position.x - from.x, t.position.z - from.z);
            const count = this.phase === 2 ? 7 : 5;
            for (let i = 0; i < count; i++) {
              const a = base + ((i - (count - 1) / 2) * 0.16);
              const targetY = t.position.y + 1;
              const dir = new THREE.Vector3(Math.sin(a), (targetY - from.y) / Math.max(4, this.distTo(t.position)), Math.cos(a));
              this.ctx.combat.spawnProjectile({
                from, dir, speed: 20, range: 34, radius: 0.5,
                info: { amount: this.scaledDamage(0.5), crit: false, team: 'enemy', knockback: 0.4 },
                color: PALETTE.crystalPink, trail: PALETTE.crystalCyan, style: 'shard',
              });
            }
            this.ctx.audio.play('frost', 0.5);
          }
          if (this.volleys >= maxVolleys && this.volleyTimer <= 0) this.finishAttack(1.6);
        }
        break;
      }
      case 'charge': {
        if (this.stateTime < w) {
          this.pose = 'windup';
          this.poseT = this.stateTime / w;
        } else if (this.stateTime < w + 0.5) {
          if (this.telegraphs.length) {
            for (const tg of this.telegraphs) tg.t.cancel();
            this.telegraphs = [];
            this.ctx.audio.play('roar', 0.5);
          }
          this.pose = 'walk';
          const nx = this.position.x + this.chargeDir.x * 32 * dt;
          const nz = this.position.z + this.chargeDir.z * 32 * dt;
          if (Math.hypot(nx - this.arena.x, nz - this.arena.z) < this.arena.r) {
            this.position.x = nx;
            this.position.z = nz;
          }
          const c = this.position.clone();
          c.y += 1.5;
          const hits = this.ctx.combat.hitSphere(c, 2.4, { amount: this.scaledDamage(0.9), crit: false, team: 'enemy', knockback: 2.2, from: this.position.clone() }, this.chargeHit);
          for (const h of hits) this.chargeHit.add(h);
          this.ctx.vfx.trail(c, PALETTE.crystalPink, 1.2, 0.5);
        } else {
          this.pose = 'strike';
          if (this.stateTime > w + 1.1) this.finishAttack(1.8);
        }
        break;
      }
      default:
        this.finishAttack(1);
    }
  }

  private finishAttack(cooldown: number): void {
    this.model.setCrystalIntensity(0);
    this.current = null;
    this.attackCooldown = cooldown * (this.phase === 2 ? 0.75 : 1);
    this.setState('CHASE');
  }
}
