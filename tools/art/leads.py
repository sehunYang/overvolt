# Redraw a part's leads at the common 5-px profile (outline, highlight, mid, shadow, outline) taken from
# the resistor, bulb and meter. Usage: python3 leads.py <sprite in assets/px> <centre row> <left end x> <right start x>
# (art px, 1x). The sprite is stored at 4x and rewritten in place.
import os, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PROFILE = [(19, 18, 18), (185, 179, 173), (139, 139, 139), (66, 65, 66), (18, 17, 17)]
def fix(name, cy, lx, rx):
    p = os.path.join(ROOT, 'assets', 'px', name)
    big = Image.open(p).convert('RGBA'); im = big.resize((big.width // 4, big.height // 4), Image.NEAREST)
    for xs in (range(0, lx + 1), range(rx, im.width)):
        for x in xs:
            for y in range(cy - 3, cy + 4):                  # clear the old lead (up to 7 rows)
                if 0 <= y < im.height and im.getpixel((x, y))[3]: im.putpixel((x, y), (0, 0, 0, 0))
            for i, c in enumerate(PROFILE): im.putpixel((x, cy - 2 + i), c + (255,))
    im.resize(big.size, Image.NEAREST).save(p)
if __name__ == '__main__':
    fix(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]))
