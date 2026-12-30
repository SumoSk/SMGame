import {minimumSpan,geometryKey} from './road-geometry.js?v=r44.44-joins';
import {junctionArt} from '../render/road-art.js?v=r44.44-joins';
import {buildArcTable,buildStraightCurve,evalCurve,projectPointOnCurve,segmentsDistance2D} from '../core/math-curves.js?v=r44.19';
import {frontageRuns} from './home-frontage.js?v=r44.44-joins';
import {gridPoint,roadEnd,roadFootprints} from './grid.js?v=r44.44-joins';
import {halfRoad} from '../core/plots.js?v=r44.26';
import {coast} from './phuket-coast.js?v=r44.19';

import {rebindFrontages,roadEditLotError,lotRect,lotPortal} from './lot-access.js?v=r44.44-joins';

// The coast reaches the bridge at y=19.6. Keep a short dry landing
// (including the widest road's curb), not the entire starter avenue.
export const PROTECTED_LANDING_Y=23;
export function starterCity() {
  return {
    nodes: [{id:1,x:195,y:-8}, {id:2,x:195,y:55}],
    edges: [{id:1,startNodeId:1,endNodeId:2,roadType:'large'}],
    lots: [], roadStyle:'smcity'
  };
}

export function onIsland({x,y}) {
  let inside = false;
  for (let i=0,j=coast.length-1;i<coast.length;j=i++) {
    const [ax,ay]=coast[i], [bx,by]=coast[j];
    if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
  }
  return inside;
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const along=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function project(a,b,p) {
  const dx=b.x-a.x, dy=b.y-a.y;
  return Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
}

// Pick the actual carriageway and curb, even at maximum zoom. A small
// extra allowance never reaches the next free grid line of a narrow road.
const pickPad=radius=>Math.min(.20,Math.max(0,radius));
export function snap(map,p,radius=0){
  const nodes=new Map(map.nodes.map(n=>[n.id,n]));
  let best=null,score=Infinity;
  for(const e of map.edges){
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
    const t=project(a,b,p),q=along(a,b,t),d=distance(q,p);
    if(d>halfRoad(e.roadType)+.14+pickPad(radius)||d>=score)continue;
    score=d;
    // Grab the actual node when touching a paved cap or junction.
    const limit=halfRoad(e.roadType)+.14+pickPad(radius);
    const da=distance(p,a),db=distance(p,b);
    best=Math.min(da,db)<=limit?(da<=db?a:b):t<=1e-8?a:t>=1-1e-8?b:gridPoint(q);
    // Keep real node IDs when rounding lands exactly on a junction.
    if(distance(best,a)<1e-8)best=a;
    if(distance(best,b)<1e-8)best=b;
  }
  // A junction is wider than its centerline: the paved corner of a
  // crossing or bend should select its existing node, not a nearby seam.
  if(best){
    let joint=null,nearest=Infinity;
    const arms=new Map();
    for(const e of map.edges)for(const id of [e.startNodeId,e.endNodeId]){
      const item=arms.get(id)||{count:0,width:0};
      item.count++;item.width=Math.max(item.width,halfRoad(e.roadType));arms.set(id,item);
    }
    for(const [id,{count,width}] of arms){
      if(count<2)continue;
      const n=nodes.get(id),d=distance(n,p),limit=width+.18+pickPad(radius);
      if(Math.max(Math.abs(n.x-p.x),Math.abs(n.y-p.y))<=limit&&d<nearest){joint=n;nearest=d;}
    }
    if(joint)return joint;
  }
  return best||gridPoint(p);
}

// Establish the axis from the drag FIRST, then snap along that axis only.
// Snapping a raw point to a nearby parallel road must never move the road off-grid.
export function snapRoadEnd(map,anchor,p,radius=0){
  const q=roadEnd(anchor,p),horizontal=q.y===anchor.y;
  const axis=horizontal?'x':'y',crossAxis=horizontal?'y':'x';
  const nodes=new Map(map.nodes.map(n=>[n.id,n]));
  let best=q,score=Infinity;
  const degree=new Map();
  for(const e of map.edges)for(const id of [e.startNodeId,e.endNodeId])degree.set(id,(degree.get(id)||0)+1);
  for(const e of map.edges){
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
    const limit=halfRoad(e.roadType)+.14+pickPad(radius);
    if(Math.abs(a[crossAxis]-b[crossAxis])<1e-8){
      if(Math.abs(a[crossAxis]-anchor[crossAxis])>1e-8)continue;
      // Do not pull a short extension back onto the endpoint it extends.
      if(q[axis]<Math.min(a[axis],b[axis])||q[axis]>Math.max(a[axis],b[axis]))continue;
      for(const n of [a,b]){
        const d=Math.abs(p[axis]-n[axis]);
        if(d<=limit&&d<score){best={x:n.x,y:n.y};score=d;}
      }
    }else{
      if(anchor[crossAxis]<Math.min(a[crossAxis],b[crossAxis])-1e-8||
         anchor[crossAxis]>Math.max(a[crossAxis],b[crossAxis])+1e-8){
        // Extend a terminal by at most two cells, only on a direct cap hit.
        const n=Math.abs(a[crossAxis]-anchor[crossAxis])<Math.abs(b[crossAxis]-anchor[crossAxis])?a:b;
        const gap=Math.abs(n[crossAxis]-anchor[crossAxis]),d=Math.abs(p[axis]-n[axis]);
        if(n.id!==1&&degree.get(n.id)===1&&gap<=Math.min(2,limit)&&distance(p,n)<=limit&&
           (n[axis]-anchor[axis])*Math.sign(q[axis]-anchor[axis])>0&&d<score){
          best={...q,[axis]:n[axis],terminalJoin:{edgeId:e.id,nodeId:n.id}};score=d;
        }
        continue;
      }
      const t=(anchor[crossAxis]-a[crossAxis])/(b[crossAxis]-a[crossAxis]);
      const n=gridPoint(along(a,b,t)),d=Math.abs(p[axis]-n[axis]);
      // A 1–2 cell overshoot would leave an unusable stub beyond the
      // crossing. Finish at its center unless another road is closer.
      const over=(q[axis]-n[axis])*Math.sign(q[axis]-anchor[axis]);
      if((d<=limit||(over>0&&over<3&&n[axis]!==anchor[axis]))&&d<score){
        best=n;score=d;
        // A junction inside a terminal by one or two cells creates a tiny
        // dead-end stub. On a direct cap hit, extend the source cap instead.
        const terminal=Math.abs(a[crossAxis]-anchor[crossAxis])<Math.abs(b[crossAxis]-anchor[crossAxis])?a:b;
        const gap=Math.abs(terminal[crossAxis]-anchor[crossAxis]);
        const origin=nodes.get(anchor.id)||map.nodes.find(n=>n.x===anchor.x&&n.y===anchor.y);
        if(gap>=1&&gap<=2&&degree.get(terminal.id)===1&&distance(p,terminal)<=limit&&origin&&origin.id!==1&&degree.get(origin.id)===1){
          const host=map.edges.find(e=>e.startNodeId===origin.id||e.endNodeId===origin.id);
          const other=host&&nodes.get(host.startNodeId===origin.id?host.endNodeId:host.startNodeId);
          if(other&&other[axis]===origin[axis]&&(terminal[crossAxis]-origin[crossAxis])*(other[crossAxis]-origin[crossAxis])<0&&
             gap<=Math.min(2,halfRoad(host.roadType)+.14+pickPad(radius))){
            best={x:terminal.x,y:terminal.y,sourceJoin:{edgeId:host.id,nodeId:origin.id,x:horizontal?origin.x:terminal.x,y:horizontal?terminal.y:origin.y}};
          }
        }
      }
    }
  }
  return best;
}

export function snapRoadTarget(map,anchor,p,radius=0){
  const best=snapRoadEnd(map,anchor,p,radius),hit=snap(map,p,radius);
  // Keep the original axis-snap API stable for the other callers.
  return hit.id!==undefined?{...best,hitNode:hit.id}:best;
}

// Centerline distance is sufficient for capsule clearance (pavement + curb).
// Connected segments are exempt only after the planner has split the real junction.
export function edgeCurve(e,a,b){
 const c=e.controlPoints;return c?buildArcTable(a.x,a.y,c.c1x,c.c1y,c.c2x,c.c2y,b.x,b.y,64):buildStraightCurve(a.x,a.y,b.x,b.y);
}
function curvedConflict(nodes,one,two){
 const gap=halfRoad(one.roadType)+halfRoad(two.roadType)+.28;
 // A cubic lies inside its control hull. Reject distant pairs before sampling.
 const bounds=e=>{
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),c=e.controlPoints;
  const xs=c?[a.x,b.x,c.c1x,c.c2x]:[a.x,b.x],ys=c?[a.y,b.y,c.c1y,c.c2y]:[a.y,b.y];
  return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
 };
 const u=bounds(one),v=bounds(two);
 if(u.right+gap<v.left||v.right+gap<u.left||u.bottom+gap<v.top||v.bottom+gap<u.top)return false;
 const sample=(e,other)=>{
  const c=edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId)),shared=id=>id===other.startNodeId||id===other.endNodeId;
  const lo=shared(e.startNodeId)?Math.min(c.length/3,gap*1.8):0,hi=c.length-(shared(e.endNodeId)?Math.min(c.length/3,gap*1.8):0);
  const n=Math.max(1,Math.min(128,Math.ceil((hi-lo)/.7)));
  return Array.from({length:n+1},(_,i)=>evalCurve(c,lo+(hi-lo)*i/n,{}));
 };
 const a=sample(one,two),b=sample(two,one);
 for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++)if(segmentsDistance2D(a[i-1].x,a[i-1].y,a[i].x,a[i].y,b[j-1].x,b[j-1].y,b[j].x,b[j].y)<gap)return true;
 return false;
}
export function roadConflict(nodes,one,two){
  const heights=e=>[nodes.get(e.startNodeId).elevation||0,nodes.get(e.endNodeId).elevation||0];
  const h=heights(one),k=heights(two);
  // Conservative vertical envelope: only bypass planar clearance if the entire spans are separated.
  if(Math.min(...h)-Math.max(...k)>=5||Math.min(...k)-Math.max(...h)>=5)return false;
  if(one.controlPoints||two.controlPoints)return curvedConflict(nodes,one,two);
  if([one.startNodeId,one.endNodeId].some(id=>id===two.startNodeId||id===two.endNodeId))return false;
  const a=nodes.get(one.startNodeId),b=nodes.get(one.endNodeId),c=nodes.get(two.startNodeId),d=nodes.get(two.endNodeId);
  const dx=b.x-a.x,dy=b.y-a.y,ex=d.x-c.x,ey=d.y-c.y,det=cross(dx,dy,ex,ey);
  if(Math.abs(det)>1e-7){
    const qx=c.x-a.x,qy=c.y-a.y,t=cross(qx,qy,ex,ey)/det,u=cross(qx,qy,dx,dy)/det;
    if(t>=0&&t<=1&&u>=0&&u<=1)return true;
  }
  const gap=Math.min(distance(a,along(c,d,project(c,d,a))),distance(b,along(c,d,project(c,d,b))),
    distance(c,along(a,b,project(a,b,c))),distance(d,along(a,b,project(a,b,d))));
  return gap<halfRoad(one.roadType)+halfRoad(two.roadType)+.28-1e-7;
}

