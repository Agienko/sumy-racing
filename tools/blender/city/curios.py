"""Місця 31–50: малі пам'ятники, фонтани, мурали, прапор, атракціони «Казки».
Місця з OpenStreetMap, вигляд за фото (переглянуто в браузері, CREDITS.md). Постаті й мурали умовні: власні спрощені малюнки, без портретної схожості й написів."""
import math, random
from geo import lin
from parts import shade
from props import box, lathe, limb
from statues import BRONZE, Body, block, facing, person

C, S = math.cos, math.sin
# куди дивиться: градуси від сходу проти годинникової стрілки. В areas.json turn на 90 менший
FACE = dict(chekhov_bench=154, students=-100, kondratyev=-106.4, ato=150, heroes=149, suprun=140, chornobyl=0, memorial=-30, flag=-31, purse=-50, puss=176, roofcat=147, bather=-100, bag=-105, druzhba=-60, europe=-40, splashpad=-93, eiffel=-26, love=-31, wheel=-130, carousel=-130, mural_founder=-32.9, mural_kharytonenko=-122.7, mural_clocks=-34.5)
GRAN, DARK, PALE, RED = lin('#8f8c8a'), lin('#3c3b3d'), lin('#cfcac0'), lin('#8c4f43')

class Spot:
    """Місцева система: x праворуч для глядача спереду, y назустріч глядачеві, z угору, метри"""
    def __init__(s, k, b):
        k.small = True; q = b['pts'][0]; s.k, s.a, s.g = k, math.radians(FACE[b['landmark']]), k.W;   # g: куди малюємо, k.B це метал
        x, y = [p[0] for p in q], [p[1] for p in q]; s.c = ((min(x) + max(x)) / 2, (min(y) + max(y)) / 2); s.f, s.r = (C(s.a), S(s.a)), (-S(s.a), C(s.a))
    def P(s, x, y, z): return (s.c[0] + s.r[0] * x + s.f[0] * y, s.c[1] + s.r[1] * x + s.f[1] * y, z)
    def metal(s, on=True): s.g = s.k.B if on else s.k.W
    def slab(s, w, d, z0, z1, col, x=0., y=0.): return block(s.k, s.P(x, y, 0)[:2], s.a, w, z0, z1, col, d)
    def box(s, x, y, z, w, d, h, col, turn=0.): box(s.g, s.P(x, y, z), (w / 2, d / 2, h / 2), col, s.a + math.pi / 2 + turn, s.k.L)
    def rod(s, pts, r, col, n=6):
        g = s.g; i = g.k; r = r if isinstance(r, (list, tuple)) else [r] * len(pts); q = [s.P(*p) for p in pts]; limb(g, q, r, n if s.k.detail else 4, col); l = s.k.near(q[len(q) // 2]); g.l[i:] = [l(p) for p in g.p[i:]]
    def turned(s, x, y, prof, col, n=14): lathe(s.g, (*s.P(x, y, 0)[:2], 0), prof, n if s.k.detail else max(5, n // 2), col, s.k.L, True)
    def ball(s, x, y, z, r, col, sq=1., n=10):
        n = n if s.k.detail else 5; lathe(s.g, (*s.P(x, y, 0)[:2], 0), [(max(1e-5, r * C(t)), z + r * sq * S(t)) for t in (-math.pi / 2 + math.pi * i / 6 for i in range(7))], n, col, s.k.L, False)
    def prism(s, pts, y0, y1, col, side=None):
        """Опукла плита обрисом (x, z), лицем до глядача"""
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0: pts = pts[::-1]
        m = [sum(p[i] for p in pts) / len(pts) for i in (0, 1)]; l = s.k.near(s.P(m[0], y1, m[1])); W = s.k.W; side = side or shade(col, .82)
        for q in ([s.P(x, y1, z) for x, z in pts], [s.P(x, y0, z) for x, z in pts][::-1]): W.poly(q, [(0, 0)] * len(q), [l(p) for p in q], col)
        for (ax, az), (bx, bz) in zip(pts, pts[1:] + pts[:1]): q = [s.P(ax, y1, az), s.P(ax, y0, az), s.P(bx, y0, bz), s.P(bx, y1, bz)]; W.poly(q, [(0, 0)] * 4, [l(p) for p in q], side)
    def paint(s, pts, y, col):
        """Пляма фарби на стіні"""
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0: pts = pts[::-1]
        q = [s.P(x, y, z) for x, z in pts]; s.k.W.poly(q, [(0, 0)] * len(q), [s.k.L(p) for p in q], col, (*s.f, 0))
    def body(s, x, y, z, h, col, turn=0., metal=True): return Body(s.k, s.P(x, y, z), h, s.a + turn, col, metal)
    def jet(s, x, y, z, h, wide): s.k.jets.append((*s.P(x, y, z), (h, wide)))
def bar(a, b, w, e=1.):
    """Штрих завширшки w; e = наскільки кінці заходять за точки, у пів ширини"""
    d = math.dist(a, b) or 1; u = ((b[0] - a[0]) / d * w / 2, (b[1] - a[1]) / d * w / 2); return [(a[0] - u[0] * e + u[1], a[1] - u[1] * e - u[0]), (b[0] + u[0] * e + u[1], b[1] + u[1] * e - u[0]), (b[0] + u[0] * e - u[1], b[1] + u[1] * e + u[0]), (a[0] - u[0] * e - u[1], a[1] - u[1] * e + u[0])]
def ell(x, z, rx, rz, n=18, a0=0., a1=math.tau): m = n if a1 - a0 > 6.2 else n + 1; return [(x + rx * C(a0 + (a1 - a0) * i / n), z + rz * S(a0 + (a1 - a0) * i / n)) for i in range(m)]
def rough(s, w, d, z0, z1, col, seed, n=11):
    """Брила з рваним краєм"""
    R = random.Random(seed); ring = [s.P(w / 2 * C(math.tau * i / n) * r, d / 2 * S(math.tau * i / n) * r, 0)[:2] for i, r in ((i, R.uniform(.84, 1.08)) for i in range(n))]; c = s.c; o = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:] + ring[:1])); ring = ring if o > 0 else ring[::-1]
    fs = s.k.ring(ring, z0, z1, col); s.k.cap(ring, z1, shade(col, 1.08)); return fs
def seated(B, legs, arms, lean=0., cap=False, hair=1):
    """Сидяча постать: таз на .25 зросту. legs, arms: коліно й стопа, лікоть і кисть"""
    B.hull([(.23, 0, 0, .1, .09), (.36, 0, lean * .3, .1, .07), (.50, 0, lean * .7, .114, .078), (.58, 0, lean, .122, .067), (.625, 0, lean, .07, .05), (.65, 0, lean, .036, .036)]); y = lean + .008; B.limb([(0, lean, .63), (0, y, .685)], (.034, .031)); B.ball(0, y, .732, .052, 1.28); B.ball(0, y + .054, .725, .012)
    if hair: B.ball(0, y - .02, .745, .054, 1.15)
    if hair > 1: B.hull([(.662, 0, y + .06, .02, .012), (.685, 0, y + .055, .028, .02)])
    if cap: B.hull([(.76, 0, y, .056, .062), (.8, 0, y - .01, .05, .056), (.812, 0, y - .01, .02, .02)])
    for e, (kn, ft) in zip((1, -1), legs): B.limb([(e * .055, 0, .25), kn, ft], (.062, .048, .034)); B.hull([(ft[2] - .02, ft[0], ft[1] + .03, .034, .07), (ft[2] + .025, ft[0], ft[1] + .015, .03, .045)])
    for e, (el, hd) in zip((1, -1), arms): B.limb([(e * .112, lean, .585), el, hd], (.042, .034, .024)); B.ball(*hd, .027); B.ball(e * .112, lean, .588, .043)
def bust(B, z0=.66, hair=1, collar=None): B.hull([(z0, 0, 0, .085, .06), (z0 + .05, 0, 0, .125, .078), (.775, 0, 0, .13, .072), (.82, 0, 0, .075, .05), (.85, 0, 0, .037, .037)]); B.limb([(0, .004, .83), (0, .008, .885)], (.036, .033)); B.ball(0, .012, .932, .054, 1.28); B.ball(0, .068, .925, .013); hair and B.ball(0, -.012, .947, .056, 1.12); hair > 1 and B.hull([(.86, 0, .062, .022, .014), (.888, 0, .056, .032, .022)])
def flowers(s, x, y, z, w, d, n, seed):
    if s.k.detail: R = random.Random(seed); [s.ball(x + R.uniform(-w, w) / 2, y + R.uniform(-d, d) / 2, z + R.uniform(0, .08), R.uniform(.06, .1), lin(R.choice(('#c9362f', '#e8b53a', '#d9d4c8', '#3f6b34', '#c95f86'))), n=5) for _ in range(n)]

# ---------- постаті ----------
def chekhov_bench(k, b):
    """Чехов сидить на лавці, рука лежить на спинці, позаду брила"""
    s = Spot(k, b); wood, iron = lin('#6d5540'), lin('#2e2c2b'); s.slab(3.8, 2.6, -2, .06, PALE); R = random.Random(3)
    s.box(0, -.95, .75, 2.1, .5, 1.5, lin('#b9b3a6'), .06); s.box(.25, -1.0, 1.62, 1.3, .42, .36, lin('#aaa498'), -.05); s.box(-.95, -.9, .4, .6, .6, .8, lin('#a39d91'), .3)
    for y, z in ((.02, .47), (.17, .47), (.32, .47), (-.14, .66), (-.18, .83), (-.22, 1.0)): s.box(0, y - .1, z, 2.5, .11 if z < .5 else .04, .04 if z < .5 else .12, wood)
    for x in (-1.15, 1.15): s.rod([(x, .25, .06), (x, .2, .45), (x, -.22, .45), (x, -.34, 1.06)], .035, iron); s.rod([(x, -.22, .45), (x, -.32, .06)], .035, iron)
    B = s.body(.1, .02, .0, 1.92, BRONZE); seated(B, (((.07, .25, .29), (-.06, .37, .2)), ((-.07, .24, .27), (-.07, .26, .025))), (((.2, -.07, .56), (.34, -.09, .545)), ((-.15, .06, .45), (-.03, .17, .33))), -.03, hair=2)

def students(k, b):
    """Двоє студентів лежать на траві над книжкою"""
    s = Spot(k, b); s.slab(3.9, 2.2, -2, .16, lin('#8b8a80')); s.slab(3.6, 1.9, .1, .2, lin('#4d6537'))
    for e, y in ((1, .18), (-1, -.12)):
        B = Body(k, s.P(0, y, .2), 1.8, s.a, BRONZE); L = lambda pts, r: B.limb([(e * x, yy, z) for x, yy, z in pts], r)
        L([(.52, 0, .075), (.36, 0, .1), (.22, 0, .17), (.15, 0, .2)], (.085, .085, .1, .06)); L([(.15, 0, .2), (.1, 0, .25)], (.035, .032)); B.ball(e * .075, 0, .285, .054, 1.2); B.ball(e * .095, 0, .3, .055, 1.1)
        for w in (-1, 1): L([(.2, w * .09, .17), (.16, w * .12, .03), (.05, w * .05, .06)], (.036, .03, .022))
        L([(.52, .04, .07), (.78, .05, .045), (.92, .05, .2)], (.062, .045, .03)); L([(.52, -.04, .07), (.8, -.05, .045), (1.0, -.05, .06)], (.062, .045, .03))
    s.box(0, .05, .24, .42, .3, .05, lin('#d8d2c2'))

def kondratyev(k, b):
    """Напівпостать засновника міста на стіні дзвіниці"""
    s = Spot(k, b); s.slab(1.15, .16, 1.0, 3.5, lin('#e9ebe4'), 0, -.2); s.metal(); s.box(0, -.02, 1.25, .8, .36, .3, BRONZE); B = s.body(0, .02, 1.38 - .5 * 2.0, 2.0, BRONZE)
    B.hull([(.5, 0, 0, .125, .075), (.60, 0, 0, .12, .078), (.70, 0, 0, .13, .08), (.78, 0, 0, .13, .068), (.825, 0, 0, .075, .05), (.85, 0, 0, .037, .037)]); bust(B, .7, 2)
    for e, el, hd in ((1, (.17, .03, .63), (.03, .1, .69)), (-1, (-.17, .03, .62), (-.04, .1, .57))): B.limb([(e * .12, 0, .785), el, hd], (.045, .038, .026)); B.ball(*hd, .03)
    B.hull([(.565, 0, 0, .13, .085), (.6, 0, 0, .13, .087)], shade(BRONZE, .75))   # пояс

def ato(k, b):
    """Воїн сидить на ящиках, автомат стволом угору"""
    s = Spot(k, b); s.slab(3.4, 3.0, -2, .14, PALE); s.slab(1.9, 1.7, .1, 1.15, GRAN); s.slab(2.05, 1.85, 1.1, 1.24, shade(GRAN, .8)); s.metal(); s.box(.05, -.25, 1.5, 1.2, .62, .52, shade(BRONZE, .8)); s.box(.1, -.2, 1.79, .95, .55, .08, shade(BRONZE, .9))
    B = s.body(0, -.18, 1.24, 2.25, BRONZE); seated(B, (((.1, .25, .28), (.12, .24, .03)), ((-.09, .22, .27), (-.12, .3, .03))), (((.17, .06, .43), (.05, .2, .46)), ((-.17, .08, .42), (-.05, .21, .37))), .03, hair=1)
    B.limb([(-.02, .24, .22), (.03, .2, .52), (.07, .16, .8)], (.02, .022, .009), shade(BRONZE, .6)); B.limb([(0, .22, .38), (.03, .3, .3)], (.018, .014), shade(BRONZE, .6)); s.metal(False); flowers(s, 0, 1.1, .2, 1.5, .4, 14, 5)

def heroes(k, b):
    """Алея Слави: ряд стендів у білих рамах"""
    s = Spot(k, b); s.slab(13.6, 1.3, -2, .3, PALE); frame, face, ph = lin('#e8e6df'), lin('#7d2a2a'), lin('#4b4a4c')
    for i in range(6):
        x = -5.5 + 2.2 * i
        for e in (-.85, .85): s.box(x + e, 0, 1.0, .09, .12, 1.65, frame)
        s.box(x, 0, 1.3, 1.78, .09, 1.15, frame); s.box(x, .03, 1.3, 1.62, .09, 1.0, face)
        if k.detail: [s.box(x - .52 + .52 * j, .075, 1.42, .36, .02, .5, ph) for j in range(3)]; [s.box(x - .52 + .52 * j, .075, 1.02, .4, .02, .05, frame) for j in range(3)]

def suprun(k, b):
    """Бронзове погруддя льотчика на круглій колоні з рельєфами"""
    s = Spot(k, b); k.small = False; bro = shade(BRONZE, 1.75); s.slab(3.0, 3.0, -2, .2, GRAN); s.slab(2.1, 2.1, .1, .42, shade(GRAN, .85)); fs, p = k.drum(*s.c, .62, .4, .62, DARK, 14); k.cap(p, .62, DARK); fs, p = k.drum(*s.c, .44, .6, 2.7, shade(bro, .7), 14); lathe(k.B, (*s.c, 0), [(.47, .6), (.47, 2.76)], 14 if k.detail else 7, bro, k.L, True)
    s.metal()
    for z in (.95, 1.62, 2.3): s.turned(0, 0, [(.48, z), (.53, z + .04), (.48, z + .08)], shade(bro, .85))
    if k.detail: R = random.Random(8); [s.ball(.45 * C(t), .45 * S(t), z, .13, shade(bro, R.uniform(.85, 1.15)), 1.5, 7) for z in (1.3, 1.98) for t in (math.tau * i / 9 for i in range(9))]
    s.turned(0, 0, [(.47, 2.75), (.36, 2.95), (.4, 3.05)], bro); bust(s.body(0, 0, 3.0 - .66 * 4.4, 4.4, bro), hair=1)

def chornobyl(k, b):
    """Дві чорні стели, між ними проріз-хрест"""
    s = Spot(k, b); line = lin('#8d8d90'); s.slab(5.4, 5.0, -2, .18, RED); s.slab(4.9, 4.5, .1, .42, shade(RED, 1.12)); s.slab(3.0, 2.2, .4, .74, DARK, 0, -.3); s.slab(2.2, .5, .7, 1.05, shade(DARK, .85), 0, .15)
    s.prism([(-1.0, .7), (-.08, .7), (-.08, 2.9), (-.45, 2.9), (-.45, 3.2), (-1.0, 3.2)][:3] + [(-1.0, 2.9)], -.75, -.2, DARK); s.prism([(-1.0, 2.9), (-.5, 2.9), (-.5, 3.2), (-1.0, 3.2)], -.75, -.2, DARK); s.prism([(-1.0, 3.2), (-.08, 3.2), (-.08, 3.5), (-1.0, 3.5)], -.75, -.2, DARK)
    s.prism([(.08, .7), (1.0, .7), (1.0, 4.1), (.08, 4.0)], -.75, -.12, DARK); s.prism([(1.0, .7), (1.22, .7), (1.18, 2.4), (1.24, 3.9), (1.0, 4.1)], -.72, -.16, lin('#6f6c6a'))
    if k.detail:
        for x, y in ((-.54, -.185), (.54, -.105)):
            for i in range(7):   # вишивка ромбами
                z = 1.35 + .26 * i
                for a, c in (((x - .22, z), (x, z + .13)), ((x, z + .13), (x + .22, z)), ((x - .22, z), (x, z - .13)), ((x, z - .13), (x + .22, z))): s.paint(bar(a, c, .035), y, line)
    flowers(s, 0, .75, .8, 1.5, .4, 22, 2)

def memorial(k, b):
    """Стела й дві плити, перед ними квіти"""
    s = Spot(k, b); s.slab(8, 5, -2, .16, PALE); s.slab(7, 3.6, .1, .34, GRAN, 0, -.4); s.slab(1.5, .7, .3, 5.4, DARK, 0, -1.2); s.slab(1.7, .9, .3, .75, GRAN, 0, -1.2)
    for e in (-1, 1): s.slab(2.3, .4, .3, 1.75, DARK, e * 2.1, -1.2); s.slab(2.5, .55, .3, .5, GRAN, e * 2.1, -1.2); k.detail and [s.box(e * 2.1, -.99, .75 + .16 * i, 1.8 - .25 * (i % 2), .02, .05, lin('#a59c84')) for i in range(6)]
    s.prism(bar((0, 3.6), (0, 4.9), .16), -.86, -.82, lin('#c8a24a')); s.prism(bar((-.36, 4.45), (.36, 4.45), .16), -.86, -.82, lin('#c8a24a')); s.slab(1.6, .9, .3, .55, RED, 0, .3); flowers(s, 0, .3, .62, 1.4, .7, 26, 3)

def flag(k, b):
    """Найбільший прапор області на щоглі біля «Садка»"""
    s = Spot(k, b); steel = lin('#d5d8da'); fs, p = k.drum(*s.c, .95, -2, .5, GRAN, 12); k.cap(p, .5, GRAN); H = 27.; s.turned(0, 0, [(.24, .4), (.2, 9), (.15, 18), (.08, H)], steel, 10); s.ball(0, 0, H + .1, .18, lin('#d8b04a')); w, h = 7.2, 4.8
    k.flags.append((*s.c, H - .5 - h, w, h, 0))   # саме полотнище малює гра (src/render/pixi/flag.ts): воно майорить

def purse(k, b):
    """Туго напханий гаманець на камені, з-під застібки видно монети"""
    s = Spot(k, b); gold, skin = lin('#d9a93c'), lin('#a97f4c'); rough(s, 1.9, 1.5, -2, .55, GRAN, 6); B = s.body(0, 0, .5, 1.0, skin)
    B.hull([(.0, 0, 0, .3, .2), (.12, 0, 0, .58, .36), (.32, 0, 0, .68, .42), (.55, 0, 0, .6, .36), (.74, 0, 0, .42, .2), (.8, 0, 0, .4, .12)]); B.hull([(.78, 0, 0, .47, .13), (.86, 0, 0, .46, .12), (.9, 0, 0, .38, .08)], gold)
    B.col = gold; B.ball(-.05, 0, .97, .09); B.ball(.07, 0, .97, .09)
    for i in range(7 if k.detail else 0): t = -1.2 + .4 * i; s.turned(.75 * S(t), .55 + .12 * C(t), [(.1, .5 + .04 * (i % 3)), (.1, .56 + .04 * (i % 3))], gold, 10)

def puss(k, b):
    """Кіт у чоботях на обкладеній плиткою тумбі, вхід у «Казку»"""
    s = Spot(k, b); fur, vest, cape, boot, hat, teal = lin('#8d8a84'), lin('#2f5b43'), lin('#a8282c'), lin('#5d3a26'), lin('#c9b183'), lin('#4fa3a0'); tile = (lin('#7a4a35'), lin('#a07b5c'))
    for i in range(5): fs, p = k.drum(*s.c, 1.45, -1 if i == 0 else .42 * i, .42 * (i + 1), tile[i % 2], 18 if k.detail else 9)
    k.cap(p, 2.1, tile[0]); s.slab(1.9, 1.7, 2.05, 2.5, teal); h = 3.7; B = person(k, s.P(0, 0, 2.5), h, s.a, fur, metal=False, coat=.44, right=((.17, .03, .7), (.10, .07, .93)), left=((.17, .02, .62), (.11, .07, .50)))
    B.hull([(.45, 0, 0, .12, .085), (.56, 0, 0, .108, .08), (.70, 0, .004, .122, .088), (.79, 0, 0, .125, .075)], vest, False); B.hull([(.53, 0, 0, .118, .088), (.57, 0, 0, .116, .088)], boot, False)
    for x, y in ((-.05, .02), (.055, .0)): B.hull([(.0, x, y + .025, .044, .085), (.05, x, y + .01, .042, .06), (.1, x, y, .045, .05), (.27, x, y * .7, .06, .062), (.3, x, y * .7, .064, .066)], boot)
    B.hull([(.18, 0, -.09, .17, .03), (.5, 0, -.08, .15, .03), (.80, 0, -.05, .11, .03)], cape)
    for e in (-1, 1): B.limb([(e * .035, .0, .98), (e * .05, -.005, 1.045)], (.024, .004)); B.limb([(e * .01, .065, .915), (e * .09, .06, .925)], (.004, .003), lin('#e5e2da'))
    B.ball(0, .065, .915, .026); B.hull([(.985, 0, .0, .14, .13), (.993, 0, .0, .135, .125), (.996, 0, 0, .062, .062), (1.045, 0, 0, .052, .052)], hat); B.limb([(.05, 0, 1.0), (.1, -.05, 1.09), (.13, -.13, 1.1)], (.012, .016, .005), cape); B.limb([(0, -.08, .47), (-.13, -.16, .3), (-.17, -.16, .14)], (.022, .024, .014))

def roofcat(k, b):
    """Бронзовий кіт крадеться цегляним димарем на даху десятиповерхівки"""
    s = Spot(k, b); brick, tin = lin('#8c5a43'), lin('#5f6467'); s.slab(2.5, 1.3, 31, 35.4, brick); fs = s.slab(2.9, 1.7, 35.3, 35.5, tin); B = s.body(0, 0, 35.5, 1.0, shade(BRONZE, 1.1), math.pi / 2); L = lambda p, r: B.limb(p, r)
    L([(0, -.72, .78), (0, -.35, .86), (0, .2, .8), (0, .62, .88)], (.16, .25, .24, .2)); L([(0, .6, .9), (0, .85, 1.08)], (.16, .12)); B.ball(0, .98, 1.16, .2, .95); B.ball(0, 1.15, 1.1, .09); L([(0, -.7, .85), (0, -1.05, 1.1), (0, -1.1, 1.6), (0, -.95, 1.95)], (.08, .075, .065, .03))
    for e in (-1, 1): L([(e * .1, .95, 1.3), (e * .13, .93, 1.46)], (.07, .01))
    for x, p in ((-.11, ((.55, .7), (.62, .35), (.85, .04))), (.11, ((.5, .7), (.42, .35), (.35, .04))), (-.12, ((-.62, .7), (-.72, .38), (-.5, .04))), (.12, ((-.6, .7), (-.85, .38), (-1.0, .04)))): L([(x, y, z) for y, z in p], (.12, .07, .055))

# ---------- фонтани ----------
def bather(k, b):
    """«Купальниця»: дівчина на камені в прямокутному басейні"""
    s = Spot(k, b); ring = [tuple(p) for p in b['pts'][0]]; rim, blue, rock = lin('#8b7a68'), lin('#31518c'), lin('#7c7f68'); c = s.c; q = [(c[0] + (p[0] - c[0]) * .88, c[1] + (p[1] - c[1]) * .88) for p in ring]; k.ring(ring, -2, .6, rim)
    for i in range(len(ring)):
        j = (i + 1) % len(ring); l = k.near((*ring[i], .5)); v = [(*ring[i], .6), (*ring[j], .6), (*q[j], .6), (*q[i], .6)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], shade(rim, 1.15), (0, 0, 1)); v = [(*q[j], .2), (*q[i], .2), (*q[i], .6), (*q[j], .6)]; k.W.poly(v, [(0, 0)] * 4, [l(e) for e in v], blue)
    T = k.top(ring); t3 = [tuple((*q[i], .42) for i in t) for t in k.tess([[(*p, 0) for p in q]])]; k.proxy.append((t3, T.r, T.box))
    for t in t3:
        if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0: t = t[::-1]
        k.P.poly(list(t), [(e[0] / 8, e[1] / 8) for e in t], [T(e) for e in t], (1, 1, 1), (0, 0, 1))
    for x, y, z, r in ((0, 0, .5, .75), (.5, .2, .4, .5), (-.45, -.2, .45, .55), (0, -.1, .85, .5)): s.ball(x, y, z, r, rock, .75, 9)
    B = s.body(0, .1, .82, 1.75, shade(BRONZE, 1.15)); seated(B, (((.08, .25, .29), (.05, .2, .04)), ((-.06, .27, .3), (-.1, .27, .05))), (((.15, -.05, .43), (.12, -.1, .27)), ((-.15, .04, .52), (-.08, .09, .68))), .0); B.hull([(.60, 0, -.05, .05, .03), (.72, 0, -.03, .06, .05), (.79, 0, -.015, .045, .045)])
    for x, y, h in ((-1.5, .3, 1.7), (1.5, .3, 1.7), (0, -1.7, 2.1)): s.jet(x, y, .42, h, .45)

