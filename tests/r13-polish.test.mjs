import test from 'node:test';
import assert from 'node:assert/strict';
import {Agenda} from '../play/management.js';
import fs from 'node:fs';
test('resident agenda keeps a single pending event when rescheduled, including identical times',()=>{
 const q=new Agenda();for(let i=0;i<5000;i++)q.push({id:1,due:10});assert.equal(q.items.length,1);
 q.push({id:2,due:5});q.push({id:1,due:2});assert.deepEqual(q.pop(),{id:1,due:2});
 q.push({id:2,due:20});q.push({id:3,due:15});assert.equal(q.pop().id,3);assert.equal(q.pop().id,2);assert.equal(q.positions.size,0);
});
test('resident agenda handles arbitrary cancellation, repeated schedule changes and city reset',()=>{
 const q=new Agenda(),expected=new Map();let seed=123;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<20000;i++){const id=Math.floor(random()*500),due=Math.floor(random()*5000);if(i%5===0){q.delete(id);expected.delete(id);}else{q.push({id,due});expected.set(id,due);}assert.equal(q.items.length,expected.size);}
 let prev=-Infinity;while(q.items.length){const e=q.pop();assert.ok(e.due>=prev);assert.equal(expected.get(e.id),e.due);expected.delete(e.id);prev=e.due;}
 assert.equal(expected.size,0);q.push({id:1,due:1});q.clear();assert.equal(q.positions.size,0);assert.equal(q.pop(),undefined);
});
test('road palette matches R16 dark slate reference with muted markings',()=>{
 const s=fs.readFileSync(new URL('../render/district.js',import.meta.url),'utf8');
 for(const c of ['#30363e','#777971','#a29e91','#b0aca0','#b8a064'])assert.ok(s.includes(c),c);
 for(const c of ['#cfd0ca','#dce3d8','#f0ede4','#edf0df'])assert.ok(!s.includes(c),c);
});
