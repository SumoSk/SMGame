// Pure projected-world tile coordinates and vehicle overlay bounds.
export function visibleTiles(width,height,ox,oy,size=512){
 const left=-Math.round(ox),top=-Math.round(oy),out=[];
 for(let y=Math.floor(top/size);y<=Math.floor((top+height-1)/size);y++)
  for(let x=Math.floor(left/size);x<=Math.floor((left+width-1)/size);x++)
   out.push({x,y,dx:x*size-left,dy:y*size-top});
 return out;
}
export function overlayBounds(cars,rect,ox,oy,scale,tilt,yaw){
 if(!cars.length)return null;
 const c=Math.cos(yaw),s=Math.sin(yaw),m=Math.max(4,scale*2);
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 for(const p of cars){const x=ox+(c*p.x-s*p.y)*scale,y=oy+(s*p.x+c*p.y)*scale*tilt;
  l=Math.min(l,x-m);r=Math.max(r,x+m);t=Math.min(t,y-m);b=Math.max(b,y+m);}
 // Quantize to avoid frequent texture reallocations on small motion.
 const q=64,x=Math.max(rect.x,Math.floor(l/q)*q),y=Math.max(rect.y,Math.floor(t/q)*q),
  right=Math.min(rect.x+rect.w,Math.ceil(r/q)*q),bottom=Math.min(rect.y+rect.h,Math.ceil(b/q)*q);
 return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null;
}
