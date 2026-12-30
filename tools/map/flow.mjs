/**
 * Течія річок: куди й як швидко несе воду. data/<ділянка>.json + input/map.osm -> build/city/flow.bin. node tools/map/flow.mjs [ділянка]
 * Квадрат 2048 м (той самий, що в пробі світла), 2 м на піксель, 4 байти: швидкість x і z (128 = стоїть, край шкали = TOP м/с), відстань до берега (255 = 16 м), 255.
 * Напрям: лінія річки в OpenStreetMap завжди проведена за течією. Швидкості припущені: на картах їх немає.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { readOsm } from './osm.mjs';

const root = new URL('../../', import.meta.url), D = JSON.parse(readFileSync(new URL(`data/${process.argv[2] ?? 'center'}.json`, root), 'utf8')), { ways } = readOsm(root, D.origin);
const N = 1024, SIZE = 2048, PX = SIZE / N, TOP = 1.2, [vx0, vy0] = D.view, out = new Uint8Array(N * N * 4), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
for (let i = 0; i < out.length; i += 4) { out[i] = out[i + 1] = 128; out[i + 3] = 255; }
const segs = (pts, closed) => pts.slice(closed ? 0 : 1).map((p, i) => (closed ? [p, pts[(i + 1) % pts.length]] : [pts[i], p])).map(([a, b]) => ({ a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) })).filter((s) => s.l > 0.01).map((s) => ({ ...s, u: [(s.b[0] - s.a[0]) / s.l, (s.b[1] - s.a[1]) / s.l] }));
const dist = (s, x, y) => { const t = clamp((x - s.a[0]) * s.u[0] + (y - s.a[1]) * s.u[1], 0, s.l); return Math.hypot(s.a[0] + s.u[0] * t - x, s.a[1] + s.u[1] * t - y); };
const inside = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const lines = [...ways.values()].filter((w) => w.tags.waterway === 'river' && !w.tags.tunnel).flatMap((w) => segs(w.pts, false)); let wet = 0, fast = 0;
for (const w of D.water) {
  const xs = w.rings[0].map((p) => p[0]), ys = w.rings[0].map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], M = 5;
  const river = lines.filter((s) => inside(w.rings, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2) || [s.a, s.b].some((p) => inside(w.rings, ...p)));
  if (!river.length) continue;   // ставок: вода стоїть
  const near = lines.filter((s) => Math.max(s.a[0], s.b[0]) > box[0] - 120 && Math.min(s.a[0], s.b[0]) < box[2] + 120 && Math.max(s.a[1], s.b[1]) > box[1] - 120 && Math.min(s.a[1], s.b[1]) < box[3] + 120 && (river.includes(s) || w.stream === false)), shore = w.rings.flatMap((r) => segs(r, true)), full = w.stream ? 2.5 : 14, v = w.stream ? 0.7 : 0.55;
  for (let j = Math.max(0, Math.floor((vy0 + SIZE - box[3] - M) / PX)); j < Math.min(N, (vy0 + SIZE - box[1] + M) / PX); j++) for (let i = Math.max(0, Math.floor((box[0] - M - vx0) / PX)); i < Math.min(N, (box[2] + M - vx0) / PX); i++) {
    const x = vx0 + (i + 0.5) * PX, y = vy0 + SIZE - (j + 0.5) * PX, is = inside(w.rings, x, y); let bank = 1e9, side = null; for (const s of shore) { const d = dist(s, x, y); if (d < bank) { bank = d; side = s; } }
    if (!is && bank > M) continue;
    let ux = 0, uy = 0, mid = 1e9; for (const s of near) { const d = dist(s, x, y), k = s.l / (d * d + 60) ** 2; mid = Math.min(mid, d); ux += s.u[0] * k; uy += s.u[1] * k; } let l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    const along = Math.sign(side.u[0] * ux + side.u[1] * uy) || 1, k = (1 - ease(bank / 7)) * Math.abs(side.u[0] * ux + side.u[1] * uy); ux += (side.u[0] * along - ux) * k; uy += (side.u[1] * along - uy) * k; l = Math.hypot(ux, uy) || 1;   // біля берега вода йде вздовж нього
    const speed = is ? v * (0.25 + 0.75 * ease(bank / full)) * (1 - 0.85 * ease((mid - 55) / 50)) : v * 0.25, o = (j * N + i) * 4; if (!is && out[o + 2]) continue;   // далеко від стрижня, у затоці, майже стоїть
    out[o] = Math.round(128 + (ux / l) * (speed / TOP) * 127); out[o + 1] = Math.round(128 - (uy / l) * (speed / TOP) * 127); out[o + 2] = is ? Math.max(1, Math.min(255, Math.round((bank / 16) * 255))) : 0; if (is) { wet++; if (speed > 0.4) fast++; }
  }
}
writeFileSync(new URL('build/city/flow.bin', root), out); console.log('течія:', wet * PX * PX, 'м² води, з них швидкої', fast * PX * PX, 'м²');
