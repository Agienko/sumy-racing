import RAPIER from '@dimforge/rapier3d-compat';
import { Terrain } from '../core/terrain.ts';
import { axisAngle } from '../core/types.ts';
import type { Surface } from '../core/damage.ts';
import type { Level, Vec3 } from '../core/types.ts';

export const STEP = 1 / 60;
/** Хто з ким стикається: старші 16 біт = хто я, молодші = з ким. Керовані машини потоку не чіпають землі та одна одної. */
const kind = (me: number, hits: number): number => ((me << 16) | hits) >>> 0;
export const GROUP = { player: kind(1, 0xffff), driven: kind(2, 1 | 4 | 8), wreck: kind(4, 0xffff), debris: kind(8, 0xffff), fixed: kind(16, 0xffff) } as const;

/** Світ Rapier: земля, стіни будинків, стовпи. Рухомі тіла додають інші модулі. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly terrain: Terrain;
  private readonly play: Level['play']; private readonly high: number;
  private readonly walls = new Set<number>();
  private readonly surfaces = new Map<number, Surface>();

  static async create(level: Level): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(level);
  }

  private constructor(level: Level) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.play = level.play; this.high = level.high;
    const land = (this.terrain = new Terrain(level.terrain)), top = (x: number, z: number) => land.height(x, z) + level.high;
    const fixed = (d: RAPIER.ColliderDesc, x: number, y: number, z: number, friction = 0.4, surface: Surface = 'stone') => { const c = this.world.createCollider(d.setTranslation(x, y, z).setFriction(friction).setCollisionGroups(GROUP.fixed)); this.surfaces.set(c.handle, surface); return c; };
    const pole = (x: number, z: number, r: number, h: number, surface: Surface = 'metal') => fixed(RAPIER.ColliderDesc.cylinder(h / 2, r), x, top(x, z) + h / 2, z, 0.4, surface);
    const [x0, z0, x1, z1] = level.play;
    const ground = land.mesh([x0 - 12, z0 - 12, x1 + 12, z1 + 12]);
    fixed(RAPIER.ColliderDesc.trimesh(ground.v, ground.i, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES), 0, 0, 0, 1, 'ground');
    if (level.land.i.length) fixed(RAPIER.ColliderDesc.trimesh(new Float32Array(level.land.v), new Uint32Array(level.land.i), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES), 0, 0, 0, 1, 'ground');
    for (const [ax, az, bx, bz, lo, hi] of level.walls) {
      const l = Math.hypot(bx - ax, bz - az), h = (hi - lo) / 2;
      const c = fixed(RAPIER.ColliderDesc.cuboid(l / 2, h, 0.15).setRotation(axisAngle(0, 1, 0, -Math.atan2(bz - az, bx - ax))), (ax + bx) / 2, lo + h, (az + bz) / 2, 0.3);
      this.walls.add(c.handle);
    }
    for (const [x, z, s] of level.trees) if (x > x0 && x < x1 && z > z0 && z < z1) pole(x, z, 0.24 * s, 3, 'wood');
    for (const [x, z, , kind] of level.lamps) pole(x, z, 0.13, kind ? 3.6 : 8);
    for (const [x, z] of level.signals) pole(x, z, 0.1, 3.5);
    for (const [x, z] of level.signs ?? []) pole(x, z, 0.06, 2.75);
    for (const [x, z] of level.bollards) pole(x, z, 0.13, 0.86);
    for (const [x, z, a] of level.benches) fixed(RAPIER.ColliderDesc.cuboid(0.28, 0.42, 0.9).setRotation(axisAngle(0, 1, 0, a)), x, top(x, z) + 0.42, z, 0.4, 'wood');
    // Альтанка: восьмикутний цоколь і сходи як пандус
    const [ax, az, step, base] = level.altanka;
    fixed(RAPIER.ColliderDesc.cylinder(3, 3.85), ax, 3 + land.height(ax, az), az);
    fixed(RAPIER.ColliderDesc.cuboid(1.1, 0.4, 1.7).setRotation(axisAngle(0, 1, 0, step)), ax + Math.cos(step) * (base + 0.9), 0.4 + land.height(ax, az), az - Math.sin(step) * (base + 0.9));
    // межі етапу
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    for (const s of [-1, 1]) { fixed(RAPIER.ColliderDesc.cuboid(0.5, 30, hz), cx + s * (hx + 0.7), 0, cz, 0.1); fixed(RAPIER.ColliderDesc.cuboid(hx, 30, 0.5), cx, 0, cz + s * (hz + 0.7), 0.1); }
  }

  step(): void { this.world.step(); }

  /** З чого зроблено нерухомий предмет; рухоме = уламки */
  surface(collider: number): Surface { return this.surfaces.get(collider) ?? 'debris'; }

  name(collider: number, surface: Surface | null): void { if (surface) this.surfaces.set(collider, surface); else this.surfaces.delete(collider); }

  /** Висота землі, тротуару чи сходинки в точці. Поза межами їзди тіл немає, там вважаємо все тротуаром */
  floor(x: number, z: number): number {
    const y = this.terrain.height(x, z), [x0, z0, x1, z1] = this.play;
    if (x < x0 - 10 || x > x1 + 10 || z < z0 - 10 || z > z1 + 10) return y + this.high;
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

  /** Чи бачить точка сонце повз будинки */
  seesSun(p: Vec3, toSun: readonly [number, number, number]): boolean {
    return this.clearTo(p, { x: p.x + toSun[0] * 260, y: p.y + toSun[1] * 260, z: p.z + toSun[2] * 260 }) === 1;
  }
}
