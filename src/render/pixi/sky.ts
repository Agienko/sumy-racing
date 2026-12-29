import { CanvasSource, CubeTexture } from 'pixi.js';

/** Безшовний шум на сфері: сума хвиль у трьох вимірах дешевша за справжній шум, а для хмар її досить */
function fbm(x: number, y: number, z: number): number {
  let s = 0, a = 0.5;
  for (let i = 0; i < 5; i++) {
    s += a * Math.sin(x + 1.7 * Math.sin(z * 1.3 + i)) * Math.sin(y * 1.2 + 1.3 * Math.sin(x * 1.1 + i * 2)) * Math.sin(z + 1.5 * Math.sin(y * 1.4 - i));
    x = x * 2.03 + 3.1; y = y * 2.01 - 1.7; z = z * 1.98 + 5.3; a *= 0.55;
  }
  return s;
}

/** Небо заходу сонця після дощу як кубічна текстура: і фон, і світло та відбиття для машини */
export function createSky(toSun: readonly [number, number, number], size: number): CubeTexture {
  const mix = (a: number[], b: number[], t: number) => { const k = Math.min(1, Math.max(0, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sunFlat = Math.hypot(toSun[0], toSun[2]);
  const face = (dir: (u: number, v: number) => [number, number, number]) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!, img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = dir(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1), l = Math.hypot(...d);
      const dx = d[0] / l, h = d[1] / l, dz = d[2] / l, s = Math.max(0, dx * toSun[0] + h * toSun[1] + dz * toSun[2]);
      const side = 0.5 + (0.5 * (dx * toSun[0] + dz * toSun[2])) / (sunFlat * Math.max(0.05, Math.hypot(dx, dz)));   // 1 біля сонця, 0 навпроти
      let col: number[];
      if (h < 0) col = mix(mix([176, 134, 122], [222, 158, 116], side), [84, 72, 68], -h * 4);
      else {
        const low = mix([190, 142, 142], [242, 168, 108], side * side), mid = mix([134, 130, 164], [206, 158, 142], side * side);
        col = mix(mix(low, mid, h * 4.2), [62, 88, 142], (h - 0.16) * 1.75);
        // шари хмар, розтягнуті вздовж обрію; низ підсвічений сонцем
        const k = 1 / (h + 0.16), n = fbm(dx * k * 1.5, h * 9, dz * k * 1.5), cloud = step(0.03, 0.26, n + 0.05) * step(0.015, 0.12, h) * (1 - step(0.55, 0.95, h));
        const under = mix([146, 118, 136], [255, 170, 104], Math.min(1, side * side * 1.1 * (1 - h)));
        col = mix(col, mix(under, [214, 176, 172], step(0.14, 0.42, n) * 0.6), cloud * 0.78);
      }
      col = mix(col, [255, 196, 122], Math.pow(s, 9) * 0.55);
      col = mix(col, [255, 226, 168], Math.pow(s, 90) * 0.75);
      col = mix(col, [255, 252, 238], step(0.99955, 0.9998, s));
      const o = (y * size + x) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return new CanvasSource({ resource: c });
  };
  return CubeTexture.from({
    faces: {
      right: face((u, v) => [1, -v, -u]), left: face((u, v) => [-1, -v, u]), top: face((u, v) => [u, 1, v]),
      bottom: face((u, v) => [u, -1, -v]), front: face((u, v) => [u, -v, 1]), back: face((u, v) => [-u, -v, -1]),
    },
    label: 'sunset',
  });
}
