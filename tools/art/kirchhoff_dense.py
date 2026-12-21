# Kirchhoff current card: make the LOWER branch the dense one (gravity: more marbles roll down) and thin the upper one.
# Works on the 256x192 dot grid of concept_kirchhoff_current.png: marbles (with their warm halo) are lifted off the
# upper belt and copies of one belt marble are set into the gaps of the lower belt. Run once on the original card.
import colorsys, os
from PIL import Image
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = os.path.join(ROOT, 'assets', 'px', 'b', 'concept_kirchhoff_current.png')
ORIG = Image.open(P).convert('RGB'); ORIG = ORIG.resize((ORIG.width // 4, ORIG.height // 4), Image.NEAREST)
im = ORIG.copy()
R = 4.6                                  # marble + halo radius in dots
LOW = 56                                 # the lower belt sits 56 rows below the upper one, same profile

def warm(p):
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in p)); return (h < 0.17 or h > 0.97) and s > 0.3 and v > 0.08
def disc(cx, cy):
    for y in range(int(cy - R), int(cy + R) + 2):
        for x in range(int(cx - R), int(cx + R) + 2):
            if (x - cx) ** 2 + (y - cy) ** 2 <= R * R and 0 <= x < im.width and 0 <= y < im.height: yield x, y
def belt(y):                             # empty belt colour for an upper-belt row, from a clean gap of the lower belt
    for x in (170, 169, 171, 168):
        p = ORIG.getpixel((x, y + LOW))
        if not warm(p): return p
DARK = belt(74)                          # belt interior, used on the slanted part

UP_DROP = [(170, 73.5), (186.5, 73.5), (204, 73.5), (221.5, 73.5), (238.5, 73.5), (153.5, 76.5), (138.5, 85.5)]
SRC = (178, 73)                          # a clean upper marble to copy from
LOW_ADD = [(170, 129), (186, 129), (202, 129), (219, 129), (235, 129), (252, 129), (153, 127), (138, 120)]

for cx, cy in UP_DROP:
    for x, y in disc(cx, cy):
        if warm(ORIG.getpixel((x, y))): im.putpixel((x, y), belt(y) if x > 157 else DARK)
patch = {(x - SRC[0], y - SRC[1]): ORIG.getpixel((x, y)) for x, y in disc(*SRC) if warm(ORIG.getpixel((x, y)))}
for cx, cy in LOW_ADD:
    for (dx, dy), c in patch.items():
        x, y = cx + dx, cy + dy
        if 0 <= x < im.width and 0 <= y < im.height:
            p = ORIG.getpixel((x, y))
            if warm(p) or max(p) < 60: im.putpixel((x, y), c)   # only onto the dark belt, never the grey rails
im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(P)
print('ok')
