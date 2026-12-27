"""look.py out.png name... [px=420] [w=2.6] [h=2.0]: every animal from three sides, one row each."""
import sys

import flesh  # noqa: F401
import bpy
import stage
import kit
from palette import C
from hero import TRIAL

a = sys.argv[1:]
out = a.pop(0)
opt = dict(q.split("=") for q in a if "=" in q)
names = [q for q in a if "=" not in q]
W, H, px = float(opt.get("w", 2.6)), float(opt.get("h", 2.0)), int(opt.get("px", 420))
C.reset()
mat = C.material()
turns = [float(x) for x in opt.get("turns", "90,40,150").split(",")]
for r, n in enumerate(names):
    b = TRIAL[n]()
    ob = b.mesh(mat, ao=.45, up=.12)
    print(n, b.report(), sum(b.report().values()), flush=True)
    z = (len(names) - 1 - r) * H
    for i, t in enumerate(turns):
        o = ob if i == 0 else ob.copy()
        if i:
            bpy.context.scene.collection.objects.link(o)
        o.location, o.rotation_euler = ((i - (len(turns) - 1) / 2) * W, 0, z), (0, 0, t * 3.14159 / 180)
    g = kit.box(W * len(turns), 3, .02, 0).move(0, 0, z - .011)
    me = bpy.data.meshes.new("F")
    me.from_pydata(g.v, [], g.f)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("F", me))
stage.setup_render(len(turns) * px, int(px * H / W * len(names)), 14)
bpy.context.scene.render.threads = 2
stage.lights()
cz = len(names) * H / 2 - .12
if "head" in opt:  # head=y,z,size: close-up
    y, z, k = (float(q) for q in opt["head"].split(","))
    stage.setup_render(px, px, 16)
    t = turns[0] * 3.14159 / 180
    import math
    c = (-y * math.sin(t) - (len(turns) - 1) / 2 * W, y * math.cos(t), z)
    stage.camera((c[0], -9, z + .6), c, ortho=k)
else:
    stage.camera((0, -19, cz + 2.6), (0, 0, cz), ortho=max(len(turns) * W, len(names) * H))
bpy.context.scene.render.filepath = out
bpy.ops.render.render(write_still=True)
