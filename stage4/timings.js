/* Replace either rap MP4 with a same-cut, same-timing edit without touching game code.
   Adjust only this file if a revised edit changes phrase timings or the victory transition.
   All times are in video seconds, independent of paused counterattack cutscenes. */
(function(root){
const timing={
 mouse:{patternVersion:12,instantReload:true,variationVersion:1,video:'media/mod-rap.mp4',duration:266.379320,decision:215.9,cues:[[9,31],[34,55],[58,80],[83,104],[107,126],[129,143.5],[145,171],[174,192],[195,214]],order:[0,1,2,3,4,5,7,6,8],labels:{4:'CLONE PRECISION',6:'BEAT YOUR OWN RECORD'},ultimatum:true},
 type:{patternVersion:17,instantReload:true,variationVersion:1,video:'media/shift-rap.mp4',duration:265.055782,decision:214.6,cues:[[9,31],[34,55],[58,80],[83,104],[107,126],[129,143.5],[145,169.7],[172.7,190.7],[193.7,212.7]],order:[0,1,2,3,4,5,7,6,8],labels:{4:'CLONE PRECISION',6:'120 WPM OR 0 BPM'},ultimatum:true}
};
if(typeof module==='object'&&module.exports)module.exports=timing;else root.EvilTiming=timing;
})(typeof window!=='undefined'?window:globalThis);
