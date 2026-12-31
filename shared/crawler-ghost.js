/* V31: recorded Crawler encounter director. Loaded only by Stage 1.
   A full successful source capture drives world-space boss encounters and incoming
   strike outcomes on the ACTIVE clock. The player's camera and input remain live.
   No change to normal campaigns, or to older captures lacking a complete ledger. */
// Independent, non-interactive HUD cue; never changes cameraTurn, input or HP.
let ghostTurnTimer=null,ghostTurnNotice=null,ghostTurnFallback={index:0};
function ghostTurnClear(){if(ghostTurnTimer!==null)clearTimeout(ghostTurnTimer);ghostTurnTimer=null;CSGhostEngine.cue('',[],undefined,null,'turn');ghostTurnNotice=null;}
function ghostTurnShow(facing){ghostTurnClear();ghostTurnNotice=CSGhostEngine.cue('GHOST',[],campaignConfig?.prefs?.cloneColor,'GHOST TURN '+(facing==='rear'?'↻ · REAR':facing==='front'?'↻ · FRONT':'↻'),'turn');ghostTurnTimer=setTimeout(ghostTurnClear,1550);}
function ghostTurnConsume(cursor,ms){
 const turns=campaignConfig?.ghostRace?.turns;if(!CSRace.active||!Array.isArray(turns))return;
 cursor.turnIndex??=0;let due=null;
 CSGhostEngine.drain(turns,cursor,'turnIndex',ms,row=>due=row);
 if(due&&ms-due.ms<1600)ghostTurnShow(due.facing);
}
function ghostCrawlerPlan(){
 const p=campaignConfig?.ghostRace?.crawlerPlan;
 return CSRace.active&&p?.version===1&&p.frames?.length&&p.hits?.length&&p.encounters?.length?p:null;
}
function ghostCrawlerRuntime(e,p){return e.csGhostDirector||(e.csGhostDirector={clock:0,frame:0,hit:0,sequence:0,damage:0,civilian:0,panic:0,enc:-1,won:{},key:null,sourceState:null,sourceStateAt:0,pointHits:0,phase2:false,damageDone:0,finished:false})}
const ghostCrawlerNativeMove=bossMove,ghostCrawlerNativeObserve=raceBossObserve,ghostCrawlerNativeDrive=raceDriveCrawler,ghostCrawlerNativeWatch=cursorWatch,ghostCrawlerNativePanic=spawnScaredInfected,ghostCrawlerNativeDamage=takeDamage,ghostCrawlerNativeHit=bossHit;
function ghostCrawlerRun(){return ghostCrawlerPlan()&&boss&&!boss.dead&&boss.csGhostDirector&&!boss.csGhostDirector.finished?boss.csGhostDirector:null}
function ghostCrawlerAim(e,part){
 if(!e.worldNodes)prepareActor(e);
 if(!e.worldNodes)return null;
 if(!['head','torso'].includes(part)&&!meshes[e.key]?.rig?.bones?.[part])part='torso';
 let world=part==='head'?e.worldNodes.head:weakWorld(e,part);if(!world)return null;
 let xy=project(world),visible=!!xy&&xy[0]>=0&&xy[0]<=view.clientWidth&&xy[1]>=0&&xy[1]<=view.clientHeight;
 return {part,world,xy,visible,ray:norm(sub(world,renderEye))};
}
function ghostCrawlerSetFrame(e,p,r,ms){
 while(r.frame+1<p.frames.length&&p.frames[r.frame+1][0]<=ms)r.frame++;
 const a=p.frames[r.frame],b=p.frames[r.frame+1],enc=p.encounters[a[14]];
 if(r.enc!==a[14]){
  r.enc=a[14];r.key=null;r.pointHits=0;e.chestTimes=[];e.weak.clear();e.weakLayout=null;e.rearFirst=null;e.rearBurst=null;e.rearSeenAt=null;e.rearStopped=false;e.rescueBrokenThrough=false;e.hoverClock=0;e.stall=0;
 }
 if(enc?.phase2&&!r.phase2){
  r.phase2=true;e.phase2=true;r.phaseStarted=true;glitch=1.45;lightning=.9;crawlerCue('phase',6,true);bossObjective('PHASE TWO — STOP THE CHARGE');
 }
 if(r.won[r.enc]&&a[9]===0&&!['hidden','exit','anticipate','warning','drag'].includes(a[6])){
  // The player interrupted before the ghost. Don't resurrect this same attack.
  if(e.state==='exit'&&!e.hidden)ghostCrawlerNativeMove(e,Math.max(0,r.dt||0));
  else {e.hidden=true;e.attacking=false;e.state='hidden'}
  $('turnprompt').classList.add('hidden');return;
 }
 const same=b&&b[6]===a[6]&&b[9]===a[9]&&b[14]===a[14],f=same&&b[0]>a[0]?clamp((ms-a[0])/(b[0]-a[0]),0,1):0;
 const num=i=>a[i]+(same?(b[i]-a[i])*f:0);
 const old=r.sourceState,next=a[6];
 if(old!==next){r.sourceState=next;r.sourceStateAt=a[0];if(next==='rear'){
   e.rearFacing=a[3]/100>baseEye[2];e.rearOriginFacing=cameraTurn.rear;e.rearOriginSerial=cameraTurn.serial;e.rearTurnSerial=null;e.rearReturned=false;e.rearSeenAt=null;e.rearFirst=null;e.rearStopped=false;e.rearWarningAt=elapsed;
   crawlerCue('rear',7,true);$('turnprompt').classList.add('hidden');notice('GHOST COVERING REAR AMBUSH',1.2);
  }else if(['surface','drop','hunt','charge','rescueRush','playerRush','grapple'].includes(next)){
   $('turnprompt').classList.add('hidden');if(next==='surface')crawlerCue(e.phase2?'laugh':'smell',1);if(next==='charge')crawlerCue('roar',3);
  }else if(next==='exit'){if(e.rearBurst)finishRearBurst(e);$('turnprompt').classList.add('hidden')}
 }
 e.x=num(1)/100;e.y=num(2)/100;e.z=num(3)/100;
 let rot=a[4]/100;e.rot=rot+(same?Math.atan2(Math.sin((b[4]-a[4])/100),Math.cos((b[4]-a[4])/100))*f:0);
 e.state=next;e.stateTime=Math.max(0,(ms-r.sourceStateAt)/1000);e.hidden=a[9]===2;e.attacking=!!a[13];e.attack=num(12)/100;
 if(a[7]&&a[7]!==e.motion)setMotion(e,a[7]);
 e.motionTime=num(8)/100;e.walkPhase=num(11)/100;
 // The capture stores position and motion; surface orientation follows the original shed side.
 if(next==='surface')e.roll=e.y>2.8?Math.PI:e.x<0?-Math.PI/2:Math.PI/2;
 else if(next==='drop')e.roll=(e.y>2.0?Math.PI:e.x<0?-Math.PI/2:Math.PI/2)*Math.max(0,1-e.stateTime/.74);
 else if(next!=='exit')e.roll=0;
 e.attackMode=next==='rear'?'rear':next==='surface'?(e.y>2.8?'top':e.x<0?'left':'right'):'front';
 e.dropIntent=!e.phase2?enc?.intent||null:null;
 if(enc?.intent==='victim'){
  let v=victims.find(v=>['entering','exposed','attacked','grapple'].includes(v.phase));
  if(v){e.rescueTarget=e.pickVictim=v.id;if(next==='grapple'&&v.phase==='exposed')v.phase='grapple'}
 }
 const orderedLayout=CSRace.shiftGhost?r.csShiftOrdered?.layouts?.[r.enc]:null;
 if(enc?.phase2&&enc.state!=='rear'&&(orderedLayout?.length||enc.points?.length)&&!e.weakLayout){
  if(orderedLayout?.length){
   // Use captured weak parts for their exact slots. Only missing source
   // slots use a native layout, without changing any known word.
   if([0,1,2].every(i=>typeof orderedLayout[i]==='string'))e.weakLayout=[...orderedLayout].slice(0,3);
   else{const used=new Set(orderedLayout.filter(Boolean));e.weakLayout=Array.from({length:3},(_,i)=>{if(orderedLayout[i])return orderedLayout[i];const part=['torso','head',...weakLimbParts].find(k=>!used.has(k)&&has(e,k))||'torso';used.add(part);return part})}
   e.typingLongPoint=null;
  }else{e.weakLayout=enc.points.slice(0,3);while(e.weakLayout.length<3)e.weakLayout.push(e.weakLayout.includes('torso')?'head':'torso')}
  e.weak.clear();
 }
 // Captured dismemberment is cumulative; never restore a limb the live player removed.
 if(!CSRace.shiftGhost&&Number.isInteger(a[10])&&(e.mask&~a[10])){
  // Use the original sever routine for the recorded root limb (wound cap and
  // detached physics); never add a limb back or modify a live player's hit stats.
  const g=meshes[e.key],parts=g?.rig?.parts||[];
  if(!e.hidden)prepareActor(e);
  for(let i=0;i<parts.length;i++){let k=parts[i],parent=g.rig.bones[k]?.[2];if(!(e.mask&(1<<i))||(a[10]&(1<<i))||parent&&!(a[10]&(1<<parts.indexOf(parent))))continue;
   if(k!=='torso'&&k!=='head'&&e.worldNodes){let w=weakWorld(e,k);if(w)sever(e,k,norm(sub(w,renderEye)))}
  }
  e.mask&=a[10];
 }
 e.flash=Math.max(0,e.flash-(r.dt||0)*4);e.stun=Math.max(0,e.stun-(r.dt||0)*4);e.stumble=Math.max(0,(e.stumble||0)-(r.dt||0));e.poseBlend=Math.max(0,(e.poseBlend||0)-(r.dt||0)*5);
 e.life+=(r.dt||0);e.overdrive=e.phase2&&e.hp<=e.maxHP*.4;
 if(next==='rear')bossObjective(r.key?.completed?'GHOST STOPPED REAR AMBUSH':'GHOST COVERING REAR AMBUSH');
 else if(pointAttackActive(e))bossObjective('HIT POINT '+(nextWeakIndex(e)+1)+' — '+e.weak.size+' / 3');
 else if(chestAttackActive(e))bossObjective('CHEST BURST — '+recentChest(e)+' / 3');
 else if(e.hidden||next==='exit')bossObjective('CONTACT LOST');
 else bossObjective(e.phase2?'THE CRAWLER IS MOVING':'WAIT FOR THE CHEST BURST — SAVE THE CIVILIANS');
 if(!e.hidden)prepareActor(e);
}
raceBossObserve=function(){
 const p=ghostCrawlerPlan(),r=boss?.csGhostDirector;
 if(!p||!r)return ghostCrawlerNativeObserve();if(r.finished){raceBossKey=null;return}
 const enc=p.encounters[r.enc],e=boss;if(!enc||e.dead||e.hidden||r.won[r.enc]){raceBossKey=null;return}
 let type=chestAttackActive(e)?'chest:'+e.state:pointAttackActive(e)?'points':'free:'+e.state;
 if(!r.key){const candidate=enc.sequence||p.hits.find(h=>h.enc===r.enc&&h.key)?.key||'crawler:encounter:'+r.enc;r.key={type,id:candidate,completed:false,hitCount:0,cloneIndex:0}}
 r.key.type=type;raceBossKey=r.key;
 let seq=p.sequences.find(s=>s.enc===r.enc);raceBossStart=elapsed-(r.clock-(seq?seq.ms-seq.time:enc.start))/1000;
};
bossHit=function(e,h){
 let r=ghostCrawlerRun(),old=r?.key?.completed,result=ghostCrawlerNativeHit(e,h);
 if(r&&e===boss&&!raceCloneBoss&&!old&&r.key?.completed){r.won[r.enc]=true;if(e.state==='rear'&&e.rearStopped){finishRearBurst(e);rearInterrupts++;e.interrupts++;hideBoss(e,'burst',true)}}
 return result;
};
function ghostCrawlerStrike(e,p,r,s){
 if(r.won[s.enc]&&s.attacker==='boss')return;
 let attacker=s.attacker==='boss'?e:enemies.find(x=>x.csRaceKey===s.attacker&&!x.dead);
 if(!attacker||attacker.dead)return;
 // Use the original damage and its actual timing, not a blanket invulnerability
 // flag. A live dodge can reduce it further; early interruption prevents it.
 let scale=difficulty==='elite'?1.38:difficulty==='easy'?.75:difficulty==='hard'?1.2:1;
 let amount=s.amount;
 // A verified surviving keyboard source cannot cause a premature live
 // defeat via its matched incoming strike. Never heal; never ignore a
 // recorded hit when there is enough live HP to absorb it.
 if(CSRace.shiftGhost&&Number.isFinite(p.sourceFinalHealth)&&p.sourceFinalHealth>0){
  const floor=Math.min(health,Math.max(1,p.sourceFinalHealth));
  amount=Math.min(amount,Math.max(0,Math.floor(health-floor)));
  if(!(amount>0))return;
 }
 ghostCrawlerNativeDamage(Math.max(0,amount-.0001)/scale,attacker);
}
function ghostCrawlerContact(e,p,r,h){
 if(e.dead)return;
 const won=!!r.won[h.enc];
 if(won&&!CSRace.shiftGhost)return;
 // A live interruption wins the shared attack, not the ghost's private
 // recorded HP ledger. Source contacts remain valid off-camera or hidden.
 const a=won?null:ghostCrawlerAim(e,h.part);if(!a&&!CSRace.shiftGhost)return;
 const prior=e.hp,oldScore=score,oldCritical=critical,oldSceneCritical=sceneLog?.critical;
 raceCloneBoss=true;
 try{
  if(a?.visible){CSRace.flash(a.xy[0],a.xy[1]);spray(a.world,a.ray,true,a.part==='head'?11:7)}
  if(!won){e.flash=.85;e.stun=.07}
  if(CSRace.shiftGhost){
   // Source damage stays independent. A whole accepted point word, unlike
   // an unfinished burst, may win its exact shared slot. It never supplies
   // letters or HP to the live player, and a late slot cannot skip ahead.
   const slot=r.csShiftOrdered?.byHit?.[r.hit-1];
   if(!won&&r.enc===h.enc&&Number.isInteger(slot))shiftGhostCrawlerPoint(e,slot);
   const result=CSGhostEngine.ghostBossDamage(e,p.initial,h.damage);
   r.damageDone+=result.damage;
   if(!won){
    CSRace.bossHit(h.key||'crawler:encounter:'+h.enc,(r.hitNumber=(r.hitNumber||0)+1),h.ms,h.part,result.damage,true);
    sound('impact');
   }
   if(result.terminal){e.hp=0;kill(e,h.part==='head')}
  }else{
   if(h.key.startsWith('points:')&&pointAttackActive(e)&&e.weak.size<3)e.weak.add(nextWeakIndex(e));
   if(chestAttackActive(e)&&a.part==='torso'){e.chestTimes.push(t);e.chestTimes=e.chestTimes.filter(x=>t-x<=1.05)}
   // Mouse ghost mode keeps its original shared damage and interruption rules.
   e.hp=CSGhostEngine.damageHealth(e.hp,h.damage);r.damageDone+=Math.min(Math.max(0,prior),h.damage);
   CSRace.bossHit(h.key||'crawler:encounter:'+h.enc,(r.hitNumber=(r.hitNumber||0)+1),h.ms,h.part,Math.min(Math.max(0,prior),h.damage),true);
   sound('impact');
   if(e.hp<=.00001){kill(e,h.part==='head')}
  }
 }finally{raceCloneBoss=false;score=oldScore;critical=oldCritical;if(sceneLog&&oldSceneCritical!==undefined)sceneLog.critical=oldSceneCritical;updateHUD()}
}
function ghostCrawlerRescue(v,event){
 if(!v||!['waiting','entering','exposed','grapple','attacked'].includes(v.phase))return;
 const saved=event.outcome==='saved',old=score;
 raceCloneRescue=true;
 try{
  if(v.attacker){let a=v.attacker;releaseCivilianAttack(a,v);if(a.civilianTarget===v)a.civilianTarget=null}
  resolveVictim(v,saved,false);
 }finally{raceCloneRescue=false;score=old;updateHUD()}
}
function ghostCrawlerSpawnPanic(e,p,r){
 while(r.panic<p.panic.length&&p.panic[r.panic].ms<=r.clock){
  const n=r.panic,rec=p.panic[n],idx=Number(rec.key.split('panic')[1]);
  // Native spawn and entry path, then apply the confirmed source identity.
  // Spawn order is recorded; no extra random panic wave may be generated.
  e.scaredSpawns=idx;
  const side=Math.sign(rec.x||1),ok=spawn({id:[1,4,2,5][idx%4],x:side*2.45,z:clamp(rec.z,-20.5,-11.8),endX:side*.82,endZ:-5,panic:true});
  if(!ok)return; // blocked entry, retry next active frame without losing its source identity
  const z=enemies.at(-1);z.csRaceKey=rec.key;z.csRaceAt=elapsed;e.scaredSpawns=idx+1;r.panic++;updateHUD();
 }
}
bossMove=function(e,dt){
 const p=ghostCrawlerPlan();if(!p||e.dead||e!==boss)return ghostCrawlerNativeMove(e,dt);
 if(crawlerOpening.active||radioFilm||crawlerOutcome||finale.active||phase!=='play')return;
 const r=ghostCrawlerRuntime(e,p);if(r.finished)return ghostCrawlerNativeMove(e,dt);
 if(CSRace.shiftGhost&&!r.csShiftOrdered){const g=campaignConfig?.ghostRace;r.csShiftOrdered=CSGhostEngine.crawlerOrderedHits(p,g?.wordPlan,g?.phrasePlan)}
 r.dt=dt;r.clock=Math.min(p.finish+100, r.clock+dt*1000);
 if(Number.isFinite(p.activeBase))ghostTurnConsume(r,p.activeBase+r.clock);
 ghostCrawlerSetFrame(e,p,r,r.clock);raceBossObserve();
 // All source event types advance only in active gameplay, including checkpoint
 // timing, source rescues, delayed impacts, and missed attack consequences.
 while(r.civilian<p.civilians.length&&p.civilians[r.civilian].ms<=r.clock){let q=p.civilians[r.civilian++];ghostCrawlerRescue(victims.find(v=>String(v.name).toUpperCase()===q.name),q)}
 ghostCrawlerSpawnPanic(e,p,r);
 while(r.sequence<p.sequences.length&&p.sequences[r.sequence].ms<=r.clock){
  let q=p.sequences[r.sequence++];if(!r.won[q.enc]){CSRace.sequence(q.key,q.time,true,true);e.interrupts++;if(r.enc===q.enc&&r.key)r.key.completed=true;if(q.key.startsWith('chest:rear')){e.rearStopped=true;notice('GHOST STOPPED REAR AMBUSH',1.4)}}
 }
 while(r.damage<p.damage.length&&p.damage[r.damage].ms<=r.clock&&!e.dead&&!crawlerOutcome)ghostCrawlerStrike(e,p,r,p.damage[r.damage++]);
 if(crawlerOutcome||phase!=='play')return;
 while(r.hit<p.hits.length&&p.hits[r.hit].ms<=r.clock&&!e.dead&&!crawlerOutcome)ghostCrawlerContact(e,p,r,p.hits[r.hit++]);
 if(e.dead||crawlerOutcome)return;
 if(r.clock>=p.finish&&r.hit>=p.hits.length){
  // The importer requires a confirmed fatal frame plus a complete damage
  // ledger (0.2 HP sample tolerance). Resolve only that tiny rounding tail.
  if(CSRace.shiftGhost&&p.sourceFinalHealth>0&&Number.isFinite(e.csShiftGhostHp)&&e.csShiftGhostHp<=.200001){
   const oldScore=score,oldCritical=critical,oldSceneCritical=sceneLog?.critical;
   raceCloneBoss=true;
   try{e.csShiftGhostHp=0;e.hp=0;kill(e,p.hits.at(-1)?.part==='head')}
   finally{raceCloneBoss=false;score=oldScore;critical=oldCritical;if(sceneLog&&oldSceneCritical!==undefined)sceneLog.critical=oldSceneCritical;updateHUD()}
   if(e.dead||crawlerOutcome)return;
  }
  // Unverified/incomplete sources retain the native fallback; no fabricated kill.
  r.finished=true;raceBossKey=null;e.hidden=false;goState(e,'hunt');e.phase2=true;e.dropIntent=null;e.weak.clear();e.weakLayout=null;e.attackMode='front';chooseWeakLayout(e);bossObjective('FINISH THE CRAWLER');
 }
};
raceDriveCrawler=function(){if(!ghostCrawlerPlan())return ghostCrawlerNativeDrive()};
cursorWatch=function(dt){if(!ghostCrawlerRun())return ghostCrawlerNativeWatch(dt)};
spawnScaredInfected=function(){if(!ghostCrawlerPlan())return ghostCrawlerNativePanic()};
// Only source-matched enemy encounters are scheduled by the director.
// An unmatched live threat remains dangerous.
let ghostWaveState={stage:0,index:0},ghostWavePlayerKills=new Set();
const ghostWaveNativeKill=kill;
kill=function(e,...args){let live=CSRace.active&&e?.csRaceKey&&!raceCloneKill&&!raceCloneBoss&&!e.dead,r=ghostWaveNativeKill(e,...args);if(live&&e.dead)ghostWavePlayerKills.add(e.csRaceKey);return r};
function ghostWaveAdvance(){
 const p=campaignConfig?.ghostRace?.wavePlan?.[stage];
 if(!CSRace.active||!p||phase!=='play'||radioFilm||crawlerOpening.active||crawlerOutcome||finale.active)return;
 if(ghostWaveState.stage!==stage)ghostWaveState={stage,index:0};
 CSGhostEngine.drain(p.damage,ghostWaveState,'index',elapsed*1000,q=>{
  if(ghostWavePlayerKills.has(q.key))return;
  let e=enemies.find(v=>v.csRaceKey===q.key&&!v.dead);if(!e)return;
  const scale=difficulty==='elite'?1.38:difficulty==='easy'?.75:difficulty==='hard'?1.2:1;
  ghostCrawlerNativeDamage(Math.max(0,q.amount-.0001)/scale,e);
 });
}
takeDamage=function(d,e){
 const p=ghostCrawlerPlan(),r=boss?.csGhostDirector;
 // Source-matched keyboard attacks are driven by the captured timeline even
 // before the first director frame and after its last one. Local camera
 // turns, leans, crouches or a late turn must not introduce another strike.
 if(CSRace.shiftGhost&&p&&stage===3&&(!r||!r.finished||boss?.dead)&&(e===boss||p.enemyKeys.includes(e?.csRaceKey)))return;
 if(p&&r&&!boss.dead&&!r.finished&&(e===boss||p.enemyKeys.includes(e?.csRaceKey)))return;
 let wave=campaignConfig?.ghostRace?.wavePlan?.[stage];
 if(CSRace.active&&wave?.keys.includes(e?.csRaceKey))return;
 let hp=health,result=ghostCrawlerNativeDamage(d,e);
 if(!CSRace.active&&window.CSRecord?.active&&e?.csRaceKey&&hp>health)CR.event('race:incoming',e.csRaceKey,hp-health,Math.round(elapsed*1000));
 return result;
};

