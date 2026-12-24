"""Trees, rocks and ground plants."""
import math

import common as C
from mathutils import Vector
from . import model


def roots(k, n, r, length, h, color='bark', z=0.0, phase=0.4):
    """Flared root wedges around a trunk."""
    for i in range(n):
        a = phase + i * 2 * math.pi / n + k.r.uniform(-0.25, 0.25)
        ln = length * k.r.uniform(0.75, 1.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-d.y, d.x, 0)) * r * 0.42
        base = d * r * 0.35
        p = [base - s + Vector((0, 0, z)), base + s + Vector((0, 0, z)), d * (r + ln) + Vector((0, 0, z - 0.02)), d * r * 0.55 + Vector((0, 0, z + h * k.r.uniform(0.8, 1.2)))]
        k.add(C.Part(p, [(1, 3, 2), (2, 3, 0), (0, 3, 1), (0, 1, 2)], color).jshade(k.r, 0.08))


def skirt(r, R, h, n, z, color, droop=0.28):
    """One drooping tier of a conifer with a jagged hem. 6n triangles."""
    v = [(0, 0, h)]
    ph = r.uniform(0, 6.28)
    a = lambda i, m: ph + 2 * math.pi * i / m
    for i in range(n):
        q = R * 0.52 * r.uniform(0.92, 1.08)
        v.append((q * math.cos(a(i + .5, n)), q * math.sin(a(i + .5, n)), h * 0.46))
    for i in range(2 * n):
        tip = i % 2 == 0
        q = R * (r.uniform(0.94, 1.1) if tip else 0.74)
        zz = -droop * R * r.uniform(0.7, 1.1) if tip else h * 0.1
        v.append((q * math.cos(a(i / 2 + .5, n) if 0 else ph + math.pi * i / n), q * math.sin(ph + math.pi * i / n), zz))
    c = len(v)
    v.append((0, 0, h * 0.28))
    f = []
    for i in range(n):
        j = (i + 1) % n
        A, B = 1 + i, 1 + j
        t0, vl, t1 = 1 + n + 2 * i, 1 + n + 2 * i + 1, 1 + n + (2 * i + 2) % (2 * n)
        f += [(0, A, B), (A, t0, vl), (A, vl, t1), (A, t1, B)]
    top = len(f)
    for i in range(2 * n):
        f.append((1 + n + i, c, 1 + n + (i + 1) % (2 * n)))
    p = C.Part(v, f, color).light(0.10).jshade(r, 0.05)
    for i in range(top):                       # light needle tips, dark near the trunk
        for j, vi in enumerate(p.f[i]):
            p.s[i][j] += 0.20 if 1 + n <= vi < c else (-0.10 if vi == 0 else 0.0)
    for i in range(top, len(f)):
        p.s[i] = [0.12] * 3
    return p.move(0, 0, z)


@model('props', 'tree_pine', 900, lod=True)
def tree_pine(k, lod):
    r = k.r
    H = 8.1
    spine = lambda t: Vector((0.34 * math.sin(t * 2.6) * t, 0.16 * math.sin(t * 4.0), t * H))
    seg = 2 if lod else 5
    k.add(C.tube([spine(i / seg * 0.82) for i in range(seg + 1)], [C.lerp(0.36, 0.09, i / seg) for i in range(seg + 1)], 4 if lod else 7, 'bark')
          .jshade(r, 0.0 if lod else 0.07).grad(0, 2.5, 0.0, -0.1))
    if not lod:
        roots(k, 5, 0.36, 0.34, 0.75)
        for a, z, ln in ((0.6, 1.25, 0.55), (3.4, 1.6, 0.7), (4.9, 1.05, 0.4)):     # snapped lower twigs
            d = Vector((math.cos(a), math.sin(a), 0.35))
            k.add(C.tube([spine(z / H), spine(z / H) + d * ln], [0.07, 0.035], 4, 'bark_dark'))
    tiers = 4 if lod else 7
    for i in range(tiers):
        t = i / (tiers - 1)
        z = C.lerp(1.55, 6.2 if lod else 6.75, t ** 0.92)
        R = C.lerp(2.2, 0.9, t ** 0.85) if lod else C.lerp(2.05, 0.62, t ** 0.85) * r.uniform(0.93, 1.07)
        h = C.lerp(2.7, 1.9, t) if lod else C.lerp(1.75, 1.35, t)
        c = spine(z / H)
        n = 5 if lod else (9 if i < 3 else 8 if i < 5 else 6)
        p = skirt(r, R, h, n, 0, 'pine' if i % 2 else 'pine_dark')
        p.grad(-0.3, h, -0.02, 0.04).rot(r.uniform(-6, 6), r.uniform(-6, 6), 0).move(c.x, c.y, z)
        k.add(p)
    return dict(ao=0.42, ao_dist=1.6)


