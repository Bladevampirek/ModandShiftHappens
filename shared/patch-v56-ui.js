
(function(){
'use strict';
const cfg={lightgun:false,cursor:'crosshairs',color:'#64e3ef',mode:null};
let pressAt=0;
function apply(p={},mode){
 cfg.mode=mode||cfg.mode;cfg.lightgun=cfg.mode==='mouse'&&p.lightgun===true;cfg.cursor=['dot','crosshairs','none'].includes(p.playerCursor)?p.playerCursor:'crosshairs';cfg.color=/^#[0-9a-f]{6}$/i.test(p.cursorColor||'')?p.cursorColor:'#64e3ef';
 document.documentElement.classList.toggle('cs-lightgun',cfg.lightgun);
 document.documentElement.dataset.csPlayerCursor=cfg.mode==='mouse'?cfg.cursor:'default';
 document.documentElement.style.setProperty('--cs-player-color',cfg.color);
}
window.CSPatchUI={apply,get prefs(){return {...cfg}}};
window.addEventListener('message',e=>{if(e.source!==window.parent||e.data?.channel!=='combative-campaign-v1'||e.data.event!=='configure')return;let c=e.data.config||{};apply(c.prefs,c.mode||c.run?.mode)});
document.addEventListener('pointerdown',e=>{
 if(!cfg.lightgun||e.button!==0||!e.isPrimary)return;
 const b=e.target?.closest?.('button');if(!b||b.disabled||b.hidden||!b.getClientRects().length)return;
 // No gameplay canvas or hold-to-skip region is treated as a menu button.
 e.preventDefault();e.stopImmediatePropagation();pressAt=performance.now();b.click();
},true);
document.addEventListener('click',e=>{if(cfg.lightgun&&e.isTrusted&&e.detail>0&&performance.now()-pressAt<1000){e.preventDefault();e.stopImmediatePropagation()}},true)
})();
