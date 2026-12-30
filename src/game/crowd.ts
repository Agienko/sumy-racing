import { Band, onStage } from '../band/Band.ts';
import { GEAR } from '../config/band.ts';
import type { Level } from '../core/types.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { People } from '../people/People.ts';
import type { PeopleData } from '../people/Paths.ts';
import type { Traffic } from '../traffic/Traffic.ts';

/** Люди в місті: з'єднує їх із землею, стінами та всім, що стоїть на тротуарах */
export function createPeople(level: Level, data: PeopleData, physics: PhysicsWorld, traffic: Traffic, seen: (x: number, z: number) => boolean, random?: () => number): People {
  const land = physics.terrain, poles = [
    ...level.trees.map(([x, z, s]) => ({ x, z, r: 0.26 * s })), ...level.lamps.map(([x, z, , k]) => ({ x, z, r: k === 2 ? 0.42 : k ? 0.18 : 0.15 })), ...level.signals.map(([x, z]) => ({ x, z, r: 0.12 })), ...(level.poles ?? []).map(([x, z]) => ({ x, z, r: 0.17 })), ...(level.signs ?? []).map(([x, z]) => ({ x, z, r: 0.08 })),
    ...level.bollards.map(([x, z]) => ({ x, z, r: 0.14 })), ...level.benches.flatMap(([x, z, a]) => [-0.5, 0.5].map((k) => ({ x: x - Math.sin(a) * k, z: z - Math.cos(a) * k, r: 0.5 }))),
    ...(level.band ? GEAR.flatMap(([x, z, turn, w, , d]) => [-1, 0, 1].map((k) => ({ ...onStage(level.band!, x + Math.cos(turn) * (w - d) * k, z - Math.sin(turn) * (w - d) * k), r: d + 0.05 }))) : []),
  ];
  return new People(data, traffic, {
    ground: (x, z) => physics.floor(x, z), road: (x, z, floor) => floor < land.height(x, z) + level.high * 0.5, seen,
    clear: (x0, z0, x1, z1) => physics.clearTo({ x: x0, y: land.height(x0, z0) + 1, z: z0 }, { x: x1, y: land.height(x1, z1) + 1, z: z1 }) === 1,
    open: (x0, z0, x1, z1) => physics.open({ x: x0, y: land.height(x0, z0) + 0.65, z: z0 }, { x: x1, y: land.height(x1, z1) + 0.65, z: z1 }),
  }, poles, random, level.band && new Band(level.band));
}
