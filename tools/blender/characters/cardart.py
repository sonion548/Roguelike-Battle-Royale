"""The 45 playing cards of Blackjack's deck, one model each: a carved picture of what the card does in an ornate frame.
The frame tells the suit by colour and the rank by its silhouette (plain, Jack, Queen, King, Ace); the rank itself is only a
small plaque. Pictures are layers of flat relief in the card plane XZ, front -Y, about 0.2 m wide.
"""
import math
import os
import re

import bpy
import cards as K
import kit
from kit import Geo, prism
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..", "..")
TAU = math.tau
# rim that glows, frame metal, picture ground, colour of the suit
STYLE = {"spades": ("e_violet", "silver", "cloth_purple", "e_violet"), "hearts": ("e_red", "gold", "cloth_crimson", "e_red"),
         "clubs": ("e_green", "bronze", "leaf_dark", "e_green"), "diamonds": ("e_blue", "silver", "cloth_navy", "e_blue"),
         "crowns": ("e_gold", "gold", "coal", "e_gold"), "joker": ("e_violet", "gold", "cloth_black", "e_violet")}


def card_ids():
    """CARD_IDS of shared/data/ids.js, the one list of all cards."""
    src = open(os.path.join(ROOT, "shared", "data", "ids.js")).read()
    return re.findall(r"'(\w+)'", src.split("CARD_IDS = [")[1].split("]")[0])


class Art:
    """Collects layers. Heights are millimetres above the picture ground; units of the picture: 1 = 0.1 m."""

    def __init__(self):
        self.parts = []

    def p(self, poly, c, z=6, sh=0.5, side=0.25):
        pts = [(x * 0.1, y * 0.1) for x, y in poly]
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0:
            pts.reverse()
        g = K.slab(pts, 2 * z / 1000)
        keep = [i for i, t in enumerate(g.tag) if t != "back"]  # the back lies inside the card
        self.parts.append((Geo(g.v, [g.f[i] for i in keep], [g.tag[i] for i in keep]), c, {"": sh, "side": side}))
        return self

    def two(self, poly, c, z=6, sh=0.5):
        return self.p(poly, c, z, sh).p([(-x, y) for x, y in poly], c, z, sh)

    def disc(self, x, y, r, c, z=6, sh=0.5, n=12, ry=None):
        return self.p([(x + r * math.cos(TAU * i / n), y + (ry or r) * math.sin(TAU * i / n)) for i in range(n)], c, z, sh)

    def ring(self, x, y, r, w, c, z=6, sh=0.5, n=12, a0=0, a1=360):
        full = a1 - a0 >= 360
        pts = [(x + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), y + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + (not full))]
        return self.line(pts + pts[:1] if full else pts, w, c, z, sh, closed=full)

    def line(self, pts, w, c, z=6, sh=0.5, closed=False):
        """Ribbon; w is a width or (start, end)."""
        w0, w1 = w if isinstance(w, tuple) else (w, w)
        n = len(pts)
        L, R = [], []
        for i in range(n):
            a = pts[i - 1] if i else (pts[-2] if closed else pts[0])
            b = pts[i + 1] if i < n - 1 else (pts[1] if closed else pts[-1])
            dx, dy = b[0] - a[0], b[1] - a[1]
            d = math.hypot(dx, dy) or 1
            h = (w0 + (w1 - w0) * i / (n - 1)) / 2
            L.append((pts[i][0] - dy / d * h, pts[i][1] + dx / d * h))
            R.append((pts[i][0] + dy / d * h, pts[i][1] - dx / d * h))
        for i in range(n - 1):
            self.p([R[i], R[i + 1], L[i + 1], L[i]], c, z, sh)
        return self

    def star(self, x, y, r, c, z=6, sh=0.5, n=5, inner=0.45, turn=0):
        return self.p([(x + r * (1 if i % 2 == 0 else inner) * math.sin(math.pi * i / n + turn), y + r * (1 if i % 2 == 0 else inner) * math.cos(math.pi * i / n + turn)) for i in range(2 * n)], c, z, sh)

    def shape(self, poly, k, x, y, c, z=6, sh=0.5, turn=0):
        return self.p(K.scaled(poly, k, x, y, turn), c, z, sh)

    def rays(self, x, y, r0, r1, n, c, z=2, sh=0.4, w=0.11):
        for i in range(n):
            a = TAU * i / n
            self.p([(x + math.sin(a - w) * r0, y + math.cos(a - w) * r0), (x + math.sin(a) * r1, y + math.cos(a) * r1), (x + math.sin(a + w) * r0, y + math.cos(a + w) * r0)], c, z, sh)
        return self


FLAME = [(0, -0.62), (0.40, -0.45), (0.52, -0.05), (0.34, 0.30), (0.26, 0.05), (0.10, 0.70), (-0.16, 0.30), (-0.30, 0.42), (-0.50, -0.05), (-0.40, -0.45)]
WING = [(0.10, -0.10), (0.30, 0.42), (0.78, 0.78), (0.72, 0.46), (0.94, 0.40), (0.76, 0.16), (0.84, 0.02), (0.56, -0.12), (0.40, -0.28)]
DROP = [(0, 0.5), (0.26, 0.02), (0.24, -0.26), (0, -0.42), (-0.24, -0.26), (-0.26, 0.02)]


def at(poly, x=0, y=0, k=1.0, turn=0):
    return K.scaled(poly, k, x, y, turn)


def dagger(a):
    a.p([(0, 1.15), (0.20, 0.80), (0.20, -0.20), (-0.20, -0.20), (-0.20, 0.80)], "silver", 7, 0.35).p([(0, 1.15), (0.20, 0.80), (0.20, -0.20), (0, -0.20)], "silver", 9, 0.85)
    a.p([(-0.52, -0.16), (-0.44, -0.40), (0.44, -0.40), (0.52, -0.16)], "gold", 11).p([(-0.11, -0.40), (0.11, -0.40), (0.11, -0.86), (-0.11, -0.86)], "cloth_crimson", 8).disc(0, -0.96, 0.17, "e_violet", 11, 0.3, 8)


def target(a):
    for r, c, z in ((0.82, "cloth_white", 4), (0.60, "cloth_red", 6), (0.38, "cloth_white", 8), (0.17, "e_red", 10)):
        a.disc(0, -0.05, r, c, z, 0.6)
    a.line([(0.02, -0.03), (0.62, 0.86)], 0.09, "wood_light", 13, 0.6)
    a.p([(0.50, 0.62), (0.80, 0.84), (0.86, 1.12), (0.62, 1.00)], "e_violet", 14, 0.4).p([(0.50, 0.62), (0.40, 0.86), (0.60, 1.12), (0.62, 1.00)], "e_violet", 14, 0.2)


