import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoreRuntime} from '../core/worker-runtime.js?v=gw4ghost';
import {createLiveIntelligence} from '../core/live-intelligence.js?v=gw4ghost';
import {PHASE,PATH_STATE,allocateVehicleSlot,insertOccSorted,stepTrafficKernelTwoPhase,TL_STATE,CAR_LENGTH,CAR_MIN_GAP} from '../core/traffic-kernel.js?v=gw4ghost';
function setup(){
 const intel=createLiveIntelligence(),rt=createCoreRuntime([intel]),{soa:s,pool}=rt;
 const ops=[{op:'addNode',id:1,x:0,y:0}];
 [[-80,0],[80,0],[0,80],[0,-80]].forEach(([x,y],k)=>{const id=k+2;ops.push({op:'addNode',id,x,y},{op:'addEdge',id:k+1,roadType:'large',startNodeId:k===1?1:id,endNodeId:k===1?id:1});});
 rt.handleMessage({type:'editBatch',ops},()=>{});const n=rt.getNet(),g=n.edgeGroups[0],lanes=g.lanes.map(i=>n.lanes[i]);let seq=0;
 function car(lane,pos,path=[0,2],speed=0){const i=allocateVehicleSlot(s,++seq);s.phase[i]=PHASE.DRIVING;s.pathState[i]=PATH_STATE.READY;s.groupPaths[i]=Int32Array.from(path);s.groupPathIdx[i]=0;s.s[i]=pos;s.laneId[i]=lane.id;s.speedMul[i]=1;s.speed[i]=speed;s.canOvertake[i]=1;s.primaryOcc[i]=insertOccSorted(pool,n,i,lane.id,s.s[i],false);return i;}
 return {rt,s,n,lanes,car};
}
test('queued vehicle already in a valid through lane stays there',()=>{
 const {rt,s,n,lanes,car}=setup(),l=lanes[1],pos=l.length-5;
 const ego=car(l,pos);for(let j=1;j<=6;j++)car(l,pos+j*(CAR_LENGTH+CAR_MIN_GAP));for(let j=1;j<=2;j++)car(l,pos-j*.8);
 const c=n.lanes[l.outgoingByTargetGroup.get(2)],signal=n.junctions[c.junctionIdx];signal.mode='manual';signal.currentGroup=(c.approachIndex+1)%signal.approachQueueCount.length;signal.state=TL_STATE.ONGOING;
 s.waitSeconds[ego]=1;assert.equal(rt.hooks.chooseLane(ego,10),-1);
 const hooks={...rt.hooks,limitPosition:(i,x)=>s.s[i]};
 for(let t=1;t<=60;t++){stepTrafficKernelTwoPhase(s,rt.pool,n,rt.pathQueue,1/30,t,10+t/30,hooks);assert.equal(s.laneId[ego],l.id);assert.equal(s.changeFromLaneId[ego],-1);}
});
test('wrong turning lane may still request required merge while stopped',()=>{
 const {rt,lanes,car}=setup(),ego=car(lanes[0],lanes[0].length-5);
 assert.equal(rt.hooks.chooseLane(ego,10),lanes[1].id);
 assert.equal(rt.hooks.allowLaneChange(ego,lanes[1].id,10),true);
});
test('a car already on destination curb lane does not escape to another lane',()=>{
 const {rt,s,n,lanes,car}=setup(),l=lanes[3],ego=car(l,5,[0]);
 n.portals.set(77,{id:77,entryGroupId:0,entryLaneId:l.id,entryS:65});s.toPortalId[ego]=77;
 for(let j=1;j<=50;j++)car(l,5+j*.85,[0]);
 assert.equal(rt.hooks.chooseLane(ego,10),-1);
});
test('rolling car can still choose a faster compatible lane well before junction',()=>{
 const {rt,lanes,car}=setup(),l=lanes[1],ego=car(l,10,[0,2],2);
 for(let j=1;j<=12;j++)car(l,12+j*.85);
 assert.equal(rt.hooks.chooseLane(ego,10),lanes[2].id);
 assert.equal(rt.hooks.allowLaneChange(ego,lanes[2].id,10),true);
});
