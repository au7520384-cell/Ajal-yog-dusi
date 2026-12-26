import sys
from PIL import Image, ImageDraw
rows={3:[(7,228),(230,447),(451,669),(672,890),(893,1112)],4:[(7,235),(241,465),(472,687),(689,899),(905,1114)],5:[(3,212),(217,412),(415,614),(618,815),(820,1018)]}
cols={3:[(7,279),(286,558),(565,836),(843,1117),(1123,1391)],4:[(5,277),(284,556),(564,837),(845,1116),(1123,1393)],5:[(16,310),(326,613),(631,911),(929,1213),(1231,1518)]}
for s in (3,4,5):
    im=Image.open(f's{s}.png').convert('RGB'); 
    for half in (0,1):
        rr=rows[s][:3] if half==0 else rows[s][3:]
        W=5*420; out=Image.new('RGB',(W,len(rr)*350),(40,40,40)); d=ImageDraw.Draw(out)
        for r,(y0,y1) in enumerate(rr):
            for c,(x0,x1) in enumerate(cols[s]):
                t=im.crop((x0,y0,x1+1,y1+1)); k=410/t.width; t=t.resize((410,int(t.height*k)),3); out.paste(t,(c*420+5,r*350+5))
                n=(r+(3 if half else 0))*5+c+1; d.text((c*420+10,r*350+330),f"{s}-{n}  {x1-x0+1}x{y1-y0+1}",fill=(255,255,0))
        out.save(f'view{s}{half}.png')
