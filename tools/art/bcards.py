# B-grade art (concept cards, Wheatstone cut-in): snap a Codex picture to the dot grid at the final size.
# Cards: centre 4:3 crop, 256x192 dots, stored x4 = 1024x768 opaque. Cut-in: content box fitted into 480x150 dots,
# stored x4 = 1920x600 transparent. Usage: python3 bcards.py card <in> <out> | cutin <in> <out>
import sys, os, subprocess, tempfile
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
kind, src, dst = sys.argv[1:4]
im = Image.open(src).convert('RGBA'); tmp = tempfile.mkdtemp()
if kind == 'card':
    w, h = im.size
    if w / h > 4 / 3: cw = round(h * 4 / 3); im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else: ch = round(w * 3 / 4); im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    im.convert('RGB').save(tmp + '/c.png')
    subprocess.run([sys.executable, H + '/pixelize.py', tmp + '/c.png', dst, '256', '4', '96', 'accent'], check=True)
    out = Image.open(dst); assert out.size == (1024, 768), out.size
else:
    im.save(tmp + '/c.png')
    bb = im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox(); bw, bh = bb[2] - bb[0], bb[3] - bb[1]
    g = 480 if bw / bh >= 480 / 150 else round(150 * bw / bh)     # long side in dots so the box fits 480x150
    subprocess.run([sys.executable, H + '/pixelize.py', tmp + '/c.png', tmp + '/p.png', str(g), '4', '96', 'accent'], check=True)
    p = Image.open(tmp + '/p.png'); c = Image.new('RGBA', (1920, 600))
    c.alpha_composite(p, (((1920 - p.width) // 8) * 4, ((600 - p.height) // 8) * 4)); c.save(dst)
print(os.path.basename(dst), Image.open(dst).size)
