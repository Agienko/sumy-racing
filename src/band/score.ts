/** Пісні гурту: власні мелодії, записані рядками по 16 долей на такт. Звідси беруть ноти і звук, і рухи музикантів. */
export const PARTS = ['drums', 'guitar', 'bass', 'keys'] as const;
export type Part = (typeof PARTS)[number];
export type Drum = 'kick' | 'snare' | 'hat' | 'open' | 'crash' | 'ride' | 'tom' | 'floor' | 'stick';
export interface Note { t: number; part: Part; /** Лише барабани */ drum?: Drum; /** MIDI */ pitch: number; len: number; vel: number }
export interface Song { name: string; beat: number; len: number; /** Кінець останнього акорду: далі оплески */ notes: Note[] }

type Chord = readonly [root: number, minor: 0 | 1, seventh?: number];
interface Section { chords: readonly Chord[]; times: number; drums?: string; /** Останній такт */ fill?: string; bass?: string; guitar?: string; keys?: string; /** Мелодія клавіш на весь розділ: крок, висота, довжина в шістнадцятих */ tune?: readonly (readonly [number, number, number])[] }
interface Sheet { name: string; bpm: number; swing: number; form: Section[]; last: Chord }

/** Ударні: k бочка, s малий, h хет, o відкритий хет, c креш, r райд, t і f томи; через | кілька рядків разом */
const DRUM: Record<string, Drum> = { k: 'kick', s: 'snare', h: 'hat', o: 'open', c: 'crash', r: 'ride', t: 'tom', f: 'floor' };
const E: Chord = [28, 1, 10], A: Chord = [33, 0, 10], C: Chord = [36, 0], D: Chord = [38, 0], Am: Chord = [33, 1], F: Chord = [29, 0], G: Chord = [31, 0], Bm: Chord = [35, 1], Dl: Chord = [38, 0], Al: Chord = [33, 0];

const FUNK = 'k..k..k...k.....|....s.......s..s|h.h.h.h.h.h.h.o.', ROCK = 'k.....k.k.......|....s.......s...|h.h.h.h.h.h.h.h.', REG = '........k.......|........s.......|h.h.h.hhh.h.h.h.', SURF = 'k...k...k...k...|....s.s.....s...|r.r.r.r.r.r.r.r.';
const FILL = 'k...k...k.......|s.sst.tttt..ff.f';
const SHEETS: Sheet[] = [
  { name: 'Набережна', bpm: 112, swing: 0.08, last: E, form: [
    { chords: [E, A], times: 2, drums: FUNK, bass: '0..0..7.8.7.5.3.' },
    { chords: [E, A], times: 3, drums: FUNK, fill: FILL, bass: '0..0..7.8.7.5.3.', guitar: 'D.xuD.xu.uxuD.xu', keys: '......c...c.....' },
    { chords: [C, D, E, E], times: 2, drums: ROCK, fill: FILL, bass: '0.0.0.0.5.5.8.5.', guitar: 'D--.D-u-D--.D-u-', keys: 'C---------------', tune: [[0, 76, 6], [6, 79, 2], [8, 76, 4], [12, 74, 4], [16, 74, 6], [22, 78, 2], [24, 81, 8], [32, 79, 4], [36, 78, 4], [40, 76, 8], [54, 71, 2], [56, 74, 4], [60, 74, 4], [64, 76, 6], [70, 79, 2], [72, 83, 8], [80, 81, 6], [86, 78, 2], [88, 74, 8], [96, 76, 20]] },
    { chords: [E, A], times: 2, drums: FUNK, fill: FILL, bass: '0..0..7.8.7.5.3.', guitar: 'D.xuD.xu.uxuD.xu', keys: '......c...c.....', tune: [[2, 83, 2], [4, 81, 2], [6, 79, 2], [8, 76, 6], [20, 73, 2], [22, 76, 2], [24, 79, 6], [34, 83, 2], [36, 86, 2], [38, 83, 2], [40, 81, 6], [52, 79, 4], [56, 76, 6]] },
  ] },
  { name: 'Тихий Псел', bpm: 76, swing: 0.16, last: Am, form: [
    { chords: [Am, F, C, G], times: 1, drums: REG, bass: '0...0.3.5.......', guitar: '....u.......u...' },
    { chords: [Am, F, C, G], times: 1, drums: REG, fill: 'k.......k.......|....s.s.s.ttffff', bass: '0...0.3.5.....5.', guitar: '....u.......u...', keys: '..c.c.....c.c...', tune: [[4, 76, 3], [7, 74, 1], [8, 72, 4], [12, 69, 4], [20, 72, 3], [23, 74, 1], [24, 77, 6], [36, 76, 3], [39, 74, 1], [40, 72, 4], [44, 67, 4], [52, 71, 4], [56, 74, 8]] },
    { chords: [F, G, Am, Am], times: 1, drums: 'k...k...k...k...|........s.......|h.h.h.hhh.h.h.o.', fill: 'k.......k.......|....s.s.s.ttffff', bass: '0..0..5.8...5...', guitar: '....u.......u.u.', keys: 'C-------c.......', tune: [[0, 81, 6], [6, 79, 2], [8, 77, 8], [16, 79, 6], [22, 77, 2], [24, 74, 8], [32, 76, 6], [38, 72, 2], [40, 69, 16]] },
  ] },
  { name: 'Останній тролейбус', bpm: 134, swing: 0, last: Dl, form: [
    { chords: [Dl, Al, Bm, G], times: 1, drums: SURF, guitar: 'D-u-u-u-D-u-u-u-', bass: '0---0---0---0---' },
    { chords: [Dl, Al, Bm, G], times: 2, drums: SURF, fill: FILL, bass: '0.0.5.5.8.8.5.5.', guitar: 'D-u-u-u-D-u-u-u-', keys: '..c...c...c...c.', tune: [[0, 78, 4], [4, 81, 4], [8, 86, 6], [14, 85, 2], [16, 81, 8], [24, 76, 6], [32, 78, 4], [36, 83, 4], [40, 81, 6], [46, 78, 2], [48, 74, 12], [64, 78, 4], [68, 81, 4], [72, 86, 6], [78, 88, 2], [80, 85, 8], [88, 81, 6], [96, 83, 4], [100, 81, 4], [104, 78, 6], [110, 76, 2], [112, 74, 12]] },
    { chords: [G, Al, Bm, Bm], times: 1, drums: 'k.......k.......|........s.......|r...r...r...r...', bass: '0-------5-------', guitar: 'D-------D-------', keys: 'C---------------' },
    { chords: [G, Al, Dl, Dl], times: 2, drums: ROCK, fill: FILL, bass: '0.0.0.0.5.5.8.5.', guitar: 'D-D-u-uuD-D-u-uu', keys: 'C-------C-------', tune: [[0, 83, 6], [6, 81, 2], [8, 79, 4], [12, 83, 4], [16, 81, 6], [22, 79, 2], [24, 76, 8], [32, 78, 4], [36, 81, 4], [40, 86, 14], [64, 88, 6], [70, 86, 2], [72, 83, 4], [76, 79, 4], [80, 85, 6], [86, 83, 2], [88, 81, 8], [96, 86, 24]] },
  ] },
];

