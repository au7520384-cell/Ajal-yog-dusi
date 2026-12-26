# the square of every avatar: inside the drawn frame, the face in the middle. big/ is 4x; numbers in tile px (1x)
import json, os, numpy as np
from PIL import Image
F=json.load(open('face.json')); os.makedirs('sq',exist_ok=True)
IN={3:(13,11,12,11),4:(12,10,12,11),5:(15,11,15,11)}   # left, top, right, bottom of the frame
CX={'3-1':.45,'3-3':.50,'3-4':.54,'3-5':.53,'3-10':.52,'3-19':.52,'3-21':.56,'3-22':.52,'3-23':.55,'4-16':.50,'4-24':.47,'5-1':.55,'5-4':.45,'5-6':.55,'5-9':.53,'5-11':.52,'5-13':.55,'5-19':.50,'5-21':.60,'5-24':.55}
S={}
for n in sorted(F):
    im=Image.open(f'big/{n}.png'); W,H=im.size; s=int(n[0]); l,t,r,b=[4*v for v in IN[s]]
    side=H-t-b; 
    if F[n]: xs=[p[0] for p in F[n]]; cx=(min(xs)+max(xs))/2*W
    else: cx=CX[n]*W
    x0=min(max(cx-side/2,l),W-r-side); S[n]=(x0/W,t/H,side/W,side/H); im.crop((round(x0),t,round(x0)+side,t+side)).resize((512,512),3).save(f'sq/{n}.png')
json.dump(S,open('sq.json','w'))
ns=sorted(F,key=lambda n:(int(n[0]),int(n[2:])))
from PIL import ImageDraw
for part in range(2):
    L=ns[part*31:(part+1)*31]; out=Image.new('RGB',(8*250,4*250),(30,30,30)); d=ImageDraw.Draw(out)
    for i,n in enumerate(L): out.paste(Image.open(f'sq/{n}.png').resize((246,246)),(i%8*250,i//8*250)); d.text((i%8*250+5,i//8*250+3),n,fill=(255,255,0))
    out.save(f'sq{part}.png')
