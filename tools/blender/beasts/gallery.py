"""Looks at many beasts at once, straight from the scripts: gallery.py out.png [names or all] [turn=35] [px=300] [cols=5] [true]"""
import sys

import quad  # noqa: F401  sets the paths and loads bpy
import bpy
import stage
from palette import C
from zoo import ZOO

args = sys.argv[1:]
out = args.pop(0)
opt = dict(a.split("=") for a in args if "=" in a)
true = "true" in args
names = [a for a in args if "=" not in a and a != "true"] or ["all"]
if names == ["all"]:
    names = list(ZOO)
turn, px, cols = float(opt.get("turn", 35)), int(opt.get("px", 300)), int(opt.get("cols", min(5, len(names))))
C.reset()
mat = C.material()
kit = quad.kit
cell = (float(opt.get("w", 2.1)), float(opt.get("h", 1.9)))
rows = -(-len(names) // cols)
for i, n in enumerate(names):
    q = ZOO[n](true)
    ob = q.b.mesh(mat, ao=0.45, up=0.12)
    x, z = (i % cols - (cols - 1) / 2) * cell[0], (rows - 1 - i // cols) * cell[1]
    ob.location = (x, 0, z)
    ob.rotation_euler = (0, 0, turn * 3.14159 / 180)
    g = kit.box(cell[0] * .94, 1.6, .03, 0.0).move(x, 0, z - .016)
    me = bpy.data.meshes.new("F")
    me.from_pydata(g.v, [], g.f)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("F", me))
    print(n, sum(q.b.report().values()), flush=True)
stage.setup_render(cols * px, int(rows * px * cell[1] / cell[0]), 12)
bpy.context.scene.render.threads = 4
stage.lights()
cz = rows * cell[1] / 2 - 0.1
stage.camera((0, -19, cz + 4), (0, 0, cz), ortho=max(cols * cell[0], rows * cell[1]))
bpy.context.scene.render.filepath = out
bpy.ops.render.render(write_still=True)
