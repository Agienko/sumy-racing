/**
 * Смуги для машин: data/<ділянка>.json + теги input/map.osm -> build/city/traffic.json.
 *   node tools/map/traffic.mjs [ділянка]
 * Координати гри: x на схід, z на південь.
 * З карти: осі вулиць, кількість смуг, односторонній рух, стрілки на смугах, заборони поворотів, місця світлофорів і переходів.
 * Не з карти: тривалість сигналів і форма поворотів на перехрестях.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { readOsm } from './osm.mjs';

const area = process.argv[2] ?? 'center', root = new URL('../../', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const cfg = json('tools/map/areas.json')[area], D = json(`data/${area}.json`), { nodes, ways, rels } = readOsm(root, cfg.origin);
const [vx0, vy0, vx1, vy1] = cfg.view, [px0, py0, px1, py1] = cfg.play, r2 = (v) => Math.round(v * 100) / 100;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), dist = (a, b) => len(sub(a, b)), at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const total = (p) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0), seen = (p) => p[0] >= vx0 && p[0] <= vx1 && p[1] >= vy0 && p[1] <= vy1;
const pointAt = (p, s) => { for (let i = 1; i < p.length; i++) { const l = dist(p[i - 1], p[i]); if (s <= l || i === p.length - 1) return at(p[i - 1], p[i], l ? s / l : 0); s -= l; } };
const cutLine = (p, s0, s1) => { const out = [pointAt(p, s0)]; let s = 0; for (let i = 1; i < p.length; i++) { s += dist(p[i - 1], p[i]); if (s > s0 + 0.05 && s < s1 - 0.05) out.push(p[i]); } out.push(pointAt(p, s1)); return out; };
/** Паралельна лінія праворуч на d метрів, зі скошеними кутами */
const right = (p, d) => p.map((q, i) => { const a = i ? unit(sub(q, p[i - 1])) : null, b = i < p.length - 1 ? unit(sub(p[i + 1], q)) : null, t = unit(a && b ? [a[0] + b[0], a[1] + b[1]] : a ?? b), k = a ? Math.max(0.5, t[0] * a[0] + t[1] * a[1]) : 1; return [q[0] + (t[1] * d) / k, q[1] - (t[0] * d) / k]; });
const sOf = (p, q) => { let best = [1e9, 0], s = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = dist(a, b) || 1e-6, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l / l)), d = dist(at(a, b, t), q); if (d < best[0]) best = [d, s + l * t]; s += l; } return best; };

// ---------- ребра: вулиця між двома перехрестями ----------
const RANK = { primary: 5, secondary: 4, tertiary: 3, residential: 2, unclassified: 2, living_street: 1, primary_link: 1, secondary_link: 1 };
const roads = D.streets.filter((s) => s.kind in RANK && (s.oneway || s.width > 5.2))   // у вузьких провулках дві машини не розминуться
 .map((s) => ({ ...s, tags: ways.get(s.id).tags, refs: ways.get(s.id).refs.filter((r) => nodes.has(r)) }));
