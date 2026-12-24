"""Shared toolkit for every model script (props, characters, monsters).

Conventions
  * Blender space: metres, Z up, the model FRONT faces -Y, feet / ground contact at z = 0.
    That becomes glTF +Z forward, Y up, and Unity +Z forward, Y up.
  * One material (`Palette`) and one 256x256 texture for the whole game. A named colour is a
    32x8 px cell holding a ramp: shade 0 = shadow, 0.5 = the colour itself, 1 = highlight.
  * Emissive colours live in the bottom 4 cell rows (v < 0.125 with v pointing up, as in Unity).
    palette_emissive.png has the same layout, black everywhere except those rows.

Typical use
    import common as C
    C.reset()
    k = C.Kit(seed='crate')
    k.add(C.box((1, 1, 1), 'wood', bevel=0.05).move(0, 0, 0.5))
    ob = k.finish('crate')                      # triangulated, flat shaded, AO in the ramps
    C.export_all([ob], 'props', 'crate')        # public/.../crate.glb + unity/.../crate.fbx
"""
import hashlib
import json
import math
import os
import random
import struct
import sys
import zlib

import bpy  # must come before bmesh and mathutils when Blender runs as a Python module
import bmesh
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WEB = os.path.join(ROOT, 'public', 'assets', 'models')
UNITY = os.path.join(ROOT, 'unity', 'Assets', 'Models')
PALETTE_PNG = os.path.join(WEB, 'palette.png')
EMISSIVE_PNG = os.path.join(WEB, 'palette_emissive.png')

# ---- palette ---------------------------------------------------------------------------------
# name: base hex, or (dark, base, light) when the automatic ramp is not good enough.
# Only APPEND to these lists: a colour's cell is its position, and exported UVs point at it.

