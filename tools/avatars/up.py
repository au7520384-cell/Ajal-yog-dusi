import sys, os
sys.path.insert(0,'/home/user/Ajal-yog-dusi/tools/hd')
from esrgan import Upscaler
from PIL import Image
rows={3:[(7,228),(230,447),(451,669),(672,890),(893,1112)],4:[(7,235),(241,465),(472,687),(689,899),(905,1114)],5:[(3,212),(217,412),(415,614),(618,815),(820,1018)]}
cols={3:[(7,279),(286,558),(565,836),(843,1117),(1123,1391)],4:[(5,277),(284,556),(564,837),(845,1116),(1123,1393)],5:[(16,310),(326,613),(631,911),(929,1213),(1231,1518)]}
drop={(4,25),(4,21),(4,12),(5,16),(4,9),(4,20),(5,23),(3,17),(4,14),(5,18),(4,1),(4,13),(5,7)}
s=int(sys.argv[1]); up=Upscaler(); os.makedirs('big',exist_ok=True)
im=Image.open(f's{s}.png').convert('RGB')
for r,(y0,y1) in enumerate(rows[s]):
    for c,(x0,x1) in enumerate(cols[s]):
        n=r*5+c+1
        if (s,n) in drop: continue
        up.x4(im.crop((x0,y0,x1+1,y1+1))).save(f'big/{s}-{n}.png')
print(s,'done')
