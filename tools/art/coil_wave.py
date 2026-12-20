import colorsys,math
from PIL import Image
import os
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
OUT=os.environ.get('ART_OUT',os.path.join(ROOT,'.art-work'))+'/'
os.makedirs(OUT+'anim',exist_ok=True)
PX=os.path.join(ROOT,'assets','px')+'/'
cool=Image.open(PX+'res_cool_1_96.png').convert('RGBA'); cool=cool.resize((cool.width//4,cool.height//4),Image.NEAREST)
W,H=cool.size
SLOPE=0.08   # winding tilt: x shifts -0.08 px per row (measured)
LAM=12.0
cls={}
for y in range(1,22):
    for x in range(33,61):
        r,g,b,a=cool.getpixel((x,y))
        if not a: continue
        hh,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
        cls[(x,y)]=0 if v<0.3 else (1 if (v<0.5 and s<0.2) else 2)
cls={k:v for k,v in cls.items() if v!=2 or (cls.get((k[0]-1,k[1]),2)!=2 and cls.get((k[0]+1,k[1]),2)!=2) or (cls.get((k[0]-1,k[1]),2)!=2 and cls.get((k[0]+2,k[1]),2)!=2)}
PAL={'on':{0:[(58,56,54),(86,78,60),(142,116,60)],1:[(118,114,106),(170,150,100),(228,200,122)],2:None},
     'hot':{0:[(112,26,18),(170,42,26),(222,80,36)],1:[(206,70,38),(244,124,52),(255,194,104)],2:[(104,38,28),(132,46,30),(160,58,34)]}}
def frames(kind,N,cycles=1,amp=1.0):
    out=[]
    for f in range(N):
        im=cool.copy(); ph=LAM*cycles*f/N
        for (x,y),k in cls.items():
            pal=PAL[kind][k]
            if pal is None: continue
            u=x+SLOPE*y
            w=0.5+0.5*math.cos(2*math.pi*(u-ph)/LAM)
            w=0.5+(w-0.5)*amp
            i=0 if w<0.34 else 1 if w<0.72 else 2
            im.putpixel((x,y),pal[i]+(255,))
        out.append(im)
    return out
if __name__=='__main__':
    N=12; fr=frames('on',N)
    s=Image.new('RGBA',(W*N,H))
    for i,f in enumerate(fr): s.paste(f,(i*W,0))
    s.resize((s.width*4,H*4),Image.NEAREST).save(OUT+'anim/res_on.png')
    hot=frames('hot',N)
    c=Image.new('RGB',(W*4*4,H*4*4+24),(12,13,14))
    for j,(seq) in enumerate([fr,hot]):
        for i in range(4):
            t=seq[i*3].resize((W*4,H*4),Image.NEAREST); c.paste(t,(i*W*4,j*(H*8+12)),t)
    c.save(OUT+'wave_cmp.png'); print('ok')

# ---- C-style (gap light) frames: kind 'on' (yellow) or 'hot' (red), level 0..2
GAPPAL={'on':[(96,84,60),(150,124,66),(214,176,86),(246,224,150),(255,246,210)],
        'hot':[(96,22,16),(150,34,22),(210,62,34),(246,120,48),(255,196,110),(255,236,180)]}
WIREHOT=[None,[(70,40,36),(120,64,56)],[(110,34,26),(178,62,40)]]   # wire tint per level (dark,highlight)
def gap_frames(kind,N,lv=0):
    pal=GAPPAL[kind]; out=[]
    for f in range(N):
        p=0.5-0.5*math.cos(2*math.pi*f/N); im=cool.copy()
        for (x,y),k in cls.items():
            if k==2:
                u=x+SLOPE*y; flick=0.5+0.5*math.sin(u*1.7+f*0.9*(1+lv*0.4))
                base=1+lv if kind=='hot' else 1
                i=round(base+p*2+flick*0.8)
                im.putpixel((x,y),pal[min(i,len(pal)-1)]+(255,))
            elif kind=='hot' and WIREHOT[lv]:
                im.putpixel((x,y),WIREHOT[lv][k]+(255,))
        out.append(im)
    return out
