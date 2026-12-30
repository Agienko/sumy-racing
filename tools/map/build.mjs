/**
 * Обробка карти: input/map.osm -> data/<ділянка>.json, готові квартали для гри.
 *   node tools/map/build.mjs [ділянка]
 * Координати: метри від origin, x на схід, y на північ. Дані © учасники OpenStreetMap, ODbL.
 *
 * Чого немає в карті, те позначено: heightSource, source, styleSource.
 * У дані йдуть лише дозволені теги. Військові, енергетичні й подібні об'єкти відкидаємо, назв установ не беремо.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ClipperLib from 'clipper-lib';
import earcut from 'earcut';
import { STALL, stalls as layout } from './lots.mjs';
import { readOsm } from './osm.mjs';
import { levels, plan } from './underpass.mjs';

const areaName = process.argv[2] ?? 'center', root = new URL('../../', import.meta.url);
const cfg = JSON.parse(readFileSync(new URL('areas.json', import.meta.url), 'utf8'))[areaName];

const { nodes, ways, rels } = readOsm(root, cfg.origin);

// ---------- фільтр чутливого ----------
const sensitive = (t) => t.military || t.landuse === 'military' || t.power || t.building === 'military' || t.man_made === 'surveillance' || /^(military|police|prison)$/.test(t.amenity ?? '') || /^(prosecutor|police|security|ministry)$/.test(t.government ?? '');

// ---------- полігони ----------
const C = ClipperLib, S = 1000, NZ = C.PolyFillType.pftNonZero;
const up = (p) => ({ X: Math.round(p[0] * S), Y: Math.round(p[1] * S) }), down = (p) => [p.X / S, p.Y / S];
const ring = (pts) => { const r = pts.map(up); if (!C.Clipper.Orientation(r)) r.reverse(); return r; };
const op = (type, a, b = []) => { const c = new C.Clipper(), out = new C.PolyTree(); c.AddPaths(a, C.PolyType.ptSubject, true); if (b.length) c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(type, out, NZ, NZ); return C.Clipper.PolyTreeToPaths(out); };
const union = (...a) => op(C.ClipType.ctUnion, a.flat()), minus = (a, ...b) => op(C.ClipType.ctDifference, a, b.flat()), and = (a, b) => op(C.ClipType.ctIntersection, a, b);
const offset = (paths, d, end = C.EndType.etClosedPolygon, join = C.JoinType.jtRound) => { const o = new C.ClipperOffset(2, 60); o.AddPaths(paths, join, end); const out = new C.Paths(); o.Execute(out, d * S); return out; };
const line = (pts, w, end = C.EndType.etOpenRound) => offset([pts.map(up)], w / 2, end);
const area = (paths) => paths.reduce((a, p) => a + C.Clipper.Area(p), 0) / S / S;
const box = ([a, b, c, d]) => [ring([[a, b], [c, b], [c, d], [a, d]])];
/** Індекс великих контурів: ребра розкладено по смугах 4 м, тож точку перевіряємо лише проти кількох ребер */
const ROW = 4 * S, indexes = new WeakMap();
const indexOf = (paths) => {
  let ix = indexes.get(paths); if (ix) return ix; ix = new Map();
  for (const r of paths) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (a.Y === b.Y) continue; for (let k = Math.floor(Math.min(a.Y, b.Y) / ROW); k <= Math.floor(Math.max(a.Y, b.Y) / ROW); k++) { const l = ix.get(k); if (l) l.push(a.X, a.Y, b.X, b.Y); else ix.set(k, [a.X, a.Y, b.X, b.Y]); } }
  indexes.set(paths, ix); return ix;
};
const inside = (p, paths) => {
  const q = up(p), l = indexOf(paths).get(Math.floor(q.Y / ROW)); if (!l) return false; let n = 0;
  for (let i = 0; i < l.length; i += 4) { const ay = l[i + 1], by = l[i + 3]; if ((ay > q.Y) === (by > q.Y)) continue; if (l[i] + ((q.Y - ay) / (by - ay)) * (l[i + 2] - l[i]) > q.X) n += by > ay ? 1 : -1; }
  return n > 0;
};
const bound = (paths) => { let a = 1e15, b = 1e15, c = -1e15, d = -1e15; for (const r of paths) for (const p of r) { a = Math.min(a, p.X); b = Math.min(b, p.Y); c = Math.max(c, p.X); d = Math.max(d, p.Y); } return [a, b, c, d]; };
const meet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const T0 = Date.now(), lap = (name) => { if (process.env.LAPS) console.log(((Date.now() - T0) / 1000).toFixed(1), name); };
/** Дерево контурів -> [зовнішній контур, ...дірки] */
const shapes = (paths) => { const c = new C.Clipper(), t = new C.PolyTree(); if (paths.length) c.AddPaths(paths, C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, t, NZ, NZ); return C.JS.PolyTreeToExPolygons(t).map((e) => [e.outer, ...e.holes].map((r) => r.map(down))); };
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
// ---------- рельєф ----------
/** Земля = трикутна сітка: клітинка поділена діагоналлю з південного заходу на північний схід. Усі шари ріжемо по її лініях, тож вони лягають на неї точно. */
const TR = JSON.parse(readFileSync(new URL('data/terrain.json', root), 'utf8')), CELL = TR.step;
const LINES = [(p) => p[0] / CELL, (p) => p[1] / CELL, (p) => (p[0] - p[1]) / CELL];
const onGrid = (paths) => {
  const v = [], idx = [], seen = new Map(), id = (x, y) => { const k = `${x},${y}`; let i = seen.get(k); if (i === undefined) { i = v.length / 2; seen.set(k, i); v.push(x, y); } return i; };
  const emit = (ps) => { for (const sh of shapes(ps)) { const flat = [], holes = []; sh.forEach((r, i) => { if (i) holes.push(flat.length / 2); flat.push(...r.flat()); }); const at = []; for (let i = 0; i < flat.length; i += 2) at.push(id(r3(flat[i]), r3(flat[i + 1]))); const t = earcut(flat, holes); for (let k = 0; k < t.length; k += 3) { const [a, b, c] = [at[t[k]], at[t[k + 1]], at[t[k + 2]]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); } } };
  const split = (ps, i0, j0, i1, j1) => {   // ділимо навпіл, доки не лишиться одна клітинка, тоді по діагоналі
    if (!ps.length) return;
    const q = (a, b, c, d) => and(ps, box([a * CELL, b * CELL, c * CELL, d * CELL]));
    if (i1 - i0 > 1 && i1 - i0 >= j1 - j0) { const m = (i0 + i1) >> 1; split(q(i0, j0, m, j1), i0, j0, m, j1); split(q(m, j0, i1, j1), m, j0, i1, j1); return; }
    if (j1 - j0 > 1) { const m = (j0 + j1) >> 1; split(q(i0, j0, i1, m), i0, j0, i1, m); split(q(i0, m, i1, j1), i0, m, i1, j1); return; }
    const [x0, y0, x1, y1] = [i0 * CELL, j0 * CELL, i1 * CELL, j1 * CELL]; emit(and(ps, [ring([[x0, y0], [x1, y0], [x1, y1]])])); emit(and(ps, [ring([[x0, y0], [x1, y1], [x0, y1]])]));
  };
  const c = cfg.view.map((u, i) => (i < 2 ? Math.floor(u / CELL) : Math.ceil(u / CELL)));
  split(C.Clipper.CleanPolygons(paths, 8).filter((p) => p.length > 2 && Math.abs(C.Clipper.Area(p)) / S / S > 0.02), ...c); return { v, i: idx };
};
/** Точки на лінії там, де вона перетинає сітку */
const lineOnGrid = (r) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], ts = new Set(); for (const f of LINES) { const p = f(a), q = f(b); for (let c = Math.floor(Math.min(p, q)) + 1; c < Math.max(p, q); c++) ts.add((c - p) / (q - p)); } return [a, ...[...ts].filter((t) => t > 1e-4 && t < 1 - 1e-4).sort((x, y) => x - y).map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])]; });
/** Шматок рельєфу для ділянки, у метрах відносно Альтанки. pads: рівні майданчики [x, y, радіус] */
const terrainFor = (rect, ref, pads, shape) => {
  const i0 = Math.floor((rect[0] - TR.x0) / CELL) - 1, j0 = Math.floor((rect[1] - TR.y0) / CELL) - 1, w = Math.ceil((rect[2] - rect[0]) / CELL) + 4, h = Math.ceil((rect[3] - rect[1]) / CELL) + 4, x0 = TR.x0 + i0 * CELL, y0 = TR.y0 + j0 * CELL;
  const near = (p) => TR.z[Math.round((p[1] - TR.y0) / CELL) * TR.w + Math.round((p[0] - TR.x0) / CELL)] / 100, zero = near(ref);
  const z = Array.from({ length: w * h }, (_, k) => TR.z[(j0 + Math.floor(k / w)) * TR.w + i0 + (k % w)] / 100 - zero);
  for (const [poly, wide] of pads) {   // poly: [зовнішній контур, ...дірки]; рівне все всередині й на wide метрів довкола, далі плавний перехід
    const d = z.map((_, k) => { const p = [x0 + (k % w) * CELL, y0 + Math.floor(k / w) * CELL]; if (inside(p, poly.map((r, i) => (i ? ring(r).reverse() : ring(r))))) return 0; let m = 1e9; for (const r of poly) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)); m = Math.min(m, Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1])); }); return m; });
    const inn = z.filter((_, k) => d[k] < CELL * 0.75).sort((a, b) => a - b), level = inn[inn.length >> 1];
    d.forEach((q, k) => { const t = Math.min(1, Math.max(0, (q - wide) / 20)); z[k] = level + (z[k] - level) * t * t * (3 - 2 * t); });
  }
  const base = z[Math.round((ref[1] - y0) / CELL) * w + Math.round((ref[0] - x0) / CELL)];   // нуль висоти = майданчик Альтанки
  const T = { x0, y0, step: CELL, w, h, z: z.map((v) => r3(v - base)), ref: r3(zero + base) }; shape(T); T.z = T.z.map(r3); return T;
};
const relRings = (rel) => {   // склеює відрізки зв'язку в кільця
  const make = (role) => {
    const left = rel.members.filter((m) => (m.role || 'outer') === role && ways.has(m.ref)).map((m) => [...ways.get(m.ref).refs]), out = [];
    while (left.length) {
      const cur = left.pop();
      for (let hit = true; hit && cur[0] !== cur.at(-1);) { hit = false; for (let i = 0; i < left.length; i++) { const s = left[i]; if (s[0] === cur.at(-1) || s.at(-1) === cur.at(-1)) { cur.push(...(s[0] === cur.at(-1) ? s : s.reverse()).slice(1)); left.splice(i, 1); hit = true; break; } } }
      if (cur[0] === cur.at(-1) && cur.every((r) => nodes.has(r))) out.push(cur.map((r) => nodes.get(r).p));
    }
    return out;
  };
  const o = make('outer'), i = make('inner'); return o.length ? minus(o.map(ring), i.map(ring)) : [];
};
const objects = [...[...ways.values()].filter((w) => w.closed).map((w) => ({ id: w.id, tags: w.tags, paths: () => [ring(w.pts)] })), ...rels.filter((r) => r.tags.type === 'multipolygon').map((r) => ({ id: 'r' + r.id, tags: r.tags, paths: () => relRings(r) }))];
const view = box(cfg.view), play = box(cfg.play);
const grab = (f) => objects.filter((o) => f(o.tags) && !sensitive(o.tags)).map((o) => ({ id: o.id, tags: o.tags, paths: and(o.paths(), view) })).filter((o) => o.paths.length);
const banned = union(...objects.filter((o) => sensitive(o.tags)).map((o) => o.paths()));

