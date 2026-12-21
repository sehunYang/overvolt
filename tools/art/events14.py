# Overload (OVERVOLT) meter under the score (style guide section 2: a slanted cell bar). Deterministic: no random.
#   overvolt_meter.png  Codex frame (prompts/c/lamp_common.txt + overvolt.txt, candidate A): gunmetal housing, bolt badge
#                       at the left, hazard stripes under the window. Pixelized at 320 dots wide, saved x4. The window is
#                       repainted by code as ten dark slanted cells with steel ribs, so the code can light any fill level.
#   fill(im, f, ...)    lights the cells for gauge value f (0..1); each cell is 10 %, the last cell fills from its left.
#                       Cells 1-6 bulb yellow, 7 amber, 8-10 overheat red (style guide: red for the overload bar).
#   ovr_idle (8)     value held: a soft glint slides along the lit cells (loop).
#   ovr_rise (12)    an event adds to the gauge (here 40 % -> 65 %): new cells catch from the left with a white front.
#   ovr_warn (8)     70 % or more: red cells and the badge bolt pulse (loop).
#   ovr_full (16)    reaching 100 %: cells fill, the frame jolts, a white flash and sparks at the right end, then the
#                    cells flicker and die (the whole-screen explosion follows).
import os, sys, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
subprocess.run([sys.executable, H_ + '/pixelize.py', os.path.join(ROOT, '.art-work/gen/out/ovr_a.png'), OUT + 'c_ovr.png', '320', '1', '64', 'accent'], check=True)
G = Image.open(OUT + 'c_ovr.png').convert('RGBA')
for y in range(G.height):                                         # neutral greys: drop the faint blue cast
    for x in range(G.width):
        r, g, b, a = G.getpixel((x, y))
        if a and max(r, g, b) - min(r, g, b) < 14:
            v = (r * 3 + g * 6 + b) // 10; G.putpixel((x, y), (v + 1, v, max(0, v - 1), a))
W, H = G.size
X0, X1, Y0, Y1 = 59, 297, 14, 47                                # window inside the frame lip (measured on the pixelized frame)
print('window', X0, Y0, X1, Y1)
N = 10; SL = 12                                                   # slant: the top of a rib is SL dots right of its bottom
CW = (X1 - X0 + 1 - SL) / N
def u_of(x, y):                                                   # position along the bar, slant removed (0 .. N*CW)
    return x - X0 - (Y1 - y) / (Y1 - Y0) * SL
