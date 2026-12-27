"""Heavy animals on four legs: aurochs, mud hog, the two armoured dinosaurs, the manticore; and the kelpie, a sister of the unicorn."""
from winged import *  # noqa: F401,F403
from winged import Flesh, V, np, math, S, C, TAU, sweep, hull, block, eye, fang, tuft, fur, paint, legs, feet, lips, even, grow, drop, row, ragged, sign, LEGS, horse
from small import moved
from parts import leg

LEGS |= {
    "wild_aurochs": dict(fore=(1.22, 1.50, .045, -.32), hind=(1.30, 1.62, .030, .50)),
    "mud_hog": dict(fore=(.72, 1.75, .055, -.30), hind=(.76, 1.70, .050, .40)),
    "club_tail": dict(fore=(.76, 2.00, .150, -.32), hind=(.84, 1.90, .140, .42)),
    "sun_manticore": dict(fore=(1.14, 1.32, .025, -.28), hind=(1.12, 1.28, .015, .42)),
}


def cloven(b, name, k, color, fur_=None):
    """Two-toed hooves of any size k."""
    for q, y, B, y0 in ((LEGS[name]["fore"], -.235, "LeftHand", -.20), (LEGS[name]["hind"], .385, "LeftFoot", .40)):
        x, y, _ = moved((.160, y, 0), q, y0)
        for s in (1, -1):
            for i in (-1, 1):
                c, h = x + i * .030 * k, .100 * k
                block(b, [(c + a * .030 * k, y + d * k, z) for a in (-1, 1) for d, z in ((.050, h), (-.055, h * .95), (.066, .03), (.066, .004), (-.075, .03), (-.085, .004))], color, B if s > 0 else B.replace("Left", "Right"), side=s, shade=.50, name="hoof")


def nails(b, name, r, L, color, fore=(-42, -14, 14, 42), hind=(-32, 0, 32)):
    """Blunt nails round a round foot of radius r."""
    for q, y, B, y0, n_ in ((LEGS[name]["fore"], -.220, "LeftHand", -.20, fore), (LEGS[name]["hind"], .375, "LeftFoot", .40, hind)):
        x, y, _ = moved((.160, y, 0), q, y0)
        for s in (1, -1):
            for a in n_:
                d, e = V((S(math.radians(a)), -C(math.radians(a)), 0)), V((C(math.radians(a)), S(math.radians(a)), 0))
                o = V((x, y, 0)) + d * r
                block(b, [o + e * .40 * L * i + V((0, 0, z * L)) + d * f * L for i in (-1, 1) for z, f in ((.06, .60), (.55, .50), (1.0, -.05), (.06, -.5))], color, B if s > 0 else B.replace("Left", "Right"), side=s, shade=.50, name="hoof")


def limb(F, at, d, L, W, color, w, **k):
    """A lock on the outside of a leg."""
    for s in (1, -1):
        p, n = F.hit((s * .9, *at), (-s, 0, 0))
        tuft(F, p, n, (s * d[0], *d[1:]), L, W, k.pop("T", .024), color, w.replace("Left", "Left" if s > 0 else "Right"), **k)


def boss(F, y, zc, a, r, h, color, edge=None, lean=.35, long_=1.25, shade=.46, w=None, far=1.2):
    """An armour knob in the skin at height angle a (0 = back): a six-cornered foot with a keel that leans back. edge = a flat darker ring under it."""
    for s in ((1,) if abs(a) < 1 else (1, -1)):
        q = math.radians(a) * s
        o = V((S(q), 0, C(q)))
        p, n = F.hit(V((0, y, zc)) + o * far, -o)
        t = (V((0, 1, 0)) - n * n.y).normalized()
        x = n.cross(t).normalized()
        W = w or F.weight(p)
        if isinstance(w, str):
            W = w.replace("Left", "Left" if s > 0 else "Right")
        ring = lambda k, up: [p + (t * C(c) * long_ + x * S(c)) * r * k + n * up for c in (TAU * i / 6 for i in range(6))]  # noqa: E731
        if edge:
            F.b.add(drop(hull(ring(1.28, -.02) + ring(1.12, .012)), n, -.5), edge, W, shade=shade - .06, angle=16, name="plate")
        e = (n + t * lean).normalized()
        F.b.add(drop(hull(ring(1.0, -.02) + ring(.78, h * .38) + [p + e * h + t * r * .20, p + e * h * .8 - t * r * .35]), n, -.5), color, W, shade=shade, angle=16, name="plate")


def spike(F, p, n, d, L, r, color, w, tip=None, shade=.50, n_=6, bend=.0, sink=.03):
    """A horn out of the skin: from p along d, thick r, with a second colour for the outer third."""
    d = V(d).normalized()
    p = V(p) - d * sink
    u = V((0, 0, 1)) if abs(d.z) < .9 else V((0, 1, 0))
    at = lambda t: p + d * (L + sink) * t + u * bend * L * t * t  # noqa: E731
    if tip:
        F.b.add(sweep([at(0), at(.35), at(.68)], [r, r * .78, r * .46], n=n_), color, w, shade=shade, angle=20, name="horn")
        F.b.add(sweep([at(.67), at(1)], [r * .465, .002], n=n_), tip, w, shade=shade + .08, angle=20, name="horn")
    else:
        F.b.add(sweep([at(0), at(.35), at(.70), at(1)], [r, r * .78, r * .44, .002], n=n_), color, w, shade=shade, angle=20, name="horn")


# ------------------------------------------------------------------------------------------------ aurochs

def wild_aurochs(true=False):
    """The one idea: horns wider than the animal itself, black at the ends, on a bull that is all shoulder."""
    COAT, DARK, PALE, HAIR = "hair_black", "black", "leather", "rust"
    F = Flesh("wild_aurochs")
    F.mass([(0, .68, .96, .150, .175), (0, .50, .97, .225, .240), (0, .16, .97, .270, .285), (0, -.20, 1.00, .325, .365), (0, -.46, 1.02, .265, .320)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .07, 5)
    F.mass([(0, -.06, 1.24, .150, .165), (0, -.32, 1.28, .165, .180), (0, -.50, 1.22, .150, .170)], "Chest", .10)
    F.mass([(0, -.42, 1.06, .235, .300), (0, -.62, 1.08, .200, .245), (0, -.74, 1.09, .180, .200)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .06, 4)
    F.mass([(.17, .52, 1.02, .10, .13), (.20, .42, .82, .10, .16)], "Hips", .07)
    F.mass([(0, -.60, .86, .045, .11), (0, -.46, .74, .045, .10)], ["Neck", "Chest"], .06)  # the dewlap
    F.mass([(0, .70, 1.06, .050, .050), (0, .79, 1.05, .042, .042)], ["Hips", "Tail1"], .03)
    legs(F, "wild_aurochs", paws=False)
    F.skin(1750, cell=.0145, dense=lambda P: np.where(P[:, 2] < .55, .65, np.where(P[:, 1] > .78, .5, 0)))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .36 + .04 * np.cos(P[:, 1] * 36) - P[:, 2], -1))
    F.zone("belly", lambda P: np.minimum(.80 + ragged(P, .03) - P[:, 2], .19 - np.abs(P[:, 0])), "")
    F.zone("eel", lambda P: np.where((P[:, 1] > -.52) & (P[:, 1] < .74), .060 + .018 * np.sin(P[:, 1] * 40) - np.abs(P[:, 0]) - 9 * np.maximum(0, .95 - P[:, 2]), -1))  # the pale stripe along the spine
    F.zone("rust", lambda P: np.where(P[:, 1] > -.30, .16 + ragged(P, .05) - np.abs(P[:, 0]) * .8 - 1.3 * np.maximum(0, row(P, [-.3, .2, .7], [1.30, 1.18, 1.05]) - P[:, 2]), -1), "")
    F.put({"": COAT, "sock": "bark_pale", "belly": "bark_dark", "eel": "thatch", "rust": "bark_dark"}, shade={"": .56, "sock": .36, "belly": .40, "eel": .46, "rust": .40}, angle=16, grad=("z", -.10, .12))
    b = F.b
    cloven(b, "wild_aurochs", 1.28, "coal")
    sign(F, (((.42, 1.08), (.32, .88)), ((.51, 1.08), (.41, .86)), ((.60, 1.04), (.51, .85))), .046)
    # the shaggy cape of neck and shoulder: long locks, each row over the next one
    for i, (y, a, L, W) in enumerate(((-.12, 52, .22, .16), (-.10, 82, .22, .16), (-.12, 112, .20, .16), (-.26, 40, .24, .17), (-.26, 68, .25, .17), (-.27, 98, .25, .17), (-.28, 130, .22, .16), (-.42, 30, .24, .17), (-.42, 60, .26, .17), (-.43, 92, .26, .17),
                                      (-.44, 124, .24, .16), (-.56, 44, .22, .16), (-.56, 78, .24, .16), (-.56, 112, .24, .15), (-.58, 146, .24, .14))):
        fur(F, y, 1.04, a, (.12 * S(math.radians(a)), .60, -.85), L, W, COAT if i % 3 else "bark_dark", r=.9, T=.030, lift=.20, shade=.50 + .06 * (i % 2))
    for y, L in ((-.60, .20), (-.46, .24), (-.32, .24), (-.18, .22), (-.04, .18)):  # the crest on the hump
        fur(F, y, 1.05, 0, (0, .9, .4), L, .15, "bark_dark", r=.9, T=.030, lift=.40, tip="thatch", cut=.35, shade=.46)
    for y, z, L in ((-.66, .80, .17), (-.58, .74, .18), (-.48, .68, .17), (-.38, .64, .14)):
        p, n = F.hit((0, y, .2), (0, 0, 1))
        tuft(F, p, n, (0, .4, -1), L, .10, .030, "bark_dark", F.weight(p), lift=.8, shade=.46)
    limb(F, (-.24, .62), (0, .5, -1), .20, .15, COAT, "LeftUpperArm", lift=.24, shade=.56)
    limb(F, (.62, .78), (0, .5, -1), .18, .14, COAT, "LeftUpperLeg", lift=.24, shade=.56)
    b.add(sweep([(0, .74, 1.05), (0, .82, 1.035), (0, .87, .95), (0, .89, .84)], [.040, .038, .032, .028], n=6), COAT, "Tail1", shade=.54, angle=35, name="tail")
    b.add(sweep([(0, .885, .87), (0, .895, .78), (0, .90, .57)], [.027, .026, .022], n=6), COAT, "Tail2", shade=.54, angle=35, name="tail")
    for i in range(6):  # the tassel of the tail
        o = V((S(TAU * i / 6), C(TAU * i / 6), 0))
        tuft(F, V((0, .90, .60)) + o * .015, o, (o.x * .3, .15 + o.y * .3, -1), .26, .070, .024, "black" if i % 2 else "bark_dark", "Tail2", lift=.18, shade=.50, name="tail")
    bull_head(b, COAT, DARK, HAIR)
    grow(b, ("Head", "Jaw"), (0, -.72, 1.10), 1.10)
    even(b, .03)
    return b


