"""Clips of the four-legged beasts, scaled to their legs: Idle, Run, Attack1, Hit, Death and Jump."""
from quad import C, S, TAU, V, lerp, smooth  # noqa: F401
from beast import add3, mix, step
from rig import Clip

LEGS = ("fL", "fR", "hL", "hR")
# how each animal runs: seconds per stride, gait, share of the time a foot stands, and how it strikes
STYLE = {
    "scrub_hound": (0.46, "gallop", "bite"), "bristle_boar": (0.42, "gallop", "gore"), "marsh_lynx": (0.46, "gallop", "claw"), "yap_jackal": (0.40, "gallop", "howl"), "tusk_ram": (0.48, "gallop", "gore"),
    "emberhorn": (0.54, "gallop", "gore"), "glass_panther": (0.50, "gallop", "claw"), "stormmane": (0.56, "gallop", "claw"), "mossback": (0.62, "trot", "slam"), "stripe_skunk": (0.36, "trot", "stamp"),
    "quill_badger": (0.38, "trot", "bite"), "dawn_stag": (0.52, "gallop", "gore"), "frost_bear": (0.62, "gallop", "claw"), "white_hind": (0.50, "bound", "bow"), "moss_toad": (0.62, "hop", "croak"), "long_elk": (0.58, "gallop", "gore"),
    "loam_digger": (0.44, "trot", "claw"), "dust_hare": (0.40, "hop", "stamp"), "river_otter": (0.40, "bound", "bite"), "thistle_hog": (0.32, "trot", "curl"), "cliff_goat": (0.46, "bound", "gore"), "rhino_calf": (0.50, "gallop", "gore"),
    "shadow_fox": (0.42, "gallop", "bite"), "comet_horse": (0.52, "gallop", "stamp"), "snap_mole": (0.32, "trot", "bite"), "wild_aurochs": (0.58, "gallop", "gore"), "mud_hog": (0.46, "gallop", "gore"), "boulder_tortoise": (0.90, "trot", "slam"),
    "ghost_bison": (0.56, "gallop", "gore"), "mammoth": (0.86, "trot", "slam"), "sun_lion": (0.56, "gallop", "claw"), "three_jawed_wyrm": (0.60, "trot", "bite"),
}
# legs' places in the cycle, share of ground contact, how much the back bends
GAIT = {"gallop": ((0.50, 0.62, 0.00, 0.10), 0.36, 1.0), "trot": ((0.0, 0.5, 0.5, 0.0), 0.52, 0.15), "bound": ((0.50, 0.56, 0.0, 0.04), 0.30, 1.3), "hop": ((0.42, 0.46, 0.0, 0.03), 0.34, 1.0)}


