# Rank medals for the ranking screen (spec 8.2: arcade only, overall TOP 50, our class TOP 50, my best). The rank
# number, nickname, score and every row are code; only the medals for ranks 1 to 3 are art. Deterministic: no random.
#   rank_1 / rank_2 / rank_3.png  medals (Codex prompts/c/goal_common.txt + rank_medals.txt, candidate 1, one sheet of
#                    three cut apart and pixelized at 48 dots, 40 colours + accent): a gear-toothed plate, four rivets,
#                    raised inner ring and an empty dark centre where code prints the rank number. 1 polished brass with
#                    a bulb-yellow inner ring, 2 bright steel, 3 dark worn copper-bronze.
#   rank_in_<n> (12, once)   the medal drops onto its row: falls in, hits with a squash, settles; rank 1 throws sparks.
#   rank_idle_<n> (16, loop) a glint sweeps across the rim once per loop; rank 1's inner ring also breathes warm light.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
N = 48
SRC = Image.open(G_ + 'medals_1.png').convert('RGBA')
al = SRC.split()[3].point(lambda v: 255 if v > 40 else 0)
cols = [any(al.getpixel((x, y)) for y in range(0, SRC.height, 2)) for x in range(SRC.width)]
runs = []; s = None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 60: runs.append((s, x))
        s = None
assert len(runs) == 3, runs
MED = []
for k, (x0, x1) in enumerate(runs, 1):
    part = SRC.crop((x0, 0, x1, SRC.height)); part = part.crop(part.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox())
    tmp = OUT + 'rank_src_%d.png' % k; part.save(tmp)
    subprocess.run([sys.executable, H_ + '/pixelize.py', tmp, OUT + 'c_rank_%d.png' % k, str(N), '1', '40', 'accent'], check=True)
    im = Image.open(OUT + 'c_rank_%d.png' % k).convert('RGBA'); p = im.load()
    for y in range(im.height):                                    # neutral greys: drop the faint blue cast
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
    sq = Image.new('RGBA', (N, N)); sq.alpha_composite(im, ((N - im.width) // 2, (N - im.height) // 2))
    sq.resize((N * 4, N * 4), Image.NEAREST).save(PX + 'c/rank_%d.png' % k)
    MED.append(sq)
C = (N - 1) / 2
def centre_r(im):
    """radius of the empty dark centre: the first ring outward from the middle that is not dark."""
    p = im.load()
    for r in range(4, N // 2):
        ring = [p[int(C + math.cos(a / 16 * math.pi) * r), int(C + math.sin(a / 16 * math.pi) * r)] for a in range(32)]
        if sum(lum(q) > 70 for q in ring) > 20: return r
    return 12
RIN = [centre_r(m) for m in MED]
print('centre radius', RIN)
PAD = 14; FS = N + PAD * 2
def put(im, dx=0, dy=0, sx=1.0, sy=1.0):
    out = Image.new('RGBA', (FS, FS))
    if sx != 1.0 or sy != 1.0: im = im.resize((max(1, round(N * sx)), max(1, round(N * sy))), Image.NEAREST)
    out.alpha_composite(im, (round((FS - im.width) / 2 + dx), round(FS - PAD - im.height + dy))); return out
def glint(im, k, pos, amt):
    """a diagonal band of light across the rim (never the empty centre)."""
    im = im.copy(); p = im.load()
    for y in range(N):
        for x in range(N):
            q = p[x, y]
            if not q[3] or math.hypot(x - C, y - C) <= RIN[k] + 1: continue
            d = abs((x + y) - pos)
            if d < 3: p[x, y] = mix(q, HEAD if d < 1.2 else (255, 236, 190), amt * (1 - d / 3)) + (q[3],)
    return im
def ring_glow(im, v):
    """rank 1: the bulb-yellow inner ring breathes."""
    im = im.copy(); p = im.load()
    for y in range(N):
        for x in range(N):
            q = p[x, y]
            if q[3] and q[0] > 190 and q[1] > 140 and q[2] < 110 and math.hypot(x - C, y - C) < RIN[0] + 5:
                p[x, y] = mix(q, HEAD if v > 0.75 else YEL, v * 0.7) + (q[3],)
    return im
for k, m in enumerate(MED):
    n = k + 1
    fr = []                                                       # drop in
    FALL = [(-13, 0.86, 1.14), (-10, 0.9, 1.1), (-6, 0.95, 1.06), (-2, 1.0, 1.03), (0, 1.14, 0.82), (0, 1.06, 0.92),
            (-3, 0.97, 1.04), (-1, 1.0, 1.0), (0, 1.02, 0.98), (0, 1.0, 1.0), (0, 1.0, 1.0), (0, 1.0, 1.0)]
    for f, (dy, sx, sy) in enumerate(FALL):
        im = m if f < 4 else glint(m, k, 6 + (f - 4) * 14, 0.9)
        if n == 1 and f >= 4: im = ring_glow(im, max(0, 1 - (f - 4) / 7))
        out = put(im, 0, dy, sx, sy); o = out.load()
        if 4 <= f <= 8:                                           # dust at the feet; rank 1 also throws sparks up
            for i in range(10):
                a = math.pi * (i / 9); d = 4 + (f - 4) * 4
                x = int(FS / 2 + math.cos(a) * (N / 2 + d - 6)); y = int(FS - PAD - (f - 4) * 0.6 - (i % 3))
                if 0 <= x < FS and 0 <= y < FS and dith(x, y, 1 - (f - 4) / 5): o[x, y] = (150, 140, 124, 255)
            if n == 1:                                            # sparks kick out sideways from both feet
                for side in (-1, 1):
                    for i in range(4):
                        t = (f - 4) + i * 0.4; a = math.pi * (0.15 + i * 0.1)
                        x = int(FS / 2 + side * (N * 0.42 + math.cos(a) * t * 3.2)); y = int(FS - PAD - 3 - math.sin(a) * t * 3 + t * t * 0.35)
                        if 0 <= x < FS and 0 <= y < FS: o[x, y] = (HEAD if f < 6 else YEL) + (255,)
        fr.append(out)
    save('rank_in_%d' % n, fr)
    fr = []                                                       # idle: one glint per loop, rank 1 breathes
    for f in range(16):
        im = glint(m, k, -8 + f * 9, 0.75 if n == 1 else 0.6 if n == 2 else 0.4) if f < 12 else m
        if n == 1: im = ring_glow(im, 0.35 + 0.35 * math.sin(f / 16 * 2 * math.pi))
        fr.append(put(im))
    save('rank_idle_%d' % n, fr)
print('frame', FS, 'ok')
