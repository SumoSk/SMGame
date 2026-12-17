// SM1 updateAISignalGlow geometry, projected onto the SM2 ground plane.
// One overlay, no independent animation loop or screen-facing sprite.
export function installedAISites(signals){return (signals||[]).filter(j=>j.smart||j.mode==='smart');}
const circle=(r,n)=>Array.from({length:n},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]);
export const AI_GROUND_GEOMETRY={halo:circle(1.05,32),outer:circle(.77,32),inner:circle(.48,32),spark:circle(.085,12),corners:[[-.91,-.91],[.91,-.91],[-.91,.91],[.91,.91]]};
export function createAIOrbs(){
 let ref=null,sites=[],viewKey='',cached=new Map();
 const hasPath=typeof Path2D==='function';
 function path(ctx,shape,j,project,v,dx=0,dy=0){
  const pts=shape.map(([x,y])=>project({x:j.x+x+dx,y:j.y+y+dy},v));
  if(pts.some(p=>!(p.depth>0)||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return false;
  ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.closePath();return true;
 }
 return {draw(ctx,signals,project,v,dpr,now=performance.now()){
  if(ref!==signals){ref=signals;sites=installedAISites(signals);const valid=new Set(sites.map(j=>j.id+':'+j.x+':'+j.y));for(const key of cached.keys())if(!valid.has(key))cached.delete(key);}if(!sites.length)return;
  const key=[v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw,v.perspective].join('|');if(key!==viewKey){viewKey=key;cached.clear();}
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);const g=AI_GROUND_GEOMETRY,pulse=.78+.18*Math.sin(now*.0024);
  for(const j of sites){const p=project(j,v);const margin=Math.max(32,v.scale*3);if(!(p.depth>0)||p.x< -margin||p.y< -margin||p.x>v.w+margin||p.y>v.h+margin)continue;
   if(hasPath){const id=j.id+':'+j.x+':'+j.y;let c=cached.get(id);if(!c){const halo=new Path2D(),ring=new Path2D(),spark=new Path2D();const h=path(halo,g.halo,j,project,v),r=path(ring,g.outer,j,project,v)&&path(ring,g.inner,j,project,v);let q=false;for(const [dx,dy] of g.corners)q=path(spark,g.spark,j,project,v,dx,dy)||q;c={halo,ring,spark,h,r,q};cached.set(id,c);}if(c.h){ctx.fillStyle='#38bdff';ctx.globalAlpha=.24*pulse;ctx.fill(c.halo);}if(c.r){ctx.fillStyle='#56eaff';ctx.globalAlpha=.83;ctx.fill(c.ring,'evenodd');}if(c.q){ctx.fillStyle='#9ffaff';ctx.globalAlpha=.87;ctx.fill(c.spark);}continue;}
   ctx.beginPath();if(path(ctx,g.halo,j,project,v)){ctx.fillStyle='#38bdff';ctx.globalAlpha=.24*pulse;ctx.fill();}
   ctx.beginPath();if(path(ctx,g.outer,j,project,v)&&path(ctx,g.inner,j,project,v)){ctx.fillStyle='#56eaff';ctx.globalAlpha=.83;ctx.fill('evenodd');}
   ctx.beginPath();let any=false;for(const [dx,dy] of g.corners)any=path(ctx,g.spark,j,project,v,dx,dy)||any;
   if(any){ctx.fillStyle='#9ffaff';ctx.globalAlpha=.87;ctx.fill();}
  }ctx.restore();
 }};
}
