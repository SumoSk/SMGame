import {buildArcTable,projectPointOnCurve,evalCurve} from '../core/math-curves.js?v=gw4ghost';
import {halfRoad} from '../core/plots.js?v=gw4ghost';
// Straight, continuous frontage can cross a T node. Only the two curb
// connections need to be on the same usable lane, not the entire plot.
export function frontageRuns(edges,nodes){
 const runs=new Map(),byStart=new Map();
 for(const edge of edges){
  const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);
  if((a.elevation||0)!==0||(b.elevation||0)!==0)continue;
  if(edge.controlPoints||a.x!==b.x&&a.y!==b.y){runs.set(edge.id,{diagonal:true,curved:!!edge.controlPoints});continue;}
  const axis=a.x===b.x?'y':'x',lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis]);
  const key=axis+':'+a[axis==='x'?'y':'x']+':'+edge.roadType+':'+(edge.roadType==='oneway'?Math.sign(b[axis]-a[axis])+':':'');
  const run={lo,hi,axis,start:lo,end:hi,key};
  runs.set(edge.id,run);byStart.set(key+lo,run);
 }
 const ordered=[...runs.values()].filter(r=>!r.diagonal).sort((a,b)=>a.lo-b.lo);
 for(const r of ordered){
  const next=byStart.get(r.key+r.hi);
  if(next){next.start=r.start;r.next=next;}
 }
 for(const r of ordered.reverse())if(r.next)r.end=r.next.end;
 return runs;
}
export function homeAccess(lot,t,e,nodes,run,extent){
 const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);if(!run)return null;
 if((a.elevation||0)!==0||(b.elevation||0)!==0)return null;
 // Only the left curb of a forward-only road has a usable traffic lane.
 if(e.roadType==='oneway'&&!run.curved&&Math.cos(lot.angle)*(b.x-a.x)+Math.sin(lot.angle)*(b.y-a.y)<=0)return null;
 if(run.curved){
  const cp=e.controlPoints,c=buildArcTable(a.x,a.y,cp.c1x,cp.c1y,cp.c2x,cp.c2y,b.x,b.y,64),ux=Math.cos(lot.angle),uy=Math.sin(lot.angle),nx=-uy,ny=ux,half=t.plotWidth/2;
  const entry=t.frontageEntranceU-half,exit=t.frontageExitU-half;
  const gate=u=>{const x=lot.x+ux*u+nx*t.plotHeight/2,y=lot.y+uy*u+ny*t.plotHeight/2,p=projectPointOnCurve(c,x,y,96);const side=Math.sign((x-p.x)*p.dy-(y-p.y)*p.dx),r=halfRoad(e.roadType)+.35;
   if(!side||p.s<extent(a.id,e)+.36||p.s>c.length-extent(b.id,e)-.36||Math.abs(p.dist-r)>1.2)return null;
   return {s:p.s,side,x:p.x+p.dy*side*r,y:p.y-p.dx*side*r};};
  const g=gate(entry),h=gate(exit);if(!g||!h||g.side!==h.side||Math.abs(g.s-h.s)<1||e.roadType==='oneway'&&g.side<0)return null;
  return {...lot,edge:e.id,curbEntry:entry,curbExit:exit,labGates:{entry:{x:g.x,y:g.y},exit:{x:h.x,y:h.y}}};
 }
 if(run.diagonal){const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,center=(lot.x-a.x)*ux+(lot.y-a.y)*uy,half=t.plotWidth/2;
  if(center-half<0||center+half>len)return null;
  const sign=Math.cos(lot.angle)*ux+Math.sin(lot.angle)*uy>0?1:-1,low=extent(a.id,e)+.36,high=len-extent(b.id,e)-.36;
  if(high-low<1)return null;const lo=sign>0?low-center:center-high,hi=sign>0?high-center:center-low;
  const u=Math.max(lo,Math.min(hi-1,t.frontageEntranceU-half)),v=Math.min(hi,Math.max(u+1,t.frontageExitU-half));return {...lot,edge:e.id,curbEntry:u,curbExit:v,labGates:undefined};
 }
 const axis=run.axis;
 const center=lot[axis],half=t.plotWidth/2;
 if(center-half<run.start||center+half>run.end||center<run.lo||center>run.hi)return null;
 const sign=Math.round(axis==='x'?Math.cos(lot.angle):Math.sin(lot.angle));
 const inset=id=>extent(id,e)+.36;
 const low=run.lo+inset(a[axis]<b[axis]?a.id:b.id);
 const high=run.hi-inset(a[axis]<b[axis]?b.id:a.id);
 if(high-low<1)return null;
 const lo=sign>0?low-center:center-high,hi=sign>0?high-center:center-low;
 const entry=t.frontageEntranceU-half,exit=t.frontageExitU-half;
 const u=Math.max(lo,Math.min(hi-1,entry)),v=Math.min(hi,Math.max(u+1,exit));
 return {...lot,edge:e.id,curbEntry:u,curbExit:v};
}
