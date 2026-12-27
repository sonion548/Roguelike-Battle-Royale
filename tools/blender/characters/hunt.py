"""What the Beastcaller throws and builds: bone, hawk, storm eagle and the den. Parts are (shape, colour, shade) like in cards.py; everything flies towards -Y."""
import math

import kit
from kit import Geo  # noqa: F401
from mathutils import Vector as V

S, C, TAU = math.sin, math.cos, math.tau


def _bird(back, belly, wing, tip, beak, talon, glow=None, crest=None):
    """A bird of prey that stoops: wings drawn in to an M, tail spread to steer, claws first."""
    out = []
    put = lambda g, c, s=.5: out.append((g, c, s))  # noqa: E731
    put(kit.sweep([(0, .30, .010), (0, .16, .002), (0, 0, 0), (0, -.13, .012), (0, -.21, .040), (0, -.26, .062)], [(.022, .016), (.058, .050), (.084, .076), (.078, .074), (.056, .058), (.048, .046)], n=8), back, .50)
    put(kit.sweep([(0, .16, -.020), (0, 0, -.026), (0, -.13, -.012), (0, -.21, .014)], [(.030, .034), (.064, .058), (.060, .060), (.030, .040)], n=8), belly, .56)
    put(kit.ball(.054, .066, .052, 8, 6).move(0, -.290, .078), back, .60)
    put(kit.sweep([(0, -.330, .078), (0, -.385, .070), (0, -.405, .040)], [(.026, .026), (.018, .020), (.001, .001)], n=6), beak, .62)
    for s in (1, -1):
        put(kit.hull([(s * x, y, z) for x, y, z in ((.030, -.350, .104), (.052, -.330, .108), (.058, -.280, .112), (.036, -.280, .124), (.050, -.325, .094))]), back, .30)  # brow
        put(kit.ball(.012, None, None, 6, 4).move(s * .044, -.332, .088), "e_gold", .6)
        put(kit.ball(.006, None, None, 6, 4).move(s * .049, -.340, .088), "black", .4)
        r = V((s * .050, -.080, .030))
        at = lambda x, y, z=0.0: r + V((s * x, y, z + x * .34 - max(0, x - .26) * .75))  # noqa: E731,B023  up to the wrist, then down

        def feather(o, a, L, w, c, sh, dz, t=.005):
            d, n = V((S(a), C(a), 0)), V((C(a), -S(a), 0))  # noqa: B023
            q = []
            for u, k in ((0, .7), (.5, 1), (.86, .72), (1, .05)):
                for e in (-1, 1):
                    p = V((o[0], o[1], 0)) + d * L * u + n * w * k * e
                    q += [at(max(0, p.x), p.y, dz + h) for h in (-t, t)]  # noqa: B023
            put(kit.hull(q), c, sh)  # noqa: B023
        put(kit.sweep([at(0, .02), at(.14, -.075), at(.265, -.110)], [(.040, .034), (.034, .026), (.026, .022)], n=6), wing, .46)
        put(kit.sweep([at(.255, -.108), at(.33, -.060), at(.39, .015)], [(.026, .022), (.020, .016), (.008, .008)], n=6), wing, .50)
        for i, (x, y, a, L) in enumerate(((.03, .03, 4, .150), (.075, .005, 8, .165), (.125, -.020, 13, .180), (.175, -.040, 18, .200), (.225, -.055, 24, .235), (.270, -.060, 30, .285), (.310, -.045, 36, .320), (.345, -.020, 42, .325), (.375, .010, 48, .290))):
            feather((x, y), math.radians(a), L, .030, wing if i % 2 else back, .40 if i % 2 else .34, -.006 + .002 * (i % 2))
            feather((x + S(math.radians(a)) * L * .70, y + C(math.radians(a)) * L * .70), math.radians(a), L * .32, .023, tip, .56, -.004 + .002 * (i % 2), .0066)
        for i, (x, y, a, L) in enumerate(((.03, -.02, 6, .085), (.085, -.045, 10, .092), (.140, -.068, 16, .098), (.195, -.086, 24, .104), (.250, -.090, 34, .110), (.300, -.070, 44, .105))):
            feather((x, y), math.radians(a), L, .031, belly if i % 2 else wing, .46, .012, .006)
        # claws reach forward
        put(kit.sweep([(s * .040, .020, -.050), (s * .046, -.050, -.092), (s * .048, -.130, -.098)], [(.030, .030), (.022, .022), (.014, .014)], n=6), belly, .44)
        for k in (-1, 0, 1):
            o = V((s * .048 + k * .016, -.130, -.098))
            put(kit.sweep([o, o + V((k * .012, -.046, .010)), o + V((k * .016, -.070, -.026))], [(.0100, .0100), (.0080, .0080), (.001, .001)], n=5), talon, .5)
    for i, a in enumerate((-30, -18, -6, 6, 18, 30)):
        d, n = V((S(math.radians(a)), C(math.radians(a)), -.06)), V((C(math.radians(a)), -S(math.radians(a)), 0))
        o = V((0, .24, .008 + .003 * (i % 2)))
        put(kit.hull([o + d * L * 1.0 + n * w * e + V((0, 0, h)) for L, w in ((0, .014), (.15, .030), (.205, .022)) for e in (-1, 1) for h in (-.005, .005)]), back if i % 2 else wing, .42)
        put(kit.hull([o + d * L + n * w * e + V((0, 0, h)) for L, w in ((.150, .0305), (.205, .024), (.225, .010)) for e in (-1, 1) for h in (-.0062, .0062)]), tip, .56)
    if crest:
        for i, (x, L) in enumerate(((0, .13), (.022, .105), (-.022, .105), (.036, .080), (-.036, .080))):
            o = V((x, -.270, .112 - abs(x) * .4))
            put(kit.sweep([o, o + V((x * .5, .5 * L, .30 * L)), o + V((x * 1.2, L, .26 * L))], [(.013, .010), (.012, .008), (.001, .001)], n=5), crest, .6)
    if glow:  # lightning runs down back and wings
        pts = [(0, -.20, .100), (.022, -.13, .094), (-.018, -.06, .088), (.020, .02, .080), (-.012, .10, .062), (0, .18, .044)]
        for p, q in zip(pts, pts[1:]):
            put(kit.sweep([p, q], [(.009, .008), (.006, .006)], n=4), glow, .7)
        for s in (1, -1):
            for p, q in zip(((.10, -.110, .096), (.17, -.075, .120), (.21, -.125, .128), (.30, -.070, .120)), ((.17, -.075, .120), (.21, -.125, .128), (.30, -.070, .120), (.36, .050, .078))):
                put(kit.sweep([(s * p[0], p[1], p[2]), (s * q[0], q[1], q[2])], [(.009, .008), (.006, .006)], n=4), glow, .7)
    return out


