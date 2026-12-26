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


def bowl(p, n, drop):
    """Gives a clump a faceted lower bowl instead of a flat underside (2n more triangles)."""
    D, bot = [1 + 2 * n + i for i in range(2 * n)], len(p.v) - 1
    del p.f[-2 * n:], p.c[-2 * n:], p.s[-2 * n:]
    I = []
    for i in range(n):
        q = (p.v[D[2 * i]] + p.v[D[2 * i + 1]]) / 2
        I.append(len(p.v))
        p.v.append(Vector((q.x * 0.58, q.y * 0.58, q.z - drop * 0.72)))
    p.v[bot].z = min(q.z for q in p.v) - drop * 0.28
    for i in range(n):
        j, d0, d1, d2 = (i + 1) % n, D[2 * i], D[2 * i + 1], D[(2 * i + 2) % (2 * n)]
        for f, q in (((d0, I[i], d1), 0.30), ((d1, I[i], I[j]), 0.24), ((d1, I[j], d2), 0.34), ((I[i], bot, I[j]), 0.2)):
            p.f.append(f)
            p.c.append(p.c[0])
            p.s.append([q] * 3)
    return p


@model('props', 'tree_oak', 900, lod=True)
def tree_oak(k, lod):
    r = k.r
    n = 4 if lod else 7
    bark = lambda pts, rad, m=n: k.add(C.tube(pts, rad, m, 'bark', caps=False).jshade(r, 0.07))
    if lod:
        bark([(0, 0, 0), (0.12, 0.05, 1.6), (-0.1, 0.0, 4.6)], [0.46, 0.34, 0.17])
        bark([(0.1, 0.03, 1.8), (0.65, -0.15, 2.7), (1.6, -0.4, 4.45)], [0.22, 0.17, 0.035], 3)
        bark([(0.05, 0.1, 2.2), (-1.6, 0.6, 4.4)], [0.2, 0.05], 3)
    else:                                                        # every limb ends inside its puff
        bark([(0, 0, 0), (0.03, 0.0, 0.5), (0.16, 0.06, 1.3), (0.12, 0.05, 2.1), (-0.12, 0.0, 3.0), (-0.3, 0.05, 4.9)], [0.50, 0.40, 0.34, 0.33, 0.24, 0.10])
        bark([(0.12, 0.02, 1.85), (0.62, -0.15, 2.65), (1.2, -0.28, 3.45), (1.65, -0.42, 4.5)], [0.24, 0.18, 0.12, 0.035], 6)
        bark([(0.05, 0.1, 2.2), (-0.7, 0.42, 2.85), (-1.3, 0.62, 3.6), (-1.68, 0.72, 4.4)], [0.2, 0.15, 0.10, 0.035], 5)
        bark([(0.0, 0.0, 2.7), (0.22, 0.8, 3.5), (0.35, 1.6, 4.7)], [0.16, 0.12, 0.035], 5)
        bark([(-0.12, -0.05, 2.9), (-0.4, -0.75, 3.6), (-0.55, -1.35, 4.5)], [0.14, 0.10, 0.03], 4)
        roots(k, 5, 0.46, 0.42, 0.7)
        k.add(C.lathe([(0.17, 0), (0.12, 0.05), (0.0, 0.02)], 6, 'bark_dark').rot(90, 0, 0).rot(0, 0, 12).move(0.1, -0.29, 1.45))   # knot
    puffs = [((-0.25, 0.1, 5.75), (3.3, 3.1, 2.3), 'leaf'), ((1.65, -0.45, 4.55), (2.7, 2.5, 1.9), 'leaf'),
             ((-1.7, 0.75, 4.35), (2.7, 2.6, 1.9), 'leaf_dark'), ((0.35, 1.7, 4.7), (2.6, 2.3, 1.9), 'leaf_dark'),
             ((-0.55, -1.45, 4.5), (2.5, 2.2, 1.8), 'leaf'), ((0.75, -0.1, 6.35), (1.9, 1.8, 1.4), 'leaf_lime'),
             ((1.35, 1.0, 5.45), (1.9, 1.8, 1.4), 'leaf'), ((-1.55, -0.55, 5.3), (1.8, 1.7, 1.3), 'leaf_lime'),
             ((0.95, -1.55, 3.95), (1.35, 1.25, 0.95), 'leaf_dark'), ((-2.35, -0.1, 3.95), (1.2, 1.2, 0.9), 'leaf')]
    if lod:
        puffs = [((-0.2, 0.1, 5.7), (3.9, 3.7, 2.7), 'leaf'), ((1.5, -0.5, 4.5), (3.0, 3.0, 2.1), 'leaf'), ((-1.55, 0.2, 4.35), (3.2, 3.6, 2.1), 'leaf_dark'), ((0.45, 1.5, 4.6), (2.9, 2.6, 2.0), 'leaf_dark'),
                 ((0.55, -0.1, 6.35), (2.2, 2.1, 1.5), 'leaf_lime')]
    for i, (c, s, col) in enumerate(puffs):
        m = (6 if i < 1 else 5 if i < 4 else 4) if lod else (9 if i == 0 else 8 if i < 5 else 6)
        p = C.clump(r, s, m, col, 0.15)
        if lod:
            p.v[-1].z -= 0.3 if i < 4 else 0
        elif i < 5:
            bowl(p, m, 0.4)
        k.add(p.light(0.09).rot(r.uniform(-8, 8), r.uniform(-8, 8), 0).move(*c))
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
    # upright to head height, so the trunk fills its collider (r = 0.34); all the lean is above that
    low = [Vector((0.0, 0, 0)), Vector((0.02, 0, 1.15)), Vector((0.06, 0, 2.3))]
    crown = C.bez([low[-1], (0.10, 0, 3.2), (1.05, 0.06, 4.1), (1.35, 0.06, 6.3)], 2 if lod else 6)
    pts = ([low[0]] if lod else low[:-1]) + crown
    seg = len(pts) - 1
    if lod:
        k.add(C.tube(pts, [0.39, 0.34, 0.24, 0.17], 5, 'bark_pale'))
    else:
        for i in range(seg):                                     # overlapping flared rings
            t = max(0.0, (i - 1.0) / (seg - 1))
            q = C.lerp(0.355, 0.175, t ** 0.75)
            d = pts[i + 1] - pts[i]
            for h in ((0, 0.5), (0.5, 1)) if i < 2 else ((0, 1),):
                a, b = pts[i].lerp(pts[i + 1], h[0]), pts[i].lerp(pts[i + 1], h[1])
                p = C.lathe([(q * 0.86, 0), (q * 1.10, 1.0)], 7, 'bark_pale', cap0=False, phase=r.uniform(0, 1))
                ln = (b - a).length
                p.scale(1, 1, ln + 0.05).grad(0, ln, -0.22, 0.12).jshade(r, 0.05)
                k.add(p.aim(a, b))
        for i in range(5):
            a = i * 1.257
            k.add(C.rock(r, (0.34, 0.3, 0.26), 9, 'sand', 1).move(math.cos(a) * 0.40, math.sin(a) * 0.40, -0.04))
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


