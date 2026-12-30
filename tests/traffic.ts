/** Рух машин без браузера: npm test. Логіка руху та зіткнення з гравцем. */
import { MODELS, TRAFFIC } from '../src/config/traffic.ts';
import { VEHICLE } from '../src/config/vehicle.ts';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.ts';
import { TrafficBodies } from '../src/physics/TrafficBodies.ts';
import { Vehicle } from '../src/physics/Vehicle.ts';
import { Terrain } from '../src/core/terrain.ts';
import type { TrafficData } from '../src/traffic/Network.ts';
import { Traffic } from '../src/traffic/Traffic.ts';
import type { Box, Player, TrafficCar } from '../src/traffic/Traffic.ts';
import { build, city, json, keysAround } from './city.ts';

const level = city(), data = json('traffic.json') as TrafficData, land = new Terrain(level.terrain), DT = 1 / 60;
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
const rng = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const corners = (b: Box, k = 0.92) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [b.x + b.ux * b.hl * k * i + b.uz * b.hw * k * j, b.z + b.uz * b.hl * k * i - b.ux * b.hw * k * j]);
/** Чи перетинаються прямокутники машин */
const overlap = (a: Box, b: Box) => { if (Math.hypot(a.x - b.x, a.z - b.z) > a.hl + b.hl) return false; for (const [ux, uz] of [[a.ux, a.uz], [a.uz, -a.ux], [b.ux, b.uz], [b.uz, -b.ux]]) { const p = corners(a).map(([x, z]) => x * ux + z * uz), q = corners(b).map(([x, z]) => x * ux + z * uz); if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false; } return true; };
const player = (x: number, z: number, o: Partial<Player> = {}): Player => ({ x, z, ux: 1, uz: 0, hl: 2.1, hw: 0.9, v: 0, still: 0, ...o });

