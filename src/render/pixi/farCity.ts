import { Box, Container3D, Geometry3D, getAttributeData, Mesh3D, Vector3 } from '@pixi/3d';
import type { BaseMaterial3D } from '@pixi/3d';

const ATTRS = [['positions', 'aPosition', 3], ['normals', 'aNormal', 3], ['uvs', 'aUV', 2], ['uvs1', 'aUV1', 2]] as const;

/** Малювати лише перші n індексів. Рушій запам'ятовує кількість під час першого малювання, і без unload нові будинки не з'являлися б. */
export function drawFirst(g: Geometry3D, n: number): void {
  const buffer = g.indexBuffer, was = g.indexCount;
  g.indexCount = n;
  buffer.update(Math.ceil((n * (buffer.data as Uint32Array | Uint16Array).BYTES_PER_ELEMENT) / 4) * 4);
  if (was !== n) g.unload();
}

/** Шматок спрощеного міста: клітинка будинків або земля одного блоку */
export interface FarPart { key: string; /** Межі: x0, z0, x1, z1 */ box: [number, number, number, number]; mesh: Mesh3D; mirror: boolean }
interface Range { key: string; box: FarPart['box']; mirror: boolean; from: number; to: number }
interface Group { ranges: Range[]; full: Uint32Array; shown: Geometry3D; mirrored: Geometry3D | null }

/**
 * Спрощене місто: усі шматки одного матеріалу злиті в одну геометрію, один виклик малювання.
 * Список трикутників збираємо заново, коли гравець проїхав кілька метрів: без того, що замінено докладним, і без того, що ховає туман.
 */
export class FarCity {
  private readonly groups: Group[] = [];
  private readonly hidden = new Set<string>();
  private readonly far: number; private readonly farMirror: number;
  private at: { x: number; z: number } | null = null;

  constructor(parts: FarPart[], materials: Record<string, BaseMaterial3D>, parent: Container3D, reflectPass: string, far: number, farMirror: number) {
    this.far = far; this.farMirror = farMirror;
    const byMaterial = new Map<string, FarPart[]>();
    for (const p of parts) { const k = p.mesh.material.label ?? '', l = byMaterial.get(k); if (l) l.push(p); else byMaterial.set(k, [p]); }
    for (const [name, list] of byMaterial) {
      const geos = list.map((l) => l.mesh.geometry as Geometry3D), count = geos.reduce((a, g) => a + g.vertexCount, 0);
      const data = ATTRS.map(([, , n]) => new Float32Array(count * n)), colors = new Uint8Array(count * 4), full = new Uint32Array(geos.reduce((a, g) => a + g.indexBuffer.data.length, 0)), ranges: Range[] = [];
      let v = 0, i = 0;
      geos.forEach((g, k) => {
        ATTRS.forEach(([, attr, n], a) => {
          const src = getAttributeData(g, attr, n);
          if (!src || src.length !== g.vertexCount * n) throw new Error(`Спрощене місто: неочікуваний атрибут ${attr}`);
          data[a].set(src, v * n);
        });
        const c = getAttributeData(g, 'aColor', 4)!;
        for (let q = 0; q < c.length; q++) colors[v * 4 + q] = Math.round(c[q] * 255);
        // положення у файлі стиснуте: масштаб і зсув лежать у вузлах, тут переводимо в метри
        const m = list[k].mesh.getGlobalTransform().toArray(), pos = data[0];
        for (let q = v * 3; q < (v + g.vertexCount) * 3; q += 3) { const x = pos[q], y = pos[q + 1], z = pos[q + 2]; for (let r = 0; r < 3; r++) pos[q + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]; }
        const from = i;
        for (const q of g.indexBuffer.data) full[i++] = q + v;
        v += g.vertexCount;
        ranges.push({ key: list[k].key, box: list[k].box, mirror: list[k].mirror, from, to: i });
      });
      const bounds3D = new Box(new Vector3(-3000, -200, -3000), new Vector3(3000, 200, 3000)), make = (geometry: Geometry3D) => new Mesh3D({ geometry, material: materials[name], castShadow: false, parent });
      const shown = new Geometry3D({ positions: data[0], normals: data[1], uvs: data[2], uvs1: data[3], colors, indices: full.slice(), dynamic: true, bounds3D });
      make(shown);
      let mirrored: Geometry3D | null = null;
      if (ranges.some((r) => r.mirror)) {
        mirrored = new Geometry3D({ attributes: shown.attributes, indices: full.slice(), dynamic: true, bounds3D });
        const m = make(mirrored); m.enablePass(reflectPass); m.disablePass('opaque');
      }
      this.groups.push({ ranges, full, shown, mirrored });
    }
  }

  /** Сховати шматок, бо на його місці докладний */
  hide(key: string, on: boolean): void { if (on !== this.hidden.has(key)) { if (on) this.hidden.add(key); else this.hidden.delete(key); this.at = null; } }

  update(x: number, z: number): void {
    if (this.at && Math.hypot(x - this.at.x, z - this.at.z) < 12) return;
    this.at = { x, z };
    const fill = (g: Geometry3D, group: Group, ok: (r: Range, d: number) => boolean) => {
      const buffer = g.indexBuffer, data = buffer.data as Uint32Array; let n = 0;
      for (const r of group.ranges) {
        const [x0, z0, x1, z1] = r.box, d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
        if (ok(r, d)) { data.set(group.full.subarray(r.from, r.to), n); n += r.to - r.from; }
      }
      if (!n) { data.fill(0, 0, 3); n = 3; }   // 0 означало б «увесь буфер»
      drawFirst(g, n);
    };
    for (const g of this.groups) {
      fill(g.shown, g, (r, d) => d < this.far && !this.hidden.has(r.key));
      if (g.mirrored) fill(g.mirrored, g, (r, d) => r.mirror && d < this.farMirror);
    }
  }
}
