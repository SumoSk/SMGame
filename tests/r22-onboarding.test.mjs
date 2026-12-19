import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {starterCity,planSnappedRoad} from '../play/roads.js';
import {newLedger,quote,purchase} from '../play/city-rules.js';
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
 assert.equal(lessonStage(home,{tool:'home_starter'}).world,'home_starter');assert.ok(lessonStage(home,{tool:'hand'}).selectors.some(s=>s.includes('data-build-kind')));
});
test('R22 guide is bilingual, nonblocking and cleans up timer/marker/engine hook',async()=>{
 globalThis.window={};try{const {englishText}=await import('../sm1/i18n.js');for(const s of LESSON_STEPS)for(const t of [s.title,s.message,lessonStage(s,{tool:'hand'}).hint,lessonStage(s,{tool:'medium'}).hint,lessonStage(s,{tool:'home_starter'}).hint])assert.doesNotMatch(englishText(t),/[\u0e01-\u0e3a\u0e40-\u0e4e]/,t);const l=read('sm1/lesson.js');assert.match(l,/clearInterval\(timer\)/);assert.match(l,/overlay.remove\(\)/);assert.match(l,/stop.draw=null/);assert.match(read('play/city.js'),/if\(office.tutorialActive\)office.drawTutorial/);assert.match(read('sm1/onboarding.css'),/prefers-reduced-motion/);}finally{delete globalThis.window;}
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
 assert.match(read('sm1/ui.js'),/\$\('handTool'\)\.onclick=deselect/);assert.match(read('sm1/ui.js'),/data-f1-driver/);
 assert.match(read('sm1/i18n.js'),/class="language-options"/);assert.match(read('sm1/i18n.js'),/data-lang="th"/);assert.match(read('sm1/i18n.js'),/data-lang="en"/);
 assert.equal(LESSON_STEPS.find(s=>s.kind==='junction').reward,'ai');assert.ok(LESSON_STEPS.some(s=>s.message.includes('ติดตาม')&&s.selector?.includes('vehicleUpgrade')));assert.ok(!LESSON_STEPS.some(s=>s.reward==='fleet'));
});