// Older source captures without a complete director use the existing active
// stage clock for the display cue only; normal campaigns and replays do nothing.
function ghostS1ClearMovement(){CSGhostEngine.cue('',[],undefined,null,'movement')}
function ghostS1ShowMovement(){
 if(!CSRace.active||phase!=='play'||radioFilm||crawlerOpening.active||crawlerOutcome||finale.active||boss?.dead){ghostS1ClearMovement();return}
 const p=campaignConfig?.ghostRace,track=p?.movementPlan?.tracks?.['S1-'+stage],director=stage===3&&boss?.csGhostDirector,cp=ghostCrawlerPlan();
 const ms=director&&Number.isFinite(cp?.activeBase)?cp.activeBase+director.clock:elapsed*1000;
 CSGhostEngine.cue(p?.movementName,CSGhostEngine.movementCueAt(track,ms),campaignConfig?.prefs?.cloneColor,null,'movement');
}
const ghostTurnNativeTick=tick,ghostTurnNativeReset=reset;
tick=function(dt){
 if(CSRace.active&&stage===3&&phase==='play'&&!radioFilm&&!crawlerOpening.active&&!crawlerOutcome&&!finale.active&&(!ghostCrawlerPlan()||!Number.isFinite(ghostCrawlerPlan().activeBase)))ghostTurnConsume(ghostTurnFallback,elapsed*1000);
 else if(phase!=='play'||radioFilm||crawlerOpening.active||crawlerOutcome||finale.active||boss?.dead)ghostTurnClear();
 ghostWaveAdvance();const result=ghostTurnNativeTick(dt);ghostS1ShowMovement();return result;
};
reset=function(...args){ghostTurnClear();ghostS1ClearMovement();ghostTurnFallback={index:0};ghostWaveState={stage:0,index:0};ghostWavePlayerKills.clear();return ghostTurnNativeReset(...args)};

