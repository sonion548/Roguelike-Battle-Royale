"""Building blocks all beasts share. Rules (critic, beast-models-r1): plates overlap by a third or stay 2 cm apart and never cross a joint; teeth, claws and horns
start 2 cm inside; both eyes can be seen from the front; 60% quiet skin, 30% middle shapes, 10% accents; glow only for the eyes and the one idea of the animal."""
from flesh import Flesh, V, np, math, kit, grow  # noqa: F401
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


def plate(b, p, n, d, L, W, T, color, w, edge=None, shade=.45, lift=.18, off=.0, name="plate"):
    """A keeled plate on the skin: p = its root, n = away from the skin, d = where it points, off = height above the skin."""
    n = V(n).normalized()
    d = (V(d) - n * V(d).dot(n)).normalized()
    p = V(p) + n * off
    d = (d + n * lift).normalized()
    n = (n - d * n.dot(d)).normalized()
    x = n.cross(d)

    def body(k, t, dn):
        o = p + n * dn
        return drop(hull([o + x * W * .36 * k, o - x * W * .36 * k, o + d * L * .45 + x * W * .5 * k, o + d * L * .45 - x * W * .5 * k, o + d * L * (.5 + .5 * k), o + n * t * .9, o + d * L * .48 + n * t * 1.2, o - n * T * .9,
                          o + d * L * .45 - n * T * 1.0, o + d * L * .85 - n * T * .6]), n, -.35)
    if edge:
        b.add(body(1.0, T * .5, 0), edge, w, shade=shade + .04, angle=14, name=name)
        b.add(body(.78, T * .75, T * .38), color, w, shade=shade, angle=14, name=name)
    else:
        b.add(body(1.0, T, 0), color, w, shade=shade, angle=14, name=name)


def shell(F, a, z, W, T, color, w, edge=None, side=1, rim=.76, shade=.45, name="plate", drop_=False):
    """A plate moulded on the body from a to z (points (y, z) beside the animal): every corner lies on the skin, so no light shows behind it."""
    A, Z = V((0, *a)), V((0, *z))
    d = Z - A
    t = V((0, -d.z, d.y)).normalized()
    out = [(.02, .30), (.02, -.30), (.24, -.5), (.62, -.33), (1, 0), (.62, .33), (.24, .5)] if drop_ else [(0, .34), (.0, -.34), (.42, -.5), (.72, -.36), (1, 0), (.72, .36), (.42, .5)]

    def at(k, h):
        v = []
        for u, q in out:
            u = .47 + (u - .47) * k
            o = A + d * u + t * W * q * k
            p, n = F.hit((side * .9, o.y, o.z), (-side, 0, 0))
            assert side * p.x > .05, f"plate {a} {z} misses its limb"
            v.append(p + V((side, 0, 0)) * h * .6 + n * h * .4)
        return v
    r0, r1, r2 = at(1.03, -.016), at(.97, T * .55), at(rim, T)
    o = A + d * .45
    p, n = F.hit((side * .9, o.y, o.z), (-side, 0, 0))
    m = len(out)
    fl = (lambda q: q) if side > 0 else (lambda q: q[::-1])
    ring = lambda i: (i, (i + 1) % m, m + (i + 1) % m, m + i)  # noqa: E731
    # the winding follows the outline; turn it if the first face looks inwards
    g = Geo(r0 + r1 + r2, [ring(i) for i in range(m)] + [tuple(m + k for k in ring(i)) for i in range(m)])
    c = Geo(r2 + [p + V((side, 0, 0)) * T * 1.35], [(i, (i + 1) % m, m) for i in range(m)])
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


