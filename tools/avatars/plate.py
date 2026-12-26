# outline, plate (the background with the character painted out) and masks -> ga/<n>.webp (256), hd/<n>.webp (512), ax/<n>.webp (512 x 256)
import os, json, numpy as np, cv2, sys
from PIL import Image, ImageDraw, ImageFilter
from ann import *; from grid3 import lm; from mt import ns
for d in ('ga','hd','ax'): os.makedirs(d,exist_ok=True)
k=51.2
def poly(L,b=5):
    p=Image.new('L',(512,512)); d=ImageDraw.Draw(p)
    for q in L: d.polygon([(x*k,y*k) for x,y in q],fill=255)
    return np.asarray(p.filter(ImageFilter.GaussianBlur(b)),np.float32)/255
yy,xx=np.mgrid[0:512,0:512].astype(np.float32); xx=(xx+.5)/k; yy=(yy+.5)/k
def fix8(im):   # the 8 on one ball of the owner's sheet is drawn wrong: the label of the ninja's ball instead
    s=Image.open('sq/3-24.png').convert('RGB'); r=1.02*k; c=(8.375*k,8.36*k); lab=s.crop((int(c[0]-r),int(c[1]-r),int(c[0]+r),int(c[1]+r)))
    R=int(1.0*k*2); lab=lab.resize((R,R),3); m=Image.new('L',(R*2,R*2)); ImageDraw.Draw(m).ellipse((R*.12,R*.12,R*1.88,R*1.88),fill=255); m=m.resize((R,R)).filter(ImageFilter.GaussianBlur(2)); im.paste(lab,(int(9.3*k-R/2),int(8.3*k-R/2)),m); return im
def make(n):
    im=Image.open(f'sq/{n}.png').convert('RGB')
    if n=='3-25': im=fix8(im)
    im.save(f'hd/{n}.webp',quality=88,method=6); im.resize((256,256),3).save(f'ga/{n}.webp',quality=80,method=6)
    m=np.asarray(Image.open(f'mt/{n}.png'),np.float32)/255
    if n in PADD: m=np.maximum(m,poly(PADD[n]))
    if n in SUB: m=m*(1-poly(SUB[n]))
    if n in BALL: x,y,r=BALL[n]; m=np.maximum(m,np.clip((r+.06-np.hypot(xx-x,yy-y))/.12,0,1))
    A=np.asarray(im); hole=(m>.12).astype(np.uint8); hole=cv2.morphologyEx(hole,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); hole=cv2.dilate(hole,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(19,19)))
    a2=cv2.resize(A,(256,256),interpolation=cv2.INTER_AREA); h2=cv2.resize(hole,(256,256),interpolation=cv2.INTER_NEAREST)
    # far inside the character: a smooth fill from the edge (push-pull); a 4 px rim of it by inpainting looks the same, so only this is used
    f=a2.astype(np.float32)*(1-h2[...,None]); w=(1-h2).astype(np.float32); lv=[(f,w)]
    while lv[-1][0].shape[0]>2: F,W=lv[-1]; s=F.shape[0]//2; lv.append((cv2.resize(F,(s,s),interpolation=cv2.INTER_AREA),cv2.resize(W,(s,s),interpolation=cv2.INTER_AREA)))
    out=lv[-1][0]/np.maximum(lv[-1][1][...,None],1e-4)
    for F,W in lv[-2::-1]: up=cv2.resize(out,(F.shape[1],F.shape[0]),interpolation=cv2.INTER_CUBIC); W=W[...,None]; W1=np.clip(W*1.0,0,1); out=F+up*(1-W1)
    pl=np.clip(out,0,255); far=cv2.GaussianBlur(h2.astype(np.float32),(0,0),1.2)[...,None]; pl=(a2*(1-far)+pl*far)
    # masks, 128 px each: outline | swaying parts
    ms=np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2.2)).resize((128,128),Image.BOX),np.float32)
    sw=np.zeros((512,512),np.float32)
    for x,y,rx,ry,s in SW.get(n,[]): d=np.sqrt(((xx-x)/rx)**2+((yy-y)/ry)**2); sw=np.maximum(sw,s*np.clip((1.25-d)/.8,0,1))
    p=lm(n)
    if p and sw.max()>0:   # never the face itself
        ov=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
        fa=Image.new('L',(512,512)); ImageDraw.Draw(fa).polygon([(p[j][0]*512,p[j][1]*512) for j in ov],fill=255); fa=np.asarray(fa.filter(ImageFilter.GaussianBlur(9)),np.float32)/255
        low=np.clip((yy/10-(p[152][1]-.06))/.05,0,1) if n in ('4-17','5-12','3-6','4-6','5-25') else 0   # (a beard sways)
        sw*=1-fa*(1-low)
    if n in BALL: x,y,r=BALL[n]; sw*=np.clip((np.hypot(xx-x,yy-y)-r)/.4,0,1)
    sw=np.asarray(Image.fromarray((np.clip(sw,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)).resize((128,128),Image.BOX),np.float32)
    o=np.zeros((256,512,3),np.float32); o[:,:256]=pl; o[:128,256:384]=ms[...,None]; o[:128,384:]=sw[...,None]
    Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save(f'ax/{n}.webp',quality=72,method=6)
if __name__=='__main__':
    from multiprocessing import Pool
    with Pool(4) as P: P.map(make,ns)
    for d in ('ga','hd','ax'): print(d,sum(os.path.getsize(f'{d}/{n}.webp') for n in ns)//1024,'KB')
    for part in range(2):
        L=ns[part*30:(part+1)*30]; out=Image.new('RGB',(5*404,6*204))
        for i,n in enumerate(L): t=Image.open(f'ax/{n}.webp').resize((400,200)); ImageDraw.Draw(t).text((4,3),n,fill=(255,255,0)); out.paste(t,(i%5*404,i//5*204))
        out.save(f'ax{part}.png')
