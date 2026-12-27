"""Those that are not built like anything else: two adders, a crab, a moth, a flock, a swarm and a worm of stone."""
from great import *  # noqa: F401,F403
from great import Flesh, Solid, V, np, math, S, C, TAU, sweep, hull, block, eye, fang, curl, rock, ball, Matrix, tuft, ragged, row, sign, fur, grow  # noqa: F401


def flip(n):
    return n.replace("Left", "Right") if n.startswith("Left") else n


def stamp(b, i0, n0, M, names, swap=None, mirror=False):
    """Adds the vertices i0 to n0 once more, moved by M, with other bones (names: function) and other colours."""
    swap = swap or {}
    parts = [q for q in b.parts if b.f[q[1]] and n0 > min(b.f[q[1]]) >= i0]
    per = [k for k, v in vars(b).items() if isinstance(v, list) and len(v) == len(b.f) and k != "f"]
    vert = [k for k, v in vars(b).items() if isinstance(v, list) and len(v) == len(b.v) and k not in ("v", "w")]
    off = len(b.v) - i0
    for k in vert:
        getattr(b, k).extend(getattr(b, k)[i0:n0])
    b.v.extend([M @ p for p in b.v[i0:n0]])
    b.w.extend([{names(n): x for n, x in q.items()} for q in b.w[i0:n0]])
    for name, a, z in parts:
        s = len(b.f)
        for j in range(a, z):
            f = b.f[j]
            b.f.append(type(f)(i + off for i in (reversed(f) if mirror else f)))
            for k in per:
                v = getattr(b, k)[j]
                if k == "col":
                    v = swap.get(v, v)
                if mirror and isinstance(v, (list, tuple)) and len(v) == len(f):
                    v = type(v)(reversed(v))
                getattr(b, k).append(v)
        b.parts.append((name, s, len(b.f)))


def along(line, names, soft=.35):
    """Weight function of a chain: line = its joints, names = its bones; soft = how much of a bone is shared at a joint."""
    line = [V(p) for p in line]

    def w(p):
        best = min(range(len(names)), key=lambda i: gap(p, line[i], line[i + 1]))
        a, z = line[best], line[best + 1]
        t = max(0, min(1, (p - a).dot(z - a) / (z - a).length_squared))
        if t < soft and best > 0:
            u = .5 + .5 * t / soft
            return {names[best]: u, names[best - 1]: 1 - u} if u < 1 else {names[best]: 1}
        if t > 1 - soft and best < len(names) - 1:
            u = .5 + .5 * (1 - t) / soft
            return {names[best]: u, names[best + 1]: 1 - u} if u < 1 else {names[best]: 1}
        return {names[best]: 1}
    return w


def gap(p, a, z):
    t = max(0, min(1, (p - a).dot(z - a) / (z - a).length_squared))
    return (p - a - (z - a) * t).length


# ------------------------------------------------------------------------------------------------ twin adders

ADDER = dict(n=9, L=.125, r=.052)


def slither(i, t=0.0, amp=44, n=1, k=.86):
    """Heading of a piece of the tail in degrees (0 = straight back): a wave that runs from the neck to the end."""
    return amp * min(1, .45 + i * .16) * S(TAU * n * t - i * k + .5) - 9


def adder_line():
    """Joints of the left snake about its own middle: neck from the ground up, tail back along the ground."""
    neck = [V((0, 0, .050)), V((0, -.135, .085)), V((0, -.160, .235)), V((0, -.200, .375))]
    tail = [V((0, 0, .050))]
    for i in range(ADDER["n"]):
        a = math.radians(slither(i))
        tail.append(tail[-1] + V((S(a), C(a), 0)) * ADDER["L"] - V((0, 0, .0035)))
    return neck, tail


def twin_adders(true=False):
    """The one idea: one thought, two snakes: the same zigzag in two colours, tails wound round each other, heads apart to bite from both sides."""
    SKIN, ZIG, PALE = "toxic", "coal", "cloth_cream"
    F = Solid("twin_adders")
    b = F.b
    neck, tail = adder_line()
    names = ["LeftTail%d" % (i + 1) for i in range(ADDER["n"])]
    wt, wn = along(tail, names), along(neck, ["LeftNeck1", "LeftNeck2", "LeftNeck3"])
    n0 = V((0, 0, .050))
    w = lambda p: ({"LeftNeck1": .5, "LeftTail1": .5} if (p - n0).length < .06 else wn(p) if p.y < 0 and p.z > .03 or p.z > .11 else wt(p))  # noqa: E731
    line = curl(tail[::-1] + neck[1:], 4)
    m = len(line)
    u = np.linspace(0, 1, m)
    R = ADDER["r"] * np.interp(u, [0, .15, .45, .72, .85, .95, 1], [.10, .50, .92, 1.10, .92, .80, .86])
    ring = 9
    # the body: dark along the back, pale below, all from one tube
    g = sweep(line, [(r * 1.10, r) for r in R], n=ring, up=(0, 0, 1))
    b.add(g, SKIN, w, shade=.44, angle=30, grad=("z", -.10, .10), name="skin")
    T = [(line[min(i + 1, m - 1)] - line[max(i - 1, 0)]).normalized() for i in range(m)]

    def frame_(v):
        i = min(m - 2, int(v))
        p = line[i].lerp(line[i + 1], v - i)
        t = T[i].lerp(T[i + 1], v - i).normalized()
        side = V((-t.y, t.x, 0))
        side = side.normalized() if side.length > .05 else V((1, 0, 0))
        r = R[i] + (R[i + 1] - R[i]) * (v - i)
        return p, t, side, side.cross(t) * -1 if side.cross(t).z < 0 or abs(t.z) > .9 and side.cross(t).y < 0 else side.cross(t), r
    zig = np.arange(1.5, m - 2.4, 1.0)
    for j, v in enumerate(zig):  # the zigzag: slanted bars from flank to flank
        s = 1 if j % 2 else -1
        q = []
        for e, a in ((-.62, s * -.62), (-.12, s * .0), (.40, s * .62), (1.12, s * .62), (.62, s * .0), (.10, s * -.62)):
            p, t, side, up, r = frame_(max(0, min(m - 1.01, v + e)))
            d = (side * 1.10 * S(a) + up * C(a)) * r
            q += [p + d * 1.10, p + d * .86]
        b.add(hull(q), ZIG, w, shade=.50, angle=30, name="plate")
    for j, v in enumerate(np.arange(2.0, m - 2.0, .75)):  # belly scales
        p, t, side, up, r = frame_(v)
        q = [p - up * r * z + side * r * x + t * y for x, z in ((-.62, .80), (.62, .80), (0, 1.03)) for y in (-.016, .017)]
        b.add(hull(q), PALE, w, shade=.44 + .05 * (j % 2), angle=20, name="plate")
    for v in (m * .62, m * .655, m * .69):  # the three strokes of the bond
        for s in (1, -1):
            q = []
            for a in (.80, 1.15, 1.5):
                p, t, side, up, r = frame_(v - (a - .8) * .7)
                q.append(p + (side * s * 1.10 * S(a) + up * C(a)) * r * 1.05)
            b.add(sweep(q, [(.002, .002), (.012, .006), (.002, .002)], n=4), "cloth_teal", w, shade=.56, angle=30, name="glyph")
    p = line[0]
    b.add(sweep([p, p + (line[0] - line[2]).normalized() * .05], [(.010, .010), (.001, .001)], n=5), ZIG, names[-1], shade=.5, angle=30, name="tail")
    adder_head(b, neck[-1], SKIN, ZIG, PALE)
    grow(b, ("LeftHead", "LeftJaw"), tuple(neck[-1]), 1.22)
    for i, q in enumerate(b.w):  # the mirrored half of the head belongs to the same snake
        own = {}
        for m_, x in q.items():
            m_ = m_.replace("Right", "Left")
            own[m_] = own.get(m_, 0) + x
        b.w[i] = own
    n = len(b.v)
    k = 1.22  # everything a little larger, the left one turned outwards
    ML = Matrix.Translation((.185, -.16, 0)) @ Matrix.Rotation(math.radians(7), 4, "Z") @ Matrix.Scale(k, 4)
    b.v[:] = [ML @ p for p in b.v]
    stamp(b, 0, n, Matrix.Scale(-1, 4, (1, 0, 0)), flip, {SKIN: "cloth_purple", ZIG: "hair_white", "e_magenta": "e_toxic"}, True)
    b.joints = dict(left=ML)
    return b


