/** Перевіряє запуск, консоль і FPS у Firefox з чистим профілем: node tools/firefox.mjs <url> <файл.png> */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), 'sumy-ff-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ff = spawn('/Applications/Firefox.app/Contents/MacOS/firefox', ['--no-remote', '--new-instance', '--profile', dir, '--remote-debugging-port=9333', '--width', '1440', '--height', '900', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0; const wait = new Map(), logs = [];
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => no(new Error(`${method}: немає відповіді`)), 15000); });
try {
  for (let i = 0; i < 60; i++) { try { ws = new WebSocket('ws://127.0.0.1:9333/session'); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); break; } catch { ws = null; await sleep(250); } }
  if (!ws) throw new Error('Firefox не відповів');
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const [ok, no] = wait.get(m.id); m.type === 'error' ? no(new Error(m.message)) : ok(m.result); } else if (m.method === 'log.entryAdded' && /error|warn/.test(m.params.level)) logs.push(`${m.params.level}: ${m.params.text?.slice(0, 300)}`); };
  await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
  const context = (await send('browsingContext.getTree')).contexts[0].context;
  await send('browsingContext.navigate', { context, url, wait: 'interactive' });
  const run = async (f) => { const r = await send('script.evaluate', { expression: `(async()=>{${f}})()`, target: { context }, awaitPromise: true }); if (r.type === 'exception') throw new Error(r.exceptionDetails.text); return r.result.value; };
  for (let i = 0; i < 100 && !(await run('return !!window.__game && __game.frames.length>5')); i++) { await sleep(150); if (i === 99) throw new Error(await run('return document.getElementById("status").textContent')); }
  await sleep(1500);
  console.log(await run('__game.paused=false;__game.autopilot=()=>({throttle:1,steer:0,handbrake:false}); const f=[];let l=performance.now(),s=l;await new Promise(r=>{const t=n=>{f.push(n-l);l=n;n-s<5000?requestAnimationFrame(t):r()};requestAnimationFrame(t)});const st=__renderer.stats();f.shift();return JSON.stringify({fps:+(1000*f.length/f.reduce((a,b)=>a+b,0)).toFixed(1),maxms:+Math.max(...f).toFixed(1),draws:st.drawCalls,backend:st.backend,canvas:st.width+"x"+st.height,visible:document.visibilityState})'));
  // Знімок сторінки у Firefox не бачить canvas відеокарти, тому копіюємо сам canvas одразу після малювання
  const png = await run('const c=document.querySelector("canvas"),k=document.createElement("canvas");k.width=1080;k.height=Math.round(1080*c.height/c.width);__game.tick(16);k.getContext("2d").drawImage(c,0,0,k.width,k.height);return k.toDataURL("image/png").split(",")[1]');
  writeFileSync(out, Buffer.from(png, 'base64'));
} catch (e) { console.log('ПОМИЛКА', e.message); process.exitCode = 1; } finally {
  console.log(logs.length ? `консоль: ${[...new Set(logs)].slice(0, 6).join('\n')}` : 'консоль чиста');
  ws?.close(); ff.kill(); await new Promise((r) => { ff.once('exit', r); setTimeout(r, 4000); }); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}
