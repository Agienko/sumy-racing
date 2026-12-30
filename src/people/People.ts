import { FIGURES, PEOPLE as P } from '../config/people.ts';
import { BAND } from '../config/band.ts';
import type { Band, Goal } from '../band/Band.ts';
import { clamp } from '../core/types.ts';
import type { Box, Player, Traffic, TrafficCar } from '../traffic/Traffic.ts';
import { Paths } from './Paths.ts';
import type { PeopleData } from './Paths.ts';

/** walk іде; wait чекає на краю переходу; leap відскакує; land присів; stare дивиться вслід; join іде до гурту, listen слухає, play грає */
export type Mood = 'walk' | 'wait' | 'leap' | 'land' | 'stare' | 'join' | 'listen' | 'play';

export interface Person {
  id: number; figure: number;
  /** Від цього числа залежать кольори одягу, зріст і волосся */
  seed: number;
  mood: Mood; time: number;
  x: number; y: number; z: number; yaw: number;
  /** Положення на попередньому кроці: рендер малює плавно між ними */
  px: number; py: number; pz: number; pyaw: number;
  edge: number; dir: 1 | -1; s: number;
  /** Куди далі: ребро та напрямок */
  next: { edge: number; dir: 1 | -1 } | null;
  /** 0 = середина стежки, 1 = правий край */
  side: number;
  pace: number; speed: number; phase: number;
  /** Стрибок: швидкість, тривалість, висота зараз */
  vx: number; vz: number; span: number; lift: number;
  onRoad: boolean; floor: number;
  /** Поруч ріг будинку */
  tight: boolean;
  /** Найдальше пройдене місце на ребрі та скільки секунд не просувається далі */
  best: number; stuck: number;
  /** Місце біля гурту: своє в музиканта, зайняте в слухача */
  goal: Goal | null;
  /** 0..3 = музикант; на який виступ уже звертав увагу */
  role: number; heard: number;
}

/** Що люди питають у світу */
export interface Place {
  /** Висота поверхні під ногами */
  ground(x: number, z: number): number;
  /** Чи це проїзна частина */
  road(x: number, z: number, floor: number): boolean;
  /** Чи немає стіни між точками */
  clear(x0: number, z0: number, x1: number, z1: number): boolean;
  /** Чи вільно для стрибка: ні стін, ні дерев, ні лав, ні машин */
  open(x0: number, z0: number, x1: number, z1: number): boolean;
  seen(x: number, z: number): boolean;
}
interface Pole { x: number; z: number; r: number }
/** Гравець, його справжній рух (у заносі машина летить не туди, куди дивиться) та кутова швидкість: щоб не лякатися машини, яка повертає */
export interface Threat extends Player { vx: number; vz: number; turn: number }

const CELL = 6, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Люди довкола гравця. Про рендер і фізичний рушій не знає. Збити людину неможливо: вона завжди встигає відскочити. */
export class People {
  readonly list: Person[] = [];
  readonly paths: Paths;
  private readonly random: () => number;
  private readonly poles = new Map<string, Pole[]>();
  private readonly traffic: Traffic; private readonly place: Place;
  /** Хто на переході або ось-ось ступить: положення впоперек дороги та куди йде */
  private readonly using: { u: number; dir: number }[][];
  private readonly zebras = new Map<number, { s: number; stop: boolean; cross: number; u: number }[]>();
  private nearby: { x: number; z: number; edges: number[]; cum: number[] } | null = null;
  /** Гравець уздовж справжнього руху: ширший, коли летить боком */
  private readonly aim: Box = { x: 0, z: 0, ux: 1, uz: 0, hl: 2, hw: 1, v: 0 };
  readonly band: Band | null; private readonly bandEdges: number[] = [];
  private nextId = 1; private spawnTime = 0; private tick = 0;

