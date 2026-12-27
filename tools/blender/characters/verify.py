"""Checks exported models by re-importing every GLB and FBX in a fresh process.

    verify.py [name ...] [--json]     exits 1 if any check fails
"""
import json
import os
import re
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
CHAR = ["warden", "kestrel", "cinder", "rivet", "nyx", "maren", "blackjack", "beastcaller"]
MON = ["gloop", "stalker", "spitter", "wisp", "golem", "warlord"]
PROJ = {"card_spade": (0.252, 0.052, 0.35), "card_heart": (0.252, 0.052, 0.35), "card_club": (0.252, 0.052, 0.35), "card_diamond": (0.252, 0.052, 0.35),
        "card_crown": (0.252, 0.052, 0.35), "card_joker": (0.252, 0.056, 0.35), "dice": (0.42, 0.25, 0.30), "coin": (0.21, 0.21, 0.03),
        "chip": (0.24, 0.24, 0.036), "crown": (0.32, 0.245, 0.32), "dove": (0.576, 0.21, 0.50), "bandit": (1.21, 2.01, 0.93)}  # width, height, length in glTF axes
CARDS = re.findall(r"'(\w+)'", open(os.path.join(HERE, "..", "..", "..", "shared", "data", "ids.js")).read().split("CARD_IDS = [")[1].split("]")[0])
BONES = {"blackjack": 35, "kestrel": 29}  # the shared 28; one per card of his fan, his coin and his hat; the other four arrows of her volley
CLIPS = {"Idle", "Run", "Jump", "Fall", "Attack1", "Attack2", "Cast", "Dash", "Hit", "Downed", "Death", "Victory"}
MCLIPS = {"Idle", "Run", "Attack1", "Hit", "Death"}
LOOPS = ("Idle", "Run", "Fall", "Downed", "Victory")
HEIGHT = {"gloop": 1.0, "stalker": 1.2, "spitter": 1.4, "wisp": 1.0, "golem": 3.0, "warlord": 4.0}


def expected(name):
    if name == "blackjack":
        return CLIPS | {"Reload"}
    if name == "warden":
        return CLIPS | {"Slam"}
    return CLIPS if name in CHAR else MCLIPS | ({"Attack2"} if name == "warlord" else set())


def takes(path):
    """Clip names as stored in the file, before any importer renames them."""
    raw = open(path, "rb").read()
    if path.endswith(".glb"):
        n = struct.unpack("<I", raw[12:16])[0]
        js = json.loads(raw[20:20 + n])
        assert "KHR_draco_mesh_compression" not in js.get("extensionsUsed", [])
        return sorted(a["name"] for a in js["animations"])
    return sorted(set(m.decode() for m in re.findall(rb"([A-Za-z0-9_|]+)\x00\x01AnimStack", raw)))


