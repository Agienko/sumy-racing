"""Ще шість впізнаваних місць за фото (джерела в CREDITS.md): краєзнавчий музей, критий ринок, універмаг «Київ», фонтан «Садко», пам'ятник рафінаду, податкова з проїздом.
Плани з OpenStreetMap, висоти й дрібні розміри оцінено за пропорціями на фото (див. NOTES.md). k = Kit з landmarks.py, усе будується від нуля."""
import math, random
import civic, curios, estates, heritage, library, manufaktura, mcd, statues, theatre, trade, venues
from geo import lin
from props import box, lathe, tube, TAU

def spaced(L, step, m=.8): n = max(1, int((L - 2 * m) // step)); return [(L - (n - 1) * step) / 2 + i * step for i in range(n)]
def turn(c, a): u, v = math.cos(a), math.sin(a); return lambda x, y: (c[0] + u * x - v * y, c[1] + v * x + u * y)
def dark(col, k=.6): return tuple(v * k for v in col)
def inset(p, d):
    """Контур проти годинникової стрілки, зсунутий усередину на d"""
    out = []; n = len(p)
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]; e, f = [(q[0] / math.hypot(*q), q[1] / math.hypot(*q)) for q in ((b[0] - a[0], b[1] - a[1]), (c[0] - b[0], c[1] - b[1]))]; m = (-e[1] - f[1], e[0] + f[0]); q = d * 2 / max(.6, m[0] ** 2 + m[1] ** 2); out.append((b[0] + m[0] * q, b[1] + m[1] * q))
    return out
def clip(p, o, d):
    """Частина контуру, де точка вздовж осі o не далі за d"""
    out = []; s = lambda q: q[0] * o[0] + q[1] * o[1] - d
    for a, b in zip(p, p[1:] + p[:1]):
        if s(a) <= 0: out.append(a)
        if s(a) * s(b) < 0: t = s(a) / (s(a) - s(b)); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out
def rod(k, g, a, b, r0, r1, n, col):
    """Трубка зі світлом найближчої стіни"""
    i = g.k; tube(g, a, b, r0, r1, n, col); l = k.near(tuple((x + y) / 2 for x, y in zip(a, b))); g.l[i:] = [l(p) for p in g.p[i:]]
def ball(k, g, c, r, col, n=10, sq=1.): lathe(g, (c[0], c[1], 0), [(max(1e-5, r * math.cos(t)), c[2] + r * sq * math.sin(t)) for t in (-math.pi / 2 + math.pi * i / 6 for i in range(7))], n, col, k.near(c), False)
def sheet(k, g, q, col):
    """Чотирикутник, видимий з обох боків"""
    l = k.near(q[0]); L = [l(p) for p in q]; g.poly(q, [(0, 0)] * len(q), L, col); g.poly(q[::-1], [(0, 0)] * len(q), L[::-1], col)

# ---------- краєзнавчий музей ----------
def museum(k, b):
    aqua, pale, white, stone, grey, iron = lin('#8ecdc7'), lin('#e3e6da'), lin('#f1f0e8'), lin('#8f8d88'), lin('#a3a9a8'), lin('#2f3233'); ring = b['pts'][0]; H, M = 11.2, 5.4
    C = (-43.0, -35.4); A = math.radians(16); R = 6.5; k.ring(ring, -3, 0, stone)
    lo, hi = [[f for f in k.ring(ring, z0, z1, c) if math.dist([(f[0][i] + f[1][i]) / 2 for i in (0, 1)], C) > 6.4] for z0, z1, c in ((0, M, aqua), (M, H, pale))]   # дугу ротонди закриває барабан, на ній декору не треба
    k.belt(lo, 0, .8, .2, stone); k.belt(lo, M - .3, M + .1, .28, white); k.belt(hi, H - 1.7, H - 1.45, .14, white); k.cornice(hi, H, white, .95)
    for z in (1.5, 2.2, 2.9, 3.6, 4.3): k.belt(lo, z, z + .09, .05, white)
    for f, g in zip(lo, hi):
        L = f[7]; far = math.dist(((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2), C)
        if L < 3 or far < 6.4: continue
        n = max(1, int((L - 1.6) // 3.0)); ts = [L / 2 + (i - (n - 1) / 2) * 3.0 for i in range(n)]
        for i, t in enumerate(ts): k.window(f, t, 1.5, 1.25, 2.4, False, ((i * 7 + int(L)) % 3, 0), white); k.window(g, t, 6.5, 1.3, 2.9, True, ((i * 5) % 4, 0), white, i % 3 == 1)
        k.pilasters(g, [.4] + [(p + q) / 2 for p, q in zip(ts, ts[1:])] + [L - .4], M + .1, H - .95, .5, .16, white); k.pilasters(f, (.45, L - .45), .8, M - .3, .8, .14, white)
        if k.detail and L > 12:   # аттик над карнизом
            for t in (L * .5,): k.ledge(g, t - 2.2, t + 2.2, H, H + 1.3, .1, pale, -.7); k.ledge(g, t - 2.4, t + 2.4, H + 1.3, H + 1.55, .3, white, -.8)
    m = b['roofMesh']; v = m['v']; T = k.top(ring); V = [(v[i], v[i + 1], H + v[i + 2] * .45) for i in range(0, len(v), 3)]; k.tris([tuple(V[j] for j in m['i'][i:i + 3]) for i in range(0, len(m['i']), 3)], T, grey)
    # ротонда: бірюзовий низ, балкон, високі вікна з люнетами, пологий купол
    N = 18; low, _ = k.drum(*C, R, 0, 7.0, aqua, N, A + math.pi / N); up, pts = k.drum(*C, R, 7.0, 14.2, pale, N, A + math.pi / N); k.cornice(up, 14.2, white, 1.1); k.cap(pts, 14.2, white); k.belt(up, 10.75, 10.95, .1, white); k.belt(low, 4.35, 4.75, .3, white)
    face = lambda f: math.cos(math.atan2((f[0][1] + f[1][1]) / 2 - C[1], (f[0][0] + f[1][0]) / 2 - C[0]) - A)   # 1 = дивиться на площу
    for i, f in enumerate(up):
        if face(f) < -.35: continue
        k.pilasters(f, (0, f[7]), 7.2, 13.2, .42, .2, white)
        if i % 2: k.window(low[i], f[7] / 2, 4.95, .95, 1.35, False, (i % 3, 0), white); k.window(f, f[7] / 2, 7.3, 1.35, 3.1, False, (i % 4, 0), white); k.window(f, f[7] / 2, 11.2, 1.5, 1.35, True, (0, 0), white)
        else: k.window(f, f[7] / 2, 7.6, .7, 2.2, True, (0, 0), white); lathe(k.W, (*[(f[0][j] + f[1][j]) / 2 + f[6][j] * .05 for j in (0, 1)], 0), [(.02, 11.6), (.3, 11.95), (.02, 12.3)], 8, white, k.L, False)
    # портик із трьома арками під балконом
    span = math.radians(58); arc = [A - span + 2 * span * i / 6 for i in range(7)]; P = lambda r, a: (C[0] + r * math.cos(a), C[1] + r * math.sin(a)); pr = 7.9; por = [P(pr, a) for a in arc] + [P(R - .4, arc[-1]), P(R - .4, arc[0])]; q = k.ring(por, 0, 4.4, aqua); k.belt(q[:6], 0, .5, .16, stone); k.belt(q[:6], 4.0, 4.4, .22, white); k.cap(por, 4.4, white)
    for i in (0, 2, 4):   # два сусідні відтинки = одна арка між стовпами
        ang = (arc[i] + arc[i + 2]) / 2; o = (math.cos(ang), math.sin(ang)); e = (-o[1], o[0]); mid = P(pr * math.cos(span / 6) + .3, ang); w = 1.15; Z = 2.35; Q = lambda t, z, d=0.: (mid[0] + e[0] * t + o[0] * d, mid[1] + e[1] * t + o[1] * d, z); l = k.near(Q(0, 2)); out = [(-w, .1), (w, .1)] + [(w * math.cos(math.pi * j / 10), Z + w * math.sin(math.pi * j / 10)) for j in range(11)]; blk = (.035, .04, .045)
        k.W.poly([Q(t, z) for t, z in out], [(0, 0)] * len(out), [l(Q(t, z)) for t, z in out], blk, (*o, 0))
        for t0, t1 in ((-w - .3, -w), (w, w + .3)): c0 = Q((t0 + t1) / 2, 1.2); box(k.W, c0, (.22, .15, 1.2), white, ang, k.L)
        for j in range(10): a0, a1 = math.pi * j / 10, math.pi * (j + 1) / 10; k.W.poly([Q(r_ * math.cos(a_), Z + r_ * math.sin(a_), .08) for r_, a_ in ((w, a0), (w + .3, a0), (w + .3, a1), (w, a1))], [(0, 0)] * 4, [l(Q(0, 3))] * 4, white, (*o, 0))
    # балкон: плита на кронштейнах, коване поруччя
    br = 8.35; sp = math.radians(100); n = 28 if k.detail else 10; an = [A - sp + 2 * sp * i / n for i in range(n + 1)]
    for a0, a1 in zip(an, an[1:]):
        g = (a0 + a1) / 2; l = k.near((*P(R, g), 7)); half = br * math.sin((a1 - a0) / 2); o = (math.cos(g), math.sin(g))
        for z0, z1, r, c in ((6.6, 6.95, br, white),): k.W.poly([(*P(r, a0), z0), (*P(r, a1), z0), (*P(r, a1), z1), (*P(r, a0), z1)], [(0, 0)] * 4, [l((*P(R, g), 7))] * 4, c, (*o, 0))
        k.W.poly([(*P(R - .3, a0), 6.95), (*P(br, a0), 6.95), (*P(br, a1), 6.95), (*P(R - .3, a1), 6.95)], [(0, 0)] * 4, [l((*P(R, g), 7.1))] * 4, white, (0, 0, 1)); k.W.poly([(*P(R - .3, a1), 6.6), (*P(br, a1), 6.6), (*P(br, a0), 6.6), (*P(R - .3, a0), 6.6)], [(0, 0)] * 4, [l((*P(R, g), 6.5))] * 4, dark(aqua, .7), (0, 0, -1))
        for z, h in ((8.0, .035), (7.1, .025)): box(k.W, (*P(br - .1, g), z), (.03, half, h), iron, g, k.L)
        if k.detail:
            for t in (.0, .25, .5, .75): box(k.W, (*P(br - .1, a0 + (a1 - a0) * t), 7.5), (.014, .014, .5), iron, g, k.L)
            if an.index(a0) % 3 == 0: box(k.W, (*P(R + .75, a0), 6.3), (.8, .14, .3), white, a0, k.L); box(k.W, (*P(R + .35, a0), 5.85), (.4, .12, .3), white, a0, k.L)
    z = k.dome(*C, 14.2, 6.65, 3.0, grey, None, 18, dark(grey, .8), top=.6); lathe(k.R, (*C, 0), [(.95, z - .3), (.8, z + .35), (.3, z + .7)], 12, grey, k.L, True); rod(k, k.W, (*C, z + .5), (*C, z + 5.2), .07, .03, 6, iron)

# ---------- критий ринок «Ромашка» ----------
def market(k, b):
    orange, white, slab, metal, roofc = lin('#d9632b'), lin('#e6e3da'), lin('#9a958b'), lin('#8b9196'), lin('#4c5054'); C = (-219.8, 709.2); N = 38; R0, RW, R1 = 57.0, 54.6, 36.0
    P = lambda r, a: (C[0] + r * math.cos(a), C[1] + r * math.sin(a)); S = 5.0; k.drum(*C, RW, -3, 0, slab, N); fs, _ = k.drum(*C, RW, 0, S, white, N); k.belt(fs, 0, .5, .12, slab)
    Z = lambda r, s: (lambda t: S + (10.4 - S) * t + (3.5 - 2.0 * t) * math.sin(math.pi * s) ** .8)((R0 - r) / (R0 - R1)); m = 10 if k.detail else 6; rs = [R0, 50, 43, R1] if k.detail else [R0, R1]
    T = k.top([P(R0, TAU * i / 24) for i in range(24)], k.den * .5); T3 = []
    for i, f in enumerate(fs):
        a0, w, L = TAU * i / N, TAU / N, f[7]; pt = lambda r, s: (*P(r, a0 + w * s), Z(r, s)); l = k.near((*P(RW, a0 + w / 2), 4)); o = (*f[6], 0)
        for r0, r1 in zip(rs, rs[1:]):
            for j in range(m): q = [pt(r0, j / m), pt(r0, (j + 1) / m), pt(r1, (j + 1) / m), pt(r1, j / m)]; T3 += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        pl = [((f[0][0] + (f[1][0] - f[0][0]) * s), (f[0][1] + (f[1][1] - f[0][1]) * s), Z(RW, s) if 0 < s < 1 else S) for s in [j / m for j in range(m + 1)]]   # щипець під склепінням
        k.W.poly([pl[0], pl[-1], *pl[-2:0:-1]], [(p[0] / 4, p[2] / 4) for p in [pl[0], pl[-1], *pl[-2:0:-1]]], [l(p) for p in [pl[0], pl[-1], *pl[-2:0:-1]]], white, o)
        for j in range(m):   # помаранчевий край кожної пелюстки й підшивка
            a, c = pt(R0, j / m), pt(R0, (j + 1) / m); e, g = pt(RW, j / m), pt(RW, (j + 1) / m); q = [(a[0], a[1], a[2] - .55), (c[0], c[1], c[2] - .55), (c[0], c[1], c[2] + .18), (a[0], a[1], a[2] + .18)]; k.W.poly(q, [(0, 0)] * 4, [l(p) for p in q], orange, o)
            q = [(e[0], e[1], e[2] - .1), (g[0], g[1], g[2] - .1), (c[0], c[1], c[2] - .55), (a[0], a[1], a[2] - .55)]; k.W.poly(q, [(0, 0)] * 4, [l(p) for p in q], dark(white, .55), (0, 0, -1))
        r = random.Random(i); door = i % 5 == 2; n = 3; ww = (L - 1.3) / n
        for j in range(n): t = .65 + ww * (j + .5); k.window(f, t, .55 if not (door and j == 1) else .1, ww - .18, 3.4 if not (door and j == 1) else 3.85, False, (r.choice((0, 1, 2, 3, 3)), 2), white)
        if True: # люнета з радіальними рамами
            d = .05 if k.detail else .24; half = L / 2 - .9; h = Z(RW, .5) - S - .8; at = lambda x, z, e=0.: (f[0][0] + f[5][0] * (L / 2 + x) + f[6][0] * (d + e), f[0][1] + f[5][1] * (L / 2 + x) + f[6][1] * (d + e), S + .25 + z); arc = [(half * math.cos(math.pi * j / 10), h * math.sin(math.pi * j / 10)) for j in range(11)]; U = lambda x, z: (.755 + .24 * (x + half) / (2 * half), .30 + .15 * z / h)
            k.G.poly([at(x, z) for x, z in arc], [U(x, z) for x, z in arc], [l(at(x, z)) for x, z in arc], (1, 1, 1), o)
            if k.detail:
                for j in range(1, 10): x, z = arc[j]; g = math.hypot(x, z); nx, nz = -z / g * .05, x / g * .05; k.W.poly([at(nx, nz, .05), at(-nx, -nz, .05), at(x - nx, z - nz, .05), at(x + nx, z + nz, .05)][::-1], [(0, 0)] * 4, [l(at(0, 1))] * 4, white, o)
        if k.detail: c = P(RW + .35, a0); box(k.W, (*c, S / 2 + .3), (.45, .3, S / 2 + .3), slab, a0, k.L)
    k.tris(T3, T, metal)
    dr, _ = k.drum(*C, R1 + .1, 9.0, 15.4, dark(metal, .8), 40)   # барабан над серединою
    for z0, z1, d, c in ((10.9, 11.2, .5, metal), (12.0, 12.3, .5, metal), (14.5, 15.7, .9, orange)): k.belt(dr, z0, z1, d, c)
    for f in dr:
        for j in range(2): k.window(f, f[7] * (.27 + .46 * j), 12.5, f[7] * .42, 1.7, False, ((j * 3) % 4, 2), metal)
    n = 40; T2 = k.top([P(R1 + .6, TAU * i / 24) for i in range(24)], k.den * .35); t3 = []   # висячий дах: край вище за середину
    for (r0, z0), (r1, z1) in zip(((R1 + .5, 15.7), (26, 14.6), (14, 14.0)), ((26, 14.6), (14, 14.0), (4.2, 13.9))):
        for i in range(n): a, c = TAU * i / n, TAU * (i + 1) / n; q = [(*P(r0, a), z0), (*P(r0, c), z0), (*P(r1, c), z1), (*P(r1, a), z1)]; t3 += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    k.tris(t3, T2, roofc); g, pts = k.drum(*C, 4.4, 13.7, 15.2, metal, 12); k.cap(pts, 15.2, roofc)
    if k.detail: k.glow += [(*P(RW + 1.6, TAU * (i + .5) / N), 2.4) for i in range(2, N, 5)]

# ---------- універмаг «Київ» ----------
GLYPH = {'К': [((0, 0), (0, 1)), ((0, .5), (.6, 1)), ((0, .5), (.6, 0))], 'И': [((0, 0), (0, 1)), ((0, 0), (.6, 1)), ((.6, 0), (.6, 1))], 'Ї': [((.15, 0), (.15, .8)), ((0, .98), (.08, .98)), ((.22, .98), (.3, .98))], 'І': [((.12, 0), (.12, 1))],
         'В': [((0, 0), (0, 1)), ((0, 1), (.45, .97)), ((.45, .97), (.5, .55)), ((.5, .55), (0, .52)), ((.5, .5), (.6, .1)), ((.6, .1), (0, 0))], 'У': [((0, 1), (.3, .45)), ((.6, 1), (.2, 0))], 'Н': [((0, 0), (0, 1)), ((.6, 0), (.6, 1)), ((0, .5), (.6, .5))],
         'Е': [((0, 0), (0, 1)), ((0, 1), (.5, 1)), ((0, .5), (.42, .5)), ((0, 0), (.5, 0))], 'Р': [((0, 0), (0, 1)), ((0, 1), (.5, .95)), ((.5, .95), (.5, .5)), ((.5, .5), (0, .45))], 'М': [((0, 0), (0, 1)), ((0, 1), (.35, .4)), ((.35, .4), (.7, 1)), ((.7, 1), (.7, 0))], 'А': [((0, 0), (.32, 1)), ((.32, 1), (.64, 0)), ((.12, .35), (.52, .35))], 'Г': [((0, 0), (0, 1)), ((0, 1), (.5, 1))],
         'Т': [((0, 1), (.6, 1)), ((.3, 0), (.3, 1))], 'Ф': [((.38, 0), (.38, 1)), ((.38, .85), (.04, .74)), ((.04, .74), (.04, .4)), ((.04, .4), (.38, .28)), ((.38, .28), (.72, .4)), ((.72, .4), (.72, .74)), ((.72, .74), (.38, .85))]}
def sign(k, f, t, z, h, text, col):
    """Об'ємні літери над краєм даху: читаються ззовні"""
    a, u, n = f[0], f[5], f[6]; x = t - sum((max(max(p[0], q[0]) for p, q in GLYPH[c]) + .28) * h for c in text) / 2 + .14 * h; w = h * .075
    for c in text:
        for p, q in GLYPH[c]:
            s, e = [(x + r[0] * h, z + r[1] * h) for r in (p, q)]; l = math.dist(s, e) or 1; d = ((e[0] - s[0]) / l * w, (e[1] - s[1]) / l * w); o = (-d[1], d[0]); Q = [(s[0] - d[0] + o[0], s[1] - d[1] + o[1]), (s[0] - d[0] - o[0], s[1] - d[1] - o[1]), (e[0] + d[0] - o[0], e[1] + d[1] - o[1]), (e[0] + d[0] + o[0], e[1] + d[1] + o[1])]
            sheet(k, k.W, [(a[0] + u[0] * i + n[0] * .15, a[1] + u[1] * i + n[1] * .15, j) for i, j in Q], col)
        x += (max(max(p[0], q[0]) for p, q in GLYPH[c]) + .28) * h
def kyiv(k, b):
    sand, pale, grey, frame, conc, roofc = lin('#d8c68f'), lin('#ebe7d8'), lin('#8d8c88'), lin('#b9a67c'), lin('#d3d2cc'), lin('#5d5a56'); ring = b['pts'][0]; part = {p['id']: p['pts'] for p in b['parts']}; r = random.Random(7); B, TOP = 4.6, 13.4
    k.ring(ring, -3, 0, grey); base, body = k.ring(ring, 0, B, grey), k.ring(ring, B, TOP, sand); k.cap(ring, TOP - .4, roofc)
    lit = lambda i, j: 3 if j or (i * 5) % 7 else 1   # вітражі темні, світяться поодинокі шибки внизу
    def glass(f, t0, t1, top, d):   # вітражний ризаліт: каркас і скло рівними шибками
        k.ledge(f, t0, t1, B, top, d, frame, -.6); nx = max(1, round((t1 - t0 - .3) / 2.0)); nz = round((top - B - .3) / 2.3); w, h = (t1 - t0 - .3) / nx, (top - B - .3) / nz
        for i in range(nx):
            for j in range(nz): k.window(f, t0 + .15 + w * (i + .5), B + .15 + h * j, w - .07, h - .07, False, (lit(i, j), 2), frame, deep=d + (.02 if k.detail else .2)) if not k.detail else pane(f, t0 + .15 + w * i, t0 + .08 + w * (i + 1), B + .15 + h * j, B + .08 + h * (j + 1), d + .03, lit(i, j))
    def pane(f, t0, t1, z0, z1, d, c):
        a, _, _, _, _, u, n, _ = f; q = [(a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d, z) for t, z in ((t0, z0), (t1, z0), (t1, z1), (t0, z1))]; e = .012; k.G.poly(q, [(c / 4 + e, .25 + e), ((c + 1) / 4 - e, .25 + e), ((c + 1) / 4 - e, .5 - e), (c / 4 + e, .5 - e)], [k.on(f, p) for p in q], (1, 1, 1), (*n, 0))
    def panel(f, t0, t1, z0, z1, c): d = .04 if k.detail else .16; q = [(f[0][0] + f[5][0] * t + f[6][0] * d, f[0][1] + f[5][1] * t + f[6][1] * d, z) for t, z in ((t0, z0), (t1, z0), (t1, z1), (t0, z1))]; k.W.poly(q, [(p / 4, z / 4) for p, z in ((t0, z0), (t1, z0), (t1, z1), (t0, z1))], [k.on(f, p) for p in q], c, (*f[6], 0))
    for f, g in zip(base, body):
        L = f[7]
        if L < 2.5: continue
        n = max(1, int((L - .6) // 3.1)); w = (L - .6) / n
        for i in range(n): k.window(f, .3 + w * (i + .5), .3, w - .25, 3.0, False, (r.choice((0, 1, 2, 2, 3)), 2), grey)
        k.ledge(g, -.3, L + .3, B - .9, B + .1, .35, grey)
        m = max(1, round(L / 8.5)); m += 1 - m % 2; s = L / m   # непарна кількість: на обох кінцях скло, як на розі з фото
        for i in range(m):
            t0, t1 = s * i, s * (i + 1)
            if i % 2 == 0: glass(g, t0 + (.0 if i else -.3), t1 + (.0 if i < m - 1 else .3), 15.6 if i in (0, m - 1) and L > 12 else 13.0, .55 if i in (0, m - 1) else .3); continue
            top = 14.4 if i % 4 == 1 else 13.9; k.ledge(g, t0, t1, TOP - .3, top, .02, pale, -.5); k.ledge(g, t0 - .05, t1 + .05, top, top + .18, .12, frame, -.6)
            rows = int((TOP - B - .4) / .52); cols = max(2, round(s / 1.15)); cw = (s - .1) / cols   # шаховий візерунок панелей
            for y in range(rows):
                z = B + .2 + y * .52
                for x in range(cols):
                    if (x + y) % 2 and (2 < y < rows * .42 or y > rows * .58): c = pale if y > rows * .5 else lin('#b7ac94'); panel(g, t0 + .05 + cw * x, t0 + .05 + cw * (x + 1), z, z + .5, c)
            if not k.detail: continue
            c = lin(r.choice(('#7c2a2a', '#2c4a5e', '#33503c', '#c9c4b6'))); k.ledge(g, t0 + s * .14, t0 + s * .86, B + 3.9, B + 5.4, .25, c)   # порожні щити для вивісок
    # висока частина з горизонтальними смугами вікон і вузький верх із ребрами
    mid = part['402591838']; fs = k.ring(mid, TOP - .5, 21.4, conc); k.cap(mid, 21.2, roofc)
    for f in fs:
        if f[7] < 2.5: continue
        n = max(1, int((f[7] - .8) // 2.6)); w = (f[7] - .8) / n
        for z in (15.0, 18.2):
            for i in range(n): k.window(f, .4 + w * (i + .5), z, w - .12, 1.6, False, (r.choice((0, 0, 3, 3, 1)), 1), conc)
        k.belt([f], 17.1, 17.7, .45, conc); k.belt([f], 20.6, 21.4, .5, conc)
    top = part['703202354']; fs = k.ring(top, 21.0, 27.3, dark(conc, .9)); k.cap(top, 27.1, roofc); k.belt(fs, 26.4, 27.4, .6, conc)
    for f in fs:
        L = f[7]
        if L < 5: continue
        n = round(L / 1.6); k.window(f, L / 2, 22.0, L - 1.2, 1.7, False, (3, 1), conc) if L < 7 else [k.window(f, (i + .5) * L / round(L / 3.2), 22.2, 2.8, 1.8, False, (3 if i % 3 else 0, 1), conc) for i in range(round(L / 3.2))]
        if k.detail: k.pilasters(f, [i * L / n for i in range(n + 1)], 24.2, 26.4, .3, .5, conc)
        if L > 30 and f[6][0] * -.55 + f[6][1] * -.83 > 0: sign(k, f, L * .34, 27.7, 1.9, 'УНІВЕРМАГ', lin('#23407c')); sign(k, f, L * .74, 27.7, 2.9, 'КИЇВ', lin('#a8262c'))
    if k.detail: k.glow += [(*[(f[0][i] + f[1][i]) / 2 + f[6][i] * 1.6 for i in (0, 1)], 2.2) for f in base if f[7] > 9]

# ---------- фонтан «Садко» ----------
def curtain(k, f, lip, h, low, along):
    """Вода переливається через край і падає дугою. Рухає її шейдер fallBit: u = метри вздовж краю, v = секунди польоту від краю (до краю менше нуля), колір: частка падіння, 1 = піна внизу"""
    V = .6; T = math.sqrt(2 * (h + .015 - low) / 9.8); l = k.near((*[(f[0][i] + f[1][i]) / 2 for i in (0, 1)], (h + low) / 2)); side = []
    for p in (f[0], f[1]):   # на стику двох граней вода тече по бісектрисі, без щілини
        m = [q[6] for q in lip if min(math.dist(p, q[0]), math.dist(p, q[1])) < .05]; x, y = sum(q[0] for q in m), sum(q[1] for q in m); g = math.hypot(x, y); c = max(.6, (x * f[6][0] + y * f[6][1]) / g); side.append((x / g / c, y / g / c))
    E = .12; rows = [(-.5, h + .012, -(.5 + E) / V, 0, 0)] + [(E + V * T * j / 7, h + .015 - 4.9 * (T * j / 7) ** 2, T * j / 7, j / 7, 0) for j in range(8)]; e1 = rows[-1][0]; band = [(e1 - .12, low + .012, 0, 0, 1), (e1 + .75, low + .012, .87, 1, 1)]
    P = lambda w, e, z: (*[f[w][i] + side[w][i] * e for i in (0, 1)], z); n = max(1, round(f[7] / 1.2)); mix = lambda a, c, t: tuple(u + (v - u) * t for u, v in zip(a, c))
    for a, c in [*zip(rows, rows[1:]), band]:
        d = math.hypot(c[0] - a[0], c[1] - a[1]); s, z = (a[1] - c[1]) / d, (c[0] - a[0]) / d
        for i in range(n):
            q = [(i / n, c), ((i + 1) / n, c), ((i + 1) / n, a), (i / n, a)]; p = [mix(P(0, r[0], r[1]), P(1, r[0], r[1]), t) for t, r in q]; k.F.poly(p, [(along + f[7] * t, r[2]) for t, r in q], [l((*e[:2], (h + low) / 2)) for e in p], (0, 0, 0), (f[6][0] * s, f[6][1] * s, z)); k.F.c[-4:] = [(r[3], r[4], 0) for _, r in q]
def sadko(k, b):
    red, black, bronze, foam = lin('#6d423a'), lin('#2b2829'), lin('#7f5b35'), lin('#b9ccd3'); ring = b['pts'][0]; o = (.857, -.515); d0 = min(p[0] * o[0] + p[1] * o[1] for p in ring); r = random.Random(3); prev = .1; k.ring(ring, -2, 0, black)
    for i, (d, h) in enumerate(((99, .6), (28.5, 1.15), (21.5, 1.75), (14.5, 2.4))):   # чотири каскади вниз до мосту
        p = inset(clip(ring, o, d0 + d), .02 + .55 * i); fs = k.ring(p, 0, h, red); q = inset(p, .5); z = h - .1
        for f in fs: k.ledge(f, 0, f[7], h - .16, h, .1, black)
        for a, c, a2, c2 in zip(p, p[1:] + p[:1], q, q[1:] + q[:1]):
            v = [(*a, h), (*c, h), (*c2, h), (*a2, h)]; l = k.near(v[0]); k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], black, (0, 0, 1)); v = [(*c2, z - .3), (*a2, z - .3), (*a2, h), (*c2, h)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], black)
        T = k.top(p); t3 = [tuple((*q[j], z) for j in t) for t in k.tess([[(*e, 0) for e in q]])]; k.proxy.append((t3, T.r, T.box))
        for t in t3:
            if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0: t = t[::-1]
            k.P.poly(list(t), [(e[0] / 8, e[1] / 8) for e in t], [T(e) for e in t], (1, 1, 1), (0, 0, 1))
        lip = [f for f in fs if i and f[7] > .3 and f[6][0] * o[0] + f[6][1] * o[1] > .75]; along = 0.
        for f in lip:   # завіса води падає з кожного уступу в нижчу чашу
            k.falls.append(((*f[0], prev), (*f[1], prev)))
            if k.detail: curtain(k, f, lip, h, prev, along); along += f[7]; continue
            n = max(1, int(f[7] / 2.5)); s = f[7] / n; Q = lambda t, z, e: (f[0][0] + f[5][0] * t + f[6][0] * e, f[0][1] + f[5][1] * t + f[6][1] * e, z)
            for j in range(n):
                c = dark(foam, r.uniform(.45, .95))
                for (z0, e0), (z1, e1) in (((h + .02, .02), (h - .12, .14)), ((h - .12, .14), (prev, .24))): sheet(k, k.O, [Q(j * s, z1, e1), Q((j + 1) * s, z1, e1), Q((j + 1) * s, z0, e0), Q(j * s, z0, e0)], c)
        prev = h - .08
    # Садко з гуслями на скелі, довкола три русалки
    C = (106.7, 51.3); A = math.atan2(o[1], o[0]); F = turn(C, A); Z = 2.3; G = k.B; n = 14 if k.detail else 5; p3 = lambda x, y, z: (*F(x, y), Z + z); lim = lambda a, c, r0, r1: rod(k, G, p3(*a), p3(*c), r0, r1, n, bronze); bl = lambda c, q, sq=1.: ball(k, G, p3(*c), q, bronze, n, sq)
    for x, y, z, q in ((0, 0, .5, 1.05), (.6, .5, .3, .75), (-.5, -.6, .4, .8), (-.3, .6, 1.0, .7), (.1, -.1, 1.45, .72)): bl((x, y, z), q, .85)
    bl((0, 0, 2.35), .36); lim((0, 0, 2.3), (.05, 0, 3.15), .33, .4); bl((.05, 0, 3.2), .38, .6); lim((.05, 0, 3.3), (.08, 0, 3.55), .13, .12); bl((.1, 0, 3.72), .23, 1.2); lathe(G, (*F(.06, 0), Z), [(.27, 3.82), (.2, 4.0), (.02, 4.08)], n, bronze, k.L, True)
    for s in (1, -1): lim((0, .2 * s, 2.35), (.75, .32 * s, 2.45), .2, .16); lim((.75, .32 * s, 2.45), (.85, .3 * s, 1.55), .15, .1); bl((.95, .3 * s, 1.5), .15, .6); lim((.05, .4 * s, 3.2), (.3, .58 * s, 2.75), .13, .1); lim((.3, .58 * s, 2.75), (.68, .2 * s, 2.85), .1, .07)
    box(G, p3(.62, 0, 2.72), (.22, .62, .07), dark(bronze, .8), A, k.L)   # гуслі
    lim((-.2, -.35, 3.1), (-.6, -.5, 1.9), .25, .4)   # плащ
    for a in (.5, 2.4, 4.4):
        u, v = math.cos(a), math.sin(a); q = lambda t, w, z: (u * t - v * w, v * t + u * w, z); lim(q(1.5, 0, .55), q(1.65, .1, 1.35), .26, .24); bl(q(1.68, .1, 1.45), .25, .6); lim(q(1.7, .1, 1.5), q(1.72, .1, 1.7), .09, .08); bl(q(1.74, .1, 1.86), .19, 1.15); bl(q(1.6, .05, 1.9), .2)
        lim(q(1.68, .3, 1.45), q(1.4, .9, 1.75), .09, .06); lim(q(1.68, -.12, 1.45), q(2.05, -.45, 1.0), .09, .06); prv = (1.5, 0, .55)
        for j in range(1, 8): t = j / 7; cur = (1.5 + .45 * math.sin(t * 4), -1.9 * t, .5 + .25 * math.sin(t * 6) + .9 * t ** 3); lim(q(*prv), q(*cur), .27 * (1 - .75 * (j - 1) / 7), .27 * (1 - .75 * t)); prv = cur
        for s in (1, -1): sheet(k, G, [p3(*q(*e)) for e in (prv, (prv[0] + .45 * s, prv[1] - .15, prv[2] + .55), (prv[0] + .12 * s, prv[1] - .1, prv[2] + .45))], bronze)
    # струмені малює гра (src/render/pixi/fountain.ts), звідси лише місця сопел: висота струменя, розліт
    for x, y, h, wide in ((-4.5, 6, 5.2, .9), (-5, 12, 6.4, 1.1), (-3.5, 18, 5.2, .9), (-5.5, -4, 4.4, .8), (4, 24, 3.4, .6), (1.5, 9, 3.2, .6), (17, 13, 2.2, .5), (17, 20, 2.2, .5), (10, 16, 2.4, .5)):
        k.jets.append((*F(x, y), 2.3 if x < 5 else 1.65 if x < 12 else 1.05, (h, wide)))

# ---------- пам'ятник рафінаду («Сахарок») ----------
def sugar(k, b):
    white, joint, granite = lin('#dedbd0'), lin('#2a2927'), lin('#3d3d40'); p = b['pts'][0]; c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)); A = math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]); F = turn(c, A); s, r = .61, random.Random(2)
    sq = [F(u * 2.2, v * 2.2) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; z0 = .42; k.ring(sq, -1.5, z0, granite); k.cap(sq, z0, granite)   # площа похила: нижча плита ховала кут під бруківку
    X = lambda i: (i - 1.5) * s
    core = [F(*q) for q in ((-2 * s + .03, -s + .03), (s - .03, -s + .03), (s - .03, 2 * s - .03), (-2 * s + .03, 2 * s - .03))]; col = joint if k.detail else white; k.ring(core, z0, z0 + 4 * s - .03, col); k.cap(core, z0 + 4 * s - .03, col)
    def cube(i, j, za, zb): shade = r.uniform(.88, 1); box(k.W, (*F(X(i), X(j)), z0 + (za + zb) / 2), (s / 2 - .018, s / 2 - .018, (zb - za) / 2 - .016), tuple(v * shade for v in white), A, k.L)
    if k.detail:
        for i in range(3):
            for j in range(1, 4):
                for z in range(4): cube(i, j, z * s, (z + 1) * s)
    for n, (i, j) in enumerate([(0, 0), (1, 0), (2, 0), (3, 0), (3, 1), (3, 2), (3, 3)]):   # сходинки обходять великий куб, кожна на третину кубика вища
        z = (1 + n / 3) * s; x, y = F(X(i), X(j)); box(k.W, (x, y, z0 + z / 2), (s / 2 - .04, s / 2 - .04, z / 2 - .03), joint, A, k.L)
        while z > .02: cube(i, j, max(0, z - s), z); z -= s

# ---------- податкова на Покровській площі ----------
def tax(k, b):
    """Червона мансарда, один черепичний козирок під третім поверхом, суцільне скло внизу. Крайнє ліве крило стоїть над проїздом у двір: ліворуч його замикає глуха стіна сусіднього будинку"""
    white, trim, red, brown, granite, grey, flat = lin('#e9e6de'), lin('#f3f1ea'), lin('#a5342b'), lin('#7a4a2c'), lin('#6e4a40'), lin('#8a8b8d'), lin('#6a6663'); r = random.Random(4); T = b['passage']['top']; P3 = T + 3.6; (A, B), (B1, F1) = b['passage']['cut']; ring = b['pts'][0]
    far = lambda p, q: math.dist(p, q); G, R, S, K = [min(ring, key=lambda p: far(p, q)) for q in ((24.0, 44.2), (33.7, 59.1), (4.7, 77.8), (-2.5, 66.6))]; L = far(A, G); u = ((G[0] - A[0]) / L, (G[1] - A[1]) / L); at = lambda t: (A[0] + u[0] * t, A[1] + u[1] * t); front = lambda f: f[6][0] * u[1] - f[6][1] * u[0] > .95
    low = [F1, G, R, S, K, B1]; k.ring(low, -3, 0, granite); base = k.ring(low, 0, T, white); up = k.ring([A, G, R, S, K, B], T, P3, white); jamb = base[-1]; bf = base[0]; uf = up[0]; k.cap([A, at(7.4), K, B], P3 - .1, flat)
    # стеля проїзду: світло бере з бічної стіни, лампа посередині
    q = [(*p, T) for p in (B, B1, F1, A)]; o = k.top([p[:2] for p in q], .5); k.proxy.append(([(q[0], q[1], q[2]), (q[0], q[2], q[3])], o.r, o.box)); l = k.near((*[(F1[i] + B1[i]) / 2 for i in (0, 1)], T - .8)); k.W.poly(q, [(p[0] / 4, p[1] / 4) for p in q], [l(p) for p in q], dark(white, .75), (0, 0, -1)); k.glow.append((*[(F1[i] + B1[i] + A[i] + B[i]) / 4 for i in (0, 1)], T - .4))
    k.ledge(jamb, 0, jamb[7], -1.5, 1.9, .03, grey)
    def pane(f, t0, t1, z0, z1, d, c, row=2):
        a, _, _, _, _, e, n, _ = f; d = d if k.detail else d + .2; q = [(a[0] + e[0] * t + n[0] * d, a[1] + e[1] * t + n[1] * d, z) for t, z in ((t0, z0), (t1, z0), (t1, z1), (t0, z1))]; m = .012; v = 1 - row / 4; k.G.poly(q, [(c / 4 + m, v - .25 + m), ((c + 1) / 4 - m, v - .25 + m), ((c + 1) / 4 - m, v - m), (c / 4 + m, v - m)], [k.on(f, p) for p in q], (1, 1, 1), (*n, 0))
    # перший і другий поверхи: вітрини в брунатних рамах, над ними білий пояс і стрічка вікон
    W = bf[7]; n = round((W - .8) / 1.55); w = (W - .8) / n; door = n // 2
    k.ledge(bf, 0, W, -1.5, .4, .12, granite); k.ledge(bf, .4, W - .4, .4, 2.8, .05, brown); k.ledge(bf, 0, W, 2.8, 3.75, .3, white); k.ledge(bf, .4, W - .4, 3.75, T - .3, .05, trim)
    for i in range(n):
        t0, t1 = .4 + w * i, .4 + w * (i + 1); d = i in (door, door + 1); pane(bf, t0 + .06, t1 - .06, .12 if d else .48, 2.72, .14 if d else .07, r.choice((1, 2, 3, 3, 0)) if not d else 1); pane(bf, t0 + .05, t1 - .05, 3.83, T - .38, .07, r.choice((3, 3, 0, 3, 1, 2)))
    if k.detail:
        for t, m, c in ((4.5, 1.6, '#3d8a4e'), (9.8, 2.6, '#a23a35'), (18.6, 3.2, '#d8d4c8')): k.ledge(bf, t - m, t + m, 2.9, 3.65, .38, lin(c), .3)   # щити без написів
        t = .4 + w * (door + 1)
        for i in range(6): k.ledge(bf, t - 2.2, t + 2.2, -2.2, .1 - .17 * i, .9 + .32 * i, lin('#8d7a72'))
        k.glow.append((*[bf[0][i] + bf[5][i] * t + bf[6][i] * 1.4 for i in (0, 1)], 2.5))
    # білий пояс і похилий черепичний козирок уздовж усього фасаду, також над проїздом
    k.ledge(uf, 0, L, T - .3, T + .25, .75, trim); a, _, _, _, _, e, m, _ = uf; Q = lambda t, d, z: (a[0] + e[0] * t + m[0] * d, a[1] + e[1] * t + m[1] * d, z); hz = math.hypot(.7, .95)
    N = 14 if k.detail else 1
    for i in range(N): t0, t1 = L * i / N, L * (i + 1) / N; q = [Q(t0, .95, T + .25), Q(t1, .95, T + .25), Q(t1, 0, T + .95), Q(t0, 0, T + .95)]; l = lambda p: k.on(uf, (p[0], p[1], T + .6)); k.R.poly(q, [(t0 / 2.4, 0), (t1 / 2.4, 0), (t1 / 2.4, hz / 4), (t0 / 2.4, hz / 4)], [l(p) for p in q], red)
    k.ledge(uf, 0, L, T + .17, T + .25, .97, red); q = [Q(0, 0, T + .25), Q(0, .95, T + .25), Q(0, 0, T + .95)]; k.W.poly(q[::-1], [(0, 0)] * 3, [k.on(uf, p) for p in q], red)
    # третій поверх: групи вікон між білими простінками
    n = round((L - .6) / 5.7); s = (L - .6) / n
    for i in range(n):
        t0, t1 = .3 + s * i + .45, .3 + s * (i + 1) - .45; k.ledge(uf, t0, t1, T + 1.2, T + 2.65, .04, trim); g = (t1 - t0) / 4
        for j in range(4): pane(uf, t0 + g * j + .05, t0 + g * (j + 1) - .05, T + 1.27, T + 2.58, .06, r.choice((0, 0, 1, 3, 3)), 1)
        if k.detail and i % 2: k.ledge(uf, t1 + .05, t1 + .85, T + 1.7, T + 2.25, .4, lin('#d6d4ce'))
    k.ledge(uf, 0, 7.4, P3 - .02, P3 + .12, .12, red, -.3)
    # двір: звичайні вікна
    for fs, zs in ((base, (.95, 4.0)), (up, (T + 1.1,))):
        for f in fs:
            if front(f) or f is jamb or f[7] < 3 or far(f[0], G) < .1 or far(f[1], A) < .1: continue
            for t in spaced(f[7], 3.1):
                for z in zs: k.window(f, t, z, 1.7, min(1.5, T - z - .3) if z < T else 1.5, False, (r.choice((0, 0, 1, 2, 3)), 1), trim)
    # мансарда: крутий схил із червоними люкарнами
    M = [at(7.4), G, R, S, K]; z0, z1 = P3 - .1, P3 + 2.9; out, inn = inset(M, -.45), inset(M, 1.0); C = k.top(out, k.den * .8); t3 = []; hz = math.hypot(z1 - z0, 1.45)
    k.proxy.append(([v for i in range(5) for p, q, c, d in [(out[i], out[(i + 1) % 5], inn[(i + 1) % 5], inn[i])] for v in (((*p, z0), (*q, z0), (*c, z1)), ((*p, z0), (*c, z1), (*d, z1)))], C.r, C.box)); fs = k.ring(M, P3 - .5, P3 + .02, white)
    for i in range(5):
        p, q, c, d = out[i], out[(i + 1) % 5], inn[(i + 1) % 5], inn[i]; D = far(p, q); v = [(*p, z0), (*q, z0), (*c, z1), (*d, z1)]; k.R.poly(v, [(0, 0), (D / 2.4, 0), ((D - 1.45) / 2.4, hz / 4), (1.45 / 2.4, hz / 4)], [C(e) for e in v], red); l = k.near((*M[i], P3)); v = [(*M[i], z0), (*M[(i + 1) % 5], z0), (*q, z0), (*p, z0)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], dark(red, .6), (0, 0, -1))
    k.cap(inn, z1, flat)
    for i, f in enumerate(fs):
        if i == 1 or f[7] < 9: continue   # до високої частини мансарда тулиться стіною
        n = max(1, round((f[7] - 1) / 5.2)); s = (f[7] - 1) / n
        for j in range(n):
            t = .5 + s * (j + .5); h = 1.75; k.ledge(f, t - h - .3, t + h + .3, z0 - .02, z0 + 2.45, .5, red, -1.3); k.ledge(f, t - h, t + h, z0 - .05, z0 + 2.15, .52, trim, .4); k.ledge(f, t - h - .45, t + h + .45, z0 + 2.15, z0 + 2.45, .72, red, -1.3); g = h * 2 / 3
            for x in range(3): pane(f, t - h + g * x + .06, t - h + g * (x + 1) - .06, z0 + .75, z0 + 2.07, .54, r.choice((0, 0, 3, 3, 1)), 1)
            if k.detail and j % 2: k.ledge(f, t - .4, t + .4, z0 + .02, z0 + .58, .85, lin('#d6d4ce'), .52)

KINDS = dict(manufaktura=manufaktura.build, mcd=mcd.build, theatre=theatre.build, library=library.build, tax=tax, museum=museum, market=market, kyiv=kyiv, sadko=sadko, sugar=sugar, **heritage.KINDS, **civic.KINDS, **estates.KINDS, **trade.KINDS, **statues.KINDS, **curios.KINDS, **venues.KINDS)
