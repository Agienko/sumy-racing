import './game/touch.css';
import { BAND } from './config/band.ts';
import { fetchPacked } from './core/packed.ts';
import { progress } from './core/progress.ts';
import type { Level, MiniMapData, ReachData, TileData } from './core/types.ts';
import { Game, START } from './game/Game.ts';
import { Tiles } from './game/Tiles.ts';
import { PhysicsWorld } from './physics/PhysicsWorld.ts';
import type { PeopleData } from './people/Paths.ts';
import type { ParkedData } from './traffic/Parked.ts';
import type { TrafficData } from './traffic/Network.ts';
import { PixiRenderer } from './render/pixi/PixiRenderer.ts';

const status = document.getElementById('status')!, bar = document.getElementById('bar')!, percent = document.getElementById('percent')!, stage = document.getElementById('stage')!;

function show(share: number): void {
  const n = Math.round(share * 100);
  bar.style.setProperty('--share', String(share));
  bar.setAttribute('aria-valuenow', String(n));
  percent.textContent = `${n}%`;
}

/** Дати браузеру намалювати сторінку. Таймер на випадок фонової вкладки: там кадрів немає */
const painted = () => new Promise<void>((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 100); });

/** Без await на верхньому рівні: через нього зібрана версія @pixi/3d зависає (pixijs/3d#26) */
async function start(): Promise<void> {
  progress.start(show);
  const backend = new URLSearchParams(location.search).get('renderer');
  const json = async (name: string): Promise<unknown> => (await fetchPacked(`${import.meta.env.BASE_URL}city/${name}.json`)).json();
  const [level, traffic, parked, people, map, reach] = (await Promise.all([json('level'), json('traffic'), json('parked'), json('people'), json('minimap'), json('reach')])) as [Level, TrafficData, ParkedData, PeopleData, MiniMapData, ReachData];
  map.reach = reach;
  const tile = (key: string) => json(`t${key}`) as Promise<TileData>;
  Object.assign(level, { signals: traffic.heads, signs: traffic.signs, barriers: traffic.barriers, wires: traffic.wires, poles: traffic.wires.poles, band: BAND.at, lanes: traffic.paths });
  const [physics, renderer] = await Promise.all([PhysicsWorld.create(level), PixiRenderer.create(backend === 'webgl' || backend === 'webgpu' ? backend : null)]);
  const tiles = new Tiles(level, physics, renderer, tile);
  progress.expectTiles(tiles.first(START.x, START.z));
  await renderer.load(level, map);
  await tiles.start(START.x, START.z);
  progress.stop();
  stage.textContent = 'Готуємо місто до поїздки…';
  show(0.97);
  await painted();
  const game = new Game(level, map, traffic, parked, people, physics, renderer, tiles);
  Object.assign(window, { __game: game, __renderer: renderer });
  game.warm();
  status.textContent = '';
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
  status.textContent = `Не вдалося запустити гру: ${e instanceof Error ? e.message : String(e)}`;
}

start().catch(fail);
