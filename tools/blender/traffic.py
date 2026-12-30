"""Машини потоку: чотири вигадані легкові без марок, жовта маршрутка (за виглядом Богдана), тролейбус і спільне колесо. Ніс дивиться в -Y (у грі +z), нуль на дорозі.
   Blender -b --factory-startup -P tools/blender/traffic.py -- build/city [preview.png]
   Розміри мають збігатися з MODELS у src/config/traffic.ts. Матеріал один: зону (фарба, скло, фари...) задає UV.x.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city'))
from geo import Geo, write_glb
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]; TAU = 2 * math.pi
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
ZONES = ['paint', 'glass', 'black', 'rim', 'head', 'tail', 'amberL', 'amberR', 'plate', 'chrome', 'white']; ZI = {n: i for i, n in enumerate(ZONES)}   # порядок як у trafficBit
SHOW = dict(paint=(.10, .16, .28), glass=(.015, .02, .025), black=(.012, .012, .013), rim=(.45, .45, .47), head=(.9, .88, .8), tail=(.45, .01, .008), amberL=(.7, .2, .01), amberR=(.7, .2, .01), plate=(.8, .8, .78), chrome=(.6, .6, .62), white=(.78, .77, .72))
for n in ZONES: m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*SHOW[n], 1); b.inputs['Roughness'].default_value = {'paint': .25, 'glass': .05, 'chrome': .15}.get(n, .6)

def line(keys, z):
    if z >= keys[0][0]: return keys[0][1]
    for (a, p), (b, q) in zip(keys, keys[1:]):
        if z >= b: return p + (q - p) * (a - z) / (a - b)
    return keys[-1][1]
def smooth(keys, z): return (line(keys, z + .09) + line(keys, z) * 2 + line(keys, z - .09)) / 4

# z уперед від середини. top: лінія капота, скла й даху; belt: підвіконня; half: половина ширини; low: низ
CARS = dict(
    hatch=dict(l=3.9, wheels=(1.2, -1.22), r=.31, track=.74, roofw=.56,
        half=[(1.95, .58), (1.86, .72), (1.6, .82), (.8, .86), (-1.2, .86), (-1.75, .81), (-1.95, .68)], low=[(1.95, .34), (1.8, .22), (-1.75, .22), (-1.95, .36)],
        belt=[(1.95, .62), (1.8, .72), (1.0, .88), (-1.0, .95), (-1.95, .97)], top=[(1.95, .64), (1.8, .755), (1.0, .935), (.18, 1.42), (-.35, 1.49), (-1.35, 1.45), (-1.62, 1.38), (-1.90, .99), (-1.95, .97)],
        shield=(.95, .24), rear=(-1.62, -1.88), side=[(.52, -.28), (-.36, -1.05), (-1.13, -1.42)], doors=[(.82, -.32), (-.32, -1.12)], head=(.44, .74, .58, .70), tail=(.50, .68, .78, .95), grille=(.40, .47, .56)),
    sedan=dict(l=4.5, wheels=(1.38, -1.34), r=.32, track=.77, roofw=.57,
        half=[(2.25, .60), (2.14, .75), (1.8, .85), (.9, .89), (-1.3, .89), (-2.0, .83), (-2.25, .68)], low=[(2.25, .34), (2.1, .21), (-2.05, .22), (-2.25, .36)],
        belt=[(2.25, .60), (2.1, .69), (1.1, .87), (-1.2, .95), (-2.25, .93)], top=[(2.25, .62), (2.1, .715), (1.12, .91), (.22, 1.37), (-.3, 1.43), (-.95, 1.39), (-1.62, 1.02), (-2.2, .985), (-2.25, .94)],
        shield=(1.05, .28), rear=(-1.0, -1.58), side=[(.58, -.22), (-.30, -.98)], doors=[(.92, -.26), (-.26, -1.14)], head=(.42, .78, .56, .66), tail=(.40, .68, .72, .85), grille=(.44, .42, .53)),
    suv=dict(l=4.4, wheels=(1.34, -1.32), r=.36, track=.80, roofw=.62,
        half=[(2.2, .66), (2.1, .79), (1.8, .89), (.9, .92), (-1.4, .92), (-2.0, .87), (-2.2, .74)], low=[(2.2, .44), (2.05, .30), (-2.0, .30), (-2.2, .46)],
        belt=[(2.2, .84), (2.05, .92), (1.15, 1.04), (-1.2, 1.10), (-2.2, 1.12)], top=[(2.2, .87), (2.05, .96), (1.18, 1.08), (.42, 1.60), (-.2, 1.69), (-1.55, 1.65), (-1.85, 1.57), (-2.15, 1.15), (-2.2, 1.12)],
        shield=(1.12, .48), rear=(-1.86, -2.12), side=[(.70, -.20), (-.28, -1.05), (-1.13, -1.62)], doors=[(.98, -.24), (-.24, -1.16)], head=(.46, .82, .76, .88), tail=(.58, .74, .84, 1.06), grille=(.44, .58, .74)),
    van=dict(l=5.6, wheels=(1.85, -1.75), r=.35, track=.86, roofw=.80,
        half=[(2.8, .70), (2.68, .86), (2.3, .97), (1.4, .99), (-2.5, .99), (-2.72, .97), (-2.8, .92)], low=[(2.8, .40), (2.65, .27), (-2.7, .32), (-2.8, .42)],
        belt=[(2.8, .92), (2.6, 1.02), (2.0, 1.14), (1.0, 1.18), (-2.8, 1.18)], top=[(2.8, .95), (2.6, 1.07), (2.12, 1.24), (1.30, 2.18), (.8, 2.40), (-2.6, 2.42), (-2.76, 2.36), (-2.8, 2.28)],
        shield=(2.06, 1.36), rear=None, side=[(1.62, .74)], doors=[(1.95, .66), (.66, -.62)], head=(.56, .88, .80, .96), tail=(.80, .905, .92, 1.34), grille=(.50, .56, .78)),
)
# Автобуси. win: де закінчуються бокові вікна (частка від підвіконня до даху), right: двері, лише праворуч. bands: пояси основного кольору, решта біла
CARS |= dict(
    bohdan=dict(bus=True, l=7.2, wheels=(2.05, -1.8), r=.39, track=.99, roofw=1.0, win=.66,
        half=[(3.6, 1.0), (3.48, 1.12), (3.2, 1.19), (-3.4, 1.19), (-3.6, 1.10)], low=[(3.6, .42), (3.45, .32), (-3.4, .34), (-3.6, .46)],
        belt=[(3.6, 1.0), (3.4, 1.06), (2.5, 1.16), (-3.6, 1.18)], top=[(3.6, 1.03), (3.53, 1.12), (3.16, 2.25), (2.95, 2.50), (2.5, 2.66), (-3.1, 2.66), (-3.45, 2.52), (-3.6, 2.25)],
        shield=(3.52, 3.17), rear=None, side=[(2.95, 2.2), (2.08, 1.12), (1.02, .06), (-.04, -1.0), (-1.1, -2.06), (-2.16, -3.2)], right=[(1.32, .5), (-2.42, -3.24)], back=(.86, 1.38, 2.08), head=(.62, .98, .66, .86), tail=(.86, 1.06, .74, 1.22), grille=(.46, .66, .86), board=(.10, .62, 1.24, 1.42)),
    trolley=dict(bus=True, l=12, wheels=(3.3, -2.7), r=.48, track=1.03, roofw=1.12, win=.66, bands=(1, 2, 4, 5),
        half=[(6, 1.10), (5.9, 1.19), (5.65, 1.25), (-5.8, 1.25), (-6, 1.17)], low=[(6, .44), (5.85, .34), (-5.8, .36), (-6, .48)],
        belt=[(6, 1.08), (5.8, 1.12), (5.1, 1.24), (-6, 1.24)], top=[(6, 1.11), (5.94, 1.2), (5.72, 2.56), (5.52, 2.82), (5.1, 2.98), (-5.5, 2.98), (-5.85, 2.86), (-6, 2.62)],
        shield=(5.93, 5.73), rear=None, side=[(5.45, 4.2), (4.1, 2.95), (2.85, 1.7), (1.6, .45), (.35, -.8), (-.9, -2.05), (-2.15, -3.3), (-3.4, -4.55), (-4.65, -5.7)], right=[(5.2, 4.15), (.75, -.55), (-4.35, -5.6)], back=(.85, 1.55, 2.35), head=(.66, .94, .68, .92), tail=(.92, 1.08, .72, 1.12), grille=(.40, .78, .84), board=(-.5, .5, 2.64, 2.84)),
)
def build(name, C):
    L = C['l'] / 2; marks = sorted({L, -L, *[k[0] for k in C['top']], *C['shield'], *(C['rear'] or ()), *[v for s in C['side'] for v in s]}, reverse=True); st = []
    for a, b in zip(marks, marks[1:]): n = max(1, math.ceil((a - b) / .24)); st += [a + (b - a) * i / n for i in range(n)]
    st.append(-L); bus = C.get('bus'); van = name == 'van' or bus; win = C.get('win', .93); bands = C.get('bands', range(12))
    def section(z):
        w, b, e, t = smooth(C['half'], z), line(C['low'], z), smooth(C['belt'], z), line(C['top'], z); t = max(t, e + .02); G = t - e; wt = w - .10 + (C['roofw'] - (w - .10)) * min(1, G / .42) ** (1 if not van else 1.6); wi = w - .05
        if bus: wi = w - .04
        elif van and z < 1.0: wi = w - .012; wt = w - .10
        h = e - b; f = lambda q: (wi + (wt - wi) * q ** 1.15, e + .012 + (G - .05 if G > .06 else G * .2) * q)
        return [(w - .13, b), (w - .03, b + .05), (w - .004, b + h * .3), (w, b + h * .62), (w - .012, b + h * .86), (w - .035, e - .012), f(.05), f((win + .07) / 2), f(win), (wt - .07, t - .004), (wt * .5, t + .02), (0, t + .028)]
    bm = bmesh.new(); rows = []
    for z in st: r = section(z); rows.append([bm.verts.new((x, -z, y)) for x, y in r] + [bm.verts.new((-x, -z, y)) for x, y in r[-2::-1]])
    n = len(rows[0]); H = 12; inr = lambda m, s: s and s[1] - 1e-4 < m < s[0] + 1e-4; sh = (max(C['shield']), min(C['shield'])); re = (max(C['rear']), min(C['rear'])) if C['rear'] else None
    for k, (a, b) in enumerate(zip(rows, rows[1:])):
        m = (st[k] + st[k + 1]) / 2
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])); j = min(i, n - 2 - i) if i < n - 1 else -1; zone = 'paint'
            if j == -1 or j == 0: zone = 'black'
            elif j in (6, 7) and any(inr(m, s) for s in C['side']): zone = 'glass'
            elif j >= 9 and (inr(m, sh) or inr(m, re)): zone = 'glass'
            elif j in (6, 7) and st[k] < C['side'][0][0] + .02 and st[k] > C['side'][-1][1] - .01 and not van: zone = 'black'   # стійки між вікнами
            if zone == 'paint' and j not in bands: zone = 'white'
            f.material_index = ZI[zone]
    if bus:   # торці смугами, щоб пояси йшли довкола кузова
        for r in (rows[0], rows[-1]):
            for i in range(H - 1): f = bm.faces.new([r[i], r[i + 1], *([] if i == H - 2 else [r[n - 2 - i]]), r[n - 1 - i]]); f.material_index = ZI['black' if i == 0 else 'paint' if i in bands else 'white']
    else: bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    for f in bm.faces: f.material_index = f.material_index
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    for q in ZONES: me.materials.append(bpy.data.materials[q])
    cut = []
    for z in C['wheels']:
        for sg in (1, -1):   # арки
            c = bmesh.new(); R = C['r'] + .065; a = [[c.verts.new((sg * x, -z + R * math.cos(TAU * k / 20), C['r'] + R * math.sin(TAU * k / 20))) for k in range(20)] for x in (C['track'] - .22, 1.3)]
            for k in range(20): c.faces.new((a[0][k], a[0][(k + 1) % 20], a[1][(k + 1) % 20], a[1][k]))
            c.faces.new(a[0]); c.faces.new(a[1][::-1]); bmesh.ops.recalc_face_normals(c, faces=c.faces)
            for f in c.faces: f.material_index = ZI['black']
            m2 = bpy.data.meshes.new('cut'); c.to_mesh(m2); c.free()
            for q in ZONES: m2.materials.append(bpy.data.materials[q])
            o = bpy.data.objects.new('cut', m2); scene.collection.objects.link(o); cut.append(o); md = ob.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = o; md.solver = 'EXACT'
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); bm = bmesh.new(); bm.from_mesh(ev.to_mesh()); bpy.data.objects.remove(ob)
    for o in cut: bpy.data.objects.remove(o)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.normal_update(); tree = BVHTree.FromBMesh(bm); UV = bm.loops.layers.uv.new('q')   # місце на фарі, ліхтарі, номері: 0..1, v знизу вгору
    for f in bm.faces:
        for l in f.loops: l[UV].uv = (.5, .5)
    def patch(us, vs, mat, axis, off=.007, both=True, nu=3, nv=2, taper=0., right=None, sides=None):
        """Сітка, притиснута до кузова променями: front (ніс), back, side"""
        d = {'front': Vector((0, 1, 0)), 'back': Vector((0, -1, 0)), 'side': Vector((-1, 0, 0))}[axis]
        for sg in sides or ((1, -1) if both else (1,)):
            dd = Vector((d.x * sg, d.y, 0)); g = []; mt = right if right and sg < 0 else mat
            for j in range(nv + 1):
                row = []
                for i in range(nu + 1):
                    u, v = us[0] + (us[1] - us[0]) * i / nu, vs[0] + (vs[1] - vs[0]) * j / nv * (1 - taper * (1 - i / nu)); o = Vector((sg * u, -9, v)) if axis == 'front' else Vector((sg * u, 9, v)) if axis == 'back' else Vector((3 * sg, -u, v))
                    h, nr, _, _ = tree.ray_cast(o, dd); row.append(bm.verts.new(h + (nr if nr.dot(dd) < 0 else -nr) * off) if h else None)
                g.append(row)
            for j in range(nv):
                for i in range(nu):
                    q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
                    if None in q: continue
                    f = bm.faces.new(q); at = [((i + a) / nu, (j + b) / nv) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
                    for l, (a, b) in zip(f.loops, at): l[UV].uv = (1 - a if axis == 'back' else a, b)
                    f.normal_update(); f.material_index = ZI[mt]
                    if f.normal.dot(dd) > 0: f.normal_flip()
    x0, x1, z0, z1 = C['head']; patch((x0 - .02, x1 + .02), (z0 - .02, z1 + .02), 'black', 'front', .005, nu=4); patch((x0, x1 - .07), (z0, z1), 'head', 'front', .012, nu=4, taper=.25); patch((x1 - .065, x1), (z0, z1), 'amberL', 'front', .012, nu=1, right='amberR')
    x0, x1, z0, z1 = C['tail']; am = (z0 + (z1 - z0) * .68, z1) if z1 - z0 > .17 else None
    patch((x0 - .012, x1 + .012), (z0 - .012, z1 + .012), 'black', 'back', .008, nu=5, nv=4); patch((x0, x1), (z0, am[0] if am else z1), 'tail', 'back', .018, nu=5, nv=3); patch(*(((x0, x1), am) if am else ((x0, x0 + .08), (z0, z1))), 'amberL', 'back', .022, nu=4, right='amberR')
    gw, g0, g1 = C['grille']; patch((-gw, gw), (g0, g1), 'black', 'front', both=False, nu=6); patch((-gw * .96, gw * .96), ((g0 + g1) / 2 - .006, (g0 + g1) / 2 + .006), 'chrome', 'front', .013, False, 6, 1)
    lo = line(C['low'], 0); patch((-.55, .55), (lo + .06, lo + .16), 'black', 'front', both=False, nu=6); patch((-.26, .26), (g0 - .13, g0 - .03), 'plate', 'front', .016, False, 2, 1); pz = .62 if name != 'van' else .72; patch((-.26, .26), (pz, pz + .11), 'plate', 'back', .012, False, 2, 1); patch((-.62, .62), (lo + .10, lo + .20), 'black', 'back', both=False, nu=6)
    if bus: return coach(name, C, bm, patch, lo)
    if van: patch((.08, .76), (1.42, 1.98), 'glass', 'back', nu=2); patch((-.004, .004), (.50, 2.25), 'black', 'back', .006, False, 1, 6)
    belt = lambda z: smooth(C['belt'], z)
    for a, b in C['doors']:
        for y in (a, b): patch((y - .006, y + .006), (lo + .13, belt(y) - .02), 'black', 'side', .004, nu=1, nv=5)
        patch((b + .10, b + .24), (belt(b) - .13, belt(b) - .105), 'chrome', 'side', .014, nu=1, nv=1)
    patch((-C['wheels'][1] * -1 + C['r'] + .1, C['wheels'][0] - C['r'] - .1), (lo + .09, lo + .16), 'black', 'side', .01, nu=8, nv=1)
    y = C['doors'][0][0] - .16; wx = smooth(C['half'], y)
    for sg in (1, -1):   # дзеркала
        r = bmesh.ops.create_cube(bm, size=2)['verts']; 
        for v in r: v.co = Vector((sg * (wx + .075) + v.co.x * .085, -y + v.co.y * .05 * (1 - .2 * v.co.x * sg), belt(y) + .075 + v.co.z * .065))
        for f in {f for v in r for f in v.link_faces}: f.material_index = ZI['chrome' if f.calc_center_median().y > -y + .04 else 'paint']
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if len(f.verts) == 4 and abs(f.calc_center_median().x) > wx + .005 and abs(f.calc_center_median().y + y) < .06])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for q in ZONES: me.materials.append(bpy.data.materials[q])
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(32)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

def coach(name, C, bm, patch, lo):
    """Усе, чим автобус відрізняється від легкової: двері праворуч (-X), заднє вікно, маршрутна табличка, дзеркала на кронштейнах, дах"""
    L = C['l'] / 2; belt = lambda z: smooth(C['belt'], z); up = lambda z: belt(z) + (line(C['top'], z) - belt(z)) * C['win']; w, a, b = C['back']
    patch((-w - .04, w + .04), (a - .04, b + .04), 'black', 'back', .006, False, 6, 2); patch((-w, w), (a, b), 'glass', 'back', .012, False, 6, 2)
    x0, x1, z0, z1 = C['board']; patch((x0, x1), (z0, z1), 'plate', 'front', .014, nu=3, nv=1, sides=(-1,)); patch((x0 + .06, x1 - .06), (z0 + (z1 - z0) * .35, z0 + (z1 - z0) * .6), 'black', 'front', .02, nu=3, nv=1, sides=(-1,))
    for s in (-1, 1): patch(sorted((s * .06, s * .5)), (belt(L - .1) + .02, belt(L - .1) + .035), 'black', 'front', .02, False, 2, 1)   # двірники
    for q, r in C['right']:   # двостулкові двері зі склом
        t = up((q + r) / 2) + .02; m = (q + r) / 2; patch((r, q), (lo + .06, t), 'black', 'side', .012, nu=2, nv=6, sides=(-1,))
        for e, g in ((r + .05, m - .025), (m + .025, q - .05)): patch((e, g), (lo + .62, t - .06), 'glass', 'side', .02, nu=1, nv=4, sides=(-1,)); patch((e, g), (lo + .14, lo + .56), 'paint', 'side', .02, nu=1, nv=2, sides=(-1,))
    def block(c, h, mat):
        v = bmesh.ops.create_cube(bm, size=2)['verts']
        for p in v: p.co = Vector((c[0] + p.co.x * h[0], -c[1] + p.co.y * h[1], c[2] + p.co.z * h[2]))
        for f in {f for p in v for f in p.link_faces}: f.material_index = ZI[mat]
    def rod(a, b, r, mat):
        a, b = Vector((a[0], -a[1], a[2])), Vector((b[0], -b[1], b[2])); d = (b - a).normalized(); u = d.cross(Vector((1, 0, 0))).normalized(); v = d.cross(u); R = [[bm.verts.new(p + (u * math.cos(TAU * k / 5) + v * math.sin(TAU * k / 5)) * r) for k in range(5)] for p in (a, b)]; F = [bm.faces.new((R[0][k], R[0][(k + 1) % 5], R[1][(k + 1) % 5], R[1][k])) for k in range(5)]
        for f in F: f.material_index = ZI[mat]
        bmesh.ops.recalc_face_normals(bm, faces=F)
        if F[0].normal.dot(F[0].calc_center_median() - (a + b) / 2) < 0: bmesh.ops.reverse_faces(bm, faces=F)
    W = max(k[1] for k in C['half']); H = max(k[1] for k in C['top'])
    for s in (1, -1): z = L - .22; rod((s * (W - .12), z - .1, up(z) + .1), (s * (W + .14), z + .1, up(z) + .02), .016, 'black'); block((s * (W + .14), z + .1, up(z) - .18), (.085, .035, .2), 'black')
    if name == 'trolley':
        block((0, 1.5, H + .10), (.62, .9, .13), 'white'); block((0, -.2, H + .12), (.34, .3, .14), 'black'); block((0, -3.6, H + .07), (.5, .6, .09), 'white')
        for s in (1, -1): block((s * .2, -.2, H + .25), (.055, .16, .07), 'black')   # самі штанги рухомі: їх малює гра (rodGeometry у TrafficView.ts)
    else: block((0, .4, H + .05), (.34, .42, .05), 'white'); block((0, -1.7, H + .05), (.34, .42, .05), 'white')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for q in ZONES: me.materials.append(bpy.data.materials[q])
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(32)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

def wheel():
    """Радіус 1, ширина 0.6: гра масштабує під модель. Зовнішній бік +X"""
    N = 20; bm = bmesh.new(); prof = [(-.30, .60), (-.30, .90), (-.24, 1.), (.24, 1.), (.30, .90), (.27, .66), (.17, .62), (.21, .20), (.24, .16), (.24, 0)]; ring = [[bm.verts.new((x, r * math.cos(TAU * k / N), r * math.sin(TAU * k / N))) for k in range(N)] if r else bm.verts.new((x, 0, 0)) for x, r in prof]
    for a, (p, q) in enumerate(zip(ring, ring[1:])):
        for k in range(N):
            l = (k + 1) % N; f = bm.faces.new((p[k], p[l], q[l], q[k]) if isinstance(q, list) else (p[k], p[l], q)); f.material_index = ZI['black' if a < 5 or (a == 6 and k % 4 > 1) else 'rim']
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.x * f.calc_area() for f in bm.faces if f.calc_center_median().x > .1) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('wheel'); bm.to_mesh(me); bm.free()
    for q in ZONES: me.materials.append(bpy.data.materials[q])
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(35)); o = bpy.data.objects.new('wheel', me); scene.collection.objects.link(o); return o

def geo(o):
    me = o.data; me.calc_loop_triangles(); cn = me.corner_normals; g = Geo(); seen = {}; Q = me.uv_layers.get('q'); detailed = {ZI[k] for k in ('head', 'tail', 'plate')}
    for t in me.loop_triangles:
        for i, l in zip(t.vertices, t.loops):
            p, n = tuple(me.vertices[i].co), tuple(cn[l].vector); q = tuple(Q.data[l].uv) if Q and t.material_index in detailed else (.5, .5); key = (t.material_index, *(round(v, 3) for v in q), *(round(v, 4) for v in p), *(round(v, 2) for v in n)); k = seen.get(key)
            if k is None: k = seen[key] = g.k; g.p.append(p); g.n.append(n); g.uv.append(((t.material_index + .05 + .9 * q[0]) / 16, q[1])); g.l.append((0, 0)); g.c.append((1, 1, 1)); g.k += 1
            g.i.append(k)
    return dict(traffic=g)
obs = [build(n, c) for n, c in CARS.items()] + [wheel()]; nodes = {o.name: geo(o) for o in obs}
write_glb(os.path.join(OUT, 'traffic.glb'), nodes, light=False, color=False); print('[traffic]', {k: v['traffic'].tris for k, v in nodes.items()})
if len(argv) > 1:
    for k, (o, C) in enumerate(zip(obs, CARS.values())):
        o.location = ((k % 2) * 3.2 - 1.6, (0, 7, 17)[k // 2], 0)
        for z in C['wheels']:
            for sg in (1, -1): w = bpy.data.objects.new('w', obs[-1].data); w.scale = (C['r'],) * 3; w.rotation_euler = (0, 0, 0 if sg > 0 else math.pi); w.location = (o.location.x + sg * C['track'], o.location.y - z, C['r']); scene.collection.objects.link(w)
    obs[-1].hide_render = True
    me = bpy.data.meshes.new('f'); me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)]); scene.collection.objects.link(bpy.data.objects.new('f', me))
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .65, .6, 1); s = bpy.data.lights.new('s', 'SUN'); s.energy = 2.5; so = bpy.data.objects.new('s', s); so.rotation_euler = (.9, .3, .5); scene.collection.objects.link(so)
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'; scene.render.resolution_x, scene.render.resolution_y = 1100, 620
    for i, (p, t) in enumerate((((-9, -8.5, 3.6), (0, 2.6, .6)), ((9.5, 15, 3.6), (0, 4, .6)), ((16, 3.2, 1.6), (0, 3.2, .8)), ((-9, 5.5, 3.4), (0, 15.5, 1.2)), ((10, 29, 4), (0, 17.5, 1.2)))):
        cd = bpy.data.cameras.new('c'); cd.lens = 40; c = bpy.data.objects.new('c', cd); c.location = p; c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(c); scene.camera = c; scene.render.filepath = argv[1].replace('.png', '%d.png' % i); bpy.ops.render.render(write_still=True)
