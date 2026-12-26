# Boss rooms (second play test, 2026-12-26). Codex: prompts/c/boss_common.txt + boss_1.txt, boss_2.txt, candidate 1 of 2 each,
# cropped to 16:9 and snapped to 480x270 dots (the title menu's grid, 1 dot = 4 px).
#   boss_<n>_dark (1)    the machine asleep: lamps, coils and arcs out, only a cold outline
#   boss_<n>_wake (10)   it wakes: the eyes (or the dial) catch, flicker, then coils and furnace, then the arcs
#   boss_<n>_loop (16)   awake: the alarm light swells, arcs strike in turn, the heat shimmers
#   boss_<n>_face, weak (16), hit (6)   156x134 dots: its face on the order panel during the fight
#   boss_<n>_die (24)    it breaks down
#   hazard (48x24)       worn caution stripes for the WARNING bands
# Saved x1. Deterministic: no random.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H = os.path.dirname(os.path.abspath(__file__)); G = os.path.join(ROOT, '.art-work/gen/out/')
W, HH = 480, 270
CORE = {1: [(197, 109, 26), (287, 109, 26)], 2: [(240, 113, 53)]}                      # eyes / dial (x, y, radius): they light first
def core_at(x, y, n): return any(math.hypot(x - a, y - b) <= r for a, b, r in CORE[n])
ARC = {1: [(70, 12, 200, 80), (278, 12, 398, 80)], 2: [(112, 0, 240, 200), (240, 0, 362, 200)]}
def inside(x, y, boxes): return any(a <= x < c and b <= y < d for a, b, c, d in boxes)
def coil(x, y, n):                                              # the glowing coils stay as they are
    if n == 1: return y > 60 and (x < 142 or x > 342)
    u, v = abs(x - 240), abs(y - 113); return abs(u + v - 82) < 17
ASH = [(58, 52, 50), (44, 40, 38), (34, 31, 30), (24, 22, 21)]         # smoke with no light left on it
def noise(x, y, f): return ((x * 73 + y * 151 + f * 97) ^ (x * y * 31 + f * 57)) % 97 / 96

