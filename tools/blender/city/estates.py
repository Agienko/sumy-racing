"""Садиба Сумовських, конгрес-центр СумДУ, філармонія, Театр юного глядача, червоний корпус Олександрівської гімназії.
Плани з OpenStreetMap, вигляд за фото з Wikimedia Commons і Google Maps (переглянуто в браузері, CREDITS.md). Висоти й кроки вікон оцінено на око, задні фасади спрощено."""
import math
from geo import lin
from parts import at, bay, chimneys, clean, disc, face, halo, hip, merlons, pane, plinth, post, rail, shade, slab, spread, steps, teeth, turn
from heritage import plain
from props import box, lathe

def crown(k, f, t0, t1, z, col, s=1.):
    """Карниз лише на відкритій частині стіни: під ризалітом він був би чорним"""
    for d, a, b in ((.15, -.95, -.6), (.35, -.6, -.3), (.62, -.3, 0)): k.ledge(f, t0, t1, z + a * s, z + b * s, d * s, col)
def rust(k, f, t0, t1, z0, z1, col, step=.52, d=.05):
    if k.detail:
        for i in range(int((z1 - z0) / step)): k.ledge(f, t0, t1, z0 + i * step, z0 + i * step + .07, d, col)
def quoins(k, f, t, z0, z1, col, s=1, d=.12):
    if k.detail:
        for j in range(int((z1 - z0) / .55)): w = .75 if j % 2 else .5; k.ledge(f, *sorted((t, t + s * w)), z0 + j * .55, z0 + j * .55 + .46, d, col)
def balcony(k, f, t0, t1, z, col, iron, d=1.2, solid=False):
    """Плита на кронштейнах; огорожа ґратчаста або з балясин"""
    k.ledge(f, t0, t1, z - .22, z, d, col); P = at(f); A = turn(f)
    for t in (t0 + .3, t1 - .3): k.ledge(f, t - .12, t + .12, z - .7, z - .22, d * .7, col)
    if solid: rail(k, f, t0 + .1, t1 - .1, z, .85, col, d - .15, 1.6); return
    for a, b in ((P(t0 + .05, d - .06, 0), P(t1 - .05, d - .06, 0)), (P(t0 + .05, .1, 0), P(t0 + .05, d - .06, 0)), (P(t1 - .05, .1, 0), P(t1 - .05, d - .06, 0))):
        L = math.dist(a, b); m = [(a[i] + b[i]) / 2 for i in (0, 1)]; r = math.atan2(b[1] - a[1], b[0] - a[0])
        for zz in (z + .1, z + .95): box(k.W, (*m, zz), (L / 2, .03, .03), iron, r, k.L)
        n = max(1, round(L / (.24 if k.detail else 1.2)))
        for i in range(n + 1): box(k.W, (a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, z + .5), (.018, .018, .45), iron, r, k.L)
