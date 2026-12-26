"""Shared humanoid: joint layout, body part generators, weight functions and the pose solver."""
import math

from mathutils import Matrix, Quaternion, Vector as V

import kit
from kit import Geo, ball, box, lerp, loft, patch, shell, smooth, stitch, sweep
from rig import I3, Skeleton, basis, euler, weapon_frame

CLOTH = ["Cloth1", "Cloth2", "Cloth3"]


class Body:
    """Joint positions for one character. All values are metres in the T-pose."""

    def __init__(self, hip=0.86, hip_w=0.10, knee=0.47, spine=0.97, chest=1.12, neck=1.355, head=1.43, top=1.80,
                 sh_w=0.185, sh_z=1.295, upper=0.235, fore=0.215, hand=1.15, foot=1.0, cloth=None, aux=None,
                 stance=0.02):
        self.hand_s, self.foot_s, self.sh_w, self.sh_z = hand, foot, sh_w, sh_z
        ex, wx = sh_w + upper, sh_w + upper + fore
        self.knee_z = knee
        self.k = chest / 1.12
        b = {
            "Root": ((0, 0, 0), (0, 0.25, 0), None),
            "Hips": ((0, 0.005, hip), (0, 0, spine), "Root"),
            "Spine": ((0, 0, spine), (0, 0, chest), "Hips"),
            "Chest": ((0, 0, chest), (0, 0, neck), "Spine"),
            "Neck": ((0, 0, neck), (0, -0.005, head), "Chest"),
            "Head": ((0, -0.005, head), (0, -0.005, top), "Neck"),
        }
        for s, x in (("Left", 1), ("Right", -1)):
            b[s + "Shoulder"] = ((x * 0.045, 0, sh_z - 0.01), (x * sh_w, 0, sh_z), "Chest")
            b[s + "UpperArm"] = ((x * sh_w, 0, sh_z), (x * ex, 0.012, sh_z), s + "Shoulder")
            b[s + "LowerArm"] = ((x * ex, 0.012, sh_z), (x * wx, 0, sh_z), s + "UpperArm")
            b[s + "Hand"] = ((x * wx, 0, sh_z), (x * (wx + 0.16 * hand), 0, sh_z), s + "LowerArm")
        for s, x in (("Left", 1), ("Right", -1)):
            fx = hip_w + stance
            b[s + "UpperLeg"] = ((x * hip_w, 0, hip - 0.02), (x * (hip_w + stance / 2), -0.018, knee), "Hips")
            b[s + "LowerLeg"] = ((x * (hip_w + stance / 2), -0.018, knee), (x * fx, 0.02, 0.105), s + "UpperLeg")
            b[s + "Foot"] = ((x * fx, 0.02, 0.105), (x * fx, -0.10 * foot, 0.035), s + "LowerLeg")
            b[s + "Toes"] = ((x * fx, -0.10 * foot, 0.035), (x * fx, -0.19 * foot, 0.035), s + "Foot")
        self.grip = {}
        for s, x in (("Left", 1), ("Right", -1)):
            g = V((x * (wx + 0.098 * hand), 0, sh_z - 0.043 * hand))
            self.grip[s] = g
            b["Weapon" + s] = (g, g + V((0, -0.2, 0)), s + "Hand")
        c = cloth or [(0, 0.13, 1.30), (0, 0.19, 1.05), (0, 0.22, 0.78), (0, 0.24, 0.50)]
        for i, n in enumerate(CLOTH):
            b[n] = (c[i], c[i + 1], "Chest" if i == 0 else CLOTH[i - 1])
        a = aux or (0, 0, top + 0.05)
        b["Aux"] = (a, V(a) + V((0, 0, 0.1)), "Head")
        self.b = {k: (V(h), V(t), p) for k, (h, t, p) in b.items()}
        self.cloth_pts = [V(p) for p in c]

    def __getitem__(self, k):
        return self.b[k][0]

    # ---- weights ----
    def w_torso(self, p):
        a = smooth(self["Spine"].z - 0.05, self["Spine"].z + 0.05, p.z)
        c = smooth(self["Chest"].z - 0.06, self["Chest"].z + 0.06, p.z)
        n = smooth(self["Neck"].z - 0.01, self["Neck"].z + 0.05, p.z)
        return {"Hips": 1 - a, "Spine": a * (1 - c), "Chest": c * (1 - n), "Neck": n}

    def w_neck(self, p):
        n = smooth(self["Neck"].z - 0.03, self["Neck"].z + 0.03, p.z)
        h = smooth(self["Head"].z - 0.01, self["Head"].z + 0.05, p.z)
        return {"Chest": 1 - n, "Neck": n * (1 - h), "Head": h}

    def w_arm(self, p):
        """Left arm; use mirror=True for the right one."""
        s, e, w = self["LeftUpperArm"].x, self["LeftLowerArm"].x, self["LeftHand"].x
        a = smooth(s - 0.05, s + 0.03, p.x)
        b = smooth(e - 0.05, e + 0.05, p.x)
        c = smooth(w - 0.025, w + 0.025, p.x)
        return {"LeftShoulder": 1 - a, "LeftUpperArm": a * (1 - b), "LeftLowerArm": b * (1 - c), "LeftHand": c}

    def w_leg(self, p):
        h, k, a = self["LeftUpperLeg"].z, self["LeftLowerLeg"].z, self["LeftFoot"].z
        u = smooth(h + 0.06, h - 0.05, p.z)
        l = smooth(k + 0.055, k - 0.055, p.z)
        f = smooth(a + 0.03, a - 0.02, p.z)
        return {"Hips": 1 - u, "LeftUpperLeg": u * (1 - l), "LeftLowerLeg": l * (1 - f), "LeftFoot": f}

    def w_foot(self, p):
        t = smooth(self["LeftToes"].y + 0.03, self["LeftToes"].y - 0.03, p.y)
        return {"LeftFoot": 1 - t, "LeftToes": t}

    def w_skirt(self, top, bottom, follow=0.8, knee=0.0, hug=0.0, behind=0.0):
        """Cloth hanging from the waist that follows the thighs (and optionally the knees).
        hug > 0: in front it bends at the hip exactly like the leg under it, so a raised thigh lifts the cloth instead of cutting through.
        behind: how much of that also holds for the cloth at the back."""
        h = self["LeftUpperLeg"].z

        def f(p):
            d = smooth(top, bottom, p.z) * follow
            r = smooth(-0.07, 0.07, p.x)
            if hug:
                k = max(behind, hug * smooth(0.08, -0.02, p.y))
                d = lerp(d, smooth(h + 0.07, h - 0.045, p.z), k)
                r = lerp(r, smooth(-0.035, 0.035, p.x), k)
            q = {"Hips": 1 - d}
            kn = smooth(self.knee_z + 0.05, self.knee_z - 0.15, p.z) * knee
            for s, x in (("Left", r), ("Right", 1 - r)):
                q[s + "UpperLeg"] = d * x * (1 - kn)
                q[s + "LowerLeg"] = d * x * kn
            return q
        return f

    def w_cloth(self, blend=0.07, root="Chest", root_blend=0.05):
        pts = self.cloth_pts

        def f(p):
            t = 0.0
            for i in range(3):
                d = pts[i + 1] - pts[i]
                x = (p - pts[i]).dot(d) / d.length_squared
                if i == 2 or x < 1:
                    t = i + (x if i or x > 0 else x)
                    break
            w = {}
            seg = (pts[1] - pts[0]).length
            r = 1 - smooth(-root_blend / seg, root_blend / seg, t)
            b = blend / seg
            a1 = smooth(1 - b, 1 + b, t)
            a2 = smooth(2 - b, 2 + b, t)
            w[root] = r
            w["Cloth1"] = (1 - r) * (1 - a1)
            w["Cloth2"] = (1 - r) * a1 * (1 - a2)
            w["Cloth3"] = (1 - r) * a1 * a2
            return w
        return f

    def weapon_matrix(self, side):
        """Places geometry authored upright in weapon space (+Z up the haft, -Y strike side) in the hand."""
        f = (1, 0, 0) if side == "Left" else (-1, 0, 0)
        m = weapon_frame((0, -1, 0), f).to_4x4()
        m.translation = self.grip[side]
        return m


