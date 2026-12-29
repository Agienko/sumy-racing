/** Читає input/map.osm. Координати: метри від origin, x на схід, y на північ. */
import { readFileSync } from 'node:fs';

export function readOsm(root, origin) {
  const xml = readFileSync(new URL('input/map.osm', root), 'utf8');
  const kx = 111320 * Math.cos((origin.lat * Math.PI) / 180), ky = 111270.6;
  const attr = (s, k) => s.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1];
  const nodes = new Map(), ways = new Map(), rels = [];
  for (const m of xml.matchAll(/<(node|way|relation)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g)) {
    const [, kind, head, , body = ''] = m, id = attr(head, 'id'), tags = {};
    for (const t of body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)) tags[t[1]] = t[2];
    if (kind === 'node') nodes.set(id, { id, tags, p: [(attr(head, 'lon') - origin.lon) * kx, (attr(head, 'lat') - origin.lat) * ky] });
    else if (kind === 'way') ways.set(id, { id, tags, refs: [...body.matchAll(/<nd ref="(\d+)"/g)].map((r) => r[1]) });
    else rels.push({ id, tags, members: [...body.matchAll(/<member type="way" ref="(\d+)" role="([^"]*)"/g)].map((r) => ({ ref: r[1], role: r[2] })), via: body.match(/<member type="node" ref="(\d+)" role="via"/)?.[1] });
  }
  for (const w of ways.values()) { w.pts = w.refs.filter((r) => nodes.has(r)).map((r) => nodes.get(r).p); w.closed = w.refs.length > 3 && w.refs[0] === w.refs.at(-1) && w.pts.length === w.refs.length; }
  const b = xml.match(/<bounds minlat="([^"]+)" minlon="([^"]+)" maxlat="([^"]+)" maxlon="([^"]+)"/).slice(1).map(Number);
  return { nodes, ways, rels, kx, ky, bounds: [(b[1] - origin.lon) * kx, (b[0] - origin.lat) * ky, (b[3] - origin.lon) * kx, (b[2] - origin.lat) * ky] };
}
