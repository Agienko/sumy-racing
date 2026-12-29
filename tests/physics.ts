/** Перевірка фізики без браузера: npm test. Два світи: рівний майданчик для машини та справжня ділянка Сум. */
import { readFileSync } from 'node:fs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.ts';
import { Vehicle } from '../src/physics/Vehicle.ts';
import type { DriveInput } from '../src/physics/Vehicle.ts';
import { Damage } from '../src/game/Damage.ts';
import { Debris } from '../src/physics/Debris.ts';
import { Roads } from '../src/game/Roads.ts';
import { axisAngle, rotate } from '../src/core/types.ts';
import type { Level } from '../src/core/types.ts';

const sumy = JSON.parse(readFileSync(new URL('../public/city/level.json', import.meta.url), 'utf8')) as Level;
const pad: Level = { ...sumy, play: [-400, -400, 400, 400], land: { v: [], i: [] }, walls: [], trees: [], lamps: [], benches: [], signals: [], bollards: [], barriers: [], altanka: [300, 300, 0, 3.7] };
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
async function setup(level: Level, x = 0, z = 0, yaw = 0) {
  const ph = await PhysicsWorld.create(level), car = new Vehicle(ph, { p: { x, y: 0.7, z }, q: axisAngle(0, 1, 0, yaw) });
  const run = (sec: number, i: Partial<DriveInput> | (() => Partial<DriveInput>), each?: (t: number) => boolean | void) => { for (let t = 0; t < sec; t += STEP) { car.update({ throttle: 0, steer: 0, handbrake: false, ...(typeof i === 'function' ? i() : i) }); ph.step(); if (each?.(t)) return t; } return sec; };
  const upY = () => rotate(car.pose().q, { x: 0, y: 1, z: 0 }).y;
  return { ph, car, run, upY };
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

// ---- справжня ділянка
const roads = new Roads(sumy);
{
  const s = roads.lane(20, 60, 0.9, 0.45)!, { car, run, upY } = await setup(sumy, 4, 38, Math.atan2(0.5, 1)); run(1, {});
  check('стоїть на місці всередині карти', upY() > 0.98 && car.contacts() >= 3, `y=${car.pose().p.y.toFixed(2)}, смуга поруч x=${s.x.toFixed(0)} z=${s.z.toFixed(0)}`);
  car.reset(38, 50, Math.atan2(-0.45, -0.9)); let hit = 0, y = 9; run(6, { throttle: 0.8 }, () => { hit = Math.max(hit, ...car.touches().map((c) => c.dv)); y = Math.min(y, car.pose().p.y); });
  check('бордюр і дерева: не провалюється, не перекидається', y > 0.35 && upY() > 0.7, `найнижче y=${y.toFixed(2)} up=${upY().toFixed(2)} найбільший удар ${hit.toFixed(1)} м/с`);
}
{ // у стіну будинку під прямим кутом
  const w = sumy.walls.filter(([ax, az, bx, bz, lo]) => lo === 0 && Math.hypot(bx - ax, bz - az) > 25 && Math.hypot((ax + bx) / 2, (az + bz) / 2) < 110)[0], [ax, az, bx, bz] = w, l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l, mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const clean = { ...sumy, trees: [], lamps: [], benches: [], signals: [], bollards: [], walls: [w] };
  for (const s of [1, -1]) { const { car, run, upY } = await setup(clean, mx + nx * s * 14, mz + nz * s * 14, Math.atan2(-nx * s, -nz * s)); run(0.4, {}); run(4, { throttle: 1 }); const p = car.pose().p, d = ((p.x - mx) * nx + (p.z - mz) * nz) * s; check(`стіна будинку, бік ${s}`, d > 0.5 && upY() > 0.8, `зупинилась за ${d.toFixed(2)} м, up ${upY().toFixed(2)}`); }
}
{ // R з будь-якого місця ставить на вулицю, не в стіну й не в стовп
  let bad = 0, n = 0; const { ph } = await setup(sumy), [x0, z0, x1, z1] = sumy.play;
  for (let x = x0 + 8; x < x1 - 8; x += 9) for (let z = z0 + 8; z < z1 - 8; z += 9) for (const d of [1, -1]) {
    const s = roads.lane(x, z, d, 0.3)!; if (s.x < x0 + 3 || s.x > x1 - 3 || s.z < z0 + 3 || s.z > z1 - 3) continue; n++;
    let hit = false; const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) }; for (const [ax, az, bx, bz] of sumy.walls) { const ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((s.x - ax) * ex + (s.z - az) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(ax + ex * t - s.x, az + ez * t - s.z) < 1.2) hit = true; }
    for (const [tx, tz] of [...sumy.trees, ...sumy.lamps] as number[][]) { const u = (tx - s.x) * f.x + (tz - s.z) * f.z, w = Math.abs(-(tx - s.x) * f.z + (tz - s.z) * f.x); if (Math.abs(u) < 2.2 && w < 1.05) hit = true; }
    if (hit) bad++;
  }
  void ph; check('повернення на дорогу', bad === 0, `${n} точок, поганих ${bad}`);
}
check('назви вулиць', roads.nearest(0, -35, true)?.street.name === 'Покровська площа' && roads.nearest(-160, 20, true)?.street.name === 'Петропавлівська вулиця', `${roads.nearest(0, -35, true)?.street.name}; ${roads.nearest(-160, 20, true)?.street.name}`);
{ // круг площею: сам їде 60 с і тримається дороги
  const s = roads.lane(80, -2, -1, 0)!, { car, run, upY } = await setup(sumy, s.x, s.z, s.yaw); let dist = 0, off = 0, last = car.pose().p, stuck = 0;
  run(60, () => { const { p, q } = car.pose(), f = rotate(q, { x: 0, y: 0, z: 1 }), l = roads.lane(p.x + f.x * 13, p.z + f.z * 13, f.x, f.z)!, a = Math.atan2(l.x - p.x, l.z - p.z) - Math.atan2(f.x, f.z), e = Math.atan2(Math.sin(a), Math.cos(a)); return { throttle: car.speed < 12 ? 0.8 : 0, steer: Math.max(-1, Math.min(1, e * 2.6)) }; },
    () => { const p = car.pose().p; dist += Math.hypot(p.x - last.x, p.z - last.z); last = p; const r = roads.nearest(p.x, p.z)!; if (r.dist > r.street.width / 2 + 3) off += STEP; if (Math.abs(car.speed) < 0.5) stuck += STEP; });
  check('їзда вулицями без керма людини', dist > 150 && upY() > 0.8, `${dist.toFixed(0)} м за 60 с, поза дорогою ${off.toFixed(1)} с, стояла ${stuck.toFixed(1)} с, кінець x=${last.x.toFixed(0)} z=${last.z.toFixed(0)}`);
}
// ---- пошкодження
{
  const wall: Level = { ...pad, walls: [[-60, 60, 60, 60, 0, 8]] }, pole: Level = { ...pad, lamps: [[0.5, 60, 0, 0]] };
  const crash = async (level: Level, kmh: number, yaw = 0, sec = 1.2) => {
    const { ph, car } = await setup(level, 0, 60 - 6 * Math.cos(yaw), yaw), debris = new Debris(ph), dmg = new Damage(debris), v = kmh / 3.6; const seen = { dents: 0, deepest: 0, scratches: 0, sparks: 0 };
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
