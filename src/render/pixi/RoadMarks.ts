import { Box, FlatMaterial, Geometry3D, Mesh3D, Vector3 } from '@pixi/3d';
import type { Container3D } from '@pixi/3d';
import { CanvasSource, Texture } from 'pixi.js';
import { SURFACE } from '../../config/surface.ts';
import type { Terrain } from '../../core/terrain.ts';
import type { Vec3 } from '../../core/types.ts';
import { drawFirst } from './farCity.ts';

const R = SURFACE.road, CHUNK = 160, LIFT = 0.014, SIZE = 512;
/** Смуга руху: tools/map/traffic.mjs */
export interface Lane { pts: [number, number][]; junction: boolean; next: number[]; right: number }
interface Chunk { x: number; z: number; idx: number[] }

/**
 * Сліди коліс, гальмівні смуги перед перехрестями, люки й решітки. Лише затемнюють дорогу, тож освітлювати їх не треба:
 * світло, калюжі та тіні видно крізь них. Усі на одній картинці: ліва половина = слід (вниз темніше), справа люк і решітка.
 */
export class RoadMarks {
  private readonly chunks: Chunk[] = [];
  private readonly geometry: Geometry3D; private seen = '';

  constructor(lanes: readonly Lane[], land: Terrain, parent: Container3D) {
    const byKey = new Map<string, Chunk>(), pos: number[] = [], uv: number[] = [], material = new FlatMaterial({ baseColorTexture: atlas(), alphaMode: 'blend' });
    const at = (x: number, z: number): Chunk => {
      const i = Math.floor(x / CHUNK), j = Math.floor(z / CHUNK), key = `${i}_${j}`; let c = byKey.get(key);
      if (!c) { c = { x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK, idx: [] }; byKey.set(key, c); this.chunks.push(c); }
      return c;
    };
    const point = (x: number, z: number, u: number, v: number): number => { pos.push(x, land.street(x, z) + LIFT, z); uv.push(u, v); return pos.length / 3 - 1; };
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const lane of lanes) {
      const line = resample(lane.pts, 2), total = (line.length - 1) * 2, stops = !lane.junction && lane.next.length > 0, tone = 0.75 + rnd() * 0.5;
      for (const side of [-R.gauge, R.gauge]) for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], c = at((a.x + b.x) / 2, (a.z + b.z) / 2), row: number[] = [];
        for (const [p, s] of [[a, i * 2], [b, i * 2 + 2]] as const) {
          const near = stops ? Math.max(0, 1 - (total - s) / R.stopFor) : 0, wave = 0.8 + 0.25 * Math.sin(p.x * 0.19 + p.z * 0.13 + side), dark = Math.min(1, (R.track * tone * wave * (lane.junction ? 0.6 : 1) + near * R.stop) / 0.5);
          for (const e of [-0.5, 0.5]) { const o = side + e * R.width; row.push(point(p.x - p.uz * o, p.z + p.ux * o, 0.25 + e * 0.48, 0.004 + dark * 0.99)); }
        }
        c.idx.push(row[0], row[1], row[2], row[1], row[3], row[2]);
      }
      if (lane.junction) continue;
      const put = (s: number, off: number, hx: number, hz: number, box: [number, number, number, number]) => {
        const p = line[Math.min(line.length - 1, Math.floor(s / 2))], cx = p.x - p.uz * off, cz = p.z + p.ux * off, c = at(cx, cz), q: number[] = [];
        for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.push(point(cx - p.uz * e * hx + p.ux * f * hz, cz + p.ux * e * hx + p.uz * f * hz, e < 0 ? box[0] : box[2], f < 0 ? box[1] : box[3]));
        c.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      };
      for (let s = rnd() * R.manholes * 2; s < total - 6; s += R.manholes * (0.6 + rnd())) put(s, (rnd() - 0.5) * 0.7, 0.36, 0.36, [0.51, 0.01, 0.99, 0.49]);
      if (lane.right < 0) for (let s = rnd() * R.grates * 2; s < total - 6; s += R.grates * (0.7 + rnd() * 0.6)) put(s, 1.35, 0.2, 0.36, [0.51, 0.51, 0.99, 0.99]);
    }
    // одна сітка на все місто: зі списку трикутників беремо лише ті, що поруч
    const normals = new Float32Array(pos.length); for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    this.geometry = new Geometry3D({ positions: new Float32Array(pos), normals, uvs: new Float32Array(uv), indices: new Uint32Array(this.chunks.reduce((n, c) => n + c.idx.length, 0) || 3), dynamic: true, bounds3D: new Box(new Vector3(-3000, -200, -3000), new Vector3(3000, 200, 3000)) });
    new Mesh3D({ geometry: this.geometry, material, castShadow: false, renderOrder: -1, parent });   // найпершими: інакше вони розривали б пакет тіней під машинами
  }

  update(eye: Vec3, detail: number): void {
    const far = R.reach * detail, h = CHUNK / 2, near = this.chunks.filter((c) => Math.hypot(Math.max(0, Math.abs(eye.x - c.x) - h), Math.max(0, Math.abs(eye.z - c.z) - h)) < far), key = near.map((c) => `${c.x},${c.z}`).join(';');
    if (key === this.seen) return;
    this.seen = key;
    const data = this.geometry.indexBuffer.data as Uint32Array; let n = 0;
    for (const c of near) { data.set(c.idx, n); n += c.idx.length; }
    if (!n) { data.fill(0, 0, 3); n = 3; }   // 0 означало б «увесь буфер»
    drawFirst(this.geometry, n);
  }
}

