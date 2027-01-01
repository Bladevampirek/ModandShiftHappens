(()=>{'use strict';
let fittedHost=false;
window.addEventListener('message',e=>{
 if(e.source===window.parent&&e.data?.channel==='cs-framing-v54'&&e.data.event==='host-ready')fittedHost=true;
});
function toggleLocal(doc=document){const el=doc.documentElement;try{if(doc.fullscreenElement)return Promise.resolve(doc.exitFullscreen()).catch(report);if(!el.requestFullscreen)throw Error('Fullscreen API unavailable');return Promise.resolve(el.requestFullscreen()).catch(report)}catch(e){report(e);return Promise.resolve(false)}function report(e){const b=doc.createElement('div');b.textContent='Fullscreen is unavailable in this browser or window.';b.setAttribute('role','status');b.style.cssText='position:fixed;z-index:2147483647;top:10px;left:50%;transform:translateX(-50%);padding:12px;background:#251b17;color:#f5dfc2;border:1px solid #aa8f70;pointer-events:none';doc.body.append(b);setTimeout(()=>b.remove(),3500);return false}}
function toggle(){
 if(window.parent!==window){
  // A same-origin campaign can perform the native fullscreen request
  // synchronously in this very click, just like its working submenu.
  try{
   const parent=window.parent,frame=parent.document.getElementById('gameFrame');
   if(frame?.contentWindow===window&&!frame.hidden&&parent.CSFullscreen)return parent.CSFullscreen.toggle();
  }catch(_){}
  // file:// / sandboxed frame: the existing campaign host message bridge.
  if(fittedHost){window.parent.postMessage({channel:'cs-framing-v54',event:'toggle-fullscreen'},'*');return}
 }
 return toggleLocal(document)
}
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&!e.target?.closest?.('textarea,input:not([type]),input[type=text],input[type=search],input[type=password],input[type=email],input[type=url],input[type=tel], [contenteditable=true]')){e.preventDefault();e.stopImmediatePropagation()}},true);
function bind(){for(const b of document.querySelectorAll('#full,#fullBtn,#menuFull,[data-fullscreen-button]')){b.dataset.fullscreenButton='true';b.onclick=()=>toggle()}}
document.addEventListener('click',e=>{const b=e.target.closest?.('#full,#fullBtn,#menuFull,[data-fullscreen-button]');if(b&&!b.disabled){e.preventDefault();e.stopImmediatePropagation();toggle()}},true);window.CSFullscreen={toggle,bind};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();