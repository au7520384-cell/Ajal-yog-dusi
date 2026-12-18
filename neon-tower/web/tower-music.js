/* Neon Stair Shuffle: original 136 BPM arcade funk composed for this game.
   Replaces the legacy recording; SFX and voices retain the shared AudioContext. */
(function(global){
 'use strict';
 const TRACK='assets/audio/tower-groove.ogg',TITLE='Neon Stair Shuffle',VOLUME=.34;
 let armed=false,requested=false,failed=false,offset=0,startedAt=0,decodePromise=null,watchedContext=null,createdSources=0;
 // No AudioContext or playback is created while preloading the local compressed track.
 const encoded=fetch(TRACK).then(r=>{if(!r.ok)throw Error('Music unavailable');return r.arrayBuffer();}).catch(()=>{failed=true;return null;});
 if(bgmSource){try{bgmSource.stop();bgmSource.disconnect();}catch{}bgmSource=null;}
 if(bgmGainNode){try{bgmGainNode.disconnect();}catch{}bgmGainNode=null;}
 if(bgMusicInterval){clearInterval(bgMusicInterval);bgMusicInterval=null;}
 bgmBuffer=null;_bgmDecodeStarted=true; // The old REAL_BGM_CLIP is never decoded by these hooks.
 function activation(){try{return !!navigator.userActivation?.hasBeenActive;}catch{return false;}}
 function blocked(){return document.hidden||!!global.__sdkAdPaused||!!global.__modernPaused;}
 function canPlay(){return armed&&requested&&!failed&&!!settings.music&&!blocked()&&audioCtx&&audioCtx.state==='running';}
 function position(){const duration=bgmBuffer?.duration||0;if(!duration)return 0;return ((offset+(bgmSource&&audioCtx?Math.max(0,audioCtx.currentTime-startedAt):0))%duration+duration)%duration;}
 function pause(){
  if(!bgmSource)return;offset=position();const source=bgmSource;bgmSource=null;
  source.onended=null;try{source.stop();}catch{}try{source.disconnect();}catch{}
 }
 function observeContext(){
  if(watchedContext===audioCtx)return;
  if(watchedContext)watchedContext.removeEventListener?.('statechange',synchronize);
  if(bgmGainNode){try{bgmGainNode.disconnect();}catch{}bgmGainNode=null;}
  watchedContext=audioCtx;if(watchedContext)watchedContext.addEventListener?.('statechange',synchronize);
 }
 function synchronize(){
  armed=armed||activation();observeContext();
  if(!canPlay()){pause();return;}
  if(!bgmBuffer){load();return;}
  if(bgmSource)return;
  if(!bgmGainNode){bgmGainNode=audioCtx.createGain();bgmGainNode.connect(audioCtx.destination);}
  // One short attack avoids a click when resuming partway through a waveform.
  const now=audioCtx.currentTime;bgmGainNode.gain.cancelScheduledValues?.(now);bgmGainNode.gain.setValueAtTime(0,now);bgmGainNode.gain.linearRampToValueAtTime(VOLUME,now+.025);
  const source=audioCtx.createBufferSource();source.buffer=bgmBuffer;source.loop=true;source.loopStart=0;source.loopEnd=bgmBuffer.duration;source.connect(bgmGainNode);
  source.onended=()=>{try{source.disconnect();}catch{}if(bgmSource===source){offset=position();bgmSource=null;}};
  try{startedAt=now;source.start(now,offset%bgmBuffer.duration);bgmSource=source;createdSources++;}
  catch{source.onended=null;try{source.disconnect();}catch{}bgmSource=null;}
 }
 function load(){
  if(bgmBuffer||decodePromise||!audioCtx||failed)return;
  const context=audioCtx;decodePromise=encoded.then(data=>data?context.decodeAudioData(data.slice(0)):null).then(buffer=>{
   if(!buffer){failed=true;return;}bgmBuffer=buffer;offset%=buffer.duration;synchronize();
  }).catch(()=>{failed=true;});
 }
 decodeBGMBuffer=function(){requested=true;armed=armed||activation();load();synchronize();};
 startRealBGM=function(){requested=true;armed=armed||activation();load();synchronize();};
 startRelaxingBGM=function(){decodeBGMBuffer();};
 stopRealBGM=function(){requested=false;pause();};
 function gesture(event){if(event.isTrusted===false)return;armed=true;synchronize();}
 global.addEventListener('pointerdown',gesture,{capture:true,passive:true});
 global.addEventListener('touchstart',gesture,{capture:true,passive:true});
 global.addEventListener('keydown',gesture,{capture:true,passive:true});
 document.addEventListener('visibilitychange',synchronize);
 // Existing ad/pause flags have no change event. This sole timer observes them;
 // it never creates new sources while the same music source is already playing.
 setInterval(synchronize,100);
 global.towerMusicState=()=>({title:TITLE,asset:TRACK,loaded:!!bgmBuffer,playing:!!bgmSource&&!!canPlay(),armed,position:position(),duration:bgmBuffer?.duration||0,nodeCount:bgmSource?1:0,createdSources,failed,oldTrackReplaced:true});
})(window);