interface Step { x: number; z: number; ux: number; uz: number }
/** Точки через кожні step м із напрямом руху */
function resample(pts: readonly [number, number][], step: number): Step[] {
  const out: Step[] = []; let left = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-6) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l; let s = left;
    for (; s <= l; s += step) out.push({ x: ax + ux * s, z: az + uz * s, ux, uz });
    left = s - l;
  }
  // напрям у вершині = середній: стрічка не рветься на зламах
  return out.map((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z); return l > 1e-6 ? { x: p.x, z: p.z, ux: x / l, uz: z / l } : p; });
}

function atlas(): Texture {
  const canvas = document.createElement('canvas'), H = SIZE / 2; canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d')!, px = c.createImageData(H, SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < H; i++) { const u = Math.abs((i + 0.5) / H * 2 - 1), k = Math.max(0, 1 - u / 0.96), s = k * k * (3 - 2 * k); px.data[(j * H + i) * 4 + 3] = Math.round(255 * 0.5 * (j / SIZE) * s); }
  c.putImageData(px, 0, 0);
  // люк: обідок, хрест-навхрест насічка, дві вушка
  const x = H + H / 2, y = H / 2, r = H * 0.44;
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = 'rgba(0,0,0,0.42)'; c.fill(); c.clip();
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 7; for (let i = -H; i < H; i += 22) for (const d of [1, -1]) { c.beginPath(); c.moveTo(x + i - H * d, y - H); c.lineTo(x + i + H * d, y + H); c.stroke(); }
  c.restore(); c.strokeStyle = 'rgba(0,0,0,0.75)'; c.lineWidth = 9; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(x, y, r * 0.84, 0, 7); c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.85)'; for (const d of [-1, 1]) c.fillRect(x + d * r * 0.62 - 9, y - 4, 18, 8);
  // решітка зливу
  const o = H * 0.06, w = H - 2 * o; c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(H + o, H + o, w, w); c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 7; c.strokeRect(H + o, H + o, w, w);
  c.fillStyle = 'rgba(0,0,0,0.9)'; for (let i = 0; i < 7; i++) c.fillRect(H + o + w * 0.1, H + o + w * (0.08 + i * 0.125), w * 0.8, w * 0.065);
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, maxAnisotropy: 8 }) });
}
