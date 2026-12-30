"""Заклади центру: «Шалена шкварка», Old Pub, «Чехов», Lviv Croissants, Vin&Gret, готель «Воскресенський».
Плани з OpenStreetMap, вигляд за фото з Google Maps і Street View (лише для звіряння, список у CREDITS.md). Висоти й ритм вікон оцінено за пропорціями, задні фасади спрощено."""
import math
from geo import lin
from parts import at, chimneys, clean, disc, face, halo, hip, pane, plinth, shade, slab, spread, teeth, turn
from props import box, lathe

BAR = lambda *p: list(zip(p, p[1:]))
LETTERS = {'Н': BAR((0, 0), (0, 1)) + BAR((.6, 0), (.6, 1)) + BAR((0, .5), (.6, .5)), 'О': BAR((.15, 0), (0, .3), (0, .7), (.15, 1), (.45, 1), (.6, .7), (.6, .3), (.45, 0), (.15, 0)), 'Д': BAR((0, -.15), (0, 0), (.7, 0), (.7, -.15)) + BAR((.1, 0), (.25, 1), (.58, 1), (.58, 0)),
    'Й': BAR((0, 1), (0, 0), (.6, .95), (.6, 0)) + BAR((.18, 1.2), (.42, 1.2)), 'С': BAR((.55, .85), (.35, 1), (.1, .85), (.02, .5), (.1, .15), (.35, 0), (.55, .15)), 'Л': BAR((0, 0), (.3, 1), (.6, 0)), 'Ш': BAR((0, 1), (0, 0), (.76, 0), (.76, 1)) + BAR((.38, 0), (.38, 1)), 'Ч': BAR((0, 1), (0, .55), (.12, .45), (.55, .45)) + BAR((.55, 0), (.55, 1)),
    'Х': BAR((0, 0), (.6, 1)) + BAR((0, 1), (.6, 0)), 'Ь': BAR((0, 1), (0, 0), (.45, .02), (.55, .28), (.45, .52), (0, .54)), 'П': BAR((0, 0), (0, 1), (.58, 1), (.58, 0)),
    'L': BAR((0, 1), (0, 0), (.48, 0)), 'D': BAR((0, 0), (0, 1), (.35, .97), (.58, .7), (.58, .3), (.35, .03), (0, 0)), 'P': BAR((0, 0), (0, 1), (.5, .95), (.5, .5), (0, .45)), 'U': BAR((0, 1), (0, .2), (.15, 0), (.42, 0), (.57, .2), (.57, 1)), 'B': BAR((0, 0), (0, 1), (.45, .97), (.5, .55), (0, .52)) + BAR((.5, .5), (.6, .1), (0, 0)),
    'V': BAR((0, 1), (.3, 0), (.6, 1)), 'I': BAR((.12, 0), (.12, 1)), 'N': BAR((0, 0), (0, 1), (.6, 0), (.6, 1)), 'G': BAR((.55, .85), (.35, 1), (.1, .85), (.02, .5), (.1, .15), (.35, 0), (.57, .15), (.57, .45), (.32, .45)), 'R': BAR((0, 0), (0, 1), (.5, .95), (.5, .5), (0, .45)) + BAR((.2, .47), (.55, 0)),
    'E': BAR((.5, 1), (0, 1), (0, 0), (.5, 0)) + BAR((0, .5), (.42, .5)), 'T': BAR((0, 1), (.6, 1)) + BAR((.3, 0), (.3, 1)), '&': BAR((.62, 0), (.12, .72), (.2, .97), (.4, .95), (.42, .72), (.05, .35), (.08, .08), (.3, 0), (.6, .38)), 'A': BAR((0, 0), (.32, 1), (.64, 0)) + BAR((.12, .35), (.52, .35)), 'S': BAR((.55, .85), (.3, 1), (.05, .8), (.12, .58), (.48, .42), (.55, .18), (.3, 0), (.02, .15)), 'C': BAR((.55, .85), (.35, 1), (.1, .85), (.02, .5), (.1, .15), (.35, 0), (.55, .15)), 'O': BAR((.15, 0), (0, .3), (0, .7), (.15, 1), (.45, 1), (.6, .7), (.6, .3), (.45, 0), (.15, 0))}
def ahead(f, d): P = at(f); return (P(0, d, 0)[:2], P(f[7], d, 0)[:2], *f[2:])
def title(k, f, t, z, h, text, col, d=.0):
    """Напис на відстані d від стіни; t = середина"""
    import sights
    for c, v in LETTERS.items(): sights.GLYPH.setdefault(c, v)
    wide = lambda w: sum((max(max(p[0], q[0]) for p, q in sights.GLYPH[c]) + .28) * h for c in w); ws = text.split(); x = t - (sum(map(wide, ws)) + (len(ws) - 1) * .45 * h) / 2; g = ahead(f, d)
    for w in ws: W = wide(w); sights.sign(k, g, x + W / 2, z, h, w, col); x += W + .45 * h
def bar(k, p, q, w, h, col):
    L = math.dist(p[:2], q[:2]); box(k.W, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), (L / 2, w, h), col, math.atan2(q[1] - p[1], q[0] - p[0]), k.L)
def sheet2(k, q, col, under=.6, at_=None):
    l = k.near(at_ or tuple(sum(p[i] for p in q) / len(q) for i in (0, 1, 2))); L = [l(p) for p in q]; k.W.poly(q, [(0, 0)] * len(q), L, col); k.W.poly(q[::-1], [(0, 0)] * len(q), L, shade(col, under))
def iron(k, P, t0, t1, d0, d1, z, col, h=.95):
    """Кована огорожа між двома точками (t, d): стовпчики, поручень, ґрати навхрест"""
    p, q = P(t0, d0, z), P(t1, d1, z); L = math.dist(p, q); n = max(1, round(L / 1.6)); X = lambda s, e: tuple(p[i] + (q[i] - p[i]) * s for i in (0, 1)) + (z + e,)
    for e in (h, .12): bar(k, X(0, e), X(1, e), .025, .025, col)
    for i in range(n + 1): c = X(i / n, h / 2); box(k.W, c, (.03, .03, h / 2 + .04), col, 0, k.L)
    if k.detail:
        m = (-(q[1] - p[1]) / L, (q[0] - p[0]) / L, 0); l = k.near(X(.5, .5))
        for i in range(n):
            for a, b in ((.14, h - .04), (h - .04, .14)):
                u, v = X(i / n, a), X((i + 1) / n, b); s = [(*u[:2], u[2] - .02), (*v[:2], v[2] - .02), (*v[:2], v[2] + .02), (*u[:2], u[2] + .02)]; k.W.poly(s, [(0, 0)] * 4, [l(e) for e in s], col, m); k.W.poly(s[::-1], [(0, 0)] * 4, [l(e) for e in s], col, tuple(-e for e in m))
