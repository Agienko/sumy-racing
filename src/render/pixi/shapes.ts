import { Geometry3D } from '@pixi/3d';
import { linear } from './TrafficView.ts';

type P = readonly [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Прості тіла з кольором у вершинах, складені в одну сітку */
export class Shape {
  private readonly pos: number[] = []; private readonly nrm: number[] = []; private readonly col: number[] = []; private readonly idx: number[] = [];
  private move: (p: P) => P = (p) => p; private spin: (p: P) => P = (p) => p;

  /** Усе, що додасть fn, стане в точку at з доворотом turn навколо вертикалі */
  at(x: number, y: number, z: number, turn: number, fn: () => void): this {
    const m = this.move, s = this.spin, c = Math.cos(turn), n = Math.sin(turn), rot = (p: P): P => [p[0] * c + p[2] * n, p[1], p[2] * c - p[0] * n];
    this.move = (p) => { const q = rot(p); return m([q[0] + x, q[1] + y, q[2] + z]); }; this.spin = (p) => s(rot(p)); fn(); this.move = m; this.spin = s; return this;
  }
  /** Опуклий багатокутник; без normals грань пласка й дивиться в бік out */
  face(pts: P[], color: number, out: P, normals?: P[]): this {
    const base = this.pos.length / 3, w = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), flip = dot(w, out) < 0, flat = unit(flip ? [-w[0], -w[1], -w[2]] : w), rgb = [linear(color >> 16), linear((color >> 8) & 255), linear(color & 255)];
    pts.forEach((p, i) => { this.pos.push(...this.move(p)); this.nrm.push(...this.spin(normals?.[i] ?? flat)); this.col.push(...rgb, 1); });
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + (flip ? i + 1 : i), base + (flip ? i : i + 1));
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): this {
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, half = [w / 2, h / 2, d / 2], out = [0, 0, 0]; out[a] = s; this.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [x, y, z]; p[a] += s * half[a]; p[b] += i * half[b]; p[c] += j * half[c]; return p as unknown as P; }), color, out as unknown as P); }
    return this;
  }
  /** Труба від a до b з кришками */
  tube(a: P, b: P, r: number, color: number, n = 6, r2 = r, caps: number | null = color): this {
    const d = unit(sub(b, a)), e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e), rim = (i: number): P => { const t = (i / n) * Math.PI * 2; return [e[0] * Math.cos(t) + f[0] * Math.sin(t), e[1] * Math.cos(t) + f[1] * Math.sin(t), e[2] * Math.cos(t) + f[2] * Math.sin(t)]; }, on = (c: P, k: P, q: number): P => [c[0] + k[0] * q, c[1] + k[1] * q, c[2] + k[2] * q];
    for (let i = 0; i < n; i++) { const u = rim(i), v = rim(i + 1); this.face([on(a, u, r), on(a, v, r), on(b, v, r2), on(b, u, r2)], color, on(u, v, 1), [u, v, v, u]); }
    if (caps !== null) { const ring = Array.from({ length: n }, (_, i) => rim(i)); this.face(ring.map((k) => on(a, k, r)), caps, [-d[0], -d[1], -d[2]]); this.face(ring.map((k) => on(b, k, r2)), caps, d); }
    return this;
  }
  /** Плаский контур у площині xy завтовшки d; центр контуру має бачити всі вершини */
  slab(outline: [number, number][], z: number, d: number, color: number, edge = color): this {
    const n = outline.length, cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n;
    outline.forEach(([x, y], i) => { const [u, v] = outline[(i + 1) % n]; for (const s of [1, -1]) this.face([[cx, cy, z + (s * d) / 2], [x, y, z + (s * d) / 2], [u, v, z + (s * d) / 2]], color, [0, 0, s]); this.face([[x, y, z - d / 2], [u, v, z - d / 2], [u, v, z + d / 2], [x, y, z + d / 2]], edge, [(x + u) / 2 - cx, (y + v) / 2 - cy, 0]); });
    return this;
  }
  build(): Geometry3D { const n = this.pos.length / 3; return new Geometry3D({ positions: new Float32Array(this.pos), normals: new Float32Array(this.nrm), colors: new Float32Array(this.col), uvs: new Float32Array(n * 2), indices: new Uint32Array(this.idx) }); }
}
