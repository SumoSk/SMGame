// Screen-relative motion in world units, independent of refresh rate and keyboard layout.
const keys=new Set('KeyW KeyA KeyS KeyD ArrowUp ArrowDown ArrowLeft ArrowRight KeyQ KeyE KeyR KeyF KeyT KeyG KeyZ KeyX Equal Minus NumpadAdd NumpadSubtract PageUp PageDown'.split(' '));
export function cameraMotion(held,dt,yaw,scale,height,fast){
 const down=(...ids)=>Number(ids.some(id=>held.has(id)));
 const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
 const y=down('KeyS','ArrowDown')-down('KeyW','ArrowUp');
 const c=Math.cos(yaw),s=Math.sin(yaw),d=height*.64*dt*(fast?2.25:1)/scale/Math.max(1,Math.hypot(x,y));
 return {x:(x*c+y*s)*d,y:(y*c-x*s)*d,turn:(down('KeyQ')-down('KeyE'))*dt*1.55,
  tilt:(down('KeyR','KeyT','PageUp')-down('KeyF','KeyG','PageDown'))*dt*.82,
  zoom:(down('KeyZ','Equal','NumpadAdd')-down('KeyX','Minus','NumpadSubtract'))*dt*1.48};
}
export function bindCamera(blocked){
 const held=new Set();let last=0,fast=false;
 function reset(){held.clear();fast=false;last=0;}
 window.addEventListener('blur',reset);
 document.addEventListener('visibilitychange',reset);
 document.addEventListener('focusin',e=>{if(e.target.closest?.('input,textarea,select,[contenteditable],dialog'))reset();});
 document.addEventListener('keyup',e=>{held.delete(e.code);fast=e.shiftKey;if(!held.size)last=0;},true);
 document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey){reset();return;}
  fast=e.shiftKey;
  if(e.defaultPrevented||!keys.has(e.code)||e.isComposing||blocked(e.code)||e.target?.closest?.('input,textarea,select,[contenteditable],dialog'))return;
  e.preventDefault();
  if(!held.size)last=performance.now()-8;
  held.add(e.code);
 });
 return (now,yaw,scale,h)=>{
  if(!held.size)return;
  if(blocked()){reset();return;}
  const dt=Math.min(.065,Math.max(0,(now-last)/1000));last=now;
  return cameraMotion(held,dt,yaw,scale,h,fast);
 };
}
