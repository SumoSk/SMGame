import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {starterCity,onIsland,planLabElevatedRoad,snapLabRoad} from '../play/roads.js';
import {blockedRoadPreview,planStreet,snapStreet} from '../play/road-drag.js';
import {planDemolition} from '../play/demolition.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {validateCitySave} from '../play/local-save.js';
import {createRoadNetwork,addNode,addEdge,addBuildingPortal,rebuildNetwork} from '../core/road-network.js';

const city=()=>({...starterCity(),freeRoads:true});
const p=(x,y)=>({x:195+x,y:120+y});
function road(map,a,b,type='large',bend=0){
  const snap=q=>snapStreet(map,q,.45,type);
  const plan=planStreet(map,snap(a),snap(b),type,bend);
  assert.equal(plan.error,undefined);
  return plan.map;
}
const valid=map=>validateCitySave({version:2,map,seconds:0,speed:1,
  camera:{center:p(0,0),scale:20,yaw:1,tilt:.8}});
const at=(m,x,y)=>m.nodes.find(n=>Math.hypot(n.x-195-x,n.y-120-y)<1e-5);
const degree=(map,node)=>map.edges.filter(e=>e.startNodeId===node.id||e.endNodeId===node.id).length;

test('two arcs sharing both ends reload, a reversed duplicate does not',()=>{
  const a=p(-20,0),b=p(20,0);
  const m=road(road(city(),a,b,'small',.5),b,a,'small',.5);
  assert.ok(valid(m));
  const e=m.edges.find(e=>e.controlPoints),c=e.controlPoints;
  const reversed={...e,id:999,startNodeId:e.endNodeId,endNodeId:e.startNodeId,
    controlPoints:{c1x:c.c2x,c1y:c.c2y,c2x:c.c1x,c2y:c.c1y}};
  assert.equal(valid({...m,edges:[...m.edges,reversed]}),false);
});

test('a second tap retains its anchor even after crossing the drag threshold',()=>{
  const src=readFileSync(new URL('../play/city.js',import.meta.url),'utf8');
  const handlers=src.slice(src.indexOf('canvas.onpointerdown=e=>'),src.indexOf('canvas.onpointerleave='));
  const map=road(road(city(),p(-20,0),p(20,0)),p(-20,10),p(20,10));
  const world=(x,y)=>p((x-100)/10,(y-100)/10);
  const noop=()=>{};
  for(const pointerType of ['touch','mouse'])for(const drift of [0,4,5,6,12]){
    const canvas={setPointerCapture:noop};
    let plan;
    const ctx={canvas,pointers:new Map(),world,onIsland,followF1:noop,clearSignalHover:noop,gesture:noop,
      sound:noop,labStartLevel:0,labBend:0,roadLab:false,anchor:null,hint:{},building:true,ready:true,
      staged:null,confirmation:null,movePick:false,decorTool:'',decorMoving:false,skipping:false,lotMode:false,
      lotDrag:null,decorDrag:null,pickStreet:q=>snapStreet(map,q),target:(x,y)=>snapStreet(map,world(x,y)),
      performance,requestConstruction(end){plan=planStreet(map,ctx.anchor,end,'large');return !!plan.map;}};
    vm.runInNewContext(handlers,ctx);
    const action=(k,y)=>canvas['onpointer'+k]({button:0,pointerId:1,pointerType,clientX:100,clientY:y,buttons:1});
    action('down',100);action('up',100);action('down',200);action('move',200+drift);action('up',200+drift);
    assert.ok(plan?.map);
    assert.equal(plan.start.y,120);
    assert.equal(plan.end.y,130);
  }
});

test('short valid large T links snap to the chosen position',()=>{
  const m=road(road(city(),p(-20,0),p(20,0)),p(0,0),p(0,-12));
  for(const x of [3.88,3.90,4,4.05,4.0625,4.1]){
    const q=road(m,p(x,0),p(x,12));
    assert.equal(degree(q,at(q,x,0)),3);
    assert.ok(valid(q));
  }
});

