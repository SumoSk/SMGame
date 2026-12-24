/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-1554c9b9ab581f2e */
import {PHASE,PATH_STATE,LANE_SIGNAL,resolveLaneSignal,checkMultiLaneDownstreamSpace,getMaxBrakingSpeed,BASE_BRAKING,CAR_LENGTH,CAR_MIN_GAP,freeVehicleSlot,selectOptimalLaneBackward} from './traffic-kernel.js?v=r44.19';
import {LANE_KIND} from './road-network.js?v=r44.19';
const passGap={};
import {createPathfinderWorkspace,findLeaderOccBucketed,queryNeighborsAtSBucketed} from './perf-index.js?v=r44.19';
import {createTrafficFlowTracker,recordEdgeFlowSample,refreshTrafficFlowMetrics,evaluateDynamicRerouteForVehicle,findDynamicRoute} from './dynamic-routing.js?v=r44.19';
import {createLaneIntelligenceState,planDesiredLaneCS2,evaluateMOBILLaneChange,computeZipperYieldSpeed} from './lane-intelligence.js?v=r44.19';
import {createDeadlockGuard,clearVehicleBlocker,setVehicleBlocker,checkJunctionConflictMultiWord,checkBoxClearance,scanAndBreakDeadlockCycles,isBoxClearanceRelaxed,BLOCKER_REASON} from './deadlock-guard.js?v=r44.19';

