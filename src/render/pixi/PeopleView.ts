import { BatchedMesh3D, Matrix4, Model3D, Quaternion, RenderPassBit } from '@pixi/3d';
import type { Container3D, Geometry3D, Material3D, Scene3DSource } from '@pixi/3d';
import { FIGURES, PEOPLE } from '../../config/people.ts';
import type { Vec3 } from '../../core/types.ts';
import type { PersonFrame } from '../api.ts';
import { first, linear, passBit, shadeGeometry, shadeMaterial } from './TrafficView.ts';

/** Місць у пакеті: по одному на людину й на тінь під нею */
const N = PEOPLE.count + 20;
/** До цієї відстані докладна модель і справжня тінь; далі проста й лише пляма. Різниця між входом і виходом, щоб не блимало */
const NEAR = 22, SLACK = 3;
const TOPS = [0xe6e0d4, 0x8fa9b8, 0x3d5a73, 0xb5523f, 0x5d7050, 0xc9a15a, 0x2f3338, 0x9b6f86, 0xd8c3a5, 0x6c7f8c, 0x7d3b3b, 0xb7c4a8], BOTTOMS = [0x2b3648, 0x39424f, 0x5b5346, 0x23252a, 0x8a7d68, 0x46536b], RESTED = [0x6b6f66, 0x7a6a58, 0x55606b, 0x8c8577];

/** Усі люди = один вузол: по одному виклику на постать і деталізацію та один на тіні */
export class PeopleView {
  private readonly batch: BatchedMesh3D;
  private readonly shapes: { hi: Geometry3D; lo: Geometry3D }[];
  private readonly slots: ({ id: number; figure: number; hi: boolean; size: number; acting: boolean } | null)[] = new Array(N).fill(null);
  private readonly byId = new Map<number, number>();
  private readonly near: number; private readonly far: number;
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly p = { x: 0, y: 0, z: 0 }; private readonly s = { x: 1, y: 1, z: 1 };

  constructor(source: Scene3DSource, material: Material3D, world: Container3D, reflectPass: string) {
    const model = new Model3D({ source }), take = (name: string): Geometry3D => { const n = model.getChildByLabel(name, true) as Container3D | null, m = n && first(n); if (!m) throw new Error(`Немає моделі ${name}`); return m.geometry as Geometry3D; };
    this.shapes = FIGURES.map((f) => ({ hi: take(`${f.name}_hi`), lo: take(`${f.name}_lo`) }));
    this.far = RenderPassBit.OPAQUE | passBit(this.shapes[0].lo, material, reflectPass); this.near = this.far | RenderPassBit.SHADOW;
    this.batch = new BatchedMesh3D({ size: N * 2, label: 'people', parent: world, instanceData: { armL: { value: [0, 0, 0, 0], type: 'vec4<f32>' }, armR: { value: [0, 0, 0, 0], type: 'vec4<f32>' }, act: { value: [0, 0, 0, 0], type: 'vec4<f32>' }, anim: { value: [0, 0, 0, 0], type: 'vec4<f32>' }, top: { value: [1, 1, 1, 0], type: 'vec4<f32>' }, bottom: { value: [1, 1, 1, 0], type: 'vec4<f32>' } } });
    const shade = shadeGeometry(), dark = shadeMaterial(true);
    for (let i = 0; i < N; i++) {
      this.batch.setGeometryAt(i, this.shapes[i % FIGURES.length].lo); this.batch.setMaterialAt(i, material); this.batch.setPassesAt(i, this.far); this.batch.setVisibleAt(i, false);
      this.batch.setGeometryAt(N + i, shade); this.batch.setMaterialAt(N + i, dark); this.batch.setPassesAt(N + i, RenderPassBit.TRANSPARENT); this.batch.setVisibleAt(N + i, false);
    }
  }

  private take(p: PersonFrame): number {
    const i = this.slots.indexOf(null);
    if (i < 0) return -1;
    // колір і зріст завжди ті самі для однієї людини
    const rnd = (k: number) => { const v = Math.sin(p.seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, pick = (a: readonly number[], k: number) => a[Math.floor(rnd(k) * a.length)], old = p.figure === 3;
    const paint = (name: 'top' | 'bottom', c: number, w: number) => this.batch.setInstanceDataAt(i, name, linear(c >> 16) * 0.8, linear((c >> 8) & 255) * 0.8, linear(c & 255) * 0.8, w);
    paint('top', pick(old ? RESTED : TOPS, 1), !p.gear && p.figure < 2 && rnd(2) < 0.35 ? 1 : 0); paint('bottom', pick(BOTTOMS, 3), (old ? 3 : Math.floor(rnd(4) * 2.8)) + rnd(5) * 0.99);
    this.slots[i] = { id: p.id, figure: p.figure, hi: false, acting: true, size: p.gear ? 1 : (FIGURES[p.figure].height / 1.75) * (0.96 + rnd(6) * 0.08) };   // музикант зросту моделі: руки мають влучати в струни
    this.batch.setGeometryAt(i, this.shapes[p.figure].lo); this.batch.setPassesAt(i, this.far); this.batch.setVisibleAt(i, true); this.batch.setVisibleAt(N + i, true);
    this.byId.set(p.id, i);
    return i;
  }

  update(people: readonly PersonFrame[], eye: Vec3): void {
    const alive = new Set(people.map((p) => p.id)), { p, s, q, m } = this;
    this.slots.forEach((k, i) => { if (k && !alive.has(k.id)) { this.byId.delete(k.id); this.slots[i] = null; this.batch.setVisibleAt(i, false); this.batch.setVisibleAt(N + i, false); } });
    for (const o of people) {
      const i = this.byId.get(o.id) ?? this.take(o), slot = this.slots[i];
      if (!slot) continue;
      const hi = Math.hypot(o.x - eye.x, o.z - eye.z) < NEAR + (slot.hi ? SLACK : 0);
      if (hi !== slot.hi) { slot.hi = hi; this.batch.setGeometryAt(i, hi ? this.shapes[slot.figure].hi : this.shapes[slot.figure].lo); this.batch.setPassesAt(i, hi ? this.near : this.far); }
      p.x = o.x; p.y = o.y; p.z = o.z; s.x = s.y = s.z = slot.size; q.set(0, Math.sin(o.yaw / 2), 0, Math.cos(o.yaw / 2));
      this.batch.setMatrixAt(i, m.compose(p, q, s));
      this.batch.setInstanceDataAt(i, 'anim', o.phase % (Math.PI * 2), o.stride, o.leap, o.crouch + (o.act?.bounce ?? 0));
      const a = o.act;
      if (a || slot.acting) {
        slot.acting = !!a; const b = this.batch, { left: l = null, right: r = null } = a ?? {};
        b.setInstanceDataAt(i, 'armL', l?.x ?? 0, l?.y ?? 0, l?.z ?? 0, l ? 1 : 0); b.setInstanceDataAt(i, 'armR', r?.x ?? 0, r?.y ?? 0, r?.z ?? 0, r ? 1 : 0); b.setInstanceDataAt(i, 'act', a?.sit ?? 0, a?.nod ?? 0, a?.lean ?? 0, a?.sway ?? 0);
      }
      p.y += 0.02 - o.leap * 0.3; s.x = 0.46; s.y = 1; s.z = 0.54;
      this.batch.setMatrixAt(N + i, m.compose(p, q, s));
    }
  }
}