  constructor(data: PeopleData, traffic: Traffic, place: Place, poles: Pole[], random: () => number = Math.random, band?: Band | null) {
    this.band = band ?? null;
    this.paths = new Paths(data); this.traffic = traffic; this.place = place; this.random = random;
    for (const p of poles) { const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`, l = this.poles.get(k); if (l) l.push(p); else this.poles.set(k, [p]); }
    this.using = data.crossings.map(() => []);
    data.crossings.forEach((c, cross) => { for (const [path, s] of c.paths) { const p = traffic.net.at(path, s, { x: 0, z: 0, ux: 0, uz: 0 }), z = { s, stop: false, cross, u: (p.x - c.x) * c.nx + (p.z - c.z) * c.nz }, l = this.zebras.get(path); if (l) l.push(z); else this.zebras.set(path, [z]); } });
    traffic.zebras = this.zebras;
    if (band) data.edges.forEach((e, i) => { if (e.cross === undefined && this.paths.near(i, band.stage.x, band.stage.z, 12)) this.bandEdges.push(i); });
  }

  fill(me: Threat): void { this.gather(me); for (let i = 0; i < P.count * 12 && this.list.length < P.count; i++) this.spawn(me, true); }

  /** Прибрати людей з місця, куди ставлять машину */
  clear(x: number, z: number, r: number): void { for (let i = this.list.length; i--;) if (Math.hypot(this.list[i].x - x, this.list[i].z - z) < r) this.list.splice(i, 1); }

  step(dt: number, me: Threat): void {
    this.tick++;
    if (this.band) { this.band.step(dt); this.gather(me); }
    const v = Math.hypot(me.vx, me.vz), a = this.aim; a.x = me.x; a.z = me.z; a.v = v; a.ux = v > 1 ? me.vx / v : me.ux; a.uz = v > 1 ? me.vz / v : me.uz;
    const c = Math.abs(a.ux * me.ux + a.uz * me.uz), s = Math.abs(a.ux * me.uz - a.uz * me.ux); a.hl = me.hl * c + me.hw * s; a.hw = me.hw * c + me.hl * s;
    for (const u of this.using) u.length = 0;
    for (const p of this.list) {
      p.px = p.x; p.py = p.y; p.pz = p.z; p.pyaw = p.yaw; p.time += dt;
      this.react(p, me);
      if (p.mood === 'walk' || p.mood === 'wait') { this.walk(p, dt, me); this.tempt(p); } else if (p.mood === 'join') this.join(p, dt, me); else if (p.mood === 'listen' || p.mood === 'play') this.attend(p, dt); else this.recover(p, dt, me);
      this.stand(p, dt);
      this.mark(p);
    }
    for (const l of this.zebras.values()) for (const z of l) z.stop = this.using[z.cross].some((q) => (z.u - q.u) * q.dir > -1.7);
    this.traffic.people = this.list.filter((p) => p.onRoad).map((p) => ({ x: p.x, z: p.z, ux: Math.sin(p.yaw), uz: Math.cos(p.yaw), hl: 0.35, hw: 0.35, v: p.speed }));
    for (let i = this.list.length; i--;) { const p = this.list[i], d = Math.hypot(p.x - me.x, p.z - me.z); if (d > P.far && !(d < P.far + 40 && this.place.seen(p.x, p.z)) || (p.stuck > 9 && d > P.near && !this.place.seen(p.x, p.z))) this.list.splice(i, 1); }
    if ((this.spawnTime -= dt) <= 0) { this.spawnTime = P.spawnEvery; if (this.list.length < P.count) this.spawn(me, false); }
  }

  // ---------- звична хода ----------
  private walk(p: Person, dt: number, me: Threat): void {
    const net = this.paths, e = net.edges[p.edge], crossing = e.cross !== undefined;
    if (!p.next) p.next = this.choose(p);
    const len = net.len[p.edge], s = net.project(p.edge, p.dir, p.x, p.z); p.s = Math.max(p.s - 0.5, s);
    const ahead = net.edges[p.next.edge].cross, left = len - p.s;
    // край переходу: чекаємо на свою мить
    p.mood = 'walk';
    if (ahead !== undefined && !crossing && left < 0.9 && !this.mayCross(p, ahead, me)) { p.mood = 'wait'; p.stuck = 0; this.halt(p, dt); const c = net.point(p.next.edge, p.next.dir, 2, 0); this.turn(p, Math.atan2(c.x - p.x, c.z - p.z), dt); return; }
    if (left < 0.35) { p.edge = p.next.edge; p.dir = p.next.dir; p.s = p.best = 0; p.stuck = 0; p.next = null; return; }
    const room = Math.max(0, (p.dir > 0 ? e.r : e.l)), far = P.lookAhead, over = p.s + far - len, off = -p.side * room;
    let t = net.point(p.edge, p.dir, p.s + far, off);
    if (over > 0) { const n = net.edges[p.next.edge], r = p.next.dir > 0 ? n.r : n.l; t = net.point(p.next.edge, p.next.dir, over, -p.side * r); if (ahead !== undefined && !crossing) t = net.point(p.edge, p.dir, len, 0); }
    // ріг будинку на прямій до цілі: тримаємося середини стежки, вона завжди вільна
    if ((this.tick + p.id) % 4 === 0) { const l = Math.hypot(t.x - p.x, t.z - p.z) || 1, k = 1 + 0.4 / l; p.tight = !this.place.clear(p.x, p.z, p.x + (t.x - p.x) * k, p.z + (t.z - p.z) * k); }
    if (p.tight) t = net.point(p.edge, p.dir, Math.min(len, p.s + 0.7), 0);
    let dx = t.x - p.x, dz = t.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const go = this.avoid(p, dx, dz, me), want = (crossing ? Math.max(p.pace, P.crossing) : p.pace) * go.slow;
    this.turn(p, Math.atan2(go.x, go.z), dt);
    p.speed += clamp(want * Math.max(0.15, Math.cos(wrap(Math.atan2(go.x, go.z) - p.yaw))) - p.speed, -4 * dt, 2.5 * dt);
    const x = p.x + Math.sin(p.yaw) * p.speed * dt, z = p.z + Math.cos(p.yaw) * p.speed * dt;
    p.x = x; p.z = z; p.phase += (p.speed * dt * Math.PI * 2) / P.stride;
    // не просувається: розвертається
    if (p.s > p.best + 0.25) { p.best = p.s; p.stuck = 0; } else p.stuck += dt;
    if (p.stuck > 4 && !crossing) { p.dir = -p.dir as 1 | -1; p.s = net.project(p.edge, p.dir, p.x, p.z); p.next = null; p.best = p.s; p.stuck = 0; }
  }

  private halt(p: Person, dt: number): void { p.speed = Math.max(0, p.speed - 4 * dt); p.x += Math.sin(p.yaw) * p.speed * dt * 0.3; p.z += Math.cos(p.yaw) * p.speed * dt * 0.3; p.phase += (p.speed * dt * Math.PI * 2) / P.stride; }
  private turn(p: Person, yaw: number, dt: number): void { p.yaw = wrap(p.yaw + clamp(wrap(yaw - p.yaw), -4.5 * dt, 4.5 * dt)); }

  /** На розвилці: найчастіше прямо, назад лише з глухого кута */
  private choose(p: Person): { edge: number; dir: 1 | -1 } {
    const net = this.paths, e = net.edges[p.edge], node = p.dir > 0 ? e.b : e.a, end = net.point(p.edge, p.dir, net.len[p.edge], 0), opts: { edge: number; dir: 1 | -1; w: number }[] = [];
    for (const i of net.at[node]) {
      if (i === p.edge) continue;
      const dir = net.edges[i].a === node ? 1 : -1, q = net.point(i, dir, Math.min(3, net.len[i]), 0), at = net.point(i, dir, 0, 0), l = Math.hypot(q.x - at.x, q.z - at.z) || 1;
      opts.push({ edge: i, dir, w: 0.12 + (1 + ((q.x - at.x) * end.ux + (q.z - at.z) * end.uz) / l) ** 2 * (net.edges[i].cross === undefined ? 1 : 1.6) });
    }
    if (!opts.length) return { edge: p.edge, dir: -p.dir as 1 | -1 };
    let r = this.random() * opts.reduce((a, o) => a + o.w, 0), k = 0; while (k < opts.length - 1 && (r -= opts[k].w) > 0) k++;
    return opts[k];
  }

  /** Стовпи, люди й машини, що стоять на шляху: відхиляємося вбік */
  private avoid(p: Person, dx: number, dz: number, me: Threat, reach: number = P.lookAhead): { x: number; z: number; slow: number } {
    let push = 0, slow = 1;
    const test = (x: number, z: number, r: number, hard: boolean) => {
      const rx = x - p.x, rz = z - p.z, t = rx * dx + rz * dz, m = rx * dz - rz * dx, need = r + P.radius + 0.12;   // m > 0: перешкода ліворуч
      if (t < -0.2 || t > reach + r || Math.abs(m) > need) return;
      push += (Math.abs(m) < 0.05 ? -1 : -Math.sign(m)) * (need - Math.abs(m)) * (1.7 - (t / (P.lookAhead + r)) * 0.9) / Math.max(0.5, r + 0.25);
      if (hard && t < r + 0.5 && Math.abs(m) < need * 0.6) slow = Math.min(slow, 0.35);
    };
    const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.poles.get(`${ci + i},${cj + j}`) ?? []) test(o.x, o.z, o.r, true);
    for (const o of this.list) if (o !== p && Math.abs(o.x - p.x) < 2.4 && Math.abs(o.z - p.z) < 2.4) test(o.x, o.z, 0.24, false);
    const car = (c: Box) => { if (Math.abs(c.x - p.x) < 7 && Math.abs(c.z - p.z) < 7) for (let k = -1; k <= 1; k++) test(c.x + c.ux * (c.hl - c.hw) * k, c.z + c.uz * (c.hl - c.hw) * k, c.hw + 0.15, true); };
    if (!me.below) car(me); for (const c of this.traffic.cars) car(c);
    push = clamp(push, -2.2, 2.2);
    const x = dx + dz * push, z = dz - dx * push, l = Math.hypot(x, z) || 1;
    return { x: x / l, z: z / l, slow };
  }

  // ---------- перехід ----------
  private mayCross(p: Person, cross: number, me: Threat): boolean {
    const c = this.paths.crossings[cross], sg = this.traffic.signals;
    if (c.sigs.length && !c.sigs.every((s) => sg.redFor(s) > c.half / P.crossing + 2.5)) return false;
    if (p.time < 0.3) return false;
    const danger = (b: Box) => {
      const x = c.x - b.x, z = c.z - b.z, along = x * b.ux + z * b.uz, off = Math.abs(x * b.uz - z * b.ux), v = Math.abs(b.v);
      if (off > c.half + 1 || along * Math.sign(b.v || 1) < -b.hl - 2) return false;
      const d = Math.abs(along) - b.hl - 2.4;
      return v > 1 && d < (v * v) / (2 * P.carBrake) + v * 0.6;
    };
    return (me.below || !danger(me)) && !this.traffic.cars.some(danger);
  }

  /** Повідомити водіям, хто на переході. Хто чекає без світлофора, теж рахується: його пропускають */
  private mark(p: Person): void {
    const net = this.paths, on = net.edges[p.edge].cross, wait = p.mood === 'wait' ? net.edges[p.next!.edge].cross : undefined, i = on ?? wait;
    if (i === undefined || (on === undefined && net.crossings[i].sigs.length)) return;
    const c = net.crossings[i], u = (p.x - c.x) * c.nx + (p.z - c.z) * c.nz, d = on === undefined ? -Math.sign(u) : Math.sign(net.point(p.edge, p.dir, 1, 0).ux * c.nx + net.point(p.edge, p.dir, 1, 0).uz * c.nz);
    this.using[i].push({ u, dir: d || 1 });
  }

  // ---------- машина летить на людину ----------
  private react(p: Person, me: Threat): void {
    if (!me.below && Math.abs(me.x - p.x) < 32 && Math.abs(me.z - p.z) < 32) { this.dodge(p, this.aim, me.turn, true); this.beside(p, me); }
    for (const c of this.traffic.cars) if (Math.abs(c.x - p.x) < 24 && Math.abs(c.z - p.z) < 24) { this.dodge(p, c, 0, (c as TrafficCar).mode !== 'drive'); this.beside(p, c); }
  }

  /** Запізнився: опиняється біля борту, а не під колесами */
  private beside(p: Person, c: Box): void {
    const x = p.x - c.x, z = p.z - c.z, a = x * c.ux + z * c.uz, m = x * c.uz - z * c.ux, ka = c.hl + P.radius - Math.abs(a), km = c.hw + P.radius - Math.abs(m);
    if (ka <= 0 || km <= 0) return;
    const sa = Math.sign(a) || 1, sm = Math.sign(m) || (p.id % 2 ? 1 : -1);
    if (km < ka) { p.x += c.uz * sm * km; p.z -= c.ux * sm * km; } else { p.x += c.ux * sa * ka; p.z += c.uz * sa * ka; }
  }

  private dodge(p: Person, c: Box, turn: number, wild: boolean): void {
    const back = c.v < 0 ? -1 : 1, ux = c.ux * back, uz = c.uz * back, v = Math.abs(c.v), x = p.x - c.x, z = p.z - c.z, a = x * ux + z * uz;
    // машина, що повертає, опиниться збоку: кривину беремо з кутової швидкості
    const bend = a > 0 && v > 1 ? (turn / Math.max(v, 3)) * a * a * 0.5 * back : 0, b = x * uz - z * ux - bend, side = b === 0 ? (p.id % 2 ? 1 : -1) : Math.sign(b);
    if (!wild || v < P.scary || p.mood === 'leap') return;
    if (a < -c.hl || (a - c.hl) / v > (p.onRoad ? P.reactRoad : P.reactWalk) || Math.abs(b) > c.hw + 0.55) return;
    const need = c.hw + P.margin - Math.abs(b) + 0.2, far = clamp(need, 0.9, 3), span = far / P.leapSpeed;
    for (const [sd, along] of [[side, 0.15], [-side, 0.15], [side, 1]] as const) {
      const d = sd === side ? far : clamp(need + 2 * Math.abs(b), 0.9, 3.4), wx = uz * sd, wz = -ux * sd, tx = p.x + wx * d + ux * along * d, tz = p.z + wz * d + uz * along * d;
      if (![-0.25, 0, 0.25].every((k) => this.place.open(p.x + ux * k, p.z + uz * k, tx + wx * 0.35 + ux * k, tz + wz * 0.35 + uz * k))) continue;
      if (p.role < 0) p.goal = null; p.span = Math.max(0.24, d === far ? span : d / P.leapSpeed); p.vx = (tx - p.x) / p.span; p.vz = (tz - p.z) / p.span; p.mood = 'leap'; p.time = 0; p.speed = 0;
      return;
    }
    // з усіх боків стіни: притискається й завмирає
    p.mood = 'land'; p.time = 0; p.speed = 0; if (p.role < 0) p.goal = null;
  }

  private recover(p: Person, dt: number, me: Threat): void {
    if (p.mood === 'leap') {
      p.x += p.vx * dt; p.z += p.vz * dt; this.turn(p, Math.atan2(p.vx, p.vz), dt * 2);
      const t = p.time / p.span; p.lift = t < 1 ? P.leapHeight * 4 * t * (1 - t) : 0;
      if (t >= 1) { p.mood = 'land'; p.time = 0; p.lift = 0; }
    } else if (p.mood === 'land') { if (p.time > P.land) { p.mood = 'stare'; p.time = 0; p.span = P.stare[0] + this.random() * (P.stare[1] - P.stare[0]); } } else {
      this.turn(p, Math.atan2(me.x - p.x, me.z - p.z), dt);
      // на дорозі довго не стоять
      if (p.time > (p.onRoad ? 0.4 : p.span)) { if (p.role >= 0) { p.mood = 'join'; p.time = 0; } else this.resume(p); }
    }
  }

  /** Далі своєю стежкою */
  private resume(p: Person): void { p.goal = null; p.mood = 'walk'; p.time = 1; p.s = this.paths.project(p.edge, p.dir, p.x, p.z); p.best = p.s; p.stuck = 0; }

  // ---------- вуличний гурт ----------
  /** Музиканти з'являються разом із першими слухачами, щойно гравець досить близько */
  private gather(me: Threat): void {
    const b = this.band; if (!b) return;
    const d = Math.hypot(b.stage.x - me.x, b.stage.z - me.z), here = this.list.filter((p) => p.role >= 0);
    if (d < P.far - 8) {
      const first = !here.length;
      for (const h of b.homes) if (!here.some((p) => p.role === h.role) && Math.hypot(h.x - me.x, h.z - me.z) > 4) { const m = BAND.members[h.role]; this.list.push(this.create(h.x, h.z, h.yaw, { figure: m.figure, seed: m.seed, role: h.role, goal: h, mood: 'play', edge: this.bandEdges[0] ?? 0 })); }
      if (first && this.bandEdges.length) for (let n = Math.round(BAND.first[0] + this.random() * (BAND.first[1] - BAND.first[0])), i = 0; i < n; i++) {
        const s = this.freeSpot(this.random() * b.spots.length); if (!s || Math.hypot(s.x - me.x, s.z - me.z) < 5) continue;
        const edge = this.bandEdges.reduce((a, e) => (this.away(e, s) < this.away(a, s) ? e : a)); this.list.push(this.create(s.x, s.z, s.yaw, { goal: s, mood: 'listen', edge, dir: this.random() < 0.5 ? 1 : -1, span: this.stay(), heard: b.show }));
      }
    }
    b.on.fill(false); b.crowd = 0;
    for (const p of this.list) if (p.mood === 'play') b.on[p.role] = true; else if (p.mood === 'listen') b.crowd++;
  }
  private away(edge: number, q: Goal): number { const e = this.paths.point(edge, 1, this.paths.project(edge, 1, q.x, q.z), 0); return Math.hypot(e.x - q.x, e.z - q.z); }
  private stay(): number { return BAND.stay[0] + this.random() * (BAND.stay[1] - BAND.stay[0]); }
  private freeSpot(from: number): Goal | null { const s = this.band!.spots; for (let i = 0; i < s.length; i++) { const q = s[(Math.floor(from) + i * 5) % s.length]; if (!this.list.some((p) => p.goal === q)) return q; } return null; }

  /** Перехожий чує музику: зацікавиться чи ні, вирішує раз на пісню */
  private tempt(p: Person): void {
    const b = this.band; if (!b || p.heard === b.show || p.onRoad || p.mood !== 'walk' || (this.tick + p.id) % 20 || b.after > -10 || !b.on.some(Boolean) || Math.hypot(p.x - b.stage.x, p.z - b.stage.z) > BAND.hear || this.paths.edges[p.edge].cross !== undefined) return;
    p.heard = b.show;
    if (this.random() > BAND.share) return;
    const g = this.freeSpot(this.random() * b.spots.length); if (!g || !this.straight(p, g)) return;
    p.goal = g; p.mood = 'join'; p.time = 0;
  }
  /** Чи дійде навпростець: рівно, не дорогою, без перешкод */
  private straight(p: Person, g: Goal): boolean {
    const n = Math.ceil(Math.hypot(g.x - p.x, g.z - p.z)); let y = p.floor;
    for (let i = 1; i <= n; i++) { const x = p.x + ((g.x - p.x) * i) / n, z = p.z + ((g.z - p.z) * i) / n, f = this.place.ground(x, z); if (Math.abs(f - y) > 0.35 || this.place.road(x, z, f)) return false; y = f; }
    return this.place.open(p.x, p.z, g.x, g.z);
  }

  private join(p: Person, dt: number, me: Threat): void {
    const g = p.goal!, dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz); p.stuck = 0;
    if (d < 0.12) { p.mood = p.role >= 0 ? 'play' : 'listen'; p.time = 0; p.speed = 0; p.span = this.stay(); return; }
    if (p.time > 14) { if (p.role < 0) { this.resume(p); return; } if (Math.hypot(me.x - g.x, me.z - g.z) > 3.5) { p.x = g.x; p.z = g.z; } p.time = 0; return; }
    // останній крок до свого місця без обходів: поруч стоять інструменти
    const go = d < 0.9 ? { x: dx / d, z: dz / d, slow: 1 } : this.avoid(p, dx / d, dz / d, me, Math.min(P.lookAhead, d - 0.3));
    this.turn(p, Math.atan2(go.x, go.z), dt * 1.6);
    p.speed += clamp(Math.min(p.pace * go.slow, 0.3 + d * 1.2) * Math.max(0.1, Math.cos(wrap(Math.atan2(go.x, go.z) - p.yaw))) - p.speed, -4 * dt, 2.5 * dt);
    const step = Math.min(d, p.speed * dt); p.x += (d < 0.9 ? go.x : Math.sin(p.yaw)) * step; p.z += (d < 0.9 ? go.z : Math.cos(p.yaw)) * step; p.phase += (step * Math.PI * 2) / P.stride;
  }

  private attend(p: Person, dt: number): void {
    const g = p.goal!, b = this.band!; p.stuck = 0; p.speed = 0; this.turn(p, g.yaw, dt * 0.7);
    if (Math.hypot(p.x - g.x, p.z - g.z) > 0.4) { p.mood = 'join'; p.time = 0; return; }   // відсунула машина
    if (p.role < 0 && (p.time > p.span || (b.after > 6 && this.random() < dt * 0.05))) { p.heard = b.show; this.resume(p); }
  }

  private stand(p: Person, dt: number): void {
    if ((this.tick + p.id) % 4 === 0 || p.mood === 'leap') { p.floor = this.place.ground(p.x, p.z); p.onRoad = this.place.road(p.x, p.z, p.floor); }
    const y = p.floor; p.y += clamp(y - p.y, -1.6 * dt, 1.6 * dt);
    if (Math.abs(y - p.y) > 0.5) p.y = y;
  }

  // ---------- поява ----------
  /** Доріжки, що заходять у коло появи довкола гравця */
  private around(me: Threat): { x: number; z: number; edges: number[]; cum: number[] } {
    const n = this.nearby;
    if (n && Math.hypot(me.x - n.x, me.z - n.z) < 25) return n;
    const edges: number[] = [], cum: number[] = []; let sum = 0;
    this.paths.edges.forEach((e, i) => { if (e.cross !== undefined || !this.paths.near(i, me.x, me.z, P.far)) return; edges.push(i); cum.push((sum += this.paths.len[i])); });
    return (this.nearby = { x: me.x, z: me.z, edges, cum });
  }

  private spawn(me: Threat, start: boolean): void {
    for (let tries = 0; tries < 10; tries++) {
      const near = this.around(me), cum = near.cum; if (!cum.length) return;
      // гурт поруч, а слухачів мало: частина нових перехожих іде саме тим тротуаром
      const b = this.band, lure = !start && b && this.bandEdges.length && Math.hypot(b.stage.x - me.x, b.stage.z - me.z) < P.far && this.list.filter((p) => p.goal && p.role < 0).length < BAND.want && this.random() < 0.3;
      const r = this.random() * cum[cum.length - 1]; let k = 0, hi = cum.length - 1; while (k < hi) { const m = (k + hi) >> 1; if (cum[m] < r) k = m + 1; else hi = m; }
      const lo = lure ? this.bandEdges[Math.floor(this.random() * this.bandEdges.length)] : near.edges[k];
      const dir = this.random() < 0.5 ? 1 : -1, s = this.random() * this.paths.len[lo], e = this.paths.edges[lo], side = 0.15 + this.random() * 0.8, q = this.paths.point(lo, dir, s, -side * (dir > 0 ? e.r : e.l)), d = Math.hypot(q.x - me.x, q.z - me.z);
      if (d > P.far - 8 || d < (start ? 5 : P.near) || this.list.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 1.2)) continue;
      if (!start && d < P.inView && this.place.seen(q.x, q.z)) continue;
      const yaw = Math.atan2(q.ux, q.uz); this.list.push(this.create(q.x, q.z, yaw, { edge: lo, dir, s, side, best: s }));
      return;
    }
  }

  private create(x: number, z: number, yaw: number, o: Partial<Person>): Person {
    let figure = 0, f = this.random(); while (figure < FIGURES.length - 1 && (f -= FIGURES[figure].share) > 0) figure++;
    const y = this.place.ground(x, z), pace = (P.walk[0] + this.random() * (P.walk[1] - P.walk[0])) * (figure === 3 ? 0.82 : 1);
    return { id: this.nextId++, figure, seed: Math.floor(this.random() * 1e6), mood: 'walk', time: 1, x, y, z, yaw, px: x, py: y, pz: z, pyaw: yaw, edge: 0, dir: 1, s: 0, next: null, side: 0.5, pace, speed: o.goal ? 0 : pace, phase: this.random() * 6.28, vx: 0, vz: 0, span: 0, lift: 0, onRoad: false, tight: false, floor: y, best: 0, stuck: 0, goal: null, role: -1, heard: -1, ...o };
  }
}
