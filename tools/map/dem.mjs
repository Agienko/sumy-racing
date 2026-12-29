/** Читає модель висот Copernicus GLO-30 (GeoTIFF, Float32, плитки Deflate) без сторонніх бібліотек */
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export function openDem(file) {
  const b = readFileSync(file);
  if (b.toString('latin1', 0, 2) !== 'II' || b.readUInt16LE(2) !== 42) throw new Error('Очікували TIFF little-endian');
  const tags = {}, at = b.readUInt32LE(4), size = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };
  for (let i = 0, n = b.readUInt16LE(at); i < n; i++) {
    const p = at + 2 + i * 12, id = b.readUInt16LE(p), type = b.readUInt16LE(p + 2), count = b.readUInt32LE(p + 4);
    if (!size[type]) continue;
    const o = size[type] * count > 4 ? b.readUInt32LE(p + 8) : p + 8;
    tags[id] = Array.from({ length: count }, (_, k) => (type === 3 ? b.readUInt16LE(o + k * 2) : type === 4 ? b.readUInt32LE(o + k * 4) : type === 12 ? b.readDoubleLE(o + k * 8) : b[o + k]));
  }
  const W = tags[256][0], H = tags[257][0], tw = tags[322][0], th = tags[323][0], pred = tags[317]?.[0] ?? 1, [sx, sy] = tags[33550], [, , , lon0, lat0] = tags[33922], cols = Math.ceil(W / tw), cache = new Map();
  if (tags[258][0] !== 32 || ![8, 32946].includes(tags[259][0]) || ![1, 3].includes(pred)) throw new Error('Неочікуваний формат плиток');
  const pixelIsPoint = tags[34735]?.some((v, i, a) => i % 4 === 0 && v === 1025 && a[i + 3] === 2);
  const tile = (k) => {
    if (!cache.has(k)) {
      const raw = inflateSync(b.subarray(tags[324][k], tags[324][k] + tags[325][k])), out = new Float32Array(tw * th);
      const row = tw * 4, tmp = Buffer.alloc(row);
      for (let y = 0; y < th; y++) {
        const r = raw.subarray(y * row, (y + 1) * row);
        if (pred === 3) { for (let i = 1; i < row; i++) r[i] = (r[i] + r[i - 1]) & 255; for (let x = 0; x < tw; x++) for (let c = 0; c < 4; c++) tmp[x * 4 + 3 - c] = r[c * tw + x]; } else r.copy(tmp);
        for (let x = 0; x < tw; x++) out[y * tw + x] = tmp.readFloatLE(x * 4);
      }
      cache.set(k, out);
    }
    return cache.get(k);
  };
  const px = (x, y) => tile(Math.floor(y / th) * cols + Math.floor(x / tw))[(y % th) * tw + (x % tw)];
  const c = pixelIsPoint ? 0 : 0.5;
  return { W, H, sx, sy, lon0, lat0, pixelIsPoint, px, lon: (x) => lon0 + (x + c) * sx, lat: (y) => lat0 - (y + c) * sy, col: (lon) => (lon - lon0) / sx - c, row: (lat) => (lat0 - lat) / sy - c };
}
