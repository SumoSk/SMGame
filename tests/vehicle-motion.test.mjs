import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotion} from '../play/vehicle-motion.js';
function frame(m,x,a,t,id=12){const f=new Float32Array(6),u=new Uint32Array(f.buffer);f[0]=x;f[1]=4;f[2]=a;u[5]=123;m.receive(f,u,1,[id],[],t,t/1000);}
function check(assert){
 let m=createMotion();frame(m,0,0,0);frame(m,.3,0,33);const x=m.sample(12,.3,4,0,123,0,49).x;frame(m,.6,0,49);const y=m.sample(12,.6,4,0,123,0,49).x;
 assert(x>0&&x<.3&&Math.abs(x-y)<1e-6&&m.sample(13,.6,4,0,123,0,49).x===.6,"continuity");
 m=createMotion();frame(m,0,3.1,0);frame(m,.3,-3.1,33);assert(Math.abs(m.sample(12,.3,4,-3.1,123,0,49).angle)>3,"angle");m.receive(null,null,0,[],[{agent:12,x:.4,y:4,angle:-3.1,colorRGBA:123}],66,.066);assert(m.sample(12,.4,4,-3.1,123,1,70).x<.4,"handoff");frame(m,20,0,99);assert(m.sample(12,20,4,0,123,0,99).x===20,"teleport");
}
test('stable vehicle interpolation and handoff',()=>check(assert.ok));
