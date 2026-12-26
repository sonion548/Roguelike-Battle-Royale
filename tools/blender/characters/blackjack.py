"""Blackjack: a casino automaton in a black tailcoat and a low top hat: enamel shell, a dark glass face with glowing eyes,
three reels behind a window in his chest and the lever of a slot machine on the side of his head."""
import math

import cards
import clips
import kit
from rig import euler
from humanoid import *  # noqa: F401,F403
from kit import Builder, box, hull, lathe, lerp, loft, patch, prism, shell, smooth, sweep
from mathutils import Matrix, Quaternion, Vector as V

BONES = 35
FAN = ("club", "diamond", "crown", "heart", "spade")
COIN_R = 0.050


CARD = (0.134, 0.196, 0.0112)  # one of the five packets that make up the deck
PITCH = 0.0118
RIGHT = (3, 4)  # the top packets go to the right hand for the riffle
TOP = 4


def slot(B, i, rise=0.0):
    """Rest-space frame (centre, face on local -Y, top on +Z) of packet i of the deck in the left palm, backs away from the palm; rise > 0 = the packets hover apart."""
    s = B.hand_s
    o = B["LeftHand"]
    z = -0.030 * s - PITCH * (0.5 + i * (1 + 3.0 * rise))
    # face against the palm, long side across the fingers
    return Matrix.Translation(o + V((0.054 * s, 0.006 * s, z))) @ Matrix.Rotation(math.radians(-90), 4, "X")


def pinched(B):
    """Rest-space frame of a card between the first two fingers of the right hand: flat when the thumb points up, back on top."""
    s = B.hand_s
    return Matrix.Translation(B["RightHand"] + V((-0.222 * s, -0.0247 * s, -0.004 * s))) @ Matrix.Rotation(math.radians(90), 4, "Y") @ Matrix.Rotation(math.radians(180), 4, "Z")


