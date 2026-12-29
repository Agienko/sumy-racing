import RAPIER from '@dimforge/rapier3d-compat';
import { mixPose, rotate } from '../core/types.ts';
import type { Pose, Vec3 } from '../core/types.ts';
import { GROUP } from './PhysicsWorld.ts';
import type { PhysicsWorld } from './PhysicsWorld.ts';

/** Деталі, що відпали. Кожна = коробка з власною фізикою; початок координат тіла збігається з початком координат машини. */
export class Debris {
  private readonly items = new Map<number, { body: RAPIER.RigidBody; prev: Pose; next: Pose }>();
  private readonly physics: PhysicsWorld;
  constructor(physics: PhysicsWorld) { this.physics = physics; }

  /** center, half: коробка деталі відносно середини кузова; car: тіло машини; push: додаткова швидкість у координатах машини */
  drop(id: number, car: RAPIER.RigidBody, center: Vec3, half: Vec3, mass: number, push: Vec3): void {
    if (this.items.has(id)) return;
    const p = car.translation(), q = car.rotation(), c = rotate(q, center), v = car.velocityAtPoint({ x: p.x + c.x, y: p.y + c.y, z: p.z + c.z }), k = rotate(q, push);
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.15).setAngularDamping(0.6).setCcdEnabled(true));
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z).setMass(mass).setFriction(0.55).setRestitution(0.2).setCollisionGroups(GROUP.debris), body);
    // швидкість задаємо для центра мас, тому крутіння довкола нього не зсуває деталь
    body.setLinvel({ x: v.x + k.x, y: v.y + k.y, z: v.z + k.z }, true);
    body.setAngvel(rotate(q, { x: push.z * 0.9, y: push.x * 0.6, z: -push.x * 1.2 }), true);
    const pose = { p, q };
    this.items.set(id, { body, prev: pose, next: pose });
  }

  /** Після кроку світу */
  step(): void { for (const i of this.items.values()) { i.prev = i.next; i.next = { p: i.body.translation(), q: i.body.rotation() }; } }

  pose(id: number, t: number): Pose | null { const i = this.items.get(id); return i ? mixPose(i.prev, i.next, t) : null; }
}
