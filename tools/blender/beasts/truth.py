"""True forms of the ten attack beasts: the same skeleton and movements, another model. All share one sign: the coat is charred, the Beastcaller's
paint burns, cracks glow in the skin and the eyes are white-hot. Each has one idea of its own that changes its outline."""
from mathutils.bvhtree import BVHTree

import canines
import dinos
import great
import hero
import small
import special
import winged
from parts import V, C, S, Geo, math, sweep, grow


class Skin:
    """The finished pet as a surface to build on: where a ray meets it, and which bones move that place."""

    def __init__(self, b, skip=("eye", "teeth", "claw", "glow", "strap", "fur", "furtip", "feather", "crest", "paint", "tail", "wing", "mark", "tooth", "ear")):
        self.b = b
        faces = [f for n, a, z in b.parts if n not in skip for f in b.f[a:z]]
        self.v, self.w, self.f = [p.copy() for p in b.v], [dict(w) for w in b.w], faces
        self.tree = BVHTree.FromPolygons(self.v, [tuple(f) for f in faces])

    def hit(self, origin, direction):
        p, n, i, _ = self.tree.ray_cast(V(origin), V(direction).normalized())
        if p is None:
            p, n, i, _ = self.tree.find_nearest(V(origin))
        d = V(direction)
        return p, -n if n.dot(d) > 0 else n

    def weight(self, p):
        _, _, i, _ = self.tree.find_nearest(V(p))
        best = min(self.f[i], key=lambda k: (self.v[k] - V(p)).length)
        return self.w[best]

    def top(self, x, y, z=4):
        return self.hit((x, y, z), (0, 0, -1))

    def side(self, y, z, s=1):
        return self.hit((s * 3, y, z), (-s, 0, 0))

    def front(self, x, z):
        return self.hit((x, -4, z), (0, 1, 0))


MID = {"e_fire": "e_ember", "e_gold": "e_fire", "e_cyan": "crystal_blue", "e_toxic": "toxic", "e_magenta": "cloth_pink", "e_ember": "rust"}


def recolour(b, new, only=None):
    for n, a, z in b.parts:
        if only is None or n in only:
            for i in range(a, z):
                b.col[i] = new.get(b.col[i], b.col[i])


def horn(K, p, d0, d1, L, r, base, tip, hot=.35, flat=1.0, bone=None, n=6, name="horn", sink=1.0, shade=.45, steps=5):
    """A horn, thorn or blade: leaves the skin along d0, ends along d1; the last `hot` of it has the colour of the tip. flat < 1 makes a blade (thin across x)."""
    p, d0, d1 = V(p), V(d0).normalized(), V(d1).normalized()
    w = bone or K.weight(p)
    pts, q = [p - d0 * r * sink], p.copy()
    for i in range(steps):
        pts.append(q.copy())
        q = q + d0.lerp(d1, (i + .5) / steps).normalized() * L / steps
    pts.append(q)
    m = len(pts) - 1
    size = [r * (1 - .92 * (i / m) ** 1.35) for i in range(m + 1)]
    size[-1] = .002
    side = V((1, 0, 0)) if flat != 1.0 else (d0.cross(d1) if d0.cross(d1).length > .01 else V((1, 0, 0)))
    up = side.normalized()
    cut = max(1, min(m - 1, round(m * (1 - hot))))
    ring = [(s, s * flat) for s in size]
    K.b.add(sweep(pts[:cut + 1], ring[:cut + 1], n=n, up=tuple(up)), base, w, shade=shade, angle=24, name=name)
    a = pts[cut] - (pts[cut] - pts[cut - 1]) * .02
    if tip in MID and base not in ("bone", "e_gold", "e_ember") and m - cut >= 2:  # dark, glowing, white-hot
        K.b.add(sweep([a, pts[cut + 1]], [ring[cut], ring[cut + 1]], n=n, up=tuple(up)), MID[tip], w, shade=.50, angle=24, name=name)
        a, cut = pts[cut + 1] - (pts[cut + 1] - pts[cut]) * .02, cut + 1
    K.b.add(sweep([a] + pts[cut + 1:], ring[cut:], n=n, up=tuple(up)), tip, w, shade=.55, angle=24, name=name)


