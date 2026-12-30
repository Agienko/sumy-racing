/**
 * Де ходять люди: data/<ділянка>.json + input/map.osm + build/city/traffic.json -> build/city/people.json.
 *   node tools/map/people.mjs [ділянка]
 * З карти: доріжки, пішохідні вулиці, сходи, переходи. Тротуари вздовж вулиць на карті є не всюди, тому їх проводимо самі там, де build.mjs поклав тротуар.
 * Усе перевіряємо за растром землі: люди не йдуть крізь будинки, воду, клумби, а проїзну частину перетинають лише зеброю.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ground } from './mask.mjs';
import { readOsm } from './osm.mjs';

const area = process.argv[2] ?? 'center', root = new URL('../../', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const cfg = json('tools/map/areas.json')[area], D = json(`data/${area}.json`), T = json('build/city/traffic.json'), { ways } = readOsm(root, cfg.origin);
const [vx0, vy0, vx1, vy1] = cfg.view, r2 = (v) => Math.round(v * 100) / 100, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const { K, kind: kind0, mask, Q, W, H } = ground(D, cfg);
// настил Харківського мосту у растр не потрапляє, а тротуари на ньому ширші за 10 м: домальовуємо, щоб люди ходили мостом (решта мостів поки без перехожих)
for (const d of D.decks) if (d.rail === 'iron') { const { v, i } = d.ground.walk; for (let t = 0; t < i.length; t += 3) { const q = [0, 1, 2].map((k) => [v[i[t + k] * 2], v[i[t + k] * 2 + 1]]), side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), px = (k, lo) => q.map((p) => Math.floor((p[k] - lo) * Q));
  const [xs, ys] = [px(0, vx0), px(1, vy0)]; for (let j = Math.min(...ys); j <= Math.max(...ys); j++) for (let c = Math.min(...xs); c <= Math.max(...xs); c++) { const p = [vx0 + (c + 0.5) / Q, vy0 + (j + 0.5) / Q], s = [0, 1, 2].map((k) => side(q[k], q[(k + 1) % 3], p)); if (mask[j * W + c] === K.none && (s.every((n) => n >= 0) || s.every((n) => n <= 0))) mask[j * W + c] = K.walk; } } }
/** Плиту фонтана «Рідкий цукор» обходять, хоч вона й рівна */
const kind = (p) => (D.splash && dist(p, D.splash.at) < D.splash.half * 1.42 ? K.house : kind0(p));
const zebra = (p) => D.crossings.findIndex((c) => { const x = p[0] - c.x, y = p[1] - c.y; return Math.abs(x * c.dir[0] + y * c.dir[1]) < 2.2 && Math.abs(x * -c.dir[1] + y * c.dir[0]) < c.width / 2 + 2.5; });
/** Земля без мостів; вісь y на північ */
const land = ([x, y]) => { const { x0, y0, step, w, h, z } = D.terrain, a = Math.min(w - 1.001, Math.max(0, (x - x0) / step)), b = Math.min(h - 1.001, Math.max(0, (y - y0) / step)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, n = (c, d) => z[(j + d) * w + i + c]; return (n(0, 0) * (1 - u) + n(1, 0) * u) * (1 - v) + (n(0, 1) * (1 - u) + n(1, 1) * u) * v; };
/** Край мосту там, де палуба вища чи нижча за землю поруч: через такий уступ стежки не ведемо */
const ledge = (p) => D.decks.some((d) => {
  const [ax, ay] = d.a, ux = d.b[0] - ax, uy = d.b[1] - ay, t = Math.min(1, Math.max(0, ((p[0] - ax) * ux + (p[1] - ay) * uy) / (ux * ux + uy * uy)));
  if (Math.abs(d.ha + (d.hb - d.ha) * t - land(p)) < 0.2) return false;
  return d.outline.some((a, i) => { const b = d.outline[(i + 1) % d.outline.length], x = b[0] - a[0], y = b[1] - a[1], q = Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return dist(p, [a[0] + x * q, a[1] + y * q]) < 0.55; });
});
/** Чи можна тут іти; room: чи не впирається плече в стіну */
const ok = (p) => { const k = kind(p); return k > 0 && !ledge(p) && k !== K.water && k !== K.beds && k !== K.house && (k !== K.main || zebra(p) >= 0); };
const roomy = (p) => ok(p) && [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([x, y]) => { const k = kind([p[0] + x, p[1] + y]); return k > 0 && k !== K.house && k !== K.water; });

// ---------- лінії -> точки кожен метр ----------
const P = [], links = [], grid = new Map(), cell = (p) => `${Math.floor(p[0] / 3)},${Math.floor(p[1] / 3)}`;
const near = (p, r) => { const out = [], n = Math.ceil(r / 3), [a, b] = [Math.floor(p[0] / 3), Math.floor(p[1] / 3)]; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const k of grid.get(`${a + i},${b + j}`) ?? []) if (dist(P[k], p) < r) out.push(k); return out; };
const chain = (pts, test) => {
  let last = -1; const added = [];
  for (let i = 1; i < pts.length; i++) { const n = Math.max(1, Math.round(dist(pts[i - 1], pts[i]))); for (let j = i === 1 ? 0 : 1; j <= n; j++) { const p = at(pts[i - 1], pts[i], j / n); if (!test(p)) { last = -1; continue; } P.push(p); added.push(P.length - 1); if (last >= 0) links.push([last, P.length - 1]); last = P.length - 1; } }
  for (const k of added) { const c = cell(P[k]); grid.set(c, [...(grid.get(c) ?? []), k]); }
};
for (const w of ways.values()) if (/^(footway|pedestrian|path|steps)$/.test(w.tags.highway ?? '') && !w.tags.indoor && !w.tags.tunnel && w.pts.length > 1 && w.pts.some((p) => kind(p) >= 0)) chain(w.pts, (p) => roomy(p) && kind(p) !== K.main);   // зебри проводимо самі, рівно посередині
const lateral = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] - (y / l) * d, p[1] + (x / l) * d]; });
for (const s of D.streets) if (s.kind !== 'service') for (const sd of [1, -1]) chain(lateral(s.pts, sd * (s.width / 2 + 2)), (p) => roomy(p) && (kind(p) === K.plaza || kind(p) === K.walk) && !near(p, 2.6).length);
for (const c of D.crossings) { const n = [-c.dir[1], c.dir[0]], l = c.width / 2 + 2.2; chain([-1, 1].map((s) => [c.x + n[0] * l * s, c.y + n[1] * l * s]), ok); }

