import { MODELS, PARKED } from '../config/traffic.ts';
import type { Terrain } from '../core/terrain.ts';
import { basis } from './Traffic.ts';
import type { Box, TrafficCar } from './Traffic.ts';

/** Робить tools/map/parking.mjs: x, z, напрям носа, модель, колір, біти коліс на тротуарі (переднє ліве, переднє праве, заднє ліве, заднє праве) */
export interface ParkedData { cars: [number, number, number, number, number, number][] }

/** Номери припаркованих не перетинаються з номерами потоку */
const FIRST = 1e6, CELL = 24;

/** Машини, що стоять. Доки їх ніхто не зачепив, це лише місце на карті; зачеплена стає звичайною розбитою машиною потоку. */
export class Parked {
  readonly cars: readonly TrafficCar[];
  /** Зростає, коли хтось зник або повернувся: рендеру треба перемалювати */
  version = 0;
  private readonly grid = new Map<string, TrafficCar[]>();
  /** Кого зачепили чи прибрали; повертаються, коли гравець далеко */
  private readonly gone = new Set<TrafficCar>();
  private time = 0;

  constructor(data: ParkedData, terrain: Terrain, high: number) {
    this.cars = data.cars.map(([x, z, yaw, model, paint, up], i) => {
      const m = MODELS[model], ux = Math.sin(yaw), uz = Math.cos(yaw);
      const y = (k: number) => { const f = k < 2 ? m.front : m.rear, s = k % 2 ? -m.track : m.track, wx = x + ux * f + uz * s, wz = z + uz * f - ux * s; return terrain.height(wx, wz) + (up & (1 << k) ? high : 0); };
      const [a, b, c, d] = [y(0), y(1), y(2), y(3)], front = (a + b) / 2, rear = (c + d) / 2, l = m.front - m.rear, t = -m.rear / l;
      const pose = { p: { x, y: rear + (front - rear) * t, z }, q: basis({ x: ux * l, y: front - rear, z: uz * l }, { x: uz * 2 * m.track, y: (a + c - b - d) / 2, z: -ux * 2 * m.track }) };
      const car: TrafficCar = {
        id: FIRST + i, model, paint, mode: 'parked', path: -1, s: 0, prev: -1, trail: [], rear: null, hook: null, lastHook: null, plan: [], off: 0, goal: 0, slope: 0, turn: 40, curve: 0, temper: 1, wait: 0, stuck: 0, held: false, block: null,
        accel: 0, steer: 0, spin: 0, pose, last: pose, from: null, ease: 0, hitTime: 0, hitPower: 0, x, z, ux, uz, hl: m.length / 2, hw: m.width / 2, v: 0,
      };
      const k = key(x, z), list = this.grid.get(k); if (list) list.push(car); else this.grid.set(k, [car]);
      return car;
    });
  }

  /** Хто стоїть ближче за r */
  near(x: number, z: number, r: number, out: TrafficCar[] = []): TrafficCar[] {
    out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const c of this.grid.get(`${i},${j}`) ?? []) if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r && !this.gone.has(c)) out.push(c);
    return out;
  }

  /** Машину зрушили: місце порожнє. Повертає копію, якою далі керує фізика */
  take(c: TrafficCar): TrafficCar { this.gone.add(c); this.version++; return { ...c, mode: 'wreck', empty: true }; }

  /** Прибрати тих, хто заважає поставити гравця */
  clear(x: number, z: number, r: number): void { for (const c of this.near(x, z, r)) { this.gone.add(c); this.version++; } }

  /** Повертає машини на місця, коли гравець далеко, а сама зачеплена вже зникла */
  step(dt: number, player: Box, wrecks: readonly Box[]): void {
    if ((this.time -= dt) > 0) return;
    this.time = 1;
    for (const c of this.gone) if (Math.hypot(c.x - player.x, c.z - player.z) > PARKED.back && !wrecks.some((w) => (w as TrafficCar).id === c.id || Math.hypot(w.x - c.x, w.z - c.z) < 7)) { this.gone.delete(c); this.version++; }
  }
}
const key = (x: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