def clips(q, heads=(("Neck", "Head", "Jaw"),)):
    name = q.name
    secs, gait, strike = STYLE[name]
    h = q.sz            # everything is measured in leg lengths
    k = h / 0.75
    heavy = strike == "slam" or q.o["foot"] == "pad"
    off, stance, bend = GAIT[gait]
    if heavy:
        bend *= 0.45
    I = {"Hips@": (0, 0, -0.045 * h), "Hips": (0, 0, 0), "Spine": (0, 0, 0), "Chest": (2, 0, 0), "Tail1": (0, 0, 0), "Tail2": (0, 0, 0),
         "fL": (0, -0.06 * h, 0), "fR": (0, 0.06 * h, 0), "hL": (0, 0.05 * h, 0), "hR": (0, -0.06 * h, 0), **{n + "r": (0, 0, 0) for n in LEGS}}
    for n, hd, j in heads:
        I.update({n: (0, 0, 0), hd: (0, 0, 0), j: (0, 0, 0)})
    FIX = {n: (0, 0, 0) for n in LEGS}
    slow = min(1.5, max(0.8, k ** 0.5))
    T = round(2.6 * slow * 30) / 30

    def head(p, i, nk, hd, jw=None):
        n, a, j = heads[i]
        add3(p, n, nk)
        add3(p, a, hd)
        if jw is not None:
            add3(p, j, (jw, 0, 0))

    def idle(t, p):
        a = TAU * t / T
        add3(p, "Hips@", (0.010 * h * S(a), 0, 0.012 * h * S(2 * a)))
        add3(p, "Chest", (1.4 * S(2 * a - .6), 0, 0))
        add3(p, "Spine", (0, 1.5 * S(a), 0))
        for i in range(len(heads)):
            o = 1.9 * i
            look = smooth(0.15, 0.30, (t / T + .3 * i) % 1) * (1 - smooth(0.60, 0.75, (t / T + .3 * i) % 1))  # it looks round once in a while
            head(p, i, (3 * S(2 * a - 1 + o), 7 * S(a + o), 0), (-2 * S(2 * a - 1.5 + o), 16 * look, 7 * look), 2 + 3 * max(0, S(2 * a - 1 + o)))
        add3(p, "Tail1", (4 * S(2 * a), 10 * S(2 * a - .4), 0))
        add3(p, "Tail2", (3 * S(2 * a - 1), 14 * S(2 * a - 1.2), 0))
        if gait == "hop":
            add3(p, "Head", (0, 0, 2 * S(6 * a)))

    n_s = round(secs * 30) / 30

    def run(t, p):
        ph = t / n_s
        a = TAU * ph
        reach = {"gallop": 0.55, "trot": 0.42, "bound": 0.55, "hop": 0.48}[gait] * h * (0.72 if heavy else 1)
        lift = (0.16 if heavy else 0.30) * h
        for n, o in zip(LEGS, off):
            y, z, rr = step(ph + o, stance, reach, lift, tip=16 if heavy else 30)
            p[n], p[n + "r"] = (0, y, z), (rr, 0, 0)
        g = C(a - 0.9)
        up = {"gallop": 0.07, "trot": 0.03, "bound": 0.13, "hop": 0.22}[gait] * h * (0.6 if heavy else 1)
        two = 2 if gait == "trot" else 1
        p["Hips@"] = (0, 0, -0.05 * h + up * S(two * a - 0.5))
        p["Hips"] = (-10 * bend * g, 0, 4 * S(a) if gait == "trot" else 0)
        p["Spine"], p["Chest"] = (11 * bend * g, 4 * S(a) if gait == "trot" else 0, 0), (9 * bend * g + 2, 0, 0)
        for i in range(len(heads)):
            o = .9 * i
            head(p, i, (-9 * bend * g + 6, 3 * S(a + o) * (i > 0), 0), (-3 * bend * g - 4 + 3 * S(two * a - 1.2 + o), 0, 0), 8 + 4 * S(a + o))
        p["Tail1"], p["Tail2"] = (-10 + 9 * S(a - .6), 6 * S(a) if gait == "trot" else 0, 0), (10 * S(a - 1.4), 0, 0)

    def pose(over=None, **kw):
        """The rest pose with changes; HEAD = (neck pitch, head pitch, jaw) for all heads."""
        d = dict(I)
        d.update(over or {})
        hd = kw.pop("HEAD", None)
        d.update(kw)
        if hd:
            for i, (n, a, j) in enumerate(heads):
                w = (0, 14, -14)[i]
                d[n], d[a], d[j] = (hd[0], w, 0), (hd[1], -w * .5, 0), (hd[2], 0, 0)
        return d
    keys = STRIKES[strike](h, pose)
    attack = Clip("Attack1", keys[-1][0], keys, lag={"Tail2": 0.04, "Tail1": 0.02})
    hit = Clip("Hit", 0.40, [
        (0.0, I),
        (0.07, pose({"Hips@": (0.02 * h, 0.12 * h, -0.10 * h), "Chest": (-8, -8, 6), "Spine": (-4, -6, 4), "Tail1": (14, 10, 0), "fL": (0, 0.02 * h, 0.05 * h)}, HEAD=(-16, -10, 24))),
        (0.18, pose({"Hips@": (0.01 * h, 0.08 * h, -0.12 * h), "Chest": (5, -3, 0)}, HEAD=(8, 6, 6))),
        (0.40, I)], lag={"Tail2": 0.04})
    jump = Clip("Jump", 0.40, [(0, pose({"Hips@": (0, 0, 0.04 * h), "Hips": (-6, 0, 0), "Chest": (-4, 0, 0), "Tail1": (-14, 0, 0), "fL": (0, -0.34 * h, 0.26 * h), "fR": (0, -0.26 * h, 0.30 * h), "hL": (0, 0.36 * h, 0.16 * h),
                                          "hR": (0, 0.30 * h, 0.20 * h), "fLr": (30, 0, 0), "fRr": (30, 0, 0), "hLr": (50, 0, 0), "hRr": (50, 0, 0)}, HEAD=(-4, 2, 10)))], loop=True,
                fn=lambda t, p: add3(p, "Tail1", (6 * S(TAU * t / .4), 0, 0)))
    return [Clip("Idle", T, [(0, I)], loop=True, fn=idle), Clip("Run", n_s, [(0, mix(I, FIX))], loop=True, fn=run), attack, hit, death(q, h, pose), jump]


