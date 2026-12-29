import { BatchedMesh3D, FlatMaterial, Geometry3D, getAttributeData, Matrix4, Mesh3D, Model3D, Quaternion, RenderPassBit } from '@pixi/3d';
import type { BaseMaterial3D, Container3D, Material3D, Scene3DSource } from '@pixi/3d';
import { BufferImageSource, Texture } from 'pixi.js';
import { MODELS } from '../../config/traffic.ts';
import type { Dent } from '../../core/damage.ts';
import { axisAngle, mul, rotate } from '../../core/types.ts';
import type { FrameState } from '../api.ts';
import { crumple } from './crumple.ts';

/** Місць у пакеті: машини, їхні колеса, тіні під ними */
const CARS = 34, WHEELS = CARS, SHADES = CARS * 5, FLIP = axisAngle(0, 1, 0, Math.PI);
export const linear = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

interface Soft { geometry: Geometry3D; pos: Float32Array; nrm: Float32Array; rest: Float32Array }
interface Slot { id: number; model: number; soft: Soft | null }

/** Увесь потік = один вузол: по одному виклику на модель кузова, один на всі колеса й один на тіні */
export class TrafficView {
  private readonly batch: BatchedMesh3D;
  private readonly bodies: Geometry3D[];
  private readonly slots: (Slot | null)[] = new Array<Slot | null>(CARS).fill(null);
  private readonly byId = new Map<number, number>();
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly p = { x: 0, y: 0, z: 0 }; private readonly s = { x: 1, y: 1, z: 1 };
  private time = 0;

  constructor(source: Scene3DSource, material: Material3D, world: Container3D, reflectPass: string) {
    const model = new Model3D({ source }), take = (name: string): Geometry3D => { const n = model.getChildByLabel(name, true) as Container3D | null, m = n && first(n); if (!m) throw new Error(`Немає моделі ${name}`); return m.geometry as Geometry3D; };
    this.bodies = MODELS.map((k) => take(k.name));
    const wheel = take('wheel');
    const passes = RenderPassBit.OPAQUE | RenderPassBit.SHADOW | passBit(wheel, material, reflectPass);
    this.batch = new BatchedMesh3D({ size: CARS * 6, label: 'traffic', parent: world, instanceData: { paint: { value: [1, 1, 1, 1], type: 'vec4<f32>' }, lamps: { value: [0, 0, 0, 0], type: 'vec4<f32>' } } });
    const shade = shadeGeometry(), dark = shadeMaterial();
    const set = (i: number, g: Geometry3D, mat: BaseMaterial3D, pass: number) => { this.batch.setGeometryAt(i, g); this.batch.setMaterialAt(i, mat); this.batch.setPassesAt(i, pass); this.batch.setVisibleAt(i, false); };
    for (let i = 0; i < CARS; i++) {
      set(i, this.bodies[i % this.bodies.length], material, passes);
      for (let w = 0; w < 4; w++) set(WHEELS + i * 4 + w, wheel, material, passes);
      set(SHADES + i, shade, dark, RenderPassBit.TRANSPARENT);
    }
  }

  private show(i: number, on: boolean): void { this.batch.setVisibleAt(i, on); this.batch.setVisibleAt(SHADES + i, on); for (let w = 0; w < 4; w++) this.batch.setVisibleAt(WHEELS + i * 4 + w, on); }

  private free(i: number): void {
    const s = this.slots[i];
    if (!s) return;
    this.byId.delete(s.id); this.slots[i] = null; this.show(i, false);
    if (s.soft) { this.batch.setGeometryAt(i, this.bodies[s.model]); s.soft.geometry.destroy(); }
  }

  private take(id: number, model: number, paint: number): number {
    // краще місце, де вже стоїть така модель: тоді список команд не перебудовується
    let i = -1;
    for (let k = 0; k < CARS; k++) if (!this.slots[k] && (i < 0 || k % this.bodies.length === model)) { i = k; if (k % this.bodies.length === model) break; }
    if (i < 0) return -1;
    this.slots[i] = { id, model, soft: null }; this.byId.set(id, i);
    this.batch.setGeometryAt(i, this.bodies[model]);
    this.batch.setInstanceDataAt(i, 'paint', linear(paint >> 16), linear((paint >> 8) & 255), linear(paint & 255), 1);
    this.show(i, true);
    return i;
  }

