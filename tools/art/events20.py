# Waveform window contents (spec 2.5): the scope glass inside the ui_screen frame, the two probes the player drags onto
# parts, and how the trace looks. The trace itself, its scale and the readouts are code; scope_demo only shows the look.
# Deterministic: no random.
#   scope_glass.png  screen face (Codex prompts/c/lamp_common.txt + scope_glass.txt, candidate 2, grid dimmed by 30% so
#                    the trace stands out, pixelized at 156 dots, 40 colours), 156x~95 dots: dark warm CRT glass with an
#                    8x6 graticule, centre-line ticks, dark rounded corners and one reflection.
#   probe_ch1.png / probe_ch2.png  probes (Codex prompts/c/lamp_common.txt + probes.txt, candidate 1, cut apart and
#                    pixelized 64 dots tall, 40 colours + accent): CH1 bulb-yellow grip, CH2 steel-white grip, hook clip at
#                    the bottom (the point that touches the part), cable stub at the top (the cable to the panel is code).
#   probe_attach (10, once)  a probe snaps onto a part: drops a few dots, clip bites with a small spark, the grip flashes
#                    its channel colour and a ring pulses out.
#   probe_live (8, loop)     an attached probe: a band of light runs down the grip in its channel colour (it is measuring).
#   scope_on (14, once)      the glass powers on: a bright horizontal line in the middle opens up, the grid fades in warm.
#   scope_demo (40, loop)    look of the traces (code in the game): CH1 yellow an RC charge curve scrolling with the latest
#                    point bright at the right edge and older trace cooling, CH2 steel-white a square step; the goal band
#                    of a waveform goal (2-6 charging) as a dithered amber band with dashed edges.
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
G_ = os.path.join(ROOT, '.art-work/gen/out/')
def neutral(im):
    p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]
            if a and max(r, g, b) - min(r, g, b) < 14:
                v = (r * 3 + g * 6 + b) // 10; p[x, y] = (v + 1, v, max(0, v - 1), a)
    return im
# ---- glass
src = Image.open(G_ + 'scope_2.png').convert('RGBA')
src = src.crop(src.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()); src.save(OUT + 'scope_src.png')
subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + 'scope_src.png', OUT + 'c_scope.png', '156', '1', '40'], check=True)
GL = neutral(Image.open(OUT + 'c_scope.png').convert('RGBA')); gp = GL.load(); GW, GH = GL.size
base = sorted(lum(gp[x, y]) for y in range(GH) for x in range(GW) if gp[x, y][3])[len([1 for y in range(GH) for x in range(GW) if gp[x, y][3]]) // 2]
for y in range(GH):                                               # dim the grid lines and the reflection by 30%
    for x in range(GW):
        q = gp[x, y]
        if q[3] and lum(q) > base + 12: gp[x, y] = mix(q, (base + 2, base + 1, base), 0.3) + (q[3],)
GL.resize((GW * 4, GH * 4), Image.NEAREST).save(PX + 'c/scope_glass.png')
GRID = {(x, y) for y in range(GH) for x in range(GW) if gp[x, y][3] and lum(gp[x, y]) > base + 16}
print('glass', GW, GH, 'grid px', len(GRID))
# ---- probes
src = Image.open(G_ + 'probes_1.png').convert('RGBA'); al = src.split()[3].point(lambda v: 255 if v > 40 else 0)
cols = [any(al.getpixel((x, y)) for y in range(0, src.height, 2)) for x in range(src.width)]
runs = []; s = None
for x, c in enumerate(cols + [False]):
    if c and s is None: s = x
    if not c and s is not None:
        if x - s > 40: runs.append((s, x))
        s = None
assert len(runs) == 2, runs
PROBES = []
for n, (x0, x1) in zip(('ch1', 'ch2'), runs):
    part = src.crop((x0, 0, x1, src.height)); part = part.crop(part.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox())
    part.save(OUT + 'probe_src_' + n + '.png')
    subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + 'probe_src_' + n + '.png', OUT + 'c_probe_' + n + '.png', '64', '1', '40', 'accent'], check=True)
    im = neutral(Image.open(OUT + 'c_probe_' + n + '.png').convert('RGBA'))
    im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/probe_' + n + '.png')
    PROBES.append(im)
