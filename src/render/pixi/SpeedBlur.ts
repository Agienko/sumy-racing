import { PostEffect } from '@pixi/3d';
import { UniformGroup } from 'pixi.js';
import { EFFECTS } from '../../config/effects.ts';
import { rotate } from '../../core/types.ts';
import type { Pose, Vec3 } from '../../core/types.ts';

const B = EFFECTS.blur;
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
interface Eye { at: Vec3; axes: [Vec3, Vec3, Vec3]; cabin: boolean }

/**
 * Розмиття від руху камери. Готовий MotionBlurEffect не підходить: він вважає машину гравця нерухомою у світі й розмазує її разом із дорогою.
 * Тут точку кожного пікселя відновлено з глибини: де вона була на екрані минулого кадру, туди й тягнеться слід,
 * а все, що всередині коробки довкола машини гравця, лишається чітким і ні на що не розтікається.
 */
const code = (gpu: boolean): string => {
  const v2 = gpu ? 'vec2<f32>' : 'vec2', v3 = gpu ? 'vec3<f32>' : 'vec3', v4 = gpu ? 'vec4<f32>' : 'vec4', u = gpu ? 'fx.' : '', f = gpu ? 'let' : 'float', l2 = gpu ? 'let' : 'vec2', l3 = gpu ? 'let' : 'vec3', l4 = gpu ? 'let' : 'vec4', vr = (t: string) => (gpu ? 'var' : t);
  return `
${gpu ? 'fn mine(p: vec3<f32>) -> bool' : 'bool mine(vec3 p)'} {
  ${l4} q = ${v4}(p, 1.0);
  ${l3} c = abs(${v3}(dot(${u}uCarX, q), dot(${u}uCarY, q), dot(${u}uCarZ, q)));
  return c.x < 1.12 && c.y < 0.86 && c.z < 2.4;
}
${gpu ? 'fn effect(uv: vec2<f32>) -> vec4<f32>' : 'vec4 effect(vec2 uv)'} {
  ${l4} own = sampleColor(uv);
  if (${u}uBlur.x <= 0.0) { return own; }
  ${l3} p = viewPos(uv);
  if (mine(p)) { return own; }
  ${l4} q = ${v4}(p, 1.0);
  ${l3} w = ${v3}(dot(${u}uWasX, q), dot(${u}uWasY, q), dot(${u}uWasZ, q));
  if (w.z > -0.05) { return own; }
  ${vr('vec2')} trail = (uv - ((w.xy * projectionScale() / (-w.z) - projectionShift()) * 0.5 + 0.5)) * ${u}uBlur.x;
  ${f} pixels = length(trail / viewTexel());
  if (pixels < 0.7) { return own; }
  trail = trail * min(1.0, ${u}uBlur.y / pixels);
  ${l2} fc = uv / texel();
  ${f} jitter = fract(52.9829189 * fract(dot(fc, ${v2}(0.06711056, 0.00583715))));
  ${vr('vec4')} sum = own;
  ${vr('float')} n = 1.0;
  for (${gpu ? 'var i = 0' : 'int i = 0'}; i < ${B.samples}; i++) {
    ${l2} at = uv - trail * ((${gpu ? 'f32' : 'float'}(i) + jitter) / ${B.samples.toFixed(1)} - 0.5);
    if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 || mine(viewPos(at))) { continue; }
    sum += ${gpu ? 'sampleColorLod(at, 0.0)' : 'sampleColor(at)'};
    n += 1.0;
  }
  return sum / n;
}
`;
};
const FRAGMENT = { gpu: code(true), gl: code(false) };
const lane = () => ({ value: new Float32Array(4), type: 'vec4<f32>' as const });

export class SpeedBlur extends PostEffect {
  protected override readonly fragment = FRAGMENT;
  protected override readonly uniforms = new UniformGroup({ uBlur: lane(), uWasX: lane(), uWasY: lane(), uWasZ: lane(), uCarX: lane(), uCarY: lane(), uCarZ: lane() });
  private was: Eye | null = null;

  /** Щокадру, після того як камеру поставлено. pixel: скільки точок екрана в одній точці інтерфейсу */
  update(at: Vec3, target: Vec3, cabin: boolean, car: Pose, speedKmh: number, dt: number, pixel: number): void {
    const z = unit(sub(at, target)), x = unit(cross({ x: 0, y: 1, z: 0 }, z)), y = cross(z, x), now: Eye = { at: { ...at }, axes: [x, y, z], cabin }, was = this.was, u = this.uniforms.uniforms;
    this.was = now;
    const ramp = Math.min(1, Math.max(0, (speedKmh - B.from) / (B.full - B.from))), gap = was ? sub(at, was.at) : null;
    // стрибок камери (переставили машину, змінили вид) не розмазуємо
    const jump = !was || was.cabin !== cabin || Math.hypot(gap!.x, gap!.y, gap!.z) > 4;
    u.uBlur[0] = jump || dt <= 0 ? 0 : Math.min(1, B.shutter / dt) * ramp;
    u.uBlur[1] = B.longest * pixel;
    if (u.uBlur[0] > 0) {
      const row = (to: Float32Array, axis: Vec3, shift: number) => to.set([dot(axis, x), dot(axis, y), dot(axis, z), shift]);
      [u.uWasX, u.uWasY, u.uWasZ].forEach((to, i) => row(to, was!.axes[i], dot(was!.axes[i], gap!)));
      const far = sub(at, car.p), mid = [0, -0.36, 0];   // коробка від порога (над самою дорогою) до даху
      [u.uCarX, u.uCarY, u.uCarZ].forEach((to, i) => { const a = rotate(car.q, { x: Number(i === 0), y: Number(i === 1), z: Number(i === 2) }); row(to, a, dot(a, far) + mid[i]); });
    }
    this.uniforms.update();
  }
}
