# Fixed part marker (spec 1, PlacedPart.fixed): four bolted corner clamps laid over a stage-placed part that cannot be
# moved or taken back. They sit in the cell corners, clear of every part (horizontal and vertical), so switches and
# rheostats stay usable. Deterministic: no random. Output: $ART_OUT/anim/*.png (x4).
import math, colorsys
from PIL import Image
from fxlib import *

def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
def isgold(p):
    h, s_, v = hsv(p); return p[3] and 0.08 < h < 0.18 and s_ > 0.35 and v > 0.3
def blank(): return Image.new('RGBA', (96, 96))

fx = small('fixed_96.png')
QS = [(0, 0), (1, 0), (1, 1), (0, 1)]                      # clockwise from top-left
def quad(q):
    qx, qy = QS[q]
    return [(x, y) for y in range(96) for x in range(96)
            if fx.getpixel((x, y))[3] and (x >= 48) == qx and (y >= 48) == qy]
Q = [quad(q) for q in range(4)]
GOLD = [[p for p in pts if isgold(fx.getpixel(p))] for pts in Q]
def stripe_order(q):                                       # stripe pixels along the L, from one arm tip round the bend
    cx, cy = (0, 0) if q == 0 else (95, 0) if q == 1 else (95, 95) if q == 2 else (0, 95)
    return sorted(GOLD[q], key=lambda p: (p[0] - cx) * 1.0 - (p[1] - cy) * 1.0 if q in (0, 2) else (p[1] - cy) - (p[0] - cx))
ORD = [stripe_order(q) for q in range(4)]
CEN = [(sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts)) for pts in Q]
INW = [(1, 1), (-1, 1), (-1, -1), (1, -1)]                 # toward the cell centre

def draw(offs=(0, 0, 0, 0), stripe=None, k=0.0):
    """Clamps, each pushed offs[q] px toward the centre (negative: outward); stripes tinted toward `stripe` by k."""
    im = blank()
    for q in range(4):
        dx, dy = INW[q][0] * offs[q], INW[q][1] * offs[q]
        for x, y in Q[q]:
            p = fx.getpixel((x, y))
            if stripe is not None and isgold(p): p = mix(p, stripe, k)
            put(im, x + dx, y + dy, p)
    return im

# idle: once a loop a glint runs along each yellow stripe in turn, clockwise (the clamps hold, nothing moves)
def idle(f, N=16):
    im = draw(); q = f // 4; t = f % 4
    o = ORD[q]; n = len(o)
    for i, (x, y) in enumerate(o):
        d = abs(i - (t + 0.5) / 4 * n)
        if d < 2: put(im, x, y, HEAD)
        elif d < 5: put(im, x, y, mix(fx.getpixel((x, y)), HOT, 0.6))
    return im
FI = [idle(f) for f in range(16)]
save('fixed_idle', FI)

# deny (once, a 'fixed' rejection: the player tried to pick up or move it): the clamps bite inward, the stripes
# flash overheat red twice, a spark jumps off each bolt. The part itself stays put (the code adds no shake to it).
def deny(f):
    off = [0, 2, 1, 0, 1, 0, 0, 0, 0, 0][f]
    red = [1.0, 1.0, 0.3, 0.9, 0.9, 0.2, 0.5, 0.3, 0.1, 0][f]
    im = draw((off,) * 4, RED[3] if f < 3 else RED[2], red)
    for q in range(4):
        cx, cy = CEN[q]
        bx, by = cx - INW[q][0] * 3, cy - INW[q][1] * 3
        a0 = math.degrees(math.atan2(-INW[q][1], -INW[q][0]))
        burst(im, bx, by, f, 3, q + 1, spread=(a0 - 35, a0 + 35), sp0=1.2, grav=0.15, life0=3)
    return im
FD = [deny(f) for f in range(10)]
save('fixed_deny', FD)

# appear (once, the stage sets the board): the clamps drop in from outside the cell and slam into the corners;
# a puff of grit at each, the stripes flash, the bolts settle
def appear(f):
    off = [-14, -9, -4, 0, 1, 0, 0, 0, 0, 0][f]
    im = draw((off,) * 4, HEAD, [0, 0, 0, 0.9, 0.6, 0.3, 0.1, 0, 0, 0][f])
    if 3 <= f < 9:
        age = (f - 3) / 6
        for q in range(4):
            cx, cy = CEN[q]
            for i in range(6):
                a = math.radians(i * 60 + q * 15)
                r = 6 + age * 10
                x, y = cx + math.cos(a) * r, cy + math.sin(a) * r * 0.7
                if dith(x + f, y, 1 - age) and not fx.getpixel((int(min(95, max(0, x))), int(min(95, max(0, y)))))[3]:
                    put(im, x, y, SMOKE[1] if i % 2 else SMOKE[2])
    return im
FA = [appear(f) for f in range(10)]
save('fixed_appear', FA)

# demo: a fixed battery on the floor; appear, idle, a rejected pick-up, idle (the floor is a separate layer)
bat = small('batt_c1_96.png')
def on(c):
    im = blank(); im.alpha_composite(bat, (0, (96 - bat.height) // 2)); im.alpha_composite(c); return im
save('fixed_demo', [on(blank())] * 4 + [on(c) for c in FA] + [on(FI[f % 16]) for f in range(16)] +
     [on(c) for c in FD] + [on(FI[f % 16]) for f in range(16)] + [on(c) for c in FD] + [on(FI[f % 16]) for f in range(8)])