def probe(path):
    """Runs inside the fresh process."""
    import bpy
    import bmesh
    import common as C
    C.reset()
    (bpy.ops.import_scene.gltf if path.endswith(".glb") else bpy.ops.import_scene.fbx)(filepath=path)
    sc = bpy.context.scene
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ob = next(o for o in bpy.data.objects if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers))
    me, out = ob.data, {}
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for e in arm.data.edit_bones:  # Blender's FBX importer connects touching bones, which mutes their location keys
        e.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    me.calc_loop_triangles()
    out["tris"] = len(me.loop_triangles)
    out["ngons"] = sum(len(p.vertices) > 4 for p in me.polygons)
    out["bones"] = len(arm.data.bones)
    out["bone_names"] = sorted(b.name for b in arm.data.bones)
    out["materials"] = sorted(s.material.name for s in ob.material_slots)
    ws = [[g.weight for g in v.groups if g.weight > 1e-4] for v in me.vertices]
    out["max_influences"] = max(len(w) for w in ws)
    out["unweighted"] = sum(1 for w in ws if not w or abs(sum(w) - 1) > 0.02)
    # closed shells must have a positive volume, otherwise their normals point inwards
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bm.faces.ensure_lookup_table()
    out["degenerate"] = sum(f.calc_area() < 1e-10 for f in bm.faces)
    seen, bad, closed = set(), 0, 0
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, isl = [f], []
        seen.add(f.index)
        while stack:
            q = stack.pop()
            isl.append(q)
            for e in q.edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index)
                        stack.append(g)
        if all(len(e.link_faces) == 2 for q in isl for e in q.edges):
            closed += 1
            c = isl[0].verts[0].co
            vol = sum((q.verts[0].co - c).dot((q.verts[i].co - c).cross(q.verts[i + 1].co - c)) for q in isl for i in range(1, len(q.verts) - 1))
            bad += vol < 0
    out["closed_shells"], out["inverted_shells"] = closed, bad
    # shading normals must agree with the winding
    out["normals_against_winding"] = sum(1 for p in me.polygons if p.area > 1e-8 for li in p.loop_indices if me.corner_normals[li].vector.dot(p.normal) < -0.2)
    b = {x.name: arm.matrix_world @ x.head_local for x in arm.data.bones}
    # glTF axes: (x, z, -y) of Blender
    out["heads"] = {k: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)] for k, v in b.items()}
    out["object_scale"] = [round(x, 5) for x in arm.matrix_world.to_scale()]
    acts = {}
    for a in bpy.data.actions:
        acts[next((t for t in a.name.split("|") if t in CLIPS | {"Reload", "Slam"}), a.name.split("_")[0])] = a
    clips = {}

    from mathutils.kdtree import KDTree

    def gap(p0, p1):
        """How far the surface jumps when the clip repeats. A ring of equal parts may stop one or more parts further on."""
        worst = max((x - y).length for x, y in zip(p0, p1))
        if worst > 0.002:
            t = KDTree(len(p0))
            for i, v in enumerate(p0):
                t.insert(v, i)
            t.balance()
            worst = max(t.find(v)[2] for v in p1)
        return round(worst, 5)

    def pose(a, fr):
        arm.animation_data_create()
        arm.animation_data.action = a
        arm.animation_data.action_slot = a.slots[0]
        sc.frame_set(int(fr), subframe=fr - int(fr))
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        return [ev.matrix_world @ v.co for v in ev.data.vertices]
    for n, a in sorted(acts.items()):
        f0, f1 = a.frame_range
        p0, p1, pm = pose(a, f0), pose(a, f1), pose(a, f0 + (f1 - f0) * 0.4)
        lo = min(min(v.z for v in p) for p in (p0, p1, pm))
        clips[n] = dict(seconds=round((f1 - f0) / 30, 3), loop_gap=gap(p0, p1), lowest=round(lo, 3),
                        box=[round(f(v[i] for v in pm), 3) for i in range(3) for f in (min, max)],
                        idle_box=[round(f(v[i] for v in p0), 3) for i in range(3) for f in (min, max)])
    out["clips"] = clips
    print("PROBE " + json.dumps(out))


def probe_plain(path):
    """Far models and projectiles: no clips."""
    import bpy
    import common as C
    C.reset()
    (bpy.ops.import_scene.gltf if path.endswith(".glb") else bpy.ops.import_scene.fbx)(filepath=path)
    arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    obs = [o for o in bpy.data.objects if o.type == "MESH" and (not arms or any(m.type == "ARMATURE" for m in o.modifiers))]
    ob = obs[0]
    me = ob.data
    me.calc_loop_triangles()
    co = [ob.matrix_world @ v.co for v in me.vertices]
    mask = 0
    if me.color_attributes:  # cards: corners of the recolourable edge; -1 if the colour itself is not white
        at = me.color_attributes[0].data
        mask = sum(1 for c in at if c.color[3] < 0.5) if all(min(c.color[:3]) > 0.99 for c in at) else -1
    if "_EDGE" in me.attributes:
        mask = sum(1 for c in me.attributes["_EDGE"].data if c.value > 0.5)
    ws = [[g.weight for g in v.groups if g.weight > 1e-4] for v in me.vertices]
    out = dict(mask=mask, objects=len(obs), tris=len(me.loop_triangles), clips=len(bpy.data.actions), bones=sorted(b.name for b in arms[0].data.bones) if arms else [],
               materials=sorted(s.material.name for s in ob.material_slots), low=[min(p[i] for p in co) for i in range(3)], high=[max(p[i] for p in co) for i in range(3)],
               unweighted=sum(1 for w in ws if len(w) > 4 or abs(sum(w) - 1) > 0.02) if arms else 0,
               against=sum(1 for p in me.polygons if p.area > 1e-8 for li in p.loop_indices if me.corner_normals[li].vector.dot(p.normal) < -0.2))
    print("PROBE " + json.dumps(out))


