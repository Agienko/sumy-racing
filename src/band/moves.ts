import { clamp, lerp } from '../core/types.ts';
import type { Vec3 } from '../core/types.ts';
import type { Act } from '../render/api.ts';
import { SONGS } from './score.ts';
import type { Drum, Note, Part, Song } from './score.ts';

/** Куди б'є барабанщик, відносно його місця: x = ліворуч, z = вперед */
export const KIT: Record<Exclude<Drum, 'kick' | 'stick'>, Vec3> = { snare: { x: 0.12, y: 0.63, z: 0.5 }, hat: { x: 0.46, y: 0.88, z: 0.47 }, open: { x: 0.46, y: 0.88, z: 0.47 }, crash: { x: 0.42, y: 1.16, z: 0.7 }, ride: { x: -0.48, y: 1.0, z: 0.6 }, tom: { x: 0.17, y: 0.84, z: 0.68 }, floor: { x: -0.48, y: 0.65, z: 0.42 } };
/** Гітара висить на грудях: середина корпусу та нахил грифа */
export const HOLD = { x: -0.07, y: 1.0, z: 0.172, tilt: 0.3 };
/** Клавіатура: висота клавіш, відстань від грудей */
export const KEYS = { y: 0.985, z: 0.4 };
const LEFT: Drum[] = ['snare', 'crash', 'tom'];

interface Track { t: number[]; notes: Note[] }
const track = (notes: Note[]): Track => ({ t: notes.map((n) => n.t), notes });
/** Перша нота кожного удару: акорд = один рух руки */
const strokes = (s: Song, part: Part, ok: (n: Note) => boolean): Track => { const out: Note[] = []; for (const n of s.notes) if (n.part === part && ok(n) && (!out.length || n.t - out[out.length - 1].t > 0.05)) out.push(n); return track(out); };
const TRACKS = SONGS.map((s) => ({
  left: strokes(s, 'drums', (n) => n.drum === 'stick' || LEFT.includes(n.drum!)), right: strokes(s, 'drums', (n) => n.drum !== 'kick' && !LEFT.includes(n.drum!)),
  kick: strokes(s, 'drums', (n) => n.drum === 'kick'), guitar: strokes(s, 'guitar', () => true), bass: strokes(s, 'bass', () => true), chord: strokes(s, 'keys', (n) => n.pitch < 71), tune: strokes(s, 'keys', (n) => n.pitch >= 71),
}));

/** Попередній і наступний удар, скільки від них секунд */
function around(k: Track, t: number): { was: Note | null; next: Note | null; a: number; b: number } {
  let lo = 0, hi = k.t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (k.t[m] <= t) lo = m + 1; else hi = m; }
  const was = k.notes[lo - 1] ?? null, next = k.notes[lo] ?? null;
  return { was, next, a: was ? t - was.t : 9, b: next ? next.t - t : 9 };
}
/** 0 у мить удару, 1 на замаху */
const raise = (a: number, b: number): number => Math.min(1, a / 0.13, b / 0.09);

export interface Playing { song: number; t: number; beat: number; /** Чи звучить пісня */ on: boolean }

/** Рука тримається останньої ноти, а перед наступною встигає перейти до неї. rest 0..1: руку опущено після останньої ноти */
function glide(k: Track, t: number): { was: Note | null; next: Note | null; move: number; rest: number; up: number } {
  const { was, next, a, b } = around(k, t), soft = (v: number) => { const c = clamp(v, 0, 1); return c * c * (3 - 2 * c); }, rest = !was ? 1 : next ? 0 : soft((a - 1) / 0.6);
  return { was, next, move: next ? soft(1 - b / Math.min(0.3, was ? a + b : 0.3)) : 0, rest, up: lerp(raise(a, b), 0.12, next && !was ? soft(b / 0.3) : rest) };
}
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
/** Час для пошуку нот: між піснями = після останньої */
const when = (p: Playing): number => (p.on ? p.t : 1e9);
/** Рухи в такт наростають на початку пісні й стихають у кінці */
const swell = (p: Playing): number => (p.on ? clamp(Math.min(p.t, SONGS[p.song].len - p.t), 0, 1) : 0);

