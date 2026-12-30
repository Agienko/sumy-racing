import { Box, Geometry3D, Mesh3D, Vector3 } from '@pixi/3d';
import type { Container3D, Material3D, ShaderBit } from '@pixi/3d';
import { FLAG as F } from '../../config/flag.ts';
import type { Level, Vec3 } from '../../core/types.ts';
import { glsl, wgsl } from './water.ts';

const num = (x: number): string => x.toFixed(4);
const STEPS = 14;

/**
 * Тканина не тягнеться: ідемо від щогли вздовж полотнища маленькими кроками, а вітер лише повертає кожен крок убік і вниз.
 * Тому довжина завжди та сама, а складки біжать до вільного краю й там найбільші.
 * s, v = відстань від щогли й від нижнього краю, поділена на k = розмір прапора відносно FLAG.size; t = секунди; seed: щоб сусідні прапори не рухалися однаково.
 */
const clothBody = (gpu: boolean): string => `
  f gust = clamp(0.55 + 0.3 * sin(t * 0.43 + seed) + 0.2 * sin(t * 0.97 + 1.3 + seed) + 0.12 * sin(t * 2.1 + 0.5), 0.0, 1.0);
  f yaw = ${num(F.yaw)} + ${num(F.swing)} * (0.65 * sin(t * 0.31 + 0.8) + 0.35 * sin(t * 0.83 + seed));
  mut v3 p = vec3(0.0, v, 0.0); f ds = s / ${num(STEPS)}; f beat = t / sqrt(k) + seed * 7.0;
  for (${gpu ? 'var i = 0' : 'int i = 0'}; i < ${STEPS}; i++) {
    f a = (${gpu ? 'f32' : 'float'}(i) + 0.5) * ds; f u = a / ${num(F.size)}; f free = pow(max(u, 0.0001), 0.6) * (0.6 + 0.4 * gust);
    f turn = yaw + free * (${F.waves.map(([long, speed, amp, slant]) => { const k = (2 * Math.PI) / long; return `${num(amp)} * sin(${num(k)} * (a + v * ${num(slant)}) - beat * ${num(k * speed)})`; }).join(' + ')});
    f fall = mix(${num(F.sag[0])}, ${num(F.sag[1])}, gust) * (0.35 + 0.65 * u) + free * 0.1 * sin(a * 1.1 - beat * 3.4 + v * 0.5);
    p += vec3(cos(turn) * cos(fall), -sin(fall) * (1.0 - 0.05 * v), sin(turn) * cos(fall)) * ds;
  }
  return p * k;`;

/** position = нижній кут біля щогли, uv = місце на полотнищі в метрах, aColor = довжина, висота, seed, кольори */
const vertex = (gpu: boolean): string => {
  const at = gpu ? 'input.' : '', out = gpu ? 'output.' : '';
  return `{
    f k = ${at}aColor.x / ${num(F.size)}; f s = uv.x / k; f v = uv.y / k; f t = material.flow; f seed = ${at}aColor.z;
    v3 here = flagCloth(s, v, t, k, seed);
    v3 along = flagCloth(s + 0.05, v, t, k, seed) - here; v3 up = flagCloth(s, v + 0.05, t, k, seed) - here;
    normal = normalize(cross(along, up)); position = ${gpu ? 'vec4<f32>' : 'vec4'}(position.xyz + here, 1.0);
    ${out}vFlag = ${at}aColor;
  }`;
};
const rgb = (c: readonly number[]): string => `vec3(${c.map(num).join(', ')})`;
/** Тканина: шов посередині, підрублені краї, ледь помітне плетиво зблизька */
const pixel = `{
    f x = $vUV.x; f y = $vUV.y; f mid = y - $vFlag.y * 0.5; f soft = max(fwidth(y), 0.004); f plain = step(0.5, $vFlag.w); f k = $vFlag.x / ${num(F.size)};
    albedo = mix(mix(${rgb(F.yellow)}, ${rgb(F.blue)}, smoothstep(-soft, soft, mid)), ${rgb(F.navy)}, plain);
    f rim = min(min(y, $vFlag.y - y), $vFlag.x - x) / k; f fine = clamp(1.3 - fwidth(x) * 40.0, 0.0, 1.0);
    f hem = 1.0 - smoothstep(0.05, 0.07, rim); f seam = (1.0 - smoothstep(0.012, 0.03, abs(mid) / k)) * (1.0 - plain);
    albedo *= (1.0 - 0.18 * max(hem, seam)) * (1.0 + 0.06 * fine * sin(x * 260.0) * sin(y * 260.0));
  }`;
/** Сонце з того боку просвічує крізь тканину. sunV і toSun дає probeBit, він має стояти раніше */
const after = `finalColor += albedo * vec3(1.0, 0.72, 0.5) * max(dot(-normal, material.toSun.xyz), 0.0) * sunV * ${num(F.through * 3)};`;
export const flagBit: ShaderBit = {
  name: 'sumyFlag', level: 'shape', attributes: { aColor: 'float32x4' }, interStage: { vFlag: 'vec4<f32>' }, bindings: { material: { flow: 'f32' } },
  gpu: { header: `fn flagCloth(s: f32, v: f32, t: f32, k: f32, seed: f32) -> vec3<f32> {${wgsl(clothBody(true))}}`, vertex: { beforeTransform: wgsl(vertex(true)) }, fragment: { material: wgsl(pixel), lobePostLighting: wgsl(after) } },
  gl: { header: `vec3 flagCloth(float s, float v, float t, float k, float seed) {${glsl(clothBody(false))}}`, vertex: { beforeTransform: glsl(vertex(false)) }, fragment: { material: glsl(pixel), lobePostLighting: glsl(after) } },
};

/** Прапори міста: матеріал спільний, на кожне полотнище один виклик малювання. Рух рахує відеокарта, процесор лише передає час */
export class Flags {
  private readonly material: Material3D;
  private readonly cloths: { mesh: Mesh3D; x: number; z: number; far: number }[];

  constructor(list: NonNullable<Level['flags']>, material: Material3D, parent: Container3D, reflectPass: string) {
    this.material = material; material.data.flow = 0;
    const [nx, ny] = F.grid;
    this.cloths = list.map(([x, y, z, w, h, kind], n) => {
      const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [], idx: number[] = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        pos.push(x, y, z); nrm.push(0, 0, 1); uvs.push((i / nx) * w, (j / ny) * h); col.push(w, h, n * 1.7, kind);
        if (i && j) { const k = j * (nx + 1) + i, d = k - nx - 1; idx.push(d - 1, d, k, d - 1, k, k - 1); }
      }
      const bounds3D = new Box(new Vector3(x - w, y - w, z - w), new Vector3(x + w, y + h + w * 0.2, z + w));
      const geometry = new Geometry3D({ positions: new Float32Array(pos), normals: new Float32Array(nrm), uvs: new Float32Array(uvs), colors: new Float32Array(col), indices: new Uint32Array(idx), quantizeNormals: false, bounds3D });
      const mesh = new Mesh3D({ geometry, material, castShadow: false, parent });
      mesh.enablePass(reflectPass);
      return { mesh, x, z, far: w * F.far };
    });
  }

  /** flow: секунди гри */
  update(flow: number, eye: Vec3): void {
    this.material.data.flow = flow;
    for (const c of this.cloths) c.mesh.visible = Math.hypot(eye.x - c.x, eye.z - c.z) < c.far;
  }
}
