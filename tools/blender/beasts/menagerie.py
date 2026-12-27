"""All beasts by name, as modules for build_characters.py: Module("scrub_hound").build() -> builder, skeleton, clips. "<name>_true" is the true form."""
import quad  # noqa: F401  sets the paths and loads bpy
import gaits
import odd
from beast import Beast
from zoo import ZOO

ALL = list(ZOO) + list(odd.ZOO)
TRUE = ["scrub_hound", "bristle_boar", "marsh_lynx", "yap_jackal", "twin_adders", "tusk_ram", "emberhorn", "glass_panther", "stormmane", "three_jawed_wyrm"]


class Module:
    SHADING = dict(ao=0.45, up=0.12)

    def __init__(self, name):
        self.true = name.endswith("_true")
        self.name = name[:-5] if self.true else name

    def build(self):
        if self.name in odd.ZOO:
            return odd.ZOO[self.name](self.true)
        q = ZOO[self.name](self.true)
        return q.b, Beast(q.bones, q.legs), gaits.clips(q)
