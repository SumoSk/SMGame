import test from 'node:test';
import assert from 'node:assert/strict';
import {fleet,originalVehicle} from '../render/original-fleet.js';
import {modelForColor,fleetBatch} from '../render/fleet-selection.js';
import {TOURIST_TAXI_COLOR,vehicleDisplayColor} from '../core/vehicle-visuals.js';

test('resident colors, taxi and every F1 upgrade keep their original body',()=>{
 const colors=[0xf5f0dbff,0xe56447ff,0x408cc7ff,0xe4ab47ff,0xced7dbff,0x426173ff,0x9a5449ff,0xedeee6ff,TOURIST_TAXI_COLOR];
 assert.deepEqual(colors.map(modelForColor),[0,1,2,3,4,5,6,7,8]);
 for(const color of [0xff1744ff,0x00bfffff,0xffe600ff,0xb34affff,0x00ff66ff]){
   assert.equal(modelForColor(color|0),9);
   assert.equal(fleet[modelForColor(vehicleDisplayColor(color))].name,'f1');
   assert.equal(fleetBatch(color,30,'low',100),12);
 }
 assert.equal(fleet[modelForColor(TOURIST_TAXI_COLOR)].name,'touristTaxi');
});

test('all original meshes retain ground contact, paint, trim and lane bounds',()=>{
 for(const [id,model] of fleet.entries()){
   const {vertices,indices}=originalVehicle(id);
   assert.equal(indices.length,model.count);
   assert.ok(indices.every(i=>i<vertices.length/12));
   assert.ok(vertices.every(Number.isFinite));
   let bottom=Infinity,top=0,paint=0,trim=0;
   for(let i=0;i<vertices.length;i+=12){
     assert.ok(Math.abs(vertices[i])<=.281&&Math.abs(vertices[i+1])<=.15);
     bottom=Math.min(bottom,vertices[i+2]);top=Math.max(top,vertices[i+2]);
     if(vertices[i+9]===7)paint++;else trim++;
   }
   assert.equal(bottom,0);
   assert.ok(paint&&trim&&top>.18&&top<.36);
 }
});

test('distant dense views use proxies and zoom restores the same cars',()=>{
 for(const [color,proxy,model] of [[0x408cc7ff,0,2],[TOURIST_TAXI_COLOR,1,8],[0xff1744ff,2,9]]){
   assert.equal(fleetBatch(color,4,'low',500),proxy);
   assert.equal(fleetBatch(color,36,'medium',500),3+model);
   assert.equal(fleetBatch(color,10,'veryHigh',500),3+model);
   assert.equal(fleetBatch(color,5,'medium',12),3+model);
 }
});
