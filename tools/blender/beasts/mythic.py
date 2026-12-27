"""The first animals of legend: fox with nine tails, white unicorn; and the calf with three horns."""
from small import *  # noqa: F401,F403
from small import Flesh, V, np, math, S, C, TAU, sweep, hull, kit, block, eye, fang, tuft, fur, paint, leg, legs, feet, nose, lips, even, grow, drop, row, ragged, sign, LEGS, moved

LEGS |= {
    "nine_tails": dict(fore=(.94, .84, -.030, -.21), hind=(.98, .84, -.026, .32)),
    "three_horn": dict(fore=(.80, 1.72, .055, -.25), hind=(.90, 1.70, .050, .38)),
}
FAN = [(s * a, i % 2) for i, a in enumerate((0, 21, 42, 63, 84)) for s in ((1, -1) if a else (1,))]  # angle from straight up, front or back row


# ------------------------------------------------------------------------------------------------ fox

def nine_tails(true=False):
    """The one idea: nine tails that open behind it like a fan, each one ending in cold violet fire."""
    COAT, DARK, PALE, FIRE = "hair_red", "coal", "cloth_white", "crystal_violet"
    F = Flesh("nine_tails")
    F.mass([(0, .38, .71, .098, .108), (0, .24, .70, .108, .112), (0, .05, .69, .112, .128), (0, -.15, .70, .138, .175), (0, -.27, .75, .112, .150)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .05, 5)
    F.mass([(0, -.25, .78, .100, .135), (0, -.36, .90, .080, .105), (0, -.42, .99, .080, .088)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    tips = legs(F, "nine_tails")
    F.skin(1250, cell=.0095, dense=lambda P: np.where(P[:, 2] < .10, .75, 0))
    F.zone("belly", lambda P: np.where(P[:, 1] < .40, row(P, [-.42, -.28, -.05, .20, .40], [.92, .74, .60, .62, .64]) + .012 * np.sin(P[:, 1] * 45) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .060), -1) - np.where(P[:, 2] < .52, 9 * np.maximum(0, np.abs(P[:, 0]) - .10), 0))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .06, .37 - P[:, 2] + .06 * np.cos(TAU * (P[:, 1] + .165) / .10), -1))
    F.put({"": COAT, "belly": PALE, "sock": DARK}, shade={"": .46, "belly": .50, "sock": .46}, angle=15, grad=("z", -.10, .10))
    b = F.b
    feet(b, tips, "bone")
    sign(F, (((.27, .74), (.20, .60)), ((.33, .74), (.26, .58)), ((.385, .73), (.32, .58))), .030)
    # a full white chest and a ruff round the neck
    for y, z, a, L in ((-.36, .90, 118, .13), (-.34, .86, 146, .16), (-.33, .84, 180, .17), (-.28, .76, 150, .15), (-.27, .74, 180, .16), (-.23, .68, 166, .12)):
        fur(F, y, z, a, (-.10 if a < 170 else 0, .15, -1), L, .085, PALE, tilt=1.0, lift=.26, shade=.52)
    for y, z, a, L in ((-.34, .92, 0, .15), (-.33, .90, 40, .15), (-.31, .86, 78, .15), (-.24, .82, 20, .14), (-.22, .79, 58, .14)):
        fur(F, y, z, a, (.05, .9, -.35), L, .090, COAT, tilt=-.3, lift=.26, shade=.42)
    for y, a, L in ((-.12, 0, .13), (-.02, 14, .12), (.08, 0, .12), (.18, 14, .11), (.27, 0, .11)):
        fur(F, y, .70, a, (0, 1, 0), L, .085, COAT, lift=.16, shade=.38)
    for s in (1, -1):
        L_ = "Left" if s > 0 else "Right"
        for y, z, B in ((.60, .56, "UpperLeg"), (.58, .47, "UpperLeg"), (.10, .43, "LowerArm")):
            p, n = F.hit((s * .120, y, z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), .10, .065, .020, COAT, L_ + B, lift=.36, shade=.42)
    # the fan: five tails behind, four in front of them
    root = V((0, .375, .735))
    for a, front in FAN:
        q = math.radians(a)
        o, back = V((S(q), 0, C(q))), V((0, 1, 0))
        side = V((C(q), 0, -S(q)))
        k, lean = (.86, .34) if front else (1.0, .56)
        low, high = ("Tail1", "Tail2") if a == 0 else (("LeftTail", "LeftFan") if a > 0 else ("RightTail", "RightFan"))
        at = lambda r, l: root + o * r * k + back * (.05 + lean * l)  # noqa: E731
        path = [at(-.03, -.10), at(.13, .30), at(.33, .56), at(.55, .70), at(.72, .72), at(.86, .66)]
        r = [(.024, .024), (.034, .032), (.062, .050), (.082, .062), (.064, .050), (.034, .028)]
        cut = path[4]
        for m, l, e in ((2, .35, 1), (2, .8, -1), (3, .35, 0)):  # locks that stand off the tail, rooted in it
            c, along = path[m].lerp(path[m + 1], l), (path[m + 1] - path[m]).normalized()
            n = (side * e + back * (1 if e == 0 else .5)).normalized()
            n = (n - along * n.dot(along)).normalized()
            p = c + n * (.050 if e == 0 else .058)
            b.add(sweep([p - along * .05 - n * .022, p + along * .06 + n * .006, p + along * .15 + n * .034], [(.036, .016), (.030, .012), (.001, .001)], n=4, up=tuple(n)), "terracotta" if not front else COAT, high, shade=.44, angle=14, name="tail")
        col = COAT if not front else "terracotta"
        b.add(sweep(path[:5], r[:5], n=7, up=tuple(back)), col, {low: .55, high: .45}, shade=.40 if front else .46, angle=16, name="tail")
        tip = path[5] + (path[5] - path[4]) * 1.0 + V((0, -.05, 0))
        b.add(sweep([cut - (cut - path[3]) * .04, path[5], tip], [(.0635, .0495), (.040, .032), (.001, .001)], n=7, up=tuple(back)), FIRE, high, shade=.52, angle=16, name="tail")
        for i, d in enumerate((0, 90, 180, 270)):  # the colours meet in flames
            c, s_ = C(math.radians(d + 45 * front)), S(math.radians(d + 45 * front))
            n = (side * c + back * s_).normalized()
            p = cut + V((n.x * .060, n.y * .046, n.z * .060)) - o * .03
            m = p + n * .006
            b.add(hull([m + o * .05 + side * .0, p + side * s_ * .034 - back * c * .030, p - side * s_ * .034 + back * c * .030, p - o * (.11 if i % 2 else .08) + n * .010, p - n * .02]), FIRE, high, shade=.44, angle=16, name="tail")
    fox_head(b, COAT, DARK, PALE, FIRE)
    grow(b, ("Head", "Jaw"), (0, -.41, .99), 1.18)
    even(b, .03)
    return b