// All decisions run against the real worker's SoA and bucket table, never a parallel road simulation.
export function createLiveIntelligence(){
  let rt,net,flow,li,guard,ws,gen,urgency,progress;
  const counters={plans:0,laneChanges:0,mobilDenied:0,zipperYields:0,routeChecks:0,reroutes:0,deadlockScans:0,cycles:0,softBreaks:0,hardEvicts:0};
  const events=[];const note=(type,slot,detail='')=>{events.push({type,agent:rt.soa.agentId[slot],detail});if(events.length>24)events.shift();};
  const blocker={blockerSlot:-1};
  function reset(i){li.mergeIntentLane[i]=-1;li.mergeIntentUrgency[i]=0;li.lastLaneChangeAt[i]=-999;flow.lastRerouteAt[i]=-999;guard.stalledSec[i]=0;guard.cycleStrikes[i]=0;guard.lastSoftBreakAt[i]=-999;guard.relaxBoxClearanceUntil[i]=-1;clearVehicleBlocker(guard,i);urgency[i]=0;progress[i]=0;}
  function reroute(i,now){counters.routeChecks++;const r=evaluateDynamicRerouteForVehicle(rt.soa,net,flow,ws,i,now);if(r.rerouted){counters.reroutes++;note('REROUTE',i,'saved '+r.savedCost.toFixed(2));}return r.rerouted;}
  function route(from,to,seed,strictCurb=false){
    const loop=from.exitGroupId===to.entryGroupId&&from.exitS>to.entryS;
    const options={mustLoop:loop,seedInt:seed};
    const base=findDynamicRoute(net,flow,ws,from.exitGroupId,to.entryGroupId,options)?.path;
    if(!base||base.length<2)return base||null;
    const source=net.lanes[from.exitLaneId],goal=net.lanes[to.entryLaneId];
    // Check only the two curb endpoints; never rewrite the road graph or connectors.
    function allowed(a,b){
      if(a!==from.exitGroupId&&b!==to.entryGroupId)return true;
      for(const lid of net.edgeGroups[a].lanes){
        const lane=net.lanes[lid],conn=net.lanes[lane.outgoingByTargetGroup.get(b)];if(!conn)continue;
        if(a===from.exitGroupId&&Math.abs(lane.laneIndex-source.laneIndex)*1.6>source.length-from.exitS-.15)continue;
        if(b===to.entryGroupId){const out=net.lanes[conn.nextLaneId];if(Math.abs(goal.laneIndex-out.laneIndex)*1.3+.78>to.entryS&&goal.id!==out.id)continue;}
        return true;
      }
      return false;
    }
    if(allowed(base[0],base[1])&&allowed(base[base.length-2],base[base.length-1]))return base;
    const alternate=findDynamicRoute(net,flow,ws,from.exitGroupId,to.entryGroupId,{...options,allowTransition:allowed})?.path;
    if(!strictCurb)return alternate||base;
    return alternate&&alternate.length>=2&&allowed(alternate[0],alternate[1])&&allowed(alternate[alternate.length-2],alternate[alternate.length-1])?alternate:null;
  }
  return {counters,events,route,
    capture(){return {flow,li,guard,gen,urgency,progress,counters,events};},
    restore(state){
      ({flow,li,guard,gen,urgency,progress}=state);
      Object.assign(counters,state.counters);
      events.splice(0,events.length,...state.events);
    },
    onNetworkRebuilt(n,old,r){rt=r;net=n;flow=createTrafficFlowTracker(n,r.soa.capacity);li=createLaneIntelligenceState(r.soa.capacity);guard=createDeadlockGuard(r.soa.capacity);ws=createPathfinderWorkspace(Math.max(1024,n.edgeGroups.length*2));gen=new Uint32Array(r.soa.capacity);urgency=new Float32Array(r.soa.capacity);progress=new Float32Array(r.soa.capacity);
      const h=r.hooks,soa=r.soa,pool=r.pool;
      h.chooseLane=(i,now)=>{
        counters.plans++;const l=net.lanes[soa.laneId[i]],p=soa.groupPaths[i],k=soa.groupPathIdx[i];
        // Do not weave out of an already correct lane while queued or close
        // to an intersection. Required turns and destination merges still win.
        if(l?.kind===LANE_KIND.EDGE&&p){
          const dest=k===p.length-1?net.portals.get(soa.toPortalId[i]):null;
          const atCurb=dest&&dest.entryGroupId===l.groupId&&l.id===dest.entryLaneId;
          const next=p[k+1],correct=next!==undefined&&l.outgoingByTargetGroup.has(next);
          // Smart F1 can pass a slow queue only with a compatible onward lane.
          if(soa.speedMul[i]>=3&&soa.canOvertake[i]&&correct&&l.length-soa.s[i]>6&&soa.primaryOcc[i]>=0){
            const lead=findLeaderOccBucketed(pool,net.bucketTable,soa.primaryOcc[i]);
            if(lead>=0&&pool.occS[lead]-soa.s[i]<7&&soa.speed[pool.occVehicle[lead]]<l.speedLimit*1.5){
              let pick=-1,best=pool.occS[lead]+.8;
              for(const id of [l.leftLaneId,l.rightLaneId]){
                const a=net.lanes[id];
                if(!a||a.length-soa.s[i]<6||!a.outgoingByTargetGroup.has(next))continue;
                queryNeighborsAtSBucketed(pool,net.bucketTable,id,soa.s[i],passGap);
                const end=passGap.frontOcc<0?a.length:pool.occS[passGap.frontOcc];
                if(end>best){best=end;pick=id;}
              }
              if(pick>=0){urgency[i]=0;return pick;}
            }
          }
          if(atCurb||(correct&&(l.length-soa.s[i]<6||soa.speed[i]<=.8))){
            urgency[i]=0;li.mergeIntentLane[i]=-1;li.mergeIntentUrgency[i]=0;return -1;
          }
        }
        const q=planDesiredLaneCS2(soa,net,net.bucketTable,i);
        let target=q.targetLaneId,u=q.urgency;
        // The destination curb and a required turning connector are obligations, not optional overtakes.
        if(l?.kind===LANE_KIND.EDGE&&p){
          if(k===p.length-1){const dest=net.portals.get(soa.toPortalId[i]);if(dest&&dest.entryGroupId===l.groupId&&soa.s[i]<=dest.entryS&&l.id!==dest.entryLaneId){const goal=net.lanes[dest.entryLaneId];target=goal.laneIndex>l.laneIndex?l.leftLaneId:l.rightLaneId;u=1;}}
          else if(k+1<p.length&&!l.outgoingByTargetGroup.has(p[k+1])){const g=net.edgeGroups[l.groupId];let nearest=-1,d=Infinity;for(const lid of g.lanes){const cand=net.lanes[lid];const dist=Math.abs(cand.laneIndex-l.laneIndex);if(cand.outgoingByTargetGroup.has(p[k+1])&&dist<d){nearest=cand.laneIndex;d=dist;}}if(nearest>=0){target=nearest>l.laneIndex?l.leftLaneId:l.rightLaneId;u=1;}}
        }
        urgency[i]=u;if(target<0){li.mergeIntentLane[i]=-1;li.mergeIntentUrgency[i]=0;}return target;
      };
      h.allowLaneChange=(i,target,now)=>{const d=evaluateMOBILLaneChange(soa,pool,net.bucketTable,net,li,i,target,urgency[i],now);if(!d.allow)counters.mobilDenied++;li.mergeIntentLane[i]=d.signalMerge?target:-1;li.mergeIntentUrgency[i]=d.signalMerge?urgency[i]:0;return d.allow;};
      h.onLaneChange=(i,now)=>{counters.laneChanges++;li.lastLaneChangeAt[i]=now;li.mergeIntentLane[i]=-1;li.mergeIntentUrgency[i]=0;};
      h.limitSpeed=(i,v,dt)=>{const z=computeZipperYieldSpeed(soa,pool,net.bucketTable,net,li,i,v,dt);if(z<v-.01)counters.zipperYields++;return z;};
      h.onAdvance=(i,l,s,dt)=>{const old=net.lanes[l];if(!old)return;const ds=soa.laneId[i]===l?Math.max(0,soa.s[i]-s):Math.max(0,old.length-s)+Math.max(0,soa.s[i]);progress[i]+=ds;if(old.kind===LANE_KIND.EDGE)recordEdgeFlowSample(flow,old.groupId,ds,dt);};
      // Single-pass box check: checkBoxClearance is a strict superset of checkMultiLaneDownstreamSpace; fall back to base only when deadlock-relaxed.
      h.boxOpen=(i,l,g,now,connQueued=0)=>isBoxClearanceRelaxed(guard,i,now)?checkMultiLaneDownstreamSpace(soa,pool,net,i,l,g,connQueued):checkBoxClearance(soa,pool,net.bucketTable,net,i,l,g,null,connQueued);
    },
    onPreStep(dt,frame,now,r){if(!net)return;const {soa}=r;for(let i=0;i<soa.highWater;i++)if(soa.active[i]){if(gen[i]!==soa.tripGen[i]){gen[i]=soa.tripGen[i];reset(i);}if(soa.phase[i]===PHASE.DRIVING&&soa.pathState[i]===PATH_STATE.READY&&((frame+i)&63)===0)reroute(i,now);}if((frame&31)===0)refreshTrafficFlowMetrics(flow,net,net.bucketTable);},
    onPostStep(dt,frame,now,r){if(!net)return;const {soa,pool}=r;
      for(let i=0;i<soa.highWater;i++){
        if(!soa.active[i]||soa.phase[i]!==PHASE.DRIVING)continue;
        clearVehicleBlocker(guard,i);
        if(progress[i]>=.60){progress[i]=0;guard.stalledSec[i]=0;guard.cycleStrikes[i]=0;guard.lastSoftBreakAt[i]=-999;guard.relaxBoxClearanceUntil[i]=-1;continue;}
        if(soa.speed[i]>.08)continue;
        guard.stalledSec[i]+=dt;const lane=net.lanes[soa.laneId[i]];if(!lane)continue;
        const lead=findLeaderOccBucketed(pool,net.bucketTable,soa.primaryOcc[i]);
        if(lead>=0&&pool.occS[lead]-soa.s[i]<CAR_LENGTH+CAR_MIN_GAP+.35){setVehicleBlocker(guard,i,BLOCKER_REASON.LEADER,pool.occVehicle[lead]);continue;}
        const path=soa.groupPaths[i],k=soa.groupPathIdx[i];
        if(lane.kind===LANE_KIND.EDGE&&path&&k+1<path.length&&lane.length-soa.s[i]<1.7){const conn=net.lanes[lane.outgoingByTargetGroup.get(path[k+1])];if(!conn){setVehicleBlocker(guard,i,BLOCKER_REASON.WRONG_LANE);continue;}
          if(conn.junctionIdx>=0&&resolveLaneSignal(net.junctions[conn.junctionIdx],conn.approachIndex)!==LANE_SIGNAL.GO){setVehicleBlocker(guard,i,BLOCKER_REASON.SIGNAL_RED);continue;}
          if(checkJunctionConflictMultiWord(net,conn,net.bucketTable,pool,blocker,soa)){setVehicleBlocker(guard,i,BLOCKER_REASON.JUNCTION_CONFLICT,blocker.blockerSlot);continue;}
          if(!checkBoxClearance(soa,pool,net.bucketTable,net,i,conn.nextLaneId,k+1,blocker,net.bucketTable.laneOccCounts[conn.id]))setVehicleBlocker(guard,i,BLOCKER_REASON.EXIT_FULL,blocker.blockerSlot);
        }else if(lane.kind!==LANE_KIND.EDGE&&lane.length-soa.s[i]<1.7&&!checkBoxClearance(soa,pool,net.bucketTable,net,i,lane.nextLaneId,k+1,blocker)){setVehicleBlocker(guard,i,BLOCKER_REASON.EXIT_FULL,blocker.blockerSlot);}
      }
      if((frame&15)===0){counters.deadlockScans++;const cycles=scanAndBreakDeadlockCycles(soa,guard,now,{onForceReroute:i=>reroute(i,now),onSafeEvict:(i,reason)=>{const info={slot:i,agentId:soa.agentId[i],reason};note('DEADLOCK EVICT',i,reason);freeVehicleSlot(soa,pool,net,i);r.hooks.onVehicleEvicted(info);}});counters.cycles=guard.detectedCyclesTotal;counters.softBreaks=guard.softBreaksTotal;counters.hardEvicts=guard.hardEvictsTotal;for(const e of cycles)if(e.action!=='evict')note('DEADLOCK',e.breakerSlot,e.action);}
    },
    inspect(i){return {mergeLane:li?.mergeIntentLane[i]??-1,urgency:urgency?.[i]??0,blocker:guard?.blockerSlot[i]??-1,blockerReason:guard?.blockerReason[i]??0,stall:guard?.stalledSec[i]??0};},
    snapshot(){return {...counters,events:events.slice(-6),congestion:flow?Array.from(flow.congestionMul).filter(x=>x>1.35).length:0};}
  };
}
