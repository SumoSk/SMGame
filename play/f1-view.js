import {perspectiveProject,projectGround} from '../render/camera.js?v=r44.19';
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
const paint=new Map([[0xff1744ff,colors.speed],[0x00bfffff,colors.smart],[0xffe600ff,colors.fly],[0xb34affff,colors.warp],[0x00ff66ff,colors.warp]]);
const spectrum=['#ff5179','#ffad53','#fff28f','#45ffc5','#38deff','#8390ff','#d97fff'];
const tau=Math.PI*2;
function bloom(g,x,y,r,col,alpha){
 const a=g.createRadialGradient(x,y,0,x,y,r);
 a.addColorStop(0,'#ffffff');a.addColorStop(.23,col);a.addColorStop(1,col+'00');
 g.globalAlpha=alpha;g.fillStyle=a;g.fillRect(x-r,y-r,r*2,r*2);
}
function portal(g,c,project,f,time,landing=false){
 const q=project(c.x,c.y,.06),charge=landing?1:Math.min(1,Math.max(0,(f-.42)/.58));
 const surge=landing?1-f:charge**3,fade=landing?(1-f)**2:Math.min(1,f*8+.1);
 const radius=.38+.17*charge+(landing?f*.58:0);
 const edge=project(c.x+radius,c.y,.06),side=project(c.x,c.y+radius,.06);
 const size=Math.max(4,Math.hypot(edge.x-q.x,edge.y-q.y),Math.hypot(side.x-q.x,side.y-q.y));
 const phase=time*.0014+charge*charge*5;
 g.save();g.globalCompositeOperation='lighter';
 bloom(g,q.x,q.y,size*1.85,'#28ffc6',fade*(.18+.46*surge));
 g.save();g.transform(edge.x-q.x,edge.y-q.y,side.x-q.x,side.y-q.y,q.x,q.y);
 for(let layer=0;layer<3;layer++)for(let i=0;i<7;i++){
  const a=i*tau/7+(layer===1?-phase:phase)+layer*.3;
  g.strokeStyle=layer===2?'#fff4c0':spectrum[i];g.lineWidth=layer===1?.075:.035;
  g.globalAlpha=fade*(layer===2?.55:.88);
  g.beginPath();g.arc(0,0,.76+layer*.22,a,a+(layer===2?.24:.79));g.stroke();
 }
 g.restore();
 if(charge>0){
  const top=project(c.x,c.y,.22+charge*.62+surge*4.4);
  for(let j=0;j<14;j++){
   const a=phase+j*tau/14,u=Math.cos(a)*.77,v=Math.sin(a)*.77;
   const x=(edge.x-q.x)*u+(side.x-q.x)*v,y=(edge.y-q.y)*u+(side.y-q.y)*v;
   const color=spectrum[j%7],grad=g.createLinearGradient(q.x,q.y,top.x+1,top.y);
   grad.addColorStop(0,color);grad.addColorStop(.54,color+'aa');grad.addColorStop(1,color+'00');
   g.strokeStyle=grad;g.globalAlpha=fade*charge*.65;g.lineWidth=Math.max(1,size*(.034+.12*surge));
   g.beginPath();g.moveTo(q.x+x,q.y+y);g.quadraticCurveTo((q.x+top.x)*.5-y*.5,(q.y+top.y)*.5+x*.5,top.x+x*.23,top.y+y*.23);g.stroke();
   const t=(time*.00085+j*.618)%1;
   bloom(g,q.x+x*(1-t*.65)+(top.x-q.x)*t,q.y+y*(1-t*.65)+(top.y-q.y)*t,1.4+size*.09,color,fade*charge);
  }
  bloom(g,q.x,q.y,size*(.46+surge), '#fff4b0',fade*surge);
 }
 g.restore();
}
function raceLights(g,c,q,project,z,color,time){
 const dx=Math.cos(c.angle),dy=Math.sin(c.angle);
 const at=(x,y,h)=>project(c.x+dx*x-dy*y,c.y+dy*x+dx*y,z+h);
 const nose=at(.28,0,.06),size=Math.hypot(nose.x-q.x,nose.y-q.y);
 if(size<2)return;
 g.save();g.globalCompositeOperation='lighter';
 bloom(g,q.x,q.y,size*1.23,color,.19);
 for(const side of [-1,1]){
  const a=at(-.25,.095*side,.12),b=at(.17,.09*side,.07);
  const t=at(-.48,.095*side,.12);
  g.strokeStyle=color;g.lineWidth=Math.max(1,size*.08);g.globalAlpha=.72;
  g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
  if(c.id){
   const grad=g.createLinearGradient(a.x,a.y,t.x,t.y);
   grad.addColorStop(0,color);grad.addColorStop(1,color+'00');g.strokeStyle=grad;
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(t.x,t.y);g.stroke();
  }
  bloom(g,a.x,a.y,Math.max(2,size*.42),color,.72+.12*Math.sin(time*.005));
  bloom(g,b.x,b.y,Math.max(1.5,size*.22),'#c7faff',.9);
 }
 g.restore();
}

export function drawFleet(ctx,v,dpr,cars,tracked,landings,now){
 if(!tracked&&!landings.length&&!cars.some(c=>c.air||paint.has(c.color>>>0)))return;
 const proj=(x,y,z)=>v.perspective===false?{...projectGround(x,y,v.ox,v.oy,v.scale,v.tilt,v.yaw),depth:1}:
  perspectiveProject(x,y,z,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);
 const inside=q=>q.depth>0&&q.x>=-35&&q.y>=-35&&q.x<v.w+35&&q.y<v.h+35;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineCap='round';
 const ring=(q,r,color,alpha,end=1)=>{
  ctx.beginPath();ctx.arc(q.x,q.y,r,-Math.PI/2,2*Math.PI*end-Math.PI/2);
  ctx.globalAlpha=alpha*.65;ctx.strokeStyle='#102436';ctx.lineWidth=4;ctx.stroke();
  ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
 };
 let n=0,lit=0,gates=0;
 for(const c of cars){
  const a=c.air,color=paint.get(c.color>>>0);
  if((c.roadHeight||0)<0||(!a&&!color))continue;
  const z=(a?.altitude||0)*5+(c.roadHeight||0),q=proj(c.x,c.y,z+.08);if(!inside(q))continue;
  if(color&&lit++<72)raceLights(ctx,c,q,proj,z,color,now);
  if(!a)continue;
  if(++n>90&&tracked?.air?.agent!==c.id)continue;
  const r=Math.max(5,Math.min(21,v.scale*.37));
  if(a.air==='warp'){
   if(gates++<12||tracked?.air?.agent===c.id)portal(ctx,c,proj,a.fraction,now);
   else ring(q,r,colors.warp,.7,a.fraction);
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
  if(inside(q)&&t>=0&&t<1)portal(ctx,p,proj,t,now,true);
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
