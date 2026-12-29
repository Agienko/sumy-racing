import { mixPose, rotate } from '../core/types.ts';
import type { Level, Pose } from '../core/types.ts';
import { PhysicsWorld, STEP } from '../physics/PhysicsWorld.ts';
import { Debris } from '../physics/Debris.ts';
import { Vehicle } from '../physics/Vehicle.ts';
import type { DriveInput } from '../physics/Vehicle.ts';
import type { GameRenderer } from '../render/api.ts';
import { CameraRig } from './CameraRig.ts';
import { Damage } from './Damage.ts';
import { Input } from './Input.ts';
import { Roads } from './Roads.ts';

/** Старт: Покровська площа, обличчям до Альтанки й заходу сонця */
const START = { x: 92, z: 2, dx: -1, dz: 0 };

/** Ігровий цикл: фізика фіксованим кроком 60 Гц, картинка плавно між кроками */
export class Game {
  readonly vehicle: Vehicle;
  readonly damage: Damage;
  private readonly debris: Debris;
  readonly camera = new CameraRig();
  readonly roads: Roads;
  /** Для автоматичних перевірок: замінює клавіатуру */
  autopilot: ((t: number) => DriveInput) | null = null;
  debug = false;
  paused = false;
  private readonly input = new Input();
  private prev: Pose; private next: Pose;
  private acc = 0; private time = 0; private lines: string[] = []; private statTime = 0; private street: string | null = null;
  /** Тривалості останніх кадрів і роботи процесора, мс */
  readonly frames: number[] = []; readonly cpu: number[] = [];
  private readonly physics: PhysicsWorld; private readonly renderer: GameRenderer;

  constructor(level: Level, physics: PhysicsWorld, renderer: GameRenderer) {
    this.physics = physics; this.renderer = renderer; this.roads = new Roads(level);
    const s = this.roads.lane(START.x, START.z, START.dx, START.dz) ?? { x: 0, z: 0, yaw: 0 };
    this.vehicle = new Vehicle(physics, Vehicle.stand(physics, s.x, s.z, s.yaw));
    this.debris = new Debris(physics);
    this.damage = new Damage(this.debris);
    this.prev = this.next = this.vehicle.pose();
  }

  /** R: на найближчу вулицю, у свою смугу, носом у той бік, куди їхали */
  recover(): void {
    const { p, q } = this.vehicle.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), s = this.roads.lane(p.x, p.z, f.x, f.z);
    if (s) this.place(s.x, s.z, s.yaw);
  }

  place(x: number, z: number, yaw: number): void {
    this.vehicle.reset(x, z, yaw);
    this.prev = this.next = this.vehicle.pose();
    this.camera.snap();
  }

  tick(ms: number): void {
    const start = performance.now(), dt = Math.min(ms / 1000, 0.1);
    if (this.input.take('Escape')) { this.paused = !this.paused; this.input.clear(); }
    if (this.input.take('F3')) this.debug = !this.debug;
    if (!this.paused) {
      this.time += dt;
      if (this.input.take('KeyC')) { this.camera.cabin = !this.camera.cabin; this.camera.snap(); }
      if (this.input.take('KeyR')) this.recover();
    }
    const v = this.vehicle, drive = this.autopilot?.(this.time) ?? this.input.drive();
    if (!this.paused) this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      v.update(drive);
      this.physics.step();
      this.prev = this.next;
      this.next = v.pose();
      this.debris.step();
      this.damage.apply(v.touches(), this.next, v.body);
    }
    const car = mixPose(this.prev, this.next, this.acc / STEP);
    this.renderer.render({
      dt: this.paused ? 0 : dt, camera: this.camera.update(car, v.body.linvel(), this.paused ? 0 : dt, (a, b) => this.physics.clearTo(a, b), (x, z) => this.physics.terrain.height(x, z)), cabin: this.camera.cabin, car, wheels: [0, 1, 2, 3].map((i) => v.wheel(i)), steer: v.steer,
      braking: drive.handbrake || (drive.throttle < 0 && v.speed > 0.5), speedKmh: Math.abs(v.speed) * 3.6, damage: this.damage.frame(this.acc / STEP), street: this.street, paused: this.paused, debug: this.debug ? this.lines : null,
    });
    this.cpu.push(performance.now() - start);
    this.frames.push(ms);
    if (this.frames.length > 600) { this.frames.shift(); this.cpu.shift(); }
    if ((this.statTime += dt) > 0.5) {
      this.statTime = 0;
      const r = this.roads.nearest(car.p.x, car.p.z, true);
      if (r && r.dist < r.street.width / 2 + 6) this.street = r.street.name;
      if (this.debug) this.updateDebug();
    }
  }

  private updateDebug(): void {
    const s = this.renderer.stats(), last = this.frames.slice(-60), avg = last.reduce((a, b) => a + b, 0) / last.length, cpu = this.cpu.slice(-60);
    this.lines = [
      `FPS ${(1000 / avg).toFixed(0)}  найдовший кадр ${Math.max(...last).toFixed(1)} мс`, `процесор ${(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(1)} мс на кадр`,
      `виклики малювання ${s.drawCalls}`, ...Object.entries(s.byPass).map(([k, n]) => `  ${k}: ${n}`), `об'єкти ${s.meshes}`, `${s.backend} ${s.width}x${s.height}`,
    ];
  }
}
