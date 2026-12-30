import { BackgroundPass, Camera3D, Container3D, DirectionalLight, Geometry3D, Material3D, Matrix4, Mesh3D, MeshPass, Model3D, Pass3D, Plane, View3D } from '@pixi/3d';
import type { BaseMaterial3D, PassContext, RenderGraph, Scene3DSource, ShaderBit } from '@pixi/3d';
import { BloomEffect, RenderGraphDebugger, SsaoEffect } from '@pixi/3d/extras';
import { Application, Assets, BufferImageSource, DOMAdapter, RendererType, RenderTexture, Texture } from 'pixi.js';
import { EFFECTS } from '../../config/effects.ts';
import { QUALITY } from '../../config/quality.ts';
import { STREAM } from '../../config/stream.ts';
import { fetchPacked } from '../../core/packed.ts';
import { progress } from '../../core/progress.ts';
import { Terrain } from '../../core/terrain.ts';
import type { Level, MiniMapData, Vec3 } from '../../core/types.ts';
import type { FrameState, GameRenderer, QualitySettings, RenderStats } from '../api.ts';
import { bakedBit, clothesBit, poseBit, probeBit, trafficBit, wetBit } from './bits.ts';
import { BandView } from './BandView.ts';
import { CarView } from './CarView.ts';
import { drawFirst, FarCity } from './farCity.ts';
import type { FarPart } from './farCity.ts';
import { flagBit, Flags } from './flag.ts';
import { fallBit, filmBit, poolBit, Spray, thick } from './fountain.ts';
import { Hud } from './Hud.ts';
import { Particles } from './Particles.ts';
import { SpeedBlur } from './SpeedBlur.ts';
import { createSky } from './sky.ts';
import { PeopleView } from './PeopleView.ts';
import { bladeBit, flutterBit, leafToneBit, paintBit, roadBit, swayBit, wallBit } from './surface.ts';
import { Lawn } from './Lawn.ts';
import { RoadMarks } from './RoadMarks.ts';
import { trafficPlates } from './carSkin.ts';
import { flowMap, ripples, riverBit } from './river.ts';
import { DRAW, Scatter } from './Scatter.ts';
import type { Kind } from './Scatter.ts';
import { ParkedView } from './ParkedView.ts';
import { lacquer, passBit, TrafficView } from './TrafficView.ts';
import { createWires, poleGeometry } from './Wires.ts';

