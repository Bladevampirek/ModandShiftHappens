/* Snapshot-only leaderboard measurements; isolated from combat and boss calibration. */
(function(root){
'use strict';
const stages=['stage1','stage2','behemoth','stage4'];
const cleared=r=>!!r&&(r.win===true||r.outcome==='victory')&&r.win!==false;
const num=(v,d=0)=>Number.isFinite(Number(v))&&v!==null?Number(v):d;
function peak(rows,windowMs){
 let best=0,groups=new Map();
 for(const r of rows){if(!Number.isFinite(r.ms)||r.ms<0)continue;let k=r.epoch??0;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r.ms)}
 for(const a of groups.values()){a.sort((x,y)=>x-y);let i=0;for(let j=0;j<a.length;j++){while(j>i&&a[j]-a[i]>=windowMs)i++;best=Math.max(best,j-i+1)}}
 return best;
}
function rows(stage,r,mode,run){
 const t=r.typing||{},q=r.telemetry||{};
 if(mode==='type'){
  if(stage==='stage1')return (t.events||[]).filter(e=>e[6]===true||e[6]===1).map(e=>({ms:e[0],epoch:e[1]}));
  if(stage==='stage2')return (q.events||[]).filter(e=>e.correct===true).map(e=>({ms:e.ms,epoch:e.epoch??e.room}));
  if(stage==='behemoth')return (r.keyEvents||[]).filter(e=>e.ok===true).map(e=>({ms:e.ms,epoch:e.epoch??e.attack}));
  return (t.details?.rows||[]).filter(e=>e.ok===true).map(e=>({ms:e.ms,epoch:e.epoch??e.group}));
 }
 if(stage==='stage1')return (r.scenes||[]).flatMap(s=>(s.shotPoints||[]).map(p=>({ms:p[0],epoch:s.stage})));
 if(stage==='stage2')return (q.events||[]).filter(e=>typeof e.hit==='boolean').map(e=>({ms:e.ms,epoch:e.epoch??e.room}));
 if(stage==='behemoth')return (r.shotPoints||[]).filter(e=>!e.typo&&!e.typed).map(e=>({ms:e.ms,epoch:e.epoch??e.attack}));
 let a=(run?.recordings?.stage4||[]).find(x=>x.id===r.recordingId)||[...(run?.recordings?.stage4||[])].reverse().find(x=>x.reason==='victory');
 return (a?.events||[]).filter(e=>e[1]==='fire'||e[1]==='post:fire').map(e=>({ms:e[0],epoch:e[1]==='post:fire'?'post':e[2]}));
}
function stageMetrics(stage,r,mode,run){
 let t=r.typing||{},summary=t.summary||{},q=r.telemetry||{},total=mode==='type'?num(t.attempts??t.characters??(num(t.correct)+num(t.errors))):num(r.shots),correct=mode==='type'?num(t.correct??summary.correct):num(r.hits);
 total=Math.max(0,Math.trunc(total));correct=Math.max(0,Math.min(total,Math.trunc(correct)));
 let rawWpm=num(summary.wpm??t.wpm),time=num(r.elapsed??r.activeSeconds),typedSeconds=mode==='type'&&rawWpm>0?correct*12/rawWpm:0; if(mode==='type'&&stage==='stage1'&&num(summary.activeMs)>0)typedSeconds=summary.activeMs/1000;
 let a=rows(stage,r,mode,run),b1=peak(a,1000),b5=peak(a,5000);
 // Stage 4 older typing reports may lack the normalized rows. Never use erroneous characters as a fallback.
 if(mode==='type'&&stage==='stage4'&&!a.length){let rec=[...(run?.recordings?.stage4||[])].reverse().find(x=>x.reason==='victory');a=(rec?.events||[]).filter(e=>e[1]==='key'&&e[4]===1).map(e=>({ms:e[0],epoch:e[2]}));b1=peak(a,1000);b5=peak(a,5000)}
 return {total,correct,rawWpm,time,typedSeconds,burst1:Math.min(total,b1),burst5:Math.min(total,b5),saved:num(r.victimsSaved??r.rescues),lost:num(r.victimsLost??r.casualties),wins:num(r.player),waves:num(r.completedWaves??r.waves?.length),defense:r.telemetry?.defensiveMultitasking||null};
}
function aggregate(run){
 if(!['mouse','type'].includes(run?.mode))throw Error('Invalid mode');
 let list=[];for(let stage of stages){let r=run.reports?.[stage];if(!cleared(r))break;list.push({stage,...stageMetrics(stage,r,run.mode,run)})}
 const sum=k=>list.reduce((n,s)=>n+s[k],0),max=k=>Math.max(0,...list.map(s=>s[k]));
 let total=sum('total'),correct=sum('correct'),accuracy=total?100*correct/total:0,wpm=run.mode==='type'&&sum('typedSeconds')>0?correct*12/sum('typedSeconds'):0,saved=sum('saved'),lost=sum('lost'),rescue=saved+lost?saved/(saved+lost):1,active=sum('time');
 // Rank within stage progress by accuracy, speed, rescues and final-wave win rate. No cross-run aggregation.
 const pace=run.mode==='type'?Math.min(1,wpm/120):Math.min(1,correct/Math.max(1,active)*1.5);
 const boss=list.find(s=>s.stage==='stage4');const score=Math.round(100000*(.55*accuracy/100+.25*pace+.15*rescue+.05*(boss?boss.wins/Math.max(1,boss.waves):1)));
 return {stages_completed:list.length,accuracy:+accuracy.toFixed(3),wpm:+wpm.toFixed(2),total,correct,burst_1s:max('burst1'),burst_5s:max('burst5'),performance_score:score,active_ms:Math.round(active*1000),list};
}
const api={stages,cleared,peak,stageMetrics,aggregate};
if(typeof module==='object'&&module.exports)module.exports=api;else root.CSLeaderboardMetrics=api;
})(globalThis);