# ------------------------------------------------------------------ body parts

def head_rows(w=1.0, jaw=1.0, chin=0.0, long=1.0, flat=0.0):
    """(z, half width, y front, y back, power) for a head whose skull base is the Head joint."""
    rows = [
        (-0.050, 0.030, -0.112, -0.040, 2.0),
        (-0.042, 0.062 * jaw, -0.136 - chin, 0.000, 2.2),
        (-0.015, 0.088 * jaw, -0.146 - chin, 0.050, 2.4),
        (0.020, 0.106 * lerp(1, jaw, 0.7), -0.146 - chin * 0.6, 0.085, 2.5),
        (0.062, 0.122 * lerp(1, jaw, 0.3), -0.147, 0.112, 2.5),
        (0.110, 0.132, -0.142, 0.132, 2.5),
        (0.160, 0.137, -0.144, 0.146, 2.4),
        (0.212, 0.135, -0.134, 0.148, 2.3),
        (0.262, 0.118, -0.106, 0.130, 2.2),
        (0.302, 0.084, -0.064, 0.094, 2.1),
        (0.322, 0.038, -0.018, 0.045, 2.0),
    ]
    return [(z * long, x * w, yf * (1 - flat), yb, p) for z, x, yf, yb, p in rows]


def skull(rows, n=24, sub=1, profile=1.0):
    """Head mesh with brow ridge, sockets, cheeks, muzzle and chin pushed into the lofted volume (Head-joint space).
    profile: how far mouth and chin stand out from the side (lower it under a mask or a beard)."""
    g = loft(rows, n=n, sub=sub, dome=0.4)
    lz = rows[6][0] / 0.160

    def bell(d, w):
        return math.exp(-(d / w) ** 2)

    def feat(p):
        if p.y > -0.02:
            return p
        z, x = p.z / lz, abs(p.x)
        bump = 0.0
        bump += 0.015 * bell(x - 0.058, 0.034) * bell(z - 0.116, 0.028)            # eye sockets
        bump += 0.006 * bell(x, 0.026) * bell(z - 0.128, 0.024)                    # root of the nose
        bump -= 0.009 * bell(x - 0.046, 0.060) * bell(z - 0.168, 0.019)            # brow ridge
        bump -= 0.009 * bell(x - 0.078, 0.030) * bell(z - 0.072, 0.024)            # cheekbones
        bump += 0.004 * bell(x - 0.074, 0.024) * bell(z - 0.026, 0.024)            # hollow under the cheek
        bump -= 0.011 * profile * bell(x, 0.044) * bell(z - 0.014, 0.020)          # muzzle
        bump += 0.005 * profile * bell(x, 0.040) * bell(z + 0.013, 0.010)          # under the lower lip
        bump -= 0.011 * profile * bell(x, 0.036) * bell(z + 0.034, 0.017)          # chin
        return V((p.x, p.y + bump, p.z))
    return g.map(feat)


# (z, half width, y front, y back): full cheeks that run into a small round chin
SOFT_HEAD = [(-0.041, 0.020, -0.108, -0.055), (-0.033, 0.046, -0.127, -0.025), (-0.016, 0.071, -0.135, 0.020), (0.010, 0.094, -0.138, 0.060), (0.040, 0.112, -0.140, 0.095),
             (0.075, 0.124, -0.141, 0.118), (0.110, 0.130, -0.139, 0.134), (0.150, 0.133, -0.139, 0.146), (0.205, 0.131, -0.131, 0.148), (0.255, 0.114, -0.106, 0.131),
             (0.298, 0.082, -0.064, 0.096), (0.320, 0.036, -0.018, 0.045)]
SOFT_HEAD = [r + (2.2,) for r in SOFT_HEAD]



def soft_rows(w=1.0, jaw=1.0, long=1.0):
    """SOFT_HEAD for another face. w: the whole head, jaw: from the cheeks down."""
    return [(z * long, x * w * lerp(jaw, 1.0, smooth(-0.01, 0.12, z)), *r) for z, x, *r in SOFT_HEAD]


