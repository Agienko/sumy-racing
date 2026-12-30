import { BAND } from '../config/band.ts';
import { PARTS } from '../band/score.ts';
import type { Drum, Note, Song } from '../band/score.ts';
import { clamp } from '../core/types.ts';
import { beat, chime, claps, dice, pluck, RATE } from './synth.ts';

/** Що треба знати про гурт, щоб його почути */
export interface Concert { stage: { x: number; z: number }; song: Song; show: number; /** Секунди від початку пісні */ clock: number; playing: boolean; after: number; /** Хто з чотирьох зараз грає */ on: readonly boolean[]; crowd: number }
interface Tone { buffer: AudioBuffer; pitch: number }

const LEVEL = { drums: 0.62, guitar: 0.17, bass: 0.5, keys: 0.2 } as const, LOUD: Record<Drum, number> = { kick: 1, snare: 0.62, hat: 0.2, open: 0.24, crash: 0.4, ride: 0.22, tom: 0.7, floor: 0.8, stick: 0.45 };
/** На скільки секунд наперед віддаємо ноти браузеру */
const AHEAD = 0.18;

/** Гурт наживо: ноти з партитури лунають тієї ж миті, коли музикант б'є по струнах. Записів немає, інструменти рахує synth.ts. */
export class BandSound {
  private readonly ctx: BaseAudioContext; private readonly out: GainNode; private readonly pan: StereoPannerNode; private readonly air: BiquadFilterNode; private readonly strum: GainNode;
  private readonly parts: GainNode[]; private readonly drums: Record<Drum, AudioBuffer>; private readonly guitar: Tone[]; private readonly bass: Tone[]; private readonly keys: Tone[]; private readonly clap: AudioBuffer[];
  private readonly random = dice(77);
  private show = -1; private next = 0; private zero = 0; private clapped = 0; private heard = false;

  constructor(ctx: BaseAudioContext, to: AudioNode) {
    this.ctx = ctx;
    const buf = (d: Float32Array<ArrayBuffer>) => { const b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); return b; };
    this.air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 12000, Q: 0.5 }); this.pan = new StereoPannerNode(ctx); this.out = new GainNode(ctx, { gain: 0 });
    this.air.connect(this.pan).connect(this.out).connect(to);
    this.parts = PARTS.map((p) => { const g = new GainNode(ctx, { gain: LEVEL[p] }); if (p !== 'guitar') g.connect(this.air); return g; });
    // гітарний комбік: легкий перевантаж і глухий динамік
    const curve = new Float32Array(513); for (let i = 0; i < 513; i++) curve[i] = Math.tanh((i / 256 - 1) * 2.4) * 0.8;
    const drive = new WaveShaperNode(ctx, { curve, oversample: '2x' }), hot = new GainNode(ctx, { gain: 0.42 });
    hot.connect(drive).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 130 })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3600, Q: 0.8 })).connect(this.parts[1]).connect(this.air);
    this.strum = hot;
    this.drums = Object.fromEntries((Object.keys(LOUD) as Drum[]).map((d, i) => [d, buf(beat(d, 40 + i))])) as Record<Drum, AudioBuffer>;
    this.guitar = [50, 58, 66].map((pitch, i) => ({ pitch, buffer: buf(pluck(pitch, 2.4, 0.55, 60 + i)) })); this.bass = [28, 36, 44].map((pitch, i) => ({ pitch, buffer: buf(pluck(pitch, 2.8, 0.2, 70 + i)) })); this.keys = [57, 69, 81].map((pitch) => ({ pitch, buffer: buf(chime(pitch, 3)) }));
    this.clap = [1, 2, 3].map((s) => buf(claps(s)));
  }

  update(b: Concert | null, ear: { x: number; z: number; rx: number; rz: number }): void {
    const S = BAND.sound, now = this.ctx.currentTime, d = b ? Math.hypot(b.stage.x - ear.x, b.stage.z - ear.z) : 1e9, set = (p: AudioParam, v: number, slow = 0.08) => p.setTargetAtTime(v, now, slow);
    if (!b || d > S.far) { if (this.heard) { this.heard = false; set(this.out.gain, 0); } this.show = -1; return; }
    this.heard = true;
    set(this.out.gain, (S.volume / (1 + (d / S.half) ** 1.7)) * Math.min(1, (S.far - d) / 25)); set(this.air.frequency, 1300 + 11000 / (1 + d / 18)); set(this.pan.pan, clamp((((b.stage.x - ear.x) * ear.rx + (b.stage.z - ear.z) * ear.rz) / Math.max(7, d)) * 0.8, -1, 1));
    this.parts.forEach((g, i) => set(g.gain, b.on[i] ? LEVEL[PARTS[i]] : 0, 0.03));
    // годинник гри й годинник звуку: підводимо, лише коли розійшлися помітно, інакше ритм тремтів би
    const zero = now - b.clock;
    if (this.show !== b.show || Math.abs(zero - this.zero) > 0.07) { this.zero = zero; if (this.show !== b.show) { this.show = b.show; this.clapped = b.after > 0 ? b.after : 0; const i = b.song.notes.findIndex((n) => n.t >= b.clock - 0.02); this.next = i < 0 ? b.song.notes.length : i; } }
    for (const N = b.song.notes; this.next < N.length && this.zero + N[this.next].t < now + AHEAD; this.next++) { const at = this.zero + N[this.next].t; if (at > now - 0.05) this.play(N[this.next], Math.max(now, at)); }
    // оплески: кожен слухач плескає кілька секунд
    if (b.after > 0 && b.after < 5) { for (; this.clapped < b.after + 0.1; this.clapped += 1 / (3.8 * Math.max(1, b.crowd))) if (b.crowd && this.random() < 1.3 - b.after / 5) this.hit(this.clap[Math.floor(this.random() * 3)], now + this.random() * 0.1, 0.05 + this.random() * 0.07, 0.85 + this.random() * 0.4, this.air); }
  }

  private hit(buffer: AudioBuffer, at: number, volume: number, rate: number, to: AudioNode, stop = 0): void {
    const src = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate }), g = new GainNode(this.ctx, { gain: volume });
    src.connect(g).connect(to); src.start(at);
    if (stop) { g.gain.setValueAtTime(volume, at + stop); g.gain.setTargetAtTime(0, at + stop, 0.035); src.stop(at + stop + 0.25); }
  }

  private play(n: Note, at: number): void {
    if (n.part === 'drums') { this.hit(this.drums[n.drum!], at, LOUD[n.drum!] * n.vel, 0.985 + this.random() * 0.03, this.parts[0]); return; }
    const set = this[n.part], tone = set.reduce((a, b) => (Math.abs(b.pitch - n.pitch) < Math.abs(a.pitch - n.pitch) ? b : a));
    this.hit(tone.buffer, at, n.vel * (0.94 + this.random() * 0.06), 2 ** ((n.pitch - tone.pitch) / 12), n.part === 'guitar' ? this.strum : this.parts[PARTS.indexOf(n.part)], n.len);
  }
}
