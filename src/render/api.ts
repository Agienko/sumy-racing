import type { DamageFrame } from '../core/damage.ts';
import type { Level, Pose, Vec3 } from '../core/types.ts';

/** Межа між грою та рушієм. Гра знає лише цей файл, тому Pixi можна замінити на Three.js. */
export interface CameraState { eye: Vec3; target: Vec3; fov: number }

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
  street: string | null;
  paused: boolean;
  /** Рядки для F3; null = сховано */
  debug: string[] | null;
}

export interface RenderStats { backend: string; drawCalls: number; byPass: Record<string, number>; meshes: number; instances: number | null; width: number; height: number }

export interface QualitySettings { reflections: boolean; bloom: boolean; shadows: boolean; lod: boolean; resolution: number }

export interface GameRenderer {
  /** seesSun: чи закривають точку будинки */
  load(level: Level, seesSun: (p: Vec3) => boolean): Promise<void>;
  setQuality(q: Partial<QualitySettings>): void;
  render(state: FrameState): void;
  /** Дорого: викликати кілька разів на секунду, не щокадру */
  stats(): RenderStats;
}
