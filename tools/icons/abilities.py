"""The Beastcaller's eight ability icons: abilities.py [preview.png] writes them into GlyphData.cs.
Drawn here with curves; written as plain polygons, because Unity tears a filled shape when a cut touches its edge or a curve starts it.
F filled, K cut out of what is filled so far, S line, R turn. Grid 24 x 24, y down."""
import os
import re
import sys

from shapely.affinity import rotate
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

CS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "unity", "Assets", "Scripts", "UI", "GlyphData.cs")
ICONS = {
    "point": "R -32|F M 1 9.4 L 6 8.4 L 8.6 4 Q 10.4 2.6 11.4 4.6 L 10.6 8 L 20.4 8 Q 22.4 9.7 20.4 11.6 L 13.6 11.6 Q 15.4 12.8 13.8 14.2 Q 15 15.6 13.2 16.8 Q 13.6 18.6 11.6 19 L 6 19 L 1 17.6 Z|K M 9.6 13.9 L 13.9 13.9 L 13.9 14.7 L 9.6 14.7 Z|K M 9.4 16.5 L 13.4 16.5 L 13.4 17.3 L 9.4 17.3 Z|K M 9.6 11.3 L 13.8 11.3 L 13.8 12.1 L 9.6 12.1 Z|R 0|S M 21.4 7.6 L 23 9|S M 16.4 2.6 L 15 1|S M 21 2.6 L 22.8 0.9",
    "hawk": "F M 10 8 Q 5.4 4.4 0.4 5 L 0.6 9 L 3.4 8.6 L 1.4 13.4 L 5.4 11.8 L 4.4 16.4 L 8.2 13.6 L 9.8 15.4 L 8 22.6 L 12 20.4 L 16 22.6 L 14.2 15.4 L 15.8 13.6 L 19.6 16.4 L 18.6 11.8 L 22.6 13.4 L 20.6 8.6 L 23.4 9 L 23.6 5 Q 18.6 4.4 14 8 Z|F M 9.6 8 Q 9 2.6 12.4 2.2 Q 14.6 2.2 15.6 3.8 Q 16.6 4.6 16.2 6.6 Q 15.4 5.6 14.2 5.8 L 14 8.6 Z|K O 12.7 4.3 0.6",
    "shelter": "F M 12 2 L 21 5 L 21 12 Q 21 18.6 12 22 Q 3 18.6 3 12 L 3 5 Z|K M 12 11.4 Q 17 13 15.6 17 Q 14 18.6 12 17 Q 10 18.6 8.4 17 Q 7 13 12 11.4 Z|K O 9.8 8 1.5|K O 14.2 8 1.5|K O 6.7 11 1.3|K O 17.3 11 1.3",
    "lick": "F M 3.4 0.8 L 7 4.4 L 11.6 4.4 L 20.4 7.4 L 21.4 9 L 20 10.6 L 12.6 11 L 12 12.4 L 9.6 13.4 L 8 17 L 0.8 17 L 1 7 Z|K O 10 7.4 0.9|F M 12.6 11 L 17 10.4 Q 19.8 12 18.6 15 Q 17.4 17.6 15.4 16.4 Q 15 13 12.6 12.6 Z|F M 12.4 17.4 Q 15.6 19 19.4 15.6 L 23.8 14 L 23.8 20.6 L 19.4 22.6 Q 12.4 24.4 10 22.4 Q 8.4 20.4 10.4 18.6 Q 11.4 17.6 12.4 17.4 Z|K M 10.4 20 L 13.6 20.6 L 13.4 21.4 L 10.2 20.8 Z|K M 12 18.6 L 15 19.2 L 14.8 20 L 11.8 19.4 Z|S M 4 18.6 L 4 23.4|S M 1.6 21 L 6.4 21",
    "ride": "S M 10 15 Q 4 13 4 3|S M 4.4 9 L 1.4 6|S M 5.6 12 L 9 6|S M 14 15 Q 20 13 20 3|S M 19.6 9 L 22.6 6|S M 18.4 12 L 15 6|F M 8 13 L 16 13 L 14.6 20 Q 12 23.4 9.4 20 Z",
    "burrow": "F M 6.4 21 L 6.2 14.6 Q 2.6 15 1 13.6 Q 1.4 10.4 5.4 9.8 Q 5.2 6.4 7 4.2 Q 9.2 1.6 12 1.6 Q 14.8 1.6 17 4.2 Q 18.8 6.4 18.6 9.8 Q 22.6 10.4 23 13.6 Q 21.4 15 17.8 14.6 L 17.6 21 Z|K M 9.8 6.2 Q 9.8 7 9 7 Q 8.2 7 8.2 6.2 Q 8.2 5.4 9 5.4 Q 9.8 5.4 9.8 6.2 Z|K M 15.8 6.2 Q 15.8 7 15 7 Q 14.2 7 14.2 6.2 Q 14.2 5.4 15 5.4 Q 15.8 5.4 15.8 6.2 Z|K M 13.7 9.4 Q 13.7 10.65 12 10.65 Q 10.3 10.65 10.3 9.4 Q 10.3 8.15 12 8.15 Q 13.7 8.15 13.7 9.4 Z|K M 9.4 9.4 L 6.4 8.6 L 6.4 9.3 L 9.4 10 Z|K M 9.4 10.6 L 6.8 11 L 6.9 11.7 L 9.5 11.2 Z|K M 14.6 9.4 L 17.6 8.6 L 17.6 9.3 L 14.6 10 Z|K M 14.6 10.6 L 17.2 11 L 17.1 11.7 L 14.5 11.2 Z|K M 9.6 12.6 L 10.2 13.4 Q 9.6 17 9.8 21 L 8.6 21 Q 8.4 16 9.6 12.6 Z|F M 0.4 13.2 L 3 13.2 Q 3.1 17.6 1.3 20.8 Q 0.3 17.6 0.4 13.2 Z|F M 3.4 13.2 L 6 13.2 Q 6.1 17.6 4.6 20.8 Q 3.3 17.6 3.4 13.2 Z|F M 6.4 13.2 L 8.9 13.2 Q 9 17.6 7.8 20.8 Q 6.3 17.6 6.4 13.2 Z|K M 3 14.8 L 3.4 14.8 L 3.6 21 L 2.6 21 Z|K M 6 14.8 L 6.4 14.8 L 6.7 21 L 5.7 21 Z|K M 14.4 12.6 L 13.8 13.4 Q 14.4 17 14.2 21 L 15.4 21 Q 15.6 16 14.4 12.6 Z|F M 23.6 13.2 L 21 13.2 Q 20.9 17.6 22.7 20.8 Q 23.7 17.6 23.6 13.2 Z|F M 20.6 13.2 L 18 13.2 Q 17.9 17.6 19.4 20.8 Q 20.7 17.6 20.6 13.2 Z|F M 17.6 13.2 L 15.1 13.2 Q 15 17.6 16.2 20.8 Q 17.7 17.6 17.6 13.2 Z|K M 21 14.8 L 20.6 14.8 L 20.4 21 L 21.4 21 Z|K M 18 14.8 L 17.6 14.8 L 17.3 21 L 18.3 21 Z|K M 0 20.6 L 24 20.6 L 24 22 L 0 22 Z|F M 0.4 23.8 L 0.4 21.6 L 2.6 20.8 L 5 21.9 L 7.8 21 L 10 21.9 L 12.2 20.4 L 14.6 21.9 L 17 21 L 19.4 21.9 L 21.8 20.8 L 23.6 21.6 L 23.6 23.8 Z|F M 1.4 5.6 L 3.6 4.6 L 4.4 6.8 L 2.4 7.8 Z|F M 3.4 1.2 L 4.8 1 L 5 2.4 L 3.7 2.6 Z|F M 20.6 2.8 L 23 3.4 L 22.4 6 L 20 5.2 Z",
    "stampede": "F M 8 11 Q 0.4 11.4 1 2.4 Q 3.6 7 8.4 6.4 L 15.6 6.4 Q 20.4 7 23 2.4 Q 23.6 11.4 16 11 L 16.8 15 L 14.8 21 L 12 22.4 L 9.2 21 L 7.2 15 Z|K O 9.9 12.6 1.1|K O 14.1 12.6 1.1|K O 10.9 19 0.7|K O 13.1 19 0.7|S M 1.4 15 L 4.4 15|S M 2.4 19.6 L 6 19.6|S M 22.6 15 L 19.6 15|S M 21.6 19.6 L 18 19.6",
    "den": "F M 0.6 23.2 Q 1 8.4 12 8 Q 23 8.4 23.4 23.2 Z|K M 5.8 23.6 Q 6 14.8 12 14.8 Q 18 14.8 18.2 23.6 Z|K M 3.4 13.4 L 7.4 16.4 L 6.9 17.2 L 2.9 14.4 Z|K M 20.6 13.4 L 16.6 16.4 L 17.1 17.2 L 21.1 14.4 Z|K M 1 18.6 L 5.4 19.6 L 5.2 20.4 L 0.8 19.5 Z|K M 23 18.6 L 18.6 19.6 L 18.8 20.4 L 23.2 19.5 Z|K M 8.6 5.6 L 15.4 5.6 L 15.4 9.4 L 13.6 13.4 L 10.4 13.4 L 8.6 9.4 Z|F M 9.5 6.3 L 14.5 6.3 L 14.5 9.2 L 13 12.6 L 11 12.6 L 9.5 9.2 Z|K O 10.8 8.8 0.75|K O 13.2 8.8 0.75|S M 9.8 6.4 L 7 4.6 L 6 1|S M 7 4.6 L 4 4.4|S M 14.2 6.4 L 17 4.6 L 18 1|S M 17 4.6 L 20 4.4",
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
    fill, lines, turn = Polygon(), [], 0
    for part in text.split("|"):
        if part[0] == "S":
            lines.append(part)
        elif part[0] == "R":  # everything after it is turned by so many degrees
            turn = float(part[2:])
        else:
            g = rotate(outline(part[2:]), turn, origin=(12, 12))
            fill = fill.union(g) if part[0] == "F" else fill.difference(g)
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
