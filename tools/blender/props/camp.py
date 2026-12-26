"""Small props: crates, camps, banners and barricades."""
import math

import common as C
from mathutils import Vector
from . import model
from .structures import moss, post


def flame(r, h, w, n=5, color='e_fire'):
    """Twisted flame tongue standing on z = 0, hot at the foot."""
    lean = Vector((r.uniform(-.3, .3), r.uniform(-.3, .3), 0)) * h
    p = C.lathe([(w * 0.55, 0), (w, h * 0.28), (w * 0.62, h * 0.62), (0, h)], n, color, cap0=False, phase=r.uniform(0, 1))
    p.map(lambda q: q + lean * (q.z / h) ** 2)
    return p.shade(0.9).grad(0, h, 0.05, -0.75).jshade(r, 0.06)


@model('props', 'crate', 600)
def crate(k, lod):
    r = k.r
    k.add(C.box((1.16, 1.16, 1.18), 'wood_dark', shade=0.25).move(0, 0, 0.64))
    for a in range(4):                                           # plank faces inside the frame
        for i in range(4):
            p = C.box((0.262, 0.05, 1.06), 'wood_light').drop('+y', '+z', '-z').shade(0.5 + r.uniform(-0.13, 0.08))
            k.add(p.move((i - 1.5) * 0.275, -0.585, 0.65).rot(0, 0, 90 * a))
        p = C.box((1.36, 0.06, 0.17), 'wood', shade=0.55).drop('+y', '+x', '-x')
        k.add(p.rot(0, 45 if a % 2 else -45, 0).move(0, -0.615, 0.65).rot(0, 0, 90 * a))
        for z in (0.09, 1.2):
            k.add(C.box((1.3 if a % 2 else 1.12, 0.17, 0.19), 'wood').occlude(0.45).shade(0.52 + r.uniform(-.06, .06)).move(0, -0.565, z).rot(0, 0, 90 * a))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.beam(0.2, 0.2, 1.0, 'wood', 0.045).move(sx * 0.55, sy * 0.55, 0.15))
            for z in (0.09, 1.21):                               # iron corners
                k.add(C.box((0.23, 0.23, 0.22), 'iron', shade=0.55).jitter(r, 0.01).move(sx * 0.555, sy * 0.555, z))
                k.add(C.lathe([(0.035, 0), (0, 0.025)], 4, 'gold', cap0=False, shade=0.7).rot(90, 0, 0).move(sx * 0.555, -0.68, z).rot(0, 0, 0 if sy < 0 else 180))
    for a in (0, 180):                                           # supply mark: a painted falling star
        k.add(*[p.drop('+y').move(0, -0.655, 0.66).rot(0, 0, a) for p in (C.extrude([(0, -0.27), (0.24, 0), (0, 0.27), (-0.24, 0)], 0.03, 'cloth_red', shade=0.6),
              C.extrude([(0, -0.15), (0.045, -0.045), (0.14, 0), (0.045, 0.045), (0, 0.15), (-0.045, 0.045), (-0.14, 0), (-0.045, -0.045)], 0.045, 'cloth_cream', shade=0.7))])
    for i in range(4):
        k.add(C.plank(1.0, 0.245, 0.06, 'wood_light', r).jshade(r, 0.07).move(0, (i - 1.5) * 0.255, 1.25))
    k.add(C.plank(1.02, 0.2, 0.05, 'wood', r).rot(0, 0, 90).move(0.0, 0, 1.275))
    return dict(ao=0.6, ao_dist=0.35)


@model('props', 'barrel', 600)
def barrel(k, lod):
    r = k.r
    n = 12
    prof = [(0.41, 0), (0.50, 0.3), (0.525, 0.62), (0.50, 0.94), (0.41, 1.25)]
    p = C.lathe(prof, n, 'wood', cap0=False, cap1=False)
    tone = [r.uniform(-0.12, 0.1) for _ in range(n)]
    for i in range(len(p.f)):
        p.s[i] = [q + tone[i % n] for q in p.s[i]]
        if i % n in (3, 8):
            p.c[i] = 'wood_light'
    k.add(p)
    k.add(C.lathe([(0.41, 1.25), (0.34, 1.25), (0.34, 1.17)], n, 'wood_dark', cap0=False, cap1=False, shade=0.65))
    for i in range(3):
        k.add(C.box((0.215, 0.66 if i == 1 else 0.5, 0.03), 'wood_light').drop('-z').shade(0.45 + r.uniform(-.1, .1)).move((i - 1) * 0.225, 0, 1.18))
    for z, q in ((0.17, 0.478), (0.96, 0.505)):                    # hoops
        k.add(C.lathe([(q - 0.035, z - .06), (q + 0.02, z - .06), (q + 0.02 + (0.012 if z < .5 else -0.02), z + .06), (q - 0.035, z + .06)], n, 'iron', cap0=False, cap1=False, shade=0.6))
        for i in range(4):
            k.add(C.box((0.05, 0.03, 0.05), 'steel', shade=0.75).drop('+y').move(0, -(q + 0.022) * 0.975, z).rot(0, 0, i * 90 + 15))
    k.add(C.lathe([(0.51, 0.53), (0.552, 0.56), (0.552, 0.67), (0.51, 0.70)], n, 'rope', cap0=False, cap1=False, shade=0.55))
    k.add(C.lathe([(0.07, 0), (0.05, 0.1)], 6, 'wood_dark', cap0=False).rot(90, 0, 0).move(0.0, -0.52, 0.42))
    k.add(C.box((0.05, 0.05, 0.16), 'wood_light').move(0, -0.6, 0.46))
    k.add(C.lathe([(0.06, 0), (0.035, 0.05)], 6, 'wood_light', cap0=False).move(0.17, 0.08, 1.19))
    return dict(ao=0.55, ao_dist=0.4)


