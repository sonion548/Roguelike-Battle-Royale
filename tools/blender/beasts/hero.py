"""The style target of all beasts: the Ember Drake, a living furnace. Same language as the heroes: chunky, hard facets, layered plates, few bright accents."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, TAU, lerp, sweep, hull, ball, kit, grow, block, plate, shell, band, vent, spine, eye, fang, claw, bat_wing, drop, Geo

RED, TOP, DARK, HOT, GOLD, BONE = "cloth_crimson", "cloth_red", "coal", "e_fire", "gold", "bone"


def ember_drake(true=False):
    F = Flesh("ember_drake")
    # ---- one skin: deep chest, thick neck, legs that bend
    F.mass([(0, 1.36, .660, .030, .032), (0, 1.27, .580, .039, .042), (0, 1.16, .505, .050, .054), (0, 1.03, .450, .064, .070), (0, .88, .440, .084, .092), (0, .72, .49, .112, .120), (0, .47, .63, .165, .185), (0, .25, .67, .170, .180), (0, .02, .69, .195, .210), (0, -.22, .74, .240, .275), (0, -.41, .82, .205, .235)],
           ["Tail2", "Tail2", "Tail2", {"Tail1": .3, "Tail2": .7}, {"Tail1": .7, "Tail2": .3}, "Tail1", "Hips", {"Hips": .5, "Spine": .5}, {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .08, 5)
    F.mass([(0, -.36, .87, .200, .225), (0, -.51, 1.01, .158, .175), (0, -.60, 1.14, .130, .145), (0, -.63, 1.24, .118, .125)], ["Chest", "Neck", {"Neck": .3, "Neck2": .7}, {"Neck2": .5, "Head": .5}], .08, 4)
    F.mass([(.09, -.16, .89, .12, .13), (.175, -.11, .955, .110, .115), (.265, -.065, 1.050, .070, .074)], ["Chest", {"Chest": .6, "LeftWing1": .4}, "LeftWing1"], .06)
    F.mass([(.14, -.29, .84, .11, .17), (.230, -.265, .66, .118, .165), (.262, -.072, .500, .078, .098)], [{"Chest": .5, "LeftUpperArm": .5}, "LeftUpperArm", {"LeftUpperArm": .5, "LeftLowerArm": .5}], .06)
    F.mass([(.262, -.058, .495, .076, .094), (.270, -.165, .375, .100, .116), (.264, -.306, .180, .040, .046)], ["LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .5, "LeftHand": .5}], .03)
    F.mass([(.264, -.312, .165, .046, .052), (.266, -.345, .085, .080, .066)], "LeftHand", .03)
    F.mass([(.12, .43, .67, .10, .17), (.200, .34, .53, .108, .170), (.212, .245, .41, .070, .092)], [{"Hips": .6, "LeftUpperLeg": .4}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .06)
    F.mass([(.212, .255, .41, .068, .088), (.218, .40, .29, .060, .068), (.220, .475, .215, .046, .052)], ["LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .03)
    F.mass([(.220, .475, .215, .048, .054), (.222, .425, .115, .050, .054), (.224, .385, .075, .070, .058)], "LeftFoot", .03)
    toes = []
    for X, y0, B, k in ((.266, -.345, "LeftHand", 1.14), (.224, .385, "LeftFoot", .86)):
        for a in (-26, 0, 28):
            d = V((S(math.radians(a)), -C(math.radians(a)), 0))
            r = V((X, y0, .062)) + d * .035
            t = V((X, y0, .036)) + d * (.185 if a == 0 else .172) * k
            F.mass([(*r, .040 * k, .046 * k), (*(r.lerp(t, .55) + V((0, 0, .010))), .035 * k, .040 * k), (*t, .031 * k, .032 * k)], B, .006)
            toes.append((t, d, B, k))
    paw = lambda P: np.where((P[:, 2] < .13) & (P[:, 1] < .5), .80, np.where(P[:, 1] > .8, .2, 0))  # noqa: E731
    F.skin(1500, cell=.0125, dense=paw)
    F.zone("belly", lambda P: np.where(P[:, 1] < .50, np.interp(P[:, 1], [.28, .48], [.10, -.02]) - np.abs(P[:, 0]) - 3 * np.maximum(0, P[:, 2] - np.interp(P[:, 1], [-.75, -.62, -.45, -.3, .1, .6], [1.10, 1.02, .78, .60, .56, .50])), -1))
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .11) & (P[:, 1] < .6), .25 - P[:, 2] + .03 * np.sin(P[:, 1] * 55 + P[:, 0] * 40), -1))
    F.put({"": RED, "belly": DARK, "sock": DARK}, shade={"": .30, "belly": .34, "sock": .36}, angle=13, grad=("z", -.10, .08))
    b = F.b

    # ---- the furnace: fire between the scutes of throat and chest, and three vents on each flank
    path = [(0, -.675, 1.150), (0, -.625, 1.085), (0, -.565, 1.015), (0, -.500, .940), (0, -.425, .860), (0, -.345, .775)]
    for i, (p, q) in enumerate(zip(path, path[1:])):
        ax, c, w = V(p) - V(q), V(p).lerp(V(q), .5), (30, 33, 36, 39, 33)[i]
        gap = (.012, .016, .020, .024, .026)[i]
        band(F, c, ax, 180 - w * .93, 180 + w * .93, ax.length * 1.05, .011, HOT, n=5, thick=.004, shade=.40, name="glow")
        band(F, c, ax, 180 - w, 180 + w, ax.length - gap, (.036, .024), "sand" if i % 2 == 0 else "bone", n=5, thick=.022, shade=.34, name="scute", taper=.25)
    for s in (1, -1):
        for y, z, L in ((-.080, .72, .20), (-.005, .70, .14), (.06, .69, .09)):
            vent(F, y, z, (s, 0, 0), (0, .30, -1), L, .026, HOT, DARK)
        for y, a, L in ((.415, 48, .24), (.505, 46, .19)):  # rump and tail: what the player sees from behind
            vent(F, y, .62 if y < .5 else .50, (s * S(math.radians(a)), 0, C(math.radians(a))), (0, .45, -1), L, .040, HOT, DARK)
    # ---- plates: big on neck and shoulder, middle on the back, small to nothing on the tail; the flanks stay bare
    # crust: cooled black plates down neck and back, the fire shows round their edges
    for y, z, k, side in ((-.645, 1.25, .90, 0), (-.57, 1.14, 1.10, 0), (-.485, 1.03, 1.30, 1.0), (-.395, .95, 1.45, 1.0)):
        for a, q in ((0, k), (52, side), (-52, side)):
            if not q:
                continue
            a = math.radians(a)
            d = V((S(a), .45 * C(a), .85 * C(a))).normalized()
            p, nn = F.hit(V((0, y, z)) + d * .6, -d)
            plate(b, p, nn, (0, .72, -.62), .175 * q, .175 * q, .036 * q, DARK, F.weight(p), HOT, .46, .06)
    for y, k in ((-.215, 1.55), (-.05, 1.35), (.115, 1.30), (.265, 1.45), (.415, 1.25), (.55, 1.00), (.67, .80), (.775, .62), (.87, .48)):
        p, nn = F.hit((0, y, 2), (0, 0, -1))
        plate(b, p, nn, (0, 1, -.15), .148 * k, .185 * k, .034 * k, DARK, F.weight(p), HOT if y < .5 else None, .46, .06)
    for s in (1, -1):
        L = "Left" if s > 0 else "Right"
        # pauldron: three plates, each over a third of the next; the joint between chest and arm runs through them
        shell(F, (-.250, .650), (-.150, .440), .165, .026, DARK, L + "UpperArm", None, side=s, shade=.46, drop_=True)
        shell(F, (-.280, .790), (-.215, .555), .215, .042, RED, {"Chest": .45, L + "UpperArm": .55}, DARK, side=s, shade=.52, drop_=True)
        shell(F, (-.300, .940), (-.265, .705), .275, .060, RED, {"Chest": .8, L + "UpperArm": .2}, BONE, side=s, shade=.54, rim=.82)
        shell(F, (.340, .620), (.255, .420), .160, .028, DARK, L + "UpperLeg", None, side=s, shade=.46, drop_=True)
        shell(F, (.392, .765), (.318, .510), .205, .046, RED, {"Hips": .4, L + "UpperLeg": .6}, DARK, side=s, shade=.53, drop_=True)
        shell(F, (-.150, .430), (-.250, .285), .115, .024, DARK, L + "LowerArm", side=s, shade=.44)
    # ---- the ridge: highest over the shoulders, low behind the wings, a second rise on the hips
    for y, z, k, fr in ((-.44, 1.75, .85, (0, -.55, -1)), (-.32, 1.75, 1.10, (0, -.45, -1)), (-.27, 2, 1.40, (0, 0, -1)), (-.115, 2, .90, (0, 0, -1)), (.17, 2, .72, (0, 0, -1)), (.31, 2, 1.05, (0, 0, -1)), (.47, 2, .90, (0, 0, -1)), (.65, 2, .66, (0, 0, -1)), (.80, 2, .50, (0, 0, -1)), (.93, 2, .44, (0, 0, -1)), (1.05, 2, .36, (0, 0, -1)), (1.16, 2, .28, (0, 0, -1))):
        spine(F, y, z, None, .235 * k, .080 * k, .032 * k, DARK, HOT, front=fr, sink=.03 if y < .9 else .008)
    # ---- the tail ends in three swept blades round a dark core
    b.add(hull([(0, 1.235, .505), (.062, 1.30, .60), (-.062, 1.30, .60), (.058, 1.38, .655), (-.058, 1.38, .655), (0, 1.40, .565), (0, 1.27, .685), (0, 1.38, .74), (0, 1.47, .72)]), DARK, "Tail2", shade=.5, angle=12, name="crest")
    for d, up, L, w in (((0, .80, .60), (0, -.6, .8), .37, .066), ((0, .98, -.18), (0, .2, .98), .21, .046), ((0, .25, .97), (0, -1, .2), .17, .040)):
        o, d = V((0, 1.345, .635)), V(d).normalized()
        t = d.cross(V((1, 0, 0))).normalized()
        b.add(hull([o - d * .02 + t * w * .7, o - d * .02 - t * w * .7, o + d * L * .40 + t * w, o + d * L * .40 - t * w * .7, o + d * L * .3 + V((.024, 0, 0)), o + d * L * .3 - V((.024, 0, 0)), o + d * L + t * L * .22]), HOT, "Tail2", shade=.45, angle=12, name="crest")

    head(b, true)
    for t, d, B, k in toes:
        claw(b, t + d * .024 * k, d, .078 * k, .0235 * k, BONE, B)
    grow(b, ("Head", "Jaw"), (0, -.62, 1.22), 1.20)
    root, _ = F.hit((.9, .30, .80), (-1, 0, -.12))
    bat_wing(F, (.19, -.12, .965), root - V((.035, 0, 0)), .94, "cloth_crimson", "cloth_orange", DARK, BONE, GOLD)
    # ---- the strap with his sign: this one runs with a Beastcaller
    band(F, (0, .100, .67), (0, 1, 0), -178, 178, .062, .012, "bark_pale", n=16, thick=.016, shade=.42, name="strap", far=.6)
    for s in (1, -1):
        p, nn = F.hit((s * .9, .100, .73), (-s, 0, 0))
        o = p + nn * .034
        b.add(ball(.030, .030, .016, 6, 4).xf(kit.frame(o, nn, (0, 1, 0))), GOLD, F.weight(p), shade=.5, angle=14, name="strap")
        q = [F.hit((s * .9, .100 + dy, z), (-s, 0, 0)) for dy, z in ((-.028, .715), (.028, .715), (.036, .60), (0, .565), (-.036, .60))]
        q = [a + n * .020 for a, n in q]
        m = sum(q, V((0, 0, 0))) / 5 + V((s * .008, 0, 0))
        fs = [(i, (i + 1) % 5, 5) for i in range(5)]
        g = Geo(q + [m], fs)
        if (g.v[1] - g.v[0]).cross(g.v[5] - g.v[0]).x * s < 0:
            g = Geo(g.v, [f[::-1] for f in fs])
        b.add(g, "cloth_teal", F.weight(p), shade=.5, angle=14, name="strap")  # a pennant flat on the flank
    return b


def head(b, true):
    H = Flesh("head", b)
    H.mass([(0, -.60, 1.255, .125, .125), (0, -.68, 1.285, .158, .135), (0, -.79, 1.295, .160, .122), (0, -.90, 1.275, .122, .096), (0, -1.02, 1.255, .104, .076), (0, -1.09, 1.248, .092, .064)], [{"Neck2": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .03, 4)
    H.mass([(.105, -.66, 1.215, .070, .075), (.128, -.755, 1.225, .056, .062), (.108, -.86, 1.215, .034, .036)], "Head", .04)  # cheek bone
    H.mass([(.054, -1.075, 1.296, .036, .032), (.050, -.98, 1.320, .024, .020)], "Head", .03)  # nostril
    H.mass([(.100, -.86, 1.195, .022, .020), (.092, -.98, 1.182, .021, .020), (.070, -1.095, 1.186, .023, .022), (.0, -1.130, 1.194, .026, .024)], "Head", .018)  # lip
    H.carve([(.150, -.888, 1.322, .040, .040)], .02)
    H.carve([(.066, -1.125, 1.305, .013, .012), (.060, -1.085, 1.325, .006, .006)], .008)
    H.skin(680, cell=.0095, dense=lambda P: np.where(P[:, 1] < -.8, .4, 0))
    H.zone("top", lambda P: P[:, 2] - np.interp(P[:, 1], [-1.13, -1.0, -.85, -.6], [1.318, 1.316, 1.375, 1.27]) + .0 * P[:, 0])
    H.put({"": RED, "top": DARK}, shade={"": .40, "top": .46}, angle=15, grad=("z", -.08, .08))
    for y, z, k in ((-.665, 1.415, 1.0), (-.585, 1.375, 1.15)):  # crust over the back of the skull
        p, nn = H.hit((0, y + .15, z + .25), (0, -.5, -1))
        plate(b, p, nn, (0, .8, -.6), .150 * k, .185 * k, .036, DARK, "Head", HOT, .46, .06)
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
    block(b, [(.085, -.70, 1.215), (.095, -.76, 1.160), (.070, -.84, 1.176), (.045, -.90, 1.170), (.070, -.84, 1.130), (.045, -.90, 1.126), (0, -.91, 1.150), (.03, -.68, 1.16)], HOT, {"Head": .5, "Jaw": .5}, shade=.45, under=(0, -1, 0), ao=0, occlude=False)
    b.add(drop(hull([(x * .052, y, z) for x in (1, -1) for y, z in ((-.76, 1.150), (-.90, 1.126), (-.76, 1.120))] + [(.030, -1.00, 1.104), (-.030, -1.00, 1.104), (0, -1.035, 1.100), (0, -.88, 1.118)]), (0, 0, 1)), "flesh", "Jaw", shade=.42, angle=14, ao=.3, name="mouth")
    for s in (1, -1):
        block(b, [(.108, -.765, 1.200), (.088, -.79, 1.205), (.106, -.775, 1.140), (.088, -.80, 1.138), (.112, -.715, 1.175), (.07, -.74, 1.17)], DARK, {"Head": .5, "Jaw": .5}, side=s, shade=.3)
    fang(b, .074, -1.075, 1.176, .088, .022, "Head", out=.016, lean=.012, sink=.010)
    for y, x, L in ((-1.005, .078, .045), (-.940, .084, .055), (-.875, .089, .042)):
        fang(b, x - .006, y, 1.172, L, .0155, "Head", out=.004, sink=.014)
    fang(b, .040, -1.030, 1.066, .070, .019, "Jaw", up=True, out=.002, lean=-.004, sink=.012)
    for y, x, L in ((-.965, .058, .042), (-.895, .066, .048)):
        fang(b, x, y, 1.084 + (y + .965) * .33, L, .0145, "Jaw", up=True, sink=.010)
    block(b, [(.050, -.97, 1.335), (.075, -.86, 1.375), (.080, -.74, 1.395), (.030, -.95, 1.372), (.040, -.82, 1.425), (.040, -.72, 1.430), (0, -1.02, 1.335), (0, -.84, 1.432), (0, -.70, 1.42)], DARK, "Head", shade=.44)
    # eyes under heavy brows that end in a spike
    p, _ = H.hit((.40, -1.20, 1.332), (-.62, .78, 0))
    n = V((.70, -.70, .10)).normalized()
    eye(b, p + n * .004 - V((0, 0, .010)), n, .132, .074, 16, HOT if not true else "e_white", "black")
    for s in (1, -1):
        block(b, [(.030, -.995, 1.345), (.066, -.965, 1.318), (.108, -.925, 1.326), (.150, -.868, 1.362), (.046, -.93, 1.385), (.100, -.845, 1.420), (.146, -.852, 1.392), (.060, -.85, 1.40)], DARK, "Head", side=s, shade=.46)
        block(b, [(.052, -.955, 1.362), (.092, -.915, 1.362), (.128, -.868, 1.394), (.060, -.905, 1.402), (.100, -.858, 1.436), (.070, -.86, 1.40)], DARK, "Head", side=s, shade=.40)
        block(b, [(.108, -.842, 1.372), (.158, -.846, 1.374), (.188, -.780, 1.400), (.112, -.818, 1.440), (.166, -.765, 1.446), (.100, -.73, 1.42), (.205, -.690, 1.488), (.150, -.70, 1.40)], DARK, "Head", side=s, shade=.50)
        # cheek frill: three spikes out of one plate
        for y, z, L, k in ((-.655, 1.300, .190, 1.0), (-.660, 1.225, .160, .88), (-.675, 1.160, .115, .72)):
            b.add(sweep([(s * .130, y - .03, z), (s * (.150 + L * .42), y + L * .40, z + .012), (s * (.150 + L * .62), y + L * .92, z + .05)], [(.040 * k, .036 * k), (.027 * k, .024 * k), (.001, .001)], n=5), BONE, "Head", shade=.50, angle=16, name="horn")
        hp = [(.082, -.690, 1.385), (.150, -.580, 1.455), (.225, -.470, 1.510), (.280, -.385, 1.590), (.285, -.345, 1.700)]
        b.add(sweep([(s * x, y, z) for x, y, z in hp], [(.066, .066), (.058, .058), (.045, .045), (.029, .029), (.002, .002)], n=6), BONE, "Head", shade=.50, angle=16, grad=("z", -.22, .10), name="horn")
        a, c = V(hp[2]), V(hp[3]) - V(hp[1])
        b.add(kit.lathe([(.044, -.014), (.055, 0), (.043, .014)], 6).xf(kit.frame((s * a.x, a.y, a.z), (s * c.x, c.y, c.z))), GOLD, "Head", shade=.5, angle=16, name="horn")
        a, c = V(hp[0]).lerp(V(hp[1]), .45), V(hp[1]) - V(hp[0])
        b.add(kit.lathe([(.062, -.020), (.076, 0), (.062, .020)], 6).xf(kit.frame((s * a.x, a.y, a.z), (s * c.x, c.y, c.z))), GOLD, "Head", shade=.5, angle=16, name="horn")


