"""Blackjack: a lean card sharp in a black tailcoat with a blood-red lining, a low top hat and a croupier's green felt waistcoat."""
import math

import cards
import clips
import kit
from rig import euler
from humanoid import *  # noqa: F401,F403
from kit import Builder, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Vector as V

BONES = 35
FAN = ("club", "diamond", "crown", "heart", "spade")
COIN_R = 0.050


CARD = (0.158, 0.232, 0.005)
STEP = 31.0
RIGHT = (1, 3)  # cards that go to the right hand for the riffle


def slot(B, i, fan=1.0):
    """Rest-space frame (centre, face on local -Y, top on +Z) of card i in the left hand; fan 0 = squared deck."""
    k = i - 2
    m = B.weapon_matrix("Left") @ Matrix.Rotation(math.radians(90), 4, "Z") @ Matrix.Translation((0, 0.0075 * k, 0))
    return m @ Matrix.Rotation(math.radians(k * STEP * fan), 4, "Y") @ Matrix.Translation((0, 0, 0.182 + (0.012 * fan if i == 2 else 0)))


def pinched(B):
    """Rest-space frame of a card held between thumb and fingers of the right hand."""
    g = B.grip["Right"]
    return Matrix.Translation(V((g.x - 0.112, g.y - 0.022, g.z + 0.002))) @ Matrix.Rotation(math.radians(90), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")


def carried(sk, out, hand, m):
    """World frame of a rest-space frame that moves with a hand."""
    r, h, _ = out[hand]
    return (r @ m.to_3x3()).to_quaternion(), h + r @ (m.translation - sk.body[hand])


def card_hook(i):
    """fan: 1 open, 0 squared | split: some cards move to the right hand | drop: 0..5, cards fall one by one onto the pile
    between the hands | gather: 1 = the pile is back in the left hand."""
    order = (4, 1, 2, 3, 0)[i]

    def hook(sk, out, p):
        B = sk.body
        get = lambda k, d=0.0: p.get(k, (d,))[0]
        home = carried(sk, out, "LeftHand", slot(B, i, get("fan", 1.0)))
        q, pos = home
        sp, ga = get("split"), get("gather")
        if sp > 0.001 and i in RIGHT:
            q2, p2 = carried(sk, out, "RightHand", pinched(B) @ Matrix.Translation((0, 0.008 * (RIGHT.index(i) - 0.5), -0.02)))
            q = q.slerp(q2 if q.dot(q2) > 0 else -q2, sp)
            pos = pos.lerp(p2, sp) + V((0, -0.05, 0.05)) * math.sin(math.pi * sp)
        w = min(1.0, max(0.0, get("drop") - order))
        if w > 0.0:
            cr, _, _ = out["Chest"]
            mid = (out["LeftHand"][1] + out["RightHand"][1]) / 2 + cr @ V((0.0, -0.085, 0.035 + 0.008 * order + 0.07 * get("bridge")))
            q3 = (cr @ (Matrix.Rotation(math.radians(-52), 3, "X") @ Matrix.Rotation(math.radians(90 + 3 * (order - 2)), 3, "Y"))).to_quaternion()
            w = smooth(0, 1, w)
            q = q.slerp(q3 if q.dot(q3) > 0 else -q3, w)
            pos = pos.lerp(mid, w) + V((0, 0, 0.07)) * math.sin(math.pi * w)
        if ga > 0.0:
            q, pos = q.slerp(home[0] if q.dot(home[0]) > 0 else -home[0], ga), pos.lerp(home[1], ga)
        return q.to_matrix() @ slot(B, i).to_3x3().transposed(), pos, V((1, 1, 1))
    return hook


def throw_hook(sk, out, p):
    s = max(0.01, p.get("card", (0,))[0])
    q, pos = carried(sk, out, "RightHand", pinched(sk.body))
    return q.to_matrix() @ pinched(sk.body).to_3x3().transposed(), pos, V((s, s, s))


def coin_hook(sk, out, p):
    """walk 0..1: over the knuckles from the first finger to the last and back underneath | knuckle 0: pinched | toss, flip."""
    B = sk.body
    s = B.hand_s
    r, h, _ = out["RightHand"]
    k = max(0.01, p.get("coin", (1,))[0])
    u = p.get("walk", (0,))[0] % 1.0
    steps = 4
    on = min(steps - 1e-6, min(1.0, u / 0.80) * steps)
    e = int(on) + smooth(0.10, 0.90, on - int(on))
    turn = math.pi * e
    top = V((-0.092 * s, lerp(-0.052, 0.050, e / steps) * s, 0.036 * s + 0.006 + COIN_R * abs(math.sin(turn))))
    if u > 0.80:  # back to the first finger underneath the hand
        q = smooth(0.80, 1.0, u)
        a = math.pi * q
        top = V((-0.092 * s, (0.050 * math.cos(a) - 0.001) * s, (0.040 - 0.125 * math.sin(a)) * s))
        turn = math.pi * (steps + 2 * q)
    walk = p.get("knuckle", (0,))[0]
    pinch = V((-0.158 * s, -0.062 * s, -0.050 * s))
    # the coin's face looks along -Y at rest
    lay = Matrix.Rotation(turn, 3, "X") @ Matrix.Rotation(math.radians(90), 3, "X")
    hold = Matrix.Rotation(math.radians(28), 3, "Z")
    pos = h + r @ pinch.lerp(top, walk)
    rot = r @ hold.to_quaternion().slerp(lay.to_quaternion(), walk).to_matrix()
    fly = p.get("toss", (0,))[0]
    if fly > 0.001:  # flipped straight up from the thumb
        pos = pos + V((0, 0, fly))
        free = Matrix.Rotation(math.radians(p.get("flip", (0,))[0]), 3, "X")
        rot = rot.to_quaternion().slerp(free.to_quaternion(), min(1.0, fly / 0.12)).to_matrix()
    return rot, pos, V((k, k, k))


def dice_hook(sk, out, p):
    """A pair of dice cupped in the right hand, then thrown: `dice` size, `throw` 0..1 along an arc in character space."""
    B = sk.body
    s = B.hand_s
    r, h, _ = out["RightHand"]
    k = max(0.01, p.get("dice", (0,))[0])
    a = h + r @ V((-0.120 * s, -0.010 * s, -0.075 * s))
    q = p.get("throw", (0,))[0]
    e = V(p.get("land", (-0.10, -1.45, 0.90)))
    pos = a.lerp(e, q) + V((0, 0, 0.20 * math.sin(math.pi * min(1, q)) * (1 if q > 0 else 0)))
    rat = p.get("rattle", (0,))[0]
    rot = r @ Matrix.Rotation(rat, 3, "Y") if q <= 0 else Matrix.Rotation(-9.0 * q, 3, "X") @ Matrix.Rotation(5.0 * q, 3, "Z") @ r
    return rot, pos, V((k, k, k))


def hat_hook(sk, out, p):
    """hato / hatr: lifted off the head | hatw 1: lying about in the world at hatp, turned by hatt."""
    r, h, _ = out["Head"]
    pos = h + r @ (sk.bones["Hat"][0] - sk.body["Head"] + V(p.get("hato", (0, 0, 0))))
    rot = r @ euler(p.get("hatr", (0, 0, 0)))
    w = p.get("hatw", (0,))[0]
    if w > 0:
        q = euler(p["hatt"]).to_quaternion()
        rot, pos = rot.to_quaternion().slerp(q, w).to_matrix(), pos.lerp(V(p["hatp"]), w)
    return rot, pos, V((1, 1, 1))


def coat_xy(z):
    k = lerp(0.0, 1.0, smooth(1.355, 1.255, z)) * lerp(1, 0.80, smooth(1.22, 1.00, z))
    return lerp(0.088, 0.172, k), lerp(0.080, 0.133, k)


def coat_y(x, z):
    """Front surface of the coat at a given height."""
    rx, ry = coat_xy(z)
    s = min(0.999, abs(x) / rx) ** 1.15
    return -ry * (1 - s * s) ** (0.5 / 1.15) - 0.004


def build():
    B = Body(hip=0.905, hip_w=0.086, knee=0.490, spine=1.000, chest=1.130, neck=1.350, head=1.420, top=1.785, sh_w=0.166, sh_z=1.300, upper=0.242, fore=0.222, hand=1.14,
             foot=1.00, stance=0.02, cloth=[(0, 0.105, 0.985), (0, 0.165, 0.770), (0, 0.205, 0.555), (0, 0.235, 0.335)])
    g = B.grip["Right"]
    c = pinched(B).translation
    B.b["WeaponRight"] = (c, c + V((0, -0.2, 0)), "RightHand")
    B.b["Aux"] = (V(g), V(g) + V((0, 0, 0.1)), "Head")
    B.b["Coin"] = (V(g), V(g) + V((0, 0, 0.1)), "RightHand")
    h = B["Head"] + V((0, 0.004, 0.232))
    B.b["Hat"] = (h, h + V((0, 0, 0.1)), "Head")
    for i in range(5):  # one bone per card, so that the fan can close, split and shuffle
        c = slot(B, i).translation
        B.b["Card%d" % (i + 1)] = (c, c + V((0, 0, 0.1)), "WeaponLeft")
    b = Builder("blackjack")
    H = B["Head"]
    # ---- shirt, waistcoat ------------------------------------------------
    chest = b.add(loft([(0.830, 0.112, -0.088, 0.104), (0.900, 0.132, -0.096, 0.112), (0.985, 0.112, -0.090, 0.084), (1.060, 0.110, -0.096, 0.080), (1.150, 0.132, -0.118, 0.090),
                        (1.225, 0.140, -0.114, 0.092), (1.290, 0.112, -0.090, 0.076), (1.345, 0.066, -0.060, 0.054), (1.375, 0.054, -0.050, 0.046)], n=20, sub=0), "cloth_green", B.w_torso,
                  name="torso", shade=0.40, grad=("z", -0.08, 0.06))
    o = (0, -1, 1.20)
    b.decal([chest], [(-0.056, 0.115), (-0.046, 0.030), (0.0, -0.062), (0.046, 0.030), (0.056, 0.115)], "cloth_cream", origin=o, eps=0.004, shade=0.80, fan=(0, 0.06))
    for s in (1, -1):  # gold edge of the waistcoat
        b.strip([chest], [(s * 0.058, 0.115), (s * 0.049, 0.030), (s * 0.003, -0.066)], [0.005, 0.006, 0.006], "gold", origin=o, eps=0.0065, shade=0.6, sub=1)
    b.strip([chest], [(0.0, -0.070), (0.0, -0.150), (0.0, -0.236)], [0.003, 0.003, 0.003], "gold", origin=o, eps=0.005, shade=0.35, sub=0)
    for z in (1.108, 1.060, 1.012):
        b.add(lathe([(0.0135, 0.0), (0.0125, 0.008), (0.006, 0.011)], 7).rot("X", 90).move(0.018, coat_y(0, z) + 0.030, z), "gold", B.w_torso, name="torso", angle=30, shade=0.7)
    # points of the waistcoat over the belt
    b.add(shell([(0.925, 0.147, -0.120, 0.112), (0.965, 0.130, -0.110, 0.098), (1.010, 0.116, -0.102, 0.086)], n=18, lip=0.010, depth=0.008).map(
        lambda p: V((p.x, p.y, p.z - (0.050 * math.exp(-((abs(p.x) - 0.036) / 0.026) ** 2) if p.y < 0 and p.z < 0.945 else 0)))), {"": "cloth_green", "in": "ink"}, B.w_torso,
          name="torso", angle=50, shade=0.38)
    chain = [V((0.020, -0.118, 1.012)), V((0.050, -0.122, 0.978)), V((0.082, -0.108, 0.975)), V((0.104, -0.080, 0.998))]
    b.add(sweep(chain, [0.0055] * 4, n=4), "gold", B.w_torso, name="torso", angle=60, shade=0.7)
    # cravat with a ruby pin
    for i, (z, w, d) in enumerate(((1.335, 0.050, 0.030), (1.292, 0.060, 0.026), (1.242, 0.050, 0.020))):
        b.add(hull([(-w, 0, 0.020), (w, 0, 0.020), (-w * 0.92, -d * 0.5, -0.030), (w * 0.92, -d * 0.5, -0.030), (0, -d, -0.040), (-w * 0.45, -d * 1.05, -0.008), (w * 0.45, -d * 1.05, -0.008),
                    (0, -d * 0.8, 0.026)], 0.004).move(0, coat_y(0, min(1.30, z)) + 0.020 + 0.004 * i, z), "cloth_cream", {"Chest": 0.8, "Neck": 0.2}, name="cravat", angle=0, shade=0.84)
    b.add(cards_gem(0.018, 0.026).move(0, coat_y(0, 1.29) - 0.012, 1.302), "e_red", "Chest", name="cravat", angle=0, shade=0.45)
    b.add(prism(cards.scaled(cards.DIAMOND, 0.066), 0.014, 0.004).move(0, coat_y(0, 1.29) - 0.005, 1.302), "gold", "Chest", name="cravat", angle=20)
    # ---- tailcoat --------------------------------------------------------
    leafs = []
    for s in (1, -1):
        def leaf(u, v, s=s):
            z = lerp(1.352 - 0.02 * u, 0.965 + 0.015 * (1 - u), v)
            a = math.radians(lerp(27 + 17 * v ** 1.5, 180, u))
            rx, ry = coat_xy(z)
            e = 2 / 2.3
            return (s * rx * kit.spow(math.sin(a), e), -ry * kit.spow(math.cos(a), e) - 0.004, z)
        leafs.append(b.add(patch(leaf, 8, 5, 0.013, "l", bw=0.045, away=(0, 0, 1.15)), {"": "charcoal", "trim": "gold", "side": "gold", "back": "wine"}, B.w_torso, name="coat", angle=50,
                           shade={"": 0.42, "trim": 0.55, "back": 0.5}, grad=("z", -0.10, 0.10)))

        def lapel(u, v, s=s):
            z = lerp(1.352, 1.035, v)
            w = kit.lerp(0.030, 0.088, smooth(0.0, 0.26, v)) + 0.042 * max(0.0, 1 - abs(v - 0.33) / 0.075) - 0.060 * smooth(0.38, 1.0, v)
            x = 0.040 - 0.014 * smooth(0.0, 0.6, v) + 0.036 * smooth(0.75, 1.0, v) + w * u
            lift = 0.013 + 0.004 * math.sin(math.pi * u)
            return (s * x, coat_y(x, z) - lift, z + 0.022 * u * max(0.0, 1 - abs(v - 0.33) / 0.10))
        b.add(patch(lapel, 3, 8, 0.005, "r" if s > 0 else "r", bw=0.13, out=(0, -1, 0)), {"": "wine", "trim": "gold", "side": "gold", "back": "ink"}, B.w_torso, name="coat", angle=24,
              shade={"": 0.62, "trim": 0.6}, grad=("z", -0.08, 0.08))
    # standing collar, sharp at the front

    def collar(u, v):
        a = math.radians(lerp(38, 322, u))
        f = abs(2 * u - 1)
        r = lerp(0.088, 0.128 + 0.018 * f, v)
        return (r * math.sin(a), 0.010 - r * 0.90 * math.cos(a) - 0.010 * f * v, lerp(1.325, 1.428 + 0.020 * f ** 3, v))
    b.add(patch(collar, 10, 2, 0.011, "b", bv=0.16, away=(0, 0.01, 1.38)), {"": "charcoal", "trim": "gold", "side": "gold", "back": "wine"}, {"Chest": .85, "Neck": .15}, name="coat",
          angle=50, shade={"": 0.45, "back": 0.6})
    emblem(b, leafs)
    # tails: two long points that show their lining from every side
    cw, sw = B.w_cloth(root="Hips", root_blend=0.08), B.w_skirt(0.98, 0.56, 0.9, knee=0.5)

    def tail_w(p):
        k = smooth(-0.01, 0.08, p.y) * smooth(1.00, 0.86, p.z)
        a, c = sw(p), cw(p)
        return {n: a.get(n, 0) * (1 - k) + c.get(n, 0) * k for n in set(a) | set(c)}
    for s in (1, -1):
        def tail(u, v, s=s):
            a = math.radians(lerp(lerp(84, 138, v ** 0.75), lerp(180, 171, v), u))
            fl = v ** 1.1
            rx, ry = lerp(0.150, 0.262, fl), lerp(0.118, 0.215, fl)
            point = 0.115 * (1 - abs(2 * u - 1) ** 1.1) * smooth(0.80, 1.0, v)
            y = 0.002 - ry * math.cos(a) + 0.045 * v
            return (s * (rx * math.sin(a) + 0.012 * v), y + 0.012 * math.sin(u * 9) * v, lerp(0.992, 0.420, v) - point)
        b.add(patch(tail, 6, 7, 0.012, "b l r", bw=0.075, bv=0.045, away=(0, 0.05, 0.7)), {"": "charcoal", "trim": "gold", "side": "gold", "back": "wine"}, tail_w, name="tails", angle=70,
              shade={"": 0.42, "trim": 0.55, "back": 0.66}, grad=("z", -0.12, 0.10))
        c = V(tail(0.55, 0.80))
        for g_, col, sh in ((cards.flat(cards.scaled(cards.DIAMOND, 0.090), 0), "crimson", 0.65),):
            b.add(g_.rot("Z", 180 - s * 18).rot("X", -12).move(c.x * 0.98, c.y + 0.012, c.z), col, tail_w, name="tails", angle=0, shade=sh, occlude=False, ao=0.2)
    for x in (0.040, -0.040):  # back waist buttons
        b.add(lathe([(0.017, 0.0), (0.016, 0.009), (0.008, 0.013)], 8).rot("X", -90).move(x, 0.114, 0.992), "gold", {"Hips": .5, "Spine": .5}, name="coat", angle=30, shade=0.7)
    # belt with a card box and lucky dice
    b.add(shell([(0.890, 0.136, -0.104, 0.118), (0.912, 0.137, -0.106, 0.117), (0.934, 0.130, -0.102, 0.108)], n=16, lip=0.010, depth=0.008), "darkleather", "Hips", name="belt", angle=35,
          shade=0.5)
    b.add(prism(cards.scaled(cards.SPADE, 0.078), 0.018, 0.005).move(0, -0.128, 0.900), "gold", "Hips", name="belt", angle=20, shade=0.62)
    bx = Matrix.Translation((-0.142, -0.040, 0.850)) @ Matrix.Rotation(math.radians(-66), 4, "Z") @ Matrix.Rotation(math.radians(6), 4, "Y")
    wb = {"Hips": .65, "RightUpperLeg": .35}
    b.add(box(0.105, 0.050, 0.120, 0.010).xf(bx), {"": "crimson", "edge": "gold"}, wb, name="belt", angle=20, shade=0.42)
    b.add(box(0.112, 0.056, 0.034, 0.010).move(0, 0, 0.056).xf(bx), {"": "darkleather", "edge": "gold"}, wb, name="belt", angle=20, shade=0.5)
    b.add(cards.flat(cards.scaled(cards.DIAMOND, 0.070, 0, -0.018), -0.027).xf(bx), "gold", wb, name="belt", angle=0, shade=0.7, ao=0.2)
    wd = {"Hips": .5, "LeftUpperLeg": .5}
    b.add(sweep([(0.108, -0.080, 0.900), (0.130, -0.096, 0.822)], [0.005] * 2, n=3), "gold", wd, name="belt", angle=60)
    for at, r in (((0.128, -0.108, 0.795), 20), ((0.150, -0.080, 0.768), -28)):
        for g_, col, sh in cards.die(0.046, n=4):
            b.add(g_.rot("Y", r).rot("Z", 50 + r).move(*at), col, wd, name="belt", angle=20, shade=sh, ao=0.3)
    # ---- legs ------------------------------------------------------------
    add_legs(b, B, "charcoal", thigh=0.076, knee=0.052, calf=0.053, ankle=0.040, n=8, shade=0.50)
    k, f, u = B["LeftLowerLeg"], B["LeftFoot"], B["LeftUpperLeg"]
    stripe = [(lerp(u.x, k.x, t) + 0.0005, 0.004 - 0.016 * t, lerp(0.855, 0.300, t)) for t in (0, .2, .4, .55, .66, .8, 1.0)]
    rad = [0.077, 0.077, 0.068, 0.058, 0.0535, 0.0530, 0.0550]
    pts = [V((x + r, y, z)) for (x, y, z), r in zip(stripe, rad)]
    b.add(sweep(pts, [(0.011, 0.004)] * 7, sec=kit.SQUARE, up=(1, 0, 0)), "gold", B.w_leg, mirror=True, name="legs", angle=60, shade=0.5)
    b.add(loft([(0.092, 0.050, -0.046, 0.078), (0.135, 0.050, -0.048, 0.072), (0.215, 0.051, -0.044, 0.070), (0.285, 0.061, -0.052, 0.078), (0.292, 0.048, -0.040, 0.064)], n=10).move(f.x, 0, 0),
          "cloth_cream", "LeftLowerLeg", mirror=True, name="legs", angle=50, shade=0.74, grad=("z", -0.14, 0.06))  # spats
    b.add(lathe([(0.056, -0.010), (0.064, 0.0), (0.056, 0.010)], 10, closed=True).scale(1, 1.08, 1).move(f.x, 0.012, 0.284), "gold", "LeftLowerLeg", mirror=True, name="legs", angle=30)
    for z in (0.150, 0.198, 0.246):
        b.add(lathe([(0.0095, 0.0), (0.006, 0.007)], 6).rot("Y", 90).rot("Z", -24).move(f.x + 0.047 + 0.012 * (z - 0.15) * 4, -0.004, z), "ink", "LeftLowerLeg", mirror=True, name="legs", angle=30,
              shade=0.6)
    add_boot(b, B, "ink", "crimson", w=0.84, point=0.62, toe_up=0.030, length=1.08, shade=0.72, toe="cloth_cream")
    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "charcoal", r0=0.057, r1=0.045, r2=0.045, r3=0.036, n=8, shade=0.44)
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    b.add(sweep([(s0.x - 0.040, 0.0, s0.z + 0.012), (s0.x - 0.004, 0.0, s0.z + 0.008), (s0.x + 0.042, 0.003, s0.z), (s0.x + 0.046, 0.003, s0.z)], [0.056, 0.074, 0.064, 0.050], n=9, up=(0, 0, 1)),
          "charcoal", B.w_arm, mirror=True, name="arms", angle=40, shade=0.48)
    b.add(lathe([(0.053, -0.012), (0.061, -0.009), (0.061, 0.009), (0.053, 0.012)], 8, closed=True).rot("Y", 90).move(s0.x + 0.120, 0.006, s0.z), "gold", B.w_arm, mirror=True, name="arms",
          angle=30, shade=0.6)
    b.add(sweep([(w.x - 0.072, 0, w.z), (w.x - 0.068, 0, w.z), (w.x - 0.030, 0, w.z), (w.x - 0.026, 0, w.z)], [0.040, 0.056, 0.060, 0.046], n=8, up=(0, 0, 1)), "wine", "LeftLowerArm", mirror=True,
          name="arms", angle=30, shade=0.58)
    b.add(sweep([(w.x - 0.034, 0, w.z), (w.x - 0.030, 0, w.z), (w.x + 0.010, 0, w.z), (w.x + 0.008, 0, w.z)], [0.038, 0.049, 0.053, 0.036], n=8, up=(0, 0, 1)), "cloth_cream", "LeftLowerArm",
          mirror=True, name="arms", angle=30, shade=0.8)
    b.add(prism(cards.scaled(cards.DIAMOND, 0.044), 0.012, 0.003).rot("X", -90).rot("Z", 90).move(w.x - 0.048, 0, w.z + 0.058), "gold", "LeftLowerArm", mirror=True, name="arms", angle=20)
    add_hand(b, B, "left", palm="cloth_cream", finger="cloth_cream", curl=0.92, shade=0.70)
    add_hand(b, B, "right", palm="cloth_cream", finger="cloth_cream", curl=0.42, shade=0.70)
    # ---- head ------------------------------------------------------------
    add_neck(b, B, "skin_tan", shade=0.40, r=(0.054, 0.048, 0.050))
    rows = head_rows(w=0.93, jaw=0.80, chin=0.012, long=1.02)
    hd = b.add(skull(rows, n=18).move(*H), "skin_tan", "Head", name="head", angle=180, shade=0.52, grad=("z", -0.05, 0.05))
    add_face(b, B, hd, white="white", iris="e_gold", brow="hair_black", skin="skin_tan", size=(0.033, 0.0205), tilt=9, brow_tilt=15, brow_h=0.0095, brow_z=0.168, lash=1.7, mouth=0,
             nose=(0.017, 0.040, 0.060), lid=0.30, iris_r=0.0165)
    ho = (H.x, H.y - 1, H.z)
    # one-sided grin under a waxed moustache
    b.strip([hd], [(-0.024, 0.010), (0.004, 0.006), (0.030, 0.013), (0.046, 0.030)], [0.001, 0.0032, 0.0034, 0.0010], "ink", sub=1, origin=ho, eps=0.003, shade=0.5)
    for s in (1, -1):
        b.add(lock([(s * 0.004, -0.160, 0.030), (s * 0.026, -0.164, 0.025), (s * 0.050, -0.150, 0.026), (s * 0.072, -0.136, 0.044), (s * 0.070, -0.138, 0.064)], [0.009, 0.0125, 0.0095, 0.006, 0.0015],
                   n=5, flat=0.8, up=(0, -1, 0.2)).move(*H), "hair_black", "Head", name="hair", angle=50, shade=0.62)
    b.add(lock([(0, -0.156, -0.012), (0, -0.172, -0.034), (0, -0.176, -0.066), (0, -0.166, -0.092)], [0.015, 0.018, 0.012, 0.001], n=5, flat=0.7, up=(0, -1, 0)).move(*H), "hair_black", "Head",
          name="hair", angle=50, shade=0.62)
    hair(b, B, rows)
    hat(b, B)
    monocle(b, B)
    # ---- props in the hands ----------------------------------------------
    for i, suit in enumerate(FAN):
        for g_, col, sh in cards.hand_card(suit, *CARD, off=(-0.016, 0.026)):
            b.add(g_.xf(slot(B, i)), col, "Card%d" % (i + 1), name="cards", angle=0, shade=sh, ao=0.25)
    G = V(B.grip["Right"])
    for g_, col, sh in cards.hand_card("spade", 0.125, 0.186, 0.005, glow=True):
        b.add(g_.xf(pinched(B)), col, "WeaponRight", name="cards", angle=0, shade=sh, ao=0)
    for g_, col, sh in cards.coin(COIN_R, 0.013, n=12, light=True):
        b.add(g_.move(*G), col, "Coin", name="coin", angle=30, shade=sh, ao=0)
    for g_, col, sh in cards.dice_pair(0.078, n=5):
        b.add(g_.move(*G), col, "Aux", name="dice", angle=20, shade=sh, ao=0.2)
    skel = Human(B, cloth=dict(anchor="Hips", stiff=46, grav=10, damp=7, back=-0.02, top=-0.12, ground=0.09), hooks=dict({"Card%d" % (i + 1): card_hook(i) for i in range(5)}, WeaponRight=throw_hook, Coin=coin_hook, Hat=hat_hook, Aux=dice_hook))
    return b, skel, clips.blackjack()


