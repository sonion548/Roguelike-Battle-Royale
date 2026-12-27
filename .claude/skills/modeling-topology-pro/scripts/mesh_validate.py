#!/usr/bin/env python3
"""Mesh validation: n-gons, non-manifold edges, loose verts/edges, zero-area faces, inconsistent
normals (flipped neighbours), unapplied transforms, triangle count — per object.

In Blender:  ns = {}; exec(open(PATH).read(), ns); print(ns["validate"](["Body"]))   # None = all meshes
Check:       python mesh_validate.py --selftest
"""
import json
import sys

try:
    import bpy
    import bmesh
except ImportError:
    bpy = None


def classify_edge(face_count):
    return "boundary" if face_count == 1 else "manifold" if face_count == 2 else "non-manifold"


def validate(names=None, area_eps=1e-10):
    if bpy is None:
        raise RuntimeError("run inside Blender")
    out = []
    for ob in bpy.data.objects:
        if ob.type != "MESH" or (names and ob.name not in names):
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        ngons = sum(1 for f in bm.faces if len(f.verts) > 4)
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        nonman = sum(1 for e in bm.edges if classify_edge(len(e.link_faces)) == "non-manifold")
        boundary = sum(1 for e in bm.edges if len(e.link_faces) == 1)
        loose_v = sum(1 for v in bm.verts if not v.link_edges)
        loose_e = sum(1 for e in bm.edges if not e.link_faces)
        zero = sum(1 for f in bm.faces if f.calc_area() < area_eps)
        flipped = sum(1 for e in bm.edges if len(e.link_faces) == 2 and not e.is_contiguous)
        bm.free()
        issues = []
        if ngons: issues.append(f"{ngons} n-gons")
        if nonman: issues.append(f"{nonman} non-manifold edges")
        if loose_v or loose_e: issues.append(f"loose: {loose_v} verts, {loose_e} edges")
        if zero: issues.append(f"{zero} zero-area faces")
        if flipped: issues.append(f"{flipped} edges between faces with inconsistent normals")
        if any(abs(s - 1) > 1e-4 for s in ob.scale): issues.append("unapplied scale")
        out.append({"object": ob.name, "tris": tris, "boundary_edges": boundary, "issues": issues})
    return {"objects": out, "clean": all(not o["issues"] for o in out)}


def selftest():
    assert classify_edge(3) == "non-manifold" and classify_edge(1) == "boundary"
    if bpy is None:
        print("selftest ok (pure checks; Blender checks skipped)")
        return
    bpy.ops.wm.read_factory_settings(use_empty=False)
    assert validate(["Cube"])["clean"]
    me = bpy.data.objects["Cube"].data
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bm.faces[0].normal_flip()
    bm.verts.new((5, 5, 5))
    bm.to_mesh(me); bm.free()
    r = validate(["Cube"])["objects"][0]
    assert any("inconsistent normals" in i for i in r["issues"]) and any("loose" in i for i in r["issues"]), r
    print("selftest ok: default cube clean; flipped face and loose vertex caught — blender ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    elif bpy:
        print(json.dumps(validate(), indent=1))