  private dent(id: number, d: Dent): void {
    const i = this.byId.get(id), slot = i === undefined ? null : this.slots[i];
    if (i === undefined || !slot) return;
    if (!slot.soft) {   // гнемо власну копію, решта таких самих машин лишаються цілі
      const g = this.bodies[slot.model], copy = (n: string, k: number) => getAttributeData(g, n, k)!.slice() as Float32Array<ArrayBuffer>, pos = copy('aPosition', 3), nrm = copy('aNormal', 3);
      slot.soft = { geometry: new Geometry3D({ positions: pos, normals: nrm, uvs: copy('aUV', 2), indices: Uint32Array.from(g.indexBuffer.data), quantizeNormals: false, dynamic: true }), pos, nrm, rest: pos.slice() };
      this.batch.setGeometryAt(i, slot.soft.geometry);
    }
    const s = slot.soft;
    if (crumple(d, s.pos, s.nrm, s.rest)) { s.geometry.attributes.aPosition.buffer.update(); s.geometry.attributes.aNormal.buffer.update(); }
  }

  private put(i: number, x: number, y: number, z: number, q: { x: number; y: number; z: number; w: number }, sx: number, sy: number, sz: number): void {
    const { p, s } = this; p.x = x; p.y = y; p.z = z; s.x = sx; s.y = sy; s.z = sz;
    this.q.set(q.x, q.y, q.z, q.w);
    this.batch.setMatrixAt(i, this.m.compose(p, this.q, s));
  }

  update(f: FrameState): void {
    this.time += f.dt;
    const alive = new Set(f.traffic.map((c) => c.id)), on = this.time % 0.8 < 0.42 ? 1 : 0;
    this.slots.forEach((s, i) => { if (s && !alive.has(s.id)) this.free(i); });
    for (const c of f.traffic) {
      const i = this.byId.get(c.id) ?? this.take(c.id, c.model, c.paint);
      if (i < 0) continue;
      const m = MODELS[c.model], { p, q } = c.pose;
      this.put(i, p.x, p.y, p.z, q, 1, 1, 1);
      for (let w = 0; w < 4; w++) {
        const left = w % 2 === 0, o = rotate(q, { x: left ? m.track : -m.track, y: m.radius, z: w < 2 ? m.front : m.rear });
        let r = mul(mul(q, axisAngle(0, 1, 0, w < 2 ? c.steer : 0)), axisAngle(1, 0, 0, c.spin));
        if (!left) r = mul(r, FLIP);
        this.put(WHEELS + i * 4 + w, p.x + o.x, p.y + o.y, p.z + o.z, r, m.radius, m.radius, m.radius);
      }
      const up = rotate(q, { x: 0, y: 0.035, z: 0 }), flat = up.y > 0.03;
      this.put(SHADES + i, p.x + up.x, p.y + up.y, p.z + up.z, q, flat ? m.width / 2 + 0.35 : 0, 1, flat ? m.length / 2 + 0.35 : 0);
      this.batch.setInstanceDataAt(i, 'lamps', c.braking ? 1 : 0, c.blink > 0 ? on : 0, c.blink < 0 || c.blink === 2 ? on : 0, 0);
    }
    for (const d of f.trafficDents) this.dent(d.id, d.dent);
  }
}

/** Номер власного проходу дізнаємося зі звичайної сітки */
export function passBit(geometry: Geometry3D, material: Material3D, pass: string): number {
  const probe = new Mesh3D({ geometry, material, castShadow: false }), base = probe.renderPassMask; probe.enablePass(pass);
  const bit = probe.renderPassMask & ~base; probe.destroy(); return bit;
}

export const shadeGeometry = (): Geometry3D => new Geometry3D({ positions: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 3, 2]) });

/** М'яка темна пляма під машиною чи (round) людиною: запечене світло про рухоме не знає */
export function shadeMaterial(round = false): FlatMaterial {
  const N = 64, px = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = (k: number, edge: number) => Math.min(1, Math.max(0, (1 - Math.abs((k + 0.5) / N * 2 - 1)) / edge)), v = round ? Math.max(0, 1 - Math.hypot((i + 0.5) / N * 2 - 1, (j + 0.5) / N * 2 - 1)) : a(i, 0.5) * a(j, 0.26);
    px[(j * N + i) * 4 + 3] = Math.round((round ? 170 : 200) * v * v * (3 - 2 * v));
  }
  const map = new Texture({ source: new BufferImageSource({ resource: px, width: N, height: N, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) });
  return new FlatMaterial({ baseColorTexture: map, alphaMode: 'blend' });
}

export function first(n: Container3D): Mesh3D | null { if (n instanceof Mesh3D) return n; for (const c of n.children) { const m = first(c as Container3D); if (m) return m; } return null; }
