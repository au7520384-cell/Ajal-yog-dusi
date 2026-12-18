/* Continuous articulated strides, preserving character proportions and textured joints. */
(function(global){
 'use strict';
 const TAU=Math.PI*2,dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
 function canvas(w,h){const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;}
 function polygon(g,p){g.beginPath();p.forEach((v,i)=>i?g.lineTo(...v):g.moveTo(...v));g.closePath();}
 function create(image,id){
  const profile=global.IcyHeroAnatomy.heroes[id];if(!profile)throw new RangeError('Unknown hero '+id);
  const sw=profile.source.width,sh=profile.source.height,B=sh-24,W=sw+160,H=sh+110,feetY=sh-12+60;
  const source=canvas(sw,sh),sg=source.getContext('2d');
  if(profile.source.normalized0)sg.drawImage(image,12,12,image.naturalWidth-24,image.naturalHeight-24,12,12,sw-24,sh-24);else sg.drawImage(image,0,0,sw,sh);
  const joints=Object.fromEntries(Object.entries(profile.joints).map(([k,p])=>[k,[p[0]*sw,p[1]*sh]]));
  const masks=Object.fromEntries(Object.entries(profile.masks).filter(([k])=>k!=='accessories').map(([k,p])=>[k,p.map(v=>[v[0]*sw,v[1]*sh])]));
  const origin=[(joints.hipL[0]+joints.hipR[0])/2,(profile.soles.left[1]+profile.soles.right[1])/2*sh];
  const srcHip=[origin[0],(joints.hipL[1]+joints.hipR[1])/2];
  function part(mask,cut,remove){const c=canvas(sw,sh),g=c.getContext('2d');polygon(g,mask);g.clip();if(cut){polygon(g,cut);g.clip();}g.drawImage(source,0,0);if(remove){g.globalCompositeOperation='destination-out';polygon(g,remove);g.fill();}return c;}
  function half(a,b,at,positive,overlap=2){const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1,u=[dx/length,dy/length],v=[-u[1],u[0]],s=positive?1:-1,c=[at[0]-s*u[0]*overlap,at[1]-s*u[1]*overlap],n=1000;return [[c[0]+v[0]*n,c[1]+v[1]*n],[c[0]-v[0]*n,c[1]-v[1]*n],[c[0]-v[0]*n+s*u[0]*n,c[1]-v[1]*n+s*u[1]*n],[c[0]+v[0]*n+s*u[0]*n,c[1]+v[1]*n+s*u[1]*n]];}
  const core=part(masks.core),accessory=canvas(sw,sh),ag=accessory.getContext('2d');for(const poly of profile.masks.accessories||[]){const p=poly.map(v=>[v[0]*sw,v[1]*sh]);ag.save();polygon(ag,p);ag.clip();ag.drawImage(source,0,0);ag.restore();}ag.globalCompositeOperation='destination-out';for(const p of Object.values(masks)){polygon(ag,p);ag.fill();}
  const limbs={};
  for(const side of ['L','R']){
   const hip=joints['hip'+side],knee=joints['knee'+side],ankle=joints['ankle'+side],shoulder=joints['shoulder'+side],elbow=joints['elbow'+side],hand=joints['hand'+side];
   limbs[side]={hip,knee,ankle,shoulder,elbow,hand,
    thigh:part(masks['leg'+side],half(hip,knee,knee,false,3),masks['shoe'+side]),
    shin:part(masks['leg'+side],half(knee,ankle,knee,true,3),masks['shoe'+side]),
    shoe:part(masks['shoe'+side]),upper:part(masks['arm'+side],half(shoulder,elbow,elbow,false,3)),lower:part(masks['arm'+side],half(elbow,hand,elbow,true,3)),
    sole:profile.soles[side==='L'?'left':'right'].map((x,i)=>x*(i?sh:sw))};
  }
  function bone(g,texture,a,b,ta,tb,cross=.86){const length=dist(a,b);if(length<.1)return;g.save();g.translate(...ta);g.rotate(Math.atan2(tb[1]-ta[1],tb[0]-ta[0]));g.scale(dist(ta,tb)/length,cross);g.rotate(-Math.atan2(b[1]-a[1],b[0]-a[0]));g.translate(-a[0],-a[1]);g.drawImage(texture,0,0);g.restore();}
  function ik(a,b,l1,l2,forward=1){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(.01,Math.hypot(dx,dy)),reach=Math.min(d,l1+l2-.01),along=(l1*l1-l2*l2+reach*reach)/(2*reach),height=Math.sqrt(Math.max(0,l1*l1-along*along));return [a[0]+dx/d*along+dy/d*height*forward,a[1]+dy/d*along-dx/d*height*forward];}
  const eyeData=(global.IcyHeroEyes[id]||[]).map(eye=>{
   const e={...eye,box:[...eye.box]};
   if(profile.source.normalized0){
    const [x,y,rx,ry]=e.box,kx=(sw-24)/(image.naturalWidth-24),ky=(sh-24)/(image.naturalHeight-24);
    e.box=[12+(x-12)*kx,12+(y-12)*ky,rx*kx,ry*ky];
   }
   return e;
  });
  const output=canvas(W,H);
  function draw(index,pose,amount=1,life={breath:0,sway:0,blink:0},edgeStrength=1){
   const c=output,g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);g.translate(W/2,feetY);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   const s=B,step=index%4,cycle=pose==='walk'?index*TAU:0,edgeCycle=index*TAU,side=pose!=='idle'&&pose!=='vertical'&&pose!=='tuck',sx=pose==='walk'?1-.04*amount:pose==='edge'?.95:pose==='idle'?1+life.breath*.012:side?.72:1,sy=pose==='idle'?1+life.breath*.022:1,oldHipY=srcHip[1]-origin[1];
   let hip=[0,oldHipY],lean=0,bob=0;
   if(pose==='idle'){hip=[life.sway*.002*s,oldHipY-life.breath*.004*s];lean=life.sway*.008;}
   if(pose==='walk'){bob=-.009*s*(1-Math.cos(cycle*2))*amount;hip[1]+=bob;lean=(.035+Math.sin(cycle)*.012)*amount;}
   if(pose==='jump'){hip=[-.015*s,oldHipY];lean=.24;}
   if(pose==='apex'){hip=[-.025*s,oldHipY-.01*s];lean=.06;}
   if(pose==='fall'){hip=[-.045*s,oldHipY];lean=-.16;}
   if(pose==='tuck'){hip=[0,oldHipY+.035*s];lean=0;}
   if(pose==='edge'){const strength=.65+.35*edgeStrength;hip=[(-.028+Math.sin(edgeCycle)*.013)*s,oldHipY+(1-Math.cos(edgeCycle*2))*.006*s];lean=(.19+Math.sin(edgeCycle)*.095+Math.sin(edgeCycle*2)*.025)*strength;}
   if(pose==='land'){hip=[0,oldHipY+.035*s];lean=.12;}
   function map(p,collapse=false,near=true){const x=collapse?(near?.018:-.014)*s:(p[0]-srcHip[0])*sx,y=(p[1]-srcHip[1])*sy;return [hip[0]+x*Math.cos(lean)-y*Math.sin(lean),hip[1]+x*Math.sin(lean)+y*Math.cos(lean)];}
   function body(texture){g.save();g.translate(...hip);g.rotate(lean);g.scale(sx,sy);g.translate(-srcHip[0],-srcHip[1]);if(texture===core&&profile.traits.occludedLegs&&pose==='walk'){const cut=Math.min(srcHip[1]+.05*B,sh*.72),hem=1-(.04+.15*Math.pow(Math.sin(cycle),2))*amount;g.drawImage(texture,0,0,sw,cut,0,0,sw,cut);g.drawImage(texture,0,cut,sw,sh-cut,0,cut,sw,(sh-cut)*hem);}else g.drawImage(texture,0,0);if(texture===core)global.IcyHeroLife.paintBlink(g,source,eyeData,life.blink);g.restore();}
   const targets={};
   for(const key of ['L','R']){
    const near=key==='R',d=limbs[key],h=map(d.hip,pose==='walk'||pose==='edge'?false:side,near),shoulder=map(d.shoulder,pose==='walk'||pose==='edge'?false:side,near),ankleHeight=origin[1]-d.ankle[1];
    let ankle=[pose==='idle'?(d.ankle[0]-origin[0]):side?(near?2:-2):(d.ankle[0]-origin[0]),-ankleHeight],knee,elbow,hand;
    const q=(step+(near?0:2))%4,angle=cycle+(near?0:Math.PI);
    const mix=(a,b)=>[a[0]+(b[0]-a[0])*amount,a[1]+(b[1]-a[1])*amount];
    if(pose==='walk'){
     // Every displayed frame has its own planted/swing foot position.
     const rest=[d.ankle[0]-origin[0],-ankleHeight],lift=Math.max(0,-Math.sin(angle));
     ankle=mix(rest,[((near?.035:-.035)+Math.cos(angle)*.105)*s,-ankleHeight-lift*.085*s]);
    }else if(pose==='vertical'){ankle=[(near?.025:-.025)*s,-ankleHeight-.018*s];}
    else if(pose==='jump'){ankle=[-.105*s+(near?.012:-.012)*s,-ankleHeight-.07*s];}
    else if(pose==='apex'){ankle=[.11*s+(near?.012:-.012)*s,-ankleHeight-.095*s];}
    else if(pose==='fall'){ankle=[.105*s+(near?.015:-.015)*s,-ankleHeight-.04*s];}
    else if(pose==='tuck'){ankle=[(near?.10:-.07)*s,-ankleHeight-.135*s];}
    else if(pose==='edge'){ankle=[(near?.018+.024*Math.sin(edgeCycle+.5):-.048)*s,-ankleHeight-(near?(.018+.014*Math.sin(edgeCycle+.5))*s:0)];}
    knee=pose==='idle'?map(d.knee):ik(h,ankle,dist(d.hip,d.knee),dist(d.knee,d.ankle),1);
    const upper=dist(d.shoulder,d.elbow),lower=dist(d.elbow,d.hand);
    if(pose==='idle'){
     const restElbow=map(d.elbow),restHand=map(d.hand),a=(near?1:-1)*(.025*life.breath+.025*life.sway);
     function around(p,pivot,angle){const x=p[0]-pivot[0],y=p[1]-pivot[1];return [pivot[0]+x*Math.cos(angle)-y*Math.sin(angle),pivot[1]+x*Math.sin(angle)+y*Math.cos(angle)];}
     elbow=around(restElbow,shoulder,a);hand=around(restHand,shoulder,a);
    }
    else if(pose==='walk'){
     const swing=-Math.cos(angle)*.56+.06,forearm=swing+.85;
     const e=[shoulder[0]+Math.sin(swing)*upper,shoulder[1]+Math.cos(swing)*upper];
     const f=[e[0]+Math.sin(forearm)*lower,e[1]+Math.cos(forearm)*lower];
     elbow=mix(map(d.elbow),e);hand=mix(map(d.hand),f);
    }else if(pose==='edge'){
     const armAngle=(near?1.30:-1.30)+Math.sin(edgeCycle+(near?0:Math.PI))*.70;
     const wristAngle=armAngle+(near?.45:-.45)+Math.sin(edgeCycle+Math.PI/2)*.65;
     elbow=[shoulder[0]+Math.sin(armAngle)*upper,shoulder[1]+Math.cos(armAngle)*upper];
     hand=[elbow[0]+Math.sin(wristAngle)*lower,elbow[1]+Math.cos(wristAngle)*lower];
    }else if(pose==='vertical'||pose==='jump'){
     elbow=[shoulder[0]+(near?1:-1)*upper*.60,shoulder[1]-upper*.75];hand=[elbow[0]+(near?1:-1)*lower*.16,elbow[1]-lower*.96];
    }else if(pose==='tuck'){
     elbow=[shoulder[0]+(near?1:-1)*upper*.9,shoulder[1]+upper*.3];hand=[elbow[0]+(near?1:-1)*lower*.7,elbow[1]-lower*.6];
    }else{
     elbow=[shoulder[0]-upper*.75,shoulder[1]+upper*.55];hand=[elbow[0]+lower*.9,elbow[1]-lower*.42];
    }
    const held=profile.traits[near?'heldRight':'heldLeft'];
    if((pose==='idle'||pose==='edge')&&held&&held!=='sheathed sword'){
     // A staff, bow or held effect moves with the torso; keep its gripping hand attached.
     elbow=map(d.elbow,false,near);hand=map(d.hand,false,near);
    }
    targets[key]={h,ankle,knee,shoulder,elbow,hand};
   }
   function leg(key){const d=limbs[key],t=targets[key];
    // Robes conceal thighs; matching boots still lift independently below the hem.
    if(!profile.traits.occludedLegs){bone(g,d.thigh,d.hip,d.knee,t.h,t.knee,pose==='walk'||pose==='idle'||pose==='edge'?1:.83);bone(g,d.shin,d.knee,d.ankle,t.knee,t.ankle,pose==='walk'||pose==='idle'||pose==='edge'?1:.85);}
    g.save();g.translate(...t.ankle);if(pose==='edge'&&key==='R')g.rotate(Math.sin(edgeCycle+.5)*.16);g.scale(side&&key==='L'?-.96:.96,1);g.translate(-d.ankle[0],-d.ankle[1]);g.drawImage(d.shoe,0,0);g.restore();
   }
   function arm(key){const d=limbs[key],t=targets[key];bone(g,d.upper,d.shoulder,d.elbow,t.shoulder,t.elbow,pose==='walk'||pose==='idle'||pose==='edge'?1:.83);bone(g,d.lower,d.elbow,d.hand,t.elbow,t.hand,pose==='walk'||pose==='idle'||pose==='edge'?1:.85);}
   body(accessory);leg('L');arm('L');leg('R');body(core);if(profile.traits.occludedLegs)leg('R');arm('R');
   return c;
  }
  let disposed=false;
  const counts={idle:1,walk:48,vertical:1,jump:1,apex:1,fall:1,tuck:1,edge:2,land:1};
  return Object.freeze({id,width:W,height:H,feetY,bodyHeight:B,frames:48,get ready(){return !disposed;},failed:false,
   frame(phase=0,pose='walk',amount=1,time=phase*3,edgeStrength=1){if(!counts[pose])pose='idle';const n=((Number(phase)||0)%1+1)%1,index=pose==='walk'||pose==='edge'||pose==='idle'?n:0;return draw(index,pose,Math.max(0,Math.min(1,amount)),global.IcyHeroLife.sample(time,id),edgeStrength);},
   dispose(){disposed=true;source.width=source.height=output.width=output.height=1;}
  });
 }
 global.IcyHeroCast=Object.freeze({create,profileCount:40});
})(window);
