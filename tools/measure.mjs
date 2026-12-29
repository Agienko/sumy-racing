/**
 * Вимірює гру в окремому вікні Chrome з чистим профілем (не чіпає твій профіль).
 *   node tools/measure.mjs <url> <тека для скриншотів> drive|parts|shots|keys [--uncapped]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, mode = 'drive', ...flags] = process.argv.slice(2);
const uncapped = flags.includes('--uncapped'), dir = mkdtempSync(join(tmpdir(), 'sumy-chrome-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--window-size=1440,900', '--window-position=0,0',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion',
  ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let ws, id = 0; const wait = new Map(), errors = [];
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expression) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const shot = async (name) => writeFileSync(join(out, `${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64'));
/** Кадри рахуємо самі, через requestAnimationFrame, незалежно від гри */
const FPS = `const fps=(sec)=>new Promise(res=>{const f=[];let l=performance.now(),s=l;const n0=__game.cpu.length;const t=(n)=>{f.push(n-l);l=n;if(n-s<sec*1000)requestAnimationFrame(t);else{f.shift();const a=[...f].sort((x,y)=>x-y);const c=__game.cpu.slice(-Math.min(f.length,600));res({fps:+(1000*f.length/f.reduce((x,y)=>x+y,0)).toFixed(1),p99ms:+a[Math.floor(a.length*.99)].toFixed(1),maxms:+a.at(-1).toFixed(1),cpuMs:+(c.reduce((x,y)=>x+y,0)/c.length).toFixed(2),frames:f.length})}};requestAnimationFrame(t)});const st=()=>{const s=__renderer.stats();const c=document.querySelector('canvas');return {draws:s.drawCalls,...s.byPass,meshes:s.meshes,backend:s.backend,canvas:c.width+'x'+c.height}};`;
try {
  const base = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/([^/]+)\//); if (m) ok(m[1]); }); setTimeout(() => no(new Error('Chrome не запустився')), 15000); });
  let page; for (let i = 0; i < 40 && !page; i++) { page = (await (await fetch(`http://${base}/json`)).json()).find((t) => t.type === 'page'); if (!page) await sleep(100); }
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) errors.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 600)}`); else if (m.method === 'Log.entryAdded' && m.params.entry.level !== 'info') errors.push(`${m.params.entry.level}: ${m.params.entry.text.slice(0, 400)} ${m.params.entry.url ?? ''}`); };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  const t0 = Date.now(); await send('Page.navigate', { url });
  for (let i = 0; i < 200 && !(await run('return !!window.__game && __game.frames.length>3')); i++) { await sleep(100); if (i === 199) throw new Error('Гра не запустилась: ' + (await run('return document.getElementById("status").textContent'))); }
  console.log(`завантаження ${Date.now() - t0} мс`); await sleep(1500);
  const place = (x, z, yaw = 'Math.PI') => run(`__game.autopilot=()=>({throttle:0,steer:0,handbrake:false}); __game.vehicle.reset(${x},${z},${yaw}); __game.camera.snap(); await new Promise(r=>setTimeout(r,900))`);
  if (mode === 'drive') {
    await place(2, 122); console.log('стоїть', JSON.stringify(await run(`${FPS} const a=await fps(4); return {...a,...st()}`)));
    console.log('їде  ', JSON.stringify(await run(`${FPS} __game.autopilot=()=>({throttle:1,steer:0,handbrake:false}); let mx=0; const iv=setInterval(()=>{mx=Math.max(mx,__renderer.stats().drawCalls)},400); const a=await fps(8); clearInterval(iv); return {...a,maxDraws:mx,z:+__game.vehicle.pose().p.z.toFixed(0)}`)));
  } else if (mode === 'parts') {
    await place(2, 122); const all = { reflections: true, bloom: true, shadows: true, lod: true };
    for (const [n, q] of [['усе', {}], ['без відбиттів', { reflections: false }], ['без bloom', { bloom: false }], ['без тіней', { shadows: false }], ['без LOD', { lod: false }], ['усе ще раз', {}]])
      console.log(n.padEnd(15), JSON.stringify(await run(`${FPS} __renderer.setQuality(${JSON.stringify({ ...all, ...q })}); await new Promise(r=>setTimeout(r,1200)); const a=await fps(3); const s=st(); return {fps:a.fps,cpuMs:a.cpuMs,draws:s.draws,canvas:s.canvas}`)));
  } else if (mode === 'keys') {   // справжні натискання клавіш
    const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: code }), hold = async (codes, ms) => { for (const c of codes) await key('keyDown', c); await sleep(ms); for (const c of codes) await key('keyUp', c); };
    const st = () => run('const v=__game.vehicle,p=v.pose().p;return {kmh:+(v.speed*3.6).toFixed(0),x:+p.x.toFixed(1),z:+p.z.toFixed(1),cabin:__game.camera.cabin,debug:__game.debug}');
    const say = async (n) => console.log(n.padEnd(14), JSON.stringify(await st()));
    await say('старт'); await hold(['KeyW'], 2500); await say('W 2.5 с'); await hold(['KeyW', 'KeyA'], 500); await say('W+A 0.5 с'); await hold(['Space'], 2500); await say('пробіл 2.5 с');
    await hold(['KeyR'], 60); await sleep(300); await say('R'); await hold(['ArrowDown'], 1800); await say('стрілка вниз'); await hold(['KeyC'], 60); await hold(['F3'], 60); await sleep(200); await say('C, F3');
  } else {
    await shot('1-start'); await place(-2, 60); await shot('2-street');
    await run(`__game.vehicle.reset(0,96,Math.PI);__game.camera.snap();__game.autopilot=(()=>{let s=null;return t=>{s??=t;const d=t-s;return d<2.6?{throttle:1,steer:0,handbrake:false}:{throttle:0,steer:1,handbrake:true}}})(); await new Promise(r=>setTimeout(r,3500))`); await shot('3-drift');
    await place(2, 100); await run('__game.camera.cabin=true; __game.debug=true; await new Promise(r=>setTimeout(r,1300))'); await shot('4-cabin-f3'); await run('__game.camera.cabin=false; __game.debug=false');
    await place(12, 171); await shot('5-crates'); await run(`__game.autopilot=()=>({throttle:1,steer:0,handbrake:false}); await new Promise(r=>setTimeout(r,2300))`); await shot('6-crash');
    await place(0, 100, 'Math.PI/2+.5'); await shot('7-side');
  }
} catch (e) { console.log('ПОМИЛКА', e.message); process.exitCode = 1; } finally {
  console.log(errors.length ? `консоль: ${errors.length}\n${[...new Set(errors)].slice(0, 8).join('\n')}` : 'консоль чиста');
  ws?.close(); chrome.kill(); await new Promise((r) => { chrome.once('exit', r); setTimeout(r, 3000); }); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}
