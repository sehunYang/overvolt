# One-shot event sheets (D17, first-priority motions). Deterministic: no random.
#   res_burnout  overheat level 3 -> pop -> charred resistor with the burnt overlay (same frame as res_l3)
#   bulb_snap    lit bulb flickers over-bright -> white flash -> filament snaps -> broken bulb (same frame as bulb_l*)
#   explode      fuse expiry / short circuit: flash, fireball, shock ring, debris, sparks, smoke (cell overlay)
#   clear_trace  a light head running along one wire tile (code chains tiles along the current path)
#   clear_pop_*  a part flashes gold and breaks into light squares (circuit clear)
#   clear_demo   wire light runs once, then the parts pop one by one and the wire fades
#   fuse_head    sputtering spark at the burning end of a fuse cord (loop; code moves it)
#   fuse_demo    a part with its fuse burning down right to left, faster and redder at the end
# Real events are over in a blink: each sheet is drawn on a fine timeline, then only the key frames are kept
# (KEEP_*), played at about 0.06-0.08 s a frame.
# Input: assets/px/*_96.png and the res_l3 / bulb_l3 sheets from frames.py. Output: $ART_OUT/anim/*.png (x4).
import os, math, colorsys
from PIL import Image
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.environ.get('ART_OUT', os.path.join(ROOT, '.art-work')) + '/'
PX = os.path.join(ROOT, 'assets', 'px') + '/'
os.makedirs(OUT + 'anim', exist_ok=True)

HEAD, HOT, YEL, AMB, EMB = (255, 250, 225), (246, 227, 166), (242, 193, 78), (176, 130, 48), (120, 84, 36)
RED = [(96, 22, 16), (150, 34, 22), (210, 62, 34), (246, 120, 48), (255, 196, 110)]
MET = [(26, 25, 25), (53, 52, 53), (79, 78, 79), (112, 110, 108), (150, 149, 149)]
SMOKE = [(206, 203, 198), (172, 169, 164), (140, 137, 133), (108, 105, 102)]
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

