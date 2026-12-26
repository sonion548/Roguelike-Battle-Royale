"""Stalker: a lean ridge hunter. Bone mask with four ember eyes, a crest of quills and a hooked tail blade."""
import math

from beast import *  # noqa: F401,F403
from kit import Builder, ball, hull, lathe, loft, patch, prism, sweep

CELL = (2.3, 1.75)
SHADING = dict(ao=0.45, up=0.12)
SPINE = [V((0, -0.62, 0.900)), V((0, -0.44, 0.835)), V((0, -0.22, 0.800)), V((0, 0.06, 0.800)), V((0, 0.32, 0.790)), V((0, 0.52, 0.770)), V((0, 0.62, 0.745))]
HIDE = "cloth_purple"


def build():
    b = Builder("stalker")
    legs = {}
    bones = {
        "Root": ((0, 0, 0), (0, 0.2, 0), None),
        "Hips": ((0, 0.44, 0.78), (0, 0.20, 0.80), "Root"),
        "Spine": ((0, 0.20, 0.80), (0, -0.08, 0.80), "Hips"),
        "Chest": ((0, -0.08, 0.80), (0, -0.42, 0.83), "Spine"),
        "Neck": ((0, -0.42, 0.84), (0, -0.64, 0.92), "Chest"),
        "Head": ((0, -0.64, 0.92), (0, -0.90, 0.90), "Neck"),
        "Jaw": ((0, -0.70, 0.865), (0, -0.95, 0.80), "Head"),
        "Tail1": ((0, 0.60, 0.76), (0, 0.86, 0.80), "Hips"), "Tail2": ((0, 0.86, 0.80), (0, 1.10, 0.90), "Tail1"), "Tail3": ((0, 1.10, 0.90), (0, 1.28, 1.08), "Tail2"),
        "Quills": ((0, -0.30, 0.95), (0, -0.10, 1.10), "Chest"),
    }
    for s, x in (("Left", 1), ("Right", -1)):
        bones[s + "UpperArm"] = ((x * 0.140, -0.32, 0.74), (x * 0.175, -0.20, 0.46), "Chest")
        bones[s + "LowerArm"] = ((x * 0.175, -0.20, 0.46), (x * 0.175, -0.31, 0.14), s + "UpperArm")
        bones[s + "Hand"] = ((x * 0.175, -0.31, 0.14), (x * 0.175, -0.43, 0.03), s + "LowerArm")
        bones[s + "UpperLeg"] = ((x * 0.120, 0.46, 0.74), (x * 0.170, 0.33, 0.45), "Hips")
        bones[s + "LowerLeg"] = ((x * 0.170, 0.33, 0.45), (x * 0.170, 0.60, 0.24), s + "UpperLeg")
        bones[s + "Foot"] = ((x * 0.170, 0.60, 0.24), (x * 0.170, 0.47, 0.03), s + "LowerLeg")
        legs["f" + s[0]] = (s + "Hand", s + "UpperArm", s + "LowerArm", (0, 1, 0), (x * 0.175, -0.40, 0.0))
        legs["h" + s[0]] = (s + "Foot", s + "UpperLeg", s + "LowerLeg", (0, -1, 0), (x * 0.170, 0.45, 0.0))
    wb = along_y([("Neck", -0.60), ("Chest", -0.34), ("Spine", 0.02), ("Hips", 0.34)])
    # ---- body: deep chest, wasp waist, high hips ---------------------------
    pts = [V((0, -0.60, 0.905)), V((0, -0.46, 0.840)), V((0, -0.30, 0.775)), V((0, -0.12, 0.765)), V((0, 0.08, 0.790)), V((0, 0.26, 0.805)), V((0, 0.44, 0.775)), V((0, 0.60, 0.760)), V((0, 0.66, 0.760))]
    rad = [(0.080, 0.090), (0.108, 0.120), (0.150, 0.190), (0.146, 0.180), (0.108, 0.128), (0.104, 0.115), (0.132, 0.145), (0.074, 0.082), (0.040, 0.045)]
    b.add(sweep(pts, rad, sec=kit.section(12, 2.2), up=(0, 0, 1)), HIDE, wb, name="body", angle=55, shade=0.40, grad=("z", -0.24, 0.14))
    # paler belly plates
    for i, y in enumerate((-0.33, -0.21, -0.09, 0.03, 0.14)):
        r = (0.120, 0.128, 0.122, 0.098, 0.084)[i]
        z = (0.600, 0.585, 0.600, 0.655, 0.690)[i]
        b.add(patch(lambda u, v, y=y, r=r, z=z: (r * S(lerp(-1.05, 1.05, u)), y + lerp(-0.075, 0.075, v), z + r * 0.75 * (1 - C(lerp(-1.05, 1.05, u))) - 0.010 + 0.020 * v), 4, 1, 0.016, 0, away=(0, y, 0.85)),
              "hair_white", wb, name="body", angle=40, shade=0.30)
    # overlapping hide scutes down the back
    top = [(-0.46, 0.950), (-0.30, 0.958), (-0.14, 0.940), (0.02, 0.922), (0.16, 0.915), (0.30, 0.918), (0.44, 0.915), (0.57, 0.845)]
    for i, (y, z) in enumerate(top):
        hw = (0.085, 0.125, 0.130, 0.108, 0.098, 0.104, 0.108, 0.070)[i]

        def scute(u, v, y=y, z=z, hw=hw):
            a = 2 * u - 1
            pt = 0.060 * (1 - abs(a)) * smooth(0.4, 1, v)
            return (a * hw, y - 0.06 + 0.150 * v + pt - 0.03 * a * a, z + 0.012 + 0.012 * v - 0.085 * abs(a) ** 2.2 - (0.05 if i == 7 else 0) * v)
        b.add(patch(scute, 4, 3, 0.016, "b", bv=0.22, out=(0, 0, 1)), {"": "cloth_navy", "trim": "slime_purple", "side": "cloth_navy"}, wb, name="scute", angle=35, shade={"": 0.42, "trim": 0.42})
    # glowing gashes along the ribs
    for i, (y, z, L) in enumerate(((-0.31, 0.80, 0.15), (-0.21, 0.80, 0.17), (-0.11, 0.80, 0.14))):
        for s in (1, -1):
            line = [V((s * (0.142 + 0.014 * S(math.pi * t)), y + 0.055 * t, z + L * (0.45 - t))) for t in (0, .33, .66, 1)]
            b.add(sweep(line, [(0.003, 0.010), (0.013, 0.014), (0.012, 0.014), (0.002, 0.008)], sec=kit.DIAMOND, up=(s, 0, 0)), "e_ember", wb, name="gash", angle=20, shade=0.55, ao=0)
    neck_mane(b)
    head(b)
    quills(b)
    tail(b)
    limbs(b, bones)
    return b, Beast(bones, legs), clips()


