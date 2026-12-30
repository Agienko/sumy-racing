"""Шість історичних будівель за фото з Wikimedia Commons (переглянуто в браузері, список у CREDITS.md): художній музей, садиба Харитоненка, перша жіноча гімназія, комерційний банк, Гранд-готель, Лютеранське училище.
Плани з OpenStreetMap, висоти й ритм вікон оцінено за пропорціями на фото. Задні фасади, яких на фото немає, спрощено."""
import math, random
from geo import lin
from parts import at, bay, chimneys, clean, disc, face, halo, hip, merlons, meshroof, pane, plinth, post, rail, shade, slab, spread, steps, teeth, turn
from props import box, lathe

def plain(k, fs, skip, zs, trim, step=3.4, w=1.2, arch=False, row=0, miss=()):
    """Прості вікна на бічних і задніх стінах: zs = [(підвіконня, висота)]"""
    for i, f in enumerate(fs):
        if f in skip or f[7] < 2.6: continue
        for j, t in enumerate(spread(f[7], step)):
            for z, h in zs: (i, j, z) in miss or k.window(f, t, z, w, h, arch, ((i * 3 + j) % 4, row), trim, deep=.08)

# ---------- художній музей ім. Онацького (будинок державного банку) ----------
def artmuseum(k, b):
    wall, pink, white, stone, metal, door = lin('#ddd6cf'), lin('#cdb9b4'), lin('#eeebe3'), lin('#a3938e'), lin('#8b9090'), lin('#2b211e'); H, M = 11.6, 5.4
    main = [(60.4, -89.1), (63.6, -82.6), (44.0, -72.8), (40.8, -79.2)]; rest = [(53.5, -102.7), (52.5, -102.2), (59.3, -88.5), (45.0, -81.3), (42.9, -85.6), (41.4, -84.9), (39.0, -89.6), (40.5, -90.4), (38.2, -95.0), (33.9, -92.9), (30.3, -100.0), (49.9, -109.9)]
    k.ring(main, -3, 0, stone); k.ring(rest, -3, 0, stone); lo, hi = k.ring(main, 0, M, wall), k.ring(main, M, H, pink); f, g = lo[1], hi[1]; L = f[7]; c = L / 2
    k.belt(lo, 0, .75, .16, stone); k.belt(lo, M - .35, M + .1, .3, white); k.belt(hi, M + .75, M + .95, .12, white); k.cornice(hi, H, white, 1.); k.belt(hi, H - 1.5, H - 1.3, .12, white)
    for z in [1.15 + .5 * i for i in range(8)]: k.belt(lo, z, z + .06, .05, shade(wall, .8))
    for i, (p, q) in enumerate(zip(lo, hi)):
        if i == 2: ts = (q[7] / 2,)
        elif i == 1: ts = (3.9, L - 3.9)
        elif i == 0: ts = (q[7] / 2,)
        else: ts = ()
        for t in ts:
            k.window(p, t, 1.5, 1.35, 2.7, True, (0, 0), white, deep=.08); k.window(q, t, M + 1.25, 1.75, 3.3, True, (3, 0), white)
            k.pilasters(q, (t - 1.65, t + 1.65), M + .95, H - 1.5, .5, .16, white); k.ledge(q, t - .8, t + .8, H - 1.85, H - 1.6, .22, white)
            if k.detail:   # рустовані лопатки обабіч вікна
                for s in (t - 2.55, t + 2.55):
                    for j in range(7): w = .5 if j % 2 else .32; k.ledge(q, s - w, s + w, M + 1.1 + j * .52, M + 1.1 + j * .52 + .4, .1, white)
        for t in (.35, q[7] - .35): k.ledge(q, t - .35, t + .35, M + .1, H - .95, .14, white)
    k.cap(main, H - .1, metal)
    for q in hi: rail(k, q, .2, q[7] - .2, H, .95, white, -.25, 3.2)
    slab(k, g, [(c - 2.7, H), (c + 2.7, H), (c, H + 1.7)], -.35, .35, white); slab(k, g, [(c - 1.7, H + .28), (c + 1.7, H + .28), (c, H + 1.3)], .3, .37, pink)   # аттик над входом
    k.window(g, c, M + 2.0, 1.5, 2.5, True, (1, 0), white); k.pilasters(g, (c - 2.5, c + 2.5), M + .95, H - .95, .6, .2, white)
    p = bay(k, f, c - 2.6, c + 2.6, 2.3, -3, 6.1, wall, metal); w = p[7]; plinth(k, p, .75, .12, stone, (w / 2 - 1.25, w / 2 + 1.25)); k.cornice([p], 6.1, white, .7); q = w / 2   # ґанок з аркою
    for t in (.5, w - .5):
        for j in range(8): k.ledge(p, t - .42, t + .42, .95 + j * .56, 1.4 + j * .56, .1, white)
    k.window(p, q, .15, 2.1, 4.0, True, (0, 3), white); halo(k, p, q, 3.1, 1.2, 1.62, .2, (white, shade(white, .93)), 11); rail(k, p, .2, w - .2, 6.1, .9, white, -.25, 1.5); steps(k, p, q, 3.0, .15, 5, lin('#b98f78'))
    # нижчі задні крила
    low = k.ring(rest, 0, 9.0, pink); k.belt(low, 0, .75, .12, stone); k.belt(low, 4.6, 4.85, .16, white); k.cornice(low, 9.0, white, .7); hip(k, rest, 9.0, 1.3, 1.9, metal); plain(k, low, (low[2],), ((1.4, 2.0), (5.5, 2.3)), white, 3.0, 1.1)
    if k.detail: k.glow.append((*at(p)(q, 1.2, 0)[:2], 3.2))

