import { MODELS, PAINTS, PARKED, TRAFFIC as T } from '../config/traffic.ts';
import type { Terrain } from '../core/terrain.ts';
import { clamp, mixPose } from '../core/types.ts';
import type { Pose, Quat, Vec3 } from '../core/types.ts';
import { Network, spot } from './Network.ts';
import type { Spot, TrafficData } from './Network.ts';
import { TROLLEY } from '../config/trolley.ts';
import { Overhead } from './Overhead.ts';
import type { Hook } from './Overhead.ts';
import { Signals } from './Signals.ts';

/** Прямокутник машини згори */
export interface Box { x: number; z: number; ux: number; uz: number; hl: number; hw: number; v: number }
/** below: гравець у підземному переході, на вулиці його немає */
export interface Player extends Box { still: number; below?: boolean }
/** drive їде сама; hit щойно вдарили; wreck розбита; parked стоїть біля тротуару, її ніхто не чіпав */
export type Mode = 'drive' | 'hit' | 'wreck' | 'parked';

export interface TrafficCar extends Box {
  id: number; model: number; paint: number; mode: Mode;
  /** Без водія: була припаркована */
  empty?: boolean;
  path: number; s: number; prev: number;
  /** Лише в тролейбуса: пройдені шляхи (останній перший), задня вісь, що котиться за передньою, і де штанги торкаються дротів */
  trail: number[]; rear: { x: number; z: number } | null; hook: Hook | null; lastHook: Hook | null;
  /** Наступні шляхи за поточним */
  plan: number[];
  /** Зсув ліворуч від середини смуги та бажаний зсув */
  off: number; goal: number;
  /** Куди зараз хилиться від смуги (метрів убік на метр уперед) і радіус дуги, якою об'їжджає */
  slope: number; turn: number; curve: number;
  temper: number;
  /** Скільки секунд стоїть; скільки чекає за нерухомою перешкодою */
  wait: number; stuck: number;
  /** Стоїть на червоний */
  held: boolean;
  block: Box | null;
  accel: number; steer: number; spin: number;
  pose: Pose; last: Pose;
  /** Звідки плавно вирівнюємось після удару та скільки лишилось, с */
  from: Pose | null; ease: number;
  /** Після удару: час і найбільший поштовх, м/с */
  hitTime: number; hitPower: number;
}

/** Плавний зсув уздовж смуги: дуга сталого радіуса, як від керма. Повертає новий зсув і нахил через ds метрів. */
function bend(off: number, slope: number, goal: number, v: number, turn: number, ds: number, out: { off: number; slope: number }): void {
  const k = Math.min(1 / turn, T.sideways / (v * v + 0.01)), e = goal - off;
  if (Math.abs(e) < 0.03 && Math.abs(slope) < 0.03) { out.off = goal; out.slope = slope - clamp(slope, -k * ds, k * ds); return; }
  const want = Math.sign(e) * Math.min(0.6, Math.sqrt(1.3 * k * Math.abs(e)));
  out.slope = slope + clamp(want - slope, -k * ds, k * ds); out.off = off + ((slope + out.slope) / 2) * ds;
}

const wreckish = (b: Box | null, player: Player): boolean => !!b && (b === player ? player.still > 1.5 : 'mode' in b && (b as TrafficCar).mode !== 'drive');

/** Рух машин довкола гравця. Нічого не знає про рендер і фізичний рушій. */
export class Traffic {
  readonly cars: TrafficCar[] = [];
  readonly net: Network;
  private readonly overhead: Overhead;
  readonly signals: Signals;
  time = 0;
  /** Хто стоїть припаркований біля точки: водії зважають на них, коли об'їжджають перешкоду. Заповнює Game */
  parked: ((x: number, z: number, r: number) => readonly Box[]) | null = null;
  /** Люди на проїзній частині: для водіїв це перешкоди */
  people: readonly Box[] = [];
  /** Переходи на шляху: де саме та чи треба там когось пропустити. Заповнює People. */
  zebras: ReadonlyMap<number, readonly { s: number; stop: boolean }[]> = new Map();
  private readonly terrain: Terrain;
  private readonly random: () => number;
  private readonly lanes: number[]; private readonly weights: number[];   private nextId = 1; private spawnTime = 0;
  private near: { x: number; z: number; lanes: number[]; weights: number[]; weight: number } | null = null;
  /** Хто на шляху. Довга машина, що вже виїхала з перехрестя, а хвіст ще там, числиться на обох */
  private readonly on = new Map<number, { car: TrafficCar; s: number }[]>();
  /** Хто збирається їхати через поворот і скільки йому лишилось */
  private readonly soon = new Map<number, { car: TrafficCar; d: number }[]>();
  private readonly a: Spot = spot(); private readonly b: Spot = spot(); private readonly w = { off: 0, slope: 0 };