function drummer(p: Playing): Act {
  const T = TRACKS[p.song], e = swell(p), hand = (k: Track, side: 1 | -1) => {
    const g = glide(k, when(p)), rest: Vec3 = { x: side * 0.16, y: 0.72, z: 0.5 }, spot = (n: Note | null) => (n && n.drum !== 'stick' ? KIT[n.drum as keyof typeof KIT] : n ? { x: side * 0.02, y: 1.12, z: 0.62 } : rest), hit = mix(mix(spot(g.was), rest, g.rest), spot(g.next), g.move);
    const dx = side * 0.2 - hit.x, dy = 0.82 - hit.y, dz = -hit.z, l = Math.hypot(dx, dy, dz);
    return { hand: { x: hit.x + (dx / l) * 0.32, y: hit.y + (dy / l) * 0.32 + 0.09 * g.up, z: hit.z + (dz / l) * 0.32 }, tip: { x: hit.x, y: hit.y + 0.24 * g.up, z: hit.z } };
  };
  const l = hand(T.left, 1), r = hand(T.right, -1), k = around(T.kick, when(p));
  return { left: l.hand, right: r.hand, tips: [l.tip, r.tip], sit: 1, nod: e * (0.1 + 0.12 * Math.max(0, 1 - k.a / 0.2)), lean: 0.04, sway: e * 0.012 * Math.sin((p.t / p.beat) * Math.PI), bounce: 0 };
}

function strings(p: Playing, part: 'guitar' | 'bass'): Act {
  const g = glide(TRACKS[p.song][part], when(p)), e = swell(p), c = Math.cos(HOLD.tilt), s = Math.sin(HOLD.tilt), pulse = Math.cos((p.t / p.beat) * Math.PI * 2);
  const at = (n: Note | null) => (n ? ((n.pitch * 5) % 12) / 12 : 0.3), fret = (0.52 - lerp(lerp(at(g.was), 0.3, g.rest), at(g.next), g.move) * 0.2) * (part === 'bass' ? 1.2 : 1), sway = e * 0.022 * Math.sin((p.t / p.beat) * Math.PI), reach = part === 'bass' ? 0.03 : 0.07;
  return { left: { x: HOLD.x + fret * c + sway, y: HOLD.y + fret * s - 0.035, z: HOLD.z + 0.05 }, right: { x: HOLD.x - 0.03, y: HOLD.y + 0.02 + reach * (g.up * 2 - 1), z: HOLD.z + 0.075 }, sit: 0, nod: 0.1 + e * 0.1 * pulse, lean: 0.02, sway, bounce: e * (0.1 + 0.08 * pulse) };
}

function pianist(p: Playing): Act {
  const T = TRACKS[p.song], e = swell(p), hand = (k: Track, side: 1 | -1, mid: number): Vec3 => { const g = glide(k, when(p)), n = lerp(lerp(g.was?.pitch ?? mid, mid, g.rest), g.next?.pitch ?? mid, g.move); return { x: clamp(side * 0.16 - (n - mid) * 0.018, -0.46, 0.46), y: KEYS.y + 0.055 + 0.045 * g.up, z: KEYS.z - 0.05 }; };
  return { left: hand(T.chord, 1, 60), right: hand(T.tune, -1, 79), sit: 0, nod: 0.1 + e * (0.06 + 0.08 * Math.cos((p.t / p.beat) * Math.PI * 2)), lean: 0.03, sway: e * 0.03 * Math.sin((p.t / p.beat) * Math.PI * 0.5), bounce: e * 0.05 };
}
export const perform = (part: Part, p: Playing): Act => (part === 'drums' ? drummer(p) : part === 'keys' ? pianist(p) : strings(p, part));

/** Слухач: хитає головою, дехто плескає в такт; після пісні плескають усі */
export function enjoy(seed: number, p: Playing, after: number): Act {
  const own = (seed % 97) / 97, beat = p.t / p.beat, claps = p.on ? seed % 4 === 0 && beat > 24 + own * 20 && beat % 64 < 40 : after < 3.2 + own * 2.4, on = p.on ? 1 : 0;
  // долоні сходяться на другу й четверту долю, а після пісні кожен плескає у своєму темпі
  const swing = p.on ? ((beat - 1) * Math.PI) / 2 : (after * (3.6 + own) + own) * Math.PI, gap = 0.03 + 0.1 * Math.min(1, 1.6 * Math.abs(Math.sin(swing))), y = 1.14 + own * 0.08;
  return { left: claps ? { x: gap, y, z: 0.3 } : null, right: claps ? { x: -gap, y: y - 0.02, z: 0.3 } : null, sit: 0, nod: on * (0.05 + (0.05 + own * 0.09) * Math.cos(beat * Math.PI * 2)), lean: 0, sway: on * (0.012 + 0.02 * own) * Math.sin(beat * Math.PI + (seed % 2) * 0.5), bounce: on * own * 0.07 * (1 + Math.cos(beat * Math.PI * 2)) };
}
