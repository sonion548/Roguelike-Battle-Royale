"""Warlord: the furnace king. A horned brute with a stove door in its gut, two chimney stacks behind a wolf-fur mantle,
the crowns of beaten lords chained to its belt, and a siege cleaver whose edge is still hot from the forge."""
import math

import clips as K
import palette  # noqa: F401
from beast import *  # noqa: F401,F403
from humanoid import Body, Human, add_arms, add_boot, add_hand, add_legs, dome_plate, ring_plate
from kit import Builder, ball, box, hull, lathe, loft, patch, prism, shell, sweep

CELL = (5.8, 5.2)
SHADING = dict(ao=0.50, up=0.12)
HIDE, PLATE, TRIM, HOT = "scale_red", "iron", "gold", "e_ember"
SCALE = 2.18


def build():
    B = Body(hip=0.78, hip_w=0.165, knee=0.43, spine=0.90, chest=1.06, neck=1.36, head=1.385, top=1.76, sh_w=0.345, sh_z=1.300, upper=0.290, fore=0.285, hand=1.95, foot=1.62, stance=0.060,
             cloth=[(0, 0.23, 1.30), (0, 0.32, 1.02), (0, 0.36, 0.74), (0, 0.38, 0.44)])
    # the skull hangs forward of the shoulders, like a bull's
    for k, h in (("Neck", (0, -0.060, 1.350)), ("Head", (0, -0.165, 1.385))):
        _, t, p = B.b[k]
        B.b[k] = (V(h), V(h) + V((0, -0.02, 0.20)), p)
    b = Builder("warlord")
    # ---- hide: barrel torso, thick neck --------------------------------------
    b.add(loft([(0.70, 0.17, -0.12, 0.13), (0.80, 0.245, -0.185, 0.185), (0.93, 0.262, -0.245, 0.195), (1.06, 0.292, -0.250, 0.215), (1.19, 0.350, -0.235, 0.245), (1.30, 0.330, -0.190, 0.235),
                (1.40, 0.200, -0.130, 0.170), (1.44, 0.120, -0.09, 0.10)], n=12, p=2.4), HIDE, B.w_torso, name="torso", angle=55, shade=0.44, grad=("z", -0.14, 0.12))
    b.add(sweep([(0, 0.02, 1.30), (0, -0.080, 1.385), (0, -0.165, 1.44)], [(0.165, 0.150), (0.140, 0.125), (0.115, 0.105)], n=9, up=(0, 1, 0)), HIDE, {"Chest": .35, "Neck": .65}, name="torso", angle=60, shade=0.38)
    for s in (1, -1):  # slab pectorals
        b.add(ball(0.150, 0.075, 0.095, 7, 4).rot("Z", 12 * s).move(s * 0.145, -0.215, 1.205), HIDE, "Chest", name="torso", angle=60, shade=0.52, grad=("z", -0.14, 0.08))
    furnace(b, B)
    belt(b, B)
    legs(b, B)
    arms(b, B)
    pauldrons(b, B)
    head(b, B)
    mantle(b, B)
    cleaver(b, B.weapon_matrix("Right"))
    skel = Human(B, cloth=dict(stiff=48, grav=9, damp=7, back=0.08, ground=0.05), weapon_driven=True, haft=(-0.46, (-0.205, 1.13), (0.095, 1.10), (-0.33, 0.76), (-0.318, 0.90), (-0.262, 1.05)))
    skel.scale = SCALE
    return b, skel, clips()


def furnace(b, B):
    """Riveted belly plate with a round stove door, fire behind the slots, and a harness that holds it on."""
    b.add(ring_plate(0, 0, 0.835, 1.095, 0.285, 0.272, -64, 64, n=8, m=3, thick=0.026, bulge=0.06, bv=0.10, back=False), {"": PLATE, "trim": TRIM, "side": TRIM}, B.w_torso, name="belly", angle=35, shade=0.50, grad=("z", -0.10, 0.10))
    w = {"Spine": 0.8, "Chest": 0.2}
    m = Matrix.Translation((0, -0.288, 0.965)) @ Matrix.Rotation(math.radians(90), 4, "X")

    def put(g, c, **k):
        b.add(g.xf(m), c, w, name="belly", **k)
    put(lathe([(0.094, 0.000), (0.092, 0.018)], 9), HOT, shade=0.60, angle=30, ao=0)
    put(lathe([(0.090, -0.010), (0.092, 0.040), (0.122, 0.042), (0.130, -0.010)], 11, closed=True), PLATE, shade=0.66, angle=30)
    for x in (-0.050, 0.0, 0.050):  # grate bars
        put(box(0.017, 2 * math.sqrt(0.095 ** 2 - x * x), 0.020, 0.0).move(x, 0, 0.034), PLATE, shade=0.42, angle=20)
    for s in (1, -1):  # harness straps up to the shoulders, and glowing cracks beside the plate
        b.add(sweep([(s * 0.165, -0.262, 1.075), (s * 0.200, -0.292, 1.190), (s * 0.235, -0.225, 1.310), (s * 0.250, -0.05, 1.385)], [(0.036, 0.013)] * 4, sec=kit.SQUARE, up=(0, -1, 0)), "darkleather", B.w_torso, name="belly",
              angle=30, shade=0.5)
        b.add(box(0.095, 0.030, 0.050, 0.0).rot("X", 8).move(s * 0.200, -0.306, 1.190), TRIM, "Chest", name="belly", angle=20)


