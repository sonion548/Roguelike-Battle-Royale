"""Playing cards, dice, coins, chips, a crown, a dove and a slot machine: shapes shared by Blackjack's model, his projectiles
and the machine he can leave standing.

Outlines are (x, z) polygons around the origin, one unit high. Every suit has its own colour AND shape.
Projectiles fly towards the model front (-Y in Blender, +Z in glTF and Unity) and pivot at their centre.
"""
import math

import kit
from kit import Geo, box, lathe, prism
from mathutils import Vector as V
from mathutils.geometry import tessellate_polygon


def _arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


HEART = [(0, 0.27), (0.13, 0.44), (0.31, 0.47), (0.45, 0.35), (0.47, 0.14), (0.33, -0.12), (0, -0.50),
         (-0.33, -0.12), (-0.47, 0.14), (-0.45, 0.35), (-0.31, 0.47), (-0.13, 0.44)]
SPADE = [(0, 0.50), (0.31, 0.16), (0.46, -0.06), (0.42, -0.25), (0.25, -0.32), (0.07, -0.21), (0.10, -0.36), (0.21, -0.50),
         (-0.21, -0.50), (-0.10, -0.36), (-0.07, -0.21), (-0.25, -0.32), (-0.42, -0.25), (-0.46, -0.06), (-0.31, 0.16)]
CLUB = [(0.22, -0.50), (0.09, -0.34), (0.07, -0.20)] + _arc(0.27, -0.08, 0.215, -125, 75, 4) + [(0.12, 0.08)] + _arc(0, 0.275, 0.225, -30, 210, 5) + \
       [(-0.12, 0.08)] + _arc(-0.27, -0.08, 0.215, 105, 305, 4) + [(-0.07, -0.20), (-0.09, -0.34), (-0.22, -0.50)]
DIAMOND = [(0, 0.53), (0.235, 0.245), (0.43, 0), (0.235, -0.245), (0, -0.53), (-0.235, -0.245), (-0.43, 0), (-0.235, 0.245)]
STAR = [(0.5 * (1 if i % 2 == 0 else 0.45) * math.sin(math.pi * i / 5), 0.5 * (1 if i % 2 == 0 else 0.45) * math.cos(math.pi * i / 5)) for i in range(10)]
CROWN = [(-0.40, -0.42), (0.40, -0.42), (0.38, -0.20), (0.50, 0.24), (0.24, 0.02), (0.0, 0.46), (-0.24, 0.02), (-0.50, 0.24), (-0.38, -0.20)]
BOLT = [(0.12, 0.50), (-0.30, -0.08), (-0.05, -0.08), (-0.16, -0.50), (0.30, 0.10), (0.05, 0.10), (0.24, 0.50)]
# outline, print colour, glow colour
SUITS = {"spade": (SPADE, "cloth_purple", "e_violet"), "heart": (HEART, "cloth_red", "e_red"), "club": (CLUB, "cloth_green", "e_green"),
         "diamond": (DIAMOND, "cloth_blue", "e_blue"), "crown": (CROWN, "gold", "e_gold")}


def scaled(poly, k, x=0.0, z=0.0, turn=0.0):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    return [(x + k * (px * c - pz * s), z + k * (px * s + pz * c)) for px, pz in poly]


def flat(poly, y, front=True):
    """Single-sided print: a filled outline at depth y that faces -Y (front) or +Y."""
    pts = [V((x, y, z)) for x, z in poly]
    f = []
    for t in tessellate_polygon([[V((x, z, 0)) for x, z in poly]]):
        n = (pts[t[1]] - pts[t[0]]).cross(pts[t[2]] - pts[t[0]])
        f.append(tuple(t) if (n.y < 0) == front else tuple(reversed(t)))
    return Geo(pts, f)


def outline(w, h, cut):
    x, z = w / 2, h / 2
    return [(-x + cut, -z), (x - cut, -z), (x, -z + cut), (x, z - cut), (x - cut, z), (-x + cut, z), (-x, z - cut), (-x, -z + cut)]


def slab(poly, t):
    """Outline extruded along Y without bevels."""
    n = len(poly)
    a, b = flat(poly, -t / 2), flat(poly, t / 2, False)
    v = a.v + b.v
    f = a.f + [tuple(i + n for i in q) for q in b.f] + [(j, n + j, n + (j + 1) % n, (j + 1) % n) for j in range(n)]
    return Geo(v, f, [""] * len(a.f) + ["back"] * len(b.f) + ["side"] * n).outward()