def neck_mane(b):
    """Shaggy ruff: overlapping tufts round the neck and shoulders."""
    wn = along_y([("Neck", -0.58), ("Chest", -0.34)])
    for r, (y, z, rad, L, n) in enumerate(((-0.36, 0.830, 0.140, 0.27, 9), (-0.46, 0.865, 0.120, 0.24, 9), (-0.55, 0.890, 0.096, 0.18, 8))):
        for i in range(n):
            a = TAU * (i + 0.5 * r) / n
            c = C(a)
            p = V((rad * S(a) * 1.02, y, z + rad * 1.12 * c))
            d = V((0.42 * S(a), 0.95, 0.35 * c - 0.18))
            b.add(kit.sweep([p, p + d * L * 0.5 + V((0.02 * S(a), 0, 0.02 * c)), p + d * L], [(0.054, 0.024), (0.048, 0.022), (0.002, 0.002)], sec=kit.DIAMOND, up=(S(a), 0, c)), "cloth_navy" if (i + r) % 3 else HIDE, wn,
                  name="mane", angle=25, shade=0.40 + 0.10 * c)


def head(b):
    H = V((0, -0.64, 0.92))

    def put(g, c, bone="Head", **k):
        return b.add(g.move(*H), c, bone, name="head", **k)
    # skull under the mask
    put(sweep([(0, 0.05, 0.005), (0, -0.05, 0.015), (0, -0.16, -0.004), (0, -0.26, -0.024), (0, -0.33, -0.036)], [(0.070, 0.080), (0.086, 0.086), (0.070, 0.062), (0.050, 0.042), (0.036, 0.028)],
              sec=kit.section(10, 2.4), up=(0, 0, 1)), HIDE, angle=50, shade=0.32)
    # bone mask: one faceted hull from brow to nose
    q = [(0.0, 0.02, 0.118), (0.060, 0.03, 0.110), (0.108, -0.02, 0.078), (0.116, -0.07, 0.035), (0.088, -0.12, 0.000), (0.0, -0.06, 0.110), (0.050, -0.17, 0.060), (0.0, -0.18, 0.072), (0.062, -0.22, -0.008),
         (0.036, -0.32, 0.018), (0.0, -0.33, 0.026), (0.040, -0.35, -0.024), (0.018, -0.385, -0.018), (0.0, -0.39, -0.030)]
    put(hull([(s * x, y, z) for x, y, z in q for s in (1, -1)], 0.006), "bone", angle=22, shade=0.50, grad=("y", 0.14, -0.10))
    for s in (1, -1):
        # brow blades sweep back into horns
        put(sweep([(s * 0.050, -0.115, 0.090), (s * 0.094, -0.050, 0.108), (s * 0.150, 0.060, 0.130), (s * 0.200, 0.190, 0.200)], [(0.020, 0.014), (0.034, 0.020), (0.026, 0.018), (0.002, 0.002)],
                  sec=kit.DIAMOND, up=(0, 0, 1), sub=1), "bone", angle=25, shade=0.62, grad=("y", 0.10, -0.24))
        put(sweep([(s * 0.092, -0.020, 0.030), (s * 0.140, 0.050, 0.020), (s * 0.170, 0.140, 0.040)], [(0.024, 0.014), (0.020, 0.013), (0.002, 0.002)], sec=kit.DIAMOND, up=(0, 0, 1)), "bone", angle=25,
            shade=0.50)
        # four eyes: a big pair and a small pair, slanted
        for (x, y, z), L, h in (((0.082, -0.128, 0.050), 0.062, 0.021), ((0.066, -0.200, 0.026), 0.036, 0.013)):
            d = V((0.80, -0.45, 0.42)).normalized()
            m = kit.frame((s * x, y, z), (s * d.x, d.y, d.z), (s * 0.35, 1.0, 0.45))
            k = prism([(-L * .5, -h * 0.2), (-L * 0.1, -h * 0.62), (L * 0.5, 0.0), (0, h * 0.62)], 0.020, 0.004).rot("X", 90)
            put(prism([(-L * .72, -h * 0.35), (-L * 0.1, -h * 1.15), (L * 0.75, 0.0), (0, h * 1.15)], 0.018, 0.0).rot("X", 90).xf(m), "black", angle=0, shade=0.4, ao=0)
            put(k.move(z=0.008).xf(m), "e_ember", angle=0, shade=0.68, ao=0)
        put(prism([(-0.012, 0), (0.0, -0.010), (0.012, 0), (0.0, 0.010)], 0.010).move(0.018 * s, -0.372, -0.008), "black", angle=0)
        for i, (y, L) in enumerate(((-0.345, 0.062), (-0.300, 0.038), (-0.255, 0.050), (-0.210, 0.034), (-0.170, 0.030))):  # upper fangs
            x = lerp(0.028, 0.066, i / 4)
            put(sweep([(s * x, y, -0.022 + 0.004 * i), (s * (x + 0.004), y - 0.004, -0.022 + 0.004 * i - L)], [(0.011, 0.012), (0.0015, 0.0015)], n=4), "hair_white", angle=20, shade=0.62)
    # jaw
    J = "Jaw"
    put(sweep([(0, -0.04, -0.050), (0, -0.14, -0.070), (0, -0.24, -0.088), (0, -0.33, -0.092)], [(0.066, 0.026), (0.062, 0.024), (0.046, 0.020), (0.026, 0.014)], sec=kit.section(8, 3), up=(0, 0, 1)),
        "bone", J, angle=35, shade=0.40)
    put(sweep([(0, -0.08, -0.040), (0, -0.18, -0.052), (0, -0.28, -0.066)], [(0.034, 0.012), (0.034, 0.012), (0.018, 0.008)], n=6, up=(0, 0, 1)), "flesh", J, angle=60, shade=0.45)
    for s in (1, -1):
        for i, (y, L) in enumerate(((-0.322, 0.050), (-0.270, 0.030), (-0.215, 0.036), (-0.165, 0.024))):
            x = lerp(0.022, 0.054, i / 3)
            z = lerp(-0.080, -0.062, i / 3)
            put(sweep([(s * x, y, z), (s * (x + 0.003), y - 0.004, z + L)], [(0.009, 0.010), (0.0015, 0.0015)], n=4), "hair_white", J, angle=20, shade=0.62)


