# Fixes after the first play test (2026-12-26): lights must go out as a whole, in the shape of the lamp.
#   menu_loop (32, 480x270 dots, saved x1): replaces the one in events10.py. The warning beacons fade up and down with
#             their glass, filament and glow together; current pulses only run on the traces; only real windows switch.
#   press_lamp (6, 11x12 dots): the beacon on the part feeder, dark -> lit, painted on its own glass, with a small glow.
#   lamp_off  (assets/px/c/lamp_ceiling_off.png): the dead ceiling bulb keeps no white core.
#   lamp_broken (assets/px/c), lamp_burst (22), lamp_spark (8): the ceiling bulb bursts when a blackout stage starts.
#   step_lamp (2, 20x20 dots): round numbered lamp of the explanation steps (off, lit).
# Deterministic: no random.
import math
from PIL import Image
from fxlib import *

def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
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

# ================= MENU
M = small('c/bg_menu.png').convert('RGBA'); MW, MH = M.size
def yellow(p): h, s, v = hsv(p); return 0.06 < h < 0.18 and s > 0.35 and v > 0.45
def hotred(p): h, s, v = hsv(p); return (h < 0.04 or h > 0.95) and s > 0.75 and v > 0.75
def reddish(p): h, s, v = hsv(p); return (h < 0.05 or h > 0.94) and s > 0.3 and v > 0.12
BEACON = []
for c in comps(M, lambda p: hotred(p) or (yellow(p) and hsv(p)[2] > 0.85)):   # red glass together with its yellow filament
    if sum(1 for q in c if hotred(M.getpixel(q))) < 3: continue
    xs = [x for x, _ in c]; ys = [y for _, y in c]
    box = (min(xs), min(ys), max(xs), max(ys)); cx = (box[0] + box[2]) / 2; cy = (box[1] + box[3]) / 2
    if any(math.hypot(cx - b['c'][0], cy - b['c'][1]) < 10 for b in BEACON): continue
    BEACON.append(dict(c=(cx, cy), box=box, n=len(c)))
off = {}                                                       # pixel -> (beacon, colour when the beacon is dark)
for i, b in enumerate(BEACON):
    x0, y0, x1, y1 = b['box']; w = x1 - x0 + 1; R = 7 + w * 1.35
    for y in range(int(y0 - R), int(y1 + R) + 1):
        for x in range(int(x0 - R), int(x1 + R) + 1):
            if not (0 <= x < MW and 0 <= y < MH) or (x, y) in off: continue
            p = M.getpixel((x, y)); inside = x0 <= x <= x1 and y0 <= y <= y1; l = lum(p)
            corner = inside and y <= y0 + (y1 - y0) * 0.12 and (x - x0 < w * 0.16 or x1 - x < w * 0.16) and not hotred(p)
            if inside and not corner and (hotred(p) or yellow(p) or l > 150 or reddish(p)):
                # dark red glass: keeps its shading, the filament is only a dull shade inside it
                u = (x - x0) / max(1, x1 - x0); v = (y - y0) / max(1, y1 - y0)
                if yellow(p) or l > 170: c_ = (92, 52, 40) if u < 0.6 else (74, 40, 32)      # cold filament
                elif u < 0.2 or v < 0.12: c_ = (122, 50, 42)                                 # edge catching the sky light
                elif u < 0.45: c_ = (84, 28, 24)
                elif u > 0.85: c_ = (38, 13, 12)
                else: c_ = (60, 20, 18)
                off[(x, y)] = (i, c_)
            elif (corner or not inside) and reddish(p) and math.hypot(x - b['c'][0], y - b['c'][1]) <= R + 2:
                g = (p[1] + p[2]) / 2                           # glow on the haze and on metal: take the red out again
                off[(x, y)] = (i, (int(g * 1.12 + 6), int(g * 1.02 + 3), int(g + 1)))
SKIP = [(98, 194, 160, 225), (104, 250, 172, 270), (218, 250, 285, 270), (0, 0, 480, 46)]  # part bodies, chip legs, sky
def trace_ok(c):
    xs = [x for x, _ in c]; ys = [y for _, y in c]
    if len(c) < 30: return False
    return not any(a <= min(xs) and max(xs) <= d and b_ <= min(ys) and max(ys) <= e for a, b_, d, e in SKIP)