def hand_card(suit, w=0.125, h=0.180, t=0.005, glow=False, off=(0, 0)):
    """Light card for hands and hats: [(geometry, colours, shade)], printed face on -Y, red back on +Y."""
    poly, ink, hot = SUITS[suit]
    c = hot if glow else ink
    e = t / 2 + 0.0012
    out = [(slab(outline(w, h, w * 0.12), t), {"": "black" if suit == "crown" else "cloth_cream", "back": "cloth_crimson", "side": "cloth_cream"}, {"": 0.82, "back": 0.45, "side": 0.6}),
           (flat(scaled(poly, h * 0.48, *off), -e), c, 0.55),
           (flat(scaled(DIAMOND, h * 0.62), e, False), "gold", 0.6)]
    for s in (1, -1):
        out.append((flat(scaled(poly if len(poly) < 13 else poly[::1], h * 0.135, -s * w * 0.35, s * h * 0.385, 0 if s > 0 else 180), -e), c, 0.5))
    return out


# ------------------------------------------------------------------ projectiles

LENGTH, WIDTH = 0.350, 0.252


def _card(suit):
    """Flat in flight: face up, short edge forward. The pip stands proud of both faces, so its colour and shape
    survive the low angle a chase camera sees it from."""
    poly, _, glow = SUITS[suit]
    parts = [(prism(outline(WIDTH, LENGTH, 0.034), 0.020, 0.005), glow, {"": 0.32, "back": 0.32, "edge": 0.48, "side": 0.38}),
             (prism(outline(WIDTH - 0.038, LENGTH - 0.038, 0.024), 0.030, 0.003), "black" if suit == "crown" else "cloth_cream",
              {"": 0.88, "back": 0.88, "edge": 0.95, "side": 0.6})]
    deep = suit == "diamond"  # blue is the palest of the glows: darker and larger, or it fades against the paper and the sky
    parts.append((prism(scaled(poly, 0.228 if deep else 0.215), 0.052, 0.006), glow, {"": 0.10 if deep else 0.30, "back": 0.10 if deep else 0.30, "edge": 0.46 if deep else 0.70, "side": 0.08 if deep else 0.15}))
    for front in (True, False):  # corner marks on both faces, for the deck screen
        for k in (1, -1):
            mark = scaled(poly, 0.034, -k * (WIDTH / 2 - 0.042), k * (LENGTH / 2 - 0.044), 0 if k > 0 else 180)
            parts.append((flat(mark, -0.0156 if front else 0.0156, front), glow, 0.08 if deep else 0.22))
    return parts


def _joker():
    """All four suits at once behind a white star."""
    parts = [(prism(outline(WIDTH, LENGTH, 0.034), 0.020, 0.005), "e_white", {"": 0.55, "back": 0.55, "edge": 0.9, "side": 0.7})]
    x, z, c = (WIDTH - 0.034) / 2, (LENGTH - 0.034) / 2, 0.022
    for sx, sz, suit in ((1, 1, "heart"), (-1, 1, "spade"), (-1, -1, "diamond"), (1, -1, "club")):
        quad = [(0, 0), (sx * x, 0), (sx * x, sz * (z - c)), (sx * (x - c), sz * z), (0, sz * z)]
        if sx * sz < 0:
            quad.reverse()
        parts.append((slab(quad, 0.030), SUITS[suit][2], {"": 0.28, "back": 0.28, "side": 0.2}))
    parts.append((prism(scaled(STAR, 0.205), 0.056, 0.008), "e_white", {"": 0.75, "back": 0.75, "edge": 1.0, "side": 0.5}))
    return parts


PIPS = {1: [(0, 0)], 2: [(-1, 1), (1, -1)], 3: [(-1, 1), (0, 0), (1, -1)], 4: [(-1, 1), (1, 1), (-1, -1), (1, -1)], 5: [(-1, 1), (1, 1), (0, 0), (-1, -1), (1, -1)],
        6: [(-1, 1), (-1, 0), (-1, -1), (1, 1), (1, 0), (1, -1)]}


