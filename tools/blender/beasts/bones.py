"""bones.py: skeleton, poses and walk of the winged four-legged beasts.
   bones.py outdir beast [save=file.blend] [shots=1] builds model + skeleton, bakes the clips and measures how the skin behaves in each.

Every pose is worked out in the space of the animal (x left, -y forward, z up): a bone keeps the turn of its parent, may be turned further, or is aimed
in a direction. Legs are solved from where the paw stands. Clips: Open (wings spread, mouth shut), Roar (mouth open), Folded, WalkFolded, IdleFolded."""
import math
import os
import sys

import flesh  # noqa: F401  (paths)
import bpy
from mathutils import Matrix, Quaternion as Q, Vector as V

S, C, TAU = math.sin, math.cos, math.tau
FPS = 30


def turn(axis, deg):
    return Q(dict(x=(1, 0, 0), y=(0, 1, 0), z=(0, 0, 1))[axis], math.radians(deg))


def layout(b):
    """name: (parent, start, end) in the rest pose; the model must have joints["wing"] from bat_wing()."""
    from hero import HINGE
    grown = lambda p: V((0, -.62, 1.22)) + (V(p) - V((0, -.62, 1.22))) * 1.20 * 1.12  # noqa: E731  the head was enlarged by this
    s0, el, wr, tips = b.joints["wing"]
    j = grown(HINGE)
    d = {
        "Root": (None, (0, .15, 0), (0, .15, .20)),
        "Hips": ("Root", (0, .50, .66), (0, .26, .70)),
        "Spine": ("Hips", (0, .26, .70), (0, .02, .72)),
        "Chest": ("Spine", (0, .02, .72), (0, -.32, .84)),
        "Neck": ("Chest", (0, -.36, .88), (0, -.53, 1.05)),
        "Neck2": ("Neck", (0, -.53, 1.05), (0, -.62, 1.20)),
        "Head": ("Neck2", (0, -.62, 1.22), (0, -1.15, 1.26)),
        "Jaw": ("Head", tuple(j), (0, -1.15, 1.10)),
        "Tail1": ("Hips", (0, .62, .55), (0, .95, .455)),
        "Tail2": ("Tail1", (0, .95, .455), (0, 1.34, .65)),
        "LeftUpperArm": ("Chest", (.170, -.265, .800), (.270, -.060, .500)),
        "LeftLowerArm": ("LeftUpperArm", (.270, -.060, .500), (.268, -.174, .180)),
        "LeftHand": ("LeftLowerArm", (.268, -.174, .180), (.272, -.360, .050)),
        "LeftUpperLeg": ("Hips", (.150, .420, .670), (.222, .246, .410)),
        "LeftLowerLeg": ("LeftUpperLeg", (.222, .246, .410), (.226, .510, .225)),
        "LeftFoot": ("LeftLowerLeg", (.226, .510, .225), (.232, .360, .050)),
        "LeftWing1": ("Chest", tuple(s0), tuple(el)),
        "LeftWing2": ("LeftWing1", tuple(el), tuple(wr)),
    }
    for c, t in zip("abcd", tips):
        d["LeftWing3" + c] = ("LeftWing2", tuple(wr), tuple(t))
    out = {}
    for n, (p, a, z) in d.items():
        out[n] = (p, V(a), V(z))
    for n, (p, a, z) in d.items():
        if n.startswith("Left"):
            out["Right" + n[4:]] = ("Right" + p[4:] if p.startswith("Left") else p, V((-a[0], a[1], a[2])), V((-z[0], z[1], z[2])))
    return out


def soften(b, rounds=5):
    """The skin of trunk and legs follows its bones softly: every corner takes on part of its neighbours' shares, so nothing tears open at a hip or folds hard."""
    key, near = {}, {}
    faces = [f for n, a, z in b.parts if n == "body" for f in b.f[a:z]]
    at = lambda i: tuple(round(c, 4) for c in b.v[i])  # noqa: E731
    for f in faces:
        for i in f:
            key.setdefault(at(i), []).append(i)
        for i in f:
            near.setdefault(at(i), set()).update(at(j) for j in f if j != i)
    w = {k: dict(b.w[ids[0]]) for k, ids in key.items()}
    hard = {k for k, x in w.items() if x.get("Jaw", 0) + x.get("Head", 0) > .3}  # the skull stays as it is
    for _ in range(rounds):
        new = {}
        for k, x in w.items():
            if k in hard:
                new[k] = x
                continue
            m = {}
            for q in near[k]:
                for n, y in w[q].items():
                    m[n] = m.get(n, 0) + y / len(near[k])
            y = {n: .5 * x.get(n, 0) + .5 * m.get(n, 0) for n in set(x) | set(m)}
            top = sorted(y.items(), key=lambda t: (-t[1], t[0]))[:4]
            new[k] = {n: v / sum(v for _, v in top) for n, v in top}
        w = new
    for k, ids in key.items():
        for i in ids:
            b.w[i] = w[k]


