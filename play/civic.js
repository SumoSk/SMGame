import {CATALOG} from '../core/catalog.js?v=r44.19';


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
 let cache=null,next=0,lastPop=-1,coverage=new Map();
 const info=b=>CATALOG[b.key];
 // Discard in-flight collection jobs from older saves, preserving site history.
 state.fleet=[];
 function reset(){
  coverage.clear();next=0;
  for(const id of Object.keys(state.sites))if(!buildings.has(+id))delete state.sites[id];
 }
 function update(pop,force=false){
  if(!force&&cache&&lastPop===pop&&d.now<next)return cache;
  lastPop=pop;
  next=d.now+2;
  const dt=Math.max(0,d.now-state.last);state.last=d.now;
  const demand={},sites=state.sites,plants=[],targets=[],flags=[];
  const services=['power','water','waste'];
  for(const k of services)demand[k]={capacity:0,waiting:0};
  for(const b of buildings.values()){
   const t=info(b);
   if(t.utility){
    demand[t.kind].capacity+=t.supply;
    if(t.radius)plants.push(b);

   }else{
    targets.push(b);
    for(const k of services)demand[k].waiting+=t.usage[k];
   }
  }
  // Preserve the original starter allowance and existing save grace.
  const basic=state.grace?Math.max(50,...services.map(k=>demand[k].waiting)):50;
  for(const k of services)demand[k].capacity+=basic;
  const water=plants.map(b=>info(b).supply);
  let free=basic,unserved=0,ordinal=0,wasteOrdinal=0;
  const load=demand.power.waiting,capacity=demand.power.capacity;
  const offset=Math.floor(d.now/120)*Math.max(1,Math.floor(load/12));
  for(const b of targets)if(!coverage.has(b.id)){
   const near=plants.map((p,i)=>({i,dist:Math.hypot(p.x-b.x,p.y-b.y)}))
    .filter(q=>q.dist<=info(plants[q.i]).radius).sort((a,b)=>a.dist-b.dist);
   coverage.set(b.id,near);
  }
  // Serve homes with the fewest local choices first. Reserve the universal
  // allowance for uncovered homes and use the closest available plant elsewhere.
  targets.sort((a,b)=>coverage.get(a.id).length-coverage.get(b.id).length||a.id-b.id);
  for(const b of targets){
   const u=info(b).usage,h=sites[b.id]??={trash:0};
   const start=(offset+ordinal)%load,end=start+u.power;
   const lost=Math.max(0,Math.min(load,end)-Math.max(start,capacity))+Math.max(0,end-load-capacity);
   h.power=lost>0;
   ordinal+=u.power;
   let need=u.water;
   for(const {i} of coverage.get(b.id)){
    const give=Math.min(need,water[i]);water[i]-=give;need-=give;
    if(!need)break;
   }
   const grant=Math.min(free,need);free-=grant;need-=grant;unserved+=need;
   h.dry=need>0;
   h.powerHours=(h.powerHours||0)+dt/60*lost/u.power;
   h.waterHours=(h.waterHours||0)+dt/60*need/u.water;
   // Only waste beyond the city's processing capacity accumulates.
   const overflow=Math.min(u.waste,Math.max(0,wasteOrdinal+u.waste-demand.waste.capacity));
   h.trash=overflow?Math.min(3,h.trash+dt/1440*overflow/10):0;
   wasteOrdinal+=u.waste;
  }

  for(const b of targets){
   const h=sites[b.id],power=h.power;
   h.peak=Math.max(h.peak||0,h.trash);
   if(power||h.dry||h.trash>=1)flags.push({angle:b.angle,w:info(b).plotWidth,h:info(b).plotHeight,id:b.id,x:b.x,y:b.y,power,water:h.dry,waste:h.trash>=1});
  }
  for(const q of Object.values(demand)){q.free=q.capacity;q.deficit=Math.max(0,q.waiting-q.capacity);}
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
 return {update,reset,close,state};
}
