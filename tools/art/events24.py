# Wire-ink gauge (spec 1.2 D1, style guide 12): the ink shows only while drawing, as a small tube beside the cursor
# (PC); on mobile the same tube stands in the left console. The fill (20 cells, one dot apart) is drawn by the code
# into the empty window. Deterministic: no random.
#   ink_tube.png      Codex (prompts/c/lamp_common.txt + ink_tube.txt, candidate 1 of 2) pixelized at 80 dots tall,
#                     40 colours + accent, saved x4: gunmetal capsule, copper wire spool on top with a loose end, long
#                     empty dark glass window, brass foot. WINDOW (x0, y0, x1, y1) is printed for the code.
#   ink_show (8, once)      the tube pops out beside the cursor (scale from the cursor side, overshoot, glint).
#   ink_draw (8, loop)      while a wire is being drawn the spool turns (windings roll downward).
#   ink_empty (10, loop)    ink 0: the window rim flashes red and sparks fizz from the loose wire end.
#   ink_refill_fx (12, once) overlay above the fill: +5 on a circuit clear, a light surge runs up the window, the
#                           spool flashes.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
SRC = Image.open(os.path.join(ROOT, '.art-work/gen/out/ink_tube_1.png')).convert('RGBA')
SRC = SRC.crop(SRC.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()); SRC.save(OUT + 'ink_src.png')
subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + 'ink_src.png', OUT + 'c_ink.png', '80', '1', '40', 'accent'], check=True)
G = Image.open(OUT + 'c_ink.png').convert('RGBA'); p = G.load()
W, H = G.size
for y in range(H):                                                # neutral greys: drop the faint blue cast
    for x in range(W):
        r, g, b, a = p[x, y]
        if a and max(r, g, b) - min(r, g, b) < 14:
            v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
# the window: the largest dark area in the middle column, then its bounding box shrunk to fully dark rows/cols
def dark(q): return q[3] and lum(q) < 46
cx = W // 2; ys = [y for y in range(H) if dark(p[cx, y])]
seg = []; cur = []
for y in ys:
    if cur and y != cur[-1] + 1: seg.append(cur); cur = []
    cur.append(y)
seg.append(cur); col = max(seg, key=len)
y0, y1 = col[0], col[-1]; ym = (y0 + y1) // 2
x0 = cx; x1 = cx
while dark(p[x0 - 1, ym]): x0 -= 1
while dark(p[x1 + 1, ym]): x1 += 1
for y in range(y0, y1 + 1):                                       # a clean flat dark window for the code to fill
    for x in range(x0, x1 + 1): p[x, y] = (14, 13, 12, 255) if (x in (x0, x1) or y in (y0, y1)) else (20, 19, 18, 255)
G.resize((W * 4, H * 4), Image.NEAREST).save(PX + 'c/ink_tube.png')
COP = [(x, y) for y in range(H) for x in range(W) if p[x, y][3] and p[x, y][0] > 120 and p[x, y][0] - p[x, y][2] > 60 and y < y0]
SPOOL = [(x, y) for x, y in COP if y < y0 - 4]
sx1 = max(x for x, _ in SPOOL); sy1 = max(y for _, y in SPOOL)
END = [(sx1, sy1 - 1), (sx1 + 1, sy1), (sx1 + 1, sy1 + 1), (sx1 + 2, sy1 + 2), (sx1 + 2, sy1 + 3)]   # pixelization lost the loose end: redraw it
for i_, (x, y) in enumerate(END):
    if 0 <= x < W and 0 <= y < H: p[x, y] = ((214, 120, 60, 255) if i_ % 2 else (176, 88, 42, 255))
