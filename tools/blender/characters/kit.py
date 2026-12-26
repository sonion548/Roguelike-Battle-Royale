"""Geometry kit: small parametric shapes with tags, skin weights and palette colours.

Blender space: Z up, characters face -Y, their left hand is on +X. Every generator returns a closed,
outward-facing Geo so nothing needs normal repair later.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

import palette

TAU = math.tau


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spow(x, p):
    return math.copysign(abs(x) ** p, x)


def swap_side(name):
    if name.startswith("Left"):
        return "Right" + name[4:]
    if name.startswith("Right"):
        return "Left" + name[5:]
    if name.endswith(".L") or name.endswith(".R"):
        return name[:-1] + ("R" if name[-1] == "L" else "L")
    return name


class Geo:
    def __init__(self, v=None, f=None, tag=None):
        self.v = [V(p) for p in (v or [])]
        self.f = [tuple(q) for q in (f or [])]
        self.tag = list(tag) if tag else [""] * len(self.f)

    def volume(self):
        s = 0.0
        for q in self.f:
            a = self.v[q[0]]
            for i in range(1, len(q) - 1):
                s += a.dot(self.v[q[i]].cross(self.v[q[i + 1]]))
        return s / 6

    def outward(self):
        if self.volume() < 0:
            self.f = [tuple(reversed(q)) for q in self.f]
        return self

    def map(self, fn):
        self.v = [V(fn(p)) for p in self.v]
        return self

    def xf(self, m):
        self.v = [m @ p for p in self.v]
        if m.determinant() < 0:
            self.f = [tuple(reversed(q)) for q in self.f]
        return self

    def move(self, x=0, y=0, z=0):
        return self.xf(Matrix.Translation((x, y, z)))

    def rot(self, axis, deg):
        return self.xf(Matrix.Rotation(math.radians(deg), 4, axis))

    def scale(self, x, y=None, z=None):
        y = x if y is None else y
        z = x if z is None else z
        return self.xf(Matrix.Diagonal((x, y, z, 1)))

    def copy(self):
        return Geo(self.v, self.f, self.tag)

    def __add__(self, o):
        n = len(self.v)
        return Geo(self.v + o.v, self.f + [tuple(i + n for i in q) for q in o.f], self.tag + o.tag)

    def retag(self, tag):
        self.tag = [tag] * len(self.f)
        return self

    def bounds(self):
        return (V([min(p[i] for p in self.v) for i in range(3)]),
                V([max(p[i] for p in self.v) for i in range(3)]))


def frame(origin, z, x=None):
    """Matrix whose Z axis is `z` and whose X axis is as close to `x` as possible."""
    z = V(z).normalized()
    x = V(x) if x is not None else (V((1, 0, 0)) if abs(z.x) < 0.9 else V((0, 1, 0)))
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = V(origin)
    return m


# ---------------------------------------------------------------- lofts

def stitch(rings, closed=True, cap0=True, cap1=True, dome=0.0):
    """Skin a list of equally sized rings. Caps are fans around the ring centre."""
    n = len(rings[0])
    v = [p for r in rings for p in r]
    f, tag = [], []
    for i in range(len(rings) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
            tag.append("")
    for on, r, flip in ((cap0, 0, True), (cap1, len(rings) - 1, False)):
        if not on:
            continue
        c = sum((V(p) for p in rings[r]), V()) / n
        other = rings[1 if r == 0 else r - 1]
        ax = c - sum((V(p) for p in other), V()) / n
        rad = sum((V(p) - c).length for p in rings[r]) / n
        c += ax * min(dome, rad * 0.9 / max(ax.length, 1e-6)) if dome else V()
        v.append(c)
        ci = len(v) - 1
        for j in range(n):
            k = (j + 1) % n
            q = (r * n + j, r * n + k, ci)
            f.append(tuple(reversed(q)) if flip else q)
            tag.append("cap")
    return Geo(v, f, tag).outward()


def refine(rows, sub):
    """Catmull-Rom between loft rows: `sub` extra rows per gap."""
    if sub < 1:
        return rows
    out = []
    for i in range(len(rows) - 1):
        p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
        for s in range(sub + 1):
            t = s / (sub + 1)
            out.append(tuple(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(p0, p1, p2, p3)))
    out.append(rows[-1])
    return out


def row_ring(row, n, p=2.2):
    """row = (z, half width, y front, y back[, power[, x centre]])"""
    z, w, yf, yb = row[:4]
    p = row[4] if len(row) > 4 else p
    cx = row[5] if len(row) > 5 else 0.0
    cy, d = (yf + yb) / 2, (yb - yf) / 2
    e = 2 / p
    return [V((cx + w * spow(math.sin(TAU * j / n), e), cy - d * spow(math.cos(TAU * j / n), e), z)) for j in range(n)]


def loft(rows, n=16, p=2.2, sub=0, cap0=True, cap1=True, dome=0.0):
    return stitch([row_ring(r, n, p) for r in refine(rows, sub)], cap0=cap0, cap1=cap1, dome=dome)


def shell(rows, n=16, p=2.2, sub=0, lip=0.02, depth=0.03):
    """Loft for garments: open ends curl inwards so it looks like thick cloth."""
    rows = refine(rows, sub)

    def inner(r, dz):
        r = list(r)
        r[0] += dz
        r[1] -= lip
        r[2] += lip
        r[3] -= lip
        return tuple(r)
    d = depth if rows[-1][0] > rows[0][0] else -depth
    all_rows = [inner(rows[0], d)] + rows + [inner(rows[-1], -d)]
    g = stitch([row_ring(r, n, p) for r in all_rows])
    k = len(all_rows) - 1
    g.tag = [("in" if i // n in (0, k - 1) else "") if t == "" else "in" for i, t in enumerate(g.tag)]
    return g


def section(n=8, p=2.0, phase=0.0):
    e = 2 / p
    return [(spow(math.cos(TAU * j / n + phase), e), spow(math.sin(TAU * j / n + phase), e)) for j in range(n)]


DIAMOND = [(1, 0), (0, 1), (-1, 0), (0, -1)]
SQUARE = [(1, 1), (-1, 1), (-1, -1), (1, -1)]


def curve(points, sub):
    pts = [tuple(p) for p in points]
    return [V(p) for p in refine(pts, sub)]


def sweep(path, radii, n=8, sec=None, up=(0, 0, 1), sub=0, dome=0.3, closed=False, twist=0.0):
    """Tube along `path`. radii: float or (side, up) per point. Frame starts from `up`."""
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(path)
    radii = [(r, r) if not isinstance(r, (list, tuple)) else tuple(r) for r in radii]
    if sub:
        rows = refine([tuple(p) + r for p, r in zip(path, radii)], sub)
        path = [V(r[:3]) for r in rows]
        radii = [(max(0.0005, r[3]), max(0.0005, r[4])) for r in rows]
    path = [V(p) for p in path]
    sec = sec or section(n)
    m = len(path)
    u = V(up)
    rings = []
    prev = None
    for i, p in enumerate(path):
        a = path[(i - 1) % m] if closed or i else path[0]
        b = path[(i + 1) % m] if closed or i < m - 1 else path[-1]
        t = (b - a).normalized()
        if not closed and i == m - 1 and prev is not None and t.dot(prev) < 0:
            t = -t  # a hem that folds back inside keeps the ring orientation
        prev = t
        u = u - t * u.dot(t)
        if u.length < 1e-4:
            u = t.orthogonal()
        u.normalize()
        s = t.cross(u)
        if closed:
            u = V(up) - t * V(up).dot(t)
            u.normalize()
            s = t.cross(u)
        c, q = math.cos(twist * i), math.sin(twist * i)
        rings.append([p + (s * (x * c - y * q)) * radii[i][0] + (u * (x * q + y * c)) * radii[i][1] for x, y in sec])
    if closed:
        rings.append(rings[0])
        k = len(sec)
        v = [p for r in rings[:-1] for p in r]
        f = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % m) * k + (j + 1) % k, ((i + 1) % m) * k + j)
             for i in range(m) for j in range(k)]
        return Geo(v, f).outward()
    return stitch(rings, dome=dome)


def lathe(profile, n=16, closed=False):
    """Revolve [(radius, z)] around Z. closed=True joins last to first (rings, bands)."""
    rings = [[V((r * math.cos(TAU * j / n), r * math.sin(TAU * j / n), z)) for j in range(n)] for r, z in profile]
    if closed:
        m = len(rings)
        v = [p for r in rings for p in r]
        f = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j)
             for i in range(m) for j in range(n)]
        return Geo(v, f).outward()
    return stitch(rings)


def ball(rx, ry=None, rz=None, nu=12, nv=8):
    ry = rx if ry is None else ry
    rz = rx if rz is None else rz
    rows = []
    for i in range(1, nv):
        a = math.pi * i / nv
        rows.append([V((rx * math.sin(a) * math.sin(TAU * j / nu), -ry * math.sin(a) * math.cos(TAU * j / nu),
                        -rz * math.cos(a))) for j in range(nu)])
    g = stitch(rows, cap0=False, cap1=False)
    v = g.v + [V((0, 0, -rz)), V((0, 0, rz))]
    f = list(g.f)
    b, t = len(v) - 2, len(v) - 1
    top = (nv - 2) * nu
    for j in range(nu):
        k = (j + 1) % nu
        f += [(k, j, b), (top + j, top + k, t)]
    return Geo(v, f).outward()


# ---------------------------------------------------------------- hard surface

def _from_bm(bm, tags=None):
    bm.verts.index_update()
    g = Geo([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces],
            [("edge" if tags and f in tags else "") for f in bm.faces])
    bm.free()
    return g.outward()


def bevel_all(bm, amount, seg=1):
    if amount <= 0:
        return set()
    r = bmesh.ops.bevel(bm, geom=bm.edges[:], offset=amount, segments=seg, affect="EDGES", profile=0.5,
                        clamp_overlap=True)
    return set(r["faces"])


def box(sx, sy, sz, bevel=0.01, taper=(1, 1), shear=(0, 0)):
    """Centred box, full sizes. taper scales the +Z end, shear offsets it."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = v.co.z + 0.5
        v.co = V((v.co.x * sx * lerp(1, taper[0], k) + shear[0] * k,
                  v.co.y * sy * lerp(1, taper[1], k) + shear[1] * k, v.co.z * sz))
    return _from_bm(bm, bevel_all(bm, bevel))