def quills(b):
    """Crest of back-swept spines, tips still hot."""
    import random
    q = random.Random(7)
    for i in range(9):
        t = i / 8
        y = lerp(-0.50, 0.42, t)
        z = {0: .97, 1: .965, 2: .955, 3: .945, 4: .93, 5: .92, 6: .915, 7: .915, 8: .905}[i]
        L = 0.20 + 0.20 * S(math.pi * (0.10 + 0.62 * (1 - t)))
        for s in ((1, -1) if i < 7 else (0,)):
            x = s * (0.034 + 0.010 * (i % 2))
            d = V((s * 0.30 + q.uniform(-.05, .05), 0.80, 0.75 - 0.25 * t)).normalized()
            p = V((x, y, z - 0.035))
            m, e = p + d * L * 0.55 + V((0, -0.012, 0.012)), p + d * L
            w = "Quills" if i < 5 else {"Spine": .6, "Hips": .4} if i < 7 else "Hips"
            b.add(sweep([p, p.lerp(m, .7), m], [(0.022, 0.018), (0.019, 0.014), (0.014, 0.010)], sec=kit.DIAMOND, up=(1, 0, 0)), "cloth_navy", w, name="quill", angle=20, shade=0.42 + 0.06 * (i % 2))
            b.add(sweep([m, e], [(0.014, 0.010), (0.001, 0.001)], sec=kit.DIAMOND, up=(1, 0, 0)), "e_fire", w, name="quill", angle=20, shade=0.40, ao=0)


