"""Сім пам'ятників центру: Харитоненко, «Партизанський рейд», Шевченко, Кожедуб, Щепкін, «Дама з парасолькою», «Веселий сумчанин».
Місця з OpenStreetMap, вигляд за фото з Wikimedia Commons і Google Maps (переглянуто в браузері, CREDITS.md). Постаті умовні: пропорції, поза й одяг, без портретної схожості; написів немає."""
import math, random
from geo import lin
from parts import at, shade
from props import box, lathe, limb, tube

BRONZE = lin('#7f5b35')   # потемніла бронза: малюємо матеріалом bronze (PixiRenderer)
class Body:
    """Місцева система постаті: x праворуч, y вперед, z угору, усе в частках зросту h"""
    def __init__(s, k, p, h, a, col, metal=True):
        s.k, s.p, s.h, s.a, s.col, s.metal = k, p, h, a, col, metal; s.f, s.r = (math.cos(a), math.sin(a)), (math.sin(a), -math.cos(a)); s.l = k.near((p[0], p[1], p[2] - .4)) if not k.stand(p) else k.near(p); s.n = 10 if k.detail else 5
    def P(s, x, y, z): x, y = x * s.h, y * s.h; return (s.p[0] + s.r[0] * x + s.f[0] * y, s.p[1] + s.r[1] * x + s.f[1] * y, s.p[2] + z * s.h)
    def lit(s, draw):
        g = s.k.B if s.metal else s.k.W; i = g.k; draw(g); g.l[i:] = [s.l(p) for p in g.p[i:]]
    def limb(s, pts, rad, col=None): s.lit(lambda g: limb(g, [s.P(*p) for p in pts], [r * s.h for r in rad], max(4, s.n - 3), col or s.col))
    def hull(s, rings, col=None, cap=True):
        """Тіло з еліптичних перерізів: (z, x, y, півширина, півглибина)"""
        n = s.n; col = col or s.col; V = [[s.P(x + a * math.cos(math.tau * i / n), y + b * math.sin(math.tau * i / n), z) for i in range(n)] for z, x, y, a, b in rings]
        def nor(q, t):
            a, b = rings[max(0, q - 1)], rings[min(len(rings) - 1, q + 1)]; dz = b[0] - a[0]; z = max(-4., min(4., (a[3] + a[4] - b[3] - b[4]) / 2 / (dz if abs(dz) > 1e-4 else 1e-4))); w = 1 / math.hypot(1, z)
            return ((s.r[0] * math.cos(t) + s.f[0] * math.sin(t)) * w, (s.r[1] * math.cos(t) + s.f[1] * math.sin(t)) * w, z * w)
        N = [[nor(q, math.tau * i / n) for i in range(n)] for q in range(len(rings))]
        def draw(g):
            for A, B, O, Q in zip(V, V[1:], N, N[1:]):
                for i in range(n): j = (i + 1) % n; g.poly([A[i], A[j], B[j], B[i]], [(0, 0)] * 4, None, col, [O[i], O[j], Q[j], Q[i]])
            if cap: g.poly(V[-1], [(0, 0)] * n, None, col, (0, 0, 1))
        s.lit(draw)
    def ball(s, x, y, z, r, sq=1.): s.hull([(z + r * sq * math.sin(t), x, y, max(.002, r * math.cos(t)), max(.002, r * math.cos(t) * 1.08)) for t in (-math.pi / 2 + math.pi * i / 6 for i in range(7))])
