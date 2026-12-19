// All time comes from the HUD minute. No real-time timers, traffic changes or save state.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export function cityDay(minute){
 const m=((Math.floor(minute)%1440)+1440)%1440;
 const dawn=smooth(305,449,m),sunset=smooth(1015,1155,m);
 const dark=1-dawn+sunset,glow=4*dark*(1-dark);
 const lamps=1-smooth(326,410,m)+smooth(1050,1120,m);
 const late=smooth(1335,1439,m)+1-smooth(270,336,m);
 // Constant within the steady daylight and after-dark periods; reuse the depth/color buffer.
 return [dark,glow,lamps,late];
}

// A small cached irradiance map. The sprites are generated once per renderer,
// projected into lot space only when the geometry changes, and reused all day.
export function lightPainter(size){
 const c=document.createElement('canvas');c.width=c.height=size;
 const g=c.getContext('2d'),stamps=['255,181,92','130,181,255','255,77,180','255,222,154'].map(col=>{
  const s=document.createElement('canvas');s.width=s.height=96;
  const p=s.getContext('2d'),grad=p.createRadialGradient(48,48,0,48,48,48);
  for(const [r,a] of [[0,.92],[.17,.71],[.38,.42],[.70,.112],[1,0]])grad.addColorStop(r,'rgba('+col+','+a+')');
  p.fillStyle=grad;p.fillRect(0,0,96,96);return s;
 });
 return (lights,x,y,d)=>{
  g.globalCompositeOperation='source-over';g.fillStyle='#000';g.fillRect(0,0,size,size);
  g.globalCompositeOperation='lighter';
  const k=size/d;
  for(let i=0;i<lights.length;i+=5){
   const u=(lights[i]-x)*k+size*.5,v=(lights[i+1]-y)*k+size*.5,r=Math.max(.86,lights[i+2]*k);
   if(u<-r||u>size+r||v<-r||v>size+r)continue;
   g.globalAlpha=lights[i+4];g.drawImage(stamps[lights[i+3]],u-r,v-r,r*2,r*2);
  }
  g.globalAlpha=1;return c;
 };
}