def deck(k, f, t0, t1, d0, d1, z, side, top):
    """Поміст тераси: мур до землі й настил"""
    P = at(f); q = [P(t0, d1, 0)[:2], P(t1, d1, 0)[:2], P(t1, d0, 0)[:2], P(t0, d0, 0)[:2]]
    for a, b in zip(q, q[1:] + q[:1]): k.wall(a, b, -4, z, side)
    k.cap(q, z, top)
def tent(k, f, t, d, z, r, col, edge, pole):
    """Квадратна парасоля з волан-облямівкою, під нею стіл і стільці"""
    P = at(f); c = [P(t + x * r, d + y * r, z + 2.35) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))]; top = P(t, d, z + 3.05)
    lit = P(t, .1, 3.75)   # світло беремо зі смуги стіни над вікнами: нижче вона схована під оздобленням і чорна
    for a, b in zip(c, c[1:] + c[:1]): sheet2(k, [a, b, top], col, .75, lit); sheet2(k, [(*a[:2], a[2] - .3), (*b[:2], b[2] - .3), b, a], edge, .8, lit)
    lathe(k.W, (*top[:2], 0), [(.035, z), (.035, z + 3.2)], 6, pole, k.L, True)
def table(k, f, t, d, z, wood, seat):
    if not k.detail: return
    P = at(f); a = turn(f); c = P(t, d, 0)[:2]; box(k.W, (*c, z + .74), (.55, .36, .025), wood, a, k.L); box(k.W, (*c, z + .37), (.05, .05, .36), seat, a, k.L)
    for x in (-.32, .32):
        for y in (-.62, .62): q = P(t + x, d + y, 0)[:2]; box(k.W, (*q, z + .44), (.2, .2, .025), seat, a, k.L); q = P(t + x, d + y * 1.3, 0)[:2]; box(k.W, (*q, z + .7), (.19, .02, .25), seat, a, k.L); q = P(t + x, d + y, 0)[:2]; box(k.W, (*q, z + .2), (.13, .13, .2), shade(seat, .5), a, k.L)
def flowers(k, f, t, d, z, w):
    if not k.detail: return
    P = at(f); a = turn(f); box(k.W, P(t, d, z), (w / 2, .1, .09), lin('#5a3b2a'), a, k.L)
    for i in range(int(w / .16)): box(k.W, P(t - w / 2 + .1 + i * .16, d + .03 * (i % 3 - 1), z + .13 + .03 * (i % 2)), (.065, .07, .06), lin(('#c8262e', '#4f7a35', '#d8434a')[i % 3]), a + i, k.L)
def awning(k, f, t, z, w, red, white):
    """Смугаста маркіза півкупольна: над аркою вікна"""
    P = at(f); r = w / 2 + .06; n = 8 if k.detail else 4; m = 4 if k.detail else 2
    Q = lambda i, j: (lambda a, e: P(t - r * math.cos(a), .04 + .62 * math.sin(e) * math.sin(a) ** .5, z + r * math.sin(a) * math.cos(e)))(math.pi * i / n, math.pi / 2 * j / m)
    for i in range(n):
        c = red if i % 2 else white
        for j in range(m): sheet2(k, [Q(i, j + 1), Q(i + 1, j + 1), Q(i + 1, j), Q(i, j)], c)
        a, b = Q(i, m), Q(i + 1, m); sheet2(k, [(*a[:2], a[2] - .17), (*b[:2], b[2] - .17), b, a], c)
def back(k, fs, skip, zs, trim, step=3.4, w=1.2, arch=False):
    for i, f in enumerate(fs):
        if f in skip or f[7] < 2.6: continue
        for j, t in enumerate(spread(f[7], step)):
            for z, h in zs: k.window(f, t, z, w, h, arch, ((i * 3 + j) % 4, 0), trim, deep=.08)

