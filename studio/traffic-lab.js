import {lotPathPose,lotPathLength,lotCarsOverlap} from '../dist/parking-geometry.js?v=20261211-lab1';
export const LAB_VERSION=1;
const copy=v=>JSON.parse(JSON.stringify(v)),finite=Number.isFinite;
const round=v=>Math.round(v*1000)/1000;
export function defaultLayout(t,slots){
 return {version:1,assetKey:t.key,entry:t.frontageEntranceU??.45,exit:t.frontageExitU??(t.dualParking?t.parkingExitB:t.plotWidth-.45),spineIn:t.compactCottage?t.frontageEntranceU:.45,spineOut:t.parkingExitU??t.plotWidth-.45,frontage:t.frontageV??t.plotHeight-.4,width:.64,slots:slots.map(s=>({index:s.index,u:s.u,v:s.v,aisle:s.aisle,row:s.row,zone:s.zone??null}))};
}
export function validateLayout(t,base,l){
 if(!l||l.version!==1||l.assetKey!==t.key||!Array.isArray(l.slots)||l.slots.length!==base.slots.length)throw Error('Layout ไม่ตรงกับอาคาร');
 const bound=(v,min,max)=>finite(v)&&v>=min&&v<=max;
 if(![l.entry,l.exit,l.spineIn,l.spineOut].every(v=>bound(v,.1,t.plotWidth-.1))||!bound(l.frontage,.1,t.plotHeight)||!bound(l.width,.25,2)||Math.abs(l.entry-l.exit)<.4)throw Error('ตำแหน่งประตูหรือถนนไม่ถูกต้อง');
 for(let i=0;i<l.slots.length;i++){const s=l.slots[i],b=base.slots[i];if(!s||s.index!==i||s.row!==b.row||s.zone!==b.zone||!bound(s.u,.1,t.plotWidth-.1)||!bound(s.v,.1,t.plotHeight-.1)||!bound(s.aisle,.1,t.plotHeight-.1)||Math.abs(s.v-s.aisle)<.2)throw Error('ช่องจอด '+(i+1)+' ไม่ถูกต้อง');}
 return l;
}
export function makeRoutes(t,l){
 const tight=t.key==='home_mahanakhon_compact',p=(u,v)=>({x:u+.5,y:v+.5,...(tight?{tightParking:true}:{})});
 return l.slots.map(s=>{
  const end=p(s.u,s.v),start=p(l.entry,t.plotHeight+.65),roadOut=p(t.dualParking?(s.zone==='A'?t.parkingExitA:t.parkingExitB):l.exit,t.plotHeight+.65);
  let incoming;
  if(t.compactCottage)incoming=[start,p(l.entry,Math.min(t.plotHeight-.15,l.frontage+.25)),p(l.spineIn,s.aisle),p(s.u,s.aisle),end];
  else if(t.stackedParking)incoming=[start,p(l.entry,l.frontage),p(l.spineIn,l.frontage),p(l.spineIn,s.aisle),p(s.u,s.aisle),end];
  else incoming=[start,p(l.spineIn,l.frontage),p(l.spineIn,s.aisle),p(s.u,s.aisle),end];
  const exitU=t.dualParking?(s.zone==='A'?t.parkingExitA:t.parkingExitB):l.spineOut;
  const outgoing=[end,p(s.u,s.aisle),p(exitU,s.aisle)];
  if(t.stackedParking&&t.parkingRows>1&&s.zone==='rear')outgoing.push(p(exitU,l.slots.find(x=>x.zone==='front')?.aisle??t.parkingAisle));
  if(tight||t.key==='home_mahanakhon')outgoing.push(p(exitU,l.frontage),p(l.exit,l.frontage),p(l.exit,t.parkingWaitV));
  else outgoing.push(p(exitU,t.parkingWaitV??(t.compactCottage?t.plotHeight-.15:t.plotHeight-.9)));
  outgoing.push(roadOut);
  const theta=t.dualParking?Math.PI/2:s.row%2?Math.PI/2:-Math.PI/2;
  return {in:incoming,out:outgoing,park:{...end,angle:Math.atan2(Math.sin(theta)*.78,Math.cos(theta))},inLength:lotPathLength(incoming),outLength:lotPathLength(outgoing)};
 });
}
export function layoutIssues(t,l,routes){
 const issues=[];const d=Math.min(.15,l.width*.25);
 for(let i=0;i<routes.length;i++){
  const r=routes[i];if(!finite(r.inLength)||!finite(r.outLength)||r.inLength<=0||r.outLength<=0)issues.push('ช่อง '+(i+1)+' ไม่มีเส้นทาง');
  for(let j=0;j<i;j++)if(lotCarsOverlap(r.park,routes[j].park,0))issues.push('ช่องจอด '+(j+1)+' และ '+(i+1)+' มีตัวรถทับกัน');
  for(const route of [r.in,r.out])for(const point of route)if(point.x-.5< -d||point.x-.5>t.plotWidth+d||point.y-.5< -d||point.y-.5>t.plotHeight+.66)issues.push('เส้นทางช่อง '+(i+1)+' ออกนอกขอบเขต');
 }
 return [...new Set(issues)];
}
function interior(t,p){
 const a=Math.atan2(Math.sin(p.angle||0)/.78,Math.cos(p.angle||0)),cs=Math.abs(Math.cos(a)),sn=Math.abs(Math.sin(a)),u=.290*cs+.135*sn,v=.290*sn+.135*cs,x=p.x-.5,y=p.y-.5;
 return x>=u&&x<=t.plotWidth-u&&y>=v&&y<=t.plotHeight-v;
}
export class TrafficLab{
 constructor(t,l,{scenario='stress',rate=30,seed=12345}={}){
  this.t=t;this.layout=copy(l);this.routes=makeRoutes(t,l);this.scenario=scenario;this.rate=rate;this.seed=seed>>>0;this.time=0;this.nextArrival=0;this.nextId=1;this.owners=Array(l.slots.length).fill(null);this.cars=[];this.visited=new Set();this.stats={arrived:0,parked:0,exited:0,queue:0,rejected:0,blockedSteps:0,allowedOverlapSteps:0,maxWait:0,overlapPairs:0};this.queue=0;this.exitQueue=[];
  if(scenario==='full'||scenario==='exit')for(let i=0;i<l.slots.length;i++)this.seedParked(i,scenario==='exit'?0:2+this.random()*12);
 }
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
 seedParked(slot,dwell){const r=this.routes[slot],c={id:this.nextId++,slot,phase:'parked',pose:{...r.park},distance:0,wait:0,until:this.time+dwell};this.owners[slot]=c.id;this.cars.push(c);return c}
 admit(){
  const open=[];for(let i=0;i<this.owners.length;i++)if(this.owners[i]===null)open.push(i);
  if(!open.length)return false;
  const slot=open[Math.floor(this.random()*open.length)],r=this.routes[slot],pose=lotPathPose(r.in,0);
  if(this.cars.some(c=>lotCarsOverlap(pose,c.pose)))return false;
  const c={id:this.nextId++,slot,phase:'in',pose,distance:0,wait:0,until:0};this.owners[slot]=c.id;this.cars.push(c);this.stats.arrived++;return true;
 }
 step(dt=.05){
  this.time+=dt;
  if(this.scenario!=='exit'&&this.rate>0){while(this.nextArrival<=this.time){if(this.queue<500)this.queue++;else this.stats.rejected++;this.nextArrival+=60/this.rate}}
  if(this.queue&&this.admit())this.queue--;
  // The live game keeps a stable starter exit queue ordered by remaining distance.
  const ready=this.cars.filter(c=>c.phase==='out'||c.phase==='parked'&&c.until<=this.time);
  this.exitQueue=this.exitQueue.filter(id=>ready.some(c=>c.id===id));
  this.exitQueue.push(...ready.filter(c=>!this.exitQueue.includes(c.id)).sort((a,b)=>(this.routes[a.slot].outLength-a.distance)-(this.routes[b.slot].outLength-b.distance)||a.id-b.id).map(c=>c.id));
  // Isolated lot harness: departures first, exclusive bay claims, swept 0.04 steps.
  // Road merge reservations, replan and city junction logic are not simulated here.
  const order=[...this.cars].sort((a,b)=>(a.phase==='out'?0:a.phase==='parked'?1:2)-(b.phase==='out'?0:b.phase==='parked'?1:2)||b.distance-a.distance||a.id-b.id);
  for(const c of order){
   const r=this.routes[c.slot];
   if(c.phase==='parked'){if(c.until>this.time)continue;
    if(!this.t.starterTier){const samples=[];for(let at=0;at<=Math.min(r.outLength,1.5);at+=.12)samples.push(lotPathPose(r.out,at));
     const conflict=this.cars.some(o=>o!==c&&o.phase!=='parked'&&o.phase!=='done'&&samples.some(p=>lotCarsOverlap(p,o.pose,.06)));if(conflict){c.wait+=dt;this.stats.maxWait=Math.max(this.stats.maxWait,c.wait);continue;}}
    c.phase='out';c.distance=0;}
   const path=c.phase==='in'?r.in:r.out,total=c.phase==='in'?r.inLength:r.outLength;
   let limit=total;
   if(this.t.starterTier&&c.phase==='out'){
    const rank=this.exitQueue.indexOf(c.id);if(rank>0)limit=Math.max(c.distance,total-1.1*rank);
   }
   const target=Math.min(total,limit,c.distance+1.35*dt);let distance=c.distance,pose=c.pose;
   while(distance<target-1e-8){const next=Math.min(target,distance+.04),candidate=lotPathPose(path,next);let blocked=false;
    for(const other of this.cars){if(other===c||other.phase==='done')continue;if(!lotCarsOverlap(candidate,other.pose))continue;
     if(this.t.starterTier&&((interior(this.t,candidate)&&interior(this.t,other.pose))||(c.phase==='out'&&this.exitQueue[0]===c.id&&other.phase==='out'&&interior(this.t,other.pose)&&lotCarsOverlap(c.pose,other.pose)))){this.stats.allowedOverlapSteps++;continue}
     blocked=true;break;
    }
    if(blocked)break;distance=next;pose=candidate;
   }
   if(distance<=c.distance+1e-8){c.wait+=dt;this.stats.blockedSteps++;this.stats.maxWait=Math.max(this.stats.maxWait,c.wait)}else c.wait=0;
   c.distance=distance;c.pose=pose;
   if(c.phase==='out'&&distance>.85&&this.owners[c.slot]===c.id)this.owners[c.slot]=null;
   if(distance>=total-1e-7){if(c.phase==='in'){c.phase='parked';c.pose={...r.park};c.until=this.time+(this.scenario==='full'?5:1.5)+this.random()*5;c.distance=0;this.visited.add(c.slot);this.stats.parked++;}else{c.phase='done';if(this.owners[c.slot]===c.id)this.owners[c.slot]=null;this.stats.exited++;}}
  }
  this.cars=this.cars.filter(c=>c.phase!=='done');this.stats.queue=this.queue;
 }
 snapshot(){let overlaps=0,allowed=0;for(let i=0;i<this.cars.length;i++)for(let j=0;j<i;j++){const a=this.cars[i].pose,b=this.cars[j].pose;if(lotCarsOverlap(a,b,0)){if(this.t.starterTier&&interior(this.t,a)&&interior(this.t,b))allowed++;else overlaps++;}}return {...this.stats,time:round(this.time),moving:this.cars.filter(c=>c.phase!=='parked').length,occupancy:this.owners.filter(x=>x!==null).length,stalled:this.cars.filter(c=>(c.phase!=='parked'||c.until<=this.time)&&c.wait>=20).length,visited:this.visited.size,overlapPairs:overlaps,allowedPairs:allowed}}
}
