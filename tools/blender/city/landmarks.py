"""Пам'ятки за фото з input/photos: Спасо-Преображенський і Троїцький собори, Воскресенська церква з дзвіницею.
Плани з OpenStreetMap; висоти з OSM, де вони є, решта оцінена за пропорціями на фото (див. NOTES.md)."""
import math
import sights
from geo import Geo, lin
from props import add, box, lathe, tube, unit, TAU

KEY = (-.68, .2, .7)   # умовне світло для ліплення форми: світло на постать знімається в одній точці, без цього вона пласка
def bronze(c, n):
    """Об'єм і патина: випуклості протерті до теплого, низи й тінь темні, трохи зеленуваті"""
    d = max(0., n[0] * KEY[0] + n[1] * KEY[1] + n[2] * KEY[2]); f = .47 + .17 * n[2] + .78 * d; g = max(0., .5 - d) * .5
    return tuple(min(1., x * f * (1 + g * t)) for x, t in zip(c, (-.25, .25, .45)))


class Kit:
    """Одна пам'ятка. Гладкі стіни мають місце в карті світла, дрібний декор бере світло найближчої стіни."""
    def __init__(s, atlas, density, detail, tess, z):
        s.atlas, s.den, s.detail, s.tess, s.z = atlas, density, detail, tess, z; s.W, s.R, s.G, s.O, s.P, s.F, s.B = Geo(), Geo(), Geo(), Geo(), Geo(), Geo(), Geo(); s.jets, s.falls, s.flags = [], [], []; s.tops, s.small = [], False; s.faces, s.proxy, s.glow = [], [], []
    def face(s, p):
        """Найближча до точки стіна"""
        def far(f):
            a, b, z0, z1, r, u, n, L = f; t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]; o = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]; e = max(0, -t, t - L); g = max(0, z0 - p[2], p[2] - z1); return e * e + (o * o if o > -.6 else 9 * o * o + 4) + g * g
        return min(s.faces, key=far)
    @staticmethod
    def on(f, p):
        a, b, z0, z1, r, u, n, L = f; t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]; return r, min(.98, max(.02, t / L)), min(.98, max(.02, (p[2] - z0) / (z1 - z0)))
    def stand(s, p):
        """Плита, на якій стоїть точка. Малі форми беруть світло з неї: боки низьких плит переважно під землею й темні"""
        if not s.small: return None
        def shut(z):   # на плиті тут стоїть тумба: світло під нею чорне
            return any(z0 < z + .2 and z1 > z + .25 and math.hypot(p[0] - a[0] - u[0] * t, p[1] - a[1] - u[1] * t) < 1. for a, b, z0, z1, r, u, n, L in s.faces for t in [min(L, max(0, (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]))])
        q = [(z, T) for z, T in s.tops if z < p[2] + .3 and 0 < p[0] - T.box[0] < T.box[2] and 0 < p[1] - T.box[1] < T.box[3] and not shut(z)]
        if not q: return None
        T = max(q, key=lambda e: e[0])[1]; x0, y0, w, h = T.box; lim = lambda v, o, d: min(o + d - .75, max(o + .75, v)) if d > 1.6 else o + d / 2   # край плити в карті світла темний
        return lambda v: T((lim(v[0], x0, w), lim(v[1], y0, h)))
    def L(s, p): T = s.stand(p); return T(p) if T else s.on(s.face(p), p)
    def near(s, c):
        """Світло для цілої деталі з однієї стіни: інакше грань розтягується між різними місцями карти світла й виходить смугастою"""
        T = s.stand(c); f = s.face(c); return T or (lambda p: s.on(f, p))
    def wall(s, a, b, z0, z1, col):
        L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (u[1], -u[0]); r = s.atlas.rect(L, z1 - z0, s.den); f = (a, b, z0, z1, r, u, n, L); s.faces.append(f); s.proxy.append((a, b, z0, z1, r))
        s.W.poly([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], [(0, z0 / 4), (L / 4, z0 / 4), (L / 4, z1 / 4), (0, z1 / 4)], [(r, 0, 0), (r, 1, 0), (r, 1, 1), (r, 0, 1)], col, (*n, 0)); return f
    def ring(s, pts, z0, z1, col): return [s.wall(a, b, z0, z1, col) for a, b in zip(pts, pts[1:] + pts[:1]) if math.dist(a, b) > .05]
    def top(s, pts, dens=None):
        x0, y0 = min(p[0] for p in pts) - .6, min(p[1] for p in pts) - .6; w, h = max(p[0] for p in pts) + .6 - x0, max(p[1] for p in pts) + .6 - y0; r = s.atlas.rect(w, h, dens or s.den * .5); f = lambda p: (r, min(.99, max(.01, (p[0] - x0) / w)), min(.99, max(.01, (p[1] - y0) / h))); f.box = (x0, y0, w, h); f.r = r; return f
    def cap(s, pts, z, col):
        T = s.top(pts); s.tops.append((z, T)); t3 = [tuple((*pts[i], z) for i in t) for t in s.tess([[(*p, 0) for p in pts]])]; s.tris(t3, T, col)
    def tris(s, t3, T, col):
        s.proxy.append((t3, T.r, T.box))
        for t in t3:
            if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0: t = (t[0], t[2], t[1])
            s.R.poly(list(t), [(p[0] / 2.4, p[1] / 4) for p in t], [T(p) for p in t], col)
    def ledge(s, f, t0, t1, z0, z1, d, col, d0=0):
        a, b, _, _, r, u, n, L = f; P = lambda t, z, o: (a[0] + u[0] * t + n[0] * o, a[1] + u[1] * t + n[1] * o, z); l = lambda t, z: (r, min(.99, max(.01, t / L)), min(.99, max(.01, (z - f[2]) / (f[3] - f[2])))); dk = tuple(v * .6 for v in col); uv = [(t0 / 4, 0), (t1 / 4, 0), (t1 / 4, .1), (t0 / 4, .1)]
        s.W.poly([P(t0, z0, d), P(t1, z0, d), P(t1, z1, d), P(t0, z1, d)], uv, [l(t0, z0), l(t1, z0), l(t1, z1), l(t0, z1)], col, (*n, 0)); s.W.poly([P(t0, z1, d), P(t1, z1, d), P(t1, z1, d0), P(t0, z1, d0)], uv, [l(t0, z1), l(t1, z1)] * 2, col); s.W.poly([P(t0, z0, d0), P(t1, z0, d0), P(t1, z0, d), P(t0, z0, d)], uv, [l(t0, z0), l(t1, z0)] * 2, dk)
        for t, k in ((t0, 1), (t1, -1)): q = [P(t, z0, d0), P(t, z0, d), P(t, z1, d), P(t, z1, d0)]; s.W.poly(q[::k], [(0, 0)] * 4, [l(t, z0)] * 4, col)
    def belt(s, fs, z0, z1, d, col):
        if s.detail or d >= .4:
            for f in fs: s.ledge(f, -d * .8, f[7] + d * .8, z0, z1, d, col)
    def cornice(s, fs, z, col, k=1.):
        for d, a, b in ((.15, -.95, -.6), (.35, -.6, -.3), (.62, -.3, 0)): s.belt(fs, z + a * k, z + b * k, d * k, col)
    def pilasters(s, f, ts, z0, z1, w, d, col, capital=None):
        if not s.detail: return
        for t in ts: s.ledge(f, t - w / 2, t + w / 2, z0, z1, d, col); s.ledge(f, t - w * .68, t + w * .68, z0, z0 + .4, d + .08, col); s.ledge(f, t - w * .7, t + w * .7, z1 - w * .8, z1, d + .1, capital or col)
    def window(s, f, t, z0, w, h, arch=True, cell=(0, 0), trim=(1, 1, 1), hood=False, deep=.03):
        """Шибка на стіні в рамі. Арка: верх = півколо"""
        a, b, _, _, r, u, n, L = f; d = deep if s.detail else max(deep, .22); P = lambda x, z, o: (a[0] + u[0] * x + n[0] * o, a[1] + u[1] * x + n[1] * o, z); l = lambda x, z: (r, x / L, (z - f[2]) / (f[3] - f[2])); e = .004; c, row = cell; U0, U1, V0, V1 = c / 4 + e, (c + 1) / 4 - e, 1 - (row + 1) / 4 + e, 1 - row / 4 - e
        rr = w / 2; H = h - rr if arch else h; m = 8 if s.detail else 4; out = [(t - rr, z0), (t + rr, z0)] + ([(t + rr * math.cos(math.pi * i / m), z0 + H + rr * math.sin(math.pi * i / m)) for i in range(m + 1)] if arch else [(t + rr, z0 + h), (t - rr, z0 + h)])
        s.G.poly([P(x, z, d) for x, z in out], [(U0 + (U1 - U0) * (x - t + rr) / w, V0 + (V1 - V0) * (z - z0) / h) for x, z in out], [l(x, z) for x, z in out], (1, 1, 1), (*n, 0))
        if not s.detail: return
        fr = .16
        for x0, x1 in ((t - rr - fr, t - rr), (t + rr, t + rr + fr)): s.ledge(f, x0, x1, z0, z0 + H, .14, trim)
        s.ledge(f, t - rr - fr - .08, t + rr + fr + .08, z0 - .2, z0, .22, trim)
        if arch:
            for i in range(m):
                p = [(t + q * math.cos(k), z0 + H + q * math.sin(k)) for k in (math.pi * i / m, math.pi * (i + 1) / m) for q in (rr, rr + fr)]; s.W.poly([P(*p[0], .14), P(*p[1], .14), P(*p[3], .14), P(*p[2], .14)], [(0, 0)] * 4, [l(*p[0])] * 4, trim, (*n, 0)); s.W.poly([P(*p[1], 0), P(*p[3], 0), P(*p[3], .14), P(*p[1], .14)], [(0, 0)] * 4, [l(*p[1])] * 4, trim)
            s.ledge(f, t - .1, t + .1, z0 + h - .05, z0 + h + .32, .2, trim)
        else: s.ledge(f, t - rr - fr, t + rr + fr, z0 + h, z0 + h + .2, .16, trim)
        if hood:   # трикутний сандрик
            z = z0 + h + .38; q = [P(t - rr - .4, z, .2), P(t + rr + .4, z, .2), P(t, z + .65, .2)]; s.W.poly(q, [(0, 0)] * 3, [l(t, z)] * 3, trim, (*n, 0)); s.ledge(f, t - rr - .45, t + rr + .45, z - .14, z, .3, trim)
            for i in (0, 1): p0, p1 = [(t + rr + .4, z), (t, z + .65)] if i == 0 else [(t, z + .65), (t - rr - .4, z)]; s.W.poly([P(*p0, .2), P(*p0, 0), P(*p1, 0), P(*p1, .2)][::-1], [(0, 0)] * 4, [l(t, z)] * 4, trim)
    def column(s, x, y, z0, z1, r, col, capital=None):
        n = 12 if s.detail else 5; h = r * 2.4; c = (x, y, 0); l = s.near((x, y, (z0 + z1) / 2))
        lathe(s.W, c, [(r * 1.35, z0), (r * 1.35, z0 + r * .5), (r, z0 + r * .9), (r * .86, z1 - h), ] if s.detail else [(r, z0), (r, z1 - h)], n, col, l, False)
        lathe(s.W, c, [(r * .86, z1 - h), (r * 1.05, z1 - h * .6), (r * 1.5, z1 - .12), (r * 1.55, z1)], n, capital or col, l, True)
    def dome(s, x, y, z, r, h, col, g=None, ribs=0, rib=None, n=None, top=.12, bulge=0.):
        """Баня: r на висоті z, h заввишки; bulge > 0 = грушоподібна"""
        g = g or s.R; n = n or (28 if s.detail else 12); m = 10 if s.detail else 5; pr = [(max(top, r * (math.cos(t) ** .9 + bulge * math.sin(2 * t))), z + h * math.sin(t)) for t in (i / m * 1.5 for i in range(m + 1))]; pts = [(x + (r * (1 + bulge)) * math.cos(TAU * i / 12), y + (r * (1 + bulge)) * math.sin(TAU * i / 12)) for i in range(12)]; T = s.top(pts, s.den * .7)
        lathe(g, (x, y, 0), pr, n, col, T, True); px = []
        for (r0, z0), (r1, z1) in zip(pr[::2], pr[2::2]):
            for i in range(10):
                a, b = TAU * i / 10, TAU * (i + 1) / 10; q = [(x + k * math.cos(t), y + k * math.sin(t), zz) for k, t, zz in ((r0, a, z0), (r0, b, z0), (r1, b, z1), (r1, a, z1))]; px += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        s.proxy.append((px, T.r, T.box))
        if ribs and s.detail:
            for i in range(ribs):
                a = TAU * i / ribs
                for (r0, z0), (r1, z1) in zip(pr, pr[1:]): k = g.k; tube(g, (x + r0 * math.cos(a), y + r0 * math.sin(a), z0), (x + r1 * math.cos(a), y + r1 * math.sin(a), z1), .09, .09, 4, rib or col); g.l[k:] = [T(p) for p in g.p[k:]]
        return z + h
    def drum(s, x, y, r, z0, z1, col, n=16, rot=0.):
        pts = [(x + r * math.cos(rot + TAU * i / n), y + r * math.sin(rot + TAU * i / n)) for i in range(n)]; return s.ring(pts, z0, z1, col), pts
    def cross(s, x, y, z, h, ang, col, ball=.35):
        lathe(s.O, (x, y, 0), [(.05, z - .1), (ball * .5, z), (ball, z + ball), (ball * .5, z + ball * 2), (.08, z + ball * 2.2)], 10 if s.detail else 5, col, s.L, True); z += ball * 2
        for w, zz, hh in ((.06, z + h / 2, h / 2), (h * .24, z + h * .66, .06), (h * .12, z + h * .84, .05)): box(s.O, (x, y, zz), (w, .05, hh), col, ang, s.L)
    def pediment(s, c, ang, w, z, h, front, back, col, roof):
        """Фронтон: ang = куди дивиться, front/back = де починається й закінчується вздовж осі від c"""
        o = (math.cos(ang), math.sin(ang)); e = (-o[1], o[0]); P = lambda d, t, zz: (c[0] + o[0] * d + e[0] * t, c[1] + o[1] * d + e[1] * t, zz); hw = w / 2
        a, b = P(front, hw, 0)[:2], P(front, -hw, 0)[:2]; f = s.wall(b, a, z - 1.6, z, col) if (a[0] - b[0]) * -o[1] + (a[1] - b[1]) * o[0] > 0 else s.wall(a, b, z - 1.6, z, col)
        for sg in (1, -1): p, q = P(front, hw * sg, 0)[:2], P(back, hw * sg, 0)[:2]; s.wall(*((p, q) if sg > 0 else (q, p)), z - 1.6, z, col)
        l = s.L; F = [P(front, -hw, z), P(front, hw, z), P(front, 0, z + h)]; s.W.poly(F, [(0, 0), (w / 4, 0), (w / 8, h / 4)], [l(p) for p in F], col, (*o, 0))
        T = s.top([P(front + .6, hw + .5, 0)[:2], P(back, hw + .5, 0)[:2], P(back, -hw - .5, 0)[:2], P(front + .6, -hw - .5, 0)[:2]]); g = .5
        for sg in (1, -1): q = [P(front + .6, (hw + g) * sg, z - g * h / hw), P(back, (hw + g) * sg, z - g * h / hw), P(back, 0, z + h), P(front + .6, 0, z + h)]; q = q if sg > 0 else q[::-1]; s.tris([(q[0], q[1], q[2]), (q[0], q[2], q[3])], T, roof)
        q = [P(front + .02, hw, z - 1.6), P(front + .02, -hw, z - 1.6), P(back, -hw, z - 1.6), P(back, hw, z - 1.6)]; s.W.poly(q, [(0, 0)] * 4, [l(F[0])] * 4, tuple(v * .55 for v in col), (0, 0, -1))
        if s.detail:
            s.ledge(f, -.5, w + .5, z - .22, z, .6, col); s.ledge(f, -.2, w + .2, z - .8, z - .62, .15, col); s.ledge(f, -.2, w + .2, z - 1.6, z - 1.35, .12, col)
            for i in range(int(w / .75)): t = (i + .5) * w / int(w / .75); s.ledge(f, t - .14, t + .14, z - .5, z - .22, .42, col)
            for sg in (1, -1):   # похилі карнизи, ліпнина посередині
                a, b = P(front + .3, (hw + g) * sg, z - .1), P(front + .3, 0, z + h + .12); k = s.W.k; m = [(a[i] + b[i]) / 2 for i in range(3)]; n = 7
                for i in range(n): t0, t1 = [tuple(a[j] + (b[j] - a[j]) * (i + e_) / n for j in range(3)) for e_ in (0, 1)]; q = [t0, t1, (*t1[:2], t1[2] - .38), (*t0[:2], t0[2] - .38)]; q = q if sg < 0 else q[::-1]; s.W.poly(q, [(0, 0)] * 4, [l(F[0])] * 4, col, (*o, 0))
            for i in range(9): t = (i - 4) * w * .062; zz = z + .45 + (h - .9) * .42 * (1 - abs(i - 4) / 4.5); lathe(s.W, (*P(front, t, 0)[:2], 0), [(.02, zz - .4), (w * .024, zz - .1), (w * .02, zz + .25), (.02, zz + .45)], 6, col, s.L, False)
        return f
    def stairs(s, c, ang, w, n, front, z, col):
        for i in range(n): d = .34 * (n - i); h = z * (i + 1) / n; box(s.W, (c[0] + math.cos(ang) * (front + d / 2), c[1] + math.sin(ang) * (front + d / 2), h / 2 - 1), (d / 2, w / 2 + (n - i) * .12, h / 2 + 1), col, ang, s.L)
    def out(s):
        s.B.c = [bronze(c, n) for c, n in zip(s.B.c, s.B.n)]
        return dict(plaster=s.W, roof=s.R, glass=s.G, gold=s.O, water=s.P, fall=s.F, bronze=s.B)

