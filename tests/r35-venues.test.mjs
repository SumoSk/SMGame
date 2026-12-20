import {finish} from '../play/venue-finishes.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venues,venueBounds} from '../play/city-venues.js';
import {parkingBeds} from '../render/venue-parking.js';

const validFinishes=new Set(Object.values(finish));
const types=Object.values(CATALOG).filter(t=>venues.has(t.kind));
test('R35 planting and paths leave every bay and driving aisle accessible',()=>{
 assert.equal(types.length,24); // Current catalog includes all 24 venue models.
 for(const t of types){
  const slots=lotSlots({key:t.key}),before=structuredClone(slots),beds=parkingBeds(t,slots);
  assert.equal(slots.length,t.parkingCapacity);
  assert.deepEqual(slots,before);
  assert.ok(beds.length);
  for(const {x,y,w,h} of beds){
   assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=t.plotWidth&&y+h<=t.plotHeight);
   for(const s of slots){
    assert.ok(x+w<s.u-.17||x>s.u+.17||y+h<s.v-.35||y>s.v+.35,t.key+' bay '+s.index);
    assert.ok(y+h<=s.aisle-.32||y>=s.aisle+.32,t.key+' aisle');
   }
  }
 }
});

test('R35 geometry stays inside the lot in all rotations, renders deterministically and scales down',async()=>{
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  const {landscape}=await import('../play/andaman-world.js');
  const shapes=new Map();
  for(const t of types){
   const {w,back,front}=venueBounds(t);
   const lot={key:t.key,id:11,x:0,y:0,angle:0},map={naturalOnly:true,nodes:[],edges:[],lots:[lot]};
   const mesh=(detail=1,radius=21)=>landscape(map,0,0,radius,detail,false,false).vertices;
   const initial=structuredClone(map),near=mesh();
   assert.deepEqual(near,mesh());
   assert.ok(near.length>mesh(0).length&&near.length>=mesh(1,90).length,t.key);
   assert.deepEqual(map,initial);
   const distant=mesh(0,230); // LOD 0 starts at radius 220 in venueLevel.
   assert.ok(distant.every(Number.isFinite)&&distant.length>0&&distant.length<mesh(0).length);
   // Retired starter shop and its replacement intentionally share one storefront.
   const signature=JSON.stringify(near);
   if(shapes.has(signature))assert.deepEqual([shapes.get(signature),t.key].sort(),['mall_starter','shop_starter']);
   shapes.set(signature,t.key);
   for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    lot.angle=angle;
    const data=mesh(),a=Math.sin(angle),b=Math.cos(angle);
    assert.equal(data.length,near.length);
    assert.ok(data.every(Number.isFinite));
    for(let i=0;i<data.length;i+=12){
     const x=Math.abs(data[i]*b+data[i+1]*a),y=data[i+1]*b-data[i]*a,z=data[i+2];
     const mat=data[i+9];
     assert.ok((mat>=0&&mat<=31&&Number.isInteger(mat))||validFinishes.has(mat)||[49,50,51].includes(mat));
     assert.ok(x<=t.plotWidth/2+.0001&&Math.abs(y)<=t.plotHeight/2+.0001&&z>=0,t.key+' boundary '+[x,y,z]);
     const inside=x<=w*.5+.0001&&y>=back-.0001&&y<=front+.0001;
     const border=t.compactCottage?x>=1.35&&y<=.72:y+t.plotHeight/2<=.88;
     // R37 adds only low foliage and lights within the unused central island.
     const island=t.stackedParking&&x<(t.frontageExitU-t.frontageEntranceU)/2-.78&&
      Math.abs(y+t.plotHeight/2-t.frontageV)<.217&&z<.235;
     assert.ok(inside||border||island,t.key+' drives '+[x,y,z]);
    }
   }
  }
  assert.ok(shapes.size>=types.length-1);
 }finally{Object.assign(globalThis,{document,Path2D});}
});
