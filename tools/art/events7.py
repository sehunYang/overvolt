# Measurement terminal (spec 3, objective `resistance`, arcade orders such as "P-Q 25 ohm"): a fixed four-way
# junction post the stage pins to the board; the code writes its letter (P, Q ...) on the dark cap.
# Deterministic: no random. Output: $ART_OUT/anim/*.png (x4).
import math, colorsys
from PIL import Image
from fxlib import *

YE = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
def isgold(p):
    h, s_, v = hsv(p); return p[3] and 0.08 < h < 0.18 and s_ > 0.35 and v > 0.3
def blank(w=96): return Image.new('RGBA', (w, 96))
def tint(im, pts, src, col, k):
    for x, y in pts: put(im, x, y, mix(src.getpixel((x, y)), col, k))

pr = small('probe_96.png')
C = (47.5, 47.5)
ring = [(x, y) for y in range(20, 76) for x in range(20, 76) if isgold(pr.getpixel((x, y)))]
R = sum(math.hypot(x - C[0], y - C[1]) for x, y in ring) / len(ring)          # inlaid ring radius
ring_s = sorted(ring, key=lambda p: math.atan2(p[1] - C[1], p[0] - C[0]))
cap = [(x, y) for y in range(96) for x in range(96) if math.hypot(x - C[0], y - C[1]) < R - 2]
LEAD = [(x, 48) for x in range(0, 22)] + [(x, 48) for x in range(95, 73, -1)] + \
       [(48, y) for y in range(0, 22)] + [(48, y) for y in range(95, 73, -1)]       # lead centre lines, outer end first

def ring_at(im, k, col=YE[4]):
    for x, y in ring: put(im, x, y, mix(pr.getpixel((x, y)), col, k))
def halo(im, k, f=0):
    """Warm light spilling just outside the inlaid ring onto the knurled collar."""
    for a in range(0, 360, 4):
        x = C[0] + math.cos(math.radians(a)) * (R + 2); y = C[1] + math.sin(math.radians(a)) * (R + 2)
        if dith(x + f, y, k): put(im, x, y, mix(pr.getpixel((int(x), int(y))), YEL, 0.45))

# idle: the ring breathes softly (a fixed point waiting to be measured)
def idle(f, N=16):
    im = pr.copy(); ring_at(im, 0.08 + 0.22 * (0.5 - 0.5 * math.cos(2 * math.pi * f / N))); return im
PI = [idle(f) for f in range(16)]
save('probe_idle', PI)