def druzhba(k, b):
    """Знак «Дружба» посеред круглого басейну"""
    s = Spot(k, b); steel, disc = lin('#777d80'), lin('#4d5356'); fs, p = k.drum(*s.c, 1.5, -2, .7, GRAN, 16); k.cap(p, .7, GRAN); s.turned(0, 0, [(.7, .7), (.3, 1.1), (.18, 1.4), (.16, 5.2)], steel); n = 18 if k.detail else 9
    for z, r in ((3.0, 1.05), (3.5, .75)): s.turned(0, 0, [(.1, z), (r, z + .06), (r, z + .18), (.1, z + .24)], disc)
    o = [(1.0 * C(math.tau * i / n), 6.0 + 1.0 * S(math.tau * i / n)) for i in range(n)]
    for e, f in zip(o, o[1:] + o[:1]): s.prism(bar(e, f, .22, .2), -.1, .1, steel)
    for t in (.6, 2.7, 4.71): s.prism(bar((0, 6.0), (.95 * C(t), 6.0 + .95 * S(t)), .2), -.08, .08, disc)
    for i in range(8): t = math.tau * i / 8; s.jet(6.5 * C(t), 6.5 * S(t), .1, 3.0, .7)

def europe(k, b):
    """Чаша на ніжці посеред басейну"""
    s = Spot(k, b); st = lin('#c9c1b0'); fs, p = k.drum(*s.c, 1.3, -2, .55, st, 14); k.cap(p, .55, st); s.turned(0, 0, [(.75, .5), (.32, .85), (.3, 1.5), (.5, 1.75), (1.7, 2.1), (1.75, 2.25), (1.55, 2.25), (.5, 2.0)], st, 18); s.turned(0, 0, [(.2, 2.0), (.14, 2.8), (.55, 3.0), (.58, 3.08), (.1, 3.0)], st); s.jet(0, 0, 3.05, 1.6, .5)
    for i in range(6): t = math.tau * i / 6; s.jet(6 * C(t), 7.5 * S(t), .1, 2.5, .6)