def arc(r, a0, a1, n, R, inner=()):
    """Outline of a rock mass: n corners near the collider circle from a0 to a1 degrees, then inner
    points hidden in the neighbouring stones. Few, uneven corners keep it a rock and not a drum;
    their radius is chosen so that the flat sides swing around R by about 10 %."""
    step = (a1 - a0) / (n - 1)
    grow = 2 / (1 + math.cos(math.radians(step / 2)))
    out = []
    for i in range(n):
        end = i in (0, n - 1)
        a = math.radians(a0 + step * (i + (0 if end else r.uniform(-0.2, 0.2))))
        q = R * (0.84 if end else grow * r.uniform(0.97, 1.05))               # ends pulled in: a seam
        out.append((q * math.cos(a), q * math.sin(a)))
    return out + list(inner)


def mass(r, pts, h, edge=0.15, cut=(), tilt=(0, 0), color='rock', mid=(0.5,), inset=0.13, deep=0.42, rough=0.035):
    """Steep-sided stone on the outline pts (counter-clockwise). h = height at the origin, tilt =
    slope of the top along x and y, cut = corners taken off by one large facet, mid = heights of
    extra rings. 2 triangles per outline point and ring."""
    m = len(pts)
    c = Vector((sum(p[0] for p in pts) / m, sum(p[1] for p in pts) / m, 0))
    top = lambda q: h + q.x * tilt[0] + q.y * tilt[1]
    v, sh = [], []
    for z in (0.0,) + tuple(mid):
        for x, y in pts:
            q = Vector((x, y, 0)) * (r.uniform(1 - rough, 1 + rough) if z else 1.02)
            v.append(Vector((q.x, q.y, (z + (r.uniform(-0.13, 0.13) if z else 0)) * h)))
    for ring in (0, 1):
        for i, (x, y) in enumerate(pts):
            q = Vector((x, y, 0))
            big = r.uniform(0.35, 1.7)                                       # some rims sharp, some worn
            if ring:
                q -= (q - c).normalized() * inset * (3.4 if i in cut else big)
                z = top(q)
            else:
                z = top(q) - edge * big - (deep if i in cut else 0)
            v.append(Vector((q.x, q.y, z)))
    f, n = [], len(mid) + 2
    for g in range(n):
        for i in range(m):
            a, b = g * m + i, g * m + (i + 1) % m
            f += [(a, b, b + m), (a, b + m, a + m)] if (i + g) % 2 else [(a, b, a + m), (b, b + m, a + m)]
            sh += [0.14 if g == n - 1 else 0.0] * 2
    f.append(tuple(range(n * m, (n + 1) * m)))
    p = C.Part(v, f, color).light(0.15).jshade(r, 0.05).grad(0, h, -0.14, 0.08)
    for i, x in enumerate(sh):
        p.s[i] = [q + x for q in p.s[i]]
    return p


