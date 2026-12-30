import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { MenuFrame } from '../api.ts';

const FONT = 'system-ui, sans-serif', LIGHT = 0xfff3e2, WARM = 0xffb072, W = 460, ROW = 50;
const KEYS = [['W A S D, стрілки', 'їхати й повертати'], ['Пробіл', 'ручне гальмо'], ['C', 'камера: позаду або з салону'], ['R', 'повернутися на дорогу'], ['M', 'карта'], ['Esc', 'пауза'], ['F3', 'показники швидкодії']];
const TOUCHES = [['Ліворуч', 'кермо: тягни вбік'], ['Праворуч', 'газ, гальмо, ручник'], ['Угорі', 'на дорогу, камера, пауза'], ['Телефон', 'краще тримати горизонтально']];
const text = (t: string, size: number, weight: '400' | '600' | '700' = '400', fill = LIGHT) => new Text({ text: t, style: { fontFamily: FONT, fill, fontSize: size, fontWeight: weight } });

/** Меню: заголовок, рядки, список клавіш. Що робить рядок, знає гра. */
export class MenuView extends Container {
  onPick: (i: number, dir: number) => void = () => {};
  onHover: (i: number) => void = () => {};
  private readonly shade = new Graphics(); private readonly back = new Graphics(); private readonly panel = new Container(); private readonly rows = new Container();
  private readonly title = text('', 46, '700'); private readonly subtitle = text('', 20, '400', WARM); private readonly keys = new Container();
  private was = ''; private w = 0; private h = 0; private tall = 0;

  constructor() {
    super();
    this.shade.eventMode = 'static';
    this.keys.alpha = 0.85;
    this.panel.addChild(this.back, this.title, this.subtitle, this.rows, this.keys);
    this.addChild(this.shade, this.panel);
    this.visible = false;
  }

  layout(w: number, h: number): void { this.w = w; this.h = h; this.shade.clear().rect(0, 0, w, h).fill({ color: 0x17141c, alpha: 0.6 }); this.place(); }

  private place(): void {
    const k = Math.min(1, (this.h - 72) / Math.max(1, this.tall), (this.w - 80) / W);
    this.panel.scale.set(k); this.panel.position.set(Math.round((this.w - W * k) / 2), Math.round((this.h - this.tall * k) / 2));
  }

  private hint(list: string[][]): void {
    for (const c of this.keys.removeChildren()) c.destroy();
    list.forEach(([k, d], i) => { const a = text(k, 15, '700'), b = text(d, 15); a.position.set(16, i * 26); b.position.set(190, i * 26); this.keys.addChild(a, b); });
  }

  update(m: MenuFrame | null, touch: boolean): void {
    this.visible = m !== null && !m.map;
    const key = JSON.stringify([m, touch]), hints = touch ? TOUCHES : KEYS;
    if (!m || m.map || key === this.was) return;
    this.was = key;
    this.hint(hints);
    this.title.text = m.title; this.subtitle.text = m.subtitle ?? ''; this.title.x = this.subtitle.x = 16; this.subtitle.y = 54;
    for (const c of this.rows.removeChildren()) c.destroy({ children: true });
    this.rows.y = m.subtitle ? 100 : 78;
    m.items.forEach((it, i) => {
      const row = new Container({ eventMode: 'static', cursor: 'pointer', hitArea: new Rectangle(0, 0, W, ROW - 6), y: i * ROW }), on = i === m.selected;
      row.addChild(new Graphics().roundRect(0, 0, W, ROW - 6, 10).fill({ color: on ? WARM : LIGHT, alpha: on ? 1 : 0.1 }));
      const name = text(it.label, 20, '600', on ? 0x2a1c14 : LIGHT); name.position.set(16, 9); row.addChild(name);
      if (it.value !== null) {
        const value = text(`‹   ${it.value}   ›`, 18, '400', on ? 0x2a1c14 : LIGHT); value.anchor.set(1, 0); value.position.set(W - 16, 10); row.addChild(value);
      }
      // палець не наводять: виділення перебудувало б рядок посеред дотику, і дотик загубився б
      row.on('pointerenter', (e) => { if (e.pointerType !== 'touch') this.onHover(i); });
      // ліва стрілка = попереднє значення, решта рядка = наступне
      row.on('pointertap', (e) => { const x = e.getLocalPosition(row).x; this.onPick(i, it.value === null ? 0 : x > W - 16 - (row.children[2] as Text).width && x < W - (row.children[2] as Text).width + 14 ? -1 : 0); });
      this.rows.addChild(row);
    });
    this.keys.visible = m.keys; this.keys.y = this.rows.y + m.items.length * ROW + 22;
    this.tall = m.keys ? this.keys.y + hints.length * 26 : this.rows.y + m.items.length * ROW;
    this.back.clear().roundRect(-28, -24, W + 56, this.tall + 48, 20).fill({ color: 0x17141c, alpha: 0.72 });
    this.place();
  }
}
