"""Етап 1: Покровська площа. data/pokrovska.json -> public/city: моделі, текстури, запечене світло, level.json
   Blender -b --factory-startup -P tools/blender/stage1.py -- data/pokrovska.json public/city [розмір_землі] [семпли] [models]
"""
import bpy, json, math, os, random, sys, time
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city'))
import buildings, geo, props, textures
from geo import Geo, Terrain, lin

argv = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = os.path.abspath(argv[0]), os.path.abspath(argv[1]); GS = int(argv[2]) if len(argv) > 2 else 4096; SPP = int(argv[3]) if len(argv) > 3 else 64
os.makedirs(OUT, exist_ok=True); T0 = time.time()
def log(*a): print('[city %.1fs]' % (time.time() - T0), *a, flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene; D = json.load(open(SRC)); rnd = random.Random(4)
if 'notex' not in argv: textures.build(bpy, OUT); log('textures')

VX0, VY0, VX1, VY1 = D['view']; VW, VH = VX1 - VX0, VY1 - VY0; GH = round(GS * VH / VW / 4) * 4; HIGH = .12
gl = lambda p: ((p[0] - VX0) / VW, (p[1] - VY0) / VH)
LAND = Terrain(D['terrain']); H = lambda p: float(LAND.at(p[0], p[1]))
# ---------- земля ----------
SCALE = dict(road=1 / 5, kerb=1 / 2, plaza=1 / 2.4, walk=1 / 4, grass=1 / 3, water=1 / 8, beds=1 / 3, marking=1); TINT = dict(kerb='#96938c', beds='#6d5a3c')
ground = {}
for k, g in D['ground'].items():
    if not g['i']: continue
    z = dict(road=0, marking=.008, water=.02, kerb=.125, beds=.16).get(k, HIGH); m = {'beds': 'grass'}.get(k, k); G = ground.setdefault(m, Geo()); v = np.array(g['v']).reshape(-1, 2); s = SCALE[k]; c = lin(TINT[k]) if k in TINT else (1, 1, 1)
    t = np.array(g['i']).reshape(-1, 3); a, b, e = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; w = (b - a)[:, 0] * (e - a)[:, 1] - (b - a)[:, 1] * (e - a)[:, 0]; t[w < 0] = t[w < 0][:, ::-1]
    G.add(np.c_[v, LAND.at(v[:, 0], v[:, 1]) + z], LAND.normal(v[:, 0], v[:, 1]), v * s, (v - [VX0, VY0]) / [VW, VH], np.tile(c, (len(v), 1)), t.ravel())
KG = ground['kerb']; kc = lin('#84817b')
for r in D['roadEdge']:   # вертикальна грань бордюру
    for a, b in zip(r, r[1:] + r[:1]):
        L = math.dist(a, b)
        if L < .01: continue
        n = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L, 0); ha, hb = H(a), H(b); q = [(*b, hb), (*a, ha), (*a, ha + .125), (*b, hb + .125)]; KG.poly(q, [(0, 0), (L / 2, 0), (L / 2, .06), (0, .06)], [gl(p) for p in q], kc, n)
log('ground', {k: g.tris for k, g in ground.items()})

# ---------- будинки ----------
AS = 2048 if GS >= 2048 else 1024; atlas = geo.Atlas(AS)
tess = lambda rings: tessellate_polygon([[Vector(p) for p in r] for r in rings])
city = buildings.City(D, atlas, tess, LAND)
for b in D['buildings']: city.add(b)
alt, altInfo = props.altanka(D['altanka']['center'], atlas, city.proxy)
while not atlas.pack():
    for r in atlas.rects: r['w'] = max(3, int(r['w'] * .93)); r['h'] = max(3, int(r['h'] * .93))
log('atlas used %.2f' % atlas.used, 'hi', sum(g.tris for c in city.hi.values() for g in c.values()), 'lo', sum(g.tris for c in city.lo.values() for g in c.values()), 'altanka', {k: g.tris for k, g in alt.items()})
def resolve(g): g.l = [atlas.uv(*t) if len(t) == 3 else t for t in g.l]
for st in (city.hi, city.lo):
    for c in st.values():
        for g in c.values(): resolve(g)
