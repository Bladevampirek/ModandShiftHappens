/* Lossless, file:// and HTTPS compatible rap video slices. */
(function(root){
'use strict';
const manifest={"mouse":{"chunks":[{"file":"mod-rap-00.js","bytes":16777216},{"file":"mod-rap-01.js","bytes":16777216},{"file":"mod-rap-02.js","bytes":16777216},{"file":"mod-rap-03.js","bytes":16777216},{"file":"mod-rap-04.js","bytes":16777216},{"file":"mod-rap-05.js","bytes":3461745}],"size":87347825,"name":"mod-rap"},"type":{"chunks":[{"file":"shift-rap-00.js","bytes":16777216},{"file":"shift-rap-01.js","bytes":16777216},{"file":"shift-rap-02.js","bytes":16777216},{"file":"shift-rap-03.js","bytes":16777216},{"file":"shift-rap-04.js","bytes":14415788}],"size":81524652,"name":"shift-rap"},"interview":{"chunks":[{"file":"interview-00.js","bytes":16777216},{"file":"interview-01.js","bytes":16777216},{"file":"interview-02.js","bytes":4245061}],"size":37799493,"name":"post-game-interviews"}}, pending=new Map(), cache=new Map(), progressMap=new Map();
function decode(s){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
 const raw=atob(s),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
root.CSRapReceive=(mode,index,base64)=>{
 const entry=pending.get(mode+':'+index);
 if(!entry)return;
 try{entry.bytes=decode(base64);}catch(err){entry.error=err;}
};
function loadChunk(mode,index,chunk){
 return new Promise((resolve,reject)=>{
  const key=mode+':'+index,entry={},script=document.createElement('script');
  pending.set(key,entry);
  const clean=()=>{clearTimeout(timeout);script.remove();pending.delete(key);};
  const fail=()=>{clean();reject(Error('Could not load video part '+chunk.file));};
  const timeout=setTimeout(fail,120000);
  script.onload=()=>{
   clean();
   if(entry.error||!entry.bytes||entry.bytes.length!==chunk.bytes)reject(entry.error||Error('Invalid video part '+chunk.file));
   else resolve(entry.bytes);
  };
  script.onerror=fail;
  script.src='media/rap-parts/'+chunk.file;
  document.head.append(script);
 });
}
function load(mode){
 if(!manifest[mode])return Promise.reject(Error('Unknown video mode'));
 if(cache.has(mode))return cache.get(mode);
 const task=(async()=>{
  const m=manifest[mode],chunks=[];let n=0;
  progressMap.set(mode,0);
  for(let i=0;i<m.chunks.length;i++){
   const b=await loadChunk(mode,i,m.chunks[i]);
   chunks.push(b);n+=b.length;progressMap.set(mode,n/m.size);
  }
  if(n!==m.size)throw Error('Invalid video length');
  return URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}));
 })().catch(err=>{cache.delete(mode);progressMap.set(mode,0);throw err;});
 cache.set(mode,task);
 return task;
}
root.CSRapLoader={load,progress:mode=>progressMap.get(mode)||0};
})(window);
