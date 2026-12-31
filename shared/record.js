/* Combative capture v2. In-game input only; no external services. */
(()=>{'use strict';
const Q=(v,s=1000)=>Number.isFinite(v)?Math.round(v*s):0;
let targetSeen=new Map(),lastTargetSample=0,lastLabels=null,lastRings=null,trackedRing=null;
let adapter=null, attempt=null, serial=0, base=0, liveAt=0, lastPointer=0, prevP=null, prevCam=null, prevState=null, lastSample=0,idMap=new WeakMap(),keys=new Map(),pointer=[2048,2048],seed=1,dirty=false,lastFlush=0,send=null;
const tracks=['strings','entityMeta','pointer','camera','states','actorFrames','events'];let offsets={},seq=0,prevActors=new Map(),stringIds=new Map();
const same=(a,b)=>!!a&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const stamp=()=>Math.max(0,Math.round(performance.now()-base)), text=v=>String(v??'').slice(0,160);
function begin(stage,seedValue,reason='start'){
 if(attempt)finish('restarted');
 targetSeen.clear();lastTargetSample=0;lastLabels=null;lastRings=null;trackedRing=null;base=performance.now();liveAt=lastPointer=lastSample=lastFlush=0;prevP=prevCam=prevState=null;keys=new Map();idMap=new WeakMap();prevActors=new Map();stringIds=new Map();offsets=Object.fromEntries(tracks.map(k=>[k,0]));seq=0;serial=0;seed=seedValue>>>0||1;
 attempt={version:4,actorFrameMode:'delta-v1',stage,attemptId:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),seed,reason,startedAt:new Date().toISOString(),durationMs:0,strings:[],entityMeta:[],pointer:[],camera:[],states:[],actorFrames:[],events:[],clock:{unit:'ms',pointerScale:4095,worldScale:1000,angleScale:1000,actorScale:100}};
 dirty=true;event('attempt:start',reason,seed);recordAspect();
}
function recordAspect(){if(!attempt)return;let view=document.getElementById('world'),w=view?.clientWidth||innerWidth,h=view?.clientHeight||innerHeight;if(w>0&&h>0)event('viewport:aspect',Q(w/h,1000))}
window.addEventListener('resize',recordAspect);
function intern(v){if(!attempt)return -1;v=text(v);let i=stringIds.get(v);if(i===undefined){i=attempt.strings.length;attempt.strings.push(v);stringIds.set(v,i)}return i}
function eid(e,kind='enemy'){
 if(!attempt||!e||typeof e!=='object')return 0;
 if(idMap.has(e))return idMap.get(e);
 const id=++serial;idMap.set(e,id);attempt.entityMeta.push([id,intern(kind),intern(e.name||e.key||e.id||kind),intern(e.key||e.kind||''),Q(e.h||1.8,100)]);return id
}
function event(type,...args){if(!attempt)return;let ms=stamp();attempt.events.push([ms,intern(type),...args.map(a=>typeof a==='string'?['s',intern(a)]:a??null)]);dirty=true;if(send&&(type==='shot'||type==='typed'&&args[2]===true)){send('achievementInput',{stage:attempt.stage,attempt:attempt.attemptId,ms,kind:type,ok:type==='typed'&&args[2]===true})}if(type==='shot'){const active=attempt;queueMicrotask(()=>{if(attempt===active)sample(true)})}}
function sample(force=false){
 if(!attempt||!adapter)return;const t=stamp();
 // Do not build a world snapshot on pointer-only frames.
 let v=null, pAim=null;
 if(force||t-lastPointer>=16){
  try{pAim=adapter.aim?.();if(!pAim&&!adapter.aim){v=adapter.snapshot();pAim=v?.aim}}catch{}
  let p=pAim?[Q(pAim.x,4095),Q(pAim.y,4095)]:pointer;
  p=p.map(x=>Math.max(0,Math.min(4095,x)));
  if(force||!prevP||p[0]!==prevP[0]||p[1]!==prevP[1]||t-lastPointer>=240){attempt.pointer.push([t,p[0],p[1]]);prevP=p;lastPointer=t;dirty=true}
 }
 if(!force&&t-lastSample<66)return;lastSample=t;
 if(!v){try{v=adapter.snapshot()}catch{return}}if(!v)return;
 if(adapter.targets&&t-lastTargetSample>=100){lastTargetSample=t;try{let candidates=adapter.targets()||[],now=new Set();let rings=candidates.filter(q=>q.quality==='visible ring').map(q=>[Q(q.x,4095),Q(q.y,4095),Q(q.r,4095)]),rk=JSON.stringify(rings);if(rk!==lastRings){event('render:rings',rings);lastRings=rk}for(let q of candidates){if(!q||!q.id||!Number.isFinite(q.x)||q.x<0||q.x>1||q.y<0||q.y>1)continue;now.add(q.id);if(!targetSeen.has(q.id)){targetSeen.set(q.id,t);event('target:visible',String(q.id),Q(q.x,4095),Q(q.y,4095),Q(q.r,4095))}}for(let key of targetSeen.keys())if(!now.has(key)){targetSeen.delete(key);event("target:hidden",String(key))}}catch{}}
 if(adapter.bossTrack){try{let ring=adapter.bossTrack();if(ring&&Number.isFinite(ring.x+ring.y+ring.r)&&ring.id&&ring.r>0){let id=String(ring.id);if(trackedRing&&trackedRing!==id)event('track:end',trackedRing);trackedRing=id;event('track:ring',id,Q(ring.x,4095),Q(ring.y,4095),Q(ring.r,4095),Q(ring.aspect||16/9,1000))}else if(trackedRing){event('track:end',trackedRing);trackedRing=null}}catch{}}
 if(adapter.labels){try{let rows=adapter.labels().map(q=>[intern(q.text),Q(q.x,4095),Q(q.y,4095),Math.round(q.progress||0)]);let key=JSON.stringify(rows);if(key!==lastLabels){event('render:labels',rows);lastLabels=key}}catch{}}
 const eye=v.eye||[0,1.7,0],at=v.at||[0,1.2,-5],cam=[...eye.map(x=>Q(x)),...at.map(x=>Q(x)),Q(v.fov||1.1),Q(v.lean||0),Q(v.crouch||0)];
 if(force||!prevCam||cam.some((x,i)=>x!==prevCam[i])){attempt.camera.push([t,...cam]);prevCam=cam}
 const state=[intern(v.scene),intern(v.status),Q(v.active,1000),Math.round(v.health||0),Math.round(v.ammo||0),Math.round(v.shots||0),Math.round(v.hits||0),Math.round(v.kills||0),Math.round(v.saved||0),Math.round(v.lost||0),Q(v.bossHP||0,100),intern(v.film||''),Q(v.filmTime||0),Number(v.seed)>>>0];
 if(force||!prevState||state.some((x,i)=>x!==prevState[i])){attempt.states.push([t,...state]);prevState=state}
 // Sparse change frames; stationary actors and corpses are emitted only on transition.
 const next=new Map(),changes=[];
 for(const item of v.actors||[]){if(!item?.e)continue;const {e,kind}=item,id=eid(e,kind);if(next.has(id))continue;const old=prevActors.get(id);
  // A settled corpse is immutable until removed; keep the same row, avoiding per-frame allocation.
  const x=Q(e.x??e.pos?.[0]??e.p?.[0]??0,100),y=Q(e.y??e.pos?.[1]??e.p?.[1]??0,100),z=Q(e.z??e.pos?.[2]??e.p?.[2]??0,100),rot=Q(e.rot??e.yaw??0,100),hp=Q(e.hp??e.health??0,10),phase=intern(e.phase||e.state||''),motion=intern(e.motion||'');
  const settled=e.dead&&old?.[9]===1&&(e.death===undefined||e.death>1.6)&&old[1]===x&&old[2]===y&&old[3]===z&&old[4]===rot&&old[5]===hp&&old[6]===phase&&old[7]===motion;
  const row=settled?old:[id,x,y,z,rot,hp,phase,motion,Q(e.motionTime??e.mt??e.walkPhase??0,100),e.dead?1:e.hidden?2:0,Number.isFinite(e.mask)?e.mask:null,Q(e.walkPhase??0,100),e.variant??0,Q(e.attack??0,100),Q(e.stun??0,100),Q(e.widthScale??1,100),Q(e.depthScale??1,100),Q(e.yscale??1,100),e.attacking?1:0];
  next.set(id,row);if(!same(old,row))changes.push(row)
 }
 for(const id of prevActors.keys())if(!next.has(id))changes.push([id]);
 if(changes.length||!attempt.actorFrames.length)attempt.actorFrames.push([t,...changes]);
 prevActors=next;
 attempt.durationMs=t;dirty=true;if(send&&t-liveAt>=500){liveAt=t;send('live',{stage:attempt.stage,state:[t,...state]})}
}
function flush(){if(!attempt||!send||!dirty)return;
 const delta={},starts={};for(const k of tracks){starts[k]=offsets[k];delta[k]=attempt[k].slice(offsets[k])}
 const header={version:attempt.version,actorFrameMode:attempt.actorFrameMode,stage:attempt.stage,attemptId:attempt.attemptId,seed:attempt.seed,reason:attempt.reason,startedAt:attempt.startedAt,durationMs:attempt.durationMs,clock:attempt.clock,outcome:attempt.outcome};
 try{send('captureDelta',{stage:attempt.stage,packet:{header,starts,delta,seq}});for(const k of tracks)offsets[k]=attempt[k].length;seq++;dirty=false;lastFlush=stamp()}catch{}
}
function finish(outcome='finished'){if(!attempt)return null;sample(true);event('attempt:end',outcome);attempt.durationMs=stamp();attempt.outcome=outcome;flush();let out=attempt;attempt=null;keys.clear();return out}
function input(e,down,mouse=false){
 if(!attempt||!adapter)return;let key=mouse?'Mouse'+e.button:e.code;
 if(!key||e.repeat||e.isComposing||(!mouse&&(e.ctrlKey||e.metaKey||e.altKey)))return;
 if(e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
 // Releases are always observed, even if a cutscene/overlay changed state.
 if(down&&!adapter.inputActive())return;
 if(down&&e.target?.closest?.('button')&&mouse)return;
 if(down){if(keys.has(key))return;let action=adapter.action(key)||((adapter.mode()==='type'&&/^Key[A-Z]$/.test(key))?'typing':'unmapped');if(action==='unmapped'&&!/^Arrow|^Space$|^End$|^Enter$|^Escape$|^Mouse/.test(key))return;keys.set(key,action);event('input',key,action,1)}
 else if(keys.has(key)){event('input',key,keys.get(key),0);keys.delete(key)}
}
window.addEventListener('keydown',e=>input(e,true),true);window.addEventListener('keyup',e=>input(e,false),true);
window.addEventListener('pointerdown',e=>input(e,true,true),true);window.addEventListener('pointerup',e=>input(e,false,true),true);window.addEventListener('pointercancel',()=>release(),true);
function release(){for(let [k,a] of keys)event('input',k,a,0);keys.clear()}
window.addEventListener('blur',release,true);
window.addEventListener('contextmenu',e=>e.preventDefault(),true);
window.addEventListener('pointermove',e=>{pointer=[Q(e.clientX/Math.max(1,innerWidth),4095),Q(e.clientY/Math.max(1,innerHeight),4095)]},true);
function loop(ms){if(attempt){sample();if(stamp()-lastFlush>=10000)flush()}requestAnimationFrame(loop)}
requestAnimationFrame(loop);
window.CSRecord={targetShot(n,q){if(!attempt||!q||!Number.isFinite(q.x+q.y+q.r))return;let seen=targetSeen.get(q.id);event('target:shot',n,Q(q.x,4095),Q(q.y,4095),Q(q.r,4095),String(q.id),seen==null?null:stamp()-seen,q.quality||'model projection')},attach(a,s){adapter=a;send=s},begin,finish,event,eid,flush,sample,get active(){return !!attempt},get current(){return attempt},get seed(){return seed},export(){return attempt}};
})();
