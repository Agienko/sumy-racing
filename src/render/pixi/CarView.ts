import { Container3D, Geometry3D, getAttributeData, Mesh3D, Model3D } from '@pixi/3d';
import type { BaseMaterial3D, Material3D, Scene3DSource } from '@pixi/3d';
import { VEHICLE } from '../../config/vehicle.ts';
import { PARTS } from '../../core/damage.ts';
import type { DamageFrame, Dent, PartState } from '../../core/damage.ts';
import type { FrameState } from '../api.ts';
import { carSkin, tailTexture } from './carSkin.ts';
import { crumple } from './crumple.ts';
import { GLASS_TILES, glassTexture, Scars } from './scars.ts';

type Mat = NonNullable<ConstructorParameters<typeof Material3D>[0]>;
/** Як висить погнута деталь: точка кріплення та поворот навколо осей x, y, z */
const LOOSE: { at: [number, number, number]; turn: [number, number, number] }[] = [
  { at: [0, 0.86, 1.02], turn: [-0.13, 0, 0.02] }, { at: [0, 0.95, -1.6], turn: [0.2, 0, -0.02] },
  { at: [0.8, 0.45, 1.75], turn: [0.03, 0.05, 0.11] }, { at: [-0.8, 0.5, -1.72], turn: [-0.03, 0.05, 0.11] },
  { at: [0.86, 0.95, 0.65], turn: [0.25, 0.5, -0.35] }, { at: [-0.86, 0.95, 0.65], turn: [0.25, -0.5, 0.35] },
];

/** Геометрія, яку можна гнути: зберігаємо початкове положення вершин */
interface Soft { geometry: Geometry3D; pos: Float32Array; nrm: Float32Array; rest: Float32Array; part: number; tail: boolean }

/** Машина гравця: кузов гнеться, деталі відходять і відпадають, скло тріскає */
export class CarView {
  readonly root: Container3D;
  private readonly wheels: Container3D[] = [];
  private readonly parts: Container3D[] = [];
  private readonly soft: Soft[] = [];
  private readonly scars = new Scars();
  private readonly tail: Material3D;
  private steering: Container3D | null = null;
  /** Стрілки спідометра й тахометра */
  private readonly needles: Container3D[] = []; private revs = 0.12;
  private readonly shown: PartState[] = PARTS.map(() => 0);
  private readonly world: Container3D;
  private glass!: { geometry: Geometry3D; pane: Uint8Array; u: Float32Array; inner: number; state: Uint8Array };
  private readonly lamps = [true, true, true, true];

  constructor(source: Scene3DSource, lit: (o: Mat) => Material3D, world: Container3D, reflectPass: string) {
    this.world = world;
    const skin = carSkin(), red = tailTexture();
    this.tail = lit({ baseColorTexture: red, baseColor: 0xb0a8a4, roughness: 0.2, vertexColors: true, emissive: { texture: red, color: 0xff2a14, strength: 1 } });
    const materials: Record<string, BaseMaterial3D> = {
      paint: lit({ baseColorTexture: this.scars.texture, metallic: 0.25, roughness: 0.3, clearcoat: { factor: 1, roughness: 0.05 } }),
      trim: lit({ baseColorTexture: skin.color, metallicRoughnessTexture: skin.metalRough, metallic: 1, roughness: 1, emissive: { texture: skin.glow, color: 0xffffff, strength: 1.4 } }),
      glass: lit({ baseColorTexture: glassTexture(), metallic: 0, roughness: 0.04, alphaMode: 'blend' }),
      tail: this.tail,
    };
    const model = new Model3D({ source, materials });
    this.root = new Container3D({ parent: world });
    const add = (name: string, parent: Container3D, part: number | null) => {
      const node = model.getChildByLabel(name, true) as Container3D | null;
      if (!node) throw new Error(`Немає деталі машини ${name}`);
      for (const m of [...meshes(node)]) {
        const g = m.geometry as Geometry3D, material = m.material as BaseMaterial3D;
        let geometry = g;
        if (part !== null) geometry = material === materials.glass ? this.makeGlass(g) : this.makeSoft(g, part, material === this.tail);
        const mesh = new Mesh3D({ geometry, material, parent });
        if (material.alphaMode !== 'blend') mesh.enablePass(reflectPass); else mesh.castShadow = false;
      }
    };
    add('body', this.root, -1);
    PARTS.forEach((name, i) => { const c = new Container3D({ parent: this.root }); add(name, c, i); this.parts.push(c); });
    // кермо крутиться навколо похилої колонки
    const column = new Container3D({ parent: this.root }); this.steering = new Container3D({ parent: column });
    column.position.set(0.34, 0.82, 0.425); column.rotation.x = -0.384;
    add('steering_mesh', this.steering, null);
    for (const x of [0.265, 0.415]) { const n = new Container3D({ parent: this.root }); n.position.set(x, 0.86, 0.5); add('needle_mesh', n, null); this.needles.push(n); }
    // передні й задні колеса однакові: спільна геометрія малюється одним викликом
    for (let i = 0; i < 4; i++) { const w = new Container3D({ parent: this.root }); add(`wheel_${i % 2}`, w, null); this.wheels.push(w); }
  }