// A shared node permits a junction, not overlapping pavement beyond its trim.
// Match the renderer's actual end sections (including .14 curb on each side).
// Include the next junction because short spans share the available trim.
function foldedJunction(map,nodes,edges,touched){
 const near=new Set(touched),localNodes=new Map(),curves=new Map(),localEdges=[];
 for(const e of edges){
  if(touched.has(e.startNodeId))near.add(e.endNodeId);
  if(touched.has(e.endNodeId))near.add(e.startNodeId);
 }
 for(const e of edges){
  if(!near.has(e.startNodeId)&&!near.has(e.endNodeId))continue;
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
  localNodes.set(a.id,a);localNodes.set(b.id,b);localEdges.push(e);
  curves.set(e.id,edgeCurve(e,a,b));
 }
 const {layouts}=junctionArt({...map,nodes:[...localNodes.values()],edges:localEdges},curves);
 for(const id of touched){
  const layout=layouts.get(id);
  if(!layout)continue;
  const sections=layout.ports.map(p=>{
   const dx=p.dy*(p.r+.14),dy=-p.dx*(p.r+.14);
   return [p.x+dx,p.y+dy,p.x-dx,p.y-dy];
  });
  for(let i=0;i<sections.length;i++)for(let j=0;j<i;j++){
   if(segmentsDistance2D(...sections[i],...sections[j])<1e-5)return true;
  }
  // Across a width change, the shorter section can lie entirely inside
  // the wider arm. Check the direction of both rendered curb guides too.
  if(layout.bend){
   const [a,b]=layout.ports;
   if(a.dx*b.dx+a.dy*b.dy<=0)continue;
   for(const side of [layout.curb.slice(0,layout.curb.length/2),layout.curb.slice(layout.curb.length/2).reverse()]){
    const forward=(p,q,v)=>(q[0]-p[0])*v.dx+(q[1]-p[1])*v.dy;
    if(forward(side[0],side[1],a)>1e-6||forward(side.at(-1),side.at(-2),b)>1e-6)return true;
   }
  }
 }
 return false;
}

