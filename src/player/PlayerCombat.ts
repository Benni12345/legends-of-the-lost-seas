/**
 * Waffenangriffe: 3er-Kombo, schwerer Angriff, Fernkampf, Zielhilfe.
 * Waffenwerte kommen aus data/items.ts, Skalierung aus PlayerStats.
 */
import * as THREE from 'three';
import { PALETTE } from '../config/art';
import { COMBAT } from '../config/balance';
import type { InputManager } from '../core/InputManager';
import { rollDamage, type CombatSystem, type DamageInfo } from '../combat/CombatSystem';
import type { AudioManager } from '../audio/AudioManager';
import type { CameraRig } from '../render/CameraRig';
import type { VFX } from '../render/VFX';
import type { Player } from './Player';

interface PendingHit {
  at: number;
  fn: () => void;
}

export class PlayerCombat {
  private combo = 0;
  private sinceLastAttack = 99;
  private attackTimer = 0;
  private attackDuration = 0;
  private queued = false;
  private heavyCooldown = 0;
  private pending: PendingHit[] = [];
  private clock = 0;

  constructor(
    private player: Player,
    private combat: CombatSystem,
    private vfx: VFX,
    private audio: AudioManager,
    private cam: CameraRig,
  ) {}

  get heavyCooldownLeft(): number {
    return Math.max(0, this.heavyCooldown);
  }

