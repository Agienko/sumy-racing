"""Спільні деталі для історичних будівель: ризаліт, фігурний щипець, зубці, балюстрада, вальмовий дах. k = Kit з landmarks.py, f = стіна з k.wall."""
import math
from geo import lin
from props import box, lathe

def shade(c, k): return tuple(min(1, v * k) for v in c)
def at(f): a, u, n = f[0], f[5], f[6]; return lambda t, d, z: (a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d, z)
def turn(f): return math.atan2(f[5][1], f[5][0])
def spread(L, step, m=.8): n = max(1, int((L - 2 * m) // step)); return [(L - (n - 1) * step) / 2 + i * step for i in range(n)]
def face(fs, p, q):
    """Стіна, найближча до відрізка p-q"""
    return min(fs, key=lambda f: math.dist(f[0], p) + math.dist(f[1], q))
def clean(r, eps=.35):
    """Контур без точок, що майже лежать на прямій: інакше один фасад розпадається на дві стіни"""
    out = []
    for i, p in enumerate(r):
        a, q = r[i - 1], r[(i + 1) % len(r)]; L = math.dist(a, q)
        if L > 1e-6 and abs((q[0] - a[0]) * (p[1] - a[1]) - (q[1] - a[1]) * (p[0] - a[0])) / L > eps: out.append(tuple(p))
    return out
def plinth(k, f, z, d, col, hole=None):
    """Цоколь від землі, з розривом під двері"""
    for t0, t1 in ([(-d, hole[0]), (hole[1], f[7] + d)] if hole else [(-d, f[7] + d)]): k.ledge(f, t0, t1, -3, z, d, col)
def bay(k, f, t0, t1, d, z0, z1, col, top=None):
    """Справжній виступ стіни на d; повертає його передню стіну"""
    P = at(f); q = [P(t0, d, 0)[:2], P(t1, d, 0)[:2], P(t1, 0, 0)[:2], P(t0, 0, 0)[:2]]; g = k.wall(q[0], q[1], z0, z1, col); k.wall(q[1], q[2], z0, z1, col); k.wall(q[3], q[0], z0, z1, col)
    if top: k.cap(q, z1, top)
    return g
def slab(k, f, pts, d0, d1, col, side=None):
    """Плита будь-якого обрису перед стіною або над нею: pts = [(t, z)] проти годинникової стрілки, видима з обох боків. d0 ближче до стіни"""
    P = at(f); l = k.near(P(sum(p[0] for p in pts) / len(pts), d1, min(p[1] for p in pts))); n = f[6]; side = side or shade(col, .85)
    for t in k.tess([[(*p, 0) for p in pts]]):
        a, b, c = (pts[i] for i in t)
        if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0: b, c = c, b
        for q, d, m in (((a, b, c), d1, 1), ((c, b, a), d0, -1)): v = [P(x, d, z) for x, z in q]; k.W.poly(v, [(x / 4, z / 4) for x, z in q], [l(p) for p in v], col, (n[0] * m, n[1] * m, 0))
    for (x0, z0), (x1, z1) in zip(pts, pts[1:] + pts[:1]):
        if math.hypot(x1 - x0, z1 - z0) > .02: v = [P(x0, d1, z0), P(x0, d0, z0), P(x1, d0, z1), P(x1, d1, z1)]; k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], side)
def disc(k, f, t, z, r, d, col, n=16, g=None):
    P = at(f); l = k.near(P(t, 0, z)); v = [P(t + r * math.cos(math.tau * i / n), d, z + r * math.sin(math.tau * i / n)) for i in range(n)]; k.W.poly(v, [(0, 0)] * n, [l(p) for p in v], col, (*f[6], 0))
def halo(k, f, t, z, r0, r1, d, cols, n=9, a0=0., a1=math.pi):
    """Дуга з каменів навколо арки: cols чергуються"""
    P = at(f); l = k.near(P(t, 0, z)); Q = lambda r, a, e=d: P(t + r * math.cos(a), e, z + r * math.sin(a))
    for i in range(n): a, b = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; c = cols[i % len(cols)]; v = [Q(r0, a), Q(r1, a), Q(r1, b), Q(r0, b)]; k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], c, (*f[6], 0)); v = [Q(r1, a), Q(r1, a, 0), Q(r1, b, 0), Q(r1, b)]; k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], shade(c, .8))
