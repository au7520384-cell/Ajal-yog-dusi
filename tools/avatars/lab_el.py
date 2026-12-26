# (note) step 4, for the rolling balls
# where the white disc with the 8 lies on each ball: centre and radius (thousandths of the ball's radius, as directions on the sphere)
import json,math,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
A='art/avatars_dec26/'; D=json.load(open(A+'data.json')); P=json.load(open('lb.json')); out={}; S=170; sh=Image.new('RGB',(12*S,3*S))
CUT={'3-5':139,'3-7':136,'3-19':135,'3-20':122,'3-22':134,'3-25':131,'5-13':124,'5-15':129}
for i,n in enumerate(P):
    b=[v/1000*512 for v in D[n]['b'][:3]]; g=P[n]; im=np.asarray(Image.open(A+'hd/%s.webp'%n).convert('RGB')).astype(float)/255; Y,X=np.mgrid[0:512,0:512]+.5
    ox,oy,orr=b[0]+g[0]*b[2],b[1]+g[1]*b[2],g[2]*b[2]; w=(im.min(2)>.74)&(np.hypot(X-ox,Y-oy)<orr*1.12); w=nd.binary_opening(w,iterations=3); w=nd.binary_closing(np.pad(w,30),iterations=14)[30:-30,30:-30]; w=nd.binary_fill_holes(w); w=nd.binary_opening(w,iterations=8); L,k=nd.label(w); j=int(np.argmax(nd.sum(w,L,range(1,k+1))))+1; ys,xs=np.where(L==j); x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
    if n in CUT: cx=ox+(CUT[n]/250*2.3-1.15)*orr; r=(y1-y0)/2; c=1 if x1>505 else 2
    else: cx=(x0+x1)/2; r=(x1-x0+y1-y0)/4; c=0
    cy=(y0+y1)/2; rho=r/b[2]; ca=math.sqrt(1-rho*rho); out[n]=[round((cx-b[0])/b[2]/ca*1000),round((cy-b[1])/b[2]/ca*1000),round(rho*1000),c]
    z=r*1.2; q=Image.open(A+'hd/%s.webp'%n).convert('RGB').crop([cx-z,cy-z,cx+z,cy+z]).resize((S,S)); d=ImageDraw.Draw(q); d.line([S/2,0,S/2,S],fill=(255,0,0)); e=S/2/1.2; d.ellipse([S/2-e,S/2-e,S/2+e,S/2+e],outline=(0,255,0)); d.text((3,3),n,fill=(255,0,255)); sh.paste(q,(i%12*S,i//12*S))
json.dump(out,open('lb2.json','w')); sh.save('lbs2.jpg',quality=88); print(out)
