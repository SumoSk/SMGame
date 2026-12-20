import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabRoad} from '../play/roads.js';
import {newLedger,quote} from '../play/city-rules.js';
test('lab rules accept diagonal roads without changing normal rules',()=>{
 const map=starterCity(),a={x:195,y:55},b={x:205,y:65},road={a,b,type:'small',length:Math.hypot(10,10)};
 assert.ok(quote({road},newLedger(map)).error);
 assert.equal(quote({road},newLedger({...map,roadLab:true})).cost,0);
});
test('free angle edit preserves original map and connects starter endpoint',()=>{
 const map=starterCity(),result=planLabRoad(map,{x:195,y:55},{x:205,y:65},'small');
 assert.equal(result.error,undefined);assert.equal(map.edges.length,1);
 assert.ok(result.map.edges.some(e=>e.startNodeId===2||e.endNodeId===2));
});
