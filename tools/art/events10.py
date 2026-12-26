# C-grade motions. Deterministic: no random.
#   logo_idle (16, 256x256 dots, saved x4): the lightning flickers like a real strike (two white flashes, then a
#             steady glow with a light band running down the channel), the struck node pulses, the side nodes breathe.
#   btn_menu states and motions (112x32 dots, saved x4): btn_menu_on (selected: lamp and light strip lit),
#             btn_menu_down (pressed), btn_select (12, selected loop), btn_press (6, once),
#             btn_light (8, off -> selected, once), btn_unlight (6, selected -> off, once).
#   menu_loop: replaced by events33.py (run it after this file). (24, 480x270 dots, saved x1): current pulses run along the glowing traces toward the horizon, a few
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
FLICK = [0.9, 0.5, -1, 0.85, 0.3, 0.1] + [0] * 10              # strike, dim, re-strike, then steady
def logo(f, N=16):
    im = L.copy(); band = Y0 - 10 + (Y1 - Y0 + 20) * f / N
    for x, y in BOLT:
        k = FLICK[f] * max(0.0, (lum(L.getpixel((x, y))) - 120) / 135) + max(0.0, 1 - abs(y - band) / 7) * 0.75
        k += max(0.0, 0.5 - math.hypot(x - CX, y - CY) / 18) * (0.6 + 0.4 * math.sin(2 * math.pi * f / N * 2))
        if k > 0.04: put(im, x, y, mix(L.getpixel((x, y)), HEAD, min(1, k)))
    for j, c in enumerate(SIDE):
        k = 0.35 * max(0.0, math.sin(2 * math.pi * f / N + j * math.pi))
        for x, y in c: put(im, x, y, mix(L.getpixel((x, y)), HEAD, k))
    if FLICK[f] < 0:                                            # between flashes the channel goes dim for a moment
        for x, y in BOLT:
            if math.hypot(x - CX, y - CY) > 10: put(im, x, y, mix(L.getpixel((x, y)), (110, 52, 22), 0.5))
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

# ---- menu button: the lamp (left round glass) and the light strip (bottom) light up when selected. Lighting paints
# exactly the unlit glass pixels, so the lit lamp is the same size as the dark one.
BT = small('c/btn_menu.png'); BW, BH = BT.size
def glass():
    seen, st = set(), [(9, 15)]
    while st:
        x, y = st.pop()
        if (x, y) in seen or math.hypot(x - 9.5, y - 15.5) > 4.9: continue   # inside the round glass only
        p = BT.getpixel((x, y))
        if lum(p) > 60 and (x, y) != (8, 13): continue
        seen.add((x, y)); st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return sorted(seen)
LAMP_PX = glass()
LX = sum(x for x, _ in LAMP_PX) / len(LAMP_PX); LY = sum(y for _, y in LAMP_PX) / len(LAMP_PX)
LR = max(math.hypot(x - LX, y - LY) for x, y in LAMP_PX) + 0.5
STRIP = [(x, y) for y in (26, 27) for x in range(22, 91) if BT.getpixel((x, y))[0] > BT.getpixel((x, y))[2] + 25]
SX0, SX1 = min(x for x, _ in STRIP), max(x for x, _ in STRIP)
def lit(k=1.0, pulse=None, lamp=1.0, fill=1.0):
    """k: strip brightness, lamp: lamp brightness, fill: how far the strip is lit from the left (0..1)."""
    im = BT.copy()
    for x, y in LAMP_PX:
        d = math.hypot(x - LX + 0.8, y - LY + 0.8) / LR          # hot spot slightly up-left, like the glass highlight
        c = HEAD if d < 0.3 else HOT if d < 0.55 else YEL if d < 0.8 else AMB
        put(im, x, y, mix(BT.getpixel((x, y)), c, lamp))
    for x, y in STRIP:
        if x > SX0 + (SX1 - SX0) * fill: continue
        c = mix(BT.getpixel((x, y)), HOT if y == 26 else YEL, 0.85 * k)
        if pulse is not None and 0 <= (x - pulse) % 80 < 6: c = mix(c, HEAD, 0.9)
        put(im, x, y, c)
    return im
def down(im):                                                   # pressed: the plate sinks one dot and darkens a little
    out = Image.new('RGBA', (BW, BH)); out.paste(im.crop((0, 0, BW, BH - 1)), (0, 1))
    for y in range(BH):
        for x in range(BW):
            p = out.getpixel((x, y))
            if p[3] and (x, y - 1) not in LAMP_PX: out.putpixel((x, y), mix(p, (0, 0, 0), 0.18) + (255,))
    return out
save('btn_menu_on', [lit()]); save('btn_menu_down', [down(lit())])
save('btn_select', [lit(0.75 + 0.25 * math.sin(2 * math.pi * f / 12), pulse=SX0 + f * 80 / 12, lamp=0.8 + 0.2 * math.cos(2 * math.pi * f / 12)) for f in range(12)])
save('btn_press', [lit(), down(lit()), down(lit()), lit(), lit(), lit()])
# light (once, 8): the lamp flickers on like a bulb (catch, drop, catch), then the strip fills from left to right
LAMP_ON = [0, 0.35, 0.08, 0.6, 0.9, 1, 1, 1]; FILL = [0, 0, 0, 0, 0.3, 0.65, 1, 1]
save('btn_light', [lit(k=1.0, lamp=LAMP_ON[f], fill=FILL[f]) if f else BT.copy() for f in range(8)])
# unlight (once, 6): the strip drains to the left while the lamp fades out
save('btn_unlight', [lit(k=1.0, lamp=l, fill=fl) for l, fl in zip([1, 0.7, 0.45, 0.25, 0.1, 0], [1, 0.6, 0.3, 0.1, 0, 0])])
import shutil
for n in ('btn_menu_on', 'btn_menu_down'): shutil.copy(OUT + 'anim/' + n + '.png', PX + 'c/' + n + '.png')
print('lamp', len(LAMP_PX), (round(LX, 1), round(LY, 1)), round(LR, 1))
