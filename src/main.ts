import type { Level } from './core/types.ts';
import { Game, PED_COUNT } from './game/Game.ts';
import { PhysicsWorld } from './physics/PhysicsWorld.ts';
import { PixiRenderer } from './render/pixi/PixiRenderer.ts';

/** Без await на верхньому рівні: через нього зібрана версія @pixi/3d зависає (pixijs/3d#26) */
async function start(): Promise<void> {
  const backend = new URLSearchParams(location.search).get('renderer');
  const level = (await (await fetch(`${import.meta.env.BASE_URL}stage0/level.json`)).json()) as Level;
  const [physics, renderer] = await Promise.all([PhysicsWorld.create(level), PixiRenderer.create(backend === 'webgl' || backend === 'webgpu' ? backend : null)]);
  await renderer.load(level, PED_COUNT, physics.crates.length);
  const game = new Game(level, physics, renderer);
  Object.assign(window, { __game: game, __renderer: renderer });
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
