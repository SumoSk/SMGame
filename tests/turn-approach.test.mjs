import test from 'node:test';
import assert from 'node:assert/strict';
import {getCurveApproachSpeed,getMaxBrakingSpeed} from '../core/traffic-kernel.js';
test('an open bend keeps a rolling entry speed instead of crawling',()=>{
 for(const b of [2.4,4.8,6])for(const t of [.1,.3,.55])for(const cap of [.7,1,1.5,2.2]){
  assert.equal(getCurveApproachSpeed(b,0,cap,t),cap);
  let previous=cap;
  for(const d of [.001,.01,.1,.5,1,3]){
   const v=getCurveApproachSpeed(b,d,cap,t);assert.ok(v>=previous);
   assert.ok(Math.abs((v*v-cap*cap)/(2*b)+(v-cap)*t-d)<1e-8);
   previous=v;
  }
 }
});
test('zero target retains existing braking behavior',()=>{
 for(const d of [0,.001,.1,1,3])assert.ok(Math.abs(getCurveApproachSpeed(4.8,d,0,.35)-getMaxBrakingSpeed(4.8,d,0,.35))<1e-9);
});