def potion(a):
    a.disc(0, -0.28, 0.66, "snow", 5, 0.4).disc(0, -0.32, 0.54, "e_red", 9, 0.1).p([(-0.20, 0.25), (0.20, 0.25), (0.20, 0.72), (-0.20, 0.72)], "snow", 6, 0.6)
    a.p([(-0.30, 0.66), (0.30, 0.66), (0.30, 0.80), (-0.30, 0.80)], "gold", 8).p([(-0.17, 0.80), (0.17, 0.80), (0.21, 1.06), (-0.21, 1.06)], "wood_light", 7)
    a.p([(-0.10, -0.62), (0.10, -0.62), (0.10, -0.42), (0.30, -0.42), (0.30, -0.22), (0.10, -0.22), (0.10, -0.02), (-0.10, -0.02), (-0.10, -0.22), (-0.30, -0.22), (-0.30, -0.42), (-0.10, -0.42)], "e_white", 12, 0.5)


def snail(a):
    a.p([(-0.85, -0.78), (0.72, -0.78), (0.92, -0.30), (0.80, 0.22), (0.50, 0.18), (0.48, -0.36), (-0.40, -0.52)], "leaf_lime", 6, 0.55)
    a.line([(0.58, 0.16), (0.48, 0.58)], 0.07, "leaf_lime", 6).line([(0.76, 0.18), (0.86, 0.58)], 0.07, "leaf_lime", 6).disc(0.47, 0.62, 0.10, "e_white", 8, 0.6, 7).disc(0.88, 0.62, 0.10, "e_white", 8, 0.6, 7)
    a.disc(-0.18, 0.02, 0.64, "copper", 9, 0.4)
    pts = [((-0.18 + (0.52 - 0.036 * i) * math.cos(0.62 * i)), 0.02 + (0.52 - 0.036 * i) * math.sin(0.62 * i)) for i in range(14)]
    a.line(pts, (0.15, 0.07), "straw", 13, 0.7)


def clover(a):
    a.line([(0.02, -0.1), (0.10, -0.60), (0.36, -0.98)], (0.11, 0.17), "leaf", 5, 0.4)
    for t in (0, 90, 180, 270):
        a.shape(K.HEART, 0.72, 0.50 * math.sin(math.radians(-t - 0.01)), 0.12 + 0.50 * math.cos(math.radians(t)), "e_green", 8, 0.22, t)
    a.disc(0, 0.12, 0.15, "e_gold", 12, 0.5, 8)


def spear(a):
    # two shields run through by one lance: it goes into a hole in the first, shows between them and comes out of a hole in the second
    dx, dy = 0.583, 0.813
    along = lambda t, w: (dx * t - dy * w, dy * t + dx * w)
    bar = lambda t0, t1, w: [along(t0, -w), along(t1, -w), along(t1, w), along(t0, w)]
    out = [(0, 0.40), (0.28, 0.44), (0.47, 0.56), (0.45, -0.06), (0.27, -0.42), (0, -0.66), (-0.27, -0.42), (-0.45, -0.06), (-0.47, 0.56), (-0.28, 0.44)]
    a.p(bar(-0.7, 0.7, 0.11), "straw", 4, 0.75)
    for t in (-0.68, 0.68):
        x, y = along(t, 0)
        a.p(at(out, x, y, 1.12), "silver", 7, 0.75)
        a.p(at(out, x, y, 0.86), "cloth_crimson", 9, 0.45).p([q for q in at(out, x, y, 0.86) if q[0] >= x - 1e-6], "cloth_red", 10, 0.6)
        a.star(x, y, 0.30, "cloth_black", 12, 0.1, 7, 0.62, 0.3)
    a.p(bar(-1.50, -0.66, 0.11), "straw", 14, 0.75).p(bar(0.66, 1.10, 0.11), "straw", 14, 0.75)
    a.p([along(1.04, -0.27), along(1.58, 0), along(1.04, 0.27)], "snow", 16, 0.85).p([along(1.04, -0.27), along(1.58, 0), along(1.04, 0)], "silver", 17, 0.5)


def bat(a):
    a.disc(0, 0.34, 0.86, "e_red", 2, 0.35)
    a.two([(0.10, 0.10), (0.36, 0.50), (0.94, 0.72), (0.90, 0.10), (0.66, -0.06), (0.60, -0.36), (0.38, -0.22), (0.14, -0.50)], "cloth_black", 7, 0.5)
    a.disc(0, 0.02, 0.26, "fur_grey", 11, 0.3, 10, 0.42).two([(0.04, 0.38), (0.25, 0.34), (0.23, 0.70)], "cloth_black", 10, 0.7)
    a.disc(-0.10, 0.20, 0.06, "e_yellow", 14, 0.5, 6).disc(0.10, 0.20, 0.06, "e_yellow", 14, 0.5, 6).two([(0.03, 0.04), (0.13, 0.04), (0.08, -0.14)], "e_white", 14, 0.8)
    a.shape(DROP, 0.42, 0, -0.80, "e_red", 9, 0.2)


def fist(a):
    a.star(0, 0.10, 1.04, "e_yellow", 3, 0.4, 9, 0.70)
    a.p([(-0.30, -1.0), (0.34, -1.0), (0.38, -0.50), (-0.34, -0.50)], "leather", 7, 0.5).p([(-0.42, -0.66), (0.46, -0.66), (0.46, -0.44), (-0.42, -0.44)], "gold", 11, 0.6)
    a.p([(-0.56, -0.46), (0.52, -0.46), (0.68, 0.04), (0.64, 0.50), (-0.62, 0.50), (-0.64, 0.04)], "coal", 8, 0.3)
    a.p([(-0.52, -0.42), (0.48, -0.42), (0.62, 0.02), (-0.58, 0.02)], "silver", 11, 0.45)
    for i, h in enumerate((0.60, 0.72, 0.70, 0.56)):  # four fingers with dark gaps between them
        x = -0.46 + i * 0.32
        a.p([(x - 0.12, 0.10), (x + 0.12, 0.10), (x + 0.13, h - 0.14), (x + 0.06, h), (x - 0.06, h), (x - 0.13, h - 0.14)], "silver", 13, 0.85)
    a.p([(-0.66, -0.16), (0.12, -0.26), (0.26, -0.10), (0.18, 0.06), (-0.60, 0.14)], "coal", 14, 0.3).p([(-0.62, -0.12), (0.12, -0.21), (0.21, -0.09), (0.14, 0.02), (-0.56, 0.09)], "silver", 17, 0.95)


def cupid(a):
    a.shape(K.HEART, 1.62, 0, 0.05, "e_red", 7, 0.12).shape(K.HEART, 0.92, -0.10, 0.16, "petal_pink", 10, 0.6)
    a.line([(-0.92, -0.62), (-0.40, -0.32)], 0.10, "gold", 6).line([(0.36, 0.16), (0.70, 0.36)], 0.10, "gold", 12)
    a.p([(0.98, 0.52), (0.62, 0.52), (0.80, 0.22)], "e_gold", 13, 0.5).p([(-0.98, -0.82), (-0.64, -0.62), (-0.72, -0.34), (-0.98, -0.50)], "cloth_white", 8, 0.7)


