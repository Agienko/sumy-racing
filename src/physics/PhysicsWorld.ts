import { onStage } from '../band/Band.ts';
import { GEAR } from '../config/band.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import { Terrain } from '../core/terrain.ts';
import { axisAngle } from '../core/types.ts';
import { TROLLEY } from '../config/trolley.ts';
import type { Surface } from '../core/damage.ts';
import type { Level, TileData, Vec3, Wall } from '../core/types.ts';

export const STEP = 1 / 60;
/** Хто з ким стикається: старші 16 біт = хто я, молодші = з ким. Керовані машини потоку не чіпають землі та одна одної. */
const kind = (me: number, hits: number): number => ((me << 16) | hits) >>> 0;
export const GROUP = { player: kind(1, 0xffff), driven: kind(2, 1 | 4 | 8), wreck: kind(4, 0xffff), debris: kind(8, 0xffff), fixed: kind(16, 0xffff) } as const;

/** На скільки дно водойм нижче за рельєф, м */
const BED = 1.5;

/** Світ Rapier: земля, стіни будинків, стовпи. Нерухоме з'являється блоками довкола гравця, рухомі тіла додають інші модулі. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly terrain: Terrain;
  private readonly level: Level; private readonly play: Level['play']; private readonly high: number; private readonly special: ReadonlySet<number>; private readonly pits: ReadonlySet<number>;
  private readonly tiles = new Map<string, { own: RAPIER.Collider[]; done: boolean }>();
  /** Дрібні предмети блоків: дерева, ліхтарі, лави */
  private readonly props = new Map<string, (() => RAPIER.Collider)[]>();
  private readonly walls = new Set<number>();
  private readonly surfaces = new Map<number, Surface>();

  static async create(level: Level): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(level);
  }

  private constructor(level: Level) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.level = level; this.play = level.play; this.high = level.high;
    this.terrain = new Terrain(level.terrain); this.special = new Set(level.special); this.pits = new Set(level.pits);
    const [x0, z0, x1, z1] = level.play, top = (x: number, z: number) => this.terrain.height(x, z) + level.high;
    const pole = (x: number, z: number, r: number, h: number, surface: Surface = 'metal') => this.later(x, z, () => this.fixed(RAPIER.ColliderDesc.cylinder(h / 2, r), x, top(x, z) + h / 2, z, 0.4, surface));
    for (const [x, z, s] of level.trees) if (x > x0 && x < x1 && z > z0 && z < z1) pole(x, z, 0.24 * s, 3, 'wood');
    for (const [x, z, , kind] of level.lamps) pole(x, z, kind === 2 ? 0.3 : 0.13, kind ? 3.6 : 8);
    for (const [x, z] of level.poles ?? []) pole(x, z, TROLLEY.pole.radius * 1.3, TROLLEY.pole.height);
    for (const [x, z] of level.signals) pole(x, z, 0.1, 3.5);
    for (const [x, z] of level.signs ?? []) pole(x, z, 0.06, 2.75);
    for (const [x, z] of level.bollards) pole(x, z, 0.13, 0.86);
    for (const [x, z, a] of level.benches) this.later(x, z, () => this.fixed(RAPIER.ColliderDesc.cuboid(0.28, 0.42, 0.9).setRotation(axisAngle(0, 1, 0, a)), x, top(x, z) + 0.42, z, 0.4, 'wood'));
    if (level.band) for (const [x, z, turn, w, h, d] of GEAR) { const p = onStage(level.band, x, z); this.later(p.x, p.z, () => this.fixed(RAPIER.ColliderDesc.cuboid(w, h / 2, d).setRotation(axisAngle(0, 1, 0, level.band!.yaw + turn)), p.x, top(p.x, p.z) + h / 2, p.z, 0.4, 'metal')); }
    // Альтанка: восьмикутний цоколь і сходи як пандус
    const [ax, az, step, base] = level.altanka, y = this.terrain.height(ax, az);
    this.later(ax, az, () => this.fixed(RAPIER.ColliderDesc.cylinder(3, 3.85), ax, 3 + y, az));
    this.later(ax, az, () => this.fixed(RAPIER.ColliderDesc.cuboid(1.1, 0.4, 1.7).setRotation(axisAngle(0, 1, 0, step)), ax + Math.cos(step) * (base + 0.9), 0.4 + y, az - Math.sin(step) * (base + 0.9)));
    // межі їзди
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    for (const s of [-1, 1]) { this.fixed(RAPIER.ColliderDesc.cuboid(0.5, 60, hz), cx + s * (hx + 0.7), 0, cz, 0.1); this.fixed(RAPIER.ColliderDesc.cuboid(hx, 60, 0.5), cx, 0, cz + s * (hz + 0.7), 0.1); }
  }

  private fixed(d: RAPIER.ColliderDesc, x: number, y: number, z: number, friction = 0.4, surface: Surface = 'stone'): RAPIER.Collider {
    const c = this.world.createCollider(d.setTranslation(x, y, z).setFriction(friction).setCollisionGroups(GROUP.fixed));
    this.surfaces.set(c.handle, surface);
    return c;
  }

  /** Номер блоку для точки */
  tileAt(x: number, z: number): string { const { view, tile } = this.level; return `${Math.floor((x - view[0]) / tile)}_${Math.floor((view[3] - z) / tile)}`; }

  private later(x: number, z: number, make: () => RAPIER.Collider): void { const k = this.tileAt(x, z), l = this.props.get(k); if (l) l.push(make); else this.props.set(k, [make]); }

  /** Чи є під точкою справжня земля */
  ready(x: number, z: number): boolean { return this.tiles.get(this.tileAt(x, z))?.done ?? false; }

  /** Будує фізику блоку частинами: між yield можна малювати кадри */
  *addTile(key: string, t: TileData): Generator<void> {
    const own: RAPIER.Collider[] = [], tile = { own, done: false }, land = this.terrain, size = this.level.tile;
    this.tiles.set(key, tile);
    const mesh = (v: Float32Array, i: Uint32Array) => { if (i.length) own.push(this.fixed(RAPIER.ColliderDesc.trimesh(v, i, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES), 0, 0, 0, 1, 'ground')); };
    const box = ([ax, az, bx, bz, lo, hi]: Wall, thick: number, friction: number) => { const l = Math.hypot(bx - ax, bz - az), h = (hi - lo) / 2, c = this.fixed(RAPIER.ColliderDesc.cuboid(l / 2, h, thick).setRotation(axisAngle(0, 1, 0, -Math.atan2(bz - az, bx - ax))), (ax + bx) / 2, lo + h, (az + bz) / 2, friction); own.push(c); return c; };
    const area = [t.x + 0.1, t.z - size + 0.1, t.x + size - 0.1, t.z - 0.1] as const, g = land.mesh(area, (c) => !this.special.has(c)); mesh(g.v, g.i);
    const deep = (c: number) => this.special.has(c) && !this.pits.has(c), bed = land.mesh(area, deep); for (let k = 1; k < bed.v.length; k += 3) bed.v[k] -= BED; mesh(bed.v, bed.i); const edge = land.skirt(area, deep, BED); mesh(edge.v, edge.i); yield;   // дно річки: щоб машина не падала в порожнечу
    mesh(new Float32Array(t.solid.v), new Uint32Array(t.solid.i)); yield;
    const n = t.land.v.length / 2, v = new Float32Array((n + t.kerbs.length * 4) * 3), idx = new Uint32Array(t.land.i.length + t.kerbs.length * 6);
    for (let k = 0; k < n; k++) { const x = t.x + t.land.v[k * 2] / 100, z = t.z - t.land.v[k * 2 + 1] / 100; v[k * 3] = x; v[k * 3 + 1] = land.ground(x, z) + this.high; v[k * 3 + 2] = z; }
    idx.set(t.land.i);
    t.kerbs.forEach(([ax, az, bx, bz, ha, hb], k) => { const p = n + k * 4; v.set([bx, hb, bz, ax, ha, az, ax, ha + this.high, az, bx, hb + this.high, bz], p * 3); idx.set([p, p + 1, p + 2, p, p + 2, p + 3], t.land.i.length + k * 6); });
    yield; mesh(v, idx); yield;
    let k = 0;
    for (const w of t.walls) { this.walls.add(box(w, 0.15, 0.3).handle); if (++k % 150 === 0) yield; }
    for (const w of t.rails) box(w, 0.08, 0.3);
    for (const make of this.props.get(key) ?? []) { own.push(make()); if (++k % 150 === 0) yield; }
    tile.done = true;
  }

  dropTile(key: string): void {
    for (const c of this.tiles.get(key)?.own ?? []) { this.walls.delete(c.handle); this.surfaces.delete(c.handle); this.world.removeCollider(c, false); }
    this.tiles.delete(key);
  }

  step(): void { this.world.step(); }

  /** З чого зроблено нерухомий предмет; рухоме = уламки */
  surface(collider: number): Surface { return this.surfaces.get(collider) ?? 'debris'; }

  name(collider: number, surface: Surface | null): void { if (surface) this.surfaces.set(collider, surface); else this.surfaces.delete(collider); }

  /** Висота землі, тротуару чи сходинки в точці. Поза межами їзди тіл немає, там вважаємо все тротуаром */
  floor(x: number, z: number): number {
    const y = this.terrain.height(x, z), [x0, z0, x1, z1] = this.play;
    if (x < x0 - 10 || x > x1 + 10 || z < z0 - 10 || z > z1 + 10 || !this.ready(x, z)) return y + this.high;
    const hit = this.world.castRay(new RAPIER.Ray({ x, y: y + 0.7, z }, { x: 0, y: -1, z: 0 }), 1.2, true, undefined, undefined, undefined, undefined, (c) => this.surfaces.get(c.handle) === 'ground');
    return hit ? y + 0.7 - hit.timeOfImpact : y;
  }

  /** Яку частку шляху видно до першої стіни будинку, 0..1. Щоб камера не ховалася за будинок. */
  clearTo(from: Vec3, to: Vec3): number {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return this.world.castRay(new RAPIER.Ray(from, d), 1, true, undefined, undefined, undefined, undefined, (c) => this.walls.has(c.handle))?.timeOfImpact ?? 1;
  }

  /** Чи вільний шлях від усього твердого, крім землі: стіни, дерева, лави, Альтанка, машини потоку */
  open(from: Vec3, to: Vec3): boolean {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return !this.world.castRay(new RAPIER.Ray(from, d), 1, true, undefined, undefined, undefined, undefined, (c) => (this.surfaces.get(c.handle) ?? 'ground') !== 'ground');
  }

}
