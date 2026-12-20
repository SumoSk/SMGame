import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {venueBounds} from '../play/city-venues.js';
import {gates} from '../core/plots.js?v=gw4ghost';
globalThis.document={createElement:()=>({getContext:()=>({})})};
globalThis.Path2D=class{lineTo(){}moveTo(){}closePath(){}bezierCurveTo(){}};
const {campusMesh,landscape}=await import('../play/andaman-world.js');
const plots=Object.values(CATALOG).filter(t=>['park','pub'].includes(t.kind));
function checkMesh(mesh,t,lod,moving){
 const {back,front,w}=venueBounds(t);
 const {vertices:v,indices:i}=mesh;
 assert.ok(v.every(Number.isFinite)&&i.every(j=>j<v.length/12));
 for(let j=0;j<v.length;j+=12){
  const [x,y,z]=v.subarray(j,j+3);
  const effect=v[j+9];
  if(moving&&effect===4)continue; // coaster vertices are car-relative
  assert.ok(Math.abs(x)<=w/2+.0001&&y>=back-.0001&&y<=front+.0001&&z>=0&&z<5,
   [t.key,lod,x,y,z,effect].join(' '));
 }
}
test('R39 static sets, rides and light origins stay on the original plaza in every LOD',()=>{
 assert.equal(plots.length,8);
 for(const t of plots){
  const slots=lotSlots(t),before=JSON.stringify(slots);
  for(let lod=0;lod<=3;lod++){
   const current=campusMesh(t.key,lod);
   const {motion,rays}=current;
   for(const stream of [current,motion,rays])checkMesh(stream,t,lod,stream===motion);
   const ids=mesh=>new Set(mesh.vertices.filter((_,i)=>i%12===9));
   if(!t.compactCottage)assert.ok(ids(rays).has(9),t.key+' sky beams');
   if(lod>0){
    const modes=ids(motion);
    if(t.kind==='pub')assert.ok(modes.has(7)&&modes.has(8));
    else if(t.compactCottage)assert.ok(modes.has(5));
    else{
     assert.ok(modes.has(3));
     if(t.modelTier>=2)for(const mode of [1,2,4])assert.ok(modes.has(mode));
    }
   }
  }
  assert.equal(JSON.stringify(lotSlots(t)),before);
  assert.equal(slots.length,t.parkingCapacity);
 }
});
test('R39 all orientations batch once per model without moving entrance or exit gates',()=>{
 for(const t of plots){
  const lots=Array.from({length:4},(_,j)=>({id:j+1,key:t.key,x:j*20-30,y:0,angle:j*Math.PI/2}));
  const before=JSON.stringify(lots.map(gates)),groups=new Map();
  const {vertices,lights}=landscape({nodes:[],edges:[],lots,naturalOnly:true},0,0,49,1,false,false,groups);
  assert.ok(vertices.every(Number.isFinite)&&lights.every(Number.isFinite));
  assert.equal(groups.size,1);
  assert.deepEqual(groups.get(t.key),lots.flatMap(l=>[l.x,l.y,Math.cos(l.angle),Math.sin(l.angle)]));
  assert.equal(JSON.stringify(lots.map(gates)),before);
 }
});
test('a complete turn of each ride clears both driveways and the parking aisle',()=>{
 for(const t of plots.filter(t=>t.kind==='park'&&!t.compactCottage)){
  const v=campusMesh(t.key,3).motion.vertices;
  const {back,front,w}=venueBounds(t);
  for(let i=0;i<v.length;i+=12){
   const [x,y,z,a,b,, , , ,mode]=v.subarray(i,i+10);
   let cx=x,cy=y,rx=0,ry=0;
   if(mode===1){cx=a;rx=Math.hypot(x-a,z-b)}
   if(mode===2){cx=x-a;rx=Math.hypot(a,b)}
   if(mode===3){cx=a;cy=b;rx=ry=Math.hypot(x-a,y-b)}
   if(mode===4){
    // A sphere around each train corner covers arbitrary pitch and yaw.
    cx=a;cy=b;rx=1.115+Math.hypot(x,y,z);ry=.545+Math.hypot(x,y,z);
   }
   assert.ok(Math.abs(cx)+rx<=w/2+.0001&&cy-ry>=back-.0001&&cy+ry<=front+.0001,t.key);
  }
 }
});
