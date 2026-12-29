import type { Quat, Vec3 } from './types.ts';

/** Сітка висот у координатах гри: рядок j росте на південь (z), y відносно майданчика Альтанки */
export interface TerrainData { x0: number; z0: number; step: number; w: number; h: number; y: number[] }

/**
 * Рельєф. Клітинка поділена діагоналлю з південного заходу на північний схід, як у tools/blender/city/geo.py:
 * фізика, картинка й запечене світло бачать ту саму поверхню.
 */
export class Terrain {
  readonly data: TerrainData;
  constructor(data: TerrainData) { this.data = data; }

  private node(i: number, j: number): number { const { w, h, y } = this.data; return y[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))]; }

  height(x: number, z: number): number {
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

  /** Трикутники в межах x0, z0, x1, z1 */
  mesh([ax, az, bx, bz]: readonly [number, number, number, number]): { v: Float32Array; i: Uint32Array } {
    const { x0, z0, step, w, h, y } = this.data, lim = (q: number, m: number) => Math.min(m, Math.max(0, q));
    const i0 = lim(Math.floor((ax - x0) / step), w - 2), j0 = lim(Math.floor((az - z0) / step), h - 2), i1 = lim(Math.ceil((bx - x0) / step), w - 1), j1 = lim(Math.ceil((bz - z0) / step), h - 1), n = i1 - i0 + 1, v: number[] = [], idx: number[] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) v.push(x0 + i * step, y[j * w + i], z0 + j * step);
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < i1 - i0; i++) { const nw = j * n + i, ne = nw + 1, sw = nw + n, se = sw + 1; idx.push(nw, sw, ne, ne, sw, se); }
    return { v: new Float32Array(v), i: new Uint32Array(idx) };
  }
}
