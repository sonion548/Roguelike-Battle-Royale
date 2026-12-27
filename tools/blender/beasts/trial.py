"""First three bodies of the sculpting way."""
from flesh import *  # noqa: F401,F403
from flesh import Flesh, V, np, math, kit, grow
from kit import sweep, ball, DIAMOND, lerp

S, C, TAU = math.sin, math.cos, math.tau


def spike(b, p, n, L, r, color, w, lean=(0, .5, 0), shade=.5, tip=None, flat=1.0, sides=5, name="horn"):
    d = (V(n) + V(lean)).normalized()
    p = V(p) - V(n) * r * .6
    b.add(sweep([p, p + d * L * .55, p + d * L], [(r * flat, r), (r * flat * .62, r * .66), (.001, .001)], n=sides, up=(0, 1, 0)), color, w, shade=shade, angle=30, name=name)


def eye(F, at, look, r, color, lid, bone="Head", slit=True, up=(0, 0, 1)):
    """An eyeball in its socket under a heavy lid; both sides."""
    p, n = F.hit(at, look)
    n = (n * .5 - V(look).normalized() * .5).normalized()
    m = kit.frame(p - n * r * .45, n, V(up).cross(n))
    b = F.b
    b.add(ball(r, r, r, 9, 6).xf(m), color, bone, mirror=True, shade=.58, angle=60, ao=.2, name="eye")
    if slit:
        b.add(ball(r * .26, r * .74, r * .3, 6, 4).move(0, 0, r * .80).xf(m), "black", bone, mirror=True, shade=.15, angle=60, ao=0, name="eye")
    b.add(ball(r * .16, r * .16, r * .1, 4, 3).move(r * .30, r * .36, r * .95).xf(m), "e_white", bone, mirror=True, angle=60, ao=0, name="eye")
    # the lid: a rim that lies over the upper half and slopes down to the nose
    pts = [m @ V((r * 1.22 * C(a), r * (1.10 * S(a) + .02), r * (.55 + .25 * S(a)))) for a in (-.35, .3, .9, 1.55, 2.2, 2.8, 3.5)]
    b.add(sweep(pts, [(r * .14, r * .10), (r * .34, r * .30), (r * .46, r * .40), (r * .50, r * .42), (r * .46, r * .40), (r * .34, r * .30), (r * .14, r * .10)], n=5, up=tuple(n)), lid, bone, mirror=True, shade=.42, angle=50, name="eye")


