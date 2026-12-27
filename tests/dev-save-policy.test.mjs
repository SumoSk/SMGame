import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedDeveloperToken,requireDeveloperToken,assertDeveloperSession} from '../sm1/account.js';
test('local saves require verified developer role and current session; fail closed',async()=>{
 const old={localStorage:globalThis.localStorage,fetch:globalThis.fetch};let token='',username='sumoskb',allowed=true,fail=false,change=false,requests=[];
 globalThis.localStorage={getItem:()=>token};
 globalThis.fetch=async(url,opt)=>{
  const {action}=JSON.parse(opt.body);requests.push(action);
  if(fail)throw Error('offline');
  if(action==='me')return new Response(JSON.stringify({user:{username}}));
  assert.equal(action,'access');
  if(change)token='new';
  return new Response(JSON.stringify({developer:allowed}));
 };
 try{
  assert.equal(await verifiedDeveloperToken(),null);assert.deepEqual(requests,[]);
  token='member';username='member';assert.equal(await verifiedDeveloperToken(),null);assert.deepEqual(requests,['me']);
  token='dev';username='sumoskb';allowed=false;await assert.rejects(requireDeveloperToken(),/เฉพาะบัญชีผู้สร้าง/);
  allowed=true;assert.equal(await requireDeveloperToken(),'dev');
  token='changed';assert.throws(()=>assertDeveloperSession('dev'),/เฉพาะบัญชีผู้สร้าง/);
  token='dev';fail=true;assert.equal(await verifiedDeveloperToken(),null);
  fail=false;change=true;assert.equal(await verifiedDeveloperToken(),null);
 }finally{for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
});

import {showSaveMenu} from '../sm1/save-menu.js';
test('save menu starts cloud-only; only verified developer sees local options; rejects stale verification',async()=>{
 let html='',open=false,els=new Map(),local=false,cloud=0;
 const $=id=>id==='dialog'?{open}:els.get(id);
 const modal=h=>{html=h;open=true;els=new Map([...h.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{disabled:false}]));};
 const closeModal=()=>{open=false;};
 const api={canUseLocalBackup:async()=>local,cloud:()=>cloud++};
 await showSaveMenu({api,modal,closeModal,$});
 assert.match(html,/id="cloudNative"/);assert.doesNotMatch(html,/id="backup(?:Export|Import|File)"/);
 $('cloudNative').onclick();assert.equal(cloud,1);
 local=true;await showSaveMenu({api,modal,closeModal,$});
 assert.match(html,/id="backupExport"/);assert.match(html,/id="backupImport"/);
 local=false;await showSaveMenu({api,modal,closeModal,$});
 assert.doesNotMatch(html,/id="backup(?:Export|Import|File)"/);
 let approve;const pending=showSaveMenu({api:{...api,canUseLocalBackup:()=>new Promise(r=>{approve=r})},modal,closeModal,$});
 assert.doesNotMatch(html,/id="backup(?:Export|Import|File)"/);
 closeModal();modal('<div id="unrelated">other menu</div>');approve(true);await pending;
 assert.equal(html,'<div id="unrelated">other menu</div>');
 await showSaveMenu({api:{...api,canUseLocalBackup:()=>Promise.reject(Error('offline'))},modal,closeModal,$});
 assert.doesNotMatch(html,/id="backup(?:Export|Import|File)"/);
});
