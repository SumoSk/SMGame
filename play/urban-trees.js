// Five grove cells across each 25-unit land plot. Each cell has its own
// random stream, so adding a plot or clipping the view never reseeds another.
export function visitGroveSites(opened,cx,cy,radius,low,random,visit){
 const density=(low ? .45 : 1)*Math.min(1,(78/radius)**2);
 const left=Math.floor((cx-radius-3)/5),right=Math.floor((cx+radius+3)/5);
 const top=Math.floor((cy-radius-3)/5),bottom=Math.floor((cy+radius+3)/5);
 for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
  const seed=Math.imul(i,374761393)^Math.imul(j,668265263)^0x3cd517a1;
  const r=random(seed);
  if(r()>density)continue;
  const X=5*(i+r()),Y=5*(j+r()),angle=r()*Math.PI*2;
  const count=2+Math.floor(r()*6);
  for(let k=0;k<count;k++){
   const a=angle+k*2.4+r()*.55,d=k?1.05+r()*1.9:0;
   const x=X+Math.cos(a)*d,y=Y+Math.sin(a)*d;
   const size=.64+r()*.72;
   if(y<21||Math.abs(x-cx)>radius||Math.abs(y-cy)>radius)continue;
   if(y<55&&Math.abs(x-195)<4.25)continue;
   // Test the actual trunk, as a grove can straddle a locked boundary.
   if(!opened.has(Math.floor(x/25)+':'+Math.floor(y/25)))continue;
   visit(x,y,size,random(seed^Math.imul(k+1,1597334677)));
  }
 }
}