// ---------- зшивання ----------
const up = P.map((_, i) => i), root_ = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
P.forEach((p, i) => { for (const j of near(p, 0.9)) if (j < i) up[root_(i)] = root_(j); });
const adj = new Map(), join = (a, b) => { a = root_(a); b = root_(b); if (a === b) return; if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set()); adj.get(a).add(b); adj.get(b).add(a); };
for (const [a, b] of links) join(a, b);
const clear = (a, b) => { const n = Math.ceil(dist(a, b) * 2); for (let i = 0; i <= n; i++) if (!ok(at(a, b, i / n))) return false; return true; };
const reach = (from, max) => { const seen = new Map([[from, 0]]), q = [from]; while (q.length) { const k = q.shift(); for (const n of adj.get(k) ?? []) { const d = seen.get(k) + dist(P[k], P[n]); if (d < max && !(seen.get(n) <= d)) { seen.set(n, d); q.push(n); } } } return seen; };
for (const r of [4, 9, 14]) for (const [k, s] of [...adj]) if (s.size === 1) {   // кінець стежки: чи є поруч інша
  const own = reach(k, r * 3), best = near(P[k], r).map(root_).filter((j) => !own.has(j) && adj.has(j)).sort((a, b) => dist(P[a], P[k]) - dist(P[b], P[k])).find((j) => clear(P[k], P[j])); if (best !== undefined) join(k, best);
}
const atEdge = (p) => Math.min(p[0] - vx0, vx1 - p[0], p[1] - vy0, vy1 - p[1]) < 4;
// відрізаємо короткі глухі хвости, лишаємо великі зв'язні шматки
for (let pass = 0; pass < 3; pass++) for (const [k, s] of [...adj]) if (s.size === 1 && adj.has(k) && !atEdge(P[k])) { const tail = [k]; let c = k, l = 0; while (adj.get(c).size <= 2 && l < 14) { const n = [...adj.get(c)].find((q) => !tail.includes(q)); if (n === undefined) break; l += dist(P[c], P[n]); c = n; tail.push(c); } if (l < 14) for (const q of adj.get(c).size > 2 ? tail.slice(0, -1) : tail) { for (const n of adj.get(q) ?? []) adj.get(n)?.delete(q); adj.delete(q); } }
{ const done = new Set(); for (const k of [...adj.keys()]) { if (done.has(k)) continue; const part = [k]; done.add(k); let l = 0; for (const q of part) for (const n of adj.get(q)) { l += dist(P[q], P[n]) / 2; if (!done.has(n)) { done.add(n); part.push(n); } } if (l < 90) for (const q of part) adj.delete(q); } }

