"""Things characters place or summon. Origin on the ground (drone: centre of the body)."""
import math

import common as C
from mathutils import Vector
from . import model
from .camp import flame
from .structures import moss


def rivets(k, pts, color='brass', s=0.022, rot=(90, 0, 0)):
    for p in pts:
        k.add(C.lathe([(s, 0), (0, s * 0.8)], 5, color, cap0=False, shade=0.75).rot(*rot).move(*p))


@model('deploy', 'turret', 1500)
def turret(k, lod):
    """Clockwork sentry: tripod body plus child node `Head` (yaw about its own origin)."""
    r = k.r
    for i in range(3):                                           # legs
        a = -90 + 180 + i * 120
        leg = [C.box((0.15, 0.2, 0.56), 'cloth_orange', bevel=0.035).rot(0, 48, 0).move(0.32, 0, 0.36),
               C.box((0.11, 0.13, 0.34), 'iron', bevel=0.025).rot(0, 12, 0).move(0.55, 0, 0.16),
               C.lathe([(0.17, 0), (0.15, 0.05), (0.06, 0.09)], 7, 'brass', cap0=False).move(0.58, 0, 0),
               C.lathe([(0.075, -0.12), (0.075, 0.12)], 7, 'brass').rot(90, 0, 0).move(0.51, 0, 0.29)]
        k.add(*[p.rot(0, 0, a) for p in leg])
    k.add(C.lathe([(0.13, 0.2), (0.22, 0.3), (0.24, 0.48), (0.17, 0.56)], 8, 'iron', shade=0.55))
    k.add(C.lathe([(0.265, 0.36), (0.265, 0.44)], 8, 'brass', shade=0.55))
    for i in range(10):                                          # turntable gear
        k.add(C.box((0.07, 0.07, 0.07), 'brass').drop('-y').move(0, 0.27, 0.59).rot(0, 0, i * 36))
    k.add(C.lathe([(0.25, 0.555), (0.25, 0.625)], 10, 'brass', shade=0.6))
    base = k.finish('turret', ao=0.5, ao_dist=0.4)
    h = C.Kit('turret_head')
    o = Vector((0, 0, 0.63))
    h.add(C.lathe([(0.17, 0), (0.15, 0.09)], 8, 'iron', cap0=False))
    prof = [(-0.36, 0.10), (0.26, 0.07), (0.34, 0.20), (0.30, 0.40), (0.06, 0.50), (-0.30, 0.36)]      # side view, -x = front
    p = C.extrude(prof, 0.42, 'cloth_orange', bevel=0.10).rot(0, 0, 90)
    h.add(p.light(0.08))
    h.add(C.box((0.47, 0.09, 0.46), 'iron', bevel=0.02).move(0, 0.02, 0.27).map(lambda q: Vector((q.x, q.y + (q.z - .2) * 0.15, q.z))))
    h.add(C.extrude([(-0.13, -0.05), (0.13, -0.05), (0.10, 0.12), (-0.10, 0.12)], 0.1, 'iron', bevel=0.1).move(0, -0.33, 0.27))
    h.add(C.lathe([(0.085, 0), (0.085, 0.03), (0.0, 0.07)], 8, 'e_cyan').rot(90, 0, 0).move(0, -0.38, 0.30))
    h.add(C.lathe([(0.115, 0), (0.105, 0.045)], 8, 'brass', shade=0.6).rot(90, 0, 0).move(0, -0.36, 0.30))
    for s in (-1, 1):                                            # twin barrels
        x = s * 0.27
        h.add(C.lathe([(0.075, 0), (0.075, 0.28), (0.05, 0.30)], 8, 'iron', shade=0.55).rot(90, 0, 0).move(x, 0.02, 0.19))
        h.add(C.lathe([(0.045, 0), (0.045, 0.34)], 6, 'steel', cap0=False).rot(90, 0, 0).move(x, -0.26, 0.19))
        h.add(C.lathe([(0.05, 0), (0.075, 0.03), (0.075, 0.12), (0.045, 0.12)], 8, 'brass').rot(90, 0, 0).move(x, -0.55, 0.19))
        h.add(C.lathe([(0.048, 0), (0, 0.004)], 8, 'black', cap0=False).rot(90, 0, 0).move(x, -0.671, 0.19))
    h.add(C.lathe([(0.15, -0.07), (0.17, -0.05), (0.17, 0.05), (0.15, 0.07)], 9, 'brass').rot(0, 90, 0).move(0.31, 0.16, 0.36))     # ammo drum
    h.add(C.lathe([(0.10, 0), (0.0, 0.03)], 9, 'cloth_red', cap0=False).rot(0, 90, 0).move(0.38, 0.16, 0.36))
    h.add(C.tube([(-0.2, 0.18, 0.4), (-0.22, 0.24, 0.58), (-0.2, 0.33, 0.62)], [0.05, 0.045, 0.055], 6, 'copper'))               # exhaust
    h.add(C.tube([(0.1, 0.2, 0.44), (0.13, 0.24, 0.74)], [0.014, 0.008], 4, 'steel'), C.ico(0.035, 0, 'e_red').move(0.13, 0.24, 0.76))
    rivets(h, [(s * 0.217, y, z) for s in (-1, 1) for y, z in ((-0.2, 0.3), (0.2, 0.16))], rot=(0, 0, 0))
    for q in h.parts:
        q.move(*o)
    head = h.finish('Head', origin=o, parent=base, ao=0.5, ao_dist=0.35, ground=False)
    return [base, head]