const uses = new Map(); for (const w of roads) w.refs.forEach((r) => uses.set(r, (uses.get(r) ?? 0) + 1));
let edges = [];
for (const w of roads) {
  const num = (k) => Number(w.tags[k]) || 0, turn = (k) => w.tags[k]?.split('|').map((t) => t.split(';')) ?? null;
  const F = w.oneway ? w.lanes : num('lanes:forward') || turn('turn:lanes:forward')?.length || Math.max(1, Math.ceil(w.lanes / 2)), B = w.oneway ? 0 : Math.max(1, num('lanes:backward') || w.lanes - F);
  let from = 0;
  for (let i = 1; i < w.refs.length; i++) if (uses.get(w.refs[i]) > 1 || i === w.refs.length - 1) {
    const refs = w.refs.slice(from, i + 1), pts = refs.map((r) => nodes.get(r).p); from = i;
    // лишаємо видиму частину; обрізаний кінець = виїзд за край карти
    const runs = []; let cur = null;
    for (let k = 1; k < pts.length; k++) { const n = Math.max(1, Math.ceil(dist(pts[k - 1], pts[k]) / 2)); for (let j = k === 1 ? 0 : 1; j <= n; j++) { const q = at(pts[k - 1], pts[k], j / n); if (seen(q)) { if (!cur) runs.push((cur = { pts: [], a: k === 1 && j === 0 })); if (j === 0 || j === n || !cur.pts.length) cur.pts.push(q); else cur.tail = q; cur.b = k === pts.length - 1 && j === n; } else { if (cur?.tail && dist(cur.tail, cur.pts.at(-1)) > 1) cur.pts.push(cur.tail); cur = null; } } }
    for (const q of runs) if (total(q.pts) > 3) edges.push({ w, pts: q.pts, a: q.a ? refs[0] : null, b: q.b ? refs.at(-1) : null, F, B, turnF: turn(w.oneway ? 'turn:lanes' : 'turn:lanes:forward'), turnB: turn('turn:lanes:backward'), rank: RANK[w.kind] });
  }
}
// глухі кінці: туди машини не їдуть
for (let hit = true; hit;) { hit = false; const deg = new Map(); for (const e of edges) for (const n of [e.a, e.b]) if (n) deg.set(n, (deg.get(n) ?? 0) + 1); const keep = edges.filter((e) => (!e.a || deg.get(e.a) > 1) && (!e.b || deg.get(e.b) > 1)); if (keep.length < edges.length) { edges = keep; hit = true; } }

// ---------- скільки відступити від перехрестя ----------
const ends = new Map(); edges.forEach((e) => { e.L = total(e.pts); for (const [n, d] of [[e.a, unit(sub(pointAt(e.pts, Math.min(8, e.L)), e.pts[0]))], [e.b, unit(sub(pointAt(e.pts, Math.max(0, e.L - 8)), e.pts.at(-1)))]]) if (n) ends.set(n, [...(ends.get(n) ?? []), { e, d, start: n === e.a }]); });
for (const list of ends.values()) for (const x of list) {
  let t = list.length === 2 ? Math.min(4, x.e.L * 0.3) : 2;
  if (list.length > 2) for (const y of list) if (y !== x) { const c = x.d[0] * y.d[0] + x.d[1] * y.d[1], s = Math.abs(x.d[0] * y.d[1] - x.d[1] * y.d[0]); if (c > 0.75) t = Math.max(t, Math.min(30, (y.e.w.width + x.e.w.width) / 2 / Math.max(s, 0.1) + 2)); else if (c > -0.9) t = Math.max(t, Math.min(17, (y.e.w.width / 2 + (x.e.w.width / 2) * Math.abs(c)) / s + 1.5)); }
  x.e[x.start ? 'ta' : 'tb'] = t;
}
for (const e of edges) { e.ta ??= 0; e.tb ??= 0; const k = Math.min(1, (e.L * 0.75) / (e.ta + e.tb || 1)); e.ta *= k; e.tb *= k; }