// ---------- ребра між розвилками ----------
const key = (k) => (adj.get(k).size !== 2 ? 'n' : ''), nodeId = new Map(), id = (k) => { if (!nodeId.has(k)) nodeId.set(k, nodeId.size); return nodeId.get(k); }, edges = [], used = new Set();
const simple = (pts, e) => { if (pts.length < 3) return pts; let m = 0, k = 0; const [a, b] = [pts[0], pts.at(-1)], l = dist(a, b) || 1e-6; for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - a[0]) * (b[1] - a[1]) - (pts[i][1] - a[1]) * (b[0] - a[0])) / l; if (d > m) { m = d; k = i; } } return m < e ? [a, b] : [...simple(pts.slice(0, k + 1), e).slice(0, -1), ...simple(pts.slice(k), e)]; };
const zone = (k) => { const z = zebra(P[k]); return z >= 0 && kind(P[k]) === K.main ? z : -1; };
const walkEdge = (a, first) => {
  let run = [a, first]; const tag = `${a}-${first}`; if (used.has(tag)) return; let prev = a, cur = first; used.add(tag);
  while (!key(cur) && cur !== a) { const n = [...adj.get(cur)].find((q) => q !== prev); if (n === undefined) break; prev = cur; cur = n; run.push(cur); }
  used.add(`${cur}-${prev}`);
  // ділимо там, де починається й закінчується зебра
  let part = [run[0]]; const cut = (z) => { if (part.length > 1) { const pts = part.map((k) => P[k]); edges.push({ a: id(part[0]), b: id(part.at(-1)), raw: pts, pts: simple(pts, 0.25), z }); } };
  for (let i = 1; i < run.length; i++) { const z = Math.max(zone(run[i]), zone(run[i - 1])), y = i > 1 ? Math.max(zone(run[i - 1]), zone(run[i - 2])) : z; if (z !== y) { cut(y); part = [run[i - 1]]; } part.push(run[i]); if (i === run.length - 1) cut(z); }
};
for (const k of adj.keys()) if (key(k)) for (const n of adj.get(k)) walkEdge(k, n);
for (const k of adj.keys()) if (!key(k) && ![...adj.get(k)].some((n) => used.has(`${k}-${n}`) || used.has(`${n}-${k}`)) && !nodeId.has(k)) { /* кільця без розвилок пропускаємо */ }
// скільки місця праворуч і ліворуч від лінії
for (const e of edges) {
  const side = [1, -1].map((s) => { const v = []; for (let i = 1; i < e.raw.length; i++) { const a = e.raw[i - 1], b = e.raw[i], l = dist(a, b) || 1, n = [(-(b[1] - a[1]) / l) * s, ((b[0] - a[0]) / l) * s]; let d = 0; while (d < 1.7) { const q = [b[0] + n[0] * (d + 0.6), b[1] + n[1] * (d + 0.6)], k = kind(q); if (e.z >= 0 ? zebra(q) !== e.z : k !== K.plaza && k !== K.walk) break; d += 0.2; } v.push(d); } v.sort((a, b) => a - b); return v[Math.floor(v.length * 0.2)] ?? 0; });
  e.l = r2(side[0]); e.r = r2(side[1]);
}

