"""Review sheets rendered from the exported GLB, so they show exactly what ships.

    contact_sheet.py <model> [model | distance | <Clip> ... | all] [out=DIR] [frames=8] [px=240]

  model     <name>_model.png     front, three-quarter, side, back, rear three-quarter in the Idle pose
  distance  <name>_distance.png  seen by a game camera from 10, 30 and 60 m
  <Clip>    <name>_<Clip>.png    evenly spaced frames, three-quarter view above, side view below

For a projectile (card_spade ... coin): one sheet, <name>_model.png, close up and as large as it looks from 10 and 20 m.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
import bpy  # noqa: E402
import stage  # noqa: E402
from palette import C  # noqa: E402


def load(name):
    C.reset()
    bpy.context.scene.render.fps = 30
    for g in ("characters", "monsters", "projectiles"):
        p = os.path.join(C.WEB, g, name + ".glb")
        if os.path.exists(p):
            bpy.ops.import_scene.gltf(filepath=p)
            break
    else:
        sys.exit("no GLB for %s; run build_characters.py %s first" % (name, name))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ob = next(o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm)
    for pb in arm.pose.bones:
        pb.custom_shape = None
    return ob, arm, {a.name.split("_")[0]: a for a in bpy.data.actions}


def bounds(ob, arm, act, times):
    r = h = 0.0
    dg = bpy.context.evaluated_depsgraph_get
    for t in times:
        stage.rig.play(arm, act, t * 30)
        ev = ob.evaluated_get(dg())
        for v in ev.data.vertices:
            c = ev.matrix_world @ v.co
            r, h = max(r, math.hypot(c.x, c.y)), max(h, c.z)
    return r, h


def distance(ob, arm, acts, out):
    shots = [("Idle", 0.0, 0), ("Run", 0.12, 60), ("Attack1", 0.3, -35), ("Idle", 0.3, 180)]
    parts = []
    for d in (10, 30, 60):
        for i, (c, t, rz) in enumerate(shots):
            stage.rig.play(arm, acts[c], t * 30)
            w = d * 0.20
            parts.append(stage.snapshot(ob, ((i - 1.5) * w, d, 0), rz))
    me = bpy.data.meshes.new("Ground")
    me.from_pydata([(-200, -20, 0), (200, -20, 0), (200, 400, 0), (-200, 400, 0)], [], [(0, 1, 2, 3)])
    mat = bpy.data.materials.new("Grass")
    mat.diffuse_color = (0.2, 0.4, 0.15, 1)
    n = next(x for x in mat.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
    n.inputs["Base Color"].default_value = (0.17, 0.33, 0.09, 1)
    n.inputs["Roughness"].default_value = 1
    me.materials.append(mat)
    g = bpy.data.objects.new("Ground", me)
    bpy.context.scene.collection.objects.link(g)
    ob.hide_render = True
    stage.setup_render(1280, 720, 24)
    stage.lights()
    cam = stage.camera((0, 0, 5.5), (0, 22, 0.0), lens=31)
    cam.data.clip_end = 1000
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    for o in parts + [g] + [o for o in bpy.context.scene.objects if o.type in ("LIGHT", "CAMERA")]:
        bpy.data.objects.remove(o)
    ob.hide_render = False


def standing(name, out):
    """A placed object from the front, three quarters, both sides and the back; small: as large as it looks from 30 m."""
    from mathutils import Matrix
    C.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(C.WEB, "deploy", name + ".glb"))
    ob = next(o for o in bpy.data.objects if o.type == "MESH")
    top = max((ob.matrix_world @ v.co).z for v in ob.data.vertices)
    w = top * 0.85
    for i, a in enumerate((0, 35, 90, 180, -35, 20)):
        o = ob.copy()
        k = 1 if i < 5 else (w * 5.4 / 1500) * 1080 / (1.155 * 30)
        o.matrix_world = Matrix.Translation((i * w - (0.3 * w if i == 5 else 0), 0, 0)) @ Matrix.Rotation(math.radians(a), 4, "Z") @ Matrix.Scale(k, 4) @ ob.matrix_world
        bpy.context.scene.collection.objects.link(o)
    ob.hide_render = True
    stage.setup_render(1500, 480, 32)
    stage.lights()
    stage.camera((w * 2.2, -20, 3.6), (w * 2.2, 0, top * 0.5), ortho=w * 5.4)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    return out


def projectile(name, out):
    """Close views from above, the front, the side and flying at the camera; right: actual size from 10 and 20 m."""
    from mathutils import Euler
    C.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(C.WEB, "projectiles", name + ".glb"))
    ob = next(o for o in bpy.data.objects if o.type == "MESH")
    base = ob.matrix_world.copy()
    parts, w = [], 0.55
    from mathutils import Matrix
    spots = [((90, 0, 0), 0, 0, 1), ((35, 0, 25), 1, 0, 1), ((0, 0, 40), 0, -1, 1), ((60, 30, -30), 1, -1, 1)]
    # the camera of the last column is orthographic too: at 60 degrees and 1080 lines, 20 m shows 23 m, 10 m shows 11.5 m
    for rot, x, y, s in spots:
        o = ob.copy()
        o.matrix_world = Matrix.Translation((x * w, 0, y * w)) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ base
        bpy.context.scene.collection.objects.link(o)
        parts.append(o)
    for j, d in enumerate((10, 20)):
        for i, rot in enumerate(((15, 0, 0), (55, 0, 40), (90, 0, 80))):
            o = ob.copy()
            k = (w * 2 / 600) * 1080 / (1.155 * d)
            o.matrix_world = Matrix.Translation(((1.72 + 0.22 * i) * w, 0, -j * w)) @ Matrix.Scale(k, 4) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ base
            bpy.context.scene.collection.objects.link(o)
            parts.append(o)
    ob.hide_render = True
    stage.setup_render(1000, 600, 32)
    stage.lights()
    stage.camera((w * 0.83, -20, -w / 2), (w * 0.83, 0, -w / 2), ortho=w * 2 / 600 * 1000)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    return out


def main():
    opts = dict(a.split("=", 1) for a in sys.argv[1:] if "=" in a)
    args = [a for a in sys.argv[1:] if "=" not in a]
    if not args:
        sys.exit(__doc__)
    name, what = args[0], args[1:] or ["all"]
    out = opts.get("out", os.path.join(HERE, "..", "..", "..", "docs", "quality", "renders")) if "out" in opts else \
        os.path.join(os.environ.get("TMPDIR", "/tmp"), "contact_sheets")
    os.makedirs(out, exist_ok=True)
    n, px = int(opts.get("frames", 8)), int(opts.get("px", 240))
    if os.path.exists(os.path.join(C.WEB, "deploy", name + ".glb")):
        return print(standing(name, os.path.join(out, name + "_model.png")))
    if os.path.exists(os.path.join(C.WEB, "projectiles", name + ".glb")):
        return print(projectile(name, os.path.join(out, name + "_model.png")))
    ob, arm, acts = load(name)
    if what == ["all"]:
        what = ["model", *acts, "distance"]
    for w in what:
        path = os.path.join(out, "%s_%s.png" % (name, w))
        if w == "model":
            r, h = bounds(ob, arm, acts["Idle"], [0])
            tall = os.path.exists(os.path.join(C.WEB, "characters", name + ".glb"))
            r = min(r, h * 0.62) if tall else r * 1.15  # a staff may reach out of the frame, a monster may not
            h = h if tall else h * 1.08
            stage.sheet(ob, arm, acts, [("Idle", 0, a) for a in (0, 40, 90, 180, 220)], path, 5, (r * 1.7, h * 1.12), 420, samples=32)
        elif w == "distance":
            distance(ob, arm, acts, path)
        elif w in acts:
            dur = acts[w].frame_range[1] / 30
            loop = w in ("Idle", "Run", "Fall", "Downed", "Victory")
            ts = [dur * i / (n if loop else n - 1) for i in range(n)]
            r, h = bounds(ob, arm, acts[w], ts)
            shots = [(w, t, a) for a in (35, 90) for t in ts]
            stage.sheet(ob, arm, acts, shots, path, n, (max(r * 1.55, h * 0.75), h * 1.12), px, samples=12)
        else:
            print("no clip %s in %s; it has %s" % (w, name, ", ".join(acts)))
            continue
        print(path)


main()
