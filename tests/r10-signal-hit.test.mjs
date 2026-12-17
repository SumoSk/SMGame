import test from 'node:test';import assert from 'node:assert/strict';
import {pickSignal} from '../play/signal-hit.js';
test('R10 map click picks nearest visible projected junction without a carriageway hit',()=>{
 const signals=[{id:3,x:100,y:100},{id:4,x:126,y:102},{id:5,x:111,y:100,hidden:true}];
 const project=j=>({x:j.x,y:j.y,depth:j.hidden?-1:1});
 assert.equal(pickSignal(signals,project,{},110,100).id,3);
 assert.equal(pickSignal(signals,project,{},125,102).id,4);
 assert.equal(pickSignal(signals,project,{},200,200),null);
 assert.equal(pickSignal([],project,{},100,100),null);
});
