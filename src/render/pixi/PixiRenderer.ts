import { BackgroundPass, Camera3D, Container3D, DirectionalLight, Material3D, Matrix4, Mesh3D, MeshPass, Model3D, Pass3D, Plane, View3D } from '@pixi/3d';
import type { BaseMaterial3D, Geometry3D, PassContext, RenderGraph, Scene3DSource, ShaderBit } from '@pixi/3d';
import { BloomEffect, RenderGraphDebugger } from '@pixi/3d/extras';
import { Application, Assets, BufferImageSource, RendererType, RenderTexture, Texture } from 'pixi.js';
import { Terrain } from '../../core/terrain.ts';
import type { Level, Vec3 } from '../../core/types.ts';
import type { FrameState, GameRenderer, QualitySettings, RenderStats } from '../api.ts';
import { bakedBit, clothesBit, poseBit, probeBit, trafficBit, wetBit } from './bits.ts';
import { CarView } from './CarView.ts';
import { FarCity } from './farCity.ts';
import { Hud } from './Hud.ts';
import { Particles } from './Particles.ts';
import { createSky } from './sky.ts';
import { PeopleView } from './PeopleView.ts';
import { TrafficView } from './TrafficView.ts';

const BASE = `${import.meta.env.BASE_URL}city/`;
const REFLECT = 'reflect';
const FOG = { type: 'exp2' as const, color: 0xd9a883, density: 0.003 };
/** Блиск мокрої дороги: 1 = дзеркало. Скільки калюж, задає puddleBias: 0 = 40% дороги, -0.107 = 20% */
const SHINE = 0.6;
const SUN = { color: 0xffb072, intensity: 5.2 };
/** Відстані деталізації, м */
const NEAR_CELL = 85, TREE_LOD = [30, 85], PROP_FAR = 140;
type Mat = NonNullable<ConstructorParameters<typeof Material3D>[0]>;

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
  private readonly dist: (eye: Vec3) => number; private readonly edges: number[]; private readonly apply: (level: number) => void;
  constructor(dist: (eye: Vec3) => number, edges: number[], apply: (level: number) => void) { this.dist = dist; this.edges = edges; this.apply = apply; }
  update(eye: Vec3, enabled: boolean): void {
    const d = this.dist(eye);
    let l = 0;
    if (enabled) while (l < this.edges.length && d > this.edges[l] * (l < this.level ? 0.92 : 1.0)) l++;
    if (l !== this.level) this.apply((this.level = l));
  }
}

