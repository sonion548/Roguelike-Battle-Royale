"""The Beastcaller's other first animals: Mossback (a bear), Long-Legged Elk, Loam Digger (a badger). Normal animals, each with one idea of its own."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, TAU, sweep, hull, kit, block, eye, fang, claw, tuft, fur, paint, leg, toes, even, grow, drop


def row(P, ys, vs):
    return np.interp(P[:, 1], ys, vs)


def ragged(P, size=.05, a=11, b=23):
    """A torn border: how much further the edge of a patch reaches at each point."""
    return size * (np.sin(P[:, 1] * a + 1) * .6 + np.sin(P[:, 1] * b) * .4)


def sign(F, strokes, w):
    """The Beastcaller's sign: three strokes of paint on the haunch."""
    for s in (1, -1):
        for a, z in strokes:
            paint(F, a, z, w, "cloth_teal", bow=.012, side=s)


def mossback(true=False):
    """The one idea: he has stood still for so long that moss, a fern and mushrooms grow on his back."""
    COAT, DARK, PALE, MOSS, DEEP = "fur_brown", "bark_dark", "leather", "moss", "leaf_dark"
    F = Flesh("mossback")
    F.mass([(0, .62, .80, .235, .255), (0, .44, .80, .295, .305), (0, .14, .78, .335, .325), (0, -.16, .84, .375, .365), (0, -.38, .90, .325, .315)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .08, 5)
    F.mass([(0, -.16, 1.10, .20, .20), (0, -.34, 1.10, .19, .18)], "Chest", .10)  # the hump of a digger over the shoulders
    F.mass([(0, -.38, .94, .275, .265), (0, -.56, .98, .235, .225), (0, -.70, 1.00, .190, .180)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .07, 4)
    F.mass([(0, .80, .90, .07, .07), (0, .88, .88, .070, .072), (0, .92, .86, .055, .055)], ["Hips", "Tail1", "Tail2"], .03)
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.225, -.32, .84, .145, .23), (.295, -.30, .56, .142, .165), (.292, -.225, .41, .118, .128)],
        [(.292, -.225, .40, .116, .126), (.288, -.285, .26, .106, .110), (.286, -.325, .145, .096, .098)], [(.286, -.325, .14, .098, .100), (.288, -.370, .075, .116, .068)]), melt=(.07, .035))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.165, .52, .74, .145, .25), (.250, .44, .52, .140, .20), (.265, .325, .385, .105, .135)],
        [(.265, .330, .38, .104, .130), (.270, .445, .265, .086, .098), (.272, .500, .165, .078, .084)], [(.272, .500, .16, .080, .085), (.276, .420, .070, .098, .060)]), melt=(.07, .035))
    tips = [(t, d, B) for x, y, B, L in ((.288, -.390, "LeftHand", .105), (.276, .385, "LeftFoot", .095)) for t, d in toes(F, x, y, .052, B, .036, L, angles=(-36, -12, 12, 36))]
    F.skin(1500, cell=.016, dense=lambda P: np.where(P[:, 2] < .14, .6, 0))
    F.zone("belly", lambda P: np.minimum(.60 + ragged(P, .03) - P[:, 2], .20 - np.abs(P[:, 0])))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .12, .27 + .04 * np.cos(P[:, 1] * 38) - P[:, 2], -1))
    F.zone("moss", lambda P: np.where((P[:, 1] > -.50) & (P[:, 1] < .70), P[:, 2] - row(P, [-.50, -.36, -.10, .20, .50, .70], [1.30, 1.11, 1.00, .93, .93, 1.05]) + ragged(P, .07), -1))
    F.put({"": COAT, "belly": PALE, "sock": DARK, "moss": MOSS}, shade={"": .42, "belly": .30, "sock": .40, "moss": .42}, angle=16, grad=("z", -.10, .10))
    b = F.b
    sign(F, (((.46, .73), (.36, .56)), ((.54, .72), (.44, .53)), ((.61, .68), (.53, .52))), .044)
    # moss: cushions of two greens along the torn edge, each a flat dome; short ends hang from them
    def cushion(y, a, r, col, sh, h=.045):
        q = math.radians(a)
        for s in ((1,) if a == 0 else (1, -1)):
            o = V((s * S(q), 0, C(q)))
            p, n = F.hit(V((0, y, .84)) + o * .9, -o)
            t = V((0, 1, 0))
            t = (t - n * t.dot(n)).normalized()
            x = n.cross(t)
            ring = lambda k, up, off: [p + (t * C(c) + x * S(c) * .85) * r * k * (1 + .12 * S(3 * c + y * 20)) + n * up for c in (TAU * (i + off) / 8 for i in range(8))]  # noqa: E731
            b.add(drop(hull(ring(1, -.03, 0) + ring(.96, h * .35, 0) + ring(.60, h, .5)), n, -.5), col, F.weight(p), shade=sh, angle=20, name="feather")
    for i, y in enumerate((-.42, -.29, -.16, -.03, .10, .23, .36, .49, .60)):
        a = (46, 60, 54, 66, 56, 68, 58, 64, 46)[i]
        cushion(y, a, (.085, .105, .090)[i % 3], DEEP if i % 2 else MOSS, .52 if i % 2 else .40)
        if i % 2:
            cushion(y + .04, a - 30, .095, MOSS, .52)
        fur(F, y + .02, .84, a + 9, (0, .12, -1), .13 + .04 * (i % 3), .085, DEEP if i % 2 else MOSS, r=.9, T=.022, lift=.10, shade=.40)
    cushion(-.33, 0, .085, DEEP, .50)
    for y, a, r, col in ((-.36, 24, .080, MOSS), (-.24, 14, .090, DEEP), (-.22, 36, .085, MOSS), (-.10, 26, .085, DEEP), (.02, 12, .080, MOSS), (.04, 36, .085, MOSS), (.30, 26, .085, MOSS)):
        cushion(y, a, r, col, .50)
    cushion(.42, 0, .10, DEEP, .52)
    for y, z, a, L in ((-.30, .84, 98, .17), (-.12, .80, 104, .18), (.08, .78, 100, .17), (.26, .78, 106, .18)):
        fur(F, y, z, a, (0, .8, -.75), L, .150, COAT, r=.8, T=.028, lift=.22, shade=.38)
    for y, z, a, L, W in ((-.60, 1.0, 62, .18, .15), (-.58, .98, 98, .15, .15), (-.55, .95, 136, .20, .16), (-.47, .93, 80, .15, .16), (-.45, .92, 118, .16, .16), (-.60, 1.0, 22, .18, .14)):
        fur(F, y, z, a, (.10 * S(math.radians(a)), .62, -.95 if a > 50 else .1), L, W, COAT if a % 4 else DARK, T=.028, lift=.13 if a > 70 else .24, shade=.42)
    for x, z, L in ((0, .80, .17), (.10, .86, .16), (.16, .74, .17), (.06, .68, .16)):  # the rump
        for s in ((1,) if x == 0 else (1, -1)):
            p, n = F.hit((s * x, 1.6, z), (0, -1, 0))
            tuft(F, p, n, (s * x * 2, .2, -1), L, .135, .030, COAT, "Hips", lift=.34, shade=.40)
    for s in (1, -1):
        L_ = "Left" if s > 0 else "Right"
        for y, z, B in ((-.10, .50, "UpperArm"), (.62, .60, "UpperLeg"), (.58, .50, "UpperLeg")):
            p, n = F.hit((s * .27, y + .5, z), (0, -1, 0))
            tuft(F, p, n, (0, .25, -1), .15, .13, .032, COAT, L_ + B, lift=.40, shade=.36)
    # a fern on the left, a family of mushrooms on the right
    p, n = F.top(.17, .10)
    for a in range(15, 375, 45):
        d = V((C(math.radians(a)), S(math.radians(a)), 0))
        w = F.weight(p)
        b.add(sweep([p - n * .02, p + d * .05 + V((0, 0, .12)), p + d * .13 + V((0, 0, .20)), p + d * .23 + V((0, 0, .19))], [(.018, .012), (.052, .012), (.046, .010), (.002, .002)], n=4, up=(0, 0, 1)), "leaf", w, shade=.42 + .08 * (a % 90 == 15), angle=14, name="feather")
    for x, y, h, r in ((-.13, -.16, .13, .066), (-.045, -.10, .085, .046), (-.17, -.055, .075, .040)):
        p, n = F.top(y, x)
        w = F.weight(p)
        t = V((x * .25, 0, 1)).normalized()
        b.add(sweep([p - t * .03, p + t * h], [(r * .36, r * .36), (r * .28, r * .28)], n=6), "cloth_cream", w, shade=.5, angle=30, name="feather")
        b.add(sweep([p + t * (h - r * .25), p + t * (h - r * .05), p + t * (h + r * .45), p + t * (h + r * .75)], [(r * .5, r * .5), (r, r), (r * .72, r * .72), (r * .12, r * .12)], n=7), "cloth_orange", w, shade=.46, angle=30, name="feather")
    bear_head(b, COAT, DARK, PALE)
    grow(b, ("Head", "Jaw"), (0, -.72, 1.0), 1.12)
    for i, v in enumerate(b.v):  # a short neck: the head sits 8 cm further back
        k = b.w[i].get("Head", 0) + b.w[i].get("Jaw", 0)
        if k:
            b.v[i] = V((v[0], v[1] + .08 * k, v[2]))
    for t, d, B in tips:
        claw(b, t + d * .016, d, .060, .0165, "horn", B)
    even(b, .03)
    return b


