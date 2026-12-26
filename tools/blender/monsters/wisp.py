"""Wisp: the flame of a broken trail lantern. It still wears the iron cap, and the cage bars circle it like teeth."""
import math

from beast import *  # noqa: F401,F403
from kit import Builder, ball, hull, lathe, loft, patch, prism, sweep

CELL = (1.7, 1.6)
SHADING = dict(ao=0.30, up=0.06)
CZ = 0.56      # centre of the face


def flame(b):
    """Teardrop body: a pale core inside three wrapping tongues."""
    def w(p):
        t = smooth(0.40, 0.26, p.z)
        u = smooth(0.24, 0.12, p.z)
        return {"Body": 1 - t, "Tail1": t * (1 - u), "Tail2": t * u}
    n = 14
    rows = [(0.02, 0.004, 0.10), (0.08, 0.030, 0.075), (0.15, 0.062, 0.045), (0.23, 0.104, 0.020), (0.32, 0.158, 0.006), (0.42, 0.206, 0.0), (0.52, 0.232, 0.0), (0.62, 0.226, 0.0), (0.71, 0.190, 0.0), (0.775, 0.130, 0.0), (0.80, 0.05, 0)]
    rings = []
    for z, r, dy in rows:
        rings.append([V((r * S(TAU * i / n + z * 1.5) * (1 + 0.05 * C(3 * TAU * i / n)), dy - r * 0.94 * C(TAU * i / n + z * 1.5), z)) for i in range(n)])
    core = b.add(kit.stitch(rings), "e_cyan", w, name="flame", angle=80, shade=0.56, grad=("z", 0.34, -0.12), ao=0)
    # wrapping tongues in deeper blue
    for k in range(6):
        a0 = TAU * k / 6 + 0.25
        pts, rad = [], []
        for j in range(6):
            t = j / 5
            z = lerp(0.20, 0.76 + 0.10 * (k % 2), t)
            r = lerp(0.092, 0.248, S(math.pi * min(1, t * 0.72 + 0.06))) + 0.006
            a = a0 + 0.95 * t
            if j == 5:
                r += 0.075
            pts.append(V((r * S(a), 0.015 * (1 - t) - r * 0.94 * C(a), z)))
            rad.append(((0.010, 0.052, 0.070, 0.062, 0.040, 0.001)[j], (0.010, 0.020, 0.024, 0.022, 0.018, 0.001)[j]))
        front = abs(math.sin((a0 + 0.95 * .6) / 2)) < 0.36
        if front:
            continue
        up = pts[2] - V((0, 0, pts[2].z))
        b.add(sweep(pts, rad, sec=kit.DIAMOND, up=up, sub=1), "e_blue", w, name="flame", angle=50, shade=0.34, grad=("z", -0.12, 0.45), ao=0)
    return core


def face(b, core):
    """Hollow dark eyes and a stitched, crooked grin burnt into the light."""
    o = (0, -1.0, CZ)
    for s, L in ((1, 1.0), (-1, 0.90)):
        eye = [(s * 0.030, -0.018), (s * 0.052, 0.036 * L), (s * 0.098, 0.064 * L), (s * 0.126, 0.048 * L), (s * 0.120, 0.000), (s * 0.086, -0.034 * L)]
        b.decal([core], eye, "ink", origin=o, eps=0.010, shade=0.25)
        b.decal([core], [(s * 0.082 + 0.017 * C(q), 0.012 + 0.017 * S(q)) for q in [TAU * i / 6 for i in range(6)]], "e_yellow", origin=o, eps=0.016, spread=(1.0,), shade=0.62)
    n = 8
    up, lo = [], []
    for i in range(n + 1):
        x = lerp(-0.105, 0.105, i / n)
        c = 0.055 * (x / 0.105) ** 2 - 0.095
        up.append((x, c + (0.011 if i % 2 else 0.026) * (1 if 0 < i < n else 0)))
        lo.append((x, c - (0.018 if i % 2 else 0.036) * (1 - (2 * i / n - 1) ** 4)))
    b.decal([core], up + lo, "ink", faces=[(i, n + 1 + i, n + 2 + i, i + 1) for i in range(n)], origin=o, eps=0.010, shade=0.25)


