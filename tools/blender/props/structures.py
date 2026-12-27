"""Ruins, huts, watchtower and other standing structures."""
import math

import common as C
from mathutils import Vector
from . import model


def moss(r, sx, sy, h=0.07, n=7, color='moss'):
    """Low moss cushion on z = 0."""
    ph = r.uniform(0, 6)
    rad = [r.uniform(0.75, 1.1) for _ in range(n)]
    v = [(q * math.cos(ph + 2 * math.pi * i / n) * sx / 2, q * math.sin(ph + 2 * math.pi * i / n) * sy / 2, -0.03) for i, q in enumerate(rad)]
    v += [(x * 0.72, y * 0.72, h * r.uniform(0.8, 1.1)) for x, y, _ in v] + [(0, 0, h * 1.25)]
    f = [q for i in range(n) for q in ((i, (i + 1) % n, n + (i + 1) % n, n + i), (n + i, n + (i + 1) % n, 2 * n))] + [tuple(reversed(range(n)))]
    return C.Part(v, f, color).jshade(r, 0.08).light(0.1)


def ivy(r, width, drop, n=4, color='moss', depth=0.05):
    """Ragged creeper hanging from z = 0 on a wall facing -Y."""
    top, bot = [], []
    for i in range(n + 1):
        top.append((width * (i / n - 0.5), 0.03))
    for i in range(2 * n, -1, -1):
        d = drop * r.uniform(0.7, 1.0) * (1 - 0.35 * abs(i / n - 1)) if i % 2 else drop * r.uniform(0.2, 0.42)
        bot.append((width * (i / (2 * n) - 0.5), -d))
    poly = bot[::-1] + top[::-1]                       # counter-clockwise seen from the front
    p = C.extrude(poly, depth, color).jshade(r, 0.03)
    return p.grad(-drop, 0, 0.2, -0.05)


def shingles(r, b_half, t_half, b, t, rows, n, color, thick=0.07, lod=0, closed=True):
    """One roof side facing -Y: rows of slabs on the trapezoid from (b_half, b=(y, z)) at the eave
    up to (t_half, t=(y, z)) at the top."""
    out = []
    b, t = Vector((0, *b)), Vector((0, *t))
    slope = t - b
    ang = math.degrees(math.atan2(slope.z, slope.y))
    ln = slope.length / rows
    for j in range(rows):
        u0, u1 = j / rows, (j + 1) / rows
        c = b.lerp(t, (u0 + u1) / 2)
        half = C.lerp(b_half, t_half, u0 + 0.1 / rows)
        m = max(1, round(n * half / b_half))
        for i in range(m):
            w = 2 * half / m
            x = -half + w * (i + 0.5)
            le = ln * 1.28 + (0 if lod else r.uniform(-0.05, 0.05))
            p = C.box((w * (1.0 if lod else r.uniform(0.90, 0.97)), le, thick), color)
            edge = closed and (lod or j == rows - 1 or t_half < b_half or (t_half == b_half and i in (0, m - 1)))
            p.drop(*(() if edge and not (lod and j) else ('+y', '-z') if j and i not in (0, m - 1) else ('+y',)))
            if t_half < b_half and i in (0, m - 1):       # follow the hip
                s = 1 if i else -1
                cut = (C.lerp(b_half, t_half, u0) - C.lerp(b_half, t_half, u1)) * 1.1
                p.map(lambda q: Vector((q.x - s * (cut if q.y > 0 and q.x * s > 0 else 0), q.y, q.z)))
            p.rot(ang + 6, 0, 0 if lod else r.uniform(-2.2, 2.2)).move(x, c.y + ln * 0.1, c.z + thick * 0.55 + (0 if lod else r.uniform(-0.012, 0.012)))
            out.append(p)
            d = r.uniform(-0.12, 0.12)
            for s_ in p.s:
                for q in range(len(s_)):
                    s_[q] += d
    return out


def four(k, parts):
    """Adds the parts rotated to all four sides."""
    for a in range(4):
        k.add(*[p.copy().rot(0, 0, 90 * a) for p in parts])


def post(a, b, w, color='wood', bevel=0.03, d=None):
    """Square timber from a to b."""
    ln = (Vector(b) - Vector(a)).length
    p = C.beam(w, d or w, ln, color, bevel, True) if bevel else C.box((w, d or w, ln), color).move(0, 0, ln / 2)
    return p.aim(a, b)


def glyph(k, strokes, x, y, z, s, color='e_cyan', w=0.075, d=0.05):
    """Rune made of straight strokes ((x0, z0), (x1, z1)) on a face at depth y looking to -Y."""
    for (a, b) in strokes:
        a, b = Vector((x + a[0] * s, y, z + a[1] * s)), Vector((x + b[0] * s, y, z + b[1] * s))
        dr = b - a
        ln = dr.length + w * 0.8
        k.add(C.box((ln, d, w), color, shade=0.55).drop('+y').rot(0, -math.degrees(math.atan2(dr.z, dr.x)), 0).move(*((a + b) / 2)))


