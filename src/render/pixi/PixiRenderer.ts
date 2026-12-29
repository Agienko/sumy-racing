import {
  BackgroundPass, Camera3D, CubeGeometry, DirectionalLight, FlatMaterial, Material3D, Matrix4, Mesh3D, MeshPass, Model3D, Pass3D, Plane, PlaneGeometry, View3D,
} from '@pixi/3d';
import type { BaseMaterial3D, Container3D, Geometry3D, PassContext, RenderGraph, Scene3DSource } from '@pixi/3d';
import { BloomEffect, RenderGraphDebugger } from '@pixi/3d/extras';
import { Application, Assets, BufferImageSource, Container, Graphics, RendererType, RenderTexture, Text, Texture } from 'pixi.js';
import type { Level, Pose, Vec3 } from '../../core/types.ts';
import { VEHICLE } from '../../config/vehicle.ts';
import type { FrameState, GameRenderer, PedView, QualitySettings, RenderStats } from '../api.ts';
import { bakedBit, outfitBit, sunVisBit, wetBit } from './bits.ts';
import { createSky } from './sky.ts';

const BASE = `${import.meta.env.BASE_URL}stage0/`;
const REFLECT = 'reflect';
const FOG = { type: 'exp2' as const, color: 0xd9a883, density: 0.0062 };
const SUN = { color: 0xffb072, intensity: 5.2 };

/** Небо для дзеркальної камери: другу камеру рушій сам фоном не заповнює */
class SkyPass extends Pass3D {
  readonly stage = 'beforeOpaque' as const;
  private readonly camera: Camera3D;
  constructor(camera: Camera3D) { super(); this.camera = camera; }
  build(graph: RenderGraph, { renderer }: PassContext): void { graph.addPass(new BackgroundPass({ renderer, camera: this.camera })); }
}

/** Перемикає деталізацію із запасом, щоб модель на межі не блимала */
class Lod {
  private level = -1;
  readonly x: number; readonly z: number;
  private readonly edges: number[]; private readonly apply: (level: number) => void;
  constructor(x: number, z: number, edges: number[], apply: (level: number) => void) { this.x = x; this.z = z; this.edges = edges; this.apply = apply; }
  update(eye: Vec3, enabled: boolean): void {
    const d = Math.hypot(this.x - eye.x, this.z - eye.z);
    let l = 0;
    if (enabled) while (l < this.edges.length && d > this.edges[l] * (l < this.level ? 0.92 : 1.0)) l++;
    if (l !== this.level) this.apply((this.level = l));
  }
}

interface Ped { model: Model3D; hi: Container3D; lo: Container3D; materials: Material3D[]; time: number; walking: boolean; lodLow: boolean | null }

export class PixiRenderer implements GameRenderer {
  private readonly app: Application;
  private readonly view: View3D;
  private readonly mirror: Camera3D;
  private readonly feed: RenderTexture;
  private readonly sun = new DirectionalLight({ ...SUN, castShadow: true });
  private readonly bloom = new BloomEffect({ intensity: 0.55, radius: 0.6, threshold: 1.1 });
  private readonly debugger: RenderGraphDebugger;
  private readonly quality: QualitySettings = { reflections: true, bloom: true, shadows: true, lod: true, resolution: 1 };
  private readonly statics: Material3D[] = [];
  private readonly lods: Lod[] = [];
  private readonly peds: Ped[] = [];
  private readonly crates: Mesh3D[] = [];
  private readonly blobs: Mesh3D[] = [];
  private readonly wheels: Container3D[] = [];
  private readonly carMaterials: Material3D[] = [];
  private car!: Model3D;
  private tail?: Material3D;
  private road!: Material3D;
  private readonly mirrorPlane = new Plane().setFromNormalAndCoplanarPoint({ x: 0, y: 1, z: 0 }, { x: 0, y: 0.005, z: 0 });
  private readonly clip = new Plane();
  private readonly world = new Matrix4();
  private readonly inv = new Matrix4();
  private readonly hud = new Container();
  private readonly speed: Text;
  private readonly debugText: Text;
  private readonly debugBack = new Graphics();
  private frame = 0;