def volcano(a):
    a.shape(FLAME, 1.10, 0, 0.72, "e_fire", 4, 0.3).shape(FLAME, 0.60, 0, 0.62, "e_yellow", 7, 0.5)
    a.p([(-0.96, -0.95), (0.96, -0.95), (0.34, 0.34), (0.12, 0.22), (-0.10, 0.36), (-0.34, 0.30)], "stone_dark", 9, 0.35)
    a.p([(0.0, 0.26), (0.18, 0.24), (0.14, -0.10), (0.34, -0.44), (0.22, -0.90), (0.02, -0.90), (0.12, -0.46), (-0.08, -0.12)], "e_fire", 13, 0.45)
    for x, y, r in ((-0.66, 0.62, 0.15), (0.68, 0.78, 0.17), (0.74, 0.28, 0.10), (-0.56, 1.02, 0.09)):
        a.disc(x, y, r, "coal", 8, 0.5, 6).disc(x, y, r * 0.55, "e_fire", 11, 0.3, 5)


def gem(a):
    a.rays(0, 0, 0.6, 1.16, 12, "e_white", 2, 0.4)
    a.p([(-0.46, 0.62), (0.46, 0.62), (0.86, 0.20), (0, -0.92), (-0.86, 0.20)], "e_blue", 7, 0.12)
    a.p([(-0.46, 0.62), (0.46, 0.62), (0.30, 0.20), (-0.30, 0.20)], "e_cyan", 11, 0.6).p([(-0.30, 0.20), (0.30, 0.20), (0, -0.92)], "e_blue", 10, 0.5)
    a.p([(0.46, 0.62), (0.86, 0.20), (0.30, 0.20)], "e_blue", 10, 0.75).star(-0.36, 0.52, 0.24, "e_white", 14, 0.7, 4, 0.25)


def pinwheel(a):
    for i, c in enumerate(("e_red", "e_gold", "e_green", "e_blue")):
        a.p(at([(0, 0), (0.10, 0.52), (0.56, 1.00), (0.94, 0.62), (0.58, 0.16)], turn=-90 * i), c, 7, 0.22).p(at([(0, 0), (0.94, 0.62), (0.58, 0.16)], turn=-90 * i), c, 10, 0.7)
    a.star(0, 0, 0.40, "e_white", 14, 0.7)


def skull(a):
    a.line([(-0.86, -0.90), (0.62, -0.18)], 0.15, "bone", 4, 0.3).line([(0.86, -0.90), (-0.62, -0.18)], 0.15, "bone", 4, 0.3)
    a.p([(-0.36, -0.42), (0.36, -0.42), (0.64, -0.06), (0.70, 0.42), (0.40, 0.86), (0, 0.98), (-0.40, 0.86), (-0.70, 0.42), (-0.64, -0.06)], "bone", 9, 0.6).p([(-0.32, -0.68), (0.32, -0.68), (0.36, -0.36), (-0.36, -0.36)], "bone", 7, 0.8)
    a.two([(0.12, 0.28), (0.46, 0.38), (0.50, 0.10), (0.24, 0.00)], "e_violet", 12, 0.2).p([(0, 0.02), (0.10, -0.18), (-0.10, -0.18)], "coal", 11)
    for x in (-0.17, 0, 0.17):
        a.p([(x - 0.02, -0.66), (x + 0.02, -0.66), (x + 0.02, -0.44), (x - 0.02, -0.44)], "coal", 11)


def scythe(a):
    a.disc(-0.10, 0.10, 0.92, "coal", 2, 0.3, 14).line([(0.72, -1.08), (0.50, -0.30), (0.58, 0.98)], 0.14, "wood_light", 9, 0.5)
    a.p([(0.70, 1.06), (0.56, 0.66), (0.10, 0.62), (-0.40, 0.34), (-0.92, -0.36), (-0.78, 0.36), (-0.34, 0.90), (0.16, 1.10)], "silver", 12, 0.35).p([(0.56, 0.66), (0.10, 0.62), (-0.40, 0.34), (-0.92, -0.36), (-0.50, 0.40), (0.0, 0.78), (0.58, 0.80)], "e_white", 14, 0.8)
    a.shape(K.SPADE, 0.86, -0.12, -0.34, "e_violet", 9, 0.4).disc(0.57, 0.74, 0.13, "e_red", 16, 0.3, 8)


def eye(a):
    a.rays(0, 0, 0.5, 1.12, 10, "e_violet", 2, 0.3, 0.16)
    a.p([(-0.96, 0), (-0.50, 0.44), (0, 0.58), (0.50, 0.44), (0.96, 0), (0.50, -0.44), (0, -0.58), (-0.50, -0.44)], "coal", 6, 0.5).p([(-0.80, 0), (-0.42, 0.33), (0, 0.43), (0.42, 0.33), (0.80, 0), (0.42, -0.33), (0, -0.43), (-0.42, -0.33)], "cloth_white", 9, 0.8)
    a.disc(0, 0, 0.36, "e_red", 12, 0.2).shape(K.SPADE, 0.44, 0, 0, "coal", 15, 0.2).disc(-0.14, 0.17, 0.08, "e_white", 18, 0.9, 6)


def jester(a):
    a.p([(0, 0.28), (-0.10, 1.06), (-0.52, 0.78), (-0.98, 0.42), (-0.62, 0.40), (-0.50, 0.02)], "e_red", 7, 0.15).p([(0, 0.28), (0.10, 1.06), (0.52, 0.78), (0.98, 0.42), (0.62, 0.40), (0.50, 0.02)], "e_blue", 7, 0.15)
    a.p([(-0.24, 0.20), (0.24, 0.20), (0, 1.18)], "e_gold", 9, 0.2)
    for x, y in ((-0.96, 0.38), (0.96, 0.38), (0, 1.14)):
        a.disc(x, y, 0.13, "gold", 12, 0.8, 8)
    a.p([(-0.52, 0.14), (0.52, 0.14), (0.54, -0.30), (0.28, -0.82), (0, -1.00), (-0.28, -0.82), (-0.54, -0.30)], "cloth_white", 9, 0.8)
    a.p([(0, 0.14), (0.52, 0.14), (0.54, -0.30), (0.28, -0.82), (0, -1.00)], "cloth_purple", 11, 0.4)
    a.p([(-0.38, -0.10), (-0.14, -0.18), (-0.12, -0.28), (-0.36, -0.26)], "coal", 13).p([(0.38, -0.10), (0.14, -0.18), (0.12, -0.28), (0.36, -0.26)], "e_yellow", 14, 0.5)
    a.p([(-0.42, -0.42), (-0.16, -0.56), (0.16, -0.56), (0.42, -0.42), (0.20, -0.80), (-0.20, -0.80)], "e_red", 14, 0.1).p([(-0.28, -0.52), (0.28, -0.52), (0.20, -0.62), (-0.20, -0.62)], "e_white", 16, 0.9)
    a.disc(0, -0.34, 0.11, "e_red", 17, 0.3, 8)


