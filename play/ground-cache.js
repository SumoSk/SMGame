// Static ground coverage in CSS pixels and North-up world-space cache bounds.
export function paddedGroundRect(rect,w,h,dpr){
  let pad=Math.max(0,Math.floor(Math.min(240,Math.min(w,h)*.4,(4096/dpr-rect.w)/2,(4096/dpr-rect.h)/2)));
  while(pad>0&&Math.round((rect.w+2*pad)*dpr)*Math.round((rect.h+2*pad)*dpr)>8000000)pad=Math.floor(pad/2);
  return {x:rect.x-pad,y:rect.y-pad,w:rect.w+2*pad,h:rect.h+2*pad};
}
export function shiftedGroundRect(cache,ox,oy){const r=cache.rect;return {x:r.x+ox-cache.ox,y:r.y+oy-cache.oy,w:r.w,h:r.h}}
export function coversGroundRect(a,b){return a.x<=b.x&&a.y<=b.y&&a.x+a.w>=b.x+b.w&&a.y+a.h>=b.y+b.h}

export function worldViewportRect(corners,pad=1){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of corners){
    if(p.x<minX)minX=p.x;if(p.x>maxX)maxX=p.x;
    if(p.y<minY)minY=p.y;if(p.y>maxY)maxY=p.y;
  }
  return {x:minX-pad,y:minY-pad,w:(maxX-minX)+pad*2,h:(maxY-minY)+pad*2};
}

// A rotation-safe square based on actual world corners, not rotated AABB diagonal.
// Keep the base texture within a 6M pixel budget before mipmaps.
export function paddedWorldCache(needed,center,scale,dpr,maxTex=4096,maxPixels=6000000,interactive=false,corners=null){
  const pad=Math.max(.5,8/scale);
  const rx=Math.max(center.x-needed.x,needed.x+needed.w-center.x);
  const ry=Math.max(center.y-needed.y,needed.y+needed.h-center.y);
  const r0=corners?.length?Math.max(...corners.map(p=>Math.hypot(p.x-center.x,p.y-center.y)))+pad:Math.hypot(rx,ry);
  const radius=Math.max(rx,ry,r0)+Math.max(24/scale,r0*.08);
  const extent=2*radius,css=extent*scale;
  const limit=Math.max(1,Math.floor(Math.min(maxTex,Math.sqrt(maxPixels))));
  const sw=Math.max(1,Math.min(limit,Math.ceil(css*dpr)));
  const cacheDpr=sw/css;
  return {rect:{x:center.x-radius,y:center.y-radius,w:extent,h:extent},sw,sh:sw,dpr:cacheDpr,scale};
}
// Detect actual zoom, not finger count. Ignore tiny pinch noise until it accumulates.
export function updateZoomState(previous,scale,now){
  if(!previous||!Number.isFinite(previous.scale))return {scale,changedAt:-Infinity};
  if(Math.abs(Math.log(scale/previous.scale))>=.005)return {scale,changedAt:now};
  return previous;
}

// High-detail pan/idle cache; preserve the rotation-safe cache for active orbit.
export function sharpGroundCache(needed,w,h,dpr,maxTex=4096,maxPixels=6000000){
  // Give the visible projected plane priority over unused rotation coverage.
  // Mild supersampling only when the static texture budget permits it.
  const target=dpr*1.25;
  const density=Math.min(target,(maxTex-.5)/needed.w,(maxTex-.5)/needed.h,
    Math.sqrt(maxPixels/((needed.w+1)*(needed.h+1))));
  let pad=Math.max(0,Math.floor(Math.min(240,Math.min(w,h)*.4,
    (maxTex/density-needed.w)/2,(maxTex/density-needed.h)/2)));
  while(pad>0&&(Math.round((needed.w+2*pad)*density)*Math.round((needed.h+2*pad)*density)>maxPixels||
    Math.round((needed.w+2*pad)*density)>maxTex||Math.round((needed.h+2*pad)*density)>maxTex))pad=Math.floor(pad/2);
  const rect={x:needed.x-pad,y:needed.y-pad,w:needed.w+2*pad,h:needed.h+2*pad};
  return {rect,dpr:density,sw:Math.max(1,Math.round(rect.w*density)),sh:Math.max(1,Math.round(rect.h*density))};
}
export function updateProjectionMotion(previous,yaw,tilt,scale,now){
  if(!previous)return {yaw,tilt,scale,changedAt:-Infinity};
  const turning=Math.abs(Math.atan2(Math.sin(yaw-previous.yaw),Math.cos(yaw-previous.yaw)))>1e-7;
  const changing=turning||Math.abs(tilt-previous.tilt)>1e-7||Math.abs(Math.log(scale/previous.scale))>1e-7;
  return changing?{yaw,tilt,scale,changedAt:now}:previous;
}
