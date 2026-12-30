/** Припарковані машини без браузера: npm test. Нікому не заважають, спокійно стоять, від удару стають розбитими й потім вертаються. */
import { MODELS, PARKED, TRAFFIC } from '../src/config/traffic.ts';
import { VEHICLE } from '../src/config/vehicle.ts';
import { createPeople } from '../src/game/crowd.ts';
import type { PeopleData } from '../src/people/Paths.ts';
import type { Threat } from '../src/people/People.ts';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.ts';
import { TrafficBodies } from '../src/physics/TrafficBodies.ts';
import { Vehicle } from '../src/physics/Vehicle.ts';
import { Parked } from '../src/traffic/Parked.ts';
import type { ParkedData } from '../src/traffic/Parked.ts';
import type { TrafficData } from '../src/traffic/Network.ts';
import { Traffic } from '../src/traffic/Traffic.ts';
import type { Box } from '../src/traffic/Traffic.ts';
import { build, city, json, keysAround } from './city.ts';

const level = city(), roads = json('traffic.json') as TrafficData, data = json('parked.json') as ParkedData, walks = json('people.json') as PeopleData, DT = 1 / 60;
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
const rng = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const corners = (b: Box, k = 0.96) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [b.x + b.ux * b.hl * k * i + b.uz * b.hw * k * j, b.z + b.uz * b.hl * k * i - b.ux * b.hw * k * j]);
const overlap = (a: Box, b: Box) => { if (Math.hypot(a.x - b.x, a.z - b.z) > a.hl + b.hl + 1) return false; for (const [ux, uz] of [[a.ux, a.uz], [a.uz, -a.ux], [b.ux, b.uz], [b.uz, -b.ux]]) { const p = corners(a).map(([x, z]) => x * ux + z * uz), q = corners(b).map(([x, z]) => x * ux + z * uz); if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false; } return true; };
const me = (x: number, z: number): Threat => ({ x, z, ux: 1, uz: 0, hl: 2.1, hw: 0.9, v: 0, still: 0, vx: 0, vz: 0, turn: 0 });
const SPOTS: [string, number, number][] = [['Київ', -220, -300], ['Мануфактура', 340, 190], ['собор', 150, -600], ['Петропавлівська', -150, 60]];
const physics = await PhysicsWorld.create(level); for (const k of new Set(SPOTS.flatMap(([, x, z]) => keysAround(level, x, z, 130)))) build(physics, k);
const land = physics.terrain, make = () => new Parked(data, land, level.high);

