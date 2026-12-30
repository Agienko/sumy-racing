import { BatchedMesh3D, Matrix4, Quaternion, RenderPassBit } from '@pixi/3d';
import type { Container3D, Geometry3D, Material3D } from '@pixi/3d';
import { HOLD, KEYS, KIT } from '../../band/moves.ts';
import { BAND, GEAR } from '../../config/band.ts';
import { axisAngle, mul, rotate } from '../../core/types.ts';
import type { Quat, Vec3 } from '../../core/types.ts';
import type { PersonFrame } from '../api.ts';
import { Shape } from './shapes.ts';
import { passBit } from './TrafficView.ts';

const FAR = 150, NEAR = 45;
const BLACK = 0x17181a, CHROME = 0xb9bdc2, SHELL = 0x7a1f24, SKIN = 0xe9e4d6, BRASS = 0xc79a3c;

/** Барабани, клавіші, комбіки й відкритий футляр: одна сітка */
function gear(): Geometry3D {
  const g = new Shape(), [drums, , , keys] = BAND.members;
  g.at(drums.x, 0, drums.z, drums.turn, () => {
    const drum = (x: number, y: number, z: number, r: number, h: number) => { g.tube([x, y - h, z], [x, y - 0.012, z], r, SHELL, 18, r, SHELL); g.tube([x, y - 0.02, z], [x, y, z], r + 0.008, CHROME, 18, r + 0.008, SKIN); g.tube([x, y - h, z], [x, y - h + 0.02, z], r + 0.008, CHROME, 18); };
    const legs = (x: number, y: number, z: number, r: number) => { g.tube([x, 0.1, z], [x, y, z], 0.012, CHROME); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; g.tube([x, 0.24, z], [x + Math.sin(a) * r, 0.01, z + Math.cos(a) * r], 0.009, CHROME, 5); } };
    const plate = (p: Vec3, r: number) => { g.tube([p.x, p.y - 0.012, p.z], [p.x, p.y, p.z], r, BRASS, 20, r * 0.25); g.tube([p.x, p.y - 0.018, p.z], [p.x, p.y - 0.012, p.z], r * 0.3, BRASS, 20, r); g.tube([p.x, p.y, p.z], [p.x, p.y + 0.03, p.z], 0.012, BLACK); };
    // бочка: передній пластик до глядачів
    g.tube([0, 0.29, 0.66], [0, 0.29, 1.08], 0.27, SHELL, 24, 0.27); g.tube([0, 0.29, 1.05], [0, 0.29, 1.09], 0.285, CHROME, 24, 0.285, SKIN); g.tube([0, 0.29, 0.65], [0, 0.29, 0.69], 0.285, CHROME, 24, 0.285, SKIN); g.tube([0.08, 0.2, 1.09], [0.08, 0.2, 1.094], 0.06, BLACK, 14);
    for (const s of [-1, 1]) g.tube([s * 0.22, 0.2, 0.98], [s * 0.36, 0.01, 1.06], 0.01, CHROME, 5);
    drum(KIT.snare.x, KIT.snare.y, KIT.snare.z, 0.17, 0.14); legs(KIT.snare.x, 0.5, KIT.snare.z, 0.2);
    for (const s of [1, -1]) { drum(s * KIT.tom.x, KIT.tom.y, KIT.tom.z + 0.04, 0.145, 0.19); g.tube([s * 0.04, 0.54, 0.8], [s * 0.12, 0.72, KIT.tom.z + 0.05], 0.012, CHROME); }
    drum(KIT.floor.x, KIT.floor.y, KIT.floor.z, 0.19, 0.36); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.tube([KIT.floor.x + Math.sin(a) * 0.2, 0.5, KIT.floor.z + Math.cos(a) * 0.2], [KIT.floor.x + Math.sin(a) * 0.21, 0, KIT.floor.z + Math.cos(a) * 0.21], 0.008, CHROME, 5); }
    plate(KIT.hat, 0.17); plate({ ...KIT.hat, y: KIT.hat.y - 0.02 }, 0.17); legs(KIT.hat.x, KIT.hat.y, KIT.hat.z, 0.22);
    plate({ ...KIT.crash, z: KIT.crash.z + 0.1 }, 0.21); legs(KIT.crash.x, KIT.crash.y, KIT.crash.z + 0.1, 0.27); plate({ ...KIT.ride, z: KIT.ride.z + 0.12 }, 0.24); legs(KIT.ride.x, KIT.ride.y, KIT.ride.z + 0.12, 0.26);
    g.tube([0, 0.45, -0.02], [0, 0.53, -0.02], 0.17, BLACK, 16); legs(0, 0.46, -0.02, 0.24);
    g.box(0, 0.006, 0.55, 1.7, 0.012, 1.5, 0x4a3b34);   // килимок
  });
  g.at(keys.x, 0, keys.z, keys.turn, () => {
    const y = KEYS.y, z = KEYS.z; g.box(0, y - 0.05, z + 0.05, 1.1, 0.08, 0.3, BLACK); g.box(0, y - 0.006, z - 0.02, 1.0, 0.016, 0.14, 0xf1efe8); g.box(0, y + 0.004, z + 0.13, 0.9, 0.03, 0.12, 0x2a2d33);
    for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) g.box(0.476 - i * 0.0286, y + 0.007, z + 0.01, 0.013, 0.014, 0.085, 0x101113);
    for (let i = 0; i < 6; i++) g.tube([0.3 - i * 0.09, y + 0.02, z + 0.13], [0.3 - i * 0.09, y + 0.032, z + 0.13], 0.012, i === 2 ? 0xd2452f : CHROME, 8);
    for (const k of [-0.05, 0.13]) for (const s of [-1, 1]) g.tube([s * 0.38, 0.02, z + 0.05 + k], [-s * 0.38, y - 0.09, z + 0.05 + k], 0.014, BLACK, 5);
    for (const s of [-1, 1]) g.tube([s * 0.38, 0.02, z - 0.13], [s * 0.38, 0.02, z + 0.29], 0.016, BLACK, 5);
  });
  GEAR.slice(2).forEach(([x, z, turn, w, h, d], i) => g.at(x, 0, z, turn, () => {
    g.box(0, h / 2, 0, w * 2, h, d * 2, i ? 0x26282c : 0x3b2f28); g.box(0, h * 0.42, d + 0.004, w * 1.8, h * 0.72, 0.01, i ? 0x111214 : 0x8d7a5c); g.box(0, h * 0.89, d + 0.006, w * 1.8, h * 0.13, 0.012, CHROME); g.box(0, h + 0.012, 0, 0.18, 0.024, 0.03, BLACK);
    for (let k = 0; k < 5; k++) g.tube([-w * 0.6 + k * w * 0.3, h * 0.89, d + 0.01], [-w * 0.6 + k * w * 0.3, h * 0.89, d + 0.026], 0.011, BLACK, 7);
  }));
  // футляр із грішми перед гуртом
  g.at(-0.35, 0, 1.55, 0.12, () => {
    g.box(0, 0.035, 0, 1.0, 0.07, 0.36, BLACK); g.box(0, 0.071, 0, 0.94, 0.004, 0.3, 0x8a1c2c); g.box(0, 0.2, -0.22, 1.0, 0.34, 0.05, BLACK); g.box(0, 0.2, -0.193, 0.94, 0.28, 0.004, 0x8a1c2c);
    for (let i = 0; i < 26; i++) { const r = (k: number) => { const v = Math.sin(i * 12.99 + k * 78.2) * 43758.5; return v - Math.floor(v); }, x = r(1) * 0.8 - 0.4, z = r(2) * 0.22 - 0.11; if (i < 18) g.tube([x, 0.073, z], [x, 0.077, z], 0.013, i % 3 ? CHROME : BRASS, 8); else g.at(x, 0.076 + i * 0.0004, z, r(3) * 3, () => { g.box(0, 0, 0, 0.13, 0.003, 0.065, [0x8fae7f, 0xb98aa8, 0x8aa3c4, 0xc7a874][i % 4]); }); }
  });
  return g.build();
}

