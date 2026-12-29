/**
 * Рельєф: input/elevation/N50_E034.tif + input/map.osm -> data/terrain.json (висота землі, сітка 8 м, уся карта).
 *   node tools/map/terrain.mjs
 * Copernicus GLO-30 міряє поверхню разом із дахами й кронами. Тут шукаємо гладку землю під ними:
 * точки на будинках і в лісі майже не враховуємо, а те, що стирчить угору, вважаємо предметом, а не пагорбом.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { openDem } from './dem.mjs';
import { readOsm } from './osm.mjs';

const root = new URL('../../', import.meta.url), cfg = JSON.parse(readFileSync(new URL('areas.json', import.meta.url), 'utf8')).pokrovska;
const { ways, rels, nodes, kx, ky, bounds } = readOsm(root, cfg.origin), dem = openDem(new URL('input/elevation/N50_E034.tif', root));

// ---------- що стоїть на землі: растр 6 м ----------
const PAD = 60, X0 = bounds[0] - PAD, Y0 = bounds[1] - PAD, RX = 6, rw = Math.ceil((bounds[2] - bounds[0] + 2 * PAD) / RX), rh = Math.ceil((bounds[3] - bounds[1] + 2 * PAD) / RX);
const paint = (rings, out) => { for (let j = 0; j < rh; j++) { const y = Y0 + (j + 0.5) * RX, xs = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const a = r[i], b = r[k]; if ((a[1] > y) !== (b[1] > y)) xs.push(((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.ceil((xs[i] - X0) / RX - 0.5)); c < rw && X0 + (c + 0.5) * RX < xs[i + 1]; c++) out[j * rw + c] = 1; } };
const built = new Uint8Array(rw * rh), wood = new Uint8Array(rw * rh), water = new Uint8Array(rw * rh);
const put = (t, rings) => { if (t.building && t.building !== 'no') paint(rings, built); if (t.natural === 'wood' || t.landuse === 'forest' || t.leisure === 'park') paint(rings, wood); if (t.natural === 'water' && t.water !== 'fountain') paint(rings, water); };
for (const w of ways.values()) if (w.closed) put(w.tags, [w.pts]);
for (const r of rels) if (r.tags.type === 'multipolygon') { const own = r.members.map((m) => ways.get(m.ref)).filter((w) => w?.closed).map((w) => w.pts); if (own.length) put(r.tags, own); }
const share = (m, x, y, d) => { let n = 0, s = 0; for (let j = Math.floor((y - d - Y0) / RX); j <= (y + d - Y0) / RX; j++) for (let i = Math.floor((x - d - X0) / RX); i <= (x + d - X0) / RX; i++) if (i >= 0 && j >= 0 && i < rw && j < rh) { n++; s += m[j * rw + i]; } return n ? s / n : 0; };

// ---------- виміри ----------
const G = 24, gw = Math.ceil((bounds[2] - bounds[0] + 2 * PAD) / G) + 1, gh = Math.ceil((bounds[3] - bounds[1] + 2 * PAD) / G) + 1, obs = [];
for (let r = Math.floor(dem.row(cfg.origin.lat + (bounds[3] + PAD) / ky)); r <= dem.row(cfg.origin.lat + (bounds[1] - PAD) / ky); r++) for (let c = Math.floor(dem.col(cfg.origin.lon + (bounds[0] - PAD) / kx)); c <= dem.col(cfg.origin.lon + (bounds[2] + PAD) / kx); c++) {
  const x = (dem.lon(c) - cfg.origin.lon) * kx, y = (dem.lat(r) - cfg.origin.lat) * ky, u = (x - X0) / G, v = (y - Y0) / G;
  if (u < 0 || v < 0 || u >= gw - 1 || v >= gh - 1) continue;
  const b = share(built, x, y, 21), t = share(wood, x, y, 18), wet = share(water, x, y, 12);
  obs.push({ x, y, z: dem.px(c, r), b, t, wet, base: wet > 0.6 ? 6 : 0.02 + (1 - b) ** 5 * (1 - 0.7 * t), k: Math.floor(v) * gw + Math.floor(u), fu: u - Math.floor(u), fv: v - Math.floor(v) });
}
// ---------- гладка поверхня: сума w (g - z)^2 + L * (кривина)^2, кілька проходів із новими вагами ----------
const N = gw * gh, L = 2, corner = (o) => [[o.k, (1 - o.fu) * (1 - o.fv)], [o.k + 1, o.fu * (1 - o.fv)], [o.k + gw, (1 - o.fu) * o.fv], [o.k + gw + 1, o.fu * o.fv]];
for (const o of obs) o.c = corner(o);
const at = (g, o) => o.c.reduce((a, [k, q]) => a + g[k] * q, 0);
const mul = (g) => {
  const out = new Float64Array(N);
  for (const o of obs) { const e = at(g, o) * o.w; for (const [k, q] of o.c) out[k] += e * q; }
  const line = (a, b, c, f) => { const d = (g[a] - 2 * g[b] + g[c]) * L * f; out[a] += d; out[b] -= 2 * d; out[c] += d; };
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i; if (i > 0 && i < gw - 1) line(k - 1, k, k + 1, 1); if (j > 0 && j < gh - 1) line(k - gw, k, k + gw, 1); if (i < gw - 1 && j < gh - 1) { const d = (g[k] - g[k + 1] - g[k + gw] + g[k + gw + 1]) * L * 2; out[k] += d; out[k + 1] -= d; out[k + gw] -= d; out[k + gw + 1] += d; } }
  return out;
};
let g = new Float64Array(N).fill(133);
const dot = (a, b) => { let s = 0; for (let i = 0; i < N; i++) s += a[i] * b[i]; return s; };
for (let pass = 0; pass < 14; pass++) {
  for (const o of obs) { const r = pass ? o.z - at(g, o) : 0; o.w = o.wet > 0.6 ? o.base : o.base * (r > 0 ? 1 / (1 + (r / 1.1) ** 2) : 1 / (1 + (r / 3.5) ** 2)); }
  const rhs = new Float64Array(N); for (const o of obs) for (const [k, q] of o.c) rhs[k] += o.w * o.z * q;
  let Ag = mul(g), r = rhs.map((v, i) => v - Ag[i]), p = r.slice(), rr = dot(r, r);
  for (let it = 0; it < 900 && rr > 1e-6; it++) { const Ap = mul(p), a = rr / dot(p, Ap); for (let i = 0; i < N; i++) { g[i] += a * p[i]; r[i] -= a * Ap[i]; } const n = dot(r, r), b = n / rr; rr = n; for (let i = 0; i < N; i++) p[i] = r[i] + b * p[i]; }
}
// ---------- сітка 8 м, плавна інтерполяція (кубічний B-сплайн без зайвих хвиль) ----------
const B = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], cl = (v, m) => Math.max(0, Math.min(m, v));
const height = (x, y) => { const u = (x - X0) / G, v = (y - Y0) / G, i = Math.floor(u), j = Math.floor(v), bu = B(u - i), bv = B(v - j); let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += bu[a] * bv[b] * g[cl(j - 1 + b, gh - 1) * gw + cl(i - 1 + a, gw - 1)]; return s; };
const STEP = 8, x0 = Math.ceil((bounds[0] - 40) / STEP) * STEP, y0 = Math.ceil((bounds[1] - 40) / STEP) * STEP, w = Math.floor((bounds[2] + 40 - x0) / STEP) + 1, h = Math.floor((bounds[3] + 40 - y0) / STEP) + 1;
const z = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z.push(Math.round(height(x0 + i * STEP, y0 + j * STEP) * 100));
writeFileSync(new URL('data/terrain.json', root), JSON.stringify({ attribution: 'Copernicus WorldDEM-30 © DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, надано за програмою COPERNICUS Європейським Союзом та ESA; усі права застережено', note: 'сантиметри над рівнем моря (EGM2008); дахи й крони прибрано розрахунком', x0, y0, step: STEP, w, h, z }));

// ---------- перевірка ----------
const open = obs.filter((o) => o.b < 0.02 && o.t < 0.05 && o.wet < 0.05), res = open.map((o) => o.z - at(g, o)).sort((a, b) => a - b), q = (a, p) => a[Math.floor((a.length - 1) * p)];
console.log('вимірів', obs.length, 'на відкритій землі', open.length, 'похибка там, м: 10%', q(res, 0.1).toFixed(1), 'медіана', q(res, 0.5).toFixed(1), '90%', q(res, 0.9).toFixed(1));
let good = 0, bad = 0, len = 0; const flat = [];
for (const o of ways.values()) if (/^(up|down)$/.test(o.tags.incline ?? '') && o.pts.length > 1) { const d = (height(...o.pts.at(-1)) - height(...o.pts[0])) * (o.tags.incline === 'up' ? 1 : -1); len = Math.hypot(o.pts.at(-1)[0] - o.pts[0][0], o.pts.at(-1)[1] - o.pts[0][1]); if (len < 4 || Math.abs(d) < 0.1) flat.push(d); else d > 0 ? good++ : bad++; }
console.log('напрям підйому з OSM: збігся', good, 'не збігся', bad, 'замало даних', flat.length);
const slopes = []; for (const o of ways.values()) if (/^(primary|secondary|tertiary|residential|unclassified)$/.test(o.tags.highway ?? '')) for (let i = 1; i < o.pts.length; i++) { const [a, b] = [o.pts[i - 1], o.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s + 20 < l; s += 20) { const P = (t) => height(a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l); slopes.push(Math.abs(P(s + 20) - P(s)) / 20 * 100); } }
slopes.sort((a, b) => a - b); console.log('ухил вулиць, %: медіана', q(slopes, 0.5).toFixed(1), '95%', q(slopes, 0.95).toFixed(1), 'найбільший', slopes.at(-1).toFixed(1));
for (let y = 200; y >= -140; y -= 40) console.log(String(y).padStart(5), Array.from({ length: 16 }, (_, i) => height(-420 + i * 54, y).toFixed(1).padStart(6)).join(''));