def die(a):
    a.rays(0, 0, 0.6, 1.1, 8, "e_gold", 2, 0.3)
    top, left, right = [(0, 0.88), (0.76, 0.48), (0, 0.08), (-0.76, 0.48)], [(-0.76, 0.48), (0, 0.08), (0, -0.86), (-0.76, -0.44)], [(0.76, 0.48), (0, 0.08), (0, -0.86), (0.76, -0.44)]
    a.p(top, "cloth_white", 9, 0.9).p(left, "cloth_white", 9, 0.5).p(right, "cloth_white", 9, 0.2)
    a.disc(0, 0.48, 0.15, "e_red", 12, 0.3, 8, 0.09)
    for x, y in ((-0.56, 0.12), (-0.20, -0.42)):
        a.disc(x, y, 0.09, "coal", 12, 0.2, 7, 0.13)
    for x, y in ((0.18, -0.02), (0.38, -0.16), (0.58, -0.30), (0.20, -0.50), (0.38, 0.14), (0.58, 0.18)):
        a.disc(x, y, 0.07, "e_gold", 12, 0.4, 7, 0.10)


def jackbox(a):
    a.p([(-0.60, -1.00), (0.60, -1.00), (0.60, -0.28), (-0.60, -0.28)], "cloth_red", 9, 0.4).shape(K.STAR, 0.52, 0, -0.64, "e_gold", 12, 0.4)
    a.p([(-0.60, -0.28), (-0.94, 0.12), (-0.86, 0.20), (-0.50, -0.20)], "gold", 8, 0.6)
    a.line([(0, -0.28), (0.22, -0.18), (-0.20, -0.06), (0.22, 0.06), (-0.18, 0.18), (0.10, 0.28)], 0.09, "silver", 7, 0.7)
    a.disc(0, 0.56, 0.36, "skin_1", 11, 0.7).p([(-0.36, 0.70), (0.36, 0.70), (0.62, 1.10), (0.16, 0.94), (0, 1.18), (-0.16, 0.94), (-0.62, 1.10)], "e_violet", 13, 0.2)
    a.disc(-0.14, 0.60, 0.06, "coal", 14, 0.2, 6).disc(0.14, 0.60, 0.06, "coal", 14, 0.2, 6).disc(0, 0.50, 0.08, "e_red", 16, 0.3, 7).p([(-0.22, 0.42), (0.22, 0.42), (0, 0.26)], "e_white", 14, 0.7)


def chalice(a):
    a.rays(0, 0.35, 0.5, 1.0, 10, "e_yellow", 2, 0.3)
    a.p([(-0.62, 0.62), (0.62, 0.62), (0.50, 0.02), (0.16, -0.26), (-0.16, -0.26), (-0.50, 0.02)], "e_gold", 9, 0.2).p([(0.06, 0.62), (0.62, 0.62), (0.50, 0.02), (0.16, -0.26)], "gold", 11, 0.75)
    a.disc(0, 0.62, 0.62, "gold", 10, 0.9, 12, 0.17).disc(0, 0.62, 0.48, "e_yellow", 13, 0.7, 12, 0.10)
    a.p([(-0.10, -0.24), (0.10, -0.24), (0.13, -0.70), (-0.13, -0.70)], "gold", 8, 0.4).p([(-0.46, -0.98), (0.46, -0.98), (0.20, -0.68), (-0.20, -0.68)], "gold", 10, 0.6).disc(0, -0.44, 0.17, "e_red", 13, 0.3, 8)
    a.two([(0.55, 0.40), (0.86, 0.36), (0.80, -0.02), (0.44, -0.10), (0.68, 0.08), (0.70, 0.26)], "gold", 7, 0.5).disc(0, 0.20, 0.15, "e_blue", 14, 0.3, 6)
    for x, y in ((-0.40, 0.98), (0.06, 1.10), (0.44, 0.94)):
        a.disc(x, y, 0.12, "e_gold", 9, 0.4, 8)


def crown(a):
    a.p([(-0.82, -0.58), (0.82, -0.58), (0.74, -0.10), (0.98, 0.70), (0.42, 0.18), (0, 0.98), (-0.42, 0.18), (-0.98, 0.70), (-0.74, -0.10)], "e_gold", 8, 0.18)
    a.p([(-0.66, -0.20), (0.66, -0.20), (0.80, 0.38), (0.40, 0.00), (0, 0.62), (-0.40, 0.00), (-0.80, 0.38)], "cloth_crimson", 11, 0.45).p([(-0.86, -0.84), (0.86, -0.84), (0.82, -0.42), (-0.82, -0.42)], "gold", 13, 0.75)
    for x, c in ((-0.54, "e_blue"), (0, "e_red"), (0.54, "e_green")):
        a.p([(x, -0.46), (x + 0.15, -0.63), (x, -0.80), (x - 0.15, -0.63)], c, 17, 0.35)
    for x, y in ((-0.98, 0.72), (0, 1.00), (0.98, 0.72)):
        a.disc(x, y, 0.13, "e_white", 14, 0.7, 7)


def sunface(a):
    a.star(0, 0, 1.10, "e_fire", 4, 0.3, 12, 0.66).star(0, 0, 0.92, "e_yellow", 7, 0.4, 12, 0.70, TAU / 24).disc(0, 0, 0.58, "e_gold", 11, 0.3, 14)
    a.two([(0.12, 0.10), (0.24, 0.20), (0.36, 0.10), (0.24, 0.05)], "coal", 14, 0.2).p([(-0.30, -0.14), (0, -0.22), (0.30, -0.14), (0.14, -0.36), (-0.14, -0.36)], "coal", 14, 0.2)
    a.shape(K.CROWN, 0.52, 0, 0.62, "gold", 16, 0.9)


def scales(a):
    a.line([(0, -0.90), (0, 0.80)], 0.13, "gold", 9, 0.6).p([(-0.44, -1.02), (0.44, -1.02), (0.24, -0.80), (-0.24, -0.80)], "gold", 11, 0.6).disc(0, 0.86, 0.17, "e_green", 13, 0.3, 8).line([(-0.76, 0.40), (0.76, 0.74)], 0.10, "gold", 12, 0.8)
    for x, y in ((-0.72, 0.42), (0.72, 0.72)):
        a.line([(x, y), (x - 0.26, y - 0.62)], 0.04, "straw", 7).line([(x, y), (x + 0.26, y - 0.62)], 0.04, "straw", 7)
        a.p([(x - 0.36, y - 0.60), (x + 0.36, y - 0.60), (x + 0.20, y - 0.86), (x - 0.20, y - 0.86)], "brass", 11, 0.7)
    a.shape(K.CLUB, 0.42, -0.72, 0.04, "e_green", 9, 0.25).disc(0.72, 0.24, 0.13, "e_gold", 9, 0.4, 8)


