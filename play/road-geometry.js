// The two .14 curbs may share the junction setback on a short T-to-T link.
export function minimumSpan(a,b,compact){
 return Math.max(3,a+b+(compact?2*(.14-.18):.10));
}

// Normalise direction, including the order of the Bezier handles. Opposite
// arcs may share both nodes. Reversing the same road is still a duplicate.
export function geometryKey(e,nodes){
 const flip=e.startNodeId>e.endNodeId;
 const i=flip?e.endNodeId:e.startNodeId,j=flip?e.startNodeId:e.endNodeId;
 const key=i+':'+j,c=e.controlPoints;
 if(!c)return key;
 const a=nodes.get(i),b=nodes.get(j);
 const dx=b.x-a.x,dy=b.y-a.y;
 const onLine=(x,y)=>Math.abs((x-a.x)*dy-(y-a.y)*dx)<1e-7;
 if(onLine(c.c1x,c.c1y)&&onLine(c.c2x,c.c2y))return key;
 const controls=flip?[c.c2x,c.c2y,c.c1x,c.c1y]:[c.c1x,c.c1y,c.c2x,c.c2y];
 return key+':'+controls.map(n=>Math.round(n*1e7)).join(':');
}
