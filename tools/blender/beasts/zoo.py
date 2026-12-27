"""The four-legged beasts: proportions, coat, head and extras of each. build(name, true) returns a Q (see quad.py)."""
from quad import *  # noqa: F401,F403
from quad import Q, V, S, C, TAU, lerp, sweep, ball, hull, lathe, patch, section, DIAMOND, kit, math

ZOO = {}


def beast(fn):
    ZOO[fn.__name__] = fn
    return fn


# ---- attackers -------------------------------------------------------------------------------------------------------

@beast
def scrub_hound(t):
    q = Q("scrub_hound", t, L=0.92, sh=0.60, hp=0.60, chest=(0.125, 0.175), waist=(0.078, 0.098), rump=(0.105, 0.125), back=0.035, neck=(0.26, 42, 0.090, 0.066), leg=(0.050, 0.031, 0.023), coat="sand", under="cloth_cream",
          saddle="fur_brown", sock="fur_brown", dark="fur_brown", tail="brush", tl=0.46, tc="fur_brown", tip="bone", fs=1.1)
    q.head(0.27, 0.078, 0.076, (0.034, 0.033), 0.055, 0.8, muzzle="fur_brown", eye=("e_gold", 0.015), teeth=4, ears="point", ear=(0.048, 0.150), ew=0.55, earc="fur_brown")
    q.ruff([(0.05, 0.095, 0.16, 9), (0.35, 0.080, 0.14, 8)], "fur_brown", (0.036, 0.015), shade=0.50)
    q.tufts([(q.yf + 0.05, -0.55, 0.55, 0.13, 5), (q.yf + 0.16, -0.40, 0.40, 0.11, 4)], "fur_brown", (0.034, 0.014))
    q.paint()
    return q


@beast
def bristle_boar(t):
    q = Q("bristle_boar", t, L=0.98, sh=0.56, hp=0.52, chest=(0.205, 0.255), waist=(0.180, 0.200), rump=(0.165, 0.185), back=0.03, neck=(0.13, 4, 0.185, 0.150), leg=(0.066, 0.038, 0.030), foot="hoof", coat="bark_dark",
          under="fur_brown", sock="coal", dark="coal", tail="tuft", tl=0.26, cord=False, shade=0.48)
    q.head(0.40, 0.125, 0.140, (0.058, 0.056), 0.115, 0.9, muzzle="fur_brown", nose=None, eye=("e_ember", 0.016), ey=0.30, ez=0.34, ears="point", ear=(0.052, 0.115), ew=0.65)
    q.put(lathe([(0.030, 0), (0.066, 0.004), (0.070, 0.022), (0.056, 0.034)], 10).scale(1, 0.92, 1).rot("X", 90).move(0, -0.395, -0.112), "flesh", angle=40, shade=0.42)
    for s in (1, -1):
        q.put(ball(0.011, 0.006, 0.016, 6, 4).move(s * 0.022, -0.431, -0.108), "black", angle=60, shade=0.3)
    q.tusk([(0.052, -0.315, -0.150), (0.094, -0.355, -0.135), (0.108, -0.385, -0.060), (0.092, -0.395, 0.015)], 0.021)
    q.tusk([(0.058, -0.250, -0.150), (0.090, -0.270, -0.130), (0.100, -0.285, -0.080)], 0.013)
    q.crest(-0.46, 0.34, 13, 0.20, "coal", (0.034, 0.020), 0.75, 0.45, tip="e_fire" if t else "bark_pale")
    q.tufts([(-0.36, -1.0, 1.0, 0.15, 7), (-0.24, -0.95, 0.95, 0.15, 7), (-0.10, -0.8, 0.8, 0.13, 6)], "coal", (0.045, 0.016), shade=0.42)
    q.paint(("cloth_cream", "cloth_red"))
    return q


@beast
def marsh_lynx(t):
    q = Q("marsh_lynx", t, L=0.80, sh=0.54, hp=0.60, chest=(0.110, 0.140), waist=(0.082, 0.100), rump=(0.110, 0.130), back=0.02, neck=(0.18, 38, 0.082, 0.070), leg=(0.055, 0.034, 0.029), foot="claw", coat="moss", under="bone",
          sock="leaf_dark", dark="leaf_dark", tail="stub", tip="coal", fs=1.15, claw="bone")
    q.head(0.165, 0.088, 0.080, (0.040, 0.034), 0.040, 0.6, muzzle="bone", nose="flesh", eye=("e_toxic", 0.020), ey=0.42, ez=0.22, teeth=2, ears="point", ear=(0.046, 0.125), ew=0.40)
    for s in (1, -1):
        d = V((s * 0.40, 0.12, 1)).normalized()
        p = V((s * 0.0545, 0, 0.064)) + d * 0.115
        q.put(sweep([p, p + d * 0.05, p + d * 0.10 + V((0, 0.02, 0))], [(0.010, 0.008), (0.009, 0.006), (0.001, 0.001)], sec=DIAMOND), "coal", angle=20, shade=0.4)
        for i in range(3):  # whiskers of fur on the cheeks
            q.put(sweep([(s * 0.070, -0.030 + 0.018 * i, -0.020 - 0.012 * i), (s * 0.108, -0.010 + 0.02 * i, -0.055 - 0.015 * i), (s * 0.120, 0.012 + 0.02 * i, -0.110 - 0.012 * i)], [(0.022, 0.010), (0.018, 0.009), (0.001, 0.001)],
                        sec=DIAMOND, up=(s, 0, 0)), "bone" if i != 1 else "leaf_dark", angle=25, shade=0.5)
    for y, a, b, w in ((-0.20, .25, .75, .018), (-0.10, .3, .9, .022), (0.0, .2, .8, .020), (0.10, .3, 1.0, .024), (0.20, .2, .8, .022), (0.29, .3, 1.0, .024)):
        q.mark(y, a, b, w, "e_toxic" if t else "leaf_dark", lean=0.03, shade=0.42)
    return q


@beast
def yap_jackal(t):
    q = Q("yap_jackal", t, L=0.74, sh=0.56, hp=0.54, chest=(0.092, 0.128), waist=(0.066, 0.082), rump=(0.082, 0.098), back=0.01, neck=(0.25, 58, 0.070, 0.054), leg=(0.040, 0.025, 0.019), coat="autumn", under="cloth_cream",
          saddle="coal", sock="coal", dark="coal", tail="brush", tl=0.44, tc="coal", tip="autumn", fs=1.15, shade=0.42)
    q.head(0.235, 0.066, 0.064, (0.025, 0.024), 0.035, 0.2, muzzle="cloth_cream", eye=("e_yellow", 0.016), teeth=3, ears="point", ear=(0.062, 0.200), ew=0.50, earc="autumn")
    q.ruff([(0.05, 0.072, 0.12, 8)], "coal", (0.030, 0.013))
    q.crest(-0.27, 0.10, 8, 0.10, "coal", (0.020, 0.013), 0.9)
    q.paint(("cloth_cream", "cloth_teal"))
    return q


@beast
def tusk_ram(t):
    q = Q("tusk_ram", t, L=0.92, sh=0.60, hp=0.58, chest=(0.180, 0.215), waist=(0.165, 0.185), rump=(0.165, 0.185), neck=(0.20, 40, 0.130, 0.095), leg=(0.055, 0.034, 0.028), foot="hoof", coat="bone", under="cloth_cream",
          sock="fur_brown", dark="fur_brown", tail="stub", tip="bone", shade=0.42)
    q.head(0.27, 0.092, 0.098, (0.044, 0.042), 0.085, 0.8, color="fur_brown", muzzle="bark_dark", eye=("e_gold", 0.016), ears="side", ear=(0.036, 0.095), ew=0.1)
    q.horn([(0.050, -0.02, 0.085), (0.115, 0.050, 0.140), (0.185, 0.110, 0.080), (0.205, 0.070, -0.050), (0.190, -0.045, -0.105), (0.215, -0.140, -0.050), (0.265, -0.175, 0.045)], 0.050, "horn", 7, rings=7, tip="e_fire" if t else "bone")
    # wool in thick curls
    for r in range(9):
        y = lerp(-0.42, 0.42, r / 8)
        n = 9
        for i in range(n):
            a = lerp(-1.25, 1.25, (i + 0.5 * (r % 2)) / (n - 0.5))
            p, nn = q.skin(y, a, 0.008)
            k = q.rng.uniform(0.050, 0.066)
            q.add(ball(k, k, k * .72, 7, 5).xf(kit.frame(p, nn, (q.rng.uniform(-1, 1), 1, 0))), "bone", name="wool", angle=65, shade=0.46 + q.rng.uniform(-.06, .06) + 0.05 * nn.z)
    q.ruff([(0.0, 0.125, 0.10, 9), (0.4, 0.105, 0.09, 8)], "bone", (0.050, 0.026), shade=0.46, spread=1.2)
    return q