def hawk():
    return _bird("bark", "cloth_cream", "leather", "bark_dark", "gold", "coal")


def storm_eagle():
    return _bird("cloth_navy", "snow", "cloth_blue", "e_teal", "gold", "gold", glow="e_teal", crest="snow")


def beast_bone():
    """A thrown bone with knobs at both ends, bound with hide and marked with the caller's paint."""
    out = [(kit.sweep([(0, -.24, 0), (0, -.12, 0), (0, 0, 0), (0, .12, 0), (0, .24, 0)], [(.056, .050), (.036, .034), (.032, .030), (.036, .034), (.056, .050)], n=7), "bone", .56)]
    for y in (-1, 1):
        for x in (-1, 1):
            out.append((kit.ball(.056, .062, .050, 7, 5).move(x * .044, y * .270, 0), "bone", .62))
    out.append((kit.sweep([(0, -.055, 0), (0, .055, 0)], [(.043, .041), (.043, .041)], n=7), "leather", .42))
    for y in (-.066, .066):
        out.append((kit.sweep([(0, y - .010, 0), (0, y + .010, 0)], [(.048, .046), (.048, .046)], n=7), "rope", .5))
    for y in (-.135, .135):
        out.append((kit.sweep([(0, y - .013, 0), (0, y + .013, 0)], [(.0425, .0405), (.0425, .0405)], n=7), "cloth_teal", .56))
    return out


