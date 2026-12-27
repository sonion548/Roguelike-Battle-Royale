"""Building blocks all beasts share. Rules (critic, beast-models-r1): plates overlap by a third or stay 2 cm apart and never cross a joint; teeth, claws and horns
start 2 cm inside; both eyes can be seen from the front; 60% quiet skin, 30% middle shapes, 10% accents; glow only for the eyes and the one idea of the animal."""
from flesh import Flesh, V, np, math, kit, grow, even  # noqa: F401
from kit import Geo, sweep, hull, ball, lerp  # noqa: F401

S, C, TAU = math.sin, math.cos, math.tau


def drop(g, d, lim=-.55):
    """Without the faces that look along -d: nobody sees the underside of a plate."""
    d, F, T = V(d).normalized(), [], []
    for q, t in zip(g.f, g.tag):
        n = (g.v[q[1]] - g.v[q[0]]).cross(g.v[q[2]] - g.v[q[0]])
        if n.length < 1e-12 or n.normalized().dot(d) > lim:
            F.append(q)
            T.append(t)
    used = sorted({i for q in F for i in q})
    m = {a: i for i, a in enumerate(used)}
    return Geo([g.v[i] for i in used], [tuple(m[i] for i in q) for q in F], T)


def block(b, pts, color, w, side=0, under=None, **k):
    """Hard-edged solid around points. side 0: the points are the left half of one solid; 1 / -1: a solid of its own on that side."""
    pts = [V(p) for p in pts]
    pts = [V((side * p.x, p.y, p.z)) for p in pts] if side else pts + [V((-p.x, p.y, p.z)) for p in pts if p.x > 1e-5]
    k.setdefault("angle", 14)
    k.setdefault("shade", .45)
    g = hull(pts)
    if under:
        u = V(under)
        g = drop(g, V((u.x * (side or 1), u.y, u.z)))
    b.add(g, color, w, **k)


def tiles(b, on, ys, z0, z1, L, T, color, edge, w, side=1, shade=.42, lip=.012):
    """Flat scales laid over each other like roof tiles, all of one shape. on(point, side) = the surface; ys = where each starts; z0, z1 = top and bottom;
    L = length backwards; T = how far the free rear edge stands off."""
    rows, cols = 6, 3
    for y in ys:
        def at(u, v, h):
            q = 2 * v - 1
            o = V((0, y + .30 * L * (v - .5) + L * u * (1 - .42 * q * q), lerp(z0, z1, v)))
            p, n = on(o, side)
            return p + n * h
        us = [0, .5, 1 - lip / L, 1]
        top = [at(u, v / rows, .001 + T * u) for v in range(rows + 1) for u in us]
        k = cols + 1
        f = [(j * k + i, j * k + i + 1, j * k + k + i + 1, j * k + k + i) for j in range(rows) for i in range(cols)]
        n = len(top)
        tag = ["", "", "lip"] * rows
        # a wall all round, 3.5 cm into the body
        ring = [(cols, 1, j / rows, j * k + cols) for j in range(rows + 1)] + [(0, us[i], 1, rows * k + i) for i in range(cols - 1, -1, -1)] + [(0, 0, j / rows, j * k) for j in range(rows - 1, -1, -1)] + [(0, us[i], 0, i) for i in range(1, cols)]
        rim = [at(u, v, -.035) for _, u, v, _ in ring]
        m = len(ring)
        for q in range(m):
            f.append((ring[q][3], n + q, n + (q + 1) % m, ring[(q + 1) % m][3]))
            tag.append("lip")
        g = Geo(top + rim, f, tag)
        a = (g.v[f[0][1]] - g.v[f[0][0]]).cross(g.v[f[0][2]] - g.v[f[0][0]])
        if a.x * side < 0:
            g = Geo(g.v, [q[::-1] for q in g.f], tag)
        b.add(g, {"": color, "lip": edge}, w, shade={"": shade, "lip": .44}, angle=35, name="plate")


