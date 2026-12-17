import test from 'node:test';import assert from 'node:assert/strict';import {createAIPins} from '../sm1/ai-pins.js';
class El{constructor(){this.children=[];this.style={};this.attrs={};this.hidden=false;this.classList={s:new Set(),toggle:(k,v)=>v?this.classList.s.add(k):this.classList.s.delete(k)};this.nodes=new Map();}setAttribute(k,v){this.attrs[k]=v;}appendChild(b){b.parent=this;this.children.push(b);}remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}querySelector(k){if(!this.nodes.has(k))this.nodes.set(k,new El());return this.nodes.get(k);}focus(){}}
test('R9 AI map pins sleep while off, show real IDs and state, open checkout once, remove obsolete pins',()=>{
 const overlay=new El(),toggle=new El(),calls=[];let projections=0;
 const before=globalThis.document;globalThis.document={createElement:()=>new El(),addEventListener(){}};globalThis.innerWidth=800;globalThis.innerHeight=600;
 try{const pins=createAIPins({overlay,toggle,project:j=>{projections++;return{x:j.x,y:j.y,depth:1}},show:id=>calls.push(['show',id]),upgrade:id=>calls.push(['upgrade',id]),detach:id=>calls.push(['detach',id])});const v={w:800,h:600},s=[{id:7,x:200,y:200,smart:false},{id:8,x:300,y:300,smart:true}];
 pins.update(s,v,0);assert.equal(projections,0);assert.equal(overlay.hidden,true);toggle.onclick();pins.update(s,v,1);assert.equal(overlay.children.length,2);assert.equal(overlay.children[0].textContent,'AI +');assert.equal(overlay.children[1].textContent,'AI ✓');pins.update(s,v,2);assert.equal(projections,2);
 overlay.children[0].onclick({stopPropagation(){}});pins.update(s,v,3);const pop=overlay.children[2];assert.match(pop.innerHTML,/อัปเกรด AI/);pop.querySelector('[data-ai-upgrade]').onclick();assert.deepEqual(calls,[['upgrade',7]]);
 pins.update([s[1]],v,104);assert.equal(overlay.children.length,2);assert.equal(overlay.children[0].textContent,'AI ✓');toggle.onclick();pins.update(s,v,300);assert.equal(overlay.hidden,true);assert.equal(overlay.children.length,0);toggle.onclick();pins.update(s,v,400);assert.equal(overlay.children.length,2);
 }finally{globalThis.document=before;}
});

test('R9 worker echoes snapshot request ID and backup is decodable',async()=>{
 const {starterCity}=await import('../play/roads.js');const {mapOps}=await import('../render/scenarios.js');const {readBackup}=await import('../sm1/backup.js');
 const messages=[];globalThis.self={postMessage:m=>messages.push(m)};
 try{await import('../play/city-worker.js');const map=starterCity();await self.onmessage({data:{type:'editBatch',initial:map,ops:mapOps(map)}});await self.onmessage({data:{type:'savePlay',cloud:true,requestId:94,city:{map,speed:1,camera:{center:{x:195,y:34},scale:16,yaw:0,tilt:.7}}}});const msg=messages.at(-1);assert.equal(msg.type,'cloudReady');assert.equal(msg.requestId,94);assert.equal((await readBackup(msg.blob)).version,2);}finally{delete globalThis.self;}
});
