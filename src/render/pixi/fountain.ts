import { Box, FlatMaterial, Geometry3D, Mesh3D, Vector3 } from '@pixi/3d';
import type { Container3D, ShaderBit } from '@pixi/3d';
import { FOUNTAIN as F, SPLASH } from '../../config/fountain.ts';
import type { Level, Vec3 } from '../../core/types.ts';
import { drawFirst } from './farCity.ts';
import { glsl, wgsl } from './water.ts';

type Fountain = NonNullable<Level['fountain']>;
type Splash = NonNullable<Level['splash']>;

/** Випадкове число й плавний шум 0..1. Гратка ціла, тож шум не псується, коли час набіжить великий */
const noiseBody = `
  v2 i = floor(p); v2 q = p - i; v2 w = q * q * (3.0 - 2.0 * q);
  return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), w.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), w.x), w.y);`;
const hashBody = `
  mut v3 a = fract(vec3(p.x, p.y, p.x) * 0.1031); a += dot(a, vec3(a.y, a.z, a.x) + 33.33);
  return fract((a.x + a.y) * a.z);`;
const noiseBit: ShaderBit = {
  name: 'sumyWaterNoise', level: 'shape',
  gpu: { header: `fn waterHash(p: vec2<f32>) -> f32 {${wgsl(hashBody)}}\nfn waterNoise(p: vec2<f32>) -> f32 {${wgsl(noiseBody)}}` },
  gl: { header: `float waterHash(vec2 p) {${glsl(hashBody)}}\nfloat waterNoise(vec2 p) {${glsl(noiseBody)}}` },
};

/**
 * Завіса води. UV.x = метри вздовж краю, 1 - UV.y = секунди польоту від краю, колір: частка падіння, 1 = смуга піни внизу.
 * Візерунок читаємо за часом польоту, тому він розганяється й розтягується донизу так само, як справжня вода.
 */
const fallCode = `{   // clamp: на краю трикутника згладжування дає значення трохи менше за 0, а sqrt від нього = NaN, і bloom заливає екран чорним
    f fallen = clamp($vColor.r, 0.0, 1.0); f along = $vUV.x; f born = 1.0 - $vUV.y - material.flow;
    f far = fwidth(along); f fine = clamp(1.4 - far * 14.0, 0.0, 1.0); f broad = clamp(1.6 - far * 5.0, 0.0, 1.0);
    if ($vColor.g > 0.5) {
      f lace = waterNoise(vec2(along * 5.0, fallen * 4.0 - material.flow * 1.7)) * 0.6 + waterNoise(vec2(along * 13.0 + 7.0, fallen * 9.0 - material.flow * 2.6)) * 0.4;
      alpha = clamp(smoothstep(0.25 + 0.55 * fallen, 0.55 + 0.5 * fallen, mix(0.5, lace, broad)) * (1.0 - fallen) * 0.85, 0.0, 1.0);
      albedo = vec3(0.62, 0.70, 0.73); roughness = 0.9;
    } else {
      f lazy = waterNoise(vec2(along * 1.7, material.flow * 0.35));
      f bend = along + (waterNoise(vec2(along * 3.0, born * 2.0)) - 0.5) * 0.12;
      f ropes = mix(0.5, waterNoise(vec2(bend * 8.0, born * 4.5)), broad);
      f threads = mix(0.5, waterNoise(vec2(bend * 27.0, born * 9.0)), fine);
      f body = ropes * 0.6 + threads * 0.4 + (lazy - 0.5) * 0.35;
      f white = smoothstep(0.38, 0.72, body) * (0.12 + 0.88 * sqrt(fallen));
      alpha = clamp(mix(0.42, 0.30, fallen) + 0.75 * white + 0.25 * (body - 0.5), 0.05, 0.96) * mix(1.0, smoothstep(0.18, 0.42, body), fallen);
      albedo = mix(vec3(0.10, 0.13, 0.135), vec3(0.66, 0.74, 0.77), white);
      f steep = smoothstep(0.0, 0.25, fallen);   // на пласкому краю вода ще гладенька
      v3 side = normalize(vec3(normal.z, 0.0, -normal.x) + vec3(0.0001, 0.0, 0.0));
      normal = normalize(normal + side * ((threads - 0.5) * 0.9 + (ropes - 0.5) * 0.7) * steep);
      roughness = mix(mix(0.45, 0.25, steep), 0.6, white);
    }
  }`;
