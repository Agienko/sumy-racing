/**
 * Розкладка стоянок: які місця поміщаються на майданчику з карти. Координати карти: x на схід, y на північ.
 * Спершу місця обабіч проїздів, які є на карті, потім решта майданчика рядами вздовж його найдовшого боку.
 */
export const STALL = { long: 5, wide: 2.6, aisle: 6 };

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const within = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** Відстань від точки до відрізка */
export const toLine = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(a[0] + x * t - p[0], a[1] + y * t - p[1]); };
/** Кути прямокутника: середина, напрям уздовж, пів довжини, пів ширини */
export const corners = ([x, y], dir, hl, hw) => { const c = Math.cos(dir), s = Math.sin(dir); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [x + c * hl * i - s * hw * j, y + s * hl * i + c * hw * j]); };
/** Чи перетинаються два прямокутники, задані кутами */
export const overlap = (p, q) => { for (const r of [p, q]) for (const k of [0, 1]) { const ux = r[k + 1][0] - r[k][0], uy = r[k + 1][1] - r[k][1], f = (s) => { let lo = 1e9, hi = -1e9; for (const [x, y] of s) { const v = x * ux + y * uy; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; }, [a, b] = f(p), [c, d] = f(q); if (b <= c || d <= a) return false; } return true; };

/**
 * poly: контур майданчика; lanes: проїзди [лінія, пів ширини]; free: чи придатна точка (не будинок і не вода).
 * Повертає місця [x, y, напрям носа].
 */
export function stalls(poly, lanes, free) {
  const { long, wide, aisle } = STALL, out = [], boxes = [], edges = poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
  const inLot = (p) => within(p, poly) || edges.some(([a, b]) => toLine(p, a, b) < 0.25);
  const near = lanes.filter(([l]) => l.some((p, i) => i && [0, 0.25, 0.5, 0.75, 1].some((t) => { const q = [l[i - 1][0] + (p[0] - l[i - 1][0]) * t, l[i - 1][1] + (p[1] - l[i - 1][1]) * t]; return within(q, poly) || edges.some(([a, b]) => toLine(q, a, b) < 12); })));
  const put = (c, dir) => {
    const box = corners(c, dir, long / 2 - 0.02, wide / 2 - 0.02), pts = [c, ...box, ...box.map((p, i) => [(p[0] + box[(i + 1) % 4][0]) / 2, (p[1] + box[(i + 1) % 4][1]) / 2])];
    if (!pts.every((p) => inLot(p) && free(p)) || boxes.some((b) => dist(b[0], box[0]) < 12 && overlap(b, box))) return false;
    // проїзд має лишитися вільним: перевіряємо кілька точок місця
    if (near.some(([l, half]) => l.some((q, i) => i && pts.some((p) => toLine(p, l[i - 1], q) < half)))) return false;
    boxes.push(box); out.push([...c, dir]); return true;
  };
  for (const [l, half] of near) for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]], L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    for (const side of [1, -1]) for (let s = wide / 2; s < L; s += wide) { const d = Math.max(half + 0.05, aisle / 2) + long / 2, n = [-u[1] * side, u[0] * side]; put([a[0] + u[0] * s + n[0] * d, a[1] + u[1] * s + n[1] * d], Math.atan2(n[1], n[0])); }
  }
  // решта: ряди вздовж найдовшого боку. Пробуємо кілька зсувів і беремо той, де місць найбільше
  const [a, b] = edges.reduce((m, e) => (dist(...e) > dist(...m) ? e : m)), dir = Math.atan2(b[1] - a[1], b[0] - a[0]), u = [Math.cos(dir), Math.sin(dir)], n = [-u[1], u[0]];
  const S = poly.map((p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]), V = poly.map((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]), [s0, s1, v0, v1] = [Math.min(...S), Math.max(...S), Math.min(...V), Math.max(...V)], done = out.length;
  const fill = (shift) => { for (let v = v0 + shift; v < v1; v += long * 2 + aisle) for (const [k, turn] of [[long / 2, 1], [long * 1.5 + aisle, -1]]) for (let s = s0 + wide / 2; s < s1; s += wide) put([a[0] + u[0] * s + n[0] * (v + k), a[1] + u[1] * s + n[1] * (v + k)], dir - (turn * Math.PI) / 2); return out.length; };
  let best = [-1, 0];
  for (let q = 0; q <= 15; q++) { const m = fill(q - long * 1.5); if (m > best[0]) best = [m, q]; out.length = boxes.length = done; }
  fill(best[1] - long * 1.5);
  return out;
}
