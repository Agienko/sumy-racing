"""Старі різниці, колишній готель на Соборній, синагога, ЦУМ, кінотеатр «Космос», цегляний замок у парку «Казка».
Плани з OpenStreetMap, вигляд за фото з Wikimedia Commons і Google Maps (переглянуто в браузері, CREDITS.md). Висоти й кроки вікон оцінено на око, задні фасади спрощено."""
import math, random
from geo import lin
from parts import at, bay, clean, face, halo, hip, meshroof, pane, plinth, rail, shade, slab, spread, steps, teeth, turn
from estates import arc, balcony, crown, quoins
from heritage import plain
from props import box, lathe

def crest(k, f, t0, t1, z, h, iron):
    """Ковані завитки аркою між тумбами"""
    if not k.detail: return
    P = at(f); w = t1 - t0; n = 12; Z = lambda e: z + h * (.45 + .55 * math.sin(math.pi * e)); l = k.near(P(t0 + w / 2, 0, z - 1))
    def bar(a, b, r=.03):
        L = math.dist(a, b); s = ((b[1] - a[1]) / L * r, -(b[0] - a[0]) / L * r); q = [(a[0] - s[0], a[1] - s[1]), (b[0] - s[0], b[1] - s[1]), (b[0] + s[0], b[1] + s[1]), (a[0] + s[0], a[1] + s[1])]; v = [P(x, .02, y) for x, y in q]; L4 = [l(p) for p in v]; k.W.poly(v, [(0, 0)] * 4, L4, iron); k.W.poly(v[::-1], [(0, 0)] * 4, L4, iron)
    for i in range(n):
        a, b = i / n, (i + 1) / n; bar((t0 + w * a, Z(a)), (t0 + w * b, Z(b))); bar((t0 + w * a, z + .12), (t0 + w * b, z + .12)); m = (a + b) / 2; c, r = (t0 + w * m, (Z(m) + z + .12) / 2), min(w / n, Z(m) - z - .12) * .42
        for j in range(8): u, v = math.tau * j / 8, math.tau * (j + 1) / 8; bar((c[0] + r * math.cos(u), c[1] + r * math.sin(u)), (c[0] + r * math.cos(v), c[1] + r * math.sin(v)), .022)