def die(size, body="cloth_cream", ink="black", ace="e_red", n=6):
    """Chunky die. Opposite faces add up to seven."""
    parts = [(box(size, size, size, size * 0.13), {"": body, "edge": body}, {"": 0.80, "edge": 0.95})]
    d = size / 2 + 0.0012
    for num, axis, deg in ((1, "Z", 0), (6, "Z", 180), (2, "Z", 90), (5, "Z", -90), (3, "X", -90), (4, "X", 90)):
        for x, z in PIPS[num]:
            r = size * (0.17 if num == 1 else 0.092)
            k = n + 2 if num == 1 else n
            ring = [(x * size * 0.235 + r * math.sin(kit.TAU * i / k), z * size * 0.235 + r * math.cos(kit.TAU * i / k)) for i in range(k)][::-1]
            parts.append((flat(ring, -d).rot(axis, deg), ace if num == 1 else ink, 0.5))
    return parts


def dice_pair(size, body="cloth_cream", n=6):
    out = []
    for at, rx, rz in (((-0.60, 0.18, -0.10), 24, 28), ((0.56, -0.22, 0.16), -30, -38)):
        for g, c, s in die(size, body, n=n):
            out.append((g.rot("X", rx).rot("Z", rz).move(*[a * size for a in at]), c, s))
    return out


def coin(r=0.105, t=0.028, n=14, light=False):
    """Struck coin whose face looks along -Y: a spade on one side, a heart on the other."""
    g = lathe([(r * 0.74, -t * 0.30), (r * 0.80, -t / 2), (r * 0.96, -t / 2), (r, 0), (r * 0.96, t / 2), (r * 0.80, t / 2), (r * 0.74, t * 0.30)], n).rot("X", 90)
    out = [(g, "gold", 0.62)]
    if light:  # printed faces for the coin in Blackjack's hand
        return out + [(flat(scaled(SPADE, r * 1.15), -t * 0.30 - r * 0.02), "e_gold", 0.72), (flat(scaled(HEART, r * 1.15), t * 0.30 + r * 0.02, False), "e_gold", 0.72)]
    for poly, front in ((SPADE, True), (HEART, False)):
        p = prism(scaled(poly, r * 1.02), t * 0.36, 0.0025, front_only=True).move(0, -t * 0.36, 0)
        p = p if front else p.rot("Z", 180)
        out.append((p, "e_gold", {"": 0.72, "back": 0.72, "edge": 0.95, "side": 0.35}))
    return out


def chip(r=0.120, t=0.036):
    """Betting chip whose face looks along -Y: ivory inserts round the rim, a spade in the middle."""
    n, out = 16, []
    rim = lathe([(r * 0.68, -t * 0.36), (r * 0.72, -t / 2), (r * 0.95, -t / 2), (r, -t * 0.36), (r, t * 0.36), (r * 0.95, t / 2), (r * 0.72, t / 2), (r * 0.68, t * 0.36)], n)
    for i, q in enumerate(rim.f):  # every other pair of sides is an insert
        c = sum((rim.v[k] for k in q), V()) / len(q)
        if c.xy.length > r * 0.70 and int((math.atan2(c.y, c.x) % kit.TAU) / kit.TAU * 8) % 2:
            rim.tag[i] = "insert"
    out.append((rim.rot("X", 90), {"": "e_red", "insert": "e_white"}, {"": 0.34, "insert": 0.60}))
    for front in (True, False):
        s = -1 if front else 1
        ring = [(r * 0.62 * math.sin(kit.TAU * i / n), r * 0.62 * math.cos(kit.TAU * i / n)) for i in range(n)][::-1]
        out.append((flat(ring, s * (t * 0.36 + 0.0012), front), "cloth_cream", 0.85))
        out.append((flat(scaled(SPADE, r * 0.86), s * (t * 0.36 + 0.0030), front), "cloth_crimson", 0.45))
    return out


