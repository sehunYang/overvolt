# How-to pictures (first play test, 2026-12-26): short loops that show each control with the game's own art.
# 288x192 dots, played at 10 frames a second. Two versions: pc (mouse cursor + a mouse that lights the button to press)
# and touch (a gloved finger). Output: $ART_OUT/anim/how_<name>_<pc|touch>.png (x4). Deterministic: no random.
import math
from PIL import Image
from fxlib import *

W, H = 288, 192
def px(n): return small(n + '.png')
FLOOR = px('floor_r2b'); BELT = frames_of('conveyor', 48)[0]; BIN = px('trash_lamps_96')
RES, VRES = px('res_cool_1_96'), px('v_res_96'); BATT = px('batt_c1_96'); METER = px('meter_nn_1_96')
SWO, SWC = px('switch_open_96'), px('switch_closed_96'); B0, B1 = px('bulb_off_96'), px('bulb_1_96')
CAP = px('capacitor_96'); GAUGE = frames_of('cap_gauge_lit', 60); RHEO, KNOB = px('rheostat_96'), px('c/rheo_knob')
CUR = {k: px('c/cur_' + k) for k in ('point', 'grab', 'iron', 'erase')}
HOT_AT = dict(point=(6, 2), iron=(4, 25), erase=(2, 21), grab=(13, 25))
MOUSE, ML, MR, HAND = px('c/in_mouse'), px('c/in_mouse_l'), px('c/in_mouse_r'), px('c/in_hand')
TOUCH = {k: frames_of(f'touch_idle_{k}', 52)[0] for k in ('wire', 'erase', 'rotate')}
TOUCH_ON = {k: frames_of(f'touch_on_{k}', 52)[2] for k in ('wire', 'erase', 'rotate')}
FRAME, DIE = px('c/feeder_frame'), px('c/feeder_die'); PLAMP = frames_of('press_lamp', 15)

def lead(im):
    ys = [y for y in range(im.height) if im.getpixel((0, y))[3] > 128]; return (ys[0] + ys[-1]) // 2 if ys else im.height // 2
def cell(c, r=0): return 48 + 96 * c, 48 + 96 * r
def board(rows=2):
    im = Image.new('RGBA', (W, H), (15, 14, 14, 255))
    for r in range(rows):
        for c in range(3):
            f = FLOOR.copy()
            im.alpha_composite(f, (c * 96, r * 96))
    return Image.blend(im, Image.new('RGBA', (W, H), (15, 14, 14, 255)), 0.22)
def part(im, p, x, y, alpha=1.0, v=False):
    if alpha < 1: p = p.copy(); p.putalpha(p.getchannel('A').point(lambda a: int(a * alpha)))
    im.alpha_composite(p, (int(x - 48), int(y - (48 if v else lead(p)))))
COLD = [(19, 18, 18), (185, 179, 173), (139, 139, 139), (66, 65, 66), (18, 17, 17)]
LIT = [(19, 18, 18), (176, 130, 48), (246, 227, 166), (176, 130, 48), (18, 17, 17)]
def wire(im, x0, y0, x1, y1, lit=False):
    for i, c in enumerate(LIT if lit else COLD):
        if y0 == y1:
            for x in range(int(min(x0, x1)), int(max(x0, x1)) + 1): put(im, x, y0 - 2 + i, c)
        else:
            for y in range(int(min(y0, y1)), int(max(y0, y1)) + 1): put(im, x0 - 2 + i, y, c)
def joint(im, x, y):
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            if abs(dx) + abs(dy) < 5: put(im, x + dx, y + dy, (185, 179, 173) if abs(dx) + abs(dy) < 2 else (139, 139, 139))
def polyline(im, pts, upto, lit=False):
    """Draw the first `upto` dots of a wire that runs through pts; returns the end of it."""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = abs(x1 - x0) + abs(y1 - y0); k = min(1, upto / L)
        x, y = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k; wire(im, x0, y0, x, y, lit)
        if upto <= L: return x, y
        joint(im, x1, y1); upto -= L
    return pts[-1]
def length(pts): return sum(abs(b[0] - a[0]) + abs(b[1] - a[1]) for a, b in zip(pts, pts[1:]))
def along(pts, s):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = abs(x1 - x0) + abs(y1 - y0)
        if s <= L: return x0 + (x1 - x0) * s / L, y0 + (y1 - y0) * s / L
        s -= L
    return pts[-1]
