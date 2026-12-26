"""Skeletons, pose solving (FK + two-bone IK + cloth chain) and clip baking.

Poses are written in character space: X = the character's left, -Y = forward, Z = up.
Rotations are (pitch, yaw, roll) in degrees: +pitch leans forward, +yaw turns left, +roll leans left,
applied relative to the T-pose, so (0, 0, 0) everywhere is the rest pose.
"""
import math

import bpy
from bpy_extras import anim_utils
from mathutils import Matrix, Quaternion, Vector as V

FPS = 30
I3 = Matrix.Identity(3)


def euler(p):
    x, z, y = (math.radians(a) for a in p)
    return Matrix.Rotation(z, 3, "Z") @ Matrix.Rotation(x, 3, "X") @ Matrix.Rotation(y, 3, "Y")


def basis(a, pole):
    """Orthonormal frame with first axis a, second as close as possible to pole."""
    a = V(a).normalized()
    p = V(pole) - a * V(pole).dot(a)
    if p.length < 1e-5:
        p = a.orthogonal()
    p.normalize()
    return Matrix((a, p, a.cross(p))).transposed()


def weapon_frame(u, f):
    """Weapon space -> character space: +Z runs up the haft (u), -Y is the striking side (f)."""
    u = V(u).normalized()
    f = V(f) - u * V(f).dot(u)
    if f.length < 1e-4:
        f = u.orthogonal()
    f.normalize()
    return Matrix(((-f).cross(u), -f, u)).transposed()


# ------------------------------------------------------------------ keyframe tracks

class Track:
    """Piecewise cubic through keys; flat at extremes so nothing overshoots unless it is keyed."""

    def __init__(self, keys, loop, dur):
        self.keys, self.loop, self.dur = keys, loop, dur
        if loop:
            ks = [k for k in keys if k[0] < dur - 1e-6]
            self.pts = [(t - dur, v) for t, v in ks] + ks + [(t + dur, v) for t, v in ks]
        else:
            self.pts = keys
        n = len(self.pts)
        self.m = []
        for i in range(n):
            a, b, c = self.pts[max(0, i - 1)], self.pts[i], self.pts[min(n - 1, i + 1)]
            m = []
            for x0, x1, x2 in zip(a[1], b[1], c[1]):
                if i == 0 or i == n - 1 or (x1 - x0) * (x2 - x1) <= 0:
                    m.append(0.0)
                else:
                    s0, s1 = (x1 - x0) / (b[0] - a[0]), (x2 - x1) / (c[0] - b[0])
                    m.append(2 * s0 * s1 / (s0 + s1))
            self.m.append(m)

    def __call__(self, t):
        p = self.pts
        if self.loop:
            t %= self.dur
        if t <= p[0][0]:
            return p[0][1]
        for i in range(len(p) - 1):
            if t <= p[i + 1][0]:
                h = p[i + 1][0] - p[i][0]
                s = (t - p[i][0]) / h
                a, b = 2 * s ** 3 - 3 * s * s + 1, s ** 3 - 2 * s * s + s
                c, d = -2 * s ** 3 + 3 * s * s, s ** 3 - s * s
                return tuple(a * x + b * h * mx + c * y + d * h * my
                             for x, mx, y, my in zip(p[i][1], self.m[i], p[i + 1][1], self.m[i + 1]))
        return p[-1][1]


def tup(v):
    return tuple(float(x) for x in v) if isinstance(v, (tuple, list, V)) else (float(v),)