def spaced(L, step, m=.8):
    n = max(1, int((L - 2 * m) // step)); return [(L - (n - 1) * step) / 2 + i * step for i in range(n)]
def frame(c, ang): k, q = math.cos(ang), math.sin(ang); return lambda u, v: (c[0] + k * u - q * v, c[1] + q * u + k * v)

def spaso(k, b):
    blue, white, grey, gold = lin('#a9cfdc'), lin('#f1f0ea'), lin('#9aa3a5'), lin('#e3a92c'); ring = b['pts'][0]; H = 14.6
    k.ring(ring, -3, 0, lin('#8f8d88')); fs = k.ring(ring, 0, H, blue); k.belt(fs, 0, 1.3, .22, lin('#a9a7a1')); k.belt(fs, 7.7, 8.2, .25, white); k.belt(fs, 1.3, 1.6, .16, white); k.cornice(fs, H, white)
    for f in fs:
        L = f[7]
        if L < 2.4: continue
        ts = spaced(L, 3.3)
        for t in ts: k.window(f, t, 2.6, 1.35, 3.7, trim=white); k.window(f, t, 9.3, 1.1, 2.6, trim=white)
        k.pilasters(f, [.45] + [(p + q) / 2 for p, q in zip(ts, ts[1:])] + [L - .45], 1.6, 7.7, .55, .2, white); k.pilasters(f, [.45] + [(p + q) / 2 for p, q in zip(ts, ts[1:])] + [L - .45], 8.2, H - .9, .5, .18, white)
    m = b.get('roofMesh'); v = m['v']; T = k.top(ring); V = [(v[i], v[i + 1], H + v[i + 2] * .55) for i in range(0, len(v), 3)]; k.tris([tuple(V[j] for j in m['i'][i:i + 3]) for i in range(0, len(m['i']), 3)], T, grey)
    A = math.radians(-8); C = (96.6, 266.); F = frame(C, A)
    # портики на півночі й півдні: парні колони у два яруси, фронтон, сходи
    for sg in (1, -1):
        a = A + sg * math.pi / 2; d0 = 15.6; hw = 7.0; k.pediment(C, a, 15, H + 1.7, 3.1, d0 + 1.7, 3, white, grey)
        for t in (-6.1, -4.7, 4.7, 6.1):
            x, y = F(t, sg * (d0 + 1.2)); box(k.W, (x, y, .7), (.62, .62, .7), lin('#8f8d88'), A, k.L); k.column(x, y, 1.4, 7.5, .42, white); k.column(x, y, 8.4, H + .05, .34, white)
        for sx in (-5.4, 5.4): x, y = F(sx, sg * (d0 + .9)); box(k.W, (x, y, 7.95), (1.55, 1.25, .42), white, A, k.L)
        k.stairs(C, a, 8.6, 8, d0 + .3, 1.4, lin('#8b8883'))
        f = min(fs, key=lambda q: math.dist(((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2), F(0, sg * 15.8)) - q[7] * .3); k.window(f, f[7] / 2, 1.4, 2.5, 5.2, True, (0, 3), white, True, .3)
    # четверик, барабан із дванадцятьма парами колон, золота баня
    sq = [F(u * 9.2, v * 9.2) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, H - 1, 20, blue); k.cornice(q, 20, white); k.cap(sq, 20, grey)
    for f in q: k.pilasters(f, (.6, f[7] - .6), H, 19.1, .8, .15, white)
    dr, pts = k.drum(*C, 8.0, 20, 21.4, white, 20, A); k.cap(pts, 21.4, white); fd, pts = k.drum(*C, 6.1, 21.4, 28.2, blue, 12, A + TAU / 24)
    for f in fd: k.window(f, f[7] / 2, 22.6, 1.35, 4.2, trim=white)
    for i in range(12):
        for o in (-.075, .075): a = A + TAU * (i + .5) / 12 + TAU / 24 + o; k.column(C[0] + 7.25 * math.cos(a), C[1] + 7.25 * math.sin(a), 21.4, 27.3, .3, white)
    dr, pts = k.drum(*C, 7.75, 27.3, 28.7, white, 24, A); k.cornice(dr, 28.9, white, .9); lathe(k.W, (*C, 0), [(6.1, 27.3), (7.75, 27.3)], 24, tuple(v * .6 for v in blue), k.L, False); k.cap(pts, 28.9, white)
    z = k.dome(*C, 28.9, 6.5, 5.6, gold, k.O, 16, lin('#c98f1f')); lathe(k.O, (*C, 0), [(.9, z - .2), (.75, z + .5), (.35, z + .9)], 12, gold, k.L, True); k.cross(*C, z + .9, 2.8, A, gold, .4)
    # дзвіниця: чотири яруси
    B = (62.2, 272.2); TA = math.radians(-33.7); F = frame(B, TA); z0 = 0; base = 6.0
    for i, (hw, z0, z1) in enumerate(((5.6, 0, 18.4), (4.7, 18.4, 27.6), (4.0, 27.6, 36.4), (3.45, 36.4, 45.2))):
        sq = [F(u * hw, v * hw) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, z0, z1, blue); k.cornice(q, z1, white, .95); k.cap(sq, z1, grey)
        for f in q:
            L = f[7]; k.belt([f], z0, z0 + 1.0, .3, white)
            for t in ((.55, 1.55, L - 1.55, L - .55) if i else (.7, L - .7)):
                if i and k.detail: p = (f[0][0] + f[5][0] * t + f[6][0] * .28, f[0][1] + f[5][1] * t + f[6][1] * .28); k.column(*p, z0 + 1.0, z1 - 1.05, .33 - i * .03, white)
                else: k.pilasters(f, (t,), z0 + 1.6, z1 - 1, .9, .22, white)
            if i: k.window(f, L / 2, z0 + 1.3, 2.3 - i * .2, z1 - z0 - 3.4, True, (3, 0), white)
            else: k.window(f, L / 2, 9.2, 1.5, 3.6, True, (0, 0), white, True); k.window(f, L / 2, 1.0, 2.4, 5.4, True, (0, 3), white, True)
            if i == 3 and k.detail: a = math.atan2(f[6][1], f[6][0]); p = ((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2)
    z = 45.2; dr, pts = k.drum(*B, 2.9, z, z + .9, white, 12); k.cap(pts, z + .9, white); z = k.dome(*B, z + .9, 2.9, 2.7, gold, k.O, 8, lin('#c98f1f')); lathe(k.O, (*B, 0), [(.8, z - .15), (.55, z + .7), (.95, z + 1.2), (.8, z + 1.8), (.3, z + 2.3), (.5, z + 2.7), (.2, z + 3.1)], 12, gold, k.L, True); k.cross(*B, z + 3, 2.9, TA, gold, .32)
    if k.detail: k.glow += [(*F(-7.6, 0), 2.6)]

def troitsky(k, b):
    cream, stone, green, blue, gold, dark = lin('#e9e2cc'), lin('#bdb8a9'), lin('#2f4a3a'), lin('#6f9cc4'), lin('#d9a63a'), lin('#5d7466'); ring = b['pts'][0]; H = 17.4; PL = 3.2
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, cream); k.belt(fs, 0, PL, .3, stone); k.cornice(fs, H, cream, 1.1); k.belt(fs, H - 3.1, H - 2.8, .2, cream)
    for f in fs:
        L = f[7]
        if L < 2.2: continue
        if L > 3.5:
            ts = spaced(L, 5.4, 1.6)
            for t in ts: k.window(f, t, PL + 2.6, 1.9, 4.6, False, (0, 0), cream, True)
        k.pilasters(f, (.5, L - .5), PL, H - 3.1, .9, .22, cream, green)
        for i in range(int(L / 1.0) if k.detail else 0): t = (i + .5) * L / int(L / 1.0); k.ledge(f, t - .17, t + .17, H - 1.35, H - .95, .5, cream)
    m = b['roofMesh']; v = m['v']; T = k.top(ring); V = [(v[i], v[i + 1], H + v[i + 2] * .4) for i in range(0, len(v), 3)]; k.tris([tuple(V[j] for j in m['i'][i:i + 3]) for i in range(0, len(m['i']), 3)], T, dark)
    A = math.radians(-4.1); C = (1204.7, 1163.6); F = frame(C, A)
    for a, d0, w in ((A + math.pi / 2, 20.2, 18), (A - math.pi / 2, 20.2, 18), (A, 22.7, 16.5), (A + math.pi, 34.4, 12)):   # чотири портики
        k.pediment(C, a, w, H + 1.2, 3.3, d0 + 1.5, 10 if d0 < 30 else 22, cream, dark); o = (math.cos(a), math.sin(a)); e = (-o[1], o[0])
        for t in (-w / 2 + .9, -w / 6, w / 6, w / 2 - .9) if d0 < 30 else (-w / 2 + .8, -w / 2 + 2.2, w / 2 - 2.2, w / 2 - .8): x, y = [C[i] + o[i] * (d0 + .9) + e[i] * t for i in (0, 1)]; box(k.W, (x, y, PL / 2), (.75, .75, PL / 2), stone, a, k.L); k.column(x, y, PL, H - .4, .55, cream, green)
        f = min(fs, key=lambda q: math.dist(((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2), (C[0] + o[0] * d0, C[1] + o[1] * d0)) - q[7] * .3); k.window(f, f[7] / 2, PL, 3.0, 7.2, True, (0, 3), cream, False, .3); k.stairs(C, a, 6.5, 14, d0, PL, stone)
    # головна баня
    sq = [F(u * 10.4, v * 10.4) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, H - 1, 22.4, cream); k.cornice(q, 22.4, cream, .8); k.cap(sq, 22.4, dark)
    dr, pts = k.drum(*C, 9.1, 22.4, 24, cream, 20, A); k.cap(pts, 24, cream); fd, pts = k.drum(*C, 7.3, 24, 32.4, cream, 16, A + TAU / 32)
    for f in fd: k.window(f, f[7] / 2, 25.6, 1.35, 4.2, trim=cream)
    for i in range(16): a = A + TAU * i / 16 + TAU / 32; k.column(C[0] + 8.4 * math.cos(a), C[1] + 8.4 * math.sin(a), 24, 31.2, .4, cream, green)
    dr, pts = k.drum(*C, 9.0, 31.2, 33, cream, 24, A); k.cornice(dr, 33, cream, .9); lathe(k.W, (*C, 0), [(7.3, 31.2), (9.0, 31.2)], 24, tuple(v * .6 for v in cream), k.L, False); k.cap(pts, 33, cream); dr, pts = k.drum(*C, 8.0, 33, 34.6, cream, 24, A); k.cornice(dr, 34.6, cream, .5); k.cap(pts, 34.6, cream)
    z = k.dome(*C, 34.6, 7.6, 7.4, blue, None, 16, lin('#8fb4d4'), top=2.0)
    if k.detail:
        for i in range(8): a = A + TAU * i / 8; box(k.W, (C[0] + 6.9 * math.cos(a), C[1] + 6.9 * math.sin(a), 37.3), (.5, .55, .85), cream, a, k.L)
    def lantern(x, y, z, r, h, kr):
        fd, pts = k.drum(x, y, r, z, z + h, cream, 8, A); k.cornice(fd, z + h, cream, .35)
        for f in fd: k.window(f, f[7] / 2, z + h * .22, f[7] * .42, h * .55, trim=cream)
        t = k.dome(x, y, z + h, r * 1.12, r * 1.25, blue, n=12); lathe(k.O, (x, y, 0), [(.3 * kr, t - .1), (.42 * kr, t + .4 * kr), (.12, t + 1. * kr)], 8, gold, k.L, True); k.cross(x, y, t + .9 * kr, 2.7 * kr, A, gold, .3 * kr); return t
    lantern(*C, z, 1.9, 3.0, 1)
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):   # чотири малі вежі
        c = F(u * 12.2, v * 12.2); sq = [frame(c, A)(i * 2.7, j * 2.7) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, H - .5, 26.4, cream); k.cornice(q, 26.4, cream, .8); k.cap(sq, 26.4, cream); k.belt(q, H, H + 1.8, .25, cream)
        for f in q: k.window(f, f[7] / 2, H + 2.6, 1.4, 3.9, trim=cream); k.pilasters(f, (.45, f[7] - .45), H + 1.8, 25.6, .6, .2, cream, green)
        z = k.dome(*c, 26.4, 2.65, 2.9, blue, None, 8, lin('#8fb4d4')); lathe(k.W, (*c, 0), [(.5, z - .2), (.45, z + 1.2), (.65, z + 1.4)], 8, cream, k.L, True); k.cross(*c, z + 1.4, 2.0, A, gold, .28)
    B = F(-27.4, 0); G = frame(B, A)   # дзвіниця над західним входом
    for i, (hw, z0, z1) in enumerate(((4.6, H - .5, 28.6), (3.7, 28.6, 37.4))):
        sq = [G(u * hw, v * hw) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, z0, z1, cream); k.cornice(q, z1, cream); k.cap(sq, z1, cream)
        for f in q:
            L = f[7]; k.belt([f], z0 + .5, z0 + 2.4, .35, cream); k.window(f, L / 2, z0 + 2.8, 2.2 - i * .3, z1 - z0 - 5, True, (3, 0), cream)
            for t in (.6, 1.8, L - 1.8, L - .6): k.pilasters(f, (t,), z0 + 2.4, z1 - 1, .7, .3, cream, green)
    dr, pts = k.drum(*B, 3.1, 37.4, 38.4, cream, 16, A); k.cap(pts, 38.4, cream); z = k.dome(*B, 38.4, 3.0, 3.6, blue, None, 8, lin('#8fb4d4'), top=.8); lantern(*B, z, .85, 1.9, .8)
    if k.detail: k.glow += [(*F(-37.5, 0), 3.)]

def octa(c, r, rot): return [(c[0] + r * math.cos(rot + TAU * (i + .5) / 8), c[1] + r * math.sin(rot + TAU * (i + .5) / 8)) for i in range(8)]
def baroque(k, c, rot, r, z, h, rf, dr, dh, s, wall, trim, roof, gold):
    """Восьмерик, намет, ліхтар, грушоподібна баня, золота маківка: одна вежа українського бароко"""
    p = octa(c, r, rot); q = k.ring(p, z, z + h, wall); k.cornice(q, z + h, trim, .75)
    for i, f in enumerate(q):
        k.pilasters(f, (.05,), z, z + h - .7, .5, .16, trim)
        if i % 2 == 1: k.window(f, f[7] / 2, z + h * .3, min(1.1, f[7] * .3), h * .38, True, (0, 0), trim, True)
    T = k.top([(c[0] - r - .7, c[1] - r - .7), (c[0] + r + .7, c[1] + r + .7)]); z += h
    lo = octa(c, r + .65, rot); mi = octa(c, r * .72, rot); up = octa(c, dr * 1.05, rot); t3 = []
    for a, za, b, zb in ((lo, z - .15, mi, z + rf * .55), (mi, z + rf * .55, up, z + rf)):
        for i in range(8): j = (i + 1) % 8; t3 += [((*a[i], za), (*a[j], za), (*b[j], zb)), ((*a[i], za), (*b[j], zb), (*b[i], zb))]
    k.tris(t3, T, roof); z += rf; q = k.ring(octa(c, dr, rot), z - .3, z + dh, trim); k.cornice(q, z + dh, trim, .4)
    for i, f in enumerate(q):
        if i % 2 == 1: k.window(f, f[7] / 2, z + dh * .25, f[7] * .42, dh * .5, True, (0, 0), trim)
    z += dh; dk = tuple(v * .55 for v in roof); z = k.dome(*c, z, dr * 1.3, dr * 1.15, dk, n=8, top=dr * .42, bulge=.12); q = k.ring(octa(c, dr * .4, rot), z - .2, z + dr * .7, trim); z += dr * .7
    lathe(k.O, (*c, 0), [(dr * .42, z), (dr * .58, z + dr * .25), (dr * .45, z + dr * .55), (.12, z + dr * 1.05)], 8, gold, k.L, True); k.cross(*c, z + dr, 2.0 * s, rot, gold, .2 * s)

def voskr(k, b):
    mint, white, teal, gold = lin('#d3e6dc'), lin('#f0f0e8'), lin('#3f8a80'), lin('#e3a92c'); ring = b['pts'][0]; A = math.radians(-20.6); F = frame((96.3, 556.4), A); H = 11.5
    k.ring(ring, -3, 0, lin('#99968f')); fs = k.ring(ring, 0, H, mint); k.belt(fs, 0, .9, .25, white); k.belt(fs, 4.6, 5.0, .22, white); k.cornice(fs, H, white, .9)
    for f in fs:
        L = f[7]; k.pilasters(f, (.4, L - .4), .9, H - .9, .6, .22, white)
        if L > 3: 
            for t in spaced(L, 3.4, 1.3): k.window(f, t, 6.4, 1.05, 2.3, True, (0, 0), white, True); k.window(f, t, 1.9, .9, 1.7, True, (0, 0), white)
    m = b['roofMesh']; v = m['v']; T = k.top(ring); V = [(v[i], v[i + 1], H + v[i + 2] * .7) for i in range(0, len(v), 3)]; k.tris([tuple(V[j] for j in m['i'][i:i + 3]) for i in range(0, len(m['i']), 3)], T, teal)
    f = min(fs, key=lambda q: (q[0][1] + q[1][1]) - q[7] * .5); k.window(f, f[7] / 2, .9, 1.6, 2.9, False, (0, 3), white, True, .25); k.stairs(((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2), math.atan2(f[6][1], f[6][0]), 2.6, 5, 0, .9, lin('#99968f'))
    sq = [F(u * 5.9, v * 5.9) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, H - 1, 14.4, mint); k.cornice(q, 14.4, white, .6); k.cap(sq, 14.4, teal)
    for f in q: k.window(f, f[7] * .32, 12.0, .85, 1.5, trim=white); k.window(f, f[7] * .68, 12.0, .85, 1.5, trim=white)
    baroque(k, F(0, 0), A, 5.7, 14.4, 6.6, 3.0, 1.75, 3.6, 1.2, mint, white, teal, gold)
    for u in (-10.6, 10.2): baroque(k, F(u, .2), A, 4.3, H - .3, 4.4, 2.4, 1.05, 2.4, .8, mint, white, teal, gold)

def bell(k, b):
    pale, white, teal, gold = lin('#c9dde0'), lin('#f0f0e8'), lin('#1f5f5c'), lin('#e3a92c'); c = (105.4, 583.8); A = math.radians(-16.4); F = frame(c, A)
    for i, (hw, z0, z1) in enumerate(((4.0, -2, 8.2), (3.7, 8.2, 14.2))):
        sq = [F(u * hw, v * hw) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, z0, z1, pale); k.cornice(q, z1, white, .8); k.cap(sq, z1, teal)
        for f in q:
            L = f[7]; k.pilasters(f, (.45, 1.25, L - 1.25, L - .45), z0 + .4, z1 - .8, .5, .22, white); k.belt([f], z0, z0 + .5, .3, white)
            if i: k.window(f, L / 2, z0 + 1.2, 1.9, 3.7, True, (3, 0), white)
            else: k.window(f, L / 2, .5, 2.2, 4.4, True, (0, 3), white, True)
    baroque(k, c, A, 2.9, 14.2, 4.4, 1.8, .95, 1.9, .8, pale, white, teal, gold)
    sq = [F(u * 2.6 - 6.0, v * 2.8) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q = k.ring(sq, 0, 4.4, pale); k.cornice(q, 4.4, white, .5); T = k.top(sq); ap = (*F(-6, 0), 6.4); k.tris([((*sq[i], 4.4), (*sq[(i + 1) % 4], 4.4), ap) for i in range(4)], T, teal)
    for f in q: k.window(f, f[7] / 2, 1.4, .9, 1.8, trim=white)

KINDS = dict(spaso=spaso, troitsky=troitsky, voskr=voskr, bell=bell, **sights.KINDS)
def build(b, atlas, density, detail, tess, z):
    k = Kit(atlas, density, detail, tess, z); KINDS[b['landmark']](k, b); up = lambda p: (p[0], p[1], p[2] + z)
    for g in (k.W, k.R, k.G, k.O, k.P, k.F, k.B): g.p = [up(p) for p in g.p]
    k.proxy = [(q[0], q[1], q[2] + z, q[3] + z, q[4]) if len(q) == 5 else ([tuple(map(up, t)) for t in q[0]], *q[1:]) for q in k.proxy]; k.glow = [up(p) for p in k.glow]; k.jets = [(*up(p), *q) for *p, q in k.jets]; k.falls = [(up(a), up(c)) for a, c in k.falls]; k.flags = [(*up(f[:3]), *f[3:]) for f in k.flags]; return k