def small(name):
    im = Image.open(PX + name).convert('RGBA'); return im.resize((im.width // 4, im.height // 4), Image.NEAREST)
def frames_of(name, fw):
    s = Image.open(OUT + 'anim/' + name + '.png'); s = s.resize((s.width // 4, s.height // 4), Image.NEAREST)
    return [s.crop((i * fw, 0, (i + 1) * fw, s.height)) for i in range(s.width // fw)]
def save(name, frames):
    w, h = frames[0].size; s = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames): s.paste(f, (i * w, 0), f)
    s.resize((s.width * 4, s.height * 4), Image.NEAREST).save(OUT + 'anim/' + name + '.png'); print(name, (w, h), len(frames))
def lum(p): return (p[0] * 3 + p[1] * 6 + p[2]) / 10
def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def put(im, x, y, c):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < im.width and 0 <= y < im.height: im.putpixel((x, y), tuple(c[:3]) + (255,))
def line(im, x0, y0, x1, y1, c):
    n = max(1, int(max(abs(x1 - x0), abs(y1 - y0))))
    for i in range(n + 1): put(im, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c)
def dith(x, y, t):  # True if this pixel survives at coverage t (0..1)
    return BAYER[int(y) % 4][int(x) % 4] < t * 16

def burst(im, x0, y0, age, n, seed, spread=(-175, 15), sp0=1.5, grav=0.32, life0=4):
    """Broken-wire style spark burst (same look as the wire sparks)."""
    if age == 0:
        for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, -1), (0, 1)]: put(im, x0 + dx, y0 + dy, HEAD)
        for dx, dy in [(2, 0), (-2, 0), (0, -2), (1, -1), (-1, -1), (1, 1), (-1, 1)]: put(im, x0 + dx, y0 + dy, YEL)
    elif age == 1:
        for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, -1)]: put(im, x0 + dx, y0 + dy, HOT)
    a0, a1 = spread
    for i in range(n):
        a = math.radians(a0 + (a1 - a0) / max(1, n - 1) * i + ((seed * 37 + i * 53) % 17 - 8))
        sp = sp0 + ((seed * 13 + i * 29) % 10) / 10 * 1.2
        pos = lambda t: (x0 + math.cos(a) * sp * t, y0 + math.sin(a) * sp * t + grav * t * t)
        life = life0 + ((seed + i * 7) % 3)
        if age < 1 or age > life: continue
        xh, yh = pos(age); xt, yt = pos(max(0, age - 2))
        line(im, xt, yt, xh, yh, YEL if age <= life - 2 else EMB)
        put(im, xh, yh, HEAD if age <= 2 else HOT if age <= life - 2 else AMB)

def smoke_keep(age):
    """Common smoke fade (D17): full until 30% of a puff's life, thins to 40% density, then lingers as a faint
    afterimage that dies away slowly over the rest of its life (ordered dither)."""
    u = max(0.0, age - 0.3) / 0.7
    return 1 - 2 * u if u < 0.3 else 0.4 * (1 - (u - 0.3) / 0.7)
def puff(im, x0, y0, r, age, f, pal=SMOKE):
    """Lumpy smoke puff, lit top-left, thinning by dither as it ages (same look as the overheat smoke)."""
    subs = [(0, 0, 0.72), (-0.62, 0.3, 0.55), (0.62, 0.25, 0.55), (0.05, -0.55, 0.58), (-0.3, -0.25, 0.5)]
    m = set(); R = int(math.ceil(r * 1.4))
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            for sx, sy, sr in subs:
                if math.hypot(dx - sx * r, dy - sy * r) <= sr * r + 0.3: m.add((dx, dy)); break
    x0, y0 = int(round(x0)), int(round(y0))
    for dx, dy in m:
        if not dith(x0 + dx, y0 + dy, smoke_keep(age)): continue     # common slow fade
        if (dx - 1, dy - 1) not in m: c = pal[0]
        elif (dx + 1, dy + 1) not in m: c = pal[3]
        elif (dx - 2, dy - 2) not in m: c = pal[1]
        elif (dx + 2, dy + 2) not in m or (dx + dy) > r * 0.4: c = pal[2]
        else: c = pal[1]
        put(im, x0 + dx, y0 + dy, c)

def isglow(c):
    r, g, b, a = c
    if a == 0: return False
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255); return (h < 0.12 or h > 0.95) and s > 0.45 and v > 0.35
def char(p):  # charred version of a body pixel
    l = lum(p); return (int(l * 0.30 + 14), int(l * 0.26 + 12), int(l * 0.25 + 12))