# ---------- садиба Харитоненка ----------
def manor(k, b):
    plaster, rust, brick, white, stone, metal = lin('#d9d1c0'), lin('#c9beaa'), lin('#a2664b'), lin('#ece6d8'), lin('#8d867c'), lin('#8c8f90'); H, M, Hw = 10.2, 4.9, 8.6
    head = [(792.4, 431.8), (772.2, 426.0), (777.5, 407.6), (798.0, 413.6)]; wing = [(830.6, 414.3), (826.1, 429.7), (795.6, 420.8), (798.0, 413.6), (800.4, 405.5)]
    k.ring(head, -3, 0, stone); k.ring(wing, -3, 0, stone); lo, hi = k.ring(head, 0, M, rust), k.ring(head, M, H, plaster); f, g = lo[0], hi[0]; L = f[7]; c = L / 2
    k.belt(lo, 0, .7, .16, stone); k.belt(lo, M - .25, M + .15, .25, white); k.belt(hi, H - 1.5, H - .3, .06, brick); k.belt(hi, H - 1.65, H - 1.5, .16, white); k.cornice(hi, H, brick, .9)
    for i in range(7): k.belt(lo, 1.0 + i * .52, 1.08 + i * .52, .06, shade(rust, .75))
    ts = [2.0, 4.7, c - 2.75, c, c + 2.75, L - 4.7, L - 2.0]
    for i, t in enumerate(ts):
        mid = 1 < i < 5; k.window(f, t, 1.2, 1.35, 2.3, False, (i % 4, 0), brick, deep=.08); k.window(g, t, M + 1.0, 1.45 if mid else 1.3, 3.3 if mid else 2.6, mid, ((i * 3) % 4, 0), white, not mid)
    k.pilasters(g, (.45, 3.35, 6.1, L - 6.1, L - 3.35, L - .45), M + .15, H - 1.65, .55, .16, white); k.pilasters(f, (.45, 6.1, L - 6.1, L - .45), .7, M - .25, .7, .13, white)
    # цегляний щипець із двома вузькими вікнами
    arc = lambda x, z, r, a0, a1: [(x + r * math.cos(math.radians(a0 + (a1 - a0) * i / 6)), z + r * math.sin(math.radians(a0 + (a1 - a0) * i / 6))) for i in range(7)]
    out = [(c - 4.6, H - .05), (c + 4.6, H - .05), (c + 4.6, H + .7)] + arc(c + 3.9, H + 2.5, 1.65, 270, 180)[1:] + [(c + 2.25, H + 3.6), (c + 1.3, H + 3.75)] + arc(c, H + 3.75, 1.1, 0, 180) + [(c - 1.3, H + 3.75), (c - 2.25, H + 3.6)] + arc(c - 3.9, H + 2.5, 1.65, 0, -90)[:-1] + [(c - 4.6, H + .7)]
    slab(k, g, out, -.45, .22, brick)
    for t in (c - .62, c + .62): k.window(g, t, H + 1.0, .75, 2.1, True, (0, 0), shade(brick, .85), deep=.25); halo(k, g, t, H + 2.72, .4, .62, .3, (shade(brick, 1.15),), 5)
    for t0, t1, z in ((-2.45, 2.45, 3.55), (-4.8, -3.2, .7), (3.2, 4.8, .7)): k.ledge(g, c + t0, c + t1, H + z, H + z + .16, .36, shade(brick, .8), -.5)
    plain(k, lo, (f,), ((1.2, 2.3),), brick, 3.2, 1.3); plain(k, hi, (g,), ((M + 1.0, 2.6),), white, 3.2, 1.3); hip(k, head, H, 2.3, 4.2, metal); chimneys(k, [(781, 416), (789, 419)], H + 1.6, 1.8, brick)
    # крило до Псла
    lw = k.ring(wing, 0, Hw, lin('#b98d72')); k.belt(lw, 0, .7, .14, stone); k.belt(lw, 4.35, 4.65, .18, white); k.cornice(lw, Hw, brick, .8); hip(k, wing, Hw, 1.8, 3.6, metal); hid = [q for q in lw if q[7] < 9.5]; plain(k, lw, hid, ((1.2, 2.1), (5.3, 2.2)), white, 3.0, 1.2, miss=((1, len(spread(lw[1][7], 3.0)) - 1, 1.2),)); chimneys(k, [(808, 414), (819, 419)], Hw + 1, 1.7, brick)
    dt = spread(lw[1][7], 3.0)[-1]; k.window(lw[1], dt, .1, 1.5, 2.6, False, (2, 3), white, deep=.17); steps(k, lw[1], dt, 2.0, .1, 5, stone)