def fox_head(b, COAT, DARK, PALE, FIRE):
    H = Flesh("head", b)
    H.mass([(0, -.41, .99, .082, .086), (0, -.50, 1.020, .112, .096), (0, -.575, 1.010, .098, .082), (0, -.655, .975, .054, .052), (0, -.735, .955, .038, .037), (0, -.785, .950, .030, .030)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.075, -.520, .985, .044, .048), (.058, -.585, .968, .034, .036)], "Head", .025)
    H.mass([(.040, -.600, 1.062, .032, .020), (.072, -.555, 1.066, .030, .020)], "Head", .02)
    H.carve([(.078, -.640, 1.020, .030, .024)], .015)
    H.skin(540, cell=.0078)
    H.zone("mask", lambda P: row(P, [-.80, -.66, -.58, -.48], [.952, .972, .992, .985]) - P[:, 2] - .010 * np.sin(P[:, 1] * 60))
    H.put({"": COAT, "mask": PALE}, shade={"": .48, "mask": .54}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.51, .918, .060, .034), (0, -.62, .905, .042, .026), (0, -.735, .904, .025, .018), (0, -.760, .905, .020, .015)], "Jaw", .015, 4)
    J.skin(150, cell=.0078)
    J.put(PALE, shade=.48, angle=15, grad=("z", -.05, .05))
    nose(b, -.825, .957, .80)
    lips(b, (-.54, .928), (-.765, .926), .050, .024)
    fang(b, .022, -.755, .930, .030, .0085, "Head", out=.003, sink=.010)
    p, _ = H.hit((.32, -.84, 1.024), (-.58, .55, 0))
    n = V((.66, -.74, .12)).normalized()
    eye(b, p - n * .002, n, .074, .056, 18, "e_gold", "black")
    # the painted face: three strokes on the brow, one under each eye
    for x, y0, y1, w in ((0, -.655, -.525, .024), (.034, -.625, -.530, .018)):
        for s in ((1, -1) if x else (1,)):
            rows = []
            for i in range(5):
                t = i / 4
                q, m = H.hit((s * x * (1 + t * .5), y0 + (y1 - y0) * t, 2), (0, 0, -1))
                rows.append((q + m * .004, w * S(math.pi * (.08 + .84 * t))))
            b.add(sweep([r[0] for r in rows], [(max(.002, r[1] * .5), .005) for r in rows], n=4), PALE, "Head", shade=.62, angle=20, name="mark")
    for s in (1, -1):
        # tall ears, dark behind, violet light in the hollow
        e = [(.022, -.500, 1.090), (.108, -.462, 1.050), (.066, -.440, 1.075), (.052, -.492, 1.190), (.134, -.456, 1.150), (.090, -.438, 1.180)]
        block(b, e, COAT, "Head", side=s, shade=.44, name="ear")
        block(b, [(.0525, -.4915, 1.188), (.1335, -.4565, 1.148), (.090, -.4385, 1.178), (.108, -.452, 1.300)], DARK, "Head", side=s, shade=.50, name="ear")
        block(b, [(.050, -.508, 1.105), (.100, -.482, 1.080), (.070, -.505, 1.180), (.118, -.480, 1.145), (.100, -.474, 1.235), (.080, -.47, 1.12)], PALE, "Head", side=s, shade=.46, name="ear")
        for y, z, L, d, c in ((-.500, 1.005, .13, (.62, .75, .02), COAT), (-.520, .975, .14, (.52, .70, -.35), PALE), (-.560, .950, .11, (.32, .55, -.70), PALE)):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .080, .020, c, "Head", lift=.34, shade=.48)


