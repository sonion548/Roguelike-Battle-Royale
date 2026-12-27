"""The Beastcaller: lean and barefoot, a carved wooden mask with antlers, a mantle of fur and feathers, a crooked staff with a horn."""
import math

import clips
import kit
from humanoid import *  # noqa: F401,F403
from kit import Builder, ball, hull, lathe, lerp, loft, patch, shell, smooth, sweep
from mathutils import Matrix, Vector as V

SKIN, HIDE, DARK, CLOTH, FUR, PALE, BONE, OCHRE, WOOD = "skin_3", "leather", "leather_dark", "moss", "fur_brown", "bark_pale", "bone", "thatch", "bark_pale"
S, C, rad = math.sin, math.cos, math.radians


def staff(b, B):
    """A grown branch: bent, thicker at the top, rolled into a hook from which the horn hangs. The hand holds it at height 0."""
    M = B.weapon_matrix("Right")

    def put(g, c, **k):
        b.add(g.xf(M), c, "WeaponRight", name="weapon", **k)
    pts = [(0, 0, -.86), (0, .018, -.62), (0, -.012, -.34), (0, .006, -.10), (0, 0, .10), (0, .022, .34), (0, -.006, .56), (0, .030, .74), (0, .010, .90), (0, -.075, 1.00), (0, -.180, .985), (0, -.235, .895), (0, -.205, .810)]
    r = [.013, .018, .020, .021, .021, .023, .026, .030, .033, .031, .026, .021, .008]
    put(sweep(pts, r, n=6, up=(1, 0, 0), sub=1), "bark", angle=26, shade=.52)
    for z, y in ((-.47, .004), (.45, .012)):  # cut twigs
        put(sweep([(0, y, z), (.030, y + .020, z + .030), (.050, y + .026, z + .062)], [.014, .011, .008], n=5), "bark", angle=20, shade=.56)
    for i in range(5):  # hide grip
        z = -.085 + i * .042
        put(lathe([(.024, z - .020), (.029, z), (.024, z + .020)], 7, closed=True), DARK if i % 2 else HIDE, angle=30, shade=.5)
    for z, c in ((.615, OCHRE), (.665, BONE), (.715, OCHRE)):
        put(lathe([(.030, z - .017), (.036, z), (.030, z + .017)], 7, closed=True).move(0, .012, 0), c, angle=30, shade=.55)
    # moss that grows in the bend
    put(hull([(x * .040, .034 + y * .024, .82 + z * .075) for x, y, z in ((1, 0, 0), (-1, 0, 0), (0, 1, .2), (0, -.6, 0), (.5, .5, 1), (-.5, .5, 1), (.4, .3, -1), (-.4, .2, -1))]), CLOTH, angle=10, shade=.26)
    # the horn on two cords
    for y in (-.150, -.235):
        put(sweep([(0, y, .985 if y > -.2 else .90), (0, y - .004, .70 if y > -.2 else .672)], [.0045, .0045], n=4), DARK, shade=.4)
    horn = [(0, -.100, .705), (0, -.165, .668), (0, -.232, .672), (0, -.290, .715), (0, -.318, .782)]
    put(sweep(horn, [.047, .038, .029, .018, .003], n=8, up=(1, 0, 0), sub=1), BONE, angle=30, shade=.52)
    put(sweep([(0, -.084, .716), (0, -.108, .700)], [.050, .046], n=8, up=(1, 0, 0), dome=0), "bronze", angle=30, shade=.5)
    put(sweep([(0, -.092, .711), (0, -.0815, .7175)], [.036, .036], n=8, up=(1, 0, 0), dome=0), "black", angle=30, shade=.3)
    # two feathers behind
    for a, L in ((-14, .20), (12, .16)):
        put(feather(L, .046, .006, .02).rot("X", 180).rot("X", a).move(0, .048, .610), {"": CLOTH if a < 0 else "cloth_cream", "tip": DARK, "back": DARK}, angle=10, shade=.5)