# ---- strikes: they hit at about a third of the clip, as the server's bites do -------------------------------------------------

def bite(h, P):
    return [(0.0, P()),
            (0.13, P({"Hips@": (0, 0.16 * h, -0.13 * h), "Chest": (6, 0, 0), "Tail1": (12, 0, 0)}, HEAD=(12, -16, 26))),
            (0.22, P({"Hips@": (0, -0.24 * h, 0.02 * h), "Hips": (-10, 0, 0), "Chest": (-4, 0, 0), "fL": (0, -0.38 * h, 0.12 * h), "fR": (0, -0.28 * h, 0.08 * h), "Tail1": (-14, 0, 0)}, HEAD=(4, 4, 44))),
            (0.28, P({"Hips@": (0, -0.30 * h, -0.05 * h), "Chest": (6, 0, 0), "fL": (0, -0.36 * h, 0), "fR": (0, -0.24 * h, 0)}, HEAD=(12, 10, 0))),
            (0.36, P({"Hips@": (0, -0.26 * h, -0.07 * h), "Chest": (4, 6, 0), "fL": (0, -0.34 * h, 0), "fR": (0, -0.22 * h, 0)}, HEAD=(8, 6, 0))),
            (0.60, P())]


def howl(h, P):  # head thrown back, two barks
    return [(0.0, P()), (0.10, P({"Hips@": (0, 0.06 * h, -0.08 * h), "Chest": (6, 0, 0)}, HEAD=(14, 6, 4))), (0.20, P({"Hips@": (0, -0.05 * h, 0.01 * h), "Chest": (-12, 0, 0), "Tail1": (-20, 0, 0)}, HEAD=(-18, -18, 36))),
            (0.30, P({"Chest": (-4, 0, 0)}, HEAD=(-6, -4, 8))), (0.38, P({"Hips@": (0, -0.04 * h, 0), "Chest": (-12, 0, 0), "Tail1": (-18, 0, 0)}, HEAD=(-20, -20, 38))), (0.50, P({"Chest": (-6, 0, 0)}, HEAD=(-10, -10, 14))), (0.72, P())]


def gore(h, P):  # head down, then a swing upwards
    return [(0.0, P()),
            (0.15, P({"Hips@": (0, 0.14 * h, -0.10 * h), "Chest": (12, 0, 0), "Tail1": (8, 0, 0)}, HEAD=(26, 20, 4))),
            (0.24, P({"Hips@": (0, -0.22 * h, -0.05 * h), "Chest": (10, 0, 0), "fL": (0, -0.34 * h, 0.02 * h), "fR": (0, -0.22 * h, 0)}, HEAD=(24, 14, 6))),
            (0.33, P({"Hips@": (0, -0.27 * h, 0.06 * h), "Hips": (-8, 0, 0), "Chest": (-14, 6, 0), "fL": (0, -0.34 * h, 0.05 * h), "fR": (0, -0.22 * h, 0.05 * h), "Tail1": (-18, 0, 0)}, HEAD=(-24, -18, 12))),
            (0.44, P({"Hips@": (0, -0.22 * h, -0.02 * h), "Chest": (-4, 3, 0), "fL": (0, -0.32 * h, 0), "fR": (0, -0.20 * h, 0)}, HEAD=(-8, -6, 4))),
            (0.72, P())]


