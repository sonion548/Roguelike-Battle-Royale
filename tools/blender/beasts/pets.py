"""Skeletons and clips of the beasts besides the drake. Poses are made of the same numbers (bones.pose); see bones.BASE for their names."""
import math

import bones
from bones import C, S, TAU, both, keyed, pose, turn


def grown(p, at, k):
    return tuple(a + (x - a) * k for x, a in zip(p, at))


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
two_death = two_keyed((0, S0), (.16, dict(y=.05, pitch=-10, neck=-16, head=-10, jaw=24, arm=-30, arm2=-30)), (.46, dict(y=.0, z=-.36, pitch=9, neck=8, head=6, jaw=10, tail=-9, wide=.05)),
                      (.64, dict(z=-.555, pitch=3, chest=5, neck=52, head=-26, jaw=3, roll=3, tail=-7, end=-12, arm=10, arm2=10, elbow=-60)), (.76, dict(z=-.540, neck=48, head=-24)), (1, dict(z=-.545, chest=4, neck=54, head=-28, jaw=2, sway=10, arm=10, arm2=10, elbow=-60)))
two_leap = two_keyed((0, dict(z=-.16, pitch=8, neck=-6, tail=-8, arm=-20, arm2=-20)), (.34, dict(z=.12, pitch=-14, neck=4, tail=10, hy=.08, hz=.06, hp=50)), (.7, dict(z=.32, pitch=-6, hy=-.02, hz=.44, hp=26, arm=-34, arm2=-34)), (1, dict(z=.30, pitch=-2, hy=-.06, hz=.34, hp=8)))


def two_fall(t):
    a = TAU * t
    return two(z=.30 + .01 * S(a), pitch=-2 + S(a), neck=2, hy=-.06, hz=.34 + .02 * S(a + 1), hp=8, tail=8 + 4 * S(a), sway=6 * S(a), arm=-34 + 6 * S(a), arm2=-34 - 6 * S(a))


def rest(t):
    """Sits like a hen: belly down, legs folded, head up."""
    a = TAU * t
    return two(z=-.545 + .005 * S(a), pitch=-4, chest=1 * S(a), neck=-10 + S(a), head=8, yaw=10 * S(a - .7), tail=-2, end=-6, sway=7 * S(a), wide=.05, arm=0, arm2=0, elbow=-55)


ram = two_keyed((0, S0), (.32, dict(y=.12, z=-.09, pitch=-13, neck=-24, head=6, tail=9, arm=-20, arm2=-20)), (.50, dict(y=-.24, z=-.10, pitch=17, neck=30, head=34, tail=-12, arm=-36, arm2=-36)), (.60, dict(y=-.20, neck=26, head=30, z=-.08)),
                (.76, dict(y=-.07, z=-.04, pitch=4, neck=2, head=4, yaw=8, tail=0)), (1, dict(bones.BASE, **S0)))
snap = two_keyed((0, S0), (.26, dict(y=.10, z=-.10, pitch=-7, neck=-26, head=-4, jaw=14, tail=8, arm=-48, arm2=-48, elbow=-26)), (.44, dict(y=-.24, z=-.05, pitch=13, neck=22, head=-8, jaw=36, tail=-9, arm=20, arm2=20, elbow=10)),
                 (.54, dict(y=-.26, neck=26, head=6, jaw=0, arm=34, arm2=34)), (.72, dict(y=-.12, neck=6, head=2, yaw=-16, pitch=5)), (1, dict(bones.BASE, **S0)))


def two_clips(run, frames, attack, a_frames):
    return dict(Idle=(90, two_idle, 1), Run=(frames, run, 1), Attack1=(a_frames, attack, 0), Hit=(11, two_hurt, 0), Death=(36, two_death, 0), Jump=(14, two_leap, 0), Fall=(30, two_fall, 1), Walk=(30, two_walk, 1), Sit=(80, rest, 1))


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
    q["paws"] = {n: foot((t - ph) % 1, .50 if "Foot" in n else .46, .28, .19, 30, .02 if "Foot" in n else -.04) for n, ph in (("LeftFoot", 0), ("RightFoot", .11), ("LeftHand", .47), ("RightHand", .60))}
    return q


def pad(t):
    return {**bones.walk(t), "aim": {}}