@model('deploy', 'mine', 600)
def mine(k, lod):
    r = k.r
    k.add(C.lathe([(0.40, 0), (0.42, 0.06), (0.34, 0.15), (0.17, 0.20)], 10, 'iron', cap0=False, shade=0.55).light(0.08))
    k.add(C.lathe([(0.30, 0.165), (0.29, 0.2), (0.2, 0.225)], 10, 'cloth_orange', cap0=False, shade=0.55))
    for i in range(5):
        a = i * 72
        k.add(C.extrude([(-0.07, 0), (0.07, 0), (0.045, 0.16), (-0.045, 0.16)], 0.06, 'brass', bevel=0.1).rot(-58, 0, 0).move(0, -0.42, 0.03).rot(0, 0, a))         # clamp legs
        k.add(C.lathe([(0.035, 0), (0, 0.11)], 5, 'steel', cap0=False).rot(38, 0, 0).move(0, -0.3, 0.18).rot(0, 0, a + 36))
        k.add(C.box((0.05, 0.10, 0.02), 'black').drop('-z').rot(16, 0, 0).move(0, -0.25, 0.212).rot(0, 0, a))
    k.add(C.lathe([(0.15, 0.2), (0.15, 0.25), (0.12, 0.27)], 8, 'brass', cap0=False, shade=0.6))
    k.add(C.lathe([(0.115, 0.26), (0.1, 0.33), (0.05, 0.37), (0, 0.38)], 8, 'e_red', cap0=False, shade=0.3).grad(0.26, 0.38, 0, 0.35))
    for a in (45, 135):
        k.add(C.tube([Vector((0.15 * math.cos(math.radians(t)), 0, 0.25 + 0.17 * math.sin(math.radians(t)))) for t in (0, 45, 90, 135, 180)], 0.014, 4, 'steel').rot(0, 0, a))
    return dict(ao=0.5, ao_dist=0.3)