  constructor(data: TrafficData, terrain: Terrain, random: () => number = Math.random) {
    this.net = new Network(data); this.overhead = new Overhead(data.wires); this.signals = new Signals(data); this.terrain = terrain; this.random = random;
    this.lanes = data.paths.flatMap((p, i) => (!p.junction && !p.dead && this.net.len[i] > 14 ? [i] : []));
    this.weights = this.lanes.map((i) => this.net.len[i] * (data.paths[i].rank >= 40 ? 2 : 1));
  }

  /** Крок руху. seen: чи точка в кадрі */
  step(dt: number, player: Player, seen: (x: number, z: number) => boolean): void {
    this.time += dt;
    this.signals.update(this.time);
    this.index();
    for (const c of this.cars) if (c.mode === 'drive') this.think(c, player);
    for (const c of this.cars) { c.last = c.pose; c.lastHook = c.hook; if (c.mode === 'drive') this.move(c, dt, player); else c.hitTime += dt; if (this.wired(c)) c.hook = this.overhead.hook(c, this.net); }
    this.recycle(player, seen);
    if ((this.spawnTime -= dt) <= 0) { this.spawnTime = T.spawnEvery; if (this.cars.reduce((n, c) => n + (c.empty ? 0 : 1), 0) < T.count) this.spawn(player, seen, false); }
  }

  /** Заповнити вулиці на старті, поки гравець ще нічого не бачить */
  fill(player: Player): void { for (let i = 0; i < T.count * 6 && this.cars.length < T.count; i++) this.spawn(player, () => false, true); }

  /** Зачеплена припаркована машина. Коли їх забагато, найдальша зникає */
  join(c: TrafficCar, player: { x: number; z: number }): void {
    const all = this.cars.filter((o) => o.empty), d = (o: Box) => Math.hypot(o.x - player.x, o.z - player.z);
    if (all.length >= PARKED.loose) this.cars.splice(this.cars.indexOf(all.reduce((a, b) => (d(b) > d(a) ? b : a))), 1);
    this.cars.push(c);
  }

  /** Прибрати машини, що заважають поставити гравця */
  clear(x: number, z: number, r: number): void { for (let i = this.cars.length; i--;) { const c = this.cars[i]; if (Math.hypot(c.x - x, c.z - z) < r + Math.max(0, c.hl - 2.8)) this.cars.splice(i, 1); } }

  // ---------- хто де ----------
  private index(): void {
    this.on.clear(); this.soon.clear();
    for (const c of this.cars) {
      if (c.mode !== 'drive') continue;
      push(this.on, c.path, { car: c, s: c.s });
      if (c.prev >= 0 && c.s < c.hl) push(this.on, c.prev, { car: c, s: c.s + this.net.len[c.prev] });
      let d = this.net.len[c.path] - c.s - c.hl;
      for (const n of c.plan) { if (d > 70) break; if (this.net.paths[n].junction) push(this.soon, n, { car: c, d }); d += this.net.len[n]; }
    }
  }

  private extend(c: TrafficCar): void {
    let d = this.net.len[c.path] - c.s;
    for (const n of c.plan) d += this.net.len[n];
    while (d < 75) {
      const last = c.plan.length ? c.plan[c.plan.length - 1] : c.path, all = this.net.paths[last].next, fit = all.filter((o) => this.fits(c.model, o)), opts = fit.length || this.wired(c) ? fit : all;
      if (!opts.length) return;
      // прямо їдуть частіше, ніж повертають
      const w = opts.map((o) => (this.net.paths[o].turn === 0 ? 2.5 : 1)); let r = this.random() * w.reduce((x, y) => x + y, 0), k = 0;
      while (k < w.length - 1 && (r -= w[k]) > 0) k++;
      c.plan.push(opts[k]); d += this.net.len[opts[k]];
    }
  }

