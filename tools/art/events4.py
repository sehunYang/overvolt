# What a part looks like after it fails, and how it comes back (D17). Deterministic: no random.
#   batt_down      battery after a short (loop, the 3 s it is out): soot on the body, band dead, embers, a wisp
#   batt_restore   battery comes back (one-shot): soot clears, the band flickers on and settles to normal
#   cap_overvolt   capacitor over its rated voltage (one-shot): stripe runs red-hot, body swells, the end cap
#                  blows off with sparks and smoke, ends charred (same frame as cap_burnt_idle)
#   cap_burnt_idle charred capacitor (loop): embers in the split end, a thin wisp of smoke
# Input: assets/px/*_96.png and cap_charge from frames_more.py. Output: $ART_OUT/anim/*.png (x4).
import math, colorsys
from PIL import Image
from fxlib import *

def isband(p):
    if p[3] == 0: return False
    h, s_, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.06 < h < 0.2 and s_ > 0.35
def wisp(im, x0, y0, f, n=16, rise=26):
    """Two thin threads of smoke rising and fading by the common rule: each is a short wavy trail."""
    for j in range(2):
        for k in range(7):                                  # trail: the thread's last few positions
            t = ((f / n) + j / 2 - k * 0.035) % 1
            wx = x0 + j * 8 + round(2.2 * math.sin(t * 7 + j)); wy = y0 - t * rise
            g = SMOKE[0] if t < 0.3 else SMOKE[1] if t < 0.6 else SMOKE[2]
            for px_, py_ in [(wx, wy), (wx + (k % 2), wy - 1)]:
                if dith(px_, py_, smoke_keep(t) * (1.1 - k * 0.09)): put(im, px_, py_, g)
def embers(im, pts, f, n=12):
    for i, (x, y) in enumerate(pts):
        v = 0.5 + 0.5 * math.sin(2 * math.pi * f / n + i * 1.9)
        if v > 0.3: put(im, x, y, RED[min(4, int(v * 4))])
        if v > 0.6: put(im, x + 1, y, RED[2]); put(im, x, y + 1, RED[1])

# ================= battery: out for 3 s after a short, then restored
bt = small('batt_c1_96.png'); BW, BH = bt.size
TOP = 22
band = {(x, y) for y in range(BH) for x in range(55, 80) if isband(bt.getpixel((x, y)))}
SOOT = [(30, 10, 12), (46, 22, 10), (64, 12, 8), (22, 24, 7), (76, 18, 7), (54, 6, 6)]   # (x, y, radius) blotches
def battery(soot, band_k, f=0):
    """soot 0..1 how much of the scorch shows; band_k: 0 dead grey .. 1 normal .. >1 over-bright."""
    im = Image.new('RGBA', (BW, BH + TOP)); im.paste(bt, (0, TOP), bt)
    for y in range(BH):
        for x in range(14, 84):
            p = bt.getpixel((x, y))
            if not p[3]: continue
            c = p[:3]
            if (x, y) in band:
                l = lum(p); dead = (int(l * 0.42 + 18), int(l * 0.40 + 17), int(l * 0.38 + 16))
                c = mix(dead, p[:3], min(1, band_k)) if band_k <= 1 else mix(p[:3], HOT, min(1, band_k - 1))
            heat = max((1 - math.hypot(x - sx, (y - sy) * 1.4) / r) for sx, sy, r in SOOT)
            if heat > 0 and dith(x, y, soot * min(1, heat * 3.2)): c = mix(c, char(p), 0.6 + 0.35 * min(1, heat * 2))
            put(im, x, y + TOP, c)
    return im
EMB_B = [(84, 15 + TOP), (86, 20 + TOP), (30, 10 + TOP), (64, 12 + TOP), (46, 22 + TOP)]
fr = []
for f in range(12):
    im = battery(1.0, 0.0, f); embers(im, EMB_B, f); wisp(im, 80, TOP + 8, f, 12, 22); fr.append(im)
save('batt_down', fr)
FLK = [0.0, 0.6, 0.0, 0.9, 0.2, 1.35, 1.2, 1.1, 1.0, 1.0]   # band catches: two flickers, a bright surge, settles
SO = [1.0, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0.05, 0.0, 0.0]
fr = []
for f, (k, so) in enumerate(zip(FLK, SO)):
    im = battery(so, k, f)
    if f in (5, 6):                                         # surge: the band's light spills onto the metal beside it
        for x, y in band:
            for dx in (-1, 1):
                q = (x + dx, y)
                if q not in band and bt.getpixel(q)[3]: put(im, x + dx, y + TOP, mix(bt.getpixel(q)[:3], YEL, 0.55 if f == 5 else 0.3))
    if f in (5, 6): burst(im, 84, TOP + 17, f - 5, 5, 4, spread=(-150, 10), sp0=1.4, grav=0.3, life0=3)
    fr.append(im)
