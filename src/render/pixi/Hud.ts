import { Container, Graphics, Text } from 'pixi.js';
import type { FrameState } from '../api.ts';

const FONT = 'system-ui, sans-serif', SHADOW = { color: 0x000000, alpha: 0.6, blur: 4, distance: 1 } as const;
const KEYS = [['W A S D, стрілки', 'їхати й повертати'], ['Пробіл', 'ручне гальмо'], ['C', 'камера: позаду або з салону'], ['R', 'повернутися на дорогу'], ['F3', 'показники швидкодії']];

/** Інтерфейс поверх 3D: швидкість, вулиця, пауза, F3 */
export class Hud extends Container {
  private readonly speed = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 40, fontWeight: '700', dropShadow: SHADOW }, anchor: { x: 1, y: 1 } });
  private readonly street = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 20, fontWeight: '600', dropShadow: SHADOW }, anchor: { x: 0.5, y: 0 } });
  private readonly credit = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 12, dropShadow: SHADOW }, anchor: { x: 0, y: 1 } });
  private readonly debug = new Text({ text: '', style: { fontFamily: 'ui-monospace, Menlo, monospace', fill: 0xffffff, fontSize: 13, lineHeight: 18 } });
  private readonly debugBack = new Graphics();
  private readonly pause = new Container();
  private readonly shade = new Graphics();
  private readonly panel = new Container();

  constructor() {
    super();
    this.eventMode = 'none';
    this.debug.position.set(20, 18);
    const text = (t: string, x: number, y: number, size: number, weight: '400' | '700') => { const o = new Text({ text: t, style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: size, fontWeight: weight } }); o.position.set(x, y); this.panel.addChild(o); };
    text('Пауза', 0, 0, 40, '700');
    KEYS.forEach(([k, d], i) => { text(k, 0, 72 + i * 32, 17, '700'); text(d, 190, 72 + i * 32, 17, '400'); });
    text('Esc: їхати далі', 0, 72 + KEYS.length * 32 + 18, 17, '400');
    this.pause.addChild(this.shade, this.panel);
    this.pause.visible = false;
    this.addChild(this.debugBack, this.debug, this.speed, this.street, this.credit, this.pause);
  }

  set attribution(t: string) { this.credit.text = t; }

  layout(w: number, h: number): void {
    this.speed.position.set(w - 24, h - 18);
    this.street.position.set(w / 2, 18);
    this.credit.position.set(16, h - 12);
    this.shade.clear().rect(0, 0, w, h).fill({ color: 0x17141c, alpha: 0.62 });
    this.panel.position.set(Math.round(w / 2 - 210), Math.round(h / 2 - 140));
  }

  update(s: FrameState): void {
    const speed = `${Math.round(s.speedKmh)} км/год`, street = s.street ?? '';
    if (this.speed.text !== speed) this.speed.text = speed;
    if (this.street.text !== street) this.street.text = street;
    this.pause.visible = s.paused;
    this.debug.visible = this.debugBack.visible = s.debug !== null;
    if (!s.debug) return;
    const text = s.debug.join('\n');
    if (this.debug.text !== text) { this.debug.text = text; this.debugBack.clear().roundRect(10, 10, this.debug.width + 20, this.debug.height + 16, 8).fill({ color: 0x000000, alpha: 0.6 }); }
  }
}
