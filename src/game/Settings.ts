import { clamp } from '../core/types.ts';

/** auto або номер рівня з config/quality.ts */
export type QualityChoice = 'auto' | 0 | 1 | 2;
const KEY = 'sumy-settings', CHOICES: readonly QualityChoice[] = ['auto', 0, 1, 2];

/** Налаштування гравця. Живуть у браузері між запусками. */
export class Settings {
  quality: QualityChoice = 'auto';
  /** 0..10 */
  volume = 7;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
      if (CHOICES.includes(s.quality as QualityChoice)) this.quality = s.quality!;
      if (typeof s.volume === 'number' && Number.isFinite(s.volume)) this.volume = clamp(Math.round(s.volume), 0, 10);
    } catch { /* сховище заборонене або зіпсоване: лишаються звичайні значення */ }
  }

  turnQuality(dir: number): void { this.quality = CHOICES[(CHOICES.indexOf(this.quality) + dir + CHOICES.length) % CHOICES.length]; this.save(); }
  turnVolume(dir: number): void { this.volume = clamp(this.volume + dir, 0, 10); this.save(); }

  private save(): void { try { localStorage.setItem(KEY, JSON.stringify({ quality: this.quality, volume: this.volume })); } catch { /* без сховища діє до закриття */ } }
}