def ease(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)
def go(a, b, t): t = ease(t); return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

def ring(im, x, y, r, c=YEL):
    for a in range(0, 360, 4):
        X, Y = x + math.cos(math.radians(a)) * r, y + math.sin(math.radians(a)) * r; put(im, X, Y, c)
def spot(im, x, y, on=True):                                   # dashed marks of the cell a part is about to go to
    if not on: return
    for i in range(4, 92, 12):
        for d in range(7):
            for e in range(2):
                for X, Y in ((x - 48 + i + d, y - 45 + e), (x - 48 + i + d, y + 43 + e), (x - 45 + e, y - 48 + i + d), (x + 43 + e, y - 48 + i + d)): put(im, X, Y, (242, 240, 220))
def pointer(im, touch, x, y, tool, down=False, button='l', mouse=True):
    """tool: cursor of the pc version. down: the button (or the finger) is pressed."""
    if touch:
        if down: ring(im, x, y, 8); ring(im, x, y, 9, AMB)
        im.alpha_composite(HAND, (max(0, min(W - HAND.width, int(x - 19))), max(0, min(H - 20, int(y + (0 if down else 5)))))) if y < H - 20 else None
        return
    hx, hy = HOT_AT[tool]; X, Y = int(x - hx), int(y - hy)
    c = CUR[tool]; im.alpha_composite(c, (max(0, min(W - c.width, X)), max(0, min(H - c.height, Y))))
    if mouse: corner(im, (ML if button == 'l' else MR) if down else MOUSE)