def hourglass(a):
    a.p([(-0.52, 0.76), (0.52, 0.76), (0.46, 0.34), (0.09, 0.0), (0.46, -0.34), (0.52, -0.76), (-0.52, -0.76), (-0.46, -0.34), (-0.09, 0.0), (-0.46, 0.34)], "e_cyan", 7, 0.5)
    a.p([(-0.36, 0.42), (0.36, 0.42), (0, 0.06)], "e_gold", 11, 0.3).p([(-0.44, -0.74), (0.44, -0.74), (0.30, -0.46), (0, -0.28), (-0.30, -0.46)], "e_gold", 11, 0.3).line([(0, 0.08), (0, -0.32)], 0.05, "e_gold", 12)
    for y in (0.86, -0.86):
        a.p([(-0.66, y - 0.12), (0.66, y - 0.12), (0.66, y + 0.12), (-0.66, y + 0.12)], "wood_dark", 12, 0.7)
    a.line([(-0.58, -0.8), (-0.58, 0.8)], 0.08, "gold", 9, 0.7).line([(0.58, -0.8), (0.58, 0.8)], 0.08, "gold", 9, 0.7)


def anchor(a):
    a.ring(0, 0.84, 0.19, 0.11, "silver", 9, 0.7, 10).line([(0, 0.66), (0, -0.86)], 0.17, "silver", 10, 0.6).line([(-0.42, 0.42), (0.42, 0.42)], 0.14, "silver", 12, 0.8)
    a.ring(0, -0.20, 0.72, 0.17, "silver", 9, 0.4, 8, 200, 340).two([(0.94, -0.06), (0.42, -0.40), (0.86, -0.62)], "silver", 12, 0.85)
    a.line([(0.10, 0.92), (0.52, 0.72), (0.34, 0.26), (-0.28, 0.02), (-0.34, -0.34), (0.20, -0.52), (0.56, -0.96)], 0.09, "rope", 14, 0.7)


def wingheart(a):
    a.two(at(WING, 0.10, 0.06, 1.05), "cloth_white", 6, 0.6).two(at(WING, 0.16, 0.0, 0.70), "e_cyan", 9, 0.7).shape(K.HEART, 1.00, 0, -0.06, "e_red", 13, 0.12).shape(K.HEART, 0.36, -0.16, 0.12, "petal_pink", 16, 0.8)
    for x in (-0.36, 0, 0.36):
        a.line([(x, -0.66), (x, -0.98)], (0.08, 0.02), "e_white", 6, 0.5)


def splinters(a):
    # three slivers that fly apart, each with a trail
    for x, y, t in ((0, 0.34, 0), (-0.52, -0.24, 38), (0.52, -0.24, -38)):
        a.p(at([(0.07, -0.30), (-0.07, -0.30), (0, -0.98)], x, y, 1.0, t), "e_violet", 4, 0.3)
        a.p(at([(0, 0.78), (0.19, 0.16), (0, -0.36), (-0.19, 0.16)], x, y, 1.0, t), "e_white", 9, 0.6).p(at([(0, 0.78), (0.19, 0.16), (0, -0.36)], x, y, 1.0, t), "silver", 12, 0.35)


def comet(a):
    a.line([(-0.90, -0.92), (-0.76, -0.20), (-0.30, 0.26), (0.36, 0.42)], (0.06, 0.78), "e_blue", 4, 0.2).line([(-0.62, -0.98), (-0.46, -0.32), (-0.08, 0.10), (0.36, 0.36)], (0.04, 0.42), "e_cyan", 7, 0.6)
    a.star(0.42, 0.44, 0.56, "e_white", 11, 0.7, 5, 0.5, 0.3).disc(0.42, 0.44, 0.20, "e_yellow", 14, 0.5, 8).star(-0.46, 0.80, 0.17, "e_white", 6, 0.6, 4, 0.3).star(0.54, -0.56, 0.21, "e_white", 6, 0.6, 4, 0.3)


def hook(a):
    a.p([(-0.06, 0.70), (0.14, 0.70), (0.16, 0.10), (0.50, -0.20), (0.50, -0.60), (0.18, -0.92), (-0.28, -0.90), (-0.60, -0.56), (-0.62, -0.10), (-0.78, -0.16), (-0.46, 0.34), (-0.20, -0.14), (-0.36, -0.12), (-0.34, -0.44), (-0.16, -0.62), (0.08, -0.64), (0.24, -0.48), (0.22, -0.28), (-0.06, -0.04)], "silver", 11, 0.65)
    a.ring(0.04, 0.80, 0.16, 0.10, "iron", 13, 0.7, 9).ring(0.24, 1.02, 0.13, 0.08, "iron", 10, 0.5, 8).star(0.62, 0.40, 0.24, "e_green", 6, 0.4, 4, 0.3)


def rose(a):
    a.line([(0, 0.2), (0.08, -0.34), (-0.10, -1.04)], 0.09, "leaf", 6, 0.4).p([(0.04, -0.42), (0.34, -0.22), (0.70, -0.36), (0.36, -0.58)], "e_green", 8, 0.2).p([(0.0, -0.66), (-0.32, -0.50), (-0.62, -0.70), (-0.28, -0.86)], "e_green", 8, 0.2)
    for i in range(5):
        t = TAU * i / 5
        a.disc(0.30 * math.sin(t), 0.44 + 0.30 * math.cos(t), 0.33, "cloth_crimson", 9 + (i % 2), 0.3 + 0.12 * (i % 3), 8)
    a.disc(0, 0.44, 0.38, "e_red", 13, 0.1, 9).line([(0.20 * (1 - i / 9) * math.cos(1.1 * i) + 0.0, 0.44 + 0.26 * (1 - i / 9) * math.sin(1.1 * i)) for i in range(8)], 0.06, "petal_pink", 16, 0.6)
    a.shape(DROP, 0.40, 0.62, -0.78, "e_red", 9, 0.3)


def shield(a):
    out = [(0, 1.02), (0.76, 0.74), (0.74, 0.02), (0.46, -0.58), (0, -0.98), (-0.46, -0.58), (-0.74, 0.02), (-0.76, 0.74)]
    a.p(out, "gold", 7, 0.6).p(at(out, 0, 0.0, 0.82), "cloth_crimson", 10, 0.4).p([(x, y) for x, y in at(out, 0, 0, 0.82) if x >= 0], "cloth_red", 11, 0.6).shape(K.HEART, 0.84, 0, 0.08, "e_white", 14, 0.7)


