# State motions for the vertical parts (D17), the same rules as the horizontal sheets, re-applied to the
# vertical drawings (assets/px/v_*_96.png). Deterministic: no random. Every sheet is 96 wide per frame; sheets
# that need room above the part for smoke or sparks say how many rows they add on top (TOP) so the code can
# line the part up with its cell.
# Output: $ART_OUT/anim/v_*.png (x4).
import math, colorsys
from PIL import Image
from fxlib import *

YE = [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)]
GAPPAL = {'on': [(96, 84, 60), (150, 124, 66), (214, 176, 86), (246, 224, 150), (255, 246, 210)],
          'hot': [(96, 22, 16), (150, 34, 22), (210, 62, 34), (246, 120, 48), (255, 196, 110), (255, 236, 180)]}
WIREHOT = [None, [(70, 40, 36), (120, 64, 56)], [(110, 34, 26), (178, 62, 40)]]
def pad_top(im, top):
    o = Image.new('RGBA', (im.width, im.height + top)); o.paste(im, (0, top), im); return o
def sheen(base, f, N, width=5, gain=46, thr=95, slope=0.6):
    """A slow diagonal metal glint sweeping across once per cycle (same as frames_more.sheen)."""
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

# ================= resistor: the windings run across, so the gaps are light pixels with wire above and below
vr = small('v_res_96.png')
def L(im, x, y): p = im.getpixel((x, y)); return lum(p) if p[3] else 0
RBOX = (38, 36, 61, 60)
gaps, wire = [], []
for y in range(RBOX[1], RBOX[3]):
    for x in range(RBOX[0], RBOX[2]):
        l = L(vr, x, y)
        if not vr.getpixel((x, y))[3]: continue
        if l > 100 and any(L(vr, x, y - d) < 70 for d in (1, 2, 3)) and any(L(vr, x, y + d) < 70 for d in (1, 2, 3)):
            gaps.append((x, y))
        elif l <= 100: wire.append((x, y, 0 if l < 60 else 1))
def coil(kind, f, N, lv=0, src=vr, gp=gaps, wr=wire):
    """The resistor's gap_frames rule: the wave runs along the coil (down the part), flicker per gap pixel."""
    pal = GAPPAL[kind]; p = 0.5 - 0.5 * math.cos(2 * math.pi * f / N); im = src.copy()
    for x, y in gp:
        u = y + 0.08 * x; flick = 0.5 + 0.5 * math.sin(u * 1.7 + f * 0.9 * (1 + lv * 0.4))
        base = 1 + lv if kind == 'hot' else 1
        put(im, x, y, pal[min(round(base + p * 2 + flick * 0.8), len(pal) - 1)])
    if kind == 'hot' and WIREHOT[lv]:
        for x, y, k in wr: put(im, x, y, WIREHOT[lv][k])
    return im
save('v_res_on', [coil('on', f, 12) for f in range(12)])
TOPR = 40                                                  # rows added above for the overheat smoke
ytopR = TOPR + 17                                           # top end cap of the body in the padded frame
for lv, (count, maxr, rise) in enumerate([(3, 6.0, 26), (4, 8.0, 32), (6, 10.0, 40)], 1):
    fr = []
    for f in range(12):
        im = pad_top(coil('hot', f, 12, lv - 1), TOPR)
        ps = []
        for i in range(count):                              # puffs billow up off the hot coil and past the top
            age = ((f / 12) + i / count) % 1.0
            x = 49 + ((i * 37) % 9) - 4 + round(3 * math.sin(age * 3.0 + i)) + round(age * 5)
            y = TOPR + 40 - round(age ** 1.1 * (rise + 22))
            ps.append((age, x, y, 2.5 + (maxr - 2.5) * math.sqrt(age)))
        for age, x, y, r in sorted(ps, reverse=True): puff(im, x, y, r, age, f)
        if lv >= 2 and f % (4 if lv == 2 else 2) == 0:
            for sx, sy in [(62, TOPR + 44 - (f % 3)), (36, TOPR + 50 - (f % 4))][:lv - 1]:
                put(im, sx, sy, (255, 200, 80)); put(im, sx, sy - 1, (255, 140, 40))
        fr.append(im)
    save(f'v_res_l{lv}', fr)
