"""Етап 0: генерує тестовий полігон (НЕ реальна вулиця Сум), моделі та запечене світло.
Запуск: Blender -b --factory-startup -P tools/blender/stage0.py -- public/stage0 [розмір_атласу] [семпли]
"""
import bpy, bmesh, math, json, os, random, sys, time
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0]); SIZE = int(argv[1]) if len(argv) > 1 else 2048; SPP = int(argv[2]) if len(argv) > 2 else 48
random.seed(7); rng = np.random.default_rng(7)
T0 = time.time()
def log(*a): print('[stage0 %.1fs]' % (time.time() - T0), *a, flush=True)

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene

# ---------- текстури ----------
def save(name, arr):
    h, w = arr.shape[:2]
    if arr.ndim == 2: arr = np.stack([arr] * 3, -1)
    rgba = np.ones((h, w, 4), np.float32); rgba[..., :3] = np.clip(arr[..., :3], 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=False); img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(rgba[::-1].ravel()); img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save()

def noise(n, beta, lo=1):
    """Безшовний шум: випадковий спектр зі спадом 1/f^beta"""
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n
    amp = np.where(f >= lo, 1 / np.maximum(f, 1) ** beta, 0)
    x = np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((n, n)))).real
    return (x - x.mean()) / x.std()

def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5

grain = noise(512, .35, 24)
save('asphalt', np.clip(.25 + grain * .035 + noise(512, 1.4, 2) * .015, 0, 1)[..., None] * np.array([1, .99, .97]))
save('asphalt_n', normal(grain, .16))
p = noise(512, 1.9, 2)
save('puddles', np.clip(p * .22 + .5, 0, 1))
g = np.zeros((512, 512)); yy, xx = np.mgrid[0:512, 0:512]
row = yy // 64; jx = (xx + (row % 2) * 64) % 128
gap = (yy % 64 < 3) | (jx < 3)
tone = rng.random((8, 5))[row, (xx + (row % 2) * 64) // 128]
save('paving', np.where(gap, .22, .42 + tone * .1 + grain * .02)[..., None] * np.array([1, .96, .9]))
save('grass', np.clip(.5 + noise(256, .8, 4) * .1, 0, 1)[..., None] * np.array([.42, .58, .24]))
# фасад: 4x4 віконні модулі, 1 модуль = 3 x 3.2 м; пара текстур: колір і вікна, що світяться
N = 1024; c = N // 4; col = np.ones((N, N, 3)) * (.80 + noise(N, 1.3, 3)[..., None] * .018); em = np.zeros((N, N, 3))
def rect(a, x0, y0, x1, y1, v): a[int(y0):int(y1), int(x0):int(x1)] = v
for r in range(4):
    rect(col, 0, r * c + c - 12, N, r * c + c, .70)
    for q in range(4):
        x, y = q * c, r * c; rect(col, x + 66, y + 40, x + 190, y + 212, .93); rect(col, x + 58, y + 208, x + 198, y + 222, .62)
        lit = rng.random() < .35; glass = np.array([.10, .13, .17])
        for i in range(2):
            for y0, y1 in ((52, 92), (98, 204)):
                a = (x + 78 + i * 52, y + y0, x + 126 + i * 52, y + y1); rect(col, *a, glass)
                if lit: rect(em, *a, np.array([1, .66, .32]) * (.55 + .45 * rng.random()))
save('facade', col); save('facade_e', em)
log('textures')

# ---------- геометрія ----------
def mat(name, color):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = 0
    return m
def make(name, bm, mats, smooth=False):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o
def quad(bm, uv, pts, uvs, mi=0):
    f = bm.faces.new([bm.verts.new(p) for p in pts]); f.material_index = mi
    for l, t in zip(f.loops, uvs): l[uv].uv = t
    return f
def box(bm, uv, x0, y0, z0, x1, y1, z1, mi=0, bottom=False, scale=1 / 3):
    P = lambda *p: Vector(p); s = scale
    q = [([P(x0,y0,z0),P(x1,y0,z0),P(x1,y0,z1),P(x0,y0,z1)], x1-x0, z1-z0), ([P(x1,y1,z0),P(x0,y1,z0),P(x0,y1,z1),P(x1,y1,z1)], x1-x0, z1-z0),
         ([P(x0,y1,z0),P(x0,y0,z0),P(x0,y0,z1),P(x0,y1,z1)], y1-y0, z1-z0), ([P(x1,y0,z0),P(x1,y1,z0),P(x1,y1,z1),P(x1,y0,z1)], y1-y0, z1-z0),
         ([P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1)], x1-x0, y1-y0)]
    if bottom: q.append(([P(x0,y1,z0),P(x1,y1,z0),P(x1,y0,z0),P(x0,y0,z0)], x1-x0, y1-y0))
    for pts, w, h in q: quad(bm, uv, pts, [(0,0),(w*s,0),(w*s,h*s),(0,h*s)], mi)