def bolt(a):
    a.star(0, 0, 1.06, "leaf", 3, 0.6, 8, 0.6).shape(K.BOLT, 2.16, 0, 0, "e_yellow", 9, 0.3).shape(K.BOLT, 1.30, 0.03, 0.02, "e_white", 13, 0.7)
    for x, y in ((-0.66, 0.56), (0.70, -0.48)):
        a.shape(K.BOLT, 0.60, x, y, "e_green", 7, 0.3, 18)


def torch(a):
    a.shape(FLAME, 1.36, 0, 0.44, "e_fire", 5, 0.25).shape(FLAME, 0.92, 0, 0.32, "e_yellow", 9, 0.4).shape(FLAME, 0.46, 0, 0.16, "e_white", 12, 0.6)
    a.p([(-0.36, -0.08), (0.36, -0.08), (0.24, -0.38), (-0.24, -0.38)], "gold", 14, 0.7).p([(-0.15, -0.38), (0.15, -0.38), (0.08, -1.06), (-0.08, -1.06)], "wood", 10, 0.6)


def brokensword(a):
    a.p([(-0.46, -0.32), (-0.26, -0.52), (0.18, -0.04), (0.02, 0.02), (0.10, 0.14), (-0.06, 0.12)], "silver", 9, 0.6).p([(0.26, 0.20), (0.36, 0.10), (0.92, 0.92), (0.72, 0.96), (0.16, 0.36), (0.26, 0.34)], "silver", 9, 0.8)
    a.line([(-0.70, -0.24), (-0.18, -0.74)], 0.14, "gold", 12, 0.6).line([(-0.46, -0.50), (-0.82, -0.86)], 0.15, "leather", 10, 0.5).disc(-0.86, -0.92, 0.14, "e_green", 13, 0.3, 8)
    for x, y, t in ((0.40, -0.26, 20), (-0.24, 0.50, 60), (0.64, 0.10, 100), (-0.02, 0.62, 10)):
        a.p(at([(0, 0.14), (0.08, -0.08), (-0.08, -0.06)], x, y, 1.2, t), "e_white", 7, 0.6)


def ring(a):
    a.ring(0, -0.36, 0.50, 0.17, "e_gold", 8, 0.25, 14).ring(0, -0.36, 0.44, 0.07, "gold", 11, 0.9, 14)
    a.p([(-0.30, 0.10), (0.30, 0.10), (0.20, -0.06), (-0.20, -0.06)], "gold", 12, 0.6).p([(-0.34, 0.86), (0.34, 0.86), (0.60, 0.52), (0, 0.04), (-0.60, 0.52)], "e_blue", 13, 0.15).p([(-0.34, 0.86), (0.34, 0.86), (0.22, 0.52), (-0.22, 0.52)], "e_cyan", 16, 0.7).p([(-0.22, 0.52), (0.22, 0.52), (0, 0.04)], "e_blue", 16, 0.6)
    a.star(0.66, 0.92, 0.26, "e_white", 10, 0.7, 4, 0.25).star(-0.72, 0.18, 0.18, "e_white", 8, 0.7, 4, 0.25)


def axe(a):
    a.line([(-0.02, -1.08), (-0.02, 1.02)], 0.15, "wood", 9, 0.6).two([(0.02, 0.70), (0.34, 0.62), (0.70, 1.00), (0.92, 0.42), (0.86, -0.12), (0.62, -0.34), (0.32, 0.10), (0.02, 0.04)], "steel", 11, 0.5)
    a.two([(0.70, 1.00), (0.92, 0.42), (0.86, -0.12), (0.62, -0.34), (0.74, 0.08), (0.76, 0.44)], "e_white", 13, 0.7).disc(-0.02, 0.38, 0.17, "e_red", 15, 0.2, 8).line([(-0.02, -0.52), (-0.02, -0.92)], 0.19, "cloth_crimson", 11, 0.5)


def phoenix(a):
    a.two([(0.10, 0.06), (0.32, 0.62), (0.90, 1.08), (0.82, 0.70), (1.00, 0.58), (0.80, 0.34), (0.88, 0.14), (0.56, 0.06), (0.40, -0.16)], "e_fire", 6, 0.25).two([(0.10, 0.04), (0.30, 0.42), (0.66, 0.66), (0.60, 0.30), (0.40, 0.02)], "e_yellow", 9, 0.5)
    a.p([(0, 0.74), (0.18, 0.42), (0.22, -0.02), (0, -0.36), (-0.22, -0.02), (-0.18, 0.42)], "e_red", 11, 0.15).disc(0, 0.76, 0.18, "e_red", 13, 0.3, 8).p([(0.10, 0.84), (0.36, 0.72), (0.12, 0.68)], "e_gold", 14, 0.6)
    for t in (-26, 0, 26):
        a.p(at([(0, 0), (0.14, -0.42), (0, -0.84), (-0.14, -0.42)], 0, -0.22, 1, t), "e_fire", 8, 0.45).disc(0.76 * math.sin(math.radians(t)), -0.22 - 0.62 * math.cos(math.radians(t)), 0.10, "e_yellow", 11, 0.5, 7)


def vortex(a):
    for k, c in enumerate(("e_green", "cloth_teal", "e_cyan")):
        o = TAU * k / 3
        a.line([((1.00 - 0.092 * i) * math.cos(0.55 * i + o), (1.00 - 0.092 * i) * math.sin(0.55 * i + o)) for i in range(10)], (0.10, 0.24), c, 8 - k, 0.4)
    a.disc(0, 0, 0.27, "coal", 12, 0.1)
    for x, y in ((0.80, -0.80), (-0.86, 0.74), (-0.72, -0.70)):
        a.disc(x, y, 0.12, "stone", 7, 0.6, 6)


def chips(a):
    for x, y, c, n in ((-0.38, -0.82, "e_red", 5), (0.42, -0.82, "e_blue", 3)):
        for i in range(n):
            yy = y + 0.23 * i
            a.p([(x - 0.42, yy - 0.10), (x + 0.42, yy - 0.10), (x + 0.42, yy + 0.10), (x - 0.42, yy + 0.10)], c, 8 + i % 2, 0.2 + 0.12 * (i % 2))
            a.p([(x - 0.10, yy - 0.10), (x + 0.10, yy - 0.10), (x + 0.10, yy + 0.10), (x - 0.10, yy + 0.10)], "e_white", 11, 0.7)
    a.disc(0.36, 0.56, 0.48, "e_gold", 9, 0.2).ring(0.36, 0.56, 0.36, 0.06, "cloth_white", 12, 0.8).shape(K.DIAMOND, 0.46, 0.36, 0.56, "e_blue", 13, 0.2)