@model('props', 'tree_oak', 900, lod=True)
def tree_oak(k, lod):
    r = k.r
    n = 4 if lod else 7
    bark = lambda pts, rad, m=n: k.add(C.tube(pts, rad, m, 'bark').jshade(r, 0.07))
    if lod:
        bark([(0, 0, 0), (0.12, 0.05, 1.6), (0.0, 0.0, 4.2)], [0.46, 0.34, 0.2])
        bark([(0.1, 0.05, 1.9), (1.3, 0.1, 3.6)], [0.2, 0.1], 3)
    else:
        bark([(0, 0, 0), (0.03, 0.0, 0.5), (0.16, 0.06, 1.3), (0.12, 0.05, 2.1), (-0.12, 0.0, 3.0), (-0.3, 0.05, 4.3)], [0.50, 0.40, 0.34, 0.33, 0.24, 0.14])
        bark([(0.12, 0.02, 1.85), (0.6, -0.15, 2.6), (1.35, -0.3, 3.5)], [0.24, 0.18, 0.1], 6)
        bark([(0.05, 0.1, 2.2), (-0.7, 0.45, 2.8), (-1.45, 0.7, 3.5)], [0.2, 0.15, 0.08], 5)
        bark([(0.0, 0.0, 2.7), (0.25, 0.8, 3.4), (0.35, 1.3, 4.0)], [0.16, 0.12, 0.08], 5)
        roots(k, 5, 0.46, 0.42, 0.7)
        k.add(C.lathe([(0.17, 0), (0.12, 0.05), (0.0, 0.02)], 6, 'bark_dark').rot(90, 0, 0).rot(0, 0, 12).move(0.1, -0.29, 1.45))   # knot
    puffs = [((-0.25, 0.1, 5.75), (3.3, 3.1, 2.3), 'leaf'), ((1.65, -0.45, 4.55), (2.7, 2.5, 1.9), 'leaf'),
             ((-1.7, 0.75, 4.35), (2.7, 2.6, 1.9), 'leaf_dark'), ((0.35, 1.7, 4.7), (2.6, 2.3, 1.9), 'leaf_dark'),
             ((-0.55, -1.45, 4.5), (2.5, 2.2, 1.8), 'leaf'), ((0.75, -0.1, 6.35), (1.9, 1.8, 1.4), 'leaf_lime'),
             ((1.35, 1.0, 5.45), (1.9, 1.8, 1.4), 'leaf'), ((-1.55, -0.55, 5.3), (1.8, 1.7, 1.3), 'leaf_lime'),
             ((0.95, -1.55, 3.75), (1.35, 1.25, 0.95), 'leaf_dark'), ((-2.35, -0.2, 3.7), (1.2, 1.2, 0.9), 'leaf')]
    if lod:
        puffs = [((-0.2, 0.1, 5.7), (3.9, 3.7, 2.7), 'leaf'), ((1.5, -0.5, 4.5), (3.0, 3.0, 2.1), 'leaf'), ((-1.55, 0.2, 4.35), (3.2, 3.6, 2.1), 'leaf_dark'), ((0.45, 1.5, 4.6), (2.9, 2.6, 2.0), 'leaf_dark')]
    for i, (c, s, col) in enumerate(puffs):
        m = (6 if i < 1 else 5) if lod else (9 if i == 0 else 8 if i < 5 else 6)
        k.add(C.clump(r, s, m, col, 0.15).light(0.09).rot(r.uniform(-8, 8), r.uniform(-8, 8), 0).move(*c))
    return dict(ao=0.55, ao_dist=1.5)


