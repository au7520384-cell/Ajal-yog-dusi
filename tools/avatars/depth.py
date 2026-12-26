# (note, run from the repo root) step 1 of the moving heads: how far away every point of a picture is, by the Depth Anything V2 (small) ONNX model given as the argument -> dep/<n>.npy
import sys,json,numpy as np,onnxruntime as ort
from PIL import Image
o=json.load(open('art/avatars_dec26/order.json')); so=ort.SessionOptions(); so.intra_op_num_threads=4
s=ort.InferenceSession(sys.argv[1],so,providers=['CPUExecutionProvider']); i=s.get_inputs()[0]; print(i.name,i.shape)
for n in o:
    im=Image.open('art/avatars_dec26/hd/%s.webp'%n).convert('RGB').resize((518,518),Image.BICUBIC); x=(np.asarray(im,np.float32)/255-[.485,.456,.406])/[.229,.224,.225]
    d=s.run(None,{i.name:x.transpose(2,0,1)[None].astype(np.float32)})[0].squeeze(); np.save('dep/%s.npy'%n,d.astype(np.float32))
print(d.shape,d.min(),d.max())
