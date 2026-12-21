# Explanation screen after a stage clear (spec 3.7): the player's circuit with the real computed values on it.
# Deterministic: no random.
#   note_tag.png     Codex (prompts/c/lamp_common.txt + note_tag.txt, sheet 2 of 2, variant 1: needle leg), pixelized
#                    at 72 dots wide, 32 colours + accent, x4. A value tag: gunmetal plate, empty dark glass window
#                    (the value is written by the code), a steel needle whose tip touches the wire or part.
#                    WINDOW and TIP are printed for the code.
#   note_pop (8, once)    the tag drops onto its spot, the needle stabs in (tiny spark at the tip), the glass flashes.
#   note_idle (12, loop)  a glint runs once around the brass rim of the window, then rests.
#   note_dim              the tag of an earlier step: darker (the current step's tags stay bright).
#   charge_bead (6, loop) a glowing charge bead (the same yellow bead as the concept cards), 13x13 dots, dark rim. The code moves
#                         it along the wires; more beads per second = more current.
#   node_pulse (8, once)  a ring that spreads from a junction when the explanation talks about it, 31x31 dots.
#   printout.png     Codex (printout.txt, candidate 2 of 2) pixelized at 320 dots, 40 colours + accent, turned a
#                    quarter clockwise so the printer bar is on the right and the paper comes out to the left: the
#                    oldest point is at the far left, time runs left to right. 16 x 8 grid; the curve, the
#                    target band and the marks are printed by the code. PAPER and GRID are printed for the code.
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

