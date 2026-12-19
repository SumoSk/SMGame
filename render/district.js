import {venues} from '../play/city-venues.js?v=r36';
import {paintVenueParking} from './venue-parking.js?v=r36';
import {CATALOG,parkingVisuals,lotSlots} from '../core/catalog.js';
import {point,halfRoad,inside} from '../core/plots.js?v=gw4ghost';
import {evalCurve,projectPointOnCurve} from '../core/math-curves.js?v=gw4ghost';
import {architecture} from './architecture.js?v=lab-render1';
import {FIXED_LIGHT} from './light-clock.js?v=light1';
import {junctionArt,bendGuide,laneMarkOffsets,terminalArc,junctionBorders,bendLaneMarks} from './road-art.js?v=r18';

// The perspective texture is filtered twice (atlas and screen). Use brighter
// paint here while keeping the flat map's existing, softer colours.
const atlasInk={
 '#85837e':'#d1d9db', // broken lane lines
 '#a29e91':'#f5f3df', // continuous edge
 '#b8a064':'#ffbf43', // double centre
 '#b0aca0':'#f1efe3'  // crossings and stop bars
};
const layer=document.createElement('canvas'),paint=layer.getContext('2d');
const buildings=document.createElement('canvas');
let renderModels,modelsInitialized=false;
function initModels(){modelsInitialized=true;try{renderModels=architecture(buildings);}catch(error){renderModels=null;console.warn(error);}}
function ensureModels(){if(!modelsInitialized)initModels();return !!renderModels;}
export function modelsAvailable(){return ensureModels();}
buildings.addEventListener('webglcontextlost',e=>{e.preventDefault();renderModels=null;markDirty();});
buildings.addEventListener('webglcontextrestored',()=>{initModels();markDirty();});
const paintCache=new Map(),bayCache=new WeakMap();
let sceneLight=FIXED_LIGHT,buildingLight=null,renderCount=0,renderMs=0,lastRenderMs=0;
export function setSceneLight(light){sceneLight=light;}
export function resetLightMetrics(){renderCount=0;renderMs=0;lastRenderMs=0;}
export function lightMetrics(){return {renderCount,renderMs,lastRenderMs,available:!!renderModels};}
function renderLit(...args){if(!ensureModels())return;const t=performance.now();renderModels(...args,sceneLight);lastRenderMs=performance.now()-t;renderCount++;renderMs+=lastRenderMs;buildingLight=sceneLight;}
let prev='',oldMap=null,grove=null,cacheView=null,blit=null,lastCamera='',cameraChangedAt=0,perspectiveKey='',perspectiveMap=null,roadArt=null;
function planting(map,rows){
 if(map.kind!=='district')return [];
 let seed=247;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const trees=[];
 for(let i=0;i<190;i++){
  const x=random()*104-22,y=random()*100-20;
  for(let j=0;j<5;j++){
   const a=x+random()*3-1.5,b=y+random()*3-1.5,r=.33+random()*.48;
   if(rows.some(([c,w])=>projectPointOnCurve(c,a,b,24).dist<w+r+.7))continue;
   if(map.lots.some(l=>Math.abs(a-l.x)<12&&Math.abs(b-l.y)<12&&
    [[0,0],[-1,-1],[-1,1],[1,-1],[1,1]].some(([u,v])=>inside(l,a+u*r,b+v*r))))continue;
   trees.push([a,b,r,random()>.5]);
  }
 }
 return trees;
}
export function markDirty(){prev='';grove=null;cacheView=null;perspectiveKey='';roadArt=null;buildingLight=null;}
export function renderDistrict(ctx,map,curves,w,h,dpr,ox,oy,scale,tilt,visible,yaw=0,drawBuildings=true,roadClarity=false){
 const now=performance.now(),camera=[ox,oy,scale].join('/');
 if(camera!==lastCamera){lastCamera=camera;cameraChangedAt=now;}
 const hash=[w,h,dpr,tilt,visible,yaw,drawBuildings,roadClarity].join('/'),pad=Math.min(120,Math.ceil(Math.min(w,h)*.24));
 if(cacheView&&prev===hash&&map===oldMap){
  const q=scale/cacheView.scale,dx=ox-cacheView.ox*q,dy=oy-cacheView.oy*q;
  const covers=dx<=0&&dy<=0&&dx+cacheView.w*q>=w&&dy+cacheView.h*q>=h;
  if(covers&&q>=.82&&q<=1.22&&(now-cameraChangedAt<160||Math.abs(q-1)<.001)){
   blit={x:dx*dpr,y:dy*dpr,w:layer.width*q,h:layer.height*q};
   if(drawBuildings&&buildingLight!==sceneLight){const v=cacheView;renderLit(visible?map.lots:[],v.w,v.h,dpr,v.ox,v.oy,v.scale,tilt,yaw,null);perspectiveKey='';}return;
  }
 }
 if(map!==oldMap){roadArt=null;grove=null;}
 prev=hash;oldMap=map;
 w+=pad*2;h+=pad*2;ox+=pad;oy+=pad;
 cacheView={w,h,ox,oy,scale};blit={x:-pad*dpr,y:-pad*dpr,w:Math.round(w*dpr),h:Math.round(h*dpr)};
 if(layer.width!==Math.round(w*dpr)||layer.height!==Math.round(h*dpr)){layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr);}else{paint.resetTransform();paint.clearRect(0,0,layer.width,layer.height);}

 const c=paint;
 const sm=map.roadStyle==='smcity',laneDash='#85837e';
 const ink=color=>roadClarity?(atlasInk[color]||color):color;
 const curb=roadClarity?'#c4beb2':'#777971';
 const pavement='#30363e';
 const stripe=type=>roadClarity?(type==='large'?.085:type==='medium'?.052:.035):.035;
 const cs=Math.cos(yaw),sn=Math.sin(yaw);
 c.setTransform(dpr*scale*cs,dpr*scale*tilt*sn,-dpr*scale*sn,dpr*scale*tilt*cs,dpr*ox,dpr*oy);
 c.lineCap='butt';c.lineJoin='round';
 const trims=new Map();
 // Slightly strengthen painted lane lines in the GPU atlas only, never the road geometry.
 const strokeWidth=width=>roadClarity&&width>=.018&&width<=.048
  ?Math.max(width,Math.min(width===.018?.052:.06,1.15/(dpr*scale))):width;
 const road=(curve,offset,width,color,dash=[])=>{
  const range=trims.get(curve)||[0,curve.length],join=width>.5?.008:0;
  const lo=Math.max(0,range[0]-join),hi=Math.min(curve.length,range[1]+join);if(hi<=lo)return;
  c.strokeStyle=ink(color);c.lineWidth=strokeWidth(width);c.setLineDash(dash);c.lineDashOffset=-lo;c.beginPath();
  const steps=curve.kind==='straight'?1:64;
  for(let i=0;i<=steps;i++){const p=evalCurve(curve,lo+(hi-lo)*i/steps,{dx:1,dy:0});
   c.lineTo(p.x-offset*p.dy,p.y+offset*p.dx);}
  c.stroke();c.setLineDash([]);c.lineDashOffset=0;
 };
 const allRows=map.edges.map(e=>[curves.get(e.id),halfRoad(e.roadType),e.roadType,e]).filter(row=>row[0]);
 if(!grove)grove=planting(map,allRows);
 const on=(x,y,r=2)=>{const u=ox+(cs*x-sn*y)*scale,v=oy+(sn*x+cs*y)*scale*tilt;return u>=-r*scale&&u<=w+r*scale&&v>=-r*scale&&v<=h+r*scale;};
 const nodeById=new Map(map.nodes.map(n=>[n.id,n]));
 if(!roadArt)roadArt=junctionArt(map,curves);
 if(sm)for(const layout of roadArt.layouts.values())for(const port of layout.ports){
  const range=trims.get(port.curve)||[0,port.curve.length];
  if(port.start)range[0]=port.extent;else range[1]=port.curve.length-port.extent;
  trims.set(port.curve,range);
 }
 const rows=allRows.filter(([line,r,type,e])=>{const a=nodeById.get(e.startNodeId),b=nodeById.get(e.endNodeId),c=e.controlPoints;if(!a||!b)return false;const xs=[a.x,b.x],ys=[a.y,b.y];if(c){xs.push(c.c1x,c.c2x);ys.push(c.c1y,c.c2y);}const m=(r+2)*scale,u=xs.map((x,i)=>cs*x-sn*ys[i]),v=xs.map((x,i)=>sn*x+cs*ys[i]);return ox+Math.max(...u)*scale>=-m&&ox+Math.min(...u)*scale<=w+m&&oy+Math.max(...v)*scale*tilt>=-m&&oy+Math.min(...v)*scale*tilt<=h+m;});
 if(visible)for(const [x,y,r,light] of grove){if(!on(x,y,r*2))continue;
  const dot=(dx,dy,radius,color)=>{c.fillStyle=color;c.beginPath();c.arc(x+r*dx,y+r*dy,radius*r,0,Math.PI*2);c.fill()};
  dot(.44,.3,1,'#52724a48');dot(0,0,1,light?'#4e844f':'#37775a');
  dot(-.16,-.22,.79,light?'#78a85b':'#579961');dot(-.32,-.38,.43,light?'#92ba67':'#70ac68');
 }
 const paintGuide=(points,color,dashed=false,width=.025)=>{
  if(points.length<2)return;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=ink(color);c.lineWidth=strokeWidth(width);c.setLineDash(dashed?[.45,.55]:[]);c.stroke();c.setLineDash([]);
 };
 const polygon=(pts,color)=>{if(pts.length<3)return;c.fillStyle=color;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
 for(const n of map.nodes){const l=roadArt.layouts.get(n.id);if(l&&on(n.x,n.y,5))polygon(l.curb,curb);}
 if(sm){
  // Rounded curb and pavement at dead ends; the simulation graph stays unchanged.
  for(const n of map.nodes){
   const arms=roadArt.arms.get(n.id)||[];if(arms.length!==1||!on(n.x,n.y,5))continue;
   const {r}=arms[0];for(const [radius,color] of [[r+.14,curb],[r,pavement]]){
    c.beginPath();c.arc(n.x,n.y,radius,0,Math.PI*2);c.fillStyle=color;c.fill();
   }
  }
 }else for(const [line,r] of rows)road(line,0,r*2+.49,'#859885');
 for(const [line,r] of rows)road(line,0,r*2+(sm?.28:.38),curb);
 // Tile joints and drain covers are part of the cached road texture.
 // Use only the existing .14 curb so the buildable grid stays accurate.
 if(sm&&roadClarity&&scale*dpr>=18){
  for(const [line,r] of rows){
   road(line,0,r*2+.28,'#928e85',[.026,.434]);
   for(const sign of [-1,1]){
    road(line,sign*(r+.026),.034,'#e4dcca');
    road(line,sign*(r+.116),.014,'#a19a8c');
    if(scale*dpr>=34)road(line,sign*(r+.073),.065,'#726f66',[.13,4.47]);
   }
  }
 }
 for(const [line,r] of rows)road(line,0,r*2,pavement);
 // Reserve paint space only after drawing the full pavement. Short links keep
 // their compact crossing, so opposite stop bars cannot reach each other.
 const crossings=new Set();
 if(sm&&roadClarity)for(const layout of roadArt.layouts.values()){
  if(!layout.orthogonal)continue;
  for(const port of layout.ports){
   const range=trims.get(port.curve);
   if(range[1]-range[0]<.68)continue;
   crossings.add(port);
   if(port.start)range[0]+=.30;else range[1]-=.30;
  }
 }
 c.lineCap='butt';
 for(const [line,r,type] of rows){
  if(sm){
   const large=type==='large';
   if(type!=='oneway')for(const sign of [-1,1])road(line,sign*stripe(type),.018,'#b8a064');
   for(const sign of [-1,1]){
    road(line,sign*(r-.018),.025,'#a29e91');
    if(type!=='oneway')for(const offset of laneMarkOffsets(type))road(line,sign*offset,.025,laneDash,[.45,.55]);
   }
   if(type==='oneway')road(line,0,.025,laneDash,[.45,.55]);
   if(large&&line.kind==='straight'&&(!roadClarity||dpr*scale>=36)){
    const a=evalCurve(line,0,{dx:1,dy:0}),axis=Math.abs(a.dx)>.5?'x':'y',dir=axis==='x'?a.dx:a.dy;
    const start=a[axis],first=dir>0?Math.ceil((start+.01)/3)*3:Math.floor((start-.01)/3)*3;
    const range=trims.get(line)||[0,line.length];
    for(let d=(first-start)/dir;d<range[1]-.01;d+=3){
     if(d<range[0]+.01)continue;const p=evalCurve(line,d,{dx:1,dy:0});c.beginPath();
     c.moveTo(p.x-p.dy*(r-.045),p.y+p.dx*(r-.045));c.lineTo(p.x+p.dy*(r-.045),p.y-p.dx*(r-.045));
     c.strokeStyle='#323844';c.lineWidth=.010;c.stroke();
    }
   }
   continue;
  }
  if(type!=='oneway')road(line,0,.048,'#b8a064');
  const n=type==='large'?4:type==='medium'?2:1;
  if(type==='oneway')road(line,0,.035,laneDash,[.46,.4]);
  for(let j=1;j<n;j++)for(const sign of [-1,1])road(line,sign*(r-.42*j),.028,laneDash,[.46,.4]);
  for(const sign of [-1,1])road(line,sign*(r-.04),.038,'#a29e91');
 }
 for(const n of map.nodes){
  if(!on(n.x,n.y,5))continue;const layout=roadArt.layouts.get(n.id);if(!layout)continue;
  polygon(layout.asphalt,pavement);
  if(sm)for(const border of junctionBorders(layout))paintGuide(border,'#a29e91');
  if(sm&&layout.ports.length===2){
   const [a,b]=layout.ports;
   if(a.edge.roadType!=='oneway'&&b.edge.roadType!=='oneway'){
    for(const sign of [-1,1])paintGuide(bendGuide(a,b,stripe(a.edge.roadType)*sign,stripe(b.edge.roadType)*sign),'#b8a064',false,.018);
    for(const guide of bendLaneMarks(a,b))paintGuide(guide,laneDash,true);
   }
  }
  if(layout.ports.length>2)for(const p of layout.ports){
   c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(p.dy,p.dx));c.fillStyle=ink('#b0aca0');
   // Zebra and inbound stop bar at the approach, not floating in the junction.
   const wide=crossings.has(p),zebraStart=layout.orthogonal?-.15:-.40;
   const zebraLength=wide?.30:layout.orthogonal?.13:.30;
   const stopX=wide?.225:layout.orthogonal?.04:.10;
   for(let j=-p.r+.09;j<p.r-.04;j+=.23)c.fillRect(zebraStart,j,zebraLength,Math.min(.115,p.r-.04-j));
   if(p.incoming)c.fillRect(stopX,p.edge.roadType==='oneway'?-p.r+.06:.06,.065,p.edge.roadType==='oneway'?2*p.r-.12:p.r-.12);
   c.restore();
  }
 }
 if(sm)for(const n of map.nodes){
  const arms=roadArt.arms.get(n.id)||[];
  if(arms.length!==1||!on(n.x,n.y,5))continue;
  const arm=arms[0];
  paintGuide(terminalArc(n,arm,arm.r-.018),'#a29e91');
  if(arm.edge.roadType!=='oneway')for(const offset of laneMarkOffsets(arm.edge.roadType))
    paintGuide(terminalArc(n,arm,offset),laneDash,true);
 }
 if(visible)for(const l of map.lots){
  if(!l.key)continue;
  const t=CATALOG[l.key],W=t.plotWidth,H=t.plotHeight;if(!on(l.x,l.y,Math.hypot(W,H)/2+1))continue;
  c.save();c.translate(l.x,l.y);c.rotate(l.angle);c.translate(-W/2,-H/2);
  c.fillStyle='#778d70';c.fillRect(-.035,-.035,W+.07,H+.07);
  c.fillStyle='#b9c897';c.fillRect(0,0,W,H);
  if(!paintCache.has(l.key))paintCache.set(l.key,parkingVisuals(l));
  for(const r of paintCache.get(l.key)){
   c.fillStyle=r.color;c.fillRect(r.u-r.w/2,r.v-r.h/2,r.w,r.h);
  }
  if(roadClarity){
   if(venues.has(t.kind))paintVenueParking(c,t,lotSlots(l),scale*dpr>=18);
   const gap=Math.max(0,(l.frontageGap??.35)-.14);
   const lip=t.compactCottage?.12:.055;
   c.fillStyle='#c4beb2';c.fillRect(0,H-lip,W,gap+lip+.008);
   if(scale*dpr>=18){
    c.fillStyle='#928e85';
    for(let x=0;x<W;x+=.5)c.fillRect(x,H-lip,.016,gap+lip);
    c.fillStyle='#ddd4bd';c.fillRect(0,H-lip,W,.023);
   }
   if(t.compactCottage&&t.kind!=='park'){
    // Soft foundation shade on the rear garden, clear of the bay markings.
    for(let i=0;i<4;i++){
     const pad=i*.036;
     c.fillStyle='rgba(43,49,35,.16)';
     c.fillRect(.41-pad,.13-pad,W-.82+2*pad,1.02+2*pad);
    }
   }
  }
  for(const u of [t.frontageEntranceU,t.frontageExitU]){
   const breadth=t.compactCottage?.39:.65;
   c.fillStyle='#58666a';c.fillRect(u-breadth/2,H-.26,breadth,.26+(l.frontageGap??.4));
   if(roadClarity){
    c.fillStyle='#a59e91';c.fillRect(u-breadth/2,H-.055,breadth,.055+(l.frontageGap??.35));
   }
   c.fillStyle=u===t.frontageEntranceU?'#a0f0bf':'#ffd079';c.fillRect(u-breadth/2,H-.12,breadth,.058);
  }
  if(!renderModels){
   const v=t.compactCottage?.1:t.parkingZoneDepth+.2;
   c.fillStyle='#ebe4ce';c.fillRect(.25,v,W-.5,t.compactCottage?1:H-v-1);
   c.fillStyle=t.kind==='home'?'#956e54':'#5c8492';c.fillRect(.32,v+.05,W-.64,t.compactCottage?.86:H-v-1.25);
  }
  c.restore();
 }
 if(drawBuildings){perspectiveKey='';renderLit(visible?map.lots:[],w,h,dpr,ox,oy,scale,tilt,yaw,null);}
}
export function perspectiveSkyline(ctx,map,w,h,dpr,ox,oy,scale,tilt,yaw,pc){
 if(!ensureModels())return;
 const key=[w,h,dpr,ox,oy,scale,tilt,yaw].join('/');
 if(key!==perspectiveKey||map!==perspectiveMap||buildingLight!==sceneLight){renderLit(map.lots,w,h,dpr,ox,oy,scale,tilt,yaw,pc);perspectiveKey=key;perspectiveMap=map;}
 ctx.save();ctx.resetTransform();ctx.drawImage(buildings,0,0);ctx.restore();
}
export function base(ctx){ctx.save();ctx.resetTransform();if(blit)ctx.drawImage(layer,blit.x,blit.y,blit.w,blit.h);ctx.restore();}
export function skyline(ctx){if(!renderModels)return;ctx.save();ctx.resetTransform();if(blit)ctx.drawImage(buildings,blit.x,blit.y,blit.w,blit.h);ctx.restore();}
const colorCache=new Map();
export function vehicleColor(rgba){const n=rgba>>>0;if(!n)return '#f5f0db';let c=colorCache.get(n);if(!c){c='#'+(n>>>8).toString(16).padStart(6,'0');colorCache.set(n,c);}return c;}
export function car(c,x,y,a,color,scale,tilt=1,yaw=0){
 if(scale<3){c.fillStyle=color;c.fillRect(x-.24,y-.14,.48,.28);return;}
 c.save();c.translate(x,y);c.rotate(a);
 c.fillStyle='#23384180';c.fillRect(-.29,-.13,.61,.33);
 if(tilt<.95&&scale>=12){
  const lift=Math.sqrt(1-tilt*tilt)/tilt,angle=a+yaw,dx=-Math.sin(angle)*lift,dy=-Math.cos(angle)*lift;
  const box=(hx,hy,z0,z1,paint)=>{const corners=[[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]];const poly=(pts,fill)=>{c.fillStyle=fill;c.beginPath();pts.forEach(([u,v],i)=>i?c.lineTo(u,v):c.moveTo(u,v));c.closePath();c.fill();};
   for(let i=0;i<4;i++){const p=corners[i],q=corners[(i+1)%4],nx=q[1]-p[1],ny=p[0]-q[0];if(nx*Math.sin(angle)+ny*Math.cos(angle)<=0)continue;const side=[[p[0]+dx*z0,p[1]+dy*z0],[q[0]+dx*z0,q[1]+dy*z0],[q[0]+dx*z1,q[1]+dy*z1],[p[0]+dx*z1,p[1]+dy*z1]];poly(side,paint);poly(side,'#00000045');}
   poly(corners.map(([u,v])=>[u+dx*z1,v+dy*z1]),paint);
  };
  box(.28,.15,0,.10,color);box(.17,.125,.10,.19,'#344956');box(.105,.115,.19,.195,color);c.restore();return;
 }
 c.fillStyle=color;c.fillRect(-.28,-.15,.56,.3);
 if(scale>8){
  c.fillStyle='#27394a';c.fillRect(-.18,-.125,.34,.25);
  c.fillStyle=color;c.fillRect(-.105,-.13,.17,.26);
  c.fillStyle='#fff5c4';c.fillRect(.23,-.13,.05,.07);c.fillRect(.23,.06,.05,.07);
  c.fillStyle='#c84134';c.fillRect(-.28,-.13,.04,.07);c.fillRect(-.28,.06,.04,.07);
 }
 c.restore();
}
export function parked(c,l,p,scale,tilt=1,yaw=0){
 let bays=bayCache.get(l);
 if(!bays){
  bays=lotSlots(l).map(s=>({...point(l,s.u,s.v),angle:l.angle+Math.sign(s.v-s.aisle)*Math.PI/2}));bayCache.set(l,bays);
 }
 for(let j=0;j<bays.length;j++){
  const b=bays[j];
  if(p.states[j]===2&&p.movingBay!==j)car(c,b.x,b.y,b.angle,vehicleColor(p.colors?.[j]),scale,tilt,yaw);
  if(p.states[j]===1&&scale>10){c.fillStyle='#ffd770a0';c.beginPath();c.arc(b.x,b.y,.12,0,7);c.fill();}
 }
}