// The graph contains real junctions, bends and width transitions only.
// Temporary drag endpoints are dissolved before testing junction clearance.
function editGraph(map){
  const nodes=new Map(),byPoint=new Map(),parts=[];
  let nextNode=(map.roadLab||map.freeRoads)?map.labNextNode||1:1,nextEdge=(map.roadLab||map.freeRoads)?map.labNextEdge||1:1;
  const key=p=>p.x+','+p.y+(map.roadLab?','+(p.elevation||0):'');
  for(const n of map.nodes){
    nodes.set(n.id,n);byPoint.set(key(n),n);nextNode=Math.max(nextNode,n.id+1);
  }
  for(const e of map.edges)nextEdge=Math.max(nextEdge,e.id+1);
  function at(p){
    let n=byPoint.get(key(p));
    if(!n){n={id:nextNode++,x:p.x,y:p.y,...(map.roadLab&&p.elevation?{elevation:p.elevation}:{})};nodes.set(n.id,n);byPoint.set(key(n),n);}
    return n;
  }
  function part(a,b,type,original=null,controlPoints=null){
    const edge=original&&a.id===original.startNodeId&&b.id===original.endNodeId?original:
      {id:nextEdge++,startNodeId:a.id,endNodeId:b.id,roadType:type,...(controlPoints?{controlPoints}:{})};
    parts.push({edge,original});
  }
  const keep=e=>part(nodes.get(e.startNodeId),nodes.get(e.endNodeId),e.roadType,e);
  function finish(splitInPlace=false,removedEnds=null){
    const arms=new Map(),live=new Set(),edges=[],changed=[],retained=new Set(),hosts=new Map();
    for(const part of parts){
      for(const id of [part.edge.startNodeId,part.edge.endNodeId]){
        if(!arms.has(id))arms.set(id,[]);
        arms.get(id).push(part);
      }
    }
    const other=(e,id)=>e.startNodeId===id?e.endNodeId:e.startNodeId;
    const seams=new Set();
    for(const [id,list] of arms){
      if(list.length!==2||id===1)continue;
      const a=list[0].edge,b=list[1].edge;
      if(a.roadType!==b.roadType||a.controlPoints||b.controlPoints)continue;
      // A deleted arm can leave a construction seam. Never reverse a
      // one-way segment or merge an unrelated old node elsewhere.
      const restored=removedEnds?.has(id);
      if(a.roadType==='oneway'&&(!restored||(a.startNodeId===id)===(b.startNodeId===id)))continue;
      const p=nodes.get(other(a,id)),q=nodes.get(other(b,id)),j=nodes.get(id);
      if(map.roadLab&&((p.elevation||0)!==(j.elevation||0)||(q.elevation||0)!==(j.elevation||0)))continue;
      if(restored){
        const ax=p.x-j.x,ay=p.y-j.y,bx=q.x-j.x,by=q.y-j.y;
        if(ax*bx+ay*by<0&&Math.abs(ax*by-ay*bx)<1e-7)seams.add(id);
      }
      if((p.x===j.x&&q.x===j.x&&(p.y-j.y)*(q.y-j.y)<0)||
         (p.y===j.y&&q.y===j.y&&(p.x-j.x)*(q.x-j.x)<0))seams.add(id);
    }
    // Only planLabPath can guarantee an original part is an exact subdivision.
    const inherited=new Set();
    for(const first of parts){
      if(first.seen)continue;
      const chain=[first];first.seen=true;
      function extend(id){
        while(seams.has(id)){
          const pair=arms.get(id),next=pair[0].seen?pair[1]:pair[0];
          if(next.seen)break;
          next.seen=true;chain.push(next);id=other(next.edge,id);
        }
        return id;
      }
      const e=first.edge,start=extend(e.startNodeId),end=extend(e.endNodeId);
      const edge=chain.length===1?e:{id:nextEdge++,startNodeId:start,endNodeId:end,roadType:e.roadType};
      live.add(start);live.add(end);edges.push(edge);
      if(edge===first.original){retained.add(edge.id);continue;}
      if(splitInPlace&&chain.length===1&&first.original)inherited.add(edge);
      changed.push(edge);
      for(const {original} of chain)if(original){
        if(!hosts.has(original.id))hosts.set(original.id,[]);
        hosts.get(original.id).push(edge);
      }
    }
    if(map.freeRoads&&!map.roadLab){
      const seen=new Set();
      for(const edge of edges){
        const key=geometryKey(edge,nodes);
        if(seen.has(key))return {error:'ถนนซ้อนแนวเดิม'};
        seen.add(key);
      }
    }
    const finalNodes=[],ops=[];
    for(const n of nodes.values())if(live.has(n.id)){
      finalNodes.push(n);
      if(n.id>=firstNewNode)ops.push({...n,op:'addNode'});
    }
    // Add first: removeEdge also drops a node's signal if its last arm vanishes.
    for(const e of changed)ops.push({...e,op:'addEdge'});
    for(const e of map.edges)if(!retained.has(e.id))ops.push({op:'removeEdge',edgeId:e.id});
    if(!ops.length)return {map,ops};
    const touched=new Set(),radii=new Map();
    const geometry=map.lots.length?roadFootprints({...map,nodes:finalNodes,edges}):[];
    const footprintByEdge=new Map(geometry.filter(f=>f.edgeId!==null).map(f=>[f.edgeId,f]));
    const runs=map.lots.length?frontageRuns(edges,nodes):null;
    // Recheck retained halves too: removing a neighbouring segment must
    // never leave a building spanning a gap or a save that cannot be loaded.
    for(const e of changed){touched.add(e.startNodeId);touched.add(e.endNodeId);}
    // Adding a street cannot move a distant driveway. Demolition still
    // checks every retained frontage for gaps along its whole length.
    for(const e of edges)if(retained.has(e.id)&&
      (!splitInPlace||touched.has(e.startNodeId)||touched.has(e.endNodeId)))hosts.set(e.id,[e]);
    // Revisit the entry side when an edit splits just the exit side.
    if(runs&&map.lots.some(l=>l.labGates?.exitEdge!=null)){
      const byEdge=new Map(edges.map(e=>[e.id,e]));
      for(const l of map.lots)if(l.labGates?.exitEdge!=null&&hosts.has(l.labGates.exitEdge)&&retained.has(l.edge))
        hosts.set(l.edge,[byEdge.get(l.edge)]);
    }
    const access=rebindFrontages(map.lots,hosts,nodes,(id,e)=>{
      const f=footprintByEdge.get(e.id);return f?(id===e.startNodeId?f.startTrim:f.endTrim):need(id);
    },runs,retained);
    if(access.error)return access;
    for(const op of access.ops)ops.push(op);
    const next={...map,nodes:finalNodes,edges,lots:access.lots,...((map.roadLab||map.freeRoads)?{labNextNode:nextNode,labNextEdge:nextEdge}:{})};
    // Only validate junctions touched by the current lab edit. Existing cities
    // retain their topology. Tangents point outwards from the common node.
    if((map.roadLab||map.freeRoads)){
      const finalArms=new Map();
      for(const e of edges)for(const id of [e.startNodeId,e.endNodeId]){
        if(!touched.has(id))continue;
        if(!finalArms.has(id))finalArms.set(id,[]);
        const c=edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId));
        const forward=id===e.startNodeId,p=evalCurve(c,forward?0:c.length,{});
        finalArms.get(id).push({x:p.dx*(forward?1:-1),y:p.dy*(forward?1:-1),edge:e});
      }
      for(const list of finalArms.values()){
        if(list.length>6)return {error:'ทางแยกเชื่อมได้ไม่เกิน 6 แขน · แยกจุดเชื่อมเพิ่ม'};
        for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
          const a=list[i],b=list[j],dot=a.x*b.x+a.y*b.y;
          // Wide roads need more angular separation. Dedicated merge ramps
          // will use a separate lane-level tool, not this ordinary junction.
          const minAngle=(a.edge.roadType==='large'||b.edge.roadType==='large'?30:20)*Math.PI/180;
          if(dot>Math.cos(minAngle)+1e-8)return {error:'มุมทางแยกแคบเกินไป · เพิ่มมุมหรือใช้ทางเชื่อมเฉพาะ'};
        }
      }
    }
    function need(id){
      if(radii.has(id))return radii.get(id);
      const list=arms.get(id);
      let radius=0;
      if(list.length>1)for(const p of list)radius=Math.max(radius,halfRoad(p.edge.roadType)+.18);
      radii.set(id,radius);return radius;
    }
    for(const e of edges){
      if(!touched.has(e.startNodeId)&&!touched.has(e.endNodeId))continue;
      const len=(map.roadLab||map.freeRoads)?edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId)).length:distance(nodes.get(e.startNodeId),nodes.get(e.endNodeId));
      if(len<3)return {error:'ช่วงถนนระหว่างจุดเชื่อมจริงต้องยาวอย่างน้อย 3 ช่อง'};
      // Short straight links between two junctions may share the setback
      // margin. Keep both .14 curbs and check the actual ports below.
      const compact=map.freeRoads&&!map.roadLab&&map.roadStyle==='smcity'&&!e.controlPoints&&
        arms.get(e.startNodeId).length>=3&&arms.get(e.endNodeId).length>=3;
      const required=minimumSpan(need(e.startNodeId),need(e.endNodeId),compact);
      if(len<required-1e-7)
        return {error:'ช่วงถนนสั้นเกินไปสำหรับมุมโค้งหรือทางแยก · เว้นระยะเพิ่ม'};
    }
    if(changed.length&&(map.freeRoads||map.roadLab)&&map.roadStyle==='smcity'&&foldedJunction(map,nodes,edges,touched))
      return {error:'ขอบถนนทับกัน · กางมุมให้กว้างขึ้นหรือลดความโค้ง',folded:true};
    // The footprint of retained roads hasn't changed. Only compare new
    // spans near one another, including a side road next to a new junction.
    for(const e of changed){
      const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),pad=halfRoad(e.roadType)+2.08;
      const left=Math.min(a.x,b.x)-pad,right=Math.max(a.x,b.x)+pad;
      const top=Math.min(a.y,b.y)-pad,bottom=Math.max(a.y,b.y)+pad;
      for(const other of edges){
        if(e===other)continue;
        // Splitting a roundabout approach changes the sample interval in
        // curvedConflict, even though the old pavement did not move.
        // Every new or extended road still runs the full collision check.
        if(inherited.has(e)&&(retained.has(other.id)||inherited.has(other)))continue;
        const c=nodes.get(other.startNodeId),d=nodes.get(other.endNodeId);
        if(!e.controlPoints&&!other.controlPoints&&(Math.max(c.x,d.x)<left||Math.min(c.x,d.x)>right||Math.max(c.y,d.y)<top||Math.min(c.y,d.y)>bottom))continue;
        if(roadConflict(nodes,e,other))return {error:'ถนนซ้อนพื้นที่ถนนเดิม · ลากให้เชื่อมตรงกลางหรือเว้นระยะ'};
      }
    }
    const error=roadEditLotError(map,next,geometry);
    return error?{error}:{map:next,ops};
  }
  const firstNewNode=nextNode;
  return {nodes,at,part,keep,finish};
}

