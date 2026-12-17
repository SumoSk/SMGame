// Visual-only status indicators: original 30-minute threshold; no engine hooks.
// Reuse car poses already collected by the renderer, and cache raster emojis.
import {perspectiveProject,projectGround,focalLength} from '../render/camera.js?v=persp1';
import {CATALOG} from '../core/catalog.js';
const icons={work:'💼',restaurant:'🍴',mall:'🛍️',park:'🌳',pub:'🎵'};
export const tripMood=(deadline,now)=>!Number.isFinite(deadline)?null:deadline<now?'😡':deadline-now<=30?'😥':null;
export function createMoodOverlay(){
 let deadlines=new Map(),shortages=[],mapRef=null,lots=new Map(),visibleCars=new Set(),flashes=[];
 const sprites=new Map();
 function sprite(key,build){
  if(sprites.has(key))return sprites.get(key);
  const c=document.createElement('canvas');build(c);
  if(sprites.size>=64)sprites.delete(sprites.keys().next().value);
  sprites.set(key,c);return c;
 }
 function face(emoji){
  return sprite(emoji,c=>{c.width=c.height=64;const x=c.getContext('2d');x.font='48px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(emoji,32,33);});
 }
 function badge(kind,n){
  return sprite(kind+':'+n,c=>{c.width=240;c.height=104;const x=c.getContext('2d');
   x.fillStyle='#d92335';x.strokeStyle='#fff5f5';x.lineWidth=4;x.lineJoin='round';x.beginPath();x.roundRect(5,5,230,76,17);x.fill();x.stroke();
   x.beginPath();x.moveTo(102,79);x.lineTo(120,99);x.lineTo(138,79);x.closePath();x.fill();x.stroke();
   x.textAlign='center';x.textBaseline='middle';x.font='62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';x.fillText(icons[kind],48,44);
   x.fillStyle='#fff';x.font='bold 47px Arial,sans-serif';x.fillText('-'+n,151,45,135);
  });
 }
 function update(data){deadlines=new Map(data.deadlines||[]);shortages=data.shortages||[];}
 function clear(){deadlines.clear();shortages=[];visibleCars.clear();flashes=[];}
 function flash(x,y){if(!Number.isFinite(x)||!Number.isFinite(y))return;if(flashes.length>=12)flashes.shift();flashes.push({x,y,at:performance.now()});}
 function draw(ctx,v,dpr,cars,now,map,options={}){
  const realNow=performance.now();flashes=flashes.filter(f=>realNow-f.at<1330);
  if(v.scale<2||(!deadlines.size&&!shortages.length&&!flashes.length)){visibleCars.clear();return;}
  const proj=(x,y,z)=>v.perspective===false?{...projectGround(x,y,v.ox,v.oy,v.scale,v.tilt,v.yaw),depth:focalLength(v.h)/v.scale-z}:perspectiveProject(x,y,z,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);
  const seen=new Set();
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
  // Screen-space occupancy limits overlapping sprites and extreme zoom-out load.
  const mark=(q,w,h)=>{if(q.depth<=0||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<0||q.x>v.w||q.y<0||q.y>v.h)return false;
   const k=Math.floor(q.x/w)+':'+Math.floor(q.y/h);if(seen.has(k))return false;seen.add(k);return true;};
  if(map!==mapRef){mapRef=map;lots=new Map(map.lots.map(l=>[l.id,l]));}
  let count=0;
  if(options.badges!==false)for(const b of shortages){
   const l=lots.get(b.id);if(!l)continue;
   const t=CATALOG[l.key],z=t.kind==='park'?.6:Math.max(1,Math.min(t.plotWidth,t.plotHeight)*.42);
   const q=proj(b.x,b.y,z);q.y-=13;
   if(mark(q,40,20)){ctx.drawImage(badge(b.kind,b.missing),q.x-23,q.y-19,46,20);if(++count>=100)break;}
  }
  if(options.cars===false){ctx.restore();return;}
  const size=Math.min(22,Math.max(14,v.scale*.85));
  // Stable IDs + overlap hysteresis, independent of screen-cell boundaries.
  const kept=[],fresh=[],ids=new Set(),next=new Set(),cells=new Map();
  for(const c of cars){
   if(!c.id||ids.has(c.id))continue;
   const emoji=tripMood(deadlines.get(c.id),now);if(!emoji)continue;
   const anchor=proj(c.x,c.y,.25+(c.air?.altitude||0)*.9);
   const q={...anchor,y:anchor.y-size*.65-3};
   if(q.depth<=0||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<-size||q.x>v.w+size||q.y<-size||q.y>v.h+size)continue;
   ids.add(c.id);(visibleCars.has(c.id)?kept:fresh).push({id:c.id,q,anchor,emoji});
  }
  const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
  kept.sort(order);fresh.sort(order);
  const place=(entry,threshold)=>{
   const {id,q,anchor,emoji}=entry,x=Math.floor(q.x/size),y=Math.floor(q.y/size);
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const bucket=cells.get((x+i)+':'+(y+j));
    if(bucket?.some(p=>Math.abs(p.x-q.x)<threshold&&Math.abs(p.y-q.y)<threshold))return;
   }
   const key=x+':'+y;let bucket=cells.get(key);
   if(!bucket)cells.set(key,bucket=[]);
   bucket.push(q);next.add(id);
   const sprite=face(emoji);
   if(options.drawCar)options.drawCar(sprite,q,anchor,size);
   else ctx.drawImage(sprite,q.x-size/2,q.y-size/2,size,size);
  };
  for(const e of kept){if(next.size>=240)break;place(e,size*.58);}
  for(const e of fresh){if(next.size>=240)break;place(e,size*.95);}
  visibleCars=next;
  for(const f of flashes){
   const t=Math.max(0,Math.min(1,(realNow-f.at)/1330)),anchor=proj(f.x,f.y,.25);
   if(anchor.depth<=0||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y))continue;
   const side=21*(.75+.25*Math.sin(t*Math.PI)),q={...anchor,y:anchor.y-12-19*t},sprite=face('😡');
   if(options.drawCar)options.drawCar(sprite,q,anchor,side);
   else{ctx.globalAlpha=Math.min(1,(1-t)*3);ctx.drawImage(sprite,q.x-side/2,q.y-side/2,side,side);ctx.globalAlpha=1;}
  }
  ctx.restore();
 }
 return {update,clear,draw,flash};
}