def arc(c, z, r, a0=0., a1=math.pi, n=10): return [(c + r * math.cos(a0 + (a1 - a0) * i / n), z + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]

# ---------- садиба Суханових-Сумовських ----------
def estate(k, b):
    low, pale, white, stone, metal, wood, mint = lin('#d2c4a8'), lin('#e4e5d3'), lin('#f0eee4'), lin('#8e8a82'), lin('#7c8784'), lin('#6b4327'), lin('#c3d6d2'); ring = clean(b['pts'][0]); H, M = 10.2, 4.7
    k.ring(ring, -3, 0, stone); lo, hi = k.ring(ring, 0, M, low), k.ring(ring, M, H, pale); f, g = [face(q, (-322.4, -152), (-306.8, -133.9)) for q in (lo, hi)]; L = f[7]; c = L / 2; hip(k, ring, H, 1.5, 3.6, metal); others = [q for q in hi if q is not g]
    k.belt([q for q in lo if q is not f], 0, .75, .14, stone); k.belt([q for q in lo if q is not f], M - .3, M + .1, .2, white); k.cornice(others, H, white, .9); wing, mid = L * .29, L * .215; a, d = wing, c - mid / 2
    for t0, t1, e in ((0, a, .75), (L - a, L, .75), (d, c + mid / 2, .95)):
        p, q = bay(k, f, t0, t1, e, -3, M, low), bay(k, g, t0, t1, e, M, H, pale, metal); w = p[7]; centre = e > .9; plinth(k, p, .75, .12, stone, (w / 2 - .9, w / 2 + .9) if centre else None); rust(k, p, 0, w, .95, M - .4, shade(low, .8)); k.belt([p], M - .3, M + .1, .22, white); k.cornice([q], H, white, .9); teeth(k, q, .1, w - .1, H - .75, H - .3, .16, .42, .34, white)
        if centre:
            k.window(p, w / 2, .15, 1.6, 3.1, False, (2, 3), white, deep=.09); steps(k, p, w / 2, 2.6, .15, 4, stone)
            for t in (w * .17, w * .83): k.window(p, t, 1.3, .75, 2.1, False, (0, 0), white, deep=.09)
            for i in (0, 1, 2): t = w * (.2 + .3 * i); k.window(q, t, M + 1.15, 1.05, 3.0, True, (i, 0), white, deep=.09); halo(k, q, t, M + 3.63, .72, .95, .2, (white,), 7)
            for i in range(4):
                x, y = at(q)(w * (.05 + .3 * i), .22, 0)[:2]; k.column(x, y, M + .9, H - .95, .2, white); k.ledge(q, w * (.05 + .3 * i) - .3, w * (.05 + .3 * i) + .3, M + .1, M + .95, .48, white)
            balcony(k, q, .1, w - .1, M + .15, white, white, 1.15, True)
            # аттик: фігурний щипець із нішею
            z = H; pts = [(.25, z), (w - .25, z), (w - .25, z + .9), (w / 2 + 1.25, z + 1.15), (w / 2 + 1.25, z + 2.3)] + arc(w / 2, z + 2.3, 1.05, n=8) + [(w / 2 - 1.25, z + 2.3), (w / 2 - 1.25, z + 1.15), (.25, z + .9)]
            slab(k, q, pts, -.7, .05, white); k.window(q, w / 2, z + .55, .95, 2.0, True, (1, 0), white, deep=.14); k.ledge(q, w / 2 - 1.4, w / 2 + 1.4, z + 2.2, z + 2.42, .3, white, -.8); post(k, q, .4, z, z + 1.5, .5, white, -.3); post(k, q, w - .4, z, z + 1.5, .5, white, -.3)
            lathe(k.W, (*at(q)(w / 2, -.3, 0)[:2], 0), [(.12, z + 3.3), (.24, z + 3.55), (.12, z + 3.8), (.2, z + 3.95), (.01, z + 4.2)], 8, white, k.L, False)
        else:
            for i in (0, 1, 2): t = w * (.2 + .3 * i); k.window(p, t, 1.3, 1.05, 2.1, False, (i, 0), white, deep=.09); k.window(q, t, M + 1.15, 1.1, 2.6, False, (i + 1, 0), white, True, deep=.09)
            k.pilasters(q, (.3, w - .3), M + .15, H - .95, .5, .18, white); k.pilasters(q, (w * .35, w * .65), M + .15, H - .95, .32, .12, white); rail(k, q, .15, w - .15, H, .95, white, -.2, 2.2)
            for t in (.3, w - .3): lathe(k.W, (*at(q)(t, -.2, 0)[:2], 0), [(.14, H + .95), (.26, H + 1.25), (.1, H + 1.5), (.02, H + 1.65)], 8, white, k.L, False)
    for t0, t1 in ((a, d), (L - d, L - a)):   # заглиблені ланки з аркою й балконом
        m = (t0 + t1) / 2; w = t1 - t0; k.ledge(g, t0, t1, M + .1, H - .95, .03, mint); k.window(f, m, 1.3, 1.05, 2.1, False, (3, 0), white, deep=.09); k.window(g, m, M + 1.0, 1.15, 3.1, True, (2, 0), white, deep=.09); halo(k, g, m, M + 3.53, .78, 1.0, .18, (white,), 7); k.ledge(f, t0, t1, M - .3, M + .1, .2, white); k.ledge(f, t0, t1, 0, .75, .12, stone); balcony(k, g, t0 + .05, t1 - .05, M + .15, white, white, .9, True); crown(k, g, t0, t1, H, white, .9); rail(k, g, t0, t1, H, .95, white, -.2, 1.6)
    plain(k, lo, (f,), ((1.3, 2.1),), white, 3.1, 1.1); plain(k, hi, (g,), ((M + 1.1, 2.5),), white, 3.1, 1.15); chimneys(k, [(-319, -133), (-312, -136)], H + 1.3, 1.6, white)
    if k.detail: k.glow.append((*at(f)(c, 2.2, 0)[:2], 3.0))

# ---------- конгрес-центр СумДУ ----------
def congress(k, b):
    """Три портали на два поверхи з арковим вітражем, високий гранітний цоколь, нижній поверх смугами"""
    tan, cream, white, gran, metal, line = lin('#c3a083'), lin('#e2cfa6'), lin('#e0dacc'), lin('#7b5d55'), lin('#6d6660'), lin('#5b5552'); ring = clean(b['pts'][0]); Z, M, H = 2.3, 6.2, 10.6
    k.ring(ring, -3, 0, gran); fs = k.ring(ring, 0, H, cream); k.cap(ring, H - .15, metal); f = face(fs, (-370.4, -46), (-408.4, -89.5)); L = f[7]; P = [L * .175, L * .455, L * .735]; W = 5.4
    for q in fs:
        if q is not f: k.belt([q], 0, Z, .16, gran); k.belt([q], M - .1, M + .2, .16, white); k.cornice([q], H, white, .8)
        for t in spread(q[7], 4.6, 1.2) if q is not f else (): k.ledge(q, t - .4, t + .4, H, H + .55, .1, white, -.7)
    edges = [0] + [e for c in P for e in (c - W / 2, c + W / 2)] + [L]
    def side(q, t0, t1, n):
        k.ledge(q, t0, t1, Z + .05, M - .1, .05, tan)
        for i in range(4): k.ledge(q, t0, t1, Z + .55 + i * .82, Z + .64 + i * .82, .09, line) if k.detail else None
        for i in range(n):
            t = t0 + (t1 - t0) * (i + .5) / n; k.window(q, t, Z + .75, 1.1, 2.3, False, (i % 4, 0), white, deep=.12); k.ledge(q, t - .2, t + .2, Z + 3.1, Z + 3.6, .26, white); k.window(q, t, M + 1.0, 1.05, 2.1, True, ((i + 1) % 4, 0), white, deep=.09); k.window(q, t, .8, 1.15, .6, False, (3, 2), gran, deep=.24)
    for i in range(0, len(edges), 2):
        t0, t1 = edges[i], edges[i + 1]; k.ledge(f, t0, t1, 0, Z, .16, gran); k.ledge(f, t0, t1, M - .1, M + .2, .16, white); crown(k, f, t0, t1, H, white, .8); side(f, t0 + .3, t1 - .3, max(2, round((t1 - t0) / 1.9)))
        for j in range(1, 4): t = t0 + (t1 - t0) * j / 4; k.ledge(f, t - .4, t + .4, H, H + .55, .1, white, -.7)
    for j, c in enumerate(P):
        q = bay(k, f, c - W / 2, c + W / 2, .8, -3, H + 1.5, white, metal); w = q[7]; m = w / 2; k.belt([q], 0, Z, .1, gran)
        slab(k, q, [(-.35, H + 1.5), (w + .35, H + 1.5), (m, H + 3.0)], -1.2, .12, white); slab(k, q, [(m - 1.6, H + 1.55), (m + 1.6, H + 1.55), (m, H + 2.25)], .1, .16, cream)
        for s in (-1, 1): e = [(m + s * (m + .45), H + 1.4), (m + s * (m + .45), H + 1.7), (m, H + 3.25), (m, H + 2.9)]; slab(k, q, e if s > 0 else e[::-1], -1.3, .42, white)
        k.window(q, m, Z + .5, 2.9, 8.1, True, (0, 2), white, deep=.09); halo(k, q, m, Z + 7.15, 1.62, 2.1, .3, (white, shade(white, .94)), 11)
        if k.detail:
            for z in (Z + 1.9, Z + 3.4, Z + 4.9, Z + 6.4): k.ledge(q, m - 1.45, m + 1.45, z, z + .1, .16, line)
            for x in (-.5, .5): k.ledge(q, m + x - .05, m + x + .05, Z + .5, Z + 8.0, .16, line)
        k.ledge(q, m - .28, m + .28, H + .05, H + 1.0, .42, white)
        for t in (.45, w - .45): k.ledge(q, t - .38, t + .38, Z, H - .5, .22, white); k.ledge(q, t - .5, t + .5, H - .5, H - .2, .36, white)
        if j == 1: k.window(q, m, .1, 1.5, 2.1, False, (0, 3), gran, deep=.14); k.glow.append((*at(q)(m, 1.3, 0)[:2], 2.6)) if k.detail else None
    for q in fs:
        if q is not f and q[7] > 4: side(q, .5, q[7] - .5, max(1, round((q[7] - 1) / 3.1)))

# ---------- обласна філармонія, колишнє Дворянське зібрання ----------
def philharmonic(k, b):
    ochre, cream, white, stone, metal, wood, iron = lin('#d8c199'), lin('#e8dbb8'), lin('#efebdf'), lin('#9b7a6c'), lin('#8b9498'), lin('#3c2a20'), lin('#2c2a2a'); ring = clean(b['pts'][0]); H, M = 10.2, 4.9
    k.ring(ring, -3, 0, stone); lo, hi = k.ring(ring, 0, M, ochre), k.ring(ring, M, H, cream); f, g = [face(q, (-350.5, -260), (-383.9, -301.9)) for q in (lo, hi)]; L = f[7]; c = L / 2; hip(k, ring, H, 1.7, 4.0, metal)
    k.belt([q for q in lo if q is not f], 0, .7, .14, stone); k.belt([q for q in lo if q is not f], M - .2, M + .15, .2, white); k.cornice([q for q in hi if q is not g], H, white, .9)
    B = [(0, 6.2, .75), (c - 4.2, c + 4.2, .95), (L - 6.2, L, .75)]; gaps = [(6.2, c - 4.2), (c + 4.2, L - 6.2)]
    for t0, t1 in gaps:
        k.ledge(f, t0, t1, 0, .7, .14, stone); k.ledge(f, t0, t1, M - .2, M + .15, .2, white); crown(k, g, t0, t1, H, white, .9); rust(k, f, t0, t1, .95, M - .35, shade(ochre, .82)); n = round((t1 - t0) / 2.75); s = (t1 - t0) / n
        for i in range(n): t = t0 + s * (i + .5); k.window(f, t, 1.25, 1.25, 2.5, True, (i % 4, 0), white, deep=.09); k.window(g, t, M + 1.0, 1.25, 2.8, False, ((i + 1) % 4, 0), white, True, deep=.09)
        k.pilasters(g, [t0 + s * i for i in range(1, n)], M + .2, H - .9, .36, .14, white); rail(k, g, t0, t1, H, .75, white, -.2, 2.75)
    for t0, t1, e in B:
        p, q = bay(k, f, t0, t1, e, -3, M, ochre), bay(k, g, t0, t1, e, M, H + .5, cream, metal); w = p[7]; m = w / 2; mid = e > .9; plinth(k, p, .7, .12, stone, (m - 1.15, m + 1.15) if mid else None); rust(k, p, 0, w, .95, M - .35, shade(ochre, .82)); k.belt([p], M - .2, M + .15, .22, white); k.ledge(q, -.1, w + .1, H - .5, H + .05, .12, cream); k.cornice([q], H + .5, white, 1.); k.pilasters(q, (.35, w - .35), M + .2, H - .45, .5, .2, white)
        x, y = at(q)(m, -2.6 if mid else -2.2, 0)[:2]
        if mid:
            k.window(p, m, .15, 2.0, 3.9, True, (0, 3), white, deep=.09); halo(k, p, m, 3.05, 1.17, 1.6, .24, (white, shade(white, .92)), 11); steps(k, p, m, 3.2, .15, 4, lin('#8d8680'))
            for t in (1.35, w - 1.35): k.window(p, t, 1.25, 1.2, 2.5, True, (1, 0), white, deep=.09)
            for i, t in enumerate((1.35, m, w - 1.35)): k.window(q, t, M + .55 if i == 1 else M + 1.0, 1.5 if i == 1 else 1.25, 3.5 if i == 1 else 3.0, True, (i, 0), white, deep=.09); halo(k, q, t, M + (3.3 if i == 1 else 3.38), .95 if i == 1 else .82, 1.2 if i == 1 else 1.05, .22, (white,), 7)
            k.pilasters(q, (m - 1.45, m + 1.45), M + .2, H - .45, .36, .16, white); balcony(k, q, .5, w - .5, M + .3, white, iron, 1.5)
            slab(k, q, [(.3, H + .5), (w - .3, H + .5), (w - .3, H + 1.2), (m + 1.5, H + 1.45)] + arc(m, H + 1.45, 1.5, n=10)[1:-1] + [(m - 1.5, H + 1.45), (.3, H + 1.2)], -.6, .08, white); disc(k, q, m, H + 1.75, .56, .16, iron); halo(k, q, m, H + 1.75, .55, .8, .18, (cream,), 14, 0, math.tau)
            fs, pts = k.drum(x, y, 2.7, H + .2, H + 1.2, white, 16); k.cap(pts, H + 1.2, metal); z = k.dome(x, y, H + 1.2, 2.75, 3.0, metal, ribs=8); lathe(k.W, (x, y, 0), [(.35, z - .15), (.42, z + .3), (.16, z + .6), (.06, z + 2.4), (.01, z + 2.6)], 8, metal, k.L, False)
            if k.detail: k.glow.append((*at(p)(m, 1.3, 0)[:2], 3.0))
        else:
            for i, t in enumerate((w * .27, w * .73)): k.window(p, t, 1.25, 1.3, 2.5, True, (i, 0), white, deep=.09); k.window(q, t, M + 1.0, 1.3, 3.0, True, (i + 2, 0), white, deep=.09)
            fs, pts = k.drum(x, y, 1.5, H + .3, H + 1.5, white, 12); k.cap(pts, H + 1.5, metal); z = k.dome(x, y, H + 1.5, 1.6, 1.8, metal, ribs=6); lathe(k.W, (x, y, 0), [(.2, z - .1), (.28, z + .2), (.08, z + .45), (.05, z + 1.7), (.01, z + 1.9)], 8, metal, k.L, False); rail(k, q, .1, w - .1, H + .5, .75, white, -.2, 2.)
    plain(k, lo, (f,), ((1.25, 2.4),), white, 3.4, 1.25, True); plain(k, hi, (g,), ((M + 1.0, 2.7),), white, 3.4, 1.25)

# ---------- Театр юного глядача ----------
def youth(k, b):
    ochre, yellow, white, dark, metal, iron, green = lin('#d3a654'), lin('#ecd9a0'), lin('#f1eee4'), lin('#5f5650'), lin('#80868a'), lin('#26272a'), lin('#4d7a5b'); H, M = 11.0, 5.0; src = [tuple(p) for p in b['pts'][0]]
    p, q = (-361.2, 1.1), (-356.9, 6.0); m, C = [(p[i] + q[i]) / 2 for i in (0, 1)], math.dist(p, q); n = ((q[1] - p[1]) / C, -(q[0] - p[0]) / C); s = 2.3; r = (C * C / 4 + s * s) / 2 / s; o = [m[i] + n[i] * (s - r) for i in (0, 1)]; a0, a1 = [math.atan2(e[1] - o[1], e[0] - o[0]) for e in (p, q)]; a1 += math.tau if a1 < a0 else 0
    bow = [(o[0] + r * math.cos(a0 + (a1 - a0) * i / 7), o[1] + r * math.sin(a0 + (a1 - a0) * i / 7)) for i in range(8)]; i, j = [min(range(len(src)), key=lambda t: math.dist(src[t], e)) for e in (p, q)]; ring = clean(src[:i] + src[j + 1:] + [], .1); at0 = min(range(len(ring)), key=lambda t: math.dist(ring[t], src[(i - 1)])); ring = ring[:at0 + 1] + bow + ring[at0 + 1:]
    k.ring(ring, -3, 0, dark); lo, hi = k.ring(ring, 0, M, ochre), k.ring(ring, M, H, yellow); hip(k, ring, H, 1.6, 4.4, metal)
    front = lambda f: f[6][0] * .76 - f[6][1] * .65 > .8 and f[7] > 5; arcw = lambda f: f[7] < 2 and any(math.dist(f[0], e) < .05 for e in bow[:-1]) and any(math.dist(f[1], e) < .05 for e in bow[1:])
    k.belt(lo, 0, .75, .1, dark); k.cornice(hi, H, white, 1.)
    for f, g in zip(lo, hi):
        L = f[7]
        if arcw(f):   # напівкругла ложа: вузькі високі вікна між пілястрами
            k.window(f, L / 2, .15 if False else 1.2, .75, 2.6, True, (1, 1), white, deep=.09); k.window(g, L / 2, M + 1.0, .75, 3.6, False, (2, 1), white, deep=.09); k.ledge(g, -.13, .13, M + .1, H - .95, .16, white); k.ledge(f, -.2, L + .2, M - .15, M + .12, 1.0, white)
            if k.detail:
                for i in range(6): box(k.W, (*at(g)(L * (i + .5) / 6, .92, 0)[:2], M + .55), (.018, .018, .45), iron, turn(g), k.L)
                box(k.W, (*at(g)(L / 2, .92, 0)[:2], M + 1.0), (L / 2 + .1, .03, .03), iron, turn(g), k.L)
        elif front(f):
            n = max(1, round(L / 3.4)); s = L / n; k.belt([f], M - .3, M, .16, white); balcony(k, g, .1, L - .1, M + .12, white, iron, 1.0)
            for i in range(n): t = s * (i + .5); k.window(f, t, .15 if i == n // 2 else 1.2, 1.4, 3.5 if i == n // 2 else 2.5, True, (1, 3) if i == n // 2 else (i % 4, 1), white, deep=.09); k.window(g, t, M + .9, 1.6, 3.7, True, ((i + 1) % 4, 1), white, deep=.09); halo(k, g, t, M + 3.8, 1.0, 1.25, .2, (white,), 9)
            k.pilasters(g, [.3] + [s * i for i in range(1, n)] + [L - .3], M + .15, H - .95, .45, .18, white); slab(k, g, [(0, H), (L, H), (L, H + .7), (L * .75, H + .7), (L * .72, H + 1.3), (L * .28, H + 1.3), (L * .25, H + .7), (0, H + .7)], -.5, .05, white)
        elif L > 2.6:
            k.belt([f], M - .2, M + .1, .14, white)
            for i, t in enumerate(spread(L, 3.8)): k.window(f, t, 1.2, 1.3, 2.4, False, (i % 4, 1), white, deep=.09); k.window(g, t, M + 1.0, 1.3, 2.9, i % 2 < 0, ((i + 1) % 4, 1), white, deep=.09)
    # круглий аттик над ложею з ліпною лірою
    pts = [(o[0] + (r + .1) * math.cos(a0 + (a1 - a0) * i / 7), o[1] + (r + .1) * math.sin(a0 + (a1 - a0) * i / 7)) for i in range(8)]; top = k.ring([*pts, p][:9], H, H + 2.0, yellow); k.belt(top[:7], H + 1.7, H + 2.05, .22, white); k.belt(top[:7], H, H + .25, .14, white); k.cap(pts, H + 1.98, metal); g = top[3]; t = g[7] / 2; P = at(g)
    halo(k, g, t, H + 1.0, .38, .56, .16, (white,), 9, math.pi * .9, math.pi * 2.1); [k.ledge(g, t + x - .06, t + x + .06, H + 1.05, H + 1.6, .16, white) for x in (-.46, .46)]; k.ledge(g, t - .5, t + .5, H + 1.42, H + 1.5, .18, white)
    if k.detail: [k.ledge(g, t + x - .012, t + x + .012, H + .7, H + 1.45, .12, white) for x in (-.2, -.07, .07, .2)]; k.glow.append((*at(lo[1])(2, 1.5, 0)[:2], 2.9))

# ---------- червоний корпус Олександрівської гімназії ----------
def redschool(k, b):
    brick, lite, deep, white, teal, cone, metal, door = lin('#a4523a'), lin('#bb6a4c'), lin('#7c3a2b'), lin('#e6dfd2'), lin('#1f5663'), lin('#6e2a30'), lin('#79726d'), lin('#5b2620'); ring = clean(b['pts'][0]); Z, H, M = 1.7, 10.0, 5.9
    k.ring(ring, -3, 0, teal); fs = k.ring(ring, 0, H, brick); hip(k, ring, H, 2.0, 4.0, metal); f, e = face(fs, (829.4, 559.3), (802.1, 577.6)), face(fs, (822.8, 549.5), (829.4, 559.3)); L = f[7]
    k.belt(fs, 0, Z, .16, teal); k.belt(fs, M - .1, M + .1, .12, lite); k.belt(fs, H - .45, H, .3, lite)
    for q in fs: teeth(k, q, .1, q[7] - .1, H - 1.0, H - .45, .2, .45, .2, deep)
    def win(q, t, z, w=.95, h=2.2): k.window(q, t, z, w, h, True, (int(t) % 4, 1), white, deep=.09); halo(k, q, t, z + h - w / 2, w / 2 + .16, w / 2 + .5, .17, (white, white, shade(brick, 1.05)) if k.detail else (white,), 9); k.ledge(q, t - w / 2 - .1, t + w / 2 + .1, z - .75, z - .25, .1, white) if z > M else None
    def gable(q, t, w):
        g = bay(k, q, t - w / 2, t + w / 2, .75, -3, H, brick); m = w / 2; k.belt([g], 0, Z, .14, teal); k.belt([g], M - .1, M + .1, .12, lite); slab(k, g, [(0, H - .05), (w, H - .05), (m, H + 4.0)], -1.0, .02, brick)
        for s in (-1, 1):
            a = [(m + s * m, H - .4), (m + s * m, H + .1), (m, H + 4.3), (m, H + 3.75)]; slab(k, g, a if s > 0 else a[::-1], -1.05, .26, lite); x = m + s * (m - .2); k.ledge(g, x - .3, x + .3, Z, H + .4, .2, brick, -.5); post(k, g, x, H + .2, H + 1.7, .6, lite, -.15); lathe(k.W, (*at(g)(x, -.15, 0)[:2], 0), [(.42, H + 1.7), (.02, H + 2.9)], 4, deep, k.L, False, math.pi / 4 + turn(g), True)
        for x in (m - 1.0, m + 1.0): win(g, x, Z + .8); win(g, x, M + .95)
        k.window(g, m, H + .75, .6, 1.4, True, (3, 2), white, deep=.09); return g
    gable(f, 11.8, 5.6); gable(e, e[7] * .38, 6.0)
    # дві круглі вежі під конусами
    P = at(f)
    for i, (t, r) in enumerate(((.6, 2.7), (18.6, 1.9))):
        x, y = P(t, .1, 0)[:2]; n = 12; k.drum(x, y, r, -3, 0, teal, n, .26); ws, pts = k.drum(x, y, r, 0, H + 1.2, brick, n, .26); k.belt(ws, 0, Z, .12, teal); k.belt(ws, M - .1, M + .1, .1, lite); k.belt(ws, H + .1, H + .35, .28, lite); k.belt(ws, H + 1.0, H + 1.35, .4, deep); up, top = k.drum(x, y, r + .3, H + 1.2, H + 1.75, lite, n, .26); k.cap(top, H + 1.3, metal)
        for w in ws:
            L0 = w[7]; k.ledge(w, L0 * .2, L0 * .5, H + .35, H + 1.0, .22, lite) if k.detail else None
            if w[6][0] * f[6][0] + w[6][1] * f[6][1] > .1 or w[6][0] * e[6][0] + w[6][1] * e[6][1] > .7 and i == 0:
                if ws.index(w) % 2 == 0: win(w, L0 / 2, Z + .8, .8 if i == 0 else .6, 2.1); win(w, L0 / 2, M + 1.0, .8 if i == 0 else .6, 2.3)
        for w in up: k.ledge(w, w[7] * .2, w[7] * .8, H + 1.75, H + 2.2, .02, lite, -.3)
        T = k.top([(x + (r + .5) * math.cos(math.tau * j / 16), y + (r + .5) * math.sin(math.tau * j / 16)) for j in range(16)]); lathe(k.R, (x, y, 0), [(r + .12, H + 1.5), (.05, H + 1.5 + r * 2.3)], 16 if k.detail else 8, cone, T, False); lathe(k.W, (x, y, 0), [(.1, H + 1.3 + r * 2.3), (.14, H + 1.6 + r * 2.3), (.02, H + 2.4 + r * 2.3)], 6, cone, k.L, False)
        if i == 0:   # цегляний ґанок із гострим щипцем
            A = math.atan2(f[6][1] + e[6][1] * .15, f[6][0] + e[6][0] * .15); u = (math.cos(A), math.sin(A)); v = (-u[1], u[0]); Q = lambda d, s: (x + u[0] * d + v[0] * s, y + u[1] * d + v[1] * s); g = k.wall(Q(r + 1.7, -1.6), Q(r + 1.7, 1.6), -3, 4.0, lite); k.wall(Q(r + 1.7, 1.6), Q(r - .4, 1.6), -3, 4.0, lite); k.wall(Q(r - .4, -1.6), Q(r + 1.7, -1.6), -3, 4.0, lite)
            slab(k, g, [(-.15, 4.0), (3.35, 4.0), (1.6, 6.2)], -2.2, .1, lite); [slab(k, g, a, -2.3, .3, deep) for a in ([(3.55, 3.75), (3.55, 4.05), (1.6, 6.5), (1.6, 6.1)], [(1.6, 6.1), (1.6, 6.5), (-.35, 4.05), (-.35, 3.75)])]; k.window(g, 1.6, .1, 1.7, 3.3, True, (0, 3), white, deep=.09); halo(k, g, 1.6, 2.55, 1.0, 1.4, .2, (lite, deep), 9); [k.ledge(g, s - .22, s + .22, 0, 4.0, .28, door) for s in (.2, 3.0)]; steps(k, g, 1.6, 2.6, .1, 3, metal); k.glow.append((*Q(r + 3.0, 0), 2.8)) if k.detail else None
    for q in fs:
        L = q[7]
        if L < 3: continue
        for i, t in enumerate(spread(L, 2.9, 1.0)):
            if q is f and (t < 4.2 or 8 < t < 15.6 or 16 < t < 21 or 23.2 < t < 30): continue
            if q is e and (t < e[7] * .38 + 3.8 or t > e[7] - 2.8): continue
            win(q, t, Z + .8); win(q, t, M + .95)

KINDS = dict(estate=estate, congress=congress, philharmonic=philharmonic, youth=youth, redschool=redschool)
