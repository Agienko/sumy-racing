"""Процедурні текстури міста. Жодних чужих зображень: усе рахується тут."""
import math, os
import numpy as np

rng = np.random.default_rng(7)

def noise(n, beta, lo=1):
    """Безшовний шум: випадковий спектр зі спадом 1/f^beta"""
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n
    amp = np.where(f >= lo, 1 / np.maximum(f, 1) ** beta, 0)
    x = np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((n, n)))).real
    return (x - x.mean()) / x.std()

def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5

def save(bpy, out, name, arr):
    h, w = arr.shape[:2]
    if arr.ndim == 2: arr = np.stack([arr] * 3, -1)
    alpha = arr.shape[2] == 4; rgba = np.ones((h, w, 4), np.float32); rgba[..., :arr.shape[2]] = np.clip(arr, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=alpha); img.colorspace_settings.name = 'Non-Color'; img.alpha_mode = 'CHANNEL_PACKED' if alpha else 'NONE'
    img.pixels.foreach_set(rgba[::-1].ravel()); img.filepath_raw = os.path.join(out, name + '.png'); img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img)

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Canvas:
    """Малює згладжені фігури в кольорі з альфою; координати 0..1, y вниз"""
    def __init__(s, n, col=(0, 0, 0), a=0.):
        s.n = n; s.c = np.ones((n, n, 3)) * np.array(col, float); s.a = np.full((n, n), float(a)); s.y, s.x = (np.mgrid[0:n, 0:n] + .5) / n
    def put(s, m, col, erase=False, box=None):
        sl = box or (slice(None), slice(None))
        if erase: s.a[sl] *= 1 - m; return
        k = m[..., None]; s.c[sl] = s.c[sl] * (1 - k) + np.asarray(col) * k; s.a[sl] = np.maximum(s.a[sl], m)
    def aa(s, d): return np.clip(.5 - d * s.n, 0, 1)
    def rect(s, x0, y0, x1, y1, col, **k): s.put(s.aa(np.maximum(np.maximum(x0 - s.x, s.x - x1), np.maximum(y0 - s.y, s.y - y1))), col, **k)
    def disc(s, cx, cy, r, col, r0=0, **k):
        d = np.hypot(s.x - cx, s.y - cy); s.put(s.aa(np.maximum(d - r, r0 - d)), col, **k)
    def star(s, cx, cy, r, n, col, k0=.45, **k):
        dx, dy = s.x - cx, s.y - cy; a = np.arctan2(dx, -dy); t = np.abs(((a * n / (2 * np.pi)) % 1) - .5) * 2; s.put(s.aa(np.hypot(dx, dy) - r * (k0 + (1 - k0) * (1 - t) ** 0 * t)), col, **k)