def frond(r, length, width, rise, droop, seg, color='palm'):
    """Arched palm leaf along +X with a raised rib and toothed edges (closed)."""
    v, f = [], []
    for i in range(seg + 1):
        t = i / seg
        x = length * (t - 0.12 * t * t)
        z = rise * math.sin(t * 1.9) - droop * t ** 2.4
        if i == seg:
            v.append((x, 0, z))
            break
        last = i == seg - 1
        w = width * (0.28 + 1.0 * math.sin(math.pi * min(1, t * 0.86 + 0.1))) * (0.8 if last else 1.08 if i % 2 else 0.45)
        dx = 0 if last else 0.10 if i % 2 else -0.05
        v += [(x + dx, -w, z - w * 0.55), (x, 0, z + 0.05), (x + dx, w, z - w * 0.55)]
    for i in range(seg - 1):
        a, b = 3 * i, 3 * i + 3
        f += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a, a + 2, b + 2, b)]
    a, t = 3 * (seg - 1), 3 * seg
    f += [(a, t, a + 1), (a + 1, t, a + 2), (a, a + 2, t), (0, 1, 2)]
    p = C.Part(v, f, color)
    for i, q in enumerate(p.f):
        for j, vi in enumerate(q):
            rib = vi % 3 == 1 and vi != t
            p.s[i][j] = 0.5 + (0.2 if rib else -0.05) + 0.12 * (v[vi][0] / length)
        if i % 3 == 2 and i < 3 * (seg - 1) or i == len(p.f) - 2:
            p.s[i] = [0.14] * len(q)
    return p.jshade(r, 0.05)


@model('props', 'tree_palm', 900, lod=True)
def tree_palm(k, lod):
    r = k.r
    ctrl = [(0, 0, 0), (0.15, 0, 2.6), (1.55, 0.1, 4.2), (1.25, 0.05, 6.3)]
    seg = 4 if lod else 8
    pts = C.bez(ctrl, seg)
    if lod:
        k.add(C.tube(pts, [0.34, 0.27, 0.22, 0.19, 0.17], 5, 'bark_pale'))
    else:
        for i in range(seg):                                     # overlapping flared rings
            t = i / seg
            q = C.lerp(0.31, 0.17, t ** 0.7)
            d = pts[i + 1] - pts[i]
            p = C.lathe([(q * 0.82, 0), (q * 1.12, 1.0)], 7, 'bark_pale', cap0=False, phase=r.uniform(0, 1))
            p.scale(1, 1, d.length + 0.05).grad(0, d.length, -0.22, 0.12).jshade(r, 0.05)
            k.add(p.aim(pts[i], pts[i + 1]))
        for i in range(5):
            a = i * 1.257
            k.add(C.rock(r, (0.34, 0.3, 0.26), 9, 'sand', 1).move(math.cos(a) * 0.36, math.sin(a) * 0.36, -0.04))
    top = pts[-1]
    n = 8 if lod else 9
    for i in range(n):
        a = i * 360 / n + r.uniform(-9, 9)
        low = i % 3 == 0
        fr = frond(r, r.uniform(2.5, 2.9), 0.36 if not lod else 0.42, 0.45 if low else 0.95, 1.9 if low else 1.3, 3 if lod else 8, 'palm' if i % 2 else 'leaf_lime')
        k.add(fr.rot(0, 0, a).move(top.x, top.y, top.z - 0.02))
    if not lod:
        for a in (0.4, 2.3, 4.6):
            k.add(C.ico(0.25, 0, 'wood_dark', 0.62).jshade(r, 0.08).move(top.x + 0.3 * math.cos(a), top.y + 0.3 * math.sin(a), top.z - 0.26))
        k.add(C.cyl(0.2, 0.05, 0.45, 6, 'palm', shade=0.35).move(top.x, top.y, top.z - 0.1))
    return dict(ao=0.4, ao_dist=1.0)


