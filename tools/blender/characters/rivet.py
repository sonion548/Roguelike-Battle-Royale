"""Rivet: workshop prodigy who wears her boiler. Goggles, rolled sleeves, a copper steam pack and a rivet gun."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V

GEAR = V((0.0, 0.395, 1.085))


def gear(r=0.10, teeth=8, depth=0.03, bevel=0.006):
    poly = []
    for i in range(teeth):
        for f, k in ((-0.30, 0.80), (-0.20, 1.0), (0.20, 1.0), (0.30, 0.80)):
            a = kit.TAU * (i + f) / teeth
            poly.append((r * k * math.sin(a), r * k * math.cos(a)))
    return prism(poly, depth, bevel)


def gun(b, B):
    M = B.weapon_matrix("Right")

    def put(g, c, **k):
        b.add(g.xf(M), c, "WeaponRight", name="weapon", **k)
    fwd = Matrix.Rotation(math.radians(90), 4, "X")   # lathes run along the barrel (-Y)
    zb = 0.125
    put(box(0.040, 0.052, 0.150, 0.010, shear=(0, -0.012)).move(0, 0.006, -0.005), "darkleather", angle=25)
    put(box(0.050, 0.064, 0.022, 0.008).move(0, 0.004, -0.088), "brass", angle=25)
    put(sweep([(0, -0.03, 0.060), (0, -0.075, 0.050), (0, -0.080, 0.010), (0, -0.030, -0.010)], [(0.007, 0.006)] * 4, sec=kit.SQUARE, up=(1, 0, 0)), "brass", angle=30)
    put(box(0.086, 0.250, 0.105, 0.020, taper=(0.80, 0.94)).move(0, -0.045, zb), {"": "mustard", "edge": "mustard"}, angle=25, grad=("z", -.1, .1))
    put(lathe([(0.030, -0.09), (0.048, -0.075), (0.052, -0.03), (0.052, 0.0)], 10).xf(fwd).move(0, 0.080, zb), "copper", angle=30)
    put(lathe([(0.054, 0.0), (0.054, 0.050), (0.040, 0.068), (0.040, 0.185), (0.074, 0.240), (0.074, 0.285), (0.056, 0.297),
               (0.040, 0.25)], 10).xf(fwd).move(0, -0.155, zb), "copper", angle=30, shade=0.52)
    put(lathe([(0.034, 0.262), (0.001, 0.262)], 10).xf(fwd).move(0, -0.155, zb), "e_fire", angle=0, shade=0.35) if False else None
    put(ball(0.041, 0.012, 0.041, 8, 4).move(0, -0.425, zb), "e_ember", shade=0.5)
    # rivet drum under the barrel, magazine side on
    put(lathe([(0.030, -0.052), (0.074, -0.046), (0.080, -0.030), (0.080, 0.030), (0.074, 0.046), (0.030, 0.052)], 10).rot("Y", 90).move(0, -0.125, zb - 0.075), "steel",
        angle=30)
    put(lathe([(0.026, -0.060), (0.026, 0.060)], 6).rot("Y", 90).move(0, -0.125, zb - 0.075), "gold", angle=30)
    # fore grip
    put(box(0.036, 0.045, 0.165, 0.010).move(0, -0.255, zb - 0.0875), "darkleather", angle=25)
    # pressure gauge and recoil spring on top
    put(lathe([(0.036, 0), (0.040, 0.006), (0.040, 0.022), (0.031, 0.026)], 8).rot("X", 65).move(0, 0.030, zb + 0.066), "brass", angle=25)
    put(lathe([(0.030, 0), (0.028, 0.004)], 8).rot("X", 65).move(0, 0.052, zb + 0.077), "e_yellow", shade=0.7, angle=0)
    for i in range(3):
        put(lathe([(0.014, -0.006), (0.021, 0), (0.014, 0.006)], 6, closed=True).xf(fwd).move(0, -0.045 - 0.030 * i, zb + 0.070), "steel", angle=40)
    put(sweep([(0, -0.02, zb + 0.070), (0, -0.145, zb + 0.070)], [0.010, 0.010], n=6), "iron")
    for s in (1, -1):
        put(prism([(-0.075, -0.022), (0.060, -0.022), (0.082, 0.0), (0.060, 0.022), (-0.075, 0.022)], 0.012, 0.004).rot("Z", 90 * s).move(0.046 * s, -0.055, zb + 0.012),
            "teal", angle=20)


def pack(b, B):
    w = "Chest"
    y0 = 0.255

    def put(g, c, **k):
        b.add(g, c, k.pop("w", w), name="pack", **k)
    put(box(0.300, 0.080, 0.36, 0.024).move(0, 0.150, 1.120), "leather", angle=25, shade=0.42)
    # boiler
    put(lathe([(0.030, 0.255), (0.085, 0.240), (0.140, 0.195), (0.152, 0.165), (0.152, -0.150), (0.135, -0.195), (0.070, -0.225), (0.030, -0.230)], 10)
        .move(0, y0, 1.115), "copper", angle=35, grad=("z", -0.12, 0.10))
    for z in (-0.135, 0.150):
        put(lathe([(0.150, -0.016), (0.161, -0.010), (0.161, 0.010), (0.150, 0.016)], 10, closed=True).move(0, y0, 1.115 + z), "brass", angle=30)
    put(lathe([(0.030, 0), (0.044, 0.010), (0.044, 0.030), (0.018, 0.044), (0.012, 0.075), (0.030, 0.085), (0.030, 0.10), (0.008, 0.105)], 6).move(0, y0, 1.360), "brass",
        angle=30)
    # side pressure bottles with glowing sight glasses
    for s in (1, -1):
        put(lathe([(0.022, 0.175), (0.046, 0.155), (0.056, 0.125), (0.056, -0.115), (0.040, -0.150), (0.018, -0.160)], 8).move(0.196 * s, y0 - 0.010, 1.080),
            "teal" if s > 0 else "steel", angle=35, grad=("z", -.1, .1))
        put(lathe([(0.0575, -0.045), (0.0600, -0.040), (0.0600, 0.055), (0.0575, 0.060)], 8, closed=True).move(0.196 * s, y0 - 0.010, 1.070), "e_yellow", angle=30, shade=0.4)
        for z in (0.070,):
            put(lathe([(0.055, -0.011), (0.066, 0.0), (0.055, 0.011)], 8, closed=True).move(0.196 * s, y0 - 0.010, 1.070 + z), "brass", angle=30)
        put(sweep([(0.196 * s, y0 - 0.010, 1.24), (0.190 * s, y0, 1.300), (0.130 * s, y0 + 0.005, 1.310), (0.09 * s, y0, 1.29)], [0.013] * 4, n=4), "brass", angle=50)
    # exhaust stacks on her right, lamp arm on her left
    for x, h, y in ((-0.110, 0.40, 0.345), (-0.170, 0.30, 0.325)):
        put(sweep([(x, y - 0.02, 1.02), (x, y + 0.030, 1.06), (x, y + 0.035, 1.16), (x, y + 0.035, 1.16 + h)], [0.027, 0.027, 0.027, 0.027], n=6), "iron", angle=50)
        put(lathe([(0.027, -0.02), (0.038, 0.0), (0.041, 0.055), (0.030, 0.055), (0.027, 0.02)], 6).move(x, y + 0.035, 1.16 + h), "copper", angle=30)
        put(lathe([(0.030, 0.0), (0.001, 0.004)], 6).move(x, y + 0.035, 1.16 + h + 0.035), "ink", angle=0, shade=0.2)
    j = [V((0.120, 0.330, 1.270)), V((0.225, 0.330, 1.440)), V((0.205, 0.180, 1.600)), V((0.200, 0.045, 1.575))]
    for a, c in zip(j, j[1:]):
        put(sweep([a, a.lerp(c, 0.5), c], [(0.015, 0.019), (0.019, 0.024), (0.013, 0.017)], sec=kit.section(6, 2.6), up=(1, 0, 0)), "steel", angle=35)
    for q in j[:3]:
        put(ball(0.029, None, None, 6, 4).move(*q), "brass")
    d = V((-0.10, -1, -0.12)).normalized()
    lamp = kit.frame(j[3], d)
    put(lathe([(0.018, -0.035), (0.040, -0.015), (0.058, 0.045), (0.058, 0.062), (0.046, 0.062)], 10).xf(lamp), "mustard", angle=30)
    put(ball(0.045, 0.045, 0.022, 8, 3).xf(lamp @ Matrix.Translation((0, 0, 0.056))), "e_yellow", shade=0.65)
    # drive gear on the Aux bone, idler gear fixed beside it
    put(lathe([(0.052, 0.0), (0.052, 0.045), (0.034, 0.055)], 10).rot("X", -90).move(GEAR.x, GEAR.y - 0.055, GEAR.z), "brass", angle=30)
    g = gear(0.098, 8, 0.034)
    put(g.move(*GEAR), {"": "gold", "back": "gold", "edge": "gold"}, w="Aux", angle=20)
    for i in range(4):
        a = kit.TAU * i / 4
        put(box(0.026, 0.018, 0.050, 0.0).move(z=0.048).rot("Y", math.degrees(a)).move(GEAR.x, GEAR.y + 0.014, GEAR.z), "bronze", w="Aux", angle=20)
    put(lathe([(0.026, 0), (0.026, 0.016), (0.012, 0.026)], 8).rot("X", -90).move(GEAR.x, GEAR.y + 0.014, GEAR.z), "steel", w="Aux", angle=30)
    put(gear(0.058, 6, 0.028, bevel=0).rot("Y", 18).move(0.100, GEAR.y - 0.012, GEAR.z + 0.112), "steel", angle=20)
    # toolbox and spanner
    # hangs from the boiler, so it belongs to the same bone
    put(box(0.200, 0.110, 0.095, 0.014).move(0.0, 0.232, 0.872), {"": "crimson"}, angle=25)
    put(box(0.060, 0.020, 0.028, 0.0).move(0.0, 0.292, 0.892), "brass", angle=25)


def gear_hook(sk, out, p):
    r, h, _ = out["Chest"]
    a = math.radians(p.get("spin", (0,))[0])
    return r @ Matrix.Rotation(a, 3, "Y"), h + r @ (sk.bones["Aux"][0] - sk.bones["Chest"][0]), V((1, 1, 1))


def build():
    B = Body(hip=0.775, hip_w=0.102, knee=0.425, spine=0.88, chest=1.01, neck=1.215, head=1.285, top=1.68, sh_w=0.168, sh_z=1.165,
             upper=0.215, fore=0.200, hand=1.30, foot=1.16, stance=0.025, aux=tuple(GEAR),
             cloth=[(0, 0.150, 1.555), (0, 0.255, 1.525), (0, 0.330, 1.410), (0, 0.345, 1.250)])
    b = Builder("rivet")
    H = B["Head"]
    # ---- body: overalls over a rolled shirt --------------------------------
    b.add(loft([(0.96, 0.140, -0.118, 0.105), (1.04, 0.152, -0.132, 0.110), (1.12, 0.156, -0.122, 0.110), (1.175, 0.130, -0.088, 0.095), (1.218, 0.070, -0.060, 0.060),
                (1.235, 0.058, -0.052, 0.050)], n=12, sub=0), "cream", B.w_torso, name="torso", grad=("z", -.08, .08))
    over = b.add(loft([(0.685, 0.120, -0.095, 0.115), (0.760, 0.168, -0.124, 0.146), (0.830, 0.166, -0.130, 0.132), (0.900, 0.150, -0.126, 0.114), (0.965, 0.151, -0.132, 0.114),
                       (1.005, 0.154, -0.138, 0.116), (1.006, 0.140, -0.124, 0.102)], n=14, sub=0), "blue", B.w_torso, name="torso", shade=0.44, grad=("z", -.10, .06), angle=50)
    bib = lambda u, v: (lerp(-1, 1, u) * lerp(0.082, 0.112, v), -lerp(0.143, 0.156, smooth(0, .6, v)) + 0.034 * lerp(-1, 1, u) ** 2, lerp(1.140, 0.985, v))
    b.add(patch(bib, 4, 3, 0.016, 1, bw=0.10, bv=0.09, out=(0, -1, 0)), {"": "blue", "trim": "mustard", "side": "blue"}, B.w_torso, name="torso", angle=40)
    for s in (1, -1):  # braces and buttons
        pts = [(0.070 * s, -0.138, 1.120), (0.082 * s, -0.112, 1.185), (0.088 * s, -0.030, 1.222), (0.086 * s, 0.060, 1.208), (0.078 * s, 0.112, 1.140)]
        b.add(sweep(pts, [(0.021, 0.008)] * 5, sec=kit.section(4, 8, math.pi / 4), up=(0, -1, 0.3), sub=0), "leather", B.w_torso, name="belt", angle=40)
        b.add(lathe([(0.018, 0), (0.021, 0.006), (0.014, 0.014)], 8).rot("X", 90).move(0.068 * s, -0.142, 1.118), "brass", B.w_torso, name="belt", angle=30)
    # emblem on the bib: a cog
    b.add(gear(0.032, 6, 0.012, bevel=0).move(0, -0.166, 1.066), "mustard", B.w_torso, name="torso", angle=20)
    b.add(ball(0.013, 0.008, 0.013, 6, 4).move(0, -0.174, 1.066), "teal", B.w_torso, name="torso")
    # tool belt
    b.add(shell([(0.800, 0.180, -0.142, 0.148), (0.835, 0.184, -0.148, 0.150), (0.868, 0.172, -0.142, 0.138)], n=14, lip=0.014, depth=0.01), "leather", B.w_torso, name="belt",
          angle=35)
    b.add(box(0.070, 0.026, 0.056, 0.010).move(0, -0.154, 0.835), "brass", {"Hips": .6, "Spine": .4}, name="belt", angle=25)
    for a, c, h in ((58, "darkleather", 0.105), (-52, "leather", 0.115), (100, "leather", 0.085), (-100, "darkleather", 0.095)):
        g = box(0.082, 0.052, h, 0.0, taper=(1.12, 1.1)).move(0, -0.170, 0.812 - h * 0.35)
        b.add(g.rot("Z", a), c, B.w_skirt(0.86, 0.70, 0.45), name="belt", angle=25)
        b.add(box(0.088, 0.060, 0.030, 0.0).move(0, -0.170, 0.822).rot("Z", a), "leather" if c == "darkleather" else "darkleather", "Hips", name="belt", angle=25, shade=.45)
    # thigh strap with spare rivet belt on her right leg
    u = B["RightUpperLeg"]
    for i in range(5):
        a = math.radians(-150 + 50 * i)
        b.add(box(0.026, 0.026, 0.058, 0.0).move(0, -0.100, 0).rot("Z", math.degrees(a)).move(u.x * 1.06, 0.0, 0.640), "gold" if i % 2 else "brass", "RightUpperLeg", name="legs",
              angle=25)
    b.add(lathe([(0.093, -0.016), (0.102, 0.0), (0.093, 0.016)], 10, closed=True).move(u.x * 1.06, 0.0, 0.640), "darkleather", "RightUpperLeg", name="legs", angle=30)
    # spanner in the hip pouch
    sp = Matrix.Rotation(math.radians(-52), 4, "Z") @ Matrix.Translation((0, -0.180, 0.80)) @ Matrix.Rotation(math.radians(12), 4, "Y")
    b.add(prism([(-0.009, -0.03), (0.009, -0.03), (0.009, 0.095), (0.028, 0.112), (0.028, 0.140), (0.011, 0.132), (0.0, 0.118), (-0.011, 0.132), (-0.028, 0.140), (-0.028, 0.112),
                 (-0.009, 0.095)], 0.014, 0.004).xf(sp), "steel", "Hips", name="belt", angle=20)
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "blue", thigh=0.096, knee=0.072, calf=0.074, ankle=0.066, bottom=0.17, shade=0.42, n=8)
    k, f = B["LeftLowerLeg"], B["LeftFoot"]
    b.add(patch(lambda u, v: (k.x + lerp(-0.046, 0.046, u), -0.108 + 0.022 * (2 * u - 1) ** 2 + 0.012 * abs(v - .5), lerp(k.z + 0.058, k.z - 0.062, v)), 3, 3, 0.022, 1, bw=.12,
                bv=.12, out=(0, -1, 0)), {"": "leather", "trim": "darkleather"}, {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=35)
    b.add(shell([(0.165, 0.078, -0.068, 0.090), (0.200, 0.084, -0.074, 0.096), (0.235, 0.078, -0.072, 0.088)], n=9, lip=0.012, depth=0.008).move(f.x, 0, 0), "cloth_white",
          "LeftLowerLeg", mirror=True, name="legs", angle=40)
    b.add(loft([(0.10, 0.060, -0.05, 0.080), (0.19, 0.066, -0.062, 0.084)], n=10).move(f.x, 0, 0), "darkleather", "LeftLowerLeg", mirror=True, name="legs", angle=40)
    add_boot(b, B, "darkleather", "ink", w=1.10, shade=0.55, toe="brass")
    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "skin_light", r0=0.054, r1=0.045, r2=0.046, r3=0.036, n=8)
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    sl = [(s0.x - 0.05, 0.054), (s0.x, 0.066), (s0.x + 0.07, 0.066), (s0.x + 0.120, 0.064), (s0.x + 0.122, 0.073), (s0.x + 0.158, 0.073), (s0.x + 0.156, 0.055)]
    b.add(sweep([(x, 0.004, s0.z) for x, _ in sl], [r for _, r in sl], n=8, up=(0, 0, 1)), "cream", B.w_arm, mirror=True, name="arms", angle=40, shade=0.5)
    b.add(sweep([(w.x - 0.105, 0, e.z), (w.x - 0.108, 0, e.z), (w.x - 0.030, 0, e.z), (w.x + 0.012, 0, e.z)], [0.050, 0.064, 0.050, 0.046], n=8, up=(0, 0, 1)), "leather",
          "LeftLowerArm", mirror=True, name="arms", angle=40)
    b.add(lathe([(0.052, -0.012), (0.060, -0.007), (0.060, 0.007), (0.052, 0.012)], 6, closed=True).rot("Y", 90).move(w.x - 0.045, 0, e.z), "brass", "LeftLowerArm", mirror=True,
          name="arms", angle=30)
    add_hand(b, B, "both", palm="leather", finger="leather", curl=1.0, shade=0.56)
    # ---- head ------------------------------------------------------------
    add_neck(b, B, "skin_light", r=(0.058, 0.052, 0.054), shade=0.40)
    rows = soft_rows(w=1.04, jaw=1.06, long=1.0)
    hd = b.add(sculpted_head(rows, n=22, nose=0.80, chin=0.8, cheek=1.35).move(*H), "skin_light", "Head", name="head", angle=180, grad=("z", -0.04, 0.05))
    ho = (H.x, H.y - 1, H.z)
    for x, y in ((0.030, 0.066), (0.050, 0.074), (0.066, 0.062), (0.044, 0.056), (0.016, 0.076)):  # freckles
        for s in (1, -1):
            b.decal([hd], [(s * x + 0.0036 * math.cos(q), y + 0.0032 * math.sin(q)) for q in (0, 1.57, 3.14, 4.71)], "terracotta", origin=ho, spread=(1.0,), eps=0.0018, shade=0.55)
    add_face(b, B, hd, iris="leaf_lime", brow="hair_red", skin="skin_light", ears=False, size=(0.0365, 0.0320), tilt=4, lid=0.12, lash=1.05, eye=(0.0580, 0.108), brow_tilt=2, brow_z=0.158, brow_h=0.0085, brow_w=0.036,
             mouth=0.032, smile=0.010, mouth_z=0.0190, nose=None, lips="flesh")
    # smudge on one cheek
    b.decal([hd], [(0.072, 0.050), (0.094, 0.056), (0.090, 0.040), (0.074, 0.034)], "cloth_black", origin=ho, eps=0.0015, shade=0.75, spread=(1.0,))
    hair(b, B, rows)
    goggles(b, B)
    pack(b, B)
    gun(b, B)
    skel = Human(B, cloth=dict(anchor="Head", stiff=90, grav=7, damp=8, top=0.45, back=0.22), weapon_driven=True, hooks={"Aux": gear_hook})
    return b, skel, clips.rivet()


def goggles(b, B):
    H = B["Head"]
    m = Matrix.Translation(H) @ Matrix.Translation((0, 0.004, 0.232)) @ Matrix.Rotation(math.radians(-14), 4, "X")
    strap = [V((0.158 * math.sin(a), 0.002 - 0.158 * math.cos(a), 0)) for a in [kit.TAU * i / 14 for i in range(14)]]
    b.add(sweep(strap, [(0.008, 0.020)] * 14, sec=kit.section(4, 8, math.pi / 4), up=(0, 0, 1), closed=True).xf(m), "darkleather", "Head", name="goggles", angle=40)
    for s in (1, -1):
        f = m @ Matrix.Translation((0.064 * s, -0.142, 0.002)) @ Matrix.Rotation(math.radians(20 * s), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
        b.add(lathe([(0.058, -0.020), (0.066, 0.004), (0.066, 0.028), (0.058, 0.040), (0.046, 0.038), (0.045, 0.024)], 10).xf(f), "brass", "Head", name="goggles", angle=35)
        b.add(ball(0.047, 0.047, 0.018, 10, 4).xf(f @ Matrix.Translation((0, 0, 0.024))), "cloth_teal", "Head", name="goggles", shade=0.55, angle=60)
        b.add(prism([(-0.012, -0.004), (0.010, -0.008), (0.016, 0.006), (-0.006, 0.010)], 0.004, 0.001).rot("X", -90).xf(f @ Matrix.Translation((-0.012, 0.016, 0.0415))), "white",
              "Head", name="goggles", shade=0.9, ao=0, occlude=False)
        for i in range(2):
            a = kit.TAU * (i + 0.25) / 2
            b.add(ball(0.0085, None, None, 5, 3).xf(f @ Matrix.Translation((0.056 * math.cos(a), 0.056 * math.sin(a), 0.037))), "gold", "Head", name="goggles")
    b.add(box(0.040, 0.026, 0.024, 0.006).xf(m @ Matrix.Translation((0, -0.160, 0.002))), "brass", "Head", name="goggles", angle=25)


def hair(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 50:
            return 0.236 - 0.022 * smooth(0, 50, d)
        if d < 76:
            return lerp(0.214, 0.075, (d - 50) / 26)
        return lerp(0.075, 0.010, smooth(76, 130, d))
    col = "hair_red"
    b.add(cap(rows, 0.016, edge, n=16, thick=0.016).move(*H), {"": col, "in": "ink"}, "Head", name="hair", angle=70, grad=("z", -0.15, 0.10))
    L = [
        # fringe swept across the brow under the goggles
        ([(-0.010, -0.130, 0.262), (0.045, -0.166, 0.236), (0.098, -0.146, 0.200), (0.132, -0.100, 0.158)], [0.026, 0.036, 0.030, 0.004]),
        ([(0.010, -0.130, 0.262), (-0.032, -0.168, 0.236), (-0.074, -0.158, 0.204), (-0.108, -0.128, 0.178)], [0.026, 0.034, 0.026, 0.004]),
        ([(0.120, -0.080, 0.210), (0.156, -0.070, 0.140), (0.150, -0.068, 0.068), (0.124, -0.086, 0.020)], [0.026, 0.034, 0.028, 0.004]),
        ([(-0.120, -0.080, 0.210), (-0.156, -0.070, 0.140), (-0.150, -0.068, 0.068), (-0.124, -0.086, 0.020)], [0.026, 0.034, 0.028, 0.004]),
        ([(0.040, -0.070, 0.320), (0.060, 0.010, 0.350), (0.045, 0.090, 0.330), (0.010, 0.150, 0.290)], [0.040, 0.056, 0.056, 0.030]),
        ([(-0.040, -0.070, 0.320), (-0.060, 0.010, 0.350), (-0.045, 0.090, 0.330), (-0.010, 0.150, 0.290)], [0.040, 0.056, 0.056, 0.030]),
        ([(0.120, -0.010, 0.250), (0.136, 0.060, 0.260), (0.090, 0.125, 0.270), (0.020, 0.155, 0.275)], [0.036, 0.050, 0.046, 0.026]),
        ([(-0.120, -0.010, 0.250), (-0.136, 0.060, 0.260), (-0.090, 0.125, 0.270), (-0.020, 0.155, 0.275)], [0.036, 0.050, 0.046, 0.026]),
        ([(0.110, 0.070, 0.060), (0.110, 0.115, 0.130), (0.070, 0.150, 0.205), (0.015, 0.165, 0.260)], [0.034, 0.050, 0.044, 0.026]),
        ([(-0.110, 0.070, 0.060), (-0.110, 0.115, 0.130), (-0.070, 0.150, 0.205), (-0.015, 0.165, 0.260)], [0.034, 0.050, 0.044, 0.026]),
        ([(0.0, 0.110, 0.030), (0.0, 0.158, 0.110), (0.0, 0.172, 0.190), (0.0, 0.170, 0.255)], [0.040, 0.056, 0.046, 0.030]),
    ]
    for i, (pts, r) in enumerate(L):
        up = V(pts[1]) - V((0, 0.02, 0.15))
        b.add(lock(pts, r, n=5, flat=0.6, up=up, sub=1 if i < 4 else 0).move(*H), col, "Head", name="hair", angle=30, shade=0.48 + 0.07 * (i % 2), grad=("z", -0.05, 0.08))
    # ponytail: tie plus overlapping curls riding the cloth chain
    cw = B.w_cloth(root="Head", root_blend=0.03)
    c = B.cloth_pts
    b.add(lathe([(0.036, -0.016), (0.050, -0.010), (0.050, 0.010), (0.036, 0.016)], 8, closed=True).xf(kit.frame(c[0] + V((0, 0.012, 0)), c[1] - c[0])), "teal", cw, name="hair",
          angle=30)
    core = [c[0], c[0].lerp(c[1], .55), c[1], c[1].lerp(c[2], .6), c[2], c[2].lerp(c[3], .6), c[3] + V((0, 0.010, -0.05))]
    b.add(sweep(core, [0.030, 0.062, 0.084, 0.088, 0.080, 0.056, 0.004], n=8, up=(0, 0, 1), sub=0), col, cw, name="hair", angle=20, shade=0.42, grad=("z", -.08, .1))
    for i in range(9):
        t = 0.45 + 0.27 * i
        k = min(2, int(t))
        p = c[k].lerp(c[k + 1], t - k)
        a = i * 2.3
        ax = (c[k + 1] - c[k]).normalized()
        f = kit.frame(p, ax)
        o = f.to_3x3() @ V((math.cos(a), math.sin(a), 0))
        r = 0.052 * (1 - 0.13 * max(0, t - 1))
        q = [p + o * 0.030, p + o * 0.088 + ax * 0.035, p + o * 0.098 + ax * 0.090, p + o * 0.068 + ax * 0.145]
        b.add(lock(q, [r * 0.8, r, r * 0.75, 0.006], n=4, flat=0.7, up=o, sub=0), col, cw, name="hair", angle=20, shade=0.48 + 0.08 * (i % 2), grad=("z", -0.05, 0.08))
