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
    q = pose(z=-.035 + .050 * S(a + 2.3), pitch=-6 * S(a + .4), spine=15 * S(a + 1.2), chest=-5 * S(a + 1.2), neck=6 + 7 * S(a + .9), head=-4 - 6 * S(a + .7), jaw=5, tail=-26 + 7 * S(a - .4), end=-10, sway=4 * S(a))
    q["paws"] = {n: foot((t - ph) % 1, .76 if "Foot" in n else .72, .25, .17, 30, .075 if "Foot" in n else -.04) for n, ph in (("LeftFoot", 0), ("RightFoot", .11), ("LeftHand", .47), ("RightHand", .60))}
    return q


def pad(t):
    a = TAU * t
    q = pose(z=-.012 + .008 * S(2 * a), chest=1.5 * S(2 * a), neck=2 + 4 * S(2 * a), head=-2 * S(2 * a), yaw=2 * S(a), jaw=4, tail=-6, sway=9 * S(a))
    q["paws"] = {n: foot((t - ph) % 1, .37, .62, .085, 24, 0) for n, ph in (("LeftFoot", 0), ("LeftHand", .25), ("RightFoot", .5), ("RightHand", .75))}
    return q


def dog_idle(t):
    a = TAU * t
    wag = S(a * 6) * max(0, S(a)) ** 1.5
    return pose(z=-.008 + .006 * S(2 * a), chest=1.0 * S(2 * a), neck=1.5 * S(2 * a - .6), head=2 * S(a), yaw=14 * S(a - .5), jaw=4 + 3 * S(4 * a), tail=-6, sway=14 * wag)


def dog_sit(t):
    a = TAU * t
    return pose(y=-.15, z=-.455, pitch=-46, spine=12, chest=14 + S(a), neck=12, head=9 + S(a), yaw=9 * S(a - .4), jaw=4 + 2 * S(3 * a), fy=-.03, hy=-.25, wide=.03, tail=22, end=-4, sway=12 * S(a * 3) * max(0, S(a)))


D0 = dict(z=-.008, jaw=3)
dog_bite = keyed((0, D0), (.26, dict(y=.13, z=-.10, pitch=-3, neck=-14, head=-10, jaw=20, tail=-14)), (.38, dict(sy=-.09, sz=.08, y=-.06)), (.48, dict(sy=-.20, sz=0, y=-.30, z=-.05, pitch=5, neck=22, head=-10, jaw=34, tail=4)), (.56, dict(y=-.31, neck=24, head=4, jaw=0)), (.68, dict(y=-.20, yaw=20, neck=12)),
                 (.80, dict(sy=-.06, sz=.04, y=-.08, yaw=-12, neck=4)), (1, dict(bones.BASE, **D0)))
dog_hurt = keyed((0, D0), (.22, dict(y=.08, z=-.06, pitch=-4, neck=-8, head=20, yaw=20, jaw=14, tail=-46)), (.5, dict(y=.03, neck=0, head=6, yaw=6, jaw=6, tail=-22)), (1, dict(bones.BASE, **D0)))
dog_death = keyed((0, dict(D0, edge=.145)), (.15, dict(y=.05, neck=-18, head=-8, jaw=20)), (.32, dict(y=0, z=-.17, pitch=9, neck=8, head=4, jaw=12, tail=-50, fall=10)), (.46, dict(z=-.15, pitch=11, fall=46, up=.0)), (.55, dict(z=-.10, pitch=8, fall=80, up=.03)),
                  (.62, dict(z=-.05, pitch=0, fall=88, neck=4, head=6, yaw=12, jaw=15, up=.062, drop=.22, fy=-.09, fz=.03, fp=30, hy=.06, hz=.03, hp=28, sy=.08, ly=-.10, tail=-46, end=-6)), (.69, dict(fall=83, up=.070, yaw=0, fz=.09, hz=.10)), (.80, dict(fall=87, fz=.03, hz=.03, up=.062, yaw=15, jaw=8)),
                  (1, dict(fall=87, yaw=17, jaw=6, sway=8)))
dog_leap = keyed((0, dict(z=-.13, pitch=-4, neck=6)), (.34, dict(z=.11, pitch=-15, spine=-5, neck=8, fy=-.06, fz=.26, fp=24, hy=.12, hz=.05, hp=40, tail=-20)), (.7, dict(z=.30, pitch=-4, spine=6, fy=-.10, fz=.36, fp=12, hy=.04, hz=.36, hp=34)), (1, dict(z=.28, pitch=3, spine=2, fy=-.12, fz=.26, fp=2, hy=-.02, hz=.32, hp=20)))


def dog_fall(t):
    a = TAU * t
    return pose(z=.28 + .01 * S(a), pitch=3, spine=2, neck=2 * S(a), fy=-.12, fz=.26 + .015 * S(a), fp=2, hy=-.02, hz=.32 + .015 * S(a + 1), hp=20, tail=-14 + 7 * S(a), sway=6 * S(a))


def feathered(layout):
    """Adds the bones of feather_wing() to a layout."""
    def lay(b):
        s0, el, wr, tips = b.joints["wing"]
        n = (tips[0] - wr).cross(tips[2] - wr).normalized()
        bones.REST["N"] = n if n.z > 0 or n.y < 0 else -n
        return both({**{k: v for k, v in layout(b).items() if not k.startswith("Right")}, "LeftWing1": ("Chest", tuple(s0), tuple(el)), "LeftWing2": ("LeftWing1", tuple(el), tuple(wr)),
                     **{"LeftWing3" + c: ("LeftWing2", tuple(wr), tuple(t)) for c, t in zip("abcd", tips)}})
    return lay


def beating(fn, w):
    """w(t) = (fold, flap, tips) of the wings, laid over any movement."""
    return lambda t: {**fn(t), "aim": bones.wings(*w(t))}


def flights(clips, power=1.0):
    """Wings for the clips of a four-legged animal: carried on the back, shaken out now and then, beating once per stride at full speed, spread in the air."""
    bump = lambda t, m, r: max(0, 1 - abs(t - m) / r) ** 2 * (3 - 2 * max(0, 1 - abs(t - m) / r))  # noqa: E731
    beat = lambda t: (.20 + .26 * max(0, S(TAU * t - 2.4)), 6 + 32 * power * C(TAU * t + .7), -2 + 40 * power * C(TAU * t - .15))  # noqa: E731
    w = dict(Idle=lambda t: (1 - .30 * bump(t, .62, .11), 8 * bump(t, .62, .11), 10 * bump(t, .65, .11)), Run=beat, Hit=lambda t: (1 - .34 * bump(t, .3, .3), 14 * bump(t, .3, .3), 0),
             Walk=lambda t: (1, 2 * S(2 * TAU * t), 0), Jump=lambda t: (max(.04, .7 - 3 * t), 46 - 74 * bump(t, .52, .42), 40 - 80 * bump(t, .62, .42)), Fall=lambda t: (.05, 10 + 4 * S(TAU * t), 4 + 6 * S(TAU * t - .7)))
    return {n: (f, beating(fn, w[n]) if n in w else fn, l) for n, (f, fn, l) in clips.items()}



PETS = {
    "scrub_hound": dict(fix=belly_four, rounds=9, layout=hound, toe=dict(Hand=.17, Foot=.21), clips=dict(Idle=(90, dog_idle, 1), Run=(13, gallop, 1), Attack1=(14, dog_bite, 0), Hit=(11, dog_hurt, 0), Death=(36, dog_death, 0), Jump=(14, dog_leap, 0), Fall=(30, dog_fall, 1), Walk=(26, pad, 1), Sit=(90, dog_sit, 1))),
    "domehead": dict(fix=belly_two, rounds=9, layout=runner(((0, -.27, .87), (0, -.39, .97), (0, -.48, 1.02)), 1.12, (0, -.60, .955), (0, -.93, .96)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.54, .13, 9, .030, 3.0), 13, ram, 20, two_death(.17, .065)) | dict(Attack2=(33, charge, 0))),
    "glass_raptor": dict(fix=belly_two, rounds=9, layout=runner(((0, -.27, .85), (0, -.385, .98), (0, -.455, 1.065)), 1.18, (0, -.575, 1.010), (0, -.93, 1.03)), toe=dict(Hand=.1, Foot=.33), clips=two_clips(two_run(.60, .15, 13, .036, 1.8), 12, snap, 16, two_death(.15, .075))),
}


# ---------------------------------------------------------------- the other four-legged animals

LENGTHS = ("y", "z", "fy", "fz", "hy", "hz", "wide", "edge", "up", "drop", "sy", "sz", "ly", "lz")


def four(spine_, neck, nose, hinge, tail, arm, leg_, big=1.0, ears=None, extra=None):
    """Layout of a four-legged animal. spine_ = rump, loin, middle, chest; neck = (root, skull); tail, arm, leg_ = four points down to the tip; big = how much the head was enlarged."""
    def layout(b):
        z = neck[1]
        h, n = grown(hinge, z, big), grown(nose, z, big)
        r, l, m, c = spine_
        return both({
            "Root": (None, (0, .10, 0), (0, .10, .20)), "Hips": ("Root", r, l), "Spine": ("Hips", l, m), "Chest": ("Spine", m, c), "Neck": ("Chest", neck[0], z), "Head": ("Neck", z, n), "Jaw": ("Head", h, (0, n[1], n[2] - .08)),
            "Tail1": ("Hips", tail[0], tail[1]), "Tail2": ("Tail1", tail[1], tail[2]),
            "LeftUpperArm": ("Chest", arm[0], arm[1]), "LeftLowerArm": ("LeftUpperArm", arm[1], arm[2]), "LeftHand": ("LeftLowerArm", arm[2], arm[3]),
            "LeftUpperLeg": ("Hips", leg_[0], leg_[1]), "LeftLowerLeg": ("LeftUpperLeg", leg_[1], leg_[2]), "LeftFoot": ("LeftLowerLeg", leg_[2], leg_[3]),
        } | ({"Ears": ("Head", *(grown(p, z, big) for p in ears))} if ears else {}) | (extra or {}))
    return layout


