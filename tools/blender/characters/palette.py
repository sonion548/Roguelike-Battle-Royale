"""Shared gradient palette for every character and monster.

One 256x256 texture holds 16 columns x 4 rows of vertical colour ramps (shadow -> base -> light).
A face picks a ramp with U and a brightness with V, so gradients, baked occlusion and painted edge
highlights all come out of plain UVs and one material. The emission texture has the same layout and
is black except for the glowing ramps.
"""
import os
import struct
import zlib

SIZE = 256
COLS, ROWS = 16, 4
CELL_W, CELL_H = SIZE // COLS, SIZE // ROWS
PAD = 4  # texels kept clear at the ends of a ramp

# name: (shadow, base, light) as sRGB hex, optional 4th value = emission strength 0..1
RAMPS = {
    # skin
    "skin_fair": ("8a4a4a", "e8ab86", "ffe0bf"),
    "skin_tan": ("74372f", "cf8a5c", "f6c28d"),
    "skin_dark": ("3b1f28", "8c5238", "c98a5a"),
    "skin_sea": ("1f4f66", "58b0a6", "b0ecd0"),
    "skin_ash": ("241a26", "55424a", "927676"),
    "skin_pale": ("5c4a70", "c9a8b4", "f3ddda"),
    # metal
    "steel": ("38405c", "8d9bb0", "e8f1f5"),
    "iron": ("1b1c2e", "474d63", "8d98ab"),
    "gold": ("7a3a1c", "e0a02c", "ffeb8f"),
    "copper": ("57231f", "bd6236", "f5b27a"),
    "bronze": ("40281f", "9a6a34", "e2bb70"),
    # cloth and leather
    "teal": ("0f3a4c", "1f8a8c", "6fd8bd"),
    "navy": ("15183a", "2f447f", "6b8fc9"),
    "crimson": ("4a1030", "bb2a3a", "f27457"),
    "orange": ("7f2c1c", "ee7a22", "ffc35c"),
    "mustard": ("74431a", "e3ab2f", "ffe27a"),
    "cream": ("8a6a5e", "ead7b0", "fff8e0"),
    "forest": ("16342f", "3f7a42", "9cc661"),
    "purple": ("231741", "573a92", "a583d8"),
    "magenta": ("4e1147", "c42f7c", "ff86a4"),
    "rust": ("421c1f", "a44b2a", "e4935a"),
    "leather": ("33191c", "7a4a2f", "c18a58"),
    "darkleather": ("1b1220", "44303a", "80625c"),
    "charcoal": ("0f0d1a", "2b2938", "5c5a6e"),
    "white": ("8791b5", "e2e7ee", "ffffff"),
    "ink": ("07060c", "14111c", "2e2a3a"),
    # nature
    "moss": ("20391f", "5d8a35", "b4cf5a"),
    "stone": ("363a4a", "7f8488", "c4c8bb"),
    "darkstone": ("22222f", "50535f", "888d90"),
    "wood": ("3c1f1b", "8a5733", "cf9a5b"),
    "coral": ("7d2247", "f0665e", "ffc09a"),
    "bone": ("7a5c50", "dfcba0", "fff5d6"),
    "slime": ("0f5a45", "3fc55e", "c6f77a"),
    "slimedeep": ("0a3d45", "1c8f68", "58d889"),
    "hide": ("2a1a36", "6a4468", "b98698"),
    "hidepale": ("6b4a62", "c79a94", "f5d9bd"),
    "water": ("124a8c", "2f9fdc", "a5f0f2"),
    "leaf": ("174332", "3a9a4c", "b0e060"),
    "petal": ("5e1254", "d0417a", "ffa694"),
    "scarlet": ("4b0d22", "d93a2b", "ff9a55"),
    "hair_red": ("5a1a1a", "d4541f", "ffab4a"),
    "hair_brown": ("24141a", "60382a", "a8714a"),
    "hair_grey": ("4a4c60", "aeb2b8", "f0efe6"),
    "hair_black": ("0b0a16", "241f36", "54507a"),
    # glowing
    "e_fire": ("d02a08", "ff7a18", "ffe27a", 1.0),
    "e_cyan": ("0a7ed0", "30dcff", "dcffff", 1.0),
    "e_violet": ("7a1ed0", "c558ff", "f8dcff", 1.0),
    "e_gold": ("d87808", "ffc72e", "fff6c0", 1.0),
    "e_green": ("1fa53c", "8cff4a", "f0ffc0", 1.0),
    "e_water": ("145fb8", "2aa8e6", "b4fbff", 0.35),
    "e_red": ("a80a18", "ff3a2a", "ffc08a", 1.0),
    "e_slime": ("18a050", "7af060", "f0ffb0", 0.45),
}
INDEX = {name: i for i, name in enumerate(RAMPS)}
assert len(RAMPS) <= COLS * ROWS


def _hex(h):
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def _ramp(entry, t):
    lo, mid, hi = (_hex(h) for h in entry[:3])
    a, b, f = (lo, mid, t * 2) if t < 0.5 else (mid, hi, t * 2 - 1)
    return [a[i] + (b[i] - a[i]) * f for i in range(3)]


def uv(name, shade, jitter=0.0):
    """UV (Blender convention, V up) of a ramp at brightness `shade` 0..1."""
    i = INDEX[name]
    col, row = i % COLS, i // COLS
    shade = min(1.0, max(0.0, shade))
    u = (col + 0.5 + jitter * 0.3) / COLS
    y = row * CELL_H + PAD + (1 - shade) * (CELL_H - 2 * PAD)  # light end at the top of the cell
    return u, 1 - y / SIZE


def write_png(path, rows):
    raw = b"".join(b"\0" + bytes(r) for r in rows)

    def chunk(tag, data):
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def write(folder):
    """Write char_palette.png and char_palette_emit.png, return their paths."""
    entries = list(RAMPS.values())
    base, emit = [], []
    for y in range(SIZE):
        row, ty = y // CELL_H, y % CELL_H
        t = 1 - min(1.0, max(0.0, (ty + 0.5 - PAD) / (CELL_H - 2 * PAD)))
        rb, re = [], []
        for col in range(COLS):
            i = row * COLS + col
            e = entries[i] if i < len(entries) else ("808080", "808080", "808080")
            c = _ramp(e, t)
            k = e[3] if len(e) > 3 else 0.0
            rb += [round(v) for v in c] * CELL_W
            re += [round(v * k) for v in c] * CELL_W
        base.append(rb)
        emit.append(re)
    paths = [os.path.join(folder, n) for n in ("char_palette.png", "char_palette_emit.png")]
    write_png(paths[0], base)
    write_png(paths[1], emit)
    return paths
