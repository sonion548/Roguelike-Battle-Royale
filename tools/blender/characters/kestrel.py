"""Kestrel: long-range scout wearing the plumage of the small falcon she is named after."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V

NOCK = V((0, 0.165, 0.012))     # string rest point in bow space
TIP = (0.118, 0.655)            # string anchor (y, z) on each limb


def bow(b, B):
    M = B.weapon_matrix("Left")

    def put(g, c, w="WeaponLeft", **k):
        b.add(g.xf(M), c, w, name="weapon", **k)
    put(sweep([(0, 0, -0.085), (0, -0.006, -0.03), (0, -0.006, 0.03), (0, 0, 0.085)], [(0.020, 0.026), (0.019, 0.021), (0.019, 0.021), (0.020, 0.026)],
              n=8, up=(0, 1, 0)), "darkleather")
    for s in (1, -1):
        path = [(0, 0.004, 0.075 * s), (0, -0.030, 0.20 * s), (0, -0.012, 0.36 * s), (0, 0.062, 0.52 * s), (0, 0.120, 0.63 * s),
                (0, 0.105, 0.715 * s), (0, 0.055, 0.765 * s)]
        put(sweep(path, [(0.021, 0.030), (0.020, 0.030), (0.017, 0.025), (0.014, 0.020), (0.012, 0.017), (0.010, 0.016), (0.003, 0.005)],
                  sec=kit.section(6, 2.6), up=(0, 1, 0), sub=1), "wood_dark", angle=35, grad=("z", -0.05 * s, 0.10 * s))
        put(lathe([(0.026, 0), (0.030, 0.008), (0.030, 0.026), (0.024, 0.034)], 8).move(z=0.080 if s > 0 else -0.114).move(y=0.002), "gold", angle=25)
        # wing vanes along the back of each limb
        for i, (y, z, L, w) in enumerate(((-0.040, 0.13, 0.20, 0.060), (-0.034, 0.25, 0.19, 0.055), (-0.006, 0.37, 0.17, 0.048), (0.046, 0.48, 0.14, 0.040))):
            d = V((0, -0.42 + 0.10 * i, s * 1.0))
            put(along((0, y, z * s), d, (1, 0, 0), feather(L, w, 0.013)), {"": "slate" if i % 2 else "blue", "tip": "cream", "back": "slate"},
                angle=20, shade={"": .5, "back": .45})
        put(lathe([(0.012, 0), (0.017, 0.006), (0.017, 0.016), (0.011, 0.022)], 6).move(0, TIP[0], TIP[1] * s - 0.011), "gold", angle=25)
    # string: two straight halves meeting at the nock point, which follows the Aux bone
    for s in (1, -1):
        g = sweep([(0, TIP[0] + 0.004, TIP[1] * s), NOCK], [0.0036, 0.0036], n=4)
        g.xf(M)
        mid = M @ NOCK
        b.add(g, "cream", lambda p, mid=mid: "Aux" if (p - mid).length < 0.05 else "WeaponLeft", name="weapon", shade=0.8, ao=0)


def arrow(b, B):
    """Modelled with its nock in the right hand, pointing forward (-Y); the clip aims and hides it."""
    g0 = B.grip["Right"]

    def put(g, c, **k):
        b.add(g.move(*g0), c, "WeaponRight", name="arrow", ao=0.0, **k)
    put(sweep([(0, 0.01, 0), (0, -0.70, 0)], [0.0065, 0.0065], n=5), "wood_light")
    put(sweep([(0, -0.68, 0), (0, -0.705, 0), (0, -0.80, 0)], [(0.010, 0.006), (0.026, 0.009), (0.001, 0.001)], sec=kit.DIAMOND), "e_gold", angle=20,
        shade=0.45)
    for i in range(3):
        g = feather(0.13, 0.050, 0.004).rot("X", 90).move(0.0, -0.005, 0.018).rot("Y", 120 * i)
        put(g, {"": "rust", "tip": "cream", "back": "rust"}, angle=20)


def volley(b, B):
    """Four more arrows fanned out beside the first; only the volley shows them."""
    g0 = B.grip["Right"]
    for a in (-22, -11, 11, 22):
        for g, c in ((sweep([(0, 0.01, 0), (0, -0.70, 0)], [0.0065, 0.0065], n=3), "wood_light"),
                     (sweep([(0, -0.68, 0), (0, -0.705, 0), (0, -0.80, 0)], [(0.010, 0.006), (0.026, 0.009), (0.001, 0.001)], sec=kit.DIAMOND), "e_gold"),
                     (feather(0.13, 0.050, 0.004).rot("X", 90).move(0.0, -0.005, 0.018), "rust")):
            b.add(g.move(0, 0.10, 0).rot("Z", a).move(0, -0.10, 0).move(*g0), c, "Volley", name="arrow", ao=0.0, angle=20, shade=0.45 if c == "e_gold" else 0.5)


def volley_hook(sk, out, p):
    r, h, _ = out["WeaponRight"]
    s = max(0.01, min(p.get("volley", (0,))[0], p.get("arrow", (0,))[0]))
    return r, h, V((s, s, s))


def nock_point(sk, out):
    r, p, _ = out["WeaponLeft"]
    B = sk.body
    return p + r @ (B.weapon_matrix("Left") @ NOCK - B.grip["Left"])


def aux_hook(sk, out, p):
    B = sk.body
    rest = nock_point(sk, out)
    r, h, _ = out["RightHand"]
    hand = h + r @ (B.grip["Right"] - B["RightHand"] + V((-0.030, 0, 0.012)))
    return out["WeaponLeft"][0], rest.lerp(hand, p.get("nock", (0,))[0]), V((1, 1, 1))


def arrow_hook(sk, out, p):
    n = aux_hook(sk, out, p)[1]
    s = max(0.01, p.get("arrow", (0,))[0])
    r, h, _ = out["WeaponLeft"]
    aim = (h + r.col[2] * 0.0 + r @ V((0, -0.025, 0)) - n)
    fire = r @ V((1, 0, 0))   # bow forward is the finger direction of the left hand
    d = (aim.normalized() * 0.9 + fire * 0.1).normalized()
    q = V((0, -1, 0)).rotation_difference(d).to_matrix()
    fly = p.get("shot", (0,))[0]
    return q, n + d * fly, V((s, s, s))


def build():
    B = Body(hip=0.89, hip_w=0.090, knee=0.485, spine=0.99, chest=1.12, neck=1.335, head=1.405, top=1.78, sh_w=0.158, sh_z=1.285,
             upper=0.235, fore=0.215, hand=1.10, foot=0.98, stance=0.02,
             cloth=[(0, 0.12, 1.27), (0, 0.185, 1.03), (0, 0.215, 0.78), (0, 0.235, 0.50)])
    B.b["Aux"] = (B.weapon_matrix("Left") @ NOCK, B.weapon_matrix("Left") @ NOCK + V((0, 0, 0.1)), "Head")
    B.b["Volley"] = (B.grip["Right"], B.grip["Right"] + V((0, -0.2, 0)), "RightHand")
    b = Builder("kestrel")
    H = B["Head"]
    # ---- body ------------------------------------------------------------
    b.add(loft([(0.79, 0.105, -0.085, 0.105), (0.86, 0.142, -0.098, 0.122), (0.93, 0.134, -0.092, 0.108), (1.01, 0.104, -0.082, 0.080),
                (1.08, 0.108, -0.092, 0.082), (1.16, 0.130, -0.122, 0.096), (1.235, 0.142, -0.116, 0.102), (1.30, 0.120, -0.075, 0.086),
                (1.345, 0.060, -0.052, 0.054)], n=14, sub=0), "charcoal", B.w_torso, name="torso", shade=0.55)
    jerkin = b.add(shell([(0.995, 0.110, -0.090, 0.086), (1.08, 0.116, -0.104, 0.090), (1.16, 0.139, -0.134, 0.104), (1.23, 0.151, -0.128, 0.110),
                          (1.292, 0.134, -0.090, 0.096)], n=18, sub=1, lip=0.012, depth=0.012), {"": "cream", "in": "leather"}, B.w_torso,
                   name="torso", grad=("z", -0.14, 0.08))
    # breast bars, like the streaked chest of the bird
    for i, (x, z) in enumerate(((0.030, 0.0), (0.078, 0.012), (0.052, -0.046), (0.098, -0.036), (0.030, -0.085), (0.074, -0.082))):
        k = 0.012
        for sx in (1, -1):
            b.decal([jerkin], [(sx * x, 1.235 + z + k * 1.3), (sx * x + k, 1.235 + z), (sx * x, 1.235 + z - k * 1.9), (sx * x - k, 1.235 + z)],
                    "rust", spread=(1.0,), eps=0.003, shade=0.35)
    # crossed quiver strap and belt
    strap = lambda k: [V((lerp(-0.135, 0.128, t), -0.105 - 0.045 * math.sin(math.pi * t) * (1 if t > .1 else .8), lerp(1.300, 1.02, t))) for t in
                       [i / 6 for i in range(7)]]
    b.add(sweep(strap(0), [(0.020, 0.008)] * 7, sec=kit.section(4, 8, math.pi / 4), up=(0, -1, 0)), "leather", B.w_torso, name="belt", angle=40)
    b.add(prism([(-0.024, -0.024), (0.024, -0.024), (0.024, 0.024), (-0.024, 0.024)], 0.018, 0.006).rot("Y", 40).move(0.0, -0.157, 1.160), "gold",
          B.w_torso, name="belt", angle=20)
    b.add(shell([(0.945, 0.138, -0.100, 0.112), (0.975, 0.134, -0.100, 0.106), (1.010, 0.120, -0.095, 0.095)], n=16, lip=0.014, depth=0.01), "leather",
          B.w_torso, name="belt", angle=35)
    b.add(prism([(-0.034, -0.030), (0.034, -0.030), (0.044, 0.004), (0, 0.040), (-0.044, 0.004)], 0.024, 0.008).move(0, -0.112, 0.976), "gold",
          {"Hips": .5, "Spine": .5}, name="belt", angle=20)
    # split tunic skirt: a front/back panel each side, plus feather tassets over the hips
    sk = B.w_skirt(0.96, 0.66, 0.88, hug=1.0)
    b.add(shell([(0.655, 0.176, -0.140, 0.165), (0.76, 0.166, -0.128, 0.150), (0.86, 0.152, -0.112, 0.132), (0.965, 0.136, -0.098, 0.108)], n=18,
                lip=0.012, depth=0.02), {"": "rust", "in": "wine"}, sk, name="skirt", grad=("z", -0.10, 0.10), angle=60)
    for row, (z, L, n, r) in enumerate(((0.80, 0.19, 9, 0.0), (0.90, 0.17, 9, 0.006))):
        for i in range(n):
            a = math.radians(lerp(40, 180, (i + 0.5 * (row % 2)) / (n - 0.5)))
            if a > math.pi:
                continue
            for s in (1, -1):
                w = lerp(0.158, 0.138, row) + r
                p = V((s * w * math.sin(a), 0.010 - (w * 0.80) * math.cos(a), z + 0.045))
                nrm = V((s * math.sin(a), -math.cos(a), 0.12))
                b.add(along(p, V((s * math.sin(a) * 0.30, -math.cos(a) * 0.30, -1)), nrm, feather(L, 0.078, 0.012)),
                      {"": "rust" if row == 0 else "slate", "tip": "charcoal" if row == 0 else "cream", "back": "wine"}, sk, name="feathers",
                      angle=30, shade={"": 0.45 + 0.08 * (i % 2), "back": 0.35})
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "charcoal", thigh=0.080, knee=0.054, calf=0.058, ankle=0.040, shade=0.58)
    k, f = B["LeftLowerLeg"], B["LeftFoot"]
    x = f.x
    b.add(loft([(0.10, 0.052, -0.045, 0.072), (0.17, 0.052, -0.044, 0.070), (0.28, 0.066, -0.066, 0.082), (0.39, 0.071, -0.080, 0.066),
                (0.445, 0.077, -0.092, 0.062), (0.492, 0.074, -0.086, 0.060), (0.497, 0.058, -0.066, 0.046)], n=10, sub=0).move(x, 0, 0), "mustard",
               lambda p: {"LeftLowerLeg": 1 - 0.5 * smooth(0.40, 0.49, p.z), "LeftUpperLeg": 0.5 * smooth(0.40, 0.49, p.z)}, mirror=True,
          name="legs", grad=("z", -0.16, 0.06), angle=50)
    for i in range(2):  # boot wraps
        z = 0.19 + 0.12 * i
        r = 0.058 + 0.007 * i
        b.add(lathe([(r, -0.014), (r + 0.007, -0.008), (r + 0.007, 0.008), (r, 0.014)], 10, closed=True).scale(1, 1.12, 1).rot("X", 8 - 8 * i)
              .move(x, 0.012 - 0.003 * i, z), "leather", "LeftLowerLeg", mirror=True, name="legs", angle=30)
    b.add(dome_plate((k.x, -0.020, 0.482), (0.060, 0.066, 0.072), 0, 80, 0, 360, nu=6, nv=2, thick=0.012, axis=(0, -1, 0.1)), {"": "leather", "trim": "gold"},
          {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=30)
    add_boot(b, B, "mustard", "darkleather", w=0.86, point=0.25, shade=0.42)
    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "skin_brown", r0=0.050, r1=0.041, r2=0.041, r3=0.031)
    e, w = B["LeftLowerArm"], B["LeftHand"]
    s0 = B["LeftUpperArm"]
    b.add(sweep([(s0.x - 0.045, 0, s0.z), (s0.x, 0, s0.z), (s0.x + 0.055, 0.002, s0.z), (s0.x + 0.115, 0.004, s0.z), (s0.x + 0.112, 0.004, s0.z)],
                [0.052, 0.062, 0.062, 0.060, 0.050], n=10, up=(0, 0, 1)), "cream", B.w_arm, mirror=True, name="arms", angle=28, shade=0.42)
    b.add(sweep([(e.x + 0.050, 0.010, e.z), (e.x + 0.056, 0.010, e.z), (lerp(e.x, w.x, .6), 0.004, e.z), (w.x - 0.012, 0, e.z), (w.x - 0.010, 0, e.z)],
                [0.040, 0.054, 0.050, 0.043, 0.036], n=10, up=(0, 0, 1)), "leather", "LeftLowerArm", mirror=True, name="arms", angle=40)
    for i in range(3):  # bracer plumes sweep off the elbow
        b.add(along((e.x + 0.115 - 0.028 * i, 0.0, e.z + 0.046), (-0.85, 0.25, 0.42), (0.35, -0.1, 1), feather(0.150 - 0.012 * i, 0.055, 0.012)),
              {"": "slate" if i % 2 else "blue", "tip": "cream", "back": "slate"}, "LeftLowerArm", mirror=True, name="feathers", angle=30)
    add_hand(b, B, "both", palm="mustard", finger="skin_brown", curl=1.0, shade=0.45)
    # ---- mantle and cloak -------------------------------------------------
    cw = B.w_cloth(root_blend=0.10)

    def cloak(u, v):
        a = lerp(-1, 1, u)
        wd = lerp(0.150, 0.310, v ** 0.75) * (1 - 0.10 * v * v)
        tips = 0.17 * (1 - math.exp(-(a * 2.1) ** 2)) - 0.06 * smooth(0.82, 1, abs(a))
        z = lerp(1.300, 0.66 - tips, v)
        wrap = 0.115 * a * a * (1 - v * 0.55)
        return (a * wd, 0.108 + 0.110 * smooth(0, 0.5, v) + 0.040 * v - wrap, z)
    b.add(patch(cloak, 12, 6, 0.012, 0, out=(0, 1, 0)), {"": "rust", "back": "wine", "side": "wine"}, cw, name="cloak", angle=70,
          grad=("z", -0.10, 0.08), shade={"": 0.45, "back": 0.4})
    rows = [(0.99, 11, 0.21, 0.082), (0.78, 11, 0.20, 0.080), (0.57, 10, 0.19, 0.078), (0.37, 9, 0.17, 0.076)]
    for r, (v, n, L, wd) in enumerate(rows):
        for i in range(n):
            u = (i + 0.5) / n
            p, q = V(cloak(u, v)), V(cloak(u, max(0, v - 0.08)))
            d = (p - q).normalized()
            a = lerp(-1, 1, u)
            nrm = V((a * 0.5, 1, 0.1))
            d = (d + V((a * 0.10, 0.10, 0))).normalized()
            long = 1.35 if r == 0 and 0.12 < u < 0.30 or r == 0 and 0.70 < u < 0.88 else 1.0
            pos = p + V((0, 0.010, 0)) - d * (0.02 if r == 0 else 0.10)
            c = {"": "rust", "tip": "charcoal", "back": "wine"} if r else {"": "charcoal", "tip": "cream", "back": "charcoal"}
            b.add(along(pos, d, nrm, feather(L * long, wd, 0.014)), c, cw, name="feathers", angle=30,
                  shade={"": 0.42 + 0.07 * ((i + r) % 2) + 0.03 * (3 - r), "back": 0.35}, grad=("z", -0.04, 0.04))
    # shoulder mantle: slate plumes over both shoulders
    for r, (n, rad, z0, L, wd, tilt) in enumerate(((13, 0.150, 1.285, 0.175, 0.082, -0.55), (11, 0.108, 1.335, 0.155, 0.080, -0.42))):
        for i in range(n):
            a = math.radians(lerp(38, 322, i / (n - 1)))
            sx, cy = math.sin(a), -math.cos(a)
            p = V((sx * rad * 1.02, 0.012 + cy * rad * 0.66, z0 - 0.012 * abs(sx)))
            d = V((sx * 1.0, cy * 0.75, tilt - 0.35 * (1 - abs(sx))))
            side = "Left" if sx > 0 else "Right"
            sh = 0.65 * smooth(0.5, 1.0, abs(sx)) if r == 0 else 0.35 * smooth(0.5, 1.0, abs(sx))
            b.add(along(p, d, (sx * 0.4, cy * 0.4, 1), feather(L, wd, 0.016, bend=0.015)),
                  {"": "slate" if r else "blue", "tip": "cream" if r == 0 else "slate", "back": "navy"}, {"Chest": 1 - sh, side + "Shoulder": sh * .5,
                   side + "UpperArm": sh * .5}, name="feathers", angle=30, shade={"": 0.46 + 0.08 * (i % 2), "back": 0.35})
    # scarf collar
    ring = [V((0.088 * math.sin(t), 0.002 - 0.080 * math.cos(t), 1.352 - 0.022 * math.cos(t))) for t in [kit.TAU * i / 12 for i in range(12)]]
    b.add(sweep(ring, [(0.022, 0.032)] * 12, n=6, up=(0, 0, 1), closed=True), "mustard", {"Chest": .6, "Neck": .4}, name="torso", angle=60)
    # ---- quiver ----------------------------------------------------------
    qx = Matrix.Translation((-0.165, 0.085, 0.80)) @ Matrix.Rotation(math.radians(-16), 4, "Y") @ Matrix.Rotation(math.radians(24), 4, "X")
    b.add(lathe([(0.030, -0.16), (0.046, -0.15), (0.050, 0.15), (0.056, 0.155), (0.056, 0.185), (0.042, 0.185), (0.040, 0.15)], 8).xf(qx),
          "leather", {"Hips": .8, "RightUpperLeg": .2}, name="quiver", angle=30, grad=("z", -.1, .1))
    for i, (x, y) in enumerate(((0.016, 0.012), (-0.018, 0.010), (0.0, -0.018))):
        b.add(sweep([(x, y, 0.1), (x * 1.3, y * 1.3, 0.24)], [0.006, 0.006], n=4).xf(qx), "wood_light", {"Hips": .8, "RightUpperLeg": .2}, name="quiver")
        for q in (0, 90):
            b.add(feather(0.085, 0.050, 0.004).rot("Z", q + 30 * i).move(x * 1.3, y * 1.3, 0.20).xf(qx), {"": "rust", "tip": "cream", "back": "rust"},
                  {"Hips": .8, "RightUpperLeg": .2}, name="quiver", angle=20)
    # ---- head ------------------------------------------------------------
    add_neck(b, B, "skin_brown")
    rows_h = soft_rows(w=0.98, jaw=1.0)
    hd = b.add(sculpted_head(rows_h, n=24, nose=1.05, chin=1.25, cheek=1.0).move(*H), "skin_brown", "Head", name="head", angle=180, grad=("z", -0.04, 0.05))
    # falcon cheek marks, painted before the eyes
    b.strip([hd, hd], [(0.052, 0.080), (0.055, 0.066), (0.056, 0.052), (0.054, 0.036), (0.050, 0.018)], [0.011, 0.0105, 0.009, 0.006, 0.0012], "charcoal", origin=(H.x, H.y - 1, H.z), mirror=True,
            eps=0.0028, shade=0.4)
    add_face(b, B, hd, iris="gold", brow="charcoal", skin="skin_brown", size=(0.0345, 0.0285), tilt=10, lid=0.26, lash=1.2, eye=(0.0560, 0.108), brow_tilt=13, brow_h=0.0072, brow_w=0.038, brow_z=0.151,
             mouth=0.028, mouth_z=0.0195, smile=0.006, nose=None, lips="wine")
    hair(b, B, rows_h)
    bow(b, B)
    arrow(b, B)
    volley(b, B)
    skel = Human(B, cloth=dict(stiff=48, grav=9, damp=7, back=0.04, top=0.05, ground=0.24, fall=-0.12), hooks={"Aux": aux_hook, "WeaponRight": arrow_hook, "Volley": volley_hook})
    return b, skel, clips.kestrel()


def hair(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 50:
            return 0.232 - 0.018 * smooth(0, 50, d)
        if d < 75:
            return lerp(0.214, 0.115, (d - 50) / 25)
        return lerp(0.115, 0.020, smooth(75, 130, d))
    b.add(cap(rows, 0.012, edge, n=18, thick=0.014).move(*H), {"": "slate", "in": "ink", "trim": "slate"}, "Head", name="hair", angle=70,
          grad=("z", -0.15, 0.10))
    # swept locks: roots on the brow and temples, tips behind the head
    L = [
        ([(0.020, -0.128, 0.246), (0.052, -0.120, 0.292), (0.075, -0.030, 0.335), (0.080, 0.090, 0.330)], [0.024, 0.040, 0.044, 0.006]),
        ([(-0.028, -0.126, 0.244), (-0.050, -0.126, 0.300), (-0.030, -0.040, 0.352), (-0.020, 0.090, 0.356)], [0.024, 0.044, 0.050, 0.006]),
        ([(0.082, -0.108, 0.216), (0.128, -0.070, 0.240), (0.148, 0.030, 0.240), (0.140, 0.150, 0.200)], [0.020, 0.036, 0.040, 0.005]),
        ([(-0.082, -0.108, 0.216), (-0.128, -0.070, 0.240), (-0.148, 0.030, 0.240), (-0.140, 0.150, 0.200)], [0.020, 0.036, 0.040, 0.005]),
        ([(0.090, 0.060, 0.260), (0.090, 0.140, 0.240), (0.075, 0.195, 0.170), (0.060, 0.230, 0.090)], [0.040, 0.050, 0.040, 0.005]),
        ([(-0.090, 0.060, 0.260), (-0.090, 0.140, 0.240), (-0.075, 0.195, 0.170), (-0.060, 0.230, 0.090)], [0.040, 0.050, 0.040, 0.005]),
        ([(0.0, 0.080, 0.310), (0.0, 0.170, 0.270), (0.0, 0.215, 0.170), (0.0, 0.250, 0.070)], [0.045, 0.055, 0.045, 0.005]),
        ([(0.075, 0.110, 0.090), (0.075, 0.150, 0.040), (0.060, 0.175, -0.020), (0.045, 0.200, -0.050)], [0.035, 0.035, 0.025, 0.004]),
        ([(-0.075, 0.110, 0.090), (-0.075, 0.150, 0.040), (-0.060, 0.175, -0.020), (-0.045, 0.200, -0.050)], [0.035, 0.035, 0.025, 0.004]),
        ([(0.118, -0.082, 0.170), (0.138, -0.076, 0.120), (0.134, -0.072, 0.060), (0.118, -0.082, 0.010)], [0.016, 0.022, 0.018, 0.003]),
        ([(-0.118, -0.082, 0.170), (-0.138, -0.076, 0.120), (-0.134, -0.072, 0.060), (-0.118, -0.082, 0.010)], [0.016, 0.022, 0.018, 0.003]),
    ]
    for i, (pts, r) in enumerate(L):
        up = V(pts[1]) - V((0, 0.02, 0.15))
        b.add(lock(pts, r, n=5, flat=0.55, up=up).move(*H), "slate", "Head", name="hair", angle=35, shade=0.52 + 0.06 * (i % 2),
              grad=("y", -0.06, 0.08))
    # circlet and crest plumes
    b.add(ring_plate(0, 0.002, 0.196, 0.220, 0.148, 0.150, -80, 80, n=12, m=1, thick=0.012, border="", p=2.4).move(*H), "gold", "Head", name="hair",
          angle=30)
    b.add(prism([(0, -0.030), (0.020, 0.0), (0, 0.034), (-0.020, 0.0)], 0.018, 0.007).move(0, -0.160, 0.208).move(*H), "e_gold", "Head", name="hair",
          angle=20, shade=0.45)
    for s in (1, -1):
        for i, (z, L_, dz) in enumerate(((0.215, 0.30, 0.55), (0.190, 0.25, 0.25), (0.168, 0.20, 0.0))):
            b.add(along(V((s * 0.146, -0.012 + 0.012 * i, z)) + H, (s * 0.42, 0.85, dz), (s, -0.45, 0), feather(L_, 0.066, 0.012, bend=0.02)),
                  {"": "rust" if i == 1 else "mustard", "tip": "cream", "back": "rust"}, "Head", name="feathers", angle=30)
        b.add(ball(0.022, 0.022, 0.022, 7, 5).move(s * 0.150, -0.018, 0.200).move(*H), "gold", "Head", name="hair")