def cards_gem(w, h):
    return hull([(0, -0.010, 0), (0, 0, h), (0, 0, -h), (w, 0, 0), (-w, 0, 0), (w * 0.5, -0.008, h * 0.45), (-w * 0.5, -0.008, h * 0.45), (w * 0.5, -0.008, -h * 0.45), (-w * 0.5, -0.008, -h * 0.45),
                 (0, 0.004, 0)], 0.0)


def emblem(b, leafs):
    """His sign on the back: a gold spade with a red heart standing on its head inside it."""
    o, kw = (0, 1, 1.165), dict(look=(0, -1, 0), right=(-1, 0, 0))
    b.decal(leafs, cards.scaled(cards.SPADE, 0.215), "gold", origin=o, fan=(0, 0.0), eps=0.005, shade=0.55, **kw)
    b.decal(leafs, cards.scaled(cards.HEART, 0.105, 0, 0.018, 180), "e_red", origin=o, fan=(0, 0.018), eps=0.008, shade=0.35, **kw)


def hair(b, B, rows):
    H = B["Head"]

    def edge(a):
        d = math.degrees(a)
        if d < 58:
            return 0.232
        if d < 84:
            return lerp(0.232, 0.060, (d - 58) / 26)
        return lerp(0.060, 0.000, smooth(84, 130, d))
    b.add(cap(rows, 0.012, edge, n=16, thick=0.014).move(*H), {"": "hair_black", "in": "ink"}, "Head", name="hair", angle=60, shade=0.52, grad=("z", -0.12, 0.10))
    L = [([(0.018, -0.134, 0.244), (0.056, -0.160, 0.226), (0.092, -0.144, 0.190), (0.112, -0.116, 0.140)], [0.018, 0.028, 0.022, 0.002], "hair_white"),
         ([(0.050, -0.128, 0.244), (0.086, -0.140, 0.222), (0.114, -0.112, 0.186), (0.128, -0.080, 0.140)], [0.018, 0.026, 0.020, 0.002], "hair_black"),
         ([(-0.046, -0.130, 0.242), (-0.080, -0.140, 0.220), (-0.110, -0.112, 0.190), (-0.126, -0.080, 0.146)], [0.018, 0.026, 0.020, 0.002], "hair_black")]
    for s in (1, -1):
        L.append(([(s * 0.110, 0.080, 0.130), (s * 0.108, 0.140, 0.080), (s * 0.090, 0.172, 0.020), (s * 0.086, 0.215, -0.018)], [0.034, 0.042, 0.032, 0.002], "hair_black"))
        L.append(([(s * 0.050, 0.120, 0.130), (s * 0.048, 0.172, 0.070), (s * 0.036, 0.196, 0.000), (s * 0.028, 0.246, -0.044)], [0.040, 0.052, 0.036, 0.002], "hair_white" if s > 0 else "hair_black"))
    for p, r, c in L:
        b.add(lock(p, r, n=4, flat=0.55, up=V(p[1]) - V((0, 0.02, 0.12))).move(*H), c, "Head", name="hair", angle=35, shade=0.60 if c == "hair_black" else 0.62, grad=("z", -0.05, 0.10))


