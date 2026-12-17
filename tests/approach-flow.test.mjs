import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAudit} from '../render/diagnostics.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createLiveParking} from '../core/live-parking.js';
import {PATH_STATE} from '../core/traffic-kernel.js';
import {CATALOG} from '../core/catalog.js';
import {halfRoad} from '../core/plots.js';
import {lotPortal} from '../play/lot-access.js';
function build(roadType='large',len=60){
 const intel=createLiveIntelligence(),p=createLiveParking(intel),r=createCoreRuntime([intel,p.plugin]),s=r.soa;
 const edit=ops=>r.handleMessage({type:'editBatch',ops},()=>{});
 const ops=[{op:'addNode',id:1,x:0,y:0}];
 [[-len,0],[len,0],[0,len],[0,-len]].forEach(([x,y],k)=>{const id=k+2;ops.push({op:'addNode',id,x,y},{op:'addEdge',id:k+1,roadType,startNodeId:k===0?id:1,endNodeId:k===0?1:id});});
 edit(ops);p.setCommute(false,true);
 function add(key,edge,dist,parked=0,back=false){
 const t=CATALOG[key],row=Math.ceil(halfRoad(roadType)+.14),a=[0,0,0,Math.PI/2,-Math.PI/2][edge]+(back?Math.PI:0),id=p.lots.size+1,d=dist*(edge===1?-1:1)*(back?-1:1);
 const l={id,key,x:d*Math.cos(a)+(row+t.plotHeight/2)*Math.sin(a),y:d*Math.sin(a)-(row+t.plotHeight/2)*Math.cos(a),edge,angle:a,capacity:t.parkingCapacity,parked,frontageGap:row-halfRoad(roadType),portalGap:.35};
 edit([lotPortal(l)]);p.add(l);return id;
 }
 function step(){r.handleMessage({type:'step',steps:1,simDt:1/30},m=>{if(m.type==='frame')r.handleMessage({type:'returnBuffer',buffer:m.buffer},()=>{});});}
 return {intel,p,r,s,add,step,get n(){return r.getNet()}};
}

function observe(b,seconds,count,checkGeometry=false){
 const {r,s,p,step,n}=b;
 let peak=0,miss=0,caps=0,t=0;
 const audit=makeAudit(),cap=r.hooks.limitPosition;
 r.hooks.limitPosition=(i,x)=>{
  const y=cap(i,x),dest=n.portals.get(s.toPortalId[i]);
  if(y<x && s.laneId[i]===dest.entryLaneId && Math.abs(dest.entryS-s.s[i])<1.6)caps++;
  return y;
 };
 for(;t<seconds*30&&p.trips.size;t++){
  step();
  if(checkGeometry){
   const a=audit(r,t/30,true);
   assert.equal(a.gap+a.invalid+a.links+a.overlaps+a.conflicts,0,'occupancy at step '+t);
  }
  for(let i=0;i<s.highWater;i++)if(s.active[i]){
   peak=Math.max(peak,s.waitSeconds[i]);
   if(s.pathState[i]===PATH_STATE.PENDING && s.groupPathIdx[i]===s.groupPaths[i].length-1)miss++;
  }
 }
 const q=p.snapshot({});
 assert.equal(q.issued,count);assert.equal(q.arrived,count);
 assert.equal(q.evicted+q.lost+q.arrivalWrong+q.arrivalChanging+q.arrivalOffset+q.accounting.invalidLots,0);
 assert.equal(q.accounting.activeTrips,0);
 return {peak,miss,caps,seconds:t/30,q};
}
function cross(src,dst,arm,count=1){
 const b=build();b.add('home_starter',1,src,count);b.add('shop_starter',arm,dst);
 for(const j of b.n.junctions)j.mode='none';
 assert.equal(b.p.dispatch(count,1,2),count);
 return observe(b,55,count,true);
}
test('short exit chooses a reachable turn without waiting six seconds',()=>{
 const trip=cross(5.5,20.5,3);
 assert.ok(trip.peak<.1);assert.equal(trip.miss,0);
});
test('short arrival after a right turn uses a reachable portal on the first approach',()=>{
 for(const d of [4.5,8.5,10.5]){
  const trip=cross(20.5,d,3,6);
  assert.equal(trip.miss,0);assert.ok(trip.peak<.2);
  if(d>=8.5)assert.ok(trip.seconds<25,'do not detour if three merges fit');
 }
});
test('braking begins before leaving the intersection for an immediate curb entrance',()=>{
 const trip=cross(20.5,4.5,2);
 assert.equal(trip.q.arrivalFast,0);assert.equal(trip.miss,0);
});
for(const type of ['small','medium','large'])test('60 arrivals without an abrupt driveway cap on '+type,()=>{
 const b=build(type,145);
 for(let i=0;i<6;i++)b.add('home_large',1,130-11*i,10);
 b.add('office_large',1,60);b.add('mall_large',1,38);
 for(let i=1;i<=6;i++)assert.equal(b.p.dispatch(10,i,7),10);
 const trip=observe(b,240,60);
 assert.equal(trip.caps,0);assert.equal(trip.miss,0);
});
test('continuous departures leave room for concurrent arrivals',()=>{
 const b=build('large',125);
 b.add('home_mahanakhon',1,99,25);b.add('office_large',1,70,25);b.add('office_large',1,35);
 b.p.dispatch(25,2,3);b.p.dispatch(25,1,2);
 const trip=observe(b,150,50,true);assert.ok(trip.peak<3);
});

test('restoring a busy lot rebuilds pending departures and entrance holds',()=>{
 const b=build('large',125);
 b.add('home_mahanakhon',1,99,25);b.add('office_large',1,70,25);b.add('office_large',1,35);
 b.p.dispatch(25,2,3);b.p.dispatch(25,1,2);
 for(let i=0;i<500;i++)b.step();
 const save=structuredClone({traffic:b.r.captureTraffic(),parking:b.p.capture(),intel:b.intel.capture()});
 const resumed=build('large',125);
 resumed.r.restoreTraffic(save.traffic);resumed.intel.restore(save.intel);resumed.p.restore(save.parking);
 const trip=observe(resumed,150,50);
 assert.equal(trip.q.parked,50);
});
