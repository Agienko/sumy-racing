"""Обласна наукова бібліотека («Квітка лотосу»), Героїв Сумщини, 10. План, цоколь і ліхтар на даху з OpenStreetMap, вигляд за відкритими фото, лише для звіряння (CREDITS.md).
Висоти пораховано за пропорціями на фото: у OSM верх 15 м, на знімках виходить близько 20. Два задні фасади зроблено такими самими, як передні."""
import math, random
from geo import lin
from mcd import inset
from parts import hip, pane, shade, turn

OUT = [(271.885, 256.612), (232.147, 281.793), (206.813, 241.836), (246.551, 216.655)]    # край плити; сторона 0 дивиться на сквер, там головний вхід, сторона 3 на Героїв Сумщини
CORE = [(259.489, 253.129), (233.6, 269.531), (217.715, 244.484), (243.603, 228.071)]     # темний цоколь
LAMP = [(251.563, 251.36), (236.113, 261.141), (226.658, 246.242), (242.108, 236.45)]     # скляний ліхтар над вестибюлем
IN, N = 1.4, 7                                  # наскільки стіна відступає від краю плити; прогонів на фасад
B, S1, T1, S2, T2, Q, TOP = 3.8, 5.7, 7.6, 9.4, 11.1, 11.4, 19.6   # низ плити, підвіконня й верх двох рядів вікон, низ і верх «пелюсток»
FLOOR, BACK, RUN, WIDE = 4.4, 3.4, 8.1, 2.3     # поріг входу, глибина порталу, виліт сходів, пів ширини маршу
PETAL = [(.15, Q), (.55, Q + .2), (.8, Q + .7), (.9, 12.8), (1.32, 16.4), (1.7, TOP)]     # профіль: (виліт від стіни, висота)
GLYPH = {'О': [((.15, 0), (0, .3)), ((0, .3), (0, .7)), ((0, .7), (.15, 1)), ((.15, 1), (.45, 1)), ((.45, 1), (.6, .7)), ((.6, .7), (.6, .3)), ((.6, .3), (.45, 0)), ((.45, 0), (.15, 0))], 'Б': [((0, 0), (0, 1)), ((0, 1), (.52, 1)), ((0, .56), (.45, .56)), ((.45, .56), (.58, .3)), ((.58, .3), (.45, 0)), ((.45, 0), (0, 0))],
    'Л': [((0, 0), (.3, 1)), ((.3, 1), (.6, 0))], 'С': [((.55, .85), (.35, 1)), ((.35, 1), (.1, .85)), ((.1, .85), (.02, .5)), ((.02, .5), (.1, .15)), ((.1, .15), (.35, 0)), ((.35, 0), (.55, .15))]}

