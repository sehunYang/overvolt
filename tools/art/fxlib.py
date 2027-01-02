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


# ground-bin discard lamps (events13): three round lamps on the bin's front panel (bin 73x84 dots)
BIN_LAMPS = [(16, 72), (26, 72), (36, 72), (46, 72), (56, 72)]
def bin_lamp(im, i, state, k=1.0, ox=0, oy=0):
    """state: 'off' dark glass, 'on' lit (k brightness), 'red' warning. Ring 9 dots, glass 7 dots."""
    cx, cy = BIN_LAMPS[i]; cx += ox; cy += oy
    for dy in range(-4, 5):
        for dx in range(-4, 5):
            d = math.hypot(dx, dy) * 1.2
            if d > 5.4: continue
            if d > 4.4: c = (18, 17, 17) if d > 4.9 or dx + dy > 1 else (150, 147, 143)   # steel ring, lit upper left
            else:
                off = (34, 27, 20) if d > 3.2 else (48, 38, 27) if d > 1.6 else (60, 47, 32)
                lit = HEAD if d < 1.3 else HOT if d < 2.3 else YEL if d < 3.4 else AMB
                if state == 'off': c = off
                elif state == 'red': c = mix(off, (255, 196, 110) if d < 1.3 else RED[3] if d < 2.6 else RED[2] if d < 3.6 else RED[1], k)
                else: c = mix(off, lit, k)
                if (dx, dy) in ((-2, -2), (-1, -2), (-2, -1)): c = mix(c, (255, 255, 255), 0.5)   # glass glint
            put(im, cx + dx, cy + dy, c)


# ---- detailed fireball (D17 explosions): a cluster of billows, each shaded as a ball lit from the hot core, heat
# perturbed by deterministic value noise and mapped onto a long ramp with ordered dither between steps, a darker
# rim on the silhouette, cooling outside-in into soot. Used by `explode` and `overload_blast`.
FIRE = [(255, 253, 240), (255, 243, 196), (253, 222, 136), (247, 188, 78), (236, 146, 48), (214, 100, 36),
        (176, 62, 28), (128, 38, 24), (86, 30, 24), (58, 34, 30), (42, 34, 32), (30, 27, 26)]
def _h(ix, iy, s):
    n = (ix * 374761393 + iy * 668265263 + s * 1442695041) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535
def vnoise(x, y, s):
    ix, iy = math.floor(x), math.floor(y); fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b, c, d = _h(ix, iy, s), _h(ix + 1, iy, s), _h(ix, iy + 1, s), _h(ix + 1, iy + 1, s)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
def fbm(x, y, s): return vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.28 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.12
def billows(seed, n=13):
    out = []
    for i in range(n):
        a = math.radians(i * 137.5 + seed * 29); d = math.sqrt((i + 0.5) / n) * 0.62
        r = 0.46 - d * 0.22 + (_h(i, seed, 3) - 0.5) * 0.1
        out.append((math.cos(a) * d, math.sin(a) * d * 0.9, r, d))
    return out
def fireball(im, cx, cy, R, heat, seed=1, rise=0.0, fade=1.0, t=0.0, squash=1.0):
    """Paint a fireball of radius R (dots). heat 1.3 = white flash, 1 = fresh fire, 0.5 = cooling red, 0.15 = soot.
    rise lifts the outer billows (buoyant cooling), fade < 1 dissolves by dither, t scrolls the noise (flicker)."""
    B = billows(seed)
    x0, x1 = int(cx - R * 1.3) - 2, int(cx + R * 1.3) + 2; y0, y1 = int(cy - R * 1.3 - rise) - 2, int(cy + R * 1.2) + 2
    hit = {}
    for y in range(y0, y1):
        for x in range(x0, x1):
            best = None
            wob = None
            for bx, by, br, bd in B:
                ux = (x - cx) / R - bx; uy = (y - cy + rise * bd * 1.6) / (R * squash) - by
                q = (ux * ux + uy * uy) / (br * br)
                if q > 1.3: continue
                if wob is None: wob = (fbm(x / (R * 0.22) + t, y / (R * 0.22) - t * 0.6, seed) - 0.5) * 0.5
                if q < 1 + wob:
                    hgt = math.sqrt(max(0.0, 1 - q)) * br + (0.62 - bd) * 0.25   # front-most billow wins
                    if best is None or hgt > best[0]: best = (hgt, ux / br, uy / br, bd, q)
            if best: hit[(x, y)] = best
    for (x, y), (hgt, nx, ny, bd, q) in hit.items():
        if fade < 1 and not dith(x, y, fade): continue
        core = math.hypot(x - cx, y - cy + rise * 0.3) / R
        # ball shading of the billow: facing the hot core and the top-left reads brighter, its far side darker
        tc = -(nx * (x - cx) + ny * (y - cy + rise * 0.3)) / (R + 1)
        tl = -nx * 0.55 - ny * 0.75
        edge = math.sqrt(max(0.0, q))                                 # 0 at the billow centre, 1 at its edge
        shade = tc * 0.55 + tl * 0.32 - edge ** 3 * 0.35 * max(0.2, 1.3 - heat)
        n = fbm(x / (R * 0.14) + t * 1.3, y / (R * 0.14) + t, seed + 5)
        T = heat * (1.12 - core * 0.72) + shade * (0.35 + 0.35 * heat) + (n - 0.5) * 0.3 - bd * (1.2 - heat) * 0.55
        rim = any((x + dx, y + dy) not in hit for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        k = (1.25 - T) * 8.5
        k += (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.7                   # ordered dither between ramp steps
        k = int(max(0, min(len(FIRE) - 1, k + ((1.5 if heat < 0.9 else 1.0) if rim else 0))))
        put(im, x, y, FIRE[k])

# ---------- Codex picture -> dots
def hard(im, t=160):
    im = im.convert('RGBA'); im.putalpha(im.getchannel('A').point(lambda v: 255 if v > t else 0)); return im
def cut(im, box=None):
    im = im.crop(box) if box else im
    return im.crop(im.getbbox())
RAMP = [8, 16, 25, 34, 44, 55, 68, 83, 100, 120, 144, 172, 200]
def dots(im, g):
    """Shrink to g dots on the long side. Steel goes to a fixed neutral grey ramp, brass and hazard yellow keep
    their colour (plain colour reduction had tinted the steel tan)."""
    s = g / max(im.size); w, h = round(im.width * s), round(im.height * s)
    im = im.resize((w * 4, h * 4), Image.BOX).resize((w, h), Image.NEAREST); o = Image.new('RGBA', (w, h))
    for y in range(h):
        for x in range(w):
            r, gg, b, a = im.getpixel((x, y))
            if a <= 110: continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255, gg / 255, b / 255)
            if ss > 0.42 and vv > 0.3 and hh < 0.18: c = tuple(min(255, v // 10 * 10 + 5) for v in (r, gg, b))
            else:
                l = min(RAMP, key=lambda v: abs(v - lum((r, gg, b)))); c = (l + (l > 40) * 2, l, max(0, l - (l > 40) * 2))
            o.putpixel((x, y), c + (255,))
    return o