def tail(b):
    p = [V((0, 0.58, 0.77)), V((0, 0.72, 0.775)), V((0, 0.86, 0.80)), V((0, 0.99, 0.845)), V((0, 1.10, 0.90)), V((0, 1.20, 0.985))]
    b.add(sweep(p, [(0.070, 0.076), (0.052, 0.055), (0.040, 0.042), (0.032, 0.034), (0.027, 0.028), (0.022, 0.022)], n=7, up=(0, 0, 1)), HIDE,
          limb([(0, 0.60, 0.76), (0, 0.86, 0.80), (0, 1.10, 0.90), (0, 1.28, 1.08)], ["Tail1", "Tail2", "Tail3"], 0.07), name="tail", angle=60, shade=0.42, grad=("z", -0.1, 0.1))
    for i in range(3):
        c = p[1].lerp(p[4], i / 2)
        b.add(lathe([(0.052 - 0.010 * i, -0.020), (0.058 - 0.010 * i, 0.0), (0.040 - 0.008 * i, 0.016)], 7).xf(kit.frame(c, p[4] - p[1])), "cloth_navy", ("Tail1", "Tail2", "Tail2")[i], name="tail", angle=30, shade=0.45)
    blade = [(0.95, 0.0), (1.0, 0.045), (0.0, 0.0)]
    pts = [V((0, 1.18, 0.965)), V((0, 1.235, 1.060)), V((0, 1.215, 1.165)), V((0, 1.115, 1.245))]
    b.add(sweep(pts, [(0.018, 0.024), (0.022, 0.062), (0.016, 0.046), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, 1, 0), sub=1), "bone", "Tail3", name="tail", angle=22, shade=0.55, grad=("z", -0.10, 0.14))
    b.add(sweep([V((0, 1.20, 1.0)), V((0, 1.275, 1.010)), V((0, 1.325, 1.055))], [(0.012, 0.020), (0.010, 0.016), (0.001, 0.001)], sec=kit.DIAMOND, up=(0, 0, 1)), "bone", "Tail3", name="tail", angle=22, shade=0.5)


