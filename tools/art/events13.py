# Segmented conveyor and the discard counter (game screen). Deterministic: no random.
#   belt_divider.png   10x50 dots (x4): a bolted joint plate over both rails with a roller drum between two belt
#                      segments. The belt is laid as segments of 4 tiles (192 dots) with a divider between, so the
#                      code runs only the segments a new part travels over (FEED -> its slot) and the rest stay still.
#   trash_lamps_96.png the ground bin with five round lamps on its front panel (unlit). Lit lamps = discards left
#                      (arcade: 5, one recharges every 8 s). The code paints the lamps with fxlib.bin_lamp.
#   trash_count (6)    states 5, 4, 3, 2, 1, 0 left (one frame each).
#   trash_use (8)      a discard spends the rightmost lit lamp: it flares, then dies out.
#   trash_charging (8) a spent lamp glows faintly and pulses while it recharges (loop).
#   trash_recharge (8) recharge done: the lamp catches with a flicker and stays lit.
#   trash_empty (8)    discard refused with none left: all five blink red twice.
from PIL import Image
from fxlib import *
# ---- divider
DW = 10
TILE = small('conveyor_96.png')
dv = Image.new('RGBA', (DW, 50))
for y in range(50):
    for x in range(DW):
        if y < 9 or y >= 40:                                      # joint plate over the rails
            edge = x in (0, DW - 1) or y in (0, 8, 40, 49)
            c = MET[0] if edge else MET[4] if (x == 1 or y in (1, 41)) else MET[3] if x < DW - 2 else MET[2]
            put(dv, x, y, c)
        else:                                                     # roller drum between the segments
            if x in (0, DW - 1): put(dv, x, y, (8, 8, 8)); continue
            tone = [MET[1], MET[3], MET[4], MET[4], MET[3], MET[2], MET[1], MET[0]][x - 1]
            if y in (9, 39): tone = MET[0]
            put(dv, x, y, tone)
for bx, by in ((4, 4), (4, 44)):                                  # hex bolts
    for dx, dy, c in ((0, 0, MET[4]), (1, 0, MET[3]), (0, 1, MET[2]), (1, 1, MET[1]), (-1, 0, MET[2]), (0, -1, MET[4])): put(dv, bx + dx, by + dy, c)
dv.resize((DW * 4, 200), Image.NEAREST).save(PX + 'c/belt_divider.png')
# ---- bin with lamp sockets
BIN = small('trash_96.png')
base = BIN.copy()
for y in range(63, 81):                                           # replace the plates and slots with a plain lamp panel
    for x in range(10, 63):
        p = base.getpixel((x, y))
        if p[3]: put(base, x, y, MET[2] if y < 79 else MET[1])
for x in range(10, 63): put(base, x, 63, MET[0]); put(base, x, 64, MET[3]); put(base, x, 81, MET[3])
for i in range(5): bin_lamp(base, i, 'off')
base.resize((base.width * 4, base.height * 4), Image.NEAREST).save(PX + 'trash_lamps_96.png')
def state(n, extra=None):
    im = base.copy()
    for i in range(5): bin_lamp(im, i, 'on' if i < n else 'off')
    if extra: extra(im)
    return im
save('trash_count', [state(n) for n in (5, 4, 3, 2, 1, 0)])
USE = [1.0, 1.0, 0.7, 0.45, 0.25, 0.12, 0.05, 0]                  # lamp 4 (rightmost lit) flares then dies
def use(f):
    im = state(4); bin_lamp(im, 4, 'on' if f > 0 else 'on', USE[f])
    if f == 1:
        for dx, dy in ((0, -7), (7, 0), (-7, 0), (5, -5), (-5, -5)): put(im, BIN_LAMPS[4][0] + dx, BIN_LAMPS[4][1] + dy, HOT)
    return im
save('trash_use', [use(f) for f in range(8)])
save('trash_charging', [state(4, lambda im, f=f: bin_lamp(im, 4, 'on', 0.12 + 0.12 * (1 - abs(f - 4) / 4))) for f in range(8)])
REC = [0.25, 0.7, 0.1, 0.9, 0.3, 1.0, 1.0, 1.0]
save('trash_recharge', [state(4, lambda im, k=k: bin_lamp(im, 4, 'on', k)) for k in REC])
EMP = [1, 1, 0, 0, 1, 1, 0, 0]
def empty(f):
    im = state(0)
    for i in range(5): bin_lamp(im, i, 'red' if EMP[f] else 'off', 1.0)
    return im
save('trash_empty', [empty(f) for f in range(8)])