  static async create(backend: 'webgpu' | 'webgl' | null): Promise<PixiRenderer> {
    // Без indirect-first-instance @pixi/3d на WebGPU падає під час малювання, тому перевіряємо заздалегідь
    let preference: 'webgpu' | 'webgl' = 'webgl';
    if (backend !== 'webgl') {
      const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
      if (adapter?.features.has('indirect-first-instance')) preference = 'webgpu';
    }
    const app = new Application();
    await app.init({
      preference, resizeTo: window, background: 0x2b2a33, antialias: true, autoStart: false, autoDensity: true,
      resolution: Math.min(window.devicePixelRatio, 1.5), powerPreference: 'high-performance',
    });
    document.body.appendChild(app.canvas);
    return new PixiRenderer(app);
  }

  private constructor(app: Application) {
    this.app = app;
    const { width, height } = app.screen;
    this.view = new View3D({ autoResize: true, width, height, toneMapping: 'aces', exposure: 1, shadowQuality: 'high', shadowFilter: 'pcf', fog: FOG });
    this.view.camera.near = 0.15;
    this.view.camera.far = 900;
    // rgba16float: у дзеркало потрапляє лінійне світло без кривої тонів, тож вона не застосується двічі
    this.feed = RenderTexture.create({ width, height, resolution: 0.5, format: 'rgba16float', dynamic: true });
    this.mirror = new Camera3D({ renderTexture: this.feed, clippingPlane: this.clip, near: 0.15, far: 900, parent: this.view.root });
    app.stage.addChild(this.view, this.hud);

    const style = { fontFamily: 'system-ui, sans-serif', fill: 0xfff3e2, dropShadow: { color: 0x000000, alpha: 0.6, blur: 4, distance: 1 } } as const;
    this.speed = new Text({ text: '', style: { ...style, fontSize: 40, fontWeight: '700' }, anchor: { x: 1, y: 1 } });
    this.debugText = new Text({ text: '', style: { fontFamily: 'ui-monospace, Menlo, monospace', fill: 0xffffff, fontSize: 13, lineHeight: 18 } });
    this.debugText.position.set(20, 18);
    this.hud.eventMode = 'none';
    this.hud.addChild(this.debugBack, this.debugText, this.speed);
    app.renderer.on('resize', () => this.layout());
    this.layout();
    this.debugger = new RenderGraphDebugger({ view: this.view });
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    this.feed.resize(width, height, 0.5);
    this.speed.position.set(width - 24, height - 18);
  }

