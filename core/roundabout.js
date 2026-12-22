// Recognise the continuous clockwise one-way cycle, including split quarter arcs.
// No extra keys on saved roads. A lone curved slip road does not count.
export function roundaboutEdges(edges,nodes){
 const arcs=[],from=new Map(),result=new Set();
 for(const e of edges){
  const c=e.controlPoints;if(e.roadType!=='oneway'||!c)continue;
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);if(!a||!b)continue;
  const u=c.c1x-a.x,v=c.c1y-a.y,x=b.x-c.c2x,y=b.y-c.c2y;
  if(u*y-v*x<=0)continue;
  const arc={e,u,v,x,y};arcs.push(arc);
  if(!from.has(a.id))from.set(a.id,[]);
  from.get(a.id).push(arc);
 }
 const seen=new Set();
 for(const first of arcs){
  if(seen.has(first))continue;
  let p=first;const path=new Map();
  while(p&&!seen.has(p)){
   seen.add(p);path.set(p,path.size);
   p=from.get(p.e.endNodeId)?.find(q=>p.x*q.u+p.y*q.v>.999*Math.hypot(p.x,p.y)*Math.hypot(q.u,q.v));
  }
  if(p&&path.has(p)&&path.size-path.get(p)>=4)
   for(const [a,i] of path)if(i>=path.get(p))result.add(a.e.id);
 }
 return result;
}
