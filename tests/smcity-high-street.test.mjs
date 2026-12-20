import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venueBounds} from '../play/city-venues.js';
import {gates} from '../core/plots.js?v=gw4ghost';
globalThis.document={createElement:()=>({getContext:()=>({})})};
globalThis.Path2D=class{lineTo(){}moveTo(){}closePath(){}bezierCurveTo(){}};
const {campusMesh,landscape}=await import('../play/andaman-world.js');
const shops=['shop_starter','shop_small','shop_medium','shop_large'];
const malls=['mall_starter','mall_small','mall_medium','mall_large'];
const dining=['restaurant_starter','restaurant_small','restaurant_medium','restaurant_large'];
test('R41 signs, shopfronts, diners and all moving parts fit the original lots at four levels',()=>{
 for(const key of [...shops,...dining,...malls]){
  const t=CATALOG[key],{w,back,front}=venueBounds(t);
  for(let lod=0;lod<=3;lod++){
   const model=campusMesh(key,lod);
   let quads=0;
   const effects=new Set();
   for(const part of [model,model.motion,model.rays].filter(Boolean)){
    const v=part.vertices;
    quads+=part.indices.length/6;
    assert.ok(v.every(Number.isFinite)&&part.indices.every(i=>i<v.length/12));
    for(let i=0;i<v.length;i+=12){
     const [x,y,z]=v.subarray(i,i+3);
     let pad=0;
     if(part!==model){
      const mode=v[i+9];effects.add(mode);
      // Include the full walking cycle and maximum lateral steam drift.
      if(mode===13)pad=Math.abs(v[i+4])+.028;
      if(mode===14)pad=.46*v[i+3];
     }
     assert.ok(Math.abs(x)+pad<=w/2+.0001&&y>=back-.0001&&y<=front+.0001&&z>=0&&z<2.6,key);
    }
   }
   assert.ok(quads<=[280,760,1300,1800][lod],key);
   // All emblems have a permanent illuminated portion even at map scale.
   assert.ok(model.vertices.some((a,i)=>i%12===9&&a===11),key);
   assert.equal(effects.has(11),t.modelTier===3&&lod>=1,key);
   assert.equal(effects.has(12),t.modelTier===3&&lod>=2,key);
   assert.equal(effects.has(13),t.kind!=='restaurant'&&!t.compactCottage&&lod>=2,key);
   assert.equal(effects.has(14),t.kind==='restaurant'&&lod>=2,key);
  }
 }
});
test('R41 lots share a mesh per key, with unchanged slot capacity and gates in four orientations',()=>{
 for(const [i,key] of [...shops,...dining,...malls].entries()){
  const t=CATALOG[key],slots=lotSlots(t);
  assert.equal(slots.length,[6,10,20,40,6,13,26,50,6,15,30,60][i]);
  const lots=[0,1,2,3].map(j=>({id:j+1,x:18*j-27,y:0,key,angle:j*Math.PI/2}));
  const before=JSON.stringify(lots.map(gates)),groups=new Map();
  const g=landscape({nodes:[],edges:[],lots,naturalOnly:true},0,0,46,1,false,false,groups,3);
  assert.ok(g.vertices.every(Number.isFinite)&&g.lights.every(Number.isFinite));
  assert.equal(JSON.stringify(lots.map(gates)),before);
  assert.deepEqual(lotSlots(t),slots);
  assert.equal(groups.size,1);
  assert.deepEqual(groups.get(key),lots.flatMap(l=>[l.x,l.y,Math.cos(l.angle),Math.sin(l.angle)]));
 }
});