def plate(b, p, n, d, L, W, T, color, w, edge=None, shade=.45, lift=.18, off=.0, name="plate", sink=.0):
    """A keeled plate on the skin: p = its root, n = away from the skin, d = where it points, off = height above the skin."""
    n = V(n).normalized()
    d = (V(d) - n * V(d).dot(n)).normalized()
    p = V(p) + n * off
    d = (d + n * lift).normalized()
    n = (n - d * n.dot(d)).normalized()
    x = n.cross(d)

    def body(k, t, dn):
        o = p + n * dn
        return drop(hull([o + x * W * .36 * k, o - x * W * .36 * k, o + d * L * .45 + x * W * .5 * k, o + d * L * .45 - x * W * .5 * k, o + d * L * (.5 + .5 * k), o + n * t * .9, o + d * L * .48 + n * t * 1.2, o - n * (T * .9 + sink),
                          o + d * L * .45 - n * (T + sink), o + x * W * .4 - n * sink, o - x * W * .4 - n * sink, o + d * L * .5 + x * W * .5 - n * sink, o + d * L * .5 - x * W * .5 - n * sink, o + d * L * .92 - n * (T * .6 + sink)]), n, -.35)
    if edge:
        b.add(body(1.0, T * .5, 0), edge, w, shade=shade + .04, angle=14, name=name)
        b.add(body(.78, T * .75, T * .38), color, w, shade=shade, angle=14, name=name)
    else:
        b.add(body(1.0, T, 0), color, w, shade=shade, angle=14, name=name)


def shell(F, a, z, W, T, color, w, edge=None, side=1, rim=.76, shade=.45, name="plate", drop_=False, wrap=None, on=None, sink=.018, flat=1.0, border=None):
    """A plate moulded on the body from a to z (points (y, z) beside the animal): every corner lies on the skin, so no light shows behind it.
    wrap = (x, y, r): it bends round an upright axis there, like a sleeve round a shoulder of radius r.
    on = fn(point, side) giving point and normal of another surface to lie on, e.g. only the trunk without the legs."""
    A, Z = V((0, *a)), V((0, *z))
    d = Z - A
    t = V((0, -d.z, d.y)).normalized()
    out = [(.02, .30), (.02, -.30), (.24, -.5), (.62, -.33), (1, 0), (.62, .33), (.24, .5)] if drop_ else [(0, .34), (.0, -.34), (.42, -.5), (.72, -.36), (1, 0), (.72, .36), (.42, .5)]

    def at(k, h):
        v = []
        for u, q in out:
            u = .47 + (u - .47) * k
            o = A + d * u + t * W * q * k
            p, n, x = ray(o)
            assert side * p.x > .05, f"plate {a} {z} misses its limb"
            v.append(p + x * h * .6 + n * h * .4)
        return v

    def ray(o):
        x, c = V((side, 0, 0)), V((0, o.y, o.z))
        if on:
            return (*on(o, side), x)
        if wrap:
            f = (o.y - wrap[1]) / wrap[2]
            x, c = V((side * C(f), S(f), 0)), V((side * wrap[0], wrap[1], o.z))
        return (*F.hit(c + x * .9, -x), x)
    r0, r1, r2, r3 = at(1.03, -sink), at(.97, T * .55), at(rim, T), at(rim * .5, T * (1 + .25 * flat))
    if border:  # an edge of the same width all the way round, in metres
        q = [V((u * d.length, h * W, 0)) for u, h in out]
        q = q if sum(a.cross(c).z for a, c in zip(q, q[1:] + q[:1])) > 0 else q
        way = 1 if sum(a.cross(c).z for a, c in zip(q, q[1:] + q[:1])) > 0 else -1

        def ringed(w, h):
            v = []
            for i, c in enumerate(q):
                e, f = (c - q[i - 1]).normalized(), (q[(i + 1) % len(q)] - c).normalized()
                n1, n2 = V((-e.y, e.x, 0)) * way, V((-f.y, f.x, 0)) * way
                m = c + (n1 + n2) * (w / max(.35, 1 + n1.dot(n2)))
                p, n, x = ray(A + d.normalized() * m.x + t * m.y)
                v.append(p + x * h * .6 + n * h * .4)
            return v
        r0, r1, r2 = ringed(-.006, -sink), ringed(0, T * .8), ringed(border, T)
    p, n, x = ray(A + d * .45)
    m = len(out)
    fl = (lambda q: q) if side > 0 else (lambda q: q[::-1])
    ring = lambda i: (i, (i + 1) % m, m + (i + 1) % m, m + i)  # noqa: E731
    # the winding follows the outline; turn it if the first face looks inwards
    g = Geo(r0 + r1 + r2, [ring(i) for i in range(m)] + [tuple(m + k for k in ring(i)) for i in range(m)])
    c = Geo(r2 + r3 + [p + x * T * (1 + .35 * flat)], [ring(i) for i in range(m)] + [(m + i, m + (i + 1) % m, 2 * m) for i in range(m)])
    q = c.f[0]
    if (c.v[q[1]] - c.v[q[0]]).cross(c.v[q[2]] - c.v[q[0]]).x * side < 0:
        g, c = Geo(g.v, [f[::-1] for f in g.f]), Geo(c.v, [f[::-1] for f in c.f])
    F.b.add(g, edge or color, w, shade=shade + .04, angle=14, name=name)
    F.b.add(c, color, w, shade=shade, angle=14, name=name)


