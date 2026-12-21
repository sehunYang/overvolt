# Stage-clear headline banner shown along the top of the screen when a stage is cleared (stage mode only; an arcade
# circuit clear has no banner).
# Deterministic: no random.
#   clear_banner.png  banner plate (Codex prompts/c/lamp_common.txt + banner.txt, candidate A of the second pair, sized
#                     to the two-line title, pixelized at 224 dots, 56 colours + accent), 224x89 dots: heavy riveted
#                     gunmetal frame with chamfered corners, a signal lamp in each side, a tall dark glass window with a
#                     brass trim where code prints STAGE n over CLEAR (stage names stay numbers until they are confirmed).
#   banner_drop (16)  the banner drops in from above white-hot, lands with a squash and a small bounce, the glass flashes,
#                     both lamps strike on and a light runs once round the brass trim (once).
#   banner_hot (8)    the banner at rest: the lamps breathe warm, the glass glows faintly and a glint sweeps it (loop).
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
subprocess.run([sys.executable, H_ + '/pixelize.py', G_ + 'banner2_1.png', OUT + 'c_banner.png', '224', '1', '56', 'accent'], check=True)
BAN = Image.open(OUT + 'c_banner.png').convert('RGBA')
bp = BAN.load(); BW, BH = BAN.size
for y in range(BH):                                               # neutral greys: drop the faint blue cast
    for x in range(BW):
        r, g, b, a = bp[x, y]
        if a and max(r, g, b) - min(r, g, b) < 14:
            v = (r * 3 + g * 6 + b) // 10; bp[x, y] = (v + 1, v, max(0, v - 1), a)
