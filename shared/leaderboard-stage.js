(function(){
'use strict';
const fmt=(v,s='')=>v==null||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString(undefined,{maximumFractionDigits:1})+s;
const acc=v=>v&&v.total>0?fmt(100*v.correct/v.total,'%'):'—';
const time=v=>v==null?'—':Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
function make(tag,text,cls){let n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function table(box,title,head,rows){let h=make('h4',title);box.append(h);let t=make('table',null,'cs-ghost-table'),thead=make('thead'),rh=make('tr');
 for(let x of head)rh.append(make('th',x));thead.append(rh);t.append(thead);let body=make('tbody');
 for(let row of rows){let tr=make('tr');for(let [i,x] of row.entries())tr.append(make(i===0?'th':'td',x));body.append(tr)}t.append(body);box.append(t)}
function renderComparison(root,c){
 document.getElementById('cs-ghost-comparison')?.remove();
 document.getElementById('cs-online-result')?.remove();
 let box=make('section');box.id='cs-ghost-comparison';box.setAttribute('aria-label','Ghost run comparison');
 box.append(make('h3','ATTACK GHOST · STAGE COMPARISON'));
 let p=c.player,g=c.ghost,r=c.race,typed=c.typed;
 if(r){let winner=r.player===r.clone?(r.playerMs===r.cloneMs?'TIE':r.playerMs<r.cloneMs?'YOU WIN':'GHOST WINS'):r.player>r.clone?'YOU WIN':'GHOST WINS';
  box.append(make('p',(r.player+r.clone?winner+' · ':'')+'YOU '+r.player+' : '+r.clone+' GHOST · Unranked','cs-ghost-score'));
  let rows=[['Matched regular eliminations',fmt(r.playerKills),fmt(r.cloneKills)],['Matched boss interruptions',fmt(r.playerSequences),fmt(r.cloneSequences)],['Actual boss hits',fmt(r.playerBossHits),fmt(r.cloneBossHits)],['Actual boss HP damage',fmt(r.playerBossDamage),fmt(r.cloneBossDamage)]];
  if(c.stage==='stage2')rows=rows.slice(0,1);
  if(c.stage!=='stage4')rows.push(['Rescues won',fmt(r.playerRescues||0),fmt(r.cloneRescues||0)],['Rescue opportunities lost to opponent',fmt(r.playerRescueMisses||0),fmt(r.cloneRescueMisses||0)]);
  rows.push(['Matched targets / sequences',fmt(r.player),fmt(r.clone)]);
  table(box,'THIS LIVE GHOST RACE',['Metric','YOU','GHOST'],rows);
  box.append(make('p','Only actual hits and completed interruptions count. Lost rescue opportunities count against the slower racer, but are not civilian deaths. Unmatched live targets: '+(r.unmatched||0)+'. Boss damage is measured in game HP units.'));
 }
 if(c.stage==='stage4'&&g){
  let result=p.wins===g.wins?'TIED SCORE':p.wins>g.wins?'YOU WIN THE COMPARISON':'GHOST WINS THE COMPARISON';
  box.append(make('p',result+' · YOU '+p.wins+' : '+g.wins+' '+c.sourceName+' · Unranked','cs-ghost-score'));
 }
 if(g){
 let rows=[],both=(name,fn)=>rows.push([name,fn(p),fn(g)]);
 if(typed)both('Average WPM',v=>fmt(v.rawWpm));
 both('Accuracy',acc);both(typed?'Total keystrokes':'Total shots',v=>fmt(v.total));both(typed?'Correct keystrokes':'Hits',v=>fmt(v.correct));
 both(typed?'Best 1s · correct characters':'Best 1s · shots',v=>fmt(v.burst1));
 if(typed)both('Best 5s · correct WPM',v=>fmt(v.burst5*12/5));
 both('Stage time',v=>time(v.time));
 if(c.stage!=='stage4'){both('Civilians saved (stage outcome)',v=>fmt(v.saved));both('Civilian deaths (stage outcome)',v=>fmt(v.lost))}
 if(p.health!=null||g.health!=null)both('Final vitality',v=>fmt(v.health,'%'));
 if(p.dodges!=null||g.dodges!=null)both(c.stage==='behemoth'?'Successful cover attacks':'Successful dodges',v=>fmt(v.dodges));
 if(p.reload||g.reload){for(let [key,label] of [['early','Early reloads'],['onTime','On-time reloads'],['late','Late reloads']])both(label,v=>fmt(v.reload?.[key]))}
 if(c.stage==='stage4')both('Waves won',v=>v.waves?fmt(v.wins)+' / '+fmt(v.waves):fmt(v.wins));
 both('Stage result',v=>v.cleared==null?'—':v.cleared?'Cleared':'Incomplete');
 table(box,'RECORDED PERFORMANCE BASELINE',['Metric','YOU',c.sourceName+' (GHOST)'],rows);
 box.append(make('p',c.stage==='stage4'?'The ghost column is the imported player’s own recorded final-boss result, not the Evil Genius clone’s score. The wave-by-wave boss report below remains unchanged.':'Your input statistics exclude ghost hits and keystrokes. Live stage civilian outcomes include both racers; the rescue wins and lost opportunities above attribute the competitive credit. The recorded ghost column is the original successful campaign baseline.'));
 }else box.append(make('p','No recorded baseline is available for this stage.'));
 root.before(box);root.setAttribute('data-ghost-detail','player');
 if(!document.getElementById('cs-ghost-css')){let css=make('style');css.id='cs-ghost-css';css.textContent='#cs-ghost-comparison{margin:12px 0;padding:13px;border:1px solid #52616a;border-left:3px solid #c38ceb;background:#111c24;color:#e8ebea;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;font:13px system-ui;text-align:left}#cs-ghost-comparison h3{color:#e6be82;font-size:15px;margin:0 0 10px}#cs-ghost-comparison h4{color:#bbcbd0;font-size:11px;letter-spacing:.06em;margin:14px 0 5px}#cs-ghost-comparison p{font-size:11px;margin:7px 0;color:#b4c2c9;line-height:1.4}#cs-ghost-comparison .cs-ghost-score{font-size:16px;color:#e6be82;font-weight:750}.cs-ghost-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;line-height:1.3}.cs-ghost-table th,.cs-ghost-table td{border-bottom:1px solid #34424b;padding:6px 5px;text-align:right;font-weight:500}.cs-ghost-table th:first-child{text-align:left;width:46%;color:#c4d0d4}.cs-ghost-table td:nth-child(2),.cs-ghost-table thead th:nth-child(2){color:#78dfdf}.cs-ghost-table td:nth-child(3),.cs-ghost-table thead th:nth-child(3){color:#d6a6f4}.cs-ghost-table thead th{font-size:10px;overflow-wrap:anywhere}';document.head.append(css)}
}
window.addEventListener('message',e=>{if(e.source!==window.parent||e.data?.channel!=='cs-online-v1')return;
 let root=document.getElementById('coachEnd')||document.getElementById('resultCoach')||document.getElementById('resultMeta')||document.querySelector('#dialog .result-stats');
 if(!root)return;
 if(e.data.event==='ghost-comparison'&&e.data.comparison){renderComparison(root,e.data.comparison);return}
 if(typeof e.data.text!=='string')return;
 document.getElementById('cs-ghost-comparison')?.remove();let box=document.getElementById('cs-online-result');
 if(!box){box=document.createElement('p');box.id='cs-online-result';box.style.cssText='font-size:12px;color:#e3c482;margin:10px 0;line-height:1.4;border-top:1px solid #647078;padding-top:8px';root.after(box)}box.textContent=e.data.text;
});
const bossPanel=document.getElementById('resultPanel');
if(bossPanel&&typeof MutationObserver!=='undefined')new MutationObserver(()=>{
 if(bossPanel.hidden){document.getElementById('cs-ghost-comparison')?.remove();document.getElementById('cs-online-result')?.remove();}
}).observe(bossPanel,{attributes:true,attributeFilter:['hidden']});
})();