def antler(b, H, s):
    """One main beam that swings out and forward, four tines, flat and faceted like carved wood."""
    def P(x, y, z):
        return V((s * x, y, z)) + H
    beam = [P(.060, -.020, .285), P(.120, .030, .365), (P(.215, .050, .440)), P(.290, .010, .535), P(.300, -.075, .640), P(.255, -.130, .735)]
    b.add(sweep(beam, [(.030, .027), (.027, .023), (.026, .020), (.024, .018), (.018, .014), (.003, .003)], n=5, up=(0, -1, 0), sub=1, dome=0), WOOD, "Head", name="antler", angle=8, shade=.56, grad=("z", -.10, .14))
    for a, m, e, r in (((.095, .010, .335), (.120, -.080, .385), (.112, -.140, .470), .018), ((.200, .048, .425), (.270, .085, .470), (.345, .080, .560), .018),
                       ((.292, .000, .550), (.365, .010, .610), (.395, -.030, .710), .017), ((.300, -.060, .620), (.240, -.030, .690), (.205, -.030, .780), .014)):
        b.add(sweep([P(*a), P(*m), P(*e)], [(r, r * .85), (r * .80, r * .66), (.002, .002)], n=5, up=(0, -1, 0)), WOOD, "Head", name="antler", angle=24, shade=.58, grad=("z", -.06, .10))
    # wrapped root and a cord with charms
    b.add(sweep([P(.056, -.022, .278), P(.092, .008, .325)], [.036, .034], n=6, dome=0), DARK, "Head", name="antler", angle=8, shade=.5)
    b.add(sweep([P(.108, .022, .350), P(.128, .034, .370)], [.033, .032], n=7), OCHRE, "Head", name="antler", angle=30, shade=.5)
    q = P(.285, .012, .520)
    b.add(sweep([q, q - V((0, 0, .110))], [.0035, .0035], n=4), DARK, "Head", name="antler", shade=.4)
    b.add(kit.rock(3, .013, .013, .013, n=8, bevel=0).move(*(q - V((0, 0, .070)))), OCHRE, "Head", name="antler", angle=0, shade=.55)
    b.add(sweep([q - V((0, 0, .100)), q - V((0, 0, .135)), q - V((0, 0, .185))], [.010, .0105, .001], n=5), BONE, "Head", name="antler", angle=20, shade=.6)


