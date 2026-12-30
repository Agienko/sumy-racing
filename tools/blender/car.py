"""Машина гравця: вигаданий седан, жодної реальної марки. Ніс дивиться в -Y, кермо ліворуч (+X).
   Blender -b --factory-startup -P tools/blender/car.py -- build/city [preview.png]
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city'))
from geo import Geo, write_glb
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]; TAU = 2 * math.pi
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
NAMES = ['paint', 'glass', 'black', 'chrome', 'rim', 'head', 'amber', 'plate', 'interior', 'seat', 'gauge', 'tail', 'mirror', 'dial', 'radio', 'emblem']; MI = {n: i for i, n in enumerate(NAMES)}
SHOW = dict(paint=(.42, .02, .015), glass=(.02, .03, .035), black=(.012, .012, .013), chrome=(.6, .6, .62), rim=(.45, .45, .47), head=(.9, .88, .8), amber=(.7, .2, .01), plate=(.8, .8, .78), interior=(.03, .026, .022), seat=(.16, .08, .045), gauge=(.8, .5, .25), tail=(.45, .01, .008), mirror=(.6, .6, .62), dial=(.05, .05, .05), radio=(.05, .05, .05), emblem=(.6, .6, .62))
for n in NAMES:
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*SHOW[n], 1); b.inputs['Roughness'].default_value = {'paint': .25, 'glass': .05, 'chrome': .15}.get(n, .6); b.inputs['Metallic'].default_value = 1 if n in ('chrome', 'rim') else 0
    if n == 'glass': b.inputs['Alpha'].default_value = .45
def make(name, bm, angle=34):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    for n in NAMES: me.materials.append(bpy.data.materials[n])
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o
def interp(keys, s):   # монотонний кубічний сплайн
    x = [k[0] for k in keys]; out = []
    i = max(0, min(len(x) - 2, next((j - 1 for j in range(len(x)) if x[j] > s), len(x) - 2))); h = x[i + 1] - x[i]; t = (s - x[i]) / h
    for c in range(1, len(keys[0])):
        d = lambda j: 0 if j <= 0 or j >= len(x) - 1 else (lambda a, b: 0 if a * b <= 0 else 2 * a * b / (a + b))((keys[j][c] - keys[j - 1][c]) / (x[j] - x[j - 1]), (keys[j + 1][c] - keys[j][c]) / (x[j + 1] - x[j]))
        d0 = d(i) if i else (keys[1][c] - keys[0][c]) / (x[1] - x[0]) * 1.6; d1 = d(i + 1) if i + 1 < len(x) - 1 else (keys[-1][c] - keys[-2][c]) / (x[-1] - x[-2]) * 1.6; p, q = keys[i][c], keys[i + 1][c]
        out.append((2 * t ** 3 - 3 * t * t + 1) * p + (t ** 3 - 2 * t * t + t) * h * d0 + (-2 * t ** 3 + 3 * t * t) * q + (t ** 3 - t * t) * h * d1)
    return out

# ---------- кузов: перерізи вздовж машини ----------
KEYS = [(-2.12, .60, .37, .55), (-2.08, .72, .29, .615), (-1.96, .80, .225, .675), (-1.6, .845, .20, .755), (-1.0, .868, .20, .865), (-.3, .878, .20, .905), (.8, .878, .20, .93), (1.5, .868, .205, .955), (1.86, .845, .235, .965), (2.04, .79, .29, .945), (2.11, .70, .36, .84)]
def section(s):
    w, b, t = interp(KEYS, s); h = t - b
    r = [(w - .15, b), (w - .045, b + .035), (w - .012, b + .12), (w, b + h * .34), (w + .002, b + h * .50), (w - .002, b + h * .605), (w - .016, b + h * .66), (w - .030, b + h * .80), (w - .055, t - .045), (w - .095, t - .012), (w - .16, t + .006), (w * .62, t + .022), (w * .30, t + .032), (0, t + .035)]
    return r
DOORS = [(-.68, .20), (.20, .86)]; HOOD = (-1.93, -1.02); BOOT = (1.60, 2.03); marks = sorted({*[round(v, 3) for d in DOORS for v in d], *HOOD, *BOOT, -2.12, 2.11, -.98, 1.52})
st = []
for a, b in zip(marks, marks[1:]): n = max(1, math.ceil((b - a) / .085)); st += [a + (b - a) * i / n for i in range(n)]
st.append(marks[-1])
bm = bmesh.new(); rows = []
for s in st: r = section(s); rows.append([bm.verts.new((x, s, z)) for x, z in r] + [bm.verts.new((-x, s, z)) for x, z in r[-2::-1]])
n = len(rows[0])
for a, b in zip(rows, rows[1:]):
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); body = make('body', bm)
WH = [(.84, -1.32), (-.84, -1.32), (.84, 1.28), (-.84, 1.28)]   # як у src/config/vehicle.ts
for i, (x, y) in enumerate(WH):   # колісні арки
    c = bmesh.new(); sg = 1 if x > 0 else -1; a = [[c.verts.new((sg * xx, y + .392 * math.cos(TAU * k / 40), .325 + .392 * math.sin(TAU * k / 40))) for k in range(40)] for xx in (.50, 1.1)]
    for k in range(40): c.faces.new((a[0][k], a[0][(k + 1) % 40], a[1][(k + 1) % 40], a[1][k]))
    c.faces.new(a[0]); c.faces.new(a[1][::-1]); bmesh.ops.recalc_face_normals(c, faces=c.faces)
    for f in c.faces: f.material_index = MI['black']
    o = make('cut%d' % i, c); m = body.modifiers.new('b%d' % i, 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = o; m.solver = 'EXACT'; m.material_mode = 'INDEX' if hasattr(m, 'material_mode') else None
dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); bm.from_mesh(body.evaluated_get(dg).to_mesh())
PART, WIN = bm.faces.layers.int.new('part'), bm.faces.layers.int.new('win')   # деталь, що може відпасти, і номер шибки
PARTS = ['body', 'hood', 'boot', 'bumper_f', 'bumper_r', 'mirror_l', 'mirror_r']; WINS = ['front', 'fl', 'fr', 'rl', 'rr', 'back']   # порядок як у src/core/damage.ts
for o in [o for o in bpy.data.objects if o.name.startswith('cut')]: bpy.data.objects.remove(o)
bpy.data.objects.remove(body); tree = BVHTree.FromBMesh(bm)
PAINT = lambda f: f.material_index == MI['paint']
def seam(sel, t=.0045, inner=None):   # темний шов навколо панелі
    fs = [f for f in bm.faces if PAINT(f) and sel(f, f.calc_center_median())]
    if fs:
        r = bmesh.ops.inset_region(bm, faces=fs, thickness=t, depth=0, use_boundary=True, use_even_offset=True)
        for f in r['faces']: f.material_index = MI['black']
for lo, hi in DOORS: 
    for sg in (1, -1): seam(lambda f, c: lo < c.y < hi and c.x * sg > .6 and c.z > .30)
seam(lambda f, c: HOOD[0] < c.y < HOOD[1] and f.normal.z > .55 and abs(c.x) < .70)
seam(lambda f, c: BOOT[0] < c.y < BOOT[1] and f.normal.z > .55 and abs(c.x) < .68)
BUMPER = {'bumper_f': (-1, 1.74, .495), 'bumper_r': (1, 1.70, .555)}   # бік, звідки вздовж машини, висота розрізу
def in_bumper(c, k): sg, y, z = BUMPER[k]; return c.y * sg > y and c.z < z
for k, (sg, y, z) in BUMPER.items():
    for co, no, sel in ((Vector((0, sg * y, 0)), Vector((0, 1, 0)), lambda c: c.y * sg > y - .3), (Vector((0, 0, z)), Vector((0, 0, 1)), lambda c: c.y * sg > y)):
        fs = [f for f in bm.faces if sel(f.calc_center_median())]; bmesh.ops.bisect_plane(bm, geom=fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts}), plane_co=co, plane_no=no, dist=1e-5)
    bm.normal_update(); seam(lambda f, c: in_bumper(c, k))
for f in bm.faces:   # нижній обвіс
    c = f.calc_center_median()
    if PAINT(f) and c.z < .27: f.material_index = MI['black']
bmesh.ops.delete(bm, geom=[f for f in bm.faces if -.98 < f.calc_center_median().y < 1.52 and f.normal.z > .5 and abs(f.calc_center_median().x) < .73 and f.calc_center_median().z > .7], context='FACES')
deck = lambda s: interp(KEYS, s)[2]

# ---------- кабіна: контури, що звужуються догори ----------
def contour(t):
    front, rear, w = -1.0 + .90 * t, 1.56 - .68 * t, .785 - .19 * t ** 1.25; zt = 1.335; P = []
    def pt(x, y): z0 = deck(max(-1.6, min(1.6, y))) + .002; return Vector((x, y, z0 + (zt - z0) * t))
    fx = w - .055
    for k in range(9): x = fx * (1 - 2 * k / 8); P.append(pt(x, front - .10 * (1 - (x / w) ** 2) * (1 - .35 * t)))
    side = [front + .075, *(front + .075 + (.16 - front) * q for q in (.33, .66)), .185, .245, *(.245 + (rear - .33) * q for q in (.33, .66)), rear - .09]
    for k, y in enumerate(side): P.append(pt(-w - .012 * math.sin(math.pi * k / 7), y))
    for k in range(9): x = -fx * (1 - 2 * k / 8); P.append(pt(x, rear + .05 * (1 - (x / w) ** 2)))
    for k, y in enumerate(side[::-1]): P.append(pt(w + .012 * math.sin(math.pi * k / 7), y))
    return P
LV = [0, .05, .28, .52, .76, .93, 1]; rings = [contour(t) for t in LV]; top = rings[-1]; cen = Vector((0, (-.1 + .88) / 2, 0))
for k, up in ((.955, .028), (.86, .048), (.66, .066), (.36, .078)): rings.append([Vector((cen.x + (p.x - cen.x) * k, cen.y + (p.y - cen.y) * k, 1.335 + up)) for p in top])
V = [[bm.verts.new(p) for p in r] for r in rings]; N = len(V[0]); win = {}; shell = []
def zone(i):   # яке вікно між точками i та i+1
    if i < 8: return 'front'
    if 9 <= i < 12: return 'fl'
    if 13 <= i < 16: return 'rl'
    if 17 <= i < 25: return 'back'
    if 26 <= i < 29: return 'rr'
    if 30 <= i < 33: return 'fr'
    return None
for a in range(len(V) - 1):
    for i in range(N):
        f = bm.faces.new((V[a][(i + 1) % N], V[a][i], V[a + 1][i], V[a + 1][(i + 1) % N])); z = zone(i)
        if 1 <= a <= 4 and z: win.setdefault(z, []).append(f)
        shell.append(f)
shell.append(bm.faces.new(V[-1][::-1])); bm.normal_update()
for f in shell:
    if f.normal.dot(f.calc_center_median() - Vector((0, .3, .8))) < 0: f.normal_flip()
liner = [f for f in shell if not any(f in w for w in win.values())]
inner = []
for f in liner: inner.append([v.co - f.normal * .022 for v in f.verts][::-1])
for z, fs in win.items():
    for f in fs: f.material_index = MI['glass']; f[WIN] = WINS.index(z) + 1
    r = bmesh.ops.inset_region(bm, faces=fs, thickness=.016, depth=0, use_boundary=True, use_even_offset=True)
    for f in r['faces']: f.material_index = MI['black']
for q in inner: bm.faces.new([bm.verts.new(p) for p in q]).material_index = MI['interior']
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])

# ---------- деталі, спроєктовані на кузов ----------
for f in bm.faces:
    c = f.calc_center_median()
    if not f[WIN] and f.normal.z > .5 and c.z < 1.0:
        if HOOD[0] < c.y < HOOD[1] and abs(c.x) < .70: f[PART] = 1
        elif BOOT[0] < c.y < BOOT[1] and abs(c.x) < .68: f[PART] = 2
def patch(us, vs, mat, axis='front', off=.006, mirror=True, round_=.0, rim=None, side=1):
    """Сітка в площині, притиснута до поверхні кузова променями. axis: front (-y), back (+y), side (x)"""
    if rim: off = max(off, .012); patch((us[0] - rim, us[1] + rim), (vs[0] - rim, vs[1] + rim), 'black', axis, off - .008, mirror, round_, None, side)   # ближче рамка на кутах прорізала б скло
    d = {'front': Vector((0, 1, 0)), 'back': Vector((0, -1, 0)), 'side': Vector((-side, 0, 0))}[axis]; nu, nv = 12, 6
    for sg in ((1, -1) if mirror else (1,)):
        g = []
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                a, b = i / nu, j / nv; cu, cv = (us[0] + us[1]) / 2, (vs[0] + vs[1]) / 2; e = 1 - round_ * (abs(2 * b - 1) ** 4); e2 = 1 - round_ * (abs(2 * a - 1) ** 4)
                u, v = cu + (us[1] - us[0]) * (a - .5) * e, cv + (vs[1] - vs[0]) * (b - .5) * e2; o = Vector((sg * u, -4, v)) if axis == 'front' else Vector((sg * u, 4, v)) if axis == 'back' else Vector((side * 3 * sg, u, v)); dd = Vector((d.x * sg, d.y, d.z))
                h, nrm, _, _ = tree.ray_cast(o, dd); row.append(bm.verts.new((h + (nrm if nrm.dot(dd) < 0 else -nrm) * off) if h else o + dd * 2))
            g.append(row)
        for j in range(nv):
            for i in range(nu):
                q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]); f = bm.faces.new(q); f.normal_update(); f.material_index = MI[mat]
                if f.normal.dot(dd) > 0: f.normal_flip()
patch((.39, .765), (.535, .650), 'head', round_=.22, rim=.012); patch((.30, .385), (.555, .630), 'black', round_=.3)
patch((-.36, .36), (.50, .585), 'black', mirror=False, round_=.12); 
for z in (.522, .545, .568): patch((-.34, .34), (z - .004, z + .004), 'chrome', mirror=False, off=.012)
patch((-.50, .50), (.30, .405), 'black', mirror=False, round_=.15); patch((-.255, .255), (.415, .492), 'plate', mirror=False, off=.012, rim=.008)
patch((.60, .74), (.325, .385), 'head', round_=.5, rim=.01)
patch((.43, .755), (.68, .80), 'tail', 'back', round_=.2, rim=.01); patch((-.40, .40), (.735, .755), 'tail', 'back', mirror=False); patch((-.26, .26), (.60, .69), 'plate', 'back', mirror=False, off=.012, rim=.008); patch((-.40, .40), (.345, .395), 'black', 'back', mirror=False, round_=.12); patch((.50, .64), (.36, .385), 'amber', 'back', round_=.3)
patch((-.055, .055), (.590, .650), 'emblem', mirror=False, off=.012, round_=.3); patch((-.055, .055), (.765, .825), 'emblem', 'back', mirror=False, off=.010, round_=.3)
for y0, y1 in ((.02, .15), (.70, .82)): patch((y0, y1), (.715, .738), 'chrome', 'side', off=.016, round_=.3, rim=.006)
patch((-1.72, -1.66), (.60, .625), 'amber', 'side', round_=.4); patch((-.86, .86), (.335, .375), 'black', 'side', off=.008)
for f in bm.faces:   # бампери разом із номерами, протитуманками й решітками на них
    for k in BUMPER:
        if in_bumper(f.calc_center_median(), k): f[PART] = PARTS.index(k)
def blob(c, h, mat, rot=(0, 0, 0), bev=.35, tgt=None, part=0):   # коробка зі скругленими краями
    b = tgt or bm; r = bmesh.ops.create_cube(b, size=2); vs = r['verts']; from mathutils import Euler; e = Euler(rot)
    es = list({e_ for v in vs for e_ in v.link_edges}); q = bmesh.ops.bevel(b, geom=es + vs, offset=bev, segments=3, profile=.6, affect='EDGES'); allv = {v for f in q['faces'] for v in f.verts} | {v for v in vs if v.is_valid}
    fs = {f for v in allv for f in v.link_faces}
    for v in allv: v.co = Vector(c) + e.to_matrix() @ Vector((v.co.x * h[0], v.co.y * h[1], v.co.z * h[2]))
    for f in fs:
        f.material_index = MI[mat]
        if part: f[PART] = part
def ring(b, c, R, r, mat, n=28, m=8, axis='x', a0=0, a1=TAU):
    P = []
    for i in range(n + (a1 - a0 < TAU - .01)):
        t = a0 + (a1 - a0) * i / n; row = []
        for j in range(m): q = TAU * j / m; rr = R + r * math.cos(q); u, v, w = rr * math.cos(t), rr * math.sin(t), r * math.sin(q); row.append(b.verts.new(Vector(c) + (Vector((w, u, v)) if axis == 'x' else Vector((u, w, v)))))
        P.append(row)
    full = a1 - a0 > TAU - .01; new = []
    for i in range(n if full else n): 
        for j in range(m): A, B = P[i], P[(i + 1) % len(P)]; f = b.faces.new((A[j], A[(j + 1) % m], B[(j + 1) % m], B[j])); f.material_index = MI[mat]; new.append(f)
    bmesh.ops.recalc_face_normals(b, faces=new)
for x, y in WH: sx = math.copysign(interp(KEYS, y)[0] - .006, x); ring(bm, (sx, y, .325), .398, .014, 'paint', 30, 6, 'x', math.radians(-14), math.radians(194))
for sg in (1, -1):   # дзеркала
    m = 5 if sg > 0 else 6; blob((sg * .955, -.66, .985), (.105, .055, .07), 'paint', (0, 0, sg * .12), part=m); blob((sg * .86, -.655, .945), (.05, .03, .018), 'black', part=m); blob((sg * .955, -.603, .985), (.085, .006, .053), 'mirror', (0, 0, sg * .12), part=m)
blob((-.50, 2.03, .275), (.035, .05, .018), 'chrome')
# двірники
for x0 in (.34, -.20): blob((x0, -1.045, .905), (.25, .009, .006), 'black', (.55, 0, .05))

# ---------- під капотом, у багажнику, за бамперами ----------
def quadf(p, mat): bm.faces.new([bm.verts.new(q) for q in p]).material_index = MI[mat]
def tub(x, y0, y1, z, top0, top1, mat='black'):   # коробка без кришки, грані всередину
    a, b, c, d = (-x, y0), (x, y0), (x, y1), (-x, y1); T = {a: top0, b: top0, c: top1, d: top1}; quadf([(*q, z) for q in (a, b, c, d)], mat)
    for p, q in ((a, b), (b, c), (c, d), (d, a)): quadf([(*q, z), (*p, z), (*p, T[p]), (*q, T[q])], mat)
tub(.72, -1.95, -1.0, .50, deck(-1.95) - .012, deck(-1.0) - .02); tub(.70, 1.585, 2.045, .56, deck(1.6) - .02, deck(2.03) - .015, 'interior')
blob((-.02, -1.42, .62), (.25, .21, .115), 'rim', bev=.25); blob((-.02, -1.42, .735), (.17, .15, .02), 'black', bev=.4); blob((0, -1.80, .60), (.46, .03, .085), 'black', bev=.2); blob((0, -1.835, .655), (.48, .012, .012), 'chrome')
blob((.50, -1.28, .66), (.12, .09, .085), 'black', bev=.2); blob((.50, -1.28, .75), (.02, .02, .012), 'chrome'); blob((-.50, -1.30, .67), (.10, .12, .075), 'interior', bev=.4); blob((-.47, -1.60, .62), (.09, .07, .07), 'plate', bev=.4)
for x in (-.12, 0, .12): ring(bm, (x, -1.62, .60), .06, .012, 'black', 12, 5, 'x')
for k, (sg, y, z) in BUMPER.items():
    q = [(-.80, sg * (y + .005), .22), (.80, sg * (y + .005), .22), (.80, sg * (y + .005), z), (-.80, sg * (y + .005), z)]; quadf(q if sg < 0 else q[::-1], 'black')
    e = sg * 2.06; q = [(-.70, e, z + .002), (.70, e, z + .002), (.82, sg * y, z + .002), (-.82, sg * y, z + .002)]; quadf(q[::-1] if sg < 0 else q, 'black')
    blob((0, sg * (y + .22), .40), (.62, .035, .05), 'rim', bev=.2)
    for x in (-.45, .45): blob((x, sg * (y + .10), .40), (.04, .10, .035), 'rim', bev=.2)

# ---------- салон ----------
for sg in (1, -1):
    ys = [-1.0, -.4, .2, .8, 1.5]
    for a, b in zip(ys, ys[1:]): q = [(sg * .735, a, .28), (sg * .735, b, .28), (sg * .752, b, deck(b) + .01), (sg * .752, a, deck(a) + .01)]; quadf(q if sg < 0 else q[::-1], 'interior')
    blob((sg * .70, -.25, .66), (.045, .30, .028), 'seat'); blob((sg * .70, .56, .67), (.045, .22, .028), 'seat'); blob((sg * .728, -.3, .50), (.02, .34, .07), 'interior')
quadf([(-.74, -1.0, .27), (.74, -1.0, .27), (.74, 1.5, .27), (-.74, 1.5, .27)], 'interior'); quadf([(-.75, 1.1, .93), (.75, 1.1, .93), (.75, 1.56, .965), (-.75, 1.56, .965)], 'interior'); quadf([(.74, -.98, .27), (-.74, -.98, .27), (-.74, -.98, .95), (.74, -.98, .95)][::-1], 'interior')
blob((0, -.80, .765), (.74, .26, .125), 'interior', (.05, 0, 0), .5); blob((.34, -.62, .885), (.21, .13, .045), 'interior', (.12, 0, 0), .6); blob((0, -.60, .60), (.13, .10, .24), 'interior', (-.2, 0, 0)); blob((0, -.15, .40), (.10, .42, .10), 'interior'); blob((0, -.36, .55), (.022, .022, .07), 'black'); blob((0, -.36, .63), (.03, .03, .03), 'black', bev=.7)
for x in (.265, .415): ring(bm, (x, -.505, .86), .052, .004, 'rim', 24, 5, 'y'); blob((x, -.507, .86), (.047, .002, .047), 'black', bev=.6); quadf([(x + .046, -.5035, .814), (x - .046, -.5035, .814), (x - .046, -.5035, .906), (x + .046, -.5035, .906)], 'dial')
blob((0, -.512, .74), (.085, .012, .05), 'black', (-.2, 0, 0)); quadf([(.115, -.482, .665), (-.115, -.482, .665), (-.115, -.505, .81), (.115, -.505, .81)], 'radio')
for x in (-.5, .56): blob((x, -.545, .80), (.05, .012, .025), 'black')
for x in (.36, -.36):
    blob((x, .02, .47), (.235, .25, .085), 'seat', (-.10, 0, 0)); blob((x, .33, .78), (.225, .075, .33), 'seat', (-.22, 0, 0)); blob((x, .425, 1.13), (.115, .042, .075), 'seat', (-.15, 0, 0)); blob((x, .06, .34), (.2, .2, .07), 'black')
blob((0, .92, .47), (.68, .25, .09), 'seat', (-.08, 0, 0)); blob((0, 1.20, .74), (.68, .075, .27), 'seat', (-.32, 0, 0))
blob((0, -.12, 1.275), (.115, .018, .032), 'black'); blob((0, -.098, 1.275), (.105, .004, .026), 'mirror')
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-9], context='FACES'); body = make('body', bm)

# ---------- кермо й колеса ----------
bm = bmesh.new(); ring(bm, (0, 0, 0), .178, .0145, 'black', 36, 8, 'y'); blob((0, .0, -.005), (.055, .022, .045), 'interior', bev=.5)
for a in (0, math.pi, -math.pi / 2): blob((.105 * math.cos(a), 0, .105 * math.sin(a)), (.065, .008, .017), 'interior', (0, -a, 0))
steer = make('steering', bm); bm = bmesh.new(); quadf([(.0022, 0, -.008), (-.0022, 0, -.008), (-.0010, 0, .036), (.0010, 0, .036)], 'gauge'); needle = make('needle', bm)   # стрілку крутить гра
SP, ST = Vector((.34, -.425, .82)), math.radians(-22)
def wheel(sg):
    b = bmesh.new(); prof = [(.205, -.092), (.292, -.098), (.312, -.086), (.32, -.055), (.32, .055), (.312, .086), (.292, .098), (.222, .096), (.214, .086)]; n = 44; R = []
    for r, x in prof: R.append([b.verts.new((sg * x, r * math.cos(TAU * k / n), r * math.sin(TAU * k / n))) for k in range(n)])
    for i, (A, B) in enumerate(zip(R, R[1:])):
        for k in range(n): b.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k])).material_index = MI['black']
    P = [[b.verts.new((sg * x, r * math.cos(TAU * k / n), r * math.sin(TAU * k / n))) for k in range(n)] for r, x in ((.222, .094), (.214, .098), (.200, .090), (.193, .03), (.193, -.09))]
    for A, B in zip(P, P[1:]):
        for k in range(n): b.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k])).material_index = MI['rim']
    for i in range(5):
        for e in (-.17, .17):
            t = TAU * i / 5; f = lambda r, w, a: Vector((0, r * math.cos(a) - w * math.sin(a), r * math.sin(a) + w * math.cos(a))); q = []
            for x in (.074, .045): q.append([Vector((sg * (x + dx), 0, 0)) + v for v, dx in ((f(.035, -.016, t + e * .5), .006), (f(.035, .016, t + e * .5), .006), (f(.200, .013, t + e), 0), (f(.200, -.013, t + e), 0))])
            vs = [[b.verts.new(p) for p in k] for k in q]; b.faces.new(vs[0]).material_index = MI['rim']
            for k in range(4): b.faces.new((vs[0][k], vs[0][(k + 1) % 4], vs[1][(k + 1) % 4], vs[1][k])).material_index = MI['rim']
    for r, x, m in ((.052, .082, 'rim'), (.026, .088, 'chrome'), (.145, .02, 'chrome'), (.196, .0, 'black')):
        c = [b.verts.new((sg * x, r * math.cos(TAU * k / 24), r * math.sin(TAU * k / 24))) for k in range(24)]; d = [b.verts.new((sg * (x - .02), v.co.y, v.co.z)) for v in c]; b.faces.new(c).material_index = MI[m]
        for k in range(24): b.faces.new((c[k], c[(k + 1) % 24], d[(k + 1) % 24], d[k])).material_index = MI[m]
    bmesh.ops.recalc_face_normals(b, faces=b.faces); return b
wheels = [make('wheel_%d' % i, wheel(1 if x > 0 else -1), 30) for i, (x, y) in enumerate(WH)]

# ---------- запис ----------
# Дрібні матеріали злито в один 'trim': uv вказує на колір у палітрі (порядок TRIM як у CarView.ts).
TRIM = ['black', 'chrome', 'rim', 'head', 'amber', 'plate', 'interior', 'seat', 'gauge', 'mirror']; SKIN = {'dial', 'radio', 'emblem'}
def skin_uv(nm, p, n):
    """Місце на картинці деталей (src/render/pixi/carSkin.ts), 0..1, v згори вниз; None = суцільний колір палітри. p у Blender"""
    x, y, z = p; s = 1 if y < 0 else -1
    def cell(u, v, box): return tuple(a + (b - a) * min(.985, max(.015, t)) for t, a, b in ((u, box[0], box[1]), (v, box[2], box[3])))
    if nm == 'plate' and abs(n[1]) > .6 and abs(x) < .262 and abs(y) > 1.9: z1, h = (.492, .077) if y < 0 else (.69, .09); return cell((x * s + .255) / .51, (z1 - z) / h, (0, .5, .25, .375))
    if nm == 'head' and z > .5: return cell((abs(x) - .39) / .375, (.65 - z) / .115, (0, .25, .125, .25))
    if nm == 'head': return cell((abs(x) - .60) / .14, (.385 - z) / .06, (0, .125, .125, .25))
    if nm == 'dial': k = x > .34; c = .415 if k else .265; return cell((c + .046 - x) / .092, (.906 - z) / .092, (.25 if k else 0, .5 if k else .25, .5, .75))
    if nm == 'radio': return cell((.115 - x) / .23, (.81 - z) / .145, (.5, 1, .5, .75))
    if nm == 'emblem': c = .62 if y < 0 else .795; return cell((x * s + .055) / .11, (c + .03 - z) / .06, (.5, .625, .125, .25))
    return None
def scar_uv(p, n):
    """Розгортка фарби для подряпин, пікселі / розмір. Та сама формула в src/render/pixi/scars.ts. p у координатах гри."""
    x, y, z = p; ax, ay, az = abs(n[0]), abs(n[1]), abs(n[2])
    if ax >= ay and ax >= az: u, v = (z + 2.2) * 200, y * 200 + (0 if n[0] > 0 else 290)
    elif ay >= az: u, v = (z + 2.2) * 200, 580 + (x + .95) * 200
    else: u, v = (x + .95) * 200 + (0 if n[2] > 0 else 400), 960 + y * 200
    return u / 1024, v / 1168
def split(tris, L):
    """Ділить довгі ребра навпіл, щоб металу було чим гнутися. Рішення залежить лише від ребра, тож щілин немає."""
    for _ in range(5):
        out = []; done = True
        for t in tris:
            m = [None] * 3
            for k in range(3):
                a, b = t[k], t[(k + 1) % 3]
                if (a[0] - b[0]).length > L: m[k] = ((a[0] + b[0]) / 2, (a[1] + b[1]).normalized() if (a[1] + b[1]).length > 1e-6 else a[1])
            c = sum(x is not None for x in m)
            if c == 0: out.append(t); continue
            done = False
            if c == 3: out += [(t[0], m[0], m[2]), (m[0], t[1], m[1]), (m[2], m[1], t[2]), (m[0], m[1], m[2])]
            elif c == 1: k = next(i for i in range(3) if m[i]); out += [(t[k], m[k], t[(k + 2) % 3]), (m[k], t[(k + 1) % 3], t[(k + 2) % 3])]
            else: k = next(i for i in range(3) if not m[i]); a, b, c_ = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; p, q = m[(k + 1) % 3], m[(k + 2) % 3]; out += [(a, b, p), (a, p, q), (q, p, c_)]
        tris = out
        if done: break
    return tris
def geos(o, part=None, cell=None):
    """{матеріал: Geo} зі спільними вершинами. part: лише ця деталь; cell: найдовше ребро"""
    me = o.data; me.calc_loop_triangles(); cn = me.corner_normals; out = {}; seen = {}
    lp, lw = (me.attributes['part'].data, me.attributes['win'].data) if part is not None else (None, None)
    for t in me.loop_triangles:
        if part is not None and lp[t.polygon_index].value != part: continue
        name = NAMES[t.material_index]; tri = tuple((me.vertices[i].co.copy(), cn[l].vector.copy()) for i, l in zip(t.vertices, t.loops)); w = lw[t.polygon_index].value - 1 if lw else -1
        for back in ((False, True) if part in (1, 2, 3, 4) and name == 'paint' else (False,)):   # знята панель має виворіт
            nm = 'black' if back else name; mat = 'trim' if nm in TRIM or nm in SKIN else nm; g = out.setdefault(mat, Geo()); fn = t.normal; fg = (fn.x, fn.z, -fn.y); T = [(p - n * .012, -n) for p, n in tri][::-1] if back else tri
            for q in split([tuple(T)], cell * (2.2 if mat == 'trim' else 1)) if cell and nm not in ('interior', 'seat', 'gauge') else [T]:
                for p, n in q:
                    x, y, z = p.x, p.z, -p.y
                    if mat == 'paint': uv = scar_uv((x, y, z), fg)
                    elif mat == 'glass': uv = (w + min(.98, max(.02, x / 1.5 + .5 if w in (0, 5) else (.98 - (z + .2) / 1.25 if w in (1, 2) else .98 - (z + 1.45) / 1.3))), min(.98, max(.02, 1 - (y - .86) / .5)))
                    elif mat == 'trim': uv = skin_uv(nm, p, t.normal) or ((TRIM.index(nm) + .5) / 16, 1 / 32)
                    elif mat == 'tail': uv = (min(.74, max(.01, (abs(p.x) - .43) / .325 * .75)), min(.98, max(.02, (.80 - p.z) / .12))) if abs(p.x) > .42 else (.9, .5)
                    else: uv = (0, 0)
                    if nm == 'mirror': q0 = (math.copysign(.955, p.x) if abs(p.x) > .5 else 0, .985 if abs(p.x) > .5 else 1.275); n = (n + Vector(((p.x - q0[0]) * 1.6, 0, (p.z - q0[1]) * 2.2))).normalized()   # опукле дзеркало збирає небо й дорогу
                    key = (mat, *(round(v, 4) for v in p), *(round(v, 2) for v in n), round(uv[0], 4), round(uv[1], 4)); i = seen.get(key)
                    if i is None: i = seen[key] = g.k; g.p.append(tuple(p)); g.n.append(tuple(n)); g.uv.append((uv[0], 1 - uv[1])); g.l.append((0, 0)); g.c.append((1, 1, 1)); g.k += 1
                    g.i.append(i)
    return out
nodes = {name: geos(body, i, .11) for i, name in enumerate(PARTS)}
write_glb(os.path.join(OUT, 'car.glb'), {**nodes, 'steering_mesh': geos(steer), 'needle_mesh': geos(needle), **{w.name: geos(w) for w in wheels}}, light=False, color=False)
print('[car]', {k: {m: (g.k, g.tris) for m, g in v.items()} for k, v in nodes.items()})
print('[car] tris', {o.name: len(o.data.loop_triangles) for o in (body, steer, wheels[0])})

if len(argv) > 1:   # перегляд
    steer.location = SP; steer.rotation_euler = (ST, 0, 0)
    for w, (x, y) in zip(wheels, WH): w.location = (x, y, .32)
    me = bpy.data.meshes.new('f'); me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); scene.collection.objects.link(bpy.data.objects.new('f', me))
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .65, .6, 1); s = bpy.data.lights.new('s', 'SUN'); s.energy = 2.5; so = bpy.data.objects.new('s', s); so.rotation_euler = (.9, .3, .5); scene.collection.objects.link(so)
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'; scene.render.resolution_x, scene.render.resolution_y = 900, 560
    for i, (p, t, l) in enumerate((((-4.2, -4.6, 1.7), (0, -.1, .6), 45), ((4.4, 4.4, 2.0), (0, .1, .6), 45), ((6.5, 0, 1.0), (0, 0, .65), 50), ((.34, -.02 + .1, 1.17), (.30, -9, .62), 20))):
        cd = bpy.data.cameras.new('c'); cd.lens = l; cd.clip_start = .02; c = bpy.data.objects.new('c', cd); c.location = p; c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(c); scene.camera = c; scene.render.filepath = argv[1].replace('.png', '%d.png' % i); bpy.ops.render.render(write_still=True)