def pair(K, x, y, d0, d1, *a, at=None, **k):
    """The same horn left and right, on top of the head or wherever `at(s)` says."""
    for s in (1, -1):
        p = at(s) if at else K.top(s * x, y)[0]
        horn(K, p, (s * d0[0], d0[1], d0[2]), (s * d1[0], d1[1], d1[2]), *a, **k)


def crack(K, rays, width, hot, dark="black", s=1):
    """A glowing crack: a jagged ribbon over the places where the rays (origin, direction) meet the skin."""
    at = [K.hit(V((s * o[0], o[1], o[2])), V((s * d[0], d[1], d[2]))) for o, d in rays]
    P, N = [p for p, _ in at], [n for _, n in at]
    m = len(P)
    for col, k, off in ((dark, 1.9, .004), (hot, 1.0, .011)):
        v, f = [], []
        for i in range(m):
            t = (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]).normalized()
            x = t.cross(N[i]).normalized()
            w = width * k * (0.12 if i in (0, m - 1) else (1.0, .62)[i % 2])
            v += [P[i] + x * w + N[i] * off, P[i] - x * w + N[i] * off]
        for i in range(m - 1):
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        g = Geo(v, f)
        q = g.f[0]
        if (g.v[q[1]] - g.v[q[0]]).cross(g.v[q[2]] - g.v[q[0]]).dot(N[0]) < 0:
            g = Geo(v, [tuple(reversed(q)) for q in f])
        K.b.add(g, col, lambda p: K.weight(p), shade=.5 if col == hot else .15, ao=0, occlude=False, angle=60, name="glow")


def flank(K, pts, width, hot, **k):
    """A crack on both flanks through (y, z) places."""
    for s in (1, -1):
        crack(K, [((3, y, z), (-1, 0, 0)) for y, z in pts], width, hot, s=s, **k)


def ridge(K, rows, base, tip, flat=.32, lean=.55, hot=.4, x=0.0, r=.20):
    """Blades along the back: (y, length) from the neck to the tail."""
    for y, L in rows:
        for s in ((1, -1) if x else (1,)):
            p, n = K.top(s * x, y)
            d = (n + V((s * .35 if x else 0, lean * .5, 0))).normalized()
            horn(K, p, d, d + V((0, lean, 0)), L, L * r, base, tip, hot=hot, flat=flat, n=6, name="crest")


def eyes(b, glow, brow="black", k=1.0):
    """The iris burns, the slit stays; a heavy brow over it makes the look fierce."""
    heads = {}
    for n, a, z in b.parts:
        if n == "eye":
            for i in range(a, z):
                if b.col[i] not in ("black", "e_white", "cloth_black", "stone_warm", "coal", "hair_white"):
                    b.col[i] = glow
                    for v in b.f[i]:
                        bone = max(b.w[v], key=b.w[v].get)
                        heads.setdefault((bone, b.v[v].x > 0 if bone == "Head" else n + str(a)), []).append(b.v[v].copy())
    if not brow:
        return
    for (bone, _), P in heads.items():
        c = sum(P, V((0, 0, 0))) / len(P)
        size = max((p - c).length for p in P)
        s = 1 if c.x > 0 else -1
        if bone not in ("Head",):
            continue
        q = [c + V((s * x, y, z)) * size * k for x, y, z in ((-.75, -1.7, .35), (.10, -.4, .72), (.55, .9, 1.25), (.75, 2.3, 2.2))]
        b.add(sweep(q, [(size * .45, size * .34), (size * .62, size * .42), (size * .50, size * .36), (.002, .002)], n=5, up=(0, 0, 1)), brow, bone, shade=.40, angle=16, name="horn")


def finish(b, name):
    b.name = name
    return b


CHAR = {"cloth_teal": "e_fire"}


