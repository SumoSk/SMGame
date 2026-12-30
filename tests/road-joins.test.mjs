import test from 'node:test';
import assert from 'node:assert/strict';
import {snapStreet,planStreet,previewAngles} from '../play/road-drag.js';
import {planLabRoad,planLabRoundabout,starterCity} from '../play/roads.js';
import {createRoadNetwork,addNode,addEdge,rebuildNetwork,NET_CONST} from '../core/road-network.js';

const city=()=>({...starterCity(),freeRoads:true});
const point=(x,y)=>({x,y});
function accepted(plan){
  assert.equal(plan.error,undefined);
  return plan.map;
}
function checkLink(plan){
  const map=accepted(plan),net=createRoadNetwork();
  for(const n of map.nodes)addNode(net,n.x,n.y,0,null,n.id);
  for(const e of map.edges)assert.ok(addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints,e.id));
  rebuildNetwork(net);
  const close=(n,p)=>Math.hypot(n.x-p.x,n.y-p.y)<1e-5;
  const link=[...net.edges.values()].find(e=>close(net.nodes.get(e.startNodeId),plan.start)&&close(net.nodes.get(e.endNodeId),plan.end));
  assert.ok(link);
  for(const id of [link.forwardGroupId,link.backwardGroupId]){
    const group=net.edgeGroups[id];
    assert.ok(group.length>=NET_CONST.MIN_USABLE_EDGE_LEN-1e-6);
    assert.ok(group.outgoingGroups.length);
    assert.ok(net.edgeGroups.some(g=>g.outgoingGroups.some(out=>out.targetGroupId===id)));
  }
  assert.ok(net.lanes.every(l=>Number.isFinite(l.length)&&l.length>0));
}

test('short connector between two large roads keeps usable lanes in both directions',()=>{
  let map=accepted(planLabRoad(city(),point(195,90),point(195,110),'large'));
  map=accepted(planLabRoad(map,point(198.895,94),point(199.105,106),'large'));
  const a=snapStreet(map,point(195,100)),b=snapStreet(map,point(199,100.425));
  assert.deepEqual(previewAngles(map,a,b,0),[84,83]);
  checkLink(planStreet(map,a,b,'large'));
  checkLink(planStreet(map,b,a,'large'));
});

test('split an existing approach without treating its old roundabout junction as new pavement',()=>{
  let map=accepted(planLabRoundabout(city(),point(198.238,118.421),point(193.274,113.864)));
  map=accepted(planLabRoad(map,point(185.936,100.886),snapStreet(map,point(191.715,117.104)),'large'));
  const end=point(194.944,109.265);
  map=accepted(planLabRoad(map,end,point(212.104,90.771),'large'));
  const a=snapStreet(map,point(188.886,109.191)),b=snapStreet(map,end);
  assert.deepEqual(previewAngles(map,a,b,0),[70,48]);
  checkLink(planStreet(map,a,b,'large'));
  checkLink(planStreet(map,b,a,'large'));
  assert.ok(planStreet(map,snapStreet(map,point(188,107)),b,'large').error);
});

test('new pavement still rejects true overlap and spans below the save minimum',()=>{
  const map=accepted(planLabRoad(city(),point(195,90),point(195,110),'large'));
  assert.match(planStreet(map,point(198.8,92),point(198.8,108),'large').error,/ซ้อน/);
  assert.match(planStreet(map,point(195,100),point(197.9,100),'large').error,/3/);
  assert.match(planStreet(map,point(195,94),point(195,106),'large').error,/ซ้อน/);
});

import {planBuilding,lotPortal} from '../play/buildings.js';
import {createLiveParking} from '../core/live-parking.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {mapOps} from '../render/scenarios.js';
import {validateCitySave,decodePlaySave} from '../play/local-save.js';
import {frontageRuns,homeAccess} from '../play/home-frontage.js';
import {CATALOG} from '../core/catalog.js';

test('89 degree link across two occupied diagonal streets keeps both lots reachable and reloadable',()=>{
  const c=Math.cos(.61),s=Math.sin(.61),pt=(x,y)=>point(195+x*c-y*s,100+y*c+x*s);
  let map=accepted(planStreet(city(),pt(-6.6,0),pt(10,0),'large'));
  map=accepted(planStreet(map,pt(-11,4),pt(16,4),'large'));
  for(const y of [-8.5,12.5])map=accepted(planBuilding(map,'factory_large',pt(0,y)));
  const a=snapStreet(map,pt(0,0)),b=snapStreet(map,pt(.07,4));
  assert.deepEqual(previewAngles(map,a,b,0),[89,89]);
  const camera={center:point(195,100),scale:20,yaw:1,tilt:.8};
  const save={version:2,speed:1,seconds:0,camera};
  assert.ok(validateCitySave({...save,map:accepted(planStreet(map,b,a,'large'))}));
  const plan=planStreet(map,a,b,'large'),next=accepted(plan);
  const fixed=({id,x,y,angle,key,capacity})=>({id,x,y,angle,key,capacity});
  assert.deepEqual(next.lots.map(fixed),map.lots.map(fixed));
  const intel=createLiveIntelligence(),parking=createLiveParking(intel);
  const rt=createCoreRuntime([intel,parking.plugin],{motionFactor:2});
  const edit=ops=>rt.handleMessage({type:'editBatch',ops},()=>{});
  edit([...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]);
  parking.setCommute(false,true);
  for(const lot of map.lots)parking.add({...lot,parked:1});
  edit(plan.ops);
  for(const [from,to] of [[1,2],[2,1]]){
    assert.equal(parking.dispatch(1,from,to),1);
    for(let i=0;i<100&&parking.trips.size;i++)rt.handleMessage({type:'step',steps:30},()=>{});
    assert.equal(parking.trips.size,0);
  }
  const result=parking.snapshot({});
  assert.equal(result.arrived,2);
  assert.equal(result.accounting.invalidLots,0);
  const traffic=rt.captureTraffic();
  assert.equal(decodePlaySave({...save,map:next,seconds:traffic.nowSeconds,traffic,
    parking:parking.capture(),intelligence:intel.capture()}).version,2);
});

test('a split frontage cannot bridge missing pavement, a bend or reversed one-way traffic',()=>{
  const nodes=new Map([[1,{id:1,x:0,y:0}],[2,{id:2,x:6,y:6}],[3,{id:3,x:12,y:12}]]);
  const e={id:1,startNodeId:1,endNodeId:2,roadType:'oneway'},tail={...e,id:2,startNodeId:2,endNodeId:3};
  const lot={x:7,y:3,angle:Math.PI/4};
  const access=(...rest)=>homeAccess(lot,CATALOG.factory_large,e,nodes,frontageRuns([e,...rest],nodes).get(1),()=>0);
  assert.ok(access(tail));
  assert.equal(access(),null);
  assert.equal(access({...tail,startNodeId:3,endNodeId:2}),null);
  nodes.get(3).y=13;
  assert.equal(access(tail),null);
});
