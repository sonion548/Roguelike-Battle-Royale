"""Golem: a collapsed gatehouse that learned to walk. Boulders and carved masonry held together by amber rune light,
overgrown with moss; one forearm is a fluted column, a sapling grows out of the shoulder. It dies by falling apart."""
import math
import random

import clips as K
from beast import *  # noqa: F401,F403
from humanoid import Body, Human
from kit import Builder, ball, box, hull, lathe, patch, prism, rock, sweep

CELL = (4.6, 3.7)
SHADING = dict(ao=0.50, up=0.16)
GLOW = "e_gold"


def moss(b, c, r, bone, seed, n=9, up=(0, 0, 1), drip=0.35):
    """A cushion of moss draped over a boulder: lumpy cap with hanging lobes."""
    q = random.Random(seed)
    m = kit.frame(c, up).to_3x3()
    ph = q.uniform(0, 6)

    def f(u, v):
        a = TAU * u
        lobe = 1 + drip * (0.5 + 0.5 * S(a * 4 + ph)) * v ** 2 + 0.10 * S(a * 7 + ph * 2) * v
        e = v * 1.05 * lobe
        k = 1 + 0.045 * S(a * 5 + v * 7 + ph)
        return V(c) + m @ V((r[0] * k * S(e) * S(a), r[1] * k * S(e) * C(a), r[2] * k * C(e)))
    rings = [[f(i / n, j / 4) for i in range(n)] for j in (4, 3, 2, 1)] + [[f(i / n, 0.06) for i in range(n)]]
    b.add(kit.stitch(rings, cap0=False).outward(), "moss", bone, name="moss", angle=50, shade=0.46, grad=("z", -0.16, 0.14))