def mask(b, H):
    H = H + V((0, -.012, -.006))
    """A long wooden face: heavy brow, narrow lit eyes, a ridge for a nose, no mouth. Cut in planes, painted in ochre and bone."""
    # outline half: (x, z) of rows from the brow to the chin with the depth of the middle and of the edge
    rows = [(.345, .058, -.118, -.080), (.285, .110, -.160, -.070), (.215, .128, -.182, -.050), (.150, .120, -.184, -.046), (.085, .102, -.180, -.050), (.020, .078, -.174, -.062), (-.045, .052, -.164, -.082), (-.095, .032, -.150, -.110)]

    def at(u, v):  # u -1..1 across, v 0..1 down
        x = v * (len(rows) - 1)
        i = min(len(rows) - 2, int(x))
        z, w, mid, edge = (lerp(p, q, x - i) for p, q in zip(rows[i], rows[i + 1]))
        return V((u * w, lerp(mid, edge, abs(u) ** 1.7), z)) + H
    b.add(patch(lambda u, v: at(2 * u - 1, v), 6, 8, .016, 0, away=tuple(H + V((0, .05, .13))), back=True), {"": WOOD, "side": "bark", "back": "bark_dark"}, "Head", name="mask", angle=16, shade={"": .58, "side": .45, "back": .3}, grad=("z", -.10, .12))
    f = lambda x, z, o=0: V((x, 0, z)) + V((0, _depth(rows, x, z) - o, 0)) + H  # noqa: E731
    for s in (1, -1):
        # brow: one heavy block, low at the nose
        b.add(hull([f(s * .010, .214, .026), f(s * .016, .184, .034), f(s * .060, .196, .030), f(s * .112, .232, .012), f(s * .106, .256, .006), f(s * .020, .250, .016), f(s * .010, .214, -.01), f(s * .106, .240, -.012)]), "bark", "Head", name="mask", angle=18, shade=.52)
        # eye: a dark socket with a thin light in it
        eye = [(.022, .172), (.048, .184), (.090, .204), (.096, .188), (.070, .162), (.038, .154)]
        b.add(hull([f(s * x, z, o) for x, z in eye for o in (.004, -.012)]), "black", "Head", name="mask", angle=20, shade=.3)
        lit = [(.036, .169), (.062, .182), (.080, .189), (.066, .171), (.046, .163)]
        b.add(hull([f(s * x, z, o) for x, z in lit for o in (.009, -.004)]), "e_yellow", "Head", name="mask", angle=20, shade=.6)
        # paint: two ochre strokes under each eye and a bone stroke on the cheek edge
        for (x0, z0), (x1, z1), w, c in (((.046, .138), (.034, .034), .017, OCHRE), ((.076, .142), (.058, .056), .014, "white")):
            n = 4

            def fn(u, v, x0=x0, z0=z0, x1=x1, z1=z1, w=w):
                k = w * min(1, .35 + 2.6 * min(v, 1 - v))
                return f(s * (lerp(x0, x1, v) + (u - .5) * k), lerp(z0, z1, v), .0045)
            b.add(patch(fn, 1, n, .006, 0, out=(0, -1, 0)), c, "Head", name="mask", angle=30, shade=.55)
    # nose ridge, bone teeth along the chin
    b.add(hull([f(.012, .212, .018), f(-.012, .212, .018), f(.020, .085, .008), f(-.020, .085, .008), f(0, .082, .042), f(0, .200, .032), f(.016, .072, 0), f(-.016, .072, 0)]), "bark", "Head", name="mask", angle=18, shade=.58)
    for s in (1, -1):
        for x, z in ((.012, -.050), (.032, -.026), (.050, .006)):
            p = f(s * x, z, .004)
            b.add(sweep([p + V((0, .004, .024)), p, p + V((0, -.004, -.036))], [.0085, .0085, .001], n=5), BONE, "Head", name="mask", angle=16, shade=.6)


def _depth(rows, x, z):
    i = next((i for i in range(len(rows) - 1) if z >= rows[i + 1][0]), len(rows) - 2)
    t = (rows[i][0] - z) / (rows[i][0] - rows[i + 1][0])
    w, mid, edge = (lerp(p, q, t) for p, q in zip(rows[i][1:], rows[i + 1][1:]))
    return lerp(mid, edge, min(1, abs(x) / max(w, .001)) ** 1.7)


def bare_foot(b, B):
    o, k = B["LeftFoot"], B.foot_s
    rows = [(.075, .026, .062), (.058, .036, .100), (.015, .038, .118), (-.040, .042, .092), (-.090, .050, .062), (-.128, .052, .044)]
    g = stitch([[V((o.x + x * w, y * k, .004 + z * t)) for x, z in ((-.80, 0), (-1, .35), (-.75, .8), (-.25, 1), (.35, 1), (.85, .75), (1, .3), (.80, 0))] for y, w, t in rows])
    b.add(g, SKIN, B.w_foot, shade=.48, mirror=True, name="foot", angle=50)
    for x, L, r in ((-.036, .066, .0165), (-.012, .062, .0125), (.009, .054, .0118), (.028, .045, .0110), (.044, .034, .0100)):
        y = -.118 * k
        b.add(sweep([(o.x + x * .92, y, .024), (o.x + x, y - L * .55, .023), (o.x + x * 1.02, y - L, .013)], [(r, r * 1.05), (r, r), (r * .7, r * .7)], n=5, up=(0, 0, 1), dome=.6), SKIN, B.w_foot, shade=.50, mirror=True, name="foot", angle=50)


