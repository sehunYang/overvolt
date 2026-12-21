# Pause menu: a main power breaker cabinet. Pausing = pulling the main breaker down.
# Codex sheet prompts/c/pause_common.txt + pause_box.txt (variant 1): cabinet door, lever up, lever down.
#   pause_box   200x304 dots: nameplate window NAME (text by code), button recess RECESS (menu buttons
#               btn_menu are placed there by code), red lamp LAMP, lever guide on the right.
#   pause_lever 39x84 dots, hub centre HUB_UP; pause_lever_down 39x83, hub HUB_DN. Mounted with the hub on
#               PIVOT of the cabinet.
# Motions (whole cabinet, 200x304 + margin M on the right for the swinging lever):
#   pause_in   once, 12 frames: lever swings down round the right, clunk (cabinet shakes a dot), sparks
#              at the hub, the red lamp lights.   The cabinet's slide-in from above is code.
#   pause_idle loop, 16 frames: red lamp breathes, a faint sheen runs along the nameplate.
#   pause_out  once, 9 frames: lever swings back up, lamp goes out, a small yellow spark.
import math, os
from PIL import Image
from fxlib import save, put, mix, burst, dith, lum, PX, HEAD, HOT, YEL

PZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.art-work', 'pz') + '/'
cab = Image.open(PZ + 'pb_cab_px.png').convert('RGBA')
lup = Image.open(PZ + 'pb_lup84.png').convert('RGBA')
ldn = Image.open(PZ + 'pb_ldn84.png').convert('RGBA')
for im in (cab, lup, ldn):                       # hard alpha
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            p = px[x, y]; px[x, y] = p[:3] + (255,) if p[3] > 128 else (0, 0, 0, 0)
NAME = (26, 27, 143, 55); RECESS = (20, 66, 163, 274); LAMP = (168, 40, 7)
HUB_UP, HUB_DN = (19, 64), (19, 18); PIVOT = (180, 153)
M = 40                                           # room on the right for the lever as it swings past
W, H = cab.width + M, cab.height

def lamp(im, t):
    """Light the red lamp: t 0..1 (0 = as drawn, dark)."""
    if t <= 0: return
    cx, cy, r = LAMP
    for y in range(cy - r - 4, cy + r + 5):
        for x in range(cx - r - 4, cx + r + 5):
            d = math.hypot(x - cx, y - cy); p = im.getpixel((x, y))
            if not p[3]: continue
            if d <= r - 0.5:
                g = 1 - d / r
                c = (255, 214, 170) if g > 0.75 and (x - cx) < 0 and (y - cy) < 0 else (255, 90, 60) if g > 0.35 else (214, 46, 30)
                im.putpixel((x, y), mix(p, c, 0.25 + 0.75 * t) + (255,))
            elif d <= r + 4 and dith(x, y, t * (1 - (d - r) / 4) * 0.8):
                im.putpixel((x, y), mix(p, (200, 60, 40), 0.35) + (255,))

def sheen(im, f, N=16):
    x0 = NAME[0] - 12 + (NAME[2] - NAME[0] + 24) * f / N
    for y in range(NAME[1] - 3, NAME[3] + 4):
        for x in range(int(x0 - 2), int(x0 + 3)):
            xx = x + (y - NAME[1]) // 3
            if not (NAME[0] - 4 <= xx <= NAME[2] + 4): continue
            p = im.getpixel((xx, y))
            if p[3] and lum(p) > 90: im.putpixel((xx, y), mix(p, (255, 236, 190), 0.4) + (255,))

def lever(im, ang, shake=0):
    """ang 0 = up (as drawn), 180 = down; swings clockwise, through the right."""
    if ang >= 179: src, hub = ldn, HUB_DN
    else:
        src, hub = lup, HUB_UP
    big = Image.new('RGBA', (180, 180)); big.paste(src, (90 - hub[0], 90 - hub[1]), src)
    if ang < 179 and ang > 0: big = big.rotate(-ang, resample=Image.NEAREST, center=(90, 90))
    im.paste(big, (PIVOT[0] - 90, PIVOT[1] - 90 + shake), big)

def frame(ang, lit, shake=0, f=None):
    im = Image.new('RGBA', (W, H)); im.paste(cab, (0, shake), cab)
    if f is not None: sheen(im, f)
    lamp(im, lit); lever(im, ang, shake); return im

ANG_IN = [0, 0, 14, 40, 75, 115, 150, 180, 180, 180, 180, 180]
pin = []
for i, a in enumerate(ANG_IN):
    im = frame(a, 0 if i < 7 else min(1, (i - 6) / 3), shake=1 if i == 7 else 0)
    if i >= 7:                                   # clunk: sparks where the lever hits its stop and at the hub
        burst(im, PIVOT[0] + 12, PIVOT[1] + 2, i - 7, 8, 3, spread=(-80, 40), sp0=1.8, grav=0.32, life0=5)
        burst(im, PIVOT[0] - 6, PIVOT[1] + 50, i - 7, 5, 6, spread=(-170, -100), sp0=1.5, grav=0.3)
    pin.append(im)
save('pause_in', pin)
save('pause_idle', [frame(180, 0.75 + 0.25 * math.cos(2 * math.pi * f / 16), f=f) for f in range(16)])
ANG_OUT = [180, 180, 150, 110, 70, 35, 10, 0, 0]
pout = []
for i, a in enumerate(ANG_OUT):
    im = frame(a, max(0, 1 - i / 4), shake=1 if i == 7 else 0)
    if i >= 7: burst(im, PIVOT[0] - 2, PIVOT[1] - 40, i - 7, 4, 5, spread=(-170, -10), sp0=1.0, grav=0.3)
    pout.append(im)
save('pause_out', pout)

if __name__ == '__main__':
    for n, im in [('pause_box', cab), ('pause_lever', lup), ('pause_lever_down', ldn)]:
        im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/' + n + '.png')
