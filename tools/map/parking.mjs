/**
 * Припарковані машини: data/<ділянка>.json + build/city/{traffic,people}.json -> build/city/parked.json.
 *   node tools/map/parking.mjs [ділянка]
 * Запускати після build.mjs, traffic.mjs і people.mjs. Де саме стоять машини, задає parking в areas.json.
 * Машина стає лише туди, де не заважає: поза смугами руху, проїздами, переходами й стежками людей, не в дереві й не в стовпі.
 * Пише рядки [x, z, напрям носа, модель, колір, колеса на тротуарі] у координатах гри: z на південь, біти коліс: переднє ліве, переднє праве, заднє ліве, заднє праве.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MODELS, PAINTS } from '../../src/config/traffic.ts';
import { corners, overlap, toLine } from './lots.mjs';
import { ground } from './mask.mjs';

const area = process.argv[2] ?? 'center', root = new URL('../../', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const cfg = json('tools/map/areas.json')[area], set = cfg.parking, D = json(`data/${area}.json`), traffic = json('build/city/traffic.json'), people = json('build/city/people.json'), { K, kind } = ground(D, cfg);
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), flip = ([x, z]) => [x, -z];

// ---------- перешкоди: точки з радіусом, розкладені по клітинках ----------
const CELL = 8, grid = new Map();
const add = (p, r, tag) => { const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`, l = grid.get(k); if (l) l.push([p[0], p[1], r, tag]); else grid.set(k, [[p[0], p[1], r, tag]]); };
const lineOf = (pts, r, tag, step = 0.6) => { for (let i = 1; i < pts.length; i++) { const n = Math.max(1, Math.ceil(dist(pts[i - 1], pts[i]) / step)); for (let k = 0; k <= n; k++) add([pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / n, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / n], r, tag); } };
for (const t of D.trees) add([t.x, t.y], 0.24 * t.scale + 0.3);
for (const l of D.lamps) add([l.x, l.y], 0.45);
for (const b of D.benches) add([b.x, b.y], 1.2);
for (const b of D.bollards) add(b, 0.4);
for (const p of [...traffic.wires.poles, ...traffic.heads, ...traffic.signs]) add(flip(p), 0.5);
for (const b of D.barriers) add([b.x, b.y], b.width / 2 + 3);
for (const c of D.crossings) for (let v = -c.width / 2 - 2; v <= c.width / 2 + 2; v += 1) add([c.x - c.dir[1] * v, c.y + c.dir[0] * v], 5);
for (const l of [...D.fences, ...D.parapets]) lineOf(l, 0.5);
for (const l of [...D.terraces, ...D.solids.map((s) => s.pts)]) lineOf([...l, l[0]], 0.6);
if (D.splash) add(D.splash.at, D.splash.half * 1.42 + 1.5);
if (D.underpass) for (const p of D.underpass.parts) if (p.open) lineOf([...p.pts, p.pts[0]], 1.6);
/** Смуги руху: пів ширини найширшої машини, що тут їздить, і запас; у повороті довгі машини зрізають кут */
for (const p of traffic.paths) lineOf(p.pts.map(flip), (p.wire !== undefined ? 1.25 : p.rank >= 30 ? 1.2 : 0.95) + (p.junction ? 0.9 : 0.35), 'lane');
/** Середину кожної вулиці й проїзду лишаємо вільною для гравця */
for (const s of D.streets) lineOf(s.pts, s.kind === 'service' ? 1.5 : 1.7, 'lane');
for (const e of people.edges) lineOf(e.pts.map(flip), 0.5, 'walk');

/** Чи нікого не зачепить прямокутник машини */
const cars = [], carGrid = new Map(), carKey = (p) => [Math.floor(p[0] / 10), Math.floor(p[1] / 10)];
const [px0, py0, px1, py1] = cfg.play;
function fits(c, dir, hl, hw, gap) {
  if (c[0] < px0 + 6 || c[0] > px1 - 6 || c[1] < py0 + 6 || c[1] > py1 - 6) return false;
  const ux = Math.cos(dir), uy = Math.sin(dir), R = hl + 6;
  for (let i = Math.floor((c[0] - R) / CELL); i <= Math.floor((c[0] + R) / CELL); i++) for (let j = Math.floor((c[1] - R) / CELL); j <= Math.floor((c[1] + R) / CELL); j++) for (const [x, y, r] of grid.get(`${i},${j}`) ?? []) {
    const dx = x - c[0], dy = y - c[1], a = Math.max(0, Math.abs(dx * ux + dy * uy) - hl), b = Math.max(0, Math.abs(dy * ux - dx * uy) - hw);
    if (a * a + b * b < r * r) return false;
  }
  for (let a = -hl; a <= hl + 0.01; a += hl / 5) for (let b = -hw; b <= hw + 0.01; b += hw / 2) { const k = kind([c[0] + ux * a - uy * b, c[1] + uy * a + ux * b]); if (k !== K.road && k !== K.main && k !== K.kerb && k !== K.plaza && k !== K.walk) return false; }
  for (const [x, y] of corners(c, dir, hl + 0.35, hw + 0.35)) if (kind([x, y]) === K.house) return false;
  const box = corners(c, dir, hl + gap / 2, hw + 0.2), [i, j] = carKey(c);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of carGrid.get(`${i + a},${j + b}`) ?? []) if (overlap(box, q)) return false;
  return true;
}
const LIGHT = MODELS.map((m, i) => [m, i]).filter(([m]) => !m.route), total = LIGHT.reduce((a, [m]) => a + m.share, 0);
const pickModel = (long) => { let r = rnd() * total; for (const [m, i] of LIGHT) if ((r -= m.share) <= 0) return m.length > long ? 1 : i; return 1; };
function park(c, dir, model, gap = 0.7) {
  const m = MODELS[model], hl = m.length / 2, hw = m.width / 2;
  if (!fits(c, dir, hl, hw, gap)) return false;
  const [i, j] = carKey(c), k = `${i},${j}`, box = corners(c, dir, hl + gap / 2, hw + 0.2); if (carGrid.has(k)) carGrid.get(k).push(box); else carGrid.set(k, [box]);
  const ux = Math.cos(dir), uy = Math.sin(dir); let up = 0;
  [[m.front, 1], [m.front, -1], [m.rear, 1], [m.rear, -1]].forEach(([z, s], n) => { const q = kind([c[0] + ux * z - uy * m.track * s, c[1] + uy * z + ux * m.track * s]); if (q !== K.road && q !== K.main) up |= 1 << n; });
  cars.push({ c, dir, model, up, paint: PAINTS[Math.floor(rnd() * PAINTS.length)] }); return true;
}

