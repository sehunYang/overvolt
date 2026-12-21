# Ceiling lamp and conveyor discard (game screen). Deterministic: no random.
#   lamp_ceiling.png      Codex lamp (prompts/c/lamp_common.txt + lamp.txt), 176 dots wide, saved x4. Light on.
#   lamp_ceiling_off.png  same lamp, bulb and lit underside dark (blackout).
#   lamp_blackout (12)    blackout entry: flicker 2-3 times, then off. BEAM gives the beam strength per frame for the code.
#   lamp_dust (16, 1x)    dust motes drifting in the beam (the beam itself is the code's light hole); loops.
#   belt_discard (28)     a part whose fuse ran out at the left end of the belt: blinks red faster and faster, pops
#                         (small flash, sparks, smoke, the body chars), it tips over the end of the belt into the ground
#                         bin (the belt stays still: it runs only when a new part arrives from FEED), spins down
#                         shrinking and darkening through the grate, a small spark at the ground.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))

# ---- lamp
src = os.path.join(ROOT, '.art-work', 'gen', 'out', 'lamp_a.png')
subprocess.run([sys.executable, H_ + '/pixelize.py', src, OUT + 'c_lamp.png', '176', '1', '64', 'accent'], check=True)
LAMP = Image.open(OUT + 'c_lamp.png').convert('RGBA')
def warm(p):
    r, g, b = p[:3]; return r > 120 and r - b > 40
GLOW = [(x, y) for y in range(LAMP.height) for x in range(LAMP.width) if LAMP.getpixel((x, y))[3] and warm(LAMP.getpixel((x, y)))]
def lamp_k(k):
    """k = 1 lit, 0 off: warm pixels fade to dark smoked glass / unlit steel."""
    im = LAMP.copy()
    for x, y in GLOW:
        p = LAMP.getpixel((x, y)); l = lum(p); off = (int(l * 0.22 + 18), int(l * 0.2 + 16), int(l * 0.17 + 14))
        put(im, x, y, mix(off, p, k))
    return im
lamp_k(1).resize((LAMP.width * 4, LAMP.height * 4), Image.NEAREST).save(PX + 'c/lamp_ceiling.png')
lamp_k(0).resize((LAMP.width * 4, LAMP.height * 4), Image.NEAREST).save(PX + 'c/lamp_ceiling_off.png')
print('lamp', LAMP.size, 'glow px', len(GLOW))
BEAM = [1, 0.15, 0.9, 0, 0, 0.7, 0.1, 0.35, 0, 0, 0, 0]          # blackout entry, also the beam strength for the code
save('lamp_blackout', [lamp_k(k) for k in BEAM])

# ---- dust in the beam (1x: the beam spans most of the board). Beam: from the shade rim down to the board.
DW, DH = 860, 480                                                 # box under the lamp; beam apex at the top centre
def in_beam(x, y):
    half = 70 + (430 - 70) * (y / DH); return abs(x - DW / 2) < half - 6
MOTES = []
for i in range(90):
    h = (i * 2654435761) & 0xffffffff
    bx, by = (h % 1000) / 1000 * DW, ((h >> 10) % 1000) / 1000 * DH
    MOTES.append((bx, by, 6 + (h >> 20) % 10, 3 + (h >> 24) % 6, ((h >> 4) % 628) / 100, ((h >> 14) % 628) / 100, 1 + (h >> 28) % 2))
def dust(f):
    im = Image.new('RGBA', (DW, DH)); t = 2 * math.pi * f / 16
    for bx, by, ax, ay, p1, p2, k in MOTES:
        x = bx + ax * math.sin(t + p1); y = by + ay * math.sin(k * t + p2)
        if not in_beam(x, y): continue
        a = 0.5 + 0.5 * math.sin(t + p2)                          # motes catch the light and lose it
        fade = 1 - y / DH * 0.6                                   # brighter near the lamp
        c = mix((120, 110, 90), (255, 246, 214), a * fade)
        for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)): put(im, x + dx, y + dy, c)
    return im
sh = Image.new('RGBA', (DW * 16, DH))
for f in range(16): sh.paste(dust(f), (f * DW, 0))
sh.save(OUT + 'anim/lamp_dust.png'); print('lamp_dust', (DW, DH), 16)

