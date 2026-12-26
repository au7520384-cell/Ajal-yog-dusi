import sys, glob, os
import numpy as np, onnxruntime as ort
from PIL import Image
which,k,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); so=ort.SessionOptions(); so.intra_op_num_threads=1
s=ort.InferenceSession(f'../models/isnet-{which}.onnx',so,providers=['CPUExecutionProvider']); os.makedirs('m2_'+which,exist_ok=True); inp=s.get_inputs()[0].name
mean,std=(np.array([.485,.456,.406],np.float32),1.) if which=='anime' else (np.array([.5,.5,.5],np.float32),1.)
for f in sorted(glob.glob('sq/*.png'))[k::n]:
    im=np.asarray(Image.open(f).convert('RGB').resize((1024,1024),3),np.float32)/255
    if which=='anime': im=im**.75   # the dark ones a little brighter
    x=((im-mean)/std).transpose(2,0,1)[None].astype(np.float32); o=s.run(None,{inp:x})[0][0,0]
    print(os.path.basename(f),round(float(o.max()),2),end=' '); o=(o-o.min())/max(o.max()-o.min(),1e-6); Image.fromarray((o*255).astype(np.uint8)).resize((512,512),2).save(f'm2_{which}/'+os.path.basename(f))
