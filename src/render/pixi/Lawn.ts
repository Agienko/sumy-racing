import { Geometry3D, getAttributeData, Mesh3D } from '@pixi/3d';
import type { Container3D, Material3D } from '@pixi/3d';
import { SURFACE } from '../../config/surface.ts';
import type { Vec3 } from '../../core/types.ts';

const L = SURFACE.lawn;
interface Field { material: Material3D; pos: ArrayLike<number>; nrm: ArrayLike<number>; light: ArrayLike<number>; index: ArrayLike<number>; /** Трикутники кожної клітинки */ cells: Map<string, number[]>; made: Map<string, Mesh3D | null> }

/** Справжні травинки довкола гравця. Кожен кущик = три трикутники, світло бере з тієї самої карти, що й земля під ним */
export class Lawn {
  private readonly fields = new Map<string, Field>();
  private readonly parent: Container3D;
  constructor(parent: Container3D) { this.parent = parent; }

  /** ground: земля «трава» блоку; клумби пофарбовані інакше, і в них трави не садимо */
  add(key: string, ground: Mesh3D, material: Material3D): void {
    const g = ground.geometry as Geometry3D, pos = getAttributeData(g, 'aPosition', 3)!, color = getAttributeData(g, 'aColor', 4), index = g.indexBuffer.data, cells = new Map<string, number[]>();
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], c = index[t + 2];
      if (color && color[a * 4 + 1] < 0.9) continue;
      const ax = pos[a * 3], bx = pos[b * 3], cx = pos[c * 3], az = pos[a * 3 + 2], bz = pos[b * 3 + 2], cz = pos[c * 3 + 2];
      const i0 = Math.floor(Math.min(ax, bx, cx) / L.cell), i1 = Math.floor(Math.max(ax, bx, cx) / L.cell), j0 = Math.floor(Math.min(az, bz, cz) / L.cell), j1 = Math.floor(Math.max(az, bz, cz) / L.cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = `${i}_${j}`, l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]);
      }
    }
    this.fields.set(key, { material, pos, nrm: getAttributeData(g, 'aNormal', 3)!, light: getAttributeData(g, 'aUV1', 2)!, index, cells, made: new Map() });
  }

  drop(key: string): void { const f = this.fields.get(key); if (f) for (const m of f.made.values()) this.free(m); this.fields.delete(key); }
  private free(m: Mesh3D | null): void { if (m) { const g = m.geometry as Geometry3D; m.destroy(); g.destroy(); } }

  /** density: частка кущиків від налаштувань якості; 0 = трави немає */
  update(eye: Vec3, density: number): void {
    const n = Math.ceil(L.reach / L.cell), ci = Math.floor(eye.x / L.cell), cj = Math.floor(eye.z / L.cell); let budget = 1;
    for (const f of this.fields.values()) {
      f.material.data.lawn = [eye.x, eye.y, eye.z, L.reach];
      for (const [k, m] of f.made) { const [i, j] = k.split('_').map(Number); if (!density || Math.abs(i - ci) > n + 1 || Math.abs(j - cj) > n + 1) { this.free(m); f.made.delete(k); } }
      if (!density) continue;
      for (let r = 0; r <= n && budget; r++) for (let i = ci - r; i <= ci + r && budget; i++) for (let j = cj - r; j <= cj + r && budget; j++) {   // спершу найближчі
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        const k = `${i}_${j}`, tris = f.cells.get(k);
        if (!tris || f.made.has(k)) continue;
        f.made.set(k, this.plant(f, tris, i * L.cell, j * L.cell, density)); budget--;
      }
    }
  }

  private plant(f: Field, tris: number[], x0: number, z0: number, density: number): Mesh3D | null {
    const P: number[] = [], N: number[] = [], U: number[] = [], U1: number[] = [], C: number[] = [], { pos, nrm, light, index } = f;
    for (const t of tris) {
      const q = [index[t], index[t + 1], index[t + 2]], [a, b, c] = q, ax = pos[a * 3], az = pos[a * 3 + 2], area = Math.abs((pos[b * 3] - ax) * (pos[c * 3 + 2] - az) - (pos[c * 3] - ax) * (pos[b * 3 + 2] - az)) / 2;
      let seed = (t * 7919 + 13) % 2147483647 || 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; rnd();
      for (let i = 0, n = Math.floor(area * L.density * density + rnd()); i < n; i++) {
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const w = 1 - u - v, mix = (d: ArrayLike<number>, k: number, o: number) => d[a * k + o] * w + d[b * k + o] * u + d[c * k + o] * v, x = mix(pos, 3, 0), z = mix(pos, 3, 2), r = [rnd(), rnd(), rnd()];
        if (x < x0 || z < z0 || x >= x0 + L.cell || z >= z0 + L.cell) continue;
        const y = mix(pos, 3, 1) - 0.01, lx = mix(light, 2, 0), lz = mix(light, 2, 1), nx = mix(nrm, 3, 0), ny = mix(nrm, 3, 1), nz = mix(nrm, 3, 2);
        // висота міняється плямами: десь скошено, десь густіше
        const lush = 0.6 + 0.4 * Math.sin(x * 0.37 + Math.sin(z * 0.23) * 2), high = L.height[0] + (L.height[1] - L.height[0]) * r[0] * lush, turn = r[1] * 6.283, tone = 0.85 + r[2] * 0.4;
        for (let k = 0; k < 3; k++) {
          const e = turn + k * 2.1, h = high * (1 - k * 0.18), ex = Math.cos(e), ez = Math.sin(e), ox = ez * 0.025, oz = -ex * 0.025;
          for (const [s, o, d] of [[-0.014, 0, 0], [0.014, 0, 0], [0, h, h * 0.55]]) {
            P.push(x + ox + ex * s - ez * d, y, z + oz + ez * s + ex * d); N.push(nx, ny, nz); U.push(o, 0); U1.push(lx, lz);
            const g = o ? tone * 1.9 : 0.9; C.push(g * (o ? 1.04 : 1), g, g * 0.85, 1);
          }
        }
      }
    }
    if (!P.length) return null;
    const idx = new Uint32Array(P.length / 3); for (let i = 0; i < idx.length; i++) idx[i] = i;
    return new Mesh3D({ geometry: new Geometry3D({ positions: new Float32Array(P), normals: new Float32Array(N), uvs: new Float32Array(U), uvs1: new Float32Array(U1), colors: new Float32Array(C), indices: idx }), material: f.material, castShadow: false, parent: this.parent });
  }
}