# ---------- перша жіноча гімназія ----------
def gymnasium(k, b):
    lil, blue, white, brown, stone, door = lin('#b8a3d0'), lin('#b3c4e4'), lin('#eceaf2'), lin('#6d5b54'), lin('#7b5450'), lin('#e8e6e2'); ring = clean(b['pts'][0]); H, M = 10.4, 5.0
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, lil); f = face(fs, (89.2, 138.4), (54.8, 84.6)); L = f[7]; back = max((q for q in fs if q is not f), key=lambda q: q[7]); meshroof(k, b, ring, H, .95, brown)
    k.belt(fs, 0, .8, .14, stone); k.belt(fs, M - .15, M + .3, .16, blue); k.belt(fs, H - 1.0, H - .75, .1, blue); k.cornice(fs, H, blue, .75)
    def pair(q, t, w, z, h, c): k.window(q, t, z, w, h, True, (c, 1), white); halo(k, q, t, z + h - w / 2, w / 2 + .3, w / 2 + .55, .2 + .02, (blue, white), 9)
    def corner(t0, t1, wide=1.7, up=0.):
        """Ризаліт із зубцями й башточками на кутах"""
        q = bay(k, f, t0, t1, .55, -3, H + up, lil); w = q[7]; plinth(k, q, .8, .12, stone); k.belt([q], M - .15, M + .3, .16, blue); k.belt([q], H - .75 + up, H - .45 + up, .14, blue); teeth(k, q, .7, w - .7, H - 1.15 + up, H - .75 + up, .22, .5, .16, blue)
        for t in (.5, w - .5):
            k.ledge(q, t - .4, t + .4, .8, M - .15, .16, blue); k.ledge(q, t - .4, t + .4, M + .3, H - 1.6 + up, .16, blue)
            if k.detail: [k.ledge(q, t + s - .06, t + s + .06, z0, z1, .2, white) for s in (-.2, .08) for z0, z1 in ((1.1, M - .5), (M + .7, H - 2.1 + up))]
            k.ledge(q, t - .28, t + .28, H - 2.0 + up, H - 1.0 + up, .42, white); post(k, q, t, H - .5 + up, H + 1.75 + up, .85, lil, -.12, white)
        merlons(k, q, .9, w - .9, H + up, blue); pair(q, w / 2, wide, 1.35, 2.5, int(t0) % 3); pair(q, w / 2, wide, M + 1.15, 3.1, int(t1) % 3); return q
    x = .3; A, B, C, G = 6.1, 5.5, 5.0, 11.2; corner(x, x + A); a = x + A
    for t0 in (a, a + B + 2 * C + G):
        for i in (0, 1): t = t0 + B * (.3 + .4 * i); pair(f, t, 1.15, 1.35, 2.4, i); pair(f, t, 1.15, M + 1.15, 2.9, i + 1)
    a += B; corner(a, a + C, 1.6); a += C; m0 = a; a += G; corner(a, a + C, 1.6); a += C + B; corner(a, a + A); a += A
    for i, t in enumerate(spread(L - a, 2.9)): pair(f, a + t, 1.3, 1.35, 2.4, i % 4); pair(f, a + t, 1.3, M + 1.15, 2.9, (i + 1) % 4)
    def middle(f, m0, G, entry):
        q = bay(k, f, m0, m0 + G, .8 if entry else .55, -3, H, lil); c = G / 2; plinth(k, q, .8, .12, stone, (c - 1.2, c + 1.2) if entry else None); k.belt([q], M - .15, M + .3, .16, blue)
        slab(k, q, [(0, H - .02), (G, H - .02), (c + 2.1, H + 3.7), (c + 2.1, H + 4.1), (c - 2.1, H + 4.1), (c - 2.1, H + 3.7)], -.5, .05, lil); merlons(k, q, c - 1.7, c + 1.7, H + 4.1, blue, .05)
        for s in (-1, 1):   # пояс уздовж схилу й сухарики під ним
            n = 9; X = lambda e: c + s * (c - (c - 2.1) * e); Z = lambda e: H + 3.7 * e
            q4 = [(X(0), Z(0)), (X(1), Z(1)), (X(1), Z(1) - .55), (X(0), Z(0) - .55)]; slab(k, q, q4 if s < 0 else q4[::-1], 0, .28, blue) if s < 0 else slab(k, q, [(X(0), Z(0) - .55), (X(0), Z(0)), (X(1), Z(1)), (X(1), Z(1) - .55)], 0, .28, blue)
            if k.detail:
                for i in range(n): e = (i + .5) / n; k.ledge(q, X(e) - .16, X(e) + .16, Z(e) - 1.05, Z(e) - .5, .2, white)
            post(k, q, c + s * 2.1, H + 2.6, H + 5.7, .85, lil, -.1, white); k.ledge(q, c + s * 2.1 - .3, c + s * 2.1 + .3, H - .4, H + 2.7, .3, blue); k.ledge(q, c + s * 2.1 - .4, c + s * 2.1 + .4, M + .3, H - 1.6, .16, blue)
        for t, w, h in ((1.7, 1.55, 2.9), (c, 2.0, 3.9), (G - 1.7, 1.55, 2.9)): pair(q, t, w, M + 1.15, h, 0)
        disc(k, q, c, H + 2.1, .55, .1, blue); disc(k, q, c, H + 2.1, .32, .13, white)
        for t in (1.7, G - 1.7): pair(q, t, 1.5, 1.35, 2.5, 2)
        if not entry: pair(q, c, 1.6, 1.35, 2.5, 1); return
        k.window(q, c, .1, 2.0, 3.6, True, (3, 3), white); steps(k, q, c, 3.2, .1, 5, lin('#8f8a86')); P = at(q); iron = lin('#4c332e')
        for i in range(8):   # дуговий дашок над входом
            a0, a1 = math.pi * i / 8, math.pi * (i + 1) / 8; v = [P(c + 1.9 * math.cos(e), d, 3.1 + 1.25 * math.sin(e)) for e, d in ((a0, 1.7), (a1, 1.7), (a1, 0), (a0, 0))]; l = k.near(P(c, 0, 4)); k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], iron); k.W.poly(v[::-1], [(0, 0)] * 4, [l(p) for p in v], shade(iron, .6))
        if k.detail: k.glow.append((*P(c, 1.6, 0)[:2], 2.9))
    middle(f, m0, G, True); r = back[7]; middle(back, r / 2 - 5, 10, False)
    for q in fs:
        if q is f or q[7] < 2.6: continue
        for i, t in enumerate(spread(q[7], 3.3)):
            if q is back and abs(t - r / 2) < 6: continue
            k.window(q, t, 1.35, 1.25, 2.4, True, (i % 4, 1), white); k.window(q, t, M + 1.15, 1.25, 2.8, True, ((i + 2) % 4, 1), white)

