"""Smaller normal animals of the low tiers. Legs come from one plan (that of the hound), stretched: see legs() and plan()."""
from parts import *  # noqa: F401,F403
from parts import Flesh, V, np, math, S, C, TAU, sweep, hull, kit, block, eye, fang, claw, tuft, fur, paint, leg, toes, even, grow, drop
from wild import row, ragged, sign

FORE = ([(.095, -.22, .72, .070, .140), (.140, -.19, .55, .066, .098), (.152, -.095, .435, .050, .064)], [(.152, -.090, .430, .049, .060), (.158, -.145, .29, .045, .052), (.158, -.200, .130, .033, .037)],
        [(.158, -.200, .125, .035, .038), (.160, -.220, .070, .052, .046)])
HIND = ([(.085, .40, .68, .078, .135), (.138, .33, .53, .078, .128), (.150, .235, .405, .050, .068)], [(.150, .240, .400, .048, .064), (.156, .375, .285, .036, .044), (.158, .435, .205, .030, .037)],
        [(.158, .435, .205, .032, .038), (.160, .400, .105, .032, .035), (.161, .375, .065, .047, .042)])

# per animal: k = size of the leg, t = thickness, dx = wider apart, y = where it stands; fore and hind
LEGS = {
    "bristle_boar": dict(fore=(.80, 1.18, .035, -.27), hind=(.84, 1.15, .035, .40)),
    "marsh_lynx": dict(fore=(.94, 1.22, .000, -.24), hind=(1.06, 1.12, .000, .36)),
    "yap_jackal": dict(fore=(1.00, .86, -.022, -.21), hind=(1.00, .84, -.022, .34)),
    "stripe_skunk": dict(fore=(.44, .82, -.028, -.17), hind=(.50, .84, -.022, .22)),
}


def moved(p, q, y0):
    k, t, dx, y, up = (*q, 0)[:5]  # up: thick toes on short legs would reach into the ground
    return (p[0] + dx, y + (p[1] - y0) * k, p[2] * k + up) + tuple(r * t for r in p[3:])


def flat(p, name):
    """The thighs of a long low animal may not stand out above its back."""
    return p[:3] + (p[3] * .9, p[4] * .60) if name == "river_otter" and p[4] > .08 else p


def legs(F, name, paws=True, claws="coal"):
    out = []
    for q, pts, bones, y0 in ((LEGS[name]["fore"], FORE, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), -.20), (LEGS[name]["hind"], HIND, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), .40)):
        k, t = q[:2]
        leg(F, bones, [[flat(moved(p, q, y0), name) for p in part] for part in pts], melt=(.05 * k, .025 * k))
        if paws:
            x, y, _ = moved((.160, -.220 if y0 < 0 else .375, 0), q, y0)
            r = .026 * t * k ** .5
            out += [(a, d, bones[3], r) for a, d in toes(F, x, y, r * 2 + (q[4] if len(q) > 4 else 0), bones[3], r, .098 * k * t ** .5)]
    return out


def feet(b, tips, color="coal"):
    for t, d, B, r in tips:
        claw(b, t + d * r * .55, d, r * 1.35, r * .48, color, B)


def hooves(b, name, color="coal"):
    for q, y, B, y0 in ((LEGS[name]["fore"], -.235, "LeftHand", -.20), (LEGS[name]["hind"], .385, "LeftFoot", .40)):
        x, y, _ = moved((.160, y, 0), q, y0)
        for s in (1, -1):
            for i in (-1, 1):
                c = x + i * .026
                block(b, [(c - .028, y + .056, .096), (c + .028, y + .056, .096), (c - .026, y - .050, .090), (c + .026, y - .050, .090), (c - .036, y + .070, .030), (c + .036, y + .070, .030), (c - .037, y + .072, .004), (c + .037, y + .072, .004), (c - .032, y - .078, .004), (c + .032, y - .078, .004), (c - i * .012, y - .108, .004)],
                      color, B if s > 0 else B.replace("Left", "Right"), side=s, shade=.55, name="hoof")


def nose(b, y, z, k=1.0, color="black"):
    block(b, [(.026 * k, y + .030 * k, z + .020 * k), (.034 * k, y + .025 * k, z), (.018 * k, y + .005 * k, z - .012 * k), (0, y, z + .012 * k), (0, y + .030 * k, z + .032 * k), (0, y + .015 * k, z - .024 * k), (.028 * k, y + .055 * k, z + .014 * k)], color, "Head", shade=.45)