@model('props', 'tree_dead', 700, lod=True)
def tree_dead(k, lod):
    r = k.r
    limbs = [
        ([(0, 0, 0), (0.05, 0, 0.6), (0.22, 0.04, 1.5), (0.0, 0.0, 2.5), (-0.3, 0.05, 3.4), (-0.2, 0.0, 4.2)], [0.36, 0.27, 0.23, 0.19, 0.13, 0.09]),
        ([(0.15, 0, 1.75), (0.75, -0.1, 2.2), (1.0, -0.2, 2.95), (1.6, -0.25, 3.5)], [0.16, 0.13, 0.09, 0]),
        ([(0.98, -0.18, 2.9), (0.85, -0.3, 3.6), (1.05, -0.4, 4.3)], [0.07, 0.05, 0]),
        ([(-0.05, 0, 2.55), (-0.7, 0.3, 2.9), (-1.25, 0.35, 3.7), (-1.15, 0.45, 4.4)], [0.13, 0.1, 0.07, 0]),
        ([(-0.72, 0.3, 2.92), (-1.35, 0.1, 2.95), (-1.8, 0.0, 3.35)], [0.07, 0.05, 0]),
        ([(-0.28, 0.05, 3.4), (0.15, 0.4, 3.9), (0.1, 0.6, 4.7)], [0.09, 0.06, 0]),
        ([(-0.2, 0.0, 4.15), (-0.55, -0.15, 4.6), (-0.45, -0.2, 5.0)], [0.09, 0.05, 0]),
        ([(-0.2, 0.0, 4.15), (0.15, -0.1, 4.6), (0.5, -0.15, 4.75)], [0.08, 0.045, 0]),
        ([(0.2, 0.05, 1.45), (0.1, 0.55, 1.85), (0.3, 0.85, 2.4)], [0.1, 0.06, 0]),
    ]
    for i, (p, q) in enumerate(limbs):
        if lod:
            if i in (4, 8):
                continue
            p, q = ([p[0], p[2], p[-1]], [q[0], q[2], q[-1]]) if i == 0 else ([p[0], p[-2], p[-1]], [q[0], q[-2], q[-1]])
        k.add(C.tube(p, q, (5 if i == 0 else 4) if lod else (8 if i == 0 else 5), 'bark_pale' if i else 'wood_grey').jshade(r, 0.08).grad(0, 4.5, -0.1, 0.14))
    if lod:
        for x, y, z in ((1.0, -0.2, 2.5), (-0.72, 0.3, 2.45)):
            k.add(C.extrude([(-0.17, 0.38), (0, -0.45), (0.17, 0.38)], 0.05, 'moss', shade=0.5).move(x, y, z))
    else:
        roots(k, 5, 0.33, 0.42, 0.55, 'wood_grey')
        k.add(C.lathe([(0.15, 0), (0.1, 0.05), (0, 0.01)], 6, 'bark_dark', cap0=False, shade=0.3).scale(0.75, 1.3, 1).rot(90, 0, 8).move(0.19, -0.2, 1.15))
        for (x, y, z), w, h in (((1.0, -0.2, 2.88), 0.34, 0.85), ((-0.72, 0.3, 2.85), 0.36, 0.95), ((-1.22, 0.36, 3.62), 0.24, 0.6), ((-0.15, 0.02, 3.6), 0.3, 0.7), ((0.12, 0.4, 3.85), 0.22, 0.5)):
            k.add(C.extrude([(-w / 2, 0.04), (-w * 0.42, -h * 0.55), (-w * 0.2, -h * 0.35), (0.02, -h), (w * 0.2, -h * 0.4), (w * 0.4, -h * 0.7), (w / 2, 0.04)], 0.05, 'moss', shade=0.5)
                  .grad(-h, 0.04, 0.22, -0.05).rot(0, 0, r.uniform(-30, 30)).move(x, y, z))                            # hanging lichen
        for a, z in ((2.6, 0.95), (3.1, 1.15), (2.2, 1.3)):          # shelf mushrooms
            k.add(C.cyl(0.19, 0.07, 0.09, 6, 'cloth_orange').move(0.1 + 0.22 * math.cos(a), 0.22 * math.sin(a), z))
    return dict(ao=0.4, ao_dist=0.8)


