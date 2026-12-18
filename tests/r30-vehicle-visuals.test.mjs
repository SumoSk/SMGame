import test from 'node:test';import assert from 'node:assert/strict';
import {TOURIST_TAXI_COLOR,vehicleVisualKind,vehicleMotionKind,vehicleDisplayColor} from '../core/vehicle-visuals.js';
test('legacy taxi and four F1 paints select a dedicated model',()=>{
 assert.equal(vehicleVisualKind(TOURIST_TAXI_COLOR),1);
 for(const c of [0xff1744ff,0x00bfffff,0xffe600ff,0xb34affff,0x00ff66ff])assert.equal(vehicleVisualKind(c),2);
 assert.equal(vehicleVisualKind(0xf5f0dbff),0);
 assert.equal(vehicleDisplayColor(0xb34affff),0x00ff66ff);
 assert.equal(vehicleMotionKind({air:'fly'}),2);assert.equal(vehicleMotionKind({air:'warp'}),3);assert.equal(vehicleMotionKind({}),1);
});
