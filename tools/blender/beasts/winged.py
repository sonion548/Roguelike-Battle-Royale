"""Animals with feathered wings. feather_wing() uses the same bones as the dragon's wing (Wing1, Wing2, Wing3a to Wing3d), so it folds and beats in the same way."""
from mythic import *  # noqa: F401,F403
from mythic import Flesh, V, np, math, S, C, TAU, sweep, hull, block, eye, tuft, fur, paint, legs, feet, lips, even, grow, drop, row, ragged, sign, LEGS, horse

LEGS |= {"storm_griffin": dict(fore=(1.16, .98, .020, -.26), hind=(1.16, 1.34, .010, .42))}


def feather_wing(F, s0, k, long_, mid, small_, arm, tip=None, wide=1.0):
    """Primaries on the four fingers, secondaries along the forearm, three on the upper arm; two rows of coverts lie over their roots. long_, mid, small_ = colours of the rows."""
    b, s0 = F.b, V(s0)
    el, wr = s0 + V((.27, .22, .28)) * k, s0 + V((.48, .0, .62)) * k
    dirs = [V(d) for d in ((.62, .04, .36), (.80, .40, .04), (.62, .68, -.28), (.27, .72, -.48))]
    b.joints = dict(getattr(b, "joints", {}), wing=(s0, el, wr, [wr + d * k for d in dirs]))
    W1, W2, W3 = "LeftWing1", "LeftWing2", ["LeftWing3" + c for c in "abcd"]
    N = (dirs[0].cross(dirs[2])).normalized()
    N = N if N.z > 0 or N.y < 0 else -N  # points up and forward out of the wing

    def feather(p, d, L, W, T, color, w, end=None, bow=.05, lift=0.0, shade=.45, blunt=.34):
        d = V(d).normalized()
        n = (N - d * N.dot(d)).normalized()
        p = p + n * lift
        at = lambda t: p + d * L * t - n * L * bow * t * t * 2  # noqa: E731
        r = [(W * .26, T), (W * .46, T), (W * .50, T * .8), (W * .42, T * .6), (W * blunt * .5, T * .3)]
        t = (0, .28, .60, .86, 1.0)
        q = dict(mirror=True, angle=16, name="wing")
        if end:
            b.add(sweep([at(x) for x in t[:3]] + [at(.74)], r[:3] + [(W * .465, T * .7)], n=4, up=tuple(n)), color, w, shade=shade, **q)
            b.add(sweep([at(.735), at(.86), at(1)], [(W * .468, T * .71), r[3], r[4]], n=4, up=tuple(n)), end, w, shade=shade + .06, **q)
        else:
            b.add(sweep([at(x) for x in t], r, n=4, up=tuple(n)), color, w, shade=shade, **q)
    a = dict(mirror=True, angle=20, name="wing")
    b.add(sweep([s0 - V((.05, -.01, .03)), s0.lerp(el, .45) + V((0, -.02, .02)), el], [(.080 * k, .100 * k), (.066 * k, .082 * k), (.052 * k, .060 * k)], n=6), arm, W1, shade=.46, **a)
    b.add(sweep([el, el.lerp(wr, .5) + V((0, -.03, 0)), wr, wr + dirs[0] * k * .22], [(.054 * k, .060 * k), (.048 * k, .056 * k), (.044 * k, .048 * k), (.014, .014)], n=6), arm, W2, shade=.46, **a)
    # primaries: fan from the wrist
    for i in range(9):
        x = i / 8 * 3
        j = min(2, int(x))
        d = dirs[j].lerp(dirs[j + 1], x - j)
        w = W3[min(3, int(x + .5))]
        L = k * (.98, 1.04, 1.06, 1.05, 1.02, .97, .91, .85, .80)[i]
        root = wr + V(dirs[0]) * k * .16 * (1 - i / 8)
        feather(root, d, L, .150 * k * wide, .012, long_, w, end=tip, shade=.42 + .05 * (i % 2), lift=.003 * (i % 2))
        feather(root, d, L * .56, .150 * k * wide, .020, mid, w, shade=.46 + .05 * (i % 2), bow=.04, lift=.018)
        feather(root, d, L * .27, .135 * k * wide, .032, small_, w, shade=.50 + .05 * (i % 2), bow=.02, lift=.034)
    # secondaries along the forearm, then the upper arm: they turn towards the body
    for i in range(8):
        x = (i + .6) / 8
        p = wr.lerp(el, x / .62) if x < .62 else el.lerp(s0, (x - .62) / .42)
        d = dirs[3].lerp(V((.06, .80, -.34)), min(1, x * 1.15))
        w = W2  # as in a real bird: only so do they close when the wing folds
        L = k * (.78 - .22 * x)
        feather(p, d, L, .165 * k * wide, .012, long_, w, end=tip, shade=.42 + .05 * (i % 2), lift=.003 * (i % 2))
        feather(p, d, L * .58, .165 * k * wide, .020, mid, w, shade=.46 + .05 * (i % 2), bow=.04, lift=.018)
        feather(p, d, L * .30, .150 * k * wide, .032, small_, w, shade=.50 + .05 * (i % 2), bow=.02, lift=.034)


