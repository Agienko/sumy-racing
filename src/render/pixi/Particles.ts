import { Box, FlatMaterial, Geometry3D, Mesh3D, Vector3 } from '@pixi/3d';
import type { Container3D } from '@pixi/3d';
import type { DamageFrame } from '../../core/damage.ts';
import { rotate } from '../../core/types.ts';
import type { Pose, Vec3 } from '../../core/types.ts';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; turn: number }
/** Де в машині вікна: звідки сиплються скалки. Порядок GLASS. */
const PANE: [number, number, number, number, number][] = [[0, 1.1, 0.75, 0.6, 0.1], [0.72, 1.1, 0.3, 0.05, 0.4], [-0.72, 1.1, 0.3, 0.05, 0.4], [0.72, 1.1, -0.75, 0.05, 0.4], [-0.72, 1.1, -0.75, 0.05, 0.4], [0, 1.1, -1.25, 0.6, 0.1]];

/** Сталий запас часток в одній геометрії: один виклик малювання, нові витісняють найстаріші */
class Pool {
  private readonly bits: Bit[] = [];
  private readonly pos: Float32Array<ArrayBuffer>; private readonly col: Float32Array<ArrayBuffer>;
  private readonly geometry: Geometry3D; private readonly mesh: Mesh3D;
  private next = 0;
  /** Перші кадри малюємо порожню сітку: шейдер збирається на старті, а не ривком під час першого удару */
  private warm = 5;
  private readonly corners: number;
  private readonly bounce: number; private readonly drag: number;

  constructor(size: number, corners: 3 | 4, add: boolean, bounce: number, drag: number, parent: Container3D) {
    this.corners = corners; this.bounce = bounce; this.drag = drag;
    this.pos = new Float32Array(size * corners * 3); this.col = new Float32Array(size * corners * 4);
    const index: number[] = [];
    for (let i = 0; i < size; i++) { const k = i * corners; index.push(k, k + 1, k + 2); if (corners === 4) index.push(k, k + 2, k + 3); this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, turn: 0 }); }
    this.geometry = new Geometry3D({ positions: this.pos, colors: this.col, indices: new Uint32Array(index), dynamic: true, bounds3D: new Box(new Vector3(-1e3, -1e3, -1e3), new Vector3(1e3, 1e3, 1e3)) });
    const material = new FlatMaterial({ vertexColors: true, alphaMode: 'blend', doubleSided: true });
    if (add) material.state.blendMode = 'add';
    this.mesh = new Mesh3D({ geometry: this.geometry, material, castShadow: false, parent });
  }

  spawn(p: Vec3, vx: number, vy: number, vz: number, life: number, size: number): void {
    const b = this.bits[this.next];
    this.next = (this.next + 1) % this.bits.length;
    b.x = p.x; b.y = p.y; b.z = p.z; b.vx = vx; b.vy = vy; b.vz = vz; b.life = b.max = life; b.size = size; b.turn = Math.random() * 6;
  }

  update(dt: number, eye: Vec3, ground: (x: number, z: number, y: number) => number, shape: (b: Bit, eye: Vec3, pos: Float32Array, col: Float32Array, i: number) => void): void {
    let alive = this.warm > 0 && this.warm-- > 0;
    const keep = Math.exp(-this.drag * dt), n = this.corners;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) { this.pos.fill(0, i * n * 3, (i + 1) * n * 3); return; }
      alive = true;
      b.life -= dt;
      b.vy -= 9.8 * dt; b.vx *= keep; b.vz *= keep;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += dt * 9;
      const floor = ground(b.x, b.z, b.y) + 0.02;
      if (b.y < floor) { b.y = floor; if (b.vy < 0) b.vy *= -this.bounce; b.vx *= 0.7; b.vz *= 0.7; }
      shape(b, eye, this.pos, this.col, i);
    });
    if (!alive && !this.mesh.visible) return;
    this.mesh.visible = alive;
    this.geometry.attributes.aPosition.buffer.update();
    this.geometry.attributes.aColor.buffer.update();
  }
}

