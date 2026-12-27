"""Animals on two legs that are larger than the runners of dinos.py, and those of them that fly: tyrant, wyvern, crag wing, phoenix, harpy."""
from heavy import *  # noqa: F401,F403
from heavy import Flesh, V, np, math, S, C, TAU, sweep, hull, block, eye, fang, tuft, fur, paint, lips, even, grow, row, ragged, sign, spike, boss, ribs  # noqa: F401
from parts import leg, toes, claw, OUTSIDE, bat_wing
from winged import feather_wing, plumes


def scale(b, k):
    """The finished animal, k times as large (its bones and movements: pets.scaled)."""
    b.v = [p * k for p in b.v]
    if getattr(b, "joints", None) and "wing" in b.joints:
        s0, el, wr, tips = b.joints["wing"]
        b.joints["wing"] = (s0 * k, el * k, wr * k, [t * k for t in tips])
    return b


def strider(name, trunk, tail, neck, thigh=1.0, foot=.030, arm=0, back=0.0, span=26, long_=.165, heel=True):
    """A body on two legs. trunk = masses from the rump to the chest (Hips, Hips, Spine, Chest); tail = masses from its root to the tip; neck = three masses."""
    F = Flesh(name)
    F.mass(trunk, ["Hips"] * (len(trunk) - 2) + ["Spine" if len(trunk) < 5 else {"Spine": .5, "Chest": .5}, "Chest"], .07, 5)
    if tail:
        F.mass(tail, [{"Tail1": .4, "Hips": .6}, "Tail1"] + ["Tail2"] * (len(tail) - 2), .06, 5)
    F.mass(neck, ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    t = thigh
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.085, .11, .74, .090 * t, .150 * t), (.165, .015, .575, .092 * t, .145 * t), (.180, -.075, .435, .058 * t, .078 * t)],
        [(.180, -.070, .435, .058 * t, .074 * t), (.184, .085, .300, .047 * t, .058 * t), (.186, .165, .205, .037 * t, .042 * t)], [(.186, .165, .205, .039 * t, .044 * t), (.188, .095, .100, .041 * t, .045 * t), (.190, .050, .060, .056 * t, .048 * t)]))
    if arm:
        leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.090, -.285, .745, .048, .060), (.140, -.300, .650, .038 * arm, .048 * arm), (.150, -.265, .590, .030 * arm, .036 * arm)],
            [(.150, -.268, .590, .030 * arm, .036 * arm), (.156, -.340, .560, .028 * arm, .032 * arm), (.158, -.405, .545, .022 * arm, .024 * arm)], [(.158, -.405, .545, .024 * arm, .025 * arm), (.160, -.425, .540, .030 * arm, .026 * arm), (.160, -.440, .535, .024 * arm, .022 * arm)]))
    tips = [(p, d, "LeftFoot") for p, d in toes(F, .190, .050, .048 * min(1.2, t), "LeftFoot", foot, long_, angles=(-span, 0, span))]
    if heel:
        tips.append((V((.188, .235, foot * .8)), V((0, 1, 0)), "LeftFoot"))
        F.mass([(.188, .110, .060, foot * 1.1, foot * 1.2), (.188, .235, foot * .9, foot * .8, foot * .8)], "LeftFoot", .02)
    return F, tips


def breast(F, rows, colors, L, W, tip=None, T=.018, **k):
    """Rows of small feathers down the front of the chest: (z, xs)."""
    for i, (z, xs) in enumerate(rows):
        for x in xs:
            p, n = F.hit((x, -1.6, z), (0, 1, 0))
            tuft(F, p, n, (x * 1.6, -.10, -1), L, W, T, colors[i % len(colors)], F.weight(p), lift=.16, tip=tip, cut=.45, **k)


def talons(b, tips, L, r, color="coal"):
    for p, d, B in tips:
        claw(b, p + d * .010, d, L, r, color, B)


THIN = lambda P: np.where(P[:, 2] < .12, .7, np.where((np.abs(P[:, 0]) > .08) & (P[:, 2] < .34), .55, 0))  # noqa: E731


# ------------------------------------------------------------------------------------------------ tyrant