# ================= resistor burnout (one-shot, 18 frames, same frame size as res_l3)
res = small('res_cool_1_96.png'); w, h = res.size
a = res.getchannel('A'); top = next(y for y in range(h) if sum(1 for x in range(w) if a.getpixel((x, y))) > 30)
PAD = 56
L3 = frames_of('res_l3', w); RW, RH = L3[0].size
body = Image.new('RGBA', (RW, RH)); b = res.crop((0, top, w, h)); body.paste(b, (0, PAD), b)
burnt = small('burnt_96.png')
yb = PAD + (13.5 - top); xc = 48; yc = int(PAD + 11 - top)       # body centre, coil centre
BX, BY = xc - burnt.width // 2, int(round(yb - burnt.height / 2))
ytop = PAD + 2                                                    # top edge of the coil: sparks fly out from here
fr = []
for f in range(26):
    if f < 4:                                   # overload peak: coil glow climbs to white heat
        im = L3[f % len(L3)].copy(); k = (f + 1) / 4
        for y in range(RH):
            for x in range(RW):
                p = im.getpixel((x, y))
                if y >= PAD - 2 and isglow(p):
                    tgt = HEAD if lum(p) > 110 else RED[4] if lum(p) > 70 else RED[3]
                    im.putpixel((x, y), mix(p, tgt, k * 0.85) + (255,))
        if f >= 2: burst(im, xc + (6 if f == 2 else -8), yc - 4, 0, 0, f)
    else:
        t = min(1, (f - 4) / 13)                 # 0 at the pop .. 1 at the end (smoke goes on after)
        im = Image.new('RGBA', (RW, RH))
        for y in range(RH):
            for x in range(RW):
                p = body.getpixel((x, y))
                if p[3] == 0: continue
                hot = L3[0].getpixel((x, y))
                src = hot if isglow(hot) and t < 0.35 else p
                zone = 0 if (x < 14 or x > 82) else 0.55 if (x < 25 or x > 70) else 1.0
                c = mix(src, char(p), min(1, t * 2.2) * zone)
                if f == 4 and isglow(hot): c = HEAD if lum(hot) > 110 else HOT
                im.putpixel((x, y), c + (255,))
        # the burnt overlay dithers in over the body
        cov = min(1, max(0, (t - 0.15) * 1.6))
        for y in range(burnt.height):
            for x in range(burnt.width):
                p = burnt.getpixel((x, y))
                if p[3] > 0 and dith(x, y, cov) and 0 <= BY + y < RH and im.getpixel((BX + x, BY + y))[3]: im.putpixel((BX + x, BY + y), p[:3] + (255,))
        # pop: flash ring, two spark bursts, one big puff and two small ones
        if f == 4:
            for ang in range(0, 360, 12):
                r = 9; put(im, xc + math.cos(math.radians(ang)) * r * 1.6, yc + math.sin(math.radians(ang)) * r * 0.8, HOT)
        for i, (dx, delay, rmax, rise) in enumerate([(0, 0, 12, 46), (-10, 2, 7, 30), (11, 3, 6, 26)]):
            age = (f - 4 - delay) / 21
            if 0 <= age < 1: puff(im, xc + dx + age * 5, yc - 6 - age ** 1.1 * rise, 3 + (rmax - 3) * math.sqrt(age), age, f)
        # sparks over the smoke
        # every burst dies out at the same moment (about 14 frames after the pop): life0 = 12 - start delay
        burst(im, xc, ytop, f - 4, 24, 3, spread=(-180, 0), sp0=5.2, grav=0.5, life0=12)          # wide fan
        burst(im, xc + 8, ytop + 1, f - 4, 12, 12, spread=(-160, -20), sp0=3.4, grav=0.45, life0=12)
        if f >= 5: burst(im, xc - 12, ytop + 1, f - 5, 12, 8, spread=(-178, -40), sp0=3.0, grav=0.4, life0=11)
        if f >= 6: burst(im, xc + 14, ytop, f - 6, 10, 5, spread=(-140, -2), sp0=2.6, grav=0.4, life0=10)
        # diagonals: fill between the sideways fan and the high fountain
        burst(im, xc - 4, ytop, f - 4, 10, 27, spread=(-152, -118), sp0=6.0, grav=0.5, life0=12)
        burst(im, xc + 4, ytop, f - 4, 10, 31, spread=(-62, -28), sp0=6.0, grav=0.5, life0=12)
        # fountain: shot high, arcs over and comes back down as it dies
        burst(im, xc - 2, ytop, f - 4, 12, 21, spread=(-118, -62), sp0=7.4, grav=0.5, life0=12)
        if f >= 5: burst(im, xc + 6, ytop, f - 5, 8, 17, spread=(-112, -68), sp0=6.8, grav=0.5, life0=11)
        # embers settle in at the end
        if t > 0.6:
            for i, (x, y) in enumerate([(18, 20), (30, 26), (41, 17), (52, 28), (60, 21)]):
                if (i + f) % 3: put(im, BX + x, BY + y, RED[2 + (i + f) % 2])
    fr.append(im)
