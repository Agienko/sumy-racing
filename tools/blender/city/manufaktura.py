"""ТРЦ «Мануфактура» за Харківським мостом. План і частини з OpenStreetMap, вигляд за фото гравця (Google Street View) і знімками з відкритих сторінок, лише для звіряння.
Розміри оцінено на око; двір, південний і східний фасади вигадано. Чужих вивісок немає, рекламні щити без написів."""
import math, random
from geo import lin
from props import box, lathe, tube, TAU

CORNERS = [(412.3, -176.2), (383.7, -202.3), (351.6, -284.2), (328.5, -343.9), (339.9, -394.9), (372.9, -409.0), (390.1, -367.8), (379.4, -363.0), (389.0, -340.5), (415.8, -351.7), (434.4, -304.7), (470.7, -212.5)]   # контур без зайвих точок, проти годинникової стрілки
H, SLAB, TIP, OVER = 9.6, .85, 14.0, 1.2   # верх стіни, товщина козирка, низ козирка на носі, виліт даху
HOLE, HOLE_R, MAST = (397.4, -179.2), 5.0, (398.4, -178.6)
ART = [('#c8202c', '#f3efe6', 0), ('#e9e6de', '#6a2f7d', 1), ('#2f8a4a', '#f1efe4', 2), ('#1f3f80', '#e8e6df', 3), ('#d9307e', '#f6e7ee', 1), ('#23211f', '#d7a23b', 0), ('#e07b28', '#fbf3e2', 3), ('#5b2a75', '#efe7f3', 2), ('#e4ded0', '#b3362c', 3), ('#1c5c70', '#f0ead8', 1)]

