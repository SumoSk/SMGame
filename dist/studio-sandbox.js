// Bootstrap reuses the production renderer and engine; no separate traffic engine.
import {captureStudioBuilding} from './renderer3d.js?v=7.4.4-studio-sandbox-20261211';
import {checkModel} from './studio-final-schema.js';
import {resolveFinal,finalFingerprint,originalEnvelope} from './studio-final-runtime.js';
export function receiveSandboxConfig(){
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{window.removeEventListener('message',receive);reject(Error('Studio sandbox configuration timeout'))},12000);
  function receive(e){if(e.source!==window.parent||e.origin!==location.origin||e.data?.type!=='smcity-sandbox-config')return;
   clearTimeout(timeout);window.removeEventListener('message',receive);resolve(e.data.config||{});
  }
  window.addEventListener('message',receive);window.parent.postMessage({type:'smcity-sandbox-ready'},location.origin);
 });
}
export function prepareSandboxModel(model,CATALOG,KINDS,parking){
 const m=checkModel(model),key=m.assetKey,cap=captureStudioBuilding(key,CATALOG,KINDS,parking);
 const pkg={releaseVersion:1,originalFingerprint:finalFingerprint(originalEnvelope(key,cap)),model:m};
 const release=resolveFinal(key,{[key]:{active:'sandbox',versions:{sandbox:pkg}}},cap);
 if(!release)throw Error('โมเดล Draft นี้ยังไม่รองรับตัวแสดงผลของเกม');
 return {key,release};
}