KEEP_BURN = [1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25]
save('res_burnout', [fr[i] for i in KEEP_BURN])

# ================= bulb snap (one-shot, 16 frames, same frame size as bulb_l*)
lit = small('bulb_1_96.png'); W, H = lit.size
off = Image.new('RGBA', (W, H)); o = small('bulb_off_96.png'); off.paste(o, (0, H - o.height), o)
brk = Image.new('RGBA', (W, H)); bb = small('bulb_broken_96.png'); brk.paste(bb, (0, H - bb.height), bb)
DY = H - bb.height; FX, FY = 47, 23 + DY                         # snapped filament point
B3 = frames_of('bulb_l3', W)
def isy(c):
    r, g, b, a = c
    if a == 0: return False
    hh, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255); return 0.08 < hh < 0.2 and s > 0.35 and v > 0.4
glass = [(x, y) for y in range(H) for x in range(W) if isy(lit.getpixel((x, y)))]
def overbright(im, k):
    im = im.copy()
    for x, y in glass:
        p = im.getpixel((x, y))
        if p[3]: im.putpixel((x, y), mix(p, HEAD, k) + (255,))
    return im
fr = []
seq = [('l3', 0, 0), ('l3', 1, 0.35), ('l3', 2, 0), ('off', 0, 0), ('l3', 3, 0.55), ('off', 0, 0), ('l3', 4, 0.8), ('l3', 5, 1.0)]
for kind, i, k in seq: fr.append(overbright(B3[i], k) if kind == 'l3' else off.copy())
for f in range(8):                                                 # snap and fall-out
    im = brk.copy()
    if f == 0:
        for ang in range(0, 360, 20): put(im, FX + math.cos(math.radians(ang)) * 7, FY + math.sin(math.radians(ang)) * 7, HOT)
    burst(im, FX, FY, f, 7, 4, spread=(-170, -10), sp0=1.1, grav=0.28, life0=5)
    if 1 <= f <= 7:                                                # a thin wisp inside the glass
        t = (f - 1) / 7; wx = FX + round(math.sin(t * 5) * 2); wy = FY - 3 - t * 12
        if dith(wx, wy, smoke_keep(t)): put(im, wx, wy, (150, 147, 143))
        if dith(wx, wy - 1, smoke_keep(t)): put(im, wx, wy - 1, (120, 118, 114))
    fr.append(im)
KEEP_SNAP = [1, 3, 7, 8, 9, 10, 12, 15]
save('bulb_snap', [fr[i] for i in KEEP_SNAP])

