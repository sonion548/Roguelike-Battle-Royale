"""The great ones: sky dragon, hydra, bone dragon, the old mountain; and the mole, which only thinks it is great."""
from tall import *  # noqa: F401,F403
from tall import Flesh, V, np, math, S, C, TAU, sweep, hull, block, eye, fang, tuft, fur, paint, lips, even, grow, row, ragged, sign, spike, boss, ribs, scale, ice, breast, leg, toes, claw, talons, bat_wing, LEGS, legs, feet  # noqa: F401
from kit import Matrix, ball, rock

LEGS |= {
    "sky_dragon": dict(fore=(.86, 1.55, .050, -.62), hind=(.90, 1.50, .045, .74)),
    "hydra": dict(fore=(.86, 1.75, .110, -.28), hind=(.92, 1.65, .095, .42)),
}


class Solid:
    """Stands in for Flesh where a beast is built of loose pieces: rays and weights work on what has been added so far."""
    def __init__(self, name):
        self.f = Flesh(name)
        self.b = self.f.b

    def hit(self, o, d):
        from mathutils.bvhtree import BVHTree
        t = BVHTree.FromPolygons(self.b.v, [list(f) for f in self.b.f])
        p, n, i, _ = t.ray_cast(V(o), V(d).normalized())
        if p is None:
            raise ValueError(("no hit", tuple(o)))
        self.near = min(self.b.f[i], key=lambda j: (self.b.v[j] - p).length)
        return p, n if n.dot(V(d)) < 0 else -n

    def weight(self, p):
        return dict(self.b.w[min(range(len(self.b.v)), key=lambda j: (self.b.v[j] - p).length)])