export const fallBit: ShaderBit = {
  name: 'sumyFall', requires: [noiseBit],
  bindings: { material: { flow: 'f32' } },
  gpu: { fragment: { material: wgsl(fallCode) } }, gl: { fragment: { material: glsl(fallCode) } },
};

const num = (x: number): string => x.toFixed(3);
/** Кола від крапель на воді: у кожній клітинці свій час удару. Чекає at (м), slope і rain (скільки падає крапель, 0..1) */
const dropRings = (gpu: boolean): string => `for (${gpu ? 'var j = 0' : 'int j = 0'}; j < 2; j++) {
      v2 cell = at * 2.6 + ${gpu ? 'f32' : 'float'}(j) * vec2(0.47, 0.31); v2 id = floor(cell) + ${gpu ? 'f32' : 'float'}(j) * 57.0; f beat = material.flow * 1.9 + waterHash(id) * 7.0;
      v2 hit = fract(cell) - 0.5 - 0.3 * (vec2(waterHash(id + floor(beat)), waterHash(id - floor(beat))) - 0.5);
      f t = fract(beat); f r = length(hit) + 0.001; f front = (r - t * 0.34) * 16.0;
      slope += hit / r * sin(front * 2.0) * exp(-front * front) * (1.0 - t) * 0.5 * rain;
    }`;
/** Вода в чашах: брижі, кола від струменів і від крапель, біла піна там, де струмінь падає. Стоїть після wetBit і передає йому нахил хвиль через rip */
export function poolBit({ jets }: Fountain): ShaderBit {
  const list = (gpu: boolean) => { const v = gpu ? 'vec4<f32>' : 'vec4', a = jets.map(([x, y, z, , wide]) => `${v}(${[x, y, z, wide].map(num).join(', ')})`).join(', '); return gpu ? `let jets = array<vec4<f32>, ${jets.length}>(${a});` : `vec4 jets[${jets.length}] = vec4[${jets.length}](${a});`; };
  // хвилі різної довжини біжать кожна зі своєю швидкістю: w = sqrt(g * k)
  const waves = [[0.3, 7.3], [1.5, 11.9], [2.6, 17.3], [4.1, 25.1], [5.4, 36.7]].map(([a, k], i) => `slope += vec2(${num(Math.cos(a))}, ${num(Math.sin(a))}) * cos(dot(at, vec2(${num(Math.cos(a) * k)}, ${num(Math.sin(a) * k)})) - material.flow * ${num(Math.sqrt(9.8 * k))} + chop * ${num(4 + i)}) * ${num(0.028 - i * 0.003)};`).join('\n    ');
  const code = (gpu: boolean) => `{
    v2 at = $vPosition.xz; f calm = 1.0 / (1.0 + length(fwidth(at)) * 9.0); f chop = waterNoise(at * 0.9 + vec2(material.flow * 0.25, 0.0));
    mut v2 slope = vec2(0.0, 0.0); mut f rain = 0.0; mut f froth = 0.0;
    ${waves}
    ${list(gpu)}
    for (${gpu ? 'var i = 0' : 'int i = 0'}; i < ${jets.length}; i++) {
      v2 away = at - jets[i].xz; f r = length(away) + 0.001; f wide = jets[i].w;
      f level = 1.0 - step(0.3, abs($vPosition.y - jets[i].y));
      slope += away / r * cos(r * 9.0 - material.flow * 9.4 + chop * 3.0) * 0.11 * exp(-max(r - wide, 0.0) * 0.45) * level;
      rain = max(rain, exp(-r * r / (wide * wide * 5.0)) * level); froth = max(froth, exp(-r * r / (wide * wide * 1.1)) * level);
    }
    ${dropRings(gpu)}
    slope *= calm;
    f lace = waterNoise(at * 7.0 + vec2(material.flow * 0.9, -material.flow * 0.7)) * 0.6 + waterNoise(at * 17.0 - vec2(material.flow * 1.6, 0.0)) * 0.4;
    f foam = smoothstep(0.75 - 0.55 * froth, 1.05 - 0.5 * froth, mix(0.5, lace, calm)) * smoothstep(0.02, 0.3, froth) * 0.75;
    rip = vec3(-slope.x, 0.0, -slope.y); normal = normalize(slopeN + rip);
    albedo = mix(albedo, vec3(0.55, 0.62, 0.65), foam); roughness = mix(roughness, 0.8, foam);
  }`;
  return {
    name: 'sumyPool', requires: [noiseBit], bindings: { material: { flow: 'f32' } },
    gpu: { fragment: { material: wgsl(code(true)) } }, gl: { fragment: { material: glsl(code(false)) } },
  };
}

