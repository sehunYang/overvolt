# Shared drawing helpers for the event sheets (events.py, events2.py): palettes, sparks, smoke, dither.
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


# wire tile (same rows as the board wires)
WROWS = [(17, 16, 15), (174, 171, 169), (112, 108, 106), (70, 70, 71), (17, 16, 15)]
def wire_tile(wd=96, hh=27, wy=11):
    im = Image.new('RGBA', (wd, hh))
    for i, c in enumerate(WROWS):
        for x in range(wd): im.putpixel((x, wy + i), c + (255,))
    return im
