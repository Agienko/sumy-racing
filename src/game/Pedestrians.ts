import type { PedView } from '../render/api.ts';
import type { Level } from '../core/types.ts';

/** Етап 0: 100 людей ходять тротуарами туди й назад. Реакція на машину з'явиться на етапі 4. */
export class Pedestrians {
  readonly views: PedView[] = [];
  private readonly pause: number[] = [];
  private readonly dir: number[] = [];
  private cursor = 0;
  private readonly end: number;

  constructor(count: number, level: Level) {
    this.end = level.road.y1 - 4;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1, d = rnd() < 0.5 ? 1 : -1;
      this.views.push({ x: side * (6.3 + rnd() * 2.1), y: 0.14, z: 124 - rnd() * 150, yaw: d > 0 ? 0 : Math.PI, speed: rnd() < 0.15 ? 0 : 1.1 + rnd() * 0.5, sun: 1 });
      this.dir.push(d);
      this.pause.push(rnd() * 6);
    }
  }

  update(dt: number, seesSun: (p: PedView) => boolean): void {
    this.views.forEach((v, i) => {
      if (v.speed === 0) {
        if ((this.pause[i] -= dt) < 0) { v.speed = 1.1 + (i % 6) * 0.09; this.pause[i] = 6 + (i % 9) * 3; }
        return;
      }
      v.z += this.dir[i] * v.speed * dt;
      if (Math.abs(v.z) > this.end) { this.dir[i] = v.z > 0 ? -1 : 1; v.z = Math.sign(v.z) * this.end; }
      const target = this.dir[i] > 0 ? 0 : Math.PI;
      v.yaw += (target - v.yaw) * Math.min(1, dt * 5);
      if ((this.pause[i] -= dt) < 0 && i % 7 === 0) { v.speed = 0; this.pause[i] = 4; }
    });
    // промені до сонця по черзі: 5 людей за кадр
    for (let k = 0; k < 5 && this.views.length; k++) { const v = this.views[(this.cursor = (this.cursor + 1) % this.views.length)]; v.sun += ((seesSun(v) ? 1 : 0) - v.sun) * 0.6; }
  }
}