class Clip:
    """keys: [(time, {channel: value})] and/or fn(t, pose) that edits the sampled pose."""

    def __init__(self, name, dur, keys=(), loop=False, fn=None, lag=None, wind=(0, 0, 0), base=None):
        self.name, self.dur, self.loop, self.fn = name, dur, loop, fn
        self.lag, self.wind = lag or {}, V(wind)
        chan = {}
        for t, pose in keys:
            for k, v in pose.items():
                chan.setdefault(k, []).append((t, tup(v)))
        for k, v in (base or {}).items():
            if k not in chan:
                chan[k] = [(0.0, tup(v))]
        self.tracks = {k: Track(sorted(v), loop, dur) for k, v in chan.items()}
        self.frames = round(dur * FPS)

    def settle(self, extra=0.45):
        """Return to the first pose at the end, so the clip can be looped or hand over to Idle without a jump."""
        self.dur = round((self.dur + extra) * FPS) / FPS
        self.tracks = {k: Track(tr.keys + [(self.dur - self.lag.get(k, 0.0), tr(0.0))], self.loop, self.dur) for k, tr in self.tracks.items()}
        self.frames = round(self.dur * FPS)
        return self

    def sample(self, t):
        p = {}
        for k, tr in self.tracks.items():
            u = t - self.lag.get(k, 0.0)
            p[k] = tr(u if self.loop else max(0.0, u))
        if self.fn:
            self.fn(t, p)
        return p


# ------------------------------------------------------------------ skeleton

class Skeleton:
    """bones: ordered {name: (head, tail, parent)}. iks: {end bone: (upper, lower, rest pole)}."""

    def __init__(self, bones, iks=None, cloth=None):
        self.bones = {k: (V(h), V(t), p) for k, (h, t, p) in bones.items()}
        self.iks = iks or {}
        self.cloth = cloth  # dict(chain=[...], anchor=bone, stiff=, grav=, damp=)
        self.rest = {}
        self.flat = {}  # {bone: parent used in the exported rig}, keeps bones out of squashed parents (no shear)
        self.upright = ()  # squashed bones rest straight up, so their scale axes match the character's
        self.scale = 1.0  # models may be authored at human size and exported larger

    def build(self, name):
        arm = bpy.data.armatures.new(name + "Rig")
        ob = bpy.data.objects.new(name + "Rig", arm)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for k, (h, t, p) in self.bones.items():
            b = arm.edit_bones.new(k)
            if k in self.upright:
                t = h + V((0, 0, (t - h).length))
            b.head, b.tail, b.roll = h * self.scale, t * self.scale, 0.0
            p = self.flat.get(k, p)
            if p:
                b.parent = arm.edit_bones[p]
        bpy.ops.object.mode_set(mode="OBJECT")
        for b in arm.bones:
            self.rest[b.name] = b.matrix_local.copy()
        self.ob = ob
        return ob

    # pose channels: "Bone" (pitch, yaw, roll), "Bone@" offset, "Bone*" scale,
    # "Bone>" IK target (absolute position), "Bone>r" its rotation, "Bone>p" pole direction
    def solve(self, pose, over=None):
        """Return {bone: (rotation delta 3x3, head position, scale)} in character space."""
        out = {}
        over = over or {}
        ik_of = {}
        for end, (up, lo, pole) in self.iks.items():
            if end + ">" in pose:
                ik_of[up] = ik_of[lo] = ik_of[end] = end
        for k, (h, t, p) in self.bones.items():
            if k in over:
                out[k] = over[k](out, pose)
                continue
            if p:
                pr, ph, ps = out[p]
                pos = ph + pr @ (V([a * b for a, b in zip(h - self.bones[p][0], ps)]))
            else:
                pr, pos, ps = I3, h.copy(), V((1, 1, 1))
            if k in ik_of:
                end = ik_of[k]
                up, lo, pole = self.iks[end]
                if k == up:
                    a, b, c = (self.bones[x][0] for x in (up, lo, end))
                    tgt = V(pose[end + ">"])
                    l1, l2 = (b - a).length, (c - b).length
                    d = tgt - pos
                    dist = min(max(d.length, abs(l1 - l2) + 0.02), (l1 + l2) * 0.9985)
                    dn = d.normalized()
                    pl = V(pose.get(end + ">p", pole))
                    side = basis(dn, pl).col[1]
                    ca = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
                    ca = min(1, max(-1, ca))
                    knee = pos + dn * (l1 * ca) + side * (l1 * math.sqrt(1 - ca * ca))
                    foot = pos + dn * dist
                    r1 = basis(knee - pos, side) @ basis(b - a, pole).transposed()
                    r2 = basis(foot - knee, side) @ basis(c - b, pole).transposed()
                    out["_" + end] = (r1, r2, knee, foot)
                    out[k] = (r1, pos, V((1, 1, 1)))
                elif k == lo:
                    _, r2, knee, _ = out["_" + end]
                    tw = pose.get(end + ">t")
                    if tw is not None:  # share part of the hand twist with the forearm
                        er = pose[end + ">m"] if end + ">m" in pose else euler(pose.get(end + ">r", (0, 0, 0)))
                        axis = (self.bones[end][0] - self.bones[lo][0]).normalized()
                        q = (r2.transposed() @ er).to_quaternion()
                        ang = 2 * math.atan2(V((q.x, q.y, q.z)).dot(axis), q.w)
                        ang = (ang + math.pi) % math.tau - math.pi
                        r2 = r2 @ Matrix.Rotation(ang * tw[0], 3, axis)
                    out[k] = (r2, knee, V((1, 1, 1)))
                else:
                    foot = out["_" + end][3]
                    er = pose[end + ">m"] if end + ">m" in pose else euler(pose.get(end + ">r", (0, 0, 0)))
                    out[k] = (er, foot, V((1, 1, 1)))
                continue
            r = pr @ euler(pose[k]) if k in pose else pr
            if k + "@" in pose:
                pos = pos + pr @ V(pose[k + "@"])
            s = pose.get(k + "*", (1, 1, 1))
            if len(s) == 1:
                s = s * 3
            out[k] = (r.copy(), pos, V(s))
        return out

    def matrices(self, solved):
        m = {}
        for k in self.bones:
            r, pos, s = solved[k]
            # scale is expressed on character axes; map it onto the bone axes
            rest = self.rest[k].to_3x3()
            m[k] = (Matrix.Translation(pos * self.scale) @ (r @ Matrix.Diagonal(s) @ rest).to_4x4())
        return m