def boomerang(a):
    a.ring(0, 0, 0.92, 0.07, "e_blue", 4, 0.5, 9, 130, 330).p([(0.92, -0.72), (0.60, -0.36), (0.96, -0.30)], "e_blue", 6, 0.6)
    a.p([(-0.80, -0.62), (-0.52, -0.82), (-0.04, 0.12), (0.90, 0.30), (0.88, 0.62), (0.10, 0.82), (-0.40, 0.50)], "wood_light", 10, 0.5)
    a.p([(-0.72, -0.40), (-0.42, -0.62), (-0.30, -0.36), (-0.62, -0.14)], "e_blue", 13, 0.3).p([(0.56, 0.24), (0.76, 0.28), (0.72, 0.66), (0.50, 0.72)], "e_blue", 13, 0.3).shape(K.DIAMOND, 0.42, -0.10, 0.44, "e_white", 13, 0.7)


def bomb(a):
    a.star(0.64, 0.92, 0.38, "e_yellow", 8, 0.4, 7, 0.45).star(0.64, 0.92, 0.18, "e_white", 11, 0.8, 5, 0.5).disc(-0.08, -0.24, 0.72, "coal", 9, 0.35, 14).disc(-0.30, 0.02, 0.18, "e_white", 12, 0.3, 7, 0.12)
    a.p([(0.16, 0.42), (0.42, 0.26), (0.54, 0.46), (0.28, 0.62)], "iron", 12, 0.8).line([(0.40, 0.50), (0.48, 0.74), (0.62, 0.88)], 0.08, "rope", 11, 0.7).shape(K.SPADE, 0.60, -0.08, -0.32, "e_violet", 13, 0.3)


def ankh(a):
    a.rays(0, 0.42, 0.5, 1.06, 14, "e_red", 2, 0.3).p([(-0.62, 0.12), (0.62, 0.12), (0.68, -0.18), (-0.68, -0.18)], "gold", 10, 0.5).p([(-0.12, 0.10), (0.12, 0.10), (0.20, -1.04), (-0.20, -1.04)], "gold", 10, 0.7)
    pts = [(0, 0.04), (0.30, 0.42), (0.30, 0.80), (0, 1.02), (-0.30, 0.80), (-0.30, 0.42), (0, 0.04)]
    a.line(pts, 0.19, "gold", 11, 0.6).shape(K.HEART, 0.54, 0, 0.62, "e_red", 13, 0.2).disc(0, -0.03, 0.14, "e_red", 14, 0.4, 8)


def greatsword(a):
    # the sword stands in the skull of a dragon
    a.two([(0.16, 0.10), (0.52, 0.22), (0.60, -0.10), (0.44, -0.44), (0.24, -0.70), (0.20, -1.02), (0, -1.06), (0, 0.06)], "bone", 7, 0.6)
    a.two([(0.34, 0.16), (0.60, 0.16), (0.98, 0.62), (0.88, 0.80), (0.60, 0.44)], "coal", 6, 0.8).two([(0.56, -0.12), (0.92, -0.02), (0.58, -0.30)], "bone", 5, 0.4)
    a.two([(0.16, -0.12), (0.46, 0.04), (0.42, -0.24), (0.22, -0.30)], "coal", 10, 0.2).two([(0.22, -0.15), (0.40, -0.05), (0.37, -0.20)], "e_red", 13, 0.4).two([(0.05, -0.80), (0.12, -0.74), (0.12, -0.90)], "coal", 10, 0.2)
    a.line([(-0.34, 0.68), (0.06, -0.10)], 0.26, "steel", 14, 0.5).line([(-0.28, 0.71), (0.12, -0.07)], 0.10, "e_white", 16, 0.8)
    a.line([(-0.66, 0.50), (-0.02, 0.83)], 0.16, "gold", 18, 0.7).line([(-0.34, 0.68), (-0.54, 1.06)], 0.15, "cloth_crimson", 16, 0.6).disc(-0.56, 1.10, 0.13, "gold", 19, 0.8, 8)


def roots(a):
    # a crown as wide as the card, of six clumps, on a trunk that spreads below
    for x, y, r, c, z, sh in ((-0.66, 0.34, 0.32, "leaf", 6, 0.4), (0.66, 0.34, 0.32, "leaf", 6, 0.4), (-0.36, 0.72, 0.38, "leaf_lime", 8, 0.35), (0.38, 0.72, 0.38, "leaf_lime", 8, 0.5),
                              (0, 0.96, 0.27, "e_green", 6, 0.3), (0, 0.44, 0.40, "e_green", 10, 0.2)):
        a.disc(x, y, r, c, z, sh, 9)
    a.p([(-0.13, 0.30), (0.13, 0.30), (0.17, -0.34), (-0.17, -0.34)], "wood", 13, 0.55)
    a.line([(-0.06, 0.10), (-0.46, 0.38)], (0.13, 0.06), "wood", 12, 0.7).line([(0.06, 0.10), (0.46, 0.38)], (0.13, 0.06), "wood", 12, 0.7)
    for pts in ([(-0.08, -0.26), (-0.44, -0.48), (-0.60, -0.80), (-0.94, -0.92)], [(0.08, -0.26), (0.44, -0.48), (0.60, -0.80), (0.94, -0.92)], [(-0.04, -0.28), (-0.20, -0.66), (-0.12, -1.04)], [(0.05, -0.28), (0.24, -0.64), (0.22, -1.04)]):
        a.line(pts, (0.18, 0.05), "wood", 10, 0.7)


def horseshoe(a):
    a.ring(0, 0.02, 0.62, 0.34, "e_gold", 8, 0.2, 10, 128, 412).ring(0, 0.02, 0.62, 0.13, "gold", 11, 0.8, 10, 132, 408)
    for x in (-0.44, 0.44):
        a.p([(x - 0.22, -0.60), (x + 0.22, -0.60), (x + 0.22, -0.40), (x - 0.22, -0.40)], "e_gold", 10, 0.4)
    a.line([(-0.22, 0.28), (0.22, 0.28), (-0.06, -0.40)], 0.15, "e_red", 9, 0.2)
    for x, y in ((-0.62, 1.00), (0.62, 1.00), (0, -0.90)):
        a.star(x, y, 0.22, "e_white", 8, 0.7)


def stormcloud(a):
    for x, y, r, z, sh in ((-0.12, 0.72, 0.42, 7, 0.75), (0.30, 0.66, 0.36, 9, 0.6), (-0.50, 0.46, 0.38, 11, 0.45), (0.52, 0.44, 0.36, 13, 0.35)):
        a.disc(x, y, r, "slate", z, sh, 10)
    a.p([(-0.72, 0.14), (0.74, 0.14), (0.84, 0.40), (0.0, 0.66), (-0.84, 0.40)], "slate", 15, 0.55)
    for x, y, k, c in ((-0.54, -0.28, 0.88, "e_yellow"), (0.04, -0.46, 1.16, "e_white"), (0.58, -0.24, 0.82, "e_yellow")):
        a.shape(K.BOLT, k, x, y, c, 10, 0.5)
    a.star(0, -1.02, 0.16, "e_yellow", 6, 0.5, 6, 0.4)


