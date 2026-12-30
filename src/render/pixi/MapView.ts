import { CanvasSource, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import type { FederatedPointerEvent } from 'pixi.js';
import { clamp } from '../../core/types.ts';
import type { Level, MiniMapData, Pose, ReachData } from '../../core/types.ts';
import { arrow, C, heading } from './MiniMap.ts';
import type { Town } from './MiniMap.ts';

const FONT = 'system-ui, sans-serif', LIGHT = 0xfff3e2, DARK = 0x17141c, SHUT = { color: 0xe0281e, alpha: 0.6 };
/** Найбільше наближення, пікселів на метр */
const CLOSE = 4;
const text = (t: string, size: number, weight: '400' | '600' | '700' = '400') => new Text({ text: t, style: { fontFamily: FONT, fill: LIGHT, fontSize: size, fontWeight: weight } });

/** Недоступні місця картинкою: 1 піксель = 1 м */
function shutTexture({ w, h, runs }: ReachData): Texture {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, img = g.createImageData(w, h), px = new Uint32Array(img.data.buffer);
  canvas.width = w; canvas.height = h;
  let at = 0;
  runs.forEach((n, i) => { if (i % 2) px.fill(0xffffffff, at, at + n); at += n; });
  g.putImageData(img, 0, 0);
  return new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'linear' }) });
}

