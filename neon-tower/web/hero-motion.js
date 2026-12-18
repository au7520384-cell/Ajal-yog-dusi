/* Smooth distance-driven stride. Physics owns displacement; this only animates limbs. */
(function(root){
 'use strict';
 const FRAME_COUNT=48;
 function create(options={}){
  const strideLength=options.strideLength||112;
  let phase=0,blend=0,grounded=false,travel=0;
  function reset(){phase=0;blend=0;grounded=false;travel=0;}
  function advance({distance=0,speed=0,dt=1/60,onGround=false,wasOnGround=false,teleported=false}={}){
   const elapsed=Math.max(0,Math.min(.1,Number.isFinite(dt)?dt:0));
   if(teleported){reset();grounded=onGround;return snapshot();}
   if(!elapsed)return snapshot();grounded=onGround;
   if(!onGround){blend=0;return snapshot();}
   const amount=Math.abs(Number.isFinite(distance)?distance:0),velocity=Math.abs(Number.isFinite(speed)?speed:0),walking=wasOnGround&&velocity>.15&&amount>.001;
   const target=walking?Math.min(1,velocity/1.3):0;
   blend+=(target-blend)*(1-Math.exp(-elapsed*(target>blend?20:15)));
   if(walking){travel+=amount;phase=(phase+amount/strideLength)%1;if(phase>1-1e-9)phase=0;}
   if(!walking&&blend<.005){blend=0;if(velocity<=.15)phase=0;}
   return snapshot();
  }
  function snapshot(){return {phase,frame:Math.floor(phase*FRAME_COUNT)%FRAME_COUNT,frameCount:FRAME_COUNT,blend,grounded,travel,strideLength};}
  return {advance,reset,snapshot};
 }
 const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.IcyStride=api;
})(typeof window!=='undefined'?window:globalThis);
