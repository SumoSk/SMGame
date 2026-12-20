import test from 'node:test';
import assert from 'node:assert/strict';
import {PROTECTED_LANDING_Y,starterCity,planRoad,compactRoads,roadAt,snap,snapRoadEnd,snapRoadTarget,planSnappedRoad,planRemoveRoad} from '../play/roads.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {decodePlaySave,validateCitySave} from '../play/local-save.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createLiveParking} from '../core/live-parking.js';
import {makeAudit} from '../render/diagnostics.js';
import {mapOps} from '../render/scenarios.js';
const xy=(x,y)=>({x,y});
const camera={center:xy(195,43),yaw:0,scale:20,tilt:.7};
const road=(map,x,y,u,v,type='medium')=>planRoad(map,xy(x,y),xy(u,v),type);
function check(map,r){
 const n=r.getNet();
 assert.ok(validateCitySave({version:1,map,camera,seconds:0,speed:1}));
 assert.equal(n.edges.size,map.edges.length);assert.equal(n.nodes.size,map.nodes.length);
 for(const e of map.edges){
  const z=n.edges.get(e.id);
  assert.deepEqual([z.startNodeId,z.endNodeId,z.roadType],[e.startNodeId,e.endNodeId,e.roadType]);
  assert.ok(n.nodes.get(z.startNodeId).edgeIds.has(z.id));
  assert.ok(n.nodes.get(z.endNodeId).edgeIds.has(z.id));
 }
 for(const l of map.lots){
  const p=n.portals.get(l.id);
  assert.equal(p.access.edge,l.edge);assert.ok(p.entryLaneId>=0&&p.exitLaneId>=0);
  assert.equal(n.edgeGroups[p.entryGroupId].edgeId,l.edge);
 }
}
function scene(map=starterCity()){
 const intel=createLiveIntelligence(),parking=createLiveParking(intel);
 const r=createCoreRuntime([intel,parking.plugin]);
 function apply(ops){let result;r.handleMessage({type:'editBatch',ops},msg=>{result=msg;});
  assert.equal(result.remapStats.evicted,0);
 }
 apply([...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]);
 parking.setCommute(false,true);for(const l of map.lots)parking.add(l);
 function edit(plan){
  assert.ok(plan.map,plan.error);apply(plan.ops||[plan.op]);map=plan.map;
  if(plan.lot)parking.add(plan.lot);
  check(map,r);return map;
 }
 function tick(steps=1){
  let time;r.handleMessage({type:'step',steps,simDt:1/30},msg=>{
   if(msg.type==='frame'){time=msg.nowSeconds;r.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{});}
  });return time;
 }
 return {r,intel,parking,edit,tick,get map(){return map;}};
}
for(const type of ['small','medium','large'])test(type+' joins in reverse and accepts a crossing one cell from a former seam',()=>{
 const t=scene();
 t.edit(road(t.map,195,43,207,43,type));
 t.edit(road(t.map,220,43,207,43,type));
 assert.equal(t.map.edges.length,3);
 assert.ok(!t.map.nodes.some(n=>n.x===207&&n.y===43));
 const before=structuredClone(t.map);
 const cross=road(t.map,208,31,208,57,type);
 assert.deepEqual(t.map,before);t.edit(cross);
 const mid=t.map.nodes.find(n=>n.x===208&&n.y===43);
 assert.equal(t.r.getNet().nodes.get(mid.id).edgeIds.size,4);
 assert.ok(t.r.getNet().junctions.some(j=>j.nodeId===mid.id&&j.mode==='auto'));
 for(const y of [34,54])t.edit(planRemoveRoad(t.map,roadAt(t.map,xy(208,y)).id));
 assert.equal(t.map.edges.length,3);
 assert.ok(!t.r.getNet().nodes.has(mid.id));
 t.edit(road(t.map,207,31,207,57,type));
});
test('reuse middle pavement and fill multiple gaps, charging only new cells',()=>{
 const t=scene();
 t.edit(road(t.map,195,43,201,43));t.edit(road(t.map,207,43,213,43));
 const plan=road(t.map,219,43,188,43);
 assert.equal(plan.addedLength,19);t.edit(plan);
 assert.equal(t.map.edges.length,4);
 assert.ok(road(t.map,218,43,189,43).error);
 t.edit(road(t.map,219,43,220,43));
 assert.equal(t.map.edges.length,4);
 assert.ok(road(t.map,195,43,220,43,'large').error);
});
test('short overshoot snaps to the crossed center, retaining real width changes',()=>{
 const t=scene();
 assert.deepEqual(snapRoadEnd(t.map,xy(207,43),xy(193,43)),xy(195,43));
 t.edit(road(t.map,195,43,204,43));
 t.edit(road(t.map,204,43,216,43,'small'));
 assert.ok(t.map.nodes.some(n=>n.x===204&&n.y===43));
 assert.equal(roadAt(t.map,xy(212,43)).roadType,'small');
 t.edit(road(t.map,216,43,216,60,'small'));
 assert.ok(t.map.nodes.some(n=>n.x===216&&n.y===43));
});
test('extending the starter road does not make the original entrance erasable',()=>{
 const t=scene();t.edit(road(t.map,195,55,195,76,'large'));
 assert.equal(t.map.edges.length,1);
 const id=t.map.edges[0].id;
 assert.ok(planRemoveRoad(t.map,id,xy(195,PROTECTED_LANDING_Y)).error);
 t.edit(planRemoveRoad(t.map,id,xy(195,68)));
 assert.equal(t.map.edges.length,1);assert.ok(t.map.nodes.some(n=>n.y===PROTECTED_LANDING_Y));
 assert.ok(planRemoveRoad(t.map,t.map.edges[0].id).error);
});
test('a building on a merged entrance extension prevents its demolition',()=>{
 const t=scene();t.edit(road(t.map,195,55,195,76,'large'));
 t.edit(planBuilding(t.map,'home_starter',xy(199,65)));
 const before=structuredClone(t.map);
 assert.ok(planRemoveRoad(t.map,t.map.edges[0].id,xy(195,68)).error);
 assert.deepEqual(t.map,before);
});
test('split and extend a lot frontage, refusing actual collisions and preserving both gates',()=>{
 const t=scene();t.edit(road(t.map,195,43,222,43));
 t.edit(planBuilding(t.map,'home_starter',xy(205.5,39)));
 t.edit(road(t.map,222,43,227,43));
 for(const x of [204,205,206,207])assert.ok(road(t.map,x,33,x,56,'small').error);
 // Current 8-lane curb is 1.94 units from center: x=209 clears the
 // house's right edge at x=207 by .06; x=208 actually overlaps it.
 assert.ok(road(t.map,208,33,208,56,'large').error);
 assert.ok(road(t.map,209,33,209,56,'large').map);
 t.edit(road(t.map,209,33,209,56,'small'));
 assert.ok(planRemoveRoad(t.map,t.map.lots[0].edge).error);
});
test('legacy seams collapse atomically with an edit, including queued and moving cars and a V2 save',()=>{
 const map=starterCity();
 map.nodes.push({id:3,x:210,y:55},{id:4,x:228,y:55});
 map.edges.push({id:2,startNodeId:2,endNodeId:3,roadType:'medium'},{id:3,startNodeId:4,endNodeId:3,roadType:'medium'});
 const t=scene(map);
 t.edit(planBuilding(t.map,'home_starter',xy(202.5,51)));
 t.edit(planBuilding(t.map,'shop_starter',xy(220.5,51)));
 assert.equal(t.parking.dispatch(6,1,2),6);
 t.tick(120);assert.ok(t.r.soa.activeCount>0);
 const fixed=compactRoads(t.map);
 assert.ok(fixed.map);assert.equal(fixed.map.edges.length,2);
 assert.equal(compactRoads(fixed.map).ops.length,0);
 const plan=road(fixed.map,211,43,211,66,'small');
 t.edit({...plan,ops:fixed.ops.concat(plan.ops)});
 const traffic=t.r.captureTraffic();
 const saved=structuredClone({version:2,map:t.map,camera,speed:10,seconds:traffic.nowSeconds,traffic,parking:t.parking.capture(),intelligence:t.intel.capture()});
 assert.equal(decodePlaySave(saved).version,2);
 const audit=makeAudit();
 for(let i=0;i<3600&&t.parking.trips.size;i++){
  const a=audit(t.r,t.tick(),true);
  assert.equal(a.gap+a.invalid+a.links+a.overlaps+a.conflicts,0);
 }
 const result=t.parking.snapshot({});
 assert.equal(result.arrived,6);assert.equal(result.lost+result.evicted,0);
});