# ---------------- value tag
T = neutral(pix('note_tag_2.png', (40, 380, 492, 712), 'c_note', 72, 32)); p = T.load()
W, H = T.size
def brass(q): return q[3] and q[0] > 110 and q[0] - q[2] > 28
ym = 13; x0 = W // 2; x1 = W // 2                     # the window: everything inside the brass rim on the middle row
while not brass(p[x0 - 1, ym]): x0 -= 1
while not brass(p[x1 + 1, ym]): x1 += 1
y0 = ym; y1 = ym
while not brass(p[W // 2, y0 - 1]): y0 -= 1
while not brass(p[W // 2, y1 + 1]): y1 += 1
for y in range(y0, y1 + 1):                           # flat dark glass for the value
    for x in range(x0, x1 + 1): p[x, y] = (16, 15, 14, 255) if (x in (x0, x1) or y in (y0, y1)) else (22, 21, 20, 255)
tip = max((y, x) for y in range(H) for x in range(W) if p[x, y][3]); TIP = (tip[1], tip[0])
x4(T).save(PX + 'c/note_tag.png')
RIM = []                                              # brass rim pixels around the window, in order round the ring
for x in range(x0 - 1, x1 + 2): RIM.append((x, y0 - 1))
for y in range(y0, y1 + 1): RIM.append((x1 + 1, y))
for x in range(x1 + 1, x0 - 2, -1): RIM.append((x, y1 + 1))
for y in range(y1, y0 - 1, -1): RIM.append((x0 - 1, y))
TOP = 16                                              # room above for the drop
FW, FH = W, H + TOP
def at(im, dy=0, ghost=None):
    f = Image.new('RGBA', (FW, FH))
    if ghost is not None:
        g = im.copy(); g.putalpha(g.getchannel('A').point(lambda v: v * 30 // 100)); f.alpha_composite(g, (0, TOP + ghost))
    f.alpha_composite(im, (0, TOP + dy)); return f
def glass(im, k):
    q = im.load()
    for y in range(y0 + 1, y1):
        for x in range(x0 + 1, x1):
            if dith(x, y, k): q[x, y] = (*mix(q[x, y][:3], (255, 244, 205), 0.75), 255)
    return im
def spark(f, i):
    q = f.load(); tx, ty = TIP[0], TIP[1] + TOP
    pts = {3: [(0, 0, 0), (-2, -1, 1), (2, -1, 1), (-3, -2, 2), (3, -2, 2), (0, 1, 1)], 4: [(-4, -3, 2), (4, -3, 2), (-2, -1, 2), (2, -1, 2)], 5: [(-5, -4, 2), (5, -4, 2)]}.get(i, [])
    C = [(255, 250, 230), (255, 214, 120), (236, 146, 48)]
    for dx, dy, c in pts:
        if 0 <= tx + dx < FW and 0 <= ty + dy < FH: q[tx + dx, ty + dy] = (*C[c], 255)
    return f
fr = []
for i, (dy, gh, gl) in enumerate([(-14, -24, 0), (-7, -16, 0), (-2, -8, 0), (0, None, 0), (1, None, 0.85), (0, None, 0.55), (0, None, 0.25), (0, None, 0)]):
    im = T.copy()
    if gl: glass(im, gl)
    fr.append(spark(at(im, dy, gh), i))
save('note_pop', fr)
fr = []
for i in range(12):
    im = T.copy(); q = im.load()
    if i < 8:
        n = len(RIM); h = int(n * i / 8)
        for j in range(-6, 1):
            x, y = RIM[(h + j) % n]; a = 1 - (-j) / 7
            q[x, y] = (*mix(q[x, y][:3], (255, 240, 196), 0.85 * a), 255)
    fr.append(at(im))
save('note_idle', fr)
D = T.copy(); q = D.load()
for y in range(H):
    for x in range(W):
        if q[x, y][3]: q[x, y] = (*mix(q[x, y][:3], (12, 12, 12), 0.45), q[x, y][3])
save('note_dim', [at(D)])
print('note_tag', (W, H), 'WINDOW', (x0, y0, x1, y1), 'TIP', TIP, 'frame', (FW, FH), 'tip in frame', (TIP[0], TIP[1] + TOP))

# ---------------- charge bead
BW = 13; c = BW // 2
fr = []
for i in range(6):
    f = Image.new('RGBA', (BW, BW)); q = f.load(); pulse = [0, 0.5, 1, 1, 0.5, 0][i]
    for y in range(BW):
        for x in range(BW):
            d = ((x - c) ** 2 + (y - c) ** 2) ** 0.5
            lx = ((x - c + 1.3) ** 2 + (y - c + 1.3) ** 2) ** 0.5       # light from the upper left
            if d <= 3.6:
                q[x, y] = (255, 252, 236, 255) if lx <= 1.1 else (255, 230, 140, 255) if lx <= 2.6 else (242, 190, 72, 255) if d <= 3.0 else (196, 132, 40, 255)
            elif d <= 4.5: q[x, y] = (92, 60, 22, 255)                    # dark rim: the bead reads apart from the wire
            elif d <= 5.2 + 0.8 * pulse and dith(x + i, y, 0.5): q[x, y] = (255, 214, 110, 150)
    fr.append(f)
save('charge_bead', fr)

# ---------------- junction pulse
PW = 31; c = PW // 2
fr = []
for i in range(8):
    f = Image.new('RGBA', (PW, PW)); q = f.load(); r = 3 + i * 1.7; fade = 1 - i / 8
    for y in range(PW):
        for x in range(PW):
            d = ((x - c) ** 2 + (y - c) ** 2) ** 0.5
            if abs(d - r) < 0.9 and dith(x, y, 0.4 + 0.6 * fade): q[x, y] = (255, 236, 170, int(255 * fade))
            elif abs(d - r) < 1.8 and dith(x, y, 0.5 * fade): q[x, y] = (226, 160, 56, int(200 * fade))
            elif i < 3 and d < 3 - i: q[x, y] = (255, 250, 230, 255)
    fr.append(f)
save('node_pulse', fr)

# ---------------- printout
P_ = neutral(pix('printout_2.png', (110, 25, 915, 1518), 'c_print', 320, 40)).transpose(Image.ROTATE_270)
q = P_.load(); PWd, PHd = P_.size
def paper(c): return c[3] and c[0] > 150 and c[0] - c[2] > 12
row = PHd // 2
pxs = [x for x in range(PWd) if paper(q[x, row])]; px0, px1 = min(pxs), max(pxs)
col = (px0 + px1) // 2
pys = [y for y in range(PHd) if paper(q[col, y])]; py0, py1 = min(pys), max(pys)
# the pixelized grid came out uneven: wipe it (a grid dot takes the paper colour of its row or column neighbours)
# and print an even 16 x 8 grid, so that the code's curve lands on it
def isgrid(x, y):
    c = q[x, y]
    if not paper(c): return False
    nb = [q[x + dx, y + dy] for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)) if 0 <= x + dx < PWd and 0 <= y + dy < PHd]
    nb = [n for n in nb if paper(n)]
    return len(nb) >= 2 and lum(c) < sorted(lum(n) for n in nb)[-2] - 9
wset = set()
wipe = [(x, y) for y in range(py0, py1 + 1) for x in range(px0, px1 + 1) if isgrid(x, y)]
for x, y in wipe:
    if True:
        nb = [q[x + dx, y + dy] for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2), (-3, 0), (3, 0), (0, -3), (0, 3))
              if 0 <= x + dx < PWd and 0 <= y + dy < PHd and paper(q[x + dx, y + dy]) and (x + dx, y + dy) not in wset]
        if nb: q[x, y] = sorted(nb, key=lum)[len(nb) // 2]
GX0, CW, NX, NY = 18, 16, 16, 8
CH = (py1 - py0) // NY; GY1 = py0 + CH * NY       # bottom line = 0 V
GRID_X = [GX0 + CW * i for i in range(NX + 1)]; GRID_Y = [GY1 - CH * j for j in range(NY + 1)]
LINE = (178, 158, 128)
for x in GRID_X:
    for y in range(py0, py1 + 1):
        if paper(q[x, y]): q[x, y] = (*mix(q[x, y][:3], LINE, 0.85), 255)
for y in GRID_Y:
    for x in range(px0, px1 + 1):
        if paper(q[x, y]): q[x, y] = (*mix(q[x, y][:3], LINE, 0.85), 255)
vx, hy = GRID_X, GRID_Y
x4(P_).save(PX + 'c/printout.png')
print('printout', (PWd, PHd), 'PAPER', (px0, py0, px1, py1), 'GRID x', vx, 'GRID y', hy)
