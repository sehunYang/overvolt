# Wheatstone BALANCED cut-in (spec 1 special event), built only from the game's own sprites: four resistors (res_on,
# the normal-current gap light) in two arms, the vertical galvanometer (v_galv_balance) across the middle, joined by
# wires in the common 5-px lead profile. Current pulses run A -> arms -> B; none runs through the galvanometer, whose
# needle settles on zero as the banner opens. The WHEATSTONE BALANCED words are drawn by the code.
# Deterministic: no random. Frames are 480x150 dots; sheets are saved at 1x (the page scales them up, pixelated).
from PIL import Image
from fxlib import *

W, H = 480, 150
PROFILE = [(19, 18, 18), (185, 179, 173), (139, 139, 139), (66, 65, 66), (18, 17, 17)]
YT, YB = 27, 122                    # top and bottom rails (galvanometer leads end on them)
YM = (YT + YB) // 2                 # supply level
AX, BX, CX = 64, 416, 240           # left node A, right node B, galvanometer column (C on top, D at the bottom)
RES = [(104, YT), (280, YT), (104, YB), (280, YB)]    # left x of each resistor sprite, its lead row
RES_ON = frames_of('res_on', 96)    # 12 frames 96x27, lead row 13
RES_COOL = small('res_cool_1_96.png')
GALV = frames_of('v_galv_balance', 96)   # 12 frames 96x96, lead column 48
NODES = [(AX, YM), (BX, YM), (CX, YT), (CX, YB), (AX, YT), (AX, YB), (BX, YT), (BX, YB)]

def hwire(im, x0, x1, cy):
    for x in range(x0, x1 + 1):
        for i, c in enumerate(PROFILE): put(im, x, cy - 2 + i, c)
def vwire(im, cx, y0, y1):
    for y in range(y0, y1 + 1):
        for i, c in enumerate(PROFILE): put(im, cx - 2 + i, y, c)
def node(im, x, y):                 # small riveted junction where wires meet
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            d = abs(dx) + abs(dy)
            if d <= 4: put(im, x + dx, y + dy, MET[4] if (dx, dy) == (-1, -1) else MET[3] if d <= 1 else MET[2] if d <= 3 else MET[0])

def path_points(poly):
    pts = []
    for (x0, y0), (x1, y1) in zip(poly, poly[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0))
        for i in range(n): pts.append((x0 + (x1 - x0) * i // n, y0 + (y1 - y0) * i // n, x1 == x0))
    return pts
# current paths: supply lead -> A -> top (or bottom) arm -> B -> supply lead. The galvanometer branch carries none.
PATHS = [path_points([(0, YM), (AX, YM), (AX, y), (BX, y), (BX, YM), (W - 1, YM)]) for y in (YT, YB)]
GAP = 32                            # dots between pulses; a loop moves them by one gap
def run_pulses(im, t, k):
    for pts in PATHS:
        for i, (x, y, vert) in enumerate(pts):
            ph = (i - t) % GAP
            if ph < 6:                  # 6 dots long, bright head in front (current runs A -> B)
                core = mix(PROFILE[2], [AMB, YEL, HOT, HOT, HEAD, HEAD][int(ph)], k)
                for o in (-1, 0, 1):
                    c = core if o == 0 else mix(PROFILE[2 + o], YEL if ph >= 2 else AMB, 0.7 * k)
                    put(im, x + (o if vert else 0), y + (0 if vert else o), c)

def frame(res_frames, galv, pulse_t=None, pulse_k=1.0):
    im = Image.new('RGBA', (W, H))
    hwire(im, 0, AX, YM); hwire(im, BX, W - 1, YM)
    vwire(im, AX, YT - 2, YB + 2); vwire(im, BX, YT - 2, YB + 2)
    hwire(im, AX, BX, YT); hwire(im, AX, BX, YB)
    if pulse_t is not None: run_pulses(im, pulse_t, pulse_k)
    for (x, cy), r in zip(RES, res_frames): im.alpha_composite(r, (x, cy - 13))
    im.alpha_composite(galv, (CX - 48, YT))
    for x, y in NODES: node(im, x, y)
    for y in range(YM - 2, YM + 3):     # supply leads thin out toward the banner edges
        for x in list(range(0, 24)) + list(range(W - 24, W)):
            if not dith(x, y, min(x, W - 1 - x) / 24): im.putpixel((x, y), (0, 0, 0, 0))
    return im
def on(f): return [RES_ON[(f + j * 3) % 12] for j in range(4)]

def save1(name, frames):
    s = Image.new('RGBA', (W * len(frames), H))
    for i, f in enumerate(frames): s.paste(f, (i * W, 0), f)
    s.save(OUT + 'anim/' + name + '.png'); print(name, (W, H), len(frames))

# loop (12): resistors glow gently, pulses travel one gap per loop, needle rests on zero
CL = [frame(on(f), GALV[11], f * GAP / 12) for f in range(12)]
save1('cutin_loop', CL)
CL[0].resize((W * 4, H * 4), Image.NEAREST).save(PX + 'b/cutin_wheatstone.png')

# in (once, 12): a bright seam opens from the centre outward revealing the bridge (parts cool) while the galvanometer
# needle swings and settles on zero (v_galv_balance); then current starts and a short flash marks the balance
def enter(f):
    if f < 6:
        src = frame([RES_COOL] * 4, GALV[f]); im = Image.new('RGBA', (W, H)); t = (f + 1) / 6 * (W / 2 + 4)
        for y in range(H):
            for x in range(W):
                if abs(x - W / 2) < t - 3:
                    p = src.getpixel((x, y))
                    if p[3]: im.putpixel((x, y), p)
        for y in range(YT - 14, YB + 15):
            for e in (-1, 1):
                x = W / 2 + e * t
                if dith(x, y, 0.85): put(im, x, y, HEAD); put(im, x - e, y, YEL)
        return im
    if f < 8: return frame([RES_COOL] * 4, GALV[f])
    im = frame(on(f), GALV[f], (f - 8) * GAP / 12, min(1, (f - 7) / 3))
    k = {8: 0.7, 9: 0.4, 10: 0.15}.get(f, 0)
    if k:
        for y in range(H):
            for x in range(W):
                p = im.getpixel((x, y))
                if p[3]: put(im, x, y, mix(p, HEAD, k))
    return im
save1('cutin_in', [enter(f) for f in range(12)])

# out (once, 8): the current stops (resistors back to cool), then the bridge dissolves from both ends to the centre
def leave(f):
    im = frame([RES_COOL] * 4, GALV[11]); t = f / 7
    for y in range(H):
        for x in range(W):
            if not im.getpixel((x, y))[3]: continue
            if not dith(x, y, min(1, (1 - abs(x - W / 2) / (W / 2) - t * 1.2) * 4 + 0.2)): im.putpixel((x, y), (0, 0, 0, 0))
    return im
save1('cutin_out', [leave(f) for f in range(8)])
save1('cutin_demo', [enter(f) for f in range(12)] + CL + CL + [leave(f) for f in range(8)] + [Image.new('RGBA', (W, H))] * 6)