def cell_of(x, y):
    u = u_of(x, y)
    if u < 0 or u >= N * CW: return None, None
    i = int(u // CW); return i, u - i * CW
def rib(u): return u < 1.6
GLASS = (13, 12, 12)
base = G.copy()
for y in range(Y0, Y1 + 1):
    for x in range(X0, X1 + 1):
        i, w = cell_of(x, y)
        t = (y - Y0) / (Y1 - Y0)
        if i is None or rib(w):
            c = MET[3] if (i is not None and w < 0.8) else MET[1]
            if i is None: c = (9, 9, 9)
        else:
            c = mix((22, 21, 20), GLASS, t)                       # dark glass, a little lighter at the top
        put(base, x, y, c)
for x in range(X0, X1 + 1): put(base, x, Y0 - 1, (6, 6, 6)); put(base, x, Y1 + 1, MET[2])
def glint(im, k=1.0):                                             # fixed glass reflection, top left of the window
    for j in range(7):
        for d in range(2):
            put(im, X0 + 4 + j + d * 4, Y0 + 2 + (6 - j) // 2, mix(im.getpixel((X0 + 4 + j + d * 4, Y0 + 2 + (6 - j) // 2))[:3], (235, 235, 230), 0.55 * k))
glint(base)
base.resize((W * 4, H * 4), Image.NEAREST).save(PX + 'c/overvolt_meter.png')
LIT = [[HEAD, HOT, YEL, AMB]] * 6 + [[HOT, YEL, AMB, EMB]] + [[RED[4], RED[3], RED[2], RED[1]]] * 3
def fill(im, f, k=1.0, front=None, white=0.0, dead=False):
    """Light the cells for value f. k: brightness, front: u position of a white leading edge, white: flash amount."""
    for y in range(Y0, Y1 + 1):
        t = (y - Y0) / (Y1 - Y0)
        for x in range(X0, X1 + 1):
            i, w = cell_of(x, y)
            if i is None or rib(w): continue
            u = u_of(x, y); lit = f * N * CW - u
            if lit <= 0: continue
            pal = LIT[i]
            e = abs(t - 0.42) * 2                                 # glowing glass: hot core a little above the middle
            c = pal[0] if e < 0.16 else pal[1] if e < 0.42 else pal[2] if e < 0.78 else pal[3]
            if 0.42 <= e < 0.5 and dith(x, y, 0.5): c = pal[1]
            if 0.78 <= e < 0.88 and dith(x, y, 0.5): c = pal[2]
            if w < 2.6 or w > CW - 1.2: c = mix(c, pal[3], 0.5)     # cell edges next to the ribs a step darker
            if dead: c = mix((22, 21, 20), mix(c, (60, 20, 14), 0.6), 0.35 * k)
            else:
                c = mix((22, 21, 20), c, k)
                if front is not None and 0 <= front - u < 3: c = mix(c, (255, 255, 255), 0.85)
                if white: c = mix(c, (255, 255, 255), white)
            put(im, x, y, c)
    glint(im)
def badge(im, k):                                                 # the embossed bolt on the badge glows red
    for y in range(Y0, Y1 + 1):
        for x in range(4, X0 - 6):
            p = im.getpixel((x, y))
            if not (24 <= x <= 47 and 17 <= y <= 44): continue    # the bolt symbol only, not the badge screws
            if p[3] and lum(p) > 150: put(im, x, y, mix(p[:3], RED[3] if lum(p) > 190 else RED[2], k))
def frame(f, **kw):
    im = base.copy(); fill(im, f, **kw); return im
def sweep(im, f, pos):                                            # soft glint band over the lit cells
    for y in range(Y0, Y1 + 1):
        for x in range(X0, X1 + 1):
            i, w = cell_of(x, y)
            if i is None or rib(w): continue
            u = u_of(x, y)
            if u < f * N * CW and abs(u - pos) < 4: put(im, x, y, mix(im.getpixel((x, y))[:3], (255, 255, 240), 0.35 * (1 - abs(u - pos) / 4)))
L = N * CW
save('ovr_idle', [(lambda im, p: (sweep(im, .4, p), im)[1])(frame(.4), -8 + p * (L * .4 + 16) / 8) for p in range(8)])
def rise(f_):
    v = .4 + .25 * min(1, f_ / 8)
    im = frame(v, front=v * L if f_ <= 8 else None)
    if f_ in (1, 3): fill(im, v, white=0.35)
    return im
save('ovr_rise', [rise(f) for f in range(12)])
WARN = [1, .85, .7, .6, .55, .6, .75, .9]
def warn(f_):
    im = frame(.78, k=WARN[f_]); badge(im, (WARN[f_] - .5) * 2); return im
save('ovr_warn', [warn(f) for f in range(8)])
SH = [0, 0, 0, 2, -2, 1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
def full(f_):
    pad = 12
    im = Image.new('RGBA', (W + pad * 2, H + pad * 2))
    v = min(1, .78 + .22 * f_ / 3)
    if f_ < 3: g = frame(v, front=v * L)
    elif f_ < 7: g = frame(1, white=[.9, .6, .35, .2][f_ - 3]); badge(g, 1)
    else: g = frame(1, k=[1, .2, .8, .1, .5, 0, .25, 0, 0][f_ - 7], dead=f_ >= 12 or f_ in (8, 10)); badge(g, max(0, 1 - (f_ - 7) / 5))
    im.alpha_composite(g, (pad + SH[f_], pad))
    if f_ >= 3: burst(im, pad + X1 - 2, pad + Y0 + 8, f_ - 3, 9, 4, spread=(-160, 20), sp0=2.2, life0=6)
    if f_ >= 4: burst(im, pad + X1 - 30, pad + Y0 + 2, f_ - 4, 6, 9, spread=(-120, -40), sp0=1.8)
    return im
save('ovr_full', [full(f) for f in range(16)])