test('removing a side street restores the diagonal and one-way host',()=>{
  for(const type of ['large','oneway'])for(const angle of [0,.55,2.7]){
    const c=Math.cos(angle),s=Math.sin(angle),pt=(x,y)=>p(c*x-s*y,c*y+s*x);
    const m=road(road(city(),pt(-20,0),pt(20,0),type),pt(0,0),pt(0,15));
    const after=planDemolition(m,pt(0,10)).map;
    assert.ok(!at(after,0,0));
    const q=road(after,pt(2,0),pt(2,15));
    assert.equal(degree(q,at(q,2*c,2*s)),3);
  }
});

test('curved building entrance and exit stay bound across a T',()=>{
  for(const bend of [-.5,.3]){
    const s=Math.sign(bend),y=25*bend;
    const m=road(city(),p(-25,0),p(25,0),'large',bend);
    const built=planBuilding(m,'factory_large',p(0,y+s*9)).map;
    const q=road(built,p(0,y),p(0,-20*s),'medium'),lot=q.lots[0];
    assert.ok(valid(q));
    assert.ok(lot.labGates.exitEdge&&lot.labGates.exitEdge!==lot.edge);
    const net=createRoadNetwork(),op=lotPortal(lot);
    for(const n of q.nodes)addNode(net,n.x,n.y,0,null,n.id);
    for(const e of q.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints,e.id);
    addBuildingPortal(net,lot.id,op.x,op.y,0,lot.id,op.access);
    rebuildNetwork(net);
    const portal=net.portals.get(lot.id);
    assert.equal(net.edgeGroups[portal.entryGroupId].edgeId,lot.edge);
    assert.equal(net.edgeGroups[portal.exitGroupId].edgeId,lot.labGates.exitEdge);
  }
});

test('regular five- and six-arm junctions stay centered in either build order',()=>{
  for(const order of [[0,1,2,3,4],[0,2,4,1,3],[0,1,2,3,4,5],[0,3,1,4,2,5]]){
    let m=city();
    for(const i of order){
      const t=i*2*Math.PI/order.length;
      m=road(m,p(0,0),p(20*Math.cos(t),20*Math.sin(t)),'medium');
    }
    assert.equal(degree(m,at(m,0,0)),order.length);
  }
});

test('either ramp endpoint can join the middle of a level road in Road Lab',()=>{
  const m=road({...city(),roadLab:true},p(-20,0),p(20,0));
  const a=snapLabRoad(m,p(0,0),0),b=snapLabRoad(m,p(0,20),5);
  for(const [from,to] of [[a,b],[b,a]]){
    const q=planLabElevatedRoad(m,from,to,'large',from.elevation?1:0,to.elevation?1:0).map;
    assert.equal(degree(q,at(q,0,0)),3);
  }
});

test('right-angle crossings allow room for the inward curb at a curve apex',()=>{
  for(const bend of [-.5,.5])for(const type of ['small','medium','large','oneway']){
    const m=road(city(),p(-20,0),p(20,0),type,bend);
    const q=road(m,p(0,-25),p(0,25));
    assert.equal(degree(q,at(q,0,20*bend)),4);
    assert.ok(valid(q));
  }
});

test('rejected drags get native road surfaces without changing the city or planner',()=>{
  const m=city(),before=structuredClone(m),curves=new Map();
  for(const [bend,type,n] of [[0,'large',1],[.5,'medium',1],[2,'oneway',4]]){
    const a=p(0,0),b=p(bend?5:2,0);
    const draft=blockedRoadPreview(m,curves,a,b,type,bend);
    assert.equal(draft.surface.edges.length,m.edges.length+n);
    for(const edge of draft.surface.edges.slice(-n)){
      assert.equal(edge.roadType,type);
      assert.ok(draft.curves.get(edge.id).length>0);
      assert.equal(!!edge.controlPoints,!!bend);
    }
    assert.equal(draft.ops,undefined);
    assert.equal(draft.map,undefined);
    assert.deepEqual(m,before);
    assert.equal(curves.size,0);
  }
});