def limbs(b, bones):
    J = lambda n: V(bones[n][0])
    def low(g, z):
        g.tag = ["low" if sum(g.v[i].z for i in q) / len(q) < z else "" for q in g.f]
        return g
    # fore legs
    s, e, w = J("LeftUpperArm"), J("LeftLowerArm"), J("LeftHand")
    wf = limb([s, e, w, (0.175, -0.40, 0.03)], ["LeftUpperArm", "LeftLowerArm", "LeftHand"], 0.06)
    b.add(low(sweep([s + V((-0.035, -0.02, 0.10)), s + V((0.004, 0, 0)), s.lerp(e, .5) + V((0.008, 0.0, 0)), e + V((0, 0.012, 0.0)), e.lerp(w, .4), e.lerp(w, .8), w + V((0, -0.01, -0.03))],
                [(0.056, 0.080), (0.074, 0.110), (0.058, 0.080), (0.040, 0.052), (0.040, 0.046), (0.030, 0.034), (0.034, 0.038)], n=8, up=(0, 1, 0)), 0.36), {"": HIDE, "low": "cloth_navy"}, wf, mirror=True, name="limb", angle=55, shade=0.42,
          grad=("z", -0.14, 0.14))
    b.add(patch(lambda u, v: s + V((0.098 + 0.020 * S(math.pi * v) - 0.050 * (2 * u - 1) ** 2, 0.02 + (2 * u - 1) * 0.095 * (1 - 0.55 * v), 0.12 - 0.27 * v)), 4, 4, 0.020, 1, bw=.12, bv=.1, out=(1, 0, 0)),
          {"": "bone", "trim": "horn", "side": "horn"}, "LeftUpperArm", mirror=True, name="limb", angle=30, shade={"": 0.48, "trim": .5, "side": .4})
    b.add(sweep([e + V((0.004, 0.030, 0.02)), e + V((0.010, 0.090, 0.045)), e + V((0.012, 0.150, 0.115))], [(0.020, 0.026), (0.015, 0.018), (0.001, 0.001)], sec=kit.DIAMOND, up=(1, 0, 0)), "bone", "LeftLowerArm",
          mirror=True, name="limb", angle=22, shade=0.55)
    b.add(loft([(0.0, 0.050, -0.105, 0.030), (0.030, 0.058, -0.110, 0.036), (0.065, 0.050, -0.075, 0.036), (0.110, 0.034, -0.036, 0.034)], n=10).move(w.x, w.y - 0.015, 0), "cloth_navy", "LeftHand", mirror=True, name="limb", angle=40,
          shade=0.45)
    for i, x in enumerate((-0.036, 0.0, 0.036)):
        b.add(sweep([(w.x + x, w.y - 0.095, 0.034), (w.x + x * 1.25, w.y - 0.150, 0.040), (w.x + x * 1.4, w.y - 0.205, 0.004)], [(0.017, 0.020), (0.014, 0.017), (0.001, 0.001)], n=5, up=(0, 0, 1)), "bone", "LeftHand",
              mirror=True, name="limb", angle=30, shade=0.58)
    # hind legs
    h, k, f = J("LeftUpperLeg"), J("LeftLowerLeg"), J("LeftFoot")
    t = V((0.170, 0.47, 0.03))
    wh = limb([h, k, f, t], ["LeftUpperLeg", "LeftLowerLeg", "LeftFoot"], 0.06)
    haunch = b.add(low(sweep([h + V((-0.045, 0.05, 0.08)), h + V((0.010, 0.0, -0.01)), h.lerp(k, .55) + V((0.014, 0.02, 0)), k + V((0, -0.006, 0.0)), k.lerp(f, .45) + V((0, 0.0, 0.0)), k.lerp(f, .85), f],
                [(0.060, 0.090), (0.082, 0.140), (0.066, 0.104), (0.046, 0.058), (0.042, 0.052), (0.028, 0.034), (0.026, 0.034)], n=8, up=(0, 1, 0)), 0.40), {"": HIDE, "low": "cloth_navy"}, wh, mirror=True, name="limb", angle=55, shade=0.42,
          grad=("z", -0.14, 0.14))
    b.add(sweep([f + V((0, 0.012, 0.030)), f + V((0, 0.0, -0.03)), f.lerp(t, .6), t + V((0, 0.015, 0.035))], [(0.026, 0.032), (0.028, 0.032), (0.028, 0.028), (0.036, 0.034)], n=7, up=(0, 1, 0)), "cloth_navy", "LeftFoot", mirror=True,
          name="limb", angle=55, shade=0.45)
    # war stripes over the haunch and shoulder
    for i, (y, z, L) in enumerate(((0.50, 0.80, 0.20), (0.43, 0.76, 0.22), (0.36, 0.70, 0.18))):
        b.strip([haunch], [(y - 0.45, z), (y - 0.45 - 0.045, z - L * .5), (y - 0.45 - 0.030, z - L)], [0.004, 0.018, 0.003], "cloth_navy", origin=(1.0, 0.45, 0.0), look=(-1, 0, 0), right=(0, 1, 0), eps=0.005,
                shade=0.45, mirror=True)
    b.add(loft([(0.0, 0.048, -0.090, 0.045), (0.030, 0.054, -0.094, 0.050), (0.070, 0.038, -0.050, 0.046)], n=9).move(t.x, t.y, 0), "cloth_navy", "LeftFoot", mirror=True, name="limb", angle=40, shade=0.45)
    for x in (-0.030, 0.006, 0.042):
        b.add(sweep([(t.x + x, t.y - 0.080, 0.032), (t.x + x * 1.2, t.y - 0.125, 0.036), (t.x + x * 1.4, t.y - 0.170, 0.004)], [(0.015, 0.018), (0.012, 0.015), (0.001, 0.001)], n=5, up=(0, 0, 1)), "bone", "LeftFoot",
              mirror=True, name="limb", angle=30, shade=0.58)
    b.add(sweep([f + V((0, 0.018, 0.0)), f + V((0, 0.085, 0.030)), f + V((0, 0.140, 0.095))], [(0.016, 0.020), (0.012, 0.014), (0.001, 0.001)], sec=kit.DIAMOND, up=(1, 0, 0)), "bone", "LeftFoot", mirror=True, name="limb", angle=22,
          shade=0.5)