def plain(name, group):
    root = os.path.join(HERE, "..", "..", "..")
    res, err = [], []
    for f in (os.path.join(root, "public", "assets", "models", group, name + ".glb"), os.path.join(root, "unity", "Assets", "Models", group, name + ".fbx")):
        r = subprocess.run([sys.executable, __file__, "--probe-plain", f], capture_output=True, text=True)
        line = [x for x in r.stdout.splitlines() if x.startswith("PROBE ")]
        if not line:
            return [], ["%s import failed: %s" % (f[-3:], r.stderr[-300:])]
        p = json.loads(line[0][6:])
        p["kb"] = os.path.getsize(f) // 1024
        res.append(p)
        for ok, msg in ((p["objects"] == 1, "%d meshes" % p["objects"]), (p["clips"] == 0, "has clips"), (p["materials"] == ["Palette"], "materials %s" % p["materials"]),
                        (p["unweighted"] == 0, "%d badly weighted vertices" % p["unweighted"]), (p["against"] == 0, "%d normals against the winding" % p["against"])):
            if not ok:
                err.append("%s %s: %s" % (name, f[-3:], msg))
    a, b = res
    if a["tris"] != b["tris"] or a["bones"] != b["bones"] or max(abs(x - y) for k in ("low", "high") for x, y in zip(a[k], b[k])) > 0.003:
        err.append("%s: GLB and FBX differ" % name)
    return res, err


def check_projectile(name):
    res, err = plain(name, "deploy" if name == "bandit" else "cards" if name in CARDS else "projectiles")
    if not res:
        return err, None
    p = res[0]
    w, l, h = (b - a for a, b in zip(p["low"], p["high"]))
    if max(abs(x - y) for x, y in zip((w, h, l), PROJ.get(name, (0.252, 0.056, 0.35)))) > 0.015:
        err.append("size %.3f x %.3f x %.3f" % (w, h, l))
    if name == "bandit":
        if abs(p["low"][2]) > 0.02:
            err.append("does not stand on the ground")
    elif max(abs(a + b) for a, b in zip(p["low"], p["high"])) > 0.09:
        err.append("pivot is not at the centre")
    if (name.startswith("card_") or name in CARDS) and min(q["mask"] for q in res) <= 0:
        err.append("edge mask missing: %s" % [q["mask"] for q in res])
    if p["tris"] > {"bandit": 2000, "dove": 650, "crown": 650}.get(name, 2600 if name in CARDS else 400):
        err.append("%d triangles" % p["tris"])
    return err, "%-12s %-4s tris %4d  glb %3d KB  fbx %3d KB  %.2f x %.2f x %.2f m" % (name, "FAIL" if err else "ok", p["tris"], p["kb"], res[1]["kb"], w, h, l)


