"""Skeletons and clips of the beasts besides the drake. Poses are made of the same numbers (bones.pose); see bones.BASE for their names."""
import math

import bones
from bones import C, S, TAU, both, keyed, pose, turn


def grown(p, at, k):
    return tuple(a + (x - a) * k for x, a in zip(p, at))


def give(w, old, new, part=1.0):
    """Hands a share of the bones `old` over to `new`."""
    w = dict(w)
    for n in old:
        if n in w:
            v = w[n] * part
            w[n] -= v
            w[new] = w.get(new, 0) + v
    return w


def belly_two(p, w):
    """The skin between the thighs hangs on the hips: neither the chest nor one leg may pull it along."""
    x, y, z = p
    if y > -.24 and z < .70:
        w = give(w, ("Chest", "Spine"), "Hips", min(1, (.70 - z) / .06))
    if abs(x) < .075 and z > .50:
        w = give(w, ("LeftUpperLeg", "RightUpperLeg"), "Hips", min(1, (.075 - abs(x)) / .035))
    return w


def belly_four(p, w):
    x, y, z = p
    if abs(x) < .080 and .02 < y < .50:
        w = give(w, ("LeftUpperLeg", "RightUpperLeg"), "Hips", min(1, (.080 - abs(x)) / .035))
    return w


# ---------------------------------------------------------------- two legs, tail behind

def runner(neck, k, hinge, nose):
    """neck = three points as in dinos.runner; the head was enlarged by k around the last one; hinge = corner of the mouth, nose = tip of the snout before that."""
    def layout(b):
        a, m, z = neck
        h, n = grown(hinge, z, k), grown(nose, z, k)
        return both({
            "Root": (None, (0, .10, 0), (0, .10, .20)),
            "Hips": ("Root", (0, .16, .775), (0, -.02, .770)),
            "Spine": ("Hips", (0, -.02, .770), (0, -.15, .765)),
            "Chest": ("Spine", (0, -.15, .765), a),
            "Neck": ("Chest", a, z),
            "Head": ("Neck", z, n),
            "Jaw": ("Head", h, (0, n[1], n[2] - .08)),
            "Tail1": ("Hips", (0, .38, .775), (0, .74, .795)),
            "Tail2": ("Tail1", (0, .74, .795), (0, 1.12, .90)),
            "LeftUpperArm": ("Chest", (.090, -.285, .745), (.150, -.267, .590)),
            "LeftLowerArm": ("LeftUpperArm", (.150, -.267, .590), (.158, -.405, .545)),
            "LeftHand": ("LeftLowerArm", (.158, -.405, .545), (.160, -.470, .530)),
            "LeftUpperLeg": ("Hips", (.085, .110, .740), (.180, -.072, .435)),
            "LeftLowerLeg": ("LeftUpperLeg", (.180, -.072, .435), (.186, .165, .205)),
            "LeftFoot": ("LeftLowerLeg", (.186, .165, .205), (.190, .020, .040)),
        })
    return layout


def legs(q, left, right):
    """Own places for the two feet; arms hang on their bones."""
    q["paws"] = {"LeftFoot": left, "RightFoot": right}
    return q


def two(**k):
    q = pose(**k)
    return legs(q, q["paws"]["LeftFoot"], q["paws"]["RightFoot"])


def two_keyed(*keys):
    f = keyed(*keys)

    def fn(t):
        q = f(t)
        return legs(q, q["paws"]["LeftFoot"], q["paws"]["RightFoot"])
    return fn


def foot(u, reach, duty, lift, tuck, back=.0):
    """Path of one foot, u = 0 when it lands: on the ground at even speed, then folded up under the body and thrown forward."""
    if u < duty:
        v = u / duty
        late = max(0, (v - .62) / .38)
        return (0, -reach / 2 + reach * v + back, 0), 38 * late * late
    v = (u - duty) / (1 - duty)
    e = v * v * (3 - 2 * v)
    return (0, reach / 2 - reach * e + back, lift * S(math.pi * min(1, v * 1.02)) ** .9), 38 * (1 - v) + tuck * S(math.pi * v) - 8 * v * v


def two_run(reach, lift, lean, bounce, heavy):
    def fn(t):
        a = TAU * t
        q = pose(z=-.020 + bounce * S(2 * a - 1.1), pitch=lean + 1.5 * S(2 * a), chest=-lean * .35, neck=-lean * .5 + 4 * S(2 * a + .4), head=lean * .1 - 4 * S(2 * a + .1), roll=heavy * S(a), tail=-lean * .7 + 3 * S(2 * a - 1), sway=9 * S(a - .5),
                 arm=-18 + 10 * S(a), arm2=-18 - 10 * S(a), elbow=-14)
        q["more"]["Spine"] = turn("z", 5 * S(a))
        q["more"]["Chest"] = turn("z", -7 * S(a)) @ q["more"]["Chest"]
        return legs(q, foot(t % 1, reach, .30, lift, 12, .09), foot((t + .5) % 1, reach, .30, lift, 12, .09))
    return fn


