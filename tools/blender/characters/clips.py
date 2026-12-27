"""Animation clips. Body templates are shared; stances, attacks, casts and victories are per character.

Positions are metres on the 1.8 m base body (hands hang at about x 0.3, z 0.8; shoulders at z 1.3) in chest space
unless the matching *w channel is 1 (world). See rig.py / humanoid.Human for the channel names.
"""
import math

from mathutils import Vector as V

from kit import lerp, smooth
from rig import Clip, Track

S, C, PI = math.sin, math.cos, math.pi


def mix(*ds, **kw):
    out = {}
    for d in ds:
        out.update(d)
    out.update(kw)
    return out


def add3(p, k, d):
    a = p.get(k, (0, 0, 0))
    p[k] = tuple(x + y for x, y in zip(a, d))


STAND = dict(hips=(0, 0, -0.035), hipsR=(0, 0, 0), spine=(2, 0, 0), chest=(2, 0, 0), neck=(0, 0, 0), head=(0, 0, 0),
             fL=(0.03, -0.06, 0), fR=(-0.03, 0.07, 0), fLr=(0, 8, 0), fRr=(0, -18, 0), toeL=(0, 0, 0), toeR=(0, 0, 0))


def idle(I, dur=2.4, sway=1.0, amp=1.0, extra=None):
    def fn(t, p):
        a = 2 * PI * t / dur
        add3(p, "hips", (0.016 * sway * S(a), 0, -0.015 * amp * (1 - C(a)) * 0.8))
        add3(p, "hipsR", (0, 1.2 * sway * S(a), 1.5 * sway * S(a)))
        add3(p, "spine", (1.6 * amp * S(a - 0.4), 0, -1.2 * sway * S(a)))
        add3(p, "chest", (-3.4 * amp * S(a - 0.7), 1.8 * sway * S(a - 0.2), 0))
        add3(p, "head", (2.6 * amp * S(a - 1.1), 4.5 * sway * S(a - 0.9), 1.2 * sway * S(a - 0.5)))
        for k, s in (("Rp", -1), ("Lp", 1), ("Wp", 0)):
            if k in p:
                add3(p, k, (0.007 * s * S(a - 0.6), 0, 0.018 * amp * S(a - 0.9)))
        if extra:
            extra(t, a, p)
    return Clip("Idle", dur, [(0, I)], loop=True, fn=fn, wind=(0, 0.5, 0))


def hermite(keys, m0, m1, u):
    """Smooth curve through [(u, tuple)] with given slopes at both ends."""
    n = len(keys)
    i = next((j for j in range(n - 2) if u <= keys[j + 1][0]), n - 2)

    def slope(j):
        if j == 0 or j == n - 1:
            return m1 if j else m0
        (u0, a), (u1, b_), (u2, c) = keys[j - 1:j + 2]
        w = (u1 - u0) / (u2 - u0)
        return tuple((1 - w) * (y - x) / (u1 - u0) + w * (z - y) / (u2 - u1) for x, y, z in zip(a, b_, c))
    (ua, a), (ub, b_) = keys[i], keys[i + 1]
    h, k = ub - ua, (u - ua) / (ub - ua)
    c0, c1, c2, c3 = 2 * k ** 3 - 3 * k * k + 1, k ** 3 - 2 * k * k + k, -2 * k ** 3 + 3 * k * k, k ** 3 - k * k
    return tuple(c0 * x + c1 * h * mx + c2 * y + c3 * h * my for x, mx, y, my in zip(a, slope(i), b_, slope(i + 1)))


def ankle(ball, pitch, foot=1.0):
    """(y, height above its rest height) of the ankle while the ball of the foot stands at y = ball."""
    a, b, c, s = 0.02 + 0.10 * foot, 0.105, C(math.radians(pitch)), S(math.radians(pitch))
    return ball + a * c - b * s, max(0.0, b * c + a * s - b)


def run(I, carry, speed, dur=16 / 30, stance=0.2, land=-0.40, leg=1.0, lean=13, lift=1.0, bounce=0.030, low=-0.075, twist=12, swing="", swing_amp=1.0,
        narrow=0.05, head_up=9, extra=None, roll=3.0, wind=9.0, foot=1.0, wide=0.0, tip=98):
    """In-place run that covers `speed` metres per second at playback 1.0. The left foot strikes at t = 0 and its ball then travels
    back exactly as fast as the ground, from `land` metres in front of the hips. `tip`: how far the swinging foot may point down (degrees). `swing`: which hands ('L', 'R', 'LR') pump freely."""
    travel = speed * dur * stance

    def planted(u):
        heel = smooth(0.30, 1.0, u)
        pitch = lerp(5, 0, smooth(0, 0.25, u)) + 52 * heel
        return ankle(land + travel * u, pitch, foot) + (pitch, -46 * heel)
    y0, z0, p0, _ = planted(1.0)
    y1, z1, p1, _ = planted(0.0)
    v = speed * dur * (1 - stance)  # ground speed per unit of the swing phase
    q = leg
    keys = [(0.0, (y0, z0, p0)), (0.17, (y0 + 0.17 * q, z0 + 0.19 * lift * q, 84)), (0.36, (0.30 * q, 0.40 * lift * q, 98)), (0.56, (-0.10 * q, 0.36 * lift * q, 62)),
            (0.74, (-0.40 * q, 0.31 * lift * q, 20)), (0.88, (y1 - 0.13 * q, 0.150 * lift * q, -4)), (1.0, (y1, z1, p1))]
    m0, m1 = (v, 1.6 * dur, 120.0), (v, -1.5 * dur, 30.0)

    def step(ph):
        ph %= 1.0
        if ph <= stance:
            return planted(ph / stance)
        u = (ph - stance) / (1 - stance)
        y, z, pitch = hermite(keys, m0, m1, u)
        pitch = min(pitch, lerp(p0, tip, smooth(0, 0.12, u))) if tip < 98 else pitch
        return y, max(z, 0.0), pitch, lerp(-46, 0, smooth(0, 0.22, u)) + 14 * smooth(0.6, 0.95, u) * (1 - smooth(0.95, 1.0, u))

    def fn(t, p):
        ph = t / dur
        a = 2 * PI * ph
        for c, off, x in (("L", 0.0, 1), ("R", 0.5, -1)):
            y, z, pitch, toe = step(ph + off)
            p["a" + c] = (-x * narrow, y, z)
            p["f" + c + "r"] = (pitch, x * 4, 0)
            p["toe" + c] = (toe, 0, 0)
            p["k" + c] = (x * 0.10, -1, 0)
        b = C(2 * (a - 2 * PI * stance * 0.55))  # lowest in the middle of the contact, highest in the middle of the flight
        p["hips"] = (0.012 * S(a + 0.5), -0.02, low - bounce * b)
        p["hipsR"] = (lean * 0.45, -twist * C(a), -roll * S(a + 0.4))
        add3(p, "spine", (lean * 0.35 + 1.5 * b, twist * 0.8 * C(a - 0.15), roll * 0.6 * S(a + 0.4)))
        add3(p, "chest", (lean * 0.30, twist * 1.15 * C(a - 0.25), roll * 0.5 * S(a + 0.2)))
        add3(p, "neck", (-head_up * 0.4, -twist * 0.4 * C(a - 0.25), 0))
        add3(p, "head", (-head_up * 0.7 + 1.8 * C(2 * a - 1.2), -twist * 0.5 * C(a - 0.25), 0))
        for c, x, sg in (("L", 1, -1), ("R", -1, 1)):
            if c in swing:
                s = sg * C(a - 0.12) * swing_amp  # opposite to the leg on the same side
                f = max(0.0, s)
                p[c + "p"] = (x * (0.330 - 0.11 * f), 0.02 - 0.32 * s, 0.94 + 0.20 * f + 0.06 * max(0, -s))
                p[c + "f"] = (-x * 0.25 * f, -0.75 - 0.2 * s, 0.15 + 0.75 * f)
                p[c + "u"] = (-x * 0.35, -0.35 * f + 0.3, 0.9)
                p[c + "e"] = (x * 0.75, 1.0, -0.15)
            elif c + "p" in p:
                add3(p, c + "p", (x * wide, 0.020 * C(a), 0.020 * C(2 * a - 1.4)))
        if "Wp" in p:
            add3(p, "Wp", (0, 0.03 * C(a), 0.026 * C(2 * a - 1.4)))
            add3(p, "Wu", (0.06 * C(a), 0.07 * C(2 * a - 1.0), 0))
        if extra:
            extra(t, a, p)
    base = mix(I, carry)
    for k in ("spine", "chest", "neck", "head"):
        base[k] = carry.get(k, (0, 0, 0))
    out = Clip("Run", dur, [(0, base)], loop=True, fn=fn, wind=(0, wind, 0))
    out.speed, out.loose = speed, 0.72
    return out


def jump(I, up, dur=0.5, reach=None):
    """Short dip, one fully stretched frame at take-off, tuck. Ends in the rising pose that Fall continues from.
    `reach`: hands thrown up at take-off."""
    return Clip("Jump", dur, [
        (0.0, mix(I)),
        (0.05, mix(hips=(0, 0.02, -0.14), hipsR=(14, 0, 0), spine=(9, 0, 0), chest=(7, 0, 0), head=(-14, 0, 0),
                   fL=(0.03, -0.07, 0), fR=(-0.03, 0.09, 0), fLr=(0, 6, 0), fRr=(6, -10, 0), toeL=(0, 0, 0), toeR=(-6, 0, 0))),
        (0.10, mix(up, reach or {}, hips=(0, -0.03, 0.075), hipsR=(2, 0, 0), spine=(-8, 0, 0), chest=(-10, 0, 0), head=(4, 0, 0),
                   fL=(0.0, 0.06, 0.10), fR=(0.0, 0.15, 0.10), fLr=(60, 4, 0), fRr=(62, -6, 0), toeL=(-26, 0, 0), toeR=(-26, 0, 0))),
        (0.17, mix(up, reach or {}, hips=(0, -0.02, 0.06), hipsR=(4, 0, 0), spine=(-5, 0, 0), chest=(-8, 0, 0), head=(6, 0, 0),
                   fL=(0.0, 0.02, 0.15), fR=(0.0, 0.17, 0.11), fLr=(50, 4, 0), fRr=(60, -6, 0), toeL=(-14, 0, 0), toeR=(-18, 0, 0))),
        (0.34, mix(up, hips=(0, 0, 0.02), hipsR=(8, 0, 0), spine=(4, 0, 0), chest=(0, 0, 0), head=(2, 0, 0),
                   fL=(-0.02, -0.17, 0.36), fR=(0.0, 0.17, 0.14), fLr=(18, 4, 0), fRr=(56, -6, 0), toeL=(0, 0, 0))),
        (dur, mix(up, hips=(0, 0, 0.02), hipsR=(8, 0, 0), spine=(3, 0, 0), chest=(0, 0, 0), head=(4, 0, 0),
                  fL=(-0.01, -0.15, 0.32), fR=(0.0, 0.20, 0.17), fLr=(16, 4, 0), fRr=(52, -6, 0), toeR=(-8, 0, 0))),
    ], lag={"head": 0.02, "chest": 0.01})


def fall(I, air, dur=0.8):
    """The legs have changed places since Jump; free arms paddle once for balance while the torso rocks."""
    def fn(t, p):
        a = 2 * PI * t / dur
        add3(p, "fL", (0, 0.065 * S(a), 0.035 * C(a)))
        add3(p, "fR", (0, -0.065 * S(a), -0.035 * C(a)))
        add3(p, "hipsR", (-1.8 * C(a), 0, 1.5 * S(a)))
        add3(p, "spine", (-1.4 * C(a - 0.2), 0, 0))
        add3(p, "chest", (-1.5 * C(a - 0.4), 2.2 * C(a), 1.8 * S(a - 0.3)))
        add3(p, "head", (3.0 * C(a - 0.7), 0, 0))
        for c, x in (("R", -1), ("L", 1)):
            if c + "p" in p:
                q = a + (0 if x > 0 else 0.9)
                add3(p, c + "p", (0.020 * x * C(q), 0.075 * S(q), 0.070 * C(q)))
        if "Wp" in p:
            add3(p, "Wp", (0, 0.020 * S(a), 0.030 * C(a - 0.5)))
            add3(p, "Wu", (0.05 * S(a), 0.05 * C(a), 0))
    base = mix(I, dict(hips=(0, 0, 0.02), hipsR=(6, 0, 0), spine=(2, 0, 0), chest=(-2, 0, 0), head=(10, 0, 0),
                       fL=(0.03, 0.17, 0.12), fR=(-0.04, -0.19, 0.24), fLr=(46, 6, 0), fRr=(14, -8, 0), toeL=(-14, 0, 0),
                       toeR=(0, 0, 0)), air)
    return Clip("Fall", dur, [(0, base)], loop=True, fn=fn, wind=(0, 2.0, 15))


def dash(I, arms, dur=0.42, snap=0.07, duck=0.0, over=None):
    """`snap`: when the stretched pose is reached. `duck`: extra degrees of the head. `over`: channels that swing past the stance when stopping."""
    lunge = mix(hips=(0, -0.10, -0.20), hipsR=(30, 0, 0), spine=(14, 0, 0), chest=(10 + duck * 0.5, 0, 0), neck=(-14 + duck, 0, 0),
                head=(-22 + duck, 0, 0), fL=(-0.05, -0.42, 0.02), fR=(0.04, 0.56, 0.11), fLr=(-14, 4, 0), fRr=(58, -4, 0),
                toeR=(-22, 0, 0), **arms)
    keys = [
        (0.0, mix(I)),
        (snap, lunge),
        (0.24, mix(lunge, hips=(0, -0.12, -0.23), hipsR=(33, 0, 0), fL=(-0.05, -0.46, 0.02), fR=(0.04, 0.60, 0.13))),
        (0.34, mix(dict(hips=(0, -0.05, -0.13), hipsR=(4, 0, 0), spine=(-3, 0, 0), chest=(-3, 0, 0), neck=(0, 0, 0), head=(0, 0, 0),
                   fL=(0.0, -0.22, 0.0), fR=(-0.02, 0.24, 0.06), fLr=(0, 6, 0), fRr=(26, -10, 0), toeR=(-14, 0, 0)), **(over or {}))),
        (dur, mix(I)),
    ]
    return Clip("Dash", dur, keys, lag={"head": 0.02, "chest": 0.012}, wind=(0, 16, 0))


def hit(I, arms, dur=0.36, side=1):
    return Clip("Hit", dur, [
        (0.0, mix(I)),
        (0.06, mix(hips=(0.02 * side, 0.09, -0.07), hipsR=(-8, 10 * side, 0), spine=(-12, 8 * side, 0),
                   chest=(-14, 12 * side, 4), head=(20, -10 * side, 6), fL=(0.03, -0.04, 0), fR=(-0.03, 0.10, 0), **arms)),
        (0.14, mix(hips=(0.01 * side, 0.10, -0.10), hipsR=(4, 8 * side, 0), spine=(4, 4 * side, 0),
                   chest=(4, 6 * side, 2), head=(-9, -4 * side, 2))),
        (dur, mix(I)),
    ], lag={"head": 0.02})


LB = dict(Lp=(0.045, -0.165, 0.985), Lu=(0.10, -0.45, 0.85), Lf=(-0.95, -0.10, -0.10), Le=(1.0, 0.35, -0.35))  # a hand pressed to the belly
RB = dict(Rp=(-0.045, -0.165, 0.985), Ru=(-0.10, -0.45, 0.85), Rf=(0.95, -0.10, -0.10), Re=(-1.0, 0.35, -0.35))
CRAWL = 1.8  # m/s of a downed player


