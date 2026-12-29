import RAPIER from '@dimforge/rapier3d-compat';
import type { Level, Pose, Vec3 } from '../core/types.ts';

export const STEP = 1 / 60;

/** Світ Rapier: статичні будинки й бордюри, рухомі ящики, промені до сонця */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly crates: RAPIER.RigidBody[] = [];
  private readonly events = new RAPIER.EventQueue(true);
  /** Найбільша сила удару за останній крок, Н. Знадобиться для пошкоджень (етап 2). */
  impact = 0;

  static async create(level: Level): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(level);
  }

  private constructor(level: Level) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    const fixed = (d: RAPIER.ColliderDesc, x: number, y: number, z: number, friction = 1) => this.world.createCollider(d.setTranslation(x, y, z).setFriction(friction));
    fixed(RAPIER.ColliderDesc.cuboid(300, 1, 400), 0, -1, 0);
    for (const b of level.boxes) fixed(RAPIER.ColliderDesc.cuboid(...b.h), ...b.c, b.k === 'building' ? 0.3 : 1);
    for (const [x, y, z] of level.lamps) fixed(RAPIER.ColliderDesc.cylinder(2.4, 0.12), x, y + 2.4, z, 0.4);
    for (const [x, y, z] of level.trees) fixed(RAPIER.ColliderDesc.cylinder(1.5, 0.17), x, y + 1.5, z, 0.4);
    // стіни по краях полігону
    for (const s of [-1, 1]) { fixed(RAPIER.ColliderDesc.cuboid(1, 5, 300), s * 68, 5, 0); fixed(RAPIER.ColliderDesc.cuboid(100, 5, 1), 0, 5, s < 0 ? -188 : 218); }
    for (let i = 0; i < 10; i++) {
      const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3, first = [0, 4, 7, 9][row], n = 4 - row;
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(12 + (i - first - (n - 1) / 2) * 0.84, 0.41 + row * 0.81, 158));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4).setMass(18).setFriction(0.6), body);
      this.crates.push(body);
    }
  }

  step(): void {
    this.world.step(this.events);
    this.impact = 0;
    this.events.drainContactForceEvents((e) => { this.impact = Math.max(this.impact, e.maxForceMagnitude()); });
  }

  /** Чи бачить точка сонце. Динамічні тіла не враховуємо: їхні тіні малює рендер. */
  seesSun(p: Vec3, toSun: readonly [number, number, number]): boolean {
    const ray = new RAPIER.Ray(p, { x: toSun[0], y: toSun[1], z: toSun[2] });
    return this.world.castRay(ray, 250, true, RAPIER.QueryFilterFlags.ONLY_FIXED) === null;
  }

  cratePoses(out: Pose[]): void {
    this.crates.forEach((b, i) => { out[i] = { p: b.translation(), q: b.rotation() }; });
  }
}