def splashpad(k, b):
    """Контактний фонтан: струмені б'ють просто з решіток"""
    s = Spot(k, b); fs, p = k.drum(*s.c, 1.1, -2, .14, lin('#7a7d80'), 16); k.cap(p, .14, lin('#8f9396')); s.jet(0, 0, .15, 2.6, .5)
    for i in range(6): t = math.tau * i / 6; s.jet(2.4 * C(t), 2.4 * S(t), .1, 1.5, .35)

def bag(k, b):
    """Фонтан «Сумка»: арка з білого каменю, на валку висить сумка"""
    s = Spot(k, b); k.small = False; R = random.Random(9); st = lin('#ddd8cb'); s.slab(3.4, 2.6, -2, .1, GRAN)
    for e in (-1, 1): fs = s.slab(.74, .62, .05, 2.7, shade(st, .82), e * 1.13, 0)
    if k.detail:
        for e in (-1, 1): [s.box(e * 1.13 + R.uniform(-.05, .05), R.uniform(-.04, .04), .22 + .27 * i, R.uniform(.78, .95), R.uniform(.66, .84), .25, shade(st, R.uniform(.88, 1.08)), R.uniform(-.08, .08)) for i in range(10)]
    n = 11 if k.detail else 6
    for i in range(n):
        t0, t1 = math.pi * i / n, math.pi * (i + 1) / n; r0, r1 = .76, 1.52 + R.uniform(-.06, .08); s.prism([(r * C(t), 2.7 + r * S(t)) for r, t in ((r0, t0), (r1, t0), (r1, t1), (r0, t1))], -.36 - R.uniform(0, .06), .36 + R.uniform(0, .06), shade(st, R.uniform(.88, 1.06)))
    for i in range(9): t = math.pi * i / 8; s.box(.95 * C(t), .55 + .75 * S(t), .42, .42, .32, .66, shade(st, R.uniform(.75, .95)), t + math.pi / 2)   # криничка
    s.rod([(-.95, 0, 2.75), (.95, 0, 2.75)], .1, lin('#4a3728'), 8); blk = lin('#3a322c'); B = s.body(0, 0, 1.35, 1.0, blk, metal=False); B.hull([(0, 0, 0, .2, .11), (.08, 0, 0, .27, .15), (.35, 0, 0, .25, .14), (.55, 0, 0, .17, .08), (.6, 0, 0, .15, .06)]); B.hull([(.3, 0, .03, .26, .13), (.56, 0, .01, .18, .09)], shade(blk, 1.4))
    for e in (-1, 1): s.rod([(e * .15, 0, 1.9), (e * .1, 0, 2.4), (0, 0, 2.7)], .022, blk)

