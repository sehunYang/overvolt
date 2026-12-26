# Caution stripes for the WARNING bands of the chapter boss: hazard (48x24 dots, saved x1). Deterministic: no random.
from PIL import Image
from fxlib import *
def noise(x, y, f): return ((x * 73 + y * 151 + f * 97) ^ (x * y * 31 + f * 57)) % 97 / 96

hz = Image.new('RGB', (48, 24))
for y in range(24):
    for x in range(48):
        s = (x + y) % 24 < 12; k = noise(x, y, 3)
        c = (206, 150, 40) if s else (24, 22, 21)
        if s and y < 3: c = (242, 196, 84)
        if s and y > 19: c = (150, 102, 30)
        if s and (k > 0.93 or noise(x // 3, y // 2, 9) > 0.93): c = (74, 58, 38)
        if not s and k > 0.95: c = (48, 44, 40)
        if y in (0, 23): c = (12, 11, 11)
        hz.putpixel((x, y), c)
hz.save(OUT + 'anim/hazard.png')