/** Гітара: корпус на початку координат, гриф уздовж +x, струнами до +z */
function guitar(bass: boolean): Geometry3D {
  const g = new Shape(), k = bass ? 1.1 : 1, body = bass ? 0x2f5d73 : 0xb5331f, wood = 0xc79a62, nut = bass ? 0.66 : 0.5;
  const half: [number, number][] = [[-0.2, 0.0], [-0.195, 0.09], [-0.15, 0.15], [-0.08, 0.158], [-0.02, 0.118], [0.03, 0.105], [0.09, 0.128], [0.16, 0.16], [0.2, 0.15], [0.19, 0.115], [0.135, 0.075], [0.12, 0.03]];
  g.slab([...half, ...half.slice(1).reverse().map(([x, y]): [number, number] => [x * 0.94, -y * 0.97])].map(([x, y]) => [x * k, y * k]), 0, 0.044, body, bass ? 0x1d3d4d : 0x5f1a12);
  g.slab([[-0.09, -0.12], [-0.06, 0.01], [0.02, 0.075], [0.11, 0.05], [0.12, -0.05], [0.06, -0.09], [-0.02, -0.075]].map(([x, y]): [number, number] => [x * k, y * k]), 0.024, 0.004, bass ? 0x1b1c1e : 0xf0ece0);
  g.box((0.08 + nut) / 2, 0, 0.026, nut - 0.08, 0.05, 0.022, wood); g.box((0.05 + nut) / 2, 0, 0.039, nut - 0.05, 0.047, 0.005, 0x3a2418);
  for (let i = 1; i < 16; i++) g.box(nut - (nut + 0.13) * (1 - 2 ** (-i / 12)), 0, 0.0425, 0.003, 0.046, 0.002, CHROME);
  g.slab([[nut, -0.024], [nut, 0.024], [nut + 0.05, 0.05], [nut + 0.17, 0.045], [nut + 0.19, 0.01], [nut + 0.1, -0.02]], 0.022, 0.016, wood);
  const strings = bass ? 4 : 6; for (let i = 0; i < strings; i++) { const y = (i / (strings - 1) - 0.5) * 0.036; g.box((nut - 0.12) / 2, y, 0.046, nut + 0.12, bass ? 0.0022 : 0.0014, 0.001, CHROME); g.tube([nut + 0.05 + i * (0.11 / (strings - 1)), 0.045, 0.022], [nut + 0.05 + i * (0.11 / (strings - 1)), 0.072, 0.022], 0.007, CHROME, 5); }
  for (const x of bass ? [-0.01] : [0.045, 0, -0.045]) g.box(x, 0, 0.034, bass ? 0.05 : 0.018, 0.075, 0.016, BLACK);
  g.box(-0.12, 0, 0.032, 0.03, 0.07, 0.016, CHROME); for (const x of [-0.02, -0.07]) g.tube([x, -0.09 * k, 0.026], [x, -0.09 * k, 0.038], 0.012, bass ? CHROME : 0xf0ece0, 8);
  return g.build();
}
/** Ремінь лежить на плечі, тому окремо від гітари: у координатах людини */
function strap(): Geometry3D {
  const g = new Shape(), line: [number, number, number][] = [[0.09, 1.12, 0.165], [0.115, 1.25, 0.16], [0.125, 1.36, 0.135], [0.12, 1.44, 0.085], [0.112, 1.475, 0.02], [0.09, 1.45, -0.06], [0.02, 1.32, -0.125], [-0.08, 1.15, -0.135], [-0.17, 1.02, -0.1], [-0.215, 0.95, 0.02], [-0.22, 0.95, 0.15]], w = 0.024;
  line.slice(1).forEach((b, i) => { const a = line[i], out: [number, number, number] = i < 4 ? [0, 0.4, 1] : i < 8 ? [0, 0.3, -1] : [-1, 0, 0], side = (p: [number, number, number], s: number): [number, number, number] => [p[0] + s * w * 0.85, p[1] + s * w * 0.5, p[2]]; for (const s of [1, -1]) g.face([side(a, -1), side(a, 1), side(b, 1), side(b, -1)], 0x2a211d, [out[0] * s, out[1] * s, out[2] * s]); });
  return g.build();
}
const rod = (): Geometry3D => new Shape().tube([0, 0, -0.06], [0, 0, 0.93], 0.0075, 0xd8bd8c, 6, 0.005).tube([0, 0, 0.92], [0, 0, 0.99], 0.008, 0xd8bd8c, 6).build();