# live: the pair is wired into the measurement, the ring lights, a glint runs round it and pulses run in on the leads
def live(f, N=12):
    im = pr.copy(); ring_at(im, 0.8); halo(im, 0.6, f)
    n = len(ring_s)
    for i, (x, y) in enumerate(ring_s):
        for h in (0, n // 2):                              # two glints opposite each other run round the ring
            d = (i - f * n / N - h) % n
            if d < 5: put(im, x, y, HEAD)
            elif d < 11: put(im, x, y, HOT)
    for side in range(4):                                  # one gold pulse per lead, outer end to the plate
        seg = LEAD[side * 22:(side + 1) * 22]
        j = int((f / N) * 22 * 2) % 22
        for t, c in ((0, HEAD), (1, HOT), (2, YEL), (3, AMB)):
            if 0 <= j - t < 22:
                x, y = seg[j - t]
                for o in (-1, 0, 1):
                    put(im, *((x + o, y) if side >= 2 else (x, y + o)), c if o == 0 or t < 2 else mix(c, MET[2], 0.5))
    return im
PL = [live(f) for f in range(12)]
save('probe_live', PL)

# ok (once): the reading hits the target, the ring flashes white-gold and a ring of light opens, motes rise
def ok(f):
    im = pr.copy(); k = [0.95, 0.8, 0.6, 0.45, 0.35, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3][f]
    ring_at(im, k, HEAD if f < 3 else YE[4]); halo(im, max(0, 0.8 - f * 0.1), f)
    if f < 2: tint(im, cap, pr, YE[2], 0.25 - f * 0.12)
    r = R + 4 + f * 4
    if f < 8:
        for a in range(0, 360, 3):
            x = C[0] + math.cos(math.radians(a)) * r; y = C[1] + math.sin(math.radians(a)) * r
            if dith(x, y, 1 - f / 8): put(im, x, y, HEAD if f < 3 else YE[3])
    for i in range(12):
        a = (f - 1 - i % 3) / 8
        if 0 <= a < 1:
            mx = 22 + (i * 37) % 52; my = 34 - (i * 13) % 10 - a * 26 * (0.7 + i % 4 * 0.15)
            if (i + f) % 3: put(im, mx, my, YE[4] if a < 0.4 else YE[3] if a < 0.75 else YE[1])
    return im
PO = [ok(f) for f in range(12)]
save('probe_ok', PO)

# appear (once, when an arcade order pins a pair): leads draw in from the edges, the post rises, the ring lights
def appear(f):
    im = blank()
    if f < 4:
        n = int(22 * (f + 1) / 4)
        for side in range(4):
            for x, y in LEAD[side * 22: side * 22 + n]:
                for o in range(-2, 3):
                    q = (x + o, y) if side >= 2 else (x, y + o)
                    put(im, *q, pr.getpixel(q))
            x, y = LEAD[side * 22 + n - 1]; put(im, x, y, HEAD)
        return im
    t = (f - 3) / 4
    for y in range(96):
        for x in range(96):
            p = pr.getpixel((x, y))
            if not p[3]: continue
            d = max(abs(x - C[0]), abs(y - C[1])) / 48
            if d > 0.5 or d < t * 0.5 - 0.06: put(im, x, y, p)
            elif d < t * 0.5 and f < 8: put(im, x, y, HEAD if t * 0.5 - d < 0.03 else YE[4])
    if f >= 8: ring_at(im, [0.9, 0.5][f - 8], HEAD)
    return im
PA = [appear(f) for f in range(10)]
save('probe_appear', PA)

# vanish (once, the order is done or missed): the ring dims, the post crumbles by dither, the leads pull back
def vanish(f):
    im = pr.copy(); ring_at(im, min(1, f / 3) * 0.8, (40, 34, 26))
    t = max(0, (f - 3) / 6)
    for y in range(96):
        for x in range(96):
            if not im.getpixel((x, y))[3]: continue
            d = max(abs(x - C[0]), abs(y - C[1])) / 48
            if d <= 0.5:
                if not dith(x, y, 1 - t * 1.1): im.putpixel((x, y), (0, 0, 0, 0))
                elif dith(x + 1, y, t): put(im, x, y, mix(im.getpixel((x, y)), (30, 28, 28), 0.6))
    if f >= 7:
        keep = int(22 * (1 - (f - 6) / 5))
        for side in range(4):
            for x, y in LEAD[side * 22 + keep: side * 22 + 22]:
                for o in range(-3, 4):
                    q = (x + o, y) if side >= 2 else (x, y + o)
                    if 0 <= q[0] < 96 and 0 <= q[1] < 96: im.putpixel(q, (0, 0, 0, 0))
    for i in range(6):                                     # a little grit falls from the crumbling plate
        a = (f - 4 - i) / 6
        if 0 <= a < 1: put(im, 30 + i * 7, 70 + a * 14, MET[3] if i % 2 else MET[2])
    return im
PV = [vanish(f) for f in range(12)]
save('probe_vanish', PV)

# pair demo: P - resistor - Q in a row; the code writes the letters, drawn here only to show where they sit
GLYPH = {'P': ['1110', '1001', '1001', '1110', '1000', '1000', '1000'],
         'Q': ['0110', '1001', '1001', '1001', '1011', '1001', '0111']}
def letter(im, ox, ch):
    for j, row in enumerate(GLYPH[ch]):
        for i, b in enumerate(row):
            if b == '1':
                for a in range(2):
                    for c in range(2): put(im, ox + 44 + i * 2 + a, 41 + j * 2 + c, YE[3])
res = small('res_cool_1_96.png')
ry = next(y for y in range(res.height) if res.getpixel((0, y))[3]) + 2                    # its lead centre row
def pair(a, b):
    im = blank(288); im.alpha_composite(a, (0, 0)); im.alpha_composite(b, (192, 0))
    im.alpha_composite(res, (96, 48 - ry))
    if a.getpixel((47, 47))[3]: letter(im, 0, 'P')
    if b.getpixel((47, 47))[3]: letter(im, 192, 'Q')
    return im
seq = [pair(f, f) for f in PA] + [pair(PI[f % 16], PI[f % 16]) for f in range(16)] + \
      [pair(PL[f % 12], PL[f % 12]) for f in range(24)] + [pair(f, f) for f in PO] + \
      [pair(PI[f % 16], PI[f % 16]) for f in range(12)] + [pair(f, f) for f in PV] + [blank(288)] * 4
save('probe_demo', seq)