def strata(k):
    """Cool second stone and warm sunlit crowns, so boulders read as layered stone in every biome.
    The foot goes 0.4 m into the ground so no gap opens on slopes."""
    for p in k.parts:
        p.map(lambda q: Vector((q.x * 1.05, q.y * 1.05, -0.4)) if q.z < 0.06 else q)
    for n, p in enumerate(k.parts):
        for i, f in enumerate(p.f):
            up = p.normal(i).z
            if n == 1:
                p.c[i] = 'stone_dark'
            if up > 0.9:
                p.c[i], p.s[i] = 'stone_pale', [0.55 - 0.05 * n] * len(f)
            elif up > 0.45 and n != 1:
                p.c[i], p.s[i] = 'stone_warm', [min(0.9, q + 0.04) for q in p.s[i]]
            elif up > 0.45:
                p.s[i] = [min(1.0, q + 0.22) for q in p.s[i]]


@model('props', 'rock_a', 260, lod=True)
def rock_a(k, lod):
    """Low cover: three stones wedged together with stepped tops. Fills its collider (circle
    r = 1.05, h = 1.35, players stand on it)."""
    r = k.r
    R = 1.05
    if lod:
        k.add(mass(r, arc(r, -78, 100, 4, R, [(-0.35, 0.2)]), 1.36, 0.14, (), (0.02, 0.03), mid=(), inset=0.12),
              mass(r, arc(r, 185, 295, 3, R, [(0.2, 0.1), (-0.2, 0.3)]), 1.16, 0.12, (), (0.05, 0.0), mid=(), inset=0.12),
              mass(r, arc(r, 75, 200, 3, R, [(0.1, -0.2)]), 1.26, 0.12, (), (0.0, -0.03), mid=(), inset=0.12))
        strata(k)
        return dict(ao=0.45, ao_dist=0.8)
    k.add(mass(r, arc(r, -80, 102, 5, R, [(-0.4, 0.3), (-0.3, -0.3)]), 1.36, 0.12, (1,), (0.03, 0.04), inset=0.10, deep=0.24))
    k.add(mass(r, arc(r, 183, 296, 4, R, [(0.25, 0.0), (-0.2, 0.3)]), 1.17, 0.12, (2,), (0.08, 0.05), inset=0.10, deep=0.16))
    k.add(mass(r, arc(r, 78, 200, 4, R, [(0.0, -0.3), (0.3, 0.1)]), 1.27, 0.12, (1,), (0.05, -0.03), inset=0.10, deep=0.15))
    k.add(C.crag(r, 0.62, 0.5, 0.42, 5, 0.2).rot(-4, 6, 0).move(0.62, -0.86, -0.03))
    k.add(C.crag(r, 0.42, 0.36, 0.24, 5, 0.2).move(-0.98, 0.42, -0.03))
    strata(k)
    return dict(ao=0.6, ao_dist=0.8)