def build(b, mat):
    soften(b)
    ob = b.mesh(mat, ao=.45, up=.12)
    lay = layout(b)
    arm = bpy.data.objects.new(b.name.capitalize() + "Rig", bpy.data.armatures.new(b.name.capitalize() + "Rig"))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for n, (p, a, z) in lay.items():
        e = arm.data.edit_bones.new(n)
        e.head, e.tail = a, z
        e.roll = 0
        if p:
            e.parent = arm.data.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.data.bones["Root"].use_deform = False
    lost = {g.name for g in ob.vertex_groups} - set(lay)
    assert not lost, f"weights without a bone: {lost}"
    ob.parent = arm
    m = ob.modifiers.new("Armature", "ARMATURE")
    m.object = arm
    for x in arm.pose.bones:
        x.rotation_mode = "QUATERNION"
    return ob, arm, lay


# ---------------------------------------------------------------- poses

FOLD = {  # where the left wing's bones point when it lies along the back
    "Wing1": (.36, .86, .26), "Wing2": (.10, -.93, .36),
    "Wing3a": (.03, .985, -.10), "Wing3b": (.05, .965, -.22), "Wing3c": (.06, .93, -.34), "Wing3d": (.06, .885, -.46)}


def solve(lay, move=None, more=None, aim=None, paws=None):
    """World matrix per bone (relative to rest). move = shift of the hips; more = {bone: turn}; aim = {left bone without side: direction in the chest's space, both sides};
    paws = {bone of the foot: (shift from its rest place, pitch)}"""
    more, aim, paws = more or {}, aim or {}, paws or {}
    M = {None: Matrix.Identity(4)}
    around = lambda q, a, at: Matrix.Translation(at) @ q.to_matrix().to_4x4() @ Matrix.Translation(-a)  # noqa: E731
    todo = dict(lay)
    for n, (p, a, z) in todo.items():
        q = M[p].to_quaternion()
        at = M[p] @ a
        if n == "Hips" and move:
            at = at + V(move)
        if n in more:
            q = more[n] @ q
        side = 1 if n.startswith("Left") else -1
        k = n[4 if side > 0 else 5:] if n[:4] in ("Left", "Righ") else None
        if k in aim:
            d = V(aim[k]).normalized()
            d.x *= side
            d = M["Chest"].to_quaternion() @ d
            q = (q @ (z - a)).rotation_difference(d) @ q
        M[n] = around(q, a, at)
        if n in paws:  # the leg above it is solved now, from the place of the paw
            shift, pitch = paws[n]
            low, top = p, lay[p][0]
            A, B, E = lay[top][1], lay[low][1], a
            hip = M[lay[top][0]] @ A
            foot = turn("x", pitch)
            tip = V((a.x, a.y - (.40 if "Hand" in n else .33), .01))  # it rolls over its toes; they never go below where they stand
            goal = tip + V(shift) + foot @ (a - tip)
            l1, l2 = (B - A).length, (E - B).length
            w = goal - hip
            r = min(w.length, (l1 + l2) * .998)
            w.normalize()
            rest = (E - A).normalized()
            turned = rest.rotation_difference(w)
            bend = turned @ (B - A)
            bend = (bend - w * bend.dot(w)).normalized()
            x = (l1 * l1 - l2 * l2 + r * r) / (2 * r)
            knee = hip + w * x + bend * math.sqrt(max(0, l1 * l1 - x * x))
            q1 = (turned @ (B - A)).rotation_difference(knee - hip) @ turned
            end = hip + w * r
            q2 = (q1 @ (E - B)).rotation_difference(end - knee) @ q1
            M[top], M[low] = around(q1, A, hip), around(q2, B, knee)
            M[n] = around(foot, a, end)
    return M


def key(arm, lay, M, frame, last):
    for n, (p, a, z) in lay.items():
        pb = arm.pose.bones[n]
        rest = arm.data.bones[n].matrix_local
        up = arm.data.bones[p].matrix_local if p else Matrix.Identity(4)
        base = (M[p] @ up) @ (up.inverted() @ rest)
        m = base.inverted() @ (M[n] @ rest)
        q = m.to_quaternion()
        if n in last and last[n].dot(q) < 0:
            q.negate()
        last[n] = q
        pb.rotation_quaternion, pb.location = q, m.to_translation()
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if n in ("Root", "Hips"):
            pb.keyframe_insert("location", frame=frame)


FEET = ("LeftHand", "RightHand", "LeftFoot", "RightFoot")


