/** Стискає build/city -> public/city: моделі Meshopt, картинки WebP, усе інше ще й gzip (.z). node tools/pack.mjs [частина назви] */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { joinPrimitives, meshopt, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const from = 'build/city', to = 'public/city', run = promisify(execFile), only = process.argv[2];
mkdirSync(to, { recursive: true }); await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const quiet = { debug() {}, info() {}, warn() {}, error: console.error };
const zip = (f, data) => writeFileSync(`${to}/${f}.z`, gzipSync(data, { level: 9 }));
const queue = readdirSync(from).filter((f) => (!only || f.includes(only)) && f !== 'level.json' && !/^(city|ground|light_|sun_)/.test(f)), pack = async (f) => {
  if (f.endsWith('.png')) {   // карти світла й нормалі стискаємо обережніше
    const q = /_light|_sun/.test(f) ? '90' : /_n\./.test(f) ? '90' : '86';
    await run('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', q, '-alpha_q', '95', `${from}/${f}`, '-o', `${to}/${f.replace('.png', '.webp')}`]);
  } else if (f.endsWith('.glb')) {
    if (['props.glb', 'car.glb', 'traffic.glb', 'people.glb'].includes(f)) { zip(f, readFileSync(`${from}/${f}`)); return; }   // квантування ховає масштаб у вузлах, а дерева беремо як голу геометрію
    const doc = (await io.read(`${from}/${f}`)).setLogger(quiet);
    if (f.endsWith('_ground.glb')) {   // земля лежить шарами з різницею 8 мм, тому положення лишаємо точними
      await doc.transform(weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR)/, quantizeTexcoord: 16, quantizeNormal: 10 }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    } else if (f.endsWith('_city.glb')) {   // будинки блоку: одна модель на матеріал, назва вузла каже, які індекси до якої клітинки належать
      await doc.transform(weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
      const root = doc.getRoot(), scene = root.listScenes()[0], by = new Map();
      for (const n of root.listNodes()) for (const p of n.getMesh().listPrimitives()) { const m = p.getMaterial().getName(); if (!by.has(m)) by.set(m, []); by.get(m).push({ cell: n.getName().replace('_hi', ''), p }); }
      const old = root.listNodes(), made = [...by].map(([m, list]) => { let at = 0; const name = [m, ...list.map(({ cell, p }) => `${cell}:${at}-${(at += p.getIndices().getCount())}`)].join(';'); return doc.createNode(name).setMesh(doc.createMesh(m).addPrimitive(list.length > 1 ? joinPrimitives(list.map((q) => q.p)) : list[0].p.clone())); });
      old.forEach((n) => { const mesh = n.getMesh(); n.dispose(); mesh.dispose(); }); made.forEach((n) => scene.addChild(n));
      await doc.transform(prune({ keepAttributes: true }), quantize({ quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 8, quantizationVolume: 'scene' }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    } else await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 8, quantizationVolume: 'mesh' }));   // «scene» дав би крок 3 см на все місто, і вікна провалювалися б у стіни
    zip(f, await io.writeBinary(doc));
  } else zip(f, readFileSync(`${from}/${f}`));
};
await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = queue.shift()); ) await pack(f); }));   // не більше чотирьох водночас, щоб не гальмувати комп'ютер
// перелік готових блоків і чи освітлює сонце крону кожного дерева: промінь до сонця проти стін будинків
{
  const level = JSON.parse(readFileSync(`${from}/level.json`, 'utf8')), tiles = readdirSync(from).flatMap((f) => { const m = /^t(\d+)_(\d+)\.json$/.exec(f); return m && existsSync(`${to}/t${m[1]}_${m[2]}_light.webp`) ? [[Number(m[1]), Number(m[2])]] : []; });
  const walls = tiles.flatMap(([i, j]) => JSON.parse(readFileSync(`${from}/t${i}_${j}.json`, 'utf8')).walls), C = 40, grid = new Map(), { x0, z0, step, w, y } = level.terrain, [sx, sy, sz] = level.toSun, far = 260, k2 = Math.hypot(sx, sz), ux = sx / k2, uz = sz / k2, rise = sy / k2;
  walls.forEach((q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 20)); const seen = new Set(); for (let i = 0; i <= n; i++) seen.add(`${Math.floor((q[0] + ((q[2] - q[0]) * i) / n) / C)},${Math.floor((q[1] + ((q[3] - q[1]) * i) / n) / C)}`); for (const c of seen) { if (!grid.has(c)) grid.set(c, []); grid.get(c).push(q); } });
  for (const t of level.trees) {
    const [x, z, s] = t, h = y[Math.round((z - z0) / step) * w + Math.round((x - x0) / step)] + 7 * s; let sunny = 1; const tried = new Set();
    for (let d = 0; d <= far && sunny; d += C / 2) for (let a = -1; a <= 1 && sunny; a++) for (let b = -1; b <= 1 && sunny; b++) { const c = `${Math.floor((x + ux * d) / C) + a},${Math.floor((z + uz * d) / C) + b}`; if (tried.has(c)) continue; tried.add(c); for (const q of grid.get(c) ?? []) { const ex = q[2] - q[0], ez = q[3] - q[1], det = ux * ez - uz * ex; if (Math.abs(det) < 1e-9) continue; const px = q[0] - x, pz = q[1] - z, r = (px * ez - pz * ex) / det, u = (px * uz - pz * ux) / det; if (r > 0 && r < far && u >= 0 && u <= 1 && h + r * rise < q[5]) { sunny = 0; break; } } }
    t[5] = sunny;
  }
  zip('level.json', JSON.stringify({ ...level, tiles })); console.log('блоків', tiles.length, 'дерев на сонці', level.trees.filter((t) => t[5]).length, 'з', level.trees.length);
  for (const f of readdirSync(to)) if (/\.(glb|json|bin)$|^(light|sun)_/.test(f)) rmSync(`${to}/${f}`);   // нестиснуті файли попередніх етапів
}
const size = (d) => readdirSync(d).reduce((a, f) => a + statSync(`${d}/${f}`).size, 0) / 1e6;
console.log(`${size(from).toFixed(1)} МБ -> ${size(to).toFixed(1)} МБ`); for (const f of readdirSync(to)) if (statSync(`${to}/${f}`).size > 3e5) console.log('  ', f, (statSync(`${to}/${f}`).size / 1e6).toFixed(2));
