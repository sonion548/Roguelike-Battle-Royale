"""Projectiles fly towards the model front (-Y in Blender, +Z in glTF and Unity) and pivot at
their centre. Also the glider and the revive marker."""
import math

import common as C
from mathutils import Vector
from . import model


def spin(p, x=0):
    """Lathe axis Z -> pointing forward (-Y)."""
    return p.rot(90, 0, 0)


@model('projectiles', 'arrow', 300)
def arrow(k, lod):
    k.add(spin(C.cyl(0.024, 0.024, 0.78, 5, 'wood_light')).move(0, 0.42, 0))
    k.add(C.extrude([(0.0, 0.17), (-0.095, -0.06), (0, -0.01), (0.095, -0.06)], 0.06, 'steel', bevel=0.35, shade=0.65).rot(90, 0, 0).move(0, -0.42, 0))
    k.add(spin(C.lathe([(0.032, 0), (0.03, 0.07)], 6, 'gold')).move(0, -0.3, 0))
    for i in range(3):
        f = C.extrude([(0.015, 0.0), (0.12, -0.05), (0.12, 0.07), (0.015, 0.23)], 0.016, 'cloth_red' if i else 'cloth_yellow', shade=0.6)
        k.add(f.rot(90, 0, 0).move(0, 0.40, 0).rot(0, 90 + i * 120, 0))
    k.add(spin(C.lathe([(0.026, 0), (0.022, 0.06)], 5, 'cloth_red')).move(0, 0.45, 0))
    return dict(ao=0.25, ao_dist=0.1, ground=False)


@model('projectiles', 'bolt', 300)
def bolt(k, lod):
    """Square forged nail, flat head at the back, a small charge at the point. Slim, so that nobody takes it for the rocket."""
    k.add(spin(C.lathe([(0.052, 0), (0.060, 0.30), (0.052, 0.36)], 4, 'steel', phase=math.pi / 4, shade=0.6)).move(0, 0.20, 0).jshade(k.r, 0.06))
    k.add(spin(C.lathe([(0.112, 0), (0.118, 0.03), (0.095, 0.055)], 4, 'iron', phase=math.pi / 4, shade=0.7)).move(0, 0.25, 0))
    k.add(spin(C.lathe([(0.068, 0), (0.068, 0.035)], 4, 'brass', phase=math.pi / 4)).move(0, 0.02, 0))
    k.add(spin(C.lathe([(0.050, 0), (0.046, 0.04), (0, 0.22)], 4, 'e_cyan', phase=math.pi / 4)).move(0, -0.15, 0).grad(-0.38, -0.1, 0.3, -0.1, 1))
    return dict(ao=0.25, ao_dist=0.1, ground=False)


@model('projectiles', 'fireball', 300)
def fireball(k, lod):
    r = k.r
    k.add(C.ico(0.2, 1, 'e_yellow', 0.65).jitter(r, 0.018).jshade(r, 0.25).move(0, -0.06, 0))
    for i in range(7):                                           # flames wrapping back from the core
        a = i * 360 / 7 + 10
        ln = 0.72 if i % 2 else 0.5
        p = C.tube([(0, -0.16, 0.13), (0, 0.02, 0.24), (0, 0.24, 0.19), (0.05, ln, 0.08 + 0.09 * (i % 2))], [0.03, 0.10, 0.075, 0], 4, 'e_fire')
        k.add(p.shade(0.75).grad(-0.1, ln, 0.1, -0.7, 1).rot(0, a, 0))
    k.add(C.tube([(0, 0.0, 0), (0.02, 0.4, 0.02), (0, 0.8, 0)], [0.15, 0.09, 0], 5, 'e_ember'))
    return dict(ao=0)


