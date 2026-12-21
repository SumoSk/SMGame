import {CATALOG} from '../core/catalog.js?v=r44.1';
import {evalCurve} from '../core/math-curves.js?v=gw4ghost';

export const rates={factory:240,mall:120,restaurant:100,pub:140};
const leisure={mall:[5,12],park:[5,10],restaurant:[5,15],pub:[3,6]};
const clamp=n=>Math.min(100,Math.max(0,n));
export function trafficScore(minutes){
 if(!Number.isFinite(minutes))return 0;
 return [10,7,4,2,0,-5,-10,-15,-25][[60,90,120,150,180,240,300,360,Infinity].findIndex(x=>minutes<=x)];
}
export function wellbeing(c,h={}){
 const a=c.day,trait=c.profile.trait;
 const points={traffic:a.failedRoute?-25:trafficScore(a.rides?a.minutes/a.rides:null),
  power:h.powerHours?-30*Math.min(1,h.powerHours/12):3,
  water:h.waterHours?-25*Math.min(1,h.waterHours/12):3,
  waste:h.peak>=1?-25*Math.min(1,h.peak/2):4,
  work:trait===3?0:c.workId?5:-20};
 for(const [kind,[good,bad]] of Object.entries(leisure)){
  const need=a.needs?.[kind];
  points[kind]=!need?0:need.missed?-bad*need.missed/need.total:good;
 }
 const priority=['work','pub','park','mall'][trait];
 points[priority]*=1.2;
 const target=clamp(60+Object.values(points).reduce((s,n)=>s+n,0));
 c.happiness=(c.happiness??60)*.7+target*.3;
 return points;
}
export function civicSystem(d,buildings,parking,legacy){
 const state=d.civic??={score:60,grace:legacy?7:0,sites:{},fleet:[],last:d.now};
 let cache=null,routes=new Map(),next=0,lastPop=-1,coverage=new Map();
 const info=b=>CATALOG[b.key];
 function route(a,b){
  const k=a+':'+b;
  if(!routes.has(k))routes.set(k,parking.roadPath?.(a,b)||null);
  return routes.get(k);
 }
 function reset(){
  routes.clear();coverage.clear();next=0;
  for(const id of Object.keys(state.sites))if(!buildings.has(+id))delete state.sites[id];
  state.fleet=state.fleet.filter(t=>buildings.has(t.base)&&buildings.has(t.from)&&buildings.has(t.to));
 }
 // Sample the existing lane path between service updates. Rendering must
 // never advance the pickup clock or change the load stored in a save.
 const truckSpeed=1.5,truckIds=new WeakMap();
 let nextTruckId=1;
 function truckPoses(){
  const poses=[],offset=Math.max(0,d.now-state.last)*truckSpeed;
  for(const t of state.fleet){
   if(t.from===t.to)continue;
   const r=route(t.from,t.to);
   if(!r)continue;
   if(!truckIds.has(t))truckIds.set(t,nextTruckId++);
   let s=r.from+Math.min(r.length,t.s+offset);
   for(const lane of r.lanes){
    if(s<=lane.length){
     const p=evalCurve(lane.curve,s,{});
     poses.push({id:truckIds.get(t),x:p.x,y:p.y,angle:Math.atan2(p.dy,p.dx)});
     break;
    }
    s-=lane.length;
   }
  }
  return poses;
 }
 function collect(depots,targets,dt){
  const fleet=state.fleet,claimed=new Set(fleet.map(t=>t.to));
  for(const depot of depots){
   const id=depot.id;
   for(let i=fleet.filter(t=>t.base===id).length;i<info(depot).trucks;i++)fleet.push({base:id,from:id,to:id,load:0,s:0});
  }
  const waiting=targets.filter(b=>{const h=state.sites[b.id];return h.eligible&&h.trash>=.45;});

  for(const t of fleet){
   if(t.from!==t.to){
    const r=route(t.from,t.to);
    if(!r){t.from=t.to=t.base;t.s=t.load=0;continue;}
    t.s+=dt*truckSpeed;
    if(t.s<r.length)continue;
    t.from=t.to;t.s=0;
    if(t.to===t.base)t.load=0;
    else{const h=state.sites[t.to];t.load+=h.trash;h.trash*=h.uncollected||0;}
   }
   const a=buildings.get(t.from);
   let best=null,cost=Infinity;
   if(t.load<4)for(const b of waiting){
    const h=state.sites[b.id];
    if(claimed.has(b.id)||a.id===b.id)continue;
    const n=Math.hypot(a.x-b.x,a.y-b.y)/(h.trash*h.trash);
    if(n<cost&&route(a.id,b.id)&&route(b.id,t.base)){cost=n;best=b;}
   }
   t.to=best?.id??t.base;claimed.add(t.to);
  }
 }
 function update(pop,force=false){
  if(!force&&cache&&lastPop===pop&&d.now<next)return cache;
  lastPop=pop;
  next=d.now+2;
  const dt=Math.max(0,d.now-state.last);state.last=d.now;
  const basic=state.grace?Math.max(pop,50):50;
  const demand={},sites=state.sites,plants=[],depots=[],targets=[],flags=[];
  for(const k of ['power','water','waste'])demand[k]={capacity:basic,waiting:pop};
  for(const b of buildings.values()){
   const t=info(b);
   if(t.utility){
    demand[t.kind].capacity+=t.supply;
    if(t.radius)plants.push(b);
    if(t.trucks)depots.push(b);
   }else if(t.kind==='home'?b.occupants:true)targets.push(b);
  }
  const water=plants.map(b=>info(b).supply);
  let free=basic,unserved=0,ordinal=0;
  // Rotate the interrupted block every two hours. Count residents, not lots.
  const offset=Math.floor(d.now/120)*Math.max(1,Math.floor(pop/12));
  for(const b of targets)if(!coverage.has(b.id)){
   const near=plants.map((p,i)=>({i,dist:Math.hypot(p.x-b.x,p.y-b.y)}))
    .filter(q=>q.dist<=info(plants[q.i]).radius).sort((a,b)=>a.dist-b.dist);
   coverage.set(b.id,near);
  }
  // Serve homes with the fewest local choices first. Reserve the universal
  // allowance for uncovered homes and use the closest available plant elsewhere.
  targets.sort((a,b)=>(info(a).kind!=='home')-(info(b).kind!=='home')||coverage.get(a.id).length-coverage.get(b.id).length||a.id-b.id);
  for(const b of targets){
   const home=info(b).kind==='home',n=home?b.occupants:0;
   const h=sites[b.id]??={trash:0};
   const start=(offset+(home?ordinal:b.id))%Math.max(1,pop);
   const shortage=Math.max(0,pop-demand.power.capacity);
   const end=start+Math.max(n,1);
   const lost=Math.max(0,Math.min(pop,end)-Math.max(start,demand.power.capacity))+Math.max(0,end-pop-demand.power.capacity);
   const power=h.power=shortage>0&&lost>0;
   const inRange=coverage.get(b.id);
   let need=n;
   for(const {i} of inRange){const give=Math.min(need,water[i]);water[i]-=give;need-=give;}
   const grant=Math.min(free,need);free-=grant;need-=grant;unserved+=need;
   const dry=home?need>0:pop>basic&&!inRange.length;
   h.dry=dry;
   h.powerHours=(h.powerHours||0)+(power?dt/60*lost/Math.max(n,1):0);
   h.waterHours=(h.waterHours||0)+(dry?dt/60*(n?need/n:1):0);
   const covered=home?Math.max(0,Math.min(n,basic-ordinal))/n:Math.min(1,basic/Math.max(1,pop));
   h.eligible=!home||ordinal<demand.waste.capacity;
   h.uncollected=home?Math.max(0,Math.min(n,ordinal+n-demand.waste.capacity))/n:0;
   h.trash=covered===1?0:Math.min(3,h.trash+dt/1440*(1-covered)*Math.max(1,n/10));
   ordinal+=n;
  }
  collect(depots,targets,dt);
  for(const b of targets){
   const h=sites[b.id],power=h.power;
   h.peak=Math.max(h.peak||0,h.trash);
   if(power||h.dry||h.trash>=1)flags.push({angle:b.angle,w:info(b).plotWidth,h:info(b).plotHeight,id:b.id,x:b.x,y:b.y,power,water:h.dry,waste:h.trash>=1});
  }
  for(const q of Object.values(demand)){q.free=q.capacity;q.deficit=Math.max(0,pop-q.capacity);}
  demand.water.deficit=unserved;
  return cache={demand,flags};
 }
 function close(pop,skip,random){
  if(!skip)update(pop,true);
  const reasons={},homes={},candidates=[];
  let sum=0;
  for(const c of d.people.values())if(!c.tourist){
   if(!skip){
    const points=wellbeing(c,state.sites[c.homeId]);
    for(const [k,n] of Object.entries(points))reasons[k]=(reasons[k]||0)+n/pop;
   }
   const h=homes[c.homeId]??={n:0,sum:0};h.n++;h.sum+=c.happiness??60;
   sum+=c.happiness??60;
   if(!skip&&!c.retiring&&c.happiness<45&&random(c.id,d.current.day,83)<(45-c.happiness)/45)candidates.push(c);
  }
  state.previous=state.score;state.score=pop?sum/pop:60;
  state.homes=Object.fromEntries(Object.entries(homes).map(([k,h])=>[k,Math.round(h.sum/h.n)]));
  state.reasons=Object.entries(reasons).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  if(state.score<45&&!state.grace)for(const c of candidates.sort((a,b)=>a.happiness-b.happiness).slice(0,Math.ceil(pop*.05)))c.retiring=true;
  if(state.grace)state.grace--;
  for(const h of Object.values(state.sites)){h.peak=h.trash;h.powerHours=h.waterHours=0;}
  state.last=d.now;next=0;
 }
 return {update,reset,close,state,truckPoses};
}
