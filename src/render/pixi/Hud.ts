import { Container, Graphics, Text } from 'pixi.js';
import type { DamageFrame, PartState } from '../../core/damage.ts';
import type { Level, MiniMapData } from '../../core/types.ts';
import type { FrameState } from '../api.ts';
import { MenuView } from './MenuView.ts';
import { MapView } from './MapView.ts';
import { drawTown, MiniMap, RADIUS } from './MiniMap.ts';

const FONT = 'system-ui, sans-serif', SHADOW = { color: 0x000000, alpha: 0.6, blur: 4, distance: 1 } as const;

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

/** Інтерфейс поверх 3D: швидкість, стан машини, вулиця, мінікарта, меню, F3 */
export class Hud extends Container {
  private readonly speed = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 40, fontWeight: '700', dropShadow: SHADOW }, anchor: { x: 1, y: 1 } });
  private readonly street = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 20, fontWeight: '600', dropShadow: SHADOW }, anchor: { x: 0.5, y: 0 } });
  private readonly credit = new Text({ text: '', style: { fontFamily: FONT, fill: 0xfff3e2, fontSize: 12, dropShadow: SHADOW }, anchor: { x: 0, y: 1 } });
  private readonly debug = new Text({ text: '', style: { fontFamily: 'ui-monospace, Menlo, monospace', fill: 0xffffff, fontSize: 13, lineHeight: 18 } });
  private readonly car = new CarState();
  private readonly debugBack = new Graphics();
  readonly menu = new MenuView();
  private map: MiniMap | null = null; private chart: MapView | null = null;
  private touch = false; private w = 0; private h = 0;

  constructor() {
    super();
    this.eventMode = 'passive';
    for (const c of [this.debugBack, this.debug, this.speed, this.car, this.street, this.credit]) c.eventMode = 'none';
    this.debug.position.set(20, 18);
    this.addChild(this.debugBack, this.debug, this.speed, this.car, this.street, this.credit, this.menu);
  }

  /** Дані міста: підпис джерел і мінікарта */
  setup(level: Level, map: MiniMapData): void {
    this.credit.text = level.attribution;
    const town = drawTown(level, map);
    this.map = new MiniMap(town); this.map.eventMode = 'none';
    this.addChildAt(this.map, 0);
    this.chart = new MapView(level, map, town, () => this.menu.onPick(0, 0));
    this.addChildAt(this.chart, this.getChildIndex(this.credit));   // підпис джерел видно й на карті
  }

  layout(w: number, h: number): void {
    this.w = w; this.h = h;
    this.menu.layout(w, h); this.chart?.layout(w, h);
    const { touch, map } = this, k = touch ? 0.62 : 1;
    map?.scale.set(k); this.car.scale.set(touch ? 0.72 : 1); this.speed.scale.set(touch ? 0.75 : 1); this.street.scale.set(touch ? 0.85 : 1); this.credit.scale.set(touch ? 0.75 : 1);
    this.speed.anchor.set(touch ? 0.5 : 1, touch ? 0 : 1);
    if (touch) {
      // низ екрана віддано кнопкам, тож усе вгорі; на вузькому екрані вулиця й швидкість під картою
      const css = getComputedStyle(document.documentElement), safe = (side: string) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0;
      const left = safe('left') + 14, top = safe('top') + 16, size = RADIUS * 2 * k, y = w < h ? top + size + 14 : top - 4;
      map?.position.set(left + size / 2, top + size / 2);
      this.car.position.set(left + size + 34, top + 42);
      this.street.position.set(w / 2, y); this.speed.position.set(w / 2, y + 22);
      this.credit.position.set(left, h - 6);
      return;
    }
    this.speed.position.set(w - 24, h - 18);
    this.car.position.set(w - 60, h - 156);
    this.street.position.set(w / 2, 18);
    this.credit.position.set(16, h - 12);
    map?.position.set(RADIUS + 18, h - RADIUS - 44);
  }

  update(s: FrameState): void {
    if (s.touch !== this.touch) { this.touch = s.touch; this.layout(this.w, this.h); }
    const speed = `${Math.round(s.speedKmh)} км/год`, street = s.street ?? '';
    if (this.speed.text !== speed) this.speed.text = speed;
    if (this.street.text !== street) this.street.text = street;
    this.car.update(s.damage);
    this.menu.update(s.menu, s.touch);
    this.map?.update(s.car); this.chart?.update(s.menu?.map ?? false, s.car);
    for (const c of [this.speed, this.car, this.street, this.map]) if (c) c.visible = s.menu === null;
    this.debug.visible = this.debugBack.visible = s.debug !== null;
    if (!s.debug) return;
    const text = s.debug.join('\n');
    if (this.debug.text !== text) { this.debug.text = text; this.debugBack.clear().roundRect(10, 10, this.debug.width + 20, this.debug.height + 16, 8).fill({ color: 0x000000, alpha: 0.6 }); }
  }
}