  /** Чи їздить така модель цим шляхом */
  private fits(model: number, path: number): boolean { const r = MODELS[model].route, p = this.net.paths[path]; return !r || (r === 'wire' ? p.wire !== undefined : p.rank >= 30); }
  private wired(c: TrafficCar): boolean { return MODELS[c.model].route === 'wire'; }

  /** Наскільки тролейбус бере вбік через повороти позаду, тут і попереду; s від початку поточного шляху */
  private swing(c: TrafficCar, s: number): number {
    if (!this.wired(c)) return 0;
    const net = this.net; let v = net.swing(c.path, s), at = 0;
    for (const id of c.trail) { at -= net.len[id]; v += net.swing(id, s - at); }
    at = net.len[c.path];
    for (const id of c.plan) { if (at - s > 16) break; v += net.swing(id, s - at); at += net.len[id]; }
    return v;
  }

  /** Точка на маршруті за s від початку поточного шляху; s < 0 = ще на попередньому */
  private along(c: TrafficCar, s: number, out: Spot): Spot {
    let id = c.path;
    if (s < 0 && c.prev >= 0) return this.net.at(c.prev, this.net.len[c.prev] + s, out);
    for (const n of c.plan) { if (s <= this.net.len[id]) break; s -= this.net.len[id]; id = n; }
    return this.net.at(id, s, out);
  }

  // ---------- рішення водія ----------
  private think(c: TrafficCar, player: Player): void {
    this.extend(c);
    const net = this.net, reach = (c.v * c.v) / (2 * T.brake) + c.v * T.headway + 9, bypass = Math.abs(c.off) > 0.6 || Math.abs(c.goal) > 0.6, weaving = Math.abs(c.goal - c.off) > 0.4 || Math.abs(c.slope) > 0.06;
    // швидкість: ліміт, вигини попереду
    let v0 = net.paths[c.path].v * c.temper; const slow = this.wired(c) ? TROLLEY.corner : 1;
    { let id = c.path, base = -c.s, k = 0; for (let d = 0; d < reach; d += 1.5) { while (d - base > net.len[id] && k < c.plan.length) { base += net.len[id]; id = c.plan[k++]; } v0 = Math.min(v0, Math.sqrt((net.limit(id, d - base) * slow) ** 2 + 3.2 * Math.max(0, d - 2))); } }
    if (c.goal !== 0) v0 = Math.min(v0, T.bypassSpeed);
    if (weaving && c.turn < 30) v0 = Math.min(v0, Math.sqrt(T.sideways * c.turn));
    let acc = c.v > v0 ? Math.max(-T.brake * 1.4, (v0 - c.v) / 0.3) : T.accel * (1 - (c.v / Math.max(0.5, v0)) ** 4);
    const keep = (gap: number, v: number, s0: number) => { const want = s0 + Math.max(0, c.v * T.headway * (s0 < 1 ? 0.5 : 1) + (c.v * (c.v - v)) / (2 * Math.sqrt(T.accel * T.brake))); acc = Math.min(acc, gap < s0 * 0.6 && v < 0.5 ? -T.maxBrake : T.accel * (1 - (c.v / Math.max(0.5, v0)) ** 4 - (want / Math.max(0.3, gap)) ** 2)); };
    // хто попереду
    c.block = null;
    const seen = this.scan(c, reach, player);
    if (seen) { const still = wreckish(seen.box, player); keep(seen.gap, seen.v, still && !bypass ? T.gapToWreck : seen.box === player && seen.v < 1 && !c.held && !bypass ? T.gapToPlayer : T.gap); if (seen.gap < (still ? T.lookAhead : 12)) c.block = seen.box; }
    // світлофори й перехрестя
    c.held = false;
    let id = c.path, base = -c.s;
    for (let k = 0; base < reach + c.hl && k <= c.plan.length; k++) {
      const p = net.paths[id], start = base - c.hl;
      if (k > 0 && p.junction && start > -0.5 && !this.clearTurn(c, id, start)) { keep(start, 0, 0.6); break; }
      if (p.sig !== undefined) {
        const light = this.signals.state[p.sig], d = base + p.stop! - c.hl;
        if (d > -0.8 && light !== 2 && (light !== 3 || d > (c.v * c.v) / (2 * 3.2))) { keep(d + 0.3, 0, 0.6); c.held = d < 4 && c.v < 1; if (d < 25) c.held = true; break; }
      }
      let yields = false;
      for (const z of this.zebras.get(id) ?? []) { const d = base + z.s - 3.2 - c.hl; if (z.stop && d > -0.8 && d > (c.v * c.v) / (2 * 4.5) - 0.5) { keep(d + 0.3, 0, 0.6); yields = true; } }
      if (yields) break;
      base += net.len[id]; id = c.plan[k];
      if (id === undefined) break;
    }
    c.accel = clamp(acc, -T.maxBrake, T.accel);
  }