def two_walk(t):
    a = TAU * t
    q = pose(z=-.030 + .012 * S(2 * a - 1), pitch=1, neck=7 * S(2 * a), head=-7 * S(2 * a - .2), roll=2.5 * S(a), sway=8 * S(a - .6), arm=3 * S(a), arm2=-3 * S(a))
    return legs(q, foot(t % 1, .34, .60, .12, 14, .04), foot((t + .5) % 1, .34, .60, .12, 14, .04))


def two_idle(t):
    """Breathes, shifts its weight, and turns its head in short quick steps like a bird."""
    a = TAU * t
    look = 0
    for at, to in ((.12, 24), (.38, 8), (.55, -22), (.84, 0)):
        u = max(0, min(1, (t - at) / .05))
        look += (to - look) * u * u * (3 - 2 * u)
    return two(z=-.012 + .007 * S(2 * a), roll=1.6 * S(a), chest=1.0 * S(2 * a), neck=1.5 * S(2 * a - .5), yaw=look, head=-abs(look) * .12, sway=9 * S(a), end=3 * S(2 * a), arm=3 * S(2 * a), arm2=3 * S(2 * a - .4))


S0 = dict(z=-.012)
two_hurt = two_keyed((0, S0), (.22, dict(y=.09, z=-.05, pitch=-9, neck=-14, head=20, yaw=18, jaw=12, tail=12, arm=-24, arm2=-24)), (.5, dict(y=.04, pitch=-3, neck=-3, head=6, yaw=6, jaw=3, tail=4, arm=-6, arm2=-6)), (1, dict(bones.BASE, **S0)))
LIMP = dict(arm=34, arm2=20, elbow=10)


def two_death(edge, up):
    """Staggers, knees give way, tips over on its left side; the tail follows late."""
    return two_keyed((0, dict(S0, edge=edge)), (.15, dict(y=.06, pitch=-11, neck=-16, head=-10, jaw=24, arm=-30, arm2=-30)), (.36, dict(y=.0, z=-.17, pitch=6, neck=8, head=4, jaw=12, tail=-6, fall=9)),
                     (.60, dict(z=-.10, pitch=0, fall=88, up=up, neck=-6, head=6, yaw=10, jaw=14, drop=.26, hy=-.05, hz=.02, hp=24, ly=.17, **LIMP)), (.70, dict(fall=80, yaw=0, up=up + .012)), (.80, dict(fall=87, up=up, yaw=14, jaw=6)), (1, dict(fall=87, yaw=16, jaw=5, sway=7, tail=-3)))


two_leap = two_keyed((0, dict(z=-.16, pitch=8, neck=-6, tail=-8, arm=-20, arm2=-20)), (.34, dict(z=.12, pitch=-14, neck=4, tail=10, hy=.08, hz=.06, hp=50)), (.7, dict(z=.32, pitch=-6, hy=-.02, hz=.44, hp=26, arm=-34, arm2=-34)), (1, dict(z=.30, pitch=-2, hy=-.06, hz=.34, hp=8)))


def two_fall(t):
    a = TAU * t
    return two(z=.30 + .01 * S(a), pitch=-2 + S(a), neck=2, hy=-.06, hz=.34 + .02 * S(a + 1), hp=8, tail=8 + 4 * S(a), sway=6 * S(a), arm=-34 + 6 * S(a), arm2=-34 - 6 * S(a))


def rest(t):
    """Sits like a hen: belly down, legs folded, head up."""
    a = TAU * t
    return two(z=-.500 + .005 * S(a), pitch=-4, chest=1 * S(a), neck=-10 + S(a), head=8, yaw=10 * S(a - .7), tail=-2, end=-6, sway=7 * S(a), wide=.05, arm=80, arm2=80, elbow=0)


ram = two_keyed((0, S0), (.32, dict(y=.18, z=-.13, pitch=-13, neck=-24, head=6, tail=9, arm=-20, arm2=-20)), (.41, dict(ly=-.12, lz=.07)), (.50, dict(ly=-.20, lz=0, y=-.24, z=-.10, pitch=17, neck=30, head=34, tail=-12, arm=-36, arm2=-36)), (.60, dict(y=-.20, neck=26, head=30, z=-.08)), (.70, dict(ly=-.09, lz=.05)),
                (.76, dict(y=-.07, z=-.04, pitch=4, neck=2, head=4, yaw=8, tail=0)), (1, dict(bones.BASE, **S0)))