def ribbed(r, pts, radii, ribs, color='cactus'):
    """Tube with a star section: ridges light, grooves dark."""
    n = ribs * 2
    p = C.tube(pts, radii, n, color)
    for ring in range(len(pts)):
        if radii[ring] <= 0:
            continue
        off = sum(n if radii[q] > 0 else 1 for q in range(ring))
        for i in range(1, n, 2):
            p.v[off + i] = p.v[off + i].lerp(Vector(pts[ring]), 0.26)
    for i, f in enumerate(p.f):
        for j, vi in enumerate(f):
            groove = vi % 2 == 1 and vi < n * (len(pts) - 1)
            p.s[i][j] = 0.28 if groove else 0.66
    return p.jshade(r, 0.03)


@model('props', 'cactus', 800, lod=True)
def cactus(k, lod):
    r = k.r
    ribs = 5 if lod else 7
    body = [(0, 0, 0), (0.02, 0, 0.5), (0.03, 0, 1.4), (0.0, 0, 2.3), (0.0, 0, 2.75), (0, 0, 2.98)]
    rad = [0.30, 0.40, 0.42, 0.37, 0.24, 0]
    if lod:
        body, rad = [body[0], body[2], body[4], body[5]], [0.36, 0.44, 0.30, 0]
    k.add(ribbed(r, body, rad, ribs).grad(0, 3, -0.12, 0.08))
    arms = [([(0.3, 0, 1.15), (0.68, 0.02, 1.2), (0.84, 0.03, 1.5), (0.84, 0.03, 2.05), (0.83, 0.03, 2.3)], [0.16, 0.2, 0.21, 0.19, 0]),
            ([(-0.3, 0, 1.5), (-0.6, -0.06, 1.55), (-0.74, -0.08, 1.8), (-0.75, -0.08, 2.4), (-0.75, -0.08, 2.62)], [0.14, 0.17, 0.18, 0.16, 0])]
    for p, q in arms:
        if lod:
            p, q = [p[0], p[2], p[3], p[4]], [q[0], q[2], q[3], 0]
        k.add(ribbed(r, p, q, 3 if lod else 5))
    if not lod:
        for c, s in (((0.02, 0, 2.93), 1.5), ((0.83, 0.03, 2.26), 1.05), ((-0.75, -0.08, 2.57), 1.0)):   # blossoms
            for i in range(5):
                a = i * 72
                k.add(C.Part([(0, -0.05, 0), (0.2, 0, 0.12), (0, 0.05, 0), (0.05, 0, 0.09)], [(0, 1, 3), (1, 2, 3), (0, 2, 1)], 'petal_pink', 0.55).scale(s).rot(0, 0, a).move(*c))
            k.add(C.ico(0.05 * s, 0, 'petal_yellow').move(c[0], c[1], c[2] + 0.07 * s))
        for i in range(16):                                          # spine clusters on the ridges
            a = 2 * math.pi * (i % 7) / 7
            z = 0.45 + (i * 0.37) % 1.9
            d = Vector((math.cos(a), math.sin(a), 0.25))
            u = Vector((-d.y, d.x, 0)) * 0.022
            b = Vector((0, 0, z)) + Vector((d.x, d.y, 0)) * 0.36
            k.add(C.Part([b - u, b + u, b + Vector((0, 0, 0.04)), b + d * 0.2], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], 'bone', 0.7))
    return dict(ao=0.35, ao_dist=0.6)


