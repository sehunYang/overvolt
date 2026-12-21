# Game cursors (spec 1.2 drawing, 1.3 carry, 2.3b blackout flashlight). Shown at 1.5 px per dot (36 px on 1920),
# drawn by the game (Pixi), not the OS cursor. Deterministic: no random.
#   cur_<kind>.png   Codex (prompts/c/goal_common.txt + cursors.txt, candidate 1 of 2, one sheet of five cut apart),
#                    pixelized at 24 dots, 32 colours + accent, centred in a 28x28 frame, saved x4. HOT gives each
#                    hotspot (the pixel that points) in frame dots. Kinds: point (arrow), iron (soldering-iron tip:
#                    drawing wire), erase (eraser block), grab (tweezers: carrying a part), lamp (flashlight in a
#                    blackout; the light circle itself is the code's mask).
#   cur_point_press (4, once)  click: the arrow sinks a dot and its edge flashes.
#   cur_iron_hot (6, loop)     drawing: the tip glows and a spark flicks off it.
#   cur_erase_rub (6, loop)    erasing: the block rubs side to side and crumbs fall.
#   cur_grab_close (5, once)   picking up: the jaws close.
#   cur_lamp_flicker (8, loop) blackout: the lens breathes and flickers.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
KINDS = ['point', 'iron', 'erase', 'grab', 'lamp']
N, F = 24, 28
SRC = Image.open(os.path.join(ROOT, '.art-work/gen/out/cursors_1.png')).convert('RGBA')
al = SRC.split()[3].point(lambda v: 255 if v > 40 else 0)
cols = [any(al.getpixel((x, y)) for y in range(0, SRC.height, 2)) for x in range(SRC.width)]
runs = []; s = None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 40: runs.append((s, x))
        s = None
assert len(runs) == 5, runs
# the lamp was redrawn (teacher: the first one looked wrong): prompts/c/cursor_lamp.txt, the first of three on its sheet
# (a stubby gunmetal flashlight with a big brass-rimmed lens, held diagonally, lens up-left, no beam: the light circle
# around it is the code's blackout mask)
LSRC = Image.open(os.path.join(ROOT, '.art-work/gen/out/cursor_lamp_3.png')).convert('RGBA')
la = LSRC.split()[3].point(lambda v: 255 if v > 40 else 0)
lc = [any(la.getpixel((x, y)) for y in range(0, LSRC.height, 2)) for x in range(LSRC.width)]
lruns = []; s_ = None
for x, c in enumerate(lc + [False]):
    if c and s_ is None: s_ = x
    if not c and s_ is not None:
        if x - s_ > 40: lruns.append((s_, x))
        s_ = None
