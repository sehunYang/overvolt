# Waveform window contents (spec 2.5): the scope glass inside the ui_screen frame, the two probes the player drags onto
# parts, and how the trace looks. The trace itself, its scale and the readouts are code; scope_demo only shows the look.
# Deterministic: no random.
#   scope_glass.png  screen face (Codex prompts/c/lamp_common.txt + scope_glass.txt, candidate 2, grid dimmed by 30% so
#                    the trace stands out, pixelized at 156 dots, 40 colours), 156x~95 dots: dark warm CRT glass with an
#                    8x6 graticule, centre-line ticks, dark rounded corners and one reflection.
#   probe_ch1 / probe_ch2 / probe_com  probes (Codex prompts/c/lamp_common.txt + probes.txt, second pair candidate 1,
#                    three cut apart and pixelized 64 dots on the long side, 40 colours + accent), slanted about 55 degrees:
#                    needle at the lower left (the point stabbed into a wire), cable stub at the upper right (the cable to
#                    the panel is code; the game may mirror a probe). CH1 bulb-yellow grip, CH2 steel-white grip, common
#                    (reference) black grip. Each channel reads the voltage between its needle and the common needle.
#   probe_attach (10, once)  a probe stabs into a wire: comes in along its own slant, the needle bites with a small spark,
#                    the grip flashes and a flat ring pulses out round the point.
#   probe_live (8, loop)     an attached probe: a band of its channel colour runs down to the needle (it is measuring).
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
# ---- probes: three, slanted ~55 degrees, needle at the lower left, cable at the upper right
src = Image.open(G_ + 'dprobes_1.png').convert('RGBA'); A = src.split()[3]
S8 = A.resize((src.width // 8, src.height // 8)); sw, sh_ = S8.size; sp = S8.load()
lab = {}; comps = []
for y in range(sh_):
    for x in range(sw):
        if sp[x, y] > 200 and (x, y) not in lab:
            st = [(x, y)]; lab[(x, y)] = len(comps); c = []
            while st:
                u, v = st.pop(); c.append((u, v))
                for du, dv in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (u + du, v + dv)
                    if 0 <= q[0] < sw and 0 <= q[1] < sh_ and q not in lab and sp[q] > 200: lab[q] = len(comps); st.append(q)
            comps.append(c)
comps = sorted([c for c in comps if len(c) > 50], key=lambda c: min(u for u, v in c))
assert len(comps) == 3, len(comps)
PROBES = []; TIPS = []
for n, c in zip(('ch1', 'ch2', 'com'), comps):
    cells = set(c); m = Image.new('L', src.size, 0); mp = m.load()
    for u, v in cells:                                            # this probe's cells, one cell of margin
        for du in (-1, 0, 1):
            for dv in (-1, 0, 1):
                for yy in range((v + dv) * 8, (v + dv) * 8 + 8):
                    for xx in range((u + du) * 8, (u + du) * 8 + 8):
                        if 0 <= xx < src.width and 0 <= yy < src.height: mp[xx, yy] = 255
    part = src.copy(); a = Image.composite(A.point(lambda v: 255 if v > 160 else 0), Image.new('L', src.size, 0), m); part.putalpha(a)
    part = part.crop(a.getbbox()); part.save(OUT + 'probe_src_' + n + '.png')
    subprocess.run([sys.executable, H_ + '/pixelize.py', OUT + 'probe_src_' + n + '.png', OUT + 'c_probe_' + n + '.png', '64', '1', '40', 'accent'], check=True)
    im = neutral(Image.open(OUT + 'c_probe_' + n + '.png').convert('RGBA'))
    im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/probe_' + n + '.png')
    pp = im.load(); pts = [(x, y) for y in range(im.height) for x in range(im.width) if pp[x, y][3]]
    TIPS.append(max(pts, key=lambda q: q[1] - q[0] * 0.6))           # needle point: lowest, leftmost
    PROBES.append(im)
print('probes', [p.size for p in PROBES], 'tips', TIPS)
CHC = [(255, 214, 92), (232, 230, 224), (150, 146, 140)]          # CH1 bulb yellow, CH2 steel white, common grey
PAD = 14
PW = max(p.width for p in PROBES) + PAD * 2; PH = max(p.height for p in PROBES) + PAD * 2
AX = (-0.55, 0.83)                                                # unit axis from cable towards the needle
STEP = [(14, -21), (7, -10), (0, 0), (-1, 1), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0)]
for k, pr in enumerate(PROBES):
    c = CHC[k]; tx0, ty0 = TIPS[k]; pp0 = pr.load()
    body = [(x, y) for y in range(pr.height) for x in range(pr.width) if pp0[x, y][3]]
    proj = {q: q[0] * AX[0] + q[1] * AX[1] for q in body}; pmin, pmax = min(proj.values()), max(proj.values())
    fr = []
    for f in range(10):
        out = Image.new('RGBA', (PW, PH)); im = pr.copy(); p = im.load()
        fl = [0, 0, 0, 0.7, 0.45, 0.25, 0.1, 0, 0, 0][f]
        if fl:
            for q in body:
                if lum(p[q]) > 30: p[q] = mix(p[q], HEAD if k < 2 else (200, 196, 190), fl) + (255,)
        dx, dy = STEP[f]; out.alpha_composite(im, (PAD + dx, PAD + dy)); o = out.load()
        tx, ty = PAD + tx0, PAD + ty0
        if 2 <= f <= 5:                                           # the needle bites: sparks kick out from the point
            for s_ in range(6):
                a = math.pi * (1.05 + s_ * 0.16); d = 2 + (f - 2) * 3
                x, y = int(tx + math.cos(a) * d), int(ty + math.sin(a) * d * 0.7 + (f - 2) * 0.8)
                if 0 <= x < PW and 0 <= y < PH: o[x, y] = (HEAD if f < 4 else YEL) + (255,)
        if 3 <= f <= 8:                                           # ring pulse round the point, flat (on the board)
            r = 3 + (f - 3) * 2.2; v = 1 - (f - 3) / 6
            for i in range(int(2 * math.pi * r * 1.5)):
                a = i / (r * 1.5); x, y = int(tx + math.cos(a) * r), int(ty + math.sin(a) * r * 0.5)
                if 0 <= x < PW and 0 <= y < PH and dith(x, y, v) and not o[x, y][3]: o[x, y] = mix(c, HEAD, v * 0.5) + (255,)
        fr.append(out)
    save('probe_attach_' + ('ch1', 'ch2', 'com')[k], fr)
    fr = []
    for f in range(8):                                            # a band of the channel colour runs down to the needle
        out = Image.new('RGBA', (PW, PH)); im = pr.copy(); p = im.load()
        band = pmin + (pmax - pmin + 10) * f / 8 - 5
        for q in body:
            d = abs(proj[q] - band)
            if d < 4 and lum(p[q]) > 18: p[q] = mix(p[q], HEAD if d < 1.5 and k < 2 else c, 0.6 * (1 - d / 4)) + (255,)
        out.alpha_composite(im, (PAD, PAD)); fr.append(out)
    save('probe_live_' + ('ch1', 'ch2', 'com')[k], fr)
print('frame', PW, PH, 'tips in frame', [(PAD + t[0], PAD + t[1]) for t in TIPS])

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