const STEP: Record<string, number> = { 0: 0, 5: 7, 8: 12 };
const triad = ([, minor, seventh]: Chord): number[] => [0, minor ? 3 : 4, 7, ...(seventh ? [seventh] : [])];
/** Акорд у зручному для інструмента місці: ноти від low угору */
const voiced = (c: Chord, low: number, count: number): number[] => { const set = triad(c).map((s) => (c[0] + s) % 12), out: number[] = []; for (let n = low; out.length < count; n++) if (set.includes(n % 12)) out.push(n); return out; };
/** Скільки кроків звучить нота: доки в рядку риски */
const held = (row: string, i: number): number => { let n = 1; while (row[i + n] === '-') n++; return n; };

function write(sheet: Sheet): Song {
  const beat = 60 / sheet.bpm, s16 = beat / 4, notes: Note[] = [], at = (step: number) => (step + (step % 2 ? sheet.swing * 2 : 0)) * s16, drum = (step: number, d: Drum, vel: number) => notes.push({ t: at(step), part: 'drums', drum: d, pitch: 0, len: 0.3, vel });
  for (let i = 0; i < 4; i++) drum(i * 4, 'stick', 0.8);   // відлік паличками
  let bar = 1;
  for (const sec of sheet.form) {
    const bars = sec.chords.length * sec.times, from = bar * 16;
    if (bar > 1) drum(from, 'crash', 0.75);
    for (let b = 0; b < bars; b++, bar++) {
      const c = sec.chords[b % sec.chords.length], base = bar * 16, beatOf = (i: number) => (i % 8 === 0 ? 1 : i % 4 === 0 ? 0.92 : 0.76);
      for (const row of ((b === bars - 1 && sec.fill) || sec.drums || '').split('|')) [...row].forEach((ch, i) => { if (DRUM[ch]) drum(base + i, DRUM[ch], beatOf(i)); });
      if (sec.bass) [...sec.bass].forEach((ch, i) => { if (ch !== '.' && ch !== '-') notes.push({ t: at(base + i), part: 'bass', pitch: c[0] + (ch === '3' ? (c[1] ? 3 : 4) : ch === '7' ? 10 : STEP[ch]), len: held(sec.bass!, i) * s16 * 0.92 + 0.04, vel: beatOf(i) }); });
      if (sec.guitar) [...sec.guitar].forEach((ch, i) => { if (!'Dux'.includes(ch)) return; const v = voiced(c, 50, 4); (ch === 'u' ? v.reverse().slice(0, 3) : v).forEach((pitch, k) => notes.push({ t: at(base + i) + k * 0.011, part: 'guitar', pitch, len: ch === 'x' ? 0.03 : held(sec.guitar!, i) * s16 * 0.95 + 0.03, vel: (ch === 'D' ? 0.9 : ch === 'u' ? 0.7 : 0.4) * beatOf(i) })); });
      if (sec.keys) [...sec.keys].forEach((ch, i) => { if (ch !== 'c' && ch !== 'C') return; for (const pitch of voiced(c, 57, 3)) notes.push({ t: at(base + i), part: 'keys', pitch, len: ch === 'C' ? held(sec.keys!, i) * s16 * 0.97 : s16 * 0.9, vel: ch === 'C' ? 0.42 : 0.5 }); });
    }
    for (const [i, pitch, n] of sec.tune ?? []) notes.push({ t: at(from + i), part: 'keys', pitch, len: n * s16 * 0.92, vel: 0.95 });
  }
  const end = bar * 16, long = 2.6;
  for (const d of ['kick', 'crash'] as const) drum(end, d, 1);
  notes.push({ t: at(end), part: 'bass', pitch: sheet.last[0], len: long, vel: 1 });
  voiced(sheet.last, 50, 5).forEach((pitch, k) => notes.push({ t: at(end) + k * 0.018, part: 'guitar', pitch, len: long, vel: 0.9 }));
  for (const pitch of voiced(sheet.last, 57, 4)) notes.push({ t: at(end), part: 'keys', pitch, len: long, vel: 0.6 });
  notes.sort((a, b) => a.t - b.t);
  return { name: sheet.name, beat, len: at(end) + long, notes };
}
export const SONGS: readonly Song[] = SHEETS.map(write);
