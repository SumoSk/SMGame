/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-78195382ba42ed16 */
// A connector reserves a swept footprint, not a moving point. This file
// runs at network rebuild only. Coordinates use the same units as the kernel.
export const BODY_LENGTH = .56;
export const BODY_WIDTH = .30;
const L=BODY_LENGTH/2, W=BODY_WIDTH/2;
const MARGIN=.01; // per side, beyond the painted body
const R=Math.hypot(L,W);
const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

function box(out,x,y,c,s,h,w){
  const dx=Math.abs(c)*h+Math.abs(s)*w, dy=Math.abs(s)*h+Math.abs(c)*w;
  out.push({x,y,c,s,h,w,dx,dy});
}

// A Bezier stays inside its control hull. Its derivative is a positive
// combination of the three control edges. Bound both the center position
// and the rotation of the rectangular body for the entire parameter span.
function cover(out,a,b,c,d,depth){
  const vx=d[0]-a[0],vy=d[1]-a[1],len=Math.hypot(vx,vy);
  const ux=len>1e-9?vx/len:1,uy=len>1e-9?vy/len:0;
  let sin=0,flat=0;
  const hull=[a,b,c,d];
  for(let i=1;i<4;i++){
    const dx=hull[i][0]-hull[i-1][0],dy=hull[i][1]-hull[i-1][1];
    const mag=Math.hypot(dx,dy);
    if(mag<1e-12||dx*ux+dy*uy<=0){sin=1;break;}
    sin=Math.max(sin,Math.abs(dx*uy-dy*ux)/mag);
    flat=Math.max(flat,Math.abs((hull[i][0]-a[0])*uy-(hull[i][1]-a[1])*ux));
  }
  if(sin>.05||flat>.008){
    if(depth>=8||len<1e-8){
      // Degenerate or cusp: cover every orientation rather than accepting a gap.
      const reach=Math.max(...hull.map(p=>Math.hypot(p[0]-a[0],p[1]-a[1])))+R+MARGIN;
      box(out,a[0],a[1],1,0,reach,reach);return;
    }
    const ab=midpoint(a,b),bc=midpoint(b,c),cd=midpoint(c,d);
    const left=midpoint(ab,bc),right=midpoint(bc,cd),mid=midpoint(left,right);
    cover(out,a,ab,left,mid,depth+1);
    cover(out,mid,right,cd,d,depth+1);
    return;
  }
  box(out,(a[0]+d[0])/2,(a[1]+d[1])/2,ux,uy,
    len/2+L+sin*W+MARGIN,flat+W+sin*L+MARGIN);
}

export function sweptBody(curve){
  const out=[];
  if(curve.kind==='bezier'){
    cover(out,[curve.p0x,curve.p0y],[curve.p1x,curve.p1y],
      [curve.p2x,curve.p2y],[curve.p3x,curve.p3y],0);
  }else if(curve.kind==='straight'){
    box(out,(curve.ax+curve.bx)/2,(curve.ay+curve.by)/2,curve.dx,curve.dy,
        curve.length/2+L+MARGIN,W+MARGIN);
  }else if(curve.kind==='polyline'){
    for(let i=1;i<curve.count;i++){
      const x=curve.xs[i-1],y=curve.ys[i-1],dx=curve.xs[i]-x,dy=curve.ys[i]-y;
      const len=Math.hypot(dx,dy);
      if(len>1e-7)box(out,x+dx/2,y+dy/2,dx/len,dy/len,len/2+L+MARGIN,W+MARGIN);
      else box(out,x,y,1,0,R+MARGIN,R+MARGIN);
    }
  }
  return out;
}

// Check all pairs of spans, including cars at different progress along
// their own paths. A common exit always serializes traffic.
export function sweptConflict(a,b,A,B,clearance=.44){
  if(a.nextLaneId===b.nextLaneId||!A.length||!B.length)return true;
  const sameApproach=a.fromGroupId>=0&&a.fromGroupId===b.fromGroupId;
  if(sameApproach&&a.laneIndex===b.laneIndex)return true;
  // Keep the original cross-approach clearance. Only adjacent movements
  // arriving together from one approach use the tighter body envelope.
  const extra=sameApproach?0:Math.max(0,clearance-BODY_WIDTH-2*MARGIN);
  for(const p of A)for(const q of B){
    const dx=q.x-p.x,dy=q.y-p.y;
    if(Math.abs(dx)>p.dx+q.dx+extra||Math.abs(dy)>p.dy+q.dy+extra)continue;
    const cos=Math.abs(p.c*q.c+p.s*q.s),sin=Math.abs(p.c*q.s-p.s*q.c);
    if(Math.abs(dx*p.c+dy*p.s)>p.h+q.h*cos+q.w*sin+extra)continue;
    if(Math.abs(dy*p.c-dx*p.s)>p.w+q.w*cos+q.h*sin+extra)continue;
    if(Math.abs(dx*q.c+dy*q.s)>q.h+p.h*cos+p.w*sin+extra)continue;
    if(Math.abs(dy*q.c-dx*q.s)>q.w+p.w*cos+p.h*sin+extra)continue;
    return true;
  }
  return false;
}
