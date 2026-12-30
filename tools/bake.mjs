/**
 * Рахує місто в Blender: спершу спрощене цілком, потім блоки кількома процесами.
 *   node tools/bake.mjs [семпли=64] [models] [tiles=0_0,1_0] [rest] [jobs=1] [pause=6] [base] [notex] [keep] [clean]
 * Кожен блок рахує окремий процес із низьким пріоритетом і паузою після нього, щоб комп'ютером можна було користуватися. rest: лише блоки, яких ще немає.
 * keep: лишити масштаб яскравості попереднього запікання, щоб можна було перерахувати base і лише змінені блоки.
 * clean: лише прибрати зерно зі стін у вже готових картах світла (один раз: повторно розмиє ще дужче).
 * models: лише моделі й дані без запікання світла. tiles: лише ці блоки (спрощене місто вже має бути готове).
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';

const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1), flags = args.filter((a) => /^(models|notex|keep|clean)$/.test(a)), spp = args.find((a) => /^\d+$/.test(a)) ?? '64';
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender', t0 = Date.now();
const run = (list) => new Promise((ok, no) => {
  const p = spawn('nice', ['-n', '15', BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '-P', 'tools/blender/center.py', '--', ...list]), show = (d) => { for (const l of String(d).split('\n')) if (/^\[center|Error|error|Traceback|File "/.test(l)) console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), l); };
  p.stdout.on('data', show); p.stderr.on('data', show); p.on('exit', (c) => (c ? no(new Error(`Blender: код ${c}`)) : ok()));
});
if (!opt('tiles') && !args.includes('rest')) await run(['base', spp, ...flags]);
if (!args.includes('base')) {
  const { view: [x0, y0, x1, y1], tile } = JSON.parse(readFileSync('tools/map/areas.json', 'utf8')).center, all = [];
  for (let j = 0; y0 + j * tile < y1; j++) for (let i = 0; x0 + i * tile < x1; i++) all.push(`${i}_${j}`);
  const time = (f) => (existsSync(f) ? statSync(f).mtimeMs : 0), fresh = (k) => time(`build/city/t${k}_light.png`) > time('build/center.pkl'), wait = (sec) => new Promise((ok) => setTimeout(ok, sec * 1000));
  const todo = (opt('tiles')?.split(',') ?? all).filter((k) => !args.includes('rest') || !fresh(k)), jobs = Math.min(Number(opt('jobs') ?? 1), todo.length), rest = Number(opt('pause') ?? (flags.includes('models') ? 0 : 6));
  /** Скільки пам'яті вільно, %. Лише macOS; деінде не перевіряємо */
  const free = () => { try { return Number(/percentage: (\d+)/.exec(execFileSync('memory_pressure', { encoding: 'utf8' }))?.[1] ?? 100); } catch { return 100; } };
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { for (let k; (k = todo[next++]); await wait(rest)) { while (free() < 30) { console.log('мало пам\'яті, чекаю'); await wait(20); } await run(['tiles', k, spp, ...flags]); console.log(`блок ${k} готовий, лишилося ${todo.length - next}`); } }));
}
console.log('готово за', ((Date.now() - t0) / 1000).toFixed(0), 'с');
