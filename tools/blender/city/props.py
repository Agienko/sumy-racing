"""Дерева, ліхтарі, лавки, світлофори та Альтанка"""
import math, random
from geo import Geo, lin
TAU = 2 * math.pi

def add(a, b, k=1): return tuple(x + y * k for x, y in zip(a, b))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def unit(a): l = math.sqrt(sum(x * x for x in a)) or 1; return tuple(x / l for x in a)

def lathe(g, c, prof, n, col, L=None, caps=True, rot=0., sharp=False):
    """Тіло обертання: prof = [(радіус, z)] знизу вгору; rot у радіанах"""
    if hasattr(L, '__self__'): L = L.__self__.near((c[0], c[1], c[2] + (prof[0][1] + prof[-1][1]) / 2))   # світло пам'ятки: уся деталь з однієї стіни
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        dz, dr = z1 - z0, r1 - r0; l = math.hypot(dz, dr) or 1
        for i in range(n):
            a, b = rot + TAU * i / n, rot + TAU * (i + 1) / n; q = [(r0, a, z0), (r0, b, z0), (r1, b, z1), (r1, a, z1)]
            pts = [(c[0] + r * math.cos(t), c[1] + r * math.sin(t), c[2] + z) for r, t, z in q]; m = (a + b) / 2
            nr = [(math.cos(m if sharp else t) * dz / l, math.sin(m if sharp else t) * dz / l, -dr / l) for _, t, _ in q]
            if r1 < 1e-4: pts, nr, q = pts[:3], nr[:3], q[:3]
            elif r0 < 1e-4: pts, nr, q = [pts[0], pts[2], pts[3]], [nr[0], nr[2], nr[3]], [q[0], q[2], q[3]]
            g.poly(pts, [(t / 2, z / 2) for _, t, z in q], [L(p) for p in pts] if L else None, col, nr)
    if caps and prof[-1][0] > 1e-4: g.poly([(c[0] + prof[-1][0] * math.cos(rot + TAU * i / n), c[1] + prof[-1][0] * math.sin(rot + TAU * i / n), c[2] + prof[-1][1]) for i in range(n)], [(0, 0)] * n, [L((c[0], c[1], c[2] + prof[-1][1]))] * n if L else None, col, (0, 0, 1))

def box(g, c, h, col, rz=0., L=None):
    """Коробка: центр, половини розмірів, поворот навколо z"""
    if hasattr(L, '__self__'): L = L.__self__.near(c)
    s, k = math.sin(rz), math.cos(rz); P = lambda x, y, z: (c[0] + x * k - y * s, c[1] + x * s + y * k, c[2] + z); x, y, z = h
    for q in ([(-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z)], [(x, y, -z), (-x, y, -z), (-x, y, z), (x, y, z)], [(-x, y, -z), (-x, -y, -z), (-x, -y, z), (-x, y, z)], [(x, -y, -z), (x, y, -z), (x, y, z), (x, -y, z)], [(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], [(-x, y, -z), (x, y, -z), (x, -y, -z), (-x, -y, -z)]):
        p = [P(*v) for v in q]; w, hh = math.dist(p[0], p[1]), math.dist(p[1], p[2]); g.poly(p, [(0, 0), (w / 4, 0), (w / 4, hh / 4), (0, hh / 4)], [L(v) for v in p] if L else None, col)

def tube(g, a, b, r0, r1, n, col):
    d = unit(add(b, a, -1)); u = unit(cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))); v = cross(d, u); L = math.dist(a, b)
    for i in range(n):
        t0, t1 = TAU * i / n, TAU * (i + 1) / n; e = lambda t: tuple(u[k] * math.cos(t) + v[k] * math.sin(t) for k in range(3)); e0, e1 = e(t0), e(t1)
        g.poly([add(a, e0, r0), add(a, e1, r0), add(b, e1, r1), add(b, e0, r1)], [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, L / 2), (i / n, L / 2)], None, col, [e0, e1, e1, e0])