test('touch joins offset road caps without leaving disconnected stubs',async()=>{
 const {quote}=await import('../play/city-rules.js');
 const map=starterCity();
 map.nodes.push({id:3,x:210,y:43},{id:4,x:230,y:43},{id:5,x:211,y:60},{id:6,x:230,y:60});
 map.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:'large'},{id:3,startNodeId:5,endNodeId:6,roadType:'large'});
 const a=snap(map,xy(210.9,43.2),.2);assert.equal(a.id,3);
 const b=snapRoadEnd(map,a,xy(210.2,60.1),.2);
 assert.deepEqual(b,{x:210,y:60,terminalJoin:{edgeId:3,nodeId:5}});
 const before=structuredClone(map),plan=planRoad(map,a,b,'medium');
 assert.ok(plan.map,plan.error);assert.deepEqual(map,before);
 assert.equal(plan.addedLength,17);assert.equal(plan.extraRoad.length,1);
 assert.ok(!plan.map.nodes.some(n=>n.id===5));
 const end=plan.map.nodes.find(n=>n.x===210&&n.y===60);
 assert.equal(plan.map.edges.filter(e=>e.startNodeId===end.id||e.endNodeId===end.id).length,2);
 assert.equal(quote({road:{a:plan.start,b:plan.end,type:'medium',length:17,extra:plan.extraRoad}},{opened:new Set(['8:1','8:2','9:2']),money:99999}).cost,3150);
 const t=scene(map);t.edit(plan);assert.equal(t.r.getNet().nodes.get(end.id).edgeIds.size,2);
 assert.ok(!snapRoadEnd(map,a,xy(210,65),.2).terminalJoin);
 const reverseA=snap(map,xy(211.2,60.1),.2),reverseB=snapRoadEnd(map,reverseA,xy(211.1,43.1),.2);
 assert.equal(reverseB.sourceJoin?.nodeId,5);
 const reverse=planRoad(map,reverseA,reverseB,'large');
 assert.ok(reverse.map,reverse.error);assert.equal(reverse.extraRoad.length,1);
 const r=scene(map);r.edit(reverse);
});