for g in alt.values(): resolve(g)

# ---------- клумби, облямівка фонтанів ----------
beds = Geo(); AC = D['altanka']['center']
def flowers(p, s, cell=(0, 1)):
    z = HIGH + H(p)
    a = rnd.random() * math.pi
    for k in (0, 1.57): u = (math.cos(a + k) * s, math.sin(a + k) * s, 0); n0 = beds.k; props.card(beds, (p[0], p[1], z + s * .8), u, (0, 0, s * .85), cell, (0, 0, 1), (rnd.uniform(.8, 1.05),) * 3); beds.l[n0:] = [gl(q) for q in beds.p[n0:]]
g = D['ground']['beds']; v = np.array(g['v']).reshape(-1, 2)
for a, b, c in np.array(g['i']).reshape(-1, 3):
    ar = abs(np.cross(v[b] - v[a], v[c] - v[a])) / 2
    for _ in range(int(ar * .9 + rnd.random())):
        x, y = rnd.random(), rnd.random(); x, y = (1 - x, 1 - y) if x + y > 1 else (x, y); flowers(v[a] + (v[b] - v[a]) * x + (v[c] - v[a]) * y, rnd.uniform(.32, .5))
for i in range(230):   # кільце довкола цоколя, без сходів
    a = rnd.random() * 2 * math.pi; d = (a - altInfo['step'] + math.pi) % (2 * math.pi) - math.pi
    if abs(d) > .52: r = rnd.uniform(4.4, 6.6); flowers((AC[0] + r * math.cos(a), AC[1] + r * math.sin(a)), rnd.uniform(.3, .42) if r > 5.2 else rnd.uniform(.4, .6), (0, 1) if r > 5.2 else (1, 1))
W = alt['plaster']
for i in range(40):   # бордюр клумби
    a0, a1 = [altInfo['step'] + .52 + (2 * math.pi - 1.04) * t / 40 for t in (i, i + 1)]; p, q = [(AC[0] + 6.9 * math.cos(a), AC[1] + 6.9 * math.sin(a)) for a in (a0, a1)]; props.box(ground['kerb'], ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, .2), (math.dist(p, q) / 2, .06, .09), lin('#8f8c86'), math.atan2(q[1] - p[1], q[0] - p[0]), gl)
geo.write_glb(os.path.join(OUT, 'ground.glb'), {'ground': ground}); near = {f'{c}_hi': m for c, m in city.hi.items()}; far = {f'{c}_lo': m for c, m in city.lo.items()}
size = geo.write_glb(os.path.join(OUT, 'city.glb'), {**near, **far, 'altanka': alt, 'beds': {'foliage': beds}}); log('city.glb MB', round(size / 1e6, 1))
T = {f'{n}_{k}': f for n, fn, sd in (('broad0', props.broad, 1), ('broad1', props.broad, 2), ('spruce', props.spruce, 3)) for k, f in ((k, fn(sd, k)) for k in range(3))}
geo.write_glb(os.path.join(OUT, 'props.glb'), {**T, **props.props()}, light=False); log('trees', {k: v['leaf'].tris for k, v in T.items()})

# ---------- дані для гри ----------
AZ, EL = math.radians(302), math.radians(10.5)   # сонце влітку в Сумах сідає на північному заході
sun_dir = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))
X = lambda p: [round(p[0], 2), round(-p[1], 2)]
play = D['play']; inplay = lambda p, m=30: play[0] - m < p[0] < play[2] + m and play[1] - m < p[1] < play[3] + m
walls = [[*X(a), *X(b), round(x['zb'] + x['base'] if x['base'] >= .1 else x['gmin'] - .5, 2), round(x['zb'] + x['wall'] + x.get('rise', 0) * .5, 2)] for x in D['buildings'] for r in x['pts'] for a, b in zip(r, r[1:] + r[:1]) if inplay(a, 90) or inplay(b, 90)]
lv, li = [], []
for k in ('kerb', 'plaza', 'walk', 'grass', 'beds'):
    g = D['ground'][k]; v = np.array(g['v']).reshape(-1, 2); t = np.array(g['i']).reshape(-1, 3); keep = [q for q in t if any(inplay(v[i], 12) for i in q)]; used = sorted({i for q in keep for i in q}); mp = {i: len(lv) // 3 + n for n, i in enumerate(used)}
    for i in used: x, z = X(v[i]); lv += [x, H(v[i]) + HIGH, z]
    for q in keep: a, b, c = v[q[0]], v[q[1]], v[q[2]]; w = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); li += [mp[i] for i in (q if w > 0 else q[::-1])]