def crown(r=0.150):
    """Heavy gold crown, upright: five points with glowing stones over a velvet cap."""
    out = [(lathe([(r * 0.84, -0.090), (r * 0.98, -0.096), (r * 1.03, -0.080), (r * 1.03, -0.052), (r * 0.96, -0.040), (r * 0.84, -0.042)], 15, closed=True), "gold", 0.62),
           (kit.ball(r * 0.88, None, 0.075, 10, 5).move(z=-0.012), "cloth_crimson", 0.5)]
    for i in range(5):
        a = kit.TAU * i / 5 + math.pi
        w = r * 0.60
        leaf = prism([(-w, -0.050), (w, -0.050), (w * 0.62, 0.012), (0, 0.105), (-w * 0.62, 0.012)], 0.022, 0.005)
        put = lambda g: g.rot("X", 10).move(0, -r * 0.84, 0).rot("Z", math.degrees(a))
        out.append((put(leaf), "e_gold", {"": 0.40, "back": 0.25, "edge": 0.8, "side": 0.4}))
        out.append((put(kit.ball(0.023, None, None, 5, 4).move(0, 0, 0.115)), "e_white", 0.7))
        out.append((put(flat(scaled(DIAMOND, 0.066, 0, 0.003), -0.0125)), "e_red" if i % 2 == 0 else "e_blue", 0.45))
    return out


def dove():
    """White stage dove in a glide, a red bow tie round its neck. Flies towards -Y."""
    out = [(kit.sweep([(0, 0.135, -0.004), (0, 0.060, -0.010), (0, -0.030, -0.012), (0, -0.095, 0.010), (0, -0.130, 0.036)],
                      [(0.018, 0.012), (0.046, 0.040), (0.056, 0.052), (0.044, 0.044), (0.030, 0.030)], n=8), "white", 0.62),
           (kit.ball(0.037, 0.044, 0.037, 8, 6).move(0, -0.150, 0.052), "white", 0.68),
           (kit.hull([(0, -0.228, 0.040), (0.013, -0.186, 0.052), (-0.013, -0.186, 0.052), (0, -0.186, 0.036), (0, -0.186, 0.062)]), "gold", 0.6)]
    for s in (1, -1):
        out.append((kit.ball(0.008, None, None, 6, 4).move(s * 0.034, -0.166, 0.058), "black", 0.5))
        out.append((kit.hull([(0, -0.146, 0.004), (s * 0.052, -0.146, 0.026), (s * 0.052, -0.146, -0.018), (s * 0.046, -0.128, 0.004), (0, -0.128, 0.004), (0, -0.136, 0.012)]), "e_red", 0.4))
        wing = [(0.0, 0.070), (0.11, 0.112), (0.20, 0.096), (0.285, 0.020), (0.245, 0.022), (0.262, -0.042), (0.212, -0.012), (0.212, -0.084), (0.158, -0.036),
                (0.150, -0.108), (0.100, -0.052), (0.084, -0.112), (0.0, -0.070)]
        cover = [(0.0, 0.060), (0.105, 0.098), (0.180, 0.084), (0.225, 0.040), (0.160, 0.020), (0.110, -0.006), (0.0, -0.020)]
        for poly, t, c, sh in ((wing, 0.016, "snow", {"": 0.26, "back": 0.16, "edge": 0.50, "side": 0.1}), (cover, 0.032, "white", {"": 0.72, "back": 0.40, "edge": 0.9, "side": 0.3})):
            g = _lay(prism([(-s * x, z) for x, z in poly], t, 0.004)).rot("Y", -s * 26).move(s * 0.030, -0.020, 0.018)
            out.append((g, c, sh))
    tail = [(0.020, 0.06), (0.080, -0.075), (0.045, -0.060), (0.030, -0.095), (0, -0.070), (-0.030, -0.095), (-0.045, -0.060), (-0.080, -0.075), (-0.020, 0.06)]
    out.append((_lay(prism(tail, 0.016, 0.004)).rot("X", 8).move(0, 0.175, 0.002), "snow", {"": 0.26, "back": 0.16, "edge": 0.50, "side": 0.1}))
    return out