/** Поворот, що ставить вісь +z уздовж d */
const aim = (d: Vec3): Quat => mul(axisAngle(0, 1, 0, Math.atan2(d.x, d.z)), axisAngle(1, 0, 0, -Math.atan2(d.y, Math.hypot(d.x, d.z))));

/** Інструменти гурту: нерухомі стоять, гітари висять на музикантах, палички в руках барабанщика */
export class BandView {
  private readonly batch: BatchedMesh3D; private readonly stage: { x: number; z: number };
  private shown = ''; private readonly near: number; private readonly far: number;
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly s = { x: 1, y: 1, z: 1 };

  constructor(stage: { x: number; z: number; yaw: number }, material: Material3D, world: Container3D, reflectPass: string, y: number) {
    this.stage = stage;
    const belt = strap(), stick = rod(), set = [gear(), guitar(false), guitar(true), belt, belt, stick, stick]; this.far = RenderPassBit.OPAQUE | passBit(set[0], material, reflectPass); this.near = this.far | RenderPassBit.SHADOW;
    this.batch = new BatchedMesh3D({ size: set.length, label: 'band', parent: world });
    set.forEach((g, i) => { this.batch.setGeometryAt(i, g); this.batch.setMaterialAt(i, material); this.batch.setPassesAt(i, this.far); this.batch.setVisibleAt(i, false); });
    this.put(0, { x: stage.x, y, z: stage.z }, axisAngle(0, 1, 0, stage.yaw));
  }
  private put(i: number, p: Vec3, q: Quat, long = 1): void { this.q.set(q.x, q.y, q.z, q.w); this.s.z = long; this.batch.setMatrixAt(i, this.m.compose(p, this.q, this.s)); }

