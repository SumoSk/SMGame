import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planRoad,PROTECTED_LANDING_Y} from '../play/roads.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {planDemolition} from '../play/demolition.js';
import {decodePlaySave} from '../play/local-save.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createLiveParking} from '../core/live-parking.js';
import {removeBuildingPortal} from '../core/road-network.js';
import {mapOps} from '../render/scenarios.js';

const xy=(x,y)=>({x,y});
function city(){
 let m=planRoad(starterCity(),xy(195,55),xy(228,55),'medium').map;
 for(const [key,x] of [['home_starter',202.5],['shop_starter',220.5],['home_starter',211.5]])
   m=planBuilding(m,key,xy(x,51)).map;
 return m;
}
function scene(){
 const map=city(),intel=createLiveIntelligence(),parking=createLiveParking(intel);
 const runtime=createCoreRuntime([intel,parking.plugin]);
 const send=(type,data)=>runtime.handleMessage({type,...data},m=>{
  if(m.type==='frame')runtime.handleMessage({type:'returnBuffer',buffer:m.buffer},()=>{});
 });
 send('editBatch',{ops:[...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]});
 parking.setCommute(false,true);
 for(const l of map.lots)parking.add(l);
 function remove(p){
  const plan=planDemolition(map,p);
  parking.removeMany(plan.removed);
  if(plan.target.edge)send('editBatch',{ops:plan.ops});
  else for(const id of plan.removed)removeBuildingPortal(runtime.getNet(),id);
  const traffic=runtime.captureTraffic();
  const save=structuredClone({version:2,map:plan.map,camera:{center:xy(195,43),yaw:0,scale:20,tilt:.7},
   speed:10,seconds:traffic.nowSeconds,traffic,parking:parking.capture(),intelligence:intel.capture()});
  assert.equal(decodePlaySave(save).version,2);
  assert.equal(parking.snapshot({}).accounting.invalidLots,0);
  return save;
 }
 return {map,intel,parking,runtime,remove,tick:(steps=1)=>send('step',{steps,simDt:1/30})};
}
test('preview is reversible and tapping a plot keeps the street and neighbours',()=>{
 const m=city(),old=structuredClone(m),plan=planDemolition(m,m.lots[0],1);
 assert.deepEqual(m,old);
 assert.deepEqual(plan.map.lots.map(l=>l.id),[2,3]);
 assert.equal(plan.map.edges,m.edges);
 assert.deepEqual(plan.ops,[{op:'removePortal',portalId:1,demolish:true}]);
 assert.ok(planDemolition(m,xy(195,PROTECTED_LANDING_Y)).error);
 assert.ok(planDemolition(m,xy(244,78)).error);
});
test('a road lists every dependent plot, while the protected bridge remains',()=>{
 const t=scene();t.parking.dispatch(6,1,2);t.tick(120);
 const save=t.remove(xy(210,55));
 assert.equal(save.map.lots.length,0);assert.equal(save.map.edges.length,1);
 assert.equal(save.traffic.net.portals.size,0);assert.equal(save.traffic.soa.activeCount,0);
 assert.equal(save.parking.trips.size,0);assert.equal(save.parking.mgr.facilities.size,0);
 let m=planRoad(starterCity(),xy(195,55),xy(195,76),'large').map;
 m=planBuilding(m,'home_starter',xy(199,65)).map;
 assert.ok(planDemolition(m,xy(195,PROTECTED_LANDING_Y)).error);
 const plan=planDemolition(m,xy(195,66));
 assert.equal(plan.target.lots.length,1);assert.equal(plan.map.nodes.find(n=>n.id!==1).y,PROTECTED_LANDING_Y);
});
for(const id of [1,2])test('demolish '+(id===1?'home':'destination')+' during a rush and reload',()=>{
 const t=scene(),p=t.parking;
 assert.equal(p.dispatch(6,1,2),6);t.tick(120);
 assert.ok(t.runtime.soa.activeCount>0);
 const save=t.remove(t.map.lots[id-1]);
 assert.equal(save.traffic.soa.activeCount,0);
 assert.equal(p.lots.get(3).occupiedCount,6);
 assert.equal(p.lots.get(id===1?2:1).occupiedCount,id===1?0:6);
 assert.equal(p.snapshot({}).parked,id===1?6:12);
 assert.equal(p.moving().length+p.trips.size+p.capture().claimed.size,0);
 assert.equal(p.capture().destBySlot.size+p.capture().sourceBySlot.size,0);
 assert.ok(!p.mgr.portalToFacility.has(id));t.tick(30);
});
for(const id of [1,2])test('resident already parked at shop when removing '+id,()=>{
 const t=scene(),p=t.parking;
 assert.equal(p.dispatch(1,1,2,{home:1,at:1,bay:0}),1);
 for(let i=0;i<400&&p.trips.size;i++)t.tick(10);
 assert.equal(p.rests.size,1);
 t.remove(t.map.lots[id-1]);
 assert.equal(p.rests.size,0);
 assert.equal(p.lots.get(id===1?2:1).occupiedCount,id===1?0:6);
 assert.equal(p.snapshot({}).parked,id===1?6:12);
});
for(const phase of ['queued','departing','road','parking'])test('removing home during return trip at '+phase,()=>{
 const t=scene(),p=t.parking;
 p.dispatch(1,1,2,{home:1,at:1,bay:0});
 for(let i=0;i<400&&p.trips.size;i++)t.tick(10);
 const [r]=p.rests.values();
 assert.equal(p.dispatch(1,2,1,r),1);
 for(let i=0;i<4200&&p.trips.get(r.agent)?.state!==phase;i++)t.tick();
 assert.equal(p.trips.get(r.agent).state,phase);
 t.remove(t.map.lots[0]);t.tick(10);
 assert.equal(p.snapshot({}).parked,6);
 assert.equal(p.lots.get(2).freeCount,p.lots.get(2).capacity);
 assert.equal(t.runtime.soa.activeCount+p.trips.size+p.rests.size+p.moving().length,0);
});
