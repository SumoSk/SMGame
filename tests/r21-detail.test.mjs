import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {LESSON_STEPS} from '../sm1/lesson.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('R21 two physical steps per game tick, default runtime remains unchanged',()=>{
 for(const factor of [1,2]){let motion=0,clock=0,calls=0;const runtime=createCoreRuntime([{onPreStep(dt,frame,now,r,motionDt){clock+=dt;motion+=motionDt;calls++;}}],{motionFactor:factor});let output;runtime.handleMessage({type:'step',steps:30,simDt:1/30},m=>output=m);assert.ok(Math.abs(output.nowSeconds-1)<1e-9);assert.ok(Math.abs(clock-1)<1e-9);assert.ok(Math.abs(motion-factor)<1e-9);assert.equal(calls,30*factor);}
});
test('R21 AI glow is drawn in the world framebuffer using depth test, not HUD',()=>{const a=read('play/andaman.js'),c=read('play/city.js');assert.doesNotMatch(c,/aiOrbs\.draw/);assert.match(a,/if\(showAI\)drawAI\(details,v,center,W,H,ratio\)/);assert.match(a,/G\.depthFunc\(G\.LEQUAL\);G\.depthMask\(false\);G\.enable\(G\.BLEND\)/);assert.match(a,/G\.drawElementsInstanced\(G\.TRIANGLES,aiMesh\.count/);});
test('R21 bilingual dynamic junction and citizen strings plus all tutorial steps',async()=>{globalThis.window={};try{const {englishText}=await import('../sm1/i18n.js');for(const t of ['ทิศทาง 2','ไฟเขียว 8 นาที','แดง · รอ 9','ไฟเหลือง · ทิศทาง 2','✦ อัปเกรดทางแยก AI','สายปาร์ตี้ · คนทำงานกะค่ำ · กำลังเตรียมย้ายออก','บ้านรวย · สายช็อปและใช้เงิน · คะแนนผลงานต่ำ · ปัญหาล่าสุด: เดินทางล่าช้า','ขยัน · สายติดบ้าน · คะแนนผลงานต่ำ · ปัญหาล่าสุด: ยังไม่ระบุ','คลิกแยกบนแผนที่เพื่อปรับทีละจุด · โควต้า AI 3',...LESSON_STEPS.flatMap(x=>[x.title,x.message])])assert.doesNotMatch(englishText(t),/[\u0e01-\u0e3a\u0e40-\u0e4e]/,t);assert.match(read('sm1/lesson.js'),/next.disabled=false/);}finally{delete globalThis.window;}});