def bandit():
    """Slot machine on lion feet, 2 m tall, front towards -Y, lever on its left. Shots leave it at the reels, 1.4 m up."""
    out = []
    put = lambda g, c, s=0.5: out.append((g, c, s))
    put(box(0.94, 0.70, 0.16, 0.030).move(0, 0, 0.20), "gold", 0.5)
    for x in (-1, 1):
        for y in (-1, 1):
            put(kit.ball(0.105, 0.120, 0.090, 6, 4).move(x * 0.37, y * 0.24, 0.085), "gold", 0.45)
    put(box(0.84, 0.60, 0.60, 0.035, taper=(0.92, 0.92)).move(0, 0, 0.57), "cloth_black", {"": 0.45, "edge": 0.75})
    put(prism(scaled(outline(0.60, 0.40, 0.06), 1, 0, 0), 0.05, 0.012).rot("X", 3).move(0, -0.292, 0.60), "cloth_crimson", {"": 0.55, "edge": 0.8})
    put(prism(scaled(SPADE, 0.33), 0.05, 0.010).rot("X", 3).move(0, -0.322, 0.605), "e_gold", {"": 0.30, "edge": 0.65, "side": 0.2})
    put(flat(scaled(HEART, 0.120, 0, -0.03, 180), -0.351).rot("X", 0).move(0, 0, 0.62), "cloth_crimson", 0.5)
    for z, h, tilt in ((0.60, 0.36, 3), (1.310, 0.46, -2)):  # the back
        put(prism(outline(0.60, h, 0.06), 0.03, 0.010).rot("Z", 180).rot("X", -tilt).move(0, 0.302 if z < 1 else 0.306, z), "cloth_crimson", {"": 0.45, "edge": 0.75})
    put(flat(scaled(SPADE, 0.30), 0.324, False).move(0, 0, 1.310), "gold", 0.6)
    # shelf with the coin tray
    put(box(1.00, 0.76, 0.085, 0.022).move(0, -0.02, 0.90), "gold", 0.55)
    put(box(0.56, 0.20, 0.075, 0.020, taper=(1.12, 1.25)).move(0, -0.46, 0.930), "brass", 0.5)
    for i, (x, y, a, b) in enumerate(((-0.16, -0.46, 12, 20), (-0.04, -0.50, -20, 5), (0.09, -0.45, 14, -18), (0.19, -0.49, 24, 12))):
        put(lathe([(0.058, -0.012), (0.064, 0), (0.058, 0.012)], 6).rot("X", a).rot("Y", b).move(x, y, 0.985), "e_gold", 0.35 + 0.08 * (i % 2))
    # head with the reels
    put(box(0.90, 0.60, 0.72, 0.045, taper=(1.10, 1.04)).move(0, 0.0, 1.300), "cloth_black", {"": 0.45, "edge": 0.75})
    for k, (up, mid, low) in enumerate((("bolt", "crown", "heart"), ("heart", "crown", "bomb"), ("bomb", "crown", "bolt"))):
        x = (k - 1) * 0.262
        R = 0.255
        put(lathe([(R, -0.112), (R, 0.112)], 18).rot("Y", 90).move(x, -0.132, 1.330), "e_white", 0.10)
        for sym, deg in ((up, 36), (mid, 0), (low, -36)):
            shade = 0.5 if deg == 0 else 0.35
            place = lambda g: g.move(0, -R - 0.004, 0).rot("X", -deg).move(x, -0.132, 1.330)
            size = 0.150 if deg == 0 else 0.115
            if sym == "bomb":
                ring = [(0.36 * math.sin(kit.TAU * i / 9), 0.36 * math.cos(kit.TAU * i / 9) - 0.10) for i in range(9)][::-1]
                put(place(flat(scaled(ring, size), 0)), "black", 0.4)
                put(place(flat(scaled([(0.10, 0.18), (0.22, 0.22), (0.40, 0.46), (0.24, 0.42)], size), 0)), "e_fire", 0.5)
            else:
                poly, c = {"crown": (CROWN, "e_fire"), "heart": (HEART, "e_red"), "bolt": (BOLT, "e_blue")}[sym]
                put(place(flat(scaled(poly, size), 0)), c, 0.30 if sym != "crown" else 0.42)
    for z in (1.085, 1.575):
        put(box(0.94, 0.12, 0.060, 0.018).move(0, -0.345, z), "gold", 0.58)
    for x in (-0.445, -0.131, 0.131, 0.445):
        w = 0.055 if abs(x) > 0.2 else 0.030
        put(box(w, 0.12, 0.46, 0.012 if abs(x) > 0.2 else 0).move(x, -0.345, 1.330), "gold", 0.58)
    for s in (-1, 1):  # win line markers
        put(kit.hull([(s * 0.475, -0.41, 1.365), (s * 0.475, -0.41, 1.295), (s * 0.405, -0.415, 1.330), (s * 0.475, -0.37, 1.330)]), "e_red", 0.45)
    # crest: half a sunburst with a crown of bulbs
    arch = [(-0.50, 0.0), (0.50, 0.0)] + [(0.50 * math.cos(math.radians(a)), 0.04 + 0.33 * math.sin(math.radians(a))) for a in range(0, 181, 22)]
    put(prism(arch, 0.30, 0.030).move(0, 0.0, 1.640), "cloth_crimson", {"": 0.5, "back": 0.4, "edge": 0.75, "side": 0.5})
    put(box(1.06, 0.68, 0.070, 0.022).move(0, 0, 1.655), "gold", 0.55)
    for i in range(7):
        a = math.radians(18 + 24 * i)
        put(kit.ball(0.042, None, None, 5, 4).move(0.415 * math.cos(a), -0.155, 1.690 + 0.262 * math.sin(a)), "e_yellow" if i % 2 else "e_white", 0.6)
    put(prism(scaled(CROWN, 0.26), 0.06, 0.012).move(0, -0.165, 1.795), "e_gold", {"": 0.35, "edge": 0.75, "side": 0.25})
    # the one arm
    put(lathe([(0.0, 0), (0.115, 0.0), (0.115, 0.045), (0.070, 0.075), (0.0, 0.080)], 9).rot("Y", 90).move(0.460, 0.02, 1.200), "gold", 0.55)
    put(kit.sweep([(0.520, 0.02, 1.200), (0.590, -0.02, 1.330), (0.610, -0.06, 1.560), (0.605, -0.09, 1.680)], [0.034, 0.030, 0.026, 0.026], n=6), "steel", 0.65)
    put(kit.ball(0.078, None, None, 9, 6).move(0.604, -0.100, 1.735), "e_red", 0.36)
    return out


