import RAPIER from '@dimforge/rapier3d-compat';
import { DAMAGE } from '../config/damage.ts';
import { MODELS, PARKED as P, TRAFFIC as T } from '../config/traffic.ts';
import type { Contact, Dent } from '../core/damage.ts';
import { rotate } from '../core/types.ts';
import type { Vec3 } from '../core/types.ts';
import type { Parked } from '../traffic/Parked.ts';
import type { Traffic, TrafficCar } from '../traffic/Traffic.ts';
import { GROUP, STEP } from './PhysicsWorld.ts';
import type { PhysicsWorld } from './PhysicsWorld.ts';

interface Item { car: TrafficCar; body: RAPIER.RigidBody; colliders: number[]; ctrl: RAPIER.DynamicRayCastVehicleController | null; lin: Vec3; ang: Vec3; strain: number; settled: boolean }

const ZERO = { x: 0, y: 0, z: 0 }, SPRING = { rest: 0.3, stiffness: 32 };

/**
 * Справжні тіла для машин поруч із гравцем. Поки водій кермує, тіло щокроку отримує швидкість, що веде його за логікою руху.
 * Якщо після кроку швидкість не та, яку задали, то машину вдарили: далі нею керує фізика.
 * Нуль тіла лежить на дорозі.
 */
export class TrafficBodies {
  private readonly items = new Map<number, Item>();
  private readonly byCollider = new Map<number, Item>();
  private readonly physics: PhysicsWorld; private readonly traffic: Traffic; private readonly parked: Parked | null;
  private readonly standing: TrafficCar[] = []; private player = { x: 0, z: 0 };
  /** Нові вм'ятини для рендера */
  dents: { id: number; dent: Dent }[] = [];
  private seed = 1;

  constructor(physics: PhysicsWorld, traffic: Traffic, parked: Parked | null = null) { this.physics = physics; this.traffic = traffic; this.parked = parked; }

  get count(): number { return this.items.size; }

  /** Перед кроком світу, після Traffic.step */
  before(player: { x: number; z: number }): void {
    const alive = new Set<number>(); this.player = player;
    for (const c of this.traffic.cars) {
      const d = Math.hypot(c.x - player.x, c.z - player.z), had = this.items.get(c.id);
      if (d > (had ? T.bodyFar : T.bodyNear)) continue;
      alive.add(c.id);
      const it = had ?? this.create(c);
      if (c.mode === 'drive') this.lead(it); else this.roll(it);
      it.lin = it.body.linvel(); it.ang = it.body.angvel();
    }
    // припарковані: тіло спить, доки його не зачепили, тому вони майже нічого не коштують
    let fresh = 0;
    for (const c of this.parked?.near(player.x, player.z, P.bodyFar, this.standing) ?? []) {
      const had = this.items.get(c.id);
      if (!had && (fresh >= P.perStep || Math.hypot(c.x - player.x, c.z - player.z) > P.bodyNear)) continue;
      if (!had) { fresh++; this.create(c); }
      alive.add(c.id);
    }
    for (const [id, it] of this.items) if (!alive.has(id)) this.remove(id, it);
  }

  /** Припарковану зачепили: далі це розбита машина потоку, а її місце порожнє */
  private wake(it: Item, power: number): void {
    if (it.car.mode !== 'parked' || !this.parked) return;
    it.car = this.parked.take(it.car); it.car.hitPower = power; it.settled = false; this.traffic.join(it.car, this.player);
    it.body.setLinearDamping(0); it.body.setAngularDamping(0); this.loosen(it);
  }