def claw(h, P):  # rears a little and rakes with the right paw, the jaws follow
    return [(0.0, P()),
            (0.15, P({"Hips@": (0, 0.14 * h, -0.16 * h), "Hips": (-10, 0, 0), "Chest": (-4, -8, 0), "fR": (-0.04 * h, -0.10 * h, 0.40 * h), "fRr": (24, 0, 0), "Tail1": (10, 0, 0)}, HEAD=(8, -8, 16))),
            (0.24, P({"Hips@": (0, -0.22 * h, 0.05 * h), "Hips": (-16, 4, 0), "Chest": (-8, 10, 0), "fR": (0, -0.62 * h, 0.46 * h), "fRr": (-34, 0, 0), "fL": (0, -0.26 * h, 0.05 * h), "Tail1": (-14, 0, 0)}, HEAD=(4, 0, 40))),
            (0.31, P({"Hips@": (0, -0.30 * h, -0.06 * h), "Chest": (8, 16, 0), "fR": (0.16 * h, -0.46 * h, 0.02 * h), "fL": (0, -0.28 * h, 0)}, HEAD=(12, 8, 6))),
            (0.42, P({"Hips@": (0, -0.26 * h, -0.07 * h), "Chest": (6, 10, 0), "fR": (0.12 * h, -0.42 * h, 0), "fL": (0, -0.26 * h, 0)}, HEAD=(8, 6, 0))),
            (0.70, P())]


def slam(h, P):  # up on the hind legs and down with all its weight
    return [(0.0, P()),
            (0.16, P({"Hips@": (0, 0.10 * h, -0.10 * h), "Chest": (4, 0, 0)}, HEAD=(8, 6, 2))),
            (0.36, P({"Hips@": (0, 0.12 * h, -0.03 * h), "Hips": (-22, 0, 0), "Spine": (-6, 0, 0), "Chest": (-6, 0, 0), "fL": (0, -0.16 * h, 0.56 * h), "fR": (0, -0.10 * h, 0.50 * h), "fLr": (24, 0, 0), "fRr": (24, 0, 0)}, HEAD=(-10, -12, 22))),
            (0.47, P({"Hips@": (0, -0.14 * h, -0.10 * h), "Hips": (4, 0, 0), "Chest": (8, 0, 0), "fL": (0.03 * h, -0.26 * h, 0), "fR": (-0.03 * h, -0.20 * h, 0)}, HEAD=(16, 10, 6))),
            (0.56, P({"Hips@": (0, -0.12 * h, -0.13 * h), "Chest": (6, 0, 0), "fL": (0.03 * h, -0.26 * h, 0), "fR": (-0.03 * h, -0.20 * h, 0)}, HEAD=(12, 6, 0))),
            (0.95, P())]


def stamp(h, P):
    return [(0.0, P()), (0.12, P({"Hips@": (0, 0.05 * h, 0), "Hips": (-10, 0, 0), "Chest": (-8, 0, 0), "fL": (0, -0.16 * h, 0.40 * h), "fR": (0, -0.12 * h, 0.34 * h), "Tail1": (-20, 0, 0)}, HEAD=(-10, 6, 8))),
            (0.22, P({"Hips@": (0, -0.06 * h, -0.10 * h), "Chest": (8, 0, 0), "fL": (0, -0.14 * h, 0), "fR": (0, -0.06 * h, 0), "Tail1": (-26, 0, 0)}, HEAD=(12, 4, 0))), (0.60, P())]


def bow(h, P):  # lowers its head: the light goes over to somebody
    return [(0.0, P()), (0.22, P({"Hips@": (0, -0.04 * h, -0.08 * h), "Chest": (12, 0, 0), "fL": (0, -0.24 * h, 0)}, HEAD=(34, 22, 0))), (0.55, P({"Hips@": (0, -0.04 * h, -0.08 * h), "Chest": (12, 0, 0), "fL": (0, -0.24 * h, 0)}, HEAD=(36, 24, 0))),
            (0.95, P())]


def croak(h, P):
    return [(0.0, P()), (0.14, P({"Hips@": (0, 0.05 * h, -0.16 * h), "Hips*": (0.96, 0.98, 0.92)}, HEAD=(2, 4, 2))), (0.28, P({"Hips@": (0, 0, 0.10 * h), "Hips*": (1.06, 1.02, 1.10), "Chest": (-8, 0, 0)}, HEAD=(-6, -10, 16))),
            (0.44, P({"Hips@": (0, 0, 0.02 * h), "Hips*": (1.02, 1, 1.03), "Chest": (-4, 0, 0)}, HEAD=(-3, -4, 8))), (0.80, P({"Hips*": (1, 1, 1)}))]


