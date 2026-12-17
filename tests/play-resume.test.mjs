import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planRoad} from '../play/roads.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {mapOps} from '../render/scenarios.js';
import {decodePlaySave,validateCitySave} from '../play/local-save.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveParking} from '../core/live-parking.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';

function populated(){
 const home=planBuilding(starterCity(),'home_starter',{x:199,y:31});
 return planBuilding(home.map,'office_small',{x:190,y:48}).map;
}
function engine(map){
 const intel=createLiveIntelligence(),parking=createLiveParking(intel);
 const rt=createCoreRuntime([intel,parking.plugin]);
 const edit=ops=>rt.handleMessage({type:'editBatch',ops},()=>{});
 edit([...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]);
 for(const lot of map.lots)parking.add(lot);
 const step=(steps=1)=>rt.handleMessage({type:'step',steps,simDt:1/30},frame=>{
  rt.handleMessage({type:'returnBuffer',buffer:frame.buffer},()=>{});
 });
 return {intel,parking,rt,edit,step};
}

test('split keeps each building on its original side and protects both driveways',()=>{
 const map=populated(),original=structuredClone(map),sim=engine(map);
 assert.ok(planRoad(map,{x:180,y:32},{x:211,y:32}).error);
 const plan=planRoad(map,{x:180,y:40},{x:211,y:40});
 assert.ok(plan.map,plan.error);sim.edit(plan.ops);
 assert.deepEqual(map,original);
 const [a,b]=plan.map.lots;assert.notEqual(a.edge,b.edge);
 for(const lot of [a,b]){
  const net=sim.rt.getNet(),p=net.portals.get(lot.id);
  assert.equal(net.edgeGroups[p.entryGroupId].edgeId,lot.edge);
  assert.equal(net.edgeGroups[p.exitGroupId].edgeId,lot.edge);
  assert.equal(sim.parking.lots.get(lot.id).plot.edge,lot.edge);
 }
 assert.equal(sim.parking.dispatch(1,a.id,b.id),1);
 sim.step(3000);
 assert.equal(sim.parking.snapshot({}).arrived,1);
});

test('malformed saves are rejected without throwing or mutating a valid old city',()=>{
 const valid={version:1,map:populated(),camera:{center:{x:195,y:36},scale:10,yaw:0,tilt:.7},speed:1,seconds:0};
 assert.ok(validateCitySave(valid));
 for(const corrupt of [
  m=>m.nodes.push(null),m=>m.nodes[1].id=-5,m=>m.edges[0].id='1',
  m=>m.edges[0].endNodeId=1,m=>m.nodes[1].x++,m=>m.edges.push({...m.edges[0],id:2}),
  m=>m.nodes.push({id:3,x:185,y:32}),m=>m.lots[0].parked++,m=>m.lots[0].capacity=-1,
  m=>m.lots[0].parked=.5,m=>m.lots[0].edge=99,m=>m.lots[0].angle=.1]){
  const copy=structuredClone(valid);corrupt(copy.map);assert.equal(validateCitySave(copy),false);
 }
 assert.equal(validateCitySave({...valid,camera:{...valid.camera,tilt:0}}),false);
});

test('resume preserves road positions, parking manoeuvres and the remaining resident timetable',()=>{
 const map=populated(),a=engine(map),b=engine(map);
 a.rt.restoreClock(160);a.parking.setElapsed(160);a.parking.setCommute(true,true);
 let mixed=false;
 for(let i=0;i<2000&&!mixed;i++){
  a.step();mixed=a.rt.soa.activeCount>0&&a.parking.moving().length>0;
 }
 assert.ok(mixed,'checkpoint must contain both road and parking movements');
 const saved=structuredClone({traffic:a.rt.captureTraffic(),parking:a.parking.capture(),intel:a.intel.capture()});
 b.rt.restoreTraffic(saved.traffic);b.intel.restore(saved.intel);b.parking.restore(saved.parking);
 function compare(){
  assert.deepEqual(a.parking.snapshot({}),b.parking.snapshot({}));
  assert.deepEqual([...a.parking.rests],[...b.parking.rests]);
  for(const key of ['active','agentId','s','speed','laneId','ghostOcc'])assert.deepEqual(a.rt.soa[key],b.rt.soa[key]);
 }
 compare();
 for(const ticks of [1,30,400,3000,24000]){a.step(ticks);b.step(ticks);compare();}
 assert.ok(a.parking.snapshot({}).returned>0);
});


test('reload a split during traffic and recover the map if the worker state is damaged',()=>{
 const map=populated(),a=engine(map);
 a.parking.setCommute(false,true);
 assert.equal(a.parking.dispatch(6,1,2),6);
 for(let i=0;i<10;i++)a.step(30);
 assert.ok(a.rt.soa.activeCount>0);
 const split=planRoad(map,{x:180,y:41},{x:211,y:41});
 assert.ok(split.map,split.error);a.edit(split.ops);
 const traffic=a.rt.captureTraffic();
 const saved=structuredClone({version:2,map:split.map,seconds:traffic.nowSeconds,speed:10,
  camera:{center:{x:195,y:36},scale:12,yaw:0,tilt:.7},traffic,
  parking:a.parking.capture(),intelligence:a.intel.capture()});
 assert.equal(decodePlaySave(saved).version,2);
 for(const corrupt of [
  v=>delete v.parking.departures,
  v=>v.parking.departures.delete(1),
  v=>v.parking.destBySlot.clear(),
  v=>v.parking.mgr.lotSpeed=new Float32Array(1),
  v=>v.traffic.soa.laneId.fill(-1),
  v=>delete v.traffic.pool.occLane,
  v=>delete v.intelligence.gen,
  v=>delete v.intelligence.li.mergeIntentLane,
  v=>delete v.intelligence.flow.accDist
 ]){
  const damaged=structuredClone(saved);corrupt(damaged);
  const recovered=decodePlaySave(damaged);
  assert.equal(recovered.version,1);
  assert.deepEqual(recovered.map,split.map);
  assert.equal(recovered.seconds,traffic.nowSeconds);
  assert.ok(recovered.warning);
 }
 const b=engine(split.map);
 b.rt.restoreTraffic(saved.traffic);b.intel.restore(saved.intelligence);b.parking.restore(saved.parking);
 for(let i=0;i<300;i++)b.step(30);
 const result=b.parking.snapshot({});
 assert.equal(result.arrived,6);assert.equal(result.evicted,0);assert.equal(result.lost,0);
});
