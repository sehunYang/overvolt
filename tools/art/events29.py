# Switch arc (spec 2.2 table: opening a switch while current flows draws an arc, sized by the current).
# Three strengths replace switch_open_anim when the switch is opened under current:
#   switch_arc_1  small current: a thin crackling thread follows the blade a little way and snaps
#   switch_arc_2  medium: a thicker arc with a side branch, holds to half-open, snaps with sparks, jaw warms
#   switch_arc_3  large: white flash, a fat writhing arc held to full open, molten drops, jaw glows red
#                 and cools, a wisp of smoke
# Same 16-frame timing for all three (lever angles below), so code just picks the sheet by current.
# Horizontal sheets have 14 dots of headroom above the 96x64 open sprite (smoke); vertical ones are 96x96
# with the smoke inside the cell. Deterministic: jitter comes from a fixed hash, no random.
import math
from PIL import Image
from fxlib import small, save, put, line, mix, burst, puff, lum, dith, HEAD, HOT, YEL, AMB, EMB, RED

def h(*a):                                  # fixed hash -> 0..1
    s = 0
    for v in a: s = (s * 1103515245 + int(v) * 2654435761 + 12345) % 2**31
    return (s >> 8) % 1000 / 1000

# ---------- horizontal lever (same construction as frames_more.py)
so = small('switch_open_96.png'); scl = small('switch_closed_96.png')
PIV = (29, 38); ANG0 = 49.6
def lever_center(y): return 42 - 0.85 * (y - 25)
lev = Image.new('RGBA', so.size)
for y in range(0, 26):
    for x in range(34, 72):
        p = so.getpixel((x, y))
        if p[3] and abs(x - lever_center(y)) <= 4.5: lev.putpixel((x, y), p)
row25 = [(x, so.getpixel((x, 25))) for x in range(35, 50) if so.getpixel((x, 25))[3]]
for y in range(26, 40):
    sh = round(0.85 * (y - 25))
    for x, p in row25: lev.putpixel((x - sh, y), p)
hbase = so.copy()
for y in range(0, 26):
    for x in range(so.width): hbase.putpixel((x, y), (0, 0, 0, 0))
for y in range(26, 34):
    c = lever_center(y)
    for x in range(int(c - 6), int(c + 6)): hbase.putpixel((x, y), so.getpixel((x + 16, y)))
hclosed = Image.new('RGBA', so.size); hclosed.paste(scl, (0, so.height - scl.height), scl)
def hlever(a):
    k = 0.78 + 0.22 * (a / ANG0)
    sl = lev.resize((round(lev.width * k), round(lev.height * k)), Image.NEAREST)
    big = Image.new('RGBA', lev.size); big.paste(sl, (round(PIV[0] - PIV[0] * k), round(PIV[1] - PIV[1] * k)), sl)
    return big.rotate(-(ANG0 - a), resample=Image.NEAREST, center=PIV)
H = dict(scale=lambda a: (0.78 + 0.22 * a / ANG0) / 0.78, base=hbase, closed=hclosed, opened=so, lever=hlever, piv=PIV, ang=ANG0, jaw=(61, 13 + so.height - scl.height), up=(0, -1))

# ---------- vertical lever (same construction as vstates.py)
vso, vsc = small('v_swo_96.png'), small('v_swc_96.png')
VP = (48, 62); VT = (75, 30)
def segd(x, y, a, b):
    ax, ay = a; bx, by = b; t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
    return math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))
vlev = Image.new('RGBA', (96, 96))
for y in range(96):
    for x in range(96):
        p = vso.getpixel((x, y))
        if p[3] and segd(x, y, VP, VT) <= 5 and y < VP[1] - 3 and p != vsc.getpixel((x, y)): vlev.putpixel((x, y), p)
vbase = vsc.copy()
for y in range(18, VP[1] - 2):
    for x in range(42, 55): vbase.putpixel((x, y), vso.getpixel((x, y)))
