/** Мінікарта: контури будинків, вода й пішохідні вулиці з назвами. data/<ділянка>.json + input/map.osm -> build/city/minimap.json. node tools/map/minimap.mjs [ділянка] */
import { readFileSync, writeFileSync } from 'node:fs';
import { readOsm } from './osm.mjs';

const area = process.argv[2] ?? 'center', root = new URL('../../', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const cfg = json('tools/map/areas.json')[area], D = json(`data/${area}.json`), { ways } = readOsm(root, cfg.origin), [x0, y0, x1, y1] = cfg.view, r1 = (v) => Math.round(v * 10) / 10;
/** x на схід, z на південь, як у грі */
const flat = (pts) => pts.map(([x, y]) => [r1(x), r1(-y)]);
const out = {
  walks: [...ways.values()].filter((w) => w.tags.highway === 'pedestrian' && w.tags.area !== 'yes' && !w.closed && w.pts.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)).map((w) => ({ name: w.tags.name ?? null, pts: flat(w.pts) })),
  houses: D.buildings.filter((b) => b.base < 2.2 && b.landmark !== 'sadko').map((b) => flat(b.pts[0]).flat()),
  water: [...D.water.flatMap((w) => (w.rings.length ? [w.rings[0]] : [])), ...D.buildings.filter((b) => b.landmark === 'sadko').map((b) => b.pts[0])].map((r) => flat(r).flat()),
};
const text = JSON.stringify(out);
writeFileSync(new URL('build/city/minimap.json', root), text);
console.log('пішохідних', out.walks.length, 'будинків', out.houses.length, 'водойм', out.water.length, 'КБ', (text.length / 1024).toFixed(0));
