# C-grade motions. Deterministic: no random.
#   logo_idle (16, 256x256 dots, saved x4): a light band runs down the bolt, the struck node pulses, the two side
#             nodes breathe, and a tiny spark spits from the crack once per loop.
#   menu_loop (24, 480x270 dots, saved x1): current pulses run along the glowing traces toward the horizon, a few
#             windows switch on and off, red warning lamps blink.
import math
from PIL import Image
from fxlib import *

def comps(im, test):
    W, H = im.size; seen = set(); out = []
    for y in range(H):
        for x in range(W):
            if (x, y) in seen or not test(im.getpixel((x, y))): continue
            st = [(x, y)]; seen.add((x, y)); c = []
            while st:
                a, b = st.pop(); c.append((a, b))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    n = (a + dx, b + dy)
                    if 0 <= n[0] < W and 0 <= n[1] < H and n not in seen and test(im.getpixel(n)): seen.add(n); st.append(n)
            out.append(c)
    return out
def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
def yellow(p):
    if len(p) > 3 and not p[3]: return False
    h, s, v = hsv(p); return 0.06 < h < 0.18 and s > 0.35 and v > 0.45
def red(p):
    if len(p) > 3 and not p[3]: return False
    h, s, v = hsv(p); return (h < 0.04 or h > 0.95) and s > 0.5 and v > 0.45

# ---- logo
L = small('c/logo_overvolt_mark.png'); LW, LH = L.size
lc = sorted(comps(L, lambda p: yellow(p) or red(p)), key=len, reverse=True)
BOLT = lc[0]                                                    # bolt + struck centre node (one piece)
ys = [y for _, y in BOLT]; Y0, Y1 = min(ys), max(ys)
SIDE = [c for c in lc[1:] if len(c) > 12][:2]                  # the two side nodes
cx_ = [p for p in BOLT if abs(p[0] - LW / 2) < 12 and abs(p[1] - LH / 2) < 12]
CX, CY = (sum(p[0] for p in cx_) / len(cx_), sum(p[1] for p in cx_) / len(cx_)) if cx_ else (LW / 2, LH / 2)
def logo(f, N=16):
    im = L.copy(); band = Y0 - 10 + (Y1 - Y0 + 20) * f / N
    for x, y in BOLT:
        k = max(0.0, 1 - abs(y - band) / 7) * 0.75
        k += max(0.0, 0.5 - math.hypot(x - CX, y - CY) / 18) * (0.6 + 0.4 * math.sin(2 * math.pi * f / N * 2))
        if k > 0.04: put(im, x, y, mix(L.getpixel((x, y)), HEAD, min(1, k)))
    for j, c in enumerate(SIDE):
        k = 0.35 * max(0.0, math.sin(2 * math.pi * f / N + j * math.pi))
        for x, y in c: put(im, x, y, mix(L.getpixel((x, y)), HEAD, k))
    if 9 <= f < 15:                                             # a tiny spark from the crack beside the centre node
        burst(im, CX + 10, CY + 8, f - 9, 4, 3, spread=(-30, 60), sp0=1.6, grav=0.25, life0=4)
    return im
save('logo_idle', [logo(f) for f in range(16)])

# ---- menu
M = small('c/bg_menu.png').convert('RGBA'); MW, MH = M.size
mc = comps(M, yellow)
TRACE = [p for c in mc if len(c) >= 30 for p in c]
WIN = [c for c in mc if 2 <= len(c) < 30]
def hotred(p):
    h, s_, v = hsv(p); return (h < 0.04 or h > 0.95) and s_ > 0.75 and v > 0.75
def reddish(p):
    h, s_, v = hsv(p); return (h < 0.07 or h > 0.93) and s_ > 0.25 and v > 0.15
LAMP = []                                                       # each lamp: its bright core plus the red glow around it
for c in comps(M, hotred):
    xs = [x for x, _ in c]; ys = [y for _, y in c]; cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    r = max(max(xs) - min(xs), max(ys) - min(ys)) / 2 + 7
    LAMP.append([(x, y) for y in range(int(cy - r), int(cy + r) + 1) for x in range(int(cx - r), int(cx + r) + 1)
                 if 0 <= x < MW and 0 <= y < MH and math.hypot(x - cx, y - cy) <= r and reddish(M.getpixel((x, y)))])
def menu(f, N=24):
    im = M.copy()
    for x, y in TRACE:                                          # pulses travel up the picture (toward the horizon)
        d = (MH - y) + abs(x - MW / 2) * 0.35
        ph = (d - f * 48 / N) % 48
        if ph < 6: put(im, x, y, mix(M.getpixel((x, y)), HEAD, 0.85 * (1 - ph / 6)))
    for i, c in enumerate(WIN):                                 # a few windows switch off for a while, in turn
        if (i * 7 + f // 6) % 23 == 0:
            for x, y in c: put(im, x, y, mix(M.getpixel((x, y)), (30, 27, 24), 0.85))
    for i, c in enumerate(LAMP):                                # warning lamps blink, each with its own phase
        if (f + i * 5) % 12 >= 6:
            for x, y in c: put(im, x, y, mix(M.getpixel((x, y)), (70, 24, 20), 0.7))
    return im
fr = [menu(f) for f in range(24)]
s = Image.new('RGBA', (MW * 24, MH))
for i, f in enumerate(fr): s.paste(f, (i * MW, 0))
s.save(OUT + 'anim/menu_loop.png'); print('menu_loop', (MW, MH), 24, 'trace', len(TRACE), 'win', len(WIN), 'lamps', len(LAMP))