def downed(I, side, crawl, wound, reach=0.0, extra=None, pitch=0.0, sink=0.0, foot=1.0):
    """Drags himself along at CRAWL m/s: one hand pulls, the opposite foot pushes, the shin on the side of the hand trails on the ground and the
    other hand holds the wound. Two unequal pulls per loop: in the second the hand slips and the breath catches.
    `side`: the pulling hand, 'L', 'R' or 'W' (the right hand together with its weapon); `crawl` / `wound`: channels of both hands."""
    cyc = 0.7
    dur = 2 * cyc
    c = "R" if side == "W" else side
    o = "L" if c == "R" else "R"
    x = 1 if c == "L" else -1
    hold, push = 0.42, 0.40
    v = CRAWL * cyc

    def path(ph, share, front, lift):
        """(y, z) of something that is planted for `share` of the cycle."""
        ph %= 1.0
        back = front + v * share
        if ph <= share:
            return front + v * ph, 0.0
        u = (ph - share) / (1 - share)
        k = v * (1 - share)
        return hermite([(0.0, (back, 0.0)), (0.26, (back + 0.01, lift * 0.70)), (0.70, (front + 0.02, lift)), (1.0, (front, 0.0))], (k, lift * 3), (k * 0.6, -lift * 5), u)

    def fn(t, p):
        ph = t / cyc
        a = 2 * PI * ph
        second = 0.5 - 0.5 * C(PI * ph)  # 0 in the first pull, 1 in the second
        slip = smooth(1.06, 1.16, ph) * (1 - smooth(1.22, 1.50, ph))
        catch = smooth(1.52, 1.60, ph) * (1 - smooth(1.66, 1.90, ph))
        y, z = path(ph, hold, -0.59 - reach, 0.12)
        k = (side if side == "W" else c) + "p"
        q = p[k]
        p[k] = (q[0] - x * 0.05 * slip, y + 0.07 * slip, q[2] + z)
        y, z = path(ph + 0.5, push, -0.53, 0.10)
        heel = smooth(0.15, 0.40, (ph + 0.5) % 1.0) * (1 - smooth(0.45, 0.85, (ph + 0.5) % 1.0))
        y, up = ankle(y, 34 * heel, foot)
        p["a" + o] = (-x * 0.07, y, z + up)
        p["f" + o + "r"] = (34 * heel, -x * 6, 0)
        p["toe" + o] = (-30 * heel, 0, 0)
        p["k" + o] = (-x * 0.75, -1, 0.35)
        pull = S(a - 0.9)
        add3(p, "hips", (-x * 0.020 * S(a - 0.4), 0.025 * C(a - 0.3), 0.012 * C(a + 0.4) - 0.020 * slip))
        add3(p, "hipsR", (2 * pull, x * 7 * C(a), x * 5 * S(a)))
        add3(p, "spine", (3 * pull + 3 * catch, x * 5 * C(a), -x * 2 * S(a)))
        add3(p, "chest", (4 * pull + 9 * slip - 7 * catch, x * 9 * C(a - 0.2), x * (5 * S(a - 0.2) - 7 * slip)))
        add3(p, "head", (6 * S(a - 1.6) + 12 * slip - 16 * catch + 4 * second, x * -8 * C(a - 0.5), 4 * S(a / 2)))
        breath = S(2 * a - 0.6) * (1 - 0.6 * second)
        add3(p, o + "p", (0, 0, 0.010 * breath + 0.02 * catch))
        if extra:
            extra(t, a, p, slip, catch)
    base = mix(I, crawl, wound, hips=(0, 0.10, -0.455 - sink), hipsR=(64 + pitch, 0, 0), spine=(9, 0, 0), chest=(5, 0, 0), neck=(-8, 0, 0), head=(-12, 0, 0),
               toeL=(0, 0, 0), toeR=(0, 0, 0))
    base["kn" + c] = (x * 0.05, 1.0, 0.066, x * 9)
    base["f" + c + "r"] = (150, x * 12, 0)
    if side == "W":
        base["Ww"] = (1.0,)
    else:
        base[c + "w"] = (1.0,)
    base[o + "w"] = (0.0,)
    out = Clip("Downed", dur, [(0, base)], loop=True, fn=fn, wind=(0, 1.0, 0))
    out.speed = CRAWL
    return out


ARMS_LATE = dict({c + k: 0.067 for c in "RL" for k in "pufe"}, head=0.067, Rw=0.03, Lw=0.03)  # a falling body leads, arms and head follow


def death(I, mid, end, dur=1.35, yaw=0, lie=0.0, prop=0):
    """Buckle, topple backwards, bounce, settle flat."""
    flat = mix(hips=(0.0, 0.30, -0.725 + lie), hipsR=(-88, yaw, 0), spine=(1, 0, 0), chest=(2, 0, 0), neck=(4 + prop, 0, 0), head=(4 + prop, 16, 0),
               fL=(0.10, -0.40, -0.035), fR=(-0.09, -0.36, -0.035), fLr=(-66, 26, 0), fRr=(-62, -34, 0), toeL=(14, 0, 0),
               toeR=(14, 0, 0), kL=(0.5, -0.4, 1), kR=(-0.5, -0.4, 1), **end)
    return Clip("Death", dur, [
        (0.0, mix(I, kL=(0.16, -1, 0), kR=(-0.16, -1, 0))),
        (0.12, mix(hips=(0.0, 0.06, -0.10), hipsR=(-12, 6, 0), spine=(-10, 4, 0), chest=(-14, 6, 0), head=(18, -8, 0))),
        (0.36, mix(hips=(0.0, 0.10, -0.30), hipsR=(8, 4, 0), spine=(10, 0, 0), chest=(12, 0, 4), head=(24, 0, 6),
                   fL=(0.04, -0.12, 0), fR=(-0.04, 0.06, 0), **mid)),
        (0.60, mix(hips=(0.0, 0.26, -0.50), hipsR=(-38, yaw * .5, 0), spine=(-6, 0, 0), chest=(-4, 0, 0), head=(16, 0, 0),
                   fL=(0.06, -0.20, 0), fR=(-0.05, -0.10, 0), fLr=(-10, 14, 0), fRr=(-6, -22, 0))),
        (0.82, mix(flat, hips=(0.0, 0.31, -0.71 + lie), fL=(0.09, -0.40, 0.14), fR=(-0.08, -0.36, 0.04), head=(-16 + prop, 6, 0))),
        (0.94, mix(flat, hips=(0.0, 0.30, -0.700 + lie), chest=(6, 0, 0), head=(20 + prop, 10, 0), fL=(0.10, -0.40, 0.03), fR=(-0.09, -0.36, 0.0))),
        (1.03, dict(head=(prop - 2, 15, 0))),
        (1.10, flat),
        (dur, flat),
    ], lag=ARMS_LATE)


def death_forward(I, mid, end, dur=1.3, rise=0.0):
    """Knees give way, then a flat fall onto the chest (for characters with something bulky on their back)."""
    flat = mix(hips=(0.02, -0.48, -0.625 + rise), hipsR=(84, 8, 0), spine=(2, 0, 0), chest=(2, 0, 0), neck=(-6, 0, 0), head=(-16, 58, 0),
               fL=(0.05, 0.20, 0.03), fR=(-0.08, 0.13, 0.03), fLr=(84, 10, 0), fRr=(80, -22, 0), toeL=(-20, 0, 0), toeR=(-20, 0, 0),
               kL=(0.35, -1, -0.8), kR=(-0.6, -1, -0.8), **end)
    return Clip("Death", dur, [
        (0.0, mix(I, kL=(0.16, -1, 0), kR=(-0.16, -1, 0))),
        (0.12, mix(hips=(0, 0.06, -0.08), hipsR=(-10, 6, 0), spine=(-10, 0, 0), chest=(-12, 0, 0), head=(20, -6, 0))),
        (0.40, mix(hips=(0, -0.02, -0.34), hipsR=(8, 4, 0), spine=(8, 0, 0), chest=(10, 0, 3), head=(20, 6, 5), fL=(0.03, 0.20, 0.03), fR=(-0.03, 0.26, 0.03),
                   fLr=(54, 6, 0), fRr=(58, -8, 0), toeL=(-48, 0, 0), toeR=(-50, 0, 0), kL=(0.2, -1, -0.5), kR=(-0.2, -1, -0.5), **mid)),
        (0.58, mix(hips=(0, -0.16, -0.38), hipsR=(34, 6, 0), spine=(10, 0, 0), chest=(8, 0, 0), head=(-14, 20, 0))),
        (0.76, mix(flat, hips=(0.02, -0.46, -0.61 + rise), hipsR=(82, 8, 0), head=(-26, 50, 0))),
        (0.86, mix(flat, hips=(0.02, -0.47, -0.585 + rise), chest=(-5, 0, 0), head=(-26, 56, 0))),
        (1.0, flat), (dur, flat),
    ], lag={"head": 0.02})


# ------------------------------------------------------------------ warden

def warden():
    I = mix(STAND, Wp=(-0.40, -0.21, 0.92), Wu=(-0.20, -0.16, 0.95), Wf=(0.35, -1, 0.1), Rd=0.02, Ld=-0.30, Lon=0.0,
            Re=(-0.9, 0.6, -0.4), Le=(1.0, 0.35, -0.3), hips=(0, 0, -0.06), fL=(0.07, -0.10, 0), fR=(-0.06, 0.10, 0),
            fRr=(0, -28, 0), fLr=(0, 14, 0), hipsR=(0, -8, 0), spine=(2, 2, 0), chest=(2, 0, 0), head=(-2, 6, 0),
            Lp=(0.36, -0.13, 0.86), Lu=(-0.35, -0.85, 0.25), Lf=(-0.35, -0.35, -0.8))
    carry = dict(Wp=(-0.27, -0.24, 0.97), Wu=(-0.62, 0.34, 0.70), Lon=1.0, Ld=-0.30)
    swing = Clip("Attack1", 0.62, [  # the ability acts at once, so the clip starts wound up, lands at 0.1 s and spends the rest on the follow-through
        (0.0, mix(I, hips=(-0.05, 0.05, -0.12), hipsR=(0, -32, 0), spine=(0, -16, 0), chest=(4, -22, 0), head=(0, 48, 0), Wp=(-0.32, -0.08, 1.10), Wu=(-0.72, 0.66, 0.42),
                  Wf=(-0.6, -0.8, 0), fL=(0.05, -0.22, 0.03), Rd=0.05, Lp=(0.26, -0.44, 1.14), Lu=(-0.5, -0.4, 0.75), Lf=(-0.3, -0.9, 0.1))),
        (0.05, dict(hips=(0.0, -0.05, -0.14), hipsR=(6, -6, 0), spine=(6, -2, 0), chest=(6, 0, 0), head=(-2, 10, 0), Wp=(-0.26, -0.36, 1.06), Wu=(-0.88, -0.42, 0.34), Wf=(0.5, -0.85, 0),
                    fL=(0.05, -0.32, 0), Rd=0.10)),
        (0.10, dict(hips=(0.03, -0.15, -0.17), hipsR=(8, 18, 0), spine=(8, 13, 0), chest=(6, 16, 0), head=(-4, -20, 0), Wp=(0.02, -0.46, 1.00), Wu=(0.10, -1.0, 0.22), Wf=(1, 0.1, 0),
                    Lp=(0.40, -0.10, 1.02), Lu=(-0.3, -0.7, 0.5), Lf=(0.1, -0.7, -0.6))),
        (0.18, dict(hips=(0.05, -0.15, -0.15), hipsR=(6, 32, 0), spine=(4, 19, 0), chest=(4, 24, 0), head=(-2, -44, 0), Wp=(0.18, -0.30, 1.00), Wu=(0.95, -0.28, 0.20), Wf=(0.3, 1, 0),
                    fR=(-0.03, 0.14, 0.0), fRr=(22, -14, 0), Lp=(0.46, 0.16, 1.04), Lu=(-0.1, -0.3, 0.9), Lf=(0.5, 0.2, -0.8), Le=(0.9, 0.9, -0.1))),
        (0.32, dict(hips=(0.05, -0.14, -0.15), hipsR=(5, 34, 0), spine=(4, 19, 0), chest=(3, 25, 0), head=(-2, -46, 0), Wu=(0.97, -0.06, 0.12), Wp=(0.19, -0.26, 1.02), fL=(0.05, -0.32, 0),
                    fR=(-0.03, 0.14, 0.0), Lp=(0.47, 0.17, 1.02), Le=(0.9, 0.9, -0.1))),
        (0.62, I),
    ], lag={"head": 0.015})
    slam = Clip("Attack2", 0.95, [  # hurls the hammer from the shoulder, reaches out for it and catches it
        (0.0, mix(I, hips=(-0.02, 0.10, -0.12), hipsR=(-6, -36, 0), spine=(-6, -14, 0), chest=(-8, -20, 0), head=(6, 60, 0), Wp=(-0.40, 0.10, 1.36), Wu=(-0.45, 0.78, 0.42), Wf=(-0.4, -0.5, 0.7),
                  Re=(-0.9, 0.8, 0.2), fL=(0.06, -0.24, 0.10), fLr=(-12, 6, 0), fR=(-0.06, 0.16, 0), Rd=0.06, Lp=(0.20, -0.50, 1.26), Lu=(-0.5, 0.0, 0.85), Lf=(-0.1, -1, 0.1), Le=(1, 0.2, -0.3),
                  Ww=0.0, Ws=1.0, Ron=1.0, Rp=(-0.20, -0.52, 1.26), Ru=(0.3, -0.2, 0.9), Rf=(0.2, -1, 0.0), Rw=0.0)),
        (0.05, dict(hips=(0.0, -0.05, -0.12), hipsR=(6, -8, 0), spine=(6, -2, 0), chest=(6, -2, 0), head=(-2, 12, 0), Wp=(-0.34, -0.28, 1.50), Wu=(-0.20, 0.10, 1.0), Wf=(0, -1, 0.1), Ww=0.0,
                    fL=(0.06, -0.38, 0.02), fLr=(0, 6, 0))),
        (0.10, dict(hips=(0.02, -0.17, -0.18), hipsR=(16, 16, 0), spine=(12, 10, 0), chest=(12, 14, 0), head=(-20, -26, 0), Wp=(-0.12, -0.80, 1.24), Wu=(0.05, -0.95, 0.30), Wf=(0, -0.3, -0.95), Ww=1.0,
                    Ws=1.0, Ron=1.0, fL=(0.06, -0.42, 0), fR=(-0.05, 0.20, 0.03), fRr=(34, -14, 0), toeR=(-26, 0, 0), Lp=(0.44, 0.02, 1.02), Lu=(-0.1, -0.5, 0.8), Lf=(0.4, -0.2, -0.8))),
        (0.133, dict(Wp=(-0.08, -1.35, 1.26), Wu=(0.05, -0.99, -0.10), Ron=0.0, Ws=1.0, Rp=(-0.08, -0.60, 1.18))),
        (0.167, dict(Wp=(-0.05, -1.95, 1.27), Wu=(0.05, -0.80, -0.60), Ws=0.0)),
        (0.20, dict(hips=(0.03, -0.18, -0.20), hipsR=(18, 24, 0), spine=(14, 14, 0), chest=(12, 20, 0), head=(-22, -40, 0), Rp=(0.16, -0.44, 0.92), Ru=(0.6, -0.5, 0.5), Rf=(0.5, -0.6, -0.6),
                     Lp=(0.48, 0.18, 1.06), Le=(0.9, 0.9, 0))),
        (0.32, dict(hips=(0.03, -0.17, -0.18), hipsR=(16, 24, 0), chest=(10, 20, 0), Rp=(0.17, -0.42, 0.90), Lp=(0.48, 0.18, 1.04), fL=(0.06, -0.42, 0))),
        (0.49, dict(hips=(0.0, -0.08, -0.10), hipsR=(4, -6, 0), spine=(2, -2, 0), chest=(0, -6, 0), head=(-6, 14, 0), Rp=(-0.30, -0.50, 1.24), Ru=(0.1, 0.0, 1), Rf=(0.0, -0.8, 0.6), Re=(-0.9, 0.5, -0.3),
                    Wp=(-0.32, -1.80, 1.30), Wu=(-0.05, -0.30, 1.0), Wf=(0, -1, 0), Ws=0.0, Ron=0.0, fR=(-0.05, 0.16, 0), fRr=(6, -24, 0), toeR=(0, 0, 0))),
        (0.533, dict(Ws=1.0, Wp=(-0.32, -1.20, 1.28), Ron=0.0)),
        (0.567, dict(Ws=1.0, Ron=1.0, Ww=1.0, Wp=(-0.34, -0.56, 1.24), Wu=(-0.10, 0.10, 1.0))),
        (0.65, dict(hips=(-0.02, 0.07, -0.11), hipsR=(-4, -18, 0), spine=(-4, -8, 0), chest=(-6, -12, 0), head=(6, 34, 0), Wp=(-0.38, -0.12, 1.16), Wu=(-0.30, 0.45, 0.85), Ww=1.0, Lp=(0.36, -0.30, 1.04),
                    fL=(0.07, -0.18, 0.02))),
        (0.95, mix(I, Ww=0.0, Ws=1.0, Ron=1.0)),
    ], lag={"head": 0.015})
    over = Clip("Slam", 0.75, [  # overhead with both hands, the hammer never leaves them: starts raised, lands at 0.1 s
        (0.0, mix(I, hips=(0.0, 0.06, -0.04), hipsR=(-6, -10, 0), spine=(-8, -4, 0), chest=(-12, -6, 0), head=(6, 16, 0), Wp=(-0.20, -0.34, 1.28), Wu=(-0.12, 0.55, 0.82),
                  Wf=(0, -0.6, 0.8), Lon=1.0, Ld=0.30, Rd=0.02, Re=(-0.9, 0.3, 0.3), Le=(0.9, 0.3, 0.3), fL=(0.06, -0.26, 0.08), fLr=(-10, 6, 0), fR=(-0.06, 0.16, 0), Ww=0.0)),
        # from here the haft is placed in the world (Ww) and runs past the right hip; both hands slide to the pommel, so the head lands far ahead
        (0.05, dict(hips=(0.0, -0.05, -0.10), hipsR=(6, -4, 0), spine=(6, -2, 0), chest=(6, -4, 0), head=(-4, 10, 0), Wp=(-0.24, -0.68, 1.22), Wu=(-0.02, -0.55, 0.83), Ww=1.0, Rd=-0.12, Ld=0.16,
                    fL=(0.06, -0.38, 0.02), fLr=(0, 6, 0))),
        (0.10, dict(hips=(0.0, -0.14, -0.22), hipsR=(16, -8, 0), spine=(14, -8, 0), chest=(14, -10, 0), head=(-24, 18, 0), Wp=(-0.265, -0.78, 0.66), Wu=(0.24, -0.88, -0.42), Wf=(0, -0.42, -0.9), Rd=-0.32, Ld=-0.04,
                    fL=(0.06, -0.42, 0), fR=(-0.05, 0.20, 0.03), fRr=(34, -14, 0), toeR=(-26, 0, 0))),
        (0.17, dict(hips=(0.0, -0.13, -0.19), Wp=(-0.265, -0.77, 0.68), Wu=(0.24, -0.88, -0.41))),
        (0.26, dict(hips=(0.0, -0.14, -0.22), hipsR=(17, -8, 0), Wp=(-0.265, -0.78, 0.66), Wu=(0.24, -0.88, -0.42))),
        (0.40, dict(hips=(0.0, -0.10, -0.17), hipsR=(12, -6, 0), spine=(9, -5, 0), chest=(7, -6, 0), head=(-15, 12, 0), Wp=(-0.34, -0.66, 0.92), Wu=(0.04, -0.94, 0.26), Wf=(0, -0.3, -0.95), Rd=-0.22, Ld=0.02, Lon=0.9)),
        (0.57, dict(hips=(0.0, -0.04, -0.11), hipsR=(5, -7, 0), spine=(5, -1, 0), chest=(4, -2, 0), head=(-7, 9, 0), Wp=(-0.44, -0.40, 1.00), Wu=(-0.06, -0.52, 0.84), Rd=-0.08, Ld=-0.10, Lon=0.4)),
        (0.75, mix(I, Ww=0.0)),
    ], lag={"head": 0.015})
    cast = Clip("Cast", 0.9, [
        (0.0, I),
        (0.20, dict(hips=(0, 0.03, -0.02), chest=(-10, -6, 0), spine=(-6, 0, 0), head=(8, 6, 0), Wp=(-0.36, -0.22, 1.32),
                    Wu=(-0.10, 0.05, 1.0), Wf=(0.2, -1, 0), Lon=0.0, Lp=(0.40, -0.30, 1.05), Lu=(-0.3, 0.2, 0.9), Lf=(0, -0.9, 0.4),
                    fL=(0.08, -0.14, 0.08))),
        (0.34, dict(hips=(0, -0.06, -0.20), hipsR=(6, -4, 0), chest=(8, 10, 0), spine=(6, 4, 0), head=(-10, -4, 0),
                    Wp=(-0.42, -0.30, 0.74), Wu=(-0.03, 0.02, 1.0), Ww=1.0, Lp=(0.34, -0.42, 1.24), Lu=(-0.95, -0.1, 0.3),
                    Lf=(-0.2, -0.3, 0.9), Le=(1.0, -0.6, 0.2), fL=(0.10, -0.26, 0.0))),
        (0.62, dict(hips=(0, -0.06, -0.18), chest=(6, 10, 0), head=(-12, -4, 0), Wp=(-0.42, -0.30, 0.75), Lon=0.0, Ww=1.0,
                    Lp=(0.34, -0.44, 1.26), Lu=(-0.95, -0.1, 0.3), Lf=(-0.2, -0.3, 0.9), Le=(1.0, -0.6, 0.2),
                    fL=(0.10, -0.26, 0.0))),
        (0.90, mix(I, Ww=0.0)),
    ], lag={"head": 0.02})
    up = dict(Wp=(-0.28, -0.26, 1.10), Wu=(-0.50, 0.30, 0.80))
    air = dict(Wp=(-0.30, -0.24, 1.14), Wu=(-0.62, 0.30, 0.72), Lon=0.0, Lp=(0.50, -0.12, 1.22), Lu=(-0.1, -0.9, 0.4),
               Lf=(0.9, -0.2, 0.4))
    dsh = dict(Wp=(-0.24, -0.20, 0.95), Wu=(-0.45, 0.80, 0.35), Lon=0.0, Lp=(0.22, -0.40, 1.22), Lu=(-0.95, -0.1, 0.3),
               Lf=(-0.4, -0.3, 0.85), Le=(1.0, -0.5, 0.1))
    ht = dict(Wp=(-0.30, -0.20, 0.96), Wu=(-0.62, 0.30, 0.74))
    dn = (dict(Wp=(-0.32, 0, 0.085), Wu=(-0.50, 0.85, 0.10), Wf=(-0.8, -0.3, -0.5), Rd=-0.36, Lon=0.0, Re=(-1.0, 0.3, 0.5)), dict(LB))
    gone = dict(Wp=(-0.75, 0.10, 0.17), Wu=(-0.35, 0.93, 0.03), Wf=(0.9, 0.35, 0), Ww=1.0, Ron=0.0, Rw=1.0,
                Rp=(-0.52, 0.55, 0.07), Ru=(0.2, -0.9, 0.3), Rf=(-0.8, -0.3, 0.05), Re=(-0.6, 0.4, 0.5), Lw=1.0, Lon=0.0,
                Lp=(0.58, 0.62, 0.09), Lu=(0.2, -0.95, 0.1), Lf=(0.9, 0.1, 0.05), Le=(0.6, 0.4, 0.5))
    die0 = dict(Wp=(-0.42, -0.25, 0.80), Wu=(-0.5, 0.1, 0.85), Ww=0.6, Ron=0.6, Rp=(-0.36, -0.2, 0.95), Ru=(0, -0.5, 0.8),
                Rf=(-0.5, -0.7, 0), Rw=0.5, Lon=0.0, Lp=(0.40, -0.20, 0.95), Lw=0.5, Re=(-0.8, 0.5, 0))
    vic = Clip("Victory", 2.6, [
        (0.0, I),
        (0.30, dict(hips=(0, 0.02, -0.15), chest=(12, 0, 0), spine=(6, 0, 0), head=(4, 6, 0), Wp=(-0.24, -0.34, 0.90),
                    Wu=(-0.3, -0.1, 0.9), Lon=1.0)),
        (0.62, dict(hips=(0, 0, -0.02), hipsR=(-3, -8, 0), chest=(-12, 0, 0), spine=(-6, 0, 0), head=(-10, 4, 0),
                    Wp=(-0.30, -0.12, 1.74), Wu=(-0.12, 0.10, 1.0), Wf=(0, -1, 0), Lon=0.0, Lp=(0.44, -0.12, 0.98),
                    Lu=(0.2, -0.3, 0.9), Lf=(-0.7, -0.7, 0), Rd=0.0, Re=(-1, 0.2, 0))),
        (0.80, dict(Wp=(-0.30, -0.12, 1.66), hips=(0, 0, -0.05))),
        (1.00, dict(Wp=(-0.30, -0.12, 1.74), hips=(0, 0, -0.02), head=(-12, 4, 0))),
        (1.18, dict(Wp=(-0.30, -0.12, 1.66), hips=(0, 0, -0.05), chest=(-10, 0, 0))),
        (1.40, dict(Wp=(-0.30, -0.12, 1.74), Wu=(-0.12, 0.10, 1.0), Ww=0.0, Lon=0.0, hips=(0, 0, -0.02), chest=(-12, 0, 0))),
        (1.80, dict(Wp=(-0.36, -0.36, 0.74), Wu=(-0.02, 0.0, 1.0), Ww=1.0, hips=(0, -0.01, -0.10), chest=(8, 0, 0), spine=(4, 0, 0),
                    head=(-4, 2, 0), Lp=(0.36, -0.16, 0.92), Re=(-0.9, 0.3, 0.1))),
        (2.05, dict(hips=(0, 0, -0.04), chest=(-4, 0, 0), spine=(-2, 0, 0), head=(-6, 4, 0), Wp=(-0.36, -0.36, 0.76), Ww=1.0)),
        (2.6, dict(hips=(0, 0, -0.05), chest=(-3, 0, 0), spine=(-2, 0, 0), head=(-6, 4, 0), Wp=(-0.36, -0.36, 0.76), Ww=1.0)),
    ], lag={"head": 0.03})
    return [idle(I), run(I, carry, 6.8, dur=18 / 30, land=-0.44, leg=0.97, foot=1.22, lean=13, twist=11, bounce=0.036, narrow=0.055), jump(I, up),
            fall(I, air), swing, slam, over, cast, dash(I, dsh), hit(I, ht), downed(I, "W", *dn), death(I, die0, gone, lie=0.09), vic.settle()]


