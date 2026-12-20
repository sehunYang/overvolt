# Motion sheets for the remaining A-grade sprites (D17). Deterministic: no random.
# Input: assets/px/*_96.png (stored x4). Output: $ART_OUT/anim/*.png, frames laid out horizontally, x4.
import os, math, colorsys
from PIL import Image
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.environ.get('ART_OUT', os.path.join(ROOT, '.art-work')) + '/'
os.makedirs(OUT + 'anim', exist_ok=True)
PX = os.path.join(ROOT, 'assets', 'px') + '/'

YE = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
HEAD, HOT, YEL, AMB, EMB = (255, 250, 225), (246, 227, 166), (242, 193, 78), (176, 130, 48), (120, 84, 36)
RED = [(96, 22, 16), (150, 34, 22), (210, 62, 34), (246, 120, 48), (255, 196, 110)]

def small(name):
    im = Image.open(PX + name).convert('RGBA')
    return im.resize((im.width // 4, im.height // 4), Image.NEAREST)

def lum(p): return (p[0] * 3 + p[1] * 6 + p[2]) / 10

def save(name, frames, pad=(0, 0, 0, 0)):
    l, t, r, b = pad
    w, h = frames[0].size
    W, H = w + l + r, h + t + b
    s = Image.new('RGBA', (W * len(frames), H))
    for i, f in enumerate(frames): s.paste(f, (i * W + l, t), f)
    s.resize((s.width * 4, s.height * 4), Image.NEAREST).save(OUT + 'anim/' + name + '.png')
    print(name, (W, H), len(frames), 'pad', pad)

def put(im, x, y, c):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < im.width and 0 <= y < im.height: im.putpixel((x, y), tuple(c[:3]) + (255,))

def line(im, x0, y0, x1, y1, c):
    n = max(1, int(max(abs(x1 - x0), abs(y1 - y0))))
    for i in range(n + 1): put(im, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c)

def burst(im, x0, y0, age, n, seed, spread=(-175, 15), sp0=1.5, grav=0.32):
    """Broken-wire style spark burst, same look as the wire sparks."""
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
        life = 4 + ((seed + i * 7) % 3)
        if age < 1 or age > life: continue
        xh, yh = pos(age); xt, yt = pos(max(0, age - 2))
        line(im, xt, yt, xh, yh, YEL if age <= life - 2 else EMB)
        put(im, xh, yh, HEAD if age <= 2 else HOT if age <= life - 2 else AMB)

def sheen(base, f, N, width=5, gain=46, thr=95, slope=0.6):
    """A slow diagonal metal glint sweeping left to right once per cycle."""
    im = base.copy(); w, h = im.size
    c = -width * 2 + (w + h * slope + width * 4) * f / N
    for y in range(h):
        for x in range(w):
            p = im.getpixel((x, y))
            if p[3] == 0 or lum(p) < thr: continue
            d = abs((x + y * slope) - c)
            if d < width:
                k = gain * (1 - d / width)
                im.putpixel((x, y), tuple(min(255, int(v + k)) for v in p[:3]) + (255,))
    return im

# ---------- capacitor: the light steel stripe fills with yellow from left to right as it charges (DC: once),
# then stays lit, still. In game play once and hold the last frame; play backwards to discharge.
cap = small('capacitor_96.png')
stripe = [(x, y) for y in range(7, 14) for x in range(24, 72) if cap.getpixel((x, y))[3] and lum(cap.getpixel((x, y))) > 105]
x0, x1 = min(x for x, _ in stripe), max(x for x, _ in stripe)
fr = []
for f in range(12):
    im = cap.copy(); fill = f / 11
    front = x0 + (x1 - x0) * fill
    for x, y in stripe:
        if x <= front:
            v = lum(cap.getpixel((x, y))) / 255
            put(im, x, y, YE[4] if (x >= front - 1 and f < 11) else YE[min(4, int(1.6 + v * 2.2))])
    fr.append(im)
save('cap_charge', fr)
save('cap_idle', [sheen(cap, f, 16) for f in range(16)])

# ---------- switch: open = idle glint on the lever, closed = small sparks where the blade meets the jaw
so = small('switch_open_96.png'); sc = small('switch_closed_96.png')
save('switch_open', [sheen(so, f, 16) for f in range(16)])
dy = so.height - sc.height
fr = []
for f in range(24):
    im = sc.copy()
    for st, (jx, jy), n in [(0, (61, 13), 4), (14, (63, 15), 3)]:
        age = (f - st) % 24
        if age < 8: burst(im, jx, jy, age, n, st + 1, spread=(-170, -10), sp0=1.1, grav=0.28)
    fr.append(im)
save('switch_closed', fr, pad=(0, 10, 0, 0))

# ---------- rheostat: light leaks only through the true gaps between windings (same as the resistor)
rh = small('rheostat_96.png')
def rl(x, y): return lum(rh.getpixel((x, y))) if rh.getpixel((x, y))[3] else 0
# the wire is dark on a pale ceramic tube: the warm cream strips between turns are the gaps
def warm(x, y):
    q = rh.getpixel((x, y)); return q[3] and q[0] - q[2] > 18 and lum(q) > 100
gap = [(x, y) for y in range(9, 24) for x in range(18, 77) if warm(x, y)]
GP = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
fr = []
for f in range(12):
    p = 0.5 - 0.5 * math.cos(2 * math.pi * f / 12); im = rh.copy()
    for x, y in gap:
        flick = 0.5 + 0.5 * math.sin((x + 0.08 * y) * 1.7 + f * 0.9)
        q = rh.getpixel((x, y)); k = 0.12 + 0.28 * p + 0.45 * flick ** 2  # tint the ceramic, strongest where the wave passes
        tgt = GP[3] if lum(q) > 170 else GP[2]
        put(im, x, y, tuple(int(q[i] + (tgt[i] - q[i]) * k) for i in range(3)))
    fr.append(im)
save('rheostat_on', fr)

# ---------- unknown box: a dashed yellow light runs around the blank center plate, like a scan
uk = small('unknown_96.png')
L, T, R, B = 25, 19, 69, 43
ring = [(x, T) for x in range(L, R)] + [(R, y) for y in range(T, B)] + [(x, B) for x in range(R, L, -1)] + [(L, y) for y in range(B, T, -1)]
fr = []
for f in range(16):
    im = uk.copy(); n = len(ring)
    head = int(n * f / 16)
    for k in range(14):
        x, y = ring[(head - k) % n]
        put(im, x, y, YE[4 - min(4, k // 3)] if k < 12 else YE[0])
    fr.append(im)
save('unknown_scan', fr)

# ---------- trash: little scraps tumble down into the grate
tr = small('trash_96.png')
cx, cy = 37, 44
fr = []
for f in range(16):
    im = tr.copy()
    for i, (sx, sy) in enumerate([(14, 12), (58, 16), (30, 8), (50, 26)]):
        t = ((f / 16) + i / 4) % 1
        x = sx + (cx - sx) * t; y = sy + (cy - sy) * (t ** 1.4)
        col = [(196, 192, 186), (150, 146, 140), (104, 101, 98)][min(2, int(t * 3))]
        if t < 0.92:
            put(im, x, y, col); put(im, x + 1, y, col); put(im, x, y + 1, (62, 60, 58)); put(im, x + 1, y + 1, (62, 60, 58))
            if t < 0.6: put(im, x + 1, y - 1, (226, 222, 216))
    fr.append(im)
save('trash_idle', fr)

# ---------- blocked cell: the hazard yellow breathes slowly
bl = small('blocked_96.png')
def isyel(p):
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.08 < h < 0.18 and s > 0.4
ys = [(x, y) for y in range(bl.height) for x in range(bl.width) if isyel(bl.getpixel((x, y)))]
fr = []
for f in range(12):
    k = 0.86 + 0.14 * (0.5 - 0.5 * math.cos(2 * math.pi * f / 12)); im = bl.copy()
    for x, y in ys:
        p = bl.getpixel((x, y)); im.putpixel((x, y), tuple(min(255, int(c * k + (12 if k > 0.97 else 0))) for c in p[:3]) + (255,))
    fr.append(im)
save('blocked_pulse', fr)

# ---------- burnt overlay: embers glow and fade, a thin wisp of smoke rises
bu = small('burnt_96.png')
EM = [(18, 20), (30, 26), (41, 17), (52, 28), (60, 21), (24, 32), (46, 33)]
PAD = 18
fr = []
for f in range(16):
    im = Image.new('RGBA', (bu.width, bu.height + PAD)); im.paste(bu, (0, PAD), bu)
    for i, (x, y) in enumerate(EM):
        v = 0.5 + 0.5 * math.sin(2 * math.pi * f / 16 + i * 1.9)
        if v > 0.25: put(im, x, y + PAD, RED[min(4, int(v * 4))])
        if v > 0.8: put(im, x + 1, y + PAD, RED[2])
    for j in range(2):
        t = ((f / 16) + j / 2) % 1
        wx = 36 + j * 10 + round(2 * math.sin(t * 6 + j)); wy = PAD + 18 - t * 30
        u = max(0.0, t - 0.3) / 0.7                           # common smoke fade (same as events.py)
        keep = 1 - 2 * u if u < 0.3 else 0.4 * (1 - (u - 0.3) / 0.7)
        B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
        g = (128, 125, 120) if t < 0.5 else (92, 90, 88)
        for px_, py_, c in [(wx, wy, g), (wx, wy - 1, g), (wx + 1, wy, (100, 98, 95))]:
            if B4[int(py_) % 4][int(px_) % 4] < keep * 16: put(im, px_, py_, c)
    fr.append(im)
save('burnt_idle', fr)

# ---------- bulbs: off = slow glint on the glass, broken = a tiny spark at the snapped filament now and then
bo = small('bulb_off_96.png'); bb = small('bulb_broken_96.png')
save('bulb_off', [sheen(bo, f, 16, width=4, gain=40, thr=110) for f in range(16)])
fr = []
for f in range(24):
    im = bb.copy(); age = f % 24
    if age < 7: burst(im, 47, 23, age, 3, 5, spread=(-160, -20), sp0=0.9, grav=0.25)
    fr.append(im)
save('bulb_broken', fr)

# ---------- conveyor: the belt moves left, the rails stay still (tile 48 wide, repeat-x)
cv = small('conveyor_96.png'); w = cv.width
fr = []
for f in range(12):
    im = cv.copy(); s = f * w // 12
    for y in range(6, 41):
        for x in range(w): im.putpixel((x, y), cv.getpixel(((x + s) % w, y)))
    fr.append(im)
save('conveyor', fr)

# ---------- trash: disposal (plays once). The dropped part spins, shrinks from the opening size
# down to the grate size and vanishes into the hole; a small ground spark at the end.
part = small('batt_c1_96.png')
OPEN_W, GRATE_W = 52, 12          # inner opening width / grate width at the bottom (art px)
gx, gy = 37, 44                   # grate center
fr = []
N = 16
for f in range(N):
    im = tr.copy()
    t = f / 11                        # the part is gone after frame 11
    if t < 1:
        e = t * t * (3 - 2 * t)       # ease in-out
        wpx = OPEN_W + (GRATE_W - OPEN_W) * e
        sc = wpx / part.width
        p2 = part.resize((max(1, round(part.width * sc)), max(1, round(part.height * sc))), Image.NEAREST)
        p2 = p2.rotate(-540 * e, resample=Image.NEAREST, expand=True)
        cx = gx; cy = 30 + (gy - 30) * e
        k = 1 - 0.92 * e              # darken as it sinks: full colour at the top, near black at the grate
        px_ = p2.load()
        for y in range(p2.height):
            for x in range(p2.width):
                r, g, b_, al = px_[x, y]
                if al: px_[x, y] = (int(r * k), int(g * k), int(b_ * k), al)
        im.paste(p2, (round(cx - p2.width / 2), round(cy - p2.height / 2)), p2)
    else:
        age = f - 11
        burst(im, gx, gy, age, 4, 3, spread=(-165, -15), sp0=1.0, grav=0.3)
    fr.append(im)
save('trash_dispose', fr)

# ---------- switch: closing / opening. The lever rotates about its hinge; closing ends with a click
# spark at the jaw, opening starts with a small arc as the blade leaves the jaw. Canvas = open sprite size.
PIV = (29, 38)                       # hinge pivot in the open sprite
ANG0 = 49.6                          # open lever angle above horizontal
def lever_center(y): return 42 - 0.85 * (y - 25)
# lever alone: the part above the plate as drawn, extended down to the pivot with the row-25 cross-section
lev = Image.new('RGBA', so.size)
for y in range(0, 26):
    for x in range(34, 72):
        p = so.getpixel((x, y))
        if p[3] and abs(x - lever_center(y)) <= 4.5: lev.putpixel((x, y), p)
row25 = [(x, so.getpixel((x, 25))) for x in range(35, 50) if so.getpixel((x, 25))[3]]
for y in range(26, 40):
    sh = round(0.85 * (y - 25))
    for x, p in row25: lev.putpixel((x - sh, y), p)
# base without the lever: drop everything above the plate, patch the plate where the lever crossed it
base = so.copy()
for y in range(0, 26):
    for x in range(so.width): base.putpixel((x, y), (0, 0, 0, 0))
for y in range(26, 34):
    c = lever_center(y)
    for x in range(int(c - 6), int(c + 6)): base.putpixel((x, y), so.getpixel((x + 16, y)))
scl = small('switch_closed_96.png')
closed_full = Image.new('RGBA', so.size); closed_full.paste(scl, (0, so.height - scl.height), scl)
JAW = (61, 13 + so.height - scl.height)
def lever_at(a):
    im = base.copy()
    k = 0.78 + 0.22 * (a / ANG0)      # foreshorten as it lowers so it lands on the closed blade length
    sl = lev.resize((round(lev.width * k), round(lev.height * k)), Image.NEAREST)
    big = Image.new('RGBA', lev.size); big.paste(sl, (round(PIV[0] - PIV[0] * k), round(PIV[1] - PIV[1] * k)), sl)
    r = big.rotate(-(ANG0 - a), resample=Image.NEAREST, center=PIV)
    im.paste(r, (0, 0), r); return im
close = [so.copy()] + [lever_at(a) for a in (38, 25, 12)] + [closed_full.copy() for _ in range(6)]
for i in range(6):
    burst(close[4 + i], JAW[0], JAW[1], i, 5, 2, spread=(-170, -10), sp0=1.2, grav=0.3)
save('switch_close', close)
opn = [closed_full.copy() for _ in range(3)] + [lever_at(a) for a in (12, 25, 38)] + [so.copy() for _ in range(4)]
for i in range(5):
    burst(opn[1 + i], JAW[0], JAW[1], i, 3, 4, spread=(-160, -20), sp0=0.9, grav=0.25)
save('switch_open_anim', opn)

# ---------- placement dust (plays once): when a part is dropped on a cell or rotated, a little dust
# puffs up from the floor along the part's footprint and drifts outward, then thins out.
# Overlay for one 96x96 cell; ground line = the part's lead line (passed in as GY).
DUST = [(168, 162, 152), (138, 132, 122), (108, 103, 96), (80, 76, 71)]
def lcg(seed):
    st = seed * 2654435761 % 2**32
    while True:
        st = (st * 1103515245 + 12345) % 2**31
        yield (st >> 15) / 65536.0           # high bits only, 0..1
def dust_puff(im, x0, y0, r, age, shape):
    m = set(); R = int(math.ceil(r * 1.6))
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            for sx, sy, sr in shape:
                if math.hypot(dx - sx * r, dy - sy * r) <= sr * r + 0.3: m.add((dx, dy)); break
    for dx, dy in m:
        if age > 0.5 and (x0 + dx + y0 + dy) % 2 == 0: continue
        if age > 0.78 and (x0 + dx) % 2 == 0: continue
        if (dx - 1, dy - 1) not in m: c = DUST[0]
        elif (dx + 1, dy + 1) not in m: c = DUST[3]
        elif (dx + dy) > r * 0.3: c = DUST[2]
        else: c = DUST[1]
        put(im, x0 + dx, y0 + dy, c)
def place_dust(GY, L=8, R=88, N=16, W=96, H=96, TOP=None, seed=7):
    """Irregular billowing dust around a part: GY = bottom edge of the footprint, L..R = its extent,
    TOP = its top edge. Puffs start at scattered spots under, beside and around the part at uneven
    times, grow as lumpy clouds, drift and rise unevenly, then thin out."""
    TOP = GY - 30 if TOP is None else TOP
    rnd = lcg(seed); nx = lambda: next(rnd)
    puffs = []
    for i in range(22):
        side = nx()
        if side < 0.4:   x, y = L + (R - L) * nx(), GY + 1 + 4 * nx()          # along the bottom edge
        elif side < 0.58: x, y = L - 2 + 6 * nx(), TOP + (GY - TOP) * nx()       # left end
        elif side < 0.76: x, y = R - 4 + 6 * nx(), TOP + (GY - TOP) * nx()       # right end
        else:            x, y = L + (R - L) * nx(), TOP - 1 + 4 * nx()             # a little over the top edge
        shape = [(0, 0, 0.7 + 0.15 * nx())] + [((nx() - 0.5) * 1.3, (nx() - 0.6) * 1.0, 0.4 + 0.25 * nx()) for _ in range(3 + int(nx() * 2))]
        puffs.append(dict(x=x, y=y, t0=0.38 * nx(), life=0.5 + 0.45 * nx(), r=3.0 + 4.0 * nx(),
                          vx=(x - (L + R) / 2) / (R - L) * 10 + (nx() - 0.5) * 5, rise=5 + 10 * nx(), shape=shape))
    fr = []
    for f in range(N):
        im = Image.new('RGBA', (W, H)); t = f / (N - 1)
        for q in sorted(puffs, key=lambda q: q['y']):
            a = (t - q['t0']) / q['life']
            if a <= 0 or a >= 1: continue
            g = 1 - (1 - a) ** 2                                  # fast out, slow end: billowing
            dust_puff(im, round(q['x'] + q['vx'] * g), round(q['y'] - q['rise'] * g),
                      q['r'] * (0.4 + 0.9 * g), a, q['shape'])
        fr.append(im)
    return fr
pd = place_dust(67, 4, 92, TOP=31)
save('place_dust', pd)
# demo: the cylinder battery dropped onto a cell, with the dust over it
bat = small('batt_c1_96.png'); demo = []
for f in range(18):
    im = Image.new('RGBA', (96, 96))
    drop = [-8, -3, 0][f] if f < 3 else 0
    im.paste(bat, (0, 48 - 18 + drop), bat)
    if f >= 2 and f - 2 < len(pd): im.paste(pd[f - 2], (0, 0), pd[f - 2])
    else: pass
    demo.append(im)
save('place_demo', demo)

# ---------- battery: the yellow band breathes. Level by combo: 1 slow and faint, 2 stronger with a warm
# spill onto the metal beside the band, 3 strongest with an occasional spark at the + terminal.
bt = small('batt_c1_96.png')
def isband(p):
    if p[3] == 0: return False
    h, s_, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.06 < h < 0.2 and s_ > 0.35
band = [(x, y) for y in range(bt.height) for x in range(55, 80) if isband(bt.getpixel((x, y)))]
bset = set(band)
spill = sorted(set((x + dx, y) for x, y in band for dx in (-2, -1, 1, 2)
                   if (x + dx, y) not in bset and 0 <= x + dx < bt.width and bt.getpixel((x + dx, y))[3]))
for lv, (amp, sp, spark) in enumerate([(0.18, 0.0, False), (0.32, 0.35, False), (0.45, 0.55, True)], 1):
    fr = []
    for f in range(16):
        b = 0.5 - 0.5 * math.cos(2 * math.pi * f / 16)
        im = bt.copy()
        for x, y in band:
            p = bt.getpixel((x, y)); k = 1 - amp * 0.6 + amp * b
            lift = int(70 * amp * b)
            im.putpixel((x, y), tuple(min(255, int(c * k) + lift) for c in p[:3]) + (255,))
        if sp and b > 0.35:
            for x, y in spill:
                d = min(abs(x - bx) for bx, by in band if by == y) if any(by == y for _, by in band) else 3
                if d == 1 or (d == 2 and b > 0.7 and (x + y) % 2 == 0):
                    p = bt.getpixel((x, y)); w = sp * (b - 0.35) / 0.65 * (1 if d == 1 else 0.6)
                    im.putpixel((x, y), tuple(int(c * (1 - w) + g * w) for c, g in zip(p[:3], YE[3])) + (255,))
        fr.append(im)
    if spark:
        for st in (0, 9):
            for i in range(6):
                age = i
                burst(fr[(st + i) % 16], 86, 15, age, 4, st + 3, spread=(-150, 20), sp0=1.0, grav=0.28)
    save(f'batt_l{lv}', fr)