@beast
def emberhorn(t):
    q = Q("emberhorn", t, L=1.12, sh=0.76, hp=0.70, chest=(0.225, 0.280), waist=(0.165, 0.190), rump=(0.165, 0.195), back=0.0, neck=(0.20, 10, 0.185, 0.130), leg=(0.075, 0.044, 0.035), foot="hoof", coat="coal", under="black",
          sock="black", dark="coal", tail="tuft", tl=0.52, tip="e_fire", cord=False, shade=0.55, toe="e_ember")
    q.head(0.31, 0.115, 0.115, (0.060, 0.052), 0.105, 1.0, color="coal", muzzle="black", nose=None, eye=("e_fire", 0.017), ears="side", ear=(0.040, 0.110), ew=-0.1)
    q.horn([(0.080, -0.03, 0.080), (0.190, -0.03, 0.105), (0.285, -0.075, 0.150), (0.320, -0.165, 0.235), (0.290, -0.255, 0.300)], 0.046, "horn", 7, tip="e_fire", rings=3)
    q.put(lathe([(0.026, -0.006), (0.034, 0), (0.026, 0.006), (0.020, 0)], 12, closed=True).rot("X", 90).move(0, -0.325, -0.150), "gold", angle=50, shade=0.6)
    # cracks full of embers
    for y, a, b, w, l in ((-0.36, .35, 1.25, .013, .07), (-0.22, .25, 1.0, .015, -.06), (-0.06, .45, 1.3, .012, .05), (0.10, .2, .9, .013, -.05), (0.26, .4, 1.3, .015, .06), (0.40, .25, .9, .012, -.03)):
        q.mark(y, a, b, w, "e_fire" if t else "e_ember", lean=l, n=6, shade=0.6)
    q.crest(-0.50, 0.02, 9, 0.17, "coal", (0.034, 0.020), 0.9, 0.4, tip="e_fire")
    q.tufts([(-0.42, -1.1, 1.1, 0.13, 8), (-0.30, -0.8, 0.8, 0.13, 6)], "coal", (0.05, 0.02), shade=0.40)
    return q


@beast
def glass_panther(t):
    q = Q("glass_panther", t, L=1.02, sh=0.60, hp=0.62, chest=(0.125, 0.160), waist=(0.090, 0.108), rump=(0.118, 0.140), back=-0.015, neck=(0.20, 24, 0.092, 0.078), leg=(0.058, 0.037, 0.032), foot="claw", coat="cloth_navy",
          under="cloth_purple", sock="cloth_navy", dark="cloth_navy", tail="long", tl=0.72, claw="crystal_blue", shade=0.42, fs=1.05)
    q.head(0.185, 0.088, 0.082, (0.043, 0.038), 0.045, 1.0, eye=("e_cyan", 0.019), ey=0.40, ez=0.26, teeth=2, ears="round", ear=(0.036, 0.03))
    q.tusk([(0.030, -0.158, -0.066), (0.034, -0.164, -0.110), (0.032, -0.150, -0.150)], 0.011, "crystal_blue")
    # shards of glass grow out of the back and shoulders
    r = q.rng
    for i in range(15):
        y = lerp(-0.40, 0.40, i / 14)
        for a in ((-.34, .34) if i % 2 else (0,)):
            p, nn = q.skin(y, a, -0.015)
            d = (nn + V((0, .75, .1))).normalized()
            j = (0.13 + 0.07 * S(math.pi * i / 14)) * r.uniform(.8, 1.2) * (1.35 if t else 1)
            q.add(sweep([p, p + d * j * .62, p + d * j], [(0.024, 0.016), (0.019, 0.013), (0.001, 0.001)], n=5), "e_cyan" if t or i % 3 == 0 else "crystal_blue", name="glass", angle=15, shade=0.55 + r.uniform(-.1, .15))
    for y, a, b, w in ((-0.30, .55, 1.1, .010), (-0.16, .5, 1.2, .010), (0.02, .5, 1.1, .009), (0.18, .5, 1.2, .010), (0.33, .5, 1.0, .010)):
        q.mark(y, a, b, w, "e_cyan" if t else "crystal_blue", lean=0.05, shade=0.55)
    return q


@beast
def stormmane(t):
    q = Q("stormmane", t, L=1.18, sh=0.80, hp=0.76, chest=(0.180, 0.230), waist=(0.125, 0.150), rump=(0.150, 0.180), neck=(0.27, 40, 0.140, 0.115), leg=(0.078, 0.050, 0.043), foot="claw", coat="cloth_yellow", under="cloth_cream",
          sock="cloth_orange", dark="cloth_navy", tail="tuft", tl=0.80, tip="cloth_navy", shade=0.40, claw="bone")
    q.head(0.265, 0.115, 0.108, (0.062, 0.054), 0.065, 1.0, muzzle="cloth_cream", nose="coal", eye=("e_blue", 0.021), ey=0.42, ez=0.26, teeth=3, ears="round", ear=(0.040, 0.03))
    q.ruff([(-0.25, 0.150, 0.34, 13), (0.10, 0.145, 0.32, 13), (0.42, 0.130, 0.29, 12), (0.72, 0.120, 0.25, 12), (0.98, 0.110, 0.20, 11)], "cloth_navy", (0.066, 0.026), shade=0.50, spread=0.95)
    q.ruff([(0.25, 0.150, 0.40, 9), (0.80, 0.125, 0.30, 9)], "e_cyan" if t else "e_blue", (0.022, 0.012), shade=0.60, spread=1.0)
    q.ruff([(1.05, 0.100, 0.13, 11)], "cloth_blue", (0.045, 0.02), shade=0.55, spread=1.5)
    q.tufts([(-0.34, -.8, .8, .22, 7), (-0.22, -.45, .45, .20, 4)], "cloth_navy", (0.06, 0.024), shade=0.45)
    for s in (0.35, 0.75):
        q.mark(0.30, s, s + 0.35, 0.016, "e_blue" if not t else "e_cyan", lean=0.09 if s < .5 else -.09, shade=0.6)
    return q


# ---- guards ------------------------------------------------------------------------------------------------------------

@beast
def mossback(t):
    q = Q("mossback", t, L=1.05, sh=0.56, hp=0.52, chest=(0.245, 0.255), waist=(0.250, 0.250), rump=(0.215, 0.220), back=0.05, neck=(0.18, 6, 0.160, 0.125), leg=(0.092, 0.062, 0.056), foot="pad", coat="fur_brown", under="bark_pale",
          sock="bark_dark", dark="bark_dark", tail="stub", flat=True, shade=0.48, fs=1.15)
    q.head(0.27, 0.125, 0.115, (0.078, 0.062), 0.060, 0.1, muzzle="bark_pale", nose="bark_dark", eye=("e_gold", 0.019), ey=0.34, ez=0.28, ears="round", ear=(0.040, 0.04))
    r = q.rng
    # a slab of forest floor on its back: plates of bark, moss, stones, ferns and mushrooms
    for i in range(5):
        y = lerp(-0.36, 0.38, i / 4)
        for s in (-1, 0, 1):
            p, nn = q.skin(y + 0.03 * abs(s), s * .52, -0.01)
            k = (0.135, 0.150, 0.155, 0.145, 0.115)[i] * (1.12 if s == 0 else 0.98)
            q.add(kit.rock(i * 7 + s, k, k * .92, 0.060, 14, 0.010, 0.10).xf(kit.frame(p + nn * .012, nn, (1, 0, 0))), "bark" if (i + s) % 2 else "bark_dark", name="shell", angle=35, shade=0.45)
    for i in range(26):
        y, a = r.uniform(-.44, .46), r.uniform(-.80, .80)
        p, nn = q.skin(y, a, 0.030)
        k = r.uniform(.050, .085)
        q.add(ball(k, k, k * .55, 7, 5).xf(kit.frame(p, nn, (r.uniform(-1, 1), 1, 0))), r.choice(("moss", "moss", "leaf_dark", "leaf")), name="moss", angle=65, shade=0.50 + r.uniform(-.08, .10))
    for y, x, h in ((-0.20, .10, .13), (-0.15, .055, .09), (0.24, -.10, .12)):
        p, nn = q.skin(y, x / .16, 0.03)
        q.add(lathe([(0.014, 0), (0.011, h * .7), (0.012, h)], 6).move(*p), "cloth_cream", name="fern", angle=60)
        q.add(lathe([(0.046, h * .78), (0.050, h * .84), (0.032, h * 1.08), (0.004, h * 1.18)], 8).move(*p), "e_gold" if t else "cloth_orange", name="fern", angle=50, shade=0.5)
    for y, a in ((0.02, .1), (-.32, -.35), (0.36, .3)):
        p, nn = q.skin(y, a, 0.04)
        for k in range(5):
            d = V((S(TAU * k / 5), C(TAU * k / 5), 1.0)).normalized()
            q.add(sweep([p, p + d * .08, p + d * .15 + V((0, 0, -.035))], [(0.008, 0.005), (0.022, 0.005), (0.001, 0.001)], sec=DIAMOND, up=(0, 0, 1)), "leaf_lime", name="fern", angle=25, shade=0.5)
    return q


