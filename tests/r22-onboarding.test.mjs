import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {starterCity,planSnappedRoad,planLabRoad} from '../play/roads.js';
import {newLedger,quote,purchase} from '../play/city-rules.js';
import {snapStreet,planStreet} from '../play/road-drag.js';
import {planBuilding} from '../play/buildings.js';
import {lessonTarget} from '../sm1/lesson-targets.js';
import {LESSON_STEPS,lessonStage,lessonBaseline,practiceCompleted} from '../sm1/lesson.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('R22 onboarding offers language then optional lesson before engine startup, only on first onboarding',async()=>{
 const old=globalThis.window;globalThis.window={};try{const {needsOnboarding}=await import('../sm1/onboarding.js');assert.equal(needsOnboarding(null,'en'),true);assert.equal(needsOnboarding('done','th'),false);assert.equal(needsOnboarding('done','en'),false);assert.equal(needsOnboarding('done',null),true);assert.match(read('sm1/onboarding.js'),/await chooseLanguage\(\);const lesson=await askTutorial\(selected\)/);assert.match(read('sm1/start.js'),/await onboard\(\)/);assert.match(read('sm1/start.js'),/if\(lesson\)game.startOnboardingLesson\(\)/);}finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});
test('R22 guide uses actual valid road and home/factory construction locations; never alters the city',()=>{
 let map=starterCity();const d=newLedger(map),before=JSON.stringify(map),money=d.money;
 const road=lessonTarget(map,d,'road');assert.ok(road);const [a,b]=road.points,p=planSnappedRoad(map,a,b,'medium');assert.ok(!p.error);assert.ok(!quote({road:{a:p.start||a,b:p.end||b,type:'medium',length:p.addedLength}},d).error);assert.equal(JSON.stringify(map),before);assert.equal(d.money,money);
 map=p.map;for(const k of ['home_starter','factory_starter']){const mark=lessonTarget(map,d,k);assert.ok(mark);const p=planBuilding(map,k,mark.points[0]);assert.ok(p.lot&&!p.error);assert.deepEqual(mark.rect,p.rect);assert.ok(!quote({lot:p.lot},d).error);purchase(d,{lot:p.lot});map=p.map;}
 assert.ok(lessonTarget(map,d,'junction'));d.money=0;assert.equal(lessonTarget(map,d,'home_starter'),null);
});
test('R22 auto progression waits for actual new construction, not existing buildings or clicks',()=>{
 const map=starterCity(),step=LESSON_STEPS.find(s=>s.kind==='road'),base=lessonBaseline(map);assert.equal(practiceCompleted(step,base,{map}),false);const r=lessonTarget(map,newLedger(map),'road'),m=planSnappedRoad(map,...r.points,'medium').map;assert.equal(practiceCompleted(step,base,{map:m}),true);assert.equal(practiceCompleted(step,lessonBaseline(m),{map:m}),false);
 const home=LESSON_STEPS.find(s=>s.kind==='home'),d=newLedger(m),p=planBuilding(m,'home_starter',lessonTarget(m,d,'home_starter').points[0]);assert.equal(practiceCompleted(home,lessonBaseline(m),{map:p.map}),true);
 assert.equal(lessonStage(home,{tool:'home_starter'}).world,'home_starter');assert.ok(lessonStage(home,{tool:'hand',build:true}).selectors.some(s=>s.includes('data-build-kind')));
});
test('R22 guide is bilingual, nonblocking and cleans up timer/marker/engine hook',async()=>{
 const previous=globalThis.window;
 globalThis.window={SMCityLanguage:{get:()=> 'en'}};
 try{
  for(const s of LESSON_STEPS){
   assert.ok(s.titleEn&&s.messageEn);
   for(const t of [s.titleEn,s.messageEn,...['hand','medium','home_starter'].map(tool=>lessonStage(s,{tool,build:true}).hint)])
    assert.doesNotMatch(t,/[ก-๛]/,t);
  }
  const l=read('sm1/lesson.js');assert.match(l,/clearInterval\(timer\)/);assert.match(l,/overlay.remove\(\)/);assert.match(l,/stop.draw=null/);assert.match(read('play/city.js'),/if\(office.tutorialActive\)office.drawTutorial/);assert.match(read('sm1/onboarding.css'),/prefers-reduced-motion/);}finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('R23 tutorial places factory next to the suggested home on the same local road, with no arterial fallback',()=>{
 let m=starterCity();const d=newLedger(m);const r=lessonTarget(m,d,'road');m=planSnappedRoad(m,...r.points,'medium').map;
 const h=planBuilding(m,'home_starter',lessonTarget(m,d,'home_starter').points[0]);assert.ok(h.lot);
 const f=planBuilding(h.map,'factory_starter',lessonTarget(h.map,d,'factory_starter').points[0]);assert.ok(f.lot);
 assert.equal(f.lot.edge,h.lot.edge);assert.equal(f.lot.angle,h.lot.angle);assert.notEqual(m.edges.find(e=>e.id===f.lot.edge).roadType,'large');
 assert.equal(Math.hypot(f.lot.x-h.lot.x,f.lot.y-h.lot.y),3);
 assert.equal(lessonTarget(m,d,'factory_starter'),null);
});
test('R23 language first screen, automatic starter fleet and empty hand are wired to existing UI',()=>{
 const html=read('index.html');assert.match(html,/id="handTool"[^>]*>[\s\S]*?<\/button><span id="day">/);
 assert.match(read('sm1/ui.js'),/\$\('handTool'\)\.onclick=deselect/);assert.match(read('sm1/tech-store.js'),/data-f1-driver/);assert.match(read('sm1/ui.js'),/api\.followF1\(id\)/);
 assert.match(read('sm1/i18n.js'),/class="language-options"/);assert.match(read('sm1/i18n.js'),/data-lang="th"/);assert.match(read('sm1/i18n.js'),/data-lang="en"/);
 assert.equal(LESSON_STEPS.find(s=>s.kind==='junction').reward,'ai');assert.ok(LESSON_STEPS.some(s=>s.message.includes('ติดตาม')&&s.selectors?.some(x=>x.includes('vehicleUpgrade'))));assert.ok(!LESSON_STEPS.some(s=>s.reward==='fleet'));
});

test('R44.21 one long road and all ten buildings can be confirmed in sequence',()=>{
 for(const locate of [false,true]){
  let map={...starterCity(),freeRoads:true},center={x:195,y:48},count=0;
  const data=newLedger(map);
  for(const step of LESSON_STEPS){
   const kind=step.building||(step.kind==='road'?'road':null);
   if(!kind)continue;
   const base=lessonBaseline(map),before=JSON.stringify(map),funds=data.money;
   const target=lessonTarget(map,data,kind,center);
   assert.ok(target,kind);
   assert.equal(JSON.stringify(map),before);
   assert.equal(data.money,funds);
   const [p,q]=target.points;
   let plan,action;
   if(kind==='road'){
    const a=snapStreet(map,p),b=snapStreet(map,q);
    plan=planStreet(map,a,b,'medium');
    assert.ok(plan.addedLength>=45);
    action={road:{a,b,type:'medium',bend:0,length:plan.addedLength}};
   }else{
    plan=planBuilding(map,kind,p);
    assert.equal(target.corners.length,4);
    action={lot:plan.lot};
   }
   assert.ok(!plan.error,plan.error);
   const receipt=purchase(data,action);
   assert.ok(!receipt.error,receipt.error);
   map=plan.map;
   assert.ok(practiceCompleted(step,base,{map}),kind);
   if(locate)center=q?{x:(p.x+q.x)/2,y:(p.y+q.y)/2}:p;
   count++;
  }
  assert.equal(count,11);
  assert.equal(map.lots.length,10);
 }
});
test('R44.20 corrects road modes and ignores a split caused by a small road',()=>{
 const step=LESSON_STEPS.find(s=>s.kind==='road');
 assert.equal(lessonStage(step,{build:false,tool:'hand'}).selectors[0],'#hudBuild');
 assert.equal(lessonStage(step,{build:true,tool:'medium',bend:.3}).selectors[0],'#lab-road-free');
 assert.equal(lessonStage(step,{build:true,tool:'medium',oneWay:true}).selectors[0],'#lab-road-two');
 const start={...starterCity(),freeRoads:true};
 const map=planLabRoad(start,{x:195,y:48},{x:165,y:48},'medium').map;
 const cut=planLabRoad(map,{x:180,y:48},{x:180,y:30},'small');
 assert.ok(!cut.error,cut.error);
 assert.equal(practiceCompleted(step,lessonBaseline(map),{map:cut.map}),false);
});
