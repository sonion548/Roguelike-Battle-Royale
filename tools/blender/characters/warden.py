"""Warden: keeper of the old gate. Bronze-trimmed plate, a gate-leaf shield worn on the shoulder, bell-headed hammer."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V


def hammer(b, M, bone="WeaponRight"):
    def put(g, c, **k):
        b.add(g.xf(M), c, bone, name="weapon", **k)
    put(lathe([(0.021, -0.50), (0.023, -0.2), (0.020, 0.0), (0.026, 0.66)], 8), "wood", grad=("z", -.1, .1))
    for i in range(4):  # leather wrap
        put(lathe([(0.0225, 0), (0.0285, 0.012), (0.0285, 0.040), (0.0225, 0.052)], 8).move(z=-0.12 + i * 0.056),
            "darkleather", shade=0.42 + 0.14 * (i % 2))
    put(lathe([(0.018, -0.565), (0.040, -0.545), (0.044, -0.515), (0.030, -0.490)], 8), "gold", angle=25)
    put(lathe([(0.030, 0.55), (0.045, 0.57), (0.045, 0.60), (0.034, 0.64), (0.034, 0.68)], 8), "gold", angle=25)
    # head: bronze heart with two flared bell mouths along the strike axis (Y)
    zc = 0.80
    put(box(0.200, 0.22, 0.225, 0.030).move(z=zc), {"": "bronze", "edge": "gold"}, angle=20)
    for s in (1, -1):
        bell = lathe([(0.088, 0.09), (0.100, 0.105), (0.100, 0.135), (0.108, 0.150), (0.122, 0.21), (0.150, 0.262),
                      (0.150, 0.292), (0.126, 0.300), (0.110, 0.272)], 10)
        tags = []
        for q in bell.f:
            z = sum(bell.v[i].z for i in q) / len(q)
            tags.append("trim" if z < 0.128 or 0.262 < z < 0.293 else ("in" if z >= 0.293 or len(q) == 3 and z > .2 else ""))
        bell.tag = tags
        put(bell.xf(Matrix.Rotation(math.radians(90 * s), 4, "X")).move(z=zc),
            {"": "teal", "trim": "gold", "in": "e_cyan"}, shade={"": 0.5, "trim": 0.55, "in": 0.42}, angle=30)
        put(prism([(-0.052, -0.052), (0, -0.075), (0.052, -0.052), (0.075, 0), (0.052, 0.052), (0, 0.075),
                   (-0.052, 0.052), (-0.075, 0)], 0.018, 0.006).rot("Z", 90 * s).move(s * 0.105, 0, zc), "gold", angle=20)
        put(prism([(-0.028, -0.028), (0.028, -0.028), (0.028, 0.028), (-0.028, 0.028)], 0.014, 0.005)
            .rot("Y", 45).rot("Z", 90 * s).move(s * 0.116, 0, zc), "e_cyan", shade=0.55, angle=20)
    put(lathe([(0.062, 0.90), (0.075, 0.915), (0.060, 0.945), (0.022, 0.985)], 8), "gold", angle=25)


def build():
    B = Body(hip=0.86, hip_w=0.125, knee=0.47, spine=0.98, chest=1.13, neck=1.40, head=1.47, top=1.86, sh_w=0.245,
             sh_z=1.345, upper=0.235, fore=0.215, hand=1.38, foot=1.22, stance=0.03,
             cloth=[(0, 0.19, 1.34), (0, 0.24, 1.08), (0, 0.27, 0.80), (0, 0.29, 0.52)])
    b = Builder("warden")
    H = B["Head"]

    # ---- body core -------------------------------------------------------
    b.add(loft([(0.76, 0.13, -0.10, 0.11), (0.84, 0.175, -0.13, 0.145), (0.95, 0.180, -0.135, 0.140),
                (1.02, 0.186, -0.142, 0.140)], n=16), "navy", B.w_torso, name="torso", shade=0.4)
    plate = loft([(1.00, 0.176, -0.135, 0.130), (1.015, 0.196, -0.160, 0.146), (1.10, 0.232, -0.198, 0.168),
                  (1.20, 0.268, -0.214, 0.184), (1.29, 0.278, -0.196, 0.186), (1.355, 0.232, -0.142, 0.157),
                  (1.395, 0.150, -0.095, 0.115), (1.40, 0.120, -0.075, 0.095)], n=14, p=2.5, sub=0)
    core = b.add(plate, "steel", B.w_torso, name="torso", grad=("z", -0.12, 0.08), angle=50)
    # teal enamel chest panel with a gold sunburst
    for x0 in (1, -1):
        b.add(ring_plate(0, -0.006, 1.085, 1.325, 0.258, 0.220, 4 * x0, 62 * x0, n=5, m=3, thick=0.022, bulge=0.04, p=2.4),
              {"": "teal", "trim": "gold", "side": "gold", "back": "gold"}, B.w_torso, name="armour", angle=35)
    star = []
    for i in range(12):
        r = 0.072 if i % 2 == 0 else 0.040
        star.append((r * math.sin(kit.TAU * i / 12), r * math.cos(kit.TAU * i / 12)))
    b.add(prism(star, 0.024, 0.008).rot("X", 6).move(0, -0.232, 1.215), "gold", "Chest", name="armour", angle=20)
    b.add(ball(0.030, 0.016, 0.030, 8, 6).move(0, -0.246, 1.215), "e_cyan", "Chest", name="armour", shade=0.5)
    for z, k in ((1.058, 1.0), (1.022, 0.955)):
        b.add(ring_plate(0, -0.004, z - 0.010, z + 0.040, 0.226 * k, 0.190 * k, -72, 72, n=6, m=1, thick=0.020, flare=0.10, border="b", bv=0.3, p=2.4),
              {"": "steel", "trim": "gold", "side": "gold"}, B.w_torso, name="armour", angle=35)
    # gorget
    b.add(shell([(1.335, 0.190, -0.135, 0.145), (1.385, 0.155, -0.118, 0.122), (1.440, 0.150, -0.125, 0.118)], n=12,
                lip=0.018), {"": "gold", "in": "ink"}, B.w_torso, name="armour", shade=0.45, angle=30)
    # belt and buckle
    b.add(shell([(0.925, 0.192, -0.150, 0.152), (0.955, 0.200, -0.158, 0.160), (1.000, 0.198, -0.157, 0.156),
                 (1.020, 0.190, -0.150, 0.148)], n=14, lip=0.02), "leather", B.w_torso, name="belt", angle=35)
    b.add(prism([(-0.055, -0.045), (0.055, -0.045), (0.072, 0), (0.055, 0.045), (-0.055, 0.045), (-0.072, 0)], 0.03, 0.01)
          .move(0, -0.166, 0.972), "gold", {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    b.add(prism([(-0.025, -0.022), (0.025, -0.022), (0.025, 0.022), (-0.025, 0.022)], 0.02, 0.006).rot("Y", 45)
          .move(0, -0.182, 0.972), "teal", {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    for a in (48, -48, 130, -130):
        b.add(box(0.066, 0.048, 0.074, 0.0).move(0, -0.18, 0.945).rot("Z", a), "darkleather", "Hips", name="belt", angle=25)

    # ---- skirt armour ----------------------------------------------------
    sk = B.w_skirt(0.96, 0.60, 0.85)
    b.add(loft([(0.955, 0.176, -0.135, 0.14), (0.80, 0.205, -0.155, 0.165), (0.66, 0.225, -0.165, 0.185),
                (0.655, 0.200, -0.145, 0.165)], n=14, sub=0), "navy", sk, name="skirt", shade=0.42, grad=("z", -.12, .1))
    for a, w in ((44, 40), (-44, 40), (90, 44), (-90, 44)):  # layered tassets
        for i, (z0, z1, r) in enumerate(((0.80, 0.945, 0.0), (0.665, 0.83, -0.004))):
            b.add(ring_plate(0, 0.005, z0, z1, 0.243 + r, 0.206 + r, a - w / 2, a + w / 2, n=3, m=2, thick=0.018,
                             flare=0.10, p=2.3).move(z=0),
                  {"": "steel", "trim": "gold" if i else "steel", "side": "gold"}, sk, name="skirt", angle=35)
    tab = lambda s: (lambda u, v: (lerp(-0.075, 0.075, u) * (1 + 0.12 * v), s * (0.172 + 0.035 * v + (0.012 if s > 0 else 0)),
                                   lerp(0.93, 0.50 + 0.05 * abs(u - 0.5) * -2 + 0.05, v)))
    for s in (-1, 1):
        g = patch(tab(s), 4, 5, 0.014, 1, bw=0.10, bv=0.05, out=(0, s, 0))
        b.add(g, {"": "crimson", "trim": "gold", "side": "gold"}, sk, name="skirt", angle=60, grad=("z", -.12, .1))
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "navy", thigh=0.105, knee=0.075, calf=0.075, ankle=0.060, shade=0.42)
    kx = B["LeftLowerLeg"].x
    fx = B["LeftFoot"].x
    greave = loft([(0.145, 0.074, -0.055, 0.100), (0.20, 0.076, -0.066, 0.106), (0.32, 0.092, -0.094, 0.108),
                   (0.41, 0.092, -0.104, 0.080), (0.43, 0.075, -0.09, 0.066)], n=10, p=2.6, sub=0).move(fx * 0.99, 0, 0)
    b.add(greave, "steel", "LeftLowerLeg", mirror=True, name="legs", grad=("z", -.1, .08), angle=45)
    b.add(ring_plate(fx * 0.99, -0.010, 0.16, 0.405, 0.088, 0.104, -40, 40, n=4, m=3, thick=0.018, flare=-0.16, bulge=.06, p=2.4),
          {"": "teal", "trim": "gold", "side": "gold"}, "LeftLowerLeg", mirror=True, name="legs", angle=35)
    knee = dome_plate((kx, -0.030, 0.475), (0.078, 0.082, 0.085), 0, 78, 0, 360, nu=8, nv=2, thick=0.02, border=1,
                      axis=(0, -1, 0.15))
    b.add(knee, {"": "gold", "trim": "gold"}, {"LeftLowerLeg": .55, "LeftUpperLeg": .45}, mirror=True, name="legs", angle=30)
    add_boot(b, B, "steel", "darkleather", w=1.12, h=0.01)
    b.add(ring_plate(fx, -0.045, 0.060, 0.155, 0.078, 0.10, -70, 70, n=5, m=2, thick=0.014, flare=0.35, p=2.4),
          {"": "steel", "trim": "gold", "side": "gold"}, "LeftFoot", mirror=True, name="boot", angle=35)

    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "navy", n=8, r0=0.082, r1=0.068, r2=0.066, r3=0.050, shade=0.42, end=0.01)
    e, w = B["LeftLowerArm"], B["LeftHand"]
    vam = sweep([(e.x + 0.045, 0, e.z), (e.x + 0.06, 0, e.z), (lerp(e.x, w.x, .55), 0, e.z), (w.x - 0.035, 0, e.z),
                 (w.x + 0.012, 0, e.z)], [0.070, 0.084, 0.080, 0.068, 0.086], n=10, up=(0, 0, 1))
    b.add(vam, "steel", "LeftLowerArm", mirror=True, name="arms", angle=30)
    b.add(kit.lathe([(0.083, 0), (0.092, 0.006), (0.092, 0.024), (0.080, 0.03)], 10).rot("Y", 90).move(w.x - 0.012, 0, e.z),
          "gold", "LeftLowerArm", mirror=True, name="arms", angle=30)
    b.add(dome_plate((e.x + 0.004, 0.035, e.z), (0.074, 0.074, 0.060), 0, 80, 0, 360, nu=8, nv=2, thick=0.016, axis=(0, 1, 0)),
          {"": "gold"}, {"LeftUpperArm": .5, "LeftLowerArm": .5}, mirror=True, name="arms", angle=30)
    add_hand(b, B, "both", palm="darkleather", finger="leather", curl=1.0)
    b.add(box(0.10, 0.125, 0.030, 0.010, taper=(0.8, 0.85)).move(w.x + 0.068, 0, e.z + 0.036), {"": "steel", "edge": "steel"},
          "LeftHand", mirror=True, name="hand", angle=25)

    # ---- right pauldron: stacked lames ----------------------------------
    s = B["RightUpperArm"]
    pw = {"RightUpperArm": 0.62, "RightShoulder": 0.38}
    c0 = V((s.x + 0.020, 0, s.z - 0.020))
    ax = (-0.62, 0, 1)
    for i, (r, e0, e1, dx) in enumerate(((0.146, 60, 104, -0.034), (0.158, 46, 88, -0.020), (0.180, 0, 60, 0.0))):  # lowest lame first, cap on top
        b.add(dome_plate(c0 + V((dx, 0, 0)), (r, r * 1.10, r * 0.98), e0, e1, 0 if i == 2 else -98, 360 if i == 2 else 98, nu=10 if i == 2 else 7, nv=3 if i == 2 else 2, thick=0.022,
                         border=1 if i == 2 else "b l r", bw=0.07, bv=0.22, axis=ax, up=(-1, 0, -0.62)),
              {"": ("steel", "teal", "steel")[i], "trim": "gold", "side": "gold"}, "RightUpperArm" if i == 0 else pw, name="pauldron", angle=32, shade={"": (.40, .5, .55)[i]})
    n_ = V(ax).normalized()
    b.add(lathe([(0.050, 0.0), (0.054, 0.012), (0.036, 0.022), (0.014, 0.050), (0.001, 0.056)], 8).xf(kit.frame(c0 + n_ * 0.176, n_, (0, 1, 0))), "gold", pw, name="pauldron", angle=25)
    # ---- left pauldron: the gate-leaf tower shield ----------------------
    gate_shield(b, B)

    # ---- head ------------------------------------------------------------
    b.add(sweep([(0, 0, 1.36), (0, -0.005, 1.47), (0, -0.01, 1.52)], [0.088, 0.082, 0.085], n=10, up=(0, 1, 0)), "skin_tan", B.w_neck,
          name="head", shade=0.4)
    helm(b, B)

    # ---- cape ------------------------------------------------------------
    def capef(u, v):
        a = lerp(-1, 1, u)
        wd = lerp(0.20, 0.33, v ** 0.8)
        z = lerp(1.365, 0.40 + 0.05 * math.cos(a * 9), v)
        y = 0.150 + 0.105 * smooth(0, 0.35, v) + 0.06 * v - 0.05 * a * a + 0.012 * math.cos(a * 11) * v
        return (-a * wd, y, z)
    cp = b.add(patch(capef, 10, 7, 0.014, 1, bw=0.05, out=(0, 1, 0)), {"": "crimson", "trim": "gold", "side": "gold", "back": "crimson"},
               B.w_cloth(), name="cape", angle=70, grad=("z", -0.16, 0.10), shade={"": .5, "back": .25})
    # gate emblem: two battlemented towers and the arch between them
    q = []
    for x in (1, -1):
        q += [(x * 0.070, x * 0.122, -0.120, -0.010), (x * 0.070, x * 0.122, -0.010, 0.085), (x * 0.062, x * 0.130, 0.085, 0.112),
              (x * 0.062, x * 0.082, 0.112, 0.138), (x * 0.110, x * 0.130, 0.112, 0.138)]
    q += [(-0.070, 0.0, 0.020, 0.052), (0.0, 0.070, 0.020, 0.052), (-0.012, 0.012, 0.052, 0.080), (-0.046, -0.026, 0.052, 0.080), (0.026, 0.046, 0.052, 0.080)]
    pts, fcs = [], []
    for x0, x1, z0, z1 in q:
        k = len(pts)
        pts += [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        fcs.append((k, k + 1, k + 2, k + 3))
    k = len(pts)
    pts += [(0, -0.095), (0.034, -0.045), (0, 0.005), (-0.034, -0.045)]
    fcs.append((k, k + 1, k + 2, k + 3))
    b.decal([cp], [(x * 1.25, z * 1.25) for x, z in pts], "gold", faces=fcs, origin=(0, 1.0, 1.02), look=(0, -1, 0), right=(-1, 0, 0), eps=0.010, shade=0.55)

    hammer(b, B.weapon_matrix("Right"))
    skel = Human(B, cloth=dict(stiff=55, grav=10, damp=8, back=0.05, ground=0.06), weapon_driven=True, haft=(-0.565, (-0.30, 0.65), (0.30, 0.65), (-0.30, 0.95), (0.30, 0.95)))
    return b, skel, clips.warden()


def ring_lame(s, dx, r):
    return dome_plate((s.x + dx, 0, s.z - 0.010), (r, r * 1.02, 0.115), 48, 88, -112, 112, nu=8, nv=2, thick=0.018,
                      axis=(1, 0, 0), up=(0, 0, 1))


def gate_shield(b, B):
    """Curved gate leaf lying along the upper arm: in the T-pose its outside faces up."""
    s = B["LeftUpperArm"]
    cx, L, W = s.x + 0.165, 0.37, 0.235
    w = {"LeftUpperArm": 0.75, "LeftShoulder": 0.25}

    def leaf(grow=0.0, lift=0.0):
        def f(u, v):
            a = lerp(-1, 1, u)
            t = lerp(-1, 1, v)
            half = W + grow
            top = 1 - 0.30 * smooth(0.55, 1.0, abs(a)) if t < 0 else 1 - 0.42 * abs(a) ** 1.6
            x = cx + t * (L + grow) * top
            return (x, a * half, s.z + 0.150 + lift - 0.075 * a * a - 0.03 * t * t)
        return f
    g = patch(leaf(), 8, 7, 0.034, 1, bw=0.06, out=(0, 0, 1))
    b.add(g, {"": "teal", "trim": "gold", "side": "gold", "back": "wood"}, w, name="shield", angle=35, grad=("x", 0.10, -0.10))

    def on(x, y, h=0.0):
        a, t = y / W, (x - cx) / L
        return V((x, y, s.z + 0.150 + h - 0.075 * a * a - 0.03 * t * t))
    # gate bars
    for y in (-0.125, 0.125):
        b.add(sweep([on(cx + t, y, 0.006) for t in (-0.26, -0.1, 0.08, 0.225)], [(0.017, 0.012)] * 4, sec=kit.SQUARE, up=(0, 0, 1)),
              "bronze", w, name="shield", angle=30, shade=0.6)
    for x in (cx - 0.185, cx + 0.165):
        b.add(sweep([on(x, y, 0.008) for y in (-0.195, -0.1, 0, 0.1, 0.195)], [(0.021, 0.013)] * 5, sec=kit.SQUARE, up=(0, 0, 1)),
              "gold", w, name="shield", angle=30)
        for y in (-0.17, 0, 0.17):
            b.add(ball(0.017, None, None, 6, 4).xf(Matrix.Translation(on(x, y, 0.022))), "gold", w, name="shield", shade=0.7)
    # boss: ringed keystone
    c = on(cx - 0.005, 0)
    b.add(lathe([(0.105, 0.0), (0.112, 0.024), (0.090, 0.036), (0.076, 0.022)], 14).xf(Matrix.Translation(c)), "gold", w,
          name="shield", angle=30)
    b.add(ball(0.070, 0.070, 0.040, 10, 6).xf(Matrix.Translation(c + V((0, 0, 0.014)))), "e_cyan", w, name="shield", shade=0.42)
    for i in range(3):
        a = math.radians(120 * i)
        p0, p1 = V((math.cos(a), math.sin(a), 0)) * 0.018, V((math.cos(a), math.sin(a), 0)) * 0.085
        b.add(sweep([c + p0 + V((0, 0, 0.056)), c + p0.lerp(p1, .6) + V((0, 0, 0.048)), c + p1 + V((0, 0, 0.028))],
                    [(0.010, 0.008)] * 3, sec=kit.SQUARE, up=(0, 0, 1)), "gold", w, name="shield", angle=30)


def helm(b, B):
    """A closed war helm: a visor like the bow of a ship, swept-back blades, a long plume. No face, only two lights in the slit."""
    H = B["Head"]

    def at(z):  # half width, y of the edge in front, y where the plate ends at the side
        keys = [(-0.150, 0.052, -0.190, -0.075), (-0.095, 0.098, -0.236, -0.045), (-0.020, 0.146, -0.268, 0.000), (0.060, 0.166, -0.250, 0.030),
                (0.130, 0.170, -0.226, 0.040), (0.200, 0.162, -0.186, 0.045), (0.265, 0.132, -0.120, 0.045), (0.320, 0.075, -0.050, 0.040)]
        z = min(max(z, keys[0][0]), keys[-1][0])
        for a, c in zip(keys, keys[1:]):
            if z <= c[0]:
                t = (z - a[0]) / (c[0] - a[0])
                return [lerp(q, r, t) for q, r in zip(a[1:], c[1:])]

    def wedge(low, high, off=0.0, reach=1.0, nu=12, nv=3, **k):
        """Plate over the front between two rims; low(a), high(a): height at a = 0 on the edge .. 1 at the side."""
        def fn(u, v):
            q = (2 * u - 1) * reach
            a = abs(q)
            z = lerp(high(a), low(a), v)
            w, front, side = at(z)
            x = (w + off) * math.sin(a * math.pi / 2) ** 0.92
            y = lerp(front - off * 1.4, side, a ** 1.55)
            return (math.copysign(x, q), y, z)
        return patch(fn, nu, nv, k.pop("thick", 0.018), k.pop("border", 1), away=(0, 0.05, 0.08), **k)

    # skull and neck
    rows = [(-0.070, 0.112, -0.080, 0.118, 2.3), (-0.020, 0.136, -0.120, 0.146, 2.4), (0.050, 0.154, -0.150, 0.166, 2.4), (0.130, 0.160, -0.160, 0.180, 2.4),
            (0.205, 0.150, -0.140, 0.180, 2.2), (0.270, 0.120, -0.094, 0.160, 2.0), (0.322, 0.070, -0.034, 0.118, 2.0), (0.348, 0.022, 0.020, 0.066, 2.0)]
    b.add(loft(rows, n=20, sub=1, dome=0.3).move(*H), "iron", "Head", name="helm", angle=34, grad=("z", -.12, .10))
    for z0, z1, r in ((-0.120, -0.070, 0.158), (-0.078, -0.022, 0.150)):  # lames over the nape
        b.add(ring_plate(0, 0.022, z0, z1, r, r + 0.004, 72, 288, n=12, m=1, thick=0.014, flare=0.05, border=1, p=2.3, bw=0.03, bv=0.22).move(*H),
              {"": "steel", "trim": "gold", "border": "gold"}, "Head", name="helm", angle=30)
    # behind the slit: darkness and two lights
    dark = b.add(wedge(lambda a: 0.050, lambda a: 0.190, off=-0.010, border=0, thick=0.006).move(*H), "ink", "Head", name="helm", angle=60)
    for x in (1, -1):
        eye = [(0.020 * x, 0.088), (0.060 * x, 0.098), (0.122 * x, 0.132), (0.108 * x, 0.152), (0.055 * x, 0.138), (0.020 * x, 0.116)]
        b.decal([dark], eye, "e_cyan", eps=0.005, shade=0.6, origin=(H[0], H[1] - 1, H[2]))
    tones = {"": "steel", "trim": "gold", "border": "gold"}
    # jaw: runs to a point under the chin; brow: a second plate that overhangs the slit
    jaw = b.add(wedge(lambda a: -0.150 + 0.110 * a ** 1.2, lambda a: 0.080 + 0.044 * a, off=0.010, nv=4, bw=0.035, bv=0.09).move(*H), tones, "Head", name="helm",
                angle=12, shade=0.62)
    b.add(wedge(lambda a: 0.120 + 0.052 * a, lambda a: 0.240 - 0.026 * a, off=0.014, thick=0.026, bw=0.035, bv=0.22).move(*H), tones, "Head", name="helm", angle=12,
          shade=0.56)
    for x in (1, -1):  # three slanted cuts in each cheek
        for k in range(3):
            r, z = 0.048 + 0.030 * k, 0.018 + 0.013 * k
            b.strip([jaw], [(r * x, z - 0.050), ((r + 0.012) * x, z + 0.024)], [0.0058, 0.0058], "ink", sub=0, eps=0.004, origin=(H[0], H[1] - 1, H[2]))
    b.add(sweep([(0, -0.262, 0.076), (0, -0.290, -0.020), (0, -0.258, -0.095), (0, -0.206, -0.156)], [(0.013, 0.008), (0.011, 0.011), (0.011, 0.011), (0.004, 0.006)],
                sec=kit.SQUARE, up=(0, -1, 0)).move(*H), "gold", "Head", name="helm", angle=30)
    b.add(prism([(-0.020, 0.110), (0.020, 0.110), (0.034, 0.190), (0.0, 0.262), (-0.034, 0.190)], 0.022, 0.007).rot("X", -22).move(0, -0.300, 0.020).move(*H), "gold",
          "Head", name="helm", angle=20)
    b.add(prism([(-0.013, 0.180), (0, 0.158), (0.013, 0.180), (0, 0.206)], 0.014, 0.004).rot("X", -22).move(0, -0.314, 0.020).move(*H), "e_cyan", "Head", name="helm",
          angle=20, shade=0.55)
    # blades swept back from the hinge, longest on top
    for x in (1, -1):
        for k, (y1, z1, w) in enumerate(((0.330, 0.300, 0.046), (0.300, 0.190, 0.040), (0.250, 0.095, 0.034))):
            z0 = 0.120 - 0.040 * k
            d = V((0, y1 - 0.0, z1 - z0)).normalized()
            up = V((0, -d.z, d.y))
            a, c = V((0, -0.015, z0)), V((0, y1, z1))
            pts = [a - up * w * 0.5, a + d * 0.16 - up * w * 0.75, c, a + d * 0.12 + up * w * 0.75, a + up * w * 0.5]
            g = prism([(q.y, q.z) for q in pts], 0.018, 0.006).rot("Z", 90)
            b.add(g.rot("Z", -10 * x).move((0.172 + 0.006 * (2 - k)) * x, 0, 0).move(*H), {"": "steel", "edge": "gold", "side": "gold"}, "Head", name="helm", angle=20, shade=0.6)
        b.add(lathe([(0.044, 0), (0.048, 0.012), (0.036, 0.026), (0.014, 0.030)], 8).rot("Y", 90 * x).move(0.172 * x, 0.000, 0.080).move(*H), "gold", "Head", name="helm",
              angle=25)
    # plume: rises from the brow and streams down the back in locks
    ridge = [V((0, -0.105, 0.262)), V((0, -0.030, 0.330)), V((0, 0.060, 0.352)), V((0, 0.140, 0.300)), V((0, 0.190, 0.200))]
    b.add(sweep(ridge, [(0.012, 0.012), (0.022, 0.018), (0.024, 0.020), (0.022, 0.018), (0.012, 0.012)], sec=kit.SQUARE, up=(0, 0, 1)).move(*H), "gold", "Head",
          name="helm", angle=30)
    outer = [(-0.100, 0.272), (-0.120, 0.372), (-0.050, 0.440), (0.050, 0.478), (0.170, 0.468), (0.128, 0.436), (0.270, 0.400), (0.200, 0.374), (0.345, 0.300),
             (0.250, 0.300), (0.375, 0.170), (0.272, 0.206), (0.350, 0.040), (0.232, 0.130), (0.196, 0.200)]
    inner = [(0.140, 0.292), (0.060, 0.345), (-0.030, 0.322)]
    g = prism(outer + inner, 0.052, 0.014).rot("Z", 90)
    b.add(g.move(*H), {"": "crimson", "edge": "crimson", "side": "crimson"}, "Head", name="helm", angle=25, grad=("z", .0, .30))