def _lay(g):
    return g.rot("X", -90).rot("Z", 180)


def _up(parts):
    """Card plane XZ, face -Y  ->  lying flat, face up, top edge forward."""
    return [(_lay(g), c, s) for g, c, s in parts]


PROJECTILES = {
    "card_spade": lambda: _up(_card("spade")), "card_heart": lambda: _up(_card("heart")), "card_club": lambda: _up(_card("club")),
    "card_diamond": lambda: _up(_card("diamond")), "card_crown": lambda: _up(_card("crown")), "card_joker": lambda: _up(_joker()),
    "dice": lambda: dice_pair(0.165), "coin": coin, "chip": chip, "crown": crown, "dove": dove,
}


DEPLOY = {"bandit": bandit}
import cardart  # noqa: E402  uses the shapes above
CARDS = {i: (lambda i=i: _up(cardart.playing(i))) for i in cardart.card_ids()}


def build(name):
    """One finished mesh object. The outer frame of a card is masked for recolouring, see Builder.mesh."""
    from palette import C
    C.reset()
    mat = C.material()
    b = kit.Builder(name)
    import hunt
    big = name in DEPLOY or name == "beast_den"
    for i, (g, c, s) in enumerate({**PROJECTILES, **DEPLOY, **CARDS, **hunt.THINGS}[name]()):
        b.add(g, c, "Root", shade=s, angle=30 if big or name in ("dove", "crown") or name in hunt.THINGS else 20, ao=0.35 if not big else 0.7, name="edge" if i == 0 and (name.startswith("card_") or name in CARDS) else "body")
    ob = b.mesh(mat, ao=0.35 if not big else 0.6, scale=0.5 if not big else 1.0)
    ob.vertex_groups.clear()
    ob.name = ob.data.name = name
    return ob, b


def export(ob, group, name):
    """Like common.export_all, plus the cards' edge mask. FBX: alpha of the vertex colour. GLB: attribute _EDGE (1 on the
    edge), because glTF multiplies vertex colours into the material and Blender drops an alpha that no material uses."""
    import os

    import bpy
    from palette import C
    glb = os.path.join(C.WEB, group, name + ".glb")
    C.export_all([ob], group, name)
    if ob.data.color_attributes:
        me = ob.data
        a = [c.color[3] for c in me.color_attributes[0].data]
        me.attributes.new("_EDGE", "FLOAT", "CORNER").data.foreach_set("value", [1.0 - x for x in a])
        bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_tangents=False,
                                  export_vertex_color="NONE", export_attributes=True, export_cameras=False, export_lights=False, export_extras=False, export_animations=False)