def lips(b, a, z, w0, w1):
    """The dark line of the mouth from the corner a to the front z, both (y, z)."""
    m = lerp3(a, z)
    block(b, [(w0, *a), (lerp(w0, w1, .6), *m), (w1, *z), (0, a[0], a[1] - .012), (0, z[0] - .008, z[1])], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)


def lerp3(a, z):
    return a[0] + (z[0] - a[0]) * .6, a[1] + (z[1] - a[1]) * .6


def round_ear(b, x, y, z, r, color, inner, back=.03):
    for s in (1, -1):
        ring = [(x + r * .92 * C(q), y, z + r * S(q)) for q in (math.radians(a) for a in range(-60, 241, 50))]
        block(b, [(u, v - .010, w) for u, v, w in ring] + [(u, v + back, w) for u, v, w in ring] + [(x - r * .6, y + back, z - r * 1.4), (x + r * .4, y + back, z - r * 1.4)], color, "Head", side=s, shade=.44, name="ear")
        block(b, [(x + (u - x) * .62, v - .018, z + (w - z) * .62) for u, v, w in ring] + [(x + (u - x) * .62, v + .01, z + (w - z) * .62) for u, v, w in ring], inner, "Head", side=s, shade=.40, name="ear")


# ------------------------------------------------------------------------------------------------ boar

def bristle_boar(true=False):
    """The one idea: a wedge on legs. A comb of stiff bristles, black below and rust-red at the ends, stands from the brow to the back."""
    COAT, DARK, PALE, RUST = "bark_dark", "cloth_black", "leather", "terracotta"
    F = Flesh("bristle_boar")
    F.mass([(0, .52, .60, .125, .150), (0, .36, .61, .185, .195), (0, .10, .62, .225, .235), (0, -.16, .67, .245, .285), (0, -.36, .70, .215, .255)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.12, .85, .110, .130), (0, -.32, .88, .100, .120)], "Chest", .08)
    F.mass([(0, -.34, .70, .200, .230), (0, -.50, .70, .180, .200), (0, -.58, .69, .165, .180)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .56, .68, .022, .022), (0, .64, .60, .020, .020), (0, .66, .47, .016, .016)], ["Hips", "Tail1", "Tail2"], .02)
    legs(F, "bristle_boar", paws=False)
    F.skin(1250, cell=.0120, dense=lambda P: np.where(P[:, 2] < .2, .4, 0))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .25 + .03 * np.cos(P[:, 1] * 40) - P[:, 2], -1))
    F.zone("belly", lambda P: np.minimum(.50 + ragged(P, .025) - P[:, 2], .16 - np.abs(P[:, 0])), "")
    F.put({"": COAT, "sock": DARK, "belly": PALE}, shade={"": .48, "sock": .46, "belly": .36}, angle=16, grad=("z", -.10, .10))
    b = F.b
    hooves(b, "bristle_boar", "horn")
    sign(F, (((.36, .70), (.28, .57)), ((.42, .69), (.35, .55)), ((.48, .66), (.42, .54))), .034)
    # the comb: three rows of blades, long over the shoulders
    for i, y in enumerate(np.linspace(-.46, .40, 11)):
        y = float(y)
        L = float(np.interp(y, [-.46, -.20, .10, .40], [.15, .25, .18, .10]))
        for a, k in ((0, 1.0), (19, .80)):
            fur(F, y + (.035 if a else 0), .70, a, (.12 * S(math.radians(a)), .75, .6), L * k * (1.12 if i % 2 else .92), .085, DARK, r=.7, T=.020, lift=.95 if a == 0 else .75, tip=RUST if a == 0 else None, cut=.55, shade=.50)
    for y, z, a, L in ((-.40, .70, 62, .17), (-.38, .70, 96, .17), (-.24, .70, 56, .19), (-.20, .68, 90, .18), (-.04, .64, 62, .17), (.02, .62, 94, .16), (.18, .62, 58, .15), (-.42, .69, 130, .15), (.40, .64, 40, .13), (.50, .62, 62, .12), (.46, .60, 100, .13)):
        fur(F, y, z, a, (.05, .85, -.55), L, .115, COAT, r=.7, T=.024, lift=.20, shade=.42 + .05 * (a % 4 == 0))
    p, n = F.hit((0, .66, 2.0), (0, 0, -1)) if False else (V((0, .66, .49)), V((0, 1, 0)))
    for d in ((.3, .3, -1), (-.3, .3, -1), (0, .6, -1)):
        tuft(F, p, n, d, .11, .045, .018, DARK, "Tail2", lift=.2)
    boar_head(b, COAT, DARK, PALE, RUST)
    grow(b, ("Head", "Jaw"), (0, -.56, .69), 1.08)
    even(b, .03)
    return b