@model('props', 'ruin_wall', 1600, lod=True)
def ruin_wall(k, lod):
    """4 m wall module, tiles end to end, walkable top at 3.2. A blind arch with an inlaid emblem
    gives both faces a focus."""
    r = k.r
    bev = 0 if lod else 0.055
    k.add(C.box((3.9, 0.60, 2.84), 'stone_dark', shade=0.3).drop('-z', '+z').move(0, 0, 1.42))
    ax, half = 0.35, 0.66                                        # arch centre and half width
    z, gap, spring = 0.0, 0.03, 1.42
    fallen = ((3, 0),)
    for c, h in enumerate((0.62, 0.6, 0.56, 0.56, 0.50)):
        runs = [(-2.0, ax - half), (ax + half, 2.0)] if c < 4 else [(-2.0, 2.0)]
        i = 0
        for x0, x1 in runs:
            n = max(1, round((x1 - x0) / 0.86) + (1 if (c % 2 and x1 - x0 > 1.2) else 0))
            ws = [r.uniform(0.8, 1.2) for _ in range(n)]
            if c % 2 and n > 1:
                ws[0] *= 0.6
            x = x0
            for w in ws:
                w = w / sum(ws) * (x1 - x0)
                if (c, i) not in fallen:
                    col = r.choice(('stone_pale', 'stone_pale', 'stone_pale', 'stone_warm'))
                    t = 0.9 if c == 0 else r.uniform(0.76, 0.86)
                    p = C.box((w - gap, t, h - gap), col).drop('-z') if lod else C.brick(w - gap, t, h - gap, col, bev, True)
                    p.jitter(r, 0.012).jshade(r, 0.03).grad(-h / 2, h / 2, -0.05, 0.03)
                    d = r.uniform(-0.09, 0.06)
                    p.s = [[q + d for q in s_] for s_ in p.s]
                    k.add(p.move(x + w / 2, r.uniform(-0.015, 0.015), z + h / 2))
                x += w
                i += 1
        z += h
    face = []
    m = 3 if lod else 7
    for i in range(m):                                           # voussoirs
        a0, a1 = math.pi * i / m + 0.02, math.pi * (i + 1) / m - 0.02
        o = 1.0 if i == m // 2 else 0.93
        poly = [(q * math.cos(t), q * math.sin(t)) for q, t in ((half - 0.04, a0), (o, a0), (o, a1), (half - 0.04, a1))]
        face.append(C.extrude(poly, 0.18 if i != m // 2 else 0.24, 'stone_warm' if i % 2 else 'stone_pale', shade=0.6).drop('+y').move(ax, -0.40, spring))
    if not lod:
        for s_ in (-1, 1):
            face.append(C.brick(0.2, 0.18, spring - 0.02, 'stone_pale', 0.04).move(ax + s_ * (half - 0.06), -0.38, spring / 2))
        disc = [(0.34 * math.cos(math.pi * i / 5), 0.34 * math.sin(math.pi * i / 5)) for i in range(10)]
        face.append(C.extrude(disc, 0.05, 'verdigris', shade=0.5).drop('+y').move(ax, -0.31, 1.36))
        face.append(C.extrude([(q * math.cos(math.pi * i / 6 + math.pi / 2), q * math.sin(math.pi * i / 6 + math.pi / 2)) for i in range(12) for q in ((0.29, 0.13)[i % 2],)], 0.06, 'gold', shade=0.6).drop('+y').move(ax, -0.33, 1.36))
        face.append(C.brick(1.02, 0.14, 0.16, 'stone_warm', 0.04).move(ax, -0.36, 0.72))
    else:                                                        # keep the emblem readable at a distance
        for q, n, y, c in ((0.33, 6, -0.31, 'verdigris'), (0.21, 4, -0.33, 'gold')):
            face.append(C.extrude([(q * math.cos(2 * math.pi * i / n + math.pi / 2), q * math.sin(2 * math.pi * i / n + math.pi / 2)) for i in range(n)], 0.05, c, shade=0.55).drop('+y').move(ax, y, 1.36))
    for a in (0, 180):
        q = [p.copy() for p in face]
        if a:
            q = [p.move(-2 * ax, 0, 0) for p in q]
        k.add(*[p.rot(0, 0, a) for p in q])
    for x, w, zt, t in ((-1.42, 1.14, 3.2, 0), (-0.27, 1.12, 3.2, 1.0), (0.83, 1.02, 3.2, -0.8), (1.68, 0.62, 3.0, 6)):   # coping
        k.add(C.box((w, 0.94, 0.38), 'stone_pale', bevel=bev * 1.4).jitter(r, 0.012).jshade(r, 0.03).rot(0, t, 0).move(x, 0, zt - 0.19))
    if not lod:
        for s_ in (0, 180):
            k.add(ivy(r, 1.0, 1.15, 4).move(-1.25, -0.5, 3.08).rot(0, 0, s_), ivy(r, 0.5, 0.6, 3, 'leaf_dark').move(-0.62, -0.49, 3.05).rot(0, 0, s_))
        k.add(moss(r, 1.1, 0.8).move(-1.0, 0, 3.17), moss(r, 0.6, 0.6).move(0.9, 0.05, 3.17))
        for x, y, s_ in ((1.05, -0.56, 0.42), (1.5, -0.5, 0.26), (-0.9, 0.56, 0.36)):
            k.add(C.crag(r, s_, s_ * 0.8, s_ * 0.6, 5, 0.1, 'stone_pale').rot(r.uniform(-8, 8), r.uniform(-8, 8), 0).move(x, y, -0.02))
    else:
        for y in (-0.47, 0.47):
            k.add(C.box((1.0, 0.05, 0.6), 'moss', shade=0.5).move(-1.25 * (1 if y < 0 else -1), y, 2.78))
    return dict(ao=0.55, ao_dist=0.7)


@model('props', 'ruin_pillar', 800, lod=True)
def ruin_pillar(k, lod):
    r = k.r
    n = 4 if lod else 7
    bev = 0 if lod else 0.05
    k.add(C.box((1.24, 1.24, 0.34), 'stone_pale', bevel=bev).move(0, 0, 0.17))
    k.add(C.lathe([(0.62, 0.34), (0.6, 0.46), (0.5, 0.58)], 8 if lod else 10, 'stone_pale', cap0=False, cap1=False, shade=0.55))
    z = 0.55
    for i, h in enumerate((1.05, 1.0, 0.9, 0.55)):           # fluted drums, slightly out of line
        q = C.lerp(0.55, 0.46, i / 3)
        m = 2 * n
        p = C.lathe([(q, 0), (q * 1.0, h)] if lod else [(q, 0), (q * 0.99, h - 0.07), (q * 0.88, h)], 8 if lod else m, 'stone_warm' if i == 1 else 'stone_pale', cap0=False, phase=r.uniform(0, 1))
        if not lod:
            for j in range(len(p.v)):
                if j % 2:
                    p.v[j] = Vector((p.v[j].x * 0.84, p.v[j].y * 0.84, p.v[j].z))
            for j, f in enumerate(p.f):
                p.s[j] = [0.30 if vi % 2 else 0.64 for vi in f]
        p.jshade(r, 0.03).rot(0, 0, i * 13).move(r.uniform(-0.03, 0.03), r.uniform(-0.03, 0.03), z)
        k.add(p)
        z += h
    k.add(C.lathe([(0.47, 0), (0.62, 0.24)], 6 if lod else 10, 'stone_pale', cap0=False, shade=0.58).move(0, 0, z - 0.02))
    k.add(C.box((1.24, 1.24, 0.32), 'stone_pale', bevel=bev).jitter(r, 0.015).rot(0, 0, 3).move(0, 0, 4.44))
    if lod:
        k.add(C.box((0.7, 0.05, 0.55), 'moss', shade=0.52).move(-0.1, -0.64, 4.3), C.lathe([(0.55, 0), (0.55, 0.06)], 6, 'verdigris', cap0=False).move(0, 0, 3.98), moss(r, 1.1, 0.9, 0.09, 5).move(0.05, -0.12, 4.57))
        return dict(ao=0.5, ao_dist=0.6)
    for zz, q in ((0.56, 0.60), (3.94, 0.53)):                    # bronze collars
        k.add(C.lathe([(q - 0.08, 0), (q, 0.02), (q, 0.09), (q - 0.08, 0.12)], 10, 'verdigris', cap0=False, cap1=False, shade=0.6).move(0, 0, zz))
    k.add(moss(r, 1.1, 0.9, 0.09, 8).move(0.05, -0.12, 4.57), ivy(r, 0.7, 1.0, 4).move(-0.1, -0.66, 4.55))
    vine = [Vector((0.6 * math.cos(t * 1.15 - 2.4), 0.6 * math.sin(t * 1.15 - 2.4), 0.3 + 0.42 * t)) for t in range(8)]        # creeper winding up
    k.add(C.tube(vine, [0.05] * 7 + [0], 3, 'leaf_dark', caps=False).shade(0.45))
    for i in range(1, 8):
        o = vine[i] * 1.0
        d = Vector((o.x, o.y, 0)).normalized()
        t = Vector((-d.y, d.x, 0))
        for s_ in (-1, 1):
            base = o + t * s_ * 0.02
            k.add(C.Part([base, base + t * s_ * 0.11 + Vector((0, 0, 0.09)) + d * 0.05, base + t * s_ * 0.24 + Vector((0, 0, -0.03)) + d * 0.03, base + t * s_ * 0.1 + Vector((0, 0, -0.1)) + d * 0.05],
                         [(0, 1, 2, 3)[::-s_]], 'moss' if s_ > 0 else 'leaf_dark', 0.55).jshade(r, 0.1).lining('leaf_dark', 0.3))
    k.add(C.crag(r, 0.4, 0.34, 0.26, 5, 0.2, 'stone_pale').move(0.6, -0.55, -0.02), C.crag(r, 0.26, 0.24, 0.16, 5, 0.2, 'stone_pale').move(-0.62, -0.5, -0.02))
    return dict(ao=0.5, ao_dist=0.7)


def window(k, x, y, z, rot, w=0.8, h=0.75, lod=0, box=True):
    """Lit window with shutters on a wall facing -Y (before rot degrees about Z)."""
    P = [C.box((w, 0.08, h), 'e_window', shade=0.5).drop('+y')]
    if not lod:
        P += [C.box((0.07, 0.12, h), 'wood_dark').drop('+y', '+z', '-z').move(0, -0.01, 0), C.box((w, 0.12, 0.07), 'wood_dark').drop('+y', '+x', '-x').move(0, -0.01, 0.02)]
        P += [C.box((w + 0.26, 0.2, 0.13), 'wood').drop('+y').move(0, -0.02, h / 2 + 0.05), C.box((w + 0.3, 0.26, 0.12), 'wood', shade=0.6).drop('+y').move(0, -0.04, -h / 2 - 0.05)]
    for s in (-1, 1):
        P.append(C.box((w * 0.46, 0.08, h * 1.02), 'cloth_teal').drop('+y').rot(0, 0, s * 14).move(s * (w * 0.76), -0.09, 0))
        if not lod:
            P.append(C.box((w * 0.34, 0.05, 0.07), 'cloth_teal', shade=0.78).drop('+y').rot(0, 0, s * 14).move(s * (w * 0.76), -0.14, 0.2))
    if box and not lod:
        P.append(C.box((w * 1.05, 0.24, 0.17), 'wood_dark').drop('+y').move(0, -0.17, -h / 2 - 0.2))
        for i in range(4):
            q = C.lathe([(0.12, 0), (0, 0.2)], 5, ('leaf', 'leaf_lime')[i % 2], cap0=False)
            P.append(q.move((i - 1.5) * w * 0.27, -0.18, -h / 2 - 0.13))
            P.append(C.lathe([(0.07, 0), (0, 0.07)], 4, ('petal_red', 'petal_yellow', 'petal_pink', 'petal_red')[i], cap0=False, shade=0.65).rot(35, 0, 0).move((i - 1.5) * w * 0.27, -0.23, -h / 2 + 0.0))
    k.add(*[p.move(x, y, z).rot(0, 0, rot) for p in P])


@model('props', 'hut', 2500, lod=True)
def hut(k, lod):
    """Solid collider 5.2 x 5.2 x 3.0 that players can stand on, so the roof is a plank terrace at
    exactly 3.0 with a shingled skirt below it."""
    r = k.r
    bev = 0 if lod else 0.05
    k.add(C.box((5.16, 5.16, 0.4), 'stone', bevel=bev * 1.5).move(0, 0, 0.2))
    k.add(C.box((4.8, 4.8, 2.4), 'plaster', shade=0.7).drop('-z', '+z').grad(-1.2, 1.2, -0.12, 0.04).move(0, 0, 1.55))
    if not lod:
        side = []
        for x, w, h in ((-2.2, 0.76, 0.46), (-1.42, 0.66, 0.34), (1.3, 0.8, 0.36), (2.2, 0.76, 0.5)):
            side.append(C.brick(w, 0.3, h, 'stone_warm' if w > 0.7 else 'stone', 0.06).drop('-z').jitter(r, 0.015).move(x, -2.5, h / 2))
        four(k, side)
        # exposed brick where the plaster fell off
        for x, z, a in ((-1.75, 0.85, 0), (-1.55, 0.72, 0), (-1.66, 0.97, 0), (1.2, 1.9, 90), (1.42, 2.02, 90), (0.3, 0.8, 270), (0.52, 0.93, 270)):
            k.add(C.box((0.24, 0.06, 0.1), 'brick', shade=0.55).drop('+y').move(x, -2.41, z).rot(0, 0, a))
    # timber frame
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.beam(0.36, 0.36, 2.5, 'wood_dark', 0.05).move(sx * 2.34, sy * 2.34, 0.3) if not lod else C.box((0.36, 0.36, 2.5), 'wood_dark').drop('-z', '+z').move(sx * 2.34, sy * 2.34, 1.6))
    frame = [C.box((4.7, 0.2, 0.24), 'wood_dark').drop('+y', '+x', '-x').move(0, -2.42, 2.6)]
    if not lod:
        frame += [C.box((4.6, 0.16, 0.2), 'wood_dark').drop('+y', '+x', '-x').move(0, -2.42, 0.52)]
    four(k, frame)
    br = [(0, -1, 1), (0, 1, 1)] if lod else [(a, s, 1) for a in (90, 180, 270) for s in (-1, 1)] + [(0, 1, 1)]
    if not lod:
        for a, s, _ in br:
            k.add(post((s * 2.2, -2.43, 1.5), (s * 1.45, -2.43, 2.52), 0.15, 'wood_dark', 0).rot(0, 0, a))
        for a in (90, 180, 270):
            for x in (-0.86, 0.86) if a != 180 else (0.0,):
                k.add(C.box((0.17, 0.15, 2.0), 'wood_dark').drop('+y', '+z', '-z').move(x, -2.42, 1.55).rot(0, 0, a))
    # door
    dx = -0.55
    k.add((C.box((1.42, 0.24, 2.15), 'wood_dark') if lod else C.brick(1.42, 0.24, 2.15, 'wood_dark', 0.05)).move(dx, -2.44, 1.42))
    for i in range(1 if lod else 4):
        w = 1.08 if lod else 0.27
        k.add(C.box((w - (0 if lod else 0.025), 0.14, 1.86 if lod else 1.86 - 0.09 * abs(i - 1.5)), 'cloth_red', shade=0.5 + r.uniform(-0.1, 0.1)).drop('+y').move(dx + (0 if lod else (i - 1.5) * 0.27), -2.55, 1.3))
    if not lod:
        for z in (0.8, 1.85):
            k.add(C.box((0.86, 0.05, 0.1), 'iron', shade=0.6).drop('+y').move(dx - 0.1, -2.64, z))
        k.add(C.torus(0.08, 0.025, 6, 3, 'gold').rot(90, 0, 0).move(dx + 0.36, -2.66, 1.3))
        k.add(C.crag(r, 1.5, 0.7, 0.24, 7, 0.02, 'stone_warm').move(dx, -2.78, 0))
        k.add(C.box((0.08, 0.4, 0.08), 'wood_dark').move(dx + 1.0, -2.66, 2.12))                  # lantern
        k.add(C.lathe([(0.05, 0), (0.12, 0.07)], 5, 'iron', cap1=False).move(dx + 1.0, -2.8, 1.72), C.cyl(0.09, 0.09, 0.2, 5, 'e_window', shade=0.6, cap0=False, cap1=False).move(dx + 1.0, -2.8, 1.79),
              C.lathe([(0.14, 0), (0.0, 0.13)], 5, 'iron').move(dx + 1.0, -2.8, 1.98))
    window(k, 1.35, -2.42, 1.6, 0, lod=lod)
    window(k, 0, -2.42, 1.6, 90, lod=lod)
    window(k, 0, -2.42, 1.6, 270, lod=lod, box=False)
    if not lod:
        window(k, 0.95, -2.42, 1.6, 180, lod=1, w=0.7)
        for x, z in ((-0.36, 0.14), (0, 0.13), (0.36, 0.14), (-0.18, 0.40), (0.18, 0.41), (0.0, 0.66)):     # firewood
            q = C.cyl(0.16, 0.16, 0.5, 6, 'bark', phase=r.uniform(0, 1)).jshade(r, 0.08)
            q.c[-1] = q.c[-2] = 'end_grain'
            k.add(q.rot(90, 0, 0).move(-1.2 + x, -2.45, z + 0.04).rot(0, 0, 180))
    # roof skirt
    k.add(C.Part(C.box((1, 1, 1)).v, C.box((1, 1, 1)).f, 'wood_dark', 0.3).map(lambda p: Vector((p.x * (6.0 if p.z < 0 else 5.1), p.y * (6.0 if p.z < 0 else 5.1), 2.44 if p.z < 0 else 2.9))))
    if lod:
        four(k, shingles(r, 3.12, 2.62, (-3.12, 2.4), (-2.6, 2.86), 2, 5, 'terracotta', lod=1, closed=False))
    else:
        four(k, shingles(r, 3.14, 2.62, (-3.16, 2.36), (-2.6, 2.84), 2, 9, 'terracotta', closed=False))
        for sx in (-1, 1):
            for sy in (-1, 1):
                k.add(post((sx * 3.2, sy * 3.2, 2.42), (sx * 2.6, sy * 2.6, 2.96), 0.17, 'wood_dark', 0.0))
    # plank terrace, top at 3.0
    n = 3 if lod else 10
    for i in range(n):
        w = 5.2 / n
        k.add(C.plank(5.2 + (0 if lod else r.uniform(-0.05, 0.05)), w - (0 if lod else 0.035), 0.16, 'wood', None if lod else r).jshade(r, 0.06).occlude(0.2 if lod else 0.7).move(0, -2.6 + w * (i + 0.5), 2.92))
    for sx in (-1, 1):
        for sy in (-1, 1):
            if (sx, sy) == (1, 1):
                continue
            k.add(C.box((0.24, 0.24, 0.72), 'wood_dark').drop('-z').move(sx * 2.5, sy * 2.5, 3.18))
            if not lod:
                k.add(C.lathe([(0.0, 0), (0.13, 0.1), (0, 0.24)], 5, 'gold').move(sx * 2.5, sy * 2.5, 3.5))
    if not lod:
        for a, b in (((-2.5, -2.5), (2.5, -2.5)), ((-2.5, 2.5), (-2.5, -2.5)), ((2.5, -2.5), (2.5, 1.95)), ((1.9, 2.5), (-2.5, 2.5))):
            k.add(C.tube([Vector((*a, 3.42)).lerp(Vector((*b, 3.42)), t) - Vector((0, 0, 0.7 * t * (1 - t))) for t in (0, 0.3, 0.7, 1)], 0.04, 3, 'rope', caps=False))
    # chimney on the back corner
    k.add(C.box((0.95, 0.75, 3.7), 'stone', bevel=bev).taper(0.86, -0.5, 1.8).move(2.2, 2.5, 1.85))
    k.add(C.box((0.98, 0.82, 0.24), 'stone_dark', bevel=bev).move(2.2, 2.5, 3.72))
    if not lod:
        for i in range(6):
            z = 0.5 + i * 0.56
            s = 1 if i % 2 else -1
            k.add(C.box((0.42, 0.84, 0.24), 'stone_warm', shade=0.6).move(2.2 + s * (0.27 - 0.01 * i), 2.52, z))
        for x in (2.02, 2.38):
            k.add(C.cyl(0.13, 0.11, 0.3, 6, 'terracotta', cap0=False).move(x, 2.5, 3.8))
    return dict(ao=0.6, ao_dist=0.9)


@model('props', 'watchtower', 2500, lod=True)
def watchtower(k, lod):
    r = k.r
    bev = 0 if lod else 0.05
    # stone foot, full collider width
    k.add(C.box((3.1, 3.1, 2.1), 'stone_dark', shade=0.35).move(0, 0, 1.05))
    z = 0.0
    for c, h in enumerate((0.75, 0.68, 0.62)):
        half = 1.7 - c * 0.07
        if lod:
            k.add(C.box((2 * half, 2 * half, h), ('stone', 'stone_warm', 'stone')[c]).drop('-z').move(0, 0, z + h / 2))
            z += h
            continue
        side = []
        ws = (1.2, 1.0) if c % 2 else (0.75, 1.0, 0.8)
        x, tot = -half, sum(ws)
        for i, w in enumerate(ws):
            w = w / tot * (2 * half - 0.31)
            col = ('stone', 'stone_warm', 'stone')[(i + c) % 3]
            side.append(C.brick(w - 0.03, 0.42, h - 0.03, col, 0.06).jitter(r, 0.012).move(x + w / 2, -half + 0.21, z + h / 2))
            x += w
        four(k, side)
        z += h
    k.add(C.box((3.2, 3.2, 0.16), 'stone_pale', bevel=bev).move(0, 0, 2.1))
    # shaft
    PL = 6.1
    k.add(C.box((2.36, 2.36, 4.1), 'wood_dark', shade=0.28).taper(0.92, -2, 2).move(0, 0, 4.1))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(post((sx * 1.36, sy * 1.36, 2.1), (sx * 1.2, sy * 1.2, PL), 0.3, 'wood', bev))
    side = []
    if lod:
        side += [post((-1.25, -1.36, 2.35), (1.2, -1.27, 4.05), 0.17, 'wood', 0), post((1.2, -1.31, 4.3), (-1.15, -1.24, 5.9), 0.17, 'wood', 0)]
        side += [C.box((2.1, 0.05, 3.7), 'wood_dark', shade=0.5).move(0, -1.2, 4.1)]
    else:
        for i in range(6):
            side.append(C.box((0.35, 0.08, 3.75 + r.uniform(-0.12, 0.1)), 'wood_grey').drop('+y', '+z', '-z').rot(0, r.uniform(-1.4, 1.4), 0).shade(r.uniform(0.36, 0.56)).rot(-1.5, 0, 0).move((i - 2.5) * 0.385, -1.165, 4.1))
        side += [post((-1.25, -1.36, 2.35), (1.2, -1.27, 4.05), 0.17, 'wood', 0), post((1.25, -1.38, 2.35), (-1.2, -1.29, 4.05), 0.17, 'wood', 0),
                 post((-1.2, -1.31, 4.3), (1.15, -1.24, 5.9), 0.15, 'wood', 0), post((1.2, -1.33, 4.3), (-1.15, -1.26, 5.9), 0.15, 'wood', 0),
                 C.box((2.9, 0.2, 0.22), 'wood', shade=0.56).move(0, -1.32, 4.17)]
        side.append(C.box((0.26, 0.1, 0.26), 'iron', shade=0.6).drop('+y').move(1.27, -1.42, 4.17))
    four(k, side)
    # platform
    k.add(C.box((4.0, 4.0, 0.2), 'wood', bevel=bev).move(0, 0, PL + 0.18))
    if not lod:
        for x in (-1.4, -0.75, 0.75, 1.4):
            k.add(C.box((0.2, 4.3, 0.2), 'wood_dark').move(x, 0, PL))
        four(k, [post((-1.25, -1.25, 5.2), (-1.25, -1.9, 6.05), 0.15, 'wood', 0), post((1.25, -1.25, 5.2), (1.25, -1.9, 6.05), 0.15, 'wood', 0)])
    rail = [C.box((4.0, 0.14, 0.16), 'wood', shade=0.6).move(0, -1.92, 7.2)]
    if lod:
        rail.append(C.box((3.7, 0.08, 0.7), 'wood', shade=0.42).move(0, -1.9, 6.72))
    else:
        for i in range(6):
            h = 0.78 + r.uniform(-0.05, 0.12)
            rail.append(C.box((0.59, 0.09, h), 'wood').drop('-z', '+z').shade(r.uniform(0.4, 0.62)).rot(0, r.uniform(-2, 2), 0).move((i - 2.5) * 0.645, -1.9, 6.38 + h / 2))
    four(k, rail)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.box((0.2, 0.2, 1.75), 'wood_dark').drop('-z', '+z').move(sx * 1.75, sy * 1.75, 7.1))
    # roof
    slab = lambda b, t, z0, z1: C.box((1, 1, 1), 'wood_dark', shade=0.3).map(lambda p: Vector((p.x * (b if p.z < 0 else t), p.y * (b if p.z < 0 else t), z0 if p.z < 0 else z1)))
    k.add(slab(4.5, 0.2, 7.8, 9.15))
    if lod:
        four(k, shingles(r, 2.42, 1.72, (-2.42, 7.72), (-1.7, 8.2), 1, 4, 'cloth_blue', thick=0.08, lod=1))
        k.add(slab(4.9, 0.1, 7.72, 9.3).color('cloth_blue', lambda c, n: n.z > 0.1).shade(0.5).light(0.12))
    else:
        four(k, shingles(r, 2.42, 0.24, (-2.42, 7.72), (-0.2, 9.16), 3, 5, 'cloth_blue', thick=0.08))
        for sx in (-1, 1):
            for sy in (-1, 1):
                k.add(post((sx * 2.46, sy * 2.46, 7.76), (sx * 0.1, sy * 0.1, 9.28), 0.16, 'wood_dark', 0))
        k.add(C.lathe([(0.2, 0), (0.24, 0.1), (0.08, 0.2), (0.12, 0.3), (0, 0.62)], 5, 'gold').move(0, 0, 9.2))
        k.add(C.tube([(0, 0, 7.8), (0, 0, 7.45)], 0.025, 4, 'iron'), C.lathe([(0.1, 0), (0.2, 0.08), (0.2, 0.1)], 6, 'iron').move(0, 0, 7.0),
              C.cyl(0.16, 0.16, 0.26, 6, 'e_window', shade=0.6).move(0, 0, 7.1), C.lathe([(0.22, 0), (0, 0.16)], 6, 'iron').move(0, 0, 7.36))
    k.add(slab(4.0, 4.4, 7.5, 7.85).drop('+z'))  # boards under the eaves
    # war banner on the front and a ladder on the right side
    ban = C.sheet(lambda u, v: (-0.5 + u, -2.03 - 0.04 * math.sin(v * 5), 5.0 + (0.36 * (1 - abs(2 * u - 1)) if v == 0 else 0) + v * 1.75 - (0.0 if v else 0)), 2, 1 if lod else 3, 0.04, 'cloth_red')
    k.add(ban.grad(5, 6.8, 0.06, -0.06))
    if not lod:
        k.add(C.extrude([(-0.24, 0), (0, -0.3), (0.24, 0), (0, 0.3)], 0.05, 'cloth_yellow').move(0, -2.08, 6.0))
        for s, top in ((-0.27, 3.3), (0.27, 2.75)):  # the lower half has been torn off: nobody can climb up here
            k.add(post((C.lerp(1.9, 1.62, top / 6.9), s, top), (1.62, s, 6.9), 0.1, 'wood_light', 0))
        for i in range(3, 6):
            z = 0.6 + i * 1.02
            k.add(C.box((0.07, 0.6, 0.08), 'wood_light', shade=0.62).drop('+y', '-y').move(C.lerp(1.9, 1.62, z / 6.9), 0, z))
        k.add(moss(r, 0.8, 0.4).move(-0.9, -1.5, 2.17), ivy(r, 0.8, 0.9, 4).move(-0.8, -1.72, 2.15))
    return dict(ao=0.6, ao_dist=1.0)


