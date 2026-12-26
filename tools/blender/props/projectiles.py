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
    """Heavy energy bolt."""
    k.add(spin(C.lathe([(0.05, 0), (0.07, 0.05), (0.06, 0.34), (0.04, 0.4)], 6, 'iron', shade=0.55)).move(0, 0.24, 0))
    for y in (0.12, -0.04):
        k.add(spin(C.lathe([(0.085, 0), (0.085, 0.05)], 6, 'brass')).move(0, y, 0))
    k.add(spin(C.lathe([(0.05, 0), (0.10, 0.07), (0.055, 0.2), (0, 0.34)], 6, 'e_cyan')).move(0, -0.14, 0).grad(-0.45, -0.1, 0.3, -0.1, 1))
    for i in range(3):
        f = C.extrude([(0.05, 0.0), (0.17, -0.09), (0.17, 0.03), (0.05, 0.15)], 0.03, 'cloth_orange', shade=0.55)
        k.add(f.rot(90, 0, 0).move(0, 0.2, 0).rot(0, i * 120, 0))
    k.add(spin(C.lathe([(0.0, 0), (0.05, 0.1)], 6, 'e_blue')).move(0, 0.34, 0))
    return dict(ao=0.3, ao_dist=0.12, ground=False)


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
    b = C.extrude([(-0.055, 0.0), (0.055, 0.0), (0.075, 0.12), (0.05, 0.30), (0.0, 0.46), (-0.05, 0.30), (-0.075, 0.12)], 0.045, 'steel', bevel=0.55, shade=0.6)
    b.color('e_violet', lambda c, n: abs(n.y) > 0.97)
    k.add(b.rot(90, 0, 0).move(0, -0.02, 0))
    k.add(C.extrude([(-0.17, 0.05), (-0.10, -0.03), (0.10, -0.03), (0.17, 0.05), (0.06, 0.035), (-0.06, 0.035)], 0.06, 'gold', bevel=0.1).rot(90, 0, 0).move(0, 0.0, 0))
    k.add(spin(C.lathe([(0.03, 0), (0.036, 0.09), (0.028, 0.19)], 6, 'cloth_purple')).move(0, 0.21, 0))
    for y in (0.07, 0.13):
        k.add(spin(C.lathe([(0.039, 0), (0.039, 0.02)], 6, 'gold')).move(0, y, 0))
    k.add(spin(C.lathe([(0, 0), (0.045, 0.04), (0, 0.085)], 6, 'e_violet')).move(0, 0.28, 0))
    return dict(ao=0.3, ao_dist=0.1, ground=False)


@model('projectiles', 'rock_shard', 200)
def rock_shard(k, lod):
    """Splintered boulder: five stone fangs around a molten core, long points forward."""
    r = k.r
    k.add(spin(C.lathe([(0, -0.20), (0.115, -0.04), (0.09, 0.14), (0, 0.24)], 6, 'e_ember', shade=0.6)).grad(-0.24, 0.2, 0.3, -0.35, 1))
    for i, (ln, w) in enumerate(((0.62, 0.115), (0.44, 0.10), (0.54, 0.105), (0.40, 0.095), (0.50, 0.10))):
        p = C.lathe([(w * 0.35, -0.22), (w, -0.08), (w * 0.82, ln * 0.45), (0, ln * 0.9)], 4, 'rock', phase=r.uniform(0, 1.5))
        p.jitter(r, 0.014).jshade(r, 0.1).light(0.16).grad(-0.2, ln, -0.14, 0.2)
        k.add(p.rot(90 - 9, 0, 0).move(0, 0.06, 0.128).rot(0, i * 72 + 8, 0))
    return dict(ao=0.35, ao_dist=0.12, ground=False)