assert len(lruns) == 3, lruns
SRCS = {k: (SRC, r) for k, r in zip(KINDS, runs)}; SRCS['lamp'] = (LSRC, lruns[0])
CUR = {}
for k in KINDS:
    src_, (x0, x1) = SRCS[k]
    part = src_.crop((x0, 0, x1, src_.height)); part = part.crop(part.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox())
    tmp = OUT + 'cur_src_' + k + '.png'; part.save(tmp)
    subprocess.run([sys.executable, H_ + '/pixelize.py', tmp, OUT + 'c_cur_' + k + '.png', str(N), '1', '32', 'accent'], check=True)
    im = Image.open(OUT + 'c_cur_' + k + '.png').convert('RGBA'); p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
            if a and a < 255: p[x, y] = (r, g, b, 255)
    fr = Image.new('RGBA', (F, F)); fr.alpha_composite(im, ((F - im.width) // 2, (F - im.height) // 2))
    CUR[k] = fr
    fr.resize((F * 4, F * 4), Image.NEAREST).save(PX + 'c/cur_' + k + '.png')
def opaque(im): return [(x, y) for y in range(F) for x in range(F) if im.getpixel((x, y))[3]]
def bright(im): return [(x, y) for x, y in opaque(im) if lum(im.getpixel((x, y))) > 175 and im.getpixel((x, y))[0] > im.getpixel((x, y))[2] + 30]
HOT = {}
pts = opaque(CUR['point']); HOT['point'] = min(pts, key=lambda q: q[0] + q[1])
pts = opaque(CUR['iron']); HOT['iron'] = min(pts, key=lambda q: q[0] - q[1])
pts = opaque(CUR['erase']); HOT['erase'] = min(pts, key=lambda q: q[0] - q[1])
pts = opaque(CUR['grab']); bot = max(y for _, y in pts); xs = [x for x, y in pts if y >= bot - 1]; HOT['grab'] = ((min(xs) + max(xs)) // 2, bot)
lens = bright(CUR['lamp'])
_core = [q for q in lens if lum(CUR['lamp'].getpixel(q)) > 215] or lens   # the lens core (the cone ahead of it is dimmer)
HOT['lamp'] = (round(sum(x for x, _ in _core) / len(_core)), round(sum(y for _, y in _core) / len(_core)))
print('HOT', HOT)
def shift(im, dx, dy):
    f = Image.new('RGBA', (F, F)); f.alpha_composite(im, (dx, dy)); return f
# point: press
P = CUR['point']; fr = []
for i, (d, fl) in enumerate([(0, 0), (1, 0.8), (1, 0.4), (0, 0)]):
    im = shift(P, d, d); q = im.load()
    if fl:
        for x, y in opaque(im):
            c = q[x, y]
            if c[0] > c[2] + 25 and lum(c) > 90: q[x, y] = (*mix(c[:3], (255, 240, 190), fl), 255)
    fr.append(im)
save('cur_point_press', fr)
# iron: the tip (warm bright pixels near the hotspot) glows, a spark flicks off
I = CUR['iron']; hx, hy = HOT['iron']; fr = []
TIPS = [(x, y) for x, y in opaque(I) if math.hypot(x - hx, y - hy) < 4]
SPK = [[(-2, 1)], [(-3, 2), (-1, 3)], [(-4, 4)], [], [(-2, -1)], [(-3, -2)]]
for i in range(6):
    im = I.copy(); q = im.load(); g = 0.5 + 0.5 * math.sin(2 * math.pi * i / 6)
    for x, y in TIPS:
        d = math.hypot(x - hx, y - hy); k = (1 - d / 4) * (0.45 + 0.55 * g)
        q[x, y] = (*mix(q[x, y][:3], (255, 236, 160), k), 255)
    for dx, dy in SPK[i]:
        X, Y = hx + dx, hy + dy
        if 0 <= X < F and 0 <= Y < F and not q[X, Y][3]: q[X, Y] = (255, 214, 110, 255)
    fr.append(im)
save('cur_iron_hot', fr)
# erase: rub side to side, crumbs drop from the hotspot
E = CUR['erase']; hx, hy = HOT['erase']; fr = []
for i, dx in enumerate([0, 1, 2, 1, 0, -1]):
    im = shift(E, dx, 0); q = im.load()
    for j in range(3):
        cy = hy + 1 + (i + j * 2) % 5; cx = hx + 1 + j * 2 - (i % 2)
        if 0 <= cx < F and 0 <= cy < F and not q[cx, cy][3]: q[cx, cy] = (196, 186, 170, 255) if j % 2 else (150, 142, 130, 255)
    fr.append(im)
save('cur_erase_rub', fr)
# grab: the lower half of the jaws closes in toward the middle
G = CUR['grab']; pts = opaque(G); top = min(y for _, y in pts); bot = max(y for _, y in pts); mid = HOT['grab'][0]; fr = []
for k in [0, 0.35, 0.7, 0.9, 1.0]:
    im = Image.new('RGBA', (F, F)); q = im.load(); src = G.load()
    for x, y in pts:
        t = max(0, (y - (top + (bot - top) * 0.35)) / ((bot - top) * 0.65))
        nx = int(round(x + (mid - x) * 0.8 * k * t))
        if not q[nx, y][3] or abs(x - mid) > abs(nx - mid): q[nx, y] = src[x, y]
    fr.append(im)
save('cur_grab_close', fr)
# lamp: the lens breathes and flickers
L = CUR['lamp']; fr = []
for i, k in enumerate([1, 0.85, 1, 0.95, 0.6, 1, 0.9, 1]):
    im = L.copy(); q = im.load()
    for x, y in lens:
        c = q[x, y]; q[x, y] = (*(mix(c[:3], (255, 250, 230), 0.4 * (k - 0.6) / 0.4) if k >= 0.6 else c[:3]), 255) if k > 0.7 else (*mix(c[:3], (120, 96, 50), 0.5), 255)
    fr.append(im)
save('cur_lamp_flicker', fr)