def eye(b, p, n, w, h, tilt, color, rim, bone="Head", slit="black", up=(0, 0, 1)):
    """An almond eye that lies in its socket, both sides: rim, iris, slit, a spark. tilt = degrees the outer corner is higher."""
    n = V(n).normalized()
    m = kit.frame(V(p), n, V(up).cross(n)) @ kit.Matrix.Rotation(math.radians(tilt), 4, "Z") if hasattr(kit, "Matrix") else kit.frame(V(p), n, V(up).cross(n))
    out = [(-.5, .04), (-.28, .30), (.02, .42), (.32, .34), (.5, .12), (.26, -.30), (-.08, -.44), (-.36, -.26)]

    def disc(k, z0, dome, pts=out):
        v = [V((x * w * k, y * h * k, z0)) for x, y in pts] + [V((0, 0, z0 + dome))]
        return Geo(v, [(i, (i + 1) % len(pts), len(pts)) for i in range(len(pts))])
    a = dict(mirror=True, ao=0, occlude=False, name="eye")
    b.add(disc(1.30, 0, .010).xf(m), rim, bone, shade=.22, angle=60, **a)
    b.add(disc(1.0, .008, .018).xf(m), color, bone, shade=.60, angle=60, **a)
    b.add(disc(1.0, .0245, .004, [(0, .46), (.075, .10), (.06, -.18), (0, -.42), (-.06, -.18), (-.075, .10)]).xf(m), slit, bone, shade=.12, angle=60, **a)
    b.add(disc(1.0, .031, .002, [(.10, .30), (.17, .20), (.10, .10), (.03, .20)]).xf(m), "e_white", bone, angle=60, **a)


def fang(b, x, y, z, L, r, bone, up=False, out=.0, color="bone", lean=0.0, sink=.025):
    k = 1 if up else -1
    for s in (1, -1):
        b.add(sweep([(s * x, y, z - k * sink), (s * (x + out * .5), y + lean * .4, z + k * L * .45), (s * (x + out), y + lean, z + k * L)], [(r, r * 1.15), (r * .72, r * .85), (.001, .001)], n=4), color, bone, shade=.66, angle=14, name="teeth")


def claw(b, p, d, L, r, color, bone, mirror=True):
    """Out of the tip of a toe, down to the ground."""
    p, d = V(p), V(d).normalized()
    b.add(sweep([p - d * r * 1.6, p + d * L * .45 + V((0, 0, r * .35)), V((p.x + d.x * L, p.y + d.y * L, .006))], [(r, r * 1.1), (r * .80, r * .90), (.002, .002)], n=5, up=(0, 0, 1)), color, bone, mirror=mirror, shade=.55, angle=16, name="claw")


