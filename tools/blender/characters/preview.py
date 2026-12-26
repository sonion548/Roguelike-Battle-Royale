"""Development previews: preview.py <name> <out.png> [turn|clip:t,t,..@rot ...]"""
import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "monsters")]
import stage  # noqa: E402


def main():
    name, out, specs = sys.argv[1], sys.argv[2], sys.argv[3:] or ["turn"]
    t0 = time.time()
    mod = importlib.import_module(name)
    ob, arm, acts, b, skel = stage.assemble(name, mod)
    print("tris", len(ob.data.polygons), dict(sorted(b.report().items(), key=lambda t: -t[1])), "bones", len(arm.data.bones))
    print("dims", [round(x, 2) for x in ob.dimensions], "build s", round(time.time() - t0, 1))
    focus = None
    shots, cols, cell, px = [], None, getattr(mod, "CELL", (1.7, 2.35)), 300
    for s in specs:
        if s.startswith("cols="):
            cols = int(s[5:])
        elif s.startswith("px="):
            px = int(s[3:])
        elif s.startswith("cell="):
            cell = tuple(float(x) for x in s[5:].split(","))
        elif s.startswith("focus="):
            focus = float(s[6:])
        elif s == "turn":
            shots += [(None, 0, r) for r in (0, 40, 90, 180, 220)]
        else:
            c, _, rot = s.partition("@")
            c, _, ts = c.partition(":")
            clip = None if c == "rest" else c
            for t in (ts or "0").split(","):
                shots.append((clip, float(t), float(rot or 30)))
    stage.sheet(ob, arm, acts, shots, out, cols or min(5, len(shots)), cell, px, focus=focus)
    print("done", round(time.time() - t0, 1))


main()
