"""Cinder: a mage burnt from the inside. Coal skin split by glowing seams, flame hair, a crown of floating embers."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V

SHARDS = 7


def shard(h=0.10, w=0.028, up=0.62):
    """Elongated floating crystal along Z."""
    return kit.stitch([[V((w * x, w * 0.7 * y, 0)) for x, y in kit.section(5)], ], cap0=False, cap1=False) if False else \
        hull([(0, 0, h * up), (0, 0, -h * (1 - up))] + [(w * x, w * 0.75 * y, 0) for x, y in kit.section(4, 2, 0.5)])


def staff(b, B):
    M = B.weapon_matrix("Right")

    def put(g, c, **k):
        b.add(g.xf(M), c, "WeaponRight", name="weapon", **k)
    pts = [(0, 0.010, -0.80), (0.010, 0, -0.55), (-0.006, 0, -0.25), (0, 0, 0.0), (0.005, 0, 0.25), (-0.008, 0.004, 0.46), (0, 0, 0.62)]
    put(sweep(pts, [0.012, 0.019, 0.021, 0.0205, 0.021, 0.022, 0.027], n=7, sub=1), "charcoal", angle=35, shade=0.5, grad=("z", -.1, .15))
    for z in (-0.10, 0.10):
        put(lathe([(0.022, 0), (0.028, 0.006), (0.028, 0.020), (0.022, 0.026)], 8).move(z=z), "copper", angle=25)
    put(lathe([(0.026, 0.56), (0.040, 0.585), (0.040, 0.615), (0.030, 0.64)], 8), "copper", angle=25)
    # horned cage around a hanging coal
    for i in range(4):
        a = math.radians(45 + 90 * i)
        d = V((math.cos(a), math.sin(a), 0))
        L = 1.0 if i % 2 else 1.22
        c = [d * 0.018 + V((0, 0, 0.60)), d * 0.095 + V((0, 0, 0.66)), d * 0.122 + V((0, 0, 0.77)), d * 0.088 + V((0, 0, 0.77 + 0.13 * L)),
             d * 0.030 + V((0, 0, 0.77 + 0.215 * L))]
        put(sweep(c, [(0.016, 0.020), (0.018, 0.022), (0.017, 0.020), (0.012, 0.015), (0.002, 0.003)], sec=kit.section(5), up=d, sub=1),
            "charcoal", angle=35, shade=0.55, grad=("z", -0.1, 0.25))
        put(sweep([p + d * 0.0165 for p in kit.curve(c[1:4], 1)], [(0.004, 0.004)] * 5, sec=kit.SQUARE, up=d), "e_ember", angle=20)
    core = kit.rock(5, 0.066, 0.066, 0.074, n=12, bevel=0.0)
    put(core.move(0, 0, 0.775), "e_fire", angle=0, shade=0.45, grad=("z", -0.25, 0.35))
    for i in range(5):  # coal crust plates over the core
        a, z = i * 2.4, -0.03 + 0.016 * i
        n = V((math.cos(a), math.sin(a), z * 14)).normalized()
        g = prism([(-0.026, -0.018), (0.020, -0.026), (0.030, 0.012), (0.004, 0.030), (-0.028, 0.016)], 0.018, 0.005)
        put(g.xf(kit.frame(n * 0.072 + V((0, 0, 0.775)), V((0, 0, 1)), None if abs(n.z) > .9 else V((0, 0, 1)).cross(-n) * 1)),
            "coal", angle=20, shade=0.45)
    put(lathe([(0.004, -0.90), (0.020, -0.86), (0.024, -0.80), (0.016, -0.76)], 6), "copper", angle=25)


def crown_hook(sk, out, p):
    r, h, _ = out["Head"]
    a = math.radians(p.get("spin", (0,))[0])
    s = p.get("crown", (1,))[0]
    pos = h + r @ (sk.bones["Aux"][0] - sk.bones["Head"][0] + V((0, 0, p.get("crownz", (0,))[0])))
    return r @ Matrix.Rotation(a, 3, "Z"), pos, V((s, s, s))


def build():
    B = Body(hip=0.89, hip_w=0.092, knee=0.485, spine=1.00, chest=1.14, neck=1.365, head=1.435, top=1.80, sh_w=0.172, sh_z=1.305,
             upper=0.24, fore=0.22, hand=1.18, foot=1.02, aux=(0, 0.02, 1.435 + 0.330),
             cloth=[(0, 0.115, 0.98), (0, 0.185, 0.75), (0, 0.235, 0.52), (0, 0.275, 0.29)])
    b = Builder("cinder")
    H = B["Head"]
    # ---- torso -----------------------------------------------------------
    chest = b.add(loft([(0.82, 0.125, -0.095, 0.105), (0.90, 0.140, -0.100, 0.110), (1.00, 0.122, -0.092, 0.090), (1.10, 0.140, -0.112, 0.098),
                        (1.20, 0.166, -0.126, 0.110), (1.285, 0.158, -0.100, 0.104), (1.345, 0.090, -0.062, 0.070), (1.375, 0.062, -0.052, 0.052)],
                       n=18, sub=1), "coal", B.w_torso, name="torso", shade=0.52)
    o = (0, -1, 1.215)
    kw = dict(origin=o, eps=0.003, shade=0.62)
    # the split heart: glowing cracks over the bare chest
    for line, wd in (
            ([(0.0, 0.085), (0.010, 0.030), (-0.006, -0.010), (0.006, -0.060), (-0.004, -0.120)], [0.002, 0.007, 0.012, 0.007, 0.002]),
            ([(-0.002, -0.004), (-0.034, 0.018), (-0.058, 0.010), (-0.082, 0.036)], [0.008, 0.005, 0.005, 0.001]),
            ([(0.002, -0.012), (0.030, -0.028), (0.052, -0.012), (0.078, -0.026)], [0.008, 0.005, 0.004, 0.001]),
            ([(0.004, 0.038), (0.030, 0.052), (0.046, 0.078)], [0.006, 0.004, 0.001]),
            ([(-0.004, -0.060), (-0.030, -0.078), (-0.048, -0.066)], [0.006, 0.004, 0.001])):
        b.strip([chest], line, wd, "e_fire", sub=1, **kw)
    b.decal([chest], [(0, 0.024), (0.018, 0.002), (0.004, -0.030), (-0.016, -0.004)], "e_yellow", origin=o, eps=0.005, shade=0.6, spread=(1.0,))
    # open coat: two front leaves and a high back
    for s in (1, -1):
        def leaf(u, v, s=s):
            a = math.radians(lerp(16 + 16 * v, 180, u))
            z = lerp(1.345 - 0.03 * u, 0.975, v)
            k = lerp(0.0, 1.0, smooth(1.36, 1.24, z)) * lerp(1, 0.90, smooth(1.2, 0.98, z))
            rx, ry = lerp(0.095, 0.180, k), lerp(0.082, 0.132, k)
            e = 2 / 2.3
            return (s * rx * kit.spow(math.sin(a), e), -ry * kit.spow(math.cos(a), e) - 0.004, z)
        coat = b.add(patch(leaf, 7, 5, 0.014, "l", bw=0.07, away=(0, 0, 1.15)), {"": "wine", "trim": "copper", "side": "copper", "back": "charcoal"},
              B.w_torso, name="coat", angle=50, grad=("z", -0.12, 0.10))
    back_flame(b, [coat - 1, coat])
    # flared collar
    def collar(u, v):
        a = math.radians(lerp(48, 312, u))
        r = lerp(0.092, 0.168, v)
        return (r * math.sin(a), 0.012 - r * 0.92 * math.cos(a), lerp(1.325, 1.455 + 0.045 * math.cos(math.radians(lerp(48, 312, u)) - math.pi), v))
    b.add(patch(collar, 10, 2, 0.013, "b", bv=0.2, away=(0, 0.01, 1.42)), {"": "wine", "trim": "copper", "side": "copper", "back": "charcoal"},
          {"Chest": .85, "Neck": .15}, name="coat", angle=50)
    # sash
    b.add(shell([(0.932, 0.182, -0.144, 0.148), (0.968, 0.188, -0.149, 0.153), (1.018, 0.185, -0.146, 0.152)], n=16, lip=0.012, depth=0.01),
          "orange", B.w_torso, name="coat", angle=40)
    b.add(kit.rock(9, 0.036, 0.020, 0.036, n=10, bevel=0.004).move(0, -0.160, 0.972), "e_ember", {"Hips": .5, "Spine": .5}, name="coat", angle=10,
          shade=0.5)
    b.add(lathe([(0.040, 0), (0.050, 0.008), (0.050, 0.018), (0.040, 0.026)], 8, closed=False).rot("X", 90).move(0, -0.134, 0.972), "copper",
          {"Hips": .5, "Spine": .5}, name="coat", angle=25)
    for x, L in ((-0.030, 0.30), (0.024, 0.24)):  # sash ends
        b.add(patch(lambda u, v: (x + lerp(-0.024, 0.024, u) * (1 + 0.4 * v), -0.146 - 0.035 * v, lerp(0.95, 0.94 - L + 0.03 * abs(u - 0.5), v)), 2, 4,
                    0.010, "b", bv=0.12, out=(0, -1, 0)), {"": "orange", "trim": "e_ember"}, B.w_skirt(0.95, 0.62, 0.9, hug=1.0), name="coat", angle=60,
              grad=("z", -0.1, 0.1))
    # ---- coat skirt with a burning hem -----------------------------------
    cw, sw = B.w_cloth(root="Hips", root_blend=0.08), B.w_skirt(0.98, 0.56, 0.95, knee=0.7, hug=1.0)

    def coat_w(p):
        k = smooth(0.02, 0.13, p.y) * smooth(1.0, 0.85, p.z)
        a, c = sw(p), cw(p)
        return {n: a.get(n, 0) * (1 - k) + c.get(n, 0) * k for n in set(a) | set(c)}

    def skirt(u, v, grow=0.0):
        a = math.radians(lerp(24, 336, u))
        fl = v ** 1.15
        rx, ry = lerp(0.162, 0.305, fl ** 0.85) + grow, lerp(0.124, 0.220, fl ** 0.85) + grow
        back = 0.095 * fl * smooth(0.3, -1, math.cos(a))
        jag = (0.055 * abs(math.sin(u * math.pi * 7)) + 0.03 * math.sin(u * 23)) * smooth(0.85, 1.0, v)
        z = lerp(0.985, 0.30 + 0.10 * max(0, math.cos(a)), v) + jag
        return (rx * math.sin(a) * (1 + 0.04 * math.sin(a * 8) * v), 0.004 - ry * math.cos(a) + back, z)
    robe = b.add(patch(skirt, 21, 7, 0.013, "b", bv=0.035, away=(0, 0.05, 0.7)), {"": "wine", "trim": "e_fire", "side": "e_ember", "back": "charcoal"}, coat_w,
          name="skirt", angle=70, grad=("z", -0.24, 0.12), shade={"": 0.5, "trim": 0.4, "back": 0.35, "side": .4})
    # the fire inside shows on the back as well: a cracked centre seam with branches
    bk = dict(origin=(0, 1, 0), look=(0, -1, 0), right=(-1, 0, 0), eps=0.004, shade=0.62)
    for line, wd in (([(0.004, 0.900), (-0.010, 0.800), (0.012, 0.700), (-0.008, 0.590), (0.010, 0.480), (0.0, 0.395)], [0.002, 0.006, 0.009, 0.011, 0.013, 0.015]),
                     ([(0.008, 0.705), (0.050, 0.655), (0.066, 0.600), (0.108, 0.560)], [0.006, 0.006, 0.005, 0.001]), ([(-0.004, 0.590), (-0.052, 0.545), (-0.070, 0.480), (-0.122, 0.445)], [0.007, 0.007, 0.006, 0.001]),
                     ([(-0.008, 0.800), (-0.040, 0.765), (-0.052, 0.725)], [0.005, 0.004, 0.001])):
        b.strip([robe], line, wd, "e_fire", sub=0, **bk)
    for s in (24.5, 335.5):  # copper front edges
        a = math.radians(s)
        line = [V(skirt((s - 24) / 312, v, 0.004)) for v in (0, 0.25, 0.5, 0.75, 0.93)]
        b.add(sweep(line, [(0.010, 0.006)] * 5, sec=kit.SQUARE, up=(math.sin(a), -math.cos(a), 0)), "copper", coat_w, name="skirt", angle=30)
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "charcoal", thigh=0.078, knee=0.056, calf=0.058, ankle=0.042, shade=0.6, n=8)
    f = B["LeftFoot"]
    boot = b.add(loft([(0.09, 0.052, -0.042, 0.074), (0.20, 0.054, -0.050, 0.074), (0.33, 0.068, -0.070, 0.074), (0.40, 0.076, -0.088, 0.064),
                       (0.405, 0.058, -0.065, 0.05)], n=10, sub=1).move(f.x, 0, 0), "darkleather", "LeftLowerLeg", mirror=True, name="legs", angle=50,
                 shade=0.55)
    b.add(ring_plate(f.x, 0.004, 0.17, 0.395, 0.074, 0.088, -48, 48, n=4, m=3, thick=0.014, flare=-0.22, border="t", bv=0.16), {"": "charcoal", "trim": "copper",
          "side": "copper"}, "LeftLowerLeg", mirror=True, name="legs", angle=30, shade=0.6)
    b.strip([boot, boot + 1], [(f.x, 0.36), (f.x + 0.010, 0.32), (f.x - 0.008, 0.27), (f.x + 0.004, 0.20)], [0.002, 0.006, 0.006, 0.001], "e_fire",
            origin=(0, -1, 0), eps=0.018, mirror=True, sub=1)
    add_boot(b, B, "darkleather", "ink", w=0.92, point=0.35, toe_up=0.015, shade=0.52)
    # ---- arms: bare coal upper arm, burning forearm, copper cuffs --------
    add_arms(b, B, "coal", r0=0.056, r1=0.045, r2=0.046, r3=0.034, shade=0.52)
    arm = len(b.parts) - 2
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    sl = [(s0.x - 0.05, 0.054), (s0.x - 0.005, 0.068), (s0.x + 0.06, 0.070), (s0.x + 0.125, 0.078), (s0.x + 0.120, 0.060)]
    b.add(sweep([(x, 0.002, s0.z) for x, _ in sl], [r for _, r in sl], n=10, up=(0, 0, 1)), "wine", B.w_arm, mirror=True, name="arms", angle=28)
    for q in (0, 1):
        top = dict(origin=(0, 0, s0.z + 1), look=(0, 0, -1), right=(1, 0, 0)) if q == 0 else dict(origin=(0, -1, s0.z), look=(0, 1, 0))
        for line, wd in (([(s0.x + 0.14, 0.0), (e.x - 0.03, 0.012), (e.x + 0.02, -0.008), (e.x + 0.09, 0.012), (w.x - 0.05, -0.004)],
                          [0.001, 0.006, 0.008, 0.007, 0.004]),
                         ([(e.x + 0.02, -0.006), (e.x + 0.05, -0.024), (e.x + 0.085, -0.026)], [0.006, 0.004, 0.001])):
            b.strip([arm], line, wd, "e_fire", sub=1, eps=0.003, mirror=True, **top)
    b.add(sweep([(w.x - 0.075, 0, e.z), (w.x - 0.070, 0, e.z), (w.x - 0.012, 0, e.z), (w.x + 0.002, 0, e.z)], [0.040, 0.053, 0.050, 0.040], n=10,
                up=(0, 0, 1)), "copper", "LeftLowerArm", mirror=True, name="arms", angle=30)
    for i in range(3):  # cuff spikes
        a = math.radians(-50 + 50 * i)
        d = V((-0.75, math.sin(a) * 0.66, math.cos(a) * 0.66))
        b.add(sweep([V((w.x - 0.045, math.sin(a) * 0.045, e.z + math.cos(a) * 0.045)), V((w.x - 0.055, math.sin(a) * 0.05, e.z + math.cos(a) * 0.05)) + d * 0.085],
                    [0.016, 0.001], n=4), "copper", "LeftLowerArm", mirror=True, name="arms", angle=30)
    add_hand(b, B, "left", palm="coal", finger="coal", curl=0.25, spread=0.25, shade=0.5)
    add_hand(b, B, "right", palm="coal", finger="coal", curl=1.0, shade=0.5)
    # hot fingertips and palm ember
    hs = B.hand_s
    b.add(kit.rock(3, 0.030, 0.034, 0.016, n=10, bevel=0.0).move(w.x + 0.062 * hs, 0, w.z - 0.026 * hs), "e_fire", "LeftHand", name="hand", angle=0,
          shade=0.6)
    # ---- shoulder shards -------------------------------------------------
    for sgn, side in ((1, "Left"), (-1, "Right")):
        wt = {side + "Shoulder": .45, side + "UpperArm": .55}
        specs = [((0.200, 0.0, 1.372), (0.55, 0.15, 1.0), 0.20, 0.062), ((0.232, -0.055, 1.350), (0.95, -0.25, 0.75), 0.155, 0.052),
                 ((0.232, 0.060, 1.350), (0.85, 0.55, 0.70), 0.165, 0.054), ((0.262, 0.005, 1.325), (1.25, 0.05, 0.35), 0.13, 0.048),
                 ((0.160, 0.055, 1.362), (0.25, 0.65, 0.95), 0.16, 0.050)]
        for i, (p, d, L, r) in enumerate(specs):
            if sgn < 0 and i in (0, 4):
                L *= 0.72
            p, d = V((p[0] * sgn, p[1], p[2])), V((d[0] * sgn, d[1], d[2])).normalized()
            base = [(r * x, r * 0.62 * y, -0.045) for x, y in kit.section(5, 2, 0.3)]
            mid = [(r * 0.86 * x, r * 0.55 * y, L * 0.42) for x, y in kit.section(5, 2, 0.45)]
            g = hull(base + mid + [(0.0, 0.0, L)], 0.0)
            b.add(g.xf(kit.frame(p - d * 0.02, d)), "charcoal", wt, name="shards", angle=0, shade=0.55, grad=(tuple(d), -0.15, 0.30))
        b.add(ball(0.080, 0.078, 0.050, 8, 5).move(0.205 * sgn, 0.0, 1.338), "e_ember", wt, name="shards", angle=0, shade=0.4)
        b.add(dome_plate((0.195 * sgn, 0.0, 1.318), (0.094, 0.094, 0.066), 0, 90, 0, 360, nu=8, nv=2, thick=0.012, axis=(0.45 * sgn, 0, 1), border=0),
              "charcoal", wt, name="shards", angle=20, shade=0.5) if False else None
    # ---- head ------------------------------------------------------------
    add_neck(b, B, "coal", shade=0.5)
    rows = head_rows(w=0.97, jaw=0.90, chin=0.006)
    hd = b.add(skull(rows, n=22).move(*H), "coal", "Head", name="head", angle=180, shade=0.62, grad=("z", -0.04, 0.08))
    add_face(b, B, hd, white="e_yellow", iris=None, brow="ink", skin="coal", ear_color="coal", size=(0.0390, 0.0270), tilt=13, lid=0.52, lash=0.9, pop=0.75, brow_tilt=20, brow_h=0.0105,
             brow_z=0.162, mouth=0.033, smile=0.005, nose=(0.016, 0.028, 0.050), tone=0.62)
    ho = (H.x, H.y - 1, H.z)
    for line, wd in (([(0.030, 0.240), (0.046, 0.205), (0.036, 0.180), (0.052, 0.150)], [0.001, 0.0045, 0.005, 0.003]),
                     ([(0.060, 0.096), (0.068, 0.070), (0.056, 0.046), (0.064, 0.018), (0.052, -0.008)], [0.004, 0.0055, 0.0045, 0.004, 0.001]),
                     ([(0.057, 0.046), (0.084, 0.034), (0.096, 0.044)], [0.004, 0.003, 0.001]),
                     ([(-0.066, 0.094), (-0.078, 0.066), (-0.070, 0.040)], [0.0035, 0.004, 0.001]),
                     ([(-0.020, 0.236), (-0.030, 0.208), (-0.018, 0.186)], [0.001, 0.004, 0.001]),
                     ([(0.006, 0.000), (0.014, -0.020), (0.004, -0.036)], [0.001, 0.0035, 0.001])):
        b.strip([hd], line, wd, "e_fire", sub=1, origin=ho, eps=0.0025, shade=0.55)
    flame_hair(b, B, rows)
    # ---- crown -----------------------------------------------------------
    for i in range(SHARDS):
        a = kit.TAU * i / SHARDS
        tall = 1.0
        p = V((0.205 * math.sin(a), 0.02 - 0.205 * math.cos(a), H.z + 0.300))
        g = hull([(0, 0, 0.125 * tall), (0, 0, -0.055)] + [(0.027 * x, 0.019 * y, 0.006) for x, y in kit.section(4, 2, 0.0)])
        b.add(g.rot("X", -14).rot("Z", math.degrees(a)).move(*p), "e_fire", "Aux", name="crown", angle=0, shade=0.45, grad=("z", -0.30, 0.45), ao=0)
        q = a + kit.TAU / SHARDS / 2
        b.add(hull([(0, 0, 0.022), (0, 0, -0.022)] + [(0.013 * x, 0.013 * y, 0) for x, y in kit.section(4)]).rot("Z", math.degrees(q)).move(0.215 * math.sin(q), 0.02 - 0.215 * math.cos(q), H.z + 0.330),
              "e_yellow", "Aux", name="crown", angle=0, shade=0.5, ao=0)
    staff(b, B)
    skel = Human(B, cloth=dict(anchor="Hips", stiff=60, grav=10, damp=9, back=-0.10, top=-0.25, ground=0.10), weapon_driven=True, haft=(-0.90, (-0.10, 0.76), (0.10, 0.76), 0.94), hooks={"Aux": crown_hook})
    return b, skel, clips.cinder()


def flame_hair(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 48:
            return 0.238 - 0.020 * smooth(0, 48, d)
        if d < 78:
            return lerp(0.218, 0.110, (d - 48) / 30)
        return lerp(0.110, 0.040, smooth(78, 130, d))
    b.add(cap(rows, 0.012, edge, n=20, thick=0.014).move(*H), {"": "charcoal", "in": "ink"}, "Head", name="hair", angle=40, shade=0.5, grad=("z", -0.1, 0.1))
    L = []
    for x, y, z, dx, dy, dz, r in (
            (0.010, -0.110, 0.262, 0.04, 0.05, 0.170, 0.050), (0.066, -0.085, 0.258, 0.065, 0.08, 0.120, 0.042), (-0.060, -0.088, 0.258, -0.045, 0.08, 0.135, 0.042),
            (0.0, -0.010, 0.315, -0.03, 0.12, 0.180, 0.060), (0.068, 0.010, 0.290, 0.065, 0.15, 0.125, 0.054), (-0.068, 0.010, 0.290, -0.075, 0.14, 0.135, 0.054),
            (0.0, 0.090, 0.275, 0.02, 0.21, 0.090, 0.064), (0.082, 0.085, 0.220, 0.060, 0.19, 0.045, 0.054), (-0.082, 0.085, 0.220, -0.060, 0.19, 0.055, 0.054),
            (0.045, 0.125, 0.150, 0.030, 0.18, -0.030, 0.056), (-0.045, 0.125, 0.150, -0.040, 0.18, -0.020, 0.056),
            (0.090, 0.085, 0.120, 0.040, 0.14, -0.060, 0.044), (-0.090, 0.085, 0.120, -0.040, 0.14, -0.060, 0.044), (0.0, 0.130, 0.080, 0.0, 0.13, -0.080, 0.056),
            (0.122, -0.045, 0.190, 0.050, 0.10, 0.050, 0.032), (-0.122, -0.045, 0.190, -0.050, 0.10, 0.050, 0.032)):
        p = V((x, y, z))
        d = V((dx, dy, dz))
        side = V((dy, -dx, 0)) * 0.22
        L.append(([p, p + d * 0.35 + V((0, 0.012, 0.012)) + side * 0.5, p + d * 0.70 + V((0, 0.010, 0.020)) - side * 0.4, p + d * 1.12 + V((0, 0, 0.022))],
                  [r * 0.8, r, r * 0.62, 0.003], p, d))
    for pts, r, p, d in L:
        g = lock(pts, r, n=5, flat=0.62, up=(0, -1, 0.3))
        g.tag = [("hot" if t > 0.72 else "warm" if t > 0.45 else "") for t in
                 [(sum((g.v[i] for i in q), V()) / len(q) - p).dot(d) / d.length_squared for q in g.f]]
        b.add(g.move(*H), {"": "charcoal", "warm": "e_ember", "hot": "e_fire"}, "Head", name="hair", angle=0,
              shade={"": 0.55, "warm": 0.45, "hot": 0.55}, grad=(tuple(d), -0.1, 0.18))


def back_flame(b, coat):
    """Emblem on the back of the coat: a cracked coal with rising flames."""
    o, kw = (0, 1, 1.18), dict(look=(0, -1, 0), right=(-1, 0, 0), eps=0.004)
    b.decal(coat, [(0.0, -0.085), (0.052, -0.062), (0.070, -0.012), (0.046, 0.034), (0.052, 0.078), (0.018, 0.050), (0.0, 0.112), (-0.022, 0.056), (-0.050, 0.086),
                   (-0.046, 0.034), (-0.070, -0.012), (-0.052, -0.062)], "copper", origin=o, fan=(0, -0.01), **kw)
    b.decal(coat, [(0.0, -0.062), (0.034, -0.044), (0.044, -0.008), (0.024, 0.026), (0.004, 0.070), (-0.018, 0.028), (-0.042, -0.006), (-0.034, -0.044)], "e_ember",
            origin=o, fan=(0, -0.01), **dict(kw, eps=0.007))
    b.decal(coat, [(0.0, -0.046), (0.018, -0.030), (0.016, -0.004), (0.0, 0.030), (-0.018, -0.006), (-0.020, -0.030)], "e_yellow", origin=o, fan=(0, -0.01),
            **dict(kw, eps=0.010))