def boar_head(b, COAT, DARK, PALE, RUST):
    H = Flesh("head", b)
    H.mass([(0, -.54, .70, .165, .180), (0, -.66, .70, .168, .175), (0, -.77, .655, .138, .145), (0, -.87, .595, .104, .108), (0, -.94, .565, .090, .088), (0, -.965, .558, .086, .082)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .025, 4)
    H.mass([(.100, -.68, .610, .065, .080), (.080, -.80, .570, .050, .055)], "Head", .04)
    H.mass([(.070, -.800, .770, .036, .026), (.110, -.74, .785, .036, .026)], "Head", .025)
    H.skin(600, cell=.0100)
    H.zone("snout", lambda P: -.885 - P[:, 1] + .4 * (.58 - P[:, 2]))
    H.put({"": COAT, "snout": PALE}, shade={"": .50, "snout": .44}, angle=16, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.72, .535, .098, .050), (0, -.82, .492, .078, .040), (0, -.905, .468, .062, .030)], "Jaw", .02, 4)
    J.skin(150, cell=.0100)
    J.put(COAT, shade=.42, angle=16, grad=("z", -.06, .05))
    # the disc of the snout with two holes
    ring = [(.088 * C(q), .076 * S(q)) for q in (TAU * i / 9 + .17 for i in range(9))]
    b.add(hull([V((x, -1.075 - .012 * (z > 0), .548 + z)) for x, z in ring] + [V((x * .92, -1.00, .548 + z * .92)) for x, z in ring]), "skin_5", "Head", shade=.62, angle=30, name="mouth")
    for s in (1, -1):
        block(b, [(.018, -1.090, .574), (.046, -1.090, .574), (.052, -1.082, .536), (.024, -1.080, .526), (.034, -1.05, .550)], "black", "Head", side=s, shade=.3)
        # tusks: out of the lower jaw, up and outwards
        P = [V((s * x, y, z)) for x, y, z in ((.058, -.870, .470), (.125, -.920, .512), (.160, -.930, .595), (.146, -.895, .690))]
        b.add(sweep(P, [(.024, .024), (.023, .023), (.017, .017), (.002, .002)], n=6), "bone", "Jaw", shade=.62, angle=24, name="tooth")
        P = [V((s * x, y, z)) for x, y, z in ((.074, -.820, .545), (.128, -.835, .545), (.144, -.825, .605))]
        b.add(sweep(P, [(.018, .018), (.015, .015), (.002, .002)], n=5), "bone", "Head", shade=.56, angle=24, name="tooth")
        # ears: leaf-shaped, turned forward
        block(b, [(.085, -.640, .850), (.150, -.610, .800), (.120, -.585, .840), (.165, -.665, .925), (.205, -.630, .885), (.180, -.610, .915), (.215, -.665, 1.010)], COAT, "Head", side=s, shade=.42, name="ear")
        block(b, [(.110, -.652, .855), (.152, -.638, .825), (.168, -.674, .915), (.194, -.652, .890), (.202, -.672, .965), (.15, -.62, .86)], "flesh", "Head", side=s, shade=.26, name="ear")
        for y, z, L, d in ((-.64, .66, .15, (.35, .85, -.35)), (-.68, .59, .15, (.30, .7, -.7)), (-.76, .54, .11, (.2, .5, -.9))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .095, .024, COAT if z > .6 else DARK, "Head", lift=.26, shade=.46)
    lips(b, (-.76, .555), (-.93, .505), .098, .070)
    p, _ = H.hit((.40, -1.12, .725), (-.62, .55, 0))
    n = V((.70, -.68, .16)).normalized()
    eye(b, p - n * .009, n, .058, .044, 12, "e_ember", "black", round_=.26, lid=DARK)
    for y, L in ((-.62, .15), (-.70, .13), (-.77, .10)):  # the comb begins on the brow
        for s in (1, -1):
            p, n = H.hit((s * .022, y, 2), (0, 0, -1))
            tuft(H, p, n, (s * .1, .75, .5), L, .070, .018, DARK, "Head", lift=.9, tip=RUST, cut=.3, shade=.5)


# ------------------------------------------------------------------------------------------------ lynx

