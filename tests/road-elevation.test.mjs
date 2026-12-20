import test from 'node:test';
import assert from 'node:assert/strict';
import {ROAD_LEVELS,levelMetres,roadStructure,elevationAt,crossingKind,minimumRampLength} from '../play/road-elevation.js';
test('Citylab seven height levels use five metre increments',()=>{
 assert.deepEqual(ROAD_LEVELS.map(levelMetres),[-15,-10,-5,0,5,10,15]);
 assert.equal(levelMetres(9),15);assert.equal(levelMetres(-9),-15);
 assert.deepEqual([-1,0,1].map(roadStructure),['tunnel','ground','bridge']);
});
test('elevation crossing distinguishes junction, clearance and conflict',()=>{
 assert.equal(crossingKind(0,0,5),'junction');
 assert.equal(crossingKind(0,5,5),'separate');
 assert.equal(crossingKind(-5,5,5),'separate');
 assert.equal(crossingKind(0,2,5),'conflict');
 assert.throws(()=>crossingKind(0,5,0));
});
test('ramp primitives interpolate and enforce configurable grade distance',()=>{
 assert.equal(elevationAt(-5,5,.5),0);
 assert.equal(elevationAt(0,5,2),5);
 assert.equal(minimumRampLength(0,5,.1),50);
 assert.equal(minimumRampLength(-5,5,.1),100);
 assert.throws(()=>minimumRampLength(0,5,0));
});
