/**
 * Вимірює гру в окремому вікні Chrome з чистим профілем (не чіпає твій профіль).
 *   node tools/measure.mjs <url> <тека для скриншотів> drive|parts|draws|shots|crash|keys [--uncapped]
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
  const place = (x, z, yaw) => run(`__game.autopilot=()=>({throttle:0,steer:0,handbrake:false}); __game.paused=false; __game.place(${x},${z},${yaw}); await new Promise(r=>setTimeout(r,900))`);
  // [назва, x, z, куди дивиться x, z, камера з салону]
  const VIEWS = [['1-start', 92, -4, -1, 0], ['2-altanka', -12, 15.5, 0.72, -0.69], ['3-behind', 40, 55, -0.88, -0.47], ['4-cabin', 60, -8, -0.9, -0.4, 1], ['5-museum', 95, 58, -0.93, -0.36], ['6-tsum', -100, -58, -0.72, 0.69], ['7-petropavlivska', -112, -34, -0.7, 0.7], ['8-back', -60, -70, 0.87, 0.5]];
  const START = ['92', '-4', 'Math.atan2(-1,0)'];
  /** Їде сам: тримається правої смуги найближчої вулиці */
  const PILOT = 'const g=__game;g.autopilot=()=>{const p=g.vehicle.pose().p,q=g.vehicle.pose().q,fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y),l=g.roads.lane(p.x+fx*13,p.z+fz*13,fx,fz);const a=Math.atan2(l.x-p.x,l.z-p.z)-Math.atan2(fx,fz),e=Math.atan2(Math.sin(a),Math.cos(a));return {throttle:g.vehicle.speed<14?0.8:0,steer:Math.max(-1,Math.min(1,e*2.6)),handbrake:false}};';
  if (mode === 'drive') {
    await place(...START); console.log('стоїть', JSON.stringify(await run(`${FPS} const a=await fps(4); return {...a,...st()}`)));
    console.log('їде  ', JSON.stringify(await run(`${FPS} ${PILOT} let mx=0; const iv=setInterval(()=>{mx=Math.max(mx,__renderer.stats().drawCalls)},400); const a=await fps(16); clearInterval(iv); const p=g.vehicle.pose().p; return {...a,maxDraws:mx,x:+p.x.toFixed(0),z:+p.z.toFixed(0)}`)));
  } else if (mode === 'parts') {
    await place(...START); const all = { reflections: true, bloom: true, shadows: true, lod: true };
    for (const [n, q] of [['усе', {}], ['без відбиттів', { reflections: false }], ['без bloom', { bloom: false }], ['без тіней', { shadows: false }], ['без LOD', { lod: false }], ['усе ще раз', {}]])
      console.log(n.padEnd(15), JSON.stringify(await run(`${FPS} __renderer.setQuality(${JSON.stringify({ ...all, ...q })}); await new Promise(r=>setTimeout(r,1200)); const a=await fps(3); const s=st(); return {fps:a.fps,cpuMs:a.cpuMs,draws:s.draws,canvas:s.canvas}`)));
  } else if (mode === 'draws') {   // з чого складаються виклики малювання
    await place(...START);
    console.log(await run(`const snap=__renderer.debugger.capture(),o={},by=new Map(),walk=(n,path)=>{by.set(n.uid,[n,path]);for(const c of n.children)walk(c,path+'/'+(c.label||''))};walk(__renderer.view.root,'');
      for(const b of snap.batches)for(const p of b.passes)for(const d of p.draws){const [n,path]=by.get(d.sourceMeshIds[0])??[null,'?'];const what=!n?'?':/_hi/.test(path)?'місто зблизька':/_lo/.test(path)?'місто здалеку':n.castShadow?'машина':path.split('/').length>3?'земля, альтанка':'дерева, ліхтарі';const k=p.name.padEnd(12)+what;(o[k]??={n:0,mats:{}}).n++;const m=n?.material?.label||n?.material?.uid;o[k].mats[m]=(o[k].mats[m]??0)+1}
      return Object.entries(o).map(([k,v])=>k+' '+v.n+' '+JSON.stringify(v.mats)).join('\\n')`));
  } else if (mode === 'crash' || mode.startsWith('crash=')) {   // удари: crash або crash=назва,назва; кожен з новою машиною
    const pick = mode.split('=')[1]?.split(',');
    // [назва, км/год, кут до стіни, секунд після удару, камера відносно машини x, y, z, перед ліхтарем?]
const CASES = [['front-30', 30, 0, 1, 3.0, 1.7, 4.6], ['front-80', 80, 0, 0.14, 5.4, 1.5, 0.6], ['front-80-after', 80, 0, 1, 3.0, 1.9, 4.6], ['scrape', 60, 1.25, 0.4, 2.6, 2.1, -5], ['scrape-after', 60, 1.25, 1.2, -4.6, 1.4, 1.6], ['rear-50', -50, 0, 1, 3.2, 1.8, -4.6], ['cabin-50', 50, 0, 1.2, 'cabin'], ['pole-50', 50, 0, 1.5, 2.6, 1.8, 4.6, 1]];
    for (const [n, kmh, yaw, after, cx, cy, cz, pole] of CASES) {
      if (pick && !pick.includes(n)) continue;
      await send('Page.navigate', { url }); await sleep(300);
      for (let i = 0; i < 200 && !(await run('return !!window.__game && __game.frames.length>10')); i++) await sleep(50);
      const info = await run(`const L=await (await fetch('/city/level.json')).json(),g=__game; const pts=[...L.trees,...L.lamps,...L.signals,...L.benches,...L.bollards];
        const free=(x,z,ux,uz,l,skip)=>pts.every(p=>{if(p===skip)return true;const a=(p[0]-x)*ux+(p[1]-z)*uz,b=Math.abs(-(p[0]-x)*uz+(p[1]-z)*ux);return a<-6||a>l||b>3.2})&&L.walls.every(w=>{if(w===skip)return true;for(let t=0;t<=1;t+=.05){const px=w[0]+(w[2]-w[0])*t,pz=w[1]+(w[3]-w[1])*t,a=(px-x)*ux+(pz-z)*uz,b=Math.abs(-(px-x)*uz+(pz-z)*ux);if(a>-6&&a<l-1&&b<3.2)return false}return true});
        let spot=null; const yaw=${yaw}, D=9, inside=(x,z)=>x>L.play[0]+6&&x<L.play[2]-6&&z>L.play[1]+6&&z<L.play[3]-6;
        if(${!!pole}){for(const p of L.lamps)if(p[3]===0&&inside(p[0],p[1])){for(let k=0;k<12&&!spot;k++){const h=k*.5236,ux=Math.sin(h),uz=Math.cos(h),x=p[0]-ux*D+uz*-.45,z=p[1]-uz*D+ux*.45;if(free(x,z,ux,uz,D+4,p))spot={x,z,h}}if(spot)break}}
        else for(const w of L.walls){const l=Math.hypot(w[2]-w[0],w[3]-w[1]);const mx=(w[0]+w[2])/2,mz=(w[1]+w[3])/2;if(l<24||w[4]>g.physics.terrain.height(mx,mz))continue;for(const s of [1,-1]){const nx=-(w[3]-w[1])/l*s,nz=(w[2]-w[0])/l*s,h=Math.atan2(-nx,-nz)+yaw,d=yaw?3.4:D,ux=Math.sin(h),uz=Math.cos(h),x=mx+nx*d-(yaw?ux*8:0),z=mz+nz*d-(yaw?uz*8:0)+0;if(inside(x,z)&&free(x,z,-nx,-nz,yaw?2:D,w)&&(!yaw||free(x,z,ux,uz,15,w))){spot={x,z,h};break}}if(spot)break}
        if(!spot)return 'немає місця'; const back=${kmh < 0}; g.autopilot=()=>({throttle:0,steer:0,handbrake:false}); g.place(spot.x,spot.z,spot.h+(back?Math.PI:0)); g.camera.cabin=${cx === 'cabin'};
        if(${cx !== 'cabin'}){const rot=(q,v)=>{const tx=2*(q.y*v.z-q.z*v.y),ty=2*(q.z*v.x-q.x*v.z),tz=2*(q.x*v.y-q.y*v.x);return{x:v.x+q.w*tx+q.y*tz-q.z*ty,y:v.y+q.w*ty+q.z*tx-q.x*tz,z:v.z+q.w*tz+q.x*ty-q.y*tx}};g.camera.update=(c)=>{const f=rot(c.q,{x:0,y:0,z:1}),a=Math.atan2(f.x,f.z),s=Math.sin(a),k=Math.cos(a),x=${+cx || 0},z=${cz ?? 0};return{eye:{x:c.p.x+x*k+z*s,y:c.p.y-.55+${cy ?? 0},z:c.p.z-x*s+z*k},target:{x:c.p.x,y:c.p.y+.05,z:c.p.z},fov:46}}}
        await new Promise(r=>setTimeout(r,500)); const f=${kmh}/3.6; g.frames.length=0; g.cpu.length=0; g.vehicle.body.setLinvel({x:Math.sin(spot.h)*Math.abs(f),y:0,z:Math.cos(spot.h)*Math.abs(f)},true);
        const t0=performance.now(); while(g.damage.health===1&&performance.now()-t0<3000)await new Promise(r=>requestAnimationFrame(r)); await new Promise(r=>setTimeout(r,${after * 1000}));
        ${after < 1 ? 'g.paused=true;' : pole ? '' : 'g.place(100,-6,-1.2); await new Promise(r=>setTimeout(r,700));'} return JSON.stringify({parts:g.damage.parts.join(''),glass:g.damage.glass.join(''),lamps:g.damage.lamps.map(Number).join(''),health:+g.damage.health.toFixed(2),maxFrame:+Math.max(...g.frames).toFixed(1),maxCpu:+Math.max(...g.cpu).toFixed(1),draws:__renderer.stats().drawCalls})`);
      console.log(n.padEnd(15), info); if (after < 1) await run('__renderer.hud.visible=false; await new Promise(r=>setTimeout(r,60))'); await shot('crash-' + n);
    }
  } else if (mode === 'keys') {   // справжні натискання клавіш
    const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: code }), hold = async (codes, ms) => { for (const c of codes) await key('keyDown', c); await sleep(ms); for (const c of codes) await key('keyUp', c); };
    const st = () => run('const v=__game.vehicle,p=v.pose().p;return {kmh:+(v.speed*3.6).toFixed(0),x:+p.x.toFixed(1),z:+p.z.toFixed(1),cabin:__game.camera.cabin,debug:__game.debug}');
    const say = async (n) => console.log(n.padEnd(14), JSON.stringify(await st()));
    await say('старт'); await hold(['KeyW'], 2500); await say('W 2.5 с'); await hold(['KeyW', 'KeyA'], 500); await say('W+A 0.5 с'); await hold(['Space'], 2500); await say('пробіл 2.5 с');
    await hold(['KeyR'], 60); await sleep(300); await say('R'); await hold(['ArrowDown'], 1800); await say('стрілка вниз'); await hold(['KeyC'], 60); await hold(['F3'], 60); await sleep(200); await say('C, F3'); await shot('keys-cabin-f3');
    await hold(['Escape'], 60); await sleep(200); const paused = await run('return __game.paused'); await shot('keys-pause'); await hold(['Escape'], 60); await sleep(200); console.log('Esc двічі'.padEnd(14), JSON.stringify([paused, await run('return __game.paused')]));
  } else if (mode.startsWith('eye=')) {   // вільна камера: eye=назва:x,y,z:x,y,z/назва:...
    for (const v of mode.slice(4).split('/')) { const [n, a, b] = v.split(':'), p = (t) => { const [x, y, z] = t.split(',').map(Number); return JSON.stringify({ x, y, z }); }; await run(`__game.autopilot=()=>({throttle:0,steer:0,handbrake:true}); __game.camera.update=()=>({eye:${p(a)},target:${p(b)},fov:50}); await new Promise(r=>setTimeout(r,900))`); await shot(n); }
  } else {   // shots або shots=2,4
    const pick = mode.split('=')[1]?.split(',');
    for (const [n, x, z, dx, dz, cab] of VIEWS) { if (pick && !pick.includes(n[0])) continue; await run(`__game.camera.cabin=${!!cab}`); await place(x, z, `Math.atan2(${dx},${dz})`); await shot(n); }
  }
} catch (e) { console.log('ПОМИЛКА', e.message); process.exitCode = 1; } finally {
  console.log(errors.length ? `консоль: ${errors.length}\n${[...new Set(errors)].slice(0, 8).join('\n')}` : 'консоль чиста');
  ws?.close(); chrome.kill(); await new Promise((r) => { chrome.once('exit', r); setTimeout(r, 3000); }); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}
