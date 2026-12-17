// Display timing only. Simulation keeps its independent fixed 30 Hz clock.
const INTERVAL=1000/60;
export function nextDrawTime(last,now){
 if(last!==null&&now-last<INTERVAL-.8)return null;
 if(last===null||now-last>50)return now;
 return last+Math.max(1,Math.floor((now-last+.8)/INTERVAL))*INTERVAL;
}
export function overlayDpr(w,h,dpr){return Math.min(dpr,Math.sqrt(3550000/(w*h)));}
export function panAnchor(center,anchor,world){
 if(!anchor||!world||![anchor.x,anchor.y,world.x,world.y].every(Number.isFinite))return;
 center.x+=anchor.x-world.x;center.y+=anchor.y-world.y;
}
