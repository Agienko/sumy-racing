import type { QualitySettings } from '../render/api.ts';

/** Рівні якості від найкращого. Останній вмикає лише автоматика, коли й «низької» забагато. */
export const QUALITY: readonly { name: string; set: QualitySettings }[] = [
  /** resolution: частка роздільності екрана; mirror: розмір відбиттів; shadows: розмір карти тіней; detail: множник відстаней, на яких видно докладні моделі */
  { name: 'висока', set: { resolution: 1, mirror: 0.5, bloom: true, shadows: 'high', detail: 1 } },
  { name: 'середня', set: { resolution: 0.8, mirror: 0.35, bloom: true, shadows: 'medium', detail: 0.8 } },
  { name: 'низька', set: { resolution: 0.65, mirror: 0, bloom: false, shadows: 'low', detail: 0.6 } },
  { name: 'найнижча', set: { resolution: 0.5, mirror: 0, bloom: false, shadows: null, detail: 0.45 } },
];

/** Автоматична якість. Секунди та кадри за секунду. */
export const AUTO = {
  /** Повільніше за це: знижуємо. */
  slow: 50,
  /** Швидше за це протягом calm секунд: один раз пробуємо повернути рівень вище. */
  good: 57, calm: 45,
  /** Скільки міряємо перед рішенням і скільки не міряємо після зміни, поки рушій перебудовується. */
  window: 2.5, settle: 1.5,
  /** Якщо найнижчий рівень не дав хоча б стільки, справа не у відеокарті: повертаємо, як було. */
  gain: 1.1,
} as const;