def new():
    bm = bmesh.new(); return bm, bm.loops.layers.uv.new('UVMap')

M = {k: mat(k, v) for k, v in dict(road=(.055,.055,.055), paving=(.16,.15,.13), grass=(.10,.16,.05), facade=(.55,.48,.38), trim=(.6,.56,.5), roof=(.16,.10,.08), marking=(.6,.6,.58),
     metal=(.05,.05,.055), bulb=(1,.8,.5), trunk=(.09,.06,.04), leaf=(.10,.2,.05)).items()}
Y0, Y1 = -130, 130; W = 4.5; SW = 9.0
static, level = [], dict(boxes=[], trees=[], lamps=[], road=dict(halfWidth=W, y0=Y0, y1=Y1))
def flat(name, m, rects, z, s):
    bm, uv = new()
    for x0, y0, x1, y1 in rects: quad(bm, uv, [(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)], [(x0*s,y0*s),(x1*s,y0*s),(x1*s,y1*s),(x0*s,y1*s)])
    static.append(make(name, bm, [M[m]]))
flat('road', 'road', [(-W, Y0, W, Y1), (-24, Y0 - 56, 24, Y0)], 0, 1 / 4)          # вулиця + майданчик для розвороту
flat('grass', 'grass', [(-70, Y0 - 90, -22, Y0), (22, Y0 - 90, 70, Y0), (-70, Y0, -SW, Y1), (SW, Y0, 70, Y1), (-70, Y1, 70, Y1 + 60), (-22, Y0 - 90, 22, Y0 - 56)], -.02, 1 / 3)
flat('marking', 'marking', [(-.07, y, .07, y + 3) for y in range(Y0 + 4, Y1 - 4, 9)] + [(x * 1.2 - .3, -2, x * 1.2 + .3, 2) for x in range(-3, 4)], .012, 1)
bm, uv = new()
for s in (-1, 1): box(bm, uv, min(s*W, s*SW), Y0, -.05, max(s*W, s*SW), Y1, .14, scale=1/2)
static.append(make('paving', bm, [M['paving']]))
for s in (-1, 1): level['boxes'].append(dict(k='curb', c=[s*(W+SW)/2, 0, .045], h=[(SW-W)/2, (Y1-Y0)/2, .095]))

