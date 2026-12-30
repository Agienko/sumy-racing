import type { Band } from '../band/Band.ts';
import { enjoy, perform } from '../band/moves.ts';
import { PARTS, SONGS } from '../band/score.ts';
import { inside } from '../core/terrain.ts';
import { clamp, lerp, mixPose, rotate } from '../core/types.ts';
import type { Level, MiniMapData, Pose } from '../core/types.ts';
import { PhysicsWorld, STEP } from '../physics/PhysicsWorld.ts';
import { Debris } from '../physics/Debris.ts';
import { Vehicle } from '../physics/Vehicle.ts';
import type { DriveInput } from '../physics/Vehicle.ts';
import { TrafficBodies } from '../physics/TrafficBodies.ts';
import { Parked } from '../traffic/Parked.ts';
import type { ParkedData } from '../traffic/Parked.ts';
import { Traffic } from '../traffic/Traffic.ts';
import type { PeopleData } from '../people/Paths.ts';
import type { People, Person, Threat } from '../people/People.ts';
import type { TrafficData } from '../traffic/Network.ts';
import type { Hook } from '../traffic/Overhead.ts';
import { PEOPLE } from '../config/people.ts';
import { VEHICLE } from '../config/vehicle.ts';
import type { CameraState, GameRenderer, PersonFrame } from '../render/api.ts';
import { createPeople } from './crowd.ts';
import { Speaker } from '../audio/Speaker.ts';
import { QUALITY } from '../config/quality.ts';
import { AutoQuality } from './AutoQuality.ts';
import { Menu } from './Menu.ts';
import { Settings } from './Settings.ts';
import { CameraRig } from './CameraRig.ts';
import { Damage } from './Damage.ts';
import { Input } from './Input.ts';
import { Roads } from './Roads.ts';
import type { Tiles } from './Tiles.ts';

/** Старт: Покровська площа, обличчям до Альтанки й заходу сонця */
export const START = { x: 92, z: 2, dx: -1, dz: 0 };

const IDLE: DriveInput = { throttle: 0, steer: 0, handbrake: false };

/** Ігровий цикл: фізика фіксованим кроком 60 Гц, картинка плавно між кроками */
export class Game {
  readonly vehicle: Vehicle;
  readonly damage: Damage;
  readonly traffic: Traffic;
  readonly parked: Parked;
  readonly bodies: TrafficBodies;
  readonly people: People;
  private readonly debris: Debris;
  private readonly me: Threat = { x: 0, z: 0, ux: 1, uz: 0, hl: VEHICLE.bodyHalf.z, hw: VEHICLE.bodyHalf.x, v: 0, still: 0, vx: 0, vz: 0, turn: 0 };
  private eye: CameraState | null = null;
  readonly camera = new CameraRig();
  readonly roads: Roads;
  /** Для автоматичних перевірок: замінює клавіатуру */
  autopilot: ((t: number) => DriveInput) | null = null;
  debug = false;
  readonly settings = new Settings();
  readonly speaker = new Speaker();
  auto = new AutoQuality(QUALITY.length);
  readonly menu = new Menu(this.settings, () => this.quality, () => this.apply());
  private quality = 0; private chosen: Settings['quality'] = 'auto'; private waterFar = 1e3;
  private readonly input = new Input();
  private prev: Pose; private next: Pose;
  private acc = 0; private time = 0; private lines: string[] = []; private statTime = 0; private street: string | null = null;
  /** Тривалості останніх кадрів і роботи процесора, мс */
  readonly frames: number[] = []; readonly cpu: number[] = [];
  private readonly physics: PhysicsWorld; private readonly renderer: GameRenderer; private readonly level: Level; private readonly tiles: Tiles;
  private wet = 0;