  private makeSoft(g: Geometry3D, part: number, tail: boolean): Geometry3D {
    const pos = getAttributeData(g, 'aPosition', 3)!.slice() as Float32Array<ArrayBuffer>, nrm = getAttributeData(g, 'aNormal', 3)!.slice() as Float32Array<ArrayBuffer>;
    const geometry = new Geometry3D({ positions: pos, normals: nrm, uvs: getAttributeData(g, 'aUV', 2)!.slice() as Float32Array<ArrayBuffer>, colors: new Float32Array(pos.length / 3 * 4).fill(1), indices: Uint32Array.from(g.indexBuffer.data), quantizeNormals: false, dynamic: true });
    this.soft.push({ geometry, pos, nrm, rest: pos.slice(), part, tail });
    return geometry;
  }

  /** Лобове скло має ще й внутрішній бік: на ньому з салону видно лише тріщини */
  private makeGlass(g: Geometry3D): Geometry3D {
    const p = getAttributeData(g, 'aPosition', 3)!, n = getAttributeData(g, 'aNormal', 3)!, uv = getAttributeData(g, 'aUV', 2)!, index = Array.from(g.indexBuffer.data), count = p.length / 3;
    const pane = Array.from({ length: count }, (_, i) => Math.floor(uv[i * 2])), copy = new Map<number, number>(), pos = Array.from(p), nrm = Array.from(n), uvs = Array.from(uv);
    for (let t = 0, end = index.length; t < end; t += 3) if (pane[index[t]] === 0) for (const i of [index[t], index[t + 2], index[t + 1]]) {
      let k = copy.get(i);
      if (k === undefined) { k = pos.length / 3; copy.set(i, k); pane.push(0); uvs.push(uv[i * 2], uv[i * 2 + 1]); for (let a = 0; a < 3; a++) { pos.push(p[i * 3 + a] - n[i * 3 + a] * 0.006); nrm.push(-n[i * 3 + a]); } }
      index.push(k);
    }
    const P = new Float32Array(pos), N = new Float32Array(nrm), U = new Float32Array(uvs), u = Float32Array.from(pane, (w, i) => uvs[i * 2] - w);
    const geometry = new Geometry3D({ positions: P, normals: N, uvs: U, indices: new Uint32Array(index), quantizeNormals: false, dynamic: true });
    this.soft.push({ geometry, pos: P, nrm: N, rest: P.slice(), part: -1, tail: false });
    this.glass = { geometry, pane: Uint8Array.from(pane), u, inner: count, state: new Uint8Array(6).fill(255) };
    return geometry;
  }

  private setGlass(states: readonly number[]): void {
    const g = this.glass;
    if (states.every((s, i) => s === g.state[i])) return;
    g.state.set(states);
    const uv = g.geometry.attributes.aUV.buffer, data = uv.data as Float32Array;
    for (let i = 0; i < g.pane.length; i++) { const s = g.state[g.pane[i]], tile = i >= g.inner ? (s === 1 ? 4 : 3) : s; data[i * 2] = (tile + g.u[i]) / GLASS_TILES; }
    uv.update();
  }