charge = two_keyed((0, S0), (.12, dict(z=-.07, pitch=8, neck=20, head=26, tail=10)), (.22, dict(z=-.09, pitch=12, neck=27, head=34, tail=14, ly=.10, lz=.08)), (.30, dict(ly=.16, lz=.0)), (.37, dict(ly=.02, lz=.07)), (.44, dict(ly=.10, lz=0, y=.05)),
                   (.52, dict(ly=0, y=-.05, z=-.06, pitch=15, neck=29, head=35, tail=-4, arm=-36, arm2=-36)), (.84, dict(neck=29, head=35)), (.91, dict(neck=2, head=-6, pitch=0)), (1, dict(bones.BASE, **S0)))
snap = two_keyed((0, S0), (.26, dict(y=.10, z=-.10, pitch=-7, neck=-26, head=-4, jaw=14, tail=8, arm=-48, arm2=-48, elbow=-26)), (.36, dict(ly=-.14, lz=.11, y=-.06, z=.02)), (.46, dict(ly=-.24, lz=0, y=-.28, z=-.05, pitch=13, neck=22, head=-8, jaw=36, tail=-9, arm=20, arm2=20, elbow=10)),
                 (.54, dict(y=-.26, neck=26, head=6, jaw=0, arm=34, arm2=34)), (.72, dict(ly=-.10, lz=.05, y=-.12, neck=6, head=2, yaw=-16, pitch=5)), (1, dict(bones.BASE, **S0)))


def two_clips(run, frames, attack, a_frames, death):
    return dict(Idle=(90, two_idle, 1), Run=(frames, run, 1), Attack1=(a_frames, attack, 0), Hit=(11, two_hurt, 0), Death=(38, death, 0), Jump=(14, two_leap, 0), Fall=(30, two_fall, 1), Walk=(30, two_walk, 1), Sit=(80, rest, 1))


# ---------------------------------------------------------------- four legs like a dog

def hound(b):
    z, k = (0, -.50, 1.0), 1.15
    h, n = grown((0, -.60, .955), z, k), grown((0, -.90, .965), z, k)
    return both({
        "Root": (None, (0, .10, 0), (0, .10, .20)),
        "Hips": ("Root", (0, .43, .720), (0, .25, .700)),
        "Spine": ("Hips", (0, .25, .700), (0, .04, .675)),
        "Chest": ("Spine", (0, .04, .675), (0, -.28, .780)),
        "Neck": ("Chest", (0, -.28, .790), (0, -.48, 1.000)),
        "Head": ("Neck", (0, -.48, 1.000), n),
        "Jaw": ("Head", h, (0, n[1], n[2] - .09)),
        "Tail1": ("Hips", (0, .50, .755), (0, .74, .910)),
        "Tail2": ("Tail1", (0, .74, .910), (0, 1.02, 1.14)),
        "LeftUpperArm": ("Chest", (.105, -.215, .690), (.152, -.092, .432)),
        "LeftLowerArm": ("LeftUpperArm", (.152, -.092, .432), (.158, -.200, .130)),
        "LeftHand": ("LeftLowerArm", (.158, -.200, .130), (.160, -.300, .030)),
        "LeftUpperLeg": ("Hips", (.095, .390, .660), (.150, .238, .402)),
        "LeftLowerLeg": ("LeftUpperLeg", (.150, .238, .402), (.158, .435, .205)),
        "LeftFoot": ("LeftLowerLeg", (.158, .435, .205), (.161, .310, .030)),
    })


def gallop(t):
    """Hind feet land one after the other, then the fore feet; the back rounds when the feet gather and hollows when they reach."""
    a = TAU * t
    q = pose(z=-.035 + .035 * S(a + 2.3), pitch=-5 * S(a + .4), spine=11 * S(a + 1.2), chest=-5 * S(a + 1.2), neck=6 + 7 * S(a + .9), head=-4 - 6 * S(a + .7), jaw=5, tail=-26 + 7 * S(a - .4), end=-10, sway=4 * S(a))
    q["paws"] = {n: foot((t - ph) % 1, .60 if "Foot" in n else .56, .25, .15, 30, .075 if "Foot" in n else -.04) for n, ph in (("LeftFoot", 0), ("RightFoot", .11), ("LeftHand", .47), ("RightHand", .60))}
    return q


def pad(t):
    return {**bones.walk(t), "aim": {}}


