"""The items with a hand-made model as they lie on the ground (group `items`, ids as in shared/data/items.js). About 0.7 m, pivot in the
centre, front -Y; in the game they hang in the air and turn. One clear shape each, told apart at 10 m by outline and colour."""
import math

import common as C
from . import model

FLAT = dict(ao=0.3, ao_dist=0.12, ground=False)


def item(name, budget=420):
    def deco(fn):
        @model('items', name, budget)
        def build(k, lod):
            fn(k, k.add)
            return dict(FLAT)
        return fn
    return deco


def face(p):  # something made round the Z axis, turned to look at the viewer
    return p.rot(90, 0, 0)


def ring(R, r, color, n=12, m=5, **kw):
    return face(C.torus(R, r, n, m, color, **kw))


def disc(R, t, color, n=12, shade=0.5):
    return face(C.lathe([(R * 0.88, -t / 2), (R, -t / 4), (R, t / 4), (R * 0.88, t / 2)], n, color, shade=shade))


def gem(r, h, color, n=6):
    return C.lathe([(0, -h / 2), (r, 0), (0, h / 2)], n, color)


def arc(R, a0, a1, n):
    return [(R * math.cos(math.radians(C.lerp(a0, a1, i / n))), R * math.sin(math.radians(C.lerp(a0, a1, i / n)))) for i in range(n + 1)]


def star(n, R, r, turn=90):
    return [((R if i % 2 == 0 else r) * math.cos(math.radians(turn + i * 180 / n)), (R if i % 2 == 0 else r) * math.sin(math.radians(turn + i * 180 / n))) for i in range(2 * n)]