# ------------------------------------------------------------------------------------------------ unicorn

def white_unicorn(true=False):
    """The one idea: it carries its light in the horn; mane and tail stream like water, hooves and horn are gold."""
    return horse("white_unicorn", dict(CROUP="crystal_blue", COAT="fur_white", SOCK="hair_white", BELLY="skin_pale", NOSE="skin_pale", HAIR="crystal_blue", HTIP="hair_white", GOLD="gold", EYE="crystal_blue", LID=None))


def horse(name, look, horn=True, flame=False, stars=False, wing=None, bare=False):
    """The horse body that unicorn, pegasus and kelpie share. flame: the mane stands up and blows back; stars: specks of light on the coat; wing: puts wings on it; bare: no mane (the kelpie has a fin)."""
    COAT, HAIR, HTIP, GOLD = (look[k] for k in ("COAT", "HAIR", "HTIP", "GOLD"))
    F = Flesh(name)
    F.mass([(0, .54, 1.10, .160, .170), (0, .38, 1.10, .222, .212), (0, .14, 1.07, .192, .195), (0, -.14, 1.06, .222, .240), (0, -.34, 1.12, .176, .220)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.32, 1.20, .132, .205), (0, -.46, 1.39, .108, .168), (0, -.545, 1.56, .086, .128), (0, -.585, 1.67, .078, .096)], ["Chest", "Neck", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(.150, -.32, 1.22, .050, .080), (.180, -.24, 1.06, .055, .110)], "Chest", .035)
    F.mass([(.140, .44, 1.13, .070, .080), (.165, .36, 1.00, .070, .115)], "Hips", .05)
    F.mass([(0, .62, 1.175, .042, .042), (0, .70, 1.13, .040, .040)], ["Hips", "Tail1"], .03)
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.100, -.26, 1.00, .080, .185), (.130, -.26, .78, .070, .098), (.135, -.280, .54, .052, .058)],
        [(.135, -.282, .51, .052, .058), (.135, -.272, .34, .035, .038), (.135, -.265, .18, .041, .045)], [(.135, -.265, .17, .041, .045), (.135, -.295, .085, .045, .050)]))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.095, .40, 1.03, .095, .185), (.140, .33, .85, .092, .152), (.150, .255, .72, .064, .088)],
        [(.150, .260, .71, .062, .082), (.150, .385, .575, .045, .058), (.150, .465, .475, .043, .057)], [(.150, .465, .47, .043, .057), (.150, .450, .30, .034, .039), (.150, .425, .17, .041, .045), (.150, .395, .085, .045, .050)]))
    F.skin(1600, cell=.0125, dense=lambda P: np.where((np.abs(P[:, 0]) > .08) & (P[:, 2] < .68), .5, 0))
    F.zone("sock", lambda P: np.where(P[:, 2] < .6, .30 + .05 * np.cos(P[:, 1] * 44) - P[:, 2], -1))
    F.zone("belly", lambda P: np.where(P[:, 1] > -.20, np.minimum(.900 - P[:, 2], .12 - np.abs(P[:, 0])), -1), "")
    F.zone("low", lambda P: np.where(P[:, 1] > -.44, np.minimum(row(P, [-.44, -.30, -.10, .12, .30, .45], [1.10, .96, .925, .925, .95, .90]) + ragged(P, .03) - P[:, 2], P[:, 2] - .80), -1), "")
    F.put({"": COAT, "sock": look["SOCK"], "belly": look["BELLY"], "low": COAT}, shade={"": .56, "sock": .36, "belly": .36, "low": .34}, angle=17, grad=("z", -.12, .10))
    b = F.b
    sign(F, (((.31, 1.10), (.23, .96)), ((.38, 1.09), (.30, .93)), ((.45, 1.06), (.38, .92))), .034)
    if look.get("CROUP"):  # a star on the croup, where the player looks at it from behind
        for m in range(8):
            q, L = TAU * m / 8, .150 if m % 2 == 0 else .085
            o, e, side_ = V((0, .40, 0)), V((S(q), C(q), 0)), V((C(q), -S(q), 0)) * .026
            pts = [F.top(p.y, p.x) for p in (o, o + e * L * .38 + side_, o + e * L * .38 - side_, o + e * L)]
            b.add(hull([p + n * h for p, n in pts for h in (.007, -.006)]), look["CROUP"] if m % 2 == 0 else GOLD, F.weight(pts[1][0]), shade=.56, angle=30, name="paint")
    for s in (1, -1):  # gold on the shoulder: a small sun, three rays
        for a, z_ in (((-.215, 1.165), (-.155, 1.235)), ((-.195, 1.135), (-.105, 1.150)), ((-.215, 1.105), (-.150, 1.055))):
            paint(F, a, z_, .026, GOLD, n=5, side=s, lift=.006)
        for y, z, a, L in ((-.02, 1.07, 60, .15), (.10, 1.07, 72, .14), (-.10, 1.07, 82, .15)):
            if s > 0:
                fur(F, y, z, a, (.05, .95, -.35), L, .100, COAT, r=.7, T=.012, lift=.05, shade=.50)
    # golden hooves in one piece, feathers of hair over them
    for y, B in ((-.300, "LeftHand"), (.390, "LeftFoot")):
        x = .135 if y < 0 else .150
        for s in (1, -1):
            B_ = B if s > 0 else B.replace("Left", "Right")
            ring = lambda r, f, z, dy: [(x + r * S(TAU * i / 8), y + dy - (f if C(TAU * i / 8) > 0 else r) * C(TAU * i / 8), z) for i in range(8)]  # noqa: E731
            block(b, ring(.043, .048, .105, .0) + ring(.058, .078, .004, -.006), GOLD, B_, side=s, shade=.50, name="hoof", angle=24)
            for a, L in ((180, .13), (125, .12), (-125, .12), (70, .095), (-70, .095)):
                o = V((S(math.radians(a)) * s, -C(math.radians(a)), 0))
                p, n = F.hit(V((s * x, y + (.03 if y < 0 else .035), .165)) + o * .2, -o)
                tuft(F, p, n, (o.x * .3, o.y * .3, -1), L, .055, .016, HTIP, B_, lift=.24, shade=.56)
    # the mane falls to the left, crest upright; long streaming locks
    #   each lock starts on the crest, follows the neck down in an S and lifts off it at the end
    crest = ((-.615, 1.80, .30), (-.575, 1.745, .36), (-.525, 1.68, .42), (-.47, 1.605, .46), (-.41, 1.53, .48), (-.345, 1.455, .46), (-.28, 1.385, .42), (-.21, 1.32, .34))
    if flame:
        for i, (y, z, L) in enumerate(crest):
            p, n = F.hit((.0, y + .25, z + .25), (0, -.7, -.7))
            w = F.weight(p)
            for x, k, W, c, d in ((0, 1.15, .150, HAIR, (0, .95, .75)), (.05, .92, .130, HAIR, (.40, .95, .40)), (-.05, .92, .130, HAIR, (-.40, .95, .40)), (.07, .72, .110, HTIP, (.70, .85, -.05)), (-.07, .72, .110, HTIP, (-.70, .85, -.05))):
                d = V(d).normalized()
                q = p + V((x * .7, 0, -.02 if x else 0)) - d * .04
                l, side = L * k * (1 if i % 2 else .82), n.cross(d).normalized()
                pts = [q, q + d * l * .35 + n * .02, q + d * l * .7 + V((0, .03, -.02)), q + d * l + V((0, .06, .03))]
                b.add(sweep(pts[:3], [(W * .34, .026), (W * .50, .030), (W * .32, .020)], n=5, up=tuple(n)), c, w, shade=.46 + .06 * (i % 2), angle=16, name="tail")
                b.add(sweep([pts[2].lerp(pts[1], .05), pts[3]], [(W * .33, .0205), (.002, .002)], n=5, up=tuple(n)), HTIP, w, shade=.58, angle=16, name="tail")
        crest = ()
    if bare:
        crest = ()
    for i, (y, z, L) in enumerate(crest):
        p, n = F.hit((.0, y + .25, z + .25), (0, -.7, -.7))
        w = F.weight(p)
        for s, k, col, W, sh in ((1, 1.0, HAIR if i % 3 != 1 else HTIP, .215, .62), (-1, .72, HAIR if i % 3 != 2 else HTIP, .190, .56)):
            pts, flip = [p - n * .035 + V((-s * .02, 0, 0)), p + n * .030 + V((s * .055, 0, .010))], 1 if i % 2 else -1
            for t, dy in ((.30, .02), (.55, .055), (.80, .060), (1.0, .125)):
                yy, zz = p.y + dy + .014 * flip * S(t * 6.0) - .03 * t, p.z - L * k * t
                q, _ = F.hit((s * .6, yy, zz), (-s, 0, 0))
                pts.append(V((s * (max(abs(q.x), .075) + .012 + .016 * t * t + .010 * (i % 2)), yy, zz)))
            u = (0, .1, 1)  # carried round the bend it points away from the neck, so the lock lies flat
            r = [(W * .30, .018), (W * .44, .022), (W * .46, .018), (W * .33, .015), (W * .17, .011), (.002, .002)]
            c = pts[4].lerp(pts[5], .12)
            b.add(sweep([*pts[:5], c], r[:5] + [(W * .145, .010)], n=6, up=u), col, w, shade=sh + .06 * (i % 2), angle=16, name="tail")
            b.add(sweep([pts[4].lerp(pts[5], .06), pts[5]], [(W * .155, .0105), (.002, .002)], n=6, up=u), HTIP, w, shade=.60, angle=16, name="tail")
        tuft(F, p, n, (0, .70, .55), .15, .120, .045, HAIR, w, lift=.34, shade=.54, name="tail")
    for y, z, a, L in () if flame else ((-.42, 1.18, 180, .16), (-.40, 1.14, 150, .15), (-.36, 1.02, 180, .15)):  # hair on the chest
        fur(F, y + .1, z, a, (0, .1, -1), L, .100, HTIP, tilt=1.6, lift=.18, shade=.50)
    # the tail: a fall of hair in two waves
    T = [(0, .62, 1.165), (0, .72, 1.215), (0, .83, 1.200), (0, .92, 1.120), (0, .975, .990), (0, .995, .840), (0, 1.00, .690), (0, 1.03, .550), (0, 1.09, .430)]
    r = [(.046, .044), (.062, .056), (.076, .066), (.088, .076), (.094, .080), (.088, .072), (.068, .054), (.040, .032), (.002, .002)]
    b.add(sweep(T[:4], r[:4], n=7), HAIR, {"Tail1": .9, "Tail2": .1}, shade=.44, angle=20, name="tail")
    b.add(sweep(T[3:8], r[3:8], n=7), HAIR, "Tail2", shade=.46, angle=20, name="tail")
    b.add(sweep([V(T[7]) - V((0, .004, -.012)), T[8]], [(.041, .033), r[8]], n=7), HTIP, "Tail2", shade=.60, angle=20, name="tail")
    for i, (a, k, L) in enumerate(((60, 1, .50), (-60, 1, .46), (125, 2, .52), (-125, 2, .50), (0, 2, .56), (180, 3, .44))):  # waved locks round it
        q = math.radians(a)
        o = V((S(q), C(q), 0))
        pts = []
        for j in range(6):
            t = j / 5
            m_ = V(T[k]).lerp(V(T[k + 1]), 0) if j == 0 else None
            f = k + t * L / .155
            a0 = min(7, int(f))
            c = V(T[a0]).lerp(V(T[min(8, a0 + 1)]), min(1, f - a0))
            pts.append((m_ or c) + o * (.055 + .055 * t + .022 * S(t * 7 + i)) + V((0, 0, -.02 * t)))
        B = {"Tail1": .6, "Tail2": .4} if k == 1 else "Tail2"
        u = tuple(o)
        b.add(sweep(pts[:5], [(.034, .020), (.052, .028), (.054, .028), (.046, .024), (.030, .017)], n=5, up=u), HTIP if i in (2, 5) else HAIR, B, shade=.54, angle=18, name="tail")
        b.add(sweep([pts[4].lerp(pts[3], .05), pts[5]], [(.031, .0175), (.002, .002)], n=5, up=u), HTIP, B, shade=.62, angle=18, name="tail")
    if stars:
        rs = np.random.RandomState(7)
        for i in range(26):
            y, z, sd = rs.uniform(-.42, .56), rs.uniform(.92, 1.30), 1 if i % 2 else -1
            if .18 < y < .52 and z < 1.16:
                continue  # the sign of the Beastcaller stays free
            p, n = F.hit((sd * .8, y, z), (-sd, 0, 0))
            if abs(n.x) < .3:
                continue
            r_, t = .010 + .007 * (i % 3), n.cross(V((0, 0, 1))).normalized()
            v = t.cross(n)
            b.add(hull([p + (t * C(a) + v * S(a)) * r_ * (1 if m % 2 == 0 else .45) - n * .004 for m, a in enumerate(TAU * m / 8 for m in range(8))] + [p + n * .006]), "e_gold" if i % 3 == 0 else "cloth_yellow", F.weight(p), shade=.6, angle=30, name="paint")
    if wing:
        wing(F)
    unicorn_head(b, COAT, HAIR, HTIP, GOLD, look, horn)
    grow(b, ("Head", "Jaw"), (0, -.58, 1.68), 1.10)
    even(b, .03)
    return b