@model('props', 'rock_b', 260, lod=True)
def rock_b(k, lod):
    """The main cover rock: a split crag with stepped tops. Fills its collider (circle r = 1.7,
    h = 2.7, players stand on it)."""
    r = k.r
    R = 1.7
    if lod:
        k.add(mass(r, arc(r, -42, 128, 4, R, [(-0.7, 0.3), (-0.5, -0.6)]), 2.74, 0.24, (1,), (0.03, 0.07), mid=(), inset=0.18, deep=0.3),
              mass(r, arc(r, 185, 282, 3, R, [(0.4, 0.0), (-0.3, 0.5)]), 2.32, 0.2, (), (0.06, 0.02), mid=(), inset=0.18),
              mass(r, arc(r, 108, 200, 3, R, [(0.0, -0.4), (0.4, 0.4)]), 2.55, 0.2, (), (0.05, -0.05), mid=(), inset=0.18),
              mass(r, arc(r, 264, 328, 3, R, [(0.4, 0.2)]), 2.0, 0.2, (), (0.0, 0.09), mid=(), inset=0.18))
        strata(k)
        return dict(ao=0.45, ao_dist=1.2)
    k.add(mass(r, arc(r, -44, 130, 5, R, [(-0.75, 0.45), (-0.5, -0.6)]), 2.76, 0.2, (1,), (0.04, 0.08), inset=0.16, deep=0.55))
    k.add(mass(r, arc(r, 182, 284, 4, R, [(0.45, 0.0), (-0.3, 0.5)]), 2.32, 0.18, (1,), (0.10, 0.05), inset=0.15, deep=0.3))
    k.add(mass(r, arc(r, 106, 204, 4, R, [(0.0, -0.5), (0.5, 0.3)]), 2.56, 0.18, (2,), (0.07, -0.06), inset=0.15, deep=0.35))
    k.add(mass(r, arc(r, 262, 330, 3, R, [(0.7, 0.4), (0.0, 0.0)]), 1.98, 0.18, (1,), (0.05, 0.10), inset=0.15, deep=0.25))
    k.add(C.crag(r, 0.95, 0.8, 0.62, 5, 0.22).rot(4, 6, 10).move(1.2, -1.25, -0.05))
    k.add(C.crag(r, 0.6, 0.5, 0.36, 5, 0.2).move(-0.35, -1.7, -0.03))
    strata(k)
    return dict(ao=0.6, ao_dist=1.2)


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


def blade(r, a, dist, h, w, lean, color, bends=(), root=-0.3, tip=0.32):
    """Grass blade with a triangular section that leans outwards in the direction a. bends = heights
    (0..1) of extra rings; the blade then curves over in as many small steps."""
    d = Vector((math.cos(a), math.sin(a), 0))
    s = Vector((-d.y, d.x, 0)) * w
    curve = lambda t: d * (dist + lean * (t ** 2.1 if bends else t)) + Vector((0, 0, h * (t - 0.10 * t ** 3 if bends else t)))
    v, f = [], []
    for i, t in enumerate((0,) + tuple(bends)):
        q = (0.8 if i == 0 else 1.0 - 0.45 * t) if bends else 1.0
        v += [curve(t) - s * q, curve(t) + s * q, curve(t) - d * w * 0.8 * q]
        if i:
            b = 3 * i - 3
            f += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4), (b + 2, b, b + 3, b + 5)]
    b = len(v) - 3
    v.append(curve(1))
    f += [(b, b + 1, b + 3), (b + 1, b + 2, b + 3), (b + 2, b, b + 3)]
    return C.Part(v, f, color).grad(0, h, root, tip)


@model('props', 'grass', 90)
def grass(k, lod):
    """Drawn thousands of times: 2 curved tall blades, 4 bent middle ones, 8 short straight ones."""
    r = k.r
    for a, h, ln in ((0.7, 0.74, 0.34), (3.6, 0.66, 0.38)):
        k.add(blade(r, a, 0.05, h, 0.052, ln, 'grass', (0.42, 0.74), -0.42, 0.26))
    for i in range(4):
        k.add(blade(r, 2.1 + i * 1.571 + r.uniform(-.25, .25), 0.09, r.uniform(0.46, 0.54), 0.05, r.uniform(0.24, 0.32), 'grass' if i % 2 else 'leaf', (0.55,), -0.42, 0.24))
    for i in range(8):                                           # short ones close the gaps at the root
        k.add(blade(r, i * 2.4 + r.uniform(-.2, .2), 0.03 + 0.022 * i, r.uniform(0.25, 0.36), 0.048, r.uniform(0.05, 0.14), 'grass' if i % 4 else 'leaf_lime', (), -0.42, 0.16))
    return dict(ao=0)


