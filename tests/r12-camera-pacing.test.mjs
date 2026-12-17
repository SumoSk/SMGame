import test from 'node:test';import assert from 'node:assert/strict';
import {nextDrawTime,overlayDpr,panAnchor} from '../play/frame-pacing.js';
import {projectGround,perspectiveUnproject,CITY_TILT} from '../render/camera.js';
import fs from 'node:fs';
test('display pacing retains 60 draws/sec on common high refresh rates',()=>{
 for(const hz of [60,90,120,144,165,240]){let last=null,count=0;for(let i=0;i<hz*10;i++){const t=nextDrawTime(last,i*1000/hz);if(t!==null){last=t;count++;}}assert.ok(count>=598&&count<=602,`${hz}: ${count}`);}
 assert.equal(nextDrawTime(100,200),200);assert.equal(nextDrawTime(200,201),null);
});
test('camera panning holds the initial world point under the pointer without drift',()=>{
 for(const yaw of [0,.7,1.8,4.3]){const center={x:195,y:34},w=1920,h=1080,scale=18;
  const world=(x,y)=>{const p=projectGround(center.x,center.y,0,0,scale,CITY_TILT,yaw);return perspectiveUnproject(x,y,w,h,w/2-p.x,h/2-p.y,scale,CITY_TILT,yaw)};
  const anchor=world(960,540);for(let i=0;i<400;i++){const x=960+240*Math.sin(i/20),y=540+180*Math.cos(i/20);panAnchor(center,anchor,world(x,y));const q=world(x,y);assert.ok(Math.hypot(q.x-anchor.x,q.y-anchor.y)<1e-8);}
  panAnchor(center,anchor,world(960,540));assert.ok(Math.hypot(center.x-195,center.y-34)<1e-8);
 }
});
test('overlay stays within the same pixel budget as the main renderer',()=>{for(const [w,h] of [[1920,1080],[2560,1440],[3840,2160],[844,390]]){const d=overlayDpr(w,h,2);assert.ok(d<=2&&w*h*d*d<=3550000.001);}});
test('one page entry and one worker, legacy building renderer initialized only on demand',()=>{const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');assert.equal((read('../index.html').match(/<script[^>]+src="sm1\/start\.js/g)||[]).length,1);assert.equal((read('../play/city.js').match(/= createCoreBridge\(/g)||[]).length,1);assert.match(read('../play/city.js'),/Symbol\.for\('smcity2\.active-game'\)/);assert.doesNotMatch(read('../render/district.js'),/^initModels\(\);/m);});
