# Capacitor charge gauge and rheostat slider (spec 2.3: the capacitor shows a charge gauge; the rheostat is set with
# the mouse wheel on PC, and on mobile a tap opens a slider). Deterministic: no random.
#   cap_gauge.png    Codex (prompts/c/lamp_common.txt + cap_gauge.txt, sheet 1 of 2, variant 1: brass edge, rivet)
#                    pixelized at 60 dots wide, x4. The window is wiped and printed again as 10 even empty cells
#                    (CELLS printed for the code, which lights cells for the charge).
#   cap_gauge_full (8, loop)   all 10 cells lit: the bolt emblem flashes, light runs along the cells.
#   cap_gauge_warn (8, loop)   near the rated voltage: the window rim blinks red, the bolt glows red.
#   cap_gauge_drain (6, loop)  discharging: a dim pulse runs right to left over the lit cells (overlay on the cells).
#   rheo_knob.png    Codex (rheo_knob.txt, sheet 1 of 2, variant 1: gunmetal block, brass cap) pixelized at 20 dots
#                    tall: clamps the rod, contact finger down to the coil. HOLE = the rod's row in the knob.
#   rheo_knob_hold (6, loop)   held / hovered: the knob lifts a dot, its rim glows, the finger sparks on the coil.
#   rheo_slider.png  Codex (rheo_slider.txt, candidate 1 of 2) pixelized at 200 dots wide: mobile pop-up slider plate.
#                    The thumb is cut out into rheo_thumb.png and its place in the slot filled; the ticks are wiped
#                    and printed again as 11 even ticks (TICKS printed: thumb centre x for 0, 10 ... 100 %).
#   rheo_slider_open (8, once) the plate pops up from below (squashed thin, overshoot, settles), the thumb drops in.
#   rheo_thumb_hold (6, loop)  the thumb under the finger: brass grip glows, the slot under it sparks.
import os, sys, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
def pix(src, box, name, size, nc):
    s = Image.open(os.path.join(ROOT, '.art-work/gen/out/' + src)).convert('RGBA').crop(box); s.save(OUT + name + '_src.png')
    subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + name + '_src.png', OUT + name + '.png', str(size), '1', str(nc), 'accent'], check=True)
    return Image.open(OUT + name + '.png').convert('RGBA')
def neutral(im):
    p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
    return im
def x4(im): return im.resize((im.width * 4, im.height * 4), Image.NEAREST)
def brass(q): return q[3] and q[0] > 110 and q[0] - q[2] > 28
YEL = [(120, 84, 30), (196, 140, 48), (242, 193, 78), (255, 230, 150), (255, 248, 222)]

# ---------------- capacitor charge gauge
G = neutral(pix('cap_gauge_1.png', (26, 441, 498, 593), 'c_capg', 60, 32)); p = G.load(); W, H = G.size
# the window's brass rim at 60 dots (read off the pixel map): x 11..53, y 4..12; the bolt emblem is left of x 10
RX0, RY0, RX1, RY1 = 11, 4, 53, 12
for x in range(RX0, RX1 + 1):
    for y in (RY0, RY1): p[x, y] = (176, 130, 58, 255) if y == RY0 else (120, 86, 40, 255)
for y in range(RY0, RY1 + 1):
    p[RX0, y] = (150, 108, 48, 255); p[RX1, y] = (120, 86, 40, 255)
