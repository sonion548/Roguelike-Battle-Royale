"""Icon pictures of the beasts, taken from the models themselves: icons.py [name ...] writes tools/icons/beasts.txt (all 42 without a name).
A z-buffer in numpy looks at the animal from the front left, the light comes from the upper left, and every colour is cut into three
tones, traced and written as polygons on the 24 grid that tools/icons/build.py uses: 'beast_x: rrggbb x y x y Z ...|...' (tenths)."""
import math
import os
import sys

import bpy
import numpy as np
from shapely.geometry import MultiPolygon, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "characters"), os.path.join(HERE, "..")]
import cards  # noqa: E402
import common  # noqa: E402
import palette  # noqa: E402
from zoo import TRIAL  # noqa: E402

OUT = os.environ.get("BEAST_OUT") or os.path.join(HERE, "..", "..", "icons", "beasts.txt")
C = palette.C
N = 264  # pixels across
HEAD = ("Head", "Jaw", "Neck")
# name: (turn from the front in degrees, look down in degrees, bones or None = the whole animal, how much of the neck: lowest share of height)
VIEW = {n: (38, 8, HEAD) for n in TRIAL}
WHOLE = dict(shell_crab=(12, 20), lantern_moth=(18, 34), nettle_bees=(40, 14), old_mountain=(40, 12), moss_toad=(28, 10), snap_mole=(28, 10), thistle_hog=(50, 10), nine_tails=(40, 8), mossback=(38, 8), stripe_skunk=(58, 8), hydra=(24, 8),
             harpies=(28, 8), starling_cloud=(48, 14), stone_worm=(42, 10), twin_adders=(30, 22), plateback=(40, 14), club_tail=(150, 26))
# a window on the whole animal: middle (across, up) and size, as shares of its larger side
WINDOW = dict(hydra=(.60, .72, .62), harpies=(.50, .52, .46), starling_cloud=(.84, .58, .32), stone_worm=(.76, .52, .52), twin_adders=(.62, .5, .74), plateback=(.62, .50, .66), nettle_bees=(.52, .5, .62), club_tail=(.42, .50, .80))
VIEW |= {n: (*v, None) for n, v in WHOLE.items()}
THINGS = dict(hawk=(34, 62), storm_eagle=(34, 62), beast_bone=(52, 40), beast_den=(26, 14))  # characters/hunt.py
VIEW |= {n: (*v, None) for n, v in THINGS.items()}
# Only these bones (beginnings of names). A name like model+more is another picture of the same animal, for tools/icons/motifs.txt.
BUST = ("Head", "Jaw", "Neck")
PARTS = {
    "dust_hare": (38, 8, (*BUST, "Ears")),
"river_otter": (62, 12, ("",)),
    "twin_adders": (40, 10, ("LeftHead", "LeftNeck", "LeftJaw", "RightHead", "RightNeck", "RightJaw")),
    "mud_hog+one": (38, 8, BUST),
    "twin_adders+one": (40, 10, ("LeftHead", "LeftNeck", "LeftJaw", "RightHead", "RightNeck", "RightJaw")),
    "hydra": (8, 6, ("Neck", "Head", "Jaw", "Left", "Right", "Chest", "Spine")),
    "lantern_moth": (150, 40, ("",)),
    "harpies+fly": (14, 6, ("",)),
    "harpies+face": (30, 6, (*BUST, "Chest")),
    "storm_griffin": (40, 8, (*BUST, "Chest", "LeftWing", "RightWing")),
    "comet_pegasus+one": (66, 6, (*BUST, "Chest", "LeftWing", "RightWing")),
    "storm_griffin+whole": (58, 10, ("",)),
    "club_tail": (150, 26, ("",)),
    "snap_mole": (16, 14, ("Head", "Jaw", "Neck", "LeftHand", "RightHand", "LeftLowerArm", "RightLowerArm", "Chest")),
    "stone_worm": (4, -4, ("Head", "Jaw", "LeftJaw", "RightJaw", "Neck4", "Neck3")),
    "starling_cloud+one": (24, 50, ("Bird0",)),
    "nettle_bees+one": (48, 16, ("Bee0",)),
}
VIEW |= PARTS
LIFT = {"comet_pegasus+one": 1.3, "storm_griffin+whole": 1.6} | dict(hawk=1.4, wild_aurochs=1.5, mist_kelpie=1.7, long_elk=1.2, storm_griffin=1.4)  # dark animals on a dark plate
WINDOW = {n: w for n, w in WINDOW.items() if n not in PARTS}
WINDOW |= dict(storm_griffin=(.60, .44, .80), mist_kelpie=(.5, .68, .68))


