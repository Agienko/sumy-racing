import { SOUND as S } from '../config/sound.ts';
import { clamp, lerp } from '../core/types.ts';
import { BandSound } from './BandSound.ts';
import type { Concert } from './BandSound.ts';
import { crunch, dice, engine, glass, noise, RATE } from './synth.ts';

/** Що гра розповідає звуку щокадру. Метри, м/с. */
export interface SoundFrame {
  dt: number;
  /** Світ стоїть: тиша */
  paused: boolean; cabin: boolean;
  speed: number; /** -1..1 */ throttle: number;
  /** Ковзання шин убік або заблокованих коліс */
  slip: number; grounded: boolean;
  /** Найсильніший удар за кадр, скільки шибок розбилось, швидкість тертя кузова об стіну */
  hit: number; panes: number; scrape: number;
  /** Де слухаємо та куди «праворуч» */
  ear: { x: number; z: number; rx: number; rz: number };
  cars: readonly { id: number; x: number; z: number; v: number }[];
  /** Відстань до річки чи ставка */
  water: number;
  /** Вуличний гурт */
  band?: Concert | null;
}
interface Loop { src: AudioBufferSourceNode; gain: GainNode }
interface Voice { id: number; roll: Loop; motor: Loop; pan: StereoPannerNode; out: GainNode }
const LOW = 1500, HIGH = 3700;

/** Оберти двигуна зі швидкості й газу. У фізиці коробки немає, це лише для вуха. */
export class Gearbox {
  gear = 0; rpm: number = S.engine.idle;
  /** Скільки ще триває перемикання, с */
  shifting = 0;
  update(dt: number, speed: number, throttle: number): void {
    const E = S.engine, v = Math.abs(speed), gas = speed < -0.5 ? Math.abs(throttle) : Math.max(0, throttle), at = (g: number) => (v / E.gears[g]) * E.redline;
    this.shifting = Math.max(0, this.shifting - dt);
    if (speed < 0) this.gear = 0;
    else if (!this.shifting) {
      if (this.gear < E.gears.length - 1 && at(this.gear) > lerp(E.upCalm, E.upFull, gas)) { this.gear++; this.shifting = E.shift; }
      else if (this.gear > 0 && at(this.gear) < E.down) { this.gear--; this.shifting = E.shift * 0.6; }
    }
    // на малій швидкості зчеплення прослизає: газ чутно одразу
    const want = Math.min(E.redline, Math.max(at(this.gear), E.idle + gas * 1500 * clamp(1 - v / 9, 0, 1)));
    this.rpm += (want - this.rpm) * (1 - Math.exp(-dt * 11));
  }
}