@model('props', 'standing_stone', 700)
def standing_stone(k, lod):
    r = k.r
    out = [(-0.74, 0), (0.72, 0), (0.80, 1.3), (0.72, 2.6), (0.76, 3.5), (0.62, 4.55), (0.40, 3.98), (0.03, 3.62), (-0.36, 3.75), (-0.62, 4.2), (-0.74, 3.4), (-0.66, 2.4), (-0.80, 1.2)]
    p = C.extrude(out, 0.92, 'slate', bevel=0.15)
    p.map(lambda q: Vector((q.x, q.y * C.lerp(1.0, 0.62, max(0, min(1, (q.z - 1.2) / 3.2))), 0.0 if q.z < 0.5 else q.z)))
    p.jitter(r, 0.025, 0.0).light(0.12).grad(0, 4.6, -0.1, 0.14).jshade(r, 0.05)
    k.add(p)
    k.add(C.lathe([(0, -0.36), (0.17, 0.0), (0, 0.42)], 5, 'e_cyan', shade=0.55).jshade(r, 0.22).move(0.02, 0, 4.18))     # star shard between the horns
    for x, z, w, h, s in ((0.62, 0.0, 0.5, 1.5, 1), (-0.66, 0.0, 0.42, 0.95, -1)):         # split-off flakes
        k.add(C.crag(r, w, 0.75, h, 5, 0.1, 'slate').rot(0, s * 5, 0).move(x, 0.08 * s, z - 0.02))
    # invented signs: ripples, a rising sun and a watching eye
    runes = [[((-.55, z + .3), (0, z)) for z in (0.1, .6)] + [((0, z), (.55, z + .3)) for z in (0.1, .6)],
             [((-.5, .1), (.5, .1)), ((-.32, .1), (0, .62)), ((0, .62), (.32, .1)), ((-.55, .62), (-.38, .88)), ((.55, .62), (.38, .88)), ((0, .92), (0, 1.2))],
             [((-.6, .55), (0, .05)), ((0, .05), (.6, .55)), ((.6, .55), (0, 1.05)), ((0, 1.05), (-.6, .55)), ((0, .42), (0, .68))]]
    for y in (-1, 1):
        q = C.Kit()
        for i, (g, z) in enumerate(zip(runes, (0.75, 1.72, 2.62))):
            dep = -0.46 * C.lerp(1.0, 0.62, max(0, min(1, (z + .15 - 1.2) / 3.2))) - 0.012
            glyph(q, g, 0.0, dep, z, 0.52, w=0.085, d=0.05)
        for part in q.parts:
            if y > 0:
                part.rot(0, 0, 180)
            k.add(part)
    for i in range(4):
        a = i * 1.5 + 0.6
        s = r.uniform(0.34, 0.6)
        k.add(C.crag(r, s, s * 0.8, s * 0.6, 5, 0.2, 'slate').move(0.86 * math.cos(a), 0.66 * math.sin(a), -0.03))
    k.add(moss(r, 0.9, 0.5, 0.09).rot(0, 0, 0).move(-0.45, -0.55, 0.02), moss(r, 0.5, 0.45, 0.08).move(0.55, 0.5, 0.02), moss(r, 0.42, 0.5, 0.1).rot(0, -30, 0).move(-0.36, 0, 3.78))
    return dict(ao=0.5, ao_dist=0.8)