def hull(points, bevel=0.0):
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts[:])
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(6), verts=bm.verts[:], edges=bm.edges[:])
    return _from_bm(bm, bevel_all(bm, bevel))


def rock(seed, rx, ry, rz, n=14, bevel=0.03, jitter=0.12):
    r = random.Random(seed)
    pts = []
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.399963 + r.random() * 0.5
        q = math.sqrt(1 - z * z)
        k = 1 - r.random() * jitter
        p = V((q * math.cos(a), q * math.sin(a), z)) * k
        m = max(abs(p.x), abs(p.y), abs(p.z))  # push towards a boulder-like box
        p *= lerp(1, 1 / m, 0.35)
        pts.append((p.x * rx, p.y * ry, p.z * rz))
    return hull(pts, bevel)


def _inset(poly, d):
    n = len(poly)
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    out = []
    for i in range(n):
        p0, p1, p2 = V((*poly[i - 1], 0)), V((*poly[i], 0)), V((*poly[(i + 1) % n], 0))
        e0, e1 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n0, n1 = V((-e0.y, e0.x, 0)) * s, V((-e1.y, e1.x, 0)) * s
        b = n0 + n1
        b = b.normalized() if b.length > 1e-5 else n0
        k = max(0.45, b.dot(n0))
        out.append(tuple((p1 + b * d / k).xy))
    return out