def curl(pts, sub=5):
    """A smooth line through the points."""
    P = [V(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b_, c, d = P[i - 1:i + 3]
        for j in range(sub):
            t = j / sub
            out.append(.5 * ((2 * b_) + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (3 * b_ - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


# ------------------------------------------------------------------------------------------------ sky dragon

SKY = [(-1.02, 1.02), (-.88, .85), (-.66, .670), (-.36, .60), (0, .700), (.38, .770), (.74, .65), (1.10, .56), (1.50, .66), (1.90, .86), (2.26, .92), (2.52, .82)]  # (y, z) of the long body


def sky_dragon(true=False):
    """The one idea: a river of sky: a long blue body without wings that carries its own clouds, with golden antlers in front."""
    SKIN, BACK, PALE, CLOUD, GOLD = "petal_blue", "cloth_navy", "cloth_cream", "hair_white", "gold"
    F = Flesh("sky_dragon")
    r = [.128, .152, .205, .240, .235, .230, .215, .155, .105, .078, .054, .030]
    B = [{"Neck": .5, "Head": .5}, "Neck", {"Neck": .4, "Chest": .6}, "Chest", "Spine", {"Spine": .4, "Hips": .6}, "Hips", {"Hips": .4, "Tail1": .6}, {"Tail1": .5, "Tail2": .5}, {"Tail2": .5, "Tail3": .5}, "Tail3", "Tail3"]
    F.mass([(0, y, z, q, q * 1.06) for (y, z), q in zip(SKY, r)], B, .06, 5)
    tips = legs(F, "sky_dragon")
    F.skin(2100, cell=.0145, dense=lambda P: np.where((P[:, 2] < .14) & (P[:, 1] < 1.2), .7, np.where(P[:, 1] > 1.9, .5, 0)))
    ys, zs = [q[0] for q in SKY], [q[1] for q in SKY]
    mid = lambda P: np.interp(P[:, 1], ys, zs)  # noqa: E731
    F.zone("belly", lambda P: np.where(P[:, 1] < 2.3, mid(P) - .085 - P[:, 2], -1) - np.where(np.abs(P[:, 0]) > .16, 9 * np.maximum(0, .52 - P[:, 2]), 0))
    F.zone("back", lambda P: P[:, 2] - mid(P) - np.interp(P[:, 1], ys, r) * .52 + .08 * np.abs((P[:, 1] * 5) % 1 - .5))
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .10) & (P[:, 1] < 1.2), .26 + .03 * np.sin(P[:, 1] * 50) - P[:, 2], -1))
    F.put({"": SKIN, "belly": PALE, "back": BACK, "sock": GOLD}, shade={"": .42, "belly": .48, "back": .54, "sock": .40}, angle=15, grad=("z", -.14, .10))
    b = F.b
    feet(b, tips, "coal")
    sign(F, (((.62, .70), (.54, .53)), ((.70, .69), (.62, .52)), ((.78, .67), (.71, .52))), .034)
    # belly shields, one over the next
    for y in np.arange(-.80, 1.75, .115):
        z = float(np.interp(y, ys, zs))
        q = float(np.interp(y, ys, r))
        fr = [F.hit((x * q, y, z - .9), (0, 0, 1)) for x in (-.52, -.26, 0, .26, .52)]
        block(b, [p - n * .012 for p, n in fr] + [p + n * .012 + V((0, .015, 0)) for p, n in fr] + [p + n * .020 + V((0, .085, 0)) for p, n in fr], PALE, F.weight(fr[2][0]), shade=.44, name="plate")
    # a comb of golden fins along the whole back
    P = []
    for y in np.arange(-.86, 2.40, .125):
        p, n = F.hit((0, y, 3), (0, 0, -1))
        k = float(np.interp(y, [-.9, -.5, .7, 1.5, 2.4], [.7, 1.1, 1.0, .8, .45]))
        block(b, [p + V(q) * k for q in ((-.022, -.050, -.02), (.022, -.050, -.02), (0, .060, -.02), (0, .015, .080), (0, .085, .125), (0, .075, .040))], GOLD, F.weight(p), shade=.50, name="crest")
    # clouds: curls of white that stream back from the elbows, the hips and the end of the tail
    for s in (1, -1):
        L_ = "Left" if s > 0 else "Right"
        for (y, z, x), Bn, K in (((-.52, .50, .20), L_ + "UpperArm", 1.0), ((.80, .50, .19), L_ + "UpperLeg", 1.05)):
            for dz, L, dx in ((.10, .40, .10), (.0, .48, .16), (-.09, .34, .10)):
                cloud(b, [(s * x, y, z + dz), (s * (x + dx * .7), y + L * .35 * K, z + dz + .05), (s * (x + dx), y + L * .75 * K, z + dz + .02), (s * (x + dx * .8), y + L * K, z + dz + .10), (s * (x + dx * .7), y + L * .90 * K, z + dz + .16)], .070 * K, CLOUD, {("Chest" if "Arm" in Bn else "Hips"): .75, Bn: .25})
    o = (0, 2.44, .86)
    for dx, dz, L in ((0, .16, .62), (.16, .06, .55), (-.16, .06, .55), (.10, -.08, .44), (-.10, -.08, .44)):
        cloud(b, [o, (dx * .7, o[1] + L * .35, o[2] + dz * .5), (dx * 1.3, o[1] + L * .75, o[2] + dz * 1.4), (dx * 1.1, o[1] + L * .98, o[2] + dz * 1.6 + .10), (dx * .7, o[1] + L * .86, o[2] + dz * 1.4 + .17)], .085, CLOUD if dx or dz < 0 else "e_white", "Tail3")
    sky_head(b, SKIN, BACK, PALE, CLOUD, GOLD)
    grow(b, ("Head", "Jaw"), (0, -1.02, .98), 1.26)
    even(b, .03)
    return b


def cloud(b, pts, r, color, w, n=6):
    """A lock like a curling cloud: thick in the middle, wound up at the end."""
    P = curl(pts, 3)
    m = len(P)
    k = np.interp(np.linspace(0, 1, m), [0, .3, .65, .9, 1], [.55, 1, .85, .45, .06])
    b.add(sweep(P, [(r * q * .62, r * q) for q in k], n=n), color, w, shade=.56, angle=34, name="tail", **(dict(ao=0, occlude=False) if color.startswith("e_") else {}))


def sky_head(b, SKIN, BACK, PALE, CLOUD, GOLD):
    H = Flesh("head", b)
    H.mass([(0, -1.01, .985, .118, .122), (0, -1.13, 1.030, .138, .124), (0, -1.27, 1.000, .108, .098), (0, -1.41, .960, .090, .078), (0, -1.51, .950, .088, .074), (0, -1.55, .948, .074, .062)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.095, -1.14, .945, .058, .064), (.076, -1.28, .925, .040, .046)], "Head", .035)
    H.mass([(.048, -1.520, 1.005, .036, .032), (.055, -1.30, 1.075, .036, .028), (.095, -1.20, 1.100, .040, .030)], "Head", .025)
    H.carve([(.112, -1.285, 1.022, .032, .032)], .015)
    H.skin(620, cell=.0092)
    H.zone("top", lambda P: P[:, 2] - row(P, [-1.6, -1.45, -1.28, -1.0], [.985, 1.005, 1.070, 1.05]) + .015 * np.sin(P[:, 1] * 45))
    H.zone("mask", lambda P: row(P, [-1.6, -1.35, -1.15, -1.0], [.925, .918, .915, .90]) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": PALE}, shade={"": .46, "top": .56, "mask": .48}, angle=15, grad=("z", -.09, .09))
    J = Flesh("jaw", b)
    J.mass([(0, -1.08, .900, .102, .056), (0, -1.24, .858, .084, .044), (0, -1.40, .838, .066, .036), (0, -1.48, .840, .054, .032)], "Jaw", .018, 4)
    J.skin(200, cell=.0095)
    J.put(PALE, shade=.44, angle=15, grad=("z", -.06, .05))
    block(b, [(.084, -1.14, .905), (.066, -1.34, .896), (.050, -1.52, .894), (0, -1.12, .90), (0, -1.53, .896)], "black", "Head", shade=.28, under=(0, 0, -1), ao=.3)
    for y, x, L in ((-1.520, .044, .060), (-1.455, .060, .044), (-1.390, .064, .040), (-1.320, .070, .034)):
        fang(b, x, y, .905, L, .0125, "Head", sink=.016)
    for y, x, z in ((-1.465, .040, .868), (-1.395, .052, .870)):
        fang(b, x, y, z, .040, .0110, "Jaw", up=True, sink=.014)
    p, _ = H.hit((.42, -1.56, 1.030), (-.64, .58, 0))
    n = V((.74, -.66, .12)).normalized()
    eye(b, p - n * .004, n, .088, .064, 14, "e_gold", "black", round_=.24)
    for s in (1, -1):
        block(b, [(.026, -1.575, .985), (.050, -1.560, .990), (.058, -1.540, .970), (.030, -1.578, .964), (.03, -1.52, .975)], "black", "Head", side=s, shade=.2, ao=0)
        block(b, [(.032, -1.350, 1.075), (.068, -1.325, 1.080), (.118, -1.255, 1.105), (.140, -1.170, 1.135), (.044, -1.310, 1.110), (.092, -1.245, 1.140), (.120, -1.150, 1.160), (.06, -1.2, 1.12)], GOLD, "Head", side=s, shade=.44, name="plate")
        # antlers with two tines
        P = [V((s * x, y, z)) for x, y, z in ((.070, -1.100, 1.120), (.120, -.980, 1.230), (.170, -.810, 1.310), (.165, -.630, 1.410))]
        b.add(sweep(P, [(.034, .034), (.029, .029), (.021, .021), (.001, .001)], n=6), GOLD, "Head", shade=.54, angle=24, name="horn")
        for i, d, L in ((1, (.40, -.35, .85), .16), (2, (.55, .05, .85), .15)):
            d = V((s * d[0], d[1], d[2])).normalized()
            b.add(sweep([P[i] - d * .015, P[i] + d * L * .55, P[i] + d * L], [(.022, .022), (.016, .016), (.001, .001)], n=5), GOLD, "Head", shade=.58, angle=24, name="horn")
        # whiskers: long, thin, with a swing of their own
        P = curl([(s * .066, -1.515, .950), (s * .180, -1.500, .985), (s * .300, -1.360, .930), (s * .360, -1.150, .960), (s * .345, -.950, 1.060)], 3)
        b.add(sweep(P, [(.016 * (1 - .92 * i / (len(P) - 1)),) * 2 for i in range(len(P))], n=5), GOLD, "Head", shade=.56, angle=40, name="tail")
        # the cloud mane: from the cheeks back along the neck
        for y, z, d, L, r in ((-1.13, .960, (.75, .85, -.25), .36, .078), (-1.08, 1.030, (.70, .90, .10), .42, .088), (-1.05, 1.090, (.50, .90, .45), .40, .080), (-1.18, .895, (.55, .75, -.65), .27, .062)):
            o = V((s * .100, y, z))
            d = V((s * d[0], d[1], d[2])).normalized()
            u = V((0, 0, 1))
            cloud(b, [o, o + d * L * .4 + u * .02, o + d * L * .8, o + d * L + u * .07, o + d * L * .92 + u * .13], r, CLOUD, "Head")
        block(b, [(.115, -1.080, 1.080), (.120, -1.030, 1.040), (.175, -1.020, 1.090), (.215, -.920, 1.110), (.14, -1.02, 1.10)], SKIN, "Head", side=s, shade=.40, name="ear")
    for x, L in ((0, .24), (.030, .19), (-.030, .19)):  # beard
        cloud(b, [(x, -1.44, .822), (x * 1.6, -1.42, .822 - L * .4), (x * 2.2, -1.36, .822 - L * .8), (x * 2.2, -1.30, .822 - L), (x * 2, -1.27, .822 - L * .85)], .040, CLOUD, "Jaw", n=5)
    for y, z, L, r in ((-1.13, 1.140, .36, .085), (-1.03, 1.105, .38, .090)):  # and over the crown
        cloud(b, [(0, y, z), (0, y + L * .4, z + .07), (0, y + L * .8, z + .02), (0, y + L, z + .07), (0, y + L * .93, z + .14)], r, CLOUD, "Head" if y < -1.1 else "Neck")


# ------------------------------------------------------------------------------------------------ hydra

NECKS = {"": [(0, -.34, .86), (0, -.52, 1.16), (0, -.60, 1.47)], "Left": [(.16, -.30, .80), (.40, -.50, 1.00), (.56, -.66, 1.20)]}


def hydra(true=False):
    """The one idea: three necks out of one swamp-black body, each with a collar of fins that glows lime when it bites."""
    SKIN, BACK, PALE, FIN, GLOW = "pine_dark", "coal", "toxic", "toxic", "e_toxic"
    F = Flesh("hydra")
    F.mass([(0, .54, .66, .160, .170), (0, .36, .68, .235, .240), (0, .08, .67, .260, .255), (0, -.18, .70, .275, .275), (0, -.34, .76, .220, .230)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .08, 5)
    F.mass([(0, .54, .65, .150, .160), (0, .82, .52, .110, .118), (0, 1.14, .42, .075, .080), (0, 1.48, .42, .044, .046), (0, 1.74, .50, .016, .016)], ["Hips", "Tail1", {"Tail1": .4, "Tail2": .6}, "Tail2", "Tail2"], .06, 5)
    for k, P in NECKS.items():
        n1, n2, h = k + "Neck", k + "Neck2", k + "Head"
        m = V(P[0]).lerp(V(P[1]), .5)
        F.mass([(*P[0], .150, .165), (*m, .118, .130), (*P[1], .098, .104), (*(V(P[1]).lerp(V(P[2]), .5) + V((0, -.02, 0))), .086, .090), (*P[2], .082, .086)], [{"Chest": .7, n1: .3}, n1, {n1: .5, n2: .5}, n2, {n2: .5, h: .5}], .05, 5)
    tips = legs(F, "hydra")
    F.skin(2300, cell=.0145, dense=lambda P: np.where(P[:, 2] < .13, .7, np.where((P[:, 1] > 1.1) | (P[:, 2] > 1.0), .45, 0)))

    def under(P):  # the light side of the body, and of each neck its front
        q = np.where(P[:, 1] < 1.2, row(P, [-.45, -.30, .05, .50, 1.2], [.66, .56, .52, .55, .40]) - P[:, 2], -1)
        for k, N in NECKS.items():
            a, m, z = (np.array(v) for v in N)
            X = np.abs(P) * (1, 0, 0) + P * (0, 1, 1) if k else P
            for u, v in ((a, m), (m, z)):
                t = np.clip((X - u) @ (v - u) / ((v - u) @ (v - u)), 0, 1)
                c = u + t[:, None] * (v - u)
                d = X - c
                near = np.linalg.norm(d, axis=1) < .16
                q = np.where(near & (P[:, 2] > .80), np.maximum(q, -d[:, 1] - .9 * np.abs(d[:, 0]) - .035), q)
        return q - np.where((P[:, 2] < .50) & (np.abs(P[:, 0]) > .15), 9, 0)
    F.zone("belly", under)
    F.zone("back", lambda P: np.where(P[:, 1] > -.25, P[:, 2] - row(P, [-.3, 0, .35, .7, 1.1, 1.7], [.90, .82, .83, .66, .46, .50]) + .14 * np.abs((P[:, 1] * 4.5) % 1 - .5) - .04, -1))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .14, .20 + .03 * np.sin(P[:, 1] * 44) - P[:, 2], -1))
    F.put({"": SKIN, "belly": PALE, "back": BACK, "sock": BACK}, shade={"": .56, "belly": .36, "back": .50, "sock": .46}, angle=15, grad=("z", -.12, .12))
    b = F.b
    feet(b, tips, "bone")
    sign(F, (((.36, .76), (.28, .55)), ((.45, .76), (.37, .53)), ((.54, .73), (.47, .54))), .040)
    # fins: a sail between ribs from the shoulders to the tail
    R = []
    for y, L in ((-.12, .16), (.00, .23), (.12, .27), (.24, .28), (.36, .26), (.48, .22), (.60, .18), (.72, .15), (.84, .13), (.97, .12), (1.10, .11), (1.24, .10), (1.38, .09), (1.52, .07)):
        p, n = F.hit((0, y, 2), (0, 0, -1))
        R.append((p - n * .02, p + (n + V((0, .55, 0))).normalized() * L))
    ribs(b, R, FIN, BACK, lambda p: F.weight(p), 1.6)
    for y, a, r_ in ((-.10, 50, .034), (.04, 42, .040), (.18, 50, .036), (.30, 40, .032), (-.02, 72, .030), (.14, 74, .032), (.66, 48, .026), (.80, 48, .022)):
        boss(F, y, float(np.interp(y, [0, .4, .8], [.67, .67, .52])), a, r_, r_ * .8, BACK, None, lean=.3, shade=.60)
    for k, P in NECKS.items():
        hydra_head(b, F, k, P, SKIN, BACK, PALE, FIN, GLOW)
    even(b, .03)
    return b


def hydra_head(b, F, side, neck, SKIN, BACK, PALE, FIN, GLOW):
    """One of the three heads, built in the middle and set on its neck; the outer two look outwards."""
    from parts import Geo  # noqa: F401
    i0, p0, w = len(b.v), len(b.parts), {"Head": side + "Head", "Jaw": side + "Jaw", "Neck": side + "Neck2"}
    H = Flesh("head", b)
    H.mass([(0, .00, .000, .082, .086), (0, -.10, .035, .100, .088), (0, -.22, .015, .078, .072), (0, -.34, -.020, .060, .054), (0, -.42, -.030, .052, .046), (0, -.45, -.032, .042, .038)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .015, 4)
    H.mass([(.072, -.11, -.030, .042, .048)], "Head", .03)
    H.mass([(.028, -.420, .010, .020, .018), (.044, -.250, .070, .026, .020), (.072, -.170, .088, .028, .022)], "Head", .018)
    H.carve([(.080, -.235, .030, .024, .024)], .012)
    H.skin(330, cell=.0085)
    H.zone("top", lambda P: P[:, 2] - row(P, [-.5, -.35, -.22, 0], [.012, .025, .070, .06]))
    H.zone("mask", lambda P: row(P, [-.5, -.3, -.1, 0], [-.050, -.052, -.050, -.06]) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": PALE}, shade={"": .60, "top": .52, "mask": .40}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.06, -.080, .070, .042), (0, -.19, -.112, .056, .034), (0, -.32, -.130, .044, .027), (0, -.39, -.130, .036, .023)], "Jaw", .015, 4)
    J.skin(110, cell=.0090)
    J.put(PALE, shade=.34, angle=15, grad=("z", -.05, .04))
    block(b, [(.060, -.10, -.068), (.046, -.28, -.074), (.034, -.42, -.074), (0, -.08, -.075), (0, -.43, -.074)], "black", "Head", shade=.28, under=(0, 0, -1), ao=.3)
    block(b, [(.050, -.12, -.082), (.036, -.28, -.106), (0, -.10, -.082), (0, -.34, -.112)], GLOW, "Jaw", shade=.30, under=(0, 0, 1), ao=0, name="mouth")
    for y, x, L in ((-.425, .024, .062), (-.365, .036, .036), (-.305, .043, .032)):
        fang(b, x, y, -.062, L, .0105, "Head", sink=.014)
    for y, x, z in ((-.375, .026, -.112), (-.315, .034, -.106)):
        fang(b, x, y, z, .036, .0095, "Jaw", up=True, sink=.012)
    p, _ = H.hit((.30, -.44, .036), (-.64, .58, 0))
    n = V((.76, -.64, .12)).normalized()
    eye(b, p - n * .002, n, .066, .046, 16, GLOW, "black")
    for s in (1, -1):
        block(b, [(.016, -.462, -.004), (.030, -.452, -.004), (.032, -.436, -.016), (.018, -.460, -.022), (.02, -.42, -.012)], "black", "Head", side=s, shade=.2, ao=0)
        block(b, [(.022, -.300, .062), (.052, -.278, .066), (.092, -.215, .086), (.106, -.150, .108), (.032, -.275, .090), (.072, -.205, .116), (.092, -.140, .126), (.045, -.18, .09)], BACK, "Head", side=s, shade=.60)
        b.add(sweep([V((s * .060, -.120, .095)), V((s * .092, -.030, .150)), V((s * .100, .080, .170)), V((s * .080, .170, .225))], [(.026, .026), (.021, .021), (.014, .014), (.001, .001)], n=5), "bone", "Head", shade=.52, angle=22, name="horn")
        # the collar of fins
        o = [(V((s * .075, -.060 + .008 * j, .055 - .040 * j)), V((s * (.55 + .12 * j), .62, .62 - .42 * j)).normalized() * (.15, .20, .20, .14)[j]) for j in range(4)]
        ribs(b, [(a, a + d) for a, d in o], FIN, GLOW, "Head", 1.25)
    for y, L in ((-.33, .05), (-.24, .075), (-.14, .10), (-.03, .11)):
        q, m = H.hit((0, y, 2), (0, 0, -1))
        ice(b, q, m * .8 + V((0, .7, 0)), L, .016, PALE, "Head")
    # to its place
    t = Matrix.Rotation(math.radians(24), 3, "Z") @ Matrix.Rotation(math.radians(8), 3, "X") if side else Matrix.Rotation(math.radians(6), 3, "X")
    at, k = V(neck[2]), 1.22 if not side else 1.08
    n0 = len(b.v)
    pts = [at + t @ (p * k) for p in b.v[i0:n0]]
    ws = [{w.get(n, n): x for n, x in q.items()} for q in b.w[i0:n0]]
    if side:  # the same head on the right, mirrored
        faces = [(f, j) for j, f in enumerate(b.f) if f and min(f) >= i0]
        _copy(b, i0, n0, pts, ws)
    b.v[i0:n0], b.w[i0:n0] = pts, ws


def _copy(b, i0, n0, pts, ws):
    """Adds the mirror image of the vertices i0 to n0 with all their faces, colours and groups."""
    flip = lambda n: n.replace("Left", "Right") if n.startswith("Left") else n  # noqa: E731
    parts = [q for q in b.parts if b.f[q[1]] and min(b.f[q[1]]) >= i0]
    per = [k for k, v in vars(b).items() if isinstance(v, list) and len(v) == len(b.f) and k not in ("f",)]
    vert = [k for k, v in vars(b).items() if isinstance(v, list) and len(v) == len(b.v) and k not in ("v", "w")]
    off = n0 - i0
    for k in vert:
        getattr(b, k).extend(getattr(b, k)[i0:n0])
    b.v.extend(V((-p.x, p.y, p.z)) for p in pts)
    b.w.extend({flip(n): x for n, x in q.items()} for q in ws)
    for name, a, z in parts:
        s = len(b.f)
        for j in range(a, z):
            b.f.append(type(b.f[j])(i + off for i in reversed(b.f[j])))
            for k in per:
                v = getattr(b, k)[j]
                getattr(b, k).append(type(v)(reversed(v)) if isinstance(v, (list, tuple)) and len(v) == len(b.f[j]) else v)
        b.parts.append((name, s, len(b.f)))


# ------------------------------------------------------------------------------------------------ bone dragon

BONEY = dict(fore=((.170, -.265, .820), (.255, -.060, .500), (.255, -.174, .180), (.258, -.340, .03)), hind=((.140, .420, .690), (.215, .246, .420), (.218, .510, .225), (.222, .340, .03)))


def bone_dragon(true=False):
    """The one idea: nothing is left of it but bones and temper: a cold fire burns where the heart was, and shines out between the ribs."""
    BONE, OLD, FIRE, RAG = "bone", "bark_pale", "e_teal", "cloth_purple"
    F = Solid("bone_dragon")
    b = F.b
    line = curl([(0, -.60, 1.20), (0, -.52, 1.06), (0, -.40, .95), (0, -.22, .900), (0, .02, .845), (0, .26, .815), (0, .46, .760), (0, .70, .640), (0, .95, .540), (0, 1.22, .520), (0, 1.48, .600), (0, 1.68, .760)], 2)

    def bone_at(y, z):
        for lim, w in ((-.56, {"Neck": .5, "Head": .5}), (-.30, "Neck"), (-.02, "Chest"), (.22, "Spine"), (.52, "Hips"), (.98, "Tail1")):
            if y < lim:
                return w
        return "Tail2"
    # vertebrae: a drum, a spine on top, two side wings
    N = 30
    way = np.linspace(0, len(line) - 1.001, N)
    for i, u in enumerate(way):
        p = line[int(u)].lerp(line[int(u) + 1], u - int(u))
        d = (line[int(u) + 1] - line[int(u)]).normalized()
        n = V((0, -d.z, d.y))
        k = float(np.interp(p.y, [-.6, -.3, .1, .5, 1.0, 1.7], [.85, 1.10, 1.15, 1.08, .84, .46]))
        w = bone_at(p.y, p.z)
        r = .052 * k
        u2 = min(len(line) - 1.001, u + way[1] - way[0])
        e = .46 * max(.03, ((line[int(u2)].lerp(line[int(u2) + 1], u2 - int(u2))) - p).length)
        b.add(sweep([p - d * e, p - d * e * .5, p + d * e * .5, p + d * e], [(r * 1.12, r * 1.05), (r * .80, r * .76), (r * .80, r * .76), (r * 1.12, r * 1.05)], n=7), BONE, w, shade=.46 + .06 * (i % 2), angle=24, name="tail")
        h = k * (.17 if -.45 < p.y < .1 else .125)
        block(b, [p + V((x * .016 * k, 0, 0)) + d * a * k + n * z for x, a, z in ((-1, -.026, .03), (1, -.026, .03), (-1, .030, .03), (1, .030, .03))] + [p + V((x * .010, 0, 0)) + d * a * k + n * h for x in (-1, 1) for a in (.040, .075)], OLD if i % 2 else BONE, w, shade=.50, name="plate")
        for s in (1, -1):
            block(b, [p + V((s * .03 * k, 0, 0)) + d * a * k + n * z for a in (-.022, .022) for z in (-.012, .016)] + [p + V((s * (.115 if p.y < .9 else .085) * k, 0, 0)) + d * .045 * k - n * .012], OLD, w, shade=.46, name="plate")
    # ribs: long hoops that nearly close under the breastbone
    for i, y in enumerate((-.34, -.25, -.16, -.07, .02, .11, .19)):
        q = V((0, y, float(np.interp(y, [-.4, -.22, .02, .26], [.95, .900, .845, .815]))))
        W, D = (.17, .215, .24, .245, .235, .205, .165)[i], (.30, .37, .40, .40, .36, .30, .22)[i]
        w = "Chest" if y < -.02 else {"Chest": .4, "Spine": .6} if y < .1 else "Spine"
        for s in (1, -1):
            P = curl([q + V((s * .03, 0, .01)), q + V((s * W * .85, .010, -.03)), q + V((s * W, .012, -D * .45)), q + V((s * W * .72, -.020, -D * .85)), q + V((s * W * .22, -.055, -D * 1.02))], 2)
            b.add(sweep(P, [(.024 * a, .030 * a) for a in np.interp(np.linspace(0, 1, len(P)), [0, .3, .8, 1], [.9, 1.05, .9, .5])], n=5), BONE, w, shade=.44 + .05 * (i % 2), angle=26, name="horn")
    block(b, [(x, y, z) for x, y, z in ((-.05, -.42, .66), (.05, -.42, .66), (-.045, .0, .460), (.045, .0, .460), (0, -.46, .74), (0, .06, .47), (0, -.42, .60), (0, -.02, .415))], OLD, "Chest", shade=.46, name="plate")
    # the fire
    c = V((0, -.13, .675))
    for r, col, s0 in ((.115, FIRE, .40), (.065, "e_white", .60)):
        b.add(ball(r, r * 1.25, r, 7, 5).move(*(c + V((0, 0, 0)))), col, "Chest", shade=s0, angle=50, ao=0, occlude=False, name="glow")
    for x, y, L in ((0, -.02, .23), (.06, -.12, .19), (-.06, -.12, .19), (.04, .07, .17), (-.04, .07, .17), (0, -.22, .16)):
        o = c + V((x, y + .10, .02))
        b.add(sweep([o, o + V((x * .4, .03, L * .4)), o + V((x * .2, .10, L * .75)), o + V((0, .15, L))], [(.050, .050), (.044, .044), (.024, .024), (.001, .001)], n=5), FIRE, "Chest", shade=.46, angle=30, ao=0, occlude=False, name="glow")
    # pelvis and shoulder blades
    for s in (1, -1):
        block(b, [(.03, .34, .82), (.03, .54, .74), (.150, .33, .80), (.180, .44, .73), (.120, .57, .66), (.165, .40, .64), (.05, .45, .85), (.10, .36, .87)], BONE, "Hips", side=s, shade=.48, name="plate")
        block(b, [(.075, -.33, .97), (.080, -.06, .97), (.165, -.36, .80), (.215, -.26, .76), (.190, -.12, .90), (.140, -.22, 1.00), (.15, -.25, .78)], OLD, "Chest", side=s, shade=.46, name="plate")
    # legs: long bones with knobs at both ends, a second thin one beside the shin
    for q, up, lo, ft, k in ((BONEY["fore"], "LeftUpperArm", "LeftLowerArm", "LeftHand", 1.0), (BONEY["hind"], "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", 1.08)):
        A, B_, C_, T_ = (V(p) for p in q)
        for a, z, w, r in ((A, B_, up, .040 * k), (B_, C_, lo, .033 * k)):
            d = (z - a).normalized()
            L = (z - a).length
            b.add(sweep([a - d * .015, a + d * L * .10, a + d * L * .28, a + d * L * .72, a + d * L * .90, z + d * .012], [(r * 1.25, r * 1.25), (r * 1.30, r * 1.30), (r * .72, r * .78), (r * .68, r * .74), (r * 1.20, r * 1.20), (r * 1.15, r * 1.15)], n=6), BONE, w, mirror=True, shade=.50, angle=28, name="horn")
            b.add(ball(r * 1.45, r * 1.45, r * 1.35, 6, 4).move(*z), OLD, lo if w == up else ft, mirror=True, shade=.44, angle=40, name="horn")
        d = (C_ - B_)
        e = V((.045, .02, 0))
        b.add(sweep([B_ + d * .06 + e * .7, B_ + d * .5 + e, B_ + d * .92 + e * .6], [(.016, .016), (.013, .013), (.016, .016)], n=5), OLD, lo, mirror=True, shade=.46, angle=30, name="horn")
        m = V((C_.x, C_.y - .02, .075))
        b.add(sweep([C_, C_.lerp(m, .5), m], [(.040, .040), (.034, .034), (.046, .040)], n=6), BONE, ft, mirror=True, shade=.48, angle=28, name="horn")
        for a in (-28, 0, 28):
            d = V((S(math.radians(a)), -C(math.radians(a)), 0))
            o = V((m.x, m.y, .06))
            j = o + d * .115 + V((0, 0, .012))
            t = o + d * .195 - V((0, 0, .030))
            b.add(sweep([o, o.lerp(j, .5), j], [(.026, .024), (.018, .018), (.026, .026)], n=5), BONE, ft, mirror=True, shade=.52, angle=28, name="horn")
            b.add(sweep([j, t], [(.022, .022), (.020, .020)], n=5), BONE, ft, mirror=True, shade=.46, angle=28, name="horn")
            claw(b, t + d * .008, d, .080, .022, "coal", ft)
    # wings: bare fingers, and rags of skin that still hang between them
    s0, k = V((.150, -.13, .98)), .98
    el, wr = s0 + V((.27, .22, .28)) * k, s0 + V((.48, .0, .62)) * k
    tp = [wr + V(d) * k for d in ((.62, .04, .36), (.80, .40, .04), (.62, .68, -.28), (.27, .72, -.48))]
    b.joints = dict(wing=(s0, el, wr, tp))
    g = dict(mirror=True, name="wing")
    for a, z, w, r in ((s0 - V((.06, 0, .05)), el, "LeftWing1", .040), (el, wr, "LeftWing2", .034)):
        d = (z - a).normalized()
        L = (z - a).length
        b.add(sweep([a, a + d * L * .12, a + d * L * .3, a + d * L * .7, a + d * L * .9, z], [(r * 1.3, r * 1.3), (r * 1.25, r * 1.25), (r * .74, r * .74), (r * .72, r * .72), (r * 1.2, r * 1.2), (r * 1.2, r * 1.2)], n=6), BONE, w, shade=.50, angle=28, **g)
        b.add(ball(r * 1.5, r * 1.5, r * 1.5, 6, 4).move(*z), OLD, w, shade=.46, angle=40, **g)
    b.add(sweep([wr, wr + V((.0, -.08, .10)), wr + V((.03, -.17, .08))], [(.030, .030), (.022, .022), (.001, .001)], n=5), "coal", "LeftWing2", shade=.56, angle=20, **g)

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.04, .11)) * k
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for c_, t in zip("abcd", tp):
        for u0, u1, r in ((0, .36, .026), (.36, .68, .021), (.68, 1.0, .015)):
            P = [finger(t, u0 + (u1 - u0) * v) for v in (0, .2, .8, 1)]
            b.add(sweep(P, [(r * 1.2, r * 1.2), (r * .75, r * .75), (r * .7, r * .7), (r * 1.15, r * 1.15) if u1 < 1 else (.001, .001)], n=5), BONE, "LeftWing3" + c_, shade=.52, angle=28, **g)
    ends = [(tp[i], tp[i + 1], "LeftWing3" + "abcd"[i], "LeftWing3" + "abcd"[i + 1]) for i in range(3)]
    for j, (t, e, wa, wc) in enumerate(ends):
        cols = 4
        for i in range(cols):  # strips of different length: torn, not cut
            v0, v1 = i / cols, (i + 1) / cols
            deep = ((.92, .60, .74, .95), (.95, .70, .50, .90), (.92, .55, .80, .94))[j][i]
            q = []
            for v in (v0, v1):
                for u in (.03, deep * .5, deep):
                    p = finger(t, u).lerp(finger(e, u), v) + V((0, .01, -.05)) * S(math.pi * v) * u
                    q.append(p)
            mid_ = (v0 + v1) / 2
            tip_ = finger(t, min(1, deep + .10)).lerp(finger(e, min(1, deep + .10)), mid_ + .08)
            n = (q[2] - q[0]).cross(q[5] - q[0]).normalized() * .006
            for quad in ((q[0], q[1], q[4], q[3]), (q[1], q[2], tip_, q[5], q[4])):
                b.add(hull([p + n for p in quad] + [p - n for p in quad]), RAG, {wa: 1 - mid_, wc: mid_}, shade=.34 + .05 * (i % 2), angle=20, **g)
    for a, z, L, w in ((el.lerp(s0, .3), (.10, .75, -.75), .34, "LeftWing1"), (el, (.05, .85, -.55), .46, "LeftWing1"), (el.lerp(wr, .35), (.02, .90, -.50), .52, "LeftWing2"), (el.lerp(wr, .70), (.05, .92, -.45), .58, "LeftWing2")):  # rags on the arm
        d = V(z).normalized()
        x = (el - wr).normalized() if w == "LeftWing2" else (s0 - el).normalized()
        n = d.cross(x).normalized() * .006
        o = [a - x * .085, a + x * .085, a + x * .075 + d * L * .6, a + d * L, a - x * .02 + d * L * .72, a - x * .07 + d * L * .88]
        b.add(hull([p + n for p in o[:3]] + [p - n for p in o[:3]] + [o[4] + n, o[4] - n]), RAG, w, shade=.38, angle=20, **g)
        b.add(hull([p + h for p in (o[0], o[4], o[5]) for h in (n * .9, -n * .9)]), RAG, w, shade=.33, angle=20, **g)
        b.add(hull([p + h for p in (o[2], o[3], o[4]) for h in (n * .9, -n * .9)]), RAG, w, shade=.33, angle=20, **g)
    # the sign is painted on the hip bone
    c = V((.140, .44, .74))
    for i in (-1, 0, 1):
        P = []
        for t in (0, .5, 1):
            o = c + V((0, .050 * i - .03 * t + .015, .045 - .09 * t))
            try:
                p, n = F.hit(o + V((.5, 0, 0)), (-1, 0, 0))
            except ValueError:
                p, n = o, V((1, 0, 0))
            P.append(p + n * .008)
        b.add(sweep(P, [(.004, .004), (.018, .008), (.003, .003)], n=4, up=(1, 0, 0)), "cloth_teal", "Hips", mirror=True, shade=.56, angle=30, name="glyph")
    skull(b, BONE, OLD, FIRE)
    grow(b, ("Head", "Jaw"), (0, -.60, 1.20), 1.30)
    even(b, .03)
    return b


def skull(b, BONE, OLD, FIRE):
    H = Flesh("head", b)
    H.mass([(0, -.60, 1.215, .080, .085), (0, -.70, 1.260, .112, .098), (0, -.82, 1.235, .086, .078), (0, -.96, 1.190, .066, .056), (0, -1.06, 1.172, .058, .050), (0, -1.10, 1.168, .046, .040)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .012, 4)
    H.mass([(.088, -.720, 1.190, .036, .044), (.074, -.83, 1.165, .024, .026)], "Head", .015)
    H.mass([(.034, -.880, 1.275, .026, .018), (.080, -.770, 1.310, .032, .022)], "Head", .015)
    H.carve([(.092, -.835, 1.245, .050, .046)], .008)  # the socket
    H.carve([(.034, -1.080, 1.200, .020, .022)], .005)
    H.carve([(.100, -.665, 1.245, .026, .040)], .006)  # the hole behind it
    H.skin(620, cell=.0078)
    H.zone("dark", lambda P: np.maximum(.052 - np.sqrt((np.abs(P[:, 0]) - .080) ** 2 * .6 + (P[:, 1] + .835) ** 2 + (P[:, 2] - 1.245) ** 2), .024 - np.sqrt((np.abs(P[:, 0]) - .030) ** 2 + (P[:, 1] + 1.080) ** 2 + (P[:, 2] - 1.196) ** 2)))
    H.put({"": BONE, "dark": "bark_dark"}, shade={"": .52, "dark": .20}, angle=15, grad=("z", -.08, .08))
    for s in (1, -1):  # the eyes: two coals of cold fire deep in the sockets
        b.add(ball(.027, .027, .027, 6, 4).move(s * .062, -.838, 1.247), FIRE, "Head", shade=.55, angle=50, ao=0, occlude=False, name="glow")
        b.add(sweep([V((s * .072, -.850, 1.262)), V((s * .092, -.800, 1.300)), V((s * .110, -.740, 1.345))], [(.013, .013), (.011, .011), (.001, .001)], n=5), FIRE, "Head", shade=.5, angle=30, ao=0, occlude=False, name="glow")
        for P, r in (([(.066, -.690, 1.325), (.120, -.590, 1.430), (.165, -.430, 1.480), (.150, -.260, 1.570)], .038), ([(.092, -.660, 1.260), (.175, -.570, 1.280), (.225, -.450, 1.250)], .026)):
            P = [V((s * x, y, z)) for x, y, z in P]
            m = len(P)
            b.add(sweep(P, [(r * (1 - .27 * i),) * 2 if i < m - 1 else (.001, .001) for i in range(m)], n=6), OLD, "Head", shade=.44, angle=20, name="horn")
    J = Flesh("jaw", b)
    J.mass([(.060, -.670, 1.125, .022, .046), (.058, -.80, 1.085, .018, .030), (.042, -.95, 1.065, .018, .026), (.020, -1.04, 1.065, .024, .026)], "Jaw", .01, 4)
    J.skin(230, cell=.0078)
    J.put(OLD, shade=.50, angle=15, grad=("z", -.05, .04))
    for y, x, L in ((-1.080, .026, .066), (-1.025, .040, .048), (-.970, .048, .056), (-.915, .054, .040), (-.865, .060, .046)):
        fang(b, x, y, 1.140, L, .0120, "Head", sink=.016)
    for y, x, z in ((-1.035, .026, 1.086), (-.980, .038, 1.086), (-.925, .046, 1.090), (-.870, .052, 1.096)):
        fang(b, x, y, z, .044, .0110, "Jaw", up=True, sink=.014)


# ------------------------------------------------------------------------------------------------ old mountain

OLD_ARMS = dict(fore=((.68, -.22, 1.78), (.98, -.02, 1.12), (.90, -.30, .42), (.90, -.62, .05)), hind=((.36, .50, 1.08), (.46, .28, .64), (.46, .54, .24), (.46, .28, .03)))


def old_mountain(true=False):
    """The one idea: a hill that stood up: on its back still grow grass, pines and a ring of standing stones, and it looks out of a cave."""
    STONE, DARK, WARM, GRASS, GLOW = "rock", "stone_dark", "stone_warm", "grass", "e_gold"
    F = Solid("old_mountain")
    b = F.b

    def stone(seed, at, r, w, col=STONE, turn_=(0, 0, 0), side=0, n=16, shade=.48, bevel=.05, jitter=.16):
        for s in ((1, -1) if side else (1,)):
            h = rock(seed, *r, n=n, bevel=bevel * min(r), jitter=jitter)
            for ax, d in zip("XYZ", turn_):
                h = h.xf(Matrix.Rotation(math.radians(d), 4, ax))
            if s < 0:
                h.v = [V((-p.x, p.y, p.z)) for p in h.v]
                h.f = [tuple(reversed(f)) for f in h.f]
            q = w if s > 0 or not isinstance(w, str) else w.replace("Left", "Right")
            b.add(h.move(s * at[0], at[1], at[2]), col, q, shade={"": shade, "edge": shade + .04}, angle=16, grad=("z", -.14, .14), name="rock")
    # trunk
    stone(3, (0, .46, 1.12), (.44, .34, .34), "Hips", DARK)
    stone(5, (0, .20, 1.38), (.50, .42, .38), "Spine", STONE)
    stone(8, (0, -.16, 1.74), (.72, .56, .50), "Chest", STONE, n=20)
    stone(11, (.40, -.36, 1.62), (.34, .28, .30), "Chest", WARM, side=1, turn_=(0, 0, 12))
    stone(12, (.26, .26, 1.86), (.36, .34, .28), "Chest", DARK, side=1)
    stone(14, (0, -.56, 1.42), (.30, .20, .26), "Chest", WARM)
    # a crack in the chest: the warmth of the earth
    for P, r in (([(-.03, -.79, 1.62), (.06, -.80, 1.50), (-.02, -.79, 1.40), (.05, -.75, 1.28)], .030), ([(.05, -.80, 1.51), (.17, -.74, 1.56), (.26, -.70, 1.50)], .022), ([(-.02, -.79, 1.42), (-.15, -.73, 1.38), (-.22, -.68, 1.44)], .022)):
        Q = []
        for p in P:
            try:
                h, n = F.hit((p[0], -2, p[2]), (0, 1, 0))
            except ValueError:
                h, n = V(p), V((0, -1, 0))
            Q.append(h + n * .004)
        m = len(Q)
        b.add(sweep(Q, [(r * (.4 if i in (0, m - 1) else 1), .012) for i in range(m)], n=4, up=(0, -1, 0)), GLOW, "Chest", shade=.45, angle=30, ao=0, occlude=False, name="glow")
    # arms: shoulder boulders, forearms like pillars, fists with four stone fingers
    a, e, h, t = OLD_ARMS["fore"]
    stone(21, (.74, -.18, 1.80), (.36, .38, .36), "LeftUpperArm", STONE, side=1, turn_=(0, 14, 0))
    stone(22, (.88, -.08, 1.40), (.23, .25, .30), "LeftUpperArm", DARK, side=1)
    stone(23, (.97, -.04, 1.08), (.24, .24, .22), "LeftLowerArm", WARM, side=1)
    stone(24, (.95, -.18, .74), (.32, .33, .36), "LeftLowerArm", STONE, side=1, turn_=(-14, 0, 0))
    stone(25, (.90, -.34, .285), (.33, .31, .285), "LeftHand", DARK, side=1)
    for i, x in enumerate((-.21, -.07, .07, .21)):
        stone(30 + i, (.90 + x, -.58, .27), (.075, .13, .11), "LeftHand", STONE, side=1, n=10)
        stone(35 + i, (.90 + x, -.66, .11), (.070, .10, .105), "LeftHand", WARM, side=1, n=10)
    stone(40, (.60, -.44, .20), (.09, .16, .11), "LeftHand", STONE, side=1, n=10, turn_=(0, 0, 24))
    # legs: short and thick
    stone(41, (.38, .46, .92), (.28, .30, .30), "LeftUpperLeg", STONE, side=1)
    stone(42, (.46, .34, .58), (.24, .25, .22), "LeftLowerLeg", WARM, side=1)
    stone(43, (.46, .44, .30), (.26, .26, .24), "LeftLowerLeg", DARK, side=1)
    stone(44, (.46, .38, .13), (.27, .34, .13), "LeftFoot", STONE, side=1)
    for x in (-.16, 0, .16):
        stone(45, (.46 + x, .06, .085), (.085, .11, .08), "LeftFoot", WARM, side=1, n=10)
    # the hill: turf over back and shoulders, hanging down in tongues
    turf(b, F, (0, .06, 2.14), (.62, .56, .27), "Chest", GRASS, 12, 5)
    for s in (1, -1):
        turf(b, F, (s * .76, -.16, 2.08), (.30, .32, .15), ("Left" if s > 0 else "Right") + "UpperArm", "moss", 9, 7 if s > 0 else 9)
    # pines
    for x, y, z, k, w in ((-.26, .22, 2.38, 1.0, "Chest"), (-.02, .38, 2.32, .74, "Chest"), (-.44, -.06, 2.32, .62, "Chest"), (.80, -.10, 2.24, .50, "LeftUpperArm")):
        o = V((x, y, z))
        b.add(sweep([o - V((0, 0, .05)), o + V((0, 0, .16 * k))], [(.034 * k, .034 * k), (.028 * k, .028 * k)], n=5), "bark", w, shade=.44, angle=30, name="tree")
        for j, (r, h0, h1) in enumerate(((.20, .10, .36), (.160, .26, .52), (.110, .42, .70))):
            g = hull([(C(q) * r * k * (1 if i % 2 else .80), S(q) * r * k * (1 if i % 2 else .80), h0 * k + (.0 if i % 2 else .03 * k)) for i, q in enumerate(TAU * i / 10 for i in range(10))] + [(0, 0, h1 * k)])
            b.add(g.move(*o), ("pine_dark", "pine", "pine")[j], w, shade=.44 + .06 * j, angle=20, name="tree")
    # a ring of standing stones, older than the road, one of them with the sign
    for i, (q, h_) in enumerate(((20, .30), (65, .36), (110, .27), (155, .33), (-25, .24))):
        o = V((.26 + .17 * C(math.radians(q)), .02 + .17 * S(math.radians(q)), 2.36))
        b.add(rock(60 + i, .050, .038, h_ * .5, n=10, bevel=.006, jitter=.12).move(o.x, o.y, o.z + h_ * .40), "stone_pale", "Chest", shade=.46, angle=16, name="rock")
    for x, y, z, w in ((.06, -.20, 2.36, "Chest"), (-.70, -.22, 2.21, "RightUpperArm"), (.66, -.22, 2.21, "LeftUpperArm")):  # flowers
        for i in range(5):
            q = TAU * i / 5 + x
            p = V((x + .06 * C(q), y + .06 * S(q), z))
            b.add(hull([p + V((.022 * C(a_), .022 * S(a_), .02 * (j % 2) + .02)) for j, a_ in enumerate(TAU * j / 6 for j in range(6))]), ("petal_yellow", "petal_white")[i % 2], w, shade=.56, angle=30, name="tree")
    # moss in the joints
    for at, r, w in (((.93, -.30, 1.02), (.17, .10, .08), "LeftLowerArm"), ((.40, .20, 1.10), (.18, .12, .09), "LeftUpperLeg"), ((.30, -.62, 1.78), (.18, .09, .07), "Chest"), ((.90, -.12, .55), (.20, .20, .06), "LeftHand")):
        stone(70, at, r, w, "moss", side=1, n=10, shade=.44)
    # teal strokes on the hip and on the shoulder
    for i, y in enumerate((.34, .44, .54)):
        for s in (1, -1):
            P = []
            for t_ in (0, .5, 1):
                p, n = F.hit((s * 1.6, y - .06 * t_, 1.08 - .28 * t_), (-s, 0, 0))
                P.append(p + n * .012)
            b.add(sweep(P, [(.006, .006), (.034, .012), (.005, .005)], n=4, up=(s, 0, 0)), "cloth_teal", "LeftUpperLeg" if s > 0 else "RightUpperLeg", shade=.56, angle=30, name="glyph")
    # the head: a cliff with a cave in it, deep between the shoulders
    stone(50, (0, -.62, 1.98), (.27, .24, .25), "Head", STONE, n=18)
    block(b, [(x, y, z) for x in (-1, 1) for x, y, z in ((x * .30, -.80, 2.12), (x * .30, -.50, 2.10), (x * .24, -.90, 2.07), (x * .20, -.52, 2.27), (x * .16, -.80, 2.24), (x * .10, -.92, 2.02), (x * .30, -.80, 2.03))], DARK, "Head", shade=.46, name="rock")  # the brow
    block(b, [(x * .22, y, z) for x in (-1, 1) for y, z in ((-.845, 2.05), (-.835, 1.93), (-.60, 2.05), (-.60, 1.93))], "black", "Head", shade=.24, ao=0, name="rock")  # the cave
    for s in (1, -1):
        eye(b, V((s * .105, -.850, 1.985)), V((s * .15, -1, .05)), .105, .070, 14 if s > 0 else 14, GLOW, "black", slit="e_white", round_=.18) if s > 0 else None
    stone(51, (0, -.70, 1.80), (.25, .20, .115), "Jaw", WARM, n=16)
    for x in (-.15, -.05, .05, .15):
        stone(52, (x, -.87, 1.885), (.040, .034, .055), "Jaw", STONE, n=9)
    turf(b, F, (0, -.60, 2.27), (.20, .18, .06), "Head", GRASS, 8, 15)
    for x, L in ((-.12, .24), (-.04, .32), (.05, .28), (.13, .20)):  # a beard of roots and moss
        o = V((x, -.86, 1.74))
        b.add(sweep([o, o + V((x * .1, -.03, -L * .5)), o + V((x * .3, .03, -L))], [(.050, .026), (.040, .022), (.002, .002)], n=5), "moss" if x < 0 else "leaf_dark", "Jaw", shade=.44, angle=26, name="tail")
    return b


def turf(b, F, at, r, w, color, n, seed):
    """A cap of earth and grass with tongues that hang over its edge."""
    import random
    q = random.Random(seed)
    ring = [(TAU * i / n, 1 + .10 * q.random()) for i in range(n)]
    c = V(at)
    top = [c + V((C(a) * r[0] * k * g, S(a) * r[1] * k * g, r[2] * h)) for a, k in ring for g, h in ((.82, .72), (.48, 1.15))] + [c + V((0, 0, r[2] * 1.32))]
    mid_ = [c + V((C(a) * r[0] * k, S(a) * r[1] * k, r[2] * .25)) for a, k in ring]
    low = [c + V((C(a) * r[0] * k * .97, S(a) * r[1] * k * .97, -r[2] * .5)) for a, k in ring]
    b.add(hull(low + [p - V((0, 0, .07)) for p in low]), "dirt", w, shade=.40, angle=20, name="rock")
    b.add(hull(top + mid_ + low), color, w, shade=.48, angle=18, grad=("z", -.05, .10), name="rock")
    e = min(1, r[0] / .30)
    for i, (a, k) in enumerate(ring):
        a2 = a + TAU / n * .5
        d = V((C(a2), S(a2), 0))
        x = V((-S(a2), C(a2), 0)) * r[0] * 3.3 / n
        p = c + V((d.x * r[0], d.y * r[1], r[2] * .12)) * 1.0
        L = r[2] * (1.2 + 1.5 * q.random()) + .05 * e
        b.add(hull([p + x * .55 - d * .04 * e, p - x * .55 - d * .04 * e, p + x * .55 + d * .035 * e, p - x * .55 + d * .035 * e, p + x * .30 + d * .030 * e - V((0, 0, L * .7)), p - x * .30 + d * .030 * e - V((0, 0, L * .7)), p - V((0, 0, L)) + d * .015 * e]), color, w, shade=.42 + .06 * (i % 2), angle=20, name="rock")


# ------------------------------------------------------------------------------------------------ mole

MOLE = dict(fore=((.105, -.135, .200), (.185, -.110, .130), (.215, -.170, .070), (.225, -.265, .015)), hind=((.080, .170, .180), (.125, .120, .105), (.130, .185, .050), (.135, .110, .012)))


def snap_mole(true=False):
    """The one idea: it wears its molehill as a hat, with grass, a toadstool and very bad temper under it."""
    COAT, DARK, PINK, EARTH = "cloth_navy", "hair_black", "petal_pink", "dirt"
    F = Flesh("snap_mole")
    F.mass([(0, .260, .165, .085, .090), (0, .150, .195, .145, .150), (0, .010, .210, .172, .180), (0, -.120, .215, .168, .180), (0, -.215, .220, .140, .155)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .05, 5)
    F.mass([(0, -.185, .222, .145, .155), (0, -.245, .228, .132, .140), (0, -.290, .230, .122, .128)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .04, 4)
    (a, e, h, _), (p, k, f, _) = MOLE["fore"], MOLE["hind"]
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.090, -.135, .205, .070, .080), (.150, -.120, .165, .058, .062), (*e, .050, .054)], [(*e, .050, .054), (.200, -.140, .100, .046, .048), (*h, .044, .042)], [(*h, .046, .042), (.222, -.205, .055, .052, .036)]), melt=(.04, .02))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.075, .175, .170, .065, .075), (.110, .145, .130, .055, .060), (*k, .044, .046)], [(*k, .044, .046), (.130, .150, .075, .036, .036), (*f, .032, .030)], [(*f, .033, .030), (.134, .150, .030, .036, .024)]), melt=(.04, .02))
    F.skin(950, cell=.0085, dense=lambda P: np.where(P[:, 2] < .09, .6, 0))
    F.zone("belly", lambda P: .135 + ragged(P, .012) - P[:, 2] - np.where(np.abs(P[:, 0]) > .11, 9, 0))
    F.zone("skin", lambda P: np.where((np.abs(P[:, 0]) > .165) & (P[:, 1] < 0) & (P[:, 2] < .115) | (P[:, 2] < .055) & (np.abs(P[:, 0]) > .09), .05, -.05))
    F.put({"": COAT, "belly": "slate", "skin": PINK}, shade={"": .46, "belly": .46, "skin": .40}, angle=16, grad=("z", -.08, .10))
    b = F.b
    # the shovels: broad pink palms that look outwards, five white claws each
    for s in (1, -1):
        B = "LeftHand" if s > 0 else "RightHand"
        block(b, [(.190, -.190, .075), (.262, -.180, .085), (.180, -.270, .040), (.290, -.255, .046), (.185, -.255, .012), (.285, -.240, .012), (.24, -.20, .02), (.235, -.285, .035)], PINK, B, side=s, shade=.46, name="hoof")
        for i, (x, y, d) in enumerate(((.186, -.262, -.30), (.210, -.277, -.14), (.236, -.283, .02), (.262, -.273, .20), (.283, -.252, .42))):
            d = V((s * d, -1, 0)).normalized()
            o = V((s * x, y, .030))
            b.add(sweep([o - d * .02, o + d * .045 + V((0, 0, .010)), o + d * .092 - V((0, 0, .022))], [(.0155, .013), (.0130, .011), (.002, .002)], n=5), "bone", B, shade=.58, angle=24, name="claw")
        for i in (-1, 0, 1):
            o = V((s * (.134 + .022 * i), .108, .020))
            b.add(sweep([o + V((0, .02, 0)), o + V((0, -.034, -.012))], [(.010, .010), (.001, .001)], n=5), "bone", "LeftFoot" if s > 0 else "RightFoot", shade=.55, angle=24, name="claw")
    sign(F, (((.115, .255), (.075, .165)), ((.155, .250), (.115, .155)), ((.195, .235), (.160, .150))), .020)
    # velvet that stands up: short tufts in rows
    for y, A, L in ((.20, (0, 45, 90), .07), (.13, (22, 68, 112), .08), (.05, (0, 45, 90), .085), (-.03, (22, 68, 112), .085), (-.11, (45, 90), .08)):
        for a_ in A:
            fur(F, y, .20, a_, (.1 * S(math.radians(a_)), .85, -.35), L, .062, COAT if a_ % 2 else DARK, r=.5, T=.016, lift=.20, shade=.46)
    b.add(sweep([(0, .320, .165), (0, .385, .185), (0, .440, .230)], [(.022, .022), (.018, .018), (.010, .010)], n=6), PINK, "Tail1", shade=.40, angle=34, name="tail")
    for d in ((0, 1, .8), (.4, .8, .6), (-.4, .8, .6)):
        tuft(F, V((0, .435, .225)), V((0, 1, .5)), d, .050, .024, .010, DARK, "Tail2", lift=.1, name="tail")
    # clods carried along on the back
    for x, y, r in ((0, .06, .050), (.055, -.02, .040), (-.050, .0, .036), (.03, .14, .034), (-.035, .125, .030)):
        p, n = F.top(y, x)
        b.add(rock(int(100 + 900 * abs(x + y)), r, r * .9, r * .6, n=10, bevel=.004).move(*(p + n * r * .2)), EARTH, F.weight(p), shade=.48, angle=20, name="rock")
    mole_head(b, COAT, DARK, PINK, EARTH)
    grow(b, ("Head", "Jaw"), (0, -.29, .23), 1.20)
    return b


