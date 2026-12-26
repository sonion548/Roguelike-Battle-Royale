"""Model registry. Each module registers builder functions with @model(group, name)."""
import common as C

MODELS = {}


def model(group, name, budget, lod=None, anim=False):
    """Registers a builder fn(k, lod) that fills Kit k, or returns a list of finished objects
    (root first). budget = maximum triangles; lod = also build <name>_lod1 with lod=1."""
    def deco(fn):
        MODELS[name] = dict(group=group, name=name, fn=fn, budget=budget, lod=False, anim=anim)
        if lod:
            MODELS[name + '_lod1'] = dict(group=group, name=name + '_lod1', fn=fn, budget=int(budget * 0.4), lod=True, anim=anim)
        return fn
    return deco


def build(name):
    """Builds one registered model in the current scene and returns its objects, root first."""
    m = MODELS[name]
    base = name.removesuffix('_lod1')
    k = C.Kit(base)
    res = m['fn'](k, 1 if m['lod'] else 0)
    if isinstance(res, list):
        return res
    kw = res if isinstance(res, dict) else {}
    return [k.finish(name, **kw)]


from . import camp, chests, deploy, items, nature, projectiles, structures  # noqa: E402,F401
from . import drawn  # noqa: E402,F401  (last: only what has no model yet)
