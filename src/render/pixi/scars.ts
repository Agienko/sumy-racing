import { CanvasSource, Texture } from 'pixi.js';
import type { Dent, Scratch } from '../../core/damage.ts';
import type { Vec3 } from '../../core/types.ts';

const W = 1024, H = 1168, PX = 200, PAINT = '#a81f16';
/** Прямокутники сторін на розгортці: ліва, права, верх, перед, зад */
const RECT = [[0, 0, 1024, 290], [0, 290, 1024, 290], [0, 580, 1024, 380], [0, 960, 390, 208], [400, 960, 390, 208]] as const;

/** Фарба машини як картинка, на якій малюємо подряпини. Розгортка та сама, що scar_uv у tools/blender/car.py. */
export class Scars {
  readonly texture: Texture;
  private readonly ctx: CanvasRenderingContext2D;
  private dirty = false; private wait = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.fillStyle = PAINT;
    this.ctx.fillRect(0, 0, W, H);
    // дорожній бруд понизу бортів і бамперів, лючок бака на лівому крилі
    for (const [x, y, w] of [RECT[0], RECT[1], RECT[3], RECT[4]]) {
      const g = this.ctx.createLinearGradient(0, y + 0.24 * PX, 0, y + 0.74 * PX); g.addColorStop(0, 'rgba(48,38,30,0.8)'); g.addColorStop(0.5, 'rgba(58,46,36,0.3)'); g.addColorStop(1, 'rgba(58,46,36,0)');
      this.ctx.fillStyle = g; this.ctx.fillRect(x, y, w, 0.74 * PX);
    }
    this.ctx.strokeStyle = '#4c0d0a'; this.ctx.lineWidth = 1.6; this.ctx.strokeRect(0.72 * PX, 0.74 * PX, 0.15 * PX, 0.15 * PX);
    this.ctx.lineCap = 'round';
    this.texture = new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, maxAnisotropy: 4 }) });
  }

  private side(n: Vec3): number {
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    // n дивиться всередину машини, тому знаки протилежні до нормалей кузова
    return x >= y && x >= z ? (n.x < 0 ? 0 : 1) : y >= z ? 2 : n.z < 0 ? 3 : 4;
  }

  private at(p: Vec3, side: number): [number, number] {
    if (side < 2) return [(p.z + 2.2) * PX, p.y * PX + (side ? 290 : 0)];
    if (side === 2) return [(p.z + 2.2) * PX, 580 + (p.x + 0.95) * PX];
    return [(p.x + 0.95) * PX + (side === 3 ? 0 : 400), 960 + p.y * PX];
  }

  /** Малюємо лише в межах своєї сторони, щоб подряпина не перейшла на сусідню */
  private inside(side: number, draw: (c: CanvasRenderingContext2D) => void): void {
    const c = this.ctx, [x, y, w, h] = RECT[side];
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    draw(c);
    c.restore();
    this.dirty = true;
  }

  scratch(s: Scratch): void {
    const side = this.side(s.n), n = 1 + Math.round(Math.random() * 2);
    this.inside(side, (c) => {
      for (let i = 0; i < n; i++) {
        // точка десь у плямі дотику: уздовж машини й по висоті
        const along = (Math.random() * 2 - 1) * s.halfW, up = (Math.random() * 2 - 1) * Math.max(0.06, s.halfH), tx = -s.n.z, tz = s.n.x;
        const p = { x: s.p.x + tx * along, y: s.p.y + up, z: s.p.z + tz * along }, l = s.length + 0.1 + Math.random() * 0.35;
        const [x0, y0] = this.at(p, side), [x1, y1] = this.at({ x: p.x - s.dir.x * l, y: p.y - s.dir.y * l + (Math.random() - 0.5) * 0.02, z: p.z - s.dir.z * l }, side);
        const metal = Math.random() < 0.45;
        c.globalAlpha = 0.35 + Math.random() * 0.5;
        c.strokeStyle = metal ? '#b9b4ae' : Math.random() < 0.5 ? '#5a100c' : '#d9cfc6';
        c.lineWidth = metal ? 1.2 + Math.random() * 2.2 : 0.8 + Math.random();
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      }
    });
  }

  /** Стерта фарба навколо вм'ятини */
  dent(d: Dent): void {
    const side = this.side(d.n), n = Math.round(14 + d.depth * 260), tx = -d.n.z, tz = d.n.x;
    this.inside(side, (c) => {
      for (let i = 0; i < n; i++) {
        const a = (Math.random() * 2 - 1) * (d.halfW + d.radius * 0.5), b = (Math.random() * 2 - 1) * (d.halfH + d.radius * 0.35), [x, y] = this.at({ x: d.p.x + tx * a, y: d.p.y + b, z: d.p.z + tz * a }, side), r = 2 + Math.random() * 26 * Math.min(1, d.depth * 5), q = Math.random() * 6.3;
        c.globalAlpha = 0.25 + Math.random() * 0.45;
        c.strokeStyle = Math.random() < 0.4 ? '#aaa49d' : Math.random() < 0.6 ? '#4c0d0a' : '#7d746c';
        c.lineWidth = 0.7 + Math.random() * 2;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r * 0.6); c.stroke();
      }
    });
  }

  /** Відправляємо картинку на відеокарту не частіше, ніж 12 разів на секунду */
  update(dt: number): void {
    this.wait -= dt;
    if (!this.dirty || this.wait > 0) return;
    this.dirty = false;
    this.wait = 0.08;
    this.texture.source.update();
  }
}

