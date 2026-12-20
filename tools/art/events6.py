# Arcade board pieces (D12, 4.1): bonus tile (gold contact plate), power terminal (battery in an edge socket that
# drains, recharges on a clear, dies and moves) and order port (the socket an order's load plugs into, with a
# deadline). Deterministic: no random. Output: $ART_OUT/anim/*.png (x4). Needs events5.py run first (life_bar).
import math, colorsys
from PIL import Image
from fxlib import *

YE = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
def hsv(p): return colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
def isgold(p):
    h, s_, v = hsv(p); return p[3] and 0.08 < h < 0.18 and s_ > 0.35 and v > 0.3
def blank(): return Image.new('RGBA', (96, 96))
def tint(im, pts, src, col, k):
    for x, y in pts: put(im, x, y, mix(src.getpixel((x, y)), col, k))

# ---- shared: warning square, rise from the floor, sink into it (same as the red special tiles, other colour)
SQ = [(x, 6) for x in range(6, 90)] + [(89, y) for y in range(6, 90)] + [(x, 89) for x in range(89, 5, -1)] + [(6, y) for y in range(89, 5, -1)]
def dashes(im, f, c1, c0):
    for i, (x, y) in enumerate(SQ):
        if (i + f * 2) % 10 < 6:
            put(im, x, y, c1)
            put(im, x + (1 if x == 6 else -1 if x == 89 else 0), y + (1 if y == 6 else -1 if y == 89 else 0), c0)
def chevron_icon(im, on):
    for j in range(3):                                       # three small chevrons pointing up
        for k in range(-8, 9):
            y = 36 + j * 8 + abs(k) * 0.6
            if on or k % 2 == 0: put(im, 48 + k, y, YE[3] if on else YE[1]); put(im, 48 + k, y + 1, YE[2] if on else YE[0])
def rise(tile, glow, pal):
    out = []
    for f in range(10):
        im = blank(); t = (f + 1) / 7
        for y in range(96):
            for x in range(96):
                d = max(abs(x - 47.5), abs(y - 47.5)) / 48
                if d < t - 0.12: put(im, x, y, tile.getpixel((x, y)))
                elif d < t and f < 7: put(im, x, y, HEAD if t - d < 0.05 else pal[4] if t - d < 0.09 else pal[3])
        if f >= 7: tint(im, glow, tile, HEAD, [0.4, 0.2, 0.0][f - 7])
        if f >= 3:
            age = (f - 3) / 7
            for cx_, cy_ in ((48, 2), (48, 93), (2, 48), (93, 48)):
                if dith(cx_ + f, cy_, 1 - age): put(im, cx_ + (cx_ - 48) * age * 0.05, cy_ + (cy_ - 48) * age * 0.05, SMOKE[1])
        out.append(im)
    return out
def sink(tile, glow, dark=(40, 34, 26)):
    out = []
    for f in range(12):
        im = tile.copy(); tint(im, glow, tile, dark, min(1, f / 4) * 0.7)
        if f >= 4:
            t = (f - 4) / 7
            for y in range(96):
                for x in range(96):
                    edge = 1 - max(abs(x - 47.5), abs(y - 47.5)) / 48
                    if edge < t * 1.05 or not dith(x, y, min(1, (edge - t) * 6 + 0.2)): im.putpixel((x, y), (0, 0, 0, 0))
                    elif edge < t + 0.08: put(im, x, y, mix(im.getpixel((x, y)), (30, 28, 28), 0.6))
            for i in range(8):
                a = (i * 47) % 96; side = i % 4
                gx, gy = [(a, 4 + t * 30), (a, 92 - t * 30), (4 + t * 30, a), (92 - t * 30, a)][side]
                if dith(gx, gy, 1 - t): put(im, gx, gy, MET[3] if i % 2 else MET[2])
        out.append(im)
    return out