# ---------- вежа, напис, атракціони ----------
def eiffel(k, b):
    """Зменшена Ейфелева вежа у дворі"""
    s = Spot(k, b); s.slab(2.9, 2.9, -2, .2, GRAN); col = lin('#7b5f45'); R = lambda z: 1.12 * math.exp(-z * .52) + .035; zs = [0, .5, 1.0, 1.55, 2.2, 3.0, 4.0, 5.2, 6.6]; o = .2
    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): s.rod([(x * R(z), y * R(z), z + o) for z in zs], [.075, .07, .065, .06, .05, .045, .04, .035, .025], col, 5)
    for z, w in ((1.55, .14), (3.0, .1), (5.9, .1)): s.box(0, 0, z + o, 2 * R(z) + w * 2, 2 * R(z) + w * 2, .09, shade(col, .85))
    s.rod([(0, 0, 5.2), (0, 0, 7.6)], (.05, .015), col)
    if k.detail:
        for z0, z1 in zip(zs, zs[1:]):
            for (ax, ay), (bx, by) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                if z0 >= 1.55: s.rod([(ax * R(z0), ay * R(z0), z0 + o), (bx * R(z1), by * R(z1), z1 + o)], .018, col, 3); s.rod([(bx * R(z0), by * R(z0), z0 + o), (ax * R(z1), ay * R(z1), z1 + o)], .018, col, 3)
        for e in (-1, 1):   # арки між ногами
            for sw in (0, 1): pts = [(.92 * C(t), e * (R(.9) + .02), .25 + 1.15 * S(t) + o) for t in (math.pi * i / 10 for i in range(11))]; s.rod([(y, x, z) for x, y, z in pts] if sw else pts, .035, col, 4)