def bull_head(b, COAT, DARK, HAIR):
    H = Flesh("head", b)
    H.mass([(0, -.70, 1.10, .170, .180), (0, -.84, 1.110, .180, .175), (0, -.97, 1.035, .142, .145), (0, -1.10, .930, .112, .118), (0, -1.20, .860, .112, .105), (0, -1.235, .840, .100, .092)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.120, -.84, 1.00, .062, .075), (.095, -.96, .945, .050, .055)], "Head", .04)
    H.mass([(.105, -.965, 1.150, .044, .030), (.150, -.895, 1.165, .044, .032)], "Head", .03)
    H.mass([(.060, -1.205, .895, .045, .040)], "Head", .03)
    H.carve([(.150, -.985, 1.085, .036, .030)], .018)
    H.skin(640, cell=.0115)
    H.zone("muzzle", lambda P: -1.115 - P[:, 1] + .45 * (.88 - P[:, 2]))
    H.zone("ring", lambda P: -1.02 - P[:, 1] + .45 * (.92 - P[:, 2]) + .03 * np.cos(P[:, 0] * 40), "")
    H.zone("blaze", lambda P: np.where(P[:, 2] > .97, .045 - np.abs(P[:, 0]) + .10 * np.maximum(0, P[:, 1] + 1.0), -1), "")
    H.put({"": COAT, "muzzle": "coal", "ring": "bark_pale", "blaze": "bark_dark"}, shade={"": .56, "muzzle": .50, "ring": .40, "blaze": .46}, angle=16, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.88, .900, .110, .062), (0, -1.02, .830, .088, .050), (0, -1.14, .775, .074, .042), (0, -1.185, .765, .062, .034)], "Jaw", .02, 4)
    J.skin(180, cell=.0115)
    J.zone("chin", lambda P: -1.05 - P[:, 1])
    J.put({"": COAT, "chin": "bone"}, shade={"": .46, "chin": .44}, angle=16, grad=("z", -.06, .05))
    lips(b, (-.93, .905), (-1.21, .800), .112, .082)
    for s in (1, -1):
        block(b, [(.034, -1.318, .890), (.070, -1.300, .905), (.092, -1.270, .885), (.062, -1.310, .862), (.06, -1.24, .885)], "black", "Head", side=s, shade=.25)
        # horns: out, forward, up
        P = [V((s * x, y, z)) for x, y, z in ((.085, -.815, 1.240), (.270, -.800, 1.285), (.455, -.880, 1.310), (.560, -1.050, 1.385), (.540, -1.210, 1.520), (.470, -1.270, 1.690))]
        b.add(sweep(P[:4], [(.074, .074), (.070, .070), (.058, .058), (.046, .046)], n=7, sub=2), "bone", "Head", shade=.56, angle=26, name="horn")
        b.add(sweep([P[2].lerp(P[3], .92), P[3].lerp(P[4], .5) + V((s * .006, -.01, 0)), P[4], P[5]], [(.0475, .0475), (.040, .040), (.029, .029), (.002, .002)], n=7), "coal", "Head", shade=.52, angle=26, name="horn")
        for t, r in ((.35, .080), (.62, .077)):
            q, d = P[0].lerp(P[1], t), (P[1] - P[0]).normalized()
            b.add(sweep([q - d * .016, q, q + d * .016], [r * .92, r * 1.04, r * .92], n=7), "thatch", "Head", shade=.40, angle=20, name="horn")
        # ears: under the horns, hanging outwards
        block(b, [(.140, -.800, 1.165), (.150, -.800, 1.090), (.215, -.770, 1.180), (.250, -.770, 1.065), (.330, -.755, 1.095), (.20, -.735, 1.12)], COAT, "Head", side=s, shade=.50, name="ear")
        block(b, [(.165, -.808, 1.145), (.170, -.808, 1.100), (.235, -.785, 1.145), (.250, -.782, 1.085), (.300, -.768, 1.095), (.21, -.76, 1.12)], "flesh", "Head", side=s, shade=.26, name="ear")
        for y, z, L, d in ((-.82, 1.03, .20, (.30, .85, -.45)), (-.86, .95, .20, (.25, .7, -.75)), (-.93, .89, .16, (.15, .5, -.9))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .125, .028, COAT if z > .9 else "bark_dark", "Head", lift=.26, shade=.52)
    p, _ = H.hit((.44, -1.26, 1.085), (-.66, .55, 0))
    n = V((.78, -.60, .14)).normalized()
    eye(b, p - n * .002, n, .108, .084, 14, "e_ember", "black", lid="bark_dark")
    # the curly mop between the horns
    for i, (x, y, L) in enumerate(((0, -.80, .20), (.07, -.81, .19), (-.07, -.81, .19), (.035, -.88, .19), (-.035, -.88, .19), (.10, -.88, .15), (-.10, -.88, .15), (0, -.95, .15))):
        p, n = H.hit((x, y, 2), (0, 0, -1))
        tuft(H, p, n, (x * 3, -1, -.3), L, .100, .032, "bark_dark" if i % 2 else HAIR, "Head", lift=.12, shade=.46 + .05 * (i % 3))


# ------------------------------------------------------------------------------------------------ mud hog