@model('props', 'altar', 900)
def altar(k, lod):
    r = k.r
    k.add(C.box((2.6, 1.6, 0.2), 'stone_dark', bevel=0.05).jitter(r, 0.01).move(0, 0, 0.1))
    k.add(C.box((2.3, 1.32, 0.16), 'stone', shade=0.6).drop('-z').move(0, 0, 0.27))
    k.add(C.box((1.85, 0.98, 0.5), 'stone_dark', shade=0.45).drop('-z', '+z').move(0, 0, 0.56))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.beam(0.28, 0.28, 0.5, 'stone', 0.05).move(sx * 0.9, sy * 0.46, 0.32))
    k.add(C.box((2.36, 1.42, 0.2), 'stone', bevel=0.06).jitter(r, 0.012).move(0, 0, 0.9))
    for x, a in ((-0.52, 1), (0.52, 1), (-0.52, -1), (0.52, -1)):           # rune panels
        q = C.Kit()
        glyph(q, [((-.6, .15), (0, -.25)), ((0, -.25), (.6, .15)), ((.6, .15), (0, .55)), ((0, .55), (-.6, .15)), ((-.3, -.5), (.3, -.5))], x, -0.5, 0.57, 0.34, 'e_violet', 0.05, 0.04)
        k.add(*[t.rot(0, 0, 0 if a > 0 else 180) for t in q.parts])
    for a in (90, -90):                                            # gilt lozenges on the short ends
        k.add(C.extrude([(-0.16, 0), (0, -0.17), (0.16, 0), (0, 0.17)], 0.06, 'gold', bevel=0.35, shade=0.55).drop('+y').move(0, -0.93, 0.57).rot(0, 0, a))
    cl = C.sheet(lambda u, v: (-0.36 + 0.72 * u, *[(-0.735, 0.42 + (0.1 * (1 - abs(2 * u - 1)) * -1)), (-0.735, 0.9), (-0.715, 1.018), (0.715, 1.018), (0.735, 0.9), (0.735, 0.42 - (0.1 * (1 - abs(2 * u - 1))))][round(v * 5)]), 2, 5, 0.03, 'cloth_crimson')
    k.add(cl)
    for s in (-1, 1):
        k.add(C.box((0.06, 1.475, 0.028), 'gold').drop('-z').move(s * 0.3, 0, 1.03))
        k.add(C.box((0.06, 0.03, 0.4), 'gold').move(s * 0.3, -0.76, 0.76), C.box((0.06, 0.03, 0.4), 'gold').move(s * 0.3, 0.76, 0.76))
    k.add(C.lathe([(0.15, 0), (0.06, 0.08), (0.25, 0.2)], 8, 'gold', cap0=False).move(0, 0, 1.03), C.lathe([(0.2, 0), (0, 0.05)], 8, 'e_violet', cap0=False).move(0, 0, 1.232))
    for x, y, h in ((-0.95, -0.45, 0.24), (-0.78, -0.56, 0.14), (0.95, -0.42, 0.18), (0.82, 0.48, 0.24), (-0.9, 0.45, 0.16), (1.02, -0.56, 0.1)):
        k.add(C.lathe([(0.08, 0), (0.055, h)], 5, 'bone', cap0=False).jshade(r, 0.05).move(x, y, 0.99), C.lathe([(0.0, 0), (0.035, 0.05), (0, 0.15)], 4, 'e_fire').move(x, y, 0.995 + h))
    k.add(moss(r, 0.7, 0.4).move(-0.9, 0.55, 0.2), moss(r, 0.5, 0.35).move(1.0, -0.6, 0.2), ivy(r, 0.5, 0.45, 3).move(0.75, -0.72, 0.98))
    return dict(ao=0.55, ao_dist=0.6)