@beast
def stripe_skunk(t):
    q = Q("stripe_skunk", t, L=0.60, sh=0.28, hp=0.32, chest=(0.100, 0.110), waist=(0.108, 0.112), rump=(0.122, 0.130), back=0.02, neck=(0.09, 20, 0.078, 0.064), leg=(0.042, 0.030, 0.026), foot="claw", coat="coal", under="coal",
          dark="coal", tail="brush", tl=0.10, claw="bone", flat=True, shade=0.46)
    q.head(0.150, 0.068, 0.062, (0.024, 0.022), 0.030, 0.1, nose="flesh", eye=("e_green", 0.015), ey=0.42, ez=0.28, ears="round", ear=(0.024, 0.02))
    q.put(sweep([(0, 0.05, 0.062), (0, -0.03, 0.072), (0, -0.10, 0.026), (0, -0.135, -0.004)], [(0.022, 0.006), (0.020, 0.006), (0.010, 0.006), (0.004, 0.004)], sec=section(6)), "white", angle=60, shade=0.5)
    for s in (1, -1):  # the two white stripes
        pts = [q.skin(y, s * a, 0.004)[0] for y, a in ((-.27, .12), (-.18, .30), (0, .42), (.16, .40), (.27, .16))]
        q.add(sweep(pts, [(.020, .008), (.030, .010), (.036, .010), (.034, .010), (.018, .008)], sec=section(6), up=(0, 0, 1), sub=1), "white", name="mark", angle=60, shade=0.52)
    # the tail stands up and falls over like a fountain
    T = q.t0
    for i in range(9):
        x = (i - 4) / 4
        c = "white" if i in (3, 4, 5) else "coal"
        q.add(sweep([T + V((x * .02, -.02, -.01)), T + V((x * .05, .09, .17)), T + V((x * .11, .12, .33)), T + V((x * .17, .20, .42 - .05 * abs(x))), T + V((x * .21, .33, .33 - .06 * abs(x)))], [(.022, .018), (.036, .026), (.050, .032), (.046, .028), (.002, .002)],
                    sec=DIAMOND, up=(0, 1, 0), sub=1), "e_toxic" if t and c == "white" else c, lambda p: {"Tail1": max(0.02, 1 - (p.z - T.z) / .2), "Tail2": max(0.02, min(1, (p.z - T.z) / .2))}, name="tail", angle=35, shade=0.50 + .05 * (i % 2))
    return q


@beast
def quill_badger(t):
    q = Q("quill_badger", t, L=0.76, sh=0.34, hp=0.35, chest=(0.155, 0.150), waist=(0.158, 0.150), rump=(0.150, 0.145), back=0.02, neck=(0.12, 10, 0.110, 0.090), leg=(0.060, 0.045, 0.040), foot="claw", coat="fur_grey", under="coal",
          sock="coal", dark="coal", tail="stub", tip="fur_grey", flat=True, claw="bone", shade=0.44, fs=1.05)
    q.head(0.225, 0.090, 0.080, (0.038, 0.034), 0.050, 0.9, color="white", muzzle="white", eye=("e_ember", 0.015), ey=0.40, ez=0.34, teeth=3, ears="round", ear=(0.026, 0.02), earc="coal")
    for s in (1, -1):  # the badger's mask
        q.put(sweep([(s * .055, .02, .060), (s * .062, -.06, .056), (s * .050, -.13, .016), (s * .028, -.19, -.020)], [(.030, .014), (.030, .014), (.020, .012), (.006, .006)], sec=section(6), up=(0, 0, 1), sub=1), "coal", angle=60, shade=0.42)
    r = q.rng
    for i in range(13):  # rows of quills
        y = lerp(-0.30, 0.38, i / 12)
        n = 8
        for k in range(n):
            a = lerp(-.95, .95, (k + .5 * (i % 2)) / (n - .5))
            p, nn = q.skin(y, a, -0.01)
            d = (nn * .75 + V((0, .85, 0.1))).normalized()
            j = r.uniform(.16, .22) * (1.3 if t else 1)
            q.add(sweep([p, p + d * j * .72], [(.013, .013), (.010, .010)], n=4), "coal" if (k + i) % 2 else "horn", name="quill", angle=20, shade=0.45)
            q.add(sweep([p + d * j * .72, p + d * j], [(.010, .010), (.001, .001)], n=4), "e_ember" if t else "bone", name="quill", angle=20, shade=0.62)
    return q


@beast
def dawn_stag(t):
    q = Q("dawn_stag", t, L=1.00, sh=0.86, hp=0.86, chest=(0.135, 0.185), waist=(0.105, 0.130), rump=(0.128, 0.155), neck=(0.42, 62, 0.100, 0.066), leg=(0.055, 0.030, 0.022), foot="hoof", coat="cloth_cream", under="white",
          saddle="cloth_yellow", sock="cloth_yellow", dark="cloth_yellow", tail="stub", tip="white", toe="gold", fs=1.15, shade=0.46)
    q.head(0.27, 0.072, 0.072, (0.032, 0.030), 0.060, 0.0, muzzle="white", nose="gold", eye=("e_gold", 0.018), ears="side", ear=(0.036, 0.115), ew=0.6)
    antlers(q, 1.0, "gold", "e_gold")
    q.ruff([(0.05, 0.100, 0.18, 10), (0.30, 0.088, 0.15, 9)], "white", (0.036, 0.015), shade=0.50)
    for y, a in ((-.16, .35), (-.05, .55), (.05, .30), (.14, .55), (.24, .35), (.02, .75), (.30, .62)):  # spots of light
        for s in (1, -1):
            p, nn = q.skin(y, a * s, 0.002)
            q.add(ball(.020, .020, .006, 7, 4).xf(kit.frame(p, nn, (0, 1, 0))), "e_gold", name="mark", angle=60, shade=0.6, ao=0)
    sun = V((0, 0.05, 0.0))
    q.put(kit.lathe([(0.150, -.010), (0.165, 0), (0.150, .010), (0.142, 0)], 24, closed=True).rot("X", 78).move(0, 0.06, 0.34), "e_gold", angle=60, shade=0.6, ao=0, occlude=False)
    for i in range(12):
        a = TAU * i / 12
        d = V((S(a), 0.21 * C(a), .978 * C(a)))
        p = V((0, 0.06, 0.34)) + d * .180
        q.put(sweep([p, p + d * (.075 if i % 2 else .045)], [(.010, .006), (.001, .001)], sec=DIAMOND, up=(0, 1, 0)), "e_fire" if t else "e_gold", angle=20, shade=0.6, ao=0, occlude=False)
    return q


def antlers(q, k, color, tip, spread=1.0, tines=4):
    """A branching pair, k = size."""
    for s in (1, -1):
        beam = [V((s * x * k * spread, y * k, z * k)) for x, y, z in ((.030, .010, .060), (.095, .060, .150), (.165, .080, .270), (.170, .040, .400), (.120, -.020, .500))]
        q.put(sweep(beam, [.017 * k, .015 * k, .013 * k, .010 * k, .002], n=6, sub=1), color, angle=50, shade=0.5, name="horn")
        for i in range(tines):
            b = beam[min(i, 3)].lerp(beam[min(i, 3) + 1], .75)
            d = V((s * (.25 + .20 * (i % 2)), -.75 + .25 * i, .75)).normalized()
            L = (.10, .13, .12, .10)[i % 4] * k
            q.put(sweep([b, b + d * L * .5 + V((0, 0, .008)), b + d * L + V((0, 0, .03 * k))], [.011 * k, .008 * k, .001], n=5), tip, angle=45, shade=0.6, name="horn")


