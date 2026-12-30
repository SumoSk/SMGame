import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG} from '../core/catalog.js';
import {civicSystem} from '../play/civic.js';
import {utilityMeter,capacityBalance} from '../sm1/hud.js';

const services=['power','water','waste'];
function buildings(keys){
  return new Map(keys.map((key,i)=>[i+1,{id:i+1,key,x:i*14,y:CATALOG[key].utility?0:250,angle:0}]));
}

test('utilities cover distant buildings without changing the residential setback',()=>{
  for(const size of ['starter','large']){
    const keys=services.map(k=>k+'_'+size);
    const lots=buildings([...keys,'factory_large','restaurant_large']);
    for(const key of keys)assert.equal(CATALOG[key].clearance,13);
    const city={now:0},sim=civicSystem(city,lots,null,false);
    city.now=1440;
    const result=sim.update(0);
    for(const k of services)assert.equal(result.demand[k].deficit,0);
    assert.deepEqual(result.flags,[]);
    for(const lot of lots.values())lot.y=0;
    sim.reset();
    assert.deepEqual(sim.update(0),result);
  }
});

test('water HUD uses total demand and supply regardless of distance',()=>{
  const lots=buildings([...Array(6).fill('water_large'),...Array(35).fill('restaurant_large'),'pub_large','mall_small']);
  const sim=civicSystem({now:0},lots,null,false);
  const {demand:{water},flags}=sim.update(815);
  assert.equal(water.waiting,2847);
  assert.equal(water.capacity,7250);
  assert.equal(capacityBalance(water),4403);
  assert.deepEqual(utilityMeter(water),{fill:39,tone:'green'});
  assert.ok(!flags.some(f=>f.water));
});

test('real shortages still count, and newly built facilities clear them',()=>{
  const lots=buildings(['factory_large']);
  const city={now:0},sim=civicSystem(city,lots,null,false);
  city.now=1440;
  const {demand,flags}=sim.update(0);
  assert.deepEqual(services.map(k=>capacityBalance(demand[k])),[-58,-22,-40]);
  assert.ok(services.every(k=>flags[0][k]));
  assert.equal(utilityMeter(demand.water).tone,'red');
  for(const [i,k] of services.entries())lots.set(i+2,{id:i+2,key:k+'_starter',x:i*15,y:0});
  sim.reset();
  assert.deepEqual(sim.update(0).flags,[]);
  assert.ok(sim.state.sites[1].waterHours>0);
});

test('existing saves retain grace and history while obsolete dry flags clear',()=>{
  const lots=buildings(['restaurant_large','water_starter']);
  const city={now:42,civic:{last:42,grace:0,sites:{1:{trash:0,dry:true,waterHours:2}}}};
  const sim=civicSystem(city,lots,null,true);
  assert.equal(sim.update(0).demand.water.deficit,0);
  assert.equal(sim.state.sites[1].dry,false);
  assert.equal(sim.state.sites[1].waterHours,2);
  lots.delete(2);
  const legacy=civicSystem({now:0},lots,null,true);
  assert.equal(legacy.state.grace,7);
  assert.equal(legacy.update(0).demand.water.deficit,0);
});
