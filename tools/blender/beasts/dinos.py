"""Dinosaurs. On two legs: domehead, glass_raptor."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, sweep, hull, kit, block, band, eye, fang, claw, plate, shell, paint, grow, leg, toes, drop, Geo


def runner(name, k=1.0, neck=((0, -.27, .86, .115, .150), (0, -.40, .97, .090, .110), (0, -.48, 1.03, .080, .092)), foot=.030, arm=1.0, thigh=1.0, deep=1.0):
    """Body of a two-legged runner, tail out behind, head apart. k = how heavy the trunk is."""
    F = Flesh(name)
    F.mass([(0, 1.12, .90, .020, .022), (0, .95, .845, .036, .040), (0, .74, .795, .060, .066), (0, .52, .770, .088 * k, .100 * k), (0, .30, .775, .124 * k, .145 * k), (0, .08, .770, .150 * k, .180 * k), (0, -.12, .765, .148 * k, .188 * k * deep), (0, -.28, .800, .130 * k, .172 * k * deep)],
           ["Tail2", "Tail2", {"Tail1": .5, "Tail2": .5}, "Tail1", {"Tail1": .4, "Hips": .6}, "Hips", {"Spine": .5, "Chest": .5}, "Chest"], .07, 5)
    F.mass(neck, ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.085, .11, .74, .090 * thigh, .150 * thigh), (.165, .015, .575, .092 * thigh, .145 * thigh), (.180, -.075, .435, .058, .078)],
        [(.180, -.070, .435, .058, .074), (.184, .085, .300, .047, .058), (.186, .165, .205, .035, .040)], [(.186, .165, .205, .037, .042), (.188, .095, .100, .039, .043), (.190, .050, .060, .054, .046)]))
    if arm:
        leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.090, -.285, .745, .048, .060), (.140, -.300, .650, .038 * arm, .048 * arm), (.150, -.265, .590, .030 * arm, .036 * arm)],
            [(.150, -.268, .590, .030 * arm, .036 * arm), (.156, -.340, .560, .028 * arm, .032 * arm), (.158, -.405, .545, .022 * arm, .024 * arm)], [(.158, -.405, .545, .024 * arm, .025 * arm), (.160, -.425, .540, .030 * arm, .026 * arm), (.160, -.440, .535, .030 * arm, .024 * arm)]), melt=(.03, .015))
    tips = [(t, d, "LeftFoot") for t, d in toes(F, .190, .050, .048, "LeftFoot", foot, .165, angles=(-26, 0, 26))]
    return F, tips


def hands(b, arm=1.0, L=.060, color="coal"):
    for x, z in ((-.020, .012), (.004, .0), (.026, .010)):
        p = V((.160 + x * arm, -.452, .532 + z * .5))
        b.add(sweep([p + V((0, .02, 0)), p + V((x * .3, -L * .55, -.004)), p + V((x * .4, -L * .95, -L * .55))], [(.0115 * arm, .012 * arm), (.0095 * arm, .010 * arm), (.001, .001)], n=5), color, "LeftHand", mirror=True, shade=.5, angle=16, name="claw")


def domehead(true=False):
    """The one idea: the skull is a battering ram, a huge cracked dome of bone in a ring of horn studs."""
    SKIN, PALE, DARK, HORN = "pine", "sand", "pine_dark", "terracotta"
    F, tips = runner("domehead", 1.12, neck=((0, -.27, .87, .135, .165), (0, -.39, .97, .125, .140), (0, -.48, 1.02, .120, .128)), foot=.034, arm=1.10, thigh=1.10)
    F.skin(1350, cell=.0105, dense=lambda P: np.where(P[:, 2] < .11, .7, np.where((P[:, 1] < -.33) & (P[:, 2] < .66), .7, 0)))
    F.zone("pale", lambda P: np.where(P[:, 1] < .62, np.interp(P[:, 1], [-.50, -.36, -.12, .30, .62], [.965, .80, .660, .690, .745]) - P[:, 2] - 1.1 * np.maximum(0, np.abs(P[:, 0]) - .085), -1) - np.where((P[:, 2] < .60) & (P[:, 1] > -.25), 9 * np.maximum(0, np.abs(P[:, 0]) - .165), 0))  # the leg is pale only on the inside
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, np.where(P[:, 1] > -.25, .25 - P[:, 2] + .025 * np.sin(P[:, 1] * 60 + P[:, 0] * 50), .585 - P[:, 2] - .4 * (P[:, 1] + .33)), -1))
    F.put({"": SKIN, "pale": PALE, "sock": DARK}, shade={"": .40, "pale": .42, "sock": .42}, angle=14, grad=("z", -.10, .08))
    b = F.b
    # bands across the back: broad at the spine, pointed at the flank, shorter towards the tail
    for y, L, w in ((-.22, .25, .100), (-.06, .31, .120), (.11, .29, .120), (.27, .23, .105), (.42, .17, .086), (.55, .12, .068), (.67, .07, .044), (.78, .055, .036)):
        for s in (1, -1):
            pts = []

            def fn(u, v, y=y, L=L, w=w, s=s):
                a = u * L / .16 * .62
                o = V((s * S(a), 0, C(a)))
                q = V((0, y + (v - .5) * w * (1 - u) ** .7 + .06 * u, .78 if y < .5 else .80))
                p, n = F.hit(q + o * .6, -o)
                return p + n * .005
            b.add(kit.patch(fn, 3, 1, .003, 0, out=(0, 0, 1), back=False), DARK, F.weight(fn(.4, .5)), shade=.40, angle=30, name="mark")
    # horn studs along the spine
    for y, k in ((-.30, .85), (-.14, 1.0), (.03, 1.0), (.19, .95), (.35, .85), (.485, .75), (.61, .65), (.725, .55), (.83, .46), (.92, .38)):
        p, n = F.hit((0, y, 2), (0, 0, -1))
        e = V((0, .55, .85)).normalized()
        b.add(drop(hull([p + V((x * k, q * k, -.012)) for x, q in ((.034, 0), (-.034, 0), (0, .050), (0, -.050), (.022, .035), (-.022, .035), (.022, -.035), (-.022, -.035))] + [p + e * .055 * k + V((.010 * k, 0, 0)), p + e * .055 * k - V((.010 * k, 0, 0)), p + e * .066 * k + V((0, .01, 0))]), (0, 0, 1), -.7), HORN, F.weight(p), shade=.48, angle=14, name="horn")
    b.add(sweep([(0, 1.06, .878), (0, 1.13, .905), (0, 1.25, .960)], [.028, .021, .002], n=8, dome=0), SKIN, "Tail2", shade=.42, angle=30, name="tip")
    dome_head(b, SKIN, PALE, DARK, HORN)
    for t, d, B in tips:
        claw(b, t + d * .016, d, .050, .021, "horn", B)
    hands(b, .95, .055, "horn")
    grow(b, ("Head", "Jaw"), (0, -.48, 1.02), 1.12)
    harness(F, (0, -.375, .930), (0, -.75, .60), .042)
    for s in (1, -1):
        for i, y in enumerate((-.075, .0, .075)):
            paint(F, (y + .03, .675 - .02 * abs(i - 1)), (y - .035, .545 + .02 * abs(i - 1)), .034, "cloth_teal", bow=.010, side=s)
    even(b, .07)
    return b


def harness(F, c, ax, w, teeth=((0, .085), (.060, .062), (-.060, .062)), color="leather_dark"):
    """The collar of everybody who runs with a Beastcaller: a strap and three teeth."""
    b = F.b
    band(F, c, ax, -180, 180, w, .024, color, n=12, thick=.016, shade=.45, bone=F.weight(F.hit(V(c) + V((.6, 0, 0)), (-1, 0, 0))[0]), name="strap", far=.5)
    ax = V(ax).normalized()
    dn = ax.cross(V((1, 0, 0))).normalized()
    dn = -dn if dn.z > 0 else dn
    for x, L in teeth:
        p, n = F.hit(V(c) + V((x, 0, 0)) + dn * .6, -dn)
        q = p + n * .020
        b.add(sweep([q + V((0, 0, .02)), q + V((x * .2, -.010, -L * .5)), q + V((x * .3, .006, -L))], [(.0145, .0125), (.0125, .0115), (.001, .001)], n=5), "bone", F.weight(p), shade=.6, angle=16, name="strap")


def dome_head(b, SKIN, PALE, DARK, HORN):
    H = Flesh("head", b)
    H.mass([(0, -.46, 1.02, .115, .115), (0, -.56, 1.040, .150, .130), (0, -.67, 1.015, .140, .112), (0, -.78, .985, .098, .082), (0, -.87, .970, .068, .064), (0, -.92, .965, .050, .050)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .025, 4)
    H.mass([(0, -.475, 1.120, .120, .085), (0, -.58, 1.150, .158, .108), (0, -.70, 1.115, .145, .092), (0, -.765, 1.075, .110, .060)], "Head", .035)
    H.mass([(.075, -.640, 1.205, .055, .045), (.070, -.555, 1.215, .055, .045)], "Head", .03)  # two worn humps
    H.mass([(.085, -.800, 1.075, .036, .026), (.140, -.700, 1.100, .036, .030), (.150, -.600, 1.110, .034, .030)], "Head", .02)  # brow that carries the dome
    H.mass([(.095, -.60, .985, .055, .062), (.085, -.70, .965, .040, .048)], "Head", .03)
    H.carve([(.135, -.735, 1.030, .036, .034)], .018)
    H.skin(620, cell=.0085)
    H.zone("dome", lambda P: P[:, 2] - np.interp(P[:, 1], [-.84, -.76, -.62, -.42], [1.096, 1.112, 1.135, 1.150]))
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.95, -.80, -.70, -.50], [.955, .960, .955, .92]) - P[:, 2], only="")
    H.put({"": SKIN, "dome": "horn", "mask": PALE}, shade={"": .42, "dome": .62, "mask": .44}, angle=15, grad=("z", -.10, .08))
    # studs round the dome, large at the back
    for a, k in ((0, 1.5), (34, 1.65), (68, 1.55), (100, 1.2), (128, .95)):
        for s in ((1,) if a == 0 else (1, -1)):
            q = math.radians(a) * s
            o = V((S(q), C(q), 0))
            p, n = H.hit(V((0, -.620, 1.118 if a > 60 else 1.135)) + o * .5, -o)
            e = (o + V((0, .15, .42))).normalized()
            t = e.cross(V((0, 0, 1))).normalized()
            u = t.cross(e)
            b.add(sweep([p - e * .016, p + e * .030 * k, p + e * .070 * k + u * .012 * k], [(.026 * k, .024 * k), (.020 * k, .019 * k), (.003, .003)], n=5), HORN, "Head", shade=.50, angle=16, name="horn")
    # cracks from many blows
    for pts, w in ((((-.058, -.790), (-.022, -.742), (-.034, -.690), (.016, -.628), (.008, -.560)), .026), (((-.034, -.690), (-.080, -.655)), .014), (((.016, -.628), (.050, -.612), (.062, -.575)), .015)):
        top = [H.hit((x, y, 2), (0, 0, -1)) for x, y in pts]
        n = len(top)

        def fn(u, v, top=top, n=n, w=w):
            i = min(n - 2, int(u * (n - 1) + 1e-6))
            f = u * (n - 1) - i
            p, m = top[i][0].lerp(top[i + 1][0], f), top[i][1].lerp(top[i + 1][1], f)
            d = (top[i + 1][0] - top[i][0]).normalized()
            return p + m * .004 + d.cross(m).normalized() * (v - .5) * w * (1 - .85 * abs(2 * u - .7))
        b.add(kit.patch(fn, n - 1, 1, .002, 0, out=(0, -.2, 1), back=False), "leather_dark", "Head", shade=.40, angle=40, name="mark")
    beak(b, H, "horn")
    J = Flesh("jaw", b)
    J.mass([(0, -.60, .925, .098, .045), (0, -.72, .900, .078, .038), (0, -.84, .885, .054, .030), (0, -.885, .885, .042, .026)], "Jaw", .02, 4)
    J.skin(200, cell=.0085)
    J.put(PALE, shade=.38, angle=15, grad=("z", -.06, .05))
    block(b, [(.060, -.845, .914), (.058, -.862, .856), (.042, -.930, .912), (0, -.955, .914), (0, -.948, .868), (0, -.845, .832), (.034, -.925, .868)], "horn", "Jaw", shade=.46)
    block(b, [(.070, -.64, .945), (.050, -.80, .932), (.030, -.89, .930), (0, -.64, .93), (0, -.90, .935)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    p, _ = H.hit((.32, -.92, 1.030), (-.55, .55, 0))
    n = V((.72, -.68, .10)).normalized()
    eye(b, p + n * .004, n, .072, .054, 12, "e_gold", "black")
    for s in (1, -1):  # heavy lid
        block(b, [(.066, -.775, 1.052), (.108, -.745, 1.062), (.146, -.685, 1.082), (.070, -.755, 1.082), (.110, -.705, 1.102), (.130, -.660, 1.095), (.09, -.69, 1.07)], DARK, "Head", side=s, shade=.46)


def beak(b, H, color):
    block(b, [(.074, -.880, 1.004), (.076, -.876, .940), (.044, -.940, 1.012), (.040, -.950, .930), (0, -.985, .990), (0, -.995, .925), (0, -.900, 1.045), (0, -.955, 1.030), (0, -.99, .905)], color, "Head", shade=.54)


def glass_raptor(true=False):
    """The one idea: its feathers are shards of glass. They catch the light a moment before it strikes."""
    SKIN, PALE, DARK, GLASS, EDGE = "cloth_navy", "slate", "cloth_black", "crystal_blue", "e_cyan"
    F, tips = runner("glass_raptor", .88, neck=((0, -.27, .85, .105, .135), (0, -.385, .98, .074, .092), (0, -.455, 1.065, .066, .076)), foot=.027, arm=1.05, thigh=1.0)
    F.skin(1250, cell=.0095, dense=lambda P: np.where(P[:, 2] < .11, .7, np.where((P[:, 1] < -.33) & (P[:, 2] < .66), .7, 0)))
    F.zone("pale", lambda P: np.where(P[:, 1] < .62, np.interp(P[:, 1], [-.50, -.36, -.12, .30, .62], [1.01, .80, .665, .700, .750]) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .060), -1))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, np.where(P[:, 1] > -.25, .27 - P[:, 2] + .025 * np.sin(P[:, 1] * 60 + P[:, 0] * 50), .580 - P[:, 2] - .4 * (P[:, 1] + .33)), -1))
    F.put({"": SKIN, "pale": PALE, "sock": DARK}, shade={"": .46, "pale": .46, "sock": .42}, angle=14, grad=("z", -.10, .08))
    b = F.b

    def shard(p, d, n, L, W, w, col=GLASS, mirror=False, edge=True, T=.012):
        """A splinter: flat, keeled, one long side lit."""
        p, d = V(p), V(d).normalized()
        n = (V(n) - d * V(n).dot(d)).normalized()
        x = n.cross(d)
        a, m1, m2, e = p - d * .02, p + d * L * .55 + x * W * .5, p + d * L * .42 - x * W * .5, p + d * L
        b.add(hull([a + x * W * .22, a - x * W * .22, m1, m2, e, p + d * L * .45 + n * T, p + d * L * .45 - n * T, a + n * T * .8, a - n * T * .8]), col, w, mirror=mirror, shade=.52, angle=10, name="feather")
        r = p + d * L * .20
        b.add(hull([a + x * W * .24, a - x * W * .24, r + x * W * .30, r - x * W * .30, r + n * T * .85, r - n * T * .85, a + n * T, a - n * T]), "cloth_navy", w, mirror=mirror, shade=.25, angle=10, name="feather")  # dark quill
        if edge:
            b.add(hull([m1 + x * .002, e + d * .004, m1 - x * W * .13, e - d * L * .16 - x * W * .02, m1 + n * T * .7, m1 - n * T * .7]), EDGE, w, mirror=mirror, shade=.5, angle=10, ao=0, occlude=False, name="feather")
    # crest down the neck and back
    for y, z, L, W in ((-.44, 1.4, .17, .075), (-.385, 1.4, .20, .085), (-.315, 1.4, .20, .085), (-.225, 1.4, .17, .080), (-.13, 1.4, .13, .070), (-.03, 1.4, .10, .060), (.07, 1.4, .08, .050)):
        p, n = F.hit((0, y, z), (0, -.15, -1))
        shard(p, n * .75 + V((0, .85, 0)), (1, 0, 0), L, W, F.weight(p), edge=L > .12)
    # small splinters on both sides of the spine, for the view from behind
    for y, x, L in ((.02, .050, .12), (.15, .045, .115), (.28, .040, .105), (.41, .034, .095), (.53, .028, .085)):
        p, n = F.hit((x, y, 1.4), (0, 0, -1))
        shard(p - n * .003, (.35, .9, .16), n, L, .045, F.weight(p), mirror=True, edge=False)
    # wing arms
    for t, L, B in ((.10, .20, "LeftUpperArm"), (.55, .25, "LeftUpperArm"), (1.0, .29, "LeftLowerArm"), (1.45, .29, "LeftLowerArm"), (1.9, .25, "LeftLowerArm")):
        a = [V((.115, -.285, .735)), V((.150, -.265, .605)), V((.160, -.400, .560))]
        p = a[0].lerp(a[1], t) if t <= 1 else a[1].lerp(a[2], t - 1)
        shard(p + V((.018, 0, 0)), (.30, .95 - .25 * t, -.10 - .28 * t), (1, 0, .2), L, .085, B, mirror=True)
    # tail fan
    for i, (y, L) in enumerate(((.80, .20), (.90, .25), (1.0, .29), (1.08, .30))):
        z = float(np.interp(y, [.74, .95, 1.12], [.795, .845, .90]))
        shard((.018, y, z + .008), (.62 - .10 * i, .85, (.52, .02, .46, .12)[i]), (0, 0, 1), L, .095, "Tail2", mirror=True)
    shard((0, 1.10, .90), (0, 1, .25), (0, 0, 1), .26, .09, "Tail2")
    # thigh splinters
    for y, z, L in ((.075, .66, .13), (.10, .58, .12), (.065, .50, .10)):
        p, n = F.hit((.9, y, z), (-1, 0, 0))
        shard(p - n * .004, (.12, .75, -.62), (1, 0, 0), L, .060, "LeftUpperLeg", mirror=True, edge=False)
    raptor_head(b, SKIN, PALE, DARK, shard)
    for i, (t, d, B) in enumerate(tips):
        if i == 0:  # the raised sickle on the inner toe
            q = t + V((0, .022, .004))
            path = [q, q + V((-.002, -.026, .034)), q + V((-.003, -.062, .040)), q + V((-.004, -.090, .012)), q + V((-.004, -.092, -.010))]
            b.add(sweep(path[:2], [(.018, .019), (.0155, .017)], n=6), "coal", B, mirror=True, shade=.4, angle=20, name="claw")
            b.add(sweep(path[1:], [(.0145, .016), (.0125, .014), (.006, .007), (.001, .001)], n=6, sub=1), EDGE, B, mirror=True, shade=.5, angle=16, ao=0, name="claw")
        else:
            claw(b, t + d * .012, d, .042, .0165, "coal", B)
    hands(b, 1.05, .066)
    grow(b, ("Head", "Jaw"), (0, -.455, 1.065), 1.18)
    harness(F, (0, -.350, .945), (0, -.70, .72), .034, teeth=((0, .075), (.045, .055), (-.045, .055)))
    even(b, .045)
    return b


def raptor_head(b, SKIN, PALE, DARK, shard):
    H = Flesh("head", b)
    H.mass([(0, -.44, 1.065, .068, .072), (0, -.525, 1.095, .092, .084), (0, -.615, 1.085, .086, .074), (0, -.72, 1.055, .060, .056), (0, -.83, 1.040, .048, .045), (0, -.90, 1.035, .038, .036)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.062, -.55, 1.045, .040, .044), (.062, -.65, 1.030, .026, .030)], "Head", .025)
    H.mass([(.028, -.850, 1.070, .018, .016), (.040, -.70, 1.110, .022, .018), (.066, -.60, 1.150, .024, .020)], "Head", .02)
    H.carve([(.086, -.660, 1.092, .024, .024)], .014)
    H.skin(480, cell=.0068)
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.95, -.80, -.66, -.45], [1.020, 1.018, 1.020, .99]) - P[:, 2])
    H.put({"": SKIN, "mask": PALE}, shade={"": .48, "mask": .46}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.56, .985, .056, .032), (0, -.70, .945, .042, .025), (0, -.83, .915, .030, .020), (0, -.875, .908, .024, .017)], "Jaw", .016, 4)
    J.skin(170, cell=.0068)
    J.put(PALE, shade=.40, angle=15, grad=("z", -.05, .04))
    block(b, [(.046, -.60, 1.005), (.034, -.78, 1.000), (.022, -.88, 1.002), (0, -.60, .99), (0, -.89, 1.006)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    b.add(kit.patch(lambda u, v: V(((u - .5) * .040 * (1 - .5 * v * v), -.62 - .20 * v, .984 - .050 * v)), 1, 3, .010, 0, out=(0, -.3, 1)), "petal_violet", "Jaw", shade=.42, angle=20, ao=.3, name="mouth")
    for y, x, L in ((-.870, .024, .034), (-.820, .032, .026), (-.770, .037, .030), (-.715, .041, .024)):
        fang(b, x, y, 1.006, L, .0085, "Head", sink=.008)
    for y, x, z in ((-.850, .021, .926), (-.795, .027, .940), (-.740, .032, .955)):
        fang(b, x, y, z, .024, .0075, "Jaw", up=True, sink=.006)
    p, _ = H.hit((.28, -.85, 1.092), (-.55, .55, 0))
    n = V((.74, -.66, .10)).normalized()
    eye(b, p + n * .003, n, .060, .040, 14, "e_cyan", "black")
    for s in (1, -1):
        block(b, [(.026, -.700, 1.108), (.056, -.685, 1.104), (.092, -.640, 1.122), (.104, -.580, 1.142), (.032, -.680, 1.132), (.075, -.620, 1.160), (.094, -.555, 1.165), (.05, -.60, 1.13)], DARK, "Head", side=s, shade=.48)
        block(b, [(.014, -.878, 1.062), (.026, -.872, 1.054), (.022, -.852, 1.066), (.016, -.858, 1.072)], "black", "Head", side=s, shade=.2, ao=0)
    # crown of splinters
    for x, y, z, d, L, W in ((.030, -.545, 1.165, (.18, .85, .62), .20, .060), (.066, -.525, 1.140, (.48, .85, .40), .17, .054), (.078, -.505, 1.095, (.62, .85, .05), .13, .046)):
        shard((x, y, z), d, (1, 0, .3) if x < .05 else (.4, 0, 1), L, W, "Head", mirror=True)