def adder_head(b, at, SKIN, ZIG, PALE):
    x, y, z = at
    P = lambda *q: V((q[0], y + q[1], z + q[2]))  # noqa: E731
    H = Flesh("head", b)
    H.mass([(0, y + .010, z - .010, .044, .046), (0, y - .045, z + .018, .060, .044), (0, y - .100, z + .020, .058, .038), (0, y - .165, z + .008, .040, .030), (0, y - .205, z + .000, .030, .025)], [{"LeftNeck3": .5, "LeftHead": .5}, "LeftHead", "LeftHead", "LeftHead", "LeftHead"], .008, 4)
    H.mass([(.050, y - .040, z + .004, .030, .028)], "LeftHead", .012)
    H.skin(300, cell=.0045)
    H.zone("top", lambda Q: Q[:, 2] - (z + .040) + .8 * np.abs(np.abs(Q[:, 0]) - .018))
    H.zone("mask", lambda Q: (z - .004) - Q[:, 2])
    H.put({"": SKIN, "top": ZIG, "mask": PALE}, shade={"": .50, "top": .50, "mask": .46}, angle=16, grad=("z", -.07, .08))
    J = Flesh("jaw", b)
    J.mass([(0, y - .030, z - .034, .046, .018), (0, y - .100, z - .044, .044, .015), (0, y - .175, z - .044, .028, .012)], "LeftJaw", .008, 4)
    J.skin(100, cell=.0045)
    J.put(PALE, shade=.44, angle=16, grad=("z", -.04, .04))
    block(b, [P(.040, -.045, -.018), P(.030, -.165, -.016), P(0, -.04, -.018), P(0, -.195, -.016)], "cloth_crimson", "LeftHead", shade=.24, under=(0, 0, -1), ao=.3, name="mouth")
    block(b, [P(.036, -.050, -.030), P(.024, -.160, -.034), P(0, -.05, -.03), P(0, -.175, -.034)], "cloth_crimson", "LeftJaw", shade=.30, under=(0, 0, 1), ao=.3, name="mouth")
    for s in (1, -1):
        b.add(sweep([P(s * .018, -.180, -.010), P(s * .020, -.182, -.040), P(s * .019, -.166, -.066)], [(.0068, .0068), (.0052, .0052), (.0006, .0006)], n=5), "bone", "LeftHead", shade=.6, angle=24, name="fang")
        b.add(sweep([P(s * .040, -.105, .040), P(s * .060, -.090, .072), P(s * .066, -.060, .098)], [(.013, .013), (.009, .009), (.001, .001)], n=5), ZIG, "LeftHead", shade=.52, angle=24, name="horn")  # little horns above the eyes
        block(b, [P(.022, -.150, .032), P(.046, -.130, .034), P(.064, -.080, .044), P(.030, -.110, .050), P(.052, -.080, .056), P(.03, -.10, .03)], ZIG, "LeftHead", side=s, shade=.50)
    p, _ = H.hit((.16, y - .20, z + .020), (-.72, .52, 0))
    n = V((.80, -.58, .14)).normalized()
    eye(b, p - n * .009, n, .036, .028, 16, "e_magenta", ZIG, bone="LeftHead")
    o = P(0, -.165, -.032)  # the tongue
    b.add(sweep([o, o + V((0, -.050, -.004))], [(.0055, .003), (.0050, .003)], n=4), "cloth_crimson", "LeftJaw", shade=.5, angle=30, name="mouth")
    for s in (1, -1):
        b.add(sweep([o + V((0, -.048, -.004)), o + V((s * .010, -.074, .000)), o + V((s * .022, -.092, .008))], [(.0045, .003), (.0036, .0026), (.0006, .0006)], n=4), "cloth_crimson", "LeftJaw", shade=.5, angle=30, name="mouth")


# ------------------------------------------------------------------------------------------------ shell crab

CRAB_LEGS = [((.200, -.090, .200), (.400, -.200, .330), (.500, -.270, .0)), ((.225, .020, .200), (.455, -.010, .350), (.585, -.020, .0)), ((.215, .125, .200), (.420, .190, .330), (.530, .260, .0))]
CRAB_ARM = ((.190, -.180, .235), (.355, -.300, .300), (.330, -.480, .270))