// ---------- смуги ----------
/** path: pts, len, v м/с, rank, next, left/right, stop (м від початку) і sig (номер сигналу), conf: [[шлях, від, до, від у того, до у того]] */
const paths = [], add = (p) => { p.id = paths.length; p.next = []; p.conf = []; paths.push(p); return p; }, arms = new Map();
const curve = (p0, d0, p1, d1) => { const L = dist(p0, p1), h = L * 0.42, a = [p0[0] + d0[0] * h, p0[1] + d0[1] * h], b = [p1[0] - d1[0] * h, p1[1] - d1[1] * h], n = Math.max(2, Math.ceil(L)); return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t * t * t * p1[k]); }); };
// кілька проходів: якщо поворот виходить гострішим, ніж може машина, відступаємо від перехрестя далі
let lost = 0;
for (let pass = 0; pass < 5; pass++) {
paths.length = 0; arms.clear(); lost = 0;
for (const e of edges) for (const back of [false, true]) {
  const n = back ? e.B : e.F; if (!n) continue;
  const line = cutLine(back ? [...e.pts].reverse() : e.pts, back ? e.tb : e.ta, e.L - (back ? e.ta : e.tb)), lw = (e.w.width - 0.6) / (e.F + e.B), lanes = [];
  // номер 0 = крайня права. Якщо смуг на карті менше, ніж напрямків, ділимо ширину навпіл
  for (let k = 0; k < n; k++) lanes.push(add({ pts: right(line, e.w.width / 2 - 0.3 - lw * (k + 0.5)), v: Math.min(e.w.maxspeed, 50) / 3.6, rank: e.rank, name: e.w.name, lane: k, edge: e, back }));
  lanes.forEach((l, k) => { l.right = lanes[k - 1]?.id ?? -1; l.left = lanes[k + 1]?.id ?? -1; });
  const arm = { e, back, lanes, from: back ? e.b : e.a, to: back ? e.a : e.b, turns: back ? e.turnB : e.turnF, d0: unit(sub(lanes[0].pts[1], lanes[0].pts[0])), d1: unit(sub(lanes[0].pts.at(-1), lanes[0].pts.at(-2))) };
  if (arm.to) arms.set(arm.to, { in: [...(arms.get(arm.to)?.in ?? []), arm], out: arms.get(arm.to)?.out ?? [] }); if (arm.from) arms.set(arm.from, { in: arms.get(arm.from)?.in ?? [], out: [...(arms.get(arm.from)?.out ?? []), arm] });
}

// ---------- повороти на перехрестях ----------
const bans = rels.filter((r) => r.tags.type === 'restriction' && r.via).map((r) => ({ kind: r.tags.restriction, via: r.via, from: r.members.filter((m) => m.role === 'from').map((m) => m.ref), to: r.members.filter((m) => m.role === 'to').map((m) => m.ref) }));
for (const [node, { in: ins, out: outs }] of arms) for (const a of ins) {
  const rules = bans.filter((b) => b.via === node && b.from.includes(a.e.w.id)), only = rules.filter((b) => b.kind.startsWith('only')), no = rules.filter((b) => b.kind.startsWith('no'));
  const opts = outs.filter((o) => o.e !== a.e && (!only.length || only.some((b) => b.to.includes(o.e.w.id))) && !no.some((b) => b.to.includes(o.e.w.id))).map((o) => ({ o, turn: Math.atan2(a.d1[0] * o.d0[1] - a.d1[1] * o.d0[0], a.d1[0] * o.d0[0] + a.d1[1] * o.d0[1]) * 57.3 })).filter((q) => Math.abs(q.turn) < 150).sort((p, q) => p.turn - q.turn);
  if (!opts.length) { lost++; continue; }
  const cls = (t) => (t > 32 ? 'left' : t < -32 ? 'right' : 'through'), N = a.lanes.length;
  for (const { o, turn } of opts) {
    const c = cls(turn), M = o.lanes.length; let pick = [];
    if (a.turns && a.turns.length === N) a.lanes.forEach((l, k) => { if (a.turns[N - 1 - k].some((t) => t.replace(/slight_|sharp_/, '') === c)) pick.push(k); });
    if (!pick.length) pick = opts.length === 1 || c === 'through' ? a.lanes.map((_, k) => k) : c === 'right' ? [0] : [N - 1];
    // дві крайні смуги не звужуємо в одну різким зигзагом: такі смуги лишаються без продовження
    if (c === 'through') { const ok = pick.filter((k) => { const p = a.lanes[k].pts.at(-1), q = o.lanes[Math.min(M - 1, k)].pts[0], d = sub(q, p); return Math.abs(d[0] * a.d1[1] - d[1] * a.d1[0]) < 0.6 * Math.max(4, d[0] * a.d1[0] + d[1] * a.d1[1]); }); if (ok.length) pick = ok; }
    pick.forEach((k, i) => { const to = c === 'left' ? Math.max(0, M - pick.length + i) : c === 'right' ? Math.min(M - 1, i) : Math.min(M - 1, k), A = a.lanes[k], B = o.lanes[to]; A.next.push(add({ pts: curve(A.pts.at(-1), a.d1, B.pts[0], o.d0), v: 13.9, rank: A.rank * 10 + { through: 2, right: 1, left: 0 }[c], turn: { through: 0, right: -1, left: 1 }[c], node, from: A.id, to: B.id, left: -1, right: -1 }).id); });
  }
}
for (const p of paths) if (p.node) p.next = [p.to];
const tight = paths.filter((p) => p.node && p.pts.some((b, k) => { if (!k || k === p.pts.length - 1) return false; const u = sub(b, p.pts[k - 1]), w = sub(p.pts[k + 1], b); return Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])) / Math.max(0.3, (len(u) + len(w)) / 2) > 0.45; }));
let changed = false;
for (const p of tight) for (const [l, end] of [[paths[p.from], true], [paths[p.to], false]]) { const e = l.edge, k = end !== l.back ? 'tb' : 'ta'; if (e.L - e.ta - e.tb > 5) { e[k] += 1.5; changed = true; } }
if (!changed) break;
}
// смуга без жодного дозволеного продовження: стрілка веде туди, куди не можна, тож пропускаємо в сусідню
for (const { in: ins } of arms.values()) for (const a of ins) for (const l of a.lanes) if (!l.next.length) { const n = a.lanes.filter((q) => q.next.length).sort((p, q) => Math.abs(p.lane - l.lane) - Math.abs(q.lane - l.lane))[0]; if (!n) continue; const t = paths[paths[n.next[0]].to], d = unit(sub(t.pts[1], t.pts[0])); l.next.push(add({ pts: curve(l.pts.at(-1), a.d1, t.pts[0], d), v: 13.9, rank: l.rank * 10, turn: paths[n.next[0]].turn, node: a.to, from: l.id, to: t.id, left: -1, right: -1 }).id); paths.at(-1).next = [t.id]; }

