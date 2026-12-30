"""Будинки з контурів OSM: модульні стіни, вікна, двері, балкони, дахи. Кожна стіна має місце в карті світла."""
import math, random
import numpy as np
import landmarks
from geo import Geo, lin

CELL = 80   # місто ділимо на клітинки 80 м: одна клітинка = один меш на матеріал
PASTEL = ['#e3d2ac', '#d8bd92', '#d9c9b4', '#c9b9a0', '#d7a98a', '#c4c8b4', '#dcd6c6', '#cfae96']
STYLE = {  # крок вікон, ширина, висота вікна, підвіконня від підлоги, рядок атласу, глибина ніші
    'classic': dict(bay=2.7, w=1.15, h=1.95, sill=.85, row=0, deep=.20), 'soviet': dict(bay=3.1, w=1.55, h=1.55, sill=.95, row=1, deep=.14),
    'tower': dict(bay=3.0, w=1.5, h=1.5, sill=.95, row=1, deep=.12), 'office': dict(bay=3.0, w=2.55, h=2.0, sill=.75, row=2, deep=.12),
    'redbands': dict(bay=2.8, w=2.45, h=1.75, sill=1.0, row=1, deep=.16), 'sober': dict(bay=2.9, w=1.25, h=1.9, sill=.75, row=0, deep=.22), 'fins': dict(bay=3.0, w=1.9, h=2.1, sill=.8, row=1, deep=.3),
    'kiosk': dict(bay=2.6, w=1.7, h=1.6, sill=.7, row=2, deep=.08)}

