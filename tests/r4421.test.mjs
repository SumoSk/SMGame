import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabCurve,edgeCurve} from '../play/roads.js';
import {evalCurve} from '../core/math-curves.js';
import {residentFlow} from '../play/resident-flow.js';
import {snapStreet,planStreet,joinAngle} from '../play/road-drag.js';
import {newLedger,quote} from '../play/city-rules.js';
import {LESSON_STEPS,lessonStage} from '../sm1/lesson.js';
import {lessonTarget} from '../sm1/lesson-targets.js';
import {validateCitySave} from '../play/local-save.js';
const ground=()=>({...starterCity(),freeRoads:true});
test('drag either way from the curb, the middle and the last three tiles',()=>{
 const map=ground(),initial=structuredClone(map),data=newLedger(map);
 for(const y of [32.5,46,48,50.4,51.99,52,52.2,52.95,53,54.25,55]){
  for(const x of [192.9,195,197.1]){
   const a=snapStreet(map,{x,y}),b=snapStreet(map,{x:165,y:48});
   assert.equal(a.x,195);
   for(const [from,to] of [[a,b],[b,a]]){
    const p=planStreet(map,from,to,'medium');
    assert.ok(p.map,p.error);
    const cost=quote({road:{a:p.start,b:p.end,bend:0,type:'medium',length:p.addedLength}},data);
    assert.ok(cost.cost>0,cost.error);
    assert.ok(validateCitySave({version:2,seconds:0,speed:1,map:p.map,camera:{center:{x:195,y:55},scale:1,yaw:0,tilt:.7}}));
   }
  }
 }
 assert.deepEqual(map,initial);
 assert.ok(planStreet(map,{x:195,y:15},{x:170,y:30},'medium').error);
 assert.ok(planStreet(map,{x:195,y:30},{x:195,y:45},'medium').error);
});
test('angle uses the host tangent, including a curve, and is absent on empty land',()=>{
 const map=ground(),a=map.nodes[1],p={x:195,y:36};
 assert.equal(joinAngle(map,a,{x:195,y:75}),0);
 assert.equal(joinAngle(map,p,{x:165,y:36}),90);
 assert.equal(joinAngle(map,p,{x:180,y:51}),45);
 assert.equal(joinAngle(map,{x:160,y:42},p),null);
 const curvePlan=planLabCurve(map,a,{x:224,y:75},'medium',.25);
 const host=curvePlan.map,edge=host.edges.find(e=>e.controlPoints);
 const c=edgeCurve(edge,a,host.nodes.find(n=>n.id===edge.endNodeId));
 const t=evalCurve(c,c.length/2,{}),start=snapStreet(host,t);
 const end={x:start.x-t.dy*16,y:start.y+t.dx*16};
 assert.equal(joinAngle(host,start,end),90);
 assert.ok(planStreet(host,start,end,'small').map);
});
test('a single long road leads to utility tools before housing',()=>{
 assert.equal(LESSON_STEPS.filter(s=>s.kind==='road').length,1);
 const first=LESSON_STEPS.filter(s=>s.building).slice(0,3);
 assert.deepEqual(first.map(s=>s.building),['power_starter','waste_starter','water_starter']);
 for(const s of first){
  assert.ok(lessonStage(s,{build:true,tool:'hand'}).selectors.includes('#subcategories [data-category="utility"]'));
  assert.match(s.message,/13/);
 }
 const m=ground(),d=newLedger(m);
 const [a,b]=lessonTarget(m,d,'road').points;
 assert.equal(Math.hypot(a.x-b.x,a.y-b.y),50);
});
test('hourly arrivals and departures persist, expire independently and survive the day cutoff',()=>{
 const d={now:1798},f=residentFlow(d);
 assert.deepEqual(f.read(),{entered:0,left:0});
 f.record('entered');f.record('entered');d.now=1801;f.record('left');
 const saved=structuredClone(d),restored=residentFlow(saved);
 assert.deepEqual(restored.read(),{entered:2,left:1});
 saved.now=1858;assert.deepEqual(restored.read(),{entered:0,left:1});
 saved.now+=1440;assert.deepEqual(restored.read(),{entered:0,left:0});
 for(let i=0;i<500;i++){saved.now++;restored.record('entered');}
 assert.equal(saved.residentMinutes.length,60);
 assert.deepEqual(restored.read(),{entered:60,left:0});
});
