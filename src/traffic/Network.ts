import { TRAFFIC as T } from '../config/traffic.ts';
import { clamp } from '../core/types.ts';

/** Одна смуга або один поворот на перехресті. Робить tools/map/traffic.mjs. */
export interface TrafficPath {
  pts: [number, number][];
  /** Дозволена швидкість, м/с */
  v: number;
  /** Хто головніший на перехресті: більше = має перевагу */
  rank: number;
  next: number[];
  /** Сусідні смуги того ж напрямку, -1 = немає */
  left: number; right: number;
  /** -1 праворуч, 0 прямо, 1 ліворуч */
  turn: number;
  junction: boolean;
  /** Обривається посеред міста: туди не їдемо */
  dead?: boolean;
  /** Номер пари дротів над смугою: тут їздять тролейбуси */
  wire?: number;
  /** Наскільки довга машина бере вбік у цьому повороті: зсув передньої осі ліворуч, м, кожні 3 м від точки за 15 м до повороту */
  swing?: number[];
  /** З ким перетинається: шлях, від, до (тут), від, до (там) */
  conf?: [number, number, number, number, number][];
  /** Сигнал світлофора та стоп-лінія */
  sig?: number; stop?: number;
}
export interface TrafficData {
  paths: TrafficPath[];
  signals: number;
  /** Перехрестя -> фази -> сигнали, що горять разом */
  groups: number[][][];
  /** Голови світлофорів: x, z, куди дивиться, сигнал */
  heads: [number, number, number, number][];
  /** Знаки «в'їзд заборонено» на межі зони: x, z, куди дивиться */
  signs: [number, number, number][];
  barriers: [number, number, number, number][];
  wires: WireData;
}
/** Контактна мережа: tools/map/wires.mjs. Висоти над дорогою */
export interface WireData {
  /** Середини пар: x, z, висота, x, z, висота... */
  lines: number[][];
  /** Розтяжки, ізолятори, консолі: радіус, далі x, z, висота... */
  strokes: number[][];
  poles: [number, number][];
}
export interface Spot { x: number; z: number; ux: number; uz: number }

const SLICE = 1.5;

/** Геометрія смуг: точка й напрям на відстані s, безпечна швидкість у вигинах */
export class Network {
  readonly paths: TrafficPath[];
  readonly len: Float64Array;
  private readonly cum: Float64Array[];
  private readonly limits: Float32Array[];

  constructor(data: TrafficData) {
    this.paths = data.paths;
    this.cum = data.paths.map((p) => { const c = new Float64Array(p.pts.length); for (let i = 1; i < c.length; i++) c[i] = c[i - 1] + Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]); return c; });
    this.len = Float64Array.from(this.cum, (c) => c[c.length - 1]);
    const a = spot(), b = spot(), w = 2.2;
    this.limits = data.paths.map((p, id) => Float32Array.from({ length: Math.ceil(this.len[id] / SLICE) + 1 }, (_, i) => {
      const s = Math.min(this.len[id], i * SLICE), s0 = Math.max(0, s - w), s1 = Math.min(this.len[id], s + w);
      this.at(id, s0, a); this.at(id, s1, b);
      const bend = Math.abs(Math.atan2(a.ux * b.uz - a.uz * b.ux, a.ux * b.ux + a.uz * b.uz));
      return bend < 0.02 ? p.v : clamp(Math.sqrt((T.corner * (s1 - s0)) / bend), 1.9, p.v);
    }));
  }

  /** За межами шляху продовжуємо по прямій */
  at(id: number, s: number, out: Spot): Spot {
    const p = this.paths[id].pts, c = this.cum[id];
    let lo = 0, hi = c.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
    const a = p[lo], b = p[hi], l = c[hi] - c[lo] || 1e-6;
    out.ux = (b[0] - a[0]) / l; out.uz = (b[1] - a[1]) / l;
    out.x = a[0] + out.ux * (s - c[lo]); out.z = a[1] + out.uz * (s - c[lo]);
    return out;
  }

  limit(id: number, s: number): number { const l = this.limits[id]; return l[clamp(Math.round(s / SLICE), 0, l.length - 1)]; }

  /** Зсув довгої машини в повороті id на відстані s від його початку; до повороту s від'ємне. Той самий сплайн, що в wires.mjs */
  swing(id: number, s: number): number {
    const v = this.paths[id].swing, k = (s + 15) / 3;
    if (!v || k <= 0 || k >= v.length) return 0;
    const i = Math.floor(k), t = k - i, a = v[i - 1] ?? 0, b = v[i], c = v[i + 1] ?? 0, d = v[i + 2] ?? 0;
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }

  /** Найближче s на шляху та бокова відстань; додатна = ліворуч за ходом */
  project(id: number, x: number, z: number): { s: number; off: number } {
    const p = this.paths[id].pts, c = this.cum[id];
    let best = 1e9, s = 0, off = 0;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1][0], az = p[i - 1][1], l = c[i] - c[i - 1] || 1e-6, ux = (p[i][0] - ax) / l, uz = (p[i][1] - az) / l, t = clamp((x - ax) * ux + (z - az) * uz, 0, l), dx = x - ax - ux * t, dz = z - az - uz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; s = c[i - 1] + t; off = dx * uz - dz * ux; }
    }
    return { s, off };
  }
}
export const spot = (): Spot => ({ x: 0, z: 0, ux: 1, uz: 0 });