@model('projectiles', 'water_orb', 300)
def water_orb(k, lod):
    r = k.r
    k.add(C.ico(0.2, 1, 'e_blue', 0.6).jshade(r, 0.16).grad(-0.2, 0.2, -0.2, 0.2))
    for i, (t, R) in enumerate(((20, 0.31), (-35, 0.27))):        # swirling ribbons
        pts = [Vector((R * math.cos(a), R * math.sin(a), 0.03 * math.sin(3 * a))) for a in (0, .6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2)]
        k.add(C.tube(pts, [0, 0.03, 0.045, 0.05, 0.045, 0.035, 0.02, 0], 4, 'e_cyan').shade(0.7).rot(t, 25 * (1 - 2 * i), i * 150))
    for i in range(4):
        k.add(C.lathe([(0, -0.05), (0.045, 0.0), (0, 0.10)], 5, 'e_cyan', shade=0.85).rot(-90, 0, 0).move(0.12 * math.cos(i * 1.7), 0.3 + 0.09 * i, 0.12 * math.sin(i * 1.7)))
    return dict(ao=0)


@model('projectiles', 'dagger', 300)
def dagger(k, lod):
    """Four-edged needle with a cross guard: it shows the same width from every side."""
    b = spin(C.lathe([(0.055, 0), (0.105, 0.11), (0.075, 0.32), (0, 0.52)], 4, 'steel', cap0=False, shade=0.7)).move(0, 0.02, 0).light(0.14)
    k.add(b)
    for a in range(0, 360, 90):                                  # poison runs along the four edges
        k.add(C.Part([(0.050, 0.02, 0), (0.122, -0.09, 0), (0.092, -0.30, 0), (0.0, -0.54, 0), (0.07, -0.12, 0.022), (0.07, -0.12, -0.022)],
                     [(0, 4, 1), (1, 4, 2), (2, 4, 3), (0, 1, 5), (1, 2, 5), (2, 3, 5)], 'e_violet', 0.55).rot(0, a, 0))
    for a in (0, 90):
        k.add(C.extrude([(-0.17, 0.06), (-0.10, -0.03), (0.10, -0.03), (0.17, 0.06), (0.05, 0.04), (-0.05, 0.04)], 0.055, 'gold', bevel=0.1).rot(90, 0, 0).move(0, 0.03, 0).rot(0, a, 0))
    k.add(spin(C.lathe([(0.032, 0), (0.038, 0.09), (0.030, 0.17)], 6, 'cloth_purple')).move(0, 0.22, 0))
    k.add(spin(C.lathe([(0, 0), (0.050, 0.04), (0, 0.085)], 6, 'e_violet')).move(0, 0.29, 0))
    return dict(ao=0)


