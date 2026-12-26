# Circuit-clear score items and clear effects that grow with the circuit's structure grade. Deterministic: no random.
#   score_tag.png   score-item name tag (Codex prompts/c/lamp_common.txt + tag.txt, candidate B, pixelized at 180 dots,
#                   48 colours + accent), 180x52 dots: riveted gunmetal frame, dark glass window with a brass edge where
#                   code prints the item (COMBO x2.5, B2B, PERFECT, DOUBLE, +150 ...).
#   tag_pop (12)    a score item pops out: the tag springs up from small and white, overshoots and settles, the window
#                   flashes warm and a light runs once round the brass edge (once).
#   tag_hot (8)     a multiplier tag at rest: a warm glint sweeps across the glass and the brass edge breathes (loop).
#   clear_grade1..4 (16)  480x480-dot overlay at the centre of a cleared circuit (stage mode; fills the board height):
#                   1 series: a small gold flash.  2 parallel: + a ring of light running out.
#                   3 mixed: + a second ring and electric arcs crackling outward.  4 bridge: + long light rays and
#                   gold motes falling.  (Shake by code: none, none, light, medium.)
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
from fxlib import _h
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
def px(src, out, grid, cols, acc=True):
    subprocess.run([sys.executable, H_ + '/pixelize.py', G_ + src, OUT + out, str(grid), '1', str(cols)] + (['accent'] if acc else []), check=True)
    im = Image.open(OUT + out).convert('RGBA')
    for y in range(im.height):                                    # neutral greys: drop the faint blue cast
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; im.putpixel((x, y), (v + 1, v, max(0, v - 1), a))
    return im
