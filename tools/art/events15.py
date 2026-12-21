# Result screen stars and stage-select plates. Deterministic: no random.
#   star_off.png / star_on.png  result-screen star sockets (Codex prompts/c/lamp_common.txt + star.txt, candidate A, one
#                       image with both sockets, pixelized at 300 dots and split), each 148x145 dots, saved x4.
#   star_earn (16)     a star is earned: the empty recess warms up, the lit star slams in (oversized, white) and settles,
#                       sparks fly from the socket (once).
#   star_shine (12)    an earned star at rest: a glint sweeps across the star and its core breathes (loop).
#   stage_plate.png    stage-select plate (plate.txt, candidate A, 176 dots wide): lamp at the top, dark label area for
#                       the stage number and title (code text), three small star sockets. Lamp and mini stars lit by code.
#   padlock.png        padlock for locked stages (padlock.txt, candidate B, 64 dots tall).
#   plate_states (6)   locked, open (0 stars), 1, 2, 3 stars, boss open (hazard stripes on the label rim).
#   plate_select (8)   the plate under the cursor: lamp breathes, a warm light runs round the rim (loop).
#   plate_unlock (14)  a stage opens: the padlock rattles, the shackle springs, the lock drops away, the lamp catches (once).
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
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
def x4(im, name): im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/' + name)
# ---- stars
S = px('star_a.png', 'c_star.png', 300, 64)
OFF = S.crop((0, 0, 148, S.height)); ON = S.crop((152, 0, 300, S.height))
def fit(im):                                                      # same box for both, socket centred
    bb = im.getbbox(); c = im.crop(bb); out = Image.new('RGBA', (148, 145)); out.alpha_composite(c, ((148 - c.width) // 2, (145 - c.height) // 2)); return out
OFF, ON = fit(OFF), fit(ON)
x4(OFF, 'star_off.png'); x4(ON, 'star_on.png')
SW, SH = OFF.size; CX, CY = SW // 2, SH // 2
def warm(p): return p[3] and p[0] - p[2] > 45 and p[0] > 120     # the lit star and its rim glow
def scaled(im, k):                                                # nearest scale about the centre
    w, h = int(SW * k), int(SH * k); s = im.resize((w, h), Image.NEAREST)
    out = Image.new('RGBA', (SW, SH)); out.alpha_composite(s.crop(((w - SW) // 2, (h - SH) // 2, (w - SW) // 2 + SW, (h - SH) // 2 + SH))); return out
def whiten(im, t, only_warm=True):
    im = im.copy(); p = im.load()
    for y in range(SH):
        for x in range(SW):
            q = p[x, y]
            if q[3] and (not only_warm or warm(q)): p[x, y] = mix(q[:3], (255, 255, 255), t) + (q[3],)
    return im
def recess_glow(t):                                               # the empty star recess warms before the star arrives
    im = OFF.copy(); p = im.load()
    for y in range(SH):
        for x in range(SW):
            q = p[x, y]
            if q[3] and lum(q) < 60 and math.hypot(x - CX, y - CY) < 44: p[x, y] = mix(q[:3], AMB if lum(q) < 35 else YEL, t) + (q[3],)
    return im
PAD = 16
def earn(f):
    out = Image.new('RGBA', (SW + PAD * 2, SH + PAD * 2))
    if f < 3: out.alpha_composite(recess_glow([.12, .25, .4][f]), (PAD, PAD))
    else:
        k = {3: 1.3, 4: 1.12}.get(f, 1.0)
        w = {3: .8, 4: .55, 5: .35, 6: .2, 7: .1}.get(f, 0)
        dx = {4: 2, 5: -2, 6: 1}.get(f, 0)
        if k > 1:                                                 # oversized star alone, over the empty socket
            out.alpha_composite(OFF, (PAD + dx, PAD))
            st = Image.new('RGBA', (SW, SH)); sp = st.load()
            for y in range(SH):
                for x in range(SW):
                    q = ON.getpixel((x, y))
                    if warm(q) and math.hypot(x - CX, y - CY) < 50: sp[x, y] = q
            st = whiten(st, w); bw, bh = int(SW * k), int(SH * k)
            out.alpha_composite(st.resize((bw, bh), Image.NEAREST), (PAD + dx + (SW - bw) // 2, PAD + (SH - bh) // 2))
        else:
            out.alpha_composite(whiten(ON, w) if w else ON, (PAD + dx, PAD))
    if f >= 4:
        for i, a in enumerate(range(-90, 270, 72)):               # sparks from the five star tips
            tx = PAD + CX + math.cos(math.radians(a)) * 40; ty = PAD + CY + math.sin(math.radians(a)) * 40
            burst(out, int(tx), int(ty), f - 4, 3, i + 2, spread=(a - 30, a + 30), sp0=2.0, grav=0.18, life0=6)
    return out
save('star_earn', [earn(f) for f in range(16)])
def shine(f):
    im = ON.copy(); p = im.load(); pos = -40 + f * 100 / 11
    for y in range(SH):
        for x in range(SW):
            q = p[x, y]
            if not warm(q): continue
            d = (x - CX) + (y - CY) * 0.6 - pos
            if abs(d) < 5: p[x, y] = mix(q[:3], (255, 255, 240), 0.55 * (1 - abs(d) / 5)) + (q[3],)
            r = math.hypot(x - CX, y - CY)
            if r < 12: p[x, y] = mix(p[x, y][:3], HEAD, 0.25 * (1 - abs(f - 6) / 6)) + (q[3],)
    return im
save('star_shine', [shine(f) for f in range(12)])
# ---- plate
P = px('plate_a.png', 'c_plate.png', 176, 64)
x4(P, 'stage_plate.png')
PW, PH = P.size
LAMP = [(x, y) for y in range(0, 30) for x in range(60, 116) if P.getpixel((x, y))[3] and P.getpixel((x, y))[0] - P.getpixel((x, y))[2] > 30]
LCX = sum(x for x, _ in LAMP) / len(LAMP); LCY = sum(y for _, y in LAMP) / len(LAMP)
SOCK = [(52, 93), (87, 93), (121, 93)]
MINI = [[(x, y) for y in range(cy - 10, cy + 11) for x in range(cx - 10, cx + 11) if math.hypot(x - cx, y - cy) <= 9.5 and lum(P.getpixel((x, y))) < 40] for cx, cy in SOCK]
def plate_lamp(im, k):
    for x, y in LAMP:
        q = P.getpixel((x, y)); r = math.hypot(x - LCX, y - LCY)
        c = HEAD if r < 1.6 else HOT if r < 3 else YEL if r < 4.6 else AMB
        put(im, x, y, mix(q[:3], c, k))
def mini_star(im, i, k=1.0):
    cx, cy = SOCK[i]
    for x, y in MINI[i]:
        t = ((x - cx) + (y - cy)) / 14                            # light from the upper left
        c = HOT if t < -0.35 else YEL if t < 0.3 else AMB
        if abs(x - cx) <= 1 and abs(y - cy) <= 1: c = HEAD
        put(im, x, y, mix(P.getpixel((x, y))[:3], c, k))
LOCK = px('padlock_b.png', 'c_lock.png', 64, 48, acc=False)
x4(LOCK, 'padlock.png')
def dim(im, k):
    im = im.copy(); p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            q = p[x, y]
            if q[3]: p[x, y] = (int(q[0] * k), int(q[1] * k), int(q[2] * k), q[3])
    return im
LBL = (13, 30, 161, 74)                                           # dark label area (x0, y0, x1, y1)
# the label well: an octagon (chamfered corners). Flood the dark well inside its box, then the hazard band is the
# bevel lip just outside it (4 dots of stripes and a dark edge), so the stripes follow the chamfers instead of a plain rectangle.
WELL = set(); _st = [(88, 57)]
while _st:
    x, y = _st.pop()
    if (x, y) in WELL or not (12 <= x <= 163 and 39 <= y <= 74) or lum(P.getpixel((x, y))) >= 70: continue
    WELL.add((x, y)); _st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
BAND = []
for y in range(32, 82):
    for x in range(6, 170):
        if (x, y) in WELL or not P.getpixel((x, y))[3]: continue
        d = min((max(abs(dx), abs(dy)) for dx in range(-5, 6) for dy in range(-5, 6) if (x + dx, y + dy) in WELL), default=9)
        if d <= 5: BAND.append((x, y, d))
def hazard(im):                                                   # boss stage: hazard stripes on the label lip
    for x, y, d in BAND:
        if d == 5: put(im, x, y, (14, 13, 12)); continue          # dark outer edge so the band reads as one strip
        yel = ((x - y) // 3) % 2 == 0                             # diagonal stripes, 3 dots each
        c = (HOT if d == 1 else YEL if d <= 3 else AMB) if yel else ((40, 36, 32) if d == 1 else (24, 22, 20))
        put(im, x, y, c)
def state(n):
    if n == 'locked':
        im = dim(P, 0.55); im.alpha_composite(LOCK, ((PW - LOCK.width) // 2, 22)); return im
    im = P.copy()
    if n == 'boss': hazard(im); return im
    if n > 0: plate_lamp(im, 1)
    for i in range(n): mini_star(im, i)
    return im
save('plate_states', [state(n) for n in ('locked', 0, 1, 2, 3, 'boss')])
SEL = [.55, .7, .85, 1, 1, .85, .7, .55]
RIM = [(x, y) for y in range(PH) for x in range(PW) if P.getpixel((x, y))[3] and any(not (0 <= x + dx < PW and 0 <= y + dy < PH) or not P.getpixel((x + dx, y + dy))[3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
def rim_pos(x, y): return (math.degrees(math.atan2(y - PH / 2, x - PW / 2)) + 360) % 360
def select(f):
    im = state(0); plate_lamp(im, SEL[f])                          # a newly opened stage under the cursor
    head = f * 45
    for x, y in RIM:
        d = (rim_pos(x, y) - head) % 360
        if d < 40: put(im, x, y, mix(im.getpixel((x, y))[:3], YEL, 0.9 * (1 - d / 40)))
        else: put(im, x, y, mix(im.getpixel((x, y))[:3], AMB, 0.35))
    return im
save('plate_select', [select(f) for f in range(8)])
def unlock(f):
    pad = 14; out = Image.new('RGBA', (PW, PH + pad))
    k = min(1, 0.55 + 0.45 * max(0, f - 6) / 4)
    base = dim(P, k) if k < 1 else P.copy()
    if f >= 10: plate_lamp(base, [1, .3, 1, 1][f - 10])
    out.alpha_composite(base, (0, pad))
    lx, ly = (PW - LOCK.width) // 2, 22 + pad
    if f < 4: out.alpha_composite(LOCK, (lx + [0, 2, -2, 1][f], ly))
    elif f < 6:                                                   # shackle springs: the lock jumps up a little
        out.alpha_composite(LOCK, (lx, ly - [4, 6][f - 4]))
        burst(out, lx + LOCK.width // 2, ly + 8, f - 4, 6, 3, spread=(-160, -20), sp0=1.6)
    elif f < 10:                                                  # drops away and fades
        l = dim(LOCK, 1 - (f - 6) * 0.22); a = l.split()[3].point(lambda v: int(v * (1 - (f - 6) / 4)))
        l.putalpha(a); out.alpha_composite(l, (lx, ly - 6 + [3, 9, 17, 27][f - 6]))
    return out
save('plate_unlock', [unlock(f) for f in range(14)])