def raptor():
    F = Flesh("raptor")
    hz, hy = .70, .10                       # hip
    # spine: tail tip .. rump .. ribs .. S-neck
    F.mass([(0, 1.36, .80, .010, .012), (0, 1.02, .75, .026, .030), (0, .66, .72, .050, .060), (0, .36, .73, .084, .105), (0, .12, .745, .110, .145), (0, -.10, .765, .118, .160), (0, -.30, .80, .102, .145), (0, -.40, .86, .080, .115)],
           ["Tail2", "Tail2", "Tail1", {"Tail1": .4, "Hips": .6}, "Hips", "Spine", "Chest", "Chest"], .05, 5)
    F.mass([(0, -.36, .84, .080, .115), (0, -.46, .95, .062, .085), (0, -.50, 1.06, .052, .068), (0, -.535, 1.145, .052, .062)], ["Chest", {"Chest": .4, "Neck": .6}, "Neck", {"Neck": .5, "Head": .5}], .06, 5)
    F.mass([(0, -.34, .73, .050, .075), (0, -.18, .665, .045, .060)], "Chest", .08)  # keel
    # skull: brain case, brow ridge, snout with nostril bump
    F.mass([(0, -.53, 1.165, .058, .062), (0, -.62, 1.175, .056, .060), (0, -.72, 1.158, .042, .046), (0, -.83, 1.140, .033, .036), (0, -.885, 1.134, .026, .028)], "Head", .035, 4)
    F.mass([(.042, -.575, 1.215, .016, .015), (.046, -.645, 1.212, .018, .016), (.034, -.72, 1.188, .012, .012)], "Head", .025)
    F.mass([(.014, -.865, 1.158, .012, .011)], "Head", .025)
    F.mass([(.040, -.55, 1.135, .026, .036)], "Head", .03)  # jaw muscle
    F.carve([(.066, -.625, 1.182, .018, .020)], .02)
    # thigh, shank, metatarsus, toes
    F.mass([(.075, hy - .00, .72, .060, .135), (.105, hy - .06, .60, .064, .115), (.115, hy - .125, .49, .046, .062)], [{"Hips": .5, "LeftUpperLeg": .5}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .05)
    F.mass([(.115, hy - .115, .49, .044, .058), (.118, hy - .02, .40, .040, .056), (.116, hy + .075, .285, .021, .027), (.115, hy + .105, .245, .021, .025)], ["LeftLowerLeg", "LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .03)
    F.mass([(.115, hy + .105, .245, .021, .024), (.115, hy + .055, .14, .019, .021), (.115, hy + .01, .045, .026, .024)], ["LeftFoot"] * 3, .02)
    for x, y in ((.045, -.145), (.0, -.175)):
        F.mass([(.115, hy + .0, .040, .022, .022), (.115 + x * .6, hy + y * .5, .034, .017, .019), (.115 + x, hy + y, .018, .013, .014)], "LeftFoot", .018)
    F.mass([(.105, hy - .0, .055, .016, .018), (.078, hy - .045, .085, .015, .017)], "LeftFoot", .015)
    # arms
    F.mass([(.078, -.30, .76, .034, .060), (.108, -.265, .67, .025, .032), (.112, -.245, .625, .019, .022)], [{"Chest": .5, "LeftUpperArm": .5}, "LeftUpperArm", {"LeftUpperArm": .5, "LeftLowerArm": .5}], .035)
    F.mass([(.112, -.245, .625, .019, .022), (.112, -.345, .575, .015, .017), (.110, -.385, .560, .018, .018)], ["LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .4, "LeftHand": .6}], .02)
    F.skin(3400, dense=lambda P: np.where(P[:, 1] < -.5, .75, np.where(P[:, 2] < .3, .45, .0)))
    ridge = lambda P: P[:, 2] - np.interp(P[:, 1], [-.9, -.7, -.55, -.42, -.3, 0, .4, 1.4], [1.17, 1.19, 1.20, 1.0, .885, .845, .775, .80])  # noqa: E731
    bel = lambda P: np.interp(P[:, 1], [-.9, -.6, -.52, -.42, -.3, 0, .4, 1.4], [1.115, 1.10, 1.05, .84, .70, .655, .665, .78]) - P[:, 2]  # noqa: E731
    F.zone("belly", lambda P: np.where(np.abs(P[:, 0]) < .095, bel(P), -.05) + .012 * np.sin(P[:, 1] * 40) * 0)
    F.zone("back", lambda P: ridge(P) + .010)
    for i, y in enumerate(np.arange(-.20, 1.2, .13)):  # stripes that taper down the flank
        k = np.interp(y, [-.3, 1.2], [1, .30])
        F.zone("mark", lambda P, y=y, k=k: np.where(P[:, 2] > .52, .030 * k * np.clip((ridge(P) + .15 * k) / (.12 * k), -1, 1) - np.abs(P[:, 1] - y + (P[:, 2] - .80) * .30), -1), only=("", "back"))
    F.zone("shin", lambda P: np.where(P[:, 1] < .35, .29 - P[:, 2], -1), only=("", "back"))
    F.put({"": "leaf", "belly": "sand", "back": "cloth_teal", "shin": "cloth_navy", "mark": "cloth_navy"}, shade={"": .42, "belly": .55, "back": .45, "shin": .40, "mark": .42})
    b = F.b
    b.add(kit.Geo(*jaw([(-.565, 1.110, .046, .020), (-.66, 1.085, .040, .022), (-.76, 1.080, .030, .018), (-.865, 1.085, .020, .012)])), "sand", "Jaw", shade=.46, angle=45, name="jaw")
    eye(F, (.4, -.628, 1.186), (-1, -.0, 0), .024, "e_gold", "cloth_teal")
    for i in range(9):
        y = -.665 - .024 * i
        x = lerp(.040, .020, i / 8)
        L = .034 if i % 3 != 1 else .024
        for s in (1, -1):
            b.add(sweep([(s * x, y, 1.128), (s * x * 1.03, y + .003, 1.128 - L)], [(.0065, .0075), (.0008, .0008)], n=4), "bone", "Head", shade=.68, angle=20, name="teeth")
            if i < 8:
                b.add(sweep([(s * x * .86, y - .012, 1.092), (s * x * .9, y - .012, 1.092 + L * .8)], [(.006, .007), (.0008, .0008)], n=4), "bone", "Jaw", shade=.66, angle=20, name="teeth")
    for i in range(11):  # feathers down the neck
        t = i / 10
        y, z = lerp(-.545, -.10, t), None
        p, n = F.top(y)
        for x in (-1, 0, 1):
            d = V((x * .35, .75, .75))
            L = lerp(.10, .15, S(math.pi * t)) * (1 if x == 0 else .75)
            b.add(sweep([p + V((x * .012, 0, -.012)), p + d * L * .5 + V((x * .012, 0, 0)), p + d * L + V((0, L * .35, -L * .15))], [(.010, .005), (.017, .005), (.001, .001)], sec=DIAMOND, up=(1, 0, 0)), ("cloth_orange", "cloth_crimson")[i % 2],
                  F.weight(p), shade=.5, angle=25, name="crest")
    for i in range(7):  # fan at the end of the tail
        a = lerp(-1.1, 1.1, i / 6)
        p = V((0, 1.28, .79))
        d = V((S(a) * .7, 1, .1 + .1 * C(a)))
        b.add(sweep([p, p + d * .11, p + d * .21], [(.012, .005), (.028, .005), (.002, .002)], sec=DIAMOND, up=(1, 0, 0)), ("cloth_orange", "cloth_crimson")[i % 2], "Tail2", shade=.5, angle=25, name="crest")
    for s in (1, -1):
        L = "Left" if s > 0 else "Right"
        for x, y, z, r in ((.160, hy - .150, .020, .013), (.115, hy - .182, .020, .013)):
            b.add(sweep([(s * x, y + .012, z + .004), (s * (x + .002), y - .030, z + .012), (s * x, y - .062, .002)], [(r, r * 1.1), (r * .7, r * .8), (.001, .001)], n=5), "coal", L + "Foot", shade=.6, angle=30, name="claw")
        b.add(sweep([(s * .080, hy - .035, .082), (s * .076, hy - .070, .108), (s * .074, hy - .102, .100), (s * .074, hy - .120, .062)], [(.015, .019), (.013, .017), (.009, .012), (.001, .001)], n=5), "bone", L + "Foot", shade=.62, angle=30, name="claw")
        for k in (-1, 0, 1):
            q = V((s * (.110 + k * .012), -.390, .556))
            b.add(sweep([q, q + V((s * k * .010, -.050, -.012)), q + V((s * k * .014, -.075, -.055))], [(.008, .009), (.007, .008), (.001, .001)], n=4), "coal", L + "Hand", shade=.6, angle=30, name="claw")
    grow(b, ("Head", "Jaw"), (0, -.53, 1.14), 1.28)
    return b


def jaw(rows):
    g = sweep([(0, y, z) for y, z, _, _ in rows], [(w, h) for _, _, w, h in rows], sec=kit.section(8, 2.6), up=(0, 0, 1), sub=1)
    return g.v, g.f, g.tag


def lion():
    F = Flesh("lion")
    H = .95
    F.mass([(0, .50, .765, .085, .095), (0, .38, .765, .130, .150), (0, .16, .760, .128, .160), (0, -.10, .750, .150, .200), (0, -.32, .765, .165, .225), (0, -.46, .80, .140, .185)],
           ["Hips", "Hips", "Spine", {"Spine": .5, "Chest": .5}, "Chest", "Chest"], .06, 5)
    F.mass([(0, -.40, .85, .140, .180), (0, -.54, .96, .115, .140), (0, -.63, 1.03, .100, .110)], ["Chest", "Neck", {"Neck": .5, "Head": .5}], .07)
    F.mass([(.06, -.25, .94, .05, .07), (.09, -.36, .90, .05, .08)], "Chest", .08)  # shoulder blades
    # skull, muzzle, cheeks, brows
    F.mass([(0, -.64, 1.075, .092, .088), (0, -.72, 1.075, .088, .082), (0, -.80, 1.048, .062, .064), (0, -.905, 1.030, .060, .054)], "Head", .04)
    F.mass([(.034, -.900, 1.010, .038, .036)], "Head", .03)
    F.mass([(.062, -.72, 1.035, .040, .050)], "Head", .04)
    F.mass([(.040, -.765, 1.118, .030, .020), (.066, -.725, 1.120, .024, .020)], "Head", .03)
    F.carve([(.060, -.792, 1.088, .022, .018)], .025)
    # foreleg
    F.mass([(.115, -.30, .86, .050, .110), (.140, -.36, .70, .068, .120), (.140, -.29, .56, .056, .085)], [{"Chest": .6, "LeftUpperArm": .4}, "LeftUpperArm", {"LeftUpperArm": .6, "LeftLowerArm": .4}], .06)
    F.mass([(.140, -.275, .55, .052, .072), (.142, -.305, .40, .050, .060), (.142, -.33, .20, .036, .040), (.142, -.345, .13, .040, .044)], ["LeftLowerArm", "LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .4, "LeftHand": .6}], .035)
    F.mass([(.142, -.345, .13, .038, .042), (.142, -.375, .055, .050, .046)], "LeftHand", .03)
    # hind leg
    F.mass([(.090, .36, .765, .066, .140), (.128, .29, .65, .080, .155), (.135, .235, .53, .058, .090)], [{"Hips": .5, "LeftUpperLeg": .5}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .06)
    F.mass([(.135, .245, .53, .056, .085), (.137, .345, .42, .046, .068), (.136, .455, .305, .028, .034), (.136, .480, .265, .030, .034)], ["LeftLowerLeg", "LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .035)
    F.mass([(.136, .480, .265, .030, .034), (.138, .445, .13, .033, .034), (.140, .395, .050, .046, .040)], "LeftFoot", .03)
    for y0, B in ((-.375, "LeftHand"), (.395, "LeftFoot")):
        for i in range(4):
            x = .141 + (i - 1.5) * .031
            q = .012 if i in (0, 3) else 0
            F.mass([(x, y0 - .010, .050, .020, .030), (x * 1.0, y0 - .062 + q, .034, .021, .029)], B, .012)
    F.mass([(0, .52, .84, .035, .035), (0, .70, .80, .022, .022), (0, .90, .62, .018, .018), (0, 1.06, .60, .020, .020), (0, 1.15, .68, .020, .020)], [{"Hips": .5, "Tail1": .5}, "Tail1", {"Tail1": .4, "Tail2": .6}, "Tail2", "Tail2"], .03, 5)
    F.skin(3400, dense=lambda P: np.where((P[:, 1] < -.6) & (P[:, 2] > .9), .75, np.where(P[:, 2] < .12, .55, 0)))
    F.zone("belly", lambda P: np.where(np.abs(P[:, 0]) < .12, np.interp(P[:, 1], [-.6, -.4, 0, .3, .5], [.8, .62, .60, .67, .72]) - P[:, 2] - 9 * np.maximum(0, P[:, 1] - .42), -.05))
    F.zone("muzzle", lambda P: np.where(P[:, 2] > .9, np.minimum(-.835 - P[:, 1], 1.062 - P[:, 2]), -1))
    F.zone("nose", lambda P: np.minimum(np.minimum(-.925 - P[:, 1], P[:, 2] - 1.042), .040 - np.abs(P[:, 0]) - (1.075 - P[:, 2]) * .3))
    F.put({"": "cloth_yellow", "belly": "cloth_cream", "muzzle": "cloth_cream", "nose": "coal"}, shade={"": .40, "belly": .5, "muzzle": .52, "nose": .3})
    b = F.b
    b.add(kit.Geo(*jaw([(-.70, .995, .060, .030), (-.80, .972, .052, .030), (-.910, .972, .040, .024)])), "cloth_cream", "Jaw", shade=.44, angle=45, name="jaw")
    eye(F, (.30, -1.1, 1.085), (-.62, .78, 0), .021, "e_gold", "wood_dark")
    for s in (1, -1):
        for y, L, x, z in ((-.920, .046, .036, .990), ):
            b.add(sweep([(s * x, y, z + .01), (s * x, y - .002, z - L)], [(.009, .010), (.001, .001)], n=5), "bone", "Head", shade=.7, angle=20, name="teeth")
        ear = kit.patch(lambda u, v, s=s: (s * (.070 + .034 * (2 * u - 1) + .018 * v), -.655 + .012 * v - .02 * math.sin(math.pi * u) * (1 - v * .3) * -1, 1.135 + .060 * v * math.sin(math.pi * min(1, max(0, .1 + .8 * u))) ** .6), 6, 4, .012, 0, out=(0, -1, 0))
        b.add(ear, "cloth_yellow", "Head", shade=.42, angle=50, name="ear")
        for y0, B in ((-.375, "Hand"), (.395, "Foot")):
            for i in range(4):
                x = .141 + (i - 1.5) * .031
                q = .012 if i in (0, 3) else 0
                b.add(sweep([(s * x, y0 - .078 + q, .036), (s * x, y0 - .100 + q, .034), (s * x, y0 - .116 + q, .010)], [(.007, .009), (.006, .008), (.001, .001)], n=4), "coal", ("Left" if s > 0 else "Right") + B, shade=.6, angle=30, name="claw")
    # mane: overlapping locks that follow the neck, long under the chest
    rng = np.random.default_rng(4)
    for ring, (y, z, r, L, n, c) in enumerate(((-.40, .86, .155, .24, 17, "bark_dark"), (-.49, .93, .140, .24, 17, "fur_brown"), (-.57, .995, .122, .22, 16, "fur_brown"), (-.635, 1.045, .108, .18, 16, "autumn"), (-.675, 1.070, .100, .13, 15, "cloth_orange"))):
        for i in range(n):
            a = TAU * (i + .5 * (ring % 2)) / n
            o = V((S(a), .20, C(a) * .95)).normalized()
            p, nn = F.hit(V((0, y, z)) + o * .6, -o)
            k = L * rng.uniform(.85, 1.12) * (.80 if C(a) < -.3 else .85 if C(a) > .5 else 1)
            d = (nn * .55 + V((0, .75, -.30))).normalized()
            e = (nn * .25 + V((0, .55, -.85))).normalized()
            w = .052 * (1 - .07 * ring)
            b.add(sweep([p - nn * .02, p + d * k * .35, p + d * k * .55 + e * k * .25, p + d * k * .6 + e * k * .55], [(w * .8, .016), (w, .022), (w * .7, .016), (.001, .001)], sec=DIAMOND, up=tuple(nn)), c, F.weight(p), shade=.47 + rng.uniform(-.05, .05),
                  angle=28, name="mane")
    b.add(sweep([(0, 1.12, .65), (0, 1.17, .72), (0, 1.20, .80), (0, 1.19, .88)], [(.020, .020), (.050, .050), (.040, .040), (.002, .002)], n=7), "bark_dark", "Tail2", shade=.45, angle=35, name="tail")
    grow(b, ("Head", "Jaw"), (0, -.62, 1.04), 1.30)
    grow(b, ("LeftHand",), (.142, -.35, 0), 1.18)
    grow(b, ("RightHand",), (-.142, -.35, 0), 1.18)
    return b


def drake():
    F = Flesh("drake")
    # long tail, deep chest, swan neck
    F.mass([(0, 1.75, .30, .010, .012), (0, 1.45, .28, .030, .034), (0, 1.10, .40, .055, .062), (0, .78, .60, .090, .100), (0, .50, .72, .130, .145), (0, .22, .72, .135, .155), (0, -.08, .72, .165, .205), (0, -.30, .77, .160, .210), (0, -.43, .83, .120, .165)],
           ["Tail2", "Tail2", "Tail1", {"Tail1": .5, "Hips": .5}, "Hips", "Spine", {"Spine": .4, "Chest": .6}, "Chest", "Chest"], .06, 5)
    F.mass([(0, -.38, .86, .115, .150), (0, -.55, 1.02, .082, .105), (0, -.62, 1.20, .066, .080), (0, -.66, 1.36, .060, .070), (0, -.74, 1.46, .060, .064)], ["Chest", {"Chest": .3, "Neck": .7}, "Neck", {"Neck": .8, "Head": .2}, "Head"], .07, 5)
    # skull
    F.mass([(0, -.73, 1.475, .070, .066), (0, -.83, 1.475, .068, .060), (0, -.95, 1.440, .048, .044), (0, -1.07, 1.415, .042, .036), (0, -1.12, 1.412, .034, .028)], "Head", .035)
    F.mass([(.046, -.77, 1.520, .020, .018), (.056, -.85, 1.515, .022, .018), (.042, -.94, 1.476, .013, .012)], "Head", .025)
    F.mass([(.020, -1.095, 1.440, .016, .014)], "Head", .025)
    F.mass([(.052, -.78, 1.430, .030, .040)], "Head", .03)
    F.carve([(.078, -.838, 1.480, .020, .020)], .02)
    # wing shoulder and forelegs
    F.mass([(.07, -.20, .93, .050, .070), (.13, -.16, .97, .036, .040)], [{"Chest": .7, "LeftWing1": .3}, "LeftWing1"], .06)
    F.mass([(.115, -.28, .83, .055, .110), (.150, -.33, .66, .064, .105), (.155, -.25, .52, .046, .066)], [{"Chest": .6, "LeftUpperArm": .4}, "LeftUpperArm", {"LeftUpperArm": .6, "LeftLowerArm": .4}], .06)
    F.mass([(.155, -.24, .52, .046, .064), (.157, -.29, .37, .042, .050), (.157, -.33, .18, .030, .034), (.157, -.335, .12, .034, .038)], ["LeftLowerArm", "LeftLowerArm", "LeftLowerArm", {"LeftLowerArm": .4, "LeftHand": .6}], .035)
    F.mass([(.157, -.335, .12, .034, .036), (.157, -.36, .050, .046, .040)], "LeftHand", .03)
    F.mass([(.090, .46, .72, .070, .145), (.135, .38, .58, .080, .150), (.148, .31, .46, .054, .080)], [{"Hips": .5, "LeftUpperLeg": .5}, "LeftUpperLeg", {"LeftUpperLeg": .5, "LeftLowerLeg": .5}], .06)
    F.mass([(.148, .32, .46, .052, .076), (.150, .42, .36, .042, .060), (.150, .52, .255, .027, .033), (.150, .54, .22, .029, .032)], ["LeftLowerLeg", "LeftLowerLeg", "LeftLowerLeg", {"LeftLowerLeg": .5, "LeftFoot": .5}], .035)
    F.mass([(.150, .54, .22, .029, .032), (.150, .50, .11, .030, .032), (.150, .455, .045, .044, .036)], "LeftFoot", .03)
    toes = [(x, y0, B) for y0, B in ((-.36, "LeftHand"), (.455, "LeftFoot")) for x in (-.048, 0, .048)]
    for x, y0, B in toes:
        F.mass([(.154 + x * .4, y0, .045, .020, .026), (.154 + x, y0 - .085 + abs(x) * .4, .026, .017, .022)], B, .015)
    F.skin(3800, dense=lambda P: np.where((P[:, 1] < -.68) & (P[:, 2] > 1.3), .78, np.where((P[:, 2] < .1) & (P[:, 1] < .7), .5, 0)))
    ys = [-1.2, -.74, -.66, -.62, -.55, -.43, -.30, 0, .22, .5, .78, 1.1, 1.45, 1.8]
    F.zone("belly", lambda P: np.where(P[:, 2] > 1.36, -1, np.where(P[:, 1] < -.40, .062 - np.abs(P[:, 0]) - 40 * np.maximum(0, P[:, 1] - np.interp(P[:, 2], [.75, .86, 1.02, 1.2, 1.36], [-.40, -.44, -.57, -.65, -.68])) * .1,
                                                                   np.minimum(.11 - np.abs(P[:, 0]), np.interp(P[:, 1], ys, [0, 0, 0, 0, 0, .70, .60, .585, .60, .62, .52, .355, .262, .295]) - P[:, 2]))))
    F.zone("back", lambda P: np.where((P[:, 2] > .3) | (P[:, 1] > 1), P[:, 2] + .012 * np.sin(P[:, 1] * 52) - np.interp(P[:, 1], [-.43, -.30, -.08, .22, .5, .78, 1.1, 1.45, 1.8], [1.02, .93, .87, .825, .82, .655, .425, .292, .30]), -1) * np.where(P[:, 1] < -.44, -1, 1), only=("",))
    F.zone("sock", lambda P: np.where(P[:, 1] < .7, .27 - P[:, 2], -1), only=("", "back"))
    F.put({"": "cloth_crimson", "belly": "cloth_orange", "back": "bark_dark", "sock": "coal"}, shade={"": .40, "belly": .50, "back": .40, "sock": .42})
    b = F.b
    b.add(kit.Geo(*jaw([(-.77, 1.415, .056, .026), (-.88, 1.385, .050, .028), (-1.00, 1.372, .038, .022), (-1.105, 1.378, .026, .015)])), "cloth_crimson", "Jaw", shade=.38, angle=45, name="jaw")
    b.add(ball(.034, .13, .010, 8, 4).move(0, -.93, 1.402), "e_fire", "Jaw", shade=.5, angle=60, ao=0, name="jaw")
    eye(F, (.4, -.842, 1.482), (-1, .12, 0), .023, "e_fire", "bark_dark")
    for i in range(9):
        y = -.92 - .024 * i
        x = lerp(.046, .024, i / 8)
        L = (.040, .024, .028)[i % 3]
        for s in (1, -1):
            b.add(sweep([(s * x, y, 1.408), (s * x * 1.05, y + .004, 1.405 - L)], [(.0075, .0085), (.0008, .0008)], n=4), "bone", "Head", shade=.68, angle=20, name="teeth")
            if i < 8:
                b.add(sweep([(s * x * .84, y - .012, 1.382), (s * x * .9, y - .012, 1.385 + L * .75)], [(.007, .008), (.0008, .0008)], n=4), "bone", "Jaw", shade=.66, angle=20, name="teeth")
    for s in (1, -1):  # horns: a long pair and cheek spikes
        b.add(sweep([(s * .050, -.760, 1.515), (s * .085, -.660, 1.590), (s * .105, -.540, 1.620), (s * .095, -.420, 1.675)], [.030, .025, .017, .001], n=7, sub=2), "bone", "Head", shade=.55, angle=35, name="horn")
        for y, z, L in ((-.735, 1.460, .11), (-.755, 1.415, .085), (-.79, 1.385, .06)):
            b.add(sweep([(s * .055, y, z), (s * (.055 + L * .5), y + L * .8, z - L * .1)], [(.015, .015), (.001, .001)], n=5), "bone", "Head", shade=.55, angle=30, name="horn")
        for x, y0, B in toes:
            B = B if s > 0 else B.replace("Left", "Right")
            q = V((s * (.154 + x), y0 - .098 + abs(x) * .4, .030))
            b.add(sweep([q, q + V((s * x * .2, -.032, .008)), q + V((s * x * .3, -.062, -.026))], [(.013, .015), (.010, .012), (.001, .001)], n=5), "bone", B, shade=.6, angle=30, name="claw")
    # plates along the whole back
    for i in range(24):
        t = i / 23
        y = lerp(-.42, 1.62, t)
        p, n = F.top(y, 0, 3 if y > -.40 else 1.0)
        L = lerp(.10, .035, t) * (1.25 if i % 2 else .8)
        b.add(sweep([p + V((0, -.03, -.015)), p + V((0, .01, L * .55)), p + V((0, .045, L))], [(.012, .040), (.008, .026), (.001, .001)], sec=DIAMOND, up=(0, 1, 0)), "e_fire" if i % 2 else "coal", F.weight(p), shade=.45, angle=20, name="crest")
    for i in range(9):
        t = i / 8
        c = V((0, lerp(-.56, -.70, t), lerp(1.06, 1.50, t)))
        p, n = F.hit(c + V((0, .5, .10)), (0, -1, -.2))
        L = .075 * (1.2 if i % 2 else .85)
        b.add(sweep([p - n * .012, p + (n + V((0, .2, .3))) * L * .5, p + (n + V((0, .5, .5))) * L], [(.012, .034), (.008, .022), (.001, .001)], sec=DIAMOND, up=(0, .4, 1)), "e_fire" if i % 2 else "coal", F.weight(p), shade=.45, angle=20, name="crest")
    b.add(kit.hull([(0, 1.70, .30), (0, 1.80, .37), (0, 1.98, .31), (0, 1.80, .24), (.03, 1.79, .305), (-.03, 1.79, .305)]), "e_fire", "Tail2", shade=.45, angle=10, name="crest")
    grow(b, ("Head", "Jaw"), (0, -.70, 1.42), 1.30)
    wing(b, V((.13, -.16, .98)))
    return b


def wing(b, s0, span=1.0, skin="cloth_orange", bone="bark_dark", claw="bone"):
    """Bat wing, half raised: arm, wrist with a thumb claw, four fingers, a membrane that sags between them."""
    el, wr = s0 + V((.26, .16, .30)) * span, s0 + V((.42, -.10, .62)) * span
    tips = [wr + V(d) * span for d in ((.72, .06, .30), (.74, .36, -.02), (.50, .58, -.30), (.20, .62, -.44))]
    root = s0 + V((-.05, .56, -.16))
    b.add(sweep([s0, s0.lerp(el, .5) + V((0, .01, .01)), el], [.040, .030, .026], n=7), bone, {"LeftWing1": 1}, mirror=True, shade=.42, angle=50, name="wing")
    b.add(sweep([el, el.lerp(wr, .5) + V((0, -.012, 0)), wr], [.028, .024, .024], n=7), bone, {"LeftWing2": 1}, mirror=True, shade=.42, angle=50, name="wing")
    b.add(sweep([wr, wr + V((0, -.05, .05)), wr + V((.02, -.10, .02))], [.018, .014, .001], n=5), claw, "LeftWing2", mirror=True, shade=.6, angle=30, name="wing")

    def finger(t, u):
        m = wr.lerp(t, .5) + V((0, -.05, .07)) * span
        return wr * (1 - u) ** 2 + m * 2 * u * (1 - u) + t * u * u
    for t in tips:
        b.add(sweep([finger(t, u) for u in (0, .3, .6, .85, 1)], [.016, .013, .010, .007, .002], n=5), bone, "LeftWing2", mirror=True, shade=.42, angle=50, name="wing")
    tips_ = tips + [None]
    lines = [lambda u, t=t: finger(t, u) for t in tips] + [lambda u: wr.lerp(el, min(1, u * 2)) if u < .5 else el.lerp(root, u * 2 - 1)]
    for k in range(4):
        A, B = lines[k], lines[k + 1]

        def memb(u, v, A=A, B=B):
            p = A(v).lerp(B(v), u)
            c = A(0).lerp(B(0), .5)
            sag = math.sin(math.pi * u)
            return p + (c - p) * .20 * sag * v ** 3 + V((0, .015, -.03)) * sag * v
        b.add(kit.patch(memb, 5, 7, .006, 0, out=(-.3, -.5, .8)), skin, lambda p: {"LeftWing2": max(.02, min(1, (p.x - s0.x) / .30)), "LeftWing1": max(.02, 1 - (p.x - s0.x) / .30)}, mirror=True, shade=.46, angle=40, grad=("x", -.06, .10), name="wing")
    A, el2 = None, el
    b.add(kit.patch(lambda u, v: s0.lerp(el, u).lerp(root.lerp(el, u * .999), v) + V((0, 0, -.03)) * math.sin(math.pi * u) * v, 5, 5, .006, 0, out=(-.3, -.5, .8)), skin, "LeftWing1", mirror=True, shade=.42, angle=40, name="wing")


TRIAL = dict(raptor=raptor, lion=lion, drake=drake)