# ---- belt discard: bin at the left end of the belt
BIN = small('trash_lamps_96.png')                                # 73x84, lamps painted below
for i_ in range(3): bin_lamp(BIN, i_, 'on' if i_ < 2 else 'off')   # automatic discard spends no lamp
BELT = frames_of('conveyor', 48)                                  # 12 frames 48x50, moves left
PART = small('res_cool_1_96.png')                                 # 96x27
W, H = 73 + 48 * 4 - 8, 96
BX, BY = 0, 6                                                     # bin
LY = BY + 21                                                      # belt top (belt centre ~ bin mouth centre)
X0 = 73 - 8                                                       # belt starts under the bin's right lip
MOUTH = (BX + 14, BY + 12, BX + 59, BY + 56)                       # inside of the bin (opening)
GRATE = (BX + 36, BY + 45)
def scene(belt_f):
    im = Image.new('RGBA', (W, H))
    for i in range(4): im.alpha_composite(BELT[belt_f % 12], (X0 + i * 48, LY))
    im.alpha_composite(BIN, (BX, BY))
    return im
def tint(part, c, k):
    out = part.copy()
    for y in range(part.height):
        for x in range(part.width):
            p = part.getpixel((x, y))
            if p[3]: out.putpixel((x, y), mix(p, c, k) + (255,))
    return out
def charred(part):
    out = part.copy()
    for y in range(part.height):
        for x in range(part.width):
            p = part.getpixel((x, y))
            if p[3] and not (y in range(11, 16) and (x < 14 or x > 81)): out.putpixel((x, y), char(p) + (255,))   # leads stay metal
    return out
PY = LY + 25 - 13                                                 # part lead row on the belt centre
PX0 = X0 + 4                                                      # resting spot: right at the end of the belt
BLINK = [0, .25, 0, .3, 0, .35, .05, .4, .1, .45]                     # red blinks, faster and redder
CH = charred(PART)
def frame(f):
    if f < 10:                                                    # fuse ran out: the part blinks red
        im = scene(0); im.alpha_composite(tint(PART, RED[2], BLINK[f]), (PX0, PY))
        if f % 2 == 1: put(im, PX0 + 48, PY + 26, HEAD); put(im, PX0 + 49, PY + 26, YEL)   # last sputter of the fuse
        return im
    if f < 14:                                                    # pop: flash, sparks, smoke; the body chars
        a = f - 10; im = scene(0)
        im.alpha_composite(tint(PART, HEAD, 0.55) if a == 0 else CH, (PX0, PY))
        burst(im, PX0 + 48, PY + 12, a, 9, 5, spread=(-170, -10), sp0=2.2, grav=0.4)
        if a >= 1: puff(im, PX0 + 50, PY + 6 - a * 2, 4 + a, a / 8, f)
        return im
    def clip(p, x, y):                                            # only what is over the opening shows inside the bin
        out = Image.new('RGBA', (W, H)); out.alpha_composite(p, (int(x), int(y)))
        for yy in range(H):
            for xx in range(min(W, MOUTH[2] + 2)):
                if out.getpixel((xx, yy))[3] and not (MOUTH[0] <= xx < MOUTH[2] and MOUTH[1] <= yy < MOUTH[3]): out.putpixel((xx, yy), (0, 0, 0, 0))
        return out
    if f < 20:                                                    # it tips over the end of the still belt into the opening
        a = f - 14; x = PX0 - (a + 1) * 9; im = scene(0)
        puff(im, PX0 + 50 - a, PY - 2 - a * 2, 8, (4 + a) / 10, f)
        p = CH.copy()
        for yy in range(p.height):                                # what hangs over the opening tips down into shadow
            for xx in range(p.width):
                if p.getpixel((xx, yy))[3] and x + xx < MOUTH[2]: p.putpixel((xx, yy), mix(p.getpixel((xx, yy)), (10, 10, 10), min(0.55, a * 0.1)) + (255,))
        im.alpha_composite(clip(p, x, PY + a // 2) if x < MOUTH[0] else p, (0, 0) if x < MOUTH[0] else (int(x), PY + a // 2))
        return im
    a = f - 20                                                    # spins down through the grate, shrinking, darker
    im = scene(0)
    if a < 6:
        s_ = 0.62 - a * 0.1; ang = 40 * (a + 1)
        p = CH.resize((max(4, int(96 * s_)), max(2, int(27 * s_))), Image.NEAREST).rotate(ang, expand=True, resample=Image.NEAREST)
        p = tint(p, (6, 6, 6), 0.3 + a * 0.12)
        cx, cy = GRATE[0] + (1 - a / 5) * 4, GRATE[1] - (1 - a / 5) * 10
        im.alpha_composite(clip(p, cx - p.width / 2, cy - p.height / 2))
    if a in (5, 6, 7):                                            # spark at the ground
        burst(im, GRATE[0], GRATE[1] + 4, a - 5, 5, 3, spread=(-160, -20), sp0=1.4)
    return im
save('belt_discard', [frame(f) for f in range(28)])
