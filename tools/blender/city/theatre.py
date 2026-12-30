"""Театр ім. М. С. Щепкіна на Театральній площі. План і частини з OpenStreetMap, вигляд головного фасаду за фото з Wikimedia Commons (лише для звіряння, список у CREDITS.md).
Висоти пораховано за пропорціями на фото, тил і вікна службового корпусу вигадано."""
import math, random
from geo import lin
from props import box, lathe

A, U, N = (-29.075, -201.155), (-.87276, .48816), (.48816, .87276)   # лівий ріг фасаду, якщо дивитися з площі; U = праворуч уздовж фасаду, N = до площі
WIDE, DEEP, SIDE, BACK = 52.56, 39.72, 3.5, 2.7   # біла коробка й наскільки скло відступає під нею
FLOOR = .9   # підлога входу над рівнем Альтанки: площа має схил, тому праворуч сходинок видно менше
LAMPS, GLYPH = (10.4, 20.9, 31.4, 42.2), {'С': [((.55, .85), (.35, 1)), ((.35, 1), (.1, .85)), ((.1, .85), (.02, .5)), ((.02, .5), (.1, .15)), ((.1, .15), (.35, 0)), ((.35, 0), (.55, .15))], 'Щ': [((0, 1), (0, 0)), ((.35, 1), (.35, 0)), ((.7, 1), (.7, 0)), ((0, 0), (.8, 0)), ((.8, 0), (.8, -.18))],
    'П': [((0, 0), (0, 1)), ((0, 1), (.55, 1)), ((.55, 1), (.55, 0))], '.': [((0, .03), (.09, .03))]}

