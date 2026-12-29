import { Container, Graphics, Text } from 'pixi.js';
import type { Level, MiniMapData, Pose } from '../../core/types.ts';

/** Радіус кружка в пікселях і пікселів на метр: видно приблизно 170 м довкола */
export const RADIUS = 92;
const SCALE = 0.55, C = { back: 0x24222b, house: 0x47434f, water: 0x4d8296, lane: 0x8d857c, road: 0xd9cbb8, walk: 0xb7793f, me: 0xff5a3c };

/** Кругла карта, що крутиться разом із машиною: попереду завжди вгорі. Малюнок міста будується раз, далі лише зсув і поворот. */
export class MiniMap extends Container {
  private readonly town = new Container();
  private readonly north = new Text({ text: 'Пн', style: { fontFamily: 'system-ui, sans-serif', fill: 0xfff3e2, fontSize: 12, fontWeight: '700', stroke: { color: 0x17141c, width: 4 } }, anchor: 0.5 });

  constructor(level: Level, map: MiniMapData) {
    super();
    const back = new Graphics().circle(0, 0, RADIUS).fill({ color: C.back, alpha: 0.82 }), mask = new Graphics().circle(0, 0, RADIUS).fill(0xffffff), inside = new Container();
    const areas = new Graphics(), roads = new Graphics();
    for (const p of map.water) areas.poly(p).fill(C.water);
    for (const p of map.houses) areas.poly(p).fill(C.house);
    const line = (pts: [number, number][], width: number, color: number) => { pts.forEach(([x, z], i) => (i ? roads.lineTo(x, z) : roads.moveTo(x, z))); roads.stroke({ width, color, cap: 'round', join: 'round' }); };
    // спершу дрібні проїзди, потім пішохідні, зверху головні
    for (const s of level.streets) if (s.kind === 'service') line(s.pts, 3, C.lane);
    for (const w of map.walks) line(w.pts, 6, C.walk);
    for (const s of level.streets) if (s.kind !== 'service') line(s.pts, Math.max(7, s.width), C.road);
    this.town.addChild(areas, roads);
    inside.addChild(this.town); inside.mask = mask;
    const me = new Graphics().poly([0, -10, 7, 8, 0, 4, -7, 8]).fill(C.me).stroke({ width: 1.5, color: 0xfff3e2 });
    this.addChild(back, mask, inside, new Graphics().circle(0, 0, RADIUS).stroke({ width: 2, color: 0xfff3e2, alpha: 0.55 }), me, this.north);
  }

  update({ p, q }: Pose): void {
    const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x ** 2 + q.y ** 2), turn = -Math.PI / 2 - Math.atan2(fz, fx);
    this.town.scale.set(SCALE); this.town.pivot.set(p.x, p.z); this.town.rotation = turn;
    this.north.position.set(Math.sin(turn) * RADIUS, -Math.cos(turn) * RADIUS);
  }
}
