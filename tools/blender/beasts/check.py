"""check.py beast...: left = right, nothing floats, no holes, no faces lying on each other, none turned inside out. Prints one line per check with the worst places."""
import sys
from collections import Counter, defaultdict

import flesh  # noqa: F401
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from zoo import TRIAL

for name in sys.argv[1:]:
    b = TRIAL[name]()
    label = {f: n for n, a, z in b.parts for f in range(a, z)}
    # corners at the same place belong together; pieces = what hangs together
    key, ids = {}, []
    for p in b.v:
        ids.append(key.setdefault(tuple(round(x, 5) for x in p), len(key)))
    par = list(range(len(key)))

    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i
    for f in b.f:
        for k in f[1:]:
            par[root(ids[k])] = root(ids[f[0]])
    piece = defaultdict(list)
    for i, f in enumerate(b.f):
        piece[root(ids[f[0]])].append(i)
    # 1 left = right
    kd = KDTree(len(b.v))
    for i, p in enumerate(b.v):
        kd.insert(p, i)
    kd.balance()
    d = np.array([kd.find(V((-p.x, p.y, p.z)))[2] for p in b.v])
    owner = {k: label[i] for i, f in enumerate(b.f) for k in f}
    bad = Counter(owner.get(i) for i in np.nonzero(d > .002)[0])
    print(f"{name}: {len(b.f)} faces, {len(piece)} pieces\n  LEFT/RIGHT worst {d.max() * 1000:.1f} mm, corners off by more than 2 mm: {dict(bad.most_common(6))}", {n: round(max(d[i] for i in range(len(d)) if owner.get(i) == n) * 1000, 1) for n in bad})
    # 2 floating pieces: a piece must cut into another one
    trees = {r: BVHTree.FromPolygons(b.v, [b.f[i] for i in fs]) for r, fs in piece.items()}
    big = max(piece, key=lambda r: len(piece[r]))
    joined, todo = {big}, [big]
    while todo:
        a = todo.pop()
        for r in piece:
            if r not in joined and trees[a].overlap(trees[r]):
                joined.add(r)
                todo.append(r)

    def inside(p, r):
        n = 0
        for q in (V((.31, .17, .93)), V((-.42, .77, .48)), V((.1, -.9, .4))):
            o, c = p, 0
            while True:
                h = trees[r].ray_cast(o, q.normalized())
                if h[0] is None:
                    break
                c, o = c + 1, h[0] + q.normalized() * 1e-5
            n += c % 2
        return n >= 2
    left = [r for r in piece if r not in joined]
    fl = [(label[piece[r][0]], tuple(round(x, 2) for x in b.v[b.f[piece[r][0]][0]])) for r in left if not any(inside(b.v[b.f[piece[r][0]][0]], q) for q in joined) and min(trees[q].find_nearest(b.v[b.f[piece[r][0]][0]])[3] for q in joined) > .004]
    print("  FLOATING", len(fl), fl[:8], "| hidden inside, touching nothing:", len(left) - len(fl))
    # 3 holes: an open edge must be sunk into another piece
    holes = Counter()
    where = {}
    for r, fs in piece.items():
        e = Counter(tuple(sorted((ids[b.f[i][k - 1]], ids[b.f[i][k]]))) for i in fs for k in range(len(b.f[i])))
        pos = {ids[k]: b.v[k] for i in fs for k in b.f[i]}
        for (x, y), n in e.items():
            if n == 1 and x != y:
                m = (pos[x] + pos[y]) / 2
                if min(trees[q].find_nearest(m)[3] for q in piece if q != r) > .004 and not any(q != r and inside(m, q) for q in piece):
                    holes[label[fs[0]]] += 1
                    where[label[fs[0]]] = tuple(round(c, 2) for c in m)
    print("  OPEN EDGES IN THE AIR", dict(holes), where)
    # 4 faces that lie on each other and can be seen
    allf = BVHTree.FromPolygons(b.v, b.f)
    P = [sum((b.v[k] for k in f), V()) / len(f) for f in b.f]
    pairs = Counter()
    spot = {}
    for i, f in enumerate(b.f):
        n = (b.v[f[1]] - b.v[f[0]]).cross(b.v[f[2]] - b.v[f[0]])
        if n.length < 1e-7:
            pairs[("no area", label[i])] += 1
            continue
        n.normalize()
        for q, m, k, dist in allf.find_nearest_range(P[i], .0012):
            if k > i and m.dot(n) > .985 and b.col[k] != b.col[i] and not {ids[x] for x in f} & {ids[x] for x in b.f[k]}:
                pairs[(label[i], label[k])] += 1
                spot[(label[i], label[k])] = tuple(round(c, 2) for c in P[i])
                break
    print("  FACES ON EACH OTHER", dict(pairs.most_common(8)), {k: spot[k] for k in list(spot)[:6]})
    # 5 faces that can be seen from their back: an engine would show a hole there
    turned = Counter()
    for i, f in enumerate(b.f):
        n = (b.v[f[1]] - b.v[f[0]]).cross(b.v[f[2]] - b.v[f[0]])
        if n.length < 6e-5:  # needle points: the test itself is not exact there
            continue
        n.normalize()
        for d in (V((1, .3, .4)), V((-1, .3, .4)), V((.3, -1, .3)), V((-.3, 1, .5)), V((.1, .2, 1)), V((.2, -.1, -1))):
            d = d.normalized()
            if n.dot(d) < -.1 and allf.ray_cast(P[i] + d * .0008, d)[0] is None:
                turned[label[i]] += 1
                break
    print("  INSIDE OUT", dict(turned))