const num0 = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : undefined);
// ---------- вулиці ----------
const ROAD = { primary: 7, secondary: 7, tertiary: 7, residential: 6.5, unclassified: 6, primary_link: 5.5, secondary_link: 5.5, service: 4.5, living_street: 5.5 };
const touches = (pts) => pts.some(([x, y]) => x > cfg.view[0] && x < cfg.view[2] && y > cfg.view[1] && y < cfg.view[3]);
const streets = [], passages = new Map(Object.entries(cfg.passages ?? {}).filter(([k]) => k !== '_')), through = new Set([...passages.values()].map((p) => p.way));   // проїзди крізь будинки, для яких є арка
for (const w of ways.values()) {
  const t = w.tags, h = t.highway; if (!(h in ROAD) || !touches(w.pts) || w.pts.length < 2 || t.tunnel && !through.has(w.id) || t.access === 'private' && h !== 'service') continue;
  const lanes = Number(t.lanes) || (h === 'service' ? 1 : t.oneway === 'yes' ? 1 : 2);
  streets.push({ id: w.id, name: t.name ?? null, kind: h, lanes, lanesSource: t.lanes ? 'osm' : 'estimated', oneway: t.oneway === 'yes', maxspeed: Number(t.maxspeed) || (h === 'service' ? 20 : 50), width: Number(t.lanes) ? lanes * 3.4 + 0.6 : ROAD[h], pts: w.pts });
}
// ширина провулків у мапі не вказана: якщо припущена зачіпає будинок, звужуємо вулицю
{
  const sides = [...ways.values()].filter((w) => w.tags.building && touches(w.pts)).flatMap((w) => w.pts.slice(1).map((p, i) => [w.pts[i], p])), near = (p, a, b) => { const e = [b[0] - a[0], b[1] - a[1]], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1))); return Math.hypot(a[0] + e[0] * t - p[0], a[1] + e[1] * t - p[1]); }, told = [];
  for (const s of streets) {
    if (s.lanesSource === 'osm' || s.kind === 'service') continue;
    let d = 99; for (let i = 1; i < s.pts.length; i++) { const [a, b] = [s.pts[i - 1], s.pts[i]], r = s.width / 2 + 1; for (const [p, q] of sides) { if (Math.max(p[0], q[0]) < Math.min(a[0], b[0]) - r || Math.min(p[0], q[0]) > Math.max(a[0], b[0]) + r || Math.max(p[1], q[1]) < Math.min(a[1], b[1]) - r || Math.min(p[1], q[1]) > Math.max(a[1], b[1]) + r) continue; d = Math.min(d, near(p, a, b), near(q, a, b), near(a, p, q), near(b, p, q)); } }
    if (d < s.width / 2 + 0.5) { const was = s.width; s.width = Math.max(3.4, Math.min(s.width, 2 * (d - 0.5))); if (s.width < 5.4) s.lanes = 1; told.push(`${s.name} ${was}->${s.width.toFixed(1)} (${d.toFixed(1)})`); }
  }
  console.log('звужено біля будинків', told.join(', '));
}
const buffers = new Map(streets.map((s) => [s, line(s.pts, s.width)]));
const boxOf = new Map([...buffers].map(([s, b]) => [s, bound(b)])), around = (box, f) => streets.filter((q) => meet(boxOf.get(q), box) && f(q)).map((q) => buffers.get(q));
let road = union(...buffers.values()); road = and(offset(offset(road, 4), -4), view);   // заокруглені кути перехресть
road = union(road.filter((p) => C.Clipper.Orientation(p) || Math.abs(C.Clipper.Area(p)) / S / S > 6));
const mainRoad = union(...streets.filter((s) => s.kind !== 'service').map((s) => buffers.get(s)));

