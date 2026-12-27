"""The Beastcaller's eight ability icons: abilities.py [preview.png] writes them into GlyphData.cs.
Drawn here with curves; written as plain polygons, because Unity tears a filled shape when a cut touches its edge or a curve starts it.
F filled, K cut out of what is filled so far, S line. Grid 24 x 24, y down."""
import os
import re
import sys

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

CS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "unity", "Assets", "Scripts", "UI", "GlyphData.cs")
ICONS = {
    "point": "F M 13 21 Q 6 21 6 15 L 6 11 L 9 11 L 9 3.4 Q 9 1.4 10.8 1.4 Q 12.6 1.4 12.6 3.4 L 12.6 9 L 17 9.8 Q 20 10.4 19.6 13.4 L 18.8 18 Q 18 21 15 21 Z|S M 3 6 L 5.6 7|S M 18.6 6 L 16 7|S M 4.6 1.6 L 6.6 3.6|S M 17 1.6 L 15 3.6",
    "hawk": "F M 12 1.6 L 14.8 4 L 14.2 8 Q 18.4 3.6 23.4 5.4 L 22.2 9.8 L 19.8 10 L 19 13 L 16.6 12.8 L 15.6 15.6 L 14 15.6 L 15.8 22.4 L 12 20.6 L 8.2 22.4 L 10 15.6 L 8.4 15.6 L 7.4 12.8 L 5 13 L 4.2 10 L 1.8 9.8 L 0.6 5.4 Q 5.6 3.6 9.8 8 L 9.2 4 Z|K M 12 7.4 L 10.9 4.8 L 13.1 4.8 Z",
    "shelter": "F M 12 2 L 21 5 L 21 12 Q 21 18.6 12 22 Q 3 18.6 3 12 L 3 5 Z|K M 12 11.4 Q 17 13 15.6 17 Q 14 18.6 12 17 Q 10 18.6 8.4 17 Q 7 13 12 11.4 Z|K O 9.8 8 1.5|K O 14.2 8 1.5|K O 6.7 11 1.3|K O 17.3 11 1.3",
    "lick": "F M 1.4 5.6 Q 12 -1.6 22.6 5.6 L 21.4 10 L 18.6 9.4 L 17 14 L 15 9 L 9 9 L 7 14 L 5.4 9.4 L 2.6 10 Z|K O 9.8 5 1|K O 14.2 5 1|F M 9.6 11 L 14.4 11 L 14.4 15.6 Q 14.4 18.4 17 18.4 Q 19 18.4 19 16 L 22.4 16 Q 22.4 22.8 16.6 22.8 Q 9.6 22.8 9.6 15.6 Z|S M 4.6 16.4 L 4.6 21.6|S M 2 19 L 7.2 19",
    "ride": "S M 10 15 Q 4 13 4 3|S M 4.4 9 L 1.4 6|S M 5.6 12 L 9 6|S M 14 15 Q 20 13 20 3|S M 19.6 9 L 22.6 6|S M 18.4 12 L 15 6|F M 8 13 L 16 13 L 14.6 20 Q 12 23.4 9.4 20 Z",
    "burrow": "F M 0.8 22 Q 2 14 12 13 Q 22 14 23.2 22 Z|K M 7 23 Q 7.6 16.6 12 16.6 Q 16.4 16.6 17 23 Z|F M 7 11.4 L 3 6.4 L 7.4 8 L 7.6 1.6 L 10.6 7.2 L 12 1 L 13.4 7.2 L 16.4 1.6 L 16.6 8 L 21 6.4 L 17 11.4 Q 12 9.6 7 11.4 Z",
    "stampede": "F M 8 11 Q 0.4 11.4 1 2.4 Q 3.6 7 8.4 6.4 L 15.6 6.4 Q 20.4 7 23 2.4 Q 23.6 11.4 16 11 L 16.8 15 L 14.8 21 L 12 22.4 L 9.2 21 L 7.2 15 Z|K O 9.9 12.6 1.1|K O 14.1 12.6 1.1|K O 10.9 19 0.7|K O 13.1 19 0.7|S M 1.4 15 L 4.4 15|S M 2.4 19.6 L 6 19.6|S M 22.6 15 L 19.6 15|S M 21.6 19.6 L 18 19.6",
    "den": "F M 1 22 Q 1 4.6 12 4 Q 23 4.6 23 22 Z|F M 3.6 9 L 2.6 1.4 L 9 5 Z|F M 20.4 9 L 21.4 1.4 L 15 5 Z|K M 5.6 23 Q 5.6 10.6 12 10.6 Q 18.4 10.6 18.4 23 Z|F O 9.6 17 1.4|F O 14.4 17 1.4",
}


def outline(text):
    t, at, pts = text.split(), 0, []
    while at < len(t):
        c = t[at]
        n = {"M": 2, "L": 2, "Q": 4, "O": 3, "Z": 0}[c]
        v = [float(q) for q in t[at + 1:at + 1 + n]]
        at += 1 + n
        if c == "O":
            return Point(v[:2]).buffer(v[2], 5)
        if c in "ML":
            pts.append(tuple(v))
        elif c == "Q":
            (a, b), (p, q, x, y) = pts[-1], v
            pts += [((1 - s) ** 2 * a + 2 * s * (1 - s) * p + s * s * x, (1 - s) ** 2 * b + 2 * s * (1 - s) * q + s * s * y) for s in (i / 7 for i in range(1, 8))]
    return Polygon(pts).buffer(0)


def flat(text):
    fill, lines = Polygon(), []
    for part in text.split("|"):
        if part[0] == "S":
            lines.append(part)
        else:
            fill = fill.union(outline(part[2:])) if part[0] == "F" else fill.difference(outline(part[2:]))
    rings = []
    for g in getattr(fill, "geoms", [fill]):
        for r in (g.exterior, *g.interiors):
            c = list(r.simplify(.03).coords)[:-1]
            rings.append("M " + " L ".join("%g %g" % (round(x, 2), round(y, 2)) for x, y in c) + " Z")
    return "|".join(["F " + " ".join(rings), *lines])


if __name__ == "__main__":
    s, done = open(CS).read(), {}
    for k, v in ICONS.items():
        done[k] = flat(v)
        s, n = re.subn(r'(\{ "beastcaller_%s", ")[^"]*' % k, lambda m: m[1] + done[k], s)
        assert n == 1, k
    open(CS, "w").write(s)
    if len(sys.argv) > 1:
        from PIL import Image, ImageChops, ImageDraw
        im = Image.new("RGB", (8 * 260, 260), "#26454f")
        for i, v in enumerate(done.values()):
            f = lambda w: [(float(x) * 10 + 10 + i * 260, float(y) * 10 + 10) for x, y in re.findall(r"(-?[\d.]+) (-?[\d.]+)", w)]
            for part in v.split("|"):
                if part[0] == "S":
                    ImageDraw.Draw(im).line(f(part), "#f4ead6", 21)
                    continue
                m = Image.new("1", im.size)
                for ring in part[2:].split("Z")[:-1]:
                    q = Image.new("1", im.size)
                    ImageDraw.Draw(q).polygon(f(ring), 1)
                    m = ImageChops.logical_xor(m, q)
                im.paste("#f4ead6", mask=m)
        im.resize((im.width // 2, im.height // 2)).save(sys.argv[1])