# ---------- комерційний банк ----------
def bank(k, b):
    brick, white, stone, metal, wood = lin('#a8463a'), lin('#ded3c5'), lin('#6d4a40'), lin('#7c7e7d'), lin('#5b4a3a'); ring = clean(b['pts'][0]); H, M = 10.6, 5.2
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, brick); f = face(fs, (39.7, 202.7), (60.7, 189.0)); L = f[7]; c = L / 2; side = face(fs, (50.8, 219.7), (39.7, 202.7)); hip(k, ring, H, 1.0, 4.0, metal, .1)
    k.belt(fs, 0, .85, .16, stone); k.belt(fs, M, M + .22, .16, white); k.belt(fs, H - 1.9, H - 1.72, .12, white); k.belt(fs, H - .75, H - .5, .4, white); k.belt(fs, H - .5, H, .5, brick)
    for q in fs:
        teeth(k, q, .6, q[7] - .6, H - 1.45, H - .75, .3, .62, .3, white); rail(k, q, .5, q[7] - .5, H, 1.0, brick, .1, 2.1)
    def big(q, t): k.window(q, t, 1.05, 2.0, 3.2, True, (0, 2), wood); halo(k, q, t, 3.25, 1.12, 1.8, .17, (white, shade(brick, .9)), 13)
    def up(q, t, w=1.15, h=2.75): k.window(q, t, M + 1.1, w, h, True, (1, 0), white); halo(k, q, t, M + 1.1 + h - w / 2, w / 2 + .3, w / 2 + .52, .2, (shade(brick, 1.12),), 7)
    def turret(p, z0, r=.5):
        lathe(k.W, (*p, 0), [(.1, z0 - 1.5), (r * .55, z0 - 1.0), (r * .6, z0 - .5), (r, z0), (r, H + .9), (r * 1.3, H + 1.1), (r * 1.3, H + 1.35), (r * .95, H + 1.5)], 12 if k.detail else 6, white, k.near((*p, H - 1)), False); lathe(k.W, (*p, 0), [(r * .95, H + 1.5), (r * .95, H + 2.15), (r * 1.45, H + 2.35), (r * 1.55, H + 2.6)], 12 if k.detail else 6, shade(brick, 1.15), k.near((*p, H - 1)), False); lathe(k.W, (*p, 0), [(r * 1.55, H + 2.6), (r * 1.55, H + 2.7), (.05, H + 2.95)], 12 if k.detail else 6, metal, k.near((*p, H - 1)), True)
    for p in (q[0] for q in fs): turret(p, H - 2.4)
    for s in (-1, 1): big(f, c + s * 5.0); big(f, c + s * 9.4); up(f, c + s * 4.9); up(f, c + s * 8.4); up(f, c + s * 10.3)
    g = bay(k, f, c - 2.6, c + 2.6, .4, -3, H + 1.2, brick, metal); w = g[7]; m = w / 2; plinth(k, g, .85, .14, stone, (m - 1, m + 1)); k.belt([g], M, M + .22, .16, white); k.belt([g], H - .75, H - .5, .3, white); k.ledge(g, -.12, w + .12, H - .5, H + .02, .16, brick)   # закриває пояс основної стіни: він під ризалітом темний. Середня вісь: портал, високе вікно, щипець
    k.window(g, m, .15, 1.6, 3.6, True, (1, 3), white); halo(k, g, m, 2.95, .98, 1.55, .45, (white,), 11); up(g, m, 1.4, 3.1); steps(k, g, m, 2.4, .15, 5, lin('#8d8078'))
    for s in (-1.3, 1.3): k.column(*at(g)(m + s, .35, 0)[:2], .3, 2.95, .2, white); k.ledge(g, m + s - .35, m + s + .35, -.5, .3, .65, stone)
    arc = [(m + 1.5 * math.cos(math.pi * i / 12), H + 2.6 + 1.5 * math.sin(math.pi * i / 12)) for i in range(13)]; slab(k, g, [(.4, H + 1.0), (w - .4, H + 1.0), (w - .4, H + 1.9), (m + 1.5, H + 2.1)] + arc + [(m - 1.5, H + 2.1), (.4, H + 1.9)], -.6, .1, shade(white, .92)); halo(k, g, m, H + 2.6, 1.3, 1.7, .22, (white,), 12); k.window(g, m, H + 1.4, 1.5, 1.9, True, (1, 2), brick, deep=.12)
    slab(k, g, [(m - .7, H + 1.45), (m + .7, H + 1.45)] + [(m + .7 * math.cos(math.pi * i / 8), H + 2.6 + .7 * math.sin(math.pi * i / 8)) for i in range(9)], 0, .26, shade(brick, .8))
    for t in (.1, w - .1): turret(at(g)(t, -.1, 0)[:2], H - .4, .45)
    iron = lin('#3a3431')
    for t in (c - 9.4, c + 9.4):   # металеві балки колишніх балконів
        k.ledge(f, t - 1.6, t + 1.6, M + .5, M + .58, 1.1, iron, 1.0)
        for i in range(5): k.ledge(f, t - 1.55 + i * .76, t - 1.5 + i * .76, M + .44, M + .52, 1.1, iron)
    for q in fs:
        if q is f: continue
        for i, t in enumerate(spread(q[7], 4.4, 1.4)): big(q, t) if q is side else k.window(q, t, 1.2, 1.4, 2.6, True, (i % 4, 0), white); up(q, t)
    if k.detail: k.glow.append((*at(g)(m, 1.3, 0)[:2], 3.0))

