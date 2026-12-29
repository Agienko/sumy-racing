import { Sound } from './Sound.ts';
import type { SoundFrame } from './Sound.ts';

/** Браузер дозволяє звук лише після натискання. До того мовчимо; на схованій вкладці звук спиняємо. */
export class Speaker {
  private ctx: AudioContext | null = null; sound: Sound | null = null; private volume = 7;

  constructor() {
    const on = ['keydown', 'pointerdown', 'pointerup', 'touchend'];   // дотик дає дозвіл, лише коли палець відпустили
    const wake = () => {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // Esc і службові клавіші дозволу не дають
      if (!this.ctx) { try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.sound = new Sound(this.ctx); this.sound.setVolume(this.volume); } catch (e) { console.warn('Звуку не буде:', e); for (const n of on) window.removeEventListener(n, wake); return; } }
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
    };
    for (const n of on) window.addEventListener(n, wake);
    document.addEventListener('visibilitychange', () => { if (this.ctx) void (document.hidden ? this.ctx.suspend() : this.ctx.resume()); });
  }

  setVolume(v: number): void { this.volume = v; this.sound?.setVolume(v); }
  update(f: SoundFrame): void { if (this.ctx?.state === 'running') this.sound!.update(f); }
}
