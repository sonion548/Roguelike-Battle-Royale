"""The style target of all beasts: the Ember Drake, a living furnace. Same language as the heroes: chunky, hard facets, layered plates, few bright accents."""
from parts import *  # noqa: F401,F403
from parts import Flesh, even, V, np, math, S, C, TAU, lerp, sweep, hull, ball, kit, grow, block, plate, shell, band, vent, spine, eye, fang, claw, bat_wing, drop, Geo, tiles

RED, TOP, DARK, HOT, GOLD, BONE = "cloth_crimson", "cloth_red", "coal", "e_fire", "gold", "bone"


def ember_drake(true=False):
    F = Flesh("ember_drake")
    # ---- one skin: deep chest, thick neck, legs that bend
    F.mass([(0, 1.33, .640, .030, .032), (0, 1.24, .565, .044, .047), (0, 1.13, .500, .060, .065), (0, 1.00, .455, .078, .085), (0, .86, .460, .099, .108), (0, .70, .515, .126, .138), (0, .47, .63, .172, .188), (0, .24, .685, .148, .160), (0, .03, .695, .172, .190), (0, -.22, .74, .240, .275), (0, -.41, .82, .205, .235)],
           ["Tail2", "Tail2", "Tail2", {"Tail1": .3, "Tail2": .7}, {"Tail1": .7, "Tail2": .3}, "Tail1", "Hips", {"Hips": .5, "Spine": .5}, {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .08, 5)
    F.mass([(0, -.30, .85, .218, .240), (0, -.43, .94, .192, .215), (0, -.53, 1.05, .168, .186), (0, -.60, 1.16, .150, .164), (0, -.645, 1.25, .142, .150)], ["Chest", {"Chest": .5, "Neck": .5}, "Neck", {"Neck": .2, "Neck2": .8}, {"Neck2": .6, "Head": .4}], .12, 5)
    F.mass([(.150, .010, .835, .080, .100), (.185, -.070, .925, .100, .112), (.265, -.065, 1.035, .092, .098)], ["Chest", {"Chest": .6, "LeftWing1": .4}, "LeftWing1"], .06)
    F.mass([(.150, -.275, .85, .135, .190), (.243, -.262, .67, .138, .190), (.270, -.072, .500, .088, .112)], [{"Chest": .5, "LeftUpperArm": .5}, "LeftUpperArm", {"LeftUpperArm": .5, "LeftLowerArm": .5}], .06)
    F.mass([(.270, -.055, .495, .086, .106), (.274, -.105, .375, .100, .114), (.268, -.172, .185, .047, .054)], ["LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .5, "LeftHand": .5}], .03)
    F.mass([(.268, -.176, .175, .052, .060), (.272, -.204, .092, .096, .078)], "LeftHand", .03)
    F.mass([(.130, .43, .68, .120, .195), (.212, .345, .545, .126, .198), (.222, .240, .41, .081, .106)], [{"Hips": .6, "LeftUpperLeg": .4}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .06)
    F.mass([(.222, .252, .41, .078, .101), (.226, .425, .305, .064, .073), (.226, .510, .228, .046, .054)], ["LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .03)
    F.mass([(.226, .510, .228, .047, .054), (.230, .490, .126, .056, .062), (.232, .472, .084, .086, .070)], "LeftFoot", .03)
    toes = []
    for X, y0, B, k in ((.272, -.200, "LeftHand", 1.37), (.232, .472, "LeftFoot", 1.05)):
        for a in (-26, 0, 28):
            d = V((S(math.radians(a)), -C(math.radians(a)), 0))
            r = V((X, y0, .056 * k)) + d * .035
            t = V((X, y0, .034 * k)) + d * (.185 if a == 0 else .172) * (k + .14) / 1.14 * (.97 if k > 1.2 else 1.05)
            F.mass([(*r, .040 * k, .046 * k), (*(r.lerp(t, .55) + V((0, 0, .010))), .035 * k, .040 * k), (*t, .031 * k, .032 * k)], B, .006)
            toes.append((t, d, B, k))
    paw = lambda P: np.where((P[:, 2] < .13) & (P[:, 1] < .62), .80, np.where(P[:, 1] > .8, .2, 0))  # noqa: E731
    F.skin(1500, cell=.0125, dense=paw)
    # three values: dark over the back, crimson on the flank, light under chest, belly and tail
    ys = [-.70, -.55, -.40, -.20, .02, .24, .46, .70, .95, 1.15, 1.35]
    F.zone("back", lambda P: P[:, 2] - np.interp(P[:, 1], ys, [1.27, 1.12, 1.00, .915, .800, .765, .745, .580, .492, .545, .66]) - .10 * np.abs(P[:, 0]) - .012 * np.sin(P[:, 1] * 38))
    F.zone("belly", lambda P: np.minimum(np.interp(P[:, 1], ys, [1.10, .96, .72, .565, .575, .580, .505, .445, .412, .465, .61]) - P[:, 2], np.where(P[:, 1] > .40, .16, .150) - np.abs(P[:, 0])))
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .11) & (P[:, 1] < .68), .25 - P[:, 2] + .03 * np.sin(P[:, 1] * 55 + np.abs(P[:, 0]) * 40), -1))
    def muscle(P):  # the black of the wing arm ends in a drop on each shoulder blade; between them the back stays red
        a, d = np.array((.190, -.035, .905)), np.array((.085, -.030, .150))
        Q = np.abs(P) * (1, 0, 0) + P * (0, 1, 1) - a
        t = np.clip(Q @ d / (d @ d), 0, 1)
        return .070 + .060 * t - np.linalg.norm(Q - t[:, None] * d, axis=1)
    F.zone("blade", muscle)
    F.put({"": RED, "back": RED, "blade": DARK, "belly": TOP, "sock": DARK}, shade={"": .37, "back": .06, "blade": .46, "belly": .52, "sock": .36}, angle=13, grad=("z", -.10, .08))
    b = F.b

    # ---- the furnace: fire between the scutes of throat and chest, and three vents on each flank
    path = [(0, -.675, 1.150), (0, -.625, 1.085), (0, -.565, 1.015), (0, -.500, .940), (0, -.425, .860), (0, -.345, .775)]
    for i, (p, q) in enumerate(zip(path, path[1:])):
        ax, c, w = V(p) - V(q), V(p).lerp(V(q), .5), (30, 33, 36, 39, 33)[i]
        gap = (.012, .016, .020, .024, .026)[i]
        band(F, c, ax, 180 - w * .93, 180 + w * .93, ax.length * 1.05, .011, HOT, n=5, thick=.018, shade=.40, name="glow")
        band(F, c, ax, 180 - w, 180 + w, ax.length - gap, (.036, .024), "sand" if i % 2 == 0 else "bone", n=5, thick=.036, shade=.34, name="scute", taper=.25)
    # ---- plates: big on neck and shoulder, middle on the back, small to nothing on the tail; the flanks stay bare
    # one centred row from the skull (the first spike is in head()) to the tip of the tail: a black plate and a spike each, largest over the shoulders, then ever smaller
    # evenly spaced along the back itself (the gaps shrink with the spikes), exactly in the middle and upright, so left and right match
    ys = np.linspace(-.60, 1.26, 125)
    zs = np.array([F.hit((0, float(y), 1.5 if y < -.4 else 1.3), (0, 0, -1))[0].z for y in ys])
    zs = np.convolve(np.pad(zs, 4, mode="edge"), np.ones(9) / 9, "valid")
    ks = (.90, 1.12, 1.32, 1.32, 1.26, 1.17, 1.06, .95, .83, .72, .62, .52, .43, .35)
    way = np.concatenate([[0], np.cumsum(np.hypot(np.diff(ys), np.diff(zs)))])
    a0, a1 = float(np.interp(-.535, ys, way)), float(np.interp(1.200, ys, way))
    gaps = np.array([.45 + .55 * (p + q) / 3 for p, q in zip(ks, ks[1:])])
    gaps *= (a1 - a0) / gaps.sum()
    for i, k in enumerate(ks):
        o = a0 + gaps[:i].sum()
        at = lambda w: V((0, float(np.interp(w, way, ys)), float(np.interp(w, way, zs))))  # noqa: E731
        d = (at(o + .04) - at(o - .04)).normalized()
        p, nn = at(o), V((0, -d.z, d.y))
        g = gaps[min(i, len(gaps) - 1)]
        plate(b, p - d * g * .42, nn, d, g * .90, .135 * k, .026 * k + .004, DARK, F.weight(p), None, .46, .05, sink=.016 + .012 * k)
        e = (nn + V((0, .75, 0))).normalized()
        t = e.cross(V((1, 0, 0))).normalized()
        L, w, th, W = .175 * k, .058 * k, .028 * k, F.weight(p)
        o = p + nn * .012 * k
        m = o + e * L * (.68 if i == 3 else .42)  # the fourth stands behind the wing arm: a longer black foot, or a fleck of orange peeks past the arm from the side
        b.add(drop(hull([o + t * w, o - t * w, o + V((th, 0, 0)), o - V((th, 0, 0)), o - nn * .02 * k + t * w * .8, o - nn * .02 * k - t * w * .8, m + t * w * .56, m - t * w * .56, m + V((th * .62, 0, 0)), m - V((th * .62, 0, 0))]), e, -.9), DARK, W, shade=.5, angle=12, name="crest")
        b.add(drop(hull([m + t * w * .56, m - t * w * .56, m + V((th * .62, 0, 0)), m - V((th * .62, 0, 0)), o + e * L + V((0, L * .12, 0))]), e, -.9), HOT, W, shade=.45, angle=12, name="crest")
    def trunk(o, side):
        ys, zc, rx, rz = zip(*((-.22, .74, .240, .275), (.03, .705, .186, .190), (.24, .690, .168, .165), (.47, .63, .176, .188)))
        c, x, z = (float(np.interp(o.y, ys, q)) for q in (zc, rx, rz))
        h = max(-.92, min(.92, (o.z - c) / z))
        n = V((side * math.sqrt(1 - h * h), 0, h * .9)).normalized()
        return V((side * (x * math.sqrt(1 - h * h) + .010), o.y, o.z)), n
    for s in (1, -1):
        L = "Left" if s > 0 else "Right"
        # three flat scales on the flank between the legs, all alike; they bend with the trunk
        tiles(b, trunk, (-.005, .085, .175), .800, .535, .165, .020, RED, DARK, lambda p: {"Chest": float(np.interp(p.y, [-.05, .13], [.6, 0])), "Hips": float(np.interp(p.y, [.10, .30], [0, .7])),
              "Spine": float(np.interp(p.y, [-.05, .10, .13, .30], [.4, 1, 1, .3]))}, side=s)
        # pauldron: three plates, each over a third of the next; the joint between chest and arm runs through them
        shell(F, (-.245, .655), (-.140, .445), .180, .028, DARK, L + "UpperArm", None, side=s, shade=.46, drop_=True, wrap=(.13, -.20, .17))
        shell(F, (-.275, .800), (-.205, .555), .250, .022, RED, {"Chest": .45, L + "UpperArm": .55}, DARK, side=s, shade=.50, drop_=True, wrap=(.13, -.20, .17))
        shell(F, (-.275, .945), (-.225, .660), .310, .056, RED, {"Chest": .8, L + "UpperArm": .2}, BONE, side=s, shade=.54, drop_=True, wrap=(.13, -.20, .17), sink=.034, border=.022)
        shell(F, (.335, .630), (.250, .420), .175, .030, DARK, L + "UpperLeg", None, side=s, shade=.46, drop_=True)
        shell(F, (.400, .785), (.315, .515), .250, .046, RED, {"Hips": .4, L + "UpperLeg": .6}, DARK, side=s, shade=.52, drop_=True)
        shell(F, (-.080, .440), (-.150, .290), .115, .024, DARK, L + "LowerArm", side=s, shade=.44)
    # ---- the tail ends in three swept blades round a dark core
    b.add(hull([(0, 1.235, .515), (.046, 1.25, .575), (-.046, 1.25, .575), (0, 1.24, .620), (.050, 1.335, .650), (-.050, 1.335, .650), (0, 1.35, .600), (0, 1.32, .700), (.020, 1.385, .690), (-.020, 1.385, .690)]), DARK, "Tail2", shade=.5, angle=12, name="crest")
    for d, L, w in (((0, .80, .60), .305, .058),):  # one blade only: a pair beside it looked like a cross on the hips from behind
        o, d = V((d[0] * .02, 1.345, .655)), V(d).normalized()
        t = V((0, -d.z, d.y)).normalized() if abs(d.x) < .1 else d.cross(V((0, -.2, 1))).normalized()
        q = d.cross(t).normalized()
        b.add(hull([o - d * .02 + t * w * .6, o - d * .02 - t * w * .6, o + d * L * .38 + t * w, o + d * L * .38 - t * w, o + d * L * .3 + q * .024, o + d * L * .3 - q * .024, o + d * L + V((0, 0, L * .12))]), HOT, "Tail2", shade=.45, angle=12, name="crest")

    head(b, true)
    for t, d, B, k in toes:
        claw(b, t + d * .024 * k, d, .078 * k, .0235 * k, BONE, B)
    grow(b, ("Head", "Jaw"), (0, -.62, 1.22), 1.20 * 1.12)
    root, n = F.hit((.9, .335, .765), (-1, 0, 0))
    bat_wing(F, (.19, -.12, .965), root - n * .015, .94, "cloth_crimson", "cloth_orange", DARK, BONE, GOLD)
    even(b)
    return b


HINGE, SHUT = V((0, -.700, 1.185)), 13.5  # the corner of the mouth, and how far the jaw (built open, so its teeth and tongue are right) is turned shut


def jaw_turn(p, deg, k=1.0):
    q, a = p - HINGE, math.radians(deg * k)
    return HINGE + V((q.x, q.y * C(a) + q.z * S(a), -q.y * S(a) + q.z * C(a)))


def muzzle(b, start):
    """Everything in front of the eyes: 15% shorter, and slimmer towards the nose."""
    for i in range(start, len(b.v)):
        p = b.v[i]
        t = max(0, min(1, (-.90 - p.y) / .23))
        t = t * t * (3 - 2 * t)
        q = V((p.x * (1 - .24 * t), -.86 + (p.y + .86) * .84 if p.y < -.86 else p.y, 1.215 + (p.z - 1.215) * (1 - .13 * t)))
        k = b.w[i].get("Jaw", 0)
        q = jaw_turn(q, SHUT, k) if k else q
        lift = math.exp(-((q.y + .735) / .085) ** 2 - ((q.z - 1.180) / .045) ** 2) * min(1, abs(q.x) / .06)  # the corners of the mouth turn up a little
        b.v[i] = q + V((0, 0, .048 * lift))


def head(b, true):
    start = len(b.v)
    H = Flesh("head", b)
    H.mass([(0, -.585, 1.235, .118, .118), (0, -.68, 1.285, .158, .135), (0, -.79, 1.295, .160, .122), (0, -.90, 1.275, .122, .096), (0, -1.02, 1.250, .104, .078), (0, -1.10, 1.240, .080, .060)], [{"Neck2": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .03, 4)
    H.mass([(.105, -.66, 1.215, .070, .075), (.128, -.755, 1.225, .056, .062), (.108, -.86, 1.215, .034, .036)], "Head", .04)  # cheek bone
    H.mass([(.048, -1.075, 1.288, .034, .030), (.046, -.98, 1.316, .026, .022)], "Head", .03)  # nostril
    H.mass([(.100, -.86, 1.195, .022, .020), (.092, -.98, 1.182, .021, .020), (.066, -1.090, 1.186, .023, .022), (.0, -1.135, 1.194, .026, .024)], "Head", .018)  # lip
    H.carve([(.150, -.888, 1.322, .040, .040)], .02)
    H.carve([(.066, -1.125, 1.305, .013, .012), (.060, -1.085, 1.325, .006, .006)], .008)
    H.skin(680, cell=.0095, dense=lambda P: np.where(P[:, 1] < -.8, .4, 0))
    H.zone("top", lambda P: P[:, 2] - np.interp(P[:, 1], [-1.13, -1.0, -.85, -.6], [1.318, 1.316, 1.375, 1.27]) + .0 * P[:, 0])
    H.put({"": RED, "top": DARK}, shade={"": .40, "top": .46}, angle=15, grad=("z", -.08, .08))
    p, nn = H.hit((0, -.46, 1.70), (0, -.42, -1))  # first plate and spike of the row
    p, nn = V((0, p.y, p.z)), V((0, nn.y, nn.z)).normalized()
    plate(b, p - V((0, .05, 0)), nn, (0, .8, -.4), .120, .115, .026, DARK, "Head", None, .46, .04, sink=.03)
    e = (nn + V((0, .75, 0))).normalized()
    t = e.cross(V((1, 0, 0))).normalized()
    m = p + e * .055
    b.add(drop(hull([p + t * .042, p - t * .042, p - nn * .02 + t * .03, p - nn * .02 - t * .03, p + V((.021, 0, 0)), p - V((.021, 0, 0)), m + t * .024, m - t * .024, m + V((.013, 0, 0)), m - V((.013, 0, 0))]), e, -.9), DARK, "Head", shade=.5, angle=12, name="crest")
    b.add(drop(hull([m + t * .024, m - t * .024, m + V((.013, 0, 0)), m - V((.013, 0, 0)), p + e * .120]), e, -.9), HOT, "Head", shade=.45, angle=12, name="crest")
    J = Flesh("jaw", b)
    J.mass([(0, -.69, 1.140, .122, .062), (0, -.79, 1.100, .112, .068), (0, -.89, 1.074, .094, .052), (0, -.98, 1.052, .080, .042), (0, -1.055, 1.034, .062, .042)], "Jaw", .03, 4)
    J.mass([(.092, -.80, 1.142, .018, .017), (.082, -.95, 1.092, .018, .017), (.050, -1.075, 1.056, .018, .018), (0, -1.095, 1.050, .018, .018)], "Jaw", .016)
    J.mass([(0, -1.065, 1.000, .040, .036)], "Jaw", .03)
    J.skin(300, cell=.0095)
    J.zone("chin", lambda P: np.minimum(-.99 - P[:, 1], 1.028 - P[:, 2]))
    J.put({"": RED, "chin": DARK}, shade={"": .34, "chin": .46}, angle=15, grad=("z", -.08, .06))
    for s in (1, -1):  # nostrils lie in the skin, facing forward and out
        q = [H.hit((s * (.062 + x), -1.40, 1.300 + z), (0, 1, 0)) for x, z in ((-.014, -.006), (.014, -.010), (.017, .008), (.000, .013))]
        c, m = H.hit((s * .066, -1.40, 1.301), (0, 1, 0))
        ring = [(k, (k + 1) % 4, 4) for k in range(4)]
        b.add(Geo([p + n * .003 for p, n in q] + [c + m * .010], ring if s > 0 else [f[::-1] for f in ring]), "black", "Head", shade=.15, ao=0, occlude=False)
    # mouth: dark roof, fire in the throat, tongue, a fold of skin in the corner
    block(b, [(.100, -.72, 1.185), (.082, -.90, 1.172), (.060, -1.08, 1.172), (0, -.72, 1.16), (0, -1.09, 1.18), (0, -.9, 1.20)], "black", "Head", shade=.35, under=(0, 0, -1), ao=.3)
    block(b, [(.085, -.70, 1.215), (.095, -.76, 1.160), (.070, -.84, 1.176), (.070, -.84, 1.130), (0, -.85, 1.150), (.03, -.68, 1.16)], "bark_dark", {"Head": .5, "Jaw": .5}, shade=.25, under=(0, -1, 0), ao=.3)
    b.add(drop(hull([(x * .052, y, z) for x in (1, -1) for y, z in ((-.76, 1.150), (-.90, 1.126), (-.76, 1.120))] + [(.030, -1.00, 1.104), (-.030, -1.00, 1.104), (0, -1.035, 1.100), (0, -.88, 1.118)]), (0, 0, 1)), "flesh", "Jaw", shade=.42, angle=14, ao=.3, name="mouth")
    for s in (1, -1):
        block(b, [(.108, -.765, 1.200), (.088, -.79, 1.205), (.106, -.775, 1.140), (.088, -.80, 1.138), (.112, -.715, 1.175), (.07, -.74, 1.17)], DARK, {"Head": .5, "Jaw": .5}, side=s, shade=.3)
    fang(b, .078, -1.050, 1.180, .058, .021, "Head", out=.014, lean=.010, sink=.012)  # with the mouth shut only this pair and the next one show
    for y, x, L in ((-.985, .064, .036), (-.925, .100, .040), (-.865, .070, .036)):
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
    muzzle(b, start)
