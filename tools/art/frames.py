import math,colorsys
from PIL import Image
import os
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
OUT=os.environ.get('ART_OUT',os.path.join(ROOT,'.art-work'))+'/'
os.makedirs(OUT+'anim',exist_ok=True)
PX=os.path.join(ROOT,'assets','px')+'/'
def small(f):
    im=Image.open(PX+f).convert('RGBA'); return im.resize((im.width//4,im.height//4),Image.NEAREST)
def sheet(frames,name,k=4):
    w,h=frames[0].size; s=Image.new('RGBA',(w*len(frames),h))
    for i,f in enumerate(frames): s.paste(f,(i*w,0))
    s.resize((s.width*k,s.height*k),Image.NEAREST).save(OUT+'anim/'+name+'.png'); return (w,h,len(frames))
info={}
# ---------- meter: amplitude per level
base=small('meter_nn_1_96.png'); px,py=48,37
hub={(x,y):base.getpixel((x,y)) for x in range(px-3,px+4) for y in range(py-3,py+4)}
dark=(38,36,34,255); hi=(92,88,82,255); tip=(170,40,30,255)
wave=[0,0.55,1,0.7,0.1,-0.6,-1,-0.5]
for lv,(centre,amp) in enumerate([(40,3),(46,7),(58,12)],1):
    fr=[]
    for wv in wave:
        a=centre+amp*wv; im=base.copy(); r=math.radians(a)
        for t in range(0,19*4):
            d=t/4; x=round(px+math.sin(r)*d); y=round(py-math.cos(r)*d)
            im.putpixel((x,y), tip if d>15 else dark)
            if d<13: im.putpixel((x-1,y),hi)
        for (x,y),c in hub.items():
            if (x-px)**2+(y-py)**2<=5: im.putpixel((x,y),c)
        fr.append(im)
    info[f'meter_l{lv}']=sheet(fr,f'meter_l{lv}')
# ---------- bulb: flicker amplitude + halo at L3
bulb=small('bulb_1_96.png'); W,H=bulb.size
def isy(c):
    r,g,b,al=c
    if al==0: return False
    hh,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255); return 0.08<hh<0.2 and s>0.35 and v>0.4
glass=[(x,y) for y in range(H) for x in range(W) if isy(bulb.getpixel((x,y)))]
bt=next(y for y in range(H) if sum(1 for x in range(W) if bulb.getpixel((x,y))[3])>40)
glassU=[(x,y) for x,y in glass if y<bt]
gx=sum(p[0] for p in glass)/len(glass); gy=sum(p[1] for p in glass)/len(glass)
gr=max(math.hypot(x-gx,y-gy) for x,y in glass)
def bright(c,p): return (min(255,int(c[0]*p)),min(255,int(c[1]*p)),min(255,int(c[2]*p)),255)
for lv,fl in enumerate([[1,1.03,0.98,1.04,1,0.97],[1,1.08,0.94,1.12,1.02,0.9],[1.05,1.2,0.85,1.25,1.1,0.8]],1):
    fr=[]
    for i,p in enumerate(fl):
        im=Image.new('RGBA',(W,H),(0,0,0,0))
        if lv>=2:  # dithered halo hugging the glass outline
            R=2 if lv==2 else 3+(i%2)
            for y in range(H):
                for x in range(W):
                    if bulb.getpixel((x,y))[3]: continue
                    d=min((abs(x-gx_)+abs(y-gy_) for gx_,gy_ in glassU if abs(x-gx_)<=R and abs(y-gy_)<=R),default=99)
                    if d<=R and (x+y+i)%2==0: im.putpixel((x,y),(242,193,78,170 if lv==2 else 210))
        b=bulb.copy()
        for x,y in glass: b.putpixel((x,y),bright(b.getpixel((x,y)),p))
        im.alpha_composite(b); fr.append(im)
    info[f'bulb_l{lv}']=sheet(fr,f'bulb_l{lv}')
# ---------- resistor: billowing smoke puffs
import sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import coil_wave
res=small('res_cool_1_96.png'); w,h=res.size
a=res.getchannel('A'); top=next(y for y in range(h) if sum(1 for x in range(w) if a.getpixel((x,y)))>30)
body=res.crop((0,top,w,h)).copy()
PAD=56; RW,RH=w,h-top+PAD
def isglow(c):
    r,g,b,al=c
    if al==0: return False
    hh,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255); return (hh<0.12 or hh>0.95) and s>0.45 and v>0.35
glow=[(x,y) for y in range(body.height) for x in range(body.width) if isglow(body.getpixel((x,y)))]
cx=w//2
L=[(206,203,198,255),(172,169,164,255),(140,137,133,255),(108,105,102,255)]
BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]
def smoke_keep(age):
    u=max(0.0,age-0.3)/0.7
    return 1-2*u if u<0.3 else 0.4*(1-(u-0.3)/0.7)
def puff(im,x0,y0,r,age,f):
    subs=[(0,0,0.72),(-0.62,0.3,0.55),(0.62,0.25,0.55),(0.05,-0.55,0.58),(-0.3,-0.25,0.5)]
    m=set()
    R=int(math.ceil(r*1.4))
    for dy in range(-R,R+1):
        for dx in range(-R,R+1):
            for sx,sy,sr in subs:
                if math.hypot(dx-sx*r,dy-sy*r)<=sr*r+0.3: m.add((dx,dy)); break
    for dx,dy in m:
        if BAYER[(y0+dy)%4][(x0+dx)%4] >= smoke_keep(age)*16: continue   # common smoke fade (same as events.py)
        if (dx-1,dy-1) not in m: c=L[0]
        elif (dx+1,dy+1) not in m: c=L[3]
        elif (dx-2,dy-2) not in m: c=L[1]
        elif (dx+2,dy+2) not in m or (dx+dy)>r*0.4: c=L[2]
        else: c=L[1]
        X,Y=x0+dx,y0+dy
        if 0<=X<RW and 0<=Y<RH: im.putpixel((X,Y),c)
N=12
for lv,(count,pulse,maxr,rise) in enumerate([(3,0.10,6.0,26),(4,0.20,8.0,32),(6,0.32,10.0,40)],1):
    HOT=coil_wave.gap_frames('hot',N,lv-1)
    fr=[]
    for f in range(N):
        im=Image.new('RGBA',(RW,RH),(0,0,0,0))
        b=HOT[f].crop((0,top,w,h))
        im.paste(b,(0,PAD),b)
        ps=[]
        for i in range(count):
            age=((f/N)+i/count)%1.0
            off=((i*37)%13)-6
            x=cx+off+round(3*math.sin(age*3.0+i))+round(age*6)
            y=PAD+2-round(age**1.2*rise)
            r=2.5+(maxr-2.5)*math.sqrt(age)
            ps.append((age,x,y,r))
        for age,x,y,r in sorted(ps,reverse=True): puff(im,x,y,r,age,f)
        if lv>=2 and f%(4 if lv==2 else 2)==0:
            for sx,sy in [(cx+10,PAD-2-(f%3)),(cx-11,PAD-1-(f%4))][:lv-1]:
                im.putpixel((sx,sy),(255,200,80,255)); im.putpixel((sx,sy-1),(255,140,40,255))
        fr.append(im)
    info[f'res_l{lv}']=sheet(fr,f'res_l{lv}')
info['res_lead_y']=PAD+(13.5-top)
info['bulb_lead_y']=203.5/4; info['meter_lead_y']=141.5/4
print(info)