def build(k, b):
    import sights   # літери спільні з універмагом
    cream, joint, brown, wood, white, soffit, orange, dark, steel, roofc, frame = map(lin, ('#e9dfc4', '#b9ae93', '#4b2b25', '#6b4a38', '#eeeee9', '#c3b49c', '#d4552a', '#292421', '#a9acab', '#8b8984', '#40291f'))
    k.split = True; k.den = 3.0 if k.detail else k.den; R = random.Random(11); part = {p['id']: p['pts'] for p in b['parts']}; C = CORNERS
    k.ring(C, -3, 0, lin('#7d7a73')); fs = k.ring(C, 0, H, cream); cham, w1, w2, s1, s2, y1, y2, y3, y4, e1, e2, ne = fs
    P = lambda f, t, d, z: (f[0][0] + f[5][0] * t + f[6][0] * d, f[0][1] + f[5][1] * t + f[6][1] * d, z)
    lift = lambda d: d if k.detail else d + .16   # здалеку деталі мають відстояти далі від стіни, інакше миготять
    def flat(f, t0, t1, z0, z1, d, col, g=None):
        q = [(t0, z0), (t1, z0), (t1, z1), (t0, z1)]; (g or k.W).poly([P(f, t, lift(d), z) for t, z in q], [(t / 4, z / 4) for t, z in q], [k.on(f, P(f, t, 0, z)) for t, z in q], col, (*f[6], 0))
    def pane(f, t0, t1, z0, z1, d, cell, row=2):
        e = .012; u0, u1, v0, v1 = cell / 4 + e, (cell + 1) / 4 - e, 1 - (row + 1) / 4 + e, 1 - row / 4 - e; q = [(t0, z0, u0, v0), (t1, z0, u1, v0), (t1, z1, u1, v1), (t0, z1, u0, v1)]
        k.G.poly([P(f, t, lift(d), z) for t, z, _, _ in q], [(u, v) for _, _, u, v in q], [k.on(f, P(f, t, 0, z)) for t, z, _, _ in q], (1, 1, 1), (*f[6], 0))
    def glazing(f, t0, t1, z0, z1, d, n, m, lit, row=2, gap=.07):
        w, h = (t1 - t0) / n, (z1 - z0) / m
        for i in range(n):
            for j in range(m): pane(f, t0 + w * i + gap, t0 + w * (i + 1) - gap, z0 + h * j + gap, z0 + h * (j + 1) - gap, d, lit(i, j), row)
    def poster(f, t, z, w, h, n, rim=steel):
        """Рекламне полотно в рамі: вигадане, без написів і чужих знаків"""
        bg, fg, kind = ART[n % len(ART)]; bg, fg = lin(bg), lin(fg); k.ledge(f, t - w / 2, t + w / 2, z, z + h, lift(.12), rim); w, h = w - .24, h - .24; x, y = t - w / 2, z + .12; flat(f, x, x + w, y, y + h, .15, bg)
        if not k.detail: return
        if kind == 0: flat(f, x + w * .14, x + w * .86, y + h * .42, y + h * .62, .18, fg); flat(f, x + w * .3, x + w * .7, y + h * .26, y + h * .32, .18, fg)
        elif kind == 1:
            q = [(t + w * .3 * math.cos(TAU * i / 14), y + h * .56 + w * .3 * math.sin(TAU * i / 14)) for i in range(14)]; k.W.poly([P(f, a, .18, c) for a, c in q], [(0, 0)] * 14, [k.on(f, P(f, a, 0, c)) for a, c in q], fg, (*f[6], 0)); flat(f, x + w * .2, x + w * .8, y + h * .1, y + h * .17, .18, fg)
        elif kind == 2:
            for i, j in ((0, 0), (1, 1), (0, 1)): flat(f, x + w * (.2 + .32 * i), x + w * (.48 + .32 * i), y + h * (.25 + .28 * j), y + h * (.5 + .28 * j), .18, fg)
        else: flat(f, x, x + w, y, y + h * .24, .18, fg); flat(f, x + w * .12, x + w * .62, y + h * .66, y + h * .74, .18, fg); flat(f, x + w * .12, x + w * .5, y + h * .54, y + h * .6, .18, fg)
    def tiles(f, t0=0, t1=None, z0=.4, z1=H):
        """Шви між плитами облицювання"""
        if not k.detail: return
        t1 = t1 or f[7]; n = max(1, round((t1 - t0) / 2.4)); m = max(1, round((z1 - z0) / 1.15))
        for i in range(1, n): t = t0 + (t1 - t0) * i / n; flat(f, t - .025, t + .025, z0, z1, .03, joint)
        for j in range(1, m): z = z0 + (z1 - z0) * j / m; flat(f, t0, t1, z - .025, z + .025, .034, joint)

    # ---------- козирок: похила площина від даху до носа, крізь круглий отвір проходить щогла ----------
    def cross(p, u, q, v): t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0]); return (p[0] + u[0] * t, p[1] + u[1] * t)
    LA, TB = ne[7] - 18.0, 15.0; tip = cross(P(ne, 0, OVER, 0)[:2], ne[5], P(w1, 0, OVER, 0)[:2], w1[5]); A, B = P(ne, LA, OVER, 0)[:2], P(w1, TB, OVER, 0)[:2]
    e = ((B[0] - A[0]) / math.dist(A, B), (B[1] - A[1]) / math.dist(A, B)); far = lambda p: abs((p[0] - A[0]) * e[1] - (p[1] - A[1]) * e[0]); low = lambda p: H + (TIP - H) * far(p) / far(tip)
    n = 24; hole = [(HOLE[0] + HOLE_R * math.cos(TAU * i / n), HOLE[1] + HOLE_R * math.sin(TAU * i / n)) for i in range(n)]; V = [A, tip, B] + hole; tr = k.tess([[(*p, 0) for p in (A, tip, B)], [(*p, 0) for p in hole]])
    ccw = lambda t: t if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0 else (t[0], t[2], t[1])
    top = k.top([A, tip, B], k.den * .7); k.tris([tuple((*V[i], low(V[i]) + SLAB) for i in t) for t in tr], top, roofc)
    und = k.top([A, tip, B], k.den * .7); down = [ccw(tuple((*V[i], low(V[i])) for i in t))[::-1] for t in tr]; k.proxy.append((down, und.r, und.box, 'down'))
    for t in down: k.W.poly(list(t), [(p[0] / 4, p[1] / 4) for p in t], [und(p) for p in t], soffit)
    def rim(p, q, col, flip=False):   # торець плити
        m = max(1, round(math.dist(p, q) / 6))
        for i in range(m):
            a, c = [(p[0] + (q[0] - p[0]) * j / m, p[1] + (q[1] - p[1]) * j / m) for j in (i, i + 1)]; v = [(*a, low(a)), (*c, low(c)), (*c, low(c) + SLAB), (*a, low(a) + SLAB)]; k.W.poly(v[::-1] if flip else v, [(0, 0)] * 4, [top(x) for x in v], col)
    rim(A, tip, white); rim(tip, B, white)
    for p, q in zip(hole, hole[1:] + hole[:1]): rim(p, q, white, True)
    if k.detail:   # світильники в підшивці
        for u, v in ((.2, .15), (.45, .1), (.7, .12), (.16, .45), (.2, .72), (.4, .5), (.13, .3)): p = [A[i] * (1 - u - v) + tip[i] * u + B[i] * v for i in (0, 1)]; lathe(k.W, (*p, low(p) - .05), [(.16, 0), (.16, .06)], 8, (1, .96, .85), lambda _: und((*p, 0)), False)
        k.glow += [(*p, 7.6) for p in (P(cham, 6, 2.5, 0)[:2], P(cham, 16, 4, 0)[:2], P(cham, 26, 4, 0)[:2], P(cham, 35, 2.5, 0)[:2])]
    def upper(f, t0, t1):   # стіна від рівня даху до похилої підшивки
        m = max(1, round((t1 - t0) / 5))
        for i in range(m): a, c = t0 + (t1 - t0) * i / m, t0 + (t1 - t0) * (i + 1) / m; za, zc = low(P(f, a, 0, 0)), low(P(f, c, 0, 0)); v = [P(f, a, 0, H - .01), P(f, c, 0, H - .01), P(f, c, 0, zc + .05), P(f, a, 0, za + .05)]; k.W.poly(v, [(a / 4, H / 4), (c / 4, H / 4), (c / 4, zc / 4), (a / 4, za / 4)], [k.on(f, p) for p in v], cream, (*f[6], 0))
    upper(cham, 0, cham[7]); upper(ne, LA, ne[7]); upper(w1, 0, TB)
    k.cap(C, H + SLAB - .06, roofc)
    k.ledge(ne, -.2, ne[7] - 27.5, H, H + SLAB, OVER, white, -.1); k.ledge(w1, TB, w1[7], H, H + SLAB, OVER, white, -.1); k.ledge(w2, 0, w2[7], H, H + SLAB, OVER, white, -.1)
    for f in (s1, s2, y1, y2, y3, y4, e1, e2): k.ledge(f, -.25, f[7] + .25, H - .02, H + SLAB, .25, white, -.1)
    for f in fs: k.belt([f], 0, .4, .08, lin('#6d655c'))
    lean = (-.085, -.03); mast = lambda z: (MAST[0] + lean[0] * z, MAST[1] + lean[1] * z, z); l = k.near((*P(cham, 18, 0, 0)[:2], 8)); sky = k.on(w1, P(w1, 34, 0, 7)); N = 12 if k.detail else 5
    for z0, z1, r0, r1 in ((-1, 14, .34, .34), (14, 31, .34, .12)): i = k.W.k; tube(k.W, mast(z0), mast(z1), r0, r1, N, white); k.W.l[i:] = [sky if z0 > 0 else l((*MAST, 3))] * (k.W.k - i)
    if k.detail:
        box(k.W, (*MAST, .05), (.6, .6, .3), steel, .5, k.L)
        for p in (A, B, tip, P(cham, 19, -14, 0)[:2]): q = [p[i] * .9 + HOLE[i] * .1 for i in (0, 1)]; i = k.W.k; tube(k.W, mast(29.5), (*q, low(q) + SLAB if p != C[0] else H), .035, .035, 4, steel); k.W.l[i:] = [sky] * (k.W.k - i)

    # ---------- зрізаний ріг із головним входом ----------
    tiles(cham, 0, 12.2); k.ledge(cham, .9, 11.2, 4.5, 9.0, lift(.1), dark)
    for z, c, s in ((7.6, '#23201e', ('#f2f0ea',) * 6), (6.1, '#b3202b', ('#f2f0ea', '#f2f0ea', '#e8c14a', '#f2f0ea')), (4.65, '#1d1b1a', ('#1f8f62', '#f2f0ea', '#c8202c', '#f2f0ea'))):   # три щити: кольорові смуги замість назв крамниць
        flat(cham, 1.1, 11.0, z, z + 1.25, .13, lin(c)); w = 8.4 / len(s)
        for i, q in enumerate(s): flat(cham, 1.9 + w * i, 1.9 + w * (i + .72), z + .42, z + .85, .16, lin(q))
    k.ledge(cham, 12.4, 30.6, 4.3, 9.3, 1.4, orange); glazing(cham, 13.3, 29.7, 5.5, 8.4, 1.44, 8, 1, lambda i, j: 1 + i % 2)
    k.ledge(cham, 12.4, 30.6, .1, 4.3, lift(.06), steel); glazing(cham, 12.6, 30.4, .2, 4.1, .1, 9, 1, lambda i, j: 1 + (i * 2 + 1) % 2 if i % 4 else 2)
    flat(cham, 31.2, 38.2, 0, 10.2, .05, dark); glazing(cham, 31.5, 37.9, 3.4, 9.6, .09, 4, 3, lambda i, j: 3 if (i + j) % 3 else 1)
    for i in range(3): pane(cham, 31.7 + i * 2.1, 33.6 + i * 2.1, .05, 3.1, .1, 1, 3)
    for t in (30.8, 38.3): k.ledge(cham, t - .35, t + .35, 0, 9.9, .55, cream)
    # ---------- фасад до Харківської ----------
    TW0, TW1 = 41.3, 50.4; tiles(ne, 0, TW0, 4.2); tiles(ne, TW1, ne[7]); z0, z1 = .4, 4.0
    for t0, t1 in ((.8, TW0 - .5), (TW1 + .5, 63.6)):
        k.ledge(ne, t0, t1, z0 - .1, z1, lift(.08), brown); n = round((t1 - t0) / 4.5); w = (t1 - t0) / n
        for i in range(n):
            t = t0 + w * (i + .5)
            if i % 3 == 1: glazing(ne, t - w / 2 + .3, t + w / 2 - .3, .5, 3.6, .12, 2, 1, lambda i, j: 1 + i)
            else: poster(ne, t, .75, w - .9, 2.7, R.randrange(10), brown)
            poster(ne, t, 5.2, 3.1, 3.0, i * 3 + (t0 > 9) * 5, frame)
    # ---------- скляна вежа ----------
    tw = [(436.096, -189.794), (428.487, -185.221), (422.892, -194.523), (430.502, -199.096)]   # building:part 498260887 без зайвих точок
    ts = k.ring(tw, 0, 20, frame); k.cap(tw, 20, roofc)
    for f in ts:
        z = 0 if f[6][0] * ne[6][0] + f[6][1] * ne[6][1] > .5 else H + SLAB; m = 5 if z == 0 else 3; h = (19.7 - z - .2) / m; n = max(2, round(f[7] / 2.9)); w = (f[7] - .4) / n
        for j in range(m): glazing(f, .2, f[7] - .2, z + .2 + h * j + .12, z + .2 + h * (j + 1) - .32, .06, n, 1, lambda i, _: 3 if (i + j * 2) % 5 else 0, 2, .14)
        k.belt([f], 19.7, 20.1, .14, frame)
        if k.detail:
            for j in range(1, m): k.ledge(f, 0, f[7], z + .2 + h * j - .3, z + .2 + h * j + .05, .16, frame)
            for i in range(n + 1): t = min(f[7] - .12, max(.12, .2 + w * i)); k.ledge(f, t - .1, t + .1, z, 19.7, .2, frame)
    # ---------- щити й літери на даху ----------
    zr = H + SLAB
    def board(f, t0, t1, z, h, d, col, bar):
        for s in (0, 1):   # з обох боків
            v = [P(f, t, d - .12 * s, y) for t, y in ((t0, z), (t1, z), (t1, z + h), (t0, z + h))]; k.W.poly(v[::-1] if s else v, [(0, 0)] * 4, [top((*tip, 0))] * 4, steel if s else lin(col))
        a, c, y0, y1 = t0 + (t1 - t0) * .12, t1 - (t1 - t0) * .1, z + h * .32, z + h * .68; k.W.poly([P(f, t, d + (.04 if k.detail else .2), y) for t, y in ((a, y0), (c, y0), (c + .3, y1), (a + .3, y1))], [(0, 0)] * 4, [top((*tip, 0))] * 4, lin(bar))
        for i in range(max(2, round((t1 - t0) / 2.5)) if k.detail else 0): t = t0 + .3 + (t1 - t0 - .6) * i / (max(2, round((t1 - t0) / 2.5)) - 1); box(k.W, P(f, t, d - .3, (z + zr) / 2 + h * .3), (.05, .05, (z - zr) / 2 + h * .35), steel, 0, k.L)
    board(ne, TW1 + .4, TW1 + 9, zr + .7, 2.3, -.6, '#1e4a94', '#f1f0ec'); board(ne, 32.5, TW0 - 1.2, zr + .4, 2.4, -.6, '#141a30', '#e9e7e0'); board(ne, 22, 30, zr + .4, 2.0, -.6, '#e8e6df', '#c8202c'); board(w1, 6, 14, zr + 2.6, 1.8, -.6, '#2f9a4c', '#f3f1ea')
    red = lin('#c3151f'); sights.sign(k, w1, 52, zr + .5, 3.0, 'МАНУФАКТУРА', red)
    if k.detail:
        for i in range(12): box(k.W, P(w1, 38 + i * 2.55, -.25, zr + 1.5), (.05, .05, 1.6), steel, 0, k.L)
    # ---------- фасад до Псла: сітчасті полотна, плити, дерев'яні рейки ----------
    tiles(w1, 0, 8); poster(w1, 4, 3.4, 3.6, 4.6, 3); grey = lin('#c2c4c2'); mesh_ = lin('#e2e2dd')
    def screen(f, t0, t1):   # світле полотно з рослинним візерунком: тонкі похилі стебла й листя
        k.ledge(f, t0, t1, .9, 9.2, lift(.25), mesh_)
        for i in range(int((t1 - t0) * 1.1) if k.detail else 0):
            t, z, s = R.uniform(t0 + 1, t1 - 1), R.uniform(1.6, 7.6), R.uniform(.5, 1.1); a = R.uniform(.5, 2.4); q = [(t + s * x * math.cos(a) - s * y * math.sin(a), z + s * x * math.sin(a) + s * y * math.cos(a)) for x, y in ((-1, 0), (0, -.22), (1, 0), (0, .22))]; q = [(min(t1 - .1, max(t0 + .1, x)), min(9.1, max(1, y))) for x, y in q]; k.W.poly([P(f, x, .28 + .001 * (i % 7), y) for x, y in q], [(0, 0)] * 4, [k.on(f, P(f, x, 0, y)) for x, y in q], R.choice((grey, grey, lin('#c96a63'), lin('#9fae9a'))), (*f[6], 0))
    def slats(f, t0, t1):
        flat(f, t0, t1, .4, 9.4, .06, tuple(v * .6 for v in wood))
        for i in range(round((t1 - t0) / .8) if k.detail else 0): t = t0 + .4 + i * .8; k.ledge(f, t - .22, t + .22, .4, 9.4, .22, wood)
    screen(w1, 9, 31); slats(w1, 31.5, 38.5); tiles(w1, 39, 56); [poster(w1, 42 + i * 5.6, 4.2, 4.2, 4.2, i * 2 + 1) for i in range(3)]; glazing(w1, 39.6, 55.4, .4, 3.4, .08, 6, 1, lambda i, j: (1, 2, 0)[i % 3]); screen(w1, 57, 78); tiles(w1, 79, w1[7])
    k.ledge(w2, .5, 12.5, 0, 8.6, 1.0, orange); glazing(w2, 1.2, 11.8, 3.5, 7.9, 1.04, 5, 1, lambda i, j: 1 + i % 2); glazing(w2, 1.2, 4.2, .1, 3.2, 1.04, 2, 1, lambda i, j: 1); glazing(w2, 8.8, 11.8, .1, 3.2, 1.04, 2, 1, lambda i, j: 2); [pane(w2, 4.5 + i * 2.05, 6.4 + i * 2.05, .05, 3.1, 1.04, 1, 3) for i in (0, 1)]
    ang = math.atan2(w2[6][1], w2[6][0]); grey = lin('#a39d92')
    for i in range(14 if k.detail else 5): j = i if k.detail else i * 3; d = 1.6 + .34 * j; box(k.W, (*P(w2, 6.5, d / 2, 0)[:2], -.02 - .17 * j - 1.5), (d / 2, 5.8, 1.5), tuple(v * (1 - .05 * (i % 2)) for v in grey), ang, k.L)   # сходи: земля тут нижча за підлогу
    slats(w2, 14, 22); tiles(w2, 22.5, 40); [poster(w2, 26 + i * 6, 4.4, 4.2, 3.8, i * 3 + 2) for i in range(3)]; screen(w2, 41, 62)
    if k.detail: k.glow += [P(w2, 6.5, 3, 2.6)[:3], P(w1, 47, 2, 2.4)[:3]] + [P(ne, t, 1.8, 2.4) for t in (7, 18, 29, 38, 57)]
    # ---------- тил і двір: гладкі плити, ворота розвантаження ----------
    for f in (s1, s2, y1, y2, y3, y4, e1, e2):
        tiles(f); n = int(f[7] // 13)
        for i in range(n):
            t = f[7] * (i + .5) / n
            if f in (y1, y3, y4, e1): k.ledge(f, t - 2, t + 2, .1, 4.2, lift(.1), lin('#9a9d9c')); [flat(f, t - 1.9, t + 1.9, .6 + j * .7, .64 + j * .7, .13, lin('#6f7271')) for j in range(5) if k.detail]; k.ledge(f, t - 2.4, t + 2.4, 4.5, 4.7, 1.3, steel)
            else: glazing(f, t - 2.2, t + 2.2, 5.6, 7.2, .08, 3, 1, lambda i, j: 3 if i else 0)
    # ---------- кінозали: вища частина з OSM ----------
    hall = part.get('498260886') or [(389, -340.5), (415.8, -351.7), (434.4, -304.7), (407.3, -294)]; hs = k.ring(hall, H, 15, lin('#ddd3ba')); k.cap(hall, 14.9, roofc); k.belt(hs, 14.5, 15.1, .2, white)
    if k.detail:   # вентиляція на даху
        for x, y, s in ((402, -215, 1.6), (430, -226, 1.3), (396, -250, 1.8), (425, -262, 1.4), (372, -300, 1.6), (362, -340, 1.3), (447, -228, 1.2)): box(k.W, (x, y, zr + s * .5), (s * 1.4, s, s * .55), lin('#a3a5a4'), 1.2, lambda _: top((*tip, 0)))
