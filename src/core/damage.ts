import type { Pose, Vec3 } from './types.ts';

/** Порядок деталей і шибок такий самий, як у tools/blender/car.py */
export const PARTS = ['hood', 'boot', 'bumper_f', 'bumper_r', 'mirror_l', 'mirror_r'] as const;
export const GLASS = ['front', 'fl', 'fr', 'rl', 'rr', 'back'] as const;
export const ZONES = ['front', 'rear', 'left', 'right', 'roof'] as const;
/** Фари: ліва й права, потім задні ліхтарі: лівий і правий */
export const LAMPS = [[0.58, 0.6, 2.0], [-0.58, 0.6, 2.0], [0.6, 0.74, -2.05], [-0.6, 0.74, -2.05]] as const;

export type Surface = 'stone' | 'metal' | 'wood' | 'ground' | 'debris';

/** Один дотик кузова за крок фізики. Координати світу. */
export interface Contact {
  surface: Surface;
  /** Колайдер, об який ударились */
  other: number;
  p: Vec3;
  /** Напрям усередину машини */
  n: Vec3;
  /** На скільки м/с удар змінив швидкість у точці дотику вздовж n */
  dv: number;
  /** Половина розміру плями дотику по горизонталі та вертикалі, м */
  halfW: number; halfH: number;
  /** Швидкість ковзання вздовж поверхні */
  slide: Vec3;
}

/** Вм'ятина в координатах машини: x ліворуч, y вгору від дороги, z вперед */
export interface Dent { p: Vec3; n: Vec3; halfW: number; halfH: number; radius: number; depth: number; crush: number; seed: number }
export interface Scratch { p: Vec3; n: Vec3; dir: Vec3; halfW: number; halfH: number; length: number }
export interface Spark { p: Vec3; n: Vec3; vel: Vec3; count: number }

/** 0 на місці, 1 погнута й відійшла, 2 відпала */
export type PartState = 0 | 1 | 2;
/** 0 ціла, 1 тріснула, 2 висипалася */
export type GlassState = 0 | 1 | 2;

/** Усе, що рендер має показати. Масиви подій: лише нове від минулого кадру. */
export interface DamageFrame {
  dents: Dent[]; scratches: Scratch[]; sparks: Spark[];
  parts: readonly PartState[];
  /** Де лежать відпалі деталі: положення початку координат машини, з якого деталь «вилетіла» */
  debris: readonly (Pose | null)[];
  glass: readonly GlassState[];
  lamps: readonly boolean[];
  /** Пошкодження зон 0..1 у порядку ZONES */
  zones: readonly number[];
  /** Загальний стан 0..1 */
  health: number;
}
