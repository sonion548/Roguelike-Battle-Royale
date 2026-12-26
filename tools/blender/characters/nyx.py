"""Nyx: a hooded knife-dancer. Night-violet leathers, crescent daggers, and a long scarf that never stops moving."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V


def dagger(b, B, side, down):
    """Crescent blade; `down` holds it in reverse grip."""
    M = B.weapon_matrix(side) @ (Matrix.Rotation(math.pi, 4, "Y") if down else Matrix.Identity(4))
    w = "Weapon" + side

    def put(g, c, **k):
        b.add(g.xf(M), c, w, name="weapon", **k)
    put(sweep([(0, 0.004, -0.085), (0, 0, -0.03), (0, 0, 0.03), (0, 0.003, 0.070)], [(0.015, 0.020), (0.017, 0.021), (0.016, 0.020), (0.015, 0.019)], n=7, up=(0, 1, 0)),
        "darkleather", angle=40)
    put(lathe([(0.010, -0.150), (0.026, -0.128), (0.028, -0.108), (0.016, -0.086)], 6), "gold", angle=20)
    put(kit.rock(4, 0.015, 0.015, 0.018, n=10, bevel=0.0).move(z=-0.150), "e_violet", angle=0, shade=0.5)
    # winged guard
    put(prism([(-0.074, 0.118), (-0.036, 0.074), (0.0, 0.066), (0.030, 0.074), (0.052, 0.102), (0.030, 0.094), (0.0, 0.098), (-0.036, 0.100)], 0.036, 0.008).rot("Z", 90),
        "gold", angle=20)
    # blade: leading edge on the strike side (-Y)
    n = 9
    outer, inner = [], []
    for i in range(n + 1):
        t = i / n
        a = lerp(0.0, 1.15, t)
        cy = -0.018 - 0.30 * (1 - math.cos(a)) * 0.62
        cz = 0.085 + 0.40 * math.sin(a) / math.sin(1.15)
        w_ = 0.036 * (1 - t ** 2.2) + 0.010 * math.sin(math.pi * min(1, t * 1.6)) + 0.0005
        d = V((-math.sin(a) * 0.186, 0.40 * math.cos(a) / math.sin(1.15))).normalized()
        outer.append((cy - d.y * w_, cz + d.x * w_))
        inner.append((cy + d.y * w_ * 0.72, cz - d.x * w_ * 0.72))
    v, f, tag = [], [], []
    for (oy, oz), (iy, iz) in zip(outer, inner):
        my, mz = lerp(oy, iy, 0.55), lerp(oz, iz, 0.55)
        v += [(0, oy, oz), (0.0095, my, mz), (0, iy, iz), (-0.0095, my, mz)]
    for i in range(n):
        for j in range(4):
            k = (j + 1) % 4
            f.append((i * 4 + j, i * 4 + k, i * 4 + 4 + k, i * 4 + 4 + j))
            tag.append("edge" if j in (0, 3) else "")
    f += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    tag += ["", "edge"]
    put(kit.Geo(v, f, tag).outward(), {"": "iron", "edge": "silver"}, angle=12, shade={"": 0.45, "edge": 0.62}, grad=("z", -0.05, 0.2))
    for s in (1, -1):  # glowing fuller
        pts = [V((s * 0.0098, lerp(o[0], i[0], 0.62), lerp(o[1], i[1], 0.62))) for o, i in list(zip(outer, inner))[1:7]]
        put(sweep(pts, [(0.0052, 0.003), (0.0062, 0.003), (0.006, 0.003), (0.005, 0.003), (0.004, 0.003), (0.001, 0.001)], sec=kit.SQUARE, up=(s, 0, 0)), "e_violet", angle=20,
            shade=0.5)


def build():
    B = Body(hip=0.875, hip_w=0.088, knee=0.475, spine=0.975, chest=1.105, neck=1.315, head=1.385, top=1.76, sh_w=0.155, sh_z=1.265, upper=0.235, fore=0.215,
             hand=1.08, foot=0.98, stance=0.02, cloth=[(0.015, 0.105, 1.355), (0.035, 0.235, 1.215), (0.050, 0.330, 0.990), (0.060, 0.390, 0.720)])
    b = Builder("nyx")
    H = B["Head"]
    # ---- suit ------------------------------------------------------------
    body = b.add(loft([(0.775, 0.100, -0.082, 0.100), (0.845, 0.136, -0.094, 0.116), (0.915, 0.124, -0.088, 0.100), (0.995, 0.098, -0.078, 0.074), (1.065, 0.106, -0.092, 0.078),
                       (1.150, 0.130, -0.122, 0.094), (1.220, 0.138, -0.112, 0.100), (1.285, 0.112, -0.070, 0.082), (1.328, 0.058, -0.050, 0.052)], n=16, sub=1), "charcoal",
                 B.w_torso, name="torso", shade=0.62, grad=("z", -0.06, 0.05))
    b.add(shell([(1.010, 0.103, -0.084, 0.080), (1.080, 0.113, -0.102, 0.086), (1.155, 0.137, -0.133, 0.101), (1.215, 0.144, -0.122, 0.106), (1.262, 0.128, -0.090, 0.098)],
                n=18, sub=1, lip=0.010, depth=0.010), {"": "purple", "in": "ink"}, B.w_torso, name="torso", shade=0.44, grad=("z", -0.12, 0.06))
    # overlapping front wrap and straps
    for s, c, z0, z1 in ((1, "purple", 1.262, 1.020), (-1, "purple", 1.262, 1.020)):
        line = [V((lerp(0.092, -0.070, t) * s, -0.100 - 0.046 * math.sin(math.pi * min(1, 0.25 + 0.75 * t)), lerp(z0, z1, t))) for t in [i / 5 for i in range(6)]]
        b.add(sweep(line, [(0.017, 0.0065)] * 6, sec=kit.section(4, 8, math.pi / 4), up=(0, -1, 0)), "crystal_red" if s > 0 else "darkleather", B.w_torso, name="belt", angle=40)
    b.add(prism([(0, -0.030), (0.020, 0.0), (0, 0.030), (-0.020, 0.0)], 0.018, 0.006).move(0.004, -0.156, 1.135), "gold", B.w_torso, name="belt", angle=20)
    b.add(kit.rock(6, 0.010, 0.008, 0.014, n=10, bevel=0.0).move(0.004, -0.168, 1.135), "e_violet", B.w_torso, name="belt", angle=0, shade=0.5)
    # belts: one level, one slung low with throwing knives
    b.add(shell([(0.935, 0.128, -0.094, 0.104), (0.965, 0.124, -0.094, 0.098), (0.990, 0.114, -0.090, 0.090)], n=16, lip=0.012, depth=0.008), "darkleather", B.w_torso, name="belt",
          angle=35, shade=0.55)
    b.add(prism([(-0.030, -0.022), (0.030, -0.022), (0.038, 0), (0.030, 0.022), (-0.030, 0.022), (-0.038, 0)], 0.020, 0.007).move(0, -0.106, 0.963), "gold",
          {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    ring = []
    for i in range(16):
        a = kit.TAU * i / 16
        ring.append(V((0.146 * math.sin(a), 0.010 - 0.112 * math.cos(a), 0.880 - 0.045 * math.sin(a))))
    b.add(sweep(ring, [(0.0065, 0.016)] * 16, sec=kit.section(4, 8, math.pi / 4), up=(0, 0, 1), closed=True), "leather", "Hips", name="belt", angle=40, shade=0.45)
    for i, a in enumerate((52, 72, 92)):  # throwing knives on the left hip
        r = math.radians(a)
        p = V((0.156 * math.sin(r), 0.010 - 0.122 * math.cos(r), 0.880 - 0.045 * math.sin(r)))
        g = prism([(-0.011, 0.028), (-0.011, -0.030), (0.0, -0.092), (0.011, -0.030), (0.011, 0.028), (0.005, 0.034), (0.005, 0.060), (-0.005, 0.060), (-0.005, 0.034)], 0.010, 0.003)
        b.add(g.rot("Z", a).move(*p), "steel", {"Hips": .6, "LeftUpperLeg": .4}, name="belt", angle=20)
    # split tabard, longer on her left
    sk = B.w_skirt(0.93, 0.62, 0.9, knee=0.35, hug=1.0)
    for (a0, a1, L, sgn) in ((-36, 36, 0.42, 1), (150, 210, 0.46, 1), (50, 120, 0.32, 1), (-120, -56, 0.24, 1)):
        front = a0 == -36

        def tab(u, v, a0=a0, a1=a1, L=L):  # starts under the belt, stands clear of hip and thigh
            a = math.radians(lerp(a0, a1, u))
            r = lerp(-0.026, 0.020, smooth(0, 0.17, v)) + 0.040 * v
            point = 0.075 * (1 - abs(2 * u - 1)) * smooth(0.55, 1, v)
            return ((0.140 + r) * math.sin(a), 0.008 - (0.105 + r) * math.cos(a), lerp(0.960, 0.930 - L, v) - point)
        b.add(patch(tab, 4, 4, 0.010, "b l r", bw=0.09, bv=0.07, away=(0, 0.008, 0.75), back=True),
              {"": "crystal_red" if front else "purple", "trim": "gold" if front else "crystal_red", "side": "gold" if front else "crystal_red", "back": "ink"},
              sk, name="skirt", angle=60, shade={"": 0.42 if front else 0.36, "back": 0.5}, grad=("z", -0.10, 0.08))
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "charcoal", thigh=0.080, knee=0.054, calf=0.057, ankle=0.038, shade=0.60)
    k, f, u = B["LeftLowerLeg"], B["LeftFoot"], B["LeftUpperLeg"]
    b.add(loft([(0.09, 0.047, -0.040, 0.066), (0.18, 0.050, -0.044, 0.068), (0.29, 0.064, -0.066, 0.080), (0.39, 0.068, -0.078, 0.064), (0.455, 0.072, -0.092, 0.058), (0.458, 0.05, -0.066, 0.04)],
               n=10, sub=1).move(f.x, 0, 0), "darkleather", "LeftLowerLeg", mirror=True, name="legs", angle=50, shade=0.50, grad=("z", -0.12, 0.06))
    b.add(ring_plate(f.x, 0.002, 0.17, 0.445, 0.068, 0.090, -42, 42, n=4, m=4, thick=0.013, flare=-0.26, border=1, bw=.12, bv=.07), {"": "purple", "trim": "gold", "side": "gold"},
          "LeftLowerLeg", mirror=True, name="legs", angle=30, shade={"": .42})
    b.add(hull([(k.x - 0.036, -0.085, 0.44), (k.x + 0.036, -0.085, 0.44), (k.x, -0.118, 0.475), (k.x, -0.080, 0.560), (k.x - 0.040, -0.062, 0.48), (k.x + 0.040, -0.062, 0.48)], 0.004), "gold",
          {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=20)
    for z, c in ((0.70, "leather"), (0.645, "darkleather")):
        t = (u.z - z) / (u.z - k.z)
        b.add(lathe([(0.0, -0.013), (0.009, 0.0), (0.0, 0.013)], 10, closed=True).map(lambda p: V((p.x, p.y, p.z)) + V((p.x, p.y, 0)).normalized() * lerp(0.080, 0.064, t * 1.2) if
              (p.x or p.y) else V((math.cos(0), 0, p.z))).move(lerp(u.x, k.x, t), 0.0, z) if False else
              lathe([(lerp(0.081, 0.066, t), -0.013), (lerp(0.090, 0.075, t), 0.0), (lerp(0.081, 0.066, t), 0.013)], 8, closed=True).move(-lerp(u.x, k.x, t), -0.004, z), c, "RightUpperLeg",
              name="legs", angle=30, shade=0.5)
    # heel guard with a gold spur strap: what the chase camera sees of the boots
    b.add(ring_plate(f.x, 0.030, 0.085, 0.300, 0.062, 0.066, 118, 242, n=3, m=2, thick=0.012, flare=-0.10, border="t", bv=0.14), {"": "purple", "trim": "gold", "side": "gold"}, "LeftLowerLeg", mirror=True,
          name="legs", angle=40, shade={"": .46})
    add_boot(b, B, "darkleather", "ink", w=0.80, point=0.4, toe_up=0.018, shade=0.50)
    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "charcoal", r0=0.050, r1=0.040, r2=0.040, r3=0.030, shade=0.60)
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    b.add(sweep([(e.x + 0.030, 0.012, e.z), (e.x + 0.034, 0.012, e.z), (lerp(e.x, w.x, .6), 0.004, e.z), (w.x - 0.004, 0, e.z), (w.x - 0.002, 0, e.z)], [0.036, 0.053, 0.048, 0.040, 0.030],
                n=9, up=(0, 0, 1)), "purple", "LeftLowerArm", mirror=True, name="arms", angle=40, shade=0.30)
    for x in (0.062, 0.115, 0.165):
        r = lerp(0.053, 0.042, x / 0.2)
        b.add(lathe([(r, -0.007), (r + 0.006, 0.0), (r, 0.007)], 9, closed=True).rot("Y", 90).move(e.x + x, 0.006, e.z), "crystal_red" if x < 0.1 else "gold", "LeftLowerArm", mirror=True,
              name="arms", angle=30)
    b.add(prism([(-0.032, -0.080), (0.032, -0.080), (0.040, 0.010), (0.0, 0.115), (-0.040, 0.010)], 0.014, 0.006).rot("X", -90).rot("Z", 90).move(e.x + 0.085, 0.008, e.z + 0.054), "iron",
          "LeftLowerArm", mirror=True, name="arms", angle=20, shade=0.55)
    add_hand(b, B, "both", palm="darkleather", finger="skin_pale", curl=1.0, shade=0.48)
    # ---- one-sided petal pauldron (right) ----------------------------------
    s = B["RightUpperArm"]
    wt = {"RightShoulder": .45, "RightUpperArm": .55}
    for i, (r, dx, c) in enumerate(((0.092, -0.050, "iron"), (0.100, -0.022, "purple"), (0.104, 0.006, "iron"))):
        def pet(p, u, v, i=i):
            k = 1 + 0.40 * (1 - abs(2 * u - 1)) * smooth(0.5, 1, v)
            return V((p.x * k, p.y, p.z - 0.0))
        b.add(dome_plate((s.x + dx, 0, s.z - 0.010), (r, r * 0.98, r * 0.82), 4, 88, -100, 100, nu=6, nv=3, thick=0.014, border="b", bv=0.16, axis=(-0.75, 0, 0.9), up=(-1, 0, 0), fn=pet),
              {"": c, "trim": "gold", "side": "gold"}, wt, name="pauldron", angle=30, shade={"": 0.5 if c == "iron" else 0.42})
    # ---- cowl, scarf -------------------------------------------------------
    b.add(shell([(1.235, 0.172, -0.118, 0.132), (1.285, 0.150, -0.104, 0.118), (1.335, 0.098, -0.082, 0.092), (1.380, 0.086, -0.088, 0.088)], n=16, lip=0.012, depth=0.01), {"": "purple", "in": "ink"},
          B.w_torso, name="hood", angle=50, shade=0.27, grad=("z", -0.05, 0.06))
    for i, (z, rx, ry, rr, tilt, c) in enumerate(((1.330, 0.112, 0.106, 0.036, 0.030, 0.42), (1.372, 0.098, 0.100, 0.034, -0.016, 0.52))):
        pts = [V((rx * math.sin(t), 0.000 - ry * math.cos(t), z - tilt * math.cos(t) + 0.010 * math.sin(2 * t))) for t in [kit.TAU * j / 12 for j in range(12)]]
        b.add(sweep(pts, [(rr * 0.80, rr)] * 12, n=6, up=(0, 0, 1), closed=True), "crystal_red", {"Chest": .55, "Neck": .45}, name="scarf", angle=50, shade=c, grad=("z", -.1, .1))
    b.add(kit.rock(12, 0.044, 0.032, 0.044, n=12, bevel=0.006).move(0.040, 0.112, 1.345), "crystal_red", "Chest", name="scarf", angle=30, shade=0.48)
    cw = B.w_cloth(blend=0.09)
    c = B.cloth_pts
    for off, L, wd, ph in ((0.050, 1.0, 0.060, 0.0), (-0.052, 0.80, 0.052, 1.4)):
        def tail(u, v, off=off, L=L, wd=wd, ph=ph):
            t = v * L * 3
            i = min(2, int(t))
            p = c[i].lerp(c[i + 1], t - i)
            w_ = wd * (0.45 + 0.85 * smooth(0, 0.5, v))
            fork = 0.075 * abs(2 * u - 1) * smooth(0.88, 1, v)
            d = (c[i + 1] - c[i]).normalized()
            x = off * (0.35 + 0.9 * v)
            return p + V((x + (2 * u - 1) * w_, 0.014 * math.sin(v * 7 + ph) + 0.012 * (2 * u - 1) ** 2, 0)) + d * fork
        b.add(patch(tail, 4, 10, 0.009, "b", bv=0.05, out=(0, 1, 0.3)), {"": "crystal_red", "trim": "gold", "side": "crystal_red", "back": "crystal_red"}, cw, name="scarf", angle=80,
              shade={"": 0.50, "back": 0.32, "trim": .5}, grad=("z", -0.16, 0.08))
    # ---- head ------------------------------------------------------------
    add_neck(b, B, "charcoal", shade=0.5, r=(0.056, 0.050, 0.052))
    rows = head_rows(w=0.96, jaw=0.80, chin=0.002)
    hd = b.add(skull(rows, n=20, profile=0.35).move(*H), "skin_pale", "Head", name="head", angle=180, shade=0.44, grad=("z", -0.04, 0.05))
    # half mask over nose and jaw
    mr = [(r[0], r[1] + 0.009, r[2] - 0.010, r[3] + 0.004, r[4]) for r in kit.refine(rows, 1) if r[0] < 0.092]
    mr[-1] = (0.086,) + mr[-1][1:]
    b.add(shell(mr, n=20, lip=0.008, depth=0.006).map(lambda p: V((p.x, p.y - 0.020 * math.exp(-(p.x / 0.028) ** 2 - ((p.z - 0.060) / 0.040) ** 2), p.z + 0.020 *
          math.exp(-(p.x / 0.030) ** 2) * smooth(0.05, 0.086, p.z)))).move(*H), {"": "ink", "in": "ink"}, "Head", name="head", angle=60, shade=0.72, grad=("z", -0.1, 0.12))
    add_face(b, B, hd, iris="crystal_violet", brow="hair_black", skin="skin_pale", size=(0.0405, 0.0320), tilt=12, lid=0.34, lash=1.35, brow_tilt=16, brow_h=0.009, brow_z=0.169,
             mouth=0, nose=None, ears=False, eye=(0.054, 0.120), tone=0.44)
    b.strip([hd], [(0.030, 0.222), (0.044, 0.190), (0.050, 0.160)], [0.0008, 0.0030, 0.0012], "crystal_red", origin=(H.x, H.y - 1, H.z), eps=0.0025, shade=0.7)
    # hair under the hood
    b.add(cap(rows, 0.010, lambda a: 0.225 if math.degrees(a) < 55 else lerp(0.225, 0.02, smooth(55, 95, math.degrees(a))), n=18, thick=0.012).move(*H), {"": "hair_black", "in": "ink"},
          "Head", name="hair", angle=70)
    for pts, r in (([(0.034, -0.120, 0.250), (-0.030, -0.156, 0.226), (-0.080, -0.146, 0.180), (-0.112, -0.120, 0.110)], [0.020, 0.036, 0.030, 0.003]),
                   ([(0.030, -0.122, 0.252), (0.072, -0.146, 0.222), (0.102, -0.128, 0.185), (0.120, -0.104, 0.130)], [0.020, 0.028, 0.022, 0.003]),
                   ([(-0.108, -0.092, 0.200), (-0.132, -0.112, 0.120), (-0.128, -0.128, 0.040), (-0.108, -0.142, -0.040)], [0.020, 0.028, 0.022, 0.003]),
                   ([(0.110, -0.090, 0.190), (0.130, -0.110, 0.120), (0.126, -0.124, 0.050), (0.112, -0.132, 0.000)], [0.018, 0.024, 0.018, 0.003])):
        b.add(lock(pts, r, n=5, flat=0.5, up=V(pts[1]) - V((0, 0.02, 0.15))).move(*H), "hair_black", "Head", name="hair", angle=35, shade=0.60, grad=("z", -0.05, 0.12))
    hood(b, B, rows)
    dagger(b, B, "Right", False)
    dagger(b, B, "Left", True)
    skel = Human(B, cloth=dict(stiff=16, grav=6.5, damp=4.0, back=0.10, top=0.25, ground=0.06))
    return b, skel, clips.nyx()


def hood(b, B, rows):
    """Deep pointed hood: rings from the face opening to a drooping tip behind the head."""
    H = B["Head"]
    n = 18
    # stations: centre (y, z), half width, half height, tilt of the ring plane (deg), openness at the chin
    st = [(-0.160, 0.128, 0.108, 0.166, -14), (-0.140, 0.130, 0.138, 0.188, -12), (-0.075, 0.136, 0.158, 0.212, -6), (0.015, 0.138, 0.164, 0.216, 4), (0.095, 0.128, 0.150, 0.200, 16),
          (0.165, 0.108, 0.112, 0.152, 32), (0.228, 0.080, 0.066, 0.092, 48), (0.290, 0.030, 0.034, 0.046, 66), (0.335, -0.040, 0.010, 0.012, 84)]
    rings = []
    for k, (y, z, hw, hh, tl) in enumerate(st):
        t = math.radians(tl)
        ring = []
        for i in range(n):
            a = kit.TAU * i / n
            x = hw * kit.spow(math.sin(a), 0.92)
            h = hh * math.cos(a)
            if h > 0:  # ridge line along the top
                h *= 1 + 0.17 * math.exp(-(x / 0.040) ** 2) * (1 if k < 7 else 0)
            else:
                h *= 0.86
            fold = 1 + (0.050 * math.cos(a * 7) * smooth(0.0, 0.7, -math.cos(a) + 0.4 * (k > 3)) if 1 < k < 8 else 0)
            x, h = x * fold, h * fold
            ring.append(V((x, y + h * math.sin(t) * 0.8 * (1 if h > 0 else 0.5), z + h * math.cos(t))))
        rings.append(ring)
    # peak over the brow
    for i, p in enumerate(rings[0]):
        k = math.exp(-(p.x / 0.05) ** 2) * smooth(0.10, 0.28, p.z)
        p += V((0, -0.040 * k, -0.026 * k))
    inner = [[p + V((-p.x, 0, 0.128 - p.z)).normalized() * 0.014 + V((0, 0.004, 0)) for p in rings[0]]]
    inner += [[p + V((-p.x, 0, 0.128 - p.z)).normalized() * 0.022 + V((0, 0.0, 0)) for p in rings[2]]]
    g = kit.stitch(list(reversed(inner)) + rings, cap0=False)
    tags = []
    for i, q in enumerate(g.f):
        tags.append("in" if i < n else "trim" if i < 3 * n else "")
    g.tag = tags
    # the floor of the hood would cut the neck: open it by lifting nothing, the scarf hides the seam
    hd = b.add(g.move(*H), {"": "purple", "in": "ink", "trim": "gold"}, "Head", name="hood", angle=34, shade={"": 0.30, "trim": 0.40, "in": 0.35}, grad=("z", -0.14, 0.12))
    # crescent sign on both sides of the hood, readable from the chase camera
    n = 9
    arc = [(-0.052 * math.cos(math.radians(a)), 0.052 * math.sin(math.radians(a))) for a in [lerp(-118, 118, i / n) for i in range(n + 1)]]
    arc += [(0.016 - 0.044 * math.cos(math.radians(a)), 0.044 * math.sin(math.radians(a))) for a in [lerp(104, -104, i / n) for i in range(n + 1)]]
    m = len(arc)
    fc = [(i, i + 1, m - 2 - i, m - 1 - i) for i in range(n)]
    for s in (1, -1):
        b.decal([hd], [(x, y + 0.0) for x, y in arc], "gold", faces=fc, origin=(s * 0.75, 0.60, H.z + 0.175), look=(-s * 0.80, -0.60, 0), right=(s * -0.60, 0.80, 0) if s < 0 else (0.60, -0.80, 0),
                eps=0.004, shade=0.55)
