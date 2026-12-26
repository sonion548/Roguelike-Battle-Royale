"""Spitter: a bog toad overgrown by a sundew. A fan of sticky stalks rises from its spine and feeds the acid sac in its throat."""
import math

from beast import *  # noqa: F401,F403
from kit import Builder, ball, hull, lathe, loft, patch, prism, sweep

CELL = (2.0, 1.95)
SHADING = dict(ao=0.42, up=0.14)
HIDE, BELLY, PETAL = "autumn", "cloth_cream", "scale_red"


def build():
    b = Builder("spitter")
    bones = {
        "Root": ((0, 0, 0), (0, 0.2, 0), None),
        "Hips": ((0, 0.24, 0.34), (0, 0.02, 0.44), "Root"),
        "Chest": ((0, 0.02, 0.46), (0, -0.20, 0.58), "Hips"),
        "Head": ((0, -0.14, 0.62), (0, -0.50, 0.70), "Chest"),
        "Jaw": ((0, -0.12, 0.52), (0, -0.50, 0.48), "Chest"),
        "Throat": ((0, -0.26, 0.40), (0, -0.40, 0.34), "Chest"),
        "Stem": ((0, 0.14, 0.62), (0, 0.24, 0.84), "Hips"),
        "Fan": ((0, 0.24, 0.84), (0, 0.32, 1.12), "Stem"),
        "LeafL": ((0.16, 0.10, 0.66), (0.42, 0.20, 0.76), "Chest"), "LeafR": ((-0.16, 0.10, 0.66), (-0.42, 0.20, 0.76), "Chest"),
    }
    legs = {}
    for s, x in (("Left", 1), ("Right", -1)):
        bones[s + "UpperArm"] = ((x * 0.24, -0.10, 0.44), (x * 0.36, 0.0, 0.26), "Chest")
        bones[s + "LowerArm"] = ((x * 0.36, 0.0, 0.26), (x * 0.33, -0.20, 0.07), s + "UpperArm")
        bones[s + "Hand"] = ((x * 0.33, -0.20, 0.07), (x * 0.34, -0.36, 0.02), s + "LowerArm")
        bones[s + "UpperLeg"] = ((x * 0.20, 0.26, 0.32), (x * 0.45, 0.06, 0.36), "Hips")
        bones[s + "LowerLeg"] = ((x * 0.45, 0.06, 0.36), (x * 0.40, 0.38, 0.09), s + "UpperLeg")
        bones[s + "Foot"] = ((x * 0.40, 0.38, 0.09), (x * 0.46, 0.12, 0.02), s + "LowerLeg")
        legs["f" + s[0]] = (s + "Hand", s + "UpperArm", s + "LowerArm", (x * 0.35, 1, 0), (x * 0.34, -0.28, 0.0))
        legs["h" + s[0]] = (s + "Foot", s + "UpperLeg", s + "LowerLeg", (x * 0.5, -1, 0.5), (x * 0.43, 0.24, 0.0))
    J = lambda n: V(bones[n][0])

    def w_body(p):
        a = smooth(0.22, 0.00, p.y - (p.z - 0.45) * 0.2)
        return {"Hips": 1 - a, "Chest": a}
    # ---- barrel body, warty back, pale belly -------------------------------
    pts = [V((0, -0.36, 0.52)), V((0, -0.24, 0.50)), V((0, -0.08, 0.46)), V((0, 0.10, 0.42)), V((0, 0.26, 0.37)), V((0, 0.40, 0.32)), V((0, 0.48, 0.30))]
    rad = [(0.18, 0.10), (0.262, 0.185), (0.300, 0.250), (0.310, 0.265), (0.268, 0.215), (0.160, 0.130), (0.050, 0.050)]
    g = sweep(pts, rad, sec=kit.section(16, 2.2), up=(0, 0, 1), sub=1)
    low = min(range(16), key=lambda i: g.v[16 * 5 + i].z)
    g.tag = ["belly" if len(q) == 4 and min((i - low) % 16, (low - 1 - i) % 16) < 3 and i < len(g.f) - 40 else "" for i, q in enumerate(g.f)]
    for i, q in enumerate(g.f):  # the gullet seen through the open mouth
        c = sum((g.v[j] for j in q), V()) / len(q)
        if c.y < -0.12 and c.z > 0.40 + 0.25 * abs(c.x):
            g.tag[i] = "in"
    b.add(g, {"": HIDE, "belly": BELLY, "in": "scale_red"}, w_body, name="body", angle=55, shade={"": 0.42, "belly": 0.38, "in": 0.12}, grad=("z", -0.16, 0.16))
    for i, (x, y, z, r) in enumerate(((0.12, 0.00, 0.700, 0.045), (0.20, 0.10, 0.625, 0.036), (0.24, -0.04, 0.600, 0.030), (0.15, 0.24, 0.560, 0.040), (0.24, 0.26, 0.470, 0.032), (0.27, 0.12, 0.520, 0.026))):
        for s in (1, -1):
            b.add(ball(r, r, r * 0.8, 6, 3).move(s * (x + 0.012 * (s > 0)), y, z - 0.012), "terracotta" if i % 2 else "leaf", w_body, name="wart", shade=0.55, grad=("z", -0.1, 0.2))
    head(b, J("Head"), J("Jaw"))
    # ---- throat sac ----------------------------------------------------------
    g = ball(0.215, 0.165, 0.130, 12, 6).move(0, -0.300, 0.415)
    b.add(g, "toxic", "Throat", name="throat", angle=70, shade=0.52, grad=("z", -0.20, 0.16))
    for x, z, r in ((0.09, 0.40, 0.022), (-0.11, 0.43, 0.018), (0.01, 0.365, 0.020), (-0.04, 0.45, 0.014), (0.15, 0.45, 0.014)):
        y = -0.300 - 0.165 * math.sqrt(max(0, 1 - (x / 0.215) ** 2 - ((z - 0.415) / 0.130) ** 2))
        b.add(ball(r, r * 0.6, r, 7, 4).move(x, y, z), "e_toxic", "Throat", name="throat", shade=0.55, ao=0)
    collar(b)
    fan(b)
    limbs(b, J)
    skel = Beast(bones, legs)
    skel.upright = ("Fan", "Throat")
    skel.scale = 1.11
    return b, skel, clips()


