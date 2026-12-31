/* V32: room-scoped ghost encounter outcomes and defensive movement cues.
   Never drive the live input keys or camera. Only verified complete source
   rooms use recorded incoming damage; unmatched enemies retain native damage. */
function ghostS2Room(){
 if(!CSRace.active||!stageStarted||mode!=='play'||paused||transitioning||stageFilm)return null;
 let p=campaignConfig?.ghostRace?.stage2Plan;
 if(p?.version!==1)return null;
 let room=p.rooms?.[scene.id];
 if(!room||room.targets.length!==enemies.length||!enemies.every(e=>room.targets.some(q=>q.key===raceEnemyKey(e))))return null;
 return room;
}
function ghostS2Target(e){let p=ghostS2Room();return p?.targets.find(q=>q.key===raceEnemyKey(e))}
function ghostS2DisarmKey(key){return CSRace.active&&campaignConfig?.ghostRace?.stage2Disarms?.some(q=>q.key===key)}
let ghostS2Runtime=null,ghostS2Cue=null;
const ghostS2NativeTransition=tickTransition,ghostS2NativeFilm=stageFilmStart;
tickTransition=function(...args){ghostS2ClearCue();return ghostS2NativeTransition(...args)};
stageFilmStart=function(...args){let r=ghostS2NativeFilm(...args);if(r)ghostS2ClearCue();return r};
const ghostS2NativeDamage=damagePlayer,ghostS2NativeKill=killEnemy,ghostS2NativeDisarm=stageDisarm,ghostS2NativeShots=raceStage2Shots,ghostS2NativeSetup=setupRoom,ghostS2NativeApply=applyHit;
let ghostS2ApplyingPlayer=false;
function ghostS2ClearCue(){CSGhostEngine.cue('',[],undefined,null,'movement');ghostS2Cue=null}
function ghostS2Reset(){ghostS2Runtime=null;ghostS2ClearCue()}
setupRoom=function(...args){ghostS2Reset();return ghostS2NativeSetup(...args)};
function ghostS2GetRoomState(p){
 if(!ghostS2Runtime||ghostS2Runtime.scene!==scene.id||clock+0.08<ghostS2Runtime.lastClock){
  ghostS2Runtime={scene:scene.id,damage:0,movement:0,held:new Set(),lastClock:clock,lastNotice:-1000,lastMove:[],lastMoveAt:-1000,liveDodges:[]};
 }
 ghostS2Runtime.lastClock=clock;return ghostS2Runtime;
}
function ghostS2ShowMovement(p,r){
 let track=p.moves||[],ms=clock*1000;
 while(r.movement<track.length&&track[r.movement].ms<=ms+0.01){
  let q=track[r.movement++];if(q.down){r.held.add(q.action);r.lastMoveAt=ms}else r.held.delete(q.action);
 }
 if(r.held.size){r.lastMove=[...r.held];r.lastMoveAt=ms}
 let show=r.held.size?[...r.held]:ms-r.lastMoveAt<450?r.lastMove:[];
 if(!show.length){ghostS2ClearCue();return}
 ghostS2Cue=CSGhostEngine.cue(campaignConfig?.ghostRace?.stage2Plan?.sourceName,show,campaignConfig?.prefs?.cloneColor,null,'movement');
}
// Source defense is independent of camera position, not global invulnerability.
// The original actual damage is replayed below; other live enemies are dangerous.
damagePlayer=function(e,amount,channel='melee'){
 let p=ghostS2Room(),q=e&&p?.targets.find(q=>q.key===raceEnemyKey(e));
 if(!q)return ghostS2NativeDamage(e,amount,channel);
 let r=ghostS2GetRoomState(p),ms=clock*1000;
 if((channel==='projectile'||channel==='arcade-shot')&&!p.damage.some(a=>a.key===q.key&&a.channel===channel&&Math.abs(a.ms-ms)<320)&&ms-r.lastNotice>700){r.lastNotice=ms;notice(channel==='projectile'?'GHOST EVADED PROJECTILE':'GHOST EVADED SHOT',.65)}
 return false;
};
function ghostS2MarkLiveDodge(e,channel){let p=ghostS2Room();if(!p||!e)return;let r=ghostS2GetRoomState(p);r.liveDodges.push({key:raceEnemyKey(e),channel,ms:clock*1000,used:false})}
function ghostS2DamageAt(p,r){
 let ms=clock*1000;
 CSGhostEngine.drain(p.damage,r,'damage',ms,q=>{
  let e=enemies.find(x=>raceEnemyKey(x)===q.key);
  // A live player who actually eliminated or disarmed this threat earlier
  // earns the protection. A shot already thrown by the recorded ghost still
  // follows its original outcome even if that ghost has since killed its owner.
  if(!e||e.dead&&e.csRaceKiller==='player')return;
  let dodge=r.liveDodges.find(d=>!d.used&&d.key===q.key&&d.channel===q.channel&&Math.abs(d.ms-q.ms)<=320);if(dodge){dodge.used=true;return}
  logEvent(e,'player',q.channel);health=CSGhostEngine.incoming(health,q.amount);hurt=1;notice(health<=0?'LIFE LOST':'YOU WERE HIT',.7);updateUI();
 });
}
function ghostS2FinishDisarm(e,ray){
 if(e.dead)return;
 if(!e.worldNodes)prepareActor(e);
 let part=has(e,'rightforearm')?'rightforearm':has(e,'righthand')?'righthand':null;
 if(part&&e.worldNodes)sever(e,part,ray||[0,0,-1]);
 stageDisarm(e);
}
// Keep confirmed source neutralization times, even if live pose differences
// make one of the ghost's earlier limb contacts stronger than in the recording.
killEnemy=function(e,ray,part){
 let q=ghostS2Target(e);
 if(raceCloneKill&&q&&!e.dead){
  if(clock*1000+.5<q.ms){e.hp=Math.max(.01,e.hp);return}
  if(q.disarm)return ghostS2FinishDisarm(e,ray);
 }
 return ghostS2NativeKill(e,ray,part);
};
// Legacy captures only recorded the final disarm in the room actions.
// Future native captures record the actual neutralization as a race event as well.
stageDisarm=function(e){
 if(!e||e.dead)return ghostS2NativeDisarm(e);
 let q=ghostS2Target(e),clone=!!(raceCloneKill||e.csGhostDeferredDisarm&&!ghostS2ApplyingPlayer);
 if(clone&&q&&clock*1000+.5<q.ms){e.csGhostDeferredDisarm=true;return}
 let prior=raceNativeRescuer,key=raceEnemyKey(e);if(CSRace.active){e.csRaceKiller=clone?'clone':'player';raceNativeRescuer=e.csRaceKiller}
 let result;
 try{result=ghostS2NativeDisarm(e)}finally{raceNativeRescuer=prior}
 if(e.dead){
  if(CSRace.active)raceLastRoomKill={room:scene.id,who:e.csRaceKiller};
  else if(CR.active)CR.event('eliminate',CR.eid(e),e.name||e.key,shots);
  CSRace.kill(key,clock*1000,clone);e.csGhostDeferredDisarm=false;
 }
 return result;
};
applyHit=function(h,...args){
 let prev=ghostS2ApplyingPlayer;ghostS2ApplyingPlayer=!raceCloneKill&&!!h?.picked;
 try{return ghostS2NativeApply(h,...args)}finally{ghostS2ApplyingPlayer=prev}
};
raceStage2Shots=function(){
 let p=ghostS2Room();
 if(p){let r=ghostS2GetRoomState(p);ghostS2DamageAt(p,r);if(health<=0){ghostS2ClearCue();return}}
 const gp=campaignConfig?.ghostRace;
 if(CSRace.active&&stageStarted&&mode==='play'&&!paused&&!transitioning&&!stageFilm){
  if(gp?.movementPlan?.version===1){
   const show=CSGhostEngine.movementCueAt(gp.movementPlan.tracks?.[scene.id],clock*1000);
   ghostS2Cue=CSGhostEngine.cue(gp.movementName,show,campaignConfig?.prefs?.cloneColor,null,'movement');
  }else if(p)ghostS2ShowMovement(p,ghostS2GetRoomState(p));else ghostS2ClearCue();
 }else ghostS2ClearCue();
 return ghostS2NativeShots();
};