def bear_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.68, 1.00, .175, .170), (0, -.80, 1.045, .212, .185), (0, -.91, 1.030, .195, .165), (0, -.99, .960, .130, .112), (0, -1.07, .935, .110, .098), (0, -1.115, .935, .092, .080)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .035, 4)
    H.mass([(.120, -.80, .960, .080, .090), (.100, -.90, .945, .060, .065)], "Head", .05)
    H.mass([(.075, -.965, 1.105, .050, .032), (.120, -.90, 1.115, .045, .032)], "Head", .03)
    H.carve([(.125, -.985, 1.045, .036, .030)], .02)
    H.skin(620, cell=.011)
    H.zone("muzzle", lambda P: np.minimum(-.965 - P[:, 1] + .30 * (1.0 - P[:, 2]), .20 - np.abs(P[:, 0])))
    H.put({"": COAT, "muzzle": PALE}, shade={"": .44, "muzzle": .56}, angle=16, grad=("z", -.08, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.84, .890, .120, .058), (0, -.95, .858, .100, .048), (0, -1.035, .846, .082, .040), (0, -1.075, .846, .064, .034)], "Jaw", .02, 4)
    J.skin(190, cell=.011)
    J.put(PALE, shade=.44, angle=16, grad=("z", -.06, .05))
    block(b, [(.046, -1.165, 1.000), (.062, -1.175, .965), (.034, -1.200, .940), (0, -1.212, .978), (0, -1.165, 1.015), (0, -1.190, .915), (.050, -1.110, .990)], "black", "Head", shade=.45)
    block(b, [(.105, -.88, .905), (.088, -1.02, .888), (.060, -1.10, .884), (0, -.88, .89), (0, -1.11, .889)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    # the tongue hangs out at the front: he licks wounds
    b.add(kit.patch(lambda u, v: V(((u - .5) * .118 * (1 - .55 * v ** 6), -.88 - .262 * v, .890 - .004 * v - .075 * max(0, v - .74) / .26 + .008 * abs(2 * u - 1))), 2, 4, .014, 0, out=(0, -.3, 1)), "petal_pink", "Jaw", shade=.42, angle=20, ao=.3, name="mouth")
    fang(b, .068, -1.070, .893, .046, .0140, "Head", out=.004, sink=.012)
    fang(b, .056, -1.045, .866, .040, .0130, "Jaw", up=True, out=.004, sink=.010)
    p, _ = H.hit((.355, -1.22, 1.060), (-.55, .55, 0))
    n = V((.62, -.76, .14)).normalized()
    eye(b, p - n * .009, n, .062, .050, 4, "thatch", "black", round_=.33, lid=DARK)
    for s in (1, -1):
        block(b, [(.030, -1.020, 1.066), (.075, -1.005, 1.072), (.135, -.955, 1.090), (.165, -.89, 1.105), (.040, -.985, 1.105), (.110, -.930, 1.140), (.150, -.86, 1.135)], DARK, "Head", side=s, shade=.46)
        # round ears
        ring = [(.150 + .070 * C(q) * .92, -.775 + .010 * C(q), 1.190 + .070 * S(q)) for q in (math.radians(a) for a in range(-60, 241, 50))]
        block(b, [(x, y - .012, z) for x, y, z in ring] + [(x, y + .040, z) for x, y, z in ring] + [(.10, -.74, 1.10), (.17, -.74, 1.09)], COAT, "Head", side=s, shade=.42, name="ear")
        block(b, [(.154 + (x - .150) * .62, y - .024, 1.186 + (z - 1.190) * .62) for x, y, z in ring] + [(.154 + (x - .150) * .62, y + .01, 1.186 + (z - 1.190) * .62) for x, y, z in ring], DARK, "Head", side=s, shade=.36, name="ear")
        for y, z, L, d in ((-.80, .98, .19, (.45, .85, -.15)), (-.83, .91, .18, (.40, .75, -.55)), (-.88, .865, .13, (.25, .6, -.8))):
            p, n = H.hit((s * .5, y - .03, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .115, .028, COAT, "Head", lift=.40, shade=.46)


def long_elk(true=False):
    """The one idea: legs like stilts under a dark mane, and antlers in which the forest hangs."""
    COAT, DARK, PALE = "leather", "bark_dark", "cloth_cream"
    F = Flesh("long_elk")
    F.mass([(0, .56, 1.21, .140, .150), (0, .40, 1.21, .215, .200), (0, .17, 1.20, .182, .180), (0, -.14, 1.17, .250, .255), (0, -.36, 1.25, .195, .235)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.34, 1.30, .145, .200), (0, -.50, 1.50, .118, .150), (0, -.61, 1.70, .098, .115), (0, -.67, 1.79, .085, .090)], ["Chest", "Neck", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(.165, -.34, 1.36, .055, .085), (.205, -.26, 1.18, .060, .120)], "Chest", .035)  # the shoulder blade
    F.mass([(.155, .47, 1.24, .070, .080), (.175, .40, 1.10, .070, .120)], "Hips", .05)  # the haunch
    F.mass([(0, .64, 1.28, .045, .045), (0, .74, 1.24, .055, .050), (0, .82, 1.13, .036, .034)], ["Hips", "Tail1", "Tail2"], .03)
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.105, -.27, 1.10, .080, .190), (.140, -.27, .84, .064, .092), (.145, -.290, .58, .050, .056)],
        [(.145, -.292, .55, .050, .056), (.145, -.280, .36, .033, .036), (.145, -.272, .19, .038, .042)], [(.145, -.272, .18, .038, .041), (.145, -.300, .095, .036, .040)]))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.095, .42, 1.14, .090, .190), (.140, .34, .93, .086, .150), (.150, .265, .800, .060, .085)],
        [(.150, .270, .79, .058, .080), (.150, .400, .635, .042, .056), (.150, .485, .520, .040, .054)], [(.150, .485, .515, .041, .055), (.150, .470, .33, .031, .036), (.150, .440, .18, .036, .040), (.150, .405, .095, .036, .040)]))
    F.skin(1650, cell=.0125, dense=lambda P: np.where((np.abs(P[:, 0]) > .09) & (P[:, 2] < .75), .55, 0))
    F.zone("rump", lambda P: np.minimum(P[:, 1] - .50 - .12 * np.abs(P[:, 2] - 1.12), P[:, 2] - .93))
    F.zone("dark", lambda P: np.maximum(np.where(P[:, 2] < .86, .70 + .05 * np.cos(P[:, 1] * 40) - P[:, 2], -1), np.where(P[:, 2] > 1.0, -.33 - P[:, 1] + .42 * (P[:, 2] - 1.32) * np.where(P[:, 2] > 1.32, .55, 1), -1)))
    F.zone("dark", lambda P: np.where((P[:, 1] > -.36) & (P[:, 1] < .60) & (P[:, 2] > 1.25), .062 + .022 * np.sin(P[:, 1] * 24) - np.abs(P[:, 0]), -1), "")
    F.zone("belly", lambda P: np.where(P[:, 1] > -.20, np.minimum(1.010 - P[:, 2], .125 - np.abs(P[:, 0])), -1), "")
    F.put({"": COAT, "dark": DARK, "belly": PALE, "rump": PALE}, shade={"": .46, "dark": .44, "belly": .36, "rump": .52}, angle=15, grad=("z", -.10, .10))
    b = F.b
    sign(F, (((.33, 1.22), (.25, 1.07)), ((.40, 1.21), (.32, 1.04)), ((.47, 1.18), (.40, 1.03))), .036)
    # hooves: two toes each
    for x, y, B in ((.145, -.315, "LeftHand"), (.150, .385, "LeftFoot")):
        for q in (-1, 1):
            c = x + q * .023
            block(b, [(c - .020, y + .055, .110), (c + .020, y + .055, .110), (c - .018, y - .030, .110), (c + .018, y - .030, .110), (c - .021, y + .052, .004), (c + .021, y + .052, .004), (c - .018, y - .050, .004), (c + .018, y - .050, .004), (c - q * .010, y - .078, .004)], "coal", B, side=1, shade=.55, name="hoof")
            block(b, [(c - .020, y + .055, .110), (c + .020, y + .055, .110), (c - .018, y - .030, .110), (c + .018, y - .030, .110), (c - .021, y + .052, .004), (c + .021, y + .052, .004), (c - .018, y - .050, .004), (c + .018, y - .050, .004), (c - q * .010, y - .078, .004)], "coal", B.replace("Left", "Right"), side=-1, shade=.55, name="hoof")
    # the mane: hangs from throat and neck, a crest on the nape
    for i, (y, z, L) in enumerate(((-.62, 1.72, .17), (-.56, 1.60, .21), (-.50, 1.48, .24), (-.44, 1.36, .26), (-.36, 1.26, .24))):
        for a in (180, 146, 112):
            fur(F, y, z, a, (.12 * S(math.radians(a)), .10 if a > 150 else .45, -1), L * (1 if a > 150 else .82), .105, DARK, r=.7, tilt=.75, T=.024, lift=.34 if a > 150 else .22, shade=.36 + .05 * (i % 2))
        fur(F, y + .02, z, 0, (0, .8, -.7), L * .8, .085, DARK, r=.7, tilt=-.0, T=.022, lift=.42, shade=.42)
    for y, L in ((-.26, .20), (-.12, .19), (.02, .18), (.16, .17), (.30, .16), (.44, .15)):  # a dark line of hair all along the back
        fur(F, y, 1.2, 0, (0, 1, 0), L, .105, DARK, r=.7, T=.022, lift=.24, shade=.40)
    for a, L in ((34, .11), (62, .13), (90, .13)):  # the pale rump ends in locks, not in a cut
        fur(F, .565, 1.18, a, (.1, -.75, -.65), L, .110, PALE, r=.7, T=.016, lift=.03, shade=.50)
    for a in (40, 90, 140, 0):
        fur(F, .76, 1.20, a, (0, .45, -1), .13, .070, PALE, r=.4, T=.020, lift=.10, shade=.50)
    for s in (1, -1):  # breeches
        for z, L in ((1.02, .13), (.92, .12)):
            p, n = F.hit((s * .12, 1.2, z), (0, -1, 0))
            tuft(F, p, n, (0, .2, -1), L, .085, .022, PALE if z > 1 else COAT, ("Left" if s > 0 else "Right") + "UpperLeg", lift=.35, shade=.44)
    elk_head(b, COAT, DARK, PALE)
    grow(b, ("Head", "Jaw"), (0, -.66, 1.78), 1.08)
    even(b, .03)
    return b


