"""Перехожі: чотири вигадані постаті, по дві деталізації (_hi, _lo). Обличчям у -Y (у грі +z), нуль під ногами, зріст 1.75.
   Blender -b --factory-startup -P tools/blender/people.py -- build/city [preview.png]
   Кісток немає: UV.x = зона кольору, UV.y = частина тіла, а рухає їх peopleBit у src/render/pixi/bits.ts.
   Висоти суглобів спільні для всіх: стегно .92, коліно .49, плече 1.40, лікоть 1.13.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city'))
from geo import Geo, write_glb
argv = sys.argv[sys.argv.index('--') + 1:]; OUT = argv[0]; TAU = 2 * math.pi
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
SKIN, TOP, BOTTOM, SHOE, HAIR, BAG, EYE, LIP = range(8)
BODY, LEG_L, LEG_R, ARM_L, ARM_R, SKIRT, PACK = range(7)
SHOW = [(.62, .38, .27), (.30, .42, .52), (.07, .08, .12), (.05, .04, .04), (.07, .04, .025), (.28, .10, .06), (.02, .02, .02), (.45, .17, .14)]
for i, c in enumerate(SHOW): m = bpy.data.materials.new(str(i)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .8

class Body:
    def __init__(s, hi): s.bm = bmesh.new(); s.k = s.bm.faces.layers.int.new('k'); s.hi = hi
    def loft(s, rings, zone, part, n=12, axis='z', power=2., shape=None):
        """rings: (уздовж, зсув 1, зсув 2, радіус 1, радіус 2). axis z: зсуви x, y; axis y: зсуви x, z"""
        n = n if s.hi else max(5, n // 2); rings = rings if s.hi or len(rings) < 6 else rings[:1] + rings[1:-1:2] + rings[-1:]; bm = s.bm; rows = []; e = 2 / power
        for a, u, v, ru, rv in rings:
            row = []
            for i in range(n):
                t = TAU * (i + .5) / n; c, q = math.cos(t), math.sin(t); c, q = math.copysign(abs(c) ** e, c), math.copysign(abs(q) ** e, q); p = Vector((u + c * ru, v + q * rv, a)) if axis == 'z' else Vector((u + c * ru, a, v + q * rv))
                row.append(bm.verts.new(shape(p) if shape else p))
            rows.append(row)
        fs = [bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for a, b in zip(rows, rows[1:]) for i in range(n)] + [bm.faces.new(rows[0]), bm.faces.new(rows[-1])]
        for f in fs: f.material_index = zone; f[s.k] = part
        bmesh.ops.recalc_face_normals(bm, faces=fs)
    def both(s, rings, zone, parts, **k):
        s.loft(rings, zone, parts[0], **k); s.loft([(a, -u, v, ru, rv) for a, u, v, ru, rv in rings], zone, parts[1], **k)

LEGS, ARMS = (LEG_L, LEG_R), (ARM_L, ARM_R)
HEAD = [(1.498, 0, -.052, .022, .026), (1.512, 0, -.040, .040, .052), (1.545, 0, -.024, .058, .076), (1.59, 0, -.014, .069, .089), (1.635, 0, -.006, .074, .096), (1.68, 0, .002, .073, .096), (1.715, 0, .006, .060, .080), (1.738, 0, .006, .036, .050), (1.747, 0, .006, .012, .016)]

def head(b, hair, line=1.665, back=1.53, grow=.011, cap=False):
    b.loft([(1.40, 0, .016, .060, .062), (1.47, 0, .008, .052, .055), (1.54, 0, -.004, .050, .056)], SKIN, BODY, n=10)
    b.loft(HEAD, SKIN, BODY, n=14)
    if b.hi:
        b.loft([(1.578, 0, -.103, .011, .010), (1.590, 0, -.112, .013, .013), (1.625, 0, -.102, .007, .010)], SKIN, BODY, n=6)   # ніс
        b.both([(1.585, .071, .004, .006, .012), (1.61, .077, .006, .009, .019), (1.638, .075, .010, .007, .015)], SKIN, (BODY, BODY), n=6)
        b.both([(1.624, .029, -.0935, .012, .006), (1.632, .029, -.0955, .013, .006), (1.638, .029, -.0945, .010, .005)], EYE, (BODY, BODY), n=6)
        b.both([(1.650, .030, -.0935, .017, .006), (1.655, .030, -.0935, .017, .006)], HAIR, (BODY, BODY), n=6)
        b.loft([(1.549, 0, -.0955, .020, .006), (1.557, 0, -.0975, .022, .006)], LIP, BODY, n=8)
    def cover(p):   # спереду нижче лінії волосся ховаємо сітку під шкіру
        front = -(p.y - .0) / .1; edge = line - max(0, .25 - front) * .30 if front > -.15 else back
        if p.z < edge: c = Vector((0, 0, p.z)); return c + (p - c) * .72
        return p
    b.loft([(z, x, y + .004, rx + grow * (.6 if z < 1.6 else 1), ry + grow) for z, x, y, rx, ry in HEAD[2:-1]] + [(1.747 + grow, 0, .006, .02, .026)], HAIR, BODY, n=16, shape=cover)
    if hair == 'bob':
        b.loft([(1.42, 0, .040, .070, .034), (1.47, 0, .038, .086, .050), (1.55, 0, .030, .090, .066), (1.64, 0, .022, .086, .080), (1.70, 0, .012, .062, .066)], HAIR, BODY, n=12)
    if hair == 'tail':
        b.loft([(1.36, 0, .118, .010, .010), (1.44, 0, .128, .024, .020), (1.56, 0, .128, .028, .024), (1.64, 0, .108, .020, .022), (1.66, 0, .090, .012, .012)], HAIR, BODY, n=8)
    if cap:
        b.loft([(1.672, 0, .004, .088, .110), (1.70, 0, .0, .096, .120), (1.735, 0, .002, .088, .110), (1.762, 0, .006, .050, .064)], BAG, BODY, n=14)
        b.loft([(1.668, 0, -.118, .058, .050), (1.678, 0, -.112, .062, .052)], BAG, BODY, n=10)

def shoes(b, k=1.):
    x = .104
    b.both([(.062, x, .040, .026 * k, .030), (.045, x, .045, .036 * k, .042), (-.02, x, .044, .037 * k, .042), (-.09, x, .034, .042 * k, .032), (-.145, x, .028, .038 * k, .026), (-.172, x, .024, .022 * k, .018)], SHOE, LEGS, n=10, axis='y', power=2.6)
def hand(b, x=.238):
    b.both([(.895, x, -.004, .020, .024), (.855, x, -.006, .018, .036), (.80, x - .003, -.010, .016, .038), (.745, x - .010, -.014, .013, .030), (.722, x - .014, -.014, .008, .016)], SKIN, ARMS, n=8)
    if b.hi: b.both([(.80, x - .012, -.050, .008, .008), (.835, x - .006, -.044, .010, .011), (.87, x, -.026, .010, .012)], SKIN, ARMS, n=6)
def arms(b, sleeve, w=1., x=0., cuff=False):
    top = [(1.450, .112 + x, .006, .022, .028), (1.438, .140 + x, .005, .034 * w, .044 * w), (1.412, .168 + x, .004, .046 * w, .055 * w), (1.365, .194 + x, .004, .054 * w, .062 * w), (1.30, .212 + x, .004, .051 * w, .058 * w), (1.21, .221 + x, .004, .048 * w, .054 * w)]
    skin = [(1.24, .220 + x, .004, .039 * w, .044 * w), (1.13, .229 + x, .003, .036 * w, .040 * w), (1.06, .233 + x, .0, .036 * w, .041 * w), (.95, .237 + x, -.003, .028 * w, .033 * w), (.875, .238 + x, -.004, .021, .026)]
    if sleeve == 'long': b.both(top[:-1] + [(1.22, .220 + x, .004, .046 * w, .052 * w), (1.13, .229 + x, .003, .044 * w, .048 * w), (1.02, .234 + x, .0, .042 * w, .046 * w), (.89, .238 + x, -.004, .036, .040)], TOP, ARMS, n=10)
    else: b.both(top if sleeve == 'short' else top[:4] + [(1.335, .204 + x, .004, .050 * w, .056 * w)], TOP, ARMS, n=10); b.both(([] if sleeve == 'short' else [(1.38, .197 + x, .004, .044 * w, .048 * w)]) + skin, SKIN, ARMS, n=10)
    hand(b, .238 + x)
def trousers(b, w=1., hip=.165):
    b.both([(.925, .082, .004, .080 * w, .108), (.80, .092, .004, .086 * w, .098), (.66, .099, .0, .078 * w, .086 * w), (.52, .102, -.002, .064 * w, .070 * w), (.44, .103, .002, .061 * w, .068 * w), (.28, .104, .012, .058 * w, .066 * w), (.075, .104, .012, .052 * w, .062 * w)], BOTTOM, LEGS, n=12)
    b.loft([(.795, 0, .004, .080, .070), (.845, 0, .004, hip * .93, .108), (.93, 0, .006, hip, .120), (.955, 0, .002, hip * .9, .108)], BOTTOM, BODY, n=14, power=2.3)
def pack(b):
    b.loft([(1.05, 0, .165, .105, .050), (1.07, 0, .172, .125, .068), (1.25, 0, .178, .128, .074), (1.38, 0, .168, .112, .062), (1.42, 0, .158, .080, .040)], BAG, PACK, n=12, power=3.2)
    if b.hi: b.both([(1.10, .118, -.095, .017, .030), (1.28, .112, -.108, .017, .020), (1.40, .098, -.075, .017, .030), (1.445, .088, .0, .017, .070), (1.40, .092, .085, .017, .060)], BAG, (PACK, PACK), n=6)

def man(b):
    trousers(b); shoes(b); arms(b, 'short'); head(b, 'short'); pack(b)
    b.loft([(.875, 0, .006, .172, .132), (.885, 0, .006, .179, .138), (1.00, 0, .0, .166, .122), (1.12, 0, -.002, .170, .122), (1.26, 0, .0, .188, .126), (1.36, 0, .004, .187, .114), (1.42, 0, .010, .150, .092), (1.455, 0, .012, .088, .072), (1.468, 0, .012, .064, .064)], TOP, BODY, n=18, power=2.35)
def woman(b):
    trousers(b, .86, .166); shoes(b, .88); arms(b, 'short', .82, -.022); head(b, 'bob', 1.68, 1.50); pack(b)
    chest(b, [(.885, 0, .006, .174, .131), (.895, 0, .006, .181, .137), (.975, 0, .002, .163, .121)])
def chest(b, low):
    b.loft(low + [(1.08, 0, -.002, .134, .098), (1.18, 0, -.010, .145, .108), (1.26, 0, -.020, .156, .124), (1.32, 0, -.012, .160, .112), (1.39, 0, .004, .150, .090), (1.435, 0, .010, .112, .074), (1.462, 0, .012, .062, .060)], TOP, BODY, n=18, power=2.15)
def dress(b):
    b.both([(.80, .080, .004, .072, .082), (.66, .092, .002, .068, .076), (.50, .098, -.002, .050, .056), (.44, .099, .004, .046, .054), (.34, .100, .012, .050, .060), (.20, .102, .012, .036, .044), (.08, .103, .012, .031, .040), (.05, .104, .010, .030, .040)], SKIN, LEGS, n=12)
    shoes(b, .84); arms(b, 'cap', .78, -.024); head(b, 'tail', 1.695, 1.52); chest(b, [(1.0, 0, .002, .140, .104)])
    b.loft([(1.05, 0, -.001, .134, .098), (.98, 0, .002, .152, .114), (.90, 0, .004, .178, .136), (.76, 0, .002, .205, .165), (.60, 0, .0, .228, .192), (.50, 0, .0, .236, .202), (.495, 0, .0, .215, .182), (.62, 0, .0, .190, .155)], TOP, SKIRT, n=20)
def elder(b):
    trousers(b, 1.1, .172); shoes(b, 1.04); arms(b, 'long', 1.04, .004); head(b, 'short', 1.66, 1.55, .008, True)
    b.loft([(.835, 0, .004, .176, .130), (.845, 0, .004, .184, .138), (.96, 0, -.010, .184, .148), (1.08, 0, -.018, .184, .156), (1.22, 0, -.008, .186, .142), (1.34, 0, .006, .184, .120), (1.41, 0, .014, .152, .096), (1.452, 0, .014, .090, .076), (1.468, 0, .012, .064, .064)], TOP, BODY, n=18, power=2.25)

def finish(name, fn, hi):
    b = Body(hi); fn(b); me = bpy.data.meshes.new(name); b.bm.to_mesh(me); b.bm.free()
    for i in range(8): me.materials.append(bpy.data.materials[str(i)])
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(62 if hi else 80)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o
def geo(o):
    me = o.data; me.calc_loop_triangles(); cn = me.corner_normals; part = me.attributes['k'].data; g = Geo(); seen = {}
    for t in me.loop_triangles:
        z, k = t.material_index, part[t.polygon_index].value
        for i, l in zip(t.vertices, t.loops):
            p, n = tuple(me.vertices[i].co), tuple(cn[l].vector); key = (z, k, i, *(round(v, 2) for v in n)); q = seen.get(key)
            if q is None: q = seen[key] = g.k; g.p.append(p); g.n.append(n); g.uv.append(((z + .5) / 8, 1 - (k + .5) / 8)); g.l.append((0, 0)); g.c.append((1, 1, 1)); g.k += 1
            g.i.append(q)
    return dict(people=g)
FIG = dict(man=man, woman=woman, dress=dress, elder=elder); obs = [finish(f'{n}_{"hi" if hi else "lo"}', f, hi) for n, f in FIG.items() for hi in (True, False)]
nodes = {o.name: geo(o) for o in obs}; write_glb(os.path.join(OUT, 'people.glb'), nodes, light=False, color=False); print('[people]', {k: v['people'].tris for k, v in nodes.items()})
if len(argv) > 1:
    for i, o in enumerate(obs):
        o.location = ((i // 2) * .75 - 1.1, 0, 0); o.hide_render = i % 2 == 1; q = bpy.data.objects.new('side', o.data); q.location = (o.location.x + 3.1, 0, 0); q.rotation_euler = (0, 0, 1.0 if i % 2 == 0 else 0); scene.collection.objects.link(q); q.hide_render = i % 2 == 1
        if i % 2: q.hide_render = False; q.location.x += 3.1
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .65, .6, 1); s = bpy.data.lights.new('s', 'SUN'); s.energy = 2.5; so = bpy.data.objects.new('s', s); so.rotation_euler = (.9, .3, .5); scene.collection.objects.link(so)
    E = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]; scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in E else 'BLENDER_EEVEE_NEXT'; scene.render.resolution_x, scene.render.resolution_y = 1900, 480
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; c = bpy.data.objects.new('c', cd); scene.collection.objects.link(c); scene.camera = c
    for i, (x, z, k) in enumerate(((3.1, .88, 9.2), (.02, 1.45, 2.9))): cd.ortho_scale = k; c.location = (x, -8, z); c.rotation_euler = (math.pi / 2, 0, 0); scene.render.filepath = argv[1].replace('.png', '%d.png' % i); bpy.ops.render.render(write_still=True)