def pip(p, ring):
    x, y = p; r = False; j = len(ring) - 1
    for i in range(len(ring)):
        a, b = ring[i], ring[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: r = not r
        j = i
    return r

def gap(b, a, q):
    """Де проїзд прорізає стіну a-q: відстані від a, або None. b['passage']: лінія a-b і скільки вільно ліворуч та праворуч від неї"""
    g = b['passage']; (ax, ay), e = g['a'], g['b']; l = math.dist(g['a'], e); v = ((e[0] - ax) / l, (e[1] - ay) / l); side = lambda p: (p[0] - ax) * v[1] - (p[1] - ay) * v[0]; s0, s1 = side(a), side(q); L = math.dist(a, q)
    if abs(s1 - s0) < .3 * L: return None   # стіна вздовж проїзду
    t0, t1 = sorted((k - s0) / (s1 - s0) * L for k in (-g['left'], g['right'])); t0, t1 = max(0, t0), min(L, t1); m = (t0 + t1) / 2 / L
    return (t0, t1) if t1 - t0 > .01 and -1.5 < (a[0] + (q[0] - a[0]) * m - ax) * v[0] + (a[1] + (q[1] - a[1]) * m - ay) * v[1] < l + 1.5 else None
def jambs(b):
    """Бічні межі проїзду: ліва (фасад, двір) і права (двір, фасад)"""
    P = lambda a, q, t: tuple(a[k] + (q[k] - a[k]) * t / math.dist(a, q) for k in (0, 1)); v = b['passage']; cut = sorted(((P(a, q, g[0]), P(a, q, g[1])) for a, q in b['edges'][0] if (g := gap(b, a, q))), key=lambda c: math.dist(c[1], v['a'])); assert len(cut) == 2, 'проїзд має прорізати рівно дві стіни'
    (a0, a1), (b0, b1) = cut; return [(a0, b1), (b0, a1)]

class City:
    def __init__(s, data, atlas, tess, land, mode='lo', density=.9):
        """mode: 'lo' = прості моделі всього міста, 'hi' = докладні моделі одного блоку"""
        s.mode, s.den, s.done, s.fountain = mode, density, set(), None; s.sprays = []; s.flags = []
        s.d, s.atlas, s.tess = data, atlas, tess; s.hi, s.lo, s.proxy, s.glow, s.jobs = {}, {}, [], [], []
        s.boxes = [(b, min(p[0] for p in b['pts'][0]) - 1, min(p[1] for p in b['pts'][0]) - 1, max(p[0] for p in b['pts'][0]) + 1, max(p[1] for p in b['pts'][0]) + 1) for b in data['buildings']]
        s.streets = [(st, a, c) for st in data['streets'] if st['kind'] != 'service' for a, c in zip(st['pts'], st['pts'][1:])]
        s.bb = np.array([q[1:] for q in s.boxes]); s.sb = np.array([(min(a[0], c[0]), min(a[1], c[1]), max(a[0], c[0]), max(a[1], c[1])) for _, a, c in s.streets]); s.all = s.boxes, s.streets
        s.land, s.skirts = land, []; s.levels()
        for b in data['buildings']:
            if 'passage' in b: b['passage']['cut'] = jambs(b)
    def focus(s, b):
        """Лише сусідні будинки й вулиці: перебирати все місто для кожного вікна надто довго"""
        xs, ys = [p[0] for p in b['pts'][0]], [p[1] for p in b['pts'][0]]; q = min(xs), min(ys), max(xs), max(ys); hit = lambda B, m: np.nonzero((B[:, 0] < q[2] + m) & (B[:, 2] > q[0] - m) & (B[:, 1] < q[3] + m) & (B[:, 3] > q[1] - m))[0]
        s.boxes, s.streets = [s.all[0][i] for i in hit(s.bb, 3)], [s.all[1][i] for i in hit(s.sb, 45)]
    def levels(s):
        """Висота підлоги zb: рівень землі біля дверей, але схил не сягає вікон. Частини одного будинку стоять на одному рівні."""
        if 'zb' in s.d['buildings'][0]: return
        groups = {}
        for b in s.d['buildings']: groups.setdefault(b['id'].split('/')[0], []).append(b)
        for g in groups.values():
            main = max(g, key=lambda b: (b['base'] < .1, b['area'])); pts = [(a[0] + (q[0] - a[0]) * t / 8, a[1] + (q[1] - a[1]) * t / 8) for b in g if b['base'] < .1 or b is main for a, q in s.edges(b)[0] for t in range(8)]; z = s.land.at(*zip(*pts))
            e, k = s.edges(main); (ax, ay), (bx, by) = e[k]; L = math.dist(*e[k]); door = float(s.land.at((ax + bx) / 2 + (by - ay) / L, (ay + by) / 2 - (bx - ax) / L)); up = .5 if any(b['use'] == 'shop' for b in g) else 1.0
            for b in g: b['zb'] = round(max(door, float(z.max()) - up), 3); b['gmin'] = float(z.min())
            for b in g:
                if 'passage' in b: p = b['passage']; p['top'] = max(float(s.land.at(*p[k])) for k in 'ab') + p['height'] - b['zb']
    def edges(s, b):
        """Стіни без зайвих точок і номер головної: довга й близько до вулиці"""
        if 'edges' in b: return b['edges']
        s.focus(b)
        edges = []
        for r in b['pts']:
            r = [p for i, p in enumerate(r) if math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) > .05]; keep = []
            for i, p in enumerate(r):   # прибрати точки на прямій
                a, q = r[i - 1], r[(i + 1) % len(r)]; cr = (p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])
                if abs(cr) > .02 * math.hypot(p[0] - a[0], p[1] - a[1]) * math.hypot(q[0] - p[0], q[1] - p[1]): keep.append(p)
            edges += [(keep[i], keep[(i + 1) % len(keep)]) for i in range(len(keep))]
        b['edges'] = edges, max(range(len(edges)), key=lambda i: math.dist(*edges[i]) - 3 * max(0, min(20, s.street_dist([(edges[i][0][k] + edges[i][1][k]) / 2 for k in (0, 1)])))); return b['edges']
    def covered(s, p, z, me):
        z += me['zb']
        return any(b is not me and x0 < p[0] < x1 and y0 < p[1] < y1 and b['zb'] + b['base'] <= z < b['zb'] + b['wall'] and pip(p, b['pts'][0]) for b, x0, y0, x1, y1 in s.boxes)
    def street_dist(s, p):
        best = 1e9
        for st, a, b in s.streets:
            dx, dy = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1))); best = min(best, math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) - st['width'] / 2)
        return best
    def geo(s, store, cell, m): return store.setdefault(cell, {}).setdefault(m, Geo())

    def add(s, b):
        """Будуємо від нуля, потім піднімаємо на рівень підлоги"""
        if b.get('landmark'):
            if b['landmark'] not in s.done: s.done.add(b['landmark']); s.kit(b, landmarks.build(b, s.atlas, 5 if s.mode == 'hi' else s.den, s.mode == 'hi', s.tess, b['zb']))
            return
        s.focus(b); hi, lo, proxy, glow = s.hi, s.lo, s.proxy, s.glow; s.hi, s.lo, s.proxy, s.glow = {}, {}, [], []; s.build(b); z = b['zb']; up = lambda p: (p[0], p[1], p[2] + z)
        for src, dst in ((s.hi, hi), (s.lo, lo)):
            for c, ms in src.items():
                for m, g in ms.items(): t = dst.setdefault(c, {}).setdefault(m, Geo()); t.p.extend(map(up, g.p)); t.n += g.n; t.uv += g.uv; t.l += g.l; t.c += g.c; t.i.extend(i + t.k for i in g.i); t.k += g.k
        proxy += [(q[0], q[1], q[2] + z, q[3] + z, q[4]) if len(q) == 5 else ([tuple(map(up, t)) for t in q[0]], q[1], q[2]) for q in s.proxy]; glow += map(up, s.glow); s.hi, s.lo, s.proxy, s.glow = hi, lo, proxy, glow
    def kit(s, b, k):
        ring = b['pts'][0]; c = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)); cell = '%d_%d' % (math.floor(c[0] / CELL), math.floor(c[1] / CELL)); s.proxy += k.proxy; s.glow += k.glow
        if k.jets: X = lambda *p: [round(e, 2) for e in p]; pool = dict(jets=[X(x, z, -y, h, w) for x, y, z, h, w in k.jets], falls=[X(a[0], -a[1], c[0], -c[1], a[2]) for a, c in k.falls]); s.fountain, s.sprays = (pool, s.sprays) if k.falls else (s.fountain, s.sprays + [pool['jets']])   # координати гри. З каскадами лише «Садко», решта фонтанів мають самі струмені
        s.flags += [[round(x, 2), round(z, 2), round(-y, 2), w, h, kind] for x, y, z, w, h, kind in k.flags]   # координати гри, полотнище малює src/render/pixi/flag.ts
        if getattr(k, 'split', False):   # довга будівля: кожен трикутник у своїй клітинці, щоб докладною ставала найближча частина, а не все за центром
            for m, g in k.out().items():
                seen = {}
                for i in range(0, len(g.i), 3):
                    q = g.i[i:i + 3]; at = '%d_%d' % tuple(math.floor(sum(g.p[j][n] for j in q) / 3 / CELL) for n in (0, 1)); t = s.geo(s.hi if s.mode == 'hi' else s.lo, at, m); ids = seen.setdefault(at, {})
                    for j in q:
                        if j not in ids: ids[j] = t.k; t.k += 1; t.p.append(g.p[j]); t.n.append(g.n[j]); t.uv.append(g.uv[j]); t.l.append(g.l[j]); t.c.append(g.c[j])
                        t.i.append(ids[j])
            return
        for m, g in k.out().items():
            if g.i: t = s.geo(s.hi if s.mode == 'hi' else s.lo, cell, m); t.add(g.p, g.n, g.uv, [(0, 0)] * g.k, g.c, g.i); t.l[-g.k:] = g.l
    def build(s, b):
        rnd = random.Random(b['id']); ring = b['pts'][0]; c = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
        near = s.mode == 'hi'; cell = '%d_%d' % (math.floor(c[0] / CELL), math.floor(c[1] / CELL)); st = STYLE[b['style']]
        col = lin(b['color'] or (rnd.choice(PASTEL) if b['style'] in ('classic', 'sober') else rnd.choice(['#c9c2b4', '#bdb8ae', '#cfc6b2', '#c2b7a4']))); trim = lin('#e9e3d6') if b['style'] in ('classic', 'sober') else tuple(min(1, v * 1.12) for v in col)
        roofc = lin({'redbands': '#a5312a', 'classic': rnd.choice(['#7d4a3a', '#6b6f6c', '#8a4433', '#5d6a63'])}.get(b['style'], '#6f6d69')); z0, z1 = b['base'], b['wall']
        edges, longest = s.edges(b)
        for i, (a, q) in enumerate(edges): s.wall(b, a, q, near, cell, st, rnd, col, trim, i == longest)
        s.roof(b, cell, near, roofc, col, trim, rnd)
        if b.get('dome'): s.rotunda(b, col, trim)

    def rotunda(s, b, col, trim):
        """Кругла прибудова із сірим куполом на розі з боку вулиці (фото soborna)"""
        ring = b['pts'][0]; p = min(ring, key=lambda p: p[0] - p[1] * .6); arc = [q for q in ring if math.dist(p, q) < 6]; (x0, y0), (x1, y1), (x2, y2) = arc[0], p, arc[-1]   # центр дуги з OSM за трьома точками
        D = 2 * (x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1)); q0, q1, q2 = x0 * x0 + y0 * y0, x1 * x1 + y1 * y1, x2 * x2 + y2 * y2; c = ((q0 * (y1 - y2) + q1 * (y2 - y0) + q2 * (y0 - y1)) / D, (q0 * (x2 - x1) + q1 * (x0 - x2) + q2 * (x1 - x0)) / D)
        k = landmarks.Kit(s.atlas, 3.4 if s.mode == 'hi' else s.den, s.mode == 'hi', s.tess, 0); H = b['wall'] + 1.2; fd, pts = k.drum(*c, 4.6, 0, H, col, 14); k.cornice(fd, H, trim, .8); grey = lin('#8f9896')
        for i, f in enumerate(fd):
            if i % 2: k.window(f, f[7] / 2, 4.6, 1.1, 2.3, True, (0, 0), trim)
        z = k.dome(*c, H, 4.4, 4.2, grey); T = k.top([(c[0] - 1, c[1] - 1), (c[0] + 1, c[1] + 1)]); x0, y0, w, h = T.box; o = [(x0, y0, z + .7), (x0 + w, y0, z + .7), (x0 + w, y0 + h, z + .7), (x0, y0 + h, z + .7)]; k.proxy.append(([(o[0], o[1], o[2]), (o[0], o[2], o[3])], T.r, T.box)); landmarks.lathe(k.R, (*c, 0), [(.35, z - .1), (.3, z + .6), (.05, z + 1.4)], 8, grey, T, True); k.cross(*c, z + 1.2, 1.8, 0, lin('#d9a63a'), .2); s.kit(b, k)
    def wall(s, b, a, q, near, cell, st, rnd, col, trim, main):
        L = math.dist(a, q); z0, z1 = b['base'], b['wall']; H = z1 - z0; u = ((q[0] - a[0]) / L, (q[1] - a[1]) / L); n = (u[1], -u[0]); N = (*n, 0)
        r = s.atlas.rect(L, H, 3.4 if near else s.den); s.proxy.append((a, q, z0, z1, r))
        P = lambda t, z, d=0: (a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d, z); LU = lambda t, z: (r, t / L, (z - z0) / H)
        hi, lo = s.geo(s.hi, cell, 'plaster') if near else None, s.geo(s.lo, cell, 'plaster')
        def quad(g, t0, w0, t1, w1, c, d=0):
            if t1 - t0 > .001 and w1 - w0 > .001: g.poly([P(t0, w0, d), P(t1, w0, d), P(t1, w1, d), P(t0, w1, d)], [(t0 / 4, w0 / 4), (t1 / 4, w0 / 4), (t1 / 4, w1 / 4), (t0 / 4, w1 / 4)], [LU(t0, w0), LU(t1, w0), LU(t1, w1), LU(t0, w1)], c, N)
        def ledge(t0, t1, w0, w1, d, c, d0=0):   # виступ: низ, верх, торці, перед
            g = hi; quad(g, t0, w0, t1, w1, c, d); l4 = lambda w: [LU(t0, w), LU(t1, w), LU(t1, w), LU(t0, w)]; uv = [(t0 / 4, 0), (t1 / 4, 0), (t1 / 4, .1), (t0 / 4, .1)]
            g.poly([P(t0, w1, d), P(t1, w1, d), P(t1, w1, d0), P(t0, w1, d0)], uv, l4(w1), c); dk = tuple(v * .62 for v in c)
            g.poly([P(t0, w0, d0), P(t1, w0, d0), P(t1, w0, d), P(t0, w0, d)], uv, l4(w0), dk)
            for t, f in ((t0, 1), (t1, -1)):
                pts = [P(t, w0, d0), P(t, w0, d), P(t, w1, d), P(t, w1, d0)]; g.poly(pts if f > 0 else pts[::-1], [(0, 0)] * 4, [LU(t, w0), LU(t, w0), LU(t, w1), LU(t, w1)], c)
        quad(lo, 0, z0, L, z1, col); drop = max(0, b['zb'] - float(s.land.at(*zip(*[P(L * i / 8, 0)[:2] for i in range(9)])).min())) + .3 if z0 < .1 else 0   # фундамент до землі нижче підлоги
        if drop > .35: quad(lo, 0, -drop, L, 0, tuple(v * .55 for v in lin('#a39a8c'))); s.skirts.append((a, q, b['zb'] - drop, b['zb'] + .01))
        lv = max(1, round(b['levels'])); plinth = .55 if z0 < .1 else .1; top = .45; fh = (H - plinth - top) / lv; mid = P(L / 2, 0, 0); front = s.street_dist(mid) < 22
        style = b['style']; cls = style in ('classic', 'sober'); shop0 = z0 < .1 and b['use'] == 'shop' and front and style != 'kiosk' and fh > 2.6
        openings = []; blank = 'blank' in b and abs((b['blank'][0] - a[0]) * n[0] + (b['blank'][1] - a[1]) * n[1]) < .5 and 0 < (b['blank'][0] - a[0]) * u[0] + (b['blank'][1] - a[1]) * u[1] < L; k = int((L - .7) // st['bay']) if L > 1.9 and not blank else 0; m = (L - k * st['bay']) / 2
        for f in range(lv):
            zf = z0 + plinth + f * fh; shop = shop0 and f == 0
            for j in range(k):
                tc = m + (j + .5) * st['bay']; w, h, sill, row = st['w'], min(st['h'], fh - .7), min(st['sill'], fh - 1.9 if fh > 2.6 else .5), st['row']
                if s.covered(P(tc, 0, .9)[:2], zf + 1.2, b): continue
                colr = rnd.choice([0, 0, 0, 1, 1, 2, 3]) if row < 2 else rnd.choice([0, 3, 3, 1]) if style == 'kiosk' else 3 if rnd.random() < .8 else 0
                if style == 'office' and rnd.random() < .22: row, colr = 1, 3
                if shop: w, h, sill, row, colr = st['bay'] - .35, min(2.5, fh - .55), .12, 2, rnd.choice([1, 2, 1, 2, 0])
                if main and f == 0 and z0 < .1 and j == k // 2: w, h, sill, row, colr = 1.55, min(2.45, fh - .4), -plinth + .16, 3, 1 if shop or style in ('office', 'redbands') else rnd.choice([0, 2])
                openings.append((f, j, tc - w / 2, tc + w / 2, zf + sill, zf + sill + h, row, colr))
        def glass(g, o, d):
            _, _, t0, t1, w0, w1, row, c = o; e = .004; U0, U1, V0, V1 = c / 4 + e, (c + 1) / 4 - e, 1 - (row + 1) / 4 + e, 1 - row / 4 - e
            g.poly([P(t0, w0, d), P(t1, w0, d), P(t1, w1, d), P(t0, w1, d)], [(U0, V0), (U1, V0), (U1, V1), (U0, V1)], [LU(t0, w0), LU(t1, w0), LU(t1, w1), LU(t0, w1)], (1, 1, 1), N)
        gl = s.geo(s.lo, cell, 'glass')
        for o in openings:
            glass(gl, o, .22)   # здалеку точності глибини не вистачає, тому скло помітно попереду стіни
            if near and o[6] == 2 and o[7] in (1, 2) and z0 < .1 and o[0] == 0 and o[1] % 3 == 1: s.glow.append((*P((o[2] + o[3]) / 2, 0, 1.3)[:2], 1.7))
        if not near: return
        gh = s.geo(s.hi, cell, 'glass'); plc = tuple(v * .55 for v in lin('#a39a8c')); red = lin('#a5342c')
        # стіна з прорізами: смуги між поверхами і простінки
        rows = {}
        for o in openings: rows.setdefault((o[0]), []).append(o)
        zc = z0
        for f in range(lv):
            ro = sorted(rows.get(f, []), key=lambda o: o[2]); zt = z0 + plinth + (f + 1) * fh if f < lv - 1 else z1
            if not ro: quad(hi, 0, zc, L, zt, col); zc = zt; continue
            t = 0
            for i, o in enumerate(ro):
                nt = (o[3] + ro[i + 1][2]) / 2 if i + 1 < len(ro) else L
                quad(hi, t, zc, o[2], zt, col); quad(hi, o[3], zc, nt, zt, col); quad(hi, o[2], zc, o[3], o[4], col); quad(hi, o[2], o[5], o[3], zt, col); t = nt
            zc = zt
        dp = st['deep']
        for o in openings:
            f, j, t0, t1, w0, w1, row, c = o; glass(gh, o, -dp); side = tuple(v * .8 for v in col); dark = tuple(v * .5 for v in col)
            for pts, cc in (([P(t0, w0), P(t0, w0, -dp), P(t0, w1, -dp), P(t0, w1)], side), ([P(t1, w0, -dp), P(t1, w0), P(t1, w1), P(t1, w1, -dp)], side), ([P(t0, w1, -dp), P(t1, w1, -dp), P(t1, w1), P(t0, w1)], dark), ([P(t0, w0), P(t1, w0), P(t1, w0, -dp), P(t0, w0, -dp)], trim)):
                hi.poly(pts, [(0, 0), (.1, 0), (.1, .3), (0, .3)], [LU(t0, w0), LU(t1, w0), LU(t1, w1), LU(t0, w1)], cc)
            if row == 3:   # двері: сходинка й дашок
                under = b['zb'] - float(s.land.at(*P((t0 + t1) / 2, 0, 1.1)[:2])); ledge(t0 - .25, t1 + .25, -under - .3 if under > .1 else 0, w0, .75, lin('#8d8a84'))
                for i in range(1, min(12, int((under + w0) / .17))): ledge(t0 - .25, t1 + .25, -under - .5, w0 - .17 * i, .75 + .29 * i, lin('#8d8a84'))   # сходи, якщо підлога вища за землю
                ledge(t0 - .3, t1 + .3, w1 + .12, w1 + .24, .95, trim); continue
            if row == 2 and style != 'office': continue
            ledge(t0 - .08, t1 + .08, w0 - .09, w0, .13, trim)
            if cls:
                ledge(t0 - .17, t0 - .01, w0, w1 + .02, .05, trim); ledge(t1 + .01, t1 + .17, w0, w1 + .02, .05, trim); ledge(t0 - .24, t1 + .24, w1 + .02, w1 + .20, .10, trim)
                if f == lv - 1 or lv < 3 and f: ledge(t0 - .28, t1 + .28, w1 + .20, w1 + .28, .20, trim)
                ledge((t0 + t1) / 2 - .11, (t0 + t1) / 2 + .11, w1, w1 + .28, .15, trim)
            if style == 'sober' and f and j % 3 == 1:   # ковані балкони
                zf = z0 + plinth + f * fh; tc = (t0 + t1) / 2; ir = lin('#3b3d3c'); ledge(tc - .95, tc + .95, zf - .16, zf + .02, .95, trim); ledge(tc - .95, tc + .95, zf + .92, zf + .98, .95, ir, .89)
                for q in range(9): ledge(tc - .93 + q * .2325 - .015, tc - .93 + q * .2325 + .015, zf, zf + .92, .93, ir, .9)
                for e in (tc - .95, tc + .92): ledge(e, e + .03, zf + .92, zf + .98, .95, ir); ledge(e, e + .03, zf, zf + .98, .95, tuple(v * .8 for v in ir), .5)
            if style in ('soviet', 'tower') and b['use'] == 'home' and f and j % 4 in (1, 2) and k > 4:   # балкон
                zf = z0 + plinth + f * fh; bw = st['bay'] / 2; tc = (t0 + t1) / 2; pc = lin(rnd.choice(['#8fa3a6', '#b8a07c', '#a9a59c', '#9c6f58']))
                ledge(tc - bw, tc + bw, zf - .08, zf + .08, 1.05, trim); ledge(tc - bw, tc + bw, zf + .08, zf + 1.05, 1.0, pc, .94)
                for e in (tc - bw, tc + bw - .05): ledge(e, e + .05, zf + .08, zf + 1.05, .95, pc)
            elif not cls and rnd.random() < .06: ledge(t1 - .1, t1 + .65, w0 - .75, w0 - .2, .32, lin('#d6d4ce'))
        # горизонтальні тяги, цоколь, карниз
        if z0 < .1: ledge(-.05, L + .05, -drop, plinth, .06, plc)
        if cls:
            if lv > 1: zf = z0 + plinth + fh; ledge(-.08, L + .08, zf - .12, zf + .06, .09, trim)
            for d, y0, y1 in ((.12, -.55, -.38), (.24, -.38, -.2), (.42, -.2, 0)): ledge(-d, L + d, z1 + y0, z1 + y1, d, trim)
            if L > 6:
                for t in (0, L - .55): ledge(t, t + .55, z0 + plinth, z1 - .55, .07, trim)
                ledge(.62, .74, .3, z1 - .5, .14, lin('#8a8a86'), .03)
        elif style == 'fins':
            zf = z1 - min(6.2, H * .42); ledge(-.6, L + .6, z1 - .7, z1, 1.5, col); ledge(-.3, L + .3, zf - .35, zf, .5, col)
            for q in range(int(L / 1.5) + 1): t = q * L / max(1, int(L / 1.5)); ledge(t - .17, t + .17, zf, z1 - .7, 1.4, col); ledge(t - .17, t + .17, zf - .9, zf, .8, tuple(v * .92 for v in col))
        elif style == 'redbands':
            for f in range(lv): zf = z0 + plinth + f * fh; ledge(-.05, L + .05, zf + .05, zf + .85, .07, red)
            ledge(-.35, L + .35, z1 - .25, z1, .35, trim)
        else: ledge(-.12, L + .12, z1 - .22, z1, .12, trim)
        if shop0 and k: ledge(m - .1, L - m + .1, z0 + plinth + fh - .42, z0 + plinth + fh - .02, .14, lin(rnd.choice(['#3a4a45', '#54392f', '#39424f', '#5a5348'])))

    def roof(s, b, cell, near, rc, col, trim, rnd):
        ring = b['pts'][0]; z1 = b['wall']; xs, ys = [p[0] for p in ring], [p[1] for p in ring]; ov = 1; x0, y0, w, h = min(xs) - ov, min(ys) - ov, max(xs) - min(xs) + 2 * ov, max(ys) - min(ys) + 2 * ov
        r = s.atlas.rect(w, h, 1.6 if near else s.den * .6); LU = lambda p: (r, (p[0] - x0) / w, (p[1] - y0) / h); tris = []
        if 'roofMesh' in b:
            v = b['roofMesh']['v']; V = [(v[i], v[i + 1], z1 + v[i + 2]) for i in range(0, len(v), 3)]; ix = b['roofMesh']['i']; tris = [(V[ix[i]], V[ix[i + 1]], V[ix[i + 2]]) for i in range(0, len(ix), 3)]
        else:
            flat = [(*p, z1 - .3) for q in b['pts'] for p in q]; tris = [tuple(flat[i] for i in t) for t in s.tess([[(*p, 0) for p in q] for q in b['pts']])]; rc = lin('#5d5a56')
        s.proxy.append((tris, r, (x0, y0, w, h)))
        for g in ([s.geo(s.hi, cell, 'roof')] if near else []) + [s.geo(s.lo, cell, 'roof')]:
            for t in tris:
                a, q, c = t; n = [(q[1] - a[1]) * (c[2] - a[2]) - (q[2] - a[2]) * (c[1] - a[1]), (q[2] - a[2]) * (c[0] - a[0]) - (q[0] - a[0]) * (c[2] - a[2]), (q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])]; l = math.sqrt(sum(e * e for e in n))
                if l < 1e-7: continue
                n = [e / l for e in n]
                if n[2] < 0: t = (a, c, q); n = [-e for e in n]
                hz = math.hypot(n[0], n[1]); hx = (-n[1] / hz, n[0] / hz) if hz > .02 else (1, 0); up = (-hx[1], hx[0])
                g.poly(list(t), [((p[0] * hx[0] + p[1] * hx[1]) / 2.4, (p[0] * up[0] + p[1] * up[1]) / 4) for p in t], [LU(p) for p in t], rc, tuple(n))
        if not near: return
        g = s.geo(s.hi, cell, 'plaster')
        def box(cx, cy, z, sx, sy, sz, c):
            q = [(cx - sx, cy - sy), (cx + sx, cy - sy), (cx + sx, cy + sy), (cx - sx, cy + sy)]
            for i in range(4): a, e = q[i], q[(i + 1) % 4]; g.poly([(*a, z), (*e, z), (*e, z + sz), (*a, z + sz)], [(0, 0), (.2, 0), (.2, .3), (0, .3)], [LU(a), LU(e), LU(e), LU(a)], c)
            g.poly([(*p, z + sz) for p in q], [(0, 0)] * 4, [LU(p) for p in q], tuple(v * .8 for v in c))
        spots = [p for p in [(rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys))) for _ in range(60)] if all(pip((p[0] + e, p[1] + f), ring) for e in (-1.4, 1.4) for f in (-1.4, 1.4)) and not any(pip(p, h_) for h_ in b['pts'][1:])]
        cnt = min(5, int(b['area'] / 160) + 1)
        if b['style'] in ('classic', 'sober', 'redbands') and 'roofMesh' in b:
            def above(p):   # висота даху над точкою
                for a, q, c in tris:
                    d = (q[1] - c[1]) * (a[0] - c[0]) + (c[0] - q[0]) * (a[1] - c[1])
                    if abs(d) < 1e-9: continue
                    k = ((q[1] - c[1]) * (p[0] - c[0]) + (c[0] - q[0]) * (p[1] - c[1])) / d; m = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / d
                    if min(k, m, 1 - k - m) >= -1e-6: return k * a[2] + m * q[2] + (1 - k - m) * c[2]
                return z1
            for p in spots[:cnt]: top = above(p) + .85; box(*p, z1, .32, .45, top - z1, lin('#8f5a45')); box(*p, top, .4, .53, .12, lin('#77706a'))
        elif 'roofMesh' not in b:
            for p in spots[:cnt]: box(*p, z1 - .3, rnd.uniform(.4, 1.1), rnd.uniform(.4, .9), rnd.uniform(.5, 1.3), lin('#9c9890'))
            # парапет зсередини
            for i in range(len(ring)):
                a, e = ring[i], ring[(i + 1) % len(ring)]; g.poly([(*e, z1 - .3), (*a, z1 - .3), (*a, z1), (*e, z1)], [(0, 0)] * 4, [LU(e), LU(a), LU(a), LU(e)], tuple(v * .8 for v in col))
