"""views.py outdir beast [px=520] [save=file.blend]: front, side, back, top and 3/4 at one scale, plus height, length, wingspan and the size of each part. Changes nothing."""
import math
import os
import sys

import flesh  # noqa: F401
import bpy
import stage
import kit
from mathutils import Vector as V
from palette import C
from zoo import TRIAL

a = sys.argv[1:]
opt = dict(q.split("=") for q in a if "=" in q)
out, name = [q for q in a if "=" not in q]
px = int(opt.get("px", 520))
os.makedirs(out, exist_ok=True)
C.reset()
mat = C.material()
b = TRIAL[name]()
ob = b.mesh(mat, ao=.45, up=.12)
vs = [v.co for v in ob.data.vertices]
lo, hi = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
print("SIZE height %.3f length %.3f span %.3f lowest %.3f tris %d" % (hi[2], hi[1] - lo[1], hi[0] - lo[0], lo[2], sum(b.report().values())))
print("PARTS", b.report())
bones = {}
for p, w in zip(b.v, b.w):
    k = max(w, key=w.get)
    bones.setdefault(k, []).append(p)
for k in ("Head", "Neck", "Chest", "Hips"):
    if k in bones:
        q = bones[k]
        print(k, "wide %.2f long %.2f high %.2f" % tuple(max(v[i] for v in q) - min(v[i] for v in q) for i in range(3)))
print("BONES IN WEIGHTS", sorted(bones), "ARMATURES IN FILE", len(bpy.data.armatures))
if "save" in opt:
    os.makedirs(os.path.dirname(opt["save"]), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt["save"]), compress=True)
g = kit.box(8, 8, .02, 0).move(0, 0, -.011)
me = bpy.data.meshes.new("F")
me.from_pydata(g.v, [], g.f)
bpy.context.scene.collection.objects.link(bpy.data.objects.new("F", me))
stage.lights()
bpy.context.scene.render.threads = 2
stage.setup_render(px, px, int(opt.get("n", 14)))
c = V((0, (lo[1] + hi[1]) / 2, hi[2] / 2))
w = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.06
r = 9
for n, d in dict(front=(0, -1, .10), side=(1, 0, .10), back=(0, 1, .10), top=(0, .001, 1), quarter=(.75, -.75, .28)).items():
    stage.camera(tuple(c + V(d).normalized() * r), tuple(c), ortho=w)
    bpy.context.scene.render.filepath = os.path.join(out, n + ".png")
    bpy.ops.render.render(write_still=True)
import numpy as np  # noqa: E402
row = []
for n in ("front", "side", "back", "top", "quarter"):
    i = bpy.data.images.load(os.path.join(out, n + ".png"))
    row.append(np.array(i.pixels[:], dtype="f4").reshape(px, px, 4))
o = np.concatenate([np.concatenate(row[3:] + [np.ones((px, px, 4), "f4") * .8], 1), np.concatenate(row[:3], 1)])
i = bpy.data.images.new("o", o.shape[1], o.shape[0])
i.pixels[:] = o.ravel()
i.filepath_raw = os.path.join(out, "all.png")
i.file_format = "PNG"
i.save()