// ---------- стоянки ----------
const count = {};
for (const [x, y, dir, lot] of D.stalls) {
  if (rnd() > (set.lots[lot] ?? set.lots._)) continue;
  const turn = rnd() < 0.7 ? 0 : Math.PI, off = (rnd() - 0.5) * 0.4;   // більшість заїжджає носом; стають не ідеально рівно
  if (park([x + Math.cos(dir) * off, y + Math.sin(dir) * off], dir + turn + (rnd() - 0.5) * 0.05, pickModel(5), 0.1)) count['стоянки'] = (count['стоянки'] ?? 0) + 1;
}
// ---------- уздовж вулиць ----------
const inBox = (p, b) => !b || (p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3]);
for (const s of D.streets) {
  const rules = set.streets.filter((r) => r.name === s.name && (!r.kind || r.kind === s.kind)), base = set.kinds[s.kind] ?? 0;
  for (const side of [-1, 1]) for (let i = 1; i < s.pts.length; i++) {
    const [a, b] = [s.pts[i - 1], s.pts[i]], L = dist(a, b); if (L < 5) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1] * side, u[0] * side], along = Math.atan2(u[1], u[0]);
    for (let q = 2.6 + rnd() * 2; q < L - 2.6; ) {
      const p = [a[0] + u[0] * q, a[1] + u[1] * q], rule = rules.find((r) => inBox(p, r.box)), across = rule?.mode === 'across', step = across ? 2.65 : 5.7 + rnd() * 1.6; q += step;
      if (rnd() > (rule?.fill ?? base)) continue;
      const model = pickModel(across ? 5 : 9), m = MODELS[model], half = across ? m.length / 2 : m.width / 2;
      // за рухом свого боку; навскіс чи носом до тротуару там, де так стоять насправді
      const dir = across ? Math.atan2(n[1], n[0]) + (rnd() < 0.75 ? 0 : Math.PI) + (rnd() - 0.5) * 0.08 : along + (side > 0 && !s.oneway ? Math.PI : 0) + (rnd() < 0.12 ? Math.PI : 0) + (rnd() - 0.5) * 0.04;
      // якнайближче до дороги: спершу біля бордюру, далі колесами на тротуарі
      for (let d = Math.max(s.width / 2 - half * 2, 1.7 + half); d < s.width / 2 + half + 2.6; d += 0.2) if (park([p[0] + n[0] * d, p[1] + n[1] * d], dir, model, across ? 0.1 : 0.8)) { const k = s.name ?? s.kind; count[k] = (count[k] ?? 0) + 1; break; }
    }
  }
}

/** Людям біля машин лишаємо стільки місця, скільки є: інакше вони йшли б крізь борт */
let tight = 0;
for (const e of people.edges) for (let i = 1; i < e.pts.length; i++) {
  const a = flip(e.pts[i - 1]), b = flip(e.pts[i]), L = dist(a, b); if (L < 0.01) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  for (const c of cars) {
    if (toLine(c.c, a, b) > 6) continue; const m = MODELS[c.model], box = corners(c.c, c.dir, m.length / 2, m.width / 2);
    for (let k = 0; k < 4; k++) for (let t = 0; t < 1; t += 0.1) {
      const p = [box[k][0] + (box[(k + 1) % 4][0] - box[k][0]) * t, box[k][1] + (box[(k + 1) % 4][1] - box[k][1]) * t], x = p[0] - a[0], y = p[1] - a[1], s = x * u[0] + y * u[1], v = y * u[0] - x * u[1];
      if (s < -0.4 || s > L + 0.4) continue; const free = Math.max(0, Math.round((Math.abs(v) - 0.35) * 100) / 100), key = v > 0 ? 'l' : 'r'; if (free < e[key]) { e[key] = free; tight++; }
    }
  }
}
const r2 = (v) => Math.round(v * 100) / 100;
writeFileSync(new URL('build/city/parked.json', root), JSON.stringify({ cars: cars.map(({ c, dir, model, paint, up }) => [r2(c[0]), r2(-c[1]), r2(Math.atan2(Math.cos(dir), -Math.sin(dir))), model, paint, up]) }));
writeFileSync(new URL('build/city/people.json', root), JSON.stringify(people));
const wheels = (f) => cars.filter(f).length;
console.log('припарковано', cars.length, 'на стоянках', count['стоянки'], 'цілком на тротуарі', wheels((c) => c.up === 15), 'частково', wheels((c) => c.up && c.up !== 15), 'звужено стежок', tight);
console.log(Object.entries(count).filter(([k]) => k !== 'стоянки').sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