def belt(b, B):
    sk = B.w_skirt(0.90, 0.52, 0.80)
    b.add(loft([(0.785, 0.268, -0.236, 0.208), (0.800, 0.284, -0.258, 0.222), (0.866, 0.282, -0.262, 0.220), (0.880, 0.264, -0.245, 0.206)], n=12, sub=0), "darkleather", B.w_torso, name="belt", angle=35, shade=0.46)
    # iron skull-less buckle: a crowned fist plate
    b.add(prism([(-0.085, 0.040), (-0.060, -0.045), (0, -0.075), (0.060, -0.045), (0.085, 0.040), (0.045, 0.022), (0, 0.062), (-0.045, 0.022)], 0.040, 0.010).move(0, -0.272, 0.838), TRIM, {"Hips": .7, "Spine": .3}, name="belt",
          angle=20, shade=0.55)
    b.add(prism([(0, 0.022), (0.020, 0), (0, -0.026), (-0.020, 0)], 0.02, 0.006).move(0, -0.297, 0.828), HOT, {"Hips": .7, "Spine": .3}, name="belt", angle=0, shade=0.6, ao=0)
    b.add(loft([(0.800, 0.250, -0.210, 0.190), (0.66, 0.285, -0.225, 0.225), (0.545, 0.305, -0.215, 0.250), (0.540, 0.27, -0.18, 0.22)], n=10, sub=0), "ink", sk, name="skirt", angle=50, shade=0.55, grad=("z", -.1, .1))
    for a, w0, z0 in ((66, 46, 0.555), (-66, 46, 0.555), (112, 40, 0.60), (-112, 40, 0.60)):  # tassets
        b.add(ring_plate(0, 0.005, z0, 0.810, 0.318, 0.272, a - w0 / 2, a + w0 / 2, n=2, m=3, bv=0.16, border="b", back=False, thick=0.024, flare=0.17, edge=lambda u: -0.05 * S(math.pi * u)), {"": PLATE, "trim": TRIM, "side": TRIM}, sk, name="skirt", angle=35,
              shade=0.50)
    # ragged war tabard, front only
    def tab(u, v):
        return (lerp(-0.105, 0.105, u) * (1 + 0.10 * v), -0.248 - 0.045 * v, lerp(0.800, 0.360 + 0.075 * (abs(u * 4 - 2) % 2 > 0.5), v))
    b.add(smoulder(patch(tab, 4, 4, 0.014, "b", bw=0.25, bv=0.07, out=(0, -1, 0))), {"": "cloth_purple", "back": "cloth_purple", "trim": HOT}, B.w_skirt(0.86, 0.45, 0.62), name="skirt", angle=60, shade={"": 0.28, "trim": 0.5}, grad=("z", -.14, .10))
    # crowns of beaten lords
    for x, y, z, r, tilt, col in ((0.215, -0.232, 0.640, 0.064, 16, "gold"), (0.300, -0.130, 0.585, 0.056, -10, "silver"), (0.000, 0, 0, 0, 0, None)):
        if not col:
            continue
        n = 5
        ring = lambda q, zz: [V((q * S(TAU * i / (2 * n)), q * C(TAU * i / (2 * n)), zz(i))) for i in range(2 * n)]
        g = kit.stitch([ring(r * 0.86, lambda i: 0.0), ring(r, lambda i: 0.0), ring(r * 1.12, lambda i: r * (0.62 if i % 2 else 1.25)), ring(r * 0.80, lambda i: r * (0.40 if i % 2 else 0.62))], cap0=False, cap1=False)
        b.add(g.outward().rot("Y", tilt).rot("X", 8).move(x, y, z), col, sk, name="crown", angle=25, shade=0.58)
        b.add(sweep([(x, y, z + r * 0.6), (x * 0.99, y * 0.98, 0.800)], [0.008, 0.008], n=4), "steel", sk, name="crown", angle=30, shade=0.35)


