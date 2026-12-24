"""Scene set-up, export, portraits and preview sheets."""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector as V

import kit
import palette
import rig

HERE = os.path.dirname(os.path.abspath(__file__))
_paths = None


def reset():
    global _paths
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = rig.FPS
    s.unit_settings.system = "METRIC"
    s.unit_settings.scale_length = 1.0
    if _paths is None:
        _paths = palette.write(HERE)
    return kit.material(_paths)


def assemble(name, module):
    """Build mesh, skeleton and clips of one model. Returns (mesh, rig, actions, builder, skeleton)."""
    mat = reset()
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

def export(name, group, ob, arm, acts, root):
    glb = os.path.join(root, "public", "assets", "models", group, name + ".glb")
    fbx = os.path.join(root, "unity", "Assets", "Models", group, name + ".fbx")
    for p in (glb, fbx):
        os.makedirs(os.path.dirname(p), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    first = acts[next(iter(acts))]
    rig.play(arm, first, 0)
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True,
        export_influence_nb=4, export_all_influences=False, export_skins=True, export_def_bones=False,
        export_morph=False, export_tangents=False, export_normals=True, export_texcoords=True,
        export_draco_mesh_compression_enable=False, export_image_format="AUTO", export_extras=False,
        export_reset_pose_bones=True, export_rest_position_armature=True, export_anim_slide_to_zero=True,
        export_anim_single_armature=True, export_materials="EXPORT")
    # FBX: every action becomes a take called exactly like the clip (see patch below)
    with_takes(lambda: bpy.ops.export_scene.fbx(
        filepath=fbx, use_selection=True, object_types={"MESH", "ARMATURE"}, use_mesh_modifiers=False,
        mesh_smooth_type="OFF", add_leaf_bones=False, use_armature_deform_only=False, armature_nodetype="NULL",
        use_tspace=False, use_custom_props=False, bake_anim=True, bake_anim_use_all_bones=True,
        bake_anim_use_nla_strips=False, bake_anim_use_all_actions=True, bake_anim_force_startend_keying=True,
        bake_anim_step=1.0, bake_anim_simplify_factor=0.0, apply_scale_options="FBX_SCALE_ALL",
        bake_space_transform=False, axis_forward="-Z", axis_up="Y", path_mode="COPY", embed_textures=True,
        use_metadata=False))
    return glb, fbx


def with_takes(fn):
    """The FBX exporter names takes 'Object|Action'. Clip names must match the game, so strip the prefix."""
    import io_scene_fbx.export_fbx_bin as ex
    old = ex.fbx_animations_do

    def patched(scene_data, ref_id, f_start, f_end, start_zero, objects=None, force_keep=False):
        r = old(scene_data, ref_id, f_start, f_end, start_zero, objects, force_keep)
        return r
    ex.fbx_animations_do = patched
    try:
        fn()
    finally:
        ex.fbx_animations_do = old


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


def sheet(ob, arm, acts, shots, out, cols=5, cell=(1.7, 2.3), px=300, rotx=8, samples=16, floor=True):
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