# ================= explosion (one-shot cell overlay, 144x144 with the 96 cell in the middle)
E = 144; cx, cy = 72, 78
fr = []
for f in range(38):
    im = Image.new('RGBA', (E, E))
    # smoke underneath, from frame 4
    for i in range(7):
        age = (f - 4 - (i % 3)) / 32                              # smoke lingers, spreads wide and thins slowly
        if 0 <= age < 1:
            ox = ((i * 23) % 29) - 14; oy = ((i * 17) % 13) - 4
            puff(im, cx + ox * (0.6 + age * 1.8), cy + oy - age ** 1.1 * (34 + (i * 7) % 14), 6 + 13 * math.sqrt(age), age, f)
    # fireball: lumpy disc, hot core cooling to red, eaten by dither as it burns out
    if f <= 9:
        R = [9, 15, 20, 24, 27, 29, 30, 30, 29, 28][f]
        cov = 1 if f < 5 else 1 - (f - 4) / 6
        for y in range(cy - 36, cy + 36):
            for x in range(cx - 36, cx + 36):
                dx, dy = x - cx, (y - cy) * 1.1
                ang = math.atan2(dy, dx)
                rr = R * (1 + 0.07 * math.sin(3 * ang + 1.3 + f * 0.4) + 0.06 * math.sin(7 * ang - f * 0.7) + 0.04 * math.sin(11 * ang + 2))
                d = math.hypot(dx, dy) / rr
                if d > 1 or not dith(x, y, cov): continue
                if f <= 1: c = HEAD if d < 0.7 else HOT
                elif f <= 4: c = HEAD if d < 0.3 - f * 0.05 else HOT if d < 0.55 else YEL if d < 0.78 else RED[3] if d < 0.92 else RED[2]
                else: c = YEL if d < 0.2 else RED[3] if d < 0.45 else RED[2] if d < 0.75 else RED[1]
                put(im, x, y, c)
    # shock ring
    if 1 <= f <= 6:
        r = 14 + f * 8
        for ang in range(0, 360, 3):
            x = cx + math.cos(math.radians(ang)) * r; y = cy + math.sin(math.radians(ang)) * r * 0.85
            if f <= 3 or ang % 6 == 0: put(im, x, y, HOT if f <= 2 else AMB)
    # debris: small metal chunks thrown out and falling
    for i in range(12):
        if f < 1 or f > 18: continue
        ang = math.radians(-170 + i * 15 + (i * 37) % 11)
        sp = 3.2 + (i * 13) % 7 * 0.35; t = f
        x = cx + math.cos(ang) * sp * t; y = cy + math.sin(ang) * sp * t + 0.38 * t * t
        c = MET[3] if i % 3 else MET[4]
        put(im, x, y, c); put(im, x + 1, y, MET[1]); put(im, x, y + 1, MET[1])
        if f < 6: put(im, x - math.cos(ang) * 2, y - math.sin(ang) * 2, YEL)
    burst(im, cx, cy - 4, f, 16, 11, spread=(-180, 0), sp0=3.0, grav=0.35, life0=6)
    if f >= 3: burst(im, cx - 14, cy + 6, f - 3, 6, 2, spread=(-150, -30), sp0=2.0)
    if f >= 5: burst(im, cx + 16, cy + 2, f - 5, 6, 6, spread=(-150, -30), sp0=2.0)
    fr.append(im)
KEEP_EXP = [0, 1, 2, 3, 5, 7, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36]
save('explode', [fr[i] for i in KEEP_EXP])

# ================= circuit clear
WROWS = [(17, 16, 15), (174, 171, 169), (112, 108, 106), (70, 70, 71), (17, 16, 15)]
def wire_tile(wd=96, hh=27, wy=11):
    im = Image.new('RGBA', (wd, hh))
    for i, c in enumerate(WROWS):
        for x in range(wd): im.putpixel((x, wy + i), c + (255,))
    return im
def trace(im, hx, wy, x0=0, x1=None):
    """Light head at hx on a horizontal wire whose rows start at wy; trail of 16 to the left."""
    x1 = im.width if x1 is None else x1
    for x in range(max(x0, int(hx) - 16), min(x1, int(hx) + 2)):
        d = hx - x; k = 1 - d / 16 if d >= 0 else 0.6
        for i in range(5):
            p = im.getpixel((x, wy + i))
            if p[3]: im.putpixel((x, wy + i), mix(p, HEAD if (i in (1, 2) and d < 4) else YEL, k * (0.9 if i in (1, 2, 3) else 0.5)) + (255,))
        if 0 <= d < 10: put(im, x, wy - 1, HOT if d < 4 else YEL); put(im, x, wy + 5, YEL if d < 4 else AMB)
        if 0 <= d < 4: put(im, x, wy - 2, YEL); put(im, x, wy + 6, AMB)
    if x0 <= hx < x1:
        for dx in range(-1, 3):
            for i in range(5): put(im, hx + dx, wy + i, HEAD)
        for dx, dy in [(0, -3), (0, 7), (1, -4), (1, 8), (2, -2), (2, 6)]: put(im, hx + dx, wy + dy, HOT)
fr = []
for f in range(8):
    im = wire_tile(); trace(im, -6 + f * 15, 11); fr.append(im)
save('clear_trace', fr)