def unicorn_head(b, COAT, HAIR, HTIP, GOLD, look, horn):
    H = Flesh("head", b)
    H.mass([(0, -.575, 1.68, .080, .092), (0, -.66, 1.725, .098, .104), (0, -.76, 1.685, .092, .098), (0, -.86, 1.615, .066, .072), (0, -.945, 1.560, .056, .060), (0, -.985, 1.540, .050, .050)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.056, -.665, 1.655, .044, .066), (.042, -.755, 1.612, .036, .046)], "Head", .035)  # the deep cheek of a horse
    H.mass([(.062, -.790, 1.752, .030, .020), (.080, -.735, 1.768, .030, .020)], "Head", .02)
    H.mass([(.036, -.955, 1.578, .022, .024)], "Head", .015)
    H.carve([(.094, -.795, 1.708, .026, .022)], .015)
    H.skin(540, cell=.0085)
    H.zone("nose", lambda P: -.915 - P[:, 1] + .010 * np.sin(P[:, 2] * 90))
    H.put({"": COAT, "nose": look["NOSE"]}, shade={"": .58, "nose": .40}, angle=17, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.70, 1.600, .054, .040), (0, -.81, 1.545, .044, .032), (0, -.905, 1.500, .040, .028), (0, -.945, 1.486, .032, .022)], "Jaw", .015, 4)
    J.skin(150, cell=.0085)
    J.put(look["NOSE"], shade=.46, angle=17, grad=("z", -.05, .05))
    lips(b, (-.80, 1.560), (-.985, 1.502), .040, .036)
    for s in (1, -1):
        block(b, [(.030, -1.020, 1.580), (.050, -1.000, 1.588), (.054, -1.004, 1.562), (.036, -1.022, 1.556), (.036, -.97, 1.570)], "coal", "Head", side=s, shade=.4)
    p, _ = H.hit((.40, -.95, 1.715), (-.75, .32, 0))
    n = V((.88, -.46, .10)).normalized()
    eye(b, p - n * .001, n, .086, .072, 6, look["EYE"], "black", lid=look["LID"], open_=True)
    for s in (1, -1):
        block(b, [(.028, -.640, 1.800), (.082, -.610, 1.775), (.055, -.600, 1.790), (.040, -.645, 1.880), (.100, -.612, 1.865), (.068, -.598, 1.880), (.074, -.632, 1.965)], COAT, "Head", side=s, shade=.50, name="ear")
        block(b, [(.050, -.652, 1.820), (.082, -.630, 1.810), (.058, -.650, 1.880), (.092, -.628, 1.870), (.075, -.641, 1.930), (.065, -.63, 1.85)], "petal_pink", "Head", side=s, shade=.40, name="ear")
    if horn:
        # the horn: five edges that wind round it, a gold thread in the groove
        a, z = V((0, -.735, 1.775)), V((0, -.985, 2.215))
        b.add(sweep([a.lerp(z, t) for t in (0, .2, .4, .6, .8, 1)], [(.044 * (1 - t) + .001,) * 2 for t in (0, .2, .4, .6, .8, 1)], n=6, twist=1.0), "hair_white", "Head", shade=.80, angle=10, name="horn")
        d = (z - a).normalized()
        u = V((1, 0, 0))
        v = d.cross(u)
        turns = [(t, TAU * 3.5 * t) for t in (i / 35 for i in range(35))]
        b.add(sweep([a.lerp(z, t) + (u * C(q) + v * S(q)) * (.041 * (1 - t) + .001) for t, q in turns], [(.0085 * (1 - t) + .002,) * 2 for t, q in turns], n=4), "e_gold", "Head", shade=.60, angle=30, name="horn")
        b.add(sweep([a - d * .015, a + d * .02], [(.054, .054), (.044, .044)], n=8), GOLD, "Head", shade=.50, angle=30, name="horn")
    # forelock on both sides of the horn
    for x, L, c, d_ in ((0, .20, HAIR, (0, .9, .3)), (.03, .18, HAIR, (.3, .9, .2)), (-.03, .18, HAIR, (-.3, .9, .2))):
        q, n = H.hit((x, -.665, 2.2), (0, 0, -1))
        tuft(H, q, n, d_, L, .070, .024, c, "Head", lift=.16, tip=HTIP if c == HAIR else None, cut=.45, shade=.48, name="tail")
    for x0, x1, L in ((.012, .016, .15), (-.016, -.026, .12)):  # and fall over the brow, close to it
        pts = []
        for t in (0, .35, .7, 1):
            q, n = H.hit((x0 + (x1 - x0) * t, -.700 - L * t, 2.2), (0, 0, -1))
            pts.append(q + n * (.012 + .012 * t))
        b.add(sweep(pts, [(.024, .014), (.030, .015), (.022, .011), (.001, .001)], n=5, up=(0, 0, 1)), HAIR, "Head", shade=.52, angle=18, name="tail")


