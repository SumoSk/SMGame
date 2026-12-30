// Main game only. Reuse the same geometry for picking, preview and confirmation.
import {minimumSpan} from './road-geometry.js?v=r44.44-joins';
import {edgeCurve,ringGeometry,planLabRoad,planLabCurve,labCurveControls} from './roads.js?v=r44.44-joins';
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
  const span={a,b,curve,r,straight:!cp,left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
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

export function snapStreet(map,p,pad=.45,type=null){
 const {spans,arms}=geometry(map);
 let best=null,score=Infinity,junction=null,jointScore=Infinity;
 const extra=Math.min(.85,Math.max(.25,pad));
 for(const {a,b,curve,r,straight,left,right,top,bottom} of spans){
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
  const compact=straight&&map.freeRoads&&!map.roadLab&&map.roadStyle==='smcity'&&neighbours.length>=3;
  const minimum=minimumSpan(Math.max(r,type?halfRoad(type):0)+.18,radius,compact);
  best=remaining<minimum-1e-7?end:{x:q.x,y:q.y};
 }
 return junction||best||{x:Math.round(p.x*1e6)/1e6,y:Math.round(p.y*1e6)/1e6};
}

// Never silently replace a selected endpoint with a different T junction.
export function planStreet(map,a,b,type,bend=0){
 return bend?planLabCurve(map,a,b,type,bend):planLabRoad(map,a,b,type);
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

// Render a rejected drag with native pavement and markings. Isolated draft
// nodes cannot alter existing intersections, lot access, or simulation IDs.
// The caller keeps this surface separate from the construction plan.
export function blockedRoadPreview(map,curves,anchor,end,type,bend){
 const a=end.sourceJoin||anchor;
 const pieces=bend===2?ringGeometry(a,end).map(arc=>({...arc,type:'oneway'})):
   [{a,b:end,type,controlPoints:bend?labCurveControls(a,end,bend):null}];
 for(const [join,from] of [[end.sourceJoin,anchor],[end.terminalJoin,null]]){
  if(!join)continue;
  const edge=map.edges.find(e=>e.id===join.edgeId);
  const start=from||map.nodes.find(n=>n.id===join.nodeId);
  if(edge&&start)pieces.push({a:start,b:from?a:end,type:edge.roadType});
 }
 const nodes=map.nodes.slice(),edges=map.edges.slice(),cs=new Map(curves),draft=new Map(),outlines=[];
 function node(p){
  const key=[p.x,p.y,p.elevation||0].join('/');
  if(!draft.has(key)){
   const id=-1-draft.size;
   nodes.push({id,x:p.x,y:p.y,elevation:p.elevation||0});
   draft.set(key,id);
  }
  return draft.get(key);
 }
 for(const piece of pieces){
  const {a,b,type:roadType,controlPoints}=piece;
  const length=distance(a,b);
  if(!Number.isFinite(length)||length<.01||length>480)continue;
  const id=-1-outlines.length;
  const edge={id,startNodeId:node(a),endNodeId:node(b),roadType,controlPoints};
  edges.push(edge);
  cs.set(id,edgeCurve(edge,a,b));
  outlines.push(piece);
 }
 return {surface:outlines.length?{...map,nodes,edges}:map,curves:cs,outlines};
}
