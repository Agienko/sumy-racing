import type { Hook } from '../traffic/Overhead.ts';
import type { DamageFrame, Dent } from '../core/damage.ts';
import type { Part } from '../band/score.ts';
import type { Level, MiniMapData, Pose, Vec3 } from '../core/types.ts';

/** Межа між грою та рушієм. Гра знає лише цей файл, тому Pixi можна замінити на Three.js. */
export interface CameraState { eye: Vec3; target: Vec3; fov: number }

/** Машина потоку. pose: нуль на дорозі, ніс уздовж +z */
export interface TrafficFrame { id: number; model: number; paint: number; pose: Pose; spin: number; steer: number; braking: boolean; /** -1 праворуч, 0, 1 ліворуч, 2 аварійка */ blink: number; /** Без водія: вогні погашені */ dark?: boolean; /** Лише тролейбус: де штанги торкаються дротів; null = опущені */ hook?: Hook | null }

/** Рухи понад звичну ходу: музиканти й слухачі. Метри від ніг людини: x = ліворуч, z = вперед */
export interface Act {
  /** Де долоні; null = рука рухається сама */
  left: Vec3 | null; right: Vec3 | null;
  /** Кінчики барабанних паличок */
  tips?: [Vec3, Vec3];
  /** Сидить 0..1; кивок і нахил уперед, рад; зсув убік на метр зросту; пружинить коліньми 0..1 */
  sit: number; nod: number; lean: number; sway: number; bounce: number;
}

/** Перехожий: ноги в (x, y, z), обличчям туди, куди дивиться yaw (0 = +z). Усі частки 0..1 */
export interface PersonFrame { id: number; figure: number; seed: number; x: number; y: number; z: number; yaw: number; /** Фаза кроку, рад */ phase: number; stride: number; leap: number; crouch: number; act?: Act; /** Музикант зі своїм інструментом */ gear?: Part }

export interface MenuFrame { title: string; subtitle: string | null; items: { label: string; /** Значення, яке гортають стрілками */ value: string | null }[]; selected: number; /** Чи показати підказки з керування */ keys: boolean; /** Замість рядків карта на весь екран; її кнопка «Назад» = рядок 0 */ map: boolean }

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
  /** Припарковані, яких ніхто не чіпав: near дає тих, хто ближче за r; version змінюється, коли хтось зник або повернувся */
  parked: { version: number; near(x: number, z: number, r: number): readonly { model: number; paint: number; pose: Pose }[] };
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
  /** Докуди видно рухомі тіні, м */
  shadowReach: number;
  /** Найм'якіший край тіней */
  softShadows: boolean;
  /** Затінення в кутах і під предметами */
  occlusion: boolean;
  /** Чи дозволене розмиття від руху; вмикає його гравець */
  blur: boolean;
  /** Множник відстаней, на яких видно докладні моделі */
  detail: number;
  /** Частка травинок довкола гравця; 0 = лише малюнок трави */
  grass: number;
}

export interface GameRenderer {
  load(level: Level, map: MiniMapData): Promise<void>;
  /** Мишка в меню: рядок і напрям (-1 = попереднє значення, 0 = клац) */
  onMenu(pick: (i: number, dir: number) => void, hover: (i: number) => void): void;
  /** Блок міста «стовпець_рядок»: докладна земля й будинки */
  loadTile(key: string): Promise<void>;
  dropTile(key: string): void;
  setQuality(q: Partial<QualitySettings>): void;
  /** Розмиття на швидкості: вимикач гравця */
  setBlur(on: boolean): void;
  render(state: FrameState): void;
  /** Дорого: викликати кілька разів на секунду, не щокадру */
  stats(): RenderStats;
}
