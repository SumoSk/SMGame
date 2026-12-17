// Screen-space placement, independent of the simulation and camera.
export function floatPlacement(q,size,v,deck,centered=false){
 const margin=8,available=Math.max(65,v.h-deck-12);
 const half=Math.min(size.width/2,Math.max(0,v.w/2-margin));
 const x=Math.max(half+margin,Math.min(v.w-half-margin,q.x));
 let y=centered?q.y-size.height/2:q.y-size.height-14;
 if(y<Math.min(60,available-margin))y=q.y+14;
 y=Math.max(margin,Math.min(Math.max(margin,available-size.height),y));
 return {x:Math.round(x),y:Math.round(y)};
}