def dog_idle(t):
    a = TAU * t
    wag = S(a * 6) * max(0, S(a)) ** 1.5
    return pose(z=-.008 + .006 * S(2 * a), chest=1.0 * S(2 * a), neck=1.5 * S(2 * a - .6), head=2 * S(a), yaw=14 * S(a - .5), jaw=4 + 3 * S(4 * a), tail=-6, sway=14 * wag)


def dog_sit(t):
    a = TAU * t
    return pose(y=-.13, z=-.40, pitch=-40, spine=5, chest=8 + S(a), neck=18, head=9 + S(a), yaw=9 * S(a - .4), jaw=4 + 2 * S(3 * a), fy=-.01, hy=-.13, wide=.012, tail=62, end=12, sway=12 * S(a * 3) * max(0, S(a)))


D0 = dict(z=-.008, jaw=3)
dog_bite = keyed((0, D0), (.26, dict(y=.10, z=-.09, pitch=-3, neck=-14, head=-10, jaw=20, tail=-14)), (.46, dict(y=-.20, z=-.03, pitch=5, neck=22, head=-10, jaw=34, tail=4)), (.56, dict(y=-.21, neck=24, head=4, jaw=0)), (.68, dict(y=-.14, yaw=20, neck=12)),
                 (.80, dict(y=-.08, yaw=-12, neck=4)), (1, dict(bones.BASE, **D0)))
dog_hurt = keyed((0, D0), (.22, dict(y=.08, z=-.06, pitch=-4, neck=-8, head=20, yaw=20, jaw=14, tail=-46)), (.5, dict(y=.03, neck=0, head=6, yaw=6, jaw=6, tail=-22)), (1, dict(bones.BASE, **D0)))
dog_death = keyed((0, D0), (.16, dict(y=.05, neck=-18, head=-8, jaw=20)), (.46, dict(z=-.33, pitch=6, neck=10, head=6, jaw=9, fy=-.10, hy=-.02, wide=.03, tail=-52, end=-20)), (.64, dict(z=-.430, pitch=1, chest=6, neck=44, head=-18, jaw=3, fy=-.16, hy=.17, wide=.06, tail=-60, end=-26)),
                  (.76, dict(z=-.418, neck=41)), (1, dict(z=-.428, neck=46, head=-20, sway=9)))
dog_leap = keyed((0, dict(z=-.13, pitch=-4, neck=6)), (.34, dict(z=.11, pitch=-15, spine=-5, neck=8, fy=-.06, fz=.26, fp=24, hy=.12, hz=.05, hp=40, tail=-20)), (.7, dict(z=.30, pitch=-4, spine=6, fy=-.10, fz=.36, fp=12, hy=.04, hz=.36, hp=34)), (1, dict(z=.28, pitch=3, spine=2, fy=-.12, fz=.26, fp=2, hy=-.02, hz=.32, hp=20)))


def dog_fall(t):
    a = TAU * t
    return pose(z=.28 + .01 * S(a), pitch=3, spine=2, neck=2 * S(a), fy=-.12, fz=.26 + .015 * S(a), fp=2, hy=-.02, hz=.32 + .015 * S(a + 1), hp=20, tail=-14 + 7 * S(a), sway=6 * S(a))


PETS = {
    "scrub_hound": dict(layout=hound, toe=dict(Hand=.17, Foot=.21), clips=dict(Idle=(90, dog_idle, 1), Run=(13, gallop, 1), Attack1=(14, dog_bite, 0), Hit=(11, dog_hurt, 0), Death=(36, dog_death, 0), Jump=(14, dog_leap, 0), Fall=(30, dog_fall, 1), Walk=(26, pad, 1), Sit=(90, dog_sit, 1))),
    "domehead": dict(layout=runner(((0, -.27, .87), (0, -.39, .97), (0, -.48, 1.02)), 1.12, (0, -.60, .955), (0, -.93, .96)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.54, .13, 9, .030, 3.0), 13, ram, 20)),
    "glass_raptor": dict(layout=runner(((0, -.27, .85), (0, -.385, .98), (0, -.455, 1.065)), 1.18, (0, -.575, 1.010), (0, -.93, 1.03)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.60, .15, 13, .036, 1.8), 12, snap, 16)),
}
