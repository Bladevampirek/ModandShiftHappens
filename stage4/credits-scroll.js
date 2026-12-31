/* Editable credit roll driven only by the cutscene video clock. */
(function(root){
'use strict';
const headings=new Set(['DEVELOPED BY','PROGRAMMING','MUSIC & Menu Sounds','SOUND EFFECTS','GAME TESTER','QUALITY ASSURANCE','EVIL GENIUS','SPECIAL THANKS']);
const W=1280,H=720,bursts=[[2.7,.24,.12],[6.3,.32,.19],[10.0,.35,.24],[12.6,.42,.30],[14.18,.68,.45]];
function layout(ctx,text){let rows=[],y=0;for(let raw of String(text).split(/\r?\n/)){let line=raw.trim();if(!line){y+=12;continue}let head=headings.has(line)||(/^[A-Z][A-Z &]{3,}$/.test(line)&&line.length<45);let tail=/^(Thanks for playing|\.\.\.|Wait\.|for\. \.|it \. \. \.)$/.test(line),size=head?21:tail?28:25,weight=head?'700':tail?'750':'600';ctx.font=weight+' '+size+'px Arial, sans-serif';let group=[],part='';for(let word of line.split(' ')){let next=part?part+' '+word:word;if(part&&ctx.measureText(next).width>950){group.push(part);part=word}else part=next}if(part)group.push(part);for(let value of group){rows.push({text:value,y:y+size*.5,size,weight,head,tail});y+=size+6}if(head)y+=1}return rows}
function offset(t,lastY,cfg){let start=H+20,end=H*(cfg.finishY??.25)-lastY;return start+(end-start)*Math.max(0,Math.min(1,t/(cfg.duration||15)))}
function staticLevel(t){let n=0;for(let [start,duration,power] of bursts){let u=(t-start)/duration;if(u>=0&&u<=1)n=Math.max(n,Math.sin(Math.PI*u)*power)}return n}
const layoutCache=new WeakMap();
function render(canvas,t,cfg=root.EvilCreditsText){if(!canvas||!cfg)return;let ctx=canvas.getContext('2d'),cache=layoutCache.get(canvas);if(!cache||cache.text!==cfg.text){cache={text:cfg.text,rows:layout(ctx,cfg.text)};layoutCache.set(canvas,cache)}let rows=cache.rows,last=rows.at(-1);ctx.clearRect(0,0,W,H);if(!last)return;
 const off=offset(t,last.y,cfg);
 // Transparent center gradient keeps rain, trailer, fire and lightning visible.
 let g=ctx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(3,6,12,.07)');g.addColorStop(.2,'rgba(3,6,12,.45)');g.addColorStop(.5,'rgba(3,6,12,.64)');g.addColorStop(.8,'rgba(3,6,12,.45)');g.addColorStop(1,'rgba(3,6,12,.07)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 for(let r of rows){let y=off+r.y;if(y<-45||y>H+45)continue;ctx.font=r.weight+' '+r.size+'px Arial, sans-serif';ctx.lineWidth=4;ctx.strokeStyle='rgba(0,0,0,.85)';ctx.strokeText(r.text,W/2,y);ctx.fillStyle=r.head?'#f5cf90':r.tail?'#f4e8ff':'#f6f7f8';ctx.fillText(r.text,W/2,y)}
 let power=staticLevel(t);if(power>0){let seed=(Math.floor(t*30)+1)*719;let rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};ctx.fillStyle='rgba(18,5,29,'+(power*.48)+')';ctx.fillRect(0,0,W,H);for(let i=0;i<Math.round(55*power);i++){let y=Math.floor(rand()*H),x=rand()*W,wide=20+rand()*W*.9;ctx.fillStyle=i%3===0?'rgba(217,148,255,'+(power*.65)+')':'rgba(225,240,244,'+(power*.36)+')';ctx.fillRect(x,y,wide,1+rand()*3)}for(let y=0;y<H;y+=5){ctx.fillStyle='rgba(3,5,8,'+(power*.25)+')';ctx.fillRect(0,y,W,1)}}
}
const api={layout,offset,staticLevel,render,bursts};if(typeof module==='object'&&module.exports)module.exports=api;else root.EvilCreditsScroll=api
})(typeof window!=='undefined'?window:globalThis);