def head(b, H, J):
    """Wide flat toad head: the gape is as broad as the body, so the silhouette opens like a purse."""
    def rim(a, r, z, sy=1.0):
        return V((r * 0.335 * S(a), -0.130 - r * 0.330 * C(a) * sy, z))
    n = 16
    A = [lerp(-2.05, 2.05, i / (n - 1)) for i in range(n)]
    # upper head: from lip up over the brow, closed at the back inside the collar
    rows = [(0.95, 0.575), (1.03, 0.600), (1.02, 0.640), (0.93, 0.700), (0.76, 0.755), (0.50, 0.790), (0.18, 0.802)]
    rings = [[rim(a, r, z + 0.030 * S(a) ** 2 * (1 - k / 6) + 0.012 * C(a)) for a in A] for k, (r, z) in enumerate(rows)]
    g = kit.stitch([[p * 0.86 + V((0, -0.018, 0.090)) for p in rings[0]]] + rings)
    g.tag = ["lip" if n <= i < 2 * n else "in" if i < n else "" for i in range(len(g.f))]
    b.add(g, {"": HIDE, "lip": PETAL, "in": "scale_red"}, "Head", name="head", angle=50, shade={"": 0.46, "lip": 0.45, "in": 0.15}, grad=("z", -0.12, 0.14))
    # lower jaw
    rows = [(0.90, 0.560), (1.00, 0.555), (1.00, 0.520), (0.88, 0.480), (0.60, 0.450)]
    rings = [[rim(a, r, z + 0.030 * S(a) ** 2 * (1 - k / 5)) for a in A] for k, (r, z) in enumerate(rows)]
    g = kit.stitch(list(reversed([[p * 0.84 + V((0, -0.020, 0.062)) for p in rings[0]]] + rings)))
    m = len(rows) + 1
    g.tag = ["in" if i >= (m - 2) * n else "lip" if (m - 3) * n <= i < (m - 2) * n else "" for i in range(len(g.f))]
    b.add(g, {"": BELLY, "lip": PETAL, "in": "scale_red"}, "Jaw", name="head", angle=50, shade={"": 0.45, "lip": 0.50, "in": 0.12}, grad=("z", -0.10, 0.08))
    b.add(ball(0.150, 0.150, 0.030, 10, 4).move(0, -0.260, 0.556), "flesh", "Jaw", name="head", shade=0.55)
    for a, L in ((-0.95, 0.075), (-0.50, 0.050), (0.42, 0.050), (0.92, 0.080)):  # tusks from below, thorns from above
        p = rim(a, 0.97, 0.555 + 0.030 * S(a) ** 2)
        b.add(sweep([p, p + V((0.10 * S(a) * L * 3, -0.02, L * 0.6)), p + V((0.0, -0.01, L * 1.35))], [(0.022, 0.018), (0.016, 0.014), (0.001, 0.001)], n=4, up=(0, 1, 0)), "bone", "Jaw", name="teeth", angle=30, shade=0.6)
    for a, L in ((-0.70, 0.045), (-0.22, 0.038), (0.18, 0.038), (0.66, 0.045)):
        p = rim(a, 0.97, 0.600 + 0.030 * S(a) ** 2 * 0.9)
        b.add(sweep([p, p + V((0, -0.004, -L))], [(0.017, 0.014), (0.001, 0.001)], n=4, up=(0, 1, 0)), "bone", "Head", name="teeth", angle=30, shade=0.6)
    for s in (1, -1):
        # turret eyes with slit pupils and heavy brows
        c = V((s * 0.200, -0.215, 0.800))
        b.add(ball(0.100, 0.092, 0.088, 9, 5).move(*(c + V((0, 0.052, -0.030)))), HIDE, "Head", name="eye", shade=0.52, angle=60, grad=("z", -0.12, 0.14))
        d = V((s * 0.42, -1, 0.10)).normalized()
        b.add(ball(0.078, 0.078, 0.078, 10, 6).move(*(c + V((0, -0.022, 0.004)))), "e_yellow", "Head", name="eye", shade=0.42, angle=80, ao=0.2)
        m = kit.frame(c + V((0, -0.022, 0.004)) + d * 0.0755, d, (1, 0, 0))
        b.add(hull([(0.034, 0, -0.012), (-0.034, 0, -0.012), (0, 0.013, -0.004), (0, -0.013, -0.004), (0.018, 0.012, -0.004), (-0.018, 0.012, -0.004), (0.018, -0.012, -0.004), (-0.018, -0.012, -0.004), (0, 0, 0.007)]).xf(m),
              "black", "Head", name="eye", angle=0, shade=0.3, ao=0)
        b.add(ball(0.013, 0.013, 0.006, 6, 3).move(0.024, 0.024, -0.002).xf(m), "white", "Head", name="eye", shade=0.9, ao=0)

        def lid(u, v, c=c, s=s):
            a = lerp(-1.6, 1.6, u) + s * 0.35
            e = lerp(1.35, 0.42 + 0.26 * s * (2 * u - 1), v)
            q = 0.092
            return c + V((q * S(a) * C(e), -0.022 - q * C(a) * C(e), 0.004 + q * S(e)))
        b.add(patch(lid, 6, 3, 0.014, 0, away=c), "terracotta", "Head", name="eye", angle=50, shade=0.50)
        b.add(sweep([c + V((s * 0.02, 0.05, 0.05)), c + V((s * 0.055, 0.120, 0.100)), c + V((s * 0.10, 0.235, 0.125))], [(0.030, 0.020), (0.022, 0.016), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, 0, 1)), PETAL, "Head",
              name="eye", angle=25, shade=0.45)
        b.add(ball(0.012, 0.008, 0.009, 6, 3).move(s * 0.035, -0.442, 0.690), "black", "Head", name="head", shade=0.3)