def love(k, b):
    """Напис «I ♥ SUMY» біля «Садка»: літери з обсягом, серце червоним контуром"""
    s = Spot(k, b); white, red = lin('#eeeeea'), lin('#c4262b'); s.slab(9.6, 1.3, -2, .18, lin('#8a5a4c')); h, w, z0 = 1.75, .34, .16
    G = {'I': (0, [((0, 0), (0, 1))]), 'S': (.9, [((.9, .78), (.72, 1)), ((.72, 1), (.18, 1)), ((.18, 1), (0, .8)), ((0, .8), (.12, .58)), ((.12, .58), (.78, .42)), ((.78, .42), (.9, .2)), ((.9, .2), (.72, 0)), ((.72, 0), (.18, 0)), ((.18, 0), (0, .2))]), 'U': (.95, [((0, 1), (0, .2)), ((0, .2), (.2, 0)), ((.2, 0), (.75, 0)), ((.75, 0), (.95, .2)), ((.95, .2), (.95, 1))]), 'M': (1.25, [((0, 0), (0, 1)), ((0, 1), (.62, .3)), ((.62, .3), (1.25, 1)), ((1.25, 1), (1.25, 0))]), 'Y': (1.1, [((0, 1), (.55, .5)), ((1.1, 1), (.55, .5)), ((.55, .5), (.55, 0))])}
    x = -4.55
    for c in 'I♥SUMY':
        if c == '♥':
            m = x + 1.12; H = [(m + 1.02 * (16 * S(t) ** 3) / 16, z0 + 1.35 + 1.02 * (13 * C(t) - 5 * C(2 * t) - 2 * C(3 * t) - C(4 * t)) / 16) for t in (math.tau * i / (26 if k.detail else 12) for i in range(26 if k.detail else 12))]; q = .22
            H = [(m + (p[0] - m) * C(q) - (p[1] - z0 - 1.3) * S(q), z0 + 1.3 + (p[0] - m) * S(q) + (p[1] - z0 - 1.3) * C(q)) for p in H]
            for a, e in zip(H, H[1:] + H[:1]): s.prism(bar(a, e, .24, .15), -.1, .32, red)
            x += 2.5; continue
        wd, st = G[c]
        for i, (a, e) in enumerate(st): P = lambda p: (x + p[0] + w / 2, z0 + w / 2 + p[1] * (h - w)); s.prism(bar(P(a), P(e), w, .4 if c != 'I' else 1), -.2 + .004 * i, .2 + .004 * i, white, lin('#c9c9c6'))
        x += wd + w + .17