def still(t=0, wings=None, jaw=0, head=0):
    more = {"Jaw": turn("x", jaw), "Head": turn("x", -head)}
    return dict(more=more, aim=wings, paws={n: ((0, 0, 0), 0) for n in FEET})


def idle(t):
    b = S(TAU * t)
    fold = {k: V(d) + V((.03 * b if k == "Wing1" else 0, 0, .02 * b)) for k, d in FOLD.items()}
    return dict(move=(0, 0, -.006 + .006 * b), aim=fold, paws={n: ((0, 0, 0), 0) for n in FEET},
                more={"Chest": turn("x", -.8 * b), "Neck": turn("x", 1.2 * S(TAU * t - .6)), "Head": turn("z", 5 * S(TAU * t / 1 - .9)), "Tail1": turn("z", 6 * S(TAU * t)), "Tail2": turn("z", 9 * S(TAU * t - .9))})


STRIDE, DUTY = .27, .64  # metres one paw travels on the ground, share of the time it stands


def walk(t):
    """A calm four-beat walk on the spot: left hind, left fore, right hind, right fore."""
    paws = {}
    for n, ph in (("LeftFoot", 0), ("LeftHand", .25), ("RightFoot", .5), ("RightHand", .75)):
        u = (t + ph) % 1
        if u < DUTY:
            y, z, pitch = -STRIDE / 2 + STRIDE * u / DUTY, 0, 0
            late = max(0, (u / DUTY - .80) / .20)
            pitch = 16 * late * late
        else:
            v = (u - DUTY) / (1 - DUTY)
            e = v * v * (3 - 2 * v)
            y, z = STRIDE / 2 - STRIDE * e, (.085 if "Hand" in n else .075) * S(math.pi * v) ** 1.2
            pitch = 16 * (1 - v) + 16 * S(math.pi * v)
        paws[n] = ((0, y, z), pitch)
    a = TAU * t
    fold = {k: V(d) + V((0, 0, .025 * S(2 * a + .5))) for k, d in FOLD.items()}
    return dict(move=(0, 0, -.022 + .010 * S(2 * a + .6)), aim=fold, paws=paws, more={
        "Hips": turn("y", 2.2 * S(a)) @ turn("z", 2.0 * S(a + .4)), "Chest": turn("y", -2.5 * S(a + .5)) @ turn("z", -2.5 * S(a)),
        "Neck": turn("x", 1.6 * S(2 * a)), "Head": turn("x", -1.8 * S(2 * a - .4)) @ turn("z", 1.6 * S(a)),
        "Tail1": turn("z", 7 * S(a - .6)) @ turn("x", 2 * S(2 * a)), "Tail2": turn("z", 10 * S(a - 1.5))})


def look(deg):
    return dict(aim=FOLD, paws={n: ((0, 0, 0), 0) for n in FEET}, more={"Neck": turn("z", deg * .28), "Neck2": turn("z", deg * .30), "Head": turn("z", deg * .42)})


def sit(t=0):
    """Rump on the ground, chest up, front legs straight, hind legs folded beside the belly, tail along the ground."""
    b = S(TAU * t)
    hind = {n: ((.045 if n[0] == "L" else -.045, -.17, 0), 0) for n in ("LeftFoot", "RightFoot")}
    fore = {n: ((0, .02, 0), 0) for n in ("LeftHand", "RightHand")}
    return dict(move=(0, -.12, -.337), aim=FOLD, paws={**hind, **fore}, more={
        "Hips": turn("x", -36), "Spine": turn("x", 3), "Chest": turn("x", 6 - .8 * b), "Neck": turn("x", 8), "Neck2": turn("x", 8), "Head": turn("x", 9 + b),
        "Tail1": turn("x", 46) @ turn("z", 10 + 6 * b), "Tail2": turn("x", -12) @ turn("z", 14 + 9 * b)})


CLIPS = dict(LookLeft=(1, lambda t: look(48)), LookRight=(1, lambda t: look(-48)), Sit=(72, sit),
             Open=(1, lambda t: dict(paws={n: ((0, 0, 0), 0) for n in FEET})), Roar=(1, lambda t: still(jaw=26, head=7)), Folded=(1, lambda t: still(wings=FOLD)),
             IdleFolded=(72, idle), WalkFolded=(28, walk))


def bake(arm, lay):
    acts = {}
    for n, (frames, fn) in CLIPS.items():
        arm.animation_data_create()
        a = acts[n] = bpy.data.actions.new(n)
        a.use_fake_user = True
        arm.animation_data.action = a
        last = {}
        step = 1 if n.startswith("Walk") else 6
        for f in range(0, frames + 1 if frames > 1 else 1, step):
            key(arm, lay, solve(lay, **fn(f / frames)), f, last)
    return acts