print('probes', [p.size for p in PROBES])
CHC = [(255, 214, 92), (232, 230, 224)]                          # CH1 bulb yellow, CH2 steel white
def grip_rows(im):
    p = im.load(); rows = []
    for y in range(im.height):
        n = sum(1 for x in range(im.width) if p[x, y][3] and (p[x, y][0] > 150 and (p[x, y][0] - p[x, y][2] > 60 or lum(p[x, y]) > 170)))
        if n >= 3: rows.append(y)
    return (min(rows), max(rows)) if rows else (0, im.height)
PW = max(p.width for p in PROBES) + 24; PH = 64 + 20
for k, pr in enumerate(PROBES):
    g0, g1 = grip_rows(pr); c = CHC[k]
    fr = []
    for f in range(10):
        out = Image.new('RGBA', (PW, PH)); dy = [-6, -3, 0, 1, 0, 0, 0, 0, 0, 0][f]
        im = pr.copy(); p = im.load()
        fl = [0, 0, 0, 0.7, 0.45, 0.25, 0.1, 0, 0, 0][f]
        if fl:
            for y in range(g0, g1 + 1):
                for x in range(im.width):
                    if p[x, y][3] and lum(p[x, y]) > 60: p[x, y] = mix(p[x, y], HEAD, fl) + (255,)
        ox = (PW - im.width) // 2; out.alpha_composite(im, (ox, 6 + dy)); o = out.load()
        tx, ty = PW // 2, 6 + im.height - 2                       # clip tip
        if 2 <= f <= 5:                                           # bite spark
            for s_ in range(6):
                a = math.pi * (0.15 + s_ * 0.14); d = 2 + (f - 2) * 3
                x, y = int(tx + math.cos(a + math.pi) * d), int(ty + math.sin(a + math.pi) * d * 0.6 + (f - 2))
                if 0 <= x < PW and 0 <= y < PH: o[x, y] = (HEAD if f < 4 else YEL) + (255,)
        if 3 <= f <= 8:                                           # ring pulse at the tip
            r = 3 + (f - 3) * 2.2; v = 1 - (f - 3) / 6
            for i in range(int(2 * math.pi * r * 1.5)):
                a = i / (r * 1.5); x, y = int(tx + math.cos(a) * r), int(ty + math.sin(a) * r * 0.45)
                if 0 <= x < PW and 0 <= y < PH and dith(x, y, v) and not o[x, y][3]: o[x, y] = mix(c, HEAD, v * 0.5) + (255,)
        fr.append(out)
    save('probe_attach_' + ('ch1', 'ch2')[k], fr)
    fr = []
    for f in range(8):
        out = Image.new('RGBA', (PW, PH)); im = pr.copy(); p = im.load()
        band = g0 + (g1 - g0 + 8) * f / 8 - 4
        for y in range(g0, g1 + 1):
            d = abs(y - band)
            if d < 4:
                for x in range(im.width):
                    if p[x, y][3] and lum(p[x, y]) > 50: p[x, y] = mix(p[x, y], HEAD if d < 1.5 else c, 0.55 * (1 - d / 4)) + (255,)
        out.alpha_composite(im, ((PW - im.width) // 2, 6)); fr.append(out)
    save('probe_live_' + ('ch1', 'ch2')[k], fr)
# ---- scope power-on and trace look
GLOWR = [HEAD, HOT, YEL, AMB, EMB]
def put_glow(p, x, y, v, ramp=GLOWR):
    if v <= 0.05 or not (0 <= x < GW and 0 <= y < GH) or not p[x, y][3]: return
    k = (1 - min(1.0, v)) * (len(ramp) - 0.8) + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.9
    if k > len(ramp) - 0.4: return
    c = ramp[int(max(0, min(len(ramp) - 1, k)))]
    if lum(p[x, y]) < lum(c): p[x, y] = c + (255,)
fr = []
for f in range(14):
    im = GL.copy(); p = im.load()
    open_ = [0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.55, 0.75, 0.9, 1, 1, 1, 1, 1][f]
    grid = [0, 0, 0, 0, 0, 0.1, 0.25, 0.45, 0.65, 0.8, 0.9, 1, 1, 1][f]
    for y in range(GH):
        for x in range(GW):
            if not p[x, y][3]: continue
            q = p[x, y]
            dark = mix(q, (6, 5, 4), 0.85 * (1 - grid))
            if (x, y) in GRID and 0 < grid < 1: dark = mix(q, AMB, 0.35 * (1 - abs(grid - 0.5) * 2))
            p[x, y] = dark + (255,)
    cy = GH / 2; half = open_ * GH / 2
    if f >= 1:
        lw = GW * min(1, f / 3)
        for x in range(int(GW / 2 - lw / 2), int(GW / 2 + lw / 2)):
            for dy in range(-2, 3):
                put_glow(p, x, int(cy + dy), (1.2 if dy == 0 else 0.5 / abs(dy)) * (1 - open_ * 0.8))
        if 0 < open_ < 1:                                         # the line opens into the screen: bright edges moving apart
            for x in range(GW):
                for e in (-1, 1):
                    put_glow(p, x, int(cy + e * half), 0.7 * (1 - open_))
    fr.append(im)
save('scope_on', fr)
TAU = 0.9; WIN = 5.0
def ch1(t):                                                       # RC charge, switch closes every 4 s, opens after 3 s
    ph = t % 4.0
    return 1 - math.exp(-ph / TAU) if ph < 3 else (1 - math.exp(-3 / TAU)) * math.exp(-(ph - 3) / 0.3)
def ch2(t): return 1.0 if (t % 4.0) < 3 else 0.0
BAND = (0.55, 0.7)                                                # goal band: at 1 s after closing, 55..70 % (example)
fr = []
for f in range(40):
    T = 4.0 * f / 40 + 4.0
    im = GL.copy(); p = im.load()
    y0, y1 = 10, GH - 10
    def ymap(v): return y1 - v * (y1 - y0)
    # goal band: dithered amber with dashed edges, at the moment 1 s after each closing within the window
    for k in range(-2, 3):
        tc = math.floor(T / 4.0) * 4.0 + k * 4.0 + 1.0
        xc = GW - 1 - (T - tc) / WIN * (GW - 1)
        if -8 < xc < GW + 8:
            ya, yb = ymap(BAND[1]), ymap(BAND[0])
            for y in range(int(ya), int(yb) + 1):
                for x in range(int(xc - 9), int(xc + 10)):
                    if 0 <= x < GW and p[x, y][3]:
                        edge = y in (int(ya), int(yb)) or abs(x - xc) > 8
                        if edge and ((x + y) // 2) % 2 == 0: p[x, y] = YEL + (255,)
                        elif not edge and BAYER[y % 4][x % 4] < 7: p[x, y] = mix(p[x, y], AMB, 0.6) + (255,)
    for ch, fn, ramp in ((1, ch2, [(255, 255, 255), (232, 230, 224), (168, 166, 160), (98, 96, 92), (54, 52, 50)]), (0, ch1, GLOWR)):
        prev = None
        for x in range(GW):
            t = T - (GW - 1 - x) / (GW - 1) * WIN
            if t < 0: continue
            y = ymap(fn(t) * (0.92 if ch == 0 else 0.5) + (0 if ch == 0 else 0.04))
            age = (GW - 1 - x) / (GW - 1)
            v = 1.0 - age * 0.75
            if prev is not None:
                for yy in range(int(min(prev, y)), int(max(prev, y)) + 1): put_glow(p, x, yy, v, ramp)
            put_glow(p, x, int(y), v, ramp); put_glow(p, x, int(y) - 1, v * 0.35, ramp); put_glow(p, x, int(y) + 1, v * 0.35, ramp)
            prev = y
        yh = int(ymap(fn(T) * (0.92 if ch == 0 else 0.5) + (0 if ch == 0 else 0.04)))
        for dy in range(-3, 4):                                   # bright beam head at the right edge
            for dx in range(-3, 1):
                r = math.hypot(dx, dy)
                if r < 3.2: put_glow(p, GW - 1 + dx, yh + dy, 1.3 - r * 0.35, ramp)
    fr.append(im)
save('scope_demo', fr)
print('ok')
