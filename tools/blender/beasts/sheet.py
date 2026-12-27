"""Frames of clips straight from the scripts, side view: sheet.py out.png <beast> [Run Attack1 Death] [n=6] [px=220] [w=2.4] [turn=60]"""
import sys

import quad  # noqa: F401
import stage
import rig
from palette import C
import menagerie

args = sys.argv[1:]
out, name = args[:2]
opt = dict(a.split("=") for a in args[2:] if "=" in a)
want = [a for a in args[2:] if "=" not in a] or ["Idle", "Run", "Attack1", "Hit", "Death"]
n = int(opt.get("n", 6))
C.reset()
ob, arm, acts, b, skel = stage.assemble(name, menagerie.Module(name))
shots = []
for c in want:
    T = acts[c].frame_range[1] / rig.FPS
    shots += [(c, T * i / (n if acts[c].use_cyclic else n - 1), float(opt.get("turn", 60))) for i in range(n)]
w = float(opt.get("w", 2.4))
stage.sheet(ob, arm, acts, shots, out, cols=n, cell=(w, w * .8), px=int(opt.get("px", 220)), samples=6)
