# Nickname and class code screen: a work badge is issued. Sits in the settings panel (set_panel).
# Codex: prompts/c/pause_common.txt + join_badge.txt (variant 1), join_parts.txt (variant 2).
#   join_badge  110 wide: medallion with a bulb, NAME strip (nickname by code), CLASS strip (class name by code)
#   join_field  262 wide: nickname window WIN        join_drum 34 wide: one of six code windows, glyph window DW
#   join_key(_on) 40 wide: code keypad key for mobile
# Motions: join_stamp (16, once, overlay: canvas CW x CH, badge at BX, BY): press head drops on the name strip at
#   frame 4 (code shows the stamped name from there), sparks, lifts away; join_badge_light (6, once) and _glow (8,
#   loop): the bulb lights after the stamp; join_field_on / join_drum_on (8, loop, active rim); join_drum_roll
#   (5, once, a letter turning in); join_drum_ok (8, loop) and join_drum_err / join_field_err (8, once).
import math
from PIL import Image
from fxlib import save, hard, cut, dots, put, mix, burst, lum, dith, PX, OUT, HEAD, HOT, YEL, AMB, EMB, RED

GEN = OUT + 'gen/out/'
a, b = hard(Image.open(GEN + 'join_badge_1.png')), hard(Image.open(GEN + 'join_parts_2.png'))
badge, press = dots(cut(a, (0, 60, 600, 980)), 171), dots(cut(a, (640, 60, 1536, 980)), 122)
press = press.crop((0, 15, press.width, press.height))      # drop the flange at the top of the rod
field = dots(cut(b, (0, 60, 1536, 460)), 262)
drum = dots(cut(b, (0, 500, 480, 1024)), 43)
key, key_on = dots(cut(b, (540, 500, 1040, 1024)), 40), dots(cut(b, (1060, 500, 1536, 1024)), 40)
brass = lambda p: p[3] and p[0] > p[2] + 34

def rim(im, lo, hi, amount, f=None, n=8):
    """Brass trim recoloured between lo and hi; with f, a glint runs round it."""
    o = im.copy(); cx, cy = im.width / 2, im.height / 2
    for y in range(im.height):
        for x in range(im.width):
            p = im.getpixel((x, y))
            if not brass(p): continue
            t = amount
            if f is not None:
                d = (math.atan2((y - cy) * cx / cy, x - cx) / (2 * math.pi) - f / n) % 1
                t = min(1, amount + (0.6 if min(d, 1 - d) < 0.09 else 0))
            o.putpixel((x, y), mix(p, mix(lo, hi, t), 0.25 + 0.75 * t) + (255,))
    return o
def shake(im, dx): o = Image.new('RGBA', im.size); o.paste(im, (dx, 0)); return o

save('join_field_on', [rim(field, AMB, HOT, .35, f) for f in range(8)])
save('join_drum_on', [rim(drum, AMB, HOT, .35 + .35 * (0.5 + 0.5 * math.cos(2 * math.pi * f / 8))) for f in range(8)])
save('join_drum_ok', [rim(drum, YEL, HEAD, .45, f) for f in range(8)])
ERR = [(0, 0), (2, 1), (-2, 1), (2, .9), (-1, .9), (1, .8), (0, .8), (0, .75)]
for n, im in (('join_drum_err', drum), ('join_field_err', field)):
    # shaking needs room: 2 dots each side
    fr = []
    for dx, t in ERR:
        o = Image.new('RGBA', (im.width + 4, im.height)); o.paste(rim(im, RED[1], (226, 60, 40), t) if t else im, (2 + dx, 0)); fr.append(o)
    save(n, fr)
