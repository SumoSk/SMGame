import {perspectiveProject,projectGround} from '../render/camera.js?v=r27-graphics';
const colors={speed:'#ff335c',smart:'#42ceff',fly:'#ffe600',warp:'#00ff88'};

// Render only real air packets. The worker owns takeoff, warp time and landing.
export function focusPoint(target,poses,lotCars){
 const pose=target.agent?poses.get(target.agent):null;
 const air=target.state==='air'?lotCars.find(c=>c.agent===target.agent):null;
 const x=pose?.x??target.x,y=pose?.y??target.y;
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 return {x,y,z:(air?.altitude||0)*5,key:target.key,air};
}
export function followCenter(point,tilt,yaw){
 const shift=point.z*Math.sqrt(Math.max(0,1-tilt*tilt))/tilt;
 return {x:point.x-Math.sin(yaw)*shift,y:point.y-Math.cos(yaw)*shift};
}
export function drawFleet(ctx,v,dpr,cars,tracked,landings,now){
 if(!tracked&&!landings.length&&!cars.some(c=>c.air))return;
 const proj=(x,y,z)=>v.perspective===false?{...projectGround(x,y,v.ox,v.oy,v.scale,v.tilt,v.yaw),depth:1}:
  perspectiveProject(x,y,z,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);
 const inside=q=>q.depth>0&&q.x>=-35&&q.y>=-35&&q.x<v.w+35&&q.y<v.h+35;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineCap='round';
 const ring=(q,r,color,alpha,end=1)=>{
  ctx.beginPath();ctx.arc(q.x,q.y,r,-Math.PI/2,2*Math.PI*end-Math.PI/2);
  ctx.globalAlpha=alpha*.65;ctx.strokeStyle='#102436';ctx.lineWidth=4;ctx.stroke();
  ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
 };
 let n=0;
 for(const c of cars){
  const a=c.air;if(!a)continue;
  const z=(a.altitude||0)*5,q=proj(c.x,c.y,z+.08);if(!inside(q))continue;
  if(++n>90&&tracked?.air?.agent!==c.id)continue;
  const r=Math.max(5,Math.min(21,v.scale*.37));
  if(a.air==='warp'){
   ring(q,r,colors.warp,.3);ring(q,r,colors.warp,1,a.fraction);
   ring(q,r+4,colors.warp,.4*(1-a.fraction));
  }else if(a.air==='fly'){
   const ground=proj(c.x,c.y,0);
   if(inside(ground)&&a.altitude>.2){
    ctx.globalAlpha=.38;ctx.fillStyle='#122335';ctx.beginPath();ctx.ellipse(ground.x,ground.y,r*.72,r*.34,0,0,Math.PI*2);ctx.fill();
   }
   for(const side of [-1,1]){
    const co=Math.cos(c.angle),si=Math.sin(c.angle);
    const tail=t=>proj(c.x-co*t-si*side*.085,c.y-si*t+co*side*.085,z+.065);
    const a1=tail(.22),a2=tail(.45+.58*a.altitude);
    if(!inside(a1)||!inside(a2))continue;
    ctx.beginPath();ctx.moveTo(a1.x,a1.y);ctx.lineTo(a2.x,a2.y);
    ctx.globalAlpha=.8;ctx.lineWidth=2;ctx.strokeStyle=colors.fly;ctx.stroke();
   }
  }
 }
 for(const p of landings){
  const t=(now-p.at)/640,q=proj(p.x,p.y,.1);
  if(inside(q)&&t>=0&&t<1)ring(q,6+18*t,colors.warp,1-t);
 }
 if(tracked){
  const q=proj(tracked.x,tracked.y,tracked.z+.23);
  if(inside(q)){
   const y=q.y-Math.min(36,12+v.scale*.34);
   ctx.globalAlpha=1;ctx.fillStyle=colors[tracked.key];ctx.strokeStyle='#112238';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.moveTo(q.x-7,y-8);ctx.lineTo(q.x+7,y-8);ctx.lineTo(q.x,y);ctx.closePath();ctx.fill();ctx.stroke();
  }
 }
 ctx.restore();
}