def prism(poly, depth, bevel=0.008, front_only=False):
    """2D outline in the XZ plane extruded along Y (front is -Y). Tags: '' faces, 'edge' bevel, 'side'."""
    ins = _inset(poly, bevel)
    h = depth / 2
    n = len(poly)
    layers = [(ins, -h), (poly, -h + bevel), (poly, h - (0 if front_only else bevel))]
    if not front_only:
        layers.append((ins, h))
    v = [V((x, y, z)) for ring, y in layers for x, z in ring]
    f, tag = [], []
    for i in range(len(layers) - 1):
        for j in range(n):
            k = (j + 1) % n
            f.append((i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k))
            tag.append("side" if i == 1 else "edge")
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    for i, front in ((0, True), (len(layers) - 1, False)):
        ring = layers[i][0]
        for t in tessellate_polygon([[V((x, z, 0)) for x, z in ring]]):
            a, b, c = (V((*ring[q], 0)) for q in t)
            ccw = (b - a).cross(c - a).z > 0
            # front cap looks along -Y: x right, z up seen from the front is counter-clockwise
            q = tuple(t) if ccw == front else tuple(reversed(t))
            f.append(tuple(i * n + x for x in q))
            tag.append("" if front else "back")
    g = Geo(v, f, tag)
    if area < 0:
        for i in range(len(g.f)):
            if g.tag[i] in ("side", "edge"):
                g.f[i] = tuple(reversed(g.f[i]))
    return g.outward()


