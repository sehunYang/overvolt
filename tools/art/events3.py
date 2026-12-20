# Third-priority motions (D17). Deterministic: no random. Same helpers and look as events.py.
#   pick_up       a part is picked up (one-shot): it lifts a few pixels and its shadow shrinks and fades
#   held          a held part (loop): a slow bob above its shadow. Put-down = pick_up played backwards
#   arrive        a part reaches the end of the conveyor (one-shot): it slides in, knocks into the stop,
#                 squashes, kicks up a little dust and settles
#   wire_erase    a wire tile is erased (one-shot): it cracks into metal grit that falls and fades
#   rheo_slide    the rheostat slider is pushed (demo): the code-drawn knob moves, small sparks under it
#   rheo_slide_fx the sparks alone (loop, 16x16), for code that draws and moves the knob itself
# The B-grade tiles (bonus cell, power and order terminals) get their motions when they are drawn.
# Input: assets/px/*_96.png. Output: $ART_OUT/anim/*.png (x4).
import math
from PIL import Image
from fxlib import *

DUST = [(150, 142, 130), (118, 112, 104), (88, 84, 78)]
def shadow(im, cx, cy, rx, ry, a):
    """Soft dark ellipse under a part: two dither rings, alpha a (0..1)."""
    for y in range(int(cy - ry - 1), int(cy + ry + 2)):
        for x in range(int(cx - rx - 1), int(cx + rx + 2)):
            d = math.hypot((x - cx) / rx, (y - cy) / ry)
            if d > 1: continue
            if d > 0.7 and not dith(x, y, a * 0.8): continue   # solid core, dithered rim
            if 0 <= x < im.width and 0 <= y < im.height and not im.getpixel((x, y))[3]:
                im.putpixel((x, y), (4, 4, 5, int(70 + 150 * a)))

# ================= pick up / held
part = small('res_cool_1_96.png'); PW, PH = part.size
TOPP, BOTP = 14, 9
GROUND = TOPP + PH                                       # where the part's feet rest when on the floor
def lifted(h, sh_a, sh_w):
    im = Image.new('RGBA', (PW, PH + TOPP + BOTP))
    shadow(im, PW / 2, GROUND + 1, sh_w, 4, sh_a)
    im.paste(part, (0, TOPP - h), part)
    return im
LIFT = [(0, 1.0, 34), (4, 0.8, 31), (8, 0.62, 28), (11, 0.5, 26), (10, 0.52, 26.5), (10, 0.52, 26.5)]
save('pick_up', [lifted(*v) for v in LIFT])
save('held', [lifted(10 + round(math.sin(2 * math.pi * f / 8)), 0.52 - 0.05 * math.sin(2 * math.pi * f / 8), 26.5 - 0.6 * math.sin(2 * math.pi * f / 8)) for f in range(8)])

# ================= arrive at the conveyor end
cv = small('conveyor_96.png'); CVW, CVH = cv.size
AW_, STOPX = CVW * 3, 10                                 # three belt tiles, the stop on the left
def belt():
    im = Image.new('RGBA', (AW_, CVH))
    for i in range(3): im.paste(cv, (i * CVW, 0), cv)
    for y in range(4, 43):                               # the end stop: a dark iron block
        for x in range(STOPX - 6, STOPX):
            put(im, x, y, MET[1] if x in (STOPX - 6, STOPX - 1) or y in (4, 42) else MET[2])
        put(im, STOPX - 4, y, MET[3] if y % 7 else MET[0])
    return im
