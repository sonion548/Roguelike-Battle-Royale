"""Four-legged beasts of the Beastcaller. One builder; each animal is a row of proportions, a head, a coat and its own extras (zoo.py).

Metres, Z up, facing -Y, left is +X. All beasts wear a cord of woven grass with a tooth and a feather: that is how one tells his from wild ones.
A true form (true=True) has the same skeleton and clips, so only its mesh is exported: glowing signs, a burning mane, longer horns.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "monsters"), os.path.join(HERE, "..", "characters"), os.path.join(HERE, "..")]
import bpy  # noqa: E402,F401  must come before mathutils
from beast import C, S, TAU, V, Beast, along_y, kit, lerp, limb, smooth  # noqa: E402
from kit import DIAMOND, Builder, Geo, ball, hull, lathe, loft, patch, prism, section, sweep  # noqa: E402,F401

BASE = dict(
    L=0.95, sh=0.62, hp=0.62,             # length of the trunk, height of the shoulder and hip joints
    chest=(0.15, 0.19), waist=(0.11, 0.13), rump=(0.13, 0.15),  # half width, half height
    back=0.0, belly=0.0,                  # arch of the back, sag of the belly
    neck=(0.26, 35, 0.105, 0.075), nz=0.0,  # length, degrees upwards, radius at the chest and at the head; higher or lower start
    leg=(0.055, 0.036, 0.028), stance=0.0,  # thickness of thigh, knee and shank; feet further apart
    foot="paw", fs=1.0,                   # paw, hoof, claw, pad (column with nails)
    coat="fur_brown", under="cloth_cream", sock=None, dark="fur_brown", toe="black", claw="horn",
    tail="brush", tl=0.42, tc=None, cord=True, shade=0.45, hind=1.0, flat=False,
)


class Q:
    """An animal under construction: b = Builder, bones, legs, and the places its parts hang on."""

    def __init__(self, name, true=False, **kw):
        self.o = o = {**BASE, **kw}
        self.name, self.true, self.b = name, true, Builder(name)
        self.hb, self.jb = "Head", "Jaw"  # the head that is being made
        self.rng = random.Random(name)
        L, sh, hp = o["L"], o["sh"], o["hp"]
        self.yf, self.yh = -L * 0.34, L * 0.36
        yf, yh = self.yf, self.yh
        self.sz, self.hz = sh, hp
        cz, hz = sh + o["chest"][1] * 0.12, hp + o["rump"][1] * 0.10
        self.cz, self.rz = cz, hz
        a = math.radians(o["neck"][1])
        self.n0 = V((0, yf - o["chest"][1] * 0.55, cz + o["chest"][1] * 0.42 + o["nz"]))
        self.h0 = self.n0 + V((0, -math.cos(a), math.sin(a))) * o["neck"][0]
        n0, h0 = self.n0, self.h0
        mid = (cz + hz) / 2 + o["back"]
        t0 = V((0, L * 0.50, hz + o["rump"][1] * 0.35))
        tl = o["tl"]
        self.t0 = t0
        self.bones = {
            "Root": ((0, 0, 0), (0, 0.2, 0), None),
            "Hips": ((0, yh, hz), (0, L * 0.10, mid), "Root"),
            "Spine": ((0, L * 0.10, mid), (0, -L * 0.10, mid), "Hips"),
            "Chest": ((0, -L * 0.10, mid), (0, yf, cz), "Spine"),
            "Neck": (tuple(n0), tuple(h0), "Chest"),
            "Head": (tuple(h0), tuple(h0 + V((0, -0.2, 0))), "Neck"),
            "Jaw": (tuple(h0 + V((0, -0.04, -0.04))), tuple(h0 + V((0, -0.2, -0.06))), "Head"),
            "Tail1": (tuple(t0), tuple(t0 + V((0, tl * 0.5, -tl * 0.05))), "Hips"),
            "Tail2": (tuple(t0 + V((0, tl * 0.5, -tl * 0.05))), tuple(t0 + V((0, tl, -tl * 0.05))), "Tail1"),
        }
        self.legs = {}
        hoof = o["foot"] == "hoof"
        flat = o["flat"]
        self.xf = xf = o["chest"][0] * 0.72 + o["stance"]
        self.xh = xh = o["rump"][0] * 0.72 + o["stance"]
        for s, x in (("Left", 1), ("Right", -1)):
            B = self.bones
            B[s + "UpperArm"] = ((x * xf * 0.86, yf, sh * 0.94), (x * xf, yf + 0.13 * sh, 0.56 * sh), "Chest")
            w = 0.22 if hoof else 0.13
            B[s + "LowerArm"] = ((x * xf, yf + 0.13 * sh, 0.56 * sh), (x * xf, yf - 0.02 * sh, w * sh), s + "UpperArm")
            B[s + "Hand"] = ((x * xf, yf - 0.02 * sh, w * sh), (x * xf, yf - 0.10 * sh, 0.02), s + "LowerArm")
            hk = (0.24 if flat else 0.36) * hp
            kb = 0.10 if flat else 0.20
            B[s + "UpperLeg"] = ((x * xh * 0.86, yh, hp * 0.94), (x * xh, yh - 0.17 * hp, 0.58 * hp), "Hips")
            B[s + "LowerLeg"] = ((x * xh, yh - 0.17 * hp, 0.58 * hp), (x * xh, yh + kb * hp, hk), s + "UpperLeg")
            B[s + "Foot"] = ((x * xh, yh + kb * hp, hk), (x * xh, yh + 0.02 * hp, 0.02), s + "LowerLeg")
            self.legs["f" + s[0]] = (s + "Hand", s + "UpperArm", s + "LowerArm", (0, 1, 0), (x * xf, yf - 0.05 * sh, 0.0))
            self.legs["h" + s[0]] = (s + "Foot", s + "UpperLeg", s + "LowerLeg", (0, -1, 0), (x * xh, yh + 0.02 * hp, 0.0))
        self.wb = along_y([("Chest", yf + 0.02), ("Spine", 0.0), ("Hips", yh - 0.06 * L)])
        self.trunk()
        self.limbs()
        self.tail()

    # -- helpers ------------------------------------------------------------------------------------------------------
    def add(self, g, c, w=None, **k):
        k.setdefault("shade", self.o["shade"])
        return self.b.add(g, c, w or self.wb, **k)

    def at(self, bone, g):
        """Geometry written around the start of a bone."""
        return g.move(*self.bones[bone][0])

    def glow(self, usual, burning):
        return burning if self.true else usual

    # -- body ---------------------------------------------------------------------------------------------------------
    def trunk(self):
        o, L = self.o, self.o["L"]
        c, w, r = o["chest"], o["waist"], o["rump"]
        cz, hz = self.cz, self.rz
        mid = (cz + hz) / 2 + o["back"]
        rows = [  # y, z, half width, half height
            (-0.50 * L, cz + c[1] * 0.18, c[0] * 0.42, c[1] * 0.46), (-0.45 * L, cz + c[1] * 0.10, c[0] * 0.76, c[1] * 0.78), (-0.34 * L, cz, c[0], c[1]),
            (-0.18 * L, lerp(cz, mid, 0.5) - o["belly"] * 0.6, lerp(c[0], w[0], 0.25), lerp(c[1], w[1], 0.25) + o["belly"] * 0.6),
            (0.02 * L, mid - o["belly"], w[0], w[1] + o["belly"]), (0.18 * L, lerp(mid, hz, 0.6) - o["belly"] * 0.4, lerp(w[0], r[0], 0.55), lerp(w[1], r[1], 0.55) + o["belly"] * 0.4),
            (0.34 * L, hz, r[0], r[1]), (0.45 * L, hz + r[1] * 0.05, r[0] * 0.76, r[1] * 0.80), (0.505 * L, hz + r[1] * 0.12, r[0] * 0.36, r[1] * 0.42)]
        self.rows = rows
        g = sweep([(0, y, z) for y, z, _, _ in rows], [(a, h) for _, _, a, h in rows], sec=section(12, 2.15), up=(0, 0, 1))

        def low(q):
            p = sum((g.v[i] for i in q), V()) / len(q)
            y, z, a, h = self.ring(p.y)
            return "under" if p.z < z - h * 0.52 else "saddle" if p.z > z + h * 0.62 else ""
        g.tag = [low(q) for q in g.f]
        d = o["shade"]
        self.body = self.add(g, {"": o["coat"], "under": o["under"], "saddle": o.get("saddle") or o["coat"]}, name="body", angle=60, shade={"": d, "under": d - 0.02, "saddle": d + 0.04},
                             grad=("z", -0.10, 0.12))
        # neck
        n0, h0 = self.n0, self.h0
        r0, r1 = o["neck"][2:]
        back = n0 + V((0, c[1] * 0.75, -c[1] * 0.45))
        m = n0.lerp(h0, 0.5) + V((0, 0, 0.02 * L))
        wn = limb([tuple(back), tuple(n0), tuple(h0 + (h0 - n0) * 0.3)], ["Chest", "Neck"], 0.08)
        self.add(sweep([back, n0, m, h0 + (h0 - n0) * 0.10], [(r0 * 1.12, r0 * 1.25), (r0, r0 * 1.12), (lerp(r0, r1, .55), lerp(r0, r1, .55) * 1.08), (r1, r1)], n=10, up=(0, 0, 1)), o["coat"], wn,
                 name="neck", angle=60, grad=("z", -0.06, 0.10))
        self.wn = wn
        if o["cord"]:
            self.cord()

    def ring(self, y):
        """Height, half width and half height of the trunk at y."""
        rows = self.rows
        for a, b in zip(rows, rows[1:]):
            if y <= b[0]:
                t = max(0.0, (y - a[0]) / (b[0] - a[0]))
                return (y, *(lerp(p, q, t) for p, q in zip(a[1:], b[1:])))
        return rows[-1]

    def skin(self, y, a, up=0.0):
        """Point on the trunk at y; a = 0 on the back, 1 at the flank, 2 under the belly (either side by sign); and the direction away from it."""
        _, z, w, h = self.ring(y)
        t = a * math.pi / 2
        n = V((S(t) / max(w, 1e-3), 0, C(t) / max(h, 1e-3))).normalized()
        return V((w * S(t), y, z + h * C(t))) + n * up, n

    def cord(self):
        """The sign of his pack: woven grass round the neck, a tooth and a feather."""
        n0, h0 = self.n0, self.h0
        p = n0.lerp(h0, 0.36)
        d = (h0 - n0).normalized()
        r = lerp(*self.o["neck"][2:], 0.30) * 1.12
        k = min(1.5, max(0.55, r / 0.10))
        m = kit.frame(p, d, (1, 0, 0))
        ring = [m @ V((r * S(TAU * i / 14), r * 1.06 * C(TAU * i / 14), 0)) for i in range(14)]
        self.add(sweep(ring, 0.012 * min(k, 1.15), n=5, closed=True, up=tuple(d)), self.glow("straw", "e_gold"), "Neck", name="cord", angle=60, shade=0.45)
        low = min(ring, key=lambda q: q.z)
        self.add(sweep([low + V((0, -0.004, 0.0)), low + V((0, -0.022 * k, -0.045 * k)), low + V((0, -0.012 * k, -0.095 * k))], [(0.013 * k, 0.013 * k), (0.013 * k, 0.012 * k), (0.002, 0.002)], n=5), "bone",
                 "Neck", name="cord", angle=40, shade=0.6)
        for s, c in ((1, "cloth_orange"), (-1, "cloth_teal")):
            q = low + V((s * 0.035 * k, 0.004, 0.004 * k))
            self.add(sweep([q, q + V((s * 0.014 * k, -0.012 * k, -0.045 * k)), q + V((s * 0.016 * k, -0.004, -0.100 * k))], [(0.004, 0.004), (0.004 * k, 0.017 * k), (0.001, 0.002)], sec=DIAMOND, up=(1, 0, 0)), c, "Neck",
                     name="cord", angle=20, shade=0.5)

    # -- legs -----------------------------------------------------------------------------------------------------------
    def limbs(self):
        o = self.o
        r0, r1, r2 = o["leg"]
        J = lambda n: V(self.bones[n][0])  # noqa: E731
        coat, sock = o["coat"], o["sock"] or o["coat"]
        for front in (True, False):
            U, W, F = ("LeftUpperArm", "LeftLowerArm", "LeftHand") if front else ("LeftUpperLeg", "LeftLowerLeg", "LeftFoot")
            a, e, w = J(U), J(W), J(F)
            t = V(self.legs["fL" if front else "hL"][4])
            wf = limb([a, e, w, t], [U, W, F], 0.06)
            h = self.sz if front else self.hz
            k = 1.0 if front else 1.18 * o["hind"]
            up = a + V((-r0 * 0.55, 0.0, h * 0.10))
            g = sweep([up, a + V((r0 * 0.10, 0, -h * 0.02)), a.lerp(e, .55), e, e.lerp(w, .45), e.lerp(w, .90), w.lerp(t, .30), w.lerp(t, .82) + V((0, r2 * .2, 0))],
                      [(r0 * 0.70, r0 * 1.25 * k), (r0 * 0.98, r0 * 1.62 * k), (r0 * 0.86, r0 * 1.22 * k), (r1, r1 * 1.18), (lerp(r1, r2, .5), lerp(r1, r2, .4) * 1.05), (r2 * 1.04, r2 * 1.20), (r2 * 0.96, r2 * 1.05), (r2 * 0.96, r2)], n=8,
                      up=(0, 1, 0))
            g.tag = ["low" if sum(g.v[i].z for i in q) / len(q) < h * 0.46 else "" for q in g.f]
            self.add(g, {"": coat, "low": sock}, wf, mirror=True, name="limb", angle=60, grad=("z", -0.12, 0.08))
            getattr(self, "foot_" + o["foot"])(t, r2 * o["fs"], F, w)

    def foot_paw(self, t, r, bone, w):
        o = self.o
        c = o["sock"] or o["coat"]
        self.add(loft([(0.0, r * 1.15, -r * 2.1, r * 1.0), (r * 0.8, r * 1.32, -r * 2.2, r * 1.15), (r * 1.7, r * 1.10, -r * 1.3, r * 1.1), (min(max(w.z * 0.7, r * 1.9), r * 2.7), r * 0.85, -r * 0.75, r * 0.95)], n=10).move(t.x, t.y, 0), c, bone,
                 mirror=True, name="limb", angle=60, shade=o["shade"] - 0.02)
        for i in (-1, 0, 1):
            self.add(ball(r * 0.46, r * 0.72, r * 0.52, 6, 5).move(t.x + i * r * 0.78, t.y - r * (1.95 if i else 2.25), r * 0.52), c, bone, mirror=True, name="limb", angle=70, shade=o["shade"] + 0.04)
            if o["claw"]:
                y = t.y - r * (2.5 if i else 2.8)
                self.add(sweep([(t.x + i * r * 0.80, y, r * 0.62), (t.x + i * r * 0.86, y - r * 0.75, r * 0.10)], [(r * 0.20, r * 0.24), (0.001, 0.001)], n=4), o["claw"], bone, mirror=True, name="limb", angle=30, shade=0.6)

    def foot_claw(self, t, r, bone, w):
        o = self.o
        self.foot_paw(t, r, bone, w)
        for i in (-1, 0, 1):
            y = t.y - r * 2.4
            self.add(sweep([(t.x + i * r * 0.9, y, r * 0.8), (t.x + i * r * 1.1, y - r * 1.5, r * 0.95), (t.x + i * r * 1.2, y - r * 2.6, r * 0.15)], [(r * 0.34, r * 0.40), (r * 0.26, r * 0.30), (0.001, 0.001)], n=5), o["claw"] or "horn",
                     bone, mirror=True, name="limb", angle=30, shade=0.6)

    def foot_hoof(self, t, r, bone, w):
        o = self.o
        self.add(sweep([(t.x, t.y + r * 0.2, r * 2.6), (t.x, t.y - r * 0.2, r * 1.6)], [(r * 0.98, r * 1.0), (r * 1.25, r * 1.35)], n=8, up=(0, 1, 0)), o["sock"] or o["coat"], bone, mirror=True, name="limb", angle=60)
        for s in (1, -1):  # cloven
            self.add(loft([(0.0, r * 0.68, -r * 1.75, r * 1.0), (r * 1.5, r * 0.56, -r * 1.05, r * 1.05), (r * 1.9, r * 0.36, -r * 0.6, r * 0.8)], n=6, p=2.6).move(t.x + s * r * 0.64, t.y, 0), o["toe"], bone, mirror=True,
                     name="limb", angle=35, shade=0.5)

    def foot_pad(self, t, r, bone, w):
        o = self.o
        self.add(loft([(0.0, r * 1.28, -r * 1.45, r * 1.2), (r * 0.6, r * 1.34, -r * 1.5, r * 1.25), (r * 1.6, r * 1.05, -r * 1.1, r * 1.05)], n=10).move(t.x, t.y, 0), o["sock"] or o["coat"], bone, mirror=True, name="limb",
                 angle=50)
        for i in (-1, 0, 1):
            self.add(ball(r * 0.36, r * 0.24, r * 0.34, 6, 5).move(t.x + i * r * 0.72, t.y - r * (1.28 if i else 1.46), r * 0.40), o["claw"] or "horn", bone, mirror=True, name="limb", angle=50, shade=0.6)

    # -- tail -------------------------------------------------------------------------------------------------------------
    def tail(self):
        o, t0, L = self.o, self.t0, self.o["tl"]
        kind, c = o["tail"], o["tc"] or o["coat"]
        wt = limb([tuple(t0), tuple(t0 + V((0, L * 0.5, -L * 0.05))), tuple(t0 + V((0, L, -L * 0.05)))], ["Tail1", "Tail2"], 0.06)
        k = o["rump"][0] / 0.13
        base = t0 + V((0, -0.05, -0.01))
        if kind == "brush":
            self.add(sweep([base, t0 + V((0, L * .3, -L * .10)), t0 + V((0, L * .65, -L * .05)), t0 + V((0, L, L * .10))], [(0.030 * k, 0.034 * k), (0.056 * k, 0.062 * k), (0.066 * k, 0.074 * k), (0.004, 0.004)], n=8, sub=1), c, wt,
                     name="tail", angle=55)
            self.add(sweep([t0 + V((0, L * .70, -L * .03)), t0 + V((0, L * .85, L * .03)), t0 + V((0, L * 1.05, L * .13))], [(0.067 * k, 0.074 * k), (0.052 * k, 0.057 * k), (0.002, 0.002)], n=8), o.get("tip") or o["under"], "Tail2",
                     name="tail", angle=55)
        elif kind == "tuft":
            self.add(sweep([base, t0 + V((0, L * .35, -L * .05)), t0 + V((0, L * .7, -L * .12)), t0 + V((0, L * .95, -L * .10))], [(0.030 * k, 0.030 * k), (0.018 * k, 0.018 * k), (0.013 * k, 0.013 * k), (0.012 * k, 0.012 * k)], n=6,
                           sub=1), c, wt, name="tail", angle=60)
            self.add(sweep([t0 + V((0, L * .86, -L * .12)), t0 + V((0, L * 1.02, -L * .10)), t0 + V((0, L * 1.25, L * .02))], [(0.012 * k, 0.012 * k), (0.040 * k, 0.044 * k), (0.002, 0.002)], n=6), self.glow(o.get("tip") or o["dark"], "e_fire"),
                     "Tail2", name="tail", angle=40)
        elif kind == "long":
            self.add(sweep([base, t0 + V((0, L * .3, -L * .10)), t0 + V((0, L * .7, -L * .08)), t0 + V((0, L, L * .08))], [(0.036 * k, 0.040 * k), (0.030 * k, 0.032 * k), (0.026 * k, 0.027 * k), (0.012 * k, 0.012 * k)], n=7, sub=2), c, wt,
                     name="tail", angle=60)
        elif kind == "broad":
            self.add(sweep([base, t0 + V((0, L * .4, -L * .10)), t0 + V((0, L * .8, -L * .14)), t0 + V((0, L, -L * .14))], [(0.062 * k, 0.050 * k), (0.056 * k, 0.034 * k), (0.034 * k, 0.018 * k), (0.004, 0.004)], n=8, sub=1), c, wt,
                     name="tail", angle=60)
        elif kind == "stub":
            self.add(sweep([base, t0 + V((0, 0.03 * k, 0.02 * k)), t0 + V((0, 0.085 * k, 0.055 * k))], [(0.034 * k, 0.034 * k), (0.040 * k, 0.040 * k), (0.004, 0.004)], n=7), {"": o.get("tip") or c}, "Tail1", name="tail", angle=50)
        elif kind == "horse":
            for i in range(5):
                x = (i - 2) * 0.016 * k
                self.add(sweep([base + V((x * .4, 0, 0)), t0 + V((x, L * .35, L * .05)), t0 + V((x * 1.8, L * .72, -L * .22)), t0 + V((x * 2.4, L * (0.95 + 0.05 * (i % 2)), -L * .75))],
                               [(0.018 * k, 0.020 * k), (0.026 * k, 0.032 * k), (0.024 * k, 0.030 * k), (0.002, 0.002)], sec=DIAMOND, sub=1), c, wt, name="tail", angle=35, shade=o["shade"] + 0.05 * (i % 2))

    # -- coats ----------------------------------------------------------------------------------------------------------
    def tufts(self, rows, color, size=(0.045, 0.018), weight=None, shade=0.45, lift=0.5, name="mane"):
        """Shaggy hair in overlapping rows round the trunk: rows = [(y, from, to, length, count)], angles as in skin()."""
        for r, (y, a0, a1, ln, n) in enumerate(rows):
            for i in range(n):
                a = lerp(a0, a1, (i + 0.5 * (r % 2)) / max(1, n - 0.5))
                p, nn = self.skin(y, a, -0.012)
                d = (V((0, 1, -0.25)) + nn * lift).normalized()
                j = ln * self.rng.uniform(0.85, 1.15)
                self.add(sweep([p, p + d * j * .5 + nn * 0.01, p + d * j - V((0, 0, j * .15))], [(size[0], size[1]), (size[0] * .85, size[1]), (0.002, 0.002)], sec=DIAMOND, up=tuple(nn)), color, weight or self.wb, name=name, angle=25,
                         shade=shade + 0.08 * nn.z + self.rng.uniform(-.04, .04))

    def ruff(self, rows, color, size=(0.045, 0.018), shade=0.45, spread=0.55, flat=0.0):
        """The same round the neck: rows = [(t along the neck, radius, length, count)]."""
        n0, h0 = self.n0, self.h0
        d = (h0 - n0).normalized()
        m = kit.frame((0, 0, 0), d, (1, 0, 0)).to_3x3()
        for r, (t, rad, ln, n) in enumerate(rows):
            for i in range(n):
                a = TAU * (i + 0.5 * (r % 2)) / n
                o = m @ V((S(a), C(a), 0))
                p = n0.lerp(h0, t) + o * rad
                q = (o * spread - d).normalized()
                j = ln * self.rng.uniform(0.88, 1.12) * (1 - flat * max(0, -o.z))
                self.add(sweep([p, p + q * j * .5 + o * 0.012, p + q * j], [(size[0], size[1]), (size[0] * .9, size[1]), (0.002, 0.002)], sec=DIAMOND, up=tuple(o)), color, self.wn if t < 0.3 else "Neck", name="mane", angle=25,
                         shade=shade + 0.09 * o.z + self.rng.uniform(-.04, .04))

    def crest(self, y0, y1, n, ln, color, size=(0.02, 0.014), lean=0.7, shade=0.5, tip=None):
        """Bristles or spines along the back."""
        for i in range(n):
            t = i / max(1, n - 1)
            y = lerp(y0, y1, t)
            p, _ = self.skin(y, 0, -0.01)
            j = ln * (0.65 + 0.35 * S(math.pi * min(1, t * 1.1 + 0.12)))
            d = V((0, lean, 1)).normalized()
            q = p + d * j
            m = p.lerp(q, 0.55)
            if tip:
                self.add(sweep([p, m], [size, (size[0] * .7, size[1] * .7)], sec=DIAMOND, up=(1, 0, 0)), color, name="crest", angle=20, shade=shade)
                self.add(sweep([m, q], [(size[0] * .7, size[1] * .7), (0.001, 0.001)], sec=DIAMOND, up=(1, 0, 0)), tip, name="crest", angle=20, shade=0.55)
            else:
                self.add(sweep([p, m, q], [size, (size[0] * .8, size[1] * .8), (0.001, 0.001)], sec=DIAMOND, up=(1, 0, 0)), color, name="crest", angle=20, shade=shade + self.rng.uniform(-.05, .05))

    def mark(self, y, a0, a1, w, color, lean=0.0, n=5, shade=0.5):
        """A stripe of paint or coat round one flank, both sides: from angle a0 to a1 at y."""
        for s in (1, -1):
            pts = []
            for i in range(n + 1):
                t = i / n
                k = w * (0.25 + 0.75 * S(math.pi * lerp(0.12, 0.92, t)))
                yy = y + lean * t
                p, q = self.skin(yy - k, lerp(a0, a1, t) * s, 0.004)[0], self.skin(yy + k, lerp(a0, a1, t) * s, 0.004)[0]
                pts += [p, q]
            f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
            nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if nrm.dot(V((pts[2].x, 0, pts[2].z - self.ring(y)[1]))) < 0:
                f = [tuple(reversed(q)) for q in f]
            self.add(Geo(pts, f), color, name="mark", angle=180, shade=shade, ao=0.0, occlude=False)

    def paint(self, colors=("cloth_cream", "cloth_orange")):
        """War paint of his pack on shoulder and haunch; it burns in the true form."""
        a, b = ("e_gold", "e_fire") if self.true else colors
        y = self.yf
        for i, c in enumerate((a, b, a)):
            self.mark(y + 0.02 + i * self.o["L"] * 0.055, 0.35, 1.15, self.o["L"] * 0.013, c, lean=0.03, shade=0.55)

    # -- heads ----------------------------------------------------------------------------------------------------------
    def head(self, ln=0.24, w=0.085, h=0.085, snout=(0.040, 0.036), drop=0.05, brow=0.5, color=None, muzzle=None, jaw=None, nose="black", eye=("e_gold", 0.016), ex=0.72, ey=0.34, ez=0.30, teeth=0, ears="point", ear=(0.05, 0.10),
             earc=None, tilt=0, ew=0.5):
        """Skull, snout, lower jaw, eyes and ears around the Head bone. ln = from the neck to the nose, snout = half width and height at the nose."""
        o, H = self.o, V(self.h0)
        c = color or o["coat"]
        mz = muzzle or c
        T = kit.frame((0, 0, 0), (0, 0, 1)) if not tilt else None

        def put(g, col, bone=None, **k):
            bone = self.hb if bone in (None, "Head") else self.jb if bone == "Jaw" else bone
            if tilt:
                g = g.rot("X", tilt)
            k.setdefault("name", "head")
            return self.add(g.move(*H), col, bone, **k)
        self.put = put
        P = [(0, 0.045, 0.0), (0, -0.02, h * .16), (0, -ln * .30, h * .10), (0, -ln * .52, -drop * .42), (0, -ln * .80, -drop * .80), (0, -ln, -drop)]
        sw, shh = snout
        R = [(w * .72, h * .74), (w, h), (w * .94, h * .90), (lerp(w, sw, .62), lerp(h, shh, .62)), (sw * 1.06, shh * 1.05), (sw * .70, shh * .66)]
        g = sweep(P, R, sec=section(10, 2.3), up=(0, 0, 1), dome=0.02)
        g.tag = ["mz" if sum(g.v[i].y for i in q) / len(q) < -ln * .55 else "" for q in g.f]
        self.skull = put(g, {"": c, "mz": mz}, angle=60, grad=("z", -0.08, 0.10))
        self.hd = dict(ln=ln, w=w, h=h, sw=sw, shh=shh, drop=drop)
        # lower jaw
        jz = -drop - shh * .72
        put(sweep([(0, -0.01, -h * .52), (0, -ln * .40, -h * .62 - drop * .25), (0, -ln * .74, jz - shh * .10), (0, -ln * .95, jz)], [(w * .62, h * .30), (lerp(w, sw, .55) * .9, h * .26), (sw * .86, shh * .42), (sw * .50, shh * .22)],
                  sec=section(8, 2.6), up=(0, 0, 1)), jaw or o["under"], "Jaw", angle=55, shade=o["shade"] - 0.05)
        # nose
        if nose:
            put(hull([(x * sw * .62, y, z) for x in (1, -1) for y, z in ((-ln * .93, -drop + shh * .75), (-ln * 1.03, -drop + shh * .55), (-ln * 1.035, -drop + shh * .05), (-ln * .96, -drop + shh * .1))], 0.0), nose, angle=50, shade=0.42)
        # eyes: a dark almond with a coloured iris that looks forward and to the side
        ec, er = eye
        if ec:
            for s in (1, -1):
                p = V((s * w * ex * 1.10, -ln * ey, h * ez))
                d = V((s * 0.82, -0.52, 0.22)).normalized()
                m = kit.frame(p, d, (0, -1, 0.1 + brow * .4))
                put(ball(er * 1.55, er * 1.12, er * .62, 8, 5).xf(m), "black", angle=60, shade=0.35, ao=0)
                put(ball(er * .92, er * .92, er * .60, 8, 5).move(0, 0, er * .22).xf(m), self.glow(ec, "e_fire"), angle=60, shade=0.62, ao=0)
                put(ball(er * .42, er * .62, er * .30, 6, 4).move(0, 0, er * .66).xf(m), "black", angle=60, shade=0.2, ao=0)
                put(ball(er * .22, er * .22, er * .2, 5, 4).move(er * .3, er * .42, er * .80).xf(m), "e_white", angle=60, shade=0.9, ao=0)
                if brow > 0:  # lid that gives the look its mood
                    q = p + V((s * er * .30, er * 0.1, er * (1.05)))
                    put(sweep([q + V((-s * er * .5, -er * 2.0, -er * .75 * brow)), q + V((s * er * .2, 0, er * .1)), q + V((s * er * .1, er * 2.1, er * .2))], [(er * .35, er * .28), (er * .75, er * .42), (er * .3, er * .24)], sec=section(6), up=(0, 0, 1)), c,
                        angle=50, shade=o["shade"] - 0.02)
        # teeth of the upper jaw
        for i in range(teeth):
            t = i / max(1, teeth - 1)
            y = lerp(-ln * .93, -ln * .60, t)
            x = lerp(sw * .62, lerp(w, sw, .7) * .82, t)
            L = shh * (0.95 if i in (0, 1) else 0.6) * (1.15 if i == 1 else 1)
            z = lerp(-drop - shh * .55, -drop * .62 - lerp(h, shh, .75) * .62, t)
            for s in (1, -1):
                put(sweep([(s * x, y, z), (s * x * 1.03, y - 0.003, z - L)], [(shh * .20, shh * .24), (0.001, 0.001)], n=4), "hair_white", angle=25, shade=0.7)
        ew0, eh = ear
        for s in (1, -1):
            self.ear(ears, s, w, h, ln, ew0, eh, earc or c, ew)
        return put

    def ear(self, kind, s, w, h, ln, a, b, c, lay):
        if kind is None:
            return
        put = self.put
        if kind == "point":
            p = V((s * w * .62, 0.0, h * .80))
            d = V((s * lay, 0.12, 1)).normalized()
        elif kind == "side":      # cattle, deer: stick out sideways
            p = V((s * w * .80, 0.005, h * .48))
            d = V((s, 0.16, 0.12 + lay * .3)).normalized()
        elif kind == "round":
            p = V((s * w * .70, 0.0, h * .72))
            r = a
            m = kit.frame(p + V((s * r * .25, 0, r * .35)), (s * .25, -1, .15), (1, 0, 0))
            put(ball(r, r, r * .42, 9, 6).xf(m), c, angle=60)
            put(ball(r * .62, r * .62, r * .30, 8, 5).move(0, 0, r * .26).xf(m), "flesh", angle=60, shade=0.32)
            return
        elif kind == "flop":
            p = V((s * w * .75, 0.0, h * .62))
            d = V((s, -0.12, -0.55)).normalized()
        elif kind == "hare":
            p = V((s * w * .38, 0.02, h * .85))
            d = V((s * .22, 0.42, 1)).normalized()
        f = V((0, -1, 0)) if kind in ("point", "hare") else V((0, -0.8, 0.35)) if kind == "side" else V((s * .5, -0.6, 0.6))
        side = d.cross(f).normalized()
        fr = side.cross(d).normalized()

        def shape(u, v, k=1.0, off=0.0):
            x = 2 * u - 1
            wd = a * k * (S(math.pi * lerp(0.26, 1.0, v)) ** 0.8 if kind != "hare" else S(math.pi * lerp(0.18, 1.0, v)) ** .55)
            return p + d * (b * v * k + b * (1 - k) * .28) + side * (x * wd) + fr * (off - a * .55 * (1 - x * x) * (1 - .4 * v))
        put(patch(lambda u, v: shape(u, v), 4, 4, a * .16, 0, out=tuple(-fr)), {"": c, "side": c, "back": c}, angle=50, shade=self.o["shade"] + 0.03)
        put(patch(lambda u, v: shape(u, v, .72, a * .20), 4, 3, a * .05, 0, out=tuple(fr), back=False), "flesh", angle=60, shade=0.36, ao=0.4)

    def horn(self, pts, r, color="horn", sides=6, tip=None, rings=0, sub=1, bone="Head", shade=0.5):
        """A pair of horns or tusks: points around the Head bone, r = thickness at the root."""
        put = self.put
        n = len(pts)
        rad = [r * (1 - i / (n - 1)) ** 0.75 + 0.0015 for i in range(n)]
        for s in (1, -1):
            q = [(s * x, y, z) for x, y, z in pts]
            if tip:
                k = max(2, n - 1)
                put(sweep(q[:k], rad[:k], n=sides, sub=sub), color, bone, angle=45, shade=shade, name="horn")
                put(sweep(q[k - 1:], rad[k - 1:], n=sides, sub=sub), tip, bone, angle=45, shade=0.6, name="horn")
            else:
                put(sweep(q, rad, n=sides, sub=sub), color, bone, angle=45, shade=shade, name="horn", grad=("z", -0.05, 0.10))
            for i in range(rings):
                t = (i + 0.6) / (rings + 1) * (n - 1) * .8
                j = int(t)
                a, b = V(q[j]), V(q[j + 1])
                c0 = a.lerp(b, t - j)
                rr = lerp(rad[j], rad[j + 1], t - j)
                put(lathe([(rr * .9, -rr * .22), (rr * 1.18, 0), (rr * .9, rr * .22)], 7).xf(kit.frame(c0, b - a)), color, bone, angle=40, shade=shade - 0.12, name="horn")

    def tusk(self, pts, r, color="bone"):
        self.horn(pts, r, color, 5, bone="Head", shade=0.6)



def stitch_dome(rx, ry, z0, h, n=16, m=5):
    """Low dome with an oval foot."""
    rings = []
    for i in range(m):
        a = i / m * math.pi / 2
        rings.append([V((rx * C(a) * S(TAU * j / n), -ry * C(a) * C(TAU * j / n), z0 + h * S(a))) for j in range(n)])
    return kit.stitch(rings, dome=0.03)