# ------------------------------------------------------------------------------------------------ calf with three horns

def three_horn(true=False):
    """The one idea: a head that is far too big for its age, with a collar like a painted shield, and short horns it cannot wait to use."""
    SKIN, BACK, PALE, SHIELD = "brass", "bark", "cloth_cream", "scale_red"
    F = Flesh("three_horn")
    F.mass([(0, .50, .60, .150, .160), (0, .34, .63, .215, .215), (0, .08, .63, .250, .240), (0, -.18, .61, .220, .220), (0, -.32, .62, .165, .180)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .07, 5)
    F.mass([(0, -.28, .64, .155, .170), (0, -.42, .69, .140, .150), (0, -.50, .72, .130, .135)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(0, .52, .60, .110, .120), (0, .68, .54, .080, .085), (0, .86, .47, .050, .052), (0, 1.02, .43, .022, .022)], ["Hips", "Tail1", "Tail2", "Tail2"], .05, 4)
    legs(F, "three_horn", paws=False)
    F.skin(1350, cell=.0135, dense=lambda P: np.where(P[:, 2] < .16, .5, 0))
    F.zone("belly", lambda P: np.where(P[:, 1] < .70, row(P, [-.50, -.30, .05, .40, .70], [.62, .50, .46, .47, .50]) + ragged(P, .02) - P[:, 2], -1) - np.where(P[:, 2] < .42, 9 * np.maximum(0, np.abs(P[:, 0]) - .12), 0))
    F.zone("back", lambda P: np.where(P[:, 1] > -.42, P[:, 2] - row(P, [-.42, -.2, .10, .34, .50, .70, .90], [.86, .76, .79, .78, .70, .585, .50]) + .10 * np.abs((P[:, 1] * 5) % 1 - .5) - .03, -1))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .13 + .02 * np.sin(P[:, 1] * 50) - P[:, 2], -1))
    F.put({"": SKIN, "belly": PALE, "back": BACK, "sock": BACK}, shade={"": .44, "belly": .42, "back": .44, "sock": .38}, angle=16, grad=("z", -.10, .10))
    b = F.b
    sign(F, (((.29, .66), (.21, .51)), ((.36, .66), (.28, .49)), ((.43, .64), (.36, .49))), .036)
    # blunt nails: four in front, three behind
    for q, y, B, y0, n_ in ((LEGS["three_horn"]["fore"], -.220, "LeftHand", -.20, (-40, -13, 13, 40)), (LEGS["three_horn"]["hind"], .375, "LeftFoot", .40, (-30, 0, 30))):
        x, y, _ = moved((.160, y, 0), q, y0)
        for s in (1, -1):
            for a in n_:
                d, e = V((S(math.radians(a)), -C(math.radians(a)), 0)), V((C(math.radians(a)), S(math.radians(a)), 0))
                o = V((x, y, 0)) + d * (.066 if y0 < 0 else .062)
                block(b, [o + e * .024 * i + V((0, 0, z)) + d * f for i in (-1, 1) for z, f in ((.004, .030), (.030, .026), (.058, -.004), (.004, -.03))], "bone", B if s > 0 else B.replace("Left", "Right"), side=s, shade=.46, name="hoof")
    # plates of the back: a row of low knobs that grow smaller, two rows of warts beside it
    for y, h in ((-.24, .050), (-.12, .062), (.00, .066), (.12, .066), (.24, .060), (.36, .052), (.48, .044), (.59, .036), (.70, .030), (.81, .024)):
        p, n = F.top(y)
        L = h * 1.25
        block(b, [p + V((x * h * .75, dy * L, -.02)) for x in (0, 1) for dy in (-1, .9)] + [p + n * h + V((0, L * .5, 0)), p + n * h * .6 + V((h * .25, 0, 0))], SHIELD, F.weight(p), shade=.44, name="plate")
    for y, a, r in ((-.10, 34, .028), (.06, 40, .032), (.22, 34, .028), (.36, 40, .026), (-.02, 62, .024), (.15, 64, .026), (.50, 40, .020)):
        q = math.radians(a)
        for s in (1, -1):
            o = V((s * S(q), 0, C(q)))
            p, n = F.hit(V((0, y, .62)) + o, -o)
            t = V((0, 1, 0))
            x = n.cross(t).normalized()
            b.add(drop(hull([p + (t * C(c) + x * S(c)) * r - n * .012 for c in (TAU * i / 6 for i in range(6))] + [p + (t * C(c) + x * S(c)) * r * .5 + n * r * .5 for c in (TAU * (i + .5) / 4 for i in range(4))]), n, -.5), "bark_pale" if a < 50 else SKIN, F.weight(p), shade=.42, angle=20, name="feather")
    calf_head(b, SKIN, BACK, PALE, SHIELD)
    grow(b, ("Head", "Jaw"), (0, -.50, .74), 1.10)
    even(b, .03)
    return b


