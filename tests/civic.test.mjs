import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {quota} from '../play/city-rules.js';
import {zoningError} from '../play/buildings.js';
import {civicSystem,trafficScore,wellbeing} from '../play/civic.js';
globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {campusMesh}=await import('../play/andaman-world.js');
delete globalThis.document;delete globalThis.Path2D;

const site=(id,key,x,occupants=0)=>({id,key,x,y:0,angle:0,occupants});
test('Six public buildings have finite meshes, two independent tiers and staff-only bays',()=>{
 const utilities=Object.values(CATALOG).filter(t=>t.utility);
 assert.equal(utilities.length,6);
 for(const t of utilities){
  assert.equal(quota(t.key,{quota:{}}).remaining,Infinity);
  assert.equal(lotSlots(t).length,t.jobs);
  assert.deepEqual([t.plotWidth,t.plotHeight,t.supply],t.starterTier?[3,3,150]:[11,13,1200]);
  for(let i=0;i<4;i++){
   const m=campusMesh(t.key,i);
   assert.ok(m.vertices.length&&m.indices.length&&m.vertices.every(Number.isFinite));
  }
 }
});
test('Housing clearances are symmetric at exact boundaries and follow rotated corners',()=>{
 const home=site(1,'home_starter',0);
 for(const k of ['power','waste','water']){
  const l=site(2,k+'_starter',CATALOG[k+'_starter'].clearance+3);
  assert.ok(!zoningError(home,[l]));
  l.angle=Math.PI/4;
  assert.ok(zoningError(home,[l]));assert.ok(zoningError(l,[home]));
  assert.ok(!zoningError(l,[l]));
 }
});
test('Happiness is smoothed and wealthy residents have no job penalty',()=>{
 assert.deepEqual([null,50,180,360,361].map(trafficScore),[0,10,0,-15,-25]);
 const c={day:{failedRoute:true},profile:{trait:3}};
 const points=wellbeing(c,{waterHours:24,powerHours:24,peak:3});
 assert.equal(points.work,0);assert.equal(points.traffic,-25);assert.equal(c.happiness,42);
});
test('Water needs coverage, blackouts rotate and trucks need routes in both directions',()=>{
 const a=site(1,'home_large',0,20),b=site(2,'home_mahanakhon',100,80);
 const sites=new Map([[1,a],[2,b]]),d={now:0},p={roadPath:()=>null};
 const app=civicSystem(d,sites,p,false);
 assert.equal(app.update(100).demand.power.deficit,50);
 d.now=1440;
 let v=app.update(100);
 assert.ok(v.flags.some(f=>f.waste));assert.ok(v.flags.some(f=>f.power));
 sites.set(3,site(3,'water_starter',300));sites.set(4,site(4,'power_starter',240));sites.set(5,site(5,'waste_starter',200));app.reset();
 v=app.update(100);assert.equal(v.demand.water.deficit,50);assert.ok(v.flags.every(f=>!f.power));assert.ok(v.flags.some(f=>f.waste));
 sites.get(3).x=120;p.roadPath=()=>({from:0,length:2,lanes:[]});app.reset();
 assert.equal(app.update(100).demand.water.deficit,0);
 d.now+=3;v=app.update(100);
 assert.ok(!v.flags.length);
});