def png(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    return np.array(im.pixels[:]).reshape(h, w, 4)[:, :, :3]


def picture(name):
    C.reset()
    turn, down, bones = VIEW[name]
    if name in THINGS:
        ob, own = cards.build(name)[0], []
    else:
        b = TRIAL[name.partition("+")[0]]()
        ob, own = b.mesh(C.material(), ao=0, up=0), [max(w, key=w.get) for w in b.w]
    me = ob.data
    P = np.array([v.co for v in me.vertices])
    a, d = math.radians(turn), math.radians(down)
    to = np.array((-math.sin(a) * math.cos(d), -math.cos(a) * math.cos(d), math.sin(d)))  # towards the eye; the animal looks to the right
    right = np.array((math.cos(a), -math.sin(a), 0)) * 1.0
    up = np.cross(to, right)
    up = up if up[2] > 0 else -up
    Q = np.stack([P @ right, P @ up, P @ to], 1)
    # colours: the palette pictures at the UV of each face
    solid, glow = png(common.PALETTE_PNG), png(common.EMISSIVE_PNG)
    uv = np.array([q.uv for q in me.uv_layers[0].data])
    light = np.array((-.45, .75, .55))
    light /= np.linalg.norm(light)
    faces = []
    for f in me.polygons:
        if bones and len(own) == len(P) and not (own[f.vertices[0]].startswith(bones) if name in PARTS else own[f.vertices[0]] in bones):
            continue
        n = np.array(f.normal)
        n = np.array((n @ right, n @ up, n @ to))
        if n[2] < 0:
            n = -n
        t = uv[list(f.loop_indices)].mean(0)
        px = lambda m: m[min(m.shape[0] - 1, int(t[1] * m.shape[0])), min(m.shape[1] - 1, int(t[0] * m.shape[1]))]  # noqa: E731,B023
        g = px(glow)
        shine = g.max() > .15
        faces.append((list(f.vertices), g if shine else px(solid), 1 if shine else (0 if n @ light < .28 else 2 if n @ light > .86 else 1)))
    idx = sorted({i for f in faces for i in f[0]})
    lo, hi = Q[idx, :2].min(0), Q[idx, :2].max(0)
    big = max(hi - lo)
    if name in WINDOW:
        x, y, size_ = WINDOW[name]
        lo, hi = (lo + hi) / 2 + (np.array((x, y)) - .5) * big - size_ * big / 2, (lo + hi) / 2 + (np.array((x, y)) - .5) * big + size_ * big / 2
        big *= size_
    k = (N - 4) / big
    X = (Q[:, :2] - (lo + hi) / 2) * k + N / 2
    X[:, 1] = N - X[:, 1]
    depth, who = np.full((N, N), -1e9), np.full((N, N), -1)
    gy, gx = np.mgrid[0:N, 0:N] + .5
    for j, (vs, _, _) in enumerate(faces):
        for q in range(1, len(vs) - 1):
            A, B, D = (X[vs[i]] for i in (0, q, q + 1))
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(A, B), D)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(A, B), D)).astype(int) + 1, N)
            area = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0])
            if abs(area) < 1e-6 or x0 >= x1 or y0 >= y1:
                continue
            xs, ys = gx[y0:y1, x0:x1], gy[y0:y1, x0:x1]
            w1 = ((xs - A[0]) * (D[1] - A[1]) - (ys - A[1]) * (D[0] - A[0])) / area
            w2 = ((B[0] - A[0]) * (ys - A[1]) - (B[1] - A[1]) * (xs - A[0])) / area
            z = Q[vs[0], 2] * (1 - w1 - w2) + Q[vs[q], 2] * w1 + Q[vs[q + 1], 2] * w2
            win = (w1 >= -.002) & (w2 >= -.002) & (w1 + w2 <= 1.002) & (z > depth[y0:y1, x0:x1])
            depth[y0:y1, x0:x1][win] = z[win]
            who[y0:y1, x0:x1][win] = j
    # few colours: the largest ones, the others go to the nearest
    size = np.bincount(who[who >= 0], minlength=len(faces))
    kinds = []
    for j in np.argsort(-size):
        if not size[j]:
            break
        c = faces[j][1]
        if len(kinds) < 9 and all(np.abs(c - q).sum() > .34 for q in kinds):
            kinds.append(c)
    code = np.array([int(np.argmin([np.abs(f[1] - q).sum() for q in kinds])) * 3 + f[2] for f in faces])
    grid = np.where(who >= 0, code[who], -1)
    u = 24 / N
    out = []

    def cut(mask, grow):
        cells = []
        for y in range(N):
            row = np.flatnonzero(np.diff(np.concatenate(([0], mask[y].astype(int), [0]))))
            cells += [box(p * u, y * u, q * u, (y + 1) * u) for p, q in zip(row[::2], row[1::2])]
        g = unary_union(cells)
        return g.buffer(-.05).buffer(.05 + grow, join_style=2).simplify(.13)
    whole = cut(grid >= 0, 0)
    for i in range(len(kinds)):  # the plain colour below, its shadows and lights on top: no gaps between tones
        kin = grid // 3 == i
        kin &= grid >= 0
        if kin.sum() < 40:
            continue
        for tone in (1, 0, 2):
            m = kin if tone == 1 else grid == i * 3 + tone
            if m.sum() < 60 and tone != 1:
                continue
            c = np.minimum(kinds[i] * LIFT.get(name, 1), 1)
            # (stronger than life, because the picture is small)
            c = c * (.62, .62, .70) if tone == 0 else c + (1 - c) * .34 if tone == 2 else c * 1.0
            thin = .16 if name == "long_elk" else 0  # its antlers vanish in a small picture
            out.append(("%02x%02x%02x" % tuple(int(round(255 * min(1, max(0, q)))) for q in c), cut(m, thin + (.05 if tone == 1 else 0)).intersection(whole.buffer(thin))))
    text = []
    for c, g in out:
        rings = []
        for p in g.geoms if isinstance(g, MultiPolygon) or hasattr(g, "geoms") else [g]:
            if not isinstance(p, Polygon) or p.area < .10:
                continue
            for r in [p.exterior, *p.interiors]:
                if Polygon(r).area > .05:
                    rings.append(" ".join("%d %d" % (round(x * 10), round(y * 10)) for x, y in list(r.coords)[:-1]))
        if rings:
            text.append(c + " " + "Z".join(rings))
    return "|".join(text)


if __name__ == "__main__":
    old = dict(q.rstrip("\n").split(": ", 1) for q in open(OUT) if q[0] != "#") if os.path.exists(OUT) else {}
    for n in sys.argv[1:] or [*TRIAL, *(q for q in PARTS if "+" in q), *THINGS]:
        key = "beast_" + n.removeprefix("beast_")
        old[key] = picture(n)
        print(n, len(old[key]))
    with open(OUT, "w") as f:
        f.write("# Written by tools/blender/beasts/icons.py from the models. Do not edit.\n")
        f.writelines(f"{k}: {v}\n" for k, v in sorted(old.items()))