def person(k, p, h, a, col=BRONZE, right=None, left=None, coat=.47, hair=0, cap=False, hat=False, dress=False, feet=((-.05, .02), (.055, .0)), metal=True):
    """right, left: ліктьова й кистьова точки; плече додається саме. coat = висота поли"""
    B = Body(k, p, h, a, col, metal); sh = .80
    if dress: B.hull([(0, 0, 0, .19, .17), (.12, 0, 0, .165, .145), (.35, 0, 0, .105, .095), (.52, 0, 0, .062, .055)], cap=False)
    else:
        for i, (x, y) in enumerate(feet): B.limb([(x, y, .02), (x * .95, y * .7 + .008, .27), (x * .85, 0, .52)], (.034, .043, .062)); B.hull([(0, x, y + .025, .036, .072), (.03, x, y + .022, .035, .068), (.05, x, y + .005, .028, .04)])
        if coat < .46: B.hull([(coat, 0, -.005, .125, .1), (.5, 0, 0, .1, .08)], cap=False)
    w = .085 if dress else .112; B.hull([(.46, 0, 0, w * .92, .072), (.56, 0, 0, w * .82 if dress else w * .92, .066), (.70, 0, .004, w * 1.02, .076), (.78, 0, 0, w * 1.1, .066), (.825, 0, 0, w * .62, .048), (.85, 0, 0, .036, .036)])
    B.limb([(0, .004, .83), (0, .008, .885)], (.034, .031)); B.ball(0, .012, .932, .052, 1.28); B.ball(0, .066, .925, .012)
    if hair: B.ball(0, -.012, .945, .054, 1.15)
    if hair > 1: B.hull([(.885, 0, .055, .028, .02), (.862, 0, .06, .02, .012)][::-1])   # вуса, борідка
    if cap: B.hull([(.965, 0, .01, .055, .062), (.985, 0, .01, .056, .062), (1.0, 0, .008, .07, .074), (1.018, 0, .0, .064, .068)]); B.hull([(.962, 0, .05, .05, .045), (.97, 0, .05, .05, .045)])
    if hat: B.hull([(.965, 0, .01, .125, .12), (.975, 0, .01, .12, .115), (.978, 0, .01, .06, .06), (1.02, 0, .01, .052, .052)])
    for s, arm in ((1, right or ((.15, 0, .62), (.135, .05, .48))), (-1, left or ((.15, 0, .62), (.135, .05, .48)))):
        e, q = [(s * v[0], v[1], v[2]) for v in arm]; B.limb([(s * w * .98, 0, sh - .015), e, q], (.042, .034, .024)); B.ball(*q, .027); B.ball(s * w * .98, 0, sh - .012, .043)
    return B
FACE = {'kharytonenko': 142, 'raid': 150, 'shevchenko': 130, 'kozhedub': 100, 'shchepkin': 45, 'lady': 60, 'merry': -110}   # куди дивиться: градуси від сходу проти годинникової стрілки. В areas.json turn на 90 менший
def frame(k, b):
    k.small = True; q = [tuple(p) for p in b['pts'][0]]; return [sum(p[i] for p in q) / len(q) for i in (0, 1)], math.radians(FACE[b['landmark']]), math.dist(q[0], q[1])
def sq(c, a, w, d=None):
    d = d or w; u, v = (math.sin(a), -math.cos(a)), (math.cos(a), math.sin(a)); return [(c[0] + u[0] * x * w / 2 + v[0] * y * d / 2, c[1] + u[1] * x * w / 2 + v[1] * y * d / 2) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))][::1]
def block(k, c, a, w, z0, z1, col, d=None):
    q = sq(c, a, w, d); s = sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4)); q = q if s > 0 else q[::-1]; fs = k.ring(q, z0, z1, col); k.cap(q, z1, col); return fs
def facing(fs, a): return max(fs, key=lambda f: f[6][0] * math.cos(a) + f[6][1] * math.sin(a))

