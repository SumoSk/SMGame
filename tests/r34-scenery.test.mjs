import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG} from '../core/catalog.js';

test('R34 starter gardens stay outside bay and drive surfaces, and are omitted in wide or edit views',async()=>{
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  const {landscape}=await import('../play/andaman-world.js');
  for(const t of Object.values(CATALOG)){
   if(!t.compactCottage)continue;
   for(const id of [1,4,17]){
    const lot={key:t.key,x:0,y:0,angle:0,id};
    const map={lots:[lot],nodes:[],edges:[]},original=structuredClone(map);
    const mesh=(radius,detail=1,edit=false)=>landscape(map,0,0,radius,detail,edit,false).vertices;
    const close=mesh(22),far=mesh(90),edit=mesh(22,1,true);
    assert.ok(close.every(Number.isFinite));
    assert.deepEqual(close,mesh(22));
    assert.deepEqual(map,original);
    // Festival models share the two closest levels. Check the complete parking row
    // on the newer models, whose geometry is no longer appended after the house.
    if(['shop','restaurant','mall','factory','home','pub','park'].includes(t.kind)){
     assert.ok(close.length>=far.length&&close.length>=edit.length&&close.length>mesh(156).length,t.key);
     for(const v of [close,edit,far])for(let i=0;i<v.length;i+=12){
      const x=Math.abs(v[i]),y=v[i+1],z=v[i+2];
      if(z<.18&&y>-.22)assert.ok(x>=1.35&&y<.72,t.key+' '+[x,y,z]);
     }
     continue;
    }
    assert.ok(close.length>far.length&&close.length>edit.length);
    const hasAwning=v=>v.some((val,i)=>i%12===9&&val===14);
    assert.equal(hasAwning(close),['shop','restaurant','mall','pub'].includes(t.kind));
    assert.ok(!hasAwning(far)&&!hasAwning(edit)&&!hasAwning(mesh(22,0)));
    // No solid low planter at parking level inside the marked row or either driveway.
    let first=0;
    while(first<edit.length&&edit[first]===close[first])first++;
    for(let i=first-first%12;i<close.length;i+=12){
     const x=Math.abs(close[i]),y=close[i+1],z=close[i+2];
     if(z<.18&&y>-.22)assert.ok(x>=1.35&&y<.72,t.key+' '+[x,y,z]);
    }
   }
  }
 }finally{Object.assign(globalThis,{document,Path2D});}
});

test('Road Lab curved streetlights follow the road instead of its chord',async()=>{
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  const {landscape}=await import('../play/andaman-world.js');
  const map={roadLab:true,naturalOnly:true,lots:[],nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'medium',controlPoints:{c1x:0,c1y:12,c2x:20,c2y:12}}]};
  const mesh=landscape(map,10,5,25,1,false,false);
  assert.ok(mesh.vertices.every(Number.isFinite));
  assert.ok(mesh.lights.length>0);
  assert.ok(mesh.lights.some((y,i)=>i%5===1&&y>5));
  map.nodes.forEach(n=>n.elevation=5);
  assert.equal(landscape(map,10,5,25,1,false,false).lights.length,0);
 }finally{Object.assign(globalThis,{document,Path2D});}
});

test('Road Lab bridge mesh is above ground and tunnel has no surface deck',async()=>{
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  const {landscape}=await import('../play/andaman-world.js');
  const map={roadLab:true,naturalOnly:true,lots:[],nodes:[{id:10,x:0,y:0,elevation:5},{id:11,x:20,y:0,elevation:5}],edges:[{id:1,startNodeId:10,endNodeId:11,roadType:'medium'}]};
  const v=landscape(map,10,0,25,1,false,false).vertices;
  assert.ok(v.length>0&&v.every(Number.isFinite));
  assert.ok(v.some((z,i)=>i%12===2&&Math.abs(z-.625)<1e-6));
  map.nodes.forEach(n=>n.elevation=-5);
  assert.equal(landscape(map,10,0,25,1,false,false).vertices.length,0);
 }finally{Object.assign(globalThis,{document,Path2D});}
});