lap('вулиці');
// ---------- вода й мости ----------
/** Водойма: контур і рівень води. Дрібне (фонтани, ставочки до 200 м²) лежить просто на вирівняній землі. */
const bodies = shapes(union(...grab((t) => t.natural === 'water' && t.water !== 'fountain').map((o) => o.paths))).map((s) => ({ poly: s.map((r, i) => (i ? ring(r).reverse() : ring(r))) })).filter((b) => area(b.poly) > 200);
/** Річки, які на карті лише лінія: смуга сталої ширини (припущення), рівень падає за течією */
const lakes = union(...bodies.map((b) => b.poly));
for (const w of ways.values()) if (w.tags.waterway === 'river' && !w.tags.tunnel && touches(w.pts) && !/^(Псел)$/.test(w.tags.name ?? '')) {
  const wide = num0(w.tags.width) ?? (w.tags.name === 'Сумка' ? 9 : 4);
  for (const s of shapes(minus(and(line(w.pts, wide), view), lakes, minus(road, union(...[...ways.values()].filter((q) => q.tags.bridge && q.tags.highway && touches(q.pts)).map((q) => line(q.pts, 30))))))) { const poly = s.map((r, i) => (i ? ring(r).reverse() : ring(r))); if (area(poly) > 60) bodies.push({ poly, stream: w.pts }); }
}
const wetAll = union(...bodies.map((b) => b.poly)), decks = [];
{
  const spans = [...ways.values()].filter((w) => (w.tags.bridge || w.tags.man_made === 'bridge') && touches(w.pts)).map((w) => ({ w, foot: !(w.tags.highway in ROAD), paths: w.tags.man_made === 'bridge' ? [ring(w.pts)] : line(w.pts, w.tags.highway in ROAD ? (streets.find((s) => s.id === w.id)?.width ?? 7) + 1 : num0(w.tags.width) ?? 3, C.EndType.etOpenButt) }));
  for (const s of shapes(and(offset(offset(union(...spans.map((q) => q.paths)), 3), -3), view))) {
    const poly = s.map((r, i) => (i ? ring(r).reverse() : ring(r))); if (area(and(poly, wetAll)) < 4) continue;
    const own = spans.filter((q) => area(and(q.paths, poly)) > 1), main = own.filter((q) => q.w.tags.highway).sort((a, b) => a.foot - b.foot || b.w.pts.length - a.w.pts.length || 0)[0];
    const same = own.filter((q) => q.w.tags.highway && q.foot === main.foot).flatMap((q) => q.w.pts), far = same.reduce((m, p) => same.reduce((n, q) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); return d > n.d ? { d, p, q } : n; }, m), { d: 0 });
    const d = [(far.q[0] - far.p[0]) / far.d, (far.q[1] - far.p[1]) / far.d], ts = s[0].map((p) => (p[0] - far.p[0]) * d[0] + (p[1] - far.p[1]) * d[1]), t0 = Math.min(...ts), t1 = Math.max(...ts);
    decks.push({ poly, rail: own.map((q) => cfg.rails?.[q.w.id]).find(Boolean) ?? null, foot: main.foot, a: [far.p[0] + d[0] * t0, far.p[1] + d[1] * t0], b: [far.p[0] + d[0] * t1, far.p[1] + d[1] * t1], outline: s[0] });
  }
}
const deckAll = union(...decks.map((d) => d.poly)), noDeck = (p) => (decks.length ? minus(p, deckAll) : p), dry = (p) => !inside(p, wetAll) && !inside(p, deckAll);
lap('мости');
// ---------- будинки ----------
const LEVEL = 3.3, parts = grab((t) => t['building:part'] && t['building:part'] !== 'no'), blds = [], swaps = [];
/** Зрізаний ріг: в OSM будинок намальовано з гострим */
const chamfer = (paths, { at, cut }) => {
  const r = shapes(paths)[0][0], n = r.length, far = (p) => Math.hypot(p[0] - at[0], p[1] - at[1]), i = r.reduce((m, p, j) => (far(p) < far(r[m]) ? j : m), 0), c = r[i];
  const along = (e) => { const l = Math.hypot(e[0] - c[0], e[1] - c[1]); return [c[0] + ((e[0] - c[0]) * cut) / l, c[1] + ((e[1] - c[1]) * cut) / l]; }, u = along(r[(i + n - 1) % n]), v = along(r[(i + 1) % n]);
  return [ring([u, [3 * c[0] - u[0] - v[0], 3 * c[1] - u[1] - v[1]], v])];
};
const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : undefined);
for (const b of grab((t) => t.building && t.building !== 'no' && t.building !== 'roof')) {
  if (area(and(b.paths, banned)) > 1) continue;
  const A = area(b.paths); if (A < 12) continue;
  const bb = bound(b.paths), own = parts.filter((p) => meet((p.box ??= bound(p.paths)), bb) && area(and(p.paths, b.paths)) > 0.9 * area(p.paths) && (num(p.tags['building:levels']) || num(p.tags.height)));
  const covered = own.length ? area(union(...own.map((p) => p.paths))) / A : 0;
  const kind = cfg.landmarks[b.id] ?? null, whole = cfg.whole.includes(b.id) && own.length, late = cfg.late?.includes(b.id), cut = cfg.chamfers?.[b.id];   // пам'ятка зі складених частин: один контур, частини знає її модель
  const make = (src, paths, whole, out) => {
    const t = { ...src.tags }, lv = num(t['building:levels']), min = num(t.min_height) ?? (num(t['building:min_level']) ?? 0) * LEVEL;
    const h = num(t.height), a = area(paths);
    const st = cfg.styles[b.id] ?? {}, levels = st.levels ?? lv ?? (h ? Math.max(1, Math.round((h - 1.5) / LEVEL)) : a < 90 ? 1 : 2);
    const roof = st.roof ?? (/^(hipped|gabled|flat|round|pyramidal)$/.test(t['roof:shape'] ?? b.tags['roof:shape'] ?? '') ? (t['roof:shape'] ?? b.tags['roof:shape']) : levels <= 2 && a < 700 ? 'gabled' : 'flat');
    for (const sh of shapes(paths)) out.push({
      id: src.id === b.id ? b.id : `${b.id}/${src.id}`, pts: sh.map((r) => r.map((p) => p.map(r3))), area: r2(a), levels, base: r2(min),
      landmark: cfg.landmarks[`${b.id}/${src.id}`] ?? kind, ...(whole ? { parts: own.map((p) => ({ id: p.id, pts: shapes(p.paths)[0][0].map((q) => q.map(r3)) })) } : {}), dome: st.dome ?? false, ...(st.blank ? { blank: st.blank } : {}), ...(passages.has(b.id) ? { passage: (({ way, ...p }) => ({ a: ways.get(way).pts[0].map(r3), b: ways.get(way).pts.at(-1).map(r3), ...p }))(passages.get(b.id)) } : {}),
      wall: r2(Math.max(min + 2.6, h && !lv && !st.levels ? h - (roof === 'flat' ? 0.6 : 2) : levels * LEVEL + 0.9)), heightSource: st.levels ? 'photo' : h ? 'osm' : lv ? 'levels' : 'estimated',
      roof, roofSource: st.roof ? 'photo' : t['roof:shape'] || b.tags['roof:shape'] ? 'osm' : 'estimated',
      use: /apartments|house|residential/.test(b.tags.building) ? 'home' : /retail|commercial/.test(b.tags.building) || b.tags.shop || b.tags.amenity === 'cafe' ? 'shop' : /office/.test(b.tags.building) ? 'office' : 'public',
      style: st.style ?? (levels >= 9 ? 'tower' : levels >= 4 ? 'soviet' : levels <= 1 ? 'kiosk' : 'classic'), color: st.color ?? null, styleSource: st.source ?? 'estimated',
    });
  };
  for (const src of covered > 0.75 && (!whole || late) ? own : [b]) make(src, src.paths, whole && !late, blds);
  if (late || cut) { const p = cut ? minus(b.paths, chamfer(b.paths, cut)) : b.paths, out = []; make(b, p, whole, out); swaps.push({ id: b.id, out, paths: p, free: minus(b.paths, p) }); }
}
// дах: контури, що звужуються до гребеня. Висота = відстань від краю * нахил
for (const b of blds) {
  if (b.roof === 'flat') continue;
  const poly = b.pts.map((r, i) => (i ? ring(r).reverse() : ring(r))), inset = (d) => offset(poly, d, C.EndType.etClosedPolygon, C.JoinType.jtMiter);
  let lo = 0, hi = 40; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; inset(-m).length ? (lo = m) : (hi = m); }
  const over = b.style === 'kiosk' ? 0.25 : 0.45, rise = Math.min(b.style === 'redbands' ? 3.4 : 4.2, (lo + over) * 0.5), v = [], idx = [], N = 7;
  const lv = Array.from({ length: N + 1 }, (_, i) => -over + ((lo + over) * i) / N * 0.985);
  const rings = lv.map((d) => inset(-d)), hAt = (i) => (rise * i) / N;
  for (let i = 0; i <= N; i++) {
    const key = new Map(); if (i < N) for (const r of rings[i + 1]) for (const p of r) key.set(`${p.X},${p.Y}`, 1);
    const g = i < N ? minus(rings[i], rings[i + 1]) : rings[N];
    for (const sh of shapes(g)) { const flat = [], holes = []; sh.forEach((r, k) => { if (k) holes.push(flat.length / 2); flat.push(...r.flat()); }); const base = v.length / 3; for (let k = 0; k < flat.length; k += 2) v.push(r3(flat[k]), r3(flat[k + 1]), r3(hAt(i < N && key.has(`${Math.round(flat[k] * S)},${Math.round(flat[k + 1] * S)}`) ? i + 1 : i))); for (const q of earcut(flat, holes)) idx.push(base + q); }
  }
  b.roofMesh = { v, i: idx }; b.rise = r2(rise);
}
lap('будинки');
const footprints = union(...blds.map((b) => b.pts.map((r, i) => (i ? ring(r).reverse() : ring(r)))));

