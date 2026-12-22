import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleTrafficHeat,trafficColor} from '../play/traffic-heat.js';
import {PHASE,CAR_LENGTH,CAR_MIN_GAP} from '../core/traffic-kernel.js?v=restore374v1';
import {LESSON_STEPS,lessonStage} from '../sm1/lesson.js';
test('heat reads live edge traffic, ignores inactive cars and connectors; SM1 color boundaries',()=>{
 const net={edges:new Map([[5,{id:5}],[9,{id:9}]]),edgeGroups:[{edgeId:5},{edgeId:9}],lanes:[{groupId:0,length:10},{groupId:1,length:20},{groupId:-1,length:2}]};
 const s={highWater:4,active:[1,1,0,1],phase:[PHASE.DRIVING,PHASE.DRIVING,PHASE.DRIVING,PHASE.DRIVING],laneId:[0,2,1,1],waitSeconds:[5,7,99,0]};
 const snapshot=JSON.stringify(s);assert.deepEqual(sampleTrafficHeat(net,s),[{id:5,color:'#363b38',cars:1},{id:9,color:trafficColor(0,(CAR_LENGTH+CAR_MIN_GAP)/20),cars:1}]);assert.equal(JSON.stringify(s),snapshot);
 assert.equal(trafficColor(0,.8),'#edaa51');assert.equal(trafficColor(0,.5),'#dbce68');assert.equal(trafficColor(2,0),'#e36351');assert.equal(trafficColor(0,0),'#67ab76');
});
test('updated lesson uses available buildings and verifies road/home/factory practice without blocking progression',()=>{
 assert.deepEqual(LESSON_STEPS.map(s=>s.building).filter(Boolean),['power_starter','waste_starter','water_starter','home_starter','factory_starter','restaurant_starter','mall_starter','park_starter','pub_starter','home_large']);assert.doesNotMatch(JSON.stringify(LESSON_STEPS.filter(s=>s.building)),/โรงแรม|สำนักงาน|คาสิโน|ร้านค้า/);
 const road=LESSON_STEPS.find(s=>s.kind==='road'),home=LESSON_STEPS.find(s=>s.kind==='home'),work=LESSON_STEPS.find(s=>s.kind==='work');
 assert.equal(lessonStage(road,{tool:'medium',build:true}).world,'road');
 assert.equal(lessonStage(home,{tool:'home_starter',build:true}).world,'home_starter');
 assert.equal(lessonStage(work,{tool:'factory_starter',build:true}).world,'factory_starter');
 assert.match(LESSON_STEPS[0].message,/ซูม/);
 assert.ok(LESSON_STEPS.some(s=>s.selector==='#hudTrip'));
});
test('worker sends live road colors on toggle even while paused, stops on disable',async()=>{
 const {starterCity}=await import('../play/roads.js');const {mapOps}=await import('../render/scenarios.js');
 const messages=[];globalThis.self={postMessage:m=>messages.push(m)};
 try{
  await import('../play/city-worker.js');const map=starterCity();await self.onmessage({data:{type:'editBatch',initial:map,ops:mapOps(map)}});
  await self.onmessage({data:{type:'trafficHeat',visible:true}});assert.deepEqual(messages.at(-1),{type:'trafficHeat',edges:[{id:1,color:'#67ab76',cars:0}]});
  const n=messages.length;await self.onmessage({data:{type:'trafficHeat',visible:false}});assert.equal(messages.length,n);
 }finally{delete globalThis.self;}
});
