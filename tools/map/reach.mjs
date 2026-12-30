/**
 * Куди машина може доїхати від старту: заливка по сітці з тими самими стінами, стовпами й водою, що у фізиці гри.
 * build/city/{level,t*}.json -> build/city/reach.json. Запускати після запікання, перед pack.mjs: node tools/map/reach.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Terrain } from '../../src/core/terrain.ts';

const dir = new URL('../../build/city/', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const level = json('level.json'), land = new Terrain(level.terrain), [x0, z0, x1, z1] = level.play;
/** Клітинок на метр у розрахунку; пів ширини машини; висота, під якою вона проїде; старт із src/game/Game.ts; менші закутки (м²) не показуємо */
const Q = 2, HALF = 0.9, TALL = 1.5, START = [92, 2], TINY = 40;
const W = (x1 - x0) * Q, H = (z1 - z0) * Q, FREE = 0, SOLID = 1, WATER = 2, OPEN = 3, cell = new Uint8Array(W * H);
const X = (i) => x0 + (i + 0.5) / Q, Z = (j) => z0 + (j + 0.5) / Q, lim = (v, m) => Math.min(m, Math.max(0, Math.floor(v)));
const block = (ax, az, bx, bz, r) => {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
  for (let j = lim((Math.min(az, bz) - r - z0) * Q, H); j < lim((Math.max(az, bz) + r - z0) * Q + 1, H); j++) for (let i = lim((Math.min(ax, bx) - r - x0) * Q, W); i < lim((Math.max(ax, bx) + r - x0) * Q + 1, W); i++) {
    const t = Math.min(1, Math.max(0, ((X(i) - ax) * dx + (Z(j) - az) * dz) / l));
    if (Math.hypot(ax + dx * t - X(i), az + dz * t - Z(j)) < r) cell[j * W + i] = SOLID;
  }
};
for (const { pts } of level.water) for (let j = 0; j < H; j++) {   // рядками; під мостом води не рахуємо
  const xs = []; pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length]; if (a[1] > Z(j) !== b[1] > Z(j)) xs.push(a[0] + ((Z(j) - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); });
  xs.sort((a, b) => a - b);
  for (let k = 0; k + 1 < xs.length; k += 2) for (let i = lim((xs[k] - x0) * Q + 0.5, W); i < lim((xs[k + 1] - x0) * Q + 0.5, W); i++) if (land.height(X(i), Z(j)) <= land.ground(X(i), Z(j)) + 0.01) cell[j * W + i] = WATER;
}
for (const f of readdirSync(dir)) if (/^t\d+_\d+\.json$/.test(f)) {
  const t = json(f);
  for (const [list, thick] of [[t.walls, 0.15], [t.rails, 0.08]]) for (const [ax, az, bx, bz, lo, hi] of list) {   // стінка під палубою мосту чи високо над дорогою не заважає
    const y = land.height((ax + bx) / 2, (az + bz) / 2);
    if (hi > y + 0.3 && lo < y + TALL) block(ax, az, bx, bz, thick + HALF);
  }
}
const poles = [...level.trees.map(([x, z, s]) => [x, z, 0.24 * s]), ...level.lamps.map(([x, z]) => [x, z, 0.13]), ...(level.poles ?? []).map(([x, z]) => [x, z, 0.2]), ...level.bollards.map(([x, z]) => [x, z, 0.13]), ...level.benches.map(([x, z]) => [x, z, 0.4])];
for (const [x, z, r] of poles) block(x, z, x, z, r + HALF);

const near = (c) => { const i = c % W; return [i ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W].filter((n) => n >= 0 && n < cell.length); };
const flood = (from, ok, mark) => { const all = [from]; mark(from); for (let k = 0; k < all.length; k++) for (const n of near(all[k])) if (ok(n)) { mark(n); all.push(n); } return all; };
flood(Math.floor((START[1] - z0) * Q) * W + Math.floor((START[0] - x0) * Q), (n) => cell[n] === FREE, (n) => { cell[n] = OPEN; });

// смужка вздовж стін, куди не стає лише середина машини, теж доступна: розширюємо на пів машини із запасом
const shut = new Uint8Array(cell.length), R = Math.ceil((HALF + 0.6) * Q);
for (let c = 0; c < cell.length; c++) shut[c] = cell[c] === FREE || cell[c] === SOLID ? 1 : 0;
const disc = []; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (Math.hypot(a, b) <= R) disc.push([a, b]);
for (let c = 0; c < cell.length; c++) if (cell[c] === OPEN && near(c).some((n) => cell[n] !== OPEN)) { const i = c % W, j = (c - i) / W; for (const [a, b] of disc) if (i + a >= 0 && i + a < W && j + b >= 0 && j + b < H) shut[(j + b) * W + i + a] = 0; }
const parts = [];
for (let c = 0; c < shut.length; c++) if (shut[c] === 1) { const all = flood(c, (n) => shut[n] === 1, (n) => { shut[n] = 2; }); if (all.length < TINY * Q * Q) for (const n of all) shut[n] = 0; else parts.push([Math.round(all.length / Q / Q), Math.round(X(c % W)), Math.round(Z(Math.floor(c / W)))]); }

// 1 м на клітинку, рядок за рядком: довжини проміжків, спершу доступний
const runs = [], w = W / Q, h = H / Q; let was = 0, n = 0;
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) if (shut[(j * Q + b) * W + i * Q + a]) s++; const v = s * 2 >= Q * Q ? 1 : 0; if (v !== was) { runs.push(n); n = 0; was = v; } n++; }
runs.push(n);
writeFileSync(new URL('reach.json', dir), JSON.stringify({ x: x0, z: z0, w, h, runs }));
console.log('недоступних ділянок', parts.length, 'разом м²', parts.reduce((a, p) => a + p[0], 0), 'найбільші [м², x, z]', JSON.stringify(parts.sort((a, b) => b[0] - a[0]).slice(0, 12)));
