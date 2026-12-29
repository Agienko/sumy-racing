import { TOUCH } from '../config/touch.ts';
import { clamp } from '../core/types.ts';

/** Положення пальця на кермі (-1 лівий край, 1 правий) -> кермо машини: 1 ліворуч, -1 праворуч */
export function steerAt(x: number): number {
  const a = (Math.min(1, Math.abs(x)) - TOUCH.dead) / (1 - TOUCH.dead);
  return a <= 0 ? 0 : -Math.sign(x) * a ** TOUCH.curve;
}

const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const HTML = `
<div class="wheel" data-wheel role="slider" aria-label="Кермо"><i>${icon('M15 5l-7 7 7 7')}</i><i>${icon('M9 5l7 7-7 7')}</i><b></b></div>
<div class="pedals">
  <button data-hold="Space" class="hand" aria-label="Ручне гальмо">Ручник</button>
  <button data-hold="KeyS" class="brake" aria-label="Гальмо і задній хід">Гальмо</button>
  <button data-hold="KeyW" class="gas" aria-label="Газ">Газ</button>
</div>
<div class="tools">
  <button data-tap="KeyR" aria-label="Повернутися на дорогу">${icon('M4 5v5h5M4.6 10a8 8 0 1 1-.4 4')}</button>
  <button data-tap="KeyC" aria-label="Змінити камеру">${icon('M3 8h4l2-3h6l2 3h4v11H3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6')}</button>
  <button data-tap="Escape" aria-label="Пауза">${icon('M8 5v14M16 5v14')}</button>
</div>`;

/** Екранні кнопки для телефона: натискають ті самі клавіші, що й клавіатура, а кермо плавне. Кожен палець діє окремо. */
export class Touch {
  /** Чи грають пальцями: видно з пристрою або з першого дотику; натиснута клавіша вимикає */
  on = matchMedia('(pointer: coarse)').matches;
  steer = 0;
  private readonly root = document.createElement('div');
  private readonly wheel: HTMLElement; private readonly knob: HTMLElement;
  private readonly holds: HTMLElement[];
  private wheelFinger: number | null = null;
  /** Палець -> педаль під ним */
  private readonly fingers = new Map<number, HTMLElement | null>();
  private readonly hold: (code: string, on: boolean) => void;

  constructor(hold: (code: string, on: boolean) => void, tap: (code: string) => void) {
    this.hold = hold;
    this.root.id = 'touch'; this.root.hidden = true; this.root.innerHTML = HTML;
    this.wheel = this.root.querySelector('[data-wheel]')!; this.knob = this.wheel.querySelector('b')!;
    this.holds = [...this.root.querySelectorAll<HTMLElement>('[data-hold]')];
    document.body.appendChild(this.root);
    // коли палець відпустили: інакше підказки меню перебудувалися б посеред дотику
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') this.on = true; }, true);
    window.addEventListener('keydown', () => { this.on = false; });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('pointerdown', (e) => {
      const el = e.target as HTMLElement, button = el.closest<HTMLElement>('[data-tap]');
      e.preventDefault();
      if (button) tap(button.dataset.tap!);
      else if (el.closest('[data-wheel]')) { if (this.wheelFinger === null) { this.wheelFinger = e.pointerId; this.turn(e.clientX); } }
      else if (el.closest('.pedals')) this.press(e.pointerId, el.closest<HTMLElement>('[data-hold]'));
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.wheelFinger) this.turn(e.clientX);
      // палець можна перетягнути з газу на гальмо, не відриваючи
      else if (this.fingers.has(e.pointerId)) this.press(e.pointerId, document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-hold]') ?? null);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId === this.wheelFinger) this.straight();
      else if (this.fingers.has(e.pointerId)) { this.press(e.pointerId, null); this.fingers.delete(e.pointerId); }
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('blur', () => this.release());
  }

  /** Показати під час їзди, сховати в меню */
  show(driving: boolean): void {
    const hidden = !this.on || !driving;
    if (hidden === this.root.hidden) return;
    this.root.hidden = hidden;
    this.release();
  }

  /** На весь екран і боком, де браузер дозволяє (iPhone не дозволяє). Викликати з обробника дотику. */
  fullscreen(): void {
    if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
    const turn = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => turn?.lock?.('landscape')).catch(() => { /* граємо як є */ });
  }

  private press(finger: number, el: HTMLElement | null): void {
    if (this.fingers.has(finger) && this.fingers.get(finger) === el) return;
    this.fingers.set(finger, el);
    this.sync();
  }

  private sync(): void {
    const held = new Set(this.fingers.values());
    for (const h of this.holds) { const on = held.has(h); if (on !== h.classList.contains('on')) { h.classList.toggle('on', on); this.hold(h.dataset.hold!, on); } }
  }

  private turn(x: number): void {
    const r = this.wheel.getBoundingClientRect(), reach = (r.width - this.knob.offsetWidth) / 2, at = clamp((x - r.left - r.width / 2) / reach, -1, 1);
    this.steer = steerAt(at);
    this.wheel.classList.add('on');
    this.knob.style.transform = `translateX(${at * reach}px)`;
  }

  private straight(): void { this.wheelFinger = null; this.steer = 0; this.wheel.classList.remove('on'); this.knob.style.transform = ''; }

  private release(): void { this.straight(); this.fingers.clear(); this.sync(); }
}