def calf_head(b, SKIN, BACK, PALE, SHIELD):
    H = Flesh("head", b)
    H.mass([(0, -.49, .74, .130, .130), (0, -.60, .775, .160, .145), (0, -.72, .750, .132, .128), (0, -.83, .700, .090, .100), (0, -.92, .660, .058, .080)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.125, -.60, .690, .050, .060), (.095, -.70, .665, .044, .050)], "Head", .03)
    H.mass([(.070, -.745, .858, .040, .028), (.115, -.67, .866, .040, .030)], "Head", .025)
    H.carve([(.128, -.762, .795, .034, .030)], .015)
    H.skin(560, cell=.0095)
    H.zone("top", lambda P: np.minimum(P[:, 2] - row(P, [-1.0, -.86, -.74, -.60], [.76, .790, .862, .868]), .055 + .25 * np.maximum(0, P[:, 1] + .86) - np.abs(P[:, 0])))
    H.zone("mask", lambda P: row(P, [-1.0, -.80, -.62, -.5], [.640, .655, .672, .64]) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": PALE}, shade={"": .48, "top": .46, "mask": .46}, angle=16, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.60, .590, .095, .050), (0, -.74, .565, .075, .042), (0, -.86, .560, .050, .034)], "Jaw", .015, 4)
    J.skin(170, cell=.0095)
    J.put(PALE, shade=.44, angle=16, grad=("z", -.05, .05))
    # beak
    block(b, [(.056, -.900, .700), (.060, -.900, .620), (.050, -.950, .700), (.050, -.955, .625), (0, -.965, .742), (0, -1.015, .690), (0, -1.030, .620), (0, -1.012, .570), (.030, -.960, .598), (0, -.89, .745)], "horn", "Head", shade=.56)
    block(b, [(.044, -.860, .575), (.040, -.930, .578), (0, -.975, .572), (0, -.930, .535), (.034, -.880, .540), (0, -.85, .535)], "horn", "Jaw", shade=.48)
    lips(b, (-.64, .628), (-.90, .605), .080, .050)
    for s in (1, -1):
        block(b, [(.040, -.925, .728), (.056, -.900, .732), (.060, -.905, .708), (.046, -.930, .705), (.04, -.89, .715)], "black", "Head", side=s, shade=.3)
    p, _ = H.hit((.42, -.96, .800), (-.68, .45, 0))
    n = V((.84, -.53, .10)).normalized()
    eye(b, p - n * .004, n, .080, .066, 8, "e_gold", "black", lid=SKIN)
    horn = lambda path, r, s=1: b.add(sweep([V((s * q[0], q[1], q[2])) for q in path], [(k, k) for k in r], n=6), "bone", "Head", shade=.62, angle=20, name="horn")  # noqa: E731
    horn([(0, -.835, .765), (0, -.880, .845), (0, -.915, .900)], (.046, .030, .002))
    for s in (1, -1):
        horn([(.080, -.690, .855), (.105, -.760, .965), (.122, -.850, 1.040), (.126, -.930, 1.075)], (.046, .036, .022, .002), s)
        b.add(sweep([V((s * .076, -.680, .842)), V((s * .090, -.712, .895))], [(.060, .060), (.048, .048)], n=7), BACK, "Head", shade=.44, angle=20, name="horn")
        block(b, [(.140, -.600, .660), (.150, -.560, .620), (.185, -.565, .640), (.205, -.540, .600), (.150, -.54, .665)], "bone", "Head", side=s, shade=.50, name="horn")  # the horn of the cheek
    # the shield: a ring of plates round the back of the skull, painted in front, a tooth on every plate
    c, up, out = V((0, -.560, .800)), V((0, .50, .866)), V((0, -.866, .50))
    at = lambda a, r, h: c + V((S(a), 0, 0)) * r * 1.02 + up * C(a) * r + out * h  # noqa: E731
    A = [math.radians(q) for q in (0, 24, 48, 72, 96, 118)]
    rim = [.330, .345, .355, .345, .310, .240]
    for i in range(5):
        a, z = A[i], A[i + 1]
        ra, rz = rim[i], rim[i + 1]
        m, rm = (a + z) / 2, (ra + rz) / 2
        for s in (1, -1):
            k = dict(side=s, name="plate", angle=18)
            block(b, [at(a, .10, .03), at(z, .10, .03), at(a, .10, -.05), at(z, .10, -.05), at(a, ra, .045), at(z, rz, .045), at(a, ra, .012), at(z, rz, .012), at(m, rm * 1.03, .050), at(m, rm * 1.03, .012)], SHIELD, "Head", shade=.42 + .05 * (i % 2), **k)
            block(b, [at(a, .12, -.045), at(a, ra - .03, .016), at(a + .07, ra - .05, .004), at(a - .07 * (i > 0), ra - .05, .004), at(a + .10, .14, -.03), at(a, ra * .6, -.040)], SKIN, "Head", shade=.40, **k)
            f = .018
            block(b, [at(a + .05, .205, .058), at(z - .05, .205, .058), at(a + .06, ra - .045, .065), at(z - .06, rz - .045, .065), at(m, rm - .025, .069), at(m, .22, .03)], PALE if i % 2 == 0 else "cloth_orange", "Head", shade=.50, **k)
            if i % 2 == 0:  # eyes on the shield
                q = [at(m, .262, 0) + (V((C(e), 0, 0)) + up * S(e)) * .030 for e in (TAU * j / 6 for j in range(6))]
                block(b, [p_ + out * .078 for p_ in q] + [p_ + out * .055 for p_ in q], BACK, "Head", shade=.34, **k)
            t = at(m, rm * 1.0, .03)
            o = (at(m, 1, 0) - at(m, 0, 0)).normalized()
            e = o.cross(out).normalized()
            block(b, [t + e * .042 + out * f, t - e * .042 + out * f, t + e * .040 - out * .022, t - e * .040 - out * .022, t + o * .062 + out * .006, t - o * .03], "bone", "Head", shade=.50, side=s, name="horn")
