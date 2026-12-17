// Pure clock scheduler for a visual-only LAB experiment.
// One simulated second = one displayed game minute; traffic time is unchanged.
export const LIGHT_MODES=['fixed','three','hour'];
export const GAME_START=480;
export function lightingAt(minute){
 const m=((minute%1440)+1440)%1440;
 const sun=Math.max(0,Math.sin((m-360)*Math.PI/720));
 const az=(m-720)*Math.PI/720;
 const dx=-.8*Math.cos(az)-.6*Math.sin(az),dy=-.8*Math.sin(az)+.6*Math.cos(az);
 const length=.42+(1-sun)*.8;
 return {minute:m,ambient:.48+.28*sun,roof:.23*sun,direct:.22*sun,bottom:.065*sun,dx,dy,sx:-dx*length,sy:-dy*length,alpha:.23*sun};
}
export const FIXED_LIGHT=Object.freeze({minute:null,ambient:.76,roof:.23,direct:.22,bottom:.065,dx:-.8,dy:.6,sx:.35,sy:.24,alpha:.23});
export function createLightClock(){
 let mode=null,previous=-Infinity,wall=-Infinity,sample=null,revision=0,updates=0;
 return {update(next,simSeconds,now){
  if(!LIGHT_MODES.includes(next))next='fixed';
  const sim=Math.max(0,Number.isFinite(simSeconds)?simSeconds:0);
  const changed=next!==mode||sim<previous;
  const minute=GAME_START+sim;
  const target=next==='hour'?Math.floor(minute/60)*60:minute;
  const due=next!=='fixed'&&now-wall>=3000&&(next==='hour'?target!==sample?.absolute:target!==sample?.absolute);
  previous=sim;
  if(changed||due||!sample){
   if(changed){updates=0;mode=next;}
   sample={...(next==='fixed'?FIXED_LIGHT:lightingAt(target)),absolute:target,revision:++revision};
   wall=now;updates++;
  }
  return {light:sample,updates,minute,mode};
 },reset(){mode=null;previous=-Infinity;wall=-Infinity;sample=null;updates=0;}};
}