save('batt_restore', fr)

# ================= capacitor over-voltage
cap = small('capacitor_96.png'); CW, CH = cap.size
charged = frames_of('cap_charge', CW)[-1]
CT, CB = 44, 10
X0, X1 = 18, 76                                             # body span; leads outside stay as they are
stripe = {(x, y) for y in range(11, 14) for x in range(X0, X1) if lum(cap.getpixel((x, y))) > 105}
def charred(f=0):
    im = cap.copy()
    for y in range(CH):
        for x in range(X0, X1):
            p = cap.getpixel((x, y))
            if not p[3]: continue
            put(im, x, y, char(p) if x > 34 or y in (11, 12, 13) else mix(p[:3], char(p), 0.7))
    for y in range(3, 22):                                  # the blown end: torn open, dark inside
        for x in range(19, 27):
            if math.hypot((x - 26) / 7, (y - 12) / 9) < 1 and im.getpixel((x, y))[3]:
                put(im, x, y, (22, 18, 16) if (x + y) % 3 else (44, 30, 24))
    for x, y in [(20, 8), (21, 16), (19, 12)]: put(im, x - 1, y, MET[1])   # jagged lip
    return im
def swollen(src, s):
    body = src.crop((X0, 0, X1, CH)); nh = int(round(CH * s))
    body = body.resize((X1 - X0, nh), Image.NEAREST)
    o = src.copy()
    for y in range(CH):
        for x in range(X0, X1): o.putpixel((x, y), (0, 0, 0, 0))
    big = Image.new('RGBA', (CW, CH + CT + CB)); big.paste(o, (0, CT), o)
    big.paste(body, (X0, CT - (nh - CH) // 2), body)
    return big
fr = []
for f in range(20):
    if f < 5:                                               # stripe runs red-hot, then white; body swells
        im = charged.copy(); t = (f + 1) / 5
        for x, y in stripe:
            c = RED[min(4, 2 + int(t * 2.5))] if t < 0.8 else HEAD
            if dith(x + f, y, 0.4 + t * 0.6): put(im, x, y, c)
        for y in range(CH):
            for x in range(X0, X1):
                p = cap.getpixel((x, y))
                if p[3] and (x, y) not in stripe: put(im, x, y, mix(im.getpixel((x, y))[:3], RED[1], t * 0.35))
        im = swollen(im, 1 + 0.1 * t * t)
    else:
        im = Image.new('RGBA', (CW, CH + CT + CB)); c = charred(f); im.paste(c, (0, CT), c)
        if f == 5:                                          # blow: white flash over the body
            for y in range(CT, CT + CH):
                for x in range(X0, X1):
                    if im.getpixel((x, y))[3] and dith(x, y, 0.7): put(im, x, y, HEAD)
    g = f - 5; ex, ey = 20, CT + 12                         # the end cap flies off left with a jet of sparks
    if g >= 0:
        cx_ = ex - 4 - g * 3.2; cy_ = ey - 6 * g + 0.6 * g * g
        if cy_ < CT + CH + CB - 3:
            for dx, dy in [(0, 0), (1, 0), (0, 1), (1, 1), (0, -1), (-1, 0)]: put(im, cx_ + dx, cy_ + dy, MET[3] if dy < 1 else MET[1])
        burst(im, ex, ey, g, 18, 7, spread=(-215, -120), sp0=4.2, grav=0.4, life0=8)
        burst(im, ex + 4, ey - 4, g, 12, 15, spread=(-170, -40), sp0=3.0, grav=0.42, life0=7)
        if g >= 1: burst(im, 50, CT + 2, g - 1, 8, 23, spread=(-150, -30), sp0=2.4, grav=0.4, life0=6)
        for i in range(3):
            age = (g - i * 2) / 14
            if 0 <= age < 1: puff(im, 24 + i * 12 + age * 6, CT + 6 - age * 30, 4 + 7 * math.sqrt(age), age, f)
    fr.append(im)
KEEP_CAPOV = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17, 19]
save('cap_overvolt', [fr[i] for i in KEEP_CAPOV])
EMB_C = [(21, 10), (23, 14), (25, 9), (22, 18), (48, 12)]
fr = []
for f in range(16):
    im = Image.new('RGBA', (CW, CH + CT + CB)); c = charred(); im.paste(c, (0, CT), c)
    embers(im, [(x, y + CT) for x, y in EMB_C], f, 16); wisp(im, 26, CT + 6, f, 16, 30)
    fr.append(im)
save('cap_burnt_idle', fr)
