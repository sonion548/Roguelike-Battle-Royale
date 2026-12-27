"""One icon for each of the 672 upgrades: python tools/icons/build.py [preview.png character]
Run with tools/blender/.venv/bin/python (needs shapely, and pillow for the preview).
motifs.txt holds the pictures, upgrades.txt says which ones an upgrade uses. The 45 card pictures come from Blackjack's card models.
Writes unity/Assets/Scripts/UI/UpgradeGlyphs.cs. Every part gets a shadow, a light edge and one dark outline here, so all icons match."""
import json, math, os, re, subprocess, sys
from shapely import affinity as A
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
sys.path[:0] = [os.path.join(ROOT, "tools", "blender"), os.path.join(ROOT, "tools", "blender", "characters")]
import bpy  # noqa: F401
import cards  # noqa: F401, loads cardart
import cardart
import common

INK = "14202a"
#          shadow    base      light
COL = {"k": ("0e161e", "22303c", "44566a"), "w": ("c4b49a", "f6ecd4", "ffffff"), "r": ("9c1c34", "e2404a", "ff8c78"), "o": ("c24a14", "ff8a2a", "ffc268"),
       "y": ("c07a14", "ffc53a", "fff0a0"), "e": ("ffae2c", "ffe25a", "fffbd0"), "g": ("1e7c50", "46c46c", "a8f090"), "t": ("0f6e74", "2ab4aa", "8cf0dc"),
       "b": ("1f4cae", "3f8cf0", "98d0ff"), "s": ("2a94d4", "6cd6fa", "d4f8ff"), "v": ("5430a4", "9a62ec", "d4a8ff"), "m": ("a83a78", "f07cae", "ffc4dc"),
       "h": ("24160e", "4c3020", "8a6040"), "n": ("5c3420", "a0643a", "dca068"), "i": ("54627a", "94a6ba", "d6e2ee"), "l": ("8c9cb0", "c8d4e0", "ffffff"), "d": ("26303e", "48586c", "7c90a8"),
       "u": ("a4c4e4", "e2f2ff", "ffffff")}


LINES = {v[i] for v in COL.values() for i in (0, 2)}  # shadows and light edges need fewer points


def smooth(pts, closed):
    n, out = len(pts), []
    if n < 3:
        return pts
    at = (lambda i: pts[i % n]) if closed else (lambda i: pts[max(0, min(n - 1, i))])
    for i in range(n if closed else n - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        for k in range(6):
            t = k / 6
            out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return out if closed else out + [pts[-1]]


def taper(w, pts):
    pts = smooth(pts, False)
    n = len(pts) - 1
    return unary_union([unary_union([Point(p).buffer(max(0.12, w / 2 * (1 - i / n) + 0.12 * i / n), 6), Point(q).buffer(max(0.12, w / 2 * (1 - (i + 1) / n)), 6)]).convex_hull
                        for i, (p, q) in enumerate(zip(pts, pts[1:]))])


def geometry(kind, v):
    pairs = lambda a: list(zip(a[::2], a[1::2]))
    if kind == "c":
        return A.scale(Point(v[0], v[1]).buffer(1, 8), v[2], v[3] if len(v) > 3 else v[2])
    if kind == "p":
        return Polygon(pairs(v)).buffer(0)
    if kind == "b":
        return Polygon(smooth(pairs(v), True)).buffer(0)
    if kind == "l":
        return LineString(pairs(v[1:])).buffer(v[0] / 2, 4)
    if kind == "s":
        return LineString(smooth(pairs(v[1:]), False)).buffer(v[0] / 2, 4)
    if kind == "t":
        return taper(v[0], pairs(v[1:]))
    if kind == "*":
        x, y, r, n, inner = v[:5]
        turn = math.radians(v[5] if len(v) > 5 else 0)
        return Polygon([(x + r * (1 if i % 2 == 0 else inner) * math.sin(math.pi * i / n + turn), y - r * (1 if i % 2 == 0 else inner) * math.cos(math.pi * i / n + turn)) for i in range(int(2 * n))])
    raise ValueError(kind)


SOURCE = {}
for line in open(os.path.join(HERE, "motifs.txt")):
    if line.strip() and line[0] != "#":
        name, body = line.rstrip().split(": ", 1)
        assert name not in SOURCE, name
        SOURCE[name] = body


ITEM = {}
for line in open(os.path.join(HERE, "items.txt")):
    if line.strip() and line[0] != "#":
        name, body = line.rstrip().split(": ", 1)
        assert name not in ITEM, name
        ITEM[name] = body


BEAST = {}  # traced from the models by tools/blender/beasts/icons.py
for line in open(os.path.join(HERE, "beasts.txt")):
    if line[0] != "#":
        name, body = line.rstrip().split(": ", 1)
        BEAST[name] = body


def traced(body):
    out = []
    for part in body.split("|"):
        g = Polygon()
        for ring in part[7:].split("Z"):  # rings inside are holes
            v = [float(q) / 10 for q in ring.split()]
            g = g.symmetric_difference(Polygon(list(zip(v[::2], v[1::2]))).buffer(0))
        out.append((g, part[:6]))
    return out


def tinted(parts, tint):
    """The most used colour becomes the asked one."""
    area = {}
    for g, c in parts:
        if len(c) == 1:
            area[c] = area.get(c, 0) + g.area
    main = max(area, key=area.get) if area else None
    return [(g, tint if c == main else c) for g, c in parts]


class Flat(cardart.Art):
    """Takes the carved card pictures as flat layers."""

    def p(self, poly, c, z=6, sh=0.5, side=0.25):
        ramp = common.SOLID.get(c) or common.EMISSIVE[c]
        ramp = (ramp,) * 3 if isinstance(ramp, str) else ramp
        lerp = lambda a, b, t: "".join("%02x" % round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t) for i in (0, 2, 4))
        rgb = lerp(ramp[0], ramp[1], sh * 2) if sh < 0.5 else lerp(ramp[1], ramp[2], min(1, sh * 2 - 1))
        self.parts.append((z, Polygon([(x, -y) for x, y in poly]).buffer(0), rgb))
        return self


