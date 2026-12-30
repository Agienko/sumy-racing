"""Облдержадміністрація з облрадою, костел Благовіщення, Свято-Покровська каплиця, корпус СумДУ з годинниковою вежею.
Плани з OpenStreetMap, вигляд за фото з Wikimedia Commons і Google Maps (переглянуто в браузері, CREDITS.md). Висоти й кроки оцінено на око, двори й задні фасади спрощено."""
import math, random
from geo import lin
from parts import at, bay, clean, disc, halo, pane, plinth, rail, shade, slab, spread, steps, teeth, turn
from props import box, lathe

# ---------- облдержадміністрація й облрада ----------
def council(k, b):
    """Увігнута плита над темним гранітним низом: п'ять рядів вікон між білими ребрами, над ними гострі зубці. Праворуч нижчі корпуси"""
    k.split = True; conc, rib, gran, dark, metal, pale = lin('#cfcbc0'), lin('#dedad0'), lin('#4b4a4c'), lin('#2a2c30'), lin('#8b8c8a'), lin('#bdbab2'); part = {p['id']: [tuple(q) for q in p['pts']] for p in b['parts']}; R = random.Random(9); H, Z = 24.0, 6.0
    main = part['168115829']; k.ring(main, -3, 0, gran); lo, hi = k.ring(main, 0, Z, gran), k.ring(main, Z, H, conc); k.cap(main, H - .4, metal); hollow = lambda f: f[6][0] * .8 - f[6][1] * .6 > .55 and f[7] > 5; F = [i for i, f in enumerate(lo) if hollow(f)]
    k.belt(hi, H - .3, H + .15, .12, rib); k.belt(lo, Z - .35, Z + .1, .25, rib); n5 = 5; fh = 2.95
    for i in F:
        f, g = lo[i], hi[i]; L = g[7]; n = max(1, round(L / 1.6)); s = L / n
        for j in range(n):
            t = s * j; k.ledge(g, t - .1, t + .1, Z + .1, H - 2.9, .55, rib)
            for m in range(n5):
                z = Z + .55 + fh * m; pane(k, g, t + .14, t + s - .14, z + .55, z + 2.3, .05, R.choice((0, 0, 1, 2, 3)), 1)
                if k.detail: k.ledge(g, t + .1, t + s * .55, z + 2.3, z + 2.42, .5, rib); k.ledge(g, t + .1, t + s - .1, z + .3, z + .52, .28, rib)   # сонцезахисний козирок і підвіконня
            slab(k, g, [(t + .06, H - 2.9), (t + s - .06, H - 2.9), (t + s / 2, H - .75)], 0, .5, rib)
            if j % 2 == 0 and j + 1 < n: pane(k, f, t + .15, t + 2 * s - .15, .35, 2.75, .05, 3, 2); pane(k, f, t + .15, t + 2 * s - .15, 3.2, 5.1, .05, 0, 2)
        if k.detail:
            for j in range(0, n + 1, 2): k.ledge(f, s * j - .16, s * j + .16, 0, Z - .35, .22, shade(gran, 1.25))
    f = lo[F[len(F) // 2]]; m = f[7] / 2; k.ledge(f, m - 4, m + 4, 3.0, 3.45, 2.6, rib); steps(k, f, m, 7.5, .1, 4, lin('#8e8a86')); P = at(f)
    for t in (-3.7, 3.7): box(k.W, (*P(m + t, 2.3, 0)[:2], .9), (.14, .14, 2.1), rib, turn(f), k.L)
    for j in range(4): pane(k, f, m - 2.8 + 1.4 * j, m - 1.5 + 1.4 * j, .1, 2.7, .26, 1, 3)
    if k.detail: k.glow += [(*P(m + t, 1.6, 0)[:2], 2.8) for t in (-2, 2)]
    for i, g in enumerate(hi):   # торці й тил
        if i in F: continue
        f = lo[i]; L = g[7]; end = L > 10 and abs(g[6][0] * .8 - g[6][1] * .6) < .5
        if end: k.ledge(g, L * .42, L * .58, Z, H + 1.2, .5, conc, -1); [(pane(k, g, L * .60, L * .70, Z + 1 + fh * m, Z + 3.0 + fh * m, .06, 3, 2), k.ledge(g, L * .59, L * .71, Z + 3.1 + fh * m, Z + 3.7 + fh * m, .3, rib)) for m in range(n5)]; continue
        if L < 3: continue
        n = max(1, round(L / 3.1)); s = L / n
        for j in range(n):
            for m in range(n5): pane(k, g, s * j + .5, s * (j + 1) - .5, Z + 1.05 + fh * m, Z + 2.75 + fh * m, .05, R.choice((0, 1, 2, 3)), 1)
            pane(k, f, s * j + .5, s * (j + 1) - .5, 1.0, 2.8, .05, 3, 2)
        for m in range(n5): k.belt([g], Z + .7 + fh * m, Z + .95 + fh * m, .1, rib)
    # прапор над серединою
    g = hi[F[len(F) // 2]]; c = at(g)(g[7] / 2, -4, 0)[:2]; box(k.W, (*c, H + 3), (.06, .06, 3.4), metal, 0, k.L); k.flags.append((*c, H + 4.9, 1.9, 1.2, 0))
    # облрада: широкі світлі простінки, темні смуги скла
    for key, h, rows in (('402110322', 10.8, ((1.0, 3.6), (5.4, 8.6))), ('402110323', 14.2, ()), ('495407536', 4.4, ((.6, 3.2),))):
        ring = clean(part[key], .15); k.ring(ring, -3, 0, gran); fs = k.ring(ring, 0, h, pale); k.cap(ring, h - .25, metal); k.belt(fs, 0, .6, .1, gran); k.belt(fs, h - .8, h + .1, .35, rib)
        if len(rows) > 1: k.belt(fs, 4.1, 4.9, .3, rib)
        for f in fs:
            if f[7] < 3: continue
            n = max(1, round(f[7] / 4.2)); s = f[7] / n
            for j in range(n):
                for z0, z1 in rows: [pane(k, f, s * j + .75 + (s - 1.5) * q / 2, s * j + .72 + (s - 1.5) * (q + 1) / 2, z0, z1, .05, R.choice((0, 2, 3)), 2) for q in (0, 1)]
                k.ledge(f, s * j - .45, s * j + .45, .6, h - .8, .45, rib) if f[7] > 8 and j else None

# ---------- костел Благовіщення ----------
def kostel(k, b):
    brick, lite, deep, stone, metal, slate, wood, gold = lin('#955539'), lin('#ab6b4a'), lin('#70392a'), lin('#77746f'), lin('#8d9496'), lin('#6f7678'), lin('#3a1f16'), lin('#cfa03c'); ring = [tuple(p) for p in b['pts'][0]]; E, T, S = 8.4, 14.5, 9.5
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, E, brick)
    near = [q for q in fs if q[6][1] * .6 - q[6][0] * .8 > .8 and q[7] > 5]   # передня стіна може бути з двох відрізків
    g = k.wall(near[0][0], near[-1][1], 0, E, brick) if len(near) > 1 else near[0]; L = g[7]; c = L / 2; P = at(g); DEEP = 21.3
    k.belt([q for q in fs if q not in near], 0, 1.0, .14, stone); k.belt([q for q in fs if q not in near], E - .55, E, .3, lite)
    k.cap(ring, E - .08, metal)   # бокові прибудови під плоским дахом
    # двосхилий дах уздовж нави
    T4 = k.top([P(-.5, 0, 0)[:2], P(L + .5, 0, 0)[:2], P(L + .5, -DEEP, 0)[:2], P(-.5, -DEEP, 0)[:2]]); lo = E - .15
    for v in ([P(L + .5, -.3, lo), P(L + .5, -DEEP - .3, lo), P(c, -DEEP - .3, T - .2), P(c, -.3, T - .2)], [P(-.5, -DEEP - .3, lo), P(-.5, -.3, lo), P(c, -.3, T - .2), P(c, -DEEP - .3, T - .2)]): k.tris([(v[0], v[1], v[2]), (v[0], v[2], v[3])], T4, metal)
    slab(k, g, [(0, E - .1), (L, E - .1), (c, T - .35)], -DEEP, -DEEP + .3, brick)
    if k.detail:
        for j in range(1, 17):   # фальци на покрівлі
            for s in (-1, 1): d = -DEEP * j / 17; p, q = P(c + s * (c + .5), d, lo + .03), P(c, d, T - .17); l = T4; w = .04; v = [P(c + s * (c + .5), d - w, lo + .06), P(c + s * (c + .5), d + w, lo + .06), P(c, d + w, T - .12), P(c, d - w, T - .12)]; k.R.poly(v if s < 0 else v[::-1], [(0, 0)] * 4, [T4(e) for e in v], slate)
    # фасад зі щипцем, вищий за дах
    slab(k, g, [(0, E - .05), (L, E - .05), (L, S), (L - .9, S), (c + 1.3, T + .1), (c - 1.3, T + .1), (.9, S), (0, S)], -.6, .02, brick); plinth(k, g, 1.0, .14, stone, (c - 1.45, c + 1.45))
    for s in (-1, 1):
        q = [(c + s * (c - .9), S - .5), (c + s * (c - .9), S), (c + s * 1.3, T + .1), (c + s * 1.3, T - .4)]; slab(k, g, q[::-1] if s < 0 else q, -.7, .28, lite)
        if k.detail:
            for i in range(8): e = (i + .5) / 8; x = c + s * ((c - .9) + (1.3 - c + .9) * e); z = S + (T + .1 - S) * e; k.ledge(g, x - .2, x + .2, z - 1.15 - .25 * (i % 2), z - .45, .16, deep)
        t = c + s * (c - .75); k.ledge(g, t - .75, t + .75, -.5, S + .1, .4, brick, -.8); k.ledge(g, t - .85, t + .85, S + .1, S + .35, .5, lite, -.9)   # наріжні стовпи з башточками
        k.ledge(g, t - .5, t + .5, S + .35, S + 1.6, .2, brick, -.7); slab(k, g, [(t - .68, S + 1.6), (t + .68, S + 1.6), (t, S + 2.7)], -.85, .35, slate); k.window(g, t, S + .55, .4, .85, True, (3, 2), deep, deep=.24)
        x = c + s * 4.35; k.window(g, x, 1.5, 1.75, 4.3, True, (3, 2), lite, deep=.03); slab(k, g, [(x - .87, 1.5), (x + .87, 1.5), (x + .87, 4.9)] + [(x + .87 * math.cos(math.pi * i / 8), 4.93 + .87 * math.sin(math.pi * i / 8)) for i in range(1, 8)] + [(x - .87, 4.9)], 0, .08 if k.detail else .26, shade(brick, .85)); halo(k, g, x, 4.93, 1.05, 1.4, .25, (deep, lite), 9)   # глухі ніші
    # портал із трикутним щипцем і пінаклями
    k.window(g, c, .15, 2.5, 4.4, False, (0, 3), wood, deep=.16); steps(k, g, c, 9.0, .15, 6, stone)
    for s in (-1, 1):
        x = c + s * 1.75; k.ledge(g, x - .36, x + .36, 0, 5.0, .55, lite); k.ledge(g, x - .46, x + .46, 4.6, 5.0, .68, deep); slab(k, g, [(x - .5, 5.0), (x + .5, 5.0), (x, 6.0)], 0, .6, lite)
        x = c + s * 2.05; k.ledge(g, x - .22, x + .22, 6.2, 7.5, .35, lite); slab(k, g, [(x - .34, 7.5), (x + .34, 7.5), (x, 8.3)], 0, .42, deep)
    slab(k, g, [(c - 1.75, 4.75), (c + 1.75, 4.75), (c + 1.75, 5.9), (c, 8.7), (c - 1.75, 5.9)], 0, .3, brick)
    for s in (-1, 1): q = [(c + s * 1.95, 5.75), (c + s * 1.95, 6.1), (c, 9.05), (c, 8.6)]; slab(k, g, q[::-1] if s < 0 else q, 0, .5, lite)
    halo(k, g, c, 5.95, .62, .95, .4, (lite, deep), 16, 0, math.tau); disc(k, g, c, 5.95, .6, .33, shade(lite, .9))
    # кругле вікно
    halo(k, g, c, 10.5, .98, 1.4, .2, (lite, shade(brick, .9)), 20, 0, math.tau); halo(k, g, c, 10.5, 1.4, 1.62, .26, (deep,), 20, 0, math.tau); disc(k, g, c, 10.5, 1.0, .08 if k.detail else .24, lin('#23404a'), 18)
    if k.detail: [k.ledge(g, c + x - .035, c + x + .035, 10.5 - h, 10.5 + h, .12, wood) for x, h in ((-.4, .85), (0, .98), (.4, .85))]
    # дзвіниця: ніша зі статуєю, наскрізна арка з дзвоном, двосхилий верх
    k.ledge(g, c - 1.45, c + 1.45, 12.6, 15.2, .3, brick, -1.7); k.ledge(g, c - 1.6, c + 1.6, 15.2, 15.5, .42, lite, -1.85); k.window(g, c, 12.75, .95, 2.1, True, (3, 2), lite, deep=.33); lathe(k.W, (*P(c, .42, 0)[:2], 0), [(.24, 12.9), (.17, 13.7), (.2, 13.9), (.09, 14.05), (.12, 14.2), (.02, 14.35)], 8, lin('#e4e0d6'), k.L, True)
    for s in (-1, 1): k.ledge(g, c + s * .95 - .4, c + s * .95 + .4, 15.5, 17.6, .2, brick, -1.6)
    for d0, d1 in ((-.15, .2), (-1.6, -1.25)): slab(k, g, [(c - .56, 17.0), (c - .4, 17.35), (c, 17.5), (c + .4, 17.35), (c + .56, 17.0), (c + .56, 17.62), (c - .56, 17.62)], d0, d1, brick)
    lathe(k.O, (*P(c, -.7, 0)[:2], 0), [(.42, 16.35), (.3, 16.6), (.22, 16.95), (.05, 17.1)], 10, gold, k.L, True); slab(k, g, [(c - 1.35, 17.6), (c + 1.35, 17.6), (c, 19.3)], -1.6, .22, brick)
    for s in (-1, 1): q = [(c + s * 1.65, 17.4), (c + s * 1.65, 17.6), (c, 19.6), (c, 19.3)]; slab(k, g, q[::-1] if s < 0 else q, -1.85, .45, metal)
    box(k.W, (*P(c, -.7, 0)[:2], 20.3), (.05, .05, .95), lin('#2f3130'), turn(g), k.L); box(k.W, (*P(c, -.7, 0)[:2], 20.6), (.36, .05, .05), lin('#2f3130'), turn(g), k.L)
    # бічні стіни: контрфорси й стрілчасті ряди вікон
    for q in fs:
        if q in near or q[7] < 5: continue
        side = q[7] > 12; ts = spread(q[7], 3.4, 1.4)
        for i, t in enumerate(ts): k.window(q, t, 2.3, 1.15, 4.2, True, (i % 4, 2), lite, deep=.08); halo(k, q, t, 5.93, .78, 1.12, .22, (deep, lite), 9)
        for t in [ts[0] - 1.7] + [t + 1.7 for t in ts]:
            if side and .3 < t < q[7] - .3: k.ledge(q, t - .32, t + .32, -1, 4.6, .75, brick); k.ledge(q, t - .32, t + .32, 4.6, 6.6, .4, brick); v = [at(q)(t + x, d, z) for x, d, z in ((-.42, .85, 4.55), (.42, .85, 4.55), (.42, .38, 5.35), (-.42, .38, 5.35))]; l = k.near(v[0]); k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], metal)
        teeth(k, q, .3, q[7] - .3, E - 1.0, E - .55, .22, .55, .2, lite)

# ---------- Свято-Покровська каплиця ----------
def chapel(k, b):
    """Наскрізна арка з хрестом усередині, канельовані пілони, зелений дах, золота баня"""
    ring = [tuple(p) for p in b['pts'][0]]; cx, cy = [sum(p[i] for p in ring) / len(ring) for i in (0, 1)]; A = math.radians(57); u, v = (math.cos(A), math.sin(A)), (-math.sin(A), math.cos(A)); W = lambda x, y: (cx + u[0] * x + v[0] * y, cy + u[1] * x + v[1] * y)
    stone, dark, white, green, gold, pave, wood = lin('#8f8578'), lin('#6d6359'), lin('#ece9e2'), lin('#3f5a44'), lin('#d9a63a'), lin('#8b8987'), lin('#5d2a1e'); h, w, E = 1.25, .62, 3.75; rect = lambda x0, x1, y0, y1: [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)]
    base = rect(-1.75, 1.75, -1.75, 1.75); k.ring(base, -1.5, .14, pave); k.cap(base, .14, pave)
    for s in (-1, 1): q = rect(*sorted((s * w, s * h)), -h, h); fs = k.ring(q, .14, E, stone); k.belt(fs, .14, 1.0, .1, dark); k.cap(q, E, stone)   # x = упоперек арки, y = уздовж проходу
    for y, sg in ((-h, -1), (h, 1)):
        a, c = (W(-h, y), W(h, y)) if sg < 0 else (W(h, y), W(-h, y)); g = k.wall(a, c, E - .02, E + .3, white); P = at(g); m = h
        slab(k, g, [(m - w, 2.6)] + [(m - w * math.cos(math.pi * i / 10), 2.6 + w * math.sin(math.pi * i / 10)) for i in range(1, 10)] + [(m + w, 2.6), (m + w, E), (m - w, E)], -.3, .0, stone); halo(k, g, m, 2.6, w, w + .13, .04, (white,), 10)
        for t in (.24, 2 * m - .24):
            c0 = P(t, .12, 0)[:2]; box(k.W, (*c0, 2.25), (.19, .12, 1.22), white, turn(g), k.L); box(k.W, (*c0, 3.52), (.27, .18, .2), white, turn(g), k.L); box(k.W, (*c0, 1.06), (.25, .17, .08), white, turn(g), k.L)
            if k.detail: [box(k.W, (*P(t + x, .245, 0)[:2], 2.25), (.022, .015, 1.12), shade(white, .7), turn(g), k.L) for x in (-.11, 0, .11)]
        k.ledge(g, -.3, 2 * m + .3, E + .1, E + .3, .34, white); arc = [(m + .85 * math.cos(math.pi * i / 12), E + .28 + .62 * math.sin(math.pi * i / 12)) for i in range(13)]; slab(k, g, arc, -.8, .3, stone)
        for i in range(12): (x0, z0), (x1, z1) = [(m + r * math.cos(math.pi * j / 12), E + .28 + r * .73 * math.sin(math.pi * j / 12)) for r, j in ((.85, i), (.85, i + 1))]; o0, o1 = [(m + 1.02 * math.cos(math.pi * j / 12), E + .28 + .8 * math.sin(math.pi * j / 12)) for j in (i, i + 1)]; slab(k, g, [(x0, z0), o0, o1, (x1, z1)], -.8, .42, white)
        lathe(k.W, (*P(m, .33, 0)[:2], 0), [(.02, E + .38), (.12, E + .5), (.1, E + .62), (.02, E + .7)], 8, white, k.L, False); slab(k, g, [(m - .42, E + .62), (m - .1, E + .42), (m + .1, E + .42), (m + .42, E + .62), (m, E + .55)], .3, .34, white)
    for x, sg in ((-h, -1), (h, 1)): a, c = (W(x, h), W(x, -h)) if sg < 0 else (W(x, -h), W(x, h)); g = k.wall(a, c, E - .02, E + .3, white); k.ledge(g, -.3, 2 * h + .3, E + .1, E + .3, .34, white)
    q = rect(-h - .4, h + .4, -h - .4, h + .4); T = k.top(q); top = [W(x * .5, y * .5) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; Z0, Z1 = E + .3, E + 1.25; k.tris([t for i in range(4) for t in (((*q[i], Z0), (*q[(i + 1) % 4], Z0), (*top[(i + 1) % 4], Z1)), ((*q[i], Z0), (*top[(i + 1) % 4], Z1), (*top[i], Z1)))], T, green)
    n = 8; O = (cx, cy, 0); r8 = A + math.pi / 8; lathe(k.W, O, [(.5, Z1 - .2), (.5, Z1 + .55), (.62, Z1 + .62), (.62, Z1 + .72)], n, white, k.L, True, r8, True); z = Z1 + .72; lathe(k.O, O, [(.55, z), (.7, z + .12), (.78, z + .36), (.7, z + .62), (.42, z + .8), (.2, z + .92), (.1, z + 1.15), (.12, z + 1.25), (.02, z + 1.4)], n, gold, k.L, True, r8, True); k.cross(cx, cy, z + 1.35, .95, A, gold, .1)
    box(k.W, (cx, cy, 1.55), (.05, .05, 1.4), wood, A, k.L)
    for zz, r in ((2.45, .42), (2.7, .2), (1.75, .24)): box(k.W, (cx, cy, zz), (r, .04, .045), wood, A, k.L)
    if k.detail: k.glow.append((cx, cy, 2.9))

# ---------- корпус СумДУ з годинниковою вежею ----------
def clock(k, b):
    """Зрізаний ріг із трьома круглими балконами, над ним восьмигранна вежа з циферблатами"""
    lil, white, trim, stone, metal, dark, iron = lin('#d5cedb'), lin('#efece6'), lin('#e2dee2'), lin('#6a5550'), lin('#7c7b7c'), lin('#22252b'), lin('#3a3b3e'); ring = clean(b['pts'][0]); H, B, fh = 16.4, 1.0, 3.75
    k.ring(ring, -3, 0, stone); fs = k.ring(ring, 0, H, lil); near = lambda q: math.dist([(q[0][i] + q[1][i]) / 2 for i in (0, 1)], (-301.4, -198.8)); e = min((q for q in fs if q[7] < 9), key=near); i = fs.index(e); left, right = fs[i - 1], fs[(i + 1) % len(fs)]; front = (left, e, right); far = [q for q in fs if q not in front]   # left: Академічна, right: Петропавлівська
    out = [q for q in far if q[7] > 14 and q[6][0] < 0 or q is fs[(i + 2) % len(fs)]]
    k.belt(fs, 0, B, .12, stone); k.belt(fs, B + fh - .3, B + fh + .1, .22, white); k.cornice(fs, H, white, .8); k.belt(front, H - 1.5, H - 1.35, .1, white); k.cap(ring, H - .15, metal)
    for z in [1.4 + .55 * j for j in range(5)]: k.belt(front, z, z + .07, .05, shade(lil, .8))
    def windows(q, ts, w=1.25, rich=True):
        for j, t in enumerate(ts):
            for m in range(4):
                z = B + .75 + fh * m; arch = m in (1, 3) and rich
                if not rich: pane(k, q, t - .75, t + .75, z, z + 2.1, .05, (j * 3 + m) % 4, 1); continue
                k.window(q, t, z, w, 2.25 if m else 2.0, arch, ((j * 3 + m) % 4, 1), white, deep=.08)
                if m == 1: k.ledge(q, t - .85, t + .85, z - .55, z - .25, .16, white)
    def gable(q, c, w, up):
        """Ризаліт зі щипцем і потрійним віконцем"""
        g = bay(k, q, c - w / 2, c + w / 2, .4, -3, H, lil); plinth(k, g, B, .12, stone); k.cornice([g], H, white, .8); m = w / 2; k.belt([g], B + fh - .3, B + fh + .1, .22, white); s = w / 2 - .5; slab(k, g, [(0, H - .02), (w, H - .02), (w, H + .7), (w - .8, H + .7), (m + .5, H + up), (m - .5, H + up), (.8, H + .7), (0, H + .7)], -.5, .05, lil)
        for sg in (-1, 1): v = [(m + sg * (m + .1), H + .55), (m + sg * (m + .1), H + .9), (m + sg * .4, H + up + .25), (m + sg * .4, H + up - .15)]; slab(k, g, v[::-1] if sg < 0 else v, -.6, .22, white); k.ledge(g, m + sg * (m - .3) - .3, m + sg * (m - .3) + .3, B + fh + .1, H - .8, .14, white)
        k.ledge(g, m - .55, m + .55, H + up - .1, H + up + .4, .3, white, -.65)
        for x in (-.9, 0, .9): k.window(g, m + x, H + .9, .5, 1.5 + (.5 if not x else 0), True, (3, 1), white, deep=.09)
        windows(g, (m - w * .23, m + w * .23) if w > 5 else (m,), 1.2); return g
    L = left[7]; port = (L * .5 - 7, L * .5 + 7); gab = ((L - 5.2, 6.4, 3.6), (L * .5 - 13.5, 6.0, 3.0), (L * .5 + 13.5, 6.0, 3.0), (5.2, 6.4, 3.6)); busy = [(c - w / 2 - .5, c + w / 2 + .5) for c, w, _ in gab] + [port]
    for c, w, up in gab: gable(left, c, w, up)
    windows(left, [t for t in spread(L, 3.05, 1.0) if not any(a < t < z for a, z in busy)])
    # портик із чотирма колонами посеред довгого фасаду
    g = bay(k, left, *port, .5, -3, H, lil); plinth(k, g, B, .12, stone, (6, 8)); k.cornice([g], H, white, .9); k.belt([g], B + fh - .3, B + fh + .1, .9, white); windows(g, (1.9, 5.2, 8.8, 12.1)); P = at(g); k.ledge(g, 0, 14, H - .75, H + .02, 1.3, white)
    for t in (.6, 3.55, 10.45, 13.4): k.column(*P(t, .8, 0)[:2], B + fh + .1, H - .75, .36, white)
    k.window(g, 7, .15, 1.9, 3.2, True, (1, 3), white, deep=.17); steps(k, g, 7, 4, .15, 5, lin('#8d8a86')); slab(k, g, [(-.3, H), (14.3, H), (7, H + 3.2)], -.6, .95, trim); disc(k, g, 7, H + 1.2, .6, 1.0, white)
    for sg in (-1, 1): v = [(7 + sg * 7.6, H - .02), (7 + sg * 7.6, H + .3), (7, H + 3.65), (7, H + 3.2)]; slab(k, g, v[::-1] if sg < 0 else v, -.7, 1.25, white)
    L = right[7]; gable(right, 5.2, 6.4, 3.6); gable(right, L - 4.2, 6.0, 3.0); windows(right, [t for t in spread(L, 3.05, 1.0) if 9 < t < L - 7.7]); [windows(q, spread(q[7], 3.1), rich=False) for q in far if q[7] > 3]
    for q in (left, right): rail(k, q, 9 if q is right else .3, q[7] - (.3 if q is right else 9), H, .9, white, -.25, 4.2)
    # ріг: портал, три балкони з балюстрадою, кожен вищий менший
    W = e[7]; c = W / 2; P = at(e); k.window(e, c, .1, 1.7, 3.1, False, (0, 3), white, deep=.17); steps(k, e, c, W - .6, .1, 5, lin('#8d8a86'))
    for t in (.7, W - .7): k.pilasters(e, (t,), B + .1, H - 1.5, .6, .18, white)
    for m, (hw, sag) in enumerate(((3.1, 1.7), (2.6, 1.4), (1.9, 1.0))):
        z = B + fh * (m + 1); w = 1.05 if m < 2 else .85; n = 12; X = lambda j: (c + hw * math.cos(math.pi * (1 - j / n)), .15 + sag * math.sin(math.pi * j / n)); q = [X(j) for j in range(n + 1)]; T = k.near(P(c, 0, z - .6)); up, dn = [P(*p, z + .1) for p in q], [P(*p, z - .28) for p in q]
        k.W.poly(up, [(0, 0)] * len(up), [T(p) for p in up], trim, (0, 0, 1)); k.W.poly(dn[::-1], [(0, 0)] * len(dn), [T(p) for p in dn], shade(trim, .6), (0, 0, -1))
        for j in range(n):
            p0, p1 = q[j], q[j + 1]; a, d = P(*p0, 0), P(*p1, 0); mid = ((a[0] + d[0]) / 2, (a[1] + d[1]) / 2); ang = math.atan2(d[1] - a[1], d[0] - a[0]); hl = math.dist(a, d) / 2 + .03; v = [P(*p0, z - .28), P(*p1, z - .28), P(*p1, z + .1), P(*p0, z + .1)]; k.W.poly(v, [(0, 0)] * 4, [T(x) for x in v], white)
            box(k.W, (*mid, z + 1.02), (hl, .1, .07), white, ang, k.L); box(k.W, (*mid, z + .17), (hl, .09, .07), white, ang, k.L)
            if k.detail:
                for s in (.25, .75): lathe(k.W, (a[0] + (d[0] - a[0]) * s, a[1] + (d[1] - a[1]) * s, 0), [(.05, z + .24), (.1, z + .45), (.045, z + .78), (.075, z + .95)], 6, white, k.L, False)
            if j % 4 == 0: box(k.W, (*a[:2], z + .6), (.13, .13, .55), white, ang, k.L)
        for x in (-1, 0, 1): k.window(e, c + x * (w + .55), z + .15, w, 2.7 if x else 3.0, True, (1 if x else 0, 1), white, deep=.09)
    # вежа
    A = math.atan2(e[6][1], e[6][0]); C = P(c, -4.1, 0)[:2]; r8 = A + math.pi / 8; n = 8; r1, r2 = 3.75, 2.75; Z1, Z2 = H + 7.6, H + 13.2; q0 = [(C[0] + (r1 + .9) * math.cos(r8 + math.tau * j / 8), C[1] + (r1 + .9) * math.sin(r8 + math.tau * j / 8)) for j in range(8)]; plat = k.ring(q0, H - .2, H + 1.0, white); k.cap(q0, H + 1.0, metal)
    def deckrail(R, z):
        for j in range(8):
            a, d = [(C[0] + R * math.cos(r8 + math.tau * i / 8), C[1] + R * math.sin(r8 + math.tau * i / 8)) for i in (j, j + 1)]; mid = ((a[0] + d[0]) / 2, (a[1] + d[1]) / 2); ang = math.atan2(d[1] - a[1], d[0] - a[0]); hl = math.dist(a, d) / 2; box(k.W, (*a, z + .55), (.24, .24, .6), white, ang, k.L); box(k.W, (*a, z + 1.2), (.32, .32, .08), white, ang, k.L)
            for zz in (.2, .95): box(k.W, (*mid, z + zz), (hl, .03, .03), iron, ang, k.L)
            if k.detail: [box(k.W, (a[0] + (d[0] - a[0]) * s / 9, a[1] + (d[1] - a[1]) * s / 9, z + .55), (.018, .018, .4), iron, ang, k.L) for s in range(1, 9)]
    deckrail(r1 + .7, H + 1.0); low, _ = k.drum(*C, r1, H + .8, Z1, lil, 8, r8); k.belt(low, Z1 - .4, Z1, .3, white); q1 = [(C[0] + (r1 + .3) * math.cos(r8 + math.tau * j / 8), C[1] + (r1 + .3) * math.sin(r8 + math.tau * j / 8)) for j in range(8)]; k.cap(q1, Z1, metal); deckrail(r1 - .05, Z1); top, pts = k.drum(*C, r2, Z1, Z2, lil, 8, r8); k.cornice(top, Z2, white, .7)
    for j, f in enumerate(low):
        m = f[7] / 2; z = H + 5.2; k.ledge(f, -.05, .3, H + 1, Z1 - .4, .1, white); k.ledge(f, f[7] - .3, f[7] + .05, H + 1, Z1 - .4, .1, white); k.window(f, m, H + 1.15, .85, 2.0, True, (3, 2), white, deep=.09); halo(k, f, m, z, .95, 1.22, .24, (white,), 20, 0, math.tau); disc(k, f, m, z, .97, .1 if k.detail else .25, lin('#f3f0e6'), 20)
        if not k.detail: continue
        Q = at(f); l = k.near(Q(m, 0, z))
        def hand(a, r0, r1, w): ca, sa = math.sin(a), math.cos(a); v = [Q(m + ca * r + sa * s * w, .13, z + sa * r - ca * s * w) for r, s in ((r0, -1), (r1, -1), (r1, 1), (r0, 1))]; k.W.poly(v, [(0, 0)] * 4, [l(p) for p in v], dark, (*f[6], 0)); k.W.poly(v[::-1], [(0, 0)] * 4, [l(p) for p in v], dark, (*f[6], 0))
        for t in range(12): hand(math.tau * t / 12, .74, .88, .045 if t % 3 == 0 else .022)
        hand(math.tau * 8.33 / 12, -.12, .5, .05); hand(math.tau * 20 / 60, -.15, .74, .032)   # 20:20, вечір, як у грі
    for f in top: k.window(f, f[7] / 2, Z1 + .9, .85, 3.0, True, (3, 2), white, deep=.09)
    q = [(C[0] + (r2 + .5) * math.cos(r8 + math.tau * j / 8), C[1] + (r2 + .5) * math.sin(r8 + math.tau * j / 8)) for j in range(8)]; T = k.top(q); k.tris([((*q[j], Z2), (*q[(j + 1) % 8], Z2), (*C, Z2 + 3.0)) for j in range(8)], T, lin('#7a4d3d')); lathe(k.O, (*C, 0), [(.16, Z2 + 2.6), (.1, Z2 + 3.4), (.24, Z2 + 3.7), (.05, Z2 + 4.0), (.02, Z2 + 5.6)], 8, lin('#8d7a4a'), k.L, True)
    if k.detail: k.glow += [(*P(c, 1.2, 0)[:2], 3.2), (*P(c, 3.0, 0)[:2], B + fh * 2)]

KINDS = dict(council=council, kostel=kostel, chapel=chapel, clock=clock)