VANG = math.degrees(math.atan2(VT[0] - VP[0], VP[1] - VT[1]))
V = dict(scale=lambda a: 1, base=vbase, closed=vsc, opened=vso, lever=lambda a: vlev.rotate(VANG - a, resample=Image.NEAREST, center=VP),
         piv=VP, ang=VANG, jaw=(48, 26), up=(0, -1))

FR = [0, 0.06, 0.14, 0.24, 0.36, 0.5, 0.66, 0.83, 1] + [1] * 7     # lever opening, as a share of the open angle
LV = {1: dict(snap=3, w=0, branch=0, drops=2, heat=0, smoke=0),
      2: dict(snap=5, w=1, branch=1, drops=5, heat=1, smoke=0),
      3: dict(snap=9, w=2, branch=2, drops=9, heat=2, smoke=1)}

def tip_of(lay, piv, L):
    """Point on the blade that sat in the jaw: along the lever (toward its far end) at the closed contact distance."""
    best, bp = -1, None
    for y in range(lay.height):
        for x in range(lay.width):
            if lay.getpixel((x, y))[3] > 0:
                d = math.hypot(x - piv[0], y - piv[1])
                if d > best: best, bp = d, (x, y)
    return (round(piv[0] + (bp[0] - piv[0]) / best * L), round(piv[1] + (bp[1] - piv[1]) / best * L))

def glow(im, cx, cy, r, amt):
    """Warm light thrown on the plate around the arc: lift what's there toward yellow, dithered at the edge."""
    for y in range(int(cy - r), int(cy + r) + 1):
        for x in range(int(cx - r), int(cx + r) + 1):
            if not (0 <= x < im.width and 0 <= y < im.height): continue
            d = math.hypot(x - cx, y - cy) / r
            p = im.getpixel((x, y))
            if d >= 1 or not p[3] or not dith(x, y, (1 - d) * amt): continue
            im.putpixel((x, y), mix(p, HOT if d < 0.4 else YEL, 0.35 + 0.3 * (1 - d)) + (255,))

def arc(im, a, b, f, w, branch, seed):
    """Jagged bolt from a to b: white core, yellow halo of width w; a few side branches."""
    ax, ay = a; bx, by = b; L = math.hypot(bx - ax, by - ay); n = max(3, int(L / 3))
    nx, ny = (-(by - ay) / L, (bx - ax) / L) if L else (0, 1)
    amp = min(4.0, 1 + L / 8)
    pts = [(ax, ay)]
    for i in range(1, n):
        t = i / n; j = (h(seed, f, i) - 0.5) * 2 * amp * math.sin(math.pi * t)
        pts.append((ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j))
    pts.append((bx, by))
    halo = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        m = max(1, int(max(abs(x1 - x0), abs(y1 - y0))))
        for k in range(m + 1): halo.append((x0 + (x1 - x0) * k / m, y0 + (y1 - y0) * k / m))
    for x, y in halo:
        for dx in range(-w, w + 1):
            for dy in range(-w, w + 1):
                if 0 < abs(dx) + abs(dy) <= w: put(im, x + dx, y + dy, YEL if abs(dx) + abs(dy) == w else HOT)
    for i in range(branch):
        k = 1 + int(h(seed, f, 50 + i) * (len(pts) - 2)); x0, y0 = pts[k]
        s = 1 if h(seed, f, 60 + i) > 0.5 else -1; ln = 3 + int(h(seed, f, 70 + i) * 4)
        x1, y1 = x0 + nx * s * ln + (h(seed, f, 80 + i) - 0.5) * 3, y0 + ny * s * ln + (h(seed, f, 90 + i) - 0.5) * 3
        line(im, x0, y0, x1, y1, YEL); put(im, x1, y1, HOT)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): line(im, x0, y0, x1, y1, HEAD)

