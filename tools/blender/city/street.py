"""Вуличні споруди, що стоять на землі: огорожа посеред Покровської площі із сітілайтами, тераса Макдоналдса.
За Google Street View 2015 року (лише для звіряння). G = сітка землі блоку, one(p) = місце в карті світла, H(p) = висота землі."""
import math
from geo import lin
from props import box, lathe, tube, TAU

RUST, STEEL, CONC, WOOD = '#3b2f28', '#2f3436', '#9b9890', '#7b5a3c'
PANEL, LIGHT = 2.35, 1.9   # секція огорожі й місце під сітілайт, м
def quad(G, q, col, l):
    """Чотирикутник з обох боків"""
    for p in (q, q[::-1]): G.poly(p, [(0, 0)] * 4, [l] * 4, col)

def fan(G, Q, w, l):
    """Секція: рама з вигнутим верхом, віяло з дев'яти прутів, дуги між ними, завитки внизу. Q(t, z) = точка на площині секції"""
    c = lin(RUST); a = w / 2 - .06; z0 = .3; top = lambda x: .98 + .12 * (1 - (x / a) ** 2)
    def bar(p, r=.012):
        for (x0, y0), (x1, y1) in zip(p, p[1:]):
            d = math.hypot(x1 - x0, y1 - y0) or 1; e, f = -(y1 - y0) / d * r, (x1 - x0) / d * r; quad(G, [Q(x0 - e, y0 - f), Q(x1 - e, y1 - f), Q(x1 + e, y1 + f), Q(x0 + e, y0 + f)], c, l)
    arc = lambda r, h, t0, t1, n: [(r * math.cos(t0 + (t1 - t0) * i / n), z0 + h * math.sin(t0 + (t1 - t0) * i / n)) for i in range(n + 1)]
    bar([(-a, z0), (a, z0)], .016); bar([(x, top(x)) for x in [-a + 2 * a * i / 8 for i in range(9)]], .018)
    for s in (-1, 1): bar([(s * a, z0 - .04), (s * a, top(a))], .016)
    A = [math.pi * (i + 1) / 10 for i in range(9)]; tip = []
    for t in A:   # прут від середини низу до рами
        u, v = math.cos(t), math.sin(t); r = .1
        while r < 2 and abs(u * r) < a and z0 + v * r < top(u * r): r += .02
        tip.append(r); bar([(u * .08, z0 + v * .08), (u * r, z0 + v * r)], .01)
    bar(arc(a * .78, .56, 0, math.pi, 12), .012)
    for i in range(8):   # фестони між прутами
        t0, t1 = A[i], A[i + 1]; m = (t0 + t1) / 2; r = .30; bar([(r * math.cos(t0), z0 + r * math.sin(t0)), (r * 1.28 * math.cos(m), z0 + r * 1.28 * math.sin(m)), (r * math.cos(t1), z0 + r * math.sin(t1))], .009)
    for s in (-1, 1): bar([(s * (.17 + .07 * (1 - k / 9) * math.cos(.9 * k)), z0 + .085 + .07 * (1 - k / 9) * math.sin(.9 * k)) for k in range(8)], .009)

POSTERS = [('#2c6fb3', '#f0c531', '#f3efe2'), ('#e9e4d6', '#b5482f', '#2d3a44'), ('#3b7a57', '#f1e6c8', '#f1e6c8'), ('#b9352c', '#f4ead2', '#f4ead2'), ('#efd9a7', '#35506e', '#35506e')]
def citylight(G, c, A, z, n, l):
    """Тумба з рамою. Плакати вигадані, без написів: коло або смуги й кілька рисок замість тексту"""
    u, m = (math.cos(A), math.sin(A)), (-math.sin(A), math.cos(A)); f = lambda p: l; fr = lin(RUST)
    box(G, (*c, z + .36), (.3, .1, .36), tuple(v * .7 for v in fr), A, f); box(G, (*c, z + 1.62), (.66, .085, .92), fr, A, f); bg, fg, tx = map(lin, POSTERS[n % len(POSTERS)])
    for s in (1, -1):
        P = lambda x, y, d: (c[0] + u[0] * x * s + m[0] * d * -s, c[1] + u[1] * x * s + m[1] * d * -s, z + 1.62 + y); nn = (-m[0] * s, -m[1] * s, 0)
        flat = lambda pts, d, col: G.poly([P(x, y, d) for x, y in pts], [(0, 0)] * len(pts), [l] * len(pts), col, nn); rect = lambda x0, y0, x1, y1, d, col: flat([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], d, col)
        rect(-.57, -.83, .57, .83, .093, bg)
        if n % 2: rect(-.57, .05, .57, .83, .099, fg)
        else: flat([(.36 * math.cos(TAU * i / 20), .28 + .36 * math.sin(TAU * i / 20)) for i in range(20)], .099, fg)
        for y, w in ((-.3, .44), (-.43, .34), (-.62, .4), (-.69, .4)): rect(-w, y - (.04 if y > -.5 else .015), w, y + (.04 if y > -.5 else .015), .099, tx)

