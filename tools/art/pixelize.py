import sys,os
from PIL import Image
# usage: pixelize.py <in> <out> <grid long side> <upscale>
src,dst,g,k=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
im=Image.open(src).convert('RGBA')
if im.getextrema()[3][0]<255:  # has transparency: crop to content
    bb=im.getchannel('A').point(lambda a:255 if a>40 else 0).getbbox(); im=im.crop(bb)
w,h=im.size; s=g/max(w,h); sw,sh=max(1,round(w*s)),max(1,round(h*s))
sm=im.resize((sw*4,sh*4),Image.BOX).resize((sw,sh),Image.NEAREST)
a=sm.getchannel('A').point(lambda v:255 if v>110 else 0)
rgb=Image.new('RGB',sm.size,(0,0,0)); rgb.paste(sm.convert('RGB'),mask=a)
q=rgb.quantize(colors=48,method=Image.MEDIANCUT,dither=Image.NONE).convert('RGB')
out=q.convert('RGBA'); out.putalpha(a)
out.resize((sw*k,sh*k),Image.NEAREST).save(dst)
print(os.path.basename(dst),(sw,sh))
