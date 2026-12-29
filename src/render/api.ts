import type { DamageFrame, Dent } from '../core/damage.ts';
import type { Level, Pose, Vec3 } from '../core/types.ts';

/** Межа між грою та рушієм. Гра знає лише цей файл, тому Pixi можна замінити на Three.js. */
export interface CameraState { eye: Vec3; target: Vec3; fov: number }

/** Машина потоку. pose: нуль на дорозі, ніс уздовж +z */
export interface TrafficFrame { id: number; model: number; paint: number; pose: Pose; spin: number; steer: number; braking: boolean; /** -1 праворуч, 0, 1 ліворуч, 2 аварійка */ blink: number }

/** Перехожий: ноги в (x, y, z), обличчям туди, куди дивиться yaw (0 = +z). Усі частки 0..1 */
export interface PersonFrame { id: number; figure: number; seed: number; x: number; y: number; z: number; yaw: number; /** Фаза кроку, рад */ phase: number; stride: number; leap: number; crouch: number }

export interface FrameState {
  dt: number;
  camera: CameraState;
  cabin: boolean;
  car: Pose;
  wheels: readonly Pose[];
  /** Кут передніх коліс, рад */
  steer: number;
  braking: boolean;
  speedKmh: number;
  damage: DamageFrame;
  traffic: readonly TrafficFrame[];
  people: readonly PersonFrame[];
  /** Нові вм'ятини на машинах потоку */
  trafficDents: readonly { id: number; dent: Dent }[];
  /** Стан світлофорів: 0 червоний, 1 червоний із жовтим, 2 зелений, 3 жовтий */
  signals: readonly number[];
  street: string | null;
  paused: boolean;
  /** Рядки для F3; null = сховано */
  debug: string[] | null;
}

export interface RenderStats { backend: string; drawCalls: number; byPass: Record<string, number>; meshes: number; instances: number | null; width: number; height: number }

export interface QualitySettings { reflections: boolean; bloom: boolean; shadows: boolean; lod: boolean; resolution: number }

export interface GameRenderer {
  load(level: Level): Promise<void>;
  /** Блок міста «стовпець_рядок»: докладна земля й будинки */
  loadTile(key: string): Promise<void>;
  dropTile(key: string): void;
  setQuality(q: Partial<QualitySettings>): void;
  render(state: FrameState): void;
  /** Дорого: викликати кілька разів на секунду, не щокадру */
  stats(): RenderStats;
}
