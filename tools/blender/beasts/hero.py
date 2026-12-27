"""The style target of all beasts, one animal: the Ember Drake. Same language as the heroes: chunky, hard facets, layered plates with a bright edge, glow."""
from flesh import Flesh, V, np, math, kit
from kit import sweep, hull, ball, lerp

S, C, TAU = math.sin, math.cos, math.tau


def mir(p):
    return V((-p[0], p[1], p[2]))


def block(b, pts, color, w, both=True, **k):
    """A hard-edged solid around points; both: points are given for the left half and mirrored into one solid."""
    pts = [V(p) for p in pts]
    if both:
        pts += [mir(p) for p in pts if abs(p[0]) > 1e-5]
    k.setdefault("angle", 14)
    k.setdefault("shade", .45)
    b.add(hull(pts), color, w, **k)


def scale(b, p, n, d, L, W, T, color, w, edge=None, shade=.45, lift=.25, name="plate"):
    """One keeled plate lying on the skin at p, pointing along d; edge = colour of the rim that shows around it."""
    p, n = V(p), V(n).normalized()
    d = (V(d) - n * V(d).dot(n)).normalized()
    d = (d + n * lift).normalized()
    n = (n - d * n.dot(d)).normalized()
    x = n.cross(d)

    def body(k, t, dn):
        o = p + n * dn
        return hull([o - d * L * .10 + x * W * .34 * k, o - d * L * .10 - x * W * .34 * k, o + d * L * .42 + x * W * .5 * k, o + d * L * .42 - x * W * .5 * k, o + d * L * (.5 + .5 * k), o - d * L * .05 + n * t, o + d * L * .46 + n * t * 1.15,
                     o - n * T * .5, o + d * L * .4 - n * T * .3])
    if edge:
        b.add(body(1.0, T * .55, 0), edge, w, shade=shade + .06, angle=14, name=name)
        b.add(body(.76, T * .75, T * .34), color, w, shade=shade, angle=14, name=name)
    else:
        b.add(body(1.0, T, 0), color, w, shade=shade, angle=14, name=name)


def band(F, c, axis, a0, a1, width, lift, color, n=7, thick=.02, front=None, shade=.45, bone=None, name="band", rows=1):
    """A strip that lies around the body at c (a scute, a strap): angles from the top (0) over the left side (90) to the belly (180)."""
    c, ax = V(c), V(axis).normalized()
    x = V((1, 0, 0))
    up = ax.cross(x).normalized()
    if up.z < 0:
        up = -up

    def fn(u, v):
        a = math.radians(lerp(a0, a1, u))
        d = up * C(a) + x * S(a)
        q = c + ax * (v - .5) * width
        p, nn = F.hit(q + d * .8, -d)
        return p + d * (lift[0] + (lift[1] - lift[0]) * v if isinstance(lift, tuple) else lift)
    mid = fn(.5, .5)
    F.b.add(kit.patch(fn, n, rows, thick, 0, away=tuple(c)), color, bone or F.weight, shade=shade, angle=22, name=name) if mid else None


def claw(b, x, y, z, k, color, bone, mirror=True, out=0.0):
    b.add(sweep([(x, y + .02 * k, z), (x + out * .3, y - .035 * k, z + .020 * k), (x + out, y - .090 * k, -.0 + .004)], [(.024 * k, .030 * k), (.021 * k, .026 * k), (.002, .002)], n=5, up=(1, 0, 0)), color, bone, mirror=mirror, shade=.56, angle=16, name="claw")