def middle(width, y0, y1):
    """The skin between the thighs belongs to the hips."""
    def fix(p, w):
        if abs(p[0]) < width and y0 < p[1] < y1:
            w = give(w, ("LeftUpperLeg", "RightUpperLeg"), "Hips", min(1, (width - abs(p[0])) / (width * .45)))
        return w
    return fix


def run4(reach, lift, bounce, bend, order=(0, .11, .47, .60), duty=.25, tuck=30, back=(.05, -.03), rock=5, tail=0, nod=6):
    """order = when left hind, right hind, left fore and right fore foot land."""
    def fn(t):
        a = TAU * t
        q = pose(z=-bounce * .8 + bounce * S(a + 2.3), pitch=-rock * S(a + .4), spine=bend * S(a + 1.2), chest=-.4 * bend * S(a + 1.2), neck=nod * S(a + .9), head=-nod * .8 * S(a + .7), jaw=4, tail=tail + 7 * S(a - .4), sway=4 * S(a))
        q["paws"] = {n: foot((t - ph) % 1, reach, duty, lift, tuck, back[0] if "Foot" in n else back[1]) for n, ph in zip(("LeftFoot", "RightFoot", "LeftHand", "RightHand"), order)}
        return q
    return fn


def walk4(reach, lift, k, nod=4):
    def fn(t):
        a = TAU * t
        q = pose(z=(-.012 + .008 * S(2 * a)) * k, roll=1.5 * S(a), chest=1.2 * S(2 * a), neck=nod * S(2 * a), head=-.5 * nod * S(2 * a), yaw=2 * S(a), jaw=3, sway=8 * S(a))
        q["paws"] = {n: foot((t - ph) % 1, reach, .62, lift, 22, 0) for n, ph in (("LeftFoot", 0), ("LeftHand", .25), ("RightFoot", .5), ("RightHand", .75))}
        return q
    return fn


def idle4(k, breath=1.0, look=12, nod=0):
    def fn(t):
        a = TAU * t
        return pose(z=(-.008 + .006 * S(2 * a)) * k, chest=breath * S(2 * a), neck=1.5 * S(2 * a - .6) + nod * max(0, S(a)), head=2 * S(a), yaw=look * S(a - .5), jaw=3 + 2 * S(2 * a), sway=12 * S(a * 5) * max(0, S(a)) ** 1.5)
    return fn


def keys4(k, *keys):
    """Like keyed, with every length times k (the size of the animal)."""
    return keyed(*[(t, {n: v * k if n in LENGTHS else v for n, v in q.items()}) for t, q in keys])


def fall4(k, edge, up, neck=0, aside=0):  # aside: how far the head rolls upright while the body lies, for antlers
    return keys4(k, (0, dict(edge=edge / k)), (.15, dict(y=.05, neck=-14, head=-8, jaw=18)), (.32, dict(y=0, z=-.15, pitch=8, neck=8, head=4, jaw=12, fall=10)), (.46, dict(z=-.13, pitch=9, fall=46)), (.55, dict(z=-.08, pitch=6, fall=80, tilt=aside, up=up * .5 / k)),
                 (.62, dict(z=-.04, pitch=0, fall=88, neck=neck + 4, head=6, yaw=10, tilt=aside, jaw=14, up=up / k, drop=.20, fy=-.09, fz=.03, fp=30, hy=.06, hz=.03, hp=28, sy=.08, ly=-.10)), (.69, dict(fall=83, up=up * 1.1 / k, yaw=0, fz=.09, hz=.10)),
                 (.80, dict(fall=87, up=up / k, fz=.03, hz=.03, yaw=12, jaw=8)), (1, dict(fall=87, yaw=14, jaw=5, sway=6)))


def leap4(k, rise=1.0):
    return (keys4(k, (0, dict(z=-.13, pitch=-4, neck=6)), (.34, dict(z=.11, pitch=-15, spine=-5, neck=8, fy=-.06, fz=.26, fp=24, hy=.12, hz=.05, hp=40)), (.7, dict(z=.30 * rise, pitch=-4, spine=6, fy=-.10, fz=.36 * rise, fp=12, hy=.04, hz=.36 * rise, hp=34)),
                  (1, dict(z=.28 * rise, pitch=3, spine=2, fy=-.12, fz=.26 * rise, fp=2, hy=-.02, hz=.32 * rise, hp=20))),
            lambda t: pose(z=(.28 * rise + .01 * S(TAU * t)) * k, pitch=3, spine=2, neck=2 * S(TAU * t), fy=-.12 * k, fz=(.26 * rise + .015 * S(TAU * t)) * k, fp=2, hy=-.02 * k, hz=(.32 * rise + .015 * S(TAU * t + 1)) * k, hp=20, tail=-8 + 6 * S(TAU * t), sway=6 * S(TAU * t)))


def hurt4(k):
    return keys4(k, (0, {}), (.22, dict(y=.08, z=-.06, pitch=-4, neck=-8, head=16, yaw=18, jaw=14, tail=-20)), (.55, dict(y=.05, neck=-3, head=8, yaw=9, jaw=8)), (1, dict(bones.BASE)))


def sit4(k, z, pitch, hy, up=0):
    return lambda t: pose(y=-.13 * k, z=z, pitch=-pitch, spine=pitch * .25, chest=pitch * .28 + S(TAU * t), neck=pitch * .25, head=pitch * .2 + S(TAU * t), yaw=9 * S(TAU * t - .4), jaw=4, fy=-.02 * k, hy=hy, wide=.03 * k, tail=pitch * .4)


def four_clips(k, run, frames, attack, long_, walk, idle, edge, up, sit, rise=1.0, neck=0, aside=0):
    jump, fall = leap4(k, rise)
    return dict(Idle=(90, idle, 1), Run=(frames, run, 1), Attack1=(long_, attack, 0), Hit=(11, hurt4(k), 0), Death=(38, fall4(k, edge, up, neck, aside), 0), Jump=(14, jump, 0), Fall=(30, fall, 1), Walk=(30, walk, 1), Sit=(90, sit, 1))


# the bear rises on its hind legs and comes down with both paws; the elk sweeps its antlers up; the badger rakes with its left shovel, then bites
slam = keys4(1.0, (0, {}), (.30, dict(y=.10, z=.05, pitch=-24, chest=-6, neck=14, head=10, jaw=16, fy=-.06, fz=.42, fp=30)), (.42, dict(pitch=-27, z=.06, jaw=30, fz=.48)), (.54, dict(y=-.12, z=-.07, pitch=5, chest=5, neck=8, head=-6, jaw=26, fy=-.16, fz=0, fp=0)), (.66, dict(z=-.09, jaw=6, neck=12)), (1, dict(bones.BASE)))
gore = keys4(1.0, (0, {}), (.28, dict(y=.10, z=-.10, pitch=6, neck=66, head=14, yaw=52, tilt=24, twist=8, sy=.05)), (.38, dict(y=.06, neck=72, head=16, yaw=48)), (.54, dict(y=-.24, z=-.06, pitch=2, neck=52, head=0, yaw=-50, tilt=-26, twist=-10, jaw=10, sy=-.16)),
             (.64, dict(y=-.24, neck=6, head=-10, yaw=-44, tilt=-14)), (.80, dict(y=-.10, z=-.02, pitch=0, neck=0, head=0, yaw=-12, tilt=0, twist=0, sy=-.04)), (1, dict(bones.BASE)))
rake = keys4(1.0, (0, {}), (.20, dict(y=.10, z=-.05, pitch=-18, roll=-9, neck=-4, head=8, jaw=18, sy=-.32, sz=.62, twist=14)), (.27, dict(y=.08, sz=.64, sy=-.36)), (.40, dict(y=-.12, z=-.06, pitch=6, roll=13, neck=6, sy=.10, sz=.02, yaw=-14, jaw=16, twist=-20)),
             (.52, dict(y=-.32, z=-.02, roll=0, sy=-.12, sz=0, neck=4, head=-12, yaw=0, jaw=36, twist=0)), (.60, dict(y=-.33, head=6, jaw=0, neck=12)), (.70, dict(y=-.24, yaw=22, tilt=14)), (.80, dict(y=-.14, yaw=-20, tilt=-12)), (.90, dict(y=-.04, yaw=8, tilt=4)), (1, dict(bones.BASE)))


def digs(t):
    """Rump high, both shovels in turn reach out, bite into the earth and throw it back under the belly; the head dips with every stroke."""
    on = min(1, t / .15, (1 - t) / .15)
    a = TAU * t * 3
    q = pose(y=.02 * on, z=-.015 * on, pitch=12 * on, spine=5 * S(2 * a) * on, neck=(-7 + 7 * S(2 * a + .8)) * on, head=(6 - 4 * S(2 * a + .8)) * on, jaw=4, roll=12 * S(a) * on, twist=14 * S(a) * on, tail=-26 * on, sway=14 * S(a) * on)
    for n, ph in (("LeftHand", 0), ("RightHand", math.pi)):
        q["paws"][n] = (((.05 if n[0] == 'L' else -.05) * on, (-.09 - .27 * C(a + ph)) * on, .27 * max(0, S(a + ph)) * on), 40 * max(0, S(a + ph)) * on)
    return q


