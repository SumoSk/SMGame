// Main game only. Reuse the same geometry for picking, preview and confirmation.
import {edgeCurve,planLabRoad,planLabCurve,labCurveControls} from './roads.js?v=r44.42-road-joins';
import {halfRoad} from '../core/plots.js?v=r44.19';
import {evalCurve,projectPointOnCurve} from '../core/math-curves.js?v=r44.19';

let cached;
function geometry(map){
 if(cached?.edges===map.edges&&cached.nodes===map.nodes)return cached;
 const byId=new Map(map.nodes.map(n=>[n.id,n])),arms=new Map(),spans=[];
 for(const edge of map.edges){
  const a=byId.get(edge.startNodeId),b=byId.get(edge.endNodeId);
  if(!a||!b||(!map.roadLab&&(a.elevation||b.elevation)))continue;
  const curve=edgeCurve(edge,a,b),r=halfRoad(edge.roadType);
  const cp=edge.controlPoints,x=[a.x,b.x],y=[a.y,b.y];
  if(cp){x.push(cp.c1x,cp.c2x);y.push(cp.c1y,cp.c2y);}
  const span={a,b,curve,r,left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
  spans.push(span);
  for(const n of [a,b]){
   if(!arms.has(n.id))arms.set(n.id,[]);
   arms.get(n.id).push(span);
  }
 }
 cached={nodes:map.nodes,edges:map.edges,arms,spans};
 return cached;
}
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const point=(curve,s)=>{const {x,y}=evalCurve(curve,s,{});return {x,y};};

export function snapStreet(map,p,pad=.45){
 const {spans,arms}=geometry(map);
 let best=null,score=Infinity,junction=null,jointScore=Infinity;
 const extra=Math.min(.85,Math.max(.25,pad));
 for(const {a,b,curve,r,left,right,top,bottom} of spans){
  const limit=r+extra;
  if(p.x<left-limit||p.x>right+limit||p.y<top-limit||p.y>bottom+limit)continue;
  const da=distance(p,a),db=distance(p,b);
  for(const n of [a,b]){
   const d=n===a?da:db;
   if(arms.get(n.id).length>1&&d<=r+.25&&d<jointScore){junction=n;jointScore=d;}
  }
  const q=projectPointOnCurve(curve,p.x,p.y,64);
  if(q.dist>limit||q.dist>=score)continue;
  score=q.dist;
  // A mid-block split must leave two usable spans. Test distance along
  // the pavement, so picking the outer curb works like picking its centre.
  const nearStart=q.s<=curve.length/2;
  const end=nearStart?a:b,remaining=nearStart?q.s:curve.length-q.s;
  const neighbours=arms.get(end.id);
  const radius=neighbours.length>1?Math.max(...neighbours.map(v=>v.r))+.18:0;
  const minimum=Math.max(3,r+.18+radius+.1);
  best=remaining<minimum+1e-6?end:{x:q.x,y:q.y};
 }
 return junction||best||{x:Math.round(p.x*64)/64,y:Math.round(p.y*64)/64};
}

// If an angled turn at a dead end folds its kerbs, try a nearby T instead.
// Every alternative goes through the full planner, including bridge and lot checks.
export function planStreet(map,a,b,type,bend=0){
 const plan=(p,q)=>bend?planLabCurve(map,p,q,type,bend):planLabRoad(map,p,q,type);
 const first=plan(a,b);
 if(!first.folded||bend)return first;
 const {arms}=geometry(map);
 for(const [end,other,reverse] of [[a,b,false],[b,a,true]]){
  const list=arms.get(end.id);
  if(list?.length!==1||end.id===1)continue;
  const span=list[0],c=span.curve;
  if(c.length<6.25)continue;
  const offset=point(c,span.a.id===end.id?3.25:c.length-3.25);
  const dx=other.x-end.x,dy=other.y-end.y;
  const along=(dx*(offset.x-end.x)+dy*(offset.y-end.y))/(distance(end,offset)*Math.hypot(dx,dy));
  if(!(along>0&&along<.5))continue;
  const adjusted=reverse?plan(other,offset):plan(offset,other);
  if(!adjusted.error)return adjusted;
 }
 return first;
}

// Measure in world space. At a terminal, straight ahead is zero.
// On a through road use the nearer of the two tangent directions.
export function joinAngle(map,p,other){
 const x=other.x-p.x,y=other.y-p.y,len=Math.hypot(x,y);
 if(len<.01)return null;
 const {arms,spans}=geometry(map);
 const atNode=arms.get(p.id);
 let cosine=-Infinity;
 if(atNode){
  for(const {a,curve} of atNode){
   const start=a.id===p.id,q=evalCurve(curve,start?0:curve.length,{});
   const dot=(q.dx*x+q.dy*y)/len;
   cosine=Math.max(cosine,(start?-1:1)*dot);
  }
 }else{
  for(const {left,right,top,bottom,curve,a,b} of spans){
   if((a.elevation||0)!==(p.elevation||0)||(b.elevation||0)!==(p.elevation||0))continue;
   if(p.x<left-.01||p.x>right+.01||p.y<top-.01||p.y>bottom+.01)continue;
   const q=projectPointOnCurve(curve,p.x,p.y,64);
   if(q.dist<.01)cosine=Math.max(cosine,Math.abs((q.dx*x+q.dy*y)/len));
  }
 }
 return Number.isFinite(cosine)?Math.round(Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI):null;
}

// Connected ends measure from the existing road. In open space give the
// heading clockwise from map east. A roundabout uses the radius and full sweep.
export function previewAngles(map,a,b,bend){
 if(distance(a,b)<.01)return [null,null];
 const heading=(p,q)=>(Math.round(Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI)+360)%360;
 if(bend===2)return [360,heading(a,b)];
 const cp=bend?labCurveControls(a,b,bend):null;
 const start=cp?{x:cp.c1x,y:cp.c1y}:b,end=cp?{x:cp.c2x,y:cp.c2y}:a;
 const from=joinAngle(map,a,start),to=joinAngle(map,b,end);
 return [from??heading(a,start),to??(cp?heading(end,b):null)];
}
