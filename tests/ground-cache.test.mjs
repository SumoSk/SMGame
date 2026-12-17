import test from 'node:test';
import assert from 'node:assert/strict';
import {paddedGroundRect,shiftedGroundRect,coversGroundRect} from '../play/ground-cache.js';
import {perspectiveSource,perspectiveFlat} from '../render/camera.js';
test('48 translated frames reuse one ground raster and sample the same world position',()=>{
 const needed=perspectiveSource(956,440,.76);
 const cache={rect:paddedGroundRect(needed,956,440,2),ox:500,oy:400};
 const p=perspectiveFlat(580,320,956,440,.76);
 for(let i=0;i<48;i++){
  const ox=500+i*2,oy=400-i;
  const r=shiftedGroundRect(cache,ox,oy);
  assert.ok(coversGroundRect(r,needed));
  assert.ok(Math.abs((p.x-r.x)-(p.x-ox-cache.rect.x+cache.ox))<1e-9);
  assert.ok(Math.abs((p.y-r.y)-(p.y-oy-cache.rect.y+cache.oy))<1e-9);
 }
 assert.equal(coversGroundRect(shiftedGroundRect(cache,1500,400),needed),false);
});
test('overscan is bounded on mobile and never crops required source',()=>{
 for(const [w,h,dpr] of [[956,440,2],[440,956,2],[1920,1080,1],[1366,768,2]]){
  for(const tilt of [.574,.76,.978]){
   const needed=perspectiveSource(w,h,tilt),r=paddedGroundRect(needed,w,h,dpr);
   assert.ok(coversGroundRect(r,needed));
   if(r.w>needed.w) {
    assert.ok(Math.round(r.w*dpr)<=4096&&Math.round(r.h*dpr)<=4096);
    assert.ok(Math.round(r.w*dpr)*Math.round(r.h*dpr)<=8000000);
   }
  }
 }
});
