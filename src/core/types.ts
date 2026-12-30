import type { WireData } from '../traffic/Network.ts';
import type { TerrainData } from './terrain.ts';

export interface Vec3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }
export interface Pose { p: Vec3; q: Quat }

export interface Street { name: string | null; kind: string; width: number; lanes: number; oneway: boolean; pts: [number, number][] }

/** Ділянка міста: tools/map/build.mjs + tools/blender/center.py. Метри, x на схід, z на південь. */
export interface Level {
  attribution: string;
  terrain: TerrainData;
  /** Межі їзди та межі видимого: x0, z0, x1, z1 */
  play: [number, number, number, number];
  view: [number, number, number, number];
  /** Розмір клітинки, якими малюємо будинки */
  cell: number;
  /** Розмір блоку, якими місто довантажується, і перелік блоків: стовпець, рядок від південного заходу */
  tile: number;
  tiles: [number, number][];
  /** Клітинки рельєфу, де землю задають точні трикутники блоку: береги й мости */
  special: number[];
  /** Клітинки рельєфу з отворами над сходами підземного переходу: під ними немає навіть дна */
  pits?: number[];
  /** Глибока вода: контур і рівень */
  water: { pts: [number, number][]; y: number }[];
  /** Наскільки тротуар вищий за дорогу */
  high: number;
  /** x, z, масштаб, поворот, вид, чи освітлює крону сонце */
  trees: [number, number, number, number, number, number][];
  /** x, z, напрям, вид (0 вуличний, 1 парковий, 2 «Ліхтар кохання») */
  lamps: [number, number, number, number][];
  benches: [number, number, number][];
  /** x, z, куди дивиться, номер сигналу */
  signals: [number, number, number, number][];
  /** Знаки «в'їзд заборонено» на межі зони: x, z, куди дивиться */
  signs?: [number, number, number][];
  bollards: [number, number][];
  /** x, z, напрям вулиці, ширина */
  barriers: [number, number, number, number][];
  /** Фонтан. Струмені: x, y, z сопла, висота, розліт. Каскади: x0, z0, x1, z1 підніжжя завіси й рівень води під нею */
  fountain?: { jets: [number, number, number, number, number][]; falls: [number, number, number, number, number][] } | null;
  /** Решта фонтанів: струмені кожного окремо, як у fountain */
  sprays?: [number, number, number, number, number][][];
  /** Прапори: x, y, z нижнього кута біля щогли, довжина, висота полотнища, кольори (0 державний, 1 синій) */
  flags?: [number, number, number, number, number, number][];
  /** Фонтан урівень із бруківкою («Рідкий цукор»): центр плити, поворот, пів ширини плити й решітки; струмені як у fountain */
  splash?: { x: number; z: number; turn: number; half: number; grate: number; jets: [number, number, number, number, number][] } | null;
  /** Опори контактної мережі: x, z */
  poles?: [number, number][];
  wires?: WireData;
  /** Вуличні музиканти: середина гурту, куди дивляться */
  band?: { x: number; z: number; yaw: number };
  /** Смуги руху: по них лежать сліди коліс, люки й решітки */
  lanes?: { pts: [number, number][]; junction: boolean; next: number[]; right: number }[];
  altanka: [number, number, number, number];
  streets: Street[];
  lightScale: number;
  probe: { w: number; h: number; scale: number; x0: number; z0: number; size: number };
  toSun: [number, number, number];
}

/** Мінікарта: tools/map/minimap.mjs. Контури = x, z, x, z... */
export interface MiniMapData { walks: { name: string | null; pts: [number, number][] }[]; houses: number[][]; water: number[][]; reach?: ReachData }

/** Куди машина не доїде: tools/map/reach.mjs. Клітинки по 1 м від (x, z), рядок за рядком; runs = довжини проміжків, спершу доступний */
export interface ReachData { x: number; z: number; w: number; h: number; runs: number[] }

/** Стіна: x0, z0, x1, z1, низ, верх. Висоти абсолютні, з рельєфом */
export type Wall = [number, number, number, number, number, number];

/** Фізика одного блоку */
export interface TileData {
  /** Південно-західний кут */
  x: number; z: number;
  walls: Wall[]; rails: Wall[];
  /** Усе, що вище за дорогу: x на схід і y на північ від кута, см. Висоту дає рельєф */
  land: { v: number[]; i: number[] };
  /** Бордюри: x0, z0, x1, z1, висота дороги на кінцях */
  kerbs: Wall[];
  /** Точна земля біля води й на мостах */
  solid: { v: number[]; i: number[] };
}

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const approach = (v: number, target: number, step: number): number => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

export function rotate(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx };
}

export function mul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export const axisAngle = (x: number, y: number, z: number, a: number): Quat => {
  const s = Math.sin(a / 2);
  return { x: x * s, y: y * s, z: z * s, w: Math.cos(a / 2) };
};

/** Плавний перехід між двома кроками фізики */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const s = a.q.x * b.q.x + a.q.y * b.q.y + a.q.z * b.q.z + a.q.w * b.q.w < 0 ? -1 : 1;
  const x = lerp(a.q.x, b.q.x * s, t), y = lerp(a.q.y, b.q.y * s, t), z = lerp(a.q.z, b.q.z * s, t), w = lerp(a.q.w, b.q.w * s, t);
  const l = 1 / Math.hypot(x, y, z, w);
  return { p: { x: lerp(a.p.x, b.p.x, t), y: lerp(a.p.y, b.p.y, t), z: lerp(a.p.z, b.p.z, t) }, q: { x: x * l, y: y * l, z: z * l, w: w * l } };
}
