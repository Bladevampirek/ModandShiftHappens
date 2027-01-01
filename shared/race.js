/* Shared-target Attack Ghost Race: independent of read-only replay and normal campaigns. */
(()=>{'use strict';
let active=false,shiftMode=false,source=new Map(),awarded=new Set(),counts=fresh(),stage='',fx=null;
let retryStage2Order=null;
let retryIds=new Set(),retryMarkers=[],shownRetries=new Set(),retryNotice=null,retryQueue=[],retryEnabled=false,retryCurrent=null,retryLast=null,retrySpent=0,retryRecap=null;
let civilianPlans={},rescueOwners=new Map();
function fresh(){return {player:0,clone:0,playerMs:0,cloneMs:0,unmatched:0,playerKills:0,cloneKills:0,playerSequences:0,cloneSequences:0,playerBossHits:0,cloneBossHits:0,playerBossDamage:0,cloneBossDamage:0,playerRescues:0,cloneRescues:0,playerRescueMisses:0,cloneRescueMisses:0}}
let legacyFree=[],legacyIndex=0,legacyNext=0;
let phrasePlan=null,phraseName='',wordPlan=null;
let cursorEnabled=false,cursorCanvas=null,cursorProvider=null,cursorFrame=0,cloneColor='#d28aff',lastAim=null,aimPath=[],fxItems=[],actions={},actionPos={};
const validColor=c=>/^#[0-9a-f]{6}$/i.test(c||'');
function configureCursor(rows,enabled,color){cursorEnabled=!!enabled;setColor(color);lastAim=null;aimPath=[];for(let f of fxItems)f.el.remove();fxItems=[];if(cursorCanvas)cursorCanvas.hidden=true}
function setColor(color){if(validColor(color)){cloneColor=color;const hudEl=document.getElementById('attackRaceHud');if(hudEl)hudEl.style.borderColor=color;if(retryNotice){retryNotice.style.color=color;retryNotice.style.borderColor=color}}}
function aimAt(x,y){if(!Number.isFinite(x+y))return;let now=performance.now(),old=lastAim;if(old&&now-old.at>900)aimPath=[];if(!old||Math.hypot(x-old.x,y-old.y)>.5){if(old)aimPath.push([old.x,old.y]);if(aimPath.length>48)aimPath.shift()}lastAim={x,y,at:now}}
// Behemoth's moving word ribbon has z-index 7 and can cover the
// reload subprompt (old z-index 4); small-height CSS could hide it too.
// Give the existing prompt priority only while it is actually asking for
// a reload. Never alter ammo, input bindings, time, or other boss states.
let behemothReloadPrompt=null;
function refreshBehemothReloadPriority(){
 if(typeof fight==='undefined'||typeof bhReloadHint!=='function')return;
 const a=fight,prompt=document.getElementById('prompt');
 if(!prompt)return;
 if(!behemothReloadPrompt){
  behemothReloadPrompt=prompt;
  const style=document.createElement('style');style.id='cs-behemoth-reload-priority';
  style.textContent='#prompt.cs-behemoth-reload-active{z-index:8!important}#prompt.cs-behemoth-reload-active #promptSub{display:inline-block!important;background:#142026!important;color:#ffe0b8!important;border:1px solid #eeac87;padding:7px 12px!important;font-weight:800;box-shadow:0 2px 12px #000b;position:relative;z-index:1}.cs-behemoth-reload-occluded{visibility:hidden!important}';
  document.head.append(style);
 }
 const reloadCard=document.getElementById('promptSub');
 const needs=!!a&&!paused&&!cin&&!a.finished&&a.state!=='death'&&a.state!=='deathFilm'&&(a.reload>0||a.ammo===0||/\bRELOAD(?:ING)?\b/i.test(reloadCard?.textContent||''));
 prompt.classList.toggle('cs-behemoth-reload-active',needs);
 // No second text card should be visible behind the reload message.
 // Keep the original DOM nodes/layout and suppress only actual intersections;
 // they resume immediately when the reload or the overlap ends. Canvas hit
 // rings are untouched and the reload card has a completely opaque backing.
 const rr=needs&&reloadCard?.getBoundingClientRect();
 for(const id of ['typeWordRibbon','notice','promptMain','targetTime']){
  const el=document.getElementById(id);if(!el)continue;
  const r=rr&&!el.hidden&&el.getClientRects?.().length?el.getBoundingClientRect():null;
  const overlap=!!(r&&r.width>0&&r.height>0&&rr.width>0&&rr.height>0&&r.left<rr.right&&r.right>rr.left&&r.top<rr.bottom&&r.bottom>rr.top);
  el.classList.toggle('cs-behemoth-reload-occluded',overlap);
 }
}
function attachCursor(provider){cursorProvider=provider;if(cursorFrame)return;function draw(){cursorFrame=requestAnimationFrame(draw);let v=cursorProvider?.();retryFrame(!!v?.show);if(phrasePlan){try{CSGhostEngine.livePhraseFrame(stage,phrasePlan,phraseName,cloneColor,v)}catch(e){CSGhostEngine.clearPhraseCue();phrasePlan=null;console.warn("Ghost phrase display disabled:",e)}}if((active&&shiftMode)||v?.shiftGhostHud)CSGhostEngine.layoutShiftGhostHud?.(v?.surface,!!(v?.hudShow??v?.show)&&!pausePanelVisible(),v?.hudAvoid);if(stage==='behemoth'||typeof bhReloadHint==='function')refreshBehemothReloadPriority();if(!cursorEnabled||!lastAim||!v?.show||!v.surface||performance.now()-lastAim.at>500){if(cursorCanvas)cursorCanvas.hidden=true;return}
 let bounds=v.surface.getBoundingClientRect(),w=bounds.width,h=bounds.height;if(w<=0||h<=0)return;
 if(!cursorCanvas){cursorCanvas=document.createElement('canvas');cursorCanvas.id='cs-ghost-cursor';cursorCanvas.style.cssText='position:fixed;inset:auto;pointer-events:none;z-index:44;';document.body.append(cursorCanvas)}
 cursorCanvas.hidden=false;cursorCanvas.style.left=bounds.left+'px';cursorCanvas.style.top=bounds.top+'px';cursorCanvas.style.width=w+'px';cursorCanvas.style.height=h+'px';let d=Math.min(2,devicePixelRatio||1);if(cursorCanvas.width!==Math.round(w*d)||cursorCanvas.height!==Math.round(h*d)){cursorCanvas.width=Math.round(w*d);cursorCanvas.height=Math.round(h*d)}
 let ctx=cursorCanvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 let {x,y}=lastAim,px=x,py=y,length=0;
 ctx.lineWidth=2.6;ctx.lineCap='round';ctx.strokeStyle=cloneColor;ctx.shadowColor=cloneColor;ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(x,y);
 for(let j=aimPath.length-1;j>=0&&length<80;j--){let [xx,yy]=aimPath[j],dist=Math.hypot(xx-px,yy-py);if(dist<.01)continue;let cut=Math.min(1,(80-length)/dist);ctx.lineTo(px+(xx-px)*cut,py+(yy-py)*cut);length+=dist*cut;px=xx;py=yy}ctx.stroke();
 ctx.strokeStyle=cloneColor;ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.moveTo(x-10,y);ctx.lineTo(x-4,y);ctx.moveTo(x+4,y);ctx.lineTo(x+10,y);ctx.moveTo(x,y-10);ctx.lineTo(x,y-4);ctx.moveTo(x,y+4);ctx.lineTo(x,y+10);ctx.stroke();
 }cursorFrame=requestAnimationFrame(draw)}
// Peek allows the live target to be aimed at shortly before a recorded shot.
function nextAction(key){return active?actions[key]?.[actionPos[key]||0]||null:null}
function pull(key,ms){let out=[],a;while((a=nextAction(key))&&CSGhostEngine.due(ms,a[0])){actionPos[key]=(actionPos[key]||0)+1;out.push(a)}return out}
function checkpoint(){return {counts:{...counts},awarded:[...awarded],legacyIndex,legacyNext,actionPos:{...actionPos},rescueOwners:[...rescueOwners]}}
function restore(saved){if(!active)return;counts=saved?.counts?{...fresh(),...saved.counts}:fresh();awarded=new Set(saved?.awarded||[]);legacyIndex=saved?.legacyIndex||0;legacyNext=saved?.legacyNext||0;actionPos={...(saved?.actionPos||{})};rescueOwners=new Map(saved?.rescueOwners||[]);lastAim=null;aimPath=[];hud()}

// Stage 3 already loads this shared race adapter. Install only in imported
// Shift ghost mode, after the native boss functions exist. Keep the original
// Behemoth HTML/media, MOD driver, timing, damage and defenses untouched.
let behemothStepInstalled=false;
function installBehemothStepRace(){
 if(behemothStepInstalled||typeof raceDriveBehemoth!=='function')return;
 const native=raceDriveBehemoth;
 raceDriveBehemoth=function(...args){
  const ret=native(...args);
  if(active&&shiftMode&&stage==='behemoth')advanceBehemothGhostWords();
  return ret
 };
 behemothStepInstalled=true
}
function advanceBehemothGhostWords(){
 if(typeof fight==='undefined'||typeof paused==='undefined'||typeof cin==='undefined')return;
 const a=fight;if(!a||paused||cin||a.finished||a.mode!=='type'||a.state!=='attack')return;
 const atk=a.attack;if(!atk||!Array.isArray(atk.words)||!Array.isArray(atk.seq)||!atk.words.length||!atk.csRaceKey)return;
 const k=atk.csRaceKey,required=atk.seq.length,open=atk.open||0;
 const ms=(a.activeTime-atk.csRaceAt+open)*1000;
 if(!Number.isFinite(ms)||ms<open*1000-1)return;
 const record=campaignConfig?.ghostRace?.defensePlan?.attacks?.[k];
 if(record&&(record.kind!==atk.kind||record.required!==required))return;
 if(!atk.csShiftCompletedWords){
  const steps=CSGhostEngine.behemothOrderedSteps(phrasePlan,k,atk.words),known=new Set(steps.map(s=>s.slot));
  // Older source captures can have accepted ring contacts rather than
  // phrase:key rows. In keyboard mode those contacts only fire on a full
  // word. Use an identifiable recorded ring, never a synthetic timer.
  if(typeof ghostBehemothTargetIndex==='function')for(let ordinal=1;ordinal<=required;ordinal++){
   const rec=bossTiming(k,ordinal);if(!rec||!Number.isFinite(rec.ms))continue;
   const slot=ghostBehemothTargetIndex(atk,record,ordinal,rec);
   if(!Number.isInteger(slot)||slot<0||slot>=required||known.has(slot))continue;
   known.add(slot);steps.push({slot,ms:rec.ms+open*1000,word:atk.words[slot],evidence:'contact'});
  }
  atk.csShiftCompletedWords=steps.sort((x,y)=>x.ms-y.ms||x.slot-y.slot);atk.csShiftWordCursor=0;
 }
 const steps=atk.csShiftCompletedWords;
 while(atk.csShiftWordCursor<steps.length&&a.state==='attack'){
  const step=steps[atk.csShiftWordCursor];if(!CSGhostEngine.due(ms,step.ms))break;
  // Already won by live player: consume the late ghost completion, never
  // increment a second time. A future slot cannot skip an unresolved one.
  if(step.slot<a.progress){atk.csShiftWordCursor++;continue}
  if(step.slot>a.progress)break;
  const next=CSGhostEngine.orderedStep(a.progress,step.slot,required);if(next===a.progress)break;
  const terminal=next===required,seq=timing(k);
  // The normal source interruption driver above owns its terminal event.
  // For captures missing that event, only a matching successful report
  // plus an actual completed final word/contact may close the attack.
  if(terminal&&(seq===null&&record?.outcome!=='interrupted'||record&&record.outcome!=='interrupted')){
   atk.csShiftWordCursor++;break;
  }
  // Preserve actual live attempts/errors but never credit the ghost's
  // letters as correct keys, a live hit, or a completed live phrase.
  const tel=a.telemetry;if(tel?.phrase){tel.phrase.complete=false;tel.phrases.push(tel.phrase);tel.phrase=null}
  a.input='';a.locked=false;a.progress=next;
  atk.csShiftWordCursor++;
  if(terminal){
   // Full source last word is the exact success, even when the race event
   // was sampled a few milliseconds later. Use the native ghost commit.
   const when=seq??Math.max(0,step.ms-open*1000);
   if(typeof ghostBehemothCommit==='function')ghostBehemothCommit(atk,record,when);
   break
  }
  if(typeof setNotice==='function')setNotice('GHOST CLEARED TARGET '+next+' / '+required,.6);
  if(typeof refreshTypeRibbon==='function')refreshTypeRibbon();
 }
}

function configure(config,st){if(phrasePlan)CSGhostEngine.clearPhraseCue();phrasePlan=config?.ghostRace?.phrasePlan||null;wordPlan=config?.ghostRace?.wordPlan||null;phraseName=config?.ghostRace?.movementName||'GHOST';stage=st;active=!!config?.ghostRace;shiftMode=config?.mode==='type';CSGhostEngine.configureShiftGhostHud?.(active&&shiftMode,st);source=new Map();awarded=new Set();counts=fresh();for(const r of config?.ghostRace?.events||[]){if(r.length===4&&['kill','sequence','word','boss-hit'].includes(r[0])){let id=r[0]+':'+r[1];if(!source.has(id))source.set(id,{ms:r[2],text:r[3]})}}legacyFree=config?.ghostRace?.legacyFree||[];legacyIndex=0;legacyNext=0;actions=config?.ghostRace?.actions||{};actionPos={};civilianPlans=config?.ghostRace?.civilianPlans||{};rescueOwners=new Map();retryStage2Order=st==='stage2'&&config?.ghostRace?.stage2CheckpointLayout==='v57'?(config.ghostRace.casualRoomCheckpoints?[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,19,16,17,18]:[1,2,20,3,21,4,19,5,6,7]):null;retryIds=new Set(config?.ghostRace?.retryCheckpoints||[]);configureRetries(config?.ghostRace?.retryMarkers||[...retryIds].map((id,i,a)=>({id,index:i+1,total:a.length})),active);configureCursor(null,config?.ghostRace?.showCursor,config?.prefs?.cloneColor);if(active){if(validColor(config?.prefs?.cursorColor)){let style=document.getElementById('cs-race-player-color');if(!style){style=document.createElement('style');style.id='cs-race-player-color';document.head.append(style)}style.textContent='#aim:before,#aim:after,#aim i{background:'+config.prefs.cursorColor+'!important}'}if(shiftMode&&stage==='behemoth')installBehemothStepRace();hud()}}
function hud(){if(!active)return;let e=document.getElementById('attackRaceHud');if(!e){e=document.createElement('div');e.id='attackRaceHud';e.style.cssText='position:fixed;z-index:45;bottom:12px;left:50%;transform:translateX(-50%);background:#101a23df;color:#eee;border:1px solid '+cloneColor+';padding:7px 14px;font:700 13px system-ui;pointer-events:none';document.body.append(e)}e.style.borderColor=cloneColor;e.textContent='ATTACK GHOST · YOU '+counts.player+'  |  CLONE '+counts.clone}
function emit(kind,key,ms,text=''){window.CSRecord?.event('race:'+kind,key,Math.max(0,Math.round(ms)),text)}
function claim(kind,key,who,ms){let id=kind+':'+key;if(!CSGhostEngine.claimOnce(awarded,id))return false;if(!source.has(id)){counts.unmatched++;return false}counts[who]++;counts[who+(kind==='kill'?'Kills':'Sequences')]++;counts[who+'Ms']+=Math.round(ms);emit('claim',key,ms,who);hud();return true}
function word(key,original){if(!active){emit('word',key,0,original);return original}return wordPlan?.words?.[key]||source.get('word:'+key)?.text||original}
function due(key,ms){let r=source.get('kill:'+key);return active&&CSGhostEngine.terminalDue(r,ms,true,awarded.has('kill:'+key))}
function kill(key,ms,byClone){if(!key)return;if(active)claim('kill',key,byClone?'clone':'player',ms);else emit('kill',key,ms)}
function sequence(key,ms,ok,byClone=false){if(!key||!ok)return;if(!active){emit('sequence',key,ms);return}claim('sequence',key,byClone?'clone':'player',ms)}
function timing(key){return active&&!awarded.has('sequence:'+key)?source.get('sequence:'+key)?.ms??null:null}
function bossTiming(key,n){return active?source.get('boss-hit:'+key+':hit:'+n)||null:null}
function bossDamage(damage,byClone=false){if(active)counts[(byClone?'clone':'player')+'BossDamage']+=Math.max(0,damage||0)}
function bossHit(key,n,ms,part,damage,byClone=false){if(!active){if(key)emit('boss-hit',key+':hit:'+n,ms,part);return}let who=byClone?'clone':'player';counts[who+'BossHits']++;counts[who+'BossDamage']+=Math.max(0,damage||0)}
function freeDue(ms){if(!active||legacyIndex>=legacyFree.length||ms<legacyNext)return null;return legacyFree[legacyIndex]}
function freeUsed(ms){legacyIndex++;legacyNext=ms+Math.max(145,Math.min(850,Number(legacyFree[legacyIndex]?.gap)||240))}
function resetBoss(){legacyIndex=0;legacyNext=0;if(active)restore(null)}
function flash(x,y,hit=true,force=false){if((!active&&!force)||!Number.isFinite(x+y))return;let rect=cursorProvider?.()?.surface?.getBoundingClientRect?.();if(rect&&(x<0||y<0||x>rect.width||y>rect.height))return;aimAt(x,y);let el=document.createElement('div');el.style.cssText='position:fixed;pointer-events:none;z-index:43;font:900 30px system-ui;transform:translate(-50%,-50%);';el.style.color=cloneColor;el.style.textShadow='0 0 12px '+cloneColor;el.style.left=(x+(rect?.left||0))+'px';el.style.top=(y+(rect?.top||0))+'px';el.textContent=hit?'⊕':'×';document.body.append(el);let f={el};fxItems.push(f);if(fxItems.length>32)fxItems.shift().el.remove();setTimeout(()=>{el.remove();fxItems=fxItems.filter(q=>q!==f)},260)}
function configureRetries(markers,enabled=true){
 retryEnabled=!!enabled;retryMarkers=(Array.isArray(markers)?markers:[]).filter(q=>Number.isInteger(q.id)&&q.id>=0&&Number.isInteger(q.index)&&q.index>0&&Number.isInteger(q.total)&&q.total>=q.index);
 shownRetries=new Set();retryQueue=[];retryCurrent=null;retryLast=null;retrySpent=0;retryNotice?.remove();retryNotice=null;retryRecap?.remove();retryRecap=null;
}
function showNextRetry(){
 if(retryCurrent||!retryQueue.length||!retryEnabled)return;
 const q=retryQueue.shift(),e=document.createElement('div');retryNotice=e;retryCurrent=q;retrySpent=0;e.id='cs-ghost-retry';
 e.setAttribute('role','status');e.textContent='GHOST RETRY '+q.index+'/'+q.total+' · '+retryLabel(q.id);
 if(q.batch>1){const detail=document.createElement('div');detail.style.cssText='font-size:12px;margin-top:4px;text-align:center;color:inherit';detail.textContent=q.batch+' RETRIES HERE · '+q.first+'–'+q.last+'/'+q.total;e.append(detail)}
 e.style.cssText='position:fixed;z-index:46;top:27%;left:50%;transform:translate(-50%,-50%);padding:12px 22px;background:#151522e8;border:1px solid '+cloneColor+';color:'+cloneColor+';font:800 19px system-ui;letter-spacing:.045em;pointer-events:none;white-space:nowrap;box-shadow:0 4px 24px #0009';
 document.body.append(e);
}
function retryOrder(id){if(!retryStage2Order)return id;if(id===0)return -1;const i=retryStage2Order.indexOf(id);return i<0?Infinity:i}
function retryLabel(id){if(!retryStage2Order)return id?'CHECKPOINT '+id:'STAGE RESTART';if(id===19)return 'S2-27 MID-ROOM';if(id===0)return 'STAGE RESTART';const n=retryStage2Order.filter(q=>q!==19).indexOf(id);return 'CHECKPOINT '+(n<0?id:n+1)}
function checkpointRetry(id){
 if(!retryEnabled||!Number.isInteger(id))return false;
 const newlyReached=retryMarkers.some(q=>q.id===id&&!shownRetries.has(q.index));
 // A resume at a later checkpoint still accounts for preceding source retries.
 for(const prior of [...new Set(retryMarkers.map(q=>q.id))].filter(n=>retryOrder(n)<retryOrder(id)).sort((a,b)=>retryOrder(a)-retryOrder(b)))checkpointRetry(prior);
 const batch=retryMarkers.filter(q=>q.id===id&&!shownRetries.has(q.index));
 if(!batch.length)return newlyReached;
 // Keep every individual retry number; compress dense repeated retries to
 // a bounded ~12s sequence, with the full range on every notice.
 const dwell=batch.length<=5?2000:Math.max(180,Math.min(2000,12000/batch.length));
 for(const q of batch){shownRetries.add(q.index);retryQueue.push({...q,batch:batch.length,first:batch[0].index,last:batch.at(-1).index,dwell})}
 return true;
}
function updateRetryRecap(){
 if(!retryMarkers.length)return;
 const visible=el=>!!el&&!el.hidden&&!el.classList?.contains('hidden')&&!!el.getClientRects?.().length;
 let result=[document.getElementById('results'),document.getElementById('result'),document.getElementById('resultPanel')].find(visible);
 if(!result&&visible(document.getElementById('resultAgain')))result=document.getElementById('dialog');
 if(!visible(result)||result.querySelector?.('#cs-ghost-retry-recap'))return;
 retryRecap?.remove();
 const box=document.createElement('details');box.id='cs-ghost-retry-recap';retryRecap=box;box.style.cssText='margin:10px 0;text-align:left;color:'+cloneColor+';font:600 13px system-ui;';
 const summary=document.createElement('summary');summary.textContent='GHOST RETRIES IN SOURCE STAGE · '+retryMarkers.length+' / '+retryMarkers[0].total;box.append(summary);
 const list=document.createElement('div');list.style.cssText='margin:6px 0;max-height:108px;overflow:auto;line-height:1.5';
 for(const id of [...new Set(retryMarkers.map(q=>q.id))]){
  const line=document.createElement('div');line.textContent=retryLabel(id)+' · '+retryMarkers.filter(q=>q.id===id).map(q=>q.index+'/'+q.total).join(' · ');list.append(line)
 }
 box.append(list);(result.querySelector?.('.panel')||result).append(box);
}
function retryFrame(show){
 if(!retryEnabled)return;
 if(!show)updateRetryRecap();
 const now=performance.now();
 if(!show||pausePanelVisible()){retryLast=null;if(retryNotice)retryNotice.hidden=true;return}
 checkpointRetry(0);
 const dt=retryLast===null?0:Math.max(0,Math.min(100,now-retryLast));retryLast=now;
 if(retryNotice)retryNotice.hidden=false;
 if(retryCurrent){retrySpent+=dt;if(retrySpent>=retryCurrent.dwell){retryNotice?.remove();retryNotice=null;retryCurrent=null}}
 showNextRetry();
}
function civilianPlan(key){return active&&Object.prototype.hasOwnProperty.call(civilianPlans,key)?civilianPlans[key]:null}
function claimRescue(key,byClone,allowUnmatched=false){
 if(!active||!key||!allowUnmatched&&!civilianPlan(key)||rescueOwners.has(key))return false;
 let who=byClone?'clone':'player',other=byClone?'player':'clone';rescueOwners.set(key,who);
 counts[who+'Rescues']++;counts[other+'RescueMisses']++;hud();return true
}
function forfeitRescue(key){
 if(!active)return;let who=rescueOwners.get(key);if(!who)return;
 let other=who==='clone'?'player':'clone';rescueOwners.delete(key);
 counts[who+'Rescues']=Math.max(0,counts[who+'Rescues']-1);counts[other+'RescueMisses']=Math.max(0,counts[other+'RescueMisses']-1);hud();
}
function summary(){return {...counts}}
// Optional typing UI is exclusive to the visible pause panel. No interception
// during combat or menu dialogs. Existing Escape/mouse/control binding paths
// stay intact, and a word that is a prefix of another waits for Enter.
let pauseBuffer='',pauseLast=0,pauseOwner=null;
function pausePanelVisible(){
 for(const el of [document.getElementById('pausePanel'),document.querySelector?.('.stage-pause-overlay'),document.getElementById('pause')]){
  if(el&&el.tagName!=='BUTTON'&&!el.hidden&&!el.classList?.contains('hidden')&&el.getClientRects?.().length)return el;
 }
 return null;
}
function pauseClear(){pauseBuffer='';pauseLast=0;if(pauseOwner){for(const b of pauseOwner.querySelectorAll('button'))b.classList.remove('campaignMatched');const hint=pauseOwner.querySelector('.cs-pause-command');if(hint)hint.textContent='Type an option or click it.'}pauseOwner=null}
window.addEventListener?.('pointerdown',e=>{if(pauseOwner&&!pauseOwner.contains(e.target))pauseClear();else if(pauseOwner&&e.target.closest?.('button'))pauseClear()},true);
window.addEventListener?.('keydown',e=>{
 const panel=pausePanelVisible();if(!panel){if(pauseOwner)pauseClear();return}
 if(e.code==='Escape'){pauseClear();return}
 if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const key=e.key?.toUpperCase(),isEnter=e.code==='Enter',isBack=e.code==='Backspace';
 if(!isEnter&&!isBack&&(!key||key.length!==1||!/[A-Z0-9 ]/.test(key)))return;
 const now=Date.now();if(panel!==pauseOwner||now-pauseLast>3500)pauseClear();pauseOwner=panel;pauseLast=now;
 const items=[...panel.querySelectorAll('button')].filter(b=>!b.disabled&&!b.hidden&&!b.classList.contains('hidden')&&b.getClientRects().length);
 const name=b=>b.textContent.trim().toUpperCase().replace(/\s+/g,' ');
 e.preventDefault();e.stopImmediatePropagation();
 if(isEnter){let b=items.find(b=>name(b)===pauseBuffer)||(!pauseBuffer&&items.find(b=>name(b)==='RESUME'));if(b){pauseClear();b.click()}return}
 if(isBack)pauseBuffer=pauseBuffer.slice(0,-1);
 else {pauseBuffer+=key;if(!items.some(b=>name(b).startsWith(pauseBuffer)))pauseBuffer=items.some(b=>name(b).startsWith(key))?key:''}
 const matches=items.filter(b=>pauseBuffer&&name(b).startsWith(pauseBuffer));for(const b of items)b.classList.toggle('campaignMatched',matches.includes(b));
 let exact=matches.find(b=>name(b)===pauseBuffer);
 if(exact&&matches.length===1){pauseClear();exact.click();return}
 let hint=panel.querySelector('.cs-pause-command');if(!hint){hint=document.createElement('p');hint.className='cs-pause-command';hint.style.cssText='font-size:12px;letter-spacing:.05em;opacity:.8;margin:8px 0 0';(panel.querySelector('.panel')||panel.firstElementChild||panel).append(hint)}
 hint.textContent=pauseBuffer?'TYPED: '+pauseBuffer+(exact?' · ENTER TO CONFIRM':''):'Type an option or click it.';
},true);
window.CSRace={configure,configureCursor,attachCursor,setColor,aimAt,nextAction,pull,checkpoint,restore,due,kill,sequence,timing,bossTiming,bossHit,bossDamage,freeDue,freeUsed,resetBoss,word,flash,checkpointRetry,configureRetries,civilianPlan,claimRescue,forfeitRescue,summary,get active(){return active},get shiftGhost(){return active&&shiftMode}};
})();
