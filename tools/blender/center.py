"""Центр міста: data/center.json + build/kinds.bin -> build/city: моделі, запечене світло, level.json.
   Місто поділене на блоки 320 м. Спершу спрощене місто цілком (base), потім кожен блок докладно:
     Blender -b --factory-startup -P tools/blender/center.py -- base [семпли]
     Blender -b --factory-startup -P tools/blender/center.py -- tiles 0_0,1_0 [семпли] [models]
   Блоки одне від одного не залежать, тож їх можна рахувати кількома процесами: node tools/bake.mjs
"""
import bpy, json, math, os, pickle, random, sys, time
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'city'))
import buildings, geo, props, street, sugarwater, textures, underpass
from geo import Geo, Terrain, lin

argv = sys.argv[sys.argv.index('--') + 1:]; BASE = argv[0] == 'base'; nums = [int(a) for a in argv if a.isdigit()]; SPP = nums[0] if nums else 64
OUT, CACHE = os.path.abspath('build/city'), os.path.abspath('build/center.pkl'); os.makedirs(OUT, exist_ok=True); T0 = time.time()
def log(*a): print('[center %.1fs]' % (time.time() - T0), *a, flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
if BASE:
    D = json.load(open('data/center.json')); proxyAll = None
    if 'notex' not in argv: textures.build(bpy, OUT); log('textures')
else: D, proxyAll, skirtsAll, SCALE_L = pickle.load(open(CACHE, 'rb'))
VX0, VY0, VX1, VY1 = D['view']; TS = D['tile']; NX, NY = math.ceil((VX1 - VX0) / TS), math.ceil((VY1 - VY0) / TS); HIGH = .12; AC = D['altanka']['center']; play = D['play']
LAND = Terrain(D['terrain']); H = lambda p: float(LAND.at(p[0], p[1]))
tileOf = lambda x, y: (int((x - VX0) // TS), int((y - VY0) // TS))
for d in D['decks']:
    L = math.dist(d['a'], d['b']); d['u'] = u = ((d['b'][0] - d['a'][0]) / L, (d['b'][1] - d['a'][1]) / L); d['L'] = L; o = d['outline']; d['box'] = (min(p[0] for p in o), min(p[1] for p in o), max(p[0] for p in o), max(p[1] for p in o))
def deckZ(d, x, y): return d['ha'] + (d['hb'] - d['ha']) * np.clip(((np.asarray(x) - d['a'][0]) * d['u'][0] + (np.asarray(y) - d['a'][1]) * d['u'][1]) / d['L'], 0, 1)
def deckAt(p):
    for d in D['decks']:
        b = d['box']
        if b[0] <= p[0] <= b[2] and b[1] <= p[1] <= b[3] and buildings.pip(p, d['outline']): return d
def HD(p): d = deckAt(p); return float(deckZ(d, *p)) if d else H(p)
tess = lambda rings: tessellate_polygon([[Vector(p) for p in r] for r in rings])
rnd = random.Random(4)

# ---------- сонце, матеріали для запікання ----------
AZ, EL = math.radians(302), math.radians(10.5)   # сонце влітку в Сумах сідає на північному заході
sun_dir = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))
X = lambda p: [round(p[0], 2), round(-p[1], 2)]
def flowers(G, p, s, cell, gl):
    z = HIGH + H(p); a = rnd.random() * math.pi
    for k in (0, 1.57): u = (math.cos(a + k) * s, math.sin(a + k) * s, 0); n0 = G.k; props.card(G, (p[0], p[1], z + s * .8), u, (0, 0, s * .85), cell, (0, 0, 1), (rnd.uniform(.8, 1.05),) * 3); G.l[n0:] = [gl(q) for q in G.p[n0:]]

# ---------- земля одного блоку ----------
SCALE = dict(road=1 / 5, kerb=1 / 2, plaza=1 / 2.4, walk=1 / 4, grass=1 / 3, water=1 / 8, beds=1 / 3, marking=1); TINT = dict(kerb='#96938c', beds='#6d5a3c'); LIFT = dict(road=0, marking=.008, water=.02, kerb=.125, beds=.16)
def tris_of(g): return np.array(g['v']).reshape(-1, 2), np.array(g['i'], int).reshape(-1, 3)
def ccw(v, t): a, b, e = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; w = (b - a)[:, 0] * (e - a)[:, 1] - (b - a)[:, 1] * (e - a)[:, 0]; t = t.copy(); t[w < 0] = t[w < 0][:, ::-1]; return t
def pick(v, t, tile):
    if tile is None or not len(t): return v, t
    c = v[t].mean(1); keep = (np.floor((c[:, 0] - VX0) / TS) == tile[0]) & (np.floor((c[:, 1] - VY0) / TS) == tile[1]); t = t[keep]; used, inv = np.unique(t, return_inverse=True); return v[used], inv.reshape(-1, 3)
def layer(G, v, t, z, n, s, gl, c, uv0=(0, 0)): G.add(np.c_[v, z], n, (v - uv0) * s, gl(v), np.tile(c, (len(v), 1)), ccw(v, t).ravel())
def edges_in(tile, segs):   # відрізки [ax, ay, bx, by, ...], чия середина в блоці
    return [q for q in segs if tileOf((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) == tile]
def ground_of(tile, gl):
    """gl: масив точок (n, 2) -> координати в карті світла"""
    ground = {}; one = lambda p: tuple(gl(np.array([p[:2]]))[0]); solid = dict(v=[], i=[])   # solid: точна земля для фізики біля води й на мостах
    def hard(p, t):
        n = len(solid['v']); solid['v'] += [[round(float(q[0]), 2), round(float(q[2]), 3), round(-float(q[1]), 2)] for q in p]; solid['i'] += [[int(i) + n for i in q] for q in t]
    TD = D['terrain']; special = set(TD['special'])
    for k, g in D['ground'].items():
        v, t = pick(*tris_of(g), tile)
        if not len(t): continue
        m = {'beds': 'grass'}.get(k, k); z = LAND.at(v[:, 0], v[:, 1]) + LIFT.get(k, HIGH); layer(ground.setdefault(m, Geo()), v, t, z, LAND.normal(v[:, 0], v[:, 1]), SCALE[k], gl, lin(TINT[k]) if k in TINT else (1, 1, 1))
        if k == 'road':
            c = v[t].mean(1); cell = np.floor((c[:, 1] - TD['y0']) / TD['step']).astype(int) * (TD['w'] - 1) + np.floor((c[:, 0] - TD['x0']) / TD['step']).astype(int); keep = np.array([int(q) in special for q in cell]); hard(np.c_[v, z], ccw(v, t[keep])) if keep.any() else None
    K = ground.setdefault('kerb', Geo()); kc = lin('#84817b')
    def face(a, b, za0, zb0, za1, zb1, col, flip=False, G=K, vs=.5):
        L = math.dist(a, b); n = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L, 0); q = [(*b, zb0), (*a, za0), (*a, za1), (*b, zb1)]; u = [(0, 0), (L * vs, 0), (L * vs, (za1 - za0) * vs), (0, (zb1 - zb0) * vs)]
        if flip: q, u, n = q[::-1], u[::-1], tuple(-e for e in n)
        G.poly(q, u, [one(p) for p in q], col, n)
    kerbs = []
    for ax, ay, bx, by in edges_in(tile, [(*a, *b) for r in D['roadEdge'] for a, b in zip(r, r[1:] + r[:1]) if math.dist(a, b) > .01]):   # вертикальна грань бордюру
        a, b = (ax, ay), (bx, by); d = deckAt(((ax + bx) / 2, (ay + by) / 2)); ha, hb = (float(deckZ(d, *a)), float(deckZ(d, *b))) if d else (H(a), H(b)); face(a, b, ha, hb, ha + .125, hb + .125, kc); kerbs.append([*X(a), *X(b), round(ha, 3), round(hb, 3)])
    # вода: берег або стінка набережної, дно
    for w in D['water']:
        for ax, ay, bx, by, wa, wb in edges_in(tile, w['shore']):
            a, b = (ax, ay), (bx, by); d = deckAt(((ax + bx) / 2, (ay + by) / 2)); ta, tb = H(a) + HIGH, H(b) + HIGH
            if d: ta, tb = min(ta, float(deckZ(d, *a)) - .9), min(tb, float(deckZ(d, *b)) - .9)
            col = lin('#918f88') if ta - wa > 1.1 and not w['stream'] else lin('#5f5644'); face(a, b, wa - .8, wb - .8, max(ta, wa), max(tb, wb), col, vs=.25); hard([(*a, wa - 1.8), (*b, wb - 1.8), (*b, tb), (*a, ta)], [(0, 1, 2), (0, 2, 3)])
        m = w['mesh']; v, t = pick(np.c_[tris_of(m)[0], m['z']], tris_of(m)[1], tile) if w['stream'] else (np.c_[tris_of(m)[0], m['z']], tris_of(m)[1])
        if len(t) and (w['stream'] or tileOf(*v[t[0]].mean(0)[:2]) == tile): hard(np.c_[v[:, :2], v[:, 2] - 1.8], ccw(v[:, :2], t))
    # мости
    rails = []
    for d in D['decks']:
        for k, g in d['ground'].items():
            v, t = pick(*tris_of(g), None); t = np.array(t)
            if not len(t): continue
            # палубу ріжемо поперек, щоб кожен блок узяв свою частину
            v, t = cut(v, t); v, t = pick(v, t, tile)
            if not len(t): continue
            z = deckZ(d, v[:, 0], v[:, 1]) + LIFT.get(k, HIGH); layer(ground.setdefault(k, Geo()), v, t, z, np.tile((0, 0, 1.), (len(v), 1)), SCALE[k], gl, lin(TINT[k]) if k in TINT else (1, 1, 1)); hard(np.c_[v, z], ccw(v, t))
        v, t = pick(*tris_of(d['under']), tile)
        if len(t): z = np.minimum(LAND.at(v[:, 0], v[:, 1]), deckZ(d, v[:, 0], v[:, 1]) - .9); layer(ground.setdefault('walk', Geo()), v, t, z, np.tile((0, 0, 1.), (len(v), 1)), .25, gl, (.45, .43, .4)); hard(np.c_[v, z], ccw(v, t))
        o = d['outline']; T = lambda p: (p[0] - d['a'][0]) * d['u'][0] + (p[1] - d['a'][1]) * d['u'][1]; conc = lin('#a19e96'); steel = lin('#55605c'); Z = lambda p: float(deckZ(d, *p)); th = .55 if d['foot'] else .95
        sides = [[]]
        for a0, b0 in zip(o, o[1:] + o[:1]):
            if math.dist(a0, b0) < .05: continue
            if max(T(a0), T(b0)) < 1.2 or min(T(a0), T(b0)) > d['L'] - 1.2 or abs(T(a0) - T(b0)) < .7 * math.dist(a0, b0): sides.append([])   # поперек моста поручнів немає
            else: sides[-1].append((a0, b0))
        if len(sides) > 1: sides[0] = sides.pop() + sides[0]   # контур замкнений: початок і кінець списку можуть бути одним боком
        for a0, b0 in [e for q in sides if sum(math.dist(*e) for e in q) > 4 for e in q]:   # коротший шматок = заокруглений кут контуру, а не бік моста
            n = max(1, round(math.dist(a0, b0) / 2.5)); P = [tuple(a0[k] + (b0[k] - a0[k]) * i / n for k in (0, 1)) for i in range(n + 1)]
            for a, b in zip(P, P[1:]):
                if tileOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) != tile: continue
                L = math.dist(a, b); za, zb = Z(a), Z(b); face(a, b, za - th, zb - th, za + .14, zb + .14, conc, True); A = math.atan2(b[1] - a[1], b[0] - a[0]); one3 = lambda p: one(p); c = ((a[0] + b[0]) / 2 - math.sin(A) * .15, (a[1] + b[1]) / 2 + math.cos(A) * .15)
                if d['rail'] == 'iron': iron_rail(K, a, b, za + .14, zb + .14, one); rails.append([*X(a), *X(b), round(min(za, zb), 2), round(max(za, zb) + 1.3, 2)]); continue
                for h, w_ in ((1.08, .05), (.62, .025), (.3, .025)): props.box(K, (*c, (za + zb) / 2 + h), (L / 2 + .02, .035, w_), steel, A, one3)
                props.box(K, (a[0] - math.sin(A) * .15, a[1] + math.cos(A) * .15, za + .56), (.045, .045, .54), steel, A, one3); rails.append([*X(a), *X(b), round(min(za, zb), 2), round(max(za, zb) + 1.1, 2)])
        if tileOf(*[(d['a'][k] + d['b'][k]) / 2 for k in (0, 1)]) == tile:   # низ і опори
            q = [(*p, Z(p) - th) for p in o]
            for tr in tess([[(*p, 0) for p in o]]):
                f = [q[i] for i in tr]; f = f if (f[1][0] - f[0][0]) * (f[2][1] - f[0][1]) - (f[1][1] - f[0][1]) * (f[2][0] - f[0][0]) < 0 else f[::-1]; K.poly(f, [(0, 0)] * 3, [one(p) for p in f], tuple(v * .35 for v in conc), (0, 0, -1))
            vs = [-(p[0] - d['a'][0]) * d['u'][1] + (p[1] - d['a'][1]) * d['u'][0] for p in o]; mv = (min(vs) + max(vs)) / 2; n = int(d['L'] / 22)
            for i in range(1, n + 1):
                t = d['L'] * i / (n + 1); near = [-(p[0] - d['a'][0]) * d['u'][1] + (p[1] - d['a'][1]) * d['u'][0] for a, b in zip(o, o[1:] + o[:1]) for p in [[a[k] + (b[k] - a[k]) * j / 8 for k in (0, 1)] for j in range(9)] if abs(T(p) - t) < 5] or vs
                for f in ((.2, .5, .8) if max(near) - min(near) > 12 else (.5,)): vv = min(near) + (max(near) - min(near)) * f; c = (d['a'][0] + d['u'][0] * t - d['u'][1] * vv, d['a'][1] + d['u'][1] * t + d['u'][0] * vv); top = Z(c) - th; bot = min(H(c), -99 if deckAt(c) is None else H(c)) - 3; props.box(K, (*c, (top + bot) / 2), (.6, 1.6 if len(vs) > 4 and not d['foot'] else .5, (top - bot) / 2), conc, math.atan2(d['u'][1], d['u'][0]), lambda p: one(p))
    for line in D['parapets']:   # набережна: кам'яний бортик і поруччя, щоб не з'їхати в річку
        stone, steel = lin('#9b978d'), lin('#2f3436')
        for a, b in zip(line, line[1:]):
            if tileOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) != tile or math.dist(a, b) < .05: continue
            d = deckAt(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); za, zb = [min(H(p), float(deckZ(d, *p)) - .9) if d else H(p) for p in (a, b)]; za += HIGH; zb += HIGH
            if d and float(deckZ(d, *a)) - 1 < za + 1.2: continue   # під самим мостом місця немає, там стоїть його опора
            L = math.dist(a, b); A = math.atan2(b[1] - a[1], b[0] - a[0]); n = (-math.sin(A) * .2, math.cos(A) * .2); P = lambda p, s, z: (p[0] + n[0] * s, p[1] + n[1] * s, z); l = [one(a), one(b), one(b), one(a)]; nz = lambda s: (n[0] * 5 * s, n[1] * 5 * s, 0)
            for q, m in (([P(a, -1, za - .4), P(b, -1, zb - .4), P(b, -1, zb + .5), P(a, -1, za + .5)], nz(-1)), ([P(b, 1, zb - .4), P(a, 1, za - .4), P(a, 1, za + .5), P(b, 1, zb + .5)], nz(1)), ([P(a, -1, za + .5), P(b, -1, zb + .5), P(b, 1, zb + .5), P(a, 1, za + .5)], (0, 0, 1))): K.poly(q, [(0, 0), (L * .5, 0), (L * .5, .45), (0, .45)], l, stone, m)
            for h in (.72, 1.08): beam(K, (*a, za + h), (*b, zb + h), .035 if h > 1 else .022, .035 if h > 1 else .022, steel, one)
            props.box(K, (*a, za + .8), (.035, .035, .32), steel, A, one); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); top = max(max(za, zb) + 1.5, max(H((m[0] + n[0] * s, m[1] + n[1] * s)) for s in range(-70, 71, 10)) + 1.8)   # з насипу машина летить над поруччям, тому невидима стінка сягає верху схилу за 14 м
            rails.append([*X(a), *X(b), round(min(za, zb) - .5, 2), round(min(top, float(deckZ(d, *m)) - .4) if d else top, 2)])
    rail = lambda a, b, lo, hi: rails.append([*X(a), *X(b), round(lo, 2), round(hi, 2)]); mine = lambda p: tileOf(*p) == tile
    for line in D['fences']: street.fence(K, line, one, HD, mine, rail)
    for r in D['terraces']:
        if mine(r[0]): street.terrace(K, r, one, lambda p: H(p) + HIGH, rail)
    if (w := D.get('splash')) and mine(w['at']): sugarwater.slab(ground, w, H(w['at']) + HIGH, one)
    for s in D['solids']:
        c = tuple(sum(p[i] for p in s['pts']) / len(s['pts']) for i in (0, 1))
        if not mine(c): continue
        z = H(c)
        for a, b in zip(s['pts'], s['pts'][1:] + s['pts'][:1]): rail(a, b, z - 1, z + s['height'])
        if s['kind'] == 'boulder': street.boulder(K, c, z + HIGH, max(math.dist(p, c) for p in s['pts']), s['height'], one)
    return ground, solid, rails, kerbs
