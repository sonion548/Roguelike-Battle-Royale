"""The style target of all beasts: the Ember Drake, a living furnace. Same language as the heroes: chunky, hard facets, layered plates, few bright accents."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, TAU, lerp, sweep, hull, ball, kit, grow, block, plate, shell, band, vent, spine, eye, fang, claw, bat_wing, drop, Geo

RED, TOP, DARK, HOT, GOLD, BONE = "cloth_crimson", "cloth_red", "coal", "e_fire", "gold", "bone"


def ember_drake(true=False):
    F = Flesh("ember_drake")
    # ---- one skin: deep chest, thick neck, legs that bend
    F.mass([(0, 1.33, .640, .030, .032), (0, 1.24, .565, .044, .047), (0, 1.13, .500, .060, .065), (0, 1.00, .455, .078, .085), (0, .86, .460, .099, .108), (0, .70, .515, .126, .138), (0, .47, .63, .172, .188), (0, .24, .685, .148, .160), (0, .03, .695, .172, .190), (0, -.22, .74, .240, .275), (0, -.41, .82, .205, .235)],
           ["Tail2", "Tail2", "Tail2", {"Tail1": .3, "Tail2": .7}, {"Tail1": .7, "Tail2": .3}, "Tail1", "Hips", {"Hips": .5, "Spine": .5}, {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .08, 5)
    F.mass([(0, -.30, .85, .218, .240), (0, -.43, .94, .192, .215), (0, -.53, 1.05, .168, .186), (0, -.60, 1.16, .150, .164), (0, -.645, 1.25, .142, .150)], ["Chest", {"Chest": .5, "Neck": .5}, "Neck", {"Neck": .2, "Neck2": .8}, {"Neck2": .6, "Head": .4}], .12, 5)
    F.mass([(.085, -.14, .89, .135, .145), (.175, -.105, .955, .138, .145), (.275, -.055, 1.055, .096, .100)], ["Chest", {"Chest": .6, "LeftWing1": .4}, "LeftWing1"], .06)
    F.mass([(.150, -.275, .85, .135, .190), (.243, -.262, .67, .138, .190), (.270, -.072, .500, .088, .112)], [{"Chest": .5, "LeftUpperArm": .5}, "LeftUpperArm", {"LeftUpperArm": .5, "LeftLowerArm": .5}], .06)
    F.mass([(.270, -.058, .495, .086, .106), (.274, -.165, .375, .100, .116), (.268, -.306, .185, .047, .054)], ["LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .5, "LeftHand": .5}], .03)
    F.mass([(.268, -.312, .175, .052, .060), (.272, -.348, .092, .096, .078)], "LeftHand", .03)
    F.mass([(.130, .43, .68, .120, .195), (.212, .345, .545, .126, .198), (.222, .240, .41, .081, .106)], [{"Hips": .6, "LeftUpperLeg": .4}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .06)
    F.mass([(.222, .252, .41, .078, .101), (.226, .40, .29, .064, .073), (.228, .475, .220, .050, .057)], ["LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .03)
    F.mass([(.228, .475, .220, .052, .059), (.230, .425, .122, .058, .064), (.232, .380, .084, .086, .070)], "LeftFoot", .03)
    toes = []
    for X, y0, B, k in ((.272, -.345, "LeftHand", 1.37), (.232, .380, "LeftFoot", 1.05)):
        for a in (-26, 0, 28):
            d = V((S(math.radians(a)), -C(math.radians(a)), 0))
            r = V((X, y0, .056 * k)) + d * .035
            t = V((X, y0, .034 * k)) + d * (.185 if a == 0 else .172) * (k + .14) / 1.14 * (.97 if k > 1.2 else 1.05)
            F.mass([(*r, .040 * k, .046 * k), (*(r.lerp(t, .55) + V((0, 0, .010))), .035 * k, .040 * k), (*t, .031 * k, .032 * k)], B, .006)
            toes.append((t, d, B, k))
    paw = lambda P: np.where((P[:, 2] < .13) & (P[:, 1] < .5), .80, np.where(P[:, 1] > .8, .2, 0))  # noqa: E731
    F.skin(1500, cell=.0125, dense=paw)
    # three values: dark over the back, crimson on the flank, light under chest, belly and tail
    ys = [-.70, -.55, -.40, -.20, .02, .24, .46, .70, .95, 1.15, 1.35]
    F.zone("back", lambda P: P[:, 2] - np.interp(P[:, 1], ys, [1.27, 1.12, 1.00, .915, .800, .765, .745, .580, .492, .545, .66]) - .10 * np.abs(P[:, 0]) - .012 * np.sin(P[:, 1] * 38))
    F.zone("belly", lambda P: np.minimum(np.interp(P[:, 1], ys, [1.10, .96, .72, .565, .575, .580, .505, .445, .412, .465, .61]) - P[:, 2], np.where(P[:, 1] > .40, .16, .150) - np.abs(P[:, 0])))
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .11) & (P[:, 1] < .6), .25 - P[:, 2] + .03 * np.sin(P[:, 1] * 55 + P[:, 0] * 40), -1))
    F.zone("blade", lambda P: np.minimum((np.abs(P[:, 0]) - .205) + .75 * (P[:, 2] - 1.00), P[:, 2] - .90))
    F.put({"": RED, "back": RED, "blade": DARK, "belly": TOP, "sock": DARK}, shade={"": .37, "back": .06, "blade": .46, "belly": .52, "sock": .36}, angle=13, grad=("z", -.10, .08))
    b = F.b

    # ---- the furnace: fire between the scutes of throat and chest, and three vents on each flank
    path = [(0, -.675, 1.150), (0, -.625, 1.085), (0, -.565, 1.015), (0, -.500, .940), (0, -.425, .860), (0, -.345, .775)]
    for i, (p, q) in enumerate(zip(path, path[1:])):
        ax, c, w = V(p) - V(q), V(p).lerp(V(q), .5), (30, 33, 36, 39, 33)[i]
        gap = (.012, .016, .020, .024, .026)[i]
        band(F, c, ax, 180 - w * .93, 180 + w * .93, ax.length * 1.05, .011, HOT, n=5, thick=.004, shade=.40, name="glow")
        band(F, c, ax, 180 - w, 180 + w, ax.length - gap, (.036, .024), "sand" if i % 2 == 0 else "bone", n=5, thick=.022, shade=.34, name="scute", taper=.25)
    # ---- plates: big on neck and shoulder, middle on the back, small to nothing on the tail; the flanks stay bare
    # one centred row from the skull (the first spike is in head()) to the tip of the tail: a black plate and a spike each, largest over the shoulders, then ever smaller
    row = (-.545, -.440, -.320, -.180, -.030, .125, .280, .430, .575, .715, .850, .975, 1.090, 1.195)
    for i, y in enumerate(row):
        k = (.90, 1.12, 1.36, 1.50, 1.36, 1.22, 1.08, .95, .83, .72, .62, .52, .43, .35)[i]
        p, nn = F.hit((0, y, 1.5 if y < -.4 else 1.3), (0, 0, -1))
        d = V((0, 1, 0)) - nn * nn.y
        plate(b, p - d.normalized() * .045 * k, nn, (0, 1, -.1 if y > -.2 else -1), .150 * k, .165 * k, .030 * k, DARK, F.weight(p), HOT if y < .2 else None, .46, .04)
        e = (nn + V((0, .75, 0))).normalized()
        t = e.cross(V((1, 0, 0))).normalized()
        L, w, th, W = .175 * k, .058 * k, .028 * k, F.weight(p)
        o = p + nn * .012 * k
        m = o + e * L * .42
        b.add(drop(hull([o + t * w, o - t * w, o + V((th, 0, 0)), o - V((th, 0, 0)), m + t * w * .56, m - t * w * .56, m + V((th * .62, 0, 0)), m - V((th * .62, 0, 0))]), e, -.9), DARK, W, shade=.5, angle=12, name="crest")
        b.add(drop(hull([m + t * w * .56, m - t * w * .56, m + V((th * .62, 0, 0)), m - V((th * .62, 0, 0)), o + e * L + V((0, L * .12, 0))]), e, -.9), HOT, W, shade=.45, angle=12, name="crest")
    for s in (1, -1):
        L = "Left" if s > 0 else "Right"
        for a, z, w, sh in (((.045, .790), (.075, .600), .120, .40), ((.135, .785), (.165, .615), .120, .40), ((.500, .690), (.610, .560), .130, .40)):
            shell(F, a, z, w, .016, TOP, F.weight(F.hit((s * .9, *a), (-s, 0, 0))[0]), DARK, side=s, shade=sh, drop_=True)
        # pauldron: three plates, each over a third of the next; the joint between chest and arm runs through them
        shell(F, (-.245, .655), (-.140, .445), .180, .030, DARK, L + "UpperArm", None, side=s, shade=.46, drop_=True)
        shell(F, (-.275, .800), (-.205, .555), .240, .044, RED, {"Chest": .45, L + "UpperArm": .55}, DARK, side=s, shade=.50, drop_=True)
        shell(F, (-.300, .960), (-.250, .665), .290, .056, RED, {"Chest": .8, L + "UpperArm": .2}, BONE, side=s, shade=.54, rim=.84, drop_=True)
        shell(F, (.335, .630), (.250, .420), .175, .030, DARK, L + "UpperLeg", None, side=s, shade=.46, drop_=True)
        shell(F, (.400, .785), (.315, .515), .250, .046, RED, {"Hips": .4, L + "UpperLeg": .6}, DARK, side=s, shade=.52, drop_=True)
        shell(F, (-.150, .430), (-.250, .285), .115, .024, DARK, L + "LowerArm", side=s, shade=.44)
    # ---- the tail ends in three swept blades round a dark core
    b.add(hull([(0, 1.235, .515), (.046, 1.25, .575), (-.046, 1.25, .575), (0, 1.24, .620), (.050, 1.335, .650), (-.050, 1.335, .650), (0, 1.35, .600), (0, 1.32, .700), (.020, 1.385, .690), (-.020, 1.385, .690)]), DARK, "Tail2", shade=.5, angle=12, name="crest")
    for d, L, w in (((0, .80, .60), .305, .058), ((.72, .66, .20), .185, .045), ((-.72, .66, .20), .185, .045)):
        o, d = V((d[0] * .02, 1.345, .655)), V(d).normalized()
        t = V((0, -d.z, d.y)).normalized() if abs(d.x) < .1 else d.cross(V((0, -.2, 1))).normalized()
        q = d.cross(t).normalized()
        b.add(hull([o - d * .02 + t * w * .6, o - d * .02 - t * w * .6, o + d * L * .38 + t * w, o + d * L * .38 - t * w, o + d * L * .3 + q * .024, o + d * L * .3 - q * .024, o + d * L + V((0, 0, L * .12))]), HOT, "Tail2", shade=.45, angle=12, name="crest")

    head(b, true)
    for t, d, B, k in toes:
        claw(b, t + d * .024 * k, d, .078 * k, .0235 * k, BONE, B)
    grow(b, ("Head", "Jaw"), (0, -.62, 1.22), 1.20 * 1.12)
    root, n = F.hit((.9, .335, .765), (-1, 0, 0))
    bat_wing(F, (.19, -.12, .965), root - n * .015, .94, "cloth_crimson", "cloth_red", DARK, BONE, GOLD)
    return b


def head(b, true):
    H = Flesh("head", b)
    H.mass([(0, -.585, 1.235, .118, .118), (0, -.68, 1.285, .158, .135), (0, -.79, 1.295, .160, .122), (0, -.90, 1.275, .122, .096), (0, -1.02, 1.255, .104, .076), (0, -1.09, 1.248, .092, .064)], [{"Neck2": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .03, 4)
    H.mass([(.105, -.66, 1.215, .070, .075), (.128, -.755, 1.225, .056, .062), (.108, -.86, 1.215, .034, .036)], "Head", .04)  # cheek bone
    H.mass([(.054, -1.075, 1.296, .036, .032), (.050, -.98, 1.320, .024, .020)], "Head", .03)  # nostril
    H.mass([(.100, -.86, 1.195, .022, .020), (.092, -.98, 1.182, .021, .020), (.070, -1.095, 1.186, .023, .022), (.0, -1.130, 1.194, .026, .024)], "Head", .018)  # lip
    H.carve([(.150, -.888, 1.322, .040, .040)], .02)
    H.carve([(.066, -1.125, 1.305, .013, .012), (.060, -1.085, 1.325, .006, .006)], .008)
    H.skin(680, cell=.0095, dense=lambda P: np.where(P[:, 1] < -.8, .4, 0))
    H.zone("top", lambda P: P[:, 2] - np.interp(P[:, 1], [-1.13, -1.0, -.85, -.6], [1.318, 1.316, 1.375, 1.27]) + .0 * P[:, 0])
    H.put({"": RED, "top": DARK}, shade={"": .40, "top": .46}, angle=15, grad=("z", -.08, .08))
    p, nn = H.hit((0, -.46, 1.70), (0, -.42, -1))  # first plate and spike of the row
    plate(b, p - V((0, .05, 0)), nn, (0, .8, -.4), .165, .190, .034, DARK, "Head", HOT, .46, .04)
    e = (nn + V((0, .75, 0))).normalized()
    t = e.cross(V((1, 0, 0))).normalized()
    m = p + e * .055
    b.add(drop(hull([p + t * .042, p - t * .042, p + V((.021, 0, 0)), p - V((.021, 0, 0)), m + t * .024, m - t * .024, m + V((.013, 0, 0)), m - V((.013, 0, 0))]), e, -.9), DARK, "Head", shade=.5, angle=12, name="crest")
    b.add(drop(hull([m + t * .024, m - t * .024, m + V((.013, 0, 0)), m - V((.013, 0, 0)), p + e * .120]), e, -.9), HOT, "Head", shade=.45, angle=12, name="crest")
    J = Flesh("jaw", b)
    J.mass([(0, -.69, 1.140, .122, .062), (0, -.79, 1.100, .112, .068), (0, -.89, 1.074, .094, .052), (0, -.98, 1.052, .080, .042), (0, -1.055, 1.034, .062, .042)], "Jaw", .03, 4)
    J.mass([(.092, -.80, 1.142, .018, .017), (.082, -.95, 1.092, .018, .017), (.050, -1.075, 1.056, .018, .018), (0, -1.095, 1.050, .018, .018)], "Jaw", .016)
    J.mass([(0, -1.065, 1.000, .040, .036)], "Jaw", .03)
    J.skin(300, cell=.0095)
    J.zone("chin", lambda P: np.minimum(-.99 - P[:, 1], 1.028 - P[:, 2]))
    J.put({"": RED, "chin": DARK}, shade={"": .34, "chin": .46}, angle=15, grad=("z", -.08, .06))
    for s in (1, -1):  # nostrils lie in the skin, facing forward and out
        p, n = H.hit((s * .062, -1.40, 1.300), (0, 1, 0))
        n = (n + V((s * .5, -.3, .2))).normalized()
        b.add(Geo([p + n * .004 + V(q) for q in ((s * -.014, 0, -.006), (s * .016, .012, -.008), (s * .020, .018, .010), (s * .002, .006, .014))], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)]), "black", "Head", shade=.15, ao=0, occlude=False)
    # mouth: dark roof, fire in the throat, tongue, a fold of skin in the corner
    block(b, [(.100, -.72, 1.185), (.082, -.90, 1.172), (.060, -1.08, 1.172), (0, -.72, 1.16), (0, -1.09, 1.18), (0, -.9, 1.20)], "black", "Head", shade=.35, under=(0, 0, -1), ao=.3)
    block(b, [(.085, -.70, 1.215), (.095, -.76, 1.160), (.070, -.84, 1.176), (.070, -.84, 1.130), (0, -.85, 1.150), (.03, -.68, 1.16)], "bark_dark", {"Head": .5, "Jaw": .5}, shade=.25, under=(0, -1, 0), ao=.3)
    b.add(drop(hull([(x * .052, y, z) for x in (1, -1) for y, z in ((-.76, 1.150), (-.90, 1.126), (-.76, 1.120))] + [(.030, -1.00, 1.104), (-.030, -1.00, 1.104), (0, -1.035, 1.100), (0, -.88, 1.118)]), (0, 0, 1)), "flesh", "Jaw", shade=.42, angle=14, ao=.3, name="mouth")
    for s in (1, -1):
        block(b, [(.108, -.765, 1.200), (.088, -.79, 1.205), (.106, -.775, 1.140), (.088, -.80, 1.138), (.112, -.715, 1.175), (.07, -.74, 1.17)], DARK, {"Head": .5, "Jaw": .5}, side=s, shade=.3)
    fang(b, .074, -1.075, 1.176, .064, .021, "Head", out=.016, lean=.012, sink=.010)
    for y, x, L in ((-1.005, .078, .045), (-.940, .084, .055), (-.875, .089, .042)):
        fang(b, x - .006, y, 1.172, L, .0155, "Head", out=.004, sink=.014)
    fang(b, .040, -1.030, 1.066, .052, .018, "Jaw", up=True, out=.002, lean=-.004, sink=.012)
    for y, x, L in ((-.965, .058, .042), (-.895, .066, .048)):
        fang(b, x, y, 1.084 + (y + .965) * .33, L, .0145, "Jaw", up=True, sink=.010)
    block(b, [(.050, -.97, 1.335), (.075, -.86, 1.375), (.080, -.74, 1.395), (.030, -.95, 1.372), (.040, -.82, 1.425), (.040, -.72, 1.430), (0, -1.02, 1.335), (0, -.84, 1.432), (0, -.70, 1.42)], DARK, "Head", shade=.44)
    # eyes under heavy brows that end in a spike
    p, _ = H.hit((.40, -1.20, 1.332), (-.62, .78, 0))
    n = V((.70, -.70, .10)).normalized()
    eye(b, p + n * .007 - V((0, .002, .010)), n, .132 * 1.07, .074 * 1.12, 10, "petal_yellow" if not true else "e_white", "black")
    for s in (1, -1):
        block(b, [(.030, -.995, 1.350), (.066, -.965, 1.338), (.106, -.920, 1.350), (.148, -.862, 1.376), (.046, -.93, 1.385), (.100, -.845, 1.420), (.146, -.852, 1.392), (.060, -.85, 1.40)], DARK, "Head", side=s, shade=.46)
        block(b, [(.052, -.955, 1.362), (.092, -.915, 1.362), (.128, -.868, 1.394), (.060, -.905, 1.402), (.100, -.858, 1.436), (.070, -.86, 1.40)], DARK, "Head", side=s, shade=.40)
        block(b, [(.108, -.842, 1.384), (.156, -.840, 1.388), (.188, -.780, 1.400), (.112, -.818, 1.440), (.166, -.765, 1.446), (.100, -.73, 1.42), (.205, -.690, 1.488), (.150, -.70, 1.40)], DARK, "Head", side=s, shade=.50)
        # cheek frill: three spikes out of one plate
        for y, z, L, k in ((-.655, 1.300, .190, 1.0), (-.660, 1.225, .160, .88), (-.675, 1.160, .115, .72)):
            b.add(sweep([(s * .130, y - .03, z), (s * (.150 + L * .42), y + L * .40, z + .012), (s * (.150 + L * .62), y + L * .92, z + .05)], [(.040 * k, .036 * k), (.027 * k, .024 * k), (.001, .001)], n=5), BONE, "Head", shade=.50, angle=16, name="horn")
        hp = [(.082, -.690, 1.385), (.150, -.580, 1.455), (.225, -.470, 1.510), (.280, -.385, 1.590), (.285, -.345, 1.700)]
        b.add(sweep([(s * x, y, z) for x, y, z in hp], [(.066, .066), (.058, .058), (.045, .045), (.029, .029), (.002, .002)], n=6), BONE, "Head", shade=.50, angle=16, grad=("z", -.22, .10), name="horn")
        a, c = V(hp[2]), V(hp[3]) - V(hp[1])
        b.add(kit.lathe([(.044, -.014), (.055, 0), (.043, .014)], 6).xf(kit.frame((s * a.x, a.y, a.z), (s * c.x, c.y, c.z))), GOLD, "Head", shade=.5, angle=16, name="horn")
        a, c = V(hp[0]).lerp(V(hp[1]), .45), V(hp[1]) - V(hp[0])
        b.add(kit.lathe([(.062, -.020), (.076, 0), (.062, .020)], 6).xf(kit.frame((s * a.x, a.y, a.z), (s * c.x, c.y, c.z))), GOLD, "Head", shade=.5, angle=16, name="horn")


