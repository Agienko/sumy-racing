"""Фонтан «Рідкий цукор» біля «Сахарка», за фото гравця: мокра гранітна плита врівень із бруківкою, довкола темна бруківка, посередині решітка, з якої б'є густий квадрат струменів.
Місце й поворот з OpenStreetMap, решту оцінено на око. G = сітки землі блоку, one(p) = місце в карті світла, z = рівень бруківки."""
import math, random
from geo import Geo, lin

GRATE, SIDE = .85, 6   # пів ширини решітки, м; струменів на бік
def place(s): u, v = math.cos(s['turn']), math.sin(s['turn']); return lambda x, y: (s['at'][0] + u * x - v * y, s['at'][1] + v * x + u * y)

def slab(ground, s, z, one):
    F, h = place(s), s['half']; sq = lambda r, up: [(*F(x * r, y * r), z + up) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    def put(m, p, k, col): G = ground.setdefault(m, Geo()); G.poly(p, [(q[0] / k, q[1] / k) for q in p], [one(q) for q in p], col, (0, 0, 1))
    a, b = sq(h, .012), sq(h + s['ring'], .012); dark = lin('#b9b9be')
    for i in range(4): j = (i + 1) % 4; put('plaza', [b[i], b[j], a[j], a[i]], 1.6, dark)   # мокра темна бруківка
    put('film', sq(h, .024), 1, (1, 1, 1))   # малюнок плити й воду на ній малює шейдер filmBit

def jets(s, z):
    """Струмені в координатах гри: x, y, z сопла, висота, розліт"""
    F, r, out = place(s), random.Random(7), []
    for i in range(SIDE):
        for j in range(SIDE): x, y = F(*[(2 * k / (SIDE - 1) - 1) * (GRATE - .08) for k in (i, j)]); out.append([round(e, 2) for e in (x, z + .03, -y, s['height'] * r.uniform(.78, 1.12), r.uniform(.16, .26))])
    return out
