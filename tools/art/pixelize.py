import sys,os
from PIL import Image
# usage: pixelize.py <in> <out> <grid long side> <upscale> [colours, default 48] [accent: keep saturated yellow/red dots unquantized]
src,dst,g,k=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
nc=int(sys.argv[5]) if len(sys.argv)>5 else 48
im=Image.open(src).convert('RGBA')
if im.getextrema()[3][0]<255:  # has transparency: crop to content
    bb=im.getchannel('A').point(lambda a:255 if a>40 else 0).getbbox(); im=im.crop(bb)
w,h=im.size; s=g/max(w,h); sw,sh=max(1,round(w*s)),max(1,round(h*s))
sm=im.resize((sw*4,sh*4),Image.BOX).resize((sw,sh),Image.NEAREST)
a=sm.getchannel('A').point(lambda v:255 if v>110 else 0)
rgb=Image.new('RGB',sm.size,(0,0,0)); rgb.paste(sm.convert('RGB'),mask=a)
q=rgb.quantize(colors=nc,method=Image.MEDIANCUT,dither=Image.NONE).convert('RGB')
out=q.convert('RGBA'); out.putalpha(a)
if len(sys.argv)>6 and sys.argv[6]=='accent':
    import colorsys
    for y in range(sh):
        for x in range(sw):
            r,g_,b,al=sm.getpixel((x,y))
            h,s_,v=colorsys.rgb_to_hsv(r/255,g_/255,b/255)
            if al>110 and s_>0.45 and v>0.35 and (h<0.17 or h>0.95): out.putpixel((x,y),(r,g_,b,255))
out.resize((sw*k,sh*k),Image.NEAREST).save(dst)
print(os.path.basename(dst),(sw,sh))