def pole(G, c, A, z, l):
    """Бетонна опора освітлення з двома ріжками над обома проїзними частинами"""
    f = lambda p: l; lathe(G, (*c, z - .3), [(.19, 0), (.15, 4), (.11, 9.2)], 10, lin(CONC), f, True)
    for s in (1, -1):
        o = (-math.sin(A) * s, math.cos(A) * s); i = G.k; tube(G, (*c, z + 8.7), (c[0] + o[0] * 1.3, c[1] + o[1] * 1.3, z + 9.7), .035, .03, 6, lin('#7f8385')); G.l[i:] = [l] * (G.k - i); box(G, (c[0] + o[0] * 1.6, c[1] + o[1] * 1.6, z + 9.72), (.12, .36, .06), lin('#8b8f91'), A, f)

def fence(G, line, one, H, mine, rail):
    """Уздовж ламаної: дві секції, сітілайт, дві секції... Замість кожного восьмого проміжку стоїть опора. rail(a, b, низ, верх) = тверде тіло"""
    S = [0]
    for a, b in zip(line, line[1:]): S.append(S[-1] + math.dist(a, b))
    def at(s):
        for i in range(len(line) - 1):
            if s <= S[i + 1] or i == len(line) - 2: a, b = line[i], line[i + 1]; t = (s - S[i]) / (S[i + 1] - S[i]); return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    unit = PANEL * 2 + LIGHT; n = max(1, round((S[-1] - PANEL * 2) / unit)); k = S[-1] / (n * unit + PANEL * 2); cells = ([PANEL, PANEL, LIGHT] * n + [PANEL, PANEL]); s = 0; c = lin(RUST); post = []
    for i, w in enumerate(cells):
        w *= k; a, b = at(s), at(s + w); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); post.append((a, i % 12 == 5)); s += w
        if i == len(cells) - 1: post.append((b, False))
        if not mine(m): continue
        A = math.atan2(b[1] - a[1], b[0] - a[0]); l = one(m); za, zb = H(a), H(b); rail(a, b, min(za, zb) - .3, max(za, zb) + 1.15)
        if i % 3 == 2: citylight(G, m, A, (za + zb) / 2, i // 3, l); e = .7 / w; rail(*[(m[0] + (b[0] - a[0]) * q, m[1] + (b[1] - a[1]) * q) for q in (-e, e)], min(za, zb), max(za, zb) + 2.5)
        else: fan(G, lambda t, z: (m[0] + math.cos(A) * t, m[1] + math.sin(A) * t, za + (zb - za) * (t / w + .5) + z), w, l)
    A = math.atan2(line[-1][1] - line[0][1], line[-1][0] - line[0][0])
    for p, tall in post:
        if not mine(p): continue
        z = H(p); l = one(p); f = lambda q: l
        if tall: pole(G, p, A, z, l); e = (math.cos(A) * .17, math.sin(A) * .17); rail((p[0] - e[0], p[1] - e[1]), (p[0] + e[0], p[1] + e[1]), z, z + 9)
        else: box(G, (*p, z + .57), (.03, .03, .6), c, A, f); lathe(G, (*p, z + 1.17), [(.02, 0), (.045, .04), (.045, .07), (1e-5, .12)], 6, c, f, False)

def terrace(G, ring, one, H, rail):
    """Літня тераса: низький мур із поруччям, червоні парасолі, столики. ring: чотири кути, перша й остання точки біля стіни будинку"""
    a, b, c, d = ring; mix = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); at = lambda x, y: mix(mix(a, d, x), mix(b, c, x), y); stone, steel, red, white = lin('#8f8a80'), lin(STEEL), lin('#c3202a'), lin('#e8e4da')
    for p, q in ((a, b), (b, c), (c, d)):
        L = math.dist(p, q); A = math.atan2(q[1] - p[1], q[0] - p[0]); n = max(1, round(L / 2))
        for i in range(n):
            e, g = mix(p, q, i / n), mix(p, q, (i + 1) / n); m = mix(e, g, .5); z = (H(e) + H(g)) / 2; l = one(m); f = lambda v: l; w = L / n / 2
            if (p, i) == (b, n // 2): continue   # вхід
            box(G, (*m, z + .12), (w + .01, .14, .32), stone, A, f); box(G, (*m, z + .98), (w, .02, .025), steel, A, f); box(G, (*m, z + .72), (w, .012, .012), steel, A, f); box(G, (*e, z + .7), (.02, .02, .3), steel, A, f); rail(e, g, z - .3, z + 1)
    nx, ny = max(1, int(math.dist(a, d) // 3.1)), max(1, int(math.dist(a, b) // 3.1)); side = math.atan2(d[1] - a[1], d[0] - a[0])
    for i in range(nx):
        for j in range(ny):
            p = at((i + .5) / nx, (j + .5) / ny); z = H(p); l = one(p); f = lambda v: l; R = 1.38; v = [(p[0] + R * math.cos(TAU * k / 8), p[1] + R * math.sin(TAU * k / 8), z + 2.12) for k in range(8)]; top = (*p, z + 2.72)
            for k in range(8):
                q = [v[k], v[(k + 1) % 8], top]; col = red if (k + 1) % 4 else white; G.poly(q, [(0, 0)] * 3, [l] * 3, col); G.poly(q[::-1], [(0, 0)] * 3, [l] * 3, tuple(e * .6 for e in col)); quad(G, [(*v[k][:2], z + 1.95), (*v[(k + 1) % 8][:2], z + 1.95), v[(k + 1) % 8], v[k]], col, l)
            lathe(G, (*p, z), [(.025, 0), (.025, 2.75)], 6, white, f, True); lathe(G, (*p, z), [(.42, .7), (.42, .74)], 12, white, f, True); lathe(G, (*p, z), [(.24, 0), (.24, .08)], 10, stone, f, True)
            for k in range(3):   # стільці
                t = side + TAU * k / 3 + i; o = (math.cos(t), math.sin(t)); q = (p[0] + o[0] * .78, p[1] + o[1] * .78); box(G, (*q, z + .43), (.2, .2, .02), steel, t, f); box(G, (q[0] + o[0] * .2, q[1] + o[1] * .2, z + .66), (.015, .2, .2), steel, t, f)
                for x, y in ((-.17, -.17), (-.17, .17), (.17, -.17), (.17, .17)): box(G, (q[0] + o[0] * x - o[1] * y, q[1] + o[1] * x + o[0] * y, z + .21), (.012, .012, .21), steel, t, f)
            rail((p[0] - .35, p[1]), (p[0] + .35, p[1]), z, z + 2)

def boulder(G, c, z, r, h, one):
    """Камінь на бруківці перед «Мануфактурою»: груба брила з пласкими гранями"""
    l = one(c); f = lambda p: l; box(G, (*c, z - .1), (2.6, 1.7, .16), lin('#9a8f86'), -.56, f); n = 9; col = lin('#b39a76'); rows = []
    for j, (q, y) in enumerate(((.98, 0), (1.06, .3), (.95, .68), (.7, .97))): rows.append([(c[0] + r * q * (1 + .16 * math.sin(i * 2.6 + j * 1.7)) * math.cos(TAU * i / n + .12 * j), c[1] + r * q * .8 * (1 + .16 * math.sin(i * 3.9 + j)) * math.sin(TAU * i / n + .12 * j), z + h * y * (1 + (.09 * math.sin(i * 1.9) if j else 0))) for i in range(n)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            k = (i + 1) % n; v = (.86, 1.05, .95)[(i + len(a)) % 3]
            for q in ((a[i], a[k], b[k]), (a[i], b[k], b[i])): G.poly(list(q), [(p[0] / 2, p[2] / 2) for p in q], [l] * 3, tuple(e * v for e in col))
    m = tuple(sum(p[i] for p in rows[-1]) / n for i in (0, 1, 2))
    for i in range(n): G.poly([rows[-1][i], rows[-1][(i + 1) % n], (*m[:2], m[2] + .12)], [(0, 0)] * 3, [l] * 3, col)