py = (CVH - PH) // 2 - 1
SLIDE = [110, 70, 36, 12, 0, 0, 0, 1, 0, 0, 0, 0]          # x of the part's left edge past the stop
SQ = [0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0]                  # squash against the stop (px narrower)
HOP = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]
fr = []
for f in range(len(SLIDE)):
    im = belt(); p = part
    if SQ[f]: p = part.resize((PW - SQ[f] * 2, PH + SQ[f]), Image.NEAREST)
    x = STOPX + SLIDE[f]
    im.paste(p, (x, py - HOP[f] - SQ[f] // 2), p)
    if f >= 4:                                           # knock: a white tick at the contact and grit puffs
        a = (f - 4) / 7
        if f == 4:
            for y in range(py + 8, py + 18, 2): put(im, STOPX, y, HEAD)
        for i in range(5):
            ang = math.radians(-150 + i * 30); r = 2 + a * 10
            gx = STOPX + 3 + math.cos(ang) * r * 0.6 + a * 4; gy = py + PH - 4 + math.sin(ang) * r * 0.7 + a * a * 6
            if dith(gx, gy, smoke_keep(a)): put(im, gx, gy, DUST[i % 3]); put(im, gx + 1, gy, DUST[(i + 1) % 3])
    fr.append(im)
save('arrive', fr)

# ================= wire erase: the tile cracks into metal grit
WT = 96; WY = 11; WH = 40
def wire_bits():
    """The wire's pixels grouped into 2x2 grit chunks with their colours."""
    tile = wire_tile(WT, WH, WY); bits = []
    for x in range(0, WT, 2):
        for y in range(WY, WY + 5, 2):
            cols = [tile.getpixel((x + dx, y + dy)) for dx in (0, 1) for dy in (0, 1) if y + dy < WY + 5]
            bits.append((x, y, cols))
    return tile, bits
tile, bits = wire_bits()
NF, FADE0 = 24, 9                                       # fall and pile up first, then the pile fades slowly
fr = []
for f in range(NF):
    im = Image.new('RGBA', (WT, WH))
    fade = max(0.0, (f - FADE0) / (NF - 1 - FADE0))     # 0 -> 1 over the second half
    for i, (x, y, cols) in enumerate(bits):
        h = (i * 37 + x * 13) % 17 / 16                     # per-chunk spread
        start = abs(x - WT / 2) / (WT / 2) * 2            # cracks run out from the middle
        t = f - start
        if t <= 0:                                        # still whole: crack lines appear first
            for k, c in enumerate(cols):
                put(im, x + k // 2, y + k % 2, c[:3] if not (f >= 1 and x % 12 == 6 and k < 2) else MET[0])
            continue
        vx = (h - 0.5) * 1.2 + (x - WT / 2) * 0.01
        rest = WY + 6 + int(((i * 61 + x * 17) % 23) / 23 * 4 + ((i * 7 + x * 5) % 13) / 13 * 4)   # scattered low heap below the old wire
        land = (0.8 + h * 0.6 + math.sqrt((0.8 + h * 0.6) ** 2 + 4 * 0.36 * (rest - y))) / (2 * 0.36)
        tt = min(t, land)                                 # once landed it stays put
        gx = x + vx * tt; gy = min(rest, y - (0.8 + h * 0.6) * tt + 0.36 * tt * tt)
        if ((i * 53 + x * 7) % 29) / 29 < fade ** 0.7: continue   # the heap thins grain by grain, slowly
        landed = t >= land
        c = mix(cols[1][:3], DUST[0], 0.3) if not landed else mix(cols[1][:3], DUST[i % 2], 0.6 + 0.4 * fade)
        size = 2 if (not landed or i % 3 == 0) and fade < 0.5 else 1   # most chunks settle as grains, a few stay chunky
        for dx in range(size):
            for dy in range(size): put(im, gx + dx, gy + dy, c if dy == 0 else mix(c, MET[0], 0.4))
        if landed and ((i * 41 + x) % 31) / 31 >= fade ** 0.6:   # a chunk breaks into a second grain beside it
            put(im, gx + (1 if h > 0.5 else -1) * (1 + i % 2), gy - (i % 3 == 1), mix(c, DUST[2], 0.35))
    fr.append(im)
save('wire_erase', fr)

# ================= rheostat slider: knob (code draws it in game) with small sparks at the contact
rh = small('rheostat_96.png'); RW, RH = rh.size
RT = 14
def knob(im, x, y0):
    for y in range(y0, y0 + 11):                         # iron block that clasps the rod, lit top-left
        for dx in range(-5, 6):
            edge = dx in (-5, 5) or y in (y0, y0 + 10)
            c = MET[0] if edge else MET[4] if (dx == -4 or y == y0 + 1) else MET[3] if dx < 0 and y < y0 + 5 else MET[2] if dx < 3 else MET[1]
            put(im, x + dx, y, c)
    for y in (y0 + 4, y0 + 5): put(im, x - 5, y, MET[0]); put(im, x + 5, y, MET[0])   # the rod runs through
    put(im, x - 2, y0 + 3, (190, 188, 184)); put(im, x - 1, y0 + 3, MET[4])         # glint
    for y in range(y0 + 11, y0 + 15):                    # spring finger down to the windings
        put(im, x - 1, y, MET[0]); put(im, x, y, MET[4] if y % 2 else MET[3]); put(im, x + 1, y, MET[0])
def contact_fx(im, x, y, f):
    if f % 3 == 0:
        for dx, dy in [(0, 0), (1, 0), (0, -1)]: put(im, x + dx, y + dy, HEAD)
    burst(im, x, y, f % 4 + 1, 4, f, spread=(-175, -5), sp0=1.5, grav=0.32, life0=3)
    burst(im, x, y, (f + 2) % 4 + 1, 3, f + 5, spread=(-160, -20), sp0=1.2, grav=0.3, life0=3)
KX = [28 + round(38 * (0.5 - 0.5 * math.cos(math.pi * f / 11))) for f in range(12)]
KX = KX + KX[::-1]
fr = []
for f, x in enumerate(KX):
    im = Image.new('RGBA', (RW, RH + RT)); im.paste(rh, (0, RT), rh)
    knob(im, x, RT - 2)
    moving = 0 < f < len(KX) - 1 and KX[f] != KX[f - 1]
    if moving: contact_fx(im, x, RT + 13, f)
    fr.append(im)
save('rheo_slide', fr)
fr = []
for f in range(6):
    im = Image.new('RGBA', (16, 16)); contact_fx(im, 8, 10, f); fr.append(im)
save('rheo_slide_fx', fr)
