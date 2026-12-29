import { fetchPacked } from './core/packed.ts';
import type { Level, MiniMapData, TileData } from './core/types.ts';
import { Game, START } from './game/Game.ts';
import { Tiles } from './game/Tiles.ts';
import { PhysicsWorld } from './physics/PhysicsWorld.ts';
import type { PeopleData } from './people/Paths.ts';
import type { TrafficData } from './traffic/Network.ts';
import { PixiRenderer } from './render/pixi/PixiRenderer.ts';

/** Без await на верхньому рівні: через нього зібрана версія @pixi/3d зависає (pixijs/3d#26) */
async function start(): Promise<void> {
  const backend = new URLSearchParams(location.search).get('renderer');
  const json = async (name: string): Promise<unknown> => (await fetchPacked(`${import.meta.env.BASE_URL}city/${name}.json`)).json();
  const [level, traffic, people, map] = (await Promise.all([json('level'), json('traffic'), json('people'), json('minimap')])) as [Level, TrafficData, PeopleData, MiniMapData];
  const tile = (key: string) => json(`t${key}`) as Promise<TileData>;
  Object.assign(level, { signals: traffic.heads, signs: traffic.signs, barriers: traffic.barriers });
  const [physics, renderer] = await Promise.all([PhysicsWorld.create(level), PixiRenderer.create(backend === 'webgl' || backend === 'webgpu' ? backend : null)]);
  await renderer.load(level, map);
  const tiles = new Tiles(level, physics, renderer, tile);
  await tiles.start(START.x, START.z);
  const game = new Game(level, map, traffic, people, physics, renderer, tiles);
  Object.assign(window, { __game: game, __renderer: renderer });
  game.warm();
  document.getElementById('status')!.textContent = '';
  let last = performance.now();
  const loop = (now: number) => {
    const ms = now - last;
    last = now;
    try { game.tick(ms); } catch (e) { fail(e); return; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function fail(e: unknown): void {
  console.error(e);
  document.getElementById('status')!.textContent = `Не вдалося запустити гру: ${e instanceof Error ? e.message : String(e)}`;
}

start().catch(fail);