def band(F, c, axis, a0, a1, width, lift, color, n=6, thick=.02, shade=.45, bone=None, name="band", far=.8, taper=0.0):
    """A strip round the body at c: angles from the top (0) over the left side (90) to the belly (180). lift: height of its front and back edge."""
    c, ax = V(c), V(axis).normalized()
    x = V((1, 0, 0))
    up = ax.cross(x).normalized()
    up = -up if up.z < 0 else up
    l0, l1 = lift if isinstance(lift, tuple) else (lift, lift)

    def fn(u, v):
        a = math.radians(lerp(a0, a1, u))
        d = up * C(a) + x * S(a)
        k = 1 - taper * abs(2 * u - 1) ** 2
        q = c + ax * (v - .5) * width * k
        p, _ = F.hit(q + d * far, -d)
        return p + d * lerp(l0, l1, v)
    F.b.add(kit.patch(fn, n, 1, thick, 0, away=tuple(c), back=False), color, bone or F.weight, shade=shade, angle=22, name=name)


def spine(F, y, z, d, L, w, thick, dark, tip, lean=.75, cut=.55, sink=.03, front=(0, 0, -1)):
    """One blade of the ridge: dark foot, bright end."""
    p, n = F.hit((0, y, z), front)
    b, W = F.b, F.weight(p)
    e = (n + V((0, lean, 0))).normalized()
    t = e.cross(V((1, 0, 0))).normalized()
    o = p - n * sink
    mid = o + e * L * cut
    b.add(drop(hull([o + t * w, o - t * w, o + V((thick, 0, 0)), o - V((thick, 0, 0)), mid + t * w * .42, mid - t * w * .42, mid + V((thick * .5, 0, 0)), mid - V((thick * .5, 0, 0))]), e, -.9), dark, W, shade=.5, angle=12, name="crest")
    b.add(drop(hull([mid + t * w * .42, mid - t * w * .42, mid + V((thick * .5, 0, 0)), mid - V((thick * .5, 0, 0)), o + e * L + V((0, L * .10, 0))]), e, -.9), tip, W, shade=.45, angle=12, name="crest")


def eye(b, p, n, w, h, tilt, color, rim, bone="Head", slit="black", up=(0, 0, 1), round_=0, lid=None, open_=False, disc_=False):
    """An almond eye that lies in its socket, both sides: rim, iris, slit, a spark. tilt = degrees the outer corner is higher."""
    n = V(n).normalized()
    m = kit.frame(V(p), n, V(up).cross(n)) @ kit.Matrix.Rotation(math.radians(tilt), 4, "Z") if hasattr(kit, "Matrix") else kit.frame(V(p), n, V(up).cross(n))
    out = [(-.5, .04), (-.28, .30), (.02, .42), (.32, .34), (.5, .12), (.26, -.30), (-.08, -.44), (-.36, -.26)]
    if disc_:  # round like a button: for small heads that bend away behind an almond
        out = [(.5 * C(TAU * i / 10) * h / w, -.5 * S(TAU * i / 10)) for i in range(10)]

    def disc(k, z0, dome, pts=out, deep=.010):  # deep: how far its edge goes on into the head, so nothing stands off
        m = len(pts)
        v = [V((x * w * k, y * h * k, z0)) for x, y in pts] + [V((0, 0, z0 + dome))] + [V((x * w * k, y * h * k, z0 - deep)) for x, y in pts]
        return Geo(v, [((i + 1) % m, i, m) for i in range(m)] + [(i, (i + 1) % m, m + 1 + (i + 1) % m, m + 1 + i) for i in range(m)])
    a = dict(mirror=True, ao=0, occlude=False, name="eye")
    b.add(disc(1.30, 0, .010, deep=.050).xf(m), rim, bone, shade=.22, angle=60, **a)
    b.add(disc(1.0, .008, .018).xf(m), color, bone, shade=.60, angle=60, **a)
    pupil = [(round_ * C(q) * h / w, -round_ * S(q)) for q in (TAU * i / 8 for i in range(8))] if round_ else [(0, .46), (.075, .10), (.06, -.18), (0, -.42), (-.06, -.18), (-.075, .10)]
    b.add(disc(1.0, .0245, .004, pupil).xf(m), slit, bone, shade=.12, angle=60, **a)
    if lid:  # an upper lid over the top quarter: a calm look
        b.add(disc(1.12, .016, .016, [(-.5, .14), (-.46, .30), (-.24, .50), (.04, .60), (.34, .56), (.5, .42), (.44, .38), (.02, .33)] if open_ else [(-.5, .10), (-.46, .30), (-.24, .50), (.04, .58), (.34, .50), (.5, .26), (.46, .14), (.02, .19)]).xf(m), lid, bone, shade=.36, angle=40, **a)
    b.add(disc(1.0, .031, .002, [(.10, .30), (.17, .20), (.10, .10), (.03, .20)], deep=.022).xf(m), "e_white", bone, angle=60, **a)