// ---------- конфлікти на перехресті ----------
const fine = (p) => { const L = total(p.pts), n = Math.ceil(L / 0.7); return Array.from({ length: n + 1 }, (_, i) => [(L * i) / n, pointAt(p.pts, (L * i) / n)]); }, turns = paths.filter((p) => p.node).map((p) => ({ p, f: fine(p) }));
for (const a of turns) for (const b of turns) if (a.p.id < b.p.id && a.p.node === b.p.node && a.p.from !== b.p.from) {
  let r = null; for (const [s, p] of a.f) for (const [t, q] of b.f) if (dist(p, q) < 2.3) r = r ? [Math.min(r[0], s), Math.max(r[1], s), Math.min(r[2], t), Math.max(r[3], t)] : [s, s, t, t];
  if (r) { a.p.conf.push([b.p.id, ...r.map(r2)]); b.p.conf.push([a.p.id, r2(r[2]), r2(r[3]), r2(r[0]), r2(r[1])]); }
}

// ---------- світлофори ----------
/** Сигнал = група смуг одного напрямку. Вузол на самому перехресті керує всіма підходами, вузол на вулиці лише своїм напрямком. */
const heads = [], signals = [], crossS = [...nodes.values()].filter((n) => n.tags.crossing === 'traffic_signals');
const control = (arm, s, junction) => {
  const l0 = arm.lanes[0], L0 = total(l0.pts); let stop = Math.min(L0 - 0.3, s);
  for (const c of crossS) { const [d, q] = sOf(l0.pts, c.p); if (d < arm.e.w.width && q > stop - 9 && q < stop + 12) stop = Math.min(stop, q - 3.4); }
  stop = Math.max(1, stop); const id = signals.length, dir = arm.d1; signals.push({ junction, dir, name: arm.e.w.name });
  for (const l of arm.lanes) { l.sig = id; l.stop = r2(Math.min(total(l.pts), stop)); }
  const p = pointAt(l0.pts, stop + 0.8), n = [dir[1], -dir[0]], side = (arm.e.w.width - 0.6) / (arm.e.F + arm.e.B) / 2 + 1.1; heads.push({ x: r2(p[0] + n[0] * side), z: r2(-(p[1] + n[1] * side)), dir: Math.round(Math.atan2(-dir[1], -dir[0]) * 1000) / 1000, sig: id });
};
for (const n of nodes.values()) if (n.tags.highway === 'traffic_signals' && seen(n.p)) {
  if (arms.has(n.id) && arms.get(n.id).in.length > 1 && !n.tags['traffic_signals:direction']) { for (const a of arms.get(n.id).in) control(a, 1e9, n.id); continue; }
  const dirn = n.tags['traffic_signals:direction'] ?? 'both'; let best = null;
  for (const a of [...arms.values()].flatMap((q) => q.in)) if (a.e.w.refs.includes(n.id) && (dirn === 'both' || a.back === (dirn === 'backward'))) { const [d, s] = sOf(a.lanes[0].pts, n.p); if (d < a.e.w.width / 2 + 1.5 && (!best || d < best.d)) best = { a, s, d }; }
  if (best && best.a.lanes[0].sig === undefined) control(best.a, best.s - 1.5, 'm');
}
// фази: протилежні підходи одного перехрестя їдуть разом; окремі сигнали поруч = одне складне перехрестя, кожен має свою фазу
const groups = []; signals.forEach((s, i) => { const h = heads[i]; let g = groups.find((q) => q.key === s.junction && (s.junction !== 'm' || dist([q.x, q.z], [h.x, h.z]) < 130)); if (!g) groups.push((g = { key: s.junction, x: h.x, z: h.z, phases: [] })); const f = s.junction !== 'm' && g.phases.find((p) => p.some((j) => Math.abs(signals[j].dir[0] * s.dir[0] + signals[j].dir[1] * s.dir[1]) > 0.75)); f ? f.push(i) : g.phases.push([i]); });

