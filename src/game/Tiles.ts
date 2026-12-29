import { STREAM } from '../config/stream.ts';
import type { Level, TileData } from '../core/types.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import type { GameRenderer } from '../render/api.ts';

/** Довантажує блоки міста довкола гравця й прибирає далекі. За кадр робить лише невеликий шматок роботи. */
export class Tiles {
  private readonly level: Level; private readonly physics: PhysicsWorld; private readonly renderer: GameRenderer;
  private readonly fetchTile: (key: string) => Promise<TileData>;
  private readonly loaded = new Set<string>();
  private readonly building: Generator<void>[] = [];
  private busy = 0;
  private error: unknown = null;

  constructor(level: Level, physics: PhysicsWorld, renderer: GameRenderer, fetchTile: (key: string) => Promise<TileData>) { this.level = level; this.physics = physics; this.renderer = renderer; this.fetchTile = fetchTile; }

  get count(): number { return this.loaded.size; }

  /** Відстань від точки до блоку, м */
  private distance([i, j]: readonly [number, number], x: number, z: number): number {
    const { view, tile } = this.level, x0 = view[0] + i * tile, z1 = view[3] - j * tile;
    return Math.hypot(Math.max(x0 - x, 0, x - x0 - tile), Math.max(z1 - tile - z, 0, z - z1));
  }

  private wanted(x: number, z: number, r: number): string[] {
    return this.level.tiles.map((t) => ({ k: `${t[0]}_${t[1]}`, d: this.distance(t, x, z) })).filter((t) => t.d < r && !this.loaded.has(t.k)).sort((a, b) => a.d - b.d).map((t) => t.k);
  }

  private async load(key: string): Promise<void> {
    this.loaded.add(key); this.busy++;
    try {
      const [data] = await Promise.all([this.fetchTile(key), this.renderer.loadTile(key)]);
      if (this.loaded.has(key)) this.building.push(this.physics.addTile(key, data));
    } finally { this.busy--; }
  }

  /** Блоки, потрібні на старті */
  first(x: number, z: number): string[] { return this.wanted(x, z, STREAM.load); }

  /** Перше завантаження: чекаємо все довкола старту */
  async start(x: number, z: number): Promise<void> {
    await Promise.all(this.first(x, z).map((k) => this.load(k)));
    this.finish();
  }

  /** Добудувати фізику блоків, що вже завантажені, без пауз */
  finish(): void { for (const g of this.building.splice(0)) while (!g.next().done); }

  update(x: number, z: number): void {
    if (this.error) throw this.error;
    const g = this.building[0];
    if (g?.next().done) this.building.shift();
    if (this.busy || g) return;
    for (const t of this.level.tiles) {
      const k = `${t[0]}_${t[1]}`;
      if (this.loaded.has(k) && this.distance(t, x, z) > STREAM.drop) { this.loaded.delete(k); this.physics.dropTile(k); this.renderer.dropTile(k); return; }
    }
    const next = this.wanted(x, z, STREAM.load)[0];
    if (next) this.load(next).catch((e: unknown) => { this.error = e; });
  }
}
