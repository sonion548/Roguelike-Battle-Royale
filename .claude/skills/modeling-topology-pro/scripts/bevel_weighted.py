#!/usr/bin/env python3
"""Hard-surface modifier stack (non-destructive): angle-limited Bevel with harden normals, then
Weighted Normal; optional Triangulate for export. Width scales with object size unless given.

In Blender:  ns = {}; exec(open(PATH).read(), ns)
             ns["bevel_weighted"](["Crate"], width=None, segments=3, angle_deg=30, triangulate=False)
Check:       python bevel_weighted.py --selftest
"""
import math
import sys

try:
    import bpy
except ImportError:
    bpy = None


def auto_width(dimensions, fraction=0.01, min_w=0.001, max_w=0.02):
    """Bevel width ~1% of the object's largest dimension, clamped to 1-20 mm."""
    return max(min_w, min(max_w, max(dimensions) * fraction))


def bevel_weighted(names, width=None, segments=3, angle_deg=30.0, triangulate=False):
    if bpy is None:
        raise RuntimeError("run inside Blender")
    done = []
    for n in names:
        ob = bpy.data.objects[n]
        for m in [m for m in ob.modifiers if m.name in ("HS_Bevel", "HS_WeightedNormal", "HS_Triangulate")]:
            ob.modifiers.remove(m)
        w = width or auto_width(ob.dimensions)
        b = ob.modifiers.new("HS_Bevel", "BEVEL")
        b.width, b.segments, b.limit_method = w, segments, "ANGLE"
        b.angle_limit = math.radians(angle_deg)
        b.harden_normals = True
        b.miter_outer = "MITER_ARC"
        wn = ob.modifiers.new("HS_WeightedNormal", "WEIGHTED_NORMAL")
        wn.keep_sharp = True
        wn.mode = "FACE_AREA"
        if triangulate:
            t = ob.modifiers.new("HS_Triangulate", "TRIANGULATE")
            t.keep_custom_normals = True
        for p in ob.data.polygons:
            p.use_smooth = True
        done.append({"object": n, "bevel_width_m": round(w, 4), "segments": segments})
    return {"done": done}


def selftest():
    assert auto_width((2, 2, 2)) == 0.02 and auto_width((0.3, 0.2, 0.1)) == 0.003
    if bpy is None:
        print("selftest ok (pure checks; Blender checks skipped)")
        return
    bpy.ops.wm.read_factory_settings(use_empty=False)
    bevel_weighted(["Cube"], segments=2)
    bevel_weighted(["Cube"], segments=2)            # rerun replaces its own modifiers
    ob = bpy.data.objects["Cube"]
    assert [m.name for m in ob.modifiers] == ["HS_Bevel", "HS_WeightedNormal"]
    dg = bpy.context.evaluated_depsgraph_get()
    n = len(ob.evaluated_get(dg).to_mesh().polygons)
    assert n > 6, n
    print(f"selftest ok: bevel + weighted normal stack, {n} evaluated faces, idempotent — blender ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
