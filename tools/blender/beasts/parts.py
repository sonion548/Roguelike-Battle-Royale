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
        return drop(hull([o + x * W * .36 * k, o - x * W * .36 * k, o + d * L * .45 + x * W * .5 * k, o + d * L * .45 - x * W * .5 * k, o + d * L * (.5 + .5 * k), o + n * t * .9, o + d * L * .48 + n * t * 1.2, o - n * T * .45,
                          o + d * L * .45 - n * T * .35]), n, -.35)
    if edge:
        b.add(body(1.0, T * .5, 0), edge, w, shade=shade + .04, angle=14, name=name)
        b.add(body(.78, T * .75, T * .38), color, w, shade=shade, angle=14, name=name)
    else:
        b.add(body(1.0, T, 0), color, w, shade=shade, angle=14, name=name)


def lay(F, a, z, W, T, color, w, edge=None, off=.0, side=1, **k):
    """A plate that follows the body from a to z (points beside the animal, x is ignored): it cannot hang off like a shield."""
    def at(q):
        return F.hit((side * .9, q[0], q[1]), (-side, 0, 0))
    (p, n), (q, m) = at(a), at(z)
    c, _ = at(((a[0] + z[0]) / 2, (a[1] + z[1]) / 2))
    d = q - p
    nn = (n + m).normalized()
    nn = (nn - d.normalized() * nn.dot(d.normalized())).normalized()
    bulge = max(0, (c - (p + q) / 2).dot(nn))
    plate(F.b, p + nn * (off + bulge * .7), nn, d, d.length, W, T, color, w, edge, lift=0, **k)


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
    add(sweep([s0 - V((.07, 0, .05)), s0.lerp(el, .40) + V((0, .02, .02)), el], [(.098, .105), (.062, .066), (.046, .048)], n=6), bone, W1, shade=.46)
    add(sweep([el, el.lerp(wr, .45) + V((0, -.03, 0)), wr], [(.050, .050), (.046, .048), (.042, .042)], n=6), bone, W2, shade=.46)
    add(ball(.060, .060, .060, 6, 4).move(*wr), joint, W2, shade=.5)
    add(sweep([wr + V((0, .02, 0)), wr + V((.0, -.09, .09)) * k, wr + V((.04, -.18, .05)) * k], [(.036, .036), (.025, .025), (.001, .001)], n=5), tip, W2, shade=.56)

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.04, .11)) * k
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for t in tips:
        add(sweep([finger(t, u) for u in (0, .30, .62, .88)], [(.034, .034), (.027, .027), (.019, .019), (.012, .012)], n=5), bone, W3, shade=.46)
        e, d = finger(t, .86), (finger(t, 1) - finger(t, .85)).normalized()
        add(sweep([e, e + d * .06 * k, e + d * .15 * k + V((0, 0, -.02))], [(.019, .019), (.014, .014), (.001, .001)], n=5), tip, W3, shade=.56)
    lines = [lambda u, t=t: finger(t, u) for t in tips] + [lambda u: wr.lerp(el, min(1, u * 1.6)) if u < .625 else el.lerp(root, (u - .625) / .375)]
    low = V((.004, .010, -.018))
    for i in range(4):
        A, B = lines[i], lines[i + 1]

        def memb(u, v, A=A, B=B):
            v = v * .96
            p = A(v).lerp(B(v), u)
            sag = S(math.pi * u)
            return p + (wr - p) * .28 * sag * v ** 4 + V((-.01, .02, -.05)) * sag * v + low
        g = kit.patch(memb, 3, 6, .010, 0, out=(-.3, -.5, .8))
        near = [sum((g.v[j] - A(0)).length for j in q) / len(q) for q in g.f]  # the last row between two fingers glows
        edge = [min((sum((g.v[j] for j in q), V((0, 0, 0))) / len(q) - memb(u / 6, 1)).length for u in range(7)) for q in g.f]
        g.tag = ["rim" if e < .105 * k and x > .2 * k else "" for x, e in zip(near, edge)]

        def wt(p, last=i == 3):
            if not last:
                return W3
            t = max(0, min(1, ((p - el).length) / max(1e-6, (wr - el).length)))
            q = max(0, min(1, (p - root).length / .30))
            return {W3: max(.01, t * q * .8), W2: max(.01, (1 - t) * q), chest: max(.01, 1 - q)}
        add(g, {"": inner, "rim": outer}, wt, shade={"": .26 + .05 * (i % 2), "rim": .46}, angle=10)
    add(kit.patch(lambda u, v: s0.lerp(el, u).lerp(root.lerp(el, u * .999), v) + V((0, 0, -.04)) * S(math.pi * u) * v + low, 3, 3, .010, 0, out=(-.3, -.5, .8)), inner, lambda p: {W1: max(.02, min(1, (p - root).length / .35)), chest: max(.02, 1 - (p - root).length / .35)},
        shade=.24, angle=10)