@model('props', 'tent', 1200)
def tent(k, lod):
    """Hide yurt of the monster camps: an upright wall and a low roof fill the circle collider (r = 1.7, h = 2.3)."""
    r = k.r
    n = 9
    ang = lambda i: -math.pi / 2 + 2 * math.pi * (i + 0.5) / n
    rows = [(1.70, 0.0), (1.66, 1.15), (0.98, 1.78), (0.2, 2.22)]
    cols = ('leather', 'fur_brown', 'leather', 'cloth_brown', 'fur_brown', 'leather', 'cloth_brown', 'leather', 'fur_brown')
    at = lambda a, rad, z: Vector((rad * math.cos(a), rad * math.sin(a), z))
    k.add(C.lathe([(1.56, 0.0), (1.52, 1.12), (0.9, 1.7), (0.1, 2.1)], n, 'cloth_black', shade=0.25, phase=ang(0)))   # dark inside
    for i in range(n):
        a0, a1, door = ang(i), ang(i + 1), i == n - 1            # the ninth panel has the doorway (-Y): roof only

        def fn(u, v, a0=a0, a1=a1, door=door):
            q = 1 + 2 * v if door else 3 * v
            j = min(2, int(q + 1e-6))
            m = 0.965 if 0.2 < u < 0.8 else 1
            return at(C.lerp(a0, a1, u), m * C.lerp(rows[j][0], rows[j + 1][0], q - j), C.lerp(rows[j][1], rows[j + 1][1], q - j) + (0.07 if v == 0 and m < 1 and not door else 0))
        k.add(C.sheet(fn, 2, 2 if door else 3, 0.05, cols[i]).jshade(r, 0.05).grad(0, 2.2, -0.04, 0.16))
        mid = math.degrees((a0 + a1) / 2) + 90
        # crimson valance with fangs hides the seam between wall and roof
        k.add(C.brick(1.17, 0.07, 0.20, 'cloth_crimson', 0.02).move(0, -1.60, 0.98).rot(0, 0, mid))
        for s in (-1, 0, 1):
            k.add(C.Part([(-0.12, 0, 0), (0.12, 0, 0), (0, 0, -0.30), (0, 0.05, -0.06)], [(0, 2, 1), (0, 1, 3), (1, 2, 3), (2, 0, 3)], 'bone', 0.62).move(s * 0.36, -1.645, 0.99).rot(0, 0, mid))
    for s in (-1, 1):                                            # two hides hang two thirds closed over the doorway
        lo = lambda u, v, s=s: Vector((s * C.lerp(0.60, 0.16 + 0.10 * v, u), -1.66 - 0.10 * math.sin(u * 3.1) * v - 0.05 * u, 1.02 * (1 - v)))
        q = C.sheet((lambda u, v: lo(1 - u, 1 - v)) if s > 0 else (lambda u, v: lo(u, 1 - v)), 2, 2, 0.04, 'cloth_red', back='cloth_crimson')
        k.add(q.jshade(r, 0.05).grad(0, 1.1, -0.14, 0.08))
    for i in range(0, n, 2):                                     # poles cross at the top
        a = ang(i) + 0.1
        k.add(C.tube([at(a, 0.42, 2.02), at(a + math.pi, 0.34, 2.78 + r.uniform(-0.15, 0.2))], [0.055, 0.04], 4, 'wood_light').jshade(r, 0.05))
    k.add(C.lathe([(0.25, 2.12), (0.31, 2.19), (0.31, 2.26), (0.25, 2.33)], 7, 'rope'))
    for s in (-1, 1):                                            # great tusks guard the doorway
        k.add(C.tube([(s * 0.80, -1.58, -0.02), (s * 0.98, -1.74, 0.55), (s * 0.86, -1.76, 1.15), (s * 0.42, -1.70, 1.62)], [0.17, 0.15, 0.10, 0], 6, 'bone').grad(0, 1.6, -0.12, 0.2).jshade(r, 0.03))
        k.add(C.cyl(0.19, 0.18, 0.16, 6, 'rope').rot(-8, 8 * s, 0).move(s * 0.84, -1.61, 0.16))
    for i in range(1, n - 1):                                    # pegs
        a = ang(i)
        k.add(C.cyl(0.05, 0.035, 0.22, 4, 'bone').rot(0, 14, math.degrees(a)).move(1.74 * math.cos(a), 1.74 * math.sin(a), 0))
    sk = [C.lathe([(0.05, -0.16), (0.1, -0.13), (0.15, 0.02), (0.11, 0.13), (0, 0.17)], 6, 'bone', phase=0.52, shade=0.6).scale(1, 0.85, 1)]   # skull over the door
    for s in (-1, 1):
        sk += [C.box((0.07, 0.06, 0.07), 'coal', shade=0.2).drop('+y').move(s * 0.06, -0.095, 0.02), C.tube([(s * 0.1, 0, 0.08), (s * 0.28, -0.02, 0.16), (s * 0.32, -0.04, 0.34)], [0.05, 0.035, 0], 4, 'horn')]
    k.add(*[p.scale(1.5).move(0, -1.56, 1.36) for p in sk])
    return dict(ao=0.5, ao_dist=0.8)