  async load(level: Level, pedCount: number, crateCount: number): Promise<void> {
    const srgb = (name: string) => ({ src: `${BASE}${name}.png`, data: { format: 'rgba8unorm-srgb', autoGenerateMipmaps: true } });
    const tile = (name: string) => ({ src: `${BASE}${name}.png`, data: { addressMode: 'repeat', autoGenerateMipmaps: true, maxAnisotropy: 8 } });
    const T = (o: object) => Assets.load(o as never) as unknown as Promise<Texture>;
    const M = (name: string) => Assets.load<Scene3DSource>(`${BASE}${name}.glb`);
    const [light, sunMap, asphalt, asphaltN, puddles, paving, grass, facade, facadeE, street, props, ped] = await Promise.all([
      T(srgb('light')), T(srgb('sun')), T(tile('asphalt')), T(tile('asphalt_n')), T(tile('puddles')), T(tile('paving')), T(tile('grass')), T(tile('facade')), T(tile('facade_e')),
      M('street'), M('props'), M('ped'),
    ]);
    const v = this.view;
    v.environment = v.background = createSky(level.toSun, 256);
    const [sx, sy, sz] = level.toSun;
    this.sun.position.set(sx * 100, sy * 100, sz * 100);
    v.root.addChild(this.sun);
    this.sun.lookAt({ x: 0, y: 0, z: 0 });
    this.sun.shadow.cascades = 2;
    this.sun.shadow.maxDistance = 55;

    // ---- запечена вулиця
    const baked = (o: ConstructorParameters<typeof Material3D>[0], extra: typeof bakedBit[] = [], tex: Record<string, Texture> = {}) => {
      const m = new Material3D({ metallic: 0, roughness: 0.85, ...o, extraBits: [bakedBit, ...extra], textures: { bakedLight: { texture: light, uvSet: 1 }, bakedSun: { texture: sunMap, uvSet: 1 }, ...tex } } as ConstructorParameters<typeof Material3D>[0]);
      Object.assign(m.data, { bakedScale: level.lightScale, carSpot: [0, 9999, 0, 1] });
      this.statics.push(m);
      return m;
    };
    this.road = baked({ baseColorTexture: asphalt, baseColor: 0xb8b8bc, normalTexture: asphaltN, normalScale: 0.6 }, [wetBit], { puddles, mirror: this.feed });
    Object.assign(this.road.data, { wetness: 1, mirrorOn: 1 });
    const materials: Record<string, Material3D> = {
      road: this.road,
      paving: baked({ baseColorTexture: paving, roughness: 0.45 }),
      grass: baked({ baseColorTexture: grass }),
      marking: baked({ baseColor: 0xd8d8d0, roughness: 0.4 }),
      facade: baked({ baseColorTexture: facade, baseColor: 0xe9d3b0, emissive: { texture: facadeE, color: 0xffffff, strength: 2.6 } }),
      trim: baked({ baseColor: 0xd8cbb6 }),
      roof: baked({ baseColor: 0x6d4a3c }),
    };
    const town = new Model3D({ source: street, materials, castShadow: false, parent: v.root });
    const isMesh = (n: Container3D): n is Mesh3D => n instanceof Mesh3D;
    const each = (root: Container3D, fn: (m: Mesh3D) => void) => root.traverse((n) => { if (isMesh(n)) fn(n); });
    for (const b of level.boxes) {
      if (b.id === undefined) continue;
      const id = String(b.id).padStart(2, '0'), hi = town.getChildByLabel(`bld_${id}_hi`, true), lo = town.getChildByLabel(`bld_${id}_lo`, true);
      if (!hi || !lo) throw new Error(`Немає моделі будинку ${id}`);
      each(lo, (m) => m.enablePass(REFLECT));      // у відбитті завжди проста модель
      const near = [...meshes(hi)], far = [...meshes(lo)];
      this.lods.push(new Lod(b.c[0], b.c[2], [62], (l) => {
        for (const m of near) m.visible = l === 0;
        for (const m of far) l === 0 ? m.disablePass('opaque') : m.enablePass('opaque');
      }));
    }

    // ---- ліхтарі й дерева: однакова геометрія, рушій сам збирає її в instancing
    const part = (name: string): { g: Geometry3D; m: string }[] => {
      const src = new Model3D({ source: props });
      const node = src.getChildByLabel(name, true);
      if (!node) throw new Error(`Немає моделі ${name}`);
      return [...meshes(node)].map((m) => ({ g: m.geometry as Geometry3D, m: m.material.label ?? '' }));
    };
    const dyn: Record<string, Material3D> = {
      metal: new Material3D({ baseColor: 0x24262a, metallic: 0.6, roughness: 0.45 }),
      bulb: new Material3D({ baseColor: 0xffd9a0, emissive: { color: 0xffb45e, strength: 7 } }),
      trunk: new Material3D({ baseColor: 0x4a382b, roughness: 0.95 }),
      leaf: new Material3D({ baseColor: 0x4f7a2c, roughness: 0.8 }),
    };
    const place = (g: Geometry3D, m: BaseMaterial3D, x: number, y: number, z: number, s = 1, r = 0) => {
      const mesh = new Mesh3D({ geometry: g, material: m, castShadow: false, position: { x, y, z }, scale: { x: s, y: s, z: s }, rotation: { x: 0, y: r, z: 0 }, parent: v.root });
      mesh.enablePass(REFLECT);
      return mesh;
    };
    const lamp = part('lamp');
    for (const [x, y, z] of level.lamps) for (const p of lamp) place(p.g, dyn[p.m], x, y, z);
    const trees = [0, 1, 2].map((i) => part(`tree_${i}`));
    for (const [x, y, z, s, r] of level.trees) {
      const parts = trees[0].map((p) => ({ mesh: place(p.g, dyn[p.m], x, y, z, s, r), name: p.m }));
      this.lods.push(new Lod(x, z, [26, 75], (l) => { for (const p of parts) p.mesh.geometry = trees[l].find((t) => t.m === p.name)!.g; }));
    }

    // ---- машина
    const carMat = (o: ConstructorParameters<typeof Material3D>[0]) => { const m = new Material3D({ ...o, extraBits: [sunVisBit] }); m.data.sunVis = 1; this.carMaterials.push(m); return m; };
    const carMats: Record<string, Material3D> = {
      paint: carMat({ baseColor: 0xa81f16, metallic: 0.25, roughness: 0.3, clearcoat: { factor: 1, roughness: 0.05 } }),
      glass: carMat({ baseColor: 0x0b0e12, metallic: 0, roughness: 0.05 }),
      black: carMat({ baseColor: 0x121214, roughness: 0.8 }),
      head: carMat({ baseColor: 0xffffff, emissive: { color: 0xfff0d0, strength: 4 } }),
      tail: (this.tail = carMat({ baseColor: 0x7a0a06, emissive: { color: 0xff1a08, strength: 1 } })),
      rim: carMat({ baseColor: 0xb9bcc2, metallic: 0.9, roughness: 0.3 }),
    };
    this.car = new Model3D({ source: props, materials: { ...carMats, ...dyn }, parent: v.root });
    for (const n of ['lamp', 'tree_0', 'tree_1', 'tree_2']) this.car.getChildByLabel(n, true)?.destroy({ children: true });
    const wheel = this.car.getChildByLabel('car_wheel', true)!;
    const wheelParts = [...meshes(wheel)].map((m) => ({ g: m.geometry as Geometry3D, m: m.material }));
    wheel.destroy({ children: true });
    for (let i = 0; i < 4; i++) {
      const w = new Mesh3D({ geometry: wheelParts[0].g, material: wheelParts[0].m, parent: this.car });
      for (const p of wheelParts.slice(1)) w.addChild(new Mesh3D({ geometry: p.g, material: p.m }));
      this.wheels.push(w);
    }
    each(this.car, (m) => m.enablePass(REFLECT));

    // ---- пішоходи: один скелет і одна геометрія, 100 матеріалів з різним одягом
    const pal = { skin: [0xe8b796, 0xd29b76, 0xf0c9a8], shirt: [0xc9503f, 0x3f6fa8, 0xe6dccb, 0x3d5a45, 0xd9a13b, 0x6b4a7a, 0x2f3238, 0x8fb3c9], pants: [0x2a3344, 0x3b3a3a, 0x7b6a53, 0x4b5b70], hair: [0x2a1c14, 0x5a3a22, 0x15130f, 0x9a7440] };
    for (let i = 0; i < pedCount; i++) {
      const model = new Model3D({
        source: ped, autoUpdate: false, parent: v.root,
        materials: () => {
          const m = new Material3D({ roughness: 0.85, extraBits: [outfitBit, sunVisBit] });
          const c = (a: number[], k: number) => linear(a[(i * k + (i >> 2)) % a.length]);
          Object.assign(m.data, { skin: c(pal.skin, 1), shirt: c(pal.shirt, 3), pants: c(pal.pants, 7), hair: c(pal.hair, 5), sunVis: 1 });
          return m;
        },
      });
      model.scale.set(0.94 + ((i * 37) % 13) / 100);
      each(model, (m) => { if (i % 2 === 0 || pedCount <= 50) m.enablePass(REFLECT); });
      const hi = model.getChildByLabel('ped_hi', true)!, lo = model.getChildByLabel('ped_lo', true)!;
      this.peds.push({ model, hi, lo, materials: model.materials as Material3D[], time: i * 0.37, walking: false, lodLow: null });
    }
    const blobGeo = new PlaneGeometry({ width: 1, height: 1 }), blobMat = new FlatMaterial({ baseColorTexture: blobTexture(), alphaMode: 'blend' });
    for (let i = 0; i < pedCount; i++) this.blobs.push(new Mesh3D({ geometry: blobGeo, material: blobMat, castShadow: false, rotation: { x: -Math.PI / 2, y: 0, z: 0 }, parent: v.root }));

    const crateGeo = new CubeGeometry({ width: 0.8, height: 0.8, depth: 0.8 }), crateMat = new Material3D({ baseColor: 0xa8783f, roughness: 0.8 });
    for (let i = 0; i < crateCount; i++) { const m = new Mesh3D({ geometry: crateGeo, material: crateMat, parent: v.root }); m.enablePass(REFLECT); this.crates.push(m); }
    this.applyPasses();
  }

