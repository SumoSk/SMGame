import {evalCurve,projectPointOnCurve} from '../core/math-curves.js?v=r44.19';
import {halfRoad} from '../core/plots.js?v=r44.26';
import {DEFAULT_ROAD_SPECS,armSetback,curveSetback,NET_CONST} from '../core/road-network.js?v=r44.44-joins';
import {projectGround,perspectiveProject} from './camera.js?v=r44.19';

// Only the two entrances extend beyond the lot. Each lip follows the near
// asphalt edge, including the small overlap needed to interrupt its white line.
export function curvedAprons(l,W,H,gates,curve,r){
 const c=Math.cos(l.angle),s=Math.sin(l.angle);
 return gates.map(({left,right})=>{
  const points=[[left,H-.02]];
  for(let i=0;i<=6;i++){
   const x=left+(right-left)*i/6-W/2;
   const q=projectPointOnCurve(curve,l.x+x*c-H*s/2,l.y+x*s+H*c/2,64);
   const p=evalCurve(curve,q.s,{});
   for(let k=0;k<4;k++){
    const du=(l.x+x*c-H*s/2-p.x)*p.dx+(l.y+x*s+H*c/2-p.y)*p.dy;
    q.s=Math.max(0,Math.min(curve.length,q.s+du));evalCurve(curve,q.s,p);
   }
   const side=Math.sign(p.dx*c+p.dy*s);
   const dx=p.x+p.dy*side*(r-.045)-l.x,dy=p.y-p.dx*side*(r-.045)-l.y;
   points.push([W/2+dx*c+dy*s,H/2-dx*s+dy*c]);
  }
  points.push([right,H-.02]);return points;
 });
}
// Mark boundaries between the actual Core lanes, not equal divisions of pavement.
export function laneMarkOffsets(type){
 const spec=DEFAULT_ROAD_SPECS[type]||DEFAULT_ROAD_SPECS.small;
 if(spec.oneWay)return [0];
 return Array.from({length:spec.lanesPerSide-1},(_,i)=>spec.medianWidth/2+(i+1)*spec.laneWidth);
}
// A dead-end border and lane separators follow the turnaround cap.
export function terminalArc(n,arm,radius,steps=24){
 const {dx,dy}=arm;
 return Array.from({length:steps+1},(_,i)=>{
  const t=Math.PI*i/steps,u=-Math.sin(t)*radius,v=Math.cos(t)*radius;
  return [n.x+dx*u-dy*v,n.y+dy*u+dx*v];
 });
}
// Do not paint a white boundary across an open approach.
export function junctionBorders(layout){
 if(layout.bend)return layout.borders;
 const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6;
 const faces=layout.ports.map(p=>[[p.x-p.dy*p.r,p.y+p.dx*p.r],[p.x+p.dy*p.r,p.y-p.dx*p.r]]);
 const polygon=layout.asphalt,lines=[];
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length];
  if(faces.some(([u,v])=>near(a,u)&&near(b,v)||near(a,v)&&near(b,u)))continue;
  lines.push([a,b]);
 }
 return lines;
}
// Lane lines which disappear at a narrower approach end before reaching its edge;
// shared lines meet the precise straight-road marking offsets at both ports.
export function bendLaneMarks(a,b){
 const aa=laneMarkOffsets(a.edge.roadType),bb=laneMarkOffsets(b.edge.roadType),guides=[];
 if(a.edge.roadType==='oneway'||b.edge.roadType==='oneway')return guides;
 for(const sign of [-1,1])for(let i=0;i<Math.max(aa.length,bb.length);i++){
  const hasA=i<aa.length,hasB=i<bb.length;
  const p=bendGuide(a,b,(hasA?aa[i]:a.r-.018)*sign,(hasB?bb[i]:b.r-.018)*sign);
  // Extra lanes merge toward the curb without painting over the solid edge.
  const extra=hasA?i-bb.length:i-aa.length;
  const cut=Math.min(10,4+Math.max(0,extra)*2);
  guides.push(hasA&&hasB?p:hasA?p.slice(0,p.length-cut):p.slice(cut));
 }
 return guides;
}

