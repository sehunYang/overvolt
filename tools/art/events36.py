# The city of the title menu without power (mock for the chapter boss "light the city", 2026-12-26). From c/bg_menu.png:
#   city_dark.png   every window, trace, beacon and warm reflection out; the city is only a cold outline under the haze
#   city_zone.png   which of the six districts a dot belongs to (see below)
# The code shows the lit picture where a district has power and the dark one elsewhere. Saved x1. Deterministic: no random.
import math
from PIL import Image
from fxlib import *

M = small('c/bg_menu.png').convert('RGB'); W, H = M.size; p = M.load()
def hsv(c): return colorsys.rgb_to_hsv(*(v / 255 for v in c))
dark = Image.new('RGB', (W, H)); q = dark.load()
for y in range(H):
    for x in range(W):
        c = p[x, y]; h, s, v = hsv(c); l = lum(c)
        light = (h < 0.18 or h > 0.93) and s > 0.36 and v > 0.34      # window, wire, beacon, or its warm reflection
        if y < 62 and light and not (s > 0.55 and v > 0.5): light = False   # the warm haze of the sky is not a lamp
        if light: l = min(l * 0.34, 46)
        k = 0.46 if y < 46 else 0.40                                  # the sky keeps a little more
        q[x, y] = (int(l * k + 5), int(l * k + 5), int(l * k * 1.02 + 6))
# districts, in the order they come back: near left, middle left, near right, middle right, skyline, the great chip
SEED = [[(60, 222), (20, 180), (130, 240)], [(40, 100), (110, 120), (30, 60)], [(420, 215), (380, 250), (465, 190)],
        [(430, 100), (380, 80), (470, 130)], [(240, 30), (120, 34), (360, 34), (20, 34), (460, 34)], [(250, 235), (200, 200), (300, 195), (240, 130)]]
# red: nearest district * 40, green: the next one * 40, blue: how much of the next one (0..127), so light fades across the
# empty middle instead of stopping at a line
zone = Image.new('RGB', (W, H)); z = zone.load()
for y in range(H):
    for x in range(W):
        d = sorted((min(math.hypot(x - a, (y - b) * (3.2 if i == 4 else 1.25)) for a, b in SEED[i]), i) for i in range(6))
        z[x, y] = (d[0][1] * 40, d[1][1] * 40, int(127 * math.exp(-(d[1][0] - d[0][0]) / 26)))
dark.save(OUT + 'anim/city_dark.png'); zone.save(OUT + 'anim/city_zone.png'); print('city', (W, H))