# ---------- старі різниці ----------
def rows(k, b):
    """Довгий одноповерховий ряд: спарені арки між білими лопатками, зелена черепиця, ліхтарі на гребені"""
    peach, white, stone, green, old, grey, red = lin('#e0ab86'), lin('#efe9dc'), lin('#6d625a'), lin('#2f7a5f'), lin('#a9785f'), lin('#b9b2a4'), lin('#7d2a2c'); ring = clean(b['pts'][0]); H = 4.4; k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, peach); f = face(fs, (-67.3, 488), (-115.1, 414.8)); L = f[7]
    k.belt(fs, 0, .6, .12, stone); k.belt(fs, H - .3, H, .28, white); meshroof(k, b, ring, H, .85, green)
    def pair(q, t, i):
        for s in (-.82, .82): k.window(q, t + s, 1.05, .95, 2.15, True, (3, 2), white, deep=.09); halo(k, q, t + s, 2.72, .52, .86, .16, (white,), 8); k.ledge(q, t + s - .4, t + s + .4, 1.12, 1.6, .13, red) if (i + int(s > 0)) % 3 == 0 and k.detail else None
    n = 16; s = L / n; gate = (7, 8)
    for i in range(n + 1): k.ledge(f, max(0, s * i - .28), min(L, s * i + .28), .6, H - .3, .14, white)
    for i in range(n):
        t = s * (i + .5)
        if i in gate: continue
        if i in (3, 12): k.window(f, t, .1, 1.5, 2.9, True, (1, 3), white, deep=.09); steps(k, f, t, 2.0, .1, 2, stone); halo(k, f, t, 2.25, .8, 1.15, .16, (white,), 8)
        else: pair(f, t, i)
    # середина: старий цегляний відтинок з аттиком і брамою
    g = bay(k, f, s * 7 - .2, s * 9 + .2, .85, -3, H + 1.0, grey, stone); w = g[7]; k.belt([g], 0, .6, .1, stone); k.belt([g], H + .6, H + 1.05, .3, white); k.belt([g], H - .5, H - .3, .12, white); teeth(k, g, .2, w - .2, H + .3, H + .6, .2, .5, .22, white); slab(k, g, [(w / 2 - 2, H + 1.0), (w / 2 + 2, H + 1.0), (w / 2 + 1.3, H + 1.8), (w / 2 - 1.3, H + 1.8)], -.4, .1, grey)
    k.window(g, w / 2, .1, 2.6, 3.4, True, (0, 3), white, deep=.09); halo(k, g, w / 2, 2.2, 1.45, 1.95, .2, (old, white), 11); [k.window(g, t, 1.1, 1.2, 2.3, True, (3, 2), white, deep=.09) for t in (1.7, w - 1.7)]
    for q in fs:
        if q is f or q[7] < 3: continue
        for i, t in enumerate(spread(q[7], 5.4, 1.4)): pair(q, t, i)
    # вентиляційні ліхтарі над покрівлею
    P = at(f); A = turn(f); m = b['roofMesh']; V = [m['v'][i:i + 3] for i in range(0, len(m['v']), 3)]
    def roofz(x, y):
        for i in range(0, len(m['i']), 3):
            p, q, r = (V[j] for j in m['i'][i:i + 3]); d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1])
            if abs(d) > 1e-6: e = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d; g = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d
            if abs(d) > 1e-6 and min(e, g, 1 - e - g) > -.01: return H + .85 * (e * p[2] + g * q[2] + (1 - e - g) * r[2])
        return H
    for t in (L * .16, L * .36, L * .7, L * .88):
        c = max((P(t, -d, 0)[:2] for d in (4, 5, 6, 7, 8)), key=lambda c: roofz(*c)); top = roofz(*c); h = top + .55; R = lambda x, y: (c[0] + math.cos(A) * x - math.sin(A) * y, c[1] + math.sin(A) * x + math.cos(A) * y); box(k.W, (*c, top - .35), (1.5, 1.1, .95), white, A, k.L); T = k.top([R(-2, -1.6), R(2, -1.6), R(2, 1.6), R(-2, 1.6)])
        for sg in (-1, 1): v = [(*R(-1.8, sg * 1.45), h - .1), (*R(1.8, sg * 1.45), h - .1), (*R(1.8, 0), h + .95), (*R(-1.8, 0), h + .95)]; k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], T, green)
        for x in (-1.5, 1.5): v = [(*R(x, -1.1), h), (*R(x, 1.1), h), (*R(x, 0), h + .8)]; l = k.near(v[0]); e = [l(p) for p in v]; k.W.poly(v if x > 0 else v[::-1], [(0, 0)] * 3, e, white)
        if k.detail: [box(k.W, (*R(x, sg * 1.12), top + j * .22 - .4), (1.2, .03, .06), shade(white, .6), A, k.L) for sg in (-1, 1) for x in (0,) for j in range(4)]