def shard(r, w, d, h):
    """Ten-triangle stand-in for a crag in LOD meshes."""
    return C.lathe([(0.5, 0), (0.38, 1)], 4, 'rock', cap0=False, phase=r.uniform(0.3, 0.6)).scale(w * 1.25, d * 1.25, h).light(0.14).grad(0, h, -0.1, 0.12)


def strata(k):
    """Cool foot and warm sunlit crown, so boulders read as layered stone in every biome. The foot
    goes 0.4 m into the ground so no gap opens on slopes."""
    for p in k.parts:
        p.map(lambda q: Vector((q.x * 1.05, q.y * 1.05, -0.4)) if q.z < 0.06 else q)
    for n, p in enumerate(k.parts):
        for i, f in enumerate(p.f):
            up = p.normal(i).z
            if up > 0.8:
                p.c[i], p.s[i] = 'stone_pale', [0.52] * len(f)
            elif up > 0.35:
                p.c[i], p.s[i] = 'stone_pale', [min(0.9, q + 0.02) for q in p.s[i]]
            elif n == 1:
                p.c[i] = 'stone_dark'


@model('props', 'rock_a', 200, lod=True)
def rock_a(k, lod):
    r = k.r
    if lod:
        k.add(C.crag(r, 1.75, 1.55, 1.33, 5, 0.1, edge=0.2).move(0.1, 0.1, 0), shard(r, 1.0, 0.85, 0.84).rot(0, -5, 20).move(-0.6, -0.36, -0.03))
        strata(k)
        return dict(ao=0.45, ao_dist=0.8)
    k.add(C.crag(r, 1.75, 1.5, 1.33, 8, 0.12, rough=0.09).rot(0, 0, 15).move(0.1, 0.1, 0))
    k.add(C.crag(r, 1.05, 0.9, 0.86, 6, 0.3, rough=0.10).rot(5, -7, 40).move(-0.55, -0.32, -0.04))
    k.add(C.crag(r, 0.66, 0.58, 0.42, 5, 0.2).rot(-4, 6, 0).move(0.62, -0.62, -0.03))
    strata(k)
    return dict(ao=0.5, ao_dist=0.8)


@model('props', 'rock_b', 200, lod=True)
def rock_b(k, lod):
    r = k.r
    if lod:
        k.add(C.crag(r, 2.35, 2.2, 2.65, 6, 0.14, edge=0.14).move(0.2, 0.3, 0), shard(r, 1.6, 1.4, 1.72).rot(0, -5, 20).move(-0.7, -0.5, -0.05))
        strata(k)
        return dict(ao=0.45, ao_dist=1.2)
    k.add(C.crag(r, 2.3, 2.1, 2.65, 7, 0.14, edge=0.12, rough=0.09).move(0.2, 0.3, 0))
    k.add(C.crag(r, 1.7, 1.4, 1.75, 6, 0.25, edge=0.14, rough=0.10).rot(5, -5, 30).move(-0.65, -0.45, -0.06))
    k.add(C.crag(r, 1.25, 1.1, 0.95, 5, 0.25).rot(5, 7, 0).move(0.85, -0.85, -0.05))
    k.add(C.crag(r, 0.6, 0.55, 0.4, 5, 0.2).move(-0.25, -1.3, -0.03))
    strata(k)
    return dict(ao=0.5, ao_dist=1.2)


@model('props', 'bush', 250)
def bush(k, lod):
    r = k.r
    k.add(C.clump(r, (1.35, 1.25, 1.05), 7, 'leaf', 0.2).light(0.08).move(0.1, 0.05, 0.42))
    k.add(C.clump(r, (0.95, 0.9, 0.78), 6, 'leaf_dark', 0.22).light(0.08).move(-0.55, -0.12, 0.3))
    k.add(C.clump(r, (0.75, 0.72, 0.62), 5, 'leaf_lime', 0.22).light(0.08).move(0.5, -0.42, 0.25))
    puffs = list(k.parts)
    for a, z in ((-1.7, 0.62), (-0.9, 0.7), (-2.3, 0.42), (0.2, 0.72), (1.3, 0.66), (2.6, 0.45), (-1.2, 0.36)):
        d = Vector((math.cos(a), math.sin(a), 0))
        hit = C.surface(puffs, d * 2 + Vector((0, 0, z + 0.2)), Vector((0, 0, z - 0.1)))
        if hit:
            k.add(C.lathe([(0, -0.065), (0.07, 0.0), (0, 0.065)], 4, 'petal_red', shade=0.62).move(*(hit[0] + hit[1] * 0.02)))
    return dict(ao=0.45, ao_dist=0.6)


