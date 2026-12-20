# 4th-priority motions (D17): unknown part answered right / wrong, special tiles (forbidden, hot plate)
# appearing with a 2 s warning, living 20 s and going away. Deterministic: no random.
# Output: $ART_OUT/anim/*.png (x4).
import math
from PIL import Image
from fxlib import *

YE = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
def shift(im, dx, pad):
    o = Image.new('RGBA', (im.width + 2 * pad, im.height)); o.paste(im, (pad + dx, 0), im); return o

# ================= unknown part: right answer = the shell opens on the resistor inside; wrong = red refusal
uk = small('unknown_96.png'); W, H = uk.size
rs = small('res_cool_1_96.png'); RDY = 21                     # lead rows line up (unknown 30-37, resistor 11-15)
inner = Image.new('RGBA', (W, H)); inner.paste(rs, (0, RDY), rs)
L, T, R, B = 25, 19, 69, 43                                   # the blank centre plate
ring = [(x, T) for x in range(L, R)] + [(R, y) for y in range(T, B)] + [(x, B) for x in range(R, L, -1)] + [(L, y) for y in range(B, T, -1)]
plate = [(x, y) for y in range(T + 1, B) for x in range(L + 1, R)]
def scan(im, head, n=14):
    for k in range(n):
        x, y = ring[(head - k) % len(ring)]; put(im, x, y, YE[4 - min(4, k // 3)] if k < 12 else YE[0])
fr = []
for f in range(18):
    if f < 4:                                                 # the scan races round twice, then the plate flashes gold
        im = uk.copy(); scan(im, int(len(ring) * (f + 1) / 2), 22)
        if f == 3:
            for x, y in plate:
                if dith(x, y, 0.5): put(im, x, y, YE[3])
    elif f == 4:
        im = uk.copy()
        for y in range(H):
            for x in range(W):
                p = uk.getpixel((x, y))
                if p[3]: put(im, x, y, mix(p, HEAD, 0.85 if L <= x <= R and T <= y <= B else 0.5))
    else:
        t = min(1, (f - 5) / 6)                               # the shell dissolves outward from the plate
        im = Image.new('RGBA', (W, H)); im.alpha_composite(inner)
        cx, cy = (L + R) / 2, (T + B) / 2
        for y in range(H):
            for x in range(W):
                p = uk.getpixel((x, y))
                if not p[3]: continue
                d = math.hypot((x - cx) / 48, (y - cy) / 34)
                keep = 1 - max(0, min(1, t * 2.6 - d * 0.9))
                if dith(x, y, keep):
                    put(im, x, y, mix(p, YEL, 0.35 * (1 - keep)) if keep < 1 else p)
                elif 0.15 < keep < 0.85 and dith(x + 2, y + 1, 0.45):
                    put(im, x, y, YEL)                        # a gold edge where the shell is breaking up
        if f >= 9:                                            # the revealed resistor glows gold round its outline, fading
            g = 1 - (f - 9) / 8
            for y in range(H):
                for x in range(W):
                    if inner.getpixel((x, y))[3]: continue
                    if any(0 <= x + a < W and 0 <= y + b < H and inner.getpixel((x + a, y + b))[3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                        if dith(x, y, g): put(im, x, y, YE[3] if g > 0.5 else YE[2])
        for i in range(10):                                   # gold motes drifting up
            a = (f - 5) / 12
            if 0 <= a < 1:
                mx = 14 + (i * 37) % 70; my = 50 - (i * 13) % 30 - a * (10 + i % 4 * 3)
                if (i + f) % 3: put(im, mx, my, YE[4] if a < 0.4 else YE[3] if a < 0.75 else YE[1])
    fr.append(im)
save('unknown_correct', fr)
fr = []
SHAKE = [0, -4, 4, -3, 3, -2, 1, 0, 0, 0, 0]
for f, dx in enumerate(SHAKE):
    im = uk.copy(); t = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05, 0][f]
    for y in range(H):
        for x in range(W):
            p = uk.getpixel((x, y))
            if p[3]: put(im, x, y, mix(p, RED[2] if lum(p) < 120 else RED[3], t * 0.7))
    if f in (0, 1, 3, 4, 6):                                  # a red X blinks on the plate
        cx, cy = (L + R) // 2, (T + B) // 2
        for k in range(-9, 10):
            for w in (0, 1):
                put(im, cx + k + w, cy + k, RED[4] if abs(k) < 7 else RED[3]); put(im, cx + k + w, cy - k, RED[4] if abs(k) < 7 else RED[3])
        for x, y in ring:
            if (x + y) % 4 < 2: put(im, x, y, RED[3])
    if f >= 1:
        burst(im, L, T + 3, f - 1, 4, 3, spread=(-190, -110), sp0=1.3, grav=0.3, life0=3)
        burst(im, R, T + 3, f - 1, 4, 7, spread=(-70, 10), sp0=1.3, grav=0.3, life0=3)
    fr.append(shift(im, dx, 6))
save('unknown_wrong', fr)

# ================= special tiles (D12): forbidden on an empty cell, hot plate under a resistor
import colorsys, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
fb, hp = small('forbidden_96.png'), small('hotplate_96.png')
def isred(p):
    h, s_, v = hsv(p); return p[3] and (h < 0.06 or h > 0.95) and s_ > 0.5 and v > 0.45
def iscoil(p):
    h, s_, v = hsv(p); return p[3] and (h < 0.1 or h > 0.95) and s_ > 0.45 and v > 0.25
fglow = [(x, y) for y in range(96) for x in range(96) if isred(fb.getpixel((x, y)))]
coil = [(x, y) for y in range(96) for x in range(96) if iscoil(hp.getpixel((x, y)))]
def haze(im, f, N, y0=8, y1=88, x0=8, x1=88, amp=1):
    """Heat shimmer: bands of rows slide sideways by a pixel, the bands drifting upward."""
    src = im.copy()
    for y in range(y0, y1):
        w = math.sin(y * 0.55 + 2 * math.pi * f / N * 2)
        band = 0.5 + 0.5 * math.sin(y * 0.18 + 2 * math.pi * f / N)
        dx = round(w * amp * band)
        if dx == 0: continue
        for x in range(x0, x1):
            sx = min(x1 - 1, max(x0, x - dx)); im.putpixel((x, y), src.getpixel((sx, y)))
    return im
def plate_at(f, N, heat=1.0):
    """Hot plate: the coil glow breathes and a brighter pulse runs inward along the turns."""
    im = hp.copy(); b = 0.5 - 0.5 * math.cos(2 * math.pi * f / N)
    for x, y in coil:
        p = hp.getpixel((x, y)); r = max(abs(x - 47.5), abs(y - 47.5))     # square rings: the turn number
        pulse = 0.5 + 0.5 * math.sin(r * 0.35 + 2 * math.pi * f / N)
        k = heat * (0.12 + 0.22 * b + 0.18 * pulse)
        put(im, x, y, mix(p, RED[4] if lum(p) > 110 else RED[3], k))
    return im
save('hotplate_idle', [haze(plate_at(f, 12), f, 12) for f in range(12)])
import coil_wave
HOTR = coil_wave.gap_frames('hot', 12, 1)                   # the resistor on the plate heats faster (level 2 look)
rh = HOTR[0]; RY = 48 - 13                                  # resistor lead row on the cell centre line
fr = []
for f in range(12):
    im = plate_at(f, 12)
    for x in range(10, 86):                                 # orange light the coil throws onto the resistor's underside
        for y in range(RY + 20, RY + 25):
            if im.getpixel((x, y))[3] and dith(x + f, y, 0.25): put(im, x, y, mix(im.getpixel((x, y)), RED[3], 0.4))
    r = HOTR[f]; im.paste(r, (0, RY), r)
    fr.append(haze(im, f, 12, 4, 92, 4, 92))
save('hotplate_demo', fr)

# warning: red dashed square that marches, an X that blinks; faster in the last second. Transparent overlay.
WR = [(x, 6) for x in range(6, 90)] + [(89, y) for y in range(6, 90)] + [(x, 89) for x in range(89, 5, -1)] + [(6, y) for y in range(89, 5, -1)]
def warn(f, on):
    im = Image.new('RGBA', (96, 96))
    for i, (x, y) in enumerate(WR):
        if (i + f * 2) % 10 < 6:
            put(im, x, y, RED[2] if on else RED[1])
            xi, yi = x + (1 if x == 6 else -1 if x == 89 else 0), y + (1 if y == 6 else -1 if y == 89 else 0)
            put(im, xi, yi, RED[1] if on else RED[0])
    if on:
        for k in range(-12, 13):
            for w in (0, 1):
                put(im, 48 + k + w, 44 + k, RED[2]); put(im, 48 + k + w, 44 - k, RED[2])
    else:
        for k in range(-12, 13, 2): put(im, 48 + k, 44 + k, RED[1]); put(im, 48 + k, 44 - k, RED[1])
    return im
save('special_warn', [warn(f, (f // 2) % 2 == 0 if f < 8 else f % 2 == 0) for f in range(16)])

def appear(tile, glow):
    """The tile surfaces from the floor: a ring of red light opens out from the centre and leaves the tile behind it."""
    out = []
    for f in range(10):
        im = Image.new('RGBA', (96, 96)); t = (f + 1) / 7
        for y in range(96):
            for x in range(96):
                d = max(abs(x - 47.5), abs(y - 47.5)) / 48
                if d < t - 0.12: put(im, x, y, tile.getpixel((x, y)))
                elif d < t and f < 7: put(im, x, y, HEAD if t - d < 0.05 else RED[4] if t - d < 0.09 else RED[3])
        if f >= 7:                                           # settle: the glow parts flash once and come down
            k = [0.4, 0.2, 0.0][f - 7]
            for x, y in glow: put(im, x, y, mix(tile.getpixel((x, y)), HEAD, k))
        if 3 <= f:                                           # dust kicked out at the four sides
            age = (f - 3) / 7
            for cx_, cy_ in ((48, 2), (48, 93), (2, 48), (93, 48)):
                if dith(cx_ + f, cy_, 1 - age): put(im, cx_ + (cx_ - 48) * age * 0.05, cy_ + (cy_ - 48) * age * 0.05, SMOKE[1])
        out.append(im)
    return out
def vanish(tile, glow):
    """The glow dies first, then the tile sinks: it crumbles in from the edges with grit."""
    out = []
    for f in range(12):
        im = tile.copy()
        cool = min(1, f / 4)
        for x, y in glow: put(im, x, y, mix(tile.getpixel((x, y)), (40, 30, 28), cool * 0.85))
        if f >= 4:
            t = (f - 4) / 7
            for y in range(96):
                for x in range(96):
                    d = max(abs(x - 47.5), abs(y - 47.5)) / 48
                    edge = 1 - d
                    if edge < t * 1.05 or not dith(x, y, min(1, (edge - t) * 6 + 0.2)):
                        im.putpixel((x, y), (0, 0, 0, 0))
                    elif edge < t + 0.08: put(im, x, y, mix(im.getpixel((x, y)), (30, 28, 28), 0.6))
            for i in range(8):                                # grit falls inward as it goes
                a = (i * 47) % 96; side = i % 4
                gx, gy = [(a, 4 + t * 30), (a, 92 - t * 30), (4 + t * 30, a), (92 - t * 30, a)][side]
                if dith(gx, gy, 1 - t): put(im, gx, gy, MET[3] if i % 2 else MET[2])
        out.append(im)
    return out
save('forbidden_appear', appear(fb, fglow)); save('forbidden_vanish', vanish(fb, fglow))
save('hotplate_appear', appear(plate_at(0, 12), coil)); save('hotplate_vanish', vanish(plate_at(0, 12), coil))
# forbidden idle: the X and rim glow pulse slowly, a spark now and then from a crack
fr = []
for f in range(16):
    im = fb.copy(); b = 0.5 - 0.5 * math.cos(2 * math.pi * f / 16)
    for x, y in fglow:
        p = fb.getpixel((x, y)); put(im, x, y, mix(p, (60, 18, 14), 0.45 * (1 - b)) if b < 0.5 else mix(p, RED[4], 0.25 * (b - 0.5)))
    if f < 6: burst(im, 36, 58, f, 3, 4, spread=(-160, -20), sp0=0.9, grav=0.25)
    fr.append(im)
save('forbidden_idle', fr)

# lifetime bar: 10 slanted cells at the bottom of the cell, one goes out every 2 s (20 s). Frame i = i cells gone.
def lifebar(gone, blink=False):
    im = Image.new('RGBA', (96, 96))
    for c in range(10):
        x0 = 18 + c * 6
        lit = c >= gone and not (blink and c == gone)
        for yy in range(4):
            for xx in range(4):
                X = x0 + xx + (3 - yy)                     # slanted like the mockup
                col = (YE[3] if yy < 1 else YE[2]) if lit else MET[1]
                if c < 2 and lit: col = RED[3] if yy < 1 else RED[2]   # the last two cells warn in red
                put(im, X, 82 + yy, col)
        put(im, x0 - 1 + 3, 82, MET[0]); put(im, x0 - 1, 85, MET[0])
    return im
save('life_bar', [lifebar(g) for g in range(11)])
# demo strips for the board: warn 2 s -> appear -> idle with the bar draining (shortened) -> vanish
def demo(tile_idle, ap, va):
    seq = [warn(f, (f // 2) % 2 == 0 if f < 8 else f % 2 == 0) for f in range(16)] + ap
    for g in range(11):
        for k in range(2):
            im = tile_idle[(g * 2 + k) % len(tile_idle)].copy(); b = lifebar(g, blink=(k == 1 and g >= 8)); im.alpha_composite(b); seq.append(im)
    seq += va + [Image.new('RGBA', (96, 96))] * 4
    return seq
FI = frames_of('forbidden_idle', 96); HI = frames_of('hotplate_idle', 96)
save('forbidden_demo', demo(FI, appear(fb, fglow), vanish(fb, fglow)))
save('hotplate_cycle', demo(HI, appear(plate_at(0, 12), coil), vanish(plate_at(0, 12), coil)))