# ---------- колишній готель, Соборна 44 ----------
def oldhotel(k, b):
    """Чотири пілони вище даху з кованими завитками між ними, вітрини внизу, рівні ряди вікон над ними"""
    wall, white, stone, brick, metal, iron, shop = lin('#dcd8cd'), lin('#eeebe2'), lin('#77706a'), lin('#a56a4c'), lin('#7c7c7b'), lin('#3a3a3c'), lin('#b8a88e'); ring = clean(b['pts'][0]); H, M = 12.6, 4.2
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, wall); f = face(fs, (-27, 192.3), (-7.8, 220.3)); L = f[7]; k.cap(ring, H - .3, metal); k.belt(fs, 0, .6, .1, stone); X = [.75, L * .27, L * .735, L - .75]
    k.belt([q for q in fs if q is not f], H - .4, H + .05, .3, white)
    for i, x in enumerate(X):   # пілони
        g = bay(k, f, x - .7, x + .7, .7, -3, H + 1.6, white, metal); k.belt([g], 0, .8, .1, stone); k.belt([g], H + 1.25, H + 1.65, .16, white)
        if k.detail: k.ledge(g, .35, 1.05, M + .6, H + .8, .06, wall)
    segs = [(X[0] + .7, X[1] - .7), (X[1] + .7, X[2] - .7), (X[2] + .7, X[3] - .7)]
    for i, (t0, t1) in enumerate(segs):
        crown(k, f, t0, t1, H + .1, white, .75); k.ledge(f, t0, t1, M - .35, M + .1, .3, white); n = (3, 7, 3)[i]; s = (t1 - t0) / n
        if i == 1:
            rail(k, f, t0, t1, H + .1, .6, white, -.2, s); [k.ledge(f, t0 + s * j - .2, t0 + s * j + .2, H + .1, H + .95, .02, white, -.4) for j in range(1, n)]
            k.ledge(f, t0 + .5, t1 - .5, H - 1.6, H - 1.45, .1, white)
        else: k.ledge(f, t0, t1, H + .1, H + .4, .1, white, -.4); crest(k, f, t0, t1, H + .4, 1.0, iron)
        for j in range(n):
            t = t0 + s * (j + .5)
            for z in (M + 1.1, M + 4.55): k.window(f, t, z, 1.35, 2.1, False, ((j + i) % 4, 0), white, deep=.09); k.ledge(f, t - .8, t + .8, z - .85, z - .3, .06, white) if k.detail else None
            door = (i, j) in ((0, 1), (1, 2), (1, 5), (2, 1)); pane(k, f, t - s * .4, t + s * .4, .1 if door else .75, 3.2, .06, 1 if door else j % 4, 3 if door else 2); k.ledge(f, t - s * .44, t + s * .44, 3.2, 3.75, .18, shop if (i + j) % 2 else stone)
            [k.ledge(f, t + x * s * .42 - .07, t + x * s * .42 + .07, 0, 3.2, .16, white) for x in (-1, 1)]
    m = (segs[0][0] + segs[0][1]) / 2; k.ledge(f, m - 2.2, m + 2.2, 3.3, 3.55, 1.5, lin('#8b3a34'))
    for q in fs:
        if q is f: continue
        for i, t in enumerate(spread(q[7], 3.2, 1.2)):
            for z in (1.0, M + 1.1, M + 4.55): k.window(q, t, z, 1.25, 1.9, False, (i % 4, 0), white, deep=.09)
    if k.detail: k.glow += [(*at(f)(t, 1.6, 0)[:2], 3.0) for t in (L * .13, L * .5, L * .87)]

# ---------- синагога ----------
def synagogue(k, b):
    blue, white, stone, roof, deep = lin('#87a5cb'), lin('#f1f0ec'), lin('#9a8b76'), lin('#4d6da6'), lin('#6c8dba'); ring = clean(b['pts'][0]); H, M = 8.2, 4.1
    k.ring(ring, -3, 0, stone); lo = k.ring(ring, 0, H, blue); f = face(lo, (-25.9, 588.3), (-18.5, 599.8)); L = f[7]; hip(k, ring, H, 1.9, 5.2, roof)
    k.belt(lo, 0, .95, .12, stone); k.cornice(lo, H, white, .8); k.belt(lo, H - 1.15, H - .95, .08, white); k.belt(lo, M + .1, M + .2, .05, deep)
    for q in lo:
        if q is f: continue
        k.ledge(q, .05, q[7] - .05, .95, H - 1.15, .03, white)   # бічні стіни білі
        for i, t in enumerate(spread(q[7], 3.6, 1.3)):
            for z in (1.5, M + .95): k.window(q, t, z, 1.0, 2.0, z > 3, (i % 4, 1), white, deep=.1)
    for t, s in ((0, 1), (L, -1)): quoins(k, f, t, 1.0, H - 1.0, white, s)
    ts = [L * (.13 + .185 * i) for i in range(5)]
    for i, t in enumerate(ts):
        for z in (1.5, M + .95): k.window(f, t, z, 1.0, 2.05, False, (i % 4, 1), white, deep=.09)
    for i in range(4): t = (ts[i] + ts[i + 1]) / 2; k.ledge(f, t - .27, t + .27, 1.45, H - .95, .18, white); k.ledge(f, t - .4, t + .4, .95, 1.5, .26, white); k.ledge(f, t - .38, t + .38, H - 1.2, H - .95, .26, white)
    # слухове вікно-башточка й зірка Давида на ньому
    c = at(f)(L / 2, -1.7, 0)[:2]; A = turn(f); box(k.W, (*c, H + 1.25), (1.25, 1.0, 1.35), blue, A, k.L); P = lambda x, y: (c[0] + math.cos(A) * x + math.sin(A) * y, c[1] + math.sin(A) * x - math.cos(A) * y); T = k.top([P(-1.5, -1.3), P(1.5, -1.3), P(1.5, 1.3), P(-1.5, 1.3)]); q = [(*P(x, y), H + 2.55) for x, y in ((-1.55, 1.3), (1.55, 1.3), (1.55, -1.3), (-1.55, -1.3))]; k.tris([(q[i], q[(i + 1) % 4], (*c, H + 3.6)) for i in range(4)], T, roof)
    box(k.W, (*c, H + 2.5), (1.4, 1.15, .1), white, A, k.L); g = k.wall(P(-.9, 1.02), P(.9, 1.02), H + .5, H + 2.3, white); r = .62; pts = lambda a: [(.9 + r * math.cos(a + math.tau * i / 3), H + 1.45 + r * math.sin(a + math.tau * i / 3)) for i in range(3)]
    if k.detail:
        l = k.near((*P(0, 1.02), H + 1.4)); Q = at(g)
        for a, d in ((math.pi / 2, .05), (-math.pi / 2, .06)):
            v = pts(a)
            for x, y in zip(v, v[1:] + v[:1]): D = math.dist(x, y); o = ((y[1] - x[1]) / D * .045, -(y[0] - x[0]) / D * .045); e = [Q(p[0] + s * o[0], d, p[1] + s * o[1]) for p, s in ((x, -1), (y, -1), (y, 1), (x, 1))]; k.W.poly(e, [(0, 0)] * 4, [l(p) for p in e], lin('#2f55a0'), (*g[6], 0)); k.W.poly(e[::-1], [(0, 0)] * 4, [l(p) for p in e], lin('#2f55a0'), (*g[6], 0))
    d = lo[(lo.index(f) - 1) % len(lo)]; t = d[7] - 3.2; k.window(d, t, .1, 1.4, 2.7, True, (0, 3), white, deep=.18); steps(k, d, t, 2.0, .1, 4, stone); k.ledge(d, t - 1.2, t + 1.2, 3.1, 3.25, 1.2, roof)
    if k.detail: k.glow.append((*at(d)(t, 1.3, 0)[:2], 2.8))

