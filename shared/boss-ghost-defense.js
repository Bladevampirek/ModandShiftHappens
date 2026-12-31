/* Shared ghost defense importer. Uses semantic actions, never live input state. */
(function(root){
'use strict';
const CSGhostEngine=root.CSGhostEngine||(typeof module==='object'&&module.exports?require('./ghost-engine.js'):null);
const actions=['left','right','up','down','crouch','turn'];
const symbols={left:'←',right:'→',up:'↑',down:'↓',crouch:'↓ CROUCH',turn:'↻ TURN',safe:'SAFE ZONE',counter:'COUNTER',dodge:'DODGE'};
const defaults={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Space:'crouch',End:'crouch',PageDown:'crouch',KeyT:'turn',Tab:'turn'};
const coverIds=['01_Beam','02_Beam','03_Beam','04_Beam','05_Beam','06_Barrier','07_Shoulder_Charge'];
function semantic(action,key,bindings){return CSGhostEngine.semantic(action,key,bindings)}
function decode(a){const s=a.strings||[],v=x=>Array.isArray(x)&&x[0]==='s'?s[x[1]]:x;return (a.events||[]).map(e=>[e[0],s[e[1]],...e.slice(2).map(v)])}
function movementEvents(es,bindings,mode,boundLabels=false){
 const byToken=new Map(),out=[];
 // New Behemoth captures log the actual resolved action. Prefer those
 // events over generic raw inputs for the same token in Shift only.
 const explicitTokens=mode==='type'?new Set(es.filter(e=>e[1]==='race:defense-input'&&actions.includes(e[2])).map(e=>e[4]||e[2])):null;
 for(const e of es){
  let token,act,down;
  if(e[1]==='input'){token=e[2];if(explicitTokens?.has(token))continue;act=mode==='type'?CSGhostEngine.shiftInputAction(e[3],token,bindings,'behemoth',boundLabels):semantic(e[3],token,bindings);down=!!e[4]}
  else if(e[1]==='race:defense-input'){act=e[2];token=e[4]||act;down=!!e[3]}
  else continue;
  if(!actions.includes(act))continue;
  const previous=byToken.get(token);if(down){if(previous===act)continue;byToken.set(token,act)}else {if(!previous)continue;byToken.delete(token)}
  if(!down&&[...byToken.values()].includes(act))continue;
  if(down&&[...byToken.values()].filter(x=>x===act).length>1)continue;
  out.push({t:e[0],action:act,down});
 }
 return out;
}
function moveWindow(moves,start,end){
 if(!Number.isFinite(start+end)||end<=start)return [];
 let held=new Set(),rows=[];
 for(const m of moves){if(m.t>=start)break;if(m.down)held.add(m.action);else held.delete(m.action)}
 for(const action of held)rows.push({at:0,action,down:true});
 for(const m of moves){if(m.t<start||m.t>end)continue;rows.push({at:Math.max(0,Math.min(1,(m.t-start)/(end-start))),action:m.action,down:m.down})}
 return rows;
}
function movementAt(track,fraction){const held=new Set();for(const r of track||[]){if(r.at>fraction)break;if(r.down)held.add(r.action);else held.delete(r.action)}return [...held]}
function movementCueAt(track,fraction,windowMs){
 const held=new Set(movementAt(track,fraction)),span=Math.max(1,windowMs||1000);
 for(const q of track||[])if(q.down&&q.at<=fraction&&(fraction-q.at)*span<=650)held.add(q.action);
 return [...held];
}
function behemothPlan(list,report,sourceName,bindings,mode){
 const plan={version:1,sourceName:sourceName||'GHOST',covers:{},attacks:{}};
 const a=(list||[]).find(x=>x.attemptId===report?.recordingId)||[...(list||[])].reverse().find(x=>x.outcome==='victory');
 if(!a||a.outcome!=='victory'||report?.win!==true&&report?.outcome!=='victory')return plan;
 const es=decode(a),moves=movementEvents(es,bindings,mode),ss=a.states||[],S=a.strings||[],cams=a.camera||[];
 const coverFilms=es.filter(e=>e[1]==='film:start'&&(coverIds.includes(e[2])||e[2]==='08_Failed_Dodge'));
 for(const [i,r] of (report.cover||[]).entries()){
  if(!coverIds.includes(r.id))continue;
  const e=coverFilms[i];if(!e||(r.success===true?e[2]!==r.id:e[2]!=='08_Failed_Dodge'))continue;
  // Last uninterrupted cover interval before its own outcome film.
  let k=ss.findLastIndex(q=>q[0]<=e[0]&&S[q[2]]==='cover');if(k<0||e[0]-ss[k][0]>350)continue;
  while(k>0&&S[ss[k-1][2]]==='cover')k--;
  const side=coverIds.indexOf(r.id)%2?'left':'right',track=moveWindow(moves,ss[k][0],e[0]);
  // A successful cover report + matching cinematic is authoritative. Some
  // earlier custom bindings omitted the key event; the camera/cover result did not.
  if(r.success===true&&!movementAt(track,1).includes(side))track.push({at:.78,action:side,down:true});
  track.sort((x,y)=>x.at-y.at);
  plan.covers[r.id]={success:r.success===true,action:side,moves:track};
 }
 const counts={};
 for(const r of report.telemetry?.performance?.attacks||[]){
  const base=r.kind+':'+r.required,key=base+':'+(counts[base]=(counts[base]||0)+1);
  if(!Number.isFinite(r.startMs+r.endMs)||r.endMs<=r.startMs)continue;
  const track=moveWindow(moves,r.startMs,r.endMs);
  let action=null;const charge=r.kind==='charge',crouch=r.motion==='A06'&&r.kind!=='rescue';
  if(r.outcome==='dodged'&&(charge||crouch)){
   const last=cams.filter(q=>q[0]<=r.endMs+35&&q[0]>=r.endMs-400).at(-1),held=movementAt(track,1);
   action=crouch?'crouch':last?.[8]>=780?'right':last?.[8]<=-780?'left':held.includes('right')?'right':held.includes('left')?'left':'dodge';
   if(!held.includes(action))track.push({at:.78,action,down:true});
   track.sort((x,y)=>x.at-y.at);
  }
  // A contact is not necessarily a completed sequence. The recorded hit
  // carries the exact source ring index before the hit, including resets.
  const contactProgress=[];
  let last=null;
  for(const e of es){
   if(e[0]<r.startMs)continue;if(e[0]>r.endMs+100)break;
   if(e[1]==='hit'&&e[3]===r.index&&Number.isInteger(e[4])&&e[4]>=0&&e[4]<r.required)last=e;
   if(e[1]==='race:boss-hit'&&String(e[2]).startsWith(key+':hit:')){
    const n=Number(String(e[2]).slice((key+':hit:').length));
    if(Number.isInteger(n)&&n>=1&&n<=1000&&last&&Math.abs(e[0]-last[0])<=100)contactProgress[n-1]=last[4];
    last=null;
   }
  }
  plan.attacks[key]={kind:r.kind,motion:r.motion,required:r.required,outcome:r.outcome,action,moves:track,contactProgress,damage:r.outcome==='interrupted'?CSGhostEngine.bossDamageFromStates(a,r):null};
 }
 return plan;
}
function coverProtection(plan,id){const q=plan?.covers?.[id];return q?.success===true?q:null}
function attackProtection(plan,atk){const q=plan?.attacks?.[atk?.csRaceKey];if(q?.outcome!=='dodged'||q.kind!==atk.kind||q.required!==atk.seq?.length)return null;if(atk.kind==='charge'&&['left','right','dodge'].includes(q.action))return q;if(atk.id==='A06'&&q.motion==='A06'&&q.action==='crouch')return q;return null}
// Only a real source contact on the current ring can help advance a live
// sequence. Failed source attacks cannot be completed by the ghost alone,
// even if earlier hits or timing resets would otherwise fill the live streak.
function behemothContactAllowed(source,atk,progress,rec,ordinal,verifiedInterruption,liveHits){
 if(!rec)return !!verifiedInterruption;
 if(!Number.isInteger(progress)||progress<0||progress>=atk.seq.length)return false;
 const sourceIndex=source?.contactProgress?.[ordinal-1];
 if(Number.isInteger(sourceIndex)&&sourceIndex!==progress)return false;
 if(rec.text&&rec.text!==atk.seq[progress])return false;
 if(!verifiedInterruption&&progress===atk.seq.length-1&&!(liveHits>0))return false;
 return true;
}
function stage4Calibration(d){
 // Only keep the original calibration inputs required by EvilEngine. Exclude
 // actor geometry, media, other ghost metadata, and the Stage 4 attempt itself.
 const stages=['stage1','stage2','behemoth'];
 return {format:d.format,mode:d.mode,difficulty:d.difficulty,runId:d.runId,calibration:d.calibration,playerName:d.playerName,prefs:{bindings:d.prefs?.bindings},reports:Object.fromEntries(stages.map(s=>[s,d.reports[s]])),recordings:Object.fromEntries(stages.map(s=>[s,(d.recordings?.[s]||[]).map(a=>({version:a.version,attemptId:a.attemptId,outcome:a.outcome,reason:a.reason,durationMs:a.durationMs,events:a.events,strings:a.strings,states:a.states,pointer:a.pointer}))]))};
}
function stage4Plan(source){
 const map=new Map(),waveSafe=new Map(),waveDamage=new Set();let current=null;
 for(const e of source?.events||[]){
  if(e[1]==='damage'&&typeof e[2]==='string'&&/^wave:\d+$/.test(e[2])&&e[3]>0)waveDamage.add(Number(e[2].slice(5)));
  if(e[1]==='wave:result'&&Number.isInteger(e[2]))waveSafe.set(e[2]-1,e[3]===1);
  if(e[1]==='trial:start'){current={id:e[2],kind:e[3],start:e[0],result:false,defense:[],safe:[],failed:false};map.set(e[2],current)}
  else if(current&&e[2]===current.id){
   if(e[1]==='defense'&&actions.includes(e[3]))current.defense.push({ms:e[0],action:e[3],ok:e[4]===1||e[4]===true});
   else if(e[1]==='defense:cue')current.goal=e[3];
   else if(e[1]==='safe:player'&&Number.isFinite(e[3]))current.safe.push({ms:e[0],local:e[3]});
   else if(e[1]==='safe:failed')current.failed=true;
   else if(e[1]==='trial:result'){current.result=true;current=null}
  }
 }
 const post=(source?.events||[]).find(e=>e[1]==='aftercredits:outcome'&&e[2]==='prevented'&&Number.isFinite(e[3])&&e[3]>=0&&e[3]<=2300);
 const postInput=(source?.events||[]).some(e=>e[1]==='post:fire'&&e[2]===1||e[1]==='post:key'&&e[3]===1&&e[4]===3);
 for(const w of source?.waves||[])if(Number.isInteger(w.wave)&&Number.isFinite(w.damage))waveSafe.set(w.wave-1,w.damage===0);
 for(const index of waveDamage)waveSafe.set(index,false);
 return {trials:map,waveSafe,post:post&&postInput?post[3]/1000:null,sourceName:source?.playerName||'GHOST'};
}
function stage4Trial(plan,tr){
 const q=plan?.trials?.get(tr?.id);if(!q?.result||q.kind!==tr.kind||Math.abs(q.start/1000-tr.start)>.65)return null;
 let defense=null,safe=null;
 if(tr.kind==='defense'&&(!q.goal||q.goal===tr.goal)){
  const d=q.defense.find(a=>a.ok&&a.action===tr.goal&&a.ms/1000>=tr.start+(tr.goAt||0)-.025&&a.ms/1000<=tr.start+tr.dur+.025);
  if(d)defense={action:d.action,at:Math.max(0,d.ms/1000-tr.start)};
 }
 if(tr.safeZone&&!q.failed){let d=q.safe.find(a=>a.local>=0&&a.local<=tr.dur*1000+20&&Math.abs(a.ms/1000-tr.start-a.local/1000)<.15);if(d)safe={action:'safe',at:d.local/1000}}
 return {defense,safe};
}
function label(name,list){return String(name||'GHOST').slice(0,24).toUpperCase()+' '+list.map(a=>symbols[a]||a.toUpperCase()).join('  ')}
function cue(name,list,color){return CSGhostEngine.cue(name,list,color)}
const api={actions,semantic,movementEvents,moveWindow,movementAt,movementCueAt,behemothPlan,coverProtection,attackProtection,behemothContactAllowed,stage4Calibration,stage4Plan,stage4Trial,label,cue};
if(typeof module==='object'&&module.exports)module.exports=api;else root.CSBossDefense=api;
})(globalThis);