def clips():
    LEGS = ("fL", "fR", "hL", "hR")
    I = {"Hips@": (0, 0.02, -0.055), "Hips": (0, 0, 0), "Spine": (2, 0, 0), "Chest": (6, 0, 0), "Neck": (6, 0, 0), "Head": (2, 0, 0), "Jaw": (4, 0, 0), "Tail1": (6, 0, 0), "Tail2": (0, 0, 0), "Tail3": (-8, 0, 0),
         "Quills": (0, 0, 0), "fL": (0.02, -0.05, 0), "fR": (-0.01, 0.07, 0), "hL": (0.02, 0.06, 0), "hR": (-0.01, -0.07, 0), **{k + "r": (0, 0, 0) for k in LEGS}}
    FIX = {k: (0, 0, 0) for k in ("fL", "fR", "hL", "hR", "fLr", "fRr", "hLr", "hRr")}

    def tail_wave(p, a, amp=1.0, up=0.0):
        for i, k in enumerate(("Tail1", "Tail2", "Tail3")):
            add3(p, k, (up + 3 * amp * S(2 * a - 0.8 * i), (9 + 5 * i) * amp * S(a - 0.8 * i), 0))

    def idle(t, p):
        a = TAU * t / 2.8
        add3(p, "Hips@", (0.008 * S(a), 0.006 * S(a), 0.008 * S(2 * a)))
        add3(p, "Chest", (1.5 * S(2 * a - .6), 0, 0))
        add3(p, "Neck", (4 * S(2 * a - 1.0), 7 * S(a), 0))
        add3(p, "Head", (-2 * S(2 * a - 1.4), 14 * S(a - 0.35), 5 * S(a - .5)))
        add3(p, "Jaw", (3 + 3 * S(2 * a - 1), 0, 0))
        add3(p, "Quills", (3 * S(2 * a - 1.2), 0, 0))
        tail_wave(p, a)

    def run(t, p):
        ph = t / 0.50
        a = TAU * ph
        for k, off, st, lift, push in (("hL", 0.00, 0.36, 0.20, -0.06), ("hR", 0.10, 0.36, 0.20, -0.06), ("fL", 0.50, 0.34, 0.20, 0.0), ("fR", 0.62, 0.34, 0.20, 0.0)):
            y, z, r = step(ph + off, st, 0.34, lift, push, tip=32)
            p[k], p[k + "r"] = ((0.035 if k[1] == "L" else -0.035) * -1, y, z), (r, 0, 0)
        g = C(a - 0.9)  # +1 gathered, -1 stretched
        p["Hips@"] = (0, 0.03 * S(a), -0.030 + 0.050 * S(a - 0.5))
        p["Hips"] = (-13 * g, 0, 0)
        p["Spine"], p["Chest"] = (15 * g + 2, 0, 0), (12 * g, 0, 0)
        p["Neck"], p["Head"] = (-12 * g + 4, 0, 0), (-4 * g - 2 + 4 * S(a - 1.2), 0, 0)
        p["Jaw"] = (12 + 5 * S(a), 0, 0)
        p["Quills"] = (10 + 5 * S(a - 1), 0, 0)
        p["Tail1"], p["Tail2"], p["Tail3"] = (-6 + 14 * S(a - 0.6), 0, 0), (12 * S(a - 1.4), 0, 0), (-14 + 12 * S(a - 2.2), 0, 0)
    attack = Clip("Attack1", 1.0, [  # coils low, then rakes with the right claw behind a lunging bite
        (0.0, I),
        (0.20, {"Hips@": (0, 0.14, -0.10), "Hips": (-6, 0, 0), "Spine": (6, 0, 0), "Chest": (10, 0, 0), "Neck": (4, 0, 0), "Head": (-12, 0, 0), "Jaw": (10, 0, 0), "Quills": (-10, 0, 0), "Tail1": (-10, 0, 0),
                "Tail3": (-16, 0, 0)}),
        (0.46, {"Hips@": (0, 0.23, -0.17), "Hips": (-10, 0, 0), "Spine": (6, 0, 0), "Chest": (12, 0, 0), "Neck": (14, 0, 0), "Head": (-24, 0, 0), "Jaw": (22, 0, 0), "Quills": (-26, 0, 0), "Tail1": (-26, 0, 0), "Tail2": (-10, 0, 0),
                "Tail3": (-24, 0, 0), "fR": (-0.03, -0.10, 0.10), "fRr": (30, 0, 0)}),
        (0.52, {"Hips@": (0, 0.24, -0.175), "Jaw": (24, 0, 0), "fR": (-0.04, -0.08, 0.13)}),
        (0.61, {"Hips@": (0, -0.30, 0.05), "Hips": (-17, 8, 0), "Spine": (-6, 6, 0), "Chest": (-2, 8, 0), "Neck": (8, 0, 0), "Head": (2, -6, 0), "Jaw": (42, 0, 0), "Quills": (6, 0, 0), "Tail1": (14, 0, 0), "Tail2": (6, 0, 0),
                "Tail3": (0, 0, 0), "fR": (-0.06, -0.50, 0.44), "fRr": (-46, 0, 0), "fL": (0.02, -0.36, 0.13), "fLr": (20, 0, 0), "hLr": (24, 0, 0), "hRr": (24, 0, 0)}),
        (0.69, {"Hips@": (0, -0.38, -0.05), "Hips": (4, 14, 0), "Spine": (6, 10, 0), "Chest": (10, 10, 0), "Neck": (10, 4, 0), "Head": (10, 0, 8), "Jaw": (2, 0, 0), "fR": (0.12, -0.46, 0.0), "fRr": (0, 0, 0), "fL": (0.03, -0.34, 0.0),
                "fLr": (0, 0, 0)}),
        (0.78, {"Hips@": (0, -0.34, -0.08), "Head": (8, 0, 14), "Jaw": (0, 0, 0), "fL": (0.03, -0.34, 0.0), "fR": (0.12, -0.46, 0.0), "Quills": (0, 0, 0)}),
        (1.0, I),
    ], lag={"Tail2": 0.03, "Tail3": 0.06, "Quills": 0.03})
    hit = Clip("Hit", 0.40, [
        (0.0, I),
        (0.07, {"Hips@": (0.02, 0.10, -0.08), "Hips": (-4, -6, 0), "Spine": (-6, -10, 6), "Chest": (-10, -12, 8), "Neck": (-16, -16, 0), "Head": (-14, -14, 12), "Jaw": (26, 0, 0), "Quills": (-24, 0, 0), "Tail1": (-14, 12, 0),
                "Tail2": (-10, 14, 0), "fL": (0.02, -0.02, 0.05)}),
        (0.18, {"Hips@": (0.01, 0.09, -0.11), "Chest": (8, -6, 2), "Neck": (12, -6, 0), "Head": (8, -4, 2), "Jaw": (6, 0, 0), "fL": (0.02, -0.02, 0.0)}),
        (0.40, I),
    ], lag={"Head": 0.02, "Tail2": 0.03, "Tail3": 0.05})
    return [Clip("Idle", 2.8, [(0, I)], loop=True, fn=idle), Clip("Run", 0.50, [(0, mix(I, FIX))], loop=True, fn=run), attack, hit, death(I)]