# ------------------------------------------------------------------ cloth

def simulate(skel, solved_frames, clip, substeps=4):
    """Damped chain for capes, scarves and hair. Rewrites the cloth bones in every solved frame."""
    c = skel.cloth
    if not c:
        return
    chain, anchor = c["chain"], c["anchor"]
    rest = [skel.bones[b][0] for b in chain] + [skel.bones[chain[-1]][1]]
    lens = [(rest[i + 1] - rest[i]).length for i in range(len(chain))]
    dirs = [(rest[i + 1] - rest[i]).normalized() for i in range(len(chain))]
    a0 = skel.bones[anchor][0]
    n = len(solved_frames)
    loose = getattr(clip, "loose", 1.0)  # below 1 the cloth answers later and swings further
    stiff, grav, damp = c.get("stiff", 60) * loose, c.get("grav", 9), c.get("damp", 7) * loose
    ground = c.get("fall", c.get("ground", 0.03)) if clip.name == "Death" else c.get("ground", 0.03)
    dt = 1 / FPS / substeps

    def anch(fr):
        r, p, _ = fr[anchor]
        return r, p + r @ (rest[0] - a0)

    r, p = anch(solved_frames[0])
    pts = [p + r @ (q - rest[0]) for q in rest]
    vel = [V() for _ in pts]
    order = [(0, 0)] * 40
    order += ([(i, (i + 1) % (n - 1)) for i in range(n - 1)] * 5 if clip.loop else []) + \
             [(i, min(n - 1, i + 1)) for i in range(n)]
    record_from = len(order) - n
    result = {}
    for step, (i, j) in enumerate(order):
        r0, p0 = anch(solved_frames[i])
        r1, p1 = anch(solved_frames[j])
        if step >= record_from:
            result[i] = [q.copy() for q in pts]
            result[i][0] = p0.copy()
        wind = clip.wind if clip.loop or step >= record_from else V()  # one-shot clips start from cloth at rest
        for s in range(substeps):
            f = (s + 1) / substeps
            q = r0.to_quaternion().slerp(r1.to_quaternion(), f).to_matrix()
            pts[0] = p0.lerp(p1, f)
            tm = (step * substeps + s) * dt
            prev = q
            for b in range(len(chain)):
                want = pts[b] + (prev @ dirs[b]) * lens[b]
                flutter = 0.18 * wind.length * V((math.sin(tm * 11 + b * 1.7), 0, math.sin(tm * 14 + b * 2.1)))
                if clip.loop:  # flutter must repeat with the clip
                    w = math.tau / clip.dur
                    k1 = max(1, round(9 / w))
                    flutter = 0.18 * clip.wind.length * V((math.sin(tm * w * k1 + b * 1.7) * 0.6, 0,
                                                           math.sin(tm * w * k1 + b * 2.1)))
                acc = (want - pts[b + 1]) * stiff * (1 - 0.18 * b) + V((0, 0, -grav)) + wind + flutter \
                    - vel[b + 1] * damp
                vel[b + 1] += acc * dt
                new = pts[b + 1] + vel[b + 1] * dt
                d = (new - pts[b]).normalized()
                if c.get("back"):  # keep capes from cutting through the back
                    loc = q.transposed() @ d
                    lim = c["back"]
                    if loc.y < lim:
                        loc.y = lim
                        d = (q @ loc).normalized()
                top = c.get("top", 0.0) + max(0.0, clip.wind.z) * 0.04 + b * 0.08
                if d.z > top:  # heavy cloth never flips over the shoulders
                    d.z = top
                    d.normalize()
                np_ = pts[b] + d * lens[b]
                if np_.z < ground:
                    np_.z = ground
                    np_ = pts[b] + (np_ - pts[b]).normalized() * lens[b]
                vel[b + 1] = (np_ - pts[b + 1]) / dt
                if vel[b + 1].length > 4.5:
                    vel[b + 1] = vel[b + 1].normalized() * 4.5
                pts[b + 1] = np_
                prev = (prev @ dirs[b]).rotation_difference(d).to_matrix() @ prev
    flat = getattr(clip, "flat", None)
    if flat:  # the body lies on its cape: from flat[0] to flat[1] the cloth comes to rest on the ground under it
        t0, t1 = flat
        for i, fr in enumerate(solved_frames):
            w = min(1.0, max(0.0, (i / FPS - t0) / (t1 - t0)))
            w = w * w * (3 - 2 * w)
            if w <= 0:
                continue
            q, _ = anch(fr)
            ps = result[i]
            down = q @ V((0, 0, -1))
            down = V((down.x, down.y, 0)).normalized()
            there = ps[0].copy()
            old = [v.copy() for v in ps]
            for b in range(len(chain)):
                z = max(ground * 0.4, there.z - 0.5 * lens[b])
                drop = there.z - z
                there = there + down * math.sqrt(max(0.0, lens[b] ** 2 - drop ** 2)) + V((0, 0, -drop))
                ps[b + 1] = ps[b] + (old[b + 1] - old[b]).lerp(there - ps[b] if w >= 1 else (there - old[b]), w).normalized() * lens[b]
    if clip.loop:  # close any residual drift
        tail = 6
        end = [q - e for q, e in zip(result[0], result[n - 1])]
        for k in range(tail):
            f = n - 1 - k
            w = (1 - k / tail) ** 2
            result[f] = [q + e * w for q, e in zip(result[f], end)]
    else:
        (r0, p0), (r1, p1) = anch(solved_frames[0]), anch(solved_frames[-1])
        if (p1 - p0).length < 0.02 and r0.to_quaternion().rotation_difference(r1.to_quaternion()).angle < 0.06:
            # the clip returns to its first pose: bring the cloth back as well, or it would jump when Idle takes over
            home = [r0.transposed() @ (q - p0) for q in result[0]]
            for i, fr in enumerate(solved_frames):
                u = max(0.0, (i / (n - 1) - 0.45) / 0.55)
                w = u * u * (3 - 2 * u)
                r, p = anch(fr)
                result[i] = [a.lerp(p + r @ h, w) for a, h in zip(result[i], home)]
    for i, fr in enumerate(solved_frames):
        q, _ = anch(fr)
        ps = result[i]
        prev = q
        for b, bone in enumerate(chain):
            d = (ps[b + 1] - ps[b]).normalized()
            prev = (prev @ dirs[b]).rotation_difference(d).to_matrix() @ prev
            fr[bone] = (prev, ps[b], V((1, 1, 1)))
            nxt = ps[b] + d * lens[b]
            ps[b + 1] = nxt