def beam(G, a, b, w, h, col, one):
    """Брус між двома точками, верх іде за схилом"""
    L = math.dist(a[:2], b[:2]) or 1; n = (-(b[1] - a[1]) / L, (b[0] - a[0]) / L); P = lambda p, s, t: (p[0] + n[0] * w * s, p[1] + n[1] * w * s, p[2] + h * t); l = [one(a), one(b), one(b), one(a)]
    for (s0, t0), (s1, t1), m in (((-1, -1), (-1, 1), (-n[0], -n[1], 0)), ((1, 1), (1, -1), (*n, 0)), ((-1, 1), (1, 1), (0, 0, 1)), ((1, -1), (-1, -1), (0, 0, -1))): G.poly([P(a, s0, t0), P(b, s0, t0), P(b, s1, t1), P(a, s1, t1)], [(0, 0)] * 4, l, col, m)
def iron_rail(G, a, b, za, zb, one):
    """Чавунна огорожа Харківського мосту за фото: стовпчик із кулею, важкий поручень, смуга завитків, переплетені арки з розетками"""
    c = lin('#26282b'); L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (-u[1], u[0]); A = math.atan2(u[1], u[0]); o = .15; l = one(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); f = lambda p: l
    Q = lambda t, z, s=0.: (a[0] + u[0] * t + n[0] * (o + s), a[1] + u[1] * t + n[1] * (o + s), za + (zb - za) * t / L + z)
    def strip(p, w):   # пласка смужка вздовж ламаної (t, z), видима з обох боків
        for (t0, z0), (t1, z1) in zip(p, p[1:]):
            e = math.hypot(t1 - t0, z1 - z0) or 1; dt, dz = -(z1 - z0) / e * w, (t1 - t0) / e * w
            for s in (1, -1): q = [Q(t0 - dt, z0 - dz, .012 * s), Q(t1 - dt, z1 - dz, .012 * s), Q(t1 + dt, z1 + dz, .012 * s), Q(t0 + dt, z0 + dz, .012 * s)]; G.poly(q[::-s], [(0, 0)] * 4, [l] * 4, c, (n[0] * s, n[1] * s, 0))
    p = Q(0, 0); props.box(G, (p[0], p[1], p[2] + .56), (.075, .075, .56), c, A, f); props.box(G, (p[0], p[1], p[2] + 1.14), (.11, .11, .025), c, A, f); props.lathe(G, (p[0], p[1], p[2] + 1.16), [(.04, 0), (.05, .04), (.1, .1), (.1, .17), (.055, .24), (1e-5, .26)], 8, c, f, False)
    for z, w, h in ((1.04, .075, .05), (.95, .03, .015), (.74, .03, .015), (.1, .035, .025)): beam(G, Q(0, z), Q(L, z), w, h, c, f)
    k = max(3, round((L - .16) / .3)); s = (L - .16) / k; arc = lambda x, r, z, h, m, t0=0., t1=math.pi: [(x - r * math.cos(t0 + (t1 - t0) * i / m), z + h * math.sin(t0 + (t1 - t0) * i / m)) for i in range(m + 1)]
    for i in range(k):
        x = .08 + s * (i + .5); strip(arc(x, s * .34, .845, .075, 7, .5, 6.0), .012); strip([(x + s * .3, .81), (x + s * .5, .9)], .012)   # завиток
        strip(arc(x + s / 2, s, .12, .62, 8) if i < k - 1 else arc(x, s / 2, .12, .62, 6), .016)   # арка на два кроки: сусідні переплітаються
        for e in (.02, -.02): v = [Q(x + .055 * math.cos(math.pi * j / 4), .36 + .055 * math.sin(math.pi * j / 4), e) for j in range(8)]; G.poly(v if e < 0 else v[::-1], [(0, 0)] * 8, [l] * 8, c, (n[0] * (1 if e > 0 else -1), n[1] * (1 if e > 0 else -1), 0))
