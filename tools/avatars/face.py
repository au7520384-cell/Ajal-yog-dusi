import sys, glob, json, os
sys.path.insert(0,'../pylib')
import numpy as np, mediapipe as mp
from PIL import Image
V=mp.tasks.vision; B=mp.tasks.BaseOptions
fl=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=B(model_asset_path='../models/face_landmarker.task'),running_mode=V.RunningMode.IMAGE,num_faces=1,min_face_detection_confidence=.15,min_face_presence_confidence=.15))
sg=V.ImageSegmenter.create_from_options(V.ImageSegmenterOptions(base_options=B(model_asset_path='../models/selfie.tflite'),running_mode=V.RunningMode.IMAGE,output_confidence_masks=True,output_category_mask=False))
os.makedirs('seg',exist_ok=True); out={}
for f in sorted(glob.glob('big/*.png')):
    n=os.path.basename(f)[:-4]; im=np.array(Image.open(f).convert('RGB')); H,W=im.shape[:2]
    best=None
    for pad in (0,W//4):
        a=np.pad(im,((pad,pad),(pad,pad),(0,0)),mode='edge') if pad else im
        r=fl.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(a)))
        if r.face_landmarks:
            h,w=a.shape[:2]; best=[[(p.x*w-pad)/W,(p.y*h-pad)/H] for p in r.face_landmarks[0]]; break
    out[n]=best
    m=sg.segment(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(im))).confidence_masks
    ms=[np.squeeze(x.numpy_view()) for x in m]   # 0 background 1 hair 2 body 3 face 4 clothes 5 others
    np.savez_compressed(f'seg/{n}.npz',*[(np.clip(x,0,1)*255).astype(np.uint8)[::2,::2] for x in ms])
json.dump(out,open('face.json','w')); print({k:bool(v) for k,v in out.items()}, sum(bool(v) for v in out.values()))
