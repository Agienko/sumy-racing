"""Накопичення геометрії та запис GLB. Координати Blender (x, y, z) -> гра (x, z, -y)."""
import json, math, struct
import numpy as np

def lin(c):
    """'#rrggbb' або (r, g, b) у sRGB -> лінійні"""
    if isinstance(c, str): c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)

class Terrain:
    """Рельєф: сітка висот, клітинка поділена діагоналлю з південного заходу на північний схід. Та сама формула в src/core/terrain.ts"""
    def __init__(s, d):
        s.x0, s.y0, s.step, s.w, s.h = d['x0'], d['y0'], d['step'], d['w'], d['h']; s.z = np.array(d['z'], float).reshape(s.h, s.w); s.gy, s.gx = np.gradient(s.z, s.step)
    def _cell(s, x, y):
        u, v = (np.asarray(x, float) - s.x0) / s.step, (np.asarray(y, float) - s.y0) / s.step; i, j = np.clip(np.floor(u).astype(int), 0, s.w - 2), np.clip(np.floor(v).astype(int), 0, s.h - 2); return i, j, u - i, v - j
    def at(s, x, y):
        i, j, u, v = s._cell(x, y); a, b, c, d = s.z[j, i], s.z[j, i + 1], s.z[j + 1, i + 1], s.z[j + 1, i]
        return np.where(u >= v, a + (b - a) * u + (c - b) * v, a + (d - a) * v + (c - d) * u)
    def normal(s, x, y):
        """Плавна нормаль, щоб трикутники сітки не було видно"""
        i, j, u, v = s._cell(x, y); f = lambda g: (g[j, i] * (1 - u) + g[j, i + 1] * u) * (1 - v) + (g[j + 1, i] * (1 - u) + g[j + 1, i + 1] * u) * v
        n = np.stack([-f(s.gx), -f(s.gy), np.ones(np.shape(u))], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)

class Geo:
    """Одна сітка одного матеріалу"""
    def __init__(s): s.p, s.n, s.uv, s.l, s.c, s.i, s.k = [], [], [], [], [], [], 0
    def poly(s, pts, uvs, luvs, col, n=None):
        """Опуклий багатокутник проти годинникової стрілки, якщо дивитися ззовні"""
        if n is None:
            a, b, c = pts[0], pts[1], pts[2]; u = [b[i] - a[i] for i in range(3)]; v = [c[i] - a[i] for i in range(3)]
            n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); q = math.sqrt(sum(x * x for x in n)) or 1; n = tuple(x / q for x in n)
        m = len(pts); s.p.extend(pts); s.n.extend(n if isinstance(n, list) else [n] * m); s.uv.extend(uvs); s.l.extend(luvs or [(0, 0)] * m); s.c.extend([col] * m if not isinstance(col, list) else col)
        for t in range(1, m - 1): s.i.extend((s.k, s.k + t, s.k + t + 1))
        s.k += m
    def add(s, p, n, uv, l, c, i):
        s.p.extend(map(tuple, p)); s.n.extend(map(tuple, n)); s.uv.extend(map(tuple, uv)); s.l.extend(map(tuple, l if l is not None else np.zeros((len(p), 2)))); s.c.extend(map(tuple, c)); s.i.extend((np.asarray(i) + s.k).tolist()); s.k += len(p)
    @property
    def tris(s): return len(s.i) // 3

def write_glb(path, nodes, light=True, color=True):
    """nodes: {назва: {матеріал: Geo}}"""
    J = dict(asset=dict(version='2.0', generator='sumy-racing'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[]); blob = bytearray(); mats = {}
    def acc(a, ctype, typ, target, norm=False, mm=False):
        while len(blob) % 4: blob.append(0)
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes())
        d = dict(bufferView=len(J['bufferViews']) - 1, componentType=ctype, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        J['accessors'].append(d); return len(J['accessors']) - 1
    for name, parts in nodes.items():
        prims = []
        for m, g in parts.items():
            if not g.i: continue
            if m not in mats: mats[m] = len(J['materials']); J['materials'].append(dict(name=m))
            p = np.asarray(g.p, np.float32)[:, [0, 2, 1]] * np.float32([1, 1, -1]); n = np.asarray(g.n, np.float32)[:, [0, 2, 1]] * np.float32([1, 1, -1])
            uv = np.round((np.asarray(g.uv, np.float32) * np.float32([1, -1]) + np.float32([0, 1])) * 1024) / np.float32(1024)   # округлені координати стискаються втричі краще
            at = dict(POSITION=acc(p, 5126, 'VEC3', 34962, mm=True), NORMAL=acc(n, 5126, 'VEC3', 34962), TEXCOORD_0=acc(uv, 5126, 'VEC2', 34962))
            if light: at['TEXCOORD_1'] = acc(np.asarray(g.l, np.float32) * np.float32([1, -1]) + np.float32([0, 1]), 5126, 'VEC2', 34962)
            if color: c = np.ones((g.k, 4)); c[:, :3] = np.clip(np.asarray(g.c, float)[:, :3], 0, 1); at['COLOR_0'] = acc(np.round(c * 255).astype(np.uint8), 5121, 'VEC4', 34962, norm=True)
            idx = np.asarray(g.i, np.uint32); idx = idx.astype(np.uint16) if g.k < 65535 else idx
            prims.append(dict(attributes=at, indices=acc(idx, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963), material=mats[m]))
        if not prims: continue
        J['meshes'].append(dict(name=name, primitives=prims)); J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(blob) % 4: blob.append(0)
    J['buffers'] = [dict(byteLength=len(blob))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    return len(blob)

class Atlas:
    """Поличне пакування прямокутників стін і дахів у карту світла"""
    def __init__(s, w, h, ox=0, W=None): s.w, s.h, s.ox, s.W = w, h, ox, W or w; s.rects = []   # ox, W: атлас займає частину ширшої картинки
    def rect(s, w, h, density):
        r = dict(w=max(3, math.ceil(w * density) + 3), h=max(3, math.ceil(h * density) + 3), W=max(w, .01), H=max(h, .01)); s.rects.append(r); return r
    def pack(s):
        """Повертає False, якщо не влізло"""
        x = y = row = 0
        for r in sorted(s.rects, key=lambda r: -r['h']):
            if x + r['w'] > s.w: x = 0; y += row; row = 0
            if y + r['h'] > s.h: return False
            r['x'], r['y'] = x, y; x += r['w']; row = max(row, r['h'])
        s.used = (y + row) / s.h; return True
    def uv(s, r, a, b):
        """a, b: 0..1 всередині прямокутника; відступ 1.5 текселя, щоб сусіди не підтікали"""
        return ((s.ox + r['x'] + 1.5 + min(1, max(0, a)) * (r['w'] - 3)) / s.W, (r['y'] + 1.5 + min(1, max(0, b)) * (r['h'] - 3)) / s.h)
