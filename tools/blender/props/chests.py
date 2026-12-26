"""Three chest tiers. Node <name> is the body, child node `Lid` swings on the back edge."""
import math

import bpy
import common as C
from mathutils import Vector
from . import model


def _arc(d, h, e, seg):
    """Lid profile from the hinge (y = 0) to the front (y = -d); e grows it outwards."""
    return [(-d / 2 + (d / 2 + e) * math.cos(math.pi * i / seg), (h + e) * math.sin(math.pi * i / seg) ** 0.8 if 0 < i < seg else 0.0) for i in range(seg + 1)]


def arc_shell(w, d, h, t, seg, color, inner, shade=0.5):
    """Hollow half-barrel lid along X. The first `seg` faces are the outside."""
    a, b, m = _arc(d, h, 0, seg), _arc(d, h, -t, seg), seg + 1
    v = [(-w / 2, y, z) for y, z in a] + [(w / 2, y, z) for y, z in a] + [(-w / 2 + t, y, z) for y, z in b] + [(w / 2 - t, y, z) for y, z in b]
    A, B, D, E = 0, m, 2 * m, 3 * m
    f = [(A + i, B + i, B + i + 1, A + i + 1) for i in range(seg)]
    f += [tuple(A + i for i in range(m)), tuple(B + i for i in reversed(range(m)))]
    f += [(A, D, E, B), (A + seg, B + seg, E + seg, D + seg), (A, A + seg, D + seg, D), (B, E, E + seg, B + seg)]
    k = len(f)
    f += [(D + i, D + i + 1, E + i + 1, E + i) for i in range(seg)] + [tuple(D + i for i in reversed(range(m))), tuple(E + i for i in range(m))]
    p = C.Part(v, [q[::-1] for q in f], color, shade)
    for i in range(k, len(f)):
        p.c[i], p.s[i] = inner, [0.35] * len(p.f[i])
    return p


def band(x, w, d, h, t, seg, color, shade=0.55, under=False):
    """Metal strap over the lid; under = also close the inside (straps that overhang the end)."""
    o, n, m = _arc(d, h, t, seg), _arc(d, h, -0.01, seg), seg + 1
    v = [(x + s * w / 2, y, z) for s in (-1, 1) for y, z in o + n]
    N, f = 2 * m, []
    for i in range(seg):
        f += [(i, N + i, N + i + 1, i + 1), (i + 1, m + i + 1, m + i, i), (N + i, N + m + i, N + m + i + 1, N + i + 1)]
    f += [(0, m, N + m, N), (seg, N + seg, N + m + seg, m + seg)]
    if under:
        f += [(m + i, m + i + 1, N + m + i + 1, N + m + i) for i in range(seg)]
    p = C.Part(v, [q[::-1] for q in f], color, shade)
    for i in range(seg):
        for j in (1, 2):
            p.s[3 * i + j] = [shade - 0.15] * 4
    return p


def body(k, w, d, h, t, color, z0=0.0):
    """Open box with walls of thickness t."""
    for s in (-1, 1):
        k.add(C.box((w, t, h), color).move(0, s * (d / 2 - t / 2), z0 + h / 2))
        k.add(C.box((t, d - 2 * t, h), color).drop('+y', '-y').move(s * (w / 2 - t / 2), 0, z0 + h / 2))
    k.add(C.box((w - 0.02, d - 0.02, 0.06), color, shade=0.3).move(0, 0, z0 + 0.03))