# burnout: white heat -> pop -> charred, sparks fan out of the coil, smoke rises (same timing as res_burnout)
burnt = small('burnt_96.png').rotate(90, expand=True)
L3 = [pad_top(coil('hot', f, 12, 2), TOPR) for f in range(12)]
bx, by = 49 - burnt.width // 2, TOPR + 48 - burnt.height // 2
fr = []
for f in range(26):
    if f < 4:
        im = L3[f % 12].copy(); k = (f + 1) / 4
        for x, y in gaps: put(im, x, y + TOPR, mix(im.getpixel((x, y + TOPR)), HEAD, k * 0.8))
    else:
        t = (f - 4) / 21; im = Image.new('RGBA', L3[0].size)
        for y in range(96):
            for x in range(96):
                p = vr.getpixel((x, y))
                if not p[3]: continue
                zone = 0 if (y < 17 or y > 78) else 0.55 if (y < 30 or y > 65) else 1.0
                c = mix(p[:3], char(p), min(1, t * 2.2) * zone)
                if f == 4 and (x, y) in set(gaps): c = HEAD
                put(im, x, y + TOPR, c)
        cov = min(1, max(0, (t - 0.15) * 1.6))
        for y in range(burnt.height):
            for x in range(burnt.width):
                p = burnt.getpixel((x, y))
                if p[3] and dith(x, y, cov) and im.getpixel((bx + x, by + y))[3]: put(im, bx + x, by + y, p)
        if f == 4:
            for ang in range(0, 360, 12): put(im, 49 + math.cos(math.radians(ang)) * 14, TOPR + 48 + math.sin(math.radians(ang)) * 20, HOT)
        for i, (dx, delay, rmax, rise) in enumerate([(0, 0, 12, 46), (-8, 2, 7, 30), (9, 3, 6, 26)]):
            age = (f - 4 - delay) / 21
            if 0 <= age < 1: puff(im, 49 + dx + age * 5, TOPR + 40 - age ** 1.1 * rise, 3 + (rmax - 3) * math.sqrt(age), age, f)
        xc, yc = 49, TOPR + 44                              # sparks out of the coil: a dome over it, all dying together
        burst(im, xc, yc - 6, f - 4, 24, 3, spread=(-180, 0), sp0=5.2, grav=0.5, life0=12)
        burst(im, xc - 8, yc, f - 4, 12, 12, spread=(-200, -100), sp0=3.4, grav=0.45, life0=12)
        burst(im, xc + 8, yc, f - 4, 12, 8, spread=(-80, 20), sp0=3.4, grav=0.45, life0=12)
        burst(im, xc - 4, yc - 8, f - 4, 10, 27, spread=(-152, -118), sp0=6.0, grav=0.5, life0=12)
        burst(im, xc + 4, yc - 8, f - 4, 10, 31, spread=(-62, -28), sp0=6.0, grav=0.5, life0=12)
        burst(im, xc, yc - 10, f - 4, 12, 21, spread=(-118, -62), sp0=7.4, grav=0.5, life0=12)
    fr.append(im)
save('v_res_burnout', [fr[i] for i in [1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25]])
cb = Image.new('RGBA', (96, 96 + TOPR)); cb.paste(fr[-1], (0, 0), fr[-1])
fr = []
for f in range(16):                                         # charred idle: embers and a wisp (as burnt_idle)
    im = fr_last = cb.copy()
    for i, (x, y) in enumerate([(44, 40), (52, 46), (47, 52), (55, 42), (42, 56)]):
        v = 0.5 + 0.5 * math.sin(2 * math.pi * f / 16 + i * 1.9)
        if v > 0.3: put(im, x, y + TOPR, RED[min(4, int(v * 4))])
    for j in range(2):
        for k in range(7):
            t = ((f / 16) + j / 2 - k * 0.035) % 1
            wx = 46 + j * 8 + round(2.2 * math.sin(t * 7 + j)); wy = TOPR + 34 - t * 30
            g = SMOKE[0] if t < 0.3 else SMOKE[1] if t < 0.6 else SMOKE[2]
            if dith(wx, wy, smoke_keep(t) * (1.1 - k * 0.09)): put(im, wx, wy, g)
    fr.append(im)
save('v_res_burnt_idle', fr)

# ================= rheostat: warm ceramic strips between the turns are the gaps; the rod runs on the right
vh = small('v_rheo_96.png')
hgaps = [(x, y) for y in range(20, 76) for x in range(36, 53)
         if vh.getpixel((x, y))[3] and vh.getpixel((x, y))[0] - vh.getpixel((x, y))[2] > 18 and lum(vh.getpixel((x, y))) > 100]