digger_death = keys4(.72, (0, dict(edge=.26 / .72)), (.15, dict(y=.05, neck=-14, head=-8, jaw=18)), (.32, dict(y=0, z=-.12, pitch=8, neck=8, head=4, jaw=12, fall=10)), (.46, dict(z=-.10, pitch=9, fall=46, up=.08, fy=.10, fz=.12, sy=.0, sz=.10)),
                     (.55, dict(z=-.06, pitch=6, fall=80, up=.13, fy=.22, fz=.20, sz=.14)), (.62, dict(z=-.04, pitch=0, fall=88, neck=16, head=14, yaw=14, jaw=14, up=.15, drop=.30, fy=.20, fz=.16, fp=50, hy=.0, hz=.06, hp=28, sy=.04, sz=.12, ly=-.10)), (.69, dict(fall=83, up=.18, yaw=4)),
                     (.80, dict(fall=88, up=.15, yaw=18, jaw=8)), (1, dict(fall=88, yaw=20, jaw=5, sway=6)))


def spring(k):
    """The elk's leap: crouch, forelegs folded tight under the chest, hind legs stretched out behind."""
    up = dict(z=.34, pitch=-13, spine=-4, neck=6, head=4, fy=.10, fz=.62, fp=62, hy=.26, hz=.16, hp=52, tail=-24)
    return keys4(k, (0, dict(z=-.15, pitch=-5, neck=10)), (.30, up), (.62, dict(z=.36, pitch=-3, fy=.02, fz=.58, hy=.20, hz=.30, hp=48)), (1, dict(z=.28, pitch=3, spine=2, fy=-.12, fz=.30, fp=2, hy=-.02, hz=.37, hp=20)))


def hurt_more(k, neck, y, twist):
    return keys4(k, (0, {}), (.24, dict(y=y, z=-.07, pitch=-6, neck=-neck, head=-neck * .3, yaw=22, tilt=10, twist=twist, jaw=16, tail=-20)), (.55, dict(y=y * .6, neck=-3, head=8, yaw=9, tilt=4, twist=twist * .4, jaw=8)), (1, dict(bones.BASE)))


PETS |= {
    "mossback": dict(fix=middle(.13, .05, .75), rounds=9, toe=dict(Hand=.16, Foot=.20),
                     layout=four(((0, .62, .84), (0, .34, .82), (0, .06, .82), (0, -.38, .96)), ((0, -.38, .98), (0, -.66, 1.00)), (0, -1.10, .95), (0, -.78, .92), ((0, .80, .90), (0, .88, .875), (0, .97, .83)),
                                 ((.22, -.32, .80), (.292, -.222, .405), (.286, -.325, .145), (.288, -.47, .03)), ((.17, .50, .70), (.265, .325, .385), (.272, .500, .165), (.276, .30, .03)), 1.12),
                     clips=four_clips(1.15, run4(.72, .16, .050, 9, (0, .16, .44, .62), .30, 26, (.04, -.02), 4, 0, 7), 17, slam, 22, walk4(.44, .10, 1.2, 5), idle4(1.2, 1.3, 14), .30, .07, sit4(1.2, -.40, 38, -.20))),
    "long_elk": dict(fix=middle(.09, .05, .62), rounds=9, toe=dict(Hand=.09, Foot=.16),
                     layout=four(((0, .56, 1.24), (0, .32, 1.22), (0, .06, 1.20), (0, -.34, 1.32)), ((0, -.36, 1.34), (0, -.66, 1.78)), (0, -1.09, 1.69), (0, -.79, 1.755), ((0, .64, 1.28), (0, .74, 1.24), (0, .84, 1.11)),
                                 ((.11, -.255, 1.08), (.145, -.300, .57), (.145, -.272, .18), (.145, -.36, .02)), ((.10, .42, 1.12), (.150, .265, .80), (.150, .485, .515), (.150, .37, .02)), 1.08),
                     clips=four_clips(1.5, run4(1.10, .30, .075, 8, (0, .10, .46, .58), .22, 40, (.08, -.05), 5, -10, 6), 15, gore, 20, walk4(.62, .16, 1.5, 4), idle4(1.5, .8, 16, 6), .25, -.045, sit4(1.4, -.10, 8, -.03), 1.15, 10, -66) | dict(Jump=(14, spring(1.5), 0), Hit=(11, hurt_more(1.4, 26, .10, 10), 0))),
    "loam_digger": dict(fix=middle(.11, .0, .55), rounds=9, toe=dict(Hand=.24, Foot=.12),
                        layout=four(((0, .48, .53), (0, .28, .53), (0, .05, .53), (0, -.32, .52)), ((0, -.34, .52), (0, -.58, .525)), (0, -1.12, .45), (0, -.78, .45), ((0, .55, .52), (0, .69, .49), (0, .88, .465)),
                                    ((.17, -.26, .44), (.278, -.222, .238), (.286, -.305, .105), (.290, -.47, .03)), ((.145, .37, .41), (.230, .285, .223), (.236, .375, .100), (.238, .25, .03))),
                        clips=four_clips(.72, run4(.50, .11, .050, 17, (0, .12, .45, .58), .28, 26, (.03, -.02), 5, -6, 6), 12, rake, 18, walk4(.28, .06, .8, 5), idle4(.8, 1.2, 14, 12), .26, .11, sit4(.8, -.20, 28, -.12)) | dict(Attack2=(30, digs, 1), Hit=(11, hurt_more(.9, 22, .13, 12), 0), Death=(38, digger_death, 0))),
}


# ---------------------------------------------------------------- small.py: legs after the plan of the hound

def plan(name):
    """The bones of the stretched legs; and how far the toes reach in front of the ankles."""
    from small import LEGS, moved
    f, h = LEGS[name]["fore"], LEGS[name]["hind"]
    return ([moved(p, f, -.20) for p in ((.105, -.215, .690), (.152, -.092, .432), (.158, -.200, .130), (.160, -.300, .030))],
            [moved(p, h, .40) for p in ((.095, .390, .660), (.150, .238, .402), (.158, .435, .205), (.161, .310, .030))], dict(Hand=.17 * f[0], Foot=.21 * h[0]))


def small(name, spine_, neck, nose, hinge, tail, big, width, clips, ears=None, extra=None):
    arm, leg_, toe = plan(name)
    return dict(fix=middle(width, 0, .60), rounds=9, toe=toe, layout=four(spine_, neck, nose, hinge, tail, arm, leg_, big, ears, extra), clips=clips)


# the boar throws its tusks up; before a charge it paws the ground with its head low; the jackal shouts twice; the skunk stamps and spreads its tail
toss = keys4(1.0, (0, {}), (.30, dict(y=.11, z=-.07, pitch=5, neck=20, head=16, jaw=6)), (.48, dict(y=-.20, z=-.05, neck=14, head=6, pitch=4)), (.60, dict(y=-.27, z=.03, pitch=-9, neck=-20, head=-22, yaw=16, tilt=14, jaw=16)), (.74, dict(y=-.18, neck=-10, head=-10)), (1, dict(bones.BASE)))
paw_ = keys4(1.0, (0, {}), (.12, dict(z=-.06, pitch=7, neck=16, head=14, sy=.14, sz=.10)), (.22, dict(sy=.20, sz=0)), (.30, dict(sy=-.02, sz=.10)), (.40, dict(sy=.18, sz=0, y=.05)), (.50, dict(sy=0, y=-.04, z=-.05, pitch=7, neck=12, head=12)), (.88, dict(neck=12, head=12)), (1, dict(bones.BASE)))
swipe = keys4(1.0, (0, {}), (.22, dict(y=.09, z=-.03, pitch=-15, roll=-8, neck=0, head=4, jaw=16, sy=-.26, sz=.66, sx=.10, twist=16, yaw=6, sway=26)), (.36, dict(y=-.14, z=-.05, pitch=-2, roll=8, sy=-.40, sz=.36, sx=-.20, twist=-15, yaw=12, jaw=26, sway=-24)), (.50, dict(y=-.17, z=-.06, pitch=1, roll=10, sy=-.36, sz=.26, sx=-.30, twist=-18, yaw=12, sway=-28)), (.66, dict(y=-.16, z=-.04, pitch=3, roll=3, sy=-.16, sz=0, sx=-.08, twist=-4, yaw=2, jaw=6, sway=-6)), (1, dict(bones.BASE)))
bark = keys4(1.0, (0, {}), (.14, dict(y=.06, z=-.04, pitch=-2, neck=8, head=10, jaw=-8)), (.26, dict(y=-.08, z=.01, pitch=-6, neck=-14, head=-12, jaw=46, fz=.05, tail=-16)), (.40, dict(jaw=-6, neck=2, head=4, y=.01, z=-.02, fz=0, pitch=-1)), (.52, dict(y=-.10, z=.02, pitch=-7, neck=-18, head=-14, jaw=48, fz=.06, tail=-26)), (.70, dict(jaw=10, neck=-4, head=0, fz=0)), (1, dict(bones.BASE)))
stamp = keys4(.6, (0, {}), (.18, dict(z=.04, pitch=-12, fz=.20, tail=16, neck=6)), (.32, dict(z=-.05, pitch=4, fz=0, tail=-26, end=-10, neck=10, head=8, jaw=14)), (.50, dict(z=.04, pitch=-12, fz=.20, tail=12, jaw=6)), (.64, dict(z=-.06, pitch=5, fz=0, tail=-30, end=-12, jaw=18)), (1, dict(bones.BASE)))

