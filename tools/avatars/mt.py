import glob, os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from data import POLY
os.makedirs('mt',exist_ok=True); ns=sorted([os.path.basename(f)[:-4] for f in glob.glob('sq/*.png')],key=lambda n:(int(n[0]),int(n[2:])))
for n in (ns if __name__=="__main__" else []):
    a,g=[np.asarray(Image.open(f'm2_{w}/{n}.png'),float)/255 for w in ('anime','general')]
    m=np.maximum(a,g)
    if n in ('5-9','5-11','3-10','5-12','3-1','3-4','3-6','3-20','4-8','4-22','5-20','5-13','5-10'): m=np.maximum(g,a*.0)
    m=np.clip((m-.22)/.45,0,1)
    if n in POLY:
        p=Image.new('L',(512,512)); d=ImageDraw.Draw(p)
        for q in POLY[n]: d.polygon([(x*51.2,y*51.2) for x,y in q],fill=255)
        m=np.maximum(m,np.asarray(p.filter(ImageFilter.GaussianBlur(5)),float)/255)
    Image.fromarray((m*255).astype(np.uint8)).save(f'mt/{n}.png')
if __name__=='__main__':
    for part in range(3):
        L=ns[part*20:(part+1)*20]; S=300; out=Image.new('RGB',(7*(S+4),3*(S+4)),(30,30,30)); d=ImageDraw.Draw(out)
        for i,n in enumerate(L):
            im=np.asarray(Image.open(f'sq/{n}.png').resize((S,S)),float); m=np.asarray(Image.open(f'mt/{n}.png').resize((S,S)),float)[...,None]/255
            out.paste(Image.fromarray((im*(.12+.88*m)+np.array([255,0,200])*(1-m)*.75).astype(np.uint8)),(i%7*(S+4),i//7*(S+4))); d.text((i%7*(S+4)+4,i//7*(S+4)+3),n,fill=(255,255,0))
        out.save(f'mt{part}.png')
