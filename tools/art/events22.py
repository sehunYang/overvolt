# Mobile touch buttons (spec 1.2 and 1.3 mobile controls, 7 landscape layout): landscape only, the board in the middle,
# buttons in the side gutters. UI scale like the panels: 1 dot = 3 px on the 1920 screen. Deterministic: no random.
#   touch_<kind>.png  button (Codex prompts/c/goal_common.txt + touch_buttons.txt, candidate 3, one sheet of five cut
#                    apart and pixelized at 40 dots, 40 colours + accent), 40x40 dots: gunmetal square plate, bevelled
#                    edge, brass inner frame with corner rivets, engraved brass symbol. Kinds: wire (L-bent wire with
#                    solder dots: draw mode), erase (eraser block: erase mode), rotate (clockwise arrow: turn the held
#                    part), scope (screen with a sine wave: show/hide the waveform window, 2-6 only), pause.
#   touch_on_<kind> (8, loop)   the mode is on (wire / erase / scope are toggles; wire and erase are one either-or pair):
#                    the symbol glows warm and breathes, a light runs round the brass frame.
#   touch_press_<kind> (6, once) a tap: the plate sinks a dot, the symbol flashes white, springs back.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
KINDS = ['wire', 'erase', 'rotate', 'scope', 'pause']
N = 40
SRC = Image.open(G_ + 'touch_3.png').convert('RGBA')
al = SRC.split()[3].point(lambda v: 255 if v > 40 else 0)
cols = [any(al.getpixel((x, y)) for y in range(0, SRC.height, 2)) for x in range(SRC.width)]
runs = []; s = None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 60: runs.append((s, x))
        s = None
assert len(runs) == 5, runs
BT = {}
for k, (x0, x1) in zip(KINDS, runs):
    part = SRC.crop((x0, 0, x1, SRC.height)); part = part.crop(part.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox())
    tmp = OUT + 'touch_src_' + k + '.png'; part.save(tmp)
    subprocess.run([sys.executable, H_ + '/pixelize.py', tmp, OUT + 'c_touch_' + k + '.png', str(N), '1', '40', 'accent'], check=True)
    im = Image.open(OUT + 'c_touch_' + k + '.png').convert('RGBA'); p = im.load()
    for y in range(im.height):                                    # neutral greys: drop the faint blue cast
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
    sq = Image.new('RGBA', (N, N)); sq.alpha_composite(im, ((N - im.width) // 2, (N - im.height) // 2))
    sq.resize((N * 4, N * 4), Image.NEAREST).save(PX + 'c/touch_' + k + '.png')
    BT[k] = sq
def brass(q): return q[3] and q[0] - q[2] > 34 and q[0] > 80
def parts(im):
    """frame = brass near the edge (inner frame and rivets), sym = brass well inside."""
    p = im.load(); fr, sym = [], []
    for y in range(N):
        for x in range(N):
            if not brass(p[x, y]): continue
            e = min(x, y, N - 1 - x, N - 1 - y)
            (fr if e <= 8 else sym).append((x, y))
    return fr, sym
PART = {k: parts(BT[k]) for k in KINDS}
print('symbol px', {k: len(PART[k][1]) for k in KINDS})
PAD = 6; FS = N + PAD * 2
def put(im, dx=0, dy=0, k=1.0):
    out = Image.new('RGBA', (FS, FS))
    if k != 1.0: im = im.resize((round(N * k), round(N * k)), Image.NEAREST)
    out.alpha_composite(im, (round((FS - im.width) / 2 + dx), round((FS - im.height) / 2 + dy))); return out
def lit(kind, glow, run=None, base=None):
    im = (base or BT[kind]).copy(); p = im.load(); fr, sym = PART[kind]
    for x, y in sym:
        q = p[x, y]; hi = lum(q) > 150                            # keep the engraving's own shading: light faces go hotter
        c = (HEAD if hi else HOT) if glow > 0.7 else (HOT if hi else YEL)
        p[x, y] = mix(q, c, min(1, 0.4 + glow * 0.45)) + (255,)
    for x, y in fr:
        p[x, y] = mix(p[x, y], YEL, 0.25 + glow * 0.2) + (255,)
        if run is not None:                                       # a light runs round the frame
            a = (math.atan2(y - (N - 1) / 2, x - (N - 1) / 2) / (2 * math.pi)) % 1
            d = min(abs(a - run), 1 - abs(a - run))
            if d < 0.07: p[x, y] = mix(p[x, y], HEAD if d < 0.025 else HOT, 0.9) + (255,)
    for y in range(N):                                            # warm glow spills just round the symbol
        for x in range(N):
            if (x, y) in sym or not p[x, y][3]: continue
            near = any((x + dx, y + dy) in SYMSET[kind] for dx in (-1, 0, 1) for dy in (-1, 0, 1))
            if near and lum(p[x, y]) < 60: p[x, y] = mix(p[x, y], AMB, 0.2 + glow * 0.25) + (255,)
    return im
SYMSET = {k: set(PART[k][1]) for k in KINDS}
for k in KINDS:
    save('touch_idle_' + k, [put(BT[k])])
    save('touch_on_' + k, [put(lit(k, 0.55 + 0.35 * math.sin(f / 8 * 2 * math.pi), run=f / 8)) for f in range(8)])
    fr = []
    for f, (sink, fl) in enumerate([(1, 1.0), (1, 0.8), (1, 0.5), (0, 0.25), (-0.5, 0.1), (0, 0)]):
        im = BT[k].copy()
        if fl:
            p = im.load()
            for x, y in PART[k][1]: p[x, y] = mix(p[x, y], HEAD, fl) + (255,)
        if sink > 0:                                              # pressed in: a touch smaller and darker at the edge
            p = im.load()
            for y in range(N):
                for x in range(N):
                    if p[x, y][3] and min(x, y, N - 1 - x, N - 1 - y) <= 2: p[x, y] = mix(p[x, y], (20, 19, 18), 0.4) + (p[x, y][3],)
        fr.append(put(im, 0, sink, 0.95 if sink > 0 else 1.0))
    save('touch_press_' + k, fr)
print('frame', FS, 'ok')