@model('props', 'campfire', 600)
def campfire(k, lod):
    r = k.r
    k.add(C.lathe([(0.62, 0), (0.5, 0.05), (0.0, 0.09)], 9, 'coal', cap0=False, shade=0.5).jshade(r, 0.1))
    for i in range(7):
        a = i * 2 * math.pi / 7 + r.uniform(-0.08, 0.08)
        s = r.uniform(0.25, 0.33)
        k.add(C.crag(r, s, s * 0.85, s * 0.72, 5, 0.1, 'stone' if i % 3 else 'stone_dark').rot(0, 0, math.degrees(a)).move(0.66 * math.cos(a), 0.66 * math.sin(a), -0.02))
    for i in range(5):                                           # teepee of charred logs
        a = i * 1.257 + 0.2
        d = Vector((math.cos(a), math.sin(a), 0))
        p = C.tube([d * 0.52 + Vector((0, 0, 0.06)), d * -0.06 + Vector((0, 0, 0.58 + 0.05 * (i % 2)))], [0.085, 0.07], 5, 'bark')
        p.c[-2] = 'end_grain'
        k.add(p.jshade(r, 0.06).grad(0.05, 0.5, 0.05, -0.32))
    for i in range(3):
        a = i * 2.1
        k.add(C.lathe([(0, 0), (0.07, 0.04), (0, 0.09)], 4, 'e_ember', shade=0.5).jshade(r, 0.2).move(0.3 * math.cos(a) * (0.6 + 0.4 * (i % 2)), 0.3 * math.sin(a), 0.06))
    for x, y, h, w in ((0, 0, 1.0, 0.17), (0.17, -0.1, 0.68, 0.12), (-0.18, -0.06, 0.74, 0.12), (0.03, 0.18, 0.6, 0.11), (-0.02, -0.2, 0.5, 0.1)):
        k.add(flame(r, h, w).move(x, y, 0.1))
    for s in (-1, 1):                                            # roasting spit
        k.add(C.tube([(s * 0.62, 0.02, 0), (s * 0.6, 0, 0.92)], [0.045, 0.035], 4, 'wood_dark'), C.tube([(s * 0.6, 0, 0.8), (s * 0.66, 0.1, 1.0)], [0.03, 0.02], 3, 'wood_dark'))
    k.add(C.tube([(-0.8, 0, 0.9), (0.8, 0, 0.93)], 0.024, 4, 'iron'))
    k.add(C.lathe([(0.05, -0.2), (0.12, -0.1), (0.13, 0.08), (0.06, 0.2)], 5, 'cloth_orange', shade=0.35).jshade(r, 0.08).rot(0, 88, 0).move(0, 0, 0.92))
    return dict(ao=0.4, ao_dist=0.4)