for r in D['roadEdge']:
    for a, b in zip(r, r[1:] + r[:1]):
        if inplay(a, 12) and math.dist(a, b) > .01: n = len(lv) // 3; pa, pb, ha, hb = X(a), X(b), H(a), H(b); lv += [pb[0], hb, pb[1], pa[0], ha, pa[1], pa[0], ha + HIGH, pa[1], pb[0], hb + HIGH, pb[1]]; li += [n, n + 1, n + 2, n, n + 2, n + 3]
place = lambda a: [[*X((t['x'], t['y'])), t['scale'], t['turn'], {'spruce': 2}.get(t['kind'], i % 2)] for i, t in enumerate(a)]
lamps = [[*X((l['x'], l['y'])), round(l['dir'], 2), 0 if l['kind'] == 'street' else 1] for l in D['lamps']]
TD = D['terrain']; level = dict(attribution=D['attribution'] + ' · рельєф: Copernicus DEM, © DLR, © Airbus', title=D['title'], terrain=dict(x0=TD['x0'], z0=-(TD['y0'] + (TD['h'] - 1) * TD['step']), step=TD['step'], w=TD['w'], h=TD['h'], y=[round(float(v), 3) for v in LAND.z[::-1].ravel()]), play=[play[0], -play[3], play[2], -play[1]], view=[VX0, -VY1, VX1, -VY0], cell=buildings.CELL, walls=walls, land=dict(v=[round(x, 3) for x in lv], i=[int(i) for i in li]), high=HIGH,
    trees=place(D['trees']), lamps=lamps, benches=[[*X((b['x'], b['y'])), b['dir']] for b in D['benches']], signals=[[*X((b['x'], b['y'])), b['dir']] for b in D['signals']], bollards=[X(b) for b in D['bollards']],
    barriers=[[*X((b['x'], b['y'])), b['dir'], b['width']] for b in D['barriers']], altanka=[*X(AC), altInfo['step'], altInfo['base']],
    streets=[dict(name=s['name'], kind=s['kind'], width=s['width'], lanes=s['lanes'], oneway=s['oneway'], pts=[X(p) for p in s['pts']]) for s in D['streets'] if any(inplay(p, 0) for p in s['pts'])], toSun=[sun_dir.x, sun_dir.z, -sun_dir.y])
LV = os.path.join(OUT, 'level.json')
if os.path.exists(LV): old = json.load(open(LV)); level.update({k: old[k] for k in ('lightScale', 'probe') if k in old})
json.dump(level, open(LV, 'w'), separators=(',', ':'), ensure_ascii=False); log('level KB', os.path.getsize(LV) // 1024)
if 'models' in argv: sys.exit(0)

# ---------- сцена для запікання: прості проксі ----------
def mat(name, c):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; return m
def mesh(name, v, f, uv, m):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m)
    if uv is not None: me.uv_layers.new(name='light').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o