def _cells(n, bw):
    """Grid lines 0..1 whose first and last cells are only `bw` wide (thin trims on big plates)."""
    if not bw or n < 3:
        return [i / n for i in range(n + 1)]
    return [0.0] + [lerp(bw, 1 - bw, i / (n - 2)) for i in range(n - 1)] + [1.0]


def patch(fn, nu, nv, thick=0.012, border=0, bw=0.0, bv=None, out=None, away=None, back=True):
    """Thick curved plate from fn(u, v). Tags: '' field, 'trim' border cells, 'back', 'side'.
    bw/bv: relative width of the border cells. out = direction, away = point the field must face away from.
    back=False leaves the hidden side open (plates that sit flush on a body).
    border: 1 for a trim all round or any of "l r t b" (t = v 0, b = v 1)."""
    us, vs = _cells(nu, bw), _cells(nv, bw if bv is None else bv)
    P = [[V(fn(u, v)) for u in us] for v in vs]
    N = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            du = P[j][min(nu, i + 1)] - P[j][max(0, i - 1)]
            dv = P[min(nv, j + 1)][i] - P[max(0, j - 1)][i]
            c = du.cross(dv)
            row.append(c.normalized() if c.length > 1e-9 else V((0, 0, 0)))
        N.append(row)
    for j in range(nv + 1):  # borrow a neighbour normal at poles
        for i in range(nu + 1):
            if N[j][i].length == 0:
                N[j][i] = (N[max(0, j - 1)][i] + N[min(nv, j + 1)][i]).normalized()
    vote = 0.0
    if out is not None or away is not None:
        for j in range(nv + 1):
            for i in range(nu + 1):
                vote += N[j][i].dot(V(out) if out is not None else (P[j][i] - V(away)).normalized())
    flip = vote < 0
    if flip:
        N = [[-n for n in row] for row in N]
    w = nu + 1
    v = [P[j][i] for j in range(nv + 1) for i in range(w)]
    v += [P[j][i] - N[j][i] * thick for j in range(nv + 1) for i in range(w)]
    o = w * (nv + 1)
    f, tag = [], []
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i
            sides = "lrtb" if border == 1 else (border or "")
            edge = (i == 0 and "l" in sides) or (i == nu - 1 and "r" in sides) or (j == 0 and "t" in sides) or \
                   (j == nv - 1 and "b" in sides)
            f.append((a, b, c, d))
            tag.append("trim" if edge else "")
            if back:
                f.append((o + d, o + c, o + b, o + a))
                tag.append("back")
    loop = [i for i in range(w)] + [j * w + nu for j in range(1, nv + 1)] + \
           [nv * w + i for i in range(nu - 1, -1, -1)] + [j * w for j in range(nv - 1, 0, -1)]
    for i, a in enumerate(loop):
        b = loop[(i + 1) % len(loop)]
        f.append((b, a, o + a, o + b))
        tag.append("side")
    if flip:
        f = [tuple(reversed(q)) for q in f]
    return weld(Geo(v, f, tag))


