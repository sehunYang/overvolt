# C-grade art: snap a Codex picture to the dot grid at the final size.
# logo: content box fitted into 208 dots, centred on a 256x256 transparent canvas, stored x4 = 1024x1024.
# menu: 16:9 crop (centred), 480x270 dots, stored x4 = 1920x1080 opaque.  Usage: python3 cfit.py logo|menu <in> <out>
import sys, os, subprocess, tempfile
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
kind, src, dst = sys.argv[1:4]
im = Image.open(src).convert('RGBA'); tmp = tempfile.mkdtemp()
if kind == 'logo':
    im.save(tmp + '/c.png')
    subprocess.run([sys.executable, H + '/pixelize.py', tmp + '/c.png', tmp + '/p.png', '208', '4', '64', 'accent'], check=True)
    p = Image.open(tmp + '/p.png'); c = Image.new('RGBA', (1024, 1024))
    c.alpha_composite(p, (((1024 - p.width) // 8) * 4, ((1024 - p.height) // 8) * 4)); c.save(dst)
else:
    w, h = im.size; ch = round(w * 9 / 16); im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    im.convert('RGB').save(tmp + '/c.png')
    subprocess.run([sys.executable, H + '/pixelize.py', tmp + '/c.png', dst, '480', '4', '96', 'accent'], check=True)
print(os.path.basename(dst), Image.open(dst).size)