def kharytonenko(k, b):
    c, a, S = frame(k, b); gran, base, dark = lin('#8a665a'), lin('#9d8880'), lin('#3f3431'); z = 0
    for i, w in enumerate((S, S - .9, S - 1.8)): block(k, c, a, w, z - (2 if i == 0 else .1), z + .2, base); z += .2
    block(k, c, a, 2.5, z - .1, z + .7, gran); z += .7; fs = block(k, c, a, 2.0, z, z + .55, dark); z += .55; k.belt(fs, z - .12, z, .1, gran); fs = block(k, c, a, 1.7, z, z + 2.1, gran); f = facing(fs, a)
    k.ledge(f, .3, 1.4, z + .55, z + 1.35, .04, BRONZE)   # дошка й вінок
    if k.detail: lathe(k.W, (*at(f)(.85, .06, 0)[:2], 0), [(.1, z + .1), (.2, z + .2), (.2, z + .3), (.1, z + .4)], 8, BRONZE, k.L, True)
    z += 2.1; k.belt(fs, z - .35, z - .2, .1, gran); k.belt(fs, z - .2, z, .2, gran); person(k, (*c, z), 3.1, a, coat=.24, hair=2, right=((.155, .02, .63), (.02, .1, .70)))
    for x in (-1, 1):   # низька огорожа з ланцюгом
        for y in (-1, 1): p = (c[0] + math.cos(a) * y * (S / 2 - .15) + math.sin(a) * x * (S / 2 - .15), c[1] + math.sin(a) * y * (S / 2 - .15) - math.cos(a) * x * (S / 2 - .15)); lathe(k.W, (*p, 0), [(.11, 0), (.11, .75), (.15, .8), (.06, .95)], 8, dark, k.L, True)

def shevchenko(k, b):
    c, a, S = frame(k, b); gran, lite, pole = lin('#8f8c8a'), lin('#a9a6a2'), lin('#c9ccce'); block(k, c, a, S, -2, .22, lite); block(k, c, a, S - 1.3, .1, .44, lite); fs = block(k, c, a, 2.5, .4, 1.05, gran); k.belt(fs, .9, 1.05, .08, lite)
    fs = block(k, c, a, 1.95, 1.05, 2.9, gran); fs = block(k, c, a, 1.82, 2.9, 4.7, gran); f = facing(fs, a); k.belt(fs, 4.5, 4.7, .1, lite)
    person(k, (*c, 4.7), 3.6, a, coat=.2, hair=2, right=((.165, -.02, .63), (.12, .07, .5)), left=((.16, .0, .62), (.09, .09, .60)))
    k.small = False   # щогли на краю плити: світло беруть зі стін тумби
    for x in (-1, 1):   # державний прапор і синій
        p = (c[0] - math.cos(a) * (S / 2 - .3) + math.sin(a) * x * (S / 2 - .3), c[1] - math.sin(a) * (S / 2 - .3) - math.cos(a) * x * (S / 2 - .3)); k.flags.append((*p, 6.2, 1.6, 1.1, int(x > 0)))
        if k.detail: lathe(k.W, (*p, 0), [(.07, 0), (.05, 7.4), (.09, 7.45), (.01, 7.6)], 6, pole, k.L, True)

def kozhedub(k, b):
    c, a, S = frame(k, b); gran, pale, flower = lin('#6b3c35'), lin('#b9aea0'), lin('#b5302c'); n = 8; ring = lambda r: [(c[0] + r * math.cos(math.tau * (i + .5) / n + a), c[1] + r * math.sin(math.tau * (i + .5) / n + a)) for i in range(n)]
    k.ring(ring(S / 2), -2, .16, pale); k.cap(ring(S / 2), .16, lin('#4e6a37'))   # клумба
    if k.detail: R = random.Random(2); [box(k.W, (c[0] + r * math.cos(t), c[1] + r * math.sin(t), .24), (.11, .11, .1), flower if R.random() < .75 else lin('#e2a13a'), t, k.L) for r in (S / 2 - .3, S / 2 - .62) for t in (math.tau * i / 34 for i in range(34))]
    lathe(k.W, (*c, 0), [(1.25, .1), (1.15, .35), (.72, 1.0)], n, pale, k.L, True, a, True); fs, pts = k.drum(*c, .55, .95, 4.3, gran, 16 if k.detail else 8); k.cap(pts, 4.3, gran); k.belt(fs, 3.75, 3.95, .04, BRONZE); k.belt(fs, 4.18, 4.3, .06, gran)
    box(k.W, (c[0] + .56 * math.cos(a), c[1] + .56 * math.sin(a), 3.3), (.05, .16, .2), lin('#b98a3a'), a, k.L); person(k, (*c, 4.3), 2.2, a, cap=True, coat=.4, right=((.17, .02, .63), (-.06, .105, .665)), left=((.17, .02, .62), (-.07, .115, .635)))

