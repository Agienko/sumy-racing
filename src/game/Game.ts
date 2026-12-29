import { axisAngle, mixPose } from '../core/types.ts';
import type { Level, Pose } from '../core/types.ts';
import { PhysicsWorld, STEP } from '../physics/PhysicsWorld.ts';
import { Vehicle } from '../physics/Vehicle.ts';
import type { DriveInput } from '../physics/Vehicle.ts';
import type { GameRenderer } from '../render/api.ts';
import { CameraRig } from './CameraRig.ts';
import { Input } from './Input.ts';
import { Pedestrians } from './Pedestrians.ts';

export const PED_COUNT = 100;

/** Ігровий цикл: фізика фіксованим кроком 60 Гц, картинка плавно між кроками */
export class Game {
  readonly vehicle: Vehicle;
  readonly camera = new CameraRig();
  /** Для автоматичних перевірок: замінює клавіатуру */
  autopilot: ((t: number) => DriveInput) | null = null;
  debug = false;
  private readonly input = new Input();
  private readonly peds: Pedestrians;
  private readonly crates: Pose[] = [];
  private prev: Pose; private next: Pose;
  private acc = 0; private time = 0; private carSun = 1; private lines: string[] = []; private statTime = 0;
  /** Тривалості останніх кадрів і роботи процесора, мс */
  readonly frames: number[] = []; readonly cpu: number[] = [];
  private readonly level: Level; private readonly physics: PhysicsWorld; private readonly renderer: GameRenderer;

  constructor(level: Level, physics: PhysicsWorld, renderer: GameRenderer) {
    this.level = level; this.physics = physics; this.renderer = renderer;
    this.vehicle = new Vehicle(physics, { p: { x: 2, y: 0.7, z: 122 }, q: axisAngle(0, 1, 0, Math.PI) });
    this.peds = new Pedestrians(PED_COUNT, level);
    this.prev = this.next = this.vehicle.pose();
  }

  tick(ms: number): void {
    const start = performance.now(), dt = Math.min(ms / 1000, 0.1);
    this.time += dt;
    if (this.input.take('KeyC')) { this.camera.cabin = !this.camera.cabin; this.camera.snap(); }
    if (this.input.take('KeyR')) { this.vehicle.recover(this.level.road.halfWidth); this.prev = this.next = this.vehicle.pose(); this.camera.snap(); }
    if (this.input.take('F3')) this.debug = !this.debug;

    const drive = this.autopilot?.(this.time) ?? this.input.drive();
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.vehicle.update(drive);
      this.physics.step();
      this.prev = this.next;
      this.next = this.vehicle.pose();
    }
    const car = mixPose(this.prev, this.next, this.acc / STEP), v = this.vehicle;
    const sees = (p: { x: number; y: number; z: number }) => this.physics.seesSun({ x: p.x, y: p.y + 1.1, z: p.z }, this.level.toSun);
    this.carSun += ((sees(car.p) ? 1 : 0) - this.carSun) * Math.min(1, dt * 8);
    this.peds.update(dt, sees);
    this.physics.cratePoses(this.crates);

    this.renderer.render({
      dt, camera: this.camera.update(car, v.body.linvel(), dt), cabin: this.camera.cabin, car, carSun: this.carSun, wheels: [0, 1, 2, 3].map((i) => v.wheel(i)),
      braking: drive.handbrake || (drive.throttle < 0 && v.speed > 0.5), speedKmh: Math.abs(v.speed) * 3.6, peds: this.peds.views, crates: this.crates, debug: this.debug ? this.lines : null,
    });
    this.cpu.push(performance.now() - start);
    this.frames.push(ms);
    if (this.frames.length > 600) { this.frames.shift(); this.cpu.shift(); }
    if (this.debug && (this.statTime += dt) > 0.5) { this.statTime = 0; this.updateDebug(); }
  }

  private updateDebug(): void {
    const s = this.renderer.stats(), last = this.frames.slice(-60), avg = last.reduce((a, b) => a + b, 0) / last.length, cpu = this.cpu.slice(-60);
    this.lines = [
      `FPS ${(1000 / avg).toFixed(0)}  найдовший кадр ${Math.max(...last).toFixed(1)} мс`, `процесор ${(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(1)} мс на кадр`,
      `виклики малювання ${s.drawCalls}`, ...Object.entries(s.byPass).map(([k, n]) => `  ${k}: ${n}`), `об'єкти ${s.meshes}`, `${s.backend} ${s.width}x${s.height}`,
    ];
  }
}