export function compactRoads(map){
  const g=editGraph(map);
  for(const e of map.edges)g.keep(e);
  return g.finish();
}

// Walk the drag in integer grid coordinates. Reuse covered pavement, even
// in the middle, and create a shared node at every perpendicular crossing.
export function planRoad(map,a,b,roadType='small'){
  if(!['small','medium','large'].includes(roadType))return {error:'เลือกขนาดถนนก่อนสร้าง'};
  const sourceJoin=b.sourceJoin,terminalJoin=sourceJoin||b.terminalJoin;
  a=gridPoint(sourceJoin||a);b=roadEnd(a,b);
  const axis=a.x===b.x?'y':'x',side=axis==='x'?'y':'x';
  const sign=Math.sign(b[axis]-a[axis]),length=Math.abs(b[axis]-a[axis]);
  if(!Number.isSafeInteger(length)||length===0)return {error:'เลือกปลายถนนให้ห่างอีกนิด'};
  const g=editGraph(map),cuts=new Map([[0,0],[length,0]]);
  let extraRoad=null,trimmedEdge=null;
  if(terminalJoin){
    const edge=map.edges.find(e=>e.id===terminalJoin.edgeId),n=g.nodes.get(terminalJoin.nodeId);
    const other=edge&&n&&g.nodes.get(edge.startNodeId===n.id?edge.endNodeId:edge.startNodeId);
    const joint=sourceJoin?a:b,extension=n&&distance(n,joint),trim=!!sourceJoin?.trim;
    const degree=n&&map.edges.filter(e=>e.startNodeId===n.id||e.endNodeId===n.id).length;
    if(!edge||!n||!other||n.id===1||degree!==1||![edge.startNodeId,edge.endNodeId].includes(n.id)||
       n[axis]!==joint[axis]||other[axis]!==n[axis]||
       !Number.isInteger(extension)||extension<1||extension>(sourceJoin?.aligned?2:Math.min(2,halfRoad(edge.roadType)+.34)))return {error:'เลือกจุดเชื่อมตรงปลายถนนอีกครั้ง'};
    const direction=(joint[side]-n[side])*(other[side]-n[side]);
    if(trim?direction<=0||extension>=distance(n,other):direction>=0)return {error:'เลือกจุดเชื่อมตรงปลายถนนอีกครั้ง'};
    if(trim){
      const end=g.at(joint);
      if(edge.startNodeId===n.id)g.part(end,other,edge.roadType,edge);
      else g.part(other,end,edge.roadType,edge);
      trimmedEdge=edge.id;
    }else{
    const clearance=halfRoad(edge.roadType)+.3;
    for(let i=0;i<=extension;i++){
      const p=along(n,joint,i/extension);
      if(!onIsland({...p,[axis]:p[axis]+clearance})||!onIsland({...p,[axis]:p[axis]-clearance}))return {error:'สร้างถนนบนพื้นเกาะเท่านั้น'};
    }
    g.part(n,g.at(joint),edge.roadType);
    extraRoad={a:{x:n.x,y:n.y},b:{...joint},type:edge.roadType,length:extension};
    }
  }
  const position=n=>(n[axis]-a[axis])*sign;
  const point=s=>({[axis]:a[axis]+s*sign,[side]:a[side]});
  const cut=(s,delta=0)=>cuts.set(s,(cuts.get(s)||0)+delta);
  for(const edge of map.edges){
    if(edge.id===trimmedEdge)continue;
    const u=g.nodes.get(edge.startNodeId),v=g.nodes.get(edge.endNodeId);
    if(u[side]===v[side]){
      if(u[side]===a[side]){
        const x=position(u),y=position(v);
        const lo=Math.max(0,Math.min(x,y)),hi=Math.min(length,Math.max(x,y));
        if(hi>lo){cut(lo,1);cut(hi,-1);}
      }
      g.keep(edge);continue;
    }
    const s=position(u);
    if(s<0||s>length||a[side]<Math.min(u[side],v[side])||a[side]>Math.max(u[side],v[side])){
      g.keep(edge);continue;
    }
    cut(s);
    const n=g.at(point(s));
    if(n.id===u.id||n.id===v.id)g.keep(edge);
    else{
      g.part(u,n,edge.roadType,edge);
      g.part(n,v,edge.roadType,edge);
    }
  }
  const ordered=[...cuts.keys()].sort((x,y)=>x-y);
  const clearance=halfRoad(roadType)+.3;
  let covered=0,start=null,end=null,addedLength=0;
  for(let i=1;i<ordered.length;i++){
    const lo=ordered[i-1],hi=ordered[i];
    covered+=cuts.get(lo);
    if(covered)continue;
    const from=point(lo),to=point(hi);
    for(let s=lo;s<=hi;s++){
      const p=point(s);
      p[side]+=clearance;
      if(!onIsland(p))return {error:'สร้างถนนบนพื้นเกาะเท่านั้น'};
      p[side]-=2*clearance;
      if(!onIsland(p))return {error:'สร้างถนนบนพื้นเกาะเท่านั้น'};
    }
    start??=from;end=to;addedLength+=hi-lo;
    g.part(g.at(from),g.at(to),roadType);
  }
  if(!addedLength)return {error:'มีถนนอยู่บนแนวนี้แล้ว'};
  const result=g.finish();
  return result.error?result:{...result,start,end,addedLength,...(extraRoad?{extraRoad}:{})};
}

