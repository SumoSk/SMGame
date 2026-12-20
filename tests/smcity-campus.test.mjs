import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venueBounds} from '../play/city-venues.js';
import {cityDay} from '../render/city-day.js';
import {gates} from '../core/plots.js?v=gw4ghost';
globalThis.document={createElement:()=>({getContext:()=>({})})};
globalThis.Path2D=class{lineTo(){}moveTo(){}closePath(){}bezierCurveTo(){}};
const {campusMesh,landscape,venueLevel}=await import('../play/andaman-world.js');
const targets=Object.values(CATALOG).filter(t=>['factory','restaurant'].includes(t.kind));
test('R38 levels preserve the four bands and the edit / low-quality limits',()=>{
 assert.deepEqual([32,65.9,66,121.9,122,219.9,220].map(r=>venueLevel(r,true,false)),[3,3,2,2,1,1,0]);
 assert.equal(venueLevel(67,true,false,3),3);assert.equal(venueLevel(65,true,false,2),2);
 assert.equal(venueLevel(30,false,false),1);assert.equal(venueLevel(30,true,true),2);
 assert.equal(cityDay(720)[2],0);assert.equal(cityDay(1260)[2],1);
});
test('8 venues at 4 levels fit their original buildable area, with finite triangles',()=>{
 assert.equal(targets.length,8);
 for(const t of targets){
  const {back,front,w}=venueBounds(t);
  const slots=lotSlots(t),before=JSON.stringify(slots);
  const k=t.key;
  let count=0;
  for(let lod=0;lod<=3;lod++){
   const {vertices:v,indices:i}=campusMesh(k,lod);
   assert.ok(i.length>count&&i.length<=1800*6,k+' mesh cost');count=i.length;
   assert.ok(v.every(Number.isFinite)&&i.every(j=>j<v.length/12));
   const materials=new Set();
   for(let j=0;j<v.length;j+=12){
    const [x,y,z]=v.subarray(j,j+3);
    materials.add(v[j+9]);
    assert.ok(Math.abs(x)<=w/2+.0001&&y>=back-.0001&&y<=front+.0001&&z>=0&&z<(k==='restaurant_large'?2.6:2),
      [k,lod,x,y,z].join(' '));
   }
   if(lod===3)assert.ok(materials.has(11)&&materials.has(15)&&materials.has(t.kind==='restaurant'?33:37));
  }
  assert.equal(JSON.stringify(lotSlots(t)),before);
  assert.equal(slots.length,t.parkingCapacity);
 }
});
test('all rotations share identical local models and preserve gates and parking',()=>{
 for(const t of targets){
  const lots=Array.from({length:4},(_,i)=>({id:i+1,key:t.key,x:20*i-30,y:0,angle:i*Math.PI/2}));
  const before=JSON.stringify(lots.map(gates));
  const groups=new Map();
  const {vertices,lights}=landscape({nodes:[],edges:[],lots,naturalOnly:true},0,0,46,1,false,false,groups);
  assert.equal(groups.size,1);assert.equal(groups.get(t.key).length,16);
  assert.ok(vertices.every(Number.isFinite)&&lights.every(Number.isFinite));
  assert.equal(JSON.stringify(lots.map(gates)),before);
  for(const [i,l] of lots.entries()){
   assert.deepEqual(groups.get(t.key).slice(4*i,4*i+4),[l.x,l.y,Math.cos(l.angle),Math.sin(l.angle)]);
  }
 }
});
test('mixed district still emits every non-campus building',()=>{
 for(const t of Object.values(CATALOG)){
  const batches=new Map();
  const {vertices}=landscape({nodes:[],edges:[],lots:[{id:1,key:t.key,x:0,y:0,angle:0}],naturalOnly:true},0,0,25,1,false,false,batches);
  assert.equal(batches.has(t.key),targets.includes(t)||['park','pub','shop','mall'].includes(t.kind)||(t.kind==='home'&&t.key!=='home_mahanakhon'),t.key);
  assert.ok((vertices.length||batches.size)&&vertices.every(Number.isFinite),t.key);
 }
});
