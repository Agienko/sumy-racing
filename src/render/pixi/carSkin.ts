import { CanvasSource, Texture } from 'pixi.js';

/** Деталі машини гравця на одній картинці: палітра, фари, номер, прилади, магнітола, емблема. Місця ті самі, що skin_uv у tools/blender/car.py */
const S = 1024, CELL = 64;
/** Палітра: колір sRGB, металевість, шорсткість, світіння. Порядок як TRIM у tools/blender/car.py */
const TRIM: [string, number, number][] = [
  ['#121214', 0, 0.75], ['#c9ccd2', 0.95, 0.18], ['#84888e', 0.9, 0.32], ['#ffffff', 0, 0.1], ['#d87412', 0, 0.2], ['#e9e9e4', 0, 0.5], ['#3d3833', 0, 0.85], ['#6b4a34', 0, 0.7], ['#e8401c', 0, 0.6], ['#8d959e', 1, 0.1],
];
/** Номер вигаданий: літери У та И на справжніх українських номерах не трапляються */
const PLATE = 'СУ 1655 МИ';
type Ctx = CanvasRenderingContext2D;
type Box = [number, number, number, number];

export interface Skin { color: Texture; metalRough: Texture; glow: Texture }

export function carSkin(): Skin {
  const make = (fill: string): Ctx => { const k = document.createElement('canvas'); k.width = k.height = S; const c = k.getContext('2d')!; c.fillStyle = fill; c.fillRect(0, 0, S, S); return c; };
  const mr = (metal: number, rough: number) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
  const C = make('#121214'), M = make(mr(0, 0.75)), G = make('#000');
  const box = (c: Ctx, [x, y, w, h]: Box, fill: string) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
  TRIM.forEach(([color, metal, rough], i) => { const b: Box = [i * CELL, 0, CELL, CELL]; box(C, b, color); box(M, b, mr(metal, rough)); });
  box(G, [3 * CELL, 0, CELL, CELL], '#fff0d0'); box(G, [8 * CELL, 0, CELL, CELL], '#4a1206');

  // фара: відбивач із кроком вертикальних рисок, кругла лінза, габарит; поруч така сама розбита
  const head = (x0: number, broken: boolean) => {
    const y0 = 128, w = 256, h = 128;
    box(C, [x0, y0, w, h], broken ? '#1b1c1e' : '#9a9da2'); box(M, [x0, y0, w, h], mr(broken ? 0.3 : 0.85, broken ? 0.5 : 0.2));
    if (!broken) box(G, [x0, y0, w, h], '#3a3226');
    C.strokeStyle = broken ? '#2c2e31' : '#c9ccd0'; C.lineWidth = 2; for (let i = 8; i < w; i += 13) { C.beginPath(); C.moveTo(x0 + i, y0); C.lineTo(x0 + i, y0 + h); C.stroke(); }
    for (const [cx, r] of [[78, 48], [184, 40]]) {
      C.fillStyle = '#26282b'; C.beginPath(); C.arc(x0 + cx, y0 + h / 2, r + 7, 0, 7); C.fill();
      C.fillStyle = broken ? '#0e0f10' : '#fbfbf6'; C.beginPath(); C.arc(x0 + cx, y0 + h / 2, r, 0, 7); C.fill();
      if (broken) { C.strokeStyle = '#6d747a'; C.lineWidth = 2; for (let k = 0; k < 9; k++) { const a = k * 0.71; C.beginPath(); C.moveTo(x0 + cx + Math.cos(a) * r, y0 + h / 2 + Math.sin(a) * r); C.lineTo(x0 + cx + Math.cos(a + 0.4) * r * 0.45, y0 + h / 2 + Math.sin(a + 0.4) * r * 0.45); C.stroke(); } continue; }
      const g = G.createRadialGradient(x0 + cx, y0 + h / 2, 2, x0 + cx, y0 + h / 2, r); g.addColorStop(0, '#fffaf0'); g.addColorStop(0.55, '#fff0d0'); g.addColorStop(1, '#8f7f5e'); G.fillStyle = g; G.beginPath(); G.arc(x0 + cx, y0 + h / 2, r, 0, 7); G.fill();
    }
  };
  head(0, false); head(256, true);

  // емблема: обідок і літера С
  box(C, [512, 128, 128, 128], '#b9bdc4'); box(M, [512, 128, 128, 128], mr(0.95, 0.2));
  C.fillStyle = '#7c1510'; C.beginPath(); C.ellipse(576, 192, 54, 54, 0, 0, 7); C.fill(); C.fillStyle = '#f0f1f3'; C.font = 'bold 84px Arial, sans-serif'; C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillText('С', 576, 198);

  // номер
  box(C, [0, 256, 512, 128], '#ecece6'); box(M, [0, 256, 512, 128], mr(0, 0.45)); plate(C, 0, 256, 512, 128, PLATE);

  // прилади: спідометр до 160 км/год і тахометр до 7000 об/хв; стрілки окремі. Кут нуля -2.1 рад від «дванадцятої», хід 4.2
  const dial = (x0: number, marks: number, step: number, label: string, red: number) => {
    const cx = x0 + 128, cy = 640;
    for (const [c, base, ink] of [[C, '#0c0d0f', '#f2efe6'], [G, '#040302', '#c98d4a']] as const) {
      box(c, [x0, 512, 256, 256], c === C ? '#3d3833' : '#000'); c.fillStyle = base; c.beginPath(); c.arc(cx, cy, 122, 0, 7); c.fill();
      if (c === C) { c.strokeStyle = '#8d9197'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 122, 0, 7); c.stroke(); }
      for (let i = 0; i <= marks * 2; i++) {
        const v = i / (marks * 2), a = -2.1 + 4.2 * v - Math.PI / 2, long = i % 2 === 0, r = long ? 92 : 102; c.strokeStyle = c.fillStyle = v >= red ? '#ff3a20' : ink; c.lineWidth = long ? 5 : 2.5;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.lineTo(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114); c.stroke();
        if (long) { c.font = 'bold 25px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String((i / 2) * step), cx + Math.cos(a) * 72, cy + Math.sin(a) * 72); }
      }
      c.fillStyle = ink; c.font = '18px Arial, sans-serif'; c.fillText(label, cx, cy + 62);
    }
    box(M, [x0, 512, 256, 256], mr(0, 0.35));
  };
  dial(0, 8, 20, 'км/год', 2); dial(256, 7, 1, 'x1000', 0.86);

  // магнітола: екран із частотою, крутилки, кнопки, а нижче пічка
  box(C, [512, 512, 512, 256], '#17181a'); box(M, [512, 512, 512, 256], mr(0, 0.55));
  box(C, [612, 534, 312, 66], '#06120f'); box(G, [612, 534, 312, 66], '#02100c');
  for (const c of [C, G]) { c.fillStyle = '#5fe6b4'; c.font = 'bold 44px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FM 101.8', 768, 569); }
  const knob = (x: number, y: number, r: number) => { C.fillStyle = '#2a2c2f'; C.beginPath(); C.arc(x, y, r, 0, 7); C.fill(); C.strokeStyle = '#8d9197'; C.lineWidth = 3; C.stroke(); C.beginPath(); C.moveTo(x, y); C.lineTo(x, y - r); C.stroke(); };
  knob(560, 567, 30); knob(976, 567, 30);
  for (let i = 0; i < 6; i++) { box(C, [616 + i * 52, 612, 44, 24], '#2b2d31'); box(G, [632 + i * 52, 621, 12, 5], '#8a5a26'); }
  C.fillStyle = '#050506'; C.fillRect(512, 654, 512, 6);
  for (const x of [600, 768, 936]) knob(x, 712, 36);

  const tex = (c: Ctx, plain = false) => new Texture({ source: new CanvasSource({ resource: c.canvas, autoGenerateMipmaps: true, maxAnisotropy: 8, ...(plain ? { alphaMode: 'no-premultiply-alpha' as const } : {}) }) });
  return { color: tex(C), metalRough: tex(M, true), glow: tex(G) };
}