PETS |= {
    "bristle_boar": small("bristle_boar", ((0, .50, .62), (0, .30, .62), (0, .06, .63), (0, -.34, .70)), ((0, -.34, .70), (0, -.56, .69)), (0, -1.07, .55), (0, -.75, .56), ((0, .57, .68), (0, .645, .59), (0, .67, .44)), 1.08, .10,
                          four_clips(.95, run4(.62, .13, .045, 10, (0, .13, .46, .60), .27, 28, (.05, -.03), 6, 0, 6), 13, toss, 16, walk4(.34, .07, .9, 5), idle4(.9, 1.2, 12, 6), .24, .06, sit4(.9, -.26, 30, -.14)) | dict(Attack2=(33, paw_, 0), Hit=(11, hurt_more(.9, 14, .12, 10), 0))),
    "marsh_lynx": small("marsh_lynx", ((0, .48, .72), (0, .26, .70), (0, .04, .67), (0, -.28, .72)), ((0, -.28, .74), (0, -.46, .88)), (0, -.80, .89), (0, -.60, .855), ((0, .53, .76), (0, .64, .80), (0, .76, .87)), 1.24, .08,
                        four_clips(1.0, run4(.80, .17, .055, 18, (0, .08, .46, .56), .23, 32, (.075, -.04), 6, -8, 7), 13, swipe, 14, walk4(.40, .08, 1.0, 3), idle4(1.0, 1.0, 16), .16, .06, sit4(1.0, -.44, 44, -.24)) | dict(Hit=(11, hurt_more(1.0, 16, .11, 12), 0))),
    "yap_jackal": small("yap_jackal", ((0, .40, .74), (0, .20, .73), (0, .02, .71), (0, -.26, .79)), ((0, -.26, .81), (0, -.42, 1.03)), (0, -.85, 1.01), (0, -.55, 1.00), ((0, .44, .76), (0, .58, .70), (0, .82, .44)), 1.14, .06,
                        four_clips(1.0, run4(.74, .17, .050, 14, (0, .10, .47, .59), .25, 30, (.075, -.04), 6, -26, 7), 13, bark, 20, walk4(.37, .085, 1.0, 5), idle4(1.0, 1.0, 20), .14, .05, sit4(1.0, -.44, 46, -.25)) | dict(Hit=(11, hurt_more(1.0, 16, .11, 12), 0))),
    "stripe_skunk": small("stripe_skunk", ((0, .29, .31), (0, .14, .31), (0, 0, .30), (0, -.22, .30)), ((0, -.23, .30), (0, -.33, .34)), (0, -.61, .31), (0, -.43, .305), ((0, .33, .33), (0, .455, .52), (0, .42, 1.05)), 1.20, .06,
                          four_clips(.48, run4(.30, .06, .024, 13, (0, .12, .46, .58), .28, 26, (.02, -.02), 6, 14, 6), 11, stamp, 20, walk4(.18, .035, .5, 5), idle4(.5, 1.2, 16), .14, .04, sit4(.5, -.12, 22, -.07)) | dict(Hit=(11, hurt_more(.5, 16, .13, 12), 0))),
}


# ---------------------------------------------------------------- low.py: hare and toad hop, otter bounds, hedgehog trots
import low  # noqa: E402,F401  (adds its legs to the plan)


def hop4(reach, lift, bounce, k, tuck=34, duty=.34, rock=9, bend=10):
    """Both hind feet push together, the body flies in an arc, the fore feet catch it."""
    def fn(t):
        a = TAU * t
        air = max(0, S(TAU * (t - .30))) if .30 < t < .80 else 0
        q = pose(z=bounce * (1.25 * air - .30), pitch=-rock * C(a - .9), spine=bend * S(a + .2), chest=-.3 * bend * S(a + .2), neck=.5 * rock * C(a - .9), head=.4 * rock * C(a - .9), jaw=3, tail=8 * S(a - .6))
        q["paws"] = {n: foot((t - ph) % 1, reach * m, duty, lift * m, tuck, b * k) for n, ph, m, b in (("LeftFoot", 0, 1, .05), ("RightFoot", .02, 1, .05), ("LeftHand", .72, .7, -.03), ("RightHand", .77, .7, -.03))}
        return q
    return fn


def box_(k):
    """The hare rears up and drums on its enemy with both fore paws in turn, ears flat; its ears swing after every move."""
    env = lambda t, a, b, c, d: max(0, min(1, (t - a) / (b - a), (d - t) / (d - c)))  # noqa: E731

    def fn(t):
        crouch, up = env(t, 0, .16, .20, .34), env(t, .20, .38, .74, .98)
        crouch, up = crouch * crouch * (3 - 2 * crouch), up * up * (3 - 2 * up)
        on = env(t, .32, .38, .80, .86)
        blow = max(-1, min(1, 1.7 * S(TAU * 1.5 * (t - .36) / .46))) * on  # three blows of three frames: left, right, left
        hard = abs(blow)
        q = pose(y=(.10 * crouch - .16 * up - .08 * hard) * k, z=(-.14 * crouch + .06 * up) * k, pitch=6 * crouch - 46 * up + 5 * hard, spine=-6 * up, neck=10 * crouch + 24 * up + 3 * hard, head=6 * crouch + 12 * up + 7 * hard, jaw=12 * up, twist=15 * blow, yaw=-6 * blow,
                 ears=-34 * crouch + 12 * up - 20 * hard, tail=-16 * up, hy=-.03 * up * k)
        for n, s in (("LeftHand", 1), ("RightHand", -1)):
            w = max(0, blow * s)
            q["paws"][n] = ((-.03 * s * up * k, (-.13 - .56 * w) * up * k, (.64 + .14 * w) * up * k), -30 * up)
        return q
    return fn


def with_ears(fn, swing, lag=.12, rest=0):
    def out(t):
        q = fn(t)
        q["more"]["Ears"] = turn("x", rest + swing * S(TAU * (t - lag)))
        return q
    return out


def croak(k):  # the toad sinks, then throws its mouth open and rises on its front legs
    return keys4(k, (0, {}), (.26, dict(z=-.13, pitch=3, neck=6, head=4, jaw=0)), (.42, dict(z=.09, y=-.05, pitch=-11, neck=-7, head=-9, jaw=34)), (.62, dict(z=.07, y=-.04, pitch=-9, neck=-6, head=-7, jaw=28)), (.78, dict(z=-.06, pitch=1, jaw=6, neck=0, head=0)), (1, dict(bones.BASE)))


def snap(k):  # the otter coils to one side and darts forward
    return keys4(k, (0, {}), (.26, dict(y=.16, z=-.04, yaw=20, twist=8, neck=-8, jaw=14, sway=-24, spine=8)), (.46, dict(y=-.32, z=.02, yaw=-6, twist=-6, neck=6, head=-8, jaw=36, sway=18, spine=-6)), (.56, dict(y=-.34, jaw=0, head=6)), (.74, dict(y=-.18, yaw=-14, tilt=12, sway=-14)), (1, dict(bones.BASE)))


def tumble(name, hip, middle_):
    """The hedgehog digs in, curls into a ball, rolls once all the way over in the air with its quills outside, lands flat and shakes itself.
    The ball turns around the middle of the body: hips and paws are carried along."""
    ease = lambda t, a, b: (lambda u: u * u * (3 - 2 * u))(max(0, min(1, (t - a) / (b - a))))  # noqa: E731
    arm, leg_, _ = plan(name)
    cy, cz = middle_[0] - hip[0], middle_[1] - hip[1]

    def fn(t):
        dig, back = ease(t, 0, .14) * (1 - ease(t, .20, .27)), ease(t, .68, .96)
        up = ease(t, .19, .25) * (1 - ease(t, .26, .32))  # nose up for a moment, then over
        s, air = max(0, min(1, (t - .275) / .355)), max(0, min(1, (t - .22) / .39))
        u = .65 * s + .35 * s * s * (3 - 2 * s)
        curl = ease(t, .23, .335) * (1 - ease(t, .55, .625))
        squash = ease(t, .57, .625) * (1 - ease(t, .64, .72))
        shake = ease(t, .64, .70) * (1 - ease(t, .90, .99))
        beat = lambda late: S(TAU * 1.5 * (t - late - .66) / .30) if t - late > .66 else 0  # noqa: E731  left, right, left
        a = TAU * u
        y, z = -.34 * u * (1 - back) + .08 * dig, .34 * S(math.pi * air ** .72) - .045 * dig - .045 * squash
        y, z = y + cy - (cy * C(a) - cz * S(a)), z + cz - (cy * S(a) + cz * C(a))
        q = pose(y=y, z=z, pitch=360 * u - 8 * dig - 16 * up, spine=40 * curl - 5 * squash, chest=30 * curl, neck=62 * curl + 12 * dig + 6 * squash, head=100 * curl + 10 * dig, tail=40 * curl,
                 roll=17 * beat(0) * shake, yaw=-8 * beat(.02) * shake, twist=-12 * beat(.045) * shake)
        for n, rest, tuck in (("LeftHand", arm[2], (-.09, .13)), ("RightHand", arm[2], (-.09, .13)), ("LeftFoot", leg_[2], (.0, .10)), ("RightFoot", leg_[2], (.0, .10))):
            f = ease(t, .23, .33) * (1 - (ease(t, .53, .60) if "Hand" in n else ease(t, .56, .63)))
            ly, lz = tuck[0] - hip[0], tuck[1] - hip[1]
            wy, wz = hip[0] + y + ly * C(a) - lz * S(a), hip[1] + z + ly * S(a) + lz * C(a)
            ground = -.34 * u * (1 - back)
            q["paws"][n] = ((0, f * (wy - rest[1]) + (1 - f) * ground, f * (wz - rest[2])), 360 * u if f > .5 else 360 * round(u))
        return q
    return fn