// ---------- переходи: які смуги перетинають і хто ними керує ----------
const hitS = (pts, a, b) => { let s = 0; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]), l = dist(p, q); if (Math.abs(d) > 1e-9) { const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d, u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return s + t * l; } s += l; } return -1; };
const crossings = D.crossings.map((c) => {
  const n = [-c.dir[1], -c.dir[0]], h = c.width / 2, a = [c.x + n[0] * h, -c.y + n[1] * h], b = [c.x - n[0] * h, -c.y - n[1] * h], paths = [], sigs = new Set();
  // хто повертає через перехід, той і так пропускає людей, тому зважаємо лише на рух прямо
  T.paths.forEach((p, i) => { const s = hitS(p.pts, a, b); if (s < 0) return; paths.push([i, r2(s)]); const look = (q, stop) => { if (q.sig !== undefined && stop > -1 && stop < 22) sigs.add(q.sig); }; look(p, s - (p.stop ?? 0)); if (p.turn === 0) for (const q of T.paths) if (q.next.includes(i) && q.sig !== undefined) look(q, s + q.pts.slice(1).reduce((m, v, k) => m + dist(v, q.pts[k]), 0) - q.stop); });
  return { x: c.x, z: r2(-c.y), nx: Math.round(n[0] * 1000) / 1000, nz: Math.round(n[1] * 1000) / 1000, half: r2(h), sigs: [...sigs], paths };
});
const out = { nodes: nodeId.size, edges: edges.map((e) => ({ a: e.a, b: e.b, pts: e.pts.map(([x, y]) => [r2(x), r2(-y)]), l: e.l, r: e.r, ...(e.z >= 0 ? { cross: e.z } : {}) })), crossings };
writeFileSync(new URL('build/city/people.json', root), JSON.stringify(out));
const km = (f) => (edges.filter(f).reduce((s, e) => s + e.raw.slice(1).reduce((m, p, i) => m + dist(p, e.raw[i]), 0), 0) / 1000).toFixed(2);
console.log('розвилок', out.nodes, 'ребер', edges.length, 'км', km(() => true), 'на зебрах', km((e) => e.z >= 0), 'КБ', (JSON.stringify(out).length / 1000).toFixed(0));
console.log('переходи', crossings.map((c, i) => `${i}: сигнали ${c.sigs} смуг ${c.paths.length} ребер ${edges.filter((e) => e.z === i).length} ш.${c.half * 2}`).join(' | '));
if (process.argv[3]) {   // картинка для перевірки
  const g = 2, w = Math.floor(W / g), h = Math.floor(H / g), px = Buffer.alloc(w * h * 3), C = [[20, 20, 20], [90, 90, 95], [150, 150, 150], [190, 170, 150], [150, 140, 130], [110, 150, 90], [70, 110, 170], [200, 120, 120], [60, 40, 40], [70, 70, 75]];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px.set(C[mask[(h - 1 - j) * g * W + i * g]], (j * w + i) * 3);
  const dot = (x, y, c, r = 0) => { const i = Math.floor((x - vx0) * Q / g), j = h - 1 - Math.floor((y - vy0) * Q / g); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < h) px.set(c, ((j + b) * w + i + a) * 3); };
  for (const e of edges) { for (let i = 1; i < e.raw.length; i++) for (let t = 0; t < 1; t += 0.2) dot(...at(e.raw[i - 1], e.raw[i], t), e.z >= 0 ? [255, 255, 0] : [255, 30, 30], 1); dot(...e.raw[0], [0, 0, 255], 2); dot(...e.raw.at(-1), [0, 0, 255], 2); }
  writeFileSync(process.argv[3], Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), px]));
}