# drum window: dark smooth area inside the brass rim
xs = [x for x in range(drum.width) if brass(drum.getpixel((x, drum.height // 2)))]; ys = [y for y in range(drum.height) if brass(drum.getpixel((drum.width // 2, y)))]
l = max(x for x in xs if x < drum.width // 2) + 1; r = min(x for x in xs if x > drum.width // 2) - 1
t_ = max(y for y in ys if y < drum.height // 2) + 1; bt = min(y for y in ys if y > drum.height // 2) - 1
DW = (l, t_, r, bt); print('drum window', DW)
fr = []
for f in range(5):
    o = drum.copy()
    if f < 4:
        for y in range(DW[1], DW[3] + 1):
            u = (y - DW[1]) / (DW[3] - DW[1]); ang = math.asin(max(-1, min(1, 2 * u - 1))) / math.pi + 0.5
            k = (ang * 3 + f * 0.36) % 1
            for x in range(DW[0], DW[2] + 1):
                p = o.getpixel((x, y))
                if k < 0.12: o.putpixel((x, y), mix(p, (0, 0, 0), .75) + (255,))
                elif 0.35 < k < 0.8 and DW[0] + 4 < x < DW[2] - 4 and dith(x, y, .55): o.putpixel((x, y), mix(p, HOT, .5) + (255,))
    fr.append(o)
save('join_drum_roll', fr)

# badge: the bulb in the medallion lights up
MED = (badge.width // 2, round(badge.height * 0.355), 32)
def lit(t):
    o = badge.copy(); cx, cy, R = MED
    for y in range(badge.height):
        for x in range(badge.width):
            p = badge.getpixel((x, y)); d = math.hypot(x - cx, y - cy)
            if not p[3] or d > R + 5 or t <= 0: continue
            if d < R - 5:
                line_ = lum(p) > 95
                o.putpixel((x, y), mix(p, HEAD if line_ else YEL, t * (.85 if line_ else .55 * max(0, 1 - d / R))) + (255,))
            elif brass(p): o.putpixel((x, y), mix(p, HOT, t * .4) + (255,))
    return o
save('join_badge_light', [lit(t) for t in (0, .9, .2, 1, .6, .85)])
save('join_badge_glow', [lit(.85 + .15 * math.sin(2 * math.pi * f / 8)) for f in range(8)])

# stamp overlay
CW, CH, BX, BY = 150, 176, 20, 9                     # canvas starts at the top edge of the control area
STRIKE = BY + round(badge.height * 0.752)            # press bottom at the lower edge of the name strip
Y = [-60, -10, 40, 100, STRIKE, STRIKE, STRIKE, STRIKE - 3, STRIKE - 16, STRIKE - 42, STRIKE - 78, 20, -20, -60, -60, -60]
fr = []
for f, y in enumerate(Y):
    o = Image.new('RGBA', (CW, CH)); dx = 1 if f == 5 else 0
    px = (CW - press.width) // 2 + dx; top = y - press.height
    o.paste(press, (px, top), press)
    for yy in range(0, max(0, min(CH, top + 2))):      # the piston rod goes on up out of the panel
        for x in range(press.width):
            p = press.getpixel((x, round(press.height * 0.25)))
            if p[3]: o.putpixel((px + x, yy), p)
    if f >= 4:
        for sx, sp, sd in ((px + 3, (-200, -140), 3), (px + press.width - 4, (-40, 20), 5), (CW // 2 - 30, (-160, -100), 7), (CW // 2 + 30, (-80, -20), 9)):
            burst(o, sx, STRIKE - 1, f - 4, 6, sd, spread=sp, sp0=2.0, grav=.32, life0=5)
    if f == 4:
        for x in range(px - 4, px + press.width + 4):
            for k in range(3):
                if 0 <= x < CW and dith(x, k, 1 - k * .3): put(o, x, STRIKE + k, HEAD if k == 0 else HOT)
    fr.append(o)
save('join_stamp', fr)
print('strike', STRIKE, 'badge', badge.size, 'field', field.size, 'drum', drum.size, 'key', key.size, key_on.size, 'press', press.size)

for n, im in [('join_badge', badge), ('join_field', field), ('join_drum', drum), ('join_key', key), ('join_key_on', key_on), ('join_press', press)]:
    im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(PX + 'c/' + n + '.png')
