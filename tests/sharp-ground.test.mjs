import test from 'node:test';
import assert from 'node:assert/strict';
import {sharpGroundCache,updateProjectionMotion,coversGroundRect} from '../play/ground-cache.js';
import {perspectiveSource} from '../render/camera.js';
test('sharp projected cache respects texture budget and covers visible plane',()=>{
 for(const [w,h] of [[390,844],[844,390],[1614,928],[1920,1080],[3840,2160],[7680,4320]])for(const tilt of [.574,.766,.978])for(const dpr of [1,1.25,1.5,2])for(const maxTex of [2048,4096]){const needed=perspectiveSource(w,h,tilt),c=sharpGroundCache(needed,w,h,dpr,maxTex);assert.ok(c.sw*c.sh<=6000000);assert.ok(c.sw<=maxTex&&c.sh<=maxTex);assert.ok(coversGroundRect(c.rect,needed));}
 const c=sharpGroundCache(perspectiveSource(1614,928,.766),1614,928,1);assert.ok(c.dpr>=1);
});
test('orbit settles to sharp cache while static projection keeps pan cache',()=>{let s=updateProjectionMotion(null,0,.766,4,0);assert.equal(s.changedAt,-Infinity);s=updateProjectionMotion(s,0,.766,4,16);assert.equal(s.changedAt,-Infinity);s=updateProjectionMotion(s,.1,.766,4,32);assert.equal(s.changedAt,32);s=updateProjectionMotion(s,.1,.766,4,300);assert.equal(s.changedAt,32);});