def loot(k, w, d, z, n, gem=False):
    """Heap of coins and gems filling the chest."""
    r = k.r
    k.add(C.box((w, d, 0.02), 'gold', shade=0.4).drop('-z', '+x', '-x', '+y', '-y').move(0, 0, z - 0.05))
    k.add(C.lathe([(1.0, 0), (0.72, 0.09), (0.3, 0.16), (0, 0.18)], 9, 'gold', cap0=False, shade=0.55).scale(w / 2 * 0.96, d / 2 * 0.94, 1).jshade(r, 0.14).move(0, 0, z - 0.07))
    for i in range(n):
        a, q = i * 2.4 + r.uniform(-.3, .3), math.sqrt((i + 0.7) / n) * 0.9
        x, y = q * math.cos(a) * w / 2 * 0.8, q * math.sin(a) * d / 2 * 0.74
        zz = z + 0.10 * (1 - q)
        if gem and i % 3 == 0:
            k.add(C.lathe([(0, -0.05), (0.07, 0.02), (0.045, 0.07)], 5, ('e_cyan', 'e_magenta', 'e_green')[(i // 3) % 3]).rot(r.uniform(-30, 30), r.uniform(-30, 30), 0).move(x, y, zz + 0.03))
        else:
            k.add(C.lathe([(0.065, 0), (0.065, 0.022)], 6, 'gold', cap0=False, shade=0.72).rot(r.uniform(-28, 28), r.uniform(-28, 28), 0).move(x, y, zz))


def finish(k, l, name, hinge, foot=0.86, angle=-108, ao=0.55):
    """Body + Lid objects and the 20-frame `Open` clip (30 fps) with a small overshoot. The body
    narrows to `foot` at the ground, which gives the chests their heavy, hand-made stance."""
    for p in k.parts:
        p.map(lambda q: Vector((q.x * (s := C.lerp(foot, 1.0, min(1, max(0, q.z / hinge.z)) ** 0.8)), q.y * s, q.z)))
    base = k.finish(name, ao=ao, ao_dist=0.5)
    lid = l.finish('Lid', origin=hinge, parent=base, ao=ao, ao_dist=0.4, ground=False)
    act = bpy.data.actions.new('Open')
    lid.animation_data_create().action = act
    for f, q in ((0, 0), (3, 3), (12, angle * 1.08), (16, angle * 0.97), (20, angle)):
        lid.rotation_euler = (math.radians(q), 0, 0)
        lid.keyframe_insert('rotation_euler', frame=f)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, 20
    bpy.context.scene.frame_set(0)
    return [base, lid]


@model('chests', 'chest_small', 1500, anim=True)
def chest_small(k, lod):
    r = k.r
    W, D, H, T = 1.06, 0.7, 0.46, 0.07
    z0 = 0.05
    body(k, W, D, H, T, 'wood_dark', z0)
    for a, wid, dep in ((0, W, D), (180, W, D), (90, D, W), (270, D, W)):        # boards
        for i in range(2):
            k.add(C.brick(wid - 0.03, 0.04, 0.205, 'wood', 0.02).shade(0.5 + r.uniform(-.09, .09)).move(0, -dep / 2 - 0.008, z0 + 0.125 + i * 0.22).rot(0, 0, a))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.beam(0.14, 0.14, H + 0.057, 'wood_dark', 0.03, True).move(sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), 0))
        k.add(C.brick(0.1, 0.05, H + 0.01, 'iron', 0.015).move(sx * 0.26, -D / 2 - 0.035, z0 + H / 2))
        for z in (0.12, 0.4):
            k.add(C.lathe([(0.035, 0), (0, 0.025)], 5, 'steel', cap0=False, shade=0.7).rot(90, 0, 0).move(sx * 0.26, -D / 2 - 0.058, z))
        k.add(C.torus(0.1, 0.024, 6, 4, 'rope', 180).rot(90, 0, 90).rot(0, 180, 0).move(sx * (W / 2 + 0.03), 0, 0.36))
    loot(k, W - 2 * T, D - 2 * T, z0 + H - 0.06, 8)
    l = C.Kit('lid_s')
    hinge = Vector((0, D / 2, z0 + H + 0.005))
    lw, ld, lh = W + 0.05, D + 0.05, 0.31
    p = arc_shell(lw, ld, lh, 0.05, 6, 'wood', 'wood_dark')
    for i in range(6):
        p.s[i] = [0.5 + r.uniform(-0.1, 0.1)] * 4
    l.add(p)
    for x in (-0.26, 0.26):
        l.add(band(x, 0.1, ld, lh, 0.025, 6, 'iron'))
    for s in (-1, 1):
        l.add(band(s * (lw / 2 - 0.02), 0.08, ld, lh, 0.03, 6, 'wood_dark', 0.5, True))
    l.add(C.brick(0.22, 0.05, 0.26, 'brass', 0.03).move(0, -ld - 0.02, 0.0), C.box((0.045, 0.03, 0.09), 'coal', shade=0.2).drop('+y').move(0, -ld - 0.05, -0.02))
    for q in l.parts:
        q.move(0, 0.025, 0).move(*hinge)
    return finish(k, l, 'chest_small', hinge)


@model('chests', 'chest_large', 1500, anim=True)
def chest_large(k, lod):
    r = k.r
    W, D, H, T = 1.34, 0.84, 0.56, 0.08
    z0 = 0.1
    body(k, W, D, H, T, 'cloth_navy', z0)
    for a, wid, dep, m in ((0, W, D, 3), (180, W, D, 3), (90, D, W, 2), (270, D, W, 2)):      # painted panels
        for i in range(m):
            pw = (wid - 0.18) / m
            k.add(C.brick(pw - 0.05, 0.05, H - 0.2, 'cloth_blue', 0.035).move((i - (m - 1) / 2) * pw, -dep / 2 - 0.01, z0 + H / 2).rot(0, 0, a))
        for z in (z0 + 0.05, z0 + H - 0.05):
            k.add(C.brick(wid - 0.05, 0.07, 0.1, 'silver', 0.025).move(0, -dep / 2 - 0.02, z).rot(0, 0, a))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.add(C.beam(0.18, 0.18, H + 0.06, 'steel', 0.045, True).move(sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), 0.08))
            k.add(C.lathe([(0.07, 0), (0.12, 0.05), (0.09, 0.12)], 6, 'brass').move(sx * (W / 2 - 0.02), sy * (D / 2 - 0.02), 0))
        k.add(C.torus(0.12, 0.028, 6, 4, 'brass', 180).rot(90, 0, 90).rot(0, 180, 0).move(sx * (W / 2 + 0.06), 0, 0.46))
        k.add(C.lathe([(0.075, 0), (0.075, 0.02), (0, 0.07)], 6, 'e_cyan', cap0=False).rot(90, 0, 0).move(sx * 0.385, -D / 2 - 0.03, z0 + H / 2))
    loot(k, W - 2 * T, D - 2 * T, z0 + H - 0.06, 12, True)
    l = C.Kit('lid_l')
    hinge = Vector((0, D / 2, z0 + H + 0.005))
    lw, ld, lh = W + 0.06, D + 0.06, 0.40
    l.add(arc_shell(lw, ld, lh, 0.06, 6, 'cloth_blue', 'cloth_navy', 0.55))
    for x in (-0.4, 0.4):
        l.add(band(x, 0.13, ld, lh, 0.035, 6, 'silver'))
    l.add(band(0, 0.09, ld, lh, 0.03, 6, 'brass'))
    for s in (-1, 1):
        l.add(band(s * (lw / 2 - 0.03), 0.12, ld, lh, 0.045, 6, 'steel', under=True))
    l.add(C.brick(lw, 0.07, 0.09, 'silver', 0.02).move(0, -ld - 0.005, 0.05))
    l.add(C.extrude([(-0.15, 0.16), (-0.15, -0.06), (0, -0.2), (0.15, -0.06), (0.15, 0.16)], 0.08, 'brass', bevel=0.16).move(0, -ld - 0.05, 0.02))
    l.add(C.lathe([(0.075, 0), (0.07, 0.03), (0, 0.07)], 6, 'e_cyan', cap0=False).rot(90, 0, 0).move(0, -ld - 0.085, 0.02))
    for q in l.parts:
        q.move(0, 0.03, 0).move(*hinge)
    return finish(k, l, 'chest_large', hinge)


@model('chests', 'chest_legendary', 1500, anim=True)
def chest_legendary(k, lod):
    r = k.r
    W, D, H, T = 1.32, 0.84, 0.56, 0.08
    z0 = 0.17
    k.add(C.lathe([(0.92, 0), (0.92, 0.07), (0.82, 0.12)], 8, 'stone_dark', phase=math.pi / 8, cap0=False).scale(1, 0.72, 1), C.lathe([(0.80, 0.12), (0.78, 0.17)], 8, 'gold', phase=math.pi / 8, cap0=False).scale(1, 0.72, 1))
    body(k, W, D, H, T, 'cloth_purple', z0)
    for a, wid, dep in ((0, W, D), (180, W, D), (90, D, W), (270, D, W)):
        for z in (z0 + 0.05, z0 + H - 0.05):
            k.add(C.brick(wid - 0.05, 0.08, 0.11, 'gold', 0.03).move(0, -dep / 2 - 0.02, z).rot(0, 0, a))
        for s in (-1, 1):                                          # chevrons
            pts = [(-0.05, -0.13), (0.0, -0.13), (0.09, 0.0), (0.0, 0.13), (-0.05, 0.13), (0.04, 0.0)]
            q = C.extrude([(x * s, z) for x, z in (pts if s > 0 else pts[::-1])], 0.04, 'gold', shade=0.62).drop('+y')
            for off in ((0.3, 0.44) if a in (0, 180) else (0.16,)):
                k.add(q.copy().move(s * off, -dep / 2 - 0.015, z0 + H / 2).rot(0, 0, a))
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = Vector((sx * (W / 2 - 0.01), sy * (D / 2 - 0.01), 0))
            k.add(C.beam(0.19, 0.19, H + 0.05, 'gold', 0.05, True).move(c.x, c.y, z0 - 0.02))
            k.add(C.tube([c + Vector((0, 0, 0.3)), c + Vector((sx * .13, sy * .09, 0.2)), c + Vector((sx * .22, sy * .15, 0.06)), c + Vector((sx * .16, sy * .1, 0.0))], [0.09, 0.085, 0.06, 0.0], 5, 'gold'))   # claw feet
    loot(k, W - 2 * T, D - 2 * T, z0 + H - 0.05, 11, True)
    l = C.Kit('lid_g')
    hinge = Vector((0, D / 2, z0 + H + 0.005))
    lw, ld, lh = W + 0.06, D + 0.06, 0.40
    l.add(arc_shell(lw, ld, lh, 0.06, 6, 'cloth_purple', 'cloth_crimson', 0.55))
    for x in (-0.36, 0.36):
        l.add(band(x, 0.12, ld, lh, 0.04, 6, 'gold'))
    for s in (-1, 1):
        l.add(band(s * (lw / 2 - 0.03), 0.13, ld, lh, 0.05, 6, 'gold', under=True))
        for q0, z in ((0.5, 0.16), (0.42, 0.30)):                  # swept wings
            w = [(0.0, -0.06), (q0 * 0.55, 0.0), (q0, 0.18 + z * 0.6), (q0 * 0.45, 0.14), (0.0, 0.10)]
            w = [(s * x, zz) for x, zz in (w if s > 0 else w[::-1])]
            l.add(C.extrude(w, 0.06, 'gold', bevel=0.12, shade=0.6).rot(-14 - 40 * z, 0, 0).move(s * 0.13, -ld - 0.03 + z * 0.2, 0.04 + z * 0.3))
        for i, (y, h, a) in enumerate(((-0.24, 0.30, 16), (-ld / 2, 0.42, 10), (-ld + 0.24, 0.30, 16))):   # crystal crest
            l.add(C.crystal(0.065 + 0.02 * (i == 1), h, 5, 'e_violet', 0.45).shade(0.12).jshade(r, 0.08).grad(0, h, 0, 0.42).rot(0, s * a, 0).move(s * 0.13 * (1 if i != 1 else 0.8), y, lh * (0.95 if i == 1 else 0.84)))
    l.add(C.brick(lw, 0.08, 0.1, 'gold', 0.025).move(0, -ld - 0.005, 0.05))
    l.add(C.extrude([(0.17 * math.cos(math.radians(a)), 0.2 * math.sin(math.radians(a))) for a in range(0, 360, 60)], 0.1, 'gold', bevel=0.2).move(0, -ld - 0.05, 0.05))
    l.add(C.lathe([(0.10, 0), (0.095, 0.03), (0.04, 0.09), (0, 0.09)], 6, 'e_magenta', cap0=False).scale(1, 1.2, 1).rot(90, 0, 0).move(0, -ld - 0.1, 0.05))
    for q in l.parts:
        q.move(0, 0.03, 0).move(*hinge)
    return finish(k, l, 'chest_legendary', hinge, 1.0)
