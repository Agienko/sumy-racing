/** Місто для перевірок без браузера: фізика блоків з public/city */
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Level, TileData, Wall } from '../src/core/types.ts';
import type { PhysicsWorld } from '../src/physics/PhysicsWorld.ts';

export const json = (f: string): unknown => JSON.parse(gunzipSync(readFileSync(new URL(`../public/city/${f}.z`, import.meta.url))).toString());
/** Рівень з усіма блоками, для яких є фізика */
export const city = (): Level => ({ ...(json('level.json') as Level), tiles: readdirSync(new URL('../public/city/', import.meta.url)).flatMap((f) => { const m = /^t(\d+)_(\d+)\.json\.z$/.exec(f); return m ? [[Number(m[1]), Number(m[2])] as [number, number]] : []; }) });
const cache = new Map<string, TileData>();
export const tileData = (key: string): TileData => { let t = cache.get(key); if (!t) cache.set(key, (t = json(`t${key}.json`) as TileData)); return t; };

/** Блоки, що ближче за r до точки */
export const keysAround = (l: Level, x: number, z: number, r: number): string[] => l.tiles.filter(([i, j]) => { const x0 = l.view[0] + i * l.tile, z1 = l.view[3] - j * l.tile; return Math.hypot(Math.max(x0 - x, 0, x - x0 - l.tile), Math.max(z1 - l.tile - z, 0, z - z1)) < r; }).map((t) => t.join('_'));
export function build(ph: PhysicsWorld, key: string, change: (t: TileData) => TileData = (t) => t): void { for (const _ of ph.addTile(key, change(tileData(key)))); }

/** Рівний майданчик 800 на 800 м без міста, за бажання зі стінами */
export const pad = (sumy: Level, o: Partial<Level> = {}): Level => ({
  ...sumy, play: [-400, -400, 400, 400], view: [-480, -480, 480, 480], tile: 960, tiles: [[0, 0]], special: [], water: [],
  terrain: { x0: -600, z0: -600, step: 600, w: 3, h: 3, y: Array(9).fill(0) }, trees: [], lamps: [], benches: [], signals: [], signs: [], bollards: [], barriers: [], altanka: [300, 300, 0, 3.7], ...o,
});
export const padTile = (walls: Wall[] = []): TileData => ({ x: -480, z: 480, walls, rails: [], land: { v: [], i: [] }, kerbs: [], solid: { v: [], i: [] } });