/** Увесь звук гри на Web Audio. Про рендер і фізику не знає. */
export class Sound {
  readonly box = new Gearbox();
  private readonly ctx: BaseAudioContext;
  private readonly master: GainNode; private readonly outside: BiquadFilterNode; private readonly outGain: GainNode; private readonly body: BiquadFilterNode;
  private readonly low: Loop; private readonly high: Loop; private readonly tone: BiquadFilterNode;
  private readonly roll: Loop; private readonly hiss: Loop; private readonly skid: Loop; private readonly wind: Loop; private readonly scrape: Loop; private readonly river: Loop; private readonly city: Loop;
  private readonly voices: Voice[];
  private readonly shots: { crunch: AudioBuffer[]; glass: AudioBuffer };
  private readonly band: BandSound;
  private readonly random = dice(2026);
  private lastHit = -1; private nextBird = 2; private volume = 0.7;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const buf = (d: Float32Array<ArrayBuffer>) => { const b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); return b; };
    const filter = (type: BiquadFilterType, frequency: number, Q = 0.7) => new BiquadFilterNode(ctx, { type, frequency, Q });
    this.master = new GainNode(ctx, { gain: 0 });
    // запобіжник: кілька гучних ударів одразу не хрипітимуть
    this.master.connect(new DynamicsCompressorNode(ctx, { threshold: -10, knee: 8, ratio: 12, attack: 0.003, release: 0.18 })).connect(ctx.destination);
    this.outside = filter('lowpass', 18000); this.outGain = new GainNode(ctx); this.outside.connect(this.outGain).connect(this.master);
    this.body = filter('lowpass', 6000); this.body.connect(this.master);
    const rumble = buf(noise(3.1, 0.99, 1)), soft = buf(noise(2.7, 0.8, 2)), white = buf(noise(2.3, 0, 3)), idle = buf(engine(LOW, 4)), loud = buf(engine(HIGH, 5));
    const loop = (buffer: AudioBuffer, chain: AudioNode[]): Loop => {
      const src = new AudioBufferSourceNode(ctx, { buffer, loop: true }), gain = new GainNode(ctx, { gain: 0 });
      src.connect(gain); [gain, ...chain].reduce((a, b) => a.connect(b));
      src.start(0, this.random() * buffer.duration);
      return { src, gain };
    };
    this.tone = filter('lowpass', 700); this.tone.connect(this.body);
    this.low = loop(idle, [this.tone]); this.high = loop(loud, [this.tone]);
    this.roll = loop(rumble, [filter('lowpass', 420), this.body]); this.hiss = loop(white, [filter('bandpass', 4200, 0.45), this.outside]);
    this.skid = loop(soft, [filter('bandpass', 1150, 1.6), this.body]); this.wind = loop(soft, [filter('bandpass', 520, 0.5), this.body]);
    this.scrape = loop(white, [filter('bandpass', 2400, 1.1), this.body]);
    this.river = loop(soft, [filter('bandpass', 750, 0.4), this.outside]); this.city = loop(rumble, [filter('lowpass', 190), this.outside]);
    this.voices = Array.from({ length: S.traffic.voices }, () => {
      const pan = new StereoPannerNode(ctx), out = new GainNode(ctx, { gain: 0 }); pan.connect(out).connect(this.outside);
      return { id: -1, pan, out, roll: loop(soft, [filter('bandpass', 950, 0.5), pan]), motor: loop(idle, [filter('lowpass', 420), pan]) };
    });
    this.shots = { crunch: [11, 12, 13].map((s) => buf(crunch(s))), glass: buf(glass(14)) };
    this.band = new BandSound(ctx, this.outside);
  }

  /** 0..10 */
  setVolume(v: number): void { this.volume = (v / 10) ** 1.6; }

  update(f: SoundFrame): void {
    const now = this.ctx.currentTime, to = (p: AudioParam, v: number, slow = 0.05) => p.setTargetAtTime(v, now, slow);
    to(this.master.gain, f.paused ? 0 : this.volume, 0.08);
    if (f.paused) return;
    const v = Math.abs(f.speed), k = clamp(v / S.tyres.full, 0, 1.2), ground = f.grounded ? 1 : 0, box = this.box;
    to(this.outside.frequency, f.cabin ? S.cabin.cutoff : 18000); to(this.outGain.gain, f.cabin ? S.cabin.outside : 1); to(this.body.frequency, f.cabin ? 2600 : 6000);

    box.update(f.dt, f.speed, f.throttle);
    const gas = box.shifting ? 0.15 : Math.abs(f.throttle), rev = clamp((box.rpm - S.engine.idle) / (S.engine.redline - S.engine.idle), 0, 1), mix = clamp((box.rpm - 1900) / 1500, 0, 1), loud = S.engine.volume * (0.4 + 0.35 * rev + 0.35 * gas);
    to(this.low.src.playbackRate, box.rpm / LOW, 0.02); to(this.high.src.playbackRate, box.rpm / HIGH, 0.02);
    to(this.low.gain.gain, loud * Math.cos((mix * Math.PI) / 2)); to(this.high.gain.gain, loud * Math.sin((mix * Math.PI) / 2));
    to(this.tone.frequency, 420 + 900 * rev + 1700 * gas * (0.35 + rev));

    to(this.roll.gain.gain, S.tyres.roll * k * ground); to(this.roll.src.playbackRate, 0.7 + 0.6 * k);
    to(this.hiss.gain.gain, S.tyres.hiss * k ** 1.4 * ground); to(this.wind.gain.gain, S.wind * k * k);
    const slide = clamp((f.slip - S.skid.slip) / (S.skid.full - S.skid.slip), 0, 1);
    to(this.skid.gain.gain, S.skid.volume * slide ** 0.7 * ground, 0.04); to(this.skid.src.playbackRate, 0.85 + 0.4 * slide);
    to(this.scrape.gain.gain, S.scrape * clamp(f.scrape / 12, 0, 1), f.scrape ? 0.015 : 0.07); to(this.scrape.src.playbackRate, 0.7 + 0.5 * clamp(f.scrape / 20, 0, 1));
    to(this.river.gain.gain, S.river * clamp(1 - f.water / S.riverFar, 0, 1) ** 2, 0.4); to(this.city.gain.gain, S.city, 0.4);

    if (f.hit > S.crash.minHit && now - this.lastHit > 0.09) { this.lastHit = now; const p = clamp((f.hit - S.crash.minHit) / (S.crash.fullHit - S.crash.minHit), 0, 1); this.shot(this.shots.crunch[Math.floor(this.random() * 3)], S.crash.volume * (0.12 + 0.88 * p ** 0.8), 1.25 - 0.4 * p, 1400 + 9000 * p); }
    if (f.panes) this.shot(this.shots.glass, S.glass * Math.min(1, 0.6 + f.panes * 0.15), 0.95 + this.random() * 0.15, 16000);
    this.drive(f, to); this.band.update(f.band ?? null, f.ear);
    if ((this.nextBird -= f.dt) < 0) { this.nextBird = 1.5 + this.random() * 6; this.bird(now); }
  }

  /** Найближчі машини потоку. Голос тримається своєї машини, поки вона серед найближчих, тож звук не стрибає */
  private drive(f: SoundFrame, to: (p: AudioParam, v: number, slow?: number) => void): void {
    const near = f.cars.map((c) => ({ c, d: Math.hypot(c.x - f.ear.x, c.z - f.ear.z) })).filter((q) => q.d < S.traffic.far).sort((a, b) => a.d - b.d).slice(0, this.voices.length);
    const free = this.voices.filter((v) => !near.some((q) => q.c.id === v.id));
    for (const { c, d } of near) {
      let v = this.voices.find((q) => q.id === c.id);
      if (!v) { v = free.pop()!; v.id = c.id; }
      const w = clamp(c.v / 14, 0, 1.2), side = ((c.x - f.ear.x) * f.ear.rx + (c.z - f.ear.z) * f.ear.rz) / Math.max(4, d);
      to(v.out.gain, (S.traffic.volume / (1 + (d / S.traffic.half) ** 1.7)) * (1 - d / S.traffic.far), 0.12); to(v.pan.pan, clamp(side, -1, 1) * 0.85, 0.08);
      to(v.roll.gain.gain, w); to(v.roll.src.playbackRate, 0.75 + 0.4 * w); to(v.motor.gain.gain, 0.5); to(v.motor.src.playbackRate, 0.55 + 0.75 * ((w * 2.4) % 1) * (w > 0.02 ? 1 : 0));
    }
    for (const v of free) { v.id = -1; to(v.out.gain, 0, 0.15); }
  }

  private shot(buffer: AudioBuffer, volume: number, rate: number, cutoff: number): void {
    const src = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    src.connect(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: cutoff })).connect(new GainNode(this.ctx, { gain: volume })).connect(this.body);
    src.start();
  }

  /** Коротка пташина фраза: кілька свистів, що ковзають угору або вниз */
  private bird(now: number): void {
    const r = this.random, osc = new OscillatorNode(this.ctx, { type: 'sine' }), g = new GainNode(this.ctx, { gain: 0 }), pan = new StereoPannerNode(this.ctx, { pan: r() * 1.6 - 0.8 }), base = 2300 + r() * 1900, far = S.birds * (0.3 + 0.7 * r());
    let t = now + 0.02;
    for (let i = 0, n = 2 + Math.floor(r() * 5); i < n; i++) {
      const len = 0.05 + r() * 0.12, f = base * (0.85 + r() * 0.45);
      osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f * (0.75 + r() * 0.6), t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(far, t + len * 0.3); g.gain.linearRampToValueAtTime(0, t + len);
      t += len + 0.03 + r() * 0.09;
    }
    osc.connect(g).connect(pan).connect(this.outside); osc.start(now); osc.stop(t);
  }
}