@model('props', 'banner', 600)
def banner(k, lod):
    r = k.r
    for i in range(5):
        a = i * 1.257
        k.add(C.crag(r, 0.24, 0.2, 0.2, 5, 0.1, 'stone').move(0.17 * math.cos(a), 0.17 * math.sin(a), -0.02))
    k.add(C.tube([(0, 0, 0), (0.02, 0, 1.4), (0, 0, 3.8)], [0.075, 0.065, 0.055], 6, 'wood_dark').jshade(r, 0.04))
    for z in (1.25, 2.75):
        k.add(C.cyl(0.095, 0.095, 0.16, 6, 'rope').move(0.015, 0, z))
    k.add(C.lathe([(0.05, 0), (0.12, 0.06), (0.05, 0.12), (0.13, 0.22), (0, 0.5)], 4, 'gold', shade=0.55).scale(1, 0.55, 1).move(0, 0, 3.72))
    k.add(C.tube([(-0.72, -0.1, 3.42), (0.72, -0.1, 3.42)], 0.05, 6, 'wood'))
    for s in (-1, 1):
        k.add(C.lathe([(0, 0), (0.08, 0.07), (0, 0.16)], 5, 'gold').rot(0, 90 * s, 0).move(s * 0.7, -0.1, 3.42))

    def cloth(u, v):
        return ((0.5 - u) * -1.2, -0.13 - 0.07 * math.sin(v * 5.2 + u * 2.2) - 0.03 * v, 1.53 + v * 1.85 + (0.34 if v == 0 and u == 0.5 else 0))
    p = C.sheet(cloth, 4, 5, 0.04, 'cloth_red')
    p.color('cloth_crimson', lambda c, n: abs(c.x) > 0.42)
    k.add(p.jshade(r, 0.03).light(0.12, (0, -1, 0.6)))
    em = []                                                      # emblem: a comet inside a diamond
    D = [(0.36, 0), (0, 0.46), (-0.36, 0), (0, -0.46)]
    for (x0, z0), (x1, z1) in zip(D, D[1:] + D[:1]):
        q = 0.76
        em.append(C.extrude([(x0, z0), (x1, z1), (x1 * q, z1 * q), (x0 * q, z0 * q)], 0.05, 'cloth_yellow', shade=0.6))
    em.append(C.extrude([(0, -0.2), (0.13, -0.05), (0.05, 0.03), (0.1, 0.26), (-0.03, 0.08), (-0.13, -0.03)], 0.05, 'cloth_yellow', shade=0.68))
    k.add(*[q.drop('+y').rot(3, 0, 0).move(0, -0.225, 2.55) for q in em])
    return dict(ao=0.35, ao_dist=0.5)


@model('props', 'spikes', 600)
def spikes(k, lod):
    r = k.r
    k.add(C.tube([(-1.58, 0.2, 0.42), (0, 0.17, 0.45), (1.58, 0.2, 0.4)], [0.12, 0.13, 0.11], 6, 'bark').jshade(r, 0.06))
    k.add(C.tube([(-1.5, 0.05, 0.12), (1.5, 0.05, 0.1)], [0.11, 0.12], 6, 'bark_dark').jshade(r, 0.06))
    for i in range(7):
        x = (i - 3) * 0.44 + r.uniform(-0.04, 0.04)
        s = 1.05 if i % 2 else r.uniform(0.80, 0.9)
        tip = Vector((x + r.uniform(-0.1, 0.1), -0.42 * s, min(1.3, 1.24 * s)))
        lo = Vector((x + r.uniform(-0.05, 0.05), 0.4, 0.0))
        w = r.uniform(0.11, 0.14)
        p = C.tube([lo, lo.lerp(tip, 0.70), tip], [w * 0.9, w, 0], 6, 'wood').jshade(r, 0.05)
        for j in range(6, 12):
            p.c[j] = 'end_grain'
            p.s[j] = [0.62 + r.uniform(-.08, .08)] * len(p.f[j])
        k.add(p)
        k.add(C.lathe([(w * 1.35, -0.07), (w * 1.35, 0.07)], 5, 'rope', shade=0.55).rot(55, 0, 0).move(*lo.lerp(tip, 0.34)))
    for x, a, c in ((-0.86, 10, 'cloth_red'), (0.46, -14, 'cloth_red')):      # warning rags
        k.add(C.extrude([(-0.09, 0), (-0.02, -0.34), (0.03, -0.24), (0.11, -0.40), (0.09, 0)], 0.03, c, shade=0.55).rot(0, a, 0).move(x, -0.17, 0.80))
    for x in (-1.2, 1.2):                                        # crossed props behind
        k.add(C.tube([(x - 0.2, -0.32, 0.0), (x + 0.12, 0.34, 0.72)], 0.07, 5, 'bark_dark'))
    k.add(moss(r, 0.7, 0.4).move(-0.8, 0.1, 0.02), C.crag(r, 0.34, 0.28, 0.22, 5, 0.1, 'stone').move(0.95, -0.2, -0.02), C.crag(r, 0.24, 0.2, 0.15, 5, 0.1, 'stone').move(-1.35, -0.28, -0.02))
    return dict(ao=0.45, ao_dist=0.5)