@beast
def frost_bear(t):
    q = Q("frost_bear", t, L=1.30, sh=0.80, hp=0.74, chest=(0.265, 0.300), waist=(0.245, 0.265), rump=(0.245, 0.270), back=0.02, neck=(0.24, 12, 0.200, 0.150), leg=(0.118, 0.080, 0.072), foot="claw", coat="fur_white", under="snow",
          sock="fur_white", dark="crystal_blue", tail="stub", tip="fur_white", flat=True, claw="crystal_blue", shade=0.42, fs=1.05)
    q.head(0.33, 0.140, 0.130, (0.068, 0.058), 0.075, 0.9, muzzle="snow", nose="black", eye=("e_cyan", 0.020), ey=0.38, ez=0.30, teeth=3, ears="round", ear=(0.044, 0.03))
    r = q.rng
    for i, (y, a, L) in enumerate(((-.42, 0, .22), (-.38, .34, .26), (-.38, -.34, .26), (-.26, .12, .34), (-.27, -.30, .22), (-.24, .52, .20), (-.24, -.55, .24), (-.10, 0, .24), (-.10, .36, .18), (-.10, -.36, .20), (.06, .12, .16), (.20, -.08, .13))):
        p, nn = q.skin(y, a, -0.03)
        d = (nn + V((0, .55, .25))).normalized()
        L *= 1.35 if t else 1
        q.add(kit.sweep([p, p + d * L * .7, p + d * L], [(.050, .044), (.042, .036), (.001, .001)], n=5), "e_cyan" if t and i % 2 else "crystal_blue", name="ice", angle=12, shade=0.58 + r.uniform(-.1, .12))
    q.tufts([(-0.46, -1.5, 1.5, .18, 11), (-0.32, 1.0, 1.9, .16, 4), (-0.32, -1.9, -1.0, .16, 4), (0.0, 1.1, 1.9, .14, 4), (0.0, -1.9, -1.1, .14, 4), (0.34, 1.0, 1.8, .15, 4), (0.34, -1.8, -1.0, .15, 4)], "snow", (0.06, 0.022), shade=0.46)
    q.ruff([(0.1, 0.185, 0.20, 12), (0.6, 0.160, 0.16, 11)], "fur_white", (0.062, 0.024), shade=0.46, spread=0.7)
    q.paint(("cloth_blue", "cloth_teal"))
    return q


@beast
def white_hind(t):
    q = Q("white_hind", t, L=0.94, sh=0.84, hp=0.86, chest=(0.110, 0.155), waist=(0.088, 0.110), rump=(0.112, 0.138), neck=(0.42, 66, 0.078, 0.054), leg=(0.048, 0.026, 0.019), foot="hoof", coat="white", under="snow", saddle="white",
          sock="hair_white", dark="hair_white", tail="stub", tip="white", toe="silver", fs=1.2, shade=0.44)
    q.head(0.25, 0.063, 0.064, (0.028, 0.026), 0.055, 0.0, muzzle="skin_pale", nose="flesh", eye=("e_violet", 0.021), ears="side", ear=(0.040, 0.135), ew=0.75)
    # a crown of moonlight, a veil of light hair, silver signs
    for i in range(7):
        a = lerp(-1.05, 1.05, i / 6)
        p = V((S(a) * .055, .005, .055 + .014 * C(a)))
        d = V((S(a) * .75, .12, 1)).normalized()
        L = (.09, .13, .17, .23, .17, .13, .09)[i]
        q.put(sweep([p, p + d * L * .6, p + d * L], [(.009, .007), (.011, .008), (.001, .001)], sec=DIAMOND, up=(0, 1, 0)), "e_violet" if t else "e_white", angle=20, shade=0.6, ao=0)
    n0, h0 = q.n0, q.h0
    for i in range(11):
        k = lerp(-.05, 1.02, i / 10)
        p = n0.lerp(h0, k) + V((0, lerp(.085, .055, k), .012))
        q.add(sweep([p, p + V((.022 * (-1) ** i, .080, -.02)), p + V((.045 * (-1) ** i, .115, -.17)), p + V((.05 * (-1) ** i, .16, -.28))], [(.018, .012), (.026, .012), (.018, .009), (.001, .001)], sec=DIAMOND, up=(1, 0, 0), sub=1), "crystal_violet" if i % 3 == 0 else "hair_white",
              "Neck" if k > .25 else "Chest", name="mane", angle=30, shade=0.58)
    for y, a, b, l in ((-.24, .5, 1.1, .05), (-.12, .4, .8, -.04), (.16, .4, .9, .05), (.28, .5, 1.1, -.05)):
        q.mark(y, a, b, .010, "e_violet" if t else "crystal_violet", lean=l, shade=0.55)
    return q


@beast
def moss_toad(t):
    q = Q("moss_toad", t, L=0.66, sh=0.26, hp=0.24, chest=(0.230, 0.190), waist=(0.245, 0.200), rump=(0.170, 0.150), back=0.03, belly=0.02, neck=(0.06, 0, 0.190, 0.180), leg=(0.066, 0.046, 0.038), stance=0.09, foot="paw", coat="leaf_dark",
          under="leaf_lime", dark="moss", tail=None, claw=None, flat=True, cord=False, shade=0.44, fs=1.35)
    q.head(0.16, 0.215, 0.120, (0.150, 0.070), 0.035, 0.0, nose=None, eye=(None, 0), ears=None, jaw="leaf_lime")
    for s in (1, -1):  # eyes on top
        q.put(ball(.062, .062, .058, 9, 7).move(s * .125, -.030, .110), "leaf_dark", angle=60)
        m = kit.frame((s * .140, -.062, .120), (s * .55, -.80, .25), (0, 0, 1))
        q.put(ball(.047, .047, .030, 10, 6).xf(m), "e_fire" if t else "e_gold", angle=60, shade=0.55, ao=0)
        q.put(ball(.011, .034, .014, 7, 5).rot("Z", 90).move(0, 0, .022).xf(m), "black", angle=60, shade=0.2, ao=0)
        q.put(ball(.008, .008, .006, 5, 4).move(.014, .014, .028).xf(m), "e_white", angle=60, ao=0)
        q.put(ball(.008, .006, .006, 5, 4).move(s * .035, -.163, -.005), "black", angle=60)
    # throat that swells when it croaks, warts of moss, a sprout with lights
    q.put(ball(.145, .105, .085, 12, 8).move(0, -.045, -.120), "leaf_lime", "Jaw", angle=65, shade=0.52)
    r = q.rng
    for i in range(30):
        p, nn = q.skin(r.uniform(-.24, .30), r.uniform(-.95, .95), 0.0)
        k = r.uniform(.018, .040)
        q.add(ball(k, k, k * .75, 7, 5).xf(kit.frame(p, nn, (1, .3, 0))), r.choice(("moss", "leaf", "moss", "e_toxic" if t else "leaf_lime")), name="moss", angle=60, shade=0.5)
    p = q.skin(-.02, 0)[0]
    for i, (x, L) in enumerate(((-.05, .17), (.04, .22), (.0, .13))):
        e = p + V((x, .05, L))
        q.add(sweep([p + V((x * .3, 0, -.01)), p + V((x * .6, .02, L * .6)), e], [.009, .007, .005], n=5), "leaf", name="fern", angle=60)
        q.add(ball(.026, .026, .032, 8, 6).move(*e), "e_green", name="fern", angle=60, shade=0.55, ao=0)
    return q


# ---- mounts --------------------------------------------------------------------------------------------------------------

@beast
def long_elk(t):
    q = Q("long_elk", t, L=1.10, sh=1.02, hp=0.98, chest=(0.165, 0.220), waist=(0.130, 0.160), rump=(0.150, 0.180), back=-0.01, neck=(0.42, 50, 0.130, 0.085), leg=(0.070, 0.037, 0.027), foot="hoof", coat="cloth_brown", under="bark_pale",
          saddle="fur_brown", sock="bark_dark", dark="bark_dark", tail="stub", tip="bone", fs=1.2, shade=0.46)
    q.head(0.33, 0.088, 0.088, (0.046, 0.042), 0.080, 0.1, color="fur_brown", muzzle="bark_dark", eye=("e_gold", 0.018), ears="side", ear=(0.042, 0.140), ew=0.5)
    antlers(q, 1.25, "bone", "e_gold" if t else "bone", 1.25)
    q.ruff([(-0.02, 0.130, 0.24, 12), (0.25, 0.115, 0.22, 11), (0.5, 0.100, 0.18, 10)], "bark_dark", (0.046, 0.018), shade=0.48)
    saddle(q, "cloth_green", "cloth_orange")
    return q


