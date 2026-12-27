"""Builds the playable characters, the monsters, Blackjack's projectiles and his slot machine: GLB for the web, FBX for Unity, portraits
for the menus. Characters and monsters also get <name>_lod1, a far model on the same skeleton without clips.

    tools/blender/.venv/bin/python tools/blender/build_characters.py [name ...] [--no-portraits] [--no-check]

Without names everything is rebuilt; `cards` stands for all of Blackjack's playing cards. Each model runs in its own process, so one model never depends on another.
Render any model or clip for review with characters/contact_sheet.py, check exports with characters/verify.py.
"""
import importlib
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "characters"), os.path.join(HERE, "monsters"), HERE]
CHARACTERS = ["warden", "kestrel", "cinder", "rivet", "nyx", "maren", "blackjack", "beastcaller"]
MONSTERS = ["gloop", "stalker", "spitter", "wisp", "golem", "warlord"]
PROJECTILES = ["card_spade", "card_heart", "card_club", "card_diamond", "card_crown", "card_joker", "dice", "coin", "chip", "crown", "dove", "beast_bone", "hawk", "storm_eagle"]  # characters/cards.py
DEPLOY = ["bandit", "beast_den"]  # the slot machine, characters/cards.py; the Beastcaller's things: characters/hunt.py
CARDS = re.findall(r"'(\w+)'", open(os.path.join(HERE, "..", "..", "shared", "data", "ids.js")).read().split("CARD_IDS = [")[1].split("]")[0])  # Blackjack's deck
PORTRAITS = os.path.join(HERE, "..", "..", "public", "assets", "portraits")

# clip, time, turn, look-at height or point, view height in metres, rim light
SHOTS = {
    "warden": ("Idle", 0.0, 14, (-0.02, 0, 1.28), 1.84, (0.55, 0.85, 1.0)),
    "kestrel": ("Victory", 1.55, 18, (0.07, 0, 1.26), 1.48, (1.0, 0.86, 0.55)),
    "cinder": ("Idle", 0.0, -20, 1.36, 1.44, (1.0, 0.55, 0.25)),
    "rivet": ("Idle", 0.0, -20, (0.02, 0, 1.26), 1.30, (1.0, 0.85, 0.5)),
    "nyx": ("Victory", 1.08, 14, (-0.04, 0, 1.47), 1.13, (0.75, 0.45, 1.0)),
    "maren": ("Idle", 0.0, -16, (-0.05, 0, 1.42), 1.56, (0.4, 0.95, 1.0)),
    "beastcaller": ("Idle", 0.0, 18, (0.0, 0, 1.60), 1.42, (0.70, 1.0, 0.45)),
    "blackjack": ("Idle", 0.16, 12, (0.115, 0, 1.26), 1.26, (1.0, 0.70, 0.45)),
}


def prop(name):
    import palette  # noqa: F401  loads bpy first
    import cards
    ob, b = cards.build(name)
    cards.export(ob, "projectiles" if name in PROJECTILES else "cards" if name in CARDS else "deploy", name)
    print("%-12s %d triangles" % (name, sum(b.report().values())))


def one(name, portraits):
    if name in PROJECTILES + DEPLOY + CARDS:
        return prop(name)
    import stage
    ob, arm, acts, b, skel = stage.assemble(name, importlib.import_module(name))
    if name in SHOTS and portraits:
        clip, t, turn, z, size, rim = SHOTS[name]
        stage.portrait(ob, arm, acts, os.path.join(PORTRAITS, name + ".png"), clip, t, turn, z if isinstance(z, tuple) else (0, 0, z), size, rim=rim)
        # rendering leaves rounding differences in the scene: start again, so that the files do not depend on --no-portraits
        ob, arm, acts, b, skel = stage.assemble(name, sys.modules[name])
    group = "characters" if name in CHARACTERS else "monsters"
    # one process per file set: exporting turns the rig, so the far model is assembled again
    for p in stage.export(name, group, ob, arm, acts):
        print("%-9s %s %d KB" % (name, os.path.relpath(p, os.path.join(HERE, "..", "..")), os.path.getsize(p) // 1024))
    ob, arm, acts, b, skel = stage.assemble(name, sys.modules[name])
    for p in stage.export_far(name, group, ob, arm):
        print("%-9s %s %d KB" % (name, os.path.relpath(p, os.path.join(HERE, "..", "..")), os.path.getsize(p) // 1024))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    if "--one" in flags:
        return one(args[0], "--no-portraits" not in flags)
    every = CHARACTERS + MONSTERS + PROJECTILES + DEPLOY + CARDS
    names = CARDS if args == ["cards"] else args or every
    bad = [n for n in names if n not in every]
    if bad:
        sys.exit("unknown model: %s (choose from %s)" % (", ".join(bad), ", ".join(every)))
    for n in names:
        subprocess.run([sys.executable, os.path.abspath(__file__), "--one", n, *sorted(flags)], check=True)
    if "--no-check" not in flags:
        sys.exit(subprocess.run([sys.executable, os.path.join(HERE, "characters", "verify.py"), *names]).returncode)


main()