def limb(g, pts, rad, n, col):
    """Гілка чи стовбур ламаною: сусідні відрізки мають спільне кільце вершин, тому на згинах немає щілин"""
    dirs = [unit(add(b, a, -1)) for a, b in zip(pts, pts[1:])]; rings = []; u = unit(cross(dirs[0], (0, 0, 1) if abs(dirs[0][2]) < .9 else (1, 0, 0))); h = 0; H = [0]
    for i, p in enumerate(pts):
        d = unit(add(dirs[max(0, i - 1)], dirs[min(i, len(dirs) - 1)])); u = unit(add(u, d, -sum(x * y for x, y in zip(u, d)))); v = cross(d, u)
        e = [tuple(u[k] * math.cos(TAU * j / n) + v[k] * math.sin(TAU * j / n) for k in range(3)) for j in range(n)]; rings.append((e, [add(p, q, rad[i]) for q in e])); H.append(H[-1] + (math.dist(p, pts[i + 1]) if i < len(dirs) else 0))
    for i, ((e0, a), (e1, b)) in enumerate(zip(rings, rings[1:])):
        for j in range(n): k = (j + 1) % n; g.poly([a[j], a[k], b[k], b[j]], [(j / n, H[i] / 2), ((j + 1) / n, H[i] / 2), ((j + 1) / n, H[i + 1] / 2), (j / n, H[i + 1] / 2)], None, col, [e0[j], e0[k], e1[k], e1[j]])

def card(g, c, u, v, cell, n, col, two=True):
    """Квад листя з двох боків: нормаль однакова, щоб крона світилась м'яко. cell = (стовпець, рядок) атласу 2x2"""
    q = [add(add(c, u, -1), v, -1), add(add(c, u), v, -1), add(add(c, u), v), add(add(c, u, -1), v)]; x, y = cell[0] / 2 + .002, (1 - cell[1]) / 2 + .002; w = .496
    t = [(x, y), (x + w, y), (x + w, y + w), (x, y + w)]; nn = n if isinstance(n, list) else [n] * 4; cc = col if isinstance(col, list) else [col] * 4
    g.poly(q, t, None, cc, nn)
    if two: g.poly(q[::-1], t[::-1], None, cc[::-1], nn[::-1])

def broad(seed, lod):
    r = random.Random(seed); leaf, bark = Geo(), Geo(); wide = 3.2 + .5 * (seed % 2); C = (0, 0, 6.7 + .5 * (seed % 2)); hz = 3.7 + .5 * (seed % 2); bc = (.42, .36, .30); sides = (9, 5, 3)[lod]
    bend = [(0, 0, 0), (r.uniform(-.1, .1), r.uniform(-.1, .1), 1.7), (r.uniform(-.25, .25), r.uniform(-.25, .25), 3.4), (r.uniform(-.4, .4), r.uniform(-.4, .4), 6.2), (0, 0, 9)]; rad = [.27, .19, .16, .10, .03]
    limb(bark, bend, rad, sides, bc)
    if lod < 2:
        for i in range(8 if lod == 0 else 4):
            a = i * 2.4 + seed; z = 2.7 + i * .5; s = (bend[2][0], bend[2][1], z); m = add(s, (math.cos(a) * 1.0, math.sin(a) * 1.0, 1.0)); e = add(s, (math.cos(a) * 2.3, math.sin(a) * 2.3, 2.5)); limb(bark, [s, m, e], [.085, .06, .02], 5, bc)
    q = random.Random(seed * 7); tufts = []   # крона = гілки-хмаринки різного розміру, однакові для всіх деталізацій
    for i in range(19): a = i * 2.4 + seed; h = -.80 + 1.72 * (i + .5) / 19; k = math.sqrt(max(0, 1 - (h * .92) ** 2)) * q.uniform(.42, .92); tufts.append(((k * wide * math.cos(a), k * wide * math.sin(a), C[2] + h * hz * .84), q.uniform(.95, 1.55)))
    hold = []   # жмути листя, що вже тримаються купи
    for i in range((560, 170, 34)[lod]):
        o, R = tufts[i % 19]; e = unit((r.gauss(0, 1), r.gauss(0, 1), r.gauss(.15, 1))); m = r.uniform(.35, 1) ** .5 * (.6 if lod < 2 and i < 57 else 1); p = add(o, tuple(x * R * m for x in e))
        if lod < 2:   # крайній жмут, біля якого немає сусідів, висів би в повітрі: підтягуємо до середини хмаринки
            while m > .3 and i >= 57 and sum(math.dist(p, x) < (.75, 1.05)[lod] for x in hold) < 2: m *= .85; p = add(o, tuple(x * R * m for x in e))
            hold.append(p)
        s = (r.uniform(.40, .62), r.uniform(.72, .96), 1.7)[lod]
        d = unit(add(unit(add(p, C, -1)), e, .9)); k = min(1, math.sqrt((p[0] / wide) ** 2 + (p[1] / wide) ** 2 + ((p[2] - C[2]) / hz) ** 2)) * .55 + .45 * m
        f = unit(add(d, (r.gauss(0, .55), r.gauss(0, .55), r.gauss(0, .55)))); u = unit(cross(f, (0, 0, 1) if abs(f[2]) < .95 else (1, 0, 0))); v = cross(f, u); t = r.random() * TAU; U = add(tuple(x * math.cos(t) for x in u), v, math.sin(t)); V = add(tuple(-x * math.sin(t) for x in u), v, math.cos(t))
        ao = (.40 + .60 * max(0, (k - .45) / .55)) * (.72 + .28 * (d[2] * .5 + .5)); tint = r.uniform(.85, 1.1); n = unit(add(d, (0, 0, .25))); card(leaf, p, tuple(x * s for x in U), tuple(x * s for x in V), (0, 0), n, (ao * tint, ao * r.uniform(.92, 1.02), ao * .9))
    return dict(leaf=leaf, bark=bark)

