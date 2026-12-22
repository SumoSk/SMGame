// Select the actual projected junction center, independently of carriageway hit tests.
// Fixed screen-space tolerance keeps junctions clickable when zoomed out or tilted.
export function junctionBounds(art){
 const bounds=new Map();
 for(const [id,layout] of art.layouts){
  if(layout.ports.length<3)continue;
  if(layout.center){bounds.set(id,layout.curb.map(([x,y])=>({x,y})));continue;}
  const xs=layout.curb.map(p=>p[0]),ys=layout.curb.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  bounds.set(id,[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}]);
 }
 return bounds;
}
function projectedBounds(signal,project,view,bounds){
 const corners=bounds?.get(signal.id);if(!corners)return null;
 const p=corners.map(q=>project(q,view));
 return p.every(q=>q.depth>0&&Number.isFinite(q.x)&&Number.isFinite(q.y))?p:null;
}
function contains(p,x,y){
 let inside=false;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],u=b.x-a.x,v=b.y-a.y;
  if(Math.abs(u*(y-a.y)-v*(x-a.x))<1e-6&&(x-a.x)*(x-b.x)+(y-a.y)*(y-b.y)<=1e-6)return true;
  if((a.y>y)!==(b.y>y)&&x<a.x+u*(y-a.y)/v)inside=!inside;
 }
 return inside;
}
export function pickSignal(signals,project,view,x,y,radius=24,bounds=null){
 let selected=null,best=Infinity,priority=-1;
 for(const j of signals||[]){
  const p=project(j,view);
  if(!(p.depth>0)||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  const d=(p.x-x)**2+(p.y-y)**2;
  const poly=projectedBounds(j,project,view,bounds);
  const inside=poly&&contains(poly,x,y);
  // Real junction area wins over the small distant-view click tolerance.
  const rank=inside?1:d<=radius*radius?0:-1;
  if(rank>=0&&(rank>priority||rank===priority&&d<best)){selected=j;best=d;priority=rank;}
 }
 return selected;
}

// Projected curb outline with a square fallback, anchored to the same projected center as pickSignal.
// No new rendering loop or world mesh; draw only the hovered/selected junction.
export function signalOutline(signal,project,view,size=36,bounds=null){
 const points=projectedBounds(signal,project,view,bounds);
 if(points){
  if(points.every(p=>p.x<0)||points.every(p=>p.x>view.w)||points.every(p=>p.y<0)||points.every(p=>p.y>view.h))return null;
  return {points};
 }
 const p=project(signal,view);
 if(!(p.depth>0)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>view.w||p.y>view.h)return null;
 return {x:p.x-size/2,y:p.y-size/2,size};
}