def cupped(B):
    """Rest-space frame of the packets that the right hand holds while shuffling."""
    g = B.grip["Right"]
    return Matrix.Translation(V((g.x - 0.112, g.y - 0.022, g.z + 0.002))) @ Matrix.Rotation(math.radians(90), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")


def carried(sk, out, hand, m):
    """World frame of a rest-space frame that moves with a hand."""
    r, h, _ = out[hand]
    return (r @ m.to_3x3()).to_quaternion(), h + r @ (m.translation - sk.body[hand])


def near(q, to, w):
    return q.slerp(to if q.dot(to) > 0 else -to, w)


def packet(sk, out, p, i):
    """World frame of packet i. rise: the deck hovers apart | split: the top packets move to the right hand | drop: 0..5, packets
    fall one by one onto the pile between the hands | gather: 1 = the pile is back in the left hand."""
    order = (0, 2, 4, 1, 3)[i]
    B = sk.body
    get = lambda k: p.get(k, (0.0,))[0]
    home = carried(sk, out, "LeftHand", slot(B, i, get("rise")))
    q, pos = home
    sp, ga = get("split"), get("gather")
    if sp > 0.001 and i in RIGHT:
        q2, p2 = carried(sk, out, "RightHand", cupped(B) @ Matrix.Translation((0, PITCH * (RIGHT.index(i) - 0.5), -0.02)))
        q = near(q, q2, sp)
        pos = pos.lerp(p2, sp) + V((0, -0.05, 0.05)) * math.sin(math.pi * sp)
    w = min(1.0, max(0.0, get("drop") - order))
    if w > 0.0:
        cr, _, _ = out["Chest"]
        mid = (out["LeftHand"][1] + out["RightHand"][1]) / 2 + cr @ V((0.0, -0.085, 0.035 + PITCH * order + 0.07 * get("bridge")))
        q3 = (cr @ (Matrix.Rotation(math.radians(-90), 3, "X") @ Matrix.Rotation(math.radians(90 + 3 * (order - 2)), 3, "Y"))).to_quaternion()
        w = smooth(0, 1, w)
        q = near(q, q3, w)
        pos = pos.lerp(mid, w) + V((0, 0, 0.07)) * math.sin(math.pi * w)
    if ga > 0.0:
        q, pos = near(q, home[0], ga), pos.lerp(home[1], ga)
    return q, pos


def card_hook(i):
    def hook(sk, out, p):
        q, pos = packet(sk, out, p, i)
        return q.to_matrix() @ slot(sk.body, i).to_3x3().transposed(), pos, V((1, 1, 1))
    return hook


def throw_hook(sk, out, p):
    """The card he throws lies hidden inside the top packet, so that it can slide off the deck. lift: 0 on the deck, 1 between
    the two fingers | fly: metres it has left the fingers by | card: size."""
    s = max(0.01, p.get("card", (1,))[0])
    B = sk.body
    q, pos = packet(sk, out, p, TOP)
    up = p.get("lift", (0,))[0]
    if up > 0.0:
        q2, p2 = carried(sk, out, "RightHand", pinched(B))
        pos = pos.lerp(p2, up) + V((0, 0, 0.035)) * math.sin(math.pi * up)
        q = near(q, q2, up)
    fly = p.get("fly", (0,))[0]
    if fly > 0.0:
        q = Quaternion((0, 0, 1), 9.0 * fly) @ q
        pos = pos + V((0.10 * fly, -fly, 0.05 * fly))
    return q.to_matrix() @ pinched(B).to_3x3().transposed(), pos, V((s, s, s))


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
    # ---- body: enamel barrel with a window onto three reels, iron waist ----
    chest = b.add(loft([(0.985, 0.090, -0.074, 0.074), (1.020, 0.112, -0.100, 0.082), (1.060, 0.122, -0.112, 0.086), (1.150, 0.134, -0.122, 0.090), (1.225, 0.138, -0.116, 0.092),
                        (1.290, 0.112, -0.090, 0.076), (1.340, 0.070, -0.062, 0.056)], n=20, p=2.6, sub=0), "cloth_cream", B.w_torso, name="torso", shade=0.74, grad=("z", -0.12, 0.06))
    for i in range(4):  # bellows of the waist
        z = 0.915 + 0.024 * i
        b.add(lathe([(0.074, -0.012), (0.094, 0.0), (0.074, 0.012)], 14, closed=True).scale(1.0, 0.80, 1).move(0, 0.004, z), "iron", B.w_torso, name="torso", angle=20, shade=0.55)
    b.add(loft([(0.840, 0.100, -0.080, 0.096), (0.880, 0.132, -0.096, 0.112), (0.915, 0.126, -0.094, 0.104)], n=16, p=2.6), "cloth_cream", "Hips", name="torso", angle=40, shade=0.66)
    zc = 1.118
    wy = coat_y(0, zc) + 0.002
    b.add(prism(rounded(0.176, 0.098, 0.018), 0.050, 0.008).move(0, wy + 0.006, zc), {"": "gold", "edge": "gold", "side": "gold"}, "Chest", name="reels", angle=25, shade=0.62)
    for i, (suit, col) in enumerate(((cards.HEART, "e_red"), (cards.SPADE, "ink"), (cards.DIAMOND, "e_red"))):
        x = (i - 1) * 0.049
        drum = lathe([(0.046, -0.021), (0.046, 0.021)], 14).rot("Y", 90).move(x, wy + 0.021, zc)
        keep = [k for k, q in enumerate(drum.f) if sum(drum.v[v].y for v in q) / len(q) < wy - 0.012 and len(q) == 4]
        drum.f, drum.tag = [drum.f[k] for k in keep], [drum.tag[k] for k in keep]
        b.add(drum, "cloth_white", "Chest", name="reels", angle=60, shade=0.86, ao=0.3)
        b.add(cards.flat(cards.scaled(suit, 0.040), 0).move(x, wy - 0.028, zc), col, "Chest", name="reels", angle=0, shade=0.45, ao=0, occlude=False)
    for s in (1, -1):  # the line that pays
        b.add(prism([(0.0, 0.012), (0.018, 0.0), (0.0, -0.012)], 0.014, 0.003).scale(-s, 1, 1).move(s * 0.092, wy - 0.022, zc), "e_red", "Chest", name="reels", angle=20, shade=0.5, ao=0)
    # bow tie of brass with a ruby
    ty = coat_y(0, 1.29) - 0.004
    for s in (1, -1):
        b.add(hull([(s * 0.008, -0.012, 0.012), (s * 0.008, -0.012, -0.012), (s * 0.062, -0.010, 0.032), (s * 0.062, -0.010, -0.032), (s * 0.008, 0.010, 0.010), (s * 0.008, 0.010, -0.010),
                    (s * 0.058, 0.014, 0.028), (s * 0.058, 0.014, -0.028)], 0.004).move(0, ty, 1.302), "crimson", "Chest", name="tie", angle=20, shade=0.62)
    b.add(cards_gem(0.017, 0.021).move(0, ty - 0.012, 1.302), "gold", "Chest", name="tie", angle=0, shade=0.6)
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
            z = lerp(1.352, 1.176, v)  # ends above the window with the reels
            w = kit.lerp(0.030, 0.088, smooth(0.0, 0.26, v)) + 0.042 * max(0.0, 1 - abs(v - 0.33) / 0.075) - 0.066 * smooth(0.38, 1.0, v)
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
    # ---- legs: iron rods in enamel shells, brass knees --------------------
    add_legs(b, B, "iron", thigh=0.050, knee=0.036, calf=0.036, ankle=0.028, n=8, shade=0.45)
    k, f, u = B["LeftLowerLeg"], B["LeftFoot"], B["LeftUpperLeg"]
    d = k - u
    thigh = b.add(sweep([u + d * t for t in (0.04, 0.09, 0.40, 0.74, 0.78)], [0.052, 0.076, 0.073, 0.057, 0.044], sec=kit.section(10, 2.8), up=(0, -1, 0)), "cloth_cream", "LeftUpperLeg", mirror=True,
          name="legs", angle=40, shade=0.70, grad=("z", -0.14, 0.06))
    b.add(lathe([(0.060, -0.009), (0.068, -0.005), (0.068, 0.005), (0.060, 0.009)], 10, closed=True).move(*(u + d * 0.70)), "gold", "LeftUpperLeg", mirror=True, name="legs", angle=30, shade=0.55)
    c = u + d * 0.40  # dark panel with a red diamond on the thigh
    kw = dict(origin=(c.x, c.y - 1, c.z), mirror=True)
    b.decal([thigh], rounded(0.116, 0.170, 0.030, 3), "gold", fan=(0, 0), eps=0.004, shade=0.5, **kw)
    b.decal([thigh], rounded(0.102, 0.156, 0.026, 3), "charcoal", fan=(0, 0), eps=0.007, shade=0.5, **kw)
    b.decal([thigh], cards.scaled(cards.DIAMOND, 0.070), "crimson", fan=(0, 0), eps=0.010, shade=0.7, **kw)
    # hip joints: a brass disc on the outside with an iron bolt
    b.add(lathe([(0.052, -0.030), (0.052, 0.010), (0.044, 0.018), (0.024, 0.018), (0.022, 0.026), (0.0, 0.026)], 12).rot("Y", 90).move(u.x + 0.062, u.y, u.z - 0.030), "gold", {"Hips": 0.4, "LeftUpperLeg": 0.6},
          mirror=True, name="legs", angle=30, shade=0.56)
    b.add(lathe([(0.0, -0.058), (0.030, -0.058), (0.046, -0.046), (0.046, 0.046), (0.030, 0.058), (0.0, 0.058)], 12).rot("Y", 90).move(k.x, k.y - 0.004, k.z), "gold", "LeftLowerLeg", mirror=True,
          name="legs", angle=30, shade=0.58)
    d = f - k
    b.add(sweep([k + d * t + V((0, o, 0)) for t, o in ((0.16, 0.0), (0.20, 0.0), (0.46, 0.010), (0.86, 0.002), (0.90, 0.002))], [0.042, 0.057, 0.063, 0.048, 0.036], sec=kit.section(10, 2.8),
                up=(0, -1, 0)), "cloth_cream", "LeftLowerLeg", mirror=True, name="legs", angle=40, shade=0.74, grad=("z", -0.16, 0.04))
    b.add(prism(cards.scaled(cards.SPADE, 0.066), 0.014, 0.004).move(f.x, -0.062, 0.318), "gold", "LeftLowerLeg", mirror=True, name="legs", angle=20, shade=0.6)
    add_boot(b, B, "ink", "crimson", w=0.90, point=0.50, toe_up=0.022, length=1.06, shade=0.72, toe="gold")
    # ---- arms ------------------------------------------------------------
    add_arms(b, B, "charcoal", r0=0.057, r1=0.045, r2=0.030, r3=0.026, n=8, shade=0.44, fore="iron")
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    b.add(sweep([(s0.x - 0.040, 0.0, s0.z + 0.012), (s0.x - 0.004, 0.0, s0.z + 0.008), (s0.x + 0.042, 0.003, s0.z), (s0.x + 0.046, 0.003, s0.z)], [0.056, 0.074, 0.064, 0.050], n=9, up=(0, 0, 1)),
          "charcoal", B.w_arm, mirror=True, name="arms", angle=40, shade=0.48)
    b.add(lathe([(0.053, -0.012), (0.061, -0.009), (0.061, 0.009), (0.053, 0.012)], 8, closed=True).rot("Y", 90).move(s0.x + 0.120, 0.006, s0.z), "gold", B.w_arm, mirror=True, name="arms",
          angle=30, shade=0.6)
    # bare forearm: enamel shell on an iron rod
    b.add(lathe([(0.0, -0.050), (0.028, -0.050), (0.042, -0.040), (0.042, 0.040), (0.028, 0.050), (0.0, 0.050)], 10).move(e.x, 0, e.z), "gold", "LeftLowerArm", mirror=True, name="arms", angle=30,
          shade=0.58)
    b.add(sweep([(lerp(e.x, w.x, t), 0, w.z) for t in (0.20, 0.24, 0.55, 0.88, 0.92)], [0.036, 0.050, 0.053, 0.043, 0.030], n=10, up=(0, 0, 1)), "cloth_cream", "LeftLowerArm", mirror=True, name="arms",
          angle=40, shade=0.74)
    b.add(lathe([(0.044, -0.008), (0.051, -0.005), (0.051, 0.005), (0.044, 0.008)], 10, closed=True).rot("Y", 90).move(lerp(e.x, w.x, 0.80), 0, w.z), "crimson", "LeftLowerArm", mirror=True,
          name="arms", angle=30, shade=0.6)
    add_hand(b, B, "left", palm="cloth_cream", finger="steel", curl=(0.60, 0.60, 0.64, 0.74), shade=0.62,
             thumb=[(0.020, -0.030, -0.006), (-0.012, -0.052, -0.034), (-0.010, -0.058, -0.080), (0.036, -0.052, -0.092)])  # round the deck, thumb on top
    add_hand(b, B, "right", palm="cloth_cream", finger="steel", curl=(0.04, 0.10, 1.0, 1.0), thumb=0.75, shade=0.62)  # two fingers out, the way he flicks a card
    # ---- head ------------------------------------------------------------
    for i in range(3):
        b.add(lathe([(0.042, -0.012), (0.056, 0.0), (0.042, 0.012)], 12, closed=True).move(0, 0.0, lerp(B["Neck"].z, H.z, 0.15 + 0.42 * i)), "iron", B.w_neck, name="head", angle=20, shade=0.55)
    face(b, B)
    hat(b, B)
    # ---- props in the hands ----------------------------------------------
    for i, suit in enumerate(FAN):
        for k, (g_, col, sh) in enumerate(cards.hand_card(suit, *CARD)):
            if k < 3 or i == 0:  # corner marks only on the bottom card
                b.add(g_.xf(slot(B, i)), col, "Card%d" % (i + 1), name="cards", angle=0, shade=dict(sh, side=0.42 + 0.28 * (i % 2)) if k == 0 else sh, ao=0.25)
    G = V(B.grip["Right"])
    for g_, col, sh in cards.hand_card("spade", 0.130, 0.190, 0.005, glow=True):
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


def rounded(w, h, r, n=3):
    """Outline of a rectangle with round corners."""
    out = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cz + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return out


# (z, half width, y front, y back, power) of the enamel shell, from the Head joint
SHELL = [(-0.020, 0.074, -0.098, 0.066, 2.8), (0.000, 0.104, -0.132, 0.092, 3.0), (0.045, 0.126, -0.148, 0.112, 3.2), (0.120, 0.138, -0.152, 0.130, 3.2), (0.190, 0.138, -0.146, 0.134, 3.0),
         (0.232, 0.128, -0.134, 0.124, 2.8), (0.256, 0.092, -0.096, 0.090, 2.6)]


def front(x, z):
    """y of the shell's front at (x, z)."""
    i = max(0, min(len(SHELL) - 2, sum(1 for r in SHELL if r[0] <= z) - 1))
    a, c = SHELL[i], SHELL[i + 1]
    t = (z - a[0]) / (c[0] - a[0])
    w, yf, yb, p = (lerp(a[k], c[k], t) for k in (1, 2, 3, 4))
    return (yf + yb) / 2 - (yb - yf) / 2 * max(0.0, 1 - min(1.0, abs(x) / w) ** p) ** (1 / p)


def face(b, B):
    """A glass face in a brass frame: two sly glowing eyes with card-suit pupils, brows that are its shutters, a brass moustache over the speaker."""
    H = B["Head"]
    ho = (H.x, H.y - 1, H.z)
    hd = b.add(loft(SHELL, n=24, sub=0).move(*H), "cloth_cream", "Head", name="head", angle=50, shade=0.76, grad=("z", -0.10, 0.06))
    glass = [(x, z + 0.130) for x, z in rounded(0.212, 0.122, 0.040, 4)]
    n, rings = len(glass), (1.0, 0.72, 0.42)
    pts = [(x * q, 0.130 + (z - 0.130) * q) for q in rings for x, z in glass] + [(0.0, 0.130)]
    quads = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(2) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]
    pane = b.add(kit.Geo([V((x, front(x, z) - 0.004, z)) for x, z in pts], quads, [""] * len(quads)).move(*H), "ink", "Head", name="face", angle=80, shade=0.35)
    b.add(sweep([(x, front(x, z) - 0.002, z) for x, z in glass], [(0.0085, 0.0075)] * len(glass), n=5, up=(0, -1, 0), closed=True).move(*H), "gold", "Head", name="face", angle=60, shade=0.66)
    for s in (1, -1):
        cx, cz = s * 0.050, 0.126
        eye = []
        for i in range(14):
            a = kit.TAU * i / 14
            x, z = 0.036 * math.cos(a), 0.034 * math.sin(a)
            eye.append((cx + s * x, cz + min(z, 0.012 + 0.34 * x)))  # the lid drops towards the nose
        b.decal([pane], eye, "e_gold", origin=ho, fan=(cx, cz - 0.004), eps=0.0045, shade=0.50)
        b.decal([pane], [(cx + x, cz - 0.006 + z) for x, z in cards.scaled(cards.DIAMOND if s > 0 else cards.SPADE, 0.036)], "ink", origin=ho, fan=(cx, cz - 0.006), eps=0.0065, shade=0.2)
        b.decal([pane], [(cx - 0.012 + 0.0065 * math.cos(kit.TAU * i / 6), cz + 0.004 + 0.0065 * math.sin(kit.TAU * i / 6)) for i in range(6)], "cloth_white", origin=ho, eps=0.0085, shade=0.95)
        lid = [(cx + s * x, cz + 0.016 + 0.34 * x) for x in (-0.042, -0.014, 0.014, 0.044)]  # shutter
        b.add(sweep([(x, front(x, z) - 0.010, z) for x, z in lid], [(0.004, 0.006), (0.006, 0.0085), (0.006, 0.0085), (0.003, 0.005)], n=5, up=(0, 0, 1)).move(*H), "gold", "Head", name="face",
              angle=50, shade=0.60)
        # moustache
        m = [(0.002, 0.046, 0.012), (0.026, 0.040, 0.020), (0.054, 0.036, 0.017), (0.082, 0.046, 0.010), (0.094, 0.066, 0.002)]
        b.add(sweep([(s * x, front(x, z) - 0.010, z) for x, z, _ in m], [(r * 0.62, r) for _, _, r in m], n=6, up=(0, 0, 1)).move(*H), "ink", "Head", name="face", angle=50, shade=0.62)
        # poker chips for ears
        ear = Matrix.Translation(V((s * 0.128, -0.004, 0.118)) + H) @ Matrix.Rotation(math.radians(90 * s), 4, "Y")
        chip = lathe([(0.046, 0.0), (0.046, 0.024), (0.040, 0.030), (0.028, 0.030), (0.026, 0.025), (0.0, 0.025)], 16)
        chip.tag = ["pale" if (len(q) == 4 and n < 48 and n % 16 % 4 == 0) else "" for n, q in enumerate(chip.f)]
        b.add(chip.xf(ear), {"": "crimson", "pale": "cloth_white"}, "Head", name="ear", angle=30, shade=0.62)
    for i in range(3):  # speaker under the moustache
        x = (i - 1) * 0.020
        b.strip([hd], [(x, 0.020), (x, -0.002)], [0.0052, 0.0052], "ink", sub=0, origin=ho, eps=0.003, shade=0.3)
    # seam of the jaw with a rivet at each end, a service hatch with vents on the back
    for s in (1, -1):
        b.strip([hd], [(s * 0.100, 0.046), (s * 0.084, 0.020), (s * 0.052, 0.006)], [0.0026] * 3, "ink", sub=1, origin=ho, eps=0.003, shade=0.35)
    back = dict(look=(0, -1, 0), right=(-1, 0, 0), origin=(H.x, H.y + 1, H.z))
    b.decal([hd], [(x, z + 0.125) for x, z in rounded(0.150, 0.116, 0.022, 2)], "gold", fan=(0, 0.125), eps=0.007, shade=0.5, **back)
    b.decal([hd], [(x, z + 0.125) for x, z in rounded(0.134, 0.100, 0.018, 2)], "iron", fan=(0, 0.125), eps=0.010, shade=0.55, **back)
    for i in range(3):
        b.strip([hd], [(-0.044, 0.098 + 0.027 * i), (0.044, 0.098 + 0.027 * i)], [0.0060] * 2, "e_red", sub=1, eps=0.013, shade=0.3, **back)
    # the lever of a one-armed bandit
    a, c = V((0.150, -0.004, 0.118)), V((0.232, -0.030, 0.196))
    b.add(sweep([a, a + V((0.034, -0.004, 0.006)), c], [0.0095, 0.0095, 0.0075], n=6).move(*H), "steel", "Head", name="lever", angle=50, shade=0.62)
    ball = lathe([(max(0.0, 0.030 * math.sin(math.pi * i / 6)), -0.030 * math.cos(math.pi * i / 6)) for i in range(7)], 10)
    b.add(ball.move(*(c + H)), "e_red", "Head", name="lever", angle=60, shade=0.42)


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
    at = V((0.150 * math.sin(a), -0.174 * math.cos(a), 0.080))
    C_ = T @ Matrix.Translation(at) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(math.radians(-6), 4, "X") @ Matrix.Rotation(math.radians(-14), 4, "Y")
    for g, col, sh in cards.hand_card("heart", 0.092, 0.150, 0.006, glow=True):
        b.add(g.xf(C_), col, "Hat", name="hat", angle=0, shade=sh, ao=0.2)
    b.add(prism(cards.scaled(cards.SPADE, 0.060), 0.014, 0.004).rot("Z", 24).move(0.062, -0.146, 0.036).xf(T), "gold", "Hat", name="hat", angle=20, shade=0.65)
