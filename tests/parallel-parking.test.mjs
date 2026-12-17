import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createLiveParking} from '../core/live-parking.js';
import {gates} from '../core/plots.js';
import {CATALOG} from '../core/catalog.js';

// Independent audit uses the actual .56 x .30 body, not the dispatch guard's
// larger reserved margin. Check every fixed simulation step.
function overlaps(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,ac=Math.cos(a.angle),as=Math.sin(a.angle),bc=Math.cos(b.angle),bs=Math.sin(b.angle);
 const d=Math.abs(ac*bc+as*bs),c=Math.abs(ac*bs-as*bc),l=.28,w=.15;
 return Math.abs(dx*ac+dy*as)<l+l*d+w*c-.001&&Math.abs(-dx*as+dy*ac)<w+l*c+w*d-.001&&
 Math.abs(dx*bc+dy*bs)<l+l*d+w*c-.001&&Math.abs(-dx*bs+dy*bc)<w+l*c+w*d-.001;
}
function run(home,office,n,seconds,daily=false,sameSide=false){
 const intel=createLiveIntelligence(),parking=createLiveParking(intel),rt=createCoreRuntime([intel,parking.plugin]);
 const edit=ops=>rt.handleMessage({type:'editBatch',ops},()=>{});
 edit([{op:'addNode',id:1,x:0,y:0},{op:'addNode',id:2,x:120,y:0},{op:'addEdge',id:1,startNodeId:1,endNodeId:2,roadType:sameSide?'large':'medium'}]);
 parking.setCommute(false,true);
 let id=0;
 for(const [key,x,side] of [[home,20,-1],[office,75,sameSide?-1:1],['restaurant_large',45,-1],['park_large',100,1]]){
  const t=CATALOG[key],angle=side<0?0:Math.PI,y=side*(2+t.plotHeight/2);
  const l={id:++id,key,x,y,angle,edge:1,capacity:t.parkingCapacity,parked:id===1?n:0};
  const g=gates(l),d=sameSide?.15:.74,dx=-Math.sin(angle)*d,dy=Math.cos(angle)*d;
  edit([{op:'addPortal',id:l.id,buildingId:l.id,x:g.entry.x+dx,y:g.entry.y+dy,access:{exit:{x:g.exit.x+dx,y:g.exit.y+dy},edge:1}}]);
  assert.ok(rt.getNet().portals.get(id).entryLaneId>=0);parking.add(l);
 }
 if(daily)parking.setCommute(true,true);else assert.equal(parking.dispatch(n,1,2),n);
 let peak=0,last,firstParallel=-1,firstMerge=-1,peakIn=0;const admitted=[],seen=new Map();
 for(let i=0;i<seconds*30;i++){
  rt.handleMessage({type:'step',steps:1,simDt:1/30},msg=>{if(msg.type==='frame'){if(msg.count&&firstMerge<0)firstMerge=i;last=msg;rt.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{});}});
  for(const f of parking.lots.values()){peak=Math.max(peak,f.movingSlots.length);let ins=0;for(const slot of f.movingSlots){const p=parking.mgr.lotPhase[slot];if(p===2||p===3)ins++;}peakIn=Math.max(peakIn,ins);}
  for(const t of parking.trips.values())if(seen.get(t.agent)!==t.state){seen.set(t.agent,t.state);if(t.state==='parking'&&t.to===2)admitted.push(i/30);}
  if(peak>1&&firstParallel<0)firstParallel=i;
  const moving=parking.moving();
  for(let j=0;j<moving.length;j++)for(let k=j+1;k<moving.length;k++)if(moving[j].facility===moving[k].facility)
   assert.ok(!overlaps(moving[j],moving[k]),'overlap at step '+i);
  if(!daily&&i%30===0&&parking.snapshot({}).arrived===n)break;
 }
 const s=parking.snapshot(last||{});
 assert.ok(peak>1&&peak<=6);if(!daily)assert.ok(firstParallel>=0&&firstParallel<firstMerge);
 assert.equal(s.evicted,0);assert.equal(s.lost,0);assert.equal(s.accounting.invalidLots,0);
 assert.equal(s.accounting.activeTrips,0);assert.equal(s.parked,n);assert.equal(s.issued,s.arrived);
 if(daily){assert.equal(s.returned,n);assert.equal(parking.lots.get(1).occupiedCount,n);assert.equal(parking.rests.size,0);}else{assert.equal(s.arrived,n);assert.ok(peakIn>1);}
 if(sameSide)assert.ok((admitted.at(-1)-admitted[0])/(admitted.length-1)<3);
}
test('compact six-bay lot releases multiple cars without waiting for road merge',()=>run('home_starter','office_small',6,160));
test('large home completes twenty departures with no moving-car overlaps',()=>run('home_large','office_large',20,600));
test('tower parking completes forty departures with no moving-car overlaps',()=>run('home_mahanakhon','office_large',40,800));
test('daily routine returns every resident car to its home with parallel exits',()=>run('home_starter','office_small',6,1000,true));

test('eight-lane forty-car arrival burst keeps average admission interval under three seconds',()=>run('home_mahanakhon','office_large',40,800,false,true));
test('local city save round trip preserves building and camera and rejects corrupt data',async()=>{
 const {writeCitySave,readCitySave}=await import('../play/local-save.js');let stored=null;const storage={setItem(k,v){stored=v;},getItem(){return stored;}};
 const data={map:{roadStyle:'smcity',nodes:[{id:1,x:195,y:-8},{id:2,x:195,y:55}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'large'}],lots:[{id:1,key:'home_starter',x:199.5,y:34.5,angle:Math.PI/2,edge:1,capacity:6,parked:6,frontageGap:.2,portalGap:.35}]},camera:{center:{x:195,y:34},scale:20,yaw:.2,tilt:.7},seconds:445,speed:5};
 writeCitySave(data,storage);const loaded=readCitySave(storage);assert.deepEqual(loaded.map,data.map);assert.deepEqual(loaded.camera,data.camera);assert.equal(loaded.seconds,445);assert.equal(loaded.speed,5);stored='bad';assert.equal(readCitySave(storage),null);
});
