import { BAND } from '../config/band.ts';
import { PARTS, SONGS } from './score.ts';
import type { Part, Song } from './score.ts';

/** Місце, куди людина йде навпростець: музикант до свого інструмента, слухач у півколо */
export interface Goal { x: number; z: number; yaw: number; /** Чиє місце: 0..3 = музикант, -1 = слухач */ role: number }
export interface Stage { x: number; z: number; yaw: number }

/** Точка відносно гурту -> світ. x = ліворуч, z = вперед */
export const onStage = (s: Stage, x: number, z: number): { x: number; z: number } => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return { x: s.x + x * c + z * n, z: s.z - x * n + z * c }; };

/** Розклад гурту: пісня, перепочинок, наступна пісня. Час іде, навіть коли гравець далеко. */
export class Band {
  readonly stage: Stage; readonly homes: Goal[]; readonly spots: Goal[];
  /** Номер виступу, що триває, і секунди від його початку */
  show = 0; clock = 0;
  /** Хто зараз біля інструмента: інші мовчать */
  readonly on: boolean[] = PARTS.map(() => false);
  crowd = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    this.homes = BAND.members.map((m) => ({ ...onStage(stage, m.x, m.z), yaw: stage.yaw + m.turn, role: PARTS.indexOf(m.part) }));
    this.spots = BAND.rows.flatMap(([r, n, wide], k) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * 2 * wide + (k % 2 ? 0.06 : -0.04), q = r + (((i * 7 + k * 3) % 5) - 2) * 0.09; return { ...onStage(stage, Math.sin(a) * q, Math.cos(a) * q), yaw: stage.yaw + a + Math.PI, role: -1 }; }));
  }

  get song(): Song { return SONGS[this.show % SONGS.length]; }
  get playing(): boolean { return this.clock < this.song.len; }
  /** Секунди від кінця пісні; від'ємні, поки вона грає */
  get after(): number { return this.clock - this.song.len; }
  has(part: Part): boolean { return this.on[PARTS.indexOf(part)]; }

  step(dt: number): void { this.clock += dt; if (this.after > BAND.rest) { this.clock = 0; this.show++; } }
}
