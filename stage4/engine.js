/* Evil Genius — profile and challenge generator. No network dependencies. */
(function(root){
'use strict';
const STAGES=['stage1','stage2','behemoth'];
const timing=typeof module==='object'&&module.exports?require('./timings.js'):root.EvilTiming;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), num=(v,def=0)=>Number.isFinite(+v)?+v:def;
const median=(a,def)=>{const b=a.filter(Number.isFinite).sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:def};
function seedOf(s){let v=2166136261;for(const c of String(s)){v^=c.charCodeAt(0);v=Math.imul(v,16777619)}return v>>>0}
function rng(seed){return()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296}}
function pick(a,r){return a[Math.min(a.length-1,Math.floor(r()*a.length))]}
function decode(a,v){return Array.isArray(v)&&v[0]==='s'?a.strings[v[1]]:v}
function attemptFor(d,st){const a=d.recordings?.[st]||[],id=d.reports?.[st]?.recordingId;return a.find(v=>v.attemptId===id)||[...a].reverse().find(v=>v.outcome==='victory')||a.at(-1)}
function normAction(v){return v==='down'?'crouch':v}
function stateAt(a,t){let ar=a?.states||[];if(!ar.length)return null;let l=0,h=ar.length-1;while(l<h){let m=(l+h+1)>>1;if(ar[m][0]<=t)l=m;else h=m-1}return ar[l]}
function pointerAt(a,t){let p=a?.pointer||[];if(!p.length)return null;let l=0,h=p.length-1;while(l<h){let m=(l+h+1)>>1;if(p[m][0]<=t)l=m;else h=m-1}let x=p[l],y=p[Math.min(l+1,p.length-1)];let f=y[0]===x[0]?0:clamp((t-x[0])/(y[0]-x[0]),0,1);return [(x[1]+(y[1]-x[1])*f)/4095,(x[2]+(y[2]-x[2])*f)/4095]}
// Complete, contiguous recorded targets; never clip a character count out of a word.
function completeReloadGroups(a){
 const rows=a.events.map(e=>[e[0],a.strings[e[1]],...e.slice(2).map(v=>decode(a,v))]);
 const keys=rows.filter(e=>e[1]==='phrase:key'&&typeof e[3]==='string'&&Number.isInteger(e[4])&&e[4]>=0&&e[4]<e[3].length).map(e=>({t:e[0],id:String(e[2]),text:e[3],index:e[4],expected:e[3][e[4]],key:String(e[5]),ok:!!e[6]})).sort((a,b)=>a.t-b.t);
 let groups=[],g=null;
 for(const k of keys){
  if(!g||g.id!==k.id||g.text!==k.text||g.done){g={id:k.id,text:k.text,keys:[],next:0,valid:k.text.trim()===k.text&&/^[A-Za-z0-9 .,!?;:'"()\-]+$/.test(k.text)&&/[A-Za-z]/.test(k.text),done:false};groups.push(g)}
  if(k.index!==g.next)g.valid=false;
  g.keys.push(k);
  if(k.ok){g.next++;if(g.next===g.text.length)g.done=true}
 }
 return {rows,groups};
}
function wholeReloadSamples(d){
 let out=[];
 for(const stage of STAGES)for(const [attemptIndex,a] of (d.recordings?.[stage]||[]).entries()){
  if(!Array.isArray(a.events)||!Array.isArray(a.strings))continue;
  const {rows,groups}=completeReloadGroups(a),refill=stage==='behemoth'?.92:.76;
  const instantaneous=rows.filter(e=>e[1]==='reload:instant');
  const accepted=instantaneous.map(e=>({at:e[0],refill:0}));
  for(const e of rows.filter(e=>e[1]==='input'&&e[3]==='reload'&&e[4]===1)){
   const at=e[0];if(instantaneous.some(v=>Math.abs(v[0]-at)<80))continue;
   const before=stateAt(a,at);if(!before||before[5]>=8||a.strings[before[12]])continue;
   const after=(a.states||[]).find(q=>q[0]>at&&q[0]<=at+(refill+.45)*1000&&q[1]===before[1]&&q[5]===8&&!a.strings[q[12]]);
   if(after)accepted.push({at,refill});
  }
  for(const {at,refill} of accepted){
   // Find the actual neighboring targets, even if an incomplete target makes
   // the sample unusable. Never skip over a failed target to invent a match.
   const before=groups.findLast(g=>g.keys[0].t<at),after=groups.find(g=>g.keys.at(-1).t>=at);
   if(!before?.done||!before.valid||!after?.done||!after.valid)continue;
   const between=before!==after;
   let left=before.keys.filter(k=>k.t<at),right=after.keys.filter(k=>k.t>=at);
   if(!left.length||!right.length||!left.some(k=>k.ok)||!right.some(k=>k.ok))continue;
   if(at-left.at(-1).t>8000||right[0].t-at>8000||right[0].t-at<refill*1000-35)continue;
   if(accepted.some(v=>v.at!==at&&v.at>left[0].t&&v.at<right.at(-1).t))continue;
   let rack=Math.min(refill*1000,right[0].t-at),normalized=right.map(k=>({...k,t:k.t-rack}));
   const prefix=left.filter(k=>k.ok).map(k=>k.expected).join(''),suffix=right.filter(k=>k.ok).map(k=>k.expected).join('');
   if(!prefix||!suffix||(between?(prefix!==before.text||suffix!==after.text):(prefix+suffix!==before.text)))continue;
   const errors=left.concat(right).filter(k=>!k.ok).length,span=normalized.at(-1).t-left[0].t;
   if(span<=0)continue;
   out.push({id:stage+':'+attemptIndex+':'+at,stage,at,left,right:normalized,prefix,suffix,between,errors,span,efficiency:(prefix.length+suffix.length)/span,normalizedLegacy:refill>0,sourceAttempt:a.attemptId});
  }
 }
 return out.sort((a,b)=>Number(a.errors>0)-Number(b.errors>0)||Number(!a.between)-Number(!b.between)||a.errors-b.errors||b.efficiency-a.efficiency||a.span-b.span);
}
function buildProfile(d,legacy=false){
 if(!d||d.format!=='cs-combative-run-v2'||!['mouse','type'].includes(d.mode))throw Error('Select a Combative Sticks campaign .json.gz export.');
 if(!STAGES.every(s=>d.reports?.[s]&&attemptFor(d,s)&&d.reports[s].win!==false&&d.reports[s].outcome!=='defeat'))throw Error('Finish Stage 1, Stage 2 and Behemoth first. This prototype requires all three recording tracks.');
 if(d.captureReduced||d.captureGap)throw Error('This export is a reduced checkpoint summary. Export a full recorded campaign.');
 let profile={phrases:[],burstTracks:[],shiftReloadTracks:[],shiftInstantReloadTracks:[],shiftDefenseFull:[],shiftRecordedBindings:{},runId:d.runId||'imported',mode:d.mode,difficulty:d.difficulty||'standard',stages:[],attempts:0,retries:0,shots:[],keySamples:[],reaction:[],reload:[],defense:[],defenseFull:[],rescue:[],tracking:[],measuredTracks:[],acquisitions:[],source:d,seed:seedOf(d.runId||JSON.stringify(d.calibration||{}))};
 for(const st of STAGES){
  const r=d.reports[st],a=attemptFor(d,st);if(!Array.isArray(a.events)||!Array.isArray(a.strings)||!a.pointer?.length)throw Error('Incomplete recording in '+st+'.');
  const attempts=d.recordings[st]||[];profile.attempts+=attempts.length;profile.retries+=Math.max(0,attempts.length-1);
  const events=a.events.map(e=>[e[0],a.strings[e[1]],...e.slice(2).map(v=>decode(a,v))]);
  // Stage 2 native telemetry is authoritative: unified V4 omitted scenery/door shots.
  let shots=[];
  if(st==='stage1'){
   const unified=events.filter(e=>e[1]==='shot');
   shots=unified.map(e=>({t:e[0],x:e[3]/4095,y:e[4]/4095,hit:!!e[5],group:stateAt(a,e[0])?.[1]}));
   // Older native rows are scene-relative; retain as fallback only.
   if(!shots.length)shots=(r.scenes||[]).flatMap(v=>(v.shotPoints||[]).map(p=>({t:num(p[0]),x:p[1],y:p[2],hit:!!p[3],group:v.stage})));
  }else if(st==='stage2')shots=(r.telemetry?.events||[]).map(e=>({t:num(e.ms),x:num(e.x,.5),y:num(e.y,.5),hit:!!e.hit,group:e.epoch??e.room}));
  else shots=(r.shotPoints||[]).filter(p=>!p.typo||d.mode==='type').map(e=>({t:num(e.ms),x:num(e.x,.5),y:num(e.y,.5),hit:!!e.hit,group:e.epoch??e.attack,typed:e.typed}));
  shots=shots.filter(v=>Number.isFinite(v.t)&&Number.isFinite(v.x)&&Number.isFinite(v.y)).sort((x,y)=>x.t-y.t);
  const targetRows=events.filter(e=>e[1]==='target:shot'),unifiedRows=events.filter(e=>e[1]==='shot');
  let ui=0,usedTargetRows=new Set();
  let prev=null;
  for(const s of shots){
   // Native and unified clocks may differ; align by sequence and pointer rather than guessing the timestamp.
   for(let j=ui;j<Math.min(ui+20,unifiedRows.length);j++){let e=unifiedRows[j];if(Math.abs(e[3]/4095-s.x)<.015&&Math.abs(e[4]/4095-s.y)<.015){s.trackT=e[0];ui=j+1;break}}
   let candidateRows=targetRows.filter((e,i)=>!usedTargetRows.has(i)&&Math.abs(e[0]-(s.trackT??s.t))<=35),z=candidateRows.sort((a,b)=>Math.abs(a[0]-(s.trackT??s.t))-Math.abs(b[0]-(s.trackT??s.t)))[0];if(z)usedTargetRows.add(targetRows.indexOf(z));
   if(z){s.target={x:z[3]/4095,y:z[4]/4095,r:z[5]/4095*720};s.lead=z[7]==null?undefined:z[7]/1000;s.targetQuality=z[8];s.targetId=z[6]}

   s.stage=st;s.a=a;
   s.dt=prev&&s.group===prev.group?clamp((s.t-prev.t)/1000,.08,2.7):.65;
   if(!prev||s.group!==prev.group){const state=stateAt(a,s.t);let t0=s.t;const ss=a.states||[];for(let i=ss.length-1;i>=0;i--){let v=ss[i];if(v[0]>s.t)continue;if(v[1]!==state?.[1]||v[2]!==state?.[2]||v[12]!==state?.[12])break;t0=v[0]}profile.reaction.push(clamp((s.t-t0)/1000,.22,2.3))}
   prev=s;profile.shots.push(s);
  }
  if(d.mode==='mouse'){
   for(let i=0;i<shots.length-1;i++){let x=shots[i],y=shots[i+1];if(!x.hit||!y.hit||x.group!==y.group||x.trackT==null||y.trackT==null||y.trackT-x.trackT<90||y.trackT-x.trackT>2800||x.targetId&&x.targetId===y.targetId)continue;let p=x.target||x,q=y.target||y,distance=Math.hypot((q.x-p.x)*1280,(q.y-p.y)*720),r1=p.r||32,r2=q.r||32;if(distance<r1+r2+6||distance>260||p.x<.06||p.x>.94||q.x<.06||q.x>.94||p.y<.12||p.y>.88||q.y<.12||q.y>.88)continue;let entry=null,trace=[];for(let t=x.trackT;t<=y.trackT;t+=16){let pt=pointerAt(a,t);if(!pt)continue;trace.push({t:(t-x.trackT)/1000,x:pt[0],y:pt[1]});if(t>x.trackT&&entry===null&&hitTarget(q,pt[0],pt[1],r2))entry=(t-x.trackT)/1000}if(entry!==null)profile.acquisitions.push({stage:st,from:{x:p.x,y:p.y,r:r1},to:{x:q.x,y:q.y,r:r2},impact:{x:x.x,y:x.y},nextImpact:{x:y.x,y:y.y},dt:entry,trace,observed:!!(x.target&&y.target)});}
   if(st!=='stage2'){let run=[],last=null;const shotTimes=events.filter(e=>e[1]==='shot').map(e=>e[0]);function save(){if(run.length<9)return;let a0=run[0].t,a1=run.at(-1).t;if(!shotTimes.some(t=>t>=a0-80&&t<=a1+150))return;let first=0;while(first<run.length-8){let end=Math.min(run.length-1,first+110),chunk=run.slice(first,end+1);if(chunk.at(-1).t-chunk[0].t>=500){let start=chunk[0].t,aspect=chunk[0].aspect,scale=Math.min(1,(16/9)/aspect);let frames=[],j=0;for(let tt=start;tt<=chunk.at(-1).t;tt=Math.min(chunk.at(-1).t,tt+16)){while(j<chunk.length-1&&chunk[j+1].t<=tt)j++;let c=chunk[j],b=chunk[Math.min(chunk.length-1,j+1)],f=b.t>c.t?(tt-c.t)/(b.t-c.t):0,v={x:c.x+(b.x-c.x)*f,y:c.y+(b.y-c.y)*f,r:c.r+(b.r-c.r)*f},x=pointerAt(a,tt);frames.push({t:(tt-start)/1000,x:.5+(v.x-.5)*aspect/(16/9)*scale,y:.5+(v.y-.5)*scale,r:v.r*720*scale,gx:x?.[0]==null?.5:.5+(x[0]-.5)*aspect/(16/9)*scale,gy:x?.[1]==null?.5:.5+(x[1]-.5)*scale});if(tt===chunk.at(-1).t)break}profile.measuredTracks.push({stage:st,id:chunk[0].id,duration:frames.at(-1).t,frames,aspect})}first=end+1}}
   for(let e of events){if(e[1]==='track:end'){save();run=[];last=null;continue}if(e[1]!=='track:ring')continue;let row={t:e[0],id:e[2],x:e[3]/4095,y:e[4]/4095,r:e[5]/4095,aspect:e[6]/1000};if(!Number.isFinite(row.x+row.y+row.r+row.aspect)||row.r<=0||row.aspect<=0)continue;if(last&&(last.id!==row.id||row.t-last.t>180)){save();run=[]}run.push(row);last=row}save();}
  }
  const saved=num(r.victimsSaved??r.rescues),lost=num(r.victimsLost??r.casualties);
  // Prefer exact civilian event order when available, with report totals as fallback.
  let ve=events.filter(e=>e[1]==='victim').map(e=>e.findLast(v=>typeof v==='boolean')).filter(v=>typeof v==='boolean');
  if(ve.length!==saved+lost)ve=[...Array(saved).fill(true),...Array(lost).fill(false)];
  profile.rescue.push(...ve);
  const reloads=legacy?(st==='stage1'?(r.performance?.reloads||[]):r.reloadEvents||[]):st==='stage1'?(d.mode==='type'?r.typing?.reloadDetails||[]:r.performance?.reloads||[]):st==='stage2'?(r.telemetry?.reloadEvents||r.reloadEvents||[]):r.reloadEvents||[];
  for(const z of reloads){let unused=clamp(num(z.remaining??z.roundsLeft??z.ammoBefore??z.unused,0),0,8);profile.reload.push({spent:clamp(8-unused,1,8),delay:clamp(num(z.delayMs!==null&&z.delayMs!==undefined?z.delayMs/1000:z.delay,.7),.25,1.8),late:z.kind==='late'||z.timing==='late'||z.classification==='late',dry:num(z.dry,0)})}
  let actions=events.filter(e=>e[1]==='input'&&e[4]===1).map(e=>({t:e[0],key:e[2],action:normAction(e[3])}));
  const exactDefs=events.filter(e=>e[1]==='input'&&e[4]===1&&['left','right','up','down','crouch'].includes(e[3])).map(e=>({t:e[0],action:e[3]}));for(const z of exactDefs){let before=shots.filter(v=>v.t<=z.t).at(-1);profile.defenseFull.push({dir:z.action,dt:clamp(before?(z.t-before.t)/1000:.8,.28,1.8),ok:true})}
  const defs=actions.filter(x=>['left','right','crouch'].includes(x.action));for(let j=0;j<defs.length;j++){let z=defs[j],before=shots.filter(v=>v.t<=z.t).at(-1);profile.defense.push({dir:z.action,dt:clamp(before?(z.t-before.t)/1000:.8,.28,1.8),ok:true})}
  if(st==='behemoth'&&Array.isArray(r.cover))for(const z of r.cover)profile.defense.push({dir:'left',dt:.8,ok:!!z.success});
  if(d.mode==='type'){
   // Keep the exact ordered, stage-clocked phrase stream for a rolling one-second
   // benchmark, including transitions between consecutive original targets.
   const stream=events.filter(e=>e[1]==='phrase:key'&&typeof e[3]==='string'&&Number.isInteger(e[4])&&e[4]>=0&&e[4]<e[3].length&&/^[ -~]$/.test(e[3][e[4]])).map(e=>({t:e[0],id:String(e[2]),text:e[3],index:e[4],expected:e[3][e[4]],key:String(e[5]),ok:!!e[6]}));
   if(stream.length)profile.burstTracks.push({stage:st,rows:stream.sort((a,b)=>a.t-b.t)});
   // Use successful recorded reload inputs, confirmed by a same-scene refill
   // in the sampled state track. The key events and input share one ms clock.
   const refill=st==='behemoth'?.92:.76;
   for(let e of events.filter(e=>e[1]==='input'&&e[3]==='reload'&&e[4]===1)){
    const at=e[0],before=stateAt(a,at);if(!before||before[5]>=8||a.strings[before[12]])continue;
    const after=(a.states||[]).find(q=>q[0]>at&&q[0]<=at+(refill+.45)*1000&&q[1]===before[1]&&q[5]===8&&!a.strings[q[12]]);
    if(!after)continue;
    let left=stream.filter(k=>k.t<at&&at-k.t<=8000),right=stream.filter(k=>k.t>=at&&k.t-at<=8000);
    if(!left.some(k=>k.ok)||!right.some(k=>k.ok))continue;
    // The closest recorded inputs, including actual typos, with no invented
    // spaces at target boundaries. Keep up to eight correct keys per side.
    let n=0,i=left.length;while(i>0&&n<8){i--;if(left[i].ok)n++}left=left.slice(i);while(left.length&&!left[0].ok)left.shift();
    n=0;let j=0;while(j<right.length&&n<8){if(right[j].ok)n++;j++}right=right.slice(0,j);while(right.length&&!right.at(-1).ok)right.pop();
    if(left.length&&right.length&&right[0].t-at>=refill*1000-35&&right.at(-1).t>at&&left[0].t<at)profile.shiftReloadTracks.push({stage:st,at,refill,left,right});
   }
   // V19 records successful immediate refills independently of the sampled state.
   for(const e of events.filter(e=>e[1]==='reload:instant')){
    const at=e[0];let left=stream.filter(k=>k.t<=at&&at-k.t<=8000),right=stream.filter(k=>k.t>at&&k.t-at<=8000);
    let n=0,i=left.length;while(i>0&&n<8){i--;if(left[i].ok)n++}left=left.slice(i);while(left.length&&!left[0].ok)left.shift();
    n=0;let j=0;while(j<right.length&&n<8){if(right[j].ok)n++;j++}right=right.slice(0,j);while(right.length&&!right.at(-1).ok)right.pop();
    if(left.length&&right.length&&left[0].t<at)profile.shiftInstantReloadTracks.push({stage:st,at,refill:0,left,right});
   }
   for(const z of events.filter(e=>e[1]==='input'&&e[4]===1&&['left','right','up','down','crouch','turn'].includes(e[3]))){let before=stream.filter(k=>k.t<=z[0]).at(-1);if(typeof z[2]==='string'){let a=profile.shiftRecordedBindings[z[3]]??=[];if(!a.includes(z[2])&&a.length<2)a.push(z[2]);}profile.shiftDefenseFull.push({dir:z[3],dt:clamp(before?(z[0]-before.t)/1000:.7,.24,1.8),ok:true});}

   // Exact correctness where the stage exposes it, otherwise native keydown timing plus measured accuracy.
   // Full original phrases and their associated original key stream.
   if(st==='stage1'){
    const rr=r.typing||{},ee=rr.events||[];
    for(const q of (rr.phrases||[]).filter(q=>q.complete).sort((a,b)=>(a.firstAt??a.created)-(b.firstAt??b.created))){
     let keys=ee.filter(e=>e[2]===q.id).map(e=>({t:e[0],key:e[4],ok:!!e[6]}));
     if(keys.length)profile.phrases.push({stage:st,text:q.text,keys,lead:Math.max(0,((q.firstAt??q.created)-q.created)/1000),exact:true});
    }
   }else if(st==='stage2'){
    let ee=r.typing?.events||[],i=0;
    for(const q of r.typing?.phrases||[]){
     let keys=[],correct=0,txt=String(q.text||'');if(!txt)continue;
     while(i<ee.length&&correct<txt.length){let e=ee[i++];if(e.room!==q.room){keys=[];correct=0;continue}keys.push({t:Math.round(e.t*1000),key:e.key,ok:!!e.correct});if(e.correct)correct++}
     if(keys.length&&keys.filter(e=>e.ok).map(e=>e.key).join('').toUpperCase()===txt.toUpperCase())profile.phrases.push({stage:st,text:txt,keys,exact:true});
    }
   }else{
    let group=null;for(const e of r.keyEvents||[]){if(!e.word)continue;let id=e.attack+'|'+e.word;if(!group||group.id!==id){group={id,stage:st,text:e.word,keys:[],exact:true};profile.phrases.push(group)}group.keys.push({t:e.ms,key:e.ch,ok:!!e.ok})}
    profile.phrases=profile.phrases.filter(q=>q.stage!==st||q.keys.filter(e=>e.ok).map(e=>e.key).join('').toUpperCase()===String(q.text).toUpperCase());
   }
   let captured=new Map();for(let e of events.filter(e=>e[1]==='phrase:key')){let id=e[2],text=e[3];if(!text)continue;let q=captured.get(id)||{stage:st,text,keys:[],exact:true};q.keys.push({t:e[0],key:e[5],ok:!!e[6]});captured.set(id,q)}
   let exact=[...captured.values()].filter(q=>q.keys.filter(e=>e.ok).map(e=>e.key).join('').toUpperCase()===q.text.toUpperCase());if(exact.length)profile.phrases=[...profile.phrases.filter(q=>q.stage!==st),...exact];
   const raw=events.filter(e=>e[1]==='typed');
   const typedUser=actions.filter(e=>e.action==='typing'||/^Key[A-Z]$/.test(e.key)&&!['turn','reload','left','right','crouch','pause'].includes(e.action));
   let prior=0;
   if(raw.length){for(const e of raw){profile.keySamples.push({dt:prior?clamp((e[0]-prior)/1000,.045,2):.25,ok:!!e[4],key:typeof e[2]==='string'?e[2]:null});prior=e[0]}}
   else if(st==='stage2'&&r.telemetry?.events?.some(e=>typeof e.correct==='boolean')){for(const e of r.telemetry.events){if(typeof e.correct!=='boolean')continue;profile.keySamples.push({dt:prior?clamp((e.ms-prior)/1000,.045,2):.25,ok:e.correct,key:e.key});prior=e.ms}}else for(const e of typedUser){profile.keySamples.push({dt:prior?clamp((e.t-prior)/1000,.045,2):.25,ok:null});prior=e.t}
  }
  const tv={...(r.telemetry?.typing||{}),...(r.typing||{}),...(r.typing?.summary||{})};
  profile.stages.push({stage:st,shots:num(r.shots),hits:num(r.hits),acc:num(r.shots)?num(r.hits)/num(r.shots):num(d.calibration?.stages?.[st]?.acc)/100,saved,lost,time:num(r.elapsed??r.activeSeconds),health:num(r.health??r.finalHealth,100),wpm:num(tv.wpm??d.calibration?.stages?.[st]?.typingWpm),typingAcc:num(tv.accuracy??d.calibration?.stages?.[st]?.typingAccuracy),typingChars:num(tv.attempts??tv.characters??(num(tv.correct)+num(tv.errors))),typingCorrect:Number.isFinite(+tv.correct)?+tv.correct:null,attempts:attempts.length});
  // Motion error estimates come from observed pointer traces, not a fictitious prior tracking test.
  for(let i=0;i<a.pointer.length-1;i+=8){let p=a.pointer[i],q=a.pointer[Math.min(i+8,a.pointer.length-1)];if(q[0]-p[0]>800||q[0]-p[0]<70)continue;const ss=stateAt(a,p[0]);if(!ss||!['play','attack','recover','cover','approach'].includes(a.strings[ss[2]])||a.strings[ss[12]]!=='')continue;let sum=0,n=0;for(let j=i+1;j<Math.min(i+8,a.pointer.length);j++){let b=a.pointer[j],f=(b[0]-p[0])/(q[0]-p[0]);sum+=Math.hypot(b[1]-(p[1]+(q[1]-p[1])*f),b[2]-(p[2]+(q[2]-p[2])*f))/4095;n++}if(n)profile.tracking.push(sum/n)}
 }
 profile.phrases=profile.phrases.filter(q=>q.text&&q.keys.length&&q.keys.filter(e=>e.ok).map(e=>e.key).join('').toUpperCase()===q.text.toUpperCase());
 if(d.mode==='type')profile.wholeReloadTracks=wholeReloadSamples(d);
 profile.totalShots=profile.stages.reduce((s,v)=>s+v.shots,0);profile.totalHits=profile.stages.reduce((s,v)=>s+v.hits,0);profile.accuracy=profile.totalHits/Math.max(1,profile.totalShots);
 profile.typingWpm=median(profile.stages.map(s=>s.wpm).filter(x=>x>0),45);let typeAcc=profile.stages.filter(s=>s.typingAcc>0);profile.typingAccuracy=typeAcc.length?typeAcc.reduce((s,v)=>s+(v.typingAcc>1?v.typingAcc/100:v.typingAcc),0)/typeAcc.length:clamp(profile.accuracy,.4,1);
 if(d.mode==='type'&&!profile.keySamples.length&&!typeAcc.length)throw Error('This Shift Happens run lacks typing telemetry.');
 if(d.mode==='mouse'&&!profile.shots.length)throw Error('No recorded mouse shot traces found.');
 profile.trackingTarget=clamp(.94-median(profile.tracking,.018)*2.7,.65,.96);
 profile.defenseRate=(()=>{let r=d.reports.behemoth;return Array.isArray(r.cover)&&r.cover.length?r.cover.filter(x=>x.success).length/r.cover.length:.75})();
 profile.rescueRate=profile.rescue.length?profile.rescue.filter(Boolean).length/profile.rescue.length:.6;
 return profile;
}
const WAVES=[
 {name:'REACTION',subtitle:'First response',source:'stage1',start:9,end:31,kind:'reaction',slots:5},
 {name:'ACCURACY',subtitle:'Hit rate',source:'stage2',start:34,end:55,kind:'accuracy',slots:7},
 {name:'BURST',subtitle:'Rapid target sequence',source:'stage1',start:58,end:80,kind:'burst',slots:3},
 {name:'RELOAD RHYTHM',subtitle:'Magazine management',source:'stage2',start:83,end:104,kind:'reload',slots:2},
 {name:'TRACKING',subtitle:'Sustained cursor control',source:'stage1',start:107,end:126,kind:'track',slots:2},
 {name:'DEFENSE',subtitle:'Lean / crouch reaction',source:'behemoth',start:129,end:147,kind:'defense',slots:5},
 {name:'RESCUE',subtitle:'Precision under pressure',source:'stage2',start:152,end:171,kind:'rescue',slots:4},
 {name:'PRESSURE',subtitle:'Boss combinations',source:'behemoth',start:174,end:192,kind:'pressure',slots:3},
 {name:'FINAL EXAM',subtitle:'Everything you learned',source:'all',start:195,end:214,kind:'final',slots:3}
];
function cues(mode,map=timing[mode]){return (map.order||WAVES.map((_,i)=>i)).map((wi,i)=>({...WAVES[wi],start:map.cues[i][0],end:map.cues[i][1],cueLabel:map.labels?.[i]||'',ultimatum:!!map.ultimatum&&wi===7}))}
const WORDS=['cache','signal','vector','kernel','compile','syntax','runtime','counter','memory','reboot','buffer','packet','matrix','cursor','render','shield','script','thread','glitch','trace','rescue','cipher','reflex','execute','decrypt','override','payload','protocol','latency','resolve','restore','deflect','recovery','collision','function','sequence','feedback','response','survival','firewall','pressure','terminal','operator','accuracy','calibrate','fragment','diagnose','interrupt','recompile','duplicate','benchmark','defensive','precision','algorithm','processor','telemetry','synchronize','resistance','correction','checkpoint','simulation','counterplay','adaptation','performance','transmission','verification','overclock','cascade','rival','focus','refocus','strike','guard','dodge','shift','blink','tempo','combat','target','unlock','attack','motion','reload','escape','record','ghost','clone','mirror','replay','recover','challenge','command','redirect','control','monitor','warning','analysis','encryption','threshold','sequence','stability','reversal','override','feedback'];
const locations=[[.19,.53],[.81,.53],[.32,.72],[.68,.72],[.22,.30],[.78,.30],[.48,.45],[.42,.69],[.58,.72],[.33,.43],[.67,.43],[.48,.28]];
function targets(n,r){const l=locations.slice();let out=[];while(out.length<n){if(!l.length)l.push(...locations);let idx=Math.floor(r()*l.length);let p=l.splice(idx,1)[0];out.push({x:p[0]+(r()-.5)*.045,y:p[1]+(r()-.5)*.045})}return out}
function segment(profile,stage,n,r){let p=profile.shots.filter(x=>stage==='all'||x.stage===stage);if(!p.length)p=profile.shots;if(!p.length)return Array.from({length:n},()=>({hit:r()<profile.accuracy,dt:.6,x:.5,y:.5}));const starts=p.length<=n?0:Math.floor(r()*(p.length-n));return Array.from({length:n},(_,i)=>p[(starts+i)%p.length]);}
function typingGhost(profile,text,duration,r,carry,max=Infinity){
 let out=[],t=.35,idx=0,n=0,good=profile.typingAccuracy;const p=profile.keySamples;let base=Math.floor(r()*Math.max(1,p.length));
 let ammo=carry.ammo,spent=carry.spent,plan=carry.plan||pick(profile.reload.length?profile.reload:[{spent:6,delay:.7}],r);
 while(idx<text.length&&t<duration-.05&&n<max&&n<300){
  if(ammo<=0||spent>=plan.spent){out.push({kind:'reload',t,ammo:8});t+=clamp(plan.delay+.25,.45,1.45);ammo=8;spent=0;plan=pick(profile.reload.length?profile.reload:[{spent:6,delay:.7}],r)}
  let k=p.length?p[(base+n)%p.length]:null;let gap=k?.dt??(12/profile.typingWpm);gap=clamp(gap,.045,1.5);t+=gap;if(t>=duration)break;
  let ok=k?.ok??r()<good;let ch=ok?text[idx]:String(k?.key||'∙').toUpperCase().slice(0,1);if(!ok&&ch===text[idx])ch='∙';if(!ok){ammo--;spent++}out.push({t,kind:'key',ok,ch,i:idx,ammo});if(ok)idx++;n++;
 }
 Object.assign(carry,{ammo,spent,plan});return out.filter(x=>x.t<duration)
}
function shotGhost(profile,trial,r,carry){
 const n=trial.kind==='reload'?30:trial.targets.length>1?trial.targets.length*3:1;
 const p=segment(profile,trial.source,n,r);let t=trial.kind==='reaction'?pick(profile.reaction.length?profile.reaction:[.65],r):clamp(p[0].dt,.20,1.7),idx=0,ammo=carry.ammo,spent=carry.spent,out=[];
 let plan=carry.plan||pick(profile.reload.length?profile.reload:[{spent:6,delay:.65}],r);
 // A one-shot trial carries the observed miss or hit; multi-shot sequences keep natural splits.
 for(let i=0;i<p.length&&idx<trial.targets.length;i++){
  if(ammo<=0||spent>=plan.spent){out.push({kind:'reload',t,ammo:8});t+=clamp(plan.delay+.25,.45,1.45);ammo=8;spent=0;plan=pick(profile.reload.length?profile.reload:[{spent:6,delay:.65}],r)}
  if(t>=trial.dur-(trial.goAt||0)-.1)break;
  const s=p[i];let hit=trial.kind==='rescue'?(profile.rescue.length?pick(profile.rescue,r):s.hit):s.hit;
  const target=trial.targets[idx];let angle=r()*Math.PI*2;const mx=target.x+(hit?0:Math.cos(angle)*.07),my=target.y+(hit?0:Math.sin(angle)*.105);
  const trace=[];if(s.a){const span=clamp(s.dt*1000,150,700),end=pointerAt(s.a,s.t);if(end)for(let j=12;j>=0;j--){const u=pointerAt(s.a,s.t-span*j/12);if(u)trace.push({f:1-j/12,x:clamp(mx+(u[0]-end[0])*.7,.05,.95),y:clamp(my+(u[1]-end[1])*.7,.17,.86)})}}
  out.push({kind:'shot',t,ok:hit,index:idx,x:mx,y:my,trace,span:clamp(s.dt,.15,.7),ammo:--ammo});spent++;
  if(hit)idx++;
  if(trial.oneShot)break;
  t+=clamp(p[(i+1)%p.length].dt,.08,1.85);
 }
 Object.assign(carry,{ammo,spent,plan});return out;
}
// Use contiguous, same-encounter samples, not randomly spaced triangles.
function groups(profile,stage){let out=[],last;for(const x of profile.shots){if(stage!=='all'&&x.stage!==stage)continue;if(!last||last.stage!==x.stage||last.group!==x.group||x.t-last.t>4500)out.push([]);out.at(-1).push(x);last=x}return out}
function shotSample(profile,stage,n,r,duel=false,v5=false){
 let gs=groups(profile,stage);if(!gs.length)gs=groups(profile,'all');if(duel){let best=[];for(let g of gs)for(let i=0;i<g.length;i++){let a=[];for(let j=i;j<g.length&&g[j].t-g[i].t<1000&&a.length<8;j++)a.push(g[j]);let hits=a.filter(x=>x.hit),bh=best.filter(x=>x.hit),score=v5?hits.length:a.length,b=v5?bh.length:best.length;let span=hits.length>1?hits.at(-1).t-a[0].t:0,bs=bh.length>1?bh.at(-1).t-best[0].t:0;if(score>b||(score===b&&(v5?(hits.length>0&&(span<bs||span===bs&&a.length<best.length)):hits.length>bh.length)))best=a}return best}
 let cand=gs.flatMap(g=>g.map((_,i)=>g.slice(i,i+n))).filter(a=>a.length>=Math.min(n,2)&&(n===1||a.some(x=>x.hit)));if(!cand.length)cand=gs.filter(g=>g.length);return pick(cand.length?cand:[[]],r)
}
// Select a real contiguous hit sequence long enough to force a reload.
function reloadSample(profile,tr,r,n){
 let candidates=[],maxspan=Math.max(.2,tr.dur-.18-1.5);
 for(const scope of [tr.source,'all']){
  for(const group of groups(profile,scope))for(let i=0;i<group.length;i++){let seq=[],hits=0;for(let j=i;j<group.length&&group[j].t-group[i].t<maxspan*1000&&seq.length<24;j++){let q=group[j];seq.push(q);if(q.hit)hits++;if(hits===n){let lead=clamp(seq[0].lead??median(profile.reaction,.65),0,tr.dur);let reloads=Math.max(1,Math.ceil(Math.max(0,seq.length-4)/8));if(.18+(tr.v8?0:lead)+(q.t-seq[0].t)/1000+(tr.instantReload?0:reloads*.73)<tr.dur-.05)candidates.push(seq.slice());break}}}
  if(candidates.length)break;
 }
 if(candidates.length){if(tr.v11&&tr.sharedGo){candidates.sort((a,b)=>(a.at(-1).t-a[0].t)-(b.at(-1).t-b[0].t));return pick(candidates.slice(0,Math.max(1,Math.ceil(candidates.length*.65))),r)}return pick(candidates,r)}
 return null
}
function singleBurstZone(tr){
 let first=tr.targets[0]||{x:.5,y:.47},zone={x:clamp(first.x,.16,.84),y:clamp(first.y,.32,.62),r:76};let old=tr.targets;
 for(let a of tr.ghost.filter(q=>q.kind==='shot')){let q=old[a.index]||first,dx=(a.x-q.x)*1280,dy=(a.y-q.y)*720,d=Math.hypot(dx,dy),angle=d>1e-7?Math.atan2(dy,dx):0,len=a.ok?Math.min(zone.r*.70,d):Math.max(zone.r+15,Math.min(zone.r+45,d));let x=zone.x+Math.cos(angle)*len/1280,y=zone.y+Math.sin(angle)*len/720;let ox=a.x,oy=a.y;a.trace=(a.trace||[]).map(v=>({x:clamp(x+(v.x-ox)*.35,0,1),y:clamp(y+(v.y-oy)*.35,0,1)}));a.x=x;a.y=y;
 }
 tr.burstZone=zone;tr.targets=Array.from({length:8},()=>({...zone}));tr.geometry='one fixed burst ring · recorded hit/miss sequence and split times';
}
// V11: challenge the recorded successful response/sequence, rather than sampling a
// failed response for a reaction test or silently shrinking a three-target test.
function reactionSample(profile,tr,r){
 let pool=profile.shots.filter(q=>q.hit&&q.stage===tr.source);
 if(!pool.length)pool=profile.shots.filter(q=>q.hit);
 const measured=pool.filter(q=>Number.isFinite(q.lead)&&q.lead>=.18&&q.lead<=1.2);if(measured.length>=5)pool=measured;
 return pool.length?[pick(pool,r)]:null;
}
function fullSequence(profile,tr,r,n){
 for(const scope of [tr.source,'all']){
  let choices=[];
  for(const group of groups(profile,scope))for(let i=0;i<group.length;i++){
   let seq=[],hits=0;
   for(let j=i;j<group.length&&j<i+16;j++){
    const q=group[j],span=(q.t-group[i].t)/1000;
    if(span>Math.min(tr.dur-1.12,tr.miniBurst?tr.burstWindow-.04:4.5))break;
    seq.push(q);if(q.hit)hits++;
    if(hits===n){choices.push(seq);break}
   }
  }
  // Favor the quicker half of genuine completed sequences, retaining misses and splits.
  if(choices.length){choices.sort((a,b)=>(a.at(-1).t-a[0].t)-(b.at(-1).t-b[0].t));return pick(choices.slice(0,Math.max(1,Math.ceil(choices.length*.5))),r)}
 }
 return null;
}
function calibratedResponse(profile,lead,kind,index=0){
 const a=profile.reaction.filter(v=>Number.isFinite(v)&&v>0).sort((x,y)=>x-y);
 const observed=a.length?a[Math.floor((a.length-1)*.27)]:.48;
 // Keep a human-visible 150 ms think period plus a short aiming interval.
 // Old captures without target exposure timestamps use the measured fast-middle reaction band.
 const measured=Number.isFinite(lead)&&lead>.05?Math.min(lead,Math.max(.45,observed*1.4)):observed;
 if(kind==='reaction'){const quantiles=[.17,.24,.19,.25,.21],fast=a.length?a[Math.floor((a.length-1)*quantiles[index%quantiles.length])]:measured;return clamp(Math.min(measured,fast),.34,.70)}
 return clamp(measured,.25,.85);
}
function realShotTrial(profile,tr,r,carry,n){
 const sample=(tr.v11&&tr.kind==='reaction'?reactionSample(profile,tr,r):tr.v11&&tr.kind==='burst'&&!tr.duel&&!tr.miniBurst?fullSequence(profile,tr,r,n):null)||(tr.v7&&tr.kind==='reload'?reloadSample(profile,tr,r,n)||reloadSample(profile,tr,r,5):null)||shotSample(profile,tr.source,tr.duel?8:tr.oneShot?1:n*2,r,tr.duel,tr.v5);if(!sample.length)return false;
 let hitRefs=sample.filter(x=>x.hit),fallback=hitRefs[0]||profile.shots.find(x=>x.hit&&x.stage===sample[0].stage)||profile.shots.find(x=>x.hit);if(tr.v5&&!hitRefs.length){let base=sample[0],pool=profile.shots.filter(x=>x.hit&&x.stage===base.stage&&x.group===base.group);if(!pool.length)pool=profile.shots.filter(x=>x.hit&&x.stage===base.stage);if(pool.length)fallback=pool.slice().sort((a,b)=>Math.abs(a.t-base.t)-Math.abs(b.t-base.t))[0]}
 let raw=[],actions=[],index=0;
 const first=sample[0],lead=first.lead??median(profile.reaction,.65);
 tr.goAt=tr.miniBurst||tr.v7&&tr.duel?3:tr.v11&&tr.kind==='reaction'?.55+((profile.seed^Math.imul(tr.id+1,2654435761))>>>0)%250/1000:tr.fair?.18:Math.min(1.1,Math.max(.3,lead));tr.preview=tr.goAt;const delay=tr.v11&&!tr.duel&&!tr.miniBurst&&(tr.kind==='reaction'||tr.sharedGo)?calibratedResponse(profile,first.lead,tr.kind,tr.index):tr.v10&&tr.kind==='reaction'&&tr.mode==='mouse'?Math.min(Math.max(.27,lead*1.25),Math.max(.27,tr.dur-tr.goAt-.1)):tr.v8?0:tr.fair?clamp(lead,0,Math.max(0,Math.min(tr.miniBurst?tr.startWindow:tr.v5&&tr.duel?3:Infinity,tr.dur-tr.goAt-.1-(tr.duel?1:0)))):0;
 // Retain each recorded screen-space aim point, including misses. A single uniform transform
 // is allowed only if required to fit the playable safe rectangle; no expanded travel.
 for(let i=0;i<sample.length&&index<n;i++){
  let q=sample[i],next=sample.slice(i).find(x=>x.hit)||fallback,ref=q.target||next?.target||next||fallback||{x:.5,y:.5};
  if(!raw[index]||tr.fair&&q.hit)raw[index]={x:ref.x,y:ref.y,r:ref.r};
  if(tr.fair&&q.hit&&!hitTarget(raw[index],q.x,q.y,tr.radius))raw[index]={x:q.x,y:q.y,r:ref.r};
  let time=tr.goAt+delay+(q.t-first.t)/1000;
  if(time>=tr.dur-.05||tr.miniBurst&&(q.t-first.t)/1000>=tr.burstWindow)break;
  let a={kind:'shot',t:time,ok:q.hit,index,x:q.x,y:q.y,trace:[],span:Math.min(.7,Math.max(.10,i?(q.t-sample[i-1].t)/1000:tr.v11&&tr.kind==='reaction'?delay-.15:tr.goAt))};
  if(q.a){let end=pointerAt(q.a,q.trackT??q.t);if(end)for(let j=10;j>=0;j--){let v=pointerAt(q.a,(q.trackT??q.t)-a.span*1000*j/10);if(v)a.trace.push({x:q.x+(v[0]-end[0]),y:q.y+(v[1]-end[1])})}}
  actions.push(a);if(q.hit)index++;if(tr.oneShot)break;
 }
 if(!actions.length)return false;
 if(tr.v10&&tr.kind==='reaction'&&tr.mode==='mouse'){tr.reactionDelay=delay;tr.reactionMoveAt=tr.goAt+.15;for(let a of actions)a.span=Math.min(.7,Math.max(.1,a.t-tr.reactionMoveAt));}
 if(tr.duel){let extra=profile.shots.filter(q=>q.hit&&q.stage===first.stage&&q.group===first.group&&q.t>=sample.at(-1).t);for(let q of extra){if(raw.length>=8)break;raw.push(q.target||{x:q.x,y:q.y})}while(raw.length<8){let q=profile.shots.find(q=>q.hit&&q.stage===first.stage)||fallback;raw.push(q?{...(q.target||{x:q.x,y:q.y})}:{...raw.at(-1)})};}
 if(tr.v11&&tr.kind==='burst'&&!tr.duel&&!tr.miniBurst&&raw.length<n){for(const p of tr.targets.slice(raw.length,n))raw.push({...p,r:tr.radius});}
 let pts=[...raw,...actions],minX=Math.min(...pts.map(q=>q.x)),maxX=Math.max(...pts.map(q=>q.x)),minY=Math.min(...pts.map(q=>q.y)),maxY=Math.max(...pts.map(q=>q.y));
 let scale=Math.min(1,.84/Math.max(.001,maxX-minX),.62/Math.max(.001,maxY-minY)),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 let dx=clamp(cx,.08+(maxX-minX)*scale/2,.92-(maxX-minX)*scale/2),dy=clamp(cy,.20+(maxY-minY)*scale/2,.82-(maxY-minY)*scale/2);
 let move=q=>({x:dx+(q.x-cx)*scale,y:dy+(q.y-cy)*scale});
 tr.targets=raw.map(q=>({...move(q),r:tr.fair?(q.r||tr.radius)*scale:q.r?clamp(q.r*scale,24,65):tr.radius}));tr.geometry=sample.some(q=>q.target)?'recorded centers':'recorded hit positions (estimated centers)';if(tr.fair)for(const a of actions)if(a.ok){const pos=move(a),p=tr.targets[a.index];if(!hitTarget(p,pos.x,pos.y,tr.radius)){p.x=pos.x;p.y=pos.y;tr.geometry='recorded impact (legacy center correction)'}}
 if(tr.v5&&tr.kind==='rescue'){let a=actions[0],p=tr.targets[0],q=sample[0];if(p&&a){let start=move(a),safe={x:clamp(p.x+(p.x<.5?.19:-.19),.11,.89),y:clamp(p.y,.24,.77),r:62},minDist=(p.r||tr.radius)+safe.r+24;if(Math.hypot((safe.x-p.x)*1280,(safe.y-p.y)*720)<minDist)safe={x:p.x<.5?.88:.12,y:p.y,r:62};let t0=q.trackT??q.t,base=pointerAt(q.a,t0),needed=Math.max(25,Math.hypot((safe.x-start.x)*1280,(safe.y-start.y)*720)-safe.r*.65),delay=null;for(let ms=100;ms<=Math.min(3000,(tr.dur-a.t)*1000);ms+=50){let pos=pointerAt(q.a,t0+ms);if(base&&pos&&Math.hypot((pos[0]-base[0])*1280,(pos[1]-base[1])*720)*scale>=needed){delay=ms/1000;break}}let dist=Math.hypot((safe.x-start.x)*1280,(safe.y-start.y)*720),endFraction=dist>safe.r?1-(safe.r*.85)/dist:1;tr.safeZone=safe;tr.safeMove={x:start.x,y:start.y,endX:start.x+(safe.x-start.x)*endFraction,endY:start.y+(safe.y-start.y)*endFraction,t0:a.t,t1:a.t+(delay??clamp(q.dt??median(profile.reaction,.65),.25,2.2)),observed:delay!==null};delete tr.decoy;}}
 let ammo=tr.duel?8:carry.ammo,shift=0;for(let a of actions){if(ammo<=0){tr.ghost.push({kind:'reload',t:Math.max(0,a.t-.2),ammo:8});ammo=8}let at=a.t+shift;if(at>=tr.dur)break;tr.ghost.push({...a,...move(a),trace:a.trace.map(move),t:at,ammo:--ammo})}if(tr.safeMove&&tr.safeMove.t1<=tr.dur)tr.ghost.push({kind:'safe',t:tr.safeMove.t1,x:tr.safeZone.x,y:tr.safeZone.y});tr.ghost.sort((a,b)=>a.t-b.t);carry.ammo=ammo;
 return true
}
function exactTyping(tr,q,carry){
 tr.text=q.text.toUpperCase();tr.originalPhrase=true;tr.geometry='original phrase and keystrokes';tr.goAt=tr.miniBurst||tr.v7&&tr.duel?3:tr.fair?.18:clamp(q.lead??.65,.3,1.1);let lead=tr.v8?0:tr.fair?clamp(q.lead??.65,0,Math.max(0,Math.min(tr.miniBurst?tr.startWindow:tr.v5&&tr.duel?3:Infinity,tr.dur-tr.goAt-.1-(tr.duel?1:0)))):0;let first=q.keys[0].t,ammo=tr.duel?8:carry.ammo,shift=0,i=0;
 for(let k of q.keys){let t=tr.goAt+lead+(k.t-first)/1000;if(tr.duel&&t-tr.goAt-lead>=1||tr.miniBurst&&t-tr.goAt-lead>=tr.burstWindow)break;if(t+shift>=tr.dur)break;
  if(ammo<=0){tr.ghost.push({kind:'reload',t:Math.max(0,t-.2),ammo:8});ammo=8}if(t+shift>=tr.dur||tr.duel&&t+shift-tr.goAt-lead>=1)break;
  if(!k.ok)ammo--;tr.ghost.push({kind:'key',t:t+shift,ok:k.ok,ch:String(k.key).toUpperCase(),i,ammo});if(k.ok)i++;
 }tr.ghost.sort((a,b)=>a.t-b.t);carry.ammo=ammo
}
function burstCandidates(profile,source,final){
 let tracks=profile.burstTracks||[];
 if(!tracks.length)tracks=profile.phrases.map((q,i)=>{let ix=0;return {stage:q.stage,rows:q.keys.map(k=>{let j=ix;if(k.ok)ix++;return {t:k.t,id:String(i),text:q.text,index:j,expected:q.text[j],key:k.key,ok:!!k.ok}}).filter(k=>k.expected)}});
 let scoped=tracks.filter(q=>q.stage===source);if(!final&&scoped.length)tracks=scoped;
 let candidates=[];
 for(const track of tracks){let a=track.rows,end=0,count=0;for(let i=0;i<a.length;i++){
  while(end<a.length&&a[end].t-a[i].t<1000){if(a[end].ok)count++;end++}
  if(a[i].ok&&count){const last=a.slice(i,end).findLast(k=>k.ok);candidates.push({track,i,end,count,accuracy:count/(end-i),span:last.t-a[i].t});}
  if(a[i].ok)count--;
 }}
 candidates.sort((a,b)=>b.count-a.count||b.accuracy-a.accuracy||a.span-b.span);
 return candidates;
}
function rankStageBursts(profile){
 const all=burstCandidates(profile,null,true), ranked=[];
 const phraseKeys=c=>[...new Set(c.track.rows.slice(c.i,c.end).filter(k=>k.ok).map(k=>k.text.trim().toLowerCase()))];
 for(const stage of STAGES){let used=new Set(),count=0;for(const c of all){
  if(c.track.stage!==stage)continue;let phrases=phraseKeys(c);if(phrases.some(q=>used.has(q)))continue;
  for(let q of phrases)used.add(q);ranked.push({...c,phrases,stageRank:++count});if(count===3)break;
 }}
 return ranked.sort((a,b)=>b.count-a.count||b.accuracy-a.accuracy||a.span-b.span);
}
function selectBossBursts(profile){
 const pool=rankStageBursts(profile),used=new Set(),take=c=>{if(!c)return null;for(let q of c.phrases)used.add(q);return c},free=c=>c.phrases.every(q=>!used.has(q));
 const final=take(pool[0]),opening=STAGES.map(stage=>take(pool.find(c=>c.track.stage===stage&&free(c))||pool.find(free)));const pressure=take(pool.find(free));
 return {opening,pressure,final};
}
// V16: the observed one-second benchmark starts at the beginning of an
// original complete phrase, never at a random character within a word.
// Do not grant the ghost synthetic keystrokes at campaign target boundaries.
function wholePhraseBursts(profile){
 const phrases=profile.phrases.filter(q=>typeof q.text==='string'&&q.text.trim()===q.text&&/^[A-Za-z0-9 .,!?;:'"()\-]+$/.test(q.text)&&/[A-Za-z]/.test(q.text)&&q.keys?.length&&q.keys.every((k,i)=>Number.isFinite(k.t)&&(!i||k.t>=q.keys[i-1].t))&&q.keys.filter(k=>k.ok).map(k=>k.key).join('').toLowerCase()===q.text.toLowerCase());
 const all=phrases.map((q,index)=>{
  const keys=q.keys.filter(k=>k.t-q.keys[0].t<1000),good=keys.filter(k=>k.ok);
  return {q,index,keys,count:good.length,accuracy:good.length/Math.max(1,keys.length),span:good.length>1?good.at(-1).t-q.keys[0].t:0,stage:q.stage,phrases:[q.text.toLowerCase()]};
 }).filter(c=>c.count>0).sort((a,b)=>b.count-a.count||b.accuracy-a.accuracy||a.span-b.span);
 const pool=[];
 for(const stage of STAGES){const seen=new Set();let rank=0;for(const c of all){if(c.stage!==stage||seen.has(c.phrases[0]))continue;seen.add(c.phrases[0]);pool.push({...c,stageRank:++rank});if(rank===3)break}}
 pool.sort((a,b)=>b.count-a.count||b.accuracy-a.accuracy||a.span-b.span);
 const used=new Set(),free=c=>!used.has(c.phrases[0]),take=c=>{if(c)used.add(c.phrases[0]);return c||null};
 const final=take(pool[0]);const opening=STAGES.map(stage=>take(pool.find(c=>c.stage===stage&&free(c))||pool.find(free)||pool.find(c=>c.stage===stage)||pool[0]));const pressure=take(pool.find(free)||pool[1]||pool[0]);
 // Whole continuation phrases are simply the runway past the measured burst.
 // They do not produce fabricated ghost keys, and ordinary spaces are typed
 // normally. Only the original first phrase supplies the benchmark count.
 function prompt(c){
  if(!c)return null;
  let parts=[c.q.text],seen=new Set(parts.map(x=>x.toLowerCase())),min=Math.max(28,c.count+6);
  let following=phrases.slice(c.index+1).filter(q=>q.stage===c.stage);
  let previous=phrases.slice(0,c.index).filter(q=>q.stage===c.stage),other=phrases.filter(q=>q.stage!==c.stage);
  for(const q of [...following,...previous,...other]){
   if(parts.length>1&&parts.join(' ').length>=min)break;
   if(seen.has(q.text.toLowerCase()))continue;
   parts.push(q.text);seen.add(q.text.toLowerCase());
  }
  // Very old/sparse runs may have only one recorded word. Keep the original
  // word exact and add genuine whole words for runway, not phantom clone hits.
  if(parts.join(' ').length<min){for(const w of WORDS){if(seen.has(w.toLowerCase()))continue;parts.push(w.toLowerCase());seen.add(w.toLowerCase());if(parts.join(' ').length>=min)break}}
  const keys=c.keys.map((k,i)=>({dt:i?(k.t-c.keys[i-1].t)/1000:0,ok:k.ok,ch:k.key}));
  return {text:parts.join(' '),keys,count:c.count,stage:c.stage,span:c.span,sourcePhrase:c.q.text,stageRank:c.stageRank};
 }
 return {opening:opening.map(prompt),pressure:prompt(pressure),final:prompt(final)};
}
function recordedTypingBurst(profile,source,final,index,r,selected){
 if(selected===null)return null;
 let candidates=selected?[selected]:burstCandidates(profile,source,final);
 if(!candidates.length)return null;
 // Final truly uses the strongest window. Earlier bursts choose distinct high-
 // performing stretches of the relevant stage without changing any letter.
 let best=candidates[0];if(!final&&!selected){let options=[],seen=new Set();for(const item of candidates){let key=item.track.rows.slice(item.i,item.end).filter(q=>q.ok).map(q=>q.expected).join('');if(seen.has(key))continue;seen.add(key);if(item.count<Math.max(1,best.count-1)||options.length>=9)break;options.push(item)}best=options[index%Math.max(1,options.length)]||best}
 const rows=best.track.rows,window=rows.slice(best.i,best.end);let text='',bounds=[],prev=null;
 function add(k){if(!k?.ok||!k.expected)return;if(prev&&(k.id!==prev.id||k.text!==prev.text||k.index===0&&prev.index!==-1)){if(text.length)bounds.push(text.length)}text+=k.expected;prev=k}
 for(const k of window)add(k);
 let keys=window.map((k,i)=>({dt:i?(k.t-window[i-1].t)/1000:0,ok:k.ok,ch:k.key}));
 // Preserve the rest of the actual text; subsequent captured targets give an
 // open-ended runway for beating the benchmark rather than ending at its count.
 let seenNext=false;for(let i=best.end;i<rows.length;i++){let k=rows[i];if(!k.ok)continue;let startNext=prev&&(k.id!==prev.id||k.text!==prev.text||k.index===0);if(startNext)seenNext=true;add(k);if(seenNext&&text.length>=28&&k.index===k.text.length-1)break;}
 if(prev?.text&&prev.index<prev.text.length-1)text+=prev.text.slice(prev.index+1);
 while(text.length<28||!seenNext){seenNext=true;let q=pick(profile.phrases.filter(q=>q.text&&/^[ -~]+$/.test(q.text)),r);let more=q?.text||'signal';bounds.push(text.length);text+=more}
 return {text,keys,bounds,count:best.count,stage:best.track.stage,span:best.span,sourcePhrase:best.track.rows[best.i].text,stageRank:best.stageRank};
}
// V13 Shift Happens: each test has its own error budget and a symmetric,
// video-clocked start. Reload tests use a separate finite input buffer.
function wholeReloadPlan(tr,profile,used){
 const available=(profile.wholeReloadTracks||[]).filter(q=>q.span<(tr.dur-tr.goAt-.45)*1000);
 // Prefer clean sequences and complete target boundaries. Keep prompts
 // distinct when real alternatives exist; a recorded typo remains the
 // clone's mistake, never a letter the player is required to type.
 const preferred=available.filter(q=>q.errors===0||q.between),ranked=preferred.length?preferred:available;
 const promptKey=q=>(q.prefix+'^'+q.suffix).toLowerCase();
 const sample=ranked.find(q=>!used?.has(promptKey(q)))||ranked[0];
 if(!sample){tr.skipReload=true;tr.text='';tr.title='RELOAD · NO COMPARABLE DATA';tr.geometry='no complete recorded reload sequence; player receives the point';tr.dur=Math.min(tr.dur,2.2);return tr}
 used?.add(promptKey(sample));
 const {prefix,suffix,left,right,at}=sample,first=left[0].t;
 tr.text=prefix+suffix;tr.reloadBoundary=prefix.length;tr.reloadBuffer=true;tr.reloadStartAmmo=Math.min(8,prefix.length);tr.reloadDuration=0;tr.reloadHeadStart=0;tr.reloadBetweenTargets=sample.between;tr.reloadSource=sample.id;tr.reloadRecordedErrors=sample.errors;
 tr.title='TYPE · ^ RELOAD · TYPE';tr.geometry='complete recorded '+(sample.between?'targets':'word')+' · exact reload timing'+(sample.normalizedLegacy?' · old rack delay removed':'');tr.exactReload=true;
 tr.ghost=[];let idx=0,ammo=tr.reloadStartAmmo;
 function add(rows,pre){for(const k of rows){if(k.ok&&pre&&idx>=prefix.length-tr.reloadStartAmmo)ammo--;tr.ghost.push({kind:'key',t:tr.goAt+.22+(k.t-first)/1000,ok:k.ok,ch:k.ok?tr.text[idx]:k.key,i:idx,ammo});if(k.ok)idx++}}
 add(left,true);tr.ghost.push({kind:'reload',t:tr.goAt+.22+(at-first)/1000,ammo:0},{kind:'reloadComplete',t:tr.goAt+.22+(at-first)/1000,ammo:8});ammo=8;add(right,false);
 return tr;
}
function shiftReloadPlan(tr,profile,r,pool,rate){
 const tracks=tr.instantReload?[...(profile.shiftInstantReloadTracks||[]),...(profile.shiftReloadTracks||[]).filter(q=>!(profile.shiftInstantReloadTracks||[]).some(n=>n.stage===q.stage&&Math.abs(n.at-q.at)<60))]:(profile.shiftReloadTracks||[]);
 const available=tracks.map(q=>{
  let left=q.left.slice(),right=q.right.slice(),max=(tr.dur-tr.goAt-.45)*1000;
  if(tr.instantReload&&q.refill>0&&right.length){let rack=Math.max(0,Math.min(q.refill*1000,right[0].t-q.at));right=right.map(k=>({...k,t:k.t-rack}));q={...q,refill:0,normalizedLegacy:true};}
  while(left.length&&right.length&&right.at(-1).t-left[0].t>=max){
   if(left.filter(k=>k.ok).length>1&&(right.filter(k=>k.ok).length<=1||q.at-left[0].t>right.at(-1).t-q.at)){left.shift();while(left.length&&!left[0].ok)left.shift();}
   else if(right.filter(k=>k.ok).length>1){right.pop();while(right.length&&!right.at(-1).ok)right.pop();}else break;
  }
  return {...q,left,right};
 }).filter(q=>q.left.some(k=>k.ok)&&q.right.some(k=>k.ok)&&q.right.at(-1).t-q.left[0].t<(tr.dur-tr.goAt-.45)*1000);
 const local=available.filter(q=>q.stage===tr.source),sample=pick(local.length?local:available,r);
 if(!sample){tr.skipReload=true;tr.text='';tr.title='RELOAD · NO COMPARABLE DATA';tr.geometry='no usable recorded successful reload; player receives the point';tr.dur=Math.min(tr.dur,2.2);return tr;}
 let {left,right,at,refill}=sample,exact=true;
 let first=left[0].t;
 let prefix=left.filter(k=>k.ok).map(k=>k.expected).join(''),suffix=right.filter(k=>k.ok).map(k=>k.expected).join('');
 tr.text=prefix+suffix;tr.reloadBoundary=prefix.length;tr.reloadBuffer=true;tr.reloadStartAmmo=prefix.length;tr.reloadDuration=Math.min(refill,(right[0].t-at)/1000);tr.reloadHeadStart=0;tr.title='TYPE · ^ RELOAD · TYPE';tr.geometry=exact?(sample.normalizedLegacy?'recorded key and reload timing · old mandatory rack delay removed':'exact recorded key and reload input timing'):'calibrated reload drill (no usable recorded reload)';tr.exactReload=exact;
 tr.ghost=[];let idx=0,ammo=prefix.length;
 function add(rows){for(let k of rows){if(k.ok)ammo--;tr.ghost.push({kind:'key',t:tr.goAt+.22+(k.t-first)/1000,ok:k.ok,ch:k.ok?tr.text[idx]:k.key,i:idx,ammo});if(k.ok)idx++}}
 add(left);tr.ghost.push({kind:'reload',t:tr.goAt+.22+(at-first)/1000,ammo:0},{kind:'reloadComplete',t:tr.goAt+.22+(Math.min(at+refill*1000,right[0].t)-first)/1000,ammo:8});
 ammo=8;add(right);tr.ghost=tr.ghost.filter(k=>k.t<tr.dur);

 return tr;
}
function shiftPlan(tr,role,profile,r,slot,uniqueWords=null,selectedBurst){
 const wpm=clamp(profile.typingWpm||45,10,200), rate=wpm/12;
 const valid=profile.phrases.filter(q=>typeof q.text==='string'&&/^[ -~]+$/.test(q.text)&&q.keys?.length&&(!tr.cleanText||q.text.trim()===q.text&&/^[A-Za-z0-9 .,!?;:'"()\-]+$/.test(q.text)&&/[A-Za-z]/.test(q.text)));
 const scoped=valid.filter(q=>q.stage===tr.source), pool=scoped.length?scoped:valid;
 const choose=(min,max)=>{let a=pool.filter(q=>q.text.length>=min&&q.text.length<=max);if(!a.length)a=valid.filter(q=>q.text.length>=min&&q.text.length<=max);return a.length?pick(a,r):null};
 const word=(lo,hi)=>{let a=WORDS.filter(w=>w.length>=lo&&w.length<=hi);return pick(a.length?a:WORDS,r)};
 const distinct=uniqueWords&&['reaction','accuracy'].includes(role);
 const key=t=>String(t).trim().toLowerCase();
 const available=q=>!uniqueWords.has(key(q.text))&&/^[A-Za-z][A-Za-z0-9' -]+$/.test(q.text)&&q.text.trim().length>=3;
 function uniquePhrase(min,max){
  const suitable=a=>a.filter(q=>available(q)&&q.text.length>=min&&q.text.length<=max);
  const other=a=>a.filter(q=>available(q)&&q.text.length>=3&&q.text.length<=Math.max(max,Math.min(12,capacity)));
  const candidates=[suitable(scoped),suitable(valid),other(scoped),other(valid)].find(a=>a.length);
  return candidates?pick(candidates,r):null;
 }
 function uniqueFallback(min,max){let a=WORDS.filter(w=>w.length>=min&&w.length<=max&&!uniqueWords.has(key(w)));if(!a.length)a=WORDS.filter(w=>w.length>=3&&!uniqueWords.has(key(w)));return pick(a,r)||'signal';}
 const fallback=(n)=>{let a=[],size=0;while(size<n){let room=n-size-(a.length?1:0);if(room<3)break;let w=word(Math.min(4,room),Math.min(8,room));if(w.length>room)break;a.push(w);size+=w.length+(a.length>1?1:0)}return a.join(' ')||word(3,5)};
 const response=clamp(median(valid.map(q=>q.lead).filter(x=>Number.isFinite(x)&&x>0),.55),.27,1.25);
 tr.shiftLogic=true;tr.role=role;tr.kind=role==='track'?'flow':'type';tr.sharedGo=true;tr.goAt=.35;tr.ghost=[];tr.sync=false;
 tr.title={reaction:'REACT TO THE LETTER',accuracy:'TYPE ACCURATELY',burst:'1 SECOND TYPING BURST',reload:'TYPE · RELOAD · CONTINUE',track:'SUSTAIN TYPING FLOW',rescue:'TYPING TRANSITION'}[role]||'TYPE THE SIGNAL';
 if(role==='reload'){if(tr.wholeReload)wholeReloadPlan(tr,profile,selectedBurst);else shiftReloadPlan(tr,profile,r,pool,rate);return;}
 const burst=role==='burst';
 if(burst){tr.goAt=Math.min(2,Math.max(.7,tr.dur-2.2));tr.startWindow=Math.min(3,Math.max(.1,tr.dur-tr.goAt-1-.025));tr.burstWindow=1;tr.miniBurst=!tr.duel;tr.title=tr.duel?'FINAL 1 SECOND TYPING BURST':'1 SECOND TYPING BURST';}
 if(role==='reaction')tr.goAt=.55+r()*.45;
 let capacity=Math.max(1,Math.floor((tr.dur-tr.goAt-.6)*rate*.88));
 let lo=role==='reaction'?(distinct?3:1):role==='reload'?5:role==='accuracy'?3:role==='rescue'?5:8;
 let hi=role==='reaction'?(distinct?Math.max(3,Math.min(5,capacity)):1):Math.max(lo,Math.min(role==='reload'?16:role==='accuracy'?9:role==='rescue'?24:36,capacity));
 if(role==='reload')hi=Math.max(lo,Math.min(hi,Math.floor(Math.max(1,tr.dur-tr.goAt-1.35)*rate)));
 if(burst){lo=20;hi=36}
 let q=distinct?uniquePhrase(lo,hi):choose(lo,hi), keys=null;
 if(distinct){
  tr.wordReaction=role==='reaction';if(tr.wordReaction)tr.title='REACT TO THE WORD';
  if(q){tr.text=q.text;keys=q.keys.map((k,i)=>({ok:!!k.ok,ch:String(k.key),dt:i?Math.max(.001,(k.t-q.keys[i-1].t)/1000):0}));tr.originalPhrase=true;tr.geometry='recorded phrase and keystrokes';}
  else{tr.text=uniqueFallback(lo,hi);tr.geometry='calibrated recorded typing cadence (no unused comparable phrase)';}
  uniqueWords.add(key(tr.text));
  if(tr.wordReaction){tr.reactionDelay=clamp(q?.lead||response,.18,Math.max(.2,tr.dur-tr.goAt-.04));}
 }else if(role==='reaction'){
  q=pick(pool.length?pool:[{text:word(3,5)}],r);
  tr.text=q.text.match(/[A-Za-z0-9]/)?.[0]||'z';keys=[{dt:0,ok:true,ch:tr.text}];
  tr.goAt=Math.min(tr.goAt,tr.dur-.35);tr.reactionDelay=clamp(q.lead||response,.18,Math.max(.2,tr.dur-tr.goAt-.04));
 } else if(burst){
  const exact=tr.wholeBurst?selectedBurst:recordedTypingBurst(profile,tr.source,tr.duel,tr.index,r,selectedBurst);
  if(exact){tr.text=exact.text;keys=exact.keys;if(!tr.wholeBurst)tr.burstBoundaries=exact.bounds;tr.benchmarkCount=exact.count;tr.geometry=(tr.wholeBurst?'whole recorded phrase · exact opening one-second benchmark · ':'exact recorded one-second text and splits · ')+exact.stage;tr.originalPhrase=true;if(selectedBurst){tr.benchmarkPhrase=exact.sourcePhrase;tr.benchmarkStage=exact.stage;tr.benchmarkStageRank=exact.stageRank;}}
  else {
   // Older runs without phrase streams can only supply a calibrated cadence.
   let a=profile.keySamples||[],best=null;
   for(let i=0;i<a.length;i++){if(a[i].ok!==true)continue;let span=0,n=0,j=i;for(;j<a.length&&j<i+50;j++){if(j>i)span+=clamp(a[j].dt,.01,2);if(span>=1)break;if(a[j].ok===true)n++;}if(!best||n>best.n)best={i,j,n}}
   if(best)keys=a.slice(best.i,best.j).map((x,i)=>({dt:i?clamp(x.dt,.01,2):0,ok:x.ok??(r()<profile.typingAccuracy),ch:x.key}));
   const easy=['light','train','point','river','clean','sound','quiet','plain','quick','night','stone','shine','rainy','plant','paint','right','white','cloud','green','clear','round','water','power','field','mouse','house','bread','small','smile','world','trust','think','track','shift','fresh','bright','silver','spring','travel','smooth','little','timing','stream','simple','around','friend','screen','winter','summer','signal','planet','forest','flower','gentle','garden','motion','follow','inside','window','typing'];
   let words=easy.slice(),parts=[];for(let i=0;i<5;i++){let j=Math.floor(r()*words.length);parts.push(words.splice(j,1)[0])}tr.text=parts.join(' ');tr.geometry='estimated recorded cadence (legacy capture) · easy fallback words';
  }
 } else {
  // Flow and transition should never degenerate into a tiny single word.
  if(role==='rescue'||role==='track'){let a=(pool.length?pool:valid).filter(x=>x.text.includes(' ')&&x.text.length>=lo&&x.text.length<=hi);q=a.length?pick(a,r):null}
  if(q){tr.text=q.text;keys=q.keys.map((k,i)=>({ok:!!k.ok,ch:String(k.key),dt:i?Math.max(.001,(k.t-q.keys[i-1].t)/1000):0}));tr.originalPhrase=true;tr.geometry='recorded phrase and keystrokes';}
  else {tr.text=fallback(hi);if((role==='track'||role==='rescue')&&hi>=6&&!tr.text.includes(' ')){tr.text=word(3,4)+' '+word(3,4)}}
 }
 if(!tr.text)tr.text='signal';
 if(role==='reload'){tr.reloadBuffer=true;tr.reloadStartAmmo=Math.max(1,Math.min(4,tr.text.length-1,Math.floor(tr.text.length/2)));if(tr.text.length<=tr.reloadStartAmmo)tr.text+=' '+word(3,5);tr.reloadHeadStart=0;tr.title='TYPE · ENTER TO RELOAD · CONTINUE';}
 let t=tr.goAt+(role==='reaction'?tr.reactionDelay:burst?.2:Math.min(response,.65)), first=t, ammo=tr.reloadStartAmmo||8,idx=0,n=0;
 let samples=profile.keySamples||[],base=Math.floor(r()*Math.max(1,samples.length));
 if(role==='reload'){tr.reloadPace=1.5;tr.geometry=(tr.geometry||'calibrated typing pattern')+' · finite buffer reload';}
 while(idx<tr.text.length&&t<tr.dur&&n<300){
  if(keys&&n>=keys.length){if(burst||q&&tr.originalPhrase)break;keys=null}
  let k=keys?.[n],sample=samples[(base+n)%Math.max(1,samples.length)];
  let gap=n?(k?.dt??sample?.dt??1/rate):0;gap=clamp(gap,0,2);
  if(role==='reload')gap*=tr.reloadPace;
  t+=gap;
  if(ammo<=0){let rt=t;let finish=rt+(tr.instantReload?0:.70);if(finish>=tr.dur||burst&&finish-first>=1)break;tr.ghost.push({kind:'reload',t:rt,ammo:0});tr.ghost.push({kind:'reloadComplete',t:finish,ammo:8});ammo=8;t=finish+(tr.instantReload?0:.012);}
  if(t>=tr.dur-.005||burst&&t-first>=1-1e-9)break;
  let ok=k?.ok??sample?.ok??(r()<profile.typingAccuracy);let ch=ok?tr.text[idx]:String(k?.ch||sample?.key||'∙');if(!ok&&ch===tr.text[idx])ch='∙';
  if(tr.reloadBuffer||!ok)ammo--;
  tr.ghost.push({kind:'key',t,ok,ch,i:idx,ammo});if(ok)idx++;n++;
 }
 if(!tr.geometry)tr.geometry='calibrated recorded typing cadence';
}
function makePlan(profile,map=timing[profile.mode]){
 const modern=map.patternVersion>=3,fair=map.patternVersion>=4,v5=map.patternVersion>=5,v6=map.patternVersion>=6,v7=map.patternVersion>=7,v8=map.patternVersion>=8,v9=map.patternVersion>=9,v10=map.patternVersion>=10,v11=map.patternVersion>=11;let phraseIdx=0;const varied=map.variationVersion===1,variant=(map.attemptSeed??(profile.seed^0x79f382))>>>0;const r=rng(profile.seed^0xabc15^(varied?variant:0)),vr=rng(variant^0x759cdc3),all=[],used=new Set(),shiftUsed=new Set(),shiftWordsRng=rng(variant^0x81ab53),carry={ammo:8,spent:0,plan:null};const reloadUsed=new Set();const bossBursts=profile.mode==='type'&&map.patternVersion>=15?(map.patternVersion>=16?wholePhraseBursts(profile):selectBossBursts(profile)):null;
 const newWord=(lo=4,hi=10)=>{let pool=WORDS.filter(w=>w.length>=lo&&w.length<=hi&&!used.has(w));if(!pool.length)pool=WORDS.filter(w=>!used.has(w));if(!pool.length){used.clear();pool=WORDS}let w=pick(pool,r);used.add(w);return w.toUpperCase()};
 const phrase=(n,lo,hi)=>Array.from({length:n},()=>newWord(lo,hi)).join(' ');
 for(const [wi,w] of cues(profile.mode,map).entries()){
  let name=v6?["REACTION TIME","SHOOTING ACCURACY","SYNCHRONOUS SHOOTING","RELOAD EFFICIENCY",profile.mode==='mouse'?"TRACKING PRECISION":"TYPING FLOW","DEFENSIVE REFLEXES","PERFORMANCE UNDER PRESSURE",profile.mode==='mouse'?"SHOOT & ACQUIRE NEXT TARGET":"TYPING TRANSITION",v8?"VARIETY":"BURST SPEED"][wi]:w.name;if(profile.mode==='type'&&map.patternVersion>=13)name=({reaction:'REACTION TIME',accuracy:'TYPING ACCURACY',burst:'TYPING BURSTS',reload:'RELOAD EFFICIENCY',track:'TYPING FLOW',defense:'DEFENSIVE REFLEXES',pressure:'PERFORMANCE UNDER PRESSURE',rescue:'TYPING TRANSITION',final:'FINAL VARIETY'})[w.kind];let W={...w,name,index:wi,trials:[],cueLabel:v6?'':w.cueLabel};if(profile.mode==='type'&&map.patternVersion>=13&&w.kind==='defense')W.slots=6;const room=w.end-w.start,slot=room/W.slots;const turnDirs=['left','up','right','down','crouch','turn'];if(profile.mode==='type'&&map.patternVersion>=13)for(let j=turnDirs.length-1;j>0;j--){let at=Math.floor(r()*(j+1));[turnDirs[j],turnDirs[at]]=[turnDirs[at],turnDirs[j]];}if(v6)W.introStart=Math.max(wi?all.at(-1).end:0,w.start-2.55);
  for(let i=0;i<W.slots;i++){
   let k=w.kind,mode=profile.mode;
   if(k==='pressure')k=['burst','defense','reload'][i];
   if(k==='final')k=modern?['rescue','defense','burst'][i]:['burst','defense','rescue'][i];
   let tr={fair,v5,v6,v7,v8,v9,v10,v11,sharedGo:v11&&mode==='mouse'&&(w.kind==='burst'||w.kind==='accuracy'||w.kind==='pressure'&&k==='reload'),id:wi*10+i,index:i,source:w.source,kind:k,start:w.start+i*slot+.45,dur:slot-.85,mode,title:'',ghost:[],targets:[],oneShot:false,duel:modern&&w.kind==='final'&&k==='burst'};
   if(map.instantReload)tr.instantReload=true;if(mode==='type'&&map.patternVersion>=17)tr.cleanText=true;
   if(v7&&w.kind==='final'&&room>=18){if(i===0){tr.start=w.start+.45;tr.dur=4.6}else if(i===1){tr.start=w.start+5.5;tr.dur=Math.max(3.7,room-13.2)}else{tr.start=w.end-7.65;tr.dur=7.2;tr.goAt=3}}
   if(v6&&i===0){let move=Math.max(0,W.introStart+3-tr.start);tr.start+=move;tr.dur-=move}
   if(v5&&k==='burst'&&!tr.duel&&!(v6&&w.kind==='burst')){tr.miniBurst=true;tr.goAt=3;tr.startWindow=Math.min(1.25,Math.max(.35,tr.dur-4));tr.burstWindow=Math.max(.5,tr.dur-tr.goAt-tr.startWindow)}
   if(k==='defense'){
    tr.title='EVADE';const typeTurn=mode==='type'&&map.patternVersion>=13;const dirs=typeTurn?turnDirs:v5?['left','up','right','down','crouch']:['left','right','crouch'];const defs=typeTurn&&profile.shiftDefenseFull?.length?profile.shiftDefenseFull:v5&&profile.defenseFull?.length?profile.defenseFull:profile.defense;tr.goal=typeTurn&&w.kind==='defense'?dirs[i]:pick(dirs,r);
    let pool=typeTurn&&defs.some(x=>x.dir===tr.goal)?defs.filter(x=>x.dir===tr.goal):defs;
    if(v11&&mode==='mouse'&&w.kind==='defense'){let good=defs.filter(q=>q.ok&&Number.isFinite(q.dt)).sort((a,b)=>a.dt-b.dt);if(good.length>=5)pool=good.slice(Math.floor(good.length*.08),Math.max(1,Math.ceil(good.length*.35)));}
    const p=pick(pool.length?pool:[{dt:.7,ok:true}],r);
    if(!typeTurn&&modern&&defs.length&&!varied)tr.goal=p.dir||tr.goal;
    const ok=modern&&defs.length?p.ok:r()<profile.defenseRate,action=ok?tr.goal:pick(dirs.filter(x=>x!==tr.goal),r);
    tr.goAt=.45;let reaction=clamp(p.dt,.24,tr.dur-0.65);if(typeTurn&&map.patternVersion>=15){reaction*=1.2;tr.dur=Math.max(tr.dur,tr.goAt+reaction+.15);}tr.ghost=[{kind:'defense',t:tr.goAt+reaction,ok,action}];
    if(modern&&mode==='mouse'&&w.kind==='pressure'){let q=profile.shots.find(s=>s.stage==='behemoth'&&s.hit)||profile.shots.find(s=>s.hit);if(q){let x=clamp(q.target?.x??q.x,.14,.86),y=clamp(q.target?.y??q.y,.25,.47),r=q.target?.r||42;tr.strike={x,y,r};let strikeAt=fair?clamp(q.lead??median(profile.reaction,.65),.25,Math.max(.3,tr.dur-.45)):.48;tr.title='HIT THEN RETREAT';tr.ghost.unshift({kind:'strike',t:strikeAt,x:x+(fair&&q.target?q.x-q.target.x:0),y:y+(fair&&q.target?q.y-q.target.y:0),ok:true});let a=tr.ghost[0];if(!hitTarget(tr.strike,a.x,a.y,42)){tr.strike.x=a.x;tr.strike.y=a.y}tr.ghost[1].t=Math.min(tr.dur-.15,Math.max(strikeAt+.12,strikeAt+p.dt))}}

   }else if(k==='track'&&mode==='mouse'){
    tr.title='FOLLOW THE SIGNAL';tr.trackAt=.5;tr.pathSeed=r()*6.28;tr.trackGoal=profile.trackingTarget;
    // Recorded jitter supplies lateral error amplitude; this is a calibrated surrogate.
    tr.trackError=clamp(median(profile.tracking,.018)*2.2,.018,.12);tr.trackPhase=r()*Math.PI*2;if(v6&&profile.measuredTracks?.length){let slots=profile.measuredTracks.filter(q=>q.duration>=1.2).sort((a,b)=>b.duration-a.duration);if(!slots.length)slots=profile.measuredTracks;
    if(v11){const quality=q=>{let inside=0,total=0;for(let j=1;j<q.frames.length;j++){let f=q.frames[j],dt=Math.max(0,f.t-q.frames[j-1].t);total+=dt;if(Math.hypot((f.gx-f.x)*1280,(f.gy-f.y)*720)<=f.r)inside+=dt}return total?inside/total:0};slots=slots.slice().sort((a,b)=>quality(b)-quality(a)||b.duration-a.duration);}
    let path=slots[Math.min(i,slots.length-1)];tr.recordedTrack=path;tr.dur=Math.min(tr.dur,tr.trackAt+path.duration);tr.trackMeasured=true;tr.geometry='recorded '+path.stage+' ring';}else if(v6)tr.geometry='estimated tracking (legacy recording)';
    if(varied){
     tr.dur=tr.trackAt+Math.min(7.5,slot-.85-tr.trackAt);
     tr.trackRoute={phase:vr()*Math.PI*2,dir:vr()<.5?-1:1,cx:.5+(vr()-.5)*.04,cy:.47+(vr()-.5)*.04,rx:.27+vr()*.045,ry:.18+vr()*.035,hx:.015+vr()*.02,hy:.012+vr()*.018,twist:vr()*Math.PI*2};
     tr.geometry='fresh signal route · 80% pace · calibrated opponent deviation';
    }
   }else if(mode==='type'&&map.patternVersion>=13){
    if(map.patternVersion>=14&&['reaction','accuracy'].includes(k)){const opening={...tr};shiftPlan(tr,k,profile,varied?vr:r,slot);shiftPlan(opening,k,profile,shiftWordsRng,slot,shiftUsed);tr=opening;if(map.patternVersion>=15&&k==='reaction')tr.wordPreview=.5;}else if(bossBursts&&k==='burst'){if(map.patternVersion>=16)tr.wholeBurst=true;let selected=tr.duel?bossBursts.final:w.kind==='pressure'?bossBursts.pressure:bossBursts.opening[i];shiftPlan(tr,k,profile,varied?vr:r,slot,null,selected??null);}else if(k==='reload'&&map.patternVersion>=17){tr.wholeReload=true;shiftPlan(tr,k,profile,varied?vr:r,slot,null,reloadUsed);}else shiftPlan(tr,k,profile,varied?vr:r,slot);
   }else if(mode==='type'){
    tr.kind=k==='track'?'flow':'type';tr.role=k;
    if(k==='reaction')tr.text=newWord(3,5);
    else if(k==='accuracy')tr.text=newWord(4,6);
    else if(k==='burst')tr.text=phrase(2,3,7);
    else if(k==='reload')tr.text=phrase(3,4,7);
    else if(k==='rescue')tr.text=newWord(4,7);
    else tr.text=phrase(3,4,8);
    tr.title=k==='track'?'SUSTAIN TYPING FLOW':k==='reload'?'TYPE / RELOAD':k==='rescue'?'RESCUE SIGNAL':'DECODE';
    if(w.ultimatum&&i===0){tr.text='120 WPM OR 0 BPM';tr.title='BEAT YOUR OWN PACE'}
    if(modern&&profile.phrases.length){
     // Chronological representative phrases across the entire recording. No substitutions.
     const total=27;const idx=Math.min(profile.phrases.length-1,Math.floor(phraseIdx++*(profile.phrases.length-1)/Math.max(1,total-1)));
     let q=profile.phrases[idx];if(varied){let comparable=profile.phrases.filter(v=>v.stage===q.stage&&Math.abs(v.text.length-q.text.length)<=Math.max(1,q.text.length*.18)&&Math.abs((v.keys.at(-1).t-v.keys[0].t)-(q.keys.at(-1).t-q.keys[0].t))<=Math.max(180,(q.keys.at(-1).t-q.keys[0].t)*.20));if(comparable.length)q=pick(comparable,vr);}exactTyping(tr,q,carry);if(tr.duel)tr.title='1 SECOND TYPING DUEL';
    }else {tr.ghost=typingGhost(profile,tr.text,tr.dur,r,carry);if(modern)tr.geometry='estimated typing pattern';if(tr.duel){let keys=tr.ghost.filter(a=>a.kind==='key'),first=keys[0]?.t??0;tr.ghost=tr.ghost.filter(a=>a.t<first+1);tr.title='1 SECOND TYPING DUEL'}}

   }else{
    tr.oneShot=['reaction','accuracy','rescue'].includes(k);const n=k==='reload'?(v7?6:10):k==='burst'?3:1;
    tr.targets=targets(n,r);tr.radius=k==='accuracy'?30:k==='rescue'?32:k==='burst'?36:40;
    tr.title={reaction:'REACT',accuracy:'PRECISION',burst:'SEQUENCE',reload:'RELOAD',rescue:'RESCUE SIGNAL'}[k]||'TARGET';
    if(w.ultimatum&&i===0)tr.title='BEAT YOUR OWN RECORD';
    tr.goAt=tr.miniBurst||tr.v7&&tr.duel?3:k==='reaction'?.5:0;
    if(k==='rescue'){let p=tr.targets[0];tr.decoy={x:clamp(p.x+(p.x<.5?.10:-.10),.10,.90),y:clamp(p.y+.018,.23,.8)}}
    if(modern&&realShotTrial(profile,tr,r,carry,tr.duel?8:n)){if(tr.duel)tr.title='1 SECOND BURST DUEL';if(tr.decoy){let q=tr.targets[0];tr.decoy={x:clamp(q.x+(q.x<.5?.16:-.16),.10,.90),y:q.y};if(fair&&Math.hypot((tr.decoy.x-q.x)*1280,(tr.decoy.y-q.y)*720)<(q.r||tr.radius)+35)tr.decoy={x:q.x<.5?.88:.12,y:q.y}}}
    else {tr.geometry='estimated: no shot track';tr.ghost=shotGhost(profile,tr,r,carry).map(g=>({...g,t:g.t+tr.goAt})).filter(g=>g.t<tr.dur);}
   }
   if(v5&&mode==='mouse'&&k==='rescue'&&!tr.safeZone){let p=tr.targets[0],a=tr.ghost.find(q=>q.kind==='shot');if(p&&a){tr.safeZone={x:p.x<.5?Math.min(.9,p.x+.20):Math.max(.1,p.x-.20),y:p.y,r:62};delete tr.decoy;let t1=a.t+clamp(median(profile.reaction,.65),.25,1.5);tr.safeMove={x:a.x,y:a.y,t0:a.t,t1,observed:false};if(t1<=tr.dur)tr.ghost.push({kind:'safe',t:t1,x:tr.safeZone.x,y:tr.safeZone.y});tr.ghost.sort((a,b)=>a.t-b.t)}}
   if(v6&&mode==='mouse'&&k==='rescue'&&profile.acquisitions?.length){let pool=profile.acquisitions.filter(q=>q.stage===tr.source);if(!pool.length)pool=profile.acquisitions;if(v11&&w.kind==='rescue'&&pool.length>=3){pool=pool.slice().sort((a,b)=>a.dt-b.dt);pool=pool.slice(0,Math.max(2,Math.ceil(pool.length*.5)));}let q=pool[varied?Math.floor(vr()*pool.length):(wi*7+i)%pool.length];let a=tr.ghost.find(x=>x.kind==='shot');if(a){let pt={...q.from};if(!hitTarget(pt,q.impact.x,q.impact.y,pt.r)){pt.x=q.impact.x;pt.y=q.impact.y}tr.targets=[pt];tr.safeZone={...q.to};if(Math.hypot((tr.safeZone.x-pt.x)*1280,(tr.safeZone.y-pt.y)*720)<pt.r+tr.safeZone.r){tr.safeZone.x=q.nextImpact.x;tr.safeZone.y=q.nextImpact.y}delete tr.decoy;let t1=a.t+q.dt;tr.safeMove={x:q.impact.x,y:q.impact.y,t0:a.t,t1,observed:true,points:q.trace};tr.ghost=tr.ghost.filter(x=>x.kind!=='safe');a.x=q.impact.x;a.y=q.impact.y;a.trace=[];a.ok=true;a.index=0;if(t1<=tr.dur)tr.ghost.push({kind:'safe',t:t1,x:tr.safeZone.x,y:tr.safeZone.y});tr.ghost.sort((a,b)=>a.t-b.t);tr.geometry=q.observed?'recorded target transition':'recorded impacts / estimated centers'}}
   if(v5&&tr.safeZone){tr.title=v6?'SHOOT & ACQUIRE NEXT TARGET':'HIT THEN GET SAFE';if(v6&&tr.geometry!=='recorded target transition'&&tr.geometry!=='recorded impacts / estimated centers'){let p=tr.targets[0],a=tr.ghost.find(x=>x.kind==='shot');if(p&&a){let dir=p.x<.5?1:-1,dist=(p.r||tr.radius)+38+12;tr.safeZone={x:p.x+dir*dist/1280,y:p.y,r:38};tr.ghost=tr.ghost.filter(x=>x.kind!=='safe');let t1=a.t+clamp(median(profile.reaction,.65),.25,1.5);tr.safeMove={x:a.x,y:a.y,t0:a.t,t1,observed:false};if(t1<=tr.dur)tr.ghost.push({kind:'safe',t:t1,x:tr.safeZone.x,y:tr.safeZone.y});tr.geometry='estimated next target';}}}
   if(v6&&mode==='mouse'&&k==='reload'&&tr.targets.length>=2){tr.reloadStartAmmo=Math.min(4,tr.targets.length-1);let ammo=tr.reloadStartAmmo,shift=0,prev=tr.goAt;let shots=tr.ghost.filter(x=>x.kind==='shot'),out=[];for(let a of shots){let time=a.t+shift;if(ammo<=0){let rack=tr.instantReload?0:.7,rt=tr.instantReload?Math.min(time,Math.max(prev+.03,time-rack)):Math.max(prev+.03,time-rack);let lag=Math.max(0,rt+rack-time);shift+=lag;time+=lag;if(rt<tr.dur)out.push({kind:'reload',t:rt,ammo:8});ammo=8}if(time>=tr.dur)break;out.push({...a,t:time,ammo:--ammo});prev=time}tr.ghost=out;tr.title='RELOAD EFFICIENCY';carry.ammo=ammo}
   if(!tr.shiftLogic&&v6&&w.kind==='burst'){tr.title=mode==='mouse'?'SYNCHRONOUS SHOOTING':'SYNCHRONOUS TYPING';tr.sync=true}

   if(!tr.shiftLogic&&tr.miniBurst){tr.title=mode==='mouse'?'BURST TIME!':'TYPING BURST!';tr.goAt=3;let first=tr.ghost.find(a=>a.kind==='shot'||a.kind==='key');if(first){let next=clamp(first.t,3,3+tr.startWindow-.01),shift=next-first.t;tr.ghost=tr.ghost.map(a=>({...a,t:Math.max(0,a.t+shift)})).filter(a=>a.t<next+tr.burstWindow&&a.t<tr.dur)}}

   if(v7&&tr.duel&&mode==='mouse')singleBurstZone(tr);
   if(!tr.shiftLogic&&v5&&tr.duel){tr.goAt??=.18;tr.startWindow=Math.min(3,Math.max(0,tr.dur-tr.goAt-1));let first=tr.ghost.find(a=>a.kind==='shot'||a.kind==='key');if(first){let d=Math.max(0,first.t-(tr.goAt+tr.startWindow));if(d)tr.ghost=tr.ghost.map(a=>({...a,t:Math.max(0,a.t-d)}));let f=tr.ghost.find(a=>a.kind==='shot'||a.kind==='key');tr.ghost=tr.ghost.filter(a=>a.t<f.t+1)}}
   if(v10&&w.kind==='reaction'&&mode==='mouse'&&tr.reactionMoveAt==null){tr.reactionMoveAt=(tr.goAt||0)+.15;let first=tr.ghost.find(x=>x.kind==='shot');if(first){let lead=tr.v11?calibratedResponse(profile,null,'reaction',tr.index):Math.max(.27,(first.t-(tr.goAt||0))*1.25),delay=Math.min(lead,tr.dur-(tr.goAt||0)-.08),shift=(tr.goAt||0)+delay-first.t;tr.reactionDelay=delay;tr.ghost=tr.ghost.map(x=>({...x,t:Math.max(0,x.t+shift),span:x.kind==='shot'?Math.min(.7,Math.max(.1,delay-.15)):x.span})).filter(x=>x.t<tr.dur)}}
   if(!tr.shiftLogic&&v9&&w.kind==='reload'){let first=tr.ghost.find(a=>a.kind==='shot'||a.kind==='key');if(first){let start=first.t,last=Math.max(start,...tr.ghost.map(a=>a.t)),span=last-start;tr.reloadHeadStart=Math.min(.45,Math.max(0,tr.dur-(tr.goAt||0)-span-.12));let available=Math.max(0,tr.dur-(tr.goAt||0)-tr.reloadHeadStart-.12);tr.reloadPace=span>0?Math.min(1.5,Math.max(1,available/span)):1.5;tr.ghost=tr.ghost.map(a=>({...a,t:start+(a.t-start)*tr.reloadPace,span:a.span?a.span*tr.reloadPace:a.span}));tr.geometry=(tr.geometry||'recorded pattern')+' · paced reload duel';}}
   if(varied&&mode==='mouse'&&k!=='track')remixGeometry(tr,vr);
   W.trials.push(tr)
  }
  all.push(W);
 }
 return all;
}
function remixGeometry(tr,r){
 const pts=[...(tr.targets||[]),tr.safeZone,tr.strike,tr.decoy,tr.burstZone,...tr.ghost.filter(q=>q.kind==='shot'||q.kind==='strike'||q.kind==='safe')].filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y));
 if(!pts.length)return;
 const cx=pts.reduce((a,p)=>a+p.x*1280,0)/pts.length,cy=pts.reduce((a,p)=>a+p.y*720,0)/pts.length;
 let chosen=null;const mirror=r()<.5?-1:1;
 for(let j=0;j<16;j++){
  let a=j===15?0:r()*Math.PI*2,c=Math.cos(a),s=Math.sin(a),m=j===15?1:mirror;
  const xy=(x,y)=>{let u=(x*1280-cx)*m,v=y*720-cy;return [u*c-v*s,u*s+v*c]};
  let l=-Infinity,h=Infinity,t=-Infinity,b=Infinity;
  for(let p of pts){let [x,y]=xy(p.x,p.y),rad=p===tr.decoy?31:(p.r||0);l=Math.max(l,55+rad-x);h=Math.min(h,1225-rad-x);t=Math.max(t,110+rad-y);b=Math.min(b,(tr.strike?365:590)-rad-y)}
  if(l<=h&&t<=b){let dx=l+(h-l)*r(),dy=t+(b-t)*r();chosen=(x,y)=>{let p=xy(x,y);return {x:(p[0]+dx)/1280,y:(p[1]+dy)/720}};break}
 }
 if(!chosen)return;
 const move=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{...p,...chosen(p.x,p.y)}:p;
 tr.targets=tr.targets.map(move);for(let key of ['safeZone','strike','decoy','burstZone'])if(tr[key])tr[key]=move(tr[key]);
 tr.ghost=tr.ghost.map(q=>({...move(q),...(q.trace?{trace:q.trace.map(move)}:{})}));
 if(tr.safeMove){let q=tr.safeMove,next=move(q);if(Number.isFinite(q.endX)&&Number.isFinite(q.endY)){let p=chosen(q.endX,q.endY);next.endX=p.x;next.endY=p.y}if(q.points)next.points=q.points.map(move);tr.safeMove=next}
}
function routeTime(tr,t){return clamp((t-tr.trackAt)*.8,0,6)}
function routeOffset(tr,t){if(!tr.recordedTrack)return null;let d=tr.recordedTrack.duration,k=clamp((t-tr.trackAt)/Math.max(.001,tr.dur-tr.trackAt),0,1)*d;return interpolateTrack(tr,tr.trackAt+k)}
function interpolateTrack(tr,t){let f=tr.recordedTrack.frames,k=clamp(t-tr.trackAt,0,f.at(-1).t),l=0,h=f.length-1;while(l<h){let m=(l+h+1)>>1;if(f[m].t<=k)l=m;else h=m-1}let a=f[l],b=f[Math.min(f.length-1,l+1)],v=b.t>a.t?(k-a.t)/(b.t-a.t):0;return Object.fromEntries(['x','y','r','gx','gy'].map(n=>[n,a[n]+(b[n]-a[n])*v]))}
function getTrackPoint(tr,t){if(tr.trackRoute){let q=tr.trackRoute,k=routeTime(tr,t),a=q.phase+q.dir*k*Math.PI/3,f=routeOffset(tr,t);return {x:q.cx+q.rx*Math.cos(a)+q.hx*Math.cos(2*a+q.twist),y:q.cy+q.ry*Math.sin(a)+q.hy*Math.sin(3*a+q.twist),...(f?{r:f.r}:{})}}if(tr.recordedTrack)return interpolateTrack(tr,t);const k=t-tr.trackAt;return {x:.49+.28*Math.sin(k*.68+tr.pathSeed)+.036*Math.sin(k*2.4),y:.53+.16*Math.sin(k*.9+tr.pathSeed*.67)}}
function trackGhostPoint(tr,t){if(tr.trackRoute&&tr.recordedTrack){let f=routeOffset(tr,t),p=getTrackPoint(tr,t),a=tr.trackRoute.twist,c=Math.cos(a),s=Math.sin(a),x=(f.gx-f.x)*1280,y=(f.gy-f.y)*720;return {x:p.x+(x*c-y*s)/1280,y:p.y+(x*s+y*c)/720}}if(tr.recordedTrack){let p=interpolateTrack(tr,t);return {x:p.gx,y:p.gy}}let p=getTrackPoint(tr,t),k=t-tr.trackAt,err=tr.trackError;const period=2.4;let cyclic=((k+tr.trackPhase)%period+period)%period;let outside=cyclic>(period*tr.trackGoal);let spread=outside?.105:Math.min(.035,err*.62);return {x:p.x+spread*Math.sin(k*8.1+tr.trackPhase)+ (outside?.095:0),y:p.y+spread*.55*Math.cos(k*6.7+tr.trackPhase)}}
function hitTarget(p,x,y,r){return !!p&&Math.hypot((x-p.x)*1280,(y-p.y)*720)<=(p.r||r)+1e-7}
function duelResult(tr,p,g){if(tr.shiftLogic){const pN=p.typed,gN=g.typed,pa=p.attempts?pN/p.attempts:0,ga=g.attempts?gN/g.attempts:0,span=s=>s.typed>1?Math.max(0,(s.lastGood??s.lastAction??0)-(s.firstAction??0)):0,ps=span(p),gs=span(g),winner=p.timedOut||!pN?'ghost':pN!==gN?(pN>gN?'player':'ghost'):pa!==ga?(pa>ga?'player':'ghost'):ps<=gs+(tr.wholeBurst?.010:.0005)?'player':'ghost';return {winner,player:pN,ghost:gN,playerSpanMs:Math.round(ps*1000),ghostSpanMs:Math.round(gs*1000),playerAccuracy:pa,ghostAccuracy:ga,timedOut:!!p.timedOut};}let n=s=>tr.mode==='type'?s.typed:s.hits,span=s=>n(s)>1?Math.max(0,(s.lastGood??s.lastAction??0)-(s.firstAction??0)):0,accuracy=s=>s.attempts?n(s)/s.attempts:0;let pp=n(p),gg=n(g),ps=span(p),gs=span(g),winner=p.firstAction==null||p.timedOut?'ghost':pp!==gg?(pp>gg?'player':'ghost'):!pp?'ghost':Math.abs(ps-gs)>.0005?(ps<gs?'player':'ghost'):accuracy(p)>=accuracy(g)?'player':'ghost';return {winner,player:pp,ghost:gg,playerSpanMs:Math.round(ps*1000),ghostSpanMs:Math.round(gs*1000),playerAccuracy:accuracy(p),ghostAccuracy:accuracy(g),timedOut:!!p.timedOut||p.firstAction==null}}
function campaignRank(p,b){
 // Local benchmarks, not statistical percentiles: aggregate authoritative reports + current boss inputs.
 const saved=p.stages.reduce((n,s)=>n+s.saved,0),lost=p.stages.reduce((n,s)=>n+s.lost,0),rescue=saved+lost?saved/(saved+lost):null,seconds=p.stages.reduce((n,s)=>n+s.time,0),ratio=b.waves?b.wins/b.waves:0;
 let attempts=p.mode==='mouse'?p.totalShots:p.stages.reduce((a,s)=>a+(s.typingChars||0),0),hits=p.mode==='mouse'?p.totalHits:p.stages.reduce((a,s)=>a+(s.typingCorrect??((s.typingChars||0)*(s.typingAcc>1?s.typingAcc/100:s.typingAcc))),0);
 let previousCorrect=hits;attempts+=b.attempts||0;hits+=b.hits||0;
 let accuracy=attempts?100*hits/attempts:0;
 let typedSec=p.mode==='type'?p.stages.reduce((a,s)=>a+(s.wpm>0&&s.typingChars>0?(s.typingCorrect??s.typingChars*(s.typingAcc>1?s.typingAcc/100:s.typingAcc))*12/s.wpm:0),0):0,wpm=p.mode==='type'?((previousCorrect+b.hits)*12/Math.max(.01,typedSec+(b.typingSeconds||0))):null;
 let list=[['top1',90,.875,375,1,97,105],['top5',75,.75,500,7/9,95,90],['top10',60,.625,620,6/9,93,80],['top20',50,.5,825,1/3,90,70]];
 let tier='below20';for(let [key,acc,rv,tm,wr,ta,tw] of list){if((rescue===null||rescue>=rv)&&ratio>=wr&&(key!=='top1'||b.waves===9&&b.wins===9)&&(p.mode==='mouse'?accuracy>=acc&&seconds<=tm:accuracy>=ta&&wpm>=tw)){tier=key;break}}
 let target=list.find(q=>q[0]===b.goal)||list[2],gaps=[],add=(v,t,txt)=>{if(v<t)gaps.push({gap:(t-v)/Math.max(.01,t),txt})};add(accuracy,p.mode==='type'?target[5]:target[1],'Improve total accuracy by confirming the target before rushing.');if(rescue!==null)add(rescue,target[2],'Rescue more civilians during the earlier stages.');if(p.mode==='mouse'&&seconds>target[3])gaps.push({gap:(seconds-target[3])/target[3],txt:'Reduce active time in the earlier stages.'});if(p.mode==='type')add(wpm,target[6],'Practice continuous accurate typing with fewer long pauses.');add(ratio,target[4],'Win more rounds against the clone.');gaps.sort((a,b)=>b.gap-a.gap);let tip=gaps.length?'CAMPAIGN TIP · '+gaps[0].txt:'CAMPAIGN GOAL · MET';
 return {tier,tip,accuracy:+accuracy.toFixed(1),attempts,hits:Math.round(hits),saved,lost,rescueRate:rescue===null?null:+(rescue*100).toFixed(1),priorActiveSeconds:+seconds.toFixed(1),bossWaves:b.waves,bossWins:b.wins,bossWaveWinRate:+(ratio*100).toFixed(1),wpm:wpm===null?null:+wpm.toFixed(1),model:'campaign-aggregate-benchmark-v1',leaderboardPercentile:false}
}
function trialScore(tr,s){
 if(tr.shiftLogic){
  if(tr.skipReload)return 0;const n=s.typed,coverage=clamp(n/Math.max(1,tr.text.length),0,1),acc=s.attempts?n/s.attempts:0;
  const speed=1-clamp(((s.doneAt??tr.dur)-tr.goAt)/Math.max(.1,tr.dur-tr.goAt),0,1);
  if(tr.duel||tr.miniBurst)return clamp(n/Math.max(1,tr.text.length),0,1);
  if(tr.wordReaction)return coverage*acc*(.70+.30*(1-clamp(((s.firstGood??s.lastGood??tr.dur)-tr.goAt)/Math.max(.1,tr.dur-tr.goAt),0,1)));
  if(tr.role==='reaction')return n?(.70+.30*(1-clamp((s.lastGood-tr.goAt)/Math.max(.1,tr.dur-tr.goAt),0,1)))*acc:0;
  if(tr.reloadBuffer)return s.reloadCompleted?coverage*(.75+.15*acc+.10*speed):0;
  if(tr.role==='accuracy')return coverage*acc;
  if(tr.role==='track')return coverage*(.55+.20*acc+.15*(s.flowN?s.flowGood/s.flowN:0)+.10*speed);
  return coverage*(.65+.20*acc+.15*speed);
 }

 // Each slot carries up to one point of wave influence. Equal scores favor the player.
 if(tr.duel){let n=tr.mode==='type'?s.typed:s.hits,acc=s.attempts?n/s.attempts:0;if(tr.v5)return clamp(n/(tr.mode==='type'?Math.max(1,tr.text.length):8),0,1);return tr.fair?Math.min(.97,n/(tr.mode==='type'?30:8)*.91)+.07*acc+(n>0?.01*(1-clamp((s.lastAction-s.firstAction),0,1)):0):Math.min(.99,n/(tr.mode==='type'?30:8)*.92)+.07*acc}
 if(tr.sync){let n=tr.mode==='type'?s.typed:s.hits,goal=tr.mode==='type'?tr.text.length:tr.targets.length,span=s.firstAction==null?tr.dur:Math.max(0,(s.lastGood??s.lastAction??0)-(tr.sharedGo?tr.goAt:s.firstAction));return clamp(n/Math.max(1,goal),0,1)*(.8+.15*(1-clamp(span/tr.dur,0,1))+.05*(s.attempts?n/s.attempts:0))}
 if(tr.miniBurst){let n=tr.mode==='type'?s.typed:s.hits,goal=tr.mode==='type'?tr.text.length:tr.targets.length,cov=clamp(n/Math.max(1,goal),0,1),acc=s.attempts?n/s.attempts:0,span=s.firstAction==null?tr.burstWindow:Math.max(0,(s.lastGood??s.lastAction??s.firstAction)-s.firstAction);return cov*(.8+.12*acc+.08*(1-clamp(span/tr.burstWindow,0,1)))}
 if(tr.kind==='track')return s.trackTime>0?clamp(s.inside/s.trackTime,0,1):0;
 if(tr.kind==='defense')return (s.defenseOk&&(!tr.strike||s.struck))?(.78+.22*(1-clamp((s.defenseTime-tr.goAt)/Math.max(.3,tr.dur-tr.goAt),0,1))):0;
 if(tr.kind==='type'||tr.kind==='flow'){
  const n=tr.text.length;let coverage=clamp(s.typed/n,0,1),acc=s.attempts?s.typed/s.attempts:0;
  if(tr.role==='accuracy'||tr.role==='rescue')return coverage*(.45+.55*acc);
  if(tr.role==='reload')return coverage*(.69+.21*acc+.10*(s.dry===0?1:0));
  if(tr.kind==='flow')return coverage*(.60+.20*acc+.12*(s.flowN?s.flowGood/s.flowN:0)+.08*(1-clamp((s.doneAt??tr.dur)/tr.dur,0,1)));
  return coverage*(.72+.18*acc+.10*(1-clamp((s.doneAt??tr.dur)/tr.dur,0,1)));
 }
 let coverage=clamp(s.hits/Math.max(1,tr.targets.length),0,1);
 if(tr.safeZone)return s.safeAt!=null&&coverage>0?coverage*(tr.v6?.65+.35*(1-clamp(Math.max(0,s.safeAt-(tr.sharedGo?tr.goAt:(s.firstAction??0)))/tr.dur,0,1)):.85+.15*(1-clamp((s.safeAt??tr.dur)/tr.dur,0,1))):0;
 if(tr.kind==='accuracy'||tr.kind==='rescue')return tr.fair?coverage*(.98+.02*(1-clamp((s.doneAt??tr.dur)/tr.dur,0,1))):coverage;
 if(tr.kind==='reload'){let acc=s.attempts?Math.min(1,s.hits/s.attempts):0;if(tr.v6){let span=s.firstAction==null?tr.dur:Math.max(0,(s.lastGood??s.lastAction??0)-s.firstAction);return coverage*(.60+.16*acc+.12*(s.dry===0?1:0)+.12*(1-clamp(span/tr.dur,0,1)))}return coverage*(.75+.15*acc+.1*(s.dry===0?1:0))}
 return coverage*(.82+.18*(1-clamp((s.doneAt??tr.dur)/tr.dur,0,1)));
}
function reloadMeasure(tr,st){if(tr.skipReload)return {skipped:true,count:0,goal:0,ms:0,attempts:0,dry:0,reloads:0};if(tr.reloadBuffer)return {count:st.typed,goal:tr.text.length,ms:Math.round(1000*Math.max(0,(st.doneAt??tr.dur)-(st.firstAction??tr.goAt))),attempts:st.attempts,dry:st.dry,reloads:st.reloadCount||0,required:1,completed:st.reloadCompleted||0};let count=tr.mode==='type'?st.typed:st.hits,goal=tr.mode==='type'?tr.text.length:tr.targets.length;return {count,goal,ms:Math.round(1000*(count>0&&st.firstAction!=null?Math.max(0,(st.lastGood??st.lastAction??st.firstAction)-(tr.sharedGo?tr.goAt:tr.v9&&tr.reloadPace&&Number.isFinite(tr.raceAt)?tr.raceAt:st.firstAction)):tr.dur)),attempts:st.attempts,dry:st.dry,reloads:st.reloadCount||0}}
function reloadCompare(a,b){if(a.some(x=>x.required)){let valid=list=>list.filter(v=>v.required&&v.completed>=v.required).length,delta=valid(a)-valid(b);if(delta)return delta;if(!valid(a))return -1;}let total=(list,key)=>list.reduce((n,v)=>n+v[key],0),ah=total(a,'count'),bh=total(b,'count');if(ah!==bh)return ah-bh;if(!ah)return -1;let am=total(a,'ms'),bm=total(b,'ms');if(Math.abs(am-bm)>1)return bm-am;let aa=total(a,'attempts'),ba=total(b,'attempts');if(aa!==ba)return ba-aa;return total(b,'dry')-total(a,'dry')}
// MOD pressure: first compare required actions completed, then actual finish times from the same start.
function pressureMeasure(tr,st){
 const defense=tr.kind==='defense',goal=defense?(tr.strike?2:1):tr.targets.length;
 const count=defense?(tr.strike?(st.struck?1:0):0)+(st.defenseOk&&(!tr.strike||st.struck)?1:0):st.hits;
 const start=defense?0:(Number.isFinite(tr.raceAt)?tr.raceAt:(tr.goAt||0));
 const end=defense?st.defenseTime:st.doneAt??st.lastGood;
 return {count,goal,ms:Math.round(1000*Math.max(0,(count===goal&&end!=null?end:tr.dur)-start)),attempts:st.attempts+(defense&&tr.strike?(st.strikeAttempts||0):0),dry:st.dry,reloads:st.reloadCount||0};
}
function pressureCompare(a,b){return reloadCompare(a,b)}
// Equal-weight normalized margins for the three Shift Happens pressure tests.
// Correct output is primary; accuracy gives a small quality component. For a
// completed reload task the faster run gets full credit and the other gets
// the speed ratio. Incomplete sequences get coverage rather than a speed bonus.
function typingPressureScores(tr,p,g){
 const relative=(a,b)=>{const max=Math.max(a,b);return max>0?{player:a/max,clone:b/max}:{player:0,clone:0}};
 if(tr.skipReload)return {player:1,clone:0};
 if(tr.kind==='defense')return relative(trialScore(tr,p),trialScore(tr,g));
 if(tr.reloadBuffer||tr.role==='reload'){
  const a=reloadMeasure(tr,p),b=reloadMeasure(tr,g);
  const coverage=x=>x.required&&x.completed<x.required?0:x.count/Math.max(1,x.goal);
  const x=coverage(a),y=coverage(b);
  if(x===1&&y===1){let best=Math.max(1,Math.min(a.ms,b.ms));return {player:best/Math.max(1,a.ms),clone:best/Math.max(1,b.ms)}}
  return {player:x,clone:y};
 }
 const value=x=>x.typed*(.8+.2*x.typed/Math.max(1,x.attempts));
 return relative(value(p),value(g));
}
function freshTrial(){return {reloadCount:0,reloadCompleted:0,hits:0,attempts:0,typed:0,doneAt:null,defenseOk:false,defenseTime:null,trackTime:0,inside:0,dry:0,closed:false,ghostIndex:0,ghostShots:0,firstAction:null,lastAction:null,lastGood:null,safeAt:null,timedOut:false,flowN:0,flowGood:0,splits:[]}}
function determineWinner(p,g){return p>g?'victory':'defeat'}
const api={typingPressureScores,pressureMeasure,pressureCompare,reloadMeasure,reloadCompare,duelResult,campaignRank,hitTarget,buildProfile,makePlan,cues,clamp,pointerAt,getTrackPoint,trackGhostPoint,trialScore,freshTrial,determineWinner,STAGES};
if(typeof module==='object'&&module.exports)module.exports=api;else root.EvilEngine=api;
})(typeof window!=='undefined'?window:globalThis);
