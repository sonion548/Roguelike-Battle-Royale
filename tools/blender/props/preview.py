"""Contact sheet of a single model for reviews. Any face seen from behind shows up in magenta.
Top row: views from the front, side and back (chests: closed, open, side, back). Bottom row: the
LOD, then the model next to a 1.8 m figure as large as it appears on a 1080p screen from two
distances: max(10 m, 5.5 x its size) and 2.5 times that."""
import math

import bpy
import common as C
from mathutils import Vector
from . import MODELS, build

RES = (1300, 800)


def show_backfaces():
    nt = C.material().node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    geo, mix, em = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (1, 0, 1, 1)
    path, both = nt.nodes.new('ShaderNodeLightPath'), nt.nodes.new('ShaderNodeMath')
    both.operation = 'MULTIPLY'                                   # camera rays only, so it lights nothing
    nt.links.new(geo.outputs['Backfacing'], both.inputs[0])
    nt.links.new(path.outputs['Is Camera Ray'], both.inputs[1])
    nt.links.new(both.outputs[0], mix.inputs[0])
    nt.links.new(bsdf.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def copy(objs, yaw, open_lid=False):
    """Linked copy of a hierarchy; returns its root."""
    new = {}
    for o in objs:
        c = o.copy()
        c.animation_data_clear()
        bpy.context.scene.collection.objects.link(c)
        new[o] = c
    for o, c in new.items():
        if o.parent in new:
            c.parent = new[o.parent]
            if open_lid and c.name.startswith('Lid'):
                c.rotation_euler.x = math.radians(-108)
    root = new[objs[0]]
    root.rotation_euler.z = math.radians(yaw)
    return root


def person():
    """Plain 1.8 m figure for scale."""
    k = C.Kit('person')
    k.add(C.lathe([(0.16, 0), (0.2, 0.8), (0.27, 1.3), (0.12, 1.48)], 8, 'ash'), C.ico(0.17, 1, 'ash').move(0, 0, 1.63))
    return k.finish('_person')


def sheet(name, out, samples=6):
    C.reset()
    objs = build(name)
    show_backfaces()
    s = C.stats(objs)
    lo, hi = Vector(s['min']), Vector(s['max'])
    fly = MODELS[name]['group'] == 'projectiles' or name in ('drone', 'drop_glider')
    if fly:
        lo, hi = lo - Vector((0, 0, lo.z)), hi - Vector((0, 0, lo.z))
    lift = -s['min'][2] if fly else 0
    rad = max(math.hypot(x, y) for x in (lo.x, hi.x) for y in (lo.y, hi.y))
    h = max(hi.z, 0.2)
    el = math.radians(20)
    anim = MODELS[name]['anim']
    yaws = [(-32, False), (-32, True), (75, False), (148, False)] if anim else [(-32, False), (62, False), (148, False)]
    step = rad * 2.1 + 0.05
    tall = h * math.cos(el) + 2 * rad * math.sin(el)
    width = step * len(yaws)
    ortho = max(width * 1.04, tall * 1.5 * RES[0] / RES[1])      # two rows: views, then LOD and sizes
    for i, (yaw, lid) in enumerate(yaws):
        copy(objs, yaw, lid).location = ((i - (len(yaws) - 1) / 2) * max(step, ortho / len(yaws) * 0.92), 0, lift)
    px = ortho / RES[0]                                          # metres per pixel in this picture
    low = ortho * RES[1] / RES[0] * 0.30                         # screen height left for the second row
    y = -low / math.sin(el) - rad * 0.6
    x = -ortho * 0.30
    if name + '_lod1' in MODELS:
        l = build(name + '_lod1')[0]
        f = min(1.0, low * 0.95 / tall)
        l.scale = (f, f, f)
        l.location = (x, y, lift * f)
        l.rotation_euler.z = math.radians(-32)
        x += rad * f + ortho * 0.12
    d0 = max(10, 5.5 * max(h, rad))
    figure = person()
    for dist in (d0, d0 * 2.5):                                  # 1080p, 60 degree vertical field of view
        k = 1080 / (2 * dist * math.tan(math.radians(30))) * px
        c = copy(objs, -32)
        c.scale = (k, k, k)
        c.location = (x + rad * k, y, lift * k)
        p = copy([figure], 0)
        p.scale = (k, k, k)
        p.location = (x + (2 * rad + 0.5) * k, y, 0)
        x += (2 * rad + 1.0) * k + ortho * 0.05
    figure.hide_render = True
    for o in objs:
        o.hide_render = True
    d = 400
    zc = tall * 0.5 - rad * math.sin(el) - low * 0.62
    up = Vector((0, 0, zc / math.cos(el)))
    C.render(out, up + Vector((0, -d * math.cos(el), d * math.sin(el))), up, res=RES, samples=samples, ortho=ortho, ground='stone_pale', sun=(-0.6, -0.55, 0.95), sun_power=2.9, sky=(0.62, 0.74, 0.92))