def corner(im, icon):                                          # the mouse (or a key) sits on a small dark plate, lower right
    x0, y0 = W - 40, H - 50
    for y in range(y0, H - 4):
        for x in range(x0, W - 4):
            e = x in (x0, W - 5) or y in (y0, H - 5)
            put(im, x, y, (92, 88, 84) if e else (22, 21, 20))
    im.alpha_composite(icon, (x0 + 18 - icon.width // 2, y0 + 23 - icon.height // 2))
def key(down):
    im = Image.new('RGBA', (26, 28)); o = 3 if down else 0
    for y in range(28):
        for x in range(26):
            if (x in (0, 25) and y in (0, 27)): continue
            if y >= o and y < 28:
                top = y < 21 + o
                put(im, x, y, (17, 16, 15) if x in (0, 25) or y in (o, 27) else ((150, 146, 140) if y == o + 1 else (242, 193, 78) if down and top else (108, 104, 100) if top else (58, 55, 52)))
    R = ['111110', '110011', '110011', '111110', '110110', '110011', '110011']
    for j, row in enumerate(R):
        for i, b in enumerate(row):
            if b == '1':
                for dy in (0, 1): put(im, 7 + i * 2, 4 + o + j * 2 + dy, (20, 18, 17)); put(im, 8 + i * 2, 4 + o + j * 2 + dy, (20, 18, 17))
    return im
def belt(im, y=136):
    for x in range(0, W, 48): im.alpha_composite(BELT, (x, y))
BY = 136 + 25

def d_wire(t, f, N=30):
    im = board(); P = [cell(0, 0), cell(2, 0), cell(2, 1)]; L = length(P); s = L * ease((f - 5) / 17)
    if f >= 5: polyline(im, P, s)
    x, y = along(P, s) if f >= 5 else P[0]
    pointer(im, t, x, y, 'iron', 5 <= f < 23); return im
def d_erase(t, f, N=30):
    im = board(); P = [cell(0, 0), cell(2, 0), cell(2, 1)][::-1]; L = length(P); s = L * ease((f - 7) / 16) if f >= 7 else 0
    Q = [cell(0, 0), cell(2, 0), cell(2, 1)]; polyline(im, Q, L - s) if s < L else None
    x, y = along(P, s)
    if t:
        on = f >= 4; b = TOUCH_ON['erase'] if on else TOUCH['erase']; im.alpha_composite(b, (10, H - 62))
        if f < 6: pointer(im, t, 36, H - 40, 'erase', f in (3, 4)); return im
    pointer(im, t, x, y, 'erase', 7 <= f < 24, 'r'); return im
def d_place(t, f, confirm, N=34):
    im = board(1); belt(im); a = (72, BY); b = cell(1, 0)
    if f < 5: part(im, RES, *a); pointer(im, t, a[0], a[1] - 6 if not t else a[1], 'point' if f < 3 else 'grab', f >= 3); return im
    if f < 15:
        x, y = go(a, b, (f - 5) / 9); spot(im, *b, on=f > 9); part(im, RES, x, y - (22 if t else 0)); pointer(im, t, x, y, 'grab', True); return im
    if confirm:
        if f < 24:
            spot(im, *b); part(im, RES, *b, alpha=0.35 if (f // 2) % 2 else 1); d = f >= 22
            pointer(im, t, b[0] + (0 if d else 30 * (1 - ease((f - 17) / 4))), b[1] + (0 if d else 14), 'grab', d); return im
    part(im, RES, *b)
    k = f - (24 if confirm else 15)
    if k < 4:
        for i in range(8):
            a_ = i * math.pi / 4; put(im, b[0] + math.cos(a_) * (30 + k * 5), b[1] + math.sin(a_) * (18 + k * 3), HOT)
    pointer(im, t, b[0] + min(40, k * 6), b[1] + min(30, k * 5), 'point', False); return im
def d_switch(t, f, N=30):
    im = board(1); on = 6 <= f < 20; y = 48
    im.alpha_composite(Image.new('RGBA', (W, 96), (15, 14, 14, 255)), (0, 96))
    wire(im, 0, y, 52, y, on); wire(im, 138, y, W - 1, y, on)
    part(im, SWC if on else SWO, 96, y); part(im, B1 if on else B0, 208, y)
    if on:
        for yy in range(0, 96):
            for x in range(140, 276):
                d = math.hypot(x - 208, yy - 26)
                if 24 < d < 60 and dith(x, yy, (1 - d / 60) * 0.45):
                    p = im.getpixel((x, yy)); put(im, x, yy, mix(p, YEL, 0.35))
    d = f in (5, 6, 19, 20); pointer(im, t, 96, y + 6, 'point', d); return im
def d_discard(t, f, N=28):
    im = board(1); belt(im)
    im.paste(Image.new('RGBA', (90, 96), (15, 14, 14, 255)), (0, 100)); im.alpha_composite(BIN, (8, 104))
    a = (190, BY); b = (46, 138)
    if f < 5: part(im, RES, *a); pointer(im, t, a[0], a[1], 'point' if f < 3 else 'grab', f >= 3); return im
    if f < 16:
        q = (f - 5) / 10; x, y = go(a, b, q); y -= math.sin(math.pi * min(1, q)) * 44; part(im, RES, x, y); pointer(im, t, x, y, 'grab', True); return im
    if f < 22:
        k = 1 - (f - 16) / 6; r = RES.rotate(f * 35, expand=True); r = r.resize((max(1, int(r.width * k * .7)), max(1, int(r.height * k * .7))), 0); im.alpha_composite(r, (int(b[0] - r.width / 2), int(b[1] - r.height / 2)))
    pointer(im, t, b[0] + 8, b[1] + 6, 'point', False); return im
def d_hurry(t, f, N=30):
    im = board(0); belt(im)
    dy = 0 if f < 8 else [14, 32, 32, 22, 12, 4][min(5, f - 8)] if f < 14 else 0
    if f >= 10:
        x = 214 - max(0, f - 14) * 12
        if x > 52: part(im, RES, x, BY)
        else: part(im, RES, 52, BY)
    fx, fy = 118, 84
    im.alpha_composite(DIE, (fx + 55, fy + 31 + dy)); im.alpha_composite(FRAME, (fx, fy))
    im.alpha_composite(PLAMP[5 if 7 <= f < 16 and f % 4 < 2 else 1 if f < 7 else 0], (fx + 148, fy - 2))
    if f >= 10 and f < 14:
        for i in range(10): put(im, 214 + (i - 5) * (5 + (f - 10) * 3), 164 - (i * 7) % 14 - (f - 10) * 2, HOT if i % 2 else YEL)
    pointer(im, t, 200, fy + 26, 'point', f in (6, 7), mouse=False)
    if not t:
        q = Image.new('RGBA', (W, H)); corner(q, ML if f in (6, 7) else MOUSE); im.alpha_composite(q.crop((W - 40, H - 50, W, H)), (4, 6))
    return im
def d_rotate(t, f, N=30):
    im = board(1); belt(im); v = 7 <= f < 20; b = cell(1, 0); p = VRES if v else RES
    for x in (60, 170): part(im, p, x, BY - (14 if v else 0), v=v) if not v else im.alpha_composite(VRES.crop((0, 20, 96, 76)), (x - 48, BY - 30))
    spot(im, *b); part(im, p, *b, alpha=0.5 if (f // 2) % 2 else 1, v=v); d = f in (6, 7, 19, 20)
    if t:
        im.alpha_composite(TOUCH_ON['rotate'] if d else TOUCH['rotate'], (W - 62, 20)); pointer(im, t, W - 36, 46 + (0 if d else 6), 'point', d)
    else: pointer(im, t, b[0] + 6, b[1] + 6, 'grab', False, mouse=False); corner(im, key(d))
    return im
def d_move(t, f, N=36):
    im = board(); a, b = cell(0, 0), cell(2, 1)
    if f < 12:
        part(im, RES, *a); pointer(im, t, *a, 'point' if f < 4 else 'grab', f >= 4)
        if f >= 4:                                              # holding: a ring closes around the pointer
            n = int(360 * (f - 4) / 7)
            for q in range(0, n, 5):
                for r in (20, 21): put(im, a[0] + math.cos(math.radians(q - 90)) * r, a[1] + math.sin(math.radians(q - 90)) * r, YEL)
        return im
    if f < 25:
        x, y = go(a, b, (f - 12) / 11); part(im, RES, *a, alpha=0.3); spot(im, *b, on=f > 17); part(im, RES, x, y - (22 if t else 0)); pointer(im, t, x, y, 'grab', True); return im
    part(im, RES, *b); pointer(im, t, b[0] + 14 if not t else b[0], b[1] + 14, 'point', False); return im
def d_rheo(t, f, N=36):
    im = board(1); im.alpha_composite(Image.new('RGBA', (W, 96), (15, 14, 14, 255)), (0, 96)); y = 58
    k = 0.5 + 0.45 * math.sin(2 * math.pi * f / N)
    wire(im, 0, y, 50, y, True); wire(im, 140, y, W - 1, y, True); part(im, RHEO, 96, y); im.alpha_composite(KNOB, (int(48 + 25 + 44 * k - 8), y - 14 - 8))
    part(im, B0, 208, y); part(im, B1, 208, y, alpha=max(0.05, 1 - k * 1.05))
    x0, x1, yb = 60, 190, 146                                   # the slider that opens on the belt
    for x in range(x0, x1): put(im, x, yb, (92, 88, 84)); put(im, x, yb + 1, (30, 28, 27)); put(im, x, yb + 2, (120, 114, 106))
    for i in range(11): line(im, x0 + i * 13, yb - 6, x0 + i * 13, yb - 3, (150, 146, 140))
    kx = x0 + (x1 - x0) * k
    for yy in range(yb - 9, yb + 13):
        for xx in range(int(kx) - 5, int(kx) + 6): put(im, xx, yy, (17, 16, 15) if abs(xx - kx) > 4 or yy in (yb - 9, yb + 12) else YEL if abs(xx - kx) < 1.5 else (128, 122, 114))
    pointer(im, t, kx, yb + 4, 'grab' if not t else 'point', True); return im
def d_cap(t, f, N=30):
    im = board(1); im.alpha_composite(Image.new('RGBA', (W, 96), (15, 14, 14, 255)), (0, 96)); y = 60; b = 144
    wire(im, 0, y, 98, y); wire(im, 190, y, W - 1, y); part(im, CAP, b, y)
    g = min(10, f) if f < 13 else max(0, 10 - (f - 13) * 4) if f < 17 else 0
    q = GAUGE[int(g)]; im.alpha_composite(q, (b - 30, y - 32 - q.height // 2))
    pointer(im, t, b, y + 4, 'point', f in (13, 14)); return im

for touch in (False, True):
    s = 'touch' if touch else 'pc'
    save('how_wire_' + s, [d_wire(touch, f) for f in range(30)]); save('how_erase_' + s, [d_erase(touch, f) for f in range(30)])
    save('how_place_' + s, [d_place(touch, f, False) for f in range(24)]); save('how_confirm_' + s, [d_place(touch, f, True) for f in range(34)])
    for n, fn, k in (('switch', d_switch, 30), ('discard', d_discard, 28), ('hurry', d_hurry, 30), ('rotate', d_rotate, 30), ('move', d_move, 36), ('rheo', d_rheo, 36), ('cap', d_cap, 30)):
        save(f'how_{n}_{s}', [fn(touch, f) for f in range(k)])
