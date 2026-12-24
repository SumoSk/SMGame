import {CATALOG,lotSlots} from './catalog.js?v=r44.19';
import {evalCurve,projectPointOnCurve} from './math-curves.js?v=r44.19';
export const halfRoad=type=>({small:.45,medium:.91,large:1.8,oneway:.42})[type]||.91;
export function point(l,u,v){
  const t=CATALOG[l.key],c=Math.cos(l.angle),s=Math.sin(l.angle),a=u-t.plotWidth/2,b=v-t.plotHeight/2;
  return {x:l.x+a*c-b*s,y:l.y+a*s+b*c};
}
export function gates(l){
  const t=CATALOG[l.key];
  return {entry:point(l,t.frontageEntranceU,t.plotHeight),exit:point(l,t.frontageExitU,t.plotHeight)};
}
export function portalOp(l){
  const g=l.key?gates(l):null;
  return {op:'addPortal',id:l.id,buildingId:l.id,x:g?.entry.x??l.x,y:g?.entry.y??l.y,
    access:g?{exit:g.exit,edge:l.edge}:null};
}
export function place(edge,curve,x,y,key,id,parked){
  const t=CATALOG[key],p=projectPointOnCurve(curve,x,y,48),d=evalCurve(curve,p.s,{dx:1,dy:0});
  const side=(x-d.x)*d.dy-(y-d.y)*d.dx>=0?1:-1;
  if(edge.roadType==='oneway'&&side<0)return null;
  const angle=Math.atan2(d.dy*side,d.dx*side),depth=t.plotHeight/2+halfRoad(edge.roadType)+.35;
  if(Math.min(p.s,curve.length-p.s)<t.plotWidth/2+2.6)return null;
  return {id,key,angle,x:d.x+Math.sin(angle)*depth,y:d.y-Math.cos(angle)*depth,edge:edge.id,
    capacity:t.parkingCapacity,parked:Math.min(t.parkingCapacity,Math.max(0,parked|0))};
}
function box(x,y,a,w,h){return {x,y,c:Math.cos(a),s:Math.sin(a),w,h}}
function offsetBox(l,u,v,w,h){const p=point(l,u,v);return box(p.x,p.y,l.angle,w,h)}
export function footprint(l){
  if(!l.key)return [box(l.x,l.y,0,1.7,1.7)];
  const t=CATALOG[l.key],W=t.plotWidth,H=t.plotHeight;
  return [box(l.x,l.y,l.angle,W/2,H/2),...[t.frontageEntranceU,t.frontageExitU].map(u=>offsetBox(l,u,H+.2,.31,.21))];
}
function intersects(a,b,margin=.04){
  const dx=b.x-a.x,dy=b.y-a.y;
  for(const k of [a,b]){
    const o=k===a?b:a,cos=Math.abs(k.c*o.c+k.s*o.s),sin=Math.abs(k.c*o.s-k.s*o.c);
    if(Math.abs(dx*k.c+dy*k.s)>k.w+o.w*cos+o.h*sin+margin||Math.abs(dy*k.c-dx*k.s)>k.h+o.w*sin+o.h*cos+margin)return false;
  }return true;
}
export function inside(l,x,y){
  const b=footprint(l)[0],dx=x-b.x,dy=y-b.y;
  return Math.abs(dx*b.c+dy*b.s)<=b.w&&Math.abs(dy*b.c-dx*b.s)<=b.h;
}
export function roadHits(l,edge,curve){
  const parts=footprint(l),n=curve.kind==='straight'?1:Math.max(12,Math.ceil(curve.length/.45));
  if(l.edge===edge.id)parts.length=1;
  let a=evalCurve(curve,0,{dx:1,dy:0});
  for(let i=1;i<=n;i++){
    const b=evalCurve(curve,curve.length*i/n,{dx:1,dy:0}),dx=b.x-a.x,dy=b.y-a.y;
    const rect=box((a.x+b.x)/2,(a.y+b.y)/2,Math.atan2(dy,dx),Math.hypot(dx,dy)/2+.03,halfRoad(edge.roadType)+.1);
    if(parts.some(part=>intersects(part,rect)))return true;
    a=b;
  }return false;
}
export function validateFacilityFootprint(l,lots,edges,curves){
  if(!l)return 'เลือกด้านที่รถวิ่งผ่านและเว้นระยะจากแยก';
  const boxes=footprint(l);
  for(const o of lots)if(o!==l&&Math.hypot(o.x-l.x,o.y-l.y)<24&&footprint(o).some(b=>boxes.some(a=>intersects(a,b))))return 'ทับพื้นที่อาคาร #'+o.id;
  for(const e of edges)if(roadHits(l,e,curves.get(e.id)))return 'ทับแนวถนน';
  const host=curves.get(l.edge);
  if(!host)return 'ไม่มีถนนหน้าอาคาร';
  for(const p of Object.values(gates(l))){
    const q=projectPointOnCurve(host,p.x,p.y,48);
    if(Math.abs(q.dist-halfRoad(edges.find(e=>e.id===l.edge).roadType)-.35)>.27)return 'ทางโค้งเกินไปสำหรับหน้ากว้างอาคาร';
  }return '';
}
function cubicArc(p0,p1,p2,p3,steps=16){
  const out=[];
  for(let j=0;j<=steps;j++){
    const t=j/steps,u=1-t,uu=u*u,tt=t*t;
    out.push({
      x:uu*u*p0.x+3*uu*t*p1.x+3*u*tt*p2.x+tt*t*p3.x,
      y:uu*u*p0.y+3*uu*t*p1.y+3*u*tt*p2.y+tt*t*p3.y
    });
  }
  return out;
}
function roundPoints(points){
  if(points.length<=2)return points.slice();
  const pts=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1],m=Math.hypot(b.x-a.x,b.y-a.y),n=Math.hypot(c.x-b.x,c.y-b.y);
    if(m<.001||n<.001){pts.push(b);continue}
    const r=Math.min(.42,m*.48,n*.48);
    for(let j=0;j<=8;j++){
      const t=j/8,u=(1-t)**2*r/m,v=t*t*r/n;
      pts.push({x:b.x+(a.x-b.x)*u+(c.x-b.x)*v,y:b.y+(a.y-b.y)*u+(c.y-b.y)*v});
    }
  }
  pts.push(points.at(-1));
  return pts;
}
// Build polyline segments with smooth vertex tangents and true endpoint tangents (no sideways angle twist).
function compilePath(pts,startAngle,endAngle){
  let length=0;const segments=[];
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(d<1e-5)continue;
    segments.push({x:a.x,y:a.y,dx:dx/d,dy:dy/d,s:length,end:length+d,len:d,angle:Math.atan2(dy,dx),startAngle:0,endAngle:0});
    length+=d;
  }
  for(let i=0;i<segments.length;i++){
    const cur=segments[i],prev=segments[i-1],next=segments[i+1];
    if(prev){
      const sx=prev.dx+cur.dx,sy=prev.dy+cur.dy;
      cur.startAngle=Math.hypot(sx,sy)>1e-5?Math.atan2(sy,sx):cur.angle;
    }else cur.startAngle=Number.isFinite(startAngle)?startAngle:cur.angle;
    if(next){
      const ex=cur.dx+next.dx,ey=cur.dy+next.dy;
      cur.endAngle=Math.hypot(ex,ey)>1e-5?Math.atan2(ey,ex):cur.angle;
    }else cur.endAngle=Number.isFinite(endAngle)?endAngle:cur.angle;
  }
  return {segments,length};
}
export function samplePath(p,s,out){
  const segs=p.segments,n=segs.length;
  const clamped=s<0?0:(s>p.length?p.length:s);
  let a=segs[n-1];
  for(let i=0;i<n;i++){
    if(clamped<=segs[i].end){a=segs[i];break;}
  }
  const d=clamped>a.s?clamped-a.s:0;
  const frac=a.len>1e-7?(d<a.len?d/a.len:1):0;
  out.x=a.x+a.dx*d;out.y=a.y+a.dy*d;
  const segDelta=Math.atan2(Math.sin(a.endAngle-a.startAngle),Math.cos(a.endAngle-a.startAngle));
  out.angle=a.startAngle+segDelta*frac;
  return true;
}
export function buildBays(l,net){
  const t=CATALOG[l.key],p=net.portals.get(l.id),g=gates(l),at=(u,v)=>point(l,u,v);
  const curb=(lane,s,fallback)=>net.lanes[lane]?evalCurve(net.lanes[lane].curve,s,{dx:1,dy:0}):fallback;
  const start=curb(p.entryLaneId,p.entryS,g.entry),end=curb(p.exitLaneId,p.exitS,g.exit);
  const a=t.frontageEntranceU,b=t.frontageExitU,z=t.frontageV,W=t.plotWidth;
  const minAisleU=t.compactCottage?Math.max(a,.22):.45;
  const ux=Math.cos(l.angle),uy=Math.sin(l.angle); // +u (along plot frontage / road direction)
  const vx=-uy,vy=ux;                              // +v (outward toward road)
  const sDx=Number.isFinite(start.dx)?start.dx:ux,sDy=Number.isFinite(start.dy)?start.dy:uy;
  const eDx=Number.isFinite(end.dx)?end.dx:ux,eDy=Number.isFinite(end.dy)?end.dy:uy;
  const startAng=Math.atan2(sDy,sDx),endAng=Math.atan2(eDy,eDx);

  // When a junction displaces the merge, keep the vehicle inside the
  // painted opening until it has cleared the front edge of the plot.
  const displaced=(road,gate)=>Math.abs((road.x-gate.x)*ux+(road.y-gate.y)*uy)>.42;
  const neck=(inside,gate,road,sign)=>roundPoints([inside,
    {x:gate.x-vx*.18,y:gate.y-vy*.18},gate,
    {x:road.x-sign*ux*.18,y:road.y-sign*uy*.18},road]);
  return lotSlots(l).map(({u,v,aisle})=>{
    const turnU=Math.max(minAisleU,u-.35);
    const pos=at(u,v),mid=at(turnU,aisle);
    let inbound,outbound;
    if(t.compactCottage){
      // Curved curb-to-aisle Bezier (eliminates 90° sideways slide out of house driveways).
      const cEndU=Math.min(turnU,a+.55),cEnd=at(cEndU,aisle);
      const dIn=Math.hypot(cEnd.x-start.x,cEnd.y-start.y);
      const hIn1=Math.min(.38,dIn*.38);
      const p1In={x:start.x+sDx*hIn1,y:start.y+sDy*hIn1};
      let p2In,inEndAng=l.angle;
      if(cEndU-a<.25){
        p2In={x:cEnd.x+vx*.42,y:cEnd.y+vy*.42};
        inEndAng=Math.atan2(-vy,-vx);
      }else{
        const hIn2=Math.min(.36,Math.max(.14,(cEndU-a)*.65));
        p2In={x:cEnd.x-ux*hIn2,y:cEnd.y-uy*hIn2};
      }
      const inPts=cubicArc(start,p1In,p2In,cEnd,16);
      if(turnU-cEndU>.01)inPts.push(mid);
      inbound=compilePath(inPts,startAng,turnU-cEndU>.01?l.angle:inEndAng);

      const cStartU=Math.max(turnU,b-.55),cStart=at(cStartU,aisle);
      const hOut=Math.min(.38,Math.max(.18,(b-cStartU)*.65));
      const outCurve=cubicArc(
        cStart,
        {x:cStart.x+ux*hOut,y:cStart.y+uy*hOut},
        {x:end.x-eDx*hOut,y:end.y-eDy*hOut},
        end,16
      );
      const outPts=cStartU-turnU>.01?[mid,...outCurve]:outCurve;
      outbound=compilePath(outPts,l.angle,endAng);
    }else if(!t.stackedParking){
      const entry=at(a,aisle),exit=at(b,aisle),h=.38;
      const inPts=cubicArc(start,{x:start.x+sDx*h,y:start.y+sDy*h},{x:entry.x+vx*h,y:entry.y+vy*h},entry,16);
      const outPts=cubicArc(exit,{x:exit.x+vx*h,y:exit.y+vy*h},{x:end.x-eDx*h,y:end.y-eDy*h},end,16);
      inbound=compilePath([...inPts,mid],startAng,l.angle);
      outbound=compilePath([mid,...outPts],l.angle,endAng);
    }else{
      // Stacked parking lots: smooth U-turn Bezier through gate necks between road (+u) and forecourt (-u).
      const hGate=.38;
      const entIn=at(a,z),extOut=at(b,z);
      const inCurve=displaced(start,g.entry)?neck(entIn,g.entry,start,-1).reverse():cubicArc(
        start,
        {x:start.x+sDx*hGate,y:start.y+sDy*hGate},
        {x:entIn.x+ux*hGate,y:entIn.y+uy*hGate},
        entIn,16
      );
      const inRest=roundPoints([entIn,at(.45,z),at(.45,aisle),mid]);
      inbound=compilePath([...inCurve,...inRest.slice(1)],startAng,l.angle);

      const outPre=roundPoints([mid,at(W-.45,aisle),at(W-.45,z),extOut]);
      const outCurve=displaced(end,g.exit)?neck(extOut,g.exit,end,1):cubicArc(
        extOut,
        {x:extOut.x-ux*hGate,y:extOut.y-uy*hGate},
        {x:end.x-eDx*hGate,y:end.y-eDy*hGate},
        end,16
      );
      outbound=compilePath([...outPre,...outCurve.slice(1)],l.angle,endAng);
    }
    return {...pos,angle:l.angle+Math.sign(v-aisle)*Math.PI/2,mid,aisleS:inbound.length,inbound,outbound};
  });
}