@model('deploy', 'beacon', 900)
def beacon(k, lod):
    """Repair beacon: a lantern mast that throws healing light."""
    r = k.r
    for i in range(4):
        q = [C.box((0.12, 0.34, 0.07), 'cloth_teal', bevel=0.025).rot(16, 0, 0).move(0, -0.27, 0.09), C.lathe([(0.075, 0), (0.05, 0.05)], 6, 'brass', cap0=False).move(0, -0.43, 0)]
        k.add(*[p.rot(0, 0, 45 + i * 90) for p in q])
    k.add(C.lathe([(0.2, 0.05), (0.22, 0.14), (0.15, 0.24), (0.09, 0.3)], 8, 'iron', cap0=False, shade=0.55), C.lathe([(0.17, 0.215), (0.17, 0.255)], 8, 'brass', shade=0.6))
    k.add(C.lathe([(0.065, 0.28), (0.05, 0.85)], 6, 'steel', cap0=False, cap1=False))
    for z in (0.42, 0.56, 0.70):
        k.add(C.lathe([(0.085, 0), (0.085, 0.05)], 6, 'copper').move(0, 0, z))
    k.add(C.lathe([(0.06, 0.82), (0.17, 0.9), (0.19, 0.95), (0.12, 0.97)], 8, 'brass', cap0=False))
    k.add(C.lathe([(0.10, 0.97), (0.155, 1.12), (0.1, 1.3), (0, 1.38)], 6, 'e_green', cap0=False, shade=0.5).jshade(r, 0.18))
    for i in range(4):                                           # cage
        k.add(C.tube([Vector((0.16, 0, 0.94)), Vector((0.225, 0, 1.12)), Vector((0.16, 0, 1.32)), Vector((0.03, 0, 1.42))], 0.02, 4, 'brass', caps=False).rot(0, 0, i * 90 + 45))
    k.add(C.lathe([(0.12, 1.38), (0.08, 1.44), (0.03, 1.5), (0.045, 1.55), (0, 1.62)], 6, 'brass', cap0=False))
    for a in (0, 180):                                           # plus signs: "this heals"
        k.add(*[p.rot(0, 0, a) for p in (C.box((0.07, 0.04, 0.2), 'e_green', shade=0.7).drop('+y').move(0, -0.235, 0.68), C.box((0.2, 0.04, 0.07), 'e_green', shade=0.7).drop('+y').move(0, -0.235, 0.68))])
        k.add(C.lathe([(0.17, 0), (0.17, 0.05)], 8, 'cloth_teal', cap0=True).rot(90, 0, 0).move(0, -0.17, 0.68).rot(0, 0, a))
    k.add(C.box((0.1, 0.36, 0.1), 'iron').move(0, 0, 0.68))
    return dict(ao=0.45, ao_dist=0.35)


def face(k, y, z, s, eye='e_fire', wood='wood_light'):
    """Carved mask facing -Y: brow, nose, glowing eyes and a toothed mouth."""
    for a in (-1, 1):
        k.add(C.extrude([(0.02, -0.03), (0.21, 0.05), (0.19, 0.13), (0.0, 0.05)] if a > 0 else [(0.0, 0.05), (-0.19, 0.13), (-0.21, 0.05), (-0.02, -0.03)], 0.12, wood, shade=0.62).scale(s).move(0, y - 0.01, z + 0.13 * s))
        k.add(C.extrude([(0.03 * a, -0.05), (0.15 * a, -0.035), (0.17 * a, 0.09), (0.03 * a, 0.03)][::a], 0.05, eye, shade=0.6).drop('+y').scale(s).move(0, y - 0.005, z + 0.04 * s))
    k.add(C.Part([(-0.05, 0, -0.1), (0.05, 0, -0.1), (0, -0.13, -0.08), (0, -0.02, 0.1)], [(0, 1, 2), (1, 3, 2), (0, 2, 3)], wood, 0.6).scale(s).move(0, y, z))


