# Wheatstone BALANCED cut-in (spec 1 special event): the banner sweeps open from the centre, flashes, then its arcs and
# coil light crackle while it holds, and it fades out. The WHEATSTONE BALANCED words are drawn by the code.
# Deterministic: no random. Frames are 480x150 dots; sheets are saved at 1x (the page scales them up, pixelated).
import math, colorsys
from PIL import Image
from fxlib import *

ban = Image.open(PX + 'b/cutin_wheatstone.png').convert('RGBA')
ban = ban.resize((ban.width // 4, ban.height // 4), Image.NEAREST)        # 480x150 dots
W, H = ban.size
def isy(p):
    if not p[3]: return False
    h, s_, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.07 < h < 0.18 and s_ > 0.35 and v > 0.55
GLOW = [(x, y) for y in range(H) for x in range(W) if isy(ban.getpixel((x, y)))]
mid = [x for x, y in GLOW if abs(y - H / 2) < 6]
LX, RX = min(mid), max(mid)                                                # the left and right corners, where arcs burst
CX = W / 2
AW = max(abs(x - CX) for y in range(H) for x in range(W) if ban.getpixel((x, y))[3])   # half width of the art
NEEDLE = {(x, y) for x, y in GLOW if abs(x - CX) < 22 and abs(y - H / 2) < 32}         # gauge needle: keeps its colour
def save1(name, frames):
    s = Image.new('RGBA', (W * len(frames), H))
    for i, f in enumerate(frames): s.paste(f, (i * W, 0), f)
    s.save(OUT + 'anim/' + name + '.png'); print(name, (W, H), len(frames))

def crackle(im, f, N=12, amp=0.45):
    """Arcs and coil light shimmer in waves running out from the centre; sparks spit from both corners."""
    for x, y in GLOW:
        k = amp * max(0.0, math.sin(abs(x - CX) * 0.09 - 2 * math.pi * f / N * 2 + (y % 3) * 0.6))
        if k > 0.05: put(im, x, y, mix(ban.getpixel((x, y)), HEAD, k))
    for side, x0 in ((-1, LX), (1, RX)):                                   # outward fans of sparks
        a0 = 180 if side < 0 else 0
        burst(im, x0, H / 2, f % 6, 5, f // 6 + (side > 0) * 3, spread=(a0 - 60, a0 + 60), sp0=2.0, grav=0.1, life0=4)

def loop(f): im = ban.copy(); crackle(im, f); return im
CL = [loop(f) for f in range(12)]
save1('cutin_loop', CL)

# in (once): a bright seam opens from the centre line outward, revealing the bridge, then one white flash
def enter(f):
    im = Image.new('RGBA', (W, H))
    if f < 7:
        t = (f + 1) / 7 * (AW + 4)
        for y in range(H):
            for x in range(W):
                d = abs(x - CX)
                if d < t - 3:
                    p = ban.getpixel((x, y))
                    if p[3]: im.putpixel((x, y), p)
        for y in range(int(H * 0.2), int(H * 0.8)):                       # the two travelling seams
            for e in (-1, 1):
                x = CX + e * t
                if dith(x, y, 0.85): put(im, x, y, HEAD); put(im, x - e, y, YEL)
        return im
    im = ban.copy(); k = [0.85, 0.55, 0.3, 0.12, 0][min(4, f - 7)]
    for y in range(H):
        for x in range(W):
            p = ban.getpixel((x, y))
            if p[3]: put(im, x, y, mix(p, HEAD, k * (1.0 if (x, y) in GS else 0.5)))
    crackle(im, f - 7, amp=0.45 * min(1, (f - 7) / 3))
    return im
GS = set(GLOW)
save1('cutin_in', [enter(f) for f in range(12)])

# out (once): the light drains, then the banner dissolves from both ends toward the centre
def leave(f):
    im = ban.copy(); t = f / 7
    for y in range(H):
        for x in range(W):
            p = ban.getpixel((x, y))
            if not p[3]: continue
            if (x, y) in GS and (x, y) not in NEEDLE: put(im, x, y, mix(p, (60, 52, 40), min(1, t * 2)))
            edge = abs(x - CX) / (W / 2)
            if not dith(x, y, min(1, (1 - edge - t * 1.2) * 4 + 0.2)): im.putpixel((x, y), (0, 0, 0, 0))
    return im
save1('cutin_out', [leave(f) for f in range(8)])
# demo: in, hold (two crackle loops), out, gap
save1('cutin_demo', [enter(f) for f in range(12)] + CL + CL + [leave(f) for f in range(8)] + [Image.new('RGBA', (W, H))] * 6)