bi = 0
for s in (-1, 1):
    y = Y0 + 2
    while y < Y1 - 14:
        L = random.choice([15, 18, 21, 24]); fl = random.choice([2, 3, 3, 4]); D = 13; H = fl * 3.2 + 1.0
        x0, x1 = sorted((s * SW, s * (SW + D))); tint = random.random()
        hi, uvh = new(); lo, uvl = new()
        for bm_, uv_ in ((hi, uvh), (lo, uvl)):
            n0 = len(bm_.faces); box(bm_, uv_, x0, y, 0, x1, y + L, H, 0)
            bm_.faces.ensure_lookup_table()
            for f in bm_.faces[n0:]:
                f.normal_update()
                if f.normal.z > .5: f.material_index = 1
                else:
                    a = f.normal
                    for l in f.loops:
                        co = l.vert.co; h = (co.y - y) if abs(a.x) > .5 else (co.x - x0)
                        l[uv_].uv = (h / 12 + .25 * bi, (co.z - 1.0) / 12.8 + .25 * (bi % 3))
        # деталі лише в ближній моделі: цоколь, карниз, підвіконня, пояси
        box(hi, uvh, x0 - .12, y - .02, 0, x1 + .12, y + L + .02, .95, 2)
        box(hi, uvh, x0 - .45, y - .3, H, x1 + .45, y + L + .3, H + .35, 2, True)
        fx = s * SW
        for f in range(fl):
            for w in range(int(L // 3)):
                yy0 = y + w * 3 + .62; z = 1.0 + f * 3.2 + .42
                a, b = sorted((fx, fx - s * .16)); box(hi, uvh, a, yy0, z - .1, b, yy0 + 1.76, z, 2, True)
        o = make('bld_%02d_hi' % bi, hi, [M['facade'], M['roof'], M['trim']]); static.append(o)
        l_ = make('bld_%02d_lo' % bi, lo, [M['facade'], M['roof']]); l_.hide_render = True; static.append(l_)
        level['boxes'].append(dict(k='building', c=[(x0+x1)/2, y+L/2, H/2], h=[D/2, L/2, H/2], id=bi)); bi += 1
        y += L + random.choice([0, 0, 0, 7])
log('buildings', bi)

def cyl(bm, uv, x, y, z0, z1, r0, r1, n, mi=0):
    a = [bm.verts.new((x + r0*math.cos(2*math.pi*i/n), y + r0*math.sin(2*math.pi*i/n), z0)) for i in range(n)]
    b = [bm.verts.new((x + r1*math.cos(2*math.pi*i/n), y + r1*math.sin(2*math.pi*i/n), z1)) for i in range(n)]
    for i in range(n): bm.faces.new((a[i], a[(i+1)%n], b[(i+1)%n], b[i])).material_index = mi
    bm.faces.new(b).material_index = mi
bm, uv = new(); cyl(bm, uv, 0, 0, 0, .9, .13, .09, 10); cyl(bm, uv, 0, 0, .9, 4.6, .055, .045, 8); cyl(bm, uv, 0, 0, 4.6, 4.68, .2, .2, 10); cyl(bm, uv, 0, 0, 5.12, 5.3, .26, .05, 10); cyl(bm, uv, 0, 0, 4.68, 5.12, .13, .2, 10, 1)
lamp = make('lamp', bm, [M['metal'], M['bulb']], False)
def tree(name, sub, blobs, sides):
    bm, uv = new(); cyl(bm, uv, 0, 0, 0, 3.1, .17, .1, sides)
    r = random.Random(3)
    for i in range(blobs):
        b = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)['verts']
        k = 2.0 if blobs == 1 else 1.25 + r.random() * .45; a = i * 2.4; d = 0 if i == 0 else 1.05
        ctr = Vector((d*math.cos(a), d*math.sin(a), 4.4 + (0 if blobs == 1 else (i % 3) * .75)))
        for v in b:
            n = v.co.normalized(); w = 1 + .13*math.sin(n.x*9+i)*math.cos(n.y*8)+.09*math.sin(n.z*13+i*2); v.co = ctr + Vector((n.x*k*w, n.y*k*w, n.z*k*w*.95))
            for f in v.link_faces: f.material_index = 1
    return make(name, bm, [M['trunk'], M['leaf']], True)
trees = [tree('tree_0', 4, 6, 9), tree('tree_1', 2, 6, 6), tree('tree_2', 1, 1, 4)]
occl = []
def inst(src, x, y, z, s=1, r=0):
    o = bpy.data.objects.new('occ', src.data); o.location = (x, y, z); o.scale = (s,)*3; o.rotation_euler.z = r; scene.collection.objects.link(o); occl.append(o)
for i, y in enumerate(range(Y0 + 8, Y1 - 4, 13)):
    for s in (-1, 1):
        if (i + (s > 0)) % 2: 
            level['lamps'].append([s * 5.1, y, .14]); inst(lamp, s*5.1, y, .14)
        else:
            sc = .85 + random.random() * .35; r = random.random() * 6; level['trees'].append([s * 5.5, y, .14, sc, r]); inst(trees[1], s*5.5, y, .14, sc, r)
for i in range(70):   # дерева на околицях - для перевірки LOD
    x = random.choice((-1, 1)) * random.uniform(27, 66); y = random.uniform(Y0 - 85, Y1 + 55); sc = random.uniform(1, 1.7); level['trees'].append([x, y, -.02, sc, random.random()*6]); inst(trees[2], x, y, 0, sc)

# ---------- машина (вигадана модель), ніс у -Y ----------
def loft(bm, uv, secs, mi):
    rows = [[bm.verts.new(p) for p in s] for s in secs]; n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i])).material_index = mi
    bm.faces.new(rows[0]).material_index = mi; bm.faces.new(rows[-1][::-1]).material_index = mi