def shell_crab(true=False):
    """The one idea: it lives in a castle that is much too big for it, and holds its left claw up like a tower shield."""
    SKIN, DARK, PALE, SHELL, BAND = "cloth_orange", "cloth_crimson", "cloth_cream", "cloth_cream", "stone_warm"
    F = Flesh("shell_crab")
    F.mass([(0, -.200, .245, .150, .080), (0, -.100, .235, .220, .098), (0, .050, .230, .225, .100), (0, .170, .240, .170, .090)], "Hips", .04, 4)
    F.skin(420, cell=.0095)
    F.zone("belly", lambda P: .205 - P[:, 2])
    F.zone("back", lambda P: P[:, 2] - .262 + .35 * np.abs(((P[:, 0] + 1) * 9) % 1 - .5) * .06)
    F.put({"": SKIN, "belly": PALE, "back": DARK}, shade={"": .48, "belly": .46, "back": .48}, angle=16, grad=("z", -.08, .08))
    b = F.b
    # spikes along the edge of the front
    for x in (0, .055, .110, .155):
        for s in ((1, -1) if x else (1,)):
            p, n = F.hit((s * x, -1, .262), (0, 1, 0))
            b.add(sweep([p - n * .02, p + V((s * x * .12, -.045, .022))], [(.020, .017), (.001, .001)], n=5), PALE, "Hips", shade=.54, angle=20, name="claw")
    # legs: three joints of armour each
    for i, (a, k, t) in enumerate(CRAB_LEGS):
        a, k, t = V(a), V(k), V(t)
        A, B_ = "LeftLeg%da" % (i + 1), "LeftLeg%db" % (i + 1)
        b.add(sweep([a, a.lerp(k, .25), a.lerp(k, .8), k + (k - a).normalized() * .012], [(.040, .044), (.044, .052), (.036, .046), (.026, .032)], n=6), SKIN, A, mirror=True, shade=.48, angle=22, grad=("z", -.08, .08), name="leg")
        m = k.lerp(t, .45) + (k - a).normalized() * .030
        b.add(sweep([k, k.lerp(m, .3), m], [(.030, .032), (.036, .040), (.026, .028)], n=6), DARK, B_, mirror=True, shade=.48, angle=22, name="leg")
        b.add(sweep([m, m.lerp(t, .5) + (k - a).normalized() * .008, t], [(.026, .028), (.020, .021), (.003, .003)], n=6), PALE, B_, mirror=True, shade=.50, angle=22, name="claw")
        d = (k - a).normalized()
        b.add(sweep([k - d * .06 + V((0, 0, .03)), k + d * .01 + V((0, 0, .075))], [(.016, .016), (.001, .001)], n=5), PALE, A, mirror=True, shade=.54, angle=20, name="claw")
    # arms: the left claw a shield, the right one a pair of tongs
    a, e, h = (V(p) for p in CRAB_ARM)
    for s, big in ((1, 1.75), (-1, 1.0)):
        N = "Left" if s > 0 else "Right"
        X = lambda p: V((s * p[0], p[1], p[2]))  # noqa: E731,B023
        r = .040 + .012 * (big > 1)
        b.add(sweep([X(a), X(a.lerp(e, .5)), X(e)], [(r, r), (r * 1.15, r * 1.15), (r * .9, r * .9)], n=6), SKIN, N + "Arm1", shade=.46, angle=22, name="leg")
        b.add(sweep([X(e), X(e.lerp(h, .5)), X(h)], [(r * .95, r * .95), (r * 1.25, r * 1.25), (r * .8, r * .8)], n=6), DARK, N + "Arm2", shade=.46, angle=22, name="leg")
        o = X(h)

        def Q(*p):
            return o + V((s * p[0], p[1], p[2])) * big  # noqa: B023
        # the palm: a broad plate, held upright across the body
        palm = [(-.075, -.02, -.030), (.060, -.02, -.040), (-.105, -.055, .040), (.075, -.050, .030), (-.080, -.045, .115), (.050, -.040, .110), (-.085, -.095, .030), (.050, -.090, .025), (-.060, -.085, .100), (.030, -.080, .095), (-.010, .015, .02), (0, -.03, -.055)]
        b.add(hull([Q(*p) for p in palm]), SKIN, N + "Claw", shade=.50, angle=18, grad=("z", -.10, .12), name="plate")
        for x, z, q in ((-.045, .045, .021), (.010, .055, .023), (-.020, .090, .018), (.030, .020, .017), (-.045, .005, .016)):  # knobs
            b.add(ball(q * big, q * big * .7, q * big, 6, 4).move(*Q(x, -.092, z)), PALE if big > 1 else DARK, N + "Claw", shade=.50, angle=40, name="plate")
        # fixed finger and the one that moves
        b.add(sweep([Q(-.065, -.055, .085), Q(-.095, -.060, .150), Q(-.070, -.062, .215), Q(-.010, -.060, .250)], [(.036 * big, .034 * big), (.034 * big, .032 * big), (.025 * big, .024 * big), (.002, .002)], n=6), DARK, N + "Claw", shade=.50, angle=22, name="claw")
        b.add(sweep([Q(.030, -.050, .080), Q(.058, -.055, .145), Q(.050, -.058, .195), Q(.012, -.058, .232)], [(.030 * big, .028 * big), (.027 * big, .026 * big), (.019 * big, .018 * big), (.002, .002)], n=6), DARK, N + "Pinch", shade=.54, angle=22, name="claw")
        for x, z, w in ((-.055, .140, "Claw"), (-.052, .175, "Claw"), (.026, .130, "Pinch"), (.026, .165, "Pinch")):
            b.add(ball(.013 * big, .012 * big, .013 * big, 5, 3).move(*Q(x, -.058, z)), PALE, N + w, shade=.55, angle=30, name="fang")
        for i in (-1, 0, 1):  # the bond on the arm
            c = X(e.lerp(h, .5 + .16 * i)) + V((s * r * 1.15, 0, .0))
            b.add(sweep([c + V((0, .004, .034)), c + V((s * .010, 0, .004)), c + V((0, -.004, -.028))], [(.002, .002), (.012, .007), (.002, .002)], n=4, up=(s, 0, 0)), "cloth_teal", N + "Arm2", shade=.56, angle=30, name="glyph")
    # eyes on stalks, with heavy lids so that it looks like business
    for s in (1, -1):
        N = "Left" if s > 0 else "Right"
        q = [V((s * .055, -.225, .300)), V((s * .068, -.255, .365)), V((s * .074, -.270, .420))]
        b.add(sweep(q, [(.022, .022), (.017, .017), (.021, .021)], n=6), SKIN, N + "Eye", shade=.48, angle=30, name="head")
        b.add(ball(.040, .038, .040, 9, 6).move(s * .075, -.275, .445), "hair_white", N + "Eye", shade=.62, angle=50, name="eye")
        b.add(ball(.024, .012, .026, 8, 4).move(s * .070, -.309, .444), "e_gold", N + "Eye", shade=.45, angle=50, ao=0, occlude=False, name="eye")
        b.add(ball(.011, .007, .020, 6, 4).move(s * .068, -.320, .444), "black", N + "Eye", shade=.2, angle=50, ao=0, name="eye")
        b.add(hull([V((s * x, y, z)) for x, y, z in ((.030, -.322, .452), (.122, -.300, .482), (.028, -.300, .470), (.122, -.262, .500), (.075, -.240, .500), (.040, -.250, .488), (.075, -.300, .500))]), DARK, N + "Eye", shade=.46, angle=20, name="head")
        b.add(sweep([V((s * .035, -.262, .262)), V((s * .080, -.390, .330)), V((s * .150, -.500, .300))], [(.007, .007), (.005, .005), (.001, .001)], n=4), DARK, "Hips", shade=.5, angle=40, name="tail")
    block(b, [(.050, -.262, .225), (.040, -.285, .205), (0, -.27, .23), (0, -.295, .195), (.030, -.262, .188)], DARK, "Hips", shade=.34, name="mouth")
    # the castle: a spiral that winds up and back, whorl on whorl
    top = 3.15 * TAU
    P, R = [], []
    for i in range(37):
        t = i / 36
        q = t * top
        k = (1 - t) ** 1.25
        P.append(V((.150 * k * S(q), .085 + .24 * t + .150 * k * -C(q) * 1.0, .335 + .62 * (1 - k * .98) * .92 + .0)))
        R.append((max(.012, .190 * k ** .9), max(.012, .165 * k ** .9)))
    b.add(sweep(P, R, n=9, up=(0, 0, 1)), SHELL, "Shell", shade=.46, angle=20, grad=("z", -.10, .10), name="shell")
    for i in range(1, 33, 2):  # ribs and points on the outer side of each whorl
        c, r = P[i], R[i][0]
        k = (1 - i / 36) ** 1.25
        o = V((S(i / 36 * top), -C(i / 36 * top), .18)).normalized()
        b.add(sweep([c + o * r * .72, c + o * (r * 1.0 + .075 * k + .012)], [(.050 * k + .008, .042 * k + .008), (.001, .001)], n=5), BAND, "Shell", shade=.48, angle=20, name="shell")
    for i in range(0, 34, 3):
        c, r = P[i], R[i]
        t = (P[i + 1] - P[i]).normalized()
        ring = curlring(c, t, r[0] * 1.03, r[1] * 1.03)
        b.add(sweep(ring, .010 + .012 * (1 - i / 36), n=4, closed=True), BAND, "Shell", shade=.42, angle=30, name="shell")
    # the door frame the crab looks out of
    b.add(sweep([V((.250 * C(q), -.075 - .03 * S(q), .300 + .150 * S(q))) for q in (math.pi * i / 10 for i in range(11))], [(.030, .040)] * 11, n=6), BAND, "Shell", shade=.50, angle=24, name="shell")
    # what has settled on it: barnacles, coral, weed, a star
    for x, y, z, r, d in ((.235, .06, .42, .036, (1, -.2, .5)), (.250, .14, .37, .026, (1, .2, .2)), (-.250, .10, .40, .034, (-1, 0, .4)), (.12, .30, .56, .026, (.6, 1, .5)), (-.10, -.075, .56, .024, (-.4, -1, .6)), (-.21, .20, .50, .024, (-1, .6, .5))):
        d = V(d).normalized()
        o = V((x, y, z)) - d * .025
        b.add(sweep([o, o + d * r * 1.7, o + d * r * 1.7, o + d * r * .9], [(r * 1.15, r * 1.15), (r * .62, r * .62), (r * .40, r * .40), (r * .25, r * .25)], n=6), "stone_pale", "Shell", shade=.50, angle=30, name="shell")
    o = V((-.13, .13, .60))
    for d, L in (((-.5, 0, 1), .19), ((-.9, .2, .8), .15), ((-.1, .3, 1), .15), ((-.7, -.5, .8), .13)):
        d = V(d).normalized()
        b.add(sweep([o - d * .03, o + d * L * .6, o + d * L], [(.020, .020), (.016, .016), (.011, .011)], n=5), "petal_pink", "Shell", shade=.50, angle=34, name="tree")
        b.add(sweep([o + d * L * .55, o + d * L * .75 + V((.045, -.02, .02))], [(.013, .013), (.009, .009)], n=5), "petal_pink", "Shell", shade=.54, angle=34, name="tree")
    for x, y, L in ((.10, .26, .30), (.15, .23, .24), (.04, .30, .26)):
        o = V((x, y, .56))
        b.add(sweep([o, o + V((.05, .07, -L * .35)), o + V((.03, .09, -L * .7)), o + V((.06, .10, -L))], [(.022, .007), (.026, .007), (.020, .006), (.001, .001)], n=4, up=(0, 1, 0)), "leaf_dark", "Shell", shade=.50, angle=26, name="tree")
    return b


