"""Nyx: the new-moon blade. Black and deep violet, silver edges, a sharp bob and a long braid that ends in a knife."""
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
        "charcoal", angle=40)
    put(lathe([(0.010, -0.150), (0.026, -0.128), (0.028, -0.108), (0.016, -0.086)], 6), "silver", angle=20)
    put(kit.rock(4, 0.015, 0.015, 0.018, n=8, bevel=0.0).move(z=-0.150), "e_violet", angle=0, shade=0.5)
    # winged guard
    put(prism([(-0.074, 0.118), (-0.036, 0.074), (0.0, 0.066), (0.030, 0.074), (0.052, 0.102), (0.030, 0.094), (0.0, 0.098), (-0.036, 0.100)], 0.036, 0.008).rot("Z", 90),
        "silver", angle=20)
    # blade: leading edge on the strike side (-Y)
    n = 9
    outer, inner = [], []
    for i in range(n + 1):
        t = i / n
        a = lerp(0.0, 1.15, t)
        cy = -0.018 - 0.30 * (1 - math.cos(a)) * 0.62
        cz = 0.085 + 0.40 * math.sin(a) / math.sin(1.15)
        w_ = 0.036 * (1 - t ** 2.2) + 0.010 * math.sin(math.pi * min(1, t * 1.6)) + 0.0048
        d = V((-math.sin(a) * 0.186, 0.40 * math.cos(a) / math.sin(1.15))).normalized()
        outer.append((cy - d.y * w_, cz + d.x * w_))
        inner.append((cy + d.y * w_ * 0.72, cz - d.x * w_ * 0.72))
    v, f, tag = [], [], []
    thick = [0.0095 * (1 - 0.6 * smooth(0.6, 1, i / n)) for i in range(n + 1)]  # thins out to the point, or it ends in a sheet without a body
    for (oy, oz), (iy, iz), h in zip(outer, inner, thick):
        my, mz = lerp(oy, iy, 0.55), lerp(oz, iz, 0.55)
        v += [(0, oy, oz), (h, my, mz), (0, iy, iz), (-h, my, mz)]
    for i in range(n):
        for j in range(4):
            k = (j + 1) % 4
            f.append((i * 4 + j, i * 4 + k, i * 4 + 4 + k, i * 4 + 4 + j))
            tag.append("edge" if j in (0, 3) else "")
    f += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    tag += ["", "edge"]
    put(kit.Geo(v, f, tag).outward(), {"": "iron", "edge": "silver"}, angle=12, shade={"": 0.45, "edge": 0.62}, grad=("z", -0.05, 0.2))
    for s in (1, -1):  # glowing fuller
        pts = [V((s * h * 1.03, lerp(o[0], i[0], 0.62), lerp(o[1], i[1], 0.62))) for o, i, h in list(zip(outer, inner, thick))[1:7]]
        put(sweep(pts, [(0.0052, 0.003), (0.0062, 0.003), (0.006, 0.003), (0.005, 0.003), (0.004, 0.003), (0.001, 0.001)], sec=kit.SQUARE, up=(s, 0, 0)), "e_violet", angle=20,
            shade=0.5)


