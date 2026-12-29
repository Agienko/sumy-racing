import { CanvasSource, CubeTexture } from 'pixi.js';

/** Небо заходу сонця як кубічна текстура: і фон, і світло та відбиття для машини й людей */
export function createSky(toSun: readonly [number, number, number], size: number): CubeTexture {
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
  const face = (dir: (u: number, v: number) => [number, number, number]) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!, img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const d = dir(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1), l = Math.hypot(...d);
      const h = d[1] / l, s = Math.max(0, (d[0] * toSun[0] + d[1] * toSun[1] + d[2] * toSun[2]) / l);
      let col = h < 0 ? mix([196, 150, 120], [92, 80, 74], -h * 5) : mix(mix([232, 172, 128], [176, 148, 150], h * 4), [74, 96, 140], (h - 0.12) * 1.7);
      // тонкі смуги хмар і сяйво навколо сонця
      const cloud = h > 0.02 ? Math.max(0, Math.sin(h * 46 + Math.sin(Math.atan2(d[0], d[2]) * 3) * 1.6) * 0.5 + Math.sin(h * 19 + Math.atan2(d[0], d[2]) * 2) * 0.5) * Math.max(0, 1 - h * 1.9) : 0;
      col = mix(col, [250, 178, 132], cloud * 0.4 * (0.35 + s * 0.65));
      col = mix(col, [255, 206, 140], Math.pow(s, 10) * 0.75);
      col = mix(col, [255, 246, 220], Math.pow(s, 900));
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