def clear_pop(part, pad=24):
    """Gold flash, then the part bursts into 3x3 light chips that fly out fast and slow down (ease-out),
    split into 1-dot sparks, and fade one by one leaving a faint trail: staggered, not all at once."""
    W0, H0 = part.size; W1, H1 = W0 + pad * 2, H0 + pad * 2
    ccx, ccy = W1 / 2, H1 / 2
    blocks = []
    for by in range(0, H0, 3):
        for bx in range(0, W0, 3):
            n = sum(1 for y in range(by, min(H0, by + 3)) for x in range(bx, min(W0, bx + 3)) if part.getpixel((x, y))[3])
            if n >= 5: blocks.append((bx + pad, by + pad))
    FADE = [HEAD, HOT, YEL, AMB, EMB]
    def chip_pos(i, bx, by, t):
        dx, dy = bx + 1 - ccx, by + 1 - ccy
        rot = math.radians(((i * 53) % 51) - 25)                # each chip turns a little off the radial line
        dx, dy = dx * math.cos(rot) - dy * math.sin(rot), dx * math.sin(rot) + dy * math.cos(rot)
        d = math.hypot(dx, dy) or 1
        reach = 6 + (i * 31) % 23
        e = 1 - (1 - min(1, t * 1.25)) ** 3                    # fast out, then glide
        return bx + dx / d * reach * e * (0.65 + 0.35 * abs(dx) / d), by + dy / d * reach * e * 0.75 - (4 + i % 6) * t
    out = []
    for f in range(12):
        im = Image.new('RGBA', (W1, H1))
        if f <= 2:
            k = [0.5, 0.85, 1.0][f]
            for y in range(H0):
                for x in range(W0):
                    p = part.getpixel((x, y))
                    if p[3]: im.putpixel((x + pad, y + pad), mix(p, YEL if lum(p) < 90 else HEAD, k) + (255,))
            if f == 2:
                for y in range(H0):
                    for x in range(W0):
                        if not part.getpixel((x, y))[3]: continue
                        for a, b in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
                            if not (0 <= x + a < W0 and 0 <= y + b < H0) or not part.getpixel((x + a, y + b))[3]: put(im, x + a + pad, y + b + pad, YEL)
            out.append(im); continue
        t = (f - 2) / 9                                         # 0.11 .. 1
        tp = (f - 3) / 9
        for i, (bx, by) in enumerate(blocks):
            life = 0.45 + ((i * 37) % 11) / 10 * 0.55            # each chip dies at its own time
            if t > life + 0.12: continue
            x, y = chip_pos(i, bx, by, t)
            age = t / life
            if t < 0.22:                                         # whole chip, bright
                c = HEAD if t < 0.12 else HOT
                for a in range(3):
                    for b in range(3):
                        if (a, b) != (2, 2) or t < 0.12: put(im, x + a, y + b, c)
                continue
            # split: up to four sparks spreading from the chip
            ks = 4 if age < 0.5 else 2 if age < 0.8 else 1
            for k in range(ks):
                sx = x + 1 + (k % 2 * 2 - 1) * (t - 0.2) * (3 + (i + k) % 3)
                sy = y + 1 + (k // 2 * 2 - 1) * (t - 0.2) * (2 + (i * 3 + k) % 3)
                if t > life:                                     # afterglow: one dim dot, flickers out
                    if (i + f + k) % 2 == 0: put(im, sx, sy, EMB)
                    continue
                c = FADE[min(4, 1 + int(age * 3.2))]
                put(im, sx, sy, c)
                if age < 0.7 and tp >= 0:                        # short trail toward the previous position
                    px_, py_ = chip_pos(i, bx, by, max(0, t - 0.11))
                    put(im, (sx + px_ + 1) / 2, (sy + py_ + 1) / 2, AMB if age < 0.45 else EMB)
        out.append(im)
    return out
res_p, bulb_p, batt_p = small('res_cool_1_96.png'), small('bulb_1_96.png'), small('batt_c1_96.png')
save('clear_pop_res', clear_pop(res_p)); save('clear_pop_bulb', clear_pop(bulb_p)); save('clear_pop_batt', clear_pop(batt_p))

# demo: three cells in a row (bulb, wire, resistor) on one wire; light runs once, parts pop in turn, wire fades
DW, DH, WY = 288, 96, 46
pops = {'bulb': (clear_pop(bulb_p), 48, 6), 'res': (clear_pop(res_p), 240, 7)}
fr = []
for f in range(19):
    im = Image.new('RGBA', (DW, DH))
    wcov = 1 if f < 9 else max(0, 1 - (f - 9) / 3)
    if wcov > 0:
        for i, c in enumerate(WROWS):
            for x in range(DW):
                if dith(x, WY + i, wcov): im.putpixel((x, WY + i), c + (255,))
    hx = -10 + f * 48
    if f < 7: trace(im, hx, WY)
    elif wcov > 0:                                             # whole path stays lit until it fades
        for x in range(DW):
            for i in range(1, 4):
                p = im.getpixel((x, WY + i))
                if p[3]: im.putpixel((x, WY + i), mix(p, YEL, 0.45) + (255,))
    for key, part, cxp in [('bulb', bulb_p, 48), ('res', res_p, 240)]:
        sheet, start = pops[key][0], pops[key][2]
        lead_y = {'bulb': 50, 'res': 13}[key]                 # lead centre row in the part image
        px0, py0 = cxp - part.width // 2, WY + 2 - lead_y
        if f < start:
            p = part.copy()
            if hx > cxp - 48:                                 # lit up once the light has passed
                for y in range(p.height):
                    for x in range(p.width):
                        q = p.getpixel((x, y))
                        if q[3] and lum(q) > 120: p.putpixel((x, y), mix(q, HOT, 0.25) + (255,))
            im.paste(p, (px0, py0), p)
        elif f - start < len(sheet):
            sp = sheet[f - start]; im.paste(sp, (px0 - 24, py0 - 24), sp)
    fr.append(im)
save('clear_demo', fr)

# ================= fuse
ROPE = [(40, 36, 32), (86, 78, 68), (124, 114, 100), (58, 52, 46)]
def rope(im, x0, x1, y):
    for x in range(x0, x1):
        for i in range(4):
            c = ROPE[0] if i in (0, 3) else (ROPE[2] if (x + i) % 4 == 0 else ROPE[1])
            if i == 3: c = ROPE[3] if x % 4 != 1 else ROPE[0]
            put(im, x, y + i, c)
def head(im, x, y, f, urgent):
    core = HEAD if f % 2 == 0 else HOT
    for dx, dy in [(0, 0), (0, 1), (0, 2), (0, 3), (-1, 1), (-1, 2)]: put(im, x + dx, y + dy, core)
    put(im, x + 1, y + 1, YEL); put(im, x + 1, y + 2, RED[3] if urgent else YEL)
    n = 7 if urgent else 5
    for i in range(n):
        ang = math.radians(-170 + ((f * 7 + i * 61) % 160))
        L = 2 + (f + i * 3) % (5 if urgent else 4)
        c = (RED[3] if urgent and i % 2 else YEL) if L < 4 else AMB
        put(im, x + math.cos(ang) * L, y + 1.5 + math.sin(ang) * L, c)
    put(im, x + 1, y + 4, (70, 66, 62)); put(im, x + 2, y + 4, (52, 50, 48))   # ash bit
fr = []
for f in range(6):
    im = Image.new('RGBA', (16, 16)); rope(im, 0, 7, 6); head(im, 7, 6, f, False); fr.append(im)
save('fuse_head', fr)
fr = []
for f in range(6):
    im = Image.new('RGBA', (16, 16)); rope(im, 0, 7, 6); head(im, 7, 6, f, True); fr.append(im)
save('fuse_head_urgent', fr)
# --- fuse fixed to the bottom edge of the part's cell (96x96), shown only while it burns
CL, CR, CY = 10, 86, 85                       # cord from x CL to CR, rows CY..CY+3
def clips(im, k=1.0):                         # two small steel brackets holding the cord; k<1 = half up
    for x0 in (CL - 3, CR + 1):
        for y in range(CY - 1 + round((1 - k) * 5), CY + 5):
            for x in range(x0, x0 + 2):
                edge = y == CY + 4 or x == x0 + 1
                put(im, x, y, MET[1] if edge else MET[3])
        put(im, x0, CY - 1 + round((1 - k) * 5), MET[4])
def cell_base(part):
    im = Image.new('RGBA', (96, 96)); im.paste(part, (0, 48 - 13), part); return im
def fuse_in():                                # appear: brackets pop up, cord unrolls, spark catches at the end
    out = []
    for f in range(6):
        im = Image.new('RGBA', (96, 96))
        clips(im, [0.4, 1, 1, 1, 1, 1][f])
        if f == 0:
            for x0 in (CL - 3, CR + 1):
                for dx, dy in [(-2, 3), (3, 2), (-1, 1), (2, 0)]: put(im, x0 + dx, CY + dy, (120, 116, 110))
        end = [CL, CL + 22, CL + 52, CR, CR, CR][f]
        if end > CL: rope(im, CL, end, CY)
        if f == 4: burst(im, CR, CY + 1, 0, 0, 0)
        if f == 5: head(im, CR, CY, 0, False)
        out.append(im)
    return out
def fuse_burn(hx, f, urgent):
    im = Image.new('RGBA', (96, 96)); clips(im); rope(im, CL, int(hx), CY); head(im, int(hx), CY, f, urgent); return im
def fuse_out(hx):                             # vanish at a given length: spark snuffs with a puff, cord fades, brackets drop
    out = []
    for f in range(9):
        im = Image.new('RGBA', (96, 96))
        clips(im, [1, 1, 1, 0.6, 0.2, 0, 0, 0, 0][f])
        cov = [1, 1, 0.7, 0.4, 0.15, 0, 0, 0, 0][f]
        tmp = Image.new('RGBA', (96, 96)); rope(tmp, CL, int(hx), CY)
        for y in range(CY, CY + 4):
            for x in range(CL, int(hx)):
                q = tmp.getpixel((x, y))
                if q[3] and dith(x, y, cov): put(im, x, y, mix(q, (30, 28, 26), 0.25 * f))
        if f == 0:
            put(im, hx, CY + 1, RED[3]); put(im, hx, CY + 2, RED[2]); put(im, hx + 1, CY + 2, AMB)
        age = f / 9; puff(im, hx + 1 + f, CY - 2 - f * 2.6, 2 + f * 0.6, age, f)
        out.append(im)
    return out
FIN = fuse_in(); save('fuse_in', FIN)
save('fuse_out', fuse_out(48))
# demo on a cell: appear, burn 3/4 of the way (red at the end), problem fixed -> vanish, rest
fr = []
for im in FIN:
    c = cell_base(res_p); c.alpha_composite(im); fr.append(c)
for f in range(20):
    hx = CR - f * 46 / 19; urgent = f >= 14
    c = cell_base(res_p); c.alpha_composite(fuse_burn(hx, f, urgent))
    if urgent and f % 2 == 0:
        for y in range(35, 62):
            for x in range(96):
                q = c.getpixel((x, y))
                if q[3] and lum(q) > 140: c.putpixel((x, y), mix(q, RED[2], 0.35) + (255,))
    fr.append(c)
for im in fuse_out(int(CR - 46)):
    c = cell_base(res_p); c.alpha_composite(im); fr.append(c)
for _ in range(2): fr.append(cell_base(res_p))
save('fuse_demo', fr)