# ---------- «Шалена шкварка», Покровська площа, 15 ----------
def shkvarka(k, b):
    red, white, stone, brick, metal, yellow, black, cream, brown = map(lin, ('#93382e', '#e6e2d8', '#8e6a5a', '#9c5a41', '#74787a', '#f0b41e', '#1d1c1e', '#e6dcc6', '#6b4029')); M, H = 4.4, 9.3; ring = clean(b['pts'][0]); k.split = True
    k.ring(ring, -3, 0, brick); lo, hi = k.ring(ring, 0, M, red), k.ring(ring, M, H, red); f, g = [face(q, (-320.3, 129.9), (-346.3, 150.7)) for q in (lo, hi)]; f2, g2 = [face(q, (-346.3, 150.7), (-365.9, 125.9)) for q in (lo, hi)]
    k.belt(lo, 0, .55, .14, brick); k.belt(hi, M, M + .28, .22, white); k.belt(hi, M + .28, M + .95, .05, white); k.belt(hi, H - 1.75, H - .9, .07, white); k.cornice(hi, H, white, .95); back(k, lo, (f, f2), ((1.0, 2.1),), white); back(k, hi, (g, g2), ((M + 1.25, 2.3),), white)
    def pair(q, p, c, ground=True):
        for t in (c - 1.3, c + 1.3):
            k.ledge(q, t - .95, t + .95, M + 2.95, M + 3.2, .1, white); k.window(q, t, M + 1.2, 1.2, 2.55, True, (int(t * 2) % 4, 0), white); halo(k, q, t, M + 3.15, .74, 1.08, .17, (white, shade(white, .9)), 9); awning(k, q, t, M + 3.1, 1.3, lin('#a8272b'), lin('#efe6d6'))
            k.ledge(q, t - .7, t + .7, M + .42, M + .85, .09, red)
            if ground: k.window(p, t, .95, 1.5, 2.35, False, (int(t) % 4, 0), white, deep=.06)
        k.ledge(q, c - .4, c + .4, M + .95, H - 1.75, .06, white)
        if k.detail: k.ledge(p, c - .42, c + .42, .6, M - 1.0, .1, white)
    def column(q, p, t):
        k.pilasters(q, (t,), M + .28, H - .9, .62, .24, white); k.ledge(p, t - .45, t + .45, .55, M, .12, white); box(k.W, at(q)(t, -.15, H + .3), (.42, .42, .5), white, turn(q), k.L); box(k.W, at(q)(t, -.15, H + .85), (.52, .52, .08), metal, turn(q), k.L)
    def risalit(q, p, t0, t1):
        """Ріг із фронтончиком на аттику й рустом"""
        c = (t0 + t1) / 2; slab(k, q, [(t0, H - .05), (t1, H - .05), (t1, H + 1.55), (t0, H + 1.55)], -.5, .2, white); k.ledge(q, t0 - .1, t1 + .1, H + 1.55, H + 1.72, .34, metal, -.6); w = min(1.9, (t1 - t0) / 2 - .2)
        slab(k, q, [(c - w, H + .15), (c + w, H + .15), (c, H + 1.2)], .2, .38, white); slab(k, q, [(c - w * .55, H + .3), (c + w * .55, H + .3), (c, H + .88)], .38, .4, red)
        for t in (t0 + .32, t1 - .32):
            k.ledge(q, t - .3, t + .3, M + .3, H - .9, .16, white)
            for j in range(6): k.ledge(p, t - .32, t + .32 + (.35 if t < c else 0), .65 + j * .63, 1.0 + j * .63, .1, white)
        k.window(q, c, M + 1.2, 1.35, 2.75, True, (2, 0), white); halo(k, q, c, M + 3.27, .82, 1.18, .17, (white, shade(white, .9)), 9); awning(k, q, c, M + 3.25, 1.45, lin('#a8272b'), lin('#efe6d6')); k.window(p, c, .95, 1.6, 2.35, False, (1, 0), white, deep=.06)
    L = f[7]; L2 = f2[7]
    for c in (13.2, 18.8, 24.4): pair(g, f, c)
    for t in (10.6, 16.0, 21.6, 27.1): column(g, f, t)
    risalit(g, f, 5.2, 10.1); risalit(g, f, L - 5.6, L); risalit(g2, f2, 0, 5.4); risalit(g2, f2, L2 - 5, L2); cs = [5.4 + (L2 - 10.4) * (i + .5) / 4 for i in range(4)]
    for c in cs: pair(g2, f2, c)
    for i in range(1, 4): column(g2, f2, 5.4 + (L2 - 10.4) * i / 4)
    # балкон із кованою огорожею й темним дашком, під ним вхід
    P = at(f); k.ledge(f, .3, 9.4, M - .28, M - .05, 1.7, lin('#3a2c26')); iron(k, P, .3, 9.4, 1.65, 1.65, M - .05, black); iron(k, P, .3, .3, .1, 1.65, M - .05, black); iron(k, P, 9.4, 9.4, .1, 1.65, M - .05, black); flowers(k, f, 2.8, 1.78, M + .75, 2.8); flowers(k, f, 7.0, 1.78, M + .75, 2.8)
    n = 6
    for i in range(n): a, c = math.pi * i / n, math.pi * (i + 1) / n; e = lambda q, d: P(2.7 - 2.3 * math.cos(q), d, M + 3.0 + .95 * math.sin(q)); sheet2(k, [e(a, 1.8), e(c, 1.8), e(c, .05), e(a, .05)], lin('#2c2b2e'))
    for t in (.45, 4.95): lathe(k.W, (*P(t, 1.65, 0)[:2], 0), [(.05, 0), (.05, M + 3.0)], 6, black, k.L, False)
    k.window(g, 2.7, M + .1, 1.4, 2.7, False, (1, 0), white); pane(k, f, 1.7, 3.7, .1, 3.0, .08, 0, 3); k.window(f, 7.6, .3, 1.5, 2.6, False, (1, 0), white, deep=.06); disc(k, ahead(f, 1.75), 5.6, 3.35, .62, .06, yellow); disc(k, ahead(f, 1.75), 5.6, 3.35, .52, .08, lin('#2c2320')); title(k, f, 5.6, 3.28, .14, 'ШКВАРКА', yellow, 1.86)
    title(k, f, 18.8, M - .75, .85, 'НАРОДНИЙ РЕСТОРАН', yellow, .3); k.ledge(f, L - 5.15, L - .45, M - 1.0, M + .74, .3, red); title(k, f, L - 2.8, M - .02, .62, 'ШАЛЕНА', yellow, .4); title(k, f, L - 2.8, M - .82, .62, 'ШКВАРКА', yellow, .4); k.ledge(f, L - 5.0, L - .6, M - .98, M - .92, .4, yellow, .32); title(k, f2, 2.8, M - .5, .55, 'ШКВАРКА', yellow, .4)
    # тераса на цегляному помості
    z = -.35; t0, t1, d0, d1 = 5.6, 28.4, 2.7, 7.2; deck(k, f, t0, t1, d0, d1, z, brick, lin('#8b8178'))
    for a, c in ((t0, 11.6), (13.2, t1)): iron(k, P, a, c, d1 - .1, d1 - .1, z, black)
    for t in (t0 + .1, t1 - .1): iron(k, P, t, t, d0, d1, z, black)
    for i in range(3): k.ledge(ahead(f, d1), 11.6, 13.2, -4, z - .18 * (i + 1), .32 * (i + 1), stone)
    for i in range(4):
        t = t0 + 2.9 + 5.65 * i; tent(k, f, t, (d0 + d1) / 2, z, 2.5, cream, brown, lin('#d8d2c4'))
        for x in (-1.5, 1.4):
            for d in (d0 + 1.15, d1 - 1.2): table(k, f, t + x, d, z, lin('#b98a52'), lin('#4a352a'))
        flowers(k, f, t, d1 - .1, z + 1.0, 2.2); c = P(t + 2.8, d1 - .1, 0)[:2]
        if i < 3: lathe(k.W, (*c, 0), [(.05, z), (.04, z + 1.75)], 6, black, k.L, False); lathe(k.W, (*c, 0), [(.02, z + 1.72), (.15, z + 1.8), (.2, z + 1.95), (.13, z + 2.12), (.01, z + 2.16)], 8, lin('#f4f1e6'), k.L, False)
    hip(k, ring, H, 1.5, 4, metal); chimneys(k, [P(t, -3.2, 0)[:2] for t in (9, 22, 29)], H + 1, 1.5, lin('#a9abac'))
    if k.detail: k.glow += [P(t, 4.9, z + 1.9) for t in (8.5, 14.1, 19.8, 25.4)] + [P(14, 1.6, M + .2), P(23, 1.6, M + .2), P(L - 2.8, 1.8, M + .3), P(2.7, 1.2, 2.6)]