def rcoil(f):
    p = 0.5 - 0.5 * math.cos(2 * math.pi * f / 12); im = vh.copy()
    for x, y in hgaps:
        flick = 0.5 + 0.5 * math.sin((y + 0.08 * x) * 1.7 + f * 0.9)
        put(im, x, y, GAPPAL['on'][min(4, round(1 + p * 2 + flick * 0.8))])
    return im
save('v_rheostat_on', [rcoil(f) for f in range(12)])
def vknob(im, y, x0=50):
    """The slider clasps the rod (cols 55-57) and reaches left onto the windings with a spring finger."""
    for x in range(x0, x0 + 11):
        for yy in range(y - 4, y + 5):
            edge = x in (x0, x0 + 10) or yy in (y - 4, y + 4)
            c = MET[0] if edge else MET[4] if (x == x0 + 1 or yy == y - 3) else MET[3] if yy < y else MET[2] if x < x0 + 8 else MET[1]
            put(im, x, yy, c)
    for x in (x0 + 5, x0 + 6): put(im, x, y - 4, MET[0]); put(im, x, y + 4, MET[0])   # the rod runs through
    put(im, x0 + 2, y - 2, (190, 188, 184))
    for x in range(x0 - 4, x0):                             # finger onto the coil
        put(im, x, y - 1, MET[0]); put(im, x, y, MET[4] if x % 2 else MET[3]); put(im, x, y + 1, MET[0])
KY = [30 + round(36 * (0.5 - 0.5 * math.cos(math.pi * f / 11))) for f in range(12)]
KY = KY + KY[::-1]
fr = []
for f, y in enumerate(KY):
    im = vh.copy(); vknob(im, y)
    if 0 < f < len(KY) - 1 and KY[f] != KY[f - 1]:
        cx_ = 45
        if f % 3 == 0:
            for dx, dy in [(0, 0), (0, 1), (-1, 0)]: put(im, cx_ + dx, y + dy, HEAD)
        burst(im, cx_, y, f % 4 + 1, 4, f, spread=(-200, -100), sp0=1.5, grav=0.32, life0=3)
        burst(im, cx_, y, (f + 2) % 4 + 1, 3, f + 5, spread=(-220, -150), sp0=1.2, grav=0.3, life0=3)
    fr.append(im)
save('v_rheo_slide', fr)
print('TOP rows: v_res_l*/v_res_burnout/v_res_burnt_idle', TOPR)

def isband(p):
    if p[3] == 0: return False
    h, s_, v = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3])); return 0.06 < h < 0.2 and s_ > 0.35
def isy(c):
    if c[3] == 0: return False
    h, s_, v = colorsys.rgb_to_hsv(*(x / 255 for x in c[:3])); return 0.08 < h < 0.2 and s_ > 0.35 and v > 0.4
def wisp(im, x0, y0, f, n=16, rise=26):
    for j in range(2):
        for k in range(7):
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
def body_rows(im):
    a = im.getchannel('A'); w = [sum(1 for x in range(im.width) if a.getpixel((x, y))) for y in range(im.height)]
    return next(y for y in range(im.height) if w[y] > 8), next(y for y in range(im.height - 1, -1, -1) if w[y] > 8)

# ================= battery (the band runs across near the top; + terminal at the top)
vb = small('v_batt_96.png'); BY0, BY1 = body_rows(vb)
band = [(x, y) for y in range(96) for x in range(96) if isband(vb.getpixel((x, y)))]; bset = set(band)
spill = sorted(set((x, y + d) for x, y in band for d in (-2, -1, 1, 2) if (x, y + d) not in bset and vb.getpixel((x, y + d))[3]))
for lv, (amp, sp, spark) in enumerate([(0.18, 0.0, False), (0.32, 0.35, False), (0.45, 0.55, True)], 1):
    fr = []
    for f in range(16):
        b = 0.5 - 0.5 * math.cos(2 * math.pi * f / 16); im = vb.copy()
        for x, y in band:
            p = vb.getpixel((x, y)); k = 1 - amp * 0.6 + amp * b; lift = int(70 * amp * b)
            put(im, x, y, tuple(min(255, int(c * k) + lift) for c in p[:3]))
        if sp and b > 0.35:
            for x, y in spill:
                d = min(abs(y - by_) for bx_, by_ in band if bx_ == x) if any(bx_ == x for bx_, _ in band) else 3
                if d == 1 or (d == 2 and b > 0.7 and (x + y) % 2 == 0):
                    p = vb.getpixel((x, y)); w = sp * (b - 0.35) / 0.65 * (1 if d == 1 else 0.6)
                    put(im, x, y, mix(p[:3], YE[3], w))
        fr.append(im)
    if spark:
        for st in (0, 9):
            for i in range(6): burst(fr[(st + i) % 16], 48, BY0 - 1, i, 4, st + 3, spread=(-160, -20), sp0=1.0, grav=0.28)
    save(f'v_batt_l{lv}', fr)