CARDS = {f.__name__: f for f in cardart.ART.values()}


def layers(name, seen=()):
    """[(geometry, colour key or hex)] from back to front."""
    if name in CARDS and name not in SOURCE:
        a = Flat()
        CARDS[name](a)
        return fit([(A.scale(g, 9, 9, origin=(0, 0)), c) for z, g, c in sorted(a.parts, key=lambda t: t[0])])
    if name in BEAST and name not in SOURCE:  # (a drawing with that name counts for more)
        return fit(traced(BEAST[name]))
    out, mark = [], 0
    for part in (ITEM[name[5:]] if name.startswith("item_") else SOURCE[name]).split("; "):
        t = part.split()
        if t[0][0] == "@":
            x, y, k = map(float, t[1:4])
            turn = float(t[4]) if len(t) > 4 else 0
            assert t[0][1:] not in seen, name
            inner, _, tint = t[0][1:].partition("~")
            for g, c in tinted(layers(inner, seen + (name,)), tint) if tint else layers(inner, seen + (name,)):
                out.append((A.translate(A.rotate(A.scale(g, k, k, origin=(12, 12)), turn, origin=(12, 12)), x - 12, y - 12), c))
            continue
        mirror = t[0] == "&"
        t = t[mirror:]
        cut = t[0][0] == "!"
        g = geometry(t[1], [float(q) for q in t[2:]])
        if mirror:
            m = A.scale(g, -1, 1, origin=(12, 12))
            g = unary_union([g, m])
        if cut:
            old, c = out[-1]
            out[-1] = (old.difference(g), c)
        elif g.area > 0.12:
            out.append((g, t[0]))
    return out


def fit(parts):
    """Every motif fills the same square."""
    box = unary_union([g for g, _ in parts]).bounds
    k = 21.6 / max(box[2] - box[0], box[3] - box[1])
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    return [(A.translate(A.scale(g, k, k, origin=(cx, cy)), 12 - cx, 12 - cy), c) for g, c in parts]


def path(g, tol=0.07):
    out = []
    polys = g.geoms if hasattr(g, "geoms") else [g]
    for p in polys:
        if not isinstance(p, Polygon) or p.area < 0.05:
            continue
        for ring in [p.exterior] + list(p.interiors):
            if Polygon(ring).area < 0.05:
                continue
            pts = [(round(x * 10), round(y * 10)) for x, y in list(ring.simplify(tol).coords)[:-1]]
            pts = [q for i, q in enumerate(pts) if q != pts[i - 1]]
            if len(pts) > 2:
                out.append(" ".join(f"{x} {y}" for x, y in pts))
    return "Z".join(out)