def saddle(q, a, b, y=0.02, w=0.17):
    """A woven blanket for whoever rides along."""
    for k, (hw, c, up) in enumerate(((w, b, .010), (w - .035, a, .017), (w * .30, "cloth_cream", .023))):
        q.add(patch(lambda u, v: q.skin(y + (2 * v - 1) * hw, lerp(-1.02 + .06 * k, 1.02 - .06 * k, u), up)[0], 10, 2, .010, 0, away=(0, y, q.ring(y)[1])), c, name="saddle", angle=50, shade=0.48)
    for s in (1, -1):
        for i in range(5):
            p, _ = q.skin(y + (i - 2) * w * .42, 1.02 * s, .012)
            q.add(sweep([p, p + V((s * .004, 0, -.05))], [(.010, .006), (.004, .003)], n=4), "straw", name="saddle", angle=30, shade=0.5)


@beast
def loam_digger(t):
    q = Q("loam_digger", t, L=0.92, sh=0.34, hp=0.34, chest=(0.205, 0.190), waist=(0.205, 0.195), rump=(0.175, 0.170), back=0.02, neck=(0.10, 0, 0.165, 0.135), leg=(0.080, 0.062, 0.052), stance=0.035, foot="claw", coat="dirt", under="skin_3",
          dark="mud", tail="stub", tip="flesh", flat=True, claw="bone", shade=0.44, fs=1.45)
    q.head(0.29, 0.125, 0.105, (0.040, 0.036), 0.045, 0.0, muzzle="skin_3", nose=None, eye=("e_gold", 0.012), ey=0.42, ez=0.45, ears=None)
    for i in range(9):  # a star of feelers for a nose
        a = TAU * i / 9
        d = V((S(a), -.55, C(a))).normalized()
        p = V((S(a) * .022, -.285, -.045 + C(a) * .022))
        q.put(sweep([p, p + d * .045, p + d * .080 + V((0, -.02, 0))], [.013, .011, .003], n=5), "e_pink" if t else "flesh", angle=60, shade=0.55)
    q.tufts([(y, -1.05, 1.05, .12, 9) for y in (-.40, -.26, -.12, .02, .16, .30)], "dirt", (0.058, 0.020), shade=0.44, lift=.35)
    saddle(q, "cloth_orange", "cloth_brown", 0.0, .13)
    return q


@beast
def dust_hare(t):
    q = Q("dust_hare", t, L=0.62, sh=0.34, hp=0.46, chest=(0.095, 0.115), waist=(0.088, 0.108), rump=(0.118, 0.140), back=0.06, neck=(0.14, 55, 0.066, 0.056), leg=(0.040, 0.025, 0.021), hind=1.6, coat="sand", under="white", saddle="wood_light",
          sock="sand", dark="wood_light", tail="stub", tip="white", claw=None, fs=1.35, shade=0.44)
    q.head(0.145, 0.066, 0.066, (0.030, 0.029), 0.030, 0.0, muzzle="white", nose="flesh", eye=("e_gold", 0.022), ey=0.40, ez=0.22, ears="hare", ear=(0.038, 0.300), earc="wood_light")
    for s in (1, -1):
        q.put(sweep([(s * .008, -.128, -.046), (s * .008, -.130, -.074)], [(.007, .004), (.006, .003)], n=4), "white", angle=30, shade=0.6)
    q.ruff([(0.1, 0.068, 0.09, 8)], "white", (0.030, 0.014), shade=0.5)
    q.paint(("cloth_cream", "cloth_orange"))
    return q


@beast
def river_otter(t):
    q = Q("river_otter", t, L=0.88, sh=0.25, hp=0.26, chest=(0.098, 0.098), waist=(0.096, 0.094), rump=(0.104, 0.102), back=0.05, neck=(0.16, 32, 0.084, 0.070), leg=(0.044, 0.032, 0.028), coat="cloth_brown", under="cloth_cream", saddle="wood_dark",
          dark="wood_dark", tail="broad", tl=0.52, claw=None, flat=True, fs=1.35, shade=0.46)
    q.head(0.150, 0.078, 0.066, (0.046, 0.034), 0.020, 0.0, muzzle="cloth_cream", eye=("e_cyan", 0.015), ey=0.46, ez=0.34, ears="round", ear=(0.020, 0.02))
    for s in (1, -1):
        for i in range(3):
            q.put(sweep([(s * .040, -.128, -.022 - .008 * i), (s * .105, -.120 + .012 * i, -.018 - .022 * i)], [.0035, .001], n=4), "white", angle=30, shade=0.6)
    for i, y in enumerate((-.26, -.10, .06, .22)):  # waves painted on the flanks
        q.mark(y, .55, 1.15, .014, "e_cyan" if t else "cloth_teal", lean=.05 if i % 2 else -.05, shade=0.55)
    return q


@beast
def thistle_hog(t):
    q = Q("thistle_hog", t, L=0.52, sh=0.17, hp=0.17, chest=(0.150, 0.125), waist=(0.170, 0.145), rump=(0.135, 0.120), back=0.035, neck=(0.05, 5, 0.100, 0.085), leg=(0.036, 0.028, 0.024), foot="paw", coat="bark_pale", under="cloth_cream",
          dark="bark", tail=None, claw=None, flat=True, cord=False, shade=0.46, fs=1.2)
    q.head(0.170, 0.082, 0.070, (0.018, 0.017), 0.032, 0.0, muzzle="cloth_cream", nose="black", eye=("e_gold", 0.018), ey=0.38, ez=0.25, ears="round", ear=(0.026, 0.02))
    r = q.rng
    for i in range(12):
        y = lerp(-.21, .25, i / 11)
        n = 10
        for k in range(n):
            a = lerp(-1.12, 1.12, (k + .5 * (i % 2)) / (n - .5))
            p, nn = q.skin(y, a, -.01)
            d = (nn + V((0, .45, .05))).normalized()
            j = r.uniform(.105, .145) * (1.3 if t else 1)
            q.add(sweep([p, p + d * j * .55, p + d * j], [(.014, .014), (.011, .011), (.001, .001)], n=4), ("leaf_dark", "moss", "leaf_dark")[(i + k) % 3], name="quill", angle=20, shade=0.48 + r.uniform(-.06, .08))
    for y, a in ((-.13, .1), (-.02, -.42), (.03, .42), (.13, 0), (-.14, .62), (-.12, -.62), (.16, .55), (.17, -.5)):  # thistles in bloom
        p, nn = q.skin(y, a, .085)
        q.add(ball(.024, .024, .022, 7, 5).move(*p), "leaf_lime", name="fern", angle=60)
        for k in range(7):
            d = (nn + V((S(TAU * k / 7) * .7, C(TAU * k / 7) * .7, 0))).normalized()
            q.add(sweep([p + nn * .008, p + d * .055], [(.009, .009), (.004, .002)], n=4), "e_magenta" if t else "petal_violet", name="fern", angle=30, shade=0.58)
    return q


@beast
def cliff_goat(t):
    q = Q("cliff_goat", t, L=0.82, sh=0.62, hp=0.60, chest=(0.140, 0.180), waist=(0.125, 0.145), rump=(0.130, 0.150), neck=(0.24, 56, 0.098, 0.070), leg=(0.054, 0.033, 0.027), foot="hoof", coat="hair_white", under="white", saddle="stone_pale",
          sock="stone_dark", dark="stone_dark", tail="stub", tip="white", shade=0.44, fs=1.15)
    q.head(0.235, 0.070, 0.074, (0.036, 0.034), 0.070, 0.3, muzzle="stone_pale", nose="stone_dark", eye=("e_gold", 0.017), ears="side", ear=(0.030, 0.095), ew=-0.2)
    q.horn([(0.034, -0.01, 0.065), (0.050, 0.035, 0.180), (0.070, 0.130, 0.270), (0.095, 0.250, 0.290), (0.110, 0.340, 0.235)], 0.028, "stone_dark", 6, rings=7, tip="e_teal" if t else "horn")
    q.put(sweep([(0, -.165, -.115), (0, -.175, -.175), (0, -.150, -.270)], [(.026, .020), (.024, .018), (.001, .001)], sec=DIAMOND, up=(0, 1, 0)), "white", "Jaw", angle=25, shade=0.5)
    for y in (-.34, -.20, -.06, .08, .22, .34):  # long skirt of wool
        for s in (1, -1):
            q.tufts([(y, .95 * s, 1.55 * s, .20, 3)], "hair_white", (0.052, 0.02), shade=0.48, lift=.05)
    q.tufts([(y, -.9, .9, .12, 7) for y in (-.36, -.22, -.08, .06, .20, .32)], "white", (0.050, 0.018), shade=0.44, lift=.25)
    q.ruff([(0.1, 0.098, 0.15, 10), (0.4, 0.086, 0.13, 9)], "white", (0.040, 0.016), shade=0.5)
    return q