# ---------- Old Pub, Покровська площа, 13 ----------
def oldpub(k, b):
    terra, cream, brick, dark, black, metal, white, wood = map(lin, ('#9a4b35', '#cdbd9f', '#6d3a2c', '#3a1b22', '#1b1a1c', '#8b9093', '#f2efe6', '#5e3522')); M, H = 4.3, 8.7; ring = clean(b['pts'][0]); k.split = True
    k.ring(ring, -3, 0, brick); lo, hi = k.ring(ring, 0, M, terra), k.ring(ring, M, H, terra); f, g = [face(q, (-295.9, 113.5), (-320.3, 129.9)) for q in (lo, hi)]; f2, g2 = [face(q, (-303.6, 102.8), (-295.9, 113.5)) for q in (lo, hi)]; L = f[7]; P = at(f)
    k.belt(lo, 0, .7, .12, brick); k.belt(hi, M - .05, M + .2, .24, cream); k.belt(hi, M + .2, M + 1.0, .06, cream); k.belt(hi, H - .78, H - .5, .1, cream); k.cornice(hi, H, cream, .9); back(k, lo, (f,), ((1.0, 2.1),), cream); back(k, hi, (g,), ((M + 1.25, 2.25),), cream)
    for j in range(5): k.belt([f], .95 + j * .68, 1.3 + j * .68, .05, cream)
    n = 9; s = L / n
    for i in range(n):
        t = s * (i + .5); k.window(g, t, M + 1.15, 1.3, 2.2, True, ((i * 3) % 4, 0), wood); k.ledge(g, t - .75, t + .75, M + .4, M + .82, .1, terra)
        if i == 6: k.ledge(f, t - 1.25, t + 1.25, .02, 3.3, .1, cream); pane(k, f, t - 1.0, t + 1.0, .05, 3.0, .14, 2, 3)
        else: k.window(f, t, 1.0, 1.7, 2.35, True, ((i * 2 + 1) % 4, 0), wood, deep=.08)
    for t in (.4, s * 2, s * 4, s * 6, s * 7, L - .4):
        k.ledge(g, t - .35, t + .35, M + 1.0, H - .5, .18, cream); box(k.W, at(g)(t, -.1, H + .35), (.38, .38, .55), cream, turn(g), k.L); box(k.W, at(g)(t, -.1, H + .95), (.48, .48, .08), metal, turn(g), k.L)
    teeth(k, g, .8, L - .8, H - .5, H - .3, .22, .5, .3, cream); slab(k, g, [(s * 2, H), (s * 4, H), (s * 4, H + .9), (s * 3.4, H + 1.0), (s * 3, H + 1.7), (s * 2.6, H + 1.0), (s * 2, H + .9)], -.3, .22, cream); slab(k, g, [(s * 2.2, H + .15), (s * 3.8, H + .15), (s * 3.8, H + .75), (s * 2.2, H + .75)], .22, .25, terra)
    # веранда: цегляний мурок і стовпи, дашок із гонту, вивіска
    t0, t1, D = 1.6, 14.6, 3.1; z = -.25; deck(k, f, t0, t1, 0, D, z, brick, lin('#77706a')); door = (7.4, 8.8); posts = (t0 + .28, 4.6, door[0] - .25, door[1] + .25, 11.6, t1 - .28); q = ahead(f, D - .02)
    for t in posts: box(k.W, P(t, D - .28, z + 1.5), (.28, .28, 1.5), brick, turn(f), k.L)
    for a, c in zip(posts, posts[1:]):
        if a == posts[2]: continue
        box(k.W, P((a + c) / 2, D - .28, z + .35), ((c - a) / 2, .16, .35), brick, turn(f), k.L); iron(k, P, a + .28, c - .28, D - .28, D - .28, z + .7, black, .6)
    for t in (t0 + .16, t1 - .16): box(k.W, P(t, D / 2, z + .35), (.16, D / 2 - .1, .35), brick, turn(f), k.L); iron(k, P, t, t, .1, D - .56, z + .7, black, .6)
    e, r = z + 2.95, z + 3.95; T = k.top([P(t0 - .4, D + .55, 0)[:2], P(t1 + .4, D + .55, 0)[:2], P(t1 + .4, 0, 0)[:2], P(t0 - .4, 0, 0)[:2]]); v = [P(t0 - .4, D + .55, e), P(t1 + .4, D + .55, e), P(t1 + .4, .05, r), P(t0 - .4, .05, r)]; k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], T, lin('#4a3a36')); l = k.near(P(8, .1, 2.5)); k.W.poly(v[::-1], [(0, 0)] * 4, [l(p) for p in v], wood)
    bar(k, P(t0 - .4, D + .56, e - .05), P(t1 + .4, D + .56, e - .05), .03, .08, wood); bar(k, P(t0 - .4, D + .6, e - .06), P(t1 + .4, D + .6, e - .06), .02, .025, lin('#7fe6f5'))
    for t in (t0 - .4, t1 + .4): sheet2(k, [P(t, D + .55, e), P(t, .05, r), P(t, .05, e)], wood)
    c = 8.1; out = [(c - 5.2, 3.35), (c + 5.2, 3.35), (c + 5.2, 4.25), (c + 4.6, 4.5), (c + 1.4, 4.65), (c, 5.05), (c - 1.4, 4.65), (c - 4.6, 4.5), (c - 5.2, 4.25)]; slab(k, f, out, 1.75, 1.9, dark); title(k, f, c - 2.6, 3.62, .72, 'OLD', white, 1.95); title(k, f, c + 2.6, 3.62, .72, 'PUB', white, 1.95); w = ahead(f, 1.9)
    disc(k, w, c, 4.02, .5, .05, white); slab(k, f, [(c - .42, 4.28), (c + .42, 4.28), (c + .42, 4.36), (c + .27, 4.36), (c + .32, 4.82), (c - .32, 4.82), (c - .27, 4.36), (c - .42, 4.36)], 1.95, 1.99, lin('#a3262e')); disc(k, w, c - .16, 4.08, .06, .07, dark, 8); disc(k, w, c + .16, 4.08, .06, .07, dark, 8); k.ledge(w, c - .2, c + .2, 3.76, 3.81, .07, dark)
    if k.detail:
        for i in range(44):   # гірлянда по краю вивіски
            t = c - 5.1 + 10.2 * i / 43; box(k.W, P(t, 1.94, 3.42), (.03, .03, .03), lin('#ffd98a'), 0, k.L)
        k.glow += [P(t, 1.6, z + 2.4) for t in (3.6, 8.1, 12.6)] + [P(t, 3.0, 4.3) for t in (5.5, 10.7)]
    for t in (3.1, 6.0, 10.3, 13.0): table(k, f, t, 1.4, z, wood, lin('#33261f'))
    hip(k, ring, H, 1.2, 2.8, metal, .3); chimneys(k, [P(t, -3.4, 0)[:2] for t in (6, 17, 25)], H + .8, 1.3, cream)