def sec(y, w, z0, z1, wt, r=.12):   # замкнений переріз кузова зі скругленнями
    p = [(-w+.1, z0), (-w, z0+.12), (-w, z1-r*1.6), (-wt-(w-wt)*.35, z1-r*.45), (-wt+r, z1), (0, z1+.025), (wt-r, z1), (wt+(w-wt)*.35, z1-r*.45), (w, z1-r*1.6), (w, z0+.12), (w-.1, z0)]
    return [(x, y, z) for x, z in p]
CM = [mat(n, c) for n, c in (('paint', (.4,.03,.02)), ('glass', (.02,.025,.03)), ('black', (.02,.02,.02)), ('head', (1,.95,.85)), ('tail', (.8,.02,.01)), ('rim', (.5,.5,.52)))]
bm, uv = new()
loft(bm, uv, [sec(-2.12,.70,.34,.58,.58), sec(-2.06,.78,.29,.66,.68), sec(-1.95,.82,.27,.71,.74), sec(-1.6,.855,.26,.79,.77), sec(-.95,.87,.25,.89,.79), sec(-.2,.875,.25,.93,.80), sec(.9,.875,.25,.95,.80), sec(1.6,.865,.26,.97,.78), sec(1.92,.84,.29,.965,.76), sec(2.03,.79,.32,.92,.71), sec(2.09,.70,.40,.80,.60)], 0)
def csec(y, w, wt, z0, z1): return [(-w,y,z0), (-wt,y,z1), (0,y,z1+.03), (wt,y,z1), (w,y,z0)]
loft(bm, uv, [csec(-.98,.76,.74,.90,.91), csec(-.28,.78,.60,.92,1.36), csec(.25,.79,.60,.93,1.41), csec(1.05,.79,.59,.94,1.38), csec(1.78,.74,.66,.95,.99)], 1)
loft(bm, uv, [[(-w,y,z),(-w,y,z+.03),(w,y,z+.03),(w,y,z)] for y, w, z in ((-.26,.605,1.355), (.25,.615,1.405), (1.04,.6,1.375))], 0)
for s in (-1, 1):
    box(bm, uv, *sorted((s*.40, s*.72))[:1], -2.11, .50, sorted((s*.40, s*.72))[1], -2.0, .62, 3, True)
    a, b = sorted((s*.40, s*.73)); box(bm, uv, a, 1.9, .70, b, 2.10, .80, 4, True)
    a, b = sorted((s*.80, s*1.0)); box(bm, uv, a, -.72, .93, b, -.58, 1.05, 0, True)
    for y in (-.02, .82):   # стійки даху
        for i in range(1): loft(bm, uv, [[(s*.80,y-.035,.92),(s*.80,y+.035,.92),(s*.775,y+.035,.92),(s*.775,y-.035,.92)], [(s*.615,y-.035,1.39),(s*.615,y+.035,1.39),(s*.59,y+.035,1.39),(s*.59,y-.035,1.39)]], 2)