// Resolve a finger hit on a real junction before accepting an axis-locked
// near miss. Only move the unbuilt alignment or a terminal cap, never a
// through road/junction or an occupied building footprint.
export function planSnappedRoad(map,a,b,type='small'){
  const target=map.nodes.find(n=>n.id===b.hitNode);
  if(!target)return planRoad(map,a,b,type);
  const axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'x':'y',side=axis==='x'?'y':'x';
  const nodeAt=p=>map.nodes.find(n=>n.x===p.x&&n.y===p.y);
  const align=(from,to)=>{
    const gap=Math.abs(from[side]-to[side]);
    if(gap>2||Math.abs(from[axis]-to[axis])<3)return null;
    if(!gap)return planRoad(map,from,to,type);
    const start={...gridPoint(from),[side]:to[side]};
    const source=nodeAt(from);
    if(source){
      const arms=map.edges.filter(e=>e.startNodeId===source.id||e.endNodeId===source.id);
      if(source.id===1||arms.length!==1)return null;
      const host=arms[0],other=map.nodes.find(n=>n.id===(host.startNodeId===source.id?host.endNodeId:host.startNodeId));
      if(!other||other[axis]!==source[axis])return null;
      const trim=(start[side]-source[side])*(other[side]-source[side])>0;
      // Do not trim a road which carries building access; never remove a
      // junction. All remaining geometry still passes normal graph checks.
      if(trim&&map.lots.some(l=>l.edge===host.id||l.edgeId===host.id))return null;
      return planRoad(map,from,{...to,sourceJoin:{...start,edgeId:host.id,nodeId:source.id,trim,aligned:true}},type);
    }
    const host=roadAt(map,from,0);
    if(host){
      const u=map.nodes.find(n=>n.id===host.startNodeId),v=map.nodes.find(n=>n.id===host.endNodeId);
      if(!u||!v||u[axis]!==v[axis]||start[axis]!==u[axis]||start[side]<Math.min(u[side],v[side])||start[side]>Math.max(u[side],v[side]))return null;
    }
    return planRoad(map,start,to,type);
  };
  const direct=align(a,target);
  if(direct?.map)return direct;
  const source=nodeAt(a);
  if(source){
    const reversed=align(target,source);
    if(reversed?.map)return {...reversed,start:reversed.end,end:reversed.start};
  }
  return planRoad(map,a,b,type);
}

