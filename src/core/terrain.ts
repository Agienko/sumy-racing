import type { Quat, Vec3 } from './types.ts';

/** Сітка висот у координатах гри: рядок j росте на південь (z), y відносно майданчика Альтанки */
export interface TerrainData {
  x0: number; z0: number; step: number; w: number; h: number; y: number[];
  /** Мости: вісь від a до b [x, z, висота] та контур палуби */
  decks?: { a: [number, number, number]; b: [number, number, number]; pts: [number, number][] }[];
  /** Підземний перехід: контур частини [x, z, підлога]. Похилі частини = чотирикутники: початок, кінець, кінець, початок. open: сходи просто неба */
  under?: { open: boolean; pts: [number, number, number][] }[];
}

/** Чи точка всередині контуру */
export function inside(x: number, z: number, pts: readonly (readonly [number, number])[]): boolean {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, az] = pts[i], [bx, bz] = pts[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r; }
  return r;
}

/**
 * Рельєф. Клітинка поділена діагоналлю з південного заходу на північний схід, як у tools/blender/city/geo.py:
 * фізика, картинка й запечене світло бачать ту саму поверхню.
 */
export class Terrain {
  readonly data: TerrainData;
  private readonly boxes: number[][];
  /** Межі всього переходу: далеко від нього навіть не шукаємо */
  private readonly low: number[] | null;
  constructor(data: TerrainData) {
    this.data = data;
    this.boxes = (data.decks ?? []).map(({ pts }) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]);
    const all = (data.under ?? []).flatMap((u) => u.pts), xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
    this.low = all.length ? [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] : null;
  }

  /** Підлога підземного переходу в точці або null */
  private floor(x: number, z: number): { y: number; open: boolean } | null {
    const b = this.low;
    if (!b || x < b[0] || x > b[2] || z < b[1] || z > b[3]) return null;
    for (const { open, pts } of this.data.under!) {
      if (!inside(x, z, pts as unknown as [number, number][])) continue;
      const [a, c, d, e] = pts;
      if (pts.length !== 4) return { y: a[2], open };
      const ux = c[0] - a[0], uz = c[1] - a[1], vx = e[0] - a[0], vz = e[1] - a[1], t = ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz), s = ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz);
      return { y: (a[2] + (c[2] - a[2]) * t) * (1 - s) + (e[2] + (d[2] - e[2]) * t) * s, open };
    }
    return null;
  }

  /** Чи точка на висоті y у підземному переході, під дорогою */
  below(x: number, z: number, y: number): boolean { return y < this.ground(x, z) - 1 && this.floor(x, z) !== null; }

  private node(i: number, j: number): number { const { w, h, y } = this.data; return y[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))]; }

  /** Під чим можна стояти: на мосту палуба, на сходах переходу сходи, деінде земля. y = звідки дивимось: під землею це підлога переходу */
  height(x: number, z: number, y = Infinity): number {
    const f = this.floor(x, z);
    return f && (f.open || y < this.ground(x, z) - 1) ? f.y : this.street(x, z);
  }

  /** Поверхня міста без підземного переходу: дорога, палуба мосту */
  street(x: number, z: number): number {
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      const { a, b: e, pts } = this.data.decks![i];
      if (!inside(x, z, pts)) continue;
      const dx = e[0] - a[0], dz = e[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return a[2] + (e[2] - a[2]) * t;
    }
    return this.ground(x, z);
  }

  /** Земля без мостів */
  ground(x: number, z: number): number {
    const { x0, z0, step, w, h } = this.data, a = Math.min(w - 1, Math.max(0, (x - x0) / step)), b = Math.min(h - 1, Math.max(0, (z - z0) / step));
    const i = Math.min(w - 2, Math.floor(a)), j = Math.min(h - 2, Math.floor(b)), u = a - i, v = b - j, ne = this.node(i + 1, j), sw = this.node(i, j + 1);
    if (u + v <= 1) { const nw = this.node(i, j); return nw + (ne - nw) * u + (sw - nw) * v; }
    const se = this.node(i + 1, j + 1);
    return se + (sw - se) * (1 - u) + (ne - se) * (1 - v);
  }

  /** Нормаль схилу, усереднена на відрізку size м */
  normal(x: number, z: number, size = 2): Vec3 {
    const gx = (this.height(x + size, z) - this.height(x - size, z)) / (2 * size), gz = (this.height(x, z + size) - this.height(x, z - size)) / (2 * size), l = 1 / Math.hypot(gx, 1, gz);
    return { x: -gx * l, y: l, z: -gz * l };
  }

  /** Поворот, що кладе вертикаль на схил */
  tilt(x: number, z: number): Quat {
    const n = this.normal(x, z), l = Math.hypot(n.z, n.x, 1 + n.y);
    return { x: n.z / l, y: 0, z: -n.x / l, w: (1 + n.y) / l };
  }

  /** Трикутники в межах x0, z0, x1, z1; keep каже, які клітинки брати */
  mesh([ax, az, bx, bz]: readonly [number, number, number, number], keep?: (cell: number) => boolean): { v: Float32Array; i: Uint32Array } {
    const { x0, z0, step, w, h, y } = this.data, lim = (q: number, m: number) => Math.min(m, Math.max(0, q));
    const i0 = lim(Math.floor((ax - x0) / step), w - 2), j0 = lim(Math.floor((az - z0) / step), h - 2), i1 = lim(Math.ceil((bx - x0) / step), w - 1), j1 = lim(Math.ceil((bz - z0) / step), h - 1), n = i1 - i0 + 1, v: number[] = [], idx: number[] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) v.push(x0 + i * step, y[j * w + i], z0 + j * step);
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < i1 - i0; i++) { if (keep && !keep((j + j0) * (w - 1) + i + i0)) continue; const nw = j * n + i, ne = nw + 1, sw = nw + n, se = sw + 1; idx.push(nw, sw, ne, ne, sw, se); }
    return { v: new Float32Array(v), i: new Uint32Array(idx) };
  }

  /** Стінки заввишки drop, що закривають щілину між опущеними клітинками (low) і рештою землі: інакше з дна можна заїхати під землю */
  skirt([ax, az, bx, bz]: readonly [number, number, number, number], low: (cell: number) => boolean, drop: number): { v: Float32Array; i: Uint32Array } {
    const { x0, z0, step, w, h, y } = this.data, lim = (q: number, m: number) => Math.min(m, Math.max(0, q)), v: number[] = [], idx: number[] = [];
    const i0 = lim(Math.floor((ax - x0) / step), w - 2), j0 = lim(Math.floor((az - z0) / step), h - 2), i1 = lim(Math.ceil((bx - x0) / step), w - 1), j1 = lim(Math.ceil((bz - z0) / step), h - 1);
    const wall = (i: number, j: number, k: number, l: number) => { const n = v.length / 3; for (const [a, b] of [[i, j], [k, l]]) { const t = y[b * w + a]; v.push(x0 + a * step, t, z0 + b * step, x0 + a * step, t - drop, z0 + b * step); } idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); };
    const land = (i: number, j: number) => i >= 0 && j >= 0 && i < w - 1 && j < h - 1 && !low(j * (w - 1) + i);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {   // порядок точок такий, щоб стінка дивилась усередину опущеної клітинки
      if (!low(j * (w - 1) + i)) continue;
      if (land(i, j - 1)) wall(i, j, i + 1, j);
      if (land(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
      if (land(i, j + 1)) wall(i + 1, j + 1, i, j + 1);
      if (land(i - 1, j)) wall(i, j + 1, i, j);
    }
    return { v: new Float32Array(v), i: new Uint32Array(idx) };
  }
}