def leaf(L, W, fold=0.22, curl=0.25, n=5):
    """Leaf blade growing along +Y from the origin, facing +Z, tip curling down."""
    def f(u, v):
        a = 2 * u - 1
        w = W * S(math.pi * min(1, 0.14 + 0.86 * v)) ** 0.75 * (1 if v < 1 else 0.02)
        return (a * w, L * v, -curl * L * v * v + fold * abs(a) * w * 2)
    return patch(f, 2, n, 0.010, 0, out=(0, 0, 1))


def collar(b):
    for i, (a, L, W, tilt, bone) in enumerate(((100, 0.38, 0.110, 16, "LeafL"), (138, 0.40, 0.115, 26, "LeafL"), (-100, 0.38, 0.110, 16, "LeafR"), (-138, 0.40, 0.115, 26, "LeafR"), (62, 0.30, 0.090, 4, "LeafL"),
                                               (-62, 0.30, 0.090, 4, "LeafR"))):
        g = leaf(L, W).rot("X", tilt).rot("Z", 180 + a if False else a - 180)
        r = math.radians(a)
        c = V((0.19 * S(r), 0.02 - 0.17 * C(r), 0.655 - 0.02 * (i > 3)))
        b.add(g.move(*c), {"": "leaf", "trim": "leaf_lime", "side": "leaf_dark", "back": "leaf_dark"}, lambda p, c=c, bone=bone: {"Chest": 1 - smooth(0.03, 0.16, (p - c).length), bone: smooth(0.03, 0.16, (p - c).length)},
              name="leaf", angle=40, shade={"": 0.48, "back": 0.45}, grad=("z", -0.05, 0.05))