def pane(k, f, t0, t1, z0, z1, d, c, row):
    """Саме скло без рами: для довгих рядів вікон"""
    P = at(f); d = d if k.detail else d + .2; e = .006; u0, u1, v0, v1 = c / 4 + e, (c + 1) / 4 - e, .75 - row / 4 + e, 1 - row / 4 - e; k.G.poly([P(t0, d, z0), P(t1, d, z0), P(t1, d, z1), P(t0, d, z1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [k.on(f, P(t, 0, z)) for t, z in ((t0, z0), (t1, z0), (t1, z1), (t0, z1))], (1, 1, 1), (*f[6], 0))
def teeth(k, f, t0, t1, z0, z1, w, step, d, col, d0=0.):
    if not k.detail: return
    n = max(1, round((t1 - t0 - w) / step)); s = (t1 - t0 - w) / n
    for i in range(n + 1): k.ledge(f, t0 + s * i, t0 + s * i + w, z0, z1, d, col, d0)
def merlons(k, f, t0, t1, z, col, d=.12):
    """Зубчастий парапет, видимий і ззаду"""
    slab(k, f, [(t0, z), (t1, z), (t1, z + .55), (t0, z + .55)], d - .4, d, col); n = max(1, round((t1 - t0) / 1.05)); s = (t1 - t0) / n
    for i in range(n): c = t0 + s * (i + .5); box(k.W, (*at(f)(c, d - .2, 0)[:2], z + .8), (.29, .22, .25), col, turn(f), k.L)
def post(k, f, t, z0, z1, w, col, d=0., cap=None):
    """Кутова башточка-стовп із ширшим вінцем"""
    P = at(f); c = P(t, d, 0)[:2]; a = turn(f); box(k.W, (*c, (z0 + z1) / 2), (w / 2, w / 2, (z1 - z0) / 2), col, a, k.L)
    for z, r, h in ((z1 - .32, w * .62, .1), (z1 - .1, w * .74, .13)): box(k.W, (*c, z), (r, r, h), cap or col, a, k.L)
    if k.detail:
        for x in (-1, 1):
            for y in (-1, 1): p = P(t + x * w * .5, d + y * w * .5, 0)[:2]; box(k.W, (*p, z1 + .14), (w * .2, w * .2, .15), cap or col, a, k.L)
def rail(k, f, t0, t1, z, h, col, d=0., step=1.9):
    """Парапет-балюстрада: стовпчики, поручень, точені балясини"""
    P = at(f); a = turn(f); L = t1 - t0; n = max(1, round(L / step)); s = L / n
    for zz, q in ((z + .07, .07), (z + h - .07, .08)): box(k.W, (*P((t0 + t1) / 2, d, 0)[:2], zz), (L / 2, .12, q), col, a, k.L)
    for i in range(n + 1): box(k.W, (*P(t0 + s * i, d, 0)[:2], z + h / 2), (.17, .17, h / 2 + .05), col, a, k.L)
    if k.detail:
        for i in range(n):
            m = max(1, int((s - .4) / .3))
            for j in range(m): c = P(t0 + s * i + .2 + (s - .4) * (j + .5) / m, d, 0)[:2]; box(k.W, (*c, z + h / 2), (.055, .055, h / 2 - .12), col, a, k.L)
def hip(k, pts, z, rise, run, col, eave=.45):
    """Дах: скати всередину на run, далі плаский верх"""
    import mcd
    out, inn = mcd.inset(pts, -eave), mcd.inset(pts, run); T = k.top(out); n = len(pts); hz = math.hypot(rise, run + eave); px = []; z0 = z - .02
    for i in range(n):
        p, q, c, d = out[i], out[(i + 1) % n], inn[(i + 1) % n], inn[i]; D = math.dist(p, q); v = [(*p, z0), (*q, z0), (*c, z + rise), (*d, z + rise)]; px += [(v[0], v[1], v[2]), (v[0], v[2], v[3])]
        k.R.poly(v, [(0, 0), (D / 2.4, 0), ((D - run) / 2.4, hz / 4), (run / 2.4, hz / 4)], [T(e) for e in v], col)
    k.proxy.append((px, T.r, T.box)); k.cap(inn, z + rise, shade(col, .92))
def meshroof(k, b, ring, z, s, col):
    m = b['roofMesh']; v = m['v']; T = k.top(ring); V = [(v[i], v[i + 1], z + v[i + 2] * s) for i in range(0, len(v), 3)]; k.tris([tuple(V[j] for j in m['i'][i:i + 3]) for i in range(0, len(m['i']), 3)], T, col)
def chimneys(k, pts, z, h, col=None):
    if not k.detail: return
    for x, y in pts: box(k.W, (x, y, z + h / 2), (.35, .5, h / 2), col or lin('#8f5a45'), .5, k.L); box(k.W, (x, y, z + h + .06), (.44, .59, .07), lin('#77706a'), .5, k.L)
def steps(k, f, t, w, z, n, col):
    """Сходи до дверей: z = висота порога над підлогою, далі вниз під землю"""
    for i in range(n): k.ledge(f, t - w / 2 - .16 * i, t + w / 2 + .16 * i, -2.5, z - .17 * i, .7 + .3 * i, col)