def death(I):
    """Rears up, buckles and rolls onto its side; the legs fold in as it settles."""
    flat = {"Hips@": (0, 0.02, 0.0), "Hips": (0, 0, 0), "Spine": (6, 0, 0), "Chest": (8, 0, 0), "Neck": (16, 0, 10), "Head": (10, 0, 8), "Jaw": (20, 0, 0), "Tail1": (4, 0, 14), "Tail2": (6, 8, 0), "Tail3": (10, 8, 0),
            "Quills": (8, 0, 0), "fL": (0.02, -0.02, 0.22), "fR": (0.05, 0.10, 0.16), "hL": (0.02, -0.10, 0.20), "hR": (0.06, 0.02, 0.12), "fLr": (50, 0, 0), "fRr": (40, 0, 0), "hLr": (40, 0, 0), "hRr": (30, 0, 0),
            "side": 0.16, "slide": -0.62}
    return Clip("Death", 1.2, [
        (0.0, dict(I, roll=0.0, lift=0.0, side=0.16, slide=0.0)),
        (0.12, {"Hips@": (0, 0.08, -0.04), "Hips": (-14, 0, 0), "Chest": (-14, 0, 0), "Neck": (-20, 8, 0), "Head": (-24, 0, 0), "Jaw": (34, 0, 0), "roll": 0.0, "slide": 0.0, "fL": (0.02, -0.08, 0.12)}),
        (0.34, {"Hips@": (0, 0.04, -0.26), "Hips": (6, 0, 0), "Chest": (12, 0, 0), "Neck": (18, 0, 0), "Head": (12, 0, 0), "roll": 14.0, "slide": -0.06, "fL": (0.06, -0.06, 0.0), "fR": (-0.06, 0.06, 0.0)}),
        (0.56, dict(flat, roll=80.0, lift=0.0, slide=-0.45)),
        (0.66, dict(flat, roll=91.0, lift=0.05, Neck=(0, 0, -12), Head=(0, 0, -10), slide=-0.56)),
        (0.78, dict(flat, roll=88.0, lift=0.0)),
        (1.2, dict(flat, roll=88.0, lift=0.0)),
    ], lag={"Tail1": 0.03, "Tail2": 0.06, "Tail3": 0.09})