/** Скло: клітинки зліва направо = ціле, тріснуте, з дірою, порожнє, лише тріщини (для виду з салону) */
export const GLASS_TILES = 5;
export function glassTexture(): Texture {
  const S = 384, canvas = document.createElement('canvas');
  canvas.width = S * GLASS_TILES; canvas.height = S;
  const c = canvas.getContext('2d')!, tint = 'rgba(13,17,20,0.42)';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cracks = (x0: number, alpha: number) => {
    c.save(); c.beginPath(); c.rect(x0, 0, S, S); c.clip();
    for (const [cx, cy, n] of [[0.36, 0.62, 26], [0.74, 0.4, 13]]) for (let i = 0; i < n; i++) {
      let a = (i / n) * 6.283 + rnd() * 0.3, x = x0 + cx * S, y = cy * S; const l = (0.15 + rnd() * 0.5) * S;
      c.strokeStyle = `rgba(225,232,236,${alpha * (0.4 + rnd() * 0.6)})`; c.lineWidth = 0.8 + rnd() * 1.4; c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 6; k++) { a += (rnd() - 0.5) * 0.5; x += Math.cos(a) * l / 6; y += Math.sin(a) * l / 6; c.lineTo(x, y); }
      c.stroke();
    }
    for (const [cx, cy, m] of [[0.36, 0.62, 6], [0.74, 0.4, 3]]) for (let r = 1; r <= m; r++) { c.strokeStyle = `rgba(225,232,236,${alpha * 0.4})`; c.lineWidth = 0.9; c.beginPath(); for (let k = 0; k <= 22; k++) { const a = (k / 22) * 6.283, q = r * 13 * (0.85 + rnd() * 0.3); c.lineTo(x0 + cx * S + Math.cos(a) * q, cy * S + Math.sin(a) * q); } c.stroke(); }
    c.restore();
  };
  c.fillStyle = tint; c.fillRect(0, 0, S, S);
  c.fillRect(S, 0, S, S); cracks(S, 0.9);
  // скалки, що тримаються за раму
  for (let i = 0; i < 46; i++) {
    const t = (i / 46) * 4, e = Math.floor(t), f = t - e, w = 0.02 + rnd() * 0.035, h = 0.05 + rnd() * rnd() * 0.24, P = (u: number, v: number): [number, number] => { const [a, b] = e === 0 ? [u, v] : e === 1 ? [1 - v, u] : e === 2 ? [1 - u, 1 - v] : [v, 1 - u]; return [2 * S + a * S, b * S]; };
    c.fillStyle = 'rgba(60,72,78,0.55)'; c.strokeStyle = 'rgba(225,235,238,0.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(...P(f - w, 0)); c.lineTo(...P(f + (rnd() - 0.5) * 0.05, h)); c.lineTo(...P(f + w, 0)); c.closePath(); c.fill(); c.stroke();
  }
  cracks(4 * S, 0.55);
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, maxAnisotropy: 4 }) });
}