// ---------- земля: шари, що не перетинаються ----------
const by = (f) => union(...grab(f).map((o) => o.paths));
const alt = ways.get(cfg.altanka).pts, altC = [0, 1].map((k) => alt.slice(0, -1).reduce((a, p) => a + p[k], 0) / (alt.length - 1) + cfg.altankaShift[k]);   // центр купола, а не контуру зі сходами
const water = minus(by((t) => (t.amenity === 'fountain' && t.name !== undefined) || t.natural === 'water' || (t.amenity === 'fountain' && t.drinking_water)), noDeck(road));
const walkW = (t) => num(t.width) ?? (t.highway === 'pedestrian' ? 9 : t.highway === 'steps' ? 2.5 : t.surface === 'paving_stones' ? 3.2 : 2.2);
const plazaL = [], walkL = [];
for (const w of ways.values()) {
  const t = w.tags; if (!/^(footway|pedestrian|path|steps)$/.test(t.highway ?? '') || t.footway === 'crossing' || !touches(w.pts) || w.pts.length < 2 || t.indoor || t.tunnel) continue;
  const g = w.closed && t.area === 'yes' ? [ring(w.pts)] : line(w.pts, walkW(t)); (t.surface === 'paving_stones' || t.highway === 'pedestrian' || t.footway === 'sidewalk' ? plazaL : walkL).push(g);
}
const onDeck = minus(deckAll, road); for (const k of [onDeck]) walkL.push(k);
const kerb = and(minus(offset(road, 0.2), road), view), noRoad = [...road, ...kerb], green0 = by((t) => t.landuse === 'grass' || t.leisure === 'park' || t.leisure === 'garden' || t.natural === 'wood' || t.natural === 'grassland' || t.natural === 'scrub');
const beds = minus(by((t) => t.leisure === 'garden'), noRoad);
// майданчик довкола Альтанки: на фото замощене коло з клумбами біля самого цоколя
const circle = (c, r, n = 48) => ring(Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * 2 * Math.PI), c[1] + r * Math.sin((i / n) * 2 * Math.PI)]));
const pave = union(...plazaL, by((t) => t.highway === 'pedestrian'), [circle(altC, 13)]);
let plaza = minus(pave, noRoad, water, deckAll, beds);
const side = minus(offset(mainRoad, 3.2), green0);
plaza = minus(and(union(plaza, minus(side, noRoad, water)), view), deckAll);
const small = blds.filter((b) => b.levels <= 2 && b.area < 260 && b.use !== 'shop'), bigPrints = union(...blds.filter((b) => !small.includes(b)).map((b) => b.pts.map((r, i) => (i ? ring(r).reverse() : ring(r)))));   // приватна садиба: довкола трава, а не асфальт
const walk = minus(and(union(...walkL, minus(offset(bigPrints, 1.4), green0)), view), noRoad, plaza, minus(water, deckAll), beds);
const grass = minus(and(green0, view), noRoad, plaza, walk, water, deckAll, beds);
const rest = minus(view, noRoad, plaza, walk, grass, water, deckAll, beds);
const yard = and(rest, offset(union(bigPrints, mainRoad), 7)), wild = minus(rest, yard);
const ground = { road, kerb, plaza, walk: union(walk, yard), grass: union(grass, wild), water: minus(water, wetAll), beds };