def cap(b):
    """Lantern lid with a carrying ring, tilted like a hat."""
    m = Matrix.Translation((0.012, 0.012, 0.770)) @ Matrix.Rotation(math.radians(-9), 4, "X") @ Matrix.Rotation(math.radians(8), 4, "Y")

    def put(g, c, w="Cap", **k):
        b.add(g.xf(m), c, w, name="cap", **k)
    put(lathe([(0.180, -0.030), (0.255, -0.022), (0.262, 0.002), (0.236, 0.018), (0.160, 0.068), (0.112, 0.120), (0.108, 0.140), (0.124, 0.146), (0.124, 0.166), (0.070, 0.190), (0.020, 0.200)], 8), "iron", angle=28, shade=0.58,
        grad=("z", -0.08, 0.10))
    for r, z in ((0.258, -0.010), (0.124, 0.156)):
        put(lathe([(r - 0.004, -0.013), (r + 0.010, 0.0), (r - 0.004, 0.013)], 8, closed=True).move(z=z), "brass", angle=30, shade=0.55)
    for i in range(8):  # rivets on the corners
        a = TAU * i / 8
        put(ball(0.012, 0.012, 0.010, 5, 3).move(0.215 * S(a), 0.215 * C(a), 0.032), "gold", shade=0.6)
    for i in range(4):  # vents glowing from inside
        a = TAU * (i + 0.5) / 4 + TAU / 16
        d = V((S(a), C(a), 0.62)).normalized()
        put(prism([(-0.022, -0.012), (0.022, -0.012), (0.014, 0.014), (-0.014, 0.014)], 0.010).rot("X", 90).xf(kit.frame((0.148 * S(a), 0.148 * C(a), 0.094), d, (C(a), -S(a), 0))), "e_cyan", angle=0, shade=0.6, ao=0)
    ring = [V((0.066 * S(t), 0, 0.066 * C(t))) for t in [TAU * i / 10 for i in range(10)]]
    put(sweep(ring, [0.012] * 10, n=5, up=(0, 1, 0), closed=True).move(z=0.252), "brass", "Ring", angle=60, shade=0.55)
    put(lathe([(0.022, 0.186), (0.026, 0.198), (0.014, 0.212)], 6), "brass", angle=40)


def bars(b):
    """Four cage bars and two chain ends orbiting on the Cage bone."""
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        c = V((0.340 * S(a), 0.340 * C(a), 0.0))
        out = V((S(a), C(a), 0))
        bone = "Bar%d" % (i + 1)
        o = c + V((0, 0, CZ - 0.02))
        L = (0.20, 0.145)[i % 2]  # opposite bars match, so half a turn of the cage repeats
        pts = [o + V((0, 0, -L)) - out * 0.045, o + V((0, 0, -L * 0.45)) + out * 0.012, o + V((0, 0, L * 0.45)) + out * 0.012, o + V((0, 0, L)) - out * 0.045]
        b.add(sweep(pts, [(0.017, 0.015), (0.023, 0.018), (0.023, 0.018), (0.017, 0.015)], sec=kit.section(6, 3), up=out), "iron", bone, name="bar", angle=30, shade=0.62)
        b.add(sweep([pts[0], pts[0] + (pts[0] - pts[1]) * 0.42 - out * 0.016], [(0.017, 0.015), (0.001, 0.001)], sec=kit.section(6, 3), up=out), "e_ember" if i % 2 else "iron", bone, name="bar", angle=20, shade=0.45)
        for z in (-0.4, 0.4):
            b.add(lathe([(0.022, -0.012), (0.030, 0.0), (0.022, 0.012)], 6, closed=True).move(*(o + V((0, 0, L * z)) + out * 0.012)), "brass", bone, name="bar", angle=30, shade=0.55)


def hands(b):
    """Two little flame mitts that hover beside the body."""
    for s in (1, -1):
        bone = "HandL" if s > 0 else "HandR"
        c = V((s * 0.335, -0.115, 0.440))
        b.add(ball(0.056, 0.050, 0.052, 8, 6).move(*c), "e_cyan", bone, name="hand", angle=70, shade=0.55, grad=("z", 0.2, -0.05), ao=0)
        for i, (dx, dz, L) in enumerate(((-0.030, 0.030, 0.080), (0.0, 0.045, 0.092), (0.030, 0.030, 0.080))):  # claws forward
            p = c + V((dx, -0.036, dz * 0.4))
            b.add(sweep([p, p + V((dx * 0.35, -L * 0.55, 0.022)), p + V((dx * 0.5, -L, -0.012))], [(0.020, 0.018), (0.016, 0.015), (0.001, 0.001)], n=5, up=(0, 0, 1)), "e_cyan", bone, name="hand", angle=60, shade=0.45,
                  grad=("y", 0.0, 0.35), ao=0)
        b.add(sweep([c + V((0, 0.030, 0.0)), c + V((s * 0.020, 0.100, 0.024)), c + V((s * 0.010, 0.190, 0.002))], [(0.040, 0.036), (0.026, 0.022), (0.001, 0.001)], n=6, up=(0, 0, 1)), "e_blue", bone, name="hand", angle=60,
              shade=0.36, ao=0)