def mud_hog(true=False):
    """The one idea: he wears his puddle. Wet mud runs down from his back over a pink skin, and reeds have taken root in it."""
    SKIN, MUD, WET, REED = "skin_3", "mud", "bark_dark", "leaf"
    F = Flesh("mud_hog")
    F.mass([(0, .56, .62, .160, .180), (0, .38, .63, .265, .265), (0, .06, .61, .330, .310), (0, -.22, .64, .310, .310), (0, -.42, .66, .240, .260)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .08, 5)
    F.mass([(0, -.38, .68, .225, .240), (0, -.54, .70, .200, .215), (0, -.62, .70, .185, .195)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .62, .72, .030, .030), (0, .66, .73, .028, .028)], ["Hips", "Tail1"], .02)
    legs(F, "mud_hog", paws=False)
    F.skin(1500, cell=.0130, dense=lambda P: np.where((P[:, 2] < .2) | (P[:, 1] > .64), .5, 0))
    drip = lambda P: .11 * np.abs(np.sin(P[:, 1] * 9.5 + np.sign(P[:, 0]) * .7)) ** 1.6 + .035 * np.sin(P[:, 1] * 27)  # noqa: E731
    F.zone("mud", lambda P: P[:, 2] - .70 + drip(P))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .12, .27 + .05 * np.cos(P[:, 1] * 34) - P[:, 2], -1))
    F.put({"": SKIN, "mud": MUD, "sock": MUD}, shade={"": .54, "mud": .44, "sock": .36}, angle=18, grad=("z", -.12, .12))
    b = F.b
    cloven(b, "mud_hog", 1.02, "coal")
    for s in (1, -1):  # the sign, drawn into the wet mud
        for a, z in (((.27, .72), (.17, .51)), ((.36, .72), (.26, .49)), ((.45, .69), (.36, .49))):
            paint(F, a, z, .044, "cloth_teal", bow=.012, side=s)
    # thick mud: heavy tongues with a wet, lighter end that hang over the flank
    for i, (y, a, L, W) in enumerate(((-.40, 58, .24, .13), (-.29, 66, .30, .14), (-.17, 60, .24, .13), (-.05, 68, .32, .14), (.07, 60, .23, .13), (.52, 56, .20, .12))):
        for s in (1, -1):
            q = math.radians(a) * s
            o = V((S(q), 0, C(q)))
            pts = []
            for t in (0, .35, .7, 1.0):
                w = math.radians(a + t * L / .30 * 57) * s
                o = V((S(w), 0, C(w)))
                p, n = F.hit(V((0, y + .03 * t * (1 if i % 2 else -1), .64)) + o * .9, -o)
                pts.append((p, n))
            P = [p + n * h for (p, n), h in zip(pts, (-.012, .010, .014, .012))]
            b.add(sweep(P, [(W * .55, .030), (W * .36, .030), (W * .26, .030), (W * .30, .036)], n=6, up=tuple(pts[1][1])), MUD if i % 2 else WET, F.weight(pts[1][0]), shade=.50, angle=26, name="feather")
    for y, a, r, c in ((-.34, 22, .110, WET), (-.18, 0, .140, MUD), (-.05, 30, .115, WET), (.10, 8, .135, MUD), (.25, 28, .110, WET), (.36, 0, .115, MUD), (-.26, 44, .085, MUD), (.20, 48, .090, WET)):  # clods on the back
        for s in ((1,) if a == 0 else (1, -1)):
            q = math.radians(a) * s
            o = V((S(q), 0, C(q)))
            p, n = F.hit(V((0, y, .64)) + o * .9, -o)
            t = (V((0, 1, 0)) - n * n.y).normalized()
            x = n.cross(t)
            ring = lambda k, up, f=0: [p + (t * C(e) + x * S(e) * .9) * r * k * (1 + .13 * S(3 * e + y * 30)) + n * up for e in (TAU * (i + f) / 8 for i in range(8))]  # noqa: E731
            b.add(drop(hull(ring(1, -.03) + ring(.95, .014) + ring(.55, .040, .5)), n, -.5), c, F.weight(p), shade=.50, angle=22, name="feather")
    # reeds and grass in the mud, two cattails, a water lily behind the shoulder
    for i, (x, y, h, lean) in enumerate(((.05, .22, .36, .10), (.10, .16, .28, .22), (0, .14, .32, -.05), (-.05, .24, .27, -.20), (.02, .30, .30, .04), (-.09, .17, .22, -.32), (.14, .26, .20, .36))):
        p, n = F.top(y, x)
        w = F.weight(p)
        e = V((lean, .28, 1)).normalized()
        b.add(sweep([p - e * .03, p + e * h * .5, p + e * h * .85 + V((lean * .12, .05, 0)), p + e * h + V((lean * .3, .14, -.02))], [(.026, .010), (.024, .009), (.015, .007), (.001, .001)], n=4, up=(0, -1, 0)), REED if i % 2 else "grass", w, shade=.48, angle=20, name="feather")
    for x, y, h, l in ((.03, .19, .40, .05), (-.03, .27, .34, -.12)):
        p, n = F.top(y, x)
        w = F.weight(p)
        e = V((l, .16, 1)).normalized()
        b.add(sweep([p - e * .03, p + e * h], [.0075, .006], n=5), "leaf_dark", w, shade=.5, angle=30, name="feather")
        b.add(sweep([p + e * h * .66, p + e * h * .70, p + e * h * .92, p + e * h * .96], [.008, .022, .022, .008], n=6), "wood_dark", w, shade=.52, angle=30, name="feather")
    p, n = F.top(-.10, .13)
    n = (n + V((0, 0, .6))).normalized()
    t = V((0, 1, 0)).cross(n).normalized()
    v = n.cross(t)
    w = F.weight(p)
    b.add(hull([p + n * .030 + (t * C(q) + v * S(q)) * .105 + n * h for q in (.35 + 5.6 * i / 8 for i in range(9)) for h in (0, .012)] + [p + n * .034]), "leaf_lime", w, shade=.46, angle=20, name="feather")
    for k, L, c, up in ((6, .080, "petal_pink", .55), (5, .055, "petal_white", 1.1)):
        for i in range(k):
            q = TAU * i / k
            d = (t * C(q) + v * S(q) + n * up).normalized()
            b.add(sweep([p + n * .035, p + n * .040 + d * L * .6, p + n * .040 + d * L], [(.010, .006), (.024, .007), (.002, .002)], n=4, up=tuple(n)), c, w, shade=.54, angle=20, name="feather")
    b.add(sweep([(0, .62, .72), (0, .70, .74), (.03, .755, .79), (.05, .74, .86), (.02, .69, .885), (-.02, .70, .84), (-.02, .76, .83)], [.030, .028, .025, .022, .020, .018, .015], n=6), SKIN, "Tail1", shade=.50, angle=35, name="tail")
    for d in ((.3, .6, .4), (-.3, .7, 0), (0, .8, .5)):
        tuft(F, V((-.02, .755, .83)), V((0, 1, .1)), d, .10, .045, .018, WET, "Tail2", lift=.1, name="tail")
    hog_head(b, SKIN, MUD, WET)
    grow(b, ("Head", "Jaw"), (0, -.60, .70), 1.12)
    even(b, .03)
    return b


