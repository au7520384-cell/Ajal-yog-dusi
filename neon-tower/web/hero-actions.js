/* Presentation-only jump, complete somersault, edge balance and fall-cue state. */
(function(root){
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),TAU=Math.PI*2;
 const GRAVITY_PER_SECOND=.44*60,EDGE_FRAME_SECONDS=.16,EDGE_CYCLE_SECONDS=.84,STILL_SPEED=.35;
 const wrap=value=>{const phase=value%1;return phase<1e-9||phase>1-1e-9?0:phase;};
 function create(){
  let clock,airborne,airTime,launchVy,launchFoot,lastVy,flipTime,flipDuration,flipAngle,flipping,flipDone,flipDirection,completedFlips,edgeSide,edgeStrength,edgeTime,edgeArmed,lastEdgeVoice,fallCried,landTime,dead,pose,phase,events;
  function reset(){clock=0;airborne=false;airTime=0;launchVy=0;launchFoot=0;lastVy=0;flipTime=0;flipDuration=.64;flipAngle=0;flipping=false;flipDone=false;flipDirection=1;completedFlips=0;edgeSide=0;edgeStrength=0;edgeTime=0;edgeArmed=true;lastEdgeVoice=-10;fallCried=false;landTime=0;dead=false;pose='idle';phase=0;events=[];}
  function airPose(vy,vx){return Math.abs(vx)<1.5?'vertical':vy< -3?'jump':vy>3?'fall':'apex';}
  function beginFlip(vy,vx){
   flipping=true;flipDone=false;flipTime=0;flipAngle=0;flipDirection=vx<0?-1:1;
   // One constant-speed turn, completed before the apex and any upper landing.
   // The original's 8/256 turn at 50Hz takes .64s; shorter ascents need a faster turn.
   flipDuration=Math.min(.64,Math.max(.12,Math.abs(vy)/GRAVITY_PER_SECOND*.9));
  }
  function launch({vy=0,vx=0,spinning=false,footY=0,silent=false}={}){
   airborne=true;airTime=0;launchVy=vy;launchFoot=footY;lastVy=vy;flipDone=false;flipping=false;flipAngle=0;
   edgeSide=0;edgeStrength=0;edgeTime=0;edgeArmed=true;fallCried=false;landTime=0;
   if(spinning)beginFlip(vy,vx);
   pose=flipping?'tuck':airPose(vy,vx);phase=0;
   if(!silent)events.push({type:'jump',flip:spinning});
  }
  function advance({dt=1/60,onGround=false,vy=0,vx=0,spinning=false,footY=0,x=0,width=38,platform=null,gameOver=false}={}){
   const elapsed=clamp(Number.isFinite(dt)?dt:0,0,.1);
   if(!elapsed)return snapshot();
   clock+=elapsed;
   if(onGround){
    if(airborne){landTime=.14;events.push({type:'land',impact:Math.abs(lastVy)});}
    airborne=false;airTime=0;flipAngle=0;flipping=false;flipDone=false;fallCried=false;
    landTime=Math.max(0,landTime-elapsed);
    const center=x+width/2,left=platform?center-platform.x:Infinity,right=platform?platform.x+platform.w-center:Infinity;
    const next=platform&&!platform.broken&&Math.abs(vx)<=STILL_SPEED&&Math.min(left,right)<16?(left<right?-1:1):0;
    if(next){edgeTime=next===edgeSide?edgeTime+elapsed:elapsed;edgeSide=next;edgeStrength=clamp((18-Math.min(left,right))/22,.2,1);
      if(edgeTime>.14&&edgeArmed&&clock-lastEdgeVoice>1.8){events.push({type:'edge'});lastEdgeVoice=clock;edgeArmed=false;}}
    else {edgeSide=0;edgeStrength=0;edgeTime=0;edgeArmed=true;}
    pose=landTime>0?'land':edgeSide?'edge':Math.abs(vx)>STILL_SPEED?'walk':'idle';
    phase=pose==='edge'?wrap(edgeTime/EDGE_CYCLE_SECONDS):wrap(clock/(pose==='walk'?.8:1));
   }else{
    if(!airborne||(lastVy>3&&vy< -3))launch({vy,vx,spinning,footY,silent:vy>=-2});
    airTime+=elapsed;edgeSide=0;edgeStrength=0;edgeTime=0;
    if(spinning&&!flipping&&!flipDone){if(vy< -4){beginFlip(vy,vx);events.push({type:'whoosh'});}else flipDone=true;}
    if(flipping){flipTime+=elapsed;const t=clamp(flipTime/flipDuration,0,1);flipAngle=flipDirection*TAU*t;
      if(t>=1-1e-9){flipAngle=flipDirection*TAU;flipping=false;flipDone=true;completedFlips++;}}
    pose=flipping?'tuck':airPose(vy,vx);
    phase=flipping?clamp(flipTime/flipDuration,0,1):clamp(airTime/Math.max(.12,Math.abs(launchVy)/GRAVITY_PER_SECOND),0,.999);
    if(vy>4&&footY-launchFoot>85&&!fallCried){events.push({type:'fall'});fallCried=true;}
   }
   if(gameOver&&!dead){if(!fallCried){events.push({type:'fall'});fallCried=true;}events.push({type:'thud'});dead=true;}
   if(fallCried&&!onGround)pose='fall';
   lastVy=vy;return snapshot();
  }
  function drain(){const result=events;events=[];return result;}
  // edgeFrame is a legacy marker; the renderer uses the continuous phase above.
  function snapshot(){return {pose,phase,rotation:flipAngle,flipDegrees:Math.abs(flipAngle)*180/Math.PI,flipDuration,flipping,completedFlips,edgeSide,edgeStrength,edgeTime,edgeFrame:Math.floor((edgeTime+1e-9)/EDGE_FRAME_SECONDS)%2,airTime,fallCried,landTime,clock};}
  reset();return {reset,launch,advance,drain,snapshot};
 }
 const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.IcyHeroActions=api;
})(typeof window!=='undefined'?window:globalThis);
