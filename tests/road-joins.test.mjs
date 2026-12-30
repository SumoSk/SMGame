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