// Pick the nearest actual carriageway, not an arbitrary grid point.
export function roadAt(map,p,radius=.2,elevation=p.elevation||0) {
  const nodes=new Map(map.nodes.map(n=>[n.id,n]));
  let best=null,score=Infinity;
  for(const edge of map.edges) {
    const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);
    let d;
    if((map.roadLab||map.freeRoads)){
      const c=edgeCurve(edge,a,b),q=projectPointOnCurve(c,p.x,p.y,64);
      if(Math.abs((a.elevation||0)+((b.elevation||0)-(a.elevation||0))*q.s/Math.max(c.length,1e-9)-elevation)>.5)continue;
      d=q.dist;
    }else d=edge.controlPoints?projectPointOnCurve(edgeCurve(edge,a,b),p.x,p.y,64).dist:distance(p,along(a,b,project(a,b,p)));
    if(d<=halfRoad(edge.roadType)+radius && d<score){best=edge;score=d;}
  }
  return best;
}

// Protect only the bridge geometry, even after a junction splits the
// original edge or a reverse-direction extension merges it again.
export function removalRange(map,e,p){
  if(!e)return {error:'เลือกช่วงถนนที่ต้องการลบ'};
  let a=map.nodes.find(n=>n.id===e.startNodeId),b=map.nodes.find(n=>n.id===e.endNodeId);
  if(a.x===195&&b.x===195&&!(a.elevation||b.elevation)){
    if(a.y>b.y)[a,b]=[b,a];
    if(a.y<PROTECTED_LANDING_Y&&b.y>-8){
      const stop=Math.max(PROTECTED_LANDING_Y,a.y+3);
      if(!p||p.y<=stop||b.y<=stop)return {a,b,error:'ไม่สามารถลบสะพานและทางเข้าเกาะ'};
      const cut={x:195,y:stop};
      for(const lot of map.lots)if(lot.edge===e.id){
        const r=lotRect(lot);
        if(r.y+r.height+.34>stop)return {a:cut,b,error:'ถนนส่วนต่อขยายนี้เชื่อมกับอาคารอยู่'};
      }
      return {a:cut,b,bridge:true,keepFrom:a};
    }
  }
  if(a.id===1||b.id===1)return {a,b,error:'ไม่สามารถลบถนนทางเข้าเกาะ'};
  if(map.lots.some(l=>l.edge===e.id||l.edgeId===e.id||l.labGates?.exitEdge===e.id))return {a,b,error:'ถนนนี้เชื่อมกับอาคารอยู่'};
  return {a,b};
}

export function planRemoveRoad(map,edgeId,p){
  const edge=map.edges.find(e=>e.id===edgeId),range=removalRange(map,edge,p);
  if(range.error)return {error:range.error};
  const g=editGraph(map);
  for(const e of map.edges){
    if(e!==edge)g.keep(e);
    else if(range.bridge)g.part(g.nodes.get(range.keepFrom.id),g.at(range.a),e.roadType,e);
  }
  return g.finish(false,new Set([edge.startNodeId,edge.endNodeId]));
}

 // Experimental free-angle road tool; production planner remains unchanged.
 export function snapLabRoad(map,p,elevation=p.elevation||0){
  const nodes=new Map(map.nodes.map(n=>[n.id,n])),arms=new Map();
  let best={x:Math.round(p.x*64)/64,y:Math.round(p.y*64)/64,...(elevation?{elevation}:{})},score=Infinity,joint=null,jointScore=Infinity;
  for(const e of map.edges){
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),limit=halfRoad(e.roadType)+.25;
    for(const n of [a,b]){
      if((n.elevation||0)!==elevation)continue;
      const v=arms.get(n.id)||{count:0,width:0};
      v.count++;v.width=Math.max(v.width,limit);arms.set(n.id,v);
    }
    if((a.elevation||0)!==elevation||(b.elevation||0)!==elevation){
      for(const n of [a,b]){const d=distance(p,n);if((n.elevation||0)===elevation&&d<=limit&&d<score){best=n;score=d;}}
      continue;
    }
    const q=e.controlPoints?projectPointOnCurve(edgeCurve(e,a,b),p.x,p.y,64):along(a,b,project(a,b,p)),d=distance(q,p);
    if(d>limit||d>=score)continue;
    score=d;
    const da=distance(p,a),db=distance(p,b);
    best=Math.min(da,db)<=limit?(da<=db?a:b):{x:q.x,y:q.y,...(elevation?{elevation}:{})};
  }
  // Prefer the existing junction when the pointer touches its paved area.
  // This prevents a tiny extra arm beside a wide or oblique intersection.
  for(const [id,v] of arms){
    if(v.count<2)continue;
    const n=nodes.get(id),d=distance(p,n);
    if(d<=v.width&&d<jointScore){joint=n;jointScore=d;}
  }
  return joint||best;
}