# ---------- «Чехов», вулиця Козацький Вал, 2 ----------
def chekhov(k, b):
    sand, ochre, white, maroon, pink, clay, tile, metal, black = map(lin, ('#e2cb95', '#d3a551', '#efece2', '#6f3a35', '#cfa6a0', '#b97f69', '#9c3a2b', '#8a8a85', '#1f1d1f')); M, H = 3.75, 7.7; ring = clean(b['pts'][0]); k.split = True; k.ring(ring, -3, 0, maroon); fs = [face([(p, q, 0, 0, 0, 0, 0, 0) for p, q in zip(ring, ring[1:] + ring[:1])], *e)[:2] for e in (((-234.1, 201.2), (-202, 181.1)), ((-228.4, 210.2), (-234.1, 201.2)))]; lo, hi = [], []
    for p, q in zip(ring, ring[1:] + ring[:1]): west = (p, q) == fs[1]; lo.append(k.wall(p, q, 0, M, clay if west else ochre)); hi.append(k.wall(p, q, M, H, pink if west else sand))
    f, g = [face(q, *fs[0]) for q in (lo, hi)]; w, v = [face(q, *fs[1]) for q in (lo, hi)]; L = f[7]; k.belt(lo, 0, .5, .1, maroon); k.belt(hi, M - .1, M + .14, .22, white); k.belt(hi, M + .14, M + .3, .1, white); k.belt(hi, H - 1.05, H - .9, .1, white); k.cornice(hi, H, white, .9); back(k, lo, (f, w), ((1.0, 1.7),), white); back(k, hi, (g, v), ((M + .95, 1.9),), white)
    def ears(q, t, z, a, h, c):   # біла рама з «вушками» й замковим каменем
        k.window(q, t, z, a, h, False, (c % 4, 0), white, deep=.06)
        if k.detail: k.ledge(q, t - a / 2 - .3, t + a / 2 + .3, z + h - .1, z + h + .26, .17, white); k.ledge(q, t - .12, t + .12, z + h + .1, z + h + .42, .24, white); [k.ledge(q, x - .13, x + .13, z + h - .6, z + h, .17, white) for x in (t - a / 2 - .17, t + a / 2 + .17)]
    n = 13; s = (L - 1.6) / n
    for i in range(n):
        t = .8 + s * (i + .5); ears(g, t, M + .85, 1.05, 1.95, i * 3 + 1)
        if i in (2, 9): k.ledge(f, t - 1.2, t + 1.2, 2.75, 2.95, 1.0, sand); k.ledge(ahead(f, 1.0), t - 1.2, t + 1.2, 2.85, 3.4, .05, sand); pane(k, f, t - .6, t + .6, .05, 2.4, .08, 1, 3)
        elif i in (4, 5, 7, 8, 11): pane(k, f, t - 1.05, t + 1.05, .7, 2.75, .06, i % 3, 2); k.ledge(f, t - 1.15, t + 1.15, 2.75, 3.3, .14, white)
        else: ears(f, t, .9, 1.05, 1.75, i)
    for q in (g, v):
        for j in range(7):
            for t, m in ((.0, 1), (q[7], -1)): e = .55 if j % 2 else .38; k.ledge(q, *sorted((t, t + e * m)), M + .4 + j * .42, M + .76 + j * .42, .07, white)
    for t in (L * .36, L * .7): k.ledge(g, t - .06, t + .06, -M - .0 + M, H - .3, .16, lin('#c9ccce'))
    for i, t in enumerate(spread(w[7], 3.1)):
        ears(v, t, M + .85, 1.1, 1.8, i); z = 1.15; k.window(w, t, z, 1.5, 1.6, False, (i % 4, 0), white, deep=.06)
        slab(k, w, [(t - .85, z + 1.65), (t + .85, z + 1.65), (t + 1.1, z + 2.1), (t - 1.1, z + 2.1)], .02, .14, white); k.ledge(w, t - .15, t + .15, z + 1.62, z + 2.2, .2, white)
    # ґанок підвального ресторану: мурок і низький дах із червоної металочерепиці
    P = at(w); t0, t1, D, e, r = 3.0, 9.6, 2.0, -.35, 1.0; z0 = -4; q = [P(t0, D, 0)[:2], P(t1, D, 0)[:2], P(t1, 0, 0)[:2], P(t0, 0, 0)[:2]]; wall = lin('#cdbf9d'); F = k.wall(q[0], q[1], z0, e, wall); k.wall(q[1], q[2], z0, e, wall); k.wall(q[3], q[0], z0, e, wall); T = k.top(q); s_ = [P(t0 - .15, D + .2, e - .05), P(t1 + .15, D + .2, e - .05), P(t1 + .15, .02, r), P(t0 - .15, .02, r)]; k.tris([(s_[0], s_[1], s_[2]), (s_[0], s_[2], s_[3])], T, tile)
    for t in (t0, t1): sheet2(k, [P(t, D, e), P(t, .02, e), P(t, .02, r - .02)], wall)
    bar(k, P(t0 - .15, D + .2, e - .12), P(t1 + .15, D + .2, e - .12), .03, .09, tile); board = [(4.2, 1.22), (8.4, 1.22), (8.4, 1.98), (4.2, 1.98)]; slab(k, w, [(x, z + 1.75) for x, z in board], .24, .34, black); title(k, w, 6.3, 3.1, .5, 'ЧЕХОВ', lin('#e8d3a0'), .38); low = max(-3.0, b.get('gmin', b['zb'] - 1.2) - b['zb']) if 'zb' in b else -1.6
    pane(k, F, 2.4, 4.2, low + .15, min(e - .15, low + 2.2), .06, 1, 3)
    if k.detail: k.glow += [P(6.3, 1.4, 3.3), P(3.4, 2.6, e + .8)] + [at(f)(t, 1.6, 2.6) for t in (8, 20, 32)]
    hip(k, ring, H, 1.7, 2.8, metal, .4); chimneys(k, [at(f)(t, -2.4, 0)[:2] for t in (2.5, 10, 17, 25, 32)], H + .9, 1.0, lin('#9d8f80'))