def marsh_lynx(true=False):
    """The one idea: a cat out of the reeds. Long brushes on the ears, a beard like dry grass, dark wet legs with very large paws."""
    COAT, DARK, PALE = "stone_warm", "bark_dark", "cloth_cream"
    F = Flesh("marsh_lynx")
    F.mass([(0, .47, .70, .112, .108), (0, .34, .70, .142, .145), (0, .10, .685, .142, .158), (0, -.16, .65, .155, .185), (0, -.31, .69, .135, .165)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.30, .72, .118, .145), (0, -.42, .82, .102, .115), (0, -.48, .88, .096, .100)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .54, .755, .055, .055), (0, .64, .79, .060, .060), (0, .71, .83, .050, .052)], ["Hips", "Tail1", "Tail2"], .03)
    tips = legs(F, "marsh_lynx")
    F.skin(1350, cell=.0100, dense=lambda P: np.where(P[:, 2] < .11, .7, 0))
    F.zone("belly", lambda P: np.where(P[:, 1] < .46, np.interp(P[:, 1], [-.42, -.28, -.05, .20, .46], [.76, .62, .555, .58, .62]) + .010 * np.sin(P[:, 1] * 40) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .075), -1) - np.where(P[:, 2] < .50, 9 * np.maximum(0, np.abs(P[:, 0]) - .13), 0))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .08, .27 - P[:, 2] + .045 * np.cos(TAU * (P[:, 1] + .165) / .11), -1))
    F.zone("tip", lambda P: P[:, 1] - .625)
    F.zone("back", lambda P: np.where((P[:, 1] > -.36) & (P[:, 1] < .56), P[:, 2] - row(P, [-.36, -.15, .10, .34, .56], [.80, .735, .755, .765, .735]) + .055 * np.abs((P[:, 1] * 7.5) % 1 - .5) - .022, -1))
    F.put({"": COAT, "belly": PALE, "sock": DARK, "tip": DARK, "back": "dirt"}, shade={"": .34, "back": .62, "belly": .42, "sock": .46, "tip": .40}, angle=15, grad=("z", -.10, .10))
    b = F.b
    feet(b, tips, "bone")
    sign(F, (((.33, .74), (.25, .60)), ((.40, .74), (.32, .58)), ((.46, .72), (.39, .58))), .032)
    # spots: short dark strokes in rows on the back and the shoulder
    for s in (1, -1):
        for y, z, L in ((-.27, .76, .075), (-.17, .755, .085), (-.06, .745, .080), (.05, .745, .085), (.15, .765, .070), (-.22, .665, .070), (-.11, .655, .075), (.00, .655, .070), (.11, .665, .065), (-.21, .56, .055)):
            paint(F, (y - L * .5, z + .012), (y + L * .5, z - .012), .034, DARK, n=5, side=s, lift=.005)
    for y, L in ((-.30, .13), (-.18, .13), (-.05, .12), (.08, .12), (.21, .12), (.34, .11)):
        fur(F, y, .70, 0, (0, 1, 0), L, .085, DARK, lift=.20, shade=.44)
    for y, z, a, L in ((-.36, .76, 146, .14), (-.33, .72, 164, .15), (-.29, .69, 180, .15), (-.40, .82, 120, .13)):
        fur(F, y, z, a, (-.10 if a < 170 else 0, .2, -1), L, .080, PALE, tilt=1.0, lift=.26, shade=.46)
    for y, z, a, L in ((-.36, .78, 60, .13), (-.34, .77, 96, .13), (-.38, .82, 26, .12)):
        fur(F, y, z, a, (.05, .85, -.4), L, .090, COAT, tilt=-.4, lift=.28, shade=.38)
    for s in (1, -1):
        for y, z, B in ((.55, .55, "UpperLeg"), (.52, .46, "UpperLeg"), (.02, .44, "LowerArm")):
            p, n = F.hit((s * .148, y + .3, z), (0, -1, 0)) if B == "UpperLeg" else F.hit((s * .148, .06, .41), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), .10, .070, .020, COAT, ("Left" if s > 0 else "Right") + B, lift=.36, shade=.36)
    for y, z in ((.60, .775), (.67, .81)):  # the bob: a ring of tufts, dark at the ends
        for q in range(6):
            o = V((S(TAU * q / 6 + y * 9), -.3 * C(TAU * q / 6 + y * 9), C(TAU * q / 6 + y * 9)))
            p, n = F.hit(V((0, y, z)) + o * .25, -o)
            tuft(F, p, n, (0, .85, .50), .115, .070, .020, COAT if y < .65 else DARK, F.weight(p), lift=.30, tip=DARK if y < .65 else None, cut=.4, shade=.40)
    for y, z, a, L in ((.47, .72, 34, .10), (.52, .66, 88, .09), (.44, .72, 18, .10)):
        fur(F, y, z, a, (.05, .9, -.45), L, .085, COAT, lift=.18, shade=.36)
    lynx_head(b, COAT, DARK, PALE)
    grow(b, ("Head", "Jaw"), (0, -.46, .88), 1.24)
    even(b, .03)
    return b