def scrub_hound():
    """Thorn hound: the scrub on its neck has grown into a wreath of burning thorns, and its tail into a branch of them."""
    b = canines.scrub_hound()
    K = Skin(b)
    recolour(b, CHAR | {"leather": "cloth_black", "bark_dark": "coal", "straw": "e_ember", "cloth_cream": "leather_dark", "flesh": "e_ember", "petal_pink": "e_ember"})
    eyes(b, "e_fire")
    H, H1 = "coal", "e_fire"
    for y, z, L, rows in ((-.40, .95, .40, (0, 42, 84, 126)), (-.27, .84, .50, (21, 63, 105)), (-.13, .74, .38, (0, 42, 84))):
        for a in rows:
            for s in ((1,) if a == 0 else (1, -1)):
                q = math.radians(a) * s
                o = V((S(q), -.25, C(q))).normalized()
                p, n = K.hit(V((0, y, z)) + o * 1.2, -o)
                k = L * (1.0 if a < 60 else .72)
                horn(K, p - o * .03, o + V((0, .15, 0)), o + V((0, 1.1, .25)), k, k * .125, H, H1, hot=.42, name="crest")
    ridge(K, ((.02, .22), (.14, .19), (.26, .16), (.38, .13)), H, H1)
    for y, z, L in ((.66, .86, .22), (.76, .93, .26), (.85, 1.04, .28), (.93, 1.16, .24)):
        for a in (0, 90, 180, 270):
            q = math.radians(a + y * 300)
            o = V((S(q), -.5 * C(q), .8 * C(q))).normalized()
            horn(K, V((0, y, z)) + o * .03, o, o + V((0, .6, .8)), L, .026, H, H1, bone="Tail2", n=5, name="crest")
    for s in (1, -1):  # sabre teeth and a brow of bone
        horn(K, (s * .050, -.905, .955), (s * .15, -.10, -1), (s * .05, .35, -1), .15, .020, "bone", "bone", bone="Head", n=5, name="teeth")
    pair(K, .055, -.72, (.35, .2, 1), (.25, 1.2, .6), .24, .036, "bone", H1, bone="Head")
    flank(K, ((-.20, .86), (-.13, .76), (-.17, .69), (-.08, .60), (-.11, .52)), .016, "e_ember")
    flank(K, ((-.02, .78), (.05, .70), (.02, .64), (.12, .58)), .013, "e_ember")
    return finish(b, "scrub_hound_true")


def bristle_boar():
    """Furnace boar: its bristles are a wall of flame-tipped blades, its brow an anvil of iron, and it carries four tusks."""
    b = small.bristle_boar()
    K = Skin(b)
    recolour(b, CHAR | {"bark_dark": "coal", "leather": "bark_dark", "horn": "iron"})
    recolour(b, {"terracotta": "e_ember"}, ("fur", "furtip", "crest"))
    eyes(b, "e_fire")
    ridge(K, ((-.62, .30), (-.50, .40), (-.37, .50), (-.23, .54), (-.08, .50), (.07, .44), (.22, .37), (.36, .30), (.49, .22)), "coal", "e_fire", lean=.75, hot=.45, r=.13)
    ridge(K, ((-.42, .26), (-.27, .30), (-.11, .30), (.05, .26), (.21, .22), (.36, .18)), "coal", "e_ember", lean=.8, x=.13, r=.14)
    nose = min((p for p in K.v), key=lambda p: p.y)
    y0, z0 = nose.y, nose.z
    for dy, L, r, out in ((.13, .44, .046, .9), (.27, .34, .040, 1.25)):
        for s in (1, -1):
            p, n = K.side(y0 + dy, z0 - .05, s)
            horn(K, p - n * .02, (s * out, -.75, -.05), (s * .05, -.45, 1.5), L, r, "bone", "e_gold", hot=.25, bone="Head", name="horn")
    for i, dy in enumerate((.20, .30, .40)):  # the brow
        p, n = K.top(0, y0 + dy)
        horn(K, p - V((0, 0, .02)), n + V((0, -.3, 0)), n + V((0, .9, 0)), .13 + .05 * i, .055, "iron", "e_ember", hot=.3, bone="Head")
    flank(K, ((-.40, .95), (-.32, .84), (-.36, .75), (-.24, .64), (-.28, .55)), .020, "e_ember")
    flank(K, ((-.12, .92), (-.04, .82), (-.09, .74), (.06, .64), (.03, .56)), .018, "e_fire")
    return finish(b, "bristle_boar_true")


