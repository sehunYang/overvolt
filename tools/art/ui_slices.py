# Game-screen metal frames as 9-slice sources (C-grade UI). Codex drew one square riveted panel and one screen bezel;
# here they are snapped to 80 dots and rebuilt as compact 9-slice sources: corner + ONE rivet period of edge + corner,
# so the edges repeat seamlessly at any length (CSS border-image-repeat: round, or a nine-slice sprite).
#   ui_panel.png  51x51 dots (x4 = 204x204), slice 16 dots (64 px) on every side. Interior: flat dark plate.
#   ui_screen.png 47x47 dots (x4 = 188x188), slice 18 dots (72 px). Interior: dark smoked glass (the waveform grid is
#                 drawn by the code).
# Motions (sample size 120x72 dots, panel_appear with an 8-dot margin = 136x88, saved x4; the game replays them per slice at any size):
#   panel_appear (10): the four corner brackets slide in from outside, the edges fill in, then a glint runs the rivets.
#   screen_on (10): the glass powers on like a tube: a bright line in the middle opens up and settles into the glass.
# Deterministic: no random.
import os, sys, subprocess, math
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G = os.path.join(ROOT, '.art-work', 'gen', 'out')

def snap(name):
    out = OUT + 'c_' + name + '.png'
    subprocess.run([sys.executable, H_ + '/pixelize.py', os.path.join(G, name + '.png'), out, '80', '1', '48', 'accent'], check=True)
    im = Image.open(out).convert('RGBA')
    for y in range(im.height):                                   # neutral greys: drop the faint blue cast
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; im.putpixel((x, y), (v + 1, v, max(0, v - 1), a))
    return im

def rebuild(src, C, t0, P, fill):
    """Corners C x C from the four corners of src, edges = src[t0:t0+P] along each side, centre filled by fill()."""
    W = src.width; N = 2 * C + P; out = Image.new('RGBA', (N, N))
    for (sx, sy), (dx, dy) in zip([(0, 0), (W - C, 0), (0, W - C), (W - C, W - C)], [(0, 0), (C + P, 0), (0, C + P), (C + P, C + P)]):
        out.paste(src.crop((sx, sy, sx + C, sy + C)), (dx, dy))
    out.paste(src.crop((t0, 0, t0 + P, C)), (C, 0)); out.paste(src.crop((t0, W - C, t0 + P, W)), (C, C + P))
    out.paste(src.crop((0, t0, C, t0 + P)), (0, C)); out.paste(src.crop((W - C, t0, W, t0 + P)), (C + P, C))
    for y in range(C, C + P):
        for x in range(C, C + P): out.putpixel((x, y), fill(x, y))
    return out

def nine(src, C, w, h):
    """Lay a 9-slice source out at w x h dots, repeating edges and centre whole periods (round) like the game will."""
    N = src.width; P = N - 2 * C; im = Image.new('RGBA', (w, h))
    def run(n):                                                  # how many whole periods fill n dots, and the stretch
        k = max(1, round(n / P)); return k
    kx, ky = run(w - 2 * C), run(h - 2 * C)
    def strip(box, k, length, horiz):
        t = src.crop(box); total = Image.new('RGBA', ((P * k, t.height) if horiz else (t.width, P * k)))
        for i in range(k): total.paste(t, (i * P, 0) if horiz else (0, i * P))
        return total.resize((length, t.height) if horiz else (t.width, length), Image.NEAREST)
    cw, ch = w - 2 * C, h - 2 * C
    centre = Image.new('RGBA', (P * kx, P * ky)); c = src.crop((C, C, C + P, C + P))
    for j in range(ky):
        for i in range(kx): centre.paste(c, (i * P, j * P))
    im.paste(centre.resize((cw, ch), Image.NEAREST), (C, C))
    im.paste(strip((C, 0, C + P, C), kx, cw, True), (C, 0)); im.paste(strip((C, N - C, C + P, N), kx, cw, True), (C, h - C))
    im.paste(strip((0, C, C, C + P), ky, ch, False), (0, C)); im.paste(strip((N - C, C, N, C + P), ky, ch, False), (w - C, C))
    for (sx, sy), (dx, dy) in zip([(0, 0), (N - C, 0), (0, N - C), (N - C, N - C)], [(0, 0), (w - C, 0), (0, h - C), (w - C, h - C)]):
        im.paste(src.crop((sx, sy, sx + C, sy + C)), (dx, dy))
    return im

