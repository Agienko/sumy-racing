import { BatchedMesh3D, Geometry3D, getAttributeData, Matrix4, Model3D, Quaternion, RenderPassBit } from '@pixi/3d';
import type { Container3D, Material3D, Scene3DSource } from '@pixi/3d';
import { MODELS, PARKED as P } from '../../config/traffic.ts';
import { rotate } from '../../core/types.ts';
import type { Vec3 } from '../../core/types.ts';
import type { FrameState } from '../api.ts';
import { first, linear, passBit, shadeGeometry, shadeMaterial } from './TrafficView.ts';

const ROOM = P.roomNear + P.roomFar;

/**
 * Припарковані машини: один вузол, по виклику на модель. Вони не рухаються, тому колеса вже приклеєні до кузова,
 * а місця в пакеті перезаповнюються, лише коли камера від'їхала або когось зачепили.
 */
export class ParkedView {
  private readonly batch: BatchedMesh3D;
  private readonly kinds: number[];
  private readonly shown: boolean[];
  private at: { x: number; z: number; version: number; detail: number } | null = null;
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly p = { x: 0, y: 0, z: 0 }; private readonly s = { x: 1, y: 1, z: 1 };

  constructor(source: Scene3DSource, material: Material3D, world: Container3D, reflectPass: string) {
    const model = new Model3D({ source }), take = (name: string): Geometry3D => first(model.getChildByLabel(name, true) as Container3D)!.geometry as Geometry3D;
    this.kinds = MODELS.flatMap((k, i) => (k.route ? [] : [i]));
    const size = this.kinds.length * ROOM, shade = shadeGeometry(), dark = shadeMaterial(), wheel = part(take('wheel')), disc = rough();
    this.shown = new Array<boolean>(size).fill(false);
    // lamps.w = 1: фари й ліхтарі погашені
    this.batch = new BatchedMesh3D({ size: size * 2, label: 'parked', parent: world, cull: 'gpu', instanceData: { paint: { value: [1, 1, 1, 1], type: 'vec4<f32>' }, lamps: { value: [0, 0, 0, 1], type: 'vec4<f32>' } } });
    this.kinds.forEach((id, k) => {
      const body = part(take(MODELS[id].name)), near = join(body, wheel, id), far = join(body, disc, id), draw = RenderPassBit.OPAQUE | RenderPassBit.SHADOW, mirror = draw | passBit(near, material, reflectPass);
      for (let j = 0; j < ROOM; j++) {
        const i = k * ROOM + j, close = j < P.roomNear;
        this.batch.setGeometryAt(i, close ? near : far); this.batch.setMaterialAt(i, material); this.batch.setPassesAt(i, close ? mirror : draw); this.batch.setVisibleAt(i, false);
        this.batch.setGeometryAt(size + i, shade); this.batch.setMaterialAt(size + i, dark); this.batch.setPassesAt(size + i, RenderPassBit.TRANSPARENT); this.batch.setVisibleAt(size + i, false);
      }
    });
  }

  update(parked: FrameState['parked'], eye: Vec3, detail: number): void {
    const was = this.at;
    if (was && was.version === parked.version && was.detail === detail && Math.hypot(eye.x - was.x, eye.z - was.z) < 5) return;
    this.at = { x: eye.x, z: eye.z, version: parked.version, detail };
    const size = this.shown.length, used = this.kinds.map(() => [0, P.roomNear]), on = new Array<boolean>(size).fill(false);
    // найближчі першими: якщо місць забракне, не видно буде лише далеких
    const list = parked.near(eye.x, eye.z, P.far * detail).map((c) => ({ c, d: Math.hypot(c.pose.p.x - eye.x, c.pose.p.z - eye.z) })).sort((a, b) => a.d - b.d);
    for (const { c, d } of list) {
      const k = this.kinds.indexOf(c.model), u = used[k], close = d < P.near * detail && u[0] < P.roomNear;
      if (!close && u[1] >= ROOM) continue;
      const i = k * ROOM + (close ? u[0]++ : u[1]++), m = MODELS[c.model], { p, q } = c.pose, up = rotate(q, { x: 0, y: 0.035, z: 0 });
      on[i] = true;
      this.put(i, p, q, 1, 1, 1);
      this.put(size + i, { x: p.x + up.x, y: p.y + up.y, z: p.z + up.z }, q, m.width / 2 + 0.35, 1, m.length / 2 + 0.35);
      this.batch.setInstanceDataAt(i, 'paint', linear(c.paint >> 16), linear((c.paint >> 8) & 255), linear(c.paint & 255), 1);
    }
    for (let i = 0; i < size; i++) if (on[i] !== this.shown[i]) { this.shown[i] = on[i]; this.batch.setVisibleAt(i, on[i]); this.batch.setVisibleAt(size + i, on[i]); }
  }