def tail_up(fn, deg):
    def out(t):
        q = fn(t)
        q["more"]["Tail1"] = turn("x", deg * S(math.pi * min(1, t * 1.2)))
        q["more"]["Tail2"] = turn("x", .5 * deg * S(math.pi * min(1, t * 1.2)))
        return q
    return out


def curled(fn, deg):
    """The body bends to one side while it falls, so it does not lie there like a board."""
    def out(t):
        q = fn(t)
        u = max(0, min(1, (t - .35) / .4))
        u = u * u * (3 - 2 * u)
        for n, k in (("Spine", .5), ("Chest", .5), ("Tail1", -.7), ("Tail2", -1)):
            q["more"][n] = q["more"].get(n, turn("x", 0)) @ turn("x", deg * u * k)
        return q
    return out


def low_(k, name, run, frames, attack, long_, walk, idle, edge, up, sit, **more):
    return four_clips(k, run, frames, attack, long_, walk, idle, edge, up, sit, **more) | dict(Hit=(11, hurt_more(k, 14, .12, 12), 0))


PETS |= {
    "dust_hare": small("dust_hare", ((0, .34, .56), (0, .18, .56), (0, .02, .53), (0, -.20, .54)), ((0, -.20, .58), (0, -.275, .695)), (0, -.522, .685), (0, -.395, .66), ((0, .39, .58), (0, .46, .66), (0, .48, .80)), 1.16, .06,
                       low_(.75, "hare", with_ears(hop4(.70, .18, .15, .75, bend=17, tuck=48), -20, .30, -4), 14, box_(.8), 22, walk4(.28, .06, .7, 4), with_ears(idle4(.8, 1.2, 18, 8), 5), .15, .05, sit4(.75, -.20, 34, -.10), rise=1.1), ears=((0, -.335, .80), (0, -.11, 1.12))),
    "river_otter": small("river_otter", ((0, .34, .26), (0, .18, .29), (0, 0, .29), (0, -.27, .31)), ((0, -.28, .33), (0, -.45, .42)), (0, -.700, .425), (0, -.565, .385), ((0, .40, .24), (0, .64, .18), (0, .93, .21)), 1.16, .05,
                         low_(.48, "otter", run4(.36, .08, .075, 32, (0, .06, .46, .53), .26, 28, (.03, -.02), 9, 0, 8), 12, snap(.6), 14, walk4(.20, .035, .5, 6), idle4(.5, 1.2, 20, 8), .16, .04, sit4(.48, -.05, 26, -.05)) | dict(Hit=(11, tail_up(hurt_more(.48, 14, .12, 12), -26), 0), Death=(38, curled(fall4(.48, .16, .04), 24), 0))),
    "thistle_hog": small("thistle_hog", ((0, .22, .20), (0, .09, .23), (0, -.02, .235), (0, -.15, .215)), ((0, -.16, .21), (0, -.24, .205)), (0, -.46, .186), (0, -.325, .165), ((0, .25, .17), (0, .31, .14), (0, .35, .13)), 1.18, .05,
                         low_(.36, "hog", run4(.20, .045, .022, 7, (0, .50, .50, 0), .38, 24, (.01, -.01), 3, 0, 5), 10, tumble("thistle_hog", (.22, .20), (.0, .22)), 24, walk4(.13, .025, .35, 6), idle4(.4, 1.4, 20, 10), .17, .10, sit4(.36, -.04, 16, -.03))),
    "moss_toad": small("moss_toad", ((0, .24, .22), (0, .12, .30), (0, -.02, .33), (0, -.17, .35)), ((0, -.18, .36), (0, -.25, .36)), (0, -.50, .38), (0, -.24, .325), ((0, .30, .19), (0, .35, .15), (0, .38, .13)), 1.08, .08,
                       low_(.5, "toad", hop4(.44, .15, .17, .5, tuck=44, duty=.42, rock=11, bend=6), 15, croak(.6), 20, walk4(.17, .04, .5, 3), idle4(.6, 2.0, 8), .27, .07, sit4(.5, -.05, 14, -.02))),
}


# ---------------------------------------------------------------- mythic.py
import mythic  # noqa: E402,F401


def fan(fn, swing, lag=.10, back=0, shut=0, wave=1, keys=None):
    """The outer tails follow the middle one: back = how far they lie back, shut = how far the fan is closed, keys(t) = (back, shut) on top of it."""
    def out(t):
        q = fn(t)
        more = q["more"]
        for n, s, l in (("Tail", 0, 0), ("LeftTail", 1, lag), ("RightTail", -1, lag * 1.7)):
            late = max(0, t - (l * .55 if t < .97 else l * .55 * (1 - t) / .03))
            kb, ks, kl = (*(keys(late) if keys else (0, 0)), 0)[:3]  # kl: closes the left half alone, for lying on it
            u = swing * S(TAU * wave * (t - l))
            v = swing * S(TAU * wave * (t - l - .16))
            one, two_ = ("Tail1", "Tail2") if not s else (n, n[:-4] + "Fan")
            more[one] = turn("x", -(back + kb) * .6 - u) @ turn("y", -s * ((shut + ks) * .6 + .5 * v) - kl * (s > 0))
            more[two_] = turn("x", -(back + kb) * .4 - 1.3 * v) @ turn("y", -s * ((shut + ks) * .4 - .4 * u))
        return q
    return out


def steps(*rows):
    def at(t):
        for a, z in zip(rows, rows[1:]):
            if t <= z[0]:
                u = (t - a[0]) / (z[0] - a[0])
                u = u * u * (3 - 2 * u)
                return tuple(x + (y - x) * u for x, y in zip(a[1:], z[1:]))
        return rows[-1][1:]
    return at


# the fox gathers itself, tails shut, then bites with the whole fan thrown forward; the unicorn thrusts with the horn; the calf runs its head into things
foxbite = keys4(1.0, (0, {}), (.24, dict(y=.12, z=-.10, pitch=4, neck=10, head=6, jaw=-4, chest=4)), (.38, dict(y=-.24, z=.02, pitch=-7, neck=2, head=-4, jaw=38, fy=-.12, fz=.16)), (.50, dict(y=-.38, z=-.05, pitch=6, neck=22, head=2, jaw=34, fy=-.18, fz=0)), (.565, dict(y=-.40, z=-.07, pitch=7, neck=26, head=10, jaw=-4)), (.66, dict(y=-.34, z=-.09, neck=22, yaw=16, tilt=14)), (.76, dict(y=-.26, z=-.06, neck=12, head=4, yaw=-12, tilt=-10)), (1, dict(bones.BASE)))
# the griffin rears with raised wings, throws both talons down and drives the beak in after them; the pegasus rears too and strikes with its hooves
talons = keys4(1.0, (0, {}), (.30, dict(y=.12, z=.07, pitch=-26, chest=-6, neck=16, head=12, jaw=10, fy=-.10, fz=.50, fp=24, fold=.12, flap=34, tips=30)), (.42, dict(y=.06, z=.08, pitch=-24, jaw=20, fy=-.24, fz=.52, fp=-10, flap=40, tips=42)),
               (.54, dict(y=-.26, z=-.07, pitch=7, chest=5, neck=20, head=2, jaw=20, fy=-.32, fz=0, fp=0, flap=-26, tips=-30)), (.62, dict(y=-.28, z=-.08, neck=30, head=12, jaw=0, flap=-30, tips=-34)), (.76, dict(y=-.16, z=-.04, pitch=2, neck=8, head=2, fold=.6, flap=-8, tips=-8)), (1, dict(bones.BASE)))
hoofbeat = keys4(1.2, (0, {}), (.32, dict(y=.14, z=.09, pitch=-30, chest=-4, neck=20, head=14, jaw=8, fy=-.04, fz=.56, fp=60, fold=.14, flap=32, tips=30)), (.44, dict(y=.06, pitch=-26, fy=-.26, fz=.60, fp=10, flap=38, tips=42)),
                 (.56, dict(y=-.20, z=-.07, pitch=7, chest=4, neck=10, head=4, jaw=0, fy=-.24, fz=0, fp=0, flap=-24, tips=-28)), (.74, dict(y=-.14, z=-.03, pitch=1, neck=-3, head=-5, fold=.6, flap=-6, tips=-6)), (1, dict(bones.BASE)))
thrust = keys4(1.0, (0, {}), (.28, dict(y=.14, z=-.06, pitch=-6, neck=26, head=30, fy=-.06, fz=.22, chest=-4)), (.44, dict(y=-.24, z=-.09, pitch=9, neck=44, head=24, fy=-.20, fz=0)), (.54, dict(y=-.30, z=-.08, pitch=8, neck=40, head=16)), (.68, dict(y=-.20, z=-.03, pitch=-1, neck=-4, head=-10, yaw=10, tilt=8)), (1, dict(bones.BASE)))
ram4 = keys4(1.0, (0, {}), (.24, dict(y=.13, z=-.07, pitch=5, neck=16, head=26)), (.42, dict(y=-.26, z=-.05, pitch=6, neck=12, head=24, chest=4)), (.50, dict(y=-.32, z=-.02, pitch=2, neck=4, head=14)), (.62, dict(y=-.24, z=.04, pitch=-11, neck=-18, head=-24, jaw=20, fz=.10, yaw=10, tilt=10)), (.78, dict(y=-.12, z=-.03, pitch=2, neck=4, head=4, fz=0, jaw=0, yaw=0, tilt=0)), (1, dict(bones.BASE)))