def cut(v, t):
    """Ділить трикутники палуби по межах блоків (межі вздовж x та y)"""
    out = []
    for q in v[t]:
        polys = [list(map(tuple, q))]
        for ax, o in ((0, VX0), (1, VY0)):
            lo, hi = min(p[ax] for p in q), max(p[ax] for p in q)
            for m in [o + TS * k for k in range(1, 9) if lo < o + TS * k < hi]:
                nxt = []
                for p in polys:
                    for s in (1, -1):
                        r = []
                        for a, b in zip(p, p[1:] + p[:1]):
                            da, db = (a[ax] - m) * s, (b[ax] - m) * s
                            if da >= 0: r.append(a)
                            if da * db < 0: k = da / (da - db); r.append(tuple(a[i] + (b[i] - a[i]) * k for i in (0, 1)))
                        if len(r) > 2: nxt.append(r)
                polys = nxt
        for p in polys:
            for i in range(1, len(p) - 1): out += [p[0], p[i], p[i + 1]]
    return np.array(out), np.arange(len(out)).reshape(-1, 3)

# ---------- сцена для запікання ----------
def mat(name, c):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; return m
def mesh(name, v, f, uv, mats, mi=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f]); [me.materials.append(m) for m in mats]
    if uv is not None: me.uv_layers.new(name='light').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if mi is not None: me.polygons.foreach_set('material_index', mi)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o
