import type { Level, Pose, Vec3 } from '../core/types.ts';

/** Межа між грою та рушієм. Гра знає лише цей файл, тому Pixi можна замінити на Three.js. */
export interface CameraState { eye: Vec3; target: Vec3; fov: number }

export interface PedView { x: number; y: number; z: number; yaw: number; /** м/с; 0 = стоїть */ speed: number; /** 0..1, скільки сонця бачить */ sun: number }

export interface FrameState {
  dt: number;
  camera: CameraState;
  cabin: boolean;
  car: Pose;
  carSun: number;
  wheels: readonly Pose[];
  braking: boolean;
  speedKmh: number;
  peds: readonly PedView[];
  crates: readonly Pose[];
  /** Рядки для F3; null = сховано */
  debug: string[] | null;
}

export interface RenderStats { backend: string; drawCalls: number; byPass: Record<string, number>; meshes: number; instances: number | null; width: number; height: number }

export interface QualitySettings { reflections: boolean; bloom: boolean; shadows: boolean; lod: boolean; resolution: number }

export interface GameRenderer {
  load(level: Level, pedCount: number, crateCount: number): Promise<void>;
  setQuality(q: Partial<QualitySettings>): void;
  render(state: FrameState): void;
  /** Дорого: викликати кілька разів на секунду, не щокадру */
  stats(): RenderStats;
}
