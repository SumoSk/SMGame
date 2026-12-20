import test from 'node:test';
import assert from 'node:assert/strict';
import {setupCloud} from '../sm1/account.js';
import {createMayorUI} from '../sm1/mayor-ui.js';
class El{
 constructor(doc,id=''){this.doc=doc;this.id=id;this.open=false;this.hidden=false;this.dataset={};this.style={};this.children=[];this.attrs={};this.scrollTop=0;this.value='';this.textContent='';}
 set innerHTML(h){this.html=h;for(const m of h.matchAll(/\bid="([^"]+)"/g))this.doc.ids.set(m[1],new El(this.doc,m[1]));this.buttons=[...h.matchAll(/data-mayor-tab="([^"]+)"/g)].map(m=>{const e=new El(this.doc);e.dataset.mayorTab=m[1];return e;});}
 get innerHTML(){return this.html||'';}
 showModal(){this.open=true;}close(){this.open=false;}
 setAttribute(k,v){this.attrs[k]=v;}
 appendChild(e){this.children.push(e);if(e.id)this.doc.ids.set(e.id,e);return e;}
 querySelector(sel){const k=sel.match(/data-mayor-tab="([^"]+)"/)?.[1];if(k)return this.buttons?.find(b=>b.dataset.mayorTab===k)||null;return null;}
 querySelectorAll(sel){return sel==='button'?this.buttons||[]:[];}
}
function fake(ids){const doc={ids:new Map(),getElementById(id){return this.ids.get(id)||null;},createElement(){return new El(this);}};doc.body=new El(doc,'body');doc.documentElement={lang:'th'};for(const id of ids)doc.ids.set(id,new El(doc,id));globalThis.document=doc;globalThis.window={addEventListener(){}};return doc;}
function event(dataset){return {target:{closest:()=>({dataset,disabled:false})}};}
test('SM1 mayor rail: all tabs, optional work, choice and result dispatch to one worker',()=>{
 const doc=fake(['cityQuickModes','cityLeftRail']),msgs=[],ui=createMayorUI({send:m=>msgs.push(m),showLevel(){},ready:()=>true,onOpen(){}});ui.connect();
 const categories={admin:'การบริหาร',image:'ภาพลักษณ์นายก',fame:'ชื่อเสียงเมือง',government:'รัฐบาล',people:'ประชาชน',business:'เจ้าของกิจการ',integrity:'ความโปร่งใส'};
 const issue={id:19,eventId:'sample',day:0,source:'daily',category:'admin',status:'pending',deadline:1080,choices:[{index:0,title:'ตรวจสอบ',enabled:true,cost:100,payable:100}]};
 const state={categories,scores:Object.fromEntries(Object.keys(categories).map(k=>[k,60])),mayorDay:0,mayorDeadline:1080,mayorExplore:{admin:3},mayorDefinitions:[{id:'sample',title:'งานตรวจสอบ',story:'เรื่องทดสอบ',choices:[{title:'ตรวจสอบ'}]}],duties:[issue],mayorHistory:[],effects:[],money:500000,now:420,level:1,peak:3,pop:3,todayRating:90,tasks:1,quota:{}};
 ui.update(state,true);const rail=doc.getElementById('mayorRail'),panel=doc.getElementById('mayorPanel');assert.equal(rail.buttons.length,5);assert.equal(doc.getElementById('mayorScoreHud'),null);
 for(const [tab,pattern] of [['level',/เลเวลเมือง/],['status',/60\/100/],['effects',/ไม่มีสถานะพิเศษ/],['history',/ยังไม่มีประวัติ/],['issues',/mayor-work-list/]]){ui.open(tab);assert.match(panel.innerHTML,pattern);}
 panel.onclick(event({mayorOpen:'19'}));assert.match(panel.innerHTML,/เรื่องทดสอบ/);assert.match(panel.innerHTML,/data-mayor-choice="0"/);panel.onclick(event({mayorChoice:'0'}));assert.deepEqual(msgs.at(-1),{type:'cityAction',op:'choose',id:19,index:0});
 ui.update({...state,duties:[{...issue,status:'success',selected:0,choices:[]}],mayorHistory:[{id:19,eventId:'sample',report:'สำเร็จจริง',at:421,details:{cashDelta:-100}}]},true);assert.match(panel.innerHTML,/สำเร็จจริง/);assert.match(panel.innerHTML,/เงินที่เพิ่มหรือลด/);ui.close();assert.equal(panel.hidden,true);
});
test('account profile is separate from cloud slots; password action and save list use existing endpoints',async()=>{
 const doc=fake(['memberGate','memberForm','memberNotice','dialog','dialogContent','memberClose','memberBack','memberTitle','memberSubmit','memberEmail','memberPassword','memberLogin','memberRegister','memberNameLabel','memberRepeatWrap','memberRepeatLabel','memberRepeat']);
 const store=new Map([['smcity2.session.v1','mock-token']]);globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const calls=[];globalThis.fetch=async(url,opts)=>{calls.push({url,opts});if(url.endsWith('smcity2-cloud'))return new Response(JSON.stringify({slots:[{slot:'1',revision:'2026-12-18T00:00:00Z'}]}));return new Response(JSON.stringify({user:{username:'ทดสอบ'}}));};
 const open=setupCloud(async()=>new Blob());await open('account');assert.match(doc.getElementById('dialogContent').innerHTML,/account-identity/);assert.match(doc.getElementById('dialogContent').innerHTML,/ทดสอบ/);assert.doesNotMatch(doc.getElementById('dialogContent').innerHTML,/save-slot-card/);
 for(const [id,value] of [['accountOldPassword','old'],['accountNewPassword','new'],['accountConfirmPassword','new']])doc.getElementById(id).value=value;
 await doc.getElementById('accountChangePassword').onclick();assert.deepEqual(JSON.parse(calls.at(-1).opts.body),{action:'change-password',oldPassword:'old',newPassword:'new'});
 doc.getElementById('accountClose').onclick();await open('saves');assert.match(doc.getElementById('dialogContent').innerHTML,/save-slot-card/);assert.match(doc.getElementById('dialogContent').innerHTML,/onlineLoad0/);assert.match(doc.getElementById('dialogContent').innerHTML,/onlineCreate1/);assert.equal(calls.at(-1).opts.headers['x-action'],'list');
});