def elk_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.64, 1.80, .090, .095), (0, -.74, 1.835, .108, .098), (0, -.85, 1.800, .098, .092), (0, -.95, 1.745, .073, .073), (0, -1.04, 1.700, .070, .068), (0, -1.085, 1.685, .064, .060)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.060, -.72, 1.765, .046, .058), (.045, -.83, 1.735, .040, .046)], "Head", .035)
    H.mass([(.062, -.865, 1.868, .030, .022), (.086, -.80, 1.880, .030, .022)], "Head", .02)
    H.carve([(.100, -.862, 1.822, .026, .024)], .015)
    H.skin(520, cell=.0085)
    H.zone("dark", lambda P: np.minimum(P[:, 2] - row(P, [-1.2, -1.0, -.85, -.70, -.62], [1.700, 1.780, 1.872, 1.905, 1.70]), .034 - np.abs(P[:, 0])))
    H.zone("nose", lambda P: -1.015 - P[:, 1])
    H.put({"": COAT, "dark": DARK, "nose": DARK}, shade={"": .50, "dark": .42, "nose": .34}, angle=15, grad=("z", -.08, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.76, 1.745, .060, .040), (0, -.89, 1.692, .050, .034), (0, -1.00, 1.650, .046, .030), (0, -1.045, 1.636, .038, .025)], "Jaw", .015, 4)
    J.skin(150, cell=.0085)
    J.put(PALE, shade=.42, angle=15, grad=("z", -.05, .05))
    for s in (1, -1):
        block(b, [(.024, -1.135, 1.728), (.050, -1.115, 1.735), (.056, -1.122, 1.705), (.030, -1.148, 1.700), (.036, -1.09, 1.715)], "black", "Head", side=s, shade=.3)
    p, _ = H.hit((.40, -1.01, 1.835), (-.75, .32, 0))
    n = V((.88, -.46, .12)).normalized()
    eye(b, p - n * .006, n, .074, .058, 4, "bark_dark", "black")
    for s in (1, -1):  # brow
        block(b, [(.070, -.905, 1.862), (.098, -.870, 1.872), (.112, -.815, 1.884), (.070, -.880, 1.892), (.090, -.830, 1.908), (.070, -.80, 1.890)], DARK, "Head", side=s, shade=.44)
    for s in (1, -1):
        # ears stand out to the side below the antlers
        block(b, [(.085, -.700, 1.880), (.080, -.655, 1.850), (.100, -.690, 1.840), (.190, -.680, 1.945), (.205, -.650, 1.895), (.180, -.625, 1.920), (.300, -.640, 1.955)], COAT, "Head", side=s, shade=.42, name="ear")
        block(b, [(.120, -.706, 1.880), (.190, -.692, 1.930), (.200, -.672, 1.895), (.262, -.662, 1.938), (.130, -.68, 1.875)], "flesh", "Head", side=s, shade=.34, name="ear")
        # antlers: one beam back and up, five points; the thickness falls from the root to the end
        beam = [V(q) for q in ((.052, -.735, 1.905), (.165, -.665, 1.985), (.345, -.560, 2.090), (.470, -.490, 2.270), (.455, -.520, 2.460), (.375, -.600, 2.580))]
        at = lambda q: V((s * q[0], q[1], q[2]))  # noqa: E731
        b.add(sweep([at(q) for q in beam], [(.040, .040), (.035, .035), (.031, .031), (.027, .027), (.020, .020), (.002, .002)], n=6), "horn", "Head", shade=.62, angle=24, name="horn")
        for root, mid, end in (((.085, -.715, 1.935), (.135, -.860, 1.985), (.130, -.985, 2.110)), ((.235, -.620, 2.030), (.290, -.760, 2.090), (.285, -.850, 2.230)),
                               ((.385, -.535, 2.140), (.465, -.640, 2.200), (.490, -.700, 2.340)), ((.470, -.492, 2.290), (.565, -.440, 2.360), (.610, -.450, 2.490)), ((.450, -.525, 2.470), (.500, -.470, 2.560), (.490, -.440, 2.660))):
            b.add(sweep([at(root), at(mid), at(end)], [(.026, .026), (.021, .021), (.002, .002)], n=5), "bone", "Head", shade=.44, angle=24, name="horn")
        # what hangs in them: moss, and on the left a charm of the Beastcaller
        for q, L in (((.200, -.645, 2.005), .15), ((.330, -.568, 2.080), .22), ((.430, -.512, 2.205), .13)):
            o = at(q)
            for k in (-1, 0, 1):
                b.add(sweep([o + V((k * .014, 0, .012)), o + V((k * .026, 0, -L * .5)), o + V((k * .020, 0, -L * (1 if k == 0 else .72)))], [(.020, .010), (.018, .009), (.001, .001)], n=4, up=(0, 1, 0)), "moss", "Head", shade=.44 + .05 * k, angle=14, name="feather")