def marsh_lynx():
    """Night lynx: sabre teeth down to the chest, blades on the elbows, and a long tail of fire where the stump was."""
    b = small.marsh_lynx()
    K = Skin(b)
    recolour(b, CHAR | {"stone_warm": "slate", "bark_dark": "black", "cloth_cream": "stone_dark", "dirt": "coal", "flesh": "e_ember"})
    recolour(b, {"black": "e_ember"}, ("paint",))
    eyes(b, "e_fire", k=.62)
    nose = min((p for p in K.v), key=lambda p: p.y)
    y0, z0 = nose.y, nose.z
    for s in (1, -1):
        horn(K, (s * .062, y0 + .075, z0 - .045), (s * .12, -.12, -1), (s * .02, .30, -1), .30, .030, "bone", "bone", bone="Head", flat=.7, name="teeth")
        for z, L in ((.42, .26), (.50, .20)):
            p, n = K.hit((s * .16, 1.0, z), (0, -1, 0)) if False else K.hit((s * .16, .12, z), (0, -1, 0))
            horn(K, p, (s * .25, 1, .15), (s * .15, .8, .9), L, .036, "coal", "e_fire", flat=.5, name="crest")
    ridge(K, ((-.40, .20), (-.28, .27), (-.15, .30), (-.02, .27), (.11, .23), (.24, .19), (.36, .15)), "black", "e_ember", lean=.8, r=.17)
    pair(K, .115, y0 + .30, (.55, .25, 1), (.35, 1.0, .9), .30, .042, "coal", "e_fire", bone="Head")
    tail = max((p for p in K.v), key=lambda p: p.y)
    w = K.weight(tail)
    pts = [tail + V(q) for q in ((0, -.12, -.05), (0, .08, .02), (0, .26, .02), (0, .42, .12), (0, .50, .28), (0, .48, .44))]
    b.add(sweep(pts, [.050, .052, .046, .040, .034, .020], n=7), "slate", w, shade=.4, angle=24, name="crest")
    for i, (a, L) in enumerate(((1, .16), (2, .20), (3, .24), (4, .28), (5, .34))):
        d = (pts[a] - pts[a - 1]).normalized()
        for k in (-1, 0, 1):
            horn(K, pts[a], d + V((k * .8, .1, .5)), d + V((k * .2, -.2 if a > 3 else .3, 1.2)), L * (1 if k == 0 else .8), .034, "e_ember", "e_gold", bone=w, n=5, name="crest")
    flank(K, ((-.28, .92), (-.20, .82), (-.25, .74), (-.15, .64)), .015, "e_ember")
    return finish(b, "marsh_lynx_true")


def yap_jackal():
    """Tomb jackal: a collar of gold blades stands round its head like the sun, and its ribs glow."""
    b = small.yap_jackal()
    K = Skin(b)
    recolour(b, CHAR | {"terracotta": "coal", "cloth_black": "black", "cloth_cream": "slate", "ash": "gold", "flesh": "e_ember", "petal_pink": "e_ember"})
    eyes(b, "e_fire")
    nose = min((p for p in K.v), key=lambda p: p.y)
    c = V((0, y_neck(K, nose, .50), nose.z + .02))
    for i in range(13):  # the sun behind its head
        a = -118 + 236 * i / 12
        q = math.radians(a)
        o = V((S(q), .22, C(q))).normalized()
        L = .46 if i % 2 == 0 else .33
        horn(K, c + o * .07, o, o + V((0, .28, 0)), L, .050, "gold", "e_gold", hot=.38, bone="Neck" if abs(a) > 100 else "Head", n=6, name="crest")
    ridge(K, ((-.16, .22), (-.04, .24), (.08, .22), (.20, .18), (.32, .14)), "gold", "e_gold", lean=.9, r=.17)
    for y, z in ((-.20, .84), (-.10, .82), (0, .80), (.10, .79)):
        flank(K, ((y, z), (y + .035, z - .07), (y + .030, z - .14), (y - .005, z - .20)), .014, "e_fire")
    for s in (1, -1):
        horn(K, (s * .036, nose.y + .07, nose.z - .035), (s * .15, -.1, -1), (0, .4, -1), .12, .017, "bone", "bone", bone="Head", n=5, name="teeth")
    tail = max((p for p in K.v), key=lambda p: p.y)
    for k in range(-2, 3):
        horn(K, tail + V((0, -.16, .08)), (k * .30, 1, -.1), (k * .15, 1, .5), .34 - .05 * abs(k), .034, "gold", "e_gold", n=5, name="crest")
    return finish(b, "yap_jackal_true")


def y_neck(K, nose, back):
    return nose.y + back