def ember_drake(true=False):
    F = Flesh("ember_drake")
    # ---- body: heavy in front, a thick neck, short strong legs
    F.mass([(0, 1.36, .62, .020, .022), (0, 1.18, .50, .045, .050), (0, .95, .43, .072, .080), (0, .70, .49, .110, .120), (0, .46, .62, .170, .185), (0, .24, .68, .185, .200), (0, .0, .70, .205, .225), (0, -.24, .74, .245, .275), (0, -.42, .82, .205, .230)],
           ["Tail2", "Tail2", {"Tail1": .4, "Tail2": .6}, "Tail1", "Hips", {"Hips": .5, "Spine": .5}, {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .08, 5)
    F.mass([(0, -.36, .86, .200, .220), (0, -.52, 1.00, .160, .175), (0, -.62, 1.13, .135, .150), (0, -.68, 1.22, .120, .130)], ["Chest", "Neck", {"Neck": .8, "Head": .2}, {"Neck": .3, "Head": .7}], .08, 4)
    F.mass([(.14, -.26, .84, .10, .16), (.215, -.30, .66, .105, .145), (.225, -.24, .50, .075, .095)], [{"Chest": .5, "LeftUpperArm": .5}, "LeftUpperArm", {"LeftUpperArm": .5, "LeftLowerArm": .5}], .07)
    F.mass([(.225, -.23, .49, .072, .090), (.230, -.27, .32, .080, .088), (.230, -.29, .17, .070, .074)], ["LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .4, "LeftHand": .6}], .04)
    F.mass([(.230, -.29, .15, .076, .080), (.232, -.33, .070, .098, .074)], "LeftHand", .04)
    F.mass([(.12, .42, .66, .10, .17), (.195, .34, .52, .105, .165), (.205, .27, .40, .070, .095)], [{"Hips": .6, "LeftUpperLeg": .4}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .07)
    F.mass([(.205, .28, .40, .068, .090), (.210, .40, .28, .062, .070), (.210, .46, .20, .056, .062)], ["LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .04)
    F.mass([(.210, .46, .20, .058, .062), (.212, .42, .10, .062, .062), (.214, .36, .066, .092, .068)], "LeftFoot", .04)
    toes = [(x, y0, B) for x, y0, B in ((-.066, -.40, "LeftHand"), (0, -.425, "LeftHand"), (.066, -.40, "LeftHand"), (-.060, .29, "LeftFoot"), (0, .265, "LeftFoot"), (.060, .29, "LeftFoot"))]
    for x, y0, B in toes:
        X = (.232 if "Hand" in B else .214) + x
        F.mass([(X, y0 + .05, .062, .036, .052), (X + x * .12, y0 - .015, .040, .036, .040)], B, .012)
    F.skin(1500)
    F.zone("belly", lambda P: np.where(P[:, 1] < .62, .105 - np.abs(P[:, 0]) - 3 * np.maximum(0, P[:, 2] - np.interp(P[:, 1], [-.75, -.62, -.45, -.3, .1, .6], [1.10, 1.02, .78, .60, .56, .50])), -1))
    F.zone("sock", lambda P: np.where((np.abs(P[:, 0]) > .11) & (P[:, 1] < .6), .215 - P[:, 2] + .035 * np.sin(P[:, 1] * 60 + P[:, 0] * 40), -1))
    F.put({"": "cloth_crimson", "belly": "cloth_yellow", "sock": "coal"}, shade={"": .40, "belly": .30, "sock": .40}, angle=13, grad=("z", -.14, .08))
    b = F.b
    red, dark, gold, hot = "cloth_crimson", "coal", "gold", "e_fire"

    # ---- throat and belly: broad scutes that overlap, light from below shows between them
    path = [(0, -.70, 1.16), (0, -.60, 1.08), (0, -.50, .98), (0, -.40, .88), (0, -.33, .80)]
    for i, (p, q) in enumerate(zip(path, path[1:])):
        ax = V(p) - V(q)
        w = (30, 34, 38, 34)[i]
        band(F, V(p).lerp(V(q), .5), ax, 180 - w, 180 + w, ax.length * 1.18, (.030, .008), "cloth_yellow" if not true else hot, n=6, thick=.022, shade=.42 + .02 * (i % 2), name="scute")

    # ---- plates: neck, shoulders, back, haunches
    for r, (y, z, n, k) in enumerate(((-.66, 1.25, 5, .80), (-.59, 1.12, 7, .92), (-.49, 1.00, 7, 1.05), (-.37, .90, 7, 1.18))):
        for i in range(n):
            a = math.radians(lerp(-100, 100, i / (n - 1)))
            d = V((S(a), .45 * C(a), .85 * C(a))).normalized()
            p, nn = F.hit(V((0, y, z)) + d * .6, -d)
            scale(b, p, nn, (0, .72, -.70), .185 * k, .165 * k, .040 * k, red if r % 2 == 0 else "cloth_red", F.weight(p), gold if r == 3 else dark, .44 + .03 * (i % 2), .20)
    for y, n, k in ((-.13, 4, 1.05), (.03, 6, 1.0), (.19, 4, .95), (.35, 4, .85), (.52, 4, .72), (.68, 2, .62), (.83, 2, .52)):  # over the back and down the tail
        for i in range(n):
            a = math.radians(lerp(-66, 66, i / (n - 1)) if n < 6 else (-78, -46, -20, 20, 46, 78)[i])
            d = V((S(a), 0, C(a)))
            p, nn = F.hit(V((0, y, .68 if y < .5 else .5)) + d * .7, -d)
            scale(b, p, nn, (0, 1, -.25), .20 * k, .175 * k, .038 * k, "cloth_red" if i % 2 else red, F.weight(p), dark, .44, .16)
    for s in (1, -1):
        L = "Left" if s > 0 else "Right"
        for j, (z, y, k) in enumerate(((.60, -.31, .95), (.72, -.29, 1.15), (.84, -.25, 1.30))):  # three heavy shoulder plates
            p, nn = F.hit((s * .9, y, z), (-s, 0, -.05))
            scale(b, p, nn, (0, .22, -1), .215 * k, .235 * k, .055, red, {L + "UpperArm": .7, "Chest": .3}, gold, .45, .16)
        for j, (z, y, k) in enumerate(((.47, .32, .9), (.60, .38, 1.12))):
            p, nn = F.hit((s * .9, y, z), (-s, 0, -.05))
            scale(b, p, nn, (0, .35, -1), .20 * k, .22 * k, .050, red, {L + "UpperLeg": .7, "Hips": .3}, gold, .45, .16)
        for y, z, B in ((-.27, .33, "LowerArm"), (.36, .37, "LowerLeg")):  # greaves
            p, nn = F.hit((s * .9, y - .02, z), (-s, .25, 0))
            scale(b, p, nn, (0, -.05, -1), .20, .155, .035, dark, L + B, gold, .45, .05)
    # ---- a ridge of blades from the neck to the tail: dark at the foot, burning at the tip
    pts = [(-.63, 1.02), (-.52, .92), (-.40, 1.0), (-.26, 1.0), (-.10, 1.05), (.07, 1.0), (.24, 1.0), (.41, .95), (.57, .80), (.72, .70), (.87, .60), (1.01, .50), (1.14, .42)]
    for i, (y, k) in enumerate(pts):
        p, nn = F.hit((0, y + (.35 if y < -.35 else 0), 2.0 if y > -.35 else 1.75), (0, -.45 if y < -.35 else 0, -1))
        d = (nn + V((0, .75, .0))).normalized()
        L, w = .25 * k, F.weight(p)
        t = d.cross(V((1, 0, 0))).normalized()
        base = p - nn * .02
        b.add(hull([base + t * .085 * k, base - t * .085 * k, base + V((.034 * k, 0, 0)), base - V((.034 * k, 0, 0)), base + d * L * .62 + t * .030 * k, base + d * L * .62 - t * .030 * k]), dark, w, shade=.5, angle=12, name="crest")
        b.add(hull([base + d * L * .55 + t * .036 * k, base + d * L * .55 - t * .036 * k, base + d * L * .55 + V((.016 * k, 0, 0)), base + d * L * .55 - V((.016 * k, 0, 0)), base + d * L * 1.05 + V((0, .03 * k, 0))]), hot, w, shade=.45, angle=12, name="crest")
    for a in (0, 72, 144, 216, 288):  # a burning mace at the end of the tail
        d = V((S(math.radians(a)) * .75, .55, C(math.radians(a)) * .75 + .25)).normalized()
        q = V((0, 1.33, .60))
        b.add(sweep([q, q + d * .09, q + d * .24], [(.030, .030), (.042, .042), (.001, .001)], n=4), hot, "Tail2", shade=.45, angle=12, name="crest")
    b.add(hull([(0, 1.22, .53), (.055, 1.30, .59), (-.055, 1.30, .59), (0, 1.32, .52), (0, 1.27, .65), (0, 1.40, .64)]), dark, "Tail2", shade=.5, angle=12, name="crest")

    # ---- head: big planes, heavy brow, underbite
    o = V((0, -.70, 1.27))
    H = lambda x, y, z: (x, o.y + y, o.z + z)  # noqa: E731
    block(b, [H(.120, .10, .02), H(.105, .13, .10), H(.0, .13, .13), H(.165, -.05, .00), H(.150, -.06, .105), H(.0, -.02, .165), H(.120, -.20, .10), H(.130, -.20, -.02), H(.0, -.20, .13), H(.120, .08, -.07), H(.140, -.10, -.07)], red, "Head", shade=.46)
    block(b, [H(.118, -.16, .085), H(.128, -.16, -.03), H(0, -.16, .115), H(.098, -.36, .055), H(.110, -.36, -.030), H(0, -.36, .085), H(.078, -.505, .050), H(.092, -.49, -.035), H(0, -.52, .062), H(.045, -.545, .010), H(.05, -.54, -.040)], red, "Head", shade=.42)
    block(b, [H(.045, -.12, .125), H(.050, -.34, .078), H(.030, -.50, .066), H(0, -.12, .155), H(0, -.34, .118), H(0, -.505, .088), H(0, -.10, .10)], dark, "Head", shade=.5)  # plate on the nose
    for s in (1, -1):
        one = dict(both=False)
        sx = lambda *q: [(s * p[0], p[1], p[2]) for p in q]  # noqa: E731
        # brow: a slab that slopes down to the nose and ends in a spike
        block(b, sx(H(.060, -.235, .095), H(.140, -.225, .070), H(.045, -.19, .150), H(.120, -.02, .175), H(.185, -.03, .120), H(.200, .04, .150), H(.150, .10, .190), H(.150, -.12, .080)), dark, "Head", shade=.52, **one)
        # eye: a burning wedge under it
        block(b, sx(H(.130, -.228, .040), H(.152, -.085, .092), H(.162, -.070, .050), H(.152, -.150, .012), H(.10, -.14, .05)), hot, "Head", shade=.62, ao=0, occlude=False, **one)
        block(b, sx(H(.154, -.146, .078), H(.160, -.130, .080), H(.162, -.128, .020), H(.158, -.142, .018), H(.12, -.14, .05)), "black", "Head", shade=.15, ao=0, occlude=False, **one)
        # nostril, cheek plate with three spikes
        block(b, sx(H(.030, -.47, .062), H(.082, -.46, .040), H(.070, -.41, .085), H(.040, -.40, .098), H(.050, -.52, .070)), red, "Head", shade=.50, **one)
        block(b, sx(H(.060, -.512, .050), H(.078, -.496, .042), H(.074, -.480, .062), H(.056, -.500, .066)), "black", "Head", shade=.2, ao=0, **one)
        block(b, sx(H(.135, -.10, .015), H(.120, -.15, -.085), H(.165, .02, .03), H(.170, .0, -.055), H(.140, .12, .035), H(.130, .10, -.07), H(.10, 0, 0)), "cloth_red", "Head", shade=.46, **one)
        for y, z, L, k in ((.09, .045, .20, 1.0), (.07, -.015, .155, .85), (.03, -.065, .11, .7)):
            q = V(H(.140, y, z))
            b.add(sweep([(s * q.x, q.y - .03, q.z), (s * (q.x + L * .45), q.y + L * .45, q.z + .01), (s * (q.x + L * .62), q.y + L * .95, q.z + .05)], [(.034 * k, .034 * k), (.024 * k, .024 * k), (.001, .001)], n=5), "bone", "Head", shade=.52, angle=16, name="horn")
        # horns: thick, ringed, swept back and up
        hp = [H(.085, .04, .135), H(.150, .15, .215), H(.200, .30, .250), H(.205, .44, .320), H(.165, .53, .430)]
        b.add(sweep([(s * p[0], p[1], p[2]) for p in hp], [(.062, .062), (.054, .054), (.042, .042), (.027, .027), (.002, .002)], n=6), "bone", "Head", shade=.52, angle=16, grad=("y", -.22, .10), name="horn")
        for t in (.12, .55):
            a, c = V(hp[0]).lerp(V(hp[1]), t), V(hp[1]) - V(hp[0])
            b.add(kit.lathe([(.066 - .008 * t, -.016), (.076 - .008 * t, 0), (.066 - .008 * t, .016)], 6).xf(kit.frame((s * a.x, a.y, a.z), (s * c.x, c.y, c.z))), gold, "Head", shade=.5, angle=16, name="horn")
        # upper teeth: few and big
        for y, L, k in ((-.500, .070, .9), (-.445, .100, 1.15), (-.375, .060, .9), (-.310, .078, 1.0), (-.245, .052, .8)):
            x = np.interp(-y, [.24, .36, .50], [.114, .104, .080])
            q = V(H(x, y, -.028))
            b.add(sweep([(s * q.x, q.y, q.z + .02), (s * q.x * 1.02, q.y + .004, q.z - L * .74)], [(.018 * k, .021 * k), (.001, .001)], n=4), "bone", "Head", shade=.68, angle=12, name="teeth")
    # jaw, open; fire inside
    ja = math.radians(17)
    J = lambda x, y, z: (x, o.y - .04 + (y + .04) * C(ja) + (z + .06) * S(ja) * -1 * -1 * .0 + (z + .06) * 0, o.z - .06 + (z + .06) * C(ja) + (y + .04) * S(ja))  # noqa: E731
    block(b, [J(.118, .06, -.05), J(.112, .04, -.125), J(0, .04, -.145), J(.112, -.26, -.050), J(.092, -.26, -.130), J(0, -.26, -.150), J(.088, -.45, -.050), J(.060, -.47, -.125), J(0, -.49, -.135), J(.045, -.50, -.055)], "cloth_red", "Jaw", shade=.40)
    block(b, [J(.070, -.42, -.120), J(.050, -.50, -.045), J(.0, -.50, -.150), J(.035, -.54, -.085), J(0, -.40, -.160), J(.080, -.40, -.07)], dark, "Jaw", shade=.50)  # chin
    block(b, [J(.080, .0, -.045), J(.078, -.24, -.042), J(.050, -.44, -.042), J(0, -.44, -.030), J(0, 0, -.025), J(0, -.2, -.06)], hot, "Jaw", shade=.40, ao=0, occlude=False)
    block(b, [H(.095, .02, -.050), H(.100, -.20, -.045), H(.072, -.46, -.045), H(0, -.2, -.02), H(0, .02, -.09)], "bark_dark", "Head", shade=.25)
    for s in (1, -1):
        for y, L, k in ((-.470, .085, 1.1), (-.400, .055, .85), (-.330, .068, .95), (-.265, .048, .8)):
            x = np.interp(-y, [.24, .40, .48], [.098, .082, .058])
            q = V(J(x, y, -.055))
            b.add(sweep([(s * q.x, q.y, q.z - .015), (s * q.x * 1.05, q.y - .01, q.z + L * .78)], [(.017 * k, .019 * k), (.001, .001)], n=4), "bone", "Jaw", shade=.66, angle=12, name="teeth")
    for x, y0, B in toes:
        claw(b, (.232 if "Hand" in B else .214) + x * 1.12, y0 - .025, .044, 1.15, "bone", B, out=x * .15)
    from flesh import grow
    grow(b, ("Head", "Jaw"), (0, -.66, 1.22), 1.10)
    wings(F, V((.17, -.12, .94)), hot if true else "cloth_orange", dark, "bone")
    # ---- harness: whoever runs with him wears his sign
    band(F, (0, -.13, .74), (0, 1, .02), 12, 168, .060, .020, "leather" if "leather" in kit.palette.NAMES else "fur_brown", n=9, thick=.020, shade=.45, name="strap") if hasattr(kit.palette, "NAMES") else None
    return b


def wings(F, s0, skin, bone, clw, k=1.0):
    b = F.b
    s0 = V(s0)
    el, wr = s0 + V((.27, .20, .30)) * k, s0 + V((.46, -.02, .64)) * k
    tips = [wr + V(d) * k for d in ((.66, .02, .34), (.80, .40, .02), (.60, .66, -.30), (.26, .70, -.50))]
    root = s0 + V((-.09, .50, -.10)) * k
    W1, W2 = "LeftWing1", "LeftWing2"
    add = lambda g, c, w, **q: b.add(g, c, w, mirror=True, angle=q.pop("angle", 14), name="wing", **q)  # noqa: E731
    add(sweep([s0 - V((.05, 0, .04)), s0.lerp(el, .45) + V((0, .02, .02)), el], [(.078, .078), (.058, .058), (.046, .046)], n=6), bone, W1, shade=.48)
    add(sweep([el, el.lerp(wr, .5) + V((.0, -.02, 0)), wr], [(.050, .050), (.042, .042), (.044, .044)], n=6), bone, W2, shade=.48)
    for q, w, r in ((el, W2, .060), (wr, W2, .058)):
        add(ball(r, r, r, 6, 4).move(*q), "gold", w, shade=.5)
    add(sweep([wr, wr + V((.0, -.09, .09)) * k, wr + V((.04, -.17, .06)) * k], [(.034, .034), (.024, .024), (.001, .001)], n=5), clw, W2, shade=.56)

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.04, .10)) * k
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for i, t in enumerate(tips):
        add(sweep([finger(t, u) for u in (0, .33, .66, .92)], [(.034, .034), (.028, .028), (.020, .020), (.013, .013)], n=5), bone, W2, shade=.48)
        e, d = finger(t, .9), (finger(t, 1) - finger(t, .85)).normalized()
        add(sweep([e, e + d * .10 * k], [(.018, .018), (.001, .001)], n=4), clw, W2, shade=.56)
    lines = [lambda u, t=t: finger(t, u) for t in tips] + [lambda u: wr.lerp(el, min(1, u * 1.6)) if u < .625 else el.lerp(root, (u - .625) / .375)]
    wt = lambda p: {W2: max(.02, min(1, (p.x - s0.x) / .30)), W1: max(.02, 1 - (p.x - s0.x) / .30)}  # noqa: E731
    for i in range(4):
        A, B = lines[i], lines[i + 1]

        def memb(u, v, A=A, B=B):
            v = v * .97
            p = A(v).lerp(B(v), u)
            c, sag = wr, S(math.pi * u)
            return p + (c - p) * .26 * sag * v ** 4 + V((-.01, .02, -.05)) * sag * v
        add(kit.patch(memb, 4, 4, .014, 0, out=(-.3, -.5, .8)), skin, wt, shade=.36 + .05 * (i % 2), angle=10, grad=("x", -.10, .14))
    add(kit.patch(lambda u, v: s0.lerp(el, u).lerp((root - V((.03, 0, 0))).lerp(el, u * .999), v) + V((0, 0, -.04)) * S(math.pi * u) * v, 3, 3, .014, 0, out=(-.3, -.5, .8)), skin, W1, shade=.32, angle=10)


TRIAL = dict(ember_drake=ember_drake)