def sculpted_head(rows=SOFT_HEAD, n=28, nose=1.0, chin=1.0, cheek=1.0, lips=1.0):
    """A finer head than skull(): the nose, the lips' cushion and the chin are part of one smooth surface. Columns crowd at the front, lines at the
    nose and mouth. Use it with add_face(nose=None)."""
    fine = kit.refine(rows, 3)
    zs = [-0.041, -0.034, -0.024, -0.013, -0.002, 0.007, 0.016, 0.025, 0.034, 0.042, 0.048, 0.054, 0.060, 0.066, 0.076, 0.088, 0.102, 0.116, 0.130,
          0.143, 0.160, 0.190, 0.235, 0.285, 0.320]

    def row(z):
        i = next((i for i in range(len(fine) - 2) if z < fine[i + 1][0]), len(fine) - 2)
        t = (z - fine[i][0]) / (fine[i + 1][0] - fine[i][0])
        return [lerp(p, q, t) for p, q in zip(fine[i], fine[i + 1])]

    def bell(d, w):
        return math.exp(-(d / w) ** 2)

    def key(z, pts):  # smooth curve through (z, value), from the top down
        for (z0, a), (z1, c) in zip(pts, pts[1:]):
            if z >= z1:
                return lerp(a, c, smooth(z0, z1, z)) if z <= z0 else a
        return pts[-1][1]
    ridge = [(0.136, 0.0), (0.112, 0.0045), (0.086, 0.0105), (0.063, 0.0225), (0.056, 0.0190), (0.048, 0.0050), (0.042, 0.0)]
    wide = [(0.136, 0.012), (0.105, 0.0080), (0.080, 0.0085), (0.062, 0.0105), (0.050, 0.0110), (0.042, 0.012)]

    def feat(p):
        if p.y > -0.02:
            return p
        z, x = p.z, abs(p.x)
        out = nose * key(z, ridge) * bell(x, key(z, wide)) + nose * 0.0060 * bell(x - 0.0115, 0.0060) * bell(z - 0.0545, 0.0060)
        out -= 0.0135 * bell(x - 0.058, 0.032) * bell(z - 0.108, 0.026)           # eye sockets
        out += 0.0060 * bell(x - 0.050, 0.046) * bell(z - 0.150, 0.016)           # brow
        out += 0.0080 * cheek * bell(x - 0.076, 0.030) * bell(z - 0.058, 0.026)   # cheeks
        out += 0.0065 * lips * bell(x, 0.030) * bell(z - 0.021, 0.016)            # cushion under the lips
        out -= 0.0050 * bell(x, 0.024) * bell(z - 0.001, 0.0075)                  # hollow under the lower lip
        out += 0.0100 * chin * bell(x, 0.030) * bell(z + 0.017, 0.015)
        return V((p.x, p.y - out, p.z))
    rings = []
    for z in zs:
        _, w, yf, yb = row(z)[:4]
        ring = []
        for j in range(n):
            t = kit.TAU * j / n
            a = t - 0.76 * math.sin(t)
            c = math.cos(a)
            ring.append(feat(V((w * kit.spow(math.sin(a), 0.92), (yf + yb) / 2 - (yb - yf) / 2 * kit.spow(c, 0.92), z))))
        rings.append(ring)
    g = stitch(rings, dome=0.4)
    keep = [i for i, q in enumerate(g.f) if not all(g.v[k].y > 0.03 and g.v[k].z > 0.09 for k in q)]  # nobody sees the back under the hair
    g.f, g.tag = [g.f[i] for i in keep], [g.tag[i] for i in keep]
    return g


def cap(rows, off, hair, top=0.0, n=24, sub=1, thick=0.012, back=0.0, power=None, rim=0.0):
    """Shell over the skull: hair, hoods, helmets. hair(a) -> lower edge height, a = 0 front .. pi back."""
    rr = [r for r in kit.refine(rows, 3)]

    def at(z, a):
        z = max(rr[0][0], z)
        for i in range(len(rr) - 1):
            if z <= rr[i + 1][0] or i == len(rr) - 2:
                t = min(1.0, (z - rr[i][0]) / (rr[i + 1][0] - rr[i][0]))
                r = tuple(lerp(p, q, t) for p, q in zip(rr[i], rr[i + 1]))
                break
        e = 2 / (power or r[4])
        cy, d = (r[2] + r[3]) / 2, (r[3] - r[2]) / 2
        return V(((r[1] + off) * kit.spow(math.sin(a), e), cy - (d + off + (back if math.cos(a) < 0 else 0) *
                 max(0, -math.cos(a))) * kit.spow(math.cos(a), e), z))
    zt = rr[-1][0]
    m = 7
    rings, inner = [], []
    for j in range(m + 1):
        k = j / m
        ring = []
        for i in range(n):
            a = kit.TAU * i / n
            aa = a if a <= math.pi else kit.TAU - a
            z0 = hair(aa)
            z = lerp(z0, zt - 0.012, k ** 0.8)
            p = at(z, a)
            p.z += (off + top) * smooth(0.2, 1.0, k)
            if rim and j == 0:
                p += V((p.x, p.y, 0)).normalized() * rim
            ring.append(p)
        rings.append(ring)
    cen = V((0, 0.01, 0))
    r0 = [p + V((cen.x - p.x, cen.y - p.y, 0)).normalized() * thick + V((0, 0, thick * 0.5)) for p in rings[0]]
    g = stitch([r0] + rings, dome=0.8)
    g.tag = [("in" if (t == "cap" and i < len(g.f) - n) or i < n else ("trim" if i < 2 * n else "")) for i, t in
             enumerate(g.tag)]
    return g


def front(g):
    """Turn an open surface so that it faces forward."""
    s = 0.0
    for q in g.f:
        s += (g.v[q[1]] - g.v[q[0]]).cross(g.v[q[2]] - g.v[q[0]]).y
    if s > 0:
        g.f = [tuple(reversed(q)) for q in g.f]
    return g