def fluff(b, p, d, n, L, w, t, c, wt, tip=None, lift=.25, shade=.45, name="mantle"):
    """A thick lock: root, bend, point. The outer part may have another colour."""
    p, d, n = V(p), V(d).normalized(), V(n).normalized()
    a, m, e = p - d * L * .10 - n * t * .4, p + d * L * .52 + n * L * lift * .45, p + d * L + n * L * lift
    k = dict(name=name, angle=16)
    if tip:
        q = m.lerp(e, .25)
        b.add(sweep([a, m, q], [(w * .5, t), (w * .42, t * .8), (w * .31, t * .6)], n=4, up=tuple(n)), c, wt, shade=shade, **k)
        b.add(sweep([q - (q - m) * .05, e], [(w * .31, t * .6), (.001, .001)], n=4, up=tuple(n)), tip, wt, shade=shade + .06, **k)
    else:
        b.add(sweep([a, m, e], [(w * .5, t), (w * .42, t * .8), (.001, .001)], n=4, up=tuple(n)), c, wt, shade=shade, **k)


def mantle(b, B):
    """Three rings of locks and feathers round the shoulders, longer on his left; long feathers down the back."""
    def seat(a, r=1.0):  # point and outward direction on the shoulders at angle a (0 = front, 90 = left)
        q = rad(a)
        return V((S(q) * .178 * r, .010 - C(q) * .108 * r, 0)), V((S(q), -C(q) * 1.1, .25)).normalized()

    def wt(p):  # rides on the chest, the outer part goes with the shoulder and a little with the arm
        x = smooth(.10, .24, abs(p.x))
        s = "Left" if p.x > 0 else "Right"
        return {"Chest": 1 - .85 * x, s + "Shoulder": .50 * x, s + "UpperArm": .35 * x}
    # closed hide under it, so that no gap shows
    b.add(shell([(1.225, .196, -.118, .128), (1.275, .188, -.112, .124), (1.325, .130, -.080, .096), (1.362, .082, -.062, .074)], n=18, sub=1, lip=.012, depth=.02), {"": FUR, "in": DARK}, wt, name="mantle", angle=50, shade=.38)
    seq = 0
    for z, r, L, n, off in ((1.262, 1.06, .175, 17, 0), (1.306, .86, .140, 15, 10), (1.348, .54, .105, 12, 0)):
        for i in range(n):
            a = off + 360 * i / n
            if z < 1.28 and min(a % 360, 360 - a % 360) < 14:
                continue  # open at the throat, where the charms hang
            p, o = seat(a, r)
            seq += 1
            k = (1.0, .78, 1.18, .88)[seq % 4] * (1.18 if 40 < a % 360 < 140 else 1)
            c = ("wood_grey", FUR, "bark_pale", FUR)[seq % 4]
            fluff(b, p + V((0, 0, z)), (o.x * .62, o.y * .62, -.88), o, L * k, .072, .024, c, wt, tip=BONE if seq % 4 == 0 else None, shade=.42 + .05 * (seq % 3), lift=.16)
    # feathers on his left shoulder, a fan of five
    sh = B["LeftUpperArm"]
    for i, (a, L) in enumerate(((-50, .20), (-25, .245), (0, .27), (25, .245), (50, .20))):
        d = V((.78, S(rad(a)) * .75, -.50 + .10 * C(rad(a)))).normalized()
        b.add(along(V((sh.x - .010, .006 + S(rad(a)) * .045, sh.z + .052)), d, (.35, S(rad(a)) * .2, 1), feather(L, .072, .010, .035)), {"": CLOTH if i % 2 else "cloth_cream", "tip": DARK, "back": DARK}, lambda p: {"LeftShoulder": .55, "LeftUpperArm": .45},
              name="mantle", angle=12, shade={"": .24 if i % 2 else .5, "tip": .5, "back": .4})
    # long feathers down the back on the cloth bones, three rows like tiles
    cw = B.w_cloth()
    for z, n, L, w, y in ((.86, 5, .330, .092, .196), (1.02, 6, .300, .090, .168), (1.17, 7, .270, .086, .140)):
        for i in range(n):
            u = (i - (n - 1) / 2) / ((n - 1) / 2)
            p = V((u * (.150 if z < 1 else .165), y - .075 * abs(u) ** 1.6, z + .02 * abs(u)))
            b.add(along(p, (u * .22, .16, -1), (0, 1, .1), feather(L * (1 - .20 * abs(u)), w, .010, .012)), {"": (CLOTH, "fur_brown", "wood_grey")[(i + round(z * 10)) % 3], "tip": PALE if (i + round(z * 10)) % 3 == 0 else DARK, "back": DARK}, cw,
                  name="cape", angle=12, shade={"": (.20, .44, .46)[(i + round(z * 10)) % 3] + .05 * (i % 2), "tip": .55, "back": .4})


