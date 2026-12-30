/** Перевірка фізики без браузера: npm test. Два світи: рівний майданчик для машини та справжня ділянка Сум. */
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.ts';
import { Vehicle } from '../src/physics/Vehicle.ts';
import type { DriveInput } from '../src/physics/Vehicle.ts';
import { Damage } from '../src/game/Damage.ts';
import { CameraRig } from '../src/game/CameraRig.ts';
import { Debris } from '../src/physics/Debris.ts';
import { Roads } from '../src/game/Roads.ts';
import { inside, Terrain } from '../src/core/terrain.ts';
import { axisAngle, rotate } from '../src/core/types.ts';
import type { Level, Wall } from '../src/core/types.ts';
import { build, city, keysAround, pad as flat, padTile, tileData } from './city.ts';

const sumy = city(), pad = flat(sumy);
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
/** Рівний майданчик або справжнє місто з блоками довкола точки. bare: без стін */
async function setup(level: Level, x = 0, z = 0, yaw = 0, walls: Wall[] | null = null) {
  const ph = await PhysicsWorld.create(level);
  if (level.tiles.length === 1) for (const _ of ph.addTile('0_0', padTile(walls ?? []))); else for (const k of keysAround(level, x, z, 60)) build(ph, k, walls ? (t) => ({ ...t, walls, rails: [] }) : undefined);
  ph.step(); const car = new Vehicle(ph, Vehicle.stand(ph, x, z, yaw));
  const run = (sec: number, i: Partial<DriveInput> | (() => Partial<DriveInput>), each?: (t: number) => boolean | void) => { for (let t = 0; t < sec; t += STEP) { car.update({ throttle: 0, steer: 0, handbrake: false, ...(typeof i === 'function' ? i() : i) }); ph.step(); if (each?.(t)) return t; } return sec; };
  const upY = () => rotate(car.pose().q, { x: 0, y: 1, z: 0 }).y;
  return { ph, car, run, upY };
}
{
  const { car, run } = await setup(pad, 0, -380); run(1, {});
  // камера на повному газі: ні місце, ні кут огляду не стрибають між кадрами
  const rig = new CameraRig(), seen: number[][] = []; run(17, { throttle: 1 }, () => { const s = rig.update(car.pose(), car.body.linvel(), STEP, () => 1, () => 0), p = car.pose().p; seen.push([Math.hypot(s.eye.x - p.x, s.eye.z - p.z), s.eye.y - p.y, s.fov]); });
  const leap = [0, 1, 2].map((k) => Math.max(...seen.slice(1).map((r, i) => Math.abs(r[k] - seen[i][k])))); check('камера на швидкості не стрибає', car.speed > 35 && leap[0] < 0.03 && leap[1] < 0.03 && leap[2] < 0.3, `${(car.speed * 3.6).toFixed(0)} км/год, відстань ${(leap[0] * 100).toFixed(1)} см, висота ${(leap[1] * 100).toFixed(1)} см, кут ${leap[2].toFixed(2)}° за кадр`);
}
{
  const { car, run, upY } = await setup(pad); run(2, {});
  const p = car.pose().p; check('стоїть рівно', Math.abs(p.y - 0.55) < 0.05 && upY() > 0.999 && car.contacts() === 4, `y=${p.y.toFixed(3)} колеса=${car.contacts()}`);
  const t = run(20, { throttle: 1 }, () => car.speed > 100 / 3.6); check('0-100 км/год', t > 4 && t < 12, `${t.toFixed(1)} с`);
  const z = car.pose().p.z, tb = run(10, { throttle: -1 }, () => car.speed < 0.6); check('гальмування 100-0', tb > 2 && tb < 7, `${tb.toFixed(1)} с, ${Math.abs(car.pose().p.z - z).toFixed(0)} м`);
}
{
  const { car, run, upY } = await setup(pad); run(0.5, {}); run(3, { throttle: 1 }); const v0 = car.speed, f0 = rotate(car.pose().q, { x: 0, y: 0, z: 1 }); let minUp = 1;
  run(1, { throttle: 0.3, steer: 1 }, () => { minUp = Math.min(minUp, upY()); }); const f = rotate(car.pose().q, { x: 0, y: 0, z: 1 }), turn = Math.atan2(f.x, f.z) - Math.atan2(f0.x, f0.z);
  check('steer=+1 повертає ліворуч, без перекидання', turn > 0.2 && minUp > 0.9, `${(v0 * 3.6).toFixed(0)} км/год, кут ${(turn * 57.3).toFixed(0)}°, up ${minUp.toFixed(3)}`);
}
{
  const { car, run } = await setup(pad); run(0.5, {}); run(3, { throttle: 1 }); let slip = 0;
  run(1.3, { steer: 1, handbrake: true }, () => { const v = car.body.linvel(), r = rotate(car.pose().q, { x: 1, y: 0, z: 0 }); slip = Math.max(slip, Math.abs(v.x * r.x + v.z * r.z)); });
  check('ручник зриває зад', slip > 2.5, `бокова швидкість ${slip.toFixed(1)} м/с`);
}
{ const { car, run } = await setup(pad); run(0.5, {}); run(3, { throttle: -1 }); check('задній хід', car.speed < -5 && car.speed > -10, `${(car.speed * 3.6).toFixed(0)} км/год`); }