@model('deploy', 'totem', 900)
def totem(k, lod):
    """Flame totem: two stacked carved heads with a burning brazier on top."""
    r = k.r
    for i in range(6):
        a = i * 1.05
        k.add(C.crag(r, 0.24, 0.2, 0.18, 5, 0.1, 'stone_dark').move(0.33 * math.cos(a), 0.33 * math.sin(a), -0.02))
    k.add(C.lathe([(0.30, 0), (0.27, 0.12), (0.29, 0.62), (0.25, 0.68)], 8, 'wood', phase=math.pi / 8, cap0=False).jshade(r, 0.05))
    k.add(C.lathe([(0.29, 0), (0.29, 0.07)], 8, 'cloth_red', phase=math.pi / 8).move(0, 0, 0.67))
    k.add(C.lathe([(0.24, 0.74), (0.27, 0.84), (0.25, 1.28), (0.21, 1.34)], 8, 'cloth_orange', phase=math.pi / 8, cap0=False).jshade(r, 0.05))
    face(k, -0.265, 0.42, 1.0)
    face(k, -0.245, 1.08, 0.95, wood='cloth_yellow')
    for z, w, c in ((0.18, 0.30, 'bone'), (0.87, 0.26, 'bone')):    # tooth rows
        k.add(C.box((w + 0.06, 0.08, 0.1), 'coal', shade=0.2).move(0, -0.25, z + 0.02))
        for i in range(4):
            x = (i - 1.5) * w / 4
            k.add(C.Part([(-0.03, 0, 0.05), (0.03, 0, 0.05), (0, -0.03, 0.05), (0, -0.01, -0.06)], [(0, 2, 1), (0, 3, 2), (2, 3, 1)], c, 0.65).scale(1, 1, 1 if i % 3 else 1.3).move(x, -0.29, z + 0.02))
    for s in (-1, 1):                                            # wing boards with painted feather tips
        for j, (ln, z, a) in enumerate(((0.52, 1.13, 24), (0.42, 0.98, 6), (0.30, 0.85, -12))):
            p = C.extrude([(0, -0.05), (ln * 0.75, -0.06), (ln, 0.02), (ln * 0.72, 0.075), (0, 0.06)], 0.05, ('cloth_red', 'cloth_yellow', 'cloth_teal')[j], shade=0.55)
            if s < 0:
                p.scale(-1, 1, 1)
            k.add(p.rot(0, -a * s, 0).move(s * 0.2, 0.04, z))
    k.add(C.lathe([(0.12, 1.32), (0.2, 1.38), (0.31, 1.54), (0.27, 1.54), (0.1, 1.44)], 8, 'iron', cap0=False, shade=0.6))
    k.add(C.lathe([(0.225, 0), (0, 0.05)], 8, 'e_ember', cap0=False, phase=math.pi / 8).jshade(r, 0.2).move(0, 0, 1.505))
    for a in (90, 180, 270):                                     # painted war marks on the plain sides
        for z, w, c in ((1.10, 0.25, 'cloth_cream'), (0.42, 0.285, 'cloth_teal')):
            k.add(C.extrude([(-0.075, 0), (0, -0.13), (0.075, 0), (0, 0.13)], 0.04, c, shade=0.58).drop('+y').move(0, -w, z).rot(0, 0, a))
    for x, y, h, w in ((0, 0, 0.62, 0.14), (0.12, -0.05, 0.42, 0.09), (-0.12, -0.03, 0.46, 0.09), (0.0, 0.12, 0.4, 0.09)):
        k.add(flame(r, h, w).move(x, y, 1.5))
    return dict(ao=0.5, ao_dist=0.35)