test('a finger on a bend aligns a new street to the actual shared junction',()=>{
 const m=starterCity();m.nodes.push({id:3,x:225,y:43},{id:4,x:225,y:63},{id:5,x:245,y:63});
 m.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:'large'},{id:3,startNodeId:4,endNodeId:5,roadType:'large'});
 const a=xy(210,64),b=snapRoadTarget(m,a,xy(225.2,64.1),.2);
 assert.equal(b.hitNode,4);
 const plan=planSnappedRoad(m,a,b,'medium');assert.ok(plan.map,plan.error);
 assert.deepEqual(plan.start,xy(210,63));assert.deepEqual(plan.end,xy(225,63));
 assert.equal(plan.map.edges.filter(e=>e.startNodeId===4||e.endNodeId===4).length,3);
 const t=scene(m);t.edit(plan);
});
test('a terminal one cell past a crossing aligns without a short orphan stub',()=>{
 const m=starterCity();m.nodes.push({id:3,x:210,y:43},{id:4,x:230,y:43},{id:5,x:211,y:60},{id:6,x:230,y:60},{id:7,x:210,y:27},{id:8,x:201,y:43});
 m.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:'large'},{id:3,startNodeId:5,endNodeId:6,roadType:'large'},{id:4,startNodeId:3,endNodeId:7,roadType:'large'},{id:5,startNodeId:8,endNodeId:3,roadType:'large'});
 const a=snap(m,xy(211.2,60.1),.2),b=snapRoadTarget(m,a,xy(210.5,43.1),.2);
 const plan=planSnappedRoad(m,a,b,'large');assert.ok(plan.map,plan.error);
 assert.equal(plan.extraRoad.length,1);assert.equal(plan.map.edges.filter(e=>e.startNodeId===3||e.endNodeId===3).length,4);
 const t=scene(m);t.edit(plan);
});
test('a short free terminal cap can align inward but through roads remain fixed',()=>{
 const m=starterCity();m.nodes.push({id:3,x:210,y:43},{id:4,x:230,y:43},{id:5,x:209,y:60},{id:6,x:230,y:60},{id:7,x:210,y:27});
 m.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:'large'},{id:3,startNodeId:5,endNodeId:6,roadType:'large'},{id:4,startNodeId:3,endNodeId:7,roadType:'large'});
 const a=snap(m,xy(209.1,60.1),.2),b=snapRoadTarget(m,a,xy(210.2,43.1),.2);
 const plan=planSnappedRoad(m,a,b,'large');assert.ok(plan.map,plan.error);
 assert.ok(!plan.map.nodes.some(n=>n.id===5));assert.equal(plan.addedLength,17);
 const t=scene(m);t.edit(plan);
});