# ------------------------------------------------------------------ kestrel

def kestrel():
    I = mix(STAND, hips=(-0.025, 0, -0.030), hipsR=(0, -14, -2.5), spine=(0, 6, 3), chest=(0, 4, 2), head=(0, 10, -3),
            fL=(0.06, -0.12, 0), fLr=(0, 20, 0), fR=(-0.01, 0.05, 0), fRr=(0, -22, 0), nock=0.0, arrow=0.0, shot=0.0,
            Lp=(0.335, -0.13, 0.84), Lu=(0.16, -0.62, 0.76), Lf=(0.10, -0.72, -0.62), Le=(0.8, 0.7, -0.3),
            Rp=(-0.215, 0.015, 0.905), Ru=(0.1, 0.55, 0.5), Rf=(0.55, -0.30, -0.70), Re=(-1.0, 0.75, -0.1), Lw=0.0, Rw=0.0)
    carry = dict(Lp=(0.30, -0.24, 0.96), Lu=(0.30, 0.55, 0.75), Lf=(0.15, -0.8, 0.55), Le=(0.7, 0.8, -0.3), hips=(0, 0, 0))
    aim = dict(hipsR=(0, -52, 0), spine=(0, -10, 0), chest=(0, -12, 0), head=(0, 68, 0), fL=(-0.03, -0.24, 0), fLr=(0, 0, 0),
               fR=(-0.04, 0.17, 0), fRr=(0, -72, 0), hips=(0, -0.01, -0.07),
               Lp=(0.035, -0.54, 1.34), Lu=(0.10, 0, 1), Lf=(0, -1, 0), Lw=1.0, Le=(0.7, 0.3, -0.9))
    drawn = dict(Rp=(-0.075, 0.075, 1.355), Ru=(0.25, 0.1, 1), Rf=(0.15, -1, 0.0), Rw=1.0, Re=(-0.8, 0.9, 0.25))
    a1 = Clip("Attack1", 0.55, [  # the arrow is in the air the moment the button is pressed: start at full draw, loose at 0.1 s
        (0.0, mix(I, aim, drawn, nock=1.0, arrow=1.0, shot=0.0, hips=(0, 0.04, -0.08), chest=(-2, -17, 0))),
        (0.067, mix(aim, drawn, nock=1.0, arrow=1.0, shot=0.0, hips=(0, 0.03, -0.085), chest=(-3, -18, 0), Rp=(-0.078, 0.085, 1.355))),
        (0.10, mix(aim, nock=0.0, arrow=1.0, shot=0.9, Rp=(-0.15, 0.19, 1.34), Ru=(0.25, 0.1, 1), Rf=(-0.2, -0.9, 0.35), Rw=1.0, Re=(-0.8, 0.9, 0.25), Lp=(0.045, -0.60, 1.30), Lu=(0.10, -0.24, 1), hips=(0, -0.05, -0.09),
                   hipsR=(2, -48, 0))),
        (0.12, dict(arrow=0.0)),
        (0.18, mix(aim, nock=0.0, Rp=(-0.30, 0.26, 1.26), Ru=(0.3, 0.2, 1), Rf=(-0.6, -0.5, 0.4), Rw=1.0, Re=(-0.8, 0.9, 0), Lp=(0.05, -0.59, 1.31), Lu=(0.10, -0.52, 0.85), hips=(0, -0.07, -0.09),
                   hipsR=(3, -44, 0), chest=(2, -8, 0))),
        (0.28, mix(aim, nock=0.0, Rp=(-0.32, 0.22, 1.20), Ru=(0.3, 0.2, 1), Rf=(-0.6, -0.5, 0.2), Rw=1.0, Re=(-0.8, 0.9, 0), Lp=(0.06, -0.56, 1.29), Lu=(0.10, -0.40, 0.9), hips=(0, -0.05, -0.08))),
        (0.55, mix(I)),
    ], lag={"head": 0.01})
    low = mix(aim, hips=(0, 0.02, -0.36), hipsR=(0, -48, 0), fL=(0.0, -0.32, 0), fR=(0.02, 0.36, 0.02), fRr=(58, -40, 0), toeR=(-54, 0, 0),
              kR=(-0.8, -0.8, -0.4), Lp=(0.02, -0.54, 1.02), Lu=(0.72, 0, 0.70), spine=(3, -10, 0), chest=(2, -12, 0))
    pull = dict(Rp=(-0.10, 0.10, 1.03), Ru=(0.72, 0.1, 0.7), Rf=(0.15, -1, 0.0), Rw=1.0, Re=(-0.9, 0.9, 0.4))
    a2 = Clip("Attack2", 0.90, [  # five arrows across a bow held flat
        (0.0, mix(I, low, pull, nock=1.0, arrow=1.1, volley=1.0, shot=0.0, hips=(0, 0.05, -0.36), chest=(-3, -21, 0))),
        (0.067, mix(low, pull, nock=1.0, arrow=1.15, volley=1.0, shot=0.0, hips=(0, 0.05, -0.37), Rp=(-0.105, 0.115, 1.03), chest=(-3, -22, 0))),
        (0.10, mix(low, nock=0.0, arrow=1.15, volley=1.0, shot=0.9, hips=(0, -0.05, -0.35), Rp=(-0.26, 0.28, 1.02), Ru=(0.5, 0.2, 0.8), Rf=(-0.6, -0.5, 0.5), Rw=1.0, Re=(-0.9, 0.9, 0.4), Lp=(0.02, -0.62, 1.05),
                   chest=(2, -10, 0), hipsR=(6, -42, 0))),
        (0.12, dict(arrow=0.0, volley=0.0)),
        (0.20, mix(low, nock=0.0, hips=(0, -0.08, -0.34), Rp=(-0.42, 0.24, 1.10), Ru=(0.3, 0.2, 1), Rf=(-0.8, -0.3, 0.5), Rw=1.0, Lp=(0.03, -0.60, 1.06), Lu=(0.80, -0.30, 0.55), chest=(4, -6, 0), hipsR=(8, -40, 0))),
        (0.36, mix(low, nock=0.0, hips=(0, -0.05, -0.32), Rp=(-0.44, 0.18, 1.08), Ru=(0.3, 0.2, 1), Rf=(-0.8, -0.3, 0.3), Rw=1.0, Lp=(0.03, -0.57, 1.05), Lu=(0.76, -0.20, 0.6), chest=(2, -8, 0))),
        (0.90, mix(I, kR=(-0.16, -1, 0), toeR=(0, 0, 0), volley=0.0)),
    ], lag={"head": 0.015})
    sky = mix(aim, hipsR=(-10, -44, 0), spine=(-10, -8, 0), chest=(-10, -10, 0), head=(-20, 52, 0), Lp=(0.03, -0.32, 1.66), Lu=(0.1, 0.72, 0.70),
              Lf=(0, -0.70, 0.72), hips=(0, 0.02, -0.05))
    cast = Clip("Cast", 0.8, [
        (0.0, mix(I)),
        (0.16, mix(sky, Rp=(0.0, -0.20, 1.56), Ru=(0.2, 0.7, 0.7), Rf=(0.2, -0.7, 0.7), Rw=1.0, Re=(-1, 0.3, 0), nock=1.0, arrow=1.0)),
        (0.38, mix(sky, Rp=(-0.085, 0.10, 1.29), Ru=(0.2, 0.7, 0.7), Rf=(0.1, -0.7, 0.7), Rw=1.0, Re=(-0.9, 0.7, -0.3), nock=1.0, arrow=1.0, shot=0.0,
                   hips=(0, 0.03, -0.09))),
        (0.42, mix(sky, nock=0.0, arrow=1.0, shot=1.1, Rp=(-0.14, 0.24, 1.18), Rf=(-0.2, -0.7, 0.4), Rw=1.0, hips=(0, 0.02, -0.03))),
        (0.44, dict(arrow=0.0)),
        (0.54, mix(sky, nock=0.0, Rp=(-0.26, 0.16, 1.22), Ru=(0.3, 0.2, 1), Rf=(-0.6, -0.5, 0.5), Rw=1.0, head=(-22, 46, 0))),
        (0.8, mix(I)),
    ], lag={"head": 0.02})
    up = dict(Lp=(0.36, -0.18, 1.10), Rp=(-0.36, -0.12, 1.12), Rf=(-0.6, -0.5, 0.3), Ru=(0, -0.5, 0.8))
    air = dict(Lp=(0.44, -0.14, 1.26), Lu=(0.2, -0.45, 0.85), Lf=(0.4, -0.75, -0.4), Le=(0.5, 0.8, -0.4), Rp=(-0.46, -0.02, 1.30), Ru=(0.2, -0.9, 0.3),
               Rf=(-0.85, -0.2, 0.3), Re=(-0.4, 0.8, -0.4))
    dsh = dict(Lp=(0.33, 0.24, 1.05), Lu=(0.1, 0.9, 0.35), Lf=(0.1, -0.3, 0.9), Le=(0.4, 0.6, 0.6), Rp=(-0.30, 0.26, 1.02), Ru=(0.3, -0.4, 0.8),
               Rf=(-0.1, 0.8, -0.4), Re=(-0.5, 0.5, 0.6))
    ht = dict(Lp=(0.36, -0.26, 1.02), Rp=(-0.20, -0.26, 1.10), Rf=(0.4, -0.5, 0.7), Ru=(0.6, -0.4, 0.5), Re=(-1, 0.3, -0.4))
    dn = (dict(Lp=(0.25, 0, 0.065), Lu=(0.45, -0.90, 0.10), Lf=(0.7, 0.3, -0.5), Le=(1, 0.3, 0.5)), dict(RB))
    hi = dict(Rp=(-0.33, -0.06, 1.56), Ru=(0.1, -0.6, 0.6), Rf=(-0.35, -0.2, 0.95), Re=(-1, 0.3, -0.2), Lp=(0.40, -0.16, 1.24))
    die0 = dict(Lp=(0.42, -0.15, 0.95), Rp=(-0.20, -0.20, 1.12), Rf=(0.6, -0.3, 0.4), Ru=(0.5, -0.4, 0.6))
    gone = dict(Lp=(0.60, 0.48, 0.10), Lu=(0.45, -0.88, 0.05), Lf=(0.88, 0.45, 0.0), Lw=1.0, Le=(0.6, 0.4, 0.5), Rp=(-0.42, 0.95, 0.09),
                Ru=(-0.8, -0.5, 0.1), Rf=(-0.4, 0.9, 0), Rw=1.0, Re=(-0.8, 0.2, 0.5), Lqw=1.0, Lq=(0.86, 0.30, 0.055), Lqu=(0.30, -0.95, 0.03), Lqf=(0.95, 0.30, 0.0))
    vic = Clip("Victory", 2.4, [
        (0.0, mix(I)),
        (0.22, dict(hips=(0, 0, -0.14), hipsR=(6, -10, 0), chest=(10, 0, 0), spine=(8, 0, 0), Lp=(0.26, -0.30, 0.92), Rp=(-0.24, -0.20, 0.95))),
        (0.48, dict(hips=(0, 0, 0.0), hipsR=(-4, 6, 2), chest=(-10, 6, 0), spine=(-6, 4, 0), head=(-14, -4, 0), Lp=(0.36, -0.10, 1.74), Lu=(-0.25, 0.1, 1),
                    Lf=(0.1, -1, 0.1), Le=(1, 0.2, 0.1), Rp=(-0.215, 0.01, 0.925), Re=(-1, 0.6, 0), fL=(0.08, -0.14, 0))),
        (0.70, dict(hips=(0, 0, -0.03), Lp=(0.36, -0.10, 1.68), Lu=(0.10, 0.1, 1))),
        (0.92, dict(hips=(0, 0, 0.0), Lp=(0.36, -0.10, 1.74), Lu=(-0.22, 0.1, 1), head=(-12, -4, 0), chest=(-10, 6, 0))),
        (1.30, dict(hips=(-0.02, 0, -0.03), hipsR=(0, -14, -3), chest=(0, 4, 2), spine=(0, 6, 3), head=(-2, 12, -4), Lp=(0.36, -0.20, 1.02),
                    Lu=(0.0, 0.10, 1.0), Lf=(0.5, -0.8, 0), Rp=(-0.12, -0.33, 1.40), Ru=(0.5, 0.2, 0.8), Rf=(0.75, 0.1, 0.65), Re=(-1, 0.1, -0.3))),
        (1.55, dict(Rp=(-0.24, -0.40, 1.47), Ru=(0.3, 0.3, 0.9), Rf=(0.1, -0.35, 0.95), head=(4, 14, -4), hips=(-0.02, 0, -0.035))),
        (2.4, dict(hips=(-0.025, 0, -0.03), chest=(0, 4, 2), head=(-4, 12, -5), Lp=(0.36, -0.20, 1.01), Rp=(-0.215, 0.015, 0.91), Ru=(0.1, 0.55, 0.5),
                   Rf=(0.55, -0.30, -0.70), Re=(-1.0, 0.75, -0.1))),
    ], lag={"head": 0.03, "Rp": 0.0})
    die = death(I, dict(die0, Lqw=0.0), gone, lie=0.03, prop=6)
    die.tracks["Lqw"] = Track([(0.0, (0.0,)), (0.50, (0.0,)), (0.72, (0.75,)), (0.84, (1.0,)), (1.35, (1.0,))], False, die.dur)
    die.flat = (0.62, 0.90)
    return [idle(I, dur=2.6), run(I, carry, 7.5, foot=0.98, lean=16, lift=1.08, swing="R", twist=13), jump(I, up, reach=hi), fall(I, air), a1, a2, cast,
            dash(I, dsh), hit(I, ht), downed(I, "L", *dn), die, vic.settle()]