for n in [int(a) for a in sys.argv[1:]] or (1, 2):            # events35.py 1 & events35.py 2 & wait: both at once
    im = Image.open(G + f'boss_{n}_1.png').convert('RGB'); w, h = im.size; ch = round(w * 9 / 16)
    im.crop((0, 0, w, ch)).save(OUT + f'boss_{n}_src.png')
    subprocess.run([sys.executable, H + '/pixelize.py', OUT + f'boss_{n}_src.png', PX + f'b/boss_{n}.png', '480', '4', '128', 'accent'], check=True)
    B = small(f'b/boss_{n}.png').convert('RGB'); p = B.load()
    arc = set()
    for y in range(HH):
        for x in range(W):
            r, g, b = p[x, y]
            if inside(x, y, ARC[n]) and not (n == 2 and math.hypot(x - 240, y - 113) < 60) and g > 165 and b > 95: arc.add((x, y))
    if n == 1: arc = {q for q in arc if q[1] < 78}
    glow = {(x + dx, y + dy) for x, y in arc for dx in range(-9, 10) for dy in range(-9, 10) if dx * dx + dy * dy <= (82 if n == 1 else 3)} - arc
    glow = {q for q in glow if 0 <= q[0] < W and 0 <= q[1] < HH and p[q][0] > 118 and p[q][0] > p[q][2] * 1.75 and p[q][1] > 40 and not core_at(q[0], q[1], n) and not coil(q[0], q[1], n)}
    # the picture without its arcs: fill inwards from the pixels around them
    bare = B.copy(); q = bare.load(); todo = arc | glow
    while todo:
        ring = [(x, y) for x, y in todo if any((x + a, y + b) not in todo and 0 <= x + a < W and 0 <= y + b < HH for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        if not ring: break
        fill = {}
        for x, y in ring:
            c = [q[x + a, y + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + a < W and 0 <= y + b < HH and (x + a, y + b) not in todo]
            fill[(x, y)] = tuple(sum(v[i] for v in c) // len(c) for i in range(3))
        for k, v in fill.items(): q[k] = v
        todo -= set(ring)
    def cold(c):                                               # the same metal without any fire: grey, very dark
        l = min(150, lum(c)); return (int(l * 0.20 + 6), int(l * 0.175 + 5), int(l * 0.17 + 5))
    def hot(c): return c[0] > 60 and c[0] > c[2] * 1.7
    def frame(core, body, arcs, red, f):
        """core/body: how far the eyes and the rest are lit 0..1; arcs: brightness of the left and right arc; red: alarm light."""
        out = Image.new('RGB', (W, HH)); o = out.load()
        for y in range(HH):
            for x in range(W):
                c = q[x, y]; k = core if core_at(x, y, n) else body
                if hot(c):
                    lift = red if c[1] < 90 else 0.94 + 0.12 * noise(x // 3, y // 3, f)
                    c = tuple(min(255, int(v * lift)) for v in c)
                o[x, y] = c if k >= 1 else mix(cold(q[x, y]), c, k)
        for x, y in arc | glow:
            a = arcs[0 if x < 240 else 1]
            if a <= 0: continue
            c = p[x, y] if a <= 1 or (x, y) in glow else mix(p[x, y], HEAD, 0.7)
            o[x, y] = c if a >= 1 else mix(o[x, y], c, a)
        return out
    def strip(name, frames):
        s = Image.new('RGB', (W * len(frames), HH))
        for i, fr in enumerate(frames): s.paste(fr, (i * W, 0))
        s.save(OUT + f'anim/{name}.png'); print(name, len(frames))
    strip(f'boss_{n}_dark', [frame(0, 0, (0, 0), 1, 0)])
    WAKE = [(.5, .04, 0, 0), (.1, .02, 0, 0), (.8, .08, 0, 0), (.3, .06, 0, 0), (1, .16, 0, 0), (1, .3, 0, 0), (1, .5, 1.5, 0), (1, .75, 0, 1.5), (1, 1, 1.5, 1.5), (1, 1, 1, 1)]
    strip(f'boss_{n}_wake', [frame(c, b, (l, r), 1, i) for i, (c, b, l, r) in enumerate(WAKE)])
    L = [1, 1, 1.5, 0.6, 0, 0, 0.4, 1.5, 1, 0.7, 1, 1.5, 1, 0, 0, 0.5]
    strip(f'boss_{n}_loop', [frame(1, 1, tuple(max(L[g % 16], 0 if n == 1 else 0.6) for g in (f, f + 6)), 1 + 0.22 * math.sin(2 * math.pi * f / 16), f) for f in range(16)])

    # in play: the machine's face on the order panel, and its end over the whole screen
    fx, fy = (164, 76) if n == 1 else (162, 46); FW, FH = 156, 134
    face = lambda im: im.crop((fx, fy, fx + FW, fy + FH))
    def fstrip(name, frames):
        s = Image.new('RGB', (FW * len(frames), FH))
        for i, fr in enumerate(frames): s.paste(fr, (i * FW, 0))
        s.save(OUT + f'anim/{name}.png'); print(name, len(frames))
    arcs = lambda f: tuple(max(L[g % 16], 0 if n == 1 else 0.6) for g in (f, f + 6))
    fstrip(f'boss_{n}_face', [face(frame(1, 1, arcs(f), 1 + 0.22 * math.sin(2 * math.pi * f / 16), f)) for f in range(16)])
    DIM = [.75, .7, .8, .3, .75, .8, .7, .75, .2, .6, .8, .75, .7, .35, .75, .8]        # worn down: it flickers
    fstrip(f'boss_{n}_weak', [face(frame(DIM[f], DIM[f] * 0.6, (0, 0), 1, f)) for f in range(16)])
    hits = []
    for f in range(6):
        im = face(frame([1, 1, .3, .9, .2, .8][f], [1, .8, .3, .6, .3, .6][f], (0, 0), 1.2, f)).convert('RGBA')
        im = im.transform(im.size, Image.AFFINE, (1, 0, [0, 5, -4, 3, -2, 0][f], 0, 1, [0, -2, 2, -1, 1, 0][f]))
        bg = Image.new('RGBA', im.size, (8, 7, 7, 255)); bg.alpha_composite(im); im = bg
        k = [0.75, 0.45, 0.1, 0, 0, 0][f]
        if k: im = Image.blend(im, Image.new('RGBA', im.size, HEAD + (255,)), k)
        for j in range(3): burst(im, 40 + j * 38, 44 + (j * 29) % 50, f, 12, j * 5 + 2, spread=(-180, 180), sp0=2.4, grav=0.3, life0=4)
        hits.append(im.convert('RGB'))
    fstrip(f'boss_{n}_hit', hits)
    EX = frames_of('explode', 144); SPOTS = [(150, 90, 1), (330, 150, 3), (240, 110, 5), (120, 190, 7), (370, 80, 8), (240, 190, 10), (200, 60, 11)]
    die = []
    for f in range(24):
        c = [1, .2, 1, .4, 1, .1, .8, .9, .2, .7, .1, .5, .3, .1][f] if f < 14 else 0
        b = max(0, 1 - f / 13); im = frame(c, b, ((1.5, 0), (0, 1.5))[f % 2] if f < 8 else (0, 0), 1.25 if f < 12 else 1, f).convert('RGBA')
        for x, y, t in SPOTS:
            if 0 <= f - t < len(EX): im.alpha_composite(EX[f - t], (max(0, x - 72), max(0, y - 72)))
        if f in (12, 13): im = Image.blend(im, Image.new('RGBA', im.size, HEAD + (255,)), 0.8 if f == 12 else 0.4)
        if f >= 13:
            for j, (x, y) in enumerate(((190, 100), (292, 100), (240, 170), (130, 90), (350, 90))): puff(im, x, y - (f - 13) * 2.2, 9 + (f - 13) * 0.9, (f - 13) / 14, f + j, ASH)
        dx, dy = [(0, 0), (5, -3), (-5, 3), (3, 2)][f % 4] if f < 15 else (0, 0)
        o_ = Image.new('RGB', (W, HH), (6, 5, 5)); o_.paste(im.convert('RGB'), (dx, dy)); die.append(o_)
    strip(f'boss_{n}_die', die)

hz = Image.new('RGB', (48, 24))
for y in range(24):
    for x in range(48):
        s = (x + y) % 24 < 12; k = noise(x, y, 3)
        c = (206, 150, 40) if s else (24, 22, 21)
        if s and y < 3: c = (242, 196, 84)
        if s and y > 19: c = (150, 102, 30)
        if s and (k > 0.93 or noise(x // 3, y // 2, 9) > 0.93): c = (74, 58, 38)
        if not s and k > 0.95: c = (48, 44, 40)
        if y in (0, 23): c = (12, 11, 11)
        hz.putpixel((x, y), c)
hz.save(OUT + 'anim/hazard.png')