/** Карта на весь екран: північ угорі, тягнути й наближати. Червоне = туди машина не доїде. */
export class MapView extends Container {
  private readonly back = new Graphics(); private readonly town = new Container(); private readonly me = arrow();
  private readonly title = text('Карта', 30, '700'); private readonly legend = new Container(); private readonly legendBack = new Graphics();
  private readonly buttons: Container[];
  private readonly level: Level; private readonly map: MiniMapData;
  private w = 0; private h = 0; private k = 0; private cx = 0; private cz = 0; private car: Pose | null = null; private painted = false;
  /** Пальці або мишка, що зараз тягнуть карту */
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(level: Level, map: MiniMapData, town: Town, close: () => void) {
    super();
    this.level = level; this.map = map; this.visible = false;
    const [vx0, vz0, vx1, vz1] = level.view, [x0, z0, x1, z1] = level.play;
    const edge = new Graphics().rect(vx0, vz0, vx1 - vx0, z0 - vz0).rect(vx0, z1, vx1 - vx0, vz1 - z1).rect(vx0, z0, x0 - vx0, z1 - z0).rect(x1, z0, vx1 - x1, z1 - z0).fill(SHUT);
    const clip = new Graphics().rect(vx0, vz0, vx1 - vx0, vz1 - vz0).fill(0xffffff), inside = new Container();
    // червоне лежить під будинками, тож край рівний; за межею їзди воно зверху всього
    inside.addChild(new Graphics().rect(vx0, vz0, vx1 - vx0, vz1 - vz0).fill(C.back), new Graphics(town.water), new Graphics(town.roads), new Graphics(town.houses), edge);
    inside.mask = clip; this.town.addChild(clip, inside);
    for (const c of [this.town, this.me, this.title, this.legend]) c.eventMode = 'none';
    this.back.eventMode = 'static'; this.back.cursor = 'grab';
    const rows: [number, number, string][] = [[SHUT.color, SHUT.alpha, 'сюди машина не доїде'], [C.road, 1, 'дорога'], [C.walk, 1, 'пішохідна вулиця'], [C.house, 1, 'будинок'], [C.water, 1, 'вода']];
    this.legend.addChild(this.legendBack);
    rows.forEach(([color, alpha, name], i) => { const t = text(name, 14); t.position.set(28, i * 22); this.legend.addChild(new Graphics().roundRect(0, i * 22 + 2, 18, 13, 3).fill({ color, alpha }), t); });
    this.legendBack.roundRect(-12, -10, this.legend.width + 24, rows.length * 22 + 14, 10).fill({ color: DARK, alpha: 0.8 });
    this.buttons = [this.button('Назад', 96, close), this.button('+', 44, () => this.zoom(1.5, this.w / 2, this.h / 2)), this.button('−', 44, () => this.zoom(1 / 1.5, this.w / 2, this.h / 2))];
    this.addChild(this.back, this.town, this.me, this.title, this.legend, ...this.buttons);

    this.back.on('pointerdown', (e) => { this.fingers.set(e.pointerId, { x: e.global.x, y: e.global.y }); });
    this.back.on('globalpointermove', (e) => this.drag(e));
    for (const name of ['pointerup', 'pointerupoutside', 'pointercancel'] as const) this.back.on(name, (e) => { this.fingers.delete(e.pointerId); });
    // не через рушій: щипок на тачпаді інакше наближав би саму сторінку
    window.addEventListener('wheel', (e) => { if (!this.visible) return; e.preventDefault(); this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.003)), e.clientX, e.clientY); }, { passive: false });
  }

  private button(label: string, width: number, run: () => void): Container {
    const b = new Container({ eventMode: 'static', cursor: 'pointer', hitArea: new Rectangle(0, 0, width, 44) }), t = text(label, label.length > 1 ? 18 : 26, '600');
    t.anchor.set(0.5); t.position.set(width / 2, 22);
    b.addChild(new Graphics().roundRect(0, 0, width, 44, 10).fill({ color: DARK, alpha: 0.85 }).stroke({ width: 1, color: LIGHT, alpha: 0.35 }), t);
    b.on('pointertap', run);
    return b;
  }

  private get fit(): number { const [x0, z0, x1, z1] = this.level.view; return Math.min(this.w / (x1 - x0), this.h / (z1 - z0)); }

  /** Наблизити так, щоб точка екрана (px, py) лишилась на місці */
  private zoom(by: number, px: number, py: number): void {
    const k = clamp(this.k * by, this.fit, CLOSE), d = 1 / this.k - 1 / k;
    this.cx += (px - this.w / 2) * d; this.cz += (py - this.h / 2) * d; this.k = k;
    this.place();
  }

  private drag(e: FederatedPointerEvent): void {
    const was = this.fingers.get(e.pointerId);
    if (!was) return;
    const { x, y } = e.global, other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    this.cx -= (x - was.x) / this.k / this.fingers.size; this.cz -= (y - was.y) / this.k / this.fingers.size;
    if (other) this.zoom(Math.hypot(x - other.x, y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (x + other.x) / 2, (y + other.y) / 2);
    was.x = x; was.y = y;
    this.place();
  }

  private place(): void {
    const [x0, z0, x1, z1] = this.level.view, { w, h, k } = this;
    // край міста не заходить усередину екрана; якщо місто менше за екран, воно посередині
    const keep = (v: number, a: number, b: number, half: number) => (b - a <= half * 2 ? (a + b) / 2 : clamp(v, a + half, b - half));
    this.cx = keep(this.cx, x0, x1, w / 2 / k); this.cz = keep(this.cz, z0, z1, h / 2 / k);
    this.town.scale.set(k); this.town.position.set(w / 2 - this.cx * k, h / 2 - this.cz * k);
    if (this.car) { this.me.position.set(w / 2 + (this.car.p.x - this.cx) * k, h / 2 + (this.car.p.z - this.cz) * k); this.me.rotation = heading(this.car); this.me.scale.set(1.4); }
  }

  layout(w: number, h: number): void {
    const whole = this.k <= this.fit * 1.001;
    this.w = w; this.h = h;
    this.k = whole ? this.fit : clamp(this.k, this.fit, CLOSE);
    this.back.clear().rect(0, 0, w, h).fill(DARK);
    const css = getComputedStyle(document.documentElement), safe = (side: string) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0, left = safe('left') + 20, right = w - safe('right') - 20, top = safe('top') + 16;
    this.title.position.set(left, top);
    this.legend.position.set(left + 12, h - 160);
    const [close, plus, minus] = this.buttons;
    close.position.set(right - 96, top); plus.position.set(right - 44, h - 146); minus.position.set(right - 44, h - 94);
    this.place();
  }

  update(open: boolean, car: Pose): void {
    if (open && !this.visible) {
      if (!this.painted) this.paint();
      this.fingers.clear(); this.k = this.fit;   // щоразу спершу все місто
    }
    this.visible = open;
    if (open) { this.car = car; this.place(); }
  }

  /** Картинку недоступних місць робимо лише тоді, коли карту відкрили вперше */
  private paint(): void {
    this.painted = true;
    const { reach } = this.map;
    if (!reach) return;
    const s = new Sprite(shutTexture(reach)); s.position.set(reach.x, reach.z); s.tint = SHUT.color; s.alpha = SHUT.alpha;
    (this.town.children[1] as Container).addChildAt(s, 3);
  }
}
