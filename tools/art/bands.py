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

# ---------- tag shape variants that blend into the part (all below the body, coil untouched)
CER = {'ol': (19, 19, 18), 'dk': (97, 89, 82), 'sh': (139, 132, 126), 'md': (163, 152, 142),
       'lt': (186, 175, 164), 'hi': (226, 220, 212)}
MET = {'ol': (14, 13, 13), 'dk': (26, 25, 25), 'sh': (53, 52, 53), 'md': (79, 78, 79),
       'lt': (112, 110, 108), 'hi': (150, 149, 149)}
def _p(im, x, y, c): im.putpixel((x, y), tuple(c) + (255,))
def _noise(x, y): return (x * 73 + y * 151) % 11 == 0
def slots(im, colors, x0, y, pal, h=3):
    # recessed colour slots: dark lip top-left, light lip bottom-right, colour with a lit top row
    xs = [x0, x0 + 4, x0 + 8, x0 + 15]
    for c, bx in zip(colors, xs):
        for x in range(bx - 1, bx + 4):
            for yy in range(y - 1, y + h + 1):
                edge_tl = x == bx - 1 or yy == y - 1
                edge_br = x == bx + 3 or yy == y + h
                if edge_tl and not edge_br: _p(im, x, yy, pal['dk'])
                elif edge_br and not edge_tl: _p(im, x, yy, pal['hi'])
                elif not edge_tl and not edge_br: _p(im, x, yy, COL[c][1] if yy == y else COL[c][0])
def shape_ceramic(im, colors):
    # a ceramic skirt bulging out of the body bottom, same glaze and outline as the body
    x0, x1, y0, y1 = 33, 62, 21, 30
    for y in range(y0, y1 + 1):
        inset = 2 if y == y1 else 1 if y == y1 - 1 else 0
        for x in range(x0 + inset, x1 - inset + 1):
            edge = x in (x0 + inset, x1 - inset) or y == y1
            if edge and y > 23: c = CER['ol']
            elif y <= 23: c = CER['dk'] if y == 23 else CER['sh']
            elif y == 24: c = CER['hi'] if x < x1 - 3 else CER['lt']
            elif y >= y1 - 1: c = CER['dk']
            elif y == y1 - 2: c = CER['sh']
            else: c = CER['sh'] if _noise(x, y) else CER['md'] if x > x1 - 6 else CER['lt']
            _p(im, x, y, c)
    slots(im, colors, 39, 26, CER)
def shape_metal(im, colors):
    # a chamfered gunmetal plate like the end caps, with a light glaze strip holding the colours
    x0, x1, y0, y1 = 31, 64, 23, 31
    for y in range(y0, y1 + 1):
        ch = max(0, 2 - (y1 - y)) if y > y1 - 2 else 0
        for x in range(x0 + ch, x1 - ch + 1):
            edge = x in (x0 + ch, x1 - ch) or y in (y0, y1)
            c = MET['ol'] if edge else MET['hi'] if y == y0 + 1 else MET['dk'] if y >= y1 - 1 else MET['sh'] if _noise(x, y) else MET['md']
            _p(im, x, y, c)
    for x in (33, 62): _p(im, x, 26, MET['hi']); _p(im, x, 27, MET['ol'])      # rivets
    for x in range(37, 59):                                                    # glaze strip
        for y in range(25, 30):
            _p(im, x, y, CER['dk'] if y == 25 or x == 37 else CER['hi'] if y == 29 or x == 58 else CER['lt'])
    slots(im, colors, 39, 26, CER)
def shape_stand(im, colors):
    # a low gunmetal stand the resistor sits on (like the bulb/switch bases); drawn first, body on top
    x0, x1, y0, y1 = 14, 81, 14, 31
    for y in range(y0, y1 + 1):
        ch = 2 if y in (y0, y1) else 1 if y in (y0 + 1, y1 - 1) else 0
        for x in range(x0 + ch, x1 - ch + 1):
            edge = x in (x0 + ch, x1 - ch) or y in (y0, y1)
            if edge: c = MET['ol']
            elif y < 25: c = MET['sh'] if _noise(x, y) else MET['md']           # top face (mostly hidden)
            elif y == 25: c = MET['hi']                                        # front edge highlight
            else: c = MET['dk'] if y == y1 - 1 else MET['sh'] if _noise(x, y) else MET['md']
            _p(im, x, y, c)
    for x in (18, 77): _p(im, x, 27, MET['hi']); _p(im, x + 1, 28, MET['ol']); _p(im, x, 28, MET['lt'])   # bolts
    for x in range(36, 60):
        for y in range(26, 31):
            _p(im, x, y, CER['dk'] if y == 26 or x == 36 else CER['hi'] if y == 30 or x == 59 else CER['lt'])
    slots(im, colors, 39, 27, CER)
SHAPES = {'S1': shape_ceramic, 'S2': shape_metal, 'S3': shape_stand}
def shape_frames(kind, colors, N=12, hot=None):
    if hot is None: base = cw.gap_frames('on', N); off = 0
    else:
        sh = Image.open(OUT + f'anim/res_l{hot}.png'); sh = sh.resize((sh.width // 4, sh.height // 4), Image.NEAREST)
        a = cw.cool.getchannel('A')
        top = next(y for y in range(cw.cool.height) if sum(1 for x in range(cw.cool.width) if a.getpixel((x, y))) > 30)
        w = cw.cool.width; base = [sh.crop((i * w, 0, (i + 1) * w, sh.height)) for i in range(sh.width // w)]; off = 56 - top
    out = []
    for f in base:
        im = Image.new('RGBA', (f.width, f.height + PAD_B))
        if kind == 'S3':
            layer = Image.new('RGBA', (f.width, 40)); SHAPES[kind](layer, colors); im.paste(layer, (0, off), layer)
            im.paste(f, (0, 0), f)
        else:
            im.paste(f, (0, 0), f); layer = Image.new('RGBA', (f.width, 40)); SHAPES[kind](layer, colors); im.paste(layer, (0, off), layer)
        out.append(im)
    return out
def save_sheet(fr, name):
    w, h = fr[0].size; s = Image.new('RGBA', (w * len(fr), h))
    for i, f in enumerate(fr): s.paste(f, (i * w, 0), f)
    s.resize((s.width * 4, s.height * 4), Image.NEAREST).save(OUT + f'anim/{name}.png'); print(name, (w, h), len(fr))

if __name__ == '__main__':
    for k in SHAPES:
        for name, cols in SAMPLES.items(): save_sheet(shape_frames(k, cols), f'tag_{k}_{name}')
        save_sheet(shape_frames(k, SAMPLES['4k7'], hot=2), f'tag_{k}_hot')
