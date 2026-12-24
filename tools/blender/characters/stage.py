"""Scene set-up, export, portraits and preview sheets."""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector as V

import kit
import rig
from palette import C

HERE = os.path.dirname(os.path.abspath(__file__))


def assemble(name, module):
    """Build mesh, skeleton and clips of one model. Returns (mesh, rig, actions, builder, skeleton)."""
    C.reset()
    mat = C.material()
    b, skel, clips = module.build()
    b.name = name.capitalize()
    ob = b.mesh(mat, **getattr(module, "SHADING", {}))
    arm = skel.build(b.name)
    ob.parent = arm
    m = ob.modifiers.new("Armature", "ARMATURE")
    m.object = arm
    missing = {g.name for g in ob.vertex_groups} - {x.name for x in arm.data.bones}
    assert not missing, f"{name}: vertex groups without bones {missing}"
    acts = rig.bake(skel, clips) if clips else {}
    return ob, arm, acts, b, skel


# ------------------------------------------------------------------ export

def export(name, group, ob, arm, acts):
    """GLB for the web and FBX for Unity. The FBX step turns the rig to Y-up, so it must come last."""
    glb = os.path.join(C.WEB, group, name + ".glb")
    fbx = os.path.join(C.UNITY, group, name + ".fbx")
    rig.play(arm, acts[next(iter(acts))], 0)
    C.export_glb([arm], glb, anim=True)
    import io_scene_fbx.export_fbx_bin as ex
    old = ex.get_blenderID_name
    # the exporter calls takes "Object|Action"; the game needs the bare clip name
    ex.get_blenderID_name = lambda bid: bid[1].name if isinstance(bid, tuple) and len(bid) == 2 and \
        isinstance(bid[1], bpy.types.Action) else old(bid)
    try:
        C.export_fbx([arm], fbx, anim=True)
    finally:
        ex.get_blenderID_name = old
    return glb, fbx


# ------------------------------------------------------------------ rendering

def world(strength=0.55, color=(0.62, 0.72, 0.95)):
    s = bpy.context.scene
    w = bpy.data.worlds.new("W")
    if not w.node_tree:
        w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength
    s.world = w


def sun(rot, energy, color=(1, 1, 1), angle=8):
    d = bpy.data.lights.new("Sun", "SUN")
    d.energy, d.color, d.angle = energy, color, math.radians(angle)
    o = bpy.data.objects.new("Sun", d)
    o.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.scene.collection.objects.link(o)
    return o


def camera(loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new("Cam")
    o = bpy.data.objects.new("Cam", c)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (V(target) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    c.lens = lens
    if ortho:
        c.type, c.ortho_scale = "ORTHO", ortho
    bpy.context.scene.camera = o
    return o


def setup_render(w, h, samples=20, transparent=False):
    s = bpy.context.scene
    try:
        bpy.ops.preferences.addon_enable(module="cycles")
    except Exception:
        pass
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.cycles.seed = 1
    s.render.threads_mode = "FIXED"
    s.render.threads = 3
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.film_transparent = transparent
    s.view_settings.view_transform = "Standard"
    s.view_settings.look = "None"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"


def lights():
    world(0.62)
    sun((52, 0, 38), 3.1, (1.0, 0.94, 0.84))
    sun((60, 0, -140), 1.5, (0.62, 0.78, 1.0))


def snapshot(ob, loc, rotz=0.0, scale=1.0):
    """Freeze the current pose as a plain mesh so many poses fit in one render."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, depsgraph=dg)
    o = bpy.data.objects.new("Snap", me)
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rotz), 4, "Z") @ Matrix.Scale(scale, 4)
    bpy.context.scene.collection.objects.link(o)
    return o


def sheet(ob, arm, acts, shots, out, cols=5, cell=(1.7, 2.3), px=300, rotx=8, samples=16, floor=True, focus=None):
    """shots: [(clip or None, time, rotation)] laid out on a grid seen by one orthographic camera."""
    rows = math.ceil(len(shots) / cols)
    snaps = []
    for i, (clip, t, rz) in enumerate(shots):
        if clip:
            rig.play(arm, acts[clip], t * rig.FPS)
        elif acts:
            arm.animation_data.action = None
            for pb in arm.pose.bones:
                pb.matrix_basis.identity()
            bpy.context.view_layer.update()
        x = (i % cols - (cols - 1) / 2) * cell[0]
        z = ((rows - 1) - i // cols) * cell[1]
        snaps.append(snapshot(ob, (x, 0, z), rz))
        if floor:
            g = kit.box(cell[0] * 0.92, 1.2, 0.03, 0.0).move(x, 0, z - 0.016)
            me = bpy.data.meshes.new("Floor")
            me.from_pydata(g.v, [], g.f)
            fo = bpy.data.objects.new("Floor", me)
            bpy.context.scene.collection.objects.link(fo)
            snaps.append(fo)
    ob.hide_render = True
    setup_render(int(cols * px), int(rows * px * cell[1] / cell[0]), samples)
    lights()
    H = rows * cell[1]
    cz = H / 2 - 0.12
    if focus is not None:
        cz = focus
    d = 20
    a = math.radians(rotx)
    camera((0, -d * math.cos(a), cz + d * math.sin(a)), (0, 0, cz), ortho=max(cols * cell[0], H))
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    for o in snaps:
        bpy.data.objects.remove(o)
    for o in list(bpy.context.scene.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)
    ob.hide_render = False
    return out


def portrait(ob, arm, acts, out, clip, t, rotz, target, size, w=512, h=640, samples=64, rim=(0.6, 0.8, 1.0)):
    rig.play(arm, acts[clip], t * rig.FPS)
    snap = snapshot(ob, (0, 0, 0), rotz)
    ob.hide_render = True
    setup_render(w, h, samples, transparent=True)
    world(0.55, (0.66, 0.72, 0.95))
    sun((50, 0, 42), 3.3, (1.0, 0.93, 0.82))
    sun((62, 0, -135), 3.2, rim, 4)
    sun((70, 0, 150), 1.4, (1.0, 0.75, 0.6), 4)
    camera((0, -6, target[2] + 0.35), target, ortho=size)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(snap)
    ob.hide_render = False