/** Рамка, синя смужка з прапорцем і текст */
export function plate(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string): void {
  c.save(); c.fillStyle = '#ecece6'; c.fillRect(x, y, w, h);
  c.strokeStyle = '#17181a'; c.lineWidth = h * 0.05; c.strokeRect(x + h * 0.06, y + h * 0.06, w - h * 0.12, h - h * 0.12);
  c.fillStyle = '#1d4fa3'; c.fillRect(x + h * 0.1, y + h * 0.1, h * 0.38, h * 0.8); c.fillStyle = '#f2c81e'; c.fillRect(x + h * 0.17, y + h * 0.32, h * 0.24, h * 0.1);
  c.fillStyle = '#101113'; c.font = `bold ${h * 0.68}px "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x + w / 2 + h * 0.22, y + h * 0.54, w - h * 0.85); c.restore();
}

/** Вісім вигаданих номерів для решти машин, два стовпці по чотири */
export function trafficPlates(): Texture {
  const k = document.createElement('canvas'); k.width = 1024; k.height = 512; const c = k.getContext('2d')!;
  ['СУ 0417 ИГ', 'СУ 2380 ЛУ', 'СУ 7052 ЙИ', 'СУ 3316 ДЯ', 'СУ 9164 УЖ', 'СУ 5508 ИЛ', 'СУ 1273 ЗУ', 'СУ 6841 ФИ'].forEach((t, i) => plate(c, (i % 2) * 512, Math.floor(i / 2) * 128, 512, 128, t));
  return new Texture({ source: new CanvasSource({ resource: k, autoGenerateMipmaps: true, maxAnisotropy: 8 }) });
}

/** Задній ліхтар гравця: ліві 3/4 картинки = сам ліхтар (секції стоп, габарит, задній хід), далі суцільний червоний для третього стопа */
export function tailTexture(): Texture {
  const W = 256, H = 64, k = document.createElement('canvas'); k.width = W; k.height = H; const c = k.getContext('2d')!;
  c.fillStyle = '#ff2a1c'; c.fillRect(0, 0, W, H); const w = W * 0.75;
  c.fillStyle = '#4a0805'; c.fillRect(0, 0, w, H);
  for (const [a, b, t, e, col] of [[0.03, 0.62, 0.08, 0.5, '#ff2a1c'], [0.03, 0.30, 0.58, 0.92, '#d9d4cc'], [0.34, 0.62, 0.58, 0.92, '#c41a10'], [0.66, 0.97, 0.08, 0.92, '#e03a14']] as const) { c.fillStyle = col; c.fillRect(a * w, t * H, (b - a) * w, (e - t) * H); }
  c.strokeStyle = 'rgba(40,0,0,0.35)'; c.lineWidth = 1; for (let i = 4; i < w; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, H); c.stroke(); }
  return new Texture({ source: new CanvasSource({ resource: k, autoGenerateMipmaps: true, maxAnisotropy: 4 }) });
}
