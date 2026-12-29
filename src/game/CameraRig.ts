import { clamp, lerp, rotate } from '../core/types.ts';
import type { Pose, Vec3 } from '../core/types.ts';
import type { CameraState } from '../render/api.ts';

/** Камера позаду з плавним запізненням і камера з салону. Лише числа, без рендера. */
export class CameraRig {
  cabin = false;
  private yaw: number | null = null;
  private readonly state: CameraState = { eye: { x: 0, y: 2, z: 0 }, target: { x: 0, y: 1, z: 0 }, fov: 60 };

  snap(): void { this.yaw = null; }

  update(car: Pose, vel: Vec3, dt: number): CameraState {
    const f = rotate(car.q, { x: 0, y: 0, z: 1 }), speed = Math.hypot(vel.x, vel.z), s = this.state;
    if (this.cabin) {
      const e = rotate(car.q, { x: 0.34, y: 0.62, z: 0.12 }), t = rotate(car.q, { x: 0.3, y: 0.42, z: 10 });
      s.eye = { x: car.p.x + e.x, y: car.p.y + e.y, z: car.p.z + e.z };
      s.target = { x: car.p.x + t.x, y: car.p.y + t.y, z: car.p.z + t.z };
      s.fov = 68;
      return s;
    }
    // дивимось між носом машини та напрямком руху: у заносі видно, куди летимо
    let aim = Math.atan2(f.x, f.z);
    if (speed > 4 && f.x * vel.x + f.z * vel.z > 0) { const v = Math.atan2(vel.x, vel.z); aim += wrap(v - aim) * 0.45; }
    this.yaw = this.yaw === null ? aim : this.yaw + wrap(aim - this.yaw) * (1 - Math.exp(-dt * lerp(3, 6, clamp(speed / 20, 0, 1))));
    const dist = 5.6 + clamp(speed / 38, 0, 1) * 1.5, h = 1.95, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    s.eye = { x: car.p.x - sin * dist, y: Math.max(0.6, car.p.y - 0.55 + h), z: car.p.z - cos * dist };
    s.target = { x: car.p.x + sin * 3, y: car.p.y + 0.55, z: car.p.z + cos * 3 };
    s.fov = lerp(s.fov > 66 ? 58 : s.fov, 56 + clamp(speed / 38, 0, 1) * 12, 1 - Math.exp(-dt * 3));
    return s;
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