def fence(s, r, col):
    n = 14 if s.k.detail else 6
    for i in range(n):
        a, b = math.tau * i / n, math.tau * (i + 1) / n; p, q = (r * C(a), r * S(a)), (r * C(b), r * S(b))
        if i == 0: continue   # вхід
        for z in (.45, .85): s.rod([(*p, z), (*q, z)], .025, col, 4)
        s.rod([(*p, 0), (*p, .9)], .03, col, 4)
def wheel(k, b):
    """Дитяче колесо огляду"""
    s = Spot(k, b); fs, p = k.drum(*s.c, 3.4, -2, .12, lin('#8f8b84'), 16); k.cap(p, .12, lin('#9b978f')); yel, red, blue = lin('#e2b332'), lin('#b8322c'), lin('#3567a8'); hz, r, n = 3.7, 2.55, 8
    for y in (-.55, .55): [s.rod([(e * 1.3, y * 1.5, .1), (0, y, hz)], .07, blue) for e in (-1, 1)]
    s.rod([(0, -.7, hz), (0, .7, hz)], .12, red, 8)
    for y in (-.38, .38):
        for i in range(n):
            a, c = math.tau * (i + .3) / n, math.tau * (i + 1.3) / n; p = (r * C(a), y, hz + r * S(a)); s.rod([(0, y, hz), p], .045, yel if i % 2 else red); s.rod([p, (r * C(c), y, hz + r * S(c))], .03, yel, 4)
    for i in range(n):
        a = math.tau * (i + .3) / n; x, z = r * C(a), hz + r * S(a); col = (red, yel, blue)[i % 3]; s.rod([(x, -.38, z), (x, .38, z)], .03, yel, 4); s.box(x, 0, z - .62, .72, .6, .3, col); s.box(x - .3, 0, z - .38, .08, .6, .3, col); s.rod([(x, -.3, z), (x, -.3, z - .5)], .02, yel, 4); s.rod([(x, .3, z), (x, .3, z - .5)], .02, yel, 4)
    fence(s, 3.25, blue)