lap('земля');
// ---------- розмітка ----------
const crossings = [...nodes.values()].filter((n) => n.tags.highway === 'crossing' && inside(n.p, play));
const marks = [], dirAt = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const cross = [];
for (const c of crossings) {
  const s = streets.find((q) => ways.get(q.id).refs.includes(c.id)); if (!s) continue;
  const d = dirAt(s.pts, ways.get(s.id).refs.indexOf(c.id)), n = [-d[1], d[0]], quad = (u0, u1, v0, v1) => ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [c.p[0] + d[0] * u + n[0] * v, c.p[1] + d[1] * u + n[1] * v]));
  cross.push({ x: r2(c.p[0]), y: r2(c.p[1]), dir: d.map(r3), width: s.width, signals: c.tags.crossing === 'traffic_signals' });
  for (let v = -s.width / 2 + 0.4; v < s.width / 2 - 0.4; v += 1) marks.push(...minus([quad(-2, 2, v, v + 0.5)], union(...around(boxOf.get(s), (q) => q !== s && q.name !== s.name))));
}
const crossArea = cross.map((c) => circle([c.x, c.y], 3.4 + c.width * 0.18));
const lateral = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], [x, y] = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(x, y); return [p[0] - (y / l) * d, p[1] + (x / l) * d]; });
const along = (pts, step, len, f) => { let s = 0, next = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next < s + l) { const t0 = (next - s) / l, t1 = Math.min(1, (next + len - s) / l); f(a, b, t0, t1); next += step; } s += l; } };
const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], flat = C.EndType.etOpenButt;
/** Осьова: скільки смуг праворуч від неї і її відступ від середини вулиці. На вулицях із doubleLine вона ділить зустрічні потоки так само, як смуги в traffic.mjs */
const isTwin = (s) => !s.oneway && (cfg.doubleLine ?? []).includes(s.name), axisAt = (s) => (isTwin(s) && parseInt(ways.get(s.id).tags['lanes:forward'])) || Math.ceil(s.lanes / 2), axisOff = (s) => -s.width / 2 + 0.3 + ((s.width - 0.6) / s.lanes) * axisAt(s);
/** Де вулиця змінює кількість смуг, подвійна осьова за 15 м плавно сходиться до спільної точки. З'їзди (link) її не переривають: вони вливаються праворуч. Більший зсув буває лише на перехресті зі смугою для повороту, там лінія й так перервана. */
const twinAxis = (s) => {
  const d = axisOff(s), refs = ways.get(s.id).refs, meet = (q) => (q && Math.abs(axisOff(q) - d) < 2.5 ? (axisOff(q) + d) / 2 : d), others = streets.filter((q) => q !== s && q.name === s.name && isTwin(q));
  const e0 = meet(others.find((q) => ways.get(q.id).refs.at(-1) === refs[0])), e1 = meet(others.find((q) => ways.get(q.id).refs[0] === refs.at(-1)));
  const run = [0]; for (let i = 1; i < s.pts.length; i++) run.push(run[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
  const L = run.at(-1), T = Math.min(15, L / 2), stops = [...new Set([...run, T, L - T])].sort((a, b) => a - b);
  const pts = stops.map((u) => { const i = Math.max(1, run.findIndex((v) => v >= u)); return at(s.pts[i - 1], s.pts[i], (u - run[i - 1]) / (run[i] - run[i - 1])); });
  const off = stops.map((u) => d + (e0 - d) * Math.max(0, 1 - u / T) + (e1 - d) * Math.max(0, 1 - (L - u) / T));
  return [0.14, -0.14].map((g) => pts.map((_, i) => lateral(pts, off[i] + g)[i]));
};
for (const s of streets) {
  if (s.kind === 'service' || s.kind.endsWith('link') || s.lanes < 2 || !touches(s.pts)) continue;
  const lw = (s.width - 0.6) / s.lanes, others = [...union(...around(boxOf.get(s), (q) => q !== s && (q.name !== s.name || q.kind !== s.kind))), ...crossArea], solidAt = axisAt(s), out = [];
  for (let k = 1; k < s.lanes; k++) {
    const l = lateral(s.pts, -s.width / 2 + 0.3 + lw * k);
    if (k === solidAt && !s.oneway) { if (isTwin(s)) for (const q of twinAxis(s)) marks.push(...minus(line(q, 0.13, flat), [...union(...around(boxOf.get(s), (o) => o.name !== s.name && !o.kind.endsWith('link'))), ...crossArea])); else out.push(...line(l, 0.13, flat)); } else along(l, 9, 3, (a, b, t0, t1) => out.push(...line([at(a, b, t0), at(a, b, t1)], 0.13, flat)));
  }
  if (out.length) marks.push(...minus(out, others));
}
/** Огорожа між двома проїзними частинами: лінія з карти, поправлена так, щоб стояти рівно посередині між осями вулиць. Обабіч суцільні лінії. */
const fences = (cfg.fences ?? []).map(({ way, between }) => {
  const nearest = (r, p) => r.slice(1).reduce((m, b, i) => { const a = r[i], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, q = at(a, b, Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2))), d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < m[0] ? [d, q] : m; }, [1e9, p])[1];
  const w = ways.get(way).pts, axes = between.map((id) => ways.get(id).pts), out = []; for (let i = 1; i < w.length; i++) for (let k = i > 1 ? 1 : 0; k <= 8; k++) { const p = at(w[i - 1], w[i], k / 8), [a, b] = axes.map((r) => nearest(r, p)); out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  for (const s of [1, -1]) marks.push(...minus(line(lateral(out, s * 0.75), 0.13, flat), crossArea));
  return out.map((p) => p.map(r3));
});
ground.marking = and(and(union(marks), road), box(cfg.play.map((v, i) => v + (i < 2 ? -120 : 120))));

lap('розмітка');
// ---------- дерева, ліхтарі, лавки ----------
let seed = 5; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const trees = [], nearRoad = offset(road, 1.6), nearBld = offset(footprints, 3), hard = offset(union(plaza, walk, water, beds), 0.6), altKeep = [circle(altC, 14)];
const forest = new Map(), spot = (x, y) => `${Math.floor(x / 24)},${Math.floor(y / 24)}`;
const free = (p, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of forest.get(spot(p[0] + i * 24, p[1] + j * 24)) ?? []) if (Math.hypot(t.x - p[0], t.y - p[1]) <= d) return false; return true; };
const kindOf = (t) => (t.leaf_type === 'needleleaved' ? 'spruce' : t.leaf_type === 'broadleaved' ? 'broad' : rnd() < 0.2 ? 'spruce' : 'broad');
const put = (p, kind, source) => { const t = { x: r2(p[0]), y: r2(p[1]), kind, scale: r2(0.85 + rnd() * 0.4), turn: r2(rnd() * 6.28), source }, k = spot(t.x, t.y); trees.push(t); if (forest.has(k)) forest.get(k).push(t); else forest.set(k, [t]); };
for (const n of nodes.values()) if (n.tags.natural === 'tree' && inside(n.p, view) && !inside(n.p, road) && dry(n.p)) put(n.p, kindOf(n.tags), 'osm');
for (const w of ways.values()) if (w.tags.natural === 'tree_row' && touches(w.pts)) along(w.pts, 6.5, 0, (a, b, t) => { const p = at(a, b, t); if (inside(p, view) && !inside(p, road) && dry(p)) put(p, kindOf(w.tags), 'osm-row'); });
const scatter = (paths, tags, step, source) => {   // карта знає ділянку з деревами, але не кожне дерево
  for (const sh of shapes(paths)) { const xs = sh[0].map((p) => p[0]), ys = sh[0].map((p) => p[1]), one = sh.map((r, i) => (i ? ring(r).reverse() : ring(r))), n = (area(one) / step / step) * 6;
    for (let i = 0; i < n; i++) { const p = [Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys))], far = !inside(p, play); if (inside(p, one) && dry(p) && !inside(p, nearRoad) && !inside(p, nearBld) && !inside(p, altKeep) && (far || !inside(p, hard)) && free(p, far ? step * 1.35 : step)) put(p, kindOf(tags), source); } }
};
for (const o of grab((t) => t.natural === 'wood')) scatter(o.paths, o.tags, 6, 'generated-in-wood');
scatter(by((t) => t.leisure === 'park'), {}, 13, 'generated-in-park');
scatter(and(wild, view), {}, 17, 'generated-in-yard');
lap('дерева');
const roadHalf = offset(road, 0.5), roadOne = offset(road, 1), roadPole = offset(road, 0.4);
const lamps = [], lampFree = (p, d) => lamps.every((l) => Math.hypot(l.x - p[0], l.y - p[1]) > d);
const lamp = (p, kind, dir, source) => lamps.push({ x: r2(p[0]), y: r2(p[1]), kind, dir: r3(dir), source });
for (const n of nodes.values()) if (n.tags.highway === 'street_lamp' && inside(n.p, view) && !inside(n.p, road)) n.id === cfg.loveLamp?.node ? lamp(n.p, 'love', (cfg.loveLamp.faces * Math.PI) / 180, 'osm') : lamp(n.p, 'park', 0, 'osm');
const lampArea = box(cfg.play.map((v, i) => v + (i < 2 ? -60 : 60)));
for (const s of streets) {
  if (s.kind === 'service' || s.kind.endsWith('link')) continue; let k = 0;
  along(s.pts, s.width > 10 ? 16 : 26, 0, (a, b, t) => {
    const p = at(a, b, t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], sd = k++ % 2 ? 1 : -1;
    const q = [p[0] + n[0] * sd * (s.width / 2 + 0.9), p[1] + n[1] * sd * (s.width / 2 + 0.9)];
    if (inside(q, lampArea) && !inside(q, roadHalf) && !inside(q, footprints) && (dry(q) || inside(q, deckAll)) && lampFree(q, 20)) lamp(q, 'street', Math.atan2(-n[1] * sd, -n[0] * sd), 'generated');
  });
}
for (const w of ways.values()) if (w.tags.highway === 'footway' && w.tags.surface === 'paving_stones' && touches(w.pts)) along(lateral(w.pts, 2.1), 17, 0, (a, b, t) => { const p = at(a, b, t); if (inside(p, play) && dry(p) && inside(p, by.park ??= by((q) => q.leisure === 'park')) && !inside(p, roadOne) && !inside(p, plaza) && lampFree(p, 13) && Math.hypot(p[0] - altC[0], p[1] - altC[1]) > 9) lamp(p, 'park', 0, 'generated'); });
for (const s of [-1, 1]) for (const d of [-1, 1]) { const p = [altC[0] + s * 8.6, altC[1] + d * 8.6]; if (lampFree(p, 8)) lamp(p, 'park', 0, 'photo'); }
// дерева не стоять у ліхтарях
for (let i = trees.length - 1; i >= 0; i--) if (lamps.some((l) => Math.hypot(l.x - trees[i].x, l.y - trees[i].y) < 1.6)) trees.splice(i, 1);
const benches = [...nodes.values()].filter((n) => n.tags.amenity === 'bench' && inside(n.p, view)).map((n) => {
  let best = 1e9, dir = 0; for (const w of ways.values()) if (/^(footway|path|pedestrian)$/.test(w.tags.highway ?? '')) for (let i = 1; i < w.pts.length; i++) { const [a, b] = [w.pts[i - 1], w.pts[i]], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((n.p[0] - a[0]) * (b[0] - a[0]) + (n.p[1] - a[1]) * (b[1] - a[1])) / l2)), q = at(a, b, t), d = Math.hypot(q[0] - n.p[0], q[1] - n.p[1]); if (d < best) { best = d; dir = Math.atan2(q[1] - n.p[1], q[0] - n.p[0]); } }
  return { x: r2(n.p[0]), y: r2(n.p[1]), dir: r3(dir), source: 'osm' };
});
const signals = [...nodes.values()].filter((n) => (n.tags.highway === 'traffic_signals' || n.tags.crossing === 'traffic_signals') && inside(n.p, play)).flatMap((n) => {
  const s = streets.find((q) => ways.get(q.id).refs.includes(n.id)); if (!s) return []; const d = dirAt(s.pts, ways.get(s.id).refs.indexOf(n.id));
  return [1, -1].map((k) => { let r = s.width / 2 + 0.7, p; do { p = [n.p[0] + d[1] * k * r, n.p[1] - d[0] * k * r]; r += 0.5; } while (inside(p, roadPole) && r < 25); return { x: r2(p[0]), y: r2(p[1]), dir: r3(Math.atan2(-d[1] * k, -d[0] * k)) }; }).filter((q) => !inside([q.x, q.y], road));
}).filter((s, i, a) => a.findIndex((q) => Math.hypot(q.x - s.x, q.y - s.y) < 4) === i);
// де вулиця виходить за межі етапу, стоїть загородження
const barriers = [], [px0, py0, px1, py1] = cfg.play;
for (const s of streets) for (let i = 1; i < s.pts.length; i++) { const [a, b] = [s.pts[i - 1], s.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const [k, v] of [[0, px0], [0, px1], [1, py0], [1, py1]]) if ((a[k] - v) * (b[k] - v) < 0) { const p = at(a, b, (v - a[k]) / (b[k] - a[k])); if (p[0] >= px0 - 1 && p[0] <= px1 + 1 && p[1] >= py0 - 1 && p[1] <= py1 + 1) barriers.push({ x: r2(p[0]), y: r2(p[1]), dir: r3(Math.atan2(b[1] - a[1], b[0] - a[0])), width: r2(s.width) }); } }
const bollards = [];
for (const [id, dist, wid] of cfg.bollards) { let left = dist; const w = ways.get(id).pts; for (let i = 1; i < w.length; i++) { const l = Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]); if (left > l) { left -= l; continue; } const p = at(w[i - 1], w[i], left / l), n = [-(w[i][1] - w[i - 1][1]) / l, (w[i][0] - w[i - 1][0]) / l]; for (let v = -wid / 2; v <= wid / 2; v += 1.6) { const q = [p[0] + n[0] * v, p[1] + n[1] * v]; if (!inside(q, footprints) && !inside(q, road)) bollards.push(q.map(r2)); } break; } }

