// Core owns road movement, original city owns citizens, buildings, parking and arrival accounting.
import {buildGameRoadNetwork} from './game-topology.js';
import {createVehiclesSoA,createOccupancyPool,allocateVehicleSlot,freeVehicleSlot,tryExitPortal,insertOccSorted,hasJunctionConflict64,stepTrafficKernelTwoPhase,sampleVehicleWorldPose,PHASE,PATH_STATE,TL_STATE,MAX_VEHICLES} from './traffic-kernel.js';
import {createAsyncPathQueue,processPathQueueBudget} from './pathfinder.js';
import {evalCurve,projectPointOnCurve} from './math-curves.js';
import {LANE_KIND} from './road-network.js';
import {queryNeighborsAtSBucketed} from './perf-index.js';
import {createLiveIntelligence} from './live-intelligence.js';
export function createGameTrafficSession(city,width=300,options={}){
 const graph=buildGameRoadNetwork({roads:[...city.roads].map(([id,r])=>[id,{type:r.type,links:[...r.links]}])},width);
 const net=graph.net,soa=createVehiclesSoA(MAX_VEHICLES),pool=createOccupancyPool(MAX_VEHICLES*2),pathQueue=createAsyncPathQueue(),intel=createLiveIntelligence();
 const records=new Map(),bySlot=new Map(),groups=new Map(),links=new Map(),events=[];
 const version=city.version,roadMap=city.roads;
 let frame=0,now=0,nextPortal=1,stepMs=0,completed=0,evicted=0,admitted=0;
 const point=id=>({x:id%width+.5,y:Math.floor(id/width)+.5});
 for(const edge of net.edges.values()){
  const path=graph.edgePaths.get(edge.id);
  for(const [id,nodes] of [[edge.forwardGroupId,path],[edge.backwardGroupId,path.slice().reverse()]]){
   if(id<0)continue;const cumulative=new Float64Array(nodes.length);for(let i=1;i<nodes.length;i++){const a=point(nodes[i-1]),b=point(nodes[i]);cumulative[i]=cumulative[i-1]+Math.hypot(a.x-b.x,a.y-b.y);}
   groups.set(id,{nodes,cumulative});
   for(let i=0;i<nodes.length-1;i++)links.set(nodes[i]+':'+nodes[i+1],{id,index:i});
  }
 }
 function compile(path){
  if(!Array.isArray(path)||path.length<2)return null;
  const gp=[],segments=[];let prev=null;
  for(let i=0;i+1<path.length;i++){const link=links.get(path[i]+':'+path[i+1]);if(!link)return null;
   if(!prev||link.id!==prev.id||link.index!==prev.index+1){if(prev&&!net.edgeGroups[prev.id].outgoingGroups.some(e=>e.targetGroupId===link.id))return null;gp.push(link.id);segments.push({id:link.id,lo:link.index,hi:link.index+1});}
   else segments[segments.length-1].hi=link.index+1;
   prev=link;
  }
  return {gp,segments};
 }
 function portal(id,groupId,pose){
  const group=net.edgeGroups[groupId],lane=net.lanes[group.lanes.at(-1)];
  const p=projectPointOnCurve(lane.curve,pose.x,pose.y,Math.max(16,Math.min(256,Math.ceil(lane.length*8))));
  return {id,x:p.x,y:p.y,elevation:lane.elevation,entryGroupId:groupId,exitGroupId:groupId,entryLaneId:lane.id,exitLaneId:lane.id,entryS:p.s,exitS:p.s,error:p.dist,dx:p.dx,dy:p.dy,angle:Math.atan2(p.dy*.78,p.dx)};
 }
 function clearRecord(r){
  records.delete(r.id);bySlot.delete(r.slot);net.portals.delete(r.from.id);net.portals.delete(r.to.id);
 }
 function remove(id){const r=records.get(id);if(!r)return false;if(soa.active[r.slot]&&soa.tripGen[r.slot]===r.gen)freeVehicleSlot(soa,pool,net,r.slot);clearRecord(r);return true;}
 const hooks={
  onVehicleArrived(info){const r=bySlot.get(info.slot);if(!r)return;events.push({type:'arrived',id:r.id,pose:{x:r.to.x,y:r.to.y,dx:r.to.dx,dy:r.to.dy,angle:r.to.angle},info});completed++;clearRecord(r);},
  onVehicleEvicted(info){const r=bySlot.get(info.slot);if(!r)return;events.push({type:'evicted',id:r.id,reason:info.reason,pose:r.lastPose});evicted++;clearRecord(r);}
 };
 const runtime={soa,pool,pathQueue,hooks,getNet:()=>net};intel.onNetworkRebuilt(net,null,runtime);
 function stale(){return city.version!==version||city.roads!==roadMap;}
 function externalClear(r,p){return !options.externalClear||options.externalClear(r.id,{...p,angle:Math.atan2(p.dy*.78,p.dx)});}
 function lanePose(lid,s,out={}){const lane=net.lanes[lid];return evalCurve(lane.curve,Math.max(0,Math.min(lane.length,s)),out);}
 function currentPose(slot){const p=sampleVehicleWorldPose(soa,net,slot,{});p.angle=Math.atan2(p.dy*.78,p.dx);return p;}
 function projectedPose(slot,s,lateral=soa.changeProgress[slot]){
  const p=lanePose(soa.laneId[slot],s);
  if(soa.changeFromLaneId[slot]>=0){const a=lanePose(soa.changeFromLaneId[slot],s),t=Math.max(0,Math.min(1,lateral)),k=t*t*(3-2*t);p.x=a.x+(p.x-a.x)*k;p.y=a.y+(p.y-a.y)*k;}
  return p;
 }
 if(options.signalColor)hooks.syncSignals=()=>{for(const j of net.junctions){
  if(!options.hasSignal?.(j.nodeId)){j.mode='none';continue;}
  j.mode='manual';j.currentGroup=-1;j.state=TL_STATE.CHANGING;
  for(let a=0;a<j.approachGroupIds.length;a++){const g=net.edgeGroups[j.approachGroupIds[a]],nodes=groups.get(g.id).nodes,color=options.signalColor(j.nodeId,nodes.at(-2));if(color==='green'||color==='yellow'){j.currentGroup=a;j.state=color==='green'?TL_STATE.ONGOING:TL_STATE.ENDING;break;}}
 }};
 // No driveway/external obstacle hooks are needed in an isolated road-only session.
 if(options.externalClear){
 const oldAllow=hooks.allowLaneChange;
 hooks.allowLaneChange=(slot,lid,t)=>{const r=bySlot.get(slot);if(!r||!oldAllow(slot,lid,t))return false;return externalClear(r,lanePose(lid,soa.s[slot]));};
 hooks.allowLateralProgress=(slot,progress)=>{const r=bySlot.get(slot);return !!r&&externalClear(r,projectedPose(slot,soa.s[slot],progress));};
 hooks.limitPosition=(slot,target)=>{
  const r=bySlot.get(slot);if(!r)return soa.s[slot];
  const start=soa.s[slot],end=Math.min(target,net.lanes[soa.laneId[slot]].length);if(options.externalNear&&!options.externalNear(projectedPose(slot,start),Math.max(0,end-start)+1.6))return target;const count=Math.max(1,Math.ceil((end-start)/.10));
  let safe=start;for(let i=1;i<=count;i++){const s=start+(end-start)*i/count;if(!externalClear(r,projectedPose(slot,s)))return safe;safe=s;}return target;
 };
 hooks.canEnterLane=(slot,lid,s)=>{const r=bySlot.get(slot);if(!r)return false;const n=Math.max(1,Math.ceil(s/.10));for(let k=0;k<=n;k++)if(!externalClear(r,lanePose(lid,s*k/n)))return false;return true;};
 }
 hooks.canApproachArrival=(slot)=>{const r=bySlot.get(slot);return !!r&&(!options.canApproachArrival||options.canApproachArrival(r.id,r.to));};
 hooks.canArrive=(slot)=>{const r=bySlot.get(slot);if(!r)return false;const pose={x:r.to.x,y:r.to.y,dx:r.to.dx,dy:r.to.dy,angle:r.to.angle};return !options.canArrive||options.canArrive(r.id,pose);};
 function admit(req){
  if(stale())return {ok:false,reason:'topology_changed'};
  if(records.has(req.id))return {ok:true};
  if(!Number.isSafeInteger(req.id)||req.id<1||req.id>2147483647)return {ok:false,reason:'invalid_trip_id'};
  const p=compile(req.path);if(!p)return {ok:false,reason:'unmapped_path'};
  if(![req.startPose?.x,req.startPose?.y,req.endPose?.x,req.endPose?.y].every(Number.isFinite))return {ok:false,reason:'invalid_handoff_pose'};
  const from=portal(nextPortal++,p.gp[0],req.startPose),to=portal(nextPortal++,p.gp.at(-1),req.endPose);
  if(Math.max(from.error,to.error)>(options.maxHandoffError??.15))return {ok:false,reason:'handoff_geometry',error:Math.max(from.error,to.error)};
  if(p.gp.length===1&&from.exitS>=to.entryS-1e-5)return {ok:false,reason:'invalid_portal_order'};
  if(!externalClear(req,from))return {ok:false,reason:'external_entry_blocked'};
  const slot=allocateVehicleSlot(soa,req.id);if(slot<0)return {ok:false,reason:'pool_full'};
  net.portals.set(from.id,from);net.portals.set(to.id,to);
  soa.agentId[slot]=req.id;soa.fromPortalId[slot]=from.id;soa.toPortalId[slot]=to.id;soa.speedMul[slot]=req.speedMul||1;soa.canOvertake[slot]=req.canOvertake===false?0:1;
  soa.groupPaths[slot]=Int32Array.from(p.gp);soa.groupPathIdx[slot]=0;soa.pathState[slot]=PATH_STATE.READY;
  const r={id:req.id,slot,gen:soa.tripGen[slot],from,to,first:p.segments[0],last:p.segments.at(-1),path:req.path.slice(),groupPath:soa.groupPaths[slot],segmentOffsets:[],segments:p.segments,lastPose:null};
  let k=0;for(const s of p.segments){r.segmentOffsets.push(k);k+=s.hi-s.lo;}
  if(!tryExitPortal(soa,pool,net,slot)){freeVehicleSlot(soa,pool,net,slot);net.portals.delete(from.id);net.portals.delete(to.id);return {ok:false,reason:'entry_gap'};}
  records.set(r.id,r);bySlot.set(slot,r);admitted++;return {ok:true};
 }
 function syncPath(r){
  const path=soa.groupPaths[r.slot];if(path===r.groupPath)return;
  const newGroups=Array.from(path),out=[],segments=[],offsets=[];
  for(let j=0;j<newGroups.length;j++){
   const g=groups.get(newGroups[j]);if(!g)throw Error('Unknown reroute group');
   const lo=j===0&&newGroups[j]===r.first.id?r.first.lo:0,hi=j===newGroups.length-1?r.last.hi:g.nodes.length-1;
   if(lo>=hi||out.length&&out.at(-1)!==g.nodes[lo])throw Error('Invalid reroute chain');
   offsets.push(Math.max(0,out.length-1));segments.push({id:newGroups[j],lo,hi});
   for(let k=lo+(out.length?1:0);k<=hi;k++)out.push(g.nodes[k]);
  }
  r.path=out;r.segments=segments;r.segmentOffsets=offsets;r.groupPath=path;
 }
 // Checkpoint uses original city IDs and physical pose, not transient Core lane IDs.
 function checkpoint(id){
  const r=records.get(id),f=get(id);if(!r||!f)return null;
  const slot=r.slot,lane=net.lanes[soa.laneId[slot]],old=net.lanes[soa.changeFromLaneId[slot]];
  return {path:f.path.slice(),pos:f.pos,progress:f.progress,pose:f.pose,endPose:{x:r.to.x,y:r.to.y},speed:f.speed,lane:f.lane,kind:lane.kind,oldLane:old?.laneIndex??-1,changeProgress:soa.changeProgress[slot],s:soa.s[slot],speedMul:soa.speedMul[slot],canOvertake:!!soa.canOvertake[slot]};
 }
 function restore(id,cp){
  if(stale()||records.has(id)||!Number.isSafeInteger(id)||id<1||id>2147483647||!cp||![cp.pose?.x,cp.pose?.y,cp.pose?.dx,cp.pose?.dy,cp.endPose?.x,cp.endPose?.y,cp.speed].every(Number.isFinite))return {ok:false,reason:'invalid_checkpoint'};
  const p=compile(cp.path);if(!p)return {ok:false,reason:'unmapped_checkpoint_path'};
  const offsets=[];let offset=0;for(const seg of p.segments){offsets.push(offset);offset+=seg.hi-seg.lo;}
  const to=portal(nextPortal++,p.gp.at(-1),cp.endPose);
  if(to.error>(options.maxHandoffError??.15))return {ok:false,reason:'checkpoint_destination_geometry'};
  const candidates=[];
  function consider(lid,index){
   const lane=net.lanes[lid],q=projectPointOnCurve(lane.curve,cp.pose.x,cp.pose.y,Math.max(32,Math.min(1024,Math.ceil(lane.length*32))));
   if(q.dx*cp.pose.dx+q.dy*cp.pose.dy<.70)return;
   const variants=[{q,old:-1,progress:0}];
   if(cp.oldLane>=0&&cp.kind===LANE_KIND.EDGE&&lane.kind===LANE_KIND.EDGE&&lane.laneIndex===cp.lane){
    const old=net.edgeGroups[lane.groupId].lanes[cp.oldLane];
    if(old!==undefined&&Math.abs(cp.oldLane-lane.laneIndex)===1){
     const t=Math.max(0,Math.min(1,cp.changeProgress)),k=t*t*(3-2*t),a=lanePose(old,q.s),b=lanePose(lid,q.s);
     variants.push({q:{...q,x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,dist:Math.hypot(cp.pose.x-(a.x+(b.x-a.x)*k),cp.pose.y-(a.y+(b.y-a.y)*k))},old,progress:t});
    }
   }
   for(const v of variants)if(v.q.dist<=.18)candidates.push({...v,lid,index,score:v.q.dist+(lane.kind===cp.kind?0:.02)+(lane.laneIndex===cp.lane?0:.01)});
  }
  const at=Math.max(0,Math.min(cp.path.length-2,Math.floor(cp.pos||0)));
  for(let i=0;i<p.segments.length;i++){
   const seg=p.segments[i],lo=offsets[i],hi=lo+seg.hi-seg.lo;
   if(at<lo-1||at>hi)continue;
   for(const lid of net.edgeGroups[seg.id].lanes){
    consider(lid,i);if(i+1<p.gp.length){const conn=net.lanes[lid].outgoingByTargetGroup.get(p.gp[i+1]);if(conn!==undefined&&Math.abs(at-hi)<=1)consider(conn,i);}
   }
  }
  candidates.sort((a,b)=>a.score-b.score);
  const nb={frontOcc:-1,rearOcc:-1};
  function gap(lid,s){queryNeighborsAtSBucketed(pool,net.bucketTable,lid,s,nb);return [nb.frontOcc,nb.rearOcc].every(o=>o<0||Math.abs(pool.occS[o]-s)>=.78-1e-5);}
  for(const a of candidates){
   const lane=net.lanes[a.lid];if(!externalClear({id},a.q)||!gap(a.lid,a.q.s)||a.old>=0&&!gap(a.old,a.q.s)||hasJunctionConflict64(net,lane))continue;
   const slot=allocateVehicleSlot(soa,id);if(slot<0)return {ok:false,reason:'pool_full'};
   const from=portal(nextPortal++,p.gp[0],cp.pose);net.portals.set(from.id,from);net.portals.set(to.id,to);
   soa.agentId[slot]=id;soa.fromPortalId[slot]=from.id;soa.toPortalId[slot]=to.id;
   soa.speedMul[slot]=Math.max(1,Math.min(3,cp.speedMul||1));soa.canOvertake[slot]=cp.canOvertake===false?0:1;
   soa.groupPaths[slot]=Int32Array.from(p.gp);soa.groupPathIdx[slot]=a.index;soa.pathState[slot]=PATH_STATE.READY;
   soa.laneId[slot]=a.lid;soa.s[slot]=a.q.s;soa.speed[slot]=Math.max(0,Math.min(cp.speed,lane.speedLimit*soa.speedMul[slot]));soa.phase[slot]=PHASE.DRIVING;
   soa.primaryOcc[slot]=insertOccSorted(pool,net,slot,a.lid,a.q.s,false);
   if(a.old>=0){soa.ghostOcc[slot]=insertOccSorted(pool,net,slot,a.old,a.q.s,true);soa.changeFromLaneId[slot]=a.old;soa.changeProgress[slot]=a.progress;}
   if(soa.primaryOcc[slot]<0||a.old>=0&&soa.ghostOcc[slot]<0){freeVehicleSlot(soa,pool,net,slot);net.portals.delete(from.id);net.portals.delete(to.id);return {ok:false,reason:'pool_full'};}
   const r={id,slot,gen:soa.tripGen[slot],from,to,first:p.segments[0],last:p.segments.at(-1),path:cp.path.slice(),groupPath:soa.groupPaths[slot],segmentOffsets:offsets,segments:p.segments,lastPose:cp.pose};
   records.set(id,r);bySlot.set(slot,r);admitted++;return {ok:true,shift:a.q.dist};
  }
  return {ok:false,reason:'checkpoint_no_safe_lane'};
 }
 function get(id){
  const r=records.get(id);if(!r||!soa.active[r.slot])return null;syncPath(r);const slot=r.slot,pose=currentPose(slot);r.lastPose=pose;
  const idx=soa.groupPathIdx[slot],seg=r.segments[idx],g=groups.get(seg.id),lane=net.lanes[soa.laneId[slot]];
  let at=seg.lo,f=0;
  if(lane.kind!==LANE_KIND.EDGE){at=Math.max(seg.lo,seg.hi-1);f=1;}
  else{
   const a=point(g.nodes[0]),b=point(g.nodes.at(-1)),dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy||1;
   const along=Math.max(g.cumulative[seg.lo],Math.min(g.cumulative[seg.hi],((pose.x-a.x)*dx+(pose.y-a.y)*dy)/den*g.cumulative.at(-1)));
   let lo=seg.lo,hi=seg.hi;while(lo+1<hi){const m=(lo+hi)>>1;if(g.cumulative[m]<=along)lo=m;else hi=m;}
   at=lo;f=(along-g.cumulative[lo])/Math.max(1e-9,g.cumulative[lo+1]-g.cumulative[lo]);
  }
  return {id,path:r.path,pos:r.segmentOffsets[idx]+at-seg.lo,progress:Math.max(0,Math.min(1,f)),lane:lane.laneIndex,speed:soa.speed[slot],pose,wait:soa.waitSeconds[slot],blocker:intel.inspect(slot)};
 }
 function step(dt){
  if(stale())return {ok:false,reason:'topology_changed',events:[]};
  if(!Number.isFinite(dt)||dt<0||dt>.25)return {ok:false,reason:'invalid_dt',events:[]};
  const t=performance.now();processPathQueueBudget(pathQueue,net,2);
  const n=Math.max(1,Math.ceil(dt/(1/30))),h=dt/n;
  if(h>0)for(let i=0;i<n;i++){frame++;now+=h;intel.onPreStep(h,frame,now,runtime);stepTrafficKernelTwoPhase(soa,pool,net,pathQueue,h,frame,now,hooks);intel.onPostStep(h,frame,now,runtime);}
  stepMs=performance.now()-t;return {ok:true,events:events.splice(0)};
 }
 return {city,version,stale,admit,restore,checkpoint,remove,get,step,has:id=>records.has(id),ids:()=>records.keys(),status:()=>({active:records.size,admitted,completed,evicted,stepMs,topology:graph.stats,intelligence:intel.snapshot(),poolUsed:pool.capacity-pool.freeTop})};
}