def plates(r, centres, gap):
    """Splits the unit sphere into convex plates around `centres` (direction, weight) with `gap` between them; -> lists of corners."""
    out = []
    for i, (c, w) in enumerate(centres):
        e = c.orthogonal().normalized()
        t = c.cross(e)
        poly = [c + (e * x + t * y) * 1.6 for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for j, (d, m) in enumerate(centres):
            if j == i:
                continue
            nrm = (d - c).normalized()
            side = lambda p: p.normalized().dot(nrm) - (m and (w - m)) * 0.5 + gap - (c.dot(nrm) + d.dot(nrm)) / 2
            cut = []
            for a, b in zip(poly, poly[1:] + poly[:1]):
                sa, sb = side(a), side(b)
                if sa <= 0:
                    cut.append(a)
                if (sa <= 0) != (sb <= 0):
                    cut.append(a.lerp(b, sa / (sa - sb)))
            poly = cut
        out.append((c, [p.normalized() for p in poly]))
    return out


@model('projectiles', 'rock_shard', 420)
def rock_shard(k, lod):
    """The boulder that golem and warlord throw: a closed mass 1.1 m across with glowing cracks, blunt in front, two spurs behind."""
    r = k.r
    k.add(C.ico(0.43, 1, 'e_ember', 0.5).jshade(r, 0.12))
    dirs = ((0.1, -1, 0.15, .30), (1, -0.25, 0.2, .12), (-0.95, -0.35, 0.35, 0), (0.15, 0.1, 1, .2), (-0.15, -0.1, -1, .15), (0.55, 0.85, -0.35, 0), (-0.55, 0.9, 0.3, .1), (0.75, -0.3, -0.85, 0))
    for c, poly in plates(r, [(Vector(d[:3]).normalized(), d[3]) for d in dirs], 0.035):
        if len(poly) < 3:
            continue
        back = c.y > 0.6
        R = 0.54 * r.uniform(0.95, 1.05)
        pts = [p * R * r.uniform(0.94, 1.04) for p in poly] + [p * 0.38 for p in poly]
        pts.append(c * R * 1.04 + (Vector((0, 0.24, 0)) if back else Vector((0, 0, 0))))
        p = C.hull(pts, 'rock' if r.random() < 0.6 else 'stone_dark', planar=6)
        k.add(p.jshade(r, 0.09).light(0.2))
    return dict(ao=0)


@model('projectiles', 'spit_glob', 420)
def spit_glob(k, lod):
    """Glowing venom breaking out of a dark violet skin, so that it stands out against grass as well as sand."""
    r = k.r
    S = 1.6
    body = lambda q: Vector((q.x * (1 - max(0, q.y) * 1.6), q.y * (1.0 if q.y < 0 else 1.9), q.z * (1 - max(0, q.y) * 1.6)))
    k.add(C.ico(0.19, 1, 'e_toxic', 0.5).map(body).jitter(r, 0.010).jshade(r, 0.12).grad(-0.2, 0.35, 0.25, -0.3, 1).scale(S))
    skin = C.ico(0.212, 1, 'slime_purple', 0.24).map(body).jitter(r, 0.008)
    keep = [i for i in range(len(skin.f)) if skin.centre(i).y > -0.02 + 0.05 * (i % 2)]          # ragged front edge
    skin = C.Part(skin.v, [skin.f[i] for i in keep] , 'slime_purple', 0.24).jshade(r, 0.08).light(0.12)
    k.add(skin.scale(S), C.Part([q * 0.985 for q in skin.v], [f[::-1] for f in skin.f], 'slime_purple', 0.15))
    for x, y, z, s in ((0.13, -0.11, 0.10, 0.06), (-0.12, -0.08, 0.13, 0.042), (0.03, -0.16, -0.11, 0.045), (-0.14, -0.06, -0.06, 0.055)):    # round bubbles
        k.add(C.ico(s, 1 if s > 0.05 else 0, 'e_toxic', 0.9).move(x, y, z).scale(S))
    for x, y, z, s in ((0.03, 0.46, 0.02, 0.055), (-0.05, 0.58, -0.03, 0.038), (0.04, 0.68, 0.0, 0.026)):
        k.add(C.lathe([(0, -s), (s, 0), (0, s * 1.7)], 5, 'slime_purple', shade=0.35).rot(-90, 0, 0).move(x, y, z).scale(S))
    return dict(ao=0)


@model('projectiles', 'rocket', 400)
def rocket(k, lod):
    k.add(spin(C.lathe([(0.08, 0), (0.115, 0.07), (0.115, 0.42), (0.10, 0.46)], 8, 'cloth_cream', shade=0.55)).move(0, 0.3, 0))
    k.add(spin(C.lathe([(0.12, 0), (0.125, 0.03), (0.10, 0.16), (0.045, 0.26), (0, 0.29)], 8, 'cloth_red', shade=0.55)).move(0, -0.13, 0))
    k.add(spin(C.lathe([(0.10, -0.005), (0.126, 0), (0.126, 0.05), (0.10, 0.055)], 8, 'iron', cap0=False, cap1=False, shade=0.6)).move(0, 0.12, 0))
    for i in range(4):
        f = C.extrude([(0.08, -0.02), (0.25, -0.16), (0.25, -0.05), (0.09, 0.2)], 0.035, 'cloth_orange', shade=0.55)
        k.add(f.rot(90, 0, 0).scale(1, 1, 1).move(0, 0.24, 0).rot(0, 45 + i * 90, 0))
    k.add(spin(C.lathe([(0.10, 0), (0.06, 0.09)], 8, 'iron', shade=0.5)).move(0, 0.37, 0))
    k.add(C.tube([(0, 0.34, 0), (0, 0.46, 0), (0, 0.78, 0)], [0.05, 0.085, 0], 6, 'e_fire').shade(0.9).grad(0.34, 0.78, 0.05, -0.75, 1))
    for s in (-1, 1):                                            # painted grin: little face, big attitude
        k.add(C.extrude([(0.02 * s, 0.0), (0.075 * s, 0.05), (0.07 * s, -0.01)][::-s], 0.02, 'black').rot(-52, 0, 0).move(0.0, -0.21, 0.10))
    return dict(ao=0.35, ao_dist=0.15, ground=False)


@model('props', 'drop_glider', 1500)
def drop_glider(k, lod):
    """Held while dropping in. ORIGIN = the grip bar between the hands; the wing is overhead."""
    r = k.r
    n = 8                                                       # scalloped kite wing, 4.4 m span
    span, zc, NOSE = 2.2, 1.15, 0.26

    def wing(u, v):
        t = 2 * u - 1
        a = abs(t)
        x = span * t
        lead = -1.10 + 1.15 * a ** 1.5
        trail = 0.95 + 0.42 * a - (0.0 if round(u * n) % 2 == 0 else 0.22)
        y = C.lerp(lead, trail, v)                              # nose up, so that the stripes show from behind
        return (x, y, zc + 0.42 * (1 - a * a) + 0.16 * math.sin(math.pi * v) * (1 - 0.6 * a) - 0.10 * (a ** 3) - NOSE * y)
    p = C.sheet(wing, n, 3, 0.04, 'cloth_red', back='cloth_red')
    for i in range(len(p.f)):
        if i < n * 3 * 2:
            col = i % n
            if col in (3, 4):
                p.c[i] = 'cloth_yellow'
            elif col in (1, 6):
                p.c[i] = 'cloth_cream'
            if i >= n * 3:                                      # the same stripes underneath, a step darker
                p.s[i] = [0.40] * len(p.f[i])
    k.add(p.light(0.08))
    mid = lambda u, v, d=0: Vector(wing(u, v)) + Vector((0, 0, d))
    for i in range(0, n + 1, 1):                                 # battens under the cloth
        u = i / n
        k.add(C.tube([mid(u, v, -0.035) for v in (0, 0.5, 1)], [0.03, 0.022, 0.012], 4, 'wood_light'))
    k.add(C.tube([mid(i / n, 0.0, 0) for i in range(n + 1)], [0.03] + [0.045] * (n - 1) + [0.03], 5, 'wood'))
    keel = [Vector((0, -1.25, zc + 0.42 + 1.25 * NOSE)), Vector((0, 0.0, zc + 0.40)), Vector((0, 1.35, zc + 0.40 - 1.35 * NOSE))]
    k.add(C.tube(keel, 0.045, 6, 'wood_dark'))
    k.add(C.lathe([(0.05, 0), (0.11, 0.06), (0.06, 0.2), (0, 0.3)], 6, 'gold').rot(90, 0, 0).move(0, -1.22, zc + 0.42 + 1.22 * NOSE))     # prow
    for s in (-1, 1):
        k.add(C.tube([(s * 0.42, 0, 0), (s * 0.30, 0, 0.62), (0, 0.0, zc + 0.38)], 0.028, 5, 'wood_dark'))                    # control frame
        k.add(C.tube([(s * 0.42, 0, 0.02), mid(0.5 + s * 0.36, 0.35, -0.05)], 0.012, 3, 'rope'))
        k.add(C.tube([(s * 0.42, 0, 0.02), mid(0.5 + s * 0.2, 0.9, -0.05)], 0.012, 3, 'rope'))
        k.add(C.cyl(0.04, 0.04, 0.2, 6, 'leather').rot(0, 90, 0).move(s * 0.24 - 0.1, 0, 0))
        k.add(C.sheet(lambda u, v, s=s: (s * (span * 0.98) + 0.10 * (u - .5) + 0.04 * math.sin(v * 6), 0.92 + v * 0.75, zc - 0.36 + 0.06 * math.sin(v * 7) - v * 0.12), 1, 3, 0.02, 'cloth_yellow'))   # streamers
    k.add(C.tube([(-0.5, 0, 0), (0.5, 0, 0)], 0.028, 6, 'wood_dark'))
    # swallowtail: flat fork plus an upright fin that reads from behind
    k.add(C.extrude([(-0.62, 0.0), (0.62, 0.0), (0.30, 0.62), (0, 0.34), (-0.30, 0.62)], 0.05, 'cloth_yellow', bevel=0.04).rot(90, 0, 0).scale(1, -1, 1).move(0, 1.10, zc + 0.43 - 1.35 * NOSE))
    k.add(C.extrude([(-0.02, 0.0), (0.62, 0.0), (0.72, 0.60), (0.34, 0.46)], 0.05, 'cloth_red', bevel=0.04).rot(0, 0, 90).move(0, 0.95, zc + 0.42 - 1.2 * NOSE))
    return dict(ao=0.35, ao_dist=0.5, ground=False)


@model('props', 'revive_marker', 700)
def revive_marker(k, lod):
    """Marks a downed teammate: ground ring, winged heart over a soul flame. 1.9 m tall."""
    r = k.r
    k.add(C.lathe([(0.62, 0), (0.60, 0.05), (0.50, 0.05), (0.48, 0)], 14, 'gold', cap0=False, cap1=False, shade=0.55))
    k.add(C.lathe([(0.49, 0.012), (0, 0.02)], 14, 'e_teal', cap0=False, shade=0.2))
    for i in range(4):
        k.add(C.extrude([(-0.08, 0), (0.08, 0), (0, 0.2)], 0.04, 'gold', shade=0.6).rot(-65, 0, 0).move(0, -0.62, 0.02).rot(0, 0, i * 90))
    k.add(C.lathe([(0.10, 0.05), (0.05, 0.3), (0.03, 0.62), (0, 0.86)], 5, 'e_teal', cap0=False, shade=0.6).grad(0.05, 0.86, -0.2, 0.3))
    heart = [(0, -0.30), (0.17, -0.12), (0.29, 0.05), (0.27, 0.20), (0.15, 0.27), (0.0, 0.17), (-0.15, 0.27), (-0.27, 0.20), (-0.29, 0.05), (-0.17, -0.12)]
    c = Vector((0, 0, 1.28))
    k.add(C.extrude(heart, 0.2, 'gold', bevel=0.1, shade=0.55).move(*c))
    for s in (0, 180):
        k.add(C.extrude([(x * 0.76, z * 0.76 + 0.005) for x, z in heart], 0.06, 'e_red', bevel=0.35, shade=0.45).light(0.2, (-0.4, -0.5, 0.8)).move(0, -0.115, 0).rot(0, 0, s).move(*c))
        for z in (-0.13, 0.0):                                   # two rising chevrons: get up
            k.add(C.extrude([(-0.13, z), (0, z + 0.10), (0.13, z), (0.13, z + 0.07), (0, z + 0.17), (-0.13, z + 0.07)], 0.04, 'e_white').drop('+y').move(0, -0.155, 0).rot(0, 0, s).move(*c))
    for s in (-1, 1):                                            # feathered wings
        for j, (ln, w, a, z) in enumerate(((0.62, 0.13, 38, 0.10), (0.52, 0.12, 18, 0.03), (0.38, 0.10, -2, -0.05))):
            f = C.extrude([(0, -w / 2), (ln * 0.7, -w * 0.62), (ln, 0.0), (ln * 0.66, w * 0.5), (0, w / 2)], 0.07, 'cloth_white', bevel=0.12, shade=0.58 - 0.06 * j)
            f.scale(s, 1, 1)
            k.add(f.rot(0, -s * a, 0).move(s * 0.22, 0.02 * j, z).move(*c))
    return dict(ao=0.35, ao_dist=0.3)
