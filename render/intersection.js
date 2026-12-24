import {STOP_BAR_END} from '../core/road-network.js?v=r44.26';
import {junctionArt as geometry} from './road-art.js?v=r44.26';
import {evalCurve} from '../core/math-curves.js?v=r44.19';
import {roundaboutEdges} from '../core/roundabout.js?v=r44.22';

// Build the surface clockwise from real road mouths. Pair only neighbouring
// curbs, keeping the back of a T straight and the full width of each entry.
function outline(ports,extra,fallback){
 const side=(p,s)=>[p.x-s*p.dy*(p.r+extra),p.y+s*p.dx*(p.r+extra)];
 const points=[];
 for(let i=0;i<ports.length;i++){
  const a=ports[i],b=ports[(i+1)%ports.length],p=side(a,1),q=side(b,-1);
  points.push(side(a,-1),p);
  const cross=a.dx*b.dy-a.dy*b.dx;
  if(cross<.035)continue;
  const x=p[0]-q[0],y=p[1]-q[1];
  const u=(x*b.dy-y*b.dx)/cross,v=(x*a.dy-y*a.dx)/cross;
  if(u<-.001||v<-.001)return fallback;
  if(u>a.extent+.05||v>b.extent+.05)continue;
  const r=Math.min(.34-extra*.75,u,v);
  if(r<.005)continue;
  const X=p[0]-u*a.dx,Y=p[1]-u*a.dy;
  for(let k=0;k<=6;k++){
   const t=k/6,s=r*(1-t)**2,h=r*t*t;
   points.push([X+s*a.dx+h*b.dx,Y+s*a.dy+h*b.dy]);
  }
 }
 return points;
}
function sample(p,d,lateral){
 const s=p.extent+d,q=evalCurve(p.curve,p.start?s:p.curve.length-s,{}),sign=p.start?1:-1;
 const dx=q.dx*sign,dy=q.dy*sign;
 return {x:q.x-dy*lateral,y:q.y+dx*lateral,dx,dy};
}
function band(p,lo,hi,left,right){
 return [[lo,left],[lo,right],[hi,right],[hi,left]].map(([s,u])=>{
  const q=sample(p,s,u);return [q.x,q.y];
 });
}
export function junctionArt(map,curves){
 const art=geometry(map,curves),nodes=new Map(map.nodes.map(n=>[n.id,n]));
 const rings=roundaboutEdges(map.edges,nodes),free=new Map();
 for(const l of art.layouts.values()){
  for(const p of l.ports){
   let f=free.get(p.curve);
   if(!f)free.set(p.curve,f={space:p.curve.length,count:0});
   f.space-=p.extent;
   if(l.ports.length>=3&&!rings.has(p.edge.id))f.count++;
  }
 }
 for(const [id,l] of art.layouts){
  if(l.ports.length<3)continue;
  const ordered=l.ports.slice().sort((p,q)=>Math.atan2(p.dy,p.dx)-Math.atan2(q.dy,q.dx));
  // An opposite width change needs the full taper reserved for turning lanes.
  const taper=ordered.some(a=>ordered.some(b=>a.dx*b.dx+a.dy*b.dy<-.999&&Math.abs(a.r-b.r)>.001));
  if(map.roadStyle==='smcity'&&!taper){
   l.asphalt=outline(ordered,0,l.asphalt);
   l.curb=outline(ordered,.14,l.curb);
  }
  l.rotary=l.ports.some(p=>rings.has(p.edge.id));
  l.controlled=!l.rotary&&l.ports.filter(p=>p.incoming).length>=2&&l.ports.some(p=>!p.incoming||p.edge.roadType!=='oneway');
  const n=nodes.get(id);
  for(const p of l.ports){
   const f=free.get(p.curve),room=(f.space-.06)/Math.max(1,f.count);
   p.paint=0;p.bands=[];
   if(rings.has(p.edge.id)||room<.29)continue;
   // Split short links symmetrically before painting either end.
   const k=Math.min(1,room/.54),w=2*p.r-.16,count=Math.max(3,Math.round(w/.215)),step=w/count;
   for(let i=0;i<count;i++){
    const c=step*(i+.5-count/2);
    p.bands.push(band(p,.035*k,.365*k,c-step*.26,c+step*.26));
   }
   if(p.incoming&&l.controlled)p.bands.push(band(p,.444*k,STOP_BAR_END*k,p.edge.roadType==='oneway'?-.5*w:.07,.5*w));
   p.paint=.54*k;
  }
  // The shared road node is the intersection of the centre lines. Limit
  // the ground light by the shortest distance to the actual pavement edge.
  let radius=1.4;
  l.asphalt.forEach(([x,y],i)=>{
   const [a,b]=l.asphalt[(i+1)%l.asphalt.length],u=a-x,v=b-y;
   const t=Math.max(0,Math.min(1,((n.x-x)*u+(n.y-y)*v)/(u*u+v*v||1)));
   radius=Math.min(radius,Math.hypot(x+t*u-n.x,y+t*v-n.y));
  });
  l.center={x:n.x,y:n.y,scale:Math.min(1,radius/1.46)};
 }
 return art;
}
export function signalSites(map,curves,art=junctionArt(map,curves)){
 const sites=new Map();
 for(const [id,l] of art.layouts){
  if(!l.controlled)continue;
  const poles=l.ports.filter(p=>p.incoming).map(p=>({
   ...sample(p,p.paint*.75,p.r+.07),edge:p.edge.id,center:l.center,axisX:p.dx,axisY:p.dy
  }));
  sites.set(id,poles);
 }
 return sites;
}
