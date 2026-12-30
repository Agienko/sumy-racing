/** Растр землі, 25 см на клітинку: що лежить у точці міста. Спільний для стежок людей і стовпів контактної мережі. Координати карти: x на схід, y на північ. */
export function ground(D, cfg) {
  const [vx0, vy0, vx1, vy1] = cfg.view, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const Q = 4, W = Math.ceil((vx1 - vx0) * Q), H = Math.ceil((vy1 - vy0) * Q), mask = new Uint8Array(W * H), K = { none: 0, road: 1, kerb: 2, plaza: 3, walk: 4, grass: 5, water: 6, beds: 7, house: 8, main: 9 };
  const fill = (rings, kind, only) => {   // парне-непарне заповнення рядками
    let lo = 1e9, hi = -1e9; for (const r of rings) for (const p of r) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    for (let j = Math.max(0, Math.floor((lo - vy0) * Q)); j <= Math.min(H - 1, Math.ceil((hi - vy0) * Q)); j++) {
      const y = vy0 + (j + 0.5) / Q, xs = []; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - vx0) * Q - 0.5)); i <= Math.min(W - 1, Math.floor((xs[k + 1] - vx0) * Q - 0.5)); i++) if (!only || mask[j * W + i] === only) mask[j * W + i] = kind;
    }
  };
  for (const k of ['grass', 'walk', 'plaza', 'beds', 'water', 'kerb', 'road']) { const { v, i } = D.ground[k]; for (let t = 0; t < i.length; t += 3) fill([[0, 1, 2].map((q) => [v[i[t + q] * 2], v[i[t + q] * 2 + 1]])], K[k]); }
  for (const s of D.streets) if (s.kind !== 'service') for (let i = 1; i < s.pts.length; i++) { const [a, b] = [s.pts[i - 1], s.pts[i]], l = dist(a, b) || 1, n = [(-(b[1] - a[1]) / l) * (s.width / 2 + 0.5), ((b[0] - a[0]) / l) * (s.width / 2 + 0.5)], e = [((b[0] - a[0]) / l) * 2, ((b[1] - a[1]) / l) * 2]; fill([[[a[0] - e[0] + n[0], a[1] - e[1] + n[1]], [b[0] + e[0] + n[0], b[1] + e[1] + n[1]], [b[0] + e[0] - n[0], b[1] + e[1] - n[1]], [a[0] - e[0] - n[0], a[1] - e[1] - n[1]]]], K.main, K.road); }
  for (const b of D.buildings) if (b.base < 2.2) fill(b.pts, K.house);
  for (const r of D.terraces) fill([r], K.house);
  for (const s of D.solids ?? []) fill([s.pts], K.house);
  for (const p of D.underpass?.parts ?? []) if (p.open) { const [x, y] = [0, 1].map((k) => p.pts.reduce((a, q) => a + q[k], 0) / 4); fill([p.pts.map((q) => { const l = dist(q, [x, y]); return [q[0] + ((q[0] - x) / l) * 1.1, q[1] + ((q[1] - y) / l) * 1.1]; })], K.house); }   // сходи в перехід люди обходять
  { const c = D.altanka.center; fill([Array.from({ length: 16 }, (_, i) => [c[0] + 5.6 * Math.cos((i * Math.PI) / 8), c[1] + 5.6 * Math.sin((i * Math.PI) / 8)])], K.house); }
  const kind = (p) => { const i = Math.floor((p[0] - vx0) * Q), j = Math.floor((p[1] - vy0) * Q); return i < 0 || j < 0 || i >= W || j >= H ? -1 : mask[j * W + i]; };
  return { K, kind, mask, Q, W, H };
}