_fox = four_clips(1.0, fan(run4(.78, .17, .050, 15, (0, .10, .46, .58), .24, 30, (.075, -.04), 6, 0, 7), 9, .10, 44, 20), 13, fan(foxbite, 3, .1, keys=steps((0, 0, 0), (.24, 26, 28), (.50, -64, -6), (.62, -52, -10), (.80, 16, 8), (.90, -5, -2), (1, 0, 0))), 16,
                  fan(walk4(.37, .085, 1.0, 5), 5, .12, 12, 6), fan(idle4(1.0, 1.0, 20), 9, .14), .14, .05, fan(sit4(1.0, -.42, 44, -.24), 5, .14, -30))
_fox |= dict(Hit=(11, fan(hurt_more(1.0, 16, .11, 12), 0, keys=steps((0, 0, 0), (.3, 30, 20), (1, 0, 0))), 0), Death=(38, fan(fall4(1.0, .14, .05), 0, keys=steps((0, 0, 0, 0), (.3, 10, 14, 50), (.52, 30, 10, 92), (.88, 84, 6, 92), (1, 82, 6, 92))), 0),
             Jump=(14, fan(_fox["Jump"][1], 0, keys=steps((0, 0, 0), (1, 30, 14))), 0), Fall=(30, fan(_fox["Fall"][1], 6, .1, -10, -4), 1))

PETS |= {
    "nine_tails": small("nine_tails", ((0, .36, .72), (0, .18, .71), (0, 0, .70), (0, -.25, .78)), ((0, -.25, .80), (0, -.40, .98)), (0, -.82, .955), (0, -.51, .945), ((0, .375, .735), (0, .60, 1.00), (0, .74, 1.45)), 1.18, .06, _fox,
                        extra={"LeftTail": ("Hips", (.02, .375, .735), (.26, .60, .86)), "LeftFan": ("LeftTail", (.26, .60, .86), (.66, .74, 1.10))}),
    "white_unicorn": dict(fix=middle(.09, .05, .60), rounds=9, toe=dict(Hand=.09, Foot=.16),
                          layout=four(((0, .54, 1.13), (0, .30, 1.11), (0, .05, 1.09), (0, -.32, 1.18)), ((0, -.33, 1.22), (0, -.58, 1.66)), (0, -.99, 1.54), (0, -.72, 1.63), ((0, .64, 1.17), (0, .88, 1.12), (0, .98, .62)),
                                      ((.105, -.25, .98), (.135, -.290, .53), (.135, -.265, .17), (.135, -.36, .02)), ((.10, .40, 1.01), (.150, .255, .72), (.150, .465, .47), (.150, .36, .02)), 1.10),
                          clips=four_clips(1.4, run4(1.08, .28, .070, 9, (0, .10, .46, .58), .22, 40, (.08, -.05), 5, 26, 7), 15, thrust, 18, walk4(.56, .15, 1.4, 5), idle4(1.4, .8, 18, 8), .22, .0, sit4(1.3, -.10, 8, -.03), 1.15) | dict(Jump=(14, spring(1.4), 0), Hit=(11, hurt_more(1.3, 24, .10, 10), 0))),
    "three_horn": small("three_horn", ((0, .48, .62), (0, .28, .64), (0, .04, .63), (0, -.32, .66)), ((0, -.32, .67), (0, -.50, .73)), (0, -1.02, .64), (0, -.62, .64), ((0, .52, .60), (0, .72, .53), (0, 1.02, .43)), 1.10, .12,
                        four_clips(.95, run4(.54, .12, .045, 8, (0, .14, .46, .62), .30, 26, (.04, -.02), 6, 0, 6), 14, ram4, 18, walk4(.32, .07, .9, 5), idle4(.9, 1.2, 14, 6), .28, .06, sit4(.9, -.24, 26, -.12)) | dict(Attack2=(33, paw_, 0), Hit=(11, hurt_more(.9, 12, .12, 9), 0))),
    "storm_griffin": dict(fix=middle(.09, .05, .48), rounds=9, toe=dict(Hand=.13, Foot=.15),
                          layout=feathered(four(((0, .50, .87), (0, .28, .86), (0, .02, .85), (0, -.31, .92)), ((0, -.31, .97), (0, -.51, 1.21)), (0, -.80, 1.16), (0, -.665, 1.20), ((0, .56, .90), (0, .88, .79), (0, 1.26, .80)),
                                                ((.115, -.283, .835), (.172, -.135, .505), (.178, -.260, .150), (.180, -.42, .02)), ((.095, .42, .79), (.160, .229, .47), (.168, .461, .238), (.170, .28, .02)), 1.18)),
                          clips=flights(four_clips(1.15, run4(.86, .22, .065, 11, (0, .11, .48, .61), .24, 32, (.06, -.04), 6, 4, 6), 14, talons, 20, walk4(.46, .12, 1.15, 5), idle4(1.15, 1.0, 20, 5), .24, .10, sit4(1.1, -.20, 18, -.06), 1.1), 1.0)),
    "comet_pegasus": dict(fix=middle(.09, .05, .60), rounds=9, toe=dict(Hand=.09, Foot=.16),
                          layout=None, clips=None),
}
# the pegasus has the unicorn's bones and gaits, and wings
PETS["comet_pegasus"]["layout"] = feathered(PETS["white_unicorn"]["layout"])
PETS["comet_pegasus"]["clips"] = flights({n: c for n, c in PETS["white_unicorn"]["clips"].items()} | dict(Attack1=(22, hoofbeat, 0)), .9)



# ---------------------------------------------------------------- heavy.py
import heavy  # noqa: E402,F401  (adds its legs to the plan)


def sink(k, z, wide, neck=14):
    """The death of the broad ones: the legs slide outwards, the belly meets the ground, the head sinks last."""
    return keys4(k, (0, {}), (.14, dict(y=.05, pitch=-7, neck=-16, head=-10, jaw=22)), (.30, dict(y=.02, z=z * .35, pitch=5, roll=7, neck=6, jaw=10, wide=wide * .4)), (.46, dict(z=z * .7, pitch=3, roll=-6, neck=0, head=-6, wide=wide * .8, fy=-.05, hy=.05)),
                 (.58, dict(z=z, wide=wide, fy=-.10, hy=.08, neck=-6, tail=8)), (.66, dict(z=z * .95, wide=wide, fy=-.10, hy=.08, neck=neck * .7, head=4)), (.76, dict(z=z, wide=wide, fy=-.10, hy=.08, neck=neck, head=8, jaw=14, tail=0)),
                 (1, dict(z=z, wide=wide, fy=-.10, hy=.08, neck=neck * 1.05, head=8, yaw=8, tilt=8, jaw=6, tail=-3)))


# the bull hooks its horns from low left to high right; the hog throws itself flat into its own mud; both dinosaurs turn on the spot and let the tail fly
hook = keys4(1.0, (0, {}), (.22, dict(y=.12, z=-.06, pitch=5, neck=26, head=18, yaw=20, tilt=14, twist=6, sway=20)), (.40, dict(y=-.20, z=-.08, pitch=7, neck=30, head=16, yaw=22, tilt=22, twist=8)), (.52, dict(y=-.32, z=.02, pitch=-7, neck=-12, head=-14, yaw=-22, tilt=-24, twist=-12, jaw=18, fz=.06, sway=-26)),
             (.66, dict(y=-.24, z=.03, pitch=-6, neck=-18, head=-10, yaw=-26, tilt=-18, twist=-10, jaw=10)), (.82, dict(y=-.08, z=-.03, neck=4, yaw=-8, tilt=-5)), (1, dict(bones.BASE)))
splat = keys4(1.0, (0, {}), (.18, dict(z=-.10, pitch=4, neck=10)), (.36, dict(y=-.08, z=.20, pitch=-20, neck=-6, head=-8, jaw=20, fy=-.04, fz=.42, fp=26, hy=.04, hz=.06, hp=18)), (.50, dict(y=-.16, z=-.20, pitch=3, neck=6, head=-8, jaw=30, fy=-.12, fz=0, fp=0, wide=.07, hy=.05, tail=30)),
              (.62, dict(y=-.16, z=-.17, neck=10, jaw=8, fy=-.12, wide=.07, hy=.05)), (.80, dict(y=-.05, z=-.04, roll=4)), (1, dict(bones.BASE)))
clubbing = keys4(1.0, (0, {}), (.20, dict(z=-.05, spin=16, sway=34, yaw=-22, twist=6, tail=4, neck=6)), (.32, dict(z=-.06, spin=19, sway=42, yaw=-28, twist=8, tail=8, neck=8)), (.46, dict(z=-.02, spin=-20, sway=-30, yaw=30, twist=-8, tail=2, jaw=20)), (.54, dict(spin=-28, sway=-46, yaw=38, twist=-10, tail=6, jaw=14)),
                 (.74, dict(spin=-14, sway=-20, yaw=18, twist=-4)), (1, dict(bones.BASE)))
# the manticore crouches, its tail draws back and strikes forward over its head
sting = keys4(1.0, (0, {}), (.26, dict(y=.08, z=-.10, pitch=-4, neck=8, head=4, jaw=14, tail=-20, end=-14)), (.36, dict(y=.08, z=-.12, pitch=-5, neck=12, jaw=26, tail=-24, end=-18)), (.50, dict(y=-.16, z=-.08, pitch=9, neck=8, head=-8, jaw=34, tail=20, end=16)), (.60, dict(y=-.16, z=-.08, pitch=10, neck=10, jaw=24, tail=24, end=20)),
              (.80, dict(y=-.04, z=-.02, tail=4, end=2, jaw=8)), (1, dict(bones.BASE)))