def spruce(seed, lod):
    r = random.Random(seed); leaf, bark = Geo(), Geo(); H = 13.5; tube(bark, (0, 0, 0), (0, 0, H * .93), .24, .03, (8, 5, 3)[lod], (.34, .26, .21)); layers, per = ((30, 8), (15, 6), (11, 7))[lod]
    for i in range(layers):
        t = i / layers; z = 1.0 + (H - 1.3) * t; L = (1 - t) ** .8 * 3.1 + .45; a0 = r.random() * TAU
        for j in range(per):
            a = a0 + TAU * j / per + r.uniform(-.2, .2); l = L * r.uniform(.75, 1.12); dr = -.52 + .55 * t + r.uniform(-.12, .12) - (0, .1, .6)[lod]; o = (math.cos(a), math.sin(a), 0); v = (o[0] * l / 2, o[1] * l / 2, dr * l / 2); c = (v[0], v[1], z + v[2] + r.uniform(-.2, .2)); w = l * (.42, .56, .74)[lod] + .12; roll = r.uniform(-.75, .75) * (1, 1, .3)[lod]
            u = (-o[1] * w * math.cos(roll), o[0] * w * math.cos(roll), w * math.sin(roll)); n0, n1 = unit((o[0] * .5, o[1] * .5, .6)), unit((o[0], o[1], .4)); k = r.uniform(.75, 1.15)
            card(leaf, c, tuple(-x for x in u), tuple(-x for x in v), (1, 0), [n1, n1, n0, n0], [(k, k, k), (k, k, k), (.42, .42, .44), (.42, .42, .44)])
    card(leaf, (0, 0, H - .3), (.35, 0, 0), (0, 0, .8), (1, 0), (0, 0, 1), (.9, .9, .9)); return dict(leaf=leaf, bark=bark)