  update(people: readonly PersonFrame[], eye: Vec3): void {
    const d = Math.hypot(eye.x - this.stage.x, eye.z - this.stage.z), show = [d < FAR, false, false, false, false, false, false];
    if (show[0]) for (const o of people) {
      const a = o.act, turn = axisAngle(0, 1, 0, o.yaw), put = (i: number, p: Vec3, q: Quat, long = 1) => { const w = rotate(turn, p); this.put(i, { x: o.x + w.x, y: o.y + w.y, z: o.z + w.z }, mul(turn, q), long); show[i] = true; };
      if (!a || !o.gear) continue;
      if (o.gear === 'drums') { if (a.tips && a.sit > 0.9) [a.left!, a.right!].forEach((h, i) => { const t = a.tips![i], v = { x: t.x - h.x, y: t.y - h.y, z: t.z - h.z }, l = Math.hypot(v.x, v.y, v.z); put(5 + i, h, aim(v), l); }); } else if (o.gear !== 'keys') {
        const low = 0.83 * (1 - Math.cos((a.bounce + o.crouch) * 0.85)), k = o.gear === 'bass' ? 1 : 0;
        put(1 + k, { x: HOLD.x + a.sway * HOLD.y, y: HOLD.y - low, z: HOLD.z }, axisAngle(0, 0, 1, HOLD.tilt)); put(3 + k, { x: a.sway * 1.2, y: -low, z: 0 }, axisAngle(0, 0, 0, 0));
      }
    }
    // міняємо проходи лише за потреби: інакше список команд перебудовується щокадру
    const key = show.map(Number).join('') + (d < NEAR ? 'n' : '');
    if (key !== this.shown) { this.shown = key; show.forEach((on, i) => { this.batch.setVisibleAt(i, on); this.batch.setPassesAt(i, d < NEAR ? this.near : this.far); }); }
  }
}
