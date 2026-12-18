import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_ROAD_SPECS} from '../core/road-network.js';
import {AI_GROUND_GEOMETRY,createAIOrbs} from '../sm1/ai-orb.js';
import {recordMissionFailure,missionFailureSummary} from '../sm1/mission-failures.js';
import {perspectiveProject} from '../render/camera.js';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('R20 doubles road speed limits without changing vehicle motion formulas',()=>{assert.deepEqual(Object.values(DEFAULT_ROAD_SPECS).map(x=>x.speedLimit),[4.4,7.2,10.4,8]);});
test('R20 AI marker matches SM1 world-plane radii and four corners, not a camera-facing sprite',()=>{const g=AI_GROUND_GEOMETRY;for(const [key,r] of [['halo',1.05],['outer',.77],['inner',.48],['spark',.085]])for(const [x,y] of g[key])assert.ok(Math.abs(Math.hypot(x,y)-r)<1e-10);assert.equal(g.corners.length,4);let pts=[];const c={save(){},restore(){},setTransform(){},beginPath(){},moveTo(x,y){pts.push([x,y]);},lineTo(x,y){pts.push([x,y]);},closePath(){},fill(){}};const v={w:900,h:700,scale:40,tilt:.77,yaw:.7,ox:450,oy:350};createAIOrbs().draw(c,[{id:1,smart:true,x:0,y:0}],(p,v)=>perspectiveProject(p.x,p.y,0,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw),v,1,0);assert.equal(pts.length,144);const halo=pts.slice(0,32);const w=Math.max(...halo.map(p=>p[0]))-Math.min(...halo.map(p=>p[0])),h=Math.max(...halo.map(p=>p[1]))-Math.min(...halo.map(p=>p[1]));assert.ok(w>h);});
test('R20 failure summary groups exact recorded causes, sorts, preserves legacy unknown and JSON save round trip',()=>{const d={total:7,ontime:2};recordMissionFailure(d,'work','late','ถึงหลังเวลาที่กำหนด');recordMissionFailure(d,'work','late','ถึงหลังเวลาที่กำหนด');recordMissionFailure(d,'park','unavailable','ไม่มีเส้นทาง');recordMissionFailure(d,'home','ontime');recordMissionFailure(d,'pub','cancelled');const out=missionFailureSummary(JSON.parse(JSON.stringify(d)));assert.equal(out[0][0],'ที่ทำงานสาย');assert.equal(out[0][1].count,2);assert.equal(out.reduce((n,[,g])=>n+g.count,0),5);assert.ok(out.some(([k])=>k==='ไม่ทราบสาเหตุย้อนหลัง'));assert.ok(out.some(([k])=>k==='สวนไปไม่ถึง'));assert.deepEqual(missionFailureSummary({total:0,ontime:0}),[]);});
test('R20 checkout bilingual source, travel counters and account viewport sizing',async()=>{const old=globalThis.window;globalThis.window={};try{const {englishText}=await import('../sm1/i18n.js');for(const t of ['เที่ยวรวม','ระหว่างทาง','จบเที่ยว','360.0 นาที ÷ 2 เที่ยว','#12 · ≥ 180.0 นาที','อัปเกรดทางแยก AI','ระบบควบคุมสัญญาณจราจรอัจฉริยะ','แยกที่เลือก','ติดตั้งระบบ AI 1 แยก','ราคาติดตั้ง','งบประมาณหลังซื้อ','โควต้า AI คงเหลือ','ยืนยันการติดตั้ง','ใช้โควต้า AI ฟรี 1 จุด','จุด','ที่ทำงานสาย','สวนไปไม่ถึง','ไม่ทราบสาเหตุย้อนหลัง','ข้อมูลก่อนเริ่มบันทึกสาเหตุ'])assert.doesNotMatch(englishText(t),/[ก-ฮ]/,t);assert.doesNotMatch(read('sm1/ui.js'),/missionFailureSummary|missionSuccess|missionFailed|c[.]day[.]ontime|ภารกิจสำเร็จ|ไม่สำเร็จ/);assert.doesNotMatch(read('index.html'),/missionSuccess|missionFailed|missionFailureSummary|ภารกิจไม่สำเร็จ|✓ สำเร็จ/);for(const id of ['travelTotalCount','travelActiveCount','travelTotalDetails','travelActiveDetails'])assert.ok(read('index.html').includes('id="'+id+'"'));assert.match(read('index.html'),/r20-account-fit/);assert.match(read('index.html'),/height:fit-content!important;min-height:0!important/);}finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}});

test('R33.2 visible average label precedes minutes and tax, no early warning on the status button',async()=>{
 const html=read('index.html');
 assert.match(html,/id="travelAverageLabel">เวลาเดินทางเฉลี่ย<[/]small><b id="missionMoodValue">N[/]A<[/]b><small id="travelTax">/);
 assert.doesNotMatch(html+read('play/city.js'),/ใกล้สาย|😥/);
 const old=globalThis.window;globalThis.window={};
 try{
  const {englishText}=await import('../sm1/i18n.js');
  assert.equal(englishText('เวลาเดินทางเฉลี่ย'),'Average travel time');
  for(const verb of ['ซ่อน','แสดง'])assert.doesNotMatch(englishText(verb+'สถานะรถและอาคาร · 😡 เมื่อเลยเวลาที่ควรถึง'),/[ก-ฮ]/);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old}
});
