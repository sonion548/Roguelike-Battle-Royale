"""Gloop: a bog jelly that swallows travellers' gear. A knight's lost sword still sticks out of its head."""
import math

from beast import *  # noqa: F401,F403
from kit import Builder, ball, box, lathe, loft, patch, prism, sweep

CELL = (1.9, 1.7)
SHADING = dict(ao=0.35, up=0.16)
SEAT = V((0.055, 0.075, 0.80))
SKY = {"Base": 0.06, "Mid": 0.40, "Top": 0.74}


def radius(z, a):
    """Outline: heavy skirt with drips, soft waist, leaning crown."""
    prof = [(0.0, 0.50), (0.04, 0.545), (0.12, 0.515), (0.24, 0.462), (0.40, 0.442), (0.55, 0.405), (0.68, 0.335), (0.78, 0.235), (0.85, 0.120), (0.872, 0.012)]
    for (z0, r0), (z1, r1) in zip(prof, prof[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            r = lerp(r0, r1, t)
            break
    else:
        r = 0.012
    drip = 0.075 * (0.5 + 0.5 * C(a * 7 + 0.5)) ** 1.5 * (1 - smooth(0.02, 0.26, z))
    lump = 0.030 * S(a * 3 + 1.3 + z * 5) * smooth(0.05, 0.3, z) * (1 - smooth(0.6, 0.85, z))
    return r + drip + lump - 0.02 * (1 - smooth(0.0, 0.2, z))


def skin(z, a, out=0.0):
    r = radius(z, a) + out
    lean = 0.050 * smooth(0.3, 0.9, z)
    return V((S(a) * r + 0.035 * smooth(0.4, 0.9, z), -C(a) * r * 0.94 + lean, z))


def w_body(p):
    a, b = smooth(0.10, 0.34, p.z), smooth(0.46, 0.74, p.z)
    return {"Base": 1 - a, "Mid": a * (1 - b), "Top": b}


def build():
    b = Builder("gloop")
    zs = [0.0, 0.035, 0.09, 0.17, 0.27, 0.38, 0.49, 0.59, 0.68, 0.75, 0.81, 0.85, 0.872]
    n = 28
    rings = [[skin(z, TAU * i / n) for i in range(n)] for z in zs]
    body = b.add(kit.stitch(rings), "cloth_teal", w_body, name="body", angle=60, shade=0.46, grad=("z", -0.30, 0.20))
    # glossy streaks and bubbles
    for a0, a1, z0, z1, w in ((-0.95, -0.60, 0.50, 0.70, 0.030), (0.98, 1.10, 0.52, 0.66, 0.018), (2.3, 2.7, 0.46, 0.68, 0.030), (-2.4, -2.2, 0.50, 0.64, 0.020)):
        line = [skin(lerp(z0, z1, t), lerp(a0, a1, t ** 1.4), -0.004) for t in (0, .25, .5, .75, 1)]
        b.add(sweep(line, [(w * 0.62, 0.009), (w, 0.010), (w * 1.02, 0.010), (w * 0.92, 0.010), (w * 0.55, 0.009)], n=6, dome=0.9, up=skin(0.6, a0) - V((0, 0, 0.6))), "white", w_body, name="gloss", angle=60,
              shade=0.75, ao=0)
    for i, (a, z, r) in enumerate(((1.25, 0.30, 0.055), (1.55, 0.44, 0.036), (-1.45, 0.24, 0.048), (-1.15, 0.40, 0.030), (2.6, 0.26, 0.060), (3.1, 0.42, 0.040), (-2.7, 0.30, 0.050), (0.62, 0.70, 0.034))):
        b.add(ball(r, r, r, 8, 5).move(*skin(z, a, -r * 0.25)), "toxic", w_body, name="bubble", shade=0.62, grad=("z", -0.1, 0.2))
    face(b, body)
    loot(b)
    sword(b)
    bones = {
        "Root": ((0, 0, 0), (0, 0.2, 0), None), "Base": ((0, 0, 0.06), (0, 0, 0.30), "Root"), "Mid": ((0, 0, 0.40), (0, 0, 0.62), "Root"), "Top": ((0.02, 0.03, 0.74), (0.03, 0.05, 0.95), "Root"),
        "Head": ((0, -0.40, 0.44), (0, -0.55, 0.44), "Root"), "Mouth": ((0, -0.42, 0.315), (0, -0.56, 0.315), "Head"),
        "EyeL": ((0.165, -0.345, 0.560), (0.165, -0.5, 0.560), "Head"), "EyeR": ((-0.150, -0.365, 0.540), (-0.150, -0.5, 0.540), "Head"),
        "Sword": (tuple(SEAT), tuple(SEAT + V((0.05, 0.05, 0.2))), "Top"),
    }
    skel = Jelly(bones)
    skel.upright = ("Base", "Mid", "Top", "Mouth", "EyeL", "EyeR")
    skel.flat = {"Sword": "Root"}
    return b, skel, clips()


def face(b, body):
    # wide grin: dark mouth, tongue, uneven teeth, all on one bone that opens and shuts
    n = 9
    up = [(lerp(-0.215, 0.215, i / n), 0.052 - 0.062 * (1 - (2 * i / n - 1) ** 2) + 0.030 * abs(2 * i / n - 1) ** 3) for i in range(n + 1)]
    lo = [(lerp(-0.215, 0.215, i / n), 0.050 - 0.170 * (1 - (2 * i / n - 1) ** 2) ** 0.75) for i in range(n + 1)]
    pts, faces = up + lo, [(i, n + 1 + i, n + 2 + i, i + 1) for i in range(n)]
    o = (0, -1.2, 0.315)
    b.decal([body], pts, "navy", faces=faces, origin=o, eps=0.014, shade=0.05)
    b.w[-len(set(sum(faces, ()))):] = [{"Mouth": 1.0}] * len(set(sum(faces, ())))
    k = len(b.v)
    tongue = [(0.085 * C(t) + 0.02, -0.062 + 0.034 * S(t)) for t in [TAU * i / 8 for i in range(8)]]
    b.decal([body], tongue, "flesh", origin=o, eps=0.018, shade=0.55)
    b.w[k:] = [{"Mouth": 1.0}] * (len(b.v) - k)
    for x, h, w in ((-0.120, 0.060, 0.030), (-0.050, 0.042, 0.026), (0.078, 0.066, 0.032), (0.140, 0.040, 0.024)):  # upper teeth
        u = (x + 0.215) / 0.43
        z = 0.315 + 0.052 - 0.062 * (1 - (2 * u - 1) ** 2) + 0.030 * abs(2 * u - 1) ** 3
        a = math.asin(max(-1, min(1, x / 0.45)))
        g = prism([(-w, 0.012), (-w * 0.75, -h * 0.55), (0, -h), (w * 0.75, -h * 0.55), (w, 0.012)], 0.028, 0.006).rot("Z", math.degrees(a)).move(*(skin(z, a, 0.014)))
        b.add(g, "bone", "Mouth", name="teeth", angle=25, shade=0.62)
    for x, h, w in ((-0.080, 0.044, 0.026), (0.020, 0.036, 0.024)):
        z = 0.315 + 0.050 - 0.170 * (1 - (x / 0.215) ** 2) ** 0.75
        a = math.asin(x / 0.45)
        b.add(prism([(-w, -0.010), (w, -0.010), (w * 0.7, h * 0.6), (0, h), (-w * 0.7, h * 0.6)], 0.026, 0.006).rot("Z", math.degrees(a)).move(*skin(z, a, 0.014)), "bone", "Mouth", name="teeth",
              angle=25, shade=0.60)
    # mismatched eyes bulging out of the jelly, heavy lids
    for bone, p, r, look in (("EyeL", V((0.165, -0.345, 0.560)), 0.098, (-0.10, -0.02)), ("EyeR", V((-0.150, -0.365, 0.540)), 0.074, (0.14, -0.04))):
        b.add(ball(r, r * 0.9, r, 12, 8).move(*p), "white", bone, name="eye", shade=0.50, grad=("z", -0.16, 0.06), ao=0.4)
        d = V((p.x * 0.35 + look[0] * 0.3, -1, look[1])).normalized()
        m = kit.frame(p + d * r * 0.86, d)
        b.add(lathe([(r * 0.50, 0.0), (r * 0.47, r * 0.10), (r * 0.001, r * 0.16)], 10).xf(m), "black", bone, name="eye", shade=0.4, ao=0)
        b.add(ball(r * 0.15, r * 0.15, r * 0.05, 6, 3).move(r * 0.17, r * 0.19, r * 0.13).xf(m), "white", bone, name="eye", shade=0.9, ao=0)

        def lid(u, v, p=p, r=r):
            a, e = lerp(-1.75, 1.75, u), lerp(1.45, 0.52 + 0.36 * (1 if p.x > 0 else -1) * (2 * u - 1), v)
            q = 1.10 * r
            return p + V((q * S(a) * C(e), -q * 0.92 * C(a) * C(e), q * S(e)))
        b.add(patch(lid, 8, 3, 0.012, 0, away=p), "cloth_teal", bone, name="lid", angle=60, shade=0.30)


def loot(b):
    """Things it has swallowed, half out of the jelly: coins and a bone."""
    for a, z, tilt, r in ((-0.95, 0.165, 24, 0.058), (-0.72, 0.105, -14, 0.052), (1.05, 0.135, 20, 0.058), (2.05, 0.36, -30, 0.055), (2.35, 0.20, 12, 0.058)):
        p = skin(z, a, 0.004)
        d = V((S(a), -C(a), 0.15 + tilt * 0.01)).normalized()
        b.add(lathe([(r * 0.70, 0.022), (r * 0.76, 0.012), (r, 0.012), (r, -0.012)], 10).xf(kit.frame(p, d)), "gold", w_body, name="loot", angle=25, shade=0.60)
    p, d = skin(0.33, -2.05, 0.0), V((-0.80, 0.45, 0.42)).normalized()
    m = kit.frame(p - d * 0.05, d)
    b.add(sweep([(0, 0, 0), (0, 0, 0.17)], [0.022, 0.020], n=6).xf(m), "bone", "Mid", name="loot", angle=50, shade=0.55)
    for x in (0.022, -0.022):
        b.add(ball(0.030, 0.026, 0.030, 7, 5).move(x, 0, 0.180).xf(m), "bone", "Mid", name="loot", shade=0.60)


def sword(b):
    m = kit.frame(SEAT, V((0.30, 0.34, 1)), (1, 0, -0.3))

    def put(g, c, **k):
        b.add(g.scale(1.3).xf(m), c, "Sword", name="sword", **k)
    put(prism([(-0.040, -0.12), (0.040, -0.12), (0.040, 0.10), (-0.040, 0.10)], 0.022, 0.009), "steel", angle=15, shade=0.6)
    put(prism([(-0.115, 0.118), (-0.120, 0.088), (-0.04, 0.092), (0.04, 0.092), (0.120, 0.088), (0.115, 0.118), (0.04, 0.126), (-0.04, 0.126)], 0.044, 0.010), "gold", angle=25)
    put(lathe([(0.016, 0.12), (0.020, 0.15), (0.017, 0.20), (0.020, 0.225)], 7), "cloth_red", angle=40)
    put(lathe([(0.014, 0.222), (0.030, 0.238), (0.030, 0.258), (0.012, 0.275)], 7), "gold", angle=30)


class Jelly(Beast):
    """Channels: h squash (1 = rest), ht extra squash of the crown, w width, lean (x, y) at the top, hop height,
    mouth (open, wide), eyes (scale z), stab (sword pitch, roll)."""

    def solve(self, p, over=None):
        h, w = p.get("h", (1,))[0], p.get("w", (1,))[0]
        ht = p.get("ht", (1,))[0]
        lx, ly = p.get("lean", (0, 0))
        fwd, hop = p.get("go", (0, 0))
        q = {}
        sx = w / math.sqrt(max(h, 0.05))

        def at(v):
            """Where the jelly moves a rest point."""
            k = max(0.0, v[2]) / 0.9
            top = smooth(0.5, 0.9, v[2])
            hh = h * lerp(1, ht, top)
            s = sx * lerp(1, 1 / math.sqrt(max(ht, 0.05)), top)
            return V((v[0] * s + lx * k ** 1.4, v[1] * s + ly * k ** 1.4 - fwd, v[2] * hh + hop)), hh, s
        for bone in ("Base", "Mid", "Top"):
            r0 = self.bones[bone][0]
            c, hh, s = at(r0)
            q[bone + "@"] = tuple(c - r0)
            q[bone + "*"] = (s, s, hh)
            k = r0.z / 0.9
            q[bone] = (-math.degrees(math.atan2(ly * 1.4 * k ** .4, 0.9 * h)) * 0.8, 0, -math.degrees(math.atan2(lx * 1.4 * k ** .4, 0.9 * h)) * 0.8)
        r0 = self.bones["Head"][0]
        c, hh, s = at(r0)
        q["Head@"] = tuple(c - r0 + V((0, -0.55 * max(0.0, ly) - 0.10 * max(0.0, 1 - h) * w, 0)))
        tilt = -math.degrees(math.atan2(ly * 1.3, 0.9 * h)) * 0.7
        q["Head"] = (tilt, 0, 0)
        mo, mw = p.get("mouth", (0.62, 1.0))
        ez = p.get("eyes", (1,))[0]
        for k in ("EyeL", "EyeR", "Mouth"):
            r1 = self.bones[k][0]
            c1 = at(r1)[0]
            q[k + "@"] = tuple(euler(q["Head"]).transposed() @ (c1 - c) - (r1 - r0))
            q[k + "*"] = (1, 1, ez) if k != "Mouth" else (mw * s, 1.0, mo)
        a = p.get("stab", (0, 0))
        q["Sword"] = (a[0], 0, a[1])
        return Skeleton.solve(self, q, over)


def clips():
    I = dict(h=1.0, ht=1.0, w=1.0, lean=(0, 0), go=(0, 0), mouth=(0.62, 1.0), eyes=1.0, stab=(0, 0))
    LAG = {"ht": 0.05, "stab": 0.06, "eyes": 0.02}

    def idle(t, p):
        a = TAU * t / 1.8
        p["h"] = (1 + 0.055 * S(a),)
        p["ht"] = (1 + 0.050 * S(a - 1.1),)
        p["lean"] = (0.040 * S(a - 0.5), 0.018 * S(2 * a))
        p["stab"] = (3 * S(a - 1.4), 5 * S(a - 1.6))
        p["mouth"] = (0.62 + 0.08 * S(a - 0.6), 1.0)
    run = Clip("Run", 0.70, [
        (0.0, mix(I, h=0.66, ht=0.86, w=1.02, lean=(0, -0.05), go=(0, 0), mouth=(0.45, 1.05), stab=(16, 0))),
        (0.09, dict(h=0.62, ht=0.90, lean=(0, -0.03), go=(0, 0))),
        (0.20, dict(h=1.30, ht=1.05, lean=(0, -0.20), go=(0, 0.02), mouth=(0.85, 0.95), stab=(-14, 0))),
        (0.36, dict(h=1.10, ht=1.10, lean=(0, -0.02), go=(0, 0.34), stab=(2, 0))),
        (0.52, dict(h=1.20, ht=1.02, lean=(0, 0.13), go=(0, 0.14), mouth=(0.80, 0.95), stab=(8, 0))),
        (0.60, dict(h=0.92, ht=1.05, lean=(0, 0.05), go=(0, 0), stab=(14, 0))),
    ], loop=True)
    attack = Clip("Attack1", 1.10, [
        (0.0, I),
        (0.16, dict(h=0.82, ht=0.95, lean=(0, 0.10), go=(-0.03, 0), mouth=(0.30, 0.85), eyes=0.8, stab=(-8, 0))),
        (0.42, dict(h=0.56, ht=0.85, w=1.06, lean=(0, 0.13), go=(-0.10, 0), mouth=(0.16, 0.80), eyes=0.55, stab=(-20, 0))),
        (0.52, dict(h=0.54, ht=0.84, w=1.06, lean=(0, 0.14), go=(-0.11, 0), mouth=(0.14, 0.80), eyes=0.5)),
        (0.62, dict(h=1.28, ht=1.12, w=1.0, lean=(0, -0.62), go=(0.22, 0.12), mouth=(1.75, 1.10), eyes=1.15, stab=(34, 0))),
        (0.70, dict(h=0.98, ht=1.0, lean=(0, -0.60), go=(0.34, 0.03), mouth=(1.60, 1.12), eyes=1.1)),
        (0.78, dict(h=0.64, ht=0.80, w=1.06, lean=(0, -0.22), go=(0.32, 0), mouth=(0.35, 1.10), eyes=0.8, stab=(24, 0))),
        (0.90, dict(h=1.12, ht=1.10, w=1.0, lean=(0, 0.05), go=(0.14, 0), mouth=(0.62, 1.0), eyes=1.0, stab=(-10, 0))),
        (1.0, dict(h=0.94, ht=0.97, lean=(0, -0.01), go=(0.02, 0), stab=(4, 0))),
        (1.10, I),
    ], lag=LAG)
    hit = Clip("Hit", 0.42, [
        (0.0, I),
        (0.06, dict(h=0.78, ht=0.88, w=1.02, lean=(0.05, 0.19), go=(-0.10, 0), mouth=(1.25, 0.80), eyes=0.35, stab=(-28, 10))),
        (0.17, dict(h=1.16, ht=1.08, w=0.98, lean=(-0.03, -0.09), go=(-0.06, 0), mouth=(0.85, 0.95), eyes=1.1, stab=(14, -5))),
        (0.29, dict(h=0.94, ht=0.96, w=1.0, lean=(0.01, 0.04), go=(-0.02, 0), stab=(-5, 2))),
        (0.42, I),
    ], lag={"ht": 0.03, "stab": 0.03})
    death = Clip("Death", 1.40, [
        (0.0, I),
        (0.10, dict(h=0.80, ht=0.9, lean=(0, 0.12), mouth=(1.0, 0.85), eyes=0.6)),
        (0.30, dict(h=1.34, ht=1.10, w=1.02, lean=(0.04, 0.02), mouth=(1.6, 0.8), eyes=1.2, stab=(0, 0))),
        (0.42, dict(h=1.30, ht=1.14, w=1.06, lean=(-0.03, 0.0), mouth=(1.7, 0.8))),
        (0.62, dict(h=0.42, ht=0.95, w=1.02, lean=(0.0, 0.0), mouth=(0.9, 1.0), eyes=0.8, stab=(10, 30))),
        (0.76, dict(h=0.22, ht=1.05, w=0.76, mouth=(0.30, 0.8), eyes=0.45, stab=(26, 74))),
        (0.92, dict(h=0.26, ht=1.05, w=0.78, stab=(20, 60))),
        (1.15, dict(h=0.15, ht=1.10, w=0.64, mouth=(0.16, 0.62), eyes=0.30, stab=(24, 80), go=(0, 0))),
        (1.40, dict(h=0.15, ht=1.10, w=0.64, lean=(0, 0), mouth=(0.16, 0.62), eyes=0.30, stab=(24, 80), go=(0, 0))),
    ], lag={"stab": 0.03})
    return [Clip("Idle", 1.8, [(0, I)], loop=True, fn=idle), run, attack, hit, death]
