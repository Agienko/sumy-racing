import { FlatMaterial, Geometry3D, Mesh3D } from '@pixi/3d';
import type { Container3D, ShaderBit } from '@pixi/3d';
import { TROLLEY as T } from '../../config/trolley.ts';
import type { WireData } from '../../traffic/Network.ts';
import { glsl, wgsl } from './water.ts';

/**
 * Дріт = стрічка, повернута до камери. Нормаль вершини = напрям дроту, UV.x = бік, UV.y = радіус у метрах.
 * Здалеку дріт тонший за піксель: малюємо його на піксель завширшки й відповідно прозорішим, тому він тане вдалині, а не мерехтить.
 */
const code = (gpu: boolean): string => `{
    v3 look = ${gpu ? 'camera.uCameraPosition' : 'uCameraPosition'}.xyz - position.xyz; f away = max(length(look), 0.01);
    v3 side = normalize(cross(normal, look / away) + vec3(0.00001, 0.0, 0.0)); f shown = max(uv.y, away * ${T.pixel.toFixed(6)});
    position = ${gpu ? 'vec4<f32>' : 'vec4'}(position.xyz + side * uv.x * shown, 1.0); ${gpu ? 'output.' : ''}vThin = min(1.0, uv.y / shown);
  }`;
const wireBit: ShaderBit = {
  name: 'sumyWire', interStage: { vThin: 'f32' },
  gpu: { vertex: { beforeTransform: wgsl(code(true)) }, fragment: { material: 'alpha = input.vThin;' } },
  gl: { vertex: { beforeTransform: glsl(code(false)) }, fragment: { material: 'alpha = vThin;' } },
};

/** Уся контактна мережа міста одним викликом малювання */
export function createWires(data: WireData, height: (x: number, z: number) => number, parent: Container3D): void {
  const pos: number[] = [], dir: number[] = [], uvs: number[] = [], idx: number[] = [];
  const ribbon = (pts: number[], r: number, shift = 0) => {
    const n = pts.length / 3, first = pos.length / 3, P: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, ex = pts[b] - pts[a], ez = pts[b + 1] - pts[a + 1], l = Math.hypot(ex, ez) || 1;
      P.push([pts[i * 3] - (ez / l) * shift, height(pts[i * 3], pts[i * 3 + 1]) + pts[i * 3 + 2], pts[i * 3 + 1] + (ex / l) * shift]);
    }
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
      for (const s of [-1, 1]) { pos.push(...p); dir.push(d[0] / l, d[1] / l, d[2] / l); uvs.push(s, r); }
      if (i) { const k = first + i * 2; idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
    });
  };
  for (const l of data.lines) for (const s of [-T.gap, T.gap]) ribbon(l, 0.011, s);
  for (const s of data.strokes) ribbon(s.slice(1), s[0]);
  const geometry = new Geometry3D({ positions: new Float32Array(pos), normals: new Float32Array(dir), uvs: new Float32Array(uvs), indices: new Uint32Array(idx), quantizeNormals: false });
  new Mesh3D({ geometry, material: new FlatMaterial({ baseColor: 0x14110f, extraBits: [wireBit], alphaMode: 'blend', doubleSided: true }), castShadow: false, parent });
}

/** Опора: сталева труба, що вужчає догори, з бетонним низом */
export function poleGeometry(): Geometry3D {
  const N = 8, pos: number[] = [], nrm: number[] = [], col: number[] = [], uvs: number[] = [], idx: number[] = [], H = T.pole.height, R = T.pole.radius;
  const rings: [number, number, number][] = [[R * 1.7, -0.3, 0.3], [R * 1.7, 0.35, 0.3], [R, 0.4, 0.16], [R * 0.95, 2.6, 0.16], [R * 0.7, H, 0.17], [0, H + 0.06, 0.17]];
  rings.forEach(([r, y, c], j) => { for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nrm.push(Math.cos(a), 0, Math.sin(a)); col.push(c, c * 1.02, c, 1); uvs.push(i / N, y); if (j && i) { const k = j * (N + 1) + i; idx.push(k - 1, k, k - N - 1, k - 1, k - N - 1, k - N - 2); } } });
  return new Geometry3D({ positions: new Float32Array(pos), normals: new Float32Array(nrm), colors: new Float32Array(col), uvs: new Float32Array(uvs), indices: new Uint32Array(idx) });
}