  /** Найближча перешкода на власному шляху: проміряємо смугу завширшки з машину */
  private scan(c: TrafficCar, reach: number, player: Player): { gap: number; v: number; box: Box } | null {
    const near: Box[] = [], ahead = { ...player, x: player.x + player.ux * player.v * 0.7, z: player.z + player.uz * player.v * 0.7 };
    const test = (b: Box, from: Box = b) => { const dx = b.x - c.x, dz = b.z - c.z; if (from !== c && dx * dx + dz * dz < (reach + 4.5 + c.hl + b.hl) ** 2 && dx * c.ux + dz * c.uz > -3) near.push(b); };
    for (const o of this.cars) test(o);
    for (const o of this.people) test(o);
    if (!player.below) { test(player); if (Math.abs(player.v) > 2) test(ahead, player); }
    if (!near.length) return null;
    const p = this.a;
    const w = this.w; w.off = c.off + c.slope * c.hl; w.slope = c.slope;
    for (let d = 0; d < reach; d += 1.1) {
      this.along(c, c.s + c.hl + d, p);
      if (d > 0) bend(w.off, w.slope, c.goal, c.v, c.turn, 1.1, w);
      const off = w.off + this.swing(c, c.s + c.hl + d), x = p.x + p.uz * off, z = p.z - p.ux * off;
      for (const o of near) {
        const rx = x - o.x, rz = z - o.z;
        if (Math.abs(rx * o.ux + rz * o.uz) > o.hl + 0.35 || Math.abs(rx * o.uz - rz * o.ux) > o.hw + c.hw + 0.2) continue;
        const dot = o.ux * p.ux + o.uz * p.uz, v = o.v * dot;
        if (Math.abs(dot) < 0.5 && Math.abs(o.v) > 2 && d > c.v * 1.5 + 6) continue;   // перетинає дорогу далеко попереду, встигне
        return { gap: d, v, box: o === ahead ? player : o };
      }
    }
    return null;
  }

  /** Чи можна заїхати на перехрестя шляхом id, до якого start метрів */
  private clearTurn(c: TrafficCar, id: number, start: number): boolean {
    const p = this.net.paths[id];
    if (!p.conf) return true;
    // не блокуємо перехрестя, якщо за ним затор
    const exit = p.next[0];
    if (exit !== undefined) for (const { car: o, s } of this.on.get(exit) ?? []) if (o !== c && o.v < 1 && s - o.hl < c.hl * 2 + 2) return false;
    const eager = c.wait > 9;
    for (const [other, , a1, , b1] of p.conf) {
      for (const { car: o, s } of this.on.get(other) ?? []) if (o !== c && s - o.hl < b1 + 0.6) return false;
      const rank = this.net.paths[other].rank, mine = (start + a1 + c.hl * 2) / Math.max(c.v, 4.5) + 1.3;
      for (const { car: o, d } of this.soon.get(other) ?? []) {
        if (o === c || o.held || d < -0.5) { if (o !== c && d < -0.5) return false; continue; }
        const eta = d / Math.max(o.v, 2.5);
        if (eager && (o.v < 0.6 || eta > 2.5)) continue;
        if (rank > p.rank ? eta < mine : rank === p.rank && d < 9 && start < 9 && (o.wait > c.wait + 0.01 || (Math.abs(o.wait - c.wait) <= 0.01 && o.id < c.id))) return false;
      }
    }
    return true;
  }