// ---- справжнє місто
const home = '2_1';
const roads = new Roads(sumy), hill = new Terrain(sumy.terrain);
{
  const s = roads.lane(20, 60, 0.9, 0.45)!, { car, run, upY } = await setup(sumy, 4, 38, Math.atan2(0.5, 1)); run(1, {});
  check('стоїть на місці всередині карти', upY() > 0.98 && car.contacts() >= 3, `y=${car.pose().p.y.toFixed(2)}, смуга поруч x=${s.x.toFixed(0)} z=${s.z.toFixed(0)}`);
  car.reset(38, 50, Math.atan2(-0.45, -0.9)); let hit = 0, y = 9; run(6, { throttle: 0.8 }, () => { hit = Math.max(hit, ...car.touches().map((c) => c.dv)); const p = car.pose().p; y = Math.min(y, p.y - hill.height(p.x, p.z)); });
  check('бордюр і дерева: не провалюється, не перекидається', y > 0.35 && upY() > 0.7, `найнижче над землею ${y.toFixed(2)} up=${upY().toFixed(2)} найбільший удар ${hit.toFixed(1)} м/с`);
}
{ // у стіну будинку під прямим кутом
  const w = tileData(home).walls.filter(([ax, az, bx, bz, lo]) => lo < hill.height((ax + bx) / 2, (az + bz) / 2) && Math.hypot(bx - ax, bz - az) > 25 && Math.hypot((ax + bx) / 2, (az + bz) / 2) < 110)[0], [ax, az, bx, bz] = w, l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l, mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const clean = { ...sumy, trees: [], lamps: [], benches: [], signals: [], bollards: [] };
  for (const s of [1, -1]) { const { car, run, upY } = await setup(clean, mx + nx * s * 14, mz + nz * s * 14, Math.atan2(-nx * s, -nz * s), [w]); run(0.4, {}); run(4, { throttle: 1 }); const p = car.pose().p, d = ((p.x - mx) * nx + (p.z - mz) * nz) * s; check(`стіна будинку, бік ${s}`, d > 0.5 && upY() > 0.8, `зупинилась за ${d.toFixed(2)} м, up ${upY().toFixed(2)}`); }
}
{ // R з будь-якого місця ставить на вулицю, не в стіну, не в стовп і не у воду
  let bad = 0, n = 0, where = ''; const [x0, z0, x1, z1] = sumy.play, cell = 12, near = new Map<string, number[][]>();
  const put = (x: number, z: number, o: number[]) => { const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`, l = near.get(k); if (l) l.push(o); else near.set(k, [o]); };
  for (const [i, j] of sumy.tiles) for (const w of tileData(`${i}_${j}`).walls) { const l = Math.hypot(w[2] - w[0], w[3] - w[1]), m = Math.ceil(l / 6); let was = ''; for (let q = 0; q <= m; q++) { const x = w[0] + (w[2] - w[0]) * q / m, z = w[1] + (w[3] - w[1]) * q / m, k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; if (k !== was) put(x, z, w); was = k; } }
  for (const [x, z] of [...sumy.trees, ...sumy.lamps] as number[][]) put(x, z, [x, z]);
  const done = new Set<string>();
  for (let x = x0 + 8; x < x1 - 8; x += 13) for (let z = z0 + 8; z < z1 - 8; z += 13) for (const d of [1, -1]) {
    const s = roads.lane(x, z, d, 0.3)!, id = `${s.x.toFixed(1)},${s.z.toFixed(1)}`; if (done.has(id) || s.x < x0 + 3 || s.x > x1 - 3 || s.z < z0 + 3 || s.z > z1 - 3) continue; done.add(id); n++;
    let hit = sumy.water.some((w) => inside(s.x, s.z, w.pts) && hill.height(s.x, s.z) < w.y + 0.5); const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) }, y = hill.height(s.x, s.z), cx = Math.floor(s.x / cell), cz = Math.floor(s.z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of near.get(`${cx + a},${cz + b}`) ?? []) {
      if (o.length === 2) { const u = (o[0] - s.x) * f.x + (o[1] - s.z) * f.z, w = Math.abs(-(o[0] - s.x) * f.z + (o[1] - s.z) * f.x); if (Math.abs(u) < 2.2 && w < 1.05) hit = true; continue; }
      const [ax, az, bx, bz, lo, top] = o, ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((s.x - ax) * ex + (s.z - az) * ez) / (ex * ex + ez * ez || 1))); if (lo < y + 2 && top > y && Math.hypot(ax + ex * t - s.x, az + ez * t - s.z) < 1.2) hit = true;
    }
    if (hit) { bad++; if (bad < 30) where += ` ${s.x.toFixed(0)},${s.z.toFixed(0)}`; }
  }
  check('повернення на дорогу', bad === 0, `${n} точок, поганих ${bad}${where}`);
}
{ // схили: де найкрутіше, там стоїть на ручнику, рушає вгору, R кладе на схил, гальмує вниз
  let best = { g: 0, x: 0, z: 0, yaw: 0 };
  for (const s of sumy.streets) if (s.kind !== 'service') for (let i = 1; i < s.pts.length; i++) { const [a, b] = [s.pts[i - 1], s.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue; for (let t = 0; t <= l; t += 4) { const x = a[0] + (b[0] - a[0]) * t / l, z = a[1] + (b[1] - a[1]) * t / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, g = (hill.height(x + dx * 8, z + dz * 8) - hill.height(x - dx * 8, z - dz * 8)) / 16; if (Math.min(x - sumy.play[0], sumy.play[2] - x, z - sumy.play[1], sumy.play[3] - z) > 25 && Math.abs(g) > best.g) best = { g: Math.abs(g), x, z, yaw: Math.atan2(dx * Math.sign(g), dz * Math.sign(g)) }; } }
  const at = `${(best.g * 100).toFixed(1)}% x=${best.x.toFixed(0)} z=${best.z.toFixed(0)}`, clean = { ...sumy, trees: [], lamps: [], signals: [], bollards: [], benches: [] }, move = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  { const { car, run } = await setup(clean, best.x, best.z, best.yaw, []); run(1, { handbrake: true }); const p = car.pose().p; run(10, { handbrake: true }); const d = move(car.pose().p, p); check('найкрутіша вулиця: ручник тримає', d < 0.15 && car.contacts() === 4, `${at}, з'їхала на ${(d * 100).toFixed(1)} см за 10 с`); }
  { const { car, run } = await setup(clean, best.x, best.z, best.yaw, []); run(1, {}); const p = car.pose().p; run(5, {}); const d = move(car.pose().p, p); check('без газу машина не котиться сама', d < 0.15, `за 5 с ${(d * 100).toFixed(1)} см`); }
  { const { car, run, upY } = await setup(clean, best.x, best.z, best.yaw, []); const y = car.pose().p.y; run(1.5, { throttle: 1 }); check('рушає вгору', car.speed > 5 && car.pose().p.y > y - 0.1 && upY() > 0.9, `${(car.speed * 3.6).toFixed(0)} км/год за 1.5 с`); }
  { const { car, run } = await setup(clean, best.x, best.z, best.yaw + Math.PI, []); run(1, { throttle: 1 }); const p = car.pose().p, v = car.speed; run(8, { throttle: -1 }, () => car.speed < 0.6); check('гальмує вниз', car.speed < 1, `з ${(v * 3.6).toFixed(0)} км/год за ${move(car.pose().p, p).toFixed(1)} м`); }
}
{ // кинуте згори ніде не провалюється, висота фізики = висота рельєфу; блоки додаємо й прибираємо по черзі
  const ph = await PhysicsWorld.create(sumy), [x0, z0, x1, z1] = sumy.play, empty = ph.world.colliders.len(); let worst = 0, holes = 0, n = 0, build0 = 0, chunk = 0, at = '', gap = '';
  for (const [i, j] of sumy.tiles) {
    const key = `${i}_${j}`, g = ph.addTile(key, tileData(key)); let sum = 0; for (;;) { const t = performance.now(), end = g.next().done, d = performance.now() - t; sum += d; chunk = Math.max(chunk, d); if (end) break; } build0 = Math.max(build0, sum); ph.step();
    const ax = Math.max(x0, sumy.view[0] + i * sumy.tile) + 1, bz = Math.min(z1, sumy.view[3] - j * sumy.tile) - 1, bx = Math.min(x1, sumy.view[0] + (i + 1) * sumy.tile), az = Math.max(z0, sumy.view[3] - (j + 1) * sumy.tile);
    for (let x = ax; x < bx; x += 4.7) for (let z = bz; z > az; z -= 4.7) {
      const y = hill.height(x, z), ray = (o: number) => ph.world.castRay(new RAPIER.Ray({ x: x + o, y: y + 0.9, z: z + o }, { x: 0, y: -1, z: 0 }), 9, true, undefined, undefined, undefined, undefined, (c) => ph.surface(c.handle) === 'ground'); n++;
      let hit = ray(0); if (!hit || hit.timeOfImpact > 1.2) hit = ray(0.03);   // промінь рівно у стик двох трикутників проходить наскрізь
      if (!hit) { holes++; gap ||= ` ${x.toFixed(0)},${z.toFixed(0)}`; continue; }
      const up = 0.9 - hit.timeOfImpact, d = Math.max(-up, up - sumy.high); if (sumy.water.some((w) => [-0.3, 0.3].some((o) => inside(x + o, z, w.pts) || inside(x, z + o, w.pts)))) continue; if (d > worst) { worst = d; at = `${x.toFixed(0)},${z.toFixed(0)}`; }
    }
    ph.dropTile(key);
  }
  check('фізична земля збігається з рельєфом', holes === 0 && worst < 0.35, `${n} точок, дірок ${holes}${gap}, найбільше відхилення ${(worst * 100).toFixed(1)} см біля ${at}`);
  check('блок будується шматками й зникає повністю', ph.world.colliders.len() === empty, `блок до ${build0.toFixed(0)} мс, шматок до ${chunk.toFixed(0)} мс, лишилося тіл ${ph.world.colliders.len() - empty}`);
}
for (const d of (sumy.terrain.decks ?? []).filter((q) => (roads.nearest((q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2)?.dist ?? 99) < 9 && Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > 34 && [q.a, q.b].every(([x, z]) => x > sumy.play[0] + 20 && x < sumy.play[2] - 20 && z > sumy.play[1] + 20 && z < sumy.play[3] - 20))) { // мости: через кожен можна проїхати
  const l = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), ux = (d.b[0] - d.a[0]) / l, uz = (d.b[1] - d.a[1]) / l, s = roads.lane(d.a[0] + ux * 3, d.a[1] + uz * 3, ux, uz)!, name = roads.nearest((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2)?.street.name ?? 'міст';
  const { ph, car, run, upY } = await setup(sumy, s.x, s.z, s.yaw), have = keysAround(sumy, s.x, s.z, 60); for (const k of keysAround(sumy, s.x, s.z, 260)) if (!have.includes(k)) build(ph, k); const along = () => { const p = car.pose().p; return (p.x - d.a[0]) * ux + (p.z - d.a[1]) * uz; }; let low = 9, hop = 0, up = 1;
  const t = run(40, () => { const { p, q } = car.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), g = roads.lane(p.x + f.x * 13, p.z + f.z * 13, f.x, f.z)!, a = Math.atan2(g.x - p.x, g.z - p.z) - Math.atan2(f.x, f.z); return { throttle: car.speed < 13 ? 0.8 : 0, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.6)) }; }, () => { const p = car.pose().p, h = p.y - hill.height(p.x, p.z); low = Math.min(low, h); hop = Math.max(hop, h); up = Math.min(up, upY()); return along() > l + 3; });
  check(`міст ${l.toFixed(0)} м, ${name}`, along() > l + 2 && low > 0.35 && hop < 1.1 && up > 0.93, `${t.toFixed(1)} с, над дорогою ${low.toFixed(2)}..${hop.toFixed(2)} м, up ${up.toFixed(2)}`);
}
{ // з дна водойми не можна заїхати під землю: місця й напрямки, де машина колись провалювалась
  const spots = [[724, -1007, 744, -976], [582, -887, 613, -895], [560, -889, 618, -890], [93, -758, 105, -789], [181, -922, 145, -895], [788, -763, 811, -761], [94, -761, 155, -782], [193, -908, 181, -941], [93, -756, 103, -732], [670, -1004, 657, -944], [179, -925, 156, -892], [799, -771, 762, -763], [561, -886, 573, -876], [596, -904, 547, -870], [705, -1019, 670, -1024], [89, -764, 131, -736], [631, -943, 638, -983], [170, -926, 155, -890]];
  let low = 9, bad = ''; for (const [x, z, tx, tz] of spots) { const yaw = Math.atan2(tx - x, tz - z), { car, run } = await setup(sumy, x, z, yaw); car.body.setLinvel({ x: Math.sin(yaw) * 12, y: 0, z: Math.cos(yaw) * 12 }, true); let m = 9; run(4, { throttle: 1 }, () => { const p = car.pose().p; m = Math.min(m, p.y - hill.ground(p.x, p.z)); return m < -4; }); low = Math.min(low, m); if (m < -2) bad += ` ${x},${z}`; }
  check('з води не провалюється під землю', !bad, `${spots.length} заїздів, найнижче ${low.toFixed(2)} м від рельєфу${bad && ', провалилось:' + bad}`);
}
{ // огорожа вздовж Псла: зі 110 км/год у річку не вилетіти, і в ряду немає дірок
  const clean = { ...sumy, trees: [], lamps: [], benches: [], signals: [], bollards: [] }, wet = (x: number, z: number) => sumy.water.some((w) => inside(x, z, w.pts)), fence = sumy.tiles.flatMap(([i, j]) => tileData(`${i}_${j}`).rails).filter((r) => r[5] - r[4] > 1.9 && Math.hypot(r[2] - r[0], r[3] - r[1]) > 0.5 && [0, 1, 2, 3, 4, 5, 6, 7].some((k) => [3, 8, 14].some((d) => wet((r[0] + r[2]) / 2 + d * Math.cos(k * 0.785), (r[1] + r[3]) / 2 + d * Math.sin(k * 0.785)))));
  let n = 0, bad = '', gaps = 0; for (const r of fence) if (fence.filter((o) => o !== r && [[r[2], r[3]]].some(([x, z]) => Math.hypot(o[0] - x, o[1] - z) < 0.6)).length === 0) gaps++;
  for (let k = 5; k < fence.length; k += 9) {
    const [ax, az, bx, bz, lo] = fence[k], l = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2; let nx = -(bz - az) / l, nz = (bx - ax) / l; if (wet(mx + nx * 3, mz + nz * 3)) { nx = -nx; nz = -nz; } if (wet(mx + nx * 9, mz + nz * 9) || !wet(mx - nx * 3, mz - nz * 3) || hill.height(mx, mz) > lo + 3 || hill.height(mx + nx * 9, mz + nz * 9) > lo + 7) continue;   // під мостом «земля» означає полотно мосту, туди машину не поставити
    const { car, run } = await setup(clean, mx + nx * 9, mz + nz * 9, Math.atan2(-nx, -nz)); car.body.setLinvel({ x: -nx * 30.5, y: 0, z: -nz * 30.5 }, true); let out = 9; run(1.6, { throttle: 1 }, () => { const p = car.pose().p; if (Math.abs((p.x - mx) * nz - (p.z - mz) * nx) < 4) out = Math.min(out, (p.x - mx) * nx + (p.z - mz) * nz); }); const p = car.pose().p;
    n++; if (out < 0.2 || wet(p.x, p.z)) bad += ` ${mx.toFixed(0)},${mz.toFixed(0)}(${out.toFixed(1)})`;
  }
  check('огорожа Псла тримає машину', n > 20 && !bad && gaps <= 2, `${n} ударів зі 110 км/год, пробито${bad || ' 0'}, кінців ряду ${gaps}, секцій ${fence.length}`);
}
for (const [name, k] of [['з площі у двір', 1], ['з двору на площу', -1]] as const) { // проїзд крізь податкову: лінія building_passage з карти
  const [ux, uz] = [0.481 * k, -0.877 * k], mx = -6.3, mz = -66.4, { ph, car, run, upY } = await setup(sumy, mx - ux * 14, mz - uz * 14, Math.atan2(ux, uz)); for (const q of keysAround(sumy, mx, mz, 60)) if (!keysAround(sumy, mx - ux * 14, mz - uz * 14, 60).includes(q)) build(ph, q);
  const dmg = new Damage(new Debris(ph)); let off = 0; const t = run(8, () => ({ throttle: car.speed < 8 ? 0.6 : 0 }), () => { const p = car.pose().p; off = Math.max(off, Math.abs((p.x - mx) * uz - (p.z - mz) * ux)); dmg.apply(car.touches(), car.pose(), car.body); return (p.x - mx) * ux + (p.z - mz) * uz > 11; });
  check(`арка податкової ${name}`, t < 7.9 && dmg.health === 1 && off < 1 && upY() > 0.95, `${t.toFixed(1)} с, убік ${off.toFixed(2)} м, стан ${dmg.health}`);
}
{ // підземний перехід: з'їхати кожними сходами, проїхати під дорогою й виїхати іншими, без вм'ятин
  const W = [166.9, -59.9], H = [202.4, -39.4], B = [168, 19.6], out: Record<string, number[]> = { парк: [154, -41], алея: [178.5, -77.5], північ: [212.8, -58], острів: [198.2, -20.8], південь: [170.5, 40], міст: [187, 25.4] }, h2 = [205, -33.4];
  const routes: [string, string, number[][]][] = [['парк', 'північ', [W, H]], ['північ', 'південь', [H, B]], ['південь', 'алея', [B, H, W]], ['алея', 'острів', [W, H, h2]], ['міст', 'парк', [B, H, W]], ['острів', 'алея', [h2, H, W]], ['парк', 'міст', [W, H, B]]];
  const cars = { ...sumy, benches: [] };
  for (const [from, to, mid] of routes) {
    const way = [out[from], ...mid, out[to]], [a, b] = way, { ph, car, run, upY } = await setup(cars, a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])), dmg = new Damage(new Debris(ph)); const early = (i: number) => { const p = way[i - 1], q = way[i], r = way[i + 1]; if (!r) return 2.5; const e = Math.atan2(r[0] - q[0], r[1] - q[1]) - Math.atan2(q[0] - p[0], q[1] - p[1]); return Math.min(7, Math.max(2, 4.8 * Math.abs(Math.tan(Math.atan2(Math.sin(e), Math.cos(e)) / 2)))); };   // за скільки до кута починати поворот радіусом 4,8 м
    let k = 1, deep = 0, up = 1, low = 9;
    const t = run(75, () => {
      const { p, q } = car.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), g = way[k], d = Math.hypot(g[0] - p.x, g[1] - p.z); if (d < early(k) && k < way.length) k++;
      const n = way[Math.min(k, way.length - 1)], e0 = Math.atan2(n[0] - p.x, n[1] - p.z) - Math.atan2(f.x, f.z), e = Math.atan2(Math.sin(e0), Math.cos(e0)), slow = Math.abs(e) > 0.35 || d < 9 ? 2.2 : 6;
      return { throttle: car.speed < slow ? 0.55 : car.speed > slow + 1 ? -0.5 : 0, steer: Math.max(-1, Math.min(1, e * 2.6)) };
    }, () => { const p = car.pose().p; deep = Math.max(deep, hill.ground(p.x, p.z) - p.y); up = Math.min(up, upY()); low = Math.min(low, p.y - hill.height(p.x, p.z, p.y)); dmg.apply(car.touches(), car.pose(), car.body); return k === way.length; });
    const p = car.pose().p; check(`підземний перехід, ${from} -> ${to}`, k === way.length && deep > 2 && up > 0.9 && low > 0.2 && dmg.health > 0.97, `${t.toFixed(1)} с, глибина ${deep.toFixed(1)} м, up ${up.toFixed(2)}, найнижче ${low.toFixed(2)} м, стан ${dmg.health.toFixed(2)}, кінець ${p.x.toFixed(0)},${p.z.toFixed(0)} точка ${k}/${way.length}`);
  }
}
check('назви вулиць', roads.nearest(0, -35, true)?.street.name === 'Покровська площа' && roads.nearest(-160, 20, true)?.street.name === 'Петропавлівська вулиця', `${roads.nearest(0, -35, true)?.street.name}; ${roads.nearest(-160, 20, true)?.street.name}`);
{ // круг площею: сам їде 60 с і тримається дороги
  const s = roads.lane(80, -2, -1, 0)!, { ph, car, run, upY } = await setup(sumy, s.x, s.z, s.yaw); for (const k of keysAround(sumy, s.x, s.z, 700)) if (!keysAround(sumy, s.x, s.z, 60).includes(k)) build(ph, k); let dist = 0, off = 0, last = car.pose().p, stuck = 0;
  run(60, () => { const { p, q } = car.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), l = roads.lane(p.x + f.x * 13, p.z + f.z * 13, f.x, f.z)!, a = Math.atan2(l.x - p.x, l.z - p.z) - Math.atan2(f.x, f.z), e = Math.atan2(Math.sin(a), Math.cos(a)); return { throttle: car.speed < 12 ? 0.8 : 0, steer: Math.max(-1, Math.min(1, e * 2.6)) }; },
    () => { const p = car.pose().p; dist += Math.hypot(p.x - last.x, p.z - last.z); last = p; const r = roads.nearest(p.x, p.z)!; if (r.dist > r.street.width / 2 + 3) off += STEP; if (Math.abs(car.speed) < 0.5) stuck += STEP; });
  check('їзда вулицями без керма людини', dist > 150 && upY() > 0.8, `${dist.toFixed(0)} м за 60 с, поза дорогою ${off.toFixed(1)} с, стояла ${stuck.toFixed(1)} с, кінець x=${last.x.toFixed(0)} z=${last.z.toFixed(0)}`);
}
// ---- пошкодження
{
  const wall: Wall[] = [[-60, 60, 60, 60, 0, 8]], pole = flat(sumy, { lamps: [[0.5, 60, 0, 0]] });
  const crash = async (what: Wall[] | Level, kmh: number, yaw = 0, sec = 1.2) => {
    const { ph, car } = await setup(Array.isArray(what) ? pad : what, 0, 60 - 6 * Math.cos(yaw), yaw, Array.isArray(what) ? what : []), debris = new Debris(ph), dmg = new Damage(debris), v = kmh / 3.6; const seen = { dents: 0, deepest: 0, scratches: 0, sparks: 0 };
    for (let t = 0; t < 0.5; t += STEP) { car.update({ throttle: 0, steer: 0, handbrake: false }); ph.step(); }
    car.body.setLinvel({ x: Math.sin(yaw) * v, y: 0, z: Math.cos(yaw) * v }, true);
    for (let t = 0; t < sec; t += STEP) { car.update({ throttle: 0.3, steer: 0, handbrake: false }); ph.step(); debris.step(); dmg.apply(car.touches(), car.pose(), car.body); const f = dmg.frame(0); seen.dents += f.dents.length; for (const d of f.dents) seen.deepest = Math.max(seen.deepest, d.depth); seen.scratches += f.scratches.length; for (const s of f.sparks) seen.sparks += s.count; }
    return { dmg, debris, ...seen, text: `вм'ятин ${seen.dents}, глибина ${(seen.deepest * 100).toFixed(0)} см, іскор ${seen.sparks.toFixed(0)}, деталі ${dmg.parts.join('')}, скло ${dmg.glass.join('')}, фари ${dmg.lamps.map(Number).join('')}, стан ${(dmg.health * 100).toFixed(0)}%` };
  };
  const calm = await setup(sumy, 92, 2, -Math.PI / 2), quiet = new Damage(new Debris(calm.ph)); calm.run(3, { throttle: 1 }, () => { quiet.apply(calm.car.touches(), calm.car.pose(), calm.car.body); }); check('звичайна їзда не псує машину', quiet.health === 1, `стан ${quiet.health}`);
  const [a, b, c] = [await crash(wall, 4), await crash(wall, 30), await crash(wall, 80)];
  check('4 км/год у стіну: без наслідків', a.dents === 0 && a.dmg.health === 1, a.text);
  check('30 км/год у стіну: вм\'ятина, машина ще ціла', b.dents > 0 && b.deepest > 0.05 && !b.dmg.parts.slice(0, 2).includes(2), b.text);
  check('80 км/год у стіну: сильніше, деталі відпали', c.deepest > b.deepest && c.dmg.parts[2] === 2 && c.dmg.parts[3] === 0 && c.dmg.glass[0] > 0 && c.dmg.health < b.dmg.health, c.text);
  const p = c.debris.pose(2, 1)!; check('бампер лежить на землі, не провалився', p.p.y > -0.6 && p.p.y < 1.5, `y=${p.p.y.toFixed(2)}`);
  const l = await crash(pole, 45); check('ліхтар лівим боком: розбита лише ліва фара', !l.dmg.lamps[0] && l.dmg.lamps[1], l.text);
  const { ph, car } = await setup(pad), roof = new Damage(new Debris(ph)); let marks = 0;   // перевернута машина падає з 1.5 м і ковзає
  car.body.setTranslation({ x: 0, y: 2.4, z: 0 }, true); car.body.setRotation(axisAngle(0, 0, 1, Math.PI), true); car.body.setLinvel({ x: 0, y: 0, z: 10 }, true);
  for (let t = 0; t < 2; t += STEP) { car.update({ throttle: 0, steer: 0, handbrake: false }); ph.step(); roof.apply(car.touches(), car.pose(), car.body); marks += roof.frame(0).scratches.length; }
  check('падіння на дах: зім\'ято дах, а не низ', roof.zones[4] > 0 && marks > 0 && roof.health < 1, `дах ${roof.zones[4].toFixed(2)}, скло ${roof.glass.join('')}, подряпин ${marks}, стан ${(roof.health * 100).toFixed(0)}%`);
  const g = await crash(wall, 60, 1.3, 1.6); check('ковзання вздовж стіни: подряпини й іскри, ззаду ціла', g.scratches > 5 && g.sparks > 5 && g.dmg.zones[1] === 0, `подряпин ${g.scratches}, ${g.text}`);
}
process.exit(failed ? 1 : 0);
