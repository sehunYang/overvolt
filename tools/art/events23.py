# Small folded meter (spec 2.2 instruments, 7 layout, D21): the meter panel on the left shows the first two meters
# large (gauge_meter); from the third one on, each meter folds into a small chip, two chips per row under the large
# ones. Deterministic: no random.
#   mini_meter.png   Codex (prompts/c/lamp_common.txt + mini_meter.txt, candidate 1 of 2) pixelized at 94 dots wide,
#                    48 colours + accent, saved x4: gunmetal plate, small cream arch dial with the tick arc and a red
#                    danger band, no needle; on the right a name-tag slot (A3, V2 ... by code) and a readout window
#                    (digits by code). The code draws the needle like the large meter: PIVOT, RADIUS, ANG0, ANG1 printed.
#   mini_in (12, once)    a third meter is placed: the chip opens from a thin line (folds out), the dark dial lights
#                         up and the needle swings from 0 to its value, overshoots and settles.
#   mini_jitter (8, loop) needle resting at a value, trembling slightly.
#   mini_peg (12, loop)   over range: the needle slams into the end stop, bounces against it, and the red band glows.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
SRC = Image.open(os.path.join(ROOT, '.art-work/gen/out/mini_meter_1.png')).convert('RGBA')
SRC = SRC.crop(SRC.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()); SRC.save(OUT + 'mini_src.png')
subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + 'mini_src.png', OUT + 'c_mini.png', '94', '1', '48', 'accent'], check=True)
G = Image.open(OUT + 'c_mini.png').convert('RGBA'); p = G.load()
for y in range(G.height):                                         # neutral greys: drop the faint blue cast
    for x in range(G.width):
        r, g, b, a = p[x, y]
        if a and max(r, g, b) - min(r, g, b) < 14:
            v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
