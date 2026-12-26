"""Shared parts of the monster scripts: a skeleton whose feet are placed by their contact point, and gait curves."""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "characters"))
from mathutils import Matrix, Vector as V  # noqa: E402

import kit  # noqa: E402
import rig  # noqa: E402
from kit import lerp, smooth  # noqa: E402
from rig import Clip, Skeleton, euler  # noqa: E402

S, C, TAU = math.sin, math.cos, math.tau


def mix(*ds, **kw):
    out = {}
    for d in ds:
        out.update(d)
    out.update(kw)
    return out


def add3(p, k, d):
    a = p.get(k, (0, 0, 0))
    p[k] = tuple(x + y for x, y in zip(a, d))


class Beast(Skeleton):
    """Extra channels: "<leg>" moves the toe contact point from its rest place, "<leg>r" turns the foot around it,
    "<leg>p" bends the knee another way. hook(pose) may rewrite the pose first."""

    def __init__(self, bones, legs=None, hook=None, cloth=None):
        self.legs, self.hook = legs or {}, hook
        super().__init__(bones, {foot: (up, lo, pole) for foot, up, lo, pole, _ in self.legs.values()}, cloth)

    def solve(self, pose, over=None):
        q = dict(pose)
        if self.hook:
            self.hook(self, q)
        for n, (foot, up, lo, pole, toe) in self.legs.items():
            d, r = V(q.pop(n, (0, 0, 0))), q.pop(n + "r", (0, 0, 0))
            m = euler(r)
            q[foot + ">"] = tuple(V(toe) + d + m @ (self.bones[foot][0] - V(toe)))
            q[foot + ">r"] = r
            if n + "p" in q:
                q[foot + ">p"] = q.pop(n + "p")
        roll, lift = q.get("roll", (0,))[0], q.get("lift", (0,))[0]
        out = super().solve({k: v for k, v in q.items() if k.rstrip("@*") in self.bones or ">" in k}, over)
        if roll or lift:  # topple the finished pose over its side: "side" is the half width it lies on
            g = Matrix.Rotation(math.radians(roll), 3, "Y")
            side, back = q.get("side", (0.15,))[0], q.get("slide", (0,))[0]
            piv = V((side, 0, 0))
            for k in self.bones:
                r, p, sc = out[k]
                out[k] = (g @ r, g @ (p - piv) + piv + V((back, 0, lift)), sc)
        return out


def step(ph, stance, stride, lift, push=0.0, tip=30):
    """Foot path of one leg over a cycle: (y, z, pitch); planted for `stance` of it. -Y is forward."""
    ph %= 1.0
    if ph < stance:
        u = ph / stance
        return lerp(-stride, stride, u) + push, 0.0, tip * 0.9 * smooth(0.6, 1.0, u)
    u = (ph - stance) / (1 - stance)
    e = u * u * (3 - 2 * u)
    return lerp(stride, -stride, e) + push, lift * S(math.pi * u ** 0.8), lerp(tip * 0.9, tip * 1.8, S(math.pi * min(1, u * 1.4))) * (1 - smooth(0.55, 1.0, u))


def along_y(stops):
    """Weights for a body running along Y: stops = [(bone, y), ...] from front (small y) to back."""
    def w(p):
        if p.y <= stops[0][1]:
            return {stops[0][0]: 1.0}
        for (a, ya), (b, yb) in zip(stops, stops[1:]):
            if p.y <= yb:
                t = smooth(0.15, 0.85, (p.y - ya) / (yb - ya))
                return {a: 1 - t, b: t} if a != b else {a: 1.0}
        return {stops[-1][0]: 1.0}
    return w


def limb(pts, bones, blend=0.05):
    """Weights along a jointed limb: pts are the joints, bones the segment between each pair."""
    pts = [V(q) for q in pts]

    def w(p):
        best = None
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            d = b - a
            t = (p - a).dot(d) / d.length_squared
            q = a + d * min(1, max(0, t))
            e = (p - q).length
            if best is None or e < best[0]:
                best = (e, i, t, d.length)
        _, i, t, ln = best
        out = {bones[i]: 1.0}
        k = blend / ln
        if i + 1 < len(bones) and t > 1 - k:
            x = 0.5 * smooth(1 - k, 1.0 + 1e-6, t)
            out = {bones[i]: 1 - x, bones[i + 1]: x}
        elif i > 0 and t < k:
            x = 0.5 * (1 - smooth(0, k, t))
            out = {bones[i]: 1 - x, bones[i - 1]: x}
        return out
    return w