// Pause/menu paths can stop the tick loop, so clear both independent cues immediately.
const ghostCuePause=pause,ghostCueMenu=goMenu;
pause=function(...args){ghostTurnClear();ghostS1ClearMovement();return ghostCuePause(...args)};
goMenu=function(...args){ghostTurnClear();ghostS1ClearMovement();return ghostCueMenu(...args)};


// V50: make the Stage 1 survivor walk skippable, as well as the existing
// filmed Damsel scene. Uses the same one-second hold and native finale exit
// in both modes. No skip input is captured during combat.
function campaignS1FinaleWalk(){return !!(finale.active&&!finale.done&&!finale.videoActive&&!finale.radioEndActive&&!finale.videoPaused)}
const ghost50HoldPress=campaignS1HoldPress,ghost50UpdateFinale=updateFinale,ghost50UpdateHold=updateCinematicHold,ghost50BeginFinaleVideo=beginFinaleVideo,ghost50DrawFinaleHUD=drawFinaleHUD;
campaignS1HoldPress=function(e,token){
 if(!campaignS1FinaleWalk())return ghost50HoldPress(e,token);
 if(phase!=='play'||bindOpen||!campaignS1SkipToken(token)||e.repeat)return;
 e.preventDefault?.();e.stopImmediatePropagation?.();beginCinematicHold('finale',token,e);
};
updateCinematicHold=function(owner){
 if(owner!=='finale'||!campaignS1FinaleWalk())return ghost50UpdateHold(owner);
 const h=cinematicHold;if(!h||h.owner!==owner)return false;
 if(phase!=='play'||!campaignS1SkipToken(h.token)){clearCinematicHold(owner);return false}
 const q=(skipNow()-h.startedAt)/1000;cinematicHoldVisual(owner,q);
 if(q<1)return false;
 cinematicHold=null;
 if(!beginFinaleVideo())return false;
 return finishFinaleVideo(true);
};
beginFinaleVideo=function(...args){
 // A continuous press made near the end of the in-engine shot remains
 // continuous through the natural cut to video.
 const pending=cinematicHold?.owner==='finale'?cinematicHold:null;
 const ok=ghost50BeginFinaleVideo(...args);
 if(ok&&pending){cinematicHold=pending;cinematicHoldVisual('finale',(skipNow()-pending.startedAt)/1000)}
 return ok;
};
updateFinale=function(dt){
 if(campaignS1FinaleWalk()&&updateCinematicHold('finale'))return;
 return ghost50UpdateFinale(dt);
};
drawFinaleHUD=function(w,h){
 ghost50DrawFinaleHUD(w,h);
 if(!campaignS1FinaleWalk())return;
 const held=cinematicHold?.owner==='finale'?Math.max(0,Math.min(1,(skipNow()-cinematicHold.startedAt)/1000)):0;
 ctx.save();ctx.textAlign='center';ctx.fillStyle='#f1dfb6';ctx.font='700 '+Math.max(13,Math.round(h*.018))+'px Arial';
 ctx.fillText('HOLD '+campaignS1SkipLabel()+' TO SKIP',w*.5,h*.046);
 if(held>0){const width=w*.22;ctx.fillStyle='#483f31';ctx.fillRect(w*.5-width*.5,h*.058,width,3);ctx.fillStyle='#efd28b';ctx.fillRect(w*.5-width*.5,h*.058,width*held,3)}
 ctx.restore();
};
