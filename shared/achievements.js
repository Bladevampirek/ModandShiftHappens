/* Local, mode-scoped achievement IDs. No external backend or replay unlocks. */
(function(root){
'use strict';
const KEY='cs.achievements.v1', stages=['stage1','stage2','behemoth','stage4'];
const modes={mouse:'MOD',type:'Shift Happens'};
const diffs={easy:'Casual',standard:'Standard',hard:'Hard',elite:'Elite'};
const catalog=mode=>[
 ...Array.from({length:mode==='type'?9:5},(_,i)=>{let n=i+4;return {id:'burst_'+n,title:n+(mode==='type'&&n===12?'+':'')+(mode==='type'?' correct characters':' shots')+' in one second',detail:mode==='type'?'Correct keystrokes only.':'Actual rounds fired.'}}),
 {id:'doors_3',title:'Three doors broken',detail:'Break three different doors in one run.'},
 {id:'developer_lair',title:"Developer's Lair",detail:'Break the upstairs landing door in Stage 2.'},
 ...['Stage 1 — The Crawler','Stage 2 — The House','Stage 3 — Behemoth','Stage 4 — Evil Genius'].map((title,i)=>({id:'stage_'+(i+1),title:title+' complete',detail:'Complete the stage.'})),
 {id:'better_than_yesterday',title:"Better than yesterday’s self",detail:'Win the Evil Genius duel.'},
 ...Object.entries(diffs).map(([d,title])=>({id:'difficulty_'+d,title:title+' campaign complete',detail:'Complete all four stages on this difficulty.'})),
 {id:'final_attack',title:'Final attack thwarted',detail:'Stop Evil Genius after the credits.'},
 {id:'ghost_victory',title:'Ghost someone else’s run and win',detail:'Win a complete Attack Ghost race against a different named player.'}
];
let local={mouse:{},type:{}}, storage=null, notify=()=>{}, live=new Map();
try{storage=root.localStorage;let v=JSON.parse(storage?.getItem(KEY)||'{}');for(let m of Object.keys(modes)){for(let a of catalog(m)){if(typeof v[m]?.[a.id]==='string')local[m][a.id]=v[m][a.id]}}}catch{}
function setup(fn){notify=typeof fn==='function'?fn:()=>{}}
function data(s){if(!s.achievements||s.achievements.version!==1||s.achievements.mode!==s.mode||!s.achievements.unlocked||!Array.isArray(s.achievements.doors))s.achievements={version:1,mode:s.mode,unlocked:{},doors:[]};return s.achievements}
function award(s,id){if(!s||!modes[s.mode])return false;let a=catalog(s.mode).find(x=>x.id===id);if(!a)return false;let d=data(s),now=new Date().toISOString(),changed=false;if(!Object.hasOwn(d.unlocked,id)){d.unlocked[id]=now;changed=true}if(!local[s.mode][id]){local[s.mode][id]=now;try{storage?.setItem(KEY,JSON.stringify(local))}catch{}notify({...a,mode:s.mode,modeLabel:modes[s.mode]})}return changed}
function burst(s,n){let changed=false;for(let i=4;i<=Math.min(s.mode==='type'?12:8,n);i++)changed=award(s,'burst_'+i)||changed;return changed}
function input(s,attempt,t,kind,ok){
 if(!s||!modes[s.mode]||!Number.isFinite(t)||typeof attempt!=='string'||(s.mode==='mouse'?kind!=='shot':kind!=='typed'||ok!==true))return false;
 let key=s.runId+'|'+attempt,q=live.get(key)||[];if(q.length&&t<q.at(-1))q=[];q.push(t);while(q.length&&t-q[0]>=1000)q.shift();live.set(key,q);if(live.size>32)live.delete(live.keys().next().value);return burst(s,q.length)
}
function door(s,id){if(!s||typeof id!=='string'||!id||id.length>100)return false;let a=data(s);if(a.doors.includes(id))return false;a.doors.push(id);if(a.doors.length>=3)award(s,'doors_3');return true}
function clear(r){return !!r&&(r.win===true||r.outcome==='victory')&&r.win!==false&&r.outcome!=='defeat'}
function different(s){let name=x=>String(x||'').trim().toLowerCase();return !!name(s.sourcePlayerName)&&!!name(s.playerName)&&name(s.sourcePlayerName)!==name(s.playerName)}
function result(s,stage){
 let r=s.reports?.[stage];if(!r||s.runKind==='ghost'&&!s.ghostInputStages?.[stage])return false;let changed=false,add=id=>{changed=award(s,id)||changed};
 if(stage==='stage1'&&r.doorBreach?.source==='player')changed=door(s,'stage1:trailer-entry')||changed;
 const i=stages.indexOf(stage);if(i>=0&&clear(r))add('stage_'+(i+1));
 if(stage==='stage4'){
  if(s.runKind!=='ghost'&&r.rapVerdict==='victory')add('better_than_yesterday');
  if(s.runKind!=='ghost'&&r.postCreditsOutcome==='prevented')add('final_attack');
  if(s.runKind!=='ghost'&&!s.stageHop&&s.stage==='complete'&&stages.every(st=>clear(s.reports?.[st]))&&!different(s)){
   let d=s.difficulty||'standard';if(diffs[d]&&stages.every(st=>!s.reports[st].difficulty||s.reports[st].difficulty===d))add('difficulty_'+d);
  }
 }
 if(s.runKind==='ghost'&&s.stage==='complete'&&different(s)&&stages.slice(0,3).every(st=>s.ghostInputStages?.[st]&&clear(s.reports?.[st])&&s.reports[st].attackRace)){
  let p=0,g=0,pm=0,gm=0;for(let st of stages.slice(0,3)){let a=s.reports[st].attackRace;p+=Number(a.player)||0;g+=Number(a.clone)||0;pm+=Number(a.playerMs)||0;gm+=Number(a.cloneMs)||0}if(p>g||p===g&&pm<gm)add('ghost_victory');
 }
 return changed
}
function list(mode){return catalog(mode).map(a=>({...a,unlocked:local[mode]?.[a.id]||null}))}
function restoreOwn(s,source){let name=x=>String(x||'').trim().toLowerCase();if(!name(s.playerName)||name(source?.playerName)!==name(s.playerName)){delete s.achievements;return}if(source.achievements?.version===1&&source.achievements.mode===s.mode){let a=data(s);a.unlocked=Object.fromEntries(catalog(s.mode).filter(x=>typeof a.unlocked[x.id]==='string').map(x=>[x.id,a.unlocked[x.id]]));a.doors=[...new Set(a.doors.filter(x=>typeof x==='string'&&x.length<=100))].slice(0,200)}else delete s.achievements}
const api={catalog,list,setup,data,input,door,result,award,restoreOwn,burst};
if(typeof module==='object'&&module.exports)module.exports=api;else root.CSAchievements=api;
})(typeof window!=='undefined'?window:globalThis);