def twin_adders():
    """Crowned cobras: each head carries a wide burning hood and a crown of horns."""
    b = special.twin_adders()
    K = Skin(b)
    recolour(b, CHAR | {"toxic": "pine_dark", "cloth_cream": "coal", "cloth_purple": "cloth_navy", "hair_white": "crystal_violet"})
    eyes(b, "e_fire", None)
    M = b.joints["left"]
    neck, _ = special.adder_line()
    hood(b, K, [M @ p for p in neck])
    return finish(b, "twin_adders_true")


def hood(b, K, neck):
    h, n2 = neck[-1], neck[-2]
    up = (h - n2).normalized()
    for s, side, skin, glow in ((1, "Left", "pine_dark", "e_toxic"), (-1, "Right", "cloth_navy", "e_magenta")):
        m = lambda p: V((s * p.x, p.y, p.z))  # noqa: E731
        c = m(h) + V((0, .03, -.10))
        prof = [(-1.25, .05), (-.85, .22), (-.35, .33), (.05, .34), (.40, .26), (.75, .11)]
        rows = []
        for u, wide in prof:
            y = .02 + .05 * u * u
            rows.append([c + V((x * wide, y - .10 * abs(x) ** 2 * wide / .30, u * .27)) for x in ((-1, -.55, 0, .30, .52) if s < 0 else (-.52, -.30, 0, .55, 1))])  # narrow towards the other snake
        back = [[p + V((0, .035, 0)) for p in r] for r in rows]
        v = [p for r in rows for p in r] + [p for r in back for p in r]
        k, f, R = 5, [], len(rows)
        o = R * k
        for i in range(R - 1):
            for j in range(k - 1):
                a = i * k + j
                f += [(a, a + 1, a + k + 1, a + k), (o + a + 1, o + a, o + a + k, o + a + k + 1)]
            f += [(i * k, i * k + k, o + i * k + k, o + i * k), (i * k + k - 1, o + i * k + k - 1, o + i * k + 2 * k - 1, i * k + 2 * k - 1)]
        f += [tuple([j + 1, j, o + j, o + j + 1]) for j in range(k - 1)] + [tuple([(R - 1) * k + j, (R - 1) * k + j + 1, o + (R - 1) * k + j + 1, o + (R - 1) * k + j]) for j in range(k - 1)]
        b.add(Geo(v, f), skin, side + "Neck3", shade=.46, angle=18, name="hood")
        for x in (s,):  # an eye of light on the outer half, seen from the front and from behind
            for q, y in ((-.012, -1), (.050, 1)):
                e = c + V((x * .165, .005 + q, .02))
                pts = [e + V((.066 * C(t), y * .006, .092 * S(t))) for t in [math.tau * i / 8 for i in range(8)]]
                b.add(Geo(pts, [tuple(range(8)) if y > 0 else tuple(reversed(range(8)))]), glow, side + "Neck3", ao=0, occlude=False, angle=60, name="glow")
        for i, a in enumerate((-62, -31, 0, 31, 62)):  # the crown
            t = math.radians(a)
            horn(K, m(h) + V((.05 * S(t), .02, .035)), (S(t) * .8, .35, C(t)), (S(t) * .5, 1.0, C(t)), .27 if i % 2 == 0 else .19, .026, "coal", glow, bone=side + "Head", n=5)
        for x in (-1, 1):  # longer fangs
            horn(K, m(h) + V((x * .035, -.17, -.02)), (0, -.2, -1), (0, .5, -1), .095, .011, "bone", "bone", bone=side + "Head", n=4, name="teeth")


