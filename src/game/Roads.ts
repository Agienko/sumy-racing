import type { Level, Street } from '../core/types.ts';

export interface RoadPoint { x: number; z: number; /** напрям вулиці, одиничний */ dx: number; dz: number; dist: number; street: Street }

/** Осьові лінії вулиць з OpenStreetMap: де найближча дорога і як вона зветься */
export class Roads {
  private readonly streets: Street[];
  constructor(level: Level) { this.streets = level.streets; }

  nearest(x: number, z: number, onlyNamed = false): RoadPoint | null {
    let best: RoadPoint | null = null;
    for (const s of this.streets) {
      if (s.kind === 'service' || (onlyNamed && !s.name)) continue;
      for (let i = 1; i < s.pts.length; i++) {
        const [ax, az] = s.pts[i - 1], [bx, bz] = s.pts[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
        if (l2 < 1e-6) continue;
        const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l2)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(px - x, pz - z), l = Math.sqrt(l2);
        // порівнюємо відстань до краю дороги, щоб широка вулиця не програвала вузькому заїзду
        if (!best || d - s.width / 2 < best.dist - best.street.width / 2) best = { x: px, z: pz, dx: ex / l, dz: ez / l, dist: d, street: s };
      }
    }
    return best;
  }

  /** Точка у правій смузі найближчої вулиці. Напрям обираємо ближчий до бажаного; на односторонній лише дозволений. */
  lane(x: number, z: number, wantX: number, wantZ: number): { x: number; z: number; yaw: number } | null {
    const r = this.nearest(x, z);
    if (!r) return null;
    const s = !r.street.oneway && r.dx * wantX + r.dz * wantZ < 0 ? -1 : 1, dx = r.dx * s, dz = r.dz * s, off = r.street.oneway ? 0 : ((r.street.width - 0.6) / 2) * (1 - 1 / r.street.lanes);
    return { x: r.x - dz * off, z: r.z + dx * off, yaw: Math.atan2(dx, dz) };
  }
}