ART = {"spades_7": dagger, "spades_9": target, "hearts_4": potion, "clubs_5": snail, "diamonds_6": clover, "spades_J": spear, "hearts_8": bat,
       "clubs_10": fist, "hearts_Q": cupid, "clubs_K": volcano, "diamonds_A": gem, "wild": pinwheel, "spades_8": skull, "spades_A": scythe,
       "marked": eye, "joker": jester, "crowns_10": die, "crowns_J": jackbox, "crowns_Q": chalice, "crowns_K": crown, "crowns_A": sunface,
       "clubs_A": scales, "diamonds_2": hourglass, "clubs_2": anchor, "hearts_6": wingheart, "spades_3": splinters, "diamonds_8": comet,
       "clubs_9": hook, "spades_Q": rose, "hearts_J": shield, "clubs_J": bolt, "diamonds_J": torch, "clubs_Q": brokensword, "diamonds_Q": ring,
       "spades_K": axe, "hearts_K": phoenix, "clubs_7": vortex, "diamonds_K": chips, "diamonds_10": boomerang, "spades_5": bomb, "hearts_A": ankh,
       "spades_10": greatsword, "clubs_8": roots, "diamonds_7": horseshoe, "clubs_4": stormcloud}


def inset(pts, d):
    """The outline moved inwards by d; pts counter-clockwise."""
    out, n = [], len(pts)
    for i in range(n):
        a, b, c = V((*pts[i - 1], 0)), V((*pts[i], 0)), V((*pts[(i + 1) % n], 0))
        u, w = (b - a).normalized(), (c - b).normalized()
        m = V((-u.y - w.y, u.x + w.x, 0))
        k = min(2.0, 1 / max(0.3, 1 + u.dot(w)))
        out.append((b.x + m.x * d * k, b.y + m.y * d * k))
    return out


def silhouette(rank, grow=0.0):
    """Outer edge by rank. All stay within 0.252 x 0.350 m."""
    if rank == "Q" and grow < 0:  # its narrow foot: inset along the edges, or the metal shows through the rim
        return inset(silhouette("Q"), -grow)
    x, z, g = 0.126 + grow, 0.175 + grow, grow
    half = {"J": [(x - 0.012, 0.0), (x - 0.012, -0.018), (x, -0.050), (x, -z + 0.040), (x - 0.020, -z + 0.012), (0.045, -z + 0.012), (0.020, -z)],
            "Q": [(x, 0.0), (x, -z + 0.052), (x - 0.016, -z + 0.024), (x - 0.050, -z + 0.012), (0.034, -z + 0.010), (0, -z)],
            "K": [(x, 0.0), (x, -z), (x - 0.044, -z + 0.018), (0.040, -z + 0.018), (0, -z)],
            "A": [(x, 0.0), (x - 0.012, -0.040), (x - 0.012, -z + 0.056), (x, -z + 0.034), (x - 0.034, -z), (x - 0.056, -z + 0.012), (0.030, -z + 0.012), (0, -z)]}.get(rank)
    if not half:
        return K.outline(2 * x, 2 * z, 0.034 + g * 0.4)
    low = half + [(-a, b) for a, b in reversed(half) if a > 1e-6]        # right to left along the bottom
    pts = low[::-1]                                                       # left to right: counter-clockwise from the left
    pts = pts + [(a, -b) for a, b in reversed(pts)]
    out = []
    for p in pts:  # both halves share the points at half height
        if not any(abs(p[0] - q[0]) + abs(p[1] - q[1]) < 1e-5 for q in out):
            out.append(p)
    return out


def letters(text, h, t):
    """Raised letters from the game's own headline font, centred, h high, facing -Y."""
    font = bpy.data.fonts.load(os.path.join(ROOT, "unity", "Assets", "UI", "Fonts", "Barlow-Bold.ttf"), check_existing=True)
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.font, cu.resolution_u, cu.space_character = text, font, 1, 0.86
    ob = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    xs, zs = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    k = h / (max(zs) - min(zs))
    cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    f = [tuple(p.vertices) if p.normal.z > 0 else tuple(reversed(p.vertices)) for p in me.polygons if p.area * k * k > 1e-6]  # without slivers
    return Geo([V(((q.co.x - cx) * k, -t, (q.co.y - cz) * k)) for q in me.vertices], f)


def playing(card):
    """One card, both faces alike: [(geometry, colour, shade)] in the card plane."""
    suit, _, rank = card.partition("_")
    if card in ("wild", "joker"):
        suit, rank = "joker", {"wild": "A", "joker": "K"}[card]
    if card == "marked":
        suit, rank = "spades", "Q"
    rim, metal, ground, glow = STYLE[suit]
    parts = [(prism(silhouette(rank), 0.018, 0.004), rim, {"": 0.30, "back": 0.30, "edge": 0.45, "side": 0.35}),
             (prism(silhouette(rank, -0.010), 0.026, 0.004), metal, {"": 0.55, "back": 0.55, "edge": 0.95, "side": 0.4}),
             (prism(K.outline(0.202, 0.300, 0.026), 0.029, 0.001), ground, {"": 0.30, "back": 0.30, "edge": 0.15, "side": 0.1})]
    a = Art()
    ART[card](a)
    face = [(g.move(0, -0.0135, 0.004), c, sh) for g, c, sh in a.parts]
    # plaques: the suit above on the left, the rank below on the right
    mark = {"joker": K.STAR}.get(suit) or K.SUITS[suit[:-1]][0]
    for s in (1, -1):
        disc = [(-s * 0.092 + 0.025 * math.cos(TAU * i / 8 + 0.39), s * 0.140 + 0.025 * math.sin(TAU * i / 8 + 0.39)) for i in range(8)]
        face.append((K.flat(disc, -0.0225), metal, 0.9))
        inner = [(-s * 0.092 + 0.021 * math.cos(TAU * i / 8 + 0.39), s * 0.140 + 0.021 * math.sin(TAU * i / 8 + 0.39)) for i in range(8)]
        face.append((K.flat(inner, -0.0232), "coal", 0.2))
        if s > 0 or card in ("wild", "joker", "marked"):
            face.append((K.flat(K.scaled(mark, 0.030, -s * 0.092, s * 0.140), -0.0240), glow, 0.4))
        else:
            face.append((letters(rank, 0.027, 0.0240).move(0.092, 0, -0.140), "e_white", 0.7))
    for g, c, sh in face:
        parts.append((g, c, sh))
        parts.append((Geo([V(v) for v in g.v], list(g.f), list(g.tag)).rot("Z", 180), c, sh))
    return parts
