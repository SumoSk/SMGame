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
 const progress=landing?1:Math.max(0,Math.min(1,f));
 const charge=landing?1:progress;
 const fade=landing?(1-f)**1.35:.72+.28*Math.min(1,progress*5);
 const surge=landing?1:Math.sin(progress*Math.PI*.5);
 const phase=time*.0017+progress*9;
 const base=project(c.x,c.y,.06);
 const top=project(c.x,c.y,2.2+surge*3.1);
 const dx=top.x-base.x,dy=top.y-base.y;
 const span=Math.max(8,Math.hypot(dx,dy));
 const ground=project(c.x,c.y,0);
 const edge=project(c.x+.9+surge*.28,c.y,.06);
 const side=project(c.x,c.y+.9+surge*.28,.06);
 const rx=Math.max(7,Math.hypot(edge.x-base.x,edge.y-base.y));
 const ry=Math.max(4,Math.hypot(side.x-base.x,side.y-base.y));
 g.save();g.globalCompositeOperation='lighter';
 // Broad storm glow and a clearly visible vertical energy column from the very first frame.
 bloom(g,base.x,base.y,Math.max(rx,ry)*3.2,'#28ffc6',fade*.52);
 bloom(g,(base.x+top.x)*.5,(base.y+top.y)*.5,Math.max(rx,span*.32)*1.8,'#00ff9d',fade*.2);
 g.save();
 g.lineCap='round';
 for(let band=0;band<5;band++){
  const t=band/4,centerX=base.x+dx*t,centerY=base.y+dy*t;
  const w=rx*(1.15+Math.sin(t*Math.PI)*.55)*(1+surge*.25);
  const h=Math.max(3,ry*(1.05+Math.sin(t*Math.PI)*.22));
  g.beginPath();g.ellipse(centerX,centerY,w,h,0,0,tau);
  g.strokeStyle=band%2?'#b8ffe9':'#20ffad';
  g.globalAlpha=fade*(.36+surge*.24);g.lineWidth=band===2?3:1.8;g.stroke();
 }
 // Three twisting storm ribbons form a continuous tornado-like warp tube.
 for(let strand=0;strand<3;strand++){
  g.beginPath();
  for(let i=0;i<=48;i++){
   const t=i/48,a=phase+strand*tau/3+t* tau*2.35;
   const taper=.72+.38*Math.sin(t*Math.PI);
   const x=base.x+dx*t+Math.cos(a)*rx*taper;
   const y=base.y+dy*t+Math.sin(a)*ry*taper;
   if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
  }
  const grad=g.createLinearGradient(base.x,base.y,top.x,top.y);
  grad.addColorStop(0,'#ffffff');grad.addColorStop(.22,'#36ffbd');grad.addColorStop(.58,'#00d9ff');grad.addColorStop(1,'#e6fff8');
  g.strokeStyle=grad;g.globalAlpha=fade*(.68+surge*.25);g.lineWidth=2.2+surge*2.1;g.stroke();
 }
 // Turbulent cross-current arcs and bright particles make the vortex read as a storm.
 for(let i=0;i<18;i++){
  const t=(i/18+((time*.00022)%1))%1;
  const a=phase+i*2.399;
  const x=base.x+dx*t+Math.cos(a)*rx*(.8+.3*Math.sin(t*Math.PI));
  const y=base.y+dy*t+Math.sin(a)*ry*(.8+.3*Math.sin(t*Math.PI));
  g.beginPath();g.arc(x,y,2.1+surge*1.4,0,tau);
  g.fillStyle=i%3?'#9affdf':'#ffffff';g.globalAlpha=fade*.9;g.fill();
 }
 // Bright spinning mouth at the ground and a pulsing crown at the top.
 g.beginPath();g.ellipse(base.x,base.y,rx*1.38,ry*1.38,0,0,tau);
 g.strokeStyle='#dffff6';g.lineWidth=3.2;g.globalAlpha=fade*.92;g.stroke();
 g.beginPath();g.ellipse(top.x,top.y,rx*.8,ry*.8,0,0,tau);
 g.strokeStyle='#ffffff';g.lineWidth=2.4;g.globalAlpha=fade*(.62+.3*surge);g.stroke();
 g.restore();
 bloom(g,base.x,base.y,rx*1.55,'#cffff1',fade*.82);
 bloom(g,top.x,top.y,rx*1.2,'#72ffe0',fade*.72);
 g.restore();
}
function warpLink(g,c,project,time){
 const a=c.air;
 if(!Number.isFinite(a.warpTargetX)||!Number.isFinite(a.warpTargetY))return;
 const dx=a.warpTargetX-c.x,dy=a.warpTargetY-c.y,dist=Math.hypot(dx,dy);
 if(dist<.01)return;
 const pts=[];
 for(let i=0;i<=32;i++){
  const t=i/32,q=project(c.x+dx*t,c.y+dy*t,.18+Math.sin(Math.PI*t)*Math.min(8,1.5+dist*.18));
  if(!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.depth<=0)return;
  pts.push(q);
 }
 const start=pts[0],end=pts[32],span=Math.hypot(end.x-start.x,end.y-start.y);
 if(span<2)return;
 g.save();g.lineCap='round';g.lineJoin='round';
 const trace=()=>{g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y));};
 const grad=g.createLinearGradient(start.x,start.y,end.x,end.y);
 spectrum.forEach((col,i)=>grad.addColorStop(i/(spectrum.length-1),col));
 trace();g.strokeStyle='#102436';g.globalAlpha=.5;g.lineWidth=8;g.stroke();
 trace();g.strokeStyle=grad;g.globalAlpha=.24;g.lineWidth=12;g.stroke();
 trace();g.globalAlpha=.9;g.lineWidth=4;g.stroke();
 trace();g.strokeStyle='#ffffff';g.globalAlpha=.85;g.lineWidth=1.5;g.setLineDash([5,18]);g.lineDashOffset=-time*.035;g.stroke();g.setLineDash([]);
 g.globalAlpha=.9;g.strokeStyle='#72ffe0';g.lineWidth=2;
 g.beginPath();g.arc(end.x,end.y,7+2*Math.sin(time*.006),0,tau);g.stroke();
 g.beginPath();g.arc(end.x,end.y,3,0,tau);g.stroke();
 g.restore();
}
function abilityFx(g,c,q,project,z,color,time){
 const co=Math.cos(c.angle),si=Math.sin(c.angle);
 const at=(x,y,h=0)=>project(c.x+co*x-si*y,c.y+si*x+co*y,z+h);
 const size=Math.hypot(at(.5,0).x-q.x,at(.5,0).y-q.y);
 if(size<3)return;
 g.save();g.lineCap='round';
 if(color===colors.speed&&c.fx?.speed>0.5){
  const power=Math.min(1,c.fx.speed/12),len=.45+power*1.8;
  for(const side of [-1,1]){
   const a=at(-.2,side*.12,.08),b=at(-len,side*.12,.08);
   const grad=g.createLinearGradient(a.x,a.y,b.x,b.y);grad.addColorStop(0,'#fff0f3');grad.addColorStop(.2,colors.speed);grad.addColorStop(1,'#ff335c00');
   g.strokeStyle=grad;g.globalAlpha=.8;g.lineWidth=Math.max(1.5,size*.14);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
  }
  for(let i=1;i<=3;i++){const a=at(-len*i/4,0,.05);g.globalAlpha=.17*(1-i/4);g.fillStyle=colors.speed;g.beginPath();g.ellipse(a.x,a.y,size*.45,size*.19,c.angle,0,tau);g.fill();}
 }else if(color===colors.smart&&c.fx?.changing){
  g.strokeStyle='#42ceff';g.globalAlpha=.7;g.lineWidth=2;g.setLineDash([4,5]);g.lineDashOffset=-time*.025;
  const a=at(.25,0,.05),b=at(1.8,0,.05);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.setLineDash([]);
  for(let i=0;i<3;i++){const t=.45+((i/3+time*.0008)%1)*1.2,h=at(t+.18,0,.05),l=at(t-.12,-.15,.05),r=at(t-.12,.15,.05);g.beginPath();g.moveTo(l.x,l.y);g.lineTo(h.x,h.y);g.lineTo(r.x,r.y);g.stroke();}
 }else if(c.air?.air==='fly'){
  const alt=c.air.altitude;if(alt>0){
   for(const side of [-1,1]){
    const a=at(-.1,side*.13),b=project(c.x-co*.18-si*side*.13,c.y-si*.18+co*side*.13,Math.max(0,z-.4-alt*.8));
    const grad=g.createLinearGradient(a.x,a.y,b.x,b.y);grad.addColorStop(0,'#ffffff');grad.addColorStop(.25,'#ffe600');grad.addColorStop(1,'#ffb00000');
    g.strokeStyle=grad;g.globalAlpha=.9;g.lineWidth=Math.max(2,size*.24);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
   }
   if(alt<.95){const ground=project(c.x,c.y,.03);g.globalAlpha=.45*(1-alt);g.strokeStyle='#ffe600';g.lineWidth=2;g.beginPath();g.ellipse(ground.x,ground.y,size*(.7+alt),size*(.3+alt*.4),0,0,tau);g.stroke();}
  }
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
  if(color&&lit++<72){raceLights(ctx,c,q,proj,z,color,now);abilityFx(ctx,c,q,proj,z,color,now);}
  if(!a)continue;
  if(++n>90&&tracked?.air?.agent!==c.id)continue;
  const r=Math.max(5,Math.min(21,v.scale*.37));
  if(a.air==='warp'){
   if(gates++<12||tracked?.air?.agent===c.id){warpLink(ctx,c,proj,now);portal(ctx,c,proj,a.fraction,now);}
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
