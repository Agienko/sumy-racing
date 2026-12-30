"""Макдоналдс навпроти універмагу «Київ». План з OpenStreetMap, вигляд за Google Street View 2015 року (лише для звіряння); розміри оцінено на око, боки й тил, яких не видно з площі, вигадано."""
import math
from geo import lin
from props import box, tube

def arc(cx, cy, rx, ry, a0, a1, n=8): return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
ARCH = [(0, 0), (.03, .42), (.1, .78), (.2, .98), (.28, 1), (.37, .9), (.46, .6), (.5, .22)]
FONT = {'M': [ARCH, [(1 - x, y) for x, y in ARCH]], 'c': [arc(.27, .33, .26, .31, 50, 310)], 'D': [[(0, 0), (0, 1)], arc(0, .5, .6, .5, 90, -90)], 'o': [arc(.28, .33, .27, .31, 0, 360, 12)], 'n': [[(0, 0), (0, .64)], arc(.24, .38, .24, .26, 180, 0), [(.48, .38), (.48, 0)]],
        'a': [arc(.27, .33, .26, .31, 0, 360, 12), [(.53, 0), (.53, .64)]], 'l': [[(0, 0), (0, 1)]], 'd': [arc(.27, .33, .26, .31, 0, 360, 12), [(.53, 0), (.53, 1)]], "'": [[(.1, .74), (.1, 1)]], 's': [[(.4, .55), (.22, .64), (.04, .52), (.12, .37), (.32, .28), (.4, .14), (.22, .01), (0, .1)]]}
def inset(p, d):
    """Контур проти годинникової стрілки, зсунутий усередину на d; кут може бути й увігнутим"""
    out = []; n = len(p)
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]; e, f = [(q[0] / math.hypot(*q), q[1] / math.hypot(*q)) for q in ((b[0] - a[0], b[1] - a[1]), (c[0] - b[0], c[1] - b[1]))]; m = (-e[1] - f[1], e[0] + f[0]); q = d * 2 / max(.6, m[0] ** 2 + m[1] ** 2); out.append((b[0] + m[0] * q, b[1] + m[1] * q))
    return out

