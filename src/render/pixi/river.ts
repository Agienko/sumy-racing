import { BufferImageSource, Texture } from 'pixi.js';
import type { ShaderBit } from '@pixi/3d';
import { RIVER as R } from '../../config/river.ts';
import { glsl, wgsl } from './water.ts';

const num = (x: number): string => x.toFixed(4);
/**
 * Річка тече за картою течії (tools/map/flow.mjs). Візерунок брижів і плям зсуваємо вздовж течії; щоб його не розтягло там, де швидкість різна,
 * кожні cycle секунд починаємо заново, а два зсунуті на пів циклу шари плавно змінюють один одного.
 */
const code = `{
    v2 at = $vPosition.xz; v3 map = sampleFlowMap((at - material.flowBox.xy) * material.flowBox.z).rgb;
    v2 run = (map.xy - vec2(0.50196, 0.50196)) * ${num(2 * R.top)}; f speed = clamp(length(run) * 2.0, 0.0, 1.0); f bank = map.z * 16.0;
    f beat = material.flow / ${num(R.cycle)}; f t1 = fract(beat); f t2 = fract(beat + 0.5);
    f w1 = 1.0 - abs(2.0 * t1 - 1.0); f w2 = 1.0 - w1; f even = 1.0 / sqrt(w1 * w1 + w2 * w2);
    v2 p1 = at - run * (t1 - 0.5) * ${num(R.cycle)} + floor(beat) * vec2(3.7, 5.3); v2 p2 = at - run * (t2 - 0.5) * ${num(R.cycle)} + floor(beat + 0.5) * vec2(3.7, 5.3) + vec2(11.0, 17.0);
    v2 middle = vec2(0.5, 0.5); v3 a1 = sampleRipples(p1 / 9.0).rgb; v3 a2 = sampleRipples(p2 / 9.0).rgb;
    v2 big = (a1.xy - middle) * w1 + (a2.xy - middle) * w2;
    v2 small = (sampleRipples(p1.yx / 2.9).rg - middle) * w1 + (sampleRipples(p2.yx / 2.9).rg - middle) * w2;
    v2 wind = sampleRipples(at / 5.3 + vec2(material.flow * 0.045, material.flow * 0.03)).rg - middle;
    f slick = 0.5 + ((sampleRipples(p1 / 31.0).b - 0.5) * w1 + (sampleRipples(p2 / 31.0).b - 0.5) * w2) * even;   // гладенькі й рябі плями пливуть за водою
    v2 slope = ((big + small.yx * 0.8) * even * (0.25 + 0.75 * speed) * mix(0.35, 1.3, smoothstep(0.3, 0.7, slick)) + wind * 0.35) * ${num(R.waves)};
    f fleck = 0.5 + ((a1.z - 0.5) * w1 + (a2.z - 0.5) * w2) * even;
    f foam = smoothstep(0.62, 0.95, fleck) * smoothstep(0.55, 0.85, slick) * speed * ${num(R.foam)} + smoothstep(0.55, 0.8, fleck) * (1.0 - smoothstep(0.0, 1.6, bank)) * step(0.01, map.z) * speed * ${num(R.bankFoam)};
    rip = vec3(-slope.x, 0.0, -slope.y); normal = normalize(slopeN + rip);
    albedo = mix(albedo, vec3(0.5, 0.52, 0.48), foam); roughness = mix(roughness, 0.8, foam);
  }`;
export const riverBit: ShaderBit = {
  name: 'sumyRiver', textures: ['flowMap', 'ripples'], bindings: { material: { flow: 'f32', flowBox: 'vec4<f32>' } },
  gpu: { fragment: { material: wgsl(code) } }, gl: { fragment: { material: glsl(code) } },
};

/** Безшовна плитка: r, g = нахил хвиль, b = плями. Сума хвиль, що вкладаються в плитку ціле число разів; мипи прибирають мерехтіння вдалині */
export function ripples(): Texture {
  const N = 256, px = new Uint8Array(N * N * 4), sx = new Float32Array(N * N), sy = new Float32Array(N * N), spot = new Float32Array(N * N); let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wave = (from: number, to: number, put: (i: number, angle: number, kx: number, ky: number, k: number) => void) => {
    const a = random() * 6.2832, r = from + (to - from) * random(), kx = Math.round(Math.cos(a) * r), ky = Math.round(Math.sin(a) * r), k = Math.hypot(kx, ky), shift = random() * 6.2832;
    if (k) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(y * N + x, ((kx * x + ky * y) / N) * 6.2832 + shift, kx, ky, k);
  };
  for (let n = 0; n < 26; n++) wave(3, 16, (i, q, kx, ky, k) => { const c = Math.cos(q) / Math.sqrt(k); sx[i] += (kx / k) * c; sy[i] += (ky / k) * c; });
  for (let n = 0; n < 16; n++) wave(2, 9, (i, q, _x, _y, k) => { spot[i] += Math.cos(q) / Math.sqrt(k); });
  const byte = (a: Float32Array, o: number) => { const s = Math.sqrt(a.reduce((m, v) => m + v * v, 0) / a.length); a.forEach((v, i) => { px[i * 4 + o] = Math.max(0, Math.min(255, 127.5 + (v / s) * 42)); }); };
  byte(sx, 0); byte(sy, 1); byte(spot, 2); for (let i = 3; i < px.length; i += 4) px[i] = 255;
  return new Texture({ source: new BufferImageSource({ resource: px, width: N, height: N, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', addressMode: 'repeat', autoGenerateMipmaps: true, maxAnisotropy: 4 }) });
}

export const flowMap = (bytes: ArrayBuffer): Texture => { const N = Math.sqrt(bytes.byteLength / 4); return new Texture({ source: new BufferImageSource({ resource: new Uint8Array(bytes), width: N, height: N, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) }); };
