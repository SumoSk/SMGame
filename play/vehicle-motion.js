export function createMotion(){
 let previous=new Map(),current=new Map(),at=null,span=33,clock=null,simSpan=1/30;
 const out={x:0,y:0,angle:0};
 function sample(id,x,y,angle,color,kind,now,target=out){
  target.x=x;target.y=y;target.angle=angle;
  const p=previous.get(id),n=current.get(id);
  if(!id||!p||!n||p.color!==color||n.color!==color)return target;
  const dx=x-p.x,dy=y-p.y,limit=p.kind===kind?Math.min(2.5,Math.max(1.2,simSpan*8)):.8;
  const da=Math.atan2(Math.sin(angle-p.angle),Math.cos(angle-p.angle));
  if(dx*dx+dy*dy>limit*limit||Math.abs(da)>(p.kind===kind?2:1.2))return target;
  const q=Math.max(0,Math.min(1,(now-at)/span));
  target.x=p.x+dx*q;target.y=p.y+dy*q;target.angle=p.angle+da*q;return target;
 }
 function reset(){previous.clear();current.clear();at=null;clock=null;span=33;simSpan=1/30;}
 function receive(f,u,count,ids,lots,now,sim){
  if(clock!==null&&sim<clock)reset();
  // Start at the currently displayed position, not at a future snapshot.
  for(const [id,n] of current)sample(id,n.x,n.y,n.angle,n.color,n.kind,now,n);
  previous=current;
  const raw=at===null?33:Math.max(16,Math.min(100,now-at));
  span=at===null?33:span+(raw-span)*.35;
  simSpan=clock!==null&&sim>clock?Math.min(.5,sim-clock):1/30;
  clock=sim;at=now;
  current=new Map();
  const record=(id,x,y,angle,color,kind)=>{if(id&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(angle))current.set(id,{x,y,angle,color,kind});};
  if(f&&u&&ids?.length===count)for(let i=0;i<count;i++){const k=i*6;record(ids[i],f[k],f[k+1],f[k+2],u[k+5],0);}
  for(const l of lots||[])record(l.agent,l.x,l.y,l.angle,l.colorRGBA,1);
 }
 return {receive,sample,reset};
}
