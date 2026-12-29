import { Container3D, Geometry3D, getAttributeData, Mesh3D } from '@pixi/3d';

const ATTRS = [['positions', 'aPosition', 3], ['normals', 'aNormal', 3], ['uvs', 'aUV', 2], ['uvs1', 'aUV1', 2], ['colors', 'aColor', 4]] as const;

/**
 * Далекі будинки всіх клітинок одного матеріалу, злиті в одну геометрію: один виклик малювання замість десятків.
 * Дзеркало малює їх усі, а в кадрі клітинку поруч із гравцем ховаємо: замість далеких моделей там докладні.
 */
export class FarCity {
  private readonly ranges = new Map<string, { index: number; from: number; to: number }[]>();
  private readonly full: Uint32Array[] = [];
  private readonly shown: Geometry3D[] = [];

  constructor(cells: Map<string, Mesh3D[]>, parent: Container3D, reflectPass: string) {
    const groups = new Map<Mesh3D['material'], { key: string; mesh: Mesh3D }[]>();
    for (const [key, list] of cells) for (const mesh of list) {
      const g = groups.get(mesh.material) ?? [];
      g.push({ key, mesh });
      groups.set(mesh.material, g);
    }
    for (const [material, list] of groups) {
      const geos = list.map((l) => l.mesh.geometry as Geometry3D), at = this.shown.length;
      const count = geos.reduce((a, g) => a + g.vertexCount, 0);
      const data = ATTRS.map(([, , n]) => new Float32Array(count * n));
      const indices = new Uint32Array(geos.reduce((a, g) => a + g.indexBuffer.data.length, 0));
      let v = 0, i = 0;
      geos.forEach((g, k) => {
        ATTRS.forEach(([, name, n], a) => {
          const src = getAttributeData(g, name, n);
          if (!src || src.length !== g.vertexCount * n) throw new Error(`Далекі будинки: неочікуваний атрибут ${name}`);
          data[a].set(src, v * n);
        });
        const from = i;
        for (const q of g.indexBuffer.data) indices[i++] = q + v;
        v += g.vertexCount;
        const r = this.ranges.get(list[k].key) ?? [];
        r.push({ index: at, from, to: i });
        this.ranges.set(list[k].key, r);
      });
      const options = Object.fromEntries(ATTRS.map(([option], a) => [option, data[a]]));
      const { position, quaternion, scale } = list[0].mesh;
      const own = list[0].mesh.parent as Container3D;
      const make = (geometry: Geometry3D) => {
        const holder = new Container3D({ parent });
        holder.position.copyFrom(own.position); holder.quaternion.copyFrom(own.quaternion); holder.scale.copyFrom(own.scale);
        const m = new Mesh3D({ geometry, material, castShadow: false, parent: holder });
        m.position.copyFrom(position); m.quaternion.copyFrom(quaternion); m.scale.copyFrom(scale);
        return m;
      };
      const mirrored = make(new Geometry3D({ ...options, indices }));
      mirrored.enablePass(reflectPass);
      mirrored.disablePass('opaque');
      const shown = new Geometry3D({ ...options, indices: indices.slice(), dynamic: true });
      make(shown);
      this.full.push(indices);
      this.shown.push(shown);
    }
    for (const list of cells.values()) for (const m of list) m.destroy();
  }

  /** Схована клітинка лишається в буфері нульовими трикутниками, тож його розмір не змінюється */
  show(key: string, on: boolean): void {
    for (const { index, from, to } of this.ranges.get(key) ?? []) {
      const buffer = this.shown[index].indexBuffer, data = buffer.data as Uint32Array;
      if (on) data.set(this.full[index].subarray(from, to), from); else data.fill(0, from, to);
      buffer.update();
    }
  }
}
