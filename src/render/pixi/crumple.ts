import { DAMAGE } from '../../config/damage.ts';
import type { Dent } from '../../core/damage.ts';

/**
 * Зсув металу від одного удару. Глибше від поверхні зсув менший, тож кузов стискається, а не з'їжджає цілком.
 * Міняє pos і nrm на місці, rest = початкова форма. Повертає true, якщо щось зачепило.
 */
export function crumple(d: Dent, pos: Float32Array, nrm: Float32Array, rest: Float32Array): boolean {
  const h = Math.hypot(d.n.x, d.n.z), flat = h > 0.4, tx = flat ? -d.n.z / h : 1, tz = flat ? d.n.x / h : 0;
  const ux = d.n.y * tz, uy = d.n.z * tx - d.n.x * tz, uz = -d.n.y * tx, C = DAMAGE.dent.crumple, s1 = d.seed * 1.7, s2 = d.seed * 2.9, o = [0, 0, 0];
  const push = (x: number, y: number, z: number): boolean => {
    const rx = x - d.p.x, ry = y - d.p.y, rz = z - d.p.z, s = Math.max(0, rx * d.n.x + ry * d.n.y + rz * d.n.z);
    if (s >= d.crush) return false;
    const a = Math.max(0, Math.abs(rx * tx + rz * tz) - d.halfW), b = Math.max(0, Math.abs(rx * ux + ry * uy + rz * uz) - d.halfH), q = (a * a + b * b) / (d.radius * d.radius);
    if (q >= 1) return false;
    const k = d.depth * (1 - q) * (1 - q) * (1 - s / d.crush) ** 2;
    const n1 = Math.sin(x * 9 + z * 4 + s1) * Math.sin(y * 10 - x * 3 + s2), n2 = Math.sin(x * 15 - z * 6 + s2) * Math.sin(z * 14 + y * 12 + s1);
    const along = k * (1 + C * (n1 + n2 * 0.35)), lift = k * C * n2 * 0.7, slip = k * C * n1 * 0.4;
    o[0] = d.n.x * along + tx * slip + ux * lift; o[1] = d.n.y * along + uy * lift; o[2] = d.n.z * along + tz * slip + uz * lift;
    return true;
  };
  const E = 0.012, max = DAMAGE.dent.maxTotal; let touched = false;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (!push(x, y, z)) continue;
    touched = true;
    const dx = o[0], dy = o[1], dz = o[2], a = nrm[i], b = nrm[i + 1], c = nrm[i + 2], g0 = dx * a + dy * b + dz * c, G = [0, 0, 0];
    for (let k = 0; k < 3; k++) G[k] = push(x + (k === 0 ? E : 0), y + (k === 1 ? E : 0), z + (k === 2 ? E : 0)) ? (o[0] * a + o[1] * b + o[2] * c - g0) / E : -g0 / E;
    // нормаль повертаємо за нахилом зсуву, щоб вм'ятину було видно у світлі
    const nx = a - G[0], ny = b - G[1], nz = c - G[2], l = 1 / (Math.hypot(nx, ny, nz) || 1);
    nrm[i] = nx * l; nrm[i + 1] = ny * l; nrm[i + 2] = nz * l;
    const X = x + dx - rest[i], Y = y + dy - rest[i + 1], Z = z + dz - rest[i + 2], t = Math.min(1, max / (Math.hypot(X, Y, Z) || 1));
    pos[i] = rest[i] + X * t; pos[i + 1] = rest[i + 1] + Y * t; pos[i + 2] = rest[i + 2] + Z * t;
  }
  return touched;
}