for (const w of ways.values()) if (w.tags.highway === 'pedestrian' && w.tags.area !== 'yes' && touches(w.pts)) w.refs.forEach((r, i) => {   // де пішохідна вулиця виходить на проїзну, стоять стовпчики
  const s = streets.find((q) => ways.get(q.id).refs.includes(r)); if (!s || !nodes.has(r) || !inside(nodes.get(r).p, play)) return;
  for (const k of [-1, 1]) { if (!w.pts[i + k]) continue; const a = w.pts[i], b = w.pts[i + k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = [a[0] + u[0] * (s.width / 2 + 2.5), a[1] + u[1] * (s.width / 2 + 2.5)]; for (let v = -6; v <= 6; v += 1.6) { const q = [p[0] - u[1] * v, p[1] + u[0] * v]; if (!inside(q, footprints) && !inside(q, roadHalf) && dry(q) && bollards.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 1.2)) bollards.push(q.map(r2)); } }
});
/** Ряд стовпчиків уздовж заданої ламаної; де проїзд, там розрив */
for (const { pts, step } of cfg.bollardLines ?? []) for (let i = 1, left = 0; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); for (; left <= l; left += step) { const q = at(pts[i - 1], pts[i], left / l); if (!inside(q, footprints) && !inside(q, roadHalf) && dry(q)) bollards.push(q.map(r2)); } left -= l; }
/** Окремі тверді предмети: контур для фізики й перехожих, вигляд дає street.py або модель будинку */
const solids = (cfg.solids ?? []).map(({ kind, at: c, r, way, height, pts }) => ({ kind, height, pts: (pts ?? (way ? ways.get(way).pts.slice(0, -1) : Array.from({ length: 6 }, (_, i) => [c[0] + r * Math.cos((i * Math.PI) / 3), c[1] + r * Math.sin((i * Math.PI) / 3)]))).map((p) => p.map(r3)) }));
// уточнені контури будинків. Теж після дерев: інакше по всьому місту зсунулися б випадкові числа
for (const { id, out, paths, free } of swaps) {
  const i = blds.findIndex((b) => b.id.split('/')[0] === id), old = blds.filter((b) => b.id.split('/')[0] === id); blds.splice(i, 1, ...out); for (const b of old.slice(1)) blds.splice(blds.indexOf(b), 1);
  ground.plaza = union(ground.plaza, minus(free, noRoad, ground.walk, ground.grass)); const near = offset(paths, 1.5); for (const list of [trees, lamps, benches]) for (let k = list.length - 1; k >= 0; k--) if (inside([list[k].x, list[k].y], near)) list.splice(k, 1);
}
// пам'ятки, що не будинки: фонтан, скульптура. Для фізики й людей це тверде тіло. Додаємо їх після дерев, щоб не зсунути випадкові числа
for (const [id, m] of Object.entries(cfg.monuments ?? {})) {
  const turn = ((m.turn ?? 0) * Math.PI) / 180, way = m.at ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [m.at[0] + (x * Math.cos(turn) * m.size - y * Math.sin(turn) * (m.depth ?? m.size)) / 2, m.at[1] + (x * Math.sin(turn) * m.size + y * Math.cos(turn) * (m.depth ?? m.size)) / 2]) : ways.get(id).pts;
  const pts = offset([ring(way)], m.grow ?? 0, C.EndType.etClosedPolygon, C.JoinType.jtMiter), sh = shapes(pts)[0], keep = offset(pts, m.clear ?? 1.5);
  ground.water = minus(ground.water, pts); ground.plaza = union(ground.plaza, minus(pts, noRoad)); for (const k of ['walk', 'grass', 'beds']) ground[k] = minus(ground[k], pts);
  for (const list of [trees, lamps, benches]) for (let i = list.length - 1; i >= 0; i--) if (inside([list[i].x, list[i].y], keep)) list.splice(i, 1);
  blds.push({ id, pts: sh.map((r) => r.map((p) => p.map(r3))), area: r2(area(pts)), levels: 1, base: 0, landmark: m.kind, dome: false, wall: m.height, heightSource: 'photo', roof: 'flat', roofSource: 'photo', use: 'public', style: 'classic', color: null, styleSource: 'photo' });
}
/** Відкриті місця за фото: вигадані дерева звідси прибираємо, дерева з карти лишаються */
for (const { pts } of cfg.clearings ?? []) for (let i = trees.length - 1; i >= 0; i--) if (trees[i].source !== 'osm' && inside([trees[i].x, trees[i].y], [ring(pts)])) trees.splice(i, 1);
for (const p of cfg.planted?.spruce ?? []) trees.push({ x: r2(p[0]), y: r2(p[1]), kind: 'spruce', scale: 1.1, turn: 0, source: 'photo' });
/** Фонтан урівень із бруківкою: замість водойми замощене коло. Після дерев, з тієї самої причини */
const splash = cfg.splash ? (({ way, ring: wide, pave: r, height }) => {
  const p = ways.get(way).pts.slice(0, 4), c = [0, 1].map((k) => p.reduce((a, q) => a + q[k], 0) / 4), disc = [circle(c, r)], half = p.reduce((a, q) => a + Math.hypot(q[0] - c[0], q[1] - c[1]), 0) / 4 / Math.SQRT2;
  ground.plaza = union(ground.plaza, minus(disc, noRoad)); for (const k of ['water', 'walk', 'grass', 'beds']) ground[k] = minus(ground[k], disc);
  for (const list of [trees, lamps, benches]) for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i].x - c[0], list[i].y - c[1]) < r) list.splice(i, 1);
  return { at: c.map(r3), turn: r3(Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0])), half: r2(half), ring: wide, height };
})(cfg.splash) : null;
/** Підземний перехід: над сходами земля відкрита, довкола них асфальт. Після дерев, з тієї самої причини */
const under = cfg.underpass ? plan(cfg.underpass) : null, pits = under ? union(under.runs.filter((r) => !r.end).map((r) => ring(r.pts))) : [];
if (under) {
  if (area(and(pits, road)) > 0.01) throw new Error('сходи переходу зачіпають дорогу');
  const apron = minus(offset(pits, 1.4), noRoad, ground.plaza, deckAll); ground.walk = minus(union(ground.walk, apron), pits); ground.plaza = minus(ground.plaza, pits); for (const k of ['grass', 'beds']) ground[k] = minus(ground[k], apron, pits);
  const keep = offset(pits, 1); for (const list of [trees, lamps, benches]) for (let i = list.length - 1; i >= 0; i--) if (inside([list[i].x, list[i].y], keep)) list.splice(i, 1);
  for (let i = bollards.length - 1; i >= 0; i--) if (inside(bollards[i], keep)) bollards.splice(i, 1);
}
/** Стоянки з карти: асфальт урівень із дорогою, розмітка й місця. Після дерев, з тієї самої причини. Машини на місця ставить parking.mjs */
const stalls = [], streetRoad = road;
{
  const skip = new Set(cfg.parking.skip.ways), lanes = streets.map((s) => [s.pts, Math.min(s.width / 2, s.kind === 'service' ? 2.4 : 99)]), lots = [], lines = [];
  for (const w of ways.values()) {
    const t = w.tags; if (t.amenity !== 'parking' || /underground|multi-storey|rooftop/.test(t.parking ?? '') || skip.has(w.id) || !w.closed || !touches(w.pts)) continue;
    const poly = minus(and([ring(w.pts)], view), offset(footprints, 0.3), water, deckAll, pits, offset(wetAll, 1.5)).filter((p) => Math.abs(C.Clipper.Area(p)) / S / S > 20); if (!poly.length) continue;
    const free = (p) => inside(p, poly), list = layout(w.pts.slice(0, -1), lanes, free); lots.push(...poly);
    for (const [x, y, dir] of list) stalls.push([r2(x), r2(y), r3(dir), w.id]);
    if (list.length >= 14) for (const [x, y, dir] of list) for (const k of [1, -1]) { const u = [Math.cos(dir), Math.sin(dir)], q = [x - u[1] * k * STALL.wide / 2, y + u[0] * k * STALL.wide / 2]; lines.push(...line([at(q, [q[0] + u[0], q[1] + u[1]], -STALL.long / 2), at(q, [q[0] + u[0], q[1] + u[1]], STALL.long / 2)], 0.1, flat)); }
  }
  // вузькі щілини між стоянкою й дорогою теж заасфальтовані, інакше між ними стояв би бордюр
  const joined = and(offset(offset(union(road, lots), 1.2), -1.2), offset(lots, 3)), wide = minus(and(union(road, lots, minus(joined, footprints, deckAll, pits, water, wetAll)), view), []), added = minus(wide, road);
  road = wide; ground.road = road; ground.kerb = minus(and(minus(offset(road, 0.2), road), view), pits);
  for (const k of ['plaza', 'walk', 'grass', 'beds']) ground[k] = minus(ground[k], added, ground.kerb);
  // смужка колишнього бордюру, що не стала ні дорогою, ні новим бордюром
  ground.walk = union(ground.walk, minus(and(kerb, offset(added, 1)), road, ground.kerb, ground.plaza, ground.grass, ground.beds, pits));
  ground.marking = union(ground.marking, and(lines, road));
  const keep = offset(added, 0.5); let gone = 0;
  for (const list of [trees, lamps, benches]) for (let i = list.length - 1; i >= 0; i--) if (inside([list[i].x, list[i].y], keep)) { list.splice(i, 1); gone++; }
  for (let i = bollards.length - 1; i >= 0; i--) if (inside(bollards[i], keep)) bollards.splice(i, 1);
  console.log('стоянок', new Set(stalls.map((q) => q[3])).size, 'місць', stalls.length, 'нового асфальту, м²', Math.round(area(added)), 'прибрано дерев, ліхтарів і лавок', gone);
}
/** Парапет уздовж берега: контур водойми, відсунутий на сушу, від точки from до точки to через via */
const parapets = (cfg.parapets ?? []).map(({ from, to, via, inland }) => {
  const near = (r, p) => r.reduce((m, q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d < m[0] ? [d, i] : m; }, [1e9, 0]), b = bodies.filter((q) => !q.stream).reduce((m, q) => { const d = near(q.poly[0].map(down), via)[0]; return d < m[0] ? [d, q] : m; }, [1e9, null])[1];
  const r = offset(b.poly, inland)[0].map(down).flatMap((p, i, a) => { const q = a[(i + 1) % a.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5)); return Array.from({ length: n }, (_, k) => at(p, q, k / n)); }), n = r.length, i0 = near(r, from)[1], i1 = near(r, to)[1];
  const walkTo = (s) => { const o = [r[i0]]; for (let i = i0; i !== i1; ) { i = (i + s + n) % n; o.push(r[i]); } return o; }, [f, g] = [walkTo(1), walkTo(-1)];
  return (near(f, via)[0] < near(g, via)[0] ? f : g).map((p) => p.map(r3));
});
{ // стовбури біля парапету відсуваємо від води, щоб не росли крізь нього
  const water = bodies.filter((b) => !b.stream).map((b) => b.poly.map(down)), wet = (p) => water.some((w) => inside(p, w.map(ring))); let n = 0;
  for (const t of [...trees, ...lamps]) for (const line of parapets) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = Math.max(0, Math.min(1, ((t.x - a[0]) * (b[0] - a[0]) + (t.y - a[1]) * (b[1] - a[1])) / (l * l))), q = at(a, b, u); if (Math.hypot(q[0] - t.x, q[1] - t.y) > 0.8 || l < 0.1) continue;
    const m = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], s = wet([q[0] + m[0] * 3, q[1] + m[1] * 3]) ? -1 : 1; t.x = r2(q[0] + m[0] * s * 1.3); t.y = r2(q[1] + m[1] * s * 1.3); n++;
  }
  console.log('відсунуто від парапету', n);
}
lap('ліхтарі');
// ---------- квартали: суша між вулицями ----------
const blocks = shapes(minus(view, union(...streets.filter((s) => s.kind !== 'service').map((s) => buffers.get(s))))).filter((s) => area([ring(s[0])]) > 30).map((s, i) => ({ id: i, outline: s[0].map((p) => p.map(r2)), poly: s.map((r, k) => (k ? ring(r).reverse() : ring(r))) }));
const mid = (r) => [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length);
for (const b of blds) { const m = mid(b.pts[0]); b.block = (blocks.find((q) => inside(m, q.poly)) ?? blocks.find((q) => b.pts[0].some((p) => inside(p, q.poly))))?.id ?? -1; }

