import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../core/catalog.js';
import { planForDay, profile, SERVICE_STAY, SERVICE_HOURS } from '../play/lifestyle.js';
import { retiredKind, newLedger, quote, quota } from '../play/city-rules.js';
import { starterCity, planRoad } from '../play/roads.js';
import { planBuilding } from '../play/buildings.js';
const retired=['hotel','office','shop','casino'];
test('retired catalog entries are blocked by authoritative gameplay quote, including moving',()=>{
 const d=newLedger(starterCity());
 for(const t of Object.values(CATALOG).filter(t=>retired.includes(t.kind))){
  assert.ok(retiredKind(t.kind));assert.equal(quota(t.key,d).remaining,0);
  assert.ok(quote({lot:{key:t.key}},d).error);assert.ok(quote({move:{key:t.key}},d).error);
 }
});
test('all active job types and traits have finite schedules without retired destinations',()=>{
 const keys=['factory_starter','restaurant_starter','mall_starter','park_starter','pub_starter','office_starter','hotel_starter','shop_starter','casino_starter',null];
 for(const key of keys)for(let id=1;id<=32;id++)for(let day=0;day<7;day++){
  const c={id,profile:profile(id),job:key?{key}:null,workId:key?2:null,slot:id%3};
  const plan=planForDay(c,day);
  for(const a of plan.steps){assert.ok(!retired.includes(a.kind),a.kind);assert.ok(Number.isFinite(a.at));assert.ok(Number.isFinite(a.deadline));if(a.kind!=='home'&&a.kind!=='work')assert.ok(SERVICE_STAY[a.kind]&&SERVICE_HOURS[a.kind]);}
 }
});
test('invalid building position and unknown moving ID do not mutate map',()=>{
 const m=starterCity(),copy=structuredClone(m);
 assert.ok(planBuilding(m,'home_starter',{x:NaN,y:45}).error);
 assert.ok(planBuilding(m,'home_starter',{x:198,y:45},undefined,{id:999,key:'home_starter'}).error);
 assert.deepEqual(m,copy);
});
test('build and move preserve identity and reject overlap',()=>{
 let m=planRoad(starterCity(),{x:195,y:55},{x:228,y:55},'medium').map;
 const built=planBuilding(m,'home_starter',{x:202,y:51});assert.ok(built.lot,built.error);m=built.map;
 const collision=planBuilding(m,'home_starter',{x:202,y:51});assert.ok(collision.error);
 const moved=planBuilding(m,'home_starter',{x:215,y:51},undefined,built.lot);assert.ok(moved.lot,moved.error);
 assert.equal(moved.lot.id,built.lot.id);assert.equal(moved.map.lots.length,1);assert.equal(m.lots[0].x,built.lot.x);
});
