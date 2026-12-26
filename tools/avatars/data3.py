# (note) step 5: writes data.json; its input data.json is the first one (commit 2ff3fe5), lm() comes from grid3.py (face points of MediaPipe)
# every avatar's own antics (k), its way of waiting (mv), its moving parts (p), mouth (m), jaw (j: x, y, half width, how high the mouth is, how far it opens), the ball's figure (lb)
import json,math
A='art/avatars_dec26/'; D=json.load(open(A+'data.json')); O=json.load(open(A+'order.json')); LB=json.load(open('lb2.json'))
import sys; sys.argv=['x']; from grid3 import lm
C=lambda x1,y1,x2,y2,r=35,s=22,k=1:['c',x1,y1,x2,y2,r,s,k]
X={
'3-1':('dark','power lean spin bolt',[]),
'3-2':('royal','hair royal cue wink',[C(996,518,702,996,36,28)]),
'3-3':('dark','lean power cue spin',[C(990,560,790,1000,38,26)]),
'3-4':('dark','power spin lean wind',[C(1000,470,930,680,25)]),
'3-5':('dark','chat lean power spin',[]),
'3-6':('royal','royal spin cue nod',[C(990,325,745,985,40,28),['k',352,795,405,965,46,0]]),
'3-7':('calm','shine hand nod spin',[['h',20,680,330,470,90,80,12,-32,60,0,0]]),
'3-8':('calm','cue lean wind spin',[C(1000,460,870,730,40)]),
'3-9':('calm','power hair cue spin',[C(1000,360,880,780,40)]),
'3-10':('dark','bolt power cue lean',[C(1000,360,905,690,40)]),
'3-11':('royal','royal hair spin wink',[C(1000,420,950,620,30)]),
'3-12':('calm','wind bolt cue spin',[C(1000,510,935,680,30)]),
'3-13':('royal','royal look cue wink',[C(1000,380,865,650,40)]),
'3-14':('calm','hair wink wind cue',[C(980,340,855,650,40)]),
'3-15':('royal','wind royal spin hair',[]),
'3-16':('calm','nod cue look spin',[C(1000,450,925,620,30)]),
'5-22':('calm','hair wink kiss look',[C(1000,440,910,1000,50)]),
'3-18':('royal','royal wind spin look',[]),
'3-19':('dark','power cue nod spin',[C(1000,450,925,650,30)]),
'3-20':('royal','royal nod spin look',[]),
'3-21':('big','roar look lean spin',[]),
'3-22':('big','lean wind roar spin',[]),
'3-23':('big','lean roar look spin',[]),
'3-24':('dark','wind lean cue look',[C(1000,420,915,640,35)]),
'3-25':('calm','wind cue look hair',[C(1000,520,935,680,30)]),
'4-6':('dark','cue nod lean look',[C(822,110,724,690,36,30)]),
'5-21':('sea','laugh dive spin shine',[['h',0,960,1000,960,55,70,35,0,0,0,.9]]),
'4-15':('joy','laugh lean hand hair',[['h',980,960,720,850,110,80,-10,-22,110,0,1.6]]),
'4-3':('dark','cue lean hair power',[C(1000,350,888,580,36,26)]),
'5-20':('dark','nod lean cue look',[C(1000,660,935,790,35)]),
'5-5':('calm','hand hat shine cue',[['h',0,980,170,680,105,80,22,-30,0,190,1.5],C(1000,500,905,710,35)]),
'4-19':('calm','hand shine nod look',[['h',120,860,130,760,80,80,0,-16,0,130,1.1],['h',900,860,860,780,70,70,0,-16,0,130,1.1]]),
'4-16':('fly','flip shine spin look',[C(1000,470,910,680,35)]),
'5-4':('joy','laugh shine nod beat',[['h',215,190,150,110,70,60,0,0,240,0,2.2],['h',770,140,830,80,80,60,0,0,-240,0,2.2]]),
'5-12':('royal','magic wind lean bolt',[['h',500,560,450,930,130,90,26,0,-70,0,.7]]),
'5-13':('joy','shine laugh spin beat',[['h',230,210,180,90,65,60,0,0,220,0,2.4],['h',790,230,850,110,65,60,0,0,-220,0,2.4]]),
'4-2':('calm','wink hair cue look',[C(1000,430,900,1000,42,26),['h',265,420,265,540,28,30,0,0,300,0,1.1]]),
'4-18':('nod','hand beat wink nod',[['h',990,640,830,430,100,70,0,-10,190,0,1.7]]),
'4-11':('calm','cue nod lean look',[C(110,625,585,825,32,20,-1),['h',30,560,130,640,70,60,0,0,0,0,0]]),
'5-19':('nod','chat beat spin power',[]),
'4-10':('calm','hat shine hair wink',[['h',970,440,870,240,90,70,-14,-26,80,0,0]]),
'5-2':('calm','shine cue nod hair',[C(1000,420,890,770,40)]),
'4-24':('dark','glitch bolt cue power',[C(955,320,700,1000,36,26)]),
'5-15':('nod','beat bolt wink spin',[]),
'4-17':('royal','nod cue royal lean',[C(938,130,822,735,36,28)]),
'5-24':('calm','laugh power spin lean',[]),
'4-5':('calm','hair wink cue wind',[C(1004,212,812,990,36,28),['h',285,430,285,520,28,30,0,0,300,0,1.1]]),
'4-8':('royal','royal shine cue nod',[C(1003,307,788,990,36,28)]),
'5-8':('royal','royal spin nod wink',[]),
'5-11':('dark','lean power spin wind',[]),
'4-4':('calm','wink hand nod look',[['h',790,700,660,480,75,70,-8,-16,90,0,.9]]),
'4-7':('nod','beat hand look nod',[['h',30,980,170,690,130,80,8,-16,150,0,2.1]]),
'4-23':('calm','hair wink wind look',[]),
'5-14':('calm','nod wink laugh look',[]),
'5-10':('calm','shine hat hair wind',[]),
'4-22':('dark','hat lean nod look',[['h',300,190,820,330,120,80,0,-34,55,0,0],['h',970,680,880,480,80,70,-6,-34,60,0,0]]),
'5-3':('calm','kiss wink hair look',[['b',970,420,968,421,75,60,-22,-20,0,420],['h',860,740,940,660,95,70,0,-30,-90,0,1.2]]),
'5-25':('joy','hand laugh wink nod',[['h',90,960,110,680,120,70,0,-42,60,0,1.8],['h',930,960,950,720,110,70,0,-42,-60,0,1.8,2.2]]),
'5-17':('joy','laugh shine spin beat',[['h',30,820,50,620,90,60,0,-30,90,0,1.6]]),
'5-9':('dark','glitch lean bolt look',[['h',30,760,50,620,70,60,14,-12,60,0,1.3]]),
}
J={'3-21':[530,520,200,170,46],'5-21':[400,440,290,160,42],'5-17':[520,560,250,120,40],'5-25':[470,500,160,60,24]}
out={}
for n in O:
    d=dict(D[n]); mv,k,p=X[n]; d['mv']=mv; d['k']=k.split(); 
    if p: d['p']=p
    if n in LB: d['lb']=LB[n]
    if n in J: d['j']=J[n]
    elif 'j' in d: d['j']=d['j'][:3]+[30,26]
    q=lm(n)
    if q and n not in J and n not in('4-19',) :
        a,b=q[61],q[291]; d['m']=[round((a[0]+b[0])*500),round((a[1]+b[1])*500),round(math.hypot(a[0]-b[0],a[1]-b[1])*500)]
    if n in ('5-19','5-12'): pass
    if n in ('5-21','4-16','5-4','5-17'): d['top']=.02
    if n in ('3-6',): d['bs']=1
    out[n]=d