ix, iy = np.meshgrid(LAND.x0 + np.arange(LAND.w) * LAND.step, LAND.y0 + np.arange(LAND.h) * LAND.step); gx, gy = ix.ravel(), iy.ravel(); k = np.arange(LAND.w * LAND.h).reshape(LAND.h, LAND.w)
gt = np.concatenate([np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)])
# сітка більша за карту світла, тому трикутники за краєм відкидаємо, а крайні обрізаємо по межі
gx, gy = np.clip(gx, VX0, VX1), np.clip(gy, VY0, VY1); gz = LAND.at(gx, gy) + .06; keep = [t for t in gt.tolist() if abs((gx[t[1]] - gx[t[0]]) * (gy[t[2]] - gy[t[0]]) - (gy[t[1]] - gy[t[0]]) * (gx[t[2]] - gx[t[0]])) > .01]
oG = mesh('G', np.c_[gx, gy, gz].tolist(), keep, [gl((gx[i], gy[i])) for t in keep for i in t], mat('g', (.13, .13, .10))); oG.data.polygons.foreach_set('use_smooth', [True] * len(keep))
sv, sf = [], []
for a, b, z0, z1 in city.skirts: n = len(sv); sv += [(*a, z0), (*b, z0), (*b, z1), (*a, z1)]; sf.append((n, n + 1, n + 2, n + 3))
if sv: mesh('S', sv, sf, None, mat('s', (.3, .28, .24)))   # фундаменти лише затуляють світло
v, f, uv = [], [], []
for q in city.proxy:
    if len(q) == 5: a, b, z0, z1, r = q; n = len(v); v += [(*a, z0), (*b, z0), (*b, z1), (*a, z1)]; f.append((n, n + 1, n + 2, n + 3)); uv += [atlas.uv(r, *t) for t in ((0, 0), (1, 0), (1, 1), (0, 1))]
    else:
        tris, r, (x0, y0, w, h) = q
        for t in tris:
            if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0: t = (t[0], t[2], t[1])
            n = len(v); v += [tuple(p) for p in t]; f.append((n, n + 1, n + 2)); uv += [atlas.uv(r, (p[0] - x0) / w, (p[1] - y0) / h) for p in t]