export class PixiRenderer implements GameRenderer {
  private readonly app: Application;
  private readonly view: View3D;
  private readonly mirror: Camera3D;
  private readonly feed: RenderTexture;
  private readonly sun = new DirectionalLight({ ...SUN, castShadow: true });
  private readonly bloom = new BloomEffect({ intensity: 0.5, radius: 0.6, threshold: 1.15 });
  private readonly debugger: RenderGraphDebugger;
  private readonly quality: QualitySettings = { reflections: true, bloom: true, shadows: true, lod: true, resolution: 1 };
  private readonly statics: Material3D[] = [];
  private readonly wet: Material3D[] = [];
  private readonly lods: Lod[] = [];
  private car!: CarView;
  private traffic!: TrafficView; private people!: PeopleView;
  /** Лампи світлофорів: сигнал, червона, жовта, зелена */
  private readonly signals: { sig: number; lamps: Mesh3D[]; near: boolean }[] = [];
  private particles!: Particles;
  private land!: Terrain;
  private last: Vec3 | null = null;
  private readonly mirrorPlane = new Plane();
  private readonly clip = new Plane();
  private readonly world = new Matrix4();
  private readonly inv = new Matrix4();
  private readonly turn = new Matrix4();
  private readonly hud: Hud;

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
    this.view = new View3D({ autoResize: true, width, height, toneMapping: 'aces', exposure: 1.12, shadowQuality: 'high', shadowFilter: 'pcf', fog: FOG });
    this.view.camera.near = 0.12;
    this.view.camera.far = 1200;
    // rgba16float: у дзеркало потрапляє лінійне світло без кривої тонів, тож вона не застосується двічі
    this.feed = RenderTexture.create({ width, height, resolution: 0.5, format: 'rgba16float', dynamic: true });
    this.mirror = new Camera3D({ renderTexture: this.feed, clippingPlane: this.clip, near: 0.12, far: 1200, parent: this.view.root });
    this.hud = new Hud();
    app.stage.addChild(this.view, this.hud);
    app.renderer.on('resize', () => this.layout());
    this.layout();
    this.debugger = new RenderGraphDebugger({ view: this.view });
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    this.feed.resize(width, height, 0.5);
    this.hud.layout(width, height);
  }

  async load(level: Level, seesSun: (p: Vec3) => boolean): Promise<void> {
    const T = (name: string, data: object) => Assets.load({ src: `${BASE}${name}.webp`, data } as never) as unknown as Promise<Texture>;
    const srgb = (name: string) => T(name, { format: 'rgba8unorm-srgb', autoGenerateMipmaps: true });
    const tile = (name: string) => T(name, { addressMode: 'repeat', autoGenerateMipmaps: true, maxAnisotropy: 8 });
    const atlas = (name: string) => T(name, { autoGenerateMipmaps: true, maxAnisotropy: 4 });
    const M = (name: string) => Assets.load<Scene3DSource>(`${BASE}${name}.glb`);
    const [lightG, sunG, lightB, sunB, asphalt, asphaltN, puddles, paving, pavingN, grass, plaster, roof, windows, windowsE, windowsR, foliage, lace, bark, ground, city, props, car, traffic, people, probeBytes] = await Promise.all([
      srgb('light_G'), srgb('sun_G'), srgb('light_B'), srgb('sun_B'), tile('asphalt'), tile('asphalt_n'), tile('puddles'), tile('paving'), tile('paving_n'), tile('grass'), tile('plaster'), tile('roof'),
      atlas('windows'), atlas('windows_e'), atlas('windows_r'), atlas('foliage'), atlas('lace'), tile('bark'), M('ground'), M('city'), M('props'), M('car'), M('traffic'), M('people'), fetch(`${BASE}probe.bin`).then((r) => r.arrayBuffer()),
    ]);
    const v = this.view;
    this.hud.attribution = level.attribution;
    const land = (this.land = new Terrain(level.terrain));
    v.environment = v.background = createSky(level.toSun, 512);
    const [sx, sy, sz] = level.toSun;
    this.sun.position.set(sx * 100, sy * 100, sz * 100);
    v.root.addChild(this.sun);
    this.sun.lookAt({ x: 0, y: 0, z: 0 });
    this.sun.shadow.cascades = 2;
    this.sun.shadow.maxDistance = 45;

    // ---- нерухоме місто із запеченим світлом: G = земля, B = будинки
    const baked = (map: 'G' | 'B', o: Mat, wet?: { wetness: number; puddleBias: number; shine: number }, look: { bright?: number; sky?: number } = {}) => {
      const m = new Material3D({
        metallic: 0, roughness: 0.85, vertexColors: true, ...o, extraBits: wet ? [bakedBit, wetBit] : [bakedBit],
        textures: { bakedLight: { texture: map === 'G' ? lightG : lightB, uvSet: 1 }, bakedSun: { texture: map === 'G' ? sunG : sunB, uvSet: 1 }, ...(wet ? { puddles, mirror: this.feed } : {}) },
      } as Mat);
      Object.assign(m.data, { bakedScale: level.lightScale * (look.bright ?? 1), sky: look.sky ?? 0, carSpot: [0, 9999, 0, 1], carGround: 0, ...(wet ? { ...wet, mirrorOn: 1, mirrorPlane: [0, 1, 0, 0] } : {}) });
      this.statics.push(m);
      if (wet) this.wet.push(m);
      return m;
    };
    const materials: Record<string, Material3D> = {
      road: baked('G', { baseColorTexture: asphalt, normalTexture: asphaltN, normalScale: 0.7 }, { wetness: 1, puddleBias: -0.107, shine: SHINE }),
      plaza: baked('G', { baseColorTexture: paving, normalTexture: pavingN, normalScale: 0.8 }, { wetness: 0.85, puddleBias: -0.13, shine: SHINE }),
      walk: baked('G', { baseColorTexture: asphalt, baseColor: 0xffffff, normalTexture: asphaltN, normalScale: 0.5 }, { wetness: 0.8, puddleBias: -0.135, shine: SHINE }),
      water: baked('G', { baseColor: 0x39433f, roughness: 0.05 }, { wetness: 1, puddleBias: 1, shine: 1 }),
      grass: baked('G', { baseColorTexture: grass, roughness: 1, specular: { factor: 0.3 } }, undefined, { bright: 1.7 }),
      kerb: baked('G', { roughness: 0.5 }),
      marking: baked('G', { baseColor: 0xcfcfc8, roughness: 0.35 }),
      foliage: baked('G', { baseColorTexture: foliage, alphaMode: 'mask', alphaCutoff: 0.4, roughness: 1, specular: { factor: 0 } }, undefined, { bright: 1.5 }),
      plaster: baked('B', { baseColorTexture: plaster }),
      roof: baked('B', { baseColorTexture: roof, roughness: 0.45, metallic: 0.05 }, undefined, { sky: 0.7 }),
      glass: baked('B', { baseColorTexture: windows, metallicRoughnessTexture: windowsR, roughness: 1, metallic: 1, ior: 2.1, emissive: { texture: windowsE, color: 0xffffff, strength: 2.1 } }, undefined, { sky: 1.3 }),
      lace: baked('B', { baseColorTexture: lace, alphaMode: 'mask', alphaCutoff: 0.45, roughness: 0.7 }),
    };
    new Model3D({ source: ground, materials, castShadow: false, parent: v.root });
    const town = new Model3D({ source: city, materials, castShadow: false, parent: v.root });
    const cells = new Map<string, { near: Mesh3D[]; far: Mesh3D[] }>();
    for (const m of meshes(town)) {
      let n: Container3D | null = m, name = '';
      while (n && !(name = /^(-?\d+_-?\d+_(hi|lo)|altanka|beds)$/.exec(n.label ?? '')?.[1] ?? '')) n = n.parent as Container3D | null;
      if (!name) continue;
      if (name === 'altanka') { m.enablePass(REFLECT); continue; }
      if (name === 'beds') continue;
      const key = name.slice(0, -3), c = cells.get(key) ?? { near: [], far: [] };
      cells.set(key, c);
      if (name.endsWith('hi')) c.near.push(m); else c.far.push(m);
    }
    const far = new FarCity(new Map([...cells].map(([k, c]) => [k, c.far])), v.root, REFLECT);
    for (const [key, c] of cells) {
      if (!c.near.length) continue;
      const [i, j] = key.split('_').map(Number), s = level.cell, x0 = i * s, z0 = -(j + 1) * s, clampTo = (q: number, a: number) => Math.min(a + s, Math.max(a, q));
      this.lods.push(new Lod((e) => Math.hypot(e.x - clampTo(e.x, x0), e.z - clampTo(e.z, z0)), [NEAR_CELL], (l) => {
        for (const m of c.near) m.visible = l === 0;
        far.show(key, l > 0);
      }));
    }

    // ---- рухоме й дрібне: світло з проби
    const probe = new Texture({ source: new BufferImageSource({ resource: new Uint8Array(probeBytes), width: level.probe.w, height: level.probe.h, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) });
    const [vx0, vz0, vx1, vz1] = level.view;
    // висота землі для шейдера: світло ліхтарів слабшає з висотою над землею, а не над рівнем Альтанки. 8 біт на перепад до 25 м = 10 см
    const hw = 206, hh = 168, low = Math.min(...level.terrain.y), span = Math.max(...level.terrain.y) - low, px = new Uint8Array(hw * hh * 4);
    for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) px[(j * hw + i) * 4] = Math.round(((land.height(vx0 + ((i + 0.5) / hw) * (vx1 - vx0), vz0 + ((j + 0.5) / hh) * (vz1 - vz0)) - low) / span) * 255);
    const relief = new Texture({ source: new BufferImageSource({ resource: px, width: hw, height: hh, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) });
    const lit = (o: Mat, p: { probeSun?: number; sunVis?: number; leaf?: number } = {}, bits: ShaderBit[] = []) => {
      const m = new Material3D({ ...o, extraBits: [probeBit, ...bits], textures: { probe, relief } } as Mat);
      Object.assign(m.data, { probeBox: [vx0, vz0, 1 / (vx1 - vx0), 1 / (vz1 - vz0)], toSun: [sx, sy, sz, 0], reliefBox: [low, span, 0, 0], probeScale: level.probe.scale * 1.6, probeSun: 1, sunVis: 1, leaf: 0, ...p });
      return m;
    };
    const leafMat = (sunVis: number) => lit({ baseColorTexture: foliage, vertexColors: true, alphaMode: 'mask', alphaCutoff: 0.4, roughness: 1, specular: { factor: 0 } }, { probeSun: 0, sunVis, leaf: 1.3 });
    const leafSun = leafMat(1), leafShade = leafMat(0.04);
    const small: Record<string, BaseMaterial3D> = {
      prop: lit({ baseColor: 0xffffff, vertexColors: true, roughness: 0.55, metallic: 0.1 }),
      bulb: new Material3D({ baseColor: 0xffd9a0, emissive: { color: 0xffae55, strength: 6 } }),
      bark: lit({ baseColorTexture: bark, vertexColors: true, roughness: 0.95 }),
    };
    const part = (name: string): { g: Geometry3D; m: string }[] => {
      const node = new Model3D({ source: props }).getChildByLabel(name, true);
      if (!node) throw new Error(`Немає моделі ${name}`);
      return [...meshes(node)].map((m) => ({ g: m.geometry as Geometry3D, m: m.material.label ?? '' }));
    };
    const place = (p: { g: Geometry3D; m: string }, mat: BaseMaterial3D, x: number, z: number, turn: number, s = 1) => {
      const mesh = new Mesh3D({ geometry: p.g, material: mat, castShadow: false, position: { x, y: land.height(x, z) + level.high, z }, scale: { x: s, y: s, z: s }, rotation: { x: 0, y: turn, z: 0 }, parent: v.root });
      return mesh;
    };
    const put = (name: string, x: number, z: number, turn: number, reflect = true) => {
      const list = part(name).map((p) => place(p, small[p.m], x, z, turn));
      this.lods.push(new Lod((e) => Math.hypot(e.x - x, e.z - z), [PROP_FAR], (l) => { for (const m of list) { m.visible = l === 0; } }));
      if (reflect) for (const m of list) m.enablePass(REFLECT);
    };
    for (const [x, z, a, k] of level.lamps) put(k ? 'lamp_park' : 'lamp_street', x, z, a);
    for (const [x, z, a] of level.benches) put('bench', x, z, a, false);
    for (const [x, z, a] of level.signs ?? []) put('sign', x, z, a);
    const glow = [0xff1408, 0xff8a10, 0x18ff70].map((c) => new Material3D({ baseColor: 0x000000, emissive: { color: c, strength: 5 } }));
    for (const [x, z, a, sig] of level.signals) {
      put('signal', x, z, a);
      const lamps = ['signal_r', 'signal_a', 'signal_g'].map((n, i) => { const m = place(part(n)[0], glow[i], x, z, a); m.enablePass(REFLECT); return m; }), s = { sig, lamps, near: true };
      this.signals.push(s);
      this.lods.push(new Lod((e) => Math.hypot(e.x - x, e.z - z), [PROP_FAR], (l) => { s.near = l === 0; }));
    }
    for (const [x, z] of level.bollards) put('bollard', x, z, 0, false);
    for (const [x, z, a, w] of level.barriers) for (let i = -w / 2 + 1.2; i < w / 2; i += 2.6) put('barrier', x + Math.sin(a) * i, z + Math.cos(a) * i, a);
    const kinds = ['broad0', 'broad1', 'spruce'].map((k) => [0, 1, 2].map((l) => part(`${k}_${l}`)));
    for (const [x, z, s, turn, kind] of level.trees) {
      const sunny = seesSun({ x, y: land.height(x, z) + 7 * s, z }) ? leafSun : leafShade;
      const parts = kinds[kind][0].map((p) => ({ mesh: place(p, p.m === 'leaf' ? sunny : small.bark, x, z, turn, s), name: p.m }));
      this.lods.push(new Lod((e) => Math.hypot(x - e.x, z - e.z), TREE_LOD, (l) => {
        for (const p of parts) { p.mesh.geometry = kinds[kind][l].find((q) => q.m === p.name)!.g; if (p.name === 'leaf') l < 2 ? p.mesh.enablePass(REFLECT) : p.mesh.disablePass(REFLECT); else p.mesh.visible = l < 2; }
      }));
    }

    this.car = new CarView(car, lit, v.root, REFLECT);
    this.traffic = new TrafficView(traffic, lit({ baseColor: 0xffffff, baseColorTexture: Texture.WHITE, metallic: 0, roughness: 0.5 }, {}, [trafficBit]), v.root, REFLECT);
    this.people = new PeopleView(people, lit({ baseColor: 0xffffff, baseColorTexture: Texture.WHITE, metallic: 0, roughness: 0.85 }, {}, [poseBit, clothesBit]), v.root, REFLECT);
    this.particles = new Particles(v.root, (x, z) => land.height(x, z));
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
    for (const m of this.wet) m.data.mirrorOn = q.reflections ? 1 : 0;
  }

  setQuality(q: Partial<QualitySettings>): void { Object.assign(this.quality, q); this.applyPasses(); }

  render(s: FrameState): void {
    const cam = this.view.camera, { eye, target } = s.camera;
    cam.position.set(eye.x, eye.y, eye.z);
    cam.fov = s.camera.fov;
    cam.lookAt(target);
    this.poseMirror(eye, target);

    const q = s.car.q, p = s.car.p, was = this.last ?? p, k = s.dt > 0 ? 1 / s.dt : 0;
    this.last = p;
    this.car.update(s);
    this.traffic.update(s);
    this.people.update(s.people, eye);
    this.particles.update(s.dt, eye, s.damage, s.car, { x: (p.x - was.x) * k, y: 0, z: (p.z - was.z) * k });
    const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x ** 2 + q.y ** 2)), spot = [s.car.p.x, s.car.p.z, Math.sin(yaw), Math.cos(yaw)];
    const under = this.land.height(p.x, p.z);
    for (const m of this.statics) { m.data.carSpot = spot; m.data.carGround = under; }
    for (const l of this.lods) l.update(eye, this.quality.lod);
    for (const { sig, lamps, near } of this.signals) { const l = s.signals[sig]; lamps[0].visible = near && l < 2; lamps[1].visible = near && l % 2 === 1; lamps[2].visible = near && l === 2; }
    this.hud.update(s);
    this.app.render();
  }

  /**
   * Друга камера = відбиття першої в площині дороги. Дорога не плоска, тож беремо площину, дотичну до схилу там, куди дивимось;
   * решту похибки прибирає wetBit, який знає і цю площину, і справжній нахил землі.
   */
  private poseMirror(eye: Vec3, target: Vec3): void {
    if (!this.quality.reflections) return;
    const cam = this.view.camera, m = this.mirror, { x, y, width, height } = cam.viewport, land = this.land;
    const dx = target.x - eye.x, dz = target.z - eye.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, h = (a: number, s = 0) => land.height(eye.x + fx * a - fz * s, eye.z + fz * a + fx * s);
    const gf = (h(26) - h(4)) / 22, gs = (h(12, 6) - h(12, -6)) / 12, gx = fx * gf - fz * gs, gz = fz * gf + fx * gs, k = 1 / Math.hypot(gx, 1, gz), n = { x: -gx * k, y: k, z: -gz * k };
    const mid = (h(4) + h(12) + h(26)) / 3 + 0.005 - (gf * 42) / 3, off = -(n.x * eye.x + n.y * mid + n.z * eye.z);
    const dir = (v: Vec3): Vec3 => { const d = 2 * (v.x * n.x + v.y * n.y + v.z * n.z); return { x: v.x - d * n.x, y: v.y - d * n.y, z: v.z - d * n.z }; };
    const at = (p: Vec3): Vec3 => { const d = 2 * (p.x * n.x + p.y * n.y + p.z * n.z + off); return { x: p.x - d * n.x, y: p.y - d * n.y, z: p.z - d * n.z }; };
    // «верх» дзеркальної камери = мінус відбитий верх справжньої: картинка перевернута по вертикалі, але не віддзеркалена
    const from = at(eye), up = dir({ x: 0, y: 1, z: 0 });
    m.position.set(from.x, from.y, from.z);
    m.fov = cam.fov;
    m.viewport.set(x, 1 - y - height, width, height);
    m.quaternion.setFromRotationMatrix(this.turn.lookAt(from, at(target), { x: -up.x, y: -up.y, z: -up.z }));
    // землі в дзеркалі немає, тож зріз можна опустити: інакше на увігнутому схилі зникав би низ будинків
    this.mirrorPlane.setFromNormalAndCoplanarPoint(n, { x: eye.x, y: mid - 3, z: eye.z });
    this.mirrorPlane.applyMatrix4(this.inv.getInverse(m.getGlobalTransform(this.world)), this.clip);
    for (const w of this.wet) w.data.mirrorPlane = [n.x, n.y, n.z, off];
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
