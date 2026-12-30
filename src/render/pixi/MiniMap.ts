import { Container, Graphics, GraphicsContext, Text } from 'pixi.js';
import type { Level, MiniMapData, Pose } from '../../core/types.ts';

/** Радіус кружка в пікселях і пікселів на метр: видно приблизно 170 м довкола */
export const RADIUS = 92;
const SCALE = 0.55;
export const C = { back: 0x24222b, house: 0x47434f, water: 0x4d8296, lane: 0x8d857c, road: 0xd9cbb8, walk: 0xb7793f, me: 0xff5a3c };

/** Малюнок міста шарами: його ділять мінікарта й карта на весь екран */
export interface Town { water: GraphicsContext; houses: GraphicsContext; roads: GraphicsContext }

export function drawTown(level: Level, map: MiniMapData): Town {
  const water = new GraphicsContext(), houses = new GraphicsContext(), roads = new GraphicsContext();
  for (const p of map.water) water.poly(p).fill(C.water);
  for (const p of map.houses) houses.poly(p).fill(C.house);
  const line = (pts: [number, number][], width: number, color: number) => { pts.forEach(([x, z], i) => (i ? roads.lineTo(x, z) : roads.moveTo(x, z))); roads.stroke({ width, color, cap: 'round', join: 'round' }); };
  // спершу дрібні проїзди, потім пішохідні, зверху головні
  for (const s of level.streets) if (s.kind === 'service') line(s.pts, 3, C.lane);
  for (const w of map.walks) line(w.pts, 6, C.walk);
  for (const s of level.streets) if (s.kind !== 'service') line(s.pts, Math.max(7, s.width), C.road);
  return { water, houses, roads };
}

/** Стрілка машини, носом угору */
export const arrow = (): Graphics => new Graphics().poly([0, -10, 7, 8, 0, 4, -7, 8]).fill(C.me).stroke({ width: 1.5, color: 0xfff3e2 });

/** Кут носа машини на карті, де північ угорі */
export const heading = ({ q }: Pose): number => Math.atan2(1 - 2 * (q.x ** 2 + q.y ** 2), 2 * (q.x * q.z + q.w * q.y)) + Math.PI / 2;

/** Кругла карта, що крутиться разом із машиною: попереду завжди вгорі. Малюнок міста будується раз, далі лише зсув і поворот. */
export class MiniMap extends Container {
  private readonly town = new Container();
  private readonly north = new Text({ text: 'Пн', style: { fontFamily: 'system-ui, sans-serif', fill: 0xfff3e2, fontSize: 12, fontWeight: '700', stroke: { color: 0x17141c, width: 4 } }, anchor: 0.5 });

  constructor(town: Town) {
    super();
    const back = new Graphics().circle(0, 0, RADIUS).fill({ color: C.back, alpha: 0.82 }), mask = new Graphics().circle(0, 0, RADIUS).fill(0xffffff), inside = new Container();
    this.town.addChild(new Graphics(town.water), new Graphics(town.houses), new Graphics(town.roads));
    inside.addChild(this.town); inside.mask = mask;
    this.addChild(back, mask, inside, new Graphics().circle(0, 0, RADIUS).stroke({ width: 2, color: 0xfff3e2, alpha: 0.55 }), arrow(), this.north);
  }

  update(car: Pose): void {
    const { p } = car, turn = -heading(car);
    this.town.scale.set(SCALE); this.town.pivot.set(p.x, p.z); this.town.rotation = turn;
    this.north.position.set(Math.sin(turn) * RADIUS, -Math.cos(turn) * RADIUS);
  }
}