# ---------- Гранд-готель ----------
def grand(k, b):
    low, up, white, gold, stone, roof, dark = lin('#e8cf9c'), lin('#e5cfbf'), lin('#f0ebe0'), lin('#dcb75c'), lin('#cfae8a'), lin('#6f7d74'), lin('#17130f'); ring = clean(b['pts'][0]); H, M = 9.6, 4.7
    k.ring(ring, -3, 0, stone); lo, hi = k.ring(ring, 0, M, low), k.ring(ring, M, H, up); f, g = face(lo, (-70.6, 264.9), (-85.7, 241.6)), face(hi, (-70.6, 264.9), (-85.7, 241.6)); L = f[7]; c = L / 2; P = at(f); meshroof(k, b, ring, H, .6, roof)
    [plinth(k, q, .8, .14, stone) for q in lo if q is not f]; e = 2.4 * L / 27.8; [k.ledge(f, t0, t1, -3, .8, .14, stone) for t0, t1 in ((-.14, e - 1.8), (e + 1.8, c - 1.85), (c + 1.85, L + .14))]; k.belt(lo, M - .3, M + .15, .22, white); k.belt(hi, H - 1.75, H - 1.55, .12, white); k.cornice(hi, H, white, .75); k.belt(hi, M + .75, M + .9, .1, white)
    for i in range(6): k.belt(lo, 1.1 + i * .55, 1.16 + i * .55, .05, shade(low, .82))
    s = L / 27.8; xs = [1.5, 3.2, 6.1, 8.3, 10.5, 13.05, 14.75, 17.3, 19.5, 21.7, 24.6, 26.3]
    for i, x in enumerate(xs):
        t = x * s; k.window(g, t, M + 1.05, 1.05, 2.45, True, (i % 4, 1), white); halo(k, g, t, M + 2.98, .72, 1.02, .19, (gold,), 8)
        for e in (-.87, .87): k.ledge(g, t + e - .15, t + e + .15, M + .95, M + 2.98, .12, gold)
        if 1 < i and i not in (5, 6): k.window(f, t, 1.05, 1.2, 2.3, False, ((i * 3) % 4, 1), white, deep=.08); k.ledge(f, t - .95, t + .95, 3.55, 3.95, .14, gold)
    for x in (.3, 4.65, 11.8, 16.0, 23.1, 27.5): t = x * s; k.pilasters(g, (t,), M + .9, H - 1.0, .6, .18, white); k.pilasters(f, (t,), .8, M - .3, .7, .16, white)
    if k.detail:
        for t0, t1 in ((5.1, 11.3), (16.5, 22.7)): teeth(k, g, t0 * s, t1 * s, H - 1.5, H - .95, .2, .45, .12, white)
    t = 2.4 * s; k.window(f, t, .02, 3.3, 3.9, True, (2, 2), white); slab(k, f, [(t - 1.6, 0), (t + 1.6, 0), (t + 1.6, 2.3)] + [(t + 1.6 * math.cos(math.pi * i / 8), 2.3 + 1.5 * math.sin(math.pi * i / 8)) for i in range(9)] + [(t - 1.6, 2.3)], 0, .1, dark)   # арка у двір
    # аттик над серединою
    q = [(c - 2.5, H - .02), (c + 2.5, H - .02), (c + 2.5, H + .8), (c + 1.75, H + .95)] + [(c + 1.55 * math.cos(math.pi * i / 10), H + 1.0 + 1.35 * math.sin(math.pi * i / 10)) for i in range(11)] + [(c - 1.75, H + .95), (c - 2.5, H + .8)]; slab(k, g, q, -.4, .3, up); halo(k, g, c, H + 1.0, 1.4, 1.75, .42, (white,), 10)
    for e in (-2.15, 2.15): k.ledge(g, c + e - .4, c + e + .4, H + .75, H + 1.0, .42, white, -.45)
    disc(k, g, c, H + 1.15, .62, .33, white); disc(k, g, c, H + 1.15, .42, .36, dark)
    # скляний вхід під дуговим дашком
    glass = (c - 1.8, c + 1.8); k.ledge(f, *glass, 0, 3.5, .08, white)
    for i, n in enumerate((3, 1, 3)): e = glass[0] + .1 + i * 1.14; pane(k, f, e + .05, e + 1.07, .1, 2.45, .12, n, 3 if n == 1 else 2); pane(k, f, e + .05, e + 1.07, 2.55, 3.4, .12, 3, 2)
    iron = lin('#4b4238'); l = k.near(P(c, 0, 4))
    for i in range(10):
        a0, a1 = -1 + i / 5, -1 + (i + 1) / 5; Z = lambda e: 3.55 + 1.05 * (1 - e * e); v = [P(c + 2.75 * a0, 2.0, Z(a0)), P(c + 2.75 * a1, 2.0, Z(a1)), P(c + 2.75 * a1, 0, Z(a1)), P(c + 2.75 * a0, 0, Z(a0))]; k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], iron); k.W.poly(v[::-1], [(0, 0)] * 4, [l(p) for p in v], shade(iron, .6))
    for e in (-2.6, 2.6): box(k.W, (*P(c + e, 1.9, 0)[:2], 1.4), (.05, .05, 2.25), iron, turn(f), k.L)
    if k.detail: k.glow.append((*P(c, 1.5, 0)[:2], 2.9))
    plain(k, lo, (f,), ((1.05, 2.2),), white, 3.2, 1.2, False, 1); plain(k, hi, (g,), ((M + 1.05, 2.4),), white, 3.2, 1.1, True, 1); chimneys(k, [(-68, 248), (-74, 253)], H + .8, 1.6)

