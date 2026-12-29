import RAPIER from '@dimforge/rapier3d-compat';
import { VEHICLE as V } from '../config/vehicle.ts';
import { approach, axisAngle, clamp, mul, rotate } from '../core/types.ts';
import type { Contact } from '../core/damage.ts';
import type { Pose, Quat, Vec3 } from '../core/types.ts';
import { GROUP, STEP } from './PhysicsWorld.ts';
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
    const add = (h: Vec3, o: Vec3) => w.createCollider(RAPIER.ColliderDesc.roundCuboid(h.x - 0.08, h.y - 0.08, h.z - 0.08, 0.08).setTranslation(o.x, o.y, o.z).setDensity(0).setFriction(0.25).setRestitution(0.12).setCollisionGroups(GROUP.player), this.body);
    add(V.bodyHalf, V.bodyOffset);
    add(V.cabinHalf, V.cabinOffset);
    this.body.recomputeMassPropertiesFromColliders();   // інакше до першого кроку світу маса ще невідома, і контролер дає NaN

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

    const st = V.steering, base = V.wheels.frontZ - V.wheels.rearZ;
    // на швидкості кермо повертає рівно настільки, скільки витримають шини: інакше машину кидає вбік ривком
    const wide = st.maxAngle / (1 + abs / st.halfAngleSpeed), max = input.handbrake ? wide : Math.min(wide, (st.sideways * base) / Math.max(1, abs * abs));
    this.steer = approach(this.steer, input.steer * max, (max / (input.steer === 0 ? st.returnTime : st.turnTime)) * STEP);

    let engine = 0, brake = 0;
    if (input.throttle > 0) {
      if (this.speed < -0.5) brake = 1;
      else engine = Math.min(V.engine.maxForce, V.engine.power / Math.max(1, abs)) * input.throttle * clamp((V.engine.maxSpeed - this.speed) / 2, 0, 1);   // біля межі тяга спадає плавно, а не вмикається й вимикається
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
    // стоянка: тертя спокою. Контролер рахує лише ковзання, тому на схилі машина без цього повільно сповзає
    if (input.throttle === 0 && Math.hypot(v.x, v.y, v.z) < V.parkSpeed && this.contacts() === 4) {
      const n = rotate(q, { x: 0, y: 1, z: 0 }), g = 9.81 * STEP, along = v.x * n.x + v.y * n.y + v.z * n.z;
      this.body.applyImpulse({ x: V.mass * (-g * n.y * n.x - (v.x - n.x * along) * 0.3), y: V.mass * (g * (1 - n.y * n.y) - (v.y - n.y * along) * 0.3), z: V.mass * (-g * n.y * n.z - (v.z - n.z * along) * 0.3) }, true);
    }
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
    const add = (surface: Contact['surface'], other: number, pts: Vec3[], r: Vec3, limit: number) => {
      const p = { x: 0, y: 0, z: 0 }, count = pts.length;
      for (const q of pts) { p.x += q.x / count; p.y += q.y / count; p.z += q.z / count; }
      const side = r.x * (com.x - p.x) + r.y * (com.y - p.y) + r.z * (com.z - p.z) < 0 ? -1 : 1, n = { x: r.x * side, y: r.y * side, z: r.z * side };
      const a = at(this.lin, this.ang, p), b = at(lin, ang, p), dot = (b.x - a.x) * n.x + (b.y - a.y) * n.y + (b.z - a.z) * n.z, along = a.x * n.x + a.y * n.y + a.z * n.z;
      // імпульс може лишитися з минулого кроку, тому беремо менше з двох: імпульс і справжню зміну швидкості
      const dv = Math.max(0, Math.min(limit, dot));
      const h = Math.hypot(n.x, n.z) || 1, tx = -n.z / h, tz = n.x / h; let lo = 0, hi = 0, dn = 0, up = 0;
      for (const q of pts) { const u = (q.x - p.x) * tx + (q.z - p.z) * tz, v = q.y - p.y; lo = Math.min(lo, u); hi = Math.max(hi, u); dn = Math.min(dn, v); up = Math.max(up, v); }
      out.push({ surface, other, p, n, dv, halfW: (hi - lo) / 2, halfH: (up - dn) / 2, slide: { x: a.x - n.x * along, y: a.y - n.y * along, z: a.z - n.z * along } });
    };
    for (let i = 0; i < this.body.numColliders(); i++) {
      const own = this.body.collider(i);
      w.contactPairsWith(own, (other) => {
        const surface = this.physics.surface(other.handle), pts: Vec3[] = [], sum = { x: 0, y: 0, z: 0 };
        w.contactPair(own, other, (m, flipped) => {
          const count = m.numSolverContacts();
          if (count) {
            let impulse = 0;
            for (let k = 0; k < m.numContacts(); k++) impulse += m.contactImpulse(k);
            if (impulse > 0) add(surface, other.handle, Array.from({ length: count }, (_, k) => { const q = m.solverContactPoint(k)!; return { x: q.x, y: q.y, z: q.z }; }), m.normal(), impulse / V.mass * 1.6);
          } else if (surface === 'ground') {
            // для сітки трикутників Rapier не віддає імпульсів, лише геометрію дотику. Земля стоїть у нулі без повороту, тож її місцеві точки = світові
            for (let k = 0; k < m.numContacts(); k++) { const q = m.contactDist(k) < 0.02 ? (flipped ? m.localContactPoint1(k) : m.localContactPoint2(k)) : null; if (q) { const r = m.normal(); pts.push({ x: q.x, y: q.y, z: q.z }); sum.x += r.x; sum.y += r.y; sum.z += r.z; } }
          }
        });
        const l = Math.hypot(sum.x, sum.y, sum.z);
        if (pts.length && l > 1e-6) add(surface, other.handle, pts, { x: sum.x / l, y: sum.y / l, z: sum.z / l }, Infinity);
      });
    }
    return out;
  }

  contacts(): number { let n = 0; for (let i = 0; i < 4; i++) if (this.ctrl.wheelIsInContact(i)) n++; return n; }

  /** Поза машини на дорозі в точці, з поворотом yaw і нахилом схилу */
  static stand(physics: PhysicsWorld, x: number, z: number, yaw: number): Pose {
    return { p: { x, y: physics.terrain.height(x, z) + V.rideHeight + 0.15, z }, q: mul(physics.terrain.tilt(x, z), axisAngle(0, 1, 0, yaw)) };
  }

  /** Поставити машину на дорогу */
  reset(x: number, z: number, yaw: number): void {
    const s = Vehicle.stand(this.physics, x, z, yaw);
    this.body.setTranslation(s.p, true);
    this.body.setRotation(s.q, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
  }

  dispose(): void { this.physics.world.removeVehicleController(this.ctrl); }
}