test('R44.6 uses 13 cells on all six utilities and both sides of the boundary',()=>{
 for(const t of Object.values(CATALOG).filter(t=>t.utility)){
  assert.equal(t.clearance,13);
  const a=site(1,'home_starter',0),b=site(2,t.key,13+(3+t.plotWidth)/2);
  assert.ok(!zoningError(a,[b]));assert.ok(!zoningError(b,[a]));
  b.x-=.01;
  assert.ok(zoningError(a,[b]));assert.ok(zoningError(b,[a]));
 }
});
test('Mood colors match the heatmap and separate service problems from last-day points',async()=>{
 const {moodLevel,happinessPanel}=await import('../sm1/happiness.js');
 assert.deepEqual([0,44.9,45,74.9,75,100].map(n=>moodLevel(n).tier),['low','low','mid','mid','high','high']);
 const panel=happinessPanel({happiness:62,pop:60,flags:[{power:true}],reasons:[['water',-7],['park',3],['traffic',-10]]});
 assert.ok(panel.includes('ไฟฟ้า · 1 อาคาร')&&panel.includes('−7.0')&&panel.includes('+3.0'));
 assert.ok(panel.indexOf('การเดินทาง')<panel.indexOf('ประปา'));
});
test('all utility size pairs can share a boundary and three plants can line up on one street',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const {starterCity}=await import('../play/roads.js');
 const plants=Object.values(CATALOG).filter(t=>t.utility);
 assert.equal(plants.length,6);
 for(const a of plants)for(const b of plants){
  assert.ok(!zoningError(site(1,a.key,0),[site(2,b.key,(a.plotWidth+b.plotWidth)/2)]));
 }
 let map={...starterCity(),freeRoads:true};
 for(const [i,key] of ['power_starter','water_starter','waste_starter'].entries()){
  const plan=planBuilding(map,key,{x:199,y:36+3*i});
  assert.ok(plan.map,plan.error);
  if(i)assert.equal(plan.lot.y-map.lots.at(-1).y,3);
  map=plan.map;
 }
 assert.ok(planBuilding(map,'power_starter',{x:199,y:36}).error);
});

test('garbage trucks follow lanes every frame without changing the pickup clock',async()=>{
 const {buildStraightCurve}=await import('../core/math-curves.js');
 const lanes=[[0,0,4,0],[4,0,4,8]].map(coords=>{
  const curve=buildStraightCurve(...coords);return {curve,length:curve.length};
 });
 const sites=new Map([[1,site(1,'waste_starter',0)],[2,site(2,'home_starter',4,6)]]);
 const parking={roadPath:()=>({from:1,length:8,lanes})};
 for(const step of [1/30,1/3]){
  const d={now:0},c=civicSystem(d,sites,parking,false);
  c.update(6);
  const truck=c.state.fleet[0];truck.to=2;
  let prev=c.truckPoses()[0];
  assert.equal(prev.x,1);
  for(let i=1;i<=Math.round(5/step);i++){
   d.now=i*step;c.update(6);
   const saved=structuredClone(c.state),p=c.truckPoses()[0];
   assert.deepEqual(c.state,saved);
   assert.equal(p.id,prev.id);
   assert.ok(Math.abs(Math.hypot(p.x-prev.x,p.y-prev.y)-1.5*step)<1e-7);
   assert.deepEqual(c.truckPoses()[0],p);
   prev=p;
  }
  assert.equal(prev.x,4);assert.equal(prev.angle,Math.PI/2);
  d.now=5.8;
  assert.equal(c.truckPoses()[0].y,5);
  assert.equal(truck.from,1);
  d.now=6.1;c.update(6);
  assert.equal(truck.from,2);
 }
});

test('per-plot utility demand includes vacant homes and businesses and returns after removal',()=>{
 const lots=new Map(),c=civicSystem({now:0},lots,{},false);
 for(const t of Object.values(CATALOG)){
  for(const k of ['power','water','waste'])assert.ok(t.utility?t.usage[k]===0:Number.isInteger(t.usage[k])&&t.usage[k]>0,t.key);
  if(t.kind==='home')assert.equal(t.usage.power,t.residents);
 }
 lots.set(1,site(1,'home_starter',0));lots.set(2,site(2,'factory_starter',5));
 lots.set(3,site(3,'restaurant_starter',10));lots.set(4,site(4,'power_large',20));
 const read=pop=>Object.values(c.update(pop).demand).map(q=>q.waiting);
 assert.deepEqual(read(0),[22,22,24]);
 assert.equal(c.update(0).demand.power.capacity,1250);
 lots.get(1).occupants=6;assert.deepEqual(read(6),[22,22,24]);
 lots.delete(2);c.reset();assert.deepEqual(read(6),[10,14,14]);
 for(let i=5;i<10;i++)lots.set(i,site(i,'factory_large',i*15));
 c.reset();const v=c.update(6);
 assert.equal(v.demand.waste.deficit,414);
 assert.ok(v.flags.some(f=>f.water));assert.ok(!v.flags.some(f=>f.power));
});