def show(arm, act, frame):
    arm.animation_data.action = act
    if hasattr(arm.animation_data, "action_slot") and act.slots:
        arm.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(frame))
    bpy.context.view_layer.update()


def posed(ob):
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [v.co.copy() for v in e.data.vertices]


def inside(t, p):
    n = 0
    for q in (V((.31, .17, .93)), V((-.42, .77, .48)), V((.1, -.9, .4))):
        o, c, q = p, 0, q.normalized()
        while True:
            h = t.ray_cast(o, q)
            if h[0] is None:
                break
            c, o = c + 1, h[0] + q * 1e-5
        n += c % 2
    return n >= 2


def measure(ob, arm, acts, b):
    """Stretch of the skin's edges, lowest point, and how deep the wing goes into the body."""
    from mathutils.bvhtree import BVHTree
    me = ob.data
    rest = [v.co.copy() for v in me.vertices]
    names = {g.index: g.name for g in ob.vertex_groups}
    main = [names[max(v.groups, key=lambda g: g.weight).group] for v in me.vertices]
    skin = {i for n, a, z in b.parts if n == "body" for f in b.f[a:z] for i in f}
    skin = {tuple(round(c, 4) for c in b.v[i]) for i in skin}
    body = [tuple(p.vertices) for p in me.polygons if all(tuple(round(c, 4) for c in rest[i]) in skin for i in p.vertices)]
    wing = [i for i, m in enumerate(main) if "Wing2" in m or "Wing3" in m]
    for n, act in acts.items():
        worst, low, deep, wide = (0, None), 9, 0, 0
        at, thin = None, (9, None)
        frames = CLIPS[n][0]
        for f in range(0, frames, max(1, frames // 7)):
            show(arm, act, f)
            v = posed(ob)
            for e in me.edges:
                i, j = e.vertices
                a, c = (rest[i] - rest[j]).length, (v[i] - v[j]).length
                if a > .02 and c / a < thin[0]:
                    thin = (c / a, main[i], tuple(round(x, 2) for x in rest[i]), f)
                if a > .02 and c / a > worst[0]:
                    worst = (c / a, main[i], tuple(round(x, 2) for x in rest[i]), f)
            z = min(range(len(v)), key=lambda i: v[i].z)
            if v[z].z < low:
                low, floor = v[z].z, (main[z], tuple(round(x, 2) for x in rest[z]), f)
            wide = max(wide, 2 * max(p.x for p in v))
            t = BVHTree.FromPolygons(v, body)
            for i in wing:
                p, q, _, d = t.find_nearest(v[i])
                if d > deep and d < .3 and inside(t, v[i]):
                    deep, at = d, (main[i], tuple(round(x, 2) for x in v[i]), f)
        print(f"{n}: longest stretch x{worst[0]:.2f} at {worst[1]} {worst[2:]}, shortest x{thin[0]:.2f} at {thin[1]} {thin[2:]}, lowest {low * 100:.1f} cm {floor}, width {wide:.2f} m, wing inside the body {deep * 100:.1f} cm", at or "")


if __name__ == "__main__":
    import stage
    from palette import C as PAL
    from zoo import TRIAL
    o = dict(q.split("=") for q in sys.argv[1:] if "=" in q)
    out, name = [q for q in sys.argv[1:] if "=" not in q]
    os.makedirs(out, exist_ok=True)
    PAL.reset()
    b = TRIAL[name]()
    ob, arm, lay = build(b, PAL.material())
    acts = bake(arm, lay)
    print("BONES", len(lay))
    measure(ob, arm, acts, b)
    if "save" in o:
        show(arm, acts["Folded"], 0)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o["save"]), compress=True)
    if "shots" in o:
        import kit
        g = kit.box(30, 30, .02, 0).move(0, 0, -.011)
        me = bpy.data.meshes.new("F")
        me.from_pydata(g.v, [], g.f)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("F", me))
        stage.lights()
        px = int(o.get("px", 420))
        views = dict(side=(1, 0, .10), quarter=(.75, -.75, .28), back=(.55, .8, .45), top=(0, .001, 1), front=(0, -1, .1))
        for k in o["shots"].split(","):
            clip, frame, view = k.split(":")
            show(arm, acts[clip], int(frame))
            stage.setup_render(px, px, int(o.get("n", 14)))
            c = V((0, .08, .85))
            stage.camera(tuple(c + V(views[view]).normalized() * 9), tuple(c), ortho=float(o.get("w", 3.1)))
            bpy.context.scene.render.filepath = os.path.join(out, f"{clip}_{frame}_{view}.png")
            bpy.ops.render.render(write_still=True)