def fang(b, x, y, z, L, r, bone, up=False, out=.0, color="bone", lean=0.0, sink=.025):
    k = 1 if up else -1
    for s in (1, -1):
        b.add(sweep([(s * x, y, z - k * sink), (s * (x + out * .5), y + lean * .4, z + k * L * .45), (s * (x + out), y + lean, z + k * L)], [(r, r * 1.15), (r * .72, r * .85), (.001, .001)], n=4), color, bone, shade=.66, angle=14, name="teeth")


def claw(b, p, d, L, r, color, bone, mirror=True):
    """Out of the tip of a toe, down to the ground."""
    p, d = V(p), V(d).normalized()
    b.add(sweep([p - d * r * 1.6, p + d * L * .45 + V((0, 0, r * .35)), V((p.x + d.x * L, p.y + d.y * L, .006))], [(r, r * 1.1), (r * .80, r * .90), (.002, .002)], n=5, up=(0, 0, 1)), color, bone, mirror=mirror, shade=.55, angle=16, name="claw")


def sheet(P, faces, tags, thick, up):
    """One closed skin: P = corner points, faces = quads or triangles over them, tags = colour of each face. Faces that share corners stay welded, only the outer edge gets a side."""
    fs = []
    for f in faces:
        f = [k for n, k in enumerate(f) if k != f[n - 1]]
        fs.append(f)
    N = [V() for _ in P]
    nor = lambda f: (P[f[1]] - P[f[0]]).cross(P[f[2]] - P[f[0]]) + ((P[f[2]] - P[f[0]]).cross(P[f[3]] - P[f[0]]) if len(f) > 3 else V())  # noqa: E731
    if sum((nor(f) for f in fs), V()).dot(V(up)) < 0:
        fs = [f[::-1] for f in fs]
    for f in fs:
        for k in f:
            N[k] += nor(f).normalized()
    n = len(P)
    v = [p + q.normalized() * thick / 2 for p, q in zip(P, N)] + [p - q.normalized() * thick / 2 for p, q in zip(P, N)]
    edges = {(f[k - 1], f[k]): t for f, t in zip(fs, tags) for k in range(len(f))}
    rim = [(e, t) for e, t in edges.items() if (e[1], e[0]) not in edges]
    out = [tuple(f) for f in fs] + [tuple(k + n for k in f[::-1]) for f in fs] + [(b, a, a + n, b + n) for (a, b), _ in rim]
    return Geo(v, out, list(tags) + [t + "under" for t in tags] + [t for _, t in rim])


OUTSIDE = (.955, .945, .9, .07, .17, .011)


