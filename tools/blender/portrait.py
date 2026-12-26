"""Only the menu portrait of one character, without exporting models: portrait.py <name> [out.png]"""
import importlib
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "characters"), HERE]
import stage  # noqa: E402

src = open(os.path.join(HERE, "build_characters.py")).read()
SHOTS = eval(re.search(r"^SHOTS = (\{.*?^\})", src, re.S | re.M).group(1))
name = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "..", "public", "assets", "portraits", name + ".png")
ob, arm, acts, b, skel = stage.assemble(name, importlib.import_module(name))
clip, t, turn, z, size, rim = SHOTS[name]
stage.portrait(ob, arm, acts, os.path.abspath(out), clip, t, turn, z if isinstance(z, tuple) else (0, 0, z), size, rim=rim)
