import type RAPIER from '@dimforge/rapier3d-compat';
import { DAMAGE as D } from '../config/damage.ts';
import { VEHICLE } from '../config/vehicle.ts';
import { GLASS, LAMPS, PARTS } from '../core/damage.ts';
import type { Contact, DamageFrame, Dent, GlassState, PartState, Scratch, Spark } from '../core/damage.ts';
import { clamp, rotate } from '../core/types.ts';
import type { Pose, Quat, Vec3 } from '../core/types.ts';
import type { Debris } from '../physics/Debris.ts';

/** Коробки деталей у координатах машини (y від дороги): центр, половини розмірів, куди летить. Розміри з tools/blender/car.py. */
const BOX: Record<(typeof PARTS)[number], { c: Vec3; h: Vec3; push: Vec3 }> = {
  hood: { c: { x: 0, y: 0.8, z: 1.48 }, h: { x: 0.7, y: 0.03, z: 0.46 }, push: { x: 0, y: 3.2, z: -1 } },
  boot: { c: { x: 0, y: 0.95, z: -1.82 }, h: { x: 0.68, y: 0.03, z: 0.22 }, push: { x: 0, y: 3, z: 1 } },
  bumper_f: { c: { x: 0, y: 0.38, z: 1.95 }, h: { x: 0.8, y: 0.12, z: 0.14 }, push: { x: 0.5, y: 1, z: 1.2 } },
  bumper_r: { c: { x: 0, y: 0.41, z: -1.94 }, h: { x: 0.8, y: 0.13, z: 0.14 }, push: { x: -0.5, y: 1, z: -1.2 } },
  mirror_l: { c: { x: 0.94, y: 0.98, z: 0.65 }, h: { x: 0.1, y: 0.07, z: 0.05 }, push: { x: 1.4, y: 1.2, z: -0.5 } },
  mirror_r: { c: { x: -0.94, y: 0.98, z: 0.65 }, h: { x: 0.1, y: 0.07, z: 0.05 }, push: { x: -1.4, y: 1.2, z: -0.5 } },
};
const PANE: Vec3[] = [{ x: 0, y: 1.1, z: 0.75 }, { x: 0.72, y: 1.1, z: 0.3 }, { x: -0.72, y: 1.1, z: 0.3 }, { x: 0.72, y: 1.1, z: -0.75 }, { x: -0.72, y: 1.1, z: -0.75 }, { x: 0, y: 1.1, z: -1.25 }];
const H = VEHICLE.rideHeight;

/** Рахує пошкодження машини за дотиками з фізики. Про рендер не знає. */
export class Damage {
  readonly parts: PartState[] = PARTS.map(() => 0);
  readonly glass: GlassState[] = GLASS.map(() => 0);
  /** true = світить */
  readonly lamps = LAMPS.map(() => true);
  readonly zones = [0, 0, 0, 0, 0];
  private readonly partHits = PARTS.map(() => 0);
  private readonly glassHits = GLASS.map(() => 0);
  /** Найсильніший удар, найшвидше тертя об стіну й шибки, розбиті за кадр: для звуку */
  noise = { hit: 0, scrape: 0, panes: 0 };
  private dents: Dent[] = []; private scratches: Scratch[] = []; private sparks: Spark[] = [];
  private readonly debris: Debris;
  private seed = 1;
  constructor(debris: Debris) { this.debris = debris; }

  apply(contacts: Contact[], car: Pose, body: RAPIER.RigidBody): void {
    const inv: Quat = { x: -car.q.x, y: -car.q.y, z: -car.q.z, w: car.q.w }, upright = rotate(car.q, { x: 0, y: 1, z: 0 }).y > 0.4;
    for (const c of contacts) {
      if (c.surface === 'debris') continue;
      const p = rotate(inv, { x: c.p.x - car.p.x, y: c.p.y - car.p.y, z: c.p.z - car.p.z }), n = rotate(inv, c.n), dir = rotate(inv, c.slide), slide = Math.hypot(dir.x, dir.y, dir.z);
      p.y += H;
      const under = c.surface === 'ground' && upright && n.y > 0.6;   // черкнули днищем: іскри, але не вм'ятини
      const hard = c.surface !== 'wood', S = D.scratch;
      const count = (hard && slide > S.sparkSlide ? slide * S.sparksPerSlide : 0) + (hard && c.dv > D.minHit ? c.dv * S.sparksPerHit : 0);
      this.noise.hit = Math.max(this.noise.hit, c.dv); if (slide > S.minSlide) this.noise.scrape = Math.max(this.noise.scrape, slide);
      if (count > 0) this.sparks.push({ p: c.p, n: c.n, vel: c.slide, count: Math.min(S.maxSparks, count) });
      if (under) continue;
      if (slide > S.minSlide) this.scratches.push({ p, n, dir: { x: dir.x / slide, y: dir.y / slide, z: dir.z / slide }, halfW: c.halfW, halfH: c.halfH, length: slide / 60 });
      const mirror = Math.abs(n.x) > 0.5 && slide > 2 && Math.abs(p.z - 0.65) < c.halfW + 0.25 ? 0.12 : 0;   // стіна зрізає дзеркало й без удару
      if (mirror) this.hitPart(n.x < 0 ? 4 : 5, mirror, body);
      if (c.dv > D.minHit) this.hit(p, n, c, body);
    }
  }