  /** Після кроку світу */
  after(): void {
    for (const it of this.items.values()) {
      const c = it.car, v = it.body.linvel(), w = it.body.angvel(), dv = Math.hypot(v.x - it.lin.x, v.y - it.lin.y, v.z - it.lin.z) + Math.hypot(w.x - it.ang.x, w.y - it.ang.y, w.z - it.ang.z) * 0.8;
      if (c.mode === 'parked') {
        if (it.body.isSleeping()) continue;
        const a = it.body.translation(), p = c.pose.p;
        if (dv > P.nudge || Math.hypot(a.x - p.x, a.z - p.z) > P.moved) { this.wake(it, dv); this.traffic.follow(it.car, { p: a, q: it.body.rotation() }, v); }
        continue;
      }
      if (c.mode === 'drive') {
        it.strain = it.strain * 0.9 + dv;   // і різкий удар, і довге підштовхування
        if (it.strain > T.knock) this.traffic.knock(c, dv);
        continue;
      }
      if (dv > 1.2) this.traffic.knock(c, dv);
      const speed = Math.hypot(v.x, v.y, v.z), pose = { p: it.body.translation(), q: it.body.rotation() };
      this.traffic.follow(c, pose, v);
      if (it.settled) { if (speed > 0.45) this.settle(it, false); } else if (c.hitTime > 1.2 && speed < 0.25 && Math.hypot(w.x, w.y, w.z) < 0.25) this.settle(it, true);
      if (c.mode === 'hit' && it.settled && c.hitTime > T.recoverAfter && this.traffic.resume(c)) this.release(it);
    }
  }

  /** Той самий дотик, що пошкодив гравця, гне й іншу машину. Викликати до after(). */
  hit(contacts: Contact[], playerMass: number): void {
    for (const k of contacts) {
      const it = this.byCollider.get(k.other), dv = it ? (k.dv * playerMass) / MODELS[it.car.model].mass : 0;
      if (!it || dv < DAMAGE.minHit) continue;
      this.wake(it, dv);
      const { p, q } = it.body.isValid() ? { p: it.body.translation(), q: it.body.rotation() } : it.car.pose, inv = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, d = DAMAGE.dent;
      const n = rotate(inv, { x: -k.n.x, y: -k.n.y, z: -k.n.z }), kind = Math.abs(n.y) > 0.6 ? 'roof' : Math.abs(n.z) >= Math.abs(n.x) ? 'end' : 'side';
      this.dents.push({ id: it.car.id, dent: { p: rotate(inv, { x: k.p.x - p.x, y: k.p.y - p.y, z: k.p.z - p.z }), n, halfW: k.halfW, halfH: k.halfH, radius: d.radius, depth: Math.min(d.maxDepth[kind], 0.012 + (dv - DAMAGE.minHit) * d.depthPerHit), crush: d.crush[kind], seed: this.seed++ } });
    }
  }

  takeDents(): { id: number; dent: Dent }[] { const d = this.dents; this.dents = []; return d; }