def curl(h, P):  # rolls up, all quills outwards, and opens again
    return [(0.0, P({"Hips*": (1, 1, 1)})), (0.14, P({"Hips@": (0, 0, -0.22 * h), "Hips*": (1.08, 0.92, 1.08), "Chest": (26, 0, 0), "Spine": (18, 0, 0)}, HEAD=(30, 34, 0))),
            (0.24, P({"Hips@": (0, -0.30 * h, 0.05 * h), "Hips*": (1.16, 1.0, 1.18), "Chest": (22, 0, 0), "Spine": (16, 0, 0)}, HEAD=(30, 34, 0))), (0.40, P({"Hips@": (0, -0.10 * h, -0.1 * h), "Hips*": (1.02, 1, 1.02), "Chest": (12, 0, 0)}, HEAD=(16, 14, 0))),
            (0.66, P({"Hips*": (1, 1, 1)}))]


STRIKES = {f.__name__: f for f in (bite, howl, gore, claw, slam, stamp, bow, croak, curl)}


def death(q, h, P):
    """Rears, buckles and falls on its side; broad ones sink on their belly instead."""
    from rig import Clip as K
    low = q.o["flat"] or q.o["chest"][0] > 0.55 * h
    T = 1.1
    if low:
        d = (q.sz - q.o["chest"][1]) * 0.92
        lie = P({"Hips@": (0, 0, -d), "fL": (0.10 * h, -0.30 * h, 0), "fR": (-0.10 * h, -0.22 * h, 0), "hL": (0.12 * h, 0.26 * h, 0), "hR": (-0.12 * h, 0.20 * h, 0), "Tail1": (12, 14, 0), "Chest": (2, 0, 4)}, HEAD=(16, 8, 10))
        return K("Death", T, [(0, P()), (0.12, P({"Hips@": (0, 0.08 * h, -0.02 * h), "Hips": (-8, 0, 0), "Chest": (-8, 0, 0)}, HEAD=(-20, -16, 32))), (0.42, P({"Hips@": (0, -0.04 * h, -d * .7), "Hips": (0, 0, 6), "Chest": (8, 0, 0)}, HEAD=(6, 0, 20))),
                              (0.58, dict(lie, **{"Hips@": (0, 0, -d * 1.04)})), (0.70, dict(lie, **{"Hips@": (0, 0, -d * .97)})), (0.80, lie), (T, lie)], lag={"Tail1": .04, "Tail2": .08, "Head": .03})
    side = q.o["chest"][0] * 0.95
    flat = P({"Hips@": (0, 0, 0), "Spine": (6, 0, 0), "Chest": (8, 0, 0), "Tail1": (4, 0, 14), "Tail2": (6, 0, 8), "fL": (0.02 * h, -0.02 * h, 0.28 * h), "fR": (0.06 * h, 0.12 * h, 0.20 * h), "hL": (0.02 * h, -0.12 * h, 0.26 * h),
              "hR": (0.07 * h, 0.02 * h, 0.15 * h), "fLr": (50, 0, 0), "fRr": (40, 0, 0), "hLr": (40, 0, 0), "hRr": (30, 0, 0)}, HEAD=(14, 8, 18))
    x = -0.62 * h / 0.8
    return K("Death", T, [
        (0.0, dict(P(), roll=0.0, lift=0.0, side=side, slide=0.0)),
        (0.12, dict(P({"Hips@": (0, 0.08 * h, -0.02 * h), "Hips": (-12, 0, 0), "Chest": (-10, 0, 0), "fL": (0, -0.16 * h, 0.22 * h), "fR": (0, -0.08 * h, 0.16 * h)}, HEAD=(-18, -14, 34)), roll=0.0, lift=0.0, side=side, slide=0.0)),
        (0.34, dict(P({"Hips@": (0, 0.04 * h, -0.26 * h), "Hips": (6, 0, 0), "Chest": (8, 0, 0)}, HEAD=(10, 6, 16)), roll=14.0, lift=0.0, side=side, slide=x * .1)),
        (0.56, dict(flat, roll=80.0, lift=0.0, side=side, slide=x * .72)), (0.66, dict(flat, roll=91.0, lift=0.05 * h, side=side, slide=x * .9)), (0.78, dict(flat, roll=88.0, lift=0.0, side=side, slide=x)),
        (T, dict(flat, roll=88.0, lift=0.0, side=side, slide=x))], lag={"Tail1": 0.03, "Tail2": 0.07})