  // ---------- рух ----------
  private move(c: TrafficCar, dt: number, player: Player): void {
    const net = this.net;
    c.stuck = wreckish(c.block, player) && c.goal === 0 && Math.abs(c.off) < 0.6 ? c.stuck + dt : 0;
    // бачить нерухому машину попереду: думає мить і починає об'їзд, не чекаючи повної зупинки
    if (c.stuck > T.bypassAfter && !c.held) { c.stuck -= 0.5; this.bypass(c, player); }
    c.v = Math.max(0, c.v + c.accel * dt);
    if (c.v < 0.03 && c.accel <= 0) c.v = 0;
    c.s += c.v * dt; c.spin = (c.spin + (c.v * dt) / MODELS[c.model].radius) % (Math.PI * 2);
    { const was = c.slope, ds = c.v * dt; if (ds > 0) { bend(c.off, c.slope, c.goal, c.v, c.turn, ds, this.w); c.off = this.w.off; c.slope = this.w.slope; c.curve += (clamp((c.slope - was) / ds, -0.3, 0.3) - c.curve) * Math.min(1, dt * 6); } }
    if (c.goal === 0 && Math.abs(c.off) < 0.1) c.turn = 40;
    c.wait = c.v < 0.3 ? c.wait + dt : 0;
    if (c.goal !== 0 && this.free(c, 0, -c.hl - 2.5, 18, player)) { c.goal = 0; c.turn = 14; }
    while (c.s > net.len[c.path] && c.plan.length) { c.s -= net.len[c.path]; c.prev = c.path; if (this.wired(c)) c.trail = [c.path, ...c.trail.slice(0, 3)]; c.path = c.plan.shift()!; }
    this.place(c);
    if (c.from) { c.ease -= dt; if (c.ease <= 0) c.from = null; else { const k = c.ease / 1.6; c.pose = mixPose(c.pose, c.from, k * k * (3 - 2 * k)); } }
  }

  /** Нерухома перешкода: сусідня смуга, а якщо її немає, то обережно зустрічною. Дугу беремо найпологішу з можливих. */
  private bypass(c: TrafficCar, player: Player): void {
    const net = this.net, p = net.paths[c.path], rest = net.len[c.path] - c.s, box = c.block;
    if (!box) return;
    const arcs = c.v > 3 ? [30] : this.wired(c) ? [14, 9, 7] : c.wait > T.squeezeAfter ? [14, 9, 6, 4, 2.6] : [14, 9, 6, 4.5], turn = c.turn, slope = c.slope;
    if (!p.junction && rest > 24) for (const id of [p.left, p.right]) {
      if (id < 0 || net.paths[id].dead || (this.wired(c) && !this.fits(c.model, id))) continue;
      const to = net.project(id, c.x, c.z), was = { path: c.path, s: c.s, off: c.off, plan: c.plan, prev: c.prev };
      c.path = id; c.s = to.s; c.off = to.off; c.plan = []; c.prev = -1; this.extend(c);
      if (this.free(c, 0, -14, 20, player)) for (const arc of arcs) if (this.sweep(c, 0, arc, player)) { c.goal = 0; c.turn = arc; c.stuck = 0; return; }
      Object.assign(c, was, { turn, slope });
    }
    const twoWay = this.lanes.some((o) => o !== c.path && !p.junction && this.opposite(c, o));
    // ліва смуга поза дротами: зовсім туди тролейбус не переходить, а лише висувається й повертається під свій дріт
    const lean = !p.junction && this.wired(c) && p.left >= 0 && !net.paths[p.left].dead && !this.fits(c.model, p.left), wide = twoWay || lean;
    // зсув рівно такий, щоб розминутися з перешкодою, а не завжди на цілу смугу
    const ahead = this.along(c, c.s + (box.x - c.x) * c.ux + (box.z - c.z) * c.uz, this.b), side = (box.x - ahead.x) * ahead.uz - (box.z - ahead.z) * ahead.ux, turned = Math.abs(box.ux * ahead.ux + box.uz * ahead.uz);
    const half = box.hw * turned + box.hl * Math.sqrt(Math.max(0, 1 - turned * turned)) + c.hw + T.bypassGap, limit = wide ? T.bypassShift : T.bypassNarrow, dist = Math.hypot(box.x - c.x, box.z - c.z);
    for (const want of wide ? [side + half] : [side + half, side - half]) {
      if (Math.abs(want) > limit + 0.5) continue;   // трохи бракує місця: їдемо з меншим просвітом
      const g = clamp(want, -limit, limit);
      if (this.free(c, g, lean ? -14 : c.hl + 9, dist + 9, player, Math.min(110, 35 + dist * 2.2))) for (const arc of arcs) if (this.sweep(c, g, arc, player)) { c.goal = g; c.turn = arc; c.stuck = 0; return; }
    }
  }