box(bm, uv, -.26, 2.07, .50, .26, 2.105, .62, 5, True); box(bm, uv, -.34, -2.125, .34, .34, -2.0, .46, 2, True); box(bm, uv, -.6, 1.98, .24, .6, 2.09, .38, 2, True)
for s in (-1, 1):
    for y in (-1.32, 1.28):   # темні арки
        a, b = sorted((s*.80, s*.880)); vs = []
        n = 14; c0 = [bm.verts.new((s*.880, y+.40*math.cos(math.pi*i/(n-1)), .30+.40*math.sin(math.pi*i/(n-1)))) for i in range(n)]
        f = bm.faces.new(c0 if s > 0 else c0[::-1]); f.material_index = 2
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
car = make('car_body', bm, CM); car.data.shade_smooth(); car.data.set_sharp_from_angle(angle=math.radians(42))
bm, uv = new()
def wheel(r0, r1, x0, x1, mi, n=20):
    a = [bm.verts.new((x0, r0*math.cos(2*math.pi*i/n), r0*math.sin(2*math.pi*i/n))) for i in range(n)]; b = [bm.verts.new((x1, r1*math.cos(2*math.pi*i/n), r1*math.sin(2*math.pi*i/n))) for i in range(n)]
    for i in range(n): bm.faces.new((a[i], a[(i+1)%n], b[(i+1)%n], b[i])).material_index = mi
    return a, b
for s in (-1, 1): 
    a, b = wheel(.32, .32, 0, s*.10, 2); a, b = wheel(.32, .22, s*.10, s*.11, 2); 
    for i in range(5):
        t = 2*math.pi*i/5; d = Vector((0, math.cos(t), math.sin(t))); p = Vector((0, -math.sin(t), math.cos(t))); X = Vector((s*.105, 0, 0))
        bm.faces.new([bm.verts.new(X + d*.02 + p*.05), bm.verts.new(X + d*.02 - p*.05), bm.verts.new(X + d*.21 - p*.03), bm.verts.new(X + d*.21 + p*.03)]).material_index = 5
    c_ = [bm.verts.new((s*.085, .22*math.cos(2*math.pi*i/16), .22*math.sin(2*math.pi*i/16))) for i in range(16)]; bm.faces.new(c_).material_index = 2
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
whl = make('car_wheel', bm, CM)
log('car')

# ---------- пішохід: скелет, дві деталізації, кліпи walk та idle ----------
B = {  # кістка: (батько, голова, хвіст)
 'hips': (None, (0,0,.95), (0,0,1.08)), 'spine': ('hips', (0,0,1.08), (0,0,1.45)), 'head': ('spine', (0,0,1.50), (0,0,1.75)),
 **{f'arm{k}': ('spine', (s*.20,0,1.42), (s*.23,0,1.14)) for k, s in (('L',1),('R',-1))}, **{f'fore{k}': (f'arm{k}', (s*.23,0,1.14), (s*.24,0,.86)) for k, s in (('L',1),('R',-1))},
 **{f'leg{k}': ('hips', (s*.095,0,.93), (s*.10,0,.50)) for k, s in (('L',1),('R',-1))}, **{f'shin{k}': (f'leg{k}', (s*.10,0,.50), (s*.10,0,.09)) for k, s in (('L',1),('R',-1))}, **{f'foot{k}': (f'shin{k}', (s*.10,0,.09), (s*.10,-.16,.03)) for k, s in (('L',1),('R',-1))}}
ad = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', ad); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, (p_, h, t) in B.items():
    e = ad.edit_bones.new(n); e.head, e.tail = h, t; e.roll = 0; e.parent = ad.edit_bones[p_] if p_ else None
bpy.ops.object.mode_set(mode='OBJECT')
SKIN, SHIRT, PANTS, HAIR = range(4)
PARTS = [('hips',(0,0,.98),(.155,.105,.13),PANTS),('spine',(0,0,1.26),(.185,.115,.25),SHIRT),('spine',(0,0,1.49),(.05,.05,.07),SKIN),('head',(0,-.01,1.62),(.085,.10,.125),SKIN),('head',(0,.018,1.665),(.094,.105,.105),HAIR)]
for k, s in (('L',1),('R',-1)):
    PARTS += [(f'arm{k}',(s*.215,0,1.29),(.055,.06,.17),SHIRT),(f'fore{k}',(s*.236,0,1.01),(.043,.047,.16),SHIRT),(f'fore{k}',(s*.24,-.005,.83),(.035,.045,.07),SKIN),(f'leg{k}',(s*.097,0,.72),(.082,.092,.26),PANTS),(f'shin{k}',(s*.10,0,.30),(.058,.066,.25),PANTS),(f'foot{k}',(s*.10,-.055,.045),(.05,.13,.05),HAIR)]
