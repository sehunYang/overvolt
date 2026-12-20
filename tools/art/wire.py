import math
from PIL import Image
import os
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
OUT=os.environ.get('ART_OUT',os.path.join(ROOT,'.art-work'))+'/'
os.makedirs(OUT+'anim',exist_ok=True)
PX=os.path.join(ROOT,'assets','px')+'/'
TW,TH,N=160,27,24
ROWS=[(17,16,15),(174,171,169),(112,108,106),(70,70,71),(17,16,15)]
WY=11   # wire rows 11..15, centre 13
HEAD=(255,250,225); HOT=(246,227,166); YE=(242,193,78); AM=(176,130,48); EMB=(120,84,36)
def base():
    im=Image.new('RGBA',(TW,TH),(0,0,0,0))
    for i,c in enumerate(ROWS):
        for x in range(TW): im.putpixel((x,WY+i),c+(255,))
    for x in (17,61,103,139): im.putpixel((x,WY+2),(200,190,180,255))
    return im
def put(im,x,y,c):
    x=int(round(x))%TW; y=int(round(y))
    if 0<=y<TH: im.putpixel((x,y),c+(255,))
def line(im,x0,y0,x1,y1,c):
    n=max(1,int(max(abs(x1-x0),abs(y1-y0))))
    for i in range(n+1): put(im,x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,c)
def burst(im,x0,age,size,seed):
    y0=WY+1
    if age==0:   # flash at the break point
        for dx,dy in [(0,0),(1,0),(-1,0),(0,-1),(0,1)]: put(im,x0+dx,y0+dy,HEAD)
        for dx,dy in [(2,0),(-2,0),(0,-2),(1,-1),(-1,-1),(1,1),(-1,1)]: put(im,x0+dx,y0+dy,YE)
    elif age==1:
        for dx,dy in [(0,0),(1,0),(-1,0),(0,-1)]: put(im,x0+dx,y0+dy,HOT)
    # flying particles with gravity and short trails
    n=size
    if n<2: return
    for i in range(n):
        a=math.radians(-175+ (190/(n-1))*i + ((seed*37+i*53)%17-8))
        sp=1.9+((seed*13+i*29)%10)/10*1.6
        def pos(t): return x0+math.cos(a)*sp*t, y0+math.sin(a)*sp*t+0.32*t*t
        life=5+((seed+i*7)%4)
        if age<1 or age>life: continue
        xh,yh=pos(age); xt,yt=pos(max(0,age-2.2))
        c=HEAD if age<=2 else HOT if age<=life-2 else AM
        line(im,xt,yt,xh,yh,YE if age<=life-2 else EMB); put(im,xh,yh,c)
# bursts: (x, start frame, size)
LV={1:[(40,0,5)],2:[(30,0,6),(112,12,5)],3:[(20,0,7),(72,8,6),(130,16,7),(100,4,4)]}
for lv,bs in LV.items():
    frames=[]
    for f in range(N):
        im=base()
        for j,(x,st,sz) in enumerate(bs):
            age=(f-st)%N
            if age<10: burst(im,x,age,sz,j+lv)
            if lv>=2 and (f-st-3)%N==0: burst(im,x+1,0,0,0)  # stutter: second flash
        frames.append(im)
    h=Image.new('RGBA',(TW,TH*N)); v=Image.new('RGBA',(TH*N,TW))
    for i,fr in enumerate(frames):
        h.paste(fr,(0,i*TH)); v.paste(fr.rotate(90,expand=True),(i*TH,0))
    h.resize((TW*4,TH*N*4),Image.NEAREST).save(OUT+f'anim/wire_h_l{lv}.png'); v.resize((TH*N*4,TW*4),Image.NEAREST).save(OUT+f'anim/wire_v_l{lv}.png')
h=Image.open(OUT+'anim/wire_h_l3.png'); pv=Image.new('RGB',(TW*4,(TH*4+2)*10),(12,13,14))
for f in range(10):
    fr=h.crop((0,f*TH*4,TW*4,(f+1)*TH*4)); pv.paste(fr,(0,f*(TH*4+2)),fr)
pv.save(OUT+'wire_cmp.png'); print('ok')