def shchepkin(k, b):
    c, a, S = frame(k, b); gran = lin('#8f8a85'); fs = block(k, c, a, S, -2, .75, gran); R = random.Random(4)
    if k.detail: [k.ledge(f, t, t + R.uniform(.2, .5), z, z + R.uniform(.1, .22), R.uniform(.012, .03), shade(gran, R.uniform(.85, 1.12))) for f in fs for t in [R.uniform(0, f[7] - .5) for _ in range(9)] for z in [R.uniform(0, .5)]]
    s = (c[0] - math.sin(a) * .62, c[1] + math.cos(a) * .62); lathe(k.B, (*s, 0), [(.34, .7), (.27, .95), (.24, 1.6), (.29, 1.82)], 9, BRONZE, k.near((*c, .5)), True)   # пень, на який спирається рука
    person(k, (c[0] + math.sin(a) * .1, c[1] - math.cos(a) * .1, .75), 2.7, a, coat=.3, hair=1, left=((.19, -.02, .60), (.24, .02, .42)), right=((.16, .05, .63), (.09, .16, .68)), feet=((-.05, .05), (.06, -.02)))

def lady(k, b):
    c, a, S = frame(k, b); gran, dk = lin('#8d8680'), shade(BRONZE, .8); fs, pts = k.drum(*c, S / 2, -2, .22, gran, 12); k.cap(pts, .22, gran); B = person(k, (*c, .22), 1.8, a, dress=True, hat=True, right=((.14, .05, .66), (.11, .13, .78)), left=((.13, .02, .62), (.09, .09, .55)))
    top = B.P(.12, .12, 1.2); B.limb([(.11, .13, .72), (.12, .12, 1.19)], (.008, .008)); n = 8; T = [(top[0] + .62 * math.cos(math.tau * i / n), top[1] + .62 * math.sin(math.tau * i / n), top[2] - .24) for i in range(n)]; m = [(top[0] + .36 * math.cos(math.tau * i / n), top[1] + .36 * math.sin(math.tau * i / n), top[2] - .07) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        for v in ([T[i], T[j], m[j], m[i]], [m[i], m[j], top]): k.B.poly(v, [(0, 0)] * len(v), [B.l(p) for p in v], BRONZE); k.B.poly(v[::-1], [(0, 0)] * len(v), [B.l(p) for p in v], dk)

def merry(k, b):
    c, a, S = frame(k, b); block(k, c, a, S, -2, .2, lin('#8d8a86')); B = person(k, (*c, .2), 1.85, a, coat=.42, hair=1, right=((.15, .06, .66), (.03, .15, .80)), left=((.17, .03, .64), (.2, .15, .66)), feet=((-.06, .04), (.07, -.01)))
    B.limb([(.03, .15, .775), (.025, .13, .865)], (.011, .014)); B.ball(.024, .125, .875, .022)   # мікрофон
    s = B.P(-.24, .04, 0); box(k.B, (s[0], s[1], .2 + .17), (.07, .23, .15), shade(BRONZE, .85), a + math.pi / 2, k.L); box(k.B, (s[0], s[1], .2 + .35), (.015, .07, .02), BRONZE, a + math.pi / 2, k.L)

def raid(k, b):
    """Кам'яний горб, на ньому двоє коней у галопі з вершниками тягнуть гармату"""
    c, a, S = frame(k, b); R = random.Random(7); stone, bro = lin('#9a958d'), lin('#80602f'); u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a)); W = lambda x, y, z=0.: (c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, z); n = 16; base = [W(S * .52 * math.cos(math.tau * i / n) * r, S * .36 * math.sin(math.tau * i / n) * r)[:2] for i, r in ((i, R.uniform(.92, 1.05)) for i in range(n))]; fs = k.ring(base, -2, .95, stone)
    top = [W(0, 0)[:2]] and [(c[0] + (p[0] - c[0]) * .82, c[1] + (p[1] - c[1]) * .82) for p in base]; T = k.top(base); t = []
    for i in range(n): j = (i + 1) % n; t += [((*base[i], .95), (*base[j], .95), (*top[j], 1.2)), ((*base[i], .95), (*top[j], 1.2), (*top[i], 1.2)), ((*top[i], 1.2), (*top[j], 1.2), (*c, 1.28))]
    k.tris(t, T, shade(stone, .95))
    if k.detail:
        for f in fs: [k.ledge(f, t0, min(f[7], t0 + R.uniform(.22, .5)), z, z + R.uniform(.12, .24), R.uniform(.02, .08), shade(stone, R.uniform(.72, 1.15))) for t0 in [R.uniform(0, f[7] * .8) for _ in range(12)] for z in [R.uniform(-.1, .75)]]
    def horse(x, y, s, ph):
        B = Body(k, W(x, y, 1.62), 1.0, a, bro); L = lambda pts, rad: B.limb([(px * s, py * s, pz * s) for px, py, pz in pts], [r * s for r in rad])
        L([(0, -.62, .02), (0, -.35, .06), (0, .1, .02), (0, .45, .06)], (.15, .21, .2, .17)); L([(0, .42, .1), (0, .72, .34), (0, .86, .44)], (.15, .1, .085)); L([(0, .82, .46), (0, 1.08, .34), (0, 1.18, .28)], (.085, .065, .045)); L([(0, -.66, .08), (0, -.95, .1), (0, -1.2, -.02)], (.05, .06, .015))
        for px, q in ((-.1, ((0, .45, 0), (0, .8, -.12), (0, .98 + ph, -.4))), (.1, ((0, .42, 0), (0, .66, -.22), (0, .55 + ph, -.48))), (-.1, ((0, -.55, 0), (0, -.72, -.26), (0, -1.05 - ph, -.42))), (.1, ((0, -.5, 0), (0, -.45, -.3), (0, -.78 - ph, -.5)))): L([(px, y0, z0) for _, y0, z0 in q], (.1, .055, .035))
        L([(0, -.02, .2), (0, .1, .48), (0, .2, .7), (0, .27, .8)], (.1, .13, .08, .05)); B.ball(0, .28 * s, .84 * s, .09 * s, 1.2)   # вершник пригнувся до гриви
        for e in (-1, 1): L([(e * .12, .14, .6), (e * .16, .38, .45), (e * .06, .6, .4)], (.055, .045, .035)); L([(e * .1, 0, .2), (e * .24, .16, .02), (e * .22, .02, -.25)], (.08, .06, .045))
    horse(.75, .42, .82, .0); horse(.35, -.42, .82, .1)
    B = Body(k, W(-1.25, 0, 1.25), 1.0, a, bro); B.limb([(0, -.75, .62), (0, -.2, .52), (0, .35, .40)], (.055, .1, .13)); B.limb([(0, .3, .35), (0, .95, .2)], (.07, .05)); B.limb([(-.42, 0, .36), (.42, 0, .36)], (.05, .05))
    for x in (-.42, .42):
        m = 14 if k.detail else 7
        for i in range(m): p, q = [(x, .37 * math.cos(math.tau * e / m), .37 + .37 * math.sin(math.tau * e / m)) for e in (i, i + 1)]; B.limb([p, q], (.035, .035)); (i % 2 == 0) and k.detail and B.limb([(x, 0, .37), p], (.022, .018))
    q = [B.P(x, .12, z) for x, z in ((-.36, .42), (.36, .42), (.3, .9), (-.3, .9))]; [k.W.poly(e, [(0, 0)] * 4, [B.l(p) for p in e], bro) for e in (q, q[::-1])]

KINDS = dict(kharytonenko=kharytonenko, shevchenko=shevchenko, kozhedub=kozhedub, shchepkin=shchepkin, lady=lady, merry=merry, raid=raid)