def motes(im, f, n, x0, x1, y0, rise_, f0, life, pal=YE):
    for i in range(n):
        a = (f - f0 - i % 3) / life
        if 0 <= a < 1:
            mx = x0 + (i * 37) % (x1 - x0); my = y0 - (i * 13) % 12 - a * rise_ * (0.7 + i % 4 * 0.15)
            if (i + f) % 3: put(im, mx, my, pal[4] if a < 0.4 else pal[3] if a < 0.75 else pal[1])

# ================= BONUS TILE: gold contact plate with chevrons; +150 when current runs over it at a clear
bn = small('bonus_96.png')
gold = [(x, y) for y in range(96) for x in range(96) if isgold(bn.getpixel((x, y)))]
def bonus_at(f, N, flow=0.0):
    """Idle: a slow wave rises up the plate (the chevrons point up) and a glint crosses it once a loop.
    flow > 0: current over the tile, the wave runs fast and the plate brightens."""
    im = bn.copy()
    for x, y in gold:
        p = bn.getpixel((x, y))
        w = 0.5 + 0.5 * math.sin(y * 0.2 + 2 * math.pi * f / N * (3 if flow else 1))
        k = (0.10 + 0.35 * flow) * w
        g = (x + y) - (f / N) * 260 + 40                  # the glint: a diagonal band crossing top-left to bottom-right
        if -3 < g < 3 and not flow: k = max(k, 0.55 - abs(g) * 0.12)
        put(im, x, y, mix(p, HEAD if k > 0.4 else YE[4], k))
    return im
BI = [bonus_at(f, 16) for f in range(16)]
save('bonus_idle', BI)
rim = [(x, y) for x, y in gold if any(not isgold(bn.getpixel((min(95, max(0, x + a)), min(95, max(0, y + b))))) for a, b in ((2, 0), (-2, 0), (0, 2), (0, -2)))]
rim = [(x, y) for x, y in rim if max(abs(x - 47.5), abs(y - 47.5)) > 33]          # outer rim only, not chevron edges
def bonus_flow(f, N=12):
    im = bonus_at(f, N, 1.0)
    for i, (x, y) in enumerate(sorted(rim, key=lambda p: math.atan2(p[1] - 47.5, p[0] - 47.5))):
        if (i - f * 6) % 40 < 10: put(im, x, y, HEAD)   # bright runs chase round the rim
        else: put(im, x, y, YE[4])
    for x in range(0, 96, 2):                              # a soft gold halo just outside the plate
        for y in (1, 94):
            if dith(x + f, y, 0.4): put(im, x, y, YE[2])
    return im
save('bonus_flow', [bonus_flow(f) for f in range(12)])
# award at the clear: the plate flashes, a gold ring opens outward, motes rise (the +150 is drawn by the code)
fr = []
for f in range(12):
    im = bn.copy(); k = [0.85, 0.65, 0.45, 0.3, 0.2, 0.12, 0.06, 0, 0, 0, 0, 0][f]
    tint(im, gold, bn, HEAD, k)
    r = 20 + f * 5
    if f < 8:
        for a in range(0, 360, 3):
            x = 47.5 + math.cos(math.radians(a)) * r; y = 47.5 + math.sin(math.radians(a)) * r
            if dith(x, y, 1 - f / 8): put(im, x, y, HEAD if f < 3 else YE[3])
    motes(im, f, 14, 14, 82, 40, 30, 1, 8)
    fr.append(im)
