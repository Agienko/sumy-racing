"""Підземний перехід під Харківською: коридори, площадки, сходи просто неба з парапетами.
План із tools/map/underpass.mjs. Оздоблення вигадано: світлий кахель із синьою смугою, гранітні сходинки, лампи на стелі.
Для машини сходи = рівний похилий спуск, сходинки лише намальовано."""
import math
from geo import Geo, lin
from props import box

RAIL, THICK, RISE = .95, .28, .13   # парапет над землею, його товщина, висота сходинки
TILE, BLUE, PLINTH, STONE, STEP, EDGE, CEIL = '#ece6d4', '#3f78ac', '#6b6862', '#a8a49a', '#a39f95', '#d3cdbc', '#e0ddd4'

def build(D, ground, atlas, proxy, H, tess, one, HIGH):
    """Дописує геометрію в ground і цілі запікання в proxy. Повертає (стіни для фізики, [(точки, трикутники)], лампи)"""
    U = D['underpass']; clear = U['clear']; G = ground.setdefault('plaster', Geo()); K = ground.setdefault('kerb', Geo()); lamp = ground.setdefault('lamp', Geo()); walls, solid, spots = [], [], []
    X = lambda a, b, lo, hi: walls.append([round(a[0], 2), round(-a[1], 2), round(b[0], 2), round(-b[1], 2), round(lo, 2), round(hi, 2)])
    mix = lambda a, b, t: tuple(a[k] + (b[k] - a[k]) * t for k in range(len(a)))
    def flat(pts, dz, col, down=False):
        """Підлога або стеля площадки"""
        x0, y0 = min(p[0] for p in pts), min(p[1] for p in pts); w, h = max(p[0] for p in pts) - x0, max(p[1] for p in pts) - y0; r = atlas.rect(w, h, 5); vs = [(p[0], p[1], p[2] + dz) for p in pts]; T = []
        for t in tess([[(p[0], p[1], 0) for p in pts]]):
            q = [vs[i] for i in t]; up = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0
            if up == down: q = q[::-1]
            l = [(r, (p[0] - x0) / w, (p[1] - y0) / h) for p in q]; G.poly(q, [(p[0] / 2.4, p[1] / 2.4) for p in q], l, lin(col), (0, 0, -1 if down else 1)); proxy.append(('face', q, l)); T.append(q)
        for q in T: solid.append((q, [(0, 1, 2)]))
    def slope(q, dz, col, down=False, show=True):
        """Похила площина коридору чи сходів, q = [початок п, кінець п, кінець л, початок л]"""
        L, w = math.dist(q[0][:2], q[1][:2]), math.dist(q[0][:2], q[3][:2]); r = atlas.rect(L, w, 5); n = max(1, round(L / 2)); P = lambda s, t: (lambda p: (p[0], p[1], p[2] + dz))(mix(mix(q[0], q[1], s), mix(q[3], q[2], s), t))
        for i in range(n):
            f = [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)]; f = f[::-1] if down else f; v = [P(*c) for c in f]; l = [(r, *c) for c in f]
            if show: G.poly(v, [(s * L / 2.4, t * w / 2.4) for s, t in f], l, lin(col))
            proxy.append(('face', v, l)); solid.append((v, [(0, 1, 2), (0, 2, 3)]))
        return r
    def wall(a, b, top, bands):
        """Стіна, видима з лівого боку a->b. a, b: точки підлоги; top(p) = верх; bands: [(від підлоги, матеріал, колір)], остання смуга до верху"""
        L = math.dist(a[:2], b[:2]); n = max(1, round(L / 2)); lo = min(a[2], b[2]); hi = max(top(a), top(b)); r = atlas.rect(L, hi - lo, 5); lt = lambda p, s: (r, s, (p[2] - lo) / (hi - lo))
        for i in range(n):
            s0, s1 = i / n, (i + 1) / n; p, q = mix(a, b, s0), mix(a, b, s1); tp, tq = top(p), top(q); at = lambda c, z: (c[0], c[1], z)
            v = [at(q, q[2]), at(p, p[2]), at(p, tp), at(q, tq)]; proxy.append(('face', v, [lt(v[0], s1), lt(v[1], s0), lt(v[2], s0), lt(v[3], s1)]))
            for (z0, m, col), z1 in zip(bands, [e[0] for e in bands[1:]] + [1e9]):
                z = lambda c, t, e: min(t, c[2] + e); v = [at(q, z(q, tq, z0)), at(p, z(p, tp, z0)), at(p, z(p, tp, z1)), at(q, z(q, tq, z1))]
                if v[2][2] - v[1][2] + v[3][2] - v[0][2] < .02: continue
                ground.setdefault(m, Geo()).poly(v, [(s1 * L / 1.2, v[0][2] / 1.2), (s0 * L / 1.2, v[1][2] / 1.2), (s0 * L / 1.2, v[2][2] / 1.2), (s1 * L / 1.2, v[3][2] / 1.2)], [lt(v[0], s1), lt(v[1], s0), lt(v[2], s0), lt(v[3], s1)], lin(col))
    TILES = [(0, 'kerb', PLINTH), (.25, 'tile', TILE), (1.45, 'tile', BLUE), (1.7, 'tile', TILE)]
    inner = lambda p: p[2] + clear; ledge = lambda p: H(p) + HIGH + RAIL
    def out(a, b, d):
        """Відрізок, зсунутий назовні (праворуч від a->b)"""
        L = math.dist(a[:2], b[:2]); n = ((b[1] - a[1]) / L * d, -(b[0] - a[0]) / L * d); return (a[0] + n[0], a[1] + n[1], a[2]), (b[0] + n[0], b[1] + n[1], b[2])
    def hard(a, b, top, low=None, d=.15, step=2):
        n = max(1, round(math.dist(a[:2], b[:2]) / step)); c, e = out(a, b, d)
        for i in range(n): p, q = mix(c, e, i / n), mix(c, e, (i + 1) / n); X(p, q, (min(p[2], q[2]) - .4) if low is None else low, max(top(p), top(q)))
    def parapet(a, b, end=0.):
        """Бортик на землі зовні отвору: кришка й зовнішня грань"""
        n = max(1, round(math.dist(a[:2], b[:2]) / 2)); c, e = out(a, b, THICK); g, h = out(a, b, THICK + .6)
        for i in range(n):
            s, t = i / n, (i + 1) / n; p, q, P, Q = mix(a, b, s), mix(a, b, t), mix(c, e, s), mix(c, e, t); l = [one(mix(g, h, t)), one(mix(g, h, s))]; zp, zq = ledge(p), ledge(q); f = lambda c, z: (c[0], c[1], z)
            K.poly([f(P, zp), f(Q, zq), f(q, zq), f(p, zp)], [(0, 0)] * 4, [l[1], l[0], l[0], l[1]], lin(EDGE)); K.poly([f(P, H(P) - .1), f(Q, H(Q) - .1), f(Q, zq), f(P, zp)], [(0, 0)] * 4, [l[1], l[0], l[0], l[1]], lin(STONE))
    def light(p, A):
        z = p[2] + clear; f = lambda _: (0, 0); box(lamp, (p[0], p[1], z - .04), (.6, .11, .04), (1, 1, 1), A, f); spots.append((p[0], p[1], z - .3, 150, (1, .88, .70), .25))
    mouths = [tuple(sorted((tuple(q[i][:2]), tuple(q[j][:2])))) for u in U['parts'] if u['kind'] != 'flat' for q in [u['pts']] for i, j in ((0, 3), (1, 2))]
    for u in U['parts']:
        q = [tuple(p) for p in u['pts']]
        if u['kind'] == 'flat':
            flat(q, 0, '#a09c92'); flat(q, clear, CEIL, True); light(tuple(sum(p[k] for p in q) / len(q) for k in range(3)), .6)
            for a, b in zip(q, q[1:] + q[:1]):
                if math.dist(a, b) > .02 and tuple(sorted((a[:2], b[:2]))) not in mouths: wall(a, b, inner, TILES); hard(a, b, inner)
        elif u['kind'] == 'tunnel':
            slope(q, 0, '#a09c92'); slope(q, clear, CEIL, True); L = math.dist(q[0], q[1]); n = round(L / 6.5); A = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])
            for a, b in ((q[0], q[1]), (q[2], q[3])): wall(a, b, inner, TILES); hard(a, b, inner)
            for i in range(n): light(mix(mix(q[0], q[1], (i + .5) / n), mix(q[3], q[2], (i + .5) / n), .5), A)
        else:
            r = slope(q, 0, STEP, show=False); n = max(1, round((q[1][2] + q[2][2] - q[0][2] - q[3][2]) / 2 / RISE)); L = math.dist(q[0][:2], q[1][:2])
            for a, b in ((q[0], q[1]), (q[2], q[3])): wall(a, b, ledge, TILES[:1] + [(.25, 'tile', TILE)]); hard(a, b, ledge); parapet(a, b)
            for i in range(n):   # проступ на висоті спуску біля свого краю, тому колеса котяться майже по сходинках
                s, t = i / n, (i + 1) / n; a, b, c, d = mix(q[0], q[1], s), mix(q[0], q[1], t), mix(q[3], q[2], t), mix(q[3], q[2], s); up = lambda p, z: (p[0], p[1], z + .04); m = t - .06 / L * 1.0
                last = lambda p, z: (p[0], p[1], z - RISE + .04); base = lambda p: p if i == 0 else last(p, p[2]); G.poly([base(d), base(a), up(a, a[2]), up(d, d[2])], [(0, 0), (4.4 / 2.4, 0), (4.4 / 2.4, .05), (0, .05)], [(r, s, 1), (r, s, 0), (r, s, 0), (r, s, 1)], lin(PLINTH))
                e, f = mix(q[0], q[1], s + .05 / L), mix(q[3], q[2], s + .05 / L)
                G.poly([up(a, a[2]), up(e, a[2]), up(f, d[2]), up(d, d[2])], [(0, 0)] * 4, [(r, s, 0), (r, s, 0), (r, s, 1), (r, s, 1)], lin(EDGE)); G.poly([up(e, a[2]), up(b, a[2]), up(c, d[2]), up(f, d[2])], [(s * L / 2.4, 0), (t * L / 2.4, 0), (t * L / 2.4, 1.8), (s * L / 2.4, 1.8)], [(r, s, 0), (r, t, 0), (r, t, 1), (r, s, 1)], lin(STEP))
            top = lambda p, dz: (p[0], p[1], dz); G.poly([top(q[2], q[2][2] - RISE), top(q[1], q[1][2] - RISE), q[1], q[2]], [(0, 0)] * 4, [(r, 1, 1), (r, 1, 0), (r, 1, 0), (r, 1, 1)], lin(PLINTH))
            # перемичка над входом у коридор і бортик над нею: спереду видно зі сходів, ззаду з вулиці
            a, b = q[0], q[3]; lift = lambda p: (p[0], p[1], p[2] + clear); wall(lift(b), lift(a), ledge, [(0, 'kerb', STONE)]); hard(b, a, ledge, a[2] + clear); parapet(b, a)
            A = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]); g = one(mix(q[1], q[2], -.25)); f = lambda _: g
            for p, s in ((q[1], -1), (q[2], 1)):   # тумби обабіч верху сходів
                c = (p[0] - math.sin(A) * THICK / 2 * s, p[1] + math.cos(A) * THICK / 2 * s); z = H(c) + HIGH; box(K, (*c, z + .5), (.19, .19, .62), lin(STONE), A, f); box(K, (*c, z + 1.15), (.23, .23, .05), lin(EDGE), A, f)
            c = (q[2][0] - math.sin(A) * THICK / 2, q[2][1] + math.cos(A) * THICK / 2); z = H(c) + HIGH; W = lambda x, y, d: (c[0] + math.cos(A) * d - math.sin(A) * x, c[1] + math.sin(A) * d + math.cos(A) * x, z + 2.45 + y)   # синій знак зі сходами
            box(K, (*c, z + 1.7), (.025, .025, .6), lin('#7f8385'), A, f); box(K, W(0, 0, 0), (.02, .34, .34), lin('#1f58a8'), A, f)
            for i in range(4): box(K, W(-.2 + .13 * i, -.2 + .055 * (i + 1) - .02, 0), (.028, .065, .055 * (i + 1)), (1, 1, 1), A, f)
    return walls, solid, spots