def bat_wing(F, s0, root, span, inner, outer, bone, tip, joint, chest="Chest"):
    """Arm (Wing1), forearm (Wing2), four fingers (Wing3) that can fold. The skin hangs a little below the bones; only its rim is bright."""
    b, k = F.b, span
    s0, root = V(s0), V(root)
    el, wr = s0 + V((.27, .22, .28)) * k, s0 + V((.48, .0, .62)) * k
    tips = [wr + V(d) * k for d in ((.62, .04, .36), (.80, .40, .04), (.62, .68, -.28), (.27, .72, -.48))]
    W1, W2, W3 = "LeftWing1", "LeftWing2", "LeftWing3"

    def add(g, c, w, **q):
        b.add(g, c, w, mirror=True, angle=q.pop("angle", 14), name="wing", **q)
    add(sweep([s0 - V((.07, 0, .05)), s0.lerp(el, .40) + V((0, .02, .02)), el], [(.128, .138), (.084, .090), (.054, .056)], n=6), bone, W1, shade=.46)
    add(sweep([el, el.lerp(wr, .45) + V((0, -.03, 0)), wr], [(.056, .056), (.050, .052), (.044, .044)], n=6), bone, W2, shade=.46)
    add(ball(.060, .060, .060, 6, 4).move(*wr), joint, W2, shade=.5)
    add(sweep([wr + V((0, .02, 0)), wr + V((.0, -.09, .09)) * k, wr + V((.04, -.18, .05)) * k], [(.036, .036), (.025, .025), (.001, .001)], n=5), tip, W2, shade=.56)

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.04, .11)) * k
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for t in tips:
        add(sweep([finger(t, u) for u in (0, .30, .62, .88)], [(.034, .034), (.027, .027), (.019, .019), (.012, .012)], n=5), bone, W3, shade=.46)
        e, d = finger(t, .86), (finger(t, 1) - finger(t, .85)).normalized()
        add(sweep([e, e + d * .06 * k, e + d * .15 * k + V((0, 0, -.02))], [(.0135, .0135), (.0115, .0115), (.001, .001)], n=5), tip, W3, shade=.56)
    lines = [lambda u, t=t: finger(t, u) for t in tips] + [lambda u: wr.lerp(el, min(1, u * 1.6)) if u < .625 else el.lerp(root, (u - .625) / .375)]
    low = V((.3, .5, -.8)).normalized() * .034
    for i in range(4):
        A, B = lines[i], lines[i + 1]

        def memb(u, v, A=A, B=B, i=i):
            v = v * .90
            p = A(v).lerp(B(v), u)
            sag = S(math.pi * u)
            return p + (wr - p) * .28 * sag * v ** 4 + V((-.01, .02, -.075)) * sag * min(1, v * 1.3) + low * min(1, v * 4, max(0, (.9 - v) / .3)) * (min(1, .25 + u * 1.5) if i == 0 else 1)
        rim = 1 - .070 / max(.2, (A(.9) - A(0)).length)

        def wt(p, last=i == 3):
            if not last:
                return W3
            t = max(0, min(1, ((p - el).length) / max(1e-6, (wr - el).length)))
            q = max(0, min(1, (p - root).length / .30))
            return {W3: max(.01, t * q * .8), W2: max(.01, (1 - t) * q), chest: max(.01, 1 - q)}
        add(kit.patch(lambda u, v: memb(u, v * rim), 3, 4, .010, 0, out=(-.3, -.5, .8)), inner, wt, shade=.26 + .05 * (i % 2), angle=10)
        add(kit.patch(lambda u, v: memb(u, rim + (1 - rim) * v), 3, 1, .010, 0, out=(-.3, -.5, .8)), outer, wt, shade=.46, angle=10)
    def flank(v):
        """The skin grows out of the flank: its inner edge runs along the body, 1.5 cm deep."""
        o = s0.lerp(root, v)
        p, n = F.hit((.9, o.y, o.z), (-1, 0, 0))
        return (p - n * .015) if v > .12 else o.lerp(p, v / .12 * .9)

    def arm(u, v):
        e = max(0, 1 - u / .35)
        q = s0.lerp(el, u).lerp(root.lerp(el, u * .999), v) + V((0, 0, -.05)) * S(math.pi * u) * S(math.pi * v) + low * min(1, u * 4) * (1 - e)
        return q.lerp(flank(v), e) if e else q

    def aw(p):
        return {W1: max(.02, min(1, (p - root).length / .35)), chest: max(.02, 1 - (p - root).length / .35)}
    add(kit.patch(arm, 4, 4, .010, 0, out=(-.3, -.5, .8)), inner, aw, shade=.26, angle=10)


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


def tuft(F, p, n, d, L, W, T, color, w, lift=.35, shade=.45, tip=None, n_=4):
    """A lock of fur: broad at the root, one bend, a point that stands off by lift * L. tip = colour of the outer half."""
    p, n = V(p), V(n).normalized()
    d = (V(d) - n * V(d).dot(n)).normalized()
    a, m, e = p - d * W * .3 - n * T * .5, p + d * L * .48 + n * L * lift * .35, p + d * L + n * L * lift
    k = dict(angle=14, name="fur")
    if tip:
        F.b.add(sweep([a, m], [(W * .5, T), (W * .40, T * .72)], n=n_, up=tuple(n)), color, w, shade=shade, **k)
        F.b.add(sweep([m - (m - a) * .02, e], [(W * .40, T * .72), (.001, .001)], n=n_, up=tuple(n)), tip, w, shade=shade, **k)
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


def paint(F, a, z, w, color, n=4, bow=0.0, side=1, lift=.004, shade=.5):
    """A stroke of paint on the skin from a to z (points (y, z) beside the animal), pointed at both ends."""
    A, Z = V((0, *a)), V((0, *z))
    d = Z - A
    t = V((0, -d.z, d.y)).normalized()

    def fn(u, v):
        o = A + d * u + t * (bow * 4 * u * (1 - u) + (v - .5) * w * min(1, .25 + 3 * min(u, 1 - u)))
        p, nn = F.hit((side * .9, o.y, o.z), (-side, 0, 0))
        return p + nn * lift
    m = fn(.5, .5)
    F.b.add(kit.patch(fn, n, 1, .003, 0, out=(side, 0, 0), back=False), color, F.weight(m), shade=shade, angle=30, name="paint")
