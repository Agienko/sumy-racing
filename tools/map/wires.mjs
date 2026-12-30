/**
 * Тролейбусна система для traffic.mjs: як тролейбус повертає, над чим висять дроти, де стоять опори.
 * З карти: на яких вулицях є контактна мережа (trolley_wire) і де вже стоять ліхтарі. Опори, розтяжки й точне місце дротів над смугою розставлено за правилами, а не зняте з натури.
 * Координати карти: x на схід, y на північ. У відповіді: x, z на південь, висота над дорогою.
 */
import { ground } from './mask.mjs';

/** Висота контактного дроту, провисання між опорами, крок опор, висота кріплення на опорі, м */
export const WIRE = { height: 5.6, sag: 0.14, step: 28, anchor: 6.9, gap: 0.3 };
/** Осі й габарити тролейбуса: ті самі, що в MODELS у src/config/traffic.ts */
const BUS = { front: 3.3, base: 6 };
/** Крутіше передні колеса не повертаються, рад; далі від своєї смуги водій не виїжджає, м */
const STEER = 0.8, WIDE = 2.6;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), dist = (a, b) => len(sub(a, b)), at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const r2 = (v) => Math.round(v * 100) / 100, total = (p) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
/** Точка й напрям на відстані s; за кінцями продовжуємо прямо */
const spot = (p, s) => { for (let i = 1; i < p.length; i++) { const l = dist(p[i - 1], p[i]); if (s <= l || i === p.length - 1) { const u = unit(sub(p[i], p[i - 1])); return { p: [p[i - 1][0] + u[0] * s, p[i - 1][1] + u[1] * s], u }; } s -= l; } };

/**
 * Передня вісь у повороті спершу бере вбік, бо задня зрізає кут. Підбираємо зсув передньої осі від середини смуги (додатний = ліворуч) кожні KNOT метрів,
 * щоб колеса не вивертались понад STEER, а обидві осі трималися якнайближче до своєї смуги. null = 12-метрова машина тут не поверне.
 */
const KNOT = 3, BEFORE = 15, AFTER = 15;
export function swing(from, turn, to) {
  const L = total(turn), La = total(from), Lb = total(to), DS = 0.5, n = Math.ceil((BEFORE + L + AFTER + BUS.base) / DS), P = [];
  for (let i = 0; i <= n; i++) { const s = -BEFORE + i * DS, q = s < 0 ? spot(from, La + s) : s > L ? spot(to, s - L) : spot(turn, s); P.push({ s, x: q.p[0], y: q.p[1], ux: q.u[0], uy: q.u[1] }); }
  // напрям ламаної стрибає на вершинах: згладжуємо, інакше зсув теж стрибав би
  for (let k = 0; k < 2; k++) { const u = P.map((q, i) => unit([P[Math.max(0, i - 1)].ux + q.ux * 2 + P[Math.min(n, i + 1)].ux, P[Math.max(0, i - 1)].uy + q.uy * 2 + P[Math.min(n, i + 1)].uy])); P.forEach((q, i) => { [q.ux, q.uy] = u[i]; }); }
  const N = Math.ceil((BEFORE + L + AFTER) / KNOT) + 1, v = new Float64Array(N), off = (s) => shape(v, (s + BEFORE) / KNOT);
  const a = Math.max(0, La - 1 - BEFORE) >= 0 && La < BEFORE ? Math.floor((BEFORE - La) / KNOT) : 0;   // коротка смуга перед поворотом: починаємо пізніше
  const ride = () => {
    let cost = 0, steer = 0, cut = 0, f = [P[0].x, P[0].y], r = [f[0] - P[0].ux * BUS.base, f[1] - P[0].uy * BUS.base];
    for (const q of P) {
      const o = off(q.s), g = [q.x - q.uy * o, q.y + q.ux * o], h = unit(sub(g, r)), d = sub(g, f), m = len(d);
      if (m > 0.05) { const st = Math.abs(Math.atan2(h[0] * d[1] - h[1] * d[0], h[0] * d[0] + h[1] * d[1])); steer = Math.max(steer, st); cost += 60 * Math.max(0, st - STEER * 0.92) ** 2; }
      f = g; r = [g[0] - h[0] * BUS.base, g[1] - h[1] * BUS.base];
      // де зараз задня вісь відносно смуги
      let best = 1e9, side = 0; const i0 = Math.round((q.s + BEFORE - BUS.base) / DS); for (let i = Math.max(0, i0 - 6); i <= Math.min(n, i0 + 6); i++) { const e = (r[0] - P[i].x) ** 2 + (r[1] - P[i].y) ** 2; if (e < best) { best = e; side = Math.sqrt(e); } }
      if (i0 >= 0) { cut = Math.max(cut, side); cost += side * side * 0.05 + 1.5 * Math.max(0, side - 1.1) ** 2; }
      cost += o * o * 0.05 + 4 * Math.max(0, Math.abs(o) - WIDE * 0.8) ** 2;
    }
    for (let i = 1; i < N - 1; i++) cost += (v[i - 1] - 2 * v[i] + v[i + 1]) ** 2 * 0.25;
    return { cost, steer, cut };
  };
  let best = ride();
  for (let d = 0.5; d > 0.03; d *= 0.6) for (let pass = 0; pass < 5; pass++) { let better = false; for (let i = Math.max(1, a); i < N - 1; i++) for (const e of [d, -d]) { v[i] += e; const q = ride(); if (q.cost < best.cost - 1e-6) { best = q; better = true; } else v[i] -= e; } if (!better) break; }
  const wide = Math.max(...v.map(Math.abs));
  return { ...best, wide, ok: best.steer < 0.9 && best.cut < 1.8 && wide < WIDE, table: [...v].map(r2) };
}
/** Плавно між вузлами: той самий сплайн, що у Network.swing */
function shape(v, k) { const i = Math.floor(k), t = k - i, g = (j) => (j < 0 || j >= v.length ? 0 : v[j]), a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }

