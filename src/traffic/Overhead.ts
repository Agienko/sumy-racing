import { TROLLEY as T } from '../config/trolley.ts';
import type { Pose } from '../core/types.ts';
import { rotate } from '../core/types.ts';
import type { Network, WireData } from './Network.ts';

/** Де штанги торкаються пари дротів: середина між ними, висота над дорогою, напрям дроту */
export interface Hook { x: number; z: number; h: number; ux: number; uz: number }
interface Rider { path: number; trail: number[]; plan: number[]; mode: string; pose: Pose }

/** Веде штанги тролейбуса по дротах: шукає на дроті позаду точку, до якої дістає штанга сталої довжини */
export class Overhead {
  private readonly lines: number[][];
  private readonly before = new Map<number, number>();
  private known = false;
  constructor(data: WireData) { this.lines = data.lines; }

  hook(c: Rider, net: Network): Hook | null {
    const wire = net.paths[c.path].wire;
    if (wire === undefined || c.mode === 'wreck') return null;
    const { p, q } = c.pose, o = rotate(q, { x: 0, y: T.base.y, z: T.base.z }), x = p.x + o.x, z = p.z + o.z;
    // дріт під поточною смугою, далі назад шляхом, яким приїхали; для щойно створеної машини беремо будь-який попередній
    const back = [wire]; let id = c.path;
    for (let k = 0; back.length < 5; k++) { const prev = c.trail[k] ?? this.from(id, net); if (prev === undefined) break; const w = net.paths[prev].wire; if (w === undefined) break; if (w !== back[back.length - 1]) back.push(w); id = prev; if (k > 6) break; }
    // точка на дроті найближча до основи штанг. Машина може ще бути під дротом попереднього шляху
    let best = 1e9, from = 0, seg = 0;
    for (let k = 0; k < Math.min(3, back.length); k++) { const l = this.lines[back[k]]; for (let i = 0; i + 3 < l.length; i += 3) { const ex = l[i + 3] - l[i], ez = l[i + 4] - l[i + 1], t = Math.min(1, Math.max(0, ((x - l[i]) * ex + (z - l[i + 1]) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(l[i] + ex * t - x, l[i + 1] + ez * t - z); if (d < best - 1e-6) { best = d; from = k; seg = i; } } }
    if (best > T.side) return null;
    // назад по дроту, доки відстань не зрівняється з довжиною штанги
    const flat = (h: number): number => Math.sqrt(Math.max(1, T.reach * T.reach - (h - T.base.y) ** 2));
    for (let k = from, i = seg; k < back.length; k++, i = k < back.length ? this.lines[back[k]].length - 6 : 0) {
      const l = this.lines[back[k]];
      for (; i >= 0; i -= 3) {
        const ax = l[i], az = l[i + 1], h = l[i + 2], r = flat(h), last = i === 0 && k === back.length - 1;
        if (Math.hypot(ax - x, az - z) < r && !last) continue;
        // перетин відрізка з колом радіуса r; початок дроту за потреби подовжуємо назад
        const bx = l[i + 3], bz = l[i + 4], n = Math.hypot(ax - bx, az - bz) || 1, dx = (ax - bx) / n, dz = (az - bz) / n, m = (bx - x) * dx + (bz - z) * dz, s = -m + Math.sqrt(Math.max(0, m * m - ((bx - x) ** 2 + (bz - z) ** 2 - r * r))), t = s / n;
        return { x: bx + dx * s, z: bz + dz * s, h: l[i + 5] + (h - l[i + 5]) * Math.min(1, Math.max(0, t)), ux: -dx, uz: -dz };
      }
    }
    return null;
  }

  private from(id: number, net: Network): number | undefined {
    if (!this.known) { this.known = true; net.paths.forEach((p, i) => { if (p.wire !== undefined) for (const n of p.next) if (net.paths[n].wire !== undefined && !this.before.has(n)) this.before.set(n, i); }); }
    return this.before.get(id);
  }
}
