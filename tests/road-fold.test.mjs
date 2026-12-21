import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabRoad,planLabCurve,planRemoveRoad} from '../play/roads.js';

for(const flag of ['freeRoads','roadLab']){
 test(flag+' rejects folded 8-lane joins in both drawing directions without changing the map',()=>{
  const map={...starterCity(),[flag]:true},before=structuredClone(map),a=map.nodes[1];
  for(const sign of [-1,1]){
   const b={x:195+sign*25,y:49};
   for(const [from,to,bend] of [[a,b,-sign*.3],[b,a,sign*.3]]){
    const plan=planLabCurve(map,from,to,'large',bend);
    assert.equal(plan.folded,true,plan.error);
    assert.ok(!plan.map&&!plan.ops);
   }
   assert.equal(planLabRoad(map,a,{x:195+sign*18,y:37},'large').folded,true);
   assert.ok(planLabRoad(map,a,{x:195+sign*25,y:55},'large').map);
   assert.ok(planLabCurve(map,a,{x:195+sign*25,y:76},'large',-sign*.3).map);
  }
  assert.deepEqual(map,before);
 });
}
test('same endpoints can become invalid when the curve bends into the adjoining curb',()=>{
 const m={...starterCity(),freeRoads:true},a=m.nodes[1],b={x:169,y:60};
 assert.ok(planLabRoad(m,a,b,'large').map);
 assert.equal(planLabCurve(m,a,b,'large',.3).folded,true);
 assert.ok(planLabCurve(m,a,b,'large',-.3).map);
});
test('old folded road remains removable and does not block unrelated work',()=>{
 const m={...starterCity(),freeRoads:true};
 m.nodes.push({id:3,x:177,y:37});
 m.edges.push({id:2,startNodeId:2,endNodeId:3,roadType:'large'});
 assert.ok(planLabRoad(m,{x:160,y:100},{x:180,y:100},'small').map);
 const r=planRemoveRoad(m,2,{x:185,y:45});
 assert.ok(r.map,r.error);assert.equal(r.map.edges.length,1);
});