def fan(b):
    """Sundew: seven stalks spread like a hand of cards, each tipped with a glowing drop."""
    w = limb([(0, 0.14, 0.60), (0, 0.24, 0.84), (0, 0.34, 1.20)], ["Stem", "Fan"], 0.10)
    for i in range(7):
        t = i - 3
        a = math.radians(t * 21)
        L = 0.70 - 0.045 * abs(t) - (0.05 if i % 2 else 0)
        o = V((0.035 * t, 0.13 + 0.012 * abs(t), 0.60 - 0.022 * abs(t)))
        d = V((S(a), 0.34 + (0.12 if i % 2 else 0), C(a))).normalized()
        side = V((C(a), 0, -S(a)))
        curl = V((0, -1, 0.1)) if not i % 2 else V((0, -0.8, 0.1)) + side * (0.5 if t > 0 else -0.5)
        pts = [o, o + d * L * 0.35 + side * 0.012 * t, o + d * L * 0.70, o + d * L * 0.93 + curl * 0.030, o + d * L + curl * 0.105, o + d * L * 0.95 + curl * 0.165]
        b.add(sweep(pts, [(0.036, 0.030), (0.027, 0.022), (0.022, 0.018), (0.019, 0.016), (0.016, 0.014), (0.013, 0.012)], n=6, up=side), {"": "leaf_dark" if i % 2 else "leaf"}, w, name="fan", angle=50, shade=0.42,
              grad=(tuple(d), -0.10, 0.30))
        e = pts[-1]
        b.add(ball(0.058, 0.058, 0.064, 7, 4).move(*e), "e_toxic", w, name="fan", shade=0.45, grad=("z", -0.25, 0.30), ao=0)
        for k, u in enumerate((0.46, 0.66, 0.84)):  # sticky hairs up both edges
            p = o + d * L * u + side * 0.012 * t * (u < 0.6)
            sg = 1 if k % 2 else -1
            q = p + side * sg * (0.082 - 0.030 * u) + V((0, -0.028, 0.034))
            b.add(sweep([p, q], [0.0085, 0.0055], n=3), PETAL, w, name="fan", angle=60, shade=0.55, ao=0)
            b.add(kit.rock(3, 0.017, 0.017, 0.019, n=8, bevel=0, jitter=0).move(*q), "e_toxic", w, name="fan", shade=0.50, ao=0, angle=80)
    for i in range(5):  # rosette hiding the roots
        a = lerp(-120, 120, i / 4)
        g = leaf(0.24, 0.075, 0.12, 0.35, 4).rot("X", 34).rot("Z", a).move(0.03 * S(-math.radians(a)), 0.14, 0.585)
        b.add(g, {"": "leaf_lime", "trim": "leaf_lime", "side": "leaf", "back": "leaf_dark"}, {"Hips": .6, "Stem": .4}, name="leaf", angle=40, shade={"": 0.42, "back": 0.45})


