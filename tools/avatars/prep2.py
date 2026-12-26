# (note) step 2: the depth made smooth and scaled inside each outline -> dep/<n>_n.npy, prep2.json
# depth map + the ball's label for every avatar
import json,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
A='art/avatars_dec26/'; D=json.load(open(A+'data.json')); O=json.load(open(A+'order.json')); out={}
sheet=Image.new('RGB',(12*130,10*130))
for i,n in enumerate(O):
    ax=Image.open(A+'ax/%s.webp'%n).convert('RGB'); a=np.asarray(ax)[:128,256:384,0]/255.; d=np.load('dep/%s.npy'%n); d=np.asarray(Image.fromarray(d).resize((128,128),Image.LANCZOS)); y,x=np.mgrid[0:128,0:128]/128.+1/256
    f=[v/1000 for v in D[n]['f']]; b=D[n].get('b'); m=a>.6
    if b: m&=np.hypot(x-b[0]/1000,y-b[1]/1000)>b[2]/1000*1.06
    lo,hi=np.percentile(d[m],[4,96]); e=np.clip((d-lo)/(hi-lo),0,1.15); r=((x-f[0])/(f[2]*1.5))**2+((y-f[1])/(f[3]*1.5))**2; e=.62*e+.42*np.sqrt(np.clip(1-r,0,1))
    w=m.astype(float); s=6; g0=nd.gaussian_filter(w,s); far=nd.gaussian_filter(e*w,s)/np.maximum(g0,1e-3); g1=nd.gaussian_filter(w,16); far2=nd.gaussian_filter(e*w,16)/np.maximum(g1,1e-4); e=np.where(m,e,np.where(g0>.05,far,far2)); e=nd.gaussian_filter(e,2.6)
    gy,gx=np.gradient(e); g=np.percentile(np.hypot(gx,gy)[m]*128,99.5); fc=e[int(f[1]*128),int(f[0]*128)]; e=np.clip((e-e[m].min())/(e[m].max()-e[m].min()),0,1); np.save('dep/%s_n.npy'%n,e)
    o={'grad':round(float(g),1),'fc':round(float(e[int(f[1]*128),int(f[0]*128)]),2)}
    if b:   # the white disc with the 8
        im=np.asarray(Image.open(A+'hd/%s.webp'%n).convert('RGB')).astype(float)/255; Y,X=np.mgrid[0:512,0:512]/512.; q=np.hypot(X-b[0]/1000,Y-b[1]/1000)<b[2]/1000*.93; wh=(im.min(2)>.62)&(im.max(2)-im.min(2)<.25)&q; wh=nd.binary_closing(wh,iterations=9)&q; L,k=nd.label(wh); 
        if k:
            sz=nd.sum(wh,L,range(1,k+1)); j=int(np.argmax(sz))+1; ys,xs=np.where(L==j); w_=xs.max()-xs.min(); h_=ys.max()-ys.min(); R=max(w_,h_)/2/512; cx=(xs.min()+xs.max())/2/512; 
            if xs.max()>500: cx=xs.min()/512+h_/2/512
            if xs.min()<11: cx=xs.max()/512-h_/2/512
            o['lb']=[round(cx*1000),round((ys.min()+ys.max())/2/512*1000),round((h_/2/512)*1000)]
    out[n]=o
    ic=Image.open(A+'hd/%s.webp'%n).convert('RGB').resize((64,64)); 
    if 'lb' in o: l=o['lb']; ImageDraw.Draw(ic).ellipse([(l[0]-l[2])*.064,(l[1]-l[2])*.064,(l[0]+l[2])*.064,(l[1]+l[2])*.064],outline=(0,255,0))
    X0,Y0=i%12*130,i//12*130*2; sheet.paste(Image.fromarray((np.stack([e]*3,2)*255).astype(np.uint8)),(X0,Y0)); 
    big=Image.open(A+'hd/%s.webp'%n).convert('RGB').resize((128,128)); dr=ImageDraw.Draw(big)
    if 'lb' in o: l=o['lb']; dr.ellipse([(l[0]-l[2])*.128,(l[1]-l[2])*.128,(l[0]+l[2])*.128,(l[1]+l[2])*.128],outline=(0,255,0))
    sheet.paste(big,(X0,Y0+130))
json.dump(out,open('prep2.json','w')); sheet.save('prep2.jpg',quality=90); print(json.dumps(out)[:3500])