  /** Чи пройде машина дугою радіуса turn до зсуву goal, нікого не зачепивши */
  private sweep(c: TrafficCar, goal: number, turn: number, player: Player): boolean {
    const w = { off: c.off, slope: c.slope }, p = this.b, all = this.standing(c, player, T.lookAhead + 12);
    for (let d = 0; d < T.lookAhead + 6; d += 0.7) {
      bend(w.off, w.slope, goal, c.v, turn, 0.7, w); this.along(c, c.s + d + 0.7, p);
      // передній і задній кути: ніс на дузі виступає вбік
      const n = Math.hypot(1, w.slope), ux = (p.ux + p.uz * w.slope) / n, uz = (p.uz - p.ux * w.slope) / n, x = p.x + p.uz * w.off, z = p.z - p.ux * w.off;
      for (const o of all) {
        if (o === c || Math.abs(o.x - x) + Math.abs(o.z - z) > 8 + c.hl + o.hl) continue;
        for (const k of [c.hl, 0]) { const rx = x + ux * k - o.x, rz = z + uz * k - o.z; if (Math.abs(rx * o.ux + rz * o.uz) < o.hl + 0.3 && Math.abs(rx * o.uz - rz * o.ux) < o.hw + c.hw + 0.25) return false; }
      }
    }
    return true;
  }

  /** Усі, кого можна зачепити під час об'їзду */
  private standing(c: TrafficCar, player: Player, r: number): Box[] { const all: Box[] = [...this.cars, ...(this.parked?.(c.x, c.z, r) ?? [])]; if (!player.below) all.push(player); return all; }

  private opposite(c: TrafficCar, lane: number): boolean {
    const q = this.net.project(lane, c.x, c.z); this.net.at(lane, q.s, this.b);
    return this.b.ux * c.ux + this.b.uz * c.uz < -0.8 && Math.hypot(this.b.x - c.x, this.b.z - c.z) < 5.5;
  }

  /** Чи вільна смуга зі зсувом off від from до to м; oncoming: чи не їде хтось назустріч */
  private free(c: TrafficCar, off: number, from: number, to: number, player: Player, oncoming = 0): boolean {
    const p = this.b, all = this.standing(c, player, to + c.hl + 6);
    for (let d = from; d <= Math.max(to, oncoming); d += 1.5) {
      this.along(c, c.s + d, p);
      const x = p.x + p.uz * off, z = p.z - p.ux * off;
      for (const o of all) {
        if (o === c) continue;
        const rx = x - o.x, rz = z - o.z;
        if (Math.abs(rx * o.ux + rz * o.uz) > o.hl + 0.4 || Math.abs(rx * o.uz - rz * o.ux) > o.hw + c.hw + 0.15) continue;
        if (d <= to || (o.v > 0.5 && o.ux * p.ux + o.uz * p.uz < -0.5)) return false;
      }
    }
    return true;
  }