def curlring(c, t, rx, rz, n=10):
    u = V((0, 0, 1))
    u = (u - t * u.dot(t))
    u = u.normalized() if u.length > .05 else V((1, 0, 0))
    s = t.cross(u)
    return [c + s * rx * C(TAU * i / n) + u * rz * S(TAU * i / n) for i in range(n)]


# ------------------------------------------------------------------------------------------------ lantern moth

def wing_sheet(b, root, edge, cols, w, thick=.008, cuts=(.10, .52, .82, 1.0), shade=(.42, .48, .54)):
    """A wing of flat facets: rings of colour from the root to the scalloped edge."""
    root = V(root)
    E_ = [V(p) for p in edge]
    n = (E_[0] - root).cross(E_[-1] - root).normalized() * thick
    for j, (u0, u1) in enumerate(zip(cuts, cuts[1:])):
        for i in range(len(E_) - 1):
            a, c = E_[i], E_[i + 1]
            q = [root.lerp(a, u0), root.lerp(a, u1), root.lerp(c, u1), root.lerp(c, u0)]
            b.add(hull([p + n * (1.25 - u0) for p in q] + [p - n * (1.25 - u0) for p in q]), cols[j], w, mirror=True, shade=shade[j] + .03 * (i % 2), angle=14, name="wing")


