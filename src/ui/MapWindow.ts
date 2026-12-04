/**
 * Weltkarte: drei Meeresregionen, Inseln mit Namen und Level, Spieler, Boot, Questziel.
 */
import { PALETTE, css } from '../config/art';
import { FIRST_SEA_RADIUS, SEAS, type Biome } from '../data/islands';
import { getQuest } from '../data/quests';
import type { Game } from '../core/Game';
import { el } from './dom';
import { ModalWindow } from './Window';

const BIOME_COLOR: Record<Biome, number> = {
  tropical: PALETTE.grass,
  forest: PALETTE.forest,
  desert: PALETTE.desert,
  snow: 0xe8f1fa,
  volcano: 0x6a4a46,
  crystal: 0x9a8fc0,
};

export class MapWindow extends ModalWindow {
  private canvas: HTMLCanvasElement;
  private outlines: Map<string, [number, number][]> | null = null;

  constructor(parent: HTMLElement, private game: Game) {
    super(parent, 'Weltkarte', 'map-body');
    this.win.style.height = 'min(640px, 90vh)';
    this.canvas = el('canvas', 'map-canvas', this.body);
  }

  open(): void {
    this.show();
    this.draw();
  }

  private buildOutlines(): Map<string, [number, number][]> {
    const map = new Map<string, [number, number][]>();
    for (const t of this.game.world.islands) {
      const pts: [number, number][] = [];
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const p = this.game.world.coastPoint(t, a, 0.2);
        pts.push([p.x, p.z]);
      }
      map.set(t.def.id, pts);
    }
    return map;
  }

  draw(): void {
    if (!this.outlines) this.outlines = this.buildOutlines();
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.max(1, w * dpr);
    c.height = Math.max(1, h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const worldR = 760;
    const scale = Math.min(w, h) / (worldR * 2);
    const cx = w / 2;
    const cy = h / 2;
    const tx = (x: number) => cx + x * scale;
    const ty = (z: number) => cy + z * scale;

    // Meeresregionen (außen nach innen)
    const rings: [number, string, string][] = [
      [worldR, '#06243f', SEAS[2].name],
      [640, '#0a3a60', SEAS[1].name],
      [FIRST_SEA_RADIUS, css(PALETTE.oceanDeep), SEAS[0].name],
    ];
    ctx.fillStyle = '#041a2e';
    ctx.fillRect(0, 0, w, h);
    for (const [r, col] of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    // Sturmwand
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(200,220,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, FIRST_SEA_RADIUS * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.font = '700 12px Trebuchet MS, sans-serif';
    ctx.fillStyle = 'rgba(220,235,255,0.75)';
    ctx.fillText(`${SEAS[1].name} – ab Level ${SEAS[1].minLevel} (gesperrt)`, cx, cy - 560 * scale);
    ctx.fillText(`${SEAS[2].name} – ab Level ${SEAS[2].minLevel} (gesperrt)`, cx, cy - 705 * scale);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(SEAS[0].name.toUpperCase(), cx, cy + (FIRST_SEA_RADIUS - 22) * scale);

    // Questziel (Reise-Quest)
    const tracked = this.game.quests.trackedId;
    let targetIsland: string | null = null;
    if (tracked) {
      const q = getQuest(tracked);
      const o = q.objectives.find((x) => x.type === 'reach');
      if (o) targetIsland = o.target;
      if (q.objectives.some((x) => x.target === 'crystal_colossus')) targetIsland = 'crystal_cliff';
    }

    for (const t of this.game.world.islands) {
      const pts = this.outlines.get(t.def.id)!;
      ctx.beginPath();
      pts.forEach(([x, z], i) => (i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z))));
      ctx.closePath();
      ctx.fillStyle = css(PALETTE.oceanShallow);
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 7;
      ctx.strokeStyle = css(PALETTE.oceanShallow);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = css(BIOME_COLOR[t.def.biome]);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = css(PALETTE.sand);
      ctx.stroke();

      const lx = tx(t.def.x);
      const ly = ty(t.def.z);
      if (targetIsland === t.def.id) {
        ctx.beginPath();
        ctx.arc(lx, ly, t.def.radius * scale + 10, 0, Math.PI * 2);
        ctx.strokeStyle = css(PALETTE.heroCoatTrim);
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.font = '800 13px Trebuchet MS, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0e1e33';
      ctx.strokeText(t.def.name, lx, ly - 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t.def.name, lx, ly - 4);
      ctx.font = '700 11px Trebuchet MS, sans-serif';
      const sub = `Lv ${t.def.recommendedLevel}${t.def.hasContent ? '' : ' · bald'}`;
      ctx.strokeText(sub, lx, ly + 10);
      ctx.fillStyle = t.def.hasContent ? css(PALETTE.heroCoatTrim) : '#b8c6d8';
      ctx.fillText(sub, lx, ly + 10);
    }

    // Boot
    const b = this.game.boat;
    ctx.save();
    ctx.translate(tx(b.position.x), ty(b.position.z));
    ctx.rotate(-b.yaw + Math.PI);
    ctx.fillStyle = '#c98d55';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Spieler (Pfeil in Blickrichtung)
    const p = this.game.player;
    ctx.save();
    ctx.translate(tx(p.position.x), ty(p.position.z));
    ctx.rotate(-p.yaw + Math.PI);
    ctx.fillStyle = css(PALETTE.heroScarf);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Kompass
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '900 14px Trebuchet MS, sans-serif';
    ctx.fillText('N', w - 26, 26);
    ctx.beginPath();
    ctx.moveTo(w - 26, 32);
    ctx.lineTo(w - 21, 46);
    ctx.lineTo(w - 31, 46);
    ctx.closePath();
    ctx.fill();
  }
}
