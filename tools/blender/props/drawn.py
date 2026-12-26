"""Items without a hand-made model in items.py: solid models made from their pictures in tools/icons/items.txt, so what lies on
the ground is exactly what the icon shows. Every layer of the picture becomes a rounded plate; a layer drawn on top of another
one stands out of it, on the front and on the back. Needs shapely."""
import importlib.util
import math
import os

from mathutils.geometry import tessellate_polygon
from shapely import affinity as A
from shapely.geometry import Polygon
from shapely.ops import unary_union

import common as C
from . import MODELS, model

HERE = os.path.dirname(os.path.abspath(__file__))
GRID = 0.031  # metres per unit of the 24 grid
PAINT = {'k': 'coal', 'w': 'cloth_white', 'r': 'cloth_red', 'o': 'cloth_orange', 'y': 'gold', 'e': 'e_gold', 'g': 'slime_green', 't': 'cloth_teal', 'b': 'crystal_blue',
         's': 'slime_blue', 'v': 'crystal_violet', 'm': 'petal_pink', 'n': 'wood', 'i': 'steel', 'l': 'silver', 'd': 'slate', 'u': 'snow'}
BUDGET = 900
_icons = None


def icons():
    global _icons
    if _icons is None:
        spec = importlib.util.spec_from_file_location('icon_build', os.path.join(HERE, '..', '..', 'icons', 'build.py'))
        _icons = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_icons)
    return _icons


def nearest(rgb):  # pictures taken from the cards have free colours
    rgb = [int(rgb[i:i + 2], 16) for i in (0, 2, 4)]
    return min(PAINT, key=lambda k: sum((int(icons().COL[k][1][i:i + 2], 16) - v) ** 2 for i, v in zip((0, 2, 4), rgb)))


def inset(ring, by):
    """Every corner moved inwards along its bisector; the inside is on the left."""
    out, n = [], len(ring)
    for i in range(n):
        (ax, ay), (bx, by_), (cx, cy) = ring[i - 1], ring[i], ring[(i + 1) % n]
        ux, uy = bx - ax, by_ - ay
        vx, vy = cx - bx, cy - by_
        lu, lv = math.hypot(ux, uy) or 1, math.hypot(vx, vy) or 1
        nx, ny = -uy / lu - vy / lv, ux / lu + vx / lv
        q = nx * nx + ny * ny
        k = min(2 / q, 1.6) if q > 1e-6 else 0
        out.append((bx + nx * k * by, by_ + ny * k * by))
    return out


def sound(rings):
    p = Polygon(rings[0], rings[1:])
    return p.is_valid and p.area > 0.02


def radius(p):
    lo, hi = 0.0, 12.0
    for _ in range(9):
        mid = (lo + hi) / 2
        lo, hi = (lo, mid) if p.buffer(-mid).is_empty else (mid, hi)
    return lo


def tidy(g, tol):
    for p in getattr(g, 'geoms', [g]):
        if not isinstance(p, Polygon) or p.area < 0.12:
            continue
        s = p.simplify(tol)
        if not isinstance(s, Polygon) or not s.is_valid or s.area < 0.08:
            s = p.simplify(tol * 0.3)
        rings = [s.exterior] + [h for h in s.interiors if Polygon(h).area > 0.3]
        out = []
        for i, r in enumerate(rings):
            pts = list(r.coords)[:-1]
            if (C_area(pts) > 0) != (i == 0):
                pts.reverse()
            out.append(pts)
        if sound(out):
            yield s, out


def C_area(pts):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) / 2


def plate(rings, levels, color, shade, both=True):
    """levels: [(inset, height)] from the rim to the cap. both: rim shared by front and back; else two caps, each open below."""
    n = sum(map(len, rings))
    loops = []
    for by, _ in levels:
        loops.append([q for r in rings for q in inset(r, by)] if by else [q for r in rings for q in r])
    cap = []
    at, flat, sets = 0, loops[-1], []
    for r in rings:
        sets.append([C.Vector((x, z, 0)) for x, z in flat[at:at + len(r)]])
        at += len(r)
    for t in tessellate_polygon(sets):
        a, b, c = (flat[i] for i in t)
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) > 1e-4:
            cap.append(t if area > 0 else t[::-1])
    v, f, tone = [], [], []
    for side in (-1, 1):  # -1 is the front
        base = len(v)
        for loop, (_, h) in zip(loops, levels):
            v += [((x - 12) * GRID, side * h * GRID, (z + 12) * GRID) for x, z in loop]
        for k in range(len(levels) - 1):
            at = 0
            for r in rings:
                m = len(r)
                for i in range(m):
                    a, b = base + k * n + at + i, base + k * n + at + (i + 1) % m
                    q = (a, b, b + n, a + n)
                    f.append(q if side < 0 else q[::-1])
                    tone.append(shade - 0.1)
                at += m
        top = base + (len(levels) - 1) * n
        for t in cap:
            q = tuple(top + i for i in t)
            f.append(q if side < 0 else q[::-1])
            tone.append(shade + 0.06)
    if both:  # one rim for the two halves
        half = n * len(levels)
        f = [tuple(i - half if half <= i < half + n else i for i in q) for q in f]
        keep = sorted({i for q in f for i in q})
        at = {i: k for k, i in enumerate(keep)}
        v = [v[i] for i in keep]
        f = [tuple(at[i] for i in q) for q in f]
    p = C.Part(v, f, color, shade)
    p.s = [[t] * len(q) for t, q in zip(tone, f)]
    return p


def solid(name, tol):
    parts = []
    below = []  # (geometry, half thickness)
    for g, c in icons().fit(icons().layers('item_' + name)):
        c = c if c in PAINT else nearest(c)
        g = A.scale(g, 1, -1, origin=(0, 0))
        for p, rings in tidy(g, tol):
            r = radius(p)
            own = max(0.7, min(3.0, 0.62 * r + 0.35))
            under = [h for q, h in below if q.intersection(p).area > 0.12 * p.area]
            floor = max(under, default=0)
            on = bool(below) and unary_union([q for q, _ in below]).intersection(p).area > 0.88 * p.area
            thick = max(own, floor + 0.3) if not on else floor + max(0.3, min(1.0, 0.35 * r))
            by = min(1.5, 0.42 * r) if not on else min(0.5, 0.3 * r)
            while by > 0.02 and not sound([inset(q, by) for q in rings]):
                by *= 0.7
            if by <= 0.02:
                by = 0
            if on:
                levels = [(0, max(0.05, floor - 0.35)), (by, thick)]
            elif r > 3.2 and sound([inset(q, by * 0.35) for q in rings]):
                levels = [(0, 0), (by * 0.35, thick * 0.66), (by, thick)]
            else:
                levels = [(0, 0), (by, thick)]
            parts.append(plate(rings, levels, PAINT[c], 0.5, not on).light(0.16))
            below.append((p, thick))
    return parts


def tris(parts):
    return sum(len(q) - 2 for p in parts for q in p.f)


def drawn(name):
    @model('items', name, BUDGET)
    def build(k, lod):
        tol = 0.12
        parts = solid(name, tol)
        while tris(parts) > BUDGET - 20 and tol < 0.8:
            tol *= 1.25
            parts = solid(name, tol)
        k.add(*parts)
        return dict(ao=0.25, ao_dist=0.12, ground=False)


for line in open(os.path.join(HERE, '..', '..', 'icons', 'items.txt')):
    if line.strip() and line[0] != '#' and line.split(':')[0] not in MODELS:
        drawn(line.split(':')[0])