# ---------- Lviv Croissants, 1-ша Набережна річки Стрілка ----------
def lviv(k, b):
    panel, beige, orange, dark, stone, white = map(lin, ('#2e211d', '#c9c6b0', '#a55a26', '#1d1715', '#6f6b67', '#ece6da')); H = 3.05; ring = clean(b['pts'][0], .1); k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H + .1, panel); f = face(fs, (-333.7, 411.2), (-320.3, 403.1)); L = f[7]; P = at(f); side = face(fs, (-320.3, 403.1), (-316.8, 408.9))
    n = len(ring); from mcd import inset
    out = inset(ring, -.55); top = inset(ring, -.18); Z0, Z1 = H, H + 1.35
    for i in range(n):   # світлий фриз, нахилений назовні
        j = (i + 1) % n; q = [(*out[i], Z0), (*out[j], Z0), (*top[j], Z1), (*top[i], Z1)]; l = k.near((*[(ring[i][m] + ring[j][m]) / 2 for m in (0, 1)], H - .3)); k.W.poly(q, [(0, 0)] * 4, [l(p) for p in q], beige); q = [(*ring[i], Z0), (*ring[j], Z0), (*out[j], Z0), (*out[i], Z0)]; k.W.poly(q, [(0, 0)] * 4, [l(p) for p in q], shade(beige, .55), (0, 0, -1))
        if k.detail and math.dist(out[i], out[j]) > 3:
            m = int(math.dist(out[i], out[j]) / 1.25)
            for e in range(1, m): u = e / m; a, c = [tuple(r[i][h] + (r[j][h] - r[i][h]) * u for h in (0, 1)) for r in (out, top)]; q = [(*a, Z0), (a[0] + .035, a[1] + .02, Z0), (c[0] + .035, c[1] + .02, Z1), (*c, Z1)]; nrm = ((ring[j][1] - ring[i][1]), -(ring[j][0] - ring[i][0])); N = math.hypot(*nrm); q = [(p[0] + nrm[0] / N * .012, p[1] + nrm[1] / N * .012, p[2]) for p in q]; k.W.poly(q, [(0, 0)] * 4, [l(p) for p in q], shade(beige, .7), (nrm[0] / N, nrm[1] / N, 0))
    k.cap(top, Z1, lin('#6e6d69'))
    def glaze(q, t0, t1, z0, m, c=1):
        w = (t1 - t0) / m
        for i in range(m): pane(k, q, t0 + w * i, t0 + w * (i + 1), z0, 2.75, .05, 1 + (i % 4 == 2), 3)
        for i in range(m + 1): k.ledge(q, t0 + w * i - .05, t0 + w * i + .05, z0, 2.75, .1, orange if c else dark)
        for z in (z0, 2.7): k.ledge(q, t0 - .05, t1 + .05, z - .03, z + .06, .1, orange if c else dark)
    glaze(f, 1.6, 3.9, .15, 2); pane(k, f, 5.2, 6.3, .1, 2.6, .08, 1, 3); glaze(f, 6.4, L - .5, .55, 5); glaze(side, .5, side[7] - .5, .55, 3)
    for t in (5.15, 6.35): k.ledge(f, t - .06, t + .06, 0, 2.75, .12, orange)
    g = ahead(f, .38); slab(k, f, [(8.3, H + .2), (13.2, H + .2), (13.2, H + 1.2), (8.3, H + 1.2)], .3, .62, dark); title(k, f, 10.75, H + .8, .3, 'LVIV', white, .66); title(k, f, 10.75, H + .28, .36, 'CROISSANTS', white, .66); s2 = side[7] / 2; slab(k, side, [(s2 - 1.9, H + .25), (s2 + 1.9, H + .25), (s2 + 1.9, H + 1.1), (s2 - 1.9, H + 1.1)], .3, .62, dark); title(k, side, s2, H + .7, .26, 'LVIV', white, .66); title(k, side, s2, H + .36, .22, 'CROISSANTS', white, .66)
    k.ledge(f, -.2, L + .2, -3, -.02, 1.3, stone)
    if k.detail:
        for i in range(5): t = 8.6 + i * 1.05; box(k.W, P(t, .75, H + 1.5), (.09, .12, .05), dark, turn(f), k.L); bar(k, P(t, .2, H + 1.4), P(t, .75, H + 1.52), .015, .015, dark)
        k.glow += [P(5.7, 1.3, 2.4), P(10.5, 1.3, 2.3), at(side)(s2, 1.3, 2.3), P(10.7, 1.5, H + .9)]

# ---------- Vin&Gret, вулиця Герасима Кондратьєва, 8 (стилобат під чотирнадцятиповерхівкою) ----------
def vingret(k, b):
    beige, brown, grey, stone, blue, gold, dark, white = map(lin, ('#cdbfa4', '#4e2f24', '#a5a7a6', '#77706a', '#3d86ab', '#e2b566', '#262a2d', '#e8e4da')); H = 8.3; ring = clean(b['pts'][0]); k.split = True; k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, grey); f = face(fs, (-176.8, -249.9), (-149.3, -176.9)); g = face(fs, (-200.2, -241.1), (-176.8, -249.9)); L = f[7]; J = 15.4; P = at(f); k.cap(ring, H - .35, lin('#6d6b67'))
    back(k, fs, (f, g), ((1.0, 1.9), (4.6, 1.9)), white)
    def store(q, t0, t1, fascia, band, tint, step=3.9):
        k.ledge(q, t0, t1, 6.75, H + .12, .32, fascia, -.3); k.ledge(q, t0, t1, 3.15, 4.1, .42, band); k.ledge(q, t0, t1, 0, .35, .12, stone); n = max(1, round((t1 - t0) / step)); s = (t1 - t0) / n
        for i in range(n):
            a = t0 + s * i; pane(k, q, a + .3, a + s, .4, 3.1, .06, (i * 2 + 1) % 3 if tint else 1 + (i % 4 == 1), 2 if tint else 3); k.ledge(q, a, a + .34, 0, 3.15, .3, band)
            m = 3
            for j in range(m):
                if tint: k.ledge(q, a + s * j / m + .05, a + s * (j + 1) / m - .03, 4.15, 6.7, .07, shade(blue, .85 + .1 * ((i + j) % 3)))
                else: pane(k, q, a + s * j / m + .05, a + s * (j + 1) / m, 4.15, 6.7, .07, (i + j) % 4, 0)
        if k.detail:
            for i in range(int((t1 - t0) / 1.3)): k.ledge(q, t0 + 1.3 * i, t0 + 1.3 * i + .04, 4.1, 6.75, .12, white)
            for i in range(5): k.ledge(q, t0, t1, 6.95 + i * .26, 6.99 + i * .26, .34, shade(fascia, .8), .3)
    store(f, 0, J, beige, brown, False); store(f, J, L, blue, grey, True); store(g, 0, g[7], beige, brown, False)
    pane(k, f, 9.6, 11.4, .1, 2.75, .14, 0, 3); k.ledge(f, 9.0, 12.0, 2.95, 3.15, 1.3, brown); title(k, f, 4.8, 3.36, .56, 'VIN & GRET', gold, .5); title(k, g, g[7] - 5, 3.36, .56, 'VIN & GRET', gold, .5)
    # літній намет збоку, кущі перед фасадом
    Q = at(g); t0, t1, D, z = 14.6, 23.8, 5.0, -.1; deck(k, g, t0, t1, .5, D, z, lin('#8a5a41'), lin('#8d847a'))
    for a, c in ((t0, 18.4), (20.0, t1)): k.ledge(ahead(g, D), a, c, z, z + .75, .0, lin('#8a5a41'), -.18); box(k.W, Q((a + c) / 2, D - .09, z + .78), ((c - a) / 2, .14, .04), beige, turn(g), k.L)
    for t in (t0 + .09, t1 - .09): box(k.W, Q(t, (D + .5) / 2, z + .38), (.09, (D - .5) / 2, .38), lin('#8a5a41'), turn(g), k.L)
    for t in (t0 + .1, 18.4, 20.0, t1 - .1): lathe(k.W, (*Q(t, D - .1, 0)[:2], 0), [(.07, z), (.07, z + 2.5)], 6, brown, k.L, False)
    c = [Q(t0 - .25, D + .3, z + 2.45), Q(t1 + .25, D + .3, z + 2.45), Q(t1 + .25, .1, z + 2.45), Q(t0 - .25, .1, z + 2.45)]; r0, r1 = Q(t0 + 2.4, 2.6, z + 3.0), Q(t1 - 2.4, 2.6, z + 3.0)
    for q in ([c[0], c[1], r1, r0], [c[1], c[2], r1], [c[2], c[3], r0, r1], [c[3], c[0], r0]): sheet2(k, q, beige, .75)
    for a, e in ((c[0], c[1]), (c[1], c[2]), (c[3], c[0])): sheet2(k, [(*a[:2], a[2] - .3), (*e[:2], e[2] - .3), e, a], lin('#a8977a'))
    for t in (16.2, 18.0, 20.7, 22.3): [table(k, g, t, d, z, lin('#a57748'), lin('#4a352a')) for d in (1.9, 3.8)]
    if k.detail: k.glow += [Q(t, 2.6, z + 2.1) for t in (16.6, 21.6)] + [P(t, 1.7, 2.8) for t in (3.5, 10.5, 24, 40, 56, 72)]

