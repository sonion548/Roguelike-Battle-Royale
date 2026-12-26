"""Colour names used by the character and monster scripts, mapped to the game's shared palette.

The palette itself (ramps, texture, material) lives in ../common.py; this file only gives the ramps
costume-friendly names so a redesign can swap a colour in one place.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import common as C  # noqa: E402

ALIAS = {
    "skin_fair": "skin_2", "skin_light": "skin_1", "skin_tan": "skin_3", "skin_brown": "skin_4", "skin_dark": "skin_5",
    "skin_sea": "scale_teal", "skin_ash": "coal", "steel": "steel", "iron": "iron", "gold": "gold", "copper": "copper",
    "bronze": "bronze", "brass": "brass", "teal": "cloth_teal", "navy": "cloth_navy", "blue": "cloth_blue",
    "crimson": "cloth_red", "wine": "cloth_crimson", "orange": "cloth_orange", "mustard": "cloth_yellow",
    "cream": "cloth_cream", "forest": "cloth_green", "purple": "cloth_purple", "magenta": "cloth_pink",
    "rust": "terracotta", "leather": "leather", "darkleather": "leather_dark", "charcoal": "cloth_black",
    "ink": "black", "coral": "flesh", "slime": "slime_green", "hide": "fur_brown", "hair_grey": "hair_white",
    "hair_red": "hair_red",
}


def cell(name):
    return ALIAS.get(name, name)


def uv(name, shade, jitter=0.0):
    u, v = C.uv(cell(name), shade)
    return u, v + jitter * 1.6 / 256  # tiny spread inside the cell keeps UV triangles non-degenerate


def is_glow(name):
    return cell(name) in C.EMISSIVE
