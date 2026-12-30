import { BatchedMesh3D, Matrix4, Quaternion, RenderPassBit } from '@pixi/3d';
import type { BaseMaterial3D, Container3D, Geometry3D } from '@pixi/3d';

export interface Kind { geometry: Geometry3D; material: BaseMaterial3D; /** Проходи: звичайний, і ще дзеркало */ passes: number; /** Скільки місць тримати */ room: number }

/**
 * Тисячі однакових предметів одним вузлом: дерева, ліхтарі, лави. Кожен вид має кілька місць у пакеті;
 * коли гравець рухається, місця заповнюються тим, що поруч. Один виклик малювання на вид, хоч скільки предметів у місті.
 */
export class Scatter {
  private readonly batch: BatchedMesh3D;
  private readonly from: number[] = []; private readonly room: number[] = []; private readonly used: number[]; private readonly shown: number[];
  private readonly m = new Matrix4(); private readonly q = new Quaternion(); private readonly p = { x: 0, y: 0, z: 0 }; private readonly s = { x: 1, y: 1, z: 1 };

  constructor(kinds: Kind[], parent: Container3D, label: string) {
    let n = 0;
    for (const k of kinds) { this.from.push(n); this.room.push(k.room); n += k.room; }
    this.used = kinds.map(() => 0); this.shown = kinds.map(() => 0);
    this.batch = new BatchedMesh3D({ size: n, label, parent, cull: 'gpu' });
    kinds.forEach((k, i) => { for (let j = this.from[i]; j < this.from[i] + k.room; j++) { this.batch.setGeometryAt(j, k.geometry); this.batch.setMaterialAt(j, k.material); this.batch.setPassesAt(j, k.passes); this.batch.setVisibleAt(j, false); } });
  }

  begin(): void { this.used.fill(0); }

  put(kind: number, x: number, y: number, z: number, turn: number, scale = 1, tall = 1): void {
    const n = this.used[kind];
    if (n >= this.room[kind]) return;
    this.used[kind] = n + 1;
    const { p, s } = this; p.x = x; p.y = y; p.z = z; s.x = s.z = scale; s.y = scale * tall;
    this.q.set(0, Math.sin(turn / 2), 0, Math.cos(turn / 2));
    this.batch.setMatrixAt(this.from[kind] + n, this.m.compose(p, this.q, s));
  }

  end(): void {
    this.used.forEach((n, k) => {
      const was = this.shown[k];
      for (let i = was; i < n; i++) this.batch.setVisibleAt(this.from[k] + i, true);
      for (let i = n; i < was; i++) this.batch.setVisibleAt(this.from[k] + i, false);
      this.shown[k] = n;
    });
  }
}

export const DRAW = RenderPassBit.OPAQUE;
