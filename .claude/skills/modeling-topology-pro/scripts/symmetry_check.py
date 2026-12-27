#!/usr/bin/env python3
"""Symmetry check: fraction of vertices that have a mirror partner across an axis (local space),
plus a sample of unmatched vertices — before mirroring, rigging or retopology.

In Blender:  ns = {}; exec(open(PATH).read(), ns); print(ns["symmetry_check"]("Head", axis="X", tol=1e-4))
Check:       python symmetry_check.py --selftest
"""
import sys

try:
    import bpy
except ImportError:
    bpy = None


def symmetry(points, axis=0, tol=1e-4):
    q = round(-__import__("math").log10(tol)) if tol < 1 else 0
    key = lambda p: tuple(round(c, q) for c in p)
    pool = {}
    for p in points:
        pool.setdefault(key(p), 0)
        pool[key(p)] += 1
    unmatched = []
    for p in points:
        m = list(p)
        m[axis] = -m[axis]
        if key(m) not in pool:
            unmatched.append(p)
    return 1 - len(unmatched) / max(1, len(points)), unmatched


def symmetry_check(name, axis="X", tol=1e-4):
    if bpy is None:
        raise RuntimeError("run inside Blender")
    pts = [tuple(v.co) for v in bpy.data.objects[name].data.vertices]
    ratio, bad = symmetry(pts, "XYZ".index(axis), tol)
    return {"object": name, "axis": axis, "symmetric_fraction": round(ratio, 4), "unmatched": len(bad),
            "sample_unmatched": [tuple(round(c, 4) for c in p) for p in bad[:8]]}


def selftest():
    r, bad = symmetry([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0.5, 2, 0)], axis=0)
    assert abs(r - 0.75) < 1e-9 and bad == [(0.5, 2, 0)]
    if bpy is None:
        print("selftest ok (pure checks; Blender checks skipped)")
        return
    bpy.ops.wm.read_factory_settings(use_empty=False)
    assert symmetry_check("Cube")["symmetric_fraction"] == 1.0
    bpy.data.objects["Cube"].data.vertices[0].co.x += 0.1
    r = symmetry_check("Cube")
    assert r["unmatched"] == 2, r                  # the moved vertex and its former partner
    print("selftest ok: cube fully symmetric; one moved vertex breaks two matches — blender ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