roar4 = keys4(1.0, (0, {}), (.18, dict(y=.09, z=-.06, pitch=2, neck=18, head=14, jaw=4)), (.32, dict(y=-.08, z=.01, pitch=-7, neck=-12, head=-14, jaw=38, chest=-4, tail=8)), (.45, dict(y=-.09, z=.02, pitch=-8, neck=-14, head=-16, jaw=42, yaw=10, chest=-4, tail=12)), (.58, dict(y=-.09, z=.02, pitch=-8, neck=-14, head=-16, jaw=41, yaw=-10, chest=-4, tail=8)), (.80, dict(neck=4, jaw=10)), (1, dict(bones.BASE)))
# the kelpie rises like a wave and breaks over its enemy
breaker = keys4(1.3, (0, {}), (.16, dict(y=.06, z=-.08, pitch=3, neck=14, head=8)), (.36, dict(y=.10, z=.09, pitch=-31, neck=18, head=10, jaw=14, fy=-.06, fz=.54, fp=52, tail=-10)), (.45, dict(y=.03, z=.08, pitch=-27, neck=26, jaw=24, fy=-.22, fz=.58, fp=20)), (.58, dict(y=-.20, z=-.08, pitch=8, neck=30, head=4, jaw=30, fy=-.20, fz=0, tail=26)), (.68, dict(y=-.16, z=-.05, pitch=4, neck=20, jaw=8, fy=-.10)), (1, dict(bones.BASE)))

PETS |= {
    "wild_aurochs": small("wild_aurochs", ((0, .62, .97), (0, .40, .97), (0, .06, .99), (0, -.42, 1.06)), ((0, -.42, 1.08), (0, -.72, 1.10)), (0, -1.32, .86), (0, -.88, .94), ((0, .76, 1.05), (0, .88, .86), (0, .90, .50)), 1.10, .13,
                          four_clips(1.35, run4(.92, .20, .060, 11, (0, .13, .46, .60), .27, 30, (.06, -.04), 6, 18, 8), 16, hook, 18, walk4(.50, .11, 1.35, 5), idle4(1.3, 1.2, 14, 7), .30, .10, sit4(1.2, -.42, 24, -.14), aside=62) | dict(Attack2=(33, paw_, 0), Hit=(11, hurt_more(1.2, 14, .12, 10), 0))),
    "mud_hog": small("mud_hog", ((0, .52, .63), (0, .32, .63), (0, .05, .62), (0, -.36, .67)), ((0, -.36, .68), (0, -.60, .70)), (0, -1.15, .59), (0, -.76, .57), ((0, .60, .72), (0, .70, .75), (0, .76, .84)), 1.12, .13,
                     four_clips(.95, run4(.56, .13, .050, 9, (0, .14, .46, .62), .29, 26, (.04, -.03), 7, 0, 7), 14, splat, 22, walk4(.33, .07, 1.0, 5), idle4(1.0, 1.4, 12, 8), .30, .06, sit4(.95, -.22, 26, -.12)) | dict(Hit=(11, hurt_more(.95, 14, .12, 10), 0))),
    "club_tail": small("club_tail", ((0, .56, .59), (0, .34, .60), (0, .04, .60), (0, -.38, .58)), ((0, -.38, .59), (0, -.62, .62)), (0, -1.10, .57), (0, -.75, .54), ((0, .62, .57), (0, 1.00, .48), (0, 1.75, .47)), 1.22, .17,
                       four_clips(.95, run4(.46, .10, .036, 6, (0, .16, .48, .64), .34, 22, (.03, -.02), 4, 4, 6), 15, clubbing, 22, walk4(.32, .06, .9, 5), idle4(.9, 1.0, 16, 6), .30, .06, sit4(.9, -.20, 14, -.08)) | dict(Hit=(11, hurt_more(.9, 14, .11, 8), 0), Death=(38, sink(.95, -.23, .10), 0))),
    "plateback": dict(fix=middle(.075, 0, .40), rounds=9, toe=dict(Hand=.07, Foot=.07),
                      layout=four(((0, .30, .54), (0, .14, .54), (0, -.04, .52), (0, -.28, .41)), ((0, -.29, .43), (0, -.485, .572)), (0, -.775, .585), (0, -.575, .545), ((0, .38, .51), (0, .66, .49), (0, 1.10, .60)), heavy.STEGO["fore"], heavy.STEGO["hind"], 1.42),
                      clips=four_clips(.70, run4(.34, .085, .028, 6, (0, .15, .48, .63), .33, 22, (.02, -.02), 4, 4, 6), 13, clubbing, 20, walk4(.22, .05, .7, 5), idle4(.7, 1.0, 18, 6), .16, .04, sit4(.66, -.17, 4, -.03)) | dict(Hit=(11, hurt_more(.66, 14, .12, 9), 0), Death=(38, sink(.70, -.26, .11, 30), 0))),
    "sun_manticore": small("sun_manticore", ((0, .52, .87), (0, .30, .86), (0, .04, .85), (0, -.32, .94)), ((0, -.32, .98), (0, -.54, 1.18)), (0, -.98, 1.15), (0, -.66, 1.13), ((0, .60, .94), (0, .97, 1.15), (0, .82, 1.72)), 1.16, .10,
                           four_clips(1.2, run4(.94, .22, .065, 16, (0, .09, .46, .57), .24, 32, (.075, -.04), 6, -6, 7), 14, sting, 20, walk4(.48, .10, 1.2, 4), idle4(1.2, 1.1, 18), .22, .08, sit4(1.2, -.48, 40, -.24)) | dict(Attack2=(34, roar4, 0), Hit=(11, hurt_more(1.2, 14, .12, 12), 0))),
    "mist_kelpie": PETS["white_unicorn"] | dict(clips=PETS["white_unicorn"]["clips"] | dict(Attack1=(22, breaker, 0))),
}


# ---------------------------------------------------------------- tall.py: built the size of the raptor and then enlarged, together with their movements
import tall  # noqa: E402,F401


from kit import V  # noqa: E402


def scaled(clips, k):
    """Every length of a movement times k."""
    def big(fn):
        def out(t):
            q = dict(fn(t))
            q["move"] = tuple(v * k for v in q.get("move") or (0, 0, 0))
            q["paws"] = {n: (tuple(v * k for v in p[0]), p[1]) for n, p in (q.get("paws") or {}).items() if p}
            if q.get("topple"):
                a, x, up = q["topple"]
                q["topple"] = (a, x * k, up * k)
            return q
        return out
    return {n: (f, big(fn), l) for n, (f, fn, l) in clips.items()}


def tall_(k, neck, big, hinge, nose, tail, clips, wing=None, body=None):
    """A strider of tall.py: k = its size; tail = three points; wing = None, "skin" or "feathers"; body = other places of hips, middle and chest."""
    base = runner(neck, big, hinge, nose)

    def layout(b):
        d = {n: v for n, v in base(b).items() if not n.startswith("Right")}
        d["Tail1"], d["Tail2"] = ("Hips", V(tail[0]), V(tail[1])), ("Tail1", V(tail[1]), V(tail[2]))
        d = {n: (p, tuple(V(a) * k), tuple(V(z) * k)) for n, (p, a, z) in d.items()}
        if wing == "skin":
            s0, el, wr, tips = b.joints["wing"]
            d |= {"LeftWing1": ("Chest", tuple(s0), tuple(el)), "LeftWing2": ("LeftWing1", tuple(el), tuple(wr)), **{"LeftWing3" + c: ("LeftWing2", tuple(wr), tuple(t)) for c, t in zip("abcd", tips)}}
        return both(d)

    def fix(p, w):
        return belly_two(tuple(v / k for v in p), w)
    return dict(fix=fix, rounds=9, toe=dict(Hand=.1 * k, Foot=.33 * k), layout=feathered(layout) if wing == "feathers" else layout, clips=scaled(clips, k))


def soar(lift, amp, lean, n=1, bob=.07):
    """Flies forward: the body hangs between the wings and rises with every downstroke, legs trail behind."""
    def fn(t):
        a = TAU * t * n
        q = pose(z=lift + bob * S(a - 1.9), pitch=lean + 3 * S(a - 1.2), chest=-lean * .2, neck=-lean * .55 + 4 * S(a - 2.2), head=lean * .05 - 3 * S(a - 2.4), fold=.05, flap=6 + amp * C(a), tips=-6 + amp * 1.25 * C(a - .85), tail=-lean * .4 + 6 * S(a - 2), end=5 * S(a - 2.8), sway=4 * S(TAU * t))
        up = (0, .20 + .02 * S(a - 1), lift + .13 + .03 * S(a - 1.6))
        return legs(q, (up, 58), ((0, up[1] + .04, up[2] - .02), 62))
    return fn


def hover(lift, amp, n):
    """The same in place."""
    def fn(t):
        a = TAU * t * n
        q = pose(z=lift + .05 * S(a - 1.9), pitch=-14 + 2 * S(a), neck=6, head=6, fold=.05, flap=6 + amp * C(a), tips=-6 + amp * 1.25 * C(a - .85), tail=-12 + 5 * S(a - 2), sway=6 * S(TAU * t))
        return legs(q, ((0, .02, lift + .04), 30), ((0, .05, lift + .02), 34))
    return fn