  private applyPasses(): void {
    const q = this.quality;
    this.view.passes = [
      ...(q.reflections ? [new SkyPass(this.mirror), new MeshPass({ name: REFLECT, camera: this.mirror, level: 'color' })] : []),
      ...(q.bloom ? [this.bloom] : []),
    ];
    this.sun.castShadow = q.shadows;
    this.view.resolution = q.resolution === 1 ? 'inherit' : this.app.renderer.resolution * q.resolution;
    this.road.data.mirrorOn = q.reflections ? 1 : 0;
  }

  setQuality(q: Partial<QualitySettings>): void { Object.assign(this.quality, q); this.applyPasses(); }

  render(s: FrameState): void {
    const cam = this.view.camera, { eye, target } = s.camera;
    this.frame++;
    cam.position.set(eye.x, eye.y, eye.z);
    cam.fov = s.camera.fov;
    cam.lookAt(target);
    this.poseMirror(eye, target);

    const car = this.car, h = VEHICLE.rideHeight;
    car.quaternion.set(s.car.q.x, s.car.q.y, s.car.q.z, s.car.q.w);
    // модель стоїть на нулі дороги, фізика рахує від середини кузова
    const up = { x: 2 * (s.car.q.x * s.car.q.y - s.car.q.w * s.car.q.z), y: 1 - 2 * (s.car.q.x ** 2 + s.car.q.z ** 2), z: 2 * (s.car.q.y * s.car.q.z + s.car.q.w * s.car.q.x) };
    car.position.set(s.car.p.x - up.x * h, s.car.p.y - up.y * h, s.car.p.z - up.z * h);
    s.wheels.forEach((w, i) => { const m = this.wheels[i]; m.position.set(w.p.x, w.p.y + h, w.p.z); m.quaternion.set(w.q.x, w.q.y, w.q.z, w.q.w); });
    for (const m of this.carMaterials) m.data.sunVis = s.carSun;
    if (this.tail?.emissive) this.tail.emissive.strength = s.braking ? 6 : 0.9;
    const yaw = Math.atan2(2 * (s.car.q.x * s.car.q.z + s.car.q.w * s.car.q.y), 1 - 2 * (s.car.q.x ** 2 + s.car.q.y ** 2));
    const spot = [s.car.p.x, s.car.p.z, Math.sin(yaw), Math.cos(yaw)];
    for (const m of this.statics) m.data.carSpot = spot;

    s.crates.forEach((p, i) => setPose(this.crates[i], p));
    s.peds.forEach((p, i) => this.updatePed(i, p, eye, s.dt));
    for (const l of this.lods) l.update(eye, this.quality.lod);

    this.speed.text = `${Math.round(s.speedKmh)} км/год`;
    this.debugText.visible = this.debugBack.visible = s.debug !== null;
    if (s.debug) {
      const text = s.debug.join('\n');
      if (this.debugText.text !== text) { this.debugText.text = text; this.debugBack.clear().roundRect(10, 10, this.debugText.width + 20, this.debugText.height + 16, 8).fill({ color: 0x000000, alpha: 0.6 }); }
    }
    this.app.render();
  }