def lantern_moth(true=False):
    """The one idea: a night-blue moth that carries a paper lantern for a body: the ribs are dark, the light behind them warm."""
    FUR_, DARK, WING, LIGHT, SPOT = "cloth_cream", "cloth_navy", "cloth_purple", "e_yellow", "e_gold"
    F = Flesh("lantern_moth")
    F.mass([(0, .02, 1.12, .100, .110), (0, -.07, 1.21, .135, .140), (0, -.16, 1.27, .120, .125)], ["Spine", "Chest", "Chest"], .04, 4)
    F.skin(320, cell=.0095)
    F.put({"": FUR_}, shade={"": .46}, angle=18, grad=("z", -.10, .10))
    b = F.b
    # the ruff: rings of tufts around the shoulders
    for y, z, r, L, m, c, off in ((-.150, 1.265, .100, .150, 11, FUR_, 0), (-.085, 1.215, .115, .170, 11, "cloth_orange", .3), (-.010, 1.140, .095, .150, 9, FUR_, .1)):
        for i in range(m):
            q = TAU * i / m + off
            o = V((C(q) * r * 1.12, y + S(q) * r * .62, z + S(q) * r * .90))
            d = V((C(q) * .75, .75, S(q) * .55 - .50)).normalized()
            n = V((C(q), .3, S(q))).normalized()
            tuft(F, o, n, d, L * 1.15, .100, .034, c, "Chest" if y < -.05 else "Spine", lift=.2)
    # the lantern: a glowing belly in a cage of six bows and two rings
    axis = [V((0, .055, 1.080)), V((0, .115, .985)), V((0, .165, .860)), V((0, .190, .735)), V((0, .190, .640))]
    rad = [.070, .128, .150, .112, .045]
    wt = along([axis[0], axis[2], axis[4]], ["Tail1", "Tail2"])
    b.add(sweep(axis, [(r * .93, r * .93) for r in rad], n=8), LIGHT, wt, shade=.42, angle=24, ao=0, occlude=False, name="glow")
    b.add(sweep(axis[1:4], [(r * .965, r * .965) for r in (.05, .132, .04)], n=8), "e_white", wt, shade=.62, angle=24, ao=0, occlude=False, name="glow")
    fine = curl(axis, 3)
    rf = np.interp(np.linspace(0, 1, len(fine)), np.linspace(0, 1, 5), rad)
    for i in range(6):
        q = TAU * (i + .5) / 6
        P = []
        for j, c in enumerate(fine):
            t = (fine[min(j + 1, len(fine) - 1)] - fine[max(0, j - 1)]).normalized()
            s = V((1, 0, 0))
            u = s.cross(t).normalized()
            P.append(c + (s * C(q) + u * S(q)) * rf[j] * 1.03)
        b.add(sweep(P, [(.012, .012)] * len(P), n=4), DARK, wt, shade=.46, angle=30, name="plate")
    for j in (0, 1, 2, 3, 4):
        t = (axis[min(j + 1, 4)] - axis[max(j - 1, 0)]).normalized()
        b.add(sweep(curlring(axis[j], t, rad[j] * 1.05, rad[j] * 1.05), .015 if j in (0, 4) else .011, n=4, closed=True), "gold" if j in (0, 2, 4) else DARK, wt, shade=.50, angle=30, name="plate")
    c = axis[-1]
    b.add(sweep([c, c - V((0, -.004, .05)), c - V((0, -.006, .105))], [(.030, .030), (.018, .018), (.001, .001)], n=6), "gold", "Tail2", shade=.50, angle=24, name="plate")
    for s in (1, -1):  # tassels
        o = c + V((s * .035, .0, -.005))
        b.add(sweep([o, o + V((s * .02, .01, -.07)), o + V((s * .025, .02, -.145))], [(.005, .005), (.012, .012), (.017, .017)], n=5), "cloth_crimson", "Tail2", shade=.46, angle=30, name="tail")
    # wings: the fore ones broad with a glowing eye, the hind ones with a long tail
    f0, h0 = V((.085, -.075, 1.290)), V((.090, .000, 1.215))
    fore = [(.36, -.33, 1.66), (.70, -.36, 1.82), (.98, -.26, 1.86), (.985, -.17, 1.70), (.925, -.13, 1.60), (.930, -.08, 1.48), (.82, -.04, 1.42), (.79, .00, 1.32), (.62, .02, 1.29), (.40, .02, 1.24)]
    hind = [(.45, .02, 1.22), (.62, .07, 1.15), (.655, .10, 1.03), (.575, .12, .97), (.585, .14, .86), (.500, .15, .82), (.505, .20, .62), (.420, .20, .50), (.375, .18, .70), (.31, .15, .85), (.20, .10, .97)]
    wing_sheet(b, f0, fore, (WING, DARK, "cloth_orange"), "LeftFore")
    wing_sheet(b, h0, hind, (WING, DARK, "cloth_orange"), "LeftRear")
    n = (V(fore[2]) - f0).cross(V(fore[-1]) - f0).normalized()
    n = n if n.y < 0 else -n
    for c, r, w in ((V((.640, -.160, 1.565)), .095, "LeftFore"), (V((.440, .090, 1.040)), .066, "LeftRear")):
        for k, col, d in ((1.0, FUR_, .013), (.72, DARK, .017), (.44, SPOT, .021)):
            g = []
            x = V((0, 0, 1)).cross(n).normalized()
            y = n.cross(x)
            for i in range(8):
                q = TAU * i / 8
                p = c + (x * C(q) * .9 + y * S(q)) * r * k
                g += [p + n * d, p - n * d]
            b.add(hull(g), col, w, mirror=True, shade=.50, angle=20, name="wing", **(dict(ao=0, occlude=False) if col == SPOT else {}))
    for i in (3, 5, 7):  # veins
        b.add(sweep([f0, f0.lerp(V(fore[i - 1]), .5), f0.lerp(V(fore[i - 1]), .93)], [(.016, .012), (.012, .012), (.004, .010)], n=4), FUR_, "LeftFore", mirror=True, shade=.44, angle=30, name="wing")
    b.add(sweep([f0 - V((.05, 0, .02))] + [V(p) for p in fore[:3]], [(.026, .022), (.022, .018), (.017, .014), (.004, .004)], n=5), FUR_, "LeftFore", mirror=True, shade=.52, angle=28, name="wing")
    for i, z in enumerate((1.30, 1.27, 1.24)):  # the bond, on the hind wing's root
        o = V((.27 + .045 * i, .035, 1.165))
        for e in (-1, 1):
            b.add(sweep([o + V((.01, e * .018 + .01, .035)), o + V((0, e * .022 + .02, -.005)), o + V((-.012, e * .018 + .03, -.045))], [(.002, .002), (.012, .006), (.002, .002)], n=4, up=(0, 1, 0)), "cloth_teal", "LeftRear", mirror=True, shade=.60, angle=30, name="glyph")
    # six little legs, tucked up
    for i, (y, z, d) in enumerate(((-.165, 1.19, (.35, -.55, -.75)), (-.105, 1.13, (.60, -.25, -.80)), (-.040, 1.07, (.65, .05, -.80)))):
        o, d = V((.055, y, z)), V(d).normalized()
        k = o + d * .13
        b.add(sweep([o, k, k + V((-.03, -.045, -.085)), k + V((-.015, -.085, -.105))], [(.017, .017), (.013, .013), (.010, .010), (.002, .002)], n=5), DARK, "LeftLegs", mirror=True, shade=.52, angle=26, name="leg")
    # the head: round, furry, two huge eyes and feathers for feelers
    H = Flesh("head", b)
    H.mass([(0, -.215, 1.315, .085, .085), (0, -.265, 1.325, .092, .085), (0, -.305, 1.310, .062, .055)], [{"Chest": .4, "Head": .6}, "Head", "Head"], .02, 4)
    H.skin(210, cell=.0070)
    H.put({"": FUR_}, shade={"": .52}, angle=18, grad=("z", -.08, .08))
    p, _ = H.hit((.30, -.46, 1.330), (-.76, .62, 0))
    n = V((.76, -.62, .10)).normalized()
    eye(b, p - n * .006, n, .092, .092, 10, SPOT, "black", round_=.42)
    for s in (1, -1):
        block(b, [(.018, -.345, 1.352), (.050, -.352, 1.372), (.100, -.290, 1.402), (.040, -.325, 1.385), (.080, -.275, 1.415), (.05, -.29, 1.37)], DARK, "Head", side=s, shade=.50)
        P = curl([(s * .040, -.290, 1.395), (s * .110, -.370, 1.490), (s * .220, -.410, 1.560), (s * .335, -.385, 1.560)], 4)
        m = len(P)
        N = "LeftFeel" if s > 0 else "RightFeel"
        b.add(sweep(P, [(.011 * (1 - .7 * i / m),) * 2 for i in range(m)], n=5), "gold", N, shade=.50, angle=30, name="horn")
        for i in range(2, m):
            t = (P[i] - P[i - 1]).normalized()
            L = .085 * S(math.pi * (.18 + .75 * i / m))
            for e in (1, -1):
                d = (t * .55 + V((0, -.2, e * .9))).normalized()
                b.add(sweep([P[i], P[i] + d * L], [(.010, .004), (.001, .001)], n=4, up=(0, 1, 0)), "gold", N, shade=.56, angle=24, name="horn")
    for x, L in ((0, .07), (.028, .055), (-.028, .055)):
        tuft(H, V((x, -.335, 1.300)), V((0, -1, 0)), (x * 3, -.25, -1), L, .034, .014, DARK, "Head", lift=.1)
    for d in ((0, .4, 1), (.5, .3, .8), (-.5, .3, .8)):
        tuft(H, V((d[0] * .07, -.255, 1.395)), V((0, 0, 1)), d, .085, .050, .018, FUR_, "Head", lift=.1)
    return b


# ------------------------------------------------------------------------------------------------ flock and swarm

STARS = [  # place in the great bird that the flock draws, size
    ((0, -.92, 1.52), 1.55), ((0, -.34, 1.40), 1.75), ((0, .24, 1.20), 1.6), ((.27, .74, 1.02), 1.35), ((-.27, .74, 1.08), 1.35),
    ((.58, -.40, 1.54), 1.5), ((-.58, -.36, 1.58), 1.5), ((1.02, -.20, 1.74), 1.45), ((-1.02, -.16, 1.78), 1.45), ((1.42, .14, 1.92), 1.3), ((-1.42, .18, 1.96), 1.3)]
BEES = [((0, .0, 1.28), 1.9), ((.42, -.32, 1.42), .95), ((-.46, -.22, 1.20), 1.0), ((.36, .36, 1.12), .95), ((-.34, .40, 1.46), .9), ((.04, -.58, 1.12), .9), ((.62, .06, 1.24), .85), ((-.10, .20, 1.72), .9), ((-.66, .14, 1.52), .85)]


def many(b, name, places, recolor):
    """One animal, built around the origin with bones B, L and R, set down at every place."""
    n = len(b.v)
    for i, (p, k) in reversed(list(enumerate(places))):
        f = lambda q, i=i: name + str(i) + {"B": "", "L": "L", "R": "R", "T": "T"}[q]  # noqa: E731
        M = Matrix.Translation(p) @ Matrix.Scale(k, 4)
        if i:
            stamp(b, 0, n, M, f, recolor.get(i))
        else:
            b.v[:n] = [M @ q for q in b.v[:n]]
            b.w[:n] = [{f(m): x for m, x in w.items()} for w in b.w[:n]]


