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
    put(lathe([(0.021, -0.50), (0.023, -0.2), (0.020, 0.0), (0.021, 0.3), (0.026, 0.66)], 10), "wood", grad=("z", -.1, .1))
    for i in range(6):  # leather wrap
        put(lathe([(0.0225, 0), (0.0275, 0.010), (0.0275, 0.026), (0.0225, 0.036)], 10).move(z=-0.12 + i * 0.04),
            "darkleather", shade=0.45 + 0.1 * (i % 2))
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
    plate = loft([(1.00, 0.176, -0.135, 0.130), (1.015, 0.196, -0.160, 0.146), (1.10, 0.226, -0.196, 0.166),
                  (1.20, 0.250, -0.208, 0.180), (1.29, 0.256, -0.190, 0.182), (1.355, 0.215, -0.140, 0.155),
                  (1.395, 0.150, -0.095, 0.115), (1.40, 0.120, -0.075, 0.095)], n=20, p=2.5, sub=1)
    core = b.add(plate, "steel", B.w_torso, name="torso", grad=("z", -0.12, 0.08), angle=50)
    # teal enamel chest panel with a gold sunburst
    for x0 in (1, -1):
        b.add(ring_plate(0, -0.006, 1.085, 1.325, 0.243, 0.214, 4 * x0, 62 * x0, n=6, m=4, thick=0.022, bulge=0.04, p=2.4),
              {"": "teal", "trim": "gold", "side": "gold", "back": "gold"}, B.w_torso, name="armour", angle=35)
    b.add(ring_plate(0, 0.0, 1.10, 1.33, 0.262, 0.200, 120, 240, n=8, m=3, thick=0.02, bulge=0.03, p=2.4),
          {"": "teal", "trim": "gold", "side": "gold", "back": "gold"}, B.w_torso, name="armour", angle=35)
    star = []
    for i in range(16):
        r = 0.070 if i % 2 == 0 else 0.040
        star.append((r * math.sin(kit.TAU * i / 16), r * math.cos(kit.TAU * i / 16)))
    b.add(prism(star, 0.024, 0.008).rot("X", 6).move(0, -0.226, 1.215), "gold", "Chest", name="armour", angle=20)
    b.add(ball(0.030, 0.016, 0.030, 8, 6).move(0, -0.240, 1.215), "e_cyan", "Chest", name="armour", shade=0.5)
    # gorget
    b.add(shell([(1.335, 0.190, -0.135, 0.145), (1.385, 0.155, -0.118, 0.122), (1.440, 0.150, -0.125, 0.118)], n=16,
                lip=0.018), {"": "gold", "in": "ink"}, B.w_torso, name="armour", shade=0.45, angle=30)
    # belt and buckle
    b.add(shell([(0.925, 0.192, -0.150, 0.152), (0.955, 0.200, -0.158, 0.160), (1.000, 0.198, -0.157, 0.156),
                 (1.020, 0.190, -0.150, 0.148)], n=18, lip=0.02), "leather", B.w_torso, name="belt", angle=35)
    b.add(prism([(-0.055, -0.045), (0.055, -0.045), (0.072, 0), (0.055, 0.045), (-0.055, 0.045), (-0.072, 0)], 0.03, 0.01)
          .move(0, -0.166, 0.972), "gold", {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    b.add(prism([(-0.025, -0.022), (0.025, -0.022), (0.025, 0.022), (-0.025, 0.022)], 0.02, 0.006).rot("Y", 45)
          .move(0, -0.182, 0.972), "teal", {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    for a in (48, -48, 130, -130):
        b.add(box(0.062, 0.045, 0.07, 0.012).move(0, -0.18, 0.945).rot("Z", a), "darkleather", "Hips", name="belt", angle=25)

    # ---- skirt armour ----------------------------------------------------
    sk = B.w_skirt(0.96, 0.60, 0.85)
    b.add(loft([(0.955, 0.176, -0.135, 0.14), (0.80, 0.205, -0.155, 0.165), (0.66, 0.225, -0.165, 0.185),
                (0.655, 0.200, -0.145, 0.165)], n=18, sub=1), "navy", sk, name="skirt", shade=0.42, grad=("z", -.12, .1))
    for a, w in ((44, 40), (-44, 40), (90, 44), (-90, 44)):  # layered tassets
        for i, (z0, z1, r) in enumerate(((0.80, 0.945, 0.0), (0.665, 0.83, -0.004))):
            b.add(ring_plate(0, 0.005, z0, z1, 0.205 + r, 0.166 + r, a - w / 2, a + w / 2, n=4, m=2, thick=0.018,
                             flare=0.10, p=2.3).move(z=0),
                  {"": "steel", "trim": "gold" if i else "steel", "side": "gold"}, sk, name="skirt", angle=35)
    tab = lambda s: (lambda u, v: (lerp(-0.075, 0.075, u) * (1 + 0.12 * v), s * (0.172 + 0.035 * v + (0.012 if s > 0 else 0)),
                                   lerp(0.93, 0.50 + 0.05 * abs(u - 0.5) * -2 + 0.05, v)))
    for s in (-1, 1):
        g = patch((lambda f: (lambda u, v: f(u if s < 0 else 1 - u, v)))(tab(s)), 4, 6, 0.014, 1)
        b.add(g, {"": "crimson", "trim": "gold", "side": "gold"}, sk, name="skirt", angle=60, grad=("z", -.12, .1))
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "navy", thigh=0.105, knee=0.075, calf=0.075, ankle=0.060, shade=0.42)
    kx = B["LeftLowerLeg"].x
    fx = B["LeftFoot"].x
    greave = loft([(0.145, 0.074, -0.055, 0.100), (0.20, 0.076, -0.066, 0.106), (0.32, 0.092, -0.094, 0.108),
                   (0.41, 0.092, -0.104, 0.080), (0.43, 0.075, -0.09, 0.066)], n=12, p=2.6, sub=1).move(fx * 0.99, 0, 0)
    b.add(greave, "steel", "LeftLowerLeg", mirror=True, name="legs", grad=("z", -.1, .08), angle=45)
    b.add(ring_plate(fx * 0.99, 0.0, 0.15, 0.40, 0.080, 0.088, -38, 38, n=4, m=3, thick=0.016, flare=-0.12, bulge=.06, p=2.4),
          {"": "teal", "trim": "gold", "side": "gold"}, "LeftLowerLeg", mirror=True, name="legs", angle=35)
    knee = dome_plate((kx, -0.030, 0.475), (0.078, 0.082, 0.085), 0, 78, 0, 360, nu=8, nv=3, thick=0.02, border=1,
                      axis=(0, -1, 0.15))
    b.add(knee, {"": "gold", "trim": "gold"}, {"LeftLowerLeg": .55, "LeftUpperLeg": .45}, mirror=True, name="legs", angle=30)
    add_boot(b, B, "steel", "darkleather", w=1.12, h=0.01)
    b.add(ring_plate(fx, -0.045, 0.060, 0.155, 0.078, 0.10, -70, 70, n=5, m=2, thick=0.014, flare=0.35, p=2.4),
          {"": "steel", "trim": "gold", "side": "gold"}, "LeftFoot", mirror=True, name="boot", angle=35)

    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "navy", r0=0.082, r1=0.068, r2=0.066, r3=0.050, shade=0.42, end=0.01)
    e, w = B["LeftLowerArm"], B["LeftHand"]
    vam = sweep([(e.x + 0.045, 0, e.z), (e.x + 0.06, 0, e.z), (lerp(e.x, w.x, .55), 0, e.z), (w.x - 0.035, 0, e.z),
                 (w.x + 0.012, 0, e.z)], [0.070, 0.082, 0.078, 0.068, 0.082], n=12, up=(0, 0, 1))
    b.add(vam, "steel", "LeftLowerArm", mirror=True, name="arms", angle=30)
    b.add(kit.lathe([(0.083, 0), (0.092, 0.006), (0.092, 0.024), (0.080, 0.03)], 12).rot("Y", 90).move(w.x - 0.012, 0, e.z),
          "gold", "LeftLowerArm", mirror=True, name="arms", angle=30)
    b.add(dome_plate((e.x + 0.004, 0.035, e.z), (0.074, 0.074, 0.060), 0, 80, 0, 360, nu=8, nv=2, thick=0.016, axis=(0, 1, 0)),
          {"": "gold"}, {"LeftUpperArm": .5, "LeftLowerArm": .5}, mirror=True, name="arms", angle=30)
    add_hand(b, B, "both", palm="darkleather", finger="leather", curl=1.0)
    b.add(box(0.10, 0.125, 0.030, 0.010, taper=(0.8, 0.85)).move(w.x + 0.068, 0, e.z + 0.036), {"": "steel", "edge": "steel"},
          "LeftHand", mirror=True, name="hand", angle=25)

    # ---- right pauldron: stacked lames ----------------------------------
    s = B["RightUpperArm"]
    pw = {"RightUpperArm": 0.62, "RightShoulder": 0.38}
    for i, (r, dx, c) in enumerate(((0.150, 0.0, "steel"), (0.140, -0.052, "teal"), (0.124, -0.100, "steel"))):
        b.add(dome_plate((s.x + 0.012 + dx, 0, s.z - 0.012), (r, r * 1.06, r * 0.92), 6 if i == 0 else 40, 92, -112, 112, nu=10, nv=4,
                         thick=0.02, axis=(-0.55, 0, 1), up=(-1, 0, 0)) if i == 0 else
              ring_lame(s, dx, r), {"": c, "trim": "gold", "side": "gold"}, pw if i == 0 else "RightUpperArm", name="pauldron", angle=35)
    for k in range(3):  # studs
        a = math.radians(-50 + 50 * k)
        b.add(ball(0.016, None, None, 6, 4).move(s.x - 0.075, math.sin(a) * 0.115, s.z + 0.045 + 0.055 * math.cos(a)), "gold", pw,
              name="pauldron")
    # ---- left pauldron: the gate-leaf tower shield ----------------------
    gate_shield(b, B)

    # ---- head ------------------------------------------------------------
    b.add(sweep([(0, 0, 1.36), (0, -0.005, 1.47), (0, -0.01, 1.52)], [0.088, 0.082, 0.085], n=10, up=(0, 1, 0)), "skin_tan", B.w_neck,
          name="head", shade=0.4)
    rows = head_rows(w=1.05, jaw=1.12, chin=0.004)
    hd = b.add(skull(rows).move(*H), "skin_tan", "Head", name="head", angle=180, grad=("z", -0.05, 0.05))
    add_face(b, B, hd, iris="e_cyan", brow="hair_grey", skin="skin_tan", mouth=0.0, tilt=0, brow_tilt=-14, brow_h=0.014,
             brow_z=0.158, lid=0.22, size=(0.033, 0.023), nose=(0.026, 0.036, 0.058), ears=False, brow_w=0.045)
    # beard: moustache plus braided lobes
    beard(b, B)
    helm(b, B, rows)

    # ---- cape ------------------------------------------------------------
    def capef(u, v):
        a = lerp(-1, 1, u)
        wd = lerp(0.20, 0.33, v ** 0.8)
        z = lerp(1.365, 0.40 + 0.05 * math.cos(a * 9), v)
        y = 0.150 + 0.105 * smooth(0, 0.35, v) + 0.06 * v - 0.05 * a * a + 0.012 * math.cos(a * 11) * v
        return (-a * wd, y, z)
    b.add(patch(capef, 12, 10, 0.014, 1), {"": "crimson", "trim": "gold", "side": "gold", "back": "crimson"},
          B.w_cloth(), name="cape", angle=70, grad=("z", -0.16, 0.10), shade={"": .5, "back": .25})

    hammer(b, B.weapon_matrix("Right"))
    skel = Human(B, cloth=dict(stiff=55, grav=10, damp=8, back=0.05), weapon_driven=True)
    return b, skel, clips.warden()


def ring_lame(s, dx, r):
    return dome_plate((s.x + dx, 0, s.z - 0.010), (r, r * 1.02, 0.115), 48, 88, -112, 112, nu=10, nv=2, thick=0.018,
                      axis=(1, 0, 0), up=(0, 0, 1))


def gate_shield(b, B):
    """Curved gate leaf lying along the upper arm: in the T-pose its outside faces up."""
    s = B["LeftUpperArm"]
    cx, L, W = s.x + 0.135, 0.35, 0.235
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
    g = patch(leaf(), 10, 10, 0.034, 1)
    if g.volume() < 0 or (g.v[g.f[0][1]] - g.v[g.f[0][0]]).cross(g.v[g.f[0][2]] - g.v[g.f[0][0]]).z < 0:
        f0 = leaf()
        g = patch(lambda u, v: f0(1 - u, v), 10, 10, 0.034, 1)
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


def beard(b, B):
    H = B["Head"]
    lobes = [((0, -0.128, -0.005), (0, -0.175, -0.060), (0, -0.185, -0.135), (0, -0.170, -0.200), (0.050, 0.062, 0.050, 0.014))]
    for x in (1, -1):
        lobes.append(((0.045 * x, -0.118, 0.010), (0.062 * x, -0.160, -0.045), (0.056 * x, -0.172, -0.105), (0.040 * x, -0.165, -0.160),
                      (0.040, 0.048, 0.036, 0.010)))
        lobes.append(((0.092 * x, -0.070, 0.045), (0.105 * x, -0.110, -0.010), (0.090 * x, -0.140, -0.065), (0.070 * x, -0.145, -0.112),
                      (0.030, 0.040, 0.032, 0.008)))
    for p0, p1, p2, p3, r in lobes:
        b.add(sweep([p0, p1, p2, p3], [(q, q * 0.72) for q in r], n=7, up=(0, -1, 0), sub=1).move(*H), "hair_grey",
              "Head", name="beard", angle=35, grad=("z", -0.12, 0.10))
    for x in (1, -1):  # moustache
        b.add(sweep([(0.004 * x, -0.160, 0.040), (0.036 * x, -0.166, 0.032), (0.070 * x, -0.150, 0.008), (0.096 * x, -0.132, -0.028)],
                    [(0.014, 0.012), (0.021, 0.015), (0.017, 0.013), (0.004, 0.004)], n=6, up=(0, -1, 0), sub=1).move(*H), "hair_grey",
              "Head", name="beard", angle=40, shade=0.62)
    b.add(lathe([(0.040, 0), (0.046, 0.008), (0.046, 0.026), (0.040, 0.034)], 10).scale(1, 0.75, 1).rot("X", -8).move(0, -0.180, -0.165).move(*H),
          "gold", "Head", name="beard", angle=30)


def helm(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 26:
            return 0.196
        if d < 52:
            return lerp(0.196, 0.150, (d - 26) / 26)
        if d < 62:
            return lerp(0.150, 0.010, (d - 52) / 10)
        if d < 95:
            return lerp(0.010, -0.010, (d - 62) / 33)
        return lerp(-0.010, -0.030, smooth(95, 180, d))
    g = cap(rows, 0.022, edge, top=0.004, n=28, thick=0.020)
    b.add(g.move(*H), {"": "steel", "trim": "gold", "in": "ink"}, "Head", name="helm", angle=38, grad=("z", -.10, .10))
    # brow band and nasal
    b.add(ring_plate(0, 0.002, 0.180, 0.222, 0.166, 0.170, -88, 88, n=12, m=1, thick=0.016, border=0, p=2.4).move(*H), "gold", "Head",
          name="helm", angle=30)
    b.add(prism([(-0.013, 0.0), (0.013, 0.0), (0.020, 0.10), (-0.020, 0.10)], 0.020, 0.006).rot("X", 8).move(0, -0.180, 0.092).move(*H),
          "gold", "Head", name="helm", angle=25)
    # crest: a gate arch running front to back
    n = 9
    prof = []
    for i in range(n + 1):
        a = math.radians(lerp(-62, 118, i / n))
        prof.append((V((0, 0.005 + math.sin(a) * 0.180, 0.150 + math.cos(a) * 0.200)),
                     V((0, 0.005 + math.sin(a) * (0.180 + 0.075 + 0.05 * math.sin(math.pi * i / n)),
                        0.150 + math.cos(a) * (0.200 + 0.060 + 0.05 * math.sin(math.pi * i / n)))))
                    )
    poly = [(p.y, p.z) for p, _ in prof] + [(q.y, q.z) for _, q in reversed(prof)]
    g = prism(poly, 0.046, 0.012).rot("Z", 90)
    b.add(g.move(*H), {"": "crimson", "edge": "crimson", "side": "crimson"}, "Head", name="helm", angle=25, grad=("z", -.1, .12))
    ridge = [p for p, _ in prof]
    b.add(sweep([p + V((0, 0, 0)) for p in ridge], [(0.034, 0.018)] * len(ridge), sec=kit.SQUARE, up=(0, 0, 1)).move(*H), "gold", "Head",
          name="helm", angle=30)
    for x in (1, -1):  # hinge discs
        b.add(lathe([(0.040, 0), (0.044, 0.010), (0.034, 0.022), (0.014, 0.024)], 10).rot("Y", 90 * x).move(0.150 * x, 0.012, 0.115).move(*H),
              "gold", "Head", name="helm", angle=25)