wx0, wx1, wy0, wy1 = RX0 + 1, RX1 - 1, RY0 + 1, RY1 - 1
emb = [x for x in range(0, 10)]
n = 10; cw = (wx1 - wx0 + 1 - (n + 1)) // n            # 1-dot ribs between and around the cells
pad = (wx1 - wx0 + 1) - (n * cw + n + 1); wx0 += pad // 2
CELLS = []
for y in range(wy0, wy1 + 1):
    for x in range(wx0 - (pad // 2), wx1 + 1): p[x, y] = (24, 23, 22, 255)
for i in range(n):
    a = wx0 + 1 + i * (cw + 1); CELLS.append((a, wy0 + 1, a + cw - 1, wy1 - 1))
    for y in range(wy0 + 1, wy1):
        for x in range(a, a + cw): p[x, y] = (30, 29, 28, 255) if y > wy0 + 1 else (38, 37, 36, 255)
for i in range(n + 1):
    x = wx0 + i * (cw + 1)
    for y in range(wy0, wy1 + 1): p[x, y] = (14, 13, 12, 255)
EMB = [(x, y) for y in range(H) for x in range(0, 10) if brass(p[x, y])]
RIMG = [(x, RY0) for x in range(RX0, RX1 + 1)] + [(x, RY1) for x in range(RX0, RX1 + 1)] + [(RX0, y) for y in range(RY0, RY1)] + [(RX1, y) for y in range(RY0, RY1)]
x4(G).save(PX + 'c/cap_gauge.png')
print('cap_gauge', (W, H), 'CELLS', CELLS[0], '...', CELLS[-1])
def lit(im, k, col=None):                              # light the first k cells (what the code does), for the demo frames
    q = im.load()
    for i in range(k):
        a, b, c, d = CELLS[i]
        for y in range(b, d + 1):
            for x in range(a, c + 1): q[x, y] = (*(col or (YEL[3] if y == b else YEL[2] if y < d else YEL[1])), 255)
    return im
save('cap_gauge_lit', [lit(G.copy(), k) for k in range(11)])   # demo: 0..10 cells (the game lights cells itself)
fr = []
for f in range(8):
    im = lit(G.copy(), 10); q = im.load()
    hx = CELLS[0][0] + (CELLS[-1][2] - CELLS[0][0] + 8) * f / 7 - 4
    for i, (a, b, c, d) in enumerate(CELLS):
        for y in range(b, d + 1):
            for x in range(a, c + 1):
                if abs(x - hx) < 2.5: q[x, y] = (*YEL[4], 255)
    for x, y in EMB: q[x, y] = (*mix(q[x, y][:3], YEL[4], [0.9, 0.6, 0.3, 0, 0, 0, 0.3, 0.6][f]), 255)
    fr.append(im)
save('cap_gauge_full', fr)
fr = []
for f in range(8):
    im = lit(G.copy(), 9); q = im.load(); t = [1, 0.8, 0.5, 0.2, 0, 0.2, 0.5, 0.8][f]
    for x, y in RIMG: q[x, y] = (*mix(q[x, y][:3], (226, 54, 36), 0.85 * t), 255)
    for x, y in EMB: q[x, y] = (*mix(q[x, y][:3], (246, 120, 48), 0.8 * t), 255)
    fr.append(im)
save('cap_gauge_warn', fr)
fr = []
for f in range(6):
    o = Image.new('RGBA', (W, H)); q = o.load(); hx = CELLS[-1][2] - (CELLS[-1][2] - CELLS[0][0]) * f / 5
    for a, b, c, d in CELLS:
        for y in range(b, d + 1):
            for x in range(a, c + 1):
                if 0 <= hx - x < 5: q[x, y] = (20, 16, 10, int(150 * (1 - (hx - x) / 5)))
    fr.append(o)
save('cap_gauge_drain', fr)

# ---------------- rheostat knob
K = neutral(pix('rheo_knob_1.png', (40, 225, 487, 852), 'c_knob', 20, 32)); kp = K.load(); KW, KH = K.size
# the rod passes through the side lugs: their holes are the darkest dots in the lug columns
lug = [(x, y) for x in list(range(0, 3)) + list(range(KW - 3, KW)) for y in range(KH) if kp[x, y][3]]
HOLE = round(sum(y for _, y in lug) / max(1, len(lug)))
for y in range(KH):                                    # a little brighter than the rheostat's dark posts
    for x in range(KW):
        c = kp[x, y]
        if c[3] and not brass(c): kp[x, y] = (*mix(c[:3], (205, 202, 196), 0.18), 255)
K2 = Image.new('RGBA', (KW + 2, KH + 1)); K2.alpha_composite(K, (1, 0)); q2 = K2.load()
for y in range(KH + 1):                                # 1-dot dark outline so it reads against the frame
    for x in range(KW + 2):
        if q2[x, y][3] == 0 and any(0 <= x + dx < KW + 2 and 0 <= y + dy < KH + 1 and q2[x + dx, y + dy][3] == 255 and q2[x + dx, y + dy] != (12, 11, 11, 255)
                                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): q2[x, y] = (12, 11, 11, 255)
K = K2; kp = K.load(); KW, KH = K.size
x4(K).save(PX + 'c/rheo_knob.png')
print('rheo_knob', (KW, KH), 'HOLE row', HOLE, '(put it on the rheostat rod: row 2-3 of rheostat_96 at 96 dots)')
RODY, X0, X1 = 3, 25, 69                              # rod row in the rheostat; knob centre x for 0 and 100 %
TOPPAD = HOLE - RODY + 2                              # room above the rheostat for the knob (and the lift)
fr = []
for f in range(6):
    o = Image.new('RGBA', (KW + 8, KH + 6)); o.alpha_composite(K, (4, 1)); q = o.load()
    for y in range(o.height):
        for x in range(o.width):
            if q[x, y][3] == 0 and any(0 <= x + dx < o.width and 0 <= y + dy < o.height and q[x + dx, y + dy][3] == 255 and lum(q[x + dx, y + dy]) > 30
                                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) and y < KH - 3:
                if dith(x + f, y, 0.55 + 0.25 * (f % 2)): q[x, y] = (255, 214, 120, 170)
    tip = (4 + KW // 2, KH)
    for i, (dx, dy) in enumerate([[(0, 1), (-2, 0)], [(2, 0), (1, 2)], [(-1, 1)], [(-3, 1), (2, 1)], [(1, 0)], []][f]):
        X, Y = tip[0] + dx, tip[1] + dy
        if 0 <= X < o.width and 0 <= Y < o.height: q[X, Y] = (*YEL[4 - i], 255)
    fr.append(o)
save('rheo_knob_hold', fr)
rh = small('rheostat_96.png')
fr = []                                                # demo: the knob rides the rod from 0 to 100 % and back
for f in range(24):
    t = f / 11 if f < 12 else (23 - f) / 11; cxk = round(X0 + (X1 - X0) * (0.5 - 0.5 * __import__('math').cos(__import__('math').pi * t)))
    im = Image.new('RGBA', (96, rh.height + TOPPAD)); im.alpha_composite(rh, (0, TOPPAD)); im.alpha_composite(K, (cxk - KW // 2, TOPPAD + RODY - HOLE)); fr.append(im)
save('rheo_knob_demo', fr)

# ---------------- mobile slider
S = neutral(pix('rheo_slider_1.png', (8, 326, 1528, 724), 'c_slider', 200, 40)); sp = S.load(); SW, SH = S.size
def isbrass(c): return c[3] and c[0] > 120 and c[0] - c[2] > 40
# read off the 200-dot pixel map: slot y 19..28 over x 12..154, thumb box x 38..71 y 8..33, ticks in rows 34..41,
# value window x 158..187 y 14..33
sx0, sy0, sx1, sy1 = 12, 19, 154, 28
tx0, ty0, tx1, ty1 = 40, 9, 69, 32
FX0, FX1 = 37, 74                                     # the cut-out area, with the thumb's shadow
thumb = S.crop((tx0, ty0, tx1 + 1, ty1 + 1)); tq = thumb.load(); TW, TH = thumb.size
for y in range(TH):                                    # keep only the thumb: its steel frame and brass grip
    for x in range(TW):
        if (x < 1 or x > TW - 2) and (y < 2 or y > TH - 3): tq[x, y] = (0, 0, 0, 0)
for x in range(FX0, FX1 + 1):                          # its place in the plate: the same rows 40 dots to the right
    for y in range(ty0 - 1, ty1 + 2): sp[x, y] = sp[x + 40, y]
for y in range(34, 42):                                # wipe the uneven ticks with the plate row under them
    for x in range(sx0 + 2, sx1 + 1): sp[x, y] = sp[x, 44 + (y % 2)]
TICKS = [round(29 + (137 - 29) * i / 10) for i in range(11)]
for i, x in enumerate(TICKS):
    for y in range(35, 42 if i in (0, 5, 10) else 39):
        sp[x, y] = (16, 15, 14, 255); sp[x + 1, y] = (120, 118, 114, 255)
WINDOW = (158, 14, 187, 33)
x4(S).save(PX + 'c/rheo_slider.png'); x4(thumb).save(PX + 'c/rheo_thumb.png')
TCY = (sy0 + sy1) // 2
print('rheo_slider', (SW, SH), 'slot', (sx0, sy0, sx1, sy1), 'TICKS', TICKS, 'thumb', (TW, TH), 'thumb centre y', TCY, 'WINDOW', WINDOW)
PADS = 10
FW, FH = SW + 2 * PADS, SH + 2 * PADS
fr = []
for f, (k, drop) in enumerate([(0.08, None), (0.45, None), (1.08, None), (0.96, None), (1.0, -8), (1.0, -3), (1.0, 1), (1.0, 0)]):
    o = Image.new('RGBA', (FW, FH))
    h = max(1, round(SH * k)); s = S.resize((SW, h), Image.NEAREST); o.alpha_composite(s, (PADS, PADS + SH - h))
    if drop is not None: o.alpha_composite(thumb, (PADS + TICKS[3] - TW // 2, PADS + TCY - TH // 2 + drop))
    fr.append(o)
save('rheo_slider_open', fr)
fr = []
for f in range(6):
    o = Image.new('RGBA', (TW + 8, TH + 8)); o.alpha_composite(thumb, (4, 4)); q = o.load()
    for y in range(o.height):
        for x in range(o.width):
            c = q[x, y]
            if isbrass(c): q[x, y] = (*mix(c[:3], YEL[4], [0.5, 0.3, 0.15, 0.3, 0.5, 0.6][f]), 255)
            elif c[3] == 0 and any(0 <= x + dx < o.width and 0 <= y + dy < o.height and q[x + dx, y + dy][3] == 255 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                if dith(x + f, y, 0.6): q[x, y] = (255, 214, 120, 160)
    fr.append(o)
save('rheo_thumb_hold', fr)