# ---- panel
pa = snap('panel_a')
PLATE = pa.crop((30, 30, 49, 49))
panel = rebuild(pa, 16, 16, 19, lambda x, y: PLATE.getpixel(((x - 16) % 19, (y - 16) % 19)))
panel.resize((panel.width * 4, panel.height * 4), Image.NEAREST).save(PX + 'c/ui_panel.png')
# ---- screen
sa = snap('screen_a')
GLASS = (24, 21, 21); GLASS2 = (29, 26, 25)
screen = rebuild(sa, 18, 18, 11, lambda x, y: (GLASS2 if BAYER[y % 4][x % 4] == 0 else GLASS) + (255,))
for y in range(11, 36):                                          # wipe the old grid dots off the glass (bezel inner
    for x in range(11, 36):                                      # rows and columns repeat, so they must be clean)
        p = screen.getpixel((x, y))
        if lum(p) < 140 and not (x < 20 and y < 20 and x + y < 30 and lum(p) > 40):  # keep the corner reflection streak
            screen.putpixel((x, y), (GLASS2 if BAYER[y % 4][x % 4] == 0 else GLASS) + (255,))
screen.resize((screen.width * 4, screen.height * 4), Image.NEAREST).save(PX + 'c/ui_screen.png')
print('panel', panel.size, 'screen', screen.size)

# ---- motions at a sample size
SW, SH = 120, 72
M = 8                                                            # margin so the corners can come in from outside
def appear(f):
    base = Image.new('RGBA', (SW + 2 * M, SH + 2 * M)); base.paste(nine(panel, 16, SW, SH), (M, M))
    im = Image.new('RGBA', base.size); BW_, BH_ = base.size
    t = min(1.0, f / 5); ease = 1 - (1 - t) ** 3
    if f >= 2:                                                   # plate and edges dither in
        k = min(1.0, (f - 2) / 4)
        for y in range(BH_):
            for x in range(BW_):
                p = base.getpixel((x, y))
                if p[3] and dith(x, y, k): im.putpixel((x, y), p)
    off = int(round((1 - ease) * M))                             # corners slide in from outside
    for (sx, sy), (ox, oy) in zip([(M, M), (M + SW - 16, M), (M, M + SH - 16), (M + SW - 16, M + SH - 16)], [(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        im.alpha_composite(base.crop((sx, sy, sx + 16, sy + 16)), (sx + ox * off, sy + oy * off))
    if f in (5, 6):                                              # bolts bite: a small flash on each corner bolt
        for cx, cy in ((M + 5, M + 5), (M + SW - 6, M + 5), (M + 5, M + SH - 6), (M + SW - 6, M + SH - 6)):
            for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)): put(im, cx + dx, cy + dy, HEAD if f == 5 else HOT)
    if f >= 7:                                                   # glint runs clockwise along the bright frame pixels
        L = 2 * (SW + SH); pos = (f - 7) / 3 * L
        for y in range(M, M + SH):
            for x in range(M, M + SW):
                p = im.getpixel((x, y)); u, v = x - M, y - M
                if not p[3] or lum(p) < 120 or 6 < u < SW - 7 and 6 < v < SH - 7: continue
                s_ = u if v <= 6 else SW + v if u >= SW - 7 else SW + SH + (SW - u) if v >= SH - 7 else 2 * SW + SH + (SH - v)
                if abs(s_ - pos) < 6: put(im, x, y, mix(p, HEAD, 0.7))
    return im
save('panel_appear', [appear(f) for f in range(10)])
def power(f):
    im = nine(screen, 18, SW, SH); gx0, gy0, gx1, gy1 = 18, 18, SW - 18, SH - 18; cy = (gy0 + gy1) / 2
    hh = [0, 0.5, 1, 3, 7, 14, 99, 99, 99, 99][f]                # half height of the lit band (dots)
    glow = [0, 1, 1, 0.9, 0.75, 0.6, 0.45, 0.25, 0.1, 0][f]
    for y in range(gy0 - 4, gy1 + 4):
        for x in range(gx0 - 4, gx1 + 4):
            p = im.getpixel((x, y))
            if not p[3] or lum(p) > 60: continue                 # glass only
            d = abs(y - cy)
            if f in (1, 2) and d <= hh:                           # the first thin line: white-hot, shrinks in from the sides
                w = (gx1 - gx0) / 2 * (0.6 if f == 1 else 1.0)
                if abs(x - (gx0 + gx1) / 2) <= w: put(im, x, y, HEAD); continue
            if d <= hh: put(im, x, y, mix(p, YEL, glow * (1 - d / max(hh, 1) * 0.6) * 0.5))
    return im
save('screen_on', [power(f) for f in range(10)])