def domehead():
    """Volcano skull: the dome has burst open and glows, ram's horns curl round it."""
    b = dinos.domehead()
    K = Skin(b)
    recolour(b, CHAR | {"pine": "coal", "pine_dark": "cloth_black", "sand": "rust", "horn": "stone_dark", "terracotta": "e_ember"})
    eyes(b, "e_fire")
    top = max((p for p in K.v if p.y < -.3), key=lambda p: p.z)
    x0, y0, z0 = 0, top.y, top.z
    for a in range(0, 360, 60):  # cracks from the crater down
        q = math.radians(a + 20)
        o = V((S(q), C(q), 0))
        crack(K, [((o.x * r + (j % 2) * .02, y0 + o.y * r + (j % 2) * .02, 4), (0, 0, -1)) for j, r in enumerate((.05, .09, .13, .17, .205))], .026, "e_fire")
    for i in range(7):  # the rim of the crater
        q = math.tau * i / 7
        o = V((S(q), C(q), 0))
        p, _ = K.top(o.x * .085, y0 + o.y * .085)
        horn(K, p - V((0, 0, .02)), o * .5 + V((0, 0, 1)), o * .9 + V((0, .2, 1)), .17 if i % 2 else .26, .050, "stone_dark", "e_gold", hot=.5, bone="Head", n=5)
    for s in (1, -1):  # ram's horns: back, down, forward and out again
        c = K.side(y0 + .04, z0 - .20, s)[0]
        pts, m = [], 11
        for i in range(m):
            t = math.radians(100 - 330 * i / (m - 1))
            r = .235 - .115 * i / (m - 1)
            pts.append(c + V((s * (.02 + .16 * i / (m - 1)), .16 + r * C(t), r * S(t) - .08)))
        size = [.082 * (1 - .85 * (i / (m - 1)) ** 1.6) for i in range(m)]
        b.add(sweep(pts[:8], size[:8], n=7, up=(1, 0, 0)), "bone", "Head", shade=.42, angle=24, name="horn")
        b.add(sweep(pts[7:], size[7:], n=7, up=(1, 0, 0)), "e_fire", "Head", shade=.55, angle=24, name="horn")
    ridge(K, ((-.30, .20), (-.16, .26), (-.02, .29), (.12, .27), (.27, .24), (.43, .20), (.60, .17), (.78, .13), (.95, .10)), "stone_dark", "e_ember", lean=.7, r=.22)
    flank(K, ((-.24, .84), (-.15, .74), (-.19, .66), (-.08, .58)), .018, "e_ember")
    flank(K, ((.42, .82), (.55, .84), (.62, .80), (.78, .88)), .013, "e_ember")
    return finish(b, "domehead_true")


def ember_drake():
    """Molten drake: armour of cooled lava with the melt showing through, blades along the back, a burning horn on the nose."""
    b = hero.ember_drake()
    K = Skin(b)
    recolour(b, {"cloth_crimson": "cloth_black", "cloth_red": "rust", "coal": "black"}, ("body", "plate"))
    recolour(b, {"cloth_orange": "e_ember", "gold": "e_fire", "sand": "e_ember"}, ("wing", "scute", "horn"))
    eyes(b, "e_fire")
    ridge(K, ((-.42, .24), (-.29, .34), (-.15, .40), (-.01, .42), (.13, .40), (.28, .35), (.44, .30), (.62, .25), (.82, .20), (1.02, .15)), "black", "e_fire", lean=.8, hot=.5, r=.20)
    nose = min((p for p in K.v if p.z > 1.0), key=lambda p: p.y)
    for dy, L in ((.10, .34), (.21, .22)):
        p, n = K.top(0, nose.y + dy)
        horn(K, p, (0, -.35, 1), (0, .8, 1), L, .055, "black", "e_gold", hot=.5, bone="Head")
    for s in (1, -1):  # spikes on cheek and shoulder
        for y, z, L in ((-.80, 1.12, .20), (-.74, 1.22, .24)):
            p, n = K.side(y, z, s)
            horn(K, p - n * .02, (s * .9, .5, .0), (s * .35, 1.3, .25), L, .034, "bone", "e_fire", bone="Head")
        for y, z, L in ((-.30, .98, .40), (-.17, .94, .32), (.40, .86, .30), (.50, .80, .24)):
            p, n = K.side(y, z, s)
            horn(K, p - n * .02, (s * 1, .2, .55), (s * .4, 1, .9), L, .060, "black", "e_fire", hot=.45)
    flank(K, ((-.50, .84), (-.43, .74), (-.47, .66), (-.38, .57)), .024, "e_fire")
    flank(K, ((-.02, .84), (.08, .74), (.03, .65), (.16, .56)), .022, "e_ember")
    flank(K, ((.28, .84), (.38, .74), (.33, .64), (.44, .54)), .022, "e_ember")
    return finish(b, "ember_drake_true")