def dog_idle(t):
    a = TAU * t
    wag = S(a * 6) * max(0, S(a)) ** 1.5
    return pose(z=-.008 + .006 * S(2 * a), chest=1.0 * S(2 * a), neck=1.5 * S(2 * a - .6), head=2 * S(a), yaw=14 * S(a - .5), jaw=4 + 3 * S(4 * a), tail=-6, sway=14 * wag)


def dog_sit(t):
    a = TAU * t
    return pose(y=-.13, z=-.435, pitch=-40, spine=10, chest=12 + S(a), neck=10, head=9 + S(a), yaw=9 * S(a - .4), jaw=4 + 2 * S(3 * a), fy=-.01, hy=-.13, wide=.012, tail=22, end=-4, sway=12 * S(a * 3) * max(0, S(a)))


D0 = dict(z=-.008, jaw=3)
dog_bite = keyed((0, D0), (.26, dict(y=.10, z=-.09, pitch=-3, neck=-14, head=-10, jaw=20, tail=-14)), (.38, dict(sy=-.09, sz=.08, y=-.06)), (.48, dict(sy=-.14, sz=0, y=-.20, z=-.03, pitch=5, neck=22, head=-10, jaw=34, tail=4)), (.56, dict(y=-.21, neck=24, head=4, jaw=0)), (.68, dict(y=-.14, yaw=20, neck=12)),
                 (.80, dict(sy=-.06, sz=.04, y=-.08, yaw=-12, neck=4)), (1, dict(bones.BASE, **D0)))
dog_hurt = keyed((0, D0), (.22, dict(y=.08, z=-.06, pitch=-4, neck=-8, head=20, yaw=20, jaw=14, tail=-46)), (.5, dict(y=.03, neck=0, head=6, yaw=6, jaw=6, tail=-22)), (1, dict(bones.BASE, **D0)))
dog_death = keyed((0, dict(D0, edge=.145)), (.15, dict(y=.05, neck=-18, head=-8, jaw=20)), (.36, dict(y=0, z=-.15, pitch=4, neck=8, head=4, jaw=12, tail=-50, fall=9)),
                  (.60, dict(z=-.05, pitch=0, fall=88, neck=4, head=6, yaw=12, jaw=15, up=.062, drop=.22, fy=-.09, fz=.03, fp=30, hy=.06, hz=.03, hp=28, sy=.08, ly=-.10, tail=-46, end=-6)), (.70, dict(fall=80, up=.075, yaw=0)), (.80, dict(fall=87, up=.062, yaw=15, jaw=8)),
                  (1, dict(fall=87, yaw=17, jaw=6, sway=8)))
dog_leap = keyed((0, dict(z=-.13, pitch=-4, neck=6)), (.34, dict(z=.11, pitch=-15, spine=-5, neck=8, fy=-.06, fz=.26, fp=24, hy=.12, hz=.05, hp=40, tail=-20)), (.7, dict(z=.30, pitch=-4, spine=6, fy=-.10, fz=.36, fp=12, hy=.04, hz=.36, hp=34)), (1, dict(z=.28, pitch=3, spine=2, fy=-.12, fz=.26, fp=2, hy=-.02, hz=.32, hp=20)))


def dog_fall(t):
    a = TAU * t
    return pose(z=.28 + .01 * S(a), pitch=3, spine=2, neck=2 * S(a), fy=-.12, fz=.26 + .015 * S(a), fp=2, hy=-.02, hz=.32 + .015 * S(a + 1), hp=20, tail=-14 + 7 * S(a), sway=6 * S(a))


PETS = {
    "scrub_hound": dict(fix=belly_four, rounds=9, layout=hound, toe=dict(Hand=.17, Foot=.21), clips=dict(Idle=(90, dog_idle, 1), Run=(13, gallop, 1), Attack1=(14, dog_bite, 0), Hit=(11, dog_hurt, 0), Death=(36, dog_death, 0), Jump=(14, dog_leap, 0), Fall=(30, dog_fall, 1), Walk=(26, pad, 1), Sit=(90, dog_sit, 1))),
    "domehead": dict(fix=belly_two, rounds=9, layout=runner(((0, -.27, .87), (0, -.39, .97), (0, -.48, 1.02)), 1.12, (0, -.60, .955), (0, -.93, .96)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.54, .13, 9, .030, 3.0), 13, ram, 20, two_death(.17, .065)) | dict(Attack2=(33, charge, 0))),
    "glass_raptor": dict(fix=belly_two, rounds=9, layout=runner(((0, -.27, .85), (0, -.385, .98), (0, -.455, 1.065)), 1.18, (0, -.575, 1.010), (0, -.93, 1.03)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.60, .15, 13, .036, 1.8), 12, snap, 16, two_death(.15, .075))),
}
