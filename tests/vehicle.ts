/** Перевірка поведінки машини без браузера: node --experimental-strip-types tests/vehicle.ts */
import { readFileSync } from 'node:fs';
import { PhysicsWorld, STEP } from '../src/physics/PhysicsWorld.ts';
import { Vehicle } from '../src/physics/Vehicle.ts';
import type { DriveInput } from '../src/physics/Vehicle.ts';
import { axisAngle, rotate } from '../src/core/types.ts';
import type { Level } from '../src/core/types.ts';

const level = JSON.parse(readFileSync(new URL('../public/stage0/level.json', import.meta.url), 'utf8')) as Level;
let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
async function setup(z = 120, x = 0) {
  const ph = await PhysicsWorld.create({ ...level, lamps: [], trees: [] });
  const car = new Vehicle(ph, { p: { x, y: 0.7, z }, q: axisAngle(0, 1, 0, Math.PI) });
  const run = (sec: number, i: Partial<DriveInput>, each?: (t: number) => boolean | void) => { for (let t = 0; t < sec; t += STEP) { car.update({ throttle: 0, steer: 0, handbrake: false, ...i }); ph.step(); if (each?.(t)) return t; } return sec; };
  return { ph, car, run };
}
{
  const { car, run } = await setup(); run(2, {});
  const p = car.pose().p, up = rotate(car.pose().q, { x: 0, y: 1, z: 0 }).y;
  check('стоїть рівно', Math.abs(p.y - 0.55) < 0.05 && up > 0.999 && car.contacts() === 4, `y=${p.y.toFixed(3)} колеса=${car.contacts()} колесо y=${(p.y + car.wheel(0).p.y).toFixed(3)}`);
  const t = run(20, { throttle: 1 }, () => car.speed > 100 / 3.6);
  check('0-100 км/год', t > 4 && t < 12, `${t.toFixed(1)} с, x=${car.pose().p.x.toFixed(2)}, z=${car.pose().p.z.toFixed(0)}`);
  const z = car.pose().p.z, tb = run(10, { throttle: -1 }, () => car.speed < 0.6);
  check('гальмування 100-0', tb > 2 && tb < 7, `${tb.toFixed(1)} с, ${Math.abs(car.pose().p.z - z).toFixed(0)} м`);
}
{
  const { car, run } = await setup(170); run(0.5, {}); run(3, { throttle: 1 });
  const s0 = car.speed, y0 = rotate(car.pose().q, { x: 0, y: 0, z: 1 }); let minUp = 1;
  run(1, { throttle: 0.3, steer: 1 }, () => { minUp = Math.min(minUp, rotate(car.pose().q, { x: 0, y: 1, z: 0 }).y); });
  const f = rotate(car.pose().q, { x: 0, y: 0, z: 1 }), turn = Math.atan2(y0.x * f.z - y0.z * f.x, y0.x * f.x + y0.z * f.z);
  check('steer=+1 повертає ліворуч, без перекидання', turn < -0.2 && minUp > 0.9, `${(s0 * 3.6).toFixed(0)} км/год, кут ${(turn * 57.3).toFixed(0)}°, up ${minUp.toFixed(3)}`);
}
{
  const { car, run } = await setup(170); run(0.5, {}); run(3, { throttle: 1 }); let slip = 0;
  run(1.3, { steer: 1, handbrake: true }, () => { const v = car.body.linvel(), r = rotate(car.pose().q, { x: 1, y: 0, z: 0 }); slip = Math.max(slip, Math.abs(v.x * r.x + v.z * r.z)); });
  check('ручник зриває зад', slip > 2.5, `бокова швидкість ${slip.toFixed(1)} м/с`);
}
{
  const { ph, car, run } = await setup(0, 0); car.reset(0, 0, Math.PI / 2); run(0.5, {}); let hit = 0;
  run(4, { throttle: 1 }, () => { hit = Math.max(hit, ph.impact); });
  const up = rotate(car.pose().q, { x: 0, y: 1, z: 0 }).y;
  check('бордюр і стіна: не крізь, не догори дном', car.pose().p.x < 9 && up > 0.8 && hit > 4000, `x=${car.pose().p.x.toFixed(2)} up=${up.toFixed(2)} удар=${(hit / 1000).toFixed(0)} кН`);
}
{
  const { car, run } = await setup(); run(0.5, {}); run(3, { throttle: -1 });
  check('задній хід', car.speed < -5 && car.speed > -10, `${(car.speed * 3.6).toFixed(0)} км/год`);
}
process.exit(failed ? 1 : 0);