def legs(b, B):
    k, f, h = V(B["LeftLowerLeg"]), V(B["LeftFoot"]), V(B["LeftUpperLeg"])
    b.add(sweep([h + V((-0.03, 0, 0.06)), h.lerp(k, .30) + V((0.006, -0.008, 0)), h.lerp(k, .72), k, k + V((0, 0.012, -0.09))], [0.140, 0.145, 0.118, 0.100, 0.100], n=9, up=(0, 1, 0)), HIDE, B.w_leg, mirror=True, name="legs", angle=60,
          shade=0.42)
    b.add(loft([(0.130, 0.106, -0.075, 0.130), (0.190, 0.108, -0.090, 0.135), (0.395, 0.126, -0.146, 0.110)], n=9, p=2.6, sub=0).move(f.x * 0.99, 0, 0), PLATE, "LeftLowerLeg", mirror=True, name="legs",
          grad=("z", -.1, .1), angle=40, shade=0.5)
    b.add(ring_plate(f.x * .99, 0.0, 0.340, 0.385, 0.146, 0.166, -90, 90, n=5, m=1, thick=0.022, border=0, back=False), TRIM, "LeftLowerLeg", mirror=True, name="legs", angle=30)
    # knee cop with a spike
    b.add(dome_plate((k.x, -0.052, 0.440), (0.098, 0.100, 0.105), 0, 80, 0, 360, nu=6, nv=2, thick=0.018, border=0, back=False, axis=(0, -1, 0.2)), {"": TRIM}, {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=30,
          shade=0.6)
    b.add(sweep([(k.x, -0.140, 0.458), (k.x, -0.215, 0.482), (k.x, -0.262, 0.525)], [0.030, 0.021, 0.001], n=4, up=(1, 0, 0)), "horn", {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=40, shade=0.6)
    rings = []
    for y, hw, t in ((0.145, 0.070, 0.150), (0.030, 0.092, 0.205), (-0.110, 0.100, 0.150), (-0.215, 0.104, 0.115), (-0.290, 0.072, 0.070)):
        rings.append([V((f.x + x * hw, y, z * t)) for x, z in ((-1.04, 0), (-1.0, 0.50), (-0.62, 1), (0.62, 1), (1.0, 0.50), (1.04, 0))])
    b.add(kit.stitch(rings).outward(), PLATE, B.w_foot, mirror=True, name="boot", angle=40, shade=0.50, grad=("z", -0.12, 0.08))
    b.add(ring_plate(f.x, -0.060, 0.030, 0.105, 0.108, 0.232, -62, 62, n=5, m=1, thick=0.016, border=0, back=False, p=2.8), TRIM, "LeftToes", mirror=True, name="boot", angle=35, shade=0.45)
    for i, x in enumerate((-0.055, 0.0, 0.055)):  # iron claws
        b.add(sweep([(f.x + x, -0.262, 0.044), (f.x + x * 1.15, -0.336, 0.014)], [0.028, 0.002], n=5, up=(1, 0, 0)), "bone", "LeftToes", mirror=True, name="boot", angle=40, shade=0.5)


def arms(b, B):
    e, w, s = V(B["LeftLowerArm"]), V(B["LeftHand"]), V(B["LeftUpperArm"])
    b.add(sweep([(s.x - 0.05, 0, s.z), (s.x + 0.02, 0, s.z), (s.x + 0.13, 0.004, s.z), (e.x - 0.03, 0.010, s.z), (e.x + 0.03, 0.010, s.z), (e.x + 0.085, 0, s.z)], [0.112, 0.130, 0.124, 0.100, 0.101, 0.096], n=8, up=(0, 0, 1)), HIDE, B.w_arm,
          mirror=True, name="arms", angle=60, shade=0.46)
    b.add(sweep([(e.x + 0.060, 0, e.z), (e.x + 0.070, 0, e.z), (w.x - 0.060, 0, e.z), (w.x + 0.004, 0, e.z)], [0.100, 0.124, 0.106, 0.112], n=9, up=(0, 0, 1)), PLATE, "LeftLowerArm", mirror=True, name="arms", angle=30, shade=0.50)
    for x, r in ((e.x + 0.070, 0.124),):
        b.add(lathe([(r - 0.004, -0.006), (r + 0.014, 0.012), (r - 0.004, 0.030)], 8, closed=True).rot("Y", 90).move(x - 0.010, 0, e.z), TRIM, "LeftLowerArm", mirror=True, name="arms", angle=30)
    for i in range(2):  # spikes along the outside of the bracer
        x = e.x + 0.125 + 0.070 * i
        b.add(sweep([(x, 0, e.z + 0.100), (x - 0.010, 0, e.z + 0.150), (x - 0.034, 0, e.z + 0.195)], [0.028, 0.019, 0.001], n=4, up=(0, 1, 0)), "horn", "LeftLowerArm", mirror=True, name="arms", angle=40, shade=0.6)
    fist(b, w)
    b.add(box(0.150, 0.185, 0.050, 0.0, taper=(0.75, 0.8)).move(w.x + 0.090, 0, e.z + 0.055), {"": PLATE, "edge": TRIM}, "LeftHand", mirror=True, name="hand", angle=25, shade=0.5)


def smoulder(g):
    """Lets the torn hem (the border cells) glow like burnt paper on both sides."""
    g.tag = ["trim" if t == "back" and g.tag[i - 1] == "trim" else t for i, t in enumerate(g.tag)]
    return g


def fist(b, w):
    """Closed fist round the grip axis: palm block, four square fingers, thumb."""
    k = 1.95
    o = V((w.x, 0, w.z))
    b.add(sweep([o + V((x * k, 0, 0)) for x in (-0.020, 0.030, 0.090)], [(0.030 * k, 0.026 * k), (0.047 * k, 0.029 * k), (0.047 * k, 0.022 * k)], sec=kit.section(8, 2.8), up=(0, 0, 1)), HIDE, "LeftHand", mirror=True, name="hand", angle=50,
          shade=0.42)
    for i in range(4):
        y = (-0.0365 + 0.0245 * i) * k
        L = (0.94, 1.0, 0.98, 0.88)[i]
        pts = [o + V((x * k * L, y, z * k)) for x, z in ((0.082, 0.004), (0.122, -0.006), (0.124, -0.056), (0.088, -0.070))]
        b.add(sweep(pts, [(0.0118 * k, 0.017 * k)] * 3 + [(0.010 * k, 0.012 * k)], sec=kit.SQUARE, up=(0, 0, 1)), HIDE, "LeftHand", mirror=True, name="hand", angle=30, shade=0.48 - 0.03 * (i % 2))
    b.add(sweep([o + V((x * k, y * k, z * k)) for x, y, z in ((0.020, -0.034, -0.006), (0.062, -0.062, -0.030), (0.104, -0.044, -0.066))], [0.018 * k, 0.019 * k, 0.012 * k], n=5, up=(0, 0, 1)), HIDE, "LeftHand", mirror=True, name="hand", angle=50,
          shade=0.46)


def pauldrons(b, B):
    s = B["LeftUpperArm"]
    pw = {"LeftUpperArm": 0.55, "LeftShoulder": 0.45}
    c = V((s.x + 0.035, 0.0, s.z - 0.020))
    ax = (0.55, 0, 1)
    b.add(dome_plate(c, (0.215, 0.225, 0.205), 52, 98, -100, 100, nu=6, nv=1, thick=0.022, back=False, axis=ax, up=(1, 0, -0.55), border=0), {"": PLATE}, pw, mirror=True, name="pauldron", angle=32, shade=0.42)
    b.add(dome_plate(c, (0.238, 0.250, 0.225), 0, 66, 0, 360, nu=9, nv=3, bv=0.12, border="b", thick=0.026, axis=ax, up=(1, 0, -0.55)), {"": PLATE, "trim": TRIM, "side": TRIM}, pw, mirror=True, name="pauldron", angle=32, shade=0.56)
    n = V(ax).normalized()
    f = V((0, 1, 0))
    r = n.cross(f)
    for ang, L in ((-38, 0.150), (0, 0.210), (38, 0.150)):  # a cock's comb of three horn spikes
        a = math.radians(ang)
        d = (n * C(a) + f * S(a)).normalized()
        p = c + V((d.x * 0.215, d.y * 0.240, d.z * 0.215))
        b.add(lathe([(0.058, -0.012), (0.046, 0.022)], 6).xf(kit.frame(p, d, r)), TRIM, pw, mirror=True, name="pauldron", angle=30)
        b.add(sweep([p, p + d * L * 0.55 + V((0.012, 0, 0.0)), p + d * L + V((-0.030, 0, 0.022))], [0.042, 0.028, 0.001], n=5, up=(0, 1, 0)), "horn", pw, mirror=True, name="pauldron", angle=45, shade=0.55, grad=("z", -0.12, 0.15))


def head(b, B):
    H = V(B["Head"])

    def put(g, c, **k):
        b.add(g.move(*H), c, "Head", name=k.pop("name", "head"), **k)
    # skull and heavy lower jaw with tusks
    dome = loft([(-0.030, 0.090, -0.150, 0.070, 2.4), (0.060, 0.132, -0.165, 0.115, 2.6), (0.150, 0.138, -0.145, 0.125, 2.5), (0.235, 0.105, -0.085, 0.095, 2.2), (0.262, 0.045, -0.03, 0.04, 2.0)], n=10)
    dome.tag = ["cap" if min(dome.v[i].z for i in q) > 0.14 else "" for q in dome.f]
    put(dome, {"": HIDE, "cap": PLATE}, angle=45, shade={"": 0.42, "cap": 0.40})
    for a in (-82, -42, 42, 82):
        t = math.radians(a)
        o = V((0.150 * S(t), -0.172 * C(t), 0.236))
        put(sweep([o, o + V((0.030 * S(t), -0.030 * C(t), 0.085))], [(0.030, 0.012), (0.001, 0.001)], sec=kit.DIAMOND, up=(S(t), -C(t), 0)), TRIM, angle=20, shade=0.58)
    put(loft([(-0.105, 0.070, -0.205, -0.020, 2.6), (-0.080, 0.118, -0.238, 0.030, 2.8), (-0.030, 0.135, -0.235, 0.060, 2.8), (0.000, 0.126, -0.222, 0.060, 2.8)], n=10), HIDE, angle=40, shade=0.50, grad=("z", -0.12, 0.06))
    for s in (1, -1):
        put(sweep([(s * 0.088, -0.205, -0.020), (s * 0.122, -0.245, 0.030), (s * 0.120, -0.250, 0.092), (s * 0.104, -0.236, 0.135)], [0.026, 0.024, 0.016, 0.001], n=5, up=(0, 1, 0)), "bone", angle=50, shade=0.58, grad=("z", -.12, .1))
    # iron mask: a visor like an oven front, fire in the eye slits and breathing slots
    def visor(u, v):
        a = lerp(-1.18, 1.18, u)
        z = lerp(0.215, 0.012, v)
        r = 1 + 0.07 * S(v * math.pi)
        return V((0.152 * r * S(a) / S(1.18) * 0.96, 0.040 - 0.235 * r * C(a) ** 0.8 - 0.020 * v, z - 0.034 * (1 - abs(u - .5) * 2) * (v > .9)))
    mask = b.add(patch(visor, 8, 4, 0.020, 1, bw=0.05, bv=0.10, back=False, away=(0, 0.02, 0.1)).move(*H), {"": PLATE, "trim": TRIM, "side": TRIM}, "Head", name="mask", angle=30, shade=0.54, grad=("z", -0.08, 0.10))
    o = tuple(H + V((0, -1.2, 0)))
    for s in (1, -1):
        b.decal([mask], [(s * 0.024, 0.112), (s * 0.044, 0.146), (s * 0.108, 0.176), (s * 0.114, 0.152), (s * 0.076, 0.118)], "e_yellow", origin=o, eps=0.006, shade=0.52)
        for x, z0 in ((0.030, 0.036), (0.062, 0.044)):
            b.decal([mask], [(s * (x - 0.009), z0), (s * (x + 0.009), z0 + 0.002), (s * (x + 0.009), 0.092), (s * (x - 0.009), 0.092)], HOT, origin=o, eps=0.006, shade=0.55, faces=[(0, 1, 2, 3)])
    put(prism([(-0.018, 0.0), (0.018, 0.0), (0.030, 0.160), (0.0, 0.215), (-0.030, 0.160)], 0.036, 0.010).rot("X", -5).move(0, -0.222, 0.055), TRIM, angle=20, shade=0.5)
    # brow crown band
    put(ring_plate(0, 0.0, 0.196, 0.246, 0.150, 0.180, -105, 105, n=8, m=1, thick=0.020, border=0, p=2.4), TRIM, angle=30, shade=0.52)
    # horns: sweep out, then up and forward; the right one is broken and capped
    for s in (1, -1):
        pts = [V((s * 0.105, 0.010, 0.185)), V((s * 0.215, 0.030, 0.222)), V((s * 0.325, 0.020, 0.300)), V((s * 0.372, -0.030, 0.420)), V((s * 0.345, -0.100, 0.540)), V((s * 0.290, -0.160, 0.620))]
        rad = [0.066, 0.062, 0.052, 0.040, 0.023, 0.001]
        if s < 0:
            pts, rad = pts[:4], rad[:4]
            pts[3] = pts[2].lerp(pts[3], 0.70)
        put(sweep(pts, rad, n=8, up=(0, 1, 0)), "horn", name="horn", angle=60, shade=0.46, grad=("z", -0.14, 0.22))
        for i, t in ((1, 0.0),):  # growth rings
            d = (pts[i + 1] - pts[i - 1]).normalized()
            put(lathe([(rad[i] - 0.002, -0.014), (rad[i] + 0.010, 0.0), (rad[i] - 0.002, 0.014)], 8, closed=True).xf(kit.frame(pts[i], d, (0, 1, 0))), TRIM if i == 1 else "bone", name="horn", angle=30, shade=0.52)
        if s < 0:
            d = (pts[3] - pts[2]).normalized()
            put(lathe([(0.044, -0.030), (0.056, -0.022), (0.052, 0.026), (0.030, 0.044), (0.001, 0.048)], 8).xf(kit.frame(pts[3], d, (0, 1, 0))), TRIM, name="horn", angle=30, shade=0.55)
    for s in (1, -1):  # torn ears
        put(sweep([(s * 0.125, 0.020, 0.115), (s * 0.200, 0.045, 0.100), (s * 0.262, 0.075, 0.062)], [(0.030, 0.016), (0.036, 0.013), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, -1, 0.3)), HIDE, angle=30, shade=0.50)


def mantle(b, B):
    """Two rows of pelt tufts, chimney stacks behind them and a burnt cloak underneath."""
    def tuft(p, d, L, w, up, col, wt, sh):
        d, up = V(d).normalized(), V(up)
        q = p + d * L * 0.5 + up * 0.020
        b.add(sweep([p, q, p + d * L], [(w * 0.75, w * 0.40), (w, w * 0.34), (0.002, 0.002)], sec=kit.DIAMOND, up=up), col, wt, name="fur", angle=30, shade=sh, grad=("z", -0.14, 0.12))
    for row, (n, rx, ry, z, L, w) in enumerate(((12, 0.340, 0.275, 1.350, 0.250, 0.092), (8, 0.225, 0.195, 1.425, 0.200, 0.082))):
        for i in range(n):
            a = math.radians(lerp(-148, 148, i / (n - 1))) + math.pi   # open at the throat
            j = 1 + 0.16 * S(i * 2.4 + row * 1.7)
            o = V((S(a), -C(a), 0))
            p = V((rx * o.x, ry * o.y + 0.020, z - 0.030 * abs(o.x) * (1 - row) + 0.012 * S(i * 1.9)))
            d = o * 0.85 + V((0, 0, -0.62 - 0.10 * row))
            tuft(p, d, L * j, w, o * 0.6 + V((0, 0, 1)), "fur_white" if (i + row) % 3 else "fur_grey", "Chest", 0.42 + 0.10 * row)
    # chimney stacks
    for s, h in ((1, 0.40), (-1, 0.30)):
        m = Matrix.Translation((s * 0.150, 0.225, 1.330)) @ Matrix.Rotation(math.radians(9 * s), 4, "Y") @ Matrix.Rotation(math.radians(-14), 4, "X")

        def put(g, c, **k):
            b.add(g.xf(m), c, "Chest", name="stack", **k)
        put(lathe([(0.062, -0.06), (0.056, h * 0.74), (0.078, h * 0.80), (0.080, h), (0.058, h), (0.052, h - 0.05)], 7), PLATE, angle=30, shade=0.50, grad=("z", -0.10, 0.10))
        put(lathe([(0.054, h - 0.050), (0.050, h - 0.036)], 7), HOT, angle=0, shade=0.55, ao=0)
        for z in (h * 0.60,):
            put(lathe([(0.055, -0.012), (0.072, 0.0), (0.055, 0.012)], 7, closed=True).move(z=z), TRIM, angle=30, shade=0.45)

    def cloak(u, v):
        a = lerp(-1, 1, u)
        z = lerp(1.385, 0.420 + 0.130 * (int(round(u * 8)) % 2) + 0.05 * S(u * 7), v)
        return (-a * lerp(0.31, 0.40, v ** .7), 0.262 + 0.078 * smooth(0, .4, v) + 0.055 * v - 0.085 * a * a + 0.016 * C(a * 9) * v, z)
    b.add(smoulder(patch(cloak, 8, 4, 0.018, "b", bw=1 / 8, bv=0.045, out=(0, 1, 0))), {"": "cloth_purple", "back": "cloth_purple", "trim": HOT}, B.w_cloth(), name="cloak", angle=65, grad=("z", -0.22, 0.10), shade={"": .22, "back": .10, "trim": .50})


def cleaver(b, M):
    """Cleaver cut from a town gate: notched slab, riveted straps, white-hot edge."""
    def put(g, c, **k):
        b.add(g.xf(M), c, "WeaponRight", name="weapon", **k)
    put(lathe([(0.030, -0.40), (0.032, 0.0), (0.030, 0.34)], 7), "wood_dark", angle=50, shade=0.4)
    for z in (-0.17, 0.05):
        put(lathe([(0.031, 0), (0.040, 0.016), (0.040, 0.084), (0.031, 0.100)], 7).move(z=z), "darkleather", angle=30, shade=0.45)
    put(lathe([(0.024, -0.46), (0.052, -0.435), (0.056, -0.400), (0.034, -0.375)], 7), TRIM, angle=25)
    # blade outline: x is front (-) to back (+)
    poly = [(-0.060, 0.290), (-0.175, 0.350), (-0.255, 0.500), (-0.285, 0.760), (-0.270, 1.010), (-0.205, 1.130), (0.020, 1.070), (0.095, 1.100), (0.105, 0.900), (0.062, 0.850), (0.100, 0.800), (0.105, 0.480), (0.070, 0.300)]
    put(prism(poly, 0.052, 0.014).rot("Z", 90), {"": PLATE, "back": PLATE, "edge": "steel", "side": PLATE}, angle=20, shade={"": 0.50, "edge": 0.62}, grad=("z", -0.10, 0.10))
    edge = [(-0.160, 0.336), (-0.245, 0.500), (-0.272, 0.760), (-0.258, 1.010), (-0.196, 1.128), (-0.262, 1.050), (-0.318, 0.900), (-0.330, 0.760), (-0.300, 0.520), (-0.222, 0.360)]
    n = 5
    pts, fc = [], []
    inn, out = edge[:5], [edge[9], edge[8], edge[7], edge[6], edge[5]]
    for (x0, z0), (x1, z1) in zip(inn, out):
        pts += [V((x0, -0.027, z0)), V((x0, 0.027, z0)), V((x1, 0, z1))]
    for i in range(n - 1):
        a, c = 3 * i, 3 * i + 3
        fc += [(a, a + 2, c + 2, c), (a + 2, a + 1, c + 1, c + 2), (a + 1, a, c, c + 1)]
    fc += [(0, 1, 2), (3 * n - 3, 3 * n - 1, 3 * n - 2)]
    put(kit.Geo(pts, fc).outward().rot("Z", 90), HOT, angle=20, shade=0.62, ao=0)
    for z, w in ((0.400, 0.30), (0.660, 0.36)):  # gate straps
        put(box(w, 0.074, 0.056, 0.0).rot("Z", 90).move(0, -(0.088 if z < .5 else 0.075), z), TRIM, angle=20, shade=0.50)
        for y in (-0.185, 0.045):
            put(hull([(sx * 0.047, y + dy, z + dz) for sx in (1, -1) for dy, dz in ((0.018, 0), (-0.018, 0), (0, 0.018), (0, -0.018))]), "steel", angle=0, shade=0.65)
    for y in (-0.12, 0.0):  # murder holes, still glowing
        put(hull([(sx * 0.029, y - 0.03 + dy, 0.880 + dz) for sx in (1, -1) for dy, dz in ((-0.018, -0.052), (0.018, -0.052), (0.018, 0.034), (0, 0.056), (-0.018, 0.034))]), HOT, angle=0, shade=0.45, ao=0)


def clips():
    m = K.mix
    I = m(K.STAND, Wp=(-0.52, -0.26, 0.80), Wu=(-0.30, -0.62, -0.66), Wf=(-0.10, -0.60, 0.62), Rd=0.02, Ld=-0.26, Lon=0.0, Re=(-1.0, 0.55, 0.1), Le=(1.0, 0.55, 0.0), hips=(0, 0, -0.055), hipsR=(4, -10, 0), spine=(8, 2, 0), chest=(9, 2, 0),
          neck=(-4, 0, 0), head=(-10, 8, 0), fL=(0.09, -0.12, 0), fR=(-0.09, 0.12, 0), fLr=(0, 14, 0), fRr=(0, -28, 0), Lp=(0.58, -0.22, 0.80), Lu=(-0.35, -0.85, 0.25), Lf=(-0.30, -0.25, -0.9))

    def breath(t, a, p):
        add3(p, "chest", (-2.2 * S(a - 0.7), 0, 0))
        add3(p, "head", (3 * S(a - 1.2), 7 * S(a - 0.3), 2 * S(a)))
        add3(p, "Wu", (0.03 * S(a), 0.03 * S(a - 0.8), 0))
    carry = dict(Wp=(-0.44, -0.10, 0.96), Wu=(-0.42, 0.72, 0.36), Wf=(-0.5, -0.8, 0.2), Ld=-0.26)

    def stomp(t, a, p):
        b = C(2 * a - 1.0)
        add3(p, "head", (3 * b, 0, 0))
    run = K.run(I, carry, 2.4, dur=0.80, stance=0.36, land=-0.34, leg=0.62, lean=17, twist=13, bounce=0.045, low=-0.085, narrow=0.02, swing="L", swing_amp=0.95, roll=5, lift=1.0, tip=30, head_up=20, extra=stomp, wind=8)
    # Attack1: hauls the cleaver back over the shoulder, then a wide diagonal chop
    chop = Clip("Attack1", 1.25, [
        (0.0, I),
        (0.09, dict(hips=(-0.02, 0.02, -0.06), chest=(6, -6, 1), Wp=(-0.60, -0.24, 0.98), Wu=(-0.62, -0.20, -0.30), Wf=(-0.55, -0.70, 0.30))),  # lifts the blade clear of the ground first
        (0.22, dict(hips=(-0.04, 0.06, -0.10), hipsR=(2, -26, 0), spine=(2, -14, 0), chest=(2, -18, 4), head=(-4, 40, 0), Wp=(-0.56, 0.06, 1.12), Wu=(-0.60, 0.70, 0.25), Wf=(-0.8, -0.6, 0), Lp=(0.50, -0.46, 1.02), Lf=(-0.4, -0.7, 0.3))),
        (0.46, dict(hips=(-0.05, 0.10, -0.05), hipsR=(-8, -34, 0), spine=(-8, -18, 0), chest=(-10, -22, 6), head=(6, 52, 0), Wp=(-0.44, 0.02, 1.52), Wu=(-0.45, 0.80, 0.40), Wf=(-0.4, -0.5, 0.8), Lon=0.0, Lp=(0.44, -0.50, 1.16),
                    fL=(0.10, -0.20, 0.09), fLr=(-10, 14, 0))),
        (0.54, dict(hips=(-0.05, 0.11, -0.045), chest=(-11, -23, 6), Wp=(-0.43, 0.04, 1.54), fL=(0.10, -0.21, 0.10))),
        (0.64, dict(hips=(0.02, -0.12, -0.13), hipsR=(12, 4, 0), spine=(12, 6, 0), chest=(12, 8, 0), head=(-12, -6, 0), Wp=(-0.16, -0.56, 1.22), Wu=(-0.35, -0.88, 0.42), Wf=(0.45, -0.6, -0.65), fL=(0.10, -0.42, 0.0), fLr=(0, 12, 0),
                    Lp=(0.62, -0.10, 0.90))),
        (0.71, dict(hips=(0.05, -0.16, -0.19), hipsR=(16, 24, 0), spine=(14, 14, 0), chest=(14, 18, -4), head=(-18, -34, 0), Wp=(0.10, -0.60, 0.70), Wu=(0.62, -0.74, -0.25), Wf=(0.75, 0.45, -0.45), Lp=(0.66, 0.16, 0.92), fRr=(22, -20, 0))),
        (0.80, dict(hips=(0.06, -0.15, -0.18), hipsR=(14, 32, 0), chest=(12, 24, -4), head=(-16, -44, 0), Wp=(0.22, -0.50, 0.72), Wu=(0.94, -0.28, -0.20), Wf=(0.25, 0.9, -0.3), Lp=(0.66, 0.24, 0.94))),
        (0.92, dict(hips=(0.05, -0.13, -0.16), Wp=(0.22, -0.48, 0.74), Wu=(0.95, -0.22, -0.18), fL=(0.10, -0.40, 0.0))),
        (1.25, I),
    ], lag={"head": 0.02})
    # Attack2: rears up, both hands, buries the blade in the ground
    slam = Clip("Attack2", 1.60, [
        (0.0, I),
        (0.26, dict(hips=(0, 0.02, -0.16), hipsR=(10, 0, 0), spine=(12, 0, 0), chest=(12, 0, 0), head=(-14, 0, 0), Wp=(-0.18, -0.48, 0.86), Wu=(-0.30, -0.35, 0.85), Wf=(0, -0.95, -0.2), Rd=0.06, Ld=-0.24, Lon=1.0)),
        (0.62, dict(hips=(0, 0.10, 0.03), hipsR=(-12, 0, 0), spine=(-14, 0, 0), chest=(-16, 0, 0), head=(20, 0, 0), Wp=(-0.04, -0.20, 1.72), Wu=(0.0, 0.66, 0.72), Wf=(0, -0.75, 0.65), Lon=1.0, fL=(0.10, -0.22, 0.14), fLr=(-14, 12, 0),
                    toeR=(0, 0, 0))),
        (0.74, dict(hips=(0, 0.11, 0.035), Wp=(-0.03, -0.18, 1.75), chest=(-17, 0, 0), Lon=1.0, fL=(0.10, -0.23, 0.15))),
        (0.84, dict(hips=(0, -0.12, -0.10), hipsR=(14, 0, 0), spine=(14, 0, 0), chest=(14, 0, 0), head=(-12, 0, 0), Wp=(0.0, -0.66, 1.36), Wu=(0.0, -0.76, 0.62), Wf=(0, -0.65, -0.75), Lon=1.0, fL=(0.10, -0.44, 0.0), fLr=(0, 10, 0))),
        (0.90, dict(hips=(0, -0.18, -0.26), hipsR=(28, 0, 0), spine=(20, 0, 0), chest=(18, 0, 0), head=(-36, 0, 0), Wp=(0.0, -0.76, 0.52), Wu=(0.0, -0.94, -0.28), Wf=(0, 0.28, -0.95), Ww=1.0, Lon=1.0, fRr=(26, -20, 0))),
        (0.98, dict(hips=(0, -0.18, -0.28), Wp=(0.0, -0.76, 0.55), chest=(20, 0, 0), Ww=1.0, Lon=1.0)),
        (1.20, dict(hips=(0, -0.17, -0.25), hipsR=(26, 0, 0), spine=(18, 0, 0), chest=(16, 0, 0), head=(-30, 0, 0), Wp=(0.0, -0.75, 0.53), Wu=(0.0, -0.94, -0.27), Ww=1.0, Lon=1.0, fL=(0.10, -0.44, 0.0))),
        (1.60, m(I, Ww=0.0)),
    ], lag={"head": 0.02})
    hit = Clip("Hit", 0.45, [
        (0.0, I),
        (0.08, dict(hips=(0.02, 0.07, -0.06), hipsR=(-2, 4, 0), spine=(-4, 6, 0), chest=(-8, 12, 4), head=(12, -12, 8), Wp=(-0.54, -0.20, 0.86), Lp=(0.62, -0.30, 0.96))),
        (0.19, dict(hips=(0.01, 0.07, -0.09), hipsR=(8, 0, 0), spine=(10, 4, 0), chest=(14, 5, 2), head=(-16, -2, 2), Lp=(0.58, -0.26, 0.78))),
        (0.45, I),
    ], lag={"head": 0.025})
    # Death: drops to the knees, the cleaver falls, then he topples onto his face
    gone = dict(Wp=(-0.86, -0.66, 0.10), Wu=(-0.45, -0.89, 0.02), Wf=(0.89, -0.45, 0.05), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.66, -0.86, 0.10), Ru=(0.6, -0.5, 0.2), Rf=(-0.35, -0.9, -0.05), Re=(-1, 0.1, 0.5), Lon=0.0, Lw=1.0, Lp=(0.64, -0.74, 0.10),
                Lu=(-0.6, -0.5, 0.2), Lf=(0.4, -0.9, -0.05), Le=(1, 0.1, 0.5))
    kneel = dict(Wp=(-0.70, -0.34, 0.50), Wu=(-0.30, -0.90, -0.22), Ww=0.8, Ron=0.5, Rp=(-0.50, -0.22, 0.72), Ru=(0, -0.8, 0.4), Rf=(-0.2, -0.3, -0.9), Rw=0.0, Lp=(0.26, -0.40, 0.92), Lf=(-0.9, -0.2, 0.1), Lu=(0, -0.3, 0.9))
    death = K.death_forward(I, kneel, gone, dur=1.8, rise=0.26)
    hips = death.tracks["hips"]
    hips.__init__([(t, (v[0], v[1], v[2] + (0.10 if 0.3 < t < 0.7 else 0))) for t, v in hips.keys], False, 1.8)  # broad tassets need room when he kneels
    return [K.idle(I, dur=3.2, sway=1.3, amp=1.5, extra=breath), run, chop, slam, hit, death]