end = END[-1]
G.resize((W * 4, H * 4), Image.NEAREST).save(PX + 'c/ink_tube.png')
print('size', (W, H), 'WINDOW', (x0, y0, x1, y1), 'copper', len(COP), 'wire end', end)
PAD = 6
FW, FH = W + 2 * PAD, H + 2 * PAD
def framed(im, k=1.0, anchor_x=0):
    f = Image.new('RGBA', (FW, FH))
    if k >= 0.999 and k <= 1.001: f.alpha_composite(im, (PAD, PAD)); return f
    w, h = max(1, round(W * k)), max(1, round(H * k)); s = im.resize((w, h), Image.NEAREST)
    f.alpha_composite(s, (PAD + (0 if anchor_x == 0 else W - w), PAD + (H - h) // 2)); return f
def spin(im, f, back=False, glow=0.0):
    q = im.load(); ph = (-f if back else f) * 2
    for x, y in SPOOL:
        c = q[x, y]; band = (y - ph) % 8
        k = 0.5 if band < 2 else (-0.35 if band in (4, 5, 6) else 0)
        c2 = mix(c[:3], (255, 214, 150), k) if k > 0 else mix(c[:3], (40, 20, 10), -k)
        if glow: c2 = mix(c2, (255, 240, 200), glow)
        q[x, y] = (*c2, c[3])
    return im
# show: pops out from the cursor side (left edge anchored), overshoots, a glint runs down the window rim
KS = [0.2, 0.5, 0.85, 1.1, 0.97, 1.02, 1, 1]
fr = []
for i, k in enumerate(KS):
    im = G.copy()
    if i >= 4:
        q = im.load(); gy = y0 + (i - 4) * (y1 - y0) // 3
        for y in range(gy, min(y1, gy + 6)):
            for x in (x0 - 1, x1 + 1):
                if q[x, y][3]: q[x, y] = (*mix(q[x, y][:3], (255, 246, 220), 0.7 * (1 - (y - gy) / 6)), 255)
    fr.append(framed(im, k))
save('ink_show', fr)
save('ink_draw', [framed(spin(G.copy(), f)) for f in range(8)])
# empty: rim flashes red, the loose end fizzes (a short spark burst every few frames)
SP = [[(2, -3), (4, -1), (3, 2)], [(5, -5), (7, -2)], [(8, -6)], [], [(1, 2), (3, 4), (-2, 3)], [(2, 5), (-3, 6)], [], [(3, -2), (5, 0)], [(6, -3)], []]
fr = []
for i in range(10):
    im = G.copy(); q = im.load(); t = 1 - (i % 5) / 4
    for y in range(y0 - 1, y1 + 2):
        for x in range(x0 - 1, x1 + 2):
            if (x in (x0 - 1, x1 + 1) or y in (y0 - 1, y1 + 1)) and q[x, y][3]: q[x, y] = (*mix(q[x, y][:3], (226, 54, 36), 0.85 * t), 255)
    f = framed(im); fq = f.load(); ex, ey = end[0] + PAD, end[1] + PAD
    for dx, dy in SP[i]:
        for (a, b), c in (((0, 0), (255, 246, 210)), ((1, 0), (255, 196, 80)), ((0, 1), (255, 140, 50))):
            X, Y = ex + dx + a, ey + dy + b
            if 0 <= X < FW and 0 <= Y < FH: fq[X, Y] = (*c, 255)
    if SP[i]: fq[ex, ey] = (255, 250, 230, 255)
    fr.append(f)
save('ink_empty', fr)
# refill overlay: transparent except the surge running up the window and the spool flash
fr = []
for i in range(12):
    f = Image.new('RGBA', (FW, FH)); fq = f.load()
    top = y1 - (y1 - y0 + 4) * min(1, i / 8); fade = 1 if i < 9 else (12 - i) / 4
    for y in range(y0 + 1, y1):
        d = y - top
        if d < -1: continue
        if d < 3: a = 255                                         # bright head
        else: a = int(150 * max(0.25, 1 - d / 26))                # warm trail down to the bottom
        a = int(a * fade)
        for x in range(x0 + 1, x1):
            if d < 3 or dith(x, y, 0.75): fq[x + PAD, y + PAD] = ((255, 250, 225) if d < 3 else (255, 214, 120)) + (a,)
    for y in (y0 - 1, y1 + 1):                                    # rim glints with the head
        pass
    if i < 10:
        hy = int(top) + PAD
        for x in (x0 - 1 + PAD, x1 + 1 + PAD):
            for yy in (hy, hy + 1):
                if PAD + y0 <= yy <= PAD + y1: fq[x, yy] = (255, 246, 210, int(220 * fade))
    if 7 <= i <= 10:
        a = int(200 * (1 - abs(i - 8.5) / 2))
        for x, y in SPOOL: fq[x + PAD, y + PAD] = (255, 240, 200, a)
    fr.append(f)
save('ink_refill_fx', fr)
print('frames', FW, FH, 'window in frame', (x0 + PAD, y0 + PAD, x1 + PAD, y1 + PAD))
