"""context.py out.png beast [hero=warden] [px=1100]: the beast beside a finished hero, seen as in the game (camera behind and above) and from the front, large and at game size."""
import importlib
import math
import sys

import flesh  # noqa: F401  (paths)
import bpy
import stage
import kit
from palette import C
from zoo import TRIAL

a = sys.argv[1:]
opt = dict(q.split("=") for q in a if "=" in q)
out, beast = [q for q in a if "=" not in q]
px = int(opt.get("px", 1100))
C.reset()
mat = C.material()
h = importlib.import_module(opt.get("hero", "warden")).build()
h = (h if hasattr(h, "mesh") else h[0]).mesh(mat, ao=.45, up=.12)
d = TRIAL[beast]()
if "pose" in opt:  # e.g. pose=Folded or pose=WalkFolded:4
    import bones
    clip, _, fr = opt["pose"].partition(":")
    bones.choose(beast)
    m, d, lay = bones.build(d, mat)
    bones.show(d, bones.bake(d, lay)[clip], int(fr or 0))
else:
    d = d.mesh(mat, ao=.45, up=.12)
g = kit.box(30, 30, .02, 0).move(0, 0, -.011)
me = bpy.data.meshes.new("F")
me.from_pydata(g.v, [], g.f)
bpy.context.scene.collection.objects.link(bpy.data.objects.new("F", me))
stage.lights()
bpy.context.scene.render.threads = 2
for ob, x, y, t in ((h, -.95, 0, 0), (d, .95, .15, 0)):
    ob.location, ob.rotation_euler = (x, y, 0), (0, 0, math.radians(t))
for name, cam, look, w, k in (("front", (-2.2, -9, 2.6), (.1, 0, .95), 4.6, 1), ("back", (1.6, 8.5, 4.2), (.1, 0, .85), 4.6, 1), ("far", (1.6, 8.5, 4.2), (.1, 0, .85), 16, .5)):
    stage.setup_render(int(px * k), int(px * k * .62), 14)
    stage.camera(cam, look, ortho=w)
    bpy.context.scene.render.filepath = out.replace(".png", f"_{name}.png")
    bpy.ops.render.render(write_still=True)
# exactly what the player sees: CameraRig.cs, 4.6 m behind the hero, 62 degrees high
stage.setup_render(px, int(px * 9 / 16), 20)
stage.camera((-.35, 4.5, 2.5), (-.35, -2.0, 1.05), lens=18 / (math.tan(math.radians(31)) * 16 / 9))
bpy.context.scene.render.filepath = out.replace(".png", "_game.png")
bpy.ops.render.render(write_still=True)