@model('deploy', 'decoy', 1000)
def decoy(k, lod):
    """Scarecrow stand-in: hooded cloak on a cross pole, stitched sack face, glowing eyes."""
    r = k.r
    k.add(C.tube([(0, 0.03, 0), (0.02, 0.03, 0.8)], [0.05, 0.045], 6, 'wood_dark'))
    for a in (30, 150, 270):
        k.add(C.tube([(0, 0, 0.16), (0.3, 0, 0.0)], [0.035, 0.035], 5, 'wood_dark').rot(0, 0, a))
    k.add(C.tube([(-0.62, 0.0, 1.16), (0, 0.03, 1.22), (0.62, 0.0, 1.16)], [0.03, 0.04, 0.03], 5, 'wood_dark'))
    n = 9                                                       # ragged cloak
    prof = [(0.13, 1.44), (0.25, 1.30), (0.30, 0.95), (0.44, 0.36)]
    v, f = [], []
    for j, (q, z) in enumerate(prof):
        for i in range(2 * n):
            a = math.pi * i / n
            low = j == 3 and i % 2
            v.append((q * (0.93 if i % 2 else 1.04) * math.cos(a) * 1.05, q * (0.93 if i % 2 else 1.04) * math.sin(a) * 0.85, z + (0.17 if low else 0) + (r.uniform(-.04, .04) if j == 3 else 0)))
    m = 2 * n
    v.append((0, 0, 0.7))
    for j in range(3):
        for i in range(m):
            a, b = j * m + i, j * m + (i + 1) % m
            f.append((a, a + m, b + m, b))
    f += [(3 * m + i, len(v) - 1, 3 * m + (i + 1) % m) for i in range(m)]
    p = C.Part(v, f, 'cloth_purple').jshade(r, 0.05).grad(0.35, 1.4, -0.12, 0.08)
    for i in range(3 * m, len(f)):
        p.s[i] = [0.12] * 3
    k.add(p)
    for s in (-1, 1):                                            # sleeves with straw hands
        k.add(C.lathe([(0.1, 0), (0.12, 0.2), (0.17, 0.42)], 6, 'cloth_purple', shade=0.45).scale(1, 0.8, 1).aim((s * 0.1, 0.02, 1.24), (s * 0.7, 0.0, 1.13)))
        for a in (-24, 0, 24):
            k.add(C.lathe([(0.03, 0), (0, 0.22)], 3, 'straw', cap0=False).rot(a, 0, 0).rot(0, 90 * s + 8 * s, 0).move(s * 0.5, 0, 1.16))
    k.add(C.lathe([(0.10, -0.16), (0.17, -0.06), (0.18, 0.06), (0.11, 0.17), (0, 0.2)], 8, 'cloth_cream', shade=0.5).move(0, -0.02, 1.58))   # sack head
    hood = C.lathe([(0.20, -0.2), (0.25, -0.04), (0.245, 0.12), (0.15, 0.27), (0.0, 0.36)], 10, 'cloth_purple', cap0=False, shade=0.5, phase=math.pi / 10)
    hood.map(lambda q: Vector((q.x, q.y + 0.05 + 0.5 * max(0, q.z - 0.1) ** 1.2, q.z)))
    keep = [i for i in range(len(hood.f)) if not (hood.normal(i).y < -0.72 and hood.centre(i).z < 0.16)]
    hood.f, hood.c, hood.s = [hood.f[i] for i in keep], [hood.c[i] for i in keep], [hood.s[i] for i in keep]
    k.add(hood.jshade(r, 0.05).lining('cloth_black', 0.4).move(0, 0, 1.6))
    rim = [(0.10, -0.2, 1.42), (0.155, -0.175, 1.56), (0.145, -0.17, 1.72), (0.0, -0.15, 1.83), (-0.145, -0.17, 1.72), (-0.155, -0.175, 1.56), (-0.10, -0.2, 1.42)]
    k.add(C.tube(rim, 0.036, 4, 'cloth_purple').shade(0.72))
    for s in (-1, 1):
        k.add(C.extrude([(0.025 * s, -0.02), (0.1 * s, 0.0), (0.095 * s, 0.05), (0.025 * s, 0.015)][::s], 0.03, 'e_magenta', shade=0.6).drop('+y').move(0, -0.195, 1.6))
    for i in range(4):                                           # stitched grin
        k.add(C.box((0.012, 0.02, 0.05), 'coal').drop('+y').rot(0, 10 * (i - 1.5), 0).move((i - 1.5) * 0.04, -0.185, 1.515))
    k.add(C.box((0.17, 0.02, 0.014), 'coal').drop('+y').move(0, -0.185, 1.515))
    k.add(C.lathe([(0.19, 0), (0.21, 0.05), (0.16, 0.10)], 8, 'cloth_pink', cap0=False).move(0, 0.0, 1.36))
    k.add(C.extrude([(-0.07, -0.22), (0.0, -0.17), (0.07, -0.22), (0.05, 0.0), (-0.05, 0.0)], 0.04, 'cloth_pink').move(0.1, -0.2, 1.38))
    k.add(C.lathe([(0.30, -0.02), (0.36, 0.0), (0.36, 0.07), (0.30, 0.09)], 9, 'leather', shade=0.55).scale(1, 0.84, 1).move(0, 0, 0.9), C.box((0.1, 0.04, 0.1), 'gold', shade=0.6).drop('+y').move(0, -0.31, 0.935))
    for x, y, z, a, c in ((0.16, -1, 0.66, 14, 'cloth_pink'), (-0.2, 1, 0.72, -12, 'cloth_blue'), (0.12, 1, 0.55, 20, 'cloth_pink')):      # patches sewn on the cloak
        hit = C.surface([p], (x, y, z + 0.1), (x, 0, z))
        if hit:
            q = C.box((0.13, 0.03, 0.14), c, shade=0.55).rot(0, a, 0)
            k.add(q.rot(math.degrees(math.asin(hit[1].z)) * -1, 0, 0).rot(0, 0, math.degrees(math.atan2(hit[1].x, -hit[1].y)))
                  .move(*(hit[0] + hit[1] * 0.004)))
    k.add(C.lathe([(0.33, 1.13), (0.20, 1.37)], 9, 'cloth_purple', cap0=False, cap1=False, shade=0.24).lining('cloth_black').scale(1.05, 0.85, 1))
    return dict(ao=0.5, ao_dist=0.4)


