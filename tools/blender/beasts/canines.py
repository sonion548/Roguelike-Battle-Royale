"""Dogs and their kin. Normal animals: no plates, but thick locks of fur, markings, paint and a bone charm of the Beastcaller."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, sweep, hull, kit, block, band, eye, fang, claw, tuft, fur, paint, grow, leg, toes, drop, Geo


def scrub_hound(true=False):
    """The one idea: a mane like dry scrub, dark at the root and straw at the tips, that stands up over the shoulders."""
    COAT, PALE, DARK, STRAW = "leather", "cloth_cream", "bark_dark", "straw"
    F = Flesh("scrub_hound")
    F.mass([(0, .44, .72, .105, .115), (0, .26, .70, .118, .118), (0, .06, .67, .138, .165), (0, -.14, .68, .172, .215), (0, -.29, .75, .138, .180)], ["Hips", {"Hips": .4, "Spine": .6}, {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .06, 5)
    F.mass([(0, -.28, .80, .118, .150), (0, -.40, .92, .100, .120), (0, -.48, 1.00, .092, .100)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(0, .47, .750, .058, .060), (0, .62, .82, .054, .057), (0, .78, .930, .056, .060), (0, .88, 1.05, .030, .032)], ["Hips", "Tail1", {"Tail1": .4, "Tail2": .6}, "Tail2"], .04, 4)
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.095, -.22, .72, .070, .140), (.140, -.19, .55, .066, .098), (.152, -.095, .435, .050, .064)],
        [(.152, -.090, .430, .049, .060), (.158, -.145, .29, .045, .052), (.158, -.200, .130, .033, .037)], [(.158, -.200, .125, .035, .038), (.160, -.220, .070, .052, .046)]))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.085, .40, .68, .078, .135), (.138, .33, .53, .078, .128), (.150, .235, .405, .050, .068)],
        [(.150, .240, .400, .048, .064), (.156, .375, .285, .036, .044), (.158, .435, .205, .030, .037)], [(.158, .435, .205, .032, .038), (.160, .400, .105, .032, .035), (.161, .375, .065, .047, .042)]))
    tips = [(t, d, "LeftHand") for t, d in toes(F, .160, -.220, .052, "LeftHand", .026, .098)] + [(t, d, "LeftFoot") for t, d in toes(F, .161, .375, .050, "LeftFoot", .024, .090)]
    F.skin(1350, cell=.0095, dense=lambda P: np.where(P[:, 2] < .11, .75, 0))
    F.zone("pale", lambda P: np.where(P[:, 1] < .48, np.interp(P[:, 1], [-.45, -.30, -.10, .10, .30, .48], [.84, .66, .56, .555, .62, .60]) + .012 * np.sin(P[:, 1] * 45) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .075), -1) - np.where(P[:, 2] < .52, 9 * np.maximum(0, np.abs(P[:, 0]) - .138), 0))  # legs: pale only on the inside
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .09), .25 - P[:, 2] + .045 * np.cos(math.tau * (P[:, 1] + .165) / .105), -1))  # two points in front and behind
    F.put({"": COAT, "pale": PALE, "sock": DARK}, shade={"": .40, "pale": .40, "sock": .42}, angle=14, grad=("z", -.10, .08))
    b = F.b
    for s in (1, -1):  # the Beastcaller's sign: three strokes of paint on the haunch
        for i, y in enumerate((.300, .365, .430)):
            paint(F, (y + .035, .720 - .02 * abs(i - 1)), (y - .045, .575 + .02 * abs(i - 1)), .034, "cloth_teal", bow=.012, side=s)
    # ---- the mane: three rows round the neck, a crest over the shoulders that runs out on the back
    for y, z, rows, L, W, tl in ((-.42, .95, (0, 34, 68, 104, 140), .150, .100, -.75), (-.32, .86, (17, 52, 88, 126), .190, .120, -.65), (-.22, .80, (0, 34, 70), .215, .130, -.35)):
        for i, a in enumerate(rows):  # dry scrub: long and short locks beside each other, every third one dark to the end
            k = (1.28, .84, 1.06, .72, 1.18)[(i * 2 + round(-y * 10)) % 5]
            fur(F, y, z, a, (.10 * S(math.radians(a)), .85, .10 if a < 80 else -.75), L * k * (1.15 if a < 40 else .95), W, DARK, tilt=tl, T=.020, lift=.62 if a < 40 else .30, tip=STRAW if a < 40 and y < -.3 else None, cut=.45, shade=.40 + .05 * (i % 2))
            fur(F, y + .025, z - .01, a + 13, (.16 * S(math.radians(a)), .85, .02 if a < 80 else -.85), L * k * .66, W * .62, DARK if i % 2 else COAT, tilt=tl, T=.017, lift=.42, shade=.46)
    for y, L, a in ((-.11, .19, 0), (-.03, .15, 14), (.05, .14, 0), (.13, .115, 12), (.21, .10, 0)):
        fur(F, y, .70, a, (0, 1, 0), L, .095, DARK, lift=.55 if a == 0 else .40, tip=None, shade=.42)
    # chest bib, elbows, breeches, tail brush
    for y, z, a, L in ((-.31, .75, 146, .13), (-.29, .71, 160, .14), (-.25, .66, 180, .15)):  # a V down the chest
        fur(F, y, z, a, (-.18 if a < 170 else 0, .25, -1), L, .080, PALE, tilt=1.2, lift=.28, shade=.44)
    for s in (1, -1):
        L_ = "Left" if s > 0 else "Right"
        for y, z, L, bone, col in ((.43, .56, .12, "UpperLeg", COAT), (.41, .47, .10, "UpperLeg", COAT), (-.075, .46, .085, "LowerArm", COAT)):
            p, n = F.hit((s * .145, y + (.5 if bone == "UpperLeg" else .13), z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), L, .070, .022, col, L_ + bone, lift=.45, shade=.40)
    for i, (y, z, L) in enumerate(((.55, .785, .13), (.65, .84, .19), (.75, .905, .24), (.83, .985, .28))):
        for a in (0, 90, 180, 270):
            q = math.radians(a + 45 * (i % 2))
            o = V((S(q), -.6 * C(q), .8 * C(q)))
            p, n = F.hit(V((0, y, z)) + o * .3, -o)
            tuft(F, p, n, (0, .75 if i < 2 else .45, .66 if i < 2 else .90), L * .85, .098, .030, COAT if i < 2 else DARK, F.weight(p), lift=.24, tip=STRAW if i == 3 and a == 0 else None, cut=.45, shade=.38 + .05 * (a % 180 == 0))
    b.add(sweep([(0, .84, 1.00), (0, .94, 1.12), (0, .99, 1.22), (0, 1.0, 1.31)], [.050, .046, .034, .004], n=7), DARK, "Tail2", shade=.40, angle=20, name="fur")  # core of the brush
    hound_head(b, COAT, PALE, DARK, STRAW)
    grow(b, ("Head", "Jaw"), (0, -.50, 1.0), 1.15)
    for t, d, B in tips:
        claw(b, t + d * .014, d, .034, .0125, "coal", B)
    # rope with three teeth
    band(F, (0, -.375, .885), (0, -.75, .66), -180, 180, .034, .030, "leather_dark", n=12, thick=.016, shade=.45, bone="Neck", name="strap", far=.5)
    for x, L in ((0, .110), (.055, .062), (-.055, .062)):
        p, n = F.hit((x, -1.4, .81), (0, 1, 0))
        q = p + n * .017
        b.add(sweep([q + V((0, 0, .025)), q + V((x * .2, -.012, -L * .5)), q + V((x * .3, .004, -L))], [(.014, .012), (.012, .011), (.001, .001)], n=5), "bone", "Neck", shade=.6, angle=16, name="strap")
    even(b, .07)
    return b


def hound_head(b, COAT, PALE, DARK, STRAW):
    H = Flesh("head", b)
    H.mass([(0, -.47, 1.015, .098, .100), (0, -.555, 1.050, .130, .112), (0, -.645, 1.040, .124, .100), (0, -.73, 1.005, .086, .076), (0, -.82, .985, .068, .064), (0, -.885, .980, .058, .055)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .025, 4)
    H.mass([(.085, -.545, .995, .050, .058), (.080, -.625, .985, .038, .044)], "Head", .035)
    H.mass([(.050, -.690, 1.098, .036, .026), (.078, -.640, 1.112, .036, .026)], "Head", .022)
    H.mass([(.034, -.865, .950, .024, .024), (.052, -.77, .955, .020, .022)], "Head", .016)
    H.carve([(.110, -.708, 1.058, .034, .030)], .018)
    H.skin(560, cell=.0078)
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.95, -.75, -.66, -.55, -.45], [.985, .985, 1.010, .975, .93]) - P[:, 2])
    H.zone("top", lambda P: np.minimum(P[:, 2] - np.interp(P[:, 1], [-.95, -.72, -.66, -.45], [1.012, 1.062, 1.128, 1.06]), .030 + .5 * np.maximum(0, P[:, 1] + .74) - np.abs(P[:, 0])))
    H.put({"": COAT, "mask": PALE, "top": DARK}, shade={"": .42, "mask": .44, "top": .44}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.575, .925, .072, .040), (0, -.70, .890, .056, .032), (0, -.83, .862, .042, .025), (0, -.865, .856, .034, .022)], "Jaw", .02, 4)
    J.skin(200, cell=.0078)
    J.put(PALE, shade=.40, angle=15, grad=("z", -.06, .05))
    # nose, mouth, tongue over the side, teeth
    block(b, [(.026, -.925, 1.012), (.034, -.930, .992), (.018, -.950, .980), (0, -.955, 1.004), (0, -.925, 1.024), (0, -.94, .968), (.028, -.900, 1.006)], "black", "Head", shade=.45)
    block(b, [(.056, -.62, .945), (.044, -.80, .938), (.030, -.89, .940), (0, -.62, .93), (0, -.90, .945)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    b.add(kit.patch(lambda u, v: V(((u - .5) * .062 * (1 - .35 * v * v) + .012 * v, -.66 - .235 * v, .925 - .018 * v - .068 * max(0, v - .72) / .28 + .006 * abs(2 * u - 1))), 2, 4, .012, 0, out=(0, -.3, 1)), "petal_pink", "Jaw", shade=.42, angle=20, ao=.3, name="mouth")
    fang(b, .036, -.872, .946, .046, .0115, "Head", out=.004, sink=.010)
    for y, x in ((-.800, .046), (-.750, .050)):
        fang(b, x, y, .944, .022, .010, "Head", sink=.008)
    fang(b, .030, -.850, .876, .040, .0105, "Jaw", up=True, out=.004, sink=.008)
    # eyes: amber, under a dark brow
    p, _ = H.hit((.30, -.90, 1.052), (-.55, .55, 0))
    n = V((.70, -.70, .12)).normalized()
    eye(b, p + n * .003, n, .070, .044, 14, "e_yellow", "black")
    for s in (1, -1):
        block(b, [(.026, -.742, 1.072), (.058, -.728, 1.066), (.104, -.690, 1.086), (.122, -.640, 1.104), (.030, -.715, 1.098), (.086, -.670, 1.122), (.112, -.610, 1.124), (.060, -.66, 1.11)], DARK, "Head", side=s, shade=.46)
        # ears: large, thick at the root; the left one is torn
        e0, tip = [(.030, -.565, 1.140), (.112, -.520, 1.100), (.085, -.600, 1.115), (.066, -.500, 1.115)], (.150, -.500, 1.345)
        mid = [(.066, -.580, 1.245), (.158, -.515, 1.215), (.110, -.500, 1.240)]
        ear = [V(q) for q in e0 + mid]
        if s < 0:
            block(b, ear + [V(tip)], COAT, "Head", side=s, shade=.40, name="ear")
        else:
            block(b, ear + [V((.095, -.545, 1.320)), V((.120, -.520, 1.275))], COAT, "Head", side=s, shade=.40, name="ear")
            block(b, [(.118, -.550, 1.215), (.158, -.518, 1.212), (.172, -.505, 1.300), (.130, -.515, 1.235), (.128, -.505, 1.200)], COAT, "Head", side=s, shade=.43, name="ear")
        block(b, [(.052, -.596, 1.150), (.100, -.578, 1.125), (.074, -.592, 1.235), (.130, -.558, 1.215), (.116, -.550, 1.275 if s < 0 else 1.225), (.09, -.56, 1.18)], "flesh", "Head", side=s, shade=.32, name="ear")
        # cheek ruff
        for y, z, L, d in ((-.545, 1.020, .135, (.55, .75, .0)), (-.560, .965, .125, (.45, .70, -.45)), (-.60, .930, .095, (.30, .55, -.75))):
            p, n = H.hit((s * .5, y - .05, z), (-s, .05, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .078, .022, PALE if z < 1 else COAT, "Head", lift=.45, shade=.44)