def starling_cloud(true=False):
    """The one idea: from afar it is one great bird; look closer and it is eleven small ones with the same opinion."""
    SKIN, SHINE, STAR, BEAK = "hair_black", "cloth_purple", "cloth_cream", "cloth_orange"
    F = Flesh("starling_cloud")
    F.mass([(0, -.075, .012, .036, .036), (0, -.010, .000, .058, .056), (0, .070, -.004, .042, .040), (0, .125, .004, .018, .016)], "B", .02, 4)
    F.mass([(0, -.105, .030, .040, .040), (0, -.135, .030, .026, .024)], "B", .012, 3)
    F.skin(150, cell=.0060)
    F.zone("shine", lambda P: np.where(P[:, 1] < -.03, P[:, 2] - .030, P[:, 2] - .026))
    F.zone("chest", lambda P: -.012 - P[:, 2])
    F.put({"": SKIN, "shine": SHINE, "chest": "cloth_teal"}, shade={"": .56, "shine": .50, "chest": .34}, angle=18, grad=("z", -.08, .10))
    b = F.b
    b.add(sweep([(0, -.150, .030), (0, -.178, .025), (0, -.205, .016)], [(.014, .012), (.009, .008), (.001, .001)], n=5), BEAK, "B", shade=.52, angle=24, name="beak")
    b.add(hull([(x, y, z) for x, y, z in ((-.008, -.150, .016), (.008, -.150, .016), (0, -.190, .012), (0, -.150, .006))]), BEAK, "B", shade=.42, angle=24, name="beak")
    for s in (1, -1):
        b.add(ball(.006, .0105, .0105, 6, 4).move(s * .0345, -.120, .038), "e_white", "B", shade=.6, angle=50, ao=0, occlude=False, name="eye")
        b.add(ball(.004, .0055, .0060, 5, 3).move(s * .0395, -.123, .038), "black", "B", shade=.2, angle=50, ao=0, name="eye")
        W = "L" if s > 0 else "R"
        # the wing: arm and hand run forward to the wrist, then the long feathers sweep back to a point; two rows of coverts lie over them
        r = V((s * .040, -.030, .024))
        E = lambda *q: r + V((s * q[0], q[1], q[2]))  # noqa: E731,B023
        for q, col, sh in ((((0, -.034), (.090, -.060), (.150, -.066), (.150, .010), (.090, .032), (0, .046)), SHINE, .50), (((.140, -.066), (.200, -.052), (.255, -.016), (.235, .012), (.140, .012)), SKIN, .60)):
            b.add(hull([E(x, y, z) for x, y in q for z in (-.005, .007)]), col, W, shade=sh, angle=16, name="wing")
        feather = lambda o, d, L, w, col, sh, dz: b.add(hull([E(o[0] + e * w * k, o[1] + d[1] * L * u, dz + z) + V((s * d[0] * L * u, 0, 0)) for u, k in ((0, .8), (.55, 1.0), (.85, .6)) for e in (-1, 1) for z in (-.002, .002)] + [E(o[0], o[1] + d[1] * L, dz) + V((s * d[0] * L, 0, 0))]), col, W, shade=sh, angle=16, name="wing")  # noqa: E731,B023
        for i, (x, y, a, L) in enumerate(((.012, .020, 4, .085), (.045, .016, 8, .092), (.078, .012, 13, .098), (.110, .004, 20, .106), (.142, -.004, 29, .118), (.172, -.012, 40, .134), (.200, -.020, 51, .146), (.226, -.026, 61, .150))):
            d = (S(math.radians(a)), C(math.radians(a)))
            feather((x, y), d, L, .019, SKIN if i % 2 else "slate", .40 if i % 2 else .34, -.002)
        for i, (x, y, a, L) in enumerate(((.020, .004, 4, .052), (.055, .000, 8, .056), (.090, -.006, 14, .060), (.124, -.014, 24, .062), (.158, -.022, 36, .064), (.190, -.026, 48, .060))):
            feather((x, y), (S(math.radians(a)), C(math.radians(a))), L, .019, "cloth_teal" if i % 2 else SHINE, .34 if i % 2 else .42, .009)
        for x, y, z in ((.032, -.045, .034), (.044, -.010, .030), (.036, .030, .030), (.020, .055, .034)):  # the stars that give them their name
            p, n = F.hit((s * x * 4, y, z + x * 2), (-s * 2, 0, -1))
            b.add(ball(.0062, .0072, .0034, 5, 3).move(*(p + n * .001)), STAR, "B", shade=.6, angle=50, name="mark")
    for x in (-.022, 0, .022):
        b.add(hull([V((x + dx, y, z)) for dx, y, z in ((-.013, .10, .008), (.013, .10, .008), (-.013, .10, 0), (.013, .10, 0), (-.012 + x * .9, .205, .012), (.012 + x * .9, .205, .012), (x * .9, .195, .004))]), SKIN, "B", shade=.52, angle=20, name="wing")
        b.add(sweep([(x * 1.2, .03, -.030), (x * 1.3, .055, -.052)], [(.005, .005), (.002, .002)], n=4), BEAK, "B", shade=.44, angle=24, name="claw") if x else None
    many(b, "Bird", STARS, {i: {SHINE: "cloth_navy"} for i in (3, 4, 7, 8)} | {i: {SHINE: "cloth_teal", "cloth_teal": "cloth_purple"} for i in (5, 6, 0)})
    return b