def carousel(k, b):
    """Карусель під смугастим дахом"""
    s = Spot(k, b); fs, p = k.drum(*s.c, 3.0, -2, .32, lin('#9c4038'), 20 if k.detail else 10); k.cap(p, .32, lin('#a98c62')); cols = (lin('#c43a33'), lin('#ece5d2')); n = 16 if k.detail else 8; z0, z1, r = 3.2, 4.7, 3.2; s.turned(0, 0, [(.45, .3), (.35, z0)], cols[1])
    for i in range(n):
        a, c = math.tau * i / n, math.tau * (i + 1) / n; A, B, T = s.P(r * C(a), r * S(a), z0), s.P(r * C(c), r * S(c), z0), s.P(0, 0, z1); l = k.near(A); col = cols[i % 2]; k.W.poly([A, B, T], [(0, 0)] * 3, [l(A)] * 3, col); k.W.poly([T, B, A], [(0, 0)] * 3, [l(A)] * 3, shade(col, .6)); q = [(*A[:2], z0 - .35), (*B[:2], z0 - .35), B, A]; k.W.poly(q, [(0, 0)] * 4, [l(A)] * 4, cols[1 - i % 2]); k.W.poly(q[::-1], [(0, 0)] * 4, [l(A)] * 4, shade(cols[1 - i % 2], .6))
    s.ball(0, 0, z1 + .1, .2, lin('#d8b04a')); R = random.Random(4)
    for i in range(8):
        t = math.tau * i / 8; x, y = 2.2 * C(t), 2.2 * S(t); up = .25 * (i % 2); col = lin(('#e8e2d2', '#6a4a34', '#3f3a38', '#c79a4c')[i % 4]); s.rod([(x, y, .3), (x, y, z0)], .03, lin('#d8b04a'), 5); B = Body(k, s.P(x, y, .75 + up), 1.0, s.a + t + math.pi, col, False)
        B.limb([(0, -.4, .3), (0, 0, .28), (0, .35, .34)], (.14, .17, .15)); B.limb([(0, .32, .4), (0, .5, .68), (0, .7, .6)], (.12, .08, .05)); B.limb([(0, -.45, .35), (0, -.62, .1)], (.05, .02))
        for ex, ey, q in ((-.09, .3, .15), (.09, .3, .28), (-.09, -.33, -.2), (.09, -.33, -.05)): B.limb([(ex, ey, .25), (ex, ey + q, .05), (ex, ey + q * .8, -.15)], (.06, .035, .025))

# ---------- мурали: власні спрощені композиції ----------
def wallpaint(k, b, w, z0, z1, col):
    s = Spot(k, b); s.slab(w, .24, z0, z1, col); return s, lambda pts, layer, c: s.paint(pts, .12 + .035 * layer, c)
def mural_founder(k, b):
    """«Перший сумчанин»: козацький полковник на тлі міста, фарба вицвіла"""
    w, z0, z1 = 7.2, 5.2, 16.4; s, p = wallpaint(k, b, w, z0, z1, lin('#b7bcc0')); H = z1 - z0; mist, far, coat, sash, skin, hair, sh = lin('#cdd3d6'), lin('#8fa0ab'), lin('#5a4650'), lin('#9c4a3f'), lin('#cfa88a'), lin('#4a3a33'), lin('#473740')
    for i in range(5): t = z0 + H * (.42 + .11 * i); p(ell((-1.4, 1.5, -.6, 1.9, -1.8)[i], t, 1.6, .5), 1, mist)
    for x, h, r in ((-2.7, .40, .42), (-1.9, .47, .5), (2.1, .44, .5), (2.9, .37, .4)): zz = z0 + H * h; p([(x - r, z0 + .5), (x + r, z0 + .5), (x + r, zz), (x - r, zz)], 2, far); p(ell(x, zz, r * 1.15, r * 1.3, 14, 0, math.pi), 2, far); p([(x - .06, zz + r), (x + .06, zz + r), (x, zz + r * 2.3)], 2, far)
    p([(-1.75, z0 + .4), (1.75, z0 + .4), (1.35, z0 + 4.0), (1.5, z0 + 7.0), (.6, z0 + 7.7), (-.6, z0 + 7.7), (-1.5, z0 + 7.0), (-1.35, z0 + 4.0)][:2] + [(1.4, z0 + 4), (1.55, z0 + 6.9), (.6, z0 + 7.7), (-.6, z0 + 7.7), (-1.55, z0 + 6.9), (-1.4, z0 + 4)][0:6], 3, coat)
    for e in (-1, 1): p(bar((e * 1.45, z0 + 6.8), (e * 2.35, z0 + 4.9), .75), 3, sh); p(bar((e * 2.3, z0 + 4.95), (e * .95, z0 + 4.0), .62), 4, coat); p(ell(e * .8, z0 + 3.95, .36, .28, 12), 5, skin)
    p([(-1.42, z0 + 3.5), (1.42, z0 + 3.5), (1.4, z0 + 4.15), (-1.4, z0 + 4.15)], 4, sash); p([(-.4, z0 + 7.6), (.4, z0 + 7.6), (.12, z0 + 4.2), (-.12, z0 + 4.2)], 4, sh); p([(-.33, z0 + 7.3), (.33, z0 + 7.3), (.33, z0 + 8.1), (-.33, z0 + 8.1)], 5, shade(skin, .8))
    p(ell(0, z0 + 8.85, .78, 1.02), 5, skin); p(ell(0, z0 + 9.45, .82, .62, 14, 0, math.pi), 6, hair); p([(0, z0 + 7.9), (.62, z0 + 8.3), (.76, z0 + 8.9), (.6, z0 + 9.45), (.2, z0 + 9.45)], 6, shade(skin, .82))
    for e in (-1, 1): p(bar((e * .03, z0 + 8.45), (e * .48, z0 + 8.28), .15), 7, hair); p(ell(e * .3, z0 + 9.05, .12, .07, 8), 7, hair); p(bar((e * .16, z0 + 9.24), (e * .46, z0 + 9.26), .08), 7, hair)