# the lids of the eye that winks, measured again over the picture: [x, y, half width as a vector, up, down, skin]; the others get a small margin
LID={'5-15':(662,426,40,-6,17,21),'5-3':(3.4,7.3,40.5,-5,37,23.5),'5-22':(2.4,1,37,1.5,23,19.5),'5-14':(1.7,3.7,53,-19.3,27,14),'5-25':(-5.9,5.4,48.3,-.5,44,27)}
for n,d in out.items():
    if 'e' not in d or 'wink' not in d['k']: continue
    d['e']=[list(v) for v in d['e']]; e=d['e'][-1]
    if n in LID:
        x,y,ex,ey,u,b=LID[n]
        if n!='5-15': x+=e[0]; y+=e[1]
        e[:6]=[round(v) for v in (x,y,ex,ey,u,b)]
    else: e[4]+=2; e[5]+=2
e=out['4-15']['e']=[list(v) for v in out['4-15']['e']]; e[1][:6]=[e[1][0]+2,e[1][1]-12,29,-2,14,12]
e=out['5-25']['e']; e[0][:6]=[e[0][0]+2,e[0][1]+3,47,0,37,37]
def beyond(o):   # a cue that leaves the picture is held as stiff beyond its edge too
    x1,y1,x2,y2=o[1:5]
    import math
    L=math.hypot(x2-x1,y2-y1); ux,uy=(x2-x1)/L,(y2-y1)/L; e=lambda x,y: x>955 or y>935 or x<45 or y<45
    if e(x2,y2): o[3],o[4]=round(x2+ux*110),round(y2+uy*110)
    if e(x1,y1): o[1],o[2]=round(x1-ux*110),round(y1-uy*110)
for d_ in out.values():
    for o in d_.get('p',[]):
        if o[0]=='c': beyond(o)
json.dump(out,open('avl2.json','w'),separators=(',',':')); print(len(out),len(json.dumps(out,separators=(',',':'))),out['3-2'],out['3-5'])