# ------------------------------------------------------------------ cinder

def cinder():
    I = mix(STAND, hips=(0.02, 0, -0.030), hipsR=(0, 8, 2.5), spine=(-1, -2, -2), chest=(-3, -2, -1), head=(2, -6, 2), Lon=0.0, Rd=0.0,
            fL=(0.05, -0.03, 0), fLr=(0, 18, 0), fR=(-0.05, -0.05, 0), fRr=(0, -20, 0), Wp=(-0.36, -0.17, 0.95), Wu=(-0.10, -0.06, 1.0), Wf=(0.2, -1, 0),
            Re=(-0.9, 0.6, -0.5), Lp=(0.30, -0.27, 1.02), Lu=(0.95, -0.15, 0.1), Lf=(-0.05, -0.92, 0.35), Le=(0.9, 0.6, -0.6), crown=1.0, crownz=0.0, spin=0.0,
            Ww=0.0, Lw=0.0)

    def idle_x(t, a, p):
        p["crownz"] = (0.012 * S(a),)
        add3(p, "Lp", (0, 0, 0.012 * S(a - 0.5)))
    carry = dict(Wp=(-0.30, -0.16, 0.98), Wu=(-0.18, -0.70, 0.62), Wf=(0.2, -0.7, -0.8), hips=(0, 0, 0))
    a1 = Clip("Attack1", 0.50, [
        (0.0, mix(I)),
        (0.13, dict(hips=(-0.01, 0.05, -0.06), hipsR=(-2, -18, 0), spine=(-3, -10, 0), chest=(-6, -16, 0), head=(4, 34, 0), Wp=(-0.34, 0.04, 1.20),
                    Wu=(-0.22, 0.45, 0.86), Lp=(0.26, -0.42, 1.16), Lu=(0.5, 0.1, 0.8), Lf=(0.1, -1, 0.1), fL=(0.04, -0.14, 0.04))),
        (0.22, dict(hips=(0.0, -0.09, -0.10), hipsR=(6, 10, 0), spine=(5, 8, 0), chest=(6, 14, 0), head=(-6, -22, 0), Wp=(-0.15, -0.40, 1.16),
                    Wu=(0.04, -0.93, 0.36), Lp=(0.36, -0.06, 1.02), Lu=(0.5, -0.6, 0.6), Lf=(0.3, -0.7, -0.5), fL=(0.04, -0.27, 0), fLr=(0, 8, 0))),
        (0.27, dict(hips=(0.0, -0.10, -0.11), Wp=(-0.13, -0.43, 1.14), Wu=(0.06, -0.97, 0.22), crown=1.15)),
        (0.35, dict(hips=(0.0, -0.08, -0.09), Wp=(-0.17, -0.38, 1.13), Wu=(0.02, -0.86, 0.46), chest=(3, 10, 0), fL=(0.04, -0.27, 0))),
        (0.50, mix(I)),
    ], lag={"head": 0.015})
    ball = dict(Lu=(0.95, 0.1, 0.35), Lf=(0.15, -0.35, 0.92))
    a2 = Clip("Attack2", 0.75, [
        (0.0, mix(I, hips=(0.0, 0.11, -0.11), hipsR=(-4, 28, 0), spine=(-4, 14, 0), chest=(-8, 28, 0), head=(4, -56, 0), Lp=(0.36, 0.15, 1.24), **ball, Le=(0.9, 0.7, -0.2),
                  Wp=(-0.30, -0.36, 1.06), Wu=(-0.55, -0.30, 0.80), fR=(-0.05, -0.20, 0.04), fRr=(-6, -8, 0), crown=1.2)),
        (0.10, dict(hips=(0.0, -0.17, -0.16), hipsR=(12, -16, 0), spine=(9, -11, 0), chest=(9, -22, 0), head=(-10, 38, 0), Lp=(0.10, -0.57, 1.26), Lu=(0.9, 0, 0.45), Lf=(0.0, -0.35, 0.95),
                    Wp=(-0.38, 0.02, 1.02), Wu=(-0.60, 0.45, 0.65), fR=(-0.05, -0.36, 0), fRr=(0, -6, 0), fL=(0.05, 0.16, 0.01), fLr=(26, 14, 0), toeL=(-18, 0, 0), crown=1.35)),
        (0.17, dict(hips=(0.0, -0.19, -0.18), hipsR=(14, -20, 0), chest=(10, -26, 0), Lp=(0.08, -0.60, 1.22), Wp=(-0.40, 0.08, 1.04), Wu=(-0.62, 0.55, 0.55))),
        (0.32, dict(hips=(0.0, -0.16, -0.16), hipsR=(12, -18, 0), chest=(8, -22, 0), Lp=(0.11, -0.55, 1.18), Lf=(0.0, -0.55, 0.80), crown=1.05, fR=(-0.05, -0.36, 0), fL=(0.05, 0.16, 0.01))),
        (0.50, dict(hips=(0.01, -0.06, -0.08), hipsR=(4, -4, 0), spine=(3, -4, 0), chest=(1, -8, 0), Lp=(0.26, -0.34, 1.02), Lu=(0.95, -0.1, 0.2), fR=(-0.05, -0.18, 0.03), crown=1.0)),
        (0.75, mix(I, toeL=(0, 0, 0))),
    ], lag={"head": 0.02, "Wp": 0.02, "Wu": 0.035})
    cast = Clip("Cast", 0.95, [
        (0.0, mix(I)),
        (0.26, dict(hips=(0, 0.02, 0.0), hipsR=(-4, 0, 0), spine=(-8, 0, 0), chest=(-12, 0, 0), head=(-8, 0, 0), Wp=(-0.27, -0.22, 1.52), Wu=(0.10, -0.05, 1.0),
                    Lp=(0.44, -0.18, 1.56), Lu=(0.4, -0.2, 0.7), Lf=(0.35, -0.3, 0.9), Le=(1, 0.3, -0.3), crown=1.25, crownz=0.05, fL=(0.05, -0.05, 0.0))),
        (0.42, dict(hips=(0, 0.03, 0.01), Wp=(-0.26, -0.20, 1.58), Lp=(0.45, -0.16, 1.60), crown=1.45, crownz=0.08, chest=(-14, 0, 0))),
        (0.51, dict(hips=(0, -0.06, -0.22), hipsR=(12, 0, 0), spine=(12, 0, 0), chest=(12, 0, 0), head=(-20, 0, 0), Wp=(-0.24, -0.40, 0.86), Wu=(0.02, -0.03, 1.0),
                    Lp=(0.48, -0.20, 0.96), Lu=(0.5, -0.8, 0.1), Lf=(0.75, -0.2, -0.55), crown=1.0, crownz=-0.02, Ww=1.0, fL=(0.07, -0.20, 0), fR=(-0.06, 0.12, 0))),
        (0.68, dict(hips=(0, -0.06, -0.20), chest=(10, 0, 0), Wp=(-0.24, -0.40, 0.86), Ww=1.0, crown=1.1, crownz=0.0)),
        (0.95, mix(I)),
    ], lag={"head": 0.02})
    up = dict(Wp=(-0.34, -0.20, 1.12), Lp=(0.42, -0.20, 1.22), Lf=(0.6, -0.5, 0.5))
    air = dict(Wp=(-0.38, -0.18, 1.18), Wu=(-0.35, -0.15, 0.92), Lp=(0.48, -0.10, 1.32), Lu=(0.3, -0.9, 0.2), Lf=(0.75, -0.1, 0.65), Le=(0.4, 0.8, -0.5))
    dsh = dict(Wp=(-0.36, 0.10, 0.98), Wu=(-0.25, -0.75, 0.60), Lp=(0.36, 0.22, 1.05), Lu=(0.6, 0.1, 0.8), Lf=(0.2, 0.85, -0.45), Le=(0.5, 0.4, 0.6), crown=0.8)
    ht = dict(Wp=(-0.36, -0.16, 1.00), Wu=(-0.30, 0.20, 0.92), Lp=(0.22, -0.30, 1.20), Lf=(-0.4, -0.4, 0.8), Lu=(-0.2, -0.8, 0.0), crown=0.85)
    dn = (dict(Wp=(-0.25, 0, 0.065), Wu=(0.42, -0.90, 0.05), Wf=(-0.8, -0.3, -0.4), Re=(-1.0, 0.3, 0.5), crown=0.6, crownz=-0.04), dict(LB))
    hi = dict(Lp=(0.36, -0.10, 1.58), Lu=(0.5, -0.4, 0.5), Lf=(0.30, -0.25, 0.95), Le=(1, 0.3, -0.2))
    gone = dict(Wp=(-0.72, 0.30, 0.05), Wu=(-0.45, 0.88, 0.02), Wf=(0.9, 0.35, 0), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.50, 0.62, 0.08), Ru=(0.2, -0.9, 0.3),
                Rf=(-0.8, -0.3, 0.05), Re=(-0.6, 0.4, 0.5), Lw=1.0, Lp=(0.52, 0.90, 0.10), Lu=(0.75, -0.6, 0.1), Lf=(0.6, 0.75, 0.05), Le=(0.7, 0.2, 0.5),
                crown=0.05, crownz=-0.10)
    die0 = dict(Wp=(-0.42, -0.20, 0.85), Wu=(-0.45, 0.1, 0.85), Ww=0.6, Ron=0.6, Rp=(-0.36, -0.2, 0.95), Ru=(0, -0.5, 0.8), Rf=(-0.5, -0.7, 0), Rw=0.5,
                Lp=(0.14, -0.26, 1.12), Lw=0.3, crown=0.6)
    vic = Clip("Victory", 2.6, [
        (0.0, mix(I)),
        (0.35, dict(hips=(0, 0.02, -0.13), hipsR=(6, 0, 0), spine=(10, 0, 0), chest=(14, 0, 0), head=(16, 0, 0), Wp=(-0.20, -0.34, 0.95), Wu=(0.10, -0.1, 1.0),
                    Lp=(0.10, -0.30, 0.98), Lf=(-0.6, -0.6, 0.3), Lu=(0.4, -0.2, 0.8), crown=0.8)),
        (0.80, dict(hips=(0, 0, 0.02), hipsR=(-4, 0, 0), spine=(-8, 0, 0), chest=(-14, 0, 0), head=(-14, 0, 0), Wp=(-0.48, -0.10, 1.44), Wu=(-0.30, 0.0, 1.0),
                    Lp=(0.52, -0.10, 1.50), Lu=(0.2, -0.8, 0.4), Lf=(0.45, -0.1, 0.9), Le=(1, 0.3, -0.3), crown=1.5, crownz=0.09)),
        (1.30, dict(hips=(0, 0, 0.015), Wp=(-0.50, -0.10, 1.46), Lp=(0.54, -0.10, 1.53), crown=1.4, crownz=0.07, head=(-16, 0, 0))),
        (1.80, dict(hips=(0, 0, -0.03), spine=(-3, 0, 0), chest=(-5, -4, 0), head=(-2, -8, 0), Wp=(-0.38, -0.20, 1.00), Wu=(-0.10, -0.06, 1.0), Ww=0.0,
                    Lp=(0.26, -0.40, 1.30), Lu=(0.95, 0.1, 0.2), Lf=(-0.05, -0.45, 0.9), crown=1.0, crownz=0.02)),
        (2.6, dict(hips=(0.02, 0, -0.03), hipsR=(0, 8, 2.5), spine=(-1, -2, -2), chest=(-4, -2, -1), head=(-2, -8, 3), Wp=(-0.36, -0.17, 0.96),
                   Lp=(0.26, -0.40, 1.28), crown=1.0, crownz=0.02)),
    ], lag={"head": 0.03})
    out = [idle(I, dur=2.8, extra=idle_x), run(I, carry, 7.0, foot=1.02, lean=15, lift=0.78, swing="L", twist=12), jump(I, up, reach=hi), fall(I, air), a1, a2, cast,
           dash(I, dsh), hit(I, ht), downed(I, "W", *dn, sink=-0.07), death(I, die0, gone, lie=-0.01, prop=14), vic.settle()]
    step = 360 / 7  # the crown has seven equal shards, so any multiple of this is seamless
    for c in out:
        old, turn = c.fn, step * max(1, round(70 * c.dur / step))

        def fn(t, p, old=old, turn=turn, dur=c.dur):
            if old:
                old(t, p)
            p["spin"] = (turn * t / dur,)
        c.fn = fn
    return out


# ------------------------------------------------------------------ rivet