# ---- tag
TAG = px('tag_b.png', 'c_tag.png', 180, 48)
TAG.resize((TAG.width * 4, TAG.height * 4), Image.NEAREST).save(PX + 'c/score_tag.png')
TW, TH = TAG.size
tp = TAG.load()
def brass(p): return p[3] and p[0] - p[2] > 38 and p[0] > 90
BRASS = [(x, y) for y in range(6, TH - 6) for x in range(16, TW - 16) if brass(tp[x, y])]      # the window edge, not worn corners
# glass window = inside the brass edge
bx0 = min(x for x, y in BRASS); bx1 = max(x for x, y in BRASS); by0 = min(y for x, y in BRASS); by1 = max(y for x, y in BRASS)
def in_glass(x, y): return bx0 + 2 < x < bx1 - 2 and by0 + 2 < y < by1 - 2 and lum(tp[x, y]) < 70
print('window', bx0, by0, bx1, by1)
BCX, BCY = (bx0 + bx1) / 2, (by0 + by1) / 2
def edge_order(x, y): return (math.atan2((y - BCY) * (bx1 - bx0) / max(1, by1 - by0), x - BCX) + math.pi) / (2 * math.pi)
PAD = 14
def scaled(im, kx, ky):
    w, h = max(1, int(im.width * kx)), max(1, int(im.height * ky)); s = im.resize((w, h), Image.NEAREST)
    out = Image.new('RGBA', (TW + PAD * 2, TH + PAD * 2)); out.alpha_composite(s, ((out.width - w) // 2, (out.height - h) // 2)); return out
def lit_tag(glass, run=None, edge=0.0, sweep=None):
    im = TAG.copy(); p = im.load()
    for y in range(TH):
        for x in range(TW):
            q = p[x, y]
            if not q[3]: continue
            if in_glass(x, y):
                k = glass
                if sweep is not None:                             # diagonal glint band
                    d = (x - y * 0.8) - sweep
                    if -6 < d < 0: k += 0.35 if -4 < d < -1 else 0.18
                if k > 0:
                    v = k * (1.15 - (y - by0) / max(1, by1 - by0) * 0.6)   # brighter along the top of the glass
                    v += (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.18
                    if v > 0.08: p[x, y] = mix(q, HEAD if v > 0.85 else HOT if v > 0.6 else YEL if v > 0.35 else AMB, min(0.85, v)) + (255,)
            elif brass(q) and bx0 <= x <= bx1 and by0 <= y <= by1:
                c = q[:3]
                if edge: c = mix(c, HOT, edge)
                if run is not None:
                    d = (edge_order(x, y) - run) % 1
                    if d < 0.08: c = HEAD if d < 0.03 else HOT
                p[x, y] = c + (255,)
    return im
fr = []
SPRING = [(0.3, 0.2), (0.75, 0.6), (1.18, 1.25), (1.1, 0.92), (0.96, 1.04), (1.02, 0.99), (1, 1), (1, 1), (1, 1), (1, 1), (1, 1), (1, 1)]
for f, (kx, ky) in enumerate(SPRING):
    glass = [0, 0, 0.9, 0.8, 0.65, 0.5, 0.38, 0.28, 0.2, 0.12, 0.06, 0][f]
    run = (f - 3) / 7 if 3 <= f <= 10 else None
    im = lit_tag(glass, run, edge=0.5 if f in (2, 3) else 0)
    if f < 3:                                                     # comes in white-hot
        p = im.load()
        for y in range(TH):
            for x in range(TW):
                q = p[x, y]
                if q[3]: p[x, y] = mix(q, HEAD, [0.9, 0.6, 0.3][f]) + (255,)
    fr.append(scaled(im, kx, ky))
save('tag_pop', fr)
fr = []
for f in range(8):
    br = 0.12 + 0.18 * (1 - abs(f - 4) / 4)
    fr.append(scaled(lit_tag(0.06, edge=br, sweep=-30 + f * 30 if f < 7 else None), 1, 1))
save('tag_hot', fr)
# ---- grade overlays
S = 480; C = S // 2; SQ = 0.82; K = S / 288                     # K: grown 1.67x (v3.61 feedback: too small on the board)                                    # rings are squashed a little (board seen from above at a slant)
GLOW = [HEAD, HOT, YEL, AMB, EMB]
def glow_put(im, x, y, v):
    """v 0..1 light level -> ramp colour with ordered dither between steps; brighter wins over what is there."""
    if v <= 0.04: return
    k = (1 - min(1.0, v)) * 4.2 + (BAYER[int(y) % 4][int(x) % 4] / 16 - 0.5) * 0.9
    if k > 4.6: return
    c = GLOW[int(max(0, min(4, k)))]
    if 0 <= x < im.width and 0 <= y < im.height:
        q = im.getpixel((int(x), int(y)))
        if q[3] and lum(q) >= lum(c): return
        im.putpixel((int(x), int(y)), c + (255,))
def flash(im, R, v0):
    for y in range(int(C - R * 1.2), int(C + R * 1.2) + 1):
        for x in range(int(C - R * 1.3), int(C + R * 1.3) + 1):
            d = math.hypot(x - C, (y - C) / SQ) / R
            if d < 1.2: glow_put(im, x, y, v0 * (1 - d / 1.2) ** 1.4 * 1.25)
def glint(im, L, v0, w=1):                                        # four-point star flare through the centre
    for s_ in range(-int(L), int(L) + 1):
        k = (1 - abs(s_) / L) ** 1.6 * v0
        for o in range(-w + 1, w):
            glow_put(im, C + s_, C + o, k * (1 if o == 0 else 0.5)); glow_put(im, C + o, C + s_ * SQ, k * (1 if o == 0 else 0.5))
    for s_ in range(-int(L * 0.4), int(L * 0.4) + 1):            # short diagonals
        k = (1 - abs(s_) / (L * 0.4)) ** 2 * v0 * 0.6
        glow_put(im, C + s_, C + s_ * SQ, k); glow_put(im, C + s_, C - s_ * SQ, k)
def shock(im, r, v0, width, seed, broken=0.0):
    """A ring of light: hot leading edge, trailing glow inside it. It fades evenly all the way round: when it broke
    into arcs, the empty lower left read as if the picture were cut off (play test, 2026-12-26)."""
    n = int(2 * math.pi * r * 1.3) + 1
    for i in range(n):
        t = 2 * math.pi * i / n
        var = 0.88 + 0.12 * vnoise(i / n * 14, seed, seed)
        for k in range(int(width)):
            v = v0 * var * (1 - k / width) ** 1.3 * (1.15 if k == 0 else 1)
            x, y = C + math.cos(t) * (r - k), C + math.sin(t) * (r - k) * SQ
            if dith(x, y, 1 - broken): glow_put(im, x, y, max(v, 0.16))
def bolt(im, ang, r0, r1, seed, f, v0, branch=True):
    pts = []; n = 10
    for i in range(n + 1):
        r = r0 + (r1 - r0) * i / n
        j = (vnoise(i * 1.9, f * 1.7, seed) - 0.5) * 26 * K * (0 < i < n)
        a = ang + j / max(r, 1)
        pts.append((C + math.cos(a) * r, C + math.sin(a) * r * SQ))
    def seg(p0, p1, v):
        L = max(1, int(math.hypot(p1[0] - p0[0], p1[1] - p0[1])))
        for s_ in range(L + 1):
            x = p0[0] + (p1[0] - p0[0]) * s_ / L; y = p0[1] + (p1[1] - p0[1]) * s_ / L
            glow_put(im, x, y, v)
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): glow_put(im, x + dx, y + dy, v * 0.5)   # halo
    for i, (p0, p1) in enumerate(zip(pts, pts[1:])): seg(p0, p1, v0 * (1 - i / n * 0.5))
    if branch:
        i = 3 + seed % 4; x, y = pts[i]; a2 = ang + (0.5 if seed % 2 else -0.5)
        q = (x + math.cos(a2) * 16 * K, y + math.sin(a2) * 16 * K * SQ); seg((x, y), q, v0 * 0.6)
        seg(q, (q[0] + math.cos(a2 + 0.4) * 9 * K, q[1] + math.sin(a2 + 0.4) * 9 * K * SQ), v0 * 0.4)
def grade(g):
    out = []
    for f in range(16):
        im = Image.new('RGBA', (S, S))
        # flash + glint, all grades (bigger with grade)
        if f < 7:
            v = [1.0, 1.0, 0.85, 0.65, 0.45, 0.28, 0.14][f]
            flash(im, [12, 22, 28, 30, 30, 28, 26][f] * K * (1 + 0.22 * (g - 1)), v)
            if f < 6: glint(im, [26, 44, 52, 46, 34, 20][f] * K * (1 + 0.3 * (g - 1)), v * 1.1, 3 if g >= 3 and f < 3 else 2)
        if g >= 2 and 1 <= f <= 12:
            t = (f - 1) / 11; r = 26 * K + (C - 16 * K - 26 * K) * (1 - (1 - t) ** 2)
            shock(im, r, 1.05 - t * 0.8, (7 - t * 4) * K, 3, broken=max(0, t - 0.35) * 1.1)
        if g >= 3:
            if 4 <= f <= 14:
                t = (f - 4) / 10; r = 20 * K + (C - 40 * K - 20 * K) * (1 - (1 - t) ** 2)
                shock(im, r, 0.95 - t * 0.75, (5 - t * 3) * K, 8, broken=max(0, t - 0.25) * 1.2)
            if 1 <= f <= 9:
                for i in range(6):
                    if (f + i) % 3 == 2: continue                 # each bolt flickers
                    a = math.radians(i * 60 + 15 + f * 4)
                    bolt(im, a, (24 + f * 3) * K, (62 + f * 8) * K, i * 5 + 1, f, 1.0 - f * 0.06)
        if g >= 4:
            if f <= 10:
                L = [36, 80, 118, 136, 140, 140, 138, 132, 124, 112, 96][f] * K; v0 = [1, 1, 0.95, 0.85, 0.72, 0.6, 0.48, 0.36, 0.26, 0.16, 0.08][f]
                for i in range(8):
                    a = math.radians(i * 45 + 22.5 + f * 1.5); w = 4 if i % 2 == 0 else 3
                    for s_ in range(int(14 * K), int(L)):
                        k = (1 - s_ / L) ** 0.8 * v0
                        for o in range(-w + 1, w):
                            glow_put(im, C + math.cos(a) * s_ - math.sin(a) * o, C + (math.sin(a) * s_ + math.cos(a) * o) * SQ, k * (1 - abs(o) / w))
            if f >= 3:
                for i in range(48):
                    x0 = C + (_h(i, 1, 9) - 0.5) * 240 * K; y0 = C - 50 * K + (_h(i, 2, 9) - 0.5) * 120 * K
                    t = f - 3 - (i % 4)
                    if t < 0 or t > 11: continue
                    x = x0 + math.sin(t * 0.7 + i) * 3 * K; y = y0 + t * (2.0 + i % 3) * K
                    v = 1.0 - t / 12
                    glow_put(im, x, y, v); glow_put(im, x, y - 1, v * 0.5)
                    if i % 5 == 0 and t < 6 and (t + i) % 2 == 0:   # some motes twinkle
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): glow_put(im, x + dx, y + dy, v * 0.6)
        out.append(im)
    return out
for g in (1, 2, 3, 4): save('clear_grade%d' % g, grade(g))
