/**
 * Підземний перехід: план з areas.json (місця з OpenStreetMap) -> частини з висотою підлоги.
 * Частина: рівна площадка (flat), коридор (tunnel) або сходи просто неба (stairs). Контур проти годинникової стрілки, точки [x, y, z].
 * У коридору й сходів точки йдуть так: початок праворуч, кінець праворуч, кінець ліворуч, початок ліворуч.
 */
const r3 = (v) => Math.round(v * 1000) / 1000;

/** План без висот: площадки з'єднують «роти» (рівні зрізи) коридорів і сходів, тому частини прилягають без щілин */
export function plan(cfg) {
  const mouths = Object.fromEntries(Object.keys(cfg.nodes).map((k) => [k, []])), runs = [];
  const run = (kind, node, a, b, from, to, w, end, stop = from) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], P = (s, side) => [a[0] + u[0] * s - u[1] * side * w / 2, a[1] + u[1] * s + u[0] * side * w / 2], t = to ?? l - stop;
    const q = { kind, node, end, len: t - from, pts: [P(from, -1), P(t, -1), P(t, 1), P(from, 1)] }; runs.push(q);
    mouths[node].push([q.pts[0], q.pts[3]]); if (end) mouths[end].push([q.pts[2], q.pts[1]]);
  };
  for (const [a, b] of cfg.tunnels) run('tunnel', a, cfg.nodes[a], cfg.nodes[b], cfg.bend[a] ?? cfg.mouth, null, cfg.width, b, cfg.bend[b] ?? cfg.mouth);
  for (const s of cfg.stairs) run('stairs', s.from, s.at ?? cfg.nodes[s.from], s.to, s.mouth ?? cfg.mouth, s.length, s.width ?? cfg.stair);
  const flats = Object.entries(mouths).map(([node, m]) => {
    const c = [0, 1].map((k) => m.flat().reduce((a, p) => a + p[k], 0) / m.length / 2), ang = (e) => Math.atan2((e[0][1] + e[1][1]) / 2 - c[1], (e[0][0] + e[1][0]) / 2 - c[0]);
    return { kind: 'flat', node, pts: m.sort((a, b) => ang(a) - ang(b)).flat(), mouths: m.length };
  });
  return { runs, flats };
}

/** Висоти: підлога на clear + slab нижче найнижчої землі над собою, верх сходів урівень із землею. landAt = висота землі */
export function levels({ runs, flats }, cfg, landAt, high) {
  const deep = cfg.clear + cfg.slab, z = {}, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const f of flats) z[f.node] = Math.min(...f.pts.map((p) => landAt(p))) - deep;
  for (const r of runs) if (r.end) for (let i = 0; i <= 20; i++) for (const [a, b] of [[0, 1], [3, 2]]) {   // посеред коридору земля може бути нижча: опускаємо ближчий кінець
    const t = i / 20, over = z[r.node] * (1 - t) + z[r.end] * t - (landAt(mix(r.pts[a], r.pts[b], t)) - deep); if (over > 0) z[t < 0.5 ? r.node : r.end] -= over / Math.max(t, 1 - t);
  }
  const at = (p, h) => [r3(p[0]), r3(p[1]), r3(h)];
  return [...flats.map((f) => ({ kind: f.kind, open: false, pts: f.pts.map((p) => at(p, z[f.node])) })),
    ...runs.map((r) => ({ kind: r.kind, open: !r.end, pts: r.pts.map((p, i) => at(p, i === 0 || i === 3 ? z[r.node] : r.end ? z[r.end] : landAt(p) + high)) }))];
}