def lynx_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.46, .89, .100, .100), (0, -.55, .930, .132, .118), (0, -.635, .925, .126, .108), (0, -.705, .895, .070, .075), (0, -.755, .885, .050, .056)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.028, -.745, .868, .031, .034), (.075, -.67, .872, .040, .044)], "Head", .02)
    H.mass([(.050, -.690, .985, .032, .022), (.088, -.65, .990, .032, .022)], "Head", .02)
    H.carve([(.082, -.735, .945, .030, .028)], .015)
    H.skin(560, cell=.0085)
    H.zone("mask", lambda P: np.maximum(np.where(P[:, 1] < -.68, .905 - P[:, 2], -1), .885 - P[:, 2] + .3 * np.minimum(0, P[:, 1] + .60)))
    H.put({"": COAT, "mask": PALE}, shade={"": .40, "mask": .48}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.58, .830, .078, .038), (0, -.67, .812, .056, .030), (0, -.735, .806, .042, .024)], "Jaw", .015, 4)
    J.skin(130, cell=.0085)
    J.put(PALE, shade=.42, angle=15, grad=("z", -.05, .05))
    nose(b, -.820, .893, .92, "flesh")
    lips(b, (-.62, .845), (-.765, .838), .060, .034)
    block(b, [(-.004, -.802, .872), (.004, -.802, .872), (-.004, -.788, .846), (.004, -.788, .846), (0, -.79, .86)], "black", "Head", shade=.3, ao=.3)
    fang(b, .028, -.768, .842, .034, .0095, "Head", out=.003, sink=.010)
    fang(b, .028, -.745, .822, .026, .0085, "Jaw", up=True, out=.003, sink=.008)
    p, _ = H.hit((.36, -.93, .942), (-.60, .55, 0))
    n = V((.60, -.78, .14)).normalized()
    eye(b, p - n * .006, V((.60, -.79, .12)).normalized(), .066, .054, 14, "e_gold", "black", lid=COAT)
    for x, y, z, L in ((0, -.50, 1.0, .13), (.052, -.47, .97, .13), (-.052, -.47, .97, .13), (0, -.44, .95, .13), (.085, -.45, .92, .12), (-.085, -.45, .92, .12)):  # nape
        p, n = H.hit((x * 3, y + .5, z + .3), (-x * 2, -.5, -.3))
        tuft(H, p, n, (x * 2, .8, -.55), L, .080, .018, COAT if x else DARK, "Head", lift=.22, shade=.46)
    for s in (1, -1):
        for x, L in ((.030, .10), (.062, .12), (.094, .10)):  # dark stripes from the brow over the skull
            p, n = H.hit((s * x, -.66 + x * .3, 2), (0, 0, -1))
            tuft(H, p, n, (s * .15, 1, 0), L, .036, .010, DARK, "Head", lift=.06, shade=.42)
        # ears with long brushes
        e = [(.022, -.562, 1.018), (.142, -.518, .955), (.085, -.485, .995), (.070, -.552, 1.105), (.170, -.518, 1.055), (.118, -.495, 1.085)]
        block(b, e + [(.142, -.525, 1.165)], COAT, "Head", side=s, shade=.40, name="ear")
        block(b, [(.058, -.568, 1.040), (.122, -.545, 1.000), (.090, -.566, 1.095), (.146, -.542, 1.060), (.134, -.542, 1.130), (.10, -.53, 1.04)], PALE, "Head", side=s, shade=.40, name="ear")
        b.add(sweep([V((s * .132, -.522, 1.125)), V((s * .148, -.514, 1.180)), V((s * .172, -.492, 1.235))], [(.022, .018), (.019, .015), (.001, .001)], n=5), DARK, "Head", shade=.36, angle=16, name="ear")
        # the beard: long locks that hang from the cheeks
        for y, z, L, d, c in ((-.545, .900, .13, (.66, .70, -.35), COAT), (-.605, .885, .17, (.34, .50, -.80), PALE), (-.640, .862, .14, (.22, .34, -.90), PALE), (-.565, .960, .12, (.55, .80, .10), COAT)):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .105, .022, c, "Head", lift=.22, tip=DARK if c == PALE else None, cut=.70, shade=.42)


# ------------------------------------------------------------------------------------------------ jackal