def crescent(r, w, a0=-118, a1=118, n=9):
    """Outline of a moon sickle and its faces, open towards +X."""
    arc = [(-r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for a in [lerp(a0, a1, i / n) for i in range(n + 1)]]
    q = r - w * 0.5
    arc += [(w * 0.62 - q * math.cos(math.radians(a)), q * math.sin(math.radians(a))) for a in [lerp(a1 - 12, a0 + 12, i / n) for i in range(n + 1)]]
    m = len(arc)
    return arc, [(i, i + 1, m - 2 - i, m - 1 - i) for i in range(n)]


def build():
    B = Body(hip=0.915, hip_w=0.088, knee=0.490, spine=1.005, chest=1.130, neck=1.330, head=1.395, top=1.76, sh_w=0.150, sh_z=1.278, upper=0.235, fore=0.215,
             hand=1.06, foot=0.94, stance=0.018, cloth=[(0.0, 0.150, 1.475), (0.0, 0.232, 1.230), (0.0, 0.280, 0.975), (0.0, 0.312, 0.715)])
    b = Builder("nyx")
    H = B["Head"]
    # ---- suit: narrow waist, clear hips ----------------------------------------
    g = loft([(0.805, 0.092, -0.078, 0.096), (0.870, 0.136, -0.092, 0.120), (0.930, 0.130, -0.088, 0.108), (1.010, 0.094, -0.072, 0.070), (1.075, 0.098, -0.084, 0.072),
                (1.160, 0.126, -0.124, 0.090), (1.225, 0.134, -0.112, 0.096), (1.292, 0.108, -0.068, 0.078), (1.340, 0.054, -0.048, 0.050)], n=16, sub=1)
    col, sh = under(g, "charcoal", 0.40, "purple", 0.0, 0.985)
    b.add(g, col, B.w_torso, name="torso", shade=sh, grad=("z", -0.06, 0.05))
    # coat bodice, cut to a point at the front
    coat = [(1.000, 0.104, -0.082, 0.082), (1.070, 0.109, -0.096, 0.084), (1.155, 0.137, -0.138, 0.102), (1.212, 0.143, -0.126, 0.107), (1.270, 0.126, -0.086, 0.096)]
    fine = kit.refine(coat, 1)

    def bodice(x, z):  # the point of the coat's front at (x, z)
        i = next((i for i in range(len(fine) - 2) if z < fine[i + 1][0]), len(fine) - 2)
        q = [lerp(m, n_, (z - fine[i][0]) / (fine[i + 1][0] - fine[i][0])) for m, n_ in zip(fine[i], fine[i + 1])]
        mid, ry = (q[2] + q[3]) / 2, (q[3] - q[2]) / 2
        return V((x, mid - ry * max(0, 1 - abs(x / q[1]) ** 2.2) ** (1 / 2.2) - 0.001, z))
    b.add(shell(coat,
                n=18, sub=1, lip=0.009, depth=0.010), {"": "purple", "in": "charcoal"}, B.w_torso, name="torso", shade=0.35, grad=("z", -0.08, 0.12))
    for s in (1, -1):  # silver seams run from the collarbone to the waist
        line = [bodice(s * lerp(0.088, 0.012, smooth(0, 1, t)), lerp(1.262, 1.010, t)) for t in [i / 7 for i in range(8)]]
        b.add(sweep(line, [(0.0085, 0.0055)] * 8, sec=kit.section(4, 8, math.pi / 4), up=(0, -1, 0)), "silver", B.w_torso, name="torso", angle=40, shade=0.52)
    b.add(kit.rock(6, 0.013, 0.009, 0.020, n=8, bevel=0.0).move(0, -0.146, 1.158), "e_violet", B.w_torso, name="torso", angle=0, shade=0.5)
    # ---- belt with a moon clasp, two sheaths on the back ----------
    b.add(shell([(0.962, 0.118, -0.088, 0.098), (0.984, 0.112, -0.086, 0.090), (1.006, 0.107, -0.084, 0.085)], n=16, lip=0.010, depth=0.008), "charcoal", B.w_torso, name="belt", angle=35,
          shade=0.60)
    arc, _ = crescent(0.036, 0.020, n=6)
    for q in range(6):  # convex pieces: a sickle cannot be one polygon
        m = len(arc)
        b.add(hull([(x, y, z) for x, z in (arc[q], arc[q + 1], arc[m - 2 - q], arc[m - 1 - q]) for y in (-0.112, -0.094)]).move(0.006, 0, 0.984), "silver", {"Hips": .5, "Spine": .5}, name="belt",
              angle=20, shade=0.6)
    for s in (1, -1):
        g = sweep([(0, 0, -0.135), (0, 0.010, -0.050), (0, 0.010, 0.050), (0, 0, 0.115)], [(0.006, 0.006), (0.019, 0.010), (0.023, 0.011), (0.024, 0.012)], n=6, up=(0, 1, 0))
        cuff = sweep([(0, 0, 0.098), (0, -0.002, 0.122)], [(0.028, 0.015), (0.028, 0.015)], n=6, up=(0, 1, 0))
        for q, c, sh in ((g, "charcoal", 0.55), (cuff, "silver", 0.5)):
            b.add(q.rot("Y", s * 58).move(0, 0.122 + 0.014 * (s > 0), 0.985), c, {"Hips": .6, "Spine": .4}, name="belt", angle=40, shade=sh)
    # ---- coat tails: two long sickles behind, short points on the hips -----------------
    sk = B.w_skirt(0.96, 0.60, 0.85, knee=0.30, hug=1.0, behind=0.65)
    for (a0, a1, L, lean, back) in ((48, 183, 0.590, 0.085, True), (312, 177, 0.590, -0.085, True)):
        def tab(u, v, a0=a0, a1=a1, L=L, lean=lean, back=back):
            w = lerp(0.0, 0.455, smooth(0.25, 1.0, v) ** 1.4)  # both edges close in on the point
            a = math.radians(lerp(a0, a1, lerp(u, 0.58, 2 * w)))
            r = lerp(-0.022, 0.036, smooth(0, 0.11, v)) + (0.085 if back else 0.045) * v
            return ((0.134 + r) * math.sin(a) + lean * v * v, 0.010 - (0.104 + r) * math.cos(a), lerp(0.988, 0.955 - L, v ** (1.0 + 0.55 * (1 - u) * (1 - v))))
        tails = b.add(patch(tab, 7, 7, 0.008, "l r", bw=0.055, away=(0, 0.008, 0.75), back=True), {"": "purple", "trim": "silver", "side": "silver", "back": "crystal_violet"}, sk,
              name="skirt", angle=60, shade={"": 0.40, "back": 0.30, "trim": 0.5, "side": 0.5}, grad=("z", -0.10, 0.10))
        arc, fc = crescent(0.036, 0.020)
        sg = 1 if lean > 0 else -1
        b.decal([tails], [(x * sg, z) for x, z in arc], "silver", faces=fc if sg < 0 else [q[::-1] for q in fc], origin=(sg * 0.40, 0.90, 0.655), look=(-sg * 0.30, -0.95, 0.0), right=(-0.95 * 1, sg * 0.30, 0), eps=0.004, shade=0.6)
    # ---- legs: thigh boots -----------------------------------------------------------
    add_legs(b, B, "charcoal", thigh=0.082, knee=0.052, calf=0.057, ankle=0.034, shade=0.62, n=8, boots=0.655, seat=("purple", 0.70))
    k, f, u = B["LeftLowerLeg"], B["LeftFoot"], B["LeftUpperLeg"]

    def at(z):  # centre of the leg at a height
        return lerp(f.x, k.x, (z - f.z) / (k.z - f.z)) if z < k.z else lerp(k.x, u.x, (z - k.z) / (u.z - k.z))
    rows = [(0.080, 0.040, 0.004), (0.150, 0.043, 0.004), (0.250, 0.056, 0.012), (0.340, 0.064, 0.014), (0.430, 0.058, 0.004), (0.490, 0.061, -0.004), (0.560, 0.066, 0.0), (0.660, 0.080, 0.002)]
    b.add(sweep([(at(z), y, z) for z, _, y in rows], [r for _, r, _ in rows], n=9, up=(0, 1, 0)), "charcoal", B.w_leg, mirror=True, name="legs", angle=60, shade=0.77, grad=("z", -0.10, 0.10))

    b.add(sweep([(at(z), y + r + 0.001, z) for z, r, y in rows[1:7]], [(0.0075 * q, 0.004) for q in (0.3, 1, 1, 1, 1, 0.8)], sec=kit.section(4, 8, math.pi / 4), up=(0, 1, 0)), "silver", B.w_leg,
          mirror=True, name="legs", angle=40, shade=0.5)

    def cuff(u_, v):  # rises to a point in front and on the outside
        a = kit.TAU * u_
        r = lerp(0.080, 0.094, v)
        rise = 0.050 * max(0, math.cos(a - 0.5)) ** 2
        return (at(0.67) + r * math.sin(a), 0.002 - r * math.cos(a), lerp(0.610, 0.655 + rise, v))
    b.add(patch(cuff, 12, 2, 0.009, "b", bv=0.22, away=(at(0.67), 0, 0.64)), {"": "purple", "trim": "silver", "side": "silver", "back": "charcoal"}, B.w_leg, mirror=True, name="legs", angle=50,
          shade={"": 0.40, "trim": 0.5})
    def shin(u_, v):  # a blade-shaped plate: broad under the knee, a point at the instep
        a = math.radians(lerp(-46, 46, u_)) * (1 - 0.85 * smooth(0.25, 1, v))
        z = lerp(0.425 + 0.030 * (1 - abs(2 * u_ - 1)), 0.115, v)
        r = 0.013 + (0.064 if z > 0.3 else lerp(0.044, 0.064, (z - 0.1) / 0.2))
        return (at(z) + r * math.sin(a), 0.006 - r * math.cos(a) - 0.006 * (1 - abs(2 * u_ - 1)), z)
    b.add(patch(shin, 4, 6, 0.010, 1, bw=0.13, bv=0.05, away=(at(0.3), 0.01, 0.3)), {"": "purple", "trim": "silver", "side": "silver"}, "LeftLowerLeg", mirror=True, name="legs", angle=30,
          shade={"": 0.40, "trim": .5})
    b.add(hull([(k.x - 0.034, -0.070, 0.470), (k.x + 0.034, -0.070, 0.470), (k.x, -0.092, 0.440), (k.x, -0.096, 0.490), (k.x, -0.068, 0.565)], 0.004), "silver",
          {"LeftLowerLeg": .5, "LeftUpperLeg": .5}, mirror=True, name="legs", angle=20, shade=0.5)
    add_boot(b, B, "charcoal", "iron", w=0.76, point=0.55, toe_up=0.012, shade=0.74)
    # ---- arms: bare shoulders, long gloves ------------------------------------------
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    gx = lerp(s0.x, e.x, 0.42)
    add_arms(b, B, "skin_pale", r0=0.046, r1=0.037, r2=0.036, r3=0.028, shade=0.46, stop=gx + 0.014, both=False)
    b.add(sweep([(gx, 0.002, s0.z), (gx + 0.010, 0.002, s0.z), (e.x, 0.008, e.z), (lerp(e.x, w.x, .35), 0.006, e.z), (w.x - 0.012, 0, e.z), (w.x + 0.006, 0, e.z)],
                [0.036, 0.047, 0.043, 0.045, 0.034, 0.030], n=9, up=(0, 0, 1)), "charcoal", B.w_arm, mirror=True, name="arms", angle=50, shade=0.77)
    b.add(lathe([(0.046, -0.010), (0.053, 0.0), (0.046, 0.010)], 10, closed=True).rot("Y", 90).move(gx + 0.012, 0.002, s0.z), "silver", B.w_arm, mirror=True, name="arms", angle=30, shade=0.5)

    def guard(u_, v):  # forearm plate: a sickle that runs out over the elbow
        a = math.radians(lerp(-62, 62, u_)) * (1 - 0.75 * smooth(0.62, 1, 1 - v))
        r = lerp(0.056, 0.047, v) + 0.022 * smooth(0.6, 1, 1 - v)
        return (lerp(e.x - 0.035, w.x - 0.018, v), 0.006 + r * math.sin(a), e.z + r * math.cos(a))
    b.add(patch(guard, 4, 5, 0.009, 1, bw=0.13, bv=0.06, away=(e.x + 0.1, 0.006, e.z)), {"": "purple", "trim": "silver", "side": "silver"}, "LeftLowerArm", mirror=True, name="arms", angle=30,
          shade={"": 0.40, "trim": .52})
    add_hand(b, B, "both", palm="charcoal", finger="charcoal", curl=1.0, shade=0.80)
    # ---- a moth's wing on the right shoulder: three long feathers of cloth -----------
    s = B["RightUpperArm"]

    def wt(p):  # like the arm under it, but stiffer: feathers that lag behind let the arm through
        q = B.w_arm(V((max(-p.x, s0.x + 0.01), p.y, p.z)))
        return {k_.replace("Left", "Right"): v_ for k_, v_ in q.items()}

    def wr(p):
        return {k_.replace("Left", "Right"): v_ for k_, v_ in B.w_arm(V((-p.x, p.y, p.z))).items()}
    # a dark sleeve under the feathers, down to the glove; the other shoulder stays bare
    b.add(sweep([(-x, 0.003, s0.z) for x in (s0.x - 0.055, s0.x + 0.005, lerp(s0.x, e.x, 0.2), gx + 0.010)], [0.053, 0.0565, 0.054, 0.048], n=10, up=(0, 0, 1)), "charcoal", wr, name="arms",
          angle=60, shade=0.77)
    for i, (r, dx, reach, sh) in enumerate(((0.092, 0.020, 0.55, 0.50), (0.101, -0.006, 0.42, 0.40), (0.108, -0.030, 0.30, 0.52))):
        def pet(p, u, v, reach=reach):
            k_ = 1 + reach * (1 - abs(2 * u - 1)) ** 1.3 * smooth(0.35, 1, v)
            return V((p.x * k_, p.y, p.z - 0.018 * smooth(0.4, 1, v)))
        b.add(dome_plate((s.x + dx, 0.004, s.z - 0.012), (r, r * 1.02, r * 0.84), 2, 84, -98, 98, nu=8, nv=4, thick=0.011, border="b", bv=0.13, axis=(-0.75, 0, 0.9), up=(-1, 0, 0), fn=pet, back=True),
              {"": "purple", "trim": "silver", "side": "silver", "back": "charcoal"}, wt, name="pauldron", angle=40, shade={"": sh, "back": 0.6, "trim": 0.52, "side": 0.5})
    # ---- tall collar, open at the throat ----------------------------------------------
    def collar(u_, v):
        a = math.radians(lerp(30, 330, u_))
        front = abs(2 * u_ - 1)  # 1 at both front ends
        rx, ry = lerp(0.118, 0.128, v), lerp(0.096, 0.116, v)
        return (rx * math.sin(a) * (1 - 0.10 * front * v), 0.012 - ry * math.cos(a), lerp(1.268, 1.372 + 0.030 * smooth(0.45, 0.85, front) - 0.030 * smooth(0.9, 1, front), v) - 0.010 * front)
    b.add(patch(collar, 16, 3, 0.010, "l r b", bw=0.035, bv=0.13, away=(0, 0.010, 1.32)), {"": "purple", "trim": "silver", "side": "silver", "back": "crystal_violet"}, B.w_torso, name="collar",
          angle=50, shade={"": 0.40, "back": 0.32, "trim": 0.52, "side": 0.5}, grad=("z", -0.05, 0.08))
    # ---- head --------------------------------------------------------------------------
    add_neck(b, B, "skin_pale", shade=0.38, r=(0.052, 0.046, 0.049))
    b.add(lathe([(0.053, -0.011), (0.058, 0.0), (0.053, 0.011)], 12, closed=True).move(0, 0.000, 1.352), "charcoal", B.w_neck, name="collar", angle=30, shade=0.5)
    rows = [(z, w * lerp(0.93, 1.0, smooth(0.0, 0.13, z)), *r) for z, w, *r in SOFT_HEAD]
    hd = b.add(sculpted_head(rows, nose=1.12, cheek=0.85).move(*H), "skin_pale", "Head", name="head", angle=180, shade=0.52, grad=("z", -0.04, 0.05))
    add_face(b, B, hd, iris="crystal_violet", brow="hair_black", skin="skin_pale", size=(0.0330, 0.0280), tilt=12, lid=0.36, lash=1.8, seg=16, brow_tilt=12, brow_h=0.0048, brow_w=0.037, brow_z=0.147,
             mouth=0.0245, mouth_z=0.0195, smile=0.004, full=1.0, nose=None, lips="wine", ears=True, eye=(0.0560, 0.107), tone=0.52,
             lid_color={"": "cloth_purple", "low": "skin_pale", "edge": "charcoal"}, lid_tone=0.36)
    ho = (H.x, H.y - 1, H.z)
    arc, fc = crescent(0.0125, 0.0075)
    b.decal([hd], [(x + 0.079, y + 0.058) for x, y in arc], "e_violet", faces=fc, origin=ho, eps=0.0030, shade=0.5)
    hair(b, B, rows)
    dagger(b, B, "Right", False)
    dagger(b, B, "Left", True)
    skel = Human(B, cloth=dict(anchor="Head", stiff=22, grav=7, damp=4.5, back=0.10, top=0.30, ground=0.07))
    return b, skel, clips.nyx()


def hair(b, B, rows):
    """A-line bob, long and sharp on her right, tucked behind the ear on her left; the braid hangs on the cloth bones."""
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 50:
            return 0.236 - 0.016 * smooth(0, 50, d)
        if d < 82:
            return lerp(0.220, 0.105, (d - 50) / 32)
        return lerp(0.105, 0.004, smooth(82, 128, d))
    b.add(cap(rows, 0.013, edge, n=18, thick=0.013).move(*H), {"": "hair_black", "in": "charcoal"}, "Head", name="hair", angle=70, shade=0.90, grad=("z", -0.12, 0.16))
    L = [  # x > 0 is her left
        # fringe: falls from the parting over her left brow down to the right cheek
        ([(0.052, -0.098, 0.290), (-0.004, -0.150, 0.262), (-0.052, -0.166, 0.212), (-0.090, -0.158, 0.150)], [0.028, 0.044, 0.038, 0.003], "hair_black"),
        ([(0.040, -0.085, 0.302), (-0.040, -0.132, 0.274), (-0.096, -0.138, 0.208), (-0.124, -0.128, 0.110), (-0.118, -0.136, 0.020)], [0.030, 0.048, 0.042, 0.030, 0.003], "hair_black"),
        ([(0.046, -0.100, 0.290), (0.078, -0.138, 0.250), (0.112, -0.122, 0.196), (0.132, -0.082, 0.140)], [0.024, 0.034, 0.028, 0.004], "hair_black"),
        # long right side with a violet edge underneath
        ([(-0.080, -0.030, 0.292), (-0.136, -0.050, 0.220), (-0.150, -0.066, 0.110), (-0.138, -0.096, 0.010), (-0.112, -0.128, -0.072)], [0.034, 0.050, 0.050, 0.036, 0.003], "hair_black"),
        ([(-0.126, 0.030, 0.200), (-0.150, 0.000, 0.090), (-0.140, -0.040, -0.010), (-0.122, -0.082, -0.092)], [0.040, 0.048, 0.036, 0.003], "crystal_violet"),
        ([(-0.100, 0.070, 0.240), (-0.138, 0.080, 0.130), (-0.128, 0.060, 0.020), (-0.108, 0.030, -0.055)], [0.044, 0.056, 0.044, 0.004], "hair_black"),
        # left side goes back over the ear
        ([(0.070, -0.060, 0.296), (0.128, -0.020, 0.242), (0.146, 0.050, 0.180), (0.120, 0.120, 0.120)], [0.032, 0.046, 0.042, 0.010], "hair_black"),
        ([(0.120, 0.050, 0.210), (0.138, 0.080, 0.110), (0.120, 0.090, 0.020), (0.096, 0.080, -0.040)], [0.036, 0.046, 0.036, 0.004], "hair_black"),
        # crown, swept to the braid
        ([(0.040, -0.110, 0.268), (0.052, -0.030, 0.322), (0.050, 0.070, 0.312), (0.020, 0.158, 0.205)], [0.006, 0.046, 0.054, 0.030], "hair_black"),
        ([(0.020, -0.105, 0.276), (-0.034, -0.030, 0.328), (-0.050, 0.070, 0.314), (-0.018, 0.158, 0.205)], [0.006, 0.052, 0.058, 0.030], "hair_black"),
    ]
    for pts, r, c in L:
        b.add(lock(pts, r, n=5, flat=0.46, up=V(pts[1]) - V((0, 0.02, 0.13))).move(*H), c, "Head", name="hair", angle=62, shade=0.84 if c == "hair_black" else 0.36, grad=("z", -0.08, 0.16))
    # one long pin through the root of the braid
    b.add(sweep([(0, 0, -0.105), (0, 0, -0.080), (0, 0, 0.0), (0, 0, 0.125)], [(0.010, 0.010), (0.006, 0.006), (0.0065, 0.006), (0.0015, 0.0015)], n=6, up=(0, 1, 0)).rot("Y", 118)
          .move(H.x, 0.188, H.z + 0.165), "silver", "Head", name="hair", angle=30, shade=0.55)
    # ---- braid: two rows of overlapping knots ------------------------------------------
    cw = B.w_cloth(root="Head", root_blend=0.05, blend=0.10)
    c = B.cloth_pts
    top = V((0, 0.150, H.z + 0.150))
    path = kit.curve([top] + [V(p) for p in c], 6)

    def on(t):
        x = min(len(path) - 1.001, t * (len(path) - 1))
        i = int(x)
        return V(path[i]).lerp(V(path[i + 1]), x - i), (V(path[i + 1]) - V(path[i])).normalized()
    n = 17
    for i in range(n):
        t = i / n * 0.97
        p, d = on(t)
        s = 1 if i % 2 else -1
        r = lerp(0.047, 0.024, smooth(0.05, 1, t)) * (0.70 if i == 0 else 0.9 if i == 1 else 1)
        g = ball(r * 0.82, r * 0.72, r * 1.72, 6, 4).rot("Y", s * 34)
        g = g.rot("X", math.degrees(math.atan2(d.y, -d.z)))
        b.add(g.move(p.x + s * r * 0.44, p.y, p.z), "crystal_violet" if i % 6 == 4 else "hair_black", cw, name="braid", angle=60, shade=0.34 if i % 6 == 4 else 0.84, grad=("z", -0.10, 0.12))
    for t, r in ((0.955, 0.030),):
        p, d = on(t)
        g = lathe([(r, -0.016), (r + 0.007, 0.0), (r, 0.016)], 6, closed=True).rot("X", math.degrees(math.atan2(d.y, -d.z)))
        b.add(g.move(*p), "silver", cw, name="braid", angle=30, shade=0.55)
    p, d = on(0.999)
    blade = prism([(-0.012, 0.030), (0.012, 0.030), (0.034, -0.030), (0.012, -0.075), (0.0, -0.165), (-0.012, -0.075), (-0.034, -0.030)], 0.014, 0.003)
    b.add(blade.rot("X", math.degrees(math.atan2(d.y, -d.z))).move(*p), "silver", cw, name="braid", angle=20, shade=0.6)