def hog_head(b, SKIN, MUD, WET):
    H = Flesh("head", b)
    H.mass([(0, -.58, .71, .180, .185), (0, -.70, .725, .195, .178), (0, -.82, .680, .155, .140), (0, -.94, .620, .116, .100), (0, -1.02, .600, .106, .084), (0, -1.05, .596, .098, .078)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.135, -.72, .620, .066, .078), (.115, -.84, .585, .050, .054)], "Head", .04)  # jowls
    H.mass([(.085, -.850, .800, .040, .030), (.130, -.785, .818, .040, .030)], "Head", .025)
    H.mass([(.165, -.800, .690, .034, .040)], "Head", .018)  # warts
    H.mass([(.145, -.915, .665, .026, .028)], "Head", .015)
    H.skin(660, cell=.0110)
    H.zone("cap", lambda P: P[:, 2] - row(P, [-1.10, -.95, -.80, -.58], [.80, .735, .770, .72]) + .035 * np.sin(P[:, 0] * 34) + .02 * np.sin(P[:, 1] * 40))
    H.zone("snout", lambda P: -1.045 - P[:, 1] + .3 * (.60 - P[:, 2]))
    H.put({"": SKIN, "cap": MUD, "snout": "skin_5"}, shade={"": .56, "cap": .44, "snout": .34}, angle=17, grad=("z", -.10, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.76, .545, .120, .055), (0, -.88, .505, .100, .044), (0, -.99, .485, .088, .036)], "Jaw", .02, 4)
    J.skin(160, cell=.0110)
    J.put(SKIN, shade=.46, angle=16, grad=("z", -.06, .05))
    ring = [(.102 * C(q), .078 * S(q)) for q in (TAU * i / 10 + TAU / 4 for i in range(10))]
    b.add(hull([V((x, -1.148 - .014 * (z > 0), .588 + z)) for x, z in ring] + [V((x * .96, -1.01, .592 + z * .95)) for x, z in ring]), "skin_5", "Head", shade=.62, angle=30, name="mouth")
    lips(b, (-.82, .575), (-1.03, .520), .112, .080)
    for s in (1, -1):
        block(b, [(.022, -1.176, .622), (.056, -1.174, .624), (.064, -1.168, .578), (.028, -1.168, .566), (.045, -1.12, .59)], "bark_dark", "Head", side=s, shade=.3)
        P = [V((s * x, y, z)) for x, y, z in ((.080, -.955, .500), (.175, -1.000, .525), (.225, -1.010, .620), (.205, -.965, .735))]
        b.add(sweep(P, [(.034, .034), (.032, .032), (.023, .023), (.002, .002)], n=6, sub=2), "bone", "Jaw", shade=.62, angle=26, name="tooth")
        P = [V((s * x, y, z)) for x, y, z in ((.095, -.895, .575), (.165, -.915, .580), (.185, -.900, .650))]
        b.add(sweep(P, [(.024, .024), (.020, .020), (.002, .002)], n=5), "bone", "Head", shade=.56, angle=24, name="tooth")
        # big ears that flop forward, mud on the tips
        block(b, [(.100, -.690, .880), (.175, -.660, .820), (.140, -.630, .860), (.210, -.735, .950), (.270, -.690, .885), (.235, -.665, .930)], MUD, "Head", side=s, shade=.44, name="ear")
        block(b, [(.205, -.738, .955), (.273, -.692, .882), (.232, -.662, .935), (.300, -.800, .900), (.325, -.770, .850), (.310, -.860, .800)], SKIN, "Head", side=s, shade=.42, name="ear")
        for y, z, L, d in ((-.70, .66, .15, (.35, .85, -.45)), (-.74, .58, .15, (.30, .7, -.75)), (-.82, .545, .12, (.2, .5, -.9))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .105, .026, WET, "Head", lift=.26, shade=.48)
    p, _ = H.hit((.44, -1.14, .752), (-.62, .55, 0))
    n = V((.70, -.68, .16)).normalized()
    eye(b, p - n * .004, n, .076, .064, 6, "e_gold", "black", round_=.27, lid=MUD)
    for x, y, L in ((0, -.62, .15), (.04, -.67, .15), (-.04, -.67, .15), (0, -.74, .14)):  # a wet forelock with a blade of grass in it
        p, n = H.hit((x, y, 2), (0, 0, -1))
        tuft(H, p, n, (x * 4, -.9, .3), L, .075, .022, WET, "Head", lift=.45, shade=.5)
    p, n = H.hit((.05, -.64, 2), (0, 0, -1))
    b.add(sweep([p - n * .01, p + V((.05, .03, .08)), p + V((.14, .06, .10))], [(.016, .007), (.016, .006), (.001, .001)], n=4), "grass", "Head", shade=.5, angle=20, name="feather")


# ------------------------------------------------------------------------------------------------ club-tail

def club_tail(true=False):
    """The one idea: a wall on legs with a hammer behind it."""
    SKIN, BAND, PALE, BOSS, DARK = "slate", "cloth_navy", "stone_pale", "bone", "coal"
    F = Flesh("club_tail")
    F.mass([(0, .60, .56, .200, .165), (0, .40, .62, .350, .255), (0, .08, .635, .410, .285), (0, -.22, .60, .355, .250), (0, -.42, .57, .240, .200)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .08, 5)
    F.mass([(0, -.38, .58, .220, .185), (0, -.54, .60, .180, .160), (0, -.63, .61, .165, .148)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .60, .57, .185, .150), (0, .82, .51, .125, .108), (0, 1.06, .47, .088, .078), (0, 1.30, .47, .076, .066)], ["Hips", "Tail1", "Tail2", "Tail2"], .06, 4)
    legs(F, "club_tail", paws=False)
    F.skin(1600, cell=.0150, dense=lambda P: np.where(P[:, 2] < .18, .4, np.where(P[:, 1] > .9, .4, 0)))
    F.zone("belly", lambda P: np.where(P[:, 1] < .9, .47 + ragged(P, .02) - P[:, 2], -1) - np.where(P[:, 2] < .40, 9 * np.maximum(0, np.abs(P[:, 0]) - .20), 0))
    F.zone("back", lambda P: P[:, 2] - row(P, [-.62, -.40, 0, .40, .70, 1.0, 1.4], [.70, .68, .74, .72, .60, .50, .50]) + .03 * np.sin(P[:, 1] * 34))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .16, .15 + .025 * np.sin(P[:, 1] * 44) - P[:, 2], -1))
    F.put({"": SKIN, "belly": PALE, "back": BAND, "sock": BAND}, shade={"": .46, "belly": .40, "back": .52, "sock": .50}, angle=16, grad=("z", -.10, .10))
    b = F.b
    nails(b, "club_tail", .078, .085, BOSS)
    sign(F, (((.33, .67), (.25, .50)), ((.42, .66), (.34, .48)), ((.51, .62), (.44, .46))), .042)
    # armour in rows across the back: a keel in the middle, flat bosses beside it, the largest over the shoulders
    for i, (y, k) in enumerate(((-.36, .85), (-.21, 1.05), (-.05, 1.15), (.12, 1.18), (.29, 1.10), (.45, .95), (.60, .75), (.73, .60), (.86, .50), (.98, .42), (1.10, .36))):
        c = float(np.interp(y, [-.4, .1, .6, 1.1], [.58, .62, .55, .47]))
        boss(F, y, c, 0, .060 * k, .085 * k, BOSS, DARK, lean=.6)
        if y < .8:
            boss(F, y + .02, c, 27 if y > -.3 else 30, .058 * k, .058 * k, BOSS, DARK, lean=.4, shade=.40)
        if y < .55:
            boss(F, y - .02, c, 50, .054 * k, .050 * k, BOSS, DARK, lean=.3, shade=.46)
    # the skirt of spikes along both flanks: longest at the shoulder and the hip
    for y, L in ((-.40, .16), (-.28, .25), (-.12, .21), (.04, .18), (.20, .19), (.36, .23), (.50, .17), (.64, .12), (.78, .09)):
        for s in (1, -1):
            p, n = F.hit((s * .9, y, .66 if y < .6 else .56), (-s, 0, 0))
            spike(F, p, n, (s, .55, .10), L, .058 if L > .15 else .040, BOSS, F.weight(p), DARK if L > .15 else None, shade=.50, bend=.12)
    # the club: two great lobes and a knob between them
    for s in (1, -1):
        block(b, [(.015, 1.30, .56), (.015, 1.30, .37), (.135, 1.33, .555), (.160, 1.36, .39), (.215, 1.46, .53), (.215, 1.47, .41), (.175, 1.60, .545), (.180, 1.61, .40), (.06, 1.655, .53), (.06, 1.655, .41), (.10, 1.46, .620), (.10, 1.46, .335)], DARK, "Tail2", side=s, shade=.58, name="horn")
        for x, y, z, d, L in ((.205, 1.44, .47, (1, .1, .12), .085), (.170, 1.57, .47, (.8, .75, .10), .085), (.115, 1.42, .600, (.35, .1, 1), .070), (.120, 1.55, .580, (.3, .5, .9), .070)):
            spike(F, V((s * x, y, z)), None, (s * d[0], d[1], d[2]), L, .040, BOSS, "Tail2", shade=.54, sink=.02)
    block(b, [(x, y, z) for x in (-.09, .09) for y, z in ((1.30, .55), (1.30, .38), (1.46, .600), (1.46, .35), (1.60, .535), (1.60, .41))], DARK, "Tail2", shade=.44, name="horn")
    block(b, [(.045, 1.60, .53), (.045, 1.62, .42), (.03, 1.74, .50), (.03, 1.74, .44), (0, 1.77, .47), (0, 1.62, .56)], BOSS, "Tail2", shade=.50, name="horn")
    for y, r in ((1.18, .092), (1.255, .096)):  # rings hold the club
        b.add(sweep([(0, y - .022, .470), (0, y, .470), (0, y + .022, .470)], [(r * .92, r * .82), (r * 1.06, r * .94), (r * .92, r * .82)], n=8), BOSS, "Tail2", shade=.44, angle=20, name="horn")
    club_head(b, SKIN, BAND, PALE, BOSS, DARK)
    grow(b, ("Head", "Jaw"), (0, -.62, .62), 1.22)
    even(b, .03)
    return b