def yap_jackal(true=False):
    """The one idea: all ears and mouth. A thin red dog with a black saddle that always stands ready to shout."""
    COAT, DARK, PALE = "terracotta", "cloth_black", "cloth_cream"
    F = Flesh("yap_jackal")
    F.mass([(0, .40, .74, .082, .092), (0, .24, .73, .098, .105), (0, .05, .70, .108, .130), (0, -.15, .70, .130, .172), (0, -.28, .76, .110, .150)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .05, 5)
    F.mass([(0, -.27, .80, .092, .125), (0, -.36, .93, .074, .092), (0, -.42, 1.03, .070, .078)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .43, .76, .042, .044), (0, .56, .72, .044, .046), (0, .70, .60, .050, .054), (0, .77, .48, .026, .028)], ["Hips", "Tail1", {"Tail1": .4, "Tail2": .6}, "Tail2"], .03)
    tips = legs(F, "yap_jackal")
    F.skin(1300, cell=.0090, dense=lambda P: np.where(P[:, 2] < .10, .7, 0))
    F.zone("pale", lambda P: np.where(P[:, 1] < .40, np.interp(P[:, 1], [-.40, -.25, 0, .2, .4], [.93, .70, .60, .64, .66]) - P[:, 2] - 1.4 * np.maximum(0, np.abs(P[:, 0]) - .060), -1) - np.where(P[:, 2] < .54, 9 * np.maximum(0, np.abs(P[:, 0]) - .11), 0))
    F.zone("saddle", lambda P: np.where((P[:, 1] > -.36) & (P[:, 1] < .60), P[:, 2] - row(P, [-.36, -.24, -.12, .10, .30, .60], [1.0, .84, .745, .755, .785, .75]) + .022 * np.sin(P[:, 1] * 42), -1))
    F.zone("tip", lambda P: P[:, 1] - .655)
    F.put({"": COAT, "pale": PALE, "saddle": DARK, "tip": DARK}, shade={"": .40, "pale": .44, "saddle": .56, "tip": .50}, angle=15, grad=("z", -.10, .10))
    b = F.b
    feet(b, tips)
    sign(F, (((.26, .725), (.19, .60)), ((.32, .725), (.25, .59)), ((.38, .72), (.31, .58))), .028)
    # the saddle: overlapping dark locks with pale ends, like roof tiles
    for i, y in enumerate((-.30, -.20, -.10, 0, .10, .20, .30)):
        for a in ((0, 40) if i % 2 else (20, 58)):
            fur(F, y, .72, a, (.1 * S(math.radians(a)), .95, -.15), .15, .092, DARK, T=.018, lift=.20, tip="ash" if a < 45 else None, cut=.42, shade=.54)
    for y, z, a, L in ((-.33, .84, 150, .12), (-.31, .79, 164, .13), (-.27, .74, 180, .14), (-.37, .92, 130, .11)):
        fur(F, y, z, a, (-.12 if a < 170 else 0, .2, -1), L, .070, PALE, tilt=1.1, lift=.26, shade=.46)
    for i, (y, z, L) in enumerate(((.54, .73, .13), (.62, .67, .17), (.70, .60, .19))):
        for a in (0, 90, 180, 270):
            q = math.radians(a + 45 * (i % 2))
            o = V((S(q), .7 * C(q), .7 * C(q)))
            p, n = F.hit(V((0, y, z)) + o * .3, -o)
            tuft(F, p, n, (0, .60, -.80), L, .078, .024, COAT if i < 1 else DARK, F.weight(p), lift=.20, shade=.48)
    jackal_head(b, COAT, DARK, PALE)
    grow(b, ("Head", "Jaw"), (0, -.42, 1.03), 1.14)
    even(b, .03)
    return b