TRACE = [p for c in comps(M, yellow) if trace_ok(c) for p in c if p not in off and p[1] > 46]
WIN = []
for c in comps(M, yellow):                                     # windows: small filled upright rectangles, not glints
    xs = [x for x, _ in c]; ys = [y for _, y in c]; w = max(xs) - min(xs) + 1; h = max(ys) - min(ys) + 1
    if 6 <= len(c) <= 40 and w >= 2 and h >= 3 and len(c) >= 0.8 * w * h and not any(p in off for p in c): WIN.append(c)
N = 32                                                         # one strip stays under 16384 dots wide
def glow_of(i, f):                                              # slow beacon: up, hold, down, dark; each at its own time
    t = ((f + i * 13) % N) / N
    return min(1, t / 0.14) if t < 0.14 else 1 if t < 0.42 else 1 - (t - 0.42) / 0.2 if t < 0.62 else 0
WOFF = {3: (3, 19), 11: (15, 29)}                              # two windows go dark once in the loop
def menu(f):
    im = M.copy()
    for x, y in TRACE:
        d = (MH - y) + abs(x - MW / 2) * 0.35; ph = (d - f * 3) % 96
        if ph < 14: put(im, x, y, mix(M.getpixel((x, y)), HEAD if ph < 5 else HOT, 0.8 * (1 - ph / 14)))
    for j, (a, b_) in WOFF.items():
        if j < len(WIN) and a <= f < b_:
            for x, y in WIN[j * len(WIN) // 14]: put(im, x, y, mix(M.getpixel((x, y)), (34, 30, 27), 0.88))
    k = [round(glow_of(i, f) * 5) / 5 for i in range(len(BEACON))]
    for (x, y), (i, c) in off.items(): put(im, x, y, mix(c, M.getpixel((x, y)), k[i]))
    return im
fr = [menu(f) for f in range(N)]
s = Image.new('RGBA', (MW * N, MH))
for i, f in enumerate(fr): s.paste(f, (i * MW, 0))
s.save(OUT + 'anim/menu_loop.png'); print('menu_loop', N, 'beacons', [(b['c'], b['n']) for b in BEACON], 'trace', len(TRACE), 'win', len(WIN))

# ================= FEEDER BEACON: rows and columns of the dome on feeder_frame.png
F = small('c/feeder_frame.png'); FX, FY = 148, 0
DOME = [(x, y) for y in range(5, 11) for x in range(152, 159) if F.getpixel((x, y))[3] and not (y == 5 and x in (152, 158)) and not (y == 6 and x == 158)]
gx, gy = 155, 7.6
def beacon(k):
    """The whole amber dome lights up; the wire cage in front of it stays readable as darker amber."""
    im = Image.new('RGBA', (15, 14))
    for y in range(14):
        for x in range(15):
            X, Y = x + FX, y - 2
            d = math.hypot(X - gx, Y - gy)
            if (X, Y) in DOME:
                p = F.getpixel((X, Y)); c = HEAD if d < 1.5 else HOT if d < 2.5 else YEL if d < 3.4 else (222, 142, 46)
                if lum(p) < 40: c = mix(c, (120, 70, 20), 0.45)
                put(im, x, y, mix(p, c, k))
            elif Y < 0 or not F.getpixel((X, Y))[3]:
                if d < 7 * k and dith(X, Y, (1 - d / 8) * 0.55 * k): put(im, x, y, EMB if d > 5 else (142, 100, 40))
    return im
save('press_lamp', [beacon(k) for k in (0, 0.2, 0.45, 0.7, 0.9, 1)]); print('press lamp dome', len(DOME))

# ================= DEAD CEILING BULB
L0 = small('c/lamp_ceiling_off.png'); im = L0.copy()
for y in range(int(L0.height * 0.72), L0.height):
    for x in range(L0.width // 2 - 16, L0.width // 2 + 17):
        p = L0.getpixel((x, y))
        if p[3] and lum(p) > 120: put(im, x, y, mix((52, 49, 46), (118, 112, 104), (lum(p) - 120) / 135))
im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/lamp_ceiling_off.png')

# ================= THE CEILING BULB BURSTS (blackout stages): lamp_broken, lamp_burst (22), lamp_spark (8)
# Both strips cover 176x150 dots below row 60 of the lamp picture; the bulb is centred on (88, 17) there.
D0 = small('c/lamp_ceiling_off.png'); BR = D0.copy(); bx, by = 88, 77
JAG = [3, 5, 2, 6, 4, 1, 3, 7, 5, 2, 4, 6, 3, 1, 4, 5, 2]                    # the glass left in the socket
for y in range(72, D0.height):
    for x in range(74, 103):
        if math.hypot(x - bx, (y - by)) > 13.6 or y < 73: continue
        keep = y < 73 + JAG[(x - 74) // 2 % len(JAG)] and abs(x - bx) > 4
        if keep: put(BR, x, y, (128, 122, 114) if y == 72 + JAG[(x - 74) // 2 % len(JAG)] else (58, 54, 50))
        else: BR.putpixel((x, y), (0, 0, 0, 0) if y > 79 else (20, 18, 17, 255))
for x0, dx in ((85, -1), (91, 1)):                                            # two bent filament posts
    for k in range(7): put(BR, x0 + (dx if k > 4 else 0), 73 + k, (150, 140, 126) if k < 6 else AMB)
BR.resize((BR.width * 4, BR.height * 4), Image.NEAREST).save(PX + 'c/lamp_ceiling_broken.png')
def shard(i):
    a = math.radians(200 - 220 * ((i * 37) % 30) / 29); sp = 3.2 + ((i * 53) % 17) / 17 * 5.5
    return math.cos(a) * sp, -abs(math.sin(a)) * sp * 0.35 + 0.6 + (i % 5) * 0.35
def burst_at(f):
    im = Image.new('RGBA', (176, 150)); cx, cy = 88, 17
    if f < 4:
        R = [18, 30, 24, 14][f]
        for y in range(150):
            for x in range(176):
                d = math.hypot(x - cx, y - cy) / R
                if d < 1 and dith(x, y, (1 - d) * 1.9): put(im, x, y, HEAD if d < 0.45 else HOT if d < 0.7 else YEL)
    if 1 <= f < 4:
        for k in range(12):
            a = math.radians(k * 30 + 8); L = [0, 46, 38, 22][f]
            line(im, cx + math.cos(a) * 14, cy + math.sin(a) * 14, cx + math.cos(a) * L, cy + math.sin(a) * L, HEAD if f < 3 else YEL)
    if f >= 1:
        t = f - 1
        for i in range(30):                                                    # glass: bright splinters that tumble and fall
            vx, vy = shard(i); x = cx + vx * t * 0.82; y = cy + 4 + vy * t + 0.42 * t * t; life = 10 + (i * 7) % 11
            if t > life or y > 148: continue
            c = HEAD if (t + i) % 3 == 0 else (206, 200, 190) if t < life - 4 else (120, 114, 106)
            for a, b in [((0, 0), (1, 0), (2, 1)), ((0, 0), (1, 1)), ((0, 0), (0, 1), (1, 2)), ((0, 0), (-1, 1))][(t + i) % 4]: put(im, x + a, y + b, c)
    if 2 <= f < 12: burst(im, cx, cy, f - 2, 22, 5, spread=(-30, 210), sp0=2.6, grav=0.42, life0=6)
    if f >= 4: puff(im, cx - 3, cy + 2 - (f - 4) * 1.2, 5 + (f - 4) * 0.55, (f - 4) / 18, f)
    return im
save('lamp_burst', [burst_at(f) for f in range(22)])
def spark_at(f):
    im = Image.new('RGBA', (176, 150)); burst(im, 91, 19, f, 7, 11, spread=(20, 160), sp0=1.4, grav=0.4, life0=4); return im
save('lamp_spark', [spark_at(f) for f in range(8)])

# ================= STEP LAMP
def step(on):
    im = Image.new('RGBA', (22, 22))
    for y in range(22):
        for x in range(22):
            d = math.hypot(x - 10.5, y - 10.5); lit = (x + y) < 21
            if d <= 10.6: c = (17, 16, 15)
            else: continue
            if d <= 9.8: c = (150, 146, 140) if lit and d > 8.8 else (92, 88, 84) if lit else (58, 55, 52)
            if d <= 7.8: c = (20, 18, 17)
            if d <= 7.0:
                e = math.hypot(x - 9, y - 8.5)
                if on: c = HEAD if e < 2.6 else HOT if e < 4.6 or (e < 5.2 and (x + y) % 2) else YEL if e < 7 or (e < 7.6 and (x + y) % 2) else (200, 146, 52)
                else: c = (62, 58, 54) if e < 2 else (42, 40, 38) if e < 5 or (e < 5.8 and (x + y) % 2) else (32, 30, 29)
            put(im, x, y, c)
    return im
save('step_lamp', [step(False), step(True)])
