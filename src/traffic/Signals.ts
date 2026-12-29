import { TRAFFIC as T } from '../config/traffic.ts';
import type { TrafficData } from './Network.ts';

/** 0 червоний, 1 червоний із жовтим, 2 зелений, 3 жовтий */
export type Light = 0 | 1 | 2 | 3;

/** Світлофори: фази перехрестя йдуть по колу, між ними всім червоний */
export class Signals {
  readonly state: Light[];
  private time = 0;
  private readonly groups: number[][][];
  constructor(data: TrafficData) { this.groups = data.groups; this.state = new Array<Light>(data.signals).fill(0); }

  /** Скільки ще секунд сигнал лишатиметься червоним; 0, якщо він не червоний */
  redFor(sig: number): number {
    if (this.state[sig] !== 0) return 0;
    const { green, amber, clear, redAmber } = T.signals, slot = green + amber + clear;
    for (let g = 0; g < this.groups.length; g++) { const k = this.groups[g].findIndex((p) => p.includes(sig)); if (k >= 0) { const all = slot * this.groups[g].length; return all - ((this.time + g * 5 - k * slot + all * 2) % all) - redAmber; } }
    return 0;
  }

  update(time: number): void {
    const { green, amber, clear, redAmber } = T.signals, slot = green + amber + clear;
    this.time = time;
    this.groups.forEach((phases, g) => {
      const t = (time + g * 5) % (slot * phases.length);
      phases.forEach((sigs, k) => {
        const u = (t - k * slot + slot * phases.length) % (slot * phases.length), light: Light = u < green ? 2 : u < green + amber ? 3 : u > slot * phases.length - redAmber ? 1 : 0;
        for (const s of sigs) this.state[s] = light;
      });
    });
  }
}