def rivet():
    I = mix(STAND, hips=(0, 0, -0.035), hipsR=(0, -12, 0), spine=(4, 2, 0), chest=(5, 0, 0), head=(-6, 10, 3), Rd=0.0, Lon=1.0, Lo=(0, -0.255), Ld=0.018,
            Rfree=0.0, Lfree=0.25, fL=(0.05, -0.08, 0), fLr=(0, 14, 0), fR=(-0.05, 0.09, 0), fRr=(0, -30, 0), Wp=(-0.170, -0.165, 0.955), Wu=(-0.12, -0.42, 0.90),
            Wf=(0.42, -0.80, -0.35), Re=(-0.8, 0.8, -0.5), Le=(0.9, 0.2, -0.7), Ww=0.0, Lw=0.0, spin=0.0,
            Lp=(0.32, -0.20, 1.00), Lu=(-0.2, -0.5, 0.8), Lf=(0, -0.9, 0.3))
    carry = dict(Wp=(-0.165, -0.170, 0.99), Wu=(-0.30, -0.15, 0.94), Wf=(0.62, -0.72, 0.10), hips=(0, 0, 0))
    aim = dict(Wp=(-0.115, -0.255, 1.130), Wu=(0, 0.02, 1), Wf=(0.05, -1, 0.02), hipsR=(0, -16, 0), spine=(4, 4, 0), chest=(6, 6, 0), head=(-6, 6, -6),
               hips=(0, 0.0, -0.07), fL=(0.05, -0.16, 0), fR=(-0.06, 0.13, 0))
    kick = mix(aim, Wp=(-0.115, -0.190, 1.158), Wu=(0, 0.24, 0.97), Wf=(0.05, -0.97, 0.24), chest=(-4, 2, 0), spine=(-1, 2, 0), hips=(0, 0.030, -0.075), hipsR=(-2, -20, 0), head=(2, 10, -6))
    a1 = Clip("Attack1", 0.42, [  # restarts every 0.2 s: first and last frame are the same aiming pose, the kick comes at once
        (0.0, mix(I, aim)), (0.034, kick), (0.10, mix(aim, Wp=(-0.115, -0.268, 1.116), Wu=(0, -0.06, 1), Wf=(0.05, -1, -0.06), chest=(9, 7, 0), spine=(5, 4, 0), hips=(0, -0.012, -0.080))),
        (0.18, aim), (0.42, mix(I, aim)),
    ], lag={"head": 0.01})
    # one grenade, lobbed from the hip with the muzzle 30 degrees up; she has to step back to hold the gun
    lob = dict(Wp=(-0.185, -0.185, 0.985), Wu=(-0.04, 0.52, 0.86), Wf=(0.06, -0.86, 0.50), hipsR=(4, -26, 0), spine=(4, 6, 0), chest=(6, 10, 0), head=(-12, 12, 0), hips=(0, -0.02, -0.10),
               fL=(0.07, -0.18, 0), fR=(-0.08, 0.14, 0), fRr=(0, -34, 0))
    a2 = Clip("Attack2", 0.80, [
        (0.0, mix(I, lob)),
        (0.067, mix(lob, Wp=(-0.205, -0.055, 0.985), Wu=(-0.04, 0.68, 0.73), Wf=(0.06, -0.74, 0.67), hipsR=(-9, -34, 0), spine=(-8, -4, 0), chest=(-13, -6, 0), head=(12, 28, 4), hips=(-0.01, 0.10, -0.06),
                    fL=(0.07, -0.16, 0.05), fLr=(-14, 12, 0), fR=(-0.09, 0.26, 0.06), fRr=(16, -34, 0))),
        (0.15, mix(lob, Wp=(-0.205, -0.070, 0.970), Wu=(-0.04, 0.60, 0.80), Wf=(0.06, -0.80, 0.60), hipsR=(-6, -36, 0), spine=(-2, -4, 0), chest=(-8, -8, 0), head=(6, 32, 2), hips=(-0.02, 0.17, -0.17),
                    fL=(0.07, -0.14, 0.0), fR=(-0.10, 0.40, 0))),
        (0.27, mix(lob, Wp=(-0.190, -0.190, 0.960), Wu=(-0.04, 0.34, 0.94), Wf=(0.06, -0.94, 0.32), hipsR=(8, -28, 0), spine=(6, 4, 0), chest=(9, 8, 0), head=(-14, 14, 0), hips=(-0.01, 0.11, -0.20),
                    fL=(0.07, -0.14, 0), fR=(-0.10, 0.40, 0))),
        (0.42, mix(lob, Wp=(-0.180, -0.170, 0.965), Wu=(-0.08, 0.10, 0.99), Wf=(0.15, -0.97, 0.12), hipsR=(3, -20, 0), chest=(5, 4, 0), hips=(0, 0.08, -0.11), fL=(0.06, -0.12, 0), fR=(-0.09, 0.32, 0.03))),
        (0.80, mix(I)),
    ], lag={"head": 0.02})
    cast = Clip("Cast", 0.80, [  # slaps a gadget down in front of her
        (0.0, mix(I)),
        (0.09, dict(hips=(0, 0.03, -0.03), hipsR=(-4, 14, 0), spine=(-6, 8, 0), chest=(-10, 14, 0), head=(2, -16, 0), Lon=0.0, Lp=(0.42, 0.00, 1.50), Lu=(-0.4, 0.3, 0.8),
                    Lf=(0.3, -0.3, 0.95), Le=(1, 0.5, 0), Wp=(-0.38, -0.06, 1.00), Wu=(-0.5, 0.1, 0.85), Wf=(-0.5, -0.7, -0.4), fL=(0.06, -0.20, 0.08))),
        (0.20, dict(hips=(0, -0.13, -0.40), hipsR=(28, -10, 0), spine=(20, -6, 0), chest=(16, -8, 0), head=(-30, 8, 0), Lw=1.0, Lp=(0.09, -0.58, 0.27), Lu=(-0.8, -0.4, 0.3),
                    Lf=(0.0, -0.55, -0.83), Le=(1, 0.3, 0.2), Wp=(-0.36, -0.10, 0.96), fL=(0.06, -0.34, 0), fR=(-0.06, 0.24, 0.03), fRr=(42, -14, 0), toeR=(-34, 0, 0))),
        (0.26, dict(hips=(0, -0.13, -0.42), Lp=(0.09, -0.58, 0.25))),
        (0.42, dict(hips=(0, -0.11, -0.34), Lp=(0.12, -0.54, 0.38), Lw=1.0, Lon=0.0, head=(-32, 6, 0), hipsR=(24, -8, 0), fL=(0.06, -0.34, 0))),
        (0.80, mix(I)),
    ], lag={"head": 0.02, "Wp": 0.03, "Wu": 0.03})
    up = dict(Wp=(-0.18, -0.24, 1.16), Wf=(0.45, -0.75, 0.40))
    air = dict(Wp=(-0.24, -0.20, 1.14), Wu=(-0.35, -0.10, 0.92), Wf=(0.3, -0.8, 0.45), Lon=0.0, Lp=(0.44, -0.08, 1.28), Lu=(0.3, -0.9, 0.2), Lf=(0.8, -0.1, 0.55),
               Le=(0.4, 0.8, -0.5))
    dsh = dict(Wp=(-0.20, -0.02, 0.96), Wu=(-0.2, 0.5, 0.8), Wf=(0.2, -0.85, -0.4), Lon=0.0, Lp=(0.34, 0.22, 1.02), Lu=(0.3, -0.4, 0.8), Lf=(0.1, 0.8, -0.4), Le=(0.5, 0.5, 0.6))
    ht = dict(Wp=(-0.19, -0.14, 1.05), Wu=(-0.2, 0.2, 0.95), Wf=(0.4, -0.8, 0.4))
    dn = (dict(Wp=(-0.27, 0, 0.10), Wu=(0.90, 0.10, 0.25), Wf=(-0.10, -1.0, 0.15), Lon=0.0, Re=(-1.0, 0.3, 0.5)), dict(LB))
    gone = dict(Wp=(-0.62, 0.22, 0.10), Wu=(-0.92, 0.25, 0.05), Wf=(-0.25, -0.95, 0.0), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.52, 0.66, 0.10), Ru=(0.2, -0.9, 0.3), Rf=(-0.8, -0.3, 0.05),
                Re=(-0.6, 0.4, 0.5), Lw=1.0, Lp=(0.50, 0.95, 0.12), Lu=(0.75, -0.6, 0.1), Lf=(0.6, 0.75, 0.05), Le=(0.7, 0.2, 0.5))
    die0 = dict(Wp=(-0.34, -0.22, 0.75), Wu=(-0.5, 0.1, 0.85), Ww=0.5, Ron=0.6, Rp=(-0.34, -0.2, 0.92), Ru=(0, -0.5, 0.8), Rf=(-0.5, -0.7, 0), Rw=0.5, Lon=0.0,
                Lp=(0.16, -0.22, 1.06), Lu=(0.1, -0.6, 0.7), Lf=(-0.8, -0.3, 0.2), Lw=0.3)
    gone = dict(Wp=(-0.56, -0.62, 0.10), Wu=(-0.92, 0.25, 0.05), Wf=(-0.25, -0.95, 0.0), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.36, -0.98, 0.08), Ru=(0.8, -0.3, 0.1),
                Rf=(-0.2, -0.95, 0.0), Re=(-0.9, 0.2, 0.4), Lw=1.0, Lp=(0.44, -0.70, 0.08), Lu=(-0.5, -0.85, 0.1), Lf=(0.6, -0.6, 0.0), Le=(0.8, 0.3, 0.5))
    vic = Clip("Victory", 2.4, [
        (0.0, mix(I)),
        (0.20, dict(hips=(0, 0, -0.20), spine=(10, 0, 0), chest=(10, 0, 0), Lon=0.0, Lp=(0.26, -0.24, 0.96), Lu=(-0.3, -0.4, 0.85), Lf=(-0.1, -0.8, 0.5))),
        (0.40, dict(hips=(0, 0, 0.17), hipsR=(-4, 0, 0), spine=(-6, 0, 0), chest=(-10, 0, 0), head=(-14, 0, 6), Lp=(0.30, -0.06, 1.66), Lu=(-0.5, 0.2, 0.8), Lf=(0, 0.1, 1), Le=(1, .3, 0),
                    Wp=(-0.30, -0.14, 1.36), Wu=(-0.45, 0.35, 0.80), Wf=(-0.2, -0.6, 0.75), fL=(0.07, 0.08, 0.20), fR=(-0.06, 0.18, 0.26), fLr=(34, 14, 0), fRr=(50, -20, 0))),
        (0.60, dict(hips=(0, 0, -0.17), spine=(6, 0, 0), chest=(8, 0, 0), head=(-6, 0, 4), fL=(0.06, -0.08, 0), fR=(-0.06, 0.06, 0), fLr=(0, 14, 0), fRr=(0, -30, 0),
                    Lp=(0.30, -0.10, 1.50))),
        (0.78, dict(hips=(0, 0, 0.14), hipsR=(-4, 0, 0), spine=(-6, 0, 0), chest=(-10, 0, 0), head=(-14, 0, -6), Lp=(0.30, -0.06, 1.68), Wp=(-0.30, -0.14, 1.38),
                    fL=(0.07, 0.12, 0.22), fR=(-0.06, 0.10, 0.18), fLr=(46, 14, 0), fRr=(38, -20, 0))),
        (0.98, dict(hips=(0, 0, -0.16), spine=(6, 0, 0), chest=(8, 0, 0), fL=(0.06, -0.08, 0), fR=(-0.06, 0.08, 0), fLr=(0, 14, 0), fRr=(0, -30, 0), Lp=(0.30, -0.12, 1.45))),
        (1.30, dict(hips=(0.02, 0, -0.03), hipsR=(0, 10, 3), spine=(0, -4, -3), chest=(-3, -4, -2), head=(-4, -8, 8), Wp=(-0.29, -0.10, 1.27), Wu=(-0.55, 0.62, 0.55),
                    Wf=(-0.25, -0.35, 0.90), Lp=(0.17, -0.38, 1.40), Lu=(0.10, 0.0, 1.0), Lf=(-0.75, -0.55, 0.1), Le=(1, 0.2, -0.5))),
        (1.55, dict(Lp=(0.17, -0.44, 1.41), head=(-2, -8, 9))),
        (2.4, dict(hips=(0.02, 0, -0.035), hipsR=(0, 10, 3), spine=(0, -4, -3), chest=(-3, -4, -2), head=(-4, -8, 8), Wp=(-0.29, -0.10, 1.26), Lp=(0.17, -0.42, 1.40))),
    ], lag={"head": 0.03})
    out = [idle(I, dur=2.2, amp=1.15), run(I, carry, 6.9, dur=14 / 30, stance=0.21, land=-0.36, leg=0.86, foot=1.16, lean=13, twist=10, bounce=0.032, low=-0.055), jump(I, up), fall(I, air), a1, a2, cast,
           dash(I, dsh, snap=0.034, duck=12, over=dict(hips=(0, 0.04, -0.09), hipsR=(-6, -10, 0), chest=(-7, 0, 0), spine=(-5, 0, 0), head=(8, 0, 0))), hit(I, ht), downed(I, "W", *dn, sink=-0.06, foot=1.16), death_forward(I, die0, gone), vic.settle()]
    step = 360 / 4  # eight teeth but four spokes
    for c in out:
        old = c.fn
        rate = {"Attack2": 450, "Cast": 270, "Run": 180, "Dash": 360}.get(c.name, 60)
        turn = step * max(1, round(rate * c.dur / step))

        def fn(t, p, old=old, turn=turn, dur=c.dur):
            if old:
                old(t, p)
            p["spin"] = (turn * t / dur,)
        c.fn = fn
    return out


# ------------------------------------------------------------------ nyx