def add_face(b, body, head_part, iris="teal", brow="hair_brown", skin="skin_tan", eye=(0.055, 0.116), size=(0.036, 0.027),
             tilt=6, brow_z=0.166, brow_w=0.040, brow_h=0.0095, brow_tilt=8, mouth=0.034, mouth_z=0.013, smile=0.004,
             white="white", lash=1.0, nose=(0.020, 0.030, 0.052), nose_z=0.045, ears=True, pupil="ink",
             iris_r=0.0, lid=0.2, ear_color=None, lips=None, tone=0.5, full=1.0, pop=0.12, lid_color=None, lid_tone=None, seg=16):
    """Eyes, brows, nose, mouth and ears on a skull part. Units are relative to the Head joint.

    The eyes are curved surfaces under lids with real thickness. The iris always reaches under the upper lid and down to
    the lower one: white above or below it makes a face stare. Only the upper lid has a dark lash line.
    lid: 0 wide open .. 1 closed. pop: how far the eyes stand out. tone: shade of the skin around the eyes and lips. full: thickness of the lips."""
    o = body["Head"]
    P = [head_part]
    tree, _ = b.bvh(P)
    tl = math.radians(tilt)
    ex, ez = eye

    def surf(x, z):
        hit = tree.ray_cast(V((x + o.x, o.y - 1, z + o.z)), V((0, 1, 0)))
        return hit[0].y - o.y if hit[0] else -0.12

    N, M = seg, seg * 3 // 4  # points round the eye and round the iris
    top, low = size[1] * (1 - 0.75 * lid), size[1] * 0.80

    def outline(grow=0.0, up=0.0):
        """Almond: the inner corner sits lower and is more pointed, the upper lid peaks a little inside the middle."""
        pts = []
        for i in range(N):
            a = kit.TAU * i / N
            c, s = math.cos(a), math.sin(a)
            x = (size[0] + grow) * kit.spow(c, 0.92)
            y = (top + grow + up) * abs(s) ** 0.85 * (1 - 0.10 * c) if s > 0 else -(low + grow) * abs(s) ** 1.15 * (1 + 0.12 * c)
            pts.append((x * math.cos(tl) - y * math.sin(tl) + ex, x * math.sin(tl) + y * math.cos(tl) + ez))
        return pts

    ring = outline()
    # plane through the rim of the eye; the eyeball bulges out of it
    m = [[0.0] * 4 for _ in range(3)]
    for x, z in ring:
        r_ = (1.0, x - ex, z - ez)
        for i in range(3):
            for j in range(3):
                m[i][j] += r_[i] * r_[j]
            m[i][3] += r_[i] * surf(x, z)
    q = Matrix([r[:3] for r in m]).inverted() @ V([r[3] for r in m])

    # pop 1: the eyeball stands in front of every part of the skull; small values keep it deep under the brow
    push = max(q[0] + q[1] * (lerp(ex, x, k) - ex) + q[2] * (lerp(ez, z, k) - ez) + 0.0045 - 0.0085 * (1 - k * k) + 0.0008 - surf(lerp(ex, x, k), lerp(ez, z, k))
               for x, z in ring for k in (0.0, 0.3, 0.6, 0.8, 0.97))

    def flat(x, z):
        return q[0] + q[1] * (x - ex) + q[2] * (z - ez) - pop * max(0.0, push)

    def reach(cx, cz, dx, dz, pts):
        """Distance from (cx, cz) to the outline along a direction."""
        best = 9.0
        for i in range(len(pts)):
            (ax, az), (bx, bz) = pts[i], pts[(i + 1) % len(pts)]
            rx, rz = bx - ax, bz - az
            den = dx * rz - dz * rx
            if abs(den) < 1e-12:
                continue
            t = ((ax - cx) * rz - (az - cz) * rx) / den
            s = ((ax - cx) * dz - (az - cz) * dx) / den
            if t > 0 and -1e-6 <= s <= 1 + 1e-6:
                best = min(best, t)
        return best

    def ball(x, z, eps=0.0):
        d = V((x - ex, z - ez, 0))
        k = min(1.0, d.length / reach(ex, ez, d.x / d.length, d.y / d.length, ring)) if d.length > 1e-6 else 0.0
        return V((x, flat(x, z) + 0.0045 - 0.0085 * (1 - k * k) - eps, z)) + o

    def disc(cx, cz, rings, n, eps, limit=0.98):
        """Fan and rings around a point, cut off at the lids. rings: radii from the inside out."""
        pts, faces, tags = [ball(cx, cz, eps)], [], []
        for k, r in enumerate(rings):
            for i in range(n):
                a = kit.TAU * i / n
                dx, dz = math.cos(a), math.sin(a)
                far = reach(cx, cz, dx, dz, ring) * limit * (1 - 0.05 * (len(rings) - 1 - k))
                r1 = min(r, far)
                pts.append(ball(cx + dx * r1, cz + dz * r1, eps))
        for i in range(n):
            j = (i + 1) % n
            faces.append((0, 1 + i, 1 + j))
            tags.append("")
            for k in range(1, len(rings)):
                a, c = 1 + (k - 1) * n, 1 + k * n
                faces.append((a + i, c + i, c + j, a + j))
                tags.append("rim" if k == len(rings) - 1 else "")
        g = Geo(pts, faces)
        g.tag = tags
        return front(g)

    kw = dict(name="eye", angle=180, ao=0.0, occlude=False)
    # eyeball: a fan of rings that is darker under the upper lid
    pts, faces = [ball(ex, ez)], []
    for k in (0.6, 1.0):
        pts += [ball(lerp(ex, x, k), lerp(ez, z, k)) for x, z in ring]
    for i in range(N):
        j = (i + 1) % N
        faces += [(0, 1 + i, 1 + j), (1 + i, 1 + N + i, 1 + N + j, 1 + j)]
    b.add(front(Geo(pts, faces)), white, "Head", mirror=True, shade=0.52, grad=("z", 0.16, -0.30) if iris else ("z", 0.10, -0.05), **kw)
    hi, lo = max(z for _, z in ring), min(z for _, z in ring)
    if iris:
        r = iris_r or 0.56 * (hi - lo)
        ix, iz = ex - 0.0035, (hi + lo) / 2 + 0.05 * (hi - lo)
        b.add(disc(ix, iz, (r * 0.62, r * 0.86, r), M, 0.0008), {"": iris, "rim": iris}, "Head", mirror=True,
              shade={"": 0.47, "rim": 0.10}, grad=("z", 0.30, -0.36), **kw)
        b.add(disc(ix, iz, (r * 0.50,), M - 2, 0.0016), pupil, "Head", mirror=True, shade=0.15, **kw)
        for s in (1, -1):  # both highlights sit on the same side, as if from one light
            for dx, dz, k in ((0.34, 0.36, 0.25), (-0.34, -0.42, 0.13)):
                g = disc(ix + s * dx * r, iz + dz * r, (k * r,), 6, 0.0024, 0.9)
                if s < 0:
                    g = front(Geo([V((2 * o.x - p.x, p.y, p.z)) for p in g.v], g.f))
                b.add(g, "white", "Head", shade=1.0, **kw)

    # lids: one closed ring of skin around the eye, thick above and thin below
    def lids(i):
        a = kit.TAU * i / N
        u = max(0.0, math.sin(a))
        if isinstance(lid_color, dict):  # painted: runs out towards both corners
            return u, 0.0045 + 0.0085 * u ** 0.7, 0.0004 + 0.0044 * u
        return u, 0.0080 + 0.0070 * u, 0.0006 + 0.0050 * u
    rows = [[], [], [], []]
    crease = outline(0.0040, 0.0010)
    for i in range(N):
        u, w, h = lids(i)
        x, z = ring[i]
        d = V((x - ex, z - ez, 0)).normalized()
        xo, zo = x + d.x * w, z + d.y * w
        # painted lids end in a clean line on the skin; the others and every lower lid run out under it
        sink = 0.0040 if u < 0.05 else -0.0007 if isinstance(lid_color, dict) else 0.0020
        rows[0].append(V((xo, surf(xo, zo) + sink, zo)) + o)
        xc, zc = crease[i]
        rows[1].append(V((xc, min(flat(xc, zc), surf(xc, zc)) - h, zc)) + o)
        rows[2].append(V((x, flat(x, z) - h * 0.9, z)) + o)
        xi, zi = x - d.x * 0.0012, z - d.y * 0.0012
        rows[3].append(V((xi, flat(xi, zi) + 0.0050, zi)) + o)
    pts = [p for r_ in rows for p in r_]
    faces, tags = [], []
    for k in range(3):
        for i in range(N):
            j = (i + 1) % N
            faces.append((k * N + i, k * N + j, (k + 1) * N + j, (k + 1) * N + i))
            tags.append("edge" if k == 2 else "" if i < N // 2 else "low")
    g = Geo(pts, faces)
    g.tag = tags
    front(g)
    lt = tone if lid_tone is None else lid_tone
    b.add(g, lid_color or skin, "Head", mirror=True, name="eye", angle=75 if not isinstance(lid_color, dict) else 180, ao=0.25, occlude=False,
          shade={"": lt - 0.05, "low": tone + 0.01, "edge": max(0.05, lt - 0.32)})
    # lash line along the edge of the upper lid, thicker towards the outer corner, with a short wing
    n = N // 2
    pts, faces = [], []
    for i in range(n + 1):
        x, z = ring[i]
        d = V((x - ex, z - ez, 0)).normalized()
        u = 1 - i / n  # 1 at the outer corner
        w = 0.0030 * lash * (0.22 + 0.78 * smooth(0.0, 0.75, u))
        _, _, h = lids(i)
        wing = 0.0065 * lash if i == 0 else 0.0
        x0, z0 = x - d.x * 0.0008, z - d.y * 0.0008
        x1, z1 = x + d.x * w + wing * 0.8, z + d.y * w + wing * 0.75
        pts += [V((x0, flat(x0, z0) - h - 0.0006, z0)) + o, V((x1, min(flat(x1, z1), surf(x1, z1)) - h - 0.0010, z1)) + o]
        if i:
            faces.append((2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1))
    b.add(front(Geo(pts, faces)), "ink", "Head", mirror=True, shade=0.30, **kw)

    if brow:
        bt = math.radians(brow_tilt)
        pts = []
        for u, h in ((-1, 0.75), (-0.45, 1.0), (0.25, 0.85), (0.75, 0.50), (1.1, 0.12)):
            x = ex + u * brow_w
            z = brow_z + u * brow_w * math.sin(bt) - 0.010 * max(0, u - 0.2) ** 2
            pts.append((V((x, surf(x, z) - 0.0015, z)) + o, (brow_h * h, 0.0068 * max(0.45, h))))
        g = sweep([p for p, _ in pts], [r_ for _, r_ in pts], sec=kit.section(6, 2.6), up=(0, -1, 0), sub=0)
        b.add(g, brow, "Head", mirror=True, name="brow", angle=60, ao=0.3)
    if nose:
        nw, nd, nh = nose
        # half width, how far it stands out of the face, height: from between the brows down to the lip
        prof = [(0.62, 0.00, nose_z + nh + 0.024), (0.50, 0.14, nose_z + nh * 0.78), (0.58, 0.50, nose_z + nh * 0.36),
                (0.88, 1.00, nose_z + 0.004), (1.0, 0.84, nose_z - 0.005), (0.66, 0.12, nose_z - 0.0115)]
        rings = []
        for w, d, z in prof:
            back = surf(0.0, z)
            rings.append([V((x * nw * w, max(back, surf(abs(x * nw * w), z)) + 0.002 - y * (nd * d + 0.003), z)) + o for x, y in NOSE])
        b.add(stitch(rings), skin, "Head", name="nose", angle=80, ao=0.35, shade=tone + 0.04)
    if mouth:
        cols = [(-1.0, 0.0), (-0.62, 0.72), (-0.22, 1.0), (0.0, 0.86), (0.22, 1.0), (0.62, 0.72), (1.0, 0.0)]
        pts, faces, tags = [], [], []
        for u, k in cols:
            x, zc = u * mouth, mouth_z + smile * abs(u) ** 1.7
            uh, lh = 0.0062 * full * k, 0.0088 * full * (1 - u * u) ** 0.7
            for z, out in ((zc + uh + 0.0008, 0.0002), (zc + uh * 0.45 + 0.0008, 0.0036 * full * k + 0.0012), (zc + 0.0008, 0.0006),
                           (zc - 0.0008, 0.0006), (zc - lh * 0.45 - 0.0008, 0.0052 * full * (1 - u * u) + 0.0012), (zc - lh - 0.0010, 0.0002)):
                pts.append(V((x, surf(x, z) - out - 0.0008, z)) + o)
        for i in range(len(cols) - 1):
            for k in range(5):
                a = i * 6 + k
                faces.append((a, a + 1, a + 7, a + 6))
                tags.append(("up", "up", "line", "low", "low")[k])
        g = Geo(pts, faces)
        g.tag = tags
        front(g)
        lc = lips or skin
        b.add(g, {"": lc, "line": lc}, "Head", name="mouth", angle=75, ao=0.0, occlude=False,
              shade={"up": (0.40 if lips else tone - 0.16), "low": (0.56 if lips else tone - 0.06), "line": 0.02})
        x = mouth * 1.02  # the corners: a short dark tuck
        b.strip(P, [(-x - 0.004, mouth_z + smile + 0.0025), (-x + 0.006, mouth_z + smile * 0.8)], [0.0006, 0.0014], lc, sub=0, eps=0.0022, shade=0.08, origin=(o.x, o.y - 1, o.z))
        b.strip(P, [(x - 0.006, mouth_z + smile * 0.8), (x + 0.004, mouth_z + smile + 0.0025)], [0.0014, 0.0006], lc, sub=0, eps=0.0022, shade=0.08, origin=(o.x, o.y - 1, o.z))
    if ears:
        g = sweep([(0.126, 0.012, 0.080), (0.140, 0.020, 0.095), (0.150, 0.030, 0.128), (0.140, 0.034, 0.150)],
                  [(0.010, 0.008), (0.020, 0.012), (0.024, 0.012), (0.010, 0.008)], n=7, up=(1, 0, 0))
        b.add(g.move(o.x, o.y, o.z), ear_color or skin, "Head", mirror=True, name="ear", angle=60, shade=0.48)


NOSE = [(-1, 0), (-0.62, 0.75), (0, 1.0), (0.62, 0.75), (1, 0), (0, -0.35)]


def add_hand(b, body, side="both", palm="skin_tan", finger=None, curl=1.0, spread=0.0, shade=0.5, back=None, thumb=None):
    """Chunky glove or hand. curl 1 = fist closed round the grip axis, 0 = open; or four values, first finger to last.
    thumb: its own curl, or its four points."""
    curls = curl if isinstance(curl, (tuple, list)) else (curl,) * 4
    thumb = curls[0] if thumb is None else thumb
    s = body.hand_s
    o = body["LeftHand"]
    finger = finger or palm
    g = sweep([(-0.02, 0, 0), (0.012, 0, 0.0), (0.045, 0, 0.002), (0.082, 0, 0.0), (0.098, 0, -0.003)],
              [(0.026, 0.022), (0.036, 0.025), (0.047, 0.027), (0.050, 0.024), (0.044, 0.017)],
              sec=kit.section(10, 2.8), up=(0, 0, 1))
    parts = [(g, palm)]
    for i in range(4):
        y = (-0.037 + 0.0247 * i)
        ln = (0.92, 1.0, 0.97, 0.82)[i]
        r = (0.0145, 0.015, 0.0145, 0.0130)[i]
        a = [(0.080, 0.004), (0.112, -0.002), (0.131, -0.030), (0.120, -0.062), (0.090, -0.070)]
        c = [(0.080, 0.002), (0.112, 0.001), (0.140, -0.004), (0.165, -0.014), (0.186, -0.027)]
        pts = []
        for k in range(5):
            x = lerp(c[k][0], a[k][0], curls[i])
            z = lerp(c[k][1], a[k][1], curls[i])
            x = 0.08 + (x - 0.08) * ln
            pts.append((x, y * (1 + spread * k * 0.35), z))
        parts.append((sweep(pts, [r * 0.95, r * 1.08, r * 1.05, r, r * 0.80], n=5, up=(0, 0, 1), dome=0.8), finger))
    th = [(0.022, -0.030, -0.004), (0.050, -0.058, -0.018), (0.082, -0.060, -0.044), (0.106, -0.040, -0.068)]
    to = [(0.022, -0.030, -0.004), (0.048, -0.062, -0.012), (0.080, -0.082, -0.020), (0.110, -0.092, -0.028)]
    pts = thumb if isinstance(thumb, (tuple, list)) else [tuple(lerp(q, p, thumb) for p, q in zip(a, c)) for a, c in zip(th, to)]
    parts.append((sweep(pts, [0.017, 0.0185, 0.0165, 0.011], n=5, up=(0, 0, 1), dome=0.8), finger))
    for i, (g, c) in enumerate(parts):
        g = g.scale(s).move(o.x, o.y, o.z)
        if side == "right":
            b.add(g, c, "LeftHand", shade=shade, mirror=True, both=False, name="hand", angle=50)
        else:
            b.add(g, c, "LeftHand", shade=shade, mirror=side == "both", name="hand", angle=50)


def add_boot(b, body, color="leather", sole="darkleather", shade=0.5, h=0.0, w=1.0, toe_up=0.0, point=0.0, length=1.0,
             toe=None):
    """Foot from heel to toe with a separate, slightly larger sole."""
    o = body["LeftFoot"]
    k = body.foot_s
    rows = [  # y, half width, top height
        (0.085, 0.034, 0.075), (0.070, 0.046, 0.115), (0.020, 0.050, 0.135), (-0.040, 0.052, 0.112),
        (-0.095, 0.058, 0.085), (-0.145, 0.055, 0.070), (-0.185, 0.038 * (1 - point), 0.050)]
    rings, sole_r = [], []
    for y, hw, t in rows:
        yy = (y * length if y < 0 else y) * k
        lift = toe_up * smooth(-0.08, -0.19, y)
        ring = []
        for x, z in [(-1, 0), (-1.02, 0.45), (-0.8, 0.8), (-0.35, 1), (0.35, 1), (0.8, 0.8), (1.02, 0.45), (1, 0)]:
            ring.append(V((o.x + x * hw * w * k, yy, 0.022 + lift + z * ((t - 0.022) * k + h))))
        rings.append(ring)
        sw = hw * w * k + 0.008
        ys = yy + (0.008 if y > 0.08 else (-0.010 if y < -0.18 else 0))
        sole_r.append([V((o.x + a * sw, ys, c + lift)) for a, c in [(-0.94, 0.0), (-1, 0.026), (1, 0.026), (0.94, 0.0)]])
    g = stitch(rings)
    if toe:
        g.tag = ["toe" if all(g.v[i].y < -0.09 * k for i in q) else t for q, t in zip(g.f, g.tag)]
        color = {"": color, "toe": toe}
    b.add(g, color, body.w_foot, shade=shade, mirror=True, name="boot", angle=55)
    b.add(stitch(sole_r), sole, body.w_foot, shade=0.45, mirror=True, name="boot", angle=30)


def leg_rows(body, thigh=0.085, knee=0.058, calf=0.062, ankle=0.042, top=None, bottom=0.10, bulge=0.012):
    """Trouser leg as sweep input: points and radii from hip to ankle."""
    u, k, a = body["LeftUpperLeg"], body["LeftLowerLeg"], body["LeftFoot"]
    top = top if top is not None else u.z + 0.03
    pts = [
        (V((u.x * 0.92, 0.005, top)), thigh * 0.98), (u.lerp(k, 0.22), thigh), (u.lerp(k, 0.55), lerp(thigh, knee, 0.55)),
        (u.lerp(k, 0.86), knee * 1.04), (k + V((0, -0.004, 0)), knee * 1.03), (k.lerp(a, 0.13), knee),
        (k.lerp(a, 0.36) + V((0, bulge, 0)), calf), (k.lerp(a, 0.7), lerp(calf, ankle, 0.6)), (V((a.x, a.y, bottom)), ankle)]
    return [p for p, _ in pts], [r for _, r in pts]


def under(g, color, shade, coat, lo, hi):
    """Gives the back of a body part the colour of the coat over it, between two heights."""
    def mid(q, k):
        return sum(g.v[i][k] for i in q) / len(q)
    g.tag = ["seat" if mid(q, 1) > 0.012 and lo < mid(q, 2) < hi else "" for q in g.f]
    return {"": color, "seat": coat}, {"": shade, "seat": 0.40}


def add_legs(b, body, color, n=10, shade=0.5, seat=None, boots=0.0, **kw):
    """seat: (colour, height) for the back of the thighs under a coat, so that a stride that pushes through it does not show.
    boots: nothing is built below this height, because high boots cover it."""
    p, r = leg_rows(body, **kw)
    g = sweep(p, r, sec=kit.section(n, 2.3), up=(0, -1, 0))
    keep = [i for i, q in enumerate(g.f) if max(g.v[k].z for k in q) > boots]
    g.f, g.tag = [g.f[i] for i in keep], [g.tag[i] for i in keep]
    for k in range(0, len(g.v) - len(g.v) % n, n):  # the lowest ring that is left goes inside the boot
        ring = g.v[k:k + n]
        if max(q.z for q in ring) < boots:
            c = sum(ring, V((0, 0, 0))) / n
            g.v[k:k + n] = [V((lerp(c.x, q.x, 0.75), lerp(c.y, q.y, 0.75), q.z)) for q in ring]
    if seat:
        color, shade = under(g, color, shade, seat[0], seat[1], 9)
    b.add(g, color, body.w_leg, shade=shade, mirror=True,
          name="legs", angle=60, grad=("z", -0.08, 0.04))


def add_arms(b, body, color, r0=0.062, r1=0.050, r2=0.046, r3=0.034, n=10, shade=0.5, start=-0.05, end=0.0, fore=None,
             split=None, stop=None, both=True):
    """Sleeve or bare arm from inside the torso to the wrist. `fore` colours the part past the elbow, `stop` ends it where a glove begins.
    both=False: only the left one."""
    s, e, w = body["LeftUpperArm"], body["LeftLowerArm"], body["LeftHand"]
    xs = [(s.x + start, r0 * 0.9), (s.x + 0.005, r0), (lerp(s.x, e.x, 0.35), lerp(r0, r1, 0.35) * 1.03),
          (lerp(s.x, e.x, 0.72), r1), (e.x - 0.028, r1 * 0.97), (e.x, r1), (e.x + 0.028, r1 * 0.98),
          (lerp(e.x, w.x, 0.38), r2 * 1.04), (lerp(e.x, w.x, 0.75), lerp(r2, r3, 0.7)), (w.x + end, r3)]
    if stop is not None:
        i = next(i for i, q in enumerate(xs) if q[0] > stop)
        (x0, a), (x1, c) = xs[i - 1], xs[i]
        xs = xs[:i] + [(stop, lerp(a, c, (stop - x0) / (x1 - x0)))]
    pts = [(x, 0.012 * (1 - min(1, abs(x - e.x) / 0.2)), s.z) for x, _ in xs]
    g = sweep(pts, [r for _, r in xs], n=n, up=(0, 0, 1))
    if fore:
        cut = split if split is not None else e.x
        g.tag = ["fore" if sum(g.v[i].x for i in q) / len(q) > cut else "" for q in g.f]
        color = {"": color, "fore": fore}
    b.add(g, color, body.w_arm, shade=shade, mirror=both, name="arms", angle=60)


def ring_plate(cx, cy, z0, z1, rx, ry, a0, a1, n=6, m=3, thick=0.012, flare=0.0, bulge=0.0, border=1, p=2.2, bw=0.10,
               bv=0.12, back=False, edge=None):
    """Curved plate wrapped round a vertical ellipse from angle a0 to a1 (degrees, 0 = front, + = left).
    edge(u) moves the lower rim, for points and scallops."""
    e = 2 / p

    def fn(u, v):
        a = math.radians(lerp(a0, a1, u))
        k = 1 + flare * v + bulge * math.sin(math.pi * v)
        z = lerp(z1, z0 + (edge(u) if edge else 0), v)
        return (cx + rx * k * kit.spow(math.sin(a), e), cy - ry * k * kit.spow(math.cos(a), e), z)
    return patch(fn, n, m, thick, border, bw=bw, bv=bv, away=(cx, cy, (z0 + z1) / 2), back=back)


def dome_plate(c, r, el0, el1, az0, az1, nu=8, nv=4, thick=0.014, border=1, axis=(1, 0, 0), up=(0, 0, 1), bw=0.0,
               bv=0.14, back=False, fn=None):
    """Patch of an ellipsoid around `axis`: el = angle from the axis, az = angle round it (0 = up)."""
    m = kit.frame((0, 0, 0), axis, up).to_3x3()
    c = V(c)

    def f(u, v):
        el, az = math.radians(lerp(el0, el1, v)), math.radians(lerp(az0, az1, u))
        p = V((math.sin(el) * math.cos(az) * r[0], math.sin(el) * math.sin(az) * r[1], math.cos(el) * r[2]))
        return c + m @ (fn(p, u, v) if fn else p)
    return patch(f, nu, nv, thick, border, bw=bw, bv=bv, away=c, back=back)


def feather(length=0.12, width=0.045, ridge=0.010, bend=0.0, blunt=0.0):
    """Leaf-like plume along +Z with a raised spine on -Y. 12 triangles. Tags: '', 'tip', 'back'."""
    L, w = length, width / 2
    y = lambda t: bend * t * t
    v = [(0, 0, 0), (-w, y(.35), .35 * L), (w, y(.35), .35 * L), (-w * .82, y(.74), .74 * L), (w * .82, y(.74), .74 * L),
         (w * blunt, y(1), L), (0, y(.35) - ridge, .35 * L), (0, y(.74) - ridge * .9, .74 * L)]
    f = [(0, 6, 1), (0, 2, 6), (1, 6, 7, 3), (6, 2, 4, 7), (3, 7, 5), (7, 4, 5), (0, 1, 3, 5, 4, 2)]
    return Geo(v, f, ["", "", "", "", "tip", "tip", "back"]).outward()


def along(p, d, n, g):
    """Place geometry built along +Z (front -Y) at p pointing to d with its front facing n."""
    x = V(d).cross(V(n))
    return g.xf(kit.frame(p, d, x if x.length > 1e-6 else None))


def lock(pts, r, n=6, flat=0.6, sub=1, up=(0, -1, 0), sec=None):
    """Tapered curl of hair. r = widths per point."""
    return sweep(pts, [(q, q * flat) for q in r], n=n, sec=sec, up=up, sub=sub, dome=0.6)


def add_neck(b, body, color, r=(0.062, 0.054, 0.056), shade=0.42):
    n, h = body["Neck"].z, body["Head"].z
    b.add(sweep([(0, 0.004, n - 0.05), (0, -0.002, (n + h) / 2 - 0.01), (0, -0.008, h + 0.04)], r, n=10, up=(0, 1, 0)), color,
          body.w_neck, name="head", shade=shade)


# ------------------------------------------------------------------ pose solver

class Human(Skeleton):
    """High level channels: hips hipsR spine chest neck head | fL fR fLr fRr kL kR toeL toeR |
    Rp Ru Rf Rw Re (right hand: position, thumb dir, finger dir, world weight, elbow pole) and L* |
    Wp Wu Wf Ww (free weapon) with Ron/Lon (hand on haft 0..1) at offsets Rd/Ld | shL shR | Apos Arot.
    Hand and weapon positions are written for the 1.8 m base body and scale with chest height."""

    def __init__(self, body, cloth=None, weapon_driven=False, hooks=None, haft=None):
        iks = {}
        for s, x in (("Left", 1), ("Right", -1)):
            iks[s + "Hand"] = (s + "UpperArm", s + "LowerArm", (0, 1, 0))
            iks[s + "Foot"] = (s + "UpperLeg", s + "LowerLeg", (0, -1, 0))
        super().__init__(body.b, iks, dict(chain=CLOTH, anchor="Chest", **(cloth or {})) if "anchor" not in (cloth or {})
                         else dict(chain=CLOTH, **cloth))
        self.body, self.driven, self.hooks = body, weapon_driven, hooks or {}
        self.haft = haft  # points of a driven weapon kept above ground: heights on the shaft, or (y, z) for blade corners

    def solve(self, p, over=None):
        B = self.body
        q = {}
        for src, dst in (("hipsR", "Hips"), ("spine", "Spine"), ("chest", "Chest"), ("neck", "Neck"), ("head", "Head")):
            if src in p:
                q[dst] = p[src]
        if "hips" in p:
            q["Hips@"] = p["hips"]
        if "root" in p:
            q["Root"] = p["root"]
        if "Rs" in p:
            q["WeaponRight*"] = p["Rs"]
        torso = super().solve(q)
        cr, cp, _ = torso["Chest"]
        c0 = self.bones["Chest"][0]
        k = B.k

        def place(pos, ww):
            pos = V(pos) * k
            a = cp + cr @ (pos - c0)
            return a.lerp(pos, ww)

        def turn(d, ww):
            d = V(d)
            return (cr @ d).lerp(d, ww).normalized()
        W = None
        if self.driven and "Wp" in p:
            ww = p.get("Ww", (0,))[0]
            wp = place(p["Wp"], ww)
            wm = weapon_frame(turn(p["Wu"], ww), turn(p["Wf"], ww))
            if self.haft:  # the shaft may touch the ground but not enter it
                low = min((wp + wm @ V((0, *(h if isinstance(h, tuple) else (0, h))))).z for h in self.haft)
                wp = wp + V((0, 0, max(0.0, 0.012 - low)))
            W = (wp, wm)
        over = dict(over or {})
        for s, x in (("Right", -1), ("Left", 1)):
            c = s[0]
            ww = p.get(c + "w", (0,))[0]
            rest = weapon_frame((0, -1, 0), (x, 0, 0))
            sh = self.bones[s + "UpperArm"][0]
            shw = cp + cr @ (sh - c0)
            on = p.get(c + "on", (1.0 if W and c == "R" else 0.0,))[0]
            pos = rot = None
            if c + "p" in p:
                pos = place(p[c + "p"], ww)
                rot = weapon_frame(turn(p[c + "u"], ww), turn(p[c + "f"], ww))
            if W and on > 0:
                ox, oy = p.get(c + "o", (0.0, 0.0))  # grip offset beside the haft (gun fore-ends)
                hp = W[0] + W[1] @ V((ox, oy, p.get(c + "d", (0.0,))[0])) * k
                u = W[1].col[2]
                f = hp - shw
                free = p.get(c + "free", (1.0,))[0]  # 1: the wrist turns freely round the haft, 0: locked to it
                f = (f - u * f.dot(u)) * 1.6 * free - W[1].col[1] * lerp(1.0, 0.12, free)
                m = weapon_frame(u, f)
                if pos is None or on >= 0.999:
                    pos, rot = hp, m
                else:
                    pos = pos.lerp(hp, on)
                    rot = rot.to_quaternion().slerp(m.to_quaternion(), on).to_matrix()
            if pos is None:
                continue
            delta = rot @ rest.transposed()
            hand0, grip = self.bones[s + "Hand"][0], B.grip[s]
            if W and c == "R" and on >= 0.999:  # a weapon further away than the arm is long comes back into the hand
                arm = sum((self.bones[s + b_][0] - self.bones[s + a_][0]).length for a_, b_ in (("UpperArm", "LowerArm"), ("LowerArm", "Hand")))
                d = pos - delta @ (grip - hand0) - shw
                far = d.length - arm - 0.012
                if far > 0:
                    pos = pos - d.normalized() * far
                    W = (W[0] - d.normalized() * far, W[1])
            hp = pos - delta @ (grip - hand0)
            q[s + "Hand>"] = tuple(hp)
            q[s + "Hand>m"] = delta
            q[s + "Hand>t"] = (0.45,)
            pole = p.get(c + "e", (x * 0.55, 0.55, -0.75))
            q[s + "Hand>p"] = tuple(cr @ V(pole))
            # clavicle follows raised or reaching arms
            v = (cr.transposed() @ (hp - shw)).normalized()
            if v.z < 0:
                v.z *= 0.2
            d = V((x, 0, 0)).rotation_difference(v.normalized())
            d = Quaternion().slerp(d, 0.24)
            add = euler(p["sh" + c]) if "sh" + c in p else I3

            def shoulder(out, pose, d=d, s=s, add=add):
                r, h, _ = out["Chest"]
                return r @ d.to_matrix() @ add, h + r @ (self.bones[s + "Shoulder"][0] - c0), V((1, 1, 1))
            over[s + "Shoulder"] = shoulder
        for s, x in (("Left", 1), ("Right", -1)):
            c = s[0]
            off = p.get("f" + c, (0, 0, 0))
            r = p.get("f" + c + "r", (0, 0, 0))
            foot = self.bones[s + "Foot"][0]
            tgt = foot + V(off) * k if "a" + c not in p else foot + V(p["a" + c])  # aL/aR: metres, for steps that must keep up with the ground
            pl = None
            if "kn" + c in p:  # kneeling: (sideways, +1 behind / -1 in front of the hip, height of the knee, turn of the shin); the shin lies on the ground
                dx, back, kz, turn_ = p["kn" + c]
                rh, ph_, _ = torso["Hips"]
                j = ph_ + rh @ (self.bones[s + "UpperLeg"][0] - self.bones["Hips"][0])
                l1 = (self.bones[s + "LowerLeg"][0] - self.bones[s + "UpperLeg"][0]).length
                l2 = (foot - self.bones[s + "LowerLeg"][0]).length
                kn = V((j.x + dx, j.y + back * math.sqrt(max(0.0, l1 * l1 - (j.z - kz) ** 2 - dx * dx)), kz))
                tgt = kn + V((math.sin(math.radians(turn_)), math.cos(math.radians(turn_)), 0.02)).normalized() * l2
                pl = kn - (j + tgt) / 2
            # sole contact: heel, ball and toe tip never sink into the ground
            toe = self.bones[s + "Toes"][0]
            tr = p.get("toe" + c, (0,))
            rf = euler(r)
            rt = rf @ euler((tr[0], 0, 0))
            ball = V((toe.x, toe.y, 0.0))
            tip = V((toe.x, foot.y - 0.185 * B.foot_s, 0.0))
            pts = [tgt + rf @ (V((foot.x, 0.085 * B.foot_s, 0.0)) - foot), tgt + rf @ (ball - foot), tgt + rf @ (toe - foot) + rt @ (tip - toe)]
            tgt.z += max(0.0, -0.004 - min(q_.z for q_ in pts))
            q[s + "Foot>"] = tuple(tgt)
            q[s + "Foot>r"] = r
            yaw = math.radians(r[1]) * 0.7
            pl = pl or (V(p["k" + c]) if "k" + c in p else V((x * 0.16 + math.sin(yaw), -math.cos(yaw), 0)))
            q[s + "Foot>p"] = tuple(pl)
            q[s + "Toes"] = p.get("toe" + c, (0, 0, 0)) if len(p.get("toe" + c, (0,))) == 3 else (p["toe" + c][0], 0, 0) \
                if "toe" + c in p else (0, 0, 0)
        if W:
            rest = weapon_frame((0, -1, 0), (-1, 0, 0))
            ws = max(0.001, p.get("Ws", (1.0,))[0])  # 0: the weapon has been thrown
            over["WeaponRight"] = lambda out, pose: (W[1] @ rest.transposed(), W[0], V((ws, ws, ws)))
        for s, x in (("Left", 1), ("Right", -1)):
            c = s[0]
            w = p.get(c + "qw", (0.0,))[0]  # a weapon that slips out of the hand: Lq/Lqu/Lqf is where it comes to lie
            if w <= 0 or (W and c == "R"):
                continue

            def loose(out, pose, s=s, x=x, c=c, w=w):
                r, h, _ = out[s + "Hand"]
                there = weapon_frame(p[c + "qu"], p[c + "qf"]) @ weapon_frame((0, -1, 0), (x, 0, 0)).transposed()
                pos = h + r @ (B.grip[s] - self.bones[s + "Hand"][0])
                return r.to_quaternion().slerp(there.to_quaternion(), w).to_matrix(), pos.lerp(V(p[c + "q"]), w), V((1, 1, 1))
            over["Weapon" + s] = loose
        for bone, fn in self.hooks.items():
            over[bone] = lambda out, pose, fn=fn: fn(self, out, p)
        return super().solve(q, over)
