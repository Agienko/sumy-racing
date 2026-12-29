import type { DamageFrame, Dent } from '../core/damage.ts';
import type { Level, MiniMapData, Pose, Vec3 } from '../core/types.ts';

/** Межа між грою та рушієм. Гра знає лише цей файл, тому Pixi можна замінити на Three.js. */
export interface CameraState { eye: Vec3; target: Vec3; fov: number }

/** Машина потоку. pose: нуль на дорозі, ніс уздовж +z */
export interface TrafficFrame { id: number; model: number; paint: number; pose: Pose; spin: number; steer: number; braking: boolean; /** -1 праворуч, 0, 1 ліворуч, 2 аварійка */ blink: number }

/** Перехожий: ноги в (x, y, z), обличчям туди, куди дивиться yaw (0 = +z). Усі частки 0..1 */
export interface PersonFrame { id: number; figure: number; seed: number; x: number; y: number; z: number; yaw: number; /** Фаза кроку, рад */ phase: number; stride: number; leap: number; crouch: number }

export interface MenuFrame { title: string; subtitle: string | null; items: { label: string; /** Значення, яке гортають стрілками */ value: string | null }[]; selected: number; /** Чи показати підказки з керування */ keys: boolean }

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
  /** Меню поверх гри; null = їдемо */
  menu: MenuFrame | null;
  /** Грають пальцями: низ екрана зайнятий кнопками, підказки інші */
  touch: boolean;
  /** Рядки для F3; null = сховано */
  debug: string[] | null;
}

export interface RenderStats { backend: string; drawCalls: number; byPass: Record<string, number>; meshes: number; instances: number | null; width: number; height: number }

export interface QualitySettings {
  /** Частка роздільності екрана для 3D; інтерфейс завжди чіткий */
  resolution: number;
  /** Розмір відбиттів відносно екрана; 0 = без відбиттів */
  mirror: number;
  bloom: boolean;
  shadows: 'low' | 'medium' | 'high' | null;
  /** Множник відстаней, на яких видно докладні моделі */
  detail: number;
}

export interface GameRenderer {
  load(level: Level, map: MiniMapData): Promise<void>;
  /** Мишка в меню: рядок і напрям (-1 = попереднє значення, 0 = клац) */
  onMenu(pick: (i: number, dir: number) => void, hover: (i: number) => void): void;
  /** Блок міста «стовпець_рядок»: докладна земля й будинки */
  loadTile(key: string): Promise<void>;
  dropTile(key: string): void;
  setQuality(q: Partial<QualitySettings>): void;
  render(state: FrameState): void;
  /** Дорого: викликати кілька разів на секунду, не щокадру */
  stats(): RenderStats;
}