def build():
    # authored about half size: 1.5 units tall, exported at 3 m
    B = Body(hip=0.54, hip_w=0.160, knee=0.300, spine=0.66, chest=0.80, neck=1.12, head=1.14, top=1.42, sh_w=0.400, sh_z=1.06, upper=0.300, fore=0.320, hand=2.0, foot=1.75, stance=0.060,
             cloth=[(0.02, 0.270, 1.12), (0.02, 0.330, 0.92), (0.02, 0.340, 0.72), (0.02, 0.345, 0.50)])
    b = Builder("golem")
    P = lambda n: V(B[n])

    def stone(seed, c, r, bone, col="stone", n=15, bevel=0.022, shade=0.50, rot=(0, 0, 0), mirror=False, jit=0.14, **k):
        g = rock(seed, *r, n=n, bevel=bevel, jitter=jit)
        for ax, d in zip("XYZ", rot):
            if d:
                g = g.rot(ax, d)
        return b.add(g.move(*c), col, bone, name="stone", angle=18, shade=shade, grad=("z", -0.12, 0.10), mirror=mirror, **k)
    # ---- dark rubble and rune light that fills the gaps ----------------------
    b.add(sweep([(0, 0, 0.50), (0, 0.01, 0.64), (0, 0.0, 0.80), (0, 0, 0.98)], [(0.15, 0.11), (0.115, 0.095), (0.150, 0.130), (0.22, 0.16)], n=8, up=(0, 1, 0)), GLOW, B.w_torso, name="core", angle=50, shade=0.22,
          grad=("z", -0.1, 0.1), ao=0.6)
    # ---- torso ---------------------------------------------------------------
    stone(3, (0, 0.0, 0.525), (0.235, 0.175, 0.105), "Hips", n=16)
    stone(8, (0, -0.105, 0.665), (0.150, 0.075, 0.070), "Spine", "stone_dark", n=12, rot=(8, 0, 6))
    for s in (1, -1):
        stone(30 + 3 * s, (s * 0.150, 0.045, 0.675), (0.085, 0.110, 0.070), "Spine", "stone_dark", n=12)
    chest = stone(5, (0, 0.010, 0.965), (0.385, 0.265, 0.220), "Chest", n=22, bevel=0.030, jit=0.10)
    # carved breast slab with a sun rune: the keystone of the old gate
    slab = prism([(-0.185, 0.115), (-0.135, -0.120), (0, -0.175), (0.135, -0.120), (0.185, 0.115), (0.090, 0.160), (-0.090, 0.160)], 0.085, 0.020)
    sl = b.add(slab.rot("X", -6).move(0, -0.245, 0.960), {"": "stone_warm", "edge": "stone_warm", "side": "stone_warm"}, "Chest", name="slab", angle=20, shade=0.45, grad=("z", -0.12, 0.12))
    o = (0, -1.2, 0.965)
    n = 12
    ring = [(0.092 * S(TAU * i / n), 0.092 * C(TAU * i / n)) for i in range(n)] + [(0.070 * S(TAU * i / n), 0.070 * C(TAU * i / n)) for i in range(n)]
    b.decal([sl], ring, GLOW, faces=[(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], origin=o, eps=0.006, shade=0.62)
    b.decal([sl], [(0, 0.052), (0.022, 0.012), (0.046, -0.026), (0, -0.020), (-0.046, -0.026), (-0.022, 0.012)], GLOW, origin=o, eps=0.006, shade=0.70, spread=(1.0,))
    for a in (45, 135, 225, 315):
        t = math.radians(a)
        c, d, e = V((S(t), C(t), 0)), V((C(t), -S(t), 0)), 0.010
        b.decal([sl], [tuple((c * 0.104 + d * e)[:2]), tuple((c * 0.138 + d * e * .4)[:2]), tuple((c * 0.138 - d * e * .4)[:2]), tuple((c * 0.104 - d * e)[:2])], GLOW, faces=[(0, 1, 2, 3)], origin=o, eps=0.006, shade=0.60)
    # ---- shoulders -------------------------------------------------------------
    pl = {"LeftShoulder": .5, "LeftUpperArm": .5}
    stone(11, (0.430, 0.0, 1.135), (0.205, 0.200, 0.165), "LeftShoulder", n=18, bevel=0.026)
    stone(17, (-0.440, 0.0, 1.150), (0.235, 0.225, 0.190), "RightShoulder", n=19, bevel=0.028)
    # ruin fragment on the left shoulder: merlon stones
    for i, (x, z, w) in enumerate(((0.345, 1.300, 0.062), (0.475, 1.305, 0.058))):
        b.add(box(w * 1.7, 0.150, 0.125, 0.018).rot("Y", 8 + 8 * i).move(x, 0.0, z), {"": "stone_warm", "edge": "stone_warm"}, "LeftShoulder", name="ruin", angle=20, shade=0.50, grad=("z", -0.12, 0.10))
    b.add(box(0.285, 0.185, 0.050, 0.012).rot("Y", 11).move(0.415, 0.0, 1.245), {"": "stone_warm", "edge": "stone_warm"}, "LeftShoulder", name="ruin", angle=20, shade=0.42)
    moss(b, (-0.445, 0.010, 1.165), (0.245, 0.235, 0.205), "RightShoulder", 4, n=11)
    moss(b, (0.10, 0.075, 1.035), (0.300, 0.235, 0.175), "Chest", 9, n=11)
    moss(b, (0.520, 0.050, 1.170), (0.130, 0.170, 0.150), "LeftShoulder", 2, n=8, up=(0.5, 0.2, 1))
    sapling(b)
    head(b, B, stone)
    arms(b, B, stone)
    legs(b, B, stone)
    # hanging moss down the back on the cloth chain
    q = random.Random(5)
    cp = [V(p) for p in B.cloth_pts]
    for i, (x, L, w) in enumerate(((-0.20, 0.72, 0.075), (-0.08, 0.95, 0.090), (0.05, 0.80, 0.085), (0.17, 1.0, 0.080), (0.27, 0.62, 0.065))):
        def strand(u, v, x=x, L=L, w=w, i=i):
            t = v * L * 3
            k = min(2, int(t))
            p = cp[k].lerp(cp[k + 1], t - k)
            a = 2 * u - 1
            ww = w * (1.0 - 0.75 * v ** 2) * (1 + 0.18 * S(v * 9 + i))
            return p + V((x + a * ww, 0.020 * S(i * 2 + v * 5) - 0.018 * a * a, 0))
        b.add(patch(strand, 2, 5, 0.016, 0, out=(0, 1, 0)), "moss" if i % 2 else "leaf_dark", B.w_cloth(blend=0.06), name="drape", angle=60, shade=0.36 + 0.05 * (i % 2), grad=("z", -0.14, 0.10))
    skel = Rubble(B, cloth=dict(stiff=9, grav=17, damp=5, back=-0.32, top=0.0, ground=0.05))
    skel.scale = 2.0
    return b, skel, clips()


def head(b, B, stone):
    H = V((0, -0.215, 1.150))
    # sunk between the shoulders and thrust forward: blunt block, brow lintel, heavy jaw
    b.add(box(0.225, 0.200, 0.190, 0.030, taper=(0.86, 0.88)).move(0, -0.015, 0.040).move(*H), {"": "stone", "edge": "stone"}, "Head", name="head", angle=20, shade=0.44, grad=("z", -0.1, 0.12))
    b.add(box(0.275, 0.120, 0.070, 0.018, taper=(0.92, 0.9)).rot("X", 10).move(0, -0.095, 0.108).move(*H), {"": "stone_warm", "edge": "stone_warm"}, "Head", name="head", angle=20, shade=0.52)
    b.add(prism([(-0.032, 0.055), (-0.040, -0.045), (0, -0.062), (0.040, -0.045), (0.032, 0.055)], 0.060, 0.012).move(0, -0.128, 0.035).move(*H), {"": "stone_warm"}, "Head", name="head", angle=20, shade=0.45)
    for s in (1, -1):
        b.add(prism([(-0.036, -0.016), (0.030, -0.020), (0.040, 0.006), (-0.030, 0.020)][::1], 0.020, 0.0).scale(s, 1, 1).outward().rot("Z", 6 * s).move(s * 0.068, -0.112, 0.058).move(*H), GLOW, "Head", name="eye", angle=0, shade=0.72,
              ao=0)
        b.add(box(0.072, 0.080, 0.075, 0.014).move(s * 0.092, -0.070, -0.008).move(*H), {"": "stone", "edge": "stone"}, "Head", name="head", angle=20, shade=0.45)
    b.add(box(0.215, 0.165, 0.085, 0.022, taper=(1.08, 1.05)).move(0, -0.062, -0.082).move(*H), {"": "stone_dark", "edge": "stone_dark"}, "Head", name="head", angle=20, shade=0.55)
    for x in (-0.060, 0.0, 0.060):  # teeth: three upright blocks
        b.add(box(0.040, 0.034, 0.045, 0.006).move(x, -0.140, -0.032).move(*H), "stone_pale", "Head", name="head", angle=20, shade=0.42)
    moss(b, H + V((0.012, 0.000, 0.090)), (0.130, 0.105, 0.070), "Head", 14, n=8)
    # moss beard
    for i, (x, L) in enumerate(((-0.070, 0.10), (-0.022, 0.15), (0.030, 0.125), (0.076, 0.085))):
        p = H + V((x, -0.110, -0.105))
        b.add(sweep([p, p + V((0, -0.015, -L * 0.55)), p + V((0.006, 0.0, -L))], [(0.030, 0.022), (0.026, 0.018), (0.002, 0.002)], n=5, up=(0, 1, 0)), "moss", "Head", name="moss", angle=50, shade=0.42, grad=("z", -0.12, 0.10))


def arms(b, B, stone):
    e, w = V(B["LeftLowerArm"]), V(B["LeftHand"])
    s = V(B["LeftUpperArm"])
    for sg, side in ((1, "Left"), (-1, "Right")):
        X = lambda p, sg=sg: V((p[0] * sg, p[1], p[2]))
        b.add(sweep([X(s + V((0.06, 0, 0))), X(s.lerp(e, .6)), X(e), X(e.lerp(w, .4)), X(w)], [0.075, 0.068, 0.072, 0.068, 0.070], n=7, up=(0, 0, 1)), GLOW,
              (lambda p: B.w_arm(p)) if sg > 0 else (lambda p: {k.replace("Left", "Right"): v for k, v in B.w_arm(V((-p.x, p.y, p.z))).items()}), name="core", angle=50, shade=0.20, ao=0.6)
        stone(31 + sg, X(s.lerp(e, .60)), (0.136, 0.138, 0.134), side + "UpperArm", n=13)
    # right forearm: boulders into a battering fist
    stone(41, (-(e.x + 0.145), 0, e.z), (0.172, 0.172, 0.168), "RightLowerArm", n=15, bevel=0.026)
    stone(44, (-(e.x + 0.060), 0.095, e.z + 0.02), (0.070, 0.060, 0.070), "RightLowerArm", "stone_dark", n=11)
    # left forearm: a drum of fluted column with carved bands
    n = 12
    prof = [(0.110, 0.035), (0.142, 0.050), (0.142, 0.085), (0.120, 0.098), (0.120, 0.235), (0.142, 0.248), (0.142, 0.283), (0.112, 0.298)]
    rings = []
    for r, x in prof:
        fl = 0.90 if r == 0.120 else 1.0
        rings.append([V((e.x + x, r * (fl if i % 2 else 1.0) * S(TAU * i / (2 * n)), e.z + r * (fl if i % 2 else 1.0) * C(TAU * i / (2 * n)))) for i in range(2 * n)][::(1 if True else 1)])
    g = kit.stitch(rings).outward()
    b.add(g, "stone_warm", "LeftLowerArm", name="ruin", angle=28, shade=0.48, grad=("z", -0.12, 0.12))
    for i in range(6):  # rune ticks between the bands
        a = TAU * (i + 0.5) / 6
        d = V((0, S(a), C(a)))
        b.add(box(0.075, 0.018, 0.012, 0.0).xf(kit.frame(V((e.x + 0.167, 0, e.z)) + d * 0.119, d, (1, 0, 0))), GLOW, "LeftLowerArm", name="rune", angle=0, shade=0.60, ao=0)
    moss(b, (e.x + 0.10, 0.02, e.z + 0.045), (0.115, 0.110, 0.115), "LeftLowerArm", 23, n=8)
    # fists
    for sg, side, k in ((1, "Left", 1.05), (-1, "Right", 1.38)):
        c = V((sg * (w.x + 0.115 * k), 0, w.z - 0.010))
        stone(51 + sg, c, (0.128 * k, 0.150 * k, 0.122 * k), side + "Hand", n=14, bevel=0.024)
        for i in range(4):
            y = (-0.105 + 0.070 * i) * k
            b.add(box(0.080 * k, 0.062 * k, 0.110 * k, 0.014).rot("Y", 14 * sg).move(c.x + sg * 0.098 * k, y, c.z - 0.055 * k), {"": "stone" if i % 2 else "stone_dark", "edge": "stone"}, side + "Hand", name="hand", angle=20,
                  shade=0.50 + 0.04 * (i % 2))
        b.add(box(0.110 * k, 0.065 * k, 0.070 * k, 0.014).rot("Z", 24 * sg).move(c.x + sg * 0.010, -0.140 * k, c.z - 0.055 * k), {"": "stone", "edge": "stone"}, side + "Hand", name="hand", angle=20, shade=0.5)


def legs(b, B, stone):
    h, k, f = V(B["LeftUpperLeg"]), V(B["LeftLowerLeg"]), V(B["LeftFoot"])
    b.add(sweep([h, h.lerp(k, .6), k, k.lerp(f, .6), f], [0.080, 0.070, 0.070, 0.066, 0.064], n=7, up=(0, 1, 0)), GLOW, B.w_leg, mirror=True, name="core", angle=50, shade=0.18, ao=0.6)
    stone(61, h.lerp(k, .46) + V((0.026, 0, 0)), (0.142, 0.155, 0.128), "LeftUpperLeg", n=13, mirror=True)
    stone(64, k.lerp(f, .54) + V((0.004, 0.0, 0.0)), (0.138, 0.146, 0.122), "LeftLowerLeg", n=13, mirror=True)
    b.add(box(0.110, 0.060, 0.105, 0.020).rot("X", -8).move(k.x, k.y - 0.108, k.z - 0.010), {"": "stone_warm", "edge": "stone_warm"}, "LeftLowerLeg", mirror=True, name="ruin", angle=20, shade=0.50)
    b.add(box(0.235, 0.280, 0.085, 0.022, taper=(0.78, 0.76)).move(f.x, f.y - 0.045, 0.043), {"": "stone_dark", "edge": "stone"}, "LeftFoot", mirror=True, name="foot", angle=20, shade=0.52)
    for i, x in enumerate((-0.075, 0.0, 0.075)):
        b.add(box(0.066, 0.090, 0.070, 0.016, taper=(0.85, 0.75)).move(f.x + x, f.y - 0.215 + 0.012 * abs(i - 1), 0.036), {"": "stone", "edge": "stone"}, "LeftToes", mirror=True, name="foot", angle=20, shade=0.50)


def sapling(b):
    """A young pine and a few mushrooms rooted in the mossy shoulder."""
    o = V((-0.470, 0.045, 1.335))
    b.add(sweep([o - V((0, 0, 0.05)), o + V((-0.012, 0.004, 0.07)), o + V((-0.004, 0.010, 0.18))], [0.020, 0.016, 0.012], n=5, up=(0, 1, 0)), "bark", "RightShoulder", name="tree", angle=60)
    for i, (z, r, h) in enumerate(((0.090, 0.110, 0.115), (0.160, 0.088, 0.105), (0.225, 0.060, 0.100))):
        m = 8
        lo = [V((r * (1.0 if j % 2 else 0.78) * S(TAU * j / m + i), r * (1.0 if j % 2 else 0.78) * C(TAU * j / m + i), z - (0.022 if j % 2 else 0.0))) for j in range(m)]
        g = kit.stitch([[p * 0.35 + V((0, 0, z * 0.65 + 0.010)) for p in lo], lo, [V((p.x * 0.02, p.y * 0.02, z + h)) for p in lo]], cap0=True)
        b.add(g.outward().move(o.x - 0.006, o.y + 0.008, o.z), "pine", "RightShoulder", name="tree", angle=25, shade=0.46 + 0.05 * i, grad=("z", -0.12, 0.14))
    for x, y, z, r in ((-0.330, -0.120, 1.315, 0.036), (-0.375, -0.165, 1.285, 0.026), (0.060, 0.215, 1.185, 0.034)):
        w = "RightShoulder" if x < -0.2 else "Chest"
        b.add(sweep([(x, y, z - 0.03), (x, y, z + r)], [r * 0.36, r * 0.30], n=5, up=(0, 1, 0)), "cloth_cream", w, name="tree", angle=60)
        b.add(lathe([(0.0015, 0.0), (r, 0.0), (r * 0.92, r * 0.42), (r * 0.50, r * 0.80), (0.0015, r * 0.92)], 6).move(x, y, z + r * 0.85), "petal_red", w, name="tree", angle=50, shade=0.55)


class Rubble(Human):
    """Human rig whose bones let go of each other: channel "crumble" is the time in seconds since the runes went out."""
    REST = {"Hips": 0.13, "Spine": 0.10, "Chest": 0.24, "Head": 0.13, "Shoulder": 0.17, "UpperArm": 0.12, "LowerArm": 0.14, "Hand": 0.12, "UpperLeg": 0.12, "LowerLeg": 0.11, "Foot": 0.10}

    def solve(self, p, over=None):
        out = super().solve(p, over)
        c = p.get("crumble", (0,))[0]
        if c <= 0:
            return out
        self.pile = []
        for k in ("Hips", "Spine", "Chest", "Head", *[s + n for s in ("Left", "Right") for n in ("Shoulder", "UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot", "Toes")], "Neck"):
            q = random.Random(k)
            r, pos, s = out[k]
            base = self.REST.get(k.replace("Left", "").replace("Right", ""), 0.05)
            # centre of the stone the bone carries
            mid = {"Chest": V((0, 0.01, 0.165)), "Head": V((0, -0.21, 0.03)), "Hips": V((0, 0, -0.015)), "Spine": V((0, 0, 0.02))}.get(k)
            if mid is None:
                a, t, _ = self.bones[k]
                mid = (t - a) * (0.9 if "Shoulder" in k else 0.55)
            cen = pos + r @ mid
            delay = max(0.0, 0.10 * (1.2 - cen.z)) if "Leg" not in k and "Foot" not in k and k != "Hips" else 0.0
            t = max(0.0, c - delay * 0.6)
            floor = base + (0.16 if k in ("Chest",) else 0.12 if "Shoulder" in k else 0.08 if k == "Head" else 0.0)
            g = 5.2
            land = math.sqrt(max(0.0, 2 * (cen.z - floor) / g))
            f = min(1.0, t / land) if land > 0.02 else 1.0
            z = max(floor, cen.z - 0.5 * g * t * t)
            if t > land:  # one dull bounce
                u = (t - land) / 0.16
                z = floor + (0.030 * 4 * u * (1 - u) if 0 < u < 1 else 0)
            side = V((cen.x, cen.y, 0))
            side = side.normalized() if side.length > 0.05 else V((q.uniform(-1, 1), -1, 0)).normalized()
            slide = {"Head": 0.30, "Chest": 0.05, "Hips": 0.02, "Spine": 0.12}.get(k, 0.10)
            roll = min(1.0, f + 0.0)
            ax = V((-side.y, side.x, 0))
            ang = {"Chest": 24, "Hips": 8, "Foot": 0}.get(k.replace("Left", "").replace("Right", ""), q.uniform(35, 80)) * (1 if k != "Head" else 1)
            rr = Matrix.Rotation(math.radians(ang) * roll ** 1.3, 3, ax) @ r
            cen = V((cen.x, cen.y, 0)) + side * slide * roll + V((0, 0, z))
            out[k] = (rr, cen - rr @ mid, s)
        return out


def clips():
    A = dict(K.STAND, hips=(0, 0.02, -0.030), hipsR=(6, 0, 0), spine=(8, 0, 0), chest=(10, 0, 0), neck=(-6, 0, 0), head=(-12, 0, 0), fL=(0.10, -0.06, 0), fR=(-0.10, 0.10, 0), fLr=(0, 14, 0), fRr=(0, -20, 0),
             Rp=(-0.92, -0.22, 0.72), Ru=(0.2, -0.95, 0.1), Rf=(0.16, -0.10, -1.0), Re=(-1.0, 0.5, 0.1), Lp=(0.90, -0.18, 0.74), Lu=(-0.2, -0.95, 0.1), Lf=(-0.16, -0.10, -1.0), Le=(1.0, 0.5, 0.1), Rw=0.0, Lw=0.0, crumble=0.0)
    m = K.mix

    def idle(t, p):
        a = TAU * t / 3.4
        add3(p, "hips", (0.012 * S(a), 0, -0.010 * (1 - C(2 * a)) / 2))
        add3(p, "chest", (-2.5 * S(2 * a - .7), 2 * S(a), 0))
        add3(p, "head", (2 * S(2 * a - 1.2), 9 * S(a - .5), 3 * S(a - .8)))
        add3(p, "Rp", (0.010 * S(a), 0, 0.022 * S(2 * a - 1.0)))
        add3(p, "Lp", (0.010 * S(a), 0, 0.022 * S(2 * a - 1.3)))

    def run(t, p):
        # lumbering charge: heavy double-beat, each fist swings with the opposite leg
        a = TAU * t / 0.86
        for c, off, x in (("L", 0.0, 1), ("R", 0.5, -1)):
            y, z, r = step(t / 0.86 + off, 0.50, 0.27, 0.17, 0.0, tip=20)
            p["f" + c], p["f" + c + "r"] = (x * 0.03, y, z), (r, x * 8, 0)
            p["toe" + c] = (-r * 0.6 if z < 0.01 else 0, 0, 0)
            s = -C(a + (0 if x > 0 else math.pi))   # +1: hand forward
            p[c + "p"] = (x * (0.86 - 0.06 * max(0, s)), -0.10 - 0.34 * s, 0.76 + 0.12 * max(0, s) + 0.05 * max(0, -s))
            p[c + "f"] = (-x * 0.16, -0.35 * s - 0.1, -1.0)
        bob = C(2 * (a - 0.9))
        p["hips"] = (0.050 * S(a + 0.4), -0.03, -0.045 - 0.026 * bob)
        p["hipsR"] = (14, -9 * C(a), -7 * S(a + 0.4))
        add3(p, "spine", (4 + 2 * bob, 7 * C(a - 0.2), 5 * S(a + 0.3)))
        add3(p, "chest", (4, 11 * C(a - 0.3), 4 * S(a + 0.1)))
        add3(p, "head", (-10 + 5 * C(2 * a - 2.6), -9 * C(a - 0.4), 0))
    attack = Clip("Attack1", 1.35, [  # heaves the boulder fist overhead and drops it like a pile-driver
        (0.0, A),
        (0.22, dict(hips=(0.02, 0.05, -0.06), hipsR=(0, -10, 0), spine=(0, -10, 0), chest=(0, -14, 6), head=(-6, 20, 0), Rp=(-0.95, 0.02, 1.15), Rf=(-0.6, -0.5, 0.2), Re=(-0.8, 0.8, -0.4), Lp=(0.86, -0.32, 0.80))),
        (0.50, dict(hips=(0.03, 0.10, 0.02), hipsR=(-10, -16, 0), spine=(-10, -12, 0), chest=(-14, -18, 8), head=(6, 30, 0), Rp=(-0.52, -0.02, 1.95), Ru=(-0.6, -0.8, 0.1), Rf=(0.35, 0.25, 0.9), Re=(-1.0, 0.4, 0.2), Lp=(0.80, -0.40, 0.92),
                    fL=(0.10, -0.12, 0.12), fLr=(-8, 14, 0))),
        (0.60, dict(hips=(0.03, 0.11, 0.025), Rp=(-0.50, 0.00, 1.99), chest=(-15, -19, 8), fL=(0.10, -0.12, 0.13))),
        (0.70, dict(hips=(0.0, -0.10, -0.08), hipsR=(16, 6, 0), spine=(14, 8, 0), chest=(14, 12, -4), head=(-20, -10, 0), Rp=(-0.30, -0.95, 1.30), Rf=(0.2, -0.85, -0.5), Re=(-1.0, 0.2, 0.4), fL=(0.10, -0.32, 0.0), fLr=(0, 12, 0))),
        (0.76, dict(hips=(0.0, -0.13, -0.15), hipsR=(24, 10, 0), spine=(18, 10, 0), chest=(18, 14, -4), head=(-32, -14, 0), Rp=(-0.26, -0.98, 0.40), Rf=(0.1, -0.35, -0.95), Rw=1.0, Lp=(0.88, 0.05, 0.80))),
        (0.84, dict(hips=(0.0, -0.13, -0.165), Rp=(-0.26, -0.98, 0.42), chest=(20, 14, -4), Rw=1.0)),
        (0.98, dict(hips=(0.0, -0.12, -0.14), hipsR=(22, 9, 0), Rp=(-0.27, -0.97, 0.41), Rw=1.0, head=(-26, -10, 0), chest=(16, 12, -3), fL=(0.10, -0.32, 0.0))),
        (1.35, m(A)),
    ], lag={"head": 0.02})
    hit = Clip("Hit", 0.45, [
        (0.0, A),
        (0.08, dict(hips=(0.015, 0.06, -0.05), hipsR=(-4, 8, 0), spine=(-4, 6, 0), chest=(-6, 12, 6), head=(8, -14, 8), Rp=(-0.92, -0.05, 0.82), Lp=(0.88, -0.34, 0.90))),
        (0.20, dict(hips=(0.01, 0.05, -0.06), hipsR=(8, 4, 0), spine=(11, 3, 0), chest=(14, 5, 2), head=(-16, -5, 2), Rp=(-0.93, -0.26, 0.68), Lp=(0.90, -0.20, 0.70))),
        (0.45, A),
    ], lag={"head": 0.025})
    death = Clip("Death", 1.70, [
        (0.0, A),
        (0.16, dict(hips=(0, 0.05, 0.0), hipsR=(-6, 0, 0), spine=(-8, 0, 0), chest=(-12, 0, 0), head=(14, 0, 0), Rp=(-0.96, -0.10, 0.95), Lp=(0.96, -0.10, 0.95), Rf=(-0.5, -0.3, -0.6), Lf=(0.5, -0.3, -0.6))),
        (0.42, dict(hips=(0.02, 0.02, -0.12), hipsR=(12, 0, 4), spine=(14, 0, 0), chest=(16, 4, 0), head=(18, -8, 10), Rp=(-0.92, -0.32, 0.70), Lp=(0.92, -0.28, 0.72), crumble=0.0)),
        (0.4333, dict(crumble=0.001)),
        (1.70, dict(crumble=1.2667, hips=(0.02, 0.02, -0.12), hipsR=(12, 0, 4), spine=(14, 0, 0), chest=(16, 4, 0), head=(18, -8, 10), Rp=(-0.92, -0.32, 0.70), Lp=(0.92, -0.28, 0.72), Rf=(-0.5, -0.3, -0.6), Lf=(0.5, -0.3, -0.6))),
    ], fn=lambda t, p: p.__setitem__("crumble", (max(0.0, t - 0.42),)))
    return [Clip("Idle", 3.4, [(0, A)], loop=True, fn=idle), Clip("Run", 0.86, [(0, m(A, hipsR=(0, 0, 0)))], loop=True, fn=run), attack, hit, death]
