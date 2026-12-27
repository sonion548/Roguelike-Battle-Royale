"""More normal animals of the low tiers: dust hare, river otter, thistle hedgehog, moss toad. Legs after the plan in small.py."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, TAU, sweep, hull, kit, block, eye, fang, claw, tuft, fur, paint, leg, toes, even, grow, drop
from wild import row, ragged, sign
from small import LEGS, legs, feet, nose, lips, round_ear, moved

LEGS |= {
    "dust_hare": dict(fore=(.60, .92, -.040, -.14), hind=(.80, 1.22, .000, .29)),
    "river_otter": dict(fore=(.42, 1.34, -.022, -.24, .032), hind=(.46, 1.02, -.020, .26, .013)),
    "thistle_hog": dict(fore=(.34, 1.05, -.018, -.17), hind=(.36, 1.05, -.012, .17)),
    "moss_toad": dict(fore=(.50, 1.25, .060, -.18), hind=(.52, 1.45, .110, .17)),
}


# ------------------------------------------------------------------------------------------------ hare

def dust_hare(true=False):
    """The one idea: a spring. Hips higher than the shoulders, very large hind feet and ears that stream behind it like two flags."""
    COAT, DARK, PALE = "sand", "cloth_brown", "cloth_white"
    F = Flesh("dust_hare")
    F.mass([(0, .36, .52, .120, .130), (0, .22, .57, .160, .175), (0, .04, .53, .140, .155), (0, -.12, .50, .124, .155), (0, -.22, .54, .110, .135)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.21, .57, .100, .115), (0, -.28, .65, .088, .094), (0, -.32, .70, .082, .084)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .39, .58, .050, .050), (0, .46, .65, .056, .060), (0, .47, .72, .034, .036)], ["Hips", "Tail1", "Tail2"], .03)
    legs(F, "dust_hare", paws=False)
    F.mass([(.095, .30, .52, .070, .120), (.135, .20, .42, .072, .130), (.135, .13, .35, .052, .080)], [{"Hips": .5, "LeftUpperLeg": .5}, "LeftUpperLeg", "LeftUpperLeg"], .05)  # the spring: big round thighs
    x, y, _ = moved((.160, .375, 0), LEGS["dust_hare"]["hind"], .40)
    F.mass([(x, y + .05, .055, .040, .046), (x, y - .06, .046, .050, .042), (x, y - .15, .036, .056, .032)], "LeftFoot", .025)  # the long sole
    tips = [(a, d, "LeftFoot", .024) for a, d in toes(F, x, y - .13, .044, "LeftFoot", .024, .070)]
    x, y, _ = moved((.160, -.220, 0), LEGS["dust_hare"]["fore"], -.20)
    tips += [(a, d, "LeftHand", .018) for a, d in toes(F, x, y, .036, "LeftHand", .018, .068)]
    F.skin(1150, cell=.0092, dense=lambda P: np.where(P[:, 2] < .10, .6, 0))
    F.zone("pale", lambda P: np.where(P[:, 1] < .40, row(P, [-.36, -.24, -.10, .10, .30], [.66, .50, .42, .44, .47]) + .010 * np.sin(P[:, 1] * 44) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .055), -1) - np.where(P[:, 2] < .36, 9 * np.maximum(0, np.abs(P[:, 0]) - .09), 0))
    F.zone("boot", lambda P: np.where(np.abs(P[:, 0]) > .05, .15 + .02 * np.cos(P[:, 1] * 50) - P[:, 2], -1))
    F.zone("tail", lambda P: P[:, 1] - .425 - .05 * np.abs((P[:, 0] * 14 + P[:, 2] * 9) % 1 - .5) * 2)
    F.put({"": COAT, "pale": PALE, "boot": PALE, "tail": "cloth_white"}, shade={"": .34, "pale": .46, "boot": .42, "tail": .5}, angle=15, grad=("z", -.10, .10))
    b = F.b
    feet(b, tips)
    sign(F, (((.17, .60), (.10, .46)), ((.24, .60), (.17, .44)), ((.31, .58), (.24, .44))), .030)
    for i, y in enumerate((-.22, -.13, -.04, .05, .14, .23, .32)):
        for a in ((0, 38) if i % 2 else (18, 56)):
            fur(F, y, .53, a, (.1 * S(math.radians(a)), .95, -.12), .125, .085, DARK if a < 30 else COAT, T=.016, lift=.20, shade=.50 if a < 30 else .30)
    for y, z, a, L in ((-.26, .60, 148, .11), (-.24, .56, 166, .12), (-.20, .52, 180, .12), (-.30, .66, 128, .10)):
        fur(F, y, z, a, (-.1 if a < 170 else 0, .25, -1), L, .070, PALE, tilt=1.1, lift=.28, shade=.48)
    for q in range(6):  # the tail: a white puff
        o = V((S(TAU * q / 6), .35, C(TAU * q / 6)))
        p, n = F.hit(V((0, .47, .67)) + o * .2, -o)
        tuft(F, p, n, (o.x * .3, .3, .9), .10, .070, .020, "cloth_white", "Tail2", lift=.45, shade=.55)
    for x, z, L, c in ((0, .53, .10, "cloth_white"), (.045, .55, .10, "cloth_white"), (.070, .51, .10, "cloth_white"), (.055, .46, .09, "cloth_white"), (.115, .50, .11, COAT), (.125, .43, .10, COAT)):  # a ragged edge around the white rump, fur on the thighs
        for s in ((1, -1) if x else (1,)):
            p, n = F.hit((s * x, 1, z), (0, -1, 0))
            tuft(F, p, n, (s * x * 9, .4, -.7 if z < .54 else .3), L, .060, .016, c, F.weight(p), lift=.26, shade=.48 if c != COAT else .30)
    H = Flesh("head", b)
    H.mass([(0, -.35, .750, .078, .080), (0, -.42, .785, .094, .090), (0, -.485, .778, .088, .086), (0, -.535, .742, .068, .064), (0, -.566, .728, .050, .048)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.028, -.555, .714, .034, .034), (.060, -.47, .735, .044, .048)], "Head", .02)
    H.mass([(.044, -.525, .818, .030, .018), (.070, -.48, .826, .030, .020)], "Head", .02)
    H.skin(440, cell=.0072)
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.65, -.55, -.48, -.36], [.722, .716, .730, .71]) - P[:, 2])
    H.put({"": COAT, "mask": PALE}, shade={"": .36, "mask": .46}, angle=15, grad=("z", -.07, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.46, .690, .050, .026), (0, -.51, .676, .038, .020), (0, -.546, .675, .026, .014)], "Jaw", .01, 4)
    J.skin(110, cell=.0070)
    J.put(PALE, shade=.42, angle=15, grad=("z", -.05, .05))
    nose(b, -.632, .738, .78, "flesh")
    lips(b, (-.49, .705), (-.568, .694), .046, .026)
    block(b, [(-.004, -.608, .722), (.004, -.608, .722), (-.004, -.590, .690), (.004, -.590, .690), (0, -.57, .71)], "black", "Head", shade=.3, ao=.3)
    block(b, [(.002, -.580, .702), (.016, -.576, .702), (.002, -.574, .664), (.015, -.571, .666), (.008, -.56, .69)], "bone", "Head", shade=.62, name="tooth")
    p, _ = H.hit((.32, -.66, .790), (-.62, .42, 0))
    n = V((.80, -.58, .14)).normalized()
    eye(b, p - n * .011, n, .062, .058, 10, "thatch", "black", round_=.36, lid=COAT)
    for s in (1, -1):
        # ears: longer than the head, laid back, black at the ends
        R = [V((s * x, y, z)) for x, y, z in ((.034, -.415, .850), (.052, -.385, .950), (.088, -.300, 1.075), (.112, -.190, 1.165), (.118, -.120, 1.195))]
        w = [(.030, .018), (.050, .020), (.056, .018), (.040, .014), (.002, .002)]
        b.add(sweep(R[:4], w[:3] + [(.040, .014)], n=6, up=(s * .5, -.8, .3)), COAT, "Ears", shade=.34, angle=20, name="ear")
        b.add(sweep(R[3:], [(.041, .015), (.002, .002)], n=6, up=(s * .5, -.8, .3)), "cloth_black", "Ears", shade=.50, angle=20, name="ear")
        o = V((s * .008, -.013, .008))
        b.add(sweep([R[0].lerp(R[1], .3) + o, R[1] + o, R[2] + o, R[3] + o * .8], [(.014, .010), (.032, .010), (.036, .010), (.004, .004)], n=5, up=(s * .5, -.8, .3)), "skin_2", "Ears", shade=.46, angle=20, name="ear")
        for y, z, L, d in ((-.42, .745, .075, (.35, .55, -.8)), (-.45, .725, .07, (.3, .4, -.9))):
            p, n = H.hit((s * .4, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .056, .016, PALE, "Head", lift=.34, shade=.50)
    for x, y in ((.022, -.47), (-.022, -.47), (0, -.42), (.050, -.40), (-.050, -.40), (0, -.38)):
        p, n = H.hit((x, y, 2), (0, 0, -1))
        tuft(H, p, n, (x * 8, 1, 0), .08, .040, .012, DARK, "Head", lift=.3, shade=.50)
    grow(b, ("Head", "Jaw", "Ears"), (0, -.36, .74), 1.18, move=(0, .085, -.045))
    even(b, .03)
    return b


# ------------------------------------------------------------------------------------------------ otter

def river_otter(true=False):
    """The one idea: a long slide. One smooth line from the flat head to the thick rudder of a tail, wet and shiny dark above, cream below."""
    COAT, DARK, PALE = "dirt", "bark_dark", "cloth_cream"
    F = Flesh("river_otter")
    F.mass([(0, .38, .245, .092, .098), (0, .24, .308, .112, .108), (0, .04, .298, .128, .128), (0, -.18, .285, .114, .122), (0, -.28, .310, .108, .110)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .05, 5)
    F.mass([(0, -.28, .320, .102, .106), (0, -.39, .385, .090, .092), (0, -.45, .420, .086, .084)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .38, .240, .102, .088), (0, .54, .195, .104, .078), (0, .70, .175, .094, .054), (0, .84, .185, .066, .034), (0, .905, .198, .050, .028), (0, .945, .206, .026, .017)], ["Hips", "Tail1", "Tail1", "Tail2", "Tail2", "Tail2"], .04)
    tips = legs(F, "river_otter")
    F.skin(1100, cell=.0080, dense=lambda P: np.where(P[:, 2] < .06, .6, 0))
    F.zone("pale", lambda P: np.where(P[:, 1] < .42, row(P, [-.50, -.36, -.24, .0, .20, .42], [.42, .36, .270, .225, .220, .20]) + .008 * np.sin(P[:, 1] * 40) - P[:, 2], -1) - np.where(P[:, 2] < .19, 9 * np.maximum(0, np.abs(P[:, 0]) - .075), 0))
    F.zone("dark", lambda P: np.maximum(np.where(P[:, 1] < .5, P[:, 2] - row(P, [-.45, -.28, .04, .24, .42], [.49, .385, .385, .400, .345]) + .022 * np.abs((P[:, 1] * 9) % 1 - .5) * 2, -1), np.maximum(P[:, 1] - .72 - .06 * (np.abs((np.arctan2(P[:, 0], P[:, 2] - .185) / TAU * 5) % 1 - .5) * 4 - 1), np.where((P[:, 1] > .38) & (P[:, 2] > .19), .030 + .012 * np.sin(P[:, 1] * 45) - np.abs(P[:, 0]), -1))))
    F.put({"": COAT, "pale": PALE, "dark": DARK}, shade={"": .60, "pale": .46, "dark": .36}, angle=17, grad=("z", -.08, .08))
    b = F.b
    feet(b, tips)
    for q, y0, y, B in ((LEGS["river_otter"]["fore"], -.20, -.255, "LeftHand"), (LEGS["river_otter"]["hind"], .40, .335, "LeftFoot")):  # webs between the toes
        x, y, _ = moved((.160, y, 0), q, y0)
        block(b, [(x - .034, y - .034, .012), (x, y - .050, .012), (x + .034, y - .034, .012), (x - .020, y + .02, .020), (x + .020, y + .02, .020), (x, y - .01, .026)], "skin_5", B, side=1, shade=.4)
        block(b, [(x - .034, y - .034, .012), (x, y - .050, .012), (x + .034, y - .034, .012), (x - .020, y + .02, .020), (x + .020, y + .02, .020), (x, y - .01, .026)], "skin_5", B.replace("Left", "Right"), side=-1, shade=.4)
    sign(F, (((.205, .305), (.165, .205)), ((.255, .30), (.215, .195)), ((.305, .285), (.265, .185))), .017)
    # wet fur: long flat locks in rows that all run backwards
    for i, y in enumerate((-.38, -.28, -.18, -.08, .02)):
        for a in ((0, 44) if i % 2 else (22, 64)):
            fur(F, y, .30 if y > -.3 else .36, a, (.06 * S(math.radians(a)), 1, -.55 if y < -.2 else -.08), .150 if y < .1 else .085, .060, DARK if a < 30 else COAT, r=.5, T=.009, lift=-.03 if y < .1 else -.06, shade=.50 if a < 30 else .62)
    for i, y in enumerate((.42, .51, .60, .69)):  # one stripe down the tail; its end stays smooth
        fur(F, y, .19, 0, (0, 1, 0), .12, .060, DARK, r=.4, T=.008, lift=.0, shade=.50)
    for y, a, L in ((.20, 48, .10), (.27, 40, .11), (.33, 58, .10)):
        fur(F, y, .27, a, (.02, 1, -.12), L, .058, COAT, r=.5, T=.010, lift=-.10, shade=.60)
    H = Flesh("head", b)
    H.mass([(0, -.44, .430, .090, .084), (0, -.52, .448, .106, .070), (0, -.60, .436, .088, .058), (0, -.635, .420, .068, .050), (0, -.660, .412, .056, .042)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.040, -.648, .404, .042, .036), (.070, -.56, .415, .038, .038)], "Head", .015)
    H.mass([(.040, -.612, .488, .030, .014), (.070, -.565, .494, .028, .014)], "Head", .015)
    H.skin(440, cell=.0072)
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.75, -.65, -.56, -.42], [.418, .414, .412, .41]) - P[:, 2])
    H.zone("dark", lambda P: np.where(P[:, 1] > -.60, .040 - np.abs(P[:, 0]) + .3 * (P[:, 2] - .50), -1))
    H.put({"": COAT, "mask": PALE, "dark": DARK}, shade={"": .60, "mask": .48, "dark": .52}, angle=16, grad=("z", -.07, .07))
    J = Flesh("jaw", b)
    J.mass([(0, -.54, .372, .068, .030), (0, -.61, .360, .052, .024), (0, -.645, .358, .038, .018)], "Jaw", .012, 4)
    J.skin(110, cell=.0072)
    J.put(PALE, shade=.44, angle=16, grad=("z", -.05, .05))
    block(b, [(.034, -.690, .446), (0, -.704, .448), (.036, -.692, .430), (.016, -.704, .414), (0, -.702, .406), (0, -.708, .432), (.030, -.65, .444), (.018, -.65, .41)], "black", "Head", shade=.45, angle=30)
    lips(b, (-.565, .386), (-.666, .376), .062, .038)
    fang(b, .026, -.668, .380, .022, .0070, "Head", out=.003, sink=.008)
    p, n = H.hit((.32, -.74, .474), (-.60, .50, 0))
    n = (n + V((.05, -.70, .05))).normalized()
    eye(b, p - n * .007, n, .050, .050, 14, "e_gold", "black", round_=.30, disc_=True, lid=DARK)
    for s in (1, -1):  # small round cups that lean back
        c, u, w, n = V((s * .080, -.480, .500)), V((s * .85, .30, .10)).normalized(), V((s * .25, .34, .90)).normalized(), V((s * .35, -.85, .30)).normalized()
        for r, d, col, sh in ((.024, .0, COAT, .50), (.015, .006, DARK, .40)):
            R = [c + (u * C(q) + w * S(q)) * r for q in (TAU * i / 8 for i in range(8))]
            b.add(hull([p + n * d for p in R] + [c + (p - c) * .7 - n * .014 for p in R] + ([c - w * .03 - n * .01] if d == 0 else [])), col, "Head", shade=sh, angle=34, name="ear")
    for s in (1, -1):  # whiskers: three stiff bristles
        for i, (dy, dz) in enumerate(((.02, .03), (.05, .0), (.08, -.03))):
            b.add(sweep([V((s * .060, -.655, .404 - i * .007)), V((s * .125, -.645 + dy * .5, .404 + dz * .6)), V((s * .180, -.620 + dy, .394 + dz))], [(.0045, .0045), (.0035, .0035), (.001, .001)], n=3), "cloth_white", "Head", shade=.7, name="fur")
        p, n = H.hit((s * .3, -.50, .43), (-s, .02, 0))
        for dz, L in ((.022, .070), (0, .088), (-.022, .066)):  # three slim locks instead of one slab
            tuft(H, p + V((0, 0, dz)), n, (s * .3, 1, -.3 + dz * 9), L, .040, .012, PALE, "Head", lift=.14, shade=.48)
    grow(b, ("Head", "Jaw"), (0, -.44, .42), 1.16)
    even(b, .03)
    return b


# ------------------------------------------------------------------------------------------------ hedgehog

def thistle_hog(true=False):
    """The one idea: a thistle on four feet. Its quills are green leaves with pale points, and purple blossoms stand between them."""
    COAT, PALE, LEAF, BLOOM = "bark_dark", "cloth_cream", "pine", "cloth_purple"
    F = Flesh("thistle_hog")
    F.mass([(0, .22, .200, .110, .105), (0, .10, .235, .165, .155), (0, -.04, .240, .165, .155), (0, -.17, .215, .118, .118)], ["Hips", "Hips", "Spine", "Chest"], .05, 5)
    F.mass([(0, -.16, .215, .105, .105), (0, -.24, .205, .088, .086)], ["Chest", {"Neck": .5, "Head": .5}], .04, 4)
    F.mass([(0, .26, .165, .030, .030), (0, .31, .140, .022, .020), (0, .345, .13, .012, .012)], ["Hips", "Tail1", "Tail2"], .02)
    tips = legs(F, "thistle_hog")
    F.skin(850, cell=.0068, dense=lambda P: np.where(P[:, 2] < .05, .6, 0))
    F.zone("pale", lambda P: np.where(P[:, 1] < .27, .165 + .010 * np.sin(P[:, 1] * 60) - P[:, 2], -1))
    F.put({"": COAT, "pale": PALE}, shade={"": .46, "pale": .40}, angle=16, grad=("z", -.06, .06))
    b = F.b
    feet(b, tips, "bone")
    sign(F, (((.10, .235), (.06, .135)), ((.145, .23), (.105, .13)), ((.19, .22), (.15, .125))), .021)
    # leaves of the thistle in seven rings; the lowest lie flat, the upper ones stand
    for i, y in enumerate(np.linspace(-.235, .25, 10)):
        y = float(y)
        for j, a in enumerate((0, 30, 60, 86) if i % 2 else (15, 45, 74)):
            q = math.radians(a)
            L = .150 * (1.12 - .28 * a / 90) * (1.08 if (i + j) % 3 else .90) * float(np.interp(y, [-.23, -.05, .2, .25], [.80, 1.05, 1.0, .85]))
            fur(F, y, .225 - .03 * max(0, y - .15) / .1, a, (.62 * S(q), .55 + .7 * (y + .2), .55 * C(q) - 2.0 * max(0, y - .16)), L, .066, LEAF if (i + j) % 2 else "moss", r=.4, T=.017, lift=.62 if a < 70 else .42, tip="cloth_cream", cut=.52, shade=.44 + .06 * (j % 2))
    for y, a, l in ((-.215, 0, .10), (-.225, 26, .10), (-.225, 52, .095), (-.215, 76, .08)):  # nape and shoulders
        fur(F, y, .215, a, (.45 * S(math.radians(a)), .8, .35 * C(math.radians(a))), l, .058, "moss" if a in (0, 52) else LEAF, r=.4, T=.016, lift=.45, tip="cloth_cream", cut=.52, shade=.48)
    for x, z, L in ((-.105, .265, .11), (-.05, .285, .12), (0, .290, .12), (.05, .285, .12), (.105, .265, .11), (-.085, .205, .09), (-.03, .215, .10), (.03, .215, .10), (.085, .205, .09)):  # rump
        p, n = F.hit((x, 1, z), (0, -1, 0))
        tuft(F, p, n, (x * 4, .5, -1), L, .062, .016, LEAF if z > .25 else "moss", F.weight(p), lift=.42, tip="cloth_cream", cut=.52, shade=.46)
    # five blossoms: a green cup with a purple brush
    for x, y, h, k in ((0, -.03, .175, 1.15), (.095, .055, .15, .95), (-.085, -.085, .14, .90), (-.095, .115, .15, .95), (.030, .165, .155, 1.0)):
        p, n = F.hit((x, y, 1), (0, 0, -1))
        d = (n + V((0, .22, .5))).normalized()
        o = p + d * h * .62
        b.add(sweep([p - d * .02, o], [(.011, .011), (.010, .010)], n=5), "leaf_dark", F.weight(p), shade=.42, name="fur")
        b.add(sweep([o - d * .006, o + d * .020 * k, o + d * .044 * k], [(.012 * k, .012 * k), (.030 * k, .030 * k), (.022 * k, .022 * k)], n=7), "leaf", F.weight(p), shade=.50, angle=30, name="furtip")
        u = d.orthogonal().normalized(); w = d.cross(u)
        for q in range(8):
            r = u * C(TAU * q / 8) + w * S(TAU * q / 8)
            b.add(sweep([o + d * .034 * k + r * .010 * k, o + d * .066 * k + r * .026 * k, o + d * .092 * k + r * .046 * k], [(.013 * k, .009), (.012 * k, .008), (.002, .002)], n=4, up=r), BLOOM if q % 2 else "petal_violet", F.weight(p), shade=.58, angle=20, name="furtip")
        b.add(sweep([o + d * .034 * k, o + d * .085 * k], [(.018 * k, .018 * k), (.006, .006)], n=6), "petal_pink", F.weight(p), shade=.5, angle=30, name="furtip")
    H = Flesh("head", b)
    H.mass([(0, -.23, .205, .086, .084), (0, -.29, .208, .080, .076), (0, -.345, .190, .052, .050), (0, -.400, .180, .028, .028), (0, -.430, .182, .020, .020)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .015, 4)
    H.mass([(.050, -.30, .182, .034, .036)], "Head", .02)
    H.skin(330, cell=.0060)
    H.zone("mask", lambda P: np.abs(P[:, 0]) * .55 + .030 - np.maximum(0, P[:, 1] + .31) * 1.2 - np.maximum(0, .036 - np.abs(P[:, 0])) * 0 - .014)
    H.put({"": COAT, "mask": PALE}, shade={"": .46, "mask": .44}, angle=16, grad=("z", -.05, .05))
    J = Flesh("jaw", b)
    J.mass([(0, -.30, .152, .042, .020), (0, -.36, .148, .026, .014), (0, -.395, .152, .016, .010)], "Jaw", .01, 4)
    J.skin(80, cell=.0060)
    J.put(PALE, shade=.38, angle=16, grad=("z", -.03, .03))
    nose(b, -.468, .186, .62, "black")
    lips(b, (-.32, .164), (-.415, .162), .036, .014)
    p, _ = H.hit((.24, -.46, .225), (-.62, .46, 0))
    n = V((.66, -.72, .20)).normalized()
    eye(b, p - n * .010, n, .044, .042, 8, "bark", "black", round_=.36, lid=COAT)
    round_ear(b, .066, -.262, .272, .026, COAT, "flesh", .016)
    for x, L in ((0, .10), (.030, .095), (-.030, .095), (.058, .08), (-.058, .08)):  # a fringe of leaves over the brow
        p, n = H.hit((x, -.285, 1), (0, 0, -1))
        tuft(H, p, n, (x * 6, 1, 0), L, .048, .014, "moss" if x else LEAF, "Head", lift=.62, tip="cloth_cream", cut=.55, shade=.48)
    grow(b, ("Head", "Jaw"), (0, -.23, .205), 1.18)
    even(b, .03)
    return b


# ------------------------------------------------------------------------------------------------ toad

def moss_toad(true=False):
    """The one idea: a stone from the forest floor that croaks. Wide mouth, a large pale throat, a cushion of moss with small white flowers."""
    COAT, DARK, PALE = "moss", "bark_dark", "sand"
    F = Flesh("moss_toad")
    F.mass([(0, .28, .200, .130, .110), (0, .16, .290, .230, .190), (0, -.02, .340, .265, .225), (0, -.17, .355, .250, .205), (0, -.25, .355, .225, .175)], ["Hips", "Hips", "Spine", "Chest", {"Neck": .5, "Head": .5}], .06, 5)
    F.mass([(0, .16, .30, .20, .17), (0, .24, .25, .17, .13)], "Hips", .08)  # fills the crease between the thighs
    F.mass([(.150, .13, .230, .110, .140), (.215, .04, .150, .080, .095)], [{"Hips": .5, "LeftUpperLeg": .5}, "LeftUpperLeg"], .05)  # folded thighs
    F.mass([(0, .27, .21, .05, .05), (0, .31, .19, .024, .024), (0, .325, .18, .012, .012)], ["Hips", "Tail1", "Tail2"], .03)
    legs(F, "moss_toad", paws=False)
    tips = []
    for q, y0, y, B in ((LEGS["moss_toad"]["fore"], -.20, -.22, "LeftHand"), (LEGS["moss_toad"]["hind"], .40, .375, "LeftFoot")):
        x, y, _ = moved((.160, y, 0), q, y0)
        F.mass([(x, y + .02, .045, .046, .036), (x, y - .045, .034, .048, .028)], B, .02)
        tips += [(a, d, B, .019) for a, d in toes(F, x, y, .045, B, .019, .105 if B == "LeftHand" else .135, angles=(-38, 0, 38))]
    F.skin(1250, cell=.0096, dense=lambda P: np.where(P[:, 2] < .06, .6, 0))
    F.zone("belly", lambda P: np.where(P[:, 1] < .30, .235 + .012 * np.sin(P[:, 1] * 36) - P[:, 2], -1) - np.where(P[:, 2] < .20, 9 * np.maximum(0, np.abs(P[:, 0]) - .15), 0))
    F.zone("warm", lambda P: np.where(np.abs(P[:, 0]) > .12, .15 + .05 * np.abs((P[:, 1] * 11 + P[:, 0] * 6) % 1 - .5) * 2 - P[:, 2], -1))
    F.put({"": COAT, "belly": PALE, "warm": DARK}, shade={"": .30, "belly": .46, "warm": .62}, angle=18, grad=("z", -.10, .10))
    b = F.b
    sign(F, (((.10, .30), (.05, .17)), ((.155, .29), (.105, .16)), ((.21, .27), (.16, .15))), .028)
    # round pads at the ends of the toes
    for t, d, B, r in tips:
        for s in (1, -1):
            c = V((s * t.x, t.y, r * .7)) + V((s * d.x, d.y, 0)) * r * .15
            b.add(hull([c + V((r * 1.25 * C(q), r * 1.25 * S(q), z)) for q in (TAU * i / 7 for i in range(7)) for z in (-r * .55, r * .45)] + [c + V((0, 0, r * 1.0))]), PALE, B if s > 0 else B.replace("Left", "Right"), shade=.46, angle=30, name="paw")
    # warts and cushions of moss
    for s in (1, -1):  # the green hangs down over the brown legs in points
        for y, z, L in ((-.225, .19, .060), (-.185, .185, .085), (-.145, .19, .065), (.085, .19, .065), (.13, .185, .090), (.18, .19, .070), (.225, .195, .080)):
            p, n = F.hit((s * .8, y, z), (-s, 0, 0))
            tuft(F, p, n, (0, .1, -1), L, .056, .014, COAT, F.weight(p), lift=.08, shade=.34)
    rs = np.random.RandomState(4)
    def lump(y, a, r, col, h=.62, r0=.8, vary=.45, sides=7):
        r *= 1 - vary / 2 + vary * rs.rand()
        for s in ((1,) if a == 0 else (1, -1)):
            q = math.radians(a) * s
            o = V((S(q), 0, C(q)))
            p, n = F.hit(V((0, y, .32)) + o * r0, -o)
            u = n.orthogonal().normalized(); w = n.cross(u)
            v = [p - n * r * .3 + (u * C(t) + w * S(t)) * r * (1 + .14 * rs.rand()) for t in (TAU * i / sides for i in range(sides))] + [p + n * r * h * .62 + (u * C(t) + w * S(t)) * r * .72 for t in (TAU * (i + .5) / 6 for i in range(6))] + [p + n * r * h]
            b.add(hull(v), col, F.weight(p), shade=.46 + .12 * rs.rand(), angle=26, name="moss")
    for y, a, r, col in ((-.14, 0, .085, "leaf_dark"), (-.13, 26, .080, "leaf"), (-.03, 12, .095, "leaf"), (-.02, 38, .080, "leaf_dark"), (.08, 0, .095, "leaf_dark"), (.08, 27, .090, "leaf"), (.09, 52, .070, "leaf_dark"), (.18, 14, .085, "leaf"), (.19, 40, .075, "leaf_dark"), (.26, 0, .070, "leaf")):
        lump(y, a, r, col)
    for y, a, r in ((-.17, 14, .040), (-.08, 50, .045), (.02, 58, .040), (.14, 62, .050), (.25, 24, .055), (.27, 46, .045), (-.19, 34, .035)):  # the edge creeps on
        lump(y, a, r, "leaf" if y > 0 else "leaf_dark", .5)
    for x, z, r, col in ((-.055, .435, .075, "leaf"), (.045, .42, .090, "leaf_dark"), (.125, .41, .060, "leaf"), (-.135, .40, .070, "leaf_dark"), (-.145, .32, .045, "leaf"), (.150, .33, .050, "leaf_dark"), (-.09, .21, .036, "leaf"), (0, .36, .085, "leaf_dark"), (-.075, .335, .070, "leaf"), (.08, .34, .062, "leaf"), (.03, .28, .066, "leaf"), (-.04, .265, .055, "leaf_dark"), (.095, .27, .045, "leaf_dark"), (-.01, .215, .042, "leaf")):  # down the rump
        p, n = F.hit((x, 1, z), (0, -1, 0))
        u = n.orthogonal().normalized(); w = n.cross(u)
        b.add(hull([p - n * r * .3 + (u * C(t) + w * S(t)) * r for t in (TAU * i / 7 for i in range(7))] + [p + n * r * .35 + (u * C(t) + w * S(t)) * r * .7 for t in (TAU * i / 6 for i in range(6))] + [p + n * r * .55]), col, F.weight(p), shade=.50, angle=26, name="moss")
    for y, a, r in ((-.09, 50, .115), (.16, 56, .125)):  # grey plates of stone look out from under the moss
        lump(y, a, r, "stone", .24, vary=.1, sides=5)
    for y, a, L in ((-.15, 8, .08), (-.05, 30, .09), (.05, 44, .08), (.12, 14, .09), (.21, 30, .09), (.24, 8, .10)):
        fur(F, y, .32, a, (.5 * S(math.radians(a)), .4, .9), L, .040, "leaf_lime", r=.8, T=.012, lift=1.1, shade=.5)
    for y, a, r in ((-.12, 62, .030), (-.04, 70, .036), (-.18, 78, .026), (.03, 80, .028), (.24, 66, .026), (-.10, 88, .022)):
        lump(y, a, r, "bark", .8)
    for x, y, h in ((.03, -.01, .10), (.10, .07, .085), (-.06, .10, .095), (-.13, .01, .08)):  # white flowers
        p, n = F.hit((x, y, 1), (0, 0, -1))
        o = p + V((x * .4, .01, h + .035))
        b.add(sweep([p - V((0, 0, .02)), o + V((0, 0, .008))], [(.007, .007), (.006, .006)], n=4), "leaf", F.weight(p), shade=.45, name="moss")
        for q in range(5):
            r = V((C(TAU * q / 5), S(TAU * q / 5), .15))
            t = V((-S(TAU * q / 5), C(TAU * q / 5), 0))
            b.add(hull([o, o + r * .020 + t * .014, o + r * .020 - t * .014, o + r * .044 + t * .008, o + r * .044 - t * .008, o + r * .025 - V((0, 0, .008))]), "cloth_white", F.weight(p), shade=.6, angle=30, name="moss")
        b.add(hull([o + V((.012 * C(TAU * q / 5), .012 * S(TAU * q / 5), .004)) for q in range(5)] + [o + V((0, 0, .016))]), "petal_yellow", F.weight(p), shade=.5, angle=30, name="moss")
    H = Flesh("head", b)
    H.mass([(0, -.22, .400, .215, .130), (0, -.32, .405, .205, .105), (0, -.42, .390, .160, .078), (0, -.475, .380, .110, .056)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head"], .03, 4)
    H.mass([(.125, -.330, .490, .066, .062)], "Head", .03)  # the domes of the eyes
    H.skin(480, cell=.0085)
    H.put(COAT, shade=.32, angle=18, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.22, .275, .185, .080), (0, -.32, .270, .180, .070), (0, -.42, .285, .135, .046), (0, -.465, .295, .090, .030)], "Jaw", .02, 4)
    J.skin(260, cell=.0085)
    J.put(PALE, shade=.50, angle=18, grad=("z", -.07, .07))
    block(b, [(.196, -.255, .335), (.180, -.355, .326), (.110, -.465, .330), (0, -.505, .332), (.190, -.255, .312), (.170, -.355, .305), (.100, -.455, .315), (0, -.490, .318), (0, -.25, .322)], "black", "Head", shade=.30, ao=.3)
    p, _ = H.hit((.40, -.62, .505), (-.60, .62, 0))
    n = V((.62, -.76, .18)).normalized()
    eye(b, p - n * .006, n, .088, .080, 6, "e_gold", "black", round_=.30, lid=COAT)
    for s in (1, -1):
        block(b, [(.026, -.520, .398), (.040, -.515, .400), (.030, -.518, .386), (.034, -.50, .392)], "black", "Head", side=s, shade=.3)
    grow(b, ("Head", "Jaw"), (0, -.22, .36), 1.08)
    even(b, .03)
    return b