def bat_wing(F, s0, root, span, inner, outer, bone, tip, joint, chest="Chest", trim=.048, claw=(.90, .86, .85, .06, .15, .012)):
    """Arm (Wing1), forearm (Wing2) and four fingers with a bone each (Wing3a to Wing3d) that fold like a fan. The skin is one welded sheet:
    it hangs a little below the bones, grows out of the flank along its whole inner edge, and only a thin strip along its rear edge is bright."""
    b, k = F.b, span  # claw: where bone and claw of a finger meet; OUTSIDE keeps the claw off the skin
    s0, root = V(s0), V(root)
    el, wr = s0 + V((.27, .22, .28)) * k, s0 + V((.48, .0, .62)) * k
    tips = [wr + V(d) * k for d in ((.62, .04, .36), (.80, .40, .04), (.62, .68, -.28), (.27, .72, -.48))]
    W1, W2, W3 = "LeftWing1", "LeftWing2", ["LeftWing3" + c for c in "abcd"]
    F.b.joints = dict(getattr(F.b, "joints", {}), wing=(s0, el, wr, tips))

    def torso(p):  # the skin hangs on the trunk, never on a leg: otherwise every step pulls at the wing
        w = {}
        for n, x in F.weight(p).items():
            n = "Chest" if "Arm" in n or "Hand" in n else "Hips" if "Leg" in n or "Foot" in n else n
            w[n] = w.get(n, 0) + x
        return w

    def add(g, c, w, **q):
        b.add(g, c, w, mirror=True, angle=q.pop("angle", 14), name="wing", **q)
    add(sweep([s0 - V((.02, 0, .02)), s0.lerp(el, .40) + V((0, .01, .01)), el], [(.092, .100), (.074, .080), (.054, .056)], n=6), bone, W1, shade=.46)
    add(sweep([el, el.lerp(wr, .45) + V((0, -.03, 0)), wr], [(.056, .056), (.050, .052), (.044, .044)], n=6), bone, W2, shade=.46)
    add(ball(.060, .060, .060, 6, 4).move(*wr), joint, W2, shade=.5)
    add(sweep([wr + V((0, .02, 0)), wr + V((.0, -.09, .09)) * k, wr + V((.04, -.18, .05)) * k], [(.036, .036), (.025, .025), (.001, .001)], n=5), tip, W2, shade=.56)

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.04, .11)) * k
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for t, w in zip(tips, W3):
        add(sweep([finger(t, u) for u in (0, .225, .45, .675, claw[0])], [(.034, .034), (.029, .029), (.024, .024), (.018, .018), (claw[5], claw[5])], n=5), bone, w, shade=.46)
        e, d = finger(t, claw[1]), (finger(t, 1) - finger(t, claw[2])).normalized()
        add(sweep([e, e + d * claw[3] * k, e + d * claw[4] * k + V((0, 0, -.02))], [(.0135, .0135), (.0115, .0115), (.001, .001)], n=5), tip, w, shade=.56)

    P, W, key, faces, tags = [], [], {}, [], []

    def corner(p, w):
        q = tuple(round(x, 4) for x in p)
        if q not in key:
            key[q] = len(P)
            P.append(p)
            W.append(w)
        return key[q]
    low = V((.3, .5, -.8)).normalized() * .034
    nu, R = 3, 5  # columns between two fingers; rows from wrist to rear edge, the last one is the bright trim
    ends = (.92, 1.0)  # where the trim starts on the line from elbow to flank
    side = [(wr, {W2: 1}), (wr.lerp(el, .5) + low, {W2: 1}), (el + low, {W1: .5, W2: .5})]  # the edge both parts of the skin share: wrist, elbow, flank
    for q in (.5, ends[0], ends[1]):
        body = torso(root)
        side.append((el.lerp(root, q) + low * min(1, (1 - q) * 3), {**{n: x * q ** .7 for n, x in body.items()}, W1: 1 - q ** .7}))
    grid = []
    for i in range(4):
        for c in range(nu + (i == 3)):
            u, col = c / nu, []
            sag = S(math.pi * u)

            def hang(v):  # as far below the bone as the bone is thick, so no light shows between them
                return min(1, v * 4) * (.75 - .55 * v)

            def at(v):
                A = finger(tips[i], v * .9) + low * hang(v)
                if i < 3:
                    B = finger(tips[i + 1], v * .9) + low * hang(v)
                else:
                    x = v * R if v <= .8 else 4 + (v - rim) / (1 - rim) if v > rim else 3 + (v - .75) / max(.01, rim - .75)
                    x = max(0, min(R, v / .25 if v <= .75 else x))
                    B = side[int(min(R - 1, x))][0].lerp(side[int(min(R - 1, x)) + 1][0], x - int(min(R - 1, x)))
                p = A.lerp(B, u)
                return p + (wr - p) * .28 * sag * v ** 4 + V((-.01, .02, -.075)) * sag * min(1, v * 1.3)
            rim = .95
            rim = 1 - trim / max(.2, (at(1) - wr).length)
            for r, v in enumerate((0, .25, .5, .75, rim, 1)):
                if r == 0:
                    col.append(corner(wr, {W2: 1}))
                elif i == 3 and c == nu:
                    col.append(corner(*side[r]))
                else:
                    o = {W3[i + 1]: 1} if i < 3 else side[r][1]
                    w = {W3[i]: 1 - u}
                    for n, x in o.items():
                        w[n] = w.get(n, 0) + u * x
                    q = at(v)
                    if r == 4:  # the strip keeps its width where the skin sags between two fingers
                        d = at(.75) - at(1)
                        q = at(1) + d.normalized() * min(trim, .7 * d.length)  # never past the row before it: that would fold the skin over
                    col.append(corner(q, w))
            grid.append(col)
    for A, B in zip(grid, grid[1:]):
        for r in range(R):
            faces.append((A[r], A[r + 1], B[r + 1], B[r]))
            tags.append("trim" if r == R - 1 else "")

    def flank(v):
        """The skin grows out of the flank: its inner edge runs along the body, 1.5 cm deep."""
        o = s0.lerp(root, v)
        p, n = F.hit((.9, o.y, o.z), (-1, 0, 0))
        return (p - n * .015) if v > .12 else o.lerp(p, v / .12 * .9)
    rows = []
    for q, line in ((0, 2), (.5, 3), (ends[0], 4), (1, 5)):  # from the elbow in to the body
        row = []
        for m in range(5):
            v = m / 4
            if v == 1 or q == 0:
                row.append(corner(*side[line]))
                continue
            u = 1 - q
            p = s0.lerp(el, u).lerp(root.lerp(el, u), v) + V((0, 0, -.05)) * S(math.pi * u) * S(math.pi * v) + low * min(1, u * 3)
            e = max(0, 1 - u / .35)
            p = p.lerp(flank(v), e)
            w = {n: x * q ** .7 for n, x in torso(flank(v)).items()}
            w[W1] = w.get(W1, 0) + 1 - q ** .7
            row.append(corner(p, w))
        rows.append(row)
    for A, B in zip(rows, rows[1:]):
        for m in range(4):
            faces.append((A[m], A[m + 1], B[m + 1], B[m]))
            tags.append("")
    keep = [n for n, f in enumerate(faces) if len(set(f)) > 2]
    faces, tags = [faces[n] for n in keep], [tags[n] for n in keep]
    # both parts must be wound the same way round: turn the arm part if it uses a shared edge in the same direction
    fan = 4 * nu * R - sum(1 for n in range(4 * nu * R) if n not in keep)
    e = {(f[k - 1], f[k]) for f in faces[:fan] for k in range(len(f))}
    if any((f[k - 1], f[k]) in e for f in faces[fan:] for k in range(len(f)) if f[k - 1] != f[k]):
        faces[fan:] = [f[::-1] for f in faces[fan:]]
    g = sheet(P, faces, tags, .012, (-.3, -.5, .8))
    look = {tuple(p): w for p, w in zip(g.v, W + W)}
    add(g, {"": inner, "under": inner, "trim": outer, "trimunder": outer}, lambda p: look[tuple(p)], shade={"": .28, "under": .20, "trim": .46, "trimunder": .40}, angle=10, ao=1.0 if claw != OUTSIDE else .25)


