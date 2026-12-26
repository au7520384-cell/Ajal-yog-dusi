# (note) step 3; its input ax/ is the first sheet (commit 2ff3fe5: outline and sway only), its output is what lies in ax/ now
# the new sheets of masks: background | outline, sway / depth, the ball without its figure; + where the figure 8 lies
import json,numpy as np
from PIL import Image
from scipy import ndimage as nd
A='art/avatars_dec26/'; D=json.load(open(A+'data.json')); O=json.load(open(A+'order.json')); P=json.load(open('prep2.json')); LB={}; strip=Image.new('RGB',(12*130,3*130)); k=0; tot=0
for n in O:
    ax=np.asarray(Image.open(A+'ax/%s.webp'%n).convert('RGB')).copy(); e=np.load('dep/%s_n.npy'%n); a0=ax[:128,256:384,0]>150; sg=0.
    while True:
        f_=nd.gaussian_filter(e,sg) if sg else e; gy,gx=np.gradient(f_); G=np.percentile(np.hypot(gx,gy)[a0]*128,99.7)
        if G<=2.9 or sg>14: break
        sg+=.5
    e=(f_-f_[a0].min())/max(.75,f_[a0].max()-f_[a0].min()); y_,x_=np.mgrid[0:128,0:128]/128.+1/256; F_=[v/1000 for v in D[n]['f']]; w0=ax[:128,384:,0]/255.; w0=w0*np.clip((np.hypot((x_-F_[0])/F_[2],(y_-F_[1])/F_[3])-1.)/.6,0,1); ax[:128,384:]=(np.clip(nd.gaussian_filter(w0,3.2)*1.15,0,1)*255).astype(np.uint8)[...,None]; ax[:128,384:,1]=ax[:128,384:,2]=(np.clip(e,0,1)*255).astype(np.uint8); ax[128:256,256:]=0
    b=D[n].get('b'); lb=P[n].get('lb') if n not in('4-16','4-11') else None
    if b:
        im=np.asarray(Image.open(A+'hd/%s.webp'%n).convert('RGB')).astype(np.float32); cx,cy,r=[v*.512 for v in b[:3]]; g=(np.arange(128)+.5)/128*2-1; X,Y=np.meshgrid(cx+g*r,cy+g*r); X=np.where((X>510)|(X<2),2*cx-X,X); Y=np.where((Y>510)|(Y<2),2*cy-Y,Y)
        t=np.stack([nd.map_coordinates(im[...,c],[Y-.5,X-.5],order=1,mode='mirror') for c in range(3)],2)
        if lb:
            lx,ly,lr=[v*.512 for v in lb]; m=np.hypot(X-lx,Y-ly)<lr*1.17; rr=np.hypot(X-cx,Y-cy)/r; bad=(m&(rr<.97))|((t.min(2)>95)&(rr<.8)); q=t.copy(); w=(~bad&(rr<.93)).astype(np.float32)
            for s in (24,12,7,4): g0=nd.gaussian_filter(w,s); f=np.stack([nd.gaussian_filter(np.minimum(t[...,c],60)*w,s) for c in range(3)],2)/np.maximum(g0,1e-4)[...,None]; h=np.clip(g0*8,0,1)[...,None] if s!=24 else 1.; q=np.where(bad[...,None],q*(1-h)+f*h,q)
            soft=nd.gaussian_filter(bad.astype(np.float32),1.5)[...,None]; t=np.where(bad[...,None],q,t*(1-soft)+q*soft); LB[n]=[round((lb[0]-b[0])/b[2],3),round((lb[1]-b[1])/b[2],3),round(lb[2]/b[2],3)]
        ax[128:256,384:]=np.clip(t,0,255).astype(np.uint8); strip.paste(Image.fromarray(ax[128:256,384:]),(k%12*130,k//12*130)); k+=1
    Image.fromarray(ax).save('ax2/%s.webp'%n,quality=76,method=6); import os; tot+=os.path.getsize('ax2/%s.webp'%n)
json.dump(LB,open('lb.json','w')); strip.save('balls.jpg',quality=90); print(LB,k,tot)
