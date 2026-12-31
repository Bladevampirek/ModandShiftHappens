/* Shift Happens report slots, shared between stages. Read-only: gameplay,
   campaign ranking, and the recorded input streams are not modified. */
(function(root){
'use strict';
const n=x=>typeof x==='number'&&Number.isFinite(x)?x:null, esc=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(x,s='')=>n(x)==null?'—':String(Math.round(x*10)/10)+s;
function peak(rows,limit){let a=rows.filter(x=>x.ok),i=0,b=null;for(let j=0;j<a.length;j++){while(i<j&&(a[j].epoch!==a[i].epoch||a[j].ms-a[i].ms>=limit))i++;let count=j-i+1,span=a[j].ms-a[i].ms;if(!b||count>b.count||count===b.count&&span<b.span){let times=a.slice(i,j+1).map(k=>k.ms);b={count,span,splits:times.slice(1).map((t,k)=>Math.round(t-times[k])),wpm:count*12000/limit}}}return b}
const first=(...xs)=>xs.find(x=>x!==null&&x!==undefined);
function normalize(stage,r,opt={}){
 const t=r.typing||{},q=r.telemetry||{},sum=t.summary||t;
 let rows=[],best=[],worst=[],splits=[],reload,active=r.elapsed??r.activeSeconds,rollovers,recoveries,switches,resumes,weak=[],clean=first(t.bestStreak,t.bestCleanStreak,q.bestClean);
 if(stage==='stage1'){
  rows=(t.events||[]).map(e=>({ms:e[0],group:'Chapter '+e[1],epoch:e[1],phrase:e[2],key:e[4],expected:e[5],ok:!!e[6],gap:e[7]}));
  best=sum.best||[];worst=sum.worst||[];weak=sum.weak||[];reload=t.reloadTiming;
  rollovers=t.rollovers;recoveries=t.recoveries;switches=t.cancels;resumes=t.resumes;
  splits=(r.scenes||[]).map(s=>({name:s.name||'Chapter '+s.stage,seconds:s.timeSpent??s.duration}));
 }else if(stage==='stage2'){
  rows=(q.events||[]).filter(e=>typeof e.correct==='boolean').map(e=>({ms:e.ms,group:(r.scenes||[]).find(s=>s.id===e.room||s.room===e.room)?.encounter||String(e.room),epoch:e.epoch??e.room,phrase:e.room,key:e.key,ok:e.correct}));
  best=q.bestPhrases||sum.best||[];worst=q.worstPhrases||sum.worst||[];weak=q.weak||sum.weak||[];reload=q.reloadTiming;
  splits=(r.scenes||[]).map(s=>({name:[s.area,s.encounter,s.cleared===true?'CLEARED':s.cleared===false?'INCOMPLETE':null].filter(Boolean).join(' · '),seconds:s.time}));
 }else if(stage==='behemoth'){
  rows=(r.keyEvents||opt.keyEvents||[]).map(e=>({ms:e.ms,group:'Attack '+e.attack,epoch:e.epoch??e.attack,phrase:e.attack+'|'+e.word,key:e.ch,expected:e.expected,ok:!!e.ok}));
  best=t.best||[];worst=t.worst||[];weak=t.weak||[];reload=q.performance?.reloadTiming;
  // Use individual completed words when the native key stream identifies them.
  let ranked=[],current=null;for(let e of r.keyEvents||opt.keyEvents||[]){if(!e.word)continue;let id=e.attack+'|'+e.word;if(!current||current.id!==id)current={id,text:e.word,first:e.ms,typed:''};if(e.ok)current.typed+=e.ch;if(current.typed===current.text){if(current.text.length>=3)ranked.push({text:current.text,wpm:current.text.length*12000/Math.max(1000,e.ms-current.first)});current=null}}
  if(ranked.length){ranked.sort((a,b)=>b.wpm-a.wpm);best=ranked.slice(0,3);worst=ranked.slice(-3).reverse()}
  rollovers=t.rollovers;recoveries=t.recoveries;
  splits=(q.phaseSeconds||[]).map(s=>({name:s.phase,seconds:s.seconds}));
 }else if(stage==='stage4'){
  if(t.details&&!opt.plan)return t.details;const events=opt.events||r.recording?.events||[],plan=opt.plan||[],trials=new Map(plan.flatMap(w=>(w.trials||[]).map(tr=>[tr.id,{...tr,wave:w.index+1}])));
  rows=events.filter(e=>e[1]==='key').map(e=>{let tr=trials.get(e[2]);return {ms:e[0],group:'Wave '+(tr?.wave??Math.floor(e[2]/10)+1),epoch:e[2],phrase:e[2],key:e[3],ok:e[4]===1,progress:e[5],text:tr?.text}});
  let groups=new Map();for(let e of rows){if(!groups.has(e.phrase))groups.set(e.phrase,[]);groups.get(e.phrase).push(e)}
  const ranked=[...groups.values()].filter(a=>a[0].text?.length>=3&&a.at(-1).progress===a[0].text.length).map(a=>({text:a[0].text,wpm:a[0].text.length*12000/Math.max(1000,a.at(-1).ms-a[0].ms)})).sort((a,b)=>b.wpm-a.wpm);
  best=ranked.slice(0,3);worst=ranked.slice(-3).reverse();reload=r.reloads;
  splits=(r.waves||[]).map(w=>({name:w.name,seconds:w.liveMetrics?.seconds}));
  if(!rows.length&&t.details)return t.details;
 }
 rows=rows.filter(k=>Number.isFinite(k.ms)).sort((a,b)=>a.ms-b.ms);
 let prev=null,micro=0,flow=0,longest=0,streak=0,bestStreak=0,recovery=0,pending=false,errorsByKey={};
 for(let k of rows){
  if(k.gap===undefined)k.gap=prev&&prev.epoch===k.epoch&&prev.phrase===k.phrase?Math.max(0,k.ms-prev.ms):null;
  if(n(k.gap)!=null){if(k.gap>=500)flow++;else if(k.gap>=200)micro++;longest=Math.max(longest,k.gap)}
  if(k.ok){bestStreak=Math.max(bestStreak,++streak);if(pending){recovery++;pending=false}}
  else{streak=0;pending=true;let ch=k.expected||k.key;if(ch!=null)errorsByKey[ch]=(errorsByKey[ch]||0)+1}
  prev=k
 }
 const correct=first(t.correct,rows.length?rows.filter(x=>x.ok).length:null),attempts=first(t.attempts,t.characters,rows.length||null,(n(t.correct)!=null&&n(t.errors)!=null?t.correct+t.errors:null)),errors=first(t.errors,n(attempts)!=null&&n(correct)!=null?attempts-correct:null);
 let p1=peak(rows,1000),p5=peak(rows,5000);
 // Old reports often keep correct-only peaks even when raw rows are absent.
 function oldPeak(p){return p&&n(p.count)!=null&&(p.correctCount==null||p.correctCount===p.count)?{count:p.count,span:p.spanMs??p.span,splits:p.splitsMs??p.splits??[],wpm:p.wpm}:null}
 if(!rows.length){p1=oldPeak(stage==='behemoth'?q.peak1Correct:t.peak1);p5=oldPeak(t.peak5||q.peak5)}
 const data={rows,best,worst,weak:weak.length?weak:Object.entries(errorsByKey).sort((a,b)=>b[1]-a[1]).slice(0,5),correct,attempts,errors,accuracy:first(sum.accuracy,t.accuracy,n(attempts)&&n(correct)!=null?100*correct/attempts:null),wpm:first(sum.wpm,t.wpm),clean:first(clean,rows.length?bestStreak:null),p1,p5,micro:first(t.microPauses,q.microPauses,rows.length?micro:null),flow:first(t.flowBreaks,q.flowBreaks,rows.length?flow:null),longest:first(t.longestGap,q.longestGap,rows.length?longest:null),rollovers,recoveries:first(recoveries,rows.length?recovery:null),switches,resumes,reload,active,splits};
 return data
}
function mount(el,stage,report,opt={}){
 if(!el)return;const d=normalize(stage,report,opt);
 el.classList.add('cs-shift-report');
 // Scoped styling only for this report; the MOD result DOM is untouched.
 if(!document.getElementById('cs-shift-report-style')){let s=document.createElement('style');s.id='cs-shift-report-style';s.textContent='.cs-shift-report{font-size:12px;color:#d4dedd;line-height:1.45}.cs-shift-report h3{margin:14px 0 7px;font-size:13px;color:#dfbb8b;letter-spacing:.08em}.cs-shift-report .coach-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.cs-shift-report .coach-list{background:#24303885;border:1px solid #465358;padding:8px;min-width:0}.cs-shift-report .coach-list b{font-size:10px;color:#afd1c2}.cs-shift-report .coach-row{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid #53626955;overflow-wrap:anywhere}.cs-shift-report .coach-row strong{white-space:nowrap}.cs-shift-report .cs-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:1px;background:#435258;padding:1px}.cs-shift-report .cs-slots div{background:#17242b;padding:8px;display:grid;gap:3px}.cs-shift-report .cs-slots small{font-size:10px;color:#b9c9cc}.cs-shift-report .cs-slots strong{font-size:19px;color:#eee4d2}.cs-shift-report canvas{display:block;width:100%;height:auto;max-height:270px;object-fit:contain;background:#11181d;border:1px solid #4d6064}.cs-shift-report .cs-key-controls{display:flex;gap:8px;margin:8px 0}.cs-shift-report select,.cs-shift-report input{min-width:0;flex:1}.cs-shift-report select{background:#222e34;color:#e8dbb9;border:1px solid #59656a;padding:5px}@media(max-width:560px){.cs-shift-report .coach-grid{grid-template-columns:1fr}}';document.head.append(s)}
 const slots=a=>'<div class="cs-slots">'+a.map(([l,v])=>'<div><small>'+esc(l)+'</small><strong'+(['EARLY','ON TIME'].includes(l)?' style="color:#83d5b3"':'')+'>'+esc(v)+'</strong></div>').join('')+'</div>';
 const list=a=>a.length?a.map(p=>'<div class="coach-row"><span>'+esc(p.text??p.word??p.name)+'</span><strong>'+esc(fmt(p.wpm,' WPM'))+'</strong></div>').join(''):'<p>No completed phrases recorded.</p>';
 const peakText=(p,seconds)=>p?'<p>'+esc(p.count+' correct keys / '+seconds+'s · '+fmt(p.wpm??p.count*12/seconds,' WPM')+' · '+fmt(p.span,' ms')+' span')+'</p><p>Key-to-key splits: '+esc(p.splits?.length?p.splits.map(x=>x+' ms').join(' → '):'single input')+'</p>':'<p>No recorded burst.</p>';
 const re=d.reload;
 el.innerHTML=(opt.timeline!==false?'<h3>KEYSTROKE &amp; FLOW ANALYSIS</h3><div class="cs-key-controls"><select aria-label="Encounter"></select><input type="range" min="0" max="1000" value="1000" aria-label="Keystroke timeline"></div><canvas width="960" height="310"></canvas><p class="cs-key-summary"></p>':'')+
 (opt.totals===false?'':slots([['TOTAL KEYSTROKES',fmt(d.attempts)],['CORRECT',fmt(d.correct)],['TYPOS',fmt(d.errors)],['WPM',fmt(d.wpm)],['ACCURACY',fmt(d.accuracy,'%')],['BEST CLEAN STREAK',fmt(d.clean)]]))+
 '<h3>TYPING PERFORMANCE</h3><div class="coach-grid"><div class="coach-list"><b>FASTEST 3 PHRASES</b>'+list(d.best)+'</div><div class="coach-list"><b>SLOWEST 3 PHRASES</b>'+list(d.worst)+'</div></div>'+
 '<h3>FLOW AND BURSTS</h3>'+slots([['MICRO-PAUSES',fmt(d.micro)],['FLOW BREAKS',fmt(d.flow)],['LONGEST GAP',fmt(d.longest,' ms')],['KEY ROLLOVERS',fmt(d.rollovers)],['ERROR RECOVERIES',fmt(d.recoveries)],['TARGET SWITCHES',fmt(d.switches)],['RESUMES',fmt(d.resumes)]])+
 '<h3>FASTEST 1-SECOND BURST / SPLIT TIMES</h3>'+peakText(d.p1,1)+'<h3>PEAK 5-SECOND BURST / SPLIT TIMES</h3>'+peakText(d.p5,5)+
 (opt.reload===false?'':'<h3>8 ERROR ROUNDS / RELOAD TIMING</h3>'+slots([['EARLY',fmt(re?.early)],['ON TIME',fmt(re?.onTime)],['LATE',fmt(re?.late)],['UNUSED ROUNDS',fmt(re?.unused)],['BLOCKED INPUTS',fmt(re?.dry)]])+'<p>Early reloads are valid and unpenalized.</p>')+
 '<h3>PERFORMANCE COACH</h3><p>'+esc(d.weak.length?'Practice recurring typo keys: '+d.weak.map(([k,v])=>(k===' '?'SPACE':k)+' ('+(typeof v==='number'?v:v.errors)+')').join(', '):d.rows.length?'No recurring typo keys detected.':'No detailed typing errors recorded.')+'</p>'+
 '<h3>TIME SPENT / ENCOUNTER SPLITS</h3><p>Active gameplay: '+esc(fmt(d.active,'s'))+' · excludes pauses and cutscenes.</p><div class="coach-list">'+(d.splits.length?d.splits.map(x=>'<div class="coach-row"><span>'+esc(x.name)+'</span><strong>'+esc(fmt(x.seconds,'s'))+'</strong></div>').join(''):'<p>No encounter splits recorded.</p>')+'</div><p>— = not recorded or not applicable.</p>';
 if(opt.timeline!==false){const sel=el.querySelector('select'),scrub=el.querySelector('input'),canvas=el.querySelector('canvas'),summary=el.querySelector('.cs-key-summary'),groups=[...new Set(d.rows.map(k=>k.group))];if(!groups.length){sel.disabled=scrub.disabled=true;summary.textContent='No recorded keystroke timeline.'}for(let name of groups){let o=document.createElement('option');o.textContent=name;o.value=name;sel.append(o)}
  const draw=()=>{let g=canvas.getContext('2d');if(!g)return;let a=d.rows.filter(k=>k.group===sel.value),start=a[0]?.ms||0,span=Math.max(1,(a.at(-1)?.ms||0)-start),limit=span*(+scrub.value/1000);g.fillStyle='#11181d';g.fillRect(0,0,960,310);g.strokeStyle='#34454a';for(let y=30;y<=270;y+=60){g.beginPath();g.moveTo(38,y);g.lineTo(945,y);g.stroke()}let visible=a.filter(k=>k.ms-start<=limit);for(let k of visible){let h=Math.max(3,Math.min(240,(k.gap||0)*.24));g.fillStyle=!k.ok?'#ed786a':k.gap>=500?'#e6aa74':'#83d5b3';g.fillRect(38+(k.ms-start)/span*900,270-h,Math.max(2,Math.min(7,900/Math.max(1,a.length))),h)}summary.textContent=visible.length+' keystrokes · '+visible.filter(k=>!k.ok).length+' errors · '+(limit/1000).toFixed(2)+'s · Green: correct | Red: typo | Amber: flow break'};
  if(groups.length){sel.value=groups[0];sel.onchange=()=>{scrub.value=1000;draw()};scrub.oninput=draw;draw()}
 }
 return d
}
function updatePeak(el,d){if(!el||!d)return;for(let cell of el.children){let label=cell.querySelector('small,span'),value=cell.querySelector('strong');if(!value)continue;let title=(label?.textContent||cell.firstChild?.textContent||'').trim().toUpperCase();if(title==='PEAK 1S'||title==='PEAK 1-SECOND BURST')value.textContent=d.p1?d.p1.count+(title==='PEAK 1-SECOND BURST'?' keys/s':''):'—';if(title==='PEAK 5S WPM'||title==='BEST 5 SEC'||title==='BEST 5-SEC WPM')value.textContent=d.p5?fmt(d.p5.wpm??d.p5.count*2.4,' WPM'):'—';}}
const api={normalize,mount,peak,updatePeak};if(typeof module==='object'&&module.exports)module.exports=api;else root.CSShiftReport=api
})(typeof window!=='undefined'?window:globalThis);