  private hit(p: Vec3, n: Vec3, c: Contact, body: RAPIER.RigidBody): void {
    const kind = Math.abs(n.y) > 0.6 ? 'roof' : Math.abs(n.z) >= Math.abs(n.x) ? 'end' : 'side', power = c.dv - D.minHit, d = D.dent;
    this.dents.push({ p, n, halfW: c.halfW, halfH: c.halfH, radius: d.radius, depth: Math.min(d.maxDepth[kind], 0.012 + power * d.depthPerHit), crush: d.crush[kind], seed: this.seed++ });
    if (p.y > 0.3) { const zone = kind === 'roof' ? 4 : kind === 'end' ? (n.z < 0 ? 0 : 1) : n.x < 0 ? 2 : 3; this.zones[zone] = Math.min(1, this.zones[zone] + c.dv / D.zoneFull); }
    /** 1 у самій плямі дотику, 0 за метр від неї */
    const near = (q: Vec3, reach: number): number => {
      const tx = -n.z, tz = n.x, l = Math.hypot(tx, tz) || 1, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, u = Math.max(0, Math.abs((dx * tx + dz * tz) / l) - c.halfW), v = Math.max(0, Math.abs(dy) - c.halfH), s = Math.abs(dx * n.x + dy * n.y + dz * n.z);
      return clamp(1 - Math.hypot(u, v * 0.6, s * 0.7) / reach, 0, 1);
    };
    PARTS.forEach((name, i) => {
      const b = BOX[name], fits = i === 0 || i === 2 ? n.z < -0.4 : i === 1 || i === 3 ? n.z > 0.4 : true;
      if (fits || kind === 'roof') this.hitPart(i, c.dv * near(b.c, i < 2 ? 1.6 : i < 4 ? 1.2 : 0.7), body);
    });
    LAMPS.forEach(([x, y, z], i) => { if (this.lamps[i] && c.dv * near({ x, y, z }, 0.6) > D.lamp * 0.6 && c.dv > D.lamp) this.lamps[i] = false; });
    GLASS.forEach((_, i) => {
      this.glassHits[i] += c.dv * (kind === 'roof' ? 0.9 : near(PANE[i], 2.2));
      const s: GlassState = this.glassHits[i] > D.glass.shatter && i > 0 ? 2 : this.glassHits[i] > D.glass.crack ? 1 : 0;
      if (s > this.glass[i]) { this.glass[i] = s; this.noise.panes++; }
    });
  }

  private hitPart(i: number, power: number, body: RAPIER.RigidBody): void {
    const name = PARTS[i], cfg = D.parts[name], b = BOX[name];
    if (power <= 0 || this.parts[i] === 2) return;
    this.partHits[i] += power;
    if (this.partHits[i] > cfg.off) { this.parts[i] = 2; this.debris.drop(i, body, { ...b.c, y: b.c.y - H }, b.h, cfg.mass, b.push); }
    else if (this.partHits[i] > cfg.loose) this.parts[i] = 1;
  }

  get health(): number {
    const lost = this.zones.reduce((a, z) => a + z * 0.3, 0) + this.parts.reduce((a: number, s) => a + s * 0.015, 0) + this.glass.reduce((a: number, s) => a + s * 0.01, 0);
    return clamp(1 - lost, 0, 1);
  }

  takeNoise(): Damage['noise'] { const n = this.noise; this.noise = { hit: 0, scrape: 0, panes: 0 }; return n; }

  /** Забрати події, накопичені за кроки фізики цього кадру */
  frame(t: number): DamageFrame {
    const out: DamageFrame = { dents: this.dents, scratches: this.scratches, sparks: this.sparks, parts: this.parts, debris: this.parts.map((_, i) => this.debris.pose(i, t)), glass: this.glass, lamps: this.lamps, zones: this.zones, health: this.health };
    this.dents = []; this.scratches = []; this.sparks = [];
    return out;
  }
}
