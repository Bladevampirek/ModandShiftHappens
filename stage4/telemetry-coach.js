/* Shared local-only after action coach. Achievement benchmarks, not live percentiles. */
(function(root){
'use strict';
const tiers=['top20','top10','top5','top1'], labels={top20:'Top 20%',top10:'Top 10%',top5:'Top 5%',top1:'Top 1%'},diff={easy:'top20',standard:'top10',hard:'top5',elite:'top1'};
const mouseAcc=[50,60,75,90],rescue=[.5,.625,.75,.875],typeAcc=[90,93,95,97],wpm=[70,80,90,105],times={stage1:[420,300,240,180],stage2:[165,135,110,85],behemoth:[240,185,150,110]},winTargets=[5,6,7,9];
const finite=x=>typeof x==='number'&&Number.isFinite(x),round=x=>Math.round(x*10)/10,goal=d=>labels[d]?d:diff[d]||'top10';
function reloadImpact(r,attempts){if(!r)return null;const dry=Number(r.dry)||0,late=Number(r.late)||0; // Only blocked inputs, never unused rounds alone, demonstrate a penalty.
if(dry>=3&&(dry>=6||dry/Math.max(1,attempts+dry)>=.04))return {severity:Math.min(1,dry/Math.max(12,attempts)*5),text:dry+' input'+(dry===1?' was':'s were')+' blocked by empty ammunition/error rounds'+(late?' ('+late+' late reload'+(late===1?'':'s')+')':'')+'. Reload before the next active challenge when possible.'};return null}
function assess(d){
const tier=goal(d.goal||d.difficulty),i=tiers.indexOf(tier),isType=d.mode==='type'||d.mode==='typing',target=labels[tier],gaps=[],requirements=[];
function min(name,v,t,unit,tip){if(!finite(v))return;requirements.push(name+' '+round(t)+unit);if(v<t)gaps.push({severity:(t-v)/Math.max(t,1),text:name+' was '+round(v)+unit+'; the '+target+' target is '+round(t)+unit+'. '+tip})}
function max(name,v,t,unit,tip){if(!finite(v))return;requirements.push(name+' ≤ '+round(t)+unit);if(v>t)gaps.push({severity:Math.min(1,(v-t)/t),text:name+' was '+round(v)+unit+'; the '+target+' target is '+round(t)+unit+' or less. '+tip})}
if(d.stage==='stage4'){
 const needed=winTargets[i];requirements.push(needed+'/9 wave wins','survive all nine waves');
 if((d.wins||0)<needed||d.completed!==9||!d.win){
 const lost=(d.waves||[]).filter(v=>v.winner==='ghost').sort((a,b)=>(b.ghost-b.player)-(a.ghost-a.player));const v=lost[0];let tip='Complete every wave and maintain your vitals.';
 if(v){const n=v.name.toLowerCase();tip=n.includes('track')?'Keep the cursor inside the broad moving ring; make smooth corrections.':n.includes('flow')?'Keep a steady typing rhythm rather than rushing individual letters.':n.includes('reload')?'Plan reloads in safe gaps so inputs are available when the next challenge begins.':n.includes('defen')?'Wait for the cue and choose the displayed dodge.':n.includes('rescue')?'Shoot the cyan target, then move into SAFE before the timer expires.':n.includes('accur')?'Favor confirmed hits or correct keystrokes over speed.':n.includes('reaction')?'React to the active cue without jumping the start.':'Focus on a clean, continuous response to each displayed challenge.';
 if(n.includes('reload')&&!reloadImpact(d.reload,d.attempts))tip='Focus on completing the displayed challenge with fewer mistakes.';
 const harm=reloadImpact(d.reload,d.attempts);if(harm&&n.includes('reload'))tip=harm.text;
 const vline=v.name+': you '+Math.round(v.player*100)+'% vs clone '+Math.round(v.ghost*100)+'%. ';return {tier,target,met:false,requirements,text:vline+tip}}
 return {tier,target,met:false,requirements,text:tip}
 }
 return {tier,target,met:true,requirements,text:'Goal reached: '+d.wins+'/9 waves won. Keep that consistency on your next run.'}
}
if(isType){min('Typing accuracy',d.accuracy,typeAcc[i],'%','Slow slightly on difficult letters until your errors settle.');min('Typing speed',d.wpm,wpm[i],' WPM','Practice continuous phrases with fewer long pauses.')}
else{min('Accuracy',d.accuracy,mouseAcc[i],'%','Make each highlighted target contact count before increasing speed.');if(d.win)max('Active time',d.seconds,times[d.stage]?.[i]||times.stage1[i],'s','Reduce pauses and long transitions between game targets.');if(finite(d.rescueRate))min('Rescue rate',d.rescueRate*100,rescue[i]*100,'%','Prioritize the rescue cues before they expire.')}
const damage=reloadImpact(d.reload,d.attempts);if(damage&&(!d.win||gaps.length))gaps.push(damage);
gaps.sort((a,b)=>b.severity-a.severity);
if(!d.win)return {tier,target,met:false,requirements,text:gaps[0]?.text||'Complete the stage first; prioritize the incoming attack and rescue cues.'};
return {tier,target,met:!gaps.length,requirements,text:gaps[0]?.text||('Goal reached. Maintain your consistency as you move to '+(i<3?labels[tiers[i+1]]:'the next run')+'.')}
}
const rankLabels={below20:'Below Top 20%',...labels};
function earned(d){if(!d.win)return 'below20';if(d.stage==='stage1'&&rankLabels[d.earnedTier])return d.earnedTier;
 if(d.stage!=='stage4'&&(!finite(d.accuracy)||(d.mode==='type'||d.mode==='typing'?!finite(d.wpm):!finite(d.seconds))))return null;
 for(let t of tiers.slice().reverse()){if(assess({...d,goal:t}).met)return t}return 'below20'}
function rankForReport(stage,r,mode){if(!r)return null;if(rankLabels[r.earnedRank])return r.earnedRank;let x=r.performanceEnding?.metrics||{},t=r.typing?.summary||r.typing||{},typed=mode==='type'||mode==='typing',vt=r.victimsTotal??((r.rescues??0)+(r.casualties??0)),saved=r.victimsSaved??r.rescues??0,acc=typed?t.accuracy:(r.accuracy??(r.shots?100*r.hits/r.shots:0));if(typed&&finite(acc)&&acc<=1)acc*=100;
 return earned({stage,mode,win:r.win!==false&&r.outcome!=='defeat'&&r.outcome!=='loss',earnedTier:r.performanceEnding?.tier,accuracy:x.accuracy??acc,wpm:x.wpm??t.wpm,seconds:x.elapsed??r.activeSeconds??r.elapsed,rescueRate:x.rescueRate??(vt?saved/vt:undefined),wins:r.player??r.wins,completed:r.completedWaves??r.waves?.length,waves:r.waves})}
function rankSection(tier){let el=document.createElement('section');el.className='cs-earned-rank';let lab=document.createElement('span'),v=document.createElement('strong');lab.textContent='EARNED PERFORMANCE · STAGE BENCHMARK';v.textContent=(rankLabels[tier]||'Not enough recorded data').toUpperCase();v.className=tier==='below20'?'cs-gap':'cs-good';el.append(lab,v);return el}
function reloadSection(r,title='RELOAD TIMING'){const box=document.createElement('section');box.className='cs-reloads';const h=document.createElement('h3');h.textContent=title;box.append(h);const grid=document.createElement('div');grid.className='cs-reload-grid';for(const [l,k] of [['EARLY','early'],['ON TIME','onTime'],['LATE','late']]){const el=document.createElement('div');const label=document.createElement('span');label.textContent=l;const value=document.createElement('strong');value.textContent=finite(r?.[k])?r[k]:'—';if(k!=='late')value.className='cs-good';el.append(label,value);grid.append(el)}box.append(grid);const p=document.createElement('p');p.textContent=r?(r.unused??0)+' unused rounds · '+(r.dry??0)+' blocked empty inputs. Early reloads are valid and unpenalized. On time = empty, within 1.25s, no empty input.':'Reload classifications not recorded in this older run.';box.append(p);return box}
function mount(anchor,data,opts={}){if(!anchor)return;const parent=anchor.parentElement;if(!parent)return;parent.classList.add('cs-report');parent.querySelector('.cs-goal')?.remove();parent.querySelector('.cs-earned-rank')?.remove();const box=document.createElement('section');box.className='cs-goal';let result=assess(data),h=document.createElement('h3'),status=document.createElement('span'),p=document.createElement('p'),subtitle=document.createElement('small');h.textContent='PERFORMANCE GOAL · '+result.target;status.className=result.met?'cs-good':'cs-gap';status.textContent=result.met?'GOAL MET':'BELOW TARGET';h.append(status);p.textContent=result.text;subtitle.textContent='Training benchmark · '+result.requirements.join(' · ')+' · Not a live leaderboard percentile';box.append(h,p,subtitle);anchor.after(box);if(opts.reload){parent.querySelector('.cs-reloads')?.remove();box.after(reloadSection(data.reload,opts.reloadTitle))}let rank=rankSection(earned(data));rank.classList.add('cs-rank-top');let name=data.playerName||root.CSPlayerName;if(name){rank.firstElementChild.textContent=String(name).toUpperCase()+' · '+rank.firstElementChild.textContent}anchor.before(rank)}
const api={goal,labels,rankLabels,earned,rankForReport,rankSection,assess,reloadImpact,mount,reloadSection};if(typeof module==='object'&&module.exports)module.exports=api;else root.CSTelemetry=api;
})(typeof window!=='undefined'?window:globalThis);
