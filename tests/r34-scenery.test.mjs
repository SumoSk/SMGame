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
   if(!t.compactCottage||t.kind==='park')continue;
   for(const id of [1,4,17]){
    const lot={key:t.key,x:0,y:0,angle:0,id};
    const map={lots:[lot],nodes:[],edges:[]},original=structuredClone(map);
    const mesh=(radius,detail=1,edit=false)=>landscape(map,0,0,radius,detail,edit,false).vertices;
    const close=mesh(22),far=mesh(55),edit=mesh(22,1,true);
    assert.ok(close.every(Number.isFinite));
    assert.deepEqual(close,mesh(22));
    assert.deepEqual(map,original);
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