def nettle_bees(true=False):
    """The one idea: their wings are nettle leaves and their stings glow; a queen with a crown of thorns in the middle, her guard around her."""
    GOLD, DARK, LEAF, FLUFF, STING = "gold", "hair_black", "leaf", "cloth_cream", "e_toxic"
    F = Solid("nettle_bees")
    b = F.b
    # the belly in bands
    ax = [V((0, .020, .000)), V((0, .062, -.006)), V((0, .104, -.018)), V((0, .142, -.036)), V((0, .170, -.056))]
    R = [.046, .062, .060, .044, .020]
    for i in range(4):
        a, c = ax[i], ax[i + 1]
        b.add(sweep([a.lerp(c, -.05), a.lerp(c, .5), a.lerp(c, 1.05)], [(R[i], R[i]), ((R[i] + R[i + 1]) / 2 * 1.10, (R[i] + R[i + 1]) / 2 * 1.10), (R[i + 1], R[i + 1])], n=8), GOLD if i % 2 == 0 else DARK, "T", shade=.46, angle=24, grad=("z", -.08, .08), name="plate")
    b.add(sweep([ax[4], ax[4] + V((0, .030, -.030)), ax[4] + V((0, .050, -.072))], [(.013, .013), (.009, .009), (.0008, .0008)], n=5), STING, "T", shade=.50, angle=24, ao=0, occlude=False, name="glow")
    # breast with fluff
    b.add(ball(.056, .052, .054, 9, 6).move(0, -.020, .004), FLUFF, "B", shade=.44, angle=30, name="skin")
    for i in range(9):
        q = TAU * i / 9
        for y, L, col in ((-.045, .050, FLUFF), (.000, .046, LEAF)):
            o = V((.044 * C(q), y, .004 + .044 * S(q)))
            d = V((C(q) * .8, .9, S(q) * .8)).normalized()
            x = V((-S(q), 0, C(q))) * .020
            b.add(hull([o + x, o - x, o + d * L, o + V((C(q), .2, S(q))) * .014]), col, "B", shade=.50 if col == FLUFF else .36, angle=20, name="tuft")
    # head: a dark wedge with big glowing eyes that look angry, and jaws
    b.add(hull([(x * s, y, z) for s in (1, -1) for x, y, z in ((.034, -.070, .020), (.044, -.085, .000), (.026, -.080, -.036), (.030, -.112, .016), (.022, -.120, -.018), (.012, -.112, -.040), (.018, -.078, .034), (.010, -.124, .006))]), DARK, "B", shade=.52, angle=20, name="head")
    for s in (1, -1):
        b.add(hull([V((s * x, y, z)) for x, y, z in ((.022, -.124, .008), (.026, -.124, -.014), (.044, -.104, .022), (.050, -.088, .006), (.042, -.100, -.018), (.034, -.118, .004))]), STING, "B", shade=.42, angle=30, ao=0, occlude=False, name="eye")
        b.add(hull([V((s * x, y, z)) for x, y, z in ((.012, -.130, .006), (.014, -.122, .020), (.050, -.100, .036), (.050, -.088, .024), (.044, -.108, .024), (.03, -.10, .03))]), GOLD, "B", shade=.50, angle=20, name="head")
        b.add(sweep([V((s * .014, -.112, -.036)), V((s * .020, -.132, -.046)), V((s * .006, -.146, -.050))], [(.007, .007), (.006, .006), (.0008, .0008)], n=5), GOLD, "B", shade=.44, angle=24, name="fang")
        b.add(sweep([V((s * .014, -.098, .032)), V((s * .028, -.122, .064)), V((s * .044, -.158, .066))], [(.005, .005), (.0042, .0042), (.006, .006)], n=4), DARK, "B", shade=.54, angle=30, name="horn")
        # leaves for wings: a toothed edge and a pale rib
        W = "L" if s > 0 else "R"
        for root, d, side, L, wd, col, sh in ((V((s * .024, -.030, .050)), V((s * .90, .22, .42)), V((-s * .18, 1, .02)), .235, .058, LEAF, .52), (V((s * .026, .000, .046)), V((s * .74, .66, .24)), V((-s * .60, .8, 0)), .160, .044, "leaf_dark", .50)):
            d, side = d.normalized(), side.normalized()
            n = d.cross(side).normalized() * .0035
            m = 5
            prev = None
            for i in range(m + 1):
                u = i / m
                k = wd * (S(math.pi * (.12 + .80 * u)) ** .8)
                now = (root + d * L * u, k)
                if prev:
                    (p, k0), (q, k1) = prev, now
                    for e in (1, -1):
                        o = [p, p + side * e * k0 * .80, q + side * e * k1 * 1.12 + d * .006, q + side * e * k1 * .80, q]
                        b.add(hull([v + n + V((0, 0, .010)) * (abs((v - root).dot(side)) / wd) for v in o] + [v - n + V((0, 0, .010)) * (abs((v - root).dot(side)) / wd) for v in o]), col, W, shade=sh + (.05 if (i + (e > 0)) % 2 else 0), angle=14, name="wing")
                prev = now
            b.add(sweep([root, root + d * L * .55 + n, root + d * L * 1.10], [(.008, .007), (.006, .006), (.001, .001)], n=4), FLUFF, W, shade=.46, angle=30, name="wing")
        for y, dy in ((-.045, -.03), (-.015, .0), (.012, .035)):
            o = V((s * .028, y, -.034))
            b.add(sweep([o, o + V((s * .030, dy, -.026)), o + V((s * .026, dy * 1.8 + .010, -.062))], [(.007, .007), (.0065, .0065), (.0015, .0015)], n=4), DARK, "B", shade=.54, angle=26, name="leg")
    base = len(b.v)
    many(b, "Bee", BEES, {i: {GOLD: "cloth_orange"} for i in (2, 4, 6, 8)})
    # the queen's crown of thorns and her collar, with the bond on her back
    (p, k) = BEES[0]
    M = Matrix.Translation(p) @ Matrix.Scale(k, 4)
    for i in range(7):
        q = TAU * i / 7
        o = V((.030 * C(q), -.090 + .024 * S(q), .032))
        d = V((C(q) * .45, S(q) * .45, 1)).normalized()
        b.add(sweep([M @ (o - d * .008), M @ (o + d * (.046 if i % 2 else .034))], [(.0085 * k, .0085 * k), (.001, .001)], n=5), "gold", "Bee0", shade=.60, angle=22, name="horn")
    for s in (1, -1):
        for i in (0, 1, 2):
            c = [M @ V((s * (.066 * C(a)), .062 + .020 * (i - 1), -.004 + .066 * S(a))) for a in (.05, .45, .85)]
            b.add(sweep(c, [(.002, .002), (.009, .006), (.002, .002)], n=4), "cloth_teal", "Bee0T", shade=.6, angle=30, name="glyph")
    assert base
    return b


# ------------------------------------------------------------------------------------------------ stone worm

WORM = dict(L=.46, back=7, front=4, r=.42)  # length of a piece, how many behind and in front of the middle, thickness
WORM_FRONT = (12, 44, 58, 22)  # degrees each piece of the neck climbs
WORM_BACK = (-16, -10, 6, 14, 8, -4, -8)  # and how the tail falls behind the middle (minus = down)


def worm_line(front=WORM_FRONT, back=WORM_BACK):
    f, k = [V((0, 0, 0))], [V((0, 0, 0))]
    for a in front:
        a = math.radians(a)
        f.append(f[-1] + V((0, -C(a), S(a))) * WORM["L"])
    for a in back:
        a = math.radians(a)
        k.append(k[-1] + V((0, C(a), S(a))) * WORM["L"])
    return f, k


def worm_size(i):
    """Thickness of the tail after i pieces."""
    return WORM["r"] * float(np.interp(i, [0, 2, 4, 6, 7], [1.0, .92, .72, .44, .24]))