def build(k, b):
    peach, dark, roof, white, gutter, stone, yellow = lin('#dea684'), lin('#3a2f2a'), lin('#3d3530'), lin('#efece4'), lin('#c9c2b2'), lin('#8a857c'), lin('#f2b01e'); ring = b['pts'][0]; E, T, OUT, IN = 3.25, 5.75, 1.0, 1.7
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, E, peach); front = max(fs, key=lambda f: f[6][0] * .77 + f[6][1] * .64 + (f[7] > 15) * .3)   # фасад до площі: дивиться на північний схід
    k.belt(fs, 0, .35, .06, stone); trim = lin('#d9d5ca')
    def glass(f, t, w, h, z, c=2): k.window(f, t, z, w, h, False, (c, 2), trim)
    L = front[7]; k.ledge(front, .3, 3.9, 0, 3.0, .05, dark)
    for t in (1.2, 2.95): glass(front, t, 1.4, 2.5, .25, 1)
    for t, w, z, c in ((5.9, 1.5, .5, 0), (7.6, 1.5, .1, 1), (11.0, 2.7, .75, 2), (14.7, 2.4, .75, 1), (18.6, 2.8, .75, 2)): glass(front, t, w, 2.75 - z, z, c)
    for i, f in enumerate(fs):
        if f is front or f[7] < 4: continue
        n = max(1, int((f[7] - 1) // 3.6)); s = f[7] / n
        for j in range(n): glass(f, s * (j + .5), 2.2, 2.0, .75, (i + j) % 3)
    if k.detail: k.glow += [(*[(f[0][i] + f[5][i] * f[7] * q + f[6][i] * 1.6) for i in (0, 1)], 2.3) for f in fs if f[7] > 9 for q in (.3, .75)] + [(*[front[0][i] + front[5][i] * t + front[6][i] * 2.2 for i in (0, 1)], E + 1.9) for t in (8.4, 10.8, 13.2)]   # останні три освітлюють вивіску
    # мансарда: крутий темний схил, світлий жолоб, підшивка
    out, inn = inset(ring, -OUT), inset(ring, IN); C = k.top(out, k.den * .8); n = len(ring); hz = math.hypot(T - E, OUT + IN); px = []
    for i in range(n):
        p, q, c, d = out[i], out[(i + 1) % n], inn[(i + 1) % n], inn[i]; D = math.dist(p, q); v = [(*p, E), (*q, E), (*c, T), (*d, T)]; px += [(v[0], v[1], v[2]), (v[0], v[2], v[3])]
        k.R.poly(v, [(0, 0), (D / 2.4, 0), ((D - OUT - IN) / 2.4, hz / 4), ((OUT + IN) / 2.4, hz / 4)], [C(e) for e in v], roof); l = k.near((*[(ring[i][j] + ring[(i + 1) % n][j]) / 2 for j in (0, 1)], E - .2))
        v = [(*ring[i], E - .02), (*ring[(i + 1) % n], E - .02), (*q, E - .02), (*p, E - .02)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], tuple(e * .7 for e in white), (0, 0, -1)); v = [(*p, E - .06), (*q, E - .06), (*q, E + .16), (*p, E + .16)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], gutter)
    k.proxy.append((px, C.r, C.box)); k.cap(inn, T, tuple(v * 1.6 for v in roof))
    # білі зігнуті ребра на схилі
    for f in fs:
        if f[7] < 6: continue
        a, u, m = f[0], f[5], f[6]; P = lambda t, d, z: (a[0] + u[0] * t + m[0] * d, a[1] + u[1] * t + m[1] * d, z); slope = lambda z: OUT - (OUT + IN) * (z - E) / (T - E)
        ts = (3.9, 17.6) if f is front else [f[7] * (j + .5) / max(1, round(f[7] / 6)) for j in range(max(1, round(f[7] / 6)))]
        for t in ts:
            l = C(P(t, -.2, E))   # світло беремо з даху поруч: стіна під ним у тіні навісу
            for p, q in ((P(t, slope(E + .35) + .12, E + .35), P(t, slope(T) + .12, T + .15)), (P(t, slope(T) + .2, T + .09), P(t, slope(T) - .55, T + .42))): i = k.W.k; tube(k.W, p, q, .15, .15, 4, white); k.W.l[i:] = [l] * (k.W.k - i)
    # напис на схилі: жовта «М» і білі літери на стійках
    a, u, m = front[0], front[5], front[6]; h0, h1, z, w, gap = 1.45, 1.2, E + .75, .075, .2; text = "McDonald's"; size = lambda c: h0 if c == 'M' else h1; wide = lambda c: max(p[0] for s in FONT[c] for p in s) * size(c); x = 10.8 - (sum(map(wide, text)) + gap * (len(text) - 1)) / 2
    for c in text:
        sun = C((a[0] + u[0] * x + m[0] * .1, a[1] + u[1] * x + m[1] * .1, z)); h = size(c); r = w * (1.5 if c == 'M' else 1.25)
        for s in FONT[c]:
            for (x0, y0), (x1, y1) in zip(s, s[1:]):
                e = math.hypot(x1 - x0, y1 - y0) or 1; d = ((x1 - x0) / e * r * .5, (y1 - y0) / e * r * .5); o = (-d[1] * 2, d[0] * 2); q = [(x + x0 * h - d[0] + o[0], z + y0 * h - d[1] + o[1]), (x + x0 * h - d[0] - o[0], z + y0 * h - d[1] - o[1]), (x + x1 * h + d[0] - o[0], z + y1 * h + d[1] - o[1]), (x + x1 * h + d[0] + o[0], z + y1 * h + d[1] + o[1])]
                for g, back in ((.42, 0), (.34, 1)): v = [(a[0] + u[0] * i + m[0] * g, a[1] + u[1] * i + m[1] * g, j) for i, j in q]; col = yellow if c == 'M' else white; k.W.poly(v[::-1] if back else v, [(0, 0)] * 4, [sun] * 4, tuple(e_ * .5 for e_ in col) if back else col, (m[0] * (1 - 2 * back), m[1] * (1 - 2 * back), 0))
        x += wide(c) + gap
    if k.detail:   # витяжки на даху
        c = [sum(p[i] for p in ring) / n for i in (0, 1)]
        for dx, dy, s, h in ((1.5, -1, .7, .6), (-2, .5, .45, .8), (3, 2, .5, .45)): box(k.W, (c[0] + dx, c[1] + dy, T + h / 2), (s, s * .7, h / 2), lin('#a3a5a4'), .7, k.L)