@model('deploy', 'healing_font', 900)
def healing_font(k, lod):
    """Tide spring: a giant open shell on wet stones with a glowing pool and a rising jet."""
    r = k.r
    for i in range(8):
        a = i * math.pi / 4 + 0.2
        s = r.uniform(0.26, 0.38)
        k.add(C.crag(r, s, s * 0.8, s * 0.55, 5, 0.1, 'slate').rot(0, 0, math.degrees(a)).move(0.66 * math.cos(a), 0.6 * math.sin(a), -0.02))
    k.add(C.lathe([(0.45, 0), (0.62, 0.2), (0.70, 0.27), (0.62, 0.27), (0.5, 0.18)], 12, 'stone_pale', cap0=False, cap1=False, shade=0.6).jshade(r, 0.05))
    k.add(C.lathe([(0.63, 0), (0.45, 0.025), (0.2, 0.0), (0, 0.06)], 12, 'e_teal', cap0=False, shade=0.35).jshade(r, 0.14).move(0, 0, 0.215))
    n = 8                                                       # scalloped shell back
    v, f = [], []
    for j, (q, y, z) in enumerate(((0.10, 0.52, 0.2), (0.42, 0.62, 0.52), (0.66, 0.66, 0.82), (0.74, 0.54, 1.0))):
        for i in range(2 * n + 1):
            t = -1 + i / n
            ridge = 1 if i % 2 else 0
            x = q * math.sin(t * 1.15)
            zz = 0.2 + (z - 0.2) * (math.cos(t * 1.05) * 0.85 + 0.15) + (0.05 if ridge and j == 3 else 0)
            v.append((x, y - 0.05 * ridge - 0.10 * (1 - math.cos(t * 1.3)) * j / 3 * 2, zz))
    w = 2 * n + 1
    N = len(v)
    v += [(x * 1.03, y + 0.06, z + 0.01) for x, y, z in v]
    for j in range(3):
        for i in range(2 * n):
            a = j * w + i
            f += [(a, a + 1, a + w + 1, a + w), (N + a + w, N + a + w + 1, N + a + 1, N + a)]
    for i in range(2 * n):
        a = 3 * w + i
        f += [(a, a + 1, N + a + 1, N + a), (i + 1, i, N + i, N + i + 1)]
    for j in range(3):
        a, b = j * w, j * w + 2 * n
        f += [(a, a + w, N + a + w, N + a), (b + w, b, N + b, N + b + w)]
    p = C.Part(v, f, 'petal_pink')
    for i, q in enumerate(p.f):
        for j, vi in enumerate(q):
            i0 = (vi % N) % w
            p.s[i][j] = (0.68 if i0 % 2 else 0.38) + 0.1 * ((vi % N) // w) / 3
        if i % 2 or i >= 12 * n:
            p.c[i] = 'cloth_cream' if i >= 12 * n else 'cloth_teal'
        elif i >= 8 * n:
            p.c[i] = 'petal_white'
    k.add(p)
    k.add(C.lathe([(0.10, 0), (0.05, 0.22), (0.07, 0.42), (0, 0.62)], 6, 'e_cyan', cap0=False, shade=0.6).jshade(r, 0.15).move(0, 0.05, 0.22))    # jet
    for i in range(6):
        a = i * 1.05
        q = 0.2 if i % 2 else 0.32
        k.add(C.lathe([(0, -0.045), (0.04, 0.0), (0, 0.075)], 5, 'e_cyan', shade=0.8).move(q * math.cos(a), 0.05 + q * math.sin(a), 0.52 + 0.14 * (i % 3)))
    for x, y, a, c in ((-0.55, -0.42, 30, 'petal_red'), (0.58, -0.36, 100, 'petal_yellow')):       # starfish
        pts = [(0.13 * (1 if i % 2 == 0 else 0.42) * math.cos(i * math.pi / 5), 0.13 * (1 if i % 2 == 0 else 0.42) * math.sin(i * math.pi / 5), 0) for i in range(10)]
        k.add(C.Part(pts + [(0, 0, 0.05)], [(i, (i + 1) % 10, 10) for i in range(10)], c, 0.6).rot(18, 0, a).move(x * 0.95, y * 0.95, 0.27))
    k.add(C.ico(0.09, 0, 'e_white', 0.6).move(0.3, -0.42, 0.33))
    return dict(ao=0.45, ao_dist=0.4)


@model('deploy', 'drone', 900)
def drone(k, lod):
    """Hovering helper bot. Origin at the body centre, not on the ground."""
    r = k.r
    k.add(C.lathe([(0.0, -0.24), (0.13, -0.2), (0.25, -0.06), (0.25, 0.06), (0.15, 0.19), (0, 0.24)], 10, 'cloth_orange', shade=0.52).light(0.08))
    k.add(C.lathe([(0.24, -0.06), (0.264, -0.045), (0.264, 0.045), (0.24, 0.06)], 10, 'brass', cap0=False, cap1=False, shade=0.55), C.lathe([(0.13, 0.19), (0.08, 0.25)], 8, 'iron', cap0=False))
    k.add(C.lathe([(0.15, 0), (0.13, 0.08)], 9, 'iron', shade=0.6).rot(90, 0, 0).move(0, -0.2, 0.0), C.lathe([(0.1, 0), (0.085, 0.03), (0, 0.05)], 9, 'e_cyan', cap0=False).rot(90, 0, 0).move(0, -0.28, 0))
    for s in (-1, 1):
        for y in (-1, 1):
            c = Vector((s * 0.42, y * 0.3, 0.12))
            k.add(C.tube([(s * 0.18, y * 0.14, 0.06), c + Vector((-s * 0.1, -y * .06, -0.02))], [0.045, 0.035], 5, 'iron'))
            k.add(C.lathe([(0.15, -0.045), (0.18, -0.03), (0.18, 0.04), (0.15, 0.055)], 9, 'brass', cap0=False, cap1=False, shade=0.6).move(*c), C.lathe([(0.15, 0.055), (0.15, -0.045)], 9, 'iron', cap0=False, cap1=False, shade=0.35).move(*c))
            k.add(C.lathe([(0.035, -0.05), (0.03, 0.05), (0, 0.07)], 5, 'iron').move(*c))
            for a in (20, 140, 260):
                k.add(C.box((0.13, 0.045, 0.012), 'steel', shade=0.75).rot(18, 0, 0).move(0.08, 0, 0.0).rot(0, 0, a).move(*c))
        k.add(C.tube([(s * 0.1, -0.1, -0.18), (s * 0.13, -0.24, -0.28), (s * 0.07, -0.33, -0.24)], [0.028, 0.024, 0.0], 5, 'steel'))
    k.add(C.tube([(0.05, 0.1, 0.2), (0.07, 0.15, 0.42)], 0.012, 4, 'steel'), C.ico(0.032, 0, 'e_green').move(0.07, 0.15, 0.44))
    return dict(ao=0.45, ao_dist=0.3, ground=False)


@model('deploy', 'snare', 600)
def snare(k, lod):
    """Jaw trap, set and open."""
    r = k.r
    k.add(C.lathe([(0.5, 0), (0.48, 0.045), (0.4, 0.045)], 12, 'iron', cap0=False, cap1=False, shade=0.5), C.lathe([(0.4, 0.045), (0.4, 0)], 12, 'iron', cap0=False, cap1=False, shade=0.3))
    for a in (0, 90):
        k.add(C.box((0.94, 0.07, 0.03), 'iron').drop('-z').move(0, 0, 0.02).rot(0, 0, a))
    k.add(C.lathe([(0.15, 0.03), (0.17, 0.06), (0.05, 0.09)], 8, 'brass', cap0=False), C.lathe([(0.05, 0.08), (0, 0.13)], 6, 'e_toxic', cap0=False))
    for s in (0, 180):                                           # jaws lying open
        jaw = [C.torus(0.46, 0.035, 8, 4, 'steel', 160).rot(0, 0, 190).move(0, -0.02, 0)]
        for i in range(8):
            a = math.radians(200 + i * 20)
            jaw.append(C.lathe([(0.045, 0), (0, 0.17)], 4, 'steel', cap0=False, shade=0.72).move(0.46 * math.cos(a), 0.46 * math.sin(a) - 0.02, 0.0))
        k.add(*[p.rot(-24, 0, 0).move(0, -0.02, 0.06).rot(0, 0, s) for p in jaw])
    for s in (-1, 1):
        k.add(C.box((0.12, 0.16, 0.12), 'cloth_orange', bevel=0.025).move(s * 0.5, 0, 0.08), C.lathe([(0.04, -0.1), (0.04, 0.1)], 6, 'brass').rot(90, 0, 0).move(s * 0.5, 0, 0.13))
    for i in range(3):                                           # chain
        k.add(C.torus(0.05, 0.016, 6, 3, 'iron').scale(1.35, 1, 1).rot(90 * (i % 2), 0, 0).move(0.64 + i * 0.09, 0.02 * i, 0.03 + 0.02 * (i % 2)))
    return dict(ao=0.45, ao_dist=0.25)


@model('deploy', 'rampart', 900)
def rampart(k, lod):
    """Rough hewn stone slabs broken out of the ground, front to -Y. Fills the shot blocker: 3.6 m wide, 2.6 m high."""
    r = k.r
    slabs = ((-1.42, 2.12, 0.80, -4), (-0.72, 2.36, 0.78, 2), (0.0, 2.58, 0.84, 0), (0.72, 2.30, 0.78, -2), (1.42, 2.16, 0.80, 4))
    for i, (x, h, w, tilt) in enumerate(slabs):
        a, b = w / 2, r.uniform(0.10, 0.22)
        e = lambda: r.uniform(-0.03, 0.03)
        poly = [(-a, -0.05), (a, -0.05), (a + e(), h * 0.36), (a - 0.05 + e(), h * 0.70), (a - b, h - 0.12 + e()), (0.06 + e(), h),
                (-a + b * 0.8, h - 0.20 + e()), (-a + 0.03 + e(), h * 0.62), (-a + e(), h * 0.30)]
        put = lambda p, x=x, tilt=tilt: p.rot(0, tilt, x * 14).move(x, abs(x) * 0.16, 0)
        k.add(put(C.extrude(poly, 0.40, 'stone_pale' if i == 2 else 'stone' if i % 2 else 'rock', bevel=0.10, shade=0.46).jshade(r, 0.05).light(0.12, (-0.3, -0.7, 0.6)).grad(0, h, -0.10, 0.12)))
        k.add(put(C.brick(w * 0.99, 0.07, 0.15, 'gold', 0.025, both=True).move(0, -0.22, h * 0.70)), put(C.brick(w * 0.99, 0.07, 0.11, 'brass', 0.02, both=True).move(0, -0.22, 0.42)))
        if i != 2:                                               # a teal rune, cut deep and glowing
            z = h * 0.47
            k.add(put(C.extrude([(-0.15, z), (0, z - 0.24), (0.15, z), (0, z + 0.24)], 0.05, 'cloth_teal', shade=0.5).drop('+y').move(0, -0.215, 0)),
                  put(C.extrude([(-0.07, z), (0, z - 0.12), (0.07, z), (0, z + 0.12)], 0.05, 'e_teal', shade=0.6).drop('+y').move(0, -0.235, 0)))
    k.add(C.extrude([(-0.30, 0.10), (-0.20, -0.22), (0.0, -0.40), (0.20, -0.22), (0.30, 0.10), (0.18, 0.34), (0, 0.27), (-0.18, 0.34)], 0.13, 'gold', bevel=0.12).move(0, -0.25, 1.24))
    k.add(C.extrude([(-0.19, 0.08), (-0.12, -0.14), (0.0, -0.25), (0.12, -0.14), (0.19, 0.08), (0, 0.17)], 0.06, 'cloth_teal', bevel=0.1).move(0, -0.32, 1.24))
    k.add(C.lathe([(0.10, 0), (0.085, 0.05), (0, 0.08)], 6, 'e_teal', cap0=False).rot(90, 0, 0).move(0, -0.34, 1.22))
    for x in (-1.07, -0.36, 0.36, 1.07):                         # shorter slabs lean against the back
        k.add(C.crag(r, 0.62, 0.42, r.uniform(1.0, 1.35), 5, 0.08, 'stone_dark').rot(12, 0, x * 14).move(x, abs(x) * 0.16 + 0.34, -0.04))
    for i in range(9):                                           # the ground it broke through
        s = r.uniform(0.26, 0.44)
        x = -1.6 + i * 0.4
        k.add(C.crag(r, s, s * 0.8, s * 0.62, 5, 0.15, 'rock').rot(r.uniform(-10, 10), r.uniform(-10, 10), 0).move(x, abs(x) * 0.16 - 0.36 - r.uniform(0, 0.10), -0.03))
    return dict(ao=0.5, ao_dist=0.5)
