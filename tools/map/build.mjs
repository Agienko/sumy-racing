/**
 * Обробка карти: input/map.osm -> data/<ділянка>.json, готові квартали для гри.
 *   node tools/map/build.mjs [ділянка]
 * Координати: метри від origin, x на схід, y на північ. Дані © учасники OpenStreetMap, ODbL.
 *
 * Чого немає в карті, те позначено: heightSource, source, styleSource.
 * У дані йдуть лише дозволені теги. Військові, енергетичні й подібні об'єкти відкидаємо, назв установ не беремо.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import ClipperLib from 'clipper-lib';
import earcut from 'earcut';
import { readOsm } from './osm.mjs';

const areaName = process.argv[2] ?? 'pokrovska', root = new URL('../../', import.meta.url);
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
const inside = (p, paths) => { let n = 0; const q = up(p); for (const r of paths) if (C.Clipper.PointInPolygon(q, r)) n += C.Clipper.Orientation(r) ? 1 : -1; return n > 0; };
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
const terrainFor = (rect, ref, pads) => {
  const i0 = Math.floor((rect[0] - TR.x0) / CELL) - 1, j0 = Math.floor((rect[1] - TR.y0) / CELL) - 1, w = Math.ceil((rect[2] - rect[0]) / CELL) + 4, h = Math.ceil((rect[3] - rect[1]) / CELL) + 4, x0 = TR.x0 + i0 * CELL, y0 = TR.y0 + j0 * CELL;
  const near = (p) => TR.z[Math.round((p[1] - TR.y0) / CELL) * TR.w + Math.round((p[0] - TR.x0) / CELL)] / 100, zero = near(ref);
  const z = Array.from({ length: w * h }, (_, k) => TR.z[(j0 + Math.floor(k / w)) * TR.w + i0 + (k % w)] / 100 - zero);
  for (const [poly, wide] of pads) {   // poly: [зовнішній контур, ...дірки]; рівне все всередині й на wide метрів довкола, далі плавний перехід
    const d = z.map((_, k) => { const p = [x0 + (k % w) * CELL, y0 + Math.floor(k / w) * CELL]; if (inside(p, poly.map((r, i) => (i ? ring(r).reverse() : ring(r))))) return 0; let m = 1e9; for (const r of poly) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)); m = Math.min(m, Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1])); }); return m; });
    const inn = z.filter((_, k) => d[k] < CELL * 0.75).sort((a, b) => a - b), level = inn[inn.length >> 1];
    d.forEach((q, k) => { const t = Math.min(1, Math.max(0, (q - wide) / 20)); z[k] = level + (z[k] - level) * t * t * (3 - 2 * t); });
  }
  const base = z[Math.round((ref[1] - y0) / CELL) * w + Math.round((ref[0] - x0) / CELL)];   // нуль висоти = майданчик Альтанки
  return { x0, y0, step: CELL, w, h, z: z.map((v) => r3(v - base)), ref: r3(zero + base) };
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

// ---------- вулиці ----------
const ROAD = { primary: 7, secondary: 7, tertiary: 7, residential: 6.5, unclassified: 6, primary_link: 5.5, secondary_link: 5.5, service: 4.5, living_street: 5.5 };
const touches = (pts) => pts.some(([x, y]) => x > cfg.view[0] && x < cfg.view[2] && y > cfg.view[1] && y < cfg.view[3]);
const streets = [];
for (const w of ways.values()) {
  const t = w.tags, h = t.highway; if (!(h in ROAD) || !touches(w.pts) || w.pts.length < 2 || t.tunnel || t.access === 'private' && h !== 'service') continue;
  const lanes = Number(t.lanes) || (h === 'service' ? 1 : t.oneway === 'yes' ? 1 : 2);
  streets.push({ id: w.id, name: t.name ?? null, kind: h, lanes, lanesSource: t.lanes ? 'osm' : 'estimated', oneway: t.oneway === 'yes', maxspeed: Number(t.maxspeed) || (h === 'service' ? 20 : 50), width: Number(t.lanes) ? lanes * 3.4 + 0.6 : ROAD[h], pts: w.pts });
}
const buffers = new Map(streets.map((s) => [s, line(s.pts, s.width)]));
let road = union(...buffers.values()); road = and(offset(offset(road, 4), -4), view);   // заокруглені кути перехресть
road = union(road.filter((p) => C.Clipper.Orientation(p) || Math.abs(C.Clipper.Area(p)) / S / S > 6));
const mainRoad = union(...streets.filter((s) => s.kind !== 'service').map((s) => buffers.get(s)));

// ---------- будинки ----------
const LEVEL = 3.3, parts = grab((t) => t['building:part'] && t['building:part'] !== 'no'), blds = [];
const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : undefined);
for (const b of grab((t) => t.building && t.building !== 'no' && t.building !== 'roof')) {
  if (area(and(b.paths, banned)) > 1) continue;
  const A = area(b.paths); if (A < 12) continue;
  const own = parts.filter((p) => area(and(p.paths, b.paths)) > 0.9 * area(p.paths) && (num(p.tags['building:levels']) || num(p.tags.height)));
  const covered = own.length ? area(union(...own.map((p) => p.paths))) / A : 0;
  for (const src of covered > 0.75 ? own : [b]) {
    const t = { ...src.tags }, lv = num(t['building:levels']), min = num(t.min_height) ?? (num(t['building:min_level']) ?? 0) * LEVEL;
    const h = num(t.height), a = area(src.paths);
    const levels = lv ?? (h ? Math.max(1, Math.round((h - 1.5) / LEVEL)) : a < 90 ? 1 : 2);
    const st = cfg.styles[b.id] ?? {};
    const roof = st.roof ?? (/^(hipped|gabled|flat|round|pyramidal)$/.test(t['roof:shape'] ?? b.tags['roof:shape'] ?? '') ? (t['roof:shape'] ?? b.tags['roof:shape']) : levels <= 2 && a < 700 ? 'gabled' : 'flat');
    for (const sh of shapes(src.paths)) blds.push({
      id: src.id === b.id ? b.id : `${b.id}/${src.id}`, pts: sh.map((r) => r.map((p) => p.map(r3))), area: r2(a), levels, base: r2(min),
      wall: r2(Math.max(min + 2.6, h && !lv ? h - (roof === 'flat' ? 0.6 : 2) : levels * LEVEL + 0.9)), heightSource: h ? 'osm' : lv ? 'levels' : 'estimated',
      roof, roofSource: st.roof ? 'photo' : t['roof:shape'] || b.tags['roof:shape'] ? 'osm' : 'estimated',
      use: /apartments|house|residential/.test(b.tags.building) ? 'home' : /retail|commercial/.test(b.tags.building) || b.tags.shop || b.tags.amenity === 'cafe' ? 'shop' : /office/.test(b.tags.building) ? 'office' : 'public',
      style: st.style ?? (levels >= 9 ? 'tower' : levels >= 4 ? 'soviet' : levels <= 1 ? 'kiosk' : 'classic'), color: st.color ?? null, styleSource: st.source ?? 'estimated',
    });
  }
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
const footprints = union(...blds.map((b) => b.pts.map((r, i) => (i ? ring(r).reverse() : ring(r)))));

// ---------- земля: шари, що не перетинаються ----------
const by = (f) => union(...grab(f).map((o) => o.paths));
const alt = ways.get(cfg.altanka).pts, altC = [0, 1].map((k) => alt.slice(0, -1).reduce((a, p) => a + p[k], 0) / (alt.length - 1) + cfg.altankaShift[k]);   // центр купола, а не контуру зі сходами
const water = minus(by((t) => (t.amenity === 'fountain' && t.name !== undefined) || t.natural === 'water' || (t.amenity === 'fountain' && t.drinking_water)), road);
const walkW = (t) => num(t.width) ?? (t.highway === 'pedestrian' ? 9 : t.highway === 'steps' ? 2.5 : t.surface === 'paving_stones' ? 3.2 : 2.2);
const plazaL = [], walkL = [];
for (const w of ways.values()) {
  const t = w.tags; if (!/^(footway|pedestrian|path|steps)$/.test(t.highway ?? '') || t.footway === 'crossing' || !touches(w.pts) || w.pts.length < 2 || t.indoor || t.tunnel) continue;
  const g = w.closed && t.area === 'yes' ? [ring(w.pts)] : line(w.pts, walkW(t)); (t.surface === 'paving_stones' || t.highway === 'pedestrian' || t.footway === 'sidewalk' ? plazaL : walkL).push(g);
}
const kerb = and(minus(offset(road, 0.2), road), view), noRoad = [...road, ...kerb], green0 = by((t) => t.landuse === 'grass' || t.leisure === 'park' || t.leisure === 'garden' || t.natural === 'wood' || t.natural === 'grassland' || t.natural === 'scrub');
const beds = minus(by((t) => t.leisure === 'garden'), noRoad);
// майданчик довкола Альтанки: на фото замощене коло з клумбами біля самого цоколя
const circle = (c, r, n = 48) => ring(Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * 2 * Math.PI), c[1] + r * Math.sin((i / n) * 2 * Math.PI)]));
const pave = union(...plazaL, by((t) => t.highway === 'pedestrian'), [circle(altC, 13)]);
let plaza = minus(pave, noRoad, water, beds);
const side = minus(offset(mainRoad, 3.2), green0);
plaza = and(union(plaza, minus(side, noRoad, water)), view);
const walk = minus(and(union(...walkL, minus(offset(footprints, 1.4), green0)), view), noRoad, plaza, water, beds);
const grass = minus(and(green0, view), noRoad, plaza, walk, water, beds);
const rest = minus(view, noRoad, plaza, walk, grass, water, beds);
const yard = and(rest, offset(union(footprints, mainRoad), 9)), wild = minus(rest, yard);
const ground = { road, kerb, plaza, walk: union(walk, yard), grass: union(grass, wild), water, beds };

// ---------- розмітка ----------
const crossings = [...nodes.values()].filter((n) => n.tags.highway === 'crossing' && inside(n.p, play));
const marks = [], dirAt = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const cross = [];
for (const c of crossings) {
  const s = streets.find((q) => ways.get(q.id).refs.includes(c.id)); if (!s) continue;
  const d = dirAt(s.pts, ways.get(s.id).refs.indexOf(c.id)), n = [-d[1], d[0]], quad = (u0, u1, v0, v1) => ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [c.p[0] + d[0] * u + n[0] * v, c.p[1] + d[1] * u + n[1] * v]));
  cross.push({ x: r2(c.p[0]), y: r2(c.p[1]), dir: d.map(r3), width: s.width, signals: c.tags.crossing === 'traffic_signals' });
  for (let v = -s.width / 2 + 0.4; v < s.width / 2 - 0.4; v += 1) marks.push(...minus([quad(-2, 2, v, v + 0.5)], union(...streets.filter((q) => q !== s && q.name !== s.name).map((q) => buffers.get(q)))));
}
const crossArea = cross.map((c) => circle([c.x, c.y], 3.4 + c.width * 0.18));
const lateral = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], [x, y] = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(x, y); return [p[0] - (y / l) * d, p[1] + (x / l) * d]; });
const along = (pts, step, len, f) => { let s = 0, next = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next < s + l) { const t0 = (next - s) / l, t1 = Math.min(1, (next + len - s) / l); f(a, b, t0, t1); next += step; } s += l; } };
const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], flat = C.EndType.etOpenButt;
for (const s of streets) {
  if (s.kind === 'service' || s.kind.endsWith('link') || s.lanes < 2 || !touches(s.pts)) continue;
  const lw = (s.width - 0.6) / s.lanes, others = [...union(...streets.filter((q) => q !== s && (q.name !== s.name || q.kind !== s.kind)).map((q) => buffers.get(q))), ...crossArea], solidAt = Math.ceil(s.lanes / 2), out = [];
  for (let k = 1; k < s.lanes; k++) {
    const l = lateral(s.pts, -s.width / 2 + 0.3 + lw * k);
    if (k === solidAt && !s.oneway) out.push(...line(l, 0.13, flat)); else along(l, 9, 3, (a, b, t0, t1) => out.push(...line([at(a, b, t0), at(a, b, t1)], 0.13, flat)));
  }
  if (out.length) marks.push(...minus(out, others));
}
ground.marking = and(and(union(marks), road), box(cfg.play.map((v, i) => v + (i < 2 ? -120 : 120))));

// ---------- дерева, ліхтарі, лавки ----------
let seed = 5; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const trees = [], nearRoad = offset(road, 1.6), nearBld = offset(footprints, 3), hard = offset(union(plaza, walk, water, beds), 0.6), altKeep = [circle(altC, 14)];
const free = (p, d) => trees.every((t) => Math.hypot(t.x - p[0], t.y - p[1]) > d);
const kindOf = (t) => (t.leaf_type === 'needleleaved' ? 'spruce' : t.leaf_type === 'broadleaved' ? 'broad' : rnd() < 0.2 ? 'spruce' : 'broad');
const put = (p, kind, source) => trees.push({ x: r2(p[0]), y: r2(p[1]), kind, scale: r2(0.85 + rnd() * 0.4), turn: r2(rnd() * 6.28), source });
for (const n of nodes.values()) if (n.tags.natural === 'tree' && inside(n.p, view) && !inside(n.p, road)) put(n.p, kindOf(n.tags), 'osm');
for (const w of ways.values()) if (w.tags.natural === 'tree_row' && touches(w.pts)) along(w.pts, 6.5, 0, (a, b, t) => { const p = at(a, b, t); if (!inside(p, road)) put(p, kindOf(w.tags), 'osm-row'); });
const scatter = (paths, tags, step, source) => {   // карта знає ділянку з деревами, але не кожне дерево
  for (const sh of shapes(paths)) { const xs = sh[0].map((p) => p[0]), ys = sh[0].map((p) => p[1]), one = sh.map((r, i) => (i ? ring(r).reverse() : ring(r))), n = (area(one) / step / step) * 6;
    for (let i = 0; i < n; i++) { const p = [Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys))], far = !inside(p, play); if (inside(p, one) && !inside(p, nearRoad) && !inside(p, nearBld) && !inside(p, altKeep) && (far || !inside(p, hard)) && free(p, far ? step * 1.35 : step)) put(p, kindOf(tags), source); } }
};
for (const o of grab((t) => t.natural === 'wood')) scatter(o.paths, o.tags, 6, 'generated-in-wood');
scatter(by((t) => t.leisure === 'park'), {}, 13, 'generated-in-park');
scatter(and(wild, view), {}, 17, 'generated-in-yard');
const lamps = [], lampFree = (p, d) => lamps.every((l) => Math.hypot(l.x - p[0], l.y - p[1]) > d);
const lamp = (p, kind, dir, source) => lamps.push({ x: r2(p[0]), y: r2(p[1]), kind, dir: r3(dir), source });
for (const n of nodes.values()) if (n.tags.highway === 'street_lamp' && inside(n.p, view) && !inside(n.p, road)) lamp(n.p, 'park', 0, 'osm');
const lampArea = box(cfg.play.map((v, i) => v + (i < 2 ? -60 : 60)));
for (const s of streets) {
  if (s.kind === 'service' || s.kind.endsWith('link')) continue; let k = 0;
  along(s.pts, s.width > 10 ? 16 : 26, 0, (a, b, t) => {
    const p = at(a, b, t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], sd = k++ % 2 ? 1 : -1;
    const q = [p[0] + n[0] * sd * (s.width / 2 + 0.9), p[1] + n[1] * sd * (s.width / 2 + 0.9)];
    if (inside(q, lampArea) && !inside(q, offset(road, 0.5)) && !inside(q, footprints) && lampFree(q, 20)) lamp(q, 'street', Math.atan2(-n[1] * sd, -n[0] * sd), 'generated');
  });
}
for (const w of ways.values()) if (w.tags.highway === 'footway' && w.tags.surface === 'paving_stones' && touches(w.pts)) along(lateral(w.pts, 2.1), 17, 0, (a, b, t) => { const p = at(a, b, t); if (inside(p, play) && inside(p, by.park ??= by((q) => q.leisure === 'park')) && !inside(p, offset(road, 1)) && !inside(p, plaza) && lampFree(p, 13) && Math.hypot(p[0] - altC[0], p[1] - altC[1]) > 9) lamp(p, 'park', 0, 'generated'); });
for (const s of [-1, 1]) for (const d of [-1, 1]) { const p = [altC[0] + s * 8.6, altC[1] + d * 8.6]; if (lampFree(p, 8)) lamp(p, 'park', 0, 'photo'); }
// дерева не стоять у ліхтарях
for (let i = trees.length - 1; i >= 0; i--) if (lamps.some((l) => Math.hypot(l.x - trees[i].x, l.y - trees[i].y) < 1.6)) trees.splice(i, 1);
const benches = [...nodes.values()].filter((n) => n.tags.amenity === 'bench' && inside(n.p, view)).map((n) => {
  let best = 1e9, dir = 0; for (const w of ways.values()) if (/^(footway|path|pedestrian)$/.test(w.tags.highway ?? '')) for (let i = 1; i < w.pts.length; i++) { const [a, b] = [w.pts[i - 1], w.pts[i]], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((n.p[0] - a[0]) * (b[0] - a[0]) + (n.p[1] - a[1]) * (b[1] - a[1])) / l2)), q = at(a, b, t), d = Math.hypot(q[0] - n.p[0], q[1] - n.p[1]); if (d < best) { best = d; dir = Math.atan2(q[1] - n.p[1], q[0] - n.p[0]); } }
  return { x: r2(n.p[0]), y: r2(n.p[1]), dir: r3(dir), source: 'osm' };
});
const signals = [...nodes.values()].filter((n) => (n.tags.highway === 'traffic_signals' || n.tags.crossing === 'traffic_signals') && inside(n.p, play)).flatMap((n) => {
  const s = streets.find((q) => ways.get(q.id).refs.includes(n.id)); if (!s) return []; const d = dirAt(s.pts, ways.get(s.id).refs.indexOf(n.id));
  return [1, -1].map((k) => { let r = s.width / 2 + 0.7, p; do { p = [n.p[0] + d[1] * k * r, n.p[1] - d[0] * k * r]; r += 0.5; } while (inside(p, offset(road, 0.4)) && r < 25); return { x: r2(p[0]), y: r2(p[1]), dir: r3(Math.atan2(-d[1] * k, -d[0] * k)) }; }).filter((q) => !inside([q.x, q.y], road));
}).filter((s, i, a) => a.findIndex((q) => Math.hypot(q.x - s.x, q.y - s.y) < 4) === i);
// де вулиця виходить за межі етапу, стоїть загородження
const barriers = [], [px0, py0, px1, py1] = cfg.play;
for (const s of streets) for (let i = 1; i < s.pts.length; i++) { const [a, b] = [s.pts[i - 1], s.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const [k, v] of [[0, px0], [0, px1], [1, py0], [1, py1]]) if ((a[k] - v) * (b[k] - v) < 0) { const p = at(a, b, (v - a[k]) / (b[k] - a[k])); if (p[0] >= px0 - 1 && p[0] <= px1 + 1 && p[1] >= py0 - 1 && p[1] <= py1 + 1) barriers.push({ x: r2(p[0]), y: r2(p[1]), dir: r3(Math.atan2(b[1] - a[1], b[0] - a[0])), width: r2(s.width) }); } }
const bollards = [];
for (const [id, dist, wid] of cfg.bollards) { let left = dist; const w = ways.get(id).pts; for (let i = 1; i < w.length; i++) { const l = Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]); if (left > l) { left -= l; continue; } const p = at(w[i - 1], w[i], left / l), n = [-(w[i][1] - w[i - 1][1]) / l, (w[i][0] - w[i - 1][0]) / l]; for (let v = -wid / 2; v <= wid / 2; v += 1.6) { const q = [p[0] + n[0] * v, p[1] + n[1] * v]; if (!inside(q, footprints) && !inside(q, road)) bollards.push(q.map(r2)); } break; } }

// ---------- квартали: суша між вулицями ----------
const blocks = shapes(minus(view, union(...streets.filter((s) => s.kind !== 'service').map((s) => buffers.get(s))))).filter((s) => area([ring(s[0])]) > 30).map((s, i) => ({ id: i, outline: s[0].map((p) => p.map(r2)), poly: s.map((r, k) => (k ? ring(r).reverse() : ring(r))) }));
const mid = (r) => [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length);
for (const b of blds) { const m = mid(b.pts[0]); b.block = (blocks.find((q) => inside(m, q.poly)) ?? blocks.find((q) => b.pts[0].some((p) => inside(p, q.poly))))?.id ?? -1; }

const altParts = parts.concat(grab((t) => t['building:part'])).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i).filter((p) => Math.hypot(...mid(shapes(p.paths)[0][0]).map((v, k) => v - altC[k])) < 9)
  .map((p) => ({ id: p.id, h: num(p.tags.height), base: num(p.tags.min_height) ?? 0, pts: shapes(p.paths)[0][0].map((q) => q.map(r3)), roof: p.tags['roof:shape'] ?? null }));
const out = {
  attribution: '© учасники OpenStreetMap, ODbL', title: cfg.title, origin: cfg.origin, play: cfg.play, view: cfg.view,
  streets: streets.map((s) => ({ ...s, width: r2(s.width), pts: s.pts.map((p) => p.map(r2)) })), blocks: blocks.map(({ id, outline }) => ({ id, outline })), buildings: blds,
  ground: Object.fromEntries(Object.entries(ground).map(([k, p]) => [k, onGrid(p)])), roadEdge: shapes(road).flatMap((s) => s.map((r) => lineOnGrid(r).map((p) => p.map(r3)))),
  terrain: terrainFor(cfg.view, altC, [...shapes(water).filter(([o]) => Math.abs(area([ring(o)])) > 3).map((o) => [o, CELL * 1.45]), [[circle(altC, 13).map(down)], CELL * 1.45]]), terrainSource: TR.attribution,
  altanka: { center: altC.map(r3), parts: altParts }, trees, lamps, benches, signals, crossings: cross, barriers, bollards,
};
writeFileSync(new URL(`data/${areaName}.json`, root), JSON.stringify(out));
const cnt = (a, k) => a.reduce((o, x) => ((o[x[k]] = (o[x[k]] ?? 0) + 1), o), {});
console.log('вулиць', streets.length, 'кварталів', blocks.length, 'будинків', blds.length, cnt(blds, 'heightSource'), cnt(blds, 'styleSource'));
console.log('дерев', trees.length, cnt(trees, 'source'), cnt(trees, 'kind'), 'ліхтарів', lamps.length, cnt(lamps, 'source'), 'лавок', benches.length, 'світлофорів', signals.length, 'переходів', cross.length, 'загороджень', barriers.length, 'стовпчиків', bollards.length);
console.log('земля, м²', Object.fromEntries(Object.entries(ground).map(([k, p]) => [k, Math.round(area(p))])), 'трикутників', Object.values(out.ground).reduce((a, g) => a + g.i.length / 3, 0), 'разом', Math.round(area(view)));
