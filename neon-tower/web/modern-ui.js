/* Visual modernization of the supplied game. Physics, progression and platform SDKs live in engine.js. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),art=[],poses={},reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stride=IcyStride.create(),actions=IcyHeroActions.create(),walkingRigs=new Map();let classicWalkRig=null;
  const retro=IcyRetroAudio.create({context:()=>audioCtx,unlock:ensureAudio,settings:()=>settings,blocked:()=>!!window.__sdkAdPaused||!!window.__modernPaused||document.hidden});
  let replacingJumpSound=false;
  const legacyPlaySound=playSound;playSound=function(type){if(type==='jump'||(type==='wow'&&(replacingJumpSound||(!player.grounded&&player.isSpinning))))return;legacyPlaySound(type);};
  function playActionCues(){for(const event of actions.drain())retro.play(event,currentHeroId);}
  let previewId=currentHeroId,toastTimer,lastMenuFrame=0,lastPreviewFrame=0,collectionBuilt=false,portraitTime=0,lastPortraitTick=0;
  if(!Array.isArray(ownedHeroes))ownedHeroes=[0];if(!ownedHeroes.includes(0))ownedHeroes.push(0);
  if(!Array.isArray(claimedJackpots))claimedJackpots=[];if(!Array.isArray(pendingScoreQueue))pendingScoreQueue=[];if(!Array.isArray(localRunHistory))localRunHistory=[];
  if(!Number.isFinite(totalCoins)||totalCoins<0)totalCoins=100;if(!Number.isInteger(currentHeroId)||currentHeroId<0||currentHeroId>=40)currentHeroId=0;
  if(!Number.isFinite(bestScore)||bestScore<0)bestScore=0;
  if(!settings||Array.isArray(settings)||typeof settings!=='object')settings={music:true,sfx:true,vibration:true,voice:true,layout:'classic',size:'medium',zoom:1};
  if(!Number.isFinite(settings.zoom))settings.zoom=1;
  TRANSLATIONS.uz.record='SHAXSIY REKORD';TRANSLATIONS.en.record='PERSONAL BEST';TRANSLATIONS.ru.record='ЛИЧНЫЙ РЕКОРД';
  TRANSLATIONS.uz.start='O‘YNASH';TRANSLATIONS.en.start='PLAY NOW';TRANSLATIONS.ru.start='ИГРАТЬ';
  TRANSLATIONS.uz.left='CHAP';TRANSLATIONS.uz.right='O‘NG';TRANSLATIONS.uz.jump='SAKRASH';
  TRANSLATIONS.en.left='LEFT';TRANSLATIONS.en.right='RIGHT';TRANSLATIONS.en.jump='JUMP';
  TRANSLATIONS.ru.left='ВЛЕВО';TRANSLATIONS.ru.right='ВПРАВО';TRANSLATIONS.ru.jump='ПРЫЖОК';
  TRANSLATIONS.uz.shopTitle='40 QAHRAMON';TRANSLATIONS.uz.gameover='YANA BIR URINISH?';
  TRANSLATIONS.uz.goJackpotHint='{remain} qavatdan so‘ng {prize} tanga bonus. Yana urinib ko‘ring!';
  const money=n=>new Intl.NumberFormat(currentLang==='uz'?'uz-UZ':'en-US').format(n),short=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?(n/1e3).toFixed(n%1000?1:0)+'K':String(n);
  function toast(text){clearTimeout(toastTimer);$('modern-toast').textContent=text;$('modern-toast').classList.add('show');toastTimer=setTimeout(()=>$('modern-toast').classList.remove('show'),3500);}
  function clearKeys(){keys.left=false;keys.right=false;}
  function heroImage(id){const im=art[id];return im&&im.complete&&im.naturalWidth?im:null;}
  function poseImage(name){const im=poses[name];return im&&im.complete&&im.naturalWidth?im:null;}
  function paintHeroFrame(g,sprite,x,y,w,h){if(sprite.image)g.drawImage(sprite.image,sprite.x,sprite.y,sprite.width,sprite.height,x,y,w,h);else g.drawImage(sprite,x,y,w,h);}
  function walkingRigFor(id){
    if(walkingRigs.has(id)){const rig=walkingRigs.get(id);walkingRigs.delete(id);walkingRigs.set(id,rig);return rig;}
    const image=id===0?poseImage('idle'):heroImage(id);if(!image)return null;
    const rig=IcyHeroCast.create(image,id);walkingRigs.set(id,rig);
    while(walkingRigs.size>3){const oldest=walkingRigs.keys().next().value;walkingRigs.get(oldest).dispose?.();walkingRigs.delete(oldest);}
    return rig;
  }
  function drawPortrait(cv,id,time=0,celebrate=false,walk=false){
    const g=cv.getContext('2d'),w=cv.width,h=cv.height;g.clearRect(0,0,w,h);
    const image=id===0?(poseImage(celebrate?'win':'idle')||heroImage(id)):heroImage(id);
    const bob=reduceMotion?0:Math.sin(time*1.7)*3;
    if(image){const height=h*.76,width=height*image.naturalWidth/image.naturalHeight,rig=!reduceMotion&&!celebrate?(walk&&id===0&&classicWalkRig?classicWalkRig:walkingRigFor(id)):null;g.save();g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.shadowColor='rgba(0,160,255,.12)';g.shadowBlur=10;
      if(rig&&rig.ready!==false){const sprite=walk&&id===0&&classicWalkRig?rig.frame(time*2.2%1,time):rig.frame(walk?time*2.2%1:time/2.65,walk?'walk':'idle',1,time),body=height*(image.naturalHeight-24)/image.naturalHeight,scale=body/rig.bodyHeight;paintHeroFrame(g,sprite,(w-sprite.width*scale)/2,h*.85-12*height/image.naturalHeight-rig.feetY*scale,sprite.width*scale,sprite.height*scale);}
      else g.drawImage(image,(w-width)/2,h*.85-height+bob,width,height);g.restore();}
    else{g.save();g.translate(w/2,h*.53+bob);g.scale(h/95,h/95);withModernHeroStyle(g,()=>renderCompleteHeroFigure(g,HEROES[id]||HEROES[0],1,0,0,false,false));g.restore();}
  }
  for(let id=0;id<40;id++){
    const im=new Image();im.decoding='async';im.src=`assets/generated/hero-${String(id).padStart(2,'0')}.png`;art[id]=im;
    im.onload=()=>{if(id===currentHeroId){walkingRigFor(id);drawPortrait($('menu-hero'),id);}if(id===previewId)drawPortrait($('preview-hero'),id);};
  }
  for(const name of ['idle','run-left','run-right','jump','fall','win']){const im=new Image();im.decoding='async';if(name==='idle')im.onload=()=>{classicWalkRig=IcyHeroRig.create(im);if(currentHeroId===0)walkingRigFor(0);};im.src=`assets/generated/hero-00-${name}.png`;poses[name]=im;}
  $('desktop-heroes').innerHTML=[3,0,4].map(id=>`<div class="desktop-mini-hero"><img src="assets/generated/hero-${String(id).padStart(2,'0')}.png" alt="${HEROES[id].name}"></div>`).join('');
  // Keep all canvas proportions natural on desktop instead of stretching the heroes sideways.
  fitGameToScreen=function(){
    const desktop=innerWidth>700,h=desktop?Math.min(innerHeight-36,950):innerHeight,w=desktop?Math.min(h*.6,innerWidth):innerWidth;
    const wrap=$('game-wrap');wrap.style.width=Math.round(w)+'px';wrap.style.height=Math.round(h)+'px';wrap.style.transform='none';
    const desired=Math.max(320,Math.min(500,Math.round(VIEW_H*w/h)));
    if(!isGamePlaying||gameOver){VIEW_W=desired;} // A resize never changes collision geometry during a run.
    renderScale=Math.min(1.6,Math.max(1,h/VIEW_H)*(devicePixelRatio||1));applyCanvasResolution();
    if(!isGamePlaying){ctx.save();ctx.scale(renderScale,renderScale);drawWall();ctx.restore();}
  };
  applyGameZoom=function(){canvas.style.transform=`scale(${settings.zoom})`;canvas.style.transformOrigin='50% 50%';const label=$('sett-zoom-value');if(label)label.textContent=Math.round(settings.zoom*100)+'%';};
  const legacySaveSettings=saveSettings;saveSettings=function(){legacySaveSettings();applyGameZoom();};
  const legacyApplyControls=applyControlsLayout;
  applyControlsLayout=function(){
    legacyApplyControls();
    for(const id of ['btn-left','btn-right','btn-jump']){const b=$(id);if(!b)continue;b.setAttribute('role','button');b.setAttribute('tabindex','0');b.setAttribute('aria-label',{ 'btn-left':localizedText('Move left','Chapga yurish'),'btn-right':localizedText('Move right','O‘ngga yurish'),'btn-jump':localizedText('Jump','Sakrash')}[id]);
      b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(id==='btn-jump')handleJump();else keys[id==='btn-left'?'left':'right']=true;}});b.addEventListener('keyup',()=>{if(id!=='btn-jump')keys[id==='btn-left'?'left':'right']=false;});
    }
  };
  const rewardLabels={
    en:['FLOORS','COIN BONUS','COINS'],uz:['QAVAT','TANGA BONUS','TANGA'],ru:['ЭТАЖЕЙ','БОНУС МОНЕТ','МОНЕТ'],
    es:['PISOS','BONO DE MONEDAS','MONEDAS'],pt:['ANDARES','BÔNUS DE MOEDAS','MOEDAS'],fr:['ÉTAGES','BONUS DE PIÈCES','PIÈCES'],
    de:['ETAGEN','MÜNZBONUS','MÜNZEN'],tr:['KAT','JETON BONUSU','JETON'],ar:['طوابق','مكافأة العملات','عملات'],
    zh:['层','金币奖励','金币'],ja:['階','コインボーナス','コイン'],ko:['층','코인 보너스','코인'],
    hi:['मंज़िलें','सिक्का बोनस','सिक्के'],id:['LANTAI','BONUS KOIN','KOIN'],it:['PIANI','BONUS MONETE','MONETE']
  };
  const rewardsText=()=>rewardLabels[currentLang]||rewardLabels.en;
  updateJackpotProgress=function(){const m=getNextMilestone(highestFloor),labels=rewardsText();$('jackpot-fill').style.width=Math.min(100,highestFloor/m.floor*100)+'%';$('jackpot-txt').textContent=`${highestFloor} / ${m.floor} ${labels[0]} · ${money(m.prize)} ${labels[1]}`;};
  const legacyApplyLanguage=applyCurrentLanguage;applyCurrentLanguage=function(){legacyApplyLanguage();document.documentElement.lang=currentLang;updateJackpotProgress();};
  const legacyInitGame=initGame;initGame=function(){stride.reset();actions.reset();retro.stop();clearTimeout(toastTimer);$('modern-toast').classList.remove('show');fitGameToScreen();legacyInitGame();retro.prepare();player.x=(VIEW_W-player.w)/2;player.y=platforms[0].y-player.h;mainMenu.style.display='none';document.body.classList.remove('in-menu');window.__modernPaused=false;clearKeys();$('modern-pause-modal').style.display='none';updateJackpotProgress();};
  const legacyIsOverlayOpen=isOverlayOpen;isOverlayOpen=function(){return window.__modernPaused||legacyIsOverlayOpen();};
  const legacyJump=handleJump;handleJump=function(e){if(isOverlayOpen()||window.__modernPaused||window.__sdkAdPaused){e?.preventDefault();return;}const grounded=player.grounded;replacingJumpSound=true;try{legacyJump(e);}finally{replacingJumpSound=false;}if(grounded&&!player.grounded){actions.launch({vy:player.vy,vx:player.vx,spinning:player.isSpinning,footY:player.y+player.h});playActionCues();}};
  const legacyMilestone=triggerMilestoneWin;triggerMilestoneWin=function(m){legacyMilestone(m);$('win-milestone-prize').textContent=`+${money(m.prize)} ${rewardsText()[2]}`;};
  const legacyRevive=revivePlayer;revivePlayer=function(){legacyRevive();stride.reset();actions.reset();retro.stop();};
  const legacyUpdate=update;update=function(dt=1){
    const x=player.x,wasOnGround=player.grounded,support=player.currentPlatform;
    legacyUpdate(dt);
    const sameSupport=wasOnGround&&player.grounded&&support&&support===player.currentPlatform;
    const carry=sameSupport?(support.vx||0)*dt:0,distance=player.x-x-carry;
    const hero=HEROES[currentHeroId]||HEROES[0],limit=Math.max(40,MAX_SPEED*hero.speedMod*dt*2+8);
    stride.advance({distance,speed:player.vx,dt:dt/60,onGround:player.grounded,wasOnGround,teleported:Math.abs(distance)>limit});
    const actionState=actions.advance({dt:dt/60,onGround:player.grounded,vy:player.vy,vx:player.vx,spinning:player.isSpinning,footY:player.y+player.h,x:player.x,width:player.w,platform:player.currentPlatform,gameOver});player.rotation=actionState.rotation;playActionCues();
  };

  const legacyDrawHero=drawHero;
  drawHero=function(){
    const hero=HEROES[currentHeroId]||HEROES[0];let image=heroImage(hero.id),mirror=player.facing<0;
    if(hero.id===0){const state=player.grounded?'idle':player.vy<0?'jump':'fall';const p=poseImage(state);if(p)image=p;}
    if(!image){legacyDrawHero();return;}
    const footX=player.x+player.w/2,footY=player.y-cameraY+player.h,height=74,gait=stride.snapshot(),action=actions.snapshot();
    if(action.pose==='edge')mirror=action.edgeSide<0;
    ctx.save();
    if(player.grounded){ctx.fillStyle='#0008';ctx.beginPath();ctx.ellipse(footX,footY+2,17,4,0,0,Math.PI*2);ctx.fill();}
    if(hasShield||magnetTimer>0||hero.id===4){ctx.save();ctx.strokeStyle=hasShield?'#8cffe1aa':'#52d8ffaa';ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=9;ctx.lineWidth=1.4;ctx.beginPath();ctx.ellipse(footX,footY-35,29,41,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if(!player.grounded&&Math.abs(player.vx)>4){ctx.save();ctx.globalAlpha=.22;ctx.strokeStyle='#5bddff';ctx.lineWidth=3;ctx.shadowColor='#18baff';ctx.shadowBlur=10;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(footX-player.vx*(2+i*.8),footY-9-i*7);ctx.lineTo(footX-player.vx*(5+i),footY+5-i*7);ctx.stroke();}ctx.restore();}
    ctx.translate(footX,footY);
    if(!player.grounded&&action.rotation){ctx.translate(0,-height/2);ctx.rotate(action.rotation);ctx.translate(0,height/2);}else if(action.pose!=='edge')ctx.rotate(Math.max(-.035,Math.min(.035,player.vx*.003)));
    ctx.scale((mirror?-1:1)*(1+(squashX-1)*.4),1+(squashY-1)*.4);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    function blit(sprite,bodyHeight,feetY,alpha=1){if(alpha<=.005)return;const scale=height/bodyHeight;ctx.save();ctx.globalAlpha*=alpha;paintHeroFrame(ctx,sprite,-sprite.width*scale/2,-feetY*scale,sprite.width*scale,sprite.height*scale);ctx.restore();}
    const walkingRig=walkingRigFor(hero.id),ready=walkingRig&&walkingRig.ready!==false,pose=action.pose;
    if(hero.id===0&&!player.grounded){
      // Restore the original jump/fall artwork the user liked, including during a full turn.
      blit(image,image.naturalHeight-24,image.naturalHeight-12);
    }else if(hero.id===0&&player.grounded&&pose!=='edge'&&classicWalkRig){
      if(ready)blit(walkingRig.frame(action.phase,pose==='land'?'land':'idle',1,action.clock),walkingRig.bodyHeight,walkingRig.feetY,1-gait.blend);
      else blit(image,image.naturalHeight-24,image.naturalHeight-12,1-gait.blend);
      if(gait.blend>.005)blit(classicWalkRig.frame(gait.phase,action.clock),classicWalkRig.bodyHeight,classicWalkRig.feetY,gait.blend);
    }else if(ready){
      const walking=player.grounded&&pose!=='edge'&&gait.blend>.005;
      blit(walkingRig.frame(walking?gait.phase:action.phase,walking?'walk':pose,walking?gait.blend:1,action.clock,action.edgeStrength),walkingRig.bodyHeight,walkingRig.feetY);
    }else blit(image,image.naturalHeight-24,image.naturalHeight-12);
    ctx.restore();
  };

  function renderPreview(){
    const h=HEROES[previewId]||HEROES[0],owned=ownedHeroes.includes(h.id),equipped=h.id===currentHeroId;
    $('preview-hero-name').textContent=h.name.replace(' 3D','');
    $('preview-hero-perk').textContent=h.id===0?localizedText('The classic all-rounder. Ready for a new personal best.','Klassik qahramon. Yangi rekord uchun hamma narsa bor.'):h.perk;
    $('preview-hero-stats').innerHTML=`<span><strong>×${h.speedMod.toFixed(2)}</strong>${localizedText('SPEED','TEZLIK')}</span><span><strong>×${h.jumpMod.toFixed(2)}</strong>${localizedText('JUMP','SAKRASH')}</span><span><strong>×${h.coinMod.toFixed(1)}</strong>${rewardsText()[2]}</span>`;
    const action=$('preview-hero-action');action.classList.toggle('locked',!owned);action.textContent=equipped?localizedText('✓ EQUIPPED','✓ TANLANGAN'):owned?localizedText('EQUIP HERO','QAHRAMONNI TANLASH'):`◉ ${money(h.coins)} ${rewardsText()[2]}`;
    action.disabled=equipped;action.onclick=()=>{if(!owned){if(totalCoins<h.coins){toast(localizedText('Not enough coins. Collect coins in the tower or claim your daily bonus.','Tangalar yetarli emas. Minorada tanga to‘plang yoki kunlik bonusni oling.'));return;}totalCoins-=h.coins;ownedHeroes.push(h.id);playSound('coin');}
      currentHeroId=h.id;stride.reset();actions.reset();walkingRigFor(h.id);saveGameDataNow();updateCoinsUI();renderShop();$('menu-hero-name').textContent=h.name.replace(' 3D','').toUpperCase();toast(h.name+localizedText(' equipped.',' tanlandi.'));};
    drawPortrait($('preview-hero'),h.id,0,false,true);
    document.querySelectorAll('.modern-hero-card').forEach(card=>{const id=+card.dataset.hero;card.classList.toggle('selected',id===previewId);card.classList.toggle('equipped',id===currentHeroId);const lock=card.querySelector('.card-lock');if(lock)lock.hidden=ownedHeroes.includes(id);card.querySelector('.hero-card-price').textContent=ownedHeroes.includes(id)?(id===currentHeroId?localizedText('ACTIVE','FAOL'):localizedText('UNLOCKED','OCHILGAN')):'◉ '+short(HEROES[id].coins);});
    $('collection-count').textContent=`${ownedHeroes.length} / 40`;
  }
  renderShop=function(){
    updateCoinsUI();
    if(!collectionBuilt){$('shop-items-container').innerHTML=HEROES.map(h=>`<button class="modern-hero-card" data-hero="${h.id}" aria-label="View ${h.name}"><span class="card-lock">◇</span><img src="assets/generated/hero-${String(h.id).padStart(2,'0')}.png" alt="${h.name}" loading="lazy"><span class="hero-card-name">${h.name.replace(' 3D','')}</span><span class="hero-card-price"></span></button>`).join('');
      $('shop-items-container').addEventListener('click',e=>{const card=e.target.closest('[data-hero]');if(card){previewId=+card.dataset.hero;renderPreview();}});collectionBuilt=true;}
    renderPreview();
  };
  const openShop=()=>{previewId=currentHeroId;clearKeys();renderShop();$('shop-modal').style.display='flex';document.body.classList.add('modal-open');notifyGameplayStop();};
  $('btn-open-shop').onclick=openShop;$('btn-menu-shop').onclick=openShop;$('menu-change-hero').onclick=openShop;$('desktop-select-hero').onclick=openShop;
  const legacyCloseShop=$('btn-close-shop').onclick;$('btn-close-shop').onclick=()=>{legacyCloseShop?.();document.body.classList.remove('modal-open');clearKeys();if(isGamePlaying&&!gameOver)notifyGameplayStart();};

  function backToMenu(){
    clearKeys();retro.stop();isGamePlaying=false;window.__modernPaused=false;notifyGameplayStop();saveGameDataNow();
    for(const id of ['gameover-modal','shop-modal','spin-modal','sett-modal','lead-modal','jackpot-win-modal','modern-pause-modal'])$(id).style.display='none';
    mainMenu.style.display='flex';document.body.classList.add('in-menu');document.body.classList.remove('modal-open');menuBestScore.textContent=bestScore;$('menu-hero-name').textContent=HEROES[currentHeroId].name.replace(' 3D','').toUpperCase();fitGameToScreen();
  }
  function pause(){if(!isGamePlaying||gameOver||legacyIsOverlayOpen())return;clearKeys();retro.stop();window.__modernPaused=true;notifyGameplayStop();$('modern-pause-modal').style.display='flex';}
  function resume(){clearKeys();window.__modernPaused=false;$('modern-pause-modal').style.display='none';if(isGamePlaying&&!gameOver)notifyGameplayStart();}
  $('modern-pause').onclick=pause;$('modern-pause').textContent='';$('modern-resume').onclick=resume;$('modern-menu').onclick=backToMenu;
  const home=document.createElement('button');home.className='ghost-btn';home.textContent='Back to menu';home.id='modern-gameover-menu';home.onclick=backToMenu;goModal.append(home);
  for(const id of ['btn-open-sett','btn-open-spin','btn-open-lead']){const b=$(id),legacy=b.onclick;b.onclick=()=>{clearKeys();notifyGameplayStop();legacy?.();};}
  for(const id of ['btn-close-sett','btn-close-spin','btn-close-lead']){const b=$(id),legacy=b.onclick;b.onclick=()=>{legacy?.();clearKeys();if(isGamePlaying&&!gameOver)notifyGameplayStart();};}
  // These menu buttons reference the newly wrapped in-game controls.
  $('btn-menu-sett').onclick=()=>$('btn-open-sett').click();$('btn-menu-spin').onclick=()=>$('btn-open-spin').click();$('btn-menu-lead').onclick=()=>$('btn-open-lead').click();
  for(const id of ['shop-items-container','lead-items-container','sett-items-container','privacy-content-box'])$(id).addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  document.addEventListener('keydown',e=>{
    if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'){e.stopImmediatePropagation();return;}
    if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();e.stopImmediatePropagation();if($('modern-pause-modal').style.display==='flex'){resume();return;}
      for(const id of ['custom-msg-modal','privacy-modal','shop-modal','sett-modal','lead-modal','spin-modal'])if($(id).style.display==='flex'){const close={ 'shop-modal':'btn-close-shop','sett-modal':'btn-close-sett','lead-modal':'btn-close-lead','spin-modal':'btn-close-spin'}[id];if(close)$(close).click();else $(id).style.display='none';document.body.classList.remove('modal-open');clearKeys();if(isGamePlaying&&!gameOver)notifyGameplayStart();return;}pause();}
  },true);
  const originalPlay=$('btn-play').onclick;$('btn-play').onclick=e=>{originalPlay?.(e);if(isGamePlaying){document.body.classList.remove('in-menu');clearKeys();}};
  // No update loop ever writes a score while the user is in a visual menu.
  let audioBlocked=false;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)retro.stop();});
  function animate(t){
    const blocked=!!window.__sdkAdPaused||document.hidden;if(blocked&&!audioBlocked)retro.stop();audioBlocked=blocked;
    if(lastPortraitTick&&!blocked)portraitTime+=Math.min(.1,(t-lastPortraitTick)/1000);lastPortraitTick=t;
    if(mainMenu.style.display==='flex'&&t-lastMenuFrame>33){drawPortrait($('menu-hero'),currentHeroId,portraitTime);lastMenuFrame=t;}
    if($('shop-modal').style.display==='flex'&&t-lastPreviewFrame>33){drawPortrait($('preview-hero'),previewId,portraitTime,false,true);lastPreviewFrame=t;}
    requestAnimationFrame(animate);
  }
  for(const [id,label] of [['btn-open-lead','♛ '],['btn-open-spin','✦ '],['btn-open-shop','◈ ']]){const button=$(id);for(const n of button.childNodes)if(n.nodeType===Node.TEXT_NODE)n.textContent=label;}
  mainMenu.style.display='flex';document.body.classList.add('in-menu');applyCurrentLanguage();applyControlsLayout();applyGameZoom();fitGameToScreen();updateJackpotProgress();menuBestScore.textContent=bestScore;$('menu-hero-name').textContent=HEROES[currentHeroId].name.replace(' 3D','').toUpperCase();requestAnimationFrame(animate);
  // Read-only QA hook: same game state used by the preserved engine and new artwork.
  window.icyTowerState=()=>({playing:isGamePlaying,gameOver,paused:!!window.__modernPaused||legacyIsOverlayOpen(),hero:currentHeroId,owned:[...ownedHeroes],coins:totalCoins,floor:highestFloor,score,best:bestScore,player:{...player,currentPlatform:player.currentPlatform?.floor},world:{width:VIEW_W,height:VIEW_H},platforms:platforms.map(p=>({floor:p.floor,x:p.x,y:p.y,w:p.w,broken:p.broken})),modernHeroesLoaded:art.filter(im=>im.complete&&im.naturalWidth).length,modernPosesLoaded:Object.values(poses).filter(im=>im.complete&&im.naturalWidth).length,motion:{...stride.snapshot(),rigReady:walkingRigs.has(currentHeroId)&&walkingRigs.get(currentHeroId).ready!==false,rigHero:walkingRigs.has(currentHeroId)?currentHeroId:null,cachedRigs:walkingRigs.size,animatedHeroes:IcyHeroCast.profileCount,renderer:currentHeroId===0?'original-blue':'continuous-limbs',jumpArtwork:currentHeroId===0?'original-poses':'articulated',actions:actions.snapshot(),life:{...IcyHeroLife.sample(actions.snapshot().clock,currentHeroId),eyes:(IcyHeroEyes[currentHeroId]||[]).length,continuousEdge:true},audio:retro.snapshot()}});
})();