const rnd = (a: number): number => (Math.random() * 2 - 1) * a;

/** Іскри та скалки скла */
export class Particles {
  private readonly sparks: Pool; private readonly shards: Pool;
  private readonly glass = [0, 0, 0, 0, 0, 0];

  private readonly ground: (x: number, z: number, y: number) => number;

  constructor(parent: Container3D, ground: (x: number, z: number, y: number) => number) {
    this.ground = ground;
    this.sparks = new Pool(260, 4, true, 0.35, 0.6, parent);
    this.shards = new Pool(180, 3, false, 0.25, 0.4, parent);
  }

  update(dt: number, eye: Vec3, d: DamageFrame, car: Pose, vel: Vec3): void {
    for (const s of d.sparks) for (let i = Math.floor(s.count + Math.random()); i > 0; i--) {
      const k = 0.25 + Math.random() * 0.6, out = 0.6 + Math.random() * 3.2;
      this.sparks.spawn({ x: s.p.x + rnd(0.12), y: s.p.y + rnd(0.2), z: s.p.z + rnd(0.12) }, s.vel.x * k + s.n.x * out + rnd(1.6), Math.random() * 3.4 + s.n.y * out, s.vel.z * k + s.n.z * out + rnd(1.6), 0.25 + Math.random() * 0.6, 0.006 + Math.random() * 0.006);
    }
    d.glass.forEach((s, i) => {
      if (s === 2 && this.glass[i] !== 2) for (let k = 0; k < 45; k++) {
        const [x, y, z, w, l] = PANE[i], o = rotate(car.q, { x: x + rnd(w), y: y - 0.55 + rnd(0.18), z: z + rnd(l) });
        this.shards.spawn({ x: car.p.x + o.x, y: car.p.y + o.y, z: car.p.z + o.z }, vel.x * 0.7 + o.x * 1.2 + rnd(1.2), 0.5 + Math.random() * 1.5, vel.z * 0.7 + o.z * 0.8 + rnd(1.2), 1.5 + Math.random() * 1.8, 0.012 + Math.random() * 0.02);
      }
      this.glass[i] = s;
    });
    // іскра = смужка вздовж руху, повернута до камери; біла на початку, далі червоніє
    this.sparks.update(dt, eye, this.ground, (b, e, pos, col, i) => {
      const t = b.life / b.max, L = 0.028, ex = e.x - b.x, ey = e.y - b.y, ez = e.z - b.z;
      let sx = b.vy * ez - b.vz * ey, sy = b.vz * ex - b.vx * ez, sz = b.vx * ey - b.vy * ex; const l = b.size / (Math.hypot(sx, sy, sz) || 1);
      sx *= l; sy *= l; sz *= l;
      const tx = b.x - b.vx * L, ty = b.y - b.vy * L, tz = b.z - b.vz * L, o = i * 12;
      pos.set([b.x - sx, b.y - sy, b.z - sz, b.x + sx, b.y + sy, b.z + sz, tx + sx, ty + sy, tz + sz, tx - sx, ty - sy, tz - sz], o);
      const a = Math.min(1, t * 2.5), r = 3.2, g = 0.5 + 1.3 * t, u = 0.05 + 0.5 * t * t;
      for (let k = 0; k < 4; k++) col.set([r, g, u, k < 2 ? a : 0], i * 16 + k * 4);
    });
    this.shards.update(dt, eye, this.ground, (b, _e, pos, col, i) => {
      const c = Math.cos(b.turn) * b.size, s = Math.sin(b.turn) * b.size;
      pos.set([b.x + c, b.y + s, b.z, b.x - s, b.y + c * 0.6, b.z + c, b.x - c, b.y - s * 0.5, b.z - s], i * 9);
      const flash = 0.45 + 0.55 * Math.abs(Math.sin(b.turn * 2.3)), a = Math.min(1, b.life * 2) * 0.8;
      for (let k = 0; k < 3; k++) col.set([0.75 * flash, 0.82 * flash, 0.85 * flash, a], i * 12 + k * 4);
    });
  }
}