def heart(s):
    pts = []
    for i in range(16):
        t = 2 * math.pi * i / 16
        pts.append((-s * math.sin(t) ** 3, s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    return pts


BOLT = [(0.06, 0.34), (-0.16, -0.04), (-0.02, -0.02), (-0.08, -0.34), (0.16, 0.08), (0.02, 0.06)]


# ---- common ---------------------------------------------------------------------------------------------------------

@item('notched_whetstone')
def whetstone(k, add):
    add(C.box((0.62, 0.2, 0.17), 'stone_warm', bevel=0.03).jitter(k.r, 0.008).rot(0, -14, 0).move(0, 0.02, -0.1))
    for x in (-0.12, 0.04, 0.2):
        add(C.box((0.03, 0.215, 0.05), 'slate').rot(0, -14, 0).move(x, 0.02, -0.03 + x * 0.25))
    add(C.extrude([(-0.32, 0.0), (0.12, -0.05), (0.36, 0.05), (0.1, 0.09), (-0.32, 0.09)], 0.035, 'steel', bevel=0.12, shade=0.65).rot(0, -22, 0).move(0.02, -0.02, 0.17))
    add(C.box((0.2, 0.07, 0.09), 'leather').rot(0, -22, 0).move(-0.32, -0.02, 0.09))


@item('ember_vial')
def vial(k, add):
    add(C.lathe([(0.12, -0.32), (0.21, -0.24), (0.22, -0.06), (0.09, 0.1), (0.075, 0.2)], 8, 'e_ember').grad(-0.32, 0.2, 0.25, -0.2))
    add(C.lathe([(0.10, 0.17), (0.105, 0.23), (0.08, 0.25)], 8, 'brass'), C.cyl(0.065, 0.08, 0.11, 6, 'wood_light').move(0, 0, 0.24))
    for a in range(4):
        add(C.tube([(0.13, 0, -0.33), (0.232, 0, -0.24), (0.24, 0, -0.06), (0.105, 0, 0.12)], 0.018, 4, 'iron').rot(0, 0, 45 + a * 90))


@item('trail_boots', 520)
def boots(k, add):
    for s in (-1, 1):
        x, y = s * 0.14, s * 0.05
        add(C.lathe([(0.095, -0.2), (0.085, -0.05), (0.115, 0.2)], 7, 'leather').move(x, y + 0.06, 0))
        add(C.hull([(x + a, y + b, z) for a in (-0.085, 0.085) for b, z in ((0.15, -0.28), (0.15, -0.12), (-0.24, -0.28), (-0.2, -0.2), (-0.02, -0.08))], 'leather'))
        add(C.box((0.2, 0.44, 0.05), 'leather_dark', bevel=0.012).move(x, y - 0.04, -0.3))
        add(C.lathe([(0.12, 0.13), (0.14, 0.17), (0.135, 0.25), (0.10, 0.26)], 7, 'fur_white').move(x, y + 0.06, 0))
        add(C.box((0.19, 0.2, 0.03), 'cloth_teal').move(x, y + 0.04, -0.06))
        wing = C.extrude([(0, 0), (0.12, 0.0), (0.2, 0.07), (0.17, 0.09), (0.26, 0.17), (0.2, 0.18), (0.3, 0.3), (0.12, 0.25), (0.0, 0.12)], 0.03, 'cloth_white')
        add(wing.rot(0, 0, 62 if s > 0 else 118).move(x + s * 0.09, y + 0.08, -0.08))


@item('field_ration')
def ration(k, add):
    add(C.lathe([(0.24, -0.26), (0.26, -0.22), (0.26, 0.02), (0.24, 0.05)], 10, 'steel').scale(1, 0.75, 1))
    add(C.lathe([(0.265, -0.18), (0.265, -0.03)], 10, 'cloth_green').scale(1, 0.75, 1))
    add(C.ico(0.2, 1, 'autumn').scale(1, 0.72, 0.6).move(0, 0, 0.09).jshade(k.r, 0.12))
    add(C.tube([(-0.2, 0, 0.32), (0.08, 0, 0.13)], 0.03, 6, 'bone'), C.ico(0.05, 0, 'bone').move(-0.23, 0, 0.31), C.ico(0.05, 0, 'bone').move(-0.2, 0, 0.36))
    add(C.lathe([(0.05, 0), (0.12, 0.09), (0.1, 0.2), (0, 0.24)], 7, 'terracotta').rot(0, -48, 0).move(0.12, 0, 0.09))


@item('gold_tooth')
def tooth(k, add):
    add(C.hull([(x * w, y * w, z) for x in (-1, 1) for y in (-1, 1) for w, z in ((0.17, 0.0), (0.2, 0.12), (0.16, 0.25))], 'gold'))
    for x in (-1, 1):
        for y in (-1, 1):
            add(C.ico(0.09, 0, 'gold', 0.62).move(x * 0.1, y * 0.1, 0.25))
            add(C.tube([(x * 0.1, y * 0.09, 0.05), (x * 0.13, y * 0.1, -0.14), (x * 0.09, y * 0.07, -0.33)], [0.1, 0.075, 0], 5, 'gold'))
    add(C.extrude(star(4, 0.1, 0.025), 0.03, 'e_gold').move(0.15, -0.22, 0.2))


@item('iron_scale')
def scale(k, add):
    # three overlapping scales, as cut from a coat of armour, each with a bright worn edge
    arc = [math.radians(a) for a in range(180, 361, 30)]
    out = [(0.2 * math.cos(a), 0.24 * math.sin(a) - 0.02) for a in arc] + [(0.15, 0.17), (-0.15, 0.17)]
    for x, z, y, t in ((-0.155, 0.02, 0.02, 0), (0.155, 0.02, 0.02, 0), (0, -0.13, 0.07, 0), (0, 0.2, -0.05, 0)):
        add(C.extrude(out, 0.045, 'silver', bevel=0.1).rot(-14, t, 0).move(x, y, z))
        add(C.extrude([(a * 0.80, b * 0.80 + 0.008) for a, b in out], 0.085, 'iron', bevel=0.25, shade=0.6).rot(-14, t, 0).move(x, y, z))
    add(face(C.cyl(0.04, 0.026, 0.05, 6, 'brass')).move(0, -0.14, 0.27))


@item('quick_band')
def band(k, add):
    # a broad arm ring seen from slightly above, with three arrows racing round its front
    add(C.lathe([(0.235, -0.13), (0.285, -0.12), (0.285, 0.12), (0.235, 0.13), (0.235, -0.13)], 15, 'silver', cap0=False, cap1=False).rot(18, 0, 0))
    for z in (-0.125, 0.125):
        add(C.torus(0.275, 0.026, 15, 4, 'gold').move(0, 0, z).rot(18, 0, 0))
    for a in (-40, 0, 40):
        add(C.extrude([(-0.075, -0.085), (0.0, -0.085), (0.075, 0.0), (0.0, 0.085), (-0.075, 0.085), (0.0, 0.0)], 0.05, 'e_cyan').move(0, -0.285, 0).rot(0, 0, a).rot(18, 0, 0))


@item('rime_bead')
def bead(k, add):
    add(C.ico(0.21, 1, 'crystal_blue').jshade(k.r, 0.2))
    for i in range(6):
        add(C.crystal(0.055, 0.2, 5, 'e_cyan').move(0, 0, 0.17).rot(0, i * 60, 0))
    add(C.torus(0.23, 0.02, 12, 4, 'snow').rot(20, 12, 0))


@item('cracked_lens')
def lens(k, add):
    add(ring(0.24, 0.04, 'brass', 14, 5).move(0, 0, 0.09))
    add(disc(0.225, 0.05, 'crystal_blue', 14, 0.62).move(0, 0, 0.09))
    add(C.tube([(0, 0, -0.15), (0, 0, -0.38)], [0.04, 0.05], 6, 'wood_dark'), C.lathe([(0.05, 0), (0.055, 0.05)], 6, 'brass').move(0, 0, -0.18))
    for a, b, c in (((-0.02, 0.1), (0.09, 0.19), (0.12, 0.28)), ((-0.02, 0.1), (-0.12, 0.13), (-0.2, 0.05)), ((-0.02, 0.1), (0.04, -0.01), (0.02, -0.12))):
        add(C.tube([(x, -0.032, z) for x, z in (a, b, c)], [0.016, 0.012, 0.003], 4, 'white'))


@item('thistle_charm')
def thistle(k, add):
    add(C.lathe([(0.03, -0.12), (0.15, -0.04), (0.16, 0.06), (0.09, 0.15)], 8, 'leaf_dark').jshade(k.r, 0.15))
    for i in range(9):
        add(C.lathe([(0.03, 0), (0.03, 0.13), (0, 0.25)], 4, 'petal_violet' if i % 2 else 'petal_pink').rot(0, 0 if i == 8 else 32, i * 45).move(0, 0, 0.12))
    for i in range(6):
        add(C.lathe([(0.03, 0), (0, 0.13)], 3, 'leaf_lime').rot(0, 78, i * 60 + 30).move(0, 0, 0.0))
    add(C.tube([(0, 0, -0.1), (0.03, 0, -0.24), (0, 0, -0.36)], [0.03, 0.025, 0.02], 5, 'leaf_dark'), C.torus(0.05, 0.018, 8, 4, 'rope').move(0.02, 0, -0.2))


@item('scholars_quill')
def quill(k, add):
    add(C.lathe([(0.12, -0.34), (0.17, -0.3), (0.16, -0.16), (0.07, -0.1), (0.08, -0.06)], 8, 'cloth_navy').move(-0.08, 0, 0))
    add(C.lathe([(0.085, -0.075), (0.085, -0.045)], 8, 'gold').move(-0.08, 0, 0))
    add(C.tube([(-0.09, 0, -0.1), (0.02, 0, 0.12), (0.2, 0, 0.38)], [0.012, 0.016, 0.006], 4, 'bone'))
    add(C.extrude([(-0.02, 0.0), (0.08, 0.05), (0.17, 0.16), (0.24, 0.28), (0.24, 0.42), (0.12, 0.35), (0.06, 0.29), (0.07, 0.24), (0.0, 0.18), (0.01, 0.12), (-0.03, 0.08)], 0.03, 'cloth_white', bevel=0.12))


@item('lucky_lockpick', 560)
def lockpick(k, add):
    add(ring(0.11, 0.028, 'brass', 10, 5).move(-0.1, 0, 0.24))
    add(C.tube([(-0.07, 0, 0.14), (0.1, 0, -0.26), (0.14, 0, -0.31), (0.2, 0, -0.29), (0.2, 0, -0.24)], [0.024, 0.022, 0.02, 0.018, 0.014], 5, 'steel'))
    add(C.tube([(-0.13, 0.03, 0.14), (-0.17, 0.03, -0.24), (-0.1, 0.03, -0.27), (-0.13, 0.03, -0.32)], 0.02, 5, 'iron'))
    for i in range(4):  # a four-leaved clover as the tag
        add(C.extrude([(x * 0.6, z * 0.6 + 0.07) for x, z in heart(0.12)], 0.035, 'leaf_lime', bevel=0.2).rot(0, 180 + i * 90, 0).move(0.13, -0.03, 0.16))


@item('stone_heart')
def stone_heart(k, add):
    add(C.extrude(heart(0.32), 0.24, 'stone', bevel=0.28).jitter(k.r, 0.012).jshade(k.r, 0.12))
    add(C.tube([(0.02, -0.125, 0.18), (-0.04, -0.13, 0.05), (0.05, -0.13, -0.04), (0.0, -0.125, -0.2)], [0.006, 0.02, 0.018, 0.004], 4, 'e_ember'))
    add(C.ico(0.08, 0, 'moss').scale(1.3, 0.8, 0.5).move(-0.16, -0.03, 0.26))


# ---- rare -----------------------------------------------------------------------------------------------------------

@item('storm_conduit')
def conduit(k, add):
    add(C.lathe([(0.14, -0.36), (0.16, -0.3), (0.06, -0.26), (0.05, 0.12)], 8, 'copper'))
    for z in (-0.18, -0.07, 0.04):
        add(C.torus(0.1 + (0.04 - z) * 0.18, 0.028, 10, 4, 'cloth_navy').move(0, 0, z))
    add(C.ico(0.13, 1, 'e_cyan', 0.6).move(0, 0, 0.21))
    for s in (-1, 1):
        add(C.extrude([(x * 0.6 * s, z * 0.6) for x, z in (BOLT if s > 0 else BOLT[::-1])], 0.03, 'e_yellow').rot(0, s * 30, 0).move(s * 0.22, 0, 0.12))


@item('leech_fang')
def fang(k, add):
    add(C.tube([(-0.06, 0, 0.2), (0.0, 0, 0.0), (0.05, 0, -0.18), (0.0, 0, -0.38)], [0.12, 0.1, 0.065, 0], 7, 'bone'))
    add(C.lathe([(0.13, -0.05), (0.14, 0.0), (0.12, 0.08), (0.05, 0.1)], 8, 'gold').rot(0, 12, 0).move(-0.05, 0, 0.2))
    add(ring(0.06, 0.018, 'gold', 8, 4).move(-0.08, 0, 0.34))
    add(C.lathe([(0, -0.1), (0.045, -0.03), (0, 0.07)], 6, 'e_red').move(0.03, -0.02, -0.42), C.tube([(0.02, -0.06, 0.0), (0.05, -0.06, -0.16), (0.02, -0.02, -0.34)], [0.03, 0.022, 0.01], 4, 'crystal_red'))


@item('coil_spring', 520)
def coil(k, add):
    pts = [(0.17 * math.cos(i * 0.785), 0.17 * math.sin(i * 0.785), -0.22 + 0.44 * i / 32) for i in range(33)]
    add(C.tube(pts, 0.032, 4, 'steel'))
    add(C.lathe([(0.23, -0.33), (0.23, -0.25), (0.2, -0.23)], 8, 'cloth_orange'), C.lathe([(0.2, 0.22), (0.23, 0.24), (0.23, 0.32)], 8, 'cloth_orange'))


@item('funeral_powder')
def powder(k, add):
    add(C.lathe([(0.15, -0.3), (0.2, -0.1), (0.2, 0.03), (0.15, 0.22)], 9, 'wood_dark'))
    for z in (-0.2, 0.12):
        add(C.lathe([(0.185, z - 0.03), (0.195, z + 0.03)], 9, 'iron'))
    add(ico_skull(0.62).move(0, -0.2, -0.03))
    add(C.tube([(0, 0, 0.2), (0.03, 0, 0.29), (0.1, 0, 0.32)], 0.015, 4, 'rope'), C.extrude(star(5, 0.09, 0.04), 0.05, 'e_fire').move(0.13, 0, 0.34))


def ico_skull(s=1.0):
    p = C.ico(0.15, 1, 'bone').scale(1, 0.62, 0.95).move(0, 0, 0.04)
    p.join(C.box((0.15, 0.12, 0.1), 'bone', bevel=0.015).move(0, -0.01, -0.12))
    for x in (-1, 1):
        p.join(C.ico(0.042, 0, 'black').scale(1, 0.6, 1.1).move(x * 0.058, -0.085, 0.02))
    p.join(C.box((0.012, 0.13, 0.07), 'black').move(0.025, -0.013, -0.13), C.box((0.012, 0.13, 0.07), 'black').move(-0.025, -0.013, -0.13))
    return p.scale(s)


@item('second_wind')
def second_wind(k, add):
    add(C.extrude(heart(0.27), 0.2, 'e_green', bevel=0.3))
    for side in (-1, 1):  # a gust sweeps up on both sides and curls outwards; nothing crosses the heart
        for reach, c, y in ((1.0, 'cloth_white', 0.02), (0.72, 'e_teal', 0.09)):
            n = 9
            pts = []
            for t in range(n + 1):
                a, out = math.radians(-100 + 125 * t / n), max(0.0, t / n - 0.55)
                R = 0.33 * reach ** 0.2
                pts.append((side * (R * math.cos(a) + out * 0.42), y, R * math.sin(a) * 0.95 + out * 0.5 * reach - 0.02))
            add(C.tube(pts, [0.006 + 0.036 * math.sin(math.pi * (t + 0.4) / (n + 0.8)) for t in range(n + 1)], 4, c))


@item('glass_compass')
def compass(k, add):
    add(face(C.lathe([(0.24, -0.06), (0.28, -0.03), (0.28, 0.03), (0.25, 0.06)], 14, 'brass')).move(0, 0, -0.04))
    add(disc(0.235, 0.135, 'crystal_blue', 14, 0.7).move(0, 0, -0.04))
    add(C.extrude([(0, 0.2), (-0.05, 0), (0.05, 0)], 0.04, 'e_red').rot(0, 28, 0).move(0, -0.08, -0.04), C.extrude([(0, -0.2), (0.05, 0), (-0.05, 0)], 0.04, 'white').rot(0, 28, 0).move(0, -0.08, -0.04))
    add(face(C.cyl(0.028, 0.02, 0.05, 6, 'gold')).move(0, -0.09, -0.04))
    add(C.cyl(0.04, 0.04, 0.07, 6, 'brass').move(0, 0, 0.23), ring(0.065, 0.018, 'brass', 9, 4).move(0, 0, 0.35))


@item('frost_lantern')
def lantern(k, add):
    add(C.lathe([(0.2, -0.32), (0.2, -0.26), (0.15, -0.23)], 6, 'iron'), C.lathe([(0.21, 0.12), (0.12, 0.21), (0.05, 0.24)], 6, 'iron'))
    for i in range(6):
        add(C.tube([(0.165, 0, -0.25), (0.165, 0, 0.13)], 0.018, 4, 'iron').rot(0, 0, i * 60))
    add(gem(0.1, 0.32, 'e_cyan').move(0, 0, -0.06))
    add(ring(0.075, 0.018, 'iron', 9, 4).move(0, 0, 0.3))
    for i in range(3):
        add(C.lathe([(0, -0.13), (0.028, 0)], 4, 'crystal_blue').rot(0, 0, i * 120 + 30).move(0.17 * math.cos(i * 2.09 + 0.6), 0.17 * math.sin(i * 2.09 + 0.6), 0.12))


@item('spare_coil', 700)
def spare_coil(k, add):
    add(C.cyl(0.07, 0.07, 0.6, 8, 'iron').move(0, 0, -0.3).rot(0, 90, 0))
    for i in range(7):
        add(C.torus(0.15, 0.033, 10, 4, 'copper').rot(0, 90, 0).move(-0.18 + i * 0.06, 0, 0))
    for s in (-1, 1):
        add(C.lathe([(0.2, -0.025), (0.2, 0.025)], 8, 'wood_dark').rot(0, 90, 0).move(s * 0.24, 0, 0))
        add(C.ico(0.05, 0, 'e_yellow').move(s * 0.33, 0, 0))


@item('hunters_tally')
def tally(k, add):
    # a notched tally stick on a cord, a red and white feather hanging free beside it
    side = [(0.15, -0.36), (0.15, -0.2), (0.1, -0.16), (0.15, -0.12), (0.15, -0.02), (0.1, 0.02), (0.15, 0.06), (0.15, 0.16), (0.1, 0.2), (0.15, 0.24), (0.12, 0.34)]
    add(C.extrude(side + [(-0.12, 0.34), (-0.15, -0.36)], 0.09, 'wood_light', bevel=0.06).move(-0.12, 0, 0))
    for y in (-1, 1):  # carved on both sides
        for i in range(4):
            add(C.box((0.026, 0.03, 0.22), 'wood_dark', shade=0.2).move(-0.225 + i * 0.056, y * 0.045, -0.03))
        add(C.box((0.028, 0.035, 0.32), 'e_red').rot(0, 56, 0).move(-0.14, y * 0.055, -0.03))
    add(C.tube([(-0.12, 0, 0.32), (0.04, 0, 0.42), (0.2, 0, 0.3)], 0.016, 4, 'leather'))
    add(C.extrude([(0, 0.02), (0.075, -0.1), (0.085, -0.28), (-0.085, -0.28), (-0.075, -0.1)], 0.035, 'cloth_white').rot(0, -8, 0).move(0.2, 0, 0.3))
    add(C.extrude([(0.085, -0.28), (0.06, -0.44), (0, -0.56), (-0.06, -0.44), (-0.085, -0.28)], 0.035, 'cloth_red').rot(0, -8, 0).move(0.2, 0, 0.3))


@item('red_ledger')
def ledger(k, add):
    p = C.box((0.42, 0.13, 0.52), 'cloth_cream').move(0.012, 0, 0)
    for y in (-1, 1):
        p.join(C.box((0.47, 0.035, 0.6), 'cloth_crimson', bevel=0.01).move(0, y * 0.075, 0))
    p.join(C.box((0.05, 0.18, 0.6), 'cloth_crimson', shade=0.3, bevel=0.015).move(-0.225, 0, 0))
    for z in (-1, 1):
        p.join(C.box((0.09, 0.2, 0.09), 'gold').move(0.2, 0, z * 0.26))
    p.join(C.lathe([(0, 0.15), (0.05, 0.03), (0.07, -0.04), (0.04, -0.1), (0, -0.11)], 6, 'e_red').scale(1, 0.5, 1).move(0, -0.105, 0.0), C.box((0.05, 0.02, 0.2), 'gold').move(0.1, 0.01, -0.36))
    add(p.rot(0, 10, 0))


@item('bulwark_plate')
def plate(k, add):
    out = [(0, -0.36), (0.2, -0.22), (0.29, 0.02), (0.29, 0.27), (0.12, 0.31), (0, 0.27), (-0.12, 0.31), (-0.29, 0.27), (-0.29, 0.02), (-0.2, -0.22)]
    add(C.extrude(out, 0.1, 'gold', bevel=0.1), C.extrude([(x * 0.84, z * 0.84) for x, z in out], 0.15, 'cloth_blue', bevel=0.16))
    add(C.box((0.07, 0.18, 0.44), 'silver').move(0, 0, -0.02), C.box((0.36, 0.18, 0.07), 'silver').move(0, 0, 0.08), face(gem(0.075, 0.1, 'e_blue')).move(0, -0.1, 0.08))


# ---- epic -----------------------------------------------------------------------------------------------------------

@item('mirror_mask')
def mask(k, add):
    half = [(0, -0.36), (0.13, -0.24), (0.22, -0.02), (0.24, 0.2), (0.14, 0.3), (0, 0.27)]
    left = [(-x, z) for x, z in half[1:5]][::-1]
    add(C.extrude(half + left, 0.13, 'silver', bevel=0.25, shade=0.75))
    for s in (-1, 1):
        add(C.extrude([(s * x, z) for x, z in ([(0.04, 0.06), (0.17, 0.1), (0.16, 0.15), (0.07, 0.13)][::s])], 0.15, 'black'))
        add(C.extrude([(s * x, z) for x, z in ([(0.0, 0), (0.1, 0.02), (0.18, 0.16), (0.08, 0.1)][::s])], 0.05, 'gold').move(s * 0.17, 0, 0.24))
    add(C.tube([(-0.09, -0.07, -0.16), (0, -0.075, -0.2), (0.09, -0.07, -0.16)], [0.004, 0.015, 0.004], 4, 'black'), C.lathe([(0, -0.08), (0.04, 0), (0, 0.08)], 4, 'e_violet').scale(1, 0.4, 1).move(0, -0.065, 0.2))


@item('echo_bell', 480)
def bell(k, add):
    add(C.lathe([(0.25, -0.24), (0.21, -0.17), (0.15, 0.0), (0.12, 0.15), (0.0, 0.2)], 10, 'gold'))
    add(C.lathe([(0.185, -0.12), (0.19, -0.08)], 10, 'e_violet'), C.ico(0.06, 1, 'bronze').move(0, 0, -0.27), ring(0.055, 0.02, 'bronze', 8, 4).move(0, 0, 0.25))
    for s in (0, 180):
        for R in (0.33, 0.42):
            add(ring(R, 0.014, 'e_violet', 6, 4, arc=60).rot(0, 30, 0).rot(0, 0, s).move(0, 0, -0.06))


@item('seeker_hive', 560)
def hive(k, add):
    for i, (r, z) in enumerate(((0.12, 0.22), (0.2, 0.12), (0.235, 0.0), (0.2, -0.12), (0.12, -0.22))):
        add(C.lathe([(r * 0.82, z - 0.06), (r, z), (r * 0.82, z + 0.06)], 9, 'straw' if i % 2 else 'autumn'))
    add(face(C.lathe([(0.075, -0.02), (0.09, 0.03)], 7, 'wood_dark')).move(0, -0.22, -0.02), face(C.lathe([(0.055, -0.03), (0.055, 0.04)], 7, 'e_magenta')).move(0, -0.23, -0.02))
    for x, y, z in ((0.3, -0.12, 0.16), (-0.29, -0.16, 0.03), (0.22, -0.24, -0.2)):
        add(gem(0.035, 0.12, 'e_magenta', 5).rot(0, 90, 0).move(x, y, z), C.box((0.03, 0.12, 0.012), 'white').move(x, y, z + 0.035))


@item('gravity_pearl')
def pearl(k, add):
    add(C.ico(0.17, 1, 'black').light(0.1), C.ico(0.1, 0, 'e_violet').move(0, -0.09, 0.02))
    add(C.torus(0.29, 0.04, 16, 4, 'e_violet').scale(1, 1, 0.35).rot(22, 14, 0), C.torus(0.35, 0.016, 16, 4, 'e_magenta').rot(22, 14, 0))
    for i in range(3):
        a = i * 2.09
        add(C.ico(0.04, 0, 'slate').move(0.37 * math.cos(a), 0.37 * math.sin(a), 0).rot(22, 14, 0))


@item('overclock_core')
def core(k, add):
    p = C.box((0.36, 0.36, 0.36), 'iron', bevel=0.05)
    for a in range(4):
        p.join(face(C.lathe([(0.1, 0), (0.12, 0.03)], 8, 'e_ember')).move(0, -0.18, 0).rot(0, 0, a * 90))
        for z in (-1, 1):
            p.join(C.box((0.09, 0.09, 0.09), 'brass').move(0.165, 0.165, z * 0.165).rot(0, 0, a * 90))
    add(p.rot(35, 0, 0).rot(0, 0, 45).rot(0, 0, 0))
    add(C.torus(0.31, 0.018, 16, 4, 'e_yellow').rot(70, 0, 0))


@item('gilded_idol')
def idol(k, add):
    add(C.box((0.3, 0.24, 0.08), 'gold', bevel=0.02, shade=0.35).move(0, 0, -0.32))
    add(C.lathe([(0.12, -0.28), (0.16, -0.16), (0.11, -0.02)], 8, 'gold'), C.box((0.27, 0.22, 0.24), 'gold', bevel=0.045).move(0, 0, 0.1))
    for s in (-1, 1):
        add(C.box((0.065, 0.03, 0.045), 'e_green').move(s * 0.068, -0.115, 0.14), C.lathe([(0.045, -0.05), (0.055, 0.0), (0.03, 0.06)], 6, 'gold', shade=0.7).move(s * 0.165, 0, 0.1))
        add(C.tube([(s * 0.12, 0, -0.08), (s * 0.2, -0.05, -0.17), (s * 0.06, -0.14, -0.18)], 0.035, 5, 'gold'))
    add(C.box((0.13, 0.03, 0.035), 'wood_dark').move(0, -0.115, 0.03), C.extrude([(-0.14, 0), (0.14, 0), (0.19, 0.13), (0.07, 0.08), (0, 0.17), (-0.07, 0.08), (-0.19, 0.13)], 0.08, 'gold', shade=0.7).move(0, 0, 0.22))


@item('static_mantle')
def mantle(k, add):
    def cloth(u, v):
        a = math.radians(C.lerp(-125, 125, u))
        r = C.lerp(0.1, 0.27 + 0.025 * math.cos(u * math.pi * 6), v)
        return (r * math.sin(a), r * math.cos(a) * 0.7, C.lerp(0.26, -0.33 - 0.03 * math.cos(u * math.pi * 6), v))
    add(C.sheet(cloth, 9, 3, 0.03, 'cloth_navy', back='cloth_purple'))
    add(C.torus(0.13, 0.05, 9, 5, 'fur_white').scale(1.1, 0.85, 1).move(0, 0, 0.26), face(gem(0.055, 0.07, 'e_cyan')).move(0, -0.15, 0.25))
    for a, s in ((-52, 0.62), (52, 0.62)):
        add(C.extrude([(x * s, z * s) for x, z in BOLT], 0.03, 'e_cyan').move(0, -0.235, -0.1).rot(0, 0, a + 180))
    add(C.extrude([(x * 0.6, z * 0.6) for x, z in BOLT], 0.03, 'e_cyan').move(0, 0, -0.08))


# ---- legendary ------------------------------------------------------------------------------------------------------

@item('undying_ember')
def ember(k, add):
    for i, (r, h, c) in enumerate(((0.19, 0.62, 'e_ember'), (0.13, 0.46, 'e_yellow'))):
        add(C.tube([(0, -0.04 * i, -0.24), (0.03, -0.08 * i, -0.1), (-0.03, -0.07 * i, 0.08), (0.05, -0.04 * i, h - 0.24)], [r * 0.6, r, r * 0.7, 0], 7, c))
    for s, h in ((-1, 0.2), (1, 0.26)):
        add(C.tube([(s * 0.12, 0, -0.18), (s * 0.2, 0, -0.03), (s * 0.17, 0, h - 0.02)], [0.07, 0.06, 0], 5, 'e_fire'))
    add(C.lathe([(0.08, -0.38), (0.13, -0.35), (0.24, -0.2), (0.2, -0.17), (0.1, -0.24)], 9, 'coal').jitter(k.r, 0.01), C.torus(0.23, 0.022, 9, 4, 'gold').move(0, 0, -0.2))


@item('twin_moon')
def moon(k, add):
    def crescent(R, c):
        out = arc(R, 60, 300, 10) + [(R * 0.42 + x * 0.78, z * 0.78) for x, z in arc(R, 285, 75, 8)][0:]
        return C.extrude(out, 0.09, c, bevel=0.06)
    add(crescent(0.3, 'silver').move(-0.05, 0.05, 0.03), crescent(0.21, 'e_blue').rot(0, 180, 0).move(0.12, -0.05, -0.04))
    for x, z, s in ((0.02, 0.27, 0.06), (0.26, 0.2, 0.045), (-0.1, -0.02, 0.05)):
        add(C.extrude(star(4, s, s * 0.35), 0.03, 'e_white').move(x, -0.02, z))


@item('titan_engine', 640)
def engine(k, add):
    teeth = []
    for i in range(10):
        for a, r in ((-12, 0.26), (-8, 0.34), (8, 0.34), (12, 0.26)):
            teeth.append((r * math.cos(math.radians(i * 36 + a)), r * math.sin(math.radians(i * 36 + a))))
    add(C.extrude(teeth, 0.14, 'bronze', bevel=0.05), ring(0.21, 0.035, 'gold', 12, 5).move(0, -0.07, 0), ring(0.21, 0.035, 'gold', 12, 5).move(0, 0.07, 0))
    add(C.ico(0.15, 1, 'e_ember').scale(1, 0.85, 1))
    for i in range(3):
        add(C.box((0.05, 0.3, 0.17), 'iron').move(0, 0, 0.17).rot(0, i * 120, 0))


@item('void_crown')
def crown(k, add):
    add(C.lathe([(0.24, -0.2), (0.25, -0.16), (0.25, -0.05), (0.265, -0.02), (0.2, -0.02), (0.19, -0.2)], 10, 'cloth_purple', cap0=False, cap1=False))
    add(C.torus(0.25, 0.025, 10, 4, 'gold').move(0, 0, -0.19), C.torus(0.255, 0.025, 10, 4, 'gold').move(0, 0, -0.03))
    for i in range(5):
        h = 0.34 if i == 0 else 0.25
        add(C.tube([(0, -0.24, -0.04), (0, -0.28, 0.1), (0, -0.25, -0.03 + h)], [0.065, 0.045, 0], 4, 'black').light(0.1).rot(0, 0, i * 72), gem(0.032, 0.09, 'e_magenta', 5).move(0, -0.27, -0.11).rot(0, 0, i * 72))
    add(C.ico(0.09, 0, 'e_violet').move(0, 0, 0.08))


@item('broken_hourglass')
def hourglass(k, add):
    for z, h in ((-0.35, 0.06), (0.29, 0.06)):
        add(C.lathe([(0.21, z), (0.22, z + h / 2), (0.21, z + h)], 8, 'gold'))
    for a in (30, 150, 270):
        add(C.tube([(0.17, 0, -0.3), (0.17, 0, 0.3)], 0.02, 5, 'gold').rot(0, 0, a))
    add(C.lathe([(0.14, -0.29), (0.14, -0.16), (0.03, 0.0)], 8, 'crystal_blue', shade=0.7), C.lathe([(0.03, 0.0), (0.14, 0.14), (0.14, 0.29)], 8, 'crystal_blue', shade=0.7))
    add(C.lathe([(0.146, -0.285), (0.146, -0.2), (0.0, -0.12)], 8, 'e_gold'), C.tube([(0.07, -0.09, 0.08), (0.16, -0.15, -0.02), (0.2, -0.18, -0.2)], [0.03, 0.02, 0.008], 4, 'e_gold'))
    add(C.tube([(0.02, -0.125, 0.27), (-0.03, -0.14, 0.18), (0.06, -0.105, 0.1)], [0.004, 0.014, 0.01], 4, 'white'))


@item('oathbreaker_seal')
def seal(k, add):
    add(face(C.lathe([(0.24, -0.05), (0.29, -0.02), (0.27, 0.03), (0.22, 0.055)], 11, 'cloth_crimson')).jitter(k.r, 0.012).move(0, 0, 0.06))
    add(C.extrude(star(5, 0.16, 0.075), 0.15, 'gold', bevel=0.15).move(0, 0, 0.06))
    for s in (-1, 1):
        add(C.extrude([(-0.06, 0.05), (-0.07, -0.3), (0.0, -0.24), (0.07, -0.3), (0.06, 0.05)], 0.025, 'cloth_black').rot(0, s * 16, 0).move(s * 0.09, 0.04, -0.1))
    z = [(0.07, 0.36), (-0.04, 0.17), (0.05, 0.08), (-0.05, -0.06), (0.03, -0.24)]  # torn right through
    add(C.tube([(x, -0.085, q) for x, q in z], [0.004, 0.022, 0.02, 0.02, 0.004], 4, 'e_red'))


# ---- built by hand because a flat picture could not carry them ----------------------------------------------------------

@item('sewing_kit', 900)
def sewing_kit(k, add):
    add(C.lathe([(0.27, -0.34), (0.29, -0.32), (0.29, -0.15), (0.26, -0.15), (0.25, -0.26)], 14, 'cloth_blue'))
    add(C.torus(0.285, 0.018, 14, 4, 'gold').move(0, 0, -0.15))
    for z0, z1, r, c in ((-0.26, -0.22, 0.105, 'wood_light'), (-0.22, 0.0, 0.08, 'cloth_red'), (0.0, 0.04, 0.105, 'wood_light')):
        add(C.lathe([(r, z0), (r, z1)], 10, c).move(-0.1, 0, 0))
    for z in (-0.16, -0.11, -0.06):
        add(C.torus(0.082, 0.012, 10, 3, 'cloth_crimson').move(-0.1, 0, z))
    add(C.tube([(0.08, 0, -0.26), (0.13, 0, -0.06), (0.215, 0, 0.26)], [0.004, 0.016, 0.02], 6, 'silver'))
    add(face(C.torus(0.036, 0.013, 8, 4, 'silver')).scale(0.75, 1, 1.5).rot(0, 15, 0).move(0.23, 0, 0.31))
    add(C.tube([(-0.02, -0.02, -0.04), (0.04, -0.06, 0.1), (0.14, -0.05, 0.22), (0.23, 0, 0.31), (0.3, 0.04, 0.24), (0.31, 0.04, 0.1)], 0.011, 5, 'cloth_red'))
    add(disc(0.07, 0.03, 'gold', 10).move(0, -0.295, -0.24))
    for x in (-0.02, 0.02):
        add(disc(0.011, 0.012, 'coal', 5).move(x, -0.313, -0.24))


@item('brass_beak', 900)
def brass_beak(k, add):
    add(C.tube([(-0.26, 0, 0.05), (-0.1, 0, 0.09), (0.07, 0, 0.08), (0.2, 0, 0.02), (0.29, 0, -0.08), (0.32, 0, -0.2)], [0.18, 0.185, 0.15, 0.1, 0.055, 0.005], 10, 'gold'))
    add(C.tube([(-0.24, 0, -0.1), (-0.06, 0, -0.14), (0.1, 0, -0.18), (0.22, 0, -0.235)], [0.13, 0.115, 0.07, 0.004], 8, 'copper'))
    for s in (-1, 1):
        add(disc(0.075, 0.05, 'steel', 10).move(-0.2, s * 0.17, -0.04), disc(0.028, 0.07, 'coal', 6).move(-0.2, s * 0.17, -0.04))
        add(C.ico(0.03, 1, 'coal').scale(1.7, 0.5, 0.45).rot(0, 14, 0).move(0.02, s * 0.142, 0.14))
    add(C.torus(0.19, 0.022, 12, 5, 'leather').rot(0, 90, 0).move(-0.27, 0, 0.04))
    add(C.tube([(-0.27, -0.19, 0.04), (-0.38, -0.12, 0.05), (-0.4, 0, 0.05), (-0.38, 0.12, 0.05), (-0.27, 0.19, 0.04)], 0.018, 4, 'leather'))


@item('goose_feather', 600)
def goose_feather(k, add):
    half = [(0, -0.12), (0.05, -0.15), (0.12, -0.07), (0.09, -0.04), (0.15, 0.04), (0.16, 0.16), (0.13, 0.26), (0.105, 0.25), (0.1, 0.31), (0.05, 0.38), (0, 0.4)]
    for s in (-1, 1):
        pts = half if s > 0 else [(-x * 0.8, z) for x, z in half][::-1]
        add(C.extrude(pts, 0.014, 'cloth_white', shade=0.6).rot(0, 0, s * 20).rot(0, 32, 0))
        for z in (0.0, 0.1, 0.2):
            add(C.tube([(0, -0.008, z), (s * 0.065, 0.014, z + 0.075)], [0.006, 0.003], 3, 'silver').rot(0, 32, 0))
    add(C.tube([(0, 0, -0.42), (0.004, 0, -0.33), (0, 0, -0.1), (0, 0, 0.36)], [0.002, 0.019, 0.016, 0.005], 6, 'cloth_orange').rot(0, 32, 0))


@item('river_stone', 900)
def river_stone(k, add):
    # a smooth pebble, a third of it under water that lies level, one pale vein flush with its surface
    add(C.lathe([(0.34, -0.10), (0.36, -0.085), (0.34, -0.07)], 18, 'water'))
    for R, r in ((0.355, 0.013), (0.285, 0.008)):
        add(C.torus(R, r, 16, 3, 'snow').move(0, 0, -0.072))
    stone = lambda g: g.scale(1.12, 0.84, 0.70).rot(0, -12, 18).move(0, 0, -0.01)
    add(stone(C.ico(0.225, 2, 'stone')))
    for x, w in ((0.055, 0.020), (0.110, 0.010)):
        add(stone(C.torus(math.sqrt(0.225 ** 2 - x * x) - w * 0.45, w, 14, 3, 'stone_pale').rot(0, 90, 0).move(x, 0, 0)))
    for a, q in ((200, 1), (222, 0.7), (330, 0.9), (350, 0.6), (80, 0.8)):
        add(C.ico(0.035 * q, 0, 'snow').scale(1.3, 1, 0.7).move(0.34 * math.cos(math.radians(a)), 0.34 * math.sin(math.radians(a)), -0.06))


@item('dull_razor', 500)
def dull_razor(k, add):
    blade = [(-0.02, -0.03), (0.07, -0.09), (0.15, -0.09), (0.17, -0.055), (0.195, -0.09), (0.27, -0.09), (0.3, -0.04), (0.325, -0.09), (0.43, -0.09), (0.45, -0.03), (0.43, 0.06),
             (0.05, 0.05), (-0.02, 0.03)]
    add(C.extrude(blade, 0.018, 'silver', shade=0.6).rot(0, -24, 0).move(-0.1, 0, 0.06))
    add(C.tube([(0.02, 0, 0.045), (0.42, 0, 0.056)], 0.02, 6, 'steel').rot(0, -24, 0).move(-0.1, 0, 0.06))
    for s in (-1, 1):
        add(C.tube([(0.04, s * 0.03, 0.05), (-0.1, s * 0.032, -0.05), (-0.2, s * 0.032, -0.18), (-0.24, s * 0.03, -0.34)], [0.03, 0.042, 0.042, 0.03], 6, 'wood_dark', flat=0.5).move(-0.1, 0, 0.0))
        add(disc(0.025, 0.02, 'gold', 8).move(-0.1, s * 0.055, 0.055), disc(0.02, 0.02, 'gold', 8).move(-0.33, s * 0.05, -0.3))


@item('wolf_whistle', 900)
def wolf_whistle(k, add):
    add(C.ico(0.17, 2, 'steel').scale(1.05, 0.85, 1).move(-0.03, 0, 0.0))
    add(C.tube([(-0.08, 0, -0.03), (-0.22, 0, -0.06), (-0.34, 0, -0.075)], [0.125, 0.085, 0.055], 8, 'steel'))
    add(C.ico(0.036, 1, 'coal').move(-0.375, 0, -0.05))
    for s in (-1, 1):
        add(C.lathe([(0.07, 0), (0.0, 0.2)], 4, 'steel').scale(1, 0.6, 1).rot(s * -14, 8, 0).move(0.0, s * 0.085, 0.12))
        add(C.lathe([(0.04, 0), (0.0, 0.13)], 4, 'petal_pink').scale(1, 0.6, 1).rot(s * -14, 8, 0).move(-0.03, s * 0.098, 0.135))
        add(C.ico(0.027, 1, 'e_gold').scale(1.3, 0.7, 0.8).move(-0.12, s * 0.118, 0.055))
        add(C.lathe([(0.016, 0), (0, -0.06)][::-1], 4, 'bone').move(-0.27, s * 0.05, -0.1))
    add(C.tube([(0.08, 0, 0.0), (0.2, 0, 0.0), (0.38, 0, 0.0)], [0.105, 0.09, 0.05], 10, 'silver'))
    add(C.box((0.075, 0.11, 0.03), 'coal').rot(0, 11, 0).move(0.2, 0, 0.076))
    add(C.torus(0.107, 0.017, 10, 4, 'gold').rot(0, 90, 0).move(0.1, 0, 0))
    add(ring(0.05, 0.012, 'gold', 8, 4).move(0.0, 0, -0.21))


@item('relay_baton', 500)
def relay_baton(k, add):
    tilt = lambda p: p.rot(0, 45, 0)
    add(tilt(C.lathe([(0, -0.44), (0.035, -0.432), (0.056, -0.405), (0.056, 0.405), (0.035, 0.432), (0, 0.44)], 12, 'cloth_red')))
    for z, h, c in ((-0.34, 0.03, 'gold'), (0.34, 0.03, 'gold'), (-0.13, 0.022, 'cloth_white'), (0.13, 0.022, 'cloth_white')):
        add(tilt(C.lathe([(0.0565, z - h), (0.062, z - h + 0.006), (0.062, z + h - 0.006), (0.0565, z + h)], 12, c)))