  // ---------- керовані машини ----------
  private create(c: TrafficCar): Item {
    const m = MODELS[c.model], w = this.physics.world, { p, q } = c.pose, van = m.height > 2, h = m.height, l = m.length, b = m.width;
    const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setGravityScale(0).setCanSleep(c.mode === 'parked').setCcdEnabled(c.mode !== 'parked')
      .setAdditionalMassProperties(m.mass, { x: 0, y: h * 0.33, z: 0.05 }, { x: (m.mass * (l * l + h * h)) / 13, y: (m.mass * (l * l + b * b)) / 13, z: (m.mass * (b * b + h * h)) / 11 }, { x: 0, y: 0, z: 0, w: 1 }));
    const it: Item = { car: c, body, colliders: [], ctrl: null, lin: ZERO, ang: ZERO, strain: 0, settled: false };
    const add = (hx: number, y0: number, y1: number, z0: number, z1: number) => {
      const k = w.createCollider(RAPIER.ColliderDesc.roundCuboid(hx - 0.08, (y1 - y0) / 2 - 0.08, (z1 - z0) / 2 - 0.08, 0.08).setTranslation(0, (y0 + y1) / 2, (z0 + z1) / 2).setDensity(0).setFriction(0.3).setRestitution(0.1).setCollisionGroups(GROUP.driven), body);
      it.colliders.push(k.handle); this.byCollider.set(k.handle, it); this.physics.name(k.handle, 'metal');
    };
    if (van) add(b / 2, 0.3, h - 0.05, -l / 2, l / 2 - 0.35);
    else { add(b / 2, 0.24, h * 0.62, -l / 2, l / 2); add(b * 0.36, h * 0.62, h - 0.03, -l * 0.36, l * 0.16); }
    this.items.set(c.id, it);
    if (c.mode === 'parked') { this.groups(it, GROUP.wreck); it.settled = true; body.setLinearDamping(4); body.setAngularDamping(4); body.sleep(); }
    else if (c.mode !== 'drive') this.loosen(it);
    return it;
  }

  private remove(id: number, it: Item): void {
    if (it.ctrl) this.physics.world.removeVehicleController(it.ctrl);
    for (const h of it.colliders) { this.byCollider.delete(h); this.physics.name(h, null); }
    this.physics.world.removeRigidBody(it.body);
    this.items.delete(id);
  }

  /** Швидкість, з якою тіло за крок опиниться там, де його чекає логіка руху */
  private lead(it: Item): void {
    const { body } = it, { p, q } = it.car.pose, a = body.translation(), r = body.rotation(), d = { x: p.x - a.x, y: p.y - a.y, z: p.z - a.z };
    if (Math.hypot(d.x, d.y, d.z) > 1.5) { body.setTranslation(p, true); body.setRotation(q, true); body.setLinvel(ZERO, true); body.setAngvel(ZERO, true); return; }
    // поворот від r до q
    const s = q.w * r.w + q.x * r.x + q.y * r.y + q.z * r.z < 0 ? -2 / STEP : 2 / STEP;
    const w = { x: s * (-q.w * r.x + q.x * r.w - q.y * r.z + q.z * r.y), y: s * (-q.w * r.y + q.x * r.z + q.y * r.w - q.z * r.x), z: s * (-q.w * r.z - q.x * r.y + q.y * r.x + q.z * r.w) };
    const c = body.worldCom(), x = c.x - a.x, y = c.y - a.y, z = c.z - a.z;
    body.setLinvel({ x: d.x / STEP + w.y * z - w.z * y, y: d.y / STEP + w.z * x - w.x * z, z: d.z / STEP + w.x * y - w.y * x }, true);
    body.setAngvel(w, true);
  }

  // ---------- після удару ----------
  private groups(it: Item, g: number): void { for (let i = 0; i < it.body.numColliders(); i++) it.body.collider(i).setCollisionGroups(g); }

  /** Віддати машину фізиці: вага, підвіска, гальма */
  private loosen(it: Item): void {
    const m = MODELS[it.car.model], c = (it.ctrl = this.physics.world.createVehicleController(it.body)), len = SPRING.rest - 9.81 / (4 * SPRING.stiffness);
    this.groups(it, GROUP.wreck); it.body.setGravityScale(1, true); it.settled = false;
    c.indexUpAxis = 1; c.setIndexForwardAxis = 2;
    for (let i = 0; i < 4; i++) {
      c.addWheel({ x: (i % 2 ? -1 : 1) * m.track, y: m.radius + len, z: i < 2 ? m.front : m.rear }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, SPRING.rest, m.radius);
      c.setWheelSuspensionStiffness(i, SPRING.stiffness); c.setWheelSuspensionCompression(i, 3.4); c.setWheelSuspensionRelaxation(i, 4.6); c.setWheelMaxSuspensionTravel(i, 0.18); c.setWheelMaxSuspensionForce(i, m.mass * 20);
      c.setWheelFrictionSlip(i, 1.3); c.setWheelSideFrictionStiffness(i, 0.7);
    }
  }

  /** Стоїть: контролер коліс на схилі повільно сповзає, тому просто присипляємо */
  private settle(it: Item, on: boolean): void {
    it.settled = on;
    it.body.setGravityScale(on ? 0 : 1, true); it.body.setLinearDamping(on ? 4 : 0); it.body.setAngularDamping(on ? 4 : 0);
    if (on) { it.body.setLinvel(ZERO, true); it.body.setAngvel(ZERO, true); }
  }

  private roll(it: Item): void {
    if (!it.ctrl) this.loosen(it);
    if (it.settled) return;
    const mass = MODELS[it.car.model].mass, t = Math.min(1, it.car.hitTime / 0.5);
    for (let i = 0; i < 4; i++) it.ctrl!.setWheelBrake(i, (mass / 1250) * 34 * t);
    it.ctrl!.updateVehicle(STEP, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);
  }

  /** Водій знову кермує */
  private release(it: Item): void {
    if (it.ctrl) this.physics.world.removeVehicleController(it.ctrl);
    it.ctrl = null; it.strain = 0; this.settle(it, false); it.body.setGravityScale(0, true);
    this.groups(it, GROUP.driven);
  }
}
