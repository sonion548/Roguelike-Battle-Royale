#!/usr/bin/env python3
"""Preview triangle counts for several Decimate ratios (temporary modifier, removed afterwards),
so you can pick a ratio for a budget before committing.

In Blender:  ns = {}; exec(open(PATH).read(), ns)
             print(ns["decimate_report"]("ScanRock", ratios=(0.5, 0.25, 0.1, 0.05), budget=20000))
Check:       python decimate_report.py --selftest
"""
import sys

try:
    import bpy
except ImportError:
    bpy = None


def pick_ratio(results, budget):
    """Largest ratio whose triangle count fits the budget (results: [(ratio, tris)])."""
    ok = [r for r in results if r[1] <= budget]
    return max(ok)[0] if ok else None


def decimate_report(name, ratios=(0.5, 0.25, 0.1), budget=None):
    if bpy is None:
        raise RuntimeError("run inside Blender")
    ob = bpy.data.objects[name]
    mod = ob.modifiers.new("_preview_decimate", "DECIMATE")
    res = []
    try:
        for r in ratios:
            mod.ratio = r
            dg = bpy.context.evaluated_depsgraph_get()
            dg.update()
            ev = ob.evaluated_get(dg)
            me = ev.to_mesh()
            res.append((r, sum(len(p.vertices) - 2 for p in me.polygons)))
            ev.to_mesh_clear()
    finally:
        ob.modifiers.remove(mod)
    out = {"object": name, "results": [{"ratio": r, "tris": t} for r, t in res]}
    if budget:
        out["suggested_ratio"] = pick_ratio(res, budget)
    return out


def selftest():
    assert pick_ratio([(0.5, 30000), (0.25, 15000), (0.1, 6000)], 20000) == 0.25
    assert pick_ratio([(0.5, 30000)], 1000) is None
    if bpy is None:
        print("selftest ok (pure checks; Blender checks skipped)")
        return
    import bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new("s"); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=1); bm.to_mesh(me)
    ob = bpy.data.objects.new("Rock", me); bpy.context.scene.collection.objects.link(ob)
    r = decimate_report("Rock", (0.5, 0.25, 0.1), budget=1500)
    t = [x["tris"] for x in r["results"]]
    assert t[0] > t[1] > t[2] and r["suggested_ratio"] == 0.25 and not ob.modifiers, r
    print(f"selftest ok: tris {t}, suggested 0.25 for a 1,500 budget, preview modifier removed — blender ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