def tyrant_king(true=False):
    """The one idea: a king: a crown of golden horns, a mantle of red feathers over the shoulders, and a jaw that is half of the head."""
    SKIN, BACK, PALE, MANTLE, GOLD = "cloth_purple", "cloth_navy", "skin_pale", "cloth_crimson", "gold"
    F, tips = strider("tyrant_king", [(0, .46, .775, .140, .155), (0, .26, .785, .180, .205), (0, .04, .775, .205, .240), (0, -.14, .775, .200, .245), (0, -.30, .84, .180, .220)],
                      [(0, .46, .775, .135, .150), (0, .72, .765, .098, .110), (0, .98, .785, .062, .070), (0, 1.22, .84, .034, .038), (0, 1.40, .90, .014, .016)],
                      [(0, -.28, .90, .165, .205), (0, -.42, 1.02, .150, .172), (0, -.52, 1.10, .142, .150)], thigh=1.45, foot=.044, arm=.95, span=27, long_=.180)
    F.skin(1900, cell=.0125, dense=lambda P: np.where(P[:, 2] < .12, .7, np.where((P[:, 1] < -.33) & (P[:, 2] < .68) & (np.abs(P[:, 0]) > .06), .7, np.where(P[:, 1] > .95, .5, 0))))
    F.zone("belly", lambda P: np.where(P[:, 1] < 1.1, np.interp(P[:, 1], [-.60, -.36, -.12, .30, .70, 1.1], [1.00, .80, .640, .665, .690, .76]) + .015 * np.sin(P[:, 1] * 50) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .085) - np.where((np.abs(P[:, 0]) > .06) & (P[:, 1] > -.2), 9, 0), -1))
    F.zone("back", lambda P: P[:, 2] - np.interp(P[:, 1], [-.55, -.30, 0, .30, .70, 1.0, 1.4], [1.10, .97, .90, .87, .80, .80, .89]) + .12 * np.abs((P[:, 1] * 5.5) % 1 - .5) - .03)  # tiger stripes run down from the back
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, np.where(P[:, 1] > -.25, .235 - P[:, 2] + .03 * np.sin(P[:, 1] * 50), .575 - P[:, 2] - .4 * (P[:, 1] + .33)), -1))
    F.put({"": SKIN, "belly": PALE, "back": BACK, "sock": BACK}, shade={"": .44, "belly": .44, "back": .44, "sock": .40}, angle=15, grad=("z", -.12, .10))
    b = F.b
    talons(b, tips, .070, .030, GOLD)
    sign(F, (((.13, .80), (.03, .60)), ((.21, .81), (.12, .59)), ((.29, .80), (.21, .62))), .036)
    hands_(b)
    # scales of the back: a double row of golden keels from the mantle to the tip of the tail
    for i, y in enumerate((.02, .14, .26, .38, .50, .62, .74, .86, .98, 1.09, 1.19)):
        k = float(np.interp(y, [0, .4, 1.2], [1, .85, .42]))
        for s in (1, -1):
            p, n = F.hit((s * .036 * k, y + .02 * s, 2), (0, 0, -1))
            block(b, [p + V(q) * k for q in ((-.024, -.045, -.02), (.024, -.045, -.02), (-.024, .050, -.02), (.024, .050, -.02), (0, -.01, .040), (0, .075, .062))], GOLD, F.weight(p), shade=.42 + .06 * (i % 2), name="plate")
    # the mantle: three rows of broad feathers, each with a golden hem
    for y, z, A, L, W in ((-.52, 1.06, (28, 62, 96, 130, 164), .19, .13), (-.42, .99, (12, 46, 80, 114, 148, 180), .23, .145), (-.31, .90, (28, 60, 92, 124, 156), .26, .155), (-.18, .84, (12, 42, 72, 102), .27, .155)):
        for a in A:
            q = math.radians(a)
            fur(F, y, z, a, (.14 * S(q), .85, -.42 if a > 25 else .05), L, W, MANTLE, r=.7, tilt=-.2, T=.026, lift=.24, tip="petal_yellow" if a < 120 else None, cut=.34, shade=.44 + .07 * ((a // 10) % 2))
    for y, L in ((-.60, .17), (-.50, .22), (-.39, .24), (-.27, .23), (-.14, .18)):  # its upright collar
        for a in (0, 15):
            fur(F, y, .95, a, (.35 * (a > 0), .70, .72), L * (.86 if a else 1), .105, MANTLE, r=.8, T=.022, lift=.62, tip=GOLD, cut=.35, shade=.50)
    for y, z, L in ((.10, .64, .13), (.13, .54, .12)):
        limb(F, (y, z), (.12, .75, -.62), L, .080, MANTLE, "LeftUpperLeg", lift=.22, T=.020, shade=.42)
    king_head(b, SKIN, BACK, PALE, GOLD)
    grow(b, ("Head", "Jaw"), (0, -.52, 1.10), 1.16)
    even(b, .03)
    return scale(b, 2.05)


def hands_(b, color="gold"):
    """Two small claws on a small arm."""
    for i in (-1, 1):
        p = V((.160 + .013 * i, -.450, .532))
        b.add(sweep([p, p + V((.004 * i, -.036, -.008)), p + V((.006 * i, -.052, -.040))], [(.012, .012), (.010, .010), (.001, .001)], n=5), color, "LeftHand", mirror=True, shade=.5, angle=20, name="claw")


def king_head(b, SKIN, BACK, PALE, GOLD):
    H = Flesh("head", b)
    H.mass([(0, -.51, 1.10, .140, .145), (0, -.63, 1.155, .165, .145), (0, -.78, 1.135, .132, .122), (0, -.92, 1.095, .108, .100), (0, -1.04, 1.070, .098, .088), (0, -1.09, 1.062, .084, .072)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.120, -.62, 1.075, .062, .080), (.100, -.76, 1.050, .046, .054)], "Head", .04)
    H.mass([(.050, -1.045, 1.125, .034, .030), (.062, -.92, 1.170, .036, .032), (.100, -.80, 1.225, .044, .034), (.140, -.70, 1.235, .044, .036)], "Head", .03)
    H.carve([(.138, -.800, 1.150, .036, .034)], .018)
    H.skin(720, cell=.0105)
    H.zone("top", lambda P: P[:, 2] - row(P, [-1.2, -1.0, -.85, -.70, -.5], [1.150, 1.158, 1.180, 1.215, 1.17]) + .02 * np.sin(P[:, 1] * 40))
    H.zone("mask", lambda P: row(P, [-1.2, -.95, -.75, -.5], [1.050, 1.045, 1.040, 1.02]) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": PALE}, shade={"": .46, "top": .46, "mask": .46}, angle=15, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.55, 1.000, .125, .070), (0, -.68, .950, .128, .062), (0, -.84, .915, .100, .052), (0, -.98, .905, .084, .046), (0, -1.04, .912, .070, .040)], "Jaw", .02, 4)
    J.skin(240, cell=.0110)
    J.zone("chin", lambda P: .915 + .015 * np.sin(P[:, 1] * 40) - P[:, 2])
    J.put({"": SKIN, "chin": PALE}, shade={"": .40, "chin": .42}, angle=15, grad=("z", -.08, .05))
    block(b, [(.108, -.66, 1.010), (.092, -.86, .995), (.074, -1.04, .990), (0, -.62, .99), (0, -1.07, .990)], "black", "Head", shade=.28, under=(0, 0, -1), ao=.3)
    block(b, [(.096, -.68, .992), (.078, -.86, .960), (.060, -1.00, .948), (0, -.66, .995), (0, -1.02, .945)], "cloth_crimson", "Jaw", shade=.22, under=(0, 0, 1), ao=.3, name="mouth")
    for y, x, L in ((-1.085, .040, .070), (-1.040, .066, .092), (-.985, .080, .070), (-.930, .088, .086), (-.870, .094, .064), (-.815, .100, .072), (-.755, .106, .050)):
        fang(b, x, y, 1.004, L, .0165, "Head", sink=.022)
    for y, x, z, L in ((-1.030, .044, .944, .062), (-.975, .062, .946, .048), (-.915, .072, .950, .060), (-.850, .082, .958, .044), (-.790, .090, .966, .048)):
        fang(b, x, y, z, L, .0150, "Jaw", up=True, sink=.020)
    p, _ = H.hit((.44, -1.10, 1.165), (-.62, .60, 0))
    n = V((.72, -.68, .14)).normalized()
    eye(b, p - n * .004, n, .088, .060, 14, "e_gold", "black", lid=BACK)
    for s in (1, -1):
        block(b, [(.038, -1.152, 1.100), (.062, -1.130, 1.102), (.070, -1.110, 1.082), (.046, -1.150, 1.074), (.04, -1.09, 1.09)], "black", "Head", side=s, shade=.2, ao=0)
        block(b, [(.040, -.905, 1.205), (.092, -.880, 1.212), (.140, -.815, 1.232), (.168, -.730, 1.250), (.050, -.870, 1.250), (.110, -.810, 1.275), (.145, -.720, 1.285), (.08, -.74, 1.24)], GOLD, "Head", side=s, shade=.42, name="plate")  # heavy brows
        for i, (y, x, r) in enumerate(((-1.04, .040, .022), (-.98, .046, .025), (-.92, .052, .028))):  # knobs on the bridge of the nose
            p, m = H.hit((s * x, y, 2), (0, 0, -1))
            block(b, [p + V((dx, dy, -.012)) for dx in (-r, r) for dy in (-r, r * 1.2)] + [p + V((0, r, r * 1.15))], GOLD, "Head", shade=.46, name="plate")
    # the crown: seven horns in a ring round the back of the skull
    c = V((0, -.585, 1.225))
    for a, L, r in ((0, .30, .044), (32, .265, .040), (64, .225, .037), (96, .180, .032)):
        for s in ((1,) if a == 0 else (1, -1)):
            q = math.radians(a) * s
            o = V((S(q) * .118, .035 * C(q) * 0 + .02, C(q) * .055 - (.02 if a > 60 else 0)))
            d = V((S(q) * .95, .42, C(q) * .92 + .18)).normalized()
            p = c + o
            P = [p - d * .04, p + d * L * .42 + V((0, .015, 0)), p + d * L * .74 + V((0, .012, .010)), p + d * L + V((0, -.020, .030))]
            b.add(sweep(P[:3], [(r, r), (r * .74, r * .74), (r * .46, r * .46)], n=6), GOLD, "Head", shade=.52, angle=22, name="horn")
            b.add(sweep([P[2] - (P[3] - P[2]) * .02, P[3]], [(r * .465, r * .465), (.001, .001)], n=6), "hair_white", "Head", shade=.62, angle=22, name="horn")
    ring = [V((.150 * S(q), -.600 + .075 * C(q) * 0, 1.225 + .085 * C(q))) for q in np.linspace(-1.75, 1.75, 10)]
    b.add(sweep(ring, [(.026, .034)] * 10, n=5, up=(0, 1, 0)), GOLD, "Head", shade=.40, angle=20, name="horn")


# ------------------------------------------------------------------------------------------------ wyvern

def frost_wyvern(true=False):
    """The one idea: winter with wings: white hide, a mane and a tail of blue icicles that glow from within."""
    SKIN, BACK, PALE, ICE, GLOW = "fur_white", "cloth_blue", "hair_white", "crystal_blue", "e_cyan"
    F, tips = strider("frost_wyvern", [(0, .42, .785, .095, .105), (0, .24, .790, .130, .150), (0, .04, .785, .150, .180), (0, -.14, .800, .158, .195), (0, -.28, .86, .130, .165)],
                      [(0, .42, .785, .095, .105), (0, .68, .755, .068, .074), (0, .94, .745, .047, .050), (0, 1.20, .79, .034, .035), (0, 1.42, .87, .026, .026)],
                      [(0, -.26, .92, .118, .150), (0, -.40, 1.09, .086, .102), (0, -.50, 1.25, .078, .086)], thigh=1.05, foot=.030, span=28)
    F.skin(1650, cell=.0110, dense=lambda P: np.where(P[:, 1] > .85, .6, THIN(P)))
    F.zone("belly", lambda P: np.where(P[:, 1] < 1.0, np.interp(P[:, 1], [-.60, -.40, -.14, .30, .70, 1.0], [1.18, .95, .690, .690, .690, .70]) - P[:, 2] - 1.2 * np.maximum(0, np.abs(P[:, 0]) - .065), -1))
    F.zone("back", lambda P: P[:, 2] - np.interp(P[:, 1], [-.60, -.42, -.25, 0, .30, .70, 1.0, 1.4], [1.25, 1.14, .99, .885, .855, .775, .755, .86]) + .10 * np.abs((P[:, 1] * 6) % 1 - .5) - .03)
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .30 - P[:, 2] + .035 * np.sin(P[:, 1] * 44), -1))
    F.put({"": SKIN, "belly": "crystal_blue", "back": BACK, "sock": BACK}, shade={"": .40, "belly": .66, "back": .42, "sock": .40}, angle=15, grad=("z", -.14, .08))
    b = F.b
    talons(b, tips, .056, .020, GLOW)
    sign(F, (((.12, .78), (.02, .60)), ((.19, .79), (.10, .59)), ((.26, .78), (.18, .61))), .030)
    # the ridge of ice: tall clear blades with a lit core, small ones between them
    for i, (y, L) in enumerate(((-.60, .13), (-.52, .18), (-.43, .22), (-.33, .22), (-.22, .20), (-.10, .18), (.02, .17), (.14, .17), (.26, .16), (.38, .15), (.50, .14), (.62, .13), (.74, .12), (.86, .11), (.98, .10), (1.10, .09), (1.21, .09))):
        front = (0, 0, -1) if y > -.25 else (0, -.45, -1)
        p, n = F.hit((0, y - front[1] * .6, p_top(y)), front)
        ice(b, p, n * .75 + V((0, .75, 0)), L * (1.0 if i % 2 == 0 else .72), .030 if i % 2 == 0 else .024, ICE if i % 2 == 0 else GLOW, F.weight(p))
        if i % 2 == 0 and -.5 < y < 1.0:
            for s in (1, -1):
                p, n = F.hit((s * .045, y + .05 - front[1] * .6, p_top(y)), front)
                ice(b, p, n * .6 + V((s * .45, .85, 0)), L * .60, .018, ICE, F.weight(p))
    o = V((0, 1.40, .865))  # the tail ends in a star of icicles
    for d, L, r in (((0, 1, .45), .34, .034), ((.55, .9, .15), .26, .026), ((-.55, .9, .15), .26, .026), ((0, .7, 1.0), .22, .024), ((0, 1, -.30), .20, .024)):
        ice(b, o, d, L, r, GLOW if d[0] == 0 and L > .3 else ICE, "Tail2")
    for y, z, L in ((.10, .64, .12), (.13, .54, .11), (.02, .50, .09)):
        for s in (1, -1):
            p, n = F.hit((s * .9, y, z), (-s, 0, 0))
            ice(b, p, (s * .30, .75, -.40), L, .018, ICE, ("Left" if s > 0 else "Right") + "UpperLeg")
    bat_wing(F, (.115, -.18, .93), (.105, .24, .84), .98, "cloth_blue", GLOW, SKIN, ICE, ICE, claw=OUTSIDE)
    frost_head(b, SKIN, BACK, ICE, GLOW)
    grow(b, ("Head", "Jaw"), (0, -.50, 1.25), 1.20)
    even(b, .03)
    return scale(b, 1.45)


def p_top(y):
    return 1.95 if y < -.25 else 1.6


def ice(b, p, d, L, r, color, w):
    """An icicle: six-sided, thickest at a third of its length."""
    d = V(d).normalized()
    p = V(p)
    g = dict(ao=0, occlude=False) if color.startswith("e_") else {}
    b.add(sweep([p - d * .02, p + d * L * .30, p + d * L], [(r * .8, r * .8), (r, r), (.001, .001)], n=5, twist=.3), color, w, shade=.56, angle=10, name="crest", **g)


def frost_head(b, SKIN, BACK, ICE, GLOW):
    H = Flesh("head", b)
    H.mass([(0, -.49, 1.25, .080, .085), (0, -.59, 1.285, .102, .092), (0, -.70, 1.265, .080, .078), (0, -.82, 1.230, .060, .060), (0, -.92, 1.212, .050, .048), (0, -.955, 1.208, .042, .040)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .015, 4)
    H.mass([(.070, -.60, 1.225, .044, .050), (.060, -.72, 1.200, .032, .036)], "Head", .03)
    H.mass([(.030, -.915, 1.245, .020, .018), (.045, -.755, 1.310, .026, .020), (.076, -.665, 1.330, .028, .022)], "Head", .02)
    H.carve([(.084, -.735, 1.265, .025, .024)], .012)
    H.skin(560, cell=.0072)
    H.zone("top", lambda P: P[:, 2] - row(P, [-1.0, -.85, -.70, -.5], [1.243, 1.265, 1.312, 1.28]) + .012 * np.sin(P[:, 1] * 60))
    H.zone("mask", lambda P: row(P, [-1.0, -.80, -.62, -.5], [1.188, 1.185, 1.190, 1.17]) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": ICE}, shade={"": .46, "top": .44, "mask": .62}, angle=15, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.56, 1.170, .072, .042), (0, -.70, 1.135, .058, .034), (0, -.84, 1.115, .044, .027), (0, -.91, 1.112, .036, .024)], "Jaw", .015, 4)
    J.skin(170, cell=.0075)
    J.put(SKIN, shade=.40, angle=15, grad=("z", -.05, .04))
    block(b, [(.060, -.62, 1.180), (.046, -.80, 1.170), (.032, -.93, 1.168), (0, -.60, 1.17), (0, -.95, 1.168)], "black", "Head", shade=.30, under=(0, 0, -1), ao=.3)
    block(b, [(.050, -.64, 1.166), (.036, -.82, 1.140), (0, -.62, 1.165), (0, -.88, 1.134)], GLOW, "Jaw", shade=.30, under=(0, 0, 1), ao=0, name="mouth")
    for y, x, L in ((-.935, .024, .046), (-.880, .036, .034), (-.820, .043, .030), (-.755, .049, .026)):
        fang(b, x, y, 1.176, L, .0100, "Head", sink=.012)
    for y, x, z in ((-.900, .024, 1.130), (-.840, .034, 1.136), (-.775, .042, 1.146)):
        fang(b, x, y, z, .030, .0085, "Jaw", up=True, sink=.010)
    p, _ = H.hit((.30, -.95, 1.270), (-.62, .60, 0))
    n = V((.76, -.64, .12)).normalized()
    eye(b, p - n * .003, n, .064, .044, 16, "e_cyan", "black")
    for s in (1, -1):
        block(b, [(.018, -.975, 1.240), (.032, -.965, 1.240), (.034, -.950, 1.226), (.020, -.972, 1.222), (.02, -.93, 1.23)], "black", "Head", side=s, shade=.2, ao=0)
        block(b, [(.026, -.800, 1.300), (.058, -.775, 1.304), (.098, -.720, 1.322), (.112, -.655, 1.342), (.034, -.775, 1.328), (.078, -.710, 1.350), (.098, -.640, 1.358), (.05, -.68, 1.33)], BACK, "Head", side=s, shade=.50)
        # two pairs of horns of ice, swept back; icicles along the cheek and under the chin
        for P, r, col in (([(.056, -.600, 1.350), (.100, -.480, 1.440), (.130, -.330, 1.480), (.120, -.170, 1.560)], .034, ICE), ([(.088, -.590, 1.290), (.170, -.500, 1.320), (.220, -.385, 1.300)], .024, GLOW)):
            P = [V((s * x, y, z)) for x, y, z in P]
            m = len(P)
            b.add(sweep(P, [(r * (1 - .3 * i), r * (1 - .3 * i)) if i < m - 1 else (.001, .001) for i in range(m)], n=6), col, "Head", shade=.56, angle=14, name="horn")
        for x, y, z, d, L in ((.092, -.575, 1.235, (.75, .75, -.05), .13), (.088, -.600, 1.195, (.65, .70, -.40), .11), (.070, -.650, 1.165, (.45, .45, -.8), .09)):
            ice(b, (s * x, y, z), (s * d[0], d[1], d[2]), L, .017, ICE, "Head")
    for y, z, L in ((-.88, 1.100, .11), (-.82, 1.103, .085), (-.76, 1.106, .065)):
        ice(b, (0, y, z), (0, .25, -1), L, .015, ICE, "Jaw")


# ------------------------------------------------------------------------------------------------ crag wing

def crag_wing(true=False):
    """The one idea: a flying cliff: layers of red and yellow rock run through its hide and end in a blade of stone on its head."""
    ROCK, RED, SAND, STONE, PLATE = "terracotta", "cloth_crimson", "sand", "stone_warm", "slate"
    F, tips = strider("crag_wing", [(0, .34, .770, .085, .090), (0, .18, .790, .122, .140), (0, .00, .800, .140, .170), (0, -.16, .830, .150, .185), (0, -.27, .90, .120, .150)],
                      [(0, .34, .770, .082, .088), (0, .48, .750, .052, .054), (0, .62, .740, .030, .030), (0, .70, .740, .016, .016)],
                      [(0, -.24, .96, .105, .135), (0, -.36, 1.13, .078, .092), (0, -.43, 1.28, .074, .080)], thigh=.98, foot=.028, span=30)
    F.skin(1400, cell=.0105, dense=THIN)
    band = lambda P: P[:, 2] + .05 * P[:, 1] + .012 * np.sin(P[:, 1] * 24) + .010 * np.sin(P[:, 0] * 40)  # noqa: E731
    F.zone("sand", lambda P: np.maximum(.72 - band(P), np.minimum(band(P) - .865, .905 - band(P))))
    F.zone("red", lambda P: np.maximum(np.minimum(band(P) - .785, .825 - band(P)), np.minimum(band(P) - .985, 1.035 - band(P))))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .40 - P[:, 2] + .02 * np.sin(P[:, 1] * 44), -1))
    F.put({"": ROCK, "sand": SAND, "red": RED, "sock": STONE}, shade={"": .46, "sand": .44, "red": .44, "sock": .36}, angle=15, grad=("z", -.10, .10))
    b = F.b
    talons(b, tips, .056, .020, "coal")
    sign(F, (((.10, .77), (.00, .59)), ((.17, .78), (.08, .58)), ((.24, .77), (.16, .60))), .030)
    for i, (y, h) in enumerate(((-.30, .070), (-.19, .085), (-.07, .090), (.05, .085), (.17, .075), (.28, .062), (.38, .050), (.47, .040))):  # slabs along the back, like steps
        p, n = F.top(y)
        k = 1.0 + .2 * (i % 2)
        block(b, [p + V((x * h * .75 * k, dy * h, -.03)) for x in (-1, 1) for dy in (-.8, .8)] + [p + V((x * h * .5 * k, dy * h, h * .55 + .1 * h * x)) for x in (-1, 1) for dy in (-.4, 1.1)], (PLATE, SAND)[i % 2], F.weight(p), shade=.44, name="plate")
    for a in (25, 65, 105, 145):  # a ruff of chips where the neck begins
        fur(F, -.27, .97, a, (.2 * S(math.radians(a)), .8, -.35), .13, .095, PLATE if a in (25, 105) else SAND, r=.7, T=.030, lift=.26, shade=.46)
        fur(F, -.33, 1.07, a - 18, (.2 * S(math.radians(a)), .8, -.25), .11, .085, PLATE, r=.7, T=.028, lift=.26, shade=.52)
    e = V((0, .590, .742))  # the tail ends in a vane of rock, like the crest
    for s in (1, -1):
        b.add(hull([e + V((0, -.03, .014)), e + V((0, -.03, -.022)), e + V((s * .085, .15, .012)), e + V((s * .055, .28, .010)), e + V((0, .20, .022)), e + V((0, .20, -.012)), e + V((s * .085, .15, -.004))]), RED, "Tail2", shade=.5, angle=16, name="tail")
    b.add(hull([e + V((x, y, z)) for x, y, z in ((-.030, -.05, .008), (.030, -.05, .008), (0, .0, .045), (0, .18, .125), (0, .22, .02), (-.022, .09, .004), (.022, .09, .004))]), PLATE, "Tail2", shade=.54, angle=16, name="tail")
    bat_wing(F, (.110, -.17, .96), (.095, .20, .82), 1.06, ROCK, "petal_yellow", STONE, "coal", SAND, claw=OUTSIDE)
    crag_head(b, ROCK, RED, SAND, STONE)
    grow(b, ("Head", "Jaw"), (0, -.43, 1.28), 1.18)
    even(b, .03)
    return scale(b, 1.2)


def crag_head(b, ROCK, RED, SAND, STONE):
    H = Flesh("head", b)
    H.mass([(0, -.42, 1.28, .076, .080), (0, -.52, 1.315, .088, .086), (0, -.62, 1.295, .066, .070), (0, -.72, 1.265, .048, .054)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head"], .012, 4)
    H.mass([(.040, -.655, 1.345, .024, .018), (.066, -.590, 1.360, .026, .020)], "Head", .015)
    H.carve([(.072, -.640, 1.300, .022, .022)], .010)
    H.skin(420, cell=.0070)
    H.zone("mask", lambda P: 1.262 + .012 * np.sin(P[:, 1] * 50) - P[:, 2])
    H.zone("top", lambda P: P[:, 2] - row(P, [-.80, -.62, -.42], [1.300, 1.345, 1.33]))
    H.put({"": ROCK, "mask": SAND, "top": RED}, shade={"": .50, "mask": .50, "top": .46}, angle=15, grad=("z", -.06, .08))
    # the beak: long, edged, dark at the point; the lower half is the jaw
    up = [(0, -.70, 1.300), (0, -.86, 1.262), (0, -1.02, 1.215), (0, -1.16, 1.160)]
    for z0, col, bone in ((0, STONE, "Head"),):
        block(b, [(.050, -.700, 1.250), (.046, -.690, 1.300), (0, -.690, 1.330), (.026, -.93, 1.208), (.022, -.93, 1.240), (0, -.93, 1.262), (0, -.70, 1.245), (0, -.93, 1.200), (-.050, -.700, 1.250), (-.046, -.690, 1.300), (-.026, -.93, 1.208), (-.022, -.93, 1.240)], SAND, bone, shade=.46)
        block(b, [(.027, -.915, 1.210), (.023, -.915, 1.243), (0, -.915, 1.267), (0, -1.10, 1.172), (0, -1.175, 1.128), (0, -.915, 1.202), (.010, -1.08, 1.165), (-.027, -.915, 1.210), (-.023, -.915, 1.243), (-.010, -1.08, 1.165)], "coal", bone, shade=.50)
    block(b, [(.046, -.600, 1.225), (.044, -.700, 1.232), (.024, -.92, 1.190), (0, -.60, 1.195), (0, -.72, 1.185), (0, -.92, 1.165), (-.046, -.600, 1.225), (-.044, -.700, 1.232), (-.024, -.92, 1.190)], SAND, "Jaw", shade=.40)
    block(b, [(.025, -.905, 1.193), (-.025, -.905, 1.193), (0, -.905, 1.163), (0, -1.12, 1.146), (0, -1.03, 1.128)], "coal", "Jaw", shade=.44)
    block(b, [(.042, -.60, 1.240), (.040, -.72, 1.240), (.020, -.96, 1.190), (-.042, -.60, 1.240), (-.040, -.72, 1.240), (-.020, -.96, 1.190), (0, -.6, 1.225), (0, -.96, 1.18)], "black", "Head", shade=.3, ao=.3)
    for y, x, z in ((-.80, .036, 1.226), (-.86, .031, 1.216), (-.92, .025, 1.204)):
        fang(b, x, y, z, .024, .0080, "Head", sink=.010)
    p, _ = H.hit((.28, -.85, 1.308), (-.66, .55, 0))
    n = V((.80, -.58, .10)).normalized()
    eye(b, p - n * .002, n, .060, .046, 10, "e_gold", "black")
    # the crest: slabs of stone, each a layer of the cliff, longest in the middle
    for i, (z0, L, w, col, h) in enumerate(((1.325, .36, .036, STONE, .055), (1.360, .47, .032, RED, .050), (1.392, .53, .028, "petal_yellow", .046), (1.420, .44, .024, ROCK, .044), (1.446, .30, .019, STONE, .040))):
        y0 = -.62 + .035 * i
        d = V((0, 1, .36 + .10 * i)).normalized()
        u = V((0, -d.z, d.y))
        p = V((0, y0, z0))
        block(b, [p + d * t * L + u * v * h * (1 - .55 * t) + V((x * w * (1 - .6 * t), 0, 0)) for t in (0, 1) for v in (-.55, .55) for x in (-1, 1)] + [p + d * L * 1.13 + u * .2 * h, p + d * L * .5 + u * h * .75], col, "Head", shade=.46, name="horn")
    for s in (1, -1):
        block(b, [(.024, -.690, 1.340), (.050, -.672, 1.342), (.082, -.620, 1.352), (.092, -.560, 1.366), (.034, -.660, 1.366), (.066, -.610, 1.378), (.05, -.57, 1.37)], STONE, "Head", side=s, shade=.44)


# ------------------------------------------------------------------------------------------------ birds

def bird(name, trunk, neck, thigh=.88, foot=.024, long_=.150):
    F, tips = strider(name, trunk, None, neck, thigh=thigh, foot=foot, span=32, long_=long_)
    return F, tips


def plume(b, P, W, cols, w, T=.012, up=(0, 0, 1), eye_=None, shade=.46):
    """A long tail feather through the points P in up to three colours (root, middle, end); eye_ = (colour, colour) of the mark near its end. w = bones per point."""
    P = [V(p) for p in P]
    m = len(P)
    r = [W * k for k in np.interp(np.linspace(0, 1, m), [0, .25, .62, .86, 1], [.30, .62, 1.0, .80, .02])]
    cut = [0] + [round(m * (i + 1) / len(cols)) for i in range(len(cols))]
    for i, c in enumerate(cols):
        a, z = cut[i], min(m - 1, cut[i + 1])
        if z <= a:
            continue
        g = dict(ao=0, occlude=False) if c.startswith("e_") else {}
        for j in range(a, z):  # a piece per step, so that each one hangs on its own bones
            b.add(sweep([P[j], P[j + 1]], [(r[j] * .5, T), (max(.001, r[j + 1] * .5), T if j + 1 < m - 1 else .001)], n=4, up=up), c, w[j], shade=shade + .03 * (j % 2), angle=30, name="tail", **g)
    if eye_:
        q, n = P[int(m * .72)], V(up).normalized()
        d = (P[-1] - P[m // 2]).normalized()
        n = (n - d * n.dot(d)).normalized()
        x = d.cross(n)
        for k, c, h in ((1.0, eye_[0], .014), (.55, eye_[1], .020)):
            b.add(hull([q + d * W * .62 * k * C(a) + x * W * .40 * k * S(a) + n * e for a in (TAU * i / 8 for i in range(8)) for e in (h, -h)]), c, w[int(m * .72)], shade=.5, angle=20, name="tail", **(dict(ao=0, occlude=False) if c.startswith("e_") else {}))


def dawn_phoenix(true=False):
    """The one idea: the sky before sunrise: violet night at the ends of its feathers, then rose, then gold, and the sun itself on its breast."""
    NIGHT, ROSE, ORANGE, GOLD, SUN = "cloth_purple", "cloth_pink", "cloth_orange", "petal_yellow", "e_gold"
    F, tips = bird("dawn_phoenix", [(0, .34, .72, .080, .080), (0, .20, .765, .125, .130), (0, .03, .800, .150, .165), (0, -.13, .850, .150, .180), (0, -.24, .930, .118, .150)],
                   [(0, -.22, .99, .098, .125), (0, -.31, 1.14, .066, .080), (0, -.35, 1.28, .060, .064)])
    F.skin(1250, cell=.0100, dense=THIN)
    F.zone("sun", lambda P: np.where(P[:, 1] < .0, row(P, [-.45, -.30, -.10, 0], [1.10, 1.02, .82, .70]) + .02 * np.sin(P[:, 0] * 50) - P[:, 2], -1))
    F.zone("leg", lambda P: np.where(np.abs(P[:, 0]) > .10, .42 - P[:, 2], -1))
    F.put({"": ORANGE, "sun": GOLD, "leg": "gold"}, shade={"": .44, "sun": .52, "leg": .40}, angle=16, grad=("z", -.10, .12))
    b = F.b
    talons(b, tips, .056, .018, NIGHT)
    # breast and back in rows: gold in front, rose and violet towards the tail
    plumes(F, ((-.31, 1.12, (20, 60, 100, 140, 180), .11), (-.27, 1.03, (0, 40, 80, 120, 160), .13), (-.21, .95, (20, 60, 100, 140, 180), .15), (-.12, .88, (0, 40, 80, 120, 160), .16)), (ORANGE, "autumn"), tip=GOLD, W=.095, T=.020, lift=.17)
    plumes(F, ((-.02, .83, (20, 60, 100, 140), .17), (.08, .81, (0, 40, 80, 120), .17), (.18, .79, (20, 60, 100), .17)), (ROSE, ORANGE), tip=NIGHT, W=.100, T=.020, lift=.15)
    breast(F, ((1.14, (0,)), (1.07, (-.045, .045)), (1.0, (-.085, 0, .085)), (.93, (-.10, -.035, .035, .10)), (.86, (-.08, 0, .08))), (GOLD, "thatch"), .115, .085, shade=.54)
    for s in (1, -1):
        for y, z, L in ((.05, .60, .15), (.10, .56, .15), (-.03, .56, .13), (.03, .50, .13), (.08, .47, .11)):  # feathered thighs
            p, n = F.hit((s * .9, y, z), (-s, 0, 0))
            tuft(F, p, n, (s * .10, .50, -1), L, .080, .020, ORANGE, ("Left" if s > 0 else "Right") + "UpperLeg", lift=.18, tip=GOLD, cut=.4, shade=.44)
    sign(F, (((.14, .735), (.06, .60)), ((.20, .74), (.12, .60)), ((.255, .735), (.185, .61))), .026)
    feather_wing(F, (.115, -.12, .97), 1.02, NIGHT, ROSE, GOLD, ORANGE, tip="e_violet", wide=1.05)
    # the train: seven long plumes, each with a small sun
    for x, L, up, W in ((0, 1.45, .10, .150), (.30, 1.30, .02, .135), (-.30, 1.30, .02, .135), (.62, 1.05, -.06, .120), (-.62, 1.05, -.06, .120), (.16, .85, .30, .105), (-.16, .85, .30, .105)):
        P, w = [], []
        for j in range(10):
            t = j / 9
            P.append((x * .55 * t * L + x * .08, .30 + L * t * (1 - .08 * abs(x)), .745 + (up - .10) * t * L - .50 * L * t * t + .42 * L * t ** 3 + .02 * (up > .2)))
            w.append({"Tail1": 1} if P[-1][1] < .62 else {"Tail1": .5, "Tail2": .5} if P[-1][1] < .75 else {"Tail2": 1})
        plume(b, P, W, (ORANGE, ROSE, NIGHT), w, eye_=(GOLD, SUN))
    for a in (-55, -30, 0, 30, 55):  # the covert over its root
        q = math.radians(a)
        tuft(F, V((.05 * S(q), .30, .79 - .03 * abs(S(q)))), V((S(q) * .5, 0, 1)), (S(q) * .9, 1, -.12), .26, .10, .020, GOLD if a % 60 else ORANGE, "Tail1", lift=.10, tip=ROSE, cut=.4, shade=.50)
    dawn_head(b, ORANGE, GOLD, NIGHT, ROSE, SUN)
    grow(b, ("Head", "Jaw"), (0, -.35, 1.28), 1.28)
    even(b, .03)
    return scale(b, 1.25)


def dawn_head(b, ORANGE, GOLD, NIGHT, ROSE, SUN):
    H = Flesh("head", b)
    H.mass([(0, -.345, 1.28, .062, .066), (0, -.415, 1.325, .078, .076), (0, -.490, 1.310, .056, .056)], [{"Neck": .5, "Head": .5}, "Head", "Head"], .012, 4)
    H.mass([(.038, -.485, 1.350, .022, .015), (.058, -.435, 1.362, .022, .016)], "Head", .012)
    H.carve([(.064, -.478, 1.322, .018, .019)], .008)
    H.skin(330, cell=.0062)
    H.zone("mask", lambda P: np.minimum(-.43 - P[:, 1], .030 - np.abs(P[:, 2] - 1.320)))
    H.put({"": GOLD, "mask": ORANGE}, shade={"": .50, "mask": .44}, angle=16, grad=("z", -.06, .08))
    block(b, [(.036, -.520, 1.335), (.034, -.520, 1.298), (0, -.515, 1.355), (.020, -.590, 1.318), (0, -.590, 1.338), (0, -.645, 1.300), (0, -.655, 1.262), (.012, -.625, 1.285), (-.036, -.520, 1.335), (-.034, -.520, 1.298), (-.020, -.590, 1.318), (-.012, -.625, 1.285), (0, -.52, 1.292)], NIGHT, "Head", shade=.50)
    block(b, [(.030, -.480, 1.288), (0, -.480, 1.262), (.014, -.575, 1.288), (0, -.605, 1.280), (0, -.565, 1.264), (-.030, -.480, 1.288), (-.014, -.575, 1.288)], NIGHT, "Jaw", shade=.38)
    p, _ = H.hit((.26, -.67, 1.326), (-.66, .55, 0))
    n = V((.80, -.58, .10)).normalized()
    eye(b, p - n * .002, n, .054, .040, 14, "e_violet", "black", round_=.27)
    # the crown: a half sun of rays, violet at the ends
    for i, a in enumerate((-62, -38, -14, 14, 38, 62)):
        q = math.radians(a)
        d = V((S(q) * .75, .55, C(q))).normalized()
        L = (.17, .23, .29, .29, .23, .17)[i]
        o = V((.045 * S(q), -.405, 1.365 + .02 * C(q)))
        b.add(sweep([o - d * .02, o + d * L * .5 + V((0, .02, 0)), o + d * L * .78 + V((0, .045, 0))], [(.012, .008), (.026, .009), (.020, .008)], n=4, up=(0, 1, 0)), (GOLD, ORANGE)[i % 2], "Head", shade=.52, angle=20, name="ear")
        b.add(sweep([o + d * L * .775 + V((0, .0445, 0)), o + d * L + V((0, .075, 0))], [(.0205, .0085), (.001, .001)], n=4, up=(0, 1, 0)), SUN, "Head", shade=.5, angle=20, name="ear", ao=0, occlude=False)
    for s in (1, -1):
        block(b, [(.022, -.520, 1.346), (.044, -.505, 1.350), (.068, -.455, 1.360), (.074, -.405, 1.376), (.030, -.495, 1.368), (.058, -.440, 1.380), (.04, -.42, 1.37)], ORANGE, "Head", side=s, shade=.40)
        for y, z, L in ((-.42, 1.30, .13), (-.40, 1.27, .12)):
            p, n = H.hit((s * .5, y, z), (-s, 0, 0))
            tuft(H, p, n, (s * .35, .9, -.35), L, .055, .014, ROSE if z > 1.28 else ORANGE, "Head", lift=.28, tip=NIGHT, cut=.4, shade=.50)


def harpies(true=False):
    """The one idea: a storm hag: a white mask of bone in a wild ruff, ragged wings, and feet that are far too big."""
    DARK, RUST, STRAW, BONE, LEG = "bark_dark", "rust", "thatch", "bone", "stone_dark"
    F, tips = bird("harpies", [(0, .32, .72, .085, .090), (0, .18, .770, .130, .140), (0, .00, .820, .150, .170), (0, -.15, .885, .155, .180), (0, -.24, .955, .130, .150)],
                   [(0, -.22, .99, .115, .135), (0, -.32, 1.07, .090, .100), (0, -.40, 1.13, .078, .080)], thigh=1.0, foot=.034, long_=.190)
    F.skin(1250, cell=.0105, dense=THIN)
    F.zone("belly", lambda P: np.where(P[:, 1] < .2, row(P, [-.45, -.30, -.10, .2], [1.08, .98, .80, .70]) - P[:, 2], -1))
    F.zone("leg", lambda P: np.where(np.abs(P[:, 0]) > .10, .43 - P[:, 2], -1))
    F.put({"": DARK, "belly": STRAW, "leg": LEG}, shade={"": .44, "belly": .40, "leg": .44}, angle=16, grad=("z", -.10, .12))
    b = F.b
    talons(b, tips, .100, .028, "coal")
    for t, B in ((.30, "LeftFoot"),):
        for i, (y, z) in enumerate(((.105, .150), (.135, .195), (.100, .245), (.060, .290), (.010, .340))):  # scales down the shin
            block(b, [(.188 + dx * .034, y - .045 + dy, z + dz) for dx in (-1, 1) for dy, dz in ((0, .024), (-.012, -.018), (.03, .02))], "horn", "LeftFoot" if z < .2 else "LeftLowerLeg", side=1, shade=.56, name="plate")
            block(b, [(-.188 + dx * .034, y - .045 + dy, z + dz) for dx in (-1, 1) for dy, dz in ((0, .024), (-.012, -.018), (.03, .02))], "horn", "RightFoot" if z < .2 else "RightLowerLeg", side=1, shade=.56, name="plate")
    # torn feathers over the body
    plumes(F, ((-.17, .93, (30, 70, 110, 150, 180), .19), (-.07, .87, (10, 50, 90, 130, 170), .20), (.04, .83, (30, 70, 110, 150), .20), (.14, .80, (10, 50, 90, 130), .19), (.23, .77, (30, 70, 110), .17)), (DARK, RUST), tip=STRAW, W=.105, T=.022, lift=.19)
    breast(F, ((1.05, (-.04, .04)), (.98, (-.085, 0, .085)), (.91, (-.11, -.04, .04, .11)), (.84, (-.08, 0, .08)), (.77, (-.05, .05))), (RUST, DARK, STRAW), .15, .095, shade=.46)
    for s in (1, -1):
        for y, z, L in ((.05, .64, .18), (.11, .58, .18), (-.03, .62, .17), (-.09, .56, .15), (.03, .53, .16), (-.04, .49, .14), (.08, .47, .14)):
            p, n = F.hit((s * .9, y, z), (-s, 0, 0))
            tuft(F, p, n, (s * .10, .55, -1), L, .090, .022, RUST if z > .55 else DARK, ("Left" if s > 0 else "Right") + "UpperLeg", lift=.22, tip=STRAW, cut=.35, shade=.44)
    sign(F, (((.14, .735), (.06, .60)), ((.20, .74), (.12, .60)), ((.255, .735), (.185, .61))), .026)
    # the ruff: a wild wreath behind the mask
    c, ax = V((0, -.335, 1.10)), V((0, -.95, .30)).normalized()
    up = V((0, .30, .95))
    for ring, (back, r0, L, W, n_, lean, col, tip) in enumerate(((.05, .075, .30, .090, 13, .65, DARK, STRAW), (-.005, .075, .22, .080, 12, .42, RUST, DARK))):
        for i in range(n_):
            a = TAU * (i + .5 * ring) / n_
            o = V((1, 0, 0)) * S(a) + up * C(a)
            k = (1.0, .74, .90)[i % 3] * (1 + .35 * max(0, C(a)))
            d = (o - ax * lean).normalized()
            p = c - ax * back + o * r0
            b.add(sweep([p, p + d * L * k * .35, p + d * L * k * .72], [(W * .30, .016), (W * .50, .018), (W * .30, .012)], n=4, up=tuple(ax)), col, "Neck", shade=.44 + .06 * (i % 2), angle=16, name="tail")
            b.add(sweep([p + d * L * k * .715, p + d * L * k], [(W * .305, .0125), (.001, .001)], n=4, up=tuple(ax)), tip, "Neck", shade=.48, angle=16, name="tail")
    feather_wing(F, (.120, -.13, .99), 1.0, DARK, RUST, STRAW, DARK, tip="bone", wide=.86)
    for x, L, z in ((0, .52, .0), (.30, .46, -.02), (-.30, .46, -.02), (.62, .40, -.05), (-.62, .40, -.05)):  # a short torn tail
        P = [(x * (.10 + .55 * t * L), .28 + L * t, .765 + z * t - .10 * L * t) for t in np.linspace(0, 1, 6)]
        plume(b, P, .125, (RUST, DARK), [{"Tail1": 1}] * 3 + [{"Tail2": 1}] * 3, shade=.44)
    harpy_head(b, DARK, RUST, STRAW, BONE)
    grow(b, ("Head", "Jaw"), (0, -.40, 1.13), 1.30)
    even(b, .03)
    return scale(b, 1.25)


def harpy_head(b, DARK, RUST, STRAW, BONE):
    H = Flesh("head", b)
    H.mass([(0, -.39, 1.13, .080, .082), (0, -.46, 1.165, .098, .096), (0, -.53, 1.155, .076, .078)], [{"Neck": .5, "Head": .5}, "Head", "Head"], .012, 4)
    H.skin(260, cell=.0075)
    H.put(DARK, shade=.44, angle=16, grad=("z", -.06, .08))
    for s in (1, -1):  # the mask: plates of bone round deep black sockets
        k = dict(side=s, shade=.50, name="plate", angle=16)
        block(b, [(0, -.600, 1.215), (0, -.560, 1.262), (.060, -.572, 1.250), (.105, -.520, 1.232), (.112, -.500, 1.200), (.070, -.592, 1.205), (.02, -.622, 1.186), (0, -.625, 1.18), (.06, -.50, 1.21)], BONE, "Head", **k)  # brow
        block(b, [(.108, -.515, 1.200), (.112, -.490, 1.130), (.074, -.560, 1.070), (.034, -.600, 1.090), (.050, -.596, 1.128), (.088, -.555, 1.150), (.07, -.50, 1.13)], BONE, "Head", **k)  # cheek
        block(b, [(.030, -.585, 1.205), (.096, -.530, 1.200), (.090, -.535, 1.140), (.034, -.590, 1.130), (.06, -.50, 1.17)], "black", "Head", side=s, shade=.22, ao=0)
        for x, z in ((.040, 1.080), (.062, 1.072), (.084, 1.082)):  # stitched teeth below the cheek
            b.add(sweep([(s * x, -.560 + .25 * (x - .04), z + .02), (s * x, -.575 + .25 * (x - .04), z - .035)], [(.010, .010), (.001, .001)], n=4), BONE, "Head", shade=.56, name="tooth")
        block(b, [(.050, -.605, 1.246), (.100, -.560, 1.238), (.150, -.480, 1.290), (.060, -.580, 1.262), (.110, -.500, 1.275), (.200, -.400, 1.370)], RUST, "Head", side=s, shade=.50, name="horn")  # brows like horns
    # hooked beak
    block(b, [(.030, -.600, 1.180), (.034, -.595, 1.125), (0, -.625, 1.205), (0, -.690, 1.180), (.018, -.680, 1.145), (0, -.745, 1.130), (0, -.755, 1.070), (.010, -.725, 1.105), (0, -.62, 1.110), (-.030, -.600, 1.180), (-.034, -.595, 1.125), (-.018, -.680, 1.145), (-.010, -.725, 1.105)], "coal", "Head", shade=.58)
    block(b, [(.028, -.545, 1.105), (0, -.545, 1.065), (.014, -.660, 1.102), (0, -.690, 1.095), (0, -.640, 1.070), (-.028, -.545, 1.105), (-.014, -.660, 1.102)], "coal", "Jaw", shade=.42)
    n = V((.55, -.83, .06)).normalized()
    eye(b, V((.063, -.574, 1.170)), n, .050, .040, 18, "e_toxic", "black", round_=.20)
    for i, (x, y, L) in enumerate(((0, -.50, .24), (.035, -.48, .22), (-.035, -.48, .22), (.065, -.45, .19), (-.065, -.45, .19), (0, -.43, .22))):  # wild hair
        p, n = H.hit((x, y, 2), (0, 0, -1))
        tuft(H, p, n, (x * 7, .85, .75), L, .060, .016, RUST if i % 2 else DARK, "Head", lift=.6, tip=STRAW, cut=.35, shade=.50, name="ear")