pm = mat('ped', (.5,.5,.5))
def ped(name, u, v):
    bm, uv = new(); who = []
    for bone, c_, r_, z in PARTS:
        vs = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)['verts']
        for q in vs:
            n = q.co.copy(); sq = lambda t: math.copysign(abs(t) ** .72, t); q.co = Vector((c_[0]+r_[0]*sq(n.x), c_[1]+r_[1]*sq(n.y), c_[2]+r_[2]*sq(n.z))); who.append((q, bone))
            for l in q.link_loops: l[uv].uv = ((z + .5) / 4, .5)
    bm.verts.index_update(); who = [(q.index, b) for q, b in who]
    o = make(name, bm, [pm], True)
    for b in B: o.vertex_groups.new(name=b)
    for i, b in who: o.vertex_groups[b].add([i], 1, 'REPLACE')
    o.parent = rig; m = o.modifiers.new('arm', 'ARMATURE'); m.object = rig; return o
peds = [ped('ped_hi', 10, 7), ped('ped_lo', 5, 4)]
rig.animation_data_create()
def clip(name, frames, fn):
    a = bpy.data.actions.new(name); rig.animation_data.action = a
    for f in range(0, frames + 1, 2):
        pose = fn(f / frames * 2 * math.pi)
        for b in rig.pose.bones:
            b.rotation_mode = 'XYZ'; b.rotation_euler = (pose.get(b.name, 0), 0, 0); b.keyframe_insert('rotation_euler', frame=f)
        h = rig.pose.bones['hips']; h.location = (0, pose.get('_z', 0), 0); h.keyframe_insert('location', frame=f)
    t = rig.animation_data.nla_tracks.new(); t.name = name; t.strips.new(name, 0, a); rig.animation_data.action = None
def walk(t):
    d = {'_z': .018*math.cos(2*t), 'spine': .03}
    for k, p_ in (('L', 0), ('R', math.pi)):
        s = math.sin(t + p_); d['leg'+k] = s*.46; d['shin'+k] = -max(0, math.sin(t + p_ + 1.35))*.85 - .06; d['foot'+k] = .12*s; d['arm'+k] = -s*.38; d['fore'+k] = .28 + .12*s
    return d
clip('walk', 26, walk); clip('idle', 48, lambda t: {'spine': .015*math.sin(t), 'head': .05*math.sin(t+1), 'foreL': .12, 'foreR': .12})
log('ped', [len(p_.data.polygons) for p_ in peds])

def export(name, objs, anim=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.hide_set(False); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), use_selection=True, export_apply=not anim, export_animations=anim, export_animation_mode='NLA_TRACKS' if anim else 'ACTIONS', export_materials='EXPORT', export_yup=True)
export('props', [lamp, *trees, car, whl]); export('ped', [rig, *peds], True)
if 'models' in argv: log('models only'); sys.exit(0)   # швидкий режим: без запікання

# ---------- розгортка для світла: один атлас на весь полігон ----------
bpy.ops.object.select_all(action='DESELECT')
for o in static:
    o.data.uv_layers.new(name='light'); o.data.uv_layers.active = o.data.uv_layers['light']
