import RAPIER from '@dimforge/rapier3d-compat';
import { VEHICLE as V } from '../config/vehicle.ts';
import { approach, axisAngle, mul, rotate } from '../core/types.ts';
import type { Contact } from '../core/damage.ts';
import type { Pose, Quat, Vec3 } from '../core/types.ts';
import { STEP } from './PhysicsWorld.ts';
import type { PhysicsWorld } from './PhysicsWorld.ts';

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

const DOWN = { x: 0, y: -1, z: 0 }, AXLE = { x: -1, y: 0, z: 0 };

/** Машина гравця на DynamicRayCastVehicleController. Ніс дивиться вздовж локальної +Z. */
export class Vehicle {
  readonly body: RAPIER.RigidBody;
  private readonly ctrl: RAPIER.DynamicRayCastVehicleController;
  private readonly physics: PhysicsWorld;
  /** Кут передніх коліс, рад; додатний = ліворуч */
  steer = 0;
  /** м/с, додатна вперед */
  speed = 0;

  constructor(physics: PhysicsWorld, spawn: Pose) {
    this.physics = physics;
    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spawn.p.x, spawn.p.y, spawn.p.z).setRotation(spawn.q).setCanSleep(false).setCcdEnabled(true)
      .setAngularDamping(0.35).setAdditionalMassProperties(V.mass, V.centerOfMass, V.inertia, { x: 0, y: 0, z: 0, w: 1 }));
    const add = (h: Vec3, o: Vec3) => w.createCollider(RAPIER.ColliderDesc.roundCuboid(h.x - 0.08, h.y - 0.08, h.z - 0.08, 0.08).setTranslation(o.x, o.y, o.z).setDensity(0).setFriction(0.25).setRestitution(0.12), this.body);
    add(V.bodyHalf, V.bodyOffset);
    add(V.cabinHalf, V.cabinOffset);

    const c = (this.ctrl = w.createVehicleController(this.body));
    c.indexUpAxis = 1;
    c.setIndexForwardAxis = 2;
    const s = V.suspension;
    for (let i = 0; i < 4; i++) {
      c.addWheel({ x: (i % 2 ? -1 : 1) * V.wheels.halfTrack, y: V.wheels.mountY, z: i < 2 ? V.wheels.frontZ : V.wheels.rearZ }, DOWN, AXLE, s.restLength, V.wheels.radius);
      c.setWheelSuspensionStiffness(i, s.stiffness);
      c.setWheelSuspensionCompression(i, s.compression);
      c.setWheelSuspensionRelaxation(i, s.relaxation);
      c.setWheelMaxSuspensionTravel(i, s.travel);
      c.setWheelMaxSuspensionForce(i, s.maxForce);
    }
  }

  /** Швидкості перед кроком: за ними рахуємо силу удару */
  private lin: Vec3 = { x: 0, y: 0, z: 0 };
  private ang: Vec3 = { x: 0, y: 0, z: 0 };

  /** Викликати перед кроком світу */
  update(input: DriveInput): void {
    this.drive(input);
    this.lin = this.body.linvel();
    this.ang = this.body.angvel();
  }

  private drive(input: DriveInput): void {
    const c = this.ctrl, q = this.body.rotation(), v = this.body.linvel(), f = rotate(q, { x: 0, y: 0, z: 1 });
    this.speed = v.x * f.x + v.y * f.y + v.z * f.z;
    const abs = Math.abs(this.speed), forward = this.speed > -0.5;

    const st = V.steering, max = Math.max(st.minAngle, st.maxAngle / (1 + abs / st.halfAngleSpeed));
    this.steer = approach(this.steer, input.steer * max, (input.steer === 0 ? st.returnRate : st.rate) * STEP);

    let engine = 0, brake = 0;
    if (input.throttle > 0) {
      if (this.speed < -0.5) brake = 1;
      else if (this.speed < V.engine.maxSpeed) engine = Math.min(V.engine.maxForce, V.engine.power / Math.max(1, abs)) * input.throttle;
    } else if (input.throttle < 0) {
      if (forward && this.speed > 0.5) brake = -input.throttle;
      else if (abs < V.engine.maxReverse) engine = V.engine.reverseForce * input.throttle;
    }
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      if (front) c.setWheelSteering(i, this.steer);
      else c.setWheelEngineForce(i, input.handbrake ? 0 : engine / 2);
      const coast = input.throttle === 0 ? V.brakes.coast : 0;
      c.setWheelBrake(i, Math.max(coast, brake * (front ? V.brakes.front : V.brakes.rear), !front && input.handbrake ? V.brakes.hand : 0));
      c.setWheelFrictionSlip(i, front ? V.grip.front : input.handbrake ? V.grip.rearHandbrake : V.grip.rear);
      c.setWheelSideFrictionStiffness(i, !front && input.handbrake ? V.grip.sideHandbrake : V.grip.side);
    }
    const drag = -V.drag * Math.hypot(v.x, v.y, v.z) * STEP;
    this.body.applyImpulse({ x: v.x * drag, y: 0, z: v.z * drag }, true);
    c.updateVehicle(STEP, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);
  }

  pose(): Pose { return { p: this.body.translation(), q: this.body.rotation() }; }

  /** Колесо в координатах кузова: висота осі, поворот керма, кут обертання */
  wheel(i: number): Pose {
    const c = this.ctrl, len = c.wheelSuspensionLength(i) ?? V.suspension.restLength;
    const q: Quat = mul(axisAngle(0, 1, 0, c.wheelSteering(i) ?? 0), axisAngle(1, 0, 0, c.wheelRotation(i) ?? 0));
    return { p: { x: (i % 2 ? -1 : 1) * V.wheels.halfTrack, y: V.wheels.mountY - len, z: i < 2 ? V.wheels.frontZ : V.wheels.rearZ }, q };
  }

  /** Дотики кузова (не коліс) за останній крок. Викликати одразу після кроку світу. */
  touches(): Contact[] {
    const out: Contact[] = [], w = this.physics.world, com = this.body.worldCom(), lin = this.body.linvel(), ang = this.body.angvel();
    const at = (v: Vec3, a: Vec3, p: Vec3): Vec3 => { const x = p.x - com.x, y = p.y - com.y, z = p.z - com.z; return { x: v.x + a.y * z - a.z * y, y: v.y + a.z * x - a.x * z, z: v.z + a.x * y - a.y * x }; };
    for (let i = 0; i < this.body.numColliders(); i++) {
      const own = this.body.collider(i);
      w.contactPairsWith(own, (other) => w.contactPair(own, other, (m) => {
        const count = m.numSolverContacts();
        if (!count) return;
        let impulse = 0;
        for (let k = 0; k < m.numContacts(); k++) impulse += m.contactImpulse(k);
        if (impulse <= 0) return;
        const pts: Vec3[] = [], p = { x: 0, y: 0, z: 0 };
        for (let k = 0; k < count; k++) { const q = m.solverContactPoint(k)!; pts.push({ x: q.x, y: q.y, z: q.z }); p.x += q.x / count; p.y += q.y / count; p.z += q.z / count; }
        const r = m.normal(), side = r.x * (com.x - p.x) + r.y * (com.y - p.y) + r.z * (com.z - p.z) < 0 ? -1 : 1, n = { x: r.x * side, y: r.y * side, z: r.z * side };
        const a = at(this.lin, this.ang, p), b = at(lin, ang, p), dot = (b.x - a.x) * n.x + (b.y - a.y) * n.y + (b.z - a.z) * n.z, along = a.x * n.x + a.y * n.y + a.z * n.z;
        // імпульс може лишитися з минулого кроку, тому беремо менше з двох: імпульс і справжню зміну швидкості
        const dv = Math.max(0, Math.min(impulse / V.mass * 1.6, dot));
        const h = Math.hypot(n.x, n.z) || 1, tx = -n.z / h, tz = n.x / h; let lo = 0, hi = 0, dn = 0, up = 0;
        for (const q of pts) { const u = (q.x - p.x) * tx + (q.z - p.z) * tz, v = q.y - p.y; lo = Math.min(lo, u); hi = Math.max(hi, u); dn = Math.min(dn, v); up = Math.max(up, v); }
        out.push({ surface: this.physics.surface(other.handle), p, n, dv, halfW: (hi - lo) / 2, halfH: (up - dn) / 2, slide: { x: a.x - n.x * along, y: a.y - n.y * along, z: a.z - n.z * along } });
      }));
    }
    return out;
  }

  contacts(): number { let n = 0; for (let i = 0; i < 4; i++) if (this.ctrl.wheelIsInContact(i)) n++; return n; }

  /** Поставити машину рівно на дорогу в точці, з поворотом yaw */
  reset(x: number, z: number, yaw: number): void {
    this.body.setTranslation({ x, y: V.rideHeight + 0.15, z }, true);
    this.body.setRotation(axisAngle(0, 1, 0, yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
  }

  dispose(): void { this.physics.world.removeVehicleController(this.ctrl); }
}
