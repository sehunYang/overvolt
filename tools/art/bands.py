# Resistor colour-band options (D17 open item). The bands are information, so they keep the real
# 4-band colours (style-guide §6 exception). Bands repaint coil wire pixels only, so the gap light
# (current) and overheat recolouring still work on top.
#   A: bands on the LOWER half of the coil windings
#   B: bands over the FULL height of the coil windings
#   C: a stamped tag under the body with four colour blocks, coil untouched
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import coil_wave as cw
OUT = cw.OUT

# (dark, light) per colour; dark = shaded wire, light = wire highlight
COL = {'black': ((22, 22, 24), (84, 84, 90)), 'brown': ((88, 52, 30), (146, 96, 58)),
       'red': ((150, 34, 28), (216, 72, 54)), 'orange': ((196, 94, 30), (246, 152, 62)),
       'yellow': ((204, 168, 40), (248, 224, 98)), 'green': ((40, 118, 56), (98, 182, 98)),
       'blue': ((36, 80, 170), (92, 142, 232)), 'violet': ((108, 54, 150), (172, 112, 212)),
       'grey': ((118, 118, 122), (182, 182, 186)), 'white': ((206, 206, 202), (250, 250, 246)),
       'gold': ((168, 128, 48), (232, 198, 112)), 'silver': ((148, 152, 158), (216, 220, 226))}
BANDS_U = [(34, 37.5), (39, 42.5), (44, 47.5), (54, 57.5)]   # winding-aligned u = x + SLOPE*y
SAMPLES = {'4k7': ['yellow', 'violet', 'red', 'gold'], '1k': ['brown', 'black', 'red', 'gold']}
PAD_B = 7                                                     # extra rows under the body for the tag

def coil_bands(im, colors, lower_only):
    for (x, y), k in cw.cls.items():
        if k == 2 or (lower_only and y < 11): continue
        u = x + cw.SLOPE * y
        for (a, b), c in zip(BANDS_U, colors):
            if a <= u < b:
                im.putpixel((x, y), COL[c][k] + (255,)); break
    return im

def tag(im, colors, y0, up=False):
    # light ceramic plate (so black reads too), 4 blocks of 3x4, gap 1, wider gap before tolerance
    x0, x1 = 34, 60
    for x in range(x0, x1):
        for y in range(y0, y0 + 6):
            edge = y == y0 + 5 or x in (x0, x1 - 1)
            top = y == y0
            im.putpixel((x, y), ((30, 30, 32) if edge else (226, 220, 208) if top else (184, 178, 166) if y < y0 + 4 else (150, 144, 134)) + (255,))
    for x in (35, 58): im.putpixel((x, y0 + 2), (96, 92, 86, 255))   # rivets
    for i, c in enumerate(colors):
        bx = 38 + i * 4 + (3 if i == 3 else 0)
        for x in range(bx, bx + 3):
            for y in range(y0 + 1, y0 + 5):
                im.putpixel((x, y), (COL[c][1] if (y == y0 + 1 or x == bx) else COL[c][0]) + (255,))
    # two short straps to the body (above the tag when it hangs below, below it when it sits on top)
    for y in (range(y0 + 6, y0 + 8) if up else range(y0 - 2, y0)):
        for x in (37, 56): im.putpixel((x, y), (60, 60, 62, 255))
    return im

PAD_T = 8                                                     # extra rows above the body for a top tag
def frames(option, colors, N=12):
    base = cw.gap_frames('on', N)            # current on: gap light
    out = []
    for f in base:
        if option == 'D':                    # tag on top
            im = Image.new('RGBA', (f.width, f.height + PAD_T)); im.paste(f, (0, PAD_T), f)
            tag(im, colors, 0, up=True); out.append(im); continue
        im = Image.new('RGBA', (f.width, f.height + PAD_B)); im.paste(f, (0, 0), f)
        if option == 'A': coil_bands(im, colors, True)
        elif option == 'B': coil_bands(im, colors, False)
        else: tag(im, colors, f.height)
        out.append(im)
    return out

def hot_frames(option, colors, level=2):
    # tag on the overheat sheet (smoke included) to check the two tag positions against the smoke
    sh = Image.open(OUT + f'anim/res_l{level}.png'); sh = sh.resize((sh.width // 4, sh.height // 4), Image.NEAREST)
    a = cw.cool.getchannel('A')
    top = next(y for y in range(cw.cool.height) if sum(1 for x in range(cw.cool.width) if a.getpixel((x, y))) > 30)
    PAD = 56; w = cw.cool.width; n = sh.width // w
    out = []
    for i in range(n):
        f = sh.crop((i * w, 0, (i + 1) * w, sh.height))
        im = Image.new('RGBA', (w, f.height + PAD_B)); im.paste(f, (0, 0), f)
        if option == 'D': tag(im, colors, PAD - top - PAD_T, up=True)
        else: tag(im, colors, PAD + cw.cool.height - top)
        out.append(im)
    return out

if __name__ == '__main__':
    for opt in 'CD':
        fr = hot_frames(opt, SAMPLES['4k7']); w, h = fr[0].size
        s = Image.new('RGBA', (w * len(fr), h))
        for i, f in enumerate(fr): s.paste(f, (i * w, 0), f)
        s.resize((s.width * 4, s.height * 4), Image.NEAREST).save(OUT + f'anim/band_{opt}_hot.png'); print(opt, 'hot', (w, h), len(fr))
    for opt in 'ABCD':
        for name, cols in SAMPLES.items():
            fr = frames(opt, cols)
            w, h = fr[0].size
            s = Image.new('RGBA', (w * len(fr), h))
            for i, f in enumerate(fr): s.paste(f, (i * w, 0), f)
            s.resize((s.width * 4, s.height * 4), Image.NEAREST).save(OUT + f'anim/band_{opt}_{name}.png')
            print(opt, name, (w, h), len(fr))