@model('props', 'well', 1500)
def well(k, lod):
    r = k.r
    n = 9
    for c in range(2):                                             # ring of blocks
        for i in range(n):
            a = (i + 0.5 * (c % 2)) * 360 / n
            k.add(C.brick(0.91, 0.36, 0.49, ('stone', 'stone_warm', 'stone')[(i * 2 + c) % 3], 0.06).jitter(r, 0.014).jshade(r, 0.03).move(0, -1.14 + c * 0.03, 0.25 + c * 0.49).rot(0, 0, a))
        k.add(C.lathe([(1.30, 0.0), (1.32, 0.05), (1.26, 0.09)], n, 'stone', shade=0.62, cap0=False, phase=0.17).move(0, 0, 0.95))
    k.add(C.box((0.62, 0.78, 0.02), 'water', shade=0.75).move(0.0, -0.36, 1.045))        # hatch: water glint
    for x, l, y in ((-0.86, 1.3, 0), (-0.58, 1.75, 0), (0.58, 1.8, 0), (0.86, 1.3, 0)):
        k.add(C.plank(l, 0.26, 0.07, 'wood', r).jshade(r, 0.08).rot(0, 0, 90).move(x, y, 1.065))
    for x in (-0.29, 0, 0.29):
        k.add(C.plank(0.94, 0.26, 0.07, 'wood', r).jshade(r, 0.08).rot(0, 0, 90).move(x, 0.5, 1.065))
    for s in (-1, 1):                                              # posts and tall roof: headroom above 1.1
        k.add(post((s * 1.18, 0, 0.0), (s * 1.12, 0, 3.3), 0.22, 'wood_dark', 0.04))
        k.add(post((s * 1.14, 0, 2.55), (s * 0.6, 0, 3.15), 0.12, 'wood_dark', 0))
        k.add(C.box((0.3, 0.3, 0.12), 'iron', shade=0.6).drop('-z').move(s * 1.16, 0, 1.2))
    k.add(C.tube([(-1.35, 0, 2.98), (1.5, 0, 2.98)], 0.1, 6, 'wood'))
    k.add(C.lathe([(0.17, 0), (0.19, 0.12), (0.19, 0.4), (0.17, 0.52)], 7, 'rope').rot(0, 90, 0).move(0.42, 0, 2.98))
    k.add(post((1.5, 0, 2.98), (1.5, 0, 2.6), 0.07, 'iron', 0), post((1.45, 0, 2.6), (1.75, 0, 2.6), 0.07, 'wood_light', 0))
    k.add(C.tube([(0.68, -0.17, 2.98), (0.74, -0.8, 1.75), (0.76, -0.9, 1.5)], 0.022, 4, 'rope'))
    k.add(C.lathe([(0.15, 0), (0.2, 0.3), (0.17, 0.3), (0.13, 0.06)], 8, 'wood').move(0.76, -0.93, 1.1), C.lathe([(0.19, 0), (0.2, 0.05)], 8, 'iron', cap0=False, cap1=False).move(0.76, -0.93, 1.27),
          C.torus(0.17, 0.02, 4, 3, 'iron', 180).rot(90, 0, 0).move(0.76, -0.93, 1.38))
    k.add(C.box((1, 1, 1), 'wood_dark', shade=0.3).map(lambda p: Vector((p.x * 2.7, p.y * (1.9 if p.z < 0 else 0.1), 3.18 if p.z < 0 else 3.95))))
    for a in (0, 180):
        k.add(*[p.rot(0, 0, a) for p in shingles(r, 1.45, 1.45, (-1.06, 3.12), (-0.02, 3.96), 3, 5, 'terracotta')])
    k.add(C.plank(3.05, 0.2, 0.12, 'wood', r).move(0, 0, 4.05))
    k.add(moss(r, 0.7, 0.4).move(-0.7, -1.1, 1.04), ivy(r, 0.6, 0.5, 3).move(-0.65, -1.32, 1.06))
    return dict(ao=0.55, ao_dist=0.8)


