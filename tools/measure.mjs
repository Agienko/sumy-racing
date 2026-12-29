/**
 * Вимірює гру в окремому вікні Chrome з чистим профілем (не чіпає твій профіль).
 *   node tools/measure.mjs <url> <тека для скриншотів> drive|stream|smooth|tour|parts|draws|shots|crash|traffic|people|keys|menu|quality|weak|hitch|sound [--uncapped]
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
  if (mode === 'stream') console.log('перше завантаження, МБ', JSON.stringify(await run(`const r=performance.getEntriesByType('resource');return {місто:+(r.filter(e=>e.name.includes('/city/')).reduce((a,e)=>a+e.encodedBodySize,0)/1e6).toFixed(1),усе:+(r.reduce((a,e)=>a+e.encodedBodySize,0)/1e6).toFixed(1),файлів:r.length}`)));
  const place = (x, z, yaw) => run(`__game.autopilot=()=>({throttle:0,steer:0,handbrake:false}); __game.paused=false; __game.place(${x},${z},${yaw}); await new Promise(r=>setTimeout(r,900))`);
  // [назва, x, z, куди дивиться x, z, камера з салону]
  const VIEWS = [['1-start', 92, -4, -1, 0], ['2-altanka', -12, 15.5, 0.72, -0.69], ['3-behind', 40, 55, -0.88, -0.47], ['4-cabin', 60, -8, -0.9, -0.4, 1], ['5-museum', 95, 58, -0.93, -0.36], ['6-tsum', -100, -58, -0.72, 0.69], ['7-petropavlivska', -112, -34, -0.7, 0.7], ['8-back', -60, -70, 0.87, 0.5]];
  const TOUR = [['kharkivska', 215, 12, 0.93, 0.36], ['psel', 215, 12, 0.93, 0.36, 300, 2, 120, 250, 5, 10], ['spaso', 158, -195, 0, -1, 32, 2, -250, 88, 19, -267], ['soborna', 158, -195, 0, -1, 8, 1.7, -222, 60, 7, -300], ['soborna-2', 158, -195, 0, -1, 60, 1.7, -297, 119, 7, -386], ['rotunda', 158, -195, 0, -1, 68, 2, -305, 88, 7, -317], ['spaso-close', 158, -195, 0, -1, 92, 2, -228, 97, 14, -262], ['voskr', 60, -500, 0.6, -0.8, 60, 2, -505, 99, 10, -555], ['troitsky', 1140, -1190, 0, 1, 1226, 2, -1114, 1212, 9, -1147], ['shevchenka', 430, -700, 0.1, -1], ['nezalezhnosti', 480, -600, -0.5, -0.8], ['kharkivska-east', 460, 140, 0.8, 0.6],
    ['museum', -12, 15.5, 0.72, -0.69, -22, 2.5, 30, -46, 5, 34], ['sadko', 150, 4, 0.95, 0.3, 152, 3.5, -40, 112, 1.5, -54], ['sadko-close', 150, 4, 0.95, 0.3, 118, 5.5, -44, 106.7, 4, -51.3], ['sugar', -112, -34, -0.7, 0.7, -194, 1.9, -104, -188.1, 1.3, -108.9], ['sugar-2', -112, -34, -0.7, 0.7, -182, 2.1, -115, -188.1, 1.3, -108.9],
    ['bridge', 215, 12, 0.93, 0.36, 262, 1.6, 34, 272, .6, 41], ['parapet', 215, 12, 0.93, 0.36, 285, 2.2, -62, 266, 0, -14], ['parapet-2', 460, 140, 0.8, 0.6, 430, 2.4, -98, 385, 0, -60],
    ['arch', -14.5, -50, .481, -.877], ['arch-in', -8.7, -61.5, .481, -.877], ['arch-front', 92, -4, -1, 0, -6, 2.2, -28, 4, 6, -62], ['arch-near', 92, -4, -1, 0, -15, 1.9, -50, -6, 3.4, -66], ['arch-yard', 92, -4, -1, 0, 1, 2, -79, -7, 3.4, -63],
    ['market', -145, -625, -0.7, -0.7, -150, 3, -625, -215, 6, -690], ['market-top', -145, -625, -0.7, -0.7, -120, 50, -590, -220, 4, -705], ['kyiv', -290, -240, 0.7, -0.7, -305, 3, -235, -262, 9, -285], ['kyiv-top', -290, -240, 0.7, -0.7, -310, 26, -225, -235, 8, -310]];
  const START = ['92', '-4', 'Math.atan2(-1,0)'];
  /** Їде сам: тримається правої смуги найближчої вулиці */
  const PILOT = 'const g=__game;g.autopilot=()=>{const p=g.vehicle.pose().p,q=g.vehicle.pose().q,fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y),l=g.roads.lane(p.x+fx*13,p.z+fz*13,fx,fz);const a=Math.atan2(l.x-p.x,l.z-p.z)-Math.atan2(fx,fz),e=Math.atan2(Math.sin(a),Math.cos(a));return {throttle:g.vehicle.speed<14?0.8:0,steer:Math.max(-1,Math.min(1,e*2.6)),handbrake:false}};';
  if (mode === 'drive') {
    await place(...START); console.log('стоїть', JSON.stringify(await run(`${FPS} const a=await fps(4); return {...a,...st()}`)));
    console.log('їде  ', JSON.stringify(await run(`${FPS} ${PILOT} let mx=0; const iv=setInterval(()=>{mx=Math.max(mx,__renderer.stats().drawCalls)},400); const a=await fps(16); clearInterval(iv); const p=g.vehicle.pose().p; return {...a,maxDraws:mx,x:+p.x.toFixed(0),z:+p.z.toFixed(0)}`)));
  } else if (mode === 'smooth') {   // повний газ 20 с: чи рівно рухаються машина й камера на екрані
    for (const [n, x, z, dx, dz] of [['Харківська', 150, 4, 0.95, 0.3], ['назад', 700, 330, -0.9, -0.4], ['Соборна', 158, -195, 0, -1]]) {
      await place(x, z, `Math.atan2(${dx},${dz})`);
      console.log(n, JSON.stringify(await run(`const g=__game,rows=[];g.autopilot=()=>{g.traffic.cars.length=0;const p=g.vehicle.pose().p,q=g.vehicle.pose().q,fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y),l=g.roads.lane(p.x+fx*22,p.z+fz*22,fx,fz);const a=Math.atan2(l.x-p.x,l.z-p.z)-Math.atan2(fx,fz),e=Math.atan2(Math.sin(a),Math.cos(a));return {throttle:1,steer:Math.max(-1,Math.min(1,e*4)),handbrake:false}};
      const R=__renderer,old=R.render;let last=performance.now();R.render=function(s){const now=performance.now(),e=s.camera.eye,p=s.car.p,T=s.camera.target;rows.push({t:now,ms:now-last,dt:s.dt*1000,d:Math.hypot(e.x-p.x,e.z-p.z),fov:s.camera.fov,up:e.y-p.y,pitch:Math.atan2(T.y-e.y,Math.hypot(T.x-e.x,T.z-e.z))*57.3,x:p.x,z:p.z,v:s.speedKmh,acc:g.acc});last=now;return old.call(this,s)};
      await new Promise(r=>setTimeout(r,14000));delete R.render;
      const out=[];let mv=0;for(let i=2;i<rows.length;i++){const a=rows[i-2],b=rows[i-1],c=rows[i];mv=Math.max(mv,c.v);const jp=Math.abs(c.pitch-2*b.pitch+a.pitch),ju=Math.abs(c.up-2*b.up+a.up),jd=Math.abs(c.d-2*b.d+a.d),jf=Math.abs(c.fov-2*b.fov+a.fov),step=Math.hypot(c.x-b.x,c.z-b.z)/(c.dt/1000||1)*3.6-c.v;if(c.ms>20||jp>.25||ju>.02||jd>.04||jf>.1||Math.abs(step)>12)out.push([((c.t-rows[0].t)/1000).toFixed(2),c.v.toFixed(0),'x'+c.x.toFixed(0),'ms'+c.ms.toFixed(0),'pitch'+jp.toFixed(2),'up'+ju.toFixed(3),'d'+jd.toFixed(3),'кут'+jf.toFixed(2),'крок'+step.toFixed(0)].join(' '))}
      const rng=(k)=>{const v=rows.slice(60).map(r=>r[k]);return [Math.min(...v).toFixed(2),Math.max(...v).toFixed(2)]};
      return {кадрів:rows.length,макс:mv.toFixed(0),ривків:out.length,up:rng('up'),pitch:rng('pitch'),d:rng('d'),кут:rng('fov'),перші:out.slice(0,40)}`), null, 1));
    }
  } else if (mode === 'hitch') {   // довгі кадри від першої секунди: що саме в них робилося
    console.log(await run(`${PILOT} g.paused=false;const out=[],R=__renderer,T0=performance.now();let marks=[];const wrap=(o,k,n)=>{const f=o[k];o[k]=function(...a){const s=performance.now(),r=f.apply(this,a),d=performance.now()-s;if(d>3)marks.push(n+' '+d.toFixed(0));return r}};
      wrap(R.app,'render','рендер');wrap(R,'refill','refill');wrap(R.far,'update','far');wrap(R,'scatter','scatter');wrap(g.tiles,'update','блоки');wrap(g.traffic,'step','потік');wrap(g.people,'step','люди');wrap(g.physics,'step','фізика');wrap(R.traffic,'update','машини');wrap(R.people,'update','постаті');wrap(R.car,'update','авто');wrap(g,'tick','кадр');
      const gl=R.app.renderer.gl;if(gl){wrap(gl,'linkProgram','link');wrap(gl,'getProgramParameter','program');wrap(gl,'texImage2D','tex');wrap(gl,'texSubImage2D','texsub');wrap(gl,'bufferData','buf');wrap(gl,'getUniformBlockIndex','ubo')}
      const dev=R.app.renderer.gpu?.device;if(dev){wrap(dev,'createRenderPipeline','pipeline');wrap(dev,'createShaderModule','shader');wrap(dev.queue,'copyExternalImageToTexture','tex');wrap(dev.queue,'writeBuffer','buf')}
      let last=performance.now();await new Promise(res=>{const t=n=>{const d=n-last;last=n;if(d>17||marks.length>1)out.push(((n-T0)/1000).toFixed(2)+'c '+d.toFixed(0)+'мс ['+marks.join(', ')+']');marks=[];n-T0<26000?requestAnimationFrame(t):res()};requestAnimationFrame(t)});return out.slice(0,45).join('\\n')`));
  } else if (mode === 'stream') {   // їзда через блоки: Харківський міст і проспект Шевченка, повний газ
    for (const [n, x, z, dx, dz, sec] of [['Харківська', 150, 4, 0.95, 0.3, 19], ['Шевченка', 428, -640, 0.1, -1, 16], ['Псел назад', 480, 158, -0.8, -0.6, 19]]) {
      await place(x, z, `Math.atan2(${dx},${dz})`);
      console.log(n.padEnd(12), JSON.stringify(await run(`${FPS} ${PILOT.replace('<14?', '<24?').replaceAll('*13', '*18')} let mx=0,tl=new Set(),top=0; const iv=setInterval(()=>{mx=Math.max(mx,__renderer.stats().drawCalls);for(const k of g.tiles.loaded)tl.add(k);top=Math.max(top,g.vehicle.speed*3.6)},400); g.frames.length=0; const a=await fps(${sec}); clearInterval(iv); const p=g.vehicle.pose().p; return {...a,maxDraws:mx,блоків:tl.size,зараз:g.tiles.count,кмгод:+top.toFixed(0),x:+p.x.toFixed(0),z:+p.z.toFixed(0),МБ:Math.round((performance.memory?.usedJSHeapSize??0)/1e6)}`)));
    }
    console.log('у воді', JSON.stringify(await run(`const g=__game; g.autopilot=()=>({throttle:0,steer:0,handbrake:false}); g.place(260,75,0); await new Promise(r=>setTimeout(r,3500)); const p=g.vehicle.pose().p; return {'над землею':+(p.y-g.physics.terrain.height(p.x,p.z)).toFixed(2),'до осі вулиці':+Math.hypot(g.roads.nearest(p.x,p.z).x-p.x,g.roads.nearest(p.x,p.z).z-p.z).toFixed(1),x:+p.x.toFixed(0),y:+p.y.toFixed(1),z:+p.z.toFixed(0),street:g.roads.nearest(p.x,p.z).street.name}`)));
    const net = await run(`return performance.getEntriesByType('resource').filter(r=>r.name.includes('/city/')).reduce((a,r)=>a+(r.encodedBodySize||0),0)/1e6`); console.log('завантажено файлів міста, МБ', net.toFixed(1));
  } else if (mode === 'tour' || mode.startsWith('tour=')) {   // нові місця етапу 5
    const pick = mode.split('=')[1]?.split(',');
    // [назва, машина x, z, куди дивиться, камера x, y над дорогою, z, ціль x, y, z] без камери = звичайна
    for (const [n, x, z, dx, dz, ...c] of TOUR) {
      if (pick && !pick.includes(n)) continue;
      await place(x, z, `Math.atan2(${dx},${dz})`); const was = await run('return __game.camera.update===Object.getPrototypeOf(__game.camera).update');
      if (c.length) await run(`const T=__game.physics.terrain;__game.camera.update=()=>({eye:{x:${c[0]},y:T.height(${c[0]},${c[2]})+${c[1]},z:${c[2]}},target:{x:${c[3]},y:T.height(${c[3]},${c[5]})+${c[4]},z:${c[5]}},fov:55})`); else if (!was) await run('delete __game.camera.update');
      await sleep(2200); await shot(n); console.log(n.padEnd(14), JSON.stringify(await run(`const s=__renderer.stats();return {draws:s.drawCalls,...s.byPass,tiles:__game.tiles.count,street:__game.street}`)));
    }
  } else if (mode === 'parts') {
    await place(...START); const all = { mirror: 0.5, bloom: true, shadows: 'high', detail: 1, resolution: 1 };
    for (const [n, q] of [['усе', {}], ['без відбиттів', { mirror: 0 }], ['без bloom', { bloom: false }], ['без тіней', { shadows: null }], ['без LOD', { detail: 9 }], ['усе ще раз', {}]])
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
      const info = await run(`const g=__game,un=async(n)=>(await new Response((await fetch('/city/'+n+'.json.z')).body.pipeThrough(new DecompressionStream('gzip')))).json(),L={...g.level,walls:(await un('t2_1')).walls}; const pts=[...L.trees,...L.lamps,...L.signals,...L.benches,...L.bollards];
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
  } else if (mode === 'traffic') {   // потік: світлофор, машини зблизька, аварія, об'їзд
    const cam = (code) => run(`const g=__game;g.camera.update=(car)=>{${code}}`), wait = (cond, sec) => run(`const t0=performance.now();const g=__game;while(performance.now()-t0<${sec * 1000}){const r=(()=>{${cond}})();if(r)return r;await new Promise(r=>setTimeout(r,60))}return null`), hud = (on) => run(`__renderer.hud.visible=${on}`);
    await hud(false);
    // черга на червоний біля найближчого світлофора
    console.log('світлофор', await wait(`const S=g.traffic,D=S.net.paths;const c=S.cars.filter(c=>c.v<.3&&D[c.path].sig!==undefined&&S.signals.state[D[c.path].sig]===0&&D[c.path].stop-c.s-c.hl<2.5&&Math.hypot(c.x,c.z)<230)[0];if(!c)return 0;const h=g.physics.terrain.height(c.x,c.z);g.camera.update=()=>({eye:{x:c.x-c.ux*9+c.uz*3.2,y:h+2.4,z:c.z-c.uz*9-c.ux*3.2},target:{x:c.x+c.ux*8,y:h+1.7,z:c.z+c.uz*8},fov:55});return 'стоїть машина '+c.id+' на x='+c.x.toFixed(0)+' z='+c.z.toFixed(0)`, 40));
    await sleep(250); await shot('t1-red');
    for (const [n, a, b, y] of [['t2-front', 5.2, 2.6, 1.3], ['t3-rear', -5.4, -2.4, 1.5]]) { console.log(n, await wait(`const c=g.traffic.cars.filter(c=>c.v>4&&c.mode==='drive'&&Math.hypot(c.x,c.z)<170&&!g.used?.has(c.id))[0];if(!c)return 0;(g.used??=new Set()).add(c.id);g.camera.update=()=>{const h=c.pose.p.y;return{eye:{x:c.x+c.ux*${a}+c.uz*${b},y:h+${y},z:c.z+c.uz*${a}-c.ux*${b}},target:{x:c.x,y:h+.7,z:c.z},fov:48}};return 'модель '+c.model+', '+(c.v*3.6).toFixed(0)+' км/год'`, 10)); await sleep(500); await shot(n); }
    // аварія: 50 км/год у зад машині попереду
    console.log('аварія', await wait(`const c=g.traffic.cars.filter(c=>{const p=g.traffic.net.paths[c.path];const N=g.traffic.net,A=N.at(c.path,c.s-14,{x:0,z:0,ux:0,uz:0}),B=N.at(c.path,c.s+25,{x:0,z:0,ux:0,uz:0});return A.ux*c.ux+A.uz*c.uz>.9995&&B.ux*c.ux+B.uz*c.uz>.9995&&!p.junction&&c.v>5&&c.v<11&&c.s>22&&g.traffic.net.len[c.path]-c.s>30&&Math.abs(c.x)<150&&Math.abs(c.z)<150&&!g.traffic.cars.some(o=>o!==c&&Math.hypot(o.x-c.x,o.z-c.z)<22)})[0];if(!c)return 0;const yaw=Math.atan2(c.ux,c.uz);g.autopilot=()=>({throttle:0,steer:0,handbrake:false});g.place(c.x-c.ux*12,c.z-c.uz*12,yaw);const v=c.v+13;g.vehicle.body.setLinvel({x:c.ux*v,y:0,z:c.uz*v},true);g.victim=c;const X=c.uz,Z=-c.ux,U=c.ux,W=c.uz;g.camera.update=()=>{const x=c.x,z=c.z,h=c.pose.p.y;return{eye:{x:x-U*3.2+X*5.4,y:h+2.1,z:z-W*3.2+Z*5.4},target:{x:x-U*1.6,y:h+.6,z:z-W*1.6},fov:52}};return 'гравець '+(v*3.6).toFixed(0)+', машина '+(c.v*3.6).toFixed(0)+' км/год'`, 25));
    await wait(`return g.victim.mode!=='drive'`, 4); await sleep(120); await shot('t4-hit'); await sleep(2600); console.log('після', await run(`const c=__game.victim;return c.mode+', удар '+c.hitPower.toFixed(1)+' м/с, стан гравця '+__game.damage.health.toFixed(2)`)); await shot('t5-after');
    // затор і об'їзд: гравець лишається стояти, дивимось згори
    await run(`const g=__game;g.autopilot=()=>({throttle:0,steer:0,handbrake:true});const c=g.victim;const U=c.ux,W=c.uz;g.camera.update=()=>({eye:{x:c.x-U*24+W*9,y:c.pose.p.y+13,z:c.z-W*24-U*9},target:{x:c.x-U*2,y:c.pose.p.y,z:c.z-W*2},fov:55});g.near=new Map()`);
    console.log("об'їзд", await wait(`const v=g.victim;for(const c of g.traffic.cars)if(c!==v&&c.mode==='drive'&&Math.hypot(c.x-v.x,c.z-v.z)<7&&c.v>1)return 'машина '+c.id+' минає аварію, зсув '+c.off.toFixed(1)+' м'`, 30)); await shot('t6-bypass'); await hud(true);
  } else if (mode === 'people') {   // перехожі: зблизька, юрба, перехід, стрибок від машини
    const wait = (cond, sec) => run(`const t0=performance.now();const g=__game;while(performance.now()-t0<${sec * 1000}){const r=(()=>{${cond}})();if(r)return r;await new Promise(r=>setTimeout(r,30))}return null`);
    await run('__renderer.hud.visible=false');
    // [назва, постать, камера попереду, збоку, висота]
    for (const [n, k, a, b, y] of [['p1-man', 0, 2.6, 1.1, 1.5], ['p2-woman', 1, 0.4, 2.7, 1.3], ['p3-dress', 2, 2.4, -1.4, 1.4], ['p4-elder', 3, 1.6, 2.2, 1.4]]) { console.log(n, await wait(`const p=g.people.list.filter(p=>p.figure===${k}&&p.mood==='walk'&&p.speed>.8&&Math.hypot(p.x,p.z)<190&&!g.people.list.some(o=>o!==p&&Math.hypot(o.x-p.x,o.z-p.z)<3.5))[0];if(!p)return 0;g.camera.update=()=>{const X=Math.sin(p.yaw),Z=Math.cos(p.yaw);return{eye:{x:p.x+X*${a}+Z*${b},y:p.y+${y},z:p.z+Z*${a}-X*${b}},target:{x:p.x,y:p.y+.92,z:p.z},fov:48}};return p.speed.toFixed(2)+' м/с, x='+p.x.toFixed(0)+' z='+p.z.toFixed(0)`, 8)); await sleep(700); await shot(n); }
    // на перехід без світлофора приводимо трьох людей, далі все вирішують вони й водії
    for (let k = 0; k < 5; k++) {
    await run('const P=__game.people,N=P.paths,i=N.edges.findIndex(e=>e.cross!==undefined&&!N.crossings[e.cross].sigs.length&&Math.hypot(N.crossings[e.cross].x+17,N.crossings[e.cross].z-29)<4),e=N.edges[i];P.list.slice(0,3).forEach((p,k)=>{const a=k%2?e.a:e.b,j=N.at[a].find(j=>j!==i)??i,d=N.edges[j].b===a?1:-1,q=N.point(j,d,Math.max(0,N.len[j]-1-k*.8),0);Object.assign(p,{x:q.x,z:q.z,px:q.x,pz:q.z,edge:j,dir:d,s:0,best:0,stuck:0,next:{edge:i,dir:k%2?1:-1}})})');
    const r = await wait(`const c=g.people.list.filter(p=>g.people.paths.edges[p.edge].cross!==undefined&&p.mood==='walk'&&p.s>2);const C=g.people.paths.crossings;for(const p of c){const x=C[g.people.paths.edges[p.edge].cross];const cars=g.traffic.cars.filter(k=>k.v<1.5&&Math.hypot(k.x-x.x,k.z-x.z)<14);if(cars.length){const h=p.y,k=cars[0];g.camera.update=()=>({eye:{x:x.x-(k.x-x.x)*.9+x.nx*5,y:h+2.6,z:x.z-(k.z-x.z)*.9+x.nz*5},target:{x:(p.x+k.x)/2,y:h+.8,z:(p.z+k.z)/2},fov:58});return 'x='+x.x.toFixed(0)+' z='+x.z.toFixed(0)+', стоїть машин '+cars.length}}return 0`, 7); if (r || k === 4) console.log('перехід', r); if (r) { await sleep(150); await shot('p5-crossing'); break; } }
    // стрибок: машина на 45 км/год просто на людину
    console.log('стрибок', await wait(`const P=g.people,e=P.paths.edges;const p=P.list.filter(p=>{if(e[p.edge].cross!==undefined||p.mood!=='walk'||p.onRoad||Math.abs(p.x)>150||Math.abs(p.z)>95)return false;const X=Math.sin(p.yaw),Z=Math.cos(p.yaw),h=g.physics.terrain.height(p.x,p.z)+1;const T=g.physics.terrain,at=(x,z)=>({x,y:T.height(x,z)+.65,z});return [-1.3,-.6,0,.6,1.3].every(k=>g.physics.open(at(p.x+Z*k+X*.5,p.z-X*k+Z*.5),at(p.x+Z*k+X*20,p.z-X*k+Z*20)))})[0];if(!p)return 0;const X=Math.sin(p.yaw),Z=Math.cos(p.yaw);g.autopilot=()=>({throttle:0,steer:0,handbrake:false});g.place(p.x+X*15,p.z+Z*15,p.yaw+Math.PI);g.vehicle.body.setLinvel({x:-X*12.5,y:0,z:-Z*12.5},true);g.hero=p;const x=p.x,z=p.z,y=p.y;g.camera.update=()=>({eye:{x:x-X*4.6+Z*2.6,y:y+1.9,z:z-Z*4.6-X*2.6},target:{x:x+X*2.5,y:y+.7,z:z+Z*2.5},fov:60});return 'x='+x.toFixed(0)+' z='+z.toFixed(0)`, 30));
    console.log('стан', await wait(`return g.hero.mood==='leap'&&g.hero.time>.1?'стрибок':0`, 4)); await run('__game.paused=true'); await sleep(120); await shot('p6-leap'); await run('__game.paused=false'); console.log('після', await wait(`return g.hero.mood==='land'?'присідає':0`, 2)); await sleep(150); await shot('p7-land');
    await run('__renderer.hud.visible=true');
  } else if (mode === 'keys') {   // справжні натискання клавіш
    const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: code }), hold = async (codes, ms) => { for (const c of codes) await key('keyDown', c); await sleep(ms); for (const c of codes) await key('keyUp', c); };
    const st = () => run('const v=__game.vehicle,p=v.pose().p;return {kmh:+(v.speed*3.6).toFixed(0),x:+p.x.toFixed(1),z:+p.z.toFixed(1),cabin:__game.camera.cabin,debug:__game.debug}');
    const say = async (n) => console.log(n.padEnd(14), JSON.stringify(await st()));
    await say('старт'); await hold(['Enter'], 60); await hold(['KeyW'], 2500); await say('W 2.5 с'); await hold(['KeyW', 'KeyA'], 500); await say('W+A 0.5 с'); await hold(['Space'], 2500); await say('пробіл 2.5 с');
    await hold(['KeyR'], 60); await sleep(300); await say('R'); await hold(['ArrowDown'], 1800); await say('стрілка вниз'); await hold(['KeyC'], 60); await hold(['F3'], 60); await sleep(200); await say('C, F3'); await shot('keys-cabin-f3');
    await hold(['Escape'], 60); await sleep(200); const paused = await run('return __game.paused'); await shot('keys-pause'); await hold(['Escape'], 60); await sleep(200); console.log('Esc двічі'.padEnd(14), JSON.stringify([paused, await run('return __game.paused')]));
  } else if (mode === 'menu') {   // меню клавішами й мишкою, налаштування зберігаються
    const key = (type, code) => send('Input.dispatchKeyEvent', { type, code, key: code }), tap = async (c) => { await key('keyDown', c); await sleep(60); await key('keyUp', c); await sleep(120); };
    const say = async (n) => console.log(n.padEnd(20), JSON.stringify(await run(`const g=__game,f=g.menu.frame();return {екран:g.menu.screen,стоїть:g.paused,рядки:f?f.items.map((i,k)=>(k===f.selected?'>':'')+i.label+(i.value?' '+i.value:'')):null,звук:g.speaker.ctx?.state??'немає'}`)));
    /** Клац по рядку меню: беремо його справжнє місце на екрані */
    const click = async (i, right = 0.2) => { const p = await run(`const m=__renderer.hud.menu,b=m.rows.children[${i}].getBounds();return {x:b.x+b.width*${right},y:b.y+b.height/2}`); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }); await sleep(150); };
    await say('старт'); await shot('menu-start'); await tap('Escape'); await say('Esc на старті'); await tap('ArrowDown'); await tap('Enter'); await say('налаштування'); await tap('ArrowRight'); await tap('ArrowRight'); await sleep(900); await say('якість середня'); await tap('ArrowDown'); await tap('ArrowLeft'); await say('гучність тихіше'); await shot('menu-settings');
    await tap('Escape'); await click(0); await say('клац «Їхати»'); await key('keyDown', 'KeyW'); await sleep(2500); await key('keyUp', 'KeyW'); await shot('menu-drive'); await tap('Escape'); await say('пауза'); await shot('menu-pause'); await click(1); await click(0, 0.93); await say('мишкою: якість'); await click(2); await click(0); await say('далі');
    await send('Page.reload'); await sleep(4000); console.log('після перезавантаження', JSON.stringify(await run('return {якість:__game.settings.quality,гучність:__game.settings.volume}')));
  } else if (mode === 'quality') {   // кожен рівень: FPS без обмеження екрана (--uncapped), виклики, знімок
    await place(60, -8, 'Math.atan2(-.9,-.4)');
    for (const q of [0, 1, 2, 3]) { console.log(q, JSON.stringify(await run(`${FPS} __game.settings.quality=0;__game.setLevel(${q}); await new Promise(r=>setTimeout(r,1500)); const a=await fps(4); return {...a,...st()}`))); await shot(`q${q}`); }
  } else if (mode === 'weak') {   // чи спрацьовує автоматика: процесор удвічі повільніший, а відеокарті даємо вчетверо більше пікселів
    await send('Emulation.setCPUThrottlingRate', { rate: 2 });
    await run('__game.paused=false;__renderer.app.renderer.resize(innerWidth,innerHeight,5)'); await run(PILOT);
    for (let i = 0; i < 12; i++) { await sleep(3000); console.log(`${(i + 1) * 3} с`.padEnd(6), JSON.stringify(await run('const f=__game.frames.slice(-60);return {fps:+(1000*f.length/f.reduce((a,b)=>a+b,0)).toFixed(0),рівень:__game.quality,полотно:document.querySelector("canvas").width}'))); }
    await shot('weak');
  } else if (mode === 'sound') {   // сцена без рендера: 24 с звуку в файл .wav
    const pcm = await run(`const {Sound}=await import('/src/audio/Sound.ts'),SEC=24,c=new OfflineAudioContext(2,44100*SEC,44100),s=new Sound(c);s.setVolume(7);let v=0;
      const at=(t)=>{const gas=t<1.5?0:t<11?1:t<13?0:t<15?-1:t<22?.5:0;v=Math.max(0,v+(gas>0?gas*(6-v*.14):gas<0?-8:-.6)*.05);return {dt:.05,paused:t>23,cabin:t>18&&t<21,speed:v,throttle:gas,slip:t>13&&t<14.4?6:0,grounded:true,hit:Math.abs(t-15.5)<.03?3:Math.abs(t-17)<.03?14:0,panes:Math.abs(t-17)<.03?2:0,scrape:t>16&&t<16.8?10:0,ear:{x:0,z:0,rx:1,rz:0},cars:t>3&&t<9?[{id:1,x:-40+(t-3)*13,z:5,v:13}]:[],water:t>21?5:200}};
      for(let t=.05;t<SEC;t+=.05){const T=t;c.suspend(T).then(()=>{s.update(at(T));c.resume()})}
      const b=await c.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1),o=new Int16Array(L.length*2);let peak=0,bad=0;for(let i=0;i<L.length;i++){for(const [k,q] of [[0,L[i]],[1,R[i]]]){if(!Number.isFinite(q))bad++;peak=Math.max(peak,Math.abs(q));o[i*2+k]=Math.max(-1,Math.min(1,q))*32767}}
      const rms=[];for(let t=0;t<SEC;t++){let e=0;for(let i=t*44100;i<(t+1)*44100;i++)e+=L[i]*L[i];rms.push(+(10*Math.log10(e/44100+1e-12)).toFixed(0))}
      const u=new Uint8Array(o.buffer);let q='';for(let i=0;i<u.length;i+=32768)q+=String.fromCharCode(...u.subarray(i,i+32768));return {peak:+peak.toFixed(2),bad,rms,data:btoa(q)}`);
    const d = Buffer.from(pcm.data, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
    writeFileSync(join(out, 'sound.wav'), Buffer.concat([h, d])); delete pcm.data; console.log(JSON.stringify(pcm));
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
process.exit();
