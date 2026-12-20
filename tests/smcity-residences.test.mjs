import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venueBounds} from '../play/city-venues.js';
import {gates} from '../core/plots.js?v=gw4ghost';
globalThis.document={createElement:()=>({getContext:()=>({})})};
globalThis.Path2D=class{lineTo(){}moveTo(){}closePath(){}bezierCurveTo(){}};
const {campusMesh,landscape}=await import('../play/andaman-world.js');
const homes={home_starter:6,home_large:20,home_dual:40,home_grand:60};
test('all four R40 residences fit between the existing parking banks and drives at every LOD',()=>{
 for(const [key,capacity] of Object.entries(homes)){
  const t=CATALOG[key],{w,back,front}=venueBounds(t);
  const bays=lotSlots(t);
  assert.equal(bays.length,capacity);
  for(const bay of bays){
   const y=bay.v-t.plotHeight/2;
   assert.ok(y+.36<back||y-.36>front,key);
  }
  for(let lod=0;lod<=3;lod++){
   const model=campusMesh(key,lod);
   assert.ok(model.indices.length>0&&model.indices.length<=[550,1600,3100,4700][lod]*6);
   for(const part of [model,model.motion,model.rays].filter(Boolean)){
    const {vertices:v,indices}=part;
    assert.ok(v.every(Number.isFinite)&&indices.every(i=>i<v.length/12));
    for(let j=0;j<v.length;j+=12){
     assert.ok(Math.abs(v[j])<=w*.5+.0001&&v[j+1]>=back-.0001&&v[j+1]<=front+.0001&&v[j+2]>=0&&v[j+2]<9.1,key);
    }
   }
   if(key==='home_grand'&&lod){
    assert.ok(model.motion.vertices.some((x,j)=>j%12===9&&x===11));
    if(lod>1)assert.equal(model.motion.indices.length,model.rays.indices.length);
   }else assert.equal(model.motion,undefined);
  }
  assert.deepEqual(lotSlots(t),bays);
 }
});
test('the four shared residential meshes rotate with their lots and exclude Mahanakhon',()=>{
 for(const key of [...Object.keys(homes),'home_mahanakhon']){
  const lots=[0,1,2,3].map(j=>({id:j+1,x:21*j-30,y:0,key,angle:j*Math.PI/2}));
  const before=JSON.stringify(lots.map(gates)),groups=new Map();
  const g=landscape({nodes:[],edges:[],lots,naturalOnly:true},0,0,62,1,false,false,groups,3);
  assert.ok(g.vertices.every(Number.isFinite)&&g.lights.every(Number.isFinite));
  assert.equal(JSON.stringify(lots.map(gates)),before);
  if(key==='home_mahanakhon'){
   assert.equal(groups.size,0);
   assert.equal(lotSlots(CATALOG[key]).length,80);
  }else{
   assert.deepEqual(groups.get(key),lots.flatMap(l=>[l.x,l.y,Math.cos(l.angle),Math.sin(l.angle)]));
  }
 }
});
