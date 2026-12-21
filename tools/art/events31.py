# Settings screen: a wide control panel of the same machine as the pause cabinet, with its controls.
# Codex: prompts/c/pause_common.txt + set_panel.txt (variant 1), set_parts.txt (variant 1).
#   set_panel    500x327 dots: nameplate NAME, control area RECESS (labels and controls placed by code)
#   set_toggle(_on) 56x27: bat lever left = off, right = on (the slot behind it lights up)
#   set_fader    140x23 track, groove GROOVE with 10 light cells drawn by set_fader_lit (code shows only the
#                part left of the cap); set_fader_cap 17x31, centre on the groove
#   set_key(_on) 62x35: language key, raised / pressed and lit
# Motions: set_panel_idle (nameplate sheen, 16), set_toggle_turn_on / _off (7, once), set_toggle_glow (8, loop),
#   set_fader_lit (8, loop, full strip), set_fader_cap_hold (6, loop), set_key_press / _release (5, once),
#   set_key_glow (8, loop). Toggle sheets have PAD dots of room on every side for the sparks.
import colorsys, math, os
from PIL import Image
from fxlib import save, put, mix, burst, lum, PX, OUT, HEAD, HOT, YEL, AMB, EMB

GEN = OUT + 'gen/out/'
def hard(im, t=160):
    im = im.convert('RGBA'); im.putalpha(im.getchannel('A').point(lambda v: 255 if v > t else 0)); return im
def cut(im, box=None):
    im = im.crop(box) if box else im
    return im.crop(im.getbbox())