const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function controls(a,b,cp){return [a,cp?{x:cp.c1x,y:cp.c1y}:mix(a,b,1/3),cp?{x:cp.c2x,y:cp.c2y}:mix(a,b,2/3),b];}
function splitC(p,t){const a=mix(p[0],p[1],t),b=mix(p[1],p[2],t),c=mix(p[2],p[3],t),d=mix(a,b,t),e=mix(b,c,t),f=mix(d,e,t);return [[p[0],a,d,f],[f,e,c,p[3]]];}
function subC(p,a,b){return splitC(splitC(p,b)[0],a/b)[1];}
function atC(p,t){return splitC(p,t)[0][3];}
function tangent(p,t){const u=1-t;return {x:3*(u*u*(p[1].x-p[0].x)+2*u*t*(p[2].x-p[1].x)+t*t*(p[3].x-p[2].x)),y:3*(u*u*(p[1].y-p[0].y)+2*u*t*(p[2].y-p[1].y)+t*t*(p[3].y-p[2].y))};}
function intersections(p,q,np,nq){
 // Control hull broad phase also covers the endpoint snap tolerance.
 const bounds=a=>({l:Math.min(...a.map(v=>v.x)),r:Math.max(...a.map(v=>v.x)),t:Math.min(...a.map(v=>v.y)),b:Math.max(...a.map(v=>v.y))});
 const x=bounds(p),y=bounds(q),pad=.08;
 if(x.r+pad<y.l||y.r+pad<x.l||x.b+pad<y.t||y.b+pad<x.t)return [];
 const a=Array.from({length:np+1},(_,i)=>atC(p,i/np)),b=Array.from({length:nq+1},(_,i)=>atC(q,i/nq)),out=[];
 const add=(t,u)=>{if(!out.some(v=>Math.abs(v.t-t)<1e-5&&Math.abs(v.u-u)<1e-5))out.push({t,u});};
 for(let i=0;i<np;i++)for(let j=0;j<nq;j++){
  const x=a[i],y=b[j],dx=a[i+1].x-x.x,dy=a[i+1].y-x.y,ex=b[j+1].x-y.x,ey=b[j+1].y-y.y,det=cross(dx,dy,ex,ey);
  if(Math.abs(det)<1e-10)continue;
  const rx=y.x-x.x,ry=y.y-x.y,t0=cross(rx,ry,ex,ey)/det,u0=cross(rx,ry,dx,dy)/det;
  if(t0<-.001||t0>1.001||u0<-.001||u0>1.001)continue;
  let t=(i+t0)/np,u=(j+u0)/nq;
  for(let k=0;k<8;k++){const v=atC(p,t),w=atC(q,u),d=tangent(p,t),e=tangent(q,u),den=cross(d.x,d.y,e.x,e.y);if(Math.abs(den)<1e-10)break;const rx=w.x-v.x,ry=w.y-v.y;t+=cross(rx,ry,e.x,e.y)/den;u+=cross(rx,ry,d.x,d.y)/den;}
  if(t>=-1e-6&&t<=1+1e-6&&u>=-1e-6&&u<=1+1e-6&&distance(atC(p,t),atC(q,u))<1e-5)add(Math.max(0,Math.min(1,t)),Math.max(0,Math.min(1,u)));
 }
 // Snap endpoints projected onto the host, including tangential joins.
 for(const [t,x] of [[0,p[0]],[1,p[3]]]){
  let u=0,best=Infinity;for(let i=0;i<=nq;i++){const d=distance(x,b[i]);if(d<best){best=d;u=i/nq;}}
  for(let k=0;k<12;k++){const v=atC(q,u),d=tangent(q,u),den=d.x*d.x+d.y*d.y;if(den<1e-9)break;u=Math.max(0,Math.min(1,u+((x.x-v.x)*d.x+(x.y-v.y)*d.y)/den));}
  if(distance(x,atC(q,u))<.08)add(t,u);
 }
 return out;
}
function planLabPath(map,a,b,type,cp=null){
 if(!map.roadLab&&(a.elevation||b.elevation))return {error:'สร้างถนนได้เฉพาะระดับพื้นดิน'};
 if(![a.x,a.y,b.x,b.y,...(cp?Object.values(cp):[])].every(Number.isFinite))return {error:'ตำแหน่งถนนไม่ถูกต้อง'};
 const curve=edgeCurve({controlPoints:cp},a,b),len=curve.length;
 if((map.roadLab||map.freeRoads)&&len>240)return {error:'สร้างถนนได้ไม่เกิน 240 ช่องต่อครั้ง · แบ่งเป็นช่วง'};
 if((map.roadLab||map.freeRoads)&&cp&&Number.isFinite(len)){
   const n=Math.max(8,Math.min(256,Math.ceil(len/.25))),minRadius=halfRoad(type)*2+.5;
   let last=evalCurve(curve,0,{});
   for(let i=1;i<=n;i++){
     const p=evalCurve(curve,len*i/n,{}),angle=Math.acos(Math.max(-1,Math.min(1,last.dx*p.dx+last.dy*p.dy)));
     if(angle>1e-6&&(len/n)/angle<minRadius)return {error:'โค้งแคบเกินไปสำหรับความกว้างถนน'};
     last=p;
   }
 }
 if(!['small','medium','large','oneway'].includes(type)||!Number.isFinite(len)||len<3)return {error:'ถนนต้องยาวอย่างน้อย 3 ช่อง'};
 const pad=halfRoad(type)+.3,n=Math.ceil(len);
 for(let i=0;i<=n;i++){const p=evalCurve(curve,len*i/n,{});if(!onIsland({x:p.x-p.dy*pad,y:p.y+p.dx*pad})||!onIsland({x:p.x+p.dy*pad,y:p.y-p.dx*pad}))return {error:'สร้างถนนบนพื้นเกาะเท่านั้น'};}
 const g=editGraph(map),p=controls(a,b,cp),cuts=[{t:0,n:g.at(a)},{t:1,n:g.at(b)}];
 const unique=arr=>arr.sort((a,b)=>a.t-b.t).filter((v,i,all)=>!i||Math.abs(v.t-all[i-1].t)>1e-5);
 const parts=(arr,poly,type,original,curved)=>{const ordered=unique(arr);for(let i=1;i<ordered.length;i++){const l=ordered[i-1],r=ordered[i],s=subC(poly,l.t,r.t);g.part(l.n,r.n,type,original,curved?{c1x:s[1].x,c1y:s[1].y,c2x:s[2].x,c2y:s[2].y}:null);}};
 for(const e of map.edges){
  const u=g.nodes.get(e.startNodeId),v=g.nodes.get(e.endNodeId),q=controls(u,v,e.controlPoints);
  const az=a.elevation||0,bz=b.elevation||0,uz=u.elevation||0,vz=v.elevation||0;
  if(Math.min(az,bz)-Math.max(uz,vz)>=5||Math.min(uz,vz)-Math.max(az,bz)>=5){g.keep(e);continue;}
  if(!cp&&!e.controlPoints){
   const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
   if(Math.abs(cross(dx,dy,u.x-a.x,u.y-a.y))<1e-7&&Math.abs(cross(dx,dy,v.x-a.x,v.y-a.y))<1e-7){
    const t=x=>((x.x-a.x)*dx+(x.y-a.y)*dy)/den;
    if(Math.min(1,Math.max(t(u),t(v)))-Math.max(0,Math.min(t(u),t(v)))>1e-7)return {error:'ถนนซ้อนแนวเดิม'};
   }
  }
  const hits=intersections(p,q,cp?64:1,e.controlPoints?64:1),host=[{t:0,n:u},{t:1,n:v}];
  for(const h of hits){
   const point=atC(q,h.u),za=az+(bz-az)*h.t,zb=uz+(vz-uz)*h.u;
   if(Math.abs(za-zb)>1e-6)return {error:'ระดับถนนไม่ตรงกันหรือระยะลอดไม่พอ'};
   if(az!==bz&&!(h.t<1e-6||h.t>1-1e-6))return {error:'ห้ามสร้างแยกกลางทางลาด'};
   if(uz!==vz&&!(h.u<1e-6||h.u>1-1e-6))return {error:'ห้ามสร้างแยกกลางทางลาด'};
   const node=h.u<1e-6?u:h.u>1-1e-6?v:g.at({...point,elevation:zb});
   if(node.y<PROTECTED_LANDING_Y&&u.x===195&&v.x===195&&Math.min(u.y,v.y)<PROTECTED_LANDING_Y)return {error:'ห้ามแก้สะพานทางเข้า'};
   if(h.t<1e-6)cuts[0].n=node;else if(h.t>1-1e-6)cuts[1].n=node;else cuts.push({t:h.t,n:node});
   if(h.u>1e-6&&h.u<1-1e-6)host.push({t:h.u,n:node});
  }
  if(host.length===2)g.keep(e);else parts(host,q,e.roadType,e,!!e.controlPoints);
 }
 parts(cuts,p,type,null,!!cp);
 const result=g.finish(map.freeRoads&&!map.roadLab);return result.error?result:{...result,start:a,end:b,addedLength:len};
}
export function planLabRoad(map,a,b,type='small'){return planLabPath(map,a,b,type);}
export function labCurveControls(a,b,bend=.25){
 const c={x:(a.x+b.x)/2-(b.y-a.y)*bend,y:(a.y+b.y)/2+(b.x-a.x)*bend};
 return {c1x:a.x+2*(c.x-a.x)/3,c1y:a.y+2*(c.y-a.y)/3,c2x:b.x+2*(c.x-b.x)/3,c2y:b.y+2*(c.y-b.y)/3};
}
export function planLabCurve(map,a,b,type='small',bend=.25){
 if(distance(a,b)<12)return {error:'ถนนโค้งต้องยาวอย่างน้อย 12 ช่อง'};
 return planLabPath(map,a,b,type,labCurveControls(a,b,bend));
}