def band_at(k, dead=0.0, src=vb):
    im = src.copy()
    for x, y in band:
        p = vb.getpixel((x, y)); l = lum(p); grey = (int(l * 0.42 + 18), int(l * 0.40 + 17), int(l * 0.38 + 16))
        put(im, x, y, mix(mix(p[:3], mix(p[:3], (40, 34, 24), 0.7), 1 - k), grey, dead))
    return im
save('v_batt_low', [band_at(k) for k in [0.9, 0.7, 0.75, 0.08, 0.7, 0.65, 0.6, 0.65, 0.05, 0.6, 0.12, 0.65]])
save('v_batt_dead', [band_at(k, max(0, (i - 5) / 4)) for i, k in enumerate([0.7, 0.2, 0.65, 0.1, 0.5, 0.05, 0.3, 0, 0, 0])])
TOPB = 26
def vheat(t, f):
    im = vb.copy()
    for y in range(96):
        for x in range(96):
            p = vb.getpixel((x, y))
            if not p[3]: continue
            l = lum(p)
            if BY0 <= y <= BY1:
                put(im, x, y, mix(p[:3], RED[min(3, int(l / 64 + t * 0.9))], min(1, t * 1.05) * (0.45 + 0.4 * (l / 255))))
                if t > 0.5 and l > 150 and dith(x + f, y, (t - 0.5) * 0.9): put(im, x, y, RED[4] if t < 0.9 else HOT)
            else:                                           # leads warm up too, fading with distance from the body
                d = BY0 - y if y < BY0 else y - BY1
                w = round(t * max(0.0, 1 - d / 14) ** 1.3 * 6) / 6
                if w > 0: put(im, x, y, mix(p[:3], RED[3] if l > 120 else RED[1], w * 0.85))
    sw = 1 + 0.12 * t * t                                    # swell across (the body is upright)
    body = im.crop((0, BY0, 96, BY1 + 1)); nw = int(round(96 * sw)); body = body.resize((nw, body.height), Image.NEAREST)
    o = Image.new('RGBA', (96, 96 + TOPB)); rest = im.copy()
    for y in range(BY0, BY1 + 1):
        for x in range(96): rest.putpixel((x, y), (0, 0, 0, 0))
    o.paste(rest, (0, TOPB), rest)
    dx = [0, 1, -1, 1, 0, -1, 1, -1, 1, 0][f % 10] if t > 0.3 else 0
    o.paste(body, (-(nw - 96) // 2 + dx, TOPB + BY0), body)
    return o
fr = []
for f in range(10):
    t = min(1, f / 7); im = vheat(t, f)
    if f >= 4: puff(im, 48, TOPB + BY0 - 2 - (f - 4) * 2.5, 3 + (f - 4) * 0.6, (f - 4) / 10, f)
    if f >= 6: burst(im, 50, TOPB + BY0, f - 6, 5, f, spread=(-160, -20), sp0=1.6, grav=0.3)
    fr.append(im)
save('v_batt_short', fr)
SOOT = [(42, 44, 11), (54, 60, 10), (44, 70, 8), (56, 38, 7), (40, 56, 6)]
def vbattery(soot, band_k, f=0):
    im = Image.new('RGBA', (96, 96 + TOPB)); im.paste(vb, (0, TOPB), vb)
    for y in range(BY0, BY1 + 1):
        for x in range(96):
            p = vb.getpixel((x, y))
            if not p[3]: continue
            c = p[:3]
            if (x, y) in bset:
                l = lum(p); dead = (int(l * 0.42 + 18), int(l * 0.40 + 17), int(l * 0.38 + 16))
                c = mix(dead, p[:3], min(1, band_k)) if band_k <= 1 else mix(p[:3], HOT, min(1, band_k - 1))
            heat = max((1 - math.hypot((x - sx) * 1.4, y - sy) / r) for sx, sy, r in SOOT)
            if heat > 0 and dith(x, y, soot * min(1, heat * 3.2)): c = mix(c, char(p), 0.6 + 0.35 * min(1, heat * 2))
            put(im, x, y + TOPB, c)
    return im
EMB_V = [(48, TOPB + BY0), (51, TOPB + BY0 - 2), (42, TOPB + 44), (54, TOPB + 60), (46, TOPB + 70)]
fr = []
for f in range(12):
    im = vbattery(1.0, 0.0, f); embers(im, EMB_V, f); wisp(im, 44, TOPB + BY0 - 2, f, 12, 22); fr.append(im)
save('v_batt_down', fr)
fr = []
for f, (k, so) in enumerate(zip([0.0, 0.6, 0.0, 0.9, 0.2, 1.35, 1.2, 1.1, 1.0, 1.0], [1.0, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0.05, 0.0, 0.0])):
    im = vbattery(so, k, f)
    if f in (5, 6):
        for x, y in spill:
            if abs(min((abs(y - by_) for bx_, by_ in band if bx_ == x), default=9)) == 1:
                put(im, x, y + TOPB, mix(vb.getpixel((x, y))[:3], YEL, 0.55 if f == 5 else 0.3))
    if f in (5, 6): burst(im, 48, TOPB + BY0 - 1, f - 5, 5, 4, spread=(-160, -20), sp0=1.4, grav=0.3, life0=3)
    fr.append(im)
save('v_batt_restore', fr)

# ================= capacitor (the light stripe runs down the middle; rounded end cap at the top)
vc = small('v_cap_96.png'); CY0, CY1 = body_rows(vc)
stripe = [(x, y) for y in range(CY0 + 14, CY1 - 2) for x in range(43, 53) if vc.getpixel((x, y))[3] and lum(vc.getpixel((x, y))) > 105]
sy0, sy1 = min(y for _, y in stripe), max(y for _, y in stripe)
fr = []
for f in range(12):
    im = vc.copy(); front = sy0 + (sy1 - sy0) * f / 11
    for x, y in stripe:
        if y <= front:
            v = lum(vc.getpixel((x, y))) / 255
            put(im, x, y, YE[4] if (y >= front - 1 and f < 11) else YE[min(4, int(1.6 + v * 2.2))])
    fr.append(im)
save('v_cap_charge', fr)
charged = fr[-1]
save('v_cap_idle', [sheen(vc, f, 16) for f in range(16)])
TOPC = 44
fr = []
for f in range(16):
    base = charged if f < 2 else vc; im = pad_top(base, TOPC); cy = TOPC + (CY0 + CY1) // 2
    if f in (1, 2):
        for y in range(CY0, CY1 + 1):
            for x in range(96):
                if vc.getpixel((x, y))[3] and dith(x, y, 0.75 if f == 1 else 0.35): put(im, x, y + TOPC, HEAD if f == 1 else HOT)
    for i in range(3):
        age = (f - 3 - i * 2) / 13
        if 0 <= age < 1: puff(im, 48 + (i - 1) * 6 + age * 4, cy - 14 - age * 26, 4 + 7 * math.sqrt(age), age, f)
    if f >= 1: burst(im, 48, cy - 6, f - 1, 16, 5, spread=(-180, 0), sp0=3.6, grav=0.42, life0=7)
    if f >= 2: burst(im, 44, TOPC + CY0 + 4, f - 2, 8, 13, spread=(-170, -60), sp0=2.6, grav=0.4, life0=6)
    if f >= 2: burst(im, 52, TOPC + CY1 - 6, f - 2, 8, 19, spread=(-120, -10), sp0=2.6, grav=0.4, life0=6)
    fr.append(im)
save('v_cap_pop', [fr[i] for i in [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 15]])
TOPEND = CY0 + 12                                           # the rounded end cap at the top
def vcharred():
    im = vc.copy()
    for y in range(CY0, CY1 + 1):
        for x in range(96):
            p = vc.getpixel((x, y))
            if p[3]: put(im, x, y, char(p) if y > TOPEND or 43 <= x <= 52 else mix(p[:3], char(p), 0.7))
    for y in range(CY0, CY0 + 8):                           # the blown end: torn open, dark inside
        for x in range(36, 62):
            if math.hypot((x - 49) / 10, (y - CY0) / 7) < 1 and im.getpixel((x, y))[3]:
                put(im, x, y, (22, 18, 16) if (x + y) % 3 else (44, 30, 24))
    return im
cch = vcharred()
def vswollen(src, s):
    body = src.crop((0, CY0, 96, CY1 + 1)); nw = int(round(96 * s)); body = body.resize((nw, body.height), Image.NEAREST)
    o = src.copy()
    for y in range(CY0, CY1 + 1):
        for x in range(96): o.putpixel((x, y), (0, 0, 0, 0))
    o.paste(body, (-(nw - 96) // 2, CY0), body); return o
fr = []
for f in range(20):
    if f < 5:
        im = charged.copy(); t = (f + 1) / 5
        for x, y in stripe:
            if dith(x + f, y, 0.4 + t * 0.6): put(im, x, y, RED[min(4, 2 + int(t * 2.5))] if t < 0.8 else HEAD)
        for y in range(CY0, CY1 + 1):
            for x in range(96):
                if vc.getpixel((x, y))[3] and (x, y) not in set(stripe): put(im, x, y, mix(im.getpixel((x, y))[:3], RED[1], t * 0.35))
        im = pad_top(vswollen(im, 1 + 0.1 * t * t), TOPC)
    else:
        im = pad_top(cch, TOPC)
        if f == 5:
            for y in range(CY0, CY1 + 1):
                for x in range(96):
                    if vc.getpixel((x, y))[3] and dith(x, y, 0.7): put(im, x, y + TOPC, HEAD)
    g = f - 5; ex, ey = 48, TOPC + CY0 + 2                  # the end cap flies off upward with a jet of sparks
    if g >= 0:
        cx_ = ex + 3 + g * 1.5; cy_ = ey - 5 * g + 0.55 * g * g
        if cy_ < TOPC + CY1:
            for dx, dy in [(0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (-1, 0)]: put(im, cx_ + dx, cy_ + dy, MET[3] if dy < 1 else MET[1])
        burst(im, ex, ey, g, 18, 7, spread=(-130, -50), sp0=4.2, grav=0.4, life0=8)
        burst(im, ex - 4, ey + 4, g, 12, 15, spread=(-180, -100), sp0=3.0, grav=0.42, life0=7)
        if g >= 1: burst(im, ex + 4, ey + 4, g - 1, 8, 23, spread=(-80, 0), sp0=2.4, grav=0.4, life0=6)
        for i in range(3):
            age = (g - i * 2) / 14
            if 0 <= age < 1: puff(im, 44 + i * 5 + age * 6, ey - 4 - age * 30, 4 + 7 * math.sqrt(age), age, f)
    fr.append(im)
save('v_cap_overvolt', [fr[i] for i in [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17, 19]])
fr = []
for f in range(16):
    im = pad_top(cch, TOPC)
    embers(im, [(42, TOPC + CY0 + 3), (48, TOPC + CY0 + 5), (54, TOPC + CY0 + 2), (47, TOPC + CY0 + 30)], f, 16)
    wisp(im, 44, TOPC + CY0, f, 16, 30); fr.append(im)
save('v_cap_burnt_idle', fr)

# ================= bulb (glass points right out of the upright socket)
lit, off, brk = small('v_bulb_lit_96.png'), small('v_bulb_96.png'), small('v_bulb_broken_96.png')
glass = [(x, y) for y in range(96) for x in range(96) if isy(lit.getpixel((x, y)))]
gset = set(glass)
edge_out = [(x, y) for y in range(96) for x in range(96) if not lit.getpixel((x, y))[3]
            and min((abs(x - a) + abs(y - b) for a, b in glass if abs(x - a) <= 3 and abs(y - b) <= 3), default=99) <= 3]
def halo_d(x, y): return min(abs(x - a) + abs(y - b) for a, b in glass if abs(x - a) <= 3 and abs(y - b) <= 3)
HD = {(x, y): halo_d(x, y) for x, y in edge_out}
def bright(c, p): return tuple(min(255, int(v * p)) for v in c[:3])
B3 = []
for lv, fl in enumerate([[1, 1.03, 0.98, 1.04, 1, 0.97], [1, 1.08, 0.94, 1.12, 1.02, 0.9], [1.05, 1.2, 0.85, 1.25, 1.1, 0.8]], 1):
    fr = []
    for i, p in enumerate(fl):
        im = Image.new('RGBA', (96, 96))
        if lv >= 2:
            R = 2 if lv == 2 else 3 + (i % 2)
            for (x, y), d in HD.items():
                if d <= R and (x + y + i) % 2 == 0: im.putpixel((x, y), (242, 193, 78, 170 if lv == 2 else 210))
        b = lit.copy()
        for x, y in glass: put(b, x, y, bright(b.getpixel((x, y)), p))
        im.alpha_composite(b); fr.append(im)
    save(f'v_bulb_l{lv}', fr)
    if lv == 3: B3 = fr
save('v_bulb_off', [sheen(off, f, 16, width=4, gain=40, thr=110) for f in range(16)])
FX, FY = 75, 47                                                 # snapped end of the sideways filament stem (v_bulb_broken)
fr = []
for f in range(24):
    im = brk.copy()
    if f < 7: burst(im, FX, FY, f, 3, 5, spread=(-160, -20), sp0=0.9, grav=0.25)
    fr.append(im)
save('v_bulb_broken', fr)
def overbright(im, k):
    im = im.copy()
    for x, y in glass:
        if im.getpixel((x, y))[3]: put(im, x, y, mix(im.getpixel((x, y)), HEAD, k))
    return im
fr = [overbright(B3[i], k) if kind == 'l3' else off.copy() for kind, i, k in
      [('l3', 0, 0), ('l3', 1, 0.35), ('l3', 2, 0), ('off', 0, 0), ('l3', 3, 0.55), ('off', 0, 0), ('l3', 4, 0.8), ('l3', 5, 1.0)]]
for f in range(8):
    im = brk.copy()
    if f == 0:
        for ang in range(0, 360, 20): put(im, FX + math.cos(math.radians(ang)) * 7, FY + math.sin(math.radians(ang)) * 7, HOT)
    burst(im, FX, FY, f, 7, 4, spread=(-170, -10), sp0=1.1, grav=0.28, life0=5)
    if 1 <= f <= 7:
        t = (f - 1) / 7; wx = FX + round(math.sin(t * 5) * 2); wy = FY - 3 - t * 12
        if dith(wx, wy, smoke_keep(t)): put(im, wx, wy, (150, 147, 143))
        if dith(wx, wy - 1, smoke_keep(t)): put(im, wx, wy - 1, (120, 118, 114))
    fr.append(im)
save('v_bulb_snap', [fr[i] for i in [1, 3, 7, 8, 9, 10, 12, 15]])

# ================= meter (the dial stays upright; needle pivot found on the dial hub)
vm = small('v_meter_96.png'); PX0, PY0, NL = 48, 55, 23
hub = {(x, y): vm.getpixel((x, y)) for x in range(PX0 - 3, PX0 + 4) for y in range(PY0 - 3, PY0 + 4)}
def needle(im, a):
    r = math.radians(a)
    for t in range(0, NL * 4):
        d = t / 4; x = round(PX0 + math.sin(r) * d); y = round(PY0 - math.cos(r) * d)
        put(im, x, y, (170, 40, 30) if d > NL - 4 else (38, 36, 34))
        if d < NL - 6: put(im, x - 1, y, (92, 88, 82))
    for (x, y), c in hub.items():
        if (x - PX0) ** 2 + (y - PY0) ** 2 <= 5: im.putpixel((x, y), c)
WAVE = [0, 0.55, 1, 0.7, 0.1, -0.6, -1, -0.5]
for lv, (centre, amp) in enumerate([(40, 3), (46, 7), (58, 12)], 1):
    fr = []
    for wv in WAVE:
        im = vm.copy(); needle(im, centre + amp * wv); fr.append(im)
    save(f'v_meter_l{lv}', fr)
tip = lambda a: (PX0 + math.sin(math.radians(a)) * (NL - 1), PY0 - math.cos(math.radians(a)) * (NL - 1))
fr = []
for f, a in enumerate([40, 62, 72, 61, 72, 67, 72, 70, 72, 72, 72]):
    im = vm.copy(); needle(im, a); sx, sy = tip(72); sx += 1
    if f in (2, 4):
        for dx, dy in [(0, 0), (1, 0), (0, -1), (1, -1)]: put(im, sx + dx, sy + dy, HEAD)
    if f >= 2: burst(im, sx, sy, f - 2, 7, 3, spread=(-120, 10), sp0=1.6, grav=0.3, life0=4)
    if f >= 4: burst(im, sx, sy, f - 4, 4, 9, spread=(-100, 0), sp0=1.2, grav=0.3, life0=3)
    fr.append(im)
save('v_meter_peg', fr)
face = {(x, y) for y in range(26, 60) for x in range(24, 72) if vm.getpixel((x, y))[3] and lum(vm.getpixel((x, y))) > 150}
fcx = sum(x for x, _ in face) / len(face); fcy = sum(y for _, y in face) / len(face)
RMAX = [0.0] * 72
for x, y in face:
    b = int((math.degrees(math.atan2(y - fcy, x - fcx)) % 360) / 5); RMAX[b] = max(RMAX[b], math.hypot(x - fcx, y - fcy))
def rb(x, y): return RMAX[int((math.degrees(math.atan2(y - fcy, x - fcx)) % 360) / 5)]
rim = [(x, y) for y in range(96) for x in range(96) if vm.getpixel((x, y))[3] and rb(x, y) + 0.6 <= math.hypot(x - fcx, y - fcy) <= rb(x, y) + 2.2]
fr = []
for f, a in enumerate([-24, 16, -9, 5, -2, 0, 0, 0, 0, 0, 0, 0]):
    im = vm.copy()
    if f >= 5:
        u = (f - 5) / 5
        for x, y in rim:
            ang = (math.atan2(y - fcy, x - fcx) + math.pi / 2) % (2 * math.pi) / (2 * math.pi); d = (u - ang) % 1
            if f <= 9 and d < 0.16: put(im, x, y, HEAD if d < 0.05 else YEL if d < 0.11 else AMB)
            elif f >= 10: put(im, x, y, YEL if f == 10 else mix(vm.getpixel((x, y)), YEL, 0.45))
    needle(im, a)
    if f == 5:
        tx, ty = tip(0); put(im, tx, ty - 1, HEAD); put(im, tx - 1, ty, HOT); put(im, tx + 1, ty, HOT)
    fr.append(im)
save('v_galv_balance', fr)

# ================= switch (hinge at the bottom, jaw at the top)
vso, vsc = small('v_swo_96.png'), small('v_swc_96.png')
save('v_switch_open', [sheen(vso, f, 16) for f in range(16)])
JX, JY = 48, 26                                             # where the closed blade meets the jaw
fr = []
for f in range(24):
    im = vsc.copy()
    for st, (jx, jy), n in [(0, (JX + 3, JY), 4), (14, (JX - 3, JY + 1), 3)]:
        age = (f - st) % 24
        if age < 8: burst(im, jx, jy, age, n, st + 1, spread=(-170, -10), sp0=1.1, grav=0.28)
    fr.append(im)
save('v_switch_closed', fr)
PIV = (48, 62); TIP = (75, 30)
def segd(x, y, a, b):
    ax, ay = a; bx, by = b; t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
    return math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))
lever = Image.new('RGBA', (96, 96))
for y in range(96):
    for x in range(96):
        p = vso.getpixel((x, y))
        if p[3] and segd(x, y, PIV, TIP) <= 5 and y < PIV[1] - 3 and p != vsc.getpixel((x, y)): lever.putpixel((x, y), p)
base = vsc.copy()
for y in range(18, PIV[1] - 2):                              # take the closed blade out: the open plate shows there
    for x in range(42, 55): base.putpixel((x, y), vso.getpixel((x, y)))
ANG0 = math.degrees(math.atan2(TIP[0] - PIV[0], PIV[1] - TIP[1]))
def lever_at(a):
    im = base.copy(); r = lever.rotate(ANG0 - a, resample=Image.NEAREST, center=PIV); im.paste(r, (0, 0), r); return im
close = [vso.copy()] + [lever_at(a) for a in (ANG0 * 0.7, ANG0 * 0.42, ANG0 * 0.15)] + [vsc.copy() for _ in range(6)]
for i in range(6): burst(close[4 + i], JX, JY, i, 5, 2, spread=(-170, -10), sp0=1.2, grav=0.3)
save('v_switch_close', close)
opn = [vsc.copy() for _ in range(3)] + [lever_at(a) for a in (ANG0 * 0.15, ANG0 * 0.42, ANG0 * 0.7)] + [vso.copy() for _ in range(4)]
for i in range(5): burst(opn[1 + i], JX, JY, i, 3, 4, spread=(-160, -20), sp0=0.9, grav=0.25)
save('v_switch_open_anim', opn)

# ================= unknown part: the dashed scan light runs round the blank centre plate
vu = small('v_unk_96.png'); Lx, Tx, Rx, Bx = 28, 34, 67, 58
ring = [(x, Tx) for x in range(Lx, Rx)] + [(Rx, y) for y in range(Tx, Bx)] + [(x, Bx) for x in range(Rx, Lx, -1)] + [(Lx, y) for y in range(Bx, Tx, -1)]
fr = []
for f in range(16):
    im = vu.copy(); n = len(ring); head = int(n * f / 16)
    for k in range(14):
        x, y = ring[(head - k) % n]; put(im, x, y, YE[4 - min(4, k // 3)] if k < 12 else YE[0])
    fr.append(im)
save('v_unknown_scan', fr)

# ================= clear pops for the three parts the board demo uses
save('v_clear_pop_res', clear_pop(vr)); save('v_clear_pop_bulb', clear_pop(lit)); save('v_clear_pop_batt', clear_pop(vb))
print('TOP rows: v_batt_short/down/restore', TOPB, '· v_cap_pop/overvolt/burnt_idle', TOPC)