def check(name):
    group = "characters" if name in CHAR else "monsters"
    root = os.path.join(HERE, "..", "..", "..")
    files = [os.path.join(root, "public", "assets", "models", group, name + ".glb"), os.path.join(root, "unity", "Assets", "Models", group, name + ".fbx")]
    err, res = [], []
    for f in files:
        kind = f[-3:]
        if not os.path.exists(f):
            err.append("missing " + os.path.relpath(f, root))
            continue
        r = subprocess.run([sys.executable, __file__, "--probe", f], capture_output=True, text=True)
        line = [x for x in r.stdout.splitlines() if x.startswith("PROBE ")]
        if not line:
            err.append("%s import failed: %s" % (kind, r.stderr[-400:]))
            continue
        p = json.loads(line[0][6:])
        p["kb"], p["takes"] = os.path.getsize(f) // 1024, takes(f)
        res.append(p)

        def need(ok, msg):
            if not ok:
                err.append("%s: %s" % (kind, msg))
        need(p["takes"] == sorted(expected(name)), "clips %s" % p["takes"])
        need(p["ngons"] == 0, "%d n-gons" % p["ngons"])
        need(p["unweighted"] == 0, "%d badly weighted vertices" % p["unweighted"])
        need(p["max_influences"] <= 4, "%d influences" % p["max_influences"])
        need(p["inverted_shells"] == 0, "%d inverted shells" % p["inverted_shells"])
        need(p["normals_against_winding"] == 0, "%d normals against the winding" % p["normals_against_winding"])
        need(p["degenerate"] == 0, "%d degenerate faces" % p["degenerate"])
        need(p["materials"] == ["Palette"], "materials %s" % p["materials"])
        need(p["object_scale"] == [1, 1, 1], "scale %s" % p["object_scale"])
        lo, hi = (5000, 10500) if name in CHAR else (2000, 6000)
        need(lo <= p["tris"] <= hi, "%d triangles outside %d-%d" % (p["tris"], lo, hi))
        h = p["heads"]
        if name in CHAR:
            need(h["LeftToes"][2] > h["LeftFoot"][2] + 0.05 and h["LeftHand"][0] > 0.3 and h["Head"][1] > 1.2, "not facing +Z")
            need(len(p["bones_"] if "bones_" in p else p["bone_names"]) == BONES.get(name, 28), "bones")
        else:
            need(h["Front"][2] > h["Root"][2] + 0.05 if "Front" in h else h["LeftToes"][2] > h["LeftFoot"][2] + 0.05 if "LeftToes" in h else h["Head"][2] > h["Root"][2] + 0.02, "not facing +Z")
            z = p["clips"]["Idle"]["idle_box"][5]
            need(abs(z / HEIGHT[name] - 1) < 0.15, "idle height %.2f" % z)
        for c in LOOPS:
            if c in p["clips"]:
                need(p["clips"][c]["loop_gap"] < 0.002, "%s loop gap %.4f m" % (c, p["clips"][c]["loop_gap"]))
        for c, q in p["clips"].items():
            # capes and hair may lie a little under a fallen body
            need(q["lowest"] > (-0.2 if c == "Death" else -0.09) * max(1, HEIGHT.get(name, 1) / 2), "%s goes %.2f m below ground" % (c, q["lowest"]))
    if len(res) == 2:
        a, b = res
        if a["tris"] != b["tris"] or a["bone_names"] != b["bone_names"]:
            err.append("GLB and FBX differ: %d/%d triangles" % (a["tris"], b["tris"]))
        for c in a["clips"]:
            d = max(abs(x - y) for x, y in zip(a["clips"][c]["box"], b["clips"].get(c, a["clips"][c])["box"]))
            if c not in b["clips"] or d > 0.012 * max(1, HEIGHT.get(name, 1)):
                err.append("%s differs between GLB and FBX by %.3f m" % (c, d))
        far, e = plain(name + "_lod1", group)
        err += e
        if far:
            f = far[0]
            if not 0.2 < f["tris"] / a["tris"] < 0.45:
                err.append("lod1 has %d triangles" % f["tris"])
            if f["bones"] != a["bone_names"]:
                err.append("lod1 has other bones")
            a["far"] = (f["tris"], f["kb"], far[1]["kb"])
        if any(abs(x - y) > 0.002 for k in a["heads"] for x, y in zip(a["heads"][k], b["heads"].get(k, (9, 9, 9)))):
            err.append("bone positions differ between GLB and FBX")
    return err, res


def main():
    names = [a for a in sys.argv[1:] if not a.startswith("--")] or CHAR + MON + list(PROJ)
    if "--probe" in sys.argv:
        return probe(names[0])
    if "--probe-plain" in sys.argv:
        return probe_plain(names[0])
    fail = 0
    for n in names:
        if n in PROJ or n in CARDS:
            err, line = check_projectile(n)
            fail += bool(err)
            print(line or n + " FAIL")
            for e in err:
                print("         ! " + e)
            continue
        err, res = check(n)
        fail += bool(err)
        if res:
            p = res[0]
            box = p["clips"].get("Idle", {}).get("idle_box", [0] * 6)
            print("%-8s %-4s tris %5d  bones %2d  glb %4d KB  fbx %4d KB  idle %.2f x %.2f x %.2f m" % (
                n, "FAIL" if err else "ok", p["tris"], p["bones"], p["kb"], res[-1]["kb"], box[1] - box[0], box[5], box[3] - box[2]) + ("  lod1 %d tris %d/%d KB" % p["far"] if "far" in p else ""))
            print("         " + "  ".join("%s %.2fs" % (c, q["seconds"]) for c, q in p["clips"].items()))
        for e in err:
            print("         ! " + e)
        if "--json" in sys.argv:
            print(json.dumps(res))
    sys.exit(1 if fail else 0)


if __name__ == "__main__":
    main()