def motif(name):
    """'rrggbb path|rrggbb path': numbers are tenths on the 24 grid, Z starts another ring (rings inside are holes)."""
    base, _, tint = name.partition("~")
    parts = fit(layers(base))
    if tint:
        parts = tinted(parts, tint)
    out = []
    whole = unary_union([g for g, _ in parts])
    out.append((INK, whole.buffer(1.0, 4)))
    for g, c in parts:
        if g is None:
            continue
        if len(c) > 1:
            out.append((c, g))
            continue
        dark, mid, light = COL[c]
        thick = 2 * g.area / g.length
        s, h = min(1.7, 0.42 * thick), min(0.6, 0.16 * thick)
        clean = lambda q: q.buffer(-0.07).buffer(0.07)
        out.append((INK, g.buffer(0.28, 3).intersection(whole)))  # thin line between parts
        out.append((mid, g))
        if thick > 0.7:
            out.append((dark, clean(g.difference(A.translate(g, -s * 0.8, -s)))))
            out.append((light, clean(g.difference(A.translate(g, h, h * 1.3)))))
    # neighbours of one colour become one shape
    text = []
    for c, g in out:
        p = path(g, 0.12 if c == INK or c in LINES else 0.07)
        if p:
            text.append(f"{c} {p}")
    return "|".join(text)


def place(spec):
    """'main -badge' -> [(motif, x, y, scale, turn)]"""
    words = spec.split()
    corner = {"-": (18.2, 18.2), "_": (5.8, 18.2), "^": (18.2, 5.8), "'": (5.8, 5.8)}
    behind = [w[1:] for w in words if w[0] == "="]
    badges = [(w[0], w[1:]) for w in words[1:] if w[0] in corner]
    k, x, y = 1.0, 12.0, 12.0
    if badges:
        k, (bx, by) = 0.80, corner[badges[0][0]]
        x, y = 12 - (bx - 12) * 0.36, 12 - (by - 12) * 0.36
        if words[0].startswith("beast_"):  # an animal is known by its face: the badge must not hide it
            k, x, y = 0.80, 12 - (bx - 12) * 0.42, 12 - (by - 12) * 0.42
        if len(badges) > 1:  # both on the right
            x, y, k = 9.4, 12, 0.76
    if behind:
        k *= 0.68
    out = [one(b, 12, 12, 1.0) for b in behind] and [q for b in behind for q in one(b, 12, 12, 1.0)]
    out += one(words[0], x, y, k)
    for c, w in badges:
        out += one(w, *((20, 20) if w[0] == "[" else corner[c]), 0.38 if w[0] == "[" else 0.44 if words[0].startswith("beast_") else 0.5)
    return out


def one(word, x, y, k):
    n = 1
    if re.match(r"[23]x", word):
        n, word = int(word[0]), word[2:]
    word, _, turn = word.partition("%") if "~" not in word.partition("%")[2] else (word.replace("%" + word.partition("%")[2].partition("~")[0], ""), 0, word.partition("%")[2].partition("~")[0])
    turn = float(turn or 0)
    if word.startswith("["):
        card = word[1:-1]
        suit = {"s": "v", "h": "r", "c": "g", "d": "b"}.get(card[0], "y")
        return [("card~" + suit, x, y, k, 0), (cardart.ART[card].__name__, x, y, k * 0.66, 0)]
    spots = {1: [(0, 0, 1)], 2: [(-3.6, -3.0, 0.72), (3.6, 3.0, 0.72)], 3: [(0, -5.4, 0.56), (-5.4, 4.6, 0.56), (5.4, 4.6, 0.56)]}[n]
    return [(word, x + dx * k, y + dy * k, k * s, turn) for dx, dy, s in spots]


def upgrades():
    js = "import('./shared/data/index.js').then(m=>{const o=[];for(const c of Object.values(m.CHARACTERS))for(const a of c.abilities.flat())for(const t in a.upgrades)a.upgrades[t].forEach((u,i)=>o.push([c.id,a.id,t,i,u.name,u.desc]));console.log(JSON.stringify(o))})"
    rows = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    specs, ability = {}, None
    for line in open(os.path.join(HERE, "upgrades.txt")):
        if line.startswith("## "):
            ability, tier = line[3:].strip(), 0
        elif line.strip() and line[0] != "#":
            tier += 1
            for option, s in enumerate(line.split(" | ")):
                specs[f"{ability}:{tier}:{option}"] = s.strip()
    names = {"Two": "2", "Three": "3", "Four": "4", "Five": "5", "Six": "6", "Seven": "7", "Eight": "8", "Nine": "9", "Ten": "10", "Jack": "J", "Queen": "Q", "King": "K", "Ace": "A"}
    out = []
    for char, abil, tier, option, name, desc in rows:
        key = f"{abil}:{tier}:{option}"
        spec = specs.pop(key)
        if char == "blackjack":
            m = re.search(r"\((\w+) of (Spades|Hearts|Clubs|Diamonds)\)", desc)
            card = abil == "blackjack_deal" and {"3:0": "wild", "3:2": "marked", "4:0": "joker"}.get(key.split(":", 1)[1]) or m and f"{m[2].lower()}_{names[m[1]]}"
            spec = spec.replace("@", f"[{card}]") if "@" in spec else spec + (f" -[{card}]" if card else "")
        out.append((key, name, spec, place(spec)))
    assert not specs, list(specs)[:5]
    return out