def limbs(b, J):
    s, e, w = J("LeftUpperArm"), J("LeftLowerArm"), J("LeftHand")
    b.add(sweep([s + V((-0.05, 0.0, 0.05)), s, s.lerp(e, .55), e, e.lerp(w, .5), w + V((0, 0, 0.0))], [(0.080, 0.085), (0.092, 0.100), (0.074, 0.080), (0.060, 0.064), (0.056, 0.058), (0.046, 0.046)], n=8, up=(0, 1, 0)),
          HIDE, limb([s, e, w], ["LeftUpperArm", "LeftLowerArm"], 0.06), mirror=True, name="limb", angle=60, shade=0.46, grad=("z", -0.14, 0.12))
    toes(b, V((0.335, -0.215, 0)), "LeftHand", (-34, 0, 34), 0.150, 0.060)
    h, k, f = J("LeftUpperLeg"), J("LeftLowerLeg"), J("LeftFoot")
    b.add(sweep([h + V((-0.05, 0.02, 0.0)), h + V((0.03, -0.02, 0.01)), h.lerp(k, .55) + V((0, 0, 0.02)), k + V((0.0, 0.0, 0.0)), k.lerp(f, .45), f], [(0.110, 0.120), (0.128, 0.150), (0.112, 0.130), (0.082, 0.086), (0.064, 0.068),
                [0.048, 0.048]], n=9, up=(0, 0, 1)), HIDE, limb([h, k, f], ["LeftUpperLeg", "LeftLowerLeg"], 0.09), mirror=True, name="limb", angle=60, shade=0.44, grad=("z", -0.14, 0.12))
    for i, t in enumerate((0.25, 0.52, 0.78)):  # bark-like bands on the thigh
        p = h.lerp(k, t) + V((0.016, 0.0, 0.024))
        r = (0.146, 0.134, 0.112)[i]
        b.add(patch(lambda u, v, p=p, r=r: p + V((lerp(-0.026, 0.026, v), -r * 1.10 * C(lerp(0.1, 2.4, u)), r * S(lerp(0.1, 2.4, u)) * 1.02)), 5, 1, 0.012, 0, away=p), "terracotta", "LeftUpperLeg", mirror=True, name="limb", angle=40,
              shade=0.45)
    toes(b, V((0.405, 0.335, 0)), "LeftFoot", (-26, 8, 42), 0.215, 0.066)


def toes(b, c, bone, angles, L, r):
    """Webbed foot with bulbous fingertips."""
    b.add(ball(r * 1.15, r * 1.25, r * 0.95, 8, 5).move(c.x, c.y + 0.01, r * 0.75), HIDE, bone, mirror=True, name="toes", shade=0.38)
    tips = []
    for a in angles:
        t = math.radians(a)
        d = V((S(t), -C(t), 0))
        tips.append(c + d * L)
        b.add(sweep([c + V((0, 0, r * 0.7)), c + d * L * 0.6 + V((0, 0, r * 0.62)), c + d * L + V((0, 0, 0.022))], [(0.030, 0.026), (0.022, 0.020), (0.018, 0.016)], n=5, up=(0, 0, 1)), HIDE, bone, mirror=True, name="toes", angle=60,
              shade=0.40)
        b.add(ball(0.034, 0.034, 0.022, 5, 3).move(*(c + d * (L + 0.008) + V((0, 0, 0.022)))), "toxic", bone, mirror=True, name="toes", shade=0.50)
    for p, q in zip(tips, tips[1:]):
        m = (p + q) / 2
        web = [c + V((0, 0, 0.034)), c.lerp(p, 0.86) + V((0, 0, 0.018)), c.lerp(m, 0.70) + V((0, 0, 0.018)), c.lerp(q, 0.86) + V((0, 0, 0.018))]
        b.add(hull(web + [x - V((0, 0, 0.014)) for x in web]), "terracotta", bone, mirror=True, name="toes", angle=30, shade=0.45)