def heat_jaw(im, jaw, t):
    """Jaw metal glowing: red-orange at t=1, gone at t=0 (only metal pixels near the contact)."""
    if t <= 0: return
    jx, jy = jaw
    for y in range(jy - 5, jy + 7):
        for x in range(jx - 5, jx + 6):
            if not (0 <= x < im.width and 0 <= y < im.height): continue
            p = im.getpixel((x, y)); d = math.hypot(x - jx, (y - jy) * 1.2) / 6
            if p[3] and d < 1 and lum(p) > 40 and dith(x, y, t * (1 - d) * 1.6):
                im.putpixel((x, y), mix(p, RED[3] if t > 0.6 and d < 0.5 else RED[2], 0.75 * t + 0.15) + (255,))

def sheet(S, lvl, top):
    P = LV[lvl]; ox, oy = 0, top
    W, Hh = S['opened'].width, S['opened'].height + top
    jaw = (S['jaw'][0] + ox, S['jaw'][1] + oy); piv = (S['piv'][0], S['piv'][1] + oy)
    frames = []
    for f, fr in enumerate(FR):
        im = Image.new('RGBA', (W, Hh))
        if f == 0: im.paste(S['closed'], (0, top), S['closed'])
        elif f >= 8: im.paste(S['opened'], (0, top), S['opened'])
        else:
            im.paste(S['base'], (0, top), S['base'])
            lay = S['lever'](S['ang'] * fr); L2 = Image.new('RGBA', (W, Hh)); L2.paste(lay, (0, top), lay)
        # tip of the blade this frame
        Lc = math.hypot(jaw[0] - piv[0], jaw[1] - piv[1]) * S['scale'](S['ang'] * fr)
        if 1 <= f <= 7: tip = tip_of(L2, piv, Lc)
        elif f >= 8:
            L3 = Image.new('RGBA', (W, Hh)); lay = S['lever'](S['ang']); L3.paste(lay, (0, top), lay); tip = tip_of(L3, piv, Lc)
        live = 1 <= f < P['snap']
        if lvl == 3 and f == 1: glow(im, jaw[0], jaw[1], 16, 1.0)
        if live:
            mx, my = (tip[0] + jaw[0]) / 2, (tip[1] + jaw[1]) / 2
            glow(im, mx, my, 7 + 4 * P['w'] + (2 if f % 2 else 0), 0.55 + 0.2 * P['w'])
        heat_jaw(im, jaw, 0 if f == 0 else (1 if f < P['snap'] else max(0, 1 - (f - P['snap'] + 1) / (6 + 2 * P['heat']))) * P['heat'] / 2)
        if 1 <= f <= 7: im.paste(L2, (0, 0), L2)
        if live:
            w = P['w'] if lvl < 3 else (2 if f % 3 else 1)
            arc(im, tip, jaw, f, w if f > 1 or lvl > 1 else 0, P['branch'], lvl)
            put(im, jaw[0], jaw[1], HEAD); put(im, tip[0], tip[1], HEAD)
        age = f - P['snap']                  # snap: sparks fly from the jaw and the blade tip
        if age >= 0:
            burst(im, jaw[0], jaw[1], age, P['drops'], 3 + lvl, spread=(-170, -10), sp0=1.0 + 0.25 * lvl, grav=0.3, life0=3 + lvl)
            if lvl > 1: burst(im, tip[0], tip[1], age, P['drops'] // 2, 9 + lvl, spread=(-150, 30), sp0=0.9, grav=0.32, life0=3)
        if f in (1, 2) and lvl > 1:
            burst(im, jaw[0], jaw[1], f - 1, 2 + lvl, 20 + lvl, spread=(-160, -20), sp0=1.1, grav=0.3)
        if P['smoke'] and f >= P['snap'] - 1:
            sa = (f - P['snap'] + 1) / 8
            if sa <= 1: puff(im, jaw[0] + 1, jaw[1] - 3 - 9 * sa, 2.2 + 1.8 * sa, sa, f)
        frames.append(im)
    return frames

if __name__ == '__main__':
    for lvl in (1, 2, 3):
        save(f'switch_arc_{lvl}', sheet(H, lvl, 14))
        save(f'v_switch_arc_{lvl}', sheet(V, lvl, 0))
