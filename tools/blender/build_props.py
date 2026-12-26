"""Regenerates props, chests, deployables and projectiles (GLB + FBX) and the shared palette.

    tools/blender/.venv/bin/python tools/blender/build_props.py [name ...]
    tools/blender/.venv/bin/python tools/blender/build_props.py --list
    tools/blender/.venv/bin/python tools/blender/build_props.py --render NAME [out.png]
        contact sheet of one model (front, side, back, LOD, true gameplay sizes); exports nothing
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from props import MODELS, build  # noqa: E402


def main(names):
    if names == ['--list']:
        print('\n'.join(MODELS))
        return 0
    if names[:1] == ['--render']:
        from props.preview import sheet
        name = names[1]
        if name not in MODELS:
            print('unknown model:', name, file=sys.stderr)
            return 2
        out = os.path.abspath(names[2]) if len(names) > 2 else os.path.join(tempfile.gettempdir(), name + '.png')
        sheet(name, out)
        print('RENDER', out)
        return 0
    unknown = [n for n in names if n not in MODELS]
    if unknown:
        print('unknown model(s):', ', '.join(unknown), file=sys.stderr)
        return 2
    C.write_palette()
    bad = 0
    for name in names or MODELS:
        m = MODELS[name]
        C.reset()
        objs = build(name)
        s = C.stats()
        C.export_all(objs[:1], m['group'], name, anim=m['anim'])
        over = s['tris'] > m['budget']
        bad += over or s['ngons'] or s['degenerate']
        print('MODEL %-11s %-22s %5d tris  budget %5d%s  min %s max %s' % (m['group'], name, s['tris'], m['budget'], ' OVER' if over else '', s['min'], s['max']))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