@beast
def rhino_calf(t):
    q = Q("rhino_calf", t, L=0.96, sh=0.50, hp=0.48, chest=(0.215, 0.215), waist=(0.215, 0.215), rump=(0.200, 0.200), back=0.02, belly=0.02, neck=(0.13, 8, 0.165, 0.135), leg=(0.090, 0.068, 0.062), foot="pad", coat="slate", under="stone_warm",
          dark="slate", tail="tuft", tl=0.24, flat=True, claw="bone", shade=0.50, fs=1.05)
    q.head(0.34, 0.128, 0.118, (0.078, 0.066), 0.095, 0.2, muzzle="slate", nose=None, eye=("e_gold", 0.020), ey=0.42, ez=0.22, ears="point", ear=(0.052, 0.105), ew=0.8, jaw="stone_warm")
    for y, z, L, r in ((-.300, -.020, .175, .048), (-.195, .040, .085, .034)):
        q.put(sweep([(0, y, z - .02), (0, y - .025, z + L * .55), (0, y + .005, z + L)], [r, r * .62, .002], n=8, sub=1), "e_fire" if t else "bone", angle=50, shade=0.58, grad=("z", -.15, .1))
    for s in (1, -1):
        q.put(ball(.012, .008, .014, 6, 4).move(s * .052, -.325, -.080), "black", angle=60)
    for y, w in ((-.35, .16), (.0, .15), (.31, .16)):  # folds of armour
        q.add(patch(lambda u, v, y=y, w=w: q.skin(y + (2 * v - 1) * w, lerp(-1.25, 1.25, u), .018 + .020 * S(math.pi * v))[0], 12, 3, .018, "tb", bv=.18, away=(0, y, q.ring(y)[1])), {"": "slate", "trim": "stone_dark", "side": "stone_dark"}, name="plate",
              angle=40, shade=0.54)
    q.paint(("cloth_cream", "cloth_orange"))
    return q


@beast
def shadow_fox(t):
    q = Q("shadow_fox", t, L=0.72, sh=0.45, hp=0.46, chest=(0.095, 0.120), waist=(0.072, 0.088), rump=(0.090, 0.105), back=0.01, neck=(0.19, 46, 0.072, 0.058), leg=(0.041, 0.026, 0.021), coat="slime_purple", under="cloth_black", saddle="cloth_black",
          sock="black", dark="cloth_black", tail=None, claw="crystal_violet", fs=1.15, shade=0.36)
    q.head(0.215, 0.076, 0.070, (0.022, 0.022), 0.045, 0.7, muzzle="skin_pale", nose="black", eye=("e_magenta", 0.018), ears="point", ear=(0.058, 0.175), ew=0.42, earc="cloth_black")
    T = q.t0
    for i in range(3):  # three tails that end in smoke
        a = (i - 1) * .55
        d = V((S(a), C(a), 0))
        w = limb3(T, q)
        q.add(sweep([T + V((0, -.03, -.01)), T + d * .14 + V((0, 0, .05)), T + d * .30 + V((0, 0, .16 + .03 * (i % 2))), T + d * .42 + V((0, 0, .32))], [(.020, .022), (.052, .054), (.054, .058), (.020, .024)], n=7, sub=1), "slime_purple", w, name="tail", angle=55,
              shade=0.34, grad=("z", .0, .16))
        q.add(sweep([T + d * .40 + V((0, 0, .285)), T + d * .44 + V((0, 0, .40)), T + d * .40 + V((d.x * .02, .02, .52))], [(.028, .032), (.024, .026), (.001, .001)], n=6), "e_magenta" if t else "e_violet", "Tail2", name="tail", angle=50, shade=0.5, ao=0)
    q.ruff([(0.0, 0.076, 0.13, 9), (0.35, 0.068, 0.11, 8)], "cloth_black", (0.034, 0.014), shade=0.55)
    for y in (-.2, -.06, .10, .22):
        q.mark(y, .55, 1.05, .008, "e_magenta" if t else "e_violet", lean=.04, shade=0.55)
    return q


def limb3(T, q):
    L = 0.2
    return lambda p: {"Tail1": max(0.02, 1 - (p - T).length / L), "Tail2": max(0.02, min(1, (p - T).length / L))}


@beast
def comet_horse(t):
    q = Q("comet_horse", t, L=1.22, sh=0.98, hp=0.98, chest=(0.165, 0.215), waist=(0.140, 0.165), rump=(0.165, 0.195), neck=(0.46, 52, 0.130, 0.082), leg=(0.074, 0.040, 0.030), foot="hoof", coat="cloth_navy", under="cloth_purple", saddle="cloth_navy",
          sock="cloth_blue", dark="cloth_navy", tail=None, toe="e_cyan", fs=1.25, shade=0.42)
    q.head(0.36, 0.082, 0.092, (0.044, 0.044), 0.110, 0.1, muzzle="cloth_blue", nose=None, eye=("e_cyan", 0.019), ears="point", ear=(0.036, 0.105), ew=0.3)
    n0, h0 = q.n0, q.h0
    cols = ("e_cyan", "e_white", "e_blue", "e_violet")
    for i in range(14):  # a mane like the tail of a comet
        k = lerp(-.12, 1.06, i / 13)
        p = n0.lerp(h0, k) + V((0, lerp(.115, .060, k), .035))
        z = .10 + .05 * S(i * 1.7)
        q.add(sweep([p, p + V((.012 * (-1) ** i, .13, z)), p + V((.03 * (-1) ** i, .30, z * 1.1)), p + V((.02, .46 + .06 * (i % 3), z * .7))], [(.022, .026), (.028, .040), (.018, .026), (.001, .001)], sec=DIAMOND, up=(0, 0, 1), sub=1), cols[i % 4],
              "Neck" if k > .25 else "Chest", name="mane", angle=30, shade=0.45, ao=0)
    T = q.t0
    w = lambda p: {"Tail1": max(.02, 1 - (p.y - T.y) / .3), "Tail2": max(.02, min(1, (p.y - T.y) / .3))}  # noqa: E731
    for i in range(7):
        x = (i - 3) / 3
        q.add(sweep([T + V((x * .02, -.05, 0)), T + V((x * .06, .16, .10)), T + V((x * .12, .42, .06)), T + V((x * .16, .74 + .06 * (i % 2), -.08 + .05 * (i % 3)))], [(.022, .024), (.036, .044), (.030, .036), (.001, .001)], sec=DIAMOND, up=(0, 0, 1), sub=1), cols[i % 4], w,
              name="tail", angle=30, shade=0.45, ao=0)
    r = q.rng
    for i in range(24):  # stars in the coat
        p, nn = q.skin(r.uniform(-.42, .46), r.choice((1, -1)) * r.uniform(.15, 1.2), .004)
        k = r.uniform(.008, .020)
        q.add(kit.prism([(k * (1 if j % 2 == 0 else .38) * S(TAU * j / 8), k * (1 if j % 2 == 0 else .38) * C(TAU * j / 8)) for j in range(8)], .004, 0).rot("X", 90).xf(kit.frame(p, nn, (0, 1, 0))), "e_white", name="mark", angle=0, shade=0.7, ao=0, occlude=False)
    q.put(sweep([(0, -.09, .092), (0, -.16, .062)], [(.012, .006), (.004, .004)], sec=DIAMOND), "e_white", angle=0, shade=0.7, ao=0)
    return q