def glass_raptor():
    """Shatter raptor: a sail of splintered crystal over its back, blades on its arms, a spear of glass on its brow."""
    b = dinos.glass_raptor()
    K = Skin(b)
    recolour(b, {"cloth_navy": "cloth_black", "cloth_black": "black", "slate": "cloth_navy"})
    eyes(b, "e_cyan")
    G, H = "crystal_blue", "e_cyan"
    for y, L, a in ((-.34, .30, -8), (-.24, .46, 6), (-.12, .60, -5), (.02, .66, 7), (.16, .56, -7), (.30, .46, 6), (.45, .36, -6), (.62, .28, 5), (.80, .22, -4)):
        p, n = K.top(0, y)
        q = math.radians(a)
        d = V((S(q), .30, 1)).normalized()
        shard(b, K, p - d * .04, d, L, L * .155, G, H)
        for s in (1, -1):
            p, n = K.top(s * .06, y + .05)
            shard(b, K, p - d * .03, V((s * .55, .45, 1)), L * .5, L * .085, "crystal_blue", "e_blue")
    head = min((p for p in K.v if p.z > .9), key=lambda p: p.y)
    p, _ = K.top(0, head.y + .24)
    shard(b, K, p - V((0, 0, .02)), V((0, -.25, 1)), .34, .055, G, H, bone="Head")
    for s in (1, -1):
        p, _ = K.top(s * .045, head.y + .31)
        shard(b, K, p, V((s * .45, .35, 1)), .30, .045, G, H, bone="Head")
        p, _ = K.top(s * .06, head.y + .38)
        shard(b, K, p, V((s * .8, .7, .8)), .24, .040, G, "e_blue", bone="Head")
        hand = "Left" if s > 0 else "Right"
        for y, z, L in ((-.36, .66, .34), (-.31, .68, .26)):
            p, _ = K.hit((s * 1.0, y, z), (-1 * s, 0, 0))
            shard(b, K, p, V((s * .7, .9, .30)), L, .045, G, H, bone=hand + "LowerArm")
    flank(K, ((-.20, .80), (-.12, .72), (-.16, .64), (-.05, .57)), .015, H)
    flank(K, ((.40, .82), (.52, .84), (.62, .82), (.75, .86)), .012, H)
    return finish(b, "glass_raptor_true")


def shard(b, K, p, d, L, r, base, tip, bone=None):
    """A crystal: six-sided, widest at two fifths of its length, with a slanting point that shines."""
    p, d = V(p), V(d).normalized()
    w = bone or K.weight(p)
    m, e = p + d * L * .45, p + d * L * .72
    b.add(sweep([p, m, e], [(r * .62, r * .45), (r, r * .62), (r * .62, r * .40)], n=6, up=(1, 0, 0)), base, w, shade=.60, angle=10, name="crest")
    b.add(sweep([e - d * L * .01, p + d * L + V((0, r * .4, 0))], [(r * .62, r * .40), (.002, .002)], n=6, up=(1, 0, 0)), tip, w, shade=.65, angle=10, name="crest")


