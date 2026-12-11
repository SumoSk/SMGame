// Studio coordinates match the unrotated game plot: local x = u, z = v.
// The building occupies integer cells [0,width] x [0,depth], never half-cell shifted.
export function plotGrid(width,depth){
 if(!Number.isInteger(width)||!Number.isInteger(depth)||width<1||depth<1)throw Error('Invalid plot dimensions');
 const inner=[];
 for(let x=1;x<width;x++)inner.push(x,0,0,x,0,depth);
 for(let z=1;z<depth;z++)inner.push(0,0,z,width,0,z);
 return {inner,border:[0,0,0,width,0,0,width,0,0,width,0,depth,width,0,depth,0,0,depth,0,0,depth,0,0,0],outerCenter:[Math.floor(width/2),Math.floor(depth/2)]};
}
