/** Стискає build/city -> public/city: моделі Meshopt, картинки WebP. node tools/pack.mjs */
import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const from = 'build/city', to = 'public/city', run = promisify(execFile), only = process.argv[2];
mkdirSync(to, { recursive: true }); await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const quiet = { debug() {}, info() {}, warn() {}, error: console.error };
await Promise.all(readdirSync(from).filter((f) => !only || f.includes(only)).map(async (f) => {
  if (f.endsWith('.png')) {   // карти світла й нормалі стискаємо обережніше
    const q = /^light|^sun/.test(f) ? '94' : /_n\./.test(f) ? '90' : '86';
    await run('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', q, '-alpha_q', '95', `${from}/${f}`, '-o', `${to}/${f.replace('.png', '.webp')}`]);
  } else if (f.endsWith('.glb')) {
    if (f === 'props.glb' || f === 'car.glb') { copyFileSync(`${from}/${f}`, `${to}/${f}`); return; }   // квантування ховає масштаб у вузлах, а дерева беремо як голу геометрію
    const doc = (await io.read(`${from}/${f}`)).setLogger(quiet);
    await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 8, quantizationVolume: 'scene' }));
    await io.write(`${to}/${f}`, doc);
  } else copyFileSync(`${from}/${f}`, `${to}/${f}`);
}));
const size = (d) => readdirSync(d).reduce((a, f) => a + statSync(`${d}/${f}`).size, 0) / 1e6;
console.log(`${size(from).toFixed(1)} МБ -> ${size(to).toFixed(1)} МБ`); for (const f of readdirSync(to)) if (statSync(`${to}/${f}`).size > 3e5) console.log('  ', f, (statSync(`${to}/${f}`).size / 1e6).toFixed(2));