def draw(items, motifs, out, px=112, cols=12):
    from PIL import Image, ImageDraw, ImageFont, ImageChops
    ss = 3
    rows = (len(items) + cols - 1) // cols
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 10)
    img = Image.new("RGB", (cols * (px + 16), rows * (px + 26)), "#1d3440")
    for i, (key, name, spec, where) in enumerate(items):
        tile = Image.new("RGB", (px * ss, px * ss), "#26454f")
        for m, x, y, k, turn in where:
            a, unit = math.radians(turn), px * ss / 24
            ca, sa = math.cos(a) * k, math.sin(a) * k
            for layer in motifs[m].split("|"):
                mask = Image.new("1", tile.size)
                for ring in layer[7:].split("Z"):
                    v = [float(q) / 10 - 12 for q in ring.split()]
                    r = Image.new("1", tile.size)
                    ImageDraw.Draw(r).polygon([((x + p * ca - q * sa) * unit, (y + p * sa + q * ca) * unit) for p, q in zip(v[::2], v[1::2])], fill=1)
                    mask = ImageChops.logical_xor(mask, r)
                tile.paste("#" + layer[:6], mask=mask)
        cx, cy = (i % cols) * (px + 16) + 8, (i // cols) * (px + 26) + 6
        img.paste(tile.resize((px, px), Image.LANCZOS), (cx, cy))
        ImageDraw.Draw(img).text((cx, cy + px + 2), name[:20], fill="#f4ead6", font=font)
    img.save(out)


if __name__ == "__main__":
    items = upgrades()
    js = "import('./shared/data/index.js').then(m=>console.log(JSON.stringify(m.ITEM_IDS.map(i=>[i,m.ITEMS[i].name,m.ITEMS[i].rarity]))))"
    names = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    assert {n[0] for n in names} == set(ITEM), sorted({n[0] for n in names} ^ set(ITEM))
    items += [(i, name, rarity, [("item_" + i, 12, 12, 1.0, 0)]) for i, name, rarity in names]
    items += [(b, b[6:], "beast", [(b, 12, 12, 1.0, 0)]) for b in BEAST if "+" not in b and b not in ("beast_bone", "beast_den", "beast_hawk", "beast_storm_eagle")]  # his row in the HUD
    need = sorted({m for _, _, _, where in items for m, *_ in where})
    missing = sorted({n.partition("~")[0] for n in need} - set(SOURCE) - set(CARDS) - set(BEAST) - {"item_" + i for i in ITEM})
    assert not missing, "no such picture: " + " ".join(missing)
    motifs = {n: motif(n) for n in need}
    f = lambda v: f"{v:.3g}"
    lines = ["// Written by tools/icons/build.py. Do not edit.", "using System.Collections.Generic;", "", "namespace Game", "{", "    public static class UpgradeGlyphs", "    {",
             "        // picture -> 'rrggbb x y x y ... Z x y ...|rrggbb ...', tenths on a 24 grid", "        public static readonly Dictionary<string, string> Motifs = new Dictionary<string, string>", "        {"]
    lines += [f'            {{ "{n}", "{t}" }},' for n, t in motifs.items()]
    lines += ["        };", "", "        // 'ability:tier:option' -> 'picture x y scale turn|...'", "        public static readonly Dictionary<string, string> Icons = new Dictionary<string, string>", "        {"]
    lines += [f'            {{ "{key}", "{"|".join(" ".join([m, f(x), f(y), f(k), f(t)]) for m, x, y, k, t in where)}" }},' for key, _, _, where in items]
    lines += ["        };", "    }", "}", ""]
    open(os.path.join(ROOT, "unity", "Assets", "Scripts", "UI", "UpgradeGlyphs.cs"), "w").write("\n".join(lines))
    twins = {}
    for key, _, _, where in items:
        twins.setdefault(str(where), []).append(key)
    same = [v for v in twins.values() if len(v) > 1]
    unused = sorted(set(SOURCE) - {n.partition("~")[0] for n in need} - {w[1:].partition('~')[0] for b in [*SOURCE.values(), *ITEM.values()] for w in b.split() if w[0] == "@"})
    print(len(items), "icons from", len(motifs), "pictures,", sum(map(len, motifs.values())) // 1024, "KB; the same:", same[:10], "unused:", *unused)
    if len(sys.argv) > 2:
        draw([q for q in items if q[0].startswith(sys.argv[2]) or q[2] == sys.argv[2]], motifs, sys.argv[1])