RAMP = [8, 16, 25, 34, 44, 55, 68, 83, 100, 120, 144, 172, 200]
def dots(im, g):
    """Shrink to g dots on the long side. Steel goes to a fixed neutral grey ramp, brass and hazard yellow keep
    their colour (plain colour reduction had tinted the steel tan)."""
    s = g / max(im.size); w, h = round(im.width * s), round(im.height * s)
    im = im.resize((w * 4, h * 4), Image.BOX).resize((w, h), Image.NEAREST); o = Image.new('RGBA', (w, h))
    for y in range(h):
        for x in range(w):
            r, gg, b, a = im.getpixel((x, y))
            if a <= 110: continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255, gg / 255, b / 255)
            if ss > 0.42 and vv > 0.3 and hh < 0.18: c = tuple(min(255, v // 10 * 10 + 5) for v in (r, gg, b))
            else:
                l = min(RAMP, key=lambda v: abs(v - lum((r, gg, b)))); c = (l + (l > 40) * 2, l, max(0, l - (l > 40) * 2))
            o.putpixel((x, y), c + (255,))
    return o
panel = dots(cut(hard(Image.open(GEN + 'set_panel_1.png'))), 500)
src = hard(Image.open(GEN + 'set_parts_1.png'))
tog_l, tog_r = dots(cut(src, (0, 200, 540, 500)), 56), dots(cut(src, (570, 200, 1080, 500)), 56)
cap, track = dots(cut(src, (1150, 130, 1500, 560)), 31), dots(cut(src, (0, 700, 600, 880)), 140)
key_up, key_dn = dots(cut(src, (620, 650, 1040, 920)), 62), dots(cut(src, (1100, 650, 1536, 920)), 62)
NAME = (100, 28, 400, 59); RECESS = (30, 71, 470, 281)
SLOT = (10, 8, 43, 17); BALL_L, BALL_R = (15, 13), (40, 13); GROOVE = (20, 9, 119, 12); FACE = (8, 10, 54, 27); PAD = 6

# ---------- nameplate sheen
fr = []
for f in range(16):
    im = panel.copy(); x0 = NAME[0] - 14 + (NAME[2] - NAME[0] + 28) * f / 15
    for y in range(NAME[1] - 6, NAME[3] + 7):
        for x in range(NAME[0] - 7, NAME[2] + 8):
            p = panel.getpixel((x, y))
            if abs(x + y * 0.5 - 22 - x0) < 5 and p[0] > p[2] + 40: im.putpixel((x, y), mix(p, HEAD, 0.45) + (255,))
    fr.append(im.crop((NAME[0] - 8, NAME[1] - 8, NAME[2] + 9, NAME[3] + 9)))      # overlay of the nameplate only
save('set_panel_idle', fr)

# ---------- toggle
def lit_slot(im, t, f=0):
    if t <= 0: return im
    im = im.copy(); s = im.copy()
    for y in range(SLOT[1], SLOT[3] + 1):
        for x in range(SLOT[0], SLOT[2] + 1):
            p = s.getpixel((x, y))
            if lum(p) < 48:
                w = 0.5 + 0.5 * math.sin((x - f * 4.25) * 2 * math.pi / 34)
                edge = y <= SLOT[1] + 1 or y >= SLOT[3] - 1
                im.putpixel((x, y), mix(p, AMB if edge else mix(YEL, HOT, w), t) + (255,))
    return im
base = tog_r.copy(); base.paste(tog_l.crop((28, 0, 56, 27)), (28, 0))
ball = Image.new('RGBA', tog_l.size)
for y in range(27):
    for x in range(56):
        if math.hypot(x - BALL_L[0], y - BALL_L[1]) <= 6.2: ball.putpixel((x, y), tog_l.getpixel((x, y)))
def mid(x): im = base.copy(); im.alpha_composite(ball, (x - BALL_L[0], 0)); return im
def pad(im): o = Image.new('RGBA', (im.width + 2 * PAD, im.height + 2 * PAD)); o.paste(im, (PAD, PAD)); return o
seq = [(tog_l, 0), (mid(20), 0), (mid(31), 0.3), (tog_r, 1), (tog_r, 1), (tog_r, 0.85), (tog_r, 0.8)]
on = []
for i, (im, t) in enumerate(seq):
    o = pad(lit_slot(im, t))
    if i >= 3: burst(o, PAD + BALL_R[0] + 5, PAD + BALL_R[1] - 4, i - 3, 5, 3, spread=(-120, 20), sp0=1.3, grav=0.3)
    on.append(o)
save('set_toggle_turn_on', on)
save('set_toggle_turn_off', [pad(lit_slot(im, t)) for im, t in [(tog_r, .8), (mid(35), .45), (mid(25), .2), (tog_l, .1), (tog_l, .05), (tog_l, 0), (tog_l, 0)]])
save('set_toggle_glow', [pad(lit_slot(tog_r, 0.8, f)) for f in range(8)])

# ---------- fader: 10 light cells in the groove, a glint travels along them
fr = []
for f in range(8):
    im = Image.new('RGBA', track.size)
    for i in range(10):
        c = mix(AMB, YEL, 0.35 + 0.065 * i); c = mix(c, HEAD, 0.55) if f == i * 8 // 10 else c
        for x in range(GROOVE[0] + i * 10, GROOVE[0] + i * 10 + 9):
            for y in range(GROOVE[1], GROOVE[3] + 1): put(im, x, y, mix(c, HOT, 0.4) if y == GROOVE[1] else c if y < GROOVE[3] else mix(c, EMB, 0.6))
    fr.append(im)
save('set_fader_lit', fr)
fr = []
for f in range(6):
    o = Image.new('RGBA', (cap.width + 6, cap.height + 6)); g = 0.5 + 0.5 * math.sin(2 * math.pi * f / 6)
    al = cap.getchannel('A'); on_ = lambda x, y: 0 <= x < cap.width and 0 <= y < cap.height and al.getpixel((x, y)) > 0
    for y in range(-2, cap.height + 2):
        for x in range(-2, cap.width + 2):
            if not on_(x, y) and any(on_(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): put(o, x + 3, y + 3, mix(AMB, HOT, g))
    for y in range(cap.height):
        for x in range(cap.width):
            p = cap.getpixel((x, y))
            if p[3]: put(o, x + 3, y + 3, mix(p, HOT, 0.12 + 0.28 * g) if p[0] > p[2] + 25 else mix(p, (255, 255, 255), 0.08))
    fr.append(o)
save('set_fader_cap_hold', fr)

# ---------- language key
def key_lit(t):
    im = key_dn.copy()
    for y in range(im.height):
        for x in range(im.width):
            p = im.getpixel((x, y))
            if not p[3]: continue
            line_ = FACE[0] - 2 <= x <= FACE[2] + 2 and FACE[1] - 2 <= y <= FACE[3] + 2 and lum(p) > 85
            if line_ or p[0] > p[2] + 40: im.putpixel((x, y), mix((62, 54, 40), HOT if lum(p) > 150 else YEL, t) + (255,))
            elif FACE[0] <= x <= FACE[2] and FACE[1] <= y <= FACE[3]:
                e = min(x - FACE[0], FACE[2] - x, y - FACE[1], FACE[3] - y)
                if e < 4: im.putpixel((x, y), mix(p, AMB, t * (0.3 - 0.07 * e)) + (255,))
    return im
half = Image.new('RGBA', key_up.size); half.paste(key_up.crop((0, 0, 62, 33)), (0, 2))
press = [key_up, half, key_lit(0), key_lit(1.0), key_lit(0.85)]
save('set_key_press', press); save('set_key_release', [key_lit(0.6), key_lit(0), half, key_up, key_up])
save('set_key_glow', [key_lit(0.8 + 0.2 * math.sin(2 * math.pi * f / 8)) for f in range(8)])

for n, im in [('set_panel', panel), ('set_toggle', tog_l), ('set_toggle_on', lit_slot(tog_r, .8)), ('set_fader', track), ('set_fader_cap', cap), ('set_key', key_up), ('set_key_on', key_lit(.85))]:
    im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/' + n + '.png')
