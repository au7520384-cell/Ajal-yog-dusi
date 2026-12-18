/* A deterministic presentation clock: breathing, small posture shifts and natural blinks. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.IcyHeroLife=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const TAU=Math.PI*2;
 function sample(time=0,id=0){
  const t=Math.max(0,Number(time)||0),period=3.25+(id%7)*.31;
  const phase=(t+id*.731)%period;
  const pulse=(at,duration)=>phase>=at&&phase<at+duration?Math.pow(Math.sin(Math.PI*(phase-at)/duration),.72):0;
  const blink=t<.7?0:Math.max(pulse(.55,.19),id%4===0?pulse(.88,.16):0);
  return {time:t,breath:Math.sin(TAU*t/(2.65+(id%5)*.12)+id*.67),sway:Math.sin(TAU*t/4.1+id*.83),blink};
 }
 function paintBlink(g,source,eyes,amount){
  if(!eyes||amount<.005)return;
  for(const eye of eyes){
   const [x,y,rx,ry]=eye.box;if(!(rx>0&&ry>0))continue;
   g.save();g.translate(x,y);g.rotate(eye.rotationRad||0);g.beginPath();g.ellipse(0,0,rx,ry,0,0,TAU);g.clip();
   if(eye.kind==='visor'){
    // An opaque visor keeps its glass: a travelling reflection, no invented eyeballs.
    g.globalAlpha*=amount*.42;g.fillStyle='#a9ddeb';
    g.fillRect(-rx,-ry+2*ry*amount*.85,rx*2,Math.max(.8,ry*.11));g.restore();continue;
   }
   const top=-ry,covered=2*ry*amount;
   const hex=eye.fill.replace('#',''),v=parseInt(hex,16),base=[v>>16&255,v>>8&255,v&255];
   const tint=(delta)=>'rgb('+base.map(c=>Math.max(0,Math.min(255,c+delta))).join(',')+')';
   const lid=g.createLinearGradient(-rx,-ry,rx,ry);
   lid.addColorStop(0,tint(7));lid.addColorStop(.5,eye.fill);lid.addColorStop(1,tint(-8));
   g.fillStyle=lid;g.fillRect(-rx,top,rx*2,covered);
   if(amount>.78){
    g.globalAlpha*=(amount-.78)/.22;
    g.strokeStyle=eye.kind==='glow'?(eye.glow||'#70dfff'):(eye.crease||'#593b35');
    g.lineWidth=Math.max(.65,rx*.105);g.beginPath();g.moveTo(-rx*.72,ry*.12);
    g.quadraticCurveTo(0,ry*.40,rx*.72,ry*.12);g.stroke();
   }
   g.restore();
  }
 }
 return Object.freeze({sample,paintBlink});
});