@model('projectiles', 'spit_glob', 300)
def spit_glob(k, lod):
    r = k.r
    p = C.ico(0.19, 1, 'e_toxic', 0.5)
    p.map(lambda q: Vector((q.x * (1 - max(0, q.y) * 1.6), q.y * (1.0 if q.y < 0 else 1.9), q.z * (1 - max(0, q.y) * 1.6)))).jitter(r, 0.012)
    k.add(p.jshade(r, 0.14).grad(-0.2, 0.35, 0.25, -0.3, 1))
    for x, y, z, s in ((0.13, -0.10, 0.10, 0.07), (-0.12, -0.05, 0.12, 0.055), (0.02, -0.15, -0.12, 0.05), (-0.13, 0.06, -0.06, 0.06)):
        k.add(C.ico(s, 0, 'toxic', 0.85).move(x, y, z))
    for x, y, z, s in ((0.03, 0.46, 0.02, 0.055), (-0.05, 0.58, -0.03, 0.038), (0.04, 0.68, 0.0, 0.026)):
        k.add(C.lathe([(0, -s), (s, 0), (0, s * 1.7)], 5, 'e_toxic', shade=0.45).rot(-90, 0, 0).move(x, y, z))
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
    span, zc = 2.2, 1.15

    def wing(u, v):
        t = 2 * u - 1
        a = abs(t)
        x = span * t
        lead = -0.85 + 1.0 * a ** 1.5
        trail = 0.75 + 0.45 * a - (0.0 if round(u * n) % 2 == 0 else 0.22)
        return (x, C.lerp(lead, trail, v), zc + 0.42 * (1 - a * a) + 0.16 * math.sin(math.pi * v) * (1 - 0.6 * a) - 0.06 * v - 0.10 * (a ** 3))
    p = C.sheet(wing, n, 3, 0.04, 'cloth_red', back='cloth_crimson')
    for i in range(len(p.f)):
        c = p.centre(i)
        if i < n * 3 * 2:
            col = i % n
            if col in (3, 4):
                p.c[i] = 'cloth_yellow' if i < n * 3 else 'cloth_orange'
            elif col in (1, 6):
                p.c[i] = 'cloth_cream' if i < n * 3 else 'cloth_brown'
    k.add(p.light(0.08))
    mid = lambda u, v, d=0: Vector(wing(u, v)) + Vector((0, 0, d))
    for i in range(0, n + 1, 1):                                 # battens under the cloth
        u = i / n
        k.add(C.tube([mid(u, v, -0.035) for v in (0, 0.5, 1)], [0.03, 0.022, 0.012], 4, 'wood_light'))
    k.add(C.tube([mid(i / n, 0.0, 0) for i in range(n + 1)], [0.03] + [0.045] * (n - 1) + [0.03], 5, 'wood'))
    keel = [Vector((0, -1.05, zc + 0.42)), Vector((0, 0.0, zc + 0.40)), Vector((0, 1.0, zc + 0.36))]
    k.add(C.tube(keel, 0.045, 6, 'wood_dark'))
    k.add(C.lathe([(0.05, 0), (0.11, 0.06), (0.06, 0.2), (0, 0.3)], 6, 'gold').rot(90, 0, 0).move(0, -1.02, zc + 0.42))     # prow
    for s in (-1, 1):
        k.add(C.tube([(s * 0.42, 0, 0), (s * 0.30, 0, 0.62), (0, 0.0, zc + 0.38)], 0.028, 5, 'wood_dark'))                    # control frame
        k.add(C.tube([(s * 0.42, 0, 0.02), mid(0.5 + s * 0.36, 0.35, -0.05)], 0.012, 3, 'rope'))
        k.add(C.tube([(s * 0.42, 0, 0.02), mid(0.5 + s * 0.2, 0.9, -0.05)], 0.012, 3, 'rope'))
        k.add(C.cyl(0.04, 0.04, 0.2, 6, 'leather').rot(0, 90, 0).move(s * 0.24 - 0.1, 0, 0))
        k.add(C.sheet(lambda u, v, s=s: (s * (span * 0.98) + 0.10 * (u - .5) + 0.04 * math.sin(v * 6), 0.72 + v * 0.75, zc - 0.14 + 0.06 * math.sin(v * 7) - v * 0.12), 1, 3, 0.02, 'cloth_yellow'))   # streamers
    k.add(C.tube([(-0.5, 0, 0), (0.5, 0, 0)], 0.028, 6, 'wood_dark'))
    tail = C.extrude([(-0.42, 0.0), (0.42, 0.0), (0.16, 0.36), (0, 0.24), (-0.16, 0.36)], 0.05, 'cloth_yellow', bevel=0.04).rot(90, 0, 0).scale(1, -1, 1)
    k.add(tail.move(0, 0.9, zc + 0.39))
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