# ---------- Лютеранське училище ----------
def school(k, b):
    blue, white, stone, metal, glass = lin('#4562ae'), lin('#ebe9e3'), lin('#6c6e73'), lin('#80868a'), None; H, B = 9.4, 1.5
    ring = [(885.3, 654.0), (895.0, 668.9), (896.5, 667.9), (904.4, 680.1), (902.9, 681.1), (911.9, 695.0), (894.0, 706.6), (891.4, 702.6), (894.9, 700.4), (888.4, 690.5), (882.9, 694.0), (875.0, 681.9), (880.5, 678.3), (873.7, 667.9), (869.8, 670.4), (866.9, 666.0)]
    k.ring(ring, -3, B, stone); fs = k.ring(ring, B, H, blue); wl, mid, wr = fs[0], fs[2], fs[4]; k.belt(fs, B - .1, B + .15, .14, white); k.cornice(fs, H, white, .9); teeth_on = [wl, mid, wr]
    for i, f in enumerate(fs):
        if f[7] < 2.6: continue
        L = f[7]; n = 3 if f is mid else 5 if f in (wl, wr) else max(1, int((L - 1) // 3.4)); s = (L - 1.0) / n; ts = [.5 + s * (j + .5) for j in range(n)]
        for j, t in enumerate(ts):
            w = 1.6 if f is mid else 1.4
            if not (f is mid and j == 1): k.window(f, t, B + 1.0, w, 1.85, False, ((i + j) % 4, 1), white)
            k.window(f, t, B + 4.6, w, 1.95, False, ((i * 2 + j) % 4, 1), white)
            if k.detail: pane(k, f, t - .55, t + .55, .35, .95, .05, 3, 2)
        if f in teeth_on or i in (6, 10):
            for j in range(n + 1): t = .5 + s * j; k.pilasters(f, (min(L - .4, max(.4, t)),), B + .15, H - .95, 1.15 if f is mid else .65, .22 if f is mid else .14, white)
        teeth(k, f, .2, L - .2, H - .5, H - .28, .2, .5, .42, white)
    hip(k, ring, H, 1.9, 3.0, metal); L = mid[7]; c = at(mid)(L / 2, 0, 0)[:2]; A = math.atan2(mid[6][1], mid[6][0]); g = mid; Q = at(mid)
    # фронтон без k.pediment: його задня стінка закрила б фасад від світла, і під карнизом був би чорний пояс
    slab(k, g, [(-.05, H), (L + .05, H), (L / 2, H + 3.1)], -.3, .08, white); T = k.top([Q(-.6, .7, 0)[:2], Q(L + .6, .7, 0)[:2], Q(L + .6, -8.5, 0)[:2], Q(-.6, -8.5, 0)[:2]])
    for v in ([Q(-.55, .68, H - .18), Q(L / 2, .68, H + 3.1), Q(L / 2, -8.5, H + 3.1), Q(-.55, -8.5, H - .18)], [Q(L + .55, .68, H - .18), Q(L + .55, -8.5, H - .18), Q(L / 2, -8.5, H + 3.1), Q(L / 2, .68, H + 3.1)]): k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], T, metal)
    for q in ([(-.55, H - .2), (0, H - .2), (L / 2, H + 2.75), (L / 2, H + 3.08)], [(L + .55, H - .2), (L / 2, H + 3.08), (L / 2, H + 2.75), (L, H - .2)]): slab(k, g, q, 0, .66, white)
    k.ledge(g, -.5, L + .5, H - .22, H + .02, .62, white)
    slab(k, g, [(2.0, H + .3), (L - 2.0, H + .3), (L / 2, H + 2.5)], 0, .14, blue); disc(k, g, L / 2, H + 1.15, .6, .18, white); disc(k, g, L / 2, H + 1.15, .4, .22, lin('#1b222b'))
    for f in (wl, wr):   # стовпчики з ґратками над карнизом
        n = 5; iron = lin('#55595c')
        for j in range(n + 1): box(k.W, (*at(f)(.4 + (f[7] - .8) * j / n, -.1, 0)[:2], H + .4), (.3, .25, .42), white, turn(f), k.L)
        for z in (.35, .7): box(k.W, (*at(f)(f[7] / 2, -.1, 0)[:2], H + z), (f[7] / 2 - .4, .025, .025), iron, turn(f), k.L)
    k.window(mid, L / 2, B, 1.7, 2.7, False, (3, 3), white); k.ledge(mid, L / 2 - 1.3, L / 2 + 1.3, B, B + 3.0, .1, white); pane(k, mid, L / 2 - .85, L / 2 + .85, B + .02, B + 2.7, .2, 3, 3); k.ledge(mid, L / 2 - 1.4, L / 2 + 1.4, B + 3.0, B + 3.25, .5, white)
    for i in range(12): k.ledge(mid, L / 2 - 2.6 - .1 * i, L / 2 + 2.6 + .1 * i, -2.5, B - .17 * i, 1.3 + .3 * i, lin('#8b8a88'))
    if k.detail: k.glow.append((*at(mid)(L / 2, 1.3, 0)[:2], B + 2.8))
    chimneys(k, [(879, 662), (899, 696)], H + 1.4, 1.5)

KINDS = dict(artmuseum=artmuseum, manor=manor, gymnasium=gymnasium, bank=bank, grand=grand, school=school)
