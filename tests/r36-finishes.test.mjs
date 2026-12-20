import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finish} from '../play/venue-finishes.js';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venues} from '../play/city-venues.js';
import {paintVenueParking} from '../render/venue-parking.js';

async function scene(){
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  return await import('../play/andaman-world.js');
 }finally{Object.assign(globalThis,{document,Path2D});}
}
const types=Object.values(CATALOG).filter(t=>venues.has(t.kind));
test('R36 parking paint fits every existing plot without changing the layout',()=>{
 for(const t of types){
  const slots=lotSlots({key:t.key}),before=structuredClone(slots);
  const paint=fine=>{
   const calls=[];
   paintVenueParking({fillRect(x,y,w,h){
    assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=t.plotWidth&&y+h<=t.plotHeight,t.key);
    calls.push([x,y,w,h,this.fillStyle]);
   }},t,slots,fine);
   return calls;
  };
  const detailed=paint(true);
  assert.deepEqual(paint(true),detailed);
  assert.ok(detailed.length>paint(false).length);
  assert.deepEqual(slots,before);
 }
});
test('R36 finishes use normalized UVs, match current venues and scale down with distance',async()=>{
 const {landscape}=await scene();
 const used=new Set();
 for(const t of types){
  const map={nodes:[],edges:[],lots:[{key:t.key,id:224,x:0,y:0,angle:1.79}]};
  function finishes(radius,detail=1){
   const v=landscape(map,0,0,radius,detail,false,false).vertices;
   const ids=new Set();
   for(let i=0;i<v.length;i+=12){
    // Only atlas IDs 32–47 are finishes; R41 procedural materials 48+ use different UV rules.
    if(!Object.values(finish).includes(v[i+9]))continue;
    ids.add(v[i+9]);
    assert.ok([0,1].includes(v[i+10])&&[0,1].includes(v[i+11]));
   }
   return ids;
  }
  const near=finishes(20);
  const expected={factory:finish.hazard,restaurant:finish.dining,mall:finish.boutique,shop:finish.boutique,park:finish.dining,pub:finish.bottles};
  assert.ok(near.has(expected[t.kind]),t.key);
  // Signage and solar panels survive at city scale. Furniture is close-up only.
  for(const ids of [finishes(156),finishes(21,0),finishes(230)]){
   for(const id of ids)assert.ok(near.has(id)&&![finish.table,finish.menu].includes(id),t.key+' '+id);
  }
  for(const id of near)used.add(id);
 }
 assert.deepEqual(used,new Set([32,33,34,35,36,37,40,41,42,47]));
});

test('R36 keeps boundary lots in the atlas and drops distant venue meshes',async()=>{
 const {landscape}=await scene();
 for(const t of types){
  const lot={key:t.key,id:1,x:0,y:0,angle:.71};
  const map={naturalOnly:true,nodes:[],edges:[],lots:[lot]};
  const mesh=x=>landscape(map,x,0,20,1,false,false).vertices;
  const v=mesh(0);
  for(let i=2;i<v.length;i+=12)assert.ok(v[i]<({shop:2.6,mall:2.6,restaurant:2.6,park:4.5,pub:3.1,factory:2})[t.kind],t.key+' roof clearance');
  assert.deepEqual(mesh(20+Math.hypot(t.plotWidth,t.plotHeight)/2+5.99),v);
  assert.equal(mesh(50).length,0);
 }
});