def mole_head(b, COAT, DARK, PINK, EARTH):
    H = Flesh("head", b)
    H.mass([(0, -.285, .235, .120, .124), (0, -.350, .245, .118, .112), (0, -.420, .235, .082, .072), (0, -.490, .228, .050, .042), (0, -.525, .228, .036, .032)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .012, 4)
    H.mass([(.070, -.365, .200, .046, .042)], "Head", .025)
    H.skin(380, cell=.0068)
    H.zone("snout", lambda P: -.455 - P[:, 1] + .25 * np.abs(P[:, 2] - .228))
    H.put({"": COAT, "snout": PINK}, shade={"": .50, "snout": .40}, angle=16, grad=("z", -.07, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.325, .158, .078, .036), (0, -.400, .142, .060, .026), (0, -.455, .136, .040, .020)], "Jaw", .012, 4)
    J.skin(140, cell=.0070)
    J.put("slate", shade=.44, angle=16, grad=("z", -.04, .04))
    block(b, [(.074, -.350, .178), (.054, -.440, .180), (.030, -.505, .195), (0, -.34, .175), (0, -.51, .193)], "black", "Head", shade=.26, under=(0, 0, -1), ao=.3)
    block(b, [(.064, -.355, .160), (.044, -.440, .150), (0, -.35, .16), (0, -.46, .148)], "cloth_crimson", "Jaw", shade=.26, under=(0, 0, 1), ao=.3, name="mouth")
    for y, x, L in ((-.488, .020, .036), (-.455, .036, .030), (-.420, .048, .030), (-.385, .058, .026)):  # a zigzag of teeth, like a trap
        fang(b, x, y, .186, L, .0095, "Head", sink=.010)
    for y, x, z in ((-.440, .026, .146), (-.410, .040, .148), (-.378, .052, .154)):
        fang(b, x, y, z, .028, .0085, "Jaw", up=True, sink=.008)
    # the star of the nose
    o = V((0, -.552, .230))
    for i in range(10):
        q = TAU * (i + .5) / 10
        d = V((C(q), -.45, S(q))).normalized()
        b.add(sweep([o, o + d * .030, o + d * .056], [(.0125, .0125), (.0110, .0110), (.004, .004)], n=5), PINK if i % 2 else "flesh", "Head", shade=.50, angle=40, name="mouth")
    b.add(ball(.024, .018, .022, 7, 4).move(0, -.562, .230), "flesh", "Head", shade=.50, angle=50, name="mouth")
    p, _ = H.hit((.24, -.60, .272), (-.60, .60, 0))
    n = V((.70, -.70, .14)).normalized()
    eye(b, p - n * .002, n, .044, .036, 18, "e_gold", "black", round_=.26)
    for s in (1, -1):
        block(b, [(.016, -.432, .300), (.040, -.420, .298), (.078, -.385, .312), (.088, -.355, .326), (.022, -.415, .318), (.060, -.372, .334), (.04, -.37, .31)], DARK, "Head", side=s, shade=.50)  # an angry brow
        for z, L in ((.215, .12), (.200, .10)):
            b.add(sweep([V((s * .050, -.465, z)), V((s * .105, -.470, z + .012)), V((s * (.05 + L), -.440, z + .004))], [(.0035, .0035), (.003, .003), (.0008, .0008)], n=4), DARK, "Head", shade=.5, angle=40, name="tail")
    # the hat
    c = V((0, -.315, .345))
    b.add(rock(7, .130, .125, .062, n=16, bevel=.008, jitter=.10).move(*c), EARTH, "Head", shade=.44, angle=20, name="rock")
    turf(b, None, tuple(c + V((0, .005, .040))), (.112, .108, .050), "Head", "grass", 9, 4)
    for x, y, L, d in ((-.05, .02, .10, (-.3, .3, 1)), (-.03, .05, .13, (-.1, .4, 1)), (-.07, -.02, .08, (-.5, .1, 1)), (.0, .06, .10, (.15, .5, 1)), (-.02, -.05, .07, (-.1, -.3, 1))):
        o, d = c + V((x, y, .066)), V(d).normalized()
        b.add(sweep([o, o + d * L * .6, o + d * L + V((d.x * .02, .02, -.006))], [(.013, .005), (.011, .004), (.001, .001)], n=4, up=(0, -1, 0)), "leaf", "Head", shade=.50, angle=20, name="tree")
    o = c + V((.045, .0, .062))  # the toadstool
    b.add(sweep([o, o + V((.004, .004, .055))], [(.014, .014), (.012, .012)], n=6), "cloth_cream", "Head", shade=.55, angle=34, name="tree")
    g = hull([o + V((.004, .004, .048)) + V((.044 * C(q), .044 * S(q), 0)) for q in (TAU * i / 8 for i in range(8))] + [o + V((.004, .004, .076)) + V((.028 * C(q), .028 * S(q), 0)) for q in (TAU * i / 8 for i in range(8))] + [o + V((.004, .004, .088))])
    b.add(g, "cloth_red", "Head", shade=.46, angle=24, name="tree")
    for q, r, z in ((.3, .034, .066), (1.9, .036, .064), (3.4, .034, .066), (4.9, .036, .064), (0, .0, .088)):
        b.add(ball(.0085, .0085, .006, 5, 3).move(*(o + V((.004 + r * C(q), .004 + r * S(q), z)))), "cloth_white", "Head", shade=.6, angle=40, name="tree")