  /** Положення машини за двома осями: так вона плавно вписується в поворот і лежить на схилі */
  private place(c: TrafficCar): void {
    const m = MODELS[c.model], long = this.wired(c), f = this.along(c, c.s + m.front, this.a), r = this.along(c, c.s + m.rear, this.b), sw = long ? this.swing(c, c.s + m.front) : 0;
    const fo = c.off + c.slope * m.front + sw, ro = c.off + c.slope * m.rear; let fx = f.x + f.uz * fo, fz = f.z - f.ux * fo, rx = r.x + r.uz * ro, rz = r.z - r.ux * ro;
    if (long && sw) {   // бік рахуємо від згладженого напрямку: на вершинах ламаної він стрибає, і машину сіпало б
      const x = f.x, z = f.z, a = this.along(c, c.s + m.front - 1.5, this.b), ax = a.x, az = a.z, b = this.along(c, c.s + m.front + 1.5, this.b), n = Math.hypot(b.x - ax, b.z - az) || 1;
      fx = x + ((b.z - az) / n) * fo; fz = z - ((b.x - ax) / n) * fo;
    }
    if (long) {   // задні колеса не кермують: вісь тягнеться за передньою й зрізає кут
      const o = c.rear ?? { x: rx, z: rz }, k = (m.front - m.rear) / (Math.hypot(fx - o.x, fz - o.z) || 1);
      rx = fx - (fx - o.x) * k; rz = fz - (fz - o.z) * k; c.rear = { x: rx, z: rz };
    }
    const l = Math.hypot(fx - rx, fz - rz) || 1, ux = (fx - rx) / l, uz = (fz - rz) / l;
    const k = -m.rear / (m.front - m.rear);
    c.x = rx + (fx - rx) * k; c.z = rz + (fz - rz) * k; c.ux = ux; c.uz = uz;
    c.steer = clamp(Math.atan2(f.ux * uz - f.uz * ux, f.ux * ux + f.uz * uz) + Math.atan(c.curve * (m.front - m.rear)) + Math.atan(c.slope) + (long ? Math.atan(this.swing(c, c.s + m.front + 0.5) * 2 - sw * 2) : 0), long ? -0.85 : -0.6, long ? 0.85 : 0.6);
    const h = (x: number, z: number) => this.terrain.height(x, z), yf = h(fx, fz), yr = h(rx, rz), w = m.track, yl = h(c.x + uz * w, c.z - ux * w), yR = h(c.x - uz * w, c.z + ux * w);
    c.pose = { p: { x: c.x, y: yr + (yf - yr) * k, z: c.z }, q: basis({ x: ux * l, y: yf - yr, z: uz * l }, { x: uz * 2 * w, y: yl - yR, z: -ux * 2 * w }) };
  }

  /** Після удару положенням керує фізика */
  follow(c: TrafficCar, pose: Pose, v: Vec3): void {
    const { q, p } = pose, fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(fx, fz) || 1;
    c.pose = pose; c.x = p.x; c.z = p.z; c.ux = fx / l; c.uz = fz / l; c.v = v.x * c.ux + v.z * c.uz; c.accel = 0;
  }

  knock(c: TrafficCar, power: number): void { if (c.mode === 'drive') { c.mode = 'hit'; c.hitTime = 0; c.hitPower = 0; c.goal = 0; } c.hitPower = Math.max(c.hitPower, power); if (c.hitPower > T.wreckAt) c.mode = 'wreck'; }

  /** Легкий удар, машина ціла й стоїть у своїй смузі: водій їде далі */
  resume(c: TrafficCar): boolean {
    const q = this.net.project(c.path, c.x, c.z), s = this.net.at(c.path, q.s, this.a);
    if (Math.abs(q.off) > 1.6 || s.ux * c.ux + s.uz * c.uz < 0.97) { c.mode = 'wreck'; return false; }
    c.from = c.pose; c.ease = 1.6; c.mode = 'drive'; c.s = q.s; c.off = q.off; c.rear = null; c.slope = 0; c.curve = 0; c.turn = 14; c.goal = 0; c.v = 0; c.wait = 0; c.stuck = 0;
    return true;
  }