@beast
def snap_mole(t):
    q = Q("snap_mole", t, L=0.58, sh=0.20, hp=0.20, chest=(0.145, 0.135), waist=(0.150, 0.138), rump=(0.125, 0.118), back=0.02, neck=(0.06, 5, 0.118, 0.108), leg=(0.052, 0.042, 0.036), stance=0.03, foot="claw", coat="cloth_black", under="fur_grey",
          dark="coal", tail="stub", tip="flesh", flat=True, claw="bone", cord=False, shade=0.52, fs=1.45)
    q.head(0.190, 0.108, 0.088, (0.052, 0.036), 0.020, 0.9, muzzle="flesh", nose="flesh", eye=("e_red", 0.010), ey=0.36, ez=0.50, teeth=6, ears=None, jaw="flesh")
    for s in (1, -1):
        for i in range(4):
            q.put(sweep([(s * lerp(.030, .070, i / 3), lerp(-.170, -.080, i / 3), -.046), (s * lerp(.030, .072, i / 3), lerp(-.172, -.082, i / 3), -.012)], [(.008, .009), (.001, .001)], n=4), "hair_white", "Jaw", angle=25, shade=0.7)
    q.tufts([(y, -1.05, 1.05, .09, 8) for y in (-.22, -.12, -.02, .08, .18)], "cloth_black", (0.045, 0.016), shade=0.54, lift=.3)
    q.paint(("cloth_cream", "cloth_red"))
    return q


# ---- wild ones -----------------------------------------------------------------------------------------------------------

@beast
def wild_aurochs(t):
    q = Q("wild_aurochs", t, L=1.32, sh=0.92, hp=0.80, chest=(0.255, 0.330), waist=(0.195, 0.225), rump=(0.190, 0.215), neck=(0.20, 0, 0.215, 0.150), leg=(0.085, 0.048, 0.038), foot="hoof", coat="fur_brown", under="bark_dark", saddle="bark",
          sock="bark_dark", dark="bark_dark", tail="tuft", tl=0.60, cord=False, shade=0.46)
    q.head(0.36, 0.130, 0.130, (0.070, 0.058), 0.130, 0.9, color="bark_dark", muzzle="bark_pale", nose="black", eye=("e_gold", 0.017), ears="side", ear=(0.045, 0.130), ew=-0.2)
    q.horn([(0.085, -0.02, 0.095), (0.210, -0.02, 0.130), (0.330, -0.080, 0.130), (0.400, -0.200, 0.190), (0.370, -0.300, 0.290)], 0.050, "bone", 8, tip="coal", rings=2)
    q.tufts([(-.58, -1.5, 1.5, .24, 12), (-.46, -1.2, 1.2, .24, 11), (-.33, -1.0, 1.0, .22, 9), (-.20, -.8, .8, .18, 7)], "bark_dark", (0.075, 0.028), shade=0.46)
    q.put(sweep([(0, -.02, .125), (0, -.10, .130), (0, -.19, .055)], [(.085, .035), (.070, .040), (.010, .010)], sec=DIAMOND, up=(0, 0, 1)), "bark", angle=30, shade=0.5)
    return q


@beast
def mud_hog(t):
    q = Q("mud_hog", t, L=1.02, sh=0.46, hp=0.44, chest=(0.235, 0.235), waist=(0.255, 0.250), rump=(0.220, 0.220), belly=0.03, neck=(0.11, 2, 0.190, 0.160), leg=(0.080, 0.050, 0.042), foot="hoof", coat="skin_3", under="mud", sock="mud", dark="mud",
          tail=None, cord=False, shade=0.44, flat=True)
    q.head(0.34, 0.148, 0.140, (0.080, 0.070), 0.085, 0.1, muzzle="skin_2", nose=None, eye=("e_gold", 0.017), ey=0.36, ez=0.32, ears="flop", ear=(0.066, 0.150))
    q.put(lathe([(0.050, 0), (0.092, 0.006), (0.096, 0.028), (0.080, 0.040)], 12).scale(1, .86, 1).rot("X", 90).move(0, -.325, -.080), "skin_2", angle=40, shade=0.52)
    for s in (1, -1):
        q.put(ball(.015, .006, .022, 7, 4).move(s * .032, -.366, -.076), "black", angle=60, shade=0.3)
    q.tusk([(0.082, -.24, -.145), (0.118, -.268, -.125), (0.122, -.285, -.070)], 0.016)
    r = q.rng
    for i in range(26):  # thick mud that dries and drips
        p, nn = q.skin(r.uniform(-.44, .46), r.uniform(-1.35, 1.35), -.004)
        k = r.uniform(.050, .100)
        q.add(ball(k, k * r.uniform(.7, 1.2), k * .26, 8, 5).xf(kit.frame(p, nn, (r.uniform(-1, 1), 1, 0))), r.choice(("mud", "dirt", "mud")), name="mud", angle=65, shade=0.42)
    for y, a in ((-.1, .2), (.18, -.25), (.02, -.55)):
        p, nn = q.skin(y, a, .02)
        for k in range(4):
            d = V((r.uniform(-.5, .5), r.uniform(-.2, .7), 1)).normalized()
            q.add(sweep([p, p + d * .07, p + d * r.uniform(.12, .17)], [(.007, .004), (.010, .004), (.001, .001)], sec=DIAMOND), "leaf_lime", name="fern", angle=30)
    T = q.t0
    q.add(sweep([T + V((0, -.03, -.01)), T + V((.03, .04, .03)), T + V((-.01, .07, .07)), T + V((-.035, .04, .10)), T + V((0, .02, .13))], [.016, .014, .012, .010, .003], n=6, sub=2), "skin_2", "Tail1", name="tail", angle=60)
    return q


@beast
def boulder_tortoise(t):
    q = Q("boulder_tortoise", t, L=1.16, sh=0.40, hp=0.38, chest=(0.260, 0.150), waist=(0.300, 0.160), rump=(0.250, 0.150), neck=(0.30, 24, 0.105, 0.092), nz=-0.04, leg=(0.105, 0.088, 0.082), stance=0.10, foot="pad", coat="scale_green", under="sand",
          dark="scale_green", tail="stub", flat=True, claw="bone", shade=0.48, fs=1.0)
    q.head(0.215, 0.105, 0.092, (0.052, 0.046), 0.030, 0.6, muzzle="scale_green", nose=None, eye=("e_gold", 0.018), ey=0.44, ez=0.24, ears=None, jaw="sand")
    q.put(hull([(x * .034, y, z) for x in (1, -1) for y, z in ((-.185, .02), (-.235, -.005), (-.240, -.050), (-.215, -.075), (-.18, -.03))], 0.0), "horn", angle=30, shade=0.5)
    r = q.rng
    # the shell: ring of rim stones, big boulders with cracks of light, a small pine on top
    q.add(loft_shell(0.52, 0.42, 0.30, 0.36), "stone_dark", {"Chest": .34, "Spine": .33, "Hips": .33}, name="shell", angle=50, shade=0.42)
    W = {"Chest": .34, "Spine": .33, "Hips": .33}
    for i in range(16):
        a = TAU * i / 16
        q.add(kit.rock(i, .115, .095, .080, 14, .008, .10).move(S(a) * .43, C(a) * .53, .40), "stone_dark" if i % 2 else "rock", W, name="shell", angle=30, shade=0.5)
    for i, (x, y, z, k) in enumerate(((0, -.30, .60, .20), (0, 0, .69, .23), (0, .30, .62, .20), (.24, -.17, .56, .17), (-.24, -.17, .56, .17), (.25, .15, .57, .18), (-.25, .15, .57, .18), (.13, -.40, .50, .13), (-.13, -.40, .50, .13), (.14, .42, .50, .13), (-.14, .42, .50, .13))):
        q.add(kit.rock(40 + i, k, k, k * .62, 18, .012, .10).move(x, y, z), "rock" if i % 3 else "stone_pale", W, name="shell", angle=28, shade=0.50)
    for i in range(12):
        a = TAU * (i + .5) / 12
        p0, p1 = V((S(a) * .43, C(a) * .52, .475)), V((S(a) * .22, C(a) * .26, .69))
        q.add(sweep([p0, p0.lerp(p1, .5) + V((0, 0, .055)), p1], [(.012, .02), (.016, .02), (.006, .01)], n=5), "e_fire" if t else "e_gold", W, name="shell", angle=40, shade=0.5, ao=0)
    for x, y, h in ((.05, .05, .30), (-.10, .14, .19)):
        q.add(sweep([(x, y, .78), (x, y, .78 + h * .4)], [.016, .012], n=6), "bark", W, name="fern", angle=60)
        for j in range(3):
            z = .84 + h * (.16 + .24 * j)
            q.add(lathe([(.085 * h / .3 * (1 - .24 * j), z), (.004, z + h * .36)], 7).move(x, y, 0), "pine", W, name="fern", angle=30, shade=0.46 + .06 * j)
    for i in range(10):
        a = r.uniform(0, TAU)
        k = r.uniform(.045, .075)
        q.add(ball(k, k, k * .5, 7, 5).move(S(a) * .29, C(a) * .36, .665), "moss", W, name="moss", angle=60)
    return q