  constructor(level: Level, map: MiniMapData, traffic: TrafficData, parked: ParkedData, people: PeopleData, physics: PhysicsWorld, renderer: GameRenderer, tiles: Tiles) {
    this.level = level; this.tiles = tiles; this.physics = physics; this.renderer = renderer; this.roads = new Roads(level, map.walks);
    const s = this.roads.lane(START.x, START.z, START.dx, START.dz) ?? { x: 0, z: 0, yaw: 0 };
    this.vehicle = new Vehicle(physics, Vehicle.stand(physics, s.x, s.z, s.yaw));
    this.debris = new Debris(physics);
    this.damage = new Damage(this.debris);
    this.prev = this.next = this.vehicle.pose();
    this.traffic = new Traffic(traffic, physics.terrain);
    this.parked = new Parked(parked, physics.terrain, level.high);
    this.parked.clear(s.x, s.z, 4);
    this.traffic.parked = (x, z, r) => this.parked.near(x, z, r);
    this.bodies = new TrafficBodies(physics, this.traffic, this.parked);
    this.traffic.fill(this.player(0));
    this.people = createPeople(level, people, physics, this.traffic, this.seen);
    this.people.fill(this.me);
    renderer.onMenu((i, dir) => { this.menu.pick(dir, i); this.input.clear(); if (!this.menu.screen) this.input.touch.fullscreen(); }, (i) => this.menu.hover(i));
    this.apply();
  }

  /** Чи стоїть світ. Присвоїти false = закрити меню */
  get paused(): boolean { return this.menu.frozen; }
  set paused(on: boolean) { this.menu.show(on ? 'pause' : null); }

  /** Один кадр їзди до показу меню: шейдери готуються під екраном завантаження, а не в мить старту */
  warm(): void { this.menu.show(null); this.tick(16); this.menu.show('start'); }

  /** Застосувати налаштування гравця */
  private apply(): void {
    const q = this.settings.quality;
    this.speaker.setVolume(this.settings.volume);
    this.renderer.setBlur(this.settings.blur);
    if (q !== this.chosen) { this.chosen = q; if (q === 'auto') { this.auto = new AutoQuality(QUALITY.length); this.auto.level = this.quality; } }
    this.setLevel(q === 'auto' ? this.auto.level : q);
  }

  private setLevel(level: number): void { if (level !== this.quality) { this.quality = level; this.renderer.setQuality(QUALITY[level].set); } }

  private hear(dt: number, drive: DriveInput): void {
    const v = this.vehicle, b = v.body.linvel(), w = v.body.angvel(), m = this.me, side = b.x * -m.uz + b.z * m.ux, e = this.eye!, dx = e.target.x - e.eye.x, dz = e.target.z - e.eye.z, l = Math.hypot(dx, dz) || 1;
    // задня вісь іде вбік; під ручником її колеса стоять
    const slip = Math.max(Math.abs(side - w.y * VEHICLE.wheels.rearZ), drive.handbrake ? Math.abs(v.speed) * 0.7 : 0);
    this.speaker.update({ dt, paused: this.paused, cabin: this.camera.cabin, speed: v.speed, throttle: drive.throttle > 0 || v.speed < 0.5 ? drive.throttle : 0, slip: Math.hypot(b.x, b.z) > 1 ? slip : 0, grounded: v.contacts() > 1, ...this.damage.takeNoise(),
      ear: { x: e.eye.x, z: e.eye.z, rx: -dz / l, rz: dx / l }, cars: this.traffic.cars.filter((c) => !c.empty), water: this.waterFar, band: this.people.band });
  }

  /** Гравець очима інших водіїв */
  private player(dt: number): Threat {
    const { p, q } = this.next, f = rotate(q, { x: 0, y: 0, z: 1 }), l = Math.hypot(f.x, f.z) || 1, v = this.vehicle.body.linvel(), m = this.me;
    m.x = p.x; m.z = p.z; m.ux = f.x / l; m.uz = f.z / l; m.v = v.x * m.ux + v.z * m.uz;
    m.below = this.physics.terrain.below(p.x, p.z, p.y);
    m.vx = v.x; m.vz = v.z; m.turn = this.vehicle.body.angvel().y;
    m.still = Math.hypot(v.x, v.z) < 0.6 ? m.still + dt : 0;
    return m;
  }

