/* Cached texture rig for the blue-cap hero. This changes drawing only. */
(function (global) {
  'use strict';
  const SOURCE_W=251,SOURCE_H=487,PAD_X=80,PAD_Y=50,WIDTH=411,HEIGHT=560,FRAMES=24;
  const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
  function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  function polygon(context,points){context.beginPath();context.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)context.lineTo(points[i][0],points[i][1]);context.closePath();}
  function create(image) {
    if(!image||!image.complete||!image.naturalWidth)throw new Error('Hero rig requires a decoded image.');
    const source=canvas(SOURCE_W,SOURCE_H),sg=source.getContext('2d');sg.drawImage(image,0,0,SOURCE_W,SOURCE_H);
    function part(points){
      const minX=Math.max(0,Math.floor(Math.min(...points.map(p=>p[0])))-2),minY=Math.max(0,Math.floor(Math.min(...points.map(p=>p[1])))-2);
      const maxX=Math.min(SOURCE_W,Math.ceil(Math.max(...points.map(p=>p[0])))+2),maxY=Math.min(SOURCE_H,Math.ceil(Math.max(...points.map(p=>p[1])))+2);
      const c=canvas(maxX-minX,maxY-minY),g=c.getContext('2d');g.translate(-minX,-minY);polygon(g,points);g.clip();g.drawImage(source,0,0);return {image:c,x:minX,y:minY};
    }
    function disc(center,r){
      const x=Math.floor(center[0]-r),y=Math.floor(center[1]-r),c=canvas(Math.ceil(r*2),Math.ceil(r*2)),g=c.getContext('2d');g.translate(-x,-y);g.beginPath();g.arc(center[0],center[1],r,0,Math.PI*2);g.clip();g.drawImage(source,0,0);return {image:c,x,y};
    }
    const torsoCanvas=canvas(SOURCE_W,SOURCE_H),tg=torsoCanvas.getContext('2d');
    tg.beginPath();tg.rect(0,0,SOURCE_W,202);tg.moveTo(61,203);
    for(const p of [[84,190],[112,197],[150,193],[171,205],[178,229],[169,253],[169,282],[180,322],[170,345],[127,354],[87,344],[62,336],[65,304],[67,274],[71,242],[62,222]])tg.lineTo(...p);
    tg.closePath();tg.clip();tg.drawImage(source,0,0);
    const torso={image:torsoCanvas,x:0,y:0};
    // Keep the jacket hem and pelvis continuous when the thighs rotate.
    const pelvis=part([[65,311],[169,311],[175,340],[164,354],[129,348],[118,341],[102,355],[64,349],[59,333]]);
    const limbs={
      left:{hip:[88,325],knee:[73,388],ankle:[66,435],
        thigh:part([[75,325],[112,324],[124,340],[117,362],[108,384],[102,402],[49,403],[48,390],[53,366],[65,346]]),
        shin:part([[53,374],[106,379],[101,405],[94,424],[84,440],[42,438],[41,421],[45,401]]),
        kneePatch:disc([73,388],25),shoe:part([[44,427],[77,430],[84,441],[88,451],[91,465],[88,475],[29,475],[26,465],[31,452],[38,441]])},
      right:{hip:[150,325],knee:[164,388],ankle:[176,435],
        thigh:part([[125,317],[164,317],[173,342],[179,370],[182,401],[133,404],[129,381],[129,354]]),
        shin:part([[133,375],[181,374],[185,404],[184,428],[177,441],[141,441],[134,425],[132,404]]),
        kneePatch:disc([164,388],25),shoe:part([[141,427],[178,428],[190,435],[208,442],[224,451],[228,464],[222,475],[142,475],[131,467],[132,448]])}
    };
    const arms={
      left:{shoulder:[61,218],elbow:[43,270],
        upper:part([[53,203],[68,210],[79,225],[70,248],[62,273],[57,285],[24,285],[17,275],[20,255],[29,236],[39,220]]),
        lower:part([[23,261],[63,264],[61,284],[57,305],[54,314],[59,324],[60,337],[55,349],[46,355],[33,354],[22,346],[16,336],[18,318],[15,300],[16,280]]),joint:disc([43,270],16)},
      right:{shoulder:[178,218],elbow:[198,273],
        upper:part([[166,203],[178,208],[188,228],[198,249],[208,270],[212,290],[179,299],[173,280],[168,257],[165,233]]),
        lower:part([[178,266],[209,267],[216,291],[216,311],[219,324],[216,341],[207,351],[195,350],[186,340],[185,328],[190,317],[184,308],[179,293]]),joint:disc([198,273],12)}
    };
    function paint(g,p){g.drawImage(p.image,p.x,p.y);}
    function bone(g,p,a,b,ta,tb){
      const sourceAngle=Math.atan2(b[1]-a[1],b[0]-a[0]),targetAngle=Math.atan2(tb[1]-ta[1],tb[0]-ta[0]),stretch=hypot(ta,tb)/hypot(a,b);
      g.save();g.translate(...ta);g.rotate(targetAngle);g.scale(stretch,1);g.rotate(-sourceAngle);g.translate(-a[0],-a[1]);paint(g,p);g.restore();
    }
    function knee(hip,ankle,l1,l2){
      const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],distance=Math.max(.001,Math.hypot(dx,dy));
      // Only a small longitudinal stretch is allowed at the furthest toe contact.
      const stretch=Math.max(1,distance/(l1+l2-.2));l1*=stretch;l2*=stretch;
      const along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
      return [hip[0]+dx*along/distance+dy*height/distance,hip[1]+dy*along/distance-dx*height/distance];
    }
    function leg(g,definition,phase,bodyY,near){
      const targetHip=add(definition.hip,[0,bodyY]),swing=Math.max(0,-Math.sin(phase));
      const restX=near?145:112,ankle=[restX+Math.cos(phase)*39,435-swing*30];
      const targetKnee=knee(targetHip,ankle,hypot(definition.hip,definition.knee),hypot(definition.knee,definition.ankle));
      // The shoe stays horizontal during contact. It only rolls while the leg is airborne.
      g.save();g.translate(...ankle);g.rotate(swing*.12);g.translate(-definition.ankle[0],-definition.ankle[1]);paint(g,definition.shoe);g.restore();
      bone(g,definition.shin,definition.knee,definition.ankle,targetKnee,ankle);
      g.save();g.translate(...targetKnee);g.rotate(Math.atan2(ankle[1]-targetKnee[1],ankle[0]-targetKnee[0])-Math.atan2(definition.ankle[1]-definition.knee[1],definition.ankle[0]-definition.knee[0]));g.translate(-definition.knee[0],-definition.knee[1]);paint(g,definition.kneePatch);g.restore();
      // A soft cloth shear pins the trouser waist in place. A rigid top-edge
      // rotation exposes a triangular hole below the jacket in wide strides.
      const span=definition.knee[1]-definition.hip[1],sx=(targetKnee[0]-definition.knee[0])/span,sy=(targetKnee[1]-targetHip[1])/span;
      g.save();g.transform(1,0,sx,sy,-sx*definition.hip[1],targetHip[1]-sy*definition.hip[1]);paint(g,definition.thigh);g.restore();
    }
    function arm(g,definition,angle,bodyY){
      const shoulder=add(definition.shoulder,[0,bodyY]),dx=definition.elbow[0]-definition.shoulder[0],dy=definition.elbow[1]-definition.shoulder[1];
      const elbow=[shoulder[0]+dx*Math.cos(angle)-dy*Math.sin(angle),shoulder[1]+dx*Math.sin(angle)+dy*Math.cos(angle)];
      // Separate elbow articulation keeps the hand attached while the upper arm swings.
      g.save();g.translate(...elbow);g.rotate(angle*.8-.035);g.translate(-definition.elbow[0],-definition.elbow[1]);paint(g,definition.lower);paint(g,definition.joint);g.restore();
      bone(g,definition.upper,definition.shoulder,definition.elbow,shoulder,elbow);
    }
    const cache=[];
    for(let frame=0;frame<FRAMES;frame++){
      const c=canvas(WIDTH,HEIGHT),g=c.getContext('2d'),phase=frame/FRAMES*Math.PI*2,bodyY=8+Math.sin(phase*2)*2;
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.translate(PAD_X,PAD_Y);
      g.save();g.translate(0,bodyY);paint(g,pelvis);g.restore();
      leg(g,limbs.left,phase,bodyY,false);leg(g,limbs.right,phase+Math.PI,bodyY,true);
      arm(g,arms.right,-Math.cos(phase)*.28,bodyY);
      g.save();g.translate(0,bodyY);paint(g,torso);g.restore();
      arm(g,arms.left,Math.cos(phase)*.28,bodyY);
      cache.push(c);
    }
    const blinking=canvas(WIDTH,HEIGHT);
    return Object.freeze({width:WIDTH,height:HEIGHT,feetY:PAD_Y+475,bodyHeight:463,frames:FRAMES,frame(phase,time=0){
      const normalized=((Number(phase)||0)%1+1)%1,index=Math.floor(normalized*FRAMES+1e-7)%FRAMES;
      const life=global.IcyHeroLife.sample(time,0);if(life.blink<.005)return cache[index];
      const g=blinking.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,WIDTH,HEIGHT);g.drawImage(cache[index],0,0);
      g.save();g.translate(PAD_X,PAD_Y+8+Math.sin(index/FRAMES*Math.PI*4)*2);
      global.IcyHeroLife.paintBlink(g,source,global.IcyHeroEyes[0],life.blink);g.restore();return blinking;
    }});
  }
  global.IcyHeroRig=Object.freeze({create});
})(window);
