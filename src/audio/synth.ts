/** Звукові заготовки: рахуємо хвилю числами, без записів. Усі функції повертають готовий відрізок від -1 до 1. */
export const RATE = 44100;
const TAU = Math.PI * 2;

/** Однакові «випадкові» числа щоразу */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function level(x: Float32Array<ArrayBuffer>, peak = 0.95): Float32Array<ArrayBuffer> {
  let mean = 0, top = 0;
  for (const v of x) mean += v / x.length;
  for (let i = 0; i < x.length; i++) { x[i] -= mean; top = Math.max(top, Math.abs(x[i])); }
  for (let i = 0; i < x.length; i++) x[i] *= peak / (top || 1);
  return x;
}

/** Шум, що тихішає вгору: tilt 0 = білий, 1 = глибокий гул. Кінець зведено з початком, тож повторюється без клацання. */
export function noise(sec: number, tilt: number, seed: number): Float32Array<ArrayBuffer> {
  const n = Math.round(sec * RATE), fade = Math.round(0.15 * RATE), r = dice(seed), raw = new Float32Array(n + fade), keep = tilt * 0.985; let v = 0;
  for (let i = 0; i < raw.length; i++) raw[i] = v = v * keep + (r() * 2 - 1);
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) { const t = i / fade; out[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t); }
  return level(out);
}

/** Чотирициліндровий двигун на сталих обертах: спалахи з дрібними відмінностями між циліндрами. Кожен спалах = кілька згасних коливань. */
export function engine(rpm: number, seed: number): Float32Array<ArrayBuffer> {
  const r = dice(seed), step = Math.round((RATE * 30) / rpm), fires = 4 * Math.max(8, Math.round((1.4 * RATE) / (step * 4))), n = step * fires, out = new Float32Array(n), cyl = [1, 0.86, 0.95, 0.8];
  const tone = [[72, 1, 26], [138, 0.75, 34], [255, 0.42, 52], [470, 0.2, 80], [890, 0.09, 130]] as const;
  for (let k = 0; k < fires; k++) {
    const at = k * step + Math.round((r() - 0.5) * step * 0.035), a = cyl[k % 4] * (0.93 + r() * 0.14), len = Math.min(n, Math.round(0.09 * RATE)); let hiss = 0;
    for (let i = 0; i < len; i++) {
      const t = i / RATE; let v = 0;
      for (const [f, g, d] of tone) v += g * Math.sin(TAU * f * t) * Math.exp(-d * t);
      hiss = hiss * 0.6 + (r() * 2 - 1) * 0.4; v += hiss * 0.3 * Math.exp(-90 * t);
      out[(at + i + n) % n] += v * a;
    }
  }
  return level(out);
}

/** Удар: глухий поштовх кузова, скрегіт металу та дрібні уламки */
export function crunch(seed: number): Float32Array<ArrayBuffer> {
  const r = dice(seed), out = new Float32Array(Math.round(0.75 * RATE)), bits = Array.from({ length: 16 }, () => ({ at: r() ** 1.8 * 0.28, g: 0.25 + r() * 0.6, d: 40 + r() * 110 })), ring = Array.from({ length: 9 }, () => ({ f: 280 + r() * 2100, g: 0.09 * r(), d: 9 + r() * 16, p: r() * TAU })); let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE; let v = 0.95 * Math.sin(TAU * (46 * t + 2.4 * (1 - Math.exp(-t * 22)))) * Math.exp(-10 * t), g = 0;
    for (const b of bits) if (t > b.at) g += b.g * Math.exp(-b.d * (t - b.at));
    low = low * 0.55 + (r() * 2 - 1) * 0.45; v += low * g * 0.75;
    for (const q of ring) v += q.g * Math.sin(TAU * q.f * t + q.p) * Math.exp(-q.d * t);
    out[i] = v * Math.min(1, t * 900);
  }
  return level(out);
}

/** Скло: тріск і дзвін уламків, що сиплються */
export function glass(seed: number): Float32Array<ArrayBuffer> {
  const r = dice(seed), out = new Float32Array(Math.round(0.95 * RATE));
  for (let k = 0; k < 46; k++) {
    const at = Math.round(r() ** 2.2 * 0.6 * RATE), f = 2300 + r() * 6200, g = (0.15 + r() * 0.85) * Math.exp(-at / RATE / 0.3), d = 28 + r() * 90, p = r() * TAU;
    for (let i = 0; i < 0.14 * RATE && at + i < out.length; i++) { const t = i / RATE; out[at + i] += g * Math.sin(TAU * f * t + p) * Math.exp(-d * t) * Math.min(1, t * 3000); }
  }
  for (let i = 0; i < 0.12 * RATE; i++) out[i] += (r() * 2 - 1) * 1.6 * Math.exp((-i / RATE) * 45);
  return level(out);
}