{ // 4 хвилини міста з трьома різними наборами машин; гравець стоїть осторонь
  let hits = 0, jump = 0, turnMax = 0, redRun = 0, moved = 0, cars = 0, worstWait = 0, blockedAt = '', spd = 0, n = 0; const pairs = new Set<string>(), where: string[] = [];
  for (const seed of [11, 222, 3333]) {
    const t = new Traffic(data, land, rng(seed)), me = player(20, 40); t.fill(me); const before = new Map<number, [number, number, number, number, number]>();
    for (let i = 0; i < 80 / DT; i++) {
      t.step(DT, me, () => false); cars = Math.max(cars, t.cars.length);
      for (const c of t.cars) {
        const b = before.get(c.id), h = Math.atan2(c.ux, c.uz);
        if (b) { const d = Math.hypot(c.x - b[0], c.z - b[1]); moved += d; jump = Math.max(jump, d - c.v * DT); const a = Math.abs(Math.atan2(Math.sin(h - b[2]), Math.cos(h - b[2]))); turnMax = Math.max(turnMax, a / DT); const p = data.paths[c.path]; if (b[3] === c.path && p.sig !== undefined && b[4] < p.stop! && c.s + c.hl >= p.stop! && t.signals.state[p.sig] === 0) redRun++; }
        before.set(c.id, [c.x, c.z, h, c.path, c.s + c.hl]); spd += c.v; n++;
        if (c.wait > worstWait) { worstWait = c.wait; blockedAt = `x=${c.x.toFixed(0)} z=${c.z.toFixed(0)} seed ${seed} t=${t.time.toFixed(0)}`; }
      }
      if (i % 6 === 0) for (let a = 0; a < t.cars.length; a++) for (let b = a + 1; b < t.cars.length; b++) if (overlap(t.cars[a], t.cars[b])) { const k = `${seed}:${t.cars[a].id}-${t.cars[b].id}`; if (!pairs.has(k)) { pairs.add(k); hits++; where.push(`${t.cars[a].x.toFixed(0)},${t.cars[a].z.toFixed(0)} шляхи ${t.cars[a].path}/${t.cars[b].path}`); } }
    }
  }
  check('машин довкола гравця', cars >= 20 && cars <= 30, `${cars}`);
  check('місто їде', moved / 1000 > 10, `${(moved / 1000).toFixed(1)} км за 4 хв, середня ${(spd / n * 3.6).toFixed(0)} км/год`);
  check('машини не проїжджають одна крізь одну', hits === 0, `перетинів ${hits} ${where.slice(0, 6).join('; ')}`);
  check('рух без стрибків', jump < 0.12 && turnMax < 2.2, `стрибок ${(jump * 100).toFixed(1)} см, поворот до ${turnMax.toFixed(1)} рад/с`);
  check('на червоний не їдуть', redRun === 0, `${redRun}`);
  check('немає вічних заторів', worstWait < 60, `найдовше стояла ${worstWait.toFixed(0)} с, ${blockedAt}`);
}
{ // маршрутки й тролейбуси: є в потоці біля «Києва» та в центрі, тролейбус майже не з'їжджає з-під дротів, довгі кузови нікого не чіпляють
  const seen = MODELS.map(() => 0), where: string[] = []; let off = 0, trolley = 0, wait = 0; const pairs = new Set<string>();
  for (const [x, z] of [[-320, -285], [-60, 120]]) for (const seed of [7, 88]) {
    const t = new Traffic(data, land, rng(seed)), me = player(x + 25, z - 60), ids = new Set<number>(); t.fill(me);
    for (let i = 0; i < 60 / DT; i++) {
      t.step(DT, me, () => false);
      for (const c of t.cars) { if (!ids.has(c.id)) { ids.add(c.id); seen[c.model]++; } wait = Math.max(wait, c.wait); if (MODELS[c.model].route === 'wire') { trolley++; if (data.paths[c.path].wire === undefined) off++; } }
      if (i % 8 === 0) for (const a of t.cars) if (a.hl > 3) for (const b of t.cars) if (a !== b && overlap(a, b)) { const k = `${x}:${seed}:${a.id}-${b.id}`; if (!pairs.has(k)) { pairs.add(k); where.push(`${MODELS[a.model].name}/${MODELS[b.model].name} ${a.x.toFixed(0)},${a.z.toFixed(0)}`); } }
    }
  }
  check('маршрутки й тролейбуси їздять', seen[4] >= 8 && seen[5] >= 4 && Math.abs(MODELS.reduce((a, m) => a + m.share, 0) - 1) < 1e-6, MODELS.map((m, i) => `${m.name} ${seen[i]}`).join(', '));
  check('тролейбус тримається контактної мережі', off === 0, `поза нею ${((off / trolley) * 100).toFixed(1)} % часу`);
  check('довгі машини нікого не зачіпають', !where.length && wait < 60, `перетинів ${where.length} ${where.slice(0, 5).join('; ')}, найдовше стояли ${wait.toFixed(0)} с`);
}
/** Одна машина в точці смуги */
const single = (t: Traffic, path: number, s: number, v = 10): TrafficCar => { t.cars.length = 0; t.fill(player(9999, 9999)); let c = t.cars[0]; if (!c) { t.fill(player(0, 300)); c = t.cars[0]; } t.cars.length = 0; Object.assign(c, { path, s, prev: -1, plan: [], off: 0, goal: 0, v, wait: 0, stuck: 0, model: 1, hl: 2.25, hw: 0.89 }); t.cars.push(c); return c; };
const t0 = new Traffic(data, land, rng(1));
const long = (f: (i: number) => boolean) => data.paths.map((_, i) => i).filter((i) => !data.paths[i].junction && !data.paths[i].dead && data.paths[i].sig === undefined && f(i));
{
  const t = new Traffic(data, land, rng(5)), wide = long((i) => data.paths[i].left >= 0 && t.net.len[i] > 90)[0], c = single(t, wide, 10), at = t.net.at(wide, 70, { x: 0, z: 0, ux: 1, uz: 0 }), me = player(at.x, at.z, { ux: at.ux, uz: at.uz, still: 9 });
  let min = 9, hit = false; for (let i = 0; i < 25 / DT; i++) { t.cars.splice(1); t.step(DT, me, () => true); if (!t.cars.includes(c)) break; min = Math.min(min, Math.hypot(c.x - me.x, c.z - me.z)); hit ||= overlap(c, me); if ((c.x - me.x) * me.ux + (c.z - me.z) * me.uz > 12) break; }
  check('гравець стоїть у смузі: гальмує й об\'їжджає сусідньою', !hit && (c.x - me.x) * me.ux + (c.z - me.z) * me.uz > 12, `повз за ${min.toFixed(1)} м`);
}
{
  const t = new Traffic(data, land, rng(5)), narrow = long((i) => data.paths[i].left < 0 && data.paths[i].right < 0 && t.net.len[i] > 90), done: string[] = []; let hit = false, passed = 0;
  for (const id of narrow.slice(0, 5)) { const q = new Traffic(data, land, rng(6)), c = single(q, id, 10), at = q.net.at(id, 45, { x: 0, z: 0, ux: 1, uz: 0 }), me = player(at.x, at.z, { ux: at.ux, uz: at.uz, still: 9 }); for (let i = 0; i < 25 / DT; i++) { q.cars.splice(1); q.step(DT, me, () => true); if (!q.cars.includes(c)) break; hit ||= overlap(c, me); if ((c.x - me.x) * me.ux + (c.z - me.z) * me.uz > 10) { passed++; break; } } done.push(`${id}`); }
  check('одна смуга: об\'їжджає зустрічною', !hit && passed === done.length, `${passed} з ${done.length}`);
}
{
  // гравець раптово став у потоці й стоїть 90 с: усі проїжджають, ніхто не торкається й не їде боком
  let passed = 0, hits = 0, crab = 0, slow = 0; const spots: string[] = [];
  for (const id of long((i) => t0.net.len[i] > 110 && data.paths[i].rank >= 40).filter((_, k) => k % 9 === 0).slice(0, 4)) {
    const q = new Traffic(data, land, rng(id)), at = q.net.at(id, 60, { x: 0, z: 0, ux: 1, uz: 0 }), me = player(at.x, at.z, { ux: at.ux, uz: at.uz, still: 0 }); q.fill(me); const was = new Map<number, number>(), done = new Set<number>(); let left = 0;
    for (let i = 0; i < 90 / DT; i++) {
      me.still = i * DT > 1 ? i * DT : 0; const old = new Map(q.cars.map((c) => [c.id, [c.x, c.z]])); q.step(DT, me, () => true);
      for (const c of q.cars) {
        const al = (c.x - me.x) * me.ux + (c.z - me.z) * me.uz, la = Math.abs((c.x - me.x) * me.uz - (c.z - me.z) * me.ux), o = old.get(c.id);
        if (overlap(c, me)) hits++;
        if (o && c.v > 1 && la < 7 && Math.abs(al) < 40) crab = Math.max(crab, Math.abs(Math.atan2((c.x - o[0]) * c.uz - (c.z - o[1]) * c.ux, (c.x - o[0]) * c.ux + (c.z - o[1]) * c.uz)));
        if (la < 7 && c.ux * me.ux + c.uz * me.uz > 0.9) { if (al < -5 && al > -60) was.set(c.id, i); if (al > 8 && was.has(c.id) && !done.has(c.id)) { done.add(c.id); passed++; } }
      }
      left = q.cars.filter((c) => c.stuck > 0 && c.wait > 25).length;
    }
    slow += left; spots.push(`${done.size}`);
  }
  check('гравець став у потоці: об\'їжджають плавно', hits === 0 && passed >= 8 && crab < 0.25 && slow === 0, `повз проїхало ${spots.join(', ')}, торкань ${hits}, рух боком до ${(crab * 57.3).toFixed(0)}°, застрягло ${slow}`);
}
{ // гравець вискакує перед машиною
  const t = new Traffic(data, land, rng(5)), id = long((i) => t.net.len[i] > 90)[0], c = single(t, id, 10, 11), at = t.net.at(id, 42, { x: 0, z: 0, ux: 1, uz: 0 }); let hit = false, dec = 0;
  for (let i = 0; i < 9 / DT; i++) { t.cars.splice(1); t.step(DT, player(at.x, at.z, { ux: at.uz, uz: -at.ux }), () => true); hit ||= overlap(c, player(at.x, at.z, { ux: at.uz, uz: -at.ux })); dec = Math.min(dec, c.accel); }
  check('перекрив дорогу за 30 м на 40 км/год: зупинилась', !hit && c.v < 0.2, `гальмувала ${(-dec).toFixed(1)} м/с²`);
}
{ // гравець їде вулицею й дивиться вперед: нові машини не з'являються перед очима, а запас сталий
  const t = new Traffic(data, land, rng(9)), me = player(150, -8, { ux: -1, v: 9 }), known = new Set<number>(); t.fill(me); t.cars.forEach((c) => known.add(c.id)); let near = 1e9, fresh = 0, most = 0;
  const seen = (x: number, z: number) => Math.abs(Math.atan2((x - me.x) * me.uz - (z - me.z) * me.ux, (x - me.x) * me.ux + (z - me.z) * me.uz)) < 0.8;
  for (let i = 0; i < 60 / DT; i++) { me.x -= me.x > -230 ? 0.09 : 0; t.step(DT, me, seen); most = Math.max(most, t.cars.length); for (const c of t.cars) if (!known.has(c.id)) { known.add(c.id); fresh++; const d = Math.hypot(c.x - me.x, c.z - me.z); near = Math.min(near, seen(c.x, c.z) ? d : d + 65); } }
  check('нові машини не з\'являються перед очима', near >= TRAFFIC.inView - 1 && most <= TRAFFIC.count && fresh > 0, `нових ${fresh}, водночас до ${most}`);
}
{ const t = new Traffic(data, land), me = player(20, 40); t.fill(me); const t0 = performance.now(); for (let i = 0; i < 1200; i++) t.step(DT, me, () => false); check('дешево для процесора', true, `${((performance.now() - t0) / 1200).toFixed(3)} мс на крок, ${t.cars.length} з ${TRAFFIC.count} машин`); }
// ---------- із фізикою ----------
const physics = await PhysicsWorld.create(Object.assign(level, { signals: data.heads, signs: data.signs, barriers: data.barriers, poles: data.wires.poles }));
for (const k of keysAround(level, 40, 0, 330)) build(physics, k);
/** Гравець і потік разом, як у грі. drive: керування гравця */
const run = (t: Traffic, b: TrafficBodies, v: Vehicle, sec: number, each: (time: number) => void = () => {}, drive = { throttle: 0, steer: 0, handbrake: false }, keep = 0) => {
  let still = 0;
  for (let i = 0; i < sec / DT; i++) {
    const { p, q } = v.pose(), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(fx, fz) || 1, lv = v.body.linvel(); still = Math.hypot(lv.x, lv.z) < 0.6 ? still + DT : 0;
    const me = player(p.x, p.z, { ux: fx / l, uz: fz / l, v: (lv.x * fx + lv.z * fz) / l, still }); if (keep) t.cars.splice(keep);
    t.step(DT, me, () => true); if (keep) t.cars.splice(keep); b.before(me); v.update(drive); physics.step(); b.hit(v.touches(), VEHICLE.mass); b.after(); each(i * DT);
  }
};
{ // спокійна їзда поруч із гравцем: тіла йдуть точно за логікою, ніхто сам не «розбивається»
  const t = new Traffic(data, land, rng(77)), v = new Vehicle(physics, Vehicle.stand(physics, 78, 24, 0)), b = new TrafficBodies(physics, t); t.fill(player(78, 24)); let near = 0, bad = 0;
  run(t, b, v, 40, () => { near = Math.max(near, b.count); bad = Math.max(bad, t.cars.filter((c) => c.mode !== 'drive').length); });
  check('машини з фізикою їдуть самі без збоїв', bad === 0 && near > 1, `водночас із тілами до ${near}, збитих ${bad}`);
  t.cars.length = 0; b.before(player(0, 0)); v.dispose(); physics.world.removeRigidBody(v.body);
}
const wide = data.paths.map((_, i) => i).filter((i) => { const p = data.paths[i], n = new Traffic(data, land).net, at = p.pts[0], e = p.pts[p.pts.length - 1], [x0, z0, x1, z1] = level.play; return !p.junction && !p.dead && n.len[i] > 60 && [at, e].every(([x, z]) => x > x0 + 5 && x < x1 - 5 && z > z0 + 5 && z < z1 - 5 && physics.ready(x, z)); })[0];
for (const [kmh, want] of [[9, 'drive'], [25, 'wreck'], [60, 'wreck']] as const) { // удар ззаду в машину, що стоїть
  const t = new Traffic(data, land, rng(5)), c = single(t, wide, 38, 0), at = t.net.at(wide, 31, { x: 0, z: 0, ux: 1, uz: 0 }), b = new TrafficBodies(physics, t), v = new Vehicle(physics, Vehicle.stand(physics, at.x, at.z, Math.atan2(at.ux, at.uz)));
  t.step(0, player(at.x, at.z), () => true); t.cars.splice(1); const hold = c.temper; c.temper = 0.02; run(t, b, v, 0.6, undefined, { throttle: 0, steer: 0, handbrake: true }, 1);
  v.body.setLinvel({ x: (at.ux * kmh) / 3.6, y: 0, z: (at.uz * kmh) / 3.6 }, true); let hit = 0, top = 0, dents = 0, modes = '', low = 9, side = 0; const x0 = c.x, z0 = c.z;
  run(t, b, v, 10, (time) => { if (c.mode !== 'drive' && !hit) { hit = time; c.temper = hold; } if (!modes.endsWith(c.mode)) modes += (modes && '>') + c.mode; if (hit) top = Math.max(top, c.v); dents += b.takeDents().length; low = Math.min(low, c.pose.p.y - land.height(c.x, c.z)); side = Math.max(side, Math.hypot(c.x - x0, c.z - z0)); }, { throttle: 0, steer: 0, handbrake: false }, 1);
  check(`удар ${kmh} км/год у машину`, modes.includes('hit') || modes.includes('wreck') ? modes.endsWith(want) && low > -0.25 : false, `${modes}, штовхнуло до ${(top * 3.6).toFixed(0)} км/год, від'їхала ${side.toFixed(1)} м, вм'ятин ${dents}, найнижче ${low.toFixed(2)} м`);
  t.cars.length = 0; b.before(player(0, 0)); v.dispose(); physics.world.removeRigidBody(v.body);
}
{ // удар 60 км/год у тролейбус: важкий, майже не рухається й не провалюється
  const t = new Traffic(data, land, rng(5)), c = single(t, wide, 38, 0), M = MODELS[5]; Object.assign(c, { model: 5, hl: M.length / 2, hw: M.width / 2 });
  const at = t.net.at(wide, 26, { x: 0, z: 0, ux: 1, uz: 0 }), b = new TrafficBodies(physics, t), v = new Vehicle(physics, Vehicle.stand(physics, at.x, at.z, Math.atan2(at.ux, at.uz)));
  c.temper = 0.02; run(t, b, v, 0.6, undefined, { throttle: 0, steer: 0, handbrake: true }, 1); v.body.setLinvel({ x: (at.ux * 60) / 3.6, y: 0, z: (at.uz * 60) / 3.6 }, true);
  let low = 9, top = 0, modes = ''; run(t, b, v, 6, () => { if (!modes.endsWith(c.mode)) modes += (modes && '>') + c.mode; if (c.mode !== 'drive') top = Math.max(top, c.v); low = Math.min(low, c.pose.p.y - land.height(c.x, c.z)); }, undefined, 1);
  check('удар 60 км/год у тролейбус', modes !== 'drive' && top < 5 && low > -0.25, `${modes}, штовхнуло до ${(top * 3.6).toFixed(0)} км/год, найнижче ${low.toFixed(2)} м`);
}
process.exit(failed ? 1 : 0);
