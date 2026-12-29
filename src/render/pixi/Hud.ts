import { Container, Graphics, Text } from 'pixi.js';
import type { DamageFrame, PartState } from '../../core/damage.ts';
import type { FrameState } from '../api.ts';

const FONT = 'system-ui, sans-serif', SHADOW = { color: 0x000000, alpha: 0.6, blur: 4, distance: 1 } as const;
const KEYS = [['W A S D, стрілки', 'їхати й повертати'], ['Пробіл', 'ручне гальмо'], ['C', 'камера: позаду або з салону'], ['R', 'повернутися на дорогу'], ['F3', 'показники швидкодії']];

/** Стан машини: вид згори, кожна зона змінює колір від світлого до червоного. Перемальовуємо лише після змін. */
class CarState extends Container {
  private readonly shape = new Graphics();
  private readonly percent = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 15, fontWeight: '600', dropShadow: SHADOW }, anchor: { x: 0.5, y: 0 } });
  private key = '';

  constructor() { super(); this.percent.position.set(0, 58); this.addChild(this.shape, this.percent); }

  update(d: DamageFrame): void {
    const key = [...d.zones.map((z) => z.toFixed(2)), ...d.parts, ...d.glass, ...d.lamps].join();
    if (key === this.key) return;
    this.key = key;
    const g = this.shape.clear(), off = { color: 0xff5a3c, alpha: 0.95 }, dark = 0x1a171e;
    const tone = (z: number) => { const t = Math.min(1, z * 1.6), mix = (a: number, b: number) => Math.round(a + (b - a) * t); return (mix(0xff, 0xf0) << 16) | (mix(0xf3, 0x48) << 8) | mix(0xe2, 0x2c); };
    const pane = (s: number) => (s === 2 ? 0xff5a3c : s === 1 ? 0xffb347 : dark), part = (s: PartState, zone: number) => (s === 2 ? null : s === 1 ? 0xffb347 : tone(d.zones[zone]));
    const box = (x: number, y: number, w: number, h: number, r: number, c: number | null) => { if (c === null) g.roundRect(x, y, w, h, r).stroke({ width: 1.2, ...off }); else g.roundRect(x, y, w, h, r).fill({ color: c, alpha: 0.92 }); };
    g.roundRect(-30, -56, 60, 110, 14).fill({ color: 0x17141c, alpha: 0.45 });
    // ніс угорі; ліва сторона машини = ліворуч
    const [, , left, right, roof] = d.zones, P = d.parts;
    box(-17, -49, 34, 6, 3, part(P[2], 0)); box(-14, -41, 28, 20, 3, part(P[0], 0)); box(-14, 29, 28, 9, 3, part(P[1], 1)); box(-17, 41, 34, 6, 3, part(P[3], 1));
    box(-20, -41, 5, 79, 2, tone(left)); box(15, -41, 5, 79, 2, tone(right)); box(-11, -4, 22, 19, 3, tone(roof));
    box(-25, -17, 4, 6, 1.5, part(P[4], 2)); box(21, -17, 4, 6, 1.5, part(P[5], 3));
    box(-13, -18, 26, 11, 3, pane(d.glass[0])); box(-13, 18, 26, 8, 3, pane(d.glass[5]));
    box(-14, -4, 2, 8, 0, pane(d.glass[1])); box(12, -4, 2, 8, 0, pane(d.glass[2])); box(-14, 7, 2, 8, 0, pane(d.glass[3])); box(12, 7, 2, 8, 0, pane(d.glass[4]));
    [[-19, -43], [14, -43], [-19, 39], [14, 39]].forEach(([x, y], i) => { if (!d.lamps[i]) g.rect(x, y, 5, 3).fill(off); });
    this.percent.text = `${Math.round(d.health * 100)}%`;
  }
}

/** Інтерфейс поверх 3D: швидкість, стан машини, вулиця, пауза, F3 */
export class Hud extends Container {
  private readonly speed = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 40, fontWeight: '700', dropShadow: SHADOW }, anchor: { x: 1, y: 1 } });
  private readonly street = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 20, fontWeight: '600', dropShadow: SHADOW }, anchor: { x: 0.5, y: 0 } });
  private readonly credit = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 12, dropShadow: SHADOW }, anchor: { x: 0, y: 1 } });
  private readonly debug = new Text({ text: '', style: { fontFamily: 'ui-monospace, Menlo, monospace', fill: 0xffffff, fontSize: 13, lineHeight: 18 } });
  private readonly car = new CarState();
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
    this.addChild(this.debugBack, this.debug, this.speed, this.car, this.street, this.credit, this.pause);
  }

  set attribution(t: string) { this.credit.text = t; }

  layout(w: number, h: number): void {
    this.speed.position.set(w - 24, h - 18);
    this.car.position.set(w - 60, h - 156);
    this.street.position.set(w / 2, 18);
    this.credit.position.set(16, h - 12);
    this.shade.clear().rect(0, 0, w, h).fill({ color: 0x17141c, alpha: 0.62 });
    this.panel.position.set(Math.round(w / 2 - 210), Math.round(h / 2 - 140));
  }

  update(s: FrameState): void {
    const speed = `${Math.round(s.speedKmh)} км/год`, street = s.street ?? '';
    if (this.speed.text !== speed) this.speed.text = speed;
    if (this.street.text !== street) this.street.text = street;
    this.car.update(s.damage);
    this.pause.visible = s.paused;
    this.debug.visible = this.debugBack.visible = s.debug !== null;
    if (!s.debug) return;
    const text = s.debug.join('\n');
    if (this.debug.text !== text) { this.debug.text = text; this.debugBack.clear().roundRect(10, 10, this.debug.width + 20, this.debug.height + 16, 8).fill({ color: 0x000000, alpha: 0.6 }); }
  }
}