# ---------- готель «Воскресенський», майдан Незалежності, 15 ----------
def hotel(k, b):
    white, trim, roof, stone, red, glass, tin = map(lin, ('#dfe2e0', '#f0f0ec', '#3a3432', '#4a4c50', '#b3262a', '#28323a', '#8d9290')); k.split = True; A, B = (96.0, 614.2), (77.2, 661.8); LL = math.dist(A, B); u = ((B[0] - A[0]) / LL, (B[1] - A[1]) / LL); X = lambda t: (A[0] + u[0] * t, A[1] + u[1] * t); S, E, H1, H2 = 13.2, 30.0, 10.6, 7.3
    src = b['pts'][0]; near = lambda p: min(src, key=lambda q: math.dist(p, q)); c0 = (76.0, 620.5); south = [near(A), X(S), c0, near((78.4, 614.7)), near((75.5, 610.3)), near((88, 602.6))]; north = [X(S), near(B)]; i = src.index(near(B)); arr = src[i + 1:] + src[:i]
    for p in arr:
        if math.dist(p, (78.4, 614.7)) < 1: break
        north.append(p)
    north.append(c0); north = [p for p, q in zip(north, north[1:] + north[:1]) if math.dist(p, q) > .1]
    k.ring(south, -4, 0, stone); k.ring(north, -4, 0, stone); s1, n1 = k.ring(south, 0, H1, white), k.ring(north, 0, H2, white); f, g = face(s1, A, X(S)), face(n1, X(S), B); G = g[7]
    k.belt(s1, 0, .6, .1, stone); out = [q for q in n1 if max(math.dist(q[0], (70.9, 660.2)), math.dist(q[1], (70.9, 660.2))) > 7.6]; k.belt(out, 0, .6, .1, stone); k.belt(s1, H1 - 1.5, H1 - 1.3, .14, trim); k.cornice(s1, H1, trim, .8); k.belt(out, H2 - .3, H2, .4, trim); back(k, s1, (f,), ((1.3, 1.5), (4.4, 1.5), (7.5, 1.4)), trim, 3.2, 1.0); back(k, n1, (g,), ((1.3, 1.6), (4.5, 1.5)), trim, 3.4, 1.1)
    # старий корпус: три поверхи, парапет зі щипцем
    for i in range(5): t = 2.5 + i * 2.15; k.window(f, t, 7.45, 1.0, 1.45, False, (i % 4, 0), trim, deep=.08); k.window(f, t, 4.35, 1.0, 1.45, False, ((i + 2) % 4, 0), trim, deep=.08)
    k.window(f, 9.0, 1.2, 1.5, 1.5, True, (1, 0), trim, deep=.08); k.belt([f], 3.55, 3.75, .1, trim); slab(k, f, [(.1, H1), (S - .1, H1), (S - .1, H1 + .75), (8.6, H1 + .75), (6.6, H1 + 1.95), (4.6, H1 + .75), (.1, H1 + .75)], -.3, .08, white)
    for t in (.4, 4.4, 8.8, S - .4): box(k.W, at(f)(t, -.1, H1 + .5), (.32, .3, .55), trim, turn(f), k.L); box(k.W, at(f)(t, -.1, H1 + 1.1), (.42, .4, .07), stone, turn(f), k.L)
    hip(k, south, H1, 1.8, 4.5, roof, .1); chimneys(k, [at(f)(11.6, -3.4, 0)[:2], at(f)(5.2, -5, 0)[:2]], H1 + .9, 1.9, lin('#6a4438'))
    # довгий корпус: праворуч нова частина з люкарнами
    P = at(g)
    for i in range(6): t = 2.2 + i * 2.55; k.window(g, t, 4.35, 1.05, 1.6, True, ((i * 3) % 4, 0), trim, deep=.08); i in (0, 2, 4, 5) and k.window(g, t, 1.4, 1.05, 1.4, False, (i % 4, 0), trim, deep=.08)
    a0, a1 = 4.8, E - S; k.belt([g], 3.5, 3.68, .08, trim); m = (a0 + a1) / 2; slab(k, g, [(a0, H2), (a1, H2), (a1, H2 + 1.1), (m + 2, H2 + 1.1), (m, H2 + 2.4), (m - 2, H2 + 1.1), (a0, H2 + 1.1)], -.3, .1, white)
    for t in (a0 + .3, m - 2.2, m + 2.2, a1 - .3): box(k.W, P(t, -.1, H2 + .75), (.32, .3, .7), trim, turn(g), k.L); box(k.W, P(t, -.1, H2 + 1.5), (.42, .4, .07), stone, turn(g), k.L)
    b0, b1 = E - S + .3, E - S + 6.6   # проїзд під балконом, що вигинається назовні
    pane(k, g, b0 + .5, b1 - .7, .05, 2.9, .05, 3, 3); [pane(k, g, t - .7, t + .7, 4.2, 6.5, .06, 1, 2) for t in (b0 + 1.6, b0 + 4.2)]
    for z0, z1 in ((3.1, 4.4), (6.7, 7.9)):
        N = 8; pts = [(b0 + (b1 - b0) * j / N, .15 + 1.5 * math.sin(math.pi * j / N) ** .6) for j in range(N + 1)]
        for (t, d), (t2, d2) in zip(pts, pts[1:]): sheet2(k, [P(t, d, z0), P(t2, d2, z0), P(t2, d2, z1), P(t, d, z1)], trim, .7); sheet2(k, [P(t, 0, z0), P(t2, 0, z0), P(t2, d2, z0), P(t, d, z0)][::-1], shade(trim, .7), 1); sheet2(k, [P(t, d, z1 - .15), P(t2, d2, z1 - .15), P(t2, 0, z1 - .15), P(t, 0, z1 - .15)], shade(trim, .8))
    for i in range(3):
        t = b1 + 1.6 + i * 2.75
        for x in (-.62, .62): pane(k, g, t + x - .45, t + x + .45, 4.1, 6.3, .06, (i + 1) % 3, 0); pane(k, g, t + x - .45, t + x + .45, .9, 3.0, .06, i % 3, 0)
        k.ledge(g, t + 1.15, t + 1.6, 0, H2 - .3, .45, trim)
    tw = (70.9, 660.2); far = [p for p in north if math.dist(p, tw) > 7.6]; j = far.index(X(S)) + 1; hip(k, far[:j] + [P(G - 5.4, 0, 0)[:2], tw] + far[j:], H2, 3.0, 3.9, roof, .35)   # довкола вежі даху немає
    for i in range(4):   # люкарни
        t = b1 + .8 + i * 2.75; w, z = .95, H2 + .55; d0, d1 = -.75, -3.0; q = lambda x, d, e: P(t + x, d, z + e); fr = [q(-w, d0, 0), q(w, d0, 0), q(w, d0, 1.0), q(-w, d0, 1.0)]; l = k.near(P(t, .1, H2 - .5)); k.W.poly(fr, [(0, 0)] * 4, [l(p) for p in fr], trim, (*g[6], 0)); e_ = [q(-w - .2, d0 + .2, .95), q(w + .2, d0 + .2, .95), q(0, d0 + .2, 1.75)]; k.W.poly(e_, [(0, 0)] * 3, [l(p) for p in e_], tin, (*g[6], 0)); pane(k, ahead(g, d0), t - w + .15, t + w - .15, z + .1, z + .92, .04, i % 3, 0)
        for s in (1, -1): r = [q((w + .2) * s, d0 + .25, .93), q((w + .2) * s, d1, .93), q(0, d1, 1.75), q(0, d0 + .25, 1.75)]; k.R.poly(r if s > 0 else r[::-1], [(0, 0)] * 4, [l(p) for p in r], tin); r = [q(w * s, d0, 0), q(w * s, d1, 0), q(w * s, d1, 1.0), q(w * s, d0, 1.0)]; k.W.poly(r if s > 0 else r[::-1], [(0, 0)] * 4, [l(p) for p in r], trim)
    # кругла вежа з нахиленим кільцем і шатром
    c, R, Z = (70.9, 660.2), 6.6, 13.2; n = 24; k.drum(*c, R, -4, .6, stone, n); fd, _ = k.drum(*c, R, .6, Z, white, n)
    for q in fd:
        a = math.degrees(math.atan2(q[0][1] - c[1], q[0][0] - c[0])) % 360
        if a < 175 or a > 345:
            for z in (4.6, 8.2): int(a / 15) % 3 and pane(k, q, .1, q[7] - .1, z, z + 1.5, .05, int(a) % 3, 0)
    k.drum(*c, R - .5, Z, Z + .9, glass, n); ro = R + .75; T = [(c[0] + ro * math.cos(math.tau * i / n), c[1] + ro * math.sin(math.tau * i / n)) for i in range(n)]; k.cap(T, Z + 3.0, tin); ringw = k.ring(T, Z + .8, Z + 3.1, trim); l = k.near((c[0] + R, c[1], Z - 1)); v = [(*p, Z + .82) for p in T][::-1]; k.W.poly(v, [(0, 0)] * n, [l(p) for p in v], shade(trim, .6), (0, 0, -1)); k.dome; lathe(k.R, (*c, 0), [(4.2, Z + 3.0), (.05, Z + 6.6)], 10, tin, k.near((c[0] + R, c[1], Z + 2)), False)
    # козирок із червоним написом: від стіни довкола вежі
    pts = [P(G - 8.0, 1.9, 0)[:2]] + [(c[0] + (R + 2.0) * math.cos(math.radians(a)), c[1] + (R + 2.0) * math.sin(math.radians(a))) for a in range(20, 111, 10)]; inn = [P(G - 8.0, 0, 0)[:2]] + [(c[0] + (R - .3) * math.cos(math.radians(a)), c[1] + (R - .3) * math.sin(math.radians(a))) for a in range(20, 111, 10)]
    for a, e, a2, e2 in zip(pts, pts[1:], inn, inn[1:]): sheet2(k, [(*a, 3.2), (*e, 3.2), (*e, 4.2), (*a, 4.2)], trim, .7); sheet2(k, [(*a, 4.15), (*e, 4.15), (*e2, 4.15), (*a2, 4.15)], shade(trim, .8)); sheet2(k, [(*a2, 3.22), (*e2, 3.22), (*e, 3.22), (*a, 3.22)], shade(trim, .55), 1)
    sheet2(k, [(*inn[0], 3.2), (*pts[0], 3.2), (*pts[0], 4.2), (*inn[0], 4.2)], trim); a, e = pts[0], pts[1]; D = math.dist(a, e); q = ((e[0] - a[0]) / D, (e[1] - a[1]) / D); sg = (a, e, 3.2, 4.2, fd[2][4], q, (q[1], -q[0]), D); title(k, sg, D / 2, 3.42, min(.5, D / 14.6), 'ГОТЕЛЬНИЙ КОМПЛЕКС', red, .0)
    for p in (pts[0], pts[4], pts[7]): lathe(k.W, (*p, 0), [(.16, -3), (.16, 3.2)], 10, trim, k.L, False)
    pane(k, g, G - 5.2, G - 2.4, .05, 2.9, .1, 1, 3); k.ledge(g, G - 8, G - .2, -3, -.05, 1.6, stone)
    if k.detail: k.glow += [P(G - 4, 1.2, 2.8), P(G - 5, 3.0, 4.6), P(3, 2, 3), P(10, 2, 3), at(f)(6.5, 2, 3)]

KINDS = dict(shkvarka=shkvarka, oldpub=oldpub, chekhov=chekhov, lviv=lviv, vingret=vingret, hotel=hotel)