  private updatePed(i: number, p: PedView, eye: Vec3, dt: number): void {
    const o = this.peds[i], d = Math.hypot(p.x - eye.x, p.z - eye.z), player = o.model.player!;
    o.model.position.set(p.x, p.y, p.z);
    o.model.rotation.set(0, p.yaw, 0);
    const blob = this.blobs[i];
    blob.position.set(p.x, p.y + 0.012, p.z);
    blob.visible = d < 60;
    const low = this.quality.lod && d > (o.lodLow ? 23 : 25);
    if (low !== o.lodLow) { o.lodLow = low; o.hi.visible = !low; o.lo.visible = low; }
    const walking = p.speed > 0;
    if (walking !== o.walking || this.frame === 1) { o.walking = walking; player.stop(); const st = player.play(walking ? 'walk' : 'idle'); st.time = o.time % st.animation.duration; }
    // далеких людей анімуємо рідше: через кадр або раз на чотири кадри
    o.time += dt * (walking ? p.speed / 1.35 : 1);
    const every = d < 25 ? 1 : d < 60 ? 2 : 4;
    if ((this.frame + i) % every === 0) { const st = player.getState(walking ? 'walk' : 'idle'); st.time = o.time % st.animation.duration; player.update({ deltaMS: 0, deltaTime: 0 } as Parameters<typeof player.update>[0]); }
    for (const m of o.materials) if (m.data.sunVis !== p.sun) m.data.sunVis = p.sun;
  }

