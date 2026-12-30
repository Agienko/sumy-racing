/** Рух машин. Метри, секунди, кілограми. */
export const TRAFFIC = {
  /** Скільки машин тримати довкола гравця. */
  count: 26,
  /** З'являються не ближче за near поза кадром або за inView у кадрі; зникають далі за far. */
  near: 95, inView: 160, far: 260,
  /** Рідше за це (с) пробуємо додати нову машину. */
  spawnEvery: 0.25,

  /** Розгін, звичне гальмування та межа екстреного, м/с². */
  accel: 1.7, brake: 2.4, maxBrake: 8,
  /** Дистанція: s0 метрів на місці й headway секунд на ходу. */
  gap: 2.4, headway: 1.35,
  /** Скільки місця лишати перед розбитою чи нерухомою машиною, щоб її об'їхати. */
  gapToWreck: 9,
  /** Менша дистанція, якщо гравець щойно спинився й ще незрозуміло, чи надовго. */
  gapToPlayer: 4.5,
  /** Бокове прискорення в поворотах, м/с²: менше = повільніше повертають. */
  corner: 2.2,
  /** Водії різні: частка дозволеної швидкості. */
  temper: [0.78, 1.0] as const,

  /** Світлофори. На карті є лише їхні місця, час вигаданий. */
  signals: { green: 11, amber: 3, clear: 1.5, redAmber: 1.2 },

  /** Нерухому машину помічають за lookAhead м, думають bypassAfter с і об'їжджають не швидше за bypassSpeed. */
  lookAhead: 42, bypassAfter: 0.7, bypassSpeed: 7,
  /** Просвіт між бортами під час об'їзду, м, і бокове прискорення при перестроюванні, м/с². */
  bypassGap: 0.9, sideways: 1.6,
  /** Стоїть довше за це, с: погоджується протиснутися крутішою дугою. */
  squeezeAfter: 8,
  /** Найбільший зсув при об'їзді зустрічною та на вузькій односторонній. */
  bypassShift: 4.2, bypassNarrow: 2.4,

  /** Ближче за це машина має справжнє тіло у фізиці. */
  bodyNear: 45, bodyFar: 60,
  /** Поштовх, від якого водій втрачає керування, м/с, і поштовх, після якого вже не їде далі. */
  knock: 0.7, wreckAt: 3.5,
  /** Скільки стоїть з аварійкою після легкого удару. */
  recoverAfter: 3,
  /** Більше розбитих машин не тримаємо: найстаріша зникає, коли її не видно. */
  maxWrecks: 6,
} as const;

/** Припарковані машини. Де вони стоять, рахує tools/map/parking.mjs. */
export const PARKED = {
  /** Ближче за це машина має тіло у фізиці; за крок з'являється не більше perStep нових тіл. */
  bodyNear: 34, bodyFar: 42, perStep: 4,
  /** Від такого поштовху (м/с) чи зсуву (м) машина вже не «припаркована», а зачеплена. */
  nudge: 0.12, moved: 0.02,
  /** Скільки зачеплених тримати водночас: далі зникає найдальша. */
  loose: 26,
  /** Докладні ближче за near, спрощені до far, м (множиться на якість); скільки кожної моделі водночас. */
  near: 45, far: 190, roomNear: 48, roomFar: 150,
  /** Зачеплена машина знову стоїть на місці, коли гравець далі за це, м. */
  back: 270,
} as const;

/** Розміри мають збігатися з tools/blender/traffic.py. z вперед, від середини машини. */
export interface TrafficModel {
  name: string; length: number; width: number; height: number; mass: number; front: number; rear: number; track: number; radius: number;
  /** Частка в потоці, разом 1 */
  share: number;
  /** Власні кольори замість PAINTS */
  paints?: readonly number[];
  /** Де їздить: main лише більшими вулицями, wire лише там, де на карті є контактна мережа. Не вказано = всюди */
  route?: 'main' | 'wire';
}
/** Легкові вигадані; маршрутка схожа на Богдан, тролейбус у біло-синіх кольорах. */
export const MODELS: readonly TrafficModel[] = [
  { name: 'hatch', length: 3.9, width: 1.72, height: 1.5, mass: 1100, front: 1.2, rear: -1.22, track: 0.74, radius: 0.31, share: 0.24 },
  { name: 'sedan', length: 4.5, width: 1.78, height: 1.44, mass: 1350, front: 1.38, rear: -1.34, track: 0.77, radius: 0.32, share: 0.27 },
  { name: 'suv', length: 4.4, width: 1.86, height: 1.7, mass: 1650, front: 1.34, rear: -1.32, track: 0.8, radius: 0.36, share: 0.16 },
  { name: 'van', length: 5.6, width: 2.0, height: 2.45, mass: 2300, front: 1.85, rear: -1.75, track: 0.86, radius: 0.35, share: 0.08 },
  { name: 'bohdan', length: 7.2, width: 2.38, height: 2.7, mass: 5500, front: 2.05, rear: -1.8, track: 0.99, radius: 0.39, share: 0.16, paints: [0xf2b400, 0xf2b400, 0xeda31a], route: 'main' },
  { name: 'trolley', length: 12, width: 2.5, height: 3.05, mass: 10000, front: 3.3, rear: -2.7, track: 1.03, radius: 0.48, share: 0.09, paints: [0x2f66a8, 0x2a5590], route: 'wire' },
];

/** Кольори кузова: у місті більшість сірих, білих і чорних */
export const PAINTS = [0xd9dad8, 0xd9dad8, 0x8f9498, 0x8f9498, 0x2a2d31, 0x2a2d31, 0x4a5058, 0x223a5e, 0x6b1f1f, 0x35503f, 0xb9a98a, 0x1f5f73] as const;