save('bonus_award', fr)
def bonus_warn(f):
    im = blank(); on = (f // 2) % 2 == 0 if f < 8 else f % 2 == 0
    dashes(im, f, YE[3] if on else YE[1], YE[2] if on else YE[0]); chevron_icon(im, on); return im
save('bonus_warn', [bonus_warn(f) for f in range(16)])
BA, BV = rise(bn, gold, YE), sink(bn, gold)
save('bonus_appear', BA); save('bonus_vanish', BV)
LB = frames_of('life_bar', 96)
seq = [bonus_warn(f) for f in range(16)] + BA
for g in range(11):
    for k in range(2):
        im = (bonus_flow(g * 2 + k) if 6 <= g < 8 else BI[(g * 2 + k) % 16]).copy(); im.alpha_composite(LB[g]); seq.append(im)
    if g == 7: seq += frames_of('bonus_award', 96)
seq += BV + [blank()] * 4
save('bonus_demo', seq)

# ================= POWER TERMINAL: a battery in an edge socket, five charge lamps; drains, recharges, dies, moves
pt = small('power_terminal_96.png')
LAMPS = [(21, 27), (33, 39), (45, 51), (57, 62), (68, 74)]; LY = (79, 85)
band = [(x, y) for y in range(28, 60) for x in range(55, 70) if isgold(pt.getpixel((x, y)))]
body = [(x, y) for y in range(30, 58) for x in range(17, 73) if pt.getpixel((x, y))[3] and (x, y) not in set(band)]
def lamp(im, i, col, glow=True):
    x0, x1 = LAMPS[i]
    for y in range(LY[0], LY[1] + 1):
        for x in range(x0, x1 + 1):
            edge = x in (x0, x1) or y in LY
            put(im, x, y, mix(col, (0, 0, 0), 0.35) if edge else col)
    put(im, x0 + 1, LY[0] + 1, HEAD if glow else mix(col, HEAD, 0.4))  # glass glint, upper left
    if glow:                                                           # light spills onto the rim above
        for x in range(x0, x1 + 1):
            if dith(x, LY[0] - 2, 0.5): put(im, x, LY[0] - 2, mix(pt.getpixel((x, LY[0] - 2)), col, 0.35))
def power_at(charge, f=0, N=12, lowblink=True):
    """charge: lit lamps 0..5. The band breathes like the battery; one lamp left goes red and blinks."""
    im = pt.copy(); b = 0.5 - 0.5 * math.cos(2 * math.pi * f / N)
    if charge > 0:
        for x, y in band: put(im, x, y, mix(pt.getpixel((x, y)), HEAD if charge >= 3 else YE[4], (0.15 + 0.3 * b) * min(1, charge / 3)))
    else:
        for x, y in band: put(im, x, y, mix(pt.getpixel((x, y)), (70, 60, 44), 0.75))
    for i in range(5):
        if i < charge:
            if charge == 1: lamp(im, i, RED[3] if not lowblink or (f // 2) % 2 == 0 else RED[1], not lowblink or (f // 2) % 2 == 0)
            else: lamp(im, i, YEL if i < charge - 1 or b > 0.3 else AMB)
    return im
save('power_gauge', [power_at(c, 6, lowblink=False) for c in range(6)])   # frame c = c lamps lit (code picks by charge)
save('power_idle', [power_at(5, f) for f in range(12)])
save('power_low', [power_at(1, f, 8) for f in range(8)])
# recharge at a clear (+30%): a gold pulse runs in along both contact bars to the band, then lamps fill one by one
fr = []
for f in range(14):
    lit = 2 if f < 6 else min(4, 2 + (f - 4) // 3)          # 2 -> 4 lamps (about +30%)
    im = power_at(lit, f)
    if f < 6:
        t = f / 5
        for side in (0, 1):
            x = (2 + t * 15) if side == 0 else (93 - t * 20)
            for dx in range(-2, 3): put(im, x + dx, 46, HEAD if dx == 0 else YE[3]); put(im, x + dx, 45, YE[2])
    if 4 <= f < 9: tint(im, band, pt, HEAD, 0.7 - (f - 4) * 0.12)
    if f >= 6 and (f - 6) % 3 == 0 and lit <= 4:             # the newly lit lamp flashes
        x0, x1 = LAMPS[lit - 1]
        for x in range(x0 - 1, x1 + 2): put(im, x, LY[0] - 1, HEAD); put(im, x, LY[1] + 1, YE[3])
    motes(im, f, 6, 22, 74, 76, 14, 7, 6)
    fr.append(im)
save('power_recharge', fr)
# dead: the red lamp gives a last blink, the band and body go dark, a wisp of smoke from the + cap; holds dark
fr = []
for f in range(14):
    if f < 4: im = power_at(1, f * 2, 8)
    else:
        im = power_at(0); t = min(1, (f - 4) / 4)
        for x, y in body: put(im, x, y, mix(pt.getpixel((x, y)), (22, 20, 20), 0.35 * t))
        if f == 4:
            for x in range(LAMPS[0][0], LAMPS[0][1] + 1): put(im, x, LY[0] + 3, RED[4])
        puff(im, 76, 36 - (f - 4) * 1.6, 3 + (f - 4) * 0.4, (f - 4) / 10, f)
    fr.append(im)
save('power_dead', fr)
dead_tile = fr[-1].copy()
glow_pt = band + [(x, y) for x0, x1 in LAMPS for x in range(x0, x1 + 1) for y in range(LY[0], LY[1] + 1)]
save('power_appear', rise(power_at(5), glow_pt, YE))
save('power_vanish', sink(dead_tile, []))
seq = frames_of('power_appear', 96)
for c in (5, 4, 3, 2):
    seq += [power_at(c, f) for f in range(6)]
seq += frames_of('power_recharge', 96) + [power_at(4, f) for f in range(6)] + [power_at(3, f) for f in range(6)] + [power_at(2, f) for f in range(6)]
seq += [power_at(1, f, 8) for f in range(8)] * 2 + frames_of('power_dead', 96) + frames_of('power_vanish', 96) + [blank()] * 6
save('power_demo', seq)

# ================= ORDER PORT: the socket an order's target load plugs into; signal lamp + deadline strip
op = small('order_port_96.png')
LC = (48, 9); STRIP = (32, 62, 83, 87)                   # signal lamp centre; deadline strip x0, x1, y0, y1
BAY = (15, 19, 80, 73)
def sig(im, col, k=1.0, halo=True):
    cx, cy = LC
    for y in range(cy - 5, cy + 6):
        for x in range(cx - 5, cx + 6):
            d = math.hypot(x - cx, y - cy)
            if d < 4.6: put(im, x, y, mix(op.getpixel((x, y)), col, k * (1 if d < 3 else 0.7)))
    put(im, cx - 2, cy - 2, mix(col, HEAD, 0.7))
    if halo:
        for a in range(0, 360, 20):
            x = cx + math.cos(math.radians(a)) * 7.5; y = cy + math.sin(math.radians(a)) * 7.5
            if dith(x, y, 0.5 * k): put(im, x, y, mix(op.getpixel((int(x), int(y))), col, 0.4))
def strip(im, frac, col):
    x0, x1, y0, y1 = STRIP; xe = x0 + (x1 - x0) * frac
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if x < xe: put(im, x, y, mix(col, HEAD, 0.3) if y == y0 else mix(col, (0, 0, 0), 0.3) if y == y1 else col)
def order_at(f, N=12):
    im = op.copy(); b = 0.5 - 0.5 * math.cos(2 * math.pi * f / N); sig(im, YE[3], 0.45 + 0.4 * b, b > 0.5); return im
save('order_idle', [order_at(f) for f in range(12)])
def timer(g, f=0):
    """g = tenths of the deadline gone (0..10). Gold strip shrinks; the last 20% is red and the lamp blinks red."""
    left = 1 - g / 10
    if left > 0.2: im = order_at(f); strip(im, left, YEL)
    else:
        im = op.copy(); on = f % 2 == 0
        sig(im, RED[3] if on else RED[1], 1 if on else 0.6, on); strip(im, left, RED[3] if on else RED[2])
    return im
save('order_timer', [timer(g) for g in range(11)])
save('order_urgent', [timer(9, f) for f in range(8)])
# a new order arrives: the lamp flashes, a gold scan sweeps down the empty bay, the strip fills up
fr = []
for f in range(12):
    im = op.copy(); sig(im, HEAD if f < 2 else YE[3], 1 if f < 6 else 0.7)
    if 1 <= f < 9:
        sy = BAY[1] + (BAY[3] - BAY[1]) * (f - 1) / 7
        for x in range(BAY[0] + 4, BAY[2] - 4):
            for dy, c in ((0, YE[3]), (-1, YE[2]), (-2, YE[1])):
                if dith(x, sy + dy, 1 if dy == 0 else 0.5): put(im, x, sy + dy, c)
    if f >= 4: strip(im, min(1, (f - 4) / 5), YEL)
    fr.append(im)
save('order_arrive', fr)
# done: lamp and contacts flash gold, sparks at both jaws, motes; the bay settles dark again
fr = []
for f in range(12):
    im = op.copy(); k = [1, 0.9, 0.7, 0.5, 0.35, 0.2, 0.1, 0, 0, 0, 0, 0][f]
    sig(im, HEAD if f < 3 else YE[3], max(0.4, k))
    for x in list(range(0, 18)) + list(range(78, 96)):     # the contact bars light up gold and cool down
        for y in range(43, 54):
            p = op.getpixel((x, y))
            if lum(p) > 70: put(im, x, y, mix(p, HEAD if k > 0.6 else YEL, k * 0.8))
    if f >= 1:
        burst(im, 22, 47, f - 1, 4, 5, spread=(-200, -100), sp0=1.2, grav=0.25, life0=3)
        burst(im, 74, 47, f - 1, 4, 9, spread=(-80, 20), sp0=1.2, grav=0.25, life0=3)
    if f < 7:
        for x in range(BAY[0] + 2, BAY[2] - 2):
            for y in (BAY[1] + 1, BAY[3] - 1):
                if dith(x, y, k): put(im, x, y, YE[3])
    motes(im, f, 10, 20, 76, 66, 26, 2, 8)
    fr.append(im)
save('order_done', fr)
# missed: the lamp goes red, a red X flashes across the bay, a small jolt; then the lamp is dark for the swap
SHAKE = [0, -2, 2, -1, 1, 0, 0, 0, 0, 0, 0, 0]
fr = []
for f, dx in enumerate(SHAKE):
    im = op.copy(); on = f in (0, 1, 3, 4, 6)
    sig(im, RED[3] if on else RED[1], 1 if f < 8 else 0.3, on)
    if on:
        cx, cy = 47, 46
        for k in range(-16, 17):
            for w in (0, 1):
                put(im, cx + k + w, cy + k, RED[3] if abs(k) < 13 else RED[2]); put(im, cx + k + w, cy - k, RED[3] if abs(k) < 13 else RED[2])
    o = blank(); o.paste(im, (dx, 0), im); fr.append(o)
save('order_miss', fr)
# demo: the port with a bulb as the order's load: arrive -> bulb in, timer running -> done (bulb lit) ; then miss
bo, bl = small('bulb_off_96.png'), small('bulb_1_96.png')
def with_load(im, lb, oy):
    o = im.copy(); o.alpha_composite(lb, (0, 48 - oy)); return o
BOY, BLY = 45, 50                                         # lead centre rows of the off and lit bulb sprites
seq = frames_of('order_arrive', 96)
for g in range(0, 8):
    for k in range(2): seq.append(with_load(timer(g, k), bo, BOY))
seq += [with_load(fm, bl if i >= 1 else bo, BLY if i >= 1 else BOY) for i, fm in enumerate(frames_of('order_done', 96))]
seq += [order_at(f) for f in range(6)] + frames_of('order_arrive', 96)
for g in range(0, 11):
    for k in range(2): seq.append(timer(g, k))
seq += frames_of('order_miss', 96) + [order_at(0)] * 4
save('order_demo', seq)
