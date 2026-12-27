import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {packCity,unpackCity} from '../play/cloud-codec.js';
import {stageCloudSave,takeCloudSave,readPlaySave} from '../play/local-save.js';
import {starterCity} from '../play/roads.js';
import {mapOps} from '../render/scenarios.js';

function archive(manifest,bytes=Buffer.alloc(0),override){
 const header=Buffer.from(JSON.stringify(manifest));const size=Buffer.alloc(4);size.writeUInt32BE(override??header.length);
 return new Blob([gzipSync(Buffer.concat([size,header,bytes]))]);
}
test('backup graph rejects malformed sizes, references, typed arrays and object entries',async()=>{
 for(const blob of [new Blob([gzipSync('x')]),archive(['SMCITY2/1',[]]),archive(['SMCITY2/1',[['a',[]]]],undefined,999999),
  archive(['SMCITY2/1',[null]]),archive(['SMCITY2/1',[['a',{}]]]),archive(['SMCITY2/1',[['Uint32Array',3]]],Buffer.alloc(3)),
  archive(['SMCITY2/1',[['a',[[9]]]]]),archive(['SMCITY2/1',[['a',[[0,1]]]]]),archive(['SMCITY2/1',[['a',[["n","bad"]]]]]),
  archive(['SMCITY2/1',[['m',[[1]]]]]),archive(['SMCITY2/1',[['o',[['__proto__',null]]]]]),archive(['SMCITY2/1',[['o',[['x',1],['x',2]]]]])]){
  await assert.rejects(unpackCity(blob),/ไฟล์เซฟไม่สมบูรณ์/);
 }
 const a={x:new Uint32Array([0,5,7]),n:NaN,i:Infinity,u:undefined};a.self=a;a.map=new Map([[a,a.x]]);a.set=new Set([a]);
 const b=await unpackCity(await packCity(a));assert.equal(b.self,b);assert.equal(b.map.get(b),b.x);assert.ok(b.set.has(b));assert.deepEqual(b.x,a.x);assert.ok(Number.isNaN(b.n));assert.equal(b.i,Infinity);assert.equal(b.u,undefined);
});

// In-memory IndexedDB contract mock: requests complete before their transaction;
// structured clone models durable records, not browser implementation details.
function fakeDB(records){return {open(){const req={};queueMicrotask(()=>{req.result={close(){},transaction(){let pending=0;const tx={};const request=fn=>{const r={};pending++;queueMicrotask(()=>{r.result=fn();r.onsuccess?.();if(!--pending)queueMicrotask(()=>tx.oncomplete?.());});return r;};tx.objectStore=()=>({get:k=>request(()=>structuredClone(records.get(k))),put:(v,k)=>request(()=>{records.set(k,structuredClone(v));return k;}),delete:k=>request(()=>records.delete(k))});return tx;}};req.onsuccess?.();});return req;}};}
test('staged cloud/import saves never use or delete the local save; invalid input is retained and replacement is cleaned up',async()=>{
 const old={self:globalThis.self,indexedDB:globalThis.indexedDB,sessionStorage:globalThis.sessionStorage};const messages=[];
 globalThis.self={postMessage:m=>messages.push(m)};
 const records=new Map(),session=new Map();globalThis.indexedDB=fakeDB(records);globalThis.sessionStorage={getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)};
 try{
  await import('../play/city-worker.js');const map=starterCity();await self.onmessage({data:{type:'editBatch',initial:map,ops:mapOps(map)}});
  await self.onmessage({data:{type:'savePlay',viaPage:true,city:{map,speed:1,camera:{center:{x:195,y:34},scale:16,yaw:0,tilt:.7}}}});
  const valid=messages.at(-1).data;assert.equal(messages.at(-1).type,'storeCity');
  records.set('latest',structuredClone(valid));
  await stageCloudSave(valid);const first=session.get('smcity2.incoming');assert.ok(records.has(first));
  await stageCloudSave(valid);const second=session.get('smcity2.incoming');assert.notEqual(second,first);assert.ok(!records.has(first));
  assert.equal((await takeCloudSave()).version,2);assert.ok(!records.has(second));assert.equal(session.size,0);assert.equal((await readPlaySave()).version,2);
  await stageCloudSave(valid);const third=session.get('smcity2.incoming');records.delete(third);
  await assert.rejects(takeCloudSave(),/โหลดเซฟไม่ได้|ข้อมูล/);assert.equal(session.get('smcity2.incoming'),third);assert.ok(records.has('latest'));
  records.set(third,{version:2});await assert.rejects(takeCloudSave(),/โหลดเซฟไม่ได้|ข้อมูล/);assert.ok(records.has(third));
  await stageCloudSave(valid);assert.ok(!records.has(third));assert.ok(records.has('latest'));
  await stageCloudSave(valid,{developerOnly:true});const dev=session.get('smcity2.incoming');assert.match(dev,/^incoming-dev-/);
  await assert.rejects(takeCloudSave({authorizeDeveloper:async()=>false}),/เฉพาะบัญชีผู้สร้าง/);
  assert.equal(session.size,0);assert.ok(!records.has(dev));assert.ok(records.has('latest'));
  await stageCloudSave(valid,{developerOnly:true});assert.equal((await takeCloudSave({authorizeDeveloper:async()=>true})).version,2);
  assert.equal(session.size,0);assert.ok(records.has('latest'));
  await self.onmessage({data:{type:'savePlay',city:{map,speed:1,camera:{center:{x:195,y:34},scale:16,yaw:0,tilt:.7}}}});
  assert.equal(messages.at(-1).type,'playSaveError');assert.ok(!records.has('managed-v1'));
 }finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