def build(k, b):
    import sights   # літери спільні з універмагом
    for c, v in GLYPH.items(): sights.GLYPH.setdefault(c, v)
    panel, seam, under, brown, granite, tread, conc, roofc, iron, bronze, metal = map(lin, ('#d8cfbd', '#b0a797', '#b5ad9f', '#30231d', '#7f8284', '#a3a5a4', '#c4bdaf', '#7d7a75', '#1d1e20', '#a87d42', '#8d9090'))
    k.den = 3.2 if k.detail else k.den; F = FLOOR - k.z; Z1, Z2, Z3, Z4 = (F + v for v in (3.55, 6.05, 8.05, 14.65)); R = random.Random(5); part = {p['id']: p['pts'] for p in b['parts']}
    G = lambda t, d: (A[0] + U[0] * t + N[0] * d, A[1] + U[1] * t + N[1] * d); rect = lambda t0, t1, d0, d1: [G(t0, d0), G(t1, d0), G(t1, d1), G(t0, d1)]   # d0 ближче до площі
    P = lambda f, t, d, z: (f[0][0] + f[5][0] * t + f[6][0] * d, f[0][1] + f[5][1] * t + f[6][1] * d, z); lift = lambda d: d if k.detail else d + .18; ang = math.atan2(U[1], U[0])
    def flat(f, t0, t1, z0, z1, d, col): q = [(t0, z0), (t1, z0), (t1, z1), (t0, z1)]; k.W.poly([P(f, t, lift(d), z) for t, z in q], [(t / 4, z / 4) for t, z in q], [k.on(f, P(f, t, 0, z)) for t, z in q], col, (*f[6], 0))
    def pane(f, t0, t1, z0, z1, d, c, row=2):
        e = .014; u0, u1, v0, v1 = c / 4 + e, (c + 1) / 4 - e, .75 - row / 4 + e, 1 - row / 4 - e; q = [(t0, z0, u0, v0), (t1, z0, u1, v0), (t1, z1, u1, v1), (t0, z1, u0, v1)]
        k.G.poly([P(f, t, lift(d), z) for t, z, _, _ in q], [(u, v) for _, _, u, v in q], [k.on(f, P(f, t, 0, z)) for t, z, _, _ in q], (.62, .53, .47), (*f[6], 0))
    def tiles(f, z0, z1):
        """Шви між плитами: довгі горизонтальні ряди, вертикальні через один ряд зі зсувом"""
        if not k.detail: return
        m = round((z1 - z0) / .6); h = (z1 - z0) / m; n = round(f[7] / 1.9); w = f[7] / n
        for j in range(1, m): flat(f, 0, f[7], z0 + h * j - .014, z0 + h * j + .014, .012, seam)
        for j in range(m):
            for i in range(1, n + 1): t = w * (i - .5 * (j % 2)); flat(f, t - .01, t + .01, z0 + h * j, z0 + h * (j + 1), .01, seam) if .1 < t < f[7] - .1 else None
    # ---------- сходи: гранітні уступи по три боки, посередині вдвічі дрібніші сходинки ----------
    k.ring(rect(SIDE, WIDE - SIDE, -BACK, -DEEP), -3, F, granite)
    for i in range(5):
        d, s, z = .4 + 1.2 * i, -.2 - .6 * i, F - .45 * i; q = rect(s, WIDE - s, d, -DEEP + 1); fs = k.ring(q, z - 1.6, z, granite); T = k.top(q); o = [G(SIDE, -BACK), G(WIDE - SIDE, -BACK), G(WIDE - SIDE, -DEEP + 1), G(SIDE, -DEEP + 1)] if not i else rect(s + .6, WIDE - s - .6, d - 1.2, -DEEP + 1)
        for a, c in ((0, 1), (1, 2), (3, 0)): v = [(*q[a], z), (*q[c], z), (*o[c], z), (*o[a], z)]; k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], T, tread)
        if k.detail and i < 4:
            for j in (1, 2): h = .45 * (3 - j) / 3; box(k.W, (*G(WIDE / 2, d + .4 * j - .2), z - .45 + h / 2), (12.5, .2, h / 2), tread, ang, k.L)
    # ---------- скляні стіни входу й фоє в темно-брунатних рамах ----------
    core = rect(SIDE, WIDE - SIDE, -BACK, -DEEP); low, mid = k.ring(core, F, Z1, brown), k.ring(core, Z2, Z3, brown); DOOR = (20.2 - SIDE, 32.4 - SIDE)
    for i in (0, 1, 3):
        f, g = low[i], mid[i]; L = f[7]; n = round(L / 1.55); w = L / n
        for j in range(n):
            t0, t1 = w * j + .04, w * (j + 1) - .04; lit = i == 0 and 9 < j < 20 and j % 4 or R.random() < .12; pane(g, t0, t1, Z2 + .12, Z3 - .1, .03, 1 if lit else 3, 3 if lit else 2)
            if i or not DOOR[0] - .8 < (t0 + t1) / 2 < DOOR[1] + .8: lit = i == 0 and abs((t0 + t1) / 2 - sum(DOOR) / 2) < 11 or R.random() < .15; pane(f, t0, t1, F + .3, Z1 - .08, .03, 1 if lit else 3, 3 if lit else 2)
    f = low[0]; k.ledge(f, DOOR[0], DOOR[1], F, Z1, .5, brown); w = (DOOR[1] - DOOR[0] - .3) / 6
    for j in range(6): t = DOOR[0] + .15 + w * j; pane(f, t + .05, t + w - .05, F + .05, F + 2.5, .54, 1, 3); pane(f, t + .05, t + w - .05, F + 2.6, Z1 - .1, .54, 3)
    if k.detail:
        for j in range(6):   # довгі ручки
            for s in (-.12, .12): t = DOOR[0] + .15 + w * (j + .5) + s; k.ledge(f, t - .02, t + .02, F + .75, F + 1.75, .62, bronze, .57)
    # ---------- два білі пояси: нижній вузький, верхній високий, обидва нависають над склом ----------
    out = rect(0, WIDE, 0, -DEEP); band, slab = k.ring(out, Z1, Z2, panel), k.ring(out, Z3, Z4, panel)
    for z in (Z1, Z3):   # підшивка знизу
        T = k.top(out); down = []
        for a, c in ((0, 1), (1, 2), (3, 0)): v = [(*out[a], z), (*core[a], z), (*core[c], z), (*out[c], z)]; down += [(v[0], v[1], v[2]), (v[0], v[2], v[3])]; k.W.poly(v, [(p[0] / 4, p[1] / 4) for p in v], [T(p) for p in v], under, (0, 0, -1))
        k.proxy.append((down, T.r, T.box, 'down'))
    k.cap(out, Z2, metal); k.cap(out, Z4 - .25, roofc)
    for f in band: tiles(f, Z1, Z2)
    for f in slab: tiles(f, Z3, Z4); k.ledge(f, -.05, f[7] + .05, Z4 - .05, Z4 + .06, .05, metal, -.4)
    # назва на нижньому поясі, маски над нею
    f = band[0]; h = .8; wide = lambda s: sum((max(max(p[0], q[0]) for p, q in sights.GLYPH[c]) + .28) * h for c in s); words = ('ТЕАТР', 'ІМ.', 'М.', 'С.', 'ЩЕПКІНА'); x = 26.2 - (sum(map(wide, words)) + .3 * 4) / 2
    for s in words: sights.sign(k, f, x + wide(s) / 2, Z1 + .95, h, s, bronze); x += wide(s) + .3
    f = slab[0]; l = k.near(P(f, 26.4, 0, Z3 + 1.9)); face = [(-.42, .55), (-.36, .1), (-.2, -.35), (0, -.55), (.2, -.35), (.36, .1), (.42, .55), (0, .45)]
    for t, z, a, s, col in ((25.75, Z3 + 2.0, .3, 1, '#c9a873'), (26.65, Z3 + 1.85, -.25, -1, '#e6d8bd')):   # весела й сумна
        X = lambda p, d: P(f, t + (p[0] * math.cos(a) - p[1] * math.sin(a)) * 1.35, lift(d), z + (p[0] * math.sin(a) + p[1] * math.cos(a)) * 1.35)
        def shape(p, d, c): v = [X(q, d) for q in p]; k.W.poly(v, [(0, 0)] * len(v), [l(q) for q in v], c, (*f[6], 0))
        for half in (face[:4] + face[7:], face[3:]): shape([(p[0] * 1.14, p[1] * 1.12) for p in half], .1 + .01 * s, iron); shape(half, .13 + .01 * s, lin(col))
        for e in (-.18, .18): shape([(e - .1, .17), (e, .11), (e + .1, .17), (e, .25)], .16 + .01 * s, iron)
        m = [(-.2, -.16 + .06 * s), (0, -.2 - .06 * s), (.2, -.16 + .06 * s)]
        for p, q in zip(m, m[1:]): shape([(p[0], p[1] - .05), (q[0], q[1] - .05), (q[0], q[1] + .05), (p[0], p[1] + .05)], .16 + .01 * s, iron)
    # ---------- чотири грона кованих ліхтарів: стояк виходить зі смуги вікон ----------
    warm = lin('#ecd2a0')
    def rod(a, c, r):
        from props import tube
        i = k.W.k; tube(k.W, a, c, r, r, 5 if k.detail else 4, iron); k.W.l[i:] = [lamp(a)] * (k.W.k - i)
    for t in LAMPS:
        f = slab[0]; Q = lambda x, d, z: P(f, t + x, d, Z3 + z); lamp = k.near(Q(0, 0, 2)); rod(Q(0, -BACK, -.75), Q(0, .75, -.75), .07); rod(Q(0, .75, -.8), Q(0, .75, 2.3), .075)
        for x, d, z in ((-1.45, .75, 1.75), (1.45, .75, 1.75), (-.6, .85, .55), (.6, .85, .55), (0, 1.35, 1.2)):   # двоє вгорі обабіч, двоє нижче, один попереду
            top = z + 1.35; rod(Q(0, .75, top - .75 if x else z - .1), Q(x, d, top - .75 if abs(x) > 1 else z - .1), .045)
            if abs(x) > 1: s = x * .72; rod(Q(s, d, top - .75), Q(s, d, top + .2), .04); rod(Q(s, d, top + .2), Q(x, d, top + .2), .04); rod(Q(x, d, top + .2), Q(x, d, top - .15), .03)
            c = (*Q(x, d, 0)[:2], Z3 + z); n = 6; lathe(k.W, c, [(.1, -.12), (.2, 0)], n, iron, lamp, False, ang, True); lathe(k.W, c, [(.19, 0), (.34, .82)], n, warm, lamp, False, ang, True); lathe(k.W, c, [(.42, .82), (.38, .9), (.16, 1.14), (.07, 1.2), (.02, 1.36)], n, iron, lamp, False, ang, True)
            if k.detail:
                for i in range(n): a = ang + math.tau * i / n; rod((c[0] + .2 * math.cos(a), c[1] + .2 * math.sin(a), c[2]), (c[0] + .35 * math.cos(a), c[1] + .35 * math.sin(a), c[2] + .82), .022)
    # ---------- глядацька зала і сценічна вежа ----------
    hall, tower = part['493895754'], [G(14, -47.6), G(38.7, -47.6), G(38.7, -68), G(14, -68)]; H1, H2 = F + 20.2, F + 30
    for q, z0, z1 in ((rect(14, 38.7, -18.2, -47.6), 13, H1), (tower, 13, H2)):
        fs = k.ring(q, z0, z1, conc); k.cap(q, z1 - .2, roofc)
        for f in fs:
            k.ledge(f, -.06, f[7] + .06, z1 - .12, z1 + .05, .06, metal, -.4)
            for j in range(1, int((z1 - z0) / 1.2)) if k.detail else (): flat(f, 0, f[7], z0 + 1.2 * j - .02, z0 + 1.2 * j + .02, .012, seam)
    f = fs[0]; k.ledge(f, 5, 20, H2 - 3.2, H2 - 1.5, lift(.2), lin('#26272d'))   # темна решітка вгорі вежі
    if k.detail:
        for i in range(12): t = 5.1 + 14.8 * i / 12; k.ledge(f, t, t + .08, H2 - 3.2, H2 - 1.5, .28, lin('#45474f'))
        for t in (.5, 24.2):
            for x, h in ((0, 3.6), (.5, 2.6)): c = P(f, t + x - .25, -.6, H2 + h / 2); box(k.W, c, (.045, .045, h / 2), iron, ang, k.L); box(k.W, (*c[:2], H2 + h - .6), (.1, .08, .5), lin('#c9cccd'), ang, k.L)
        for t, d, s in ((8, -26, 1.2), (44, -30, 1.5), (45, -18, 1)): box(k.W, (*G(t, d), Z4 + s * .3), (s, s * .7, s * .55), lin('#a3a5a4'), ang, k.L)
    # ---------- службовий корпус позаду ----------
    ring = part['44722913']; H = 14.1; k.cap(ring, H - .25, roofc); far = lambda p: (p[0] - A[0]) * N[0] + (p[1] - A[1]) * N[1]
    for a, c in zip(ring, ring[1:] + ring[:1]):
        if max(far(a), far(c)) > -DEEP - .3 and min(far(a), far(c)) > -DEEP - .3: continue   # спільна стіна з фасадною частиною
        f = k.wall(a, c, 0, H, conc); k.wall(a, c, -3, 0, granite); L = f[7]; k.belt([f], 0, .7, .08, granite); k.ledge(f, -.06, L + .06, H - .12, H + .05, .06, metal, -.4)
        if L < 5: continue
        n = int((L - 1.4) // 3.3); s = L / max(1, n); gate = L > 20 and far(a) < -80
        for j in range(n):
            for m in range(4):
                if gate and m < 2 and abs(j - (n - 1) / 2) < 1: continue
                k.window(f, s * (j + .5), 1.3 + 3.3 * m, 1.7, 1.55, False, (R.choice((0, 0, 1, 2, 3)), 1), conc)
        if gate: k.ledge(f, L / 2 - 2.2, L / 2 + 2.2, 0, 4.6, lift(.1), metal); [flat(f, L / 2 - 2.1, L / 2 + 2.1, .6 * j, .6 * j + .05, .12, iron) for j in range(1, 8) if k.detail]; k.ledge(f, L / 2 - 2.8, L / 2 + 2.8, 4.9, 5.1, 1.4, metal)   # ворота для декорацій
    if k.detail: k.glow += [(*G(t, -.9), Z1 - .5) for t in (6, 14, 22, 30.5, 38.5, 46.5)] + [(*G(t, d), Z1 - .5) for t in (1.3, WIDE - 1.3) for d in (-10, -22)] + [(*G(t, 1.9), Z3 + 1.6) for t in LAMPS]
