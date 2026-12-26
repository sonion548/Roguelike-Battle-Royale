"""Maren: tide caller. Coral grown into armour, scallop pauldrons, hair that moves like surf, a pearl-hearted trident."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V

SKIN, SK = "hair_teal", 0.70
CORAL = "crystal_red"


def branch(b, put, p, d, L, r, seed, col=CORAL, depth=2):
    """Forked coral growth; rounded pale tips."""
    import random
    q = random.Random(seed)
    p, d = V(p), V(d).normalized()
    m = p + d * L * 0.55 + V((q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))) * L * 0.08
    e = p + d * L
    g = sweep([p, m, e], [r, r * 0.78, r * 0.52], n=4, up=d.orthogonal(), dome=0.9)
    put(g, col, angle=60, grad=(tuple(d), -0.10, 0.36))
    if depth > 1:
        side = d.orthogonal().normalized()
        side.rotate(Matrix.Rotation(q.uniform(0, 6.28), 3, d))
        for s, t in ((1, 0.45), (-1, 0.68)):
            branch(b, put, p.lerp(e, t), d * 0.75 + side * s * 0.85, L * 0.46, r * 0.62, seed * 7 + s + 2, col, depth - 1)


def trident(b, B):
    M = B.weapon_matrix("Right")

    def put(g, c, **k):
        b.add(g.xf(M), c, "WeaponRight", name="weapon", **k)
    put(sweep([(0, 0, -0.80), (0, 0, -0.3), (0, 0, 0.2), (0, 0, 0.60)], [0.015, 0.0195, 0.0195, 0.022], n=8, up=(0, 1, 0)), "verdigris", angle=50, grad=("z", -.1, .1))
    # rope of gold spiralling round the grip
    pts = [V((0.0215 * math.cos(t), 0.0215 * math.sin(t), lerp(-0.16, 0.16, i / 14))) for i, t in enumerate([kit.TAU * 2 * i / 14 for i in range(15)])]
    put(sweep(pts, [0.0055] * 15, n=3, up=(0, 0, 1)), "gold", angle=60)
    for z in (-0.19, 0.19, 0.50):
        put(lathe([(0.020, -0.016), (0.030, -0.006), (0.030, 0.006), (0.020, 0.016)], 6, closed=True).move(z=z), "gold", angle=30)
    put(lathe([(0.001, -0.900), (0.016, -0.850), (0.024, -0.815), (0.017, -0.785)], 6), "gold", angle=25)
    # shell socket, pearl and three blades
    put(lathe([(0.022, 0.55), (0.048, 0.585), (0.062, 0.625), (0.052, 0.632), (0.034, 0.60)], 9), CORAL, angle=25, shade=0.55)
    put(ball(0.052, None, None, 8, 6).move(z=0.668), "e_cyan", shade=0.60, angle=60)
    for s in (1, -1):
        path = [(0.030 * s, 0, 0.600), (0.100 * s, 0, 0.630), (0.135 * s, 0, 0.710), (0.122 * s, 0, 0.810), (0.128 * s, 0, 0.930)]
        put(sweep(path, [(0.022, 0.016), (0.024, 0.017), (0.023, 0.016), (0.024, 0.013), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, 1, 0), sub=1), "gold", angle=25, grad=("z", -.1, .25))
        put(prism([(0.128 * s, 0.93), (0.128 * s + 0.030 * s, 0.835), (0.128 * s + 0.056 * s, 0.800), (0.128 * s + 0.014 * s, 0.800)][::s], 0.016, 0.005), "gold", angle=20)
        branch(b, put, (0.118 * s, 0, 0.665), (0.95 * s, 0.15, 0.55), 0.105, 0.0145, 5 + s, depth=2)
    put(sweep([(0, 0, 0.715), (0, 0, 0.80), (0, 0, 0.86), (0, 0, 1.03)], [(0.018, 0.014), (0.018, 0.014), (0.036, 0.015), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, 1, 0)), "gold",
        angle=25, grad=("z", -.1, .25))
    for s in (1, -1):  # claws holding the pearl
        put(sweep([(0, 0.030 * s, 0.61), (0, 0.062 * s, 0.66), (0, 0.040 * s, 0.725), (0, 0.010 * s, 0.75)], [0.010, 0.010, 0.009, 0.007], n=4, up=(1, 0, 0)), "gold", angle=40)


def orb_hook(sk, out, p):
    """A ball of seawater that hovers over the left palm (or wherever the clip sends it)."""
    r, h, _ = out["LeftHand"]
    B = sk.body
    palm = h + r @ (V((0.085 * B.hand_s, 0, -0.135)))
    s = max(0.01, p.get("orb", (1,))[0])
    a = math.radians(p.get("spin", (0,))[0])
    off = V(p.get("orbo", (0, 0, 0)))
    return out["Chest"][0] @ Matrix.Rotation(a, 3, "Z"), palm + V((0, 0, 0.0)) + off, V((s, s, s))


def scallop(R=0.17, ribs=7, thick=0.014, cup=0.45, spread=78):
    """Fan shell: hinge at the origin, fanning along +Z, bulging to -Y."""
    n = ribs * 2

    def f(u, v):
        a = math.radians(lerp(-spread, spread, u))
        rib = 0.5 + 0.5 * math.cos(u * ribs * 2 * math.pi)
        r = R * (0.10 + 0.90 * v) * (1 - 0.055 * rib * smooth(0.6, 1, v)) * (1 - 0.10 * (abs(2 * u - 1)) ** 2)
        y = -R * cup * math.sin(math.pi * min(1, 0.12 + 0.78 * v)) * math.cos(a * 0.75) + 0.011 * rib * (0.25 + v)
        return (r * math.sin(a), y, r * math.cos(a))
    return patch(f, n, 3, thick, "b", bv=0.13, out=(0, -1, 0.1))


def build():
    B = Body(hip=0.890, hip_w=0.092, knee=0.485, spine=0.99, chest=1.12, neck=1.335, head=1.405, top=1.79, sh_w=0.160, sh_z=1.285, upper=0.235, fore=0.215, hand=1.10, foot=1.0,
             aux=(0.70, 0.0, 1.12), cloth=[(0, 0.110, 1.640), (0, 0.270, 1.530), (0, 0.345, 1.270), (0, 0.385, 0.930)])
    b = Builder("maren")
    H = B["Head"]
    # ---- body ------------------------------------------------------------
    body = b.add(loft([(0.79, 0.105, -0.085, 0.106), (0.865, 0.146, -0.098, 0.124), (0.935, 0.134, -0.092, 0.106), (1.01, 0.103, -0.080, 0.078), (1.08, 0.109, -0.092, 0.080),
                       (1.16, 0.133, -0.124, 0.096), (1.235, 0.143, -0.114, 0.102), (1.30, 0.116, -0.072, 0.084), (1.345, 0.060, -0.052, 0.054)], n=14, sub=0), SKIN, B.w_torso, name="torso",
                 shade=SK, grad=("z", -0.08, 0.05))
    # deep-sea bodice with coral breastplate
    b.add(shell([(0.985, 0.112, -0.088, 0.088), (1.06, 0.113, -0.098, 0.086), (1.14, 0.134, -0.130, 0.100), (1.205, 0.148, -0.130, 0.107), (1.240, 0.144, -0.116, 0.106)], n=16, sub=0, lip=0.010,
                depth=0.008), {"": "navy", "in": "ink"}, B.w_torso, name="torso", shade=0.52, grad=("z", -0.12, 0.06))
    for s in (1, -1):
        g = scallop(0.112, 5, 0.012, 0.42, 84).rot("X", 180).rot("X", -8).rot("Z", 16 * s).move(0.063 * s, -0.112, 1.236)
        b.add(g, {"": CORAL, "trim": "gold", "side": "gold", "back": CORAL}, "Chest", name="armour", angle=35, shade={"": 0.52}, grad=("z", -0.08, 0.10))
    b.add(shell([(1.215, 0.150, -0.120, 0.108), (1.245, 0.148, -0.112, 0.107), (1.262, 0.140, -0.100, 0.103)], n=11, lip=0.010, depth=0.006), "gold", B.w_torso, name="armour", angle=35)
    b.add(ball(0.020, 0.014, 0.020, 8, 5).move(0, -0.142, 1.215), "white", "Chest", name="armour", shade=0.6)
    b.add(lathe([(0.019, 0), (0.027, 0.005), (0.020, 0.012)], 8).rot("X", 90).move(0, -0.128, 1.215), "gold", "Chest", name="armour", angle=30)
    # necklace collar
    pts = [V((0.096 * math.sin(t), 0.004 - 0.082 * math.cos(t), 1.305 - 0.026 * math.cos(t))) for t in [kit.TAU * i / 12 for i in range(12)]]
    b.add(sweep(pts, [(0.0075, 0.018)] * 12, sec=kit.section(4, 8, math.pi / 4), up=(0, 0, 1), closed=True), "gold", {"Chest": .8, "Neck": .2}, name="armour", angle=40)
    for a in (-40, -20, 0, 20, 40):
        t = math.radians(a)
        b.add(sweep([(0.098 * math.sin(t), 0.002 - 0.088 * math.cos(t), 1.283), (0.108 * math.sin(t), -0.012 - 0.096 * math.cos(t), 1.250 - 0.012 * math.cos(3 * t))], [0.010, 0.002], n=4), CORAL,
              "Chest", name="armour", angle=40, shade=0.62)
    # ---- girdle ------------------------------------------------------------
    b.add(shell([(0.900, 0.153, -0.110, 0.126), (0.940, 0.142, -0.104, 0.114), (0.985, 0.120, -0.094, 0.094)], n=11, lip=0.014, depth=0.01), "gold", B.w_torso, name="belt", angle=35, shade=0.45)
    g = scallop(0.074, 5, 0.012, 0.40, 88).rot("X", 180).move(0, -0.098, 0.985)
    b.add(g, {"": "cloth_white", "trim": "gold", "back": "gold"}, {"Hips": .6, "Spine": .4}, name="belt", angle=35, shade={"": 0.5})
    b.add(ball(0.018, 0.013, 0.018, 8, 5).move(0, -0.132, 0.966), "e_cyan", {"Hips": .5, "Spine": .5}, name="belt", shade=0.5)
    # ---- skirt: three breaking waves, open at the front ----------------------
    sk = B.w_skirt(0.96, 0.52, 0.9, knee=0.5)
    for tier, (z0, z1, r0, r1, a0, col, tip, sh) in enumerate((
            (0.850, 0.340, 0.134, 0.262, 34, "water", "white", 0.36), (0.855, 0.560, 0.142, 0.225, 26, "crystal_blue", "white", 0.40), (0.930, 0.735, 0.150, 0.198, 18, "cloth_teal", "white", 0.55))):
        waves = (11, 10, 9)[tier]

        def wave(u, v, z0=z0, z1=z1, r0=r0, r1=r1, a0=a0, waves=waves, tier=tier):
            a = math.radians(lerp(a0, 360 - a0, u))
            back = smooth(0.2, -1, math.cos(a))
            r = lerp(r0, r1, v ** 0.9)
            ph = u * (waves - 2) * 2 * math.pi + tier
            hem = z1 + 0.16 * (1 - back) * (1 if tier == 0 else 0.6) * smooth(0.6, -0.2, -math.cos(a) + 0.2)
            z = lerp(z0, hem, v) + 0.026 * math.sin(ph) * smooth(0.6, 1, v)
            k = 1 + 0.050 * math.sin(ph + 1.2) * v + 0.14 * smooth(0.88, 1.0, v)
            return (r * k * math.sin(a), 0.010 - r * 0.76 * k * math.cos(a) + 0.055 * back * v * (1.4 - 0.4 * tier) + 0.034 * back * smooth(0, 0.55, v) - 0.026 * smooth(-0.1, 0.8, math.cos(a)) * smooth(0, 0.5, v), z)  # room for the thigh of a running leg
        b.add(patch(wave, waves * 2 - 4, 3, 0.010, "b", bv=0.12, away=(0, 0.01, 0.65)), {"": col, "trim": tip, "side": tip, "back": "navy"}, sk, name="skirt", angle=50,
              shade={"": sh, "trim": 0.55, "back": 0.40}, grad=("z", -0.02, 0.10))
    # ---- legs: shell greaves over bare skin -----------------------------------
    add_legs(b, B, SKIN, n=8, thigh=0.080, knee=0.054, calf=0.057, ankle=0.038, shade=SK)
    k, f = B["LeftLowerLeg"], B["LeftFoot"]
    b.add(loft([(0.115, 0.047, -0.036, 0.062), (0.20, 0.052, -0.048, 0.068), (0.31, 0.066, -0.070, 0.080), (0.39, 0.068, -0.080, 0.062), (0.395, 0.052, -0.06, 0.045)], n=8, sub=0).move(f.x, 0, 0), "navy",
          "LeftLowerLeg", mirror=True, name="legs", angle=50, shade=0.50)
    b.add(ring_plate(f.x, 0.002, 0.155, 0.420, 0.070, 0.090, -54, 54, n=4, m=3, thick=0.014, flare=-0.28, bulge=0.05, border=1, bw=.09, bv=.08), {"": CORAL, "trim": "gold", "side": "gold"},
          "LeftLowerLeg", mirror=True, name="legs", angle=30)
    g = scallop(0.090, 5, 0.012, 0.45, 80).move(k.x, -0.066, 0.440)
    b.add(g, {"": CORAL, "trim": "gold", "back": CORAL}, {"LeftLowerLeg": .55, "LeftUpperLeg": .45}, mirror=True, name="legs", angle=35)
    for z in (0.135,):
        b.add(lathe([(0.047, -0.012), (0.056, 0.0), (0.047, 0.012)], 8, closed=True).move(f.x, 0.012, z), "gold", "LeftLowerLeg", mirror=True, name="legs", angle=30)
    add_boot(b, B, "navy", "gold", w=0.80, point=0.45, toe_up=0.022, shade=0.55, toe=CORAL)
    # ---- arms --------------------------------------------------------------
    add_arms(b, B, SKIN, r0=0.050, r1=0.040, r2=0.040, r3=0.030, shade=SK, n=8)
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    b.add(sweep([(e.x + 0.045, 0.010, e.z), (e.x + 0.050, 0.010, e.z), (lerp(e.x, w.x, .6), 0.003, e.z), (w.x - 0.006, 0, e.z), (w.x - 0.004, 0, e.z)], [0.036, 0.053, 0.047, 0.040, 0.030], n=10,
                up=(0, 0, 1)), CORAL, "LeftLowerArm", mirror=True, name="arms", angle=40)
    for x, r in ((0.205, 0.040),):
        b.add(lathe([(r, -0.009), (r + 0.008, 0.0), (r, 0.009)], 8, closed=True).rot("Y", 90).move(e.x + x, 0.005, e.z), "gold", "LeftLowerArm", mirror=True, name="arms", angle=30)
    # forearm fins
    fin = [(0.0, 0.0), (0.045, 0.062), (0.030, 0.100), (0.080, 0.092), (0.072, 0.128), (0.118, 0.098), (0.150, 0.0)]
    b.add(prism([(-x, z) for x, z in fin], 0.012, 0.005).rot("X", 0).move(w.x - 0.020, 0.0, e.z + 0.034).xf(Matrix.Identity(4)), {"": "crystal_blue", "edge": "white"}, "LeftLowerArm", mirror=True,
          name="arms", angle=25, shade={"": .5, "edge": .5})
    b.add(lathe([(0.045, -0.011), (0.054, 0.0), (0.045, 0.011)], 8, closed=True).rot("Y", 90).move(s0.x + 0.150, 0.006, e.z), "gold", "LeftUpperArm", mirror=True, name="arms", angle=30)
    add_hand(b, B, "left", palm=SKIN, curl=0.20, spread=0.25, shade=SK)
    add_hand(b, B, "right", palm=SKIN, curl=1.0, shade=SK)
    # ---- scallop pauldrons ---------------------------------------------------
    for sg, side in ((1, "Left"), (-1, "Right")):
        wt = {side + "Shoulder": .5, side + "UpperArm": .5}
        S = 0.205 if sg > 0 else 0.170
        g = scallop(S, 7, 0.016, 0.46, 82).rot("X", 90).rot("Z", 90 * sg)   # fan outwards, bulge up
        g = g.rot("Y", 24 * sg).move((B.sh_w - 0.070) * sg, 0.0, 1.318)
        b.add(g, {"": CORAL, "trim": "cloth_white", "side": "cloth_white", "back": CORAL}, wt, name="pauldron", angle=35, shade={"": 0.52, "trim": 0.5})
        b.add(ball(0.030, 0.034, 0.026, 8, 5).move((B.sh_w - 0.062) * sg, 0.0, 1.342), "gold", wt, name="pauldron")

        def putc(g, c, **k):
            b.add(g, c, wt, name="coral", **k)
        for i, (x, y, z, d, L) in enumerate(((0.110, 0.045, 1.345, (0.35, 0.50, 1.0), 0.165), (0.150, -0.020, 1.352, (0.55, -0.10, 1.0), 0.115))[:2 if sg > 0 else 1]):
            branch(b, putc, (x * sg, y, z), (d[0] * sg, d[1], d[2]), L * (1 if sg > 0 else 0.72), 0.019, 11 + i + sg, col="cloth_orange")
    # ---- head ----------------------------------------------------------------
    add_neck(b, B, SKIN, shade=SK - 0.08, r=(0.056, 0.050, 0.052))
    rows = soft_rows(w=0.98, jaw=0.92, long=1.03)
    hd = b.add(sculpted_head(rows, n=21, nose=0.95, cheek=1.1).move(*H), SKIN, "Head", name="head", angle=180, shade=SK, grad=("z", -0.04, 0.06))
    add_face(b, B, hd, iris="gold", brow="navy", skin=SKIN, size=(0.0350, 0.0300), tilt=9, lid=0.22, lash=1.4, eye=(0.0565, 0.110), brow_tilt=7, brow_h=0.0060, brow_w=0.037, brow_z=0.154, mouth=0.027, mouth_z=0.0200, smile=0.007,
             nose=None, lips="flesh", ears=False)
    ho = (H.x, H.y - 1, H.z)
    for s in (1, -1):  # tide marks on the cheeks and brow
        b.strip([hd], [(s * 0.052, 0.078), (s * 0.080, 0.070), (s * 0.104, 0.082)], [0.0015, 0.0040, 0.001], "e_cyan", origin=ho, eps=0.0025, shade=0.55)
        b.strip([hd], [(s * 0.060, 0.062), (s * 0.082, 0.055), (s * 0.100, 0.062)], [0.001, 0.0032, 0.001], "e_cyan", origin=ho, eps=0.0025, shade=0.45)
        # fin ears
        for i, (dy, dz, L) in enumerate(((0.75, 0.62, 0.150), (0.95, 0.15, 0.125), (0.85, -0.35, 0.095))):
            b.add(along(V((s * 0.124, 0.012, 0.118 - 0.012 * i)) + H, (s * 0.80, dy * 0.55, dz), (s * 0.3, -1, 0), feather(L, 0.052, 0.010)), {"": SKIN, "tip": CORAL, "back": CORAL}, "Head",
                  name="ear", angle=30, shade={"": SK, "tip": .6, "back": .4})
    b.decal([hd], [(0, 0.212), (0.009, 0.196), (0, 0.178), (-0.009, 0.196)], "e_cyan", origin=ho, spread=(1.0,), eps=0.004, shade=0.6)
    hair(b, B, rows)
    trident(b, B)
    # ---- sea orb ---------------------------------------------------------------
    A = V(B["Aux"])
    core = kit.rock(21, 0.052, 0.052, 0.052, n=11, bevel=0.0, jitter=0.06)
    b.add(core.move(*A), "e_blue", "Aux", name="orb", angle=30, shade=0.55, grad=("z", -0.25, 0.35), ao=0)
    for k_, (r, tl) in enumerate(((0.078, 24), (0.088, -38))):
        ring = []
        m = 11
        for i in range(m):
            t = kit.TAU * i / m
            ring.append(V((r * math.cos(t), r * math.sin(t), 0)))
        rr = [0.004 + 0.009 * (0.5 + 0.5 * math.sin(kit.TAU * i / m)) for i in range(m)]
        b.add(sweep(ring, [(q * 0.55, q) for q in rr], n=4, up=(0, 0, 1), closed=True).rot("X", tl).rot("Y", 18 * (1 - 2 * k_)).move(*A), "e_cyan" if k_ else "water", "Aux", name="orb", angle=50,
              shade=0.55, ao=0)
    skel = Human(B, cloth=dict(anchor="Head", stiff=24, grav=6, damp=5.0, back=0.10, top=0.35, ground=0.07), weapon_driven=True, haft=(-0.90, (-0.07, 0.67), (0.07, 0.67), 1.02), hooks={"Aux": orb_hook})
    return b, skel, clips.maren()


def hair(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 46:
            return 0.240 - 0.018 * smooth(0, 46, d)
        if d < 76:
            return lerp(0.222, 0.120, (d - 46) / 30)
        return lerp(0.120, 0.000, smooth(76, 130, d))
    b.add(cap(rows, 0.014, edge, n=16, thick=0.014).move(*H), {"": "water", "in": "ink"}, "Head", name="hair", angle=70, shade=0.36, grad=("z", -0.12, 0.14))
    L = [  # a cresting wave: swept up from her right brow and breaking to the left
        ([(-0.060, -0.118, 0.250), (0.010, -0.150, 0.300), (0.090, -0.125, 0.305), (0.150, -0.085, 0.235), (0.150, -0.080, 0.160)], [0.026, 0.050, 0.052, 0.036, 0.004], "crystal_blue"),
        ([(-0.070, -0.095, 0.262), (-0.010, -0.100, 0.345), (0.080, -0.075, 0.355), (0.158, -0.030, 0.290), (0.178, -0.010, 0.205)], [0.026, 0.050, 0.054, 0.040, 0.004], "water"),
        ([(-0.075, -0.050, 0.290), (-0.030, -0.030, 0.375), (0.060, 0.000, 0.385), (0.150, 0.050, 0.320), (0.185, 0.085, 0.230)], [0.030, 0.050, 0.056, 0.042, 0.004], "crystal_blue"),
        ([(-0.050, -0.120, 0.245), (-0.105, -0.115, 0.225), (-0.142, -0.085, 0.160), (-0.140, -0.085, 0.070), (-0.120, -0.100, -0.010)], [0.022, 0.032, 0.032, 0.024, 0.003], "water"),
        ([(0.112, -0.075, 0.210), (0.146, -0.072, 0.130), (0.142, -0.080, 0.045), (0.124, -0.098, -0.030)], [0.022, 0.028, 0.022, 0.003], "water"),
        ([(-0.090, 0.000, 0.290), (-0.120, 0.070, 0.290), (-0.105, 0.150, 0.250), (-0.060, 0.215, 0.190)], [0.040, 0.054, 0.050, 0.030], "water"),
        ([(0.095, 0.030, 0.290), (0.125, 0.090, 0.285), (0.105, 0.160, 0.245), (0.060, 0.215, 0.190)], [0.040, 0.054, 0.050, 0.030], "water"),
    ]
    for i, (pts, r, c) in enumerate(L):
        up = V(pts[1]) - V((0, 0.03, 0.12))
        b.add(lock(pts, r, n=5, flat=0.60, up=up, sub=0).move(*H), c, "Head", name="hair", angle=35, shade=0.46, grad=("z", -0.06, 0.18))
    for p in ((0.190, -0.012, 0.180), (0.172, -0.090, 0.140)):  # spray thrown off the crest
        b.add(ball(0.011, None, None, 6, 4).move(*(V(p) + H)), "e_cyan", "Head", name="hair", shade=0.6)
    # long surf strands on the cloth chain
    cw = B.w_cloth(root="Head", root_blend=0.05, blend=0.12)
    c = B.cloth_pts
    curve = [c[0], c[0].lerp(c[1], .5), c[1], c[1].lerp(c[2], .5), c[2], c[2].lerp(c[3], .5), c[3], c[3] + (c[3] - c[2]) * 0.22]
    strands = [(0.0, 0.050, 0.074, 1.00, "water", 0.0), (0.085, 0.015, 0.060, 0.96, "crystal_blue", 0.8), (-0.085, 0.015, 0.060, 0.92, "crystal_blue", 2.1), (0.125, -0.050, 0.046, 0.78, "water", 3.0),
               (-0.125, -0.050, 0.046, 0.74, "water", 4.2), (0.045, 0.080, 0.044, 0.86, "e_cyan", 1.4), (-0.050, 0.078, 0.044, 0.80, "e_cyan", 2.7)]
    for x, y, r, L_, col, ph in strands:
        m = 7
        pts, rad = [], []
        for i in range(m + 1):
            t = i / m * L_ * 7
            j = min(6, int(t))
            p = curve[j].lerp(curve[j + 1], t - j)
            k = smooth(0, 0.35, i / m)
            wob = math.sin(i * 1.25 + ph)
            pts.append(p + V((x * lerp(0.75, 1.0, k) * (1 - 0.25 * i / m) + 0.036 * wob * k, y + 0.022 * math.cos(i * 1.25 + ph) * k, 0)))
            rad.append(r * (1.0 if 0 < i < m - 1 else 0.75 if i == 0 else 0.62 if i == m - 1 else 0.05) * (1 + 0.16 * math.sin(i * 1.9 + ph)))
        thin = 0.35 if col == "e_cyan" else 0.60
        b.add(lock(pts, rad, n=4, flat=thin, up=(0, 1, 0.2), sub=0), col, cw, name="hair", angle=40, shade=0.42 if col != "e_cyan" else 0.38, grad=("z", 0.20, -0.06))
    # coral tiara
    def put(g, col, **k):
        b.add(g.move(*H), col, "Head", name="tiara", **k)
    b.add(ring_plate(0, 0.002, 0.205, 0.226, 0.150, 0.152, -70, 70, n=10, m=1, thick=0.012, border="", p=2.4).move(*H), "gold", "Head", name="tiara", angle=30)
    for i, (a, L_, r) in enumerate(((0, 0.105, 0.013), (24, 0.085, 0.012), (-24, 0.085, 0.012), (48, 0.070, 0.011), (-48, 0.070, 0.011))):
        t = math.radians(a)
        p = (0.146 * math.sin(t), 0.0 - 0.150 * math.cos(t), 0.218)
        branch(b, put, p, (0.42 * math.sin(t), -0.25 * math.cos(t), 1), L_, r, 31 + i, depth=2 if i in (1, 2) else 1)
    b.add(ball(0.016, 0.011, 0.016, 8, 5).move(0, -0.166, 0.216).move(*H), "white", "Head", name="tiara", shade=0.65)