def jackal_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.41, 1.045, .078, .080), (0, -.49, 1.080, .104, .092), (0, -.57, 1.068, .096, .082), (0, -.65, 1.035, .060, .055), (0, -.75, 1.015, .044, .042), (0, -.80, 1.010, .038, .036)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.062, -.50, 1.030, .040, .044), (.050, -.60, 1.015, .030, .034)], "Head", .03)
    H.mass([(.040, -.615, 1.120, .026, .018), (.066, -.575, 1.128, .026, .018)], "Head", .02)
    H.skin(480, cell=.0075)
    H.zone("mask", lambda P: np.interp(P[:, 1], [-.85, -.68, -.58, -.45], [1.008, 1.012, 1.040, 1.00]) - P[:, 2])
    H.zone("bridge", lambda P: np.minimum(P[:, 2] - np.interp(P[:, 1], [-.85, -.66, -.60, -.42], [1.020, 1.055, 1.130, 1.10]), .024 - np.abs(P[:, 0])))
    H.put({"": COAT, "mask": PALE, "bridge": DARK}, shade={"": .42, "mask": .46, "bridge": .52}, angle=15, grad=("z", -.07, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.53, .975, .058, .032), (0, -.64, .952, .042, .025), (0, -.74, .938, .032, .020), (0, -.765, .935, .026, .017)], "Jaw", .015, 4)
    J.skin(140, cell=.0075)
    J.put(PALE, shade=.42, angle=15, grad=("z", -.05, .05))
    nose(b, -.862, 1.012, .82)
    lips(b, (-.56, .985), (-.795, .978), .050, .026)
    b.add(kit.patch(lambda u, v: V(((u - .5) * .050 * (1 - .4 * v * v), -.60 - .150 * v, .978 - .014 * v + .005 * abs(2 * u - 1))), 2, 3, .010, 0, out=(0, -.3, 1)), "petal_pink", "Jaw", shade=.42, angle=20, ao=.3, name="mouth")
    fang(b, .026, -.785, .980, .034, .0085, "Head", out=.003, sink=.008)
    fang(b, .034, -.710, .978, .018, .0080, "Head", sink=.008)
    fang(b, .021, -.760, .950, .028, .0080, "Jaw", up=True, out=.003, sink=.008)
    p, _ = H.hit((.32, -.83, 1.078), (-.60, .55, 0))
    n = V((.66, -.73, .14)).normalized()
    eye(b, p - n * .010, n, .056, .040, 16, "e_yellow", "black")
    for s in (1, -1):
        # ears: as tall as the whole head, wide open to the front
        block(b, [(.014, -.490, 1.155), (.106, -.455, 1.100), (.060, -.430, 1.140), (.048, -.520, 1.250), (.205, -.470, 1.205), (.120, -.435, 1.230), (.130, -.510, 1.335), (.225, -.480, 1.290), (.212, -.480, 1.385)], COAT, "Head", side=s, shade=.38, name="ear")
        block(b, [(.036, -.508, 1.165), (.098, -.482, 1.125), (.066, -.534, 1.245), (.184, -.494, 1.210), (.136, -.524, 1.320), (.206, -.498, 1.285), (.198, -.498, 1.350), (.11, -.47, 1.21)], "flesh", "Head", side=s, shade=.34, name="ear")
        block(b, [(.158, -.514, 1.342), (.228, -.482, 1.305), (.218, -.476, 1.400), (.190, -.466, 1.325)], DARK, "Head", side=s, shade=.5, name="ear")
        for y, z, L, d in ((-.50, 1.045, .12, (.50, .80, -.10)), (-.53, 1.005, .11, (.40, .65, -.60))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .062, .018, PALE, "Head", lift=.40, shade=.46)


# ------------------------------------------------------------------------------------------------ skunk

