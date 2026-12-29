import { AUTO } from '../config/quality.ts';

/** Знижує якість, коли кадри довгі. Лише числа: приймає тривалості кадрів, віддає номер рівня. */
export class AutoQuality {
  level = 0;
  private readonly last: number;
  private skip: number; private frames: number[] = []; private time = 0;
  /** Скільки кадрів було, коли почали знижувати, і з якого рівня */
  private before: { fps: number; level: number } | null = null;
  private calm = 0; private tried = false; private fixed = false;

  constructor(levels: number, warmup = 4) { this.last = levels - 1; this.skip = warmup; }

  /** Повертає true, коли рівень змінився */
  frame(ms: number): boolean {
    if (this.fixed || ms > 400) return false;   // вкладку ховали або комп'ютер спав
    if ((this.skip -= ms / 1000) > 0) return false;
    this.frames.push(ms); this.time += ms / 1000;
    if (this.time < AUTO.window) return false;
    // найдовші 5% кадрів не рахуємо: це довантаження кварталів, від якості воно не залежить
    const f = this.frames.sort((a, b) => a - b).slice(0, Math.ceil(this.frames.length * 0.95)), fps = (1000 * f.length) / f.reduce((a, b) => a + b, 0), span = this.time;
    this.frames = []; this.time = 0;
    if (fps < AUTO.slow) {
      this.calm = 0;
      if (this.level < this.last) { this.before ??= { fps, level: this.level }; return this.go(this.level + 1); }
      if (this.before && fps < this.before.fps * AUTO.gain) { this.fixed = true; return this.go(this.before.level); }
      return false;
    }
    this.before = null;
    this.calm = fps >= AUTO.good ? this.calm + span : 0;
    if (this.level > 0 && !this.tried && this.calm > AUTO.calm) { this.tried = true; this.calm = 0; return this.go(this.level - 1); }
    return false;
  }

  private go(level: number): boolean { this.level = level; this.skip = AUTO.settle; return true; }
}