// Sample the same tangent-continuous curve for surface, curb and paint.
// Port directions point away from the shared node. Offset signs follow travel A→B.
export function bendGuide(a,b,oa,ob,steps=24){
 const p={x:a.x-a.dy*oa,y:a.y+a.dx*oa},q={x:b.x+b.dy*ob,y:b.y-b.dx*ob};
 const det=a.dx*b.dy-a.dy*b.dx;
 let cx=(p.x+q.x)/2,cy=(p.y+q.y)/2;
 if(Math.abs(det)>.001){
  const t=((q.x-p.x)*b.dy-(q.y-p.y)*b.dx)/det;
  const u=((q.x-p.x)*a.dy-(q.y-p.y)*a.dx)/det;
  // Near-parallel curbs of different widths can intersect far outside
  // the bend. Use a straight taper unless both rays meet locally.
  const reach=Math.max(a.r,b.r,Math.hypot(q.x-p.x,q.y-p.y))*1.5;
  if(t<=0&&u<=0&&Math.max(-t,-u)<=reach){cx=p.x+a.dx*t;cy=p.y+a.dy*t;}
 }
 return Array.from({length:steps+1},(_,i)=>{
  const t=i/steps,u=1-t;return [u*u*p.x+2*u*t*cx+t*t*q.x,u*u*p.y+2*u*t*cy+t*t*q.y];
 });
}