def vent(F, y, z, d, u, L, w, hot, dark):
    """A glowing crack in the skin with a dark lip: from (0, y, z) outwards along d, running along u."""
    d = V(d).normalized()
    p, n = F.hit(V((0, y, z)) + d * .8, -d)
    u = (V(u) - n * V(u).dot(n)).normalized()
    t = n.cross(u).normalized()
    for k, kw, c, o in ((1.0, 1.0, dark, .004), (.82, .55, hot, .012)):
        q = p + n * o
        b = F.b
        b.add(drop(hull([q + u * L * .5 * k, q - u * L * .5 * k, q + t * w * kw - u * L * .22 * k, q - t * w * kw - u * L * .30 * k, q + n * .008, q - n * .02]), n, -.3), c, F.weight(p), shade=.45, angle=12, ao=0 if c == hot else 1,
              occlude=c != hot, name="glow")


def tuft(F, p, n, d, L, W, T, color, w, lift=.35, shade=.45, tip=None, n_=4, cut=0.0, name="fur"):
    """A lock of fur: broad at the root, one bend, a point that stands off by lift * L. tip = colour of the outer half.
    name="tail": it keeps the bones given in w; otherwise it follows the skin next to its root."""
    p, n = V(p), V(n).normalized()
    d = (V(d) - n * V(d).dot(n)).normalized()
    a, m, e = p - d * W * .3 - n * T * .5, p + d * L * .48 + n * L * lift * .35, p + d * L + n * L * lift
    k = dict(angle=14, name=name)
    tk = dict(angle=14, name="furtip" if name == "fur" else name)  # follows the lock built just before it
    if tip and cut:  # dark up to the bend and beyond, bright only at the end
        c = m.lerp(e, cut)
        t = 1 - cut
        F.b.add(sweep([a, m, c], [(W * .5, T), (W * .40, T * .72), (W * .40 * t, T * .72 * t)], n=n_, up=tuple(n)), color, w, shade=shade, **k)
        F.b.add(sweep([c - (c - m) * .02, e], [(W * .40 * t, T * .72 * t), (.001, .001)], n=n_, up=tuple(n)), tip, w, shade=shade, **tk)
    elif tip:
        F.b.add(sweep([a, m], [(W * .5, T), (W * .40, T * .72)], n=n_, up=tuple(n)), color, w, shade=shade, **k)
        F.b.add(sweep([m - (m - a) * .02, e], [(W * .40, T * .72), (.001, .001)], n=n_, up=tuple(n)), tip, w, shade=shade, **tk)
    else:
        F.b.add(sweep([a, m, e], [(W * .5, T), (W * .40, T * .72), (.001, .001)], n=n_, up=tuple(n)), color, w, shade=shade, **k)


