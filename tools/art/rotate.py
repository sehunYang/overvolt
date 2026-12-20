# Turning a held part a quarter turn (rotate command, D17). Deterministic: no random.
#   rotate_<part>  one-shot: horizontal sprite -> two in-between frames (the sprite turned 30 and 60 degrees,
#                  the second taken from the vertical drawing so the light stays upper-left) -> vertical sprite,
#                  with a short light arc trailing the two ends. Play backwards to turn back to horizontal.
# The in-betweens are the only rotated pixels and last one frame each, so the turn reads as a quick snap.
# Input: assets/px/<horizontal>_96.png and v_<part>_96.png. Output: $ART_OUT/anim/rotate_<part>.png (x4).
import math
from PIL import Image
from fxlib import *

S = 96
def square(name):
    """A horizontal sprite centred in a 96x96 cell (its leads already run to the left and right edges)."""
    im = small(name); o = Image.new('RGBA', (S, S)); o.paste(im, (0, (S - im.height) // 2), im); return o
def turned(im, deg):
    """Clockwise turn about the cell centre, nearest neighbour (keeps hard pixels)."""
    return im.rotate(-deg, resample=Image.NEAREST, center=(S / 2, S / 2))
def arc(im, a0, a1, r, c):
    """Short trail of light along a circle (clockwise screen angles in degrees, 0 = right)."""
    n = max(2, int(abs(a1 - a0) / 4))
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        for rr in (r, r - 1):
            put(im, S / 2 + math.cos(a) * rr, S / 2 + math.sin(a) * rr, c if i > n / 2 else mix(c, AMB, 0.5))
def rotate_sheet(hname, vname, out):
    h, v = square(hname), small(vname)
    fr = [h.copy(), turned(h, 30), turned(v, -30), v.copy(), v.copy()]
    for k, (a0, a1) in enumerate([(None, None), (-10, 30), (30, 60), (60, 90), (None, None)]):
        if a0 is None: continue
        for base in (0, 180):                                # both ends trail an arc
            arc(fr[k], base + a0, base + a1, 44, HOT if k < 3 else YEL)
    save(out, fr)
for hname, vname, out in [('res_cool_1_96.png', 'v_res_96.png', 'rotate_res'),
                          ('batt_c1_96.png', 'v_batt_96.png', 'rotate_batt'),
                          ('bulb_off_96.png', 'v_bulb_96.png', 'rotate_bulb')]:
    rotate_sheet(hname, vname, out)
