/** Тротуари, доріжки й переходи. Робить tools/map/people.mjs. */
export interface WalkEdge {
  a: number; b: number; pts: [number, number][];
  /** Скільки місця ліворуч і праворуч від лінії, якщо йти від a до b */
  l: number; r: number;
  /** Номер переходу, якщо це зебра */
  cross?: number;
}
export interface Crossing {
  x: number; z: number;
  /** Напрям упоперек дороги та половина її ширини */
  nx: number; nz: number; half: number;
  /** Сигнали машин, що мають бути червоними */
  sigs: number[];
  /** Шляхи машин, які він перетинає, і де саме */
  paths: [number, number][];
}
export interface PeopleData { nodes: number; edges: WalkEdge[]; crossings: Crossing[] }

export class Paths {
  readonly edges: WalkEdge[]; readonly crossings: Crossing[];
  readonly len: Float64Array;
  /** Розвилка -> ребра, що з неї виходять */
  readonly at: number[][];
  private readonly cum: Float64Array[];

  constructor(d: PeopleData) {
    this.edges = d.edges; this.crossings = d.crossings;
    this.cum = d.edges.map((e) => { const c = new Float64Array(e.pts.length); for (let i = 1; i < c.length; i++) c[i] = c[i - 1] + Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]); return c; });
    this.len = Float64Array.from(this.cum, (c) => c[c.length - 1]);
    this.at = Array.from({ length: d.nodes }, () => []);
    d.edges.forEach((e, i) => { this.at[e.a].push(i); if (e.b !== e.a) this.at[e.b].push(i); });
  }

  /** Точка за s метрів від початку, якщо йти в напрямку dir */
  point(edge: number, dir: 1 | -1, s: number, off: number): { x: number; z: number; ux: number; uz: number } {
    const p = this.edges[edge].pts, c = this.cum[edge], q = Math.min(this.len[edge], Math.max(0, dir > 0 ? s : this.len[edge] - s));
    let i = 1; while (i < c.length - 1 && c[i] < q) i++;
    const l = c[i] - c[i - 1] || 1e-6, t = (q - c[i - 1]) / l, ux = ((p[i][0] - p[i - 1][0]) / l) * dir, uz = ((p[i][1] - p[i - 1][1]) / l) * dir;
    return { x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t + uz * off, z: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t - ux * off, ux, uz };
  }

  /** Чи проходить ребро ближче за r від точки */
  near(edge: number, x: number, z: number, r: number): boolean {
    const p = this.edges[edge].pts;
    for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], ex = p[i][0] - ax, ez = p[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(ax + ex * t - x, az + ez * t - z) < r) return true; }
    return false;
  }

  /** Найближче s до точки, якщо йти в напрямку dir */
  project(edge: number, dir: 1 | -1, x: number, z: number): number {
    const p = this.edges[edge].pts, c = this.cum[edge]; let best = 1e9, s = 0;
    for (let i = 1; i < p.length; i++) {
      const l = c[i] - c[i - 1] || 1e-6, ux = (p[i][0] - p[i - 1][0]) / l, uz = (p[i][1] - p[i - 1][1]) / l, t = Math.min(l, Math.max(0, (x - p[i - 1][0]) * ux + (z - p[i - 1][1]) * uz)), d = (p[i - 1][0] + ux * t - x) ** 2 + (p[i - 1][1] + uz * t - z) ** 2;
      if (d < best) { best = d; s = c[i - 1] + t; }
    }
    return dir > 0 ? s : this.len[edge] - s;
  }
}