// Geometry is visual only: the Core still owns connectors, lanes and lights.
export function junctionArt(map,curves){
 const arms=new Map(map.nodes.map(n=>[n.id,[]]));
 for(const e of map.edges){
  const c=curves.get(e.id);if(!c||!c.length)continue;
  for(const start of [true,false]){
   const id=start?e.startNodeId:e.endNodeId,p=evalCurve(c,start?0:c.length,{dx:1,dy:0}),sign=start?1:-1;
   arms.get(id)?.push({edge:e,curve:c,start,dx:p.dx*sign,dy:p.dy*sign,r:halfRoad(e.roadType),incoming:e.roadType!=='oneway'||!start});
  }
 }
 const hull=pts=>{
  const sorted=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const chain=arr=>{const h=[];for(const p of arr){while(h.length>=2&&cross(h.at(-2),h.at(-1),p)<=1e-8)h.pop();h.push(p);}h.pop();return h;};
  return [...chain(sorted),...chain(sorted.slice().reverse())];
 };
 const oblique=new Set();
 const sm=map.roadStyle==='smcity',layouts=new Map(),needs=new Map(),armNeeds=new Map();
 // Each approach of an orthogonal T/cross has its own trim: the width
 // across its direction, not the widest road including itself.
 for(const [id,list] of arms){
  if(!sm||list.length<3||!list.every(v=>Math.abs(v.dx)<1e-7||Math.abs(v.dy)<1e-7))continue;
  for(const v of list){
   const across=list.filter(w=>Math.abs(v.dx*w.dx+v.dy*w.dy)<1e-7);
   const opposite=list.filter(w=>v.dx*w.dx+v.dy*w.dy<-.999);
   const width=Math.max(0,...across.map(w=>w.r));
   // Preserve room for a same-axis width transition if present.
   const taper=Math.max(0,...opposite.map(w=>Math.abs(v.r-w.r)*1.2+.3));
   armNeeds.set(v,Math.max(width+.18,taper));
  }
 }
 // At a skew junction the inner curb intersection is farther along the acute arms.
 // Reserve the greater of the two side distances, before sharing short edges.
 if(sm&&(map.roadLab||map.freeRoads))for(const [id,list] of arms){
  if(list.length===2&&!list.some(p=>p.edge.controlPoints)){
   const [a,b]=list,dot=a.dx*b.dx+a.dy*b.dy;
   if(dot>0){
    armNeeds.set(a,armSetback(a.r,b.r,dot,true));
    armNeeds.set(b,armSetback(b.r,a.r,dot,true));
   }
  }
  if(list.length<3||list.every(v=>armNeeds.has(v)))continue;
  oblique.add(id);
  for(const p of list){
   let span=0;
   for(const q of list){
    if(p===q)continue;
    span=Math.max(span,armSetback(p.r,q.r,p.dx*q.dx+p.dy*q.dy));
   }
   armNeeds.set(p,span);
  }
 }
 if(sm&&(map.roadLab||map.freeRoads))for(const list of arms.values()){
  if(list.length<3||!list.some(q=>q.edge.controlPoints))continue;
  for(const p of list)for(const q of list){
   if(Math.abs(p.dx*q.dx+p.dy*q.dy)>=1e-7)continue;
   const need=curveSetback(p.r,q.r,p.dx,p.dy,q.curve,q.start);
   if(need)armNeeds.set(p,Math.max(armNeeds.get(p)??0,need));
  }
 }
 for(const [id,a] of arms){
  if(a.length<2)continue;
  const straight=a.length===2&&a[0].dx*a[1].dx+a[0].dy*a[1].dy<-.999&&Math.abs(a[0].r-a[1].r)<.001&&a[0].edge.roadType===a[1].edge.roadType;
  if(!straight)needs.set(id,Math.max(...a.map(v=>v.r))+.18);
 }
 for(const n of map.nodes){
  const a=arms.get(n.id)||[],want=needs.get(n.id);if(!want)continue;
  const ports=[];
  for(const v of a){
   const otherId=v.start?v.edge.endNodeId:v.edge.startNodeId;
   const otherArm=arms.get(otherId)?.find(w=>w.edge.id===v.edge.id);
   const own=armNeeds.get(v)??want,other=armNeeds.get(otherArm)??needs.get(otherId)??0;
   const reserve=oblique.has(n.id)||oblique.has(otherId)?NET_CONST.MIN_USABLE_EDGE_LEN:.10;
   const extent=sm?own*Math.min(1,Math.max(0,v.curve.length-reserve)/(own+other)):Math.min(v.curve.length*.45,own);
   const p=evalCurve(v.curve,v.start?extent:v.curve.length-extent,{dx:1,dy:0}),sign=v.start?1:-1,dx=p.dx*sign,dy=p.dy*sign;
   ports.push({...v,x:p.x,y:p.y,dx,dy,extent});
  }
  const bend=sm&&ports.length===2;
  const borders=extra=>{
   const [a,b]=ports;
   return [bendGuide(a,b,a.r+extra,b.r+extra),bendGuide(a,b,-a.r-extra,-b.r-extra)];
  };
  const polygon=extra=>{
   if(bend){const [one,two]=borders(extra);return [...one,...two.slice().reverse()];}
   if(oblique.has(n.id)){
    const ordered=ports.slice().sort((p,q)=>Math.atan2(p.dy,p.dx)-Math.atan2(q.dy,q.dx));
    const end=(p,s)=>[p.x-p.dy*(p.r+extra)*s,p.y+p.dx*(p.r+extra)*s];
    const points=[];
    for(let i=0;i<ordered.length;i++){
     const p=ordered[i],q=ordered[(i+1)%ordered.length],A=end(p,1),B=end(q,-1);
     points.push(end(p,-1),A);
     const det=p.dx*q.dy-p.dy*q.dx;
     if(det<.01)continue;
     const x=A[0]-B[0],y=A[1]-B[1],u=(x*q.dy-y*q.dx)/det,v=(x*p.dy-y*p.dx)/det;
     if(u<0||v<0||u>p.extent+.1||v>q.extent+.1)continue;
     const X=A[0]-u*p.dx,Y=A[1]-u*p.dy,r=Math.min(.32,u,v);
     for(let j=0;j<=5;j++){
      const t=j/5,a=r*(1-t)**2,b=r*t*t;
      points.push([X+a*p.dx+b*q.dx,Y+a*p.dy+b*q.dy]);
     }
    }
    return points;
   }
   if(sm&&ports.length>=3&&a.every(v=>armNeeds.has(v))&&!a.some(v=>a.some(w=>v.dx*w.dx+v.dy*w.dy<-.999&&Math.abs(v.r-w.r)>.001))){
    const sorted=ports.slice().sort((a,b)=>Math.atan2(a.dy,a.dx)-Math.atan2(b.dy,b.dx));
    const side=(p,sign)=>[p.x-p.dy*(p.r+extra)*sign,p.y+p.dx*(p.r+extra)*sign];
    const points=[];
    for(let i=0;i<sorted.length;i++){
     const p=sorted[i],q=sorted[(i+1)%sorted.length];
     points.push(side(p,-1),side(p,1));
     // Join adjacent perpendicular curbs at their actual inside corner.
     // Opposite approaches across the missing arm of a T use a straight seam.
     if(Math.abs(p.dx*q.dx+p.dy*q.dy)<1e-7){
      const pr=p.r+extra,qr=q.r+extra;
      if(p.extent+1e-7<qr||q.extent+1e-7<pr)
       return hull(ports.flatMap(p=>[-1,1].map(s=>side(p,s))));
      const cx=n.x+p.dx*qr+q.dx*pr,cy=n.y+p.dy*qr+q.dy*pr;
      const bevel=Math.min(.12,Math.max(0,p.extent-qr),Math.max(0,q.extent-pr));
      // A short chamfer joins the actual edges without expanding the full arm.
      points.push([cx+p.dx*bevel,cy+p.dy*bevel],[cx+q.dx*bevel,cy+q.dy*bevel]);
     }
    }
    return points;
   }
   return hull(ports.flatMap(p=>[-1,1].map(s=>[p.x-p.dy*(p.r+extra)*s,p.y+p.dx*(p.r+extra)*s])));
  };
  layouts.set(n.id,{ports,bend,oblique:oblique.has(n.id),orthogonal:sm&&!oblique.has(n.id)&&ports.length>=3&&a.every(v=>armNeeds.has(v)),asphalt:polygon(0),curb:polygon(sm?.14:.19),borders:bend?borders(-.018):[]});
 }
 return {arms,layouts};
}
export function signalSites(map,curves,art=junctionArt(map,curves)){
 const sites=new Map();
 for(const n of map.nodes){
  const arms=art.arms.get(n.id)||[];if(arms.length<2)continue;
  const widest=Math.max(...arms.map(a=>a.r)),out=[];
  for(const a of arms){
   if(!a.incoming)continue;
   const layout=art.layouts.get(n.id),port=layout?.ports.find(p=>p.edge.id===a.edge.id);
   const d=Math.min(a.curve.length*.46,(layout?.orthogonal||layout?.oblique)&&port?port.extent+.17:widest+.35),p=evalCurve(a.curve,a.start?d:a.curve.length-d,{dx:1,dy:0}),sign=a.start?1:-1,dx=p.dx*sign,dy=p.dy*sign;
   const lateral=a.r+(map.roadStyle==='smcity'?.07:.13);
   out.push({edge:a.edge.id,x:p.x-dy*lateral,y:p.y+dx*lateral,dx,dy});
  }
  sites.set(n.id,out);
 }
 return sites;
}
const ACTIVE=['#ff6855','#ffd56b','#9eeb96'],DIM=['#4d302e','#494230','#2b473f'];
// Main game classic signal dimensions and palette, projected as a light-weight 3D model.
// Geometry is screen-projected, not stamped flat onto the road.
export function drawSignals(ctx,signals,sites,view){
 if(!signals)return;
 const {w,h,dpr,ox,oy,scale,tilt,yaw,perspective}=view,lift=Math.sqrt(Math.max(0,1-tilt*tilt));
 const project=perspective?(x,y,z)=>perspectiveProject(x,y,z,w,h,ox,oy,scale,tilt,yaw):(x,y,z)=>{const p=projectGround(x,y,ox,oy,scale,tilt,yaw);return {x:p.x,y:p.y-z*scale*lift,depth:1};};
 const poly=(pts,color)=>{if(pts.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.depth<=0))return;ctx.fillStyle=color;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();};
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
 const draw=[];
 for(let i=0;i<signals.nodeIds.length;i++){
  const active=signals.activeEdgeIds[i];if(active<0)continue;
  for(const s of sites.get(signals.nodeIds[i])||[]){
   const p=project(s.x,s.y,0),top=project(s.x,s.y,1.92);
   if(p.depth<=0||top.depth<=0||Math.max(p.x,top.x)<-8||Math.min(p.x,top.x)>w+8||Math.max(p.y,top.y)<-8||Math.min(p.y,top.y)>h+8)continue;
   draw.push({s,p,top,phase:s.edge===active?signals.lightCode[i]:0});
  }
 }
 draw.sort((a,b)=>perspective?b.p.depth-a.p.depth:a.p.y-b.p.y);
 for(const {s,p,top,phase} of draw){
  const height=Math.hypot(p.x-top.x,p.y-top.y);
  // Top-down / distant views show a compact rectangular housing, never a road dot.
  if(height<7){const q=Math.max(2,Math.min(5,scale*.18));ctx.fillStyle='#203337';ctx.fillRect(p.x-q*.65,p.y-q,q*1.3,q*2);ctx.fillStyle=ACTIVE[phase]||ACTIVE[0];ctx.fillRect(p.x-q*.35,p.y-q*.35,q*.7,q*.7);continue;}
  const pr=(u,v,z)=>project(s.x-s.dy*u+s.dx*v,s.y+s.dx*u+s.dy*v,z);
  const box=(width,depth,z0,z1,color,front=0)=>{
   const a=width/2,b=depth/2,xy=[[-a,front-b],[a,front-b],[a,front+b],[-a,front+b]],lo=xy.map(([u,v])=>pr(u,v,z0)),hi=xy.map(([u,v])=>pr(u,v,z1));
   const faces=xy.map((_,i)=>({pts:[lo[i],lo[(i+1)%4],hi[(i+1)%4],hi[i]],i}));
   faces.sort((a,b)=>perspective?b.pts.reduce((n,p)=>n+p.depth,0)-a.pts.reduce((n,p)=>n+p.depth,0):a.pts.reduce((n,p)=>n+p.y,0)-b.pts.reduce((n,p)=>n+p.y,0));
   for(const f of faces){poly(f.pts,color);if(f.i===0||f.i===3)poly(f.pts,'#00000030');}poly(hi,color);
  };
  box(.12,.12,.055,.175,'#c9c8b5');
  box(.076,.076,.10,1.60,'#3e5356');
  box(.106,.106,.15,.31,'#a8b8ae');
  box(.084,.084,.447,.532,'#e5dfc9');
  box(.29,.105,1.225,1.915,'#d0ae64');
  box(.245,.14,1.25,1.89,'#203337',.018);
  // Only the approaching driver's face has the three lenses.
  const face=pr(0,.10,1.57),back=pr(0,-.10,1.57);
  const frontVisible=perspective?face.depth<=back.depth:((Math.sin(yaw)*s.dx+Math.cos(yaw)*s.dy)>=0);
  if(frontVisible)for(let i=0;i<3;i++){
   const z=[1.76,1.57,1.38][i];
   box(.16,.14,z+.05,z+.085,'#17292e',.10);
   const q=pr(0,.105,z),r=pr(.057,.105,z),rr=pr(0,.105,z+.057);
   if(q.depth>0){ctx.fillStyle=phase===i?ACTIVE[i]:DIM[i];ctx.beginPath();ctx.ellipse(q.x,q.y,Math.max(.65,Math.hypot(q.x-r.x,q.y-r.y)),Math.max(.65,Math.hypot(q.x-rr.x,q.y-rr.y)),0,0,Math.PI*2);ctx.fill();}
  }
 }
 ctx.restore();
}
