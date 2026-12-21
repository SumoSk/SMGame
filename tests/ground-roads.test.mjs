import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabRoad,planLabCurve,planLabRoundabout,planLabElevatedRoad} from '../play/roads.js';
import {newLedger,quote,purchase,roadInfo} from '../play/city-rules.js';
import {validateCitySave} from '../play/local-save.js';
import {planBuilding} from '../play/buildings.js';
const ground=()=>({...starterCity(),freeRoads:true});
const valid=map=>validateCitySave({version:2,seconds:0,speed:1,map,camera:{center:{x:195,y:55},scale:1,yaw:0,tilt:.7}});
test('ground roads retain costs, budget, upkeep, save validation and height boundaries',()=>{
 const map=ground(),a={x:195,y:55},b={x:205.25,y:72.5};
 assert.ok(valid(starterCity()));
 assert.ok(!valid({...map,roadLab:true}));
 assert.ok(planLabElevatedRoad(map,a,b,'small',0,1).error);
 for(const type of ['small','medium','large','oneway'])for(const bend of [0,.3,-.3,.5]){
  const plan=bend?planLabCurve(map,a,b,type,bend):planLabRoad(map,a,b,type);
  assert.ok(plan.map,plan.error);assert.ok(valid(plan.map));
  const d=newLedger(map),road={type,a,b,bend,length:plan.addedLength};
  const amount=quote({road},d);assert.ok(amount.cost>0,amount.error);
  assert.ok(quote({road},{...d,money:0}).error);
  assert.ok(quote({road:{...road,length:3}},d).error);
  assert.ok(quote({road:{...road,a:{...a,elevation:5}}},d).error);
  const before=d.money;purchase(d,{road,upkeep:roadInfo(plan.map).upkeep});
  assert.equal(d.money,before-amount.cost);assert.ok(d.roadUpkeep>0);
  plan.map.nodes.at(-1).elevation=-5;assert.ok(!valid(plan.map));
 }
});
test('roundabout charged by circumference and denied when arc leaves owned land',()=>{
 const map=ground(),a={x:180,y:60},b={x:180,y:70},d=newLedger(map);
 const r=planLabRoundabout(map,a,b);assert.ok(r.map,r.error);assert.ok(valid(r.map));
 const road={a,b,bend:2,length:r.addedLength,type:'oneway'};
 assert.equal(quote({road},d).cost,Math.ceil(50*r.addedLength));
 d.opened.delete('6:2');assert.ok(quote({road},d).error);
});
test('rotated lots survive loading and corrupted gates are rejected',()=>{
 const a={x:195,y:55},b={x:195,y:95};
 const r=planLabCurve(ground(),a,b,'small',.3);
 const home=planBuilding(r.map,'home_starter',{x:185,y:75});
 assert.ok(home.map,home.error);assert.ok(valid(home.map));
 home.lot.labGates.entry.x+=5;assert.ok(!valid(home.map));
});
test('live traffic dispatches along a curved road and survives snapshot round trip',async()=>{
 const {planBuilding,lotPortal}=await import('../play/buildings.js');
 const {createCoreRuntime}=await import('../core/worker-runtime.js');
 const {createLiveIntelligence}=await import('../core/live-intelligence.js');
 const {createLiveParking}=await import('../core/live-parking.js');
 const {mapOps}=await import('../render/scenarios.js');
 const {packCity,unpackCity}=await import('../play/cloud-codec.js');
 const road=planLabCurve({...starterCity(),freeRoads:true},{x:195,y:55},{x:195,y:115},'small',.3);
 assert.ok(road.map,road.error);
 const home=planBuilding(road.map,'home_starter',{x:181,y:80});
 assert.ok(home.map,home.error);
 const shop=planBuilding(home.map,'shop_starter',{x:181,y:100});
 assert.ok(shop.map,shop.error);
 const map=shop.map,intel=createLiveIntelligence(),parking=createLiveParking(intel),r=createCoreRuntime([intel,parking.plugin]);
 r.handleMessage({type:'editBatch',ops:[...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]},()=>{});
 parking.setCommute(false,true);for(const l of map.lots)parking.add(l);
 assert.ok(parking.dispatch(1,home.lot.id,shop.lot.id)>0);
 r.handleMessage({type:'step',steps:120,simDt:1/30},m=>{if(m.type==='frame')r.handleMessage({type:'returnBuffer',buffer:m.buffer},()=>{});});
 assert.ok(r.soa.activeCount>0);
 const saved=await unpackCity(await packCity({map,traffic:r.captureTraffic(),parking:parking.capture(),intelligence:intel.capture(),management:newLedger(map)}));
 assert.deepEqual(saved.map,map);assert.ok(valid(saved.map));
 assert.equal(saved.management.roadLab,false);
 const i2=createLiveIntelligence(),p2=createLiveParking(i2),r2=createCoreRuntime([i2,p2.plugin]);
 r2.restoreTraffic(saved.traffic);i2.restore(saved.intelligence);p2.restore(saved.parking);
 assert.equal(r2.soa.activeCount,r.soa.activeCount);
 assert.ok(r2.getNet().edges.get(map.edges.find(e=>e.controlPoints).id));
});
test('an angled frontage near a junction cannot veto a distant ground road',async()=>{
 const {roadEditLotError}=await import('../play/lot-access.js');
 const link=planLabRoad(ground(),{x:195,y:55},{x:225,y:60},'large');
 assert.ok(link.map,link.error);
 const home=planBuilding(link.map,'home_starter',{x:195,y:59});
 assert.ok(home.map,home.error);
 const map=home.map;
 for(const type of ['large','medium','small','oneway']){
  const road=planLabRoad(map,{x:175,y:70},{x:175,y:90},type);
  assert.ok(road.map,road.error);
  assert.ok(valid(road.map));
  assert.equal(road.map.lots[0].edge,home.lot.edge);
 }
 assert.equal(roadEditLotError(map,map),'');
 assert.ok(roadEditLotError(map,{...map,edges:map.edges.filter(e=>e.id!==home.lot.edge)}));
 const {x,y}=home.lot;
 const overlap={left:x-.1,right:x+.1,top:y-.1,bottom:y+.1,points:[[x-.1,y-.1],[x+.1,y-.1],[x+.1,y+.1],[x-.1,y+.1]]};
 assert.equal(roadEditLotError(map,map,[overlap]),'ถนนทับพื้นที่อาคาร');
});
