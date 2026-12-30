import test from 'node:test';
import assert from 'node:assert/strict';
import {smartSignal} from '../play/upgrades.js';

function next(waits,queues=[0,1,64],phaseTimer=6){
  const now=200;
  const junction={currentGroup:0,phaseTimer,approachGroupIds:[0,1,2],
    approachQueueCount:queues,approachWaitSince:waits.map(t=>t<0?-1:now-t)};
  return smartSignal(junction,null,now,queues.reduce((a,b)=>a+b,0))?.nextGroup;
}

test('AI ranks queues normally until 120 game minutes, then serves the longest wait',()=>{
  for(const wait of [60,90,119.99])assert.equal(next([-1,wait,10]),2);
  assert.equal(next([-1,120,10]),1);
  assert.equal(next([-1,130,121]),1);
  assert.equal(next([-1,120,140]),2);
});

test('AI can still serve a quiet approach early and respects minimum green',()=>{
  assert.equal(next([-1,10,-1],[0,1,0]),1);
  assert.equal(next([-1,120,10],[0,1,64],4.9),undefined);
  assert.equal(next([-1,125,10],[0,0,2]),2);
});