def clips():
    LEGS = ("fL", "fR", "hL", "hR")
    I = {"Hips@": (0, 0, 0), "Hips": (0, 0, 0), "Chest": (0, 0, 0), "Head": (0, 0, 0), "Jaw": (2, 0, 0), "Throat*": (1, 1, 1), "Throat@": (0, 0, 0), "Stem": (0, 0, 0), "Fan": (0, 0, 0), "Fan*": (1, 1, 1),
         "LeafL": (0, 0, 0), "LeafR": (0, 0, 0), **{k: (0, 0, 0) for k in LEGS}, **{k + "r": (0, 0, 0) for k in LEGS}}

    def flap(p, v):
        """Raises both leaf collars by v degrees."""
        add3(p, "LeafL", (0, 0, -v))
        add3(p, "LeafR", (0, 0, v))

    def idle(t, p):
        a = TAU * t / 2.6
        k = 1 + 0.13 * max(0.0, S(2 * a)) ** 1.5
        p["Throat*"] = (k, k, k)
        add3(p, "Hips@", (0, 0, 0.010 * S(a)))
        add3(p, "Chest", (1.5 * S(a - .3), 0, 0))
        add3(p, "Head", (-2 * S(a - .6), 7 * S(a), 0))
        add3(p, "Stem", (3 * S(a - .8), 0, 4 * S(a)))
        add3(p, "Fan", (4 * S(a - 1.3), 0, 5 * S(a - .7)))
        q = 1 + 0.03 * S(2 * a - 1)
        p["Fan*"] = (q, q, 1 / q)
        flap(p, 5 * S(a - 1.0))

    def run(t, p):
        # toad hop: hind legs shove together, land on the hands
        a = TAU * t / 0.64
        ph = t / 0.64
        air = S(math.pi * min(1, max(0, (ph - 0.16) / 0.60)))
        crouch = 1 - smooth(0.0, 0.18, ph) + smooth(0.76, 1.0, ph)
        p["Hips@"] = (0, 0.02 - 0.05 * S(a), 0.24 * air - 0.045 * crouch)
        p["Hips"] = (lerp(-20, 14, smooth(0.15, 0.75, ph)) * (1 - smooth(0.82, 1.0, ph)) - 20 * smooth(0.82, 1.0, ph), 0, 0)
        p["Chest"] = (6 * C(a - 1), 0, 0)
        p["Head"] = (8 * S(a - 0.8), 0, 0)
        p["Jaw"] = (6 + 6 * air, 0, 0)
        for s in "LR":
            hy = lerp(-0.17, 0.30, min(1, ph / 0.24)) - 0.47 * smooth(0.38, 0.90, ph)
            hz = 0.16 * S(math.pi * min(1, max(0, (ph - 0.22) / 0.66)))
            p["h" + s], p["h" + s + "r"] = (0, hy, hz), (46 * smooth(0.12, 0.34, ph) * (1 - smooth(0.5, 0.82, ph)), 0, 0)
            fy = lerp(0.18, -0.26, smooth(0.10, 0.66, ph)) + 0.44 * max(0, (ph - 0.74) / 0.26)
            fz = 0.20 * S(math.pi * min(1, max(0, (ph - 0.03) / 0.70)))
            p["f" + s], p["f" + s + "r"] = (0, fy, fz), (34 * S(math.pi * min(1, max(0, (ph - 0.06) / 0.5))), 0, 0)
        add3(p, "Stem", (-10 * C(a - 1.6), 0, 0))
        add3(p, "Fan", (-14 * C(a - 2.2), 0, 0))
        k = 1 + 0.10 * C(a)
        p["Throat*"] = (k, k, k)
        flap(p, 16 * C(a - 0.9))
    attack = Clip("Attack1", 1.10, [  # the bulb squeezes, the throat balloons, then everything whips forward
        (0.0, I),
        (0.16, {"Hips@": (0, 0.04, -0.03), "Chest": (-6, 0, 0), "Head": (-6, 0, 0), "Fan*": (1.16, 1.16, 1.10), "Stem": (-8, 0, 0), "Throat*": (1.05, 1.05, 1.05), "LeafL": (0, 0, -14), "LeafR": (0, 0, 14)}),
        (0.38, {"Hips@": (0, 0.10, -0.05), "Hips": (-14, 0, 0), "Chest": (-16, 0, 0), "Head": (-14, 0, 0), "Jaw": (0, 0, 0), "Fan*": (0.86, 0.86, 1.02), "Stem": (-14, 0, 0), "Fan": (-10, 0, 0), "Throat*": (1.50, 1.55, 1.60),
                "Throat@": (0, -0.03, -0.02), "LeafL": (0, 0, -34), "LeafR": (0, 0, 34)}),
        (0.52, {"Hips@": (0, 0.12, -0.05), "Hips": (-16, 0, 0), "Chest": (-18, 0, 0), "Head": (-16, 0, 0), "Throat*": (1.62, 1.68, 1.72), "Throat@": (0, -0.04, -0.02), "Jaw": (0, 0, 0), "Fan*": (0.84, 0.84, 1.0)}),
        (0.61, {"Hips@": (0, -0.13, 0.01), "Hips": (8, 0, 0), "Chest": (12, 0, 0), "Head": (-20, 0, 0), "Jaw": (44, 0, 0), "Throat*": (0.72, 0.70, 0.70), "Throat@": (0, 0.02, 0), "Stem": (24, 0, 0), "Fan": (20, 0, 0),
                "Fan*": (1.04, 1.04, 0.98), "LeafL": (0, 0, 12), "LeafR": (0, 0, -12)}),
        (0.70, {"Hips@": (0, -0.14, -0.01), "Chest": (12, 0, 0), "Head": (-14, 0, 0), "Jaw": (38, 0, 0), "Throat*": (0.74, 0.72, 0.72)}),
        (0.86, {"Hips@": (0, -0.05, -0.02), "Hips": (2, 0, 0), "Chest": (4, 0, 0), "Head": (6, 0, 0), "Jaw": (6, 0, 0), "Stem": (-6, 0, 0), "Fan": (-6, 0, 0), "Throat*": (1.05, 1.05, 1.05), "Fan*": (1, 1, 1),
                "LeafL": (0, 0, -6), "LeafR": (0, 0, 6)}),
        (1.10, I),
    ], lag={"Fan": 0.03, "LeafL": 0.03, "LeafR": 0.03})
    hit = Clip("Hit", 0.42, [
        (0.0, I),
        (0.07, {"Hips@": (0.02, 0.09, -0.06), "Hips": (-10, 8, 4), "Chest": (-10, 8, 4), "Head": (-12, 10, 8), "Jaw": (24, 0, 0), "Throat*": (0.85, 0.85, 0.85), "Stem": (22, 0, -10), "Fan": (22, 0, -10),
                "LeafL": (0, 0, 24), "LeafR": (0, 0, -24)}),
        (0.18, {"Hips@": (0.01, 0.07, -0.09), "Hips": (6, 4, 0), "Chest": (6, 3, 0), "Head": (8, 2, 0), "Jaw": (4, 0, 0), "Stem": (-14, 0, 4), "Fan": (-16, 0, 5), "Throat*": (1.08, 1.08, 1.08),
                "LeafL": (0, 0, -14), "LeafR": (0, 0, 14)}),
        (0.42, I),
    ], lag={"Fan": 0.03})
    down = {"Hips@": (0, 0.02, -0.17), "Hips": (0, 0, 0), "Chest": (10, 0, 0), "Head": (16, 10, 6), "Jaw": (20, 0, 0), "Throat*": (0.70, 0.70, 0.42), "Throat@": (0, 0, 0.02), "Stem": (-42, 0, 34), "Fan": (-34, 0, 40),
            "Fan*": (0.84, 0.84, 0.94), "LeafL": (0, 0, 34), "LeafR": (0, 0, -34), "fL": (0.12, -0.10, 0), "fR": (-0.14, -0.04, 0), "hL": (0.14, 0.06, 0), "hR": (-0.12, 0.08, 0)}
    death = Clip("Death", 1.25, [
        (0.0, I),
        (0.10, {"Hips@": (0, 0.06, 0.03), "Hips": (-10, 0, 0), "Chest": (-12, 0, 0), "Head": (-18, 0, 0), "Jaw": (30, 0, 0), "Throat*": (1.3, 1.3, 1.3), "Fan*": (1.12, 1.12, 1.05), "LeafL": (0, 0, -30), "LeafR": (0, 0, 30)}),
        (0.32, {"Hips@": (0, 0.03, 0.04), "Hips": (6, 0, 6), "Chest": (4, 0, 6), "Head": (-10, 0, 10), "Jaw": (36, 0, 0), "Throat*": (1.45, 1.45, 1.4), "Stem": (8, 0, -10), "Fan": (8, 0, -14)}),
        (0.56, dict(down)),
        (0.66, dict(down, **{"Hips@": (0, 0.02, -0.145), "Head": (6, 10, 4), "Fan": (-24, 0, 30)})),
        (0.80, dict(down)), (1.25, dict(down)),
    ], lag={"Stem": 0.05, "Fan": 0.09, "LeafL": 0.05, "LeafR": 0.05})
    return [Clip("Idle", 2.6, [(0, I)], loop=True, fn=idle), Clip("Run", 0.64, [(0, I)], loop=True, fn=run), attack, hit, death]