# ------------------------------------------------------------------ baking

def bake(skel, clips, keep_loc=()):
    """Create one action per clip. Returns {name: action}."""
    ob = skel.ob
    for pb in ob.pose.bones:
        pb.rotation_mode = "QUATERNION"
    ob.animation_data_create()
    actions = {}
    parent = {k: skel.flat.get(k, v[2]) for k, v in skel.bones.items()}
    baked, moves, scales = [], set(keep_loc), set()
    for clip in clips:
        n = clip.frames + 1
        frames = [skel.solve(clip.sample(i / FPS if i < n - 1 or not clip.loop else clip.dur)) for i in range(n)]
        for fn in getattr(skel, "post", []):
            for i, fr in enumerate(frames):
                fn(clip, i / FPS, fr)
        simulate(skel, frames, clip)
        rows = {k: [] for k in skel.bones}
        last = {}
        for fr in frames:
            m = skel.matrices(fr)
            for k in skel.bones:
                p = parent[k]
                base = m[p] @ (skel.rest[p].inverted() @ skel.rest[k]) if p else skel.rest[k]
                loc, q, s = (base.inverted() @ m[k]).decompose()
                if k in last and last[k].dot(q) < 0:
                    q = -q
                last[k] = q.copy()
                rows[k].append((loc, q, s))
            moves |= {k for k in rows if rows[k][-1][0].length > 1e-4}
            scales |= {k for k in rows if max(abs(c - 1) for c in rows[k][-1][2]) > 1e-4}
        baked.append((clip, n, rows))
    # a channel used by one clip is keyed in all of them, or it would leak from clip to clip
    for clip, n, rows in baked:
        act = bpy.data.actions.new(clip.name)
        act.use_fake_user = True
        slot = act.slots.new(id_type="OBJECT", name=ob.name)
        bag = anim_utils.action_ensure_channelbag_for_slot(act, slot)
        for k in skel.bones:
            path = f'pose.bones["{k}"].'
            r = rows[k]
            use_loc, use_s = k in moves, k in scales
            sets = [("rotation_quaternion", 4, 1)] + ([("location", 3, 0)] if use_loc else []) + \
                ([("scale", 3, 2)] if use_s else [])
            for prop, dim, src in sets:
                for a in range(dim):
                    fc = bag.fcurves.new(path + prop, index=a, group_name=k)
                    fc.keyframe_points.add(n)
                    co = []
                    for i in range(n):
                        co += [float(i), r[i][src][a]]
                    fc.keyframe_points.foreach_set("co", co)
                    fc.keyframe_points.foreach_set("interpolation", [1] * n)  # linear, one key per frame
                    fc.update()
        act.use_frame_range = True
        act.frame_start, act.frame_end = 0, n - 1
        act.use_cyclic = clip.loop
        actions[clip.name] = act
    return actions


def play(ob, act, frame):
    if ob.animation_data.action != act:
        for pb in ob.pose.bones:
            pb.matrix_basis.identity()
    ob.animation_data.action = act
    ob.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(frame), subframe=frame - int(frame))