def winged_two(clips, power=.9, carried=1.0):
    """Wings for two-legged animals: folded on the ground, shaken out now and then; spread when hurt, jumping and falling."""
    bump = lambda t, m, r: max(0, 1 - abs(t - m) / r) ** 2 * (3 - 2 * max(0, 1 - abs(t - m) / r))  # noqa: E731
    w = dict(Idle=lambda t: (carried - .45 * bump(t, .60, .13), 14 * bump(t, .60, .13), 12 * bump(t, .63, .13)), Hit=lambda t: (carried - .5 * bump(t, .3, .3), 22 * bump(t, .3, .3), 6 * bump(t, .3, .3)), Walk=lambda t: (carried, 3 * S(2 * TAU * t), 0),
             Jump=lambda t: (max(.04, .7 - 3 * t), 46 - 74 * power * bump(t, .52, .42), 40 - 80 * power * bump(t, .62, .42)), Fall=lambda t: (.05, 12 + 5 * S(TAU * t), 5 + 7 * S(TAU * t - .7)),
             Death=lambda t: (.30 + .55 * bump(t, .05, .10) if t < .15 else min(.88, .30 + 1.3 * (t - .15)), 26 * bump(t, .22, .2), 10 * bump(t, .24, .2)))
    return {n: (f, beating(fn, w[n]) if n in w else fn, l) for n, (f, fn, l) in clips.items()}


# the king bites low, tears sideways and swallows; then it roars
crunch = two_keyed((0, S0), (.22, dict(y=.10, z=-.05, pitch=-9, neck=-16, head=-8, jaw=26, tail=8, arm=-20, arm2=-20)), (.34, dict(ly=-.14, lz=.10, y=-.05, jaw=32)), (.44, dict(ly=-.24, lz=0, y=-.28, z=-.11, pitch=19, neck=24, head=6, jaw=30, tail=-14)), (.50, dict(y=-.29, neck=28, head=12, jaw=-12)),
                   (.60, dict(neck=22, yaw=22, tilt=20, twist=7)), (.70, dict(neck=20, yaw=-22, tilt=-20, twist=-7)), (.80, dict(ly=-.12, lz=.05, y=-.12, pitch=6, neck=4, yaw=-6, tilt=-4)), (1, dict(bones.BASE, **S0)))
two_roar = two_keyed((0, S0), (.18, dict(y=.08, z=-.08, pitch=4, neck=14, head=12, jaw=2, arm=16, arm2=16)), (.34, dict(y=-.08, z=.01, pitch=-9, neck=-14, head=-12, jaw=30, tail=12, arm=-34, arm2=-34, elbow=-20)), (.48, dict(yaw=14, jaw=34, neck=-17)), (.62, dict(yaw=-14, jaw=33)), (.82, dict(neck=2, head=2, jaw=6, yaw=0)), (1, dict(bones.BASE, **S0)))
# the wyvern draws breath with raised wings and breathes frost to the ground in front of it
frostbreath = two_keyed((0, S0), (.30, dict(y=.12, z=.02, pitch=-20, neck=-18, head=10, jaw=4, tail=16, fold=.10, flap=36, tips=30)), (.42, dict(jaw=16, neck=-22, flap=40, tips=38)), (.52, dict(y=-.14, z=-.08, pitch=9, neck=22, head=-4, jaw=30, tail=-10, flap=-14, tips=-22)), (.66, dict(yaw=16, jaw=30, flap=-8, tips=-12)), (.80, dict(yaw=-14, jaw=26, fold=.45)), (1, dict(bones.BASE, **S0)))
# birds and the crag wing leap and strike with both feet
raptor = two_keyed((0, dict(S0)), (.22, dict(z=-.14, pitch=8, neck=-6, fold=.25, flap=30, tips=24)), (.40, dict(y=.04, z=.26, pitch=-30, neck=22, head=10, jaw=14, hy=-.08, hz=.36, hp=-10, fold=.05, flap=36, tips=40, tail=-14)), (.54, dict(y=-.16, z=.20, pitch=-38, neck=30, head=14, jaw=24, hy=-.46, hz=.30, hp=-34, flap=-12, tips=-26)),
                   (.64, dict(y=-.14, z=.14, hy=-.42, hz=.18, hp=-20, flap=-18, tips=-10)), (.82, dict(y=-.04, z=-.06, pitch=2, neck=0, hy=-.06, hz=0, hp=0, fold=.35, flap=20, tips=10, jaw=0)), (1, dict(bones.BASE, **S0)))
# the phoenix opens like the morning: down, then up with all it has
dawn = two_keyed((0, S0), (.24, dict(z=-.16, pitch=14, neck=26, head=22, fold=.75, flap=-10, tail=-10)), (.46, dict(z=.03, pitch=-22, neck=-14, head=-6, jaw=20, fold=.03, flap=38, tips=34, tail=26)), (.62, dict(z=.02, pitch=-24, neck=-16, jaw=26, flap=30, tips=20, tail=30)), (.80, dict(fold=.4, flap=8, pitch=-6, neck=0, jaw=4, tail=8)), (1, dict(bones.BASE, **S0)))
stab = two_keyed((0, S0), (.24, dict(y=.12, z=-.04, pitch=-12, neck=-30, head=20, jaw=4, fold=.6, flap=26, tips=16)), (.36, dict(ly=-.12, lz=.10, y=-.06)), (.46, dict(ly=-.22, lz=0, y=-.27, z=-.08, pitch=20, neck=26, head=-16, jaw=20, fold=.45, flap=6, tips=16)), (.54, dict(y=-.27, jaw=0, neck=30)), (.74, dict(ly=-.10, lz=.05, y=-.10, pitch=4, neck=0, head=0, fold=.8)), (1, dict(bones.BASE, **S0)))


def perch(t):
    a = TAU * t
    return two(z=-.470 + .005 * S(a), pitch=-9, chest=1 * S(a), neck=-8 + S(a), head=12, yaw=10 * S(a - .7), tail=14, end=8, sway=6 * S(a), wide=.05, hy=.03)


# a flyer falls out of its own wings: it rears, the legs give way, and it comes to lie on its breast with the wings spread flat on the ground
crash = two_keyed((0, S0), (.14, dict(y=.06, z=.05, pitch=-22, neck=-18, head=-8, jaw=24, fold=.15, flap=26, tips=20)), (.30, dict(y=.02, z=-.14, pitch=6, neck=2, jaw=16, roll=8, fold=.12, flap=4, tips=30, tail=12)), (.46, dict(y=-.06, z=-.44, pitch=10, neck=18, head=4, roll=-5, fold=.10, flap=-28, tips=0, wide=.05, tail=6)),
                  (.54, dict(z=-.41, neck=34, flap=-30, tips=-26)), (.64, dict(y=-.06, z=-.46, pitch=9, neck=66, head=8, jaw=12, roll=0, flap=-37, tips=-42, tail=-2)), (.74, dict(flap=-35, tips=-38)), (1, dict(y=-.06, z=-.47, pitch=9, neck=68, head=8, yaw=12, tilt=16, jaw=6, fold=.10, flap=-37, tips=-43, tail=-4, wide=.05)))


def flyers(run, frames, attack, a_frames, death, power=.9, carried=1.0):
    c = winged_two(two_clips(run, frames, attack, a_frames, death), power, carried)
    return c | dict(Sit=(80, lambda t: {**perch(t), "aim": bones.wings(carried, 0, 0)}, 1), Death=(38, crash, 0))


PETS |= {
    "tyrant_king": tall_(2.05, ((0, -.28, .90), (0, -.42, 1.02), (0, -.52, 1.10)), 1.16, (0, -.62, 1.005), (0, -1.14, 1.06), ((0, .44, .775), (0, .86, .775), (0, 1.40, .90)),
                         two_clips(two_run(.62, .15, 7, .030, 4.0), 19, crunch, 24, two_death(.21, .10)) | dict(Attack2=(38, two_roar, 0), Walk=(36, two_walk, 1))),
    "frost_wyvern": tall_(1.45, ((0, -.26, .92), (0, -.40, 1.09), (0, -.50, 1.25)), 1.20, (0, -.60, 1.175), (0, -.99, 1.21), ((0, .40, .785), (0, .86, .75), (0, 1.42, .87)),
                          flyers(soar(.42, 34, 12), 22, frostbreath, 26, two_death(.18, .09)), "skin"),
    "crag_wing": tall_(1.2, ((0, -.24, .96), (0, -.36, 1.13), (0, -.43, 1.28)), 1.18, (0, -.60, 1.235), (0, -1.17, 1.13), ((0, .32, .770), (0, .52, .745), (0, .70, .740)),
                       flyers(soar(.42, 36, 14), 18, stab, 18, two_death(.17, .08)), "skin"),
    "dawn_phoenix": tall_(1.25, ((0, -.22, .99), (0, -.31, 1.14), (0, -.35, 1.28)), 1.28, (0, -.48, 1.292), (0, -.65, 1.28), ((0, .30, .745), (0, .69, .73), (0, 1.55, .60)),
                          flyers(soar(.42, 36, 14), 18, dawn, 26, two_death(.16, .08)), "feathers"),
    "harpies": tall_(1.25, ((0, -.22, .99), (0, -.32, 1.07), (0, -.40, 1.13)), 1.30, (0, -.53, 1.105), (0, -.74, 1.10), ((0, .28, .765), (0, .52, .74), (0, .82, .70)),
                     flyers(soar(.42, 40, 12), 13, raptor, 18, two_death(.17, .08)), "feathers"),
}
