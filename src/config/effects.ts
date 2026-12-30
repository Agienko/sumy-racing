/** Ефекти поверх готової картинки. Які з них працюють на якому рівні якості, задає quality.ts. */
export const EFFECTS = {
  /** Затінення в кутах і під предметами. radius: як далеко шукати сусідні поверхні, м; fade: де воно зникає вдалині, м. */
  occlusion: { radius: 0.7, maxDistance: 0.6, intensity: 0.85, power: 1.3, bias: 0.04, samples: 12, fade: [35, 70] as [number, number] },
  /** Розмиття від руху. shutter: витримка, с; from і full: швидкість, з якої починається і з якої повне, км/год; longest: найдовший слід, пікселі. */
  blur: { shutter: 0.008, from: 35, full: 90, samples: 8, longest: 28 },
} as const;