/**
 * arms: [{ pts, id }] середини пар дротів уздовж вулиць; turns: [{ pts, id, turn }] на перехрестях. avoid: точки [x, y, радіус], де опору не ставимо.
 * Повертає дроти, розтяжки з ізоляторами й нові опори.
 */
export function overhead(D, cfg, arms, turns, avoid) {
  const { K, kind: soil } = ground(D, cfg), strokes = [], poles = [], all = [...arms, ...turns];
  const inside = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  // на мостах растр землі порожній: проїзна частина там завширшки з вулицю, решта настилу = тротуар
  const box = (q) => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))], decks = D.decks.filter((d) => !d.foot).map((d) => ({ o: d.outline, b: box(d.outline) }));
  const roads = D.streets.filter((s) => s.kind !== 'service').map((s) => ({ s, b: box(s.pts) })), toLine = (p, q) => Math.min(...q.slice(1).map((b, i) => { const a = q[i], l = dist(a, b) || 1e-6, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l)); return dist(at(a, b, t), p); }));
  const within = (b, p, m) => p[0] > b[0] - m && p[1] > b[1] - m && p[0] < b[2] + m && p[1] < b[3] + m;
  const kind = (p) => { const k = soil(p); if (k === K.road || k === K.main || k < 0 || !decks.some((d) => within(d.b, p, 0) && inside([d.o], ...p))) return k; return roads.some(({ s, b }) => within(b, p, 20) && toLine(p, s.pts) < s.width / 2 + 0.2) ? K.main : K.walk; };
  const tall = D.buildings.filter((b) => b.base < 2.2 && b.wall >= 8.5).map((b) => ({ b, x0: Math.min(...b.pts[0].map((p) => p[0])), x1: Math.max(...b.pts[0].map((p) => p[0])), y0: Math.min(...b.pts[0].map((p) => p[1])), y1: Math.max(...b.pts[0].map((p) => p[1])) }));
  const facade = (p) => tall.some((t) => p[0] > t.x0 - 1 && p[0] < t.x1 + 1 && p[1] > t.y0 - 1 && p[1] < t.y1 + 1 && inside(t.b.pts, ...p));
  const lamps = D.lamps.filter((l) => l.kind === 'street').map((l) => [l.x, l.y]);
  const drivable = (k) => k === K.road || k === K.main, foot = (k) => k === K.walk || k === K.plaza || k === K.grass || k === K.kerb;
  const segs = all.flatMap((w) => w.pts.slice(1).map((b, i) => ({ w, a: w.pts[i], b, i })));
  const hit = (a, b, c, d) => { const e = sub(b, a), f = sub(d, c), k = e[0] * f[1] - e[1] * f[0]; if (Math.abs(k) < 1e-9) return null; const g = sub(c, a), t = (g[0] * f[1] - g[1] * f[0]) / k, u = (g[0] * e[1] - g[1] * e[0]) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null; };
  const near = (p, q, d) => Math.abs(p[0] - q[0]) < d && Math.abs(p[1] - q[1]) < d;
  /** Опора збоку від дороги в напрямку n: ліхтар, що вже стоїть, фасад або новий стовп */
  const anchor = (c, n, max) => {
    for (let d = 2; d < max; d += 0.25) {
      const p = [c[0] + n[0] * d, c[1] + n[1] * d], k = kind(p);
      if (k < 0) return null;
      if (drivable(k)) continue;
      if (drivable(kind([p[0] + n[0] * 0.9, p[1] + n[1] * 0.9]))) continue;   // надто вузька смужка між проїзними частинами
      const lamp = lamps.filter((l) => dist(l, p) < 5 && !drivable(kind(l))).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (lamp) return { p: lamp, how: 'lamp' };
      const old = poles.find((l) => dist(l, p) < 5); if (old) return { p: old, how: 'old' };
      for (let e = 0; e < 5; e += 0.25) { const q = [p[0] + n[0] * e, p[1] + n[1] * e]; if (kind(q) === K.house) { if (facade([q[0] + n[0] * 0.4, q[1] + n[1] * 0.4])) return { p: q, how: 'wall' }; break; } }
      for (const e of [0.55, 0.8, 1.1, 1.6, 2.2, 3]) for (const f of [0, 1.2, -1.2]) { const q = [p[0] + n[0] * e - n[1] * f, p[1] + n[1] * e + n[0] * f]; if (foot(kind(q)) && kind(q) !== K.kerb && ![[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].some(([x, y]) => { const o = kind([q[0] + x, q[1] + y]); return drivable(o) || o === K.house || o === K.water; }) && !avoid.some((a) => dist(a, q) < a[2])) return { p: q, how: 'new' }; }
      return null;
    }
    return null;
  };
  const use = (a) => { if (a.how === 'new') poles.push(a.p); count[a.how]++; return a.p; }, count = { lamp: 0, old: 0, wall: 0, new: 0, arm: 0, pull: 0 };
  const holds = new Map(all.map((w) => [w.id, []]));   // де саме дріт тримають: від цього залежить провисання
  const h = WIRE.height, out = (r, ...pts) => strokes.push([r, ...pts.flatMap(([x, y, z]) => [r2(x), r2(-y), r2(z)])]);
  /** Планка-ізолятор між двома дротами пари */
  const bar = (p, u) => { const n = [-u[1], u[0]], e = (d, z) => [p[0] + n[0] * d, p[1] + n[1] * d, z]; out(0.022, e(-0.42, h + 0.1), e(0.42, h + 0.1)); for (const s of [-WIRE.gap, WIRE.gap]) out(0.03, e(s, h), e(s, h + 0.12)); };
  /** Розтяжка від a до b через усі пари, що трапляться */
  const span = (a, b) => {
    const cross = [], L = dist(a, b), m = at(a, b, 0.5);
    for (const s of segs) if (near(m, s.a, L / 2 + 30)) { const q = hit(a, b, s.a, s.b); if (q) cross.push({ t: q[0], s, u: unit(sub(s.b, s.a)), d: total(s.w.pts.slice(0, s.i + 1)) + q[1] * dist(s.a, s.b) }); }
    if (!cross.length) return false;
    cross.sort((p, q) => p.t - q.t); const pts = [[...a, WIRE.anchor]];
    for (const c of cross) { const p = at(a, b, c.t); pts.push([...p, h + 0.24]); bar(p, c.u); out(0.012, [...p, h + 0.1], [...p, h + 0.24]); holds.get(c.s.w.id).push(c.d); }
    pts.push([...b, WIRE.anchor]); out(0.007, ...pts);
    const v = unit(sub(b, a)); for (const [p, s, q] of [[a, 1, pts[1]], [b, -1, pts.at(-2)]]) { const l = Math.min(1.2, dist(p, q) * 0.4), k = l / dist(p, q), z = WIRE.anchor + (q[2] - WIRE.anchor) * k; out(0.03, [p[0] + v[0] * s * l, p[1] + v[1] * s * l, z], [p[0] + v[0] * s * (l + 0.22), p[1] + v[1] * s * (l + 0.22), z - 0.02]); }   // горіхові ізолятори
    return true;
  };
  /** Консоль від однієї опори, коли навпроти кріпитися нема до чого */
  const bracket = (a, c, u) => { const v = unit(sub(c, a)), e = [c[0] + v[0] * 0.7, c[1] + v[1] * 0.7]; out(0.035, [...a, h + 0.45], [...e, h + 0.3]); out(0.01, [...a, h + 1.5], [...at(a, e, 0.75), h + 0.35]); bar(c, u); out(0.012, [...c, h + 0.1], [...c, h + 0.32]); };

  // ---- уздовж вулиць
  for (const w of arms) {
    const L = total(w.pts), held = holds.get(w.id), n = Math.max(1, Math.round(L / WIRE.step));
    if (L < 9) continue;
    for (let i = 0; i < n; i++) for (const e of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12]) {
      const s = ((i + 0.5) * L) / n + e; if (s < 1.5 || s > L - 1.5) continue;
      if (held.some((q) => Math.abs(q - s) < WIRE.step * 0.5)) break;
      const { p, u } = spot(w.pts, s), nr = [u[1], -u[0]], a = anchor(p, nr, 14), b = anchor(p, [-nr[0], -nr[1]], 30);
      if (a && b && dist(a.p, b.p) > 5) { if (!hit(a.p, b.p, ...[spot(w.pts, Math.max(0, s - 12)).p, spot(w.pts, Math.min(L, s + 12)).p])) continue; span(use(a), use(b)); break; }
      if (Math.abs(e) >= 6) { const o = [a, b].filter((q) => q && dist(q.p, p) < 11).sort((q, r) => dist(q.p, p) - dist(r.p, p))[0]; if (o) { const q = spot(w.pts, s); bracket(use(o), q.p, q.u); held.push(s); count.arm++; break; } }
    }
  }
  // ---- на поворотах дріт тягнуть назовні дуги, інакше він випрямився б
  for (const w of turns) {
    const L = total(w.pts), held = holds.get(w.id); if (!w.turn || L < 8) continue;
    const n = Math.max(1, Math.round(L / 10));
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) * L) / n, { p, u } = spot(w.pts, s), o = [u[1] * w.turn, -u[0] * w.turn], a = anchor(p, o, 32); if (!a || held.some((q) => Math.abs(q - s) < 4)) continue;
      const q = use(a), v = unit(sub(q, p)); bar(p, u); out(0.007, [...p, h + 0.1], [...q, WIRE.anchor]); out(0.03, [p[0] + v[0] * 1.1, p[1] + v[1] * 1.1, h + 0.1 + 1.1 * (WIRE.anchor - h) / dist(p, q)], [p[0] + v[0] * 1.35, p[1] + v[1] * 1.35, h + 0.1 + 1.35 * (WIRE.anchor - h) / dist(p, q)]); held.push(s); count.pull++;
    }
  }
  // ---- самі дроти: точка кожні 4 м, на поворотах частіше
  const lines = [], fine = all.map((w) => {
    const L = total(w.pts), held = [...holds.get(w.id)].sort((a, b) => a - b), n = Math.max(1, Math.ceil(L / (w.turn ? 1.2 : 3.5))), pts = [];
    for (let i = 0; i <= n; i++) { const s = (L * i) / n, { p } = spot(w.pts, s), a = held.filter((q) => q <= s).at(-1) ?? 0, b = held.find((q) => q > s) ?? L, k = b > a ? (s - a) / (b - a) : 0, low = WIRE.sag * Math.min(1, ((b - a) / WIRE.step) ** 2) * 4 * k * (1 - k); pts.push([p[0], p[1], h - low]); }
    lines[w.id] = pts.flatMap(([x, y, z]) => [r2(x), r2(-y), r2(z)]); return { w, pts };
  });
  // ---- перехрещення й стрілки: товсті ізольовані вставки там, де дріт одного напрямку йде крізь дріт іншого
  const single = fine.flatMap(({ w, pts }) => [-WIRE.gap, WIRE.gap].map((d) => ({ w, pts: pts.map((p, i) => { const u = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); return [p[0] - u[1] * d, p[1] + u[0] * d]; }) }))), cells = new Map(), C = 6, seen = []; let joints = 0;
  single.forEach((l, k) => { for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i]; for (let x = Math.floor(Math.min(a[0], b[0]) / C); x <= Math.floor(Math.max(a[0], b[0]) / C); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / C); y <= Math.floor(Math.max(a[1], b[1]) / C); y++) { const q = `${x},${y}`; if (!cells.has(q)) cells.set(q, []); cells.get(q).push({ k, a, b, w: l.w }); } } });
  for (const list of cells.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const p = list[i], q = list[j]; if (p.w === q.w) continue; const x = hit(p.a, p.b, q.a, q.b); if (!x) continue;
    const c = at(p.a, p.b, x[0]), u = unit(sub(p.b, p.a)), v = unit(sub(q.b, q.a)); if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.04 || seen.some((s) => dist(s, c) < 0.12)) continue; seen.push(c); joints++;
    for (const d of [u, v]) out(0.026, [c[0] - d[0] * 0.55, c[1] - d[1] * 0.55, h + 0.01], [c[0] + d[0] * 0.55, c[1] + d[1] * 0.55, h + 0.01]);
  }
  // стрілка: планка там, де від однієї пари відходять кілька
  const starts = new Map(); for (const w of turns) { for (const [p, u] of [[w.pts[0], unit(sub(w.pts[1], w.pts[0]))], [w.pts.at(-1), unit(sub(w.pts.at(-1), w.pts.at(-2)))]]) { const k = p.map((c) => c.toFixed(1)).join(); starts.set(k, { p, u, n: (starts.get(k)?.n ?? 0) + 1 }); } }
  for (const s of starts.values()) if (s.n > 1) { bar(s.p, s.u); for (const g of [-WIRE.gap, WIRE.gap]) { const c = [s.p[0] - s.u[1] * g, s.p[1] + s.u[0] * g]; out(0.03, [c[0] - s.u[0] * 0.5, c[1] - s.u[1] * 0.5, h + 0.01], [c[0] + s.u[0] * 0.7, c[1] + s.u[1] * 0.7, h + 0.01]); } }
  const gaps = arms.map((w) => { const q = [0, ...[...holds.get(w.id)].sort((a, b) => a - b), total(w.pts)]; return Math.max(...q.slice(1).map((v, i) => v - q[i])); });
  console.log('дротів, км', (all.reduce((s, w) => s + total(w.pts), 0) / 1000).toFixed(1), 'опор нових', poles.length, 'кріплень', JSON.stringify(count), 'перехрещень', joints, 'прогін найдовший', Math.max(...gaps).toFixed(0), 'понад 45 м:', gaps.filter((g) => g > 45).length, 'з', gaps.length, arms.filter((_, i) => gaps[i] > 45).map((w) => `${w.name} ${r2(w.pts[0][0])},${r2(-w.pts[0][1])} ${total(w.pts).toFixed(0)}м: ${holds.get(w.id).map(Math.round)}`));
  return { lines, strokes, poles: poles.map(([x, y]) => [r2(x), r2(-y)]) };
}