def stripe_skunk(true=False):
    """The one idea: the tail. A white-striped plume, larger than the animal below it, that stands up like a flag."""
    COAT, WHITE = "cloth_black", "cloth_white"
    F = Flesh("stripe_skunk")
    F.mass([(0, .30, .29, .110, .125), (0, .16, .31, .140, .150), (0, 0, .30, .135, .140), (0, -.16, .28, .118, .122), (0, -.24, .29, .100, .110)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .04, 5)
    F.mass([(0, -.24, .30, .092, .098), (0, -.33, .34, .080, .084)], ["Chest", {"Neck": .5, "Head": .5}], .04, 4)
    F.mass([(0, .33, .33, .050, .050), (0, .43, .43, .060, .062), (0, .47, .62, .075, .070), (0, .42, .80, .060, .055)], ["Hips", "Tail1", {"Tail1": .4, "Tail2": .6}, "Tail2"], .03)
    tips = legs(F, "stripe_skunk")
    F.skin(1000, cell=.0078, dense=lambda P: np.where(P[:, 2] < .06, .7, 0))
    F.put(COAT, shade=.52, angle=16, grad=("z", -.08, .08))
    b = F.b
    feet(b, tips, "bone")
    sign(F, (((.17, .33), (.11, .22)), ((.22, .325), (.17, .21)), ((.27, .31), (.22, .21))), .024)
    for y, z, a, L in ((-.20, .29, 74, .10), (-.12, .29, 100, .11), (-.02, .30, 78, .12), (.06, .30, 104, .12), (.02, .31, 58, .11), (-.22, .29, 122, .09)):
        fur(F, y, z, a, (.1, .85, -.45), L, .080, COAT, r=.5, T=.018, lift=.26, shade=.50)
    for y, z, a, L in ((.29, .30, 24, .11), (.33, .27, 50, .10), (.33, .25, 90, .09), (.34, .24, 125, .08)):  # below the tail
        fur(F, y, z, a, (.05, .6, -.8), L, .075, COAT, r=.5, tilt=1.2, T=.018, lift=.28, shade=.54)
    for i, y in enumerate((-.25, -.18, -.11, -.04, .03, .10, .17, .24)):  # two white stripes from the nape to the tail
        fur(F, y, .30, (12, 20, 27, 32, 34, 32, 26, 16)[i], (.0, 1, .04), .125, .066, WHITE, r=.5, T=.016, lift=.16, shade=.46 + .05 * (i % 2))
    # the plume: rings of long locks, white on the outer sides and at the top, that fall outwards like a fountain
    for i, (y, z, L) in enumerate(((.415, .41, .17), (.455, .50, .22), (.470, .59, .27), (.460, .68, .30), (.440, .76, .30))):
        for j in range(8):
            q = TAU * (j + .5 * (i % 2)) / 8
            o = V((S(q), C(q), .1))
            p, n = F.hit(V((0, y, z)) + o * .3, -o)
            side = abs(S(q)) > .55
            tuft(F, p, n, (S(q) * .55, C(q) * .55, .95), L, .098, .024, WHITE if side else COAT, F.weight(p), lift=.34, tip=COAT if side and i < 2 else None, cut=.5, shade=.46 + .06 * (j % 2))
    for q, L in ((0, .26), (1.26, .24), (2.51, .25), (3.77, .25), (5.03, .24)):
        b.add(sweep([V((0, .420, .80)), V((.05 * S(q), .420 + .05 * C(q), .80 + L * .55)), V((.13 * S(q), .420 + .13 * C(q), .80 + L))], [(.050, .028), (.042, .024), (.001, .001)], n=4, up=(S(q), C(q), 0)), WHITE, "Tail2", shade=.50, angle=14, name="fur")
    H = Flesh("head", b)
    H.mass([(0, -.32, .345, .082, .082), (0, -.39, .365, .098, .088), (0, -.46, .350, .078, .070), (0, -.535, .322, .044, .042), (0, -.575, .312, .032, .031)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .015, 4)
    H.mass([(.056, -.41, .330, .040, .042)], "Head", .02)
    H.mass([(.046, -.455, .402, .030, .016)], "Head", .015)
    H.skin(420, cell=.0065)
    H.zone("blaze", lambda P: np.where(P[:, 2] > .33, row(P, [-.56, -.48, -.40, -.30], [.008, .014, .026, .032]) - np.abs(P[:, 0]), -1))
    H.put({"": COAT, "blaze": WHITE}, shade={"": .54, "blaze": .48}, angle=15, grad=("z", -.06, .06))
    J = Flesh("jaw", b)
    J.mass([(0, -.41, .290, .048, .026), (0, -.48, .276, .032, .019), (0, -.525, .273, .021, .013)], "Jaw", .01, 4)
    J.skin(110, cell=.0065)
    J.put(COAT, shade=.46, angle=15, grad=("z", -.04, .04))
    nose(b, -.622, .312, .66, "flesh")
    lips(b, (-.44, .300), (-.57, .288), .044, .022)
    p, _ = H.hit((.26, -.66, .378), (-.60, .55, 0))
    n = V((.66, -.73, .16)).normalized()
    eye(b, p - n * .006, n, .054, .050, 12, "e_gold", "black", round_=.34, lid=COAT)
    for s in (1, -1):
        # cupped ears that lean outwards
        block(b, [(.040, -.385, .435), (.098, -.360, .405), (.066, -.335, .425), (.056, -.385, .478), (.116, -.358, .448), (.084, -.340, .468), (.096, -.368, .494)], COAT, "Head", side=s, shade=.50, name="ear")
        block(b, [(.054, -.390, .440), (.094, -.374, .418), (.064, -.391, .470), (.108, -.371, .446), (.092, -.379, .480), (.08, -.35, .45)], "flesh", "Head", side=s, shade=.34, name="ear")
        for y, z, L, d in ((-.38, .350, .12, (.6, .8, -.15)), (-.40, .325, .12, (.55, .65, -.5)), (-.42, .305, .09, (.4, .5, -.7))):
            p, n = H.hit((s * .4, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .056, .016, COAT, "Head", lift=.36, shade=.52)
    grow(b, ("Head", "Jaw"), (0, -.33, .34), 1.20)
    even(b, .03)
    return b
