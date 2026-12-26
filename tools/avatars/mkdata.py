# everything the drawing needs, one line per avatar (numbers: thousandths of the square)
import json
from ann import *; from grid3 import lm; from mt import ns
import math
R=lambda *a:[round(x*1000) if not isinstance(x,(list,tuple)) else R(*x) for x in a]
out={}
for n in ns:
    p=lm(n); o={}
    if p and n not in FACE:
        xs=[q[0] for q in p]; ys=[q[1] for q in p]; o['f']=R((min(xs)+max(xs))/2,(p[10][1]+p[152][1])/2,(max(xs)-min(xs))/2*1.05,(p[152][1]-p[10][1])/2*1.05,p[152][1])
    else: o['f']=R(*[v/10 for v in FACE[n]])
    if n in EY: o['e']=[R(x/10,y/10,w*math.cos(math.radians(t))/10,w*math.sin(math.radians(t))/10,u/10,d/10,h/10) for x,y,w,t,u,d,h in EY[n]]
    elif p and n not in NOBL and n not in FACE:
        E=[]
        for k,(a,b,tp,bt,br) in enumerate(((33,133,159,145,(105,52,65)),(362,263,386,374,(295,282,334)))):
            if n in ONE and ONE[n]!=k: continue
            A,B=p[a],p[b]; cx,cy=(A[0]+B[0])/2,(A[1]+B[1])/2; ax,ay=(B[0]-A[0])/2,(B[1]-A[1])/2; L=math.hypot(ax,ay); nx,ny=-ay/L,ax/L
            h=lambda i:(p[i][0]-cx)*nx+(p[i][1]-cy)*ny
            up,dn=-h(tp),h(bt); brow=-sum(h(i) for i in br)/3; lid=max(.012,min(.04,(brow-up)*.62)); E.append(R(cx,cy,ax*1.06,ay*1.06,up*1.08,dn*1.08,lid))
        o['e']=E
    for k,D in (('b',BALL),('g',GL),('l',LN),('s',SP)):
        if D.get(n): v=D[n]; o[k]=R(*[x/10 for x in v]) if k=='b' else [R(*[x/10 for x in q]) if k!='s' else R(q[0]/10,q[1]/10,q[2]) for q in v]
    if n in JAW: o['j']=R(*[x/10 for x in JAW[n]])
    if n in MOVE: o['mv']=MOVE[n]
    b=BG[n]; o['w']=[b[0],b[1],b[2],b[3]]; out[n]=o
json.dump(out,open('avl.json','w'),separators=(',',':')); print(len(out),len(json.dumps(out,separators=(',',':'))))
for n in ('3-2','3-8','4-18','3-21'): print(n,json.dumps(out[n]))