const BASE = `${import.meta.env.BASE_URL}city/`;
const REFLECT = 'reflect';
const FOG = { type: 'exp2' as const, color: 0xd9a883, density: 0.003 };
/** Блиск мокрої дороги: 1 = дзеркало. Скільки калюж, задає puddleBias: 0 = 40% дороги, -0.107 = 20%, PUDDLES = де-не-де */
const SHINE = 0.6, PUDDLES = -0.32;
const SUN = { color: 0xffb072, intensity: 5.2 };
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
  /** detail: множник меж від налаштувань якості */
  update(eye: Vec3, detail: number): void {
    const d = this.dist(eye);
    let l = 0;
    while (l < this.edges.length && d > this.edges[l] * detail * (l < this.level ? 0.92 : 1.0)) l++;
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
  private readonly occlusion = (({ fade, ...o }) => new SsaoEffect({ ...o, fadeDistance: fade, resolution: 1 }))(EFFECTS.occlusion);
  private readonly speedBlur = new SpeedBlur(); private blurOn = true;
  private readonly debugger: RenderGraphDebugger;
  private readonly quality: QualitySettings = { ...QUALITY[0].set };
  private readonly statics = new Set<Material3D>();
  private readonly wet = new Set<Material3D>();
  /** Вода річок і фонтана: їй щокадру потрібен час */
  private readonly flowing = new Set<Material3D>();
  private pool: ShaderBit | null = null; private film: ShaderBit | null = null; private readonly sprays: Spray[] = []; private flow = 0;
  private readonly tiles = new Map<string, TileView>();
  /** Спільні текстури міста */
  private readonly look: Record<string, Texture> = {};
  private level!: Level;
  private far!: FarCity;
  /** Розкладає дерева, ліхтарі та лампи світлофорів довкола камери */
  private scatter: (eye: Vec3, signals: readonly number[]) => void = () => {};
  private band: BandView | null = null; private flags: Flags | null = null;
  private marks: RoadMarks | null = null; private lawn!: Lawn;
  /** Висота землі для шейдера: де низ стіни. x0, z0, 1/розмір; найнижче й перепад */
  private landBox = [0, 0, 1, 0]; private landHigh = [0, 0, 0, 0];
  private scatterAt: { x: number; z: number } | null = null; private lampsWere = '';
  private car!: CarView;
  private traffic!: TrafficView; private parked!: ParkedView; private people!: PeopleView;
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
    // моделі міста стиснуті: завантажувач рушія бере їх через цей fetch
    const dom = DOMAdapter.get();
    DOMAdapter.set({ ...dom, fetch: (url, options) => (typeof url === 'string' && url.includes(BASE) && url.endsWith('.glb') ? fetchPacked(url) : dom.fetch(url, options)) });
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
    this.view.eventMode = 'none';   // гра не вибирає предмети мишкою, тож рушій не шукає їх під курсором
    app.stage.addChild(this.view, this.hud);
    app.renderer.on('resize', () => this.layout());
    this.layout();
    this.debugger = new RenderGraphDebugger({ view: this.view });
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    this.feed.resize(width, height, this.quality.mirror || 0.1);
    this.hud.layout(width, height);
  }

  private readonly tile: (name: string) => Promise<Texture> = (name) => this.texture(name, { addressMode: 'repeat', autoGenerateMipmaps: true, maxAnisotropy: 8 });
  private async texture(name: string, data: object): Promise<Texture> {
    const t = (await Assets.load({ src: `${BASE}${name}.webp`, data } as never)) as unknown as Texture;
    progress.file(`${name}.webp`);
    return t;
  }
  private readonly srgb = (name: string) => this.texture(name, { format: 'rgba8unorm-srgb', autoGenerateMipmaps: true });

  /** Матеріали нерухомого міста із запеченим світлом. Земля й будинки блоку беруть світло з однієї картинки. */
  private baked(light: Texture, sun: Texture): Record<string, Material3D> {
    const t = this.look, scale = this.level.lightScale;
    const make = (o: Mat, wet?: { wetness: number; puddleBias: number; shine: number }, look: { bright?: number; sky?: number } = {}, moving?: ShaderBit, skin?: { bit: ShaderBit; textures?: Record<string, Texture>; data?: object }) => {
      const m = new Material3D({
        metallic: 0, roughness: 0.85, vertexColors: true, ...o, extraBits: [bakedBit, ...(skin ? [skin.bit] : []), ...(wet ? [wetBit] : []), ...(moving ? [moving] : [])],
        textures: { bakedLight: { texture: light, uvSet: 1 }, bakedSun: { texture: sun, uvSet: 1 }, ...(wet ? { puddles: t.puddles, mirror: this.feed } : {}), ...(moving === riverBit ? { flowMap: t.flow, ripples: t.ripples } : {}), ...skin?.textures },
      } as Mat);
      Object.assign(m.data, { bakedScale: scale * (look.bright ?? 1), sky: look.sky ?? 0, carSpot: [0, 9999, 0, 1], carGround: 0, ...(wet ? { ...wet, mirrorOn: this.quality.mirror ? 1 : 0, mirrorPlane: [0, 1, 0, 0] } : {}), ...skin?.data });
      this.statics.add(m);
      if (wet) this.wet.add(m);
      if (moving) { m.data.flow = this.flow; if (moving === riverBit) m.data.flowBox = [this.level.probe.x0, this.level.probe.z0, 1 / this.level.probe.size, 0]; this.flowing.add(m); }
      return m;
    };
    return {
      road: make({ baseColorTexture: t.asphalt, normalTexture: t.asphalt_n, normalScale: 0.7 }, { wetness: 1, puddleBias: PUDDLES, shine: SHINE }, {}, undefined, { bit: roadBit, textures: { wear: t.wear } }),
      plaza: make({ baseColorTexture: t.paving, normalTexture: t.paving_n, normalScale: 0.8 }, { wetness: 0.85, puddleBias: PUDDLES, shine: SHINE }),
      walk: make({ baseColorTexture: t.asphalt, normalTexture: t.asphalt_n, normalScale: 0.5 }, { wetness: 0.8, puddleBias: PUDDLES, shine: SHINE }),
      water: make({ baseColor: 0x39433f, roughness: 0.05 }, { wetness: 1, puddleBias: 1, shine: 1 }, {}, riverBit),
      ...(this.pool ? {
        pool: make({ baseColor: 0x39433f, roughness: 0.05 }, { wetness: 1, puddleBias: 1, shine: 1 }, {}, this.pool),
        fall: make({ alphaMode: 'blend', roughness: 0.2, doubleSided: true }, undefined, { sky: 1, bright: 1.3 }, fallBit),
      } : {}),
      ...(this.film ? { film: make({ roughness: 0.14 }, { wetness: 1, puddleBias: 1, shine: 0.55 }, {}, this.film) } : {}),
      grass: make({ baseColorTexture: t.grass, roughness: 1, specular: { factor: 0.3 } }, undefined, { bright: 1.7 }),
      land: make({ baseColorTexture: t.far, roughness: 1, specular: { factor: 0.2 } }, undefined, { bright: 1.2 }),
      kerb: make({ roughness: 0.5 }),
      tile: make({ baseColorTexture: t.tiles, roughness: 0.35 }),   // кахель підземного переходу
      lamp: make({ baseColor: 0x000000, emissive: { color: 0xffdca8, strength: 3.2 } }),
      marking: make({ baseColor: 0xcfcfc8, roughness: 0.35 }, undefined, {}, undefined, { bit: paintBit, textures: { wear: t.wear } }),
      foliage: make({ baseColorTexture: t.foliage, alphaMode: 'mask', alphaCutoff: 0.4, roughness: 1, specular: { factor: 0 } }, undefined, { bright: 1.5 }),
      plaster: make({ baseColorTexture: t.plaster }, undefined, {}, undefined, { bit: wallBit, textures: { bumps: t.plaster_n, streaks: t.puddles, ground: t.relief }, data: { landBox: this.landBox, landHigh: this.landHigh } }),
      blade: make({ baseColorTexture: t.grass, roughness: 1, specular: { factor: 0.3 }, doubleSided: true }, undefined, { bright: 1.7 }, undefined, { bit: bladeBit, data: { lawn: [0, 0, 0, 0] } }),
      roof: make({ baseColorTexture: t.roof, roughness: 0.45, metallic: 0.05 }, undefined, { sky: 0.7 }),
      bronze: make({ roughness: 0.48, metallic: 0.5 }, undefined, { sky: 0.4, bright: 0.9 }),   // потемніла бронза пам'ятників
      gold: make({ roughness: 0.28, metallic: 0.55 }, undefined, { sky: 2.2, bright: 1.6 }),
      glass: make({ baseColorTexture: t.windows, metallicRoughnessTexture: t.windows_r, roughness: 1, metallic: 1, ior: 2.1, emissive: { texture: t.windows_e, color: 0xffffff, strength: 2.1 } }, undefined, { sky: 1.3 }),
      lace: make({ baseColorTexture: t.lace, alphaMode: 'mask', alphaCutoff: 0.45, roughness: 0.7 }),
    };
  }

  onMenu(pick: (i: number, dir: number) => void, hover: (i: number) => void): void { this.hud.menu.onPick = pick; this.hud.menu.onHover = hover; }

  async load(level: Level, map: MiniMapData): Promise<void> {
    this.level = level;
    if (level.fountain) this.pool = poolBit(level.fountain);
    if (level.splash) this.film = filmBit(level.splash);
    const atlas = (name: string) => this.texture(name, { autoGenerateMipmaps: true, maxAnisotropy: 4 });
    const M = (name: string) => Assets.load<Scene3DSource>(`${BASE}${name}.glb`);
    const repeat = ['asphalt', 'asphalt_n', 'puddles', 'paving', 'paving_n', 'grass', 'plaster', 'roof', 'bark', 'wear', 'plaster_n'], single = ['windows', 'windows_e', 'windows_r', 'foliage', 'lace', 'far'];
    const [light, sun, base, props, car, traffic, people, probeBytes, flowBytes, ...maps] = await Promise.all([
      this.srgb('base_light'), this.srgb('base_sun'), M('base'), M('props'), M('car'), M('traffic'), M('people'), fetchPacked(`${BASE}probe.bin`).then((r) => r.arrayBuffer()), fetchPacked(`${BASE}flow.bin`).then((r) => r.arrayBuffer()), ...repeat.map((n) => this.tile(n)), ...single.map(atlas),
    ]);
    [...repeat, ...single].forEach((n, i) => { this.look[n] = maps[i]; });
    this.look.flow = flowMap(flowBytes); this.look.ripples = ripples(); this.look.tiles = tiles();
    const v = this.view;
    this.hud.setup(level, map);
    this.layout();
    const land = (this.land = new Terrain(level.terrain));
    v.environment = v.background = createSky(level.toSun, 512);
    const [sx, sy, sz] = level.toSun;
    this.sun.position.set(sx * 100, sy * 100, sz * 100);
    v.root.addChild(this.sun);
    this.sun.lookAt({ x: 0, y: 0, z: 0 });

    const { x0: bx, z0: bz, size } = level.probe;
    // висота землі для шейдера: світло ліхтарів слабшає з висотою над землею, а не над рівнем Альтанки. 8 біт на перепад до 40 м = 16 см
    const N = 512, low = Math.min(...level.terrain.y), span = Math.max(...level.terrain.y) - low, px = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = bx + ((i + 0.5) / N) * size, z = bz + ((j + 0.5) / N) * size, k = (j * N + i) * 4; px[k] = Math.round(((land.street(x, z) - low) / span) * 255); px[k + 1] = [-3, 0, 3].some((a) => [-3, 0, 3].some((b) => land.below(x + a, z + b, -Infinity))) ? 255 : 0; }   // g: під цим місцем є перехід
    const relief = this.look.relief = new Texture({ source: new BufferImageSource({ resource: px, width: N, height: N, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) });
    this.landBox = [bx, bz, 1 / size, 0]; this.landHigh = [low, span, 0, 0];

    // ---- спрощене місто: видно завжди, крім місць, де є докладні блоки
    const parts: FarPart[] = [], [vx0, vz0, vx1, vz1] = level.view, s = level.cell, t = level.tile;
    for (const m of meshes(new Model3D({ source: base }))) {
      const name = label(m, /^(-?\d+_-?\d+_lo|g\d+_\d+|river)$/);
      if (!name) continue;
      const [i, j] = name.replace('g', '').split('_').map(Number);
      if (name === 'river') parts.push({ key: name, box: [vx0, vz0, vx1, vz1], mesh: m, mirror: false });
      else if (name[0] === 'g') parts.push({ key: name, box: [vx0 + i * t, vz1 - (j + 1) * t, vx0 + (i + 1) * t, vz1 - j * t], mesh: m, mirror: false });
      else parts.push({ key: name.slice(0, -3), box: [i * s, -(j + 1) * s, (i + 1) * s, -j * s], mesh: m, mirror: true });
    }
    this.far = new FarCity(parts, this.baked(light, sun), v.root, REFLECT, STREAM.farCity, STREAM.farMirror);

    // ---- рухоме й дрібне: світло з проби
    const probe = new Texture({ source: new BufferImageSource({ resource: new Uint8Array(probeBytes), width: level.probe.w, height: level.probe.h, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha' }) });
    const lit = (o: Mat, p: { probeSun?: number; sunVis?: number; leaf?: number } = {}, bits: ShaderBit[] = [], more: Record<string, Texture> = {}) => {
      const m = new Material3D({ ...o, extraBits: [probeBit, ...bits], textures: { probe, relief, ...more } } as Mat);
      Object.assign(m.data, { probeBox: [bx, bz, 1 / size, 1 / size], toSun: [sx, sy, sz, 0], reliefBox: [low, span, 0, 0], probeScale: level.probe.scale * 1.6, probeSun: 1, sunVis: 1, leaf: 0, ...p });
      return m;
    };
    const leafMat = (sunVis: number) => lit({ baseColorTexture: this.look.foliage, vertexColors: true, alphaMode: 'mask', alphaCutoff: 0.4, roughness: 1, specular: { factor: 0 } }, { probeSun: 0, sunVis, leaf: 1.3 }, [swayBit, flutterBit, leafToneBit]);
    const leaves = [leafMat(0.04), leafMat(1)];
    const small: Record<string, BaseMaterial3D> = {
      prop: lit({ baseColor: 0xffffff, vertexColors: true, roughness: 0.55, metallic: 0.1 }),
      bulb: new Material3D({ baseColor: 0xffd9a0, emissive: { color: 0xffae55, strength: 6 } }),
      heart: lit({ baseColor: 0xffffff, vertexColors: true, roughness: 0.25, emissive: { color: 0xff2a18, strength: 0.12 } }),
      bark: lit({ baseColorTexture: this.look.bark, vertexColors: true, roughness: 0.95 }, {}, [swayBit]),
    };
    const glow = [0xff1408, 0xff8a10, 0x18ff70].map((c) => new Material3D({ baseColor: 0x000000, emissive: { color: c, strength: 5 } }));
    const stock = new Model3D({ source: props }), part = (name: string): { g: Geometry3D; m: string }[] => {
      const node = stock.getChildByLabel(name, true);
      if (!node) throw new Error(`Немає моделі ${name}`);
      return [...meshes(node)].map((m) => ({ g: m.geometry as Geometry3D, m: m.material.label ?? '' }));
    };
    const REFL = DRAW | passBit(part('bench')[0].g, small.prop as Material3D, REFLECT);
    const high = (x: number, z: number) => land.height(x, z) + level.high;

    // дерева: вид, рівень деталізації, чи є сонце
    const wood: Kind[] = [], woodOf: number[][][] = [];
    ['broad0', 'broad1', 'spruce'].forEach((name, k) => {
      woodOf[k] = [0, 1].map(() => []);
      for (const l of [0, 1, 2]) for (const p of part(`${name}_${l}`)) {
        if (p.m === 'leaf') for (const sunny of [0, 1]) { woodOf[k][sunny][l] = wood.length; wood.push({ geometry: p.g, material: leaves[sunny], passes: l < 2 ? REFL : DRAW, room: [40, 160, 900][l] }); }
        else if (l < 2) { woodOf[k][0][3 + l] = wood.length; wood.push({ geometry: p.g, material: small.bark, passes: l < 2 ? REFL : DRAW, room: [40, 200][l] }); }
      }
    });
    const forest = new Scatter(wood, v.root, 'trees'), treeY = level.trees.map(([x, z]) => high(x, z));
    // ліхтарі, лави, знаки
    const things: Kind[] = [], thingOf = new Map<string, number[]>(), items: { kind: number[]; x: number; y: number; z: number; a: number }[] = [];
    const put = (name: string, x: number, z: number, a: number, room: number, reflect = true) => {
      if (!thingOf.has(name)) thingOf.set(name, part(name).map((p) => things.push({ geometry: p.g, material: small[p.m], passes: reflect ? REFL : DRAW, room }) - 1));
      items.push({ kind: thingOf.get(name)!, x, y: high(x, z), z, a });
    };
    for (const [x, z, a, k] of level.lamps) put(['lamp_street', 'lamp_park', 'lamp_love'][k], x, z, a, k ? 30 : 90);
    for (const [x, z, a] of level.benches) put('bench', x, z, a, 60, false);
    for (const [x, z, a] of level.signs ?? []) put('sign', x, z, a, 30);
    for (const [x, z, a] of level.signals) put('signal', x, z, a, 40);
    for (const [x, z] of level.bollards) put('bollard', x, z, 0, 90, false);
    for (const [x, z, a, w] of level.barriers) for (let i = -w / 2 + 1.2; i < w / 2; i += 2.6) put('barrier', x + Math.sin(a) * i, z + Math.cos(a) * i, a, 80);
    if (level.poles) { const kind = [things.push({ geometry: poleGeometry(), material: small.prop, passes: REFL, room: 60 }) - 1]; for (const [x, z] of level.poles) items.push({ kind, x, y: high(x, z), z, a: 0 }); }
    const lampAt = things.length;
    for (const n of ['signal_r', 'signal_a', 'signal_g']) things.push({ geometry: part(n)[0].g, material: glow[lampAt === things.length ? 0 : things.length - lampAt], passes: REFL, room: 40 });
    const town = new Scatter(things, v.root, 'props'), [t0, t1, t2] = STREAM.trees;
    this.scatter = (e, state) => {
      const moved = !this.scatterAt || Math.hypot(e.x - this.scatterAt.x, e.z - this.scatterAt.z) > 4, lamps = state.join('');
      if (moved) {
        this.scatterAt = { x: e.x, z: e.z };
        forest.begin();
        level.trees.forEach(([x, z, k, turn, kind, sunny], i) => {
          const d = Math.hypot(x - e.x, z - e.z);
          if (d > t2) return;
          const l = d < t0 * this.quality.detail ? 0 : d < t1 * this.quality.detail ? 1 : 2, of = woodOf[kind];
          const tall = 0.88 + 0.26 * ((i * 0.618) % 1);   // одні вищі й стрункіші, інші присадкуваті
          forest.put(of[sunny][l], x, treeY[i], z, turn, k, tall);
          if (l < 2) forest.put(of[0][3 + l], x, treeY[i], z, turn, k, tall);
        });
        forest.end();
      }
      if (moved || lamps !== this.lampsWere) {
        this.lampsWere = lamps;
        town.begin();
        for (const it of items) if (Math.hypot(it.x - e.x, it.z - e.z) < STREAM.props) for (const k of it.kind) town.put(k, it.x, it.y, it.z, it.a);
        for (const [x, z, a, sig] of level.signals) if (Math.hypot(x - e.x, z - e.z) < STREAM.props) { const l = state[sig], y = high(x, z); if (l < 2) town.put(lampAt, x, y, z, a); if (l % 2 === 1) town.put(lampAt + 1, x, y, z, a); if (l === 2) town.put(lampAt + 2, x, y, z, a); }
        town.end();
      }
    };

    if (level.lanes) this.marks = new RoadMarks(level.lanes, land, v.root);
    this.lawn = new Lawn(v.root);
    this.car = new CarView(car, lit, v.root, REFLECT);
    const paint = lit({ baseColor: 0xffffff, baseColorTexture: Texture.WHITE, metallic: 0, roughness: 0.5, clearcoat: { factor: 1, roughness: 0.06, texture: lacquer() } }, {}, [trafficBit], { plates: trafficPlates() });
    this.parked = new ParkedView(traffic, paint, v.root, REFLECT);
    this.traffic = new TrafficView(traffic, paint, v.root, REFLECT, (x, z) => land.height(x, z));
    if (level.wires) createWires(level.wires, (x, z) => land.height(x, z), v.root);
    this.people = new PeopleView(people, lit({ baseColor: 0xffffff, baseColorTexture: Texture.WHITE, metallic: 0, roughness: 0.85 }, {}, [poseBit, clothesBit]), v.root, REFLECT);
    if (level.band) this.band = new BandView(level.band, lit({ baseColor: 0xffffff, vertexColors: true, roughness: 0.38, metallic: 0.1 }), v.root, REFLECT, high(level.band.x, level.band.z));
    this.particles = new Particles(v.root, (x, z, y) => land.height(x, z, y));
    if (level.fountain) this.sprays.push(new Spray(level.fountain, v.root, REFLECT));
    for (const jets of level.sprays ?? []) this.sprays.push(new Spray({ jets, falls: [] }, v.root, REFLECT));
    if (level.splash) this.sprays.push(new Spray({ jets: level.splash.jets, falls: [] }, v.root, REFLECT, thick));
    if (level.flags?.length) this.flags = new Flags(level.flags, lit({ baseColor: 0xffffff, roughness: 0.75, metallic: 0, doubleSided: true, specular: { factor: 0.4 } }, { probeSun: 0 }, [flagBit]), v.root, REFLECT);
    this.applyPasses();
  }

  async loadTile(key: string): Promise<void> {
    const files = [`${BASE}t${key}_ground.glb`, `${BASE}t${key}_city.glb`], tile: TileView = { nodes: [], materials: [], lods: [], files: [...files, `${BASE}t${key}_light.webp`, `${BASE}t${key}_sun.webp`], cells: [], town: [], near: new Set(), dirty: false };
    this.tiles.set(key, tile);
    const [light, sun, ground, city] = await Promise.all([this.srgb(`t${key}_light`), this.srgb(`t${key}_sun`), Assets.load<Scene3DSource>(files[0]), Assets.load<Scene3DSource>(files[1])]);
    if (this.tiles.get(key) !== tile) { void this.release(tile); return; }
    const materials = this.baked(light, sun), root = this.view.root;
    tile.materials = Object.values(materials);
    // будинки: одна модель на матеріал; список трикутників збираємо з клітинок, що поруч
    const town = new Model3D({ source: city, materials: { ...materials, water: materials.pool ?? materials.water }, castShadow: false, parent: root }), names = new Set<string>();
    for (const m of [...meshes(town)]) {
      const src = m.geometry as Geometry3D, full = src.indexBuffer.data as Uint32Array | Uint16Array, geometry = new Geometry3D({ attributes: src.attributes, indices: full.slice(), dynamic: true, bounds3D: src.bounds3D });
      const cells = label(m, /^\w+;/).split(';').slice(1).map((q) => { const [name, range] = q.split(':'), [from, to] = range.split('-').map(Number); names.add(name); return { name, from, to }; });
      m.geometry = geometry;
      m.visible = false;
      tile.town.push({ mesh: m, geometry, full, cells });
    }
    tile.nodes = [new Model3D({ source: ground, materials, castShadow: false, parent: root }), town];
    for (const m of meshes(tile.nodes[0])) if (m.material === materials.grass) this.lawn.add(key, m, materials.blade);
    this.far.hide(`g${key}`, true);
    for (const name of names) {
      const [i, j] = name.split('_').map(Number), s = this.level.cell, x0 = i * s, z0 = -(j + 1) * s, clampTo = (q: number, a: number) => Math.min(a + s, Math.max(a, q));
      tile.cells.push(name);
      tile.lods.push(new Lod((e) => Math.hypot(e.x - clampTo(e.x, x0), e.z - clampTo(e.z, z0)), [STREAM.nearCity], (l) => { if (l) tile.near.delete(name); else tile.near.add(name); tile.dirty = true; this.far.hide(name, l === 0); }));
    }
  }

  /** Перезбирає список трикутників блоку після зміни набору ближніх клітинок */
  private refill(tile: TileView): void {
    tile.dirty = false;
    for (const { mesh, geometry, full, cells } of tile.town) {
      const data = geometry.indexBuffer.data as Uint32Array; let n = 0;
      for (const c of cells) if (tile.near.has(c.name)) { data.set(full.subarray(c.from, c.to), n); n += c.to - c.from; }
      mesh.visible = n > 0;
      if (n) drawFirst(geometry, n);
    }
  }

  dropTile(key: string): void {
    const tile = this.tiles.get(key);
    this.tiles.delete(key);
    if (!tile?.nodes.length) return;   // ще вантажиться: прибере loadTile
    this.far.hide(`g${key}`, false);
    this.lawn.drop(key);
    for (const c of tile.cells) this.far.hide(c, false);
    void this.release(tile);
  }

  private async release(tile: TileView): Promise<void> {
    for (const n of tile.nodes) n.destroy({ children: true });
    for (const t of tile.town) t.geometry.destroy();
    for (const m of tile.materials) { this.statics.delete(m); this.wet.delete(m); this.flowing.delete(m); m.destroy(); }
    await Assets.unload(tile.files);
  }

  private applyPasses(): void {
    const q = this.quality, v = this.view;
    v.passes = [
      ...(q.mirror ? [new SkyPass(this.mirror), new MeshPass({ name: REFLECT, camera: this.mirror, level: 'color' })] : []),
      ...(q.occlusion ? [this.occlusion] : []),
      ...(q.blur && this.blurOn ? [this.speedBlur] : []),
      ...(q.bloom ? [this.bloom] : []),
    ];
    this.sun.castShadow = q.shadows !== null;
    if (q.shadows) v.shadowQuality = q.shadows;
    v.shadowFilter = q.softShadows ? 'pcf-high' : 'pcf';
    this.sun.shadow.maxDistance = q.shadowReach;
    this.sun.shadow.cascades = q.shadowReach > 45 ? 3 : 2;
    v.resolution = q.resolution === 1 ? 'inherit' : this.app.renderer.resolution * q.resolution;
    for (const m of this.wet) m.data.mirrorOn = q.mirror ? 1 : 0;
    this.scatterAt = null;   // межі деталізації дерев змінилися
    this.layout();
  }

  setBlur(on: boolean): void { if (on !== this.blurOn) { this.blurOn = on; this.applyPasses(); } }
  setQuality(q: Partial<QualitySettings>): void { Object.assign(this.quality, q); this.applyPasses(); }

  render(s: FrameState): void {
    const cam = this.view.camera, { eye, target } = s.camera;
    cam.position.set(eye.x, eye.y, eye.z);
    // телефон вертикально: ширший огляд, інакше машина затуляє дорогу
    const tall = Math.max(1, this.app.screen.height / this.app.screen.width);
    cam.fov = (Math.atan(Math.tan((s.camera.fov * Math.PI) / 360) * Math.min(1.6, Math.sqrt(tall))) * 360) / Math.PI;
    cam.near = s.cabin ? 0.12 : 0.4;   // що далі ближня межа, то точніша глибина вдалині: менше мерехтіння
    cam.lookAt(target);
    this.poseMirror(eye, target);
    this.speedBlur.update(eye, target, s.cabin, s.car, s.speedKmh, s.dt, this.app.renderer.resolution);

    const q = s.car.q, p = s.car.p, was = this.last ?? p, k = s.dt > 0 ? 1 / s.dt : 0;
    this.last = p;
    this.car.update(s);
    this.traffic.update(s);
    this.parked.update(s.parked, eye, this.quality.detail);
    this.people.update(s.people, eye);
    this.band?.update(s.people, eye);
    this.particles.update(s.dt, eye, s.damage, s.car, { x: (p.x - was.x) * k, y: 0, z: (p.z - was.z) * k });
    this.flow += s.dt;
    for (const m of this.flowing) m.data.flow = this.flow;
    this.flags?.update(this.flow, eye);
    for (const w of this.sprays) w.update(this.flow, eye, this.quality.detail);
    const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x ** 2 + q.y ** 2)), spot = [s.car.p.x, s.car.p.z, Math.sin(yaw), Math.cos(yaw)];
    const under = this.land.height(p.x, p.z, p.y);
    for (const m of this.statics) { m.data.carSpot = spot; m.data.carGround = under; }
    for (const t of this.tiles.values()) { for (const l of t.lods) l.update(eye, this.quality.detail); if (t.dirty) this.refill(t); }
    this.far.update(eye.x, eye.z);
    this.scatter(eye, s.signals);
    this.marks?.update(eye, this.quality.detail);
    this.lawn.update(eye, this.quality.grass);
    this.hud.update(s);
    this.app.render();
  }

  /**
   * Друга камера = відбиття першої в площині дороги. Дорога не плоска, тож беремо площину, дотичну до схилу там, куди дивимось;
   * решту похибки прибирає wetBit, який знає і цю площину, і справжній нахил землі.
   */
  private poseMirror(eye: Vec3, target: Vec3): void {
    if (!this.quality.mirror) return;
    const cam = this.view.camera, m = this.mirror, { x, y, width, height } = cam.viewport, land = this.land;
    const dx = target.x - eye.x, dz = target.z - eye.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, h = (a: number, s = 0) => land.street(eye.x + fx * a - fz * s, eye.z + fz * a + fx * s);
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

interface TileView { nodes: Container3D[]; materials: Material3D[]; lods: Lod[]; files: string[]; cells: string[]; town: Town[]; near: Set<string>; dirty: boolean }
/** Будинки одного блоку й одного матеріалу: повний список індексів і межі клітинок у ньому */
interface Town { mesh: Mesh3D; geometry: Geometry3D; full: Uint32Array | Uint16Array; cells: { name: string; from: number; to: number }[] }

/** Кахель: 8 на 8 плиток на 1,2 м, шви й ледь різні відтінки */
function tiles(): Texture {
  const N = 256, K = N / 8, px = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const seam = i % K < 2 || j % K < 2, v = seam ? 150 : 255 - ((Math.floor(i / K) * 37 + Math.floor(j / K) * 61) % 23);
    px.set([v, v, seam ? v - 6 : v, 255], (j * N + i) * 4);
  }
  return new Texture({ source: new BufferImageSource({ resource: px, width: N, height: N, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', addressMode: 'repeat', scaleMode: 'linear', autoGenerateMipmaps: true, maxAnisotropy: 8 }) });
}

/** Назва найближчого вузла, що пасує до зразка */
function label(m: Container3D, like: RegExp): string { for (let n: Container3D | null = m; n; n = n.parent as Container3D | null) if (like.test(n.label ?? '')) return n.label ?? ''; return ''; }

function* meshes(root: Container3D): Generator<Mesh3D> {
  if (root instanceof Mesh3D) yield root;
  for (const c of root.children) yield* meshes(c as Container3D);
}
