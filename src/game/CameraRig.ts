import { clamp, lerp, rotate } from '../core/types.ts';
import type { Pose, Vec3 } from '../core/types.ts';
import type { CameraState } from '../render/api.ts';

/** Камера позаду з плавним запізненням і камера з салону. Лише числа, без рендера. */
export class CameraRig {
  cabin = false;
  private yaw: number | null = null;
  private reach = 1;
  /** Згладжений нахил дороги позаду й попереду, м: без цього камера підскакує на краях мостів */
  private back = 0; private front = 0;
  private readonly state: CameraState = { eye: { x: 0, y: 2, z: 0 }, target: { x: 0, y: 1, z: 0 }, fov: 60 };

  snap(): void { this.yaw = null; }

  update(car: Pose, vel: Vec3, dt: number, clearTo: (from: Vec3, to: Vec3) => number, ground: (x: number, z: number) => number): CameraState {
    const f = rotate(car.q, { x: 0, y: 0, z: 1 }), speed = Math.hypot(vel.x, vel.z), s = this.state;
    if (this.cabin) {
      const e = rotate(car.q, { x: 0.34, y: 0.61, z: -0.05 }), t = rotate(car.q, { x: 0.2, y: 0.1, z: 10 });
      s.eye = { x: car.p.x + e.x, y: car.p.y + e.y, z: car.p.z + e.z };
      s.target = { x: car.p.x + t.x, y: car.p.y + t.y, z: car.p.z + t.z };
      s.fov = 62;
      return s;
    }
    // дивимось між носом машини та напрямком руху: у заносі видно, куди летимо
    let aim = Math.atan2(f.x, f.z);
    if (speed > 4 && f.x * vel.x + f.z * vel.z > 0) { const v = Math.atan2(vel.x, vel.z); aim += wrap(v - aim) * 0.45; }
    const was = this.yaw;
    this.yaw = this.yaw === null ? aim : this.yaw + wrap(aim - this.yaw) * (1 - Math.exp(-dt * lerp(3, 6, clamp(speed / 20, 0, 1))));
    const dist = 5.6 + clamp(speed / 38, 0, 1) * 1.5, h = 1.95, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // на схилі камера йде за землею: угору дивимось угору, з гори вниз
    const here = ground(car.p.x, car.p.z), slope = (d: number) => ground(car.p.x + sin * d, car.p.z + cos * d) - here, k = was === null ? 1 : 1 - Math.exp(-dt * 5);
    this.back += (slope(-dist) - this.back) * k; this.front += (slope(8) - this.front) * k;
    s.eye = { x: car.p.x - sin * dist, y: car.p.y - 0.55 + h + this.back * 0.7, z: car.p.z - cos * dist };
    // якщо між машиною й камерою стіна, під'їжджаємо ближче
    const head = { x: car.p.x, y: car.p.y + 0.9, z: car.p.z }, free = Math.max(0.25, clearTo(head, s.eye) - 0.06);
    this.reach = free < this.reach ? free : lerp(this.reach, free, 1 - Math.exp(-dt * 4));
    s.eye = { x: lerp(head.x, s.eye.x, this.reach), y: lerp(head.y, s.eye.y, this.reach), z: lerp(head.z, s.eye.z, this.reach) };
    s.eye.y = Math.max(s.eye.y, ground(s.eye.x, s.eye.z) + 0.6);
    s.target = { x: car.p.x + sin * 3, y: car.p.y + 0.55 + this.front * 0.3, z: car.p.z + cos * 3 };
    s.fov = lerp(s.fov, 56 + clamp(speed / 38, 0, 1) * 12, was === null ? 1 : 1 - Math.exp(-dt * 3));   // кут огляду ширшає зі швидкістю
    return s;
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