def beast_den():
    """A lair, 1.4 m high: boulders and roots round a dark mouth in front (-Y), eyes that glow in it, ribs over it and an antlered skull that watches."""
    out = []
    put = lambda g, c, s=.5: out.append((g, c, s))  # noqa: E731
    dice = lambda i, k=0: (S(i * 12.9898 + k * 78.233 + 1.7) * 43758.5453) % 1  # noqa: E731

    def rock(p, r, i):
        q = []
        for m in range(13):
            z = 1 - 2 * (m + .5) / 13
            a, k = m * 2.39996 + i, .84 + .30 * dice(i, m)
            w = math.sqrt(1 - z * z)
            q.append((p[0] + r[0] * k * w * C(a), p[1] + r[1] * k * w * S(a), max(-.02, p[2] + r[2] * k * z)))
        return kit.hull(q)
    put(kit.sweep([(0, .62, .30), (0, .40, .52), (0, .10, .62), (0, -.22, .60), (0, -.42, .55)], [(.30, .28), (.60, .46), (.72, .56), (.64, .54), (.50, .46)], n=10), "dirt", .40)
    put(kit.hull([(x, y, z) for y in (-.72, -.40) for x, z in ((-.38, .0), (.38, .0), (-.42, .30), (.42, .30), (-.28, .62), (.28, .62), (0, .74))]), "black", .16)  # the mouth
    for i, (x, y, z, r) in enumerate(((.55, -.62, .20, .26), (-.56, -.60, .22, .27), (.46, -.60, .56, .20), (-.45, -.60, .58, .20), (.76, -.22, .20, .28), (-.78, -.18, .22, .29), (.74, .28, .22, .30), (-.73, .30, .20, .28), (.40, .72, .20, .28), (-.38, .72, .22, .30), (0, .84, .18, .24), (.62, .05, .58, .22), (-.63, .08, .56, .23), (.25, -.66, .74, .18), (-.25, -.66, .75, .18), (0, -.68, .82, .19), (.36, .66, .54, .21), (-.34, .68, .56, .20), (.02, .74, .50, .23))):
        put(rock((x, y, z), (r, r * .9, r * .86), i), ("stone", "slate", "stone_warm")[i % 3], .46 + .08 * dice(i))
    for i, (x, y, z, r) in enumerate(((0, .08, .98, .58), (.40, .30, .82, .40), (-.40, .28, .84, .40), (.36, -.24, .86, .34), (-.36, -.22, .87, .34), (.05, .58, .76, .42))):  # moss
        put(rock((x, y, z), (r, r, r * .42), i + 30), "leaf_dark" if i % 2 else "moss", .50)
    for i in range(14):
        a, r = TAU * i / 14 + dice(i), .25 + .32 * dice(i, 2)
        o, L = V((r * C(a), .10 + r * S(a), 1.08 - r * .22)), .14 + .10 * dice(i, 3)
        put(kit.sweep([o, o + V((.03 * C(a), .03 * S(a), L * .6)), o + V((.10 * C(a), .10 * S(a), L))], [(.020, .010), (.016, .008), (.001, .001)], n=4), "grass" if i % 2 else "leaf_lime", .56)
    for s in (1, -1):
        for y, h, w in ((-.80, .92, .60), (-.30, 1.18, .86), (.24, 1.12, .88)):  # ribs of something big
            pts = [V((s * w * k, y, h * z)) for k, z in ((.98, 0), (1.10, .34), (.96, .72), (.58, 1.0), (.16, 1.10))]
            put(kit.sweep(pts, [(.050, .044), (.048, .040), (.042, .036), (.032, .028), (.002, .002)], n=6), "bone", .56)
        for i, (x, z, r) in enumerate(((.11, .27, .034), (.055, .44, .022))):  # who lives here
            put(kit.ball(r, r * .5, r * .72, 6, 4).move(s * x + (.10 if i else -.04), -.728, z), "e_gold" if i == 0 else "e_teal", .62)
        root = [V((s * .42, -.66, .92)), V((s * .66, -.84, .60)), V((s * .74, -.96, .22)), V((s * .92, -1.06, .0))]
        put(kit.sweep(root, [(.055, .055), (.050, .050), (.044, .040), (.012, .012)], n=6), "bark", .44)
    # the skull above the mouth
    o = V((0, -.86, 1.00))
    put(kit.hull([o + V(p) for p in ((.13, .10, .10), (-.13, .10, .10), (.15, -.02, .04), (-.15, -.02, .04), (.08, -.16, -.10), (-.08, -.16, -.10), (.05, -.22, -.26), (-.05, -.22, -.26), (.06, -.10, -.27), (-.06, -.10, -.27), (.10, .08, -.10), (-.10, .08, -.10), (0, .04, .15))]), "bone", .62)
    for s in (1, -1):
        put(kit.ball(.036, .026, .040, 6, 4).move(s * .080, o.y - .078, o.z + .010), "black", .2)
        put(kit.ball(.014, .012, .014, 6, 4).move(s * .080, o.y - .102, o.z + .010), "e_teal", .7)
        put(kit.ball(.012, .012, .024, 6, 4).move(s * .024, o.y - .222, o.z - .205), "black", .2)
        a = [o + V(p) for p in ((s * .10, .04, .10), (s * .26, .06, .20), (s * .38, .02, .38), (s * .36, -.04, .56))]
        put(kit.sweep(a, [(.034, .034), (.030, .030), (.024, .024), (.002, .002)], n=6), "bark_pale", .54)
        for p, d in ((a[1], (s * .05, -.10, .16)), (a[2], (s * .16, -.02, .12)), (a[1].lerp(a[2], .55), (-s * .06, -.02, .20))):
            put(kit.sweep([p, p + V(d) * .6, p + V(d)], [(.024, .024), (.018, .018), (.001, .001)], n=5), "bark_pale", .58)
        for i in range(3):  # feathers and charms on cords
            p = o + V((s * (.17 + .09 * i), .02, .15 + .06 * i))
            put(kit.sweep([p, p + V((0, -.03, -.20 - .04 * i))], [(.006, .006), (.006, .006)], n=4), "rope", .5)
            q = p + V((0, -.03, -.20 - .04 * i))
            put(kit.hull([q + V(v) for v in ((-.022, 0, 0), (.022, 0, 0), (.030, 0, -.07), (-.030, 0, -.07), (0, 0, -.15), (0, -.012, -.05), (0, .012, -.05))]), ("cloth_teal", "cloth_orange", "snow")[i], .52)
    out = [(Geo([V((v[0], v[1], max(0, v[2]))) for v in g.v], g.f), c, s) for g, c, s in out]
    return out


THINGS = {"beast_bone": beast_bone, "hawk": hawk, "storm_eagle": storm_eagle, "beast_den": beast_den}
