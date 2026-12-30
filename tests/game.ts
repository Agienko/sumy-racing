/** Перевірка меню, автоматичної якості, коробки передач для звуку та назв вулиць без браузера */
import { QUALITY } from '../src/config/quality.ts';
import { SOUND } from '../src/config/sound.ts';
import { Gearbox } from '../src/audio/Sound.ts';
import { perform } from '../src/band/moves.ts';
import { PARTS, SONGS } from '../src/band/score.ts';
import { beat, chime, claps, crunch, engine, glass, noise, pluck } from '../src/audio/synth.ts';
import type { MiniMapData, ReachData } from '../src/core/types.ts';
import { AutoQuality } from '../src/game/AutoQuality.ts';
import { Menu } from '../src/game/Menu.ts';
import { Roads } from '../src/game/Roads.ts';
import { steerAt } from '../src/game/Touch.ts';
import { Settings } from '../src/game/Settings.ts';
import { city, json } from './city.ts';

let failed = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${info}`); };
/** cost: тривалість кадру на кожному рівні */
const ride = (cost: (level: number, t: number) => number, sec: number) => { const a = new AutoQuality(QUALITY.length), log: string[] = []; for (let t = 0; t < sec * 1000; ) { const ms = cost(a.level, t); t += ms; if (a.frame(ms)) log.push(`${(t / 1000).toFixed(0)}с→${a.level}`); } return { a, log }; };
{ const { log } = ride(() => 16.7, 200); check('60 FPS: якість не чіпаємо', log.length === 0, log.join(' ') || 'без змін'); }
{ const { log } = ride((_, t) => (Math.floor(t / 16.7) % 40 === 0 ? 45 : 16.7), 100); check('поодинокі довгі кадри не знижують', log.length === 0, log.join(' ') || 'без змін'); }
{ const { a, log } = ride((l) => [30, 22, 15.5, 11][l], 30); check('слабка відеокарта: знижуємо, доки не стане плавно', a.level === 2 && log.length === 2, log.join(' ')); }
{ const { a, log } = ride((l) => [30, 22, 15.5, 11][l], 400); check('пробуємо вище лише раз', a.level === 2 && log.length === 4, log.join(' ')); }
{ const { a, log } = ride((_, t) => (t < 12000 ? 28 : 12), 300); check('завада минула: якість повертається на рівень', a.level < 3 && log.length >= 2, log.join(' ')); }
{ const { a, log } = ride(() => 33.3, 100); check('екран на 30 Гц: зниження не помогло, повертаємо найкращу', a.level === 0, log.join(' ')); }
{
  const s = new Settings(); let changes = 0; const m = new Menu(s, () => 0, () => changes++);
  check('старт: меню відкрите, місто живе', m.screen === 'start' && !m.frozen, `рядки ${m.frame()!.items.map((i) => i.label).join(', ')}`);
  m.back(); check('Esc на старті нічого не закриває', m.screen === 'start', `${m.screen}`);
  m.move(2); m.pick(0); m.pick(1); m.move(1); m.pick(-1); const f = m.frame()!; check('налаштування змінюються', s.quality === 0 && s.volume === 6 && changes === 2, f.items.map((i) => `${i.label} ${i.value ?? ''}`).join(', '));
  m.back(); m.pick(0, 0); check('«Їхати» закриває', m.screen === null && m.frame() === null, 'їдемо');
  m.back(); const p = m.frozen; m.pick(0, 2); const q = m.frozen; m.back(); m.back(); check('пауза й налаштування з паузи зупиняють світ', p && q && m.screen === null, 'Esc двічі = їдемо');
  m.toggleMap(); const a = m.frozen && m.frame()!.map; m.toggleMap(); const b = m.screen === null; m.back(); m.pick(0, 1); const c = m.frame()!.map; m.back(); const d = m.screen as string; m.back();
  m.show('start'); m.toggleMap(); const e = !m.frozen; m.pick(0); check('карта: M з їзди й назад, рядок меню, «Назад» вертає звідки прийшли', a && b && c && d === 'pause' && e && (m.screen as string) === 'start', `${m.screen}`);
}
{
  const g = new Gearbox(); let shifts = 0, last = 0, top = 0; for (let t = 0, v = 0; t < 25; t += 1 / 60) { v = Math.min(37, v + (6 - v * 0.14) / 60); g.update(1 / 60, v, 1); if (g.gear !== last) { shifts++; last = g.gear; } top = Math.max(top, g.rpm); }
  let hunt = 0; for (let i = 0; i < 600; i++) { g.update(1 / 60, 24 + Math.sin(i / 20) * 0.6, i % 120 < 60 ? 1 : 0.2); if (g.gear !== last) { hunt++; last = g.gear; } }
  check('розгін: передачі по черзі, оберти в межах', shifts === 4 && top <= SOUND.engine.redline, `перемикань ${shifts}, до ${top.toFixed(0)} об/хв, зайвих на рівній швидкості ${hunt}`);
}
{
  const long = SONGS.map((s) => s.len), bad = SONGS.flatMap((s) => s.notes.filter((n) => !(n.t >= 0 && n.t < s.len && n.len > 0 && n.vel > 0 && n.vel <= 1.01) || (n.part !== 'drums' && !(n.pitch >= 24 && n.pitch <= 96))));
  let quick = 0; for (let i = 0; i < SONGS.length; i++) for (const part of PARTS) { let was: { x: number; y: number; z: number }[] | null = null; for (let t = 0; t < SONGS[i].len; t += 1 / 120) { const a = perform(part, { song: i, t, beat: SONGS[i].beat, on: true }), h = [a.left!, a.right!]; if (was) h.forEach((q, k) => { quick = Math.max(quick, Math.hypot(q.x - was![k].x, q.y - was![k].y, q.z - was![k].z) * 120); }); was = h; } }
  check('пісні гурту: ноти в межах, руки не телепортуються', !bad.length && long.every((l) => l > 25 && l < 60) && quick < 14, `${SONGS.map((s) => `${s.name} ${s.len.toFixed(0)} с`).join(', ')}, зайвих нот ${bad.length}, рука до ${quick.toFixed(1)} м/с`);
}
{
  const waves = { 'струна': pluck(36, 2, 0.3, 1), 'клавіша': chime(69, 2), 'малий барабан': beat('snare', 2), 'тарілка': beat('crash', 3), 'плескіт': claps(1), 'двигун': engine(1500, 4), 'шум': noise(1, 0.9, 1), 'удар': crunch(11), 'скло': glass(14) }, bad = Object.entries(waves).filter(([, w]) => w.some((v) => !Number.isFinite(v) || Math.abs(v) > 0.951));
  const seam = (w: Float32Array) => { let step = 0; for (let i = 1; i < w.length; i++) step = Math.max(step, Math.abs(w[i] - w[i - 1])); return Math.abs(w[0] - w[w.length - 1]) <= step; };
  check('звукові хвилі справні, петлі без клацання', bad.length === 0 && seam(waves['двигун']) && seam(waves['шум']), Object.entries(waves).map(([k, w]) => `${k} ${(w.length / 44100).toFixed(2)} с`).join(', '));
}
{
  const map = json('minimap.json') as MiniMapData, roads = new Roads(city(), map.walks), w = map.walks.filter((q) => q.name === 'Соборна вулиця').flatMap((q) => q.pts), hits = w.filter(([x, z]) => roads.name(x, z) === 'Соборна вулиця').length;
  check('Соборна зветься Соборною', hits >= w.length - 3, `${hits} з ${w.length} точок; Харківська: ${roads.name(300, 60)}`);
}
{
  const l = city(), { x, z, w, h, runs } = json('reach.json') as ReachData, shut = new Uint8Array(w * h); let at = 0; runs.forEach((n, i) => { if (i % 2) shut.fill(1, at, at + n); at += n; });
  const red = (a: number, b: number) => shut[Math.floor(b - z) * w + Math.floor(a - x)] === 1, bad: string[] = []; let all = 0;
  for (const s of l.streets) if (s.kind !== 'service') for (let i = 1; i < s.pts.length; i++) for (let t = 0; t < 1; t += 0.1) { const a = s.pts[i - 1][0] + (s.pts[i][0] - s.pts[i - 1][0]) * t, b = s.pts[i - 1][1] + (s.pts[i][1] - s.pts[i - 1][1]) * t; if (a > x + 2 && a < x + w - 2 && b > z + 2 && b < z + h - 2) { all++; if (red(a, b)) bad.push(`${s.name} ${a.toFixed(0)},${b.toFixed(0)}`); } }
  check('карта: сітка збігається з межами їзди, вулиці не червоні, старт доступний', at === w * h && w === l.play[2] - l.play[0] && h === l.play[3] - l.play[1] && !red(92, 2) && bad.length === 0, `точок вулиць ${all}, червоних ${bad.length} ${[...new Set(bad)].slice(0, 6).join('; ')}`);
}
{
  const xs = [-1, -0.5, -0.05, 0, 0.05, 0.5, 1], out = xs.map(steerAt);
  check('сенсорне кермо: ліворуч додатне, середина нерухома, краї повні', out[0] === 1 && out[6] === -1 && out[2] === 0 && out[4] === 0 && out[1] > 0.2 && out[1] < 0.5 && out[1] === -out[5], out.map((v) => v.toFixed(2)).join(' '));
}
if (failed) { console.error(`помилок: ${failed}`); process.exit(1); }