def nyx():
    I = mix(STAND, hips=(0, 0.0, -0.105), hipsR=(8, -18, 0), spine=(10, 4, 0), chest=(8, 4, 0), neck=(-6, 0, 0), head=(-14, 12, 0), fL=(0.06, -0.17, 0), fLr=(0, 16, 0),
            fR=(-0.05, 0.17, 0.012), fRr=(14, -34, 0), toeR=(-14, 0, 0), Rp=(-0.300, -0.115, 0.900), Ru=(0.16, -0.86, 0.42), Rf=(-0.05, -0.45, -0.85), Re=(-0.8, 0.9, -0.1),
            Lp=(0.275, -0.265, 1.030), Lu=(0.62, 0.35, 0.60), Lf=(-0.35, -0.85, 0.25), Le=(0.9, 0.4, -0.5), Rw=0.0, Lw=0.0)
    carry = dict(Rp=(-0.300, 0.175, 0.985), Ru=(-0.30, 0.35, 0.80), Rf=(-0.15, 0.85, -0.45), Re=(-0.6, -0.1, 0.8), Lp=(0.300, 0.175, 0.985), Lu=(0.30, -0.35, 0.80),
                 Lf=(0.15, 0.85, -0.45), Le=(0.6, -0.1, 0.8), hips=(0, 0, 0))
    a1 = Clip("Attack1", 0.44, [
        (0.0, mix(I)),
        (0.09, dict(hips=(-0.01, 0.03, -0.12), hipsR=(4, -34, 0), spine=(6, -16, 0), chest=(4, -24, 0), head=(-10, 56, 0), Rp=(-0.40, 0.02, 1.34), Ru=(-0.35, 0.35, 0.85),
                    Rf=(-0.45, -0.60, 0.60), Re=(-0.9, 0.7, 0.1), Lp=(0.18, -0.34, 1.08), fL=(0.05, -0.22, 0.05))),
        (0.17, dict(hips=(0.01, -0.13, -0.17), hipsR=(12, 8, 0), spine=(12, 8, 0), chest=(8, 14, 0), head=(-16, -14, 0), Rp=(-0.06, -0.52, 1.14), Ru=(-0.30, -0.35, 0.85),
                    Rf=(0.35, -0.92, -0.10), Lp=(0.34, -0.04, 1.02), Lf=(0.1, -0.5, -0.8), fL=(0.05, -0.36, 0), fLr=(0, 10, 0))),
        (0.215, dict(hips=(0.02, -0.14, -0.17), hipsR=(12, 24, 0), spine=(12, 14, 0), chest=(8, 24, 0), head=(-14, -42, 0), Rp=(0.20, -0.36, 0.93), Ru=(0.60, -0.55, 0.40),
                     Rf=(0.75, -0.30, -0.60), Re=(-0.7, -0.5, 0.5), Lp=(0.38, 0.06, 1.06))),
        (0.27, dict(hips=(0.02, -0.13, -0.16), Rp=(0.215, -0.33, 0.90), chest=(8, 26, 0), fL=(0.05, -0.36, 0))),
        (0.44, mix(I)),
    ], lag={"head": 0.01})
    a2 = Clip("Attack2", 0.70, [  # a backhand flick: needles or daggers leave the left hand in a fan; the right arm swings back as counterweight
        (0.0, mix(I, hips=(-0.02, 0.07, -0.17), hipsR=(6, -34, 0), spine=(8, -14, 0), chest=(6, -22, 0), head=(-14, 62, 0), Lp=(-0.13, -0.27, 1.25), Lu=(0.15, -0.35, 0.93), Lf=(-0.85, -0.45, 0.15),
                  Le=(0.9, -0.5, 0.1), Rp=(-0.30, -0.24, 0.98), Ru=(-0.20, -0.30, 0.9), Rf=(0.1, -0.9, -0.3), fL=(0.05, -0.26, 0.04), fR=(-0.05, 0.18, 0.01), toeL=(0, 0, 0))),
        (0.05, dict(hips=(0, -0.06, -0.18), hipsR=(12, -4, 0), spine=(11, 0, 0), chest=(8, 0, 0), head=(-20, 6, 0), Lp=(0.10, -0.46, 1.27), Lf=(-0.50, -0.85, 0.15), Lu=(0.30, -0.10, 0.95), fL=(0.05, -0.42, 0.01))),
        (0.10, dict(hips=(0.01, -0.20, -0.21), hipsR=(18, 22, 0), spine=(14, 10, 0), chest=(9, 16, 0), head=(-30, -34, 0), Lp=(0.28, -0.53, 1.27), Lu=(0.55, 0.05, 0.85), Lf=(0.20, -0.98, 0.10), Le=(0.9, -0.1, 0.1),
                    Rp=(-0.42, 0.14, 1.12), Ru=(-0.35, 0.30, 0.88), Rf=(-0.60, 0.70, -0.20), Re=(-0.8, 0.5, 0.4), fL=(0.05, -0.50, 0), fLr=(0, 6, 0), fR=(-0.04, 0.34, 0.06), fRr=(46, -12, 0), toeR=(-36, 0, 0))),
        (0.18, dict(hips=(0.02, -0.23, -0.22), hipsR=(18, 34, 0), spine=(13, 14, 0), chest=(6, 24, 0), head=(-28, -56, 0), Lp=(0.53, -0.26, 1.24), Lu=(0.75, 0.25, 0.60), Lf=(0.75, -0.65, -0.10),
                    Rp=(-0.40, 0.26, 1.20), Rf=(-0.45, 0.85, 0.05))),
        (0.31, dict(hips=(0.02, -0.21, -0.20), hipsR=(17, 33, 0), chest=(5, 24, 0), Lp=(0.54, -0.20, 1.18), Rp=(-0.40, 0.25, 1.16), fL=(0.05, -0.50, 0), fR=(-0.04, 0.34, 0.06), fRr=(46, -12, 0), toeR=(-36, 0, 0))),
        (0.70, mix(I, toeL=(0, 0, 0))),
    ], lag={"head": 0.01})
    cast = Clip("Cast", 0.72, [  # vanishing twirl: gathers the scarf round herself, then flings smoke down
        (0.0, mix(I)),
        (0.20, dict(hips=(0, 0.02, -0.03), hipsR=(0, 40, 0), spine=(-4, 14, 0), chest=(-4, 20, 0), head=(6, -50, 0), Rp=(0.05, -0.30, 1.42), Ru=(0.5, 0.2, 0.8), Rf=(0.6, -0.5, 0.6),
                    Re=(-0.9, -0.3, 0.3), Lp=(0.32, 0.16, 1.02), Lu=(0.3, -0.4, 0.8), Lf=(0.2, 0.7, -0.6), fR=(-0.05, 0.02, 0.05))),
        (0.34, dict(hips=(0, -0.04, -0.33), hipsR=(22, -30, 0), spine=(20, -14, 0), chest=(14, -22, 0), head=(-28, 44, 0), Rp=(-0.42, -0.10, 0.62), Ru=(-0.3, 0.75, 0.4),
                    Rf=(-0.55, -0.15, -0.8), Re=(-0.8, 0.5, 0.4), Lp=(0.20, -0.42, 1.20), Lu=(-0.45, 0.1, 0.9), Lf=(-0.7, -0.65, 0.2), Le=(0.9, 0.0, 0.2), fL=(0.07, -0.28, 0),
                    fR=(-0.07, 0.26, 0.04), fRr=(40, -30, 0), toeR=(-34, 0, 0))),
        (0.46, dict(hips=(0, -0.04, -0.35), Rp=(-0.44, -0.06, 0.61), chest=(15, -24, 0), fL=(0.07, -0.28, 0))),
        (0.72, mix(I)),
    ], lag={"head": 0.015})
    up = dict(Rp=(-0.42, 0.02, 1.16), Lp=(0.42, 0.02, 1.16), Rf=(-0.75, -0.2, -0.4), Lf=(0.75, -0.2, -0.4), Ru=(-0.3, -0.5, 0.8), Lu=(0.3, 0.5, 0.8))
    air = dict(Rp=(-0.46, 0.06, 1.28), Ru=(-0.55, -0.40, 0.70), Rf=(-0.85, 0.15, -0.10), Re=(-0.4, 0.8, -0.3), Lp=(0.46, 0.06, 1.28), Lu=(0.40, 0.55, 0.70), Lf=(0.85, 0.15, -0.10),
               Le=(0.4, 0.8, -0.3))
    dsh = dict(Rp=(-0.27, 0.30, 1.10), Ru=(-0.15, 0.45, 0.85), Rf=(-0.10, 0.90, -0.10), Re=(-0.6, 0.0, 0.8), Lp=(0.10, -0.40, 1.22), Lu=(0.25, 0.25, 0.9), Lf=(-0.80, -0.55, 0.1),
               Le=(0.9, -0.2, 0.2))
    ht = dict(Rp=(-0.34, -0.08, 1.05), Lp=(0.20, -0.30, 1.22), Lf=(-0.7, -0.5, 0.4))
    dn = (dict(Rp=(-0.25, 0, 0.060), Ru=(0.30, -0.95, 0.10), Rf=(-0.85, -0.3, -0.35), Re=(-1, 0.3, 0.5)), dict(LB))
    hi = dict(Rp=(-0.44, 0.00, 1.52), Lp=(0.44, 0.00, 1.52), Rf=(-0.6, -0.1, 0.75), Lf=(0.6, -0.1, 0.75), Ru=(-0.5, -0.4, -0.5), Lu=(0.5, 0.4, 0.5))
    gone = dict(Rp=(-0.58, 0.45, 0.065), Ru=(0.15, -0.95, 0.12), Rf=(-0.95, -0.15, 0.0), Rw=1.0, Re=(-0.6, 0.4, 0.5), Lp=(0.44, 0.92, 0.065), Lu=(-0.80, 0.55, 0.12), Lf=(0.55, 0.80, 0.0),
                Lw=1.0, Le=(0.7, 0.2, 0.5), Lqw=1.0, Lq=(0.78, 0.86, 0.035), Lqu=(0.75, 0.60, 0.02), Lqf=(0.0, 0.0, 1.0), Rqw=1.0, Rq=(-0.86, 0.20, 0.035), Rqu=(-0.45, -0.90, 0.02), Rqf=(0.0, 0.0, 1.0))
    die0 = dict(Rp=(-0.36, -0.16, 0.95), Lp=(0.10, -0.24, 1.10), Lf=(-0.8, -0.3, 0.1), Lu=(0.4, -0.3, 0.8))
    spin = [(0.62 + 0.09 * i, dict(Ru=u, Rf=f)) for i, (u, f) in enumerate((((0, 0.1, 1), (0, -1, 0.1)), ((0, -1, 0.1), (0, -0.1, -1)), ((0, -0.1, -1), (0, 1, -0.1)),
                                                                            ((0, 1, -0.1), (0, 0.1, 1)), ((0, 0.1, 1), (0, -1, 0.1))))]
    vic = Clip("Victory", 2.4, [
        (0.0, mix(I)),
        (0.30, dict(hips=(0, 0, -0.16), chest=(12, 0, 0), Rp=(-0.24, -0.28, 0.98), Lp=(0.24, -0.26, 0.98))),
        (0.55, dict(hips=(-0.02, 0, -0.02), hipsR=(0, -12, -3), spine=(-3, 4, 3), chest=(-6, 4, 2), head=(-4, 8, -4), neck=(0, 0, 0), fL=(0.05, -0.10, 0), fR=(-0.02, 0.05, 0),
                    fRr=(0, -22, 0), toeR=(0, 0, 0), Rp=(-0.34, -0.16, 1.52), Ru=(0, 0.1, 1), Rf=(0, -1, 0.1), Re=(-1, 0.3, -0.2), Lp=(0.215, 0.02, 0.905), Lu=(-0.1, 0.55, 0.5),
                    Lf=(-0.55, -0.35, -0.7), Le=(1, 0.7, 0))),
        (0.95, dict(Rp=(-0.34, -0.17, 1.55), Ru=(0.0, 0.25, 1), Rf=(0, -1, 0.25), head=(-10, 2, -4), hips=(-0.02, 0, -0.015))),
        (1.35, dict(Rp=(-0.12, -0.36, 1.36), Ru=(0.90, -0.10, 0.35), Rf=(0.30, -0.5, 0.8), Re=(-1, 0.1, -0.4), head=(4, 14, -6), hips=(-0.025, 0, -0.03), Lp=(0.215, 0.02, 0.905))),
        (2.4, dict(Rp=(-0.12, -0.36, 1.35), Ru=(0.90, -0.10, 0.35), Rf=(0.30, -0.5, 0.8), head=(2, 14, -6), hips=(-0.025, 0, -0.03), hipsR=(0, -12, -3), spine=(-3, 4, 3), chest=(-4, 4, 2),
                   Lp=(0.215, 0.02, 0.905), fL=(0.05, -0.10, 0), fR=(-0.02, 0.05, 0), fRr=(0, -22, 0))),
    ], lag={"head": 0.03})

    def idle_x(t, a, p):
        w = smooth(0.12, 0.26, t / 2.6) * (1 - smooth(0.70, 0.86, t / 2.6))  # turns the left blade up to the light, holds it, lets it sink again
        add3(p, "Lp", (0.015 * w, -0.030 * w, 0.075 * w))
        add3(p, "Lu", (0.05 * S(a) - 0.75 * w, -0.45 * w, 0.10 * w))
        add3(p, "Lf", (0.10 * w, -0.05 * w, 0.55 * w))
        add3(p, "head", (3 * w + 1.6 * S(a - 1.35), 7 * w, -3 * w))
        add3(p, "hips", (0.014 * S(a), 0, 0))
        add3(p, "chest", (0, 0, -1.5 * S(a - 0.2)))
    die = death(I, dict(die0, Lqw=0.0, Rqw=0.0), gone, lie=-0.035, prop=5)
    for k, t0 in (("Lqw", 0.52), ("Rqw", 0.46)):
        die.tracks[k] = Track([(0.0, (0.0,)), (t0, (0.0,)), (t0 + 0.20, (0.7,)), (t0 + 0.32, (1.0,)), (1.35, (1.0,))], False, die.dur)
    # the left dagger turns over in the air before it lands, otherwise its point goes through the ground
    die.tracks["Lq"] = Track([(0.0, (0.70, 0.75, 0.30)), (0.68, (0.74, 0.82, 0.26)), (0.88, gone["Lq"]), (1.35, gone["Lq"])], False, die.dur)
    return [idle(I, dur=2.6, amp=1.2, extra=idle_x), run(I, carry, 7.7, dur=14 / 30, stance=0.21, land=-0.44, foot=0.98, lean=27, twist=9, bounce=0.020, low=-0.12, head_up=26, roll=2, wide=0.03), jump(I, up, reach=hi), fall(I, air),
            a1, a2, cast, dash(I, dsh, dur=0.36), hit(I, ht), downed(I, "R", *dn), die, vic.settle()]


# ------------------------------------------------------------------ maren

def maren():
    I = mix(STAND, hips=(0.022, 0, -0.030), hipsR=(0, 12, 3), spine=(-1, -4, -3), chest=(-2, -4, -2), head=(0, -6, 3), Lon=0.0, Rd=0.0, fL=(0.05, -0.04, 0), fLr=(0, 20, 0),
            fR=(-0.05, -0.06, 0), fRr=(0, -16, 0), Wp=(-0.36, -0.15, 0.97), Wu=(-0.08, -0.04, 1.0), Wf=(0.25, -1, 0), Re=(-0.9, 0.6, -0.5), Lp=(0.30, -0.29, 1.05), Lu=(0.95, -0.10, 0.05),
            Lf=(-0.10, -0.95, 0.12), Le=(0.9, 0.6, -0.6), Ww=0.0, Lw=0.0, orb=1.0, orbo=(0, 0, 0), spin=0.0)

    def idle_x(t, a, p):
        add3(p, "Lp", (0.010 * S(a), 0, 0.014 * S(a - 0.5)))
        p["orbo"] = (0, 0, 0.018 * S(a - 1.2))
    carry = dict(Wp=(-0.29, -0.12, 0.99), Wu=(-0.16, -0.78, 0.55), Wf=(0.2, -0.6, -0.8), hips=(0, 0, 0), orb=0.8)
    a1 = Clip("Attack1", 0.55, [  # trident lunge that throws a jet of water
        (0.0, mix(I)),
        (0.15, dict(hips=(-0.01, 0.10, -0.09), hipsR=(-2, -30, 0), spine=(-2, -14, 0), chest=(-4, -20, 0), head=(4, 56, 0), Wp=(-0.26, 0.12, 1.16), Wu=(0.14, -0.98, 0.08), Wf=(0.9, 0.1, 0),
                    Lp=(0.20, -0.46, 1.18), Lu=(0.6, 0.0, 0.8), Lf=(-0.2, -1, 0), fL=(0.03, -0.17, 0.04), orb=0.75, Re=(-0.8, 0.9, 0.2))),
        (0.23, dict(hips=(0.0, -0.17, -0.17), hipsR=(12, 6, 0), spine=(8, 8, 0), chest=(6, 14, 0), head=(-12, -20, 0), Wp=(-0.09, -0.48, 1.16), Wu=(0.02, -1.0, 0.02), Lp=(0.38, 0.06, 1.05),
                    Lu=(0.6, -0.5, 0.6), Lf=(0.4, 0.4, -0.7), fL=(0.03, -0.40, 0), fLr=(0, 6, 0), fR=(-0.04, 0.22, 0.03), fRr=(30, -14, 0), toeR=(-24, 0, 0), orb=0.45)),
        (0.28, dict(hips=(0.0, -0.19, -0.18), Wp=(-0.08, -0.51, 1.15), chest=(7, 16, 0))),
        (0.36, dict(hips=(0.0, -0.17, -0.16), Wp=(-0.10, -0.46, 1.15), Wu=(0.02, -0.99, 0.10), fL=(0.03, -0.40, 0), orb=0.6)),
        (0.55, mix(I)),
    ], lag={"head": 0.015})
    a2 = Clip("Attack2", 0.80, [  # hurls the orb like a breaker, then lets a new one gather in the palm
        (0.0, mix(I, hips=(0, 0.10, -0.14), hipsR=(-2, 30, 0), spine=(-2, 14, 0), chest=(-6, 28, 0), head=(2, -58, 0), Lp=(0.38, 0.18, 1.16), Lu=(0.7, 0.4, 0.4), Lf=(0.5, -0.2, 0.85), Le=(0.9, 0.6, -0.4),
                  Wp=(-0.24, -0.38, 1.10), Wu=(-0.62, -0.20, 0.76), fR=(-0.05, -0.20, 0.04), orb=1.6, orbo=(0, 0, 0.05), toeL=(0, 0, 0))),
        (0.08, dict(hips=(0, -0.13, -0.15), hipsR=(9, -12, 0), spine=(8, -8, 0), chest=(7, -18, 0), head=(-10, 32, 0), Lp=(0.08, -0.55, 1.26), Lu=(0.9, 0.1, 0.4), Lf=(-0.05, -0.55, 0.83), fR=(-0.05, -0.36, 0),
                    fRr=(0, -6, 0), orb=1.5, orbo=(0, -0.10, 0.06))),
        (0.10, dict(Wp=(-0.38, 0.03, 1.02), Wu=(-0.62, 0.45, 0.65), fL=(0.05, 0.16, 0.01), fLr=(26, 14, 0), toeL=(-18, 0, 0), orb=1.0, orbo=(0, -0.45, 0.06))),
        (0.12, dict(orb=0.02, orbo=(0, -0.80, 0.05))),
        (0.17, dict(hips=(0, -0.19, -0.19), hipsR=(13, -20, 0), spine=(9, -11, 0), chest=(9, -25, 0), head=(-12, 44, 0), Lp=(0.06, -0.60, 1.21), Wp=(-0.40, 0.09, 1.05), Wu=(-0.60, 0.58, 0.55), orbo=(0, 0, 0))),
        (0.34, dict(hips=(0, -0.16, -0.16), hipsR=(11, -17, 0), chest=(7, -21, 0), Lp=(0.12, -0.52, 1.12), Lf=(-0.05, -0.80, 0.50), orb=0.05, orbo=(0, 0, 0), fR=(-0.05, -0.36, 0), fL=(0.05, 0.16, 0.01))),
        (0.55, dict(orb=0.75)),
        (0.80, mix(I, toeL=(0, 0, 0))),
    ], lag={"head": 0.02, "Wp": 0.02, "Wu": 0.05})
    cast = Clip("Cast", 1.0, [  # raises the tide: both arms sweep up, trident planted
        (0.0, mix(I)),
        (0.22, dict(hips=(0, 0.0, -0.17), hipsR=(12, 0, 0), spine=(12, 0, 0), chest=(12, 0, 0), head=(-4, 0, 0), Wp=(-0.36, -0.26, 0.84), Wu=(-0.06, 0.02, 1.0), Ww=1.0, Lp=(0.26, -0.36, 0.72), Lu=(0.95, 0, 0.1),
                    Lf=(0.0, -0.95, -0.2), orb=1.0, fL=(0.07, -0.12, 0), fR=(-0.06, 0.04, 0))),
        (0.50, dict(hips=(0, 0.02, 0.01), hipsR=(-6, 0, 0), spine=(-8, 0, 0), chest=(-12, 0, 0), head=(-14, 0, 0), Wp=(-0.38, -0.26, 1.02), Wu=(-0.04, 0.02, 1.0), Ww=1.0, Lp=(0.36, -0.22, 1.60), Lu=(0.8, 0.5, 0.2),
                    Lf=(0.15, -0.45, 0.90), Le=(1, 0.3, -0.3), orb=1.9, orbo=(0, 0, 0.08))),
        (0.68, dict(hips=(0, 0.02, 0.015), Wp=(-0.38, -0.26, 1.03), Lp=(0.36, -0.22, 1.63), Ww=1.0, orb=2.0, orbo=(0, 0, 0.11), head=(-16, 0, 0))),
        (1.0, mix(I)),
    ], lag={"head": 0.03})
    up = dict(Wp=(-0.34, -0.18, 1.12), Lp=(0.42, -0.18, 1.24), Lf=(0.45, -0.6, 0.6))
    air = dict(Wp=(-0.38, -0.16, 1.16), Wu=(-0.32, -0.12, 0.94), Lp=(0.47, -0.12, 1.30), Lu=(0.6, 0.6, 0.3), Lf=(0.65, -0.45, 0.55), Le=(0.4, 0.8, -0.5))
    dsh = dict(Wp=(-0.20, -0.36, 1.14), Wu=(0.05, -0.94, 0.48), Lp=(0.34, 0.22, 1.02), Lu=(0.6, 0.1, 0.8), Lf=(0.2, 0.85, -0.45), Le=(0.5, 0.4, 0.6), orb=0.5)
    ht = dict(Wp=(-0.36, -0.14, 1.02), Wu=(-0.28, 0.20, 0.93), Lp=(0.24, -0.32, 1.18), Lf=(-0.4, -0.5, 0.7), Lu=(-0.1, -0.8, 0.1), orb=0.6)
    dn = (dict(Wp=(-0.25, 0, 0.065), Wu=(0.42, -0.90, 0.08), Wf=(-0.8, -0.3, -0.4), Re=(-1.0, 0.3, 0.5), orb=0.02), dict(LB))
    gone = dict(Wp=(-0.72, 0.25, 0.06), Wu=(-0.40, 0.90, 0.02), Wf=(0.1, 0.0, 1), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.50, 0.62, 0.08), Ru=(0.2, -0.9, 0.3), Rf=(-0.8, -0.3, 0.05), Re=(-0.6, 0.4, 0.5),
                Lw=1.0, Lp=(0.48, 0.93, 0.09), Lu=(0.75, -0.6, 0.1), Lf=(0.6, 0.75, 0.05), Le=(0.7, 0.2, 0.5), orb=0.02)
    die0 = dict(Wp=(-0.42, -0.20, 0.85), Wu=(-0.45, 0.1, 0.85), Ww=0.6, Ron=0.6, Rp=(-0.36, -0.2, 0.95), Ru=(0, -0.5, 0.8), Rf=(-0.5, -0.7, 0), Rw=0.5, Lp=(0.14, -0.26, 1.12), Lw=0.3, orb=0.2)
    vic = Clip("Victory", 2.8, [
        (0.0, mix(I)),
        (0.35, dict(hips=(0, 0.0, -0.12), hipsR=(4, 34, 0), spine=(6, 10, 0), chest=(8, 14, 0), head=(6, -30, 0), Lp=(0.34, 0.02, 0.86), Lu=(0.9, 0.2, 0.1), Lf=(0.2, -0.9, -0.2), Wp=(-0.32, -0.30, 1.0), orb=0.9)),
        (0.80, dict(hips=(0, 0.0, 0.01), hipsR=(-3, -16, 0), spine=(-8, -6, 0), chest=(-12, -8, 0), head=(-14, 14, 0), Lp=(0.26, -0.26, 1.64), Lu=(0.9, 0.35, 0.1), Lf=(-0.15, -0.5, 0.85), Le=(1, 0.3, -0.3),
                    Wp=(-0.44, -0.10, 1.10), Wu=(-0.25, 0.05, 1.0), orb=1.8, orbo=(0, 0, 0.10))),
        (1.30, dict(hips=(0, 0.0, 0.0), Lp=(0.28, -0.24, 1.66), orb=2.0, orbo=(0, 0, 0.12), head=(-16, 14, 0), chest=(-13, -8, 0))),
        (1.85, dict(hips=(0.022, 0, -0.03), hipsR=(0, 12, 3), spine=(-1, -4, -3), chest=(-3, -4, -2), head=(4, -10, 5), Lp=(0.19, -0.40, 1.20), Lu=(0.95, 0.1, 0.1), Lf=(-0.2, -0.85, 0.4), Wp=(-0.36, -0.15, 0.98),
                    Wu=(-0.08, -0.04, 1.0), orb=1.05, orbo=(0, 0, 0.02))),
        (2.8, dict(hips=(0.022, 0, -0.03), hipsR=(0, 12, 3), spine=(-1, -4, -3), chest=(-3, -4, -2), head=(1, -12, 6), Lp=(0.19, -0.40, 1.19), orb=1.0, orbo=(0, 0, 0.0), Wp=(-0.36, -0.15, 0.97))),
    ], lag={"head": 0.03})
    out = [idle(I, dur=3.0, sway=1.5, extra=idle_x), run(I, carry, 7.0, lean=15, swing="L", twist=12), jump(I, up), fall(I, air), a1, a2, cast, dash(I, dsh), hit(I, ht),
           downed(I, "W", *dn), death(I, die0, gone, lie=0.03, prop=6), vic.settle()]
    for c in out:
        old, turn = c.fn, 360 * max(1, round(110 * c.dur / 360))

        def fn(t, p, old=old, turn=turn, dur=c.dur):
            if old:
                old(t, p)
            p["spin"] = (turn * t / dur,)
        c.fn = fn
    return out