  /** Друга камера стоїть під дорогою, як відбиття в дзеркалі */
  private poseMirror(eye: Vec3, target: Vec3): void {
    if (!this.quality.reflections) return;
    const cam = this.view.camera, m = this.mirror, { x, y, width, height } = cam.viewport;
    m.position.set(eye.x, -eye.y, eye.z);
    m.fov = cam.fov;
    m.viewport.set(x, 1 - y - height, width, height);
    m.lookAt({ x: target.x, y: -target.y, z: target.z });
    this.mirrorPlane.applyMatrix4(this.inv.getInverse(m.getGlobalTransform(this.world)), this.clip);
  }

  stats(): RenderStats {
    const snap = this.debugger.capture(), r = this.app.renderer;
    const byPass: Record<string, number> = {};
    for (const b of snap?.batches ?? []) for (const p of b.passes) byPass[p.name] = (byPass[p.name] ?? 0) + p.draws.length;
    return {
      backend: r.type === RendererType.WEBGPU ? 'WebGPU' : 'WebGL2', drawCalls: snap?.summary.drawCallCount ?? 0, byPass,
      meshes: snap?.summary.meshCount ?? 0, instances: snap?.summary.drawnInstanceCount ?? null, width: this.app.canvas.width, height: this.app.canvas.height,
    };
  }
}

function* meshes(root: Container3D): Generator<Mesh3D> {
  if (root instanceof Mesh3D) yield root;
  for (const c of root.children) yield* meshes(c as Container3D);
}

function setPose(m: Container3D, p: Pose): void { m.position.set(p.p.x, p.p.y, p.p.z); m.quaternion.set(p.q.x, p.q.y, p.q.z, p.q.w); }

function linear(hex: number): number[] {
  return [16, 8, 0].map((s) => { const c = ((hex >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).concat(1);
}

/** М'яка темна пляма під ногами */
function blobTexture(): Texture {
  const n = 32, px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - 15.5, y - 15.5) / 15.5; px[(y * n + x) * 4 + 3] = 150 * Math.max(0, 1 - d) ** 1.4; }
  return new Texture({ source: new BufferImageSource({ resource: px, width: n, height: n, format: 'rgba8unorm' }) });
}