  update(dt: number, input: InputManager): void {
    this.clock += dt;
    this.sinceLastAttack += dt;
    this.attackTimer += dt;
    this.heavyCooldown -= dt;

    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.clock >= this.pending[i].at) {
        const p = this.pending.splice(i, 1)[0];
        if (this.player.isAlive()) p.fn();
      }
    }

    const p = this.player;
    if (!p.canAct || p.swimming) return;
    const attacking = p.action === 'attack' || p.action === 'shoot';

    if (input.wasPressed('attack')) {
      if (attacking && this.attackTimer > this.attackDuration * 0.45) this.queued = true;
      else if (!p.isBusy) this.attack();
    }
    if (this.queued && !p.isBusy) {
      this.queued = false;
      this.attack();
    }
    if (input.wasPressed('heavy') && !p.isBusy && this.heavyCooldown <= 0) this.heavy();
  }

  /** Richtet den Spieler auf den nächsten Gegner aus (Zielhilfe, wichtig für Touch). */
  private assistAim(range: number): THREE.Vector3 {
    const p = this.player;
    const camF = this.cam.forward();
    const target =
      this.combat.nearest(p.position, 'player', range + 1.5, undefined, p.facing(), 0.2) ??
      this.combat.nearest(p.position, 'player', range + 1.5, undefined, camF, 0.3) ??
      this.combat.nearest(p.position, 'player', range + 1.0);
    const dir = new THREE.Vector3();
    if (target) dir.set(target.position.x - p.position.x, 0, target.position.z - p.position.z).normalize();
    else if (p.velocity.lengthSq() > 1) dir.copy(p.facing());
    else dir.copy(camF);
    p.faceDirection(dir);
    return dir;
  }

  private attack(): void {
    const p = this.player;
    const weapon = p.inv.weapon.weapon!;
    const s = p.stats;
    this.combo = this.sinceLastAttack < COMBAT.comboWindow + this.attackDuration ? (this.combo + 1) % 3 : 0;
    this.sinceLastAttack = 0;
    this.attackTimer = 0;
    p.comboForAnim = this.combo;
    const combo = this.combo;

    if (weapon.type === 'ranged') {
      const dur = 0.42 / weapon.speed;
      this.attackDuration = dur;
      p.startAction('shoot', dur, true);
      const dir = this.assistAim(weapon.range);
      const t = this.combat.nearest(p.position, 'player', weapon.range, undefined, dir, 0.9);
      const from = p.position.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(dir, 0.6);
      const aim = t ? new THREE.Vector3(t.position.x, t.position.y + t.height * 0.5, t.position.z).sub(from) : dir.clone();
      const roll = rollDamage((weapon.damage + s.attackPower) * s.weaponMultiplier('ranged') * COMBAT.comboMultipliers[combo]);
      this.combat.spawnProjectile({
        from, dir: aim, speed: 42, range: weapon.range, radius: 0.3,
        info: { ...roll, team: 'player', knockback: 0.3, color: weapon.color },
        color: weapon.color, trail: 0xffffff, style: 'bolt',
      });
      this.audio.play('swing', 0.6);
      return;
    }

    const dur = (combo === 2 ? 0.5 : 0.38) / weapon.speed;
    this.attackDuration = dur;
    p.startAction('attack', dur, true);
    const dir = this.assistAim(weapon.range);
    this.audio.play('swing');

    this.pending.push({
      at: this.clock + dur * 0.45,
      fn: () => {
        const base = (weapon.damage + s.attackPower) * s.weaponMultiplier(weapon.type) * COMBAT.comboMultipliers[combo];
        const roll = rollDamage(base);
        const info: DamageInfo = { ...roll, team: 'player', knockback: combo === 2 ? 1.1 : 0.35, color: weapon.color };
        const origin = p.position.clone();
        origin.y += 1;
        let angle = weapon.type === 'spear' ? 50 : 120;
        if (combo === 2 && weapon.special === 'cleave') angle = 220;
        if (combo === 2 && weapon.special === 'pierce') {
          this.combat.hitLine(origin, dir, weapon.range * 1.8, 1.6, info);
          this.vfx.burst(origin.clone().addScaledVector(dir, weapon.range), { count: 10, colors: [weapon.color, 0xffffff], speed: 8 });
        } else {
          this.combat.hitCone(origin, dir, weapon.range, angle, info);
        }
        if (combo === 2 && weapon.special === 'shockwave') {
          const at = p.position.clone().addScaledVector(dir, 2);
          this.combat.hitSphere(at.clone().setY(at.y + 1), 3.5, { ...rollDamage(base * 0.6), team: 'player', knockback: 1.2 });
          this.vfx.ring(at, weapon.color, 0.5, 4, 0.4);
          this.vfx.shards(at, weapon.color, 7, 3);
          this.cam.shake(0.25, 0.2);
        }
        // Schwung-Effekt
        const arc = p.position.clone().addScaledVector(dir, weapon.range * 0.6);
        arc.y += 1.1;
        this.vfx.burst(arc, { count: combo === 2 ? 12 : 6, colors: [weapon.color, 0xffffff], speed: 4, up: 0.5, gravity: 0, size: 0.35, life: 0.25 });
      },
    });
  }

  private heavy(): void {
    const p = this.player;
    const weapon = p.inv.weapon.weapon!;
    const s = p.stats;
    const dur = 0.8;
    this.heavyCooldown = COMBAT.heavyCooldown;
    p.startAction('heavy', dur, true);
    this.assistAim(weapon.range + 1);
    this.audio.play('swing', 1.2);
    this.pending.push({
      at: this.clock + dur * 0.55,
      fn: () => {
        const base = (weapon.damage + s.attackPower) * s.weaponMultiplier(weapon.type === 'ranged' ? 'fist' : weapon.type) * COMBAT.heavyMultiplier;
        const center = p.position.clone();
        center.y += 1;
        this.combat.hitSphere(center, Math.max(3, weapon.type === 'ranged' ? 3 : weapon.range + 0.8), {
          ...rollDamage(base), team: 'player', knockback: 1.6, color: weapon.color,
        });
        this.vfx.ring(p.position, weapon.type === 'fist' ? PALETTE.heroCoatTrim : weapon.color, 0.5, 4.5, 0.4);
        this.vfx.burst(center, { count: 18, colors: [weapon.color, 0xffffff, PALETTE.heroCoatTrim], speed: 9, up: 1, size: 0.4 });
        this.cam.shake(0.3, 0.25);
      },
    });
  }
}