def props():
    D = lin('#24282a'); out = {}
    p, b = Geo(), Geo(); lathe(p, (0, 0, 0), [(.16, 0), (.16, .5), (.11, .6), (.085, 5), (.06, 8.3)], 8, lin('#4b5052')); tube(p, (0, 0, 8.2), (1.7, 0, 8.75), .045, .04, 6, lin('#4b5052')); box(p, (2.0, 0, 8.79), (.42, .13, .05), D); box(b, (2.02, 0, 8.72), (.34, .10, .02), (1, 1, 1)); out['lamp_street'] = dict(prop=p, bulb=b)
    p, b = Geo(), Geo(); lathe(p, (0, 0, 0), [(.17, 0), (.17, .12), (.11, .2), (.12, .75), (.07, .85), (.055, 1.4), (.07, 1.44), (.045, 1.5), (.04, 3.05), (.09, 3.1), (.05, 3.18)], 10, D); lathe(b, (0, 0, 3.2), [(.10, 0), (.185, .42)], 6, (1, 1, 1)); lathe(p, (0, 0, 3.62), [(.25, 0), (.23, .05), (.09, .2), (.03, .24), (.02, .38), (0, .4)], 6, D)
    for i in range(6): a = TAU * i / 6; tube(p, (.105 * math.cos(a), .105 * math.sin(a), 3.2), (.19 * math.cos(a), .19 * math.sin(a), 3.62), .012, .012, 4, D)
    out['lamp_park'] = dict(prop=p, bulb=b)
    p = Geo(); w = lin('#8a5a34')
    for i in range(4): box(p, (.06 + i * .115, 0, .45), (.05, .9, .018), w)
    for i in range(3): box(p, (-.02 - i * .035, 0, .60 + i * .125), (.016, .9, .05), w)
    for y in (-.7, .7): box(p, (.40, y, .22), (.025, .025, .22), D); box(p, (.0, y, .22), (.025, .025, .22), D); box(p, (.22, y, .425), (.24, .025, .018), D); tube(p, (0, y, .42), (-.10, y, .92), .022, .022, 4, D)
    out['bench'] = dict(prop=p)
    p = Geo(); lathe(p, (0, 0, 0), [(.09, 0), (.065, .1), (.06, 3.5)], 8, lin('#6d7274')); box(p, (.05, 0, 2.95), (.12, .17, .46), D)
    disc = lambda g, x, z, r, col, n=16: g.poly([(x, r * math.cos(TAU * k / n), z + r * math.sin(TAU * k / n)) for k in range(n)], [(0, 0)] * n, None, col, (1, 0, 0))
    for i, (k, c) in enumerate((('r', '#3a0f0c'), ('a', '#3d2a0a'), ('g', '#0c2a1c'))):   # погаслі лінзи; те, що горить, окремими моделями
        z = 3.23 - i * .28; disc(p, .176, z, .095, lin(c)); box(p, (.22, 0, z + .11), (.06, .11, .008), D); b = Geo(); disc(b, .186, z, .095, (1, 1, 1)); out['signal_' + k] = dict(bulb=b)
    out['signal'] = dict(prop=p)
    p = Geo(); lathe(p, (0, 0, 0), [(.035, 0), (.035, 2.75)], 8, lin('#8b9092')); disc(p, .045, 2.45, .30, lin('#f0efec'), 24); disc(p, .05, 2.45, .285, lin('#c01a14'), 24); box(p, (.052, 0, 2.45), (.004, .21, .045), lin('#f4f3ef')); box(p, (.036, 0, 2.45), (.004, .2, .2), lin('#70767a')); out['sign'] = dict(prop=p)   # в'їзд заборонено
    p = Geo(); lathe(p, (0, 0, 0), [(.10, 0), (.10, .62), (.13, .66), (.13, .74), (.05, .84), (0, .86)], 10, lin('#5b5f61')); out['bollard'] = dict(prop=p)
    p = Geo()   # огорожа 2.4 м у червоно-білу смугу
    for i in range(8):
        for z in (.55, .95): box(p, (0, -1.05 + i * .3, z), (.02, .15, .11), lin('#c3271d' if i % 2 else '#e9e7e2'))
    for y in (-.95, .95): box(p, (0, y, .55), (.03, .03, .55), D); box(p, (0, y, .03), (.35, .04, .03), D)
    import love
    out['barrier'] = dict(prop=p); out['lamp_love'] = love.lantern(); return out