def ground():
    T = {}
    grain = noise(512, .35, 24); mid = noise(512, 1.4, 2); fine = noise(512, .1, 60)
    stones = smooth(.7, 1.6, noise(512, .5, 40))
    a = .20 + grain * .022 + mid * .012 + stones * .085
    crack = np.abs(noise(512, 1.5, 3)); a = a * (1 - .30 * (1 - smooth(0, .022, crack)))
    T['asphalt'] = np.clip(a, 0, 1)[..., None] * np.array([1, .985, .965]); T['asphalt_n'] = normal(grain * .6 + stones * .9, .22)
    T['puddles'] = np.clip(noise(512, 1.9, 2) * .22 + .5, 0, 1)
    # тротуарна плитка: 2.4 м на текстуру, цеглинки 20 x 10 см
    n = 768; yy, xx = np.mgrid[0:n, 0:n]; bh, bw = n // 24, n // 12; row = yy // bh; sx = (xx + (row % 2) * bw // 2) % n; col = sx // bw
    gap = np.minimum(np.minimum(yy % bh, bh - 1 - yy % bh), np.minimum(sx % bw, bw - 1 - sx % bw)); g = smooth(0, 3.2, gap)
    tone = rng.random((24, 12))[row, col]; red = (rng.random((24, 12)) < .16)[row, col]
    base = np.where(red[..., None], np.array([.50, .33, .27]), np.array([.47, .44, .405])) * (.86 + .24 * tone)[..., None]
    nn = np.kron(np.ones((1, 1)), noise(n, .5, 20)); dirt = noise(n, 1.7, 2)
    T['paving'] = np.clip(base * (1 + nn * .05 + dirt * .035)[..., None] * (.42 + .58 * g)[..., None], 0, 1); T['paving_n'] = normal(g * 2.2 + nn * .12, .34)
    # трава: штрихи-травинки
    n = 512; h = np.zeros((n, n)); c = np.zeros((n, n, 3)); patch = noise(n, 1.6, 2)
    for i in range(15000):
        x, y, t, L = rng.random() * n, rng.random() * n, rng.normal(-math.pi / 2, .75), rng.uniform(8, 20); v = rng.random(); k = np.arange(0, L, .7)
        px = (x + np.cos(t) * k + .03 * k * k * rng.normal(0, .5)).astype(int) % n; py = (y + np.sin(t) * k).astype(int) % n; z = i / 15000
        c[py, px] = np.array([.31 + .18 * v, .47 + .17 * v, .15 + .06 * v]) * (.42 + .58 * z) * (.75 + .25 * k / L)[:, None]; h[py, px] = z
    c[h == 0] = (.12, .13, .06); T['grass'] = np.clip(c * (1 + patch * .10)[..., None] * np.array([1, 1, .9]), 0, 1)
    # штукатурка: 4 м на текстуру; дощові патьоки
    n = 512; streak = np.tile(noise(n, 1.0, 6)[:1], (n, 1)) * .5 + noise(n, 1.3, 3) * .5
    T['plaster'] = np.clip(.93 + noise(n, .3, 40) * .018 + noise(n, 1.5, 2) * .010 + streak * .010, 0, 1)[..., None] * np.array([1, .995, .985])
    # покрівля: фальцеві листи 0.6 x 2 м, текстура 2.4 x 4 м
    x = np.mgrid[0:n, 0:n][1] % (n // 4); seam = smooth(0, 9, np.minimum(x, n // 4 - x)); y = np.mgrid[0:n, 0:n][0] % (n // 2)
    sheet = rng.random((2, 4))[np.mgrid[0:n, 0:n][0] // (n // 2), np.mgrid[0:n, 0:n][1] // (n // 4)]
    T['roof'] = np.clip((.80 + .12 * sheet + noise(n, 1.4, 2) * .035) * (.55 + .45 * seam) * (.8 + .2 * smooth(0, 3, y)), 0, 1)
    b = noise(256, .9, 3); st = np.tile(noise(256, .8, 8)[:1], (256, 1)); T['bark'] = np.clip(.42 + st * .10 + b * .06, 0, 1)[..., None] * np.array([.78, .66, .54])
    # знос асфальту, 24 м на текстуру: R тріщини й смоляні шви, G латки й плями (0.5 = без змін), B дрібне зерно
    n = 1024; warp = noise(n, 1.7, 2) * 9; yy, xx = np.mgrid[0:n, 0:n]; tone = np.full((n, n), .5) + noise(n, 1.5, 3) * .045; line = np.zeros((n, n))
    for lo, w, part in ((3, .010, .35), (7, .016, .8)): c = np.abs(noise(n, 1.45, lo)); line = np.maximum(line, (1 - smooth(w * .3, w, c)) * smooth(part, part + .5, noise(n, 1.8, 2)))
    for _ in range(11):
        cx, cy, a, b = rng.random() * n, rng.random() * n, rng.uniform(26, 90), rng.uniform(20, 60); dx, dy = (xx - cx + n / 2) % n - n / 2, (yy - cy + n / 2) % n - n / 2; d = np.maximum(np.abs(dx + warp * .25) - a, np.abs(dy - warp * .2) - b)
        m = 1 - smooth(-1.5, 1.5, d); line = np.maximum(line * (1 - m), (1 - smooth(1.2, 3.2, np.abs(d))) * .8); tone = tone * (1 - m) + (.5 + rng.uniform(-.24, .10)) * m
    T['wear'] = np.clip(np.stack([line, tone, noise(n, .5, 30) * .17 + .5], -1), 0, 1)
    n = 512; lump = noise(n, 1.0, 14) * .55 + noise(n, .35, 60) * .45; T['plaster_n'] = normal(lump, .30)
    return T

GLASS = np.array([.10, .125, .155])
def windows(N=2048):
    """Атлас 4x4: рядки - класичне вікно, сучасне вікно, вітрини, двері. Колір, світіння, шорсткість."""
    c = N // 4; A = np.zeros((N, N, 3)); E = np.zeros((N, N, 3)); R = np.full((N, N, 3), .55); R[..., 2] = 0; R[..., 0] = 1
    y, x = (np.mgrid[0:c, 0:c] + .5) / c; warm = np.array([1, .60, .27])
    def frame(col, bars, seed, lit, curtain, room=1.):
        r = np.random.default_rng(seed); g = np.zeros((c, c), bool)
        for x0, y0, x1, y1 in bars: g |= (x > x0) & (x < x1) & (y > y0) & (y < y1)
        a = np.ones((c, c, 3)) * np.array(col); edge = np.zeros((c, c))
        for x0, y0, x1, y1 in bars:
            d = np.maximum(np.maximum(x0 - x, x - x1), np.maximum(y0 - y, y - y1)); edge = np.maximum(edge, 1 - smooth(0, .022, np.where(d > 0, d, 1)))
        a *= (1 - .42 * edge)[..., None]
        folds = .5 + .5 * np.sin(x * 95 + 2.2 * np.sin(x * 17 + seed) + y * 2)
        side = np.clip(1 - np.minimum(x - .06, .94 - x) / (.10 + .13 * r.random() + .05 * y), 0, 1) > 0
        inner = GLASS * (1 + .9 * smooth(.35, 1., y))[..., None]; em = np.zeros((c, c, 3))
        if curtain: inner = np.where(side[..., None], np.array([.42, .38, .32]) * (.55 + .45 * folds)[..., None], inner)
        if curtain and not lit: inner = inner * .55
        if lit:
            glow = (.36 + .75 * np.exp(-((x - .5) ** 2 * 5 + (y - .10) ** 2 * 3.2))) * room
            for _ in range(7):    # меблі та полиці темними плямами
                bx, bw, bh = r.random(), r.uniform(.05, .2), r.uniform(.12, .42); glow = np.where((np.abs(x - bx) < bw / 2) & (y > .94 - bh), glow * .5, glow)
            em = warm * glow[..., None] * np.array([1, 1 + .15 * r.random(), 1 + .3 * r.random()])
            if curtain: em = np.where(side[..., None], em * (.55 + .35 * folds)[..., None] * np.array([1, .86, .74]), em)
        a = np.where(g[..., None], inner, a); em = np.where(g[..., None], em, 0); return a, em, g
    def put(col, row, a, em, g, rough=.5):
        s = (slice(row * c, row * c + c), slice(col * c, col * c + c)); A[s] = a; E[s] = em; R[s][..., 1] = np.where(g, .06, rough)
    old = [(.075, .05, .485, .30), (.515, .05, .925, .30), (.075, .345, .485, .95), (.515, .345, .925, .95)]; new = [(.06, .05, .60, .95), (.65, .05, .94, .95)]
    for i, (lit, cur) in enumerate([(0, 0), (0, 1), (1, 1), (1, 0)]):
        put(i, 0, *frame((.74, .70, .63), old, 11 + i, lit, cur, .85)); put(i, 1, *frame((.80, .80, .78), new, 31 + i, lit, cur, .8))
    shop = [(.02, .03, .33, .97), (.35, .03, .65, .97), (.67, .03, .98, .97)]
    for i in range(4):
        a, em, g = frame((.16, .16, .17), shop if i < 3 else [(.012, .04, .49, .96), (.51, .04, .988, .96)], 51 + i, i in (1, 2), 0, 1.25)
        if i in (1, 2):
            r = np.random.default_rng(80 + i)
            for sy in (.42, .62, .82):
                for k in range(26):
                    bx = r.random(); m = (np.abs(x - bx) < r.uniform(.008, .022)) & (y < sy) & (y > sy - r.uniform(.05, .13)) & g; em[m] = em[m] * r.uniform(.25, .8, 3)
                em[(np.abs(y - sy) < .006) & g] *= .35
        put(i, 2, a, em, g, .35)
    def door(col, panes, lit, seed):
        a, em, g = frame(col, panes, seed, lit, 0, .9); m = np.abs(x - .5) < .006; a[m & ~g] *= .35
        for x0 in (.08, .55):
            for y0, y1 in ((.60, .92),):
                d = np.maximum(np.abs(x - x0 - .185) - .15, np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2); a[(np.abs(d) < .008) & ~g] *= .55
        return a, em, g
    put(0, 3, *door((.20, .115, .07), [(.10, .06, .43, .50), (.57, .06, .90, .50)], 0, 70)); put(1, 3, *door((.13, .14, .15), [(.05, .04, .48, .94), (.52, .04, .95, .94)], 1, 71))
    put(2, 3, *door((.26, .17, .10), [(.10, .06, .43, .50), (.57, .06, .90, .50)], 1, 72)); put(3, 3, *door((.30, .31, .31), [(.14, .08, .42, .42)], 0, 73))
    return A, E, R

def leaf(cv, cx, cy, L, W, ang, col):
    n = cv.n; r = int(L * n * .62) + 3; px, py = int(cx * n), int(cy * n); y0, y1, x0, x1 = max(0, py - r), min(n, py + r), max(0, px - r), min(n, px + r)
    if y1 <= y0 or x1 <= x0: return
    s = (slice(y0, y1), slice(x0, x1)); dx, dy = cv.x[s] - cx, cv.y[s] - cy; u = (dx * math.cos(ang) + dy * math.sin(ang)) / L + .5; v = (-dx * math.sin(ang) + dy * math.cos(ang)) / W
    w = np.sqrt(np.clip(np.sin(np.pi * np.clip(u, 0, 1) ** .8), 0, 1)) * .5; m = np.clip((w - np.abs(v)) * W * n + .3, 0, 1) * ((u > 0) & (u < 1))
    k = (1 - .22 * np.exp(-(v * 16) ** 2)) * (.88 + .24 * (v > 0)) * (.9 + .2 * u); cv.put(m, np.asarray(col) * k[..., None], box=s)

def foliage():
    """Атлас 2x2: гілка листяного дерева, лапа ялини, квіти, кущ"""
    n = 768; out = np.zeros((2 * n, 2 * n, 4)); r = np.random.default_rng(3)
    def add(cv, col, row, mean): 
        a = np.clip(cv.a, 0, 1); rgb = np.where(a[..., None] > .02, cv.c, np.array(mean)); s = (slice(row * n, row * n + n), slice(col * n, col * n + n)); out[s][..., :3] = rgb; out[s][..., 3] = a
    cv = Canvas(n, (.15, .24, .07))
    K = 58   # короткі гілочки рівно по колу й кінчиками назовні: край рваний, але круглий, між ними просвіти
    for i in sorted(range(K), key=lambda i: (i * .618) % 1):   # темні гілочки спершу, світлі зверху
        d = math.sqrt((i + .5) / K) * .40; t = i * 2.39996; x, y = .5 + d * math.cos(t), .5 + d * math.sin(t); a = t + r.normal(0, .8); L = r.uniform(.10, .16); tone = r.random(); z = (i * 0.618) % 1
        for k in range(7):
            f = k / 6; px, py = x + math.cos(a) * L * (f - .4), y + math.sin(a) * L * (f - .4); side = 1 if k % 2 else -1; v = min(1, max(0, tone * .5 + r.random() * .5)); q = r.uniform(.040, .055) * (1.08 - .28 * f)
            leaf(cv, px - math.sin(a) * side * q * .5, py + math.cos(a) * side * q * .5, q, q * r.uniform(.55, .70), a + side * r.uniform(.5, 1.0), np.array([.19 + .16 * v, .31 + .17 * v, .08 + .05 * v]) * (.34 + .78 * z))
    add(cv, 0, 0, (.17, .27, .08))
    cv = Canvas(n, (.07, .14, .08))
    def twig(x, y, t, L, dep):
        k = int(L * 78); 
        for i in range(k):
            f = i / k; px, py = x + math.cos(t) * L * f, y + math.sin(t) * L * f
            for s in (-1, 1): v = r.random(); leaf(cv, px + s * -math.sin(t) * .016, py + s * math.cos(t) * .016, .062 * (1.1 - .5 * f), .0085, t + s * r.uniform(.5, .95), np.array([.09 + .07 * v, .19 + .10 * v, .105 + .06 * v]) * (.6 + .5 * f))
        if dep:
            for f in np.linspace(.08, .88, 9):
                for s in (-1, 1): twig(x + math.cos(t) * L * f, y + math.sin(t) * L * f, t + s * .85, L * .47 * (1.12 - f * .75), dep - 1)
    twig(.5, .02, math.pi / 2, .95, 1); add(cv, 1, 0, (.10, .19, .11))
    cv = Canvas(n, (.12, .2, .06))
    for i in range(330): leaf(cv, r.random(), r.uniform(.28, .98), .10, .045, r.normal(-1.57, .8), np.array([.16, .30, .09]) * r.uniform(.5, 1.1))
    for i in range(80):
        x, y, q = r.uniform(.06, .94), r.uniform(.08, .62), r.uniform(.022, .036); col = [(.80, .07, .045), (.92, .60, .06), (.86, .10, .06)][i % 3]
        for k in range(7): a = k * .9 + i; leaf(cv, x + math.cos(a) * q * .5, y + math.sin(a) * q * .5, q * 1.3, q * .9, a, np.array(col) * r.uniform(.7, 1.1))
    add(cv, 0, 1, (.17, .27, .08))
    cv = Canvas(n, (.12, .2, .07))
    for i in range(520):
        t = r.uniform(-3.14, 0); d = math.sqrt(r.random()); x, y = .5 + .46 * d * math.cos(t), .97 + .88 * d * math.sin(t); v = r.random(); leaf(cv, x, y, .075, .035, r.normal(-1.57, .9), np.array([.17 + .08 * v, .29 + .12 * v, .10]) * (.45 + .6 * i / 520))
    add(cv, 1, 1, (.16, .26, .09)); return out

def lace():
    """Різьблення Альтанки за фото: атлас 2x2 - балюстрада із зірками, фриз із бахромою, аркове тло, верхівка"""
    n = 512; out = np.zeros((2 * n, 2 * n, 4)); W = np.array([.86, .85, .82])
    def add(cv, col, row): s = (slice(row * n, row * n + n), slice(col * n, col * n + n)); out[s][..., :3] = np.where(cv.a[..., None] > .02, cv.c, W); out[s][..., 3] = cv.a
    cv = Canvas(n, W, 1); cv.rect(0, 0, 1, .06, W * .93); cv.rect(0, .94, 1, 1, W * .9)
    for i in range(4):
        for j in range(4): cv.star(.125 + i * .25, .17 + j * .22, .062, 6, W, erase=True)
        for j in range(3): cv.disc((i + 1) * .25 % 1, .28 + j * .22, .019, W, erase=True)
    add(cv, 0, 0)
    cv = Canvas(n, W, 0); cv.rect(0, 0, 1, .52, W)
    for i in range(8):
        x = (i + .5) / 8; cv.star(x, .16, .040, 4, W, erase=True); cv.disc(x + 1 / 16, .33, .020, W, erase=True); cv.disc(x, .33, .028, W, erase=True)
        cv.disc(x, .52, .058, W); cv.rect(x - .022, .5, x + .022, .80, W); cv.disc(x, .82, .042, W); cv.disc(x, .82, .015, W, erase=True); cv.disc(x, .54, .018, W, erase=True)
    cv.rect(0, .445, 1, .47, W * .72); cv.rect(0, .03, 1, .05, W * .8); add(cv, 1, 0)
    # півколо: центр (.5, 1), радіус 1/2 по ширині
    cv = Canvas(n, W, 0); d = np.hypot(cv.x - .5, (cv.y - 1) * .5 * 1.0 * 2 / 2); d = np.hypot(cv.x - .5, (1 - cv.y) * .5); ang = np.arctan2((1 - cv.y) * .5, cv.x - .5)
    ringm = cv.aa(np.maximum(d - .492, .375 - d)); cv.put(ringm, W); scal = .492 - .014 * np.abs(np.sin(ang * 26)); cv.a = np.where(d > scal, 0, cv.a)
    for k in range(17):
        a = math.pi * (k + .5) / 17; q = np.hypot(cv.x - .5 - .433 * math.cos(a), (1 - cv.y) * .5 - .433 * math.sin(a)); cv.a *= 1 - cv.aa(q - .017)
        for s in (-1, 1): q2 = np.hypot(cv.x - .5 - (.433 + s * .035) * math.cos(a + .09), (1 - cv.y) * .5 - (.433 + s * .035) * math.sin(a + .09)); cv.a *= 1 - cv.aa(q2 - .007)
    fan = (d < .38) & (np.sin(ang * 34) > -.15) & (d > .29); cv.a = np.where(fan, 1, cv.a)
    Y = (1 - cv.y) * .5
    def bar(x0, y0, x1, y1): cv.put(cv.aa(np.maximum(np.maximum(x0 - cv.x, cv.x - x1), np.maximum(y0 - Y, Y - y1))), W)
    bar(.47, 0, .53, .39); bar(.12, .125, .88, .175)
    for k in range(4): a = k * math.pi / 2; q = np.abs((cv.x - .5) * math.cos(a + .785) + (Y - .15) * math.sin(a + .785)); 
    dx, dy = np.abs(cv.x - .5), np.abs(Y - .15); m = np.minimum(np.maximum(dx, dy) - .088, (dx + dy) * .7071 - .088); cv.put(cv.aa(m), W)
    q = np.hypot(cv.x - .5, Y - .15); cv.a *= 1 - cv.aa(np.abs(q - .052) - .012); 
    for x0 in (.22, .33, .67, .78): cv.a *= 1 - cv.aa(np.hypot(cv.x - x0, Y - .15) - .012)
    add(cv, 0, 1)
    cv = Canvas(n, W, 0); w = .30 * np.clip(cv.y, 0, 1) ** 1.15 * (1 + .16 * np.sin(cv.y * 58)) + .018; cv.put(cv.aa(np.abs(cv.x - .5) - w), W)
    for i in range(7): y = .30 + i * .10; cv.disc(.5, y, .012 + .02 * y, W, erase=True)
    for i in range(3): cv.star(.38 + .12 * i, .93, .03, 4, W, erase=True)
    add(cv, 1, 1); return out

def build(bpy, out):
    T = ground(); A, E, R = windows(); T.update(windows=A, windows_e=E, windows_r=R, foliage=foliage(), lace=lace())
    # пляма світла ліхтаря та інші дрібниці робить рендер
    for k, v in T.items(): save(bpy, out, k, v)
    return list(T)
