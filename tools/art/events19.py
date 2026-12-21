# Stage goal icons for the goals panel (left of the board): one round badge per goal type (spec 3.2), the value and the
# hold bar are drawn by code next to it. Deterministic: no random.
#   goal_<type>.png  badge (Codex prompts/c/goal_common.txt + goals.txt, candidate 1, one sheet of seven cut apart and
#                    pixelized at 40 dots, 40 colours + accent), 40x40 dots each. Types: lit (bulb), current (A),
#                    voltage (V), resistance (omega), galvo (gauge at zero), answer (?), waveform (sine).
#   goal_idle (1 per type)   not in range yet: the badge dimmed, symbol cold.
#   goal_hold (8, loop)      in range and holding (spec: all goals for hold seconds): the symbol glows warm and breathes,
#                            a light runs round the brass rim. (The hold bar under the row is code.)
#   goal_done (12, once)     goal met: white flash, a ring of light bursts out, sparks, the badge shrinks and fades away
#                            (met goals leave the panel).
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
TYPES = ['lit', 'current', 'voltage', 'resistance', 'galvo', 'answer', 'waveform']
SRC = Image.open(G_ + 'goals_1.png').convert('RGBA')
al = SRC.split()[3].point(lambda v: 255 if v > 40 else 0)
cols = [any(al.getpixel((x, y)) for y in range(0, SRC.height, 2)) for x in range(SRC.width)]
runs = []; s = None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 60: runs.append((s, x))
        s = None
assert len(runs) == 7, runs
ICONS = {}
for t, (x0, x1) in zip(TYPES, runs):
    part = SRC.crop((x0, 0, x1, SRC.height)); part = part.crop(part.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox())
    tmp = OUT + 'goal_src_' + t + '.png'; part.save(tmp)
    subprocess.run([sys.executable, H_ + '/pixelize.py', tmp, OUT + 'c_goal_' + t + '.png', '40', '1', '40', 'accent'], check=True)
    im = Image.open(OUT + 'c_goal_' + t + '.png').convert('RGBA'); p = im.load()
    for y in range(im.height):                                    # neutral greys: drop the faint blue cast
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
    sq = Image.new('RGBA', (40, 40)); sq.alpha_composite(im, ((40 - im.width) // 2, (40 - im.height) // 2))
    sq.resize((160, 160), Image.NEAREST).save(PX + 'c/goal_' + t + '.png')
    ICONS[t] = sq
def brass(q): return q[3] and q[0] - q[2] > 34 and q[0] > 80
def parts(im):
    """rim = brass ring near the edge, sym = brass inside the dark centre."""
    p = im.load(); rim, sym = [], []
    for y in range(40):
        for x in range(40):
            if not brass(p[x, y]): continue
            if math.hypot(x - 19.5, y - 19.5) > 14: rim.append((x, y))
            elif p[x, y][0] > 118 or any(brass(p[x + dx, y + dy]) and p[x + dx, y + dy][0] > 140 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                sym.append((x, y))                                # the bright engraved face, not the bronze wear stains
    S = set(sym); keep = set()                                    # keep the symbol's strokes, drop the small brass
    while S:                                                      # scratches in the dark centre's texture
        stack = [S.pop()]; comp = set(stack)
        while stack:
            x, y = stack.pop()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (x + dx, y + dy)
                    if q in S: S.discard(q); comp.add(q); stack.append(q)
        if len(comp) >= 12: keep |= comp
    S = keep
    return rim, sorted(S)
PAD = 12; FS = 40 + PAD * 2
def frame(im, k=1.0):
    out = Image.new('RGBA', (FS, FS))
    if k != 1.0:
        w = max(1, int(40 * k)); im = im.resize((w, w), Image.NEAREST)
    out.alpha_composite(im, ((FS - im.width) // 2, (FS - im.height) // 2)); return out
def idle(t):
    im = ICONS[t].copy(); p = im.load()
    for y in range(40):
        for x in range(40):
            q = p[x, y]
            if q[3]: p[x, y] = mix(q, (40, 38, 36), 0.45) + (q[3],)
    return im
def lit(t, glow, run=None):
    im = ICONS[t].copy(); p = im.load(); rim, sym = parts(im)
    for x, y in sym:
        v = glow + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.15
        c = HEAD if v > 0.85 else HOT if v > 0.6 else YEL
        p[x, y] = mix(p[x, y], c, min(0.9, 0.25 + v * 0.7)) + (255,)
    if glow > 0.3:                                                # warm spill on the dark centre round the symbol
        S = set(sym)
        for x, y in sym:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in S and 0 <= q[0] < 40 and 0 <= q[1] < 40 and p[q][3] and lum(p[q]) < 70 and BAYER[q[1] % 4][q[0] % 4] < 10:
                    p[q] = mix(p[q], AMB, 0.45 * glow) + (255,)
    if run is not None:
        for x, y in rim:
            d = ((math.atan2(y - 19.5, x - 19.5) / (2 * math.pi)) - run) % 1
            if d < 0.09: p[x, y] = (HEAD if d < 0.035 else HOT) + (255,)
    return im
for t in TYPES: save('goal_idle_' + t, [frame(idle(t))])
for t in TYPES:
    fr = []
    for f in range(8):
        b = 0.5 + 0.5 * math.cos(f / 8 * 2 * math.pi)
        fr.append(frame(lit(t, 0.45 + 0.35 * b, run=f / 8)))
    save('goal_hold_' + t, fr)
C = FS / 2
for t in TYPES:
    fr = []
    for f in range(12):
        k = [1.0, 1.12, 1.06, 1.0, 1.0, 0.96, 0.9, 0.8, 0.66, 0.5, 0.32, 0.16][f]
        im = lit(t, 1.0)
        if f < 4:
            p = im.load()
            for y in range(40):
                for x in range(40):
                    q = p[x, y]
                    if q[3]: p[x, y] = mix(q, HEAD, [0.85, 0.55, 0.3, 0.12][f]) + (q[3],)
        if f >= 6:                                                # fades away: dither out
            p = im.load(); a = (f - 5) / 7
            for y in range(40):
                for x in range(40):
                    if p[x, y][3] and dith(x, y, a): p[x, y] = (0, 0, 0, 0)
        out = frame(im, k); o = out.load()
        r = 15 + f * 2.0; v0 = max(0, 1 - f / 10)                  # ring of light bursting out: hot edge, glow inside
        GL = [HEAD, HOT, YEL, AMB, EMB]
        if 1 <= f <= 9:
            for i in range(int(2 * math.pi * r * 1.6)):
                a_ = i / (r * 1.6)
                for w in range(4):
                    v = v0 * (1 - w / 4) ** 1.2
                    x, y = int(C + math.cos(a_) * (r - w)), int(C + math.sin(a_) * (r - w))
                    if not (0 <= x < FS and 0 <= y < FS) or v < 0.06: continue
                    kk = (1 - v) * 4.2 + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.9
                    if kk > 4.6: continue
                    c = GL[int(max(0, min(4, kk)))]
                    if o[x, y][3] and lum(o[x, y]) >= lum(c): continue
                    o[x, y] = c + (255,)
        for s_ in range(8):                                       # sparks flying out
            ang = s_ * math.pi / 4 + 0.39; d = 10 + f * 2.6
            if 2 <= f <= 10:
                x, y = int(C + math.cos(ang) * d), int(C + math.sin(ang) * d + f * f * 0.06)
                if 0 <= x < FS and 0 <= y < FS: o[x, y] = (HEAD if f < 6 else YEL) + (255,)
        fr.append(out)
    save('goal_done_' + t, fr)
print('ok', FS)
