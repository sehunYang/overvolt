# Analog panel meter for the right side of the game screen (style guide section 8). Deterministic: no random.
#   gauge_meter.png   Codex bezel + cream dial with the tick arc and red danger band, no needle, no numbers
#                     (prompts/c/lamp_common.txt + gauge.txt), 192 dots wide, saved x4. The code draws the needle,
#                     the scale numbers, the unit letter and the readout digits.
#   PIVOT, RADIUS, ANG0, ANG1 are printed: the arc fitted to the ticks, so the code can place the needle.
#   gauge_jitter (8)  needle resting at a value, trembling slightly (loop); _b at another value for the preview.
#   gauge_swing (14)  needle swings from 0 to a new value, overshoots and settles (once).
import os, sys, math, subprocess
from PIL import Image
from fxlib import *
H_ = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(ROOT, '.art-work', 'gen', 'out', 'gauge_b.png')
subprocess.run([sys.executable, H_ + '/pixelize.py', src, OUT + 'c_gauge.png', '192', '1', '64', 'accent'], check=True)
G = Image.open(OUT + 'c_gauge.png').convert('RGBA')
for y in range(G.height):                                         # neutral greys: drop the faint blue cast of the bezel
    for x in range(G.width):
        r, g, b, a = G.getpixel((x, y))
        if a and max(r, g, b) - min(r, g, b) < 14:
            v = (r * 3 + g * 6 + b) // 10; G.putpixel((x, y), (v + 1, v, max(0, v - 1), a))
G.resize((G.width * 4, G.height * 4), Image.NEAREST).save(PX + 'c/gauge_meter.png')
W, H = G.size
# dial face: flood the cream from the middle, fill each row between its ends (the ticks are holes), ticks = the rest
def cream(p): return p[3] and p[0] > 200 and p[1] > 185 and p[2] > 130 and p[0] - p[2] > 20
seen = {(W // 2, H // 3)}; st = [(W // 2, H // 3)]
while st:
    x, y = st.pop()
    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
        if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and cream(G.getpixel((nx, ny))): seen.add((nx, ny)); st.append((nx, ny))
DIAL = set()
for y in {y for _, y in seen}:
    xs = [x for x, yy in seen if yy == y]
    for x in range(min(xs), max(xs) + 1): DIAL.add((x, y))
ticks = [(x, y) for x, y in DIAL if not cream(G.getpixel((x, y)))]
L_ = min(ticks); R_ = max(ticks); T_ = min(ticks, key=lambda q: q[1])
mx = (L_[0] + R_[0]) / 2; ey = (L_[1] + R_[1]) / 2
PCY = ((mx - L_[0]) ** 2 + ey ** 2 - T_[1] ** 2) / (2 * (ey - T_[1]))   # circle centre on the mid line through the ends and the top
R = PCY - T_[1]
ANG0 = math.degrees(math.atan2(ey - PCY, L_[0] - mx)); ANG1 = math.degrees(math.atan2(ey - PCY, R_[0] - mx))
PIVOT = (mx, PCY)                                                 # below the dial, hidden behind the bezel like a real meter
xs = [x for x, _ in DIAL]; ys = [y for _, y in DIAL]
print('dial', (min(xs), min(ys), max(xs), max(ys)), 'ticks', L_, T_, R_, 'pivot', (mx, round(PCY, 1)), 'radius', round(R, 1), 'angles', round(ANG0, 1), round(ANG1, 1))
NEEDLE = (20, 18, 17); TIP = (190, 40, 28)
def needle(im, v):
    """v in 0..1 along the arc. Needle from the pivot towards the arc point, red tip, round cap on the pivot."""
    a = math.radians(ANG0 + (ANG1 - ANG0) * v)
    ex, ey = mx + R * 0.96 * math.cos(a), PCY + R * 0.96 * math.sin(a)
    px_, py_ = PIVOT; L = math.hypot(ex - px_, ey - py_)
    for i in range(int(L) + 1):
        t = i / L; x, y = px_ + (ex - px_) * t, py_ + (ey - py_) * t
        c = TIP if t > 0.86 else NEEDLE
        for q in ((x, y), (x + 1, y)) if t < 0.6 else ((x, y),):     # thicker toward the pivot; only on the dial face
            if (int(round(q[0])), int(round(q[1]))) in DIAL: put(im, q[0], q[1], c)
        sx, sy = int(round(x + 2)), int(round(y + 2))              # its shadow on the face
        if (sx, sy) in DIAL and cream(im.getpixel((sx, sy))): put(im, sx, sy, mix(im.getpixel((sx, sy)), (120, 100, 70), 0.35))
def gauge(v):
    im = G.copy(); needle(im, v); return im
def jitter(V): return [gauge(V + 0.006 * math.sin(2 * math.pi * f / 8) + 0.003 * math.sin(6 * math.pi * f / 8)) for f in range(8)]
save('gauge_jitter', jitter(0.47))
save('gauge_jitter_b', jitter(0.56))
SW = [0, .12, .32, .52, .62, .6, .53, .45, .44, .48, .49, .47, .465, .47]
save('gauge_swing', [gauge(v) for v in SW])