hi = [o for o in static if not o.name.endswith('_lo')]; lo = [o for o in static if o.name.endswith('_lo')]
for o in static: o.select_set(True)
bpy.context.view_layer.objects.active = static[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=1.5 / SIZE, rotate=True, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
log('uv packed')

# ---------- світло ----------
AZ, EL = math.radians(14), math.radians(13)
to_sun = Vector((math.sin(AZ)*math.cos(EL), math.cos(AZ)*math.cos(EL), math.sin(EL)))
sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = math.pi; sd.angle = math.radians(1.2); sun = bpy.data.objects.new('sun', sd); sun.rotation_euler = to_sun.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(sun)
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes['Background']
tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs['Z'], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0])
e = rp.color_ramp.elements; e[0].position = 0; e[0].color = (.75,.42,.26,1); e[1].position = .75; e[1].color = (.16,.24,.42,1); bg.inputs[1].default_value = .55
ll = []
for x, y, z in level['lamps']:
    d = bpy.data.lights.new('l', 'POINT'); d.energy = 260; d.color = (1, .62, .28); d.shadow_soft_size = .16; o = bpy.data.objects.new('l', d); o.location = (x - math.copysign(.45, x), y, z + 4.75); scene.collection.objects.link(o); ll.append(o)
for o in (lamp, *trees, car, whl, *peds): o.hide_render = True

scene.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
cy = scene.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 4; cy.diffuse_bounces = 3
img = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
for m in {m for o in static for m in o.data.materials}:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
scene.render.bake.margin = 3; scene.render.bake.use_pass_color = False
def bake(objs, direct, indirect, clear=True):
    b = scene.render.bake; b.use_pass_direct, b.use_pass_indirect, b.use_clear = direct, indirect, clear
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='DIFFUSE')
def joined(objs, name):   # печемо одним об'єктом: окремий запуск Cycles на кожен будинок у десятки разів повільніший
    cp = []
    for o in objs:
        c_ = o.copy(); c_.data = o.data.copy(); scene.collection.objects.link(c_); cp.append(c_)
    bpy.ops.object.select_all(action='DESELECT')
    for c_ in cp: c_.hide_render = False; c_.select_set(True)
    bpy.context.view_layer.objects.active = cp[0]; bpy.ops.object.join(); cp[0].name = name; return cp[0]
ground = [o for o in hi if not o.name.startswith('bld_')]
J_hi, J_lo = joined(hi, 'J_hi'), joined(lo, 'J_lo')
for o in static: o.hide_render = True
def bake_all(direct, indirect):   # далекі моделі печемо окремо, щоб не затіняли ближні
    J_hi.hide_render, J_lo.hide_render = False, True; bake([J_hi], direct, indirect, True)
    J_hi.hide_render, J_lo.hide_render = True, False
    for o in ground: o.hide_render = False
    bake([J_lo], direct, indirect, False)
    for o in ground: o.hide_render = True
def buf():
    a = np.empty(SIZE*SIZE*4, np.float32); img.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
sun.hide_render = True; bake_all(True, True); sky = buf(); log('sky+lamps', sky.max(), np.percentile(sky, 99.5))
sun.hide_render = False; wd_s = bg.inputs[1].default_value; bg.inputs[1].default_value = 0
for o in ll: o.hide_render = True
bake_all(False, True); bounce = buf(); log('sun bounce', bounce.max())
bake_all(True, False); sunb = buf(); log('sun direct', sunb.max())
total = sky + bounce * np.array([1, .62, .36]) * .9     # колір сонця такий самий, як у грі
SCALE = float(max(1, np.percentile(total, 99.8)))
srgb = lambda x: np.where(x <= .0031308, x*12.92, 1.055*np.power(np.clip(x, 1e-8, 1), 1/2.4) - .055)
save('light', srgb(np.clip(total / SCALE, 0, 1))); save('sun', srgb(np.clip(sunb, 0, 1)))
level.update(lightScale=SCALE, toSun=[to_sun.x, to_sun.z, -to_sun.y])
# координати Blender (x, y, z) -> гра (x, z, -y)
conv = lambda p_: [p_[0], p_[2], -p_[1]]
for b in level['boxes']: b['c'] = conv(b['c']); b['h'] = [b['h'][0], b['h'][2], b['h'][1]]
level['trees'] = [[*conv(t), t[3], t[4]] for t in level['trees']]; level['lamps'] = [conv(t) for t in level['lamps']]
json.dump(level, open(os.path.join(OUT, 'level.json'), 'w'))
for o in (J_hi, J_lo): bpy.data.objects.remove(o)
for o in static: o.hide_render = False
export('street', static); log('done', SCALE)
