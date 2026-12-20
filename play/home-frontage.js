// Straight, continuous frontage can cross a T node. Only the two curb
// connections need to be on the same usable lane, not the entire plot.
export function frontageRuns(edges,nodes){
 const runs=new Map(),byStart=new Map();
 for(const edge of edges){
  const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);
  const axis=a.x===b.x?'y':'x',lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis]);
  const key=axis+':'+a[axis==='x'?'y':'x']+':'+edge.roadType+':';
  const run={lo,hi,axis,start:lo,end:hi,key};
  runs.set(edge.id,run);byStart.set(key+lo,run);
 }
 const ordered=[...runs.values()].sort((a,b)=>a.lo-b.lo);
 for(const r of ordered){
  const next=byStart.get(r.key+r.hi);
  if(next){next.start=r.start;r.next=next;}
 }
 for(const r of ordered.reverse())if(r.next)r.end=r.next.end;
 return runs;
}
export function homeAccess(lot,t,e,nodes,run,extent){
 const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),axis=run.axis;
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
