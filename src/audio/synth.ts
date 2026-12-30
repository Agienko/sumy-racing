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

const pitchHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Щипок струни: шум ходить по колу завдовжки в один період і потроху глухне. bright 0..1 */
export function pluck(midi: number, sec: number, bright: number, seed: number): Float32Array<ArrayBuffer> {
  const r = dice(seed), out = new Float32Array(Math.round(sec * RATE)), period = RATE / pitchHz(midi) - 0.5, n = Math.floor(period), frac = period - n, ring = new Float32Array(n + 1); let soft = 0, was = 0;
  for (let i = 0; i <= n; i++) ring[i] = soft += (r() * 2 - 1 - soft) * (0.12 + 0.88 * bright);
  for (let i = 0, k = 0; i < out.length; i++) {
    const a = ring[k], b = ring[(k + 1) % (n + 1)], v = b * (1 - frac) + a * frac, next = (v + was) * 0.5 * 0.9985; was = v;   // дробова частина періоду тримає стрій
    ring[k] = next; k = (k + 1) % (n + 1); out[i] = a * Math.min(1, i / 40) * Math.min(1, (out.length - i) / 2000);
  }
  return level(out);
}

/** Електропіаніно: синус, який на початку дзвенить обертоном */
export function chime(midi: number, sec: number): Float32Array<ArrayBuffer> {
  const f = pitchHz(midi), out = new Float32Array(Math.round(sec * RATE));
  for (let i = 0; i < out.length; i++) { const t = i / RATE, body = Math.sin(TAU * f * t + 1.5 * Math.exp(-2.6 * t) * Math.sin(TAU * f * t)), bell = 0.16 * Math.exp(-9 * t) * Math.sin(TAU * f * 7 * t); out[i] = (body + bell) * Math.exp(-1.3 * t) * Math.min(1, i / 90) * Math.min(1, (out.length - i) / 2000); }
  return level(out);
}

/** Один удар по барабану чи тарілці */
export function beat(kind: 'kick' | 'snare' | 'hat' | 'open' | 'crash' | 'ride' | 'tom' | 'floor' | 'stick', seed: number): Float32Array<ArrayBuffer> {
  // секунди, тон: початкова й кінцева частота, згасання тону, гучність шуму, згасання шуму, металевий дзвін
  const [sec, hi, lo, fall, hiss, dry, metal] = { kick: [0.4, 150, 48, 9, 0.12, 90, 0], snare: [0.3, 240, 182, 20, 0.75, 17, 0], hat: [0.09, 0, 0, 1, 0.8, 62, 0.5], open: [0.45, 0, 0, 1, 0.8, 9, 0.5], crash: [1.9, 0, 0, 1, 1, 2.6, 0.35], ride: [0.9, 0, 0, 1, 0.3, 7, 0.9], tom: [0.45, 210, 142, 9, 0.1, 40, 0], floor: [0.6, 140, 86, 7, 0.1, 35, 0], stick: [0.06, 1900, 1750, 85, 0.25, 120, 0] }[kind];
  const r = dice(seed), out = new Float32Array(Math.round(sec * RATE)), tones = [3170, 4210, 5390, 6830, 8120, 9470]; let ph = 0, a = 0, b = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, w = r() * 2 - 1, high = w - a; a += (w - a) * 0.55; b += (high - b) * 0.8;   // для тарілок лишаємо верх
    ph += (TAU * (lo + (hi - lo) * Math.exp(-28 * t))) / RATE;
    let ring = 0; if (metal) for (const f of tones) ring += Math.sign(Math.sin(TAU * f * t)) / 6;
    out[i] = ((hi ? Math.sin(ph) * Math.exp(-fall * t) : 0) + (hiss * (hi ? w : b) + metal * 0.5 * ring) * Math.exp(-dry * t)) * Math.min(1, i / 25) * Math.min(1, (out.length - i) / 400);
  }
  return level(out);
}

/** Плескіт у долоні */
export function claps(seed: number): Float32Array<ArrayBuffer> {
  const r = dice(seed), out = new Float32Array(Math.round(0.11 * RATE)); let low = 0, slow = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE, w = r() * 2 - 1; low += (w - low) * 0.3; slow += (low - slow) * 0.09; out[i] = (low - slow) * Math.exp(-52 * t) * Math.min(1, i / 20); }
  return level(out);
}
