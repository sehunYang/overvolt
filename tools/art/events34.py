# Title lettering and input icons (first play test, 2026-12-26). Codex: prompts/c/title_b.txt candidate 1 (filament sign,
# uneven dirty light) and prompts/c/input_icons.txt candidate 1, snapped to the dot grid of the menu picture.
#   title.png        OVERVOLT, 480 dots wide (the menu shows 1 dot = 2 px, twice as fine as its background)
#   title_idle (24)  the filaments breathe a little, each letter on its own; two worn letters flicker once in the loop
#   in_mouse, in_mouse_l, in_mouse_r (24x38), in_hand (30x46): icons for the how-to pictures
# Deterministic: no random.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H = os.path.dirname(os.path.abspath(__file__)); G = os.path.join(ROOT, '.art-work/gen/out/')
def grid(src, dst, long, colors=64):
    subprocess.run([sys.executable, H + '/pixelize.py', src, dst, str(long), '4', str(colors), 'accent'], check=True)
def runs(im):                                                  # columns with paint, split into separate pieces
    a = im.getchannel('A'); cols = [any(a.getpixel((x, y)) > 60 for y in range(0, im.height, 3)) for x in range(im.width)]
    out = []; s = None
    for x, c in enumerate(cols + [False]):
        if c and s is None: s = x
        if not c and s is not None:
            if x - s > 20: out.append((s, x))
            s = None
    return out
grid(G + 'title_b_1.png', PX + 'c/title.png', 480, 96)
T = small('c/title.png'); W, HH = T.size
EDGES = [0] + [round(W * k) for k in (0.128, 0.262, 0.386, 0.514, 0.643, 0.776, 0.862)] + [W]
def light(p): h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return p[3] and (0.04 < h < 0.18) and v > 0.55 and (s > 0.25 or v > 0.85)
LIT = [(x, y, next(i for i in range(8) if x < EDGES[i + 1] or i == 7)) for y in range(HH) for x in range(W) if light(T.getpixel((x, y)))]
FLICK = {1: {6: .55, 7: .15, 8: .7, 9: .3}, 5: {15: .35, 16: .8, 17: .5}}
fr = []
for f in range(24):
    im = T.copy()
    for x, y, i in LIT:
        p = T.getpixel((x, y)); k = FLICK.get(i, {}).get(f)
        if k is not None: put(im, x, y, mix((58, 38, 24), p, k))
        else:
            b = 0.10 + 0.10 * math.sin(2 * math.pi * f / 24 + i * 1.9)
            put(im, x, y, mix(p, HEAD if lum(p) > 170 else HOT, max(0, b)))
    fr.append(im)
save('title_idle', fr)
S = Image.open(G + 'input_1.png').convert('RGBA')
for (a, b), n, size in zip(runs(S), ('in_mouse', 'in_mouse_l', 'in_mouse_r', 'in_hand'), (38, 38, 38, 46)):
    S.crop((a, 0, b, S.height)).save(OUT + f'{n}_src.png'); grid(OUT + f'{n}_src.png', PX + f'c/{n}.png', size, 32)