def grid(rect, low, pits=False):
    """Трикутники рельєфу в межах rect. pits: з отворами над сходами підземного переходу"""
    ix, iy = np.meshgrid(LAND.x0 + np.arange(LAND.w) * LAND.step, LAND.y0 + np.arange(LAND.h) * LAND.step); gx, gy = np.clip(ix.ravel(), rect[0], rect[2]), np.clip(iy.ravel(), rect[1], rect[3]); k = np.arange(LAND.w * LAND.h).reshape(LAND.h, LAND.w)
    t = np.concatenate([np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)]); ar = (gx[t[:, 1]] - gx[t[:, 0]]) * (gy[t[:, 2]] - gy[t[:, 0]]) - (gy[t[:, 1]] - gy[t[:, 0]]) * (gx[t[:, 2]] - gx[t[:, 0]]); ok = np.abs(ar) > .01; U = D.get('underpass') if pits else None
    if U:
        c = np.array(U['cells']); cx, cy = LAND.x0 + (c % (LAND.w - 1) + .5) * LAND.step, LAND.y0 + (c // (LAND.w - 1) + .5) * LAND.step; U = U if ((cx > rect[0]) & (cx < rect[2]) & (cy > rect[1]) & (cy < rect[3])).all() else None
    if U: first = t[:, 0]; ok &= ~np.isin((first // LAND.w) * (LAND.w - 1) + first % LAND.w, c)   # перша вершина трикутника = південно-західний кут його клітинки
    t = t[ok]; u, inv = np.unique(t, return_inverse=True); v, f = np.c_[gx[u], gy[u], LAND.at(gx[u], gy[u]) + low], inv.reshape(-1, 3)
    if U: p, q = tris_of(U['land']); f = np.r_[f, ccw(p, q) + len(v)]; v = np.r_[v, np.c_[p, LAND.at(p[:, 0], p[:, 1]) + low]]
    return v, f
def proxy_mesh(proxy, uv):
    v, f, l = [], [], []
    for q in proxy:
        if q[0] == 'face': n = len(v); v += [tuple(p) for p in q[1]]; f.append(tuple(range(n, n + len(q[1])))); l += [uv(*t) for t in q[2]]
        elif len(q) == 5: a, b, z0, z1, r = q; n = len(v); v += [(*a, z0), (*b, z0), (*b, z1), (*a, z1)]; f.append((n, n + 1, n + 2, n + 3)); l += [uv(r, *t) for t in ((0, 0), (1, 0), (1, 1), (0, 1))]
        else:
            tr, r, (x0, y0, w, h) = q[:3]; up = len(q) < 4   # 'down' = грань дивиться вниз, наприклад підшивка козирка
            for t in tr:
                if up and (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0: t = (t[0], t[2], t[1])
                n = len(v); v += [tuple(p) for p in t]; f.append((n, n + 1, n + 2)); l += [uv(r, (p[0] - x0) / w, (p[1] - y0) / h) for p in t]
    return v, f, l
def shade(kind, sd):   # крона для тіней: непрозорі пучки листя з просвітами
    r = random.Random(sd); v, f = [], []
    for i in range(420):
        if kind == 'spruce': t = r.random() ** 1.3; R = ((1 - t) ** .85 * 3.3 + .3) * r.uniform(.2, 1); a = r.random() * 6.283; p = Vector((R * math.cos(a), R * math.sin(a), 1.2 + 12 * t)); s = .42
        else: d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized() * r.uniform(.4, 1) ** .5; p = Vector((d.x * 3.4, d.y * 3.4, 6.9 + d.z * 3.9)); s = .46
        q = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized().to_track_quat('Z', 'Y'); n = len(v); v += [p + q @ Vector((x * s, y * s, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f.append((n, n + 1, n + 2, n + 3))
    n = len(v); v += [Vector((x * .2, y * .2, z)) for z in (0, 5) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f += [(n + i, n + (i + 1) % 4, n + 4 + (i + 1) % 4, n + 4 + i) for i in range(4)]; return [tuple(p) for p in v], f

class Stage:
    """Сцена: сонце, небо, дерева по блоках, ліхтарі"""
    def __init__(s, glow):
        tm = mat('t', (.06, .10, .03)); s.sh = [bpy.data.meshes.new('t%d' % i) for i in range(3)]
        for i, k in enumerate(('broad', 'broad', 'spruce')): s.sh[i].from_pydata(*(lambda q: (q[0], [], q[1]))(shade(k, i + 1))); s.sh[i].materials.append(tm)
        s.trees = {}
        for i, t in enumerate(D['trees']):
            c = s.trees.get(k := tileOf(t['x'], t['y']))
            if not c: c = s.trees[k] = bpy.data.collections.new('trees %d_%d' % k)
            o = bpy.data.objects.new('tr', s.sh[2 if t['kind'] == 'spruce' else i % 2]); o.location = (t['x'], t['y'], HIGH + H((t['x'], t['y']))); o.scale = (t['scale'],) * 3; o.rotation_euler.z = t['turn']; c.objects.link(o)
        sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = math.pi; sd.angle = math.radians(1.6); s.sun = bpy.data.objects.new('sun', sd); s.sun.rotation_euler = sun_dir.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(s.sun)
        wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; nt = wd.node_tree; s.bg = nt.nodes['Background']
        tc, sx, rp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sx.inputs[0]); nt.links.new(sx.outputs['Z'], rp.inputs[0]); nt.links.new(rp.outputs[0], s.bg.inputs[0])
        e = rp.color_ramp.elements; e[0].position = 0; e[0].color = (.72, .46, .33, 1); e[1].position = .75; e[1].color = (.20, .28, .44, 1)
        s.spots = [(l['x'] + 2 * math.cos(l['dir']), l['y'] + 2 * math.sin(l['dir']), 8.6 + HD((l['x'], l['y'])), 900, (1, .62, .28), .2) if l['kind'] == 'street' else (l['x'], l['y'], 3.5 + H((l['x'], l['y'])), 170, (1, .60, .26), .15) for l in D['lamps']] + [(*p, 46, (1, .64, .32), .4) for p in glow] + [(*AC, 4.3, 190, (1, .66, .34), .3)]
        s.lights = []
        scene.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        pr.kernel_optimization_level = 'OFF'   # інакше система довго компілює шейдери у фоні й пригальмовує весь комп'ютер
        for d in pr.devices: d.use = d.type == 'METAL'
        cy = scene.cycles; cy.device = 'GPU'; cy.use_denoising = True; cy.max_bounces = 3; cy.diffuse_bounces = 2; scene.render.bake.margin = 2; scene.render.bake.use_pass_color = False
    def focus(s, rect, m, tiles):
        for k, c in s.trees.items():
            on = tiles is None or k in tiles
            if on != (c.name in scene.collection.children): scene.collection.children.link(c) if on else scene.collection.children.unlink(c)
        for o in s.lights: d = o.data; bpy.data.objects.remove(o); bpy.data.lights.remove(d)
        s.lights = []
        for x, y, z, en, col, size in s.spots:
            if rect[0] - m < x < rect[2] + m and rect[1] - m < y < rect[3] + m: d = bpy.data.lights.new('l', 'POINT'); d.energy = en; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (x, y, z); scene.collection.objects.link(o); s.lights.append(o)
    def target(s, o, w, h):
        im = bpy.data.images.new(o.name, w, h, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; s.im, s.o = im, o
        for m in o.data.materials: nt = m.node_tree; n = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = im; nt.nodes.active = n
    def bake(s, sky, lamps, sun, direct, indirect, spp):
        s.bg.inputs[1].default_value = .95 if sky else 0; s.sun.hide_render = not sun; [setattr(o, 'hide_render', not lamps) for o in s.lights]; scene.cycles.samples = spp
        b = scene.render.bake; b.use_pass_direct, b.use_pass_indirect = direct, indirect; bpy.ops.object.select_all(action='DESELECT'); s.o.select_set(True); bpy.context.view_layer.objects.active = s.o; bpy.ops.object.bake(type='DIFFUSE'); im = s.im
        a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy()
WARM = np.array([1, .62, .36]) * .9; srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.clip(x, 1e-8, 1), 1 / 2.4) - .055)
gm, bm = (.13, .13, .10), (.46, .42, .35)
def deck_faces(uv):
    """Палуби мостів для запікання. Біля берега земля буває вищою за палубу; палуба й земля мають спільне місце в карті світла,
    і закопана палуба записала б туди чорноту. Тому її дрібнимо до ~1,5 м і піднімаємо над землею."""
    v, f, l = [], [], []
    for d in D['decks']:
        todo = []
        for tr in tess([[(*p, 0) for p in d['outline']]]): q = [d['outline'][i] for i in tr]; todo.append(q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 else q[::-1])
        while todo:
            q = todo.pop(); L, i = max((math.dist(q[i], q[(i + 1) % 3]), i) for i in range(3))
            if L > 1.5: a, b, c = q[i], q[(i + 1) % 3], q[(i + 2) % 3]; m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); todo += [[a, m, c], [m, b, c]]; continue
            n = len(v); v += [(*p, max(float(deckZ(d, *p)), H(p)) + .1) for p in q]; f.append((n, n + 1, n + 2)); l += [tuple(uv(np.array([p]))[0]) for p in q]
    return v, f, l
def clean(a, atlas):
    """Прибирає зерно запікання зі стін і дахів: згладжує в межах свого прямокутника, тож сусіди не змішуються.
    Затулені місця (чорні) не чіпає й не домішує; різкі межі світла береже вага за яскравістю."""
    out = a.copy(); R = 6; off = [(i, j, math.exp(-(i * i + j * j) / 18)) for i in range(-R, R + 1) for j in range(-R, R + 1) if i * i + j * j <= R * R]
    def around(q, w, guide=None):
        P = lambda x: np.pad(x, ((R, R), (R, R)) + ((0, 0),) * (x.ndim - 2)); h, k = w.shape; Q, M = P(q), P(w); G = None if guide is None else P(guide); s, n = np.zeros_like(q), np.zeros_like(w)
        for i, j, g in off:
            c = np.s_[R + i:R + i + h, R + j:R + j + k]; e = M[c] * g
            if G is not None: e = e * np.exp(-((G[c] - guide) / .22) ** 2)
            s += Q[c] * e[..., None]; n += e
        return s / np.maximum(n, 1e-6)[..., None]
    for r in atlas.rects:
        box = np.s_[r['y']:r['y'] + r['h'], atlas.ox + r['x']:atlas.ox + r['x'] + r['w']]; q = a[::-1][box]; m = (q.max(-1) > .004).astype(np.float32)
        if m.sum() < 9: continue
        soft = around(q, m); out[::-1][box] = np.where(m[..., None] > 0, around(q, m, np.log(soft.mean(-1) + .01)), q)
    return out
def load(name):
    im = bpy.data.images.load(os.path.join(OUT, name + '.png')); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    a = a.reshape(h, w, 4)[::-1, :, :3]; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    a[..., 0] = np.where(a[..., 0] > .98, np.maximum(a[..., 0], a[..., 1] * 1.5), a[..., 0]); return a   # червоне зрізалося першим: без цього біля ламп стіна зеленіла б
def target_mesh(rect, uv, proxy, atlasuv):
    """Ціль запікання: земля rect, палуби мостів, будинки"""
    v, t = grid(rect, .06, True); l = uv(v[t.ravel(), :2]); v, f, l = v.tolist(), t.tolist(), l.tolist()
    inr = lambda q: any(rect[0] < p[0] < rect[2] and rect[1] < p[1] < rect[3] for p in q)
    dv, df, dl = deck_faces(uv)
    for i, q in enumerate(df):
        if inr([dv[j] for j in q]): n = len(v); v += [dv[j] for j in q]; f.append((n, n + 1, n + 2)); l += [dl[i * 3 + j] for j in range(3)]
    ng = len(f); pv, pf, pl = proxy_mesh(proxy, atlasuv); n = len(v); v += pv; f += [tuple(i + n for i in q) for q in pf]; l += pl
    o = mesh('T', v, f, l, [mat('g', gm), mat('b', bm)], [0] * ng + [1] * len(pf)); o.data.polygons.foreach_set('use_smooth', [i < ng for i in range(len(f))]); return o
def skirt_mesh(sk):
    sv, sf = [], []
    for a, b, z0, z1 in sk: n = len(sv); sv += [(*a, z0), (*b, z0), (*b, z1), (*a, z1)]; sf.append((n, n + 1, n + 2, n + 3))
    if sv: mesh('S', sv, sf, None, [mat('s', (.3, .28, .24))])   # фундаменти лише затуляють світло
def pack(atlas):
    k = 1
    while not atlas.pack():
        for r in atlas.rects: r['w'] = max(4, int(r['w'] * .94)); r['h'] = max(4, int(r['h'] * .94))
        k *= .94
    return k
def resolve(atlas, *stores):
    for st in stores:
        for c in st.values():
            for g in c.values(): g.l = [atlas.uv(*t) if len(t) == 3 else t for t in g.l]

if BASE:
    # ======================================================= спрощене місто цілком
    S0 = 2048; W, Hh = S0 * 2, S0; uv = lambda v: np.c_[(.5 + (np.asarray(v)[:, 0] - VX0) / 2048 * (S0 - 1)) / W, (.5 + (np.asarray(v)[:, 1] - VY0) / 2048 * (S0 - 1)) / Hh]
    atlas = geo.Atlas(S0 - 8, S0, S0 + 8, W); city = buildings.City(D, atlas, tess, LAND, 'lo', .85)
    for b in D['buildings']: city.add(b)
    log('buildings', len(D['buildings'])); alt, altInfo = props.altanka(AC, atlas, city.proxy); D['altStep'], D['altBase'] = altInfo['step'], altInfo['base']; ac = '%d_%d' % (AC[0] // buildings.CELL, AC[1] // buildings.CELL)
    for m, g in alt.items(): t = city.geo(city.lo, ac, m); t.add(g.p, g.n, g.uv, [(0, 0)] * g.k, g.c, g.i); t.l[-g.k:] = g.l
    log('atlas shrink %.2f' % pack(atlas), 'used %.2f' % atlas.used, 'lo', sum(g.tris for c in city.lo.values() for g in c.values())); resolve(atlas, city.lo)
    base = {f'{c}_lo': m for c, m in city.lo.items()}
    # далека земля: сітка рельєфу з одним кольором на 1 м; у воді вузли опущено під рівень
    wet = np.zeros(LAND.w * LAND.h, bool); lvl = np.zeros(LAND.w * LAND.h); saved = LAND.z.copy(); ix, iy = np.meshgrid(LAND.x0 + np.arange(LAND.w) * LAND.step, LAND.y0 + np.arange(LAND.h) * LAND.step)
    for w in D['water']:
        r = [np.array(q) for q in w['rings']]; x0, y0 = r[0].min(0); x1, y1 = r[0].max(0); zz = min(w['mesh']['z'])
        for k in np.nonzero((ix.ravel() > x0) & (ix.ravel() < x1) & (iy.ravel() > y0) & (iy.ravel() < y1))[0]:
            p = (ix.ravel()[k], iy.ravel()[k])
            if buildings.pip(p, w['rings'][0]) and not any(buildings.pip(p, q) for q in w['rings'][1:]): m = np.array(w['mesh']['v']).reshape(-1, 2); LAND.z.ravel()[k] = w['mesh']['z'][int(np.argmin(((m - p) ** 2).sum(1)))] - 1.4
    for j in range(NY):
        for i in range(NX):
            r = (VX0 + i * TS, VY0 + j * TS, min(VX1, VX0 + (i + 1) * TS), min(VY1, VY0 + (j + 1) * TS)); v, t = grid(r, .02); G = Geo(); G.add(v, LAND.normal(v[:, 0], v[:, 1]), np.c_[(v[:, 0] - VX0) / 2048, (v[:, 1] - VY0) / 2048], uv(v), np.ones((len(v), 3)), t.ravel()); K = Geo(); k0 = lin('#8d8b85')
            for d in D['decks']:   # мости здалеку: палуба й боковини
                for tr in tess([[(*p, 0) for p in d['outline']]]):
                    q = [d['outline'][n] for n in tr]; q = q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 else q[::-1]
                    if tileOf(*[(d['a'][n] + d['b'][n]) / 2 for n in (0, 1)]) == (i, j): p3 = [(*p, float(deckZ(d, *p)) + .1) for p in q]; K.poly(p3, [(0, 0)] * 3, [tuple(uv(np.array([p[:2]]))[0]) for p in p3], lin('#5b5a5c'), (0, 0, 1))
                for a, b in zip(d['outline'], d['outline'][1:] + d['outline'][:1]):
                    if tileOf(*[(d['a'][n] + d['b'][n]) / 2 for n in (0, 1)]) == (i, j) and math.dist(a, b) > .05: za, zb = float(deckZ(d, *a)), float(deckZ(d, *b)); p3 = [(*a, za - .9), (*b, zb - .9), (*b, zb + 1), (*a, za + 1)]; K.poly(p3, [(0, 0)] * 4, [tuple(uv(np.array([p[:2]]))[0]) for p in p3], k0)
            base[f'g{i}_{j}'] = dict(land=G, **(dict(kerb=K) if K.k else {}))
    LAND.z[:] = saved; Wt = Geo()
    for w in D['water']: v, t = tris_of(w['mesh']); layer(Wt, v, t, np.array(w['mesh']['z']), np.tile((0, 0, 1.), (len(v), 1)), 1 / 8, uv, (1, 1, 1))
    base['river'] = dict(water=Wt)
    log('base.glb MB', round(geo.write_glb(os.path.join(OUT, 'base.glb'), base) / 1e6, 1), 'land', sum(m['land'].tris for m in base.values() if 'land' in m))
    kinds = np.fromfile('build/kinds.bin', np.uint8).reshape(4096, 4096)[::-1]; pal = np.array([lin(c) for c in ('#4c5136', '#4f5530', '#6a6967', '#8f8a82', '#6d5a3c', '#39433f', '#84817b', '#55555a', '#b5b5b0')]); a = pal[kinds]; a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4; r = np.random.default_rng(3).normal(0, 1, (2048, 2048, 1)); textures.save(bpy, OUT, 'far', srgb(np.clip(a * (1 + r * .06), 0, 1)))
    T = {f'{n}_{k}': f for n, fn, sd in (('broad0', props.broad, 1), ('broad1', props.broad, 2), ('spruce', props.spruce, 3)) for k, f in ((k, fn(sd, k)) for k in range(3))}; geo.write_glb(os.path.join(OUT, 'props.glb'), {**T, **props.props()}, light=False)
    # дані для гри
    place = lambda a: [[*X((t['x'], t['y'])), t['scale'], t['turn'], {'spruce': 2}.get(t['kind'], i % 2)] for i, t in enumerate(a)]; TD = D['terrain']; inplay = lambda p: play[0] < p[0] < play[2] and play[1] < p[1] < play[3]
    sp = TD['special']; level = dict(attribution=D['attribution'] + ' · рельєф: Copernicus DEM, © DLR, © Airbus', title=D['title'], terrain=dict(x0=TD['x0'], z0=-(TD['y0'] + (TD['h'] - 1) * TD['step']), step=TD['step'], w=TD['w'], h=TD['h'], y=[round(float(v), 2) for v in LAND.z[::-1].ravel()], decks=[dict(a=[*X(d['a']), d['ha']], b=[*X(d['b']), d['hb']], pts=[X(p) for p in d['outline']]) for d in D['decks']], under=[dict(open=u['open'], pts=[[*X(p), round(p[2], 3)] for p in u['pts']]) for u in D['underpass']['parts']] if D.get('underpass') else []),
        special=sorted((TD['h'] - 2 - c // (TD['w'] - 1)) * (TD['w'] - 1) + c % (TD['w'] - 1) for c in sp), pits=sorted((TD['h'] - 2 - c // (TD['w'] - 1)) * (TD['w'] - 1) + c % (TD['w'] - 1) for c in (D.get('underpass') or dict(cells=[]))['cells']), play=[play[0], -play[3], play[2], -play[1]], view=[VX0, -VY1, VX1, -VY0], cell=buildings.CELL, tile=TS, tiles=[], high=HIGH,
        water=[dict(pts=[X(p) for p in w['rings'][0]], y=round(float(np.median(w['mesh']['z'])), 2)) for w in D['water'] if not w['stream']],
        trees=place(D['trees']), lamps=[[*X((l['x'], l['y'])), round(l['dir'], 2), {'street': 0, 'love': 2}.get(l['kind'], 1)] for l in D['lamps']], benches=[[*X((b['x'], b['y'])), b['dir']] for b in D['benches']], signals=[], bollards=[X(b) for b in D['bollards']], barriers=[], altanka=[*X(AC), altInfo['step'], altInfo['base']], fountain=city.fountain, sprays=city.sprays, flags=city.flags,
        splash=(lambda s: dict(x=s['at'][0], z=-s['at'][1], turn=s['turn'], half=s['half'], grate=sugarwater.GRATE, jets=sugarwater.jets(s, H(s['at']) + HIGH)))(D['splash']) if D.get('splash') else None,
        streets=[dict(name=s['name'], kind=s['kind'], width=s['width'], lanes=s['lanes'], oneway=s['oneway'], pts=[X(p) for p in s['pts']]) for s in D['streets'] if any(inplay(p) for p in s['pts'])], toSun=[sun_dir.x, sun_dir.z, -sun_dir.y])
    LV = os.path.join(OUT, 'level.json')
    if os.path.exists(LV): old = json.load(open(LV)); level.update({k: old[k] for k in ('lightScale', 'probe') if k in old})
    json.dump(level, open(LV, 'w'), separators=(',', ':'), ensure_ascii=False); log('level KB', os.path.getsize(LV) // 1024)
    if 'models' in argv: pickle.dump((D, proxy_mesh(city.proxy, atlas.uv)[:2], city.skirts, level.get('lightScale', 1.5)), open(CACHE, 'wb')); sys.exit(0)
    st = Stage(city.glow); st.focus((VX0, VY0, VX1, VY1), 0, None); o = target_mesh((VX0, VY0, VX1, VY1), uv, city.proxy, atlas.uv); skirt_mesh(city.skirts); st.target(o, W, Hh); log('scene', len(st.lights), 'lights')
    P = {}
    for n, a in (('sky', (1, 0, 0, True, True, SPP)), ('lamps', (0, 1, 0, True, True, SPP)), ('bounce', (0, 0, 1, False, True, SPP)), ('sun', (0, 0, 1, True, False, 32))): P[n] = st.bake(*a); log(n, 'p99 %.2f' % np.percentile(P[n], 99))
    tot = clean(P['sky'] + P['lamps'] + P['bounce'] * WARM, atlas); S = level['lightScale'] if 'keep' in argv else float(np.clip(np.percentile(tot, 99.8), 1.5, 4)); textures.save(bpy, OUT, 'base_light', srgb(np.clip(tot / S, 0, 1))); textures.save(bpy, OUT, 'base_sun', srgb(np.clip(P['sun'], 0, 1)))
    # проба для рухомих об'єктів: світло ліхтарів (RGB) і сонце (A), 1 піксель на 2 м
    pw, ph = 1024, 1024; dn = lambda a: (lambda q: (q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4)(a[:, :S0]); px, py = np.meshgrid(VX0 + (np.arange(pw) + .5) * 2, VY0 + 2048 - (np.arange(ph) + .5) * 2); NL = (LAND.normal(px, py) @ np.array(sun_dir))[..., None]
    la, su = dn(P['lamps']), dn(P['sun']).mean(-1, keepdims=True) / np.maximum(NL, .06); PS = 2.0; np.clip(np.concatenate([np.sqrt(np.clip(la / PS, 0, 1)), np.clip(su, 0, 1)], -1) * 255, 0, 255).astype(np.uint8).tofile(os.path.join(OUT, 'probe.bin'))
    level.update(lightScale=S, probe=dict(w=pw, h=ph, scale=PS, x0=VX0, z0=-(VY0 + 2048), size=2048)); json.dump(level, open(LV, 'w'), separators=(',', ':'), ensure_ascii=False)
    pickle.dump((D, proxy_mesh(city.proxy, atlas.uv)[:2], city.skirts, S), open(CACHE, 'wb')); log('done scale', S); sys.exit(0)

# =========================================================== докладні блоки
names = [tuple(map(int, t.split('_'))) for t in argv[1].split(',')]; CE = buildings.CELL; st = None; GS, BS = 1536, 1024; W = GS + BS
cellOf = lambda b: (lambda r: (math.floor(sum(p[0] for p in r) / len(r) / CE), math.floor(sum(p[1] for p in r) / len(r) / CE)))(b['pts'][0])
nearplay = lambda c: play[0] - 85 < (c[0] + 1) * CE and c[0] * CE < play[2] + 85 and play[1] - 85 < (c[1] + 1) * CE and c[1] * CE < play[3] + 85
for ti, tj in names:
    x0, y0 = VX0 + ti * TS, VY0 + tj * TS; rect = (x0, y0, min(VX1, x0 + TS), min(VY1, y0 + TS)); name = f't{ti}_{tj}'; uv = lambda v: np.c_[(.5 + np.clip((np.asarray(v)[:, 0] - x0) / TS, 0, 1) * (GS - 1)) / W, (.5 + np.clip((np.asarray(v)[:, 1] - y0) / TS, 0, 1) * (GS - 1)) / GS]
    rnd.seed(ti * 100 + tj); one = lambda p: tuple(uv(np.array([p[:2]]))[0]); ground, solid, rails, kerbs = ground_of((ti, tj), uv)
    atlas = geo.Atlas(BS - 8, GS, GS + 8, W); city = buildings.City(D, atlas, tess, LAND, 'hi', 0); mine = [b for b in D['buildings'] if tileOf((cellOf(b)[0] + .5) * CE, (cellOf(b)[1] + .5) * CE) == (ti, tj)]
    for b in mine:
        if nearplay(cellOf(b)): city.add(b)
    beds = Geo(); g = D['ground']['beds']; v, t = pick(*tris_of(g), (ti, tj))
    for a, b, c in t:
        ar = abs((v[b] - v[a])[0] * (v[c] - v[a])[1] - (v[b] - v[a])[1] * (v[c] - v[a])[0]) / 2
        for _ in range(int(ar * .9 + rnd.random())): x, y = rnd.random(), rnd.random(); x, y = (1 - x, 1 - y) if x + y > 1 else (x, y); flowers(beds, v[a] + (v[b] - v[a]) * x + (v[c] - v[a]) * y, rnd.uniform(.32, .5), (0, 1), one)
    if tileOf(*AC) == (ti, tj):
        alt, info = props.altanka(AC, atlas, city.proxy); ac = '%d_%d' % (AC[0] // CE, AC[1] // CE)
        for m, q in alt.items(): e = city.geo(city.hi, ac, m); e.add(q.p, q.n, q.uv, [(0, 0)] * q.k, q.c, q.i); e.l[-q.k:] = q.l
        for i in range(230):   # кільце квітів довкола цоколя, без сходів
            a = rnd.random() * 2 * math.pi; d = (a - info['step'] + math.pi) % (2 * math.pi) - math.pi
            if abs(d) > .52: r = rnd.uniform(4.4, 6.6); flowers(beds, (AC[0] + r * math.cos(a), AC[1] + r * math.sin(a)), rnd.uniform(.3, .42) if r > 5.2 else rnd.uniform(.4, .6), (0, 1) if r > 5.2 else (1, 1), one)
        for i in range(40): a0, a1 = [info['step'] + .52 + (2 * math.pi - 1.04) * q / 40 for q in (i, i + 1)]; p, q = [(AC[0] + 6.9 * math.cos(a), AC[1] + 6.9 * math.sin(a)) for a in (a0, a1)]; props.box(ground['kerb'], ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, .2), (math.dist(p, q) / 2, .06, .09), lin('#8f8c86'), math.atan2(q[1] - p[1], q[0] - p[0]), one)
    low, dark = [], []
    if (U := D.get('underpass')) and tileOf(*U['parts'][0]['pts'][0][:2]) == (ti, tj):
        low, faces, dark = underpass.build(D, ground, atlas, city.proxy, H, tess, one, HIGH)
        for p, t in faces: n = len(solid['v']); solid['v'] += [[round(q[0], 2), round(q[2], 3), round(-q[1], 2)] for q in p]; solid['i'] += [[i + n for i in q] for q in t]
    k = pack(atlas); resolve(atlas, city.hi, dict(under=ground))
    geo.write_glb(os.path.join(OUT, name + '_ground.glb'), {'ground': {**ground, **(dict(foliage=beds) if beds.k else {})}}); size = geo.write_glb(os.path.join(OUT, name + '_city.glb'), {f'{c}_hi': m for c, m in city.hi.items()}) if city.hi else 0
    # дані для фізики: стіни, підвищена земля, точна земля біля води, перила
    midt = lambda a, b: tileOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) == (ti, tj)
    def solid_walls(x):
        """Стіни будинку для фізики: відрізок, низ, верх. Проїзд лишає від стіни боки й перемичку"""
        z0, z1 = x['zb'] + x['base'] if x['base'] >= .1 else x['gmin'] - .5, x['zb'] + x['wall'] + x.get('rise', 0) * .5; E = [(a, b, z0, z1) for r in x['pts'] for a, b in zip(r, r[1:] + r[:1]) if math.dist(a, b) > .05]
        if 'passage' not in x: return E
        top = x['zb'] + x['passage']['top']; out = [(a, b, z0, top) for a, b in x['passage']['cut']]
        for a, b, *_ in E:
            L = math.dist(a, b); g = buildings.gap(x, a, b); P = lambda t: tuple(a[k] + (b[k] - a[k]) * t / L for k in (0, 1)); out += [(a, b, z0, z1)] if not g else [q for q in ((a, P(g[0]), z0, z1), (P(g[1]), b, z0, z1), (P(g[0]), P(g[1]), top, z1)) if math.dist(q[0], q[1]) > .05]
        return out
    walls = [[*X(a), *X(b), round(z0, 2), round(z1, 2)] for x in D['buildings'] for a, b, z0, z1 in solid_walls(x) if midt(a, b)] + low
    lv, li = [], []
    for q in ('kerb', 'plaza', 'walk', 'grass', 'beds'):
        v, t = pick(*tris_of(D['ground'][q]), (ti, tj))
        if len(t): n = len(lv) // 2; lv += [int(e) for p in v for e in (round((p[0] - x0) * 100), round((p[1] - y0) * 100))]; li += (ccw(v, t).ravel() + n).tolist()
    json.dump(dict(x=x0, z=-y0, land=dict(v=lv, i=li), kerbs=kerbs, walls=walls, rails=rails, solid=dict(v=[e for p in solid['v'] for e in p], i=[e for p in solid['i'] for e in p])), open(os.path.join(OUT, name + '.json'), 'w'), separators=(',', ':'))
    log(name, 'hi', sum(g.tris for c in city.hi.values() for g in c.values()), 'ground', sum(g.tris for g in ground.values()), 'atlas shrink %.2f used %.2f' % (k, atlas.used), 'city MB %.1f' % (size / 1e6))
    if 'clean' in argv: textures.save(bpy, OUT, name + '_light', srgb(clean(load(name + '_light'), atlas))); log(name, 'cleaned'); continue
    if 'models' in argv: continue
    if not st: st = Stage([]); mesh('O', *proxyAll, None, [mat('o', bm)]); skirt_mesh(skirtsAll); v, t = grid((VX0, VY0, VX1, VY1), -.25, True); mesh('L', v, t, None, [mat('l', gm)])
    base_spots = st.spots; st.spots = base_spots + [(*p, 46, (1, .64, .32), .4) for p in city.glow] + dark; st.focus(rect, 60, [(ti + a, tj + b) for a in (-1, 0, 1) for b in (-1, 0, 1)]); st.spots = base_spots
    # спрощені стіни цього блоку заважають докладним: ховаємо їх, зсунувши ціль на 2 см назовні не вийде, тож будинки блоку просто вилучаємо з копії
    keep = bpy.data.objects['O']; pv, pf = proxyAll; c = [sum(pv[i][k] for i in q) / len(q) for q in pf for k in (0, 1)]; home = lambda x, y: tileOf(*AC) if math.dist((x, y), AC) < 4.5 else tileOf(x, y)   # Альтанка стоїть на межі блоків, але вся належить одному: інакше її спрощена копія з-за межі затуляє світло
    hide = [i for i in range(len(pf)) if home(c[2 * i], c[2 * i + 1]) == (ti, tj) and nearplay((math.floor(c[2 * i] / CE), math.floor(c[2 * i + 1] / CE)))]
    bpy.data.objects.remove(keep); hs = set(hide); mesh('O', pv, [q for i, q in enumerate(pf) if i not in hs], None, [mat('o', bm)])
    o = target_mesh(rect, uv, city.proxy, atlas.uv); st.target(o, W, GS); lit = st.bake(1, 1, 0, True, True, max(SPP, 256) if dark else SPP); bounce = st.bake(0, 0, 1, False, True, SPP); sun = st.bake(0, 0, 1, True, False, 24)
    textures.save(bpy, OUT, name + '_light', srgb(np.clip(clean(lit + bounce * WARM, atlas) / SCALE_L, 0, 1))); textures.save(bpy, OUT, name + '_sun', srgb(np.clip(sun, 0, 1))); bpy.data.objects.remove(o); bpy.data.images.remove(st.im); log(name, 'baked', len(st.lights), 'lights')
