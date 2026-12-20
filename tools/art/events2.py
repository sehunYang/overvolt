# Second-priority motions (D17). Deterministic: no random. Same helpers and look as events.py.
#   batt_low      battery running low (loop): the yellow band dims and drops out in uneven flickers
#   batt_dead     battery runs flat (one-shot): last flickers, then the band goes dark and stays dark
#   batt_short    short circuit (one-shot, before explode): the body glows red, swells and shakes
#   meter_peg     reading over range (one-shot): the needle slams into the stop, bounces, sparks at the stop
#   meter_peg_fx  the same sparks alone, for code that draws the needle itself
#   galv_balance  Wheatstone balance (one-shot): the needle settles on zero, a light runs round the dial rim
#   cap_pop       charged capacitor shorted (one-shot): flash, big sparks, stripe goes dark, one smoke puff
#   rejected      part dropped where it cannot go (one-shot): red flash and a left-right shake
# Input: assets/px/*_96.png and cap_charge from frames_more.py. Output: $ART_OUT/anim/*.png (x4).
import math, colorsys
from PIL import Image
from fxlib import *

def isband(p):
    if p[3] == 0: return False
    h, s_, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.06 < h < 0.2 and s_ > 0.35
def padded(im, top=0, bottom=0, side=0):
    o = Image.new('RGBA', (im.width + 2 * side, im.height + top + bottom)); o.paste(im, (side, top), im); return o

# ================= battery low / flat
bt = small('batt_c1_96.png'); BW, BH = bt.size
band = [(x, y) for y in range(BH) for x in range(55, 80) if isband(bt.getpixel((x, y)))]
def band_at(k, dead=0.0):
    """k: band brightness 0..1 (1 = as drawn). dead: 0..1 how far the band has gone to dead grey."""
    im = bt.copy()
    for x, y in band:
        p = bt.getpixel((x, y)); l = lum(p)
        grey = (int(l * 0.42 + 18), int(l * 0.40 + 17), int(l * 0.38 + 16))
        c = mix(p, mix(p, (40, 34, 24), 0.7), 1 - k)
        put(im, x, y, mix(c, grey, dead))
    return im
LOW = [0.9, 0.7, 0.75, 0.08, 0.7, 0.65, 0.6, 0.65, 0.05, 0.6, 0.12, 0.65]   # uneven: two short dropouts a loop
save('batt_low', [band_at(k) for k in LOW])
DEAD = [0.7, 0.2, 0.65, 0.1, 0.5, 0.05, 0.3, 0, 0, 0]
fr = [band_at(k, dead=max(0, (i - 5) / 4)) for i, k in enumerate(DEAD)]
save('batt_dead', fr)