{
  const p = make(); let bad = 0; for (const c of p.cars) for (const o of p.near(c.x, c.z, 8)) if (o.id > c.id && overlap(c, o)) bad++;
  check('машини стоять окремо одна від одної', bad === 0 && p.cars.length > 1000, `машин ${p.cars.length}, перетинів ${bad}`);
  check('там, де їх видно на супутнику, їх багато', SPOTS.every(([, x, z]) => p.near(x, z, 100).length >= 15), SPOTS.map(([n, x, z]) => `${n} ${p.near(x, z, 100).length}`).join(', '));
  const most = Math.max(...p.cars.map((c) => Math.max(...MODELS.map((_, m) => p.near(c.x, c.z, PARKED.far).filter((o) => o.model === m).length)))); check('місць у пакеті малювання вистачає', most <= PARKED.roomFar, `найбільше однієї моделі водночас ${most}, місць ${PARKED.roomFar}`);
}
{ // потік і люди в чотирьох місцях, по хвилині
  let touch = 0, km = 0, through = 0, steps = 0; const where = new Set<string>();
  SPOTS.forEach(([, x, z], n) => {
    const p = make(), t = new Traffic(roads, land, rng(31 + n)), m = me(x, z); m.below = true; t.parked = (a, b, r) => p.near(a, b, r); t.fill(m);
    const people = createPeople(level, walks, physics, t, () => false, rng(5 + n)); people.fill(m);
    for (let i = 0; i < 3600; i++) {
      t.step(DT, m, () => false); people.step(DT, m); for (const c of t.cars) km += (c.v * DT) / 1000;
      if (i % 12) continue;
      for (const c of t.cars) for (const o of p.near(c.x, c.z, 12)) if (overlap(c, o)) { touch++; where.add(`${MODELS[c.model].name} ${o.x.toFixed(0)},${o.z.toFixed(0)}`); }
      for (const h of people.list) { steps++; for (const o of p.near(h.x, h.z, 4)) { const dx = h.x - o.x, dz = h.z - o.z; if (Math.abs(dx * o.ux + dz * o.uz) < o.hl && Math.abs(dx * o.uz - dz * o.ux) < o.hw) through++; } }
    }
  });
  check('потік не зачіпає припаркованих', touch === 0, `торкань ${touch} на ${km.toFixed(1)} км ${[...where].slice(0, 6).join('; ')}`);
  check('люди не ходять крізь припарковані', through / steps < 0.001, `${((100 * through) / steps).toFixed(3)}% часу`);
}
const scene = (seed: number) => { const p = make(), t = new Traffic(roads, land, rng(seed)); t.parked = (a, b, r) => p.near(a, b, r); return { p, t, b: new TrafficBodies(physics, t, p) }; };
{ // пів хвилини біля повної стоянки
  const { p, t, b } = scene(3), m = me(340, 190); m.below = true; let worst = 0, sum = 0; const v0 = p.version;
  for (let i = 0; i < 1800; i++) { b.before(m); const s = performance.now(); physics.step(); const ms = performance.now() - s; sum += ms; if (i > 60) worst = Math.max(worst, ms); b.after(); }
  check('стоять спокійно, доки їх не чіпають', p.version === v0 && t.cars.length === 0 && b.count > 10, `тіл поруч ${b.count}, зрушило ${p.version - v0}, крок фізики ${(sum / 1800).toFixed(2)} мс, найдовший ${worst.toFixed(1)} мс`);
  b.before(me(-5000, 0)); check('далеко від гравця тіл немає', b.count === 0, `${b.count}`);
}
for (const kmh of [6, 40]) {
  const { p, t, b } = scene(9), yard = p.near(340, 190, 90).filter((c) => { const k = me(c.x - c.ux * 14, c.z - c.uz * 14); return !p.near((c.x + k.x) / 2, (c.z + k.z) / 2, 11).some((o) => o !== c && Math.abs((o.x - c.x) * c.uz - (o.z - c.z) * c.ux) < 2.1 && (o.x - c.x) * c.ux + (o.z - c.z) * c.uz < 0); }), c = yard[0], yaw = Math.atan2(c.ux, c.uz);
  const v = new Vehicle(physics, Vehicle.stand(physics, c.x - c.ux * 9, c.z - c.uz * 9, yaw)); v.body.setLinvel({ x: (c.ux * kmh) / 3.6, y: 0, z: (c.uz * kmh) / 3.6 }, true);
  let low = 1e9, dents = 0;
  for (let i = 0; i < 480; i++) {
    const q = v.pose().p, m = me(q.x, q.z); for (const o of t.cars) o.hitTime += DT; b.before(m); v.update({ throttle: kmh < 20 && i < 300 ? 0.25 : 0, steer: 0, handbrake: kmh > 20 && i > 90 }); physics.step(); b.hit(v.touches(), VEHICLE.mass); b.after(); dents += b.takeDents().filter((d) => d.id === c.id).length;
    for (const o of t.cars) low = Math.min(low, o.pose.p.y - land.height(o.x, o.z));
  }
  const hit = t.cars.find((o) => o.id === c.id), moved = hit ? Math.hypot(hit.x - c.x, hit.z - c.z) : 0, held = hit ? t.blink(hit) : -1;
  check(`удар ${kmh} км/год у припарковану`, !!hit && moved > (kmh > 20 ? 0.5 : 0.02) && moved < 12 && low > -0.25 && held === 0 && !p.near(c.x, c.z, 0.5).length && (kmh < 20 || dents > 0), `від'їхала ${moved.toFixed(2)} м, зачеплено ${t.cars.length}, вм'ятин ${dents}, найнижче ${low.toFixed(2)} м`);
  // гравець поїхав: зачеплена зникла, машина знову на місці
  t.cars.length = 0; for (let i = 0; i < 3; i++) p.step(1.01, me(c.x + PARKED.back + 5, c.z), t.cars);
  check('коли гравець далеко, вертається на місце', p.near(c.x, c.z, 0.5).length === 1, 'так');
  b.before(me(-5000, 0)); physics.world.removeRigidBody(v.body);
}
{ // розтрощили пів стоянки: пам'ятаємо обмежену кількість, потік не порожніє
  const { p, t } = scene(4), m = me(340, 190); for (const c of p.near(340, 190, 90)) t.join(p.take(c), m); const n = t.cars.length; t.fill(m);
  for (let i = 0; i < 3600; i++) t.step(DT, m, () => false);
  const flow = t.cars.filter((c) => !c.empty).length; check('багато зачеплених не спиняють потік', n <= PARKED.loose && flow > TRAFFIC.count * 0.6, `зачеплених ${n}, у потоці ${flow}`);
}
if (failed) { console.log(`не пройшло: ${failed}`); process.exit(1); }