def weld(g, d=1e-5):
    """Merge coincident points and drop collapsed faces (sheet poles)."""
    key, remap, v = {}, [], []
    for p in g.v:
        k = tuple(round(c / d) for c in p)
        if k not in key:
            key[k] = len(v)
            v.append(p)
        remap.append(key[k])
    f, tag, seen = [], [], set()
    for q, t in zip(g.f, g.tag):
        r = []
        for i in q:
            i = remap[i]
            if i not in r:
                r.append(i)
        s = frozenset(r)
        if len(r) > 2 and s not in seen:
            seen.add(s)
            f.append(tuple(r))
            tag.append(t)
    used = sorted({i for q in f for i in q})
    at = {i: k for k, i in enumerate(used)}
    return Geo([v[i] for i in used], [tuple(at[i] for i in q) for q in f], tag)


# ---------------------------------------------------------------- builder

class Builder:
    """Collects parts and turns them into one skinned, palette-mapped mesh."""

    def __init__(self, name):
        self.name = name
        self.v, self.w, self.f, self.col, self.sh, self.ang, self.occ, self.part = [], [], [], [], [], [], [], []
        self.vsh = []     # shade offset per vertex
        self.vao = []     # occlusion strength per vertex
        self.parts = []   # (name, face start, face end, weight fn)

    def add(self, g, color, weight, shade=0.5, grad=None, mirror=False, angle=40, ao=1.0, occlude=True, name="",
            both=True):
        """color/shade: value or {tag: value} ('' is the default). weight: bone, {bone: w} or fn(point).
        grad: (axis, low, high) shade offset across the part. mirror adds the X-mirrored copy too."""
        col = color if isinstance(color, dict) else {"": color}
        sh = shade if isinstance(shade, dict) else {"": shade}
        base_sh = sh.get("", 0.5)
        extra = {"edge": 0.2, "side": -0.05, "back": -0.15, "in": -0.3, "cap": 0.0, "trim": 0.0}
        wf = (lambda p: weight) if not callable(weight) else weight
        copies = [(g, False)] if both or not mirror else []
        if mirror:
            copies.append((Geo([V((-p.x, p.y, p.z)) for p in g.v], [tuple(reversed(q)) for q in g.f], g.tag), True))
        idx = []
        for geo, flip in copies:
            n, f0 = len(self.v), len(self.f)
            if grad:
                ax = "xyz".index(grad[0]) if isinstance(grad[0], str) else None
                val = [p[ax] if ax is not None else p.dot(V(grad[0])) for p in g.v]
                lo, hi = min(val), max(val)
                off = [lerp(grad[1], grad[2], (x - lo) / (hi - lo or 1)) for x in val]
            else:
                off = [0.0] * len(g.v)
            for p, src, o in zip(geo.v, g.v, off):
                w = wf(src)
                w = {w: 1.0} if isinstance(w, str) else {k: x for k, x in w.items() if x > 0.004}
                if flip:
                    w = {swap_side(k): x for k, x in w.items()}
                top = sorted(w.items(), key=lambda t: (-t[1], t[0]))[:4]
                s = sum(x for _, x in top)
                assert s > 0, f"unweighted vertex in {name} at {p}"
                self.v.append(p.copy())
                self.w.append({k: x / s for k, x in top})
                self.vsh.append(o)
                self.vao.append(ao)
            for q, t in zip(geo.f, geo.tag):
                self.f.append(tuple(i + n for i in q))
                self.col.append(col.get(t, col.get("", "steel")))
                self.sh.append(sh[t] if t in sh else base_sh + extra.get(t, 0.0))
                self.ang.append(angle)
                self.occ.append(occlude)
            self.parts.append((name, f0, len(self.f)))
            idx.append(len(self.parts) - 1)
        return idx[0]

    # -- projection helpers ------------------------------------------------
    def bvh(self, parts):
        polys = [self.f[i] for p in parts for i in range(self.parts[p][1], self.parts[p][2])]
        return BVHTree.FromPolygons(self.v, polys), polys

    def decal(self, parts, points, color, eps=0.003, shade=0.5, origin=(0, -1, 0), look=(0, 1, 0), right=(1, 0, 0),
              fan=None, faces=None, mirror=False, spread=None):
        """Project a flat outline onto parts. points are (right, up) offsets from `origin`.
        fan: centre point (r, u); the outline is filled as rings around it so it follows curvature."""
        tree, polys = self.bvh(parts)
        o, d, r = V(origin), V(look).normalized(), V(right).normalized()
        u = r.cross(d).normalized()
        if faces is None:
            c = fan or (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
            n = len(points)
            flat = [c]
            rings = spread or (0.55, 1.0)
            for k in rings:
                flat += [(lerp(c[0], p[0], k), lerp(c[1], p[1], k)) for p in points]
            faces = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]
            for q in range(len(rings) - 1):
                a, b = 1 + q * n, 1 + (q + 1) * n
                faces += [(a + j, b + j, b + (j + 1) % n, a + (j + 1) % n) for j in range(n)]
            points = flat
        out, ws = [], []
        for x, y in points:
            hit = tree.ray_cast(o + r * x + u * y, d, 3.0)
            if hit[0] is None:
                near = tree.find_nearest(o + r * x + u * y + d * (out[-1] - o).dot(d) if out else o + r * x + u * y)
                hit = near
            co, no, fi, _ = hit
            if no.dot(d) > 0:
                no = -no
            out.append(co + (no * 0.4 - d * 0.6).normalized() * eps)
            best = min(polys[fi], key=lambda i: (self.v[i] - co).length)
            ws.append(self.w[best])
        # orientation: face against the look direction
        fixed = []
        for q in faces:
            nrm = (out[q[1]] - out[q[0]]).cross(out[q[2]] - out[q[0]])
            fixed.append(tuple(q) if nrm.dot(d) < 0 else tuple(reversed(q)))
        g = Geo(out, fixed)
        lookup = {tuple(round(c, 6) for c in p): w for p, w in zip(g.v, ws)}
        return self.add(g, color, lambda p: lookup[tuple(round(c, 6) for c in p)], shade=shade, ao=0.0, occlude=False,
                        mirror=mirror, name="decal", angle=180)

    def strip(self, parts, line, widths, color, sub=2, **kw):
        """Ribbon decal along a 2D polyline (glowing cracks, seams, war paint)."""
        rows = refine([tuple(p) + (w,) for p, w in zip(line, widths)], sub) if sub else \
            [tuple(p) + (w,) for p, w in zip(line, widths)]
        pts, faces = [], []
        for i, (x, y, w) in enumerate(rows):
            a, b = rows[max(0, i - 1)], rows[min(len(rows) - 1, i + 1)]
            t = V((b[0] - a[0], b[1] - a[1], 0)).normalized()
            pts += [(x - t.y * w, y + t.x * w), (x + t.y * w, y - t.x * w)]
            if i:
                k = 2 * i
                faces.append((k - 2, k - 1, k + 1, k))
        return self.decal(parts, pts, color, faces=faces, **kw)

    # -- output ------------------------------------------------------------
    def occlusion(self, rays=40, dist=0.3):
        polys = [q for q, o in zip(self.f, self.occ) if o]
        tree = BVHTree.FromPolygons(self.v, polys)
        nrm = [V() for _ in self.v]
        for q in self.f:
            for a in range(1, len(q) - 1):
                c = (self.v[q[a]] - self.v[q[0]]).cross(self.v[q[a + 1]] - self.v[q[0]])
                for i in (q[0], q[a], q[a + 1]):
                    nrm[i] += c
        dirs = []
        for i in range(rays):
            z = 1 - (i + 0.5) / rays
            a = i * 2.399963
            s = math.sqrt(1 - z * z)
            dirs.append(V((s * math.cos(a), s * math.sin(a), z)))
        out = []
        for p, n, k in zip(self.v, nrm, self.vao):
            if k == 0 or n.length < 1e-12:
                out.append(0.0)
                continue
            n.normalize()
            m = frame((0, 0, 0), n).to_3x3()
            hit = tot = 0.0
            for d in dirs:
                w = d.z
                tot += w
                loc, _, _, t = tree.ray_cast(p + n * 0.004, m @ d, dist)
                if loc is not None:
                    hit += w * (1 - 0.7 * t / dist)
            out.append(min(0.8, hit / tot) * k)
        return out

    def mesh(self, material, ao=0.55, up=0.10, scale=1.0):
        occ = self.occlusion(dist=0.3 * scale)
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        uvl = bm.loops.layers.uv.new("UVMap")
        # Parts named "edge" can be recoloured in the game: vertex colour alpha 0 there, 1 everywhere else. The colour itself
        # stays white, so a shader that multiplies by it changes nothing.
        edge = {i for n, a, b in self.parts if n == "edge" for i in range(a, b)}
        mask = bm.loops.layers.color.new("Mask") if edge else None
        vid = bm.verts.layers.int.new("vid")  # deleting dead faces renumbers vertices, weights need the original index
        for v in bm.verts:
            v[vid] = v.index
        for f in bm.faces:
            i = f.index
            glow = palette.is_glow(self.col[i])
            bonus = 0.0 if glow else f.normal.z * up
            f.smooth = self.ang[i] > 0
            for lp in f.loops:
                vi = lp.vert.index
                if mask:
                    lp[mask] = (1, 1, 1, 0 if i in edge else 1)
                s = self.sh[i] + self.vsh[vi] + bonus - (0 if glow else occ[vi] * ao)
                c = lp.vert.co
                lp[uvl].uv = palette.uv(self.col[i], s, math.sin(c.x * 41 + c.y * 23 + c.z * 31))
        for e in bm.edges:
            if len(e.link_faces) == 2:
                a, b = e.link_faces
                lim = min(self.ang[a.index], self.ang[b.index])
                e.smooth = e.calc_face_angle(0) <= math.radians(lim)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3], quad_method="SHORT_EDGE",
                              ngon_method="BEAUTY")
        dead = [f for f in bm.faces if f.calc_area() < 1e-10]
        if dead:
            bmesh.ops.delete(bm, geom=dead, context="FACES")
        order = [v[vid] for v in bm.verts]
        bm.verts.layers.int.remove(vid)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(material)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        groups = {}
        for i, src in enumerate(order):
            for bone, x in self.w[src].items():
                if bone not in groups:
                    groups[bone] = ob.vertex_groups.new(name=bone)
                g = groups[bone]
                g.add([i], x, "REPLACE")
        return ob

    def report(self):
        t = {}
        for name, a, b in self.parts:
            t[name] = t.get(name, 0) + sum(len(self.f[i]) - 2 for i in range(a, b))
        return t