SOLID = {
    # foliage
    'leaf': ('1f5a3a', '58a83c', 'c8e25a'), 'leaf_dark': ('16463a', '3b8443', '93c94e'),
    'leaf_lime': ('3c7a34', '8cc63f', 'e6f07a'), 'pine': ('12403c', '2c7550', '86c06a'),
    'pine_dark': ('0e3034', '205a48', '5c9c60'), 'grass': ('2f7a3a', '74bd42', 'd6ec6c'),
    'palm': ('1e6344', '4bab4a', 'c4e35c'), 'cactus': ('1c5b4a', '4aa35c', 'b2dc78'),
    'moss': ('2f5a2c', '7ba53a', 'c6d860'), 'autumn': ('8a2f22', 'e07a2c', 'ffd05a'),
    'petal_red': 'e2474b', 'petal_yellow': 'ffc93c', 'petal_white': 'f6efe2', 'petal_violet': '9a63d8',
    'petal_pink': 'f28bb0', 'petal_blue': '5a8ff0',
    # wood, bark, fibre
    'wood': ('5a3222', 'a9683a', 'e2ad6c'), 'wood_dark': ('38211c', '74452c', 'b57c4c'),
    'wood_light': ('80502c', 'cf9553', 'f6d293'), 'wood_grey': ('4a4246', '8d8078', 'c9bcab'),
    'bark': ('3c2622', '7a4f38', 'b98458'), 'bark_dark': ('2c1f22', '5a3c32', '94684c'),
    'bark_pale': ('6b5a58', 'b7a690', 'eadfc4'), 'end_grain': ('8a5a34', 'dba869', 'fbe0a8'),
    'rope': ('7a5a38', 'c9a468', 'f2dca4'), 'thatch': ('8a5a24', 'd9a441', 'ffe08a'),
    'straw': ('9c742c', 'ecc55a', 'fff0a8'),
    # stone, earth
    'stone': ('474a5e', '8c8f9c', 'cfcfc8'), 'stone_dark': ('30324a', '62657a', '9c9fa8'),
    'stone_warm': ('6a5650', 'b39c84', 'ead9b8'), 'stone_pale': ('77747c', 'c4bca8', 'f6eed8'),
    'slate': ('27304c', '4c6080', '8ea6b8'), 'sand': ('a87c4c', 'e8c88a', 'fff0c4'),
    'dirt': ('4c3028', '8a5c3c', 'c4946a'), 'mud': ('33241f', '5f4334', '916c50'),
    'snow': ('9cb4dc', 'eaf2fa', 'ffffff'), 'coal': ('14121a', '2c2a34', '5c5864'),
    'ash': ('5a5660', 'a09aa0', 'd8d2cc'), 'terracotta': ('7a2e24', 'c8603c', 'f2a068'),
    'plaster': ('a88868', 'ecd6aa', 'fff6dc'), 'brick': ('6c2a28', 'b04c3a', 'e08a62'),
    # metal
    'steel': ('3a4258', '8894a8', 'e4ecf2'), 'iron': ('20222e', '4a4e5e', '8c94a4'),
    'gold': ('9a5412', 'f0b02c', 'fff09a'), 'brass': ('70481c', 'c08c3a', 'f6d684'),
    'copper': ('6e2e20', 'c8683c', 'ffb484'), 'silver': ('64708c', 'bcc8d4', 'ffffff'),
    'bronze': ('4c3018', '94683a', 'd8ac68'), 'rust': ('5a2418', 'a34e2a', 'd98c50'),
    'verdigris': ('1f5a5c', '4f9c8c', 'a8dcc0'),
    # cloth, paint, leather
    'cloth_red': ('7a1a34', 'd23c3e', 'ff8a62'), 'cloth_blue': ('1e2c74', '3a68c8', '86b8f2'),
    'cloth_green': ('1c4c3c', '3c8c56', '94cc78'), 'cloth_yellow': ('a8601c', 'f2b83a', 'fff08c'),
    'cloth_purple': ('38206c', '7a46b8', 'c08cec'), 'cloth_teal': ('12505c', '2a9c9c', '8ce0cc'),
    'cloth_orange': ('8c3414', 'ea7a2a', 'ffc070'), 'cloth_white': ('9a90a4', 'ece4d6', 'ffffff'),
    'cloth_black': ('14121e', '2e2c3c', '5e5c70'), 'cloth_cream': ('a07c5c', 'eacf9c', 'fff2d0'),
    'cloth_crimson': ('4c0e28', '9c2038', 'dc5a54'), 'cloth_navy': ('10163c', '26346c', '5470a8'),
    'cloth_pink': ('8c3468', 'e078a4', 'ffc0d0'), 'cloth_brown': ('40261e', '7e5238', 'ba8a5e'),
    'leather': ('48281c', '8c5430', 'c88c54'), 'leather_dark': ('2a1a18', '54342a', '8a5c44'),
    'fur_grey': ('3c3a48', '7a7a88', 'bcbcc4'), 'fur_brown': ('3a2420', '7a5038', 'b88860'),
    'fur_white': ('8c90a8', 'e0e0e4', 'ffffff'),
    # skin, hair, creature
    'skin_1': ('b8705c', 'f6cba4', 'ffeccc'), 'skin_2': ('a05c44', 'e4a878', 'ffd8ac'),
    'skin_3': ('804430', 'c4845a', 'eeb88a'), 'skin_4': ('5c3028', '94583c', 'c88c64'),
    'skin_5': ('3c2024', '6a4030', 'a07050'), 'skin_pale': ('8c80a8', 'dcd0dc', 'fff8f4'),
    'hair_black': ('100e18', '26242e', '54546a'), 'hair_brown': ('2e1a18', '5e3a28', '986844'),
    'hair_blond': ('9c6424', 'eabc58', 'fff0a4'), 'hair_red': ('6e2018', 'c4522a', 'f89a58'),
    'hair_white': ('8088a0', 'dce0e8', 'ffffff'), 'hair_teal': ('0e4c5c', '2a98a4', '8ce4dc'),
    'bone': ('8c7458', 'e6d8b4', 'fffce8'), 'horn': ('3c3034', '7c6a60', 'c4b094'),
    'slime_green': ('1e7048', '5ccc5c', 'd0f88c'), 'slime_blue': ('1c4c94', '46a4e4', 'b0ecf8'),
    'slime_purple': ('44207c', '9450d0', 'dca4f8'), 'scale_red': ('5c1428', 'b8383a', 'f08058'),
    'scale_green': ('1c4034', '4c8050', 'a4c470'), 'scale_teal': ('0e3c4c', '2c7c84', '84c8b4'),
    'flesh': ('6c2038', 'c85a64', 'f4a49c'), 'toxic': ('4c6014', 'a4c42c', 'eef47c'),
    'white': ('a0a4b8', 'f4f4f4', 'ffffff'), 'black': ('08080c', '18181f', '44444e'),
    'crystal_blue': ('2440a0', '5aa4f0', 'd4f4ff'), 'crystal_violet': ('44249c', '9c64f0', 'ecd0ff'),
    'crystal_green': ('106450', '3ccc8c', 'c8ffdc'), 'crystal_red': ('80143c', 'ee4458', 'ffc0b0'),
    'water': ('1c4c8c', '3c9cd4', 'a4ecf4'), 'grass_dry': ('7c6428', 'c4ac4c', 'f4e48c'),
    'rock': ('4a4658', '98918c', 'e2d8c2'),
}
EMISSIVE = {
    'e_fire': ('ff4a10', 'ff9420', 'fff0a0'), 'e_ember': ('c01c08', 'ff5418', 'ffb050'),
    'e_yellow': ('ffb010', 'ffd840', 'fffce0'), 'e_gold': ('f08c10', 'ffc438', 'fff4b0'),
    'e_cyan': ('1090d8', '38dcf8', 'dcfeff'), 'e_blue': ('1c48e8', '4890ff', 'c4e6ff'),
    'e_green': ('10a848', '4cf07c', 'dcffd4'), 'e_toxic': ('68b408', 'b4f02c', 'f8ffb4'),
    'e_violet': ('6420dc', 'a864ff', 'f0d4ff'), 'e_magenta': ('c010a0', 'ff4cd0', 'ffd0f4'),
    'e_red': ('c80c20', 'ff3040', 'ffb0a4'), 'e_white': ('c4d8f0', 'f4fcff', 'ffffff'),
    'e_window': ('e87818', 'ffbc4c', 'fff0b4'), 'e_teal': ('0c9c8c', '30ecc8', 'd4fff0'),
    'e_pink': ('e0407c', 'ff88b4', 'ffe4ec'),
}
COLS, ROWS, CELL_W, CELL_H, EROWS = 8, 32, 32, 8, 4
CELLS = {}
for _i, _n in enumerate(SOLID):
    CELLS[_n] = (_i % COLS, ROWS - 1 - _i // COLS)       # solids fill from the top row down
for _i, _n in enumerate(EMISSIVE):
    CELLS[_n] = (_i % COLS, EROWS - 1 - _i // COLS)      # emissives in the bottom four rows
assert len(SOLID) <= COLS * (ROWS - EROWS) and len(EMISSIVE) <= COLS * EROWS
COLORS = list(CELLS)


def _hex(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def ramp(name):
    """(dark, base, light) sRGB floats of a named colour."""
    v = SOLID.get(name) or EMISSIVE.get(name)
    if isinstance(v, tuple):
        return tuple(_hex(x) for x in v)
    b = _hex(v)
    tint, warm = (0.20, 0.08, 0.32), (1.0, 0.97, 0.82)
    return (tuple(x * 0.48 * 0.8 + t * 0.2 for x, t in zip(b, tint)), b,
            tuple(x * 0.5 + w * 0.5 for x, w in zip(b, warm)))


def uv(name, shade=0.5):
    """Palette UV (v up) of a colour at a shade in 0..1."""
    cx, cy = CELLS[name]
    s = min(1.0, max(0.0, shade))
    return ((cx * CELL_W + 1 + s * (CELL_W - 2)) / 256.0, (cy + 0.5) * CELL_H / 256.0)


def _png(path, px):
    raw = b''.join(b'\0' + bytes(row) for row in px)

    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    data = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    if os.path.exists(path) and open(path, 'rb').read() == data:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = '%s.%d.tmp' % (path, os.getpid())
    with open(tmp, 'wb') as f:
        f.write(data)
    os.replace(tmp, path)


def write_palette():
    """Writes palette.png and palette_emissive.png for the web and for Unity (only if changed)."""
    base = [[30] * 768 for _ in range(256)]
    emis = [[0] * 768 for _ in range(256)]
    for name, (cx, cy) in CELLS.items():
        d, m, l = ramp(name)
        for x in range(CELL_W):
            s = min(1.0, max(0.0, (x - 0.5) / (CELL_W - 2)))
            a, b, t = (d, m, s * 2) if s < 0.5 else (m, l, s * 2 - 1)
            rgb = [round((p + (q - p) * t) * 255) for p, q in zip(a, b)]
            for y in range(CELL_H):
                row = 255 - (cy * CELL_H + y)
                i = (cx * CELL_W + x) * 3
                base[row][i:i + 3] = rgb
                if cy < EROWS:
                    emis[row][i:i + 3] = rgb
    for folder in (WEB, UNITY):
        _png(os.path.join(folder, 'palette.png'), base)
        _png(os.path.join(folder, 'palette_emissive.png'), emis)


def material():
    """The one shared material."""
    m = bpy.data.materials.get('Palette')
    if m:
        return m
    write_palette()
    m = bpy.data.materials.new('Palette')
    m.use_backface_culling = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.85
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Emission Strength'].default_value = 1.0
    for path, sock in ((PALETTE_PNG, 'Base Color'), (EMISSIVE_PNG, 'Emission Color')):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(path, check_existing=True)
        t.interpolation = 'Linear'
        t.extension = 'EXTEND'
        nt.links.new(t.outputs['Color'], bsdf.inputs[sock])
    return m


# ---- helpers ---------------------------------------------------------------------------------

def reset():
    """Empty scene, metric units, 30 fps."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1.0
    s.render.fps = 30


def rng(seed):
    """Deterministic random.Random from a string or number."""
    return random.Random(zlib.crc32(str(seed).encode()))


def lerp(a, b, t):
    return a + (b - a) * t


def bez(pts, n):
    """n+1 points on the Bezier curve with the given control points."""
    out = []
    for i in range(n + 1):
        t, p = i / n, [Vector(q) for q in pts]
        while len(p) > 1:
            p = [a.lerp(b, t) for a, b in zip(p, p[1:])]
        out.append(p[0])
    return out


class Part:
    """A piece of geometry as plain lists. Every method returns self, so calls can be chained."""

    def __init__(self, verts, faces, color='stone', shade=0.5):
        self.v = [Vector(p) for p in verts]
        self.f = [tuple(f) for f in faces]
        self.c = [color] * len(self.f)
        self.s = [[shade] * len(f) for f in self.f]
        self.ao = 1.0                    # how strongly finish() darkens this part

    # transforms
    def move(self, x=0, y=0, z=0):
        d = Vector((x, y, z))
        self.v = [p + d for p in self.v]
        return self

    def rot(self, x=0, y=0, z=0):
        """Euler XYZ in degrees, about the origin."""
        return self.xf(Euler([math.radians(a) for a in (x, y, z)]).to_matrix().to_4x4())

    def scale(self, x, y=None, z=None):
        y = x if y is None else y
        z = x if z is None else z
        self.v = [Vector((p.x * x, p.y * y, p.z * z)) for p in self.v]
        if x * y * z < 0:
            self.f = [tuple(reversed(f)) for f in self.f]
            self.s = [list(reversed(s)) for s in self.s]
        return self

    def xf(self, m):
        self.v = [m @ p for p in self.v]
        return self

    def aim(self, a, b):
        """Turns local +Z to the direction a->b and moves the origin to a."""
        a, b = Vector(a), Vector(b)
        return self.xf(Matrix.Translation(a) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())

    # deformers
    def map(self, fn):
        """fn(Vector) -> Vector for each vertex."""
        self.v = [Vector(fn(p)) for p in self.v]
        return self

    def jitter(self, r, amt, amt_z=None):
        z = amt if amt_z is None else amt_z
        self.v = [p + Vector((r.uniform(-amt, amt), r.uniform(-amt, amt), r.uniform(-z, z))) for p in self.v]
        return self

    def taper(self, k, z0, z1):
        """Scales x/y from 1 at z0 to k at z1."""
        def fn(p):
            s = lerp(1, k, min(1, max(0, (p.z - z0) / (z1 - z0))))
            return Vector((p.x * s, p.y * s, p.z))
        return self.map(fn)

    # colour
    def color(self, name, test=None):
        """Recolours all faces, or those where test(centre, normal) is true."""
        for i, f in enumerate(self.f):
            if test is None or test(self.centre(i), self.normal(i)):
                self.c[i] = name
        return self

    def shade(self, s):
        self.s = [[s] * len(f) for f in self.f]
        return self

    def occlude(self, k):
        """Multiplier for the baked occlusion of this part (0 = none)."""
        self.ao = k
        return self

    def jshade(self, r, amt):
        """Random shade offset per face."""
        for s in self.s:
            d = r.uniform(-amt, amt)
            for i in range(len(s)):
                s[i] += d
        return self

    def grad(self, z0, z1, d0, d1, axis=2):
        """Adds a shade offset going from d0 at z0 to d1 at z1 (smooth across faces)."""
        for f, s in zip(self.f, self.s):
            for i, vi in enumerate(f):
                s[i] += lerp(d0, d1, min(1, max(0, (self.v[vi][axis] - z0) / (z1 - z0))))
        return self

    def light(self, amt=0.12, d=(-0.3, -0.35, 0.89)):
        """Painted light: faces pointing along d get lighter, away from it darker."""
        d = Vector(d).normalized()
        for i, s in enumerate(self.s):
            k = self.normal(i).dot(d) * amt
            for j in range(len(s)):
                s[j] += k
        return self

    def drop(self, *sides):
        """Deletes hidden faces: sides like '-z', '+y' (call before rotating the part)."""
        for side in sides:
            d = Vector([(1 if side[0] == '+' else -1) if a == side[1] else 0 for a in 'xyz'])
            keep = [i for i in range(len(self.f)) if self.normal(i).dot(d) < 0.95]
            self.f, self.c, self.s = [self.f[i] for i in keep], [self.c[i] for i in keep], [self.s[i] for i in keep]
        return self

    def lining(self, color, shade=0.3, gap=0.002):
        """Adds the reverse side of an open shell (hoods, capes) in another colour, `gap` inside."""
        q = self.copy()
        off = [Vector() for _ in q.v]
        for i, f in enumerate(q.f):
            for j in f:
                off[j] += self.normal(i)
        q.v = [v - o.normalized() * gap for v, o in zip(q.v, off)]
        q.f = [tuple(reversed(f)) for f in q.f]
        q.c, q.s = [color] * len(q.f), [[shade] * len(f) for f in q.f]
        return self.join(q)

    # queries
    def centre(self, i):
        f = self.f[i]
        return sum((self.v[j] for j in f), Vector()) / len(f)

    def normal(self, i):
        p = [self.v[j] for j in self.f[i]]
        n = Vector()
        for a, b in zip(p, p[1:] + p[:1]):
            n += a.cross(b)
        return n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))

    def copy(self):
        q = Part([], [])
        q.v = [p.copy() for p in self.v]
        q.f, q.c, q.s = list(self.f), list(self.c), [list(s) for s in self.s]
        q.ao = self.ao
        return q

    def join(self, *others):
        for o in others:
            n = len(self.v)
            self.v += [p.copy() for p in o.v]
            self.f += [tuple(i + n for i in f) for f in o.f]
            self.c += o.c
            self.s += [list(s) for s in o.s]
        return self


# ---- primitives (centred on the origin unless noted) -----------------------------------------

def box(size, color='wood', bevel=0.0, shade=0.5, bevel_shade=0.18):
    """Box. With bevel > 0 every edge is chamfered (44 triangles instead of 12)."""
    hx, hy, hz = (s / 2 for s in size)
    if bevel <= 0:
        v = [(x, y, z) for z in (-hz, hz) for y in (-hy, hy) for x in (-hx, hx)]
        return Part(v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], color, shade)
    b = min(bevel, hx * 0.95, hy * 0.95, hz * 0.95)
    h = (hx, hy, hz)
    v, idx = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                sg = (sx, sy, sz)
                for ax in range(3):
                    idx[sg, ax] = len(v)
                    v.append([sg[k] * (h[k] if k == ax else h[k] - b) for k in range(3)])
    faces, bev = [], []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            q = []
            for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                sg = [0, 0, 0]
                sg[ax], sg[u], sg[w] = s, a, c
                q.append(idx[tuple(sg), ax])
            faces.append(q if s > 0 else q[::-1])
    for ax in range(3):                                   # edges running along ax
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for a in (-1, 1):
            for c in (-1, 1):
                lo, hi = [0, 0, 0], [0, 0, 0]
                lo[ax], hi[ax] = -1, 1
                lo[u] = hi[u] = a
                lo[w] = hi[w] = c
                lo, hi = tuple(lo), tuple(hi)
                q = [idx[lo, u], idx[hi, u], idx[hi, w], idx[lo, w]]
                bev.append(q[::-1] if a * c > 0 else q)
    for sg in {k[0] for k in idx}:
        q = [idx[sg, 0], idx[sg, 1], idx[sg, 2]]
        bev.append(q if sg[0] * sg[1] * sg[2] > 0 else q[::-1])
    bev = sorted(bev)
    p = Part(v, faces + bev, color, shade)
    for i in range(6, len(p.f)):
        p.s[i] = [shade + bevel_shade] * len(p.f[i])
    return p


def brick(w, d, h, color='stone', bevel=0.05, both=False):
    """Masonry block facing -Y with a chamfered front, centred. 18 triangles (28 with both=True,
    which also finishes the +Y face)."""
    x, z, y = w / 2, h / 2, d / 2
    b = min(bevel, x * 0.9, z * 0.9)
    q = lambda k, yy: [(-x + k, yy, -z + k), (x - k, yy, -z + k), (x - k, yy, z - k), (-x + k, yy, z - k)]
    rings = [q(b, -y), q(0, -y + b)] + ([q(0, y - b), q(b, y)] if both else [q(0, y)])
    v = [p for ring in rings for p in ring]
    f, sh = [(0, 1, 2, 3)], [0.5]
    for r in range(len(rings) - 1):
        for i in range(4):
            j = (i + 1) % 4
            f.append((4 * r + i, 4 * r + 4 + i, 4 * r + 4 + j, 4 * r + j))
            sh.append((0.5 if r == 1 else 0.6) + (0.12 if i == 2 and r != 1 else 0))
    if both:
        n = 4 * (len(rings) - 1)
        f.append((n + 3, n + 2, n + 1, n))
        sh.append(0.5)
    p = Part(v, f, color)
    p.s = [[k] * 4 for k in sh]
    return p


def beam(w, d, length, color='wood', bevel=0.03, caps=False):
    """Upright timber standing on z = 0 with four chamfered edges. 16 triangles, 28 with caps."""
    x, y = w / 2, d / 2
    b = min(bevel, x * 0.9, y * 0.9)
    ring = [(x - b, -y), (x, -y + b), (x, y - b), (x - b, y), (-x + b, y), (-x, y - b), (-x, -y + b), (-x + b, -y)]
    v = [(a, c, z) for z in (0, length) for a, c in ring]
    f = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    if caps:
        f += [tuple(reversed(range(8))), tuple(range(8, 16))]
    p = Part(v, f, color)
    for i in range(0, 8, 2):
        p.s[i] = [0.66] * 4
    return p


def plank(length, width, thick, color='wood', r=None, chamfer=0.0, warp=0.0, ends=True):
    """Board along +X, centred. r adds hand-cut ends; chamfer cuts the 4 long edges."""
    hl, hw, ht = length / 2, width / 2, thick / 2
    if chamfer > 0:
        c = min(chamfer, hw * 0.9, ht * 0.9)
        ring = [(-hw + c, -ht), (hw - c, -ht), (hw, -ht + c), (hw, ht - c), (hw - c, ht), (-hw + c, ht), (-hw, ht - c), (-hw, -ht + c)]
    else:
        ring = [(-hw, -ht), (hw, -ht), (hw, ht), (-hw, ht)]
    n = len(ring)
    v = [(-hl, y, z) for y, z in ring] + [(hl, y, z) for y, z in ring]
    f = [(i, n + i, n + (i + 1) % n, (i + 1) % n)[::-1] for i in range(n)]
    f = [tuple(reversed(q)) for q in f]
    f += [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    f = [f[i][::-1] for i in range(n)] + f[n:]
    p = Part(v, f, color)
    if ends:
        p.c[n] = p.c[n + 1] = 'end_grain'
    if chamfer > 0:
        for i in (1, 3, 5, 7):
            p.s[i] = [0.66] * 4
    if r:
        for e in (0, 1):
            a, b = r.uniform(-1, 1) * hw * 0.35, r.uniform(-0.5, 0.5) * hw * 0.4
            for q in p.v[e * n:(e + 1) * n]:
                q.x += b + a * q.y / hw
        if warp:
            w = [r.uniform(-warp, warp) for _ in range(4)]
            for i, q in enumerate(p.v):
                q.z += w[(i // n) * 2 + (1 if q.y > 0 else 0)]
    return p


def lathe(profile, n=8, color='stone', cap0=True, cap1=True, phase=0.0, shade=0.5):
    """Surface of revolution about Z. profile = [(radius, z), ...] from bottom to top; a radius of
    0 at either end closes to a point. Faces are ordered ring by ring."""
    v, rings = [], []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([len(v)] * n)
            v.append((0, 0, z))
        else:
            rings.append(list(range(len(v), len(v) + n)))
            v += [(r * math.cos(phase + 2 * math.pi * i / n), r * math.sin(phase + 2 * math.pi * i / n), z) for i in range(n)]
    f = []
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = (a[i], a[j], b[j], b[i])
            q = tuple(dict.fromkeys(q))
            if len(q) > 2:
                f.append(q)
    if cap0 and profile[0][0] > 1e-6:
        f.append(tuple(reversed(rings[0])))
    if cap1 and profile[-1][0] > 1e-6:
        f.append(tuple(rings[-1]))
    return Part(v, f, color, shade)


def cyl(r0, r1, h, n=8, color='wood', bevel=0.0, **kw):
    """Cylinder / cone frustum standing on z = 0. r1 = 0 makes a cone."""
    p = [(r0, 0), (r1, h)]
    if bevel:
        p = [(r0 - bevel, 0), (r0, bevel), (r1, h - bevel), (r1 - bevel, h)]
    return lathe(p, n, color, **kw)


def tube(pts, radii, n=6, color='bark', caps=True, phase=0.0, flat=1.0):
    """Tube along a polyline. radii: number or one per point (0 closes to a tip)."""
    pts = [Vector(p) for p in pts]
    if isinstance(radii, (int, float)):
        radii = [radii] * len(pts)
    t = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    ref = Vector((0, 0, 1)) if abs(t[0].z) < 0.9 else Vector((1, 0, 0))
    u = t[0].cross(ref).normalized()
    v, rings = [], []
    for i, p in enumerate(pts):
        if i:
            u = (t[i - 1].rotation_difference(t[i]) @ u).normalized()
        w = t[i].cross(u)
        if radii[i] <= 1e-6:
            rings.append([len(v)] * n)
            v.append(p)
            continue
        rings.append(list(range(len(v), len(v) + n)))
        for k in range(n):
            a = phase + 2 * math.pi * k / n
            v.append(p + (u * math.cos(a) + w * math.sin(a) * flat) * radii[i])
    f = []
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = tuple(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(q) > 2:
                f.append(q)
    if caps and radii[0] > 1e-6:
        f.append(tuple(reversed(rings[0])))
    if caps and radii[-1] > 1e-6:
        f.append(tuple(rings[-1]))
    return Part(v, f, color)


def torus(R, r, n=12, m=5, color='iron', arc=360.0, flat=1.0):
    """Ring in the XY plane (or an open arc in degrees with capped ends)."""
    if arc < 360:
        pts = [(R * math.cos(math.radians(arc) * i / n), R * math.sin(math.radians(arc) * i / n), 0) for i in range(n + 1)]
        return tube(pts, r, m, color, flat=flat)
    v, f = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for j in range(m):
            b = 2 * math.pi * j / m
            q = R + r * math.cos(b)
            v.append((q * math.cos(a), q * math.sin(a), r * flat * math.sin(b)))
    for i in range(n):
        for j in range(m):
            i2, j2 = (i + 1) % n, (j + 1) % m
            f.append((i * m + j, i2 * m + j, i2 * m + j2, i * m + j2))
    return Part(v, f, color)


def ico(radius=1.0, sub=1, color='leaf', shade=0.5):
    """Icosphere: sub 0 = 20 triangles, 1 = 80, 2 = 320."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub + 1, radius=radius)
    p = Part([v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], color, shade)
    bm.free()
    return p


def hull(points, color='stone', shade=0.5, planar=2.0):
    """Convex hull; nearly coplanar faces (degrees) are merged into larger facets."""
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    res = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = [e for e in res['geom_interior'] + res['geom_unused'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.delete(bm, geom=list(set(junk)), context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if planar:
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(planar), verts=bm.verts, edges=bm.edges)
    bm.verts.index_update()
    p = Part([v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], color, shade)
    bm.free()
    return p


def rock(r, size, n=26, color='stone', chisel=6, flat_top=None, boxy=0.5):
    """Chiselled boulder of about `size` (x, y, z) standing on z = 0. r = random.Random."""
    pts = []
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + r.uniform(-0.35, 0.35)
        q = math.sqrt(1 - z * z)
        d = Vector((q * math.cos(a), q * math.sin(a), z))
        m = max(abs(d.x), abs(d.y), abs(d.z))
        pts.append(d.lerp(d / m, boxy * r.uniform(0.6, 1.0)) * r.uniform(0.86, 1.0))
    for _ in range(chisel):
        nrm = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0.1, 0.8))).normalized()
        lim = r.uniform(0.72, 0.9)
        pts = [p - nrm * max(0, p.dot(nrm) - lim) for p in pts]
    pts = [Vector((p.x * size[0] / 2, p.y * size[1] / 2, (p.z + 0.8) * size[2] / 1.8)) for p in pts]
    top = flat_top if flat_top is not None else 1e9
    pts = [Vector((p.x, p.y, min(top, max(0.0, p.z)))) for p in pts]
    return hull(pts, color, planar=7)


def crag(r, w, d, h, n=7, lean=0.12, color='rock', edge=0.16, shrink=0.72, rough=0.04):
    """Angular stone block standing on z = 0: near-vertical chiselled sides, a light chipped rim and
    a flat top at exactly h. About 7n triangles."""
    ph = r.uniform(0, 6.28)
    ang = [ph + 2 * math.pi * (i + r.uniform(-0.28, 0.28)) / n for i in range(n)]
    rad = [r.uniform(0.86, 1.06) for _ in range(n)]
    lx, ly = r.uniform(-lean, lean), r.uniform(-lean, lean)
    v, sh = [], []
    for q, z, j in ((1.04, 0.0, 0.02), (1.0, 0.42, 0.10), (shrink + 0.17, 1.0 - edge * 1.15, 0.05), (shrink, 1.0, 0.0)):
        for a, k in zip(ang, rad):
            u = q * k * r.uniform(1 - rough, 1 + rough)
            zz = z + r.uniform(-j, j)
            v.append(((u * math.cos(a) + lx * zz) * w / 2, (u * math.sin(a) + ly * zz) * d / 2, zz * h))
    f = []
    for ring in range(3):
        for i in range(n):
            a, b = ring * n + i, ring * n + (i + 1) % n
            f += [(a, b, b + n), (a, b + n, a + n)] if (i + ring) % 2 else [(a, b, a + n), (b, b + n, a + n)]
            sh += [(-0.06, -0.02, 0.2)[ring]] * 2
    f += [tuple(range(3 * n, 4 * n)), tuple(reversed(range(n)))]
    p = Part(v, f, color).light(0.13).jshade(r, 0.045)
    for i, x in enumerate(sh):
        p.s[i] = [q + x for q in p.s[i]]
    p.s[-2] = [q + 0.08 for q in p.s[-2]]
    return p


def surface(parts, a, b):
    """First point where the segment a->b hits the parts, as (point, normal), or None."""
    v, f = [], []
    for p in parts:
        n = len(v)
        v += p.v
        f += [[i + n for i in q] for q in p.f]
    a, b = Vector(a), Vector(b)
    hit = BVHTree.FromPolygons(v, f).ray_cast(a, (b - a).normalized(), (b - a).length)
    return (hit[0], hit[1]) if hit[0] is not None else None


def extrude(poly, depth, color='steel', shade=0.5, bevel=0.0):
    """2D outline [(x, z), ...] (counter-clockwise seen from the front, -Y) thickened along Y.
    bevel > 0 shrinks both faces towards the centroid, for blades and gems."""
    n = len(poly)
    cx, cz = sum(p[0] for p in poly) / n, sum(p[1] for p in poly) / n
    if bevel:
        inn = [(lerp(x, cx, bevel), lerp(z, cz, bevel)) for x, z in poly]
        v = [(x, -depth / 2, z) for x, z in inn] + [(x, 0, z) for x, z in poly] + [(x, depth / 2, z) for x, z in inn]
        f = [tuple(range(n)), tuple(reversed(range(2 * n, 3 * n)))]
        for k in (0, n):
            f += [(k + i, k + n + i, k + n + (i + 1) % n, k + (i + 1) % n) for i in range(n)]
    else:
        v = [(x, -depth / 2, z) for x, z in poly] + [(x, depth / 2, z) for x, z in poly]
        f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        f += [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    return Part(v, f, color, shade)


def sheet(fn, nu, nv, thick=0.03, color='cloth_red', back=None):
    """Closed thin cloth. fn(u, v) -> (x, y, z) for u, v in 0..1. The front is the side where
    du x dv points towards the viewer."""
    P = [[Vector(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    v, f = [], []
    w = nu + 1
    for side in (1, -1):
        for j in range(nv + 1):
            for i in range(w):
                du = P[j][min(i + 1, nu)] - P[j][max(i - 1, 0)]
                dv = P[min(j + 1, nv)][i] - P[max(j - 1, 0)][i]
                n = du.cross(dv)
                n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
                v.append(P[j][i] + n * side * thick / 2)
    m = w * (nv + 1)
    for j in range(nv):
        for i in range(nu):
            a = j * w + i
            f.append((a, a + 1, a + w + 1, a + w))
    k = len(f)
    f += [tuple(m + q for q in reversed(t)) for t in f[:k]]
    edge = [j for j in range(w)] + [w * j + nu for j in range(1, nv + 1)] + [w * nv + i for i in range(nu - 1, -1, -1)] + [w * j for j in range(nv - 1, 0, -1)]
    for a, b in zip(edge, edge[1:] + edge[:1]):
        f.append((a, m + a, m + b, b))
    p = Part(v, f, color)
    if back:
        for i in range(k, 2 * k):
            p.c[i] = back
    return p


def crystal(r, h, n=6, color='crystal_blue', tip=0.3, base=0.75):
    """Pointed crystal standing on z = 0."""
    return lathe([(r * base, 0), (r, h * (1 - tip) * 0.55), (r * 0.86, h * (1 - tip)), (0, h)], n, color)


def clump(r, size, n=7, color='leaf', frill=0.2):
    """Low-poly foliage puff with a zigzag leafy skirt, centred. About 8n triangles."""
    sx, sy, sz = (s / 2 for s in size)
    v, rings = [(r.uniform(-.12, .12), r.uniform(-.12, .12), 1.0)], []
    ph = r.uniform(0, 6.28)
    for ri, (rad, z, m) in enumerate(((0.62, 0.72, n), (1.0, 0.12, n), (0.98, -0.42, 2 * n))):
        ring = []
        for i in range(m):
            a = ph + 2 * math.pi * (i + (0.5 if ri == 1 else 0)) / m
            q, zz = rad * r.uniform(0.9, 1.08), z + r.uniform(-0.07, 0.07)
            if m > n:
                q *= 1.0 + (frill if i % 2 else -frill * 0.8)
                zz += -frill * 0.9 if i % 2 else frill * 0.9
            ring.append(len(v))
            v.append((q * math.cos(a), q * math.sin(a), zz))
        rings.append(ring)
    bot = len(v)
    v.append((0, 0, -0.55))
    A, B, D = rings
    f = [(0, A[i], A[(i + 1) % n]) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        f += [(A[i], B[i], A[j]), (B[i], B[j], A[j])]
        f += [(B[i], D[2 * i + 1], D[(2 * i + 2) % (2 * n)]), (B[i], D[(2 * i + 2) % (2 * n)], B[j]), (B[j], D[(2 * i + 2) % (2 * n)], D[(2 * i + 3) % (2 * n)])]
    k = len(f)
    f += [(D[i], bot, D[(i + 1) % (2 * n)]) for i in range(2 * n)]
    p = Part(v, f, color)
    p.scale(sx, sy, sz)
    p.grad(-sz * 0.6, sz, -0.16, 0.2).jshade(r, 0.05)
    for i in range(k, len(f)):
        p.s[i] = [0.18] * 3
    return p


# ---- assembling ------------------------------------------------------------------------------

class Kit:
    """Collects parts, then finish() turns them into one mesh object."""

    def __init__(self, seed='x'):
        self.r = rng(seed)
        self.parts = []

    def add(self, *parts):
        self.parts += parts
        return parts[0]

    def finish(self, name, origin=(0, 0, 0), ao=0.5, ao_dist=1.2, ground=True, extra=None, parent=None, smooth=None):
        """One triangulated object with palette UVs. origin = pivot in the space the parts were
        built in. ao darkens the ramps by ray-traced occlusion; extra = other Kits that also
        occlude. smooth = angle in degrees for smooth shading with sharp creases, None = facets."""
        o = Vector(origin)
        V, F, Cc, S, K = [], [], [], [], []
        for p in self.parts:
            n = len(V)
            V += p.v
            for f, c, s in zip(p.f, p.c, p.s):
                F.append([i + n for i in f])
                Cc.append(c)
                S.append(s)
                K.append(p.ao)
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bv = [bm.verts.new(p) for p in V]
        lay = bm.loops.layers.uv.new('UVMap')
        cl = bm.faces.layers.int.new('_c')
        sl = bm.loops.layers.float.new('_s')
        kl = bm.faces.layers.float.new('_k')
        for f, c, s, a in zip(F, Cc, S, K):
            face = bm.faces.new([bv[i] for i in f])
            face[cl] = COLORS.index(c)
            face[kl] = a
            for l, q in zip(face.loops, s):
                l[sl] = q
        bm.normal_update()
        if ao:
            for l, q in zip((l for f in bm.faces for l in f.loops), self._ao(bm, ao, ao_dist, ground, extra)):
                if COLORS[l.face[cl]] not in EMISSIVE:
                    l[sl] -= q * l.face[kl]
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
        dead = [f for f in bm.faces if f.calc_area() < 1e-8]
        bmesh.ops.delete(bm, geom=dead, context='FACES_ONLY')
        bm.normal_update()
        for f in bm.faces:
            for l in f.loops:
                l[lay].uv = uv(COLORS[f[cl]], l[sl])
        bm.faces.layers.int.remove(cl)
        bm.faces.layers.float.remove(bm.faces.layers.float['_k'])
        bm.loops.layers.float.remove(bm.loops.layers.float['_s'])
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        for v in bm.verts:
            v.co -= o
        bm.to_mesh(me)
        bm.free()
        me.materials.append(material())
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = o
        if parent:
            ob.parent = parent
            ob.location = o - parent.location
        shade(ob, smooth)
        return ob

    def _ao(self, bm, amount, dist, ground, extra):
        src = bm
        if extra:
            src = bmesh.new()
            for kit in [self] + list(extra):
                for p in kit.parts:
                    vs = [src.verts.new(q) for q in p.v]
                    for f in p.f:
                        src.faces.new([vs[i] for i in f])
        tree = BVHTree.FromBMesh(src)
        dirs = []
        for i in range(20):
            z = (i + 0.5) / 20
            a = i * 2.39996
            q = math.sqrt(1 - z * z)
            dirs.append((Vector((q * math.cos(a), q * math.sin(a), z)), z))
        tot = sum(w for _, w in dirs)
        out = []
        for f in bm.faces:
            q = f.normal.to_track_quat('Z', 'Y')
            cen = f.calc_center_median()
            corner = []
            for l in f.loops:
                o = l.vert.co.lerp(cen, 0.12) + f.normal * 0.004
                h = 0.0
                for d, w in dirs:
                    w2 = q @ d
                    hit = tree.ray_cast(o, w2, dist)
                    if hit[0] is not None:
                        h += w * (1 - 0.6 * hit[3] / dist)
                    elif ground and w2.z < -0.05 and o.z / -w2.z < dist:
                        h += w * 0.55 * (1 - o.z / -w2.z / dist)
                corner.append(amount * h / tot)
            mean = sum(corner) / len(corner)
            out += [lerp(c, mean, 0.25) for c in corner]
        if src is not bm:
            src.free()
        return out


def shade(ob, angle=None):
    """None = flat facets. A number = smooth shading with edges sharper than that angle hard."""
    me = ob.data
    me.polygons.foreach_set('use_smooth', [angle is not None] * len(me.polygons))
    if angle is not None:
        me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()


def paint(ob, fn):
    """Sets palette UVs of an existing mesh: fn(polygon, vertex_co) -> (colour, shade)."""
    me = ob.data
    lay = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            c, s = fn(p, me.vertices[me.loops[li].vertex_index].co)
            lay.data[li].uv = uv(c, s)
    if not me.materials:
        me.materials.append(material())


# ---- export ----------------------------------------------------------------------------------

def _select(objs):
    want = set()
    for o in objs:
        want.add(o)
        want.update(o.children_recursive)
    for o in bpy.context.scene.objects:
        o.select_set(o in want)
    bpy.context.view_layer.objects.active = objs[0]
    return want


def export_glb(objs, path, anim=False):
    """GLB with embedded palette. anim=True exports every action as a clip named like the action."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    _select(objs)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
              export_texcoords=True, export_normals=True, export_tangents=False, export_vertex_color='NONE',
              export_materials='EXPORT', export_image_format='AUTO', export_cameras=False, export_lights=False,
              export_extras=False, export_animations=anim, export_draco_mesh_compression_enable=False)
    if anim:
        kw.update(export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_range=False,
                  export_optimize_animation_size=True, export_def_bones=True, export_reset_pose_bones=True)
    bpy.ops.export_scene.gltf(**kw)


def _stable_fbx():
    """The FBX exporter puts the time and Python's randomised hash() into the file; replace both so
    that rebuilding an unchanged model gives an identical file."""
    import datetime
    import types
    from io_scene_fbx import export_fbx_bin, fbx_utils
    fixed = datetime.datetime(2026, 1, 1)
    export_fbx_bin.datetime = types.SimpleNamespace(datetime=types.SimpleNamespace(now=lambda *a: fixed))
    fbx_utils.hash = lambda k: int.from_bytes(hashlib.sha1(repr(k).encode()).digest()[:7], 'big')
    fbx_utils._keys_to_uuids.clear()
    fbx_utils._uuids_to_keys.clear()
    return export_fbx_bin


def export_fbx(objs, path, anim=False):
    """FBX for Unity: Y up, front +Z, metres, scale 1, no -90 degree node. All actions become takes.
    Armatures work too: the data is turned to Y-up first, so the rig root also has no rotation.
    NOTE: with an armature this changes the scene, so export the GLB first."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    want = _select(objs)
    export_fbx_bin = _stable_fbx()
    arms = [o for o in want if o.type == 'ARMATURE']
    kw = dict(use_selection=True, object_types={'MESH', 'ARMATURE', 'EMPTY'}, apply_unit_scale=True,
              apply_scale_options='FBX_SCALE_ALL', mesh_smooth_type='FACE', use_mesh_modifiers=False if arms else True,
              use_triangles=True, add_leaf_bones=False, use_armature_deform_only=False, path_mode='STRIP',
              embed_textures=False, bake_anim=anim, bake_anim_use_all_bones=True, bake_anim_use_nla_strips=False,
              bake_anim_use_all_actions=anim, bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0)
    if not arms:
        bpy.ops.export_scene.fbx(filepath=path, axis_forward='-Z', axis_up='Y', bake_space_transform=True, **kw)
        return
    turn = Matrix.Rotation(math.radians(-90), 4, 'X')
    for o in want:
        if o.type in ('MESH', 'ARMATURE'):
            o.data.transform(turn)
        l = o.matrix_local.copy()
        o.matrix_local = turn @ l @ turn.inverted()
        o.matrix_parent_inverse = turn @ o.matrix_parent_inverse @ turn.inverted()
    bpy.context.view_layer.update()

    class Log:
        def report(self, kind, msg):
            print('fbx', kind, msg)
    kw.pop('use_selection')
    kw.pop('apply_unit_scale')
    kw.pop('apply_scale_options')
    export_fbx_bin.save(Log(), bpy.context, filepath=path, global_matrix=Matrix.Identity(4), axis_up='Y', axis_forward='-Z',
                        apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL', use_selection=True, bake_space_transform=False, **kw)


def export_all(objs, group, name, anim=False):
    """Writes public/assets/models/<group>/<name>.glb and unity/Assets/Models/<group>/<name>.fbx."""
    export_glb(objs, os.path.join(WEB, group, name + '.glb'), anim)
    export_fbx(objs, os.path.join(UNITY, group, name + '.fbx'), anim)


# ---- checks ----------------------------------------------------------------------------------

def stats(objs=None):
    """Triangles, vertices, bounds (Blender axes) and mesh problems of objects (default: all)."""
    objs = objs or [o for o in bpy.context.scene.objects if o.type == 'MESH']
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    out = dict(tris=0, verts=0, ngons=0, degenerate=0, nodes=[])
    bpy.context.view_layer.update()
    for o in objs:
        me = o.data
        me.calc_loop_triangles()
        out['tris'] += len(me.loop_triangles)
        out['verts'] += len(me.vertices)
        out['ngons'] += sum(1 for p in me.polygons if len(p.vertices) > 4)
        out['degenerate'] += sum(1 for p in me.polygons if p.area < 1e-9)
        out['nodes'].append(o.name)
        for v in me.vertices:
            w = o.matrix_world @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    out['min'] = [round(x, 3) for x in lo]
    out['max'] = [round(x, 3) for x in hi]
    out['materials'] = sorted({s.material.name for o in objs for s in o.material_slots if s.material})
    out['actions'] = sorted(a.name for a in bpy.data.actions)
    return out


def check_file(path):
    """Imports a GLB or FBX into an empty scene and returns stats()."""
    reset()
    if path.endswith('.glb'):
        bpy.ops.import_scene.gltf(filepath=path)
    else:
        bpy.ops.import_scene.fbx(filepath=path)
    s = stats([o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')])
    s['bytes'] = os.path.getsize(path)
    return s


def render(path, cam, target, res=(1200, 800), samples=24, lens=50, ortho=None, ground='grass', sun=(-0.5, -0.6, 1.0), sun_power=3.6, sky=(0.55, 0.72, 0.95)):
    """Quick Cycles CPU preview of the current scene. ground = palette colour or None."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'Standard'
    w = sc.world or bpy.data.worlds.new('w')
    sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (*sky, 1)
    bg.inputs['Strength'].default_value = 0.75
    tmp = []
    l = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN'))
    l.data.energy, l.data.angle, l.data.color = sun_power, 0.05, (1.0, 0.93, 0.8)
    l.rotation_euler = Vector(sun).to_track_quat('Z', 'Y').to_euler()
    c = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam'))
    c.location = cam
    c.rotation_euler = (Vector(target) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    c.data.lens = lens
    c.data.clip_end = 1000
    if ortho:
        c.data.type, c.data.ortho_scale = 'ORTHO', ortho
    tmp += [l, c]
    if ground:
        me = bpy.data.meshes.new('_g')
        me.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new('_g', me)
        paint(g, lambda p, co: (ground, 0.42))
        tmp.append(g)
    for o in tmp:
        sc.collection.objects.link(o)
    sc.camera = c
    sc.render.filepath = path
    sc.render.image_settings.media_type = 'IMAGE'
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    for o in tmp:
        bpy.data.objects.remove(o)


if __name__ == '__main__':
    # Fresh-process check: python common.py file.glb file.fbx ...   (one JSON line per file)
    for f in sys.argv[1:]:
        print('CHECK ' + json.dumps(dict(file=os.path.relpath(f, ROOT), **check_file(os.path.abspath(f)))))