  /** Чи видно точку вулиці з камери */
  private readonly seen = (x: number, z: number): boolean => {
    const c = this.eye;
    if (!c) return false;
    const dx = x - c.eye.x, dz = z - c.eye.z, d = Math.hypot(dx, dz), fx = c.target.x - c.eye.x, fz = c.target.z - c.eye.z, a = Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz)), half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * 2.2);
    return a < half + 6 / d && this.physics.clearTo(c.eye, { x, y: this.physics.terrain.height(x, z) + 1.2, z }) === 1;
  };

  /** R: на найближчу вулицю, у свою смугу, носом у той бік, куди їхали */
  recover(): void {
    const { p, q } = this.vehicle.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), s = this.roads.lane(p.x, p.z, f.x, f.z);
    if (s) this.place(s.x, s.z, s.yaw);
  }

  /** Машина в річці: сама повертається на дорогу, як після R */
  private sunk(): boolean { const { p } = this.next; return this.level.water.some((w) => p.y < w.y + 0.1 && inside(p.x, p.z, w.pts)); }

  /** Машина опинилась під землею: дно водойм на 1,5 м нижче рельєфу, тож глибше бути нічому */
  private lost(): boolean { const { p } = this.next; const land = this.physics.terrain; return p.y < Math.min(land.ground(p.x, p.z), land.height(p.x, p.z, p.y)) - 3; }

  place(x: number, z: number, yaw: number): void {
    this.vehicle.reset(x, z, yaw);
    this.traffic.clear(x, z, 9);
    this.parked.clear(x, z, 4);
    this.prev = this.next = this.vehicle.pose();
    this.people.clear(x, z, 4);
    this.camera.snap();
  }

  tick(ms: number): void {
    const start = performance.now(), dt = Math.min(ms / 1000, 0.1);
    if (this.input.take('Escape')) { this.menu.back(); this.input.clear(); }
    if (this.input.take('KeyM')) { this.menu.toggleMap(); this.input.clear(); }
    if (this.menu.screen) { const k = this.input.menu(); if (k.move) this.menu.move(k.move); if (k.turn) this.menu.pick(k.turn); if (k.pick) this.menu.pick(0); if (!this.menu.screen) this.input.clear(); }
    this.input.touch.show(!this.menu.screen);
    if (!this.paused && this.settings.quality === 'auto' && this.auto.frame(ms)) this.setLevel(this.auto.level);
    if (this.input.take('F3')) this.debug = !this.debug;
    if (!this.paused) {
      this.time += dt;
      if (!this.menu.screen && this.input.take('KeyC')) { this.camera.cabin = !this.camera.cabin; this.camera.snap(); }
      if (!this.menu.screen && this.input.take('KeyR')) this.recover();
    }
    const v = this.vehicle, drive = this.autopilot?.(this.time) ?? (this.menu.screen ? IDLE : this.input.drive());
    if (!this.paused) this.acc += dt;
    this.tiles.update(this.next.p.x, this.next.p.z);
    if (!this.physics.ready(this.next.p.x, this.next.p.z)) this.acc = 0;   // блок ще вантажиться: краще коротка пауза, ніж провалитися крізь землю
    while (this.acc >= STEP) {
      this.acc -= STEP;
      const me = this.player(STEP);
      this.traffic.step(STEP, me, this.seen);
      this.parked.step(STEP, me, this.traffic.cars);
      this.people.step(STEP, me);
      this.bodies.before(me);
      v.update(drive);
      this.physics.step();
      this.prev = this.next;
      this.next = v.pose();
      this.debris.step();
      const touches = v.touches();
      this.damage.apply(touches, this.next, v.body);
      this.bodies.hit(touches, VEHICLE.mass);
      this.bodies.after();
    }
    this.wet = this.sunk() ? this.wet + (this.paused ? 0 : dt) : 0;
    if (this.wet > 1.2 || this.lost()) { this.wet = 0; this.recover(); }
    const t = this.acc / STEP, car = mixPose(this.prev, this.next, t);
    this.eye = this.camera.update(car, v.body.linvel(), this.paused ? 0 : dt, (a, b) => this.physics.clearTo(a, b), (x, z) => this.physics.terrain.height(x, z, car.p.y));
    this.hear(dt, drive);
    this.renderer.render({
      dt: this.paused ? 0 : dt, camera: this.eye, cabin: this.camera.cabin, car, wheels: [0, 1, 2, 3].map((i) => v.wheel(i)), steer: v.steer,
      braking: drive.handbrake || (drive.throttle < 0 && v.speed > 0.5), speedKmh: Math.abs(v.speed) * 3.6, damage: this.damage.frame(t),
      traffic: this.traffic.cars.map((c) => ({ id: c.id, model: c.model, paint: c.paint, pose: mixPose(c.last, c.pose, t), spin: c.spin, steer: c.steer, dark: c.empty, braking: c.mode !== 'drive' || c.accel < -0.7 || c.v < 0.15, blink: this.traffic.blink(c), hook: mixHook(c.lastHook, c.hook, t) })),
      parked: this.parked,
      people: this.people.list.map((p) => personFrame(p, t, this.people.band)),
      trafficDents: this.bodies.takeDents(), signals: this.traffic.signals.state, street: this.street, menu: this.menu.frame(), touch: this.input.touch.on, debug: this.debug ? this.lines : null,
    });
    this.cpu.push(performance.now() - start);
    this.frames.push(ms);
    if (this.frames.length > 600) { this.frames.shift(); this.cpu.shift(); }
    if ((this.statTime += dt) > 0.5) {
      this.statTime = 0;
      this.street = this.roads.name(car.p.x, car.p.z) ?? this.street;
      this.waterFar = shore(this.level, car.p.x, car.p.z);
      if (this.debug) this.updateDebug();
    }
  }

  private updateDebug(): void {
    const s = this.renderer.stats(), last = this.frames.slice(-60), avg = last.reduce((a, b) => a + b, 0) / last.length, cpu = this.cpu.slice(-60);
    this.lines = [
      `FPS ${(1000 / avg).toFixed(0)}  найдовший кадр ${Math.max(...last).toFixed(1)} мс`, `процесор ${(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(1)} мс на кадр`,
      `виклики малювання ${s.drawCalls}`, ...Object.entries(s.byPass).map(([k, n]) => `  ${k}: ${n}`), `об'єкти ${s.meshes}`, `машини ${this.traffic.cars.length}, з фізикою ${this.bodies.count}`, `блоки міста ${this.tiles.count}`, `якість: ${QUALITY[this.quality].name}${this.settings.quality === 'auto' ? ', авто' : ''}`, `люди ${this.people.list.length}`, `${s.backend} ${s.width}x${s.height}`,
    ];
  }
}