BAN.resize((BW * 4, BH * 4), Image.NEAREST).save(PX + 'c/clear_banner.png')
def brass(q): return q[3] and q[0] - q[2] > 38 and q[0] > 90
def row_brass(y): return [x for x in range(8, BW - 8) if brass(bp[x, y])]
wy0 = next(y for y in range(8, BH // 2) if len(row_brass(y)) > BW // 2)          # the trim's long top and bottom runs
wy1 = next(y for y in range(BH // 2, BH - 4) if len(row_brass(y)) > BW // 2)      # (not the worn stains on the frame)
wx0 = min(row_brass(wy0 + 8) or [min(row_brass(wy0))]); wx1 = max(row_brass(wy0 + 8) or [max(row_brass(wy0))])
sx0 = sx1 = sy0 = sy1 = -99                                      # no name strip on this plate
def lamp_centre(xa, xb):                                          # the dark glass dome in the side of the frame
    pts = [(x, y) for y in range(BH // 2 - 9, BH // 2 + 10) for x in range(xa, xb) if bp[x, y][3] and lum(bp[x, y]) < 46]
    return (min(x for x, y in pts) + max(x for x, y in pts)) / 2, (min(y for x, y in pts) + max(y for x, y in pts)) / 2
LAMPS = [lamp_centre(1, wx0 - 1), lamp_centre(wx1 + 2, BW - 1)]
LR = 4.5
print('window', wx0, wy0, wx1, wy1, 'strip', sx0, sy0, sx1, sy1, 'lamps', LAMPS)
def in_glass(x, y): return wx0 + 2 < x < wx1 - 2 and wy0 + 2 < y < wy1 - 2 and not brass(bp[x, y])
def in_lamp(x, y):
    for lx, ly in LAMPS:
        if math.hypot(x - lx, y - ly) < LR and not brass(bp[x, y]): return lx, ly
WCX, WCY = (wx0 + wx1) / 2, (wy0 + wy1) / 2
def edge_order(x, y): return (math.atan2((y - WCY) * (wx1 - wx0) / max(1, wy1 - wy0), x - WCX) + math.pi) / (2 * math.pi)
LAMP_RAMP = [HEAD, HOT, YEL, AMB, EMB]
def lit(glass=0.0, lamp=0.0, run=None, trim=0.0, sweep=None, strip=None, white=0.0):
    im = BAN.copy(); p = im.load()
    for y in range(BH):
        for x in range(BW):
            q = p[x, y]
            if not q[3]: continue
            c = q[:3]
            if in_glass(x, y):
                k = glass
                if sweep is not None:                             # diagonal glint band
                    d = (x - y * 0.9) - sweep
                    if -9 < d < 0: k += 0.3 if -6 < d < -2 else 0.14
                if k > 0:
                    v = k * (1.15 - (y - wy0) / max(1, wy1 - wy0) * 0.6) + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.16
                    if v > 0.08: c = mix(c, HEAD if v > 0.85 else HOT if v > 0.6 else YEL if v > 0.35 else AMB, min(0.85, v))
            elif in_lamp(x, y) and lamp > 0:
                lx, ly = in_lamp(x, y)
                r = math.hypot(x - lx + 1, y - ly + 1) / LR          # hot spot up-left, like a lit dome
                v = lamp * (1.15 - r * 0.75) + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.2
                k = int(max(0, min(4, (1 - v) * 4.5)))
                c = mix(c, LAMP_RAMP[k], min(0.95, 0.35 + v))
            elif brass(q):
                if wx0 <= x <= wx1 and wy0 <= y <= wy1:
                    if trim: c = mix(c, HOT, trim)
                    if run is not None:
                        d = (edge_order(x, y) - run) % 1
                        if d < 0.07: c = HEAD if d < 0.025 else HOT
                elif sy0 <= y <= sy1 and strip is not None:
                    d = x - strip
                    if -10 < d < 0: c = mix(c, HEAD if -6 < d < -3 else HOT, 0.8)
            if lamp > 0.3 and not brass(q) and not in_glass(x, y):     # lamp light spills on the iron round it
                for lx, ly in LAMPS:
                    r = math.hypot(x - lx, y - ly)
                    if LR <= r < LR + 5 and BAYER[y % 4][x % 4] / 16 < (1 - (r - LR) / 5) * (lamp - 0.3) * 0.9:
                        c = mix(c, YEL, 0.35)
            if white: c = mix(c, HEAD, white)
            p[x, y] = c + (255,)
    return im
PX_, PT, PB = 16, 64, 16                                          # pads: sides, top (room to drop in), bottom
FW, FH = BW + PX_ * 2, BH + PT + PB
def place(im, dy, kx=1.0, ky=1.0):
    w, h = max(1, int(BW * kx)), max(1, int(BH * ky)); s = im.resize((w, h), Image.NEAREST)
    out = Image.new('RGBA', (FW, FH)); out.alpha_composite(s, ((FW - w) // 2, PT + BH - h + dy)); return out
# drop: falls from above (bottom-anchored squash on landing), then settles
DROP = [(-64, 1, 1), (-34, 1, 1.04), (-8, 1, 1.03), (0, 1.06, 0.84), (0, 0.98, 1.06), (-4, 1, 1), (0, 1.02, 0.96),
        (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1), (0, 1, 1)]
fr = []
for f, (dy, kx, ky) in enumerate(DROP):
    glass = [0, 0, 0, 0.95, 0.8, 0.62, 0.48, 0.36, 0.27, 0.2, 0.15, 0.12, 0.1, 0.09, 0.08, 0.08][f]
    lamp = [0, 0, 0, 0, 0, 1.2, 0.7, 1.0, 0.8, 0.85, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8][f]
    run = (f - 4) / 8 if 4 <= f <= 12 else None
    strip = None
    im = lit(glass, lamp, run, trim=0.5 if f in (3, 4) else 0, strip=strip, white=[0.85, 0.6, 0.35, 0.15][f] if f < 4 else 0)
    fr.append(place(im, dy, kx, ky))
save('banner_drop', fr)
fr = []
for f in range(8):
    b = 0.5 + 0.5 * math.cos(f / 8 * 2 * math.pi)
    fr.append(place(lit(0.08 + 0.03 * b, 0.7 + 0.18 * b, trim=0.08 * b, sweep=wx0 - 20 + f * (wx1 - wx0 + 60) / 7 if f < 7 else None), 0))
save('banner_hot', fr)
