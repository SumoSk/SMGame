// Shared parking geometry extracted unchanged from SM CITY's live engine.
const parkingPathGeometries=new WeakMap();
function parkingPathGeometry(points){
 let shape=parkingPathGeometries.get(points);
 if(shape&&shape.coordinates.length===points.length*2){
  let same=true;for(let i=0;i<points.length;i++)if(shape.coordinates[i*2]!==points[i].x||shape.coordinates[i*2+1]!==points[i].y||shape.tightParking[i]!==!!points[i].tightParking){same=false;break;}
  if(same)return shape;
 }
 shape={coordinates:[],tightParking:[],lengths:[],bends:[]};
 for(let i=0;i<points.length;i++){
  const b=points[i];shape.coordinates.push(b.x,b.y);shape.tightParking.push(!!b.tightParking);
  if(i)shape.lengths[i-1]=Math.hypot(b.x-points[i-1].x,b.y-points[i-1].y);
  if(!i||i===points.length-1)continue;
  const a=points[i-1],c=points[i+1],x=b.x-a.x,y=b.y-a.y,p=c.x-b.x,q=c.y-b.y,la=Math.hypot(x,y),lb=Math.hypot(p,q);
  // 80 bays in 8x6 have only .32 lateral pitch. A wide .14-unit
  // turning arc physically catches the neighbouring parked car when it
  // emerges from its stall. Tighten ONLY Mahanakhon's bay/court turns.
  // All other buildings retain the original rounded parking geometry.
  const turnRadius=b.tightParking||a.tightParking||c.tightParking?.035:.14;
  shape.bends[i]=la<.12||lb<.12||Math.abs(x*q-y*p)<.08*la*lb?null:{r:Math.min(turnRadius,la*.25,lb*.25),ux:x/la,uy:y/la,vx:p/lb,vy:q/lb};
 }
 parkingPathGeometries.set(points,shape);return shape;
}
function lotPathPose(points,distance){
 let d=Math.max(0,distance);
 const shape=parkingPathGeometry(points);
 const curve=(a,b,c,t)=>{
  const u=1-t,x=u*u*a.x+2*u*t*b.x+t*t*c.x,y=u*u*a.y+2*u*t*b.y+t*t*c.y;
  const dx=u*(b.x-a.x)+t*(c.x-b.x),dy=u*(b.y-a.y)+t*(c.y-b.y);
  return{x,y,angle:Math.atan2(dy*.78,dx)};
 };
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],len=shape.lengths[i-1];
  const prev=shape.bends[i-1];
  const next=shape.bends[i];
  if(prev&&d<=prev.r){
   const r=prev.r,p={x:a.x-prev.ux*r,y:a.y-prev.uy*r},q={x:a.x+prev.vx*r,y:a.y+prev.vy*r};
   return curve(p,a,q,Math.max(0,Math.min(1,(d+r)/(2*r))));
  }
  if(d<=len||i===points.length-1){
   if(next&&d>=len-next.r){
    const r=next.r,p={x:b.x-next.ux*r,y:b.y-next.uy*r},q={x:b.x+next.vx*r,y:b.y+next.vy*r};
    return curve(p,b,q,Math.max(0,Math.min(1,(d-(len-r))/(2*r))));
   }
   const t=len?Math.max(0,Math.min(1,d/len)):1;
   return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,angle:Math.atan2((b.y-a.y)*.78,b.x-a.x)};
  }
  d-=len;
 }
 return{...points[0],angle:0};
}
function lotPathLength(points){let n=0;for(let i=1;i<points.length;i++)n+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);return n;}
// Each car occupies its physical space; unrelated aisles remain free.
const lotBodyAngleCache=new Map();
function lotBodyAxes(angle){
 const cacheable=typeof angle==='number'&&Number.isFinite(angle);
 const key=Object.is(angle,-0)?'-0':angle;
 if(cacheable){const saved=lotBodyAngleCache.get(key);if(saved)return saved;}
 const heading=Math.atan2(Math.sin(angle)/.78,Math.cos(angle)),axes={c:Math.cos(heading),s:Math.sin(heading)};
 if(cacheable){if(lotBodyAngleCache.size>=4096)lotBodyAngleCache.clear();lotBodyAngleCache.set(key,axes);}
 return axes;
}
function lotBodyIntersects(dx,dy,hl,hw,aa,ba){
 const ac=aa.c,as=aa.s,bc=ba.c,bs=ba.s;
 // Keep the original four axes, arithmetic and rejection order without
 // allocating an axes array for every pair. Angle values, never live poses
 // or lot membership, are memoized; mutation cannot leave a stale body.
 let x=ac,y=as,ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac),rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=-as;y=ac;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=bc;y=bs;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=-bs;y=bc;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 return true;
}
function lotCarsOverlap(a,b,margin=.035){
 const dx=b.x-a.x,dy=b.y-a.y,hl=.285+margin,hw=.13+margin;
 // Keep this broad-phase wrapper small for distant-pair callers.
 if(dx*dx+dy*dy>4*(hl*hl+hw*hw))return false;
 return lotBodyIntersects(dx,dy,hl,hw,lotBodyAxes(a.angle),lotBodyAxes(b.angle));
}

export {parkingPathGeometry,lotPathPose,lotPathLength,lotCarsOverlap,lotBodyAxes};