def loam_digger(true=False):
    """The one idea: shovels for hands. A badger with a striped face, wide and low."""
    COAT, DARK, PALE = "fur_grey", "cloth_black", "cloth_white"
    F = Flesh("loam_digger")
    F.mass([(0, .50, .50, .165, .165), (0, .34, .52, .250, .235), (0, .06, .52, .295, .270), (0, -.20, .51, .290, .265), (0, -.38, .51, .235, .220)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.36, .51, .205, .195), (0, -.50, .515, .175, .165), (0, -.60, .52, .155, .145)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .56, .52, .060, .055), (0, .70, .49, .055, .050), (0, .82, .47, .035, .032)], ["Hips", "Tail1", "Tail2"], .04)
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.170, -.27, .46, .110, .150), (.255, -.27, .33, .105, .115), (.278, -.225, .240, .090, .090)],
        [(.278, -.226, .235, .090, .090), (.284, -.270, .165, .086, .082), (.286, -.305, .105, .084, .074)], [(.286, -.305, .10, .086, .074), (.290, -.360, .065, .108, .056)]), melt=(.05, .03))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.140, .38, .42, .110, .155), (.215, .34, .31, .100, .120), (.230, .285, .225, .076, .080)],
        [(.230, .287, .22, .075, .080), (.234, .345, .155, .060, .062), (.236, .375, .100, .056, .056)], [(.236, .375, .095, .057, .056), (.238, .325, .050, .070, .042)]), melt=(.05, .03))
    front = toes(F, .290, -.385, .050, "LeftHand", .034, .085, angles=(-32, -10.6, 10.6, 32))
    back = toes(F, .238, .305, .038, "LeftFoot", .025, .070)
    F.skin(1350, cell=.013, dense=lambda P: np.where(P[:, 2] < .13, .6, 0))
    F.zone("dark", lambda P: np.maximum(.335 + ragged(P, .035, 17, 31) - P[:, 2], np.where(P[:, 1] < -.44, .50 - P[:, 2], -1)))
    F.zone("back", lambda P: np.where((P[:, 1] > -.42) & (P[:, 1] < .60), .080 + .02 * np.sin(P[:, 1] * 20) - np.abs(P[:, 0]), -1) - np.where(P[:, 2] < .6, 1, 0))
    F.put({"": COAT, "dark": DARK, "back": PALE}, shade={"": .46, "dark": .50, "back": .40}, angle=16, grad=("z", -.10, .10))
    b = F.b
    sign(F, (((.33, .58), (.25, .44)), ((.40, .57), (.32, .42)), ((.46, .54), (.39, .41))), .034)
    # a coat like thatch: three rows of broad locks on each flank, the lowest hangs over the legs
    for r, (a, z, L, col, sh) in enumerate(((36, .55, .20, COAT, .56), (66, .52, .21, COAT, .46), (94, .50, .20, COAT, .38))):
        for i, y in enumerate(np.linspace(-.36, .42, 6)):
            if r == 2 and i > 3:
                continue
            fur(F, float(y) + .045 * (r % 2), z, a, (.35, .85, -.25 - .22 * r), L, .150, col, r=.7, T=.026, lift=.24, shade=sh + .05 * (i % 2))
    for y, L in ((-.34, .18), (-.20, .20), (-.05, .21), (.10, .20), (.25, .19), (.40, .18)):
        fur(F, y, .55, 0, (0, 1, 0), L, .115, PALE, r=.7, T=.024, lift=.34, shade=.46)
    for i, (y, z) in enumerate(((.62, .50), (.72, .49), (.80, .475))):
        for a in (0, 90, 180, 270):
            q = math.radians(a + 45 * (i % 2))
            o = V((S(q), 0, C(q)))
            p, n = F.hit(V((0, y, z)) + o * .3, -o)
            tuft(F, p, n, (0, 1, -.1), .17, .080, .026, COAT if i < 2 else PALE, F.weight(p), lift=.22, shade=.46)
    digger_head(b, COAT, DARK, PALE)
    for t, d in front:  # the shovels
        t, d = V(t), V(d)
        b.add(sweep([t - d * .035 + V((0, 0, .010)), t + d * .055 + V((0, 0, .026)), t + d * .115 + V((0, 0, .006)), V((*(t + d * .150).xy, .004))], [(.024, .022), (.023, .017), (.016, .010), (.003, .003)], n=5, up=(0, 0, 1)), "bone", "LeftHand", mirror=True, shade=.52, angle=16, name="claw")
    for t, d in back:
        claw(b, t + d * .012, d, .042, .0135, "bone", "LeftFoot")
    even(b, .03)
    return b