/** Плита «Рідкого цукру»: граніт зі швами, решітка посередині, тонка вода розбігається від струменів. Стоїть після wetBit */
export function filmBit({ x, z, turn, half, grate }: Splash): ShaderBit {
  const c = num(Math.cos(turn)), s = num(Math.sin(turn));   // поворот на карті: z гри дивиться на південь
  const code = (gpu: boolean) => `{
    v2 at = $vPosition.xz; v2 d = at - vec2(${num(x)}, ${num(z)}); v2 q = vec2(d.x * ${c} - d.y * ${s}, d.x * ${s} + d.y * ${c});
    f edge = max(abs(q.x), abs(q.y)); f away = length(d) + 0.001; f calm = 1.0 / (1.0 + length(fwidth(at)) * 14.0); f past = max(edge - ${num(grate)}, 0.0);
    f grain = mix(0.5, waterNoise(q * 70.0), calm); v2 joint = abs(fract(q / ${num(half / 3)}) - 0.5) * ${num(half / 3)};
    f seam = (1.0 - smoothstep(0.004, 0.012, ${num(half / 6)} - max(joint.x, joint.y))) * calm;
    f slots = mix(0.5, smoothstep(0.35, 0.5, abs(fract(q.x * 24.0) - 0.5) * 1.4), calm); f inside = 1.0 - smoothstep(0.0, 0.02, past);
    mut v2 slope = vec2(0.0, 0.0); f rain = exp(-past * 1.3); f chop = waterNoise(at * 2.3 + vec2(material.flow * 0.4, 0.0));
    slope += d / away * (cos(away * 17.0 - material.flow * 8.0 + chop * 5.0) * 0.09 + cos(away * 31.0 - material.flow * 11.0 - chop * 7.0) * 0.05) * exp(-past * 1.1);
    ${dropRings(gpu)}
    slope *= calm;
    f lace = waterNoise(at * 9.0 - d / away * material.flow * 1.6) * 0.6 + waterNoise(at * 21.0 - d / away * material.flow * 2.4) * 0.4;
    f froth = exp(-past * 4.5); f foam = smoothstep(0.85 - 0.6 * froth, 1.1 - 0.5 * froth, mix(0.5, lace, calm)) * smoothstep(0.03, 0.3, froth) * 0.8;
    albedo = mix(vec3(0.21, 0.21, 0.215) * (0.75 + 0.5 * grain) * (1.0 - 0.55 * seam), vec3(0.05, 0.052, 0.055) * (0.3 + slots), inside);
    albedo = mix(albedo, vec3(0.55, 0.62, 0.65), foam);
    rip = vec3(-slope.x, 0.0, -slope.y); normal = normalize(slopeN + rip); roughness = mix(0.14, 0.8, foam);
  }`;
  return {
    name: 'sumyFilm', requires: [noiseBit], bindings: { material: { flow: 'f32' } },
    gpu: { fragment: { material: wgsl(code(true)) } }, gl: { fragment: { material: glsl(code(false)) } },
  };
}

/**
 * Краплі струменів, бризки й водяний пил. Кожна крапля = чотирикутник, що весь політ рахує у вершинному шейдері: процесор нічого не робить.
 * Положення = звідки вилітає, aColor = швидкість і зсув у часі, aColor1 = тривалість, розмір, вид (0 струмінь, 1 пил, 2 бризка), яскравість.
 */