# ------------------------------------------------------------------ blackjack

def blackjack():
    """Extra channels (see the hooks in blackjack.py): rise split drop gather bridge | card fly | coin walk knuckle toss flip | dice throw rattle."""
    prop = dict(rise=0.0, split=0.0, drop=0.0, gather=0.0, bridge=0.0, card=1.0, fly=0.0, coin=1.0, walk=0.0, knuckle=1.0, toss=0.0, flip=0.0, dice=0.0, throw=0.0, rattle=0.0, hato=(0, 0, 0), hatr=(0, 0, 0), hatw=0.0,
                hatp=(-0.20, 1.50, 0.035), hatt=(0, 0, 0))
    coin = dict(Rp=(-0.205, -0.350, 1.085), Ru=(-0.27, 0.30, 0.82), Rf=(0.87, -0.24, 0.30), Re=(-1.0, 0.25, -0.45))
    palm = dict(Lu=(0.86, -0.44, 0.24), Lf=(-0.36, -0.86, -0.34), Le=(0.80, 0.55, -0.60))  # palm up, the deck lies on it
    spread = dict(palm, Lp=(0.330, -0.285, 1.110))
    I = mix(STAND, prop, coin, spread, hips=(-0.030, 0, -0.030), hipsR=(0, -10, -4), spine=(-1, 5, 4), chest=(-1, 5, 3), head=(2, 2, -5), neck=(0, 0, 0),
            fL=(0.075, -0.13, 0), fLr=(0, 24, 0), fR=(-0.005, 0.045, 0), fRr=(0, -20, 0), Lw=0.0, Rw=0.0)

    def idle_x(t, a, p):
        p["walk"] = ((t / 1.6) % 1.0,)
        add3(p, "Lp", (0, 0, 0.008 * S(2 * a - 0.5)))
        add3(p, "Lf", (0, 0, 0.06 * S(a - 0.3)))
        add3(p, "Rp", (0, 0, 0.010 * S(4 * a)))
        add3(p, "toeL", (-9 * max(0.0, S(4 * a)) * max(0.0, S(a)), 0, 0))  # taps his foot
    carry = dict(palm, knuckle=0.0, Lp=(0.325, -0.285, 1.125), hips=(0, 0, 0))
    # ---- card flick, 0.4 s so that it can repeat at his rate of fire: two fingers land on the deck and snap forward, and the top card shoots off it
    deck = dict(palm, Lf=(-0.36, -0.92, -0.06), Lp=(0.215, -0.310, 1.090))
    a1 = Clip("Attack1", 0.40, [
        (0.0, mix(I)),
        (0.03, dict(coin=0.0, knuckle=0.0)),
        (0.075, dict(deck, hipsR=(0, 8, -2), spine=(2, 6, 2), chest=(5, 8, 2), head=(6, -16, -3), Rp=(0.010, -0.270, 1.165), Ru=(0.05, 0.10, 1.0), Rf=(0.92, -0.36, -0.10), Re=(-0.9, -0.45, 0.25),
                     fly=0.0, card=1.0, hips=(-0.02, 0.01, -0.05))),
        (0.10, dict(deck, Rp=(0.030, -0.350, 1.175), Rf=(0.62, -0.78, -0.02), fly=0.16)),
        (0.135, dict(Lp=(0.225, -0.290, 1.080), hipsR=(3, -8, -3), spine=(3, -4, 2), chest=(5, -8, 2), head=(2, 14, -3), Rp=(0.020, -0.450, 1.205), Ru=(0.05, 0.10, 1.0), Rf=(0.10, -0.98, 0.12),
                     Re=(-0.9, 0.0, 0.0), fly=0.62, hips=(-0.02, -0.05, -0.06), fL=(0.075, -0.16, 0))),
        (0.175, dict(fly=1.20, card=1.0, Rp=(-0.030, -0.480, 1.235), Rf=(-0.12, -0.96, 0.26))),
        (0.18, dict(card=0.0)),
        (0.23, dict(Lp=(0.265, -0.285, 1.085), Rp=(-0.070, -0.470, 1.230), Ru=(0.0, 0.25, 0.95), Rf=(-0.15, -0.95, 0.22), chest=(2, -9, 2), head=(0, 16, -3), hipsR=(2, -9, -3), fly=1.20, card=0.0, coin=0.0,
                    knuckle=0.0)),
        (0.24, dict(fly=0.0, card=0.0)),
        (0.33, dict(coin=1.0, knuckle=0.7, card=1.0)),
        (0.40, mix(I)),
    ], lag={"head": 0.01})
    # ---- loaded dice: they leave the hand at 0.1 s, underhand; then he shows the empty palm and flips his coin without watching the roll
    a2 = Clip("Attack2", 0.80, [
        (0.0, mix(I, hipsR=(2, -36, 0), spine=(2, -11, 0), chest=(4, -17, 0), head=(0, 55, -4), hips=(-0.03, 0.06, -0.12), Rp=(-0.36, 0.20, 0.88), Ru=(0.85, 0.20, -0.20), Rf=(-0.10, 0.45, -0.85),
                  Re=(-0.8, 0.8, 0.3), dice=1.0, coin=0.0, knuckle=0.0, throw=0.0, rattle=0.6, fL=(0.07, -0.24, 0.04), Lp=(0.29, -0.36, 1.06))),
        (0.05, dict(hipsR=(6, -8, 0), spine=(6, -2, 0), chest=(5, -4, 0), hips=(-0.01, -0.03, -0.15), Rp=(-0.27, -0.26, 0.80), Rf=(0.0, -0.60, -0.75), rattle=0.0, fL=(0.07, -0.34, 0.01))),
        (0.10, dict(hipsR=(10, 16, 0), spine=(9, 9, 0), chest=(6, 13, 0), head=(-14, -30, 0), hips=(0.0, -0.15, -0.17), Rp=(-0.150, -0.590, 1.000), Ru=(1.0, 0.05, 0.05), Rf=(0.05, -0.90, 0.45),
                    Re=(-0.9, 0.3, -0.6), dice=1.0, throw=0.10, fL=(0.07, -0.36, 0), Lp=(0.42, 0.02, 1.06), fR=(-0.02, 0.12, 0.02), fRr=(22, -20, 0), toeR=(-14, 0, 0))),
        (0.133, dict(dice=1.0, throw=0.80, Rp=(-0.130, -0.590, 1.180), Rf=(0.05, -0.70, 0.75))),
        (0.15, dict(dice=0.0, throw=1.0)),
        (0.19, dict(hipsR=(8, 22, 0), chest=(1, 18, 0), Rp=(-0.150, -0.500, 1.420), Ru=(0.9, 0.3, 0.2), Rf=(0.05, -0.15, 1.0), hips=(0.0, -0.17, -0.15), throw=0.0, head=(-10, -36, 0), Lp=(0.45, 0.08, 1.08))),
        (0.30, dict(Rp=(-0.170, -0.470, 1.400), hips=(0.0, -0.15, -0.13), hipsR=(7, 20, 0), coin=0.0, toss=0.0, flip=0.0, fL=(0.07, -0.36, 0), fR=(-0.02, 0.12, 0.02))),
        (0.38, dict(Rp=(-0.235, -0.380, 1.120), Ru=(0.30, -0.30, 0.90), Rf=(0.35, -0.90, 0.10), Re=(-0.9, 0.5, -0.5), coin=1.0, toss=0.02, flip=60.0, hips=(-0.02, -0.06, -0.09))),
        (0.50, dict(toss=0.42, flip=520.0, head=(-12, 6, -5), Rp=(-0.235, -0.370, 1.100))),
        (0.62, dict(toss=0.03, flip=1020.0, Rp=(-0.235, -0.370, 1.110), knuckle=0.2)),
        (0.65, dict(toss=0.0, flip=1080.0)),
        (0.80, mix(I, flip=1080.0, toeR=(0, 0, 0))),
    ], lag={"head": 0.012})
    # ---- jackpot: reaches up for a lever that is not there and pulls it
    cast = Clip("Cast", 0.95, [
        (0.0, mix(I)),
        (0.20, dict(hips=(-0.01, 0.0, 0.0), hipsR=(-3, -16, -4), spine=(-5, -4, 4), chest=(-8, -8, 4), head=(-14, 14, -4), Rp=(-0.40, -0.26, 1.66), Ru=(1.0, 0.10, 0.10), Rf=(0.10, -0.55, 0.85),
                    Re=(-1.0, 0.1, -0.5), knuckle=0.0, coin=0.0, Lp=(0.30, -0.28, 1.00))),
        (0.30, dict(Rp=(-0.40, -0.27, 1.69), hips=(-0.01, 0, 0.005))),
        (0.42, dict(hips=(-0.02, -0.02, -0.20), hipsR=(12, -8, 0), spine=(10, -4, 0), chest=(12, -4, 0), head=(-14, 8, 0), Rp=(-0.38, -0.36, 0.86), Ru=(1.0, 0.0, 0.10), Rf=(0.10, -0.85, -0.50),
                    fL=(0.09, -0.22, 0), Lp=(0.28, -0.32, 1.00))),
        (0.50, dict(hips=(-0.02, -0.02, -0.18), Rp=(-0.38, -0.35, 0.90))),
        (0.64, dict(hips=(-0.02, 0.0, -0.02), hipsR=(-4, 6, 0), spine=(-6, 4, 0), chest=(-10, 8, 0), head=(-12, -8, -6), Lp=(0.36, -0.34, 1.34), Lu=(0.85, -0.40, 0.10), Lf=(-0.42, -0.88, 0.15),
                    Le=(1.0, 0.1, -0.4), rise=1.0, Rp=(-0.44, -0.10, 1.02), Ru=(0.6, -0.5, 0.6), Rf=(-0.75, -0.55, 0.10), coin=0.0, fL=(0.075, -0.13, 0))),
        (0.76, dict(Lp=(0.36, -0.34, 1.32), rise=0.85, chest=(-9, 8, 0), Rp=(-0.45, -0.10, 1.04), coin=0.0)),
        (0.95, mix(I)),
    ], lag={"head": 0.015})
    # ---- riffle shuffle: nothing below the spine moves, so it can play over the run
    lh = dict(Lu=(0.72, -0.60, 0.35), Lf=(-0.64, -0.76, 0.05), Le=(1.0, 0.2, -0.6))
    rh = dict(Ru=(-0.25, -0.45, 0.85), Rf=(0.80, -0.60, 0.0), Re=(-1.0, 0.2, -0.6))
    rif = []
    for i in range(6):  # five cards fall in turn while the hands close in, each with a small bounce
        c = 1 - i / 5
        rif.append((0.46 + 0.075 * i, dict(drop=float(i), Lp=(0.105 + 0.060 * c, -0.330, 1.055 + 0.030 * c + 0.010 * (i % 2)), Rp=(-0.105 - 0.060 * c, -0.330, 1.055 + 0.030 * c + 0.010 * ((i + 1) % 2)))))
    reload = Clip("Reload", 1.40, [
        (0.0, mix(I)),
        (0.08, dict(coin=0.0, knuckle=0.3)),
        (0.17, mix(lh, rh, spine=(1, 1, 1), chest=(4, 0, 0), head=(17, 0, -2), Lp=(0.060, -0.335, 1.060), Rp=(-0.065, -0.330, 1.100), knuckle=0.0, split=0.0, coin=0.0)),
        (0.30, dict(split=1.0, Lp=(0.130, -0.335, 1.075), Rp=(-0.150, -0.330, 1.100))),
        (0.38, dict(Lp=(0.215, -0.330, 1.130), Rp=(-0.215, -0.330, 1.130), drop=0.0, head=(14, 0, -2))),
        *rif,
        (0.90, dict(bridge=1.0, gather=0.0, Lp=(0.135, -0.330, 1.110), Rp=(-0.135, -0.330, 1.110), head=(12, 0, -2), chest=(2, 0, 0))),
        (0.97, dict(bridge=0.0, Lp=(0.105, -0.330, 1.050), Rp=(-0.105, -0.330, 1.050), gather=0.0, chest=(5, 0, 0))),
        (1.08, dict(gather=1.0, split=1.0, drop=5.0, Lp=(0.120, -0.350, 1.080), Rp=(-0.140, -0.330, 1.060), head=(10, 0, -3))),
        (1.12, dict(gather=1.0, split=0.0, drop=0.0)),
        (1.20, dict(palm, gather=0.0, Lp=(0.33, -0.32, 1.17), rise=0.8, chest=(-4, 8, 3), spine=(-2, 6, 4), head=(-4, -8, -5), Rp=(-0.24, -0.33, 1.04), coin=0.0)),
        (1.28, dict(rise=0.0, Lp=(0.31, -0.31, 1.09), coin=1.0)),
        (1.40, mix(I)),
    ], lag={"head": 0.02})
    up = dict(knuckle=0.0, Rp=(-0.36, -0.10, 1.12), Rf=(-0.55, -0.75, 0.1), Ru=(0.6, -0.4, 0.7), Lp=(0.36, -0.26, 1.18))
    hold_hat = dict(knuckle=0.0, coin=0.0, Rp=(-0.215, -0.235, 1.665), Ru=(0.55, -0.20, -0.75), Rf=(0.60, -0.10, 0.75), Re=(-1.0, -0.1, -0.2))
    air = dict(hold_hat, Lp=(0.42, -0.24, 1.22), Lu=(0.75, -0.60, 0.10), Lf=(-0.45, -0.88, 0.15), Le=(0.7, 0.6, -0.4), head=(12, 4, -4))
    # slips away with the deck held close, hat pulled low
    dsh = dict(hold_hat, Lp=(0.200, -0.330, 1.130), Le=(1.0, 0.1, -0.3), Rp=(-0.215, 0.030, 1.690), Ru=(0.45, -0.75, -0.40), Rf=(0.65, 0.20, 0.70))
    ht = dict(knuckle=0.0, Rp=(-0.36, -0.18, 1.20), Rf=(-0.2, -0.75, 0.6), Lp=(0.36, -0.28, 1.12), toss=0.0, rise=0.4)
    dn = (dict(Lp=(0.25, 0, 0.075), Lu=(0.10, -0.95, 0.25), Lf=(0.95, 0.05, -0.30), Le=(1, 0.3, 0.5), knuckle=0.0, coin=0.0, hato=(0.0, -0.045, -0.010), hatr=(15, 0, 6)), dict(RB))
    gone = dict(knuckle=0.0, coin=0.0, Rp=(-0.56, 0.52, 0.065), Ru=(0.15, -0.95, 0.10), Rf=(-0.95, -0.15, 0.0), Rw=1.0, Re=(-0.6, 0.4, 0.5), Lp=(0.50, 0.42, 0.075), Lu=(0.95, 0.35, 0.05),
                Lf=(0.35, -0.95, 0.0), Lw=1.0, Le=(0.7, 0.2, 0.5))
    die0 = dict(knuckle=0.0, coin=0.0, Rp=(-0.12, -0.24, 1.20), Rf=(0.7, 0.2, 0.2), Ru=(0.2, -0.3, 0.9), Lp=(0.42, -0.26, 1.00))
    die = death(I, die0, gone, lie=-0.05, prop=-8)
    for k, v in dict(hatw=[(0.0, (0.0,)), (0.44, (0.0,)), (0.56, (1.0,)), (1.35, (1.0,))],  # the hat stays behind in the air, turns over once and lands behind him
                     hatp=[(0.0, (-0.02, 0.50, 1.38)), (0.50, (-0.02, 0.50, 1.38)), (0.70, (-0.10, 1.05, 1.02)), (0.86, (-0.17, 1.36, 0.06)), (0.95, (-0.19, 1.45, 0.13)),
                           (1.04, (-0.20, 1.50, 0.040)), (1.35, (-0.20, 1.50, 0.040))],
                     hatt=[(0.0, (-40, 0, 0)), (0.50, (-40, 0, 0)), (0.86, (-335, 0, 14)), (0.95, (-372, 0, 6)), (1.04, (-356, 0, -4)), (1.12, (-360, 0, 3)), (1.35, (-360, 0, 3))]).items():
        die.tracks[k] = Track(v, False, die.dur)
    # ---- heads he wins: flips the coin, catches it without looking, tips the hat, makes the deck hover open and shut
    flick = dict(Rp=(-0.245, -0.375, 1.190), Ru=(0.30, -0.30, 0.90), Rf=(0.35, -0.90, 0.10), Re=(-0.9, 0.5, -0.5))
    vic = Clip("Victory", 2.6, [
        (0.0, mix(I)),
        (0.28, mix(flick, hips=(-0.02, 0, -0.08), chest=(8, 4, 2), head=(8, 4, -2), knuckle=0.0, Rp=(-0.245, -0.365, 1.090), toss=0.0, flip=0.0)),
        (0.38, dict(Rp=(-0.245, -0.375, 1.230), hips=(-0.02, 0, -0.02), chest=(-6, 4, 2), head=(-14, 4, -2), toss=0.05, flip=180.0)),
        (0.62, dict(toss=0.82, flip=1080.0, head=(-22, 6, -2), chest=(-9, 4, 2), Rp=(-0.245, -0.365, 1.160))),
        (0.74, dict(toss=0.90, flip=1500.0, head=(-22, 6, -2))),
        (0.86, dict(toss=0.80, flip=1980.0, head=(-6, 18, -4))),
        (1.08, dict(toss=0.03, flip=2880.0, Rp=(-0.250, -0.375, 1.150), head=(0, 22, -6), chest=(-3, 6, 3))),
        (1.12, dict(toss=0.0, flip=2880.0, coin=1.0, Rp=(-0.250, -0.365, 1.090), Lp=(0.30, -0.30, 1.04))),
        (1.20, dict(coin=0.0)),
        (1.42, mix(hold_hat, hips=(-0.03, 0, -0.05), hipsR=(2, -10, -4), chest=(6, 6, 3), spine=(3, 5, 4), head=(12, 8, -8), Lp=(0.34, -0.34, 1.20), rise=1.0)),
        (1.50, dict(rise=0.9, hato=(0, 0, 0), hatr=(0, 0, 0), Rp=(-0.225, -0.250, 1.685))),
        (1.72, dict(Rp=(-0.330, -0.330, 1.880), hato=(-0.11, -0.08, 0.215), hatr=(16, 0, -26), head=(12, 8, -9), chest=(8, 6, 3), Lp=(0.33, -0.34, 1.17))),
        (2.02, dict(Rp=(-0.335, -0.335, 1.890), hato=(-0.115, -0.085, 0.225), hatr=(17, 0, -28), head=(13, 8, -10))),
        (2.26, dict(Rp=(-0.225, -0.255, 1.680), hato=(0, 0, 0), hatr=(0, 0, 0), head=(4, 8, -10))),
        (2.6, mix(hold_hat, hips=(-0.03, 0, -0.04), chest=(2, 6, 3), spine=(1, 5, 4), head=(4, 8, -10), Rp=(-0.225, -0.260, 1.685), Lp=(0.33, -0.33, 1.15), rise=0.0, coin=0.0, toss=0.0, flip=2880.0)),
    ], lag={"head": 0.03})
    return [idle(I, dur=3.2, sway=1.5, amp=1.1, extra=idle_x), run(I, carry, 7.2, lean=16, swing="R", twist=12, foot=1.0), jump(I, up), fall(I, air), a1, a2, cast,
            dash(I, dsh), hit(I, ht), downed(I, "L", *dn), die, vic.settle(), reload]


