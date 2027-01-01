// V23 score service. The admin key remains in the server environment.
import "./leaderboard-metrics.js";
const M=(globalThis as any).CSLeaderboardMetrics;
const BASE=Deno.env.get("SUPABASE_URL")!;
const KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET="combative-sticks-ghosts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"apikey, authorization, content-type, x-cs-device","Cache-Control":"no-store"};
const LIMIT=8*1024*1024, RAW=64*1024*1024;
const table=(mode:string)=>mode==="mouse"?"combative_sticks_mod_leaderboard":mode==="type"?"combative_sticks_shift_leaderboard":null;
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
const admin=(path:string,options:RequestInit={})=>fetch(BASE+path,{...options,headers:{apikey:KEY,Authorization:"Bearer "+KEY,...(options.headers||{})}});
async function limited(s:ReadableStream<Uint8Array>|null,max:number){if(!s)throw Error("Missing body");let a:Uint8Array[]=[],n=0,reader=s.getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max)throw Error("Recording exceeds size limit");a.push(value)}}finally{await reader.cancel().catch(()=>{})}let out=new Uint8Array(n),offset=0;for(const b of a){out.set(b,offset);offset+=b.length}return out}
async function claimant(secret:string,name:string){const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret+":"+name.toLowerCase())));let hex=Array.from(hash.slice(0,16),b=>b.toString(16).padStart(2,"0")).join("");return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20,32)}
async function remove(path:string){if(!path)return;await admin("/storage/v1/object/"+BUCKET,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({prefixes:[path]})}).catch(()=>{})}
function validate(run:any){
 if(run?.format!=="cs-combative-run-v2"||run.gameVersion!=="campaign-v23-leaderboards"||run.runKind!=="campaign"||run.leaderboardEligible!==true||run.wordlist||run.captureReduced||run.captureGap)throw Error("Only fresh, standard-vocabulary V23 campaign runs are eligible.");
 if(!table(run.mode)||!["easy","standard","hard","elite"].includes(run.difficulty)||typeof run.runId!=="string"||run.runId.length>100)throw Error("Invalid campaign");
 let name=String(run.playerName||"").trim();if(!name||name.length>24||/[\u0000-\u001f\u007f]/.test(name))throw Error("Invalid player name");
 const stats=M.aggregate(run);if(stats.stages_completed<1||stats.stages_completed>4||stats.total<=0||stats.total>1000000||stats.active_ms<1000||stats.active_ms>86400000||stats.wpm>400||stats.burst_1s>100||stats.burst_5s>300)throw Error("Invalid stage measurements");
 for(const s of stats.list){
   const r=run.reports[s.stage],list=run.recordings?.[s.stage];if(!Array.isArray(list)||!list.length||list.length>750)throw Error("Missing stage recording: "+s.stage);
   if(s.stage==="stage4"){if(!list.some((a:any)=>a.reason==="victory"&&Array.isArray(a.events)&&a.events.length&&a.score?.player>=5))throw Error("Final boss victory evidence missing");}
   else {const a=list.find((x:any)=>x.attemptId===r.recordingId)||[...list].reverse().find((x:any)=>x.outcome==="victory");if(!a||a.version<4||a.outcome!=="victory"||!Array.isArray(a.events)||!a.events.length||!Array.isArray(a.strings)||!a.events.some((e:any)=>["race:kill","race:sequence"].includes(a.strings[e[1]])))throw Error("Missing full victory recording: "+s.stage)}
   if(!Number.isFinite(s.total)||s.total<0||s.correct>s.total||s.time<0||s.time>86400)throw Error("Invalid report");
 }
 return {stats,name};
}
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 try{
  const u=new URL(req.url);
  if(req.method==="GET"){
   const mode=u.searchParams.get("mode")||"",id=u.searchParams.get("id")||"",tbl=table(mode);
   if(!tbl||!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Invalid ghost"},400);
   const r=await admin("/rest/v1/"+tbl+"?id=eq."+id+"&select=ghost_path&limit=1");
   if(!r.ok)return json({error:"Ghost lookup unavailable"},503);
   const [row]=await r.json();if(!row?.ghost_path)return json({error:"Ghost is unavailable"},404);
   const path=row.ghost_path.split("/").map(encodeURIComponent).join("/");
   const g=await admin("/storage/v1/object/authenticated/"+BUCKET+"/"+path);
   if(!g.ok)return json({error:"Ghost file unavailable"},404);
   return new Response(g.body,{headers:{...cors,"Content-Type":"application/gzip","Content-Disposition":"attachment; filename=ghost.json.gz"}});
  }
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  const secret=req.headers.get("x-cs-device")||"";
  if(!/^[a-f0-9]{64}$/.test(secret))return json({error:"Missing device identity"},401);
  const bytes=await limited(req.body,LIMIT);if(bytes[0]!==31||bytes[1]!==139)throw Error("Gzip recording required");
  const decoded=await limited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),RAW);
  const run=JSON.parse(new TextDecoder().decode(decoded)),{stats,name}=validate(run);
  const player_id=await claimant(secret,name),tbl=table(run.mode)!;
  // Store one normal-run snapshot, never a ghost-race result. Only trusted service can read/write the bucket.
  const path=run.mode+"/"+player_id+"/"+crypto.randomUUID()+".json.gz";
  const encoded=path.split("/").map(encodeURIComponent).join("/");
  let row:any={player_id,player_name:name,difficulty:run.difficulty,stages_completed:stats.stages_completed,accuracy:stats.accuracy,burst_1s:stats.burst_1s,burst_5s:stats.burst_5s,performance_score:stats.performance_score,active_ms:stats.active_ms,run_id:run.runId,game_version:run.gameVersion,ghost_path:path};
  if(run.mode==="type"){row.wpm=stats.wpm;row.total_keystrokes=stats.total}else {row.total_shots=stats.total;row.input_device=run.prefs?.lightgun===true?"lightgun":run.prefs?.lightgun===false?"mouse":null;}
  // Early comparison avoids uploading a worse snapshot in normal cases; RPC makes final decision atomically.
  let prior=await admin("/rest/v1/"+tbl+"?difficulty=eq."+encodeURIComponent(run.difficulty)+"&player_id=eq."+player_id+"&select=stages_completed,performance_score,accuracy,active_ms&limit=1");
  if(prior.ok){let [p]=await prior.json();if(p){let a=[row.stages_completed,row.performance_score,row.accuracy,-row.active_ms],b=[p.stages_completed,p.performance_score,p.accuracy,-p.active_ms],i=a.findIndex((v,j)=>v!==b[j]);if(i<0||a[i]<b[i])return json({accepted:false,reason:"personal_best_retained"})}}
  const uploaded=await admin("/storage/v1/object/"+BUCKET+"/"+encoded,{method:"POST",headers:{"Content-Type":"application/gzip","x-upsert":"false"},body:bytes});
  if(!uploaded.ok)return json({error:"Ghost storage unavailable"},503);
  let rpc=await admin("/rest/v1/rpc/cs_publish_snapshot",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_mode:run.mode,p_row:row})});
  if(!rpc.ok){await remove(path);console.error("Publish failed",rpc.status,await rpc.text());return json({error:"Unable to publish score"},503)}
  let result=await rpc.json();if(!result.accepted)await remove(path);else if(result.old_path)await remove(result.old_path);
  return json({accepted:!!result.accepted,reason:result.reason||null,stages:stats.stages_completed});
 }catch(e){return json({error:e instanceof Error?e.message:"Unable to process recording"},400)}
});