  /** Фари переходять на сусідню картинку, де лінзи розбиті, задні ліхтарі темніють через колір вершин */
  private setLamps(on: readonly boolean[]): void {
    on.forEach((lit, i) => {
      if (lit || !this.lamps[i]) return;
      this.lamps[i] = false;
      const left = i % 2 === 0;
      for (const s of this.soft) {
        const uv = s.geometry.attributes.aUV.buffer, color = s.geometry.attributes.aColor?.buffer;
        if (!color) continue;
        const u = uv.data as Float32Array, c = color.data as Float32Array;
        for (let v = 0; v < s.rest.length / 3; v++) {
          const x = s.rest[v * 3], z = s.rest[v * 3 + 2];
          if (x > 0 !== left) continue;
          if (i < 2 && z > 1.7 && u[v * 2] < 0.25 && u[v * 2 + 1] > 0.125 && u[v * 2 + 1] < 0.25) u[v * 2] += 0.25;
          if (i >= 2 && s.tail && Math.abs(x) > 0.42) c.fill(0.12, v * 4, v * 4 + 3);
        }
        uv.update(); color.update();
      }
    });
  }

  private dent(d: Dent): void {
    for (const m of this.soft) {
      if (m.part >= 0 && this.shown[m.part] === 2) continue;
      if (crumple(d, m.pos, m.nrm, m.rest)) { m.geometry.attributes.aPosition.buffer.update(); m.geometry.attributes.aNormal.buffer.update(); }
    }
    this.scars.dent(d);
  }

  private setParts(d: DamageFrame): void {
    this.parts.forEach((c, i) => {
      const s = d.parts[i];
      if (s === 1 && this.shown[i] === 0) { const { at, turn } = LOOSE[i]; c.origin.set(...at); c.rotation.set(...turn); }
      if (s === 2) {
        if (this.shown[i] !== 2) { c.origin.set(0, 0, 0); this.world.addChild(c); }
        const p = d.debris[i];
        if (p) this.pose(c, p.p, p.q);
      }
      this.shown[i] = s;
    });
  }

  /** Модель стоїть на нулі дороги, фізика рахує від середини кузова */
  private pose(c: Container3D, p: FrameState['car']['p'], q: FrameState['car']['q']): void {
    const h = VEHICLE.rideHeight;
    c.quaternion.set(q.x, q.y, q.z, q.w);
    c.position.set(p.x - 2 * (q.x * q.y - q.w * q.z) * h, p.y - (1 - 2 * (q.x ** 2 + q.z ** 2)) * h, p.z - 2 * (q.y * q.z + q.w * q.x) * h);
  }

  update(s: FrameState): void {
    this.pose(this.root, s.car.p, s.car.q);
    s.wheels.forEach((w, i) => { const m = this.wheels[i]; m.position.set(w.p.x, w.p.y + VEHICLE.rideHeight, w.p.z); m.quaternion.set(w.q.x, w.q.y, w.q.z, w.q.w); });
    if (this.steering) this.steering.rotation.z = -s.steer * 4.5;
    // тахометр вигаданий: оберти ростуть у межах передачі й падають при перемиканні
    const v = Math.abs(s.speedKmh), gear = [0, 28, 52, 82, 118, 400].findIndex((_, i, a) => v < a[i + 1]), from = [0, 28, 52, 82, 118][gear], to = [28, 52, 82, 118, 175][gear], want = v < 2 ? 0.12 : 0.28 + 0.5 * Math.min(1, (v - from) / (to - from));
    this.revs += (want - this.revs) * (1 - Math.exp(-s.dt * 7));
    [Math.min(1, v / 160), this.revs].forEach((share, i) => { this.needles[i].rotation.z = -2.1 + 4.2 * share; });
    if (this.tail.emissive) this.tail.emissive.strength = s.braking ? 5 : 0.45;
    const d = s.damage;
    for (const x of d.dents) this.dent(x);
    for (const x of d.scratches) this.scars.scratch(x);
    this.scars.update(s.dt);
    this.setGlass(d.glass);
    this.setLamps(d.lamps);
    this.setParts(d);
  }
}

function* meshes(root: Container3D): Generator<Mesh3D> {
  if (root instanceof Mesh3D) yield root;
  for (const c of root.children) yield* meshes(c as Container3D);
}
