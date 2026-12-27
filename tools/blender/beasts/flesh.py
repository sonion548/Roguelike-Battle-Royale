"""Sculpts an animal as ONE closed skin: muscles and bones are soft shapes that melt together, then the skin is reduced to a low-poly mesh.

Everything is symmetric about X = 0 and only the left side (+X) is described. Metres, Z up, facing -Y.
F = Flesh(name); F.mass([(x, y, z, half width, half height), ...], bones, melt); F.carve(...); F.skin(tris); F.zone(tag, field) paints with a crisp edge.
"""
from collections import Counter
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "monsters"), os.path.join(HERE, "..", "characters"), os.path.join(HERE, "..")]
import bpy  # noqa: E402  must come before mathutils
import numpy as np  # noqa: E402
from mathutils import Vector as V  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
import kit  # noqa: E402
from kit import Builder, Geo  # noqa: E402

EDGES = [((0, 0, 0), (1, 0, 0)), ((0, 0, 0), (0, 1, 0)), ((0, 0, 0), (0, 0, 1))]


def curve(nodes, sub):
    """Catmull-Rom through nodes (rows of floats)."""
    if sub < 2 or len(nodes) < 3:
        return nodes
    n = np.array(nodes, float)
    p = np.vstack([2 * n[0] - n[1], n, 2 * n[-1] - n[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(sub):
            t = k / sub
            q = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            q[3:5] = np.maximum(q[3:5], np.minimum(b[3:5], c[3:5]) * .8)
            out.append(q)
    return np.array(out + [n[-1]])


class Mass:
    def __init__(self, nodes, bones, melt, sub, cut=False):
        """bones: one bone, a dict of shares, or a list with one of these per node."""
        nodes = [tuple(q) + ((q[3],) if len(q) == 4 else ()) for q in nodes]
        if len(nodes) == 1:
            x, y, z, a, b = nodes[0]
            nodes = [(x, y - 1e-4, z, a, b), (x, y + 1e-4, z, a, b)]
            if isinstance(bones, list):
                bones = bones * 2
        bones = bones if isinstance(bones, list) else [bones] * len(nodes)
        self.names = sorted({k for b in bones for k in ([b] if isinstance(b, str) else b)})
        w = [[(1.0 if b == n else 0.0) if isinstance(b, str) else b.get(n, 0.0) for n in self.names] for b in bones]
        self.rows = np.array(curve([tuple(q) + tuple(k) for q, k in zip(nodes, w)], sub), float)
        self.melt, self.cut = melt, cut

    def dist(self, P, full=False):
        """Signed distance (about) of points; full: also the bone shares there."""
        best = np.full(len(P), 1e9)
        share = np.zeros((len(P), len(self.names))) if full else None
        for a, b in zip(self.rows, self.rows[1:]):
            d = b[:3] - a[:3]
            L = float(d @ d) or 1e-12
            t = np.clip((P - a[:3]) @ d / L, 0, 1)
            o = P - a[:3] - t[:, None] * d
            rx, rz = a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t
            k = np.sqrt((o[:, 0] / rx) ** 2 + (o[:, 1] ** 2 + o[:, 2] ** 2) / rz ** 2)
            e = (k - 1) * np.minimum(rx, rz)
            m = e < best
            best = np.where(m, e, best)
            if full:
                s = a[5:] + (b[5:] - a[5:]) * t[:, None]
                share[m] = s[m]
        return (best, share) if full else best


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


class Flesh:
    def __init__(self, name, builder=None):
        self.name, self.b, self.m = name, builder or Builder(name), []
        self.v = self.f = self.tag = None

    def mass(self, nodes, bones, melt=.04, sub=4):
        self.m.append(Mass(nodes, bones, melt, sub))
        return self.m[-1]

    def carve(self, nodes, melt=.02, sub=4):
        self.m.append(Mass(nodes, "Root", melt, sub, True))

    def field(self, P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        d = np.full(len(P), 1e3)
        for m in self.m:
            e = m.dist(Q)
            d = -smin(-d, e, m.melt) if m.cut else smin(d, e, m.melt)
        return d

    def skin(self, tris=2600, cell=None, dense=None):
        """dense: fn(points) -> 0..1, how much finer a region stays (head, hands)."""
        rows = np.vstack([m.rows[:, :5] for m in self.m if not m.cut])
        r = np.maximum(rows[:, 3], rows[:, 4])[:, None]
        lo, hi = (rows[:, :3] - r).min(0), (rows[:, :3] + r).max(0)
        lo[0] = -hi[0]
        cell = cell or max(hi - lo) / 125
        lo, hi = lo - 3.5 * cell, hi + 3.5 * cell
        n = np.ceil((hi - lo) / cell).astype(int) + 1
        n[0] += n[0] % 2 == 0  # a plane of points exactly in the middle keeps both sides equal
        lo[0] = -(n[0] - 1) / 2 * cell
        ax = [lo[i] + cell * np.arange(n[i]) for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
        half = G[:, 0] >= -1e-9
        D = np.empty(len(G))
        D[half] = self.field(G[half])
        D = D.reshape(n)
        c = (n[0] - 1) // 2
        D[:c] = D[:c:-1]
        verts, faces = nets(D, lo, cell)
        verts, faces = halves(*unfold(*reduce(verts, faces, tris, dense)))
        self.v, self.f, self.tag = verts, faces, [""] * len(faces)
        self._tree()
        return self

    def _tree(self):
        self.tree = BVHTree.FromPolygons([V(p) for p in self.v], [tuple(int(i) for i in q) for q in self.f])

    def hit(self, origin, direction):
        """Where a ray from outside meets the skin: point, normal."""
        p, n, _, _ = self.tree.ray_cast(V(origin), V(direction).normalized())
        if p is None:
            p, n, _, _ = self.tree.find_nearest(V(origin))
        return p, n

    def top(self, y, x=0.0, z=9.0):
        return self.hit((x, y, z), (0, 0, -1))

    def shares(self, P, soft=None):
        """Bone shares of points on the skin."""
        P = np.asarray(P, float).reshape(-1, 3)
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        ms = [m for m in self.m if not m.cut]
        ds = [m.dist(Q, True) for m in ms]
        near = np.min([d for d, _ in ds], 0)
        names = sorted({k for m in ms for k in m.names})
        W = np.zeros((len(P), len(names)))
        for m, (d, s) in zip(ms, ds):
            k = np.exp(-(d - near) / (soft or max(.006, m.melt * .30)))
            for j, nme in enumerate(m.names):
                W[:, names.index(nme)] += k * s[:, j]
        W /= W.sum(1, keepdims=True)
        out = []
        for p, w in zip(P, W):
            left = min(1.0, max(0.0, .5 + p[0] / .05))
            d = {}
            for nme, x in zip(names, w):
                if x < .02:
                    continue
                if nme.startswith("Left"):
                    d[nme] = d.get(nme, 0) + x * left
                    o = "Right" + nme[4:]
                    d[o] = d.get(o, 0) + x * (1 - left)
                else:
                    d[nme] = d.get(nme, 0) + x
            out.append({a: x for a, x in d.items() if x > .01})
        return out

    def weight(self, p):
        return self.shares([tuple(p)])[0]

    def zone(self, tag, fn, only=None):
        """Paints where fn(points) > 0; the mesh is cut along the edge so the border is a clean line."""
        val = np.asarray(fn(self.v), float).copy()
        verts, cache = [tuple(p) for p in self.v], {}
        val = list(val)
        for q in self.f:  # corners very near the border move onto it
            for a, b in ((q[0], q[1]), (q[1], q[2]), (q[2], q[0])):
                if val[a] * val[b] < 0:
                    t = val[a] / (val[a] - val[b])
                    if t < .14:
                        val[a] = 0.0
                    elif t > .86:
                        val[b] = 0.0

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                a, b = k
                t = val[a] / (val[a] - val[b])
                verts.append(tuple(verts[a][i] + (verts[b][i] - verts[a][i]) * t for i in range(3)))
                val.append(0.0)
                cache[k] = len(verts) - 1
            return cache[k]
        F, T = [], []
        for q, t0 in zip(self.f, self.tag):
            if only is not None and t0 not in only:
                F.append(q)
                T.append(t0)
                continue
            q = [int(i) for i in q]
            sg = [0 if val[i] == 0 else 1 if val[i] > 0 else -1 for i in q]
            if max(sg) <= 0 or min(sg) >= 0:
                F.append(q)
                T.append(tag if sum(sg) > 0 else t0)
                continue
            pos, neg = [], []
            for i in range(3):
                a, b = q[i], q[(i + 1) % 3]
                if sg[i] >= 0:
                    pos.append(a)
                if sg[i] <= 0:
                    neg.append(a)
                if sg[i] * sg[(i + 1) % 3] < 0:
                    m = mid(a, b)
                    pos.append(m)
                    neg.append(m)
            for poly, t in ((pos, tag), (neg, t0)):
                for i in range(1, len(poly) - 1):
                    F.append([poly[0], poly[i], poly[i + 1]])
                    T.append(t)
        self.v, self.f, self.tag = np.array(verts), F, T
        return self

    def put(self, colors, shade=.45, angle=38, grad=("z", -.12, .10), name="body", **k):
        """Hands the finished skin to the builder."""
        names = sorted(set(self.tag))
        self.v, self.f, t = halves(self.v, self.f, [names.index(q) for q in self.tag])
        self.tag = [names[q] for q in t]
        keys = [tuple(round(float(c), 6) for c in p) for p in self.v]
        look = dict(zip(keys, self.shares(self.v)))
        g = Geo([V(p) for p in self.v], [tuple(int(i) for i in q) for q in self.f], list(self.tag))
        return self.b.add(g, colors, lambda p: look.get(tuple(round(c, 6) for c in p)) or self.weight(p), shade=shade, angle=angle, grad=grad, name=name, **k)


def nets(D, lo, cell):
    """Surface nets: one vertex per cell the surface passes, one quad per grid edge it crosses."""
    s = D < 0
    n = np.array(D.shape) - 1
    acc, cnt = np.zeros(tuple(n) + (3,)), np.zeros(tuple(n))
    base = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing="ij"), -1)
    for ax in range(3):
        o = [i for i in range(3) if i != ax]
        for u in (0, 1):
            for w in (0, 1):
                a = [slice(0, n[i]) for i in range(3)]
                a[o[0]], a[o[1]] = slice(u, n[o[0]] + u), slice(w, n[o[1]] + w)
                b = list(a)
                b[ax] = slice(1, n[ax] + 1)
                A, B = D[tuple(a)], D[tuple(b)]
                m = (A < 0) != (B < 0)
                t = np.where(m, A / np.where(m, A - B, 1), 0)
                p = np.zeros(tuple(n) + (3,))
                p[..., ax], p[..., o[0]], p[..., o[1]] = t, u, w
                acc += p * m[..., None]
                cnt += m
    act = cnt > 0
    idx = np.full(tuple(n), -1)
    idx[act] = np.arange(act.sum())
    verts = lo + cell * (base[act] + acc[act] / cnt[act][:, None])
    quads = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        a = [slice(None)] * 3
        b = [slice(None)] * 3
        a[ax], b[ax] = slice(0, -1), slice(1, None)
        cr = s[tuple(a)] != s[tuple(b)]
        I = np.argwhere(cr)
        I = I[(I[:, u] > 0) & (I[:, w] > 0) & (I[:, u] < n[u]) & (I[:, w] < n[w])]
        e, g = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
        q = np.stack([idx[tuple((I - k).T)] for k in (e + g, g, 0 * e, e)], 1)
        inside = s[tuple(I.T)]
        q[~inside] = q[~inside][:, ::-1]
        quads.append(q)
    return verts, np.vstack(quads)


def reduce(verts, quads, tris, dense=None):
    me = bpy.data.meshes.new("skin")
    me.from_pydata(verts.tolist(), [], quads.tolist())
    me.update()
    ob = bpy.data.objects.new("skin", me)
    bpy.context.scene.collection.objects.link(ob)
    sm = ob.modifiers.new("s", "SMOOTH")
    sm.factor, sm.iterations = .5, 2
    d = ob.modifiers.new("d", "DECIMATE")
    d.ratio = min(1.0, tris / (2 * len(quads)))
    d.use_collapse_triangulate = True
    d.use_symmetry, d.symmetry_axis = True, "X"
    if dense is not None:
        g = ob.vertex_groups.new(name="dense")
        for i, x in enumerate(np.clip(dense(verts), 0, 1)):
            g.add([i], float(1 - x), "REPLACE")
        d.vertex_group, d.vertex_group_factor = "dense", 1.0
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m = e.to_mesh()
    m.calc_loop_triangles()
    out = np.array([v.co[:] for v in m.vertices]), [list(t.vertices) for t in m.loop_triangles]
    e.to_mesh_clear()
    bpy.data.objects.remove(ob)
    return out


def halves(verts, tris, tags=None):
    """Keeps the left half and mirrors it, welded along the middle: left and right are the same to the last corner."""
    import bmesh
    bm = bmesh.new()
    vs = [bm.verts.new((0 if abs(p[0]) < .006 else p[0], p[1], p[2])) for p in verts]
    flaps = Counter(frozenset(map(int, t)) for t in tris)
    for n, t in enumerate(tris):
        if len({int(i) for i in t}) == 3 and flaps[frozenset(map(int, t))] == 1:  # two faces on top of each other are a flap without thickness: drop both
            bm.faces.new([vs[int(i)] for i in t]).material_index = tags[n] if tags else 0
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    for v in bm.verts:
        if abs(v.co.x) < 1e-5:
            v.co.x = 0
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.x == 0 for v in f.verts)], context="FACES")
    fins = {e.link_faces[0] for e in bm.edges if len(e.link_faces) == 1 and max(v.co.x for v in e.verts) > 0}  # a stray triangle standing on the skin beside the middle line
    bmesh.ops.delete(bm, geom=list(fins), context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    old = set(bm.faces)
    for fill in ("holes_fill", "triangle_fill"):  # what unfolding tore open is closed again
        gaps = [e for e in bm.edges if len(e.link_faces) == 1 and max(v.co.x for v in e.verts) > 0]
        if gaps and fill == "holes_fill":
            bmesh.ops.triangulate(bm, faces=bmesh.ops.holes_fill(bm, edges=gaps, sides=60)["faces"], ngon_method="EAR_CLIP")
        elif gaps:
            bmesh.ops.triangle_fill(bm, edges=gaps, use_beauty=True)
    todo = [f for f in bm.faces if f not in old]
    while todo:  # they look the same way as their neighbours and take their colour
        later = []
        for f in todo:
            near = [(q, q.link_loop_radial_next) for q in f.loops if q.link_loop_radial_next.face in old]
            if not near:
                later.append(f)
                continue
            f.material_index = near[0][1].face.material_index
            if near[0][0].vert == near[0][1].vert:
                f.normal_flip()
            old.add(f)
        if len(later) == len(todo):
            break
        todo = later
    bm.verts.index_update()
    P = [v.co.copy() for v in bm.verts]
    F = [tuple(v.index for v in f.verts) for f in bm.faces]
    M = [f.material_index for f in bm.faces]
    bm.free()
    other = {}
    for i in range(len(P)):
        if P[i].x == 0:
            other[i] = i
        else:
            other[i] = len(P)
            P.append(V((-P[i].x, P[i].y, P[i].z)))
    out = np.array([tuple(p) for p in P]), F + [tuple(other[i] for i in reversed(f)) for f in F]
    return (*out, M + M) if tags else out


def unfold(verts, tris, limit=-.05, rounds=14):
    """Decimation leaves small creases where a face lies folded over its neighbour. Takes the corner of the smallest face out and closes the hole; the shape stays."""
    import bmesh
    from collections import Counter
    twice = Counter(tuple(sorted(int(i) for i in t)) for t in tris)  # two faces on the same corners are a flap without thickness: both go
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in verts]
    for t in tris:
        if twice[tuple(sorted(int(i) for i in t))] == 1:
            bm.faces.new([vs[i] for i in t])

    def folds(x):
        return [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < x]
    for r in range(rounds):
        bm.normal_update()
        bad = folds(limit)
        if not bad:
            break
        out, seen = set(), set()
        for e in sorted(bad, key=lambda e: tuple(round(q, 4) for q in (abs(e.verts[0].co.x), e.verts[0].co.y, e.verts[0].co.z))):
            f = min(e.link_faces, key=lambda f: f.calc_area())
            c = min(f.verts, key=lambda v: sum(q.calc_area() for q in v.link_faces))
            ring = {q for g in c.link_faces for q in g.verts}
            if not ring & seen:
                out.add(c)
                seen |= ring
        bmesh.ops.dissolve_verts(bm, verts=list(out))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3], quad_method="BEAUTY", ngon_method="BEAUTY")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.normal_update()
    if folds(-.2):
        print("folds left", len(folds(-.2)), "of", len(bm.edges), flush=True)
    bm.verts.index_update()
    out = np.array([v.co[:] for v in bm.verts]), [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return out


def grow(b, bones, at, k, move=(0, 0, 0)):
    """Makes a finished part of the body bigger (head with eyes, teeth and horns) without a seam: every point moves by its share of these bones."""
    at = V(at)
    for i, (p, w) in enumerate(zip(b.v, b.w)):
        x = sum(w.get(n, 0) for n in bones)
        if x:
            b.v[i] = p + (p - at) * (k - 1) * x + V(move) * x


def even(b, near=.03):
    """Makes the right side the exact mirror image of the left: parts that were built once per side are copied over."""
    span = []
    for _, a, z in b.parts:
        k = sorted({i for f in b.f[a:z] for i in f})
        span.append((k, min((b.v[i].x for i in k), default=0), max((b.v[i].x for i in k), default=0), z - a))
    used = set()
    for n, (k, lo, hi, m) in enumerate(span):
        if lo < -.001 or hi < .01 or not k:
            continue
        for q in range(n + 1, len(span)):
            K, l2, h2, m2 = span[q]
            c, C = sum((b.v[i] for i in k), V()) / len(k), sum((b.v[i] for i in K), V()) / max(1, len(K))
            if q in used or len(K) != len(k) or m2 != m or h2 > .001 or b.parts[q][0] != b.parts[n][0] or (V((-c.x, c.y, c.z)) - C).length > near:
                continue
            used.add(q)
            to = dict(zip(k, K))
            for i, j in to.items():
                b.v[j] = V((-b.v[i].x, b.v[i].y, b.v[i].z))
                b.w[j] = {kit.swap_side(x): w for x, w in b.w[i].items()}
                b.vsh[j] = b.vsh[i]
            a, A = b.parts[n][1], b.parts[q][1]
            for f in range(m):
                b.f[A + f] = tuple(to[i] for i in reversed(b.f[a + f]))
                b.col[A + f], b.sh[A + f] = b.col[a + f], b.sh[a + f]
            break