# ------------------------------------------------------------------ beastcaller

def beastcaller():
    I = mix(STAND, hips=(-0.018, 0, -0.055), hipsR=(2, -10, -2), spine=(5, 4, 2), chest=(6, 5, 1), head=(-10, 2, -3), Lon=0.0, Rd=0.0, fL=(0.05, -0.11, 0), fLr=(0, 14, 0), fR=(-0.05, 0.06, 0), fRr=(0, -30, 0),
            Wp=(-0.36, -0.20, 0.97), Wu=(-0.05, -0.10, 1.0), Wf=(0.15, -1, 0), Re=(-0.9, 0.6, -0.5), Lp=(0.29, -0.10, 0.80), Lu=(0.10, -0.95, 0.10), Lf=(0.10, -0.15, -1), Le=(0.6, 0.9, -0.2), Ww=0.0, Lw=0.0)

    def idle_x(t, a, p):  # listens: the head tilts and turns a little, the fingers of the free hand stay loose
        add3(p, "head", (0, 9 * S(a - 0.6), 4 * S(2 * a)))
        add3(p, "Lp", (0.006 * S(a), 0, 0.010 * S(a - 0.5)))
    carry = dict(Wp=(-0.30, -0.10, 0.92), Wu=(-0.10, -0.82, 0.50), Wf=(0.2, -0.6, -0.8), hips=(0, 0, 0))
    a1 = Clip("Attack1", 0.50, [  # points: the free arm shoots out, the staff swings back as a counterweight
        (0.0, mix(I)),
        (0.10, dict(hips=(-0.01, 0.06, -0.09), hipsR=(-2, 14, 0), chest=(0, 14, 0), head=(-6, -24, 0), Lp=(0.26, -0.12, 1.20), Lu=(0.0, 0.2, 1), Lf=(-0.1, -0.9, 0.3), Le=(0.9, 0.5, -0.4), Wp=(-0.36, -0.10, 1.00))),
        (0.18, dict(hips=(0.0, -0.11, -0.10), hipsR=(8, -20, 0), spine=(5, -10, 0), chest=(4, -16, 0), head=(-10, 38, 0), Lw=1.0, Lp=(0.42, -0.74, 1.50), Lu=(0.3, 0.1, 1), Lf=(0.12, -1, 0.10), Wp=(-0.42, 0.06, 1.02), Wu=(-0.35, 0.30, 0.9),
                    fL=(0.04, -0.30, 0), fLr=(0, 4, 0))),
        (0.32, dict(hips=(0.0, -0.10, -0.095), Lp=(0.42, -0.73, 1.49), chest=(4, -15, 0))),
        (0.50, mix(I)),
    ], lag={"head": 0.015, "Wu": 0.03})
    a2 = Clip("Attack2", 0.70, [  # plants the staff and holds the open hand before him: stand by me
        (0.0, mix(I)),
        (0.14, dict(hips=(0, 0.03, -0.02), hipsR=(-2, 0, 0), chest=(-6, 0, 0), head=(2, 0, 0), Wp=(-0.38, -0.30, 1.45), Wu=(-0.06, -0.05, 1), fL=(0.10, -0.16, 0.06), Lp=(0.40, -0.20, 1.10), Lu=(0.6, 0, 0.8), Lf=(0, -0.7, 0.7), Le=(0.9, 0.5, -0.4))),
        (0.24, dict(hips=(0, -0.05, -0.15), hipsR=(9, 0, 0), spine=(8, 0, 0), chest=(8, 0, 0), head=(-16, 0, 0), Wp=(-0.42, -0.36, 0.89), Ww=1.0, Lp=(0.48, -0.42, 1.30), Lu=(0.9, 0, 0.3), Lf=(0.25, -0.35, 0.90), fL=(0.13, -0.22, 0), fR=(-0.12, 0.08, 0))),
        (0.44, dict(hips=(0, -0.05, -0.14), Ww=1.0, Lp=(0.49, -0.43, 1.32))),
        (0.70, mix(I)),
    ], lag={"head": 0.02})
    cast = Clip("Cast", 1.0, [  # the call: crouches, then throws his head back and lifts the staff to the sky
        (0.0, mix(I)),
        (0.22, dict(hips=(0, 0.0, -0.20), hipsR=(14, 0, 0), spine=(14, 0, 0), chest=(12, 0, 0), head=(4, 0, 0), Wp=(-0.36, -0.32, 0.92), Lp=(0.34, -0.26, 0.80), Lu=(0.6, 0, 0.6), Lf=(0.2, -0.6, -0.5), fL=(0.08, -0.14, 0), fR=(-0.08, 0.08, 0))),
        (0.46, dict(hips=(0, 0.02, 0.0), hipsR=(-6, 0, 0), spine=(-10, 0, 0), chest=(-14, 0, 0), head=(-24, 0, 0), Wp=(-0.36, -0.16, 1.58), Wu=(-0.20, -0.02, 1), Re=(-0.9, 0.5, -0.4), Lp=(0.52, 0.02, 1.40), Lu=(0.2, -0.4, 0.9), Lf=(0.75, 0.05, 0.65), Le=(0.3, 0.8, -0.6))),
        (0.72, dict(hips=(0, 0.02, 0.005), Wp=(-0.37, -0.15, 1.61), Lp=(0.53, 0.03, 1.43), head=(-27, 0, 0), chest=(-15, 0, 0))),
        (1.0, mix(I)),
    ], lag={"head": 0.04, "Wu": 0.04})
    up = dict(Wp=(-0.36, -0.20, 1.10), Lp=(0.44, -0.10, 1.22), Lf=(0.6, -0.5, 0.4))
    air = dict(Wp=(-0.40, -0.14, 1.14), Wu=(-0.35, -0.20, 0.9), Lp=(0.48, -0.06, 1.28), Lu=(0.4, -0.5, 0.7), Lf=(0.75, -0.3, 0.4), Le=(0.4, 0.8, -0.5))
    dsh = dict(Wp=(-0.26, -0.26, 1.02), Wu=(-0.10, -0.92, 0.40), Lp=(0.34, 0.24, 0.96), Lu=(0.6, 0.1, 0.8), Lf=(0.2, 0.85, -0.45), Le=(0.5, 0.4, 0.6))
    ht = dict(Wp=(-0.36, -0.14, 1.02), Wu=(-0.28, 0.18, 0.93), Lp=(0.24, -0.32, 1.14), Lf=(-0.4, -0.5, 0.7), Lu=(-0.1, -0.8, 0.1))
    dn = (dict(Wp=(-0.25, 0, 0.065), Wu=(0.42, -0.90, 0.08), Wf=(-0.8, -0.3, -0.4), Re=(-1.0, 0.3, 0.5)), dict(LB))
    vic = Clip("Victory", 2.6, [  # beats his chest once, lifts the staff and calls, then leans on it
        (0.0, mix(I)),
        (0.25, dict(Lp=(0.34, -0.36, 1.18), Lu=(0, 0, 1), Lf=(-0.8, -0.3, 0.1), Le=(0.9, 0.4, -0.4), chest=(-4, 0, 0))),
        (0.38, dict(Lp=(0.09, -0.21, 1.16), Lf=(-1, 0.1, 0.1), chest=(2, 0, 0))),
        (0.60, dict(hips=(0, 0, -0.12), hipsR=(8, 0, 0), chest=(8, 0, 0), head=(-4, 0, 0))),
        (0.95, dict(hips=(0, 0.02, 0.0), hipsR=(-4, 0, 0), spine=(-8, 0, 0), chest=(-12, 0, 0), head=(-24, 0, 0), Wp=(-0.36, -0.16, 1.58), Wu=(-0.18, -0.02, 1), Lp=(0.52, 0.02, 1.38), Lu=(0.2, -0.4, 0.9), Lf=(0.75, 0.05, 0.65), Le=(0.3, 0.8, -0.6))),
        (1.55, dict(Wp=(-0.37, -0.15, 1.62), Lp=(0.53, 0.03, 1.43), head=(-27, 0, 0))),
        (2.1, mix(I, head=(-6, 14, 7))),
        (2.6, mix(I, head=(-6, 16, 8))),
    ], lag={"head": 0.03})
    # goes down on one knee, lets the staff fall away from him, then falls forward: the feathers cover him
    flat = dict(hips=(0.02, -0.44, -0.700), hipsR=(80, 8, 0), spine=(4, 0, 0), chest=(3, 0, 0), neck=(-8, 0, 0), head=(-14, 40, 0), fL=(0.08, 0.40, 0.0), fR=(-0.12, 0.34, 0.0), fLr=(96, 14, 0), fRr=(94, -26, 0),
                toeL=(0, 0, 0), toeR=(0, 0, 0), kL=(0.35, -0.3, -1), kR=(-0.8, -0.3, -1), Wp=(-0.80, -0.30, 0.05), Wu=(-0.30, -0.95, 0.02), Wf=(1, 0.3, 0), Ww=1.0, Ron=0.0, Rw=1.0, Rp=(-0.44, -0.86, 0.06), Ru=(0.8, -0.3, 0.1),
                Rf=(-0.2, -0.95, 0.03), Re=(-0.9, 0.1, 0.3), Lw=1.0, Lp=(0.46, -0.62, 0.06), Lu=(-0.8, -0.3, 0.1), Lf=(0.3, -0.92, 0.03), Le=(0.9, 0.2, 0.3))
    die = Clip("Death", 1.4, [
        (0.0, mix(I, kL=(0.16, -1, 0), kR=(-0.16, -1, 0))),
        (0.12, dict(hips=(0, 0.05, -0.10), hipsR=(-10, 6, 0), spine=(-8, 0, 0), chest=(-12, 0, 0), head=(16, -6, 0), Wp=(-0.42, -0.22, 0.95))),
        (0.36, dict(hips=(0, -0.02, -0.40), hipsR=(8, 4, 0), spine=(8, 0, 0), chest=(10, 0, 3), head=(10, 6, 5), fL=(0.03, -0.24, 0), fLr=(0, 8, 0), fR=(-0.03, 0.30, 0.03), fRr=(60, -8, 0), toeR=(-50, 0, 0),
                    kL=(0.2, -1, 0.2), kR=(-0.2, -1, -0.8), Wp=(-0.52, -0.26, 0.90), Wu=(-0.45, -0.10, 0.9), Ww=1.0, Lp=(0.20, -0.30, 0.62), Lu=(0.4, -0.5, 0.5), Lf=(-0.2, -0.7, -0.6))),
        (0.52, dict(hips=(0, -0.06, -0.42), hipsR=(18, 5, 0), spine=(12, 0, 0), chest=(12, 0, 0), head=(6, 10, 4), Ron=0.3, Wp=(-0.62, -0.28, 0.66), Wu=(-0.70, -0.40, 0.6), Rw=1.0, Rp=(-0.36, -0.40, 0.62), Ru=(0.5, -0.4, 0.6), Rf=(-0.3, -0.8, -0.3))),
        (0.62, dict(hips=(0, -0.16, -0.48), hipsR=(38, 6, 0), Wp=(-0.78, -0.30, 0.06), Wu=(-0.30, -0.95, 0.02), Ron=0.0)),
        (0.68, dict(Wp=(-0.79, -0.30, 0.12), Wu=(-0.30, -0.95, 0.10))),
        (0.80, mix(flat, hips=(0.02, -0.42, -0.680), hipsR=(78, 8, 0), head=(-26, 30, 0))),
        (0.90, mix(flat, hips=(0.02, -0.43, -0.660), chest=(-4, 0, 0), head=(-20, 38, 0))),
        (1.04, flat), (1.4, flat),
    ], lag={"head": 0.02})
    return [idle(I, dur=3.0, sway=1.6, extra=idle_x), run(I, carry, 7.2, lean=17, swing="L", twist=13), jump(I, up), fall(I, air), a1, a2, cast, dash(I, dsh, duck=0.03), hit(I, ht),
            downed(I, "W", *dn), die, vic.settle()]