def build():
    B = Body(hip=.915, hip_w=.092, knee=.490, spine=1.000, chest=1.130, neck=1.345, head=1.412, top=1.79, sh_w=.168, sh_z=1.290, upper=.245, fore=.228, hand=1.08, foot=.96, stance=.022,
             cloth=[(0, .125, 1.250), (0, .185, 1.030), (0, .225, .800), (0, .250, .560)])
    b = Builder("beastcaller")
    H = B["Head"]
    # ---- trunk: lean, ribs and stomach in planes, hide wrap round the waist
    b.add(loft([(.810, .090, -.076, .090), (.870, .130, -.088, .108), (.930, .126, -.086, .100), (1.005, .106, -.078, .076), (1.075, .114, -.090, .080), (1.160, .142, -.112, .096), (1.225, .150, -.106, .100), (1.290, .118, -.070, .082), (1.350, .056, -.050, .052)], n=14, sub=0),
          SKIN, B.w_torso, name="torso", angle=26, shade=.46, grad=("z", -.06, .06))
    for s in (1, -1):  # chest muscles
        b.add(hull([(s * .012, -.104, 1.232), (s * .012, -.112, 1.165), (s * .070, -.122, 1.150), (s * .118, -.092, 1.170), (s * .112, -.076, 1.240), (s * .050, -.092, 1.262), (s * .060, -.060, 1.200)]), SKIN, B.w_torso, name="torso", angle=30, shade=.52)
    # ochre paint: three bent strokes over the ribs on each side and a line on the breastbone
    def skin(x, z):
        rs = [(1.005, .106, -.078), (1.075, .114, -.090), (1.160, .142, -.112), (1.225, .150, -.106)]
        i = next((i for i in range(2) if z < rs[i + 1][0]), 2)
        t = (z - rs[i][0]) / (rs[i + 1][0] - rs[i][0])
        w, y = lerp(rs[i][1], rs[i + 1][1], t), lerp(rs[i][2], rs[i + 1][2], t)
        return V((x, y * max(.05, 1 - abs(x / w) ** 2.2) ** (1 / 2.2), z))
    for s in (1, -1):
        for z in (1.050, 1.085, 1.120):
            b.add(patch(lambda u, v, z=z: skin(s * lerp(.022, .092, u), z + .024 * u + (v - .5) * .015 * min(1, .4 + 3 * min(u, 1 - u))) + V((0, -.010, 0)), 5, 1, .012, 0, out=(0, -1, 0)), OCHRE, B.w_torso, name="paint", angle=30, shade=.55)
    # belt of hide with a carved bone, cords and charms
    b.add(shell([(.925, .137, -.099, .110), (.965, .128, -.096, .102), (1.012, .116, -.090, .090)], n=16, lip=.012, depth=.01), {"": HIDE, "in": DARK}, B.w_torso, name="belt", angle=30, shade=.45)
    b.add(shell([(.952, .139, -.105, .112), (.982, .131, -.102, .104)], n=16, lip=.008, depth=.008), {"": DARK, "in": DARK}, B.w_torso, name="belt", angle=30, shade=.5)
    b.add(hull([(x * .040, -.112 - .012 * (1 - abs(x)), .966 + z * .030) for x, z in ((-1, .5), (-1, -.5), (1, .5), (1, -.5), (0, 1.1), (0, -1.1), (-.45, 0), (.45, 0))] + [(0, -.095, .966)]), BONE, {"Hips": .5, "Spine": .5}, name="belt", angle=14, shade=.6)
    # ---- tabard of moss cloth before and behind, ragged, with an ochre border; hide strips on the hips
    sk = B.w_skirt(.95, .62, .85, knee=.25, hug=1.0, behind=.6)
    for front in (True, False):
        def tab(u, v, front=front):
            x = 2 * u - 1
            L = (.385 if front else .440) - .050 * abs(x) + .030 * ((round(u * 6)) % 2) * v
            q = (.082 + .024 * v) * x
            y = -(.100 + .020 * v + .028 * v * v) if front else .112 + .020 * v + .040 * v * v
            fold = .012 * v * math.cos(3 * math.pi * x)
            return V((q, y + (.030 - fold / max(.03, abs(x)) * .03 if front else -.030) * x * x - (fold if front else 0), .950 - L * v))
        b.add(patch(tab, 6, 6, .010, "b l r", bw=.10, bv=.10, away=(0, 0, .75), back=True), {"": CLOTH, "trim": OCHRE, "side": OCHRE, "back": "pine_dark"}, sk, name="skirt", angle=30, shade={"": .22, "trim": .42, "side": .42, "back": .3}, grad=("z", -.10, .10))
    for s in (1, -1):
        for a, L, c in ((62, .250, HIDE), (90, .290, FUR), (118, .260, HIDE)):
            q = rad(a)
            p = V((s * .136 * S(q), .006 - .108 * C(q), .945))
            o = V((s * S(q), -C(q), 0))
            t = V((o.y, -o.x, 0))
            b.add(hull([p + t * w + o * k + V((0, 0, z)) for w, z in ((.036, .015), (-.036, .015), (.040, -L * .75), (-.040, -L * .70), (.006, -L)) for k in (.004 + .035 * (z < 0), .016 + .035 * (z < 0))]), c, sk, name="skirt", angle=20, shade=.46)
    # charms on the belt: tooth, bead, small skull
    for x, y, L, kind in ((.088, -.108, .105, "tooth"), (.108, -.092, .150, "tooth"), (-.092, -.108, .120, "skull"), (-.114, -.088, .090, "tooth")):
        p = V((x, y, .945))
        b.add(sweep([p, p + V((0, -.030, -L))], [.004, .004], n=4), DARK, sk, name="charm", shade=.4)
        e = p + V((0, -.030, -L))
        b.add(kit.rock(5, .012, .012, .012, n=8, bevel=0).move(*(e + V((0, 0, .026)))), OCHRE, sk, name="charm", angle=0, shade=.55)
        if kind == "tooth":
            b.add(sweep([e + V((0, 0, .010)), e - V((0, 0, .022)), e + V((.006, 0, -.062))], [.0125, .0115, .001], n=5), BONE, sk, name="charm", angle=16, shade=.6)
        else:
            b.add(hull([e + V(q) for q in ((.030, 0, .010), (-.030, 0, .010), (.026, -.022, -.004), (-.026, -.022, -.004), (0, .020, .012), (.012, -.026, -.052), (-.012, -.026, -.052), (0, -.004, -.058), (0, -.010, .026))]), BONE, sk, name="charm", angle=16, shade=.6)
            for s in (1, -1):
                b.add(kit.rock(2, .007, .006, .009, n=7, bevel=0).move(*(e + V((s * .013, -.025, -.010)))), "black", sk, name="charm", angle=0, shade=.3)
    # ---- legs: hide trousers to below the knee, wrapped shins, bare feet
    add_legs(b, B, SKIN, thigh=.082, knee=.054, calf=.056, ankle=.034, shade=.46, n=8, boots=.0)
    k, f, u = B["LeftLowerLeg"], B["LeftFoot"], B["LeftUpperLeg"]
    at = lambda z: lerp(f.x, k.x, (z - f.z) / (k.z - f.z)) if z < k.z else lerp(k.x, u.x, (z - k.z) / (u.z - k.z))  # noqa: E731
    rows = [(.345, .074, .008), (.420, .072, .000), (.490, .070, -.012), (.580, .078, -.002), (.700, .090, .002), (.820, .097, .004), (.905, .092, .005)]
    b.add(sweep([(at(z), y, z) for z, _, y in rows], [r for _, r, _ in rows], n=9, up=(0, 1, 0)), DARK, B.w_leg, mirror=True, name="legs", angle=40, shade=.52, grad=("z", -.08, .06))
    for i in range(7):  # ragged fur at the hem
        a = kit.TAU * i / 7
        p = V((at(.36) + S(a) * .066, .006 - C(a) * .066, .368))
        fluff(b, p, (S(a) * .25, -C(a) * .25, -1), (S(a), -C(a), 0), (.075, .095)[i % 2], .062, .017, FUR, B.w_leg, lift=.12, shade=.45, name="legs")
        fluff(b, V((-p.x, p.y, p.z)), (-S(a) * .25, -C(a) * .25, -1), (-S(a), -C(a), 0), (.075, .095)[i % 2], .062, .017, FUR, lambda q: {n.replace("Left", "Right"): w for n, w in B.w_leg(V((-q.x, q.y, q.z))).items()}, lift=.12, shade=.45, name="legs")
    for z, r in ((.135, .043), (.165, .046), (.195, .050), (.225, .054)):
        b.add(lathe([(r - .003, -.017), (r + .004, 0), (r - .003, .017)], 8, closed=True).rot("X", 9 if round(z * 1000) % 60 else -9).move(at(z), .012, z), "cloth_cream" if round(z * 1000) != 195 else OCHRE, B.w_leg, mirror=True, name="legs", angle=30, shade=.46)
    bare_foot(b, B)
    # ---- arms: bare, cord on the upper arm, hide bracers, ochre strokes
    e, w, s0 = B["LeftLowerArm"], B["LeftHand"], B["LeftUpperArm"]
    add_arms(b, B, SKIN, r0=.050, r1=.041, r2=.040, r3=.028, shade=.47)
    for t in (.52, .62):
        b.add(lathe([(.041, -.009), (.048, 0), (.041, .009)], 9, closed=True).rot("Y", 90).move(lerp(s0.x, e.x, t), .008, s0.z), OCHRE if t < .6 else BONE, B.w_arm, mirror=True, name="arms", angle=30, shade=.52)
    x0, x1 = lerp(e.x, w.x, .28), w.x - .006
    b.add(sweep([(x0, .008, e.z), (lerp(x0, x1, .4), .005, e.z), (x1, 0, e.z)], [.050, .046, .037], n=9, up=(0, 0, 1)), HIDE, B.w_arm, mirror=True, name="arms", angle=40, shade=.42)
    for t in (.08, .50, .92):
        b.add(lathe([(.0475 - .011 * t, -.008), (.0535 - .011 * t, 0), (.0475 - .011 * t, .008)], 9, closed=True).rot("Y", 90).move(lerp(x0, x1, t), .008 * (1 - t), e.z), DARK, B.w_arm, mirror=True, name="arms", angle=30, shade=.5)
    for i in range(2):  # two locks of fur stand off the bracer
        g = sweep([(x0 + .010 + i * .026, .010, e.z + .034), (x0 - .015 + i * .026, .030, e.z + .062), (x0 - .060 + i * .026, .045, e.z + .078)], [(.026, .011), (.020, .009), (.001, .001)], n=5, up=(0, 0, 1))
        b.add(g, FUR, B.w_arm, mirror=True, name="arms", angle=16, shade=.45)
    add_hand(b, B, "right", palm=SKIN, curl=(.95, 1, 1, 1), shade=.50)
    add_hand(b, B, "left", palm=SKIN, curl=(.02, .72, .84, .90), thumb=.55, shade=.50)  # the hand that points
    mantle(b, B)
    # charms on a cord over the chest
    cord = [V((-.105, -.092, 1.292)), V((-.066, -.128, 1.222)), V((0, -.142, 1.172)), V((.066, -.128, 1.222)), V((.105, -.092, 1.292))]
    b.add(sweep(cord, [.006] * 5, n=5, sub=1), DARK, "Chest", name="charm", shade=.4)
    for x, z, L in ((0, 1.172, .085), (.036, 1.196, .062), (-.036, 1.196, .062), (.070, 1.226, .046), (-.070, 1.226, .046)):
        y = -.143 + abs(x) * .20
        b.add(sweep([(x, y, z + .008), (x * 1.04, y - .006, z - L * .5), (x * 1.1, y, z - L)], [.0125, .0115, .001], n=5), BONE, "Chest", name="charm", angle=16, shade=.6)
    # ---- head: hood of dark hair under the mask
    add_neck(b, B, SKIN, shade=.40, r=(.056, .048, .052))
    # only the jaw line and the ears' side of the head show beside the mask, so a small dark core is enough
    b.add(ball(.092, .100, .125, 12, 8).move(H.x, H.y + .014, H.z + .135), "hair_brown", "Head", name="head", angle=60, shade=.25)
    b.add(cap(SOFT_HEAD, .016, lambda a: lerp(.292, .020, smooth(rad(40), rad(125), a)), n=14, thick=.014).move(*H), {"": "hair_brown", "in": DARK}, "Head", name="hair", angle=8, shade=.30)
    for i, (a, z, L) in enumerate(((60, .230, .24), (84, .215, .27), (108, .200, .27), (134, .190, .28), (160, .185, .30), (182, .200, .31), (204, .185, .29), (228, .190, .28), (252, .200, .27), (276, .215, .27), (300, .230, .24))):
        o = V((S(rad(a)), -C(rad(a)), 0))
        fluff(b, H + o * .118 + V((0, .012, z)), (o.x * .34, o.y * .34 + .10, -1), o, L, .080, .030, "hair_brown", "Head", tip=OCHRE if i in (2, 8) else None, lift=.10, shade=.26 + .05 * (i % 2), name="hair")
    for i, (a, L) in enumerate(((0, .20), (55, .19), (-55, .19), (110, .18), (-110, .18))):
        o = V((S(rad(a)), C(rad(a)), 0))
        fluff(b, H + V((o.x * .030, .010 + o.y * .030, .318)), (o.x, o.y + .3, -.28), (o.x * .3, o.y * .3, 1), L, .092, .030, "hair_brown", "Head", lift=.10, shade=.28 + .04 * (i % 2), name="hair")
    mask(b, H)
    for s in (1, -1):
        antler(b, H, s)
        # feathers behind the ear
        for a, L, c in ((18, .200, CLOTH), (42, .165, "cloth_cream")):
            b.add(along(H + V((s * .112, .020, .205)), (s * (.55 + a / 200), .62, -.18 - a / 90), (s, -.5, .3), feather(L, .050, .008, .02)), {"": c, "tip": DARK, "back": DARK}, "Head", name="hair", angle=12, shade={"": .24 if c == CLOTH else .5, "tip": .5, "back": .4})
    staff(b, B)
    skel = Human(B, cloth=dict(stiff=62, grav=11, damp=9, back=.05, ground=.06), weapon_driven=True, haft=(-.86, (-.235, .895), 1.02))
    return b, skel, clips.beastcaller()
