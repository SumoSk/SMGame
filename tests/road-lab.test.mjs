import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLabNetwork} from '../sm1/road-lab.js';
const p=(x,y)=>({x,y});
const road=(type,...points)=>({type,points});
test('empty lab does not share network state',()=>{
 const a=buildLabNetwork([]),b=buildLabNetwork([road('small',p(0,0),p(20,0))]);
 assert.equal(a.edges.size,0);assert.equal(b.edges.size,1);assert.notEqual(a.nodes,b.nodes);
});
test('crossing splits both roads and creates real lane connectors',()=>{
 const n=buildLabNetwork([road('large',p(0,20),p(40,20)),road('medium',p(20,0),p(20,40))]);
 assert.equal(n.edges.size,4);assert.equal(n.nodes.size,5);
 const center=[...n.nodes.values()].find(x=>x.x===20&&x.y===20);
 assert.equal(center.edgeIds.size,4);assert.ok(n.junctions.some(j=>j.nodeId===center.id&&j.connectors.length>0));
});
test('T junction and one-way group',()=>{
 const n=buildLabNetwork([road('medium',p(0,20),p(40,20)),road('oneway',p(20,0),p(20,20))]);
 assert.equal(n.edges.size,3);assert.equal(n.edgeGroups.length,5);
});
test('overlapping roads are rejected',()=>{
 assert.throws(()=>buildLabNetwork([road('small',p(0,0),p(20,0)),road('small',p(10,0),p(30,0))]),/ซ้อนทับ/);
});
test('short split is rejected rather than leaving disconnected geometry',()=>{
 assert.throws(()=>buildLabNetwork([road('small',p(0,0),p(20,0)),road('small',p(.2,-5),p(.2,5))]),/ใกล้กัน/);
});