# ---------- ЦУМ ----------
def tsum(k, b):
    """Великий ордер на три поверхи: пілястри, між ними скло на всю ширину, глухий пояс і широкий карниз"""
    cream, white, gran, metal, dark = lin('#e6d5a6'), lin('#eee3c4'), lin('#6e635b'), lin('#7f8180'), lin('#4c4a46'); ring = clean(b['pts'][0], .3); H = 14.2; zs = ((.35, 3.4), (5.0, 3.5), (9.1, 2.3))
    k.ring(ring, -3, 0, gran); fs = k.ring(ring, 0, H, cream); k.cap(ring, H - .2, metal); k.belt(fs, 0, .45, .1, gran); k.belt(fs, H - 1.0, H - .8, .12, white); R = random.Random(5)
    for d, a, c in ((.35, -.75, -.5), (.75, -.5, -.18), (.95, -.18, .08)): k.belt(fs, H + a, H + c, d, white)
    for f in fs:
        L = f[7]
        if L < 1.6: continue
        if L < 3.6:   # вузькі простінки на рогах: по віконцю на поверх
            for z in (1.2, 5.4, 9.3): k.window(f, L / 2, z, .8, 1.6, False, (R.randrange(4), 0), white, deep=.1)
            continue
        n = max(1, round(L / 4.1)); s = L / n
        for i in range(n + 1): t = min(L - .5, max(.5, s * i)); k.ledge(f, t - .5, t + .5, .45, H - 1.0, .4, cream); k.ledge(f, t - .62, t + .62, H - 1.45, H - 1.0, .5, white); k.ledge(f, t - .6, t + .6, .0, .7, .48, gran)
        for i in range(n):
            t0, t1 = s * i + .62, s * (i + 1) - .62; m = (t0 + t1) / 2; door = n > 2 and i in (n // 2, 0 if n > 6 else -1)
            for j, (z, h) in enumerate(zs):
                c = R.randrange(4)
                for q in (0, 1): a = t0 + (t1 - t0) * q / 2 + .04; pane(k, f, a, a + (t1 - t0) / 2 - .08, .1 if j == 0 and door else z, z + h, .06, (1 if door else c) if j == 0 else (c + q) % 4, 3 if j == 0 and door else 2)
                if k.detail: k.ledge(f, m - .05, m + .05, z, z + h, .12, white); k.ledge(f, t0, t1, z + h * .68, z + h * .68 + .08, .12, white); k.ledge(f, t0 - .02, t1 + .02, z + h, z + h + .16, .14, white)
            k.ledge(f, t0, t1, 3.85, 4.15, .7 if door else .16, dark if door else white)
            if door and k.detail: k.glow.append((*at(f)(m, 1.4, 0)[:2], 3.2))

# ---------- кінотеатр «Космос» ----------
def cosmos(k, b):
    import sights
    sights.GLYPH.setdefault('О', [((.04, .15), (.04, .85)), ((.04, .85), (.2, 1)), ((.2, 1), (.45, 1)), ((.45, 1), (.61, .85)), ((.61, .85), (.61, .15)), ((.61, .15), (.45, 0)), ((.45, 0), (.2, 0)), ((.2, 0), (.04, .15))]); sights.GLYPH.setdefault('С', [((.6, .85), (.45, 1)), ((.45, 1), (.2, 1)), ((.2, 1), (.04, .85)), ((.04, .85), (.04, .15)), ((.04, .15), (.2, 0)), ((.2, 0), (.45, 0)), ((.45, 0), (.6, .15))])
    wall, white, stone, green, neon, iron = lin('#e9e2b4'), lin('#f4f1e2'), lin('#8b8780'), lin('#3f7a68'), lin('#e9eef0'), lin('#9aa0a2'); ring = clean(b['pts'][0]); H, T = 8.4, 12.2
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, wall); f = face(fs, (-418.5, -62.2), (-407.2, -49.1)); L = f[7]; c = L / 2; P = at(f); D = max(-((p[0] - f[0][0]) * f[6][0] + (p[1] - f[0][1]) * f[6][1]) for p in ring)
    k.belt(fs, 0, .55, .1, stone); others = [q for q in fs if q is not f]; k.belt(others, H - .3, H, .4, white)
    V = lambda x, d, z: P(x, d, z); TT = k.top([V(-.7, .6, 0)[:2], V(L + .7, .6, 0)[:2], V(L + .7, -D - .4, 0)[:2], V(-.7, -D - .4, 0)[:2]])
    for v in ([V(L + .7, .55, H - .25), V(L + .7, -D - .4, H - .25), V(c, -D - .4, T), V(c, .55, T)], [V(-.7, -D - .4, H - .25), V(-.7, .55, H - .25), V(c, .55, T), V(c, -D - .4, T)]): k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], TT, green)
    slab(k, f, [(0, H - .05), (L, H - .05), (c, T - .25)], -.3, .02, wall); slab(k, f, [(0, H - .05), (L, H - .05), (c, T - .25)], -D, -D + .3, wall)
    for s in (-1, 1): e = [(c + s * (c + .7), H - .62), (c + s * (c + .7), H - .22), (c, T + .02), (c, T - .42)]; slab(k, f, e if s > 0 else e[::-1], 0, .5, white)
    if k.detail:   # дощечки обшивки
        for i in range(24):
            z = .8 + i * .45
            half = c if z < H else c * (T - .4 - z) / (T - H); 
            if half > .6 and not 3.2 < z < 4.0: k.ledge(f, c - half, c + half, z, z + .035, .03, shade(wall, .86)) if z < H else slab(k, f, [(c - half, z), (c + half, z), (c + half, z + .035), (c - half, z + .035)], 0, .04, shade(wall, .86))
    for t in (.35, L - .35): k.ledge(f, t - .35, t + .35, .55, H - .4, .1, white)
    # другий поверх: великий вітраж посередині
    for i in range(5): t = c - 3.6 + 1.8 * i; pane(k, f, t - .82, t + .82, 4.9, 7.6, .07, i % 4, 2); k.ledge(f, t - .95, t - .82, 4.8, 7.7, .14, white); k.ledge(f, t + .82, t + .95, 4.8, 7.7, .14, white)
    k.ledge(f, c - 4.6, c + 4.6, 7.6, 7.85, .2, white); k.ledge(f, c - 4.6, c + 4.6, 4.65, 4.9, .2, white); [k.window(f, t, 5.0, .9, 1.9, False, (1, 1), white, deep=.09) for t in (1.9, L - 1.9)]
    # ґанок під дашком із «бурульками»
    k.ledge(f, .8, L - .8, 3.55, 3.95, 2.4, white); k.ledge(f, .7, L - .7, 3.95, 4.08, 2.5, green)
    for i in range(int((L - 1.6) / .5) if k.detail else 0): x = .95 + i * .5; h = .28 + .16 * (i % 3); box(k.W, (*P(x, 2.38, 0)[:2], 3.55 - h / 2), (.07, .02, h / 2), white, turn(f), k.L)
    k.ledge(f, 1.0, L - 1.0, -3, .12, 2.6, stone); steps(k, f, L - 4, 5, .1, 2, stone)
    for i in range(5): t = c - 2.8 + 1.4 * i; pane(k, f, t - .62, t + .62, .15, 2.9, .07, 1, 3); k.ledge(f, t - .74, t - .62, .12, 3.0, .14, white)
    k.ledge(f, c + 3.42, c + 3.54, .12, 3.0, .14, white); [k.window(f, t, 1.0, 1.3, 1.9, False, (2, 2), white, deep=.09) for t in (2.2, 4.4, L - 4.4, L - 2.2) if abs(t - c) > 3.8]
    for t in [1.4 + i * (L - 2.8) / 5 for i in range(6)]: box(k.W, (*P(t, 2.25, 0)[:2], .62), (.03, .03, .5), iron, 0, k.L) if t < L - 6 or t > L - 2 else None
    for z in (.65, 1.1): k.ledge(f, 1.4, L - 6.5, z, z + .05, 2.28, iron, 2.23)
    g = k.wall(P(2, 1.9, 0)[:2], P(L - 2, 1.9, 0)[:2], 4.1, 5.9, iron) if False else f; sights.sign(k, (P(0, 1.9, 0)[:2], P(L, 1.9, 0)[:2], *f[2:]), c, 4.25, 1.35, 'КОСМОС', neon)
    for q in others:
        if q[7] > 5: [k.window(q, t, z, 1.1, 1.8, False, (i % 4, 1), white, deep=.09) for i, t in enumerate(spread(q[7], 4.6, 1.5)) for z in (1.3, 5.0)]
    if k.detail: k.glow += [(*P(t, 1.5, 0)[:2], 3.2) for t in (c - 3, c + 3)]