G.resize((G.width * 4, G.height * 4), Image.NEAREST).save(PX + 'c/mini_meter.png')
W, H = G.size
def cream(q): return q[3] and q[0] > 190 and q[1] > 175 and q[2] > 120 and q[0] - q[2] > 18
# the dial: largest connected cream area; each row filled between its ends (ticks are holes in it)
left = [(x, y) for y in range(H) for x in range(W // 2) if cream(p[x, y])]
best = set()
done = set()
for s in left:
    if s in done: continue
    comp = {s}; st = [s]; done.add(s)
    while st:
        x, y = st.pop()
        for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= n[0] < W and 0 <= n[1] < H and n not in done and cream(p[n]): done.add(n); comp.add(n); st.append(n)
    if len(comp) > len(best): best = comp
DIAL = set(); SPAN = {}
for y in {y for _, y in best}:
    xs = [x for x, yy in best if yy == y]; SPAN[y] = (min(xs), max(xs))
for y, (a, b) in SPAN.items():
    a = min(SPAN.get(y + d, (a, b))[0] for d in (0, 1)); b = max(SPAN.get(y + d, (a, b))[1] for d in (0, 1))
    for x in range(a, b + 1): DIAL.add((x, y))
def tickish(q): return q[3] and lum(q) < 120 or (q[0] > 150 and q[1] < 90)
ticks = [(x, y) for x, y in DIAL if tickish(p[x, y])]
L_ = min(ticks); R_ = max(ticks); T_ = min(ticks, key=lambda q: q[1])
mx = (L_[0] + R_[0]) / 2; ey = (L_[1] + R_[1]) / 2
PCY = ((mx - L_[0]) ** 2 + ey ** 2 - T_[1] ** 2) / (2 * (ey - T_[1]))
RAD = PCY - T_[1]
ANG0 = math.degrees(math.atan2(ey - PCY, L_[0] - mx)); ANG1 = math.degrees(math.atan2(ey - PCY, R_[0] - mx))
# our own arc: the pivot sits on the bottom edge of the face (the painted pivot is far below it, which leaves the
# needle a stub at the ends of a scale this flat)
_ys = [y for _, y in DIAL]; _xs = [x for x, _ in DIAL]
mx = (min(_xs) + max(_xs)) / 2; PCY = max(_ys) + 0.5; RAD = PCY - min(_ys) - 1.6; RX = (max(_xs) - min(_xs)) / 2 - 2.5
ANG0, ANG1 = -162.0, -18.0                                        # the scale is a flattened arc (RX wide, RAD tall) to fill the arch
# at 94 dots the painted ticks smear, so the face is wiped and the scale redrawn on the fitted arc (17 ticks, every
# fourth long, red danger band over the last sixth)
base = sorted((q for q in (p[x, y] for x, y in DIAL) if cream(q)), key=lum)
CR = base[len(base) // 2]; CRD = base[len(base) // 6]
for x, y in DIAL: p[x, y] = CRD if (y - min(y_ for _, y_ in DIAL)) > 0.78 * (max(y_ for _, y_ in DIAL) - min(y_ for _, y_ in DIAL)) and dith(x, y, 0.5) else CR
xs_ = [x for x, _ in DIAL]; ys_ = [y for _, y in DIAL]
for y in range(min(ys_) - 2, max(ys_) + 3):                       # leftover red of the painted band just outside the face
    for x in range(min(xs_) - 3, max(xs_) + 5):
        q = p[x, y]
        if (x, y) not in DIAL and q[3] and q[0] > 110 and q[0] - q[1] > 50:
            nb = [p[x + dx, y + dy] for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0), (0, -2), (0, 2)) if (x + dx, y + dy) not in DIAL and not (p[x + dx, y + dy][0] - p[x + dx, y + dy][1] > 50)]
            if nb: p[x, y] = min(nb, key=lum)
INK = (30, 27, 24, 255); RED = (184, 46, 34, 255); REDD = (128, 30, 24, 255)
def arcpt(v, r):
    a = math.radians(ANG0 + (ANG1 - ANG0) * v); return mx + r * RX / RAD * math.cos(a), PCY + r * math.sin(a)
for i in range(400):                                              # red band, two dots thick, darker inner edge
    v = 5 / 6 + (1 / 6) * i / 399
    for r, c in ((RAD - 1.2, RED), (RAD - 2.2, RED), (RAD - 3.1, REDD)):
        q = tuple(int(round(t)) for t in arcpt(v, r))
        if q in DIAL: p[q] = c
for k in range(17):
    v = k / 16; r0 = RAD - (5.2 if k % 4 == 0 else 3.2)
    for j in range(13):
        q = tuple(int(round(t)) for t in arcpt(v, r0 + (RAD - 0.8 - r0) * j / 12))
        if q in DIAL and not (v > 5 / 6 and p[q][0] > 150 and p[q][1] < 90 and k % 4): p[q] = INK if not (v > 5 / 6) else (40, 12, 10, 255)
G.resize((G.width * 4, G.height * 4), Image.NEAREST).save(PX + 'c/mini_meter.png')
REDS = [(x, y) for x, y in DIAL if p[x, y][0] > 150 and p[x, y][1] < 100]
xs = [x for x, _ in DIAL]; ys = [y for _, y in DIAL]
print('size', (W, H), 'dial', (min(xs), min(ys), max(xs), max(ys)), 'pivot', (mx, round(PCY, 1)), 'radius', round(RAD, 1),
      'angles', round(ANG0, 1), round(ANG1, 1), 'red', len(REDS))
NEEDLE = (20, 18, 17); TIP = (190, 40, 28)
def needle(im, v):
    a = math.radians(ANG0 + (ANG1 - ANG0) * v)
    ex, ey_ = mx + RX * 0.93 * math.cos(a), PCY + RAD * 0.93 * math.sin(a)
    Ln = math.hypot(ex - mx, ey_ - PCY)
    for i in range(int(Ln * 2) + 1):
        t = i / (Ln * 2); x, y = mx + (ex - mx) * t, PCY + (ey_ - PCY) * t
        q = (int(round(x)), int(round(y)))
        if q in DIAL: put(im, x, y, TIP if t > 0.84 else NEEDLE)
        if t < 0.55 and (q[0] + 1, q[1]) in DIAL: put(im, x + 1, y, NEEDLE)
        s_ = (q[0] + (2 if t < 0.55 else 1), q[1] + 1)
        if s_ in DIAL and cream(im.getpixel(s_)): put(im, *s_, mix(im.getpixel(s_), (120, 100, 70), 0.35))
def chip(v, lit=1.0, red=0.0):
    im = G.copy(); q = im.load()
    if lit < 1:                                                   # unlit dial: the face sinks into shadow
        for x, y in DIAL:
            c = q[x, y]; k = 0.22 + 0.78 * lit
            if dith(x, y, lit) or lit > 0.95: k = max(k, 0.25 + 0.75 * lit)
            q[x, y] = (*mix((26, 24, 22), c[:3], k), c[3])
    if red > 0:                                                   # danger band glows: hotter red, and a warm halo on the face
        for x, y in DIAL:
            c = q[x, y]
            if c[0] > 150 and c[1] < 100: q[x, y] = (*mix(c[:3], (255, 92, 60), red), 255)
            else:
                d = min(math.hypot(x - rx, y - ry) for rx, ry in REDS[::3])
                if d < 5 and cream(c): q[x, y] = (*mix(c[:3], (255, 170, 130), red * 0.45 * (1 - d / 5)), 255)
    if v is not None: needle(im, v)
    return im
PAD = 4                                                           # frame = chip + room for the overshoot of the fold-out
FW, FH = W, H + 2 * PAD
def framed(im, sy=1.0):
    f = Image.new('RGBA', (FW, FH))
    h = max(1, round(H * sy)); s = im.resize((W, h), Image.NEAREST)
    f.alpha_composite(s, (0, PAD + (H - h) // 2)); return f
V = 0.47
fr = []
SY = [0.08, 0.3, 0.7, 1.12, 0.96, 1.02, 1, 1, 1, 1, 1, 1]
NV = [0, 0, 0, 0, 0.1, 0.32, 0.55, 0.6, 0.5, 0.45, 0.48, V]
LT = [0, 0, 0.1, 0.3, 0.55, 0.8, 1, 1, 1, 1, 1, 1]
for i in range(12):
    im = chip(NV[i] if i >= 3 else None, LT[i])
    if i == 3:                                                    # the fold line flashes as it snaps open
        q = im.load()
        for x in range(W):
            for y in (H // 2 - 1, H // 2):
                if q[x, y][3]: q[x, y] = (*mix(q[x, y][:3], (255, 240, 200), 0.6), q[x, y][3])
    fr.append(framed(im, SY[i]))
save('mini_in', fr)
save('mini_jitter', [framed(chip(V + 0.008 * math.sin(2 * math.pi * f / 8) + 0.004 * math.sin(6 * math.pi * f / 8))) for f in range(8)])
PV = [0.47, 0.78, 1.0, 0.95, 1.0, 0.97, 1.0, 0.985, 1.0, 0.99, 1.0, 1.0]
RG = [0, 0.2, 1, 0.8, 0.9, 0.6, 0.75, 0.5, 0.65, 0.45, 0.6, 0.4]
peg = [framed(chip(PV[i], 1, RG[i])) for i in range(12)]
save('mini_peg', peg)
print('frames', FW, FH)
