'use strict';
const assert=require('node:assert/strict');
const {boot}=require('./audit-harness.cjs');
const {game:g}=boot('mayorState');
g.reset();
assert.equal(g.state.city,'phuket');
assert.equal(g.state.entryLayout,'north-single-v1');
assert.deepEqual(Array.from(g.state.gates),[g.id(195,0)]);
assert(g.buildRoad(Array.from({length:20},(_,i)=>g.id(195-i,44)),'medium',true));
let placed;
for(let x=155;x<=188&&!placed;x++)for(let y=30;y<=50&&!placed;y++)for(let rotation=0;rotation<4&&!placed;rotation++){
 const check=g.checkBuilding('home_starter',x,y,null,rotation);
 if(!check.error)placed=g.buildBuilding('home_starter',x,y,true,rotation);
}
assert(placed,'a home can be built on current Phuket starter land');
g.immigration();g.state.speed=1;
for(let i=0;i<100;i++)g.tick(.05);
const raw=g.snapshot(),money=g.state.money;
assert(g.loadGame(true,null,raw),'current Phuket save must load');
assert.equal(g.state.money,money);
assert(g.state.buildings.has(placed.id));
assert(g.state.roads.has(g.id(195,44)));
console.log('Current Phuket construction and save round trip passed.');