# ---- the coliseum ----------------------------------------------------------------------------
# Ring of 36 modules around the sand, front (-Y) to the middle. See ARENA in shared/worldgen.js.

def arch_plate(x0, x1, xc, half, spring, z0, z1, y0, y1, n, color):
    """Wall x0..x1, z0..z1 with a round-arched opening from z0 up: front face at y0, reveal back to y1."""
    arc = [(xc + half, z0)] + [(xc + half * math.cos(math.pi * i / n), spring + half * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(xc - half, z0)]
    rim = [(x1, z0)]                                             # the point of the outline that belongs to each arch point
    for i in range(n + 1):
        x = xc + half * math.cos(math.pi * i / n)
        rim.append((x1, spring) if i == 0 else (x0, spring) if i == n else (x1 + (x0 - x1) * i / n if 0 < i < n else x, z1))
    rim.append((x0, z0))
    v, f = [], []
    for (a, b), (c, d) in zip(arc, rim):
        v += [(a, y0, b), (c, y0, d), (a, y1, b)]
    for i in range(len(arc) - 1):
        a, b = 3 * i, 3 * (i + 1)
        f += [(a, a + 1, b + 1, b), (a, b, b + 2, a + 2)]
    m = len(v)
    v += [(x1, y0, z1), (x0, y0, z1)]                            # the two upper corners
    f += [(4, m, 7), (3 * n + 1, m + 1, 3 * n + 4)]
    p = C.Part(v, f, color, 0.55)
    for i in range(len(p.f)):                                    # all fronts look to -Y, reveals into the opening
        nrm, cen = p.normal(i), p.centre(i)
        flat = all(abs(p.v[j].y - y0) < 1e-6 for j in p.f[i])
        if (nrm.y > 0) if flat else (nrm.x * (xc - cen.x) + nrm.z * (min(cen.z, spring) - cen.z) < 0):
            p.f[i] = tuple(reversed(p.f[i]))
    return p


def voussoirs(k, xc, half, spring, y, m, w=0.42, key=0.12):
    for i in range(m):
        a0, a1 = math.pi * i / m + 0.015, math.pi * (i + 1) / m - 0.015
        top = i == m // 2
        o = half + w + (key if top else 0)
        poly = [(xc + q * math.cos(t), spring + q * math.sin(t)) for q, t in ((half - 0.03, a0), (o, a0), (o, a1), (half - 0.03, a1))]
        k.add(C.extrude(poly, 0.3 if top else 0.18, 'stone_warm' if i % 2 else 'stone_pale', shade=0.62).drop('+y').jshade(k.r, 0.04).move(0, y, 0))


def hanging(k, x, y, z1, w, h, color, trim='gold', lod=0):
    """Long cloth with a pointed end and an original sun-and-blade sign, on a rod."""
    if not lod:
        k.add(C.box((w + 0.35, 0.12, 0.12), 'bronze', shade=0.6).drop('+y').move(x, y - 0.03, z1))
    k.add(C.extrude([(-w / 2, -h), (0, -h - w * 0.45), (w / 2, -h), (w / 2, 0), (-w / 2, 0)], 0.07, color, shade=0.55).drop('+y').grad(-h, 0, 0.12, -0.04).move(x, y, z1))
    q = w * 0.34
    if not lod:
        k.add(C.box((w, 0.05, 0.16), trim, shade=0.6).drop('+y', '-x', '+x').move(x, y - 0.05, z1 - h + 0.1))
    else:
        k.add(C.extrude([(q, 0), (0, q * 1.8), (-q, 0), (0, -q * 1.8)], 0.05, trim, shade=0.65).drop('+y').move(x, y - 0.05, z1 - h * 0.45))
        return
    k.add(C.extrude([(q * s * math.cos(math.pi * i / 4 + math.pi / 2), q * s * math.sin(math.pi * i / 4 + math.pi / 2)) for i, s in enumerate((1.7, 0.5, 1, 0.5, 1.9, 0.5, 1, 0.5))], 0.05, trim, shade=0.65).drop('+y').move(x, y - 0.05, z1 - h * 0.45))


def wall_torch(k, x, y, z, lod):
    k.add(C.box((0.16, 0.6, 0.14), 'iron').drop('+y').move(x, y - 0.3, z - 0.1))
    k.add(C.lathe([(0.12, 0), (0.34, 0.42)], 4 if lod else 7, 'bronze', cap1=not lod).move(x, y - 0.6, z - 0.1))
    k.add(C.lathe([(0.24, 0), (0.29, 0.25), (0, 1.0)], 4 if lod else 6, 'e_fire', cap0=False).grad(0, 1.0, 0.3, -0.3).move(x, y - 0.6, z + 0.28))


def arena_pier(k, x, y, z1, lod, w=1.0):
    """Half column on a base, from below the sand to z1."""
    r = k.r
    k.add(C.box((w + 0.3, 0.5, 3.0), 'stone_warm', shade=0.5).drop('+y', '-z').move(x, y - 0.1, -0.5))
    zs = [1.0, z1 - 0.7] if lod else [1.0 + (z1 - 1.7) * i / 4 for i in range(5)]
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        k.add(C.box((w - (0.05 if i % 2 else 0), 0.4, b - a - (0 if lod else 0.05)), 'stone_pale' if i % 2 or lod else 'stone_warm', shade=0.6).drop('+y', '-z', *(('+z',) if lod else ())).jshade(r, 0.03).move(x, y - 0.05, (a + b) / 2))
    k.add(C.box((w + 0.32, 0.6, 0.62), 'stone_pale', shade=0.66).drop('+y').move(x, y - 0.1, z1 - 0.38))


@model('props', 'arena_arch', 900, lod=True)
def arena_arch(k, lod):
    """Two storeys of blind arcade, 9.7 wide, 13 high, 2 below ground."""
    r = k.r
    W, y = 4.85, -1.0
    k.add(C.box((2 * W, 0.2, 15.0), 'stone_dark', shade=0.16).drop('+y', '-z', '+z', '-x', '+x').occlude(0.3).move(0, 0.35, 5.5))
    for z0, z1, half, spring, col in ((-2.0, 6.5, 1.45, 3.7, 'stone_warm'), (6.5, 12.3, 1.3, 9.6, 'stone_pale')):
        for s in (-1, 1):
            xc = s * W / 2
            k.add(arch_plate(xc - W / 2, xc + W / 2, xc, half, spring, z0, z1, y, 0.25, 4 if lod else 7, col).jshade(r, 0.025).grad(z0, z1, -0.06, 0.05))
            if not lod:
                voussoirs(k, xc, half, spring, y - 0.05, 7)
                k.add(C.box((2 * half, 0.35, 0.95), 'stone_pale', shade=0.55).drop('+y', '-z', '-x', '+x').move(xc, -0.55, z0 + (0.48 if z0 > 0 else 2.2)))
    for z, d, h, col in ((6.5, 0.42, 0.5, 'stone_pale'), (12.35, 0.5, 0.5, 'stone_pale')):   # cornices
        k.add(C.box((2 * W, d + 1.0, h), col, shade=0.68).drop('+y', '-x', '+x').move(0, y - d + (d + 1.0) / 2, z))
    if not lod:
        for i in range(8):                                       # dentils under the upper cornice
            k.add(C.box((0.42, 0.3, 0.3), 'stone_warm', shade=0.6).drop('+y', '+z').move((i - 3.5) * 1.18, y - 0.13, 11.95))
    k.add(C.box((2 * W, 1.9, 0.5), 'stone_warm', shade=0.55).drop('-z', '-x', '+x').move(0, 0.05, 12.8))   # parapet with a broken line
    for x, w, h in ((-3.9, 1.5, 0.75), (-1.3, 1.7, 0.7), (1.35, 1.6, 0.42), (3.85, 1.5, 0.78)):
        k.add(C.box((w, 0.7, h), 'stone_pale', shade=0.66).drop('-z').jitter(r, 0 if lod else 0.05).move(x, y + 0.45, 13.05 + h / 2))
    arena_pier(k, -W, y, 6.35, lod)
    arena_pier(k, 0, y, 6.35, lod, 0.85)
    for x in (-W, 0):
        k.add(C.box((0.8, 0.36, 5.2), 'stone_warm', shade=0.62).drop('+y', '-z', '+z').move(x, y - 0.05, 9.4))
    hanging(k, 0, y - 0.27, 11.5, 1.15, 3.4, 'cloth_red', lod=lod)
    if not lod:
        for x, z, w, h in ((-4.0, 6.3, 0.9, 1.5), (3.95, 12.2, 1.0, 1.7)):
            k.add(ivy(r, w, h, 3).move(x, y - 0.1, z))
        for x, z in ((-4.05, 5.4), (4.15, 1.6), (0.75, 5.7), (-0.8, 8.1), (4.1, 9.1), (4.1, 4.3)):    # single stones in the face
            k.add(C.box((r.uniform(0.5, 0.8), 0.12, 0.42), r.choice(('stone_pale', 'stone', 'stone_warm')), shade=0.5).drop('+y').jshade(r, 0.05).move(x, y - 0.02, z))
    return dict(ao=0.5, ao_dist=1.6)


@model('props', 'arena_gate', 900, lod=True)
def arena_gate(k, lod):
    """Gate module: as wide as the arcade, a storey higher, with a bronze portcullis between two banners."""
    r = k.r
    W, y, half, spring = 4.85, -1.15, 2.1, 5.0
    k.add(C.box((2 * W, 0.2, 9.8), 'stone_dark', shade=0.04).drop('+y', '-z', '+z', '-x', '+x').occlude(0.2).move(0, 0.4, 2.9))
    k.add(arch_plate(-W, W, 0, half, spring, -2.0, 9.6, y, 0.4, 4 if lod else 8, 'stone_warm').grad(-2, 9.6, -0.06, 0.05))
    voussoirs(k, 0, half, spring, y - 0.08, 5 if lod else 9, 0.62, 0.35)
    for x in ((-1.2, 0, 1.2) if lod else (-1.6, -0.8, 0, 0.8, 1.6)):   # portcullis
        k.add(C.box((0.2, 0.18, spring + half * 0.95 - abs(x) * 0.5), 'bronze', shade=0.6).drop('+y', '+z').move(x, -0.35, (spring + half * 0.95 - abs(x) * 0.5) / 2))
    for z in ((2.0, 4.4) if lod else (0.9, 2.4, 3.9, 5.4)):
        k.add(C.box((2 * half, 0.14, 0.2), 'bronze', shade=0.5).drop('+y', '-x', '+x').move(0, -0.4, z))
    k.add(C.box((2 * W, 1.6, 0.6), 'stone_pale', shade=0.68).drop('+y').move(0, y + 0.3, 9.7))
    k.add(C.box((2 * W - 0.5, 2.0, 3.6), 'stone_pale', shade=0.56).drop('-z').grad(-1.8, 1.8, -0.06, 0.05).move(0, 0, 11.7))
    k.add(C.box((2 * W + 0.1, 2.5, 0.55), 'stone_warm', shade=0.68).move(0, -0.05, 13.75))
    gable = [(-W, 0), (W, 0), (0, 2.1)]
    k.add(C.extrude(gable, 2.0, 'stone_pale', shade=0.62).drop('-z').move(0, 0, 14.0))
    k.add(C.extrude([(-W + 1.5, 0.3), (W - 1.5, 0.3), (0, 1.62)], 0.1, 'cloth_crimson', shade=0.5).drop('+y').move(0, -1.02, 14.0))
    sun = [((0.62 if i % 2 else 0.95) * math.cos(math.pi * i / 6), (0.62 if i % 2 else 0.95) * math.sin(math.pi * i / 6)) for i in range(0, 12, 2 if lod else 1)]
    k.add(C.extrude(sun, 0.18, 'gold', shade=0.62).drop('+y').move(0, -1.12, 11.7))
    if not lod:
        k.add(C.extrude([(0.42 * math.cos(math.pi * i / 3), 0.42 * math.sin(math.pi * i / 3)) for i in range(6)], 0.14, 'verdigris', shade=0.6).drop('+y').move(0, -1.25, 11.7))
    for s in (-1, 1):
        arena_pier(k, s * (W - 0.05), y, 9.4, lod, 1.1)
        hanging(k, s * 3.45, y - 0.12, 8.8, 1.3, 4.0, 'cloth_red', lod=lod)
        k.add(C.box((1.5, 0.12, 2.2), 'cloth_teal', shade=0.45).drop('+y', *(('-x', '+x', '-z', '+z') if lod else ())).move(s * 2.9, -1.03, 11.7))
        wall_torch(k, s * 3.45, y, 2.6, lod)
        k.add(C.box((0.95, 0.95, 0.9), 'stone_pale', shade=0.62).drop('-z').move(s * (W - 0.6), 0, 14.45))
    if not lod:
        k.add(ivy(r, 1.3, 1.8, 4).move(-2.6, y - 0.55, 9.5), ivy(r, 0.9, 1.3, 3, 'leaf_dark').move(3.9, -1.2, 13.6))
    return dict(ao=0.5, ao_dist=1.6)


STAND_ROWS, STAND_RISE, STAND_DEPTH = 5, 1.6, 3.2


def stand_half(y):
    """Half width of the wedge at depth y (-8 front, 8 back)."""
    return C.lerp(9.95, 12.7, (y + 8) / 16) / 2 + 0.02


def wedge(y0, y1, z0, z1, color, shade, a=-1.0, b=1.0, gap=0.0):
    """Block between the rays a..b (-1..1 across the wedge): top and front only."""
    h0, h1 = stand_half(y0), stand_half(y1)
    v = [(a * h0 + gap, y0, z0), (b * h0 - gap, y0, z0), (b * h0 - gap, y0, z1), (a * h0 + gap, y0, z1), (b * h1 - gap, y1, z1), (a * h1 + gap, y1, z1)]
    p = C.Part(v, [(0, 1, 2, 3), (3, 2, 4, 5)], color, shade)
    p.s[0] = [shade - 0.16] * 4
    return p


@model('props', 'arena_stand', 500, lod=True)
def arena_stand(k, lod):
    """Five rows of benches with a stair in the middle, on ground that climbs 1 in 2. z = 0 is the ground at the front."""
    r = k.r
    for i in range(STAND_ROWS):
        y0, z = -8 + STAND_DEPTH * i, STAND_RISE * (i + 1) - 0.1
        k.add(wedge(y0, y0 + STAND_DEPTH, z - STAND_RISE - (3.6 if i == 0 else 0.3), z, 'stone_warm', 0.42).jshade(r, 0.03))
        cuts = [(-0.985, -0.13), (0.13, 0.985)] if lod else [(-0.985, -0.7), (-0.7, -0.42), (-0.42, -0.13), (0.13, 0.41), (0.41, 0.7), (0.7, 0.985)]
        for j, (a, b) in enumerate(cuts):                        # seats, some worn, some with a cushion
            low = 0 if lod else r.choice((0, 0, 0.03, 0.08))
            k.add(wedge(y0 + 0.02 - 0.22, y0 + 1.35, z - 0.05, z + 0.5 - low, 'stone_pale', 0.64, a, b, 0 if lod else 0.03).jshade(r, 0.05))
            if not lod and (i * 5 + j * 3) % 7 == 0:
                k.add(wedge(y0 - 0.1, y0 + 1.0, z + 0.42, z + 0.6, r.choice(('cloth_red', 'cloth_teal', 'cloth_yellow')), 0.55, a + 0.05, b - 0.05))
        if not lod:                                              # stair: two steps up the riser of the row
            for d, up in ((0.75, 0.52), (0.3, 1.04)) if i else ():
                k.add(C.box((1.15, d, 0.52), 'stone_pale', shade=0.55).drop('-z', '+y').move(0, y0 - d / 2, z - STAND_RISE + up - 0.26))
            k.add(C.box((1.15, 0.5, 0.16), 'stone_pale', shade=0.6).drop('-z', '+y').move(0, y0 + 0.3, z + 0.08))
    z = STAND_RISE * STAND_ROWS - 0.1
    h = stand_half(7.6)
    k.add(C.box((2 * h, 0.7, 2.0), 'stone_warm', shade=0.5).drop('-z', '-x', '+x').move(0, 7.6, z + 1.0))    # wall at the back
    k.add(C.box((2 * h, 1.0, 0.35), 'stone_pale', shade=0.66).drop('-x', '+x').move(0, 7.6, z + 2.1))
    for x in (-4.7, -1.6, 1.6, 4.7):
        k.add(C.box((1.3, 0.7, 0.8), 'stone_pale', shade=0.62).drop('-z').move(x, 7.6, z + 2.65))
    return dict(ao=0.4, ao_dist=1.2)


@model('props', 'arena_awning', 420, lod=True)
def arena_awning(k, lod):
    """Striped sailcloth over the upper benches. Same origin as arena_stand."""
    r = k.r
    front, back, zf, zb = -0.6, 7.3, 8.9, 11.6
    for s in (-1, 1):
        k.add(C.tube([(s * 4.6, front, 3.0), (s * 4.6, front - 0.1, zf + 0.35)], 0.13, 3 if lod else 6, 'wood_dark', caps=not lod))
        k.add(C.tube([(s * 5.2, back, 7.5), (s * 5.2, back, zb + 0.6)], 0.14, 3 if lod else 6, 'wood_dark', caps=not lod))
        for x, y, z in (() if lod else ((s * 4.6, front - 0.1, zf + 0.3), (s * 5.2, back, zb + 0.55))):
            k.add(C.lathe([(0.1, 0), (0.24, 0.2), (0, 0.6)], 4 if lod else 5, 'gold', cap0=False, shade=0.6).move(x, y, z))
    n = 7

    def cloth(u, v):
        sag = 0.55 * math.sin(math.pi * u) + 0.5 * math.sin(math.pi * v)
        return ((u - 0.5) * C.lerp(9.4, 10.6, v), C.lerp(front - 0.3, back, v), C.lerp(zf, zb, v) - sag)
    p = C.sheet(cloth, n, 1 if lod else 4, 0.06, 'cloth_cream')
    p.color('cloth_red', lambda c, _: int((c.x / C.lerp(9.4, 10.6, (c.y - front) / (back - front)) + 0.5) * n * 0.9999) % 2 == 0)
    k.add(p.jshade(r, 0.02).light(0.12))
    for i in range(0, n, 2 if lod else 1):                       # valance
        x = (i - 3) * 9.4 / n
        z = zf - 0.55 * math.sin(math.pi * (i + 0.5) / n)
        w = 9.4 / n / 2
        k.add(C.extrude([(-w, -0.55), (0, -0.95), (w, -0.55), (w, 0.12), (-w, 0.12)], 0.06, 'cloth_red' if i % 2 == 0 else 'cloth_cream', shade=0.55).drop('+z', *(('-x', '+x') if lod else ())).move(x, front - 0.33, z))
    return dict(ao=0.25, ao_dist=1.5)