lap('квартали');
const altParts = parts.concat(grab((t) => t['building:part'])).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i).filter((p) => Math.hypot(...mid(shapes(p.paths)[0][0]).map((v, k) => v - altC[k])) < 9)
  .map((p) => ({ id: p.id, h: num(p.tags.height), base: num(p.tags.min_height) ?? 0, pts: shapes(p.paths)[0][0].map((q) => q.map(r3)), roof: p.tags['roof:shape'] ?? null }));
// ---------- береги, причілки мостів, клітинки біля води ----------
const segDist = (p, rings) => { let m = 1e9; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1))); m = Math.min(m, Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1])); } return m; };
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, bank = [];
const keep10 = offset(union(noDeck(streetRoad), footprints), 7), keep18 = offset(keep10, 8);
const shape = (T) => {
  const P = (k) => [T.x0 + (k % T.w) * CELL, T.y0 + Math.floor(k / T.w) * CELL], nat = T.z.slice(), zAt = (p) => { const i = Math.round((p[0] - T.x0) / CELL), j = Math.round((p[1] - T.y0) / CELL); return nat[j * T.w + i]; };
  // рівень річки-лінії: на 1.8 м нижче землі, ніколи не росте за течією, у водоймах дорівнює їхньому рівню
  const profile = (pts) => {
    const q = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let k = 0; k < n; k++) q.push(at(a, b, k / n)); }
    const p = q.filter((c) => c[0] > cfg.view[0] - 20 && c[0] < cfg.view[2] + 20 && c[1] > cfg.view[1] - 20 && c[1] < cfg.view[3] + 20), pool = (c) => bodies.find((b) => !b.stream && inside(c, b.poly))?.level, h = p.map((c) => pool(c) ?? Math.max(zAt(c) - 1.8, cfg.water.psel));
    for (let i = 1; i < h.length; i++) h[i] = Math.min(h[i], h[i - 1]); for (let i = h.length - 2; i >= 0; i--) h[i] = Math.max(h[i], h[i + 1]);
    return (c) => { let m = 1e9, v = 0; p.forEach((e, i) => { const d = (e[0] - c[0]) ** 2 + (e[1] - c[1]) ** 2; if (d < m) { m = d; v = h[i]; } }); return v; };
  };
  for (const b of bodies.sort((x, y) => !!x.stream - !!y.stream)) {
    b.rings = b.poly.map((r) => r.map(down)); const bb = bound(b.poly).map((v) => v / S), inn = nat.filter((_, k) => { const p = P(k); return p[0] > bb[0] && p[0] < bb[2] && p[1] > bb[1] && p[1] < bb[3] && inside(p, b.poly); }).sort((x, y) => x - y);
    const A = area(b.poly), med = inn[inn.length >> 1] ?? zAt(b.rings[0][0]), low = inn[Math.floor(inn.length * 0.1)] ?? med;
    if (b.stream) b.at = profile(b.stream); else b.level = r2(A > 1500 && med < -13 ? cfg.water.psel : A > 6000 ? cfg.water.sumka : low - 0.3);
    b.at ??= () => b.level; const [wide, soft] = b.stream ? [6, 14] : [CELL * 1.45, 22];
    T.z.forEach((_, k) => {
      const p = P(k); if (p[0] < bb[0] - 40 || p[0] > bb[2] + 40 || p[1] < bb[1] - 40 || p[1] > bb[3] + 40) return;
      const wet = inside(p, b.poly), d = wet ? 0 : segDist(p, b.rings); if (d > 40) return;
      let t = ease((d - wide) / soft), lv = b.at(p) + 0.3; if (!wet && inside(p, keep18)) t = Math.max(t, inside(p, keep10) ? 1 : 0.5);
      T.z[k] = Math.max(lv, Math.min(T.z[k], lv + (nat[k] - lv) * t));
    });
  }
  const fine = (p) => { const u = (p[0] - T.x0) / CELL, v = (p[1] - T.y0) / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (a, b) => nat[(j + b) * T.w + i + a]; return (q(0, 0) * (1 - f) + q(1, 0) * f) * (1 - g) + (q(0, 1) * (1 - f) + q(1, 1) * f) * g; };
  for (const d of decks) {
    const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], lvl = Math.max(...bodies.filter((b) => area(and(b.poly, d.poly)) > 1).map((b) => b.at(d.a)));
    const end = (e, k) => r3(Math.max(fine(e), L > 60 && !d.foot ? fine([e[0] + u[0] * 45 * k, e[1] + u[1] * 45 * k]) : -99, lvl + 1.5));   // насип біля довгого моста супутник згладив до річки
    d.ha = end(d.a, -1); d.hb = end(d.b, 1);
    for (const [e, h] of [[d.a, d.ha], [d.b, d.hb]]) { const vs = d.outline.filter((p) => Math.abs((p[0] - e[0]) * u[0] + (p[1] - e[1]) * u[1]) < Math.max(6, L * 0.2)).map((p) => -(p[0] - e[0]) * u[1] + (p[1] - e[1]) * u[0]), v0 = Math.min(...vs), v1 = Math.max(...vs), s0 = [e[0] - u[1] * v0, e[1] + u[0] * v0], s1 = [e[0] - u[1] * v1, e[1] + u[0] * v1]; T.z.forEach((z, k) => { const p = P(k), q = segDist(p, [[s0, s1]]); if (q < 34) T.z[k] = h + (z - h) * ease((q - CELL * 1.45) / 20); }); }
  }
  // клітинки, де земля стрибає (берег, міст): фізика бере там точні трикутники, а не сітку
  const cells = new Set(), mark = (r) => { const l = lineOnGrid(r); l.forEach((a, i) => { const b = l[(i + 1) % l.length], c = [Math.floor(((a[0] + b[0]) / 2 - T.x0) / CELL), Math.floor(((a[1] + b[1]) / 2 - T.y0) / CELL)]; cells.add(c[1] * (T.w - 1) + c[0]); }); };
  for (const b of bodies) b.rings.forEach(mark); for (const d of decks) mark(d.outline);
  for (let j = 0; j < T.h - 1; j++) for (let i = 0; i < T.w - 1; i++) { const p = [T.x0 + (i + 0.5) * CELL, T.y0 + (j + 0.5) * CELL]; if (!dry(p)) cells.add(j * (T.w - 1) + i); }
  T.special = [...cells];
};
const flatMesh = (poly) => { const v = [], idx = []; for (const sh of shapes(poly)) { const f = [], holes = [], base = v.length / 2; sh.forEach((r, i) => { if (i) holes.push(f.length / 2); f.push(...r.flat()); }); v.push(...f.map(r3)); for (const q of earcut(f, holes)) idx.push(base + q); } return { v, i: idx }; };
const terrain = terrainFor(cfg.view, altC, [...shapes(minus(water, wetAll)).filter(([o]) => Math.abs(area([ring(o)])) > 3).map((o) => [o, CELL * 1.45]), [[circle(altC, 13).map(down)], CELL * 1.45]], shape);
/** Перехід із висотами; cells: клітинки рельєфу зі сходами, land: земля в них без отворів */
const underpass = under ? (() => {
  const T = terrain, W = T.w - 1, q = (i, j) => T.z[j * T.w + i], landAt = (p) => { const u = (p[0] - T.x0) / CELL, v = (p[1] - T.y0) / CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return a >= b ? q(i, j) + (q(i + 1, j) - q(i, j)) * a + (q(i + 1, j + 1) - q(i + 1, j)) * b : q(i, j) + (q(i + 1, j + 1) - q(i, j + 1)) * a + (q(i, j + 1) - q(i, j)) * b; };
  const cells = [], [x0, y0, x1, y1] = bound(pits).map((v, k) => (v / S - (k % 2 ? T.y0 : T.x0)) / CELL), cellBox = (i, j) => box([T.x0 + i * CELL, T.y0 + j * CELL, T.x0 + (i + 1) * CELL, T.y0 + (j + 1) * CELL]);
  for (let j = Math.floor(y0); j <= y1; j++) for (let i = Math.floor(x0); i <= x1; i++) if (area(and(cellBox(i, j), pits)) > 0.001) cells.push(j * W + i);
  T.special = [...new Set([...T.special, ...cells])];
  return { parts: levels(under, cfg.underpass, landAt, 0.12), clear: cfg.underpass.clear, cells, land: onGrid(minus(union(...cells.map((c) => cellBox(c % W, Math.floor(c / W)))), pits)) };
})() : null;
lap('рельєф');
const layers = Object.fromEntries(Object.entries(ground).map(([k, p]) => [k, onGrid(noDeck(p))]));
lap('трикутники');
const out = {
  attribution: '© учасники OpenStreetMap, ODbL', title: cfg.title, origin: cfg.origin, play: cfg.play, view: cfg.view,
  streets: streets.map((s) => ({ ...s, width: r2(s.width), pts: s.pts.map((p) => p.map(r2)) })), blocks: blocks.map(({ id, outline }) => ({ id, outline })), buildings: blds,
  tile: cfg.tile, ground: layers, roadEdge: shapes(road).flatMap((s) => s.map((r) => lineOnGrid(r).map((p) => p.map(r3)))),
  water: bodies.map((b) => {   // берег: лише там, де за контуром суша
    const mesh = b.stream ? onGrid(b.poly) : flatMesh(b.poly), z = [], shore = []; for (let i = 0; i < mesh.v.length; i += 2) z.push(r3(b.at([mesh.v[i], mesh.v[i + 1]])));
    for (const r of b.rings) { const l = lineOnGrid(r); l.forEach((p, i) => { const q = l[(i + 1) % l.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 0.01) return; const m = [(p[0] + q[0]) / 2 + ((q[1] - p[1]) / d) * 0.3, (p[1] + q[1]) / 2 - ((q[0] - p[0]) / d) * 0.3]; if (!inside(m, wetAll) && inside(m, view)) shore.push([...p, ...q, b.at(p), b.at(q)].map(r3)); }); }
    return { stream: !!b.stream, rings: b.rings.map((r) => r.map((p) => p.map(r2))), mesh: { ...mesh, z }, shore };
  }),
  decks: decks.map((d) => ({ a: d.a.map(r3), b: d.b.map(r3), ha: d.ha, hb: d.hb, foot: d.foot, rail: d.rail, outline: d.outline.map((p) => p.map(r3)), under: onGrid(minus(d.poly, wetAll)), ground: Object.fromEntries(Object.entries(ground).filter(([k]) => /road|kerb|walk|marking/.test(k)).map(([k, p]) => [k, flatMesh(and(p, d.poly))])) })),
  terrain, terrainSource: TR.attribution,
  altanka: { center: altC.map(r3), parts: altParts }, trees, lamps, benches, signals, crossings: cross, barriers, bollards, parapets, fences, terraces: (cfg.terraces ?? []).map((t) => t.pts), solids, splash, underpass, stalls,
};
writeFileSync(new URL(`data/${areaName}.json`, root), JSON.stringify(out));
const cnt = (a, k) => a.reduce((o, x) => ((o[x[k]] = (o[x[k]] ?? 0) + 1), o), {});
console.log('вулиць', streets.length, 'кварталів', blocks.length, 'будинків', blds.length, cnt(blds, 'heightSource'), cnt(blds, 'styleSource'));
console.log('дерев', trees.length, cnt(trees, 'source'), cnt(trees, 'kind'), 'ліхтарів', lamps.length, cnt(lamps, 'source'), 'лавок', benches.length, 'світлофорів', signals.length, 'переходів', cross.length, 'загороджень', barriers.length, 'стовпчиків', bollards.length);
console.log('земля, м²', Object.fromEntries(Object.entries(ground).map(([k, p]) => [k, Math.round(area(p))])), 'трикутників', Object.values(out.ground).reduce((a, g) => a + g.i.length / 3, 0), 'разом', Math.round(area(view)));
console.log('водойм', bodies.map((b) => `${Math.round(area(b.poly))} м² на ${b.level ?? 'схилі ' + r2(b.at(b.stream[0])) + '..' + r2(b.at(b.stream.at(-1)))}`).join(', ')); console.log('мостів', decks.map((d) => `${d.foot ? 'піший' : 'проїзний'} ${Math.round(Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]))} м (${d.a.map(Math.round)}) ${d.ha} -> ${d.hb}`).join('; '), 'особливих клітинок', terrain.special.length);
// ---------- растр покриттів, 0.5 м: колір далекої землі ----------
{
  const Q = 2, N = 4096, [ox, oy] = cfg.view, mask = new Uint8Array(N * N);
  const tri = (a, b, c, k) => { const y0 = Math.max(0, Math.ceil((Math.min(a[1], b[1], c[1]) - oy) * Q - 0.5)), y1 = Math.min(N - 1, Math.floor((Math.max(a[1], b[1], c[1]) - oy) * Q - 0.5)); for (let j = y0; j <= y1; j++) { const y = oy + (j + 0.5) / Q; let lo = 1e9, hi = -1e9; for (const [p, q] of [[a, b], [b, c], [c, a]]) if (p[1] > y !== q[1] > y) { const x = p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]); lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let i = Math.max(0, Math.ceil((lo - ox) * Q - 0.5)); i <= Math.min(N - 1, Math.floor((hi - ox) * Q - 0.5)); i++) mask[j * N + i] = k; } };
  const fill = (g, k) => { for (let t = 0; t < g.i.length; t += 3) tri(...[0, 1, 2].map((n) => [g.v[g.i[t + n] * 2], g.v[g.i[t + n] * 2 + 1]]), k); };
  ['grass', 'walk', 'plaza', 'beds', 'water', 'kerb', 'road', 'marking'].forEach((n, k) => { fill(out.ground[n], k + 1); for (const d of out.decks) if (d.ground[n]) fill(d.ground[n], k + 1); }); for (const b of out.water) fill(b.mesh, 5);
  mkdirSync(new URL('build/', root), { recursive: true }); writeFileSync(new URL('build/kinds.bin', root), mask);
}