  // ---------- поява та зникнення ----------
  private recycle(player: Player, seen: (x: number, z: number) => boolean): void {
    let wrecks = 0;
    for (const c of this.cars) if (c.mode !== 'drive' && !c.empty) wrecks++;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i], d = Math.hypot(c.x - player.x, c.z - player.z), end = c.mode === 'drive' && !c.plan.length && c.s + c.hl >= this.net.len[c.path] - 0.5;
      const hidden = d > T.near && !seen(c.x, c.z), old = c.mode !== 'drive' && hidden && (wrecks > T.maxWrecks || d > 150);
      if (end || d > T.far || old || (c.wait > 45 && hidden)) { this.cars.splice(i--, 1); if (c.mode !== 'drive' && !c.empty) wrecks--; }
    }
  }

  /** Смуги, що хоч трохи заходять у коло появи: усе місто надто велике, щоб шукати навмання */
  private around(player: Player): { x: number; z: number; lanes: number[]; weights: number[]; weight: number } {
    const n = this.near;
    if (n && Math.hypot(player.x - n.x, player.z - n.z) < 40) return n;
    const lanes: number[] = [], weights: number[] = [], r = T.far + 10;
    this.lanes.forEach((id, k) => { const pts = this.net.paths[id].pts; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], ex = pts[i][0] - ax, ez = pts[i][1] - az, t = Math.min(1, Math.max(0, ((player.x - ax) * ex + (player.z - az) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(ax + ex * t - player.x, az + ez * t - player.z) < r) { lanes.push(id); weights.push(this.weights[k]); return; } } });
    return (this.near = { x: player.x, z: player.z, lanes, weights, weight: weights.reduce((a, b) => a + b, 0) });
  }

  private spawn(player: Player, seen: (x: number, z: number) => boolean, start: boolean): void {
    for (let tries = 0; tries < 8; tries++) {
      const near = this.around(player); if (!near.lanes.length) return;
      let r = this.random() * near.weight, k = 0;
      while (k < near.lanes.length - 1 && (r -= near.weights[k]) > 0) k++;
      const path = near.lanes[k], s = 5 + this.random() * (this.net.len[path] - 10), p = this.net.at(path, s, this.a), d = Math.hypot(p.x - player.x, p.z - player.z);
      if (d > T.far - 30 || d < (start ? 24 : seen(p.x, p.z) ? T.inView : T.near) || this.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 12.5 + c.hl)) continue;
      let m = 0, q = this.random(); while (m < MODELS.length - 1 && (q -= MODELS[m].share) > 0) m++;
      if (!this.fits(m, path) || s < MODELS[m].length / 2 + 1 || s > this.net.len[path] - MODELS[m].length / 2 - 1) m = Math.floor(this.random() * 3);   // не його вулиця чи затісно: буде легкова
      const M = MODELS[m], paints = M.paints ?? PAINTS, pose = { p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } };
      const c: TrafficCar = {
        id: this.nextId++, model: m, paint: paints[Math.floor(this.random() * paints.length)], mode: 'drive', path, s, prev: -1, trail: [], rear: null, hook: null, lastHook: null, plan: [], off: 0, goal: 0, slope: 0, turn: 40, curve: 0, temper: T.temper[0] + this.random() * (T.temper[1] - T.temper[0]), wait: 0, stuck: 0, held: false, block: null,
        accel: 0, steer: 0, spin: 0, pose, last: pose, from: null, ease: 0, hitTime: 0, hitPower: 0, x: p.x, z: p.z, ux: p.ux, uz: p.uz, hl: M.length / 2, hw: M.width / 2, v: 0,
      };
      this.extend(c); this.place(c); c.last = c.pose; if (this.wired(c)) c.hook = c.lastHook = this.overhead.hook(c, this.net); c.v = Math.min(this.net.limit(path, s) * 0.6, Math.sqrt(2 * 1.5 * Math.max(0, (this.net.paths[path].stop ?? this.net.len[path]) - s - c.hl - 1)));
      this.cars.push(c);
      return;
    }
  }

  /** Поворотники: -1 праворуч, 1 ліворуч, 2 аварійка */
  blink(c: TrafficCar): number {
    if (c.mode !== 'drive') return c.empty ? 0 : 2;   // аварійку вмикає водій
    if (Math.abs(c.goal - c.off) > 0.5) return c.goal > c.off ? 1 : -1;
    if (this.net.paths[c.path].junction) return this.net.paths[c.path].turn;
    const n = c.plan[0];
    return n !== undefined && this.net.len[c.path] - c.s < 30 ? this.net.paths[n].turn : 0;
  }
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V): void { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }

/** Поворот за напрямками вперед (z) та ліворуч (x) */
export function basis(f: Vec3, left: Vec3): Quat {
  const fl = 1 / Math.hypot(f.x, f.y, f.z), z = { x: f.x * fl, y: f.y * fl, z: f.z * fl };
  let y = { x: z.y * left.z - z.z * left.y, y: z.z * left.x - z.x * left.z, z: z.x * left.y - z.y * left.x }; const yl = 1 / Math.hypot(y.x, y.y, y.z); y = { x: y.x * yl, y: y.y * yl, z: y.z * yl };
  const x = { x: y.y * z.z - y.z * z.y, y: y.z * z.x - y.x * z.z, z: y.x * z.y - y.y * z.x }, t = x.x + y.y + z.z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s }; }
  if (y.y > x.x && y.y > z.z) { const s = Math.sqrt(1 + y.y - x.x - z.z) * 2; return { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s }; }
  if (x.x > z.z) { const s = Math.sqrt(1 + x.x - y.y - z.z) * 2; return { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s }; }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2; return { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 };
}
