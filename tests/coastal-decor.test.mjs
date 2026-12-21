import test from 'node:test';
import assert from 'node:assert/strict';
import {COASTAL} from '../sm1/coastal-decor.js';
import {appendDecoration,visibleDecorations,validDecorationState} from '../sm1/decoration.js';

test('Coastal props round-trip together with legacy decorations and respect mesh budget',()=>{
 const decorations=['shade',...COASTAL.map(x=>x.key)].map((kind,i)=>({kind,x:5,y:i,rotation:i%4}));
 const save=JSON.parse(JSON.stringify({decorations}));
 assert.ok(validDecorationState(save));
 assert.equal(visibleDecorations(decorations,0,0,10,true).length,7);
 assert.equal(visibleDecorations(decorations,0,0,10,true,0).length,0);
 assert.equal(visibleDecorations(decorations,100,100,10,false).length,0);
});
test('Each prop supports all rotations at both levels of detail and restores mesh coordinates',()=>{
 for(const {key:kind} of COASTAL)for(let rotation=0;rotation<4;rotation++)for(const detail of [true,false]){
  let n=0,poses=[];
  const finite=args=>assert.ok(args.flat().every(Number.isFinite),kind);
  appendDecoration({at(...args){poses.push(args)},box(...args){finite(args);n+=20},light(...args){finite(args)},quad(...args){finite(args);n+=4}},{kind,x:2,y:3,rotation},detail);
  assert.ok(n>0);assert.deepEqual(poses[0],[2,3,-rotation*Math.PI/2]);assert.deepEqual(poses.at(-1),[0,0]);
 }
});