def altanka(C, atlas, proxy):
    """За фото altanka-01..06 і частинами з OSM: цоколь 1.2 м, 8 стовпів, 4 аркові щипці, четверик, купол, шпиль 11.5 м"""
    wh, gold, stone = lin('#f4f2ea'), lin('#f3e8bd'), lin('#b9b7b0'); W, R, K = Geo(), Geo(), Geo(); A0 = math.radians(-5.6); F = [A0 + TAU * (i + .5) / 8 for i in range(8)]; step = 5   # грань 5 дивиться на -118 градусів
    rects = []
    for i in range(8):
        a, b = A0 + TAU * i / 8, A0 + TAU * (i + 1) / 8; p, q = [(C[0] + 4.3 * math.cos(t), C[1] + 4.3 * math.sin(t)) for t in (a, b)]; r = atlas.rect(math.dist(p, q), 6.6, 10); rects.append(r); proxy.append((p, q, 0, 6.6, r))
    rt = atlas.rect(9, 9, 6); proxy.append(([((C[0] + x0, C[1] + y0, 6.6), (C[0] + x1, C[1] + y1, 6.6), (C[0] + x2, C[1] + y2, 6.6)) for x0, y0, x1, y1, x2, y2 in [(0, 0, 4.3 * math.cos(A0 + TAU * i / 8), 4.3 * math.sin(A0 + TAU * i / 8), 4.3 * math.cos(A0 + TAU * (i + 1) / 8), 4.3 * math.sin(A0 + TAU * (i + 1) / 8)) for i in range(8)]], rt, (C[0] - 4.5, C[1] - 4.5, 9, 9)))
    def L(p):
        x, y = p[0] - C[0], p[1] - C[1]; i = int(((math.atan2(y, x) - A0) % TAU) / (TAU / 8)) % 8; t = ((math.atan2(y, x) - A0) % TAU) / (TAU / 8) - i; return (rects[i], min(.97, max(.03, t)), min(.97, max(.02, p[2] / 6.6)))
    def LT(p):   # світло даху пораховане лише всередині восьмикутника; звис бере його з краю, інакше край чорний
        x, y = p[0] - C[0], p[1] - C[1]; k = min(1, 3.7 / (math.hypot(x, y) or 1)); return rt, (x * k + 4.5) / 9, (y * k + 4.5) / 9
    pol = lambda r, a, z: (C[0] + r * math.cos(a), C[1] + r * math.sin(a), z); c0 = (*C, 0)
    lathe(W, c0, [(4.02, 0), (4.02, .33)], 8, stone, L, False, A0, True)
    for k in range(3): z = .33 + k * .26; lathe(W, c0, [(3.86, z), (3.86, z + .03), (3.92, z + .035), (3.92, z + .26)], 8, stone, L, False, A0, True)
    lathe(W, c0, [(3.92, 1.11), (4.02, 1.11), (4.02, 1.22)], 8, lin('#d2d0c9'), L, True, A0, True)
    prof = [(.21, 0), (.21, .80), (.17, .86), (.125, .92), (.15, 1.05), (.125, 1.18), (.135, 1.3), (.11, 2.45), (.15, 2.52), (.11, 2.6), (.13, 2.72), (.23, 2.95), (.23, 3.05), (.13, 3.1), (.13, 3.7)]
    def lace(p, q, z0, z1, cell, v0=0., v1=1., both=True, u=None, col=None, top=False):
        L_ = math.hypot(q[0] - p[0], q[1] - p[1]); n = max(1, round(L_ / (u or L_))); x, y, w = cell[0] / 2 + .002, (1 - cell[1]) / 2 + .002, .496; N = unit((q[1] - p[1], p[0] - q[0], 0)); f = LT if top else L
        for i in range(n):
            a, b = [tuple(p[k] + (q[k] - p[k]) * t for k in (0, 1)) for t in (i / n, (i + 1) / n)]; P = [(*a, z0), (*b, z0), (*b, z1), (*a, z1)]; T = [(x, y + v0 * w), (x + w, y + v0 * w), (x + w, y + v1 * w), (x, y + v1 * w)]
            K.poly(P, T, [f(e) for e in P], col or (1, 1, 1), N)
            if both: K.poly(P[::-1], T[::-1], [f(e) for e in P[::-1]], tuple(v * .75 for v in (col or (1, 1, 1))), tuple(-v for v in N))
    def beam(p, q, z, h, t, col=wh): m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z); box(W, m, (math.dist(p[:2], q[:2]) / 2, t, h), col, math.atan2(q[1] - p[1], q[0] - p[0]), L)
    for i in range(8):
        a, b = A0 + TAU * i / 8, A0 + TAU * (i + 1) / 8; lathe(W, pol(3.3, a, 1.2), prof, 10, wh, L, False); p, q = pol(3.3, a, 0), pol(3.3, b, 0); box(W, pol(3.3, a, 1.62), (.23, .23, .42), wh, a, L)
        if i != step: lace(p, q, 1.28, 2.0, (0, 0), .06, .94, True, 1.0); beam(p, q, 2.03, .04, .09); beam(p, q, 1.26, .05, .07)
        lace(p, q, 4.05, 4.92, (1, 0), .17, 1, True, 1.25); beam(p, q, 4.93, .06, .08)
        for t, s in ((a, 1), (b, -1)):   # підкоси біля капітелей
            e = pol(3.3, t, 4.05); d = unit(add(pol(3.3, b if s > 0 else a, 0), pol(3.3, t, 0), -1)); K.poly([e, add(e, d, .55), add(add(e, d, .55), (0, 0, .5)), add(e, (0, 0, .5))][::s], [(.505, .77), (.6, .77), (.6, .85), (.505, .85)], [L(e)] * 4, wh, None)
    # дах: восьмигранний, увігнутий; підшивка; бахрома по краю
    rp = [(4.75, 4.98), (3.9, 5.18), (2.9, 5.55), (1.7, 6.2)]
    for (r0, z0), (r1, z1) in zip(rp, rp[1:]):
        for i in range(8):
            a, b = A0 + TAU * i / 8, A0 + TAU * (i + 1) / 8; P = [pol(r0, a, z0), pol(r0, b, z0), pol(r1, b, z1), pol(r1, a, z1)]; R.poly(P, [(r0 * a / 1.6, z0), (r0 * b / 1.6, z0), (r1 * b / 1.6, z1 + .2), (r1 * a / 1.6, z1 + .2)], [LT(p) for p in P], gold)
    for i in range(8):
        a, b = A0 + TAU * i / 8, A0 + TAU * (i + 1) / 8; W.poly([pol(4.75, b, 4.97), pol(4.75, a, 4.97), (*C, 5.05)], [(0, 0), (1, 0), (.5, 1)], [L(pol(4, a, 4)), L(pol(4, b, 4)), L(pol(4, a, 4))], tuple(v * .62 for v in wh)); p, q = pol(4.76, a, 0), pol(4.76, b, 0)
        if (i - step) % 2: lace(p, q, 4.62, 5.02, (1, 0), .17, .62, True, .9); beam(p, q, 5.03, .035, .04)
        else:   # арковий щипець і циліндричний дашок за ним
            f = F[i]; o = (math.cos(f), math.sin(f)); s = (-o[1], o[0]); rr = 1.42; ap = 4.72; E = lambda d, t, z: (C[0] + o[0] * d + s[0] * t, C[1] + o[1] * d + s[1] * t, z); zc = 4.95
            lace(E(ap, -rr * 1.04, 0), E(ap, rr * 1.04, 0), zc - .05, zc + rr * 1.02, (0, 1)); lace(E(ap - .02, -.36, 0), E(ap - .02, .36, 0), zc + rr * .93, zc + rr + 1.05, (1, 1)); m = 12
            for k in range(m):
                t0, t1 = math.pi * k / m, math.pi * (k + 1) / m; r_ = rr * .96; P = [E(ap - .08, r_ * math.cos(t0), zc + r_ * math.sin(t0)), E(ap - .08, r_ * math.cos(t1), zc + r_ * math.sin(t1)), E(1.3, r_ * math.cos(t1), zc + r_ * math.sin(t1)), E(1.3, r_ * math.cos(t0), zc + r_ * math.sin(t0))]
                nr = [(s[0] * math.cos(t), s[1] * math.cos(t), math.sin(t)) for t in (t0, t1, t1, t0)]; nn = cross(add(P[1], P[0], -1), add(P[2], P[0], -1)); ok = sum(x * y for x, y in zip(nn, nr[0])) > 0
                uv = [(t0 * .35, 0), (t1 * .35, 0), (t1 * .35, .8), (t0 * .35, .8)]; l = [LT(p) for p in P]
                if ok: R.poly(P, uv, l, gold, nr); W.poly(P[::-1], uv[::-1], [L(p) for p in P[::-1]], tuple(v * .5 for v in wh), [tuple(-x for x in q) for q in nr[::-1]])
                else: R.poly(P[::-1], uv[::-1], l[::-1], gold, nr[::-1]); W.poly(P, uv, [L(p) for p in P], tuple(v * .5 for v in wh), [tuple(-x for x in q) for q in nr])
            lace(E(1.9, 0, 0), E(ap - .1, 0, 0), zc + rr * .95, zc + rr * .95 + .2, (1, 0), .62, .17, True, .5, top=True)
            for t in (-rr, rr): lace(E(ap, t - .13, 0), E(ap, t + .13, 0), zc - .62, zc + .1, (0, 0), 0, .9); 
    q = lambda h, z: [(C[0] + x * h * math.cos(F[step]) - y * h * math.sin(F[step]), C[1] + x * h * math.sin(F[step]) + y * h * math.cos(F[step]), z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    def frustum(g, h0, z0, h1, z1, col):
        a, b = q(h0, z0), q(h1, z1)
        for i in range(4): j = (i + 1) % 4; g.poly([a[i], a[j], b[j], b[i]], [(0, 0), (1, 0), (1, .3), (0, .3)], [LT(p) for p in (a[i], a[j], b[j], b[i])], col)
    frustum(W, 1.3, 5.6, 1.3, 6.5, wh); frustum(W, 1.3, 6.5, 1.85, 6.62, tuple(v * .8 for v in wh)); frustum(W, 1.85, 6.62, 1.85, 6.74, wh); frustum(R, 1.88, 6.74, 1.2, 7.02, gold)
    for i in range(4): a, b = q(1.86, 0)[i], q(1.86, 0)[(i + 1) % 4]; lace(a, b, 6.36, 6.66, (1, 0), .17, .62, True, .9, top=True)
    dome = [(1.42 * math.cos(t) ** .82 if t < 1.56 else 0.16, 6.95 + 1.85 * math.sin(t)) for t in [i / 9 * 1.47 for i in range(10)]]; lathe(R, c0, dome, 24, gold, LT, True)
    for i in range(8):
        a = A0 + TAU * (i + .5) / 8
        for (r0, z0), (r1, z1) in zip(dome, dome[1:]): tube(R, pol(r0 + .01, a, z0), pol(r1 + .01, a, z1), .035, .035, 4, lin('#e6dbb4'))
    for g in (R,): g.l = [e if len(e) == 3 else e for e in g.l]
    lathe(W, c0, [(.26, 8.72), (.30, 8.82), (.16, 8.95), (.10, 9.1), (.09, 10.1), (.13, 10.15), (.045, 10.25), (.02, 11.5)], 10, wh, LT, True)
    for a in (0, math.pi / 2): p = pol(-.36, F[step] + a, 0); e = pol(.36, F[step] + a, 0); lace(p, e, 8.75, 10.1, (1, 1), top=True)
    R.l = [LT(R.p[i]) if e == (0, 0) else e for i, e in enumerate(R.l)]
    # сходи й тумби
    f = F[step]; o = (math.cos(f), math.sin(f)); s = (-o[1], o[0]); E = lambda d, t, z: (C[0] + o[0] * d + s[0] * t, C[1] + o[1] * d + s[1] * t, z); base = 4.02 * math.cos(TAU / 16); st = lin('#a5a39c')
    for i in range(6): z = 1.02 - i * .17; box(W, E(base + .30 * i / 2 + .15 - .3, 0, z / 2), (.30 * (i + 1) / 2 + .15, 1.15, z / 2), tuple(v * .5 for v in st), f, L); box(W, E(base + .30 * (i + 1) - .15, 0, z - .015), (.17, 1.15, .02), lin('#d8d6cf'), f, L)
    for t in (-1.42, 1.42): box(W, E(base + .45, t, .61), (.62, .28, .61), stone, f, L); box(W, E(base + 1.6, t, .26), (.62, .28, .26), stone, f, L)
    # кутова вершина належить двом граням; якщо вершини одного полотна візьмуть світло з різних, воно розтягнеться через чужі місця карти світла й вийде смугастим
    num = {id(r): i for i, r in enumerate(rects)}
    for g in (W, K):
        starts = sorted(set(g.i[::3])) + [g.k]
        for k0, k1 in zip(starts, starts[1:]):
            l = g.l[k0:k1]
            if any(len(e) != 3 or id(e[0]) not in num for e in l) or len({id(e[0]) for e in l}) < 2: continue
            m = [sum(p[k] for p in g.p[k0:k1]) / (k1 - k0) - C[k] for k in (0, 1)]; face = int(((math.atan2(m[1], m[0]) - A0) % TAU) / (TAU / 8)) % 8
            g.l[k0:k1] = [(rects[face], {0: t, 1: .97, 7: .03}.get((num[id(r)] - face) % 8, .5), h) for r, t, h in l]
    return dict(plaster=W, roof=R, lace=K), dict(step=f, base=base)
