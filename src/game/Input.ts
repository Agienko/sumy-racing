import type { DriveInput } from '../physics/Vehicle.ts';

/** Клавіатура за фізичними клавішами, тож українська розкладка не заважає */
export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();

  constructor() {
    const used = /^(Key[WASDCR]|Arrow\w+|Space|F3|Escape|Enter|NumpadEnter)$/;
    window.addEventListener('keydown', (e) => {
      if (used.test(e.code) && !e.metaKey && !e.ctrlKey) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.pressed.add(e.code); }
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  private axis(plus: string[], minus: string[]): number {
    const has = (k: string[]) => (k.some((c) => this.down.has(c)) ? 1 : 0);
    return has(plus) - has(minus);
  }

  drive(): DriveInput {
    return { throttle: this.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), steer: this.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), handbrake: this.down.has('Space') };
  }

  /** Забути натискання, наприклад після паузи */
  clear(): void { this.pressed.clear(); }

  /** Клавіші меню: напрям угору-вниз, ліворуч-праворуч, вибір */
  menu(): { move: number; turn: number; pick: boolean } {
    const t = (...k: string[]) => (k.filter((c) => this.take(c)).length ? 1 : 0);
    return { move: t('ArrowDown', 'KeyS') - t('ArrowUp', 'KeyW'), turn: t('ArrowRight', 'KeyD') - t('ArrowLeft', 'KeyA'), pick: t('Enter', 'NumpadEnter', 'Space') > 0 };
  }

  /** true один раз на натискання */
  take(code: string): boolean { return this.pressed.delete(code); }
}