def build():
    b = Builder("wisp")
    core = flame(b)
    face(b, core)
    cap(b)
    bars(b)
    hands(b)
    # sparks falling off the tail
    for i, (x, y, z, r) in enumerate(((0.075, 0.10, 0.150, 0.020), (-0.065, 0.15, 0.085, 0.016), (0.030, 0.18, 0.030, 0.012))):
        b.add(kit.rock(4 + i, r, r, r * 1.5, n=8, bevel=0, jitter=0).move(x, y, z), "e_blue", "Tail2", name="spark", angle=0, shade=0.55, ao=0)
    bones = {
        "Root": ((0, 0, 0), (0, 0.2, 0), None), "Body": ((0, 0, CZ), (0, 0, CZ + 0.2), "Root"), "Front": ((0, -0.22, CZ), (0, -0.32, CZ), "Body"),
        "Cap": ((0, 0.012, 0.760), (0, 0.012, 0.95), "Body"), "Ring": ((0.030, 0.035, 0.955), (0.030, 0.035, 1.05), "Cap"),
        "Tail1": ((0, 0.010, 0.330), (0, 0.030, 0.200), "Body"), "Tail2": ((0, 0.030, 0.200), (0, 0.090, 0.040), "Tail1"),
        "Cage": ((0, 0, CZ - 0.02), (0, 0, CZ + 0.15), "Root"), "HandL": ((0.335, -0.115, 0.440), (0.335, -0.25, 0.440), "Body"), "HandR": ((-0.335, -0.115, 0.440), (-0.335, -0.25, 0.440), "Body"),
    }
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        p = V((0.340 * S(a), 0.340 * C(a), CZ - 0.02))
        bones["Bar%d" % (i + 1)] = (p, p + V((0, 0, 0.12)), "Cage")
    skel = Ghost(bones)
    skel.upright = ("Body", "Tail1", "Tail2")
    skel.flat = {k: "Root" for k in ("Front", "Cap", "Tail1", "Tail2", "HandL", "HandR")}
    return b, skel, clips()


class Ghost(Beast):
    """Channels: float (x, y, z), sq (squash of the flame), orbit (degrees), spread (cage radius factor), tip (cage bar tilt),
    fall (0..1: iron parts drop to the ground)."""

    def solve(self, p, over=None):
        q = dict(p)
        fl = V(q.pop("float", (0, 0, 0)))
        sq, orbit = q.pop("sq", (1,))[0], q.pop("orbit", (0,))[0]
        spread, tip, fall = q.pop("spread", (1,))[0], q.pop("tip", (0,))[0], q.pop("fall", (0,))[0]
        q["Body@"] = tuple(fl)
        k = 1 / math.sqrt(max(sq, 0.02))
        grow = q.pop("grow", (1,))[0]
        q["Body*"] = (k * grow, k * grow, sq * grow)
        for t in ("Tail1", "Tail2"):
            q[t + "*"] = q["Body*"]
        for h in ("HandL", "HandR"):
            q[h + "*"] = (grow,) * 3
            q[h + "@"] = tuple(V(q.get(h + "@", (0, 0, 0))))
        q["Cage@"] = tuple(fl * 1.0)
        q["Cage"] = (0, orbit, 0)
        out = Skeleton.solve(self, q, over)
        cr, cp, _ = out["Cage"]
        for i in range(4):  # bars keep upright, bob in turn and may fly apart or drop
            b = "Bar%d" % (i + 1)
            a = TAU * (i + 0.5) / 4
            o = V((S(a), C(a), 0))
            ang = math.radians(orbit) + TAU * i / 4
            pos = cp + cr @ (o * 0.340 * spread) + V((0, 0, 0.022 * S(2 * ang)))
            ax = V((C(a), -S(a), 0))
            r = cr @ Matrix.Rotation(math.radians(tip + 90 * fall), 3, ax)
            pos.z = lerp(pos.z, 0.025, min(1.0, max(0.0, fall)) ** 2)
            out[b] = (r, pos, V((1, 1, 1)))
        c = q.get("drop", (0,))[0]
        if c:  # the lid lands on the ground, slightly tilted
            r, pos, s = out["Cap"]
            end = V((0.03, -0.02, 0.045))
            out["Cap"] = (euler((8 * c, 25 * c, 6 * c)), pos.lerp(end, c), s)
            rr = self.bones["Ring"][0] - self.bones["Cap"][0]
            out["Ring"] = (out["Cap"][0] @ euler(q.get("Ring", (0, 0, 0))), out["Cap"][1] + out["Cap"][0] @ rr, V((1, 1, 1)))
        return out


