/* Public read-only leaderboard + server-validated, complete snapshot publishing. */
(function(){
'use strict';
const URL='https://wvycazgnkrpbvwemyjtn.supabase.co', KEY="sb_publishable_tZS9Dv08GmGdknE5BWBItQ_dX6bzcJk", endpoint=URL+'/functions/v1/combative-sticks-leaderboard';
const M=CSLeaderboardMetrics, difficulties={all:'All',easy:'Casual',standard:'Standard',hard:'Hard',elite:'Elite'};
let panel=document.createElement('div');panel.id='leaderboardPanel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
panel.innerHTML='<section class="lb-panel"><header class="lb-head"><h2 id="lbTitle"></h2><select id="lbDifficulty" aria-label="Difficulty"></select><select id="lbInputDevice" aria-label="Input device" hidden><option value="all">All inputs</option><option value="mouse">Mouse</option><option value="lightgun">Lightgun</option></select><button id="lbClose">BACK</button></header><div id="lbStatus" role="status"></div><div class="lb-scroll"><table aria-label="Top 30"><thead id="lbHead"></thead><tbody id="lbBody"></tbody></table></div><p id="lbNote"></p></section>';
document.body.append(panel);let css=document.createElement('style');css.textContent=`
#leaderboardPanel[hidden]{display:none!important}#leaderboardPanel{position:fixed;inset:0;background:#070d11e8;z-index:60;display:grid;place-items:center;padding:12px}.lb-panel{background:#11191e;color:#e3eaec;border:1px solid #48585e;width:min(900px,100%);max-height:92vh;display:flex;flex-direction:column;padding:18px;box-shadow:0 12px 40px #0009;min-width:0}.lb-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.lb-head h2{font-size:clamp(17px,3vw,23px);margin:0 auto 0 0;color:#e0bb81}.lb-head select{background:#202b31;border:1px solid #47585f;color:#eef0ed;padding:7px;font:inherit;font-size:12px}.lb-head button{padding:7px 12px;min-width:auto!important}.lb-scroll{overflow:auto;max-height:68vh;min-height:80px}.lb-panel table{border-collapse:collapse;width:100%;font-size:clamp(10px,1.55vw,13px);font-variant-numeric:tabular-nums;white-space:nowrap}.lb-panel th,.lb-panel td{text-align:left;padding:9px 6px;border-bottom:1px solid #27343a}.lb-panel th{position:sticky;top:0;background:#11191e;color:#adbabe;font-size:10px;z-index:1}.lb-panel td:first-child{color:#d6b681}.lb-panel td:nth-child(3){color:#75c9a2}.lb-player{display:flex;align-items:center;justify-content:space-between;gap:7px;min-width:100px}.lb-name{overflow:hidden;text-overflow:ellipsis;max-width:145px}.lb-panel button.lb-ghost{background:#e5bd69;color:#1b160c;border:0;border-radius:2px;padding:4px 6px;font-size:9px;letter-spacing:0;line-height:1.1;white-space:nowrap;min-height:0;min-width:0}.lb-panel button:disabled{opacity:.55}.lb-panel #lbStatus,.lb-panel #lbNote{font-size:11px;color:#b0bec1;margin:8px 0;line-height:1.45}.lb-panel #lbNote{margin-bottom:0}@media(max-width:560px){.lb-panel{padding:10px}.lb-panel td,.lb-panel th{padding:7px 3px}.lb-player{gap:4px;min-width:76px}.lb-name{max-width:75px}.lb-panel button.lb-ghost{font-size:8px;padding:3px 4px}.lb-panel table{font-size:10px}}
`;document.head.append(css);
for(const [k,v] of Object.entries(difficulties)){let o=document.createElement('option');o.value=k;o.textContent=v;$('lbDifficulty').append(o)}
const retryCache=new Map();
let mode='mouse',generation=0,sendChain=Promise.resolve(),submitting=new Set(),completed=new Set();
const headers={apikey:KEY};
function message(s){$('lbStatus').textContent=s}
function open(){mode=chosenMode;$('lbDifficulty').value=chosenDiff;$('lbInputDevice').hidden=mode!=='mouse';$('lbInputDevice').value='all';panel.hidden=false;refresh();autoRecover()}
function close(){generation++;panel.hidden=true;$('openLeaderboard').focus()}
$('openLeaderboard').onclick=open;$('lbClose').onclick=close;$('lbDifficulty').onchange=refresh;$('lbInputDevice').onchange=refresh;
window.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){e.preventDefault();close()}});
async function refresh(){let g=++generation,diff=$('lbDifficulty').value,typed=mode==='type',inputDevice=typed?'all':$('lbInputDevice').value;$('lbTitle').textContent=typed?'SHIFT HAPPENS':'MOUSE OF THE DEAD';$('lbTitle').style.color=typed?'#75d4df':'#e0bb81';
 $('lbHead').replaceChildren();let tr=document.createElement('tr');for(let c of ['#','Player',...(diff==='all'?['Difficulty']:[]),...(!typed?['Input']:[]),'Stages','Retries',...(typed?['WPM']:[]),'ACC',typed?'Keys':'Shots','1s Burst',...(typed?['5s Burst']:[])]){let th=document.createElement('th');th.textContent=c;tr.append(th)}$('lbHead').append(tr);$('lbBody').replaceChildren();
 $('lbNote').textContent=(typed?'Bursts count correct keystrokes only.':'1s burst counts all shots fired, including misses.')+' · 4 campaign stages; 4/4 means Evil Genius defeated. · Top 30 · Progress first, then performance · One best consecutive run per name and difficulty.'+(!typed?' · Input is self-reported by the Lightgun checkbox; older scores may be unspecified.':'');
 message('Loading leaderboard…');
 try{let fields='id,player_name,difficulty,updated_at,stages_completed,accuracy,burst_1s,'+(typed?'wpm,total_keystrokes,burst_5s':'total_shots,input_device');let tbl=typed?'combative_sticks_shift_leaderboard':'combative_sticks_mod_leaderboard';let r=await fetch(URL+'/rest/v1/'+tbl+'?select='+fields+(diff==='all'?'':'&difficulty=eq.'+diff)+(!typed&&['mouse','lightgun'].includes(inputDevice)?'&input_device=eq.'+inputDevice:'')+'&order=stages_completed.desc,performance_score.desc,accuracy.desc,active_ms.asc,updated_at.asc&limit=30',{headers});if(!r.ok)throw Error('HTTP '+r.status);let rows=await r.json();if(g!==generation)return;message(rows.length?rows.length+' ranked '+(rows.length===1?'run':'runs'):'No ranked players yet. Finish a stage to claim the first spot.');
 let retryEntries=[];for(let [i,row] of rows.entries()){let tr=document.createElement('tr'),cell=(v)=>{let td=document.createElement('td');td.textContent=v;tr.append(td);return td};cell(i+1);let p=cell(''),wrap=document.createElement('div'),name=document.createElement('span'),btn=document.createElement('button');wrap.className='lb-player';name.className='lb-name';name.textContent=row.player_name;name.title=row.player_name;btn.textContent='GHOST RUN';btn.className='lb-ghost';btn.onclick=()=>ghost(row,btn,mode);wrap.append(name,btn);p.append(wrap);if(diff==='all')cell(difficulties[row.difficulty]||row.difficulty);if(!typed)cell(row.input_device==='lightgun'?'Lightgun':row.input_device==='mouse'?'Mouse':'Unspecified');cell(M.stageLabel(row.stages_completed));let retryCell=cell('…');retryCell.title='Total checkpoint and stage retries';retryEntries.push({row,cell:retryCell});if(typed)cell(Number(row.wpm).toFixed(1));cell(Number(row.accuracy).toFixed(1)+'%');cell((typed?row.total_keystrokes:row.total_shots).toLocaleString());cell(row.burst_1s);if(typed)cell(row.burst_5s);$('lbBody').append(tr)}
 void fillRetries(retryEntries,g,mode);
 }catch(e){if(g===generation)message('Leaderboard unavailable. Check internet connection and try again. ('+e.message+')')}
}
async function fillRetries(entries,g,m){
 let cursor=0;async function worker(){while(cursor<entries.length&&g===generation){let {row,cell}=entries[cursor++],key=m+':'+row.id+':'+row.updated_at;try{
 let value=retryCache.get(key);if(value===undefined){let response=await fetch(endpoint+'?mode='+m+'&id='+encodeURIComponent(row.id),{headers});if(!response.ok)throw Error('Recording unavailable');let run=await readRun(await response.blob());value=0;for(const st of ['stage1','stage2','behemoth','stage4'].slice(0,row.stages_completed)){let list=run.recordings?.[st]||[],report=run.reports?.[st],last=st==='stage4'?list.findIndex(a=>a.id===report?.recordingId):list.findIndex(a=>a.attemptId===report?.recordingId);if(last<0)last=list.findLastIndex(a=>st==='stage4'?a.reason==='victory':a.outcome==='victory');if(last<0)throw Error('Incomplete retry history');value+=ghostRetryMarkers(list.slice(0,last+1),null,st).length}retryCache.set(key,value);if(retryCache.size>200)retryCache.delete(retryCache.keys().next().value)}
 if(g===generation)cell.textContent=String(value)
 }catch{if(g===generation){cell.textContent='—';cell.title='Retry history unavailable'}}}}await Promise.all([worker(),worker(),worker()])
}
async function ghost(row,btn,m){if(m!=='type'&&state?.runKind==='campaign'&&state.stage!=='complete'&&!confirm('Starting a ghost uses the active campaign slot. Export your current campaign before replacing it. Continue?'))return;btn.disabled=true;message('Loading '+row.player_name+'’s ghost…');try{let r=await fetch(endpoint+'?mode='+m+'&id='+encodeURIComponent(row.id),{headers});if(!r.ok)throw Error('Ghost recording unavailable ('+r.status+')');let d=await readRun(await r.blob());chosenMode=m;close();if(m==='type')await startAttackGhost(d);else startAttackGhost(d)}catch(e){panel.hidden=false;message(e.message)}finally{btn.disabled=false}}
const validIdentity=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const freshIdentity=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
let identityPromise=null;
function idbIdentity(){return new Promise((resolve,reject)=>{
 let request,done=false,db=null,timeout=setTimeout(()=>finish(null,Error('Device identity storage timed out')),5000);
 function finish(value,error){if(done)return;done=true;clearTimeout(timeout);if(db)db.close();if(error)reject(error);else resolve(value)}
 try{request=indexedDB.open('cs-leaderboard-identity-v1',1)}catch(e){finish(null,e);return}
 request.onupgradeneeded=()=>{let d=request.result;if(!d.objectStoreNames.contains('identity'))d.createObjectStore('identity')};
 request.onerror=()=>finish(null,request.error||Error('IndexedDB unavailable'));
 request.onblocked=()=>finish(null,Error('Device identity storage blocked'));
 request.onsuccess=()=>{
  db=request.result;if(done){db.close();return}
  try{let tx=db.transaction('identity','readwrite'),store=tx.objectStore('identity'),get=store.get('device'),value;
   get.onsuccess=()=>{value=validIdentity(get.result)?get.result:freshIdentity();if(!validIdentity(get.result))store.put(value,'device')};
   tx.oncomplete=()=>finish(value);tx.onerror=tx.onabort=()=>finish(null,tx.error||Error('Device identity could not be saved'));
  }catch(e){finish(null,e)}
 }
})}
function identity(){
 if(identityPromise)return identityPromise;
 identityPromise=(async()=>{
  // Preserve ownership on any earlier install. No write to full localStorage is needed for an existing valid ID.
  try{let existing=localStorage.getItem('cs.leaderboard.device-v1');if(validIdentity(existing))return existing}catch{}
  try{return await idbIdentity()}catch(e){
   // Only a durable fallback is acceptable: a transient random ID would lock the player's name.
   try{let id=freshIdentity();localStorage.setItem('cs.leaderboard.device-v1',id);if(localStorage.getItem('cs.leaderboard.device-v1')===id)return id}catch{}
   throw Error('Device identity cannot be saved. Browser storage is unavailable; keep your run export and enable local storage or IndexedDB.');
  }
 })().catch(e=>{identityPromise=null;throw e});
 return identityPromise
}
function resultMessage(txt,stage,runId){if(state?.runId===runId&&current===stage)frame.contentWindow?.postMessage({channel:'cs-online-v1',text:txt},'*');$('importStatus').textContent=txt}
function format(m,typed){let acc=m.total?100*m.correct/m.total:0;return (typed?m.rawWpm+' WPM · ':'')+acc.toFixed(1)+'% ACC · '+m.total+(typed?' keys':' shots')+' · '+m.burst1+' / 1s'+(typed?' · '+m.burst5+' / 5s':'')}
function canSubmit(run){return run?.runKind==='campaign'&&run.leaderboardEligible===true&&!run.rankDisqualified&&!run.wordlist&&!run.captureReduced&&!run.captureGap&&M.samePlayer(run.playerName,playerName)&&(!run.sourcePlayerName||M.samePlayer(run.sourcePlayerName,playerName))}
function snapshotKey(run,stats){return [run.runId,run.difficulty,stats.stages_completed,stats.total,stats.correct,stats.active_ms,stats.performance_score].join('|')}
function enqueue(stage){
 if(!canSubmit(state))return;
 let id=state.runId,runMode=state.mode,runDiff=state.difficulty,snapshot,key;
 try{let raw=exportData(),stats=M.aggregate(raw);if(stats.stages_completed<1)return;
  // Only submit a contiguous, already-completed stage with a complete victory recording.
  stage=M.stages[stats.stages_completed-1];
  if(!stats.list.every(s=>M.hasVictoryRecording(raw,s.stage)))return;
  key=snapshotKey(raw,stats);if(submitting.has(key)||completed.has(key))return;
  snapshot=JSON.stringify({...raw,checkpoint1Data:undefined,checkpoint2:undefined,ghostReports:undefined,ghostBossAttempt:undefined,ghostRunId:undefined,prefs:{bindings:raw.prefs?.bindings,...(raw.mode==='mouse'&&typeof raw.prefs?.lightgun==='boolean'?{lightgun:raw.prefs.lightgun}:{})},stage:stats.stages_completed===4?'complete':M.stages[stats.stages_completed]});
 }catch(e){resultMessage('Score not submitted: could not capture recording · '+e.message,stage,id);return}
 submitting.add(key);
 resultMessage('Online leaderboard · submitting completed stage…',stage,id);
 if(!panel.hidden&&mode===runMode&&$('lbDifficulty').value===runDiff)message('Submitting saved stage result…');
 sendChain=sendChain.catch(()=>{}).then(async()=>{
  let txt;
  try{
   let secret=await identity(),blob=await new Response(new Blob([snapshot]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
   let r=await fetch(endpoint,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-cs-device':secret},body:blob}),j=await r.json();
   if(!r.ok)throw Error(j.error||'HTTP '+r.status);
   if(j.accepted||j.reason==='personal_best_retained')completed.add(key);
   txt=j.accepted?'Leaderboard updated · '+M.stageLabel(j.stages)+' completed.':j.reason==='name_owned'?'Name already claimed by another device. Use another player name.':'Personal best retained · this run did not improve it.';
   if(!panel.hidden&&mode===runMode&&$('lbDifficulty').value===runDiff){await refresh();message(txt+' '+$('lbStatus').textContent)}
  }catch(e){txt='Online score not submitted · '+e.message+' · local progress remains saved.';if(!panel.hidden&&mode===runMode&&$('lbDifficulty').value===runDiff)message(txt)}
  finally{submitting.delete(key);if(txt)resultMessage(txt,stage,id)}
 });
}
function submitCurrent(){
 if(!canSubmit(state))return;
 try{let stats=M.aggregate(state);if(stats.stages_completed>0)enqueue(M.stages[stats.stages_completed-1])}catch{}
}
function autoRecover(){
 if(!state||current||!M.samePlayer(state.playerName,playerName))return;
 // Migrate only legacy own-save false flags with complete, matched victory evidence.
 // This changes in-memory campaign metadata, never the input JSON/GZ.
 if(!canSubmit(state)&&M.rankedResumeEligible(state,playerName)){
  state.leaderboardEligible=true;state.rankResumePolicy=2;persist();
 }
 submitCurrent();
}
function stageResult(stage,win){
 const id=state.runId,typed=state.mode==='type';
 if(state.runKind==='ghost'){
  const report=state.reports?.[stage];if(!report)return;
  const p=M.comparisonMetrics(stage,report,state.mode,state),g=state.ghostReports?.[stage]??null,race=stage==='stage4'?null:report.attackRace??null,sourceName=state.sourcePlayerName||'GHOST';
  // The per-stage renderer expects a structured event, not a text-only
  // leaderboard notification. Keep attack-ghost results entirely unranked.
  if(state.runId===id&&current===stage)frame.contentWindow?.postMessage({channel:'cs-online-v1',event:'ghost-comparison',comparison:{stage,typed,player:p,ghost:g,race,sourceName}},'*');
  $('importStatus').textContent='GHOST COMPARISON · YOU: '+format(p,typed)+(g?' | '+sourceName+': '+format(g,typed):'')+(race?' | Targets: '+race.player+' / '+race.clone:'')+' · Unranked';
  return;
 }
 if(win)enqueue(stage);
}
// Wait for the campaign's existing asynchronous IndexedDB restoration.
setTimeout(autoRecover,3000);
window.addEventListener('online',autoRecover);
window.CSOnline={stageResult,recover:autoRecover,submitCurrent};
})();
