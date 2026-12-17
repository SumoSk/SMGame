import {PHASE,CAR_LENGTH,CAR_MIN_GAP,sampleVehicleWorldPose,hasJunctionConflict,isGhostPassPair} from '../core/traffic-kernel.js?v=gw4ghost';
import {findLeaderOccBucketed,getLaneTailOccBucketed} from '../core/perf-index.js?v=wave1';
import {BODY_WIDTH} from '../core/junction-sweep.js';
// Count conflicts per occupied connector, exactly as in the raw metric.
// A mixed set of conflicts is never classified as an allowed crossing.
function onlyPermitted(net,soa,lane) {
 const slot=lane.passSlot>=0?lane.passSlot:lane.yieldSlot;
 if(!(slot>=0))return false;
 const j=net.junctions[lane.junctionIdx];
 let found=false;
 for(let w=0;w<j.activeBits.length;w++){
  let mask=j.activeBits[w]&lane.conflictBits[w];
  while(mask){
   const bit=31-Math.clz32(mask & -mask);
   mask&=mask-1;
   const other=net.lanes[j.connectors[32*w+bit]];
   const peer=other.passSlot>=0?other.passSlot:other.yieldSlot;
   if(!(peer>=0) || !isGhostPassPair(soa,net,slot,peer))return false;
   found=true;
  }
 }
 return found;
}
export function makeAudit(){
 let previous=new Map(),lastTime=0,lastVersion=-1;
 return function audit(rt,time,geometry=true){
  const {soa,pool}=rt,net=rt.getNet(),seen=new Set(),poses=new Map(),cells=new Map();
  let links=0,gap=0,conflicts=0,invalid=0,overlaps=0,jumps=0,stalled=0,waiting=0,driving=0,pending=0;
  let ghostPassConflicts=0,ghostPassOverlaps=0,stoppedOverlaps=0;
  const examples=[];const note=(type,a,b)=>{if(examples.length<12)examples.push({type,a,b});};
  const cell=1,halfL=CAR_LENGTH/2,halfW=BODY_WIDTH/2;
  function intersects(a,b){
   const dx=b.x-a.x,dy=b.y-a.y;
   if(Math.abs(dx)>CAR_LENGTH+BODY_WIDTH || Math.abs(dy)>CAR_LENGTH+BODY_WIDTH)return false;
   for(let k=0;k<4;k++){
    const axis=k<2?a:b;
    const x=k&1?-axis.s:axis.c,y=k&1?axis.c:axis.s;
    const ra=halfL*Math.abs(x*a.c+y*a.s)+halfW*Math.abs(-x*a.s+y*a.c);
    const rb=halfL*Math.abs(x*b.c+y*b.s)+halfW*Math.abs(-x*b.s+y*b.c);
    if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
   }return true;
  }
  for(const lane of net.lanes){
   let cur=getLaneTailOccBucketed(net.bucketTable,lane.id),prev=-1,n=0;
   while(cur>=0){
    if(cur>=pool.capacity||seen.has(cur)){links++;note('link cycle/duplicate',lane.id,cur);break;}
    seen.add(cur);n++;
    const slot=pool.occVehicle[cur],s=pool.occS[cur];
    if(pool.occLane[cur]!==lane.id||!pool.occAlive[cur]||slot<0||!soa.active[slot]||!Number.isFinite(s)||s<-.01||s>lane.length+.01){links++;note('invalid occupancy',lane.id,cur);}
    if(prev>=0&&pool.occVehicle[prev]!==slot&&s-pool.occS[prev]<CAR_LENGTH+CAR_MIN_GAP-.015){gap++;note('lane gap',pool.occVehicle[prev],slot);}
    prev=cur;cur=findLeaderOccBucketed(pool,net.bucketTable,cur);
   }
   if(n!==lane.occCount||n!==net.bucketTable.laneOccCounts[lane.id])links++;
   if(lane.junctionIdx>=0&&lane.occCount>0&&hasJunctionConflict(net,lane)){conflicts++;
    if(onlyPermitted(net,soa,lane))ghostPassConflicts++;
    else note('occupied conflicting connectors',lane.id);}
  }
  if(seen.size!==pool.capacity-pool.freeTop)links++;
  for(let i=0;i<soa.highWater;i++)if(soa.active[i]){
   if(soa.pathState[i]===1)pending++;
   if(soa.phase[i]===PHASE.PORTAL_WAIT_EXIT){waiting++;continue;}
   if(soa.phase[i]!==PHASE.DRIVING)continue;
   driving++;if(soa.waitSeconds[i]>=30)stalled++;
   const lane=net.lanes[soa.laneId[i]],occ=soa.primaryOcc[i];
   if(!lane||!seen.has(occ)||pool.occVehicle[occ]!==i){links++;continue;}
   const p=sampleVehicleWorldPose(soa,net,i,{x:0,y:0,dx:1,dy:0});
   if(![p.x,p.y,p.angle,soa.speed[i]].every(Number.isFinite)){invalid++;continue;}
   const a={x:p.x,y:p.y,c:Math.cos(p.angle),s:Math.sin(p.angle),id:i,gen:soa.tripGen[i],e:lane.elevation,speed:soa.speed[i]};
   poses.set(i,a);
   const old=previous.get(i);
   if(old&&old.gen===a.gen&&lastVersion===net.version&&Math.hypot(a.x-old.x,a.y-old.y)>Math.max(6,a.speed,old.speed)*(time-lastTime)+1.8){jumps++;note('possible jump',i);}
   if(geometry){const x=Math.floor(a.x/cell),y=Math.floor(a.y/cell);
    for(let yy=y-1;yy<=y+1;yy++)for(let xx=x-1;xx<=x+1;xx++){
     const nearby=cells.get(xx+','+yy);
     if(!nearby)continue;
     for(const b of nearby)if(Math.abs(a.e-b.e)<.5&&intersects(a,b)){
      overlaps++;
      const stopped=(a.speed<=1e-5||soa.waitSeconds[a.id]>0)&&(b.speed<=1e-5||soa.waitSeconds[b.id]>0);
      if(stopped)stoppedOverlaps++;
      if(!stopped && isGhostPassPair(soa,net,a.id,b.id))ghostPassOverlaps++;
      else note('sampled body overlap',a.id,b.id);
     }
    }
    const key=x+','+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(a);
   }
  }
  previous=poses;lastTime=time;lastVersion=net.version;
  return {links,gap,conflicts,invalid,overlaps,jumps,stalled,waiting,driving,pending,examples,geometry,
   ghostPassConflicts,ghostPassOverlaps,stoppedOverlaps,
   unexpectedOverlaps:overlaps-ghostPassOverlaps,unexpectedConflicts:conflicts-ghostPassConflicts};
 };
}