  private put(i: number, at: Vec3, q: { x: number; y: number; z: number; w: number }, sx: number, sy: number, sz: number): void {
    const { p, s } = this; p.x = at.x; p.y = at.y; p.z = at.z; s.x = sx; s.y = sy; s.z = sz;
    this.q.set(q.x, q.y, q.z, q.w); this.batch.setMatrixAt(i, this.m.compose(p, this.q, s));
  }
}

interface Part { pos: ArrayLike<number>; nrm: ArrayLike<number>; uv: ArrayLike<number>; idx: ArrayLike<number> }
const part = (g: Geometry3D): Part => ({ pos: getAttributeData(g, 'aPosition', 3)!, nrm: getAttributeData(g, 'aNormal', 3)!, uv: getAttributeData(g, 'aUV', 2)!, idx: g.indexBuffer.data });

/** Кузов і чотири колеса однією моделлю */
function join(body: Part, wheel: Part, id: number): Geometry3D {
  const m = MODELS[id], pos = Array.from(body.pos), nrm = Array.from(body.nrm), uvs = Array.from(body.uv), idx = Array.from(body.idx);
  for (let w = 0; w < 4; w++) {
    const s = w % 2 ? -1 : 1, base = pos.length / 3;   // праве колесо розвернуте на пів оберту
    for (let i = 0; i < wheel.pos.length; i += 3) { pos.push(wheel.pos[i] * m.radius * s + m.track * s, wheel.pos[i + 1] * m.radius + m.radius, wheel.pos[i + 2] * m.radius * s + (w < 2 ? m.front : m.rear)); nrm.push(wheel.nrm[i] * s, wheel.nrm[i + 1], wheel.nrm[i + 2] * s); }
    uvs.push(...Array.from(wheel.uv)); for (let i = 0; i < wheel.idx.length; i++) idx.push(wheel.idx[i] + base);
  }
  return new Geometry3D({ positions: new Float32Array(pos), normals: new Float32Array(nrm), uvs: new Float32Array(uvs), indices: new Uint32Array(idx) });
}

/** Колесо здалеку: десятикутний диск радіуса 1 із шиною. UV = зони 2 (гума) і 3 (диск) trafficBit */
function rough(): Part {
  const N = 10, half = 0.32, pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [], at = (i: number, r: number): [number, number] => [Math.cos((i / N) * Math.PI * 2) * r, Math.sin((i / N) * Math.PI * 2) * r];
  for (let i = 0; i <= N; i++) { const [y, z] = at(i, 1); pos.push(-half, y, z, half, y, z); nrm.push(0, y, z, 0, y, z); uv.push(2.5 / 16, 0.5, 2.5 / 16, 0.5); if (i) { const k = i * 2; idx.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); } }
  for (const [r, x, zone] of [[1, half, 2.5], [0.62, half + 0.02, 3.5]]) { const c = pos.length / 3; pos.push(x, 0, 0); nrm.push(1, 0, 0); uv.push(zone / 16, 0.5); for (let i = 0; i <= N; i++) { const [y, z] = at(i, r); pos.push(x, y, z); nrm.push(1, 0, 0); uv.push(zone / 16, 0.5); if (i) idx.push(c, c + i, c + i + 1); } }
  return { pos, nrm, uv, idx };
}