oB = mesh('B', v, f, uv, mat('b', (.46, .42, .35)))
def shade(kind, sd):   # крона для тіней: непрозорі пучки листя з просвітами
    r = random.Random(sd); v, f = [], []; 
    for i in range(420):
        if kind == 'spruce': t = r.random() ** 1.3; R = ((1 - t) ** .85 * 3.3 + .3) * r.uniform(.2, 1); a = r.random() * 6.283; p = Vector((R * math.cos(a), R * math.sin(a), 1.2 + 12 * t)); s = .42
        else: d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized() * r.uniform(.4, 1) ** .5; p = Vector((d.x * 3.4, d.y * 3.4, 6.9 + d.z * 3.9)); s = .46
        q = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized().to_track_quat('Z', 'Y'); n = len(v); v += [p + q @ Vector((x * s, y * s, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f.append((n, n + 1, n + 2, n + 3))
    n = len(v); v += [Vector((x * .2, y * .2, z)) for z in (0, 5) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f += [(n + i, n + (i + 1) % 4, n + 4 + (i + 1) % 4, n + 4 + i) for i in range(4)]; return [tuple(p) for p in v], f
SH = [bpy.data.meshes.new('t%d' % i) for i in range(3)]; tm = mat('t', (.06, .10, .03))
for i, k in enumerate(('broad', 'broad', 'spruce')): SH[i].from_pydata(*(lambda q: (q[0], [], q[1]))(shade(k, i + 1))); SH[i].materials.append(tm)
for i, t in enumerate(D['trees']):
    o = bpy.data.objects.new('tr', SH[2 if t['kind'] == 'spruce' else i % 2]); o.location = (t['x'], t['y'], HIGH + H((t['x'], t['y']))); o.scale = (t['scale'],) * 3; o.rotation_euler.z = t['turn']; scene.collection.objects.link(o)
sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = math.pi; sd.angle = math.radians(1.6); sun = bpy.data.objects.new('sun', sd); sun.rotation_euler = sun_dir.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(sun)
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes['Background']
tc, sx, rp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs['Z'], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0])
e = rp.color_ramp.elements; e[0].position = 0; e[0].color = (.72, .46, .33, 1); e[1].position = .75; e[1].color = (.20, .28, .44, 1); SKY = .95; bg.inputs[1].default_value = SKY
lights = []
def light(p, en, col, size): d = bpy.data.lights.new('l', 'POINT'); d.energy = en; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = p; scene.collection.objects.link(o); lights.append(o)
for l in D['lamps']:
    if l['kind'] == 'street': light((l['x'] + 2 * math.cos(l['dir']), l['y'] + 2 * math.sin(l['dir']), 8.6 + H((l['x'], l['y']))), 900, (1, .62, .28), .2)
    else: light((l['x'], l['y'], 3.5 + H((l['x'], l['y']))), 170, (1, .60, .26), .15)
for p in city.glow: light(p, 46, (1, .64, .32), .4)
light((*AC, 4.3), 190, (1, .66, .34), .3); log('scene', len(v), 'lights', len(lights))
scene.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
cy = scene.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 3; cy.diffuse_bounces = 2; scene.render.bake.margin = 2; scene.render.bake.use_pass_color = False
IM = {}
for o, w, h in ((oG, GS, GH), (oB, AS, AS)):
    im = bpy.data.images.new(o.name, w, h, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; IM[o.name] = im; nt_ = o.data.materials[0].node_tree; n = nt_.nodes.new('ShaderNodeTexImage'); n.image = im; nt_.nodes.active = n
def bake(o, direct, indirect):
    b = scene.render.bake; b.use_pass_direct, b.use_pass_indirect = direct, indirect; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE')
    im = IM[o.name]; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy()
def mode(sky, lamps, s): bg.inputs[1].default_value = SKY if sky else 0; sun.hide_render = not s; [setattr(o, 'hide_render', not lamps) for o in lights]
P = {}
for name, args, passes in (('sky', (1, 0, 0), (True, True)), ('lamps', (0, 1, 0), (True, True)), ('bounce', (0, 0, 1), (False, True)), ('sun', (0, 0, 1), (True, False))):
    mode(*args)
    for o in (oG, oB): P[name, o.name] = bake(o, *passes); log(name, o.name, 'max %.2f p99 %.2f mean %.3f' % (P[name, o.name].max(), np.percentile(P[name, o.name], 99), P[name, o.name].mean()))
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.clip(x, 1e-8, 1), 1 / 2.4) - .055)
tot = {k: P['sky', k] + P['lamps', k] + P['bounce', k] * np.array([1, .62, .36]) * .9 for k in 'GB'}; S = float(max(1.5, np.percentile(tot['G'], 99.7), np.percentile(tot['B'], 99.7)))
for k in 'GB': textures.save(bpy, OUT, 'light_' + k, srgb(np.clip(tot[k] / S, 0, 1))); textures.save(bpy, OUT, 'sun_' + k, srgb(np.clip(P['sun', k], 0, 1)))
px, py = np.meshgrid(VX0 + (np.arange(round(VW / 2)) + .5) * 2, VY1 - (np.arange(round(VH / 2)) + .5) * 2); NL = (LAND.normal(px, py) @ np.array(sun_dir))[..., None]
# проба для рухомих об'єктів: світло ліхтарів (RGB) і сонце (A), 1 піксель на 2 м
pw, ph = round(VW / 2), round(VH / 2); down = lambda a: np.stack([[a[int(j * GH / ph):int((j + 1) * GH / ph), int(i * GS / pw):int((i + 1) * GS / pw)].mean((0, 1)) for i in range(pw)] for j in range(ph)])
la, su = down(P['lamps', 'G']), down(P['sun', 'G']).mean(-1, keepdims=True) / np.maximum(NL, .06); PS = 2.0
np.clip(np.concatenate([np.sqrt(np.clip(la / PS, 0, 1)), np.clip(su, 0, 1)], -1) * 255, 0, 255).astype(np.uint8).tofile(os.path.join(OUT, 'probe.bin'))
level.update(lightScale=S, probe=dict(w=pw, h=ph, scale=PS)); json.dump(level, open(LV, 'w'), separators=(',', ':'), ensure_ascii=False); log('done scale', S)
