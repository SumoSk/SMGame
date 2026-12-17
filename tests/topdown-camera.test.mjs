import test from 'node:test';
import assert from 'node:assert/strict';
import {projectGround,perspectiveProject,perspectiveUnproject} from '../render/camera.js';
test('top-down construction and screen coordinates coincide at tilt 1 yaw 0',()=>{for(const [w,h] of [[390,844],[844,390],[1614,928],[1920,1080]])for(const scale of [.2,4,24,76])for(const center of [{x:195,y:34},{x:-120,y:630}])for(const p of [{x:0,y:0},{x:100,y:200},{x:195,y:34}]){const origin=projectGround(center.x,center.y,0,0,scale,1,0),ox=w/2-origin.x,oy=h/2-origin.y,q=projectGround(p.x,p.y,ox,oy,scale,1,0),projected=perspectiveProject(p.x,p.y,0,w,h,ox,oy,scale,1,0),r=perspectiveUnproject(q.x,q.y,w,h,ox,oy,scale,1,0);assert.ok(Math.hypot(projected.x-q.x,projected.y-q.y)<1e-7);assert.ok(Math.hypot(r.x-p.x,r.y-p.y)<1e-7);}});
