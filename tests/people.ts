/** Перехожі без браузера: npm test */
import { readFileSync } from 'node:fs';
import { PEOPLE } from '../src/config/people.ts';
import type { Level } from '../src/core/types.ts';
import { createPeople } from '../src/game/crowd.ts';
import type { PeopleData } from '../src/people/Paths.ts';
import type { Threat } from '../src/people/People.ts';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.ts';
import type { TrafficData } from '../src/traffic/Network.ts';
import { Traffic } from '../src/traffic/Traffic.ts';

const json = (f: string) => JSON.parse(readFileSync(new URL(`../public/city/${f}`, import.meta.url), 'utf8'));
const cars = json('traffic.json') as TrafficData, data = json('people.json') as PeopleData, level = Object.assign(json('level.json') as Level, { signals: cars.heads, signs: cars.signs, barriers: cars.barriers });
const physics = await PhysicsWorld.create(level), DT = 1 / 60;
physics.step();   // будує пошук для променів
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
const rng = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const car = (x: number, z: number, o: Partial<Threat> = {}): Threat => ({ x, z, ux: 1, uz: 0, hl: 2.1, hw: 0.9, v: 0, still: 0, vx: 0, vz: 0, turn: 0, ...o });
const world = (seed: number, me: Threat, seen = (_x: number, _z: number) => false) => { const t = new Traffic(cars, physics.terrain, rng(seed)), p = createPeople(level, data, physics, t, seen, rng(seed + 1)); t.fill(me); p.fill(me); return { t, p }; };
const only = process.argv[2];

