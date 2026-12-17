import test from 'node:test';
import assert from 'node:assert/strict';
import {worldViewportRect,paddedWorldCache,coversGroundRect,updateZoomState} from '../play/ground-cache.js';
import {perspectiveUnproject,projectGround,CITY_TILT,MIN_CITY_TILT,MAX_CITY_TILT} from '../render/camera.js';
const center={x:195,y:34};
function corners(w,h,scale,tilt,yaw){const p=projectGround(center.x,center.y,0,0,scale,tilt,yaw);return [[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>perspectiveUnproject(x,y,w,h,w/2-p.x,h/2-p.y,scale,tilt,yaw));}
test('one cache covers 360-degree rotation at every supported tilt and resolution',()=>{
 for(const [w,h] of [[844,390],[390,844],[1920,1080],[1366,768]])for(const scale of [.2,4,24,76])for(const tilt of [MIN_CITY_TILT,CITY_TILT,MAX_CITY_TILT])for(const dpr of [1,1.5,2]){
  const pad=Math.max(.5,8/scale),cs=corners(w,h,scale,tilt,0),needed=worldViewportRect(cs,pad);
  const cache=paddedWorldCache(needed,center,scale,dpr,4096,6000000,true,cs);
  assert.ok(cache.sw*cache.sh<=6000000);assert.ok(cache.sw<=4096&&cache.sh<=4096);
  for(let i=0;i<=120;i++)assert.ok(coversGroundRect(cache.rect,worldViewportRect(corners(w,h,scale,tilt,i*Math.PI/60),pad)),`coverage ${w} ${h} ${scale} ${tilt} ${i}`);
 }
});
test('zoom detector does not trigger on static scale or subthreshold pinch noise',()=>{
 let s=updateZoomState(null,4,0);assert.equal(s.changedAt,-Infinity);
 for(let i=1;i<=121;i++)s=updateZoomState(s,4+Math.sin(i)*.005,i*16);assert.equal(s.changedAt,-Infinity);
 s=updateZoomState(s,4.1,2000);assert.equal(s.changedAt,2000);assert.equal(s.scale,4.1);
});
