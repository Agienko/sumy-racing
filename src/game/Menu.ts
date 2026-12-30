import type { MenuFrame } from '../render/api.ts';
import { QUALITY } from '../config/quality.ts';
import type { Settings } from './Settings.ts';

type Screen = 'start' | 'pause' | 'settings' | 'map';
interface Item { label: string; value?: string; run(dir: number): void }

/** Меню без рендера: які рядки показати й що робить кожен */
export class Menu {
  screen: Screen | null = 'start';
  /** Звідки відкрили налаштування чи карту; null = просто з їзди */
  private from: Screen | null = 'start'; private at = 0;
  private readonly settings: Settings; private readonly level: () => number;
  /** Викликається після кожної зміни налаштувань */
  private readonly changed: () => void;

  constructor(settings: Settings, level: () => number, changed: () => void) { this.settings = settings; this.level = level; this.changed = changed; }

  /** Чи стоїть світ: на стартовому екрані місто живе далі */
  get frozen(): boolean { return this.screen === 'pause' || ((this.screen === 'settings' || this.screen === 'map') && this.from !== 'start'); }

  show(screen: Screen | null): void { if (screen === 'settings' || screen === 'map') this.from = this.screen; this.screen = screen; this.at = 0; }

  /** Esc: крок назад; зі стартового екрана виходу немає */
  back(): void {
    if (this.screen === 'settings' || this.screen === 'map') { this.at = this.screen === 'map' ? 1 : 2; this.screen = this.from; }
    else if (this.screen === 'pause') this.show(null);
    else if (!this.screen) this.show('pause');
  }

  /** M: карта з будь-якого екрана, ще раз = назад */
  toggleMap(): void { if (this.screen === 'map') this.back(); else if (this.screen !== 'settings') this.show('map'); }

  private items(): Item[] {
    const s = this.settings;
    if (this.screen === 'settings') return [
      { label: 'Якість', value: s.quality === 'auto' ? `авто (зараз ${QUALITY[this.level()].name})` : QUALITY[s.quality].name, run: (d) => { s.turnQuality(d || 1); this.changed(); } },
      { label: 'Гучність', value: s.volume ? `${s.volume * 10}%` : 'без звуку', run: (d) => { s.turnVolume(d || (s.volume === 10 ? -10 : 1)); this.changed(); } },
      { label: 'Розмиття на швидкості', value: s.blur ? 'увімкнено' : 'вимкнено', run: () => { s.turnBlur(); this.changed(); } },
      { label: 'Назад', run: () => this.back() },
    ];
    if (this.screen === 'map') return [{ label: 'Назад', run: () => this.back() }];
    return [{ label: this.screen === 'start' ? 'Їхати' : 'Їхати далі', run: () => this.show(null) }, { label: 'Карта', run: () => this.show('map') }, { label: 'Налаштування', run: () => this.show('settings') }];
  }

  move(dir: number): void { const n = this.items().length; this.at = (this.at + dir + n) % n; }
  hover(i: number): void { if (this.screen && i < this.items().length) this.at = i; }
  /** dir: 0 = Enter чи клац, -1 і 1 = стрілки: ними змінюють лише значення */
  pick(dir: number, i = this.at): void { const it = this.screen ? this.items()[i] : undefined; if (it && (it.value !== undefined || dir === 0)) { this.at = i; it.run(dir); } }

  frame(): MenuFrame | null {
    if (!this.screen) return null;
    return { title: { start: 'Суми', pause: 'Пауза', settings: 'Налаштування', map: 'Карта' }[this.screen], subtitle: this.screen === 'start' ? 'вільна їзда' : null, items: this.items().map(({ label, value }) => ({ label, value: value ?? null })), selected: this.at, keys: this.screen === 'start' || this.screen === 'pause', map: this.screen === 'map' };
  }
}