def clips():
    I = {"float": (0, 0, 0.04), "sq": 1.0, "grow": 1.0, "orbit": 0.0, "spread": 1.0, "tip": 0.0, "fall": 0.0, "drop": 0.0, "Body": (0, 0, 0), "Cap": (0, 0, 0), "Cap@": (0, 0, 0), "Ring": (0, 0, 0), "Tail1": (0, 0, 0),
         "Tail2": (0, 0, 0), "HandL@": (0, 0, 0), "HandR@": (0, 0, 0), "HandL": (0, 0, 0), "HandR": (0, 0, 0)}

    def lick(p, a, amp=1.0):
        add3(p, "Tail1", (6 * amp * S(a), 0, 9 * amp * S(a - 0.5)))
        add3(p, "Tail2", (10 * amp * S(a - 0.9), 0, 16 * amp * S(a - 1.5)))

    def idle(t, p):
        a = TAU * t / 2.4
        add3(p, "float", (0.020 * S(a), 0, 0.045 * S(a)))
        p["sq"] = (1 + 0.035 * S(3 * a) + 0.03 * S(a - .8),)
        p["orbit"] = (180 * t / 2.4,)
        add3(p, "Body", (2 * S(a), 5 * S(a - .4), 3 * S(a)))
        add3(p, "Cap", (3 * S(a - 1.0), 0, 4 * S(a - .8)))
        add3(p, "Cap@", (0, 0, 0.012 * max(0, S(a - 2.6))))
        add3(p, "Ring", (14 * S(a - 1.4), 0, 0))
        add3(p, "HandL@", (0.01 * S(a), 0, 0.028 * S(a - 1.0)))
        add3(p, "HandR@", (-0.01 * S(a), 0, 0.028 * S(a - 2.0)))
        lick(p, 2 * a)

    def run(t, p):
        a = TAU * t / 0.6
        add3(p, "float", (0.030 * S(a), 0, 0.028 * S(2 * a)))
        p["Body"] = (24, 0, 6 * S(a))
        p["sq"] = (1.06 + 0.04 * S(2 * a),)
        p["orbit"] = (180 * t / 0.6,)
        p["spread"] = (0.92,)
        p["tip"] = (-10,)
        add3(p, "Cap", (-14 + 4 * S(2 * a - 1), 0, 4 * S(a - 1)))
        add3(p, "Ring", (-42 + 12 * S(2 * a - 1.4), 0, 0))
        p["HandL@"], p["HandR@"] = (-0.03, 0.17 + 0.03 * S(a), 0.03 * S(a)), (0.03, 0.17 + 0.03 * S(a + 3.1), 0.03 * S(a + 3.1))
        add3(p, "Tail1", (22, 0, 0))
        add3(p, "Tail2", (20, 0, 0))
        lick(p, 2 * a, 0.8)
    attack = Clip("Attack1", 1.10, [  # pulls everything in, cage bars clamp round it, then bursts forward
        (0.0, I),
        (0.18, {"float": (0, 0.06, 0.08), "sq": 1.12, "Body": (-10, 0, 0), "spread": 1.25, "tip": 12, "orbit": 40.0, "HandL@": (0.05, 0.08, 0.20), "HandR@": (-0.05, 0.08, 0.20)}),
        (0.46, {"float": (0, 0.14, 0.06), "sq": 0.80, "grow": 0.94, "Body": (-16, 0, 0), "spread": 0.80, "tip": -10, "orbit": 400.0, "Cap@": (0, 0, -0.03), "Cap": (8, 0, 0), "HandL@": (-0.12, 0.02, 0.22), "HandR@": (0.12, 0.02, 0.22),
                "Tail1": (-14, 0, 0)}),
        (0.54, {"float": (0, 0.15, 0.06), "sq": 0.77, "grow": 0.93, "orbit": 450.0, "spread": 0.78}),
        (0.63, {"float": (0, -0.20, 0.05), "sq": 1.20, "grow": 1.10, "Body": (26, 0, 0), "spread": 1.65, "tip": 38, "orbit": 500.0, "Cap@": (0, 0.04, 0.14), "Cap": (-26, 0, 0), "Ring": (-50, 0, 0), "HandL@": (0.03, -0.24, 0.02),
                "HandR@": (-0.03, -0.24, 0.02), "Tail1": (26, 0, 0), "Tail2": (20, 0, 0)}),
        (0.72, {"float": (0, -0.22, 0.04), "sq": 1.10, "grow": 1.06, "Body": (20, 0, 0), "spread": 1.60, "tip": 34, "orbit": 520.0, "Cap@": (0, 0.03, 0.10), "HandL@": (0.04, -0.22, 0.0), "HandR@": (-0.04, -0.22, 0.0)}),
        (0.90, {"float": (0, -0.06, 0.02), "sq": 0.94, "grow": 1.0, "Body": (-3, 0, 0), "spread": 1.05, "tip": -4, "orbit": 535.0, "Cap@": (0, 0, -0.015), "Cap": (5, 0, 0), "Ring": (16, 0, 0), "Tail1": (-6, 0, 0), "Tail2": (-6, 0, 0)}),
        (1.10, dict(I, orbit=540.0)),
    ], lag={"Cap@": 0.015, "Tail2": 0.05})
    hit = Clip("Hit", 0.40, [
        (0.0, I),
        (0.06, {"float": (0.02, 0.15, 0.02), "sq": 0.78, "Body": (-26, 12, 8), "spread": 1.38, "tip": 24, "orbit": -20.0, "Cap@": (0, -0.02, 0.10), "Cap": (20, 0, -14), "Ring": (40, 0, 0), "HandL@": (0.05, -0.04, 0.10),
                "HandR@": (-0.05, -0.04, 0.10), "Tail1": (-26, 0, 0), "Tail2": (-26, 0, 0)}),
        (0.18, {"float": (0.01, 0.08, 0.06), "sq": 1.12, "Body": (8, 4, -3), "spread": 0.95, "tip": -6, "orbit": -8.0, "Cap@": (0, 0, -0.01), "Cap": (-6, 0, 4), "Ring": (-14, 0, 0), "Tail1": (12, 0, 0), "Tail2": (16, 0, 0)}),
        (0.40, I),
    ], lag={"Tail2": 0.03, "Ring": 0.03})
    death = Clip("Death", 1.30, [  # flares, gutters out, and the iron clatters down
        (0.0, I),
        (0.10, {"float": (0, 0.06, 0.08), "sq": 0.90, "grow": 1.05, "Body": (-14, 0, 6), "spread": 1.2, "tip": 10, "orbit": 30.0}),
        (0.26, {"float": (0, 0.04, 0.14), "sq": 1.30, "grow": 1.14, "Body": (4, 0, -4), "spread": 1.5, "tip": 26, "orbit": 120.0, "fall": 0.0, "Cap@": (0, 0, 0.16), "drop": 0.0, "HandL@": (0.10, 0, 0.18), "HandR@": (-0.10, 0, 0.18)}),
        (0.50, {"float": (0, 0, -0.30), "sq": 0.80, "grow": 0.36, "spread": 1.45, "tip": 0, "orbit": 160.0, "fall": 0.72, "drop": 0.55, "Cap@": (0, 0, 0.05), "HandL@": (0.02, 0, -0.10), "HandR@": (-0.02, 0, -0.10)}),
        (0.62, {"float": (0, 0, -0.36), "sq": 0.7, "grow": 0.20, "spread": 1.35, "fall": 1.0, "drop": 1.0, "orbit": 166.0}),
        (0.70, {"float": (0, 0, -0.42), "grow": 0.10, "fall": 0.94, "drop": 0.90, "Ring": (40, 0, 0)}),
        (0.80, {"float": (0, 0, -0.46), "sq": 0.7, "grow": 0.02, "fall": 1.0, "drop": 1.0, "Cap@": (0, 0, 0), "Ring": (70, 0, 0)}),
        (1.30, {"float": (0, 0, -0.46), "sq": 0.7, "grow": 0.02, "spread": 1.35, "tip": 0, "orbit": 168.0, "fall": 1.0, "drop": 1.0, "Cap@": (0, 0, 0), "Ring": (74, 0, 0), "Body": (0, 0, 0), "HandL@": (0, 0, 0), "HandR@": (0, 0, 0)}),
    ])
    return [Clip("Idle", 2.4, [(0, I)], loop=True, fn=idle), Clip("Run", 0.6, [(0, I)], loop=True, fn=run), attack, hit, death]