# ================= battery short: glows red, swells, shakes (then code plays explode on the cell)
TOP, BOT = 30, 8
bx0, bx1 = 14, 82                                       # body span (leads left alone)
def heat(t, f):
    im = bt.copy()
    for y in range(BH):
        for x in range(bx0, bx1):
            p = bt.getpixel((x, y))
            if not p[3]: continue
            l = lum(p); tgt = RED[min(3, int(l / 64 + t * 0.9))]          # dark red metal, hottest on the lit side
            put(im, x, y, mix(p, tgt, min(1, t * 1.05) * (0.45 + 0.4 * (l / 255))))
            if t > 0.5 and l > 150 and dith(x + f, y, (t - 0.5) * 0.9): put(im, x, y, RED[4] if t < 0.9 else HOT)
    for y in range(BH):                                  # leads warm up too, fading out with distance from the body
        for x in list(range(0, bx0)) + list(range(bx1, BW)):
            p = bt.getpixel((x, y))
            if not p[3]: continue
            d = bx0 - x if x < bx0 else x - bx1 + 1
            w = t * max(0.0, 1 - d / 14) ** 1.3
            w = round(w * 6) / 6                          # stepped, pixel-art bands rather than a smooth ramp
            if w <= 0: continue
            l = lum(p); put(im, x, y, mix(p, RED[3] if l > 120 else RED[1], w * 0.85))
            if t > 0.7 and d <= 2 and l > 120 and dith(x + f, y, t - 0.6): put(im, x, y, RED[4])
    sw = 1 + 0.12 * t * t                                # swell the body vertically about its centre line
    body = im.crop((bx0, 0, bx1, BH)); nh = int(round(BH * sw))
    body = body.resize((bx1 - bx0, nh), Image.NEAREST)
    o = Image.new('RGBA', (BW, BH + TOP + BOT))
    lead = im.copy()
    for y in range(BH):
        for x in range(bx0, bx1): lead.putpixel((x, y), (0, 0, 0, 0))
    o.paste(lead, (0, TOP), lead)
    dx = [0, 1, -1, 1, 0, -1, 1, -1, 1, 0][f % 10] if t > 0.3 else 0
    o.paste(body, (bx0 + dx, TOP - (nh - BH) // 2), body)
    return o
fr = []
for f in range(10):
    t = min(1, f / 7); im = heat(t, f)
    if f >= 4:                                          # thin smoke and sparks at the + cap as it boils
        puff(im, 80, TOP + 6 - (f - 4) * 2.5, 3 + (f - 4) * 0.6, (f - 4) / 10, f)
    if f >= 6: burst(im, 84, TOP + 10, f - 6, 5, f, spread=(-160, -20), sp0=1.6, grav=0.3)
    fr.append(im)
save('batt_short', fr)

# ================= meter needle (same drawing as frames.py)
mb = small('meter_nn_1_96.png'); PX0, PY0 = 48, 37
hub = {(x, y): mb.getpixel((x, y)) for x in range(PX0 - 3, PX0 + 4) for y in range(PY0 - 3, PY0 + 4)}
ND, NH, NT = (38, 36, 34), (92, 88, 82), (170, 40, 30)
def needle(im, a):
    r = math.radians(a)
    for t in range(0, 19 * 4):
        d = t / 4; x = round(PX0 + math.sin(r) * d); y = round(PY0 - math.cos(r) * d)
        put(im, x, y, NT if d > 15 else ND)
        if d < 13: put(im, x - 1, y, NH)
    for (x, y), c in hub.items():
        if (x - PX0) ** 2 + (y - PY0) ** 2 <= 5: im.putpixel((x, y), c)
STOP = 72
tip = lambda a: (PX0 + math.sin(math.radians(a)) * 18, PY0 - math.cos(math.radians(a)) * 18)
PEG = [40, 62, 72, 61, 72, 67, 72, 70, 72, 72, 72]         # slams in, bounces twice, pinned
def peg_fx(im, f):
    sx, sy = tip(STOP); sx += 1
    if f in (2, 4):                                      # each hit: a white tick at the stop and sparks
        for dx, dy in [(0, 0), (1, 0), (0, -1), (1, -1)]: put(im, sx + dx, sy + dy, HEAD)
    if f >= 2: burst(im, sx, sy, f - 2, 7, 3, spread=(-120, 10), sp0=1.6, grav=0.3, life0=4)
    if f >= 4: burst(im, sx, sy, f - 4, 4, 9, spread=(-100, 0), sp0=1.2, grav=0.3, life0=3)
fr = []
for f, a in enumerate(PEG):
    im = mb.copy(); needle(im, a); peg_fx(im, f); fr.append(im)
save('meter_peg', fr)
fr = []
for f in range(len(PEG)):
    im = Image.new('RGBA', mb.size); peg_fx(im, f); fr.append(im)
save('meter_peg_fx', fr)

# ================= galvanometer balance: damped swing onto zero, then a light runs round the dial rim
face = {(x, y) for y in range(mb.height) for x in range(mb.width) if mb.getpixel((x, y))[3] and lum(mb.getpixel((x, y))) > 150}
fy0, fy1 = 13, 40
face = {(x, y) for x, y in face if fy0 <= y <= fy1 and 28 <= x <= 68}
fcx = sum(x for x, _ in face) / len(face); fcy = sum(y for _, y in face) / len(face)
RMAX = [0.0] * 72                                       # outer edge of the dial face per 5 degrees
for x, y in face:
    b = int((math.degrees(math.atan2(y - fcy, x - fcx)) % 360) / 5); RMAX[b] = max(RMAX[b], math.hypot(x - fcx, y - fcy))
rim = [(x, y) for y in range(mb.height) for x in range(mb.width) if mb.getpixel((x, y))[3]
       and RMAX[int((math.degrees(math.atan2(y - fcy, x - fcx)) % 360) / 5)] + 0.6
       <= math.hypot(x - fcx, y - fcy) <= RMAX[int((math.degrees(math.atan2(y - fcy, x - fcx)) % 360) / 5)] + 2.2]
SW = [-24, 16, -9, 5, -2, 0, 0, 0, 0, 0, 0, 0]
fr = []
for f, a in enumerate(SW):
    im = mb.copy()
    if f >= 5:                                          # rim light: a bright head runs round once, then a soft glow
        u = (f - 5) / 5
        for i, (x, y) in enumerate(rim):
            ang = (math.atan2(y - fcy, x - fcx) + math.pi / 2) % (2 * math.pi) / (2 * math.pi)
            d = (u - ang) % 1
            if f <= 9 and d < 0.16: put(im, x, y, HEAD if d < 0.05 else YEL if d < 0.11 else AMB)
            elif f >= 10: put(im, x, y, YEL if f == 10 else mix(mb.getpixel((x, y)), YEL, 0.45))
    needle(im, a)
    if f == 5:                                          # needle lands on zero: tiny glint at the tip
        tx, ty = tip(0); put(im, tx, ty - 1, HEAD); put(im, tx - 1, ty, HOT); put(im, tx + 1, ty, HOT)
    fr.append(im)
save('galv_balance', fr)

# ================= capacitor short pop: charged -> flash -> big sparks, stripe dark, smoke puff
cap = small('capacitor_96.png'); CW, CH = cap.size
charged = frames_of('cap_charge', CW)[-1]
CT, CB = 44, 12
fr = []
for f in range(16):
    base = charged if f < 2 else cap
    im = padded(base, CT, CB); cy = CT + 10
    if f in (1, 2):                                     # white flash over the stripe and body
        for y in range(CT, CT + CH):
            for x in range(17, 77):
                p = im.getpixel((x, y))
                if p[3] and dith(x, y, 0.75 if f == 1 else 0.35): put(im, x, y, HEAD if f == 1 else HOT)
    for i in range(3):
        age = (f - 3 - i * 2) / 13
        if 0 <= age < 1: puff(im, 48 + (i - 1) * 9 + age * 4, cy - 8 - age * 26, 4 + 7 * math.sqrt(age), age, f)
    burst(im, 48, cy - 2, f - 1, 16, 5, spread=(-180, 0), sp0=3.6, grav=0.42, life0=7)
    if f >= 2: burst(im, 30, cy, f - 2, 8, 13, spread=(-170, -60), sp0=2.6, grav=0.4, life0=6)
    if f >= 2: burst(im, 66, cy, f - 2, 8, 19, spread=(-120, -10), sp0=2.6, grav=0.4, life0=6)
    if f == 0: im = padded(charged, CT, CB)
    fr.append(im)
KEEP_CAP = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 15]
save('cap_pop', [fr[i] for i in KEEP_CAP])

# ================= rejected placement: red flash and a left-right shake (code applies the same to any part)
rp = small('res_cool_1_96.png'); RS = 6
SHAKE = [0, -4, 4, -3, 3, -2, 1, 0, 0]
TINT = [0.85, 0.75, 0.6, 0.5, 0.4, 0.3, 0.18, 0.08, 0]
fr = []
for dx, t in zip(SHAKE, TINT):
    im = rp.copy()
    for y in range(im.height):
        for x in range(im.width):
            p = rp.getpixel((x, y))
            if p[3]: put(im, x, y, mix(p, RED[2] if lum(p) < 120 else RED[3], t))
    o = Image.new('RGBA', (rp.width + 2 * RS, rp.height)); o.paste(im, (RS + dx, 0), im); fr.append(o)
save('rejected', fr)