/** Відстань до найближчої води, м */
function shore(level: Level, x: number, z: number): number {
  let best = 1e3;
  for (const { pts } of level.water) pts.forEach(([ax, az], i) => {
    const [bx, bz] = pts[(i + 1) % pts.length], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    best = Math.min(best, Math.hypot(ax + ex * t - x, az + ez * t - z));
  });
  return best;
}

const mixHook = (a: Hook | null, b: Hook | null, t: number): Hook | null => (a && b ? { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), h: lerp(a.h, b.h, t), ux: b.ux, uz: b.uz } : b);

/** Музикант тримає інструмент завжди, а грає лише на своєму місці */
function bandAct(p: Person, b: Band, t: number): Pick<PersonFrame, 'act' | 'gear'> {
  const s = b.song, now = { song: b.show % SONGS.length, t: b.clock + t * STEP, beat: s.beat, on: b.playing && p.mood === 'play' };
  if (p.role < 0) return p.mood === 'listen' ? { act: enjoy(p.seed, { ...now, on: b.playing }, b.after) } : {};
  const gear = PARTS[p.role]; if (p.mood !== 'play') return gear === 'guitar' || gear === 'bass' ? { gear, act: perform(gear, now) } : { gear };
  const act = perform(gear, now); act.sit *= Math.min(1, p.time / 0.5);
  return { gear, act };
}

function personFrame(p: Person, t: number, band: Band | null): PersonFrame {
  const mix = (a: number, b: number) => a + (b - a) * t, turn = Math.atan2(Math.sin(p.yaw - p.pyaw), Math.cos(p.yaw - p.pyaw));
  const air = p.mood === 'leap' ? Math.sin(Math.min(1, p.time / p.span) * Math.PI) ** 0.6 : 0, down = p.mood === 'land' ? Math.sin(Math.min(1, p.time / PEOPLE.land) * Math.PI) * 0.8 : 0;
  return { id: p.id, figure: p.figure, seed: p.seed, x: mix(p.px, p.x), y: mix(p.py, p.y) + p.lift, z: mix(p.pz, p.z), yaw: p.pyaw + turn * t, phase: p.phase, stride: Math.min(1.15, p.speed / 1.2), leap: air, crouch: down, ...(band && (p.goal || p.role >= 0) ? bandAct(p, band, t) : {}) };
}
