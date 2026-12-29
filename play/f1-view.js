import {focalLength,perspectiveProject,projectGround} from '../render/camera.js?v=r44.19';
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
// Two independent shafts. Sample the local camera scale at each endpoint.
function portal(g,q,view,f,time,incoming=false,landing=false,simple=false){
 const p=landing?1:Math.max(0,Math.min(1,f||0));
 const gain=landing?(1-f)**1.35:.54+.36*p+.1*p**12;
 const scale=view.perspective===false?view.scale:focalLength(view.h)/q.depth;
 const r=Math.max(2.4,scale*.19), ring=r*(1.78+(landing? .5*f:0));
 const tilt=Math.max(.16,Math.min(1,view.tilt));
 const h=Math.min(Math.max(45,scale*14),Math.max(45,q.y+36));
 const phase=time*.001,dir=incoming?-1:1;
 g.save();
 g.translate(q.x,q.y);
 g.globalCompositeOperation='lighter';
 g.save();g.scale(1,tilt);
 bloom(g,0,0,ring*1.32,'#68eaff',gain*(incoming? .31:.12));
 g.lineWidth=Math.min(1.5,Math.max(.8,r*.065));
 g.strokeStyle='#ffdf99';
 g.globalAlpha=.91*gain;
 g.beginPath();g.arc(0,0,ring,0,tau);g.stroke();
 if(!simple&&r>4){
  g.rotate(phase*.32*dir);
  g.globalAlpha=.68*gain;
  g.beginPath();
  for(let i=0;i<8;i++){
   g.moveTo(ring*.89,0);g.lineTo(ring*1.1,0);
   g.moveTo(ring*.93*Math.cos(.06),ring*.93*Math.sin(.06));
   g.arc(0,0,ring*.93,.06,tau/8-.06);
   g.rotate(tau/8);
  }
  g.stroke();
 }
 g.restore();
 // Feather both edges and leave the car readable at the foot.
 const veil=g.createLinearGradient(-r,0,r,0);
 veil.addColorStop(0,'#ff82ca00');
 spectrum.forEach((col,i)=>veil.addColorStop(.08+.84*i/6,col));
 veil.addColorStop(1,'#ac83ff00');
 g.fillStyle=veil;g.globalAlpha=.16*gain;
 g.fillRect(-r,-h,r*2,h);
 const count=simple?3:Math.min(29,Math.max(7,Math.round(r*1.7)));
 for(let i=0;i<count;i++){
  const u=i/(count-1),k=i*2.4;
  const x=r*(2*u-1+.038*Math.sin(k+phase));
  const col=Math.abs(u-.5)<.12?'#affaff':spectrum[Math.round(u*6)];
  const y=tilt*r*Math.sin(k);
  const a=g.createLinearGradient(0,y,0,-h);
  a.addColorStop(0,col+(incoming?'bb':'26'));
  a.addColorStop(.13,col);a.addColorStop(.8,col);a.addColorStop(1,col+'00');
  g.strokeStyle=a;g.lineWidth=Math.max(.6,r*(i%4? .036:.105));
  g.globalAlpha=gain*(.48+.19*Math.sin(k+phase*2));
  g.beginPath();g.moveTo(x,y);g.lineTo(x+.07*r*Math.sin(k+phase*.7),-h);g.stroke();
 }
 if(!simple){
  for(let i=0;i<18;i++){
   const t=(i*.618+phase*(.21+.04*(i%4)))%1;
   const x=r*(1.16*Math.sin(i*17)+.06*Math.sin(phase+i));
   const y=-h*(incoming?1-t:t);
   g.globalAlpha=gain*Math.sin(t*Math.PI);
   g.fillStyle=i%3?'#fff6cf':'#93faff';
   g.fillRect(x-.55,y,1.1,i%3?1.6:Math.min(12,h*.04));
  }
 }
 if(landing||p>.92)bloom(g,0,0,r*1.55,'#a2faff',landing?gain*.8:(p-.92)*7);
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
 let n=0,lit=0,gates=0;
 for(const c of cars){
  const a=c.air,color=paint.get(c.color>>>0);
  if((c.roadHeight||0)<0||(!a&&!color))continue;
  const z=(a?.altitude||0)*5+(c.roadHeight||0),q=proj(c.x,c.y,z+.08);
  if(a?.air==='warp'){
   const x=a.warpTargetX,y=a.warpTargetY;
   const dest=Number.isFinite(x)&&Number.isFinite(y)&&Math.hypot(x-c.x,y-c.y)>.01?proj(x,y,.08):null;
   const sourceVisible=inside(q),targetVisible=dest&&inside(dest);
   if(!sourceVisible&&!targetVisible)continue;
   const simple=gates++>=12&&tracked?.air?.agent!==c.id;
   if(sourceVisible){
    if(color&&lit++<72)raceLights(ctx,c,q,proj,z,color,now);
    portal(ctx,q,v,a.fraction,now,false,false,simple);
   }
   if(targetVisible)portal(ctx,dest,v,a.fraction,now,true,false,simple);
   continue;
  }
  if(!inside(q))continue;
  if(color&&lit++<72){raceLights(ctx,c,q,proj,z,color,now);abilityFx(ctx,c,q,proj,z,color,now);}
  if(!a)continue;
  if(++n>90&&tracked?.air?.agent!==c.id)continue;
  const r=Math.max(5,Math.min(21,v.scale*.37));
  if(a.air==='fly'){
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
  if(inside(q)&&t>=0&&t<1)portal(ctx,q,v,t,now,true,true);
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
