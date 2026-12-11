import * as THREE from '../dist/vendor/three.module.js';
import {captureStudioBuilding} from '../dist/renderer3d.js';
import {CATALOG,KINDS,lotPoint,lotSlots,parkingVisuals,SOURCE_REVISION} from './registry.js';
import {checkModel,ASSETS} from '../supabase/functions/smgame-asset-studio/schema.js';
import {applyPatch,modelDiff,modelFingerprint} from './ai-patch.js';
import {readStudioToken,readStudioBridge} from './auth.js?v=20261211-auth3';
import {STUDIO_FINAL_MODELS} from '../dist/studio-final-models.js';
import {resolveFinal} from '../dist/studio-final-runtime.js';
const $=id=>document.getElementById(id), clone=v=>structuredClone(v);
const base='https://jeqbyhzbpivscsduwkcj.supabase.co/functions/v1/', apiKey='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const token=()=>{let bridge=null;try{bridge=readStudioBridge(sessionStorage);}catch{}if(bridge)return bridge;try{return readStudioToken(localStorage);}catch{return null;}};
// Direct Studio visits should return to the normal game, not a nonexistent recovery save.
try{if(!sessionStorage.getItem('smcity-studio-resume'))$('backToGame').href='../';}catch{}
async function request(endpoint,action,fields={}){
 const t=token();if(!t)throw Error('ไม่พบเซสชันจากเกม กรุณาเปิดเมนู Studio จากในเกมโดยตรง');
 const res=await fetch(base+endpoint,{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(20000)});
 const data=await res.json();if(!res.ok){if(res.status===401)throw Error('เซสชันหมดอายุ กรุณากลับเข้าเกมเพื่อเข้าสู่ระบบใหม่');if(res.status===403&&endpoint==='smgame-creator-presence')throw Error(data.message||'บัญชีนี้ไม่มีสิทธิ์ผู้สร้าง');throw Error(data.message||'HTTP '+res.status);}return data;
}
const notice=s=>{$('notice').textContent=s||'';}, status=s=>{$('status').textContent=s;};
let active='',capture,original=[],draft=[],selected='',history=[],future=[],showOriginal=false,night=false,layers=true,dirty=false,saveTimer=0,editEpoch=0,saveFlight=null,selectEpoch=0,loading=false,switching=false,requestId=null,lastSaved='',lastSavedId=null,aiPreview=null;
let scene,camera,renderer,group,overlay,grid,hemi,sun,az=.8,el=.65,radius=16,target=new THREE.Vector3(),drag=null,scheduled=false;
const roles=['architecture','wall','window','roof','column','door','decoration','light','unknown'];
const keys=['x','y','z','sx','sy','sz','rx','ry','rz'];
function init3D(){
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.05,500);
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));$('view').append(renderer.domElement);
 hemi=new THREE.HemisphereLight(0xffffff,0x647587,2);sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(10,18,7);scene.add(hemi,sun);
 group=new THREE.Group();overlay=new THREE.Group();scene.add(group,overlay);grid=new THREE.GridHelper(100,100,0x5c6974,0x34424c);grid.position.y=-.02;scene.add(grid);
 new ResizeObserver(()=>{const v=$('view');renderer.setSize(Math.max(1,v.clientWidth),Math.max(1,v.clientHeight),false);camera.aspect=Math.max(1,v.clientWidth)/Math.max(1,v.clientHeight);camera.updateProjectionMatrix();draw();}).observe($('view'));
 const c=renderer.domElement;
 c.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,moved:false};c.setPointerCapture(e.pointerId)});
 c.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;az-=dx*.008;el=Math.max(.08,Math.min(1.48,el+dy*.008));drag.x=e.clientX;drag.y=e.clientY;draw()});
 c.addEventListener('pointerup',e=>{if(drag&&!drag.moved&&!showOriginal){const rect=c.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);const hit=ray.intersectObjects(group.children).find(h=>h.object.userData.partId);if(hit){selected=hit.object.userData.partId;updateParts();rebuild()}}drag=null});
 c.addEventListener('pointercancel',()=>drag=null);
 c.addEventListener('wheel',e=>{e.preventDefault();radius=Math.max(2,Math.min(150,radius*Math.exp(e.deltaY*.001)));draw()},{passive:false});
}
function draw(){if(!renderer||scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;camera.position.set(target.x+radius*Math.cos(el)*Math.sin(az),target.y+radius*Math.sin(el),target.z+radius*Math.cos(el)*Math.cos(az));camera.lookAt(target);renderer.render(scene,camera)})}
function clear(g){for(const child of [...g.children]){g.remove(child);child.material?.dispose();if(child.userData.ownedGeometry)child.geometry?.dispose()}}
function make(p,locked=false){const geometry=capture.geometries.get(p.geometry);if(!geometry)return;
 const material=new THREE.MeshStandardMaterial({color:p.color,roughness:p.finish==='glass'?.22:p.finish==='metal'?.36:.78,metalness:p.finish==='metal'?.48:0,emissive:p.glow&&night?p.color:0x000000,emissiveIntensity:p.glow&&night?1.2:0,transparent:p.glow,opacity:p.glow?(night?.9:0):1,depthWrite:!p.glow});
 if(!locked&&p.id===selected&&!showOriginal){material.emissive.set(0x267d90);material.emissiveIntensity=.5}
 const m=new THREE.Mesh(geometry,material);m.position.set(p.x,p.y,p.z);m.scale.set(p.sx,p.sy,p.sz);m.rotation.set(p.rx,p.ry,p.rz);if(!locked)m.userData.partId=p.id;group.add(m);
}
function marker(x,z,w,d,color){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.025,d),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.46,depthWrite:false}));m.position.set(x,.125,z);m.userData.ownedGeometry=true;overlay.add(m)}
function rebuild(){if(!capture)return;clear(group);clear(overlay);for(const p of capture.locked)make(p,true);for(const p of showOriginal?original:(aiPreview?.model.parts??draft))make(p);
 const t=CATALOG[active],b={key:active,id:1,x:0,y:0,rotation:0};
 if(layers){for(const slot of lotSlots(b))marker(slot.u,slot.v,Math.max(.12,t.parkingPitch-.045),1.02,0xffd069);for(const rect of parkingVisuals(b))if(rect.color==='#58666a'||rect.color==='#465e65')marker(rect.u,rect.v,rect.w,rect.h,0x45aef5);for(const [u,c] of [[t.frontageEntranceU??.45,0x54e59b],...(t.dualParking?[[t.parkingExitA,0xff856a],[t.parkingExitB,0xff856a]]:[[t.frontageExitU??t.plotWidth-.45,0xff856a]])])marker(u,t.plotHeight-.15,.32,.30,c)}
 scene.background=new THREE.Color(night?0x101b32:0x8ca9b9);hemi.intensity=night?.42:2;sun.intensity=night?.25:2;
 $('metrics').textContent=t.name+' · '+t.plotWidth+' × '+t.plotHeight+' · '+t.parkingCapacity+' ช่องจอด · '+draft.length+' ชิ้นส่วน · '+(showOriginal?'Original':aiPreview?'AI Preview (ยังไม่บันทึก)':'Draft')+' · งบชิ้นส่วน '+ASSETS[active].limit+' · Functional layer: '+(layers?'ON':'OFF');draw()
}
function cameraHome(){const t=CATALOG[active];target.set(t.plotWidth/2,Math.min(3,Math.max(...draft.map(p=>p.y),0)/2),t.plotHeight/2);radius=Math.max(t.plotWidth,t.plotHeight,Math.max(...draft.map(p=>p.y+p.sy),0))*1.65+4;az=.8;el=.65;draw()}
function updateParts(){const el=$('parts');el.replaceChildren();for(const p of draft){const o=new Option(p.id+' · '+p.role,p.id);el.add(o)}el.value=selected;const p=draft.find(v=>v.id===selected);$('properties').replaceChildren();if(!p)return;
 for(const k of keys){const l=document.createElement('label'),i=document.createElement('input');l.textContent=k;i.type='number';i.step='.05';i.value=p[k];i.disabled=showOriginal||!!aiPreview;i.onchange=()=>{const n=Number(i.value);if(!Number.isFinite(n)||(k.startsWith('s')&&n<=0)){i.value=p[k];return}change(()=>p[k]=n)};l.append(i);$('properties').append(l)}
 for(const k of ['color','finish','role']){const l=document.createElement('label'),i=k==='role'?document.createElement('select'):document.createElement('input');l.textContent=k;if(k==='role')for(const v of roles)i.add(new Option(v,v));i.value=p[k];if(k==='color'&&/^#[0-9a-f]{6}$/i.test(p.color))i.type='color';i.disabled=showOriginal||!!aiPreview;i.onchange=()=>change(()=>p[k]=i.value);l.append(i);$('properties').append(l)}
}
function change(fn){if(showOriginal||loading||switching||!active||aiPreview)return;const old=clone(draft),oldSelection=selected;try{fn();validate(draft)}catch(e){draft=old;selected=oldSelection;notice(e.message);updateParts();return}history.push(old);if(history.length>35)history.shift();future=[];changed()}
function changed(){clearAIPreview(false);dirty=true;editEpoch++;requestId=crypto.randomUUID();updateParts();rebuild();clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveRevision(false),5000)}
function validate(parts){checkModel({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts});}
function envelope(){return {schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts:clone(draft)}}
function validateEnvelope(v){checkModel(v);if(v.assetKey!==active)throw Error('JSON ไม่ตรงกับอาคาร');return v.parts}
function catalog(){const q=$('search').value.toLowerCase();$('catalog').replaceChildren();for(const t of Object.values(CATALOG)){if(![t.name,t.key].some(v=>v.toLowerCase().includes(q)))continue;const b=document.createElement('button');b.textContent=t.name+(t.legacyOnly?' · Legacy':'');b.classList.toggle('active',t.key===active);b.onclick=()=>selectAsset(t.key);$('catalog').append(b)}}
async function selectAsset(key){
 if(key===active||loading||switching)return;
 if(aiPreview&&!confirm('ยกเลิก AI Preview ที่ยังไม่ยืนยันหรือไม่?'))return;
 clearAIPreview();switching=true;
 try{
  if(dirty){await saveRevision(false);if(dirty&&!confirm('บันทึกบน Supabase ไม่สำเร็จ เปลี่ยนอาคารโดยทิ้งแบบร่างที่ยังไม่บันทึกหรือไม่?'))return;}
  if(saveFlight)await saveFlight;
  clearTimeout(saveTimer);loading=true;const epoch=++selectEpoch;
  const next=captureStudioBuilding(key,CATALOG,KINDS,{lotPoint,lotSlots,parkingVisuals});
  active=key;capture=next;original=next.editable.map(p=>({...p,role:'architecture'}));draft=clone(original);selected=draft[0]?.id||'';
  history=[];future=[];dirty=false;showOriginal=false;editEpoch++;requestId=null;lastSaved='';lastSavedId=null;
  const published=resolveFinal(key,STUDIO_FINAL_MODELS,capture);
  $('publishedState').textContent=published?'Final: '+published.id:'Final: Original';$('restoreFinal').disabled=!published;
  if(published){draft=clone(published.parts);selected=draft[0]?.id||'';}
  $('assetName').textContent=CATALOG[key].name;catalog();updateParts();rebuild();cameraHome();
  const revisions=await loadVersions();
  if(epoch!==selectEpoch)return;
  const latest=revisions.find(r=>r.source_revision===SOURCE_REVISION);
  if(latest){const r=await request('smgame-asset-studio','get',{id:latest.id,assetKey:key});if(epoch!==selectEpoch)return;draft=clone(validateEnvelope(r.model));lastSaved=JSON.stringify(envelope());lastSavedId=latest.id;selected=draft[0]?.id||'';updateParts();rebuild();}
 }catch(e){notice('เปิดอาคารหรือโหลดแบบร่างไม่ได้: '+e.message)}
 finally{loading=false;switching=false}
}
async function loadVersions(){
 const key=active,epoch=selectEpoch;$('versions').replaceChildren(new Option('เลือกเวอร์ชัน',''));
 try{
  const v=await request('smgame-asset-studio','list',{assetKey:key});
  if(key!==active||epoch!==selectEpoch)return [];
  const revisions=v.revisions||[];
  for(const rev of revisions){const o=new Option(new Date(rev.created_at).toLocaleString('th-TH')+(rev.source_revision!==SOURCE_REVISION?' · รุ่นเก่า':''),rev.id);o.disabled=rev.source_revision!==SOURCE_REVISION;$('versions').add(o)}
  status('Supabase workspace พร้อมใช้งาน');return revisions;
 }catch(e){if(epoch===selectEpoch){status('Supabase workspace ยังไม่พร้อม');notice('ยังบันทึกแบบร่างบนเซิร์ฟเวอร์ไม่ได้: '+e.message)}return []}
}
async function saveRevision(manual=true){
 if(!active||loading||(!dirty&&!manual))return;
 clearTimeout(saveTimer);
 if(saveFlight){await saveFlight;if(dirty)return saveRevision(false);return;}
 const payload=envelope(),signature=JSON.stringify(payload),epoch=editEpoch,key=active;
 if(signature===lastSaved){dirty=false;return;}
 if(!dirty&&!requestId)requestId=crypto.randomUUID();
 const id=requestId||crypto.randomUUID();requestId=id;
 saveFlight=(async()=>{try{
  checkModel(payload);await request('smgame-asset-studio','save',{model:payload,requestId:id});
  if(key===active){lastSaved=signature;lastSavedId=id;if(epoch===editEpoch){dirty=false;requestId=null;status('บันทึกแบบร่างแล้ว');}await loadVersions();}
 }catch(e){if(key===active){status('ยังไม่ได้บันทึก');notice(e.message+' — Export draft JSON เก็บไว้ได้ชั่วคราว')}}})();
 try{await saveFlight}finally{saveFlight=null;}
 if(dirty&&epoch!==editEpoch){clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveRevision(false),5000);}
}
$('search').oninput=catalog;$('parts').onchange=()=>{selected=$('parts').value;updateParts();rebuild()};
$('original').onclick=()=>{showOriginal=!showOriginal;updateParts();rebuild()};$('night').onclick=()=>{night=!night;rebuild()};$('layers').onclick=()=>{layers=!layers;rebuild()};$('home').onclick=cameraHome;
$('undo').onclick=()=>{if(!history.length||showOriginal||loading||switching||aiPreview)return;future.push(clone(draft));draft=history.pop();changed()};$('redo').onclick=()=>{if(!future.length||showOriginal||loading||switching||aiPreview)return;history.push(clone(draft));draft=future.pop();changed()};
$('add').onclick=()=>change(()=>{const t=CATALOG[active];selected='new-'+crypto.randomUUID();draft.push({id:selected,layer:'visual',geometry:capture.box,role:'architecture',color:'#a3b2bc',finish:'matte',glow:false,x:t.plotWidth/2,y:1,z:t.plotHeight/2,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0})});
$('duplicate').onclick=()=>{const p=draft.find(x=>x.id===selected);if(p)change(()=>{selected='new-'+crypto.randomUUID();draft.push({...p,id:selected})})};$('remove').onclick=()=>change(()=>{draft=draft.filter(p=>p.id!==selected);selected=draft[0]?.id||''});
function clearAIPreview(render=true){
 aiPreview=null;$('aiReview').hidden=true;$('aiApply').disabled=true;$('aiCancel').disabled=true;
 if(render&&capture){updateParts();rebuild();}
}
function prepareAI(text){
 if(!active||loading||switching)throw Error('รอให้อาคารโหลดเสร็จก่อน');
 if(text.length>2000000)throw Error('JSON ใหญ่เกิน 2 MB');
 const raw=JSON.parse(text),before=envelope(),model=raw.patchVersion===1?applyPatch(before,raw):checkModel(raw);
 if(model.assetKey!==active)throw Error('JSON ไม่ตรงกับอาคาร');
 const diff=modelDiff(before,model);if(!diff.added.length&&!diff.removed.length&&!diff.updated.length)throw Error('ไม่มีชิ้นส่วนที่เปลี่ยนแปลง');
 aiPreview={model:clone(model),fingerprint:modelFingerprint(before),diff};showOriginal=false;
 $('aiReview').hidden=false;$('aiApply').disabled=false;$('aiCancel').disabled=false;
 $('aiSummary').textContent='เพิ่ม '+diff.added.length+' · แก้ '+diff.updated.length+' · ลบ '+diff.removed.length+' ชิ้น';
 const items=[...diff.added.map(id=>'+ '+id),...diff.updated.map(p=>'~ '+p.id+' : '+p.fields.join(', ')),...diff.removed.map(id=>'- '+id)];
 $('aiDetails').textContent=items.slice(0,120).join('\n')+(items.length>120?'\n… อีก '+(items.length-120)+' รายการ':'');
 updateParts();rebuild();notice('ตัวอย่างเท่านั้น ยังไม่เปลี่ยน Draft หรือบันทึก Supabase · ตรวจถนนและที่จอดรถก่อนยืนยัน');
}
$('copy').onclick=async()=>{
 const t=CATALOG[active];if(!t||loading||switching)return;
 try{
  const model=envelope(),columns=['id','geometry','role','color','finish','glow','x','y','z','sx','sy','sz','rx','ry','rz'],header={patchVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,baseFingerprint:modelFingerprint(model)};
  const groups=new Map();for(const p of model.parts){const key=JSON.stringify({geometry:p.geometry,role:p.role,color:p.color,finish:p.finish,glow:p.glow});groups.set(key,(groups.get(key)||0)+1);}
  const scope=$('aiScope').value;
  const context={header,task:$('aiTask').value.trim(),plot:{width:t.plotWidth,depth:t.plotHeight},parkingSlots:lotSlots({key:active}),parkingSurfaces:parkingVisuals({key:active}),allowedGeometry:[...capture.geometries.keys()],boxGeometry:capture.box,partBudget:ASSETS[active].limit,groups:[...groups].map(([key,count])=>({...JSON.parse(key),count})),columns,parts:(scope==='all'?model.parts:scope==='selected'?model.parts.filter(p=>p.id===selected):[]).map(p=>columns.map(k=>p[k]))};
  const instructions='Return JSON only. Use exact header fields plus operations array. update: ids OR exact match + expectedCount, and set of changed fields; remove: ids OR exact match + expectedCount; add: parts (full part fields including layer=visual). Match applies to current parts at that operation. Preserve all other fields. No executable code. Never modify functional layers, parking, roads or game mechanics. Dimensions in game units; rotations radians. Do not invent IDs or counts. Ask for full or selected context when needed. Example operation: {"op":"update","match":{"finish":"glass"},"expectedCount":EXACT_COUNT,"set":{"color":"#223344"}}. Replace EXACT_COUNT with verified count. Avoid traffic clearance.';
  await navigator.clipboard.writeText(instructions+'\n'+JSON.stringify(context));notice('คัดลอกบริบท AI แล้ว · '+scope+' · '+model.parts.length+' ชิ้นทั้งหมด');
 }catch(e){notice(e.message)}
};
$('import').onclick=()=>{try{prepareAI($('json').value)}catch(e){notice(e.message)}};
$('aiCancel').onclick=()=>{clearAIPreview();notice('ยกเลิกตัวอย่างแล้ว แบบร่างเดิมไม่เปลี่ยน')};
$('aiApply').onclick=()=>{
 if(!aiPreview||loading||switching)return;
 if(modelFingerprint(envelope())!==aiPreview.fingerprint){clearAIPreview();notice('แบบร่างเปลี่ยนแล้ว กรุณานำเข้าใหม่');return;}
 const next=clone(aiPreview.model.parts);clearAIPreview(false);showOriginal=false;change(()=>{draft=next;if(!draft.some(p=>p.id===selected))selected=draft[0]?.id||''});notice('นำการแก้ไขเข้า Draft แล้ว · Undo ได้หนึ่งครั้ง');
};
$('save').onclick=()=>saveRevision();$('restore').onclick=async()=>{const id=$('versions').value,key=active,epoch=editEpoch;if(!id||loading||switching||aiPreview)return;try{const r=await request('smgame-asset-studio','get',{id,assetKey:key});if(key!==active||epoch!==editEpoch||switching)return;const p=validateEnvelope(r.model);if(confirm('กู้คืนแบบร่างนี้หรือไม่?')){showOriginal=false;change(()=>draft=clone(p))}}catch(e){notice(e.message)}};
function downloadJSON(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('export').onclick=()=>{if(active)downloadJSON(envelope(),active+'.draft.json')};
$('restoreOriginal').onclick=()=>{if(!active||loading||switching||aiPreview)return;if(!confirm('นำโมเดลต้นฉบับกลับมาเป็น Draft ใหม่? ประวัติเดิมยังอยู่ทั้งหมด'))return;showOriginal=false;change(()=>{draft=clone(original);selected=draft[0]?.id||''});};
$('restoreFinal').onclick=()=>{if(!active||loading||switching||aiPreview)return;const released=resolveFinal(active,STUDIO_FINAL_MODELS,capture);if(!released)return;if(!confirm('นำ Final ที่เผยแพร่อยู่กลับมาเป็น Draft?'))return;showOriginal=false;change(()=>{draft=clone(released.parts);selected=draft[0]?.id||''});};
$('backupOriginal').onclick=()=>{if(active)downloadJSON({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts:clone(original)},active+'.original.json')};
$('prepareFinal').onclick=async()=>{if(!active||loading||switching||aiPreview)return;const epoch=editEpoch,key=active;const b=$('prepareFinal');b.disabled=true;try{if(!confirm('เตรียมแพ็กเกจ Final ของอาคารนี้? เกมจริงยังไม่เปลี่ยนจนกว่าจะอนุมัติและเผยแพร่ผ่าน GitHub'))return;if(capture.effects?.length)throw Error('อาคารนี้มีเอฟเฟกต์พิเศษ ต้องตรวจการรองรับก่อนเผยแพร่');if(!draft.length)throw Error('โมเดลไม่มีชิ้นส่วน');await saveRevision(true);if(epoch!==editEpoch||key!==active||!lastSavedId||lastSaved!==JSON.stringify(envelope()))throw Error('ยังยืนยันการบันทึกเวอร์ชันนี้ไม่ได้');const pkg={releaseVersion:1,revisionId:lastSavedId,originalFingerprint:modelFingerprint({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts:original}),model:envelope()};downloadJSON(pkg,active+'.'+lastSavedId+'.final.json');$('releaseInfo').textContent='Final candidate: '+lastSavedId+' · '+key;notice('เตรียม Final แล้ว ส่ง Revision ID ให้ผู้ดูแลเพื่อทดสอบและอนุมัติ GitHub · ยังไม่เผยแพร่');}catch(e){notice(e.message)}finally{b.disabled=false}};
window.addEventListener('beforeunload',e=>{if(dirty||saveFlight||aiPreview){e.preventDefault();e.returnValue=''}});
try{const access=await request('smgame-creator-presence','access');if(access.developer!==true)throw Error('เฉพาะผู้สร้างเกมเท่านั้น');$('workspace').hidden=false;init3D();catalog();await selectAsset('home_starter')}catch(e){$('workspace').hidden=true;status('ไม่สามารถเปิด Studio');notice(e.message)}
