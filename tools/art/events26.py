# Part feeder: the stamping press at the right end of the conveyor (spec 1.3: parts come out of the feeder and ride the
# belt to the left). Deterministic: no random.
#   Codex: prompts/c/lamp_common.txt + feeder_press.txt, candidate 2 of 2 (feeder_4: wide frame, centred piston, flap
#   gate on the left column). Pixelized at 168 dots wide, then cut into pieces and stacked again in code so that it
#   fits the free space of the game screen (x 1101..1269, y 600..718 in world dots; the scope panel ends at y 614 left
#   of x 1244, so only the lamp on the right column rises above 614):
#     feeder_frame.png  crossbeam + both columns + feet + lamp (unlit). The belt passes BEHIND the columns.
#     feeder_die.png    piston rod + stamping die (rows of the die's middle cut out so that the raised die clears the
#                       belt: rest bottom at world y 651, belt top 652).
#     feeder_flaps.png  rubber flap gate in front of the left column (the game skews the flaps as a part goes out).
#     feeder_press.png  the three together at rest (for the docs).
#   Layer origin in the world: (1101, 600). Die rest offset (55, 31) in the layer, stroke 30 dots down (billet top).
#   Flaps at (4, 52) (world y 652: the belt top). Lamp glass box (152, 3, 9, 8) in the layer: the game lights it (amber) while the press works.
# All saved at x4 (1 dot = 4 px) like the other c/ assets.
import os, subprocess, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from fxlib import ROOT, lum
SRC = os.path.join(ROOT, '.art-work/gen/out/feeder_4.png')
TMP = os.path.join(ROOT, '.art-work/c_feed')
OUT = os.path.join(ROOT, 'assets/px/c/')
s = Image.open(SRC).convert('RGBA')
s = s.crop(s.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()); s.save(TMP + '_src.png')
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'pixelize.py'), TMP + '_src.png', TMP + '.png', '168', '1', '48', 'accent'], check=True)
g = Image.open(TMP + '.png').convert('RGBA')
assert g.size == (168, 100), g.size
def neutral(im):                                     # take the faint blue cast out of the greys
    p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, gg, b, a = p[x, y]
            if a and b > r and b - r < 18: m = (r + gg + b) // 3; p[x, y] = (m + 2, m + 1, m - 1, a)
    return im
g = neutral(g)
def rows(im, x0, x1, ranges):                        # stack row ranges [a, b) of columns x0..x1
    h = sum(b - a for a, b in ranges); o = Image.new('RGBA', (x1 - x0, h)); y = 0
    for a, b in ranges: o.alpha_composite(im.crop((x0, a, x1, b)), (0, y)); y += b - a
    return o
W, H = 168, 118
frame = Image.new('RGBA', (W, H))
# columns first (the beam sits over their tops): left x 13..41, right x 143..168, world 631..710 then feet 710..718
LCOL = rows(g, 13, 42, [(37, 62), (40, 62), (40, 62), (40, 50)])           # clean column, no flaps
RCOL = rows(g, 143, 168, [(37, 82), (68, 82), (68, 82), (68, 74)])           # pipe + gauge at the top
frame.alpha_composite(LCOL.crop((0, 0, LCOL.width, 79)), (13, 31))
frame.alpha_composite(RCOL.crop((0, 0, RCOL.width, 79)), (143, 31))
frame.alpha_composite(g.crop((13, 92, 42, 100)), (13, 110))
frame.alpha_composite(g.crop((140, 92, 168, 100)), (140, 110))
# crossbeam with the cylinder's brass collar (the cylinder above it is left out: no room under the scope panel)
frame.alpha_composite(rows(g, 0, 168, [(20, 37)]), (0, 14))
lamp = g.crop((123, 11, 138, 23))                    # amber lamp, moved onto the right column (free space above 614)
frame.alpha_composite(lamp, (148, 2))
die = rows(g, 55, 140, [(40, 42), (44, 52), (57, 67)])
flaps = g.crop((12, 62, 35, 84))
def x4(im): return im.resize((im.width * 4, im.height * 4), Image.NEAREST)
x4(frame).save(OUT + 'feeder_frame.png'); x4(die).save(OUT + 'feeder_die.png'); x4(flaps).save(OUT + 'feeder_flaps.png')
rest = frame.copy(); rest.alpha_composite(die, (55, 31)); rest.alpha_composite(flaps, (4, 52))
x4(rest).save(OUT + 'feeder_press.png')
print('frame', frame.size, 'die', die.size, 'flaps', flaps.size)