def fur(F, y, z, a, d, L, W, color, r=.6, tilt=0.0, T=.022, **k):
    """A lock on the body at height angle a (0 = back, 90 = left side); both sides unless a is 0."""
    for s in ((1,) if abs(a) < 1 else (1, -1)):
        q = math.radians(a) * s
        o = V((S(q), tilt * C(q), C(q))).normalized()
        p, n = F.hit(V((0, y, z)) + o * r, -o)
        tuft(F, p, n, (s * d[0], d[1], d[2]), L, W, T, color, F.weight(p), **k)


def leg(F, side_bones, pts, melt=(.05, .025)):
    """A leg out of (x, y, z, w, h) points: hip/shoulder, thigh, knee | knee, shin, heel | heel, foot. side_bones: body, upper, lower, foot."""
    body, up, low, foot = side_bones
    a, b, c = pts
    F.mass(a, [{body: .55, up: .45}, up, {up: .5, low: .5}], melt[0])
    F.mass(b, [low, low, {low: .5, foot: .5}], melt[1])
    F.mass(c, foot, melt[1])


def toes(F, x, y, z, bone, r, L, angles=(-24, 0, 24), gap=.005):
    """Separate toes; gives back their tips for the claws."""
    out = []
    for a in angles:
        d = V((S(math.radians(a)), -C(math.radians(a)), 0))
        o, t = V((x, y, z)) + d * r, V((x, y, r * .95)) + d * (L if abs(a) < 13 else L * .92)
        F.mass([(*o, r * 1.15, r * 1.35), (*(o.lerp(t, .55) + V((0, 0, r * .25))), r * 1.05, r * 1.2), (*t, r * .92, r * .95)], bone, gap)
        out.append((t, d))
    return out


def paint(F, a, z, w, color, n=7, bow=0.0, side=1, lift=.010, shade=.5):
    """A stroke of paint on the skin from a to z (points (y, z) beside the animal), pointed at both ends."""
    A, Z = V((0, *a)), V((0, *z))
    d = Z - A
    t = V((0, -d.z, d.y)).normalized()

    def fn(u, v):
        o = A + d * u + t * (bow * 4 * u * (1 - u) + (v - .5) * w * min(1, .25 + 3 * min(u, 1 - u)))
        p, nn = F.hit((side * .9, o.y, o.z), (-side, 0, 0))
        return p + nn * lift
    m = fn(.5, .5)
    F.b.add(kit.patch(fn, n, 2, .016, 0, out=(side, 0, 0), back=False), color, F.weight(m), shade=shade, angle=30, name="paint")
