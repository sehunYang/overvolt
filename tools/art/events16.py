# Game-over (overload 100 %) blast pieces. Deterministic: no random.
#   overload_blast (24)  the big blast over the board centre when the overload gauge fills: white core, a lumpy
#                        fireball that swells to about 3 cells, three side lobes, a shock ring, metal debris thrown
#                        in arcs, spark bursts, then a wide smoke cloud that rises, spreads and thins (once).
#                        Same look as the cell explosion (events.py `explode`), drawn large. 320x320 dots, saved x4.
#   ember_fall (12)      after the blackout: ash flakes and glowing embers drifting down over the dark board (loop),
#                        320x200 dots, tiles side by side.
# The screen flash, shake, the chain of small explosions on each part, the lamp blackout and the charred board are
# done by code with sheets that already exist (explode, lamp_blackout, char()).
from PIL import Image
from fxlib import *
E = 320; CX, CY = 160, 176
SOOT = [(104, 99, 94), (80, 76, 72), (60, 57, 54), (42, 40, 38)]     # darker smoke than a part's: burnt insulation
LOBES = [(-40, 12, 0.62, 2), (40, 18, 0.58, 3), (4, -36, 0.6, 3), (0, 0, 1.0, 0)]   # dx, dy, size, delay (side lobes under the main ball)
RAD = [16, 34, 52, 66, 76, 82, 86, 88, 89, 89, 88, 86, 83, 79, 74, 68, 61, 53]
def fireball(im, f):
    for lx, ly, k, dl in LOBES:
        g = f - dl
        if g < 0 or g >= len(RAD): continue
        R = RAD[g] * k; cov = 1 if g < 9 else 1 - (g - 8) / 10
        if k < 1: g += 3                                          # side lobes burn cooler: no white core of their own
        cx, cy = CX + lx, CY + ly
        for y in range(int(cy - R * 1.25) - 2, int(cy + R * 1.25) + 2):
            for x in range(int(cx - R * 1.25) - 2, int(cx + R * 1.25) + 2):
                dx, dy = x - cx, (y - cy) * 1.08
                ang = math.atan2(dy, dx)
                rr = R * (1 + 0.08 * math.sin(3 * ang + 1.3 + g * 0.4) + 0.06 * math.sin(7 * ang - g * 0.7) + 0.04 * math.sin(13 * ang + 2))
                d = math.hypot(dx, dy) / max(rr, 1)
                if d > 1 or not dith(x, y, cov): continue
                if g <= 1: c = HEAD if d < 0.75 else HOT
                elif g <= 5: c = HEAD if d < 0.32 - g * 0.04 else HOT if d < 0.55 else YEL if d < 0.76 else RED[3] if d < 0.9 else RED[2]
                elif g <= 11: c = HOT if d < 0.12 else YEL if d < 0.3 else RED[3] if d < 0.55 else RED[2] if d < 0.8 else RED[1]
                else: c = RED[3] if d < 0.25 else RED[2] if d < 0.6 else RED[1] if d < 0.85 else RED[0]
                put(im, x, y, c)
def frame(f):
    im = Image.new('RGBA', (E, E))
    for i in range(18):                                           # sooty smoke under the fire, from frame 4
        age = (f - 4 - (i % 5)) / 34
        if 0 <= age < 1:
            ox = ((i * 41) % 71) - 35; oy = ((i * 23) % 23) - 8
            puff(im, CX + ox * (0.9 + age * 2.6), CY + oy - age ** 1.1 * (64 + (i * 13) % 36), 16 + 40 * math.sqrt(age), age, f, pal=SOOT)
    fireball(im, f)
    if 1 <= f <= 8:                                               # shock ring
        r = 30 + f * 17
        for a in range(0, 360, 2):
            x = CX + math.cos(math.radians(a)) * r; y = CY + math.sin(math.radians(a)) * r * 0.8
            if f <= 4 or a % 4 == 0:
                put(im, x, y, HEAD if f <= 2 else HOT if f <= 4 else AMB)
                if f <= 3: put(im, x + 1, y, HOT)
    for i in range(30):                                           # debris
        if f < 1 or f > 22: continue
        a = math.radians(-178 + i * 6.1 + (i * 37) % 9)
        sp = 4.5 + (i * 13) % 9 * 0.45; t = f
        x = CX + math.cos(a) * sp * t; y = CY + math.sin(a) * sp * t + 0.42 * t * t
        c = MET[3] if i % 3 else MET[4]
        put(im, x, y, c); put(im, x + 1, y, MET[1]); put(im, x, y + 1, MET[1]); put(im, x + 1, y + 1, MET[2])
        if f < 8: put(im, x - math.cos(a) * 2, y - math.sin(a) * 2, YEL); put(im, x - math.cos(a) * 3, y - math.sin(a) * 3, AMB)
    burst(im, CX, CY - 6, f, 26, 11, spread=(-180, 0), sp0=4.2, grav=0.38, life0=8)
    for k, (bx, by, d) in enumerate(((-60, 14, 3), (58, 20, 4), (-20, -36, 6), (30, -30, 7))):
        if f >= d: burst(im, CX + bx, CY + by, f - d, 9, k + 3, spread=(-170, -10), sp0=2.6, life0=6)
    return im
fr = [frame(f) for f in range(44)]
KEEP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 21, 24, 27, 30, 33, 36, 39, 43]
save('overload_blast', [fr[i] for i in KEEP])
# ---- embers and ash after the blackout
EW, EH = 320, 200
def embers(f):
    im = Image.new('RGBA', (EW, EH))
    for i in range(34):
        x0 = (i * 97) % EW; ph = (i * 53) % 200
        y = (ph + f * (4 + i % 3) * 200 / 12 / (4 + i % 3) * (1 + i % 3) / 2) % EH
        x = x0 + 3 * math.sin((y + i * 11) / 23)
        glow = i % 4 == 0
        if glow:
            t = (math.sin((f / 12) * 2 * math.pi * (1 + i % 2) + i) + 1) / 2
            put(im, x, y, mix(RED[2], HOT, t)); put(im, x + 1, y, mix(RED[1], RED[3], t))
        else:
            put(im, x, y, (58, 55, 52) if i % 3 else (84, 80, 76))
            if i % 5 == 0: put(im, x + 1, y + 1, (40, 38, 36))
    return im
save('ember_fall', [embers(f) for f in range(12)])