if (!only || only === 'walk') { // звичайне життя біля головного перехрестя, 2 місця по 70 с
  let n = 0, spd = 0, still = 0, far = 0, wallHits = 0, onRoad = 0, zebraN = 0, jump = 0, leaps = 0, crossed = 0, ran = 0, long = 0, longAt = '', float = 0, cost = 0, steps = 0, carWait = 0;
  for (const [seed, x, z] of [[21, -70, -70], [77, 120, 20]]) {
    const me = car(x, z), { t, p } = world(seed, me), was = new Map<number, number | undefined>(), wait = new Map<number, number>();
    for (let i = 0; i < 70 / DT; i++) {
      t.step(DT, me, () => false); const t0 = performance.now(); p.step(DT, me); cost += performance.now() - t0; steps++; carWait = Math.max(carWait, ...t.cars.map((c) => c.wait));
      if (i < 60) continue;
      for (const q of p.list) {
        n++; spd += q.speed; if (q.mood === 'leap') leaps++; jump = Math.max(jump, Math.hypot(q.x - q.px, q.z - q.pz)); float = Math.max(float, Math.abs(q.y - physics.floor(q.x, q.z)));
        const on = data.edges[q.edge].cross; if (on !== undefined && was.get(q.id) === undefined && was.has(q.id)) crossed++; was.set(q.id, on);
        if (on !== undefined) zebraN++; else if (q.onRoad) { onRoad++; }
        const w = q.speed < 0.1 ? (wait.get(q.id) ?? 0) + DT : 0; wait.set(q.id, w); if (w > 1) still++; if (w > long) { long = w; longAt = `x=${q.x.toFixed(0)} z=${q.z.toFixed(0)} ${q.mood}`; }
        if (i % 10 === 0) { if (!physics.floor(q.x, q.z)) far++; if (q.px !== q.x && physics.clearTo({ x: q.px, y: q.y + 1, z: q.pz }, { x: q.x, y: q.y + 1, z: q.z }) < 1) { wallHits++; if (process.env.V) console.log('wall', q.id, q.edge, q.x.toFixed(2), q.z.toFixed(2), q.px.toFixed(2), q.pz.toFixed(2), physics.floor(q.x,q.z).toFixed(2), physics.terrain.height(q.x,q.z).toFixed(2)); } for (const c of t.cars) { const a = (q.x - c.x) * c.ux + (q.z - c.z) * c.uz, b = (q.x - c.x) * c.uz - (q.z - c.z) * c.ux; if (Math.abs(a) < c.hl && Math.abs(b) < c.hw && c.v > 1) ran++; } }
      }
    }
    far += p.list.length;
  }
  check('людей довкола', far / 2 >= 50 && far / 2 <= 100, `${far / 2}`);
  check('ходять', spd / n > 0.9, `середня швидкість ${(spd / n).toFixed(2)} м/с, стоять ${(still / n * 100).toFixed(1)}%`);
  check('не проходять крізь стіни', wallHits === 0, `${wallHits}`);
  check('на проїзній частині лише на зебрах', onRoad / n < 0.02, `поза зебрами ${(onRoad / n * 100).toFixed(2)}% часу (виїзди з дворів), на зебрах ${(zebraN / n * 100).toFixed(1)}%, перейшли ${crossed}`);
  check('рух без стрибків, ноги на землі', jump < 0.06 && float < 0.16, `крок до ${(jump * 100).toFixed(1)} см, від землі до ${(float * 100).toFixed(0)} см`);
  check('машини людей не чіпають', ran === 0 && leaps === 0, `торкань ${ran}, стрибків ${leaps}`);
  check('ніхто не застряг', long < 50, `найдовше стояв ${long.toFixed(0)} с, ${longAt}; машина чекала до ${carWait.toFixed(0)} с`);
  check('дешево для процесора', cost / steps < 1.5, `${(cost / steps).toFixed(3)} мс на крок`);
}
if (!only || only === 'dodge') { // машина мчить тротуарами: люди мають відскочити
  let under = 0, leaps = 0, minGap = 9, runs = 0, walls = 0, shove = 0;
  for (const [kmh, slip] of [[30, 0], [60, 0], [110, 0], [50, 0.7], [70, 1.57]]) for (const seed of [3, 14, 159]) {   // slip: машина летить боком
    const me = car(20, 40), { t, p } = world(seed, me); t.cars.length = 0;
    const long = data.edges.map((_, i) => [i, p.paths.len[i]] as const).filter(([i, l]) => l > 40 && data.edges[i].cross === undefined && Math.abs(data.edges[i].pts[0][0]) < 180 && Math.abs(data.edges[i].pts[0][1]) < 120), [edge, len] = long[seed % long.length];
    // розставляємо 12 людей уздовж тротуару
    p.list.splice(12); p.list.forEach((q, k) => { const s = 14 + ((len - 18) * k) / 12, a = p.paths.point(edge, k % 2 ? 1 : -1, s, -0.3); Object.assign(q, { edge, dir: k % 2 ? 1 : -1, s, best: s, next: null, x: a.x, z: a.z, px: a.x, pz: a.z, yaw: Math.atan2(a.ux, a.uz), y: physics.floor(a.x, a.z), floor: physics.floor(a.x, a.z), mood: 'walk' }); });
    let s = 0; const v = kmh / 3.6, lept = new Set<number>(); runs++;
    for (let i = 0; i < (len + 8) / v / DT; i++) { s += v * DT; const a = p.paths.point(edge, 1, Math.min(s, len), 0); me.x = a.x; me.z = a.z; const c = Math.cos(slip), n = Math.sin(slip); me.ux = a.ux * c + a.uz * n; me.uz = a.uz * c - a.ux * n; me.vx = a.ux * v; me.vz = a.uz * v; me.v = v * c; p.step(DT, me); if (p.list.length > 12) p.list.splice(12);
      for (const q of p.list) { if (q.mood === 'leap') lept.add(q.id); shove = Math.max(shove, Math.hypot(q.x - q.px, q.z - q.pz)); const x = (q.x - me.x) * me.ux + (q.z - me.z) * me.uz, b = Math.abs((q.x - me.x) * me.uz - (q.z - me.z) * me.ux); if (Math.abs(x) < me.hl) { minGap = Math.min(minGap, b - me.hw); if (b < me.hw) under++; } if (q.mood === 'leap' && !physics.open({ x: q.px, y: q.y + 0.65, z: q.pz }, { x: q.x, y: q.y + 0.65, z: q.z })) walls++; } }
    leaps += lept.size;
  }
  check('від машини на тротуарі відскакують', under === 0 && leaps > runs * 5, `стрибків ${leaps} за ${runs} проїздів 30-110 км/год, з них 6 у заносі, найближче до борту ${(minGap * 100).toFixed(0)} см, під машиною ${under}, найбільший зсув за крок ${(shove * 100).toFixed(0)} см`);
  check('не стрибають у стіни, дерева й лави', walls === 0, `${walls}`);
}
if (!only || only === 'zebra') { // гравець проїжджає повз перехожих на тротуарі: ніхто не лякається; повертається до ходьби після стрибка
  const me = car(150, -8, { ux: -1, v: 14 }), { t, p } = world(8, me); let leaps = 0; t.cars.length = 0;
  const lane = t.net, main = cars.paths.map((_, i) => i).filter((i) => !cars.paths[i].junction && lane.len[i] > 100);
  for (const id of main.slice(0, 4)) for (let s = 0; s < lane.len[id]; s += 14 * DT) { const a = lane.at(id, s, { x: 0, z: 0, ux: 0, uz: 0 }), b = lane.at(id, s + 0.5, { x: 0, z: 0, ux: 0, uz: 0 }); me.x = a.x; me.z = a.z; { const t = Math.atan2(b.ux, b.uz) - Math.atan2(a.ux, a.uz); me.turn = Math.atan2(Math.sin(t), Math.cos(t)) * 28; } me.ux = a.ux; me.uz = a.uz; me.vx = a.ux * 14; me.vz = a.uz * 14; p.step(DT, me); leaps += p.list.filter((q) => q.mood === 'leap' && q.time < DT * 1.5 && !q.onRoad).length; }
  check('звичайна їзда смугою людей на тротуарі не лякає', leaps <= 1, `стрибків ${leaps}`);
  const q = p.list[0]; q.mood = 'leap'; q.time = 0; q.span = 0.3; q.vx = 3; q.vz = 0; me.x = q.x + 30; me.v = me.vx = me.vz = 0; let back = 0; for (let i = 0; i < 6 / DT && !back; i++) { p.step(DT, me); if ((q.mood as string) === 'walk' && q.speed > 0.8) back = i * DT; }
  check('після стрибка йде далі', back > 0, `за ${back.toFixed(1)} с`);
}
console.log(`     налаштовано людей: ${PEOPLE.count}`);
process.exit(failed ? 1 : 0);