const dropCode = (gpu: boolean): string => {
  const at = gpu ? 'input.' : '', eye = gpu ? 'camera.uCameraPosition' : 'uCameraPosition', out = gpu ? 'output.' : '';
  return `{
    f kind = ${at}aColor1.z; f life = ${at}aColor1.x; f beat = material.flow / life + ${at}aColor.w;
    f cycle = floor(beat); f part = fract(beat); f age = part * life; f born = material.flow - age;
    f h1 = waterHash(vec2(${at}aColor.w * 913.0, cycle)); f h2 = waterHash(vec2(cycle, ${at}aColor.w * 517.0));
    // насос пульсує: сильніший поштовх біжить угору разом із водою
    f push = 1.0 + (0.035 * sin(born * 2.3 + position.x) + 0.02 * sin(born * 5.9 + position.z)) * (1.0 - step(1.5, kind));
    f swirl = h1 * 6.2832 * step(1.5, kind);   // бризка щоразу летить в інший бік
    v3 v0 = vec3(${at}aColor.x * cos(swirl) - ${at}aColor.z * sin(swirl), ${at}aColor.y * push * (0.95 + 0.05 * h2), ${at}aColor.x * sin(swirl) + ${at}aColor.z * cos(swirl));
    f slow = exp(-0.45 * age); f gust = 0.6 + 0.4 * sin(born * 0.7) * sin(born * 0.31 + 1.0);
    v3 breeze = vec3(${num(F.wind[0])}, 0.0, ${num(F.wind[1])}) * gust;
    v3 p = position.xyz + vec3(v0.x, 0.0, v0.z) * (1.0 - slow) / 0.45 + breeze * age * age * (1.0 + step(0.5, kind) * (1.0 - step(1.5, kind))) + vec3(0.0, v0.y * age - 4.9 * age * age, 0.0);
    v3 v = vec3(v0.x, 0.0, v0.z) * slow + breeze * 2.0 * age + vec3(0.0, v0.y - 9.8 * age, 0.0);
    v3 look = ${eye}.xyz - p; f away = length(look);
    f mist = step(0.5, kind) * (1.0 - step(1.5, kind));
    f size = ${at}aColor1.y * mix(0.7 + 0.6 * h2, 0.5 + 1.6 * part, mist); f shown = max(size, away * ${num(F.pixel)});   // тонше за піксель не малюємо: ширша, зате прозоріша
    v3 run = mix(v, vec3(0.0, 1.0, 0.0), mist); v3 dir = run / max(length(run), 0.001); v3 side = normalize(cross(dir, look / away) + vec3(0.00001, 0.0, 0.0));
    v3 up = mix(dir, normalize(cross(look / away, side)), mist); f half_ = mix(shown + length(v) * ${num(F.shutter / 2)}, shown, mist);
    f wet = step(position.y - 0.08, p.y) * step(0.9, away);   // нижче за воду краплі вже немає; впритул до камери не малюємо: крізь «Рідкий цукор» можна проїхати
    f show = wet * mix(min(1.0, size / shown), sin(part * 3.1416), mist);
    position = ${gpu ? 'vec4<f32>' : 'vec4'}(p + (side * uv.x * shown + up * uv.y * half_) * wet, 1.0);
    ${out}vDrop = vec4(uv.x, uv.y, show, mist); ${out}vShine = ${at}aColor1.w * (0.75 + 0.5 * h1);
  }`;
};
const dropPixel = `{
    f r = $vDrop.x * $vDrop.x; f e = $vDrop.y * $vDrop.y;
    f drop = (1.0 - r) * (1.0 - e * e); f puff = max(0.0, 1.0 - r - e);
    alpha = $vDrop.z * mix(drop * ${num(F.dropAlpha)}, puff * puff * ${num(F.mistAlpha)}, $vDrop.w);
    albedo = material.water.rgb * $vShine;
  }`;
const dropBit: ShaderBit = {
  name: 'sumyDrop', requires: [noiseBit],
  attributes: { aColor: 'float32x4', aColor1: 'float32x4' }, interStage: { vDrop: 'vec4<f32>', vShine: 'f32' },
  bindings: { material: { flow: 'f32', water: 'vec4<f32>' } },
  gpu: { vertex: { beforeTransform: wgsl(dropCode(true)) }, fragment: { material: wgsl(dropPixel) } },
  gl: { vertex: { beforeTransform: glsl(dropCode(false)) }, fragment: { material: glsl(dropPixel) } },
};

/** Скільки крапель на метр і як далеко їх видно */
type Rate = { drops: number; mist: number; splash: number; far: number };
export const thick: Rate = SPLASH;
/** Усі краплі фонтана одним викликом малювання */
export class Spray {
  private readonly material = new FlatMaterial({ extraBits: [dropBit], alphaMode: 'blend', doubleSided: true });
  private readonly mesh: Mesh3D; private readonly geometry: Geometry3D;
  private readonly count: number; private readonly rate: Rate; private shown = 1;
  private readonly x: number; private readonly z: number;