HAT = Matrix.Rotation(math.radians(-7), 4, "X") @ Matrix.Rotation(math.radians(7), 4, "Y")


def hat(b, B):
    """Low top hat, waisted and flared, brim rolled at the sides, an ace tucked into the band."""
    H = B["Head"]
    T = Matrix.Translation(V((H.x, H.y + 0.004, H.z + 0.232))) @ HAT

    def curl(p):
        r = math.hypot(p.x, p.y)
        k = smooth(0.150, 0.250, r)
        side = (p.x / max(r, 1e-6)) ** 2
        return V((p.x * (1 - 0.05 * k * side), p.y * 1.08, p.z + k * (0.062 * side - 0.020 * (1 - side))))
    n = 20
    brim = lathe([(0.130, -0.004), (0.180, -0.004), (0.226, -0.006), (0.246, 0.000), (0.248, 0.008), (0.226, 0.010), (0.180, 0.011), (0.136, 0.014)], n)
    brim.tag = ["" for _ in brim.f]
    for i in range(3 * n, 5 * n):
        brim.tag[i] = "trim"
    for i in range(0, 3 * n):
        brim.tag[i] = "in"
    brim.f, brim.tag = brim.f[:7 * n], brim.tag[:7 * n]  # open at the crown, which covers both holes
    b.add(brim.map(curl).xf(T), {"": "charcoal", "trim": "gold", "in": "wine"}, "Hat", name="hat", angle=40, shade={"": 0.48, "in": 0.45, "trim": 0.6})
    crown = lathe([(0.132, -0.020), (0.137, 0.010), (0.132, 0.060), (0.139, 0.115), (0.154, 0.158), (0.143, 0.168)], n)
    b.add(crown.map(lambda p: V((p.x, p.y * 1.08, p.z))).xf(T), "charcoal", "Hat", name="hat", angle=40, shade=0.50, grad=("z", -0.10, 0.14))
    band = lathe([(0.1385, 0.012), (0.144, 0.018), (0.140, 0.052), (0.135, 0.056)], n)
    band.f, band.tag = band.f[:3 * n], band.tag[:3 * n]
    b.add(band.map(lambda p: V((p.x, p.y * 1.08, p.z))).xf(T), "crimson", "Hat", name="hat", angle=40, shade=0.55)
    a = math.radians(-34)  # the card sits on his right, over the raised brow
    at = V((0.150 * math.sin(a), -0.162 * math.cos(a), 0.088))
    C_ = T @ Matrix.Translation(at) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(math.radians(-6), 4, "X") @ Matrix.Rotation(math.radians(-14), 4, "Y")
    for g, col, sh in cards.hand_card("heart", 0.092, 0.150, 0.006, glow=True):
        b.add(g.xf(C_), col, "Hat", name="hat", angle=0, shade=sh, ao=0.2)
    b.add(prism(cards.scaled(cards.SPADE, 0.060), 0.014, 0.004).rot("Z", 24).move(0.062, -0.146, 0.036).xf(T), "gold", "Hat", name="hat", angle=20, shade=0.65)


def monocle(b, B):
    H = B["Head"]
    c = V((0.055, -0.153, 0.120))
    ring = [c + V((0.036 * math.cos(kit.TAU * i / 10), 0.014 * abs(math.cos(kit.TAU * i / 10)) ** 2 * (1 if math.cos(kit.TAU * i / 10) > 0 else -0.2), 0.034 * math.sin(kit.TAU * i / 10))) for i in range(10)]
    b.add(sweep(ring, [0.0045] * 10, n=3, up=(0, -1, 0), closed=True).move(*H), "gold", "Head", name="face", angle=60, shade=0.7)
    b.add(sweep([c + V((0.036, 0.012, 0)), c + V((0.052, 0.040, -0.050)), c + V((0.060, 0.070, -0.040)), c + V((0.066, 0.110, 0.010))], [0.0028] * 4, n=3).move(*H), "gold", "Head", name="face",
          angle=60, shade=0.6)