// ---------- межа дозволеної зони: машини проїжджають, гравець ні ----------
const signs = [], open = (b) => edges.some((e) => e.w.kind !== 'service' && sOf(e.pts, [b.x, b.y])[0] < 1), barriers = D.barriers.filter((b) => !open(b));
for (const b of D.barriers) if (open(b)) {   // праворуч від того, хто виїжджає
  const d = [Math.cos(b.dir), Math.sin(b.dir)], k = b.x + d[0] > px0 && b.x + d[0] < px1 && b.y + d[1] > py0 && b.y + d[1] < py1 ? -1 : 1, o = [d[0] * k, d[1] * k], w = b.width / 2 + 0.9;
  for (const s of b.width > 9 ? [1, -1] : [1]) signs.push([r2(b.x + o[1] * w * s - o[0] * 1.5), r2(-(b.y - o[0] * w * s - o[1] * 1.5)), Math.round(Math.atan2(-o[1], -o[0]) * 1000) / 1000]);
}
// смуги, що обриваються посеред видимого міста, з маршрутів прибираємо
const atEdge = (p) => { const [x, y] = p.pts.at(-1); return Math.min(x - vx0, vx1 - x, y - vy0, vy1 - y) < 12; }, dead = new Set();
for (let hit = true; hit;) { hit = false; for (const p of paths) if (!dead.has(p.id) && !(p.edge && atEdge(p)) && p.next.every((n) => dead.has(n))) { dead.add(p.id); hit = true; } }
for (const p of paths) p.next = p.next.filter((n) => !dead.has(n));

const out = {
  paths: paths.map((p) => ({ pts: p.pts.map(([x, y]) => [r2(x), r2(-y)]), v: r2(p.v), rank: p.edge ? p.rank * 10 : p.rank, next: p.next, left: p.left, right: p.right, turn: p.turn ?? 0, junction: !!p.node, ...(dead.has(p.id) ? { dead: true } : {}), ...(p.conf.length ? { conf: p.conf } : {}), ...(p.sig !== undefined ? { sig: p.sig, stop: p.stop } : {}) })),
  signals: signals.length, groups: groups.map((g) => g.phases), heads: heads.map((h) => [h.x, h.z, h.dir, h.sig]), signs, barriers: barriers.map((b) => [b.x, r2(-b.y), b.dir, b.width]),
};
writeFileSync(new URL('build/city/traffic.json', root), JSON.stringify(out));
const lanes = out.paths.filter((p) => !p.junction);
console.log('смуг', lanes.length, 'км', (paths.filter((p) => p.edge).reduce((a, p) => a + total(p.pts), 0) / 1000).toFixed(2), 'поворотів', out.paths.length - lanes.length, 'конфліктів', turns.reduce((a, t) => a + t.p.conf.length, 0) / 2, 'глухих', lanes.filter((p) => p.dead).length, 'підходів без виїзду', lost);
console.log('сигнали', signals.map((s, i) => `${i}:${s.name} ${heads[i].x},${heads[i].z}`), 'фази', JSON.stringify(out.groups), 'знаків', signs.length, 'бар\'єрів', out.barriers.length);