// Roundabout: four native cubic arcs, clockwise for left-hand traffic.
// Existing roads are not cut automatically: attach approach roads after placement.
export function labRoundaboutArcs(center,rim){
 const radius=distance(center,rim);
 if(!Number.isFinite(radius)||radius<6||radius>60)return [];
 return ringGeometry(center,rim);
}
export function ringGeometry(center,rim){
 const radius=distance(center,rim);
 if(!Number.isFinite(radius)||radius<1||radius>240)return [];
 const k=4*(Math.sqrt(2)-1)/3,angle=Math.atan2(rim.y-center.y,rim.x-center.x);
 const points=Array.from({length:4},(_,i)=>{const t=angle+i*Math.PI/2;return {x:center.x+radius*Math.cos(t),y:center.y+radius*Math.sin(t),tx:-Math.sin(t),ty:Math.cos(t)};});
 return points.map((a,i)=>{const b=points[(i+1)%4];return {a:{x:a.x,y:a.y},b:{x:b.x,y:b.y},controlPoints:{c1x:a.x+k*radius*a.tx,c1y:a.y+k*radius*a.ty,c2x:b.x-k*radius*b.tx,c2y:b.y-k*radius*b.ty}};});
}
export function planLabRoundabout(map,center,rim){
 if(!(map.roadLab||map.freeRoads))return {error:'วงเวียนใช้ได้ในห้องทดลองเท่านั้น'};
 const arcs=labRoundaboutArcs(center,rim);
 if(!arcs.length)return {error:'รัศมีวงเวียนต้องอยู่ระหว่าง 6–60 ช่อง'};
 const g=editGraph(map),type='oneway',pad=halfRoad(type)+.3;
 for(const e of map.edges)g.keep(e);
 let addedLength=0;
 for(const arc of arcs){
  const c=edgeCurve(arc,arc.a,arc.b),n=Math.ceil(c.length);
  for(let i=0;i<=n;i++){const p=evalCurve(c,c.length*i/n,{});if(!onIsland({x:p.x-p.dy*pad,y:p.y+p.dx*pad})||!onIsland({x:p.x+p.dy*pad,y:p.y-p.dx*pad}))return {error:'วงเวียนต้องอยู่บนเกาะ'};}
  const a=g.at(arc.a),b=g.at(arc.b);
  if(map.nodes.some(v=>v.id===a.id||v.id===b.id))return {error:'วางวงเวียนในพื้นที่ว่างก่อนเชื่อมถนน'};
  g.part(a,b,type,null,arc.controlPoints);addedLength+=c.length;
 }
 const result=g.finish();
 return result.error?result:{...result,start:center,end:rim,addedLength};
}

// Internal elevation planner; deliberately not exposed in the UI until 3D rendering,
// vehicle heights and ground-level lot access are integrated. Heights in metres.
export function planLabElevatedRoad(map,a,b,type='small',startLevel=0,endLevel=startLevel,metresPerCell=8,bend=0){
 if(!map.roadLab||![startLevel,endLevel].every(n=>Number.isInteger(n)&&n>=-3&&n<=3)||!Number.isFinite(metresPerCell)||metresPerCell<=0)return {error:'ระดับถนนไม่ถูกต้อง'};
 const z1=startLevel*5,z2=endLevel*5;
 // Match the venue world scale (8 metres per world unit). Grade uses arc length.
 if(!Number.isFinite(bend)||Math.abs(bend)>.5)return {error:'ความโค้งไม่ถูกต้อง'};
 if(bend&&distance(a,b)<12)return {error:'ถนนโค้งต้องยาวอย่างน้อย 12 ช่อง'};
 const cp=bend?labCurveControls(a,b,bend):null;
 const length=edgeCurve({controlPoints:cp},a,b).length;
 if(Math.abs(z2-z1)>length*metresPerCell*.08+1e-8)return {error:'ทางลาดชันเกินไป'};
 return planLabPath(map,{...a,elevation:z1},{...b,elevation:z2},type,cp);
}