def stone_worm(true=False):
    """The one idea: a hill road that got up: slabs of rock lie over each other like shingles, crystals grow between them, and in front is a mouth like a furnace."""
    STONE, DARK, WARM, GLOW, GEM = "rock", "stone_dark", "stone_warm", "e_ember", "e_cyan"
    F = Solid("stone_worm")
    b = F.b
    f, k = worm_line()
    up = .30 - min(p.z - worm_size(i) * .86 for i, p in enumerate(k)) - .30
    f, k = [p + V((0, 0, up)) for p in f], [p + V((0, 0, up)) for p in k]
    fn, bn = ["Neck%d" % (i + 1) for i in range(4)], ["Tail%d" % (i + 1) for i in range(7)]
    line = k[::-1] + f[1:]
    names = bn[::-1] + fn
    w = along(line, names, .40)
    size = [worm_size(7 - i) for i in range(8)] + [WORM["r"] * q for q in (1.02, 1.0, .96, .98)]
    # the dark flesh between the slabs
    fine = curl(line, 4)
    rf = np.interp(np.linspace(0, 1, len(fine)), np.linspace(0, 1, len(size)), size)
    b.add(sweep(fine, [(r * .84, r * .80) for r in rf], n=10), "bark_dark", w, shade=.40, angle=30, name="skin")
    # slabs: every ring five plates on back and flanks, two on the belly
    import random
    rnd = random.Random(4)
    m = len(line)
    step = .235
    total = (m - 1) * WORM["L"]
    s_ = .10
    j = 0
    while s_ < total - .10:
        u = s_ / total * (len(fine) - 1)
        i = min(len(fine) - 2, int(u))
        p = fine[i].lerp(fine[i + 1], u - i)
        t = (fine[i + 1] - fine[i]).normalized()  # towards the head
        r = float(np.interp(u, range(len(fine)), rf))
        side, top = V((1, 0, 0)), V((0, -t.z, t.y))
        top = top if top.z > 0 or t.z > .8 and top.y > 0 else -top
        L = step * (1.10 + .25 * (r / WORM["r"]))
        for a, wd, h in ((0, 34, 1.16), (62, 33, 1.08), (-62, 33, 1.08), (118, 30, 1.00), (-118, 30, 1.00), (164, 24, .95), (-164, 24, .95)):
            q = []
            e = rnd.uniform(-.03, .03)
            for x, lift, back in ((-1, .97, 0), (-.5, 1.0, 0), (.5, 1.0, 0), (1, .97, 0), (-.92, 1.10, 1), (0, 1.16, 1.18), (.92, 1.10, 1)):
                g = math.radians(a + x * wd)
                d = side * S(g) + top * C(g)
                c = p - t * (back * L * (1 + e) - L * .35)
                q += [c + d * r * (lift * h - (.10 if back else .12)), c + d * r * (.80 if back else .74)]
            col = (STONE, DARK, STONE, WARM)[(j + (a != 0) + (abs(a) > 100)) % 4] if abs(a) < 130 else WARM
            b.add(hull(q), col, dict(w(p - t * L * .3)), shade=.46 + rnd.uniform(-.04, .05), angle=14, grad=("z", -.10, .12), name="rock")
        one = w(p)  # crystals and grass sit on one piece, or they swell when the worm bends
        one = {max(one, key=one.get): 1}
        if j % 2 == 0 and r > .16:  # crystals and grass along the back
            o = p + top * r * 1.02 - t * .05
            for n_, (x, z, q) in enumerate(((0, .30, .062), (.10, .20, .046), (-.09, .22, .048), (.03, .16, .040))):
                d = (top + side * x * 4 - t * (.35 + .1 * n_)).normalized()
                c = o + side * x * r - t * .05 * (n_ % 2)
                y = r / WORM["r"]
                b.add(sweep([c - d * .06, c + d * z * .70 * y, c + d * z * y], [(q * y, q * y), (q * .88 * y, q * .88 * y), (.002, .002)], n=5), GEM if n_ < 3 else "e_white", one, shade=.40 + .05 * n_, angle=14, ao=.2, occlude=False, name="glow")
        elif r > .16:
            g = p + top * r * 1.10 - t * .04
            for n_ in range(5):
                x = rnd.uniform(-.5, .5)
                d = (top + side * x - t * rnd.uniform(.2, .8)).normalized()
                c = g + side * x * r * .7
                b.add(sweep([c - d * .05, c + d * .09, c + d * .17 - t * .03], [(.030, .010), (.022, .009), (.001, .001)], n=4, up=tuple(t)), "moss" if n_ % 2 else "grass", one, shade=.48, angle=20, name="tree")
        s_ += step
        j += 1
    # the bond on both flanks of the middle
    for i in (0, 1, 2):
        y0 = k[0].y + .02 + .13 * i
        for s in (1, -1):
            q = []
            for z in (.18, .02, -.14):
                p, n = F.hit((s * 2, y0 - z * .3, k[0].z + z), (-s, 0, 0))
                q.append(p + n * .012)
            b.add(sweep(q, [(.004, .004), (.034, .014), (.004, .004)], n=4, up=(s, 0, 0)), "cloth_teal", w, shade=.56, angle=30, name="glyph")
    worm_head(b, f[-1] - (f[-1] - f[-2]).normalized() * .10, f[-1] - f[-2], STONE, DARK, WARM, GLOW)
    # the end: a drill of rock
    p, d = k[-1], (k[-1] - k[-2]).normalized()
    b.add(sweep([p - d * .10, p + d * .10, p + d * .36], [(.15, .14), (.115, .11), (.004, .004)], n=7), DARK, "Tail7", shade=.48, angle=20, name="rock")
    return b


def worm_head(b, at, d, STONE, DARK, WARM, GLOW):
    """Four stone jaws around a furnace; amber eyes under the brow of the upper one."""
    d = d.normalized()
    x = V((1, 0, 0))
    y = x.cross(d)
    y = y if y.z > 0 else -y
    P = lambda a, r, z: at + d * z + (x * S(math.radians(a)) + y * C(math.radians(a))) * r  # noqa: E731
    ring = lambda r, z, n=12: [P(360 * i / n, r, z) for i in range(n)]  # noqa: E731
    # throat: dark ring, ember bowl
    b.add(sweep([at - d * .10, at + d * .14, at + d * .20], [(.40, .39), (.43, .42), (.37, .36)], n=12), DARK, "Head", shade=.42, angle=24, name="rock")
    b.add(hull(ring(.30, .205) + ring(.14, .215)), GLOW, "Head", shade=.40, angle=30, ao=0, occlude=False, name="glow")
    b.add(hull(ring(.17, .218) + ring(.08, .225)), "e_yellow", "Head", shade=.55, angle=30, ao=0, occlude=False, name="glow")
    for i in range(12):  # two rings of teeth
        o = P(30 * i, .345, .18)
        b.add(sweep([o, o + d * .09 - (o - at - d * .18) * .10, P(30 * i, .235, .33)], [(.040, .040), (.032, .032), (.001, .001)], n=5), "bone", "Head", shade=.52, angle=22, name="fang")
        o = P(30 * i + 15, .235, .20)
        b.add(sweep([o, P(30 * i + 15, .165, .285)], [(.028, .028), (.001, .001)], n=5), "bone", "Head", shade=.46, angle=22, name="fang")
    for a, w, col in ((0, "JawU", STONE), (90, "LeftJaw", WARM), (180, "JawD", STONE), (-90, "RightJaw", WARM)):
        k = 1.14 if a == 0 else 1.0
        g = [P(a - 42, .43, .02), P(a, .47 * k, -.04), P(a + 42, .43, .02), P(a - 40, .46, .24), P(a, .54 * k, .22), P(a + 40, .46, .24), P(a - 24, .43, .48), P(a, .49 * k, .52), P(a + 24, .43, .48), P(a, .345, .70 * k),
             P(a - 36, .37, .10), P(a + 36, .37, .10), P(a - 30, .37, .30), P(a + 30, .37, .30), P(a, .37, .52)]
        b.add(hull(g), col, w, shade=.48, angle=14, grad=("z", -.08, .10), name="rock")
        b.add(hull([P(a - 22, .50 * k, .02), P(a + 22, .50 * k, .02), P(a - 20, .54 * k, .28), P(a + 20, .54 * k, .28), P(a, .60 * k, .20), P(a, .52 * k, .46), P(a, .54 * k, -.03)]), DARK, w, shade=.50, angle=14, name="rock")
        for e, z, L in ((-20, .47, .15), (20, .47, .15), (0, .62, .20), (-29, .33, .11), (29, .33, .11)):
            o = P(a + e, .40, z)
            b.add(sweep([o, P(a + e, .40 - L * .45, z + L * .40), P(a + e, .40 - L * 1.25, z + L * .35)], [(.045, .045), (.034, .034), (.001, .001)], n=5), "bone", w, shade=.56, angle=22, name="fang")
    for s in (1, -1):  # eyes: deep in the upper jaw
        for a, z, r in ((34, .30, .062), (43, .18, .042)):
            o = P(s * a, .50, z)
            n = (P(s * a, 1, z) - P(s * a, 0, z)).normalized()
            b.add(ball(r, r, r * .8, 8, 5).move(*(o - n * .010)), "black", "JawU", shade=.22, angle=40, ao=0, name="eye")
            b.add(ball(r * .76, r * .76, r * .66, 8, 5).move(*(o + n * r * .30)), "e_gold", "JawU", shade=.46, angle=50, ao=0, occlude=False, name="eye")
            b.add(ball(r * .30, r * .30, r * .50, 6, 4).move(*(o + n * r * .82)), "black", "JawU", shade=.2, angle=50, ao=0, name="eye")
        q = [P(s * a, r, z) for a, r, z in ((14, .55, .46), (30, .58, .44), (50, .53, .22), (18, .62, .30), (34, .62, .20), (46, .54, .08), (22, .58, .06))]
        b.add(hull(q), DARK, "JawU", shade=.44, angle=14, name="rock") if False else None
        b.add(sweep([P(s * 12, .56, .44), P(s * 24, .585, .36), P(s * 38, .575, .18), P(s * 48, .52, .05)], [(.030, .045), (.050, .055), (.045, .050), (.010, .010)], n=6), DARK, "JawU", shade=.42, angle=18, name="rock")