def build(k, b):
    import sights   # літери спільні з універмагом
    for c, v in GLYPH.items(): sights.GLYPH.setdefault(c, v)
    conc, grime, panel, stone, dark, soffit, frame, tread, cheek, roofc, bronze = map(lin, ('#cbc8bd', '#918e86', '#d2cfc5', '#3c3d40', '#2c2d30', '#8f8c84', '#5a2f22', '#6d6b68', '#c9c0b4', '#77746e', '#5e4d3a'))
    k.split = True; k.den = 3.0 if k.detail else k.den; R = random.Random(10); wall = inset(OUT, IN); crown = inset(OUT, IN - 1.3); down3 = lambda q: [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    P = lambda f, t, d, z: (f[0][0] + f[5][0] * t + f[6][0] * d, f[0][1] + f[5][1] * t + f[6][1] * d, z)
    def ghost(a, c, z0, z1):
        """Стіна лише для карти світла: «пелюстки» беруть світло звідси"""
        L = math.dist(a, c); u = ((c[0] - a[0]) / L, (c[1] - a[1]) / L); r = k.atlas.rect(L, z1 - z0, k.den); f = (a, c, z0, z1, r, u, (u[1], -u[0]), L); k.proxy.append((a, c, z0, z1, r)); return f
    def ceiling(q, T, col): k.W.poly(q, [(p[0] / 4, p[1] / 4) for p in q], [T(p) for p in q], col, (0, 0, -1))   # q за годинниковою стрілкою, якщо дивитися згори

    # ---------- цоколь, плита, що нависає, балки під нею ----------
    base = k.ring(CORE, -3, B, stone); slab_ = k.top(OUT); under = k.top(OUT); low = []
    for i in range(4):
        j = (i + 1) % 4; q = [(*OUT[i], B), (*CORE[i], B), (*CORE[j], B), (*OUT[j], B)]; low += down3(q); ceiling(q, under, soffit)
    k.proxy.append((low, under.r, under.box, 'down'))
    for i, f in enumerate(base):
        L = f[7]; k.belt([f], -.2, .35, .12, dark)
        for j in range(N + 1):
            t = L * (j + .03) / (N + .06); k.ledge(f, t - .38, t + .38, -.5, B - .02, .28, shade(stone, 1.25))
            if j < N and k.detail and not (i == 0 and j == 3): pane(k, f, t + L / N * .28, t + L / N * .72, 2.75, 3.2, .04, 0, 2)
        if i == 3:   # службові двері з боку вулиці, ближче до рогу
            t = L * 5.5 / N; k.ledge(f, t - 1.12, t + 1.12, .3, 2.72, .08, dark); pane(k, f, t - 1, t + 1, .35, 2.6, .1, 0, 3)
            for s in range(2): k.ledge(f, t - 1.6 - .3 * s, t + 1.6 + .3 * s, -.6, .33 - .16 * s, 1.1 + .35 * s, tread)

    # ---------- чотири фасади ----------
    top = k.top(crown); flat = k.tess([[(*p, 0) for p in crown]]); k.proxy.append(([tuple((*crown[i], TOP) for i in t) for t in flat], top.r, top.box))
    v = [(*p, TOP - .03) for p in wall]; k.R.poly(v, [(p[0] / 2.4, p[1] / 4) for p in v], [top(p) for p in v], roofc)
    for i in range(4):
        a, c, oa, oc = wall[i], wall[(i + 1) % 4], OUT[i], OUT[(i + 1) % 4]; L = math.dist(a, c); s = L / N; u = ((c[0] - a[0]) / L, (c[1] - a[1]) / L); n = (u[1], -u[0]); X = lambda t, d=0: (a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d); door = i == 0; D0, D1 = 3 * s + .5, 4 * s - .5
        k.wall(a, c, Q, TOP, conc)   # стіна за «пелюстками» окремо: у ній темно, і ця темрява не має натікати на нижні поверхи
        pieces = [(0, k.wall(a, c, S1 - .1, Q, conc))] if not door else [(0, k.wall(a, X(D0), S1 - .1, Q, conc)), (D1, k.wall(X(D1), c, S1 - .1, Q, conc)), (D0, k.wall(X(D0), X(D1), T1, Q, conc))]; edge = []
        def on(t): q = pieces[2] if door and D0 < t < D1 else pieces[1] if door and t >= D1 else pieces[0]; return q[1], q[0]
        def ledge(t0, t1, z0, z1, d, col, d0=0): f, o = on((t0 + t1) / 2); k.ledge(f, t0 - o, t1 - o, z0, z1, d, col, d0)
        for t0, t1 in ((-IN, D0), (D1, L + IN)) if door else ((-IN, L + IN),):
            edge.append((t0, t1, k.wall(X(t0, IN), X(t1, IN), B, S1, panel))); v = [(*X(t, d), S1) for t, d in ((t0, IN), (t1, IN), (min(t1, L), 0), (max(t0, 0), 0))]; k.proxy.append((down3(v), slab_.r, slab_.box)); k.R.poly(v, [(p[0] / 2.4, p[1] / 4) for p in v], [slab_(p) for p in v], conc)
        def window(t0, t1, z0, z1, d=.05):
            """Три стулки в червоно-брунатних рамах; за освітленими видно полиці"""
            f, o = on((t0 + t1) / 2); pane(k, f, t0 - o, t1 - o, z0, z1, d, R.choice((0, 0, 0, 1, 2)), 2)
            if not k.detail: return
            w = (t1 - t0) / 3; h = z0 + (z1 - z0) * .3
            for t in (t0, t0 + w, t1 - w, t1): ledge(t - .06, t + .06, z0, z1, d + .07, frame)
            for z in (z0 + .05, z1 - .05): ledge(t0, t1, z - .05, z + .05, d + .07, frame)
            for t in (t0, t1 - w): ledge(t, t + w, h - .035, h + .035, d + .05, frame)
        g = ghost(X(-1.3, 1.3), X(L + 1.3, 1.3), Q, TOP); lit = lambda p: k.on(g, p); V = lambda t, d, z: (*X(t, d), z)
        def poly(q, col): v = [V(*p) for p in q]; k.W.poly(v, [(p[0] / 4, (p[2] + p[1]) / 4) for p in q], [lit(p) for p in v], col)
        for j in range(N):
            t0, t1, tc = s * j + .5, s * (j + 1) - .5, s * (j + .5); window(t0, t1, S2, T2); ledge(t0, t1, T2, Q + .25, .3, conc)
            if door and j == 3:   # назва над порталом
                ledge(t0, t1, T1, S2, .95, panel); f, o = on(tc); f = (X(D0, .84), X(D1, .84), *f[2:])
                for z, h, w in ((8.75, .4, 'ОБЛАСНА'), (8.4, .22, 'НАУКОВА'), (7.8, .44, 'БІБЛІОТЕКА')): sights.sign(k, f, tc - o, z, h, w, bronze)
            else: window(t0, t1, S1, T1); ledge(t0, t1, T1, 8.15, .3, shade(conc, .9)); ledge(t0, t1, 8.15, S2, .65, panel)
            # «пелюстка»: гнутий низ, похилий лоб, глибока ніша з вікном
            h, m, w = s * .41, 2.15, 1.7; e0, e1 = tc - h, tc + h
            for (d0, z0), (d1, z1) in zip(PETAL, PETAL[1:]):
                for x0, x1 in ((e0, tc - m), (tc + m, e1)) if z0 == 12.8 else ((e0, e1),): poly([(x0, d0, z0), (x1, d0, z0), (x1, d1, z1), (x0, d1, z1)], conc)
            side = [(0, Q)] + PETAL + [(0, TOP)]; poly([(e0, d, z) for d, z in side], shade(conc, .85)); poly([(e1, d, z) for d, z in side[::-1]], shade(conc, .85))
            poly([(e0, 1.7, TOP), (e1, 1.7, TOP), (e1, 0, TOP), (e0, 0, TOP)], roofc); (d0, z0), (d1, z1) = PETAL[3:5]; y0, y1, r = 13.2, 15.4, .12
            poly([(tc - m, d0, z0), (tc + m, d0, z0), (tc + w, r, y0), (tc - w, r, y0)], conc); poly([(tc - w, r, y1), (tc + w, r, y1), (tc + m, d1, z1), (tc - m, d1, z1)], shade(conc, .6))
            poly([(tc - w, r, y0), (tc - w, r, y1), (tc - m, d1, z1), (tc - m, d0, z0)], shade(conc, .75)); poly([(tc + w, r, y0), (tc + w, r, y1), (tc + m, d1, z1), (tc + m, d0, z0)][::-1], shade(conc, .75))
            window(tc - w, tc + w, y0, y1, r + .02); k.ledge(g, tc + 1.3 - .55, tc + 1.3 + .55, 11.85, 13.0, .2, panel, -.7)   # лоток для квітів під нішею
            if k.detail: k.ledge(g, e0 + 1.3 - .04, e1 + 1.3 + .04, TOP - .02, TOP + .1, .46, shade(roofc, .8), .1)
        for j in range(1, N):   # стовпи між прогонами: унизу виступають, угорі ховаються між «пелюстками»
            t = s * j; ledge(t - .5, t + .5, S1 - .1, Q + .3, .8, conc); k.ledge(g, t + .7, t + 1.9, Q, TOP - .35, -.85, grime, -1.3)
        for t, m in ((0, 1), (L, -1)):   # ріг: стовп, що вгорі розходиться назовні
            lo, hi = [(lambda p: ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]))(inset(OUT, IN - e)[i if m > 0 else (i + 1) % 4]) for e in (.8, 1.55)]; x0, x1, Z = t + .42 * m, t + .3 * m, TOP - .25
            for (p, x, z), (q, y, w) in (((lo, x0, S1 - .1), (lo, x0, Q)), ((lo, x0, Q), (hi, x1, Z))): poly([(*p, z), (x, p[1], z), (y, q[1], w), (*q, w)][::m], conc); poly([(x, 0, z), (x, p[1], z), (y, q[1], w), (y, 0, w)][::-m], shade(conc, .8))
            poly([(*hi, Z), (x1, hi[1], Z), (x1, 0, Z), (t, 0, Z)][::m], roofc)
        # балки: тягнуться від цоколя, на краю плити закінчуються потрійними зубами
        deep = -(math.dist(OUT[i], OUT[(i + 1) % 4]) - math.dist(CORE[i], CORE[(i + 1) % 4])) / 2 + IN - .4
        for j in range(1, N):
            t = s * j; T = lambda q: [under(p) for p in q]; q = [(deep, 2.5), (IN, 3.3), (IN, B), (deep, B)]
            for x, o in ((t - .42, 1), (t + .42, -1)): v = [V(x, d, z) for d, z in q][::o]; k.W.poly(v, [(0, 0)] * 4, T(v), shade(soffit, .85))
            v = [V(t - .42, deep, 2.5), V(t + .42, deep, 2.5), V(t + .42, IN, 3.3), V(t - .42, IN, 3.3)]; k.W.poly(v, [(0, 0)] * 4, T(v), shade(soffit, .8)); v = [V(t + .42, deep, 2.5), V(t - .42, deep, 2.5), V(t - .42, deep, B), V(t + .42, deep, B)]; k.W.poly(v, [(0, 0)] * 4, T(v), shade(soffit, .8))
            for x, z0, z1, d in ((-.42, 3.35, 4.55, 1.85), (0, 3.15, 4.75, 2.05), (.42, 3.35, 4.55, 1.85)): e0, _, f = min(edge, key=lambda e: max(e[0] - t, t - e[1])); k.ledge(f, t + x - .15 - e0, t + x + .15 - e0, z0, z1, d - IN, conc, -.2)
        if not door: continue

        # ---------- портал і парадні сходи ----------
        F = FLOOR; room = [k.wall(X(D0), X(D0, -BACK), B, T1, conc), k.wall(X(D0, -BACK), X(D1, -BACK), F, T1, dark), k.wall(X(D1, -BACK), X(D1), B, T1, conc)]; k.wall(X(D0, IN), X(D0, .8), B, S1, panel); k.wall(X(D1, .8), X(D1, IN), B, S1, panel); f = room[1]; W = f[7]
        for q in range(4): x = W * q / 4; pane(k, f, x + .08, x + W / 4 - .08, F + .05, F + 2.35, .05, 1, 3); pane(k, f, x + .08, x + W / 4 - .08, F + 2.42, T1 - .08, .05, 1, 2)
        C = k.top([X(D0, 0), X(D1, 0), X(D1, -BACK), X(D0, -BACK)]); q = [V(D0, 0, T1), V(D0, -BACK, T1), V(D1, -BACK, T1), V(D1, 0, T1)]; k.proxy.append((down3(q), C.r, C.box, 'down')); ceiling(q, C, soffit)
        tc = L / 2; E = 1.0; M = k.top([X(D0, IN), X(D1, IN), X(D1, -BACK), X(D0, -BACK)]); q = [V(D0, IN, F), V(D1, IN, F), V(D1, -BACK, F), V(D0, -BACK, F)]; k.tris(down3(q), M, tread)
        A = k.top([X(tc - WIDE - .4, E), X(tc + WIDE + .4, E), X(tc + WIDE + .4, E + RUN), X(tc - WIDE - .4, E + RUN)]); q = [V(tc - WIDE - .4, E + RUN, 0), V(tc + WIDE + .4, E + RUN, 0), V(tc + WIDE + .4, E, F), V(tc - WIDE - .4, E, F)]; k.proxy.append((down3(q), A.r, A.box))
        def lay(q, col): v = [V(*p) for p in q]; k.W.poly(v, [(p[0] / 4, p[1] / 4) for p in q], [A(p) for p in v], col)
        m = 27 if k.detail else 9; dz, dd = F / m, RUN / m
        for q in range(m + 2 if k.detail else m + 1):   # нижче підлоги теж: земля тут на 20-30 см нижча
            z, d = F - dz * q, E + dd * (q + 1); lay([(tc - WIDE, d, z - dz), (tc + WIDE, d, z - dz), (tc + WIDE, d, z), (tc - WIDE, d, z)], shade(tread, .75)); lay([(tc - WIDE, d, z), (tc + WIDE, d, z), (tc + WIDE, d - dd, z), (tc - WIDE, d - dd, z)], tread)
        lay([(tc - WIDE, d, -1.5), (tc + WIDE, d, -1.5), (tc + WIDE, d, z - dz), (tc - WIDE, d, z - dz)], shade(tread, .75)); end = E + RUN + .95
        for x0, x1 in ((tc - WIDE - .4, tc - WIDE), (tc + WIDE, tc + WIDE + .4)):   # світлі бічні стінки
            q = [(E - .3, -1.5), (end, -1.5), (end, .55), (E, F + .95), (E - .3, F + .95)]; lay([(x0, *p) for p in q], cheek); lay([(x1, *p) for p in q[::-1]], cheek)
            for (d0, z0), (d1, z1) in zip(q[1:4], q[2:]): lay([(x0, d0, z0), (x1, d0, z0), (x1, d1, z1), (x0, d1, z1)], cheek)
        if k.detail: k.glow += [V(tc, -1.4, T1 - .6), V(tc, E + 5, 3.6)]

    # ---------- ліхтар над вестибюлем ----------
    k.belt(k.ring(LAMP, TOP - .1, TOP + .8, grime), TOP + .6, TOP + .85, .12, roofc); hip(k, LAMP, TOP + .8, 1.9, 5.2, lin('#4a3a30'), .2)