def digger_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.56, .52, .150, .140), (0, -.67, .545, .165, .138), (0, -.79, .520, .132, .112), (0, -.92, .475, .080, .074), (0, -1.03, .450, .056, .052), (0, -1.08, .445, .046, .042)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.095, -.67, .490, .062, .070), (.075, -.79, .470, .046, .050)], "Head", .04)
    H.mass([(.056, -.850, .588, .030, .020), (.092, -.79, .605, .030, .020)], "Head", .02)
    H.skin(620, cell=.0095)
    mid = lambda P: row(P, [-1.10, -.95, -.82, -.66, -.55], [.034, .052, .088, .108, .110])  # noqa: E731  # the middle of the dark stripe
    H.zone("stripe", lambda P: np.where(P[:, 2] > row(P, [-1.1, -.9, -.6], [.43, .455, .50]), row(P, [-1.10, -1.0, -.82, -.55], [.004, .020, .036, .046]) - np.abs(np.abs(P[:, 0]) - mid(P)), -1))
    H.zone("throat", lambda P: row(P, [-.80, -.72, -.55], [.36, .405, .44]) - P[:, 2])
    H.put({"": PALE, "stripe": DARK, "throat": DARK}, shade={"": .46, "stripe": .42, "throat": .42}, angle=15, grad=("z", -.06, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.76, .425, .078, .042), (0, -.90, .402, .054, .030), (0, -1.01, .388, .038, .022), (0, -1.04, .386, .030, .018)], "Jaw", .015, 4)
    J.skin(150, cell=.0085)
    J.put(PALE, shade=.36, angle=15, grad=("z", -.05, .05))
    block(b, [(.030, -1.105, .480), (.038, -1.112, .458), (.020, -1.135, .445), (0, -1.142, .470), (0, -1.105, .492), (0, -1.125, .432), (.030, -1.080, .472)], "black", "Head", shade=.45)
    block(b, [(.062, -.82, .440), (.046, -.96, .422), (.030, -1.06, .414), (0, -.82, .43), (0, -1.07, .418)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    fang(b, .034, -1.045, .422, .036, .0100, "Head", out=.004, sink=.010)
    fang(b, .028, -1.020, .396, .030, .0095, "Jaw", up=True, out=.004, sink=.008)
    p, _ = H.hit((.40, -1.13, .560), (-.62, .55, 0))
    n = V((.66, -.72, .20)).normalized()
    eye(b, p + n * .003, n, .062, .046, 8, "e_gold", "black")
    for s in (1, -1):
        ring = [(.128 + .046 * C(q), -.640, .672 + .048 * S(q)) for q in (math.radians(a) for a in range(-60, 241, 50))]
        block(b, [(x, y - .010, z) for x, y, z in ring] + [(x, y + .034, z) for x, y, z in ring] + [(.090, -.62, .61), (.15, -.62, .60)], DARK, "Head", side=s, shade=.44, name="ear")
        block(b, [(.130 + (x - .128) * .62, y - .019, .672 + (z - .672) * .62) for x, y, z in ring] + [(.130 + (x - .128) * .62, y + .01, .672 + (z - .672) * .62) for x, y, z in ring], PALE, "Head", side=s, shade=.44, name="ear")
        for y, z, L, d in ((-.68, .50, .15, (.50, .85, -.10)), (-.72, .45, .14, (.40, .75, -.45))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .090, .024, PALE, "Head", lift=.40, shade=.42)