def storm_griffin():
    """Tempest griffin: a mane of storm-dark blades, antlers of lightning, and bolts for a tail."""
    b = winged.storm_griffin()
    K = Skin(b)
    recolour(b, {"cloth_teal": "e_gold", "sand": "cloth_navy", "cloth_cream": "coal", "slate": "cloth_black", "ash": "cloth_navy", "hair_white": "crystal_blue"}, [n for n, _, _ in b.parts if n != "eye"])
    eyes(b, "e_gold")
    beak = min((p for p in K.v if p.z > 1.0), key=lambda p: p.y)
    for s in (1, -1):  # antlers like lightning: they turn sharply, twice, and fork
        p = K.top(s * .06, beak.y + .24)[0]
        q = [V((0, 0, -.03)), V((s * .16, .10, .16)), V((s * .11, .20, .20)), V((s * .30, .32, .42)), V((s * .24, .40, .44)), V((s * .40, .56, .74))]
        b.add(sweep([p + k for k in q], [.034, .032, .030, .026, .022, .002], n=5, up=(0, 1, 0)), "e_gold", "Head", shade=.6, angle=12, name="horn")
        for i, d, L in ((1, (s * 1, -.1, .5), .15), (3, (s * 1, 0, .45), .19), (3, (-s * .1, .3, 1), .20)):
            horn(K, p + q[i], d, d, L, .022, "e_gold", "e_white", bone="Head", n=5, steps=2)
    for y, z, L, rows in ((-.46, 1.12, .30, (30, 75, 120, 165)), (-.36, 1.00, .38, (0, 45, 90, 135)), (-.24, .90, .36, (25, 70))):
        for a in rows:
            for s in ((1,) if a == 0 else (1, -1)):
                q = math.radians(a) * s
                o = V((S(q), -.35, C(q))).normalized()
                p, _ = K.hit(V((0, y, z)) + o, -o)
                horn(K, p - o * .03, o + V((0, .5, 0)), o + V((0, 1.7, -.1)), L, L * .14, "cloth_navy", "e_cyan", hot=.3, flat=.45, name="crest")
    ridge(K, ((.10, .20), (.22, .20), (.34, .18), (.46, .15)), "cloth_navy", "e_gold", lean=.9)
    tail = max((p for p in K.v if abs(p.x) < .12), key=lambda p: p.y)
    w = K.weight(tail)
    t = [tail + V(q) for q in ((0, -.10, 0), (0, .10, .16), (0, .13, .06), (0, .34, .30), (0, .36, .20), (0, .56, .50))]
    b.add(sweep(t, [.030, .044, .040, .046, .040, .002], n=5, up=(1, 0, 0)), "e_gold", w, shade=.6, angle=12, name="crest")
    flank(K, ((-.28, .92), (-.18, .84), (-.23, .76), (-.12, .68)), .015, "e_gold")
    flank(K, ((.08, .92), (.17, .84), (.12, .78), (.22, .70)), .014, "e_gold")
    return finish(b, "storm_griffin_true")


def hydra():
    """Plague hydra: every head wears a crown of horns, and the poison shines through its hide."""
    b = great.hydra()
    K = Skin(b)
    recolour(b, {"cloth_teal": "e_toxic", "pine_dark": "cloth_black", "coal": "black"})
    recolour(b, {"toxic": "pine_dark"}, ("body", "tail", "crest"))
    eyes(b, "e_toxic")
    T = "e_toxic"
    for name, top, x0 in (("Head", great.NECKS[""][2], 0), ("LeftHead", great.NECKS["Left"][2], 1), ("RightHead", great.NECKS["Left"][2], -1)):
        c = V((top[0] * (x0 or 1), top[1], top[2]))
        f = V((.41 * x0, -.91, 0)).normalized()
        r = V((-f.y, f.x, 0))
        for a, L in ((-70, .28), (-38, .36), (-12, .44), (12, .44), (38, .36), (70, .28)):
            q = math.radians(a)
            o = r * S(q) + V((0, 0, 1)) * C(q)
            g = c + f * .10 + V((0, 0, .04))
            p, _ = K.hit(g + o * .6, -o)
            horn(K, p - o * .02, o - f * .4, o * .55 - f * 1.3 + V((0, 0, .25)), L, .036, "bone", T, hot=.35, bone=name, n=6)
        g, _ = K.hit(c + f * .42 + V((0, 0, .8)), (0, 0, -1))
        horn(K, g, V((0, 0, 1)) + f * .3, V((0, 0, 1)) - f * .8, .17, .032, "bone", T, hot=.4, bone=name)
    ridge(K, ((-.22, .40), (-.08, .52), (.07, .58), (.22, .54), (.37, .46), (.53, .36), (.70, .28), (.88, .20)), "black", T, lean=.8, hot=.42, r=.15)
    for y, z, L in ((-.20, .86, .24), (-.02, .88, .26), (.18, .86, .24), (.38, .82, .20)):
        for s in (1, -1):
            p, n = K.side(y, z, s)
            horn(K, p - n * .03, (s * 1, .2, .6), (s * .5, 1, .8), L, .046, "bone", T, hot=.3)
    flank(K, ((-.30, .74), (-.20, .66), (-.25, .57), (-.12, .48)), .022, T)
    flank(K, ((-.02, .72), (.08, .62), (.03, .54), (.16, .46)), .020, T)
    return finish(b, "hydra_true")


TRUE = {f.__name__ + "_true": f for f in (scrub_hound, bristle_boar, marsh_lynx, yap_jackal, twin_adders, domehead, ember_drake, glass_raptor, storm_griffin, hydra)}