def loft_shell(ry, rx, z0, h):
    from quad import stitch_dome
    return stitch_dome(rx, ry, z0, h)


@beast
def ghost_bison(t):
    q = Q("ghost_bison", t, L=1.26, sh=0.92, hp=0.72, chest=(0.260, 0.340), waist=(0.180, 0.210), rump=(0.170, 0.195), neck=(0.17, -8, 0.220, 0.160), leg=(0.080, 0.045, 0.036), foot="hoof", coat="skin_pale", under="crystal_blue", saddle="hair_white",
          sock="e_cyan", dark="skin_pale", tail="tuft", tl=0.46, tip="e_cyan", cord=False, shade=0.36, toe="e_white")
    q.head(0.32, 0.135, 0.140, (0.072, 0.058), 0.125, 0.9, color="hair_white", muzzle="bone", nose="black", eye=("e_cyan", 0.026), ears=None)
    q.horn([(0.105, -0.02, 0.080), (0.190, -0.01, 0.110), (0.235, -0.030, 0.190), (0.215, -0.060, 0.270)], 0.042, "bone", 7, tip="e_cyan")
    q.tufts([(-.56, -1.8, 1.8, .26, 13), (-.44, -1.4, 1.4, .26, 12), (-.32, -1.1, 1.1, .24, 10), (-.18, -.85, .85, .20, 8)], "skin_pale", (0.078, 0.028), shade=0.52)
    q.tufts([(-.50, -1.0, 1.0, .34, 7), (-.36, -.7, .7, .34, 6)], "e_cyan", (0.026, 0.014), shade=0.55, lift=.8)
    q.put(sweep([(0, -.13, -.120), (0, -.14, -.22), (0, -.10, -.36)], [(.070, .050), (.060, .045), (.002, .002)], sec=DIAMOND, up=(0, 1, 0)), "hair_white", "Jaw", angle=30)
    for i, y in enumerate((-.10, .0, .10, .20)):  # ribs shine through
        q.mark(y, .40, 1.35, .017, "e_white" if i % 2 else "e_cyan", lean=.05, n=7, shade=0.45)
    for i in range(8):  # the hind part dissolves
        a = lerp(-1.1, 1.1, i / 7)
        p, nn = q.skin(.50, a, -.02)
        q.add(sweep([p, p + V((nn.x * .04, .13, .03)), p + V((nn.x * .05, .22 + .08 * (i % 3), .10))], [(.042, .03), (.032, .022), (.001, .001)], sec=DIAMOND, up=tuple(nn)), "e_cyan" if i % 2 else "skin_pale", name="mane", angle=30, shade=0.45)
    return q


@beast
def mammoth(t):
    q = Q("mammoth", t, L=1.95, sh=1.55, hp=1.40, chest=(0.50, 0.56), waist=(0.47, 0.50), rump=(0.43, 0.47), back=0.05, neck=(0.30, 14, 0.38, 0.31), leg=(0.200, 0.158, 0.150), foot="pad", coat="bark", under="bark_dark", saddle="bark",
          sock="bark_dark", dark="bark_dark", tail="tuft", tl=0.75, cord=False, flat=True, claw="bone", shade=0.48, fs=1.08)
    q.head(0.38, 0.30, 0.34, (0.17, 0.18), 0.12, 0.3, nose=None, eye=("e_gold", 0.034), ey=0.62, ez=0.10, ears=None)
    H = q.h0
    # dome of hair, trunk, long curved tusks, ears
    q.put(ball(.25, .24, .22, 12, 8).move(0, .02, .27), "bark_dark", angle=60, shade=0.5)
    trunk = [(0, -.36, -.08), (0, -.50, -.22), (0, -.56, -.45), (0, -.53, -.70), (0, -.58, -.90), (0, -.70, -.98)]
    wt = lambda p: {"Head": max(.03, 1 - (H.z - p.z) / .45), "Jaw": max(.03, min(1, (H.z - p.z) / .45))}  # noqa: E731
    q.put(sweep(trunk, [.150, .125, .100, .080, .064, .050], n=10, sub=2), "bark", wt, angle=60, shade=0.46, grad=("z", -.06, .06))
    for i in range(7):
        a, b = V(trunk[1 + i // 2]), V(trunk[2 + i // 2])
        c = a.lerp(b, .5 * (i % 2) + .1)
        rr = lerp(.122, .066, i / 6)
        q.put(lathe([(rr * .96, -.016), (rr * 1.07, 0), (rr * .96, .016)], 10).xf(kit.frame(c, b - a)), "bark_dark", wt, angle=50, shade=0.42)
    q.horn([(0.150, -.30, -.18), (0.260, -.46, -.42), (0.360, -.72, -.56), (0.370, -.98, -.46), (0.280, -1.14, -.22), (0.170, -1.14, -.04)], 0.066, "bone", 9, tip="e_gold" if t else "bone", sub=2, shade=0.56)
    for s in (1, -1):
        q.put(patch(lambda u, v, s=s: (s * (.27 + .20 * v + .02 * S(math.pi * u)), -.02 + .14 * (2 * u - 1) + .10 * v, .16 - .34 * v ** 1.2 + .04 * (1 - (2 * u - 1) ** 2)), 5, 5, .030, 0, out=(s, -.6, .2)), "bark_dark", angle=60, shade=0.46)
    q.tufts([(y, -1.75, 1.75, .40, 15) for y in (-.86, -.62, -.38, -.12, .14, .40, .66)], "bark", (0.120, 0.040), shade=0.46, lift=.16)
    q.tufts([(y, .95 * s, 1.75 * s, .62, 4) for y in (-.74, -.5, -.24, 0, .26, .52) for s in (1, -1)], "bark_dark", (0.120, 0.040), shade=0.46, lift=.0)
    for i in range(9):
        a = lerp(-1.6, 1.6, i / 8)
        p = V((S(a) * .24, .02 - .10 * C(a), .32 + .08 * C(a)))
        q.put(sweep([p, p + V((S(a) * .06, -.05, .02)), p + V((S(a) * .11, -.12, -.16))], [(.06, .03), (.055, .025), (.002, .002)], sec=DIAMOND, up=(0, 0, 1)), "bark", angle=30, shade=0.5)
    for y, c in ((-.18, "e_gold" if t else "cloth_orange"), (0, "cloth_cream"), (.18, "e_gold" if t else "cloth_orange")):
        q.mark(y, .15, .75, .035, c, lean=.08)
    return q


@beast
def sun_lion(t):
    q = Q("sun_lion", t, L=1.24, sh=0.86, hp=0.82, chest=(0.195, 0.245), waist=(0.135, 0.160), rump=(0.160, 0.190), neck=(0.27, 44, 0.150, 0.122), leg=(0.084, 0.054, 0.046), foot="claw", coat="cloth_orange", under="cloth_yellow",
          sock="cloth_yellow", dark="cloth_red", tail="tuft", tl=0.84, tip="e_fire", shade=0.44, claw="gold")
    q.head(0.275, 0.120, 0.113, (0.066, 0.056), 0.070, 0.8, muzzle="cloth_yellow", nose="cloth_crimson", eye=("e_gold", 0.022), ey=0.42, ez=0.26, teeth=3, ears="round", ear=(0.042, 0.03))
    q.ruff([(-0.15, 0.155, 0.30, 13), (0.20, 0.150, 0.28, 13)], "cloth_red", (0.070, 0.028), shade=0.50, spread=1.1)
    H = q.h0
    for ring, (n, r0, L, w, c) in enumerate(((16, .13, .33, .050, "cloth_crimson"), (16, .12, .28, .044, "e_fire"), (14, .11, .20, .040, "e_gold"))):  # the mane is a sun
        for i in range(n):
            a = TAU * (i + .5 * ring) / n
            d = V((S(a), .30 - .22 * ring, C(a))).normalized()
            p = V((S(a) * r0, .045 - .030 * ring, C(a) * r0 + .015))
            k = L * (1.0 if i % 2 else .78) * (1.2 if t else 1)
            q.put(sweep([p, p + d * k * .45, p + d * k], [(w, .016), (w * .85, .014), (.001, .001)], sec=DIAMOND, up=(0, -1, 0)), c, angle=25, shade=0.5, name="mane")
    q.put(ball(.020, .020, .008, 8, 5).xf(kit.frame((0, -.085, .122), (0, -.5, 1), (1, 0, 0))), "e_gold", angle=60, ao=0)
    q.paint(("cloth_yellow", "cloth_crimson"))
    return q