def club_head(b, SKIN, BAND, PALE, BOSS, DARK):
    H = Flesh("head", b)
    H.mass([(0, -.61, .62, .155, .140), (0, -.72, .640, .185, .140), (0, -.83, .620, .160, .120), (0, -.93, .590, .120, .098), (0, -.98, .580, .100, .084)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .02, 4)
    H.mass([(.100, -.865, .705, .046, .028), (.150, -.780, .710, .046, .030)], "Head", .025)
    H.carve([(.150, -.880, .655, .032, .028)], .015)
    H.skin(480, cell=.0105)
    H.zone("mask", lambda P: .560 + .02 * np.sin(P[:, 1] * 40) - P[:, 2])
    H.put({"": SKIN, "mask": PALE}, shade={"": .50, "mask": .44}, angle=16, grad=("z", -.08, .08))
    J = Flesh("jaw", b)
    J.mass([(0, -.64, .545, .125, .060), (0, -.74, .508, .124, .052), (0, -.86, .482, .096, .038), (0, -.95, .480, .072, .030)], "Jaw", .015, 4)
    J.skin(160, cell=.0105)
    J.put(PALE, shade=.42, angle=16, grad=("z", -.05, .05))
    lips(b, (-.76, .540), (-.985, .510), .125, .078)
    block(b, [(.082, -1.000, .640), (.090, -1.000, .535), (.055, -1.065, .630), (.055, -1.070, .530), (0, -1.085, .640), (0, -1.100, .520), (0, -.98, .675)], "horn", "Head", shade=.58)
    block(b, [(.066, -.960, .505), (.050, -1.045, .500), (0, -1.065, .498), (.050, -.970, .455), (0, -1.02, .455)], "horn", "Jaw", shade=.46)
    for s in (1, -1):
        block(b, [(.036, -1.074, .612), (.058, -1.062, .616), (.060, -1.064, .588), (.040, -1.078, .584), (.04, -1.04, .60)], "black", "Head", side=s, shade=.3)
        # the helmet: tiles of bone on the skull and two horns at each rear corner
        for pts in (((.012, -.920, .705), (.070, -.920, .700), (.095, -.835, .755), (.012, -.835, .775)), ((.012, -.815, .778), (.092, -.815, .765), (.120, -.720, .790), (.012, -.720, .800)), ((.012, -.700, .795), (.118, -.700, .780), (.120, -.620, .775), (.012, -.620, .775)),
                    ((.095, -.900, .700), (.135, -.850, .712), (.150, -.780, .750), (.112, -.825, .752)), ((.112, -.805, .762), (.158, -.765, .748), (.175, -.680, .752), (.136, -.705, .782))):
            c = sum((V(p) for p in pts), V()) / 4
            block(b, [V(p) for p in pts] + [V(p) - V((0, 0, .05)) for p in pts] + [c + V((.0, .01, .024))], BOSS, "Head", side=s, shade=.50, name="plate")
        spike(H, V((s * .150, -.680, .720)), None, (s * .85, .62, .42), .200, .056, BOSS, "Head", DARK, shade=.52, bend=.15)
        spike(H, V((s * .150, -.710, .590)), None, (s * .90, .50, -.12), .160, .048, BOSS, "Head", DARK, shade=.48)
    p, _ = H.hit((.46, -1.08, .652), (-.66, .50, 0))
    n = V((.80, -.58, .12)).normalized()
    eye(b, p - n * .004, n, .086, .062, 12, "e_ember", "black")


# ------------------------------------------------------------------------------------------------ plateback

def kite(F, p, up, L, W, T, col, edge, w, shade=.48):
    """One back plate: a broad kite of bone with a thick dark edge and a keel down the middle. up = where it points; it stands along the spine."""
    e = V(up).normalized()
    t = V((0, 1, 0))
    t = (t - e * t.dot(e)).normalized()
    x = e.cross(t).normalized()
    p = V(p) - e * .035
    out = ((0, -.24), (.30, -.50), (.62, -.36), (1, .02), (.66, .36), (.34, .50), (0, .24))
    at = lambda u, v, h: p + e * L * u + t * W * v + x * h  # noqa: E731
    F.b.add(hull([at(u, v, h) for u, v in out for h in (-T * .30, T * .30)]), edge, w, shade=shade - .04, angle=18, name="plate")
    inn = [(.38 + (u - .38) * .74, v * .74) for u, v in out]
    F.b.add(hull([at(u, v, h) for u, v in inn for h in (-T * .52, T * .52)] + [at(u, 0, h) for u in (.12, .74) for h in (-T, T)]), col, w, shade=shade, angle=18, name="plate")


STEGO = dict(fore=((.125, -.315, .400), (.158, -.272, .225), (.155, -.295, .085), (.156, -.355, .02)), hind=((.110, .325, .520), (.172, .250, .315), (.165, .340, .125), (.166, .275, .02)))


def plateback(true=False):
    """The one idea: a walking ridge: one row of great kite-shaped plates, set left and right in turn, highest over the hips; behind them four long spikes."""
    SKIN, BACK, PALE, PLATE, EDGE = "scale_green", "pine_dark", "sand", "cloth_orange", "cloth_crimson"
    F = Flesh("plateback")
    F.mass([(0, .450, .520, .110, .120), (0, .290, .590, .185, .210), (0, .020, .575, .205, .225), (0, -.280, .455, .172, .178), (0, -.410, .400, .118, .130)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .07, 5)
    F.mass([(0, -.370, .425, .118, .130), (0, -.485, .490, .088, .098), (0, -.575, .572, .078, .082)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(0, .430, .515, .108, .118), (0, .630, .490, .080, .086), (0, .850, .490, .056, .058), (0, 1.15, .540, .042, .043), (0, 1.16, .580, .036, .036)], ["Hips", "Tail1", "Tail2", "Tail2", "Tail2"], .06, 4)
    (a, e, h, _), (p, k, f, _) = STEGO["fore"], STEGO["hind"]
    leg(F, ("Chest", "LeftUpperArm", "LeftLowerArm", "LeftHand"), ([(.100, -.305, .420, .066, .085), (.145, -.285, .310, .072, .086), (*e, .066, .074)], [(*e, .066, .074), (.158, -.283, .150, .061, .066), (*h, .058, .062)], [(*h, .059, .063), (.156, -.302, .040, .060, .062)]), melt=(.05, .025))
    leg(F, ("Hips", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot"), ([(.095, .325, .530, .080, .120), (.150, .285, .410, .080, .115), (*k, .068, .082)], [(*k, .068, .080), (.170, .295, .215, .056, .060), (*f, .052, .055)], [(*f, .053, .057), (.166, .330, .042, .063, .070)]), melt=(.05, .025))
    F.skin(1700, cell=.0100, dense=lambda P: np.where(P[:, 2] < .28, .65, np.where(P[:, 1] > .94, .5, 0)))
    F.zone("belly", lambda P: np.where(P[:, 1] < 1.05, row(P, [-0.64, -0.39, 0.0, 0.39, 0.64, 1.14], [.500, .370, .385, .430, .450, .540]) + ragged(P, .012) - P[:, 2], -1) - np.where(P[:, 2] < .33, 9 * np.maximum(0, np.abs(P[:, 0]) - .085), 0))
    F.zone("back", lambda P: P[:, 2] - row(P, [-0.64, -0.39, 0.0, 0.31, 0.59, 0.89, 1.19], [.590, .510, .635, .660, .525, .520, .590]) + .16 * np.abs((P[:, 1] * 4.6) % 1 - .5) - .035)
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .07, .095 + .012 * np.sin(P[:, 1] * 60) - P[:, 2], -1))
    F.put({"": SKIN, "belly": PALE, "back": BACK, "sock": BACK}, shade={"": .50, "belly": .44, "back": .46, "sock": .44}, angle=16, grad=("z", -.12, .10))
    b = F.b
    for (x, y), r, B, A in (((.156, -.302), .058, "LeftHand", (-42, -14, 14, 42)), ((.166, .328), .066, "LeftFoot", (-34, 0, 34))):
        for q in (math.radians(a) for a in A):
            d, c = V((S(q), -C(q), 0)), V((C(q), S(q), 0))
            o = V((x, y, 0)) + d * r
            b.add(hull([o + c * .017 * i + V((0, 0, z)) + d * g for i in (-1, 1) for z, g in ((.003, .030), (.024, .026), (.046, -.006), (.003, -.024))]), "bone", B, mirror=True, shade=.50, name="hoof")
    sign(F, (((.26, .585), (.195, .455)), ((.33, .580), (.265, .440)), ((.40, .560), (.34, .435))), .030)
    for y, a, r in ((-.22, 58, .020), (-.10, 66, .026), (.02, 60, .023), (.14, 64, .020), (-.05, 88, .020), (-.17, 82, .017), (.09, 86, .018), (.53, 64, .018), (.64, 66, .015)):
        boss(F, y, float(np.interp(y, [-.29, 0, .39, .69], [.45, .53, .53, .47])), a, r, r * .8, "bark_pale", None, lean=.2, shade=.46)
    for y, z, L, up in ((.975, .518, .30, .70), (1.11, .560, .27, .52)):  # the four spikes
        for s in (1, -1):
            spike(F, V((s * .020, y, z)), None, (s * .85, .62, up), L, .036, "bone", "Tail2", "horn", shade=.54, bend=.14, sink=.014)
    b.add(sweep([(0, 1.13, .567), (0, 1.20, .595), (0, 1.25, .620)], [(.036, .036), (.022, .022), (.001, .001)], n=6), BACK, "Tail2", shade=.46, angle=30, name="tail")
    i = len(b.v)
    plate_head(b, SKIN, BACK, PALE)
    c, t = V((0, -.505, .422)), kit_turn(-7)
    for j in range(i, len(b.v)):  # carried high, chin up
        b.v[j] = V((0, -.575, .572)) + t @ (b.v[j] - c)
    grow(b, ("Head", "Jaw"), (0, -.575, .572), 1.42)
    even(b, .03)
    # one row of plates in turn left and right: each has air round it and can be counted
    y, i = -.52, 0
    while y < .92:
        k = float(np.interp(y, [-.54, -.45, -.28, -.03, .24, .46, .66, .92], [.26, .38, .64, .92, 1.0, .82, .56, .26]))
        s = 1 if i % 2 else -1
        q, n = F.hit((s * (.012 + .026 * k), y, 2), (0, 0, -1))
        kite(F, q, (s * .34, .10 + .42 * max(0, y - .24) - .25 * max(0, -.24 - y), 1), .40 * k + .015, .285 * k + .010, .038 * k + .008, PLATE, EDGE, F.weight(q), shade=.46 + .05 * (i % 2))
        y += .172 * k + .038
        i += 1
    return b


def kit_turn(deg):
    from kit import Matrix
    return Matrix.Rotation(math.radians(deg), 3, "X")


def plate_head(b, SKIN, BACK, PALE):
    """Small, wedge-shaped, with full cheeks and a beak that cuts."""
    H = Flesh("head", b)
    H.mass([(0, -.505, .422, .074, .078), (0, -.585, .445, .088, .082), (0, -.660, .428, .070, .068), (0, -.725, .408, .054, .054), (0, -.755, .402, .046, .046)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .012, 4)
    H.mass([(.056, -.610, .398, .036, .040)], "Head", .025)
    H.mass([(.050, -.668, .476, .026, .016), (.072, -.610, .482, .026, .018)], "Head", .015)
    H.carve([(.078, -.665, .445, .021, .021)], .010)
    H.skin(460, cell=.0060)
    H.zone("top", lambda P: P[:, 2] - row(P, [-.80, -.68, -.60, -.50], [.440, .462, .486, .47]))
    H.zone("mask", lambda P: .398 + .010 * np.sin(P[:, 1] * 60) - P[:, 2])
    H.put({"": SKIN, "top": BACK, "mask": PALE}, shade={"": .54, "top": .46, "mask": .48}, angle=16, grad=("z", -.06, .06))
    J = Flesh("jaw", b)
    J.mass([(0, -.530, .392, .066, .040), (0, -.600, .368, .062, .034), (0, -.680, .350, .048, .025), (0, -.725, .354, .038, .021)], "Jaw", .01, 4)
    J.skin(150, cell=.0062)
    J.put(PALE, shade=.42, angle=16, grad=("z", -.03, .03))
    lips(b, (-.590, .402), (-.752, .372), .070, .040)
    block(b, [(.040, -.752, .432), (.041, -.752, .376), (.026, -.792, .424), (.024, -.798, .368), (0, -.806, .432), (0, -.822, .352), (0, -.735, .452), (.034, -.72, .440)], "horn", "Head", shade=.62)
    block(b, [(.032, -.722, .368), (.024, -.772, .366), (0, -.784, .364), (.022, -.728, .340), (0, -.758, .340)], "horn", "Jaw", shade=.48)
    for s in (1, -1):
        block(b, [(.022, -.784, .418), (.032, -.774, .420), (.033, -.775, .406), (.023, -.788, .403), (.02, -.76, .41)], "black", "Head", side=s, shade=.3)
        spike(H, V((s * .072, -.545, .462)), None, (s * .75, .80, .38), .082, .022, "bone", "Head", shade=.54, sink=.012)
        spike(H, V((s * .076, -.560, .405)), None, (s * .80, .75, -.05), .064, .018, "bone", "Head", shade=.50, sink=.012)
    p, _ = H.hit((.32, -.82, .447), (-.72, .50, 0))
    n = V((.82, -.55, .12)).normalized()
    eye(b, p - n * .002, n, .066, .060, 12, "e_gold", "black", round_=.30)
    for s in (1, -1):  # a brow that slopes to the beak: bold, not tired
        block(b, [(.026, -.728, .452), (.050, -.706, .450), (.088, -.655, .474), (.094, -.600, .492), (.034, -.705, .470), (.070, -.650, .496), (.082, -.595, .505), (.045, -.64, .47)], BACK, "Head", side=s, shade=.38)


# ------------------------------------------------------------------------------------------------ manticore

def sun_manticore(true=False):
    """The one idea: its mane is the sun. Three wreaths of flat rays burn round the face, and the last one glows in the sting above its back."""
    COAT, DARK, PALE = "thatch", "scale_red", "cloth_cream"
    import kit
    RAY = ("cloth_crimson", "cloth_orange", "petal_yellow")
    F = Flesh("sun_manticore")
    F.mass([(0, .56, .87, .135, .140), (0, .38, .87, .180, .175), (0, .08, .85, .178, .185), (0, -.20, .86, .225, .250), (0, -.36, .92, .185, .225)], ["Hips", "Hips", "Spine", "Chest", "Chest"], .06, 5)
    F.mass([(0, -.32, .96, .170, .200), (0, -.46, 1.10, .150, .165), (0, -.54, 1.18, .140, .145)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .05, 4)
    F.mass([(.155, .46, .88, .070, .085), (.170, .38, .76, .075, .115)], "Hips", .06)
    F.mass([(0, .46, .91, .112, .108), (0, .54, .925, .104, .102), (0, .59, .935, .080, .080)], "Hips", .04)
    tips = legs(F, "sun_manticore")
    F.skin(1600, cell=.0120, dense=lambda P: np.where(P[:, 2] < .13, .7, np.where((np.abs(P[:, 0]) > .08) & (P[:, 2] < .50), .5, 0)))
    F.zone("belly", lambda P: np.minimum(.75 + ragged(P, .02) - P[:, 2], .12 - np.abs(P[:, 0])))
    F.zone("sock", lambda P: np.where(np.abs(P[:, 0]) > .10, .30 + .045 * np.cos(P[:, 1] * 42) - P[:, 2], -1))
    F.zone("back", lambda P: np.where(P[:, 1] > -.3, P[:, 2] - row(P, [-.3, 0, .35, .55, .8], [1.03, .96, .985, .965, .90]) + .13 * np.abs((P[:, 1] * 6.5) % 1 - .5) - .045, -1))
    F.put({"": COAT, "belly": PALE, "sock": DARK, "back": DARK}, shade={"": .46, "belly": .46, "sock": .42, "back": .44}, angle=16, grad=("z", -.12, .10))
    b = F.b
    feet(b, tips, "coal")
    sign(F, (((.29, .89), (.21, .74)), ((.36, .90), (.28, .72)), ((.43, .88), (.36, .72))), .036)
    for y, z, L in ((-.06, .60, .15), (.02, .50, .13)):
        for s in (1, -1):
            p, n = F.hit((s * .185, y + .22, z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), L, .095, .024, COAT, ("Left" if s > 0 else "Right") + "LowerArm", lift=.32, shade=.42)
    for y, z, L in ((.64, .66, .14), (.62, .54, .12)):
        for s in (1, -1):
            p, n = F.hit((s * .165, y + .3, z), (0, -1, 0))
            tuft(F, p, n, (0, .3, -1), L, .090, .024, COAT, ("Left" if s > 0 else "Right") + "UpperLeg", lift=.36, shade=.42)
    # the tail of a scorpion: beads of armour that rise over the back, each one tucked under the next
    P = [V(p) for p in ((0, .70, .96), (0, .84, 1.01), (0, .96, 1.13), (0, 1.02, 1.29), (0, 1.02, 1.46), (0, .95, 1.62), (0, .82, 1.72), (0, .67, 1.73))]
    P = [V((0, .60 + (p.y - .60) * 1.45, .94 + (p.z - .94) * 1.45)) for p in P]

    # a ball of armour sits in the joint and the first beads turn stiffly round it: nothing opens or gets thin when the tail strikes
    J = V((0, .60, .94))
    b.add(sweep([J + V((0, -.085, -.02)), J + V((0, -.055, -.01)), J, J + V((0, .060, .012)), J + V((0, .098, .02)), J + V((0, .112, .024))], [.045, .088, .110, .094, .050, .002], n=8), DARK, "Hips", shade=.46, angle=30, name="tail")
    b.add(sweep([J, J + (P[0] - J) * .5, P[0] + (P[1] - P[0]) * .1], [.080, .088, .074], n=8), DARK, "Tail1", shade=.48, angle=24, name="tail")
    root = {"Tail1": 1}
    for i, (p, q) in enumerate(zip(P, P[1:])):
        r = (.082, .076, .072, .072, .070, .066, .060)[i]
        w = root if i < 2 else {"Tail2": 1}  # the joint is exactly where the third bead begins
        d = q - p
        b.add(sweep([p - d * .10, p + d * .15, p + d * .62, p + d * 1.02], [r * .62, r, r * 1.08, r * .66], n=8), DARK, w, shade=.50, angle=24, grad=("z", -.06, .08), name="tail")
        b.add(sweep([p + d * .56, p + d * .70, p + d * .84], [r * 1.09, r * 1.17, r * .98], n=8), "gold", w, shade=.50, angle=24, name="tail")
        n = V((0, d.z, -d.y)).normalized()  # a thorn on the outside of the bend
        n = n if n.y * (1 if i < 5 else 0) + n.z * (0 if i < 5 else 1) > 0 else -n
        b.add(sweep([p + d * .55 + n * r * .8, p + d * .75 + n * (r + .06)], [(.022, .022), (.001, .001)], n=5), "coal", w, shade=.5, angle=20, name="tail")
    o = P[-1]
    b.add(sweep([o + V((0, .02, 0)), o + V((0, -.03, -.005)), o + V((0, -.10, -.02)), o + V((0, -.155, -.05))], [.040, .080, .078, .038], n=8), "e_gold", "Tail3", shade=.46, angle=30, name="glow", ao=0, occlude=False)
    b.add(sweep([o + V((0, .075, .02)), o + V((0, .045, .01)), o, o + V((0, -.045, -.01)), o + V((0, -.07, -.015))], [.030, .060, .072, .055, .020], n=8), DARK, "Tail2", shade=.50, angle=30, name="tail")  # the ball of the last joint
    for a in range(0, 360, 60):  # claws of gold hold the small sun
        q = math.radians(a)
        e = V((C(q), 0, S(q)))
        b.add(sweep([o + V((0, .02, 0)) + e * .040, o + V((0, -.04, -.006)) + e * .088, o + V((0, -.115, -.022)) + e * .080], [(.018, .010), (.014, .009), (.002, .002)], n=4, up=tuple(e)), "gold", "Tail3", shade=.55, angle=20, name="tail")
    b.add(sweep([o + V((0, -.135, -.04)), o + V((0, -.22, -.09)), o + V((0, -.265, -.20)), o + V((0, -.245, -.31))], [.044, .034, .020, .001], n=6), "coal", "Tail3", shade=.60, angle=24, name="tail")
    # the mane: three wreaths, the hind one widest and darkest; they lean back so that the face stays free
    c, ax = V((0, -.50, 1.165)), V((0, -.93, .30)).normalized()
    up = V((0, .30, .93)).normalized()
    for ring, (back, r0, L, W, n_, lean, col) in enumerate(((.115, .085, .46, .150, 15, .52, RAY[0]), (.050, .090, .37, .125, 15, .34, RAY[1]), (-.010, .100, .26, .095, 13, .16, RAY[2]))):
        for i in range(n_):
            a = TAU * (i + (.5 if ring % 2 else 0)) / n_
            if S(a) < -.01:  # the left half, and its mirror image
                continue
            o = V((1, 0, 0)) * S(a) + up * C(a)
            k = (1.0 if i % 2 == 0 else .80) * (1 - .16 * max(0, -C(a)))
            low = max(0, -C(a))  # below, the rays lie on the chest instead of diving into it
            d = (o - ax * (lean - low * (lean + .28))).normalized()
            p = c - ax * (back - .16 * low) + o * (r0 + .05 * low)
            f = ax.cross(o)
            m = p + d * L * k * .55
            pts = [p, p + d * L * k * .28, m, p + d * L * k * .80 + f * .02]
            g = sweep(pts + [p + d * L * k + f * .045], [(W * .36, .026), (W * .50, .026), (W * .42, .020), (W * .24, .014), (.001, .001)], n=4, up=tuple(ax))
            tip = [q for q in g.f if any((g.v[j] - pts[3]).dot(d) > L * k * .08 for j in q)]  # one piece in two colours
            for s in (1, -1) if S(a) > .01 else (1,):
                v = [V((s * q.x, q.y, q.z)) for q in g.v]
                for fs, c_, sh in (([q for q in g.f if q not in tip], col, .46 + .06 * (i % 2)), (tip, ("cloth_orange", "petal_yellow", "e_gold")[ring], .50)):
                    b.add(kit.Geo(v, [tuple(q)[::s] for q in fs]), c_, "Neck", shade=sh, angle=16, name="tail")
    lion_head(b, COAT, DARK, PALE)
    grow(b, ("Head", "Jaw"), (0, -.54, 1.18), 1.16)
    even(b, .03)
    return b


def lion_head(b, COAT, DARK, PALE):
    H = Flesh("head", b)
    H.mass([(0, -.54, 1.19, .125, .130), (0, -.65, 1.235, .142, .130), (0, -.75, 1.200, .108, .104), (0, -.85, 1.160, .082, .078), (0, -.905, 1.150, .070, .066)], [{"Neck": .5, "Head": .5}, "Head", "Head", "Head", "Head"], .015, 4)
    H.mass([(.100, -.665, 1.155, .046, .054), (.070, -.755, 1.130, .042, .044)], "Head", .03)
    H.mass([(.040, -.905, 1.130, .040, .040)], "Head", .02)
    H.mass([(.050, -.775, 1.280, .034, .022), (.095, -.720, 1.300, .034, .024)], "Head", .02)
    H.carve([(.092, -.790, 1.232, .030, .026)], .012)
    H.skin(620, cell=.0086)
    H.zone("muzzle", lambda P: np.minimum(-.835 - P[:, 1] + .5 * (1.15 - P[:, 2]), 1.185 - P[:, 2]))
    H.zone("mark", lambda P: np.where(P[:, 1] < -.6, P[:, 2] - 1.262 + .9 * np.abs(np.abs(P[:, 0]) - .035), -1), "")
    H.put({"": COAT, "muzzle": PALE, "mark": DARK}, shade={"": .52, "muzzle": .56, "mark": .46}, angle=16, grad=("z", -.08, .10))
    J = Flesh("jaw", b)
    J.mass([(0, -.70, 1.075, .080, .044), (0, -.80, 1.055, .064, .036), (0, -.875, 1.050, .052, .032)], "Jaw", .015, 4)
    J.skin(170, cell=.0088)
    J.put(PALE, shade=.46, angle=16, grad=("z", -.05, .05))
    lips(b, (-.735, 1.100), (-.925, 1.082), .082, .050)
    block(b, [(.040, -.955, 1.186), (.046, -.935, 1.196), (.018, -.985, 1.150), (0, -.985, 1.178), (0, -.945, 1.206), (0, -.985, 1.142)], "bark_dark", "Head", shade=.40)
    fang(b, .046, -.925, 1.108, .075, .0165, "Head", out=.004, sink=.014)
    fang(b, .034, -.895, 1.072, .044, .0125, "Jaw", up=True, out=.002, sink=.010)
    for x, L, d in ((0, .20, (0, .15, -1)), (.030, .16, (.2, .25, -1)), (-.030, .16, (-.2, .25, -1))):  # the beard
        o, d = V((x, -.865, 1.045)), V((d[0], .12, -1)).normalized()
        b.add(sweep([o, o + d * L * .35, o + d * L * .7], [(.026, .020), (.032, .022), (.018, .013)], n=5), DARK, "Jaw", shade=.48, angle=20, name="tail")
        b.add(sweep([o + d * L * .69, o + d * L], [(.0185, .0135), (.001, .001)], n=5), "cloth_orange", "Jaw", shade=.50, angle=20, name="tail")
    p, _ = H.hit((.36, -1.08, 1.232), (-.62, .60, 0))
    n = V((.72, -.68, .12)).normalized()
    eye(b, p - n * .004, n, .084, .060, 16, "e_gold", "black")
    for s in (1, -1):
        block(b, [(.026, -.860, 1.248), (.056, -.835, 1.262), (.098, -.790, 1.280), (.125, -.735, 1.318), (.034, -.820, 1.300), (.080, -.770, 1.325), (.118, -.715, 1.340)], DARK, "Head", side=s, shade=.46)
        ring = [(.112 + .050 * C(q), -.612, 1.352 + .055 * S(q)) for q in (math.radians(a) for a in range(-50, 231, 56))]
        block(b, [(x, y - .012, z) for x, y, z in ring] + [(x, y + .024, z) for x, y, z in ring] + [(.075, -.60, 1.29), (.14, -.60, 1.28)], COAT, "Head", side=s, shade=.44, name="ear")
        block(b, [(.112 + (x - .112) * .6, y - .022, 1.350 + (z - 1.352) * .6) for x, y, z in ring] + [(.112 + (x - .112) * .6, y, 1.350 + (z - 1.352) * .6) for x, y, z in ring], DARK, "Head", side=s, shade=.30, name="ear")
        for y, z, L, d in ((-.70, 1.19, .13, (.45, .85, -.05)), (-.71, 1.14, .13, (.35, .8, -.45))):
            p, n = H.hit((s * .5, y, z), (-s, .02, 0))
            tuft(H, p, n, (s * d[0], d[1], d[2]), L, .080, .020, PALE, "Head", lift=.30, shade=.52)


# ------------------------------------------------------------------------------------------------ kelpie

def mist_kelpie(true=False):
    """The one idea: a horse the lake has grown over: fins for a crest, kelp for hair, and cold light under its scales."""
    COAT, DEEP, KELP, FIN = "slate", "cloth_navy", "leaf_dark", "water"

    def wet(F):
        b = F.b
        fan = lambda P, w, k=1.0, side=None: ribs(b, P, FIN, "e_teal", w, k)  # noqa: E731
        # the crest: a fin of skin between ribs, from the ears to the tail
        ys = (-.62, -.55, -.48, -.40, -.32, -.23, -.13, -.03, .08, .19, .30, .41)
        Ls = (.20, .30, .37, .40, .37, .31, .25, .20, .18, .19, .18, .12)
        root = [F.hit((0, y + (.25 if y < -.2 else 0), 2.0 if y < -.2 else 2.0), (0, -.35 if y < -.2 else 0, -1)) for y in ys]
        fan([(p - n * .02, p + (n + V((0, .85, 0))).normalized() * L) for (p, n), L in zip(root, Ls)], lambda p: F.weight(p), 1.35)
        for s in (1, -1):  # and two low fins that spread over the croup, for those who ride behind
            q = [F.hit((s * (.05 + .020 * j), .16 + .085 * j, 2), (0, 0, -1)) for j in range(5)]
            fan([(p - n * .02, p + V((s * .75, .75, .62)).normalized() * L) for (p, n), L in zip(q, (.12, .19, .22, .19, .11))], lambda p: F.weight(p), 1.2)
        # fins behind the knees and the hocks
        for s in (1, -1):
            L_ = "Left" if s > 0 else "Right"
            for y0, z0, B, L in ((-.215, .50, "LowerArm", .17), (.52, .46, "Foot", .19)):
                pts = []
                for j in range(4):
                    z = z0 - .075 * j
                    p, n = F.hit((s * (.135 if y0 < 0 else .150), y0 + .4, z), (0, -1, 0))
                    pts.append((p - n * .02, p + V((s * .02, .8, .50 - .45 * j)).normalized() * L * (1 - .13 * j)))
                fan(pts, L_ + B)
            fan([(V((s * .075, -.70, 1.86 - .045 * j)), V((s * .075, -.70, 1.86 - .045 * j)) + V((s * .75, .75, .55 - .42 * j)).normalized() * (.10, .15, .15, .10)[j]) for j in range(4)], "Head", 1.0)  # fins on the cheeks
            # gills behind the jaw, glowing marks along the flank
            for y, z in ((-.375, 1.33), (-.345, 1.275), (-.315, 1.22)):
                paint(F, (y - .035, z + .05), (y + .035, z - .05), .022, "e_teal", n=5, side=s, lift=.008)
            for y, z, r in ((-.10, 1.12, .016), (.0, 1.10, .020), (.10, 1.115, .016), (-.20, 1.10, .013), (.18, 1.10, .012)):
                p, n = F.hit((s * .8, y, z), (-s, 0, 0))
                t = V((0, 1, 0))
                v = n.cross(t).normalized()
                b.add(hull([p + (t * C(a) + v * S(a)) * r - n * .004 for a in (TAU * m / 7 for m in range(7))] + [p + n * r * .5]), "e_teal", F.weight(p), shade=.5, angle=30, ao=0, occlude=False, name="paint")
            # kelp hangs over the shoulder and the withers, with bladders full of air
            for i, (y, z, L, lean) in enumerate(((-.50, 1.56, .50, .16), (-.43, 1.48, .58, .10), (-.35, 1.40, .52, .20), (-.26, 1.33, .46, .12), (-.17, 1.28, .36, .22))):
                pts = []
                for j in range(6):
                    t = j / 5
                    yy, zz = y + lean * t + .022 * S(t * 7 + i * 1.7), z - L * t
                    try:
                        p, n = F.hit((s * .8, yy, zz), (-s, 0, 0))
                        q = V((s * max(abs(p.x) + .012 + .010 * (i % 2), .07), yy, zz))
                    except Exception:
                        q = pts[-1] + V((s * .004, lean * .2, -L * .2))
                    pts.append(q)
                W = .072 if i % 2 else .060
                col = KELP if i % 2 else "pine_dark"
                b.add(sweep(pts, [(W * .4, .010), (W * .62, .012), (W * .45, .011), (W * .66, .011), (W * .42, .009), (.002, .002)], n=4, up=(s, 0, 0)), col, F.weight(pts[0]), shade=.54, angle=18, name="tail")
                for t in (1, 3):
                    q = pts[t] + V((s * .012, .024 * (-1) ** t, 0))
                    b.add(kit_ball(.017).move(*q), "leaf_lime", F.weight(pts[0]), shade=.54, angle=40, name="tail")
    b = horse("mist_kelpie", dict(COAT=COAT, SOCK=DEEP, BELLY="scale_teal", NOSE=DEEP, HAIR=KELP, HTIP="leaf_lime", GOLD="crystal_green", EYE="e_teal", LID=None), horn=False, bare=True, wing=wet)
    return b


def kit_ball(r):
    from kit import ball
    return ball(r, r, r * 1.2, 6, 4)


def ribs(b, P, skin, bone, w, k=1.0):
    """A fin: P = (root, tip) of every rib; skin is stretched between them, cut in a bow at the free edge. w = bones, or fn(point)."""
    W = w if callable(w) else (lambda p: w)
    P = [(V(a), V(z)) for a, z in P]
    for a, z in P:
        b.add(sweep([a, a.lerp(z, .55), z], [(.0115 * k, .0115 * k), (.008 * k, .008 * k), (.002, .002)], n=4), bone, W(a), shade=.50, angle=30, name="tail")
    for (a, z), (c, e) in zip(P, P[1:]):
        m = (z.lerp(e, .5)).lerp(a.lerp(c, .5), .28)
        x = (z - a).cross(c - a).normalized() * .005 * k
        q = [a, c, c.lerp(e, .94), m, a.lerp(z, .94)]
        half = [a.lerp(c, .5)]
        wa, wc = W(a), W(c)
        mid = {n: (wa.get(n, 0) + wc.get(n, 0)) / 2 for n in {*wa, *wc}} if isinstance(wa, dict) and isinstance(wc, dict) else wa
        for tri in ((q[0], half[0], q[3], q[4]), (half[0], q[1], q[2], q[3])):
            b.add(hull([p + x for p in tri] + [p - x for p in tri]), skin, mid, shade=.44, angle=20, name="tail")