def mural_kharytonenko(k, b):
    """Іван Харитоненко: портрет по груди в золотому колі"""
    w, z0, z1 = 7.0, 7.0, 18.0; s, p = wallpaint(k, b, w, z0, z1, lin('#2f6a73')); m = z0 + 6.2; gold, coat, skin, grey, wh = lin('#d9a441'), lin('#262a3a'), lin('#d8ad8c'), lin('#b9b4ab'), lin('#efeadd')
    p(ell(0, m + .4, 3.15, 3.15, 28), 1, gold); p(ell(0, m + .4, 2.85, 2.85, 28), 2, lin('#e8cf93'))
    for i in range(7): x = -3 + i; p(bar((x, z0 + .2), (x - .25, z0 + 1.9), .14), 1, lin('#5c8a4a')); p(ell(x - .3, z0 + 2.0, .28, .55, 10), 2, lin('#6fa157')) 
    p([(-2.7, z0 + .9), (2.7, z0 + .9), (2.45, m - 1.9), (1.0, m - .95), (-1.0, m - .95), (-2.45, m - 1.9)], 3, coat); p([(-.55, m - .95), (.55, m - .95), (0, z0 + 1.7)], 4, wh); p([(-.85, m - .95), (-.5, m - .85), (-.02, z0 + 1.5), (-.6, m - 2.4)], 5, shade(coat, 1.7)); p([(.85, m - .95), (.5, m - .85), (.02, z0 + 1.5), (.6, m - 2.4)], 5, shade(coat, 1.7))
    for e in (-1, 1): p([(0, m - 1.12), (e * .5, m - .9), (e * .5, m - 1.36)], 6, lin('#17181d')); p(ell(e * 1.0, m + .55, .26, .55, 12), 4, grey)
    p([(-.45, m - 1.0), (.45, m - 1.0), (.45, m - .2), (-.45, m - .2)], 4, shade(skin, .8)); p(ell(0, m + .75, 1.02, 1.4, 22), 5, skin); p([(.1, m - .55), (.75, m - .15), (1.0, m + .7), (.75, m + 1.6), (.3, m + 1.7)], 6, shade(skin, .85))
    for e in (-1, 1): p(ell(e * .4, m + .82, .17, .08, 10), 7, lin('#3a2f2a')); p(bar((e * .2, m + 1.08), (e * .62, m + 1.1), .1), 7, grey)
    p([(-.14, m + .3), (.16, m + .3), (.05, m + .85), (-.04, m + .85)], 7, shade(skin, .72)); p(bar((-.3, m - .02), (.3, m - .02), .1), 7, lin('#9a5a4c'))
def mural_clocks(k, b):
    """«Постійність пам'яті»: м'які годинники на березі, вільний відгук на Далі"""
    w, z0, z1 = 9.4, 1.5, 7.1; s, p = wallpaint(k, b, w, z0, z1, lin('#8fb7c9')); H, X = z1 - z0, w / 2; sand, brown, dial, rim, ink = lin('#b98d56'), lin('#6d4a31'), lin('#d3e0e2'), lin('#c79b3b'), lin('#2a2626')
    for i, c in enumerate(('#e7c98a', '#dcd0a6', '#b7cbc4')): z = z0 + H * (.44 + .1 * i); p([(-X, z), (X, z), (X, z + H * .1), (-X, z + H * .1)], 1, lin(c))
    p([(-X, z0), (X, z0), (X, z0 + H * .44), (-X, z0 + H * .44)], 1, sand); p([(X * .35, z0 + H * .44), (X, z0 + H * .40), (X, z0 + H * .72), (X * .8, z0 + H * .66), (X * .55, z0 + H * .54)], 2, lin('#c08f4d')); p([(-X, z0), (-X * .28, z0), (-X * .28, z0 + H * .3), (-X, z0 + H * .38)], 2, brown); p([(-X, z0 + H * .38), (-X * .28, z0 + H * .3), (-X * .2, z0 + H * .36), (-X, z0 + H * .46)], 2, shade(brown, 1.5))
    p(bar((-X * .72, z0 + H * .4), (-X * .66, z0 + H * .9), .22), 3, lin('#54443a')); p(bar((-X * .67, z0 + H * .82), (-X * .22, z0 + H * .78), .16), 3, lin('#54443a')); p(ell(X * .25, z0 + H * .17, X * .3, H * .1, 16), 3, lin('#d9c5a4'))
    def clock(cx, cz, rx, rz, drip, L=4):
        for d, c, o in ((0, rim, L), (.12, dial, L + 1)):
            p(ell(cx, cz, rx - d, rz - d, 20), o, c)
            for dx, ln, ww in drip: p([(cx + dx - ww + d, cz), (cx + dx + ww - d, cz), (cx + dx + ww * .75 - d, cz - ln + d), (cx + dx, cz - ln - ww * .5 + d), (cx + dx - ww * .75 + d, cz - ln + d)], o, c)
        for i in range(12): t = math.tau * i / 12; p(ell(cx + (rx - .28) * C(t), cz + (rz - .24) * S(t), .05, .05, 6), L + 2, ink)
        p(bar((cx, cz), (cx + rx * .5, cz + rz * .25), .07), L + 2, ink); p(bar((cx, cz), (cx - rx * .15, cz + rz * .6), .06), L + 2, ink)
    clock(-X * .36, z0 + H * .70, .95, .5, ((.1, 1.1, .5),)); clock(-X * .5, z0 + H * .33, 1.1, .5, ((.45, .95, .45),)); clock(X * .25, z0 + H * .27, 1.15, .5, ((-.55, .5, .4), (.6, .65, .35)))

KINDS = {f.__name__: f for f in (chekhov_bench, students, kondratyev, ato, heroes, suprun, chornobyl, memorial, flag, purse, puss, roofcat, bather, druzhba, europe, splashpad, bag, eiffel, love, wheel, carousel, mural_founder, mural_kharytonenko, mural_clocks)}
