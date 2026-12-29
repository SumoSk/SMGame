// Use each active trip’s absolute arrival deadline, including trips crossing midnight.
// Reuse car poses already collected by the renderer, and cache raster badges.
import {perspectiveProject,projectGround,focalLength} from '../render/camera.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';
const icons={work:'💼',restaurant:'🍴',mall:'🛍️',park:'🌳',pub:'🎵'};
const LONG_TRIP_THRESHOLD_MINUTES=120;
export const tripMood=(startedAt,now)=>Number.isFinite(startedAt)&&Number.isFinite(now)&&now-startedAt>LONG_TRIP_THRESHOLD_MINUTES?'😡':null;
export function createMoodOverlay(){
 let tripStarts=new Map(),shortages=[],mapRef=null,lots=new Map(),visibleCars=new Set();
 const sprites=new Map();
 const hits=[];let surface=null,tip=null,pinned=false,down=null,last=null;
 const hide=()=>{pinned=false;last=null;if(tip)tip.hidden=true;};
 function show(e,hit){
  if(!hit){hide();return;}
  const en=window.SMCityLanguage?.get()==='en';
  const names=en?{work:'Jobs',restaurant:'Restaurants',mall:'Shopping',park:'Parks',pub:'Nightlife'}:{work:'งาน',restaurant:'ร้านอาหาร',mall:'ห้าง',park:'สวน',pub:'ผับ'};
  const msg=hit.kind?(en?names[hit.kind]+' · Shortage: '+hit.n+' places. Build more of this type.':(names[hit.kind]||hit.kind)+' ขาดความจุ '+hit.n+' ที่ ควรสร้างสถานที่ประเภทนี้เพิ่ม'):(en?'Long trip · '+hit.n+' minutes since departure. Check routes and traffic flow.':'เดินทางมาแล้ว '+hit.n+' นาที ควรตรวจสอบเส้นทางและการจราจร');
  if(!tip){tip=document.createElement('div');tip.style.cssText='position:fixed;z-index:9999;pointer-events:none;background:#20252e;color:white;padding:10px 12px;border-radius:10px;font:13px system-ui;max-width:min(260px,80vw);box-shadow:0 4px 16px #0005';document.body.append(tip);}
  if(last!==msg){tip.textContent=msg;last=msg;}tip.hidden=false;
  tip.style.left=Math.max(8,Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8))+'px';
  tip.style.top=Math.max(8,Math.min(e.clientY-tip.offsetHeight-12,innerHeight-tip.offsetHeight-8))+'px';
 }
 function bind(canvas){
  if(surface===canvas)return;surface=canvas;
  const pick=e=>{const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;for(let i=hits.length-1;i>=0;i--){const h=hits[i];if(Math.abs(x-h.x)<=h.w/2&&Math.abs(y-h.y)<=h.h/2)return h;}return null;};
  canvas.addEventListener('pointermove',e=>{if(e.buttons||e.pointerType==='touch'){if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)down=null;return;}if(!pinned)show(e,pick(e));});
  canvas.addEventListener('pointerleave',()=>{if(!pinned)hide();});
  canvas.addEventListener('pointerdown',e=>{down=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY}:null;hide();});
  canvas.addEventListener('pointercancel',()=>{down=null;hide();});
  canvas.addEventListener('pointerup',e=>{const d=down;down=null;if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)return;const h=pick(e);if(h){pinned=true;show(e,h);}});
  document.addEventListener('pointerdown',e=>{if(e.target!==canvas)hide();});
 }

 function sprite(key,build){
  if(sprites.has(key))return sprites.get(key);
  const c=document.createElement('canvas');build(c);
  if(sprites.size>=64)sprites.delete(sprites.keys().next().value);
  sprites.set(key,c);return c;
 }
 function trafficBadge(){
  return sprite('traffic',c=>{
   c.width=c.height=64;
   const g=c.getContext('2d');
   g.lineJoin='round';
   g.beginPath();
   g.moveTo(32,2);g.lineTo(58,17);g.lineTo(58,47);
   g.lineTo(32,62);g.lineTo(6,47);g.lineTo(6,17);g.closePath();
   g.fillStyle='#ffcc32';g.fill();
   g.lineWidth=3;g.strokeStyle='#a96408';g.stroke();
   function car(x,y,s,color){
    g.save();g.translate(x,y);g.scale(s,s);
    g.fillStyle='#123956';
    g.fillRect(-14,5,6,9);g.fillRect(8,5,6,9);
    g.beginPath();g.moveTo(-16,9);g.lineTo(-16,-2);
    g.lineTo(-12,-5);g.lineTo(-9,-13);g.lineTo(9,-13);
    g.lineTo(12,-5);g.lineTo(16,-2);g.lineTo(16,9);g.closePath();
    g.fillStyle=color;g.fill();g.strokeStyle='#133d5c';g.lineWidth=2.4;g.stroke();
    g.fillStyle='#e5fbff';g.fillRect(-8,-10,16,6);
    g.fillRect(-13,0,6,4);g.fillRect(7,0,6,4);
    g.restore();
   }
   car(21,24,.64,'#62c9ed');car(43,24,.64,'#62c9ed');
   car(32,39,1,'#0989cb');
  });
 }
 function badge(kind,n){
  return sprite(kind+':'+n,c=>{c.width=240;c.height=104;const x=c.getContext('2d');
   x.fillStyle='#d92335';x.strokeStyle='#fff5f5';x.lineWidth=4;x.lineJoin='round';x.beginPath();x.roundRect(5,5,230,76,17);x.fill();x.stroke();
   x.beginPath();x.moveTo(102,79);x.lineTo(120,99);x.lineTo(138,79);x.closePath();x.fill();x.stroke();
   x.textAlign='center';x.textBaseline='middle';x.font='62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';x.fillText(icons[kind],48,44);
   x.fillStyle='#fff';x.font='bold 47px Arial,sans-serif';x.fillText('-'+n,151,45,135);
  });
 }
 function update(data){tripStarts=new Map(data.tripStarts||[]);shortages=data.shortages||[];}
 function clear(){tripStarts.clear();shortages=[];visibleCars.clear();hits.length=0;hide();}
 function draw(ctx,v,dpr,cars,now,map,options={}){
  hits.length=0;bind(ctx.canvas);
  if(v.scale<2||(!tripStarts.size&&!shortages.length)){visibleCars.clear();return;}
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
   if(mark(q,40,20)){ctx.drawImage(badge(b.kind,b.missing),q.x-23,q.y-19,46,20);hits.push({x:q.x,y:q.y-9,w:46,h:24,kind:b.kind,n:b.missing});if(++count>=100)break;}
  }
  if(options.cars===false){ctx.restore();return;}
  const size=Math.min(22,Math.max(14,v.scale*.85));
  // Stable IDs + overlap hysteresis, independent of screen-cell boundaries.
  const kept=[],fresh=[],ids=new Set(),next=new Set(),cells=new Map();
  for(const c of cars){
   if(!c.id||ids.has(c.id))continue;
   if(!tripMood(tripStarts.get(c.id),now))continue;
   const anchor=proj(c.x,c.y,.25+(c.air?.altitude||0)*.9);
   const q={...anchor,y:anchor.y-size*.65-3};
   if(q.depth<=0||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<-size||q.x>v.w+size||q.y<-size||q.y>v.h+size)continue;
   ids.add(c.id);(visibleCars.has(c.id)?kept:fresh).push({id:c.id,q,anchor});
  }
  const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
  kept.sort(order);fresh.sort(order);
  const place=(entry,threshold)=>{
   const {id,q,anchor}=entry,x=Math.floor(q.x/size),y=Math.floor(q.y/size);
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const bucket=cells.get((x+i)+':'+(y+j));
    if(bucket?.some(p=>Math.abs(p.x-q.x)<threshold&&Math.abs(p.y-q.y)<threshold))return;
   }
   const key=x+':'+y;let bucket=cells.get(key);
   if(!bucket)cells.set(key,bucket=[]);
   bucket.push(q);next.add(id);
   hits.push({x:q.x,y:q.y,w:Math.max(24,size),h:Math.max(24,size),n:Math.max(1,Math.ceil(now-tripStarts.get(id)))});
   const sprite=trafficBadge();
   if(options.drawCar)options.drawCar(sprite,q,anchor,size);
   else ctx.drawImage(sprite,q.x-size/2,q.y-size/2,size,size);
  };
  for(const e of kept){if(next.size>=240)break;place(e,size*.58);}
  for(const e of fresh){if(next.size>=240)break;place(e,size*.95);}
  visibleCars=next;
  ctx.restore();
 }
 return {update,clear,draw};
}