# ---------- «Чугунка», цегляний замок у парку «Казка» ----------
def castle(k, b):
    """Кругла руїна з арками, шестикутна альтанка-башта всередині, кутові вежі під гонтовими шатрами з флюгерами"""
    brick, lite, deep, shingle, gold, iron, wood = lin('#a34c3b'), lin('#c07a5c'), lin('#74352b'), lin('#8b949b'), lin('#cfa648'), lin('#3a3330'), lin('#5d4433'); ring = clean(b['pts'][0], .25); H = 4.6; R = random.Random(3); k.ring(ring, -3, 0, deep); fs = k.ring(ring, 0, H, brick); k.cap(ring, H - .35, lite)
    k.belt(fs, 0, .35, .1, deep); k.belt(fs, 2.9, 3.05, .06, lite); k.belt(fs, H - .3, H - .1, .16, deep)
    for i, f in enumerate(fs):   # щербатий верх і арки
        L = f[7]; n = max(1, round(L / .7)); s = L / n
        for j in range(n): h = R.choice((0, .2, .35, .55)); h and box(k.W, (*at(f)(s * (j + .5), -.16, 0)[:2], H + h / 2 - .05), (s / 2, .18, h / 2 + .05), brick if j % 2 else lite, turn(f), k.L)
        if L > 2.4: k.window(f, L / 2, .1, min(1.5, L * .45), 2.7, True, (3, 2), deep, deep=.09); halo(k, f, L / 2, .1 + 2.7 - min(1.5, L * .45) / 2, min(1.5, L * .45) / 2 + .1, min(1.5, L * .45) / 2 + .45, .24, (lite, deep), 9)
        if k.detail:   # випалені й світлі цеглини
            for _ in range(int(L * 5)): t, z = R.uniform(.1, L - .4), .4 + int(R.uniform(0, 28)) * .14; k.ledge(f, t, t + .27, z, z + .08, .025, R.choice((lite, deep, shade(brick, 1.15))))
    def vane(x, y, z, a):
        lathe(k.W, (x, y, 0), [(.09, z - .1), (.12, z + .1), (.04, z + .25), (.03, z + 1.3), (.005, z + 1.45)], 6, gold, k.L, False)
        if k.detail: l = k.near((x, y, z - 1)); q = [(x + math.cos(a) * t, y + math.sin(a) * t, z + h) for t, h in ((.05, .75), (.75, .7), (.55, .95), (.75, 1.2), (.05, 1.15))]; k.W.poly(q, [(0, 0)] * 5, [l(p) for p in q], shingle); k.W.poly(q[::-1], [(0, 0)] * 5, [l(p) for p in q], shingle)
    def spire(pts, z, h, a):
        c = [sum(p[i] for p in pts) / len(pts) for i in (0, 1)]; o = [(c[0] + (p[0] - c[0]) * 1.28, c[1] + (p[1] - c[1]) * 1.28) for p in pts]; T = k.top(o); m = [(c[0] + (p[0] - c[0]) * .8, c[1] + (p[1] - c[1]) * .8) for p in pts]; n = len(pts); t = []
        for i in range(n): j = (i + 1) % n; A, B, C, D = (*o[i], z - .1), (*o[j], z - .1), (*m[j], z + h * .28), (*m[i], z + h * .28); t += [(A, B, C), (A, C, D), (D, C, (*c, z + h))]
        k.tris(t, T, shingle); vane(*c, z + h, a)
    A0 = .45
    def turret(x, y, w, z1, h, a=A0, z0=-3.):
        u = lambda p, q: (x + math.cos(a) * p - math.sin(a) * q, y + math.sin(a) * p + math.cos(a) * q); r = w / 2; q = [u(-r, -r), u(r, -r), u(r, r), u(-r, r)]; ws = k.ring(q, z0, z1, brick); k.belt(ws, z1 - .75, z1 - .55, .1, lite); k.belt(ws, z1 - .25, z1, .2, deep); k.belt(ws, H + .3, H + .5, .08, deep)
        for f in ws: k.window(f, w / 2, z1 - 2.3, .42, 1.15, True, (3, 2), deep, deep=.09); teeth(k, f, .05, w - .05, z1 - .5, z1 - .25, .12, .3, .14, lite)
        spire(q, z1, h, a + .8)
    x0, x1, y0, y1 = [e(p[i] for p in ring) for i in (0, 1) for e in (min, max)]; T4 = [((631.6, 971.6), 1.9, 8.8, 4.4), ((629.6, 979.8), 1.7, 7.6, 3.4), ((618.6, 968.6), 1.8, 8.0, 3.6), ((617.2, 977.2), 1.6, 7.0, 3.2), ((609.2, 977.4), 1.5, 6.4, 2.8)]
    for (x, y), w, z1, h in T4: turret(x, y, w, z1, h)
    # альтанка-башта: шість арок наскрізь
    c = (624.6, 973.6); r = 3.1; hx = [(c[0] + r * math.cos(math.tau * i / 6 + .2), c[1] + r * math.sin(math.tau * i / 6 + .2)) for i in range(6)]; ws = k.ring(hx, H - .4, 6.6, brick); k.belt(ws, 6.35, 6.65, .16, lite); k.cap(hx, 6.6, lite); top = 9.6
    for i, p in enumerate(hx):
        q = hx[(i + 1) % 6]; L = math.dist(p, q); f = k.wall(p, q, top - .02, top + .7, brick); w = L - .9; sp = top - w / 2 * .9
        slab(k, f, [(0, 6.6), (.45, 6.6), (.45, sp)] + [(L / 2 - w / 2 * math.cos(math.pi * j / 10), sp + w / 2 * .9 * math.sin(math.pi * j / 10)) for j in range(1, 10)] + [(L - .45, sp), (L - .45, 6.6), (L, 6.6), (L, top), (0, top)], -.32, .0, brick); halo(k, f, L / 2, sp, w / 2, w / 2 + .22, .05, (lite, deep), 9); k.belt([f], top + .5, top + .75, .2, deep); k.ledge(f, .45, L - .45, 7.3, 7.42, .02, wood, -.12)
    spire(hx, top + .7, 3.6, .4)
    # гвинтові сходи з ґраткою біля малої вежі
    s = (612.2, 973.2); lathe(k.W, (*s, 0), [(.1, -1.5), (.1, H + 1.6)], 8, iron, k.L, True)
    for i in range(22 if k.detail else 11): a = math.tau * i / 13 * (1 if k.detail else 2); z = (H + .2) * i / (22 if k.detail else 11); box(k.W, (s[0] + .62 * math.cos(a), s[1] + .62 * math.sin(a), z), (.58, .17, .03), iron, a, k.L); k.detail and box(k.W, (s[0] + 1.18 * math.cos(a), s[1] + 1.18 * math.sin(a), z + .48), (.02, .02, .5), iron, a, k.L)

KINDS = dict(rows=rows, oldhotel=oldhotel, synagogue=synagogue, tsum=tsum, cosmos=cosmos, castle=castle)