def leaflet(a, ln, w, rise, color='leaf'):
    """Broad folded leaf growing from the origin towards a (radians); closed, 6 triangles."""
    v = [(0, 0, 0), (ln * 0.5, -w, rise * 0.95), (ln * 0.46, 0, rise * 0.62), (ln * 0.5, w, rise * 0.95), (ln, 0, rise * 0.7)]
    p = C.Part(v, [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3), (0, 4, 1), (0, 3, 4)], color)
    p.s = [[0.24, 0.62, 0.44], [0.24, 0.44, 0.62], [0.62, 0.86, 0.5], [0.5, 0.86, 0.62], [0.2, 0.4, 0.3], [0.2, 0.3, 0.4]]
    return p.rot(0, 0, math.degrees(a))


@model('props', 'flower', 130)
def flower(k, lod):
    """Two double star flowers and a bud from one root in a rosette of leaves; all petals closed."""
    r = k.r
    for (x, y, h, s, c, cc, tx, ty) in ((0.07, -0.05, 0.60, 0.205, 'petal_yellow', 'cloth_orange', 27, 16), (-0.13, 0.03, 0.43, 0.185, 'petal_violet', 'petal_yellow', 20, -28)):
        foot = Vector((x * 0.25, y * 0.25, 0))
        k.add(C.tube([foot, (x, y, h)], [0.026, 0.016], 3, 'grass', caps=False).grad(0, h, -0.35, 0.1))
        v = [(0, 0, 0.03)]
        for i in range(10):
            a = i * math.pi / 5
            q = s if i % 2 == 0 else s * 0.5
            v.append((q * math.cos(a), q * math.sin(a), 0.075 if i % 2 == 0 else 0.03))
        front = [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)]
        back = [(1 + (i - 1) % 10, 1 + (i + 1) % 10, 1 + i) for i in range(0, 10, 2)] + [(10, 8, 6, 4, 2)]
        p = C.Part(v, front + back, c, 0.62)
        for i in range(10):
            p.s[i] = [0.28, 0.72, 0.42] if i % 2 == 0 else [0.28, 0.42, 0.62]
        for i in range(10, 16):
            p.s[i] = [0.3] * len(p.f[i])
        for i in range(4):                                       # short inner petals standing up
            a = math.radians(i * 90 + 36)
            e, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            q = [e * s * 0.10 - t * s * 0.26 + Vector((0, 0, 0.045)), e * s * 0.10 + t * s * 0.26 + Vector((0, 0, 0.045)), e * s * 0.60 + Vector((0, 0, 0.115))]
            g = C.Part(q + [v + e * 0.004 - Vector((0, 0, 0.004)) for v in q], [(0, 2, 1), (3, 4, 5)], c)   # the back lies just behind
            g.s = [[0.62, 0.95, 0.62], [0.35, 0.5, 0.35]]
            p.join(g)
        p.join(C.lathe([(s * 0.27, 0.04), (0, 0.125)], 3, cc, cap0=False, shade=0.68))
        p.join(C.lathe([(0.018, -0.055), (s * 0.42, 0.028)], 3, 'leaf', cap0=False, cap1=False, shade=0.42))    # calyx
        k.add(p.rot(tx, ty, 0).move(x, y, h))
    bud = Vector((0.13, 0.11, 0.36))
    k.add(C.tube([(0.03, 0.03, 0), bud], [0.022, 0.014], 3, 'grass', caps=False).grad(0, 0.36, -0.35, 0.1))
    k.add(C.lathe([(0.012, -0.03), (0.055, 0.02), (0, 0.15)], 3, 'petal_pink', cap0=False, shade=0.62).rot(-8, 14, 0).move(*bud))
    for a, ln, w, z in ((-1.9, 0.30, 0.085, 0.13), (-0.45, 0.27, 0.08, 0.17), (0.9, 0.28, 0.08, 0.12), (2.2, 0.26, 0.075, 0.18), (3.35, 0.29, 0.08, 0.11)):
        k.add(leaflet(a, ln, w, z, 'leaf'))
    return dict(ao=0)
