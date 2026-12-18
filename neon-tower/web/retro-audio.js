/* Short local PCM cues: one reusable context, bounded voices, no speech/network dependency in play. */
(function(global){
 'use strict';
 const files=['jump-1','jump-2','jump-3','jump-4','flip-1','edge-1','edge-2','fall-1','fall-2','boing','land','thud','whoosh'];
 function create({context,unlock,settings,blocked}){
  const raw=new Map(),buffers=new Map(),active=new Set(),last={},history=[];let voiceSource=null,voiceTicket=0,jumpCount=0;
  for(const name of files)raw.set(name,fetch(`assets/audio/${name}.wav`).then(r=>{if(!r.ok)throw Error('Audio '+name);return r.arrayBuffer();}).catch(()=>null));
  async function buffer(name){const ctx=context();if(!ctx)return null;if(!buffers.has(name))buffers.set(name,raw.get(name).then(data=>data?ctx.decodeAudioData(data.slice(0)).catch(()=>null):null));return buffers.get(name);}
  function pick(type,count){let i=Math.floor(Math.random()*count);if(i===last[type])i=(i+1)%count;last[type]=i;return i+1;}
  function remember(type,name){history.push({type,cue:name,time:performance.now()});if(history.length>32)history.shift();}
  async function cue(name,type,voice=false,pitch=1,delay=0){
   const cfg=settings();if(blocked()||!cfg.sfx||(voice&&!cfg.voice))return;
   unlock();const ctx=context();if(!ctx)return;const ticket=voice?++voiceTicket:0,buf=await buffer(name);if(!buf||blocked()||!settings().sfx||(voice&&(!settings().voice||ticket!==voiceTicket)))return;
   const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buf;source.playbackRate.value=pitch;gain.gain.value=voice?.72:name==='land'?.17:name==='thud'?.72:.24;source.connect(gain);gain.connect(ctx.destination);
   if(voice){if(voiceSource){try{voiceSource.stop(ctx.currentTime+.015);}catch{}}voiceSource=source;}
   active.add(source);source.onended=()=>{source.disconnect();gain.disconnect();active.delete(source);if(voiceSource===source)voiceSource=null;};
   source.start(ctx.currentTime+delay);remember(type,name);
  }
  function play(event,hero=0){
   if(typeof event==='string')event={type:event};const type=event.type;
   const high=[2,9,17,24,28,33,35].includes(hero),deep=[4,6,8,16,21,25,30,36,38].includes(hero),pitch=(high?1.13:deep?.91:1)*( .97+Math.random()*.06);
   if(type==='jump'){jumpCount++;cue(event.flip&&jumpCount%3===0?'flip-1':`jump-${pick('jump',4)}`,type,true,pitch);cue('boing','boing');if(event.flip)cue('whoosh','whoosh');}
   else if(type==='edge')cue(`edge-${pick('edge',2)}`,type,true,pitch);
   else if(type==='fall')cue(`fall-${pick('fall',2)}`,type,true,pitch);
   else if(type==='thud')cue('thud',type,false,1,.04);
   else if(type==='land')cue('land',type,false,event.impact>10?.88:1.05);
   else if(type==='whoosh')cue('whoosh',type);
  }
  function prepare(){unlock();for(const name of files)buffer(name);}
  function stop(){voiceTicket++;for(const source of active){try{source.stop();}catch{}}active.clear();voiceSource=null;}
  return {play,prepare,stop,snapshot:()=>({ready:buffers.size,active:active.size,events:history.map(x=>({...x}))})};
 }
 global.IcyRetroAudio=Object.freeze({create});
})(window);