def plumes(F, rows, color, tip=None, W=.095, T=.020, lift=.16, shade=.44, d=(0, .85, -.5)):
    """Rows of overlapping feathers round the body: (y, z, angles, length)."""
    for i, (y, z, angles, L) in enumerate(rows):
        for a in angles:
            q = math.radians(a)
            fur(F, y, z, a, (.10 * S(q), d[1], (d[2] if a > 25 else .1)), L, W, color if not isinstance(color, tuple) else color[(i + a // 20) % len(color)], r=.6, tilt=-.2, T=T, lift=lift, tip=tip, cut=.45, shade=shade + .05 * (i % 2))


# ------------------------------------------------------------------------------------------------ griffin

def storm_griffin(true=False):
    """The one idea: half eagle, half lion, and the storm sits in its feathers: slate blue, white head, a bright bolt on each wing."""
    LION, FEATHER, DEEP, HEAD, TALON, BOLT = "sand", "slate", "cloth_navy", "cloth_white", "gold", "e_cyan"
    F = Flesh("storm_griffin")
    F.mass([(0, .50, .85, .135, .130), (0, .34, .85, .172, .168), (0, .08, .83, .165, .175), (0, -.18, .83, .200, .235), (0, -.33, .91, .165, .210)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.31, .97, .150, .195), (0, -.44, 1.11, .122, .150), (0, -.51, 1.21, .105, .115)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(.150, .44, .84, .060, .070), (.165, .36, .72, .065, .10)], "Hips", .05)
    F.mass([(0, .56, .90, .050, .050), (0, .72, .90, .040, .040), (0, .90, .78, .035, .035), (0, 1.04, .76, .031, .031)], ["Hips", "Tail1", "Tail2", "Tail2"], .03)
    tips = legs(F, "storm_griffin")
    F.skin(1650, cell=.0115, dense=lambda P: np.where(P[:, 2] < .12, .7, np.where((np.abs(P[:, 0]) > .08) & (P[:, 2] < .50) | (P[:, 1] > .60), .60, 0)))
    F.zone("front", lambda P: .02 + .035 * np.sin(P[:, 2] * 26 + 9 * np.abs(P[:, 0])) - P[:, 1])
    F.zone("talon", lambda P: np.where(P[:, 1] < 0, .33 + .035 * np.cos(P[:, 1] * 46) - P[:, 2], -1))
    F.zone("belly", lambda P: np.where(P[:, 1] > .04, np.minimum(.72 + ragged(P, .02) - P[:, 2], .11 - np.abs(P[:, 0])), -1), "")
    F.put({"": LION, "front": FEATHER, "talon": TALON, "belly": "cloth_cream"}, shade={"": .46, "front": .42, "talon": .44, "belly": .50}, angle=16, grad=("z", -.12, .10))
    b = F.b
    feet(b, tips, "coal")
    sign(F, (((.33, .87), (.25, .72)), ((.40, .87), (.32, .70)), ((.47, .85), (.40, .70))), .034)
    # feathers: a cloak over chest and shoulders that runs out in points on the lion's back
    plumes(F, ((-.40, 1.06, (20, 60, 100, 140, 180), .16), (-.33, .98, (0, 40, 80, 120, 160), .18), (-.26, .90, (20, 60, 100, 140, 180), .19), (-.17, .84, (0, 40, 80, 118), .20), (-.07, .83, (20, 60, 100), .20), (.03, .83, (0, 40, 80), .20)), (FEATHER, FEATHER, DEEP), W=.115)
    for s in (1, -1):
        L_ = "Left" if s > 0 else "Right"
        for y, z, B, L in ((-.01, .56, "LowerArm", .13), (.00, .48, "LowerArm", .12), (-.02, .66, "UpperArm", .15)):  # trousers of an eagle
            p, n = F.hit((s * .175, y + .22, z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), L, .085, .022, FEATHER, L_ + B, lift=.34, shade=.40)
        for y, z, L in ((.62, .66, .12), (.60, .55, .10)):
            p, n = F.hit((s * .165, y + .3, z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), L, .080, .022, LION, L_ + "UpperLeg", lift=.36, shade=.42)
    for y, a, L in ((.16, 0, .13), (.26, 14, .12), (.36, 0, .12)):
        fur(F, y, .85, a, (0, 1, 0), L, .085, LION, lift=.12, shade=.42)
    for i in range(7):  # the lion's tail ends in feathers, not in hair
        o = V((S(TAU * i / 7), 0, C(TAU * i / 7)))
        tuft(F, V((0, 1.02, .76)) + o * .020, o, (o.x * .3, 1, .25 + o.z * .3), .24, .085, .022, FEATHER if i % 2 else DEEP, "Tail2", lift=.22, tip=BOLT if i % 3 == 0 else None, cut=.6, shade=.46, name="tail")
    feather_wing(F, (.150, -.16, 1.02), .92, DEEP, FEATHER, "ash", FEATHER, tip="hair_white")
    griffin_head(b, FEATHER, DEEP, HEAD, TALON)
    grow(b, ("Head", "Jaw"), (0, -.51, 1.21), 1.18)
    even(b, .03)
    return b


def griffin_head(b, FEATHER, DEEP, HEAD, TALON):
    H = Flesh("head", b)
    H.mass([(0, -.505, 1.215, .102, .110), (0, -.59, 1.262, .122, .116), (0, -.675, 1.255, .104, .098), (0, -.735, 1.232, .066, .070)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head"], .02, 4)
    H.mass([(.048, -.695, 1.318, .036, .022), (.084, -.635, 1.330, .034, .022)], "Head", .02)
    H.carve([(.092, -.715, 1.270, .030, .026)], .015)
    H.skin(420, cell=.0088)
    H.put(HEAD, shade=.56, angle=16, grad=("z", -.10, .10))
    # beak: high and hooked, dark at the tip
    block(b, [(.050, -.725, 1.272), (.056, -.725, 1.215), (.040, -.800, 1.262), (.042, -.800, 1.212), (0, -.72, 1.300), (0, -.815, 1.286), (0, -.880, 1.236), (.018, -.860, 1.212), (0, -.72, 1.21)], TALON, "Head", shade=.52)
    block(b, [(.020, -.848, 1.240), (.020, -.848, 1.208), (0, -.872, 1.246), (0, -.898, 1.205), (0, -.892, 1.150), (0, -.862, 1.196)], "coal", "Head", shade=.50)
    block(b, [(.050, -.640, 1.205), (.050, -.700, 1.200), (.038, -.780, 1.190), (0, -.830, 1.182), (.044, -.640, 1.165), (.040, -.700, 1.160), (.028, -.775, 1.158), (0, -.80, 1.152), (0, -.64, 1.15)], TALON, "Jaw", shade=.40)
    block(b, [(.040, -.68, 1.200), (.030, -.79, 1.194), (0, -.82, 1.190), (.03, -.68, 1.185), (0, -.78, 1.18)], "flesh", "Jaw", shade=.30)
    for s in (1, -1):
        block(b, [(.038, -.762, 1.262), (.046, -.748, 1.264), (.046, -.750, 1.248), (.040, -.768, 1.246), (.03, -.75, 1.255)], "black", "Head", side=s, shade=.3)
    p, _ = H.hit((.36, -.90, 1.278), (-.62, .50, 0))
    n = V((.76, -.63, .10)).normalized()
    eye(b, p - n * .002, n, .076, .056, 16, "e_gold", "black")
    for s in (1, -1):  # the brow of an eagle
        block(b, [(.034, -.748, 1.312), (.072, -.722, 1.302), (.112, -.672, 1.318), (.118, -.610, 1.336), (.036, -.700, 1.340), (.088, -.640, 1.352)], FEATHER, "Head", side=s, shade=.46)
        # ear feathers: two long points, swept back
        for x, y, z, L, c, d in ((.070, -.560, 1.352, .24, DEEP, (.30, .75, .62)), (.092, -.540, 1.322, .19, FEATHER, (.55, .80, .35)), (.036, -.560, 1.366, .18, FEATHER, (.12, .85, .50))):
            p, n = H.hit((s * x, y, z + .3), (0, 0, -1))
            tuft(H, p, n, (s * d[0], d[1], .0), L, .062, .020, c, "Head", lift=.52, tip="e_cyan" if c == DEEP else None, cut=.62, shade=.46, name="tail")
        for y, z, L, d in ((-.600, 1.240, .15, (.55, .80, -.10)), (-.620, 1.200, .15, (.40, .75, -.50)), (-.560, 1.290, .14, (.60, .85, .15)), (-.655, 1.175, .12, (.25, .60, -.75))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .085, .020, HEAD, "Head", lift=.26, shade=.52)
    for x, y, L in ((0, -.62, .17), (.04, -.58, .17), (-.04, -.58, .17), (0, -.54, .18)):
        p, n = H.hit((x, y, 2), (0, 0, -1))
        tuft(H, p, n, (x * 2, 1, 0), L, .075, .020, HEAD if x else FEATHER, "Head", lift=.26, shade=.50)


def comet_pegasus(true=False):
    """The one idea: a night-blue horse that burns like a comet: mane, tail, hooves and wing tips are its trail."""
    b = horse("comet_pegasus", dict(COAT="cloth_navy", SOCK="cloth_navy", BELLY="cloth_navy", NOSE="slate", HAIR="cloth_orange", HTIP="cloth_yellow", GOLD="e_ember", EYE="e_gold", LID=None), horn=False, flame=True, stars=True,
              wing=lambda F: feather_wing(F, (.150, -.12, 1.27), .98, "cloth_navy", "cloth_blue", "slate", "cloth_navy", tip="cloth_orange"))
    return b
