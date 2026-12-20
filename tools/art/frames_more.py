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

# ---------- capacitor: charge fills the whole can left to right as a yellow tint with a bright front,
# then the full can breathes with a dithered halo (readable at a glance)
cap = small('capacitor_96.png')
body = [(x, y) for y in range(cap.height) for x in range(19, 74) if cap.getpixel((x, y))[3]]
bx0, bx1 = min(x for x, _ in body), max(x for x, _ in body)
edge = set((x, y) for x, y in body if any(not (0 <= x + dx < cap.width and 0 <= y + dy < cap.height) or cap.getpixel((x + dx, y + dy))[3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))))
def ytint(p, k):
    v = lum(p) / 255; c = YE[min(4, int(v * 4.6))]
    return tuple(int(a * (1 - k) + b * k) for a, b in zip(p[:3], c))
PADC = 3
fr = []
for f in range(16):
    im = Image.new('RGBA', (cap.width, cap.height + PADC * 2)); im.paste(cap, (0, PADC), cap)
    fill = min(1, f / 10); full = f >= 10
    pulse = 0.5 - 0.5 * math.cos(2 * math.pi * (f - 10) / 6) if full else 0
    front = bx0 + (bx1 - bx0) * fill
    for x, y in body:
        p = cap.getpixel((x, y))
        if x < front - 1: im.putpixel((x, y + PADC), ytint(p, 0.62 + 0.25 * pulse) + (255,))
        elif x <= front + 0.5 and fill < 1: im.putpixel((x, y + PADC), YE[4] + (255,))
    if full:
        for x, y in edge:
            for dx, dy in ((0, -1), (0, 1), (0, -2), (0, 2)):
                X, Y = x + dx, y + dy + PADC
                if 0 <= Y < im.height and im.getpixel((X, Y))[3] == 0 and (X + Y + (abs(dy) == 2)) % 2 == 0 and (abs(dy) == 1 or pulse > 0.5):
                    im.putpixel((X, Y), (YE[3] if abs(dy) == 1 else YE[2]) + (255,))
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
gap = [(x, y) for y in range(10, 21) for x in range(16, 78)
       if rl(x, y) < 80 and any(rl(x - d, y) > 130 for d in (1, 2, 3)) and any(rl(x + d, y) > 130 for d in (1, 2, 3))]
GP = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
fr = []
for f in range(12):
    p = 0.5 - 0.5 * math.cos(2 * math.pi * f / 12); im = rh.copy()
    for x, y in gap:
        flick = 0.5 + 0.5 * math.sin((x + 0.08 * y) * 1.7 + f * 0.9)
        put(im, x, y, GP[min(4, round(1.6 + p * 1.8 + flick * 0.9))])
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
        if t < 0.85:
            g = (128, 125, 120) if t < 0.5 else (92, 90, 88)
            put(im, wx, wy, g); put(im, wx, wy - 1, g)
            if t < 0.5: put(im, wx + 1, wy, (100, 98, 95))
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
        if t > 0.7:                   # dither out at the end
            a = p2.getchannel('A')
            keep = 1 - (t - 0.7) / 0.3
            for y in range(p2.height):
                for x in range(p2.width):
                    if a.getpixel((x, y)) and ((x * 7 + y * 13) % 10) / 10 > keep: p2.putpixel((x, y), (0, 0, 0, 0))
        im.paste(p2, (round(cx - p2.width / 2), round(cy - p2.height / 2)), p2)
    else:
        age = f - 11
        burst(im, gx, gy, age, 4, 3, spread=(-165, -15), sp0=1.0, grav=0.3)
    fr.append(im)
save('trash_dispose', fr)
