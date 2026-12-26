"""Transparent close-ups of exported models, one PNG each, for galleries and for looking many over at once.

    tools/blender/.venv/bin/python tools/blender/gallery.py <group> <out dir> [px=360] [turn=-28] [tilt=20] [name ...]
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "characters"), HERE]
import bpy  # noqa: E402
import stage  # noqa: E402
from mathutils import Matrix, Vector as V  # noqa: E402
from palette import C  # noqa: E402

args = [a for a in sys.argv[1:] if "=" not in a]
opt = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
px, turn, tilt = int(opt.get("px", 360)), float(opt.get("turn", -28)), float(opt.get("tilt", 20))
group, out = args[0], os.path.abspath(args[1])
folder = os.path.join(C.WEB, group)
os.makedirs(out, exist_ok=True)
for name in args[2:] or sorted(f[:-4] for f in os.listdir(folder) if f.endswith(".glb")):
    C.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, name + ".glb"))
    spin = Matrix.Rotation(math.radians(turn), 4, "Z")
    for o in [o for o in bpy.data.objects if o.parent is None]:
        o.matrix_world = spin @ o.matrix_world
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in bpy.data.objects if o.type == "MESH" for v in o.data.vertices]
    a = math.radians(tilt)
    up, right, look = V((0, math.sin(a), math.cos(a))), V((1, 0, 0)), V((0, -math.cos(a), math.sin(a)))
    us, rs = [p.dot(up) for p in pts], [p.dot(right) for p in pts]
    mid = up * ((max(us) + min(us)) / 2) + right * ((max(rs) + min(rs)) / 2)
    stage.lights()
    stage.setup_render(px, px, 24, True)
    stage.camera(mid + look * 20, mid, ortho=max(max(us) - min(us), max(rs) - min(rs)) * 1.08)
    bpy.context.scene.render.filepath = os.path.join(out, name + ".png")
    bpy.ops.render.render(write_still=True)