  constructor({ jets, falls }: Fountain, parent: Container3D, reflectPass: string, rate: Rate = F) {
    this.rate = rate;
    const drops: number[][] = [], rnd = (a: number, b: number) => a + Math.random() * (b - a), G = 9.8;
    const add = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, kind: number, shine: number) => drops.push([x, y, z, vx, vy, vz, Math.random(), life, size, kind, shine]);
    for (const [x, y, z, h, wide] of jets) {
      const top = Math.sqrt(2 * G * h), air = (2 * top) / G;
      for (let i = 0; i < h * rate.drops; i++) {
        // повільніші краплі розлітаються ширше, тож угорі струмінь розкривається китицею
        const out = Math.random() ** 0.7, a = rnd(0, 6.283), vy = top * Math.sqrt(1 - 0.38 * out * Math.random()), v = ((wide * out) / air) * 1.35;
        add(x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03, Math.cos(a) * v, vy, Math.sin(a) * v, ((2 * vy) / G) * 1.07, rnd(0.004, 0.0095), 0, rnd(0.7, 1.15));
      }
      for (let i = 0; i < h * rate.mist; i++) { const a = rnd(0, 6.283), v = rnd(0, wide * 0.35), t = rnd(0.5, 0.95); add(x, y, z, Math.cos(a) * v, top * t, Math.sin(a) * v, ((2 * top * t) / G), rnd(0.16, 0.34), 1, 1); }
      for (let i = 0; i < wide * rate.splash; i++) { const a = rnd(0, 6.283), r = wide * Math.sqrt(Math.random()) * 1.1, vy = rnd(0.8, 2.1), v = rnd(0.1, 0.7); add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, v, vy, 0, ((2 * vy) / G) * 1.1, rnd(0.004, 0.009), 2, 0.9); }
    }
    for (const [x0, z0, x1, z1, y] of falls) {
      const l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l;   // нормаль від стінки назовні
      for (let i = 0; i < l * F.fallSplash; i++) { const t = Math.random(), o = rnd(0.2, 0.4), vy = rnd(0.5, 1.6), v = rnd(0.1, 0.6); add(x0 + (x1 - x0) * t + nx * o, y, z0 + (z1 - z0) * t + nz * o, v, vy, 0, ((2 * vy) / G) * 1.1, rnd(0.004, 0.009), 2, 0.85); }
    }
    for (let i = drops.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [drops[i], drops[j]] = [drops[j], drops[i]]; }   // перемішані: на нижчій якості малюємо лише початок списку
    const n = (this.count = drops.length), positions = new Float32Array(n * 12), uvs = new Float32Array(n * 8), colors = new Float32Array(n * 16), colors1 = new Float32Array(n * 16), indices = new Uint32Array(n * 6);
    const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    drops.forEach((d, i) => {
      corner.forEach((c, k) => { const v = i * 4 + k; positions.set(d.slice(0, 3), v * 3); uvs.set(c, v * 2); colors.set(d.slice(3, 7), v * 4); colors1.set(d.slice(7, 11), v * 4); });
      indices.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    });
    const xs = jets.map((j) => j[0]), ys = jets.map((j) => j[1]), zs = jets.map((j) => j[2]);
    const box = new Box(new Vector3(Math.min(...xs) - 30, Math.min(...ys) - 3, Math.min(...zs) - 30), new Vector3(Math.max(...xs) + 30, Math.max(...ys) + 9, Math.max(...zs) + 40));
    this.x = (box.min.x + box.max.x) / 2; this.z = (box.min.z + box.max.z) / 2;
    this.geometry = new Geometry3D({ positions, uvs, colors, colors1, indices, dynamic: true, bounds3D: box });
    this.material.data.water = [...F.color, 1];
    this.mesh = new Mesh3D({ geometry: this.geometry, material: this.material, castShadow: false, parent });
    this.mesh.enablePass(reflectPass);
  }

  /** flow: секунди гри; share: яку частку крапель малювати */
  update(flow: number, eye: Vec3, share: number): void {
    this.mesh.visible = Math.hypot(eye.x - this.x, eye.z - this.z) < this.rate.far;
    if (this.mesh.visible) this.material.data.flow = flow;
    const part = Math.min(1, share);
    if (part !== this.shown) { this.shown = part; drawFirst(this.geometry, Math.floor(this.count * part) * 6); }
  }
}