def blade(r, a, dist, h, w, lean, color, bent):
    """Grass blade with a triangular section."""
    d = Vector((math.cos(a), math.sin(a), 0))
    s = Vector((-d.y, d.x, 0)) * w
    b = d * dist
    tip = b + d * lean + Vector((0, 0, h))
    if not bent:
        p = C.Part([b - s, b + s, b - d * w * 0.9, tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], color)
    else:
        m = b + d * lean * 0.3 + Vector((0, 0, h * 0.62))
        p = C.Part([b - s * .8, b + s * .8, b - d * w * .8, m - s, m + s, m - d * w * .6, tip],
                   [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)], color)
    return p.grad(0, h, -0.3, 0.32)


@model('props', 'grass', 60)
def grass(k, lod):
    r = k.r
    for i in range(4):
        k.add(blade(r, 0.5 + i * 1.571 + r.uniform(-.3, .3), 0.07, r.uniform(0.55, 0.72), 0.055, r.uniform(0.26, 0.4), 'grass', True))
    for i in range(7):
        k.add(blade(r, i * 0.9 + r.uniform(-.3, .3), r.uniform(0.08, 0.24), r.uniform(0.28, 0.5), 0.05, r.uniform(0.06, 0.24), 'grass' if i % 3 else 'leaf_lime', False))
    return dict(ao=0)


@model('props', 'flower', 60)
def flower(k, lod):
    """Two open star flowers and a bud on one plant; petals are closed so the backs show too."""
    r = k.r
    for (x, y, h, s, c, cc, yaw) in ((0.03, -0.03, 0.60, 0.215, 'petal_yellow', 'cloth_orange', 0), (-0.2, 0.08, 0.42, 0.19, 'petal_violet', 'petal_yellow', 150)):
        k.add(blade(r, r.uniform(0, 6), 0, h, 0.034, 0.0, 'grass', False).move(x, y, 0))
        v = [(0, 0, 0.055)]
        for i in range(10):
            a = i * math.pi / 5
            q = s if i % 2 == 0 else s * 0.56
            v.append((q * math.cos(a), q * math.sin(a), 0.08 if i % 2 == 0 else 0.03))
        front = [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)]
        back = [(1 + (i - 1) % 10, 1 + (i + 1) % 10, 1 + i) for i in range(0, 10, 2)] + [(10, 8, 6, 4, 2)]
        p = C.Part(v, front + back, c, 0.62)
        for i in range(10):
            p.s[i] = [0.35, 0.75, 0.55] if i % 2 == 0 else [0.35, 0.55, 0.7]
        for i in range(10, 16):
            p.s[i] = [0.3] * len(p.f[i])
        p.join(C.lathe([(s * 0.34, 0.0), (0, 0.10)], 3, cc, cap0=False, shade=0.65).move(0, 0, 0.035))
        k.add(p.rot(24, 12 * (1 if x > 0 else -1), yaw).move(x, y, h - 0.02))
    k.add(blade(r, 0.3, 0, 0.36, 0.03, 0.0, 'grass', False).move(0.2, 0.1, 0),
          C.lathe([(0.055, 0), (0, 0.17)], 3, 'petal_pink', shade=0.62).rot(10, 12, 0).move(0.2, 0.1, 0.33))
    k.add(blade(r, 5.2, 0.04, 0.24, 0.075, 0.26, 'leaf', False))
    return dict(ao=0)
