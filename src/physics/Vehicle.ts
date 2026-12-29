import RAPIER from '@dimforge/rapier3d-compat';
import { VEHICLE as V } from '../config/vehicle.ts';
import { approach, axisAngle, clamp, mul, rotate } from '../core/types.ts';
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
  private steer = 0;
  /** м/с, додатна вперед */
  speed = 0;

  constructor(physics: PhysicsWorld, spawn: Pose) {
    this.physics = physics;
    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spawn.p.x, spawn.p.y, spawn.p.z).setRotation(spawn.q).setCanSleep(false).setCcdEnabled(true)
      .setAngularDamping(0.35).setAdditionalMassProperties(V.mass, V.centerOfMass, V.inertia, { x: 0, y: 0, z: 0, w: 1 }));
    const add = (h: Vec3, o: Vec3) => w.createCollider(RAPIER.ColliderDesc.roundCuboid(h.x - 0.08, h.y - 0.08, h.z - 0.08, 0.08).setTranslation(o.x, o.y, o.z).setDensity(0).setFriction(0.25).setRestitution(0.12)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(4000), this.body);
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

  /** Викликати перед кроком світу */
  update(input: DriveInput): void {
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

  contacts(): number { let n = 0; for (let i = 0; i < 4; i++) if (this.ctrl.wheelIsInContact(i)) n++; return n; }

  /** Поставити машину рівно на дорогу в точці, з поворотом yaw */
  reset(x: number, z: number, yaw: number): void {
    this.body.setTranslation({ x, y: V.rideHeight + 0.15, z }, true);
    this.body.setRotation(axisAngle(0, 1, 0, yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
  }

  /** Повернути на дорогу поруч, зберігши напрямок вулиці */
  recover(roadHalfWidth: number): void {
    const p = this.body.translation(), f = rotate(this.body.rotation(), { x: 0, y: 0, z: 1 });
    this.reset(clamp(p.x, -roadHalfWidth + 2.2, roadHalfWidth - 2.2), clamp(p.z, -125, 180), f.z > 0 ? 0 : Math.PI);
  }

  dispose(): void { this.physics.world.removeVehicleController(this.ctrl); }
}
