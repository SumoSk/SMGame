import * as THREE from '../dist/vendor/three.module.js';
import {captureStudioBuilding} from '../dist/renderer3d.js';
import {CATALOG,KINDS,lotPoint,lotSlots,parkingVisuals,SOURCE_REVISION} from './registry.js';
import {checkModel,ASSETS} from '../supabase/functions/smgame-asset-studio/schema.js';
import {applyPatch,modelDiff,modelFingerprint} from './ai-patch.js';
import {readStudioToken,readStudioBridge} from './auth.js?v=20261211-auth3';
import {STUDIO_FINAL_MODELS} from '../dist/studio-final-models.js';
import {resolveFinal} from '../dist/studio-final-runtime.js';
import {plotGrid} from './plot-grid.js?v=20261211-grid1';
import {cameraDragMode} from './camera-input.js?v=20261211-pan1';
import {openDraftDB,draftKey,readLocalDraft,writeLocalDraft} from './local-drafts.js?v=20261211-local1';
import {defaultLayout,validateLayout,makeRoutes,layoutIssues,TrafficLab} from './traffic-lab.js?v=20261211-lab1';
const $=id=>document.getElementById(id), clone=v=>structuredClone(v);
const base='https://jeqbyhzbpivscsduwkcj.supabase.co/functions/v1/', apiKey='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const token=()=>{let bridge=null;try{bridge=readStudioBridge(sessionStorage);}catch{}if(bridge)return bridge;try{return readStudioToken(localStorage);}catch{return null;}};
// Direct Studio visits should return to the normal game, not a nonexistent recovery save.
try{if(!sessionStorage.getItem('smcity-studio-resume'))$('backToGame').href='../';}catch{}
async function request(endpoint,action,fields={}){
 const t=token();if(!t)throw Error('ไม่พบเซสชันจากเกม กรุณาเปิดเมนู Studio จากในเกมโดยตรง');
 const res=await fetch(base+endpoint,{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(endpoint==='smgame-asset-publish'?90000:20000)});
 const data=await res.json();if(!res.ok){if(res.status===401)throw Error('เซสชันหมดอายุ กรุณากลับเข้าเกมเพื่อเข้าสู่ระบบใหม่');if(res.status===403&&endpoint==='smgame-creator-presence')throw Error(data.message||'บัญชีนี้ไม่มีสิทธิ์ผู้สร้าง');throw Error(data.message||'HTTP '+res.status);}return data;
}
const notice=s=>{const id=$('workspace').hidden?'bootNotice':'notice';$(id).textContent=s||'';}, status=s=>{$('status').textContent=s;};
let active='',capture,original=[],draft=[],selected='',history=[],future=[],showOriginal=false,night=false,layers=true,dirty=false,localDirty=false,localFlight=null,localDB=null,editEpoch=0,saveFlight=null,selectEpoch=0,loading=false,switching=false,requestId=null,lastSaved='',lastSavedId=null,aiPreview=null;
let scene,camera,renderer,group,overlay,grid,plotLines,plotBorder,hemi,sun,az=.8,el=.65,radius=16,target=new THREE.Vector3(),drag=null,scheduled=false;
const roles=['architecture','wall','window','roof','column','door','decoration','light','unknown'];
const keys=['x','y','z','sx','sy','sz','rx','ry','rz'];
let desiredAz=.8,desiredEl=.65,desiredRadius=16,desiredTarget=new THREE.Vector3(),lastFrame=0,gestureMoved=false;
const pointers=new Map(),dummy=new THREE.Object3D(),ray=new THREE.Raycaster();
let selectionBox=null,materialPool=new Map(),selectionMap=new Map();
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function panCamera(dx,dy){
 const height=Math.max(1,$('view').clientHeight),step=2*desiredRadius*Math.tan(camera.fov*Math.PI/360)/height;
 const right=new THREE.Vector3(Math.cos(desiredAz),0,-Math.sin(desiredAz));
 const up=new THREE.Vector3(-Math.sin(desiredAz)*Math.sin(desiredEl),Math.cos(desiredEl),-Math.cos(desiredAz)*Math.sin(desiredEl));
 desiredTarget.addScaledVector(right,-dx*step).addScaledVector(up,dy*step);
}
function init3D(){
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.025,1200);
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));$('view').append(renderer.domElement);
 hemi=new THREE.HemisphereLight(0xffffff,0x647587,2);sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(10,18,7);scene.add(hemi,sun);
 group=new THREE.Group();overlay=new THREE.Group();scene.add(group,overlay);trafficGroup=new THREE.Group();routeGroup=new THREE.Group();scene.add(trafficGroup,routeGroup);grid=new THREE.GridHelper(60,60,0x74828c,0x72838b);grid.position.y=-.025;grid.material.transparent=true;grid.material.opacity=.23;grid.material.depthWrite=false;scene.add(grid);
 plotLines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xc0efff,transparent:true,opacity:.68,depthWrite:false}));plotLines.position.y=.144;plotLines.renderOrder=2;scene.add(plotLines);
 plotBorder=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x61e8c4,transparent:true,opacity:1,depthWrite:false}));plotBorder.position.y=.15;plotBorder.renderOrder=3;scene.add(plotBorder);
 new ResizeObserver(()=>{const v=$('view');renderer.setSize(Math.max(1,v.clientWidth),Math.max(1,v.clientHeight),false);camera.aspect=Math.max(1,v.clientWidth)/Math.max(1,v.clientHeight);camera.updateProjectionMatrix();draw();}).observe($('view'));
 const c=renderer.domElement;
 c.addEventListener('contextmenu',e=>e.preventDefault());
 // Chord presses may dispatch mousedown without a second pointerdown. Suppress accidental selection.
 c.addEventListener('mousedown',e=>{if((e.buttons&3)===3)gestureMoved=true;});
 c.addEventListener('pointerdown',e=>{if(!pointers.size)gestureMoved=false;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,pan:e.button===1||e.button===2||e.shiftKey});if(pointers.size>1)gestureMoved=true;c.setPointerCapture(e.pointerId);c.classList.add('dragging')});
 c.addEventListener('pointermove',e=>{
  const prev=pointers.get(e.pointerId);if(!prev)return;
  const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
  const mode=cameraDragMode(e,prev);
  if(mode==='pan'&&e.pointerType==='mouse')gestureMoved=true;
  if(Math.hypot(e.clientX-prev.sx,e.clientY-prev.sy)>4)gestureMoved=true;
  if(pointers.size>=2){
   const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
   if(other){const before=Math.hypot(prev.x-other.x,prev.y-other.y),after=Math.hypot(e.clientX-other.x,e.clientY-other.y);if(before>1&&after>1)desiredRadius=clamp(desiredRadius*before/after,.6,500);panCamera(dx*.5,dy*.5)}
  }else if(gestureMoved){
   if(mode==='pan')panCamera(dx,dy);
   else{desiredAz-=dx*.007;desiredEl=clamp(desiredEl+dy*.007,.035,Math.PI/2-.002)}
  }
  prev.x=e.clientX;prev.y=e.clientY;draw();
 });
 function endPointer(e,pick){
  const p=pointers.get(e.pointerId);if(!p)return;pointers.delete(e.pointerId);
  if(pick&&!gestureMoved&&!p.pan&&!pointers.size&&!showOriginal&&!aiPreview&&capture){
   const rect=c.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
   const hit=ray.intersectObjects(group.children,false)[0];
   const id=hit&&hit.object.userData.partIds?.[hit.instanceId];
   if(id){selected=id;updateParts();updateSelection();draw();}
  }
  if(!pointers.size)c.classList.remove('dragging');
 }
 c.addEventListener('pointerup',e=>endPointer(e,true));c.addEventListener('pointercancel',e=>endPointer(e,false));c.addEventListener('lostpointercapture',e=>endPointer(e,false));
 c.addEventListener('wheel',e=>{e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?500:1);desiredRadius=clamp(desiredRadius*Math.exp(clamp(delta,-400,400)*.00125),.6,500);draw()},{passive:false});
}
function draw(){
 if(!renderer||scheduled)return;scheduled=true;
 requestAnimationFrame(function frame(now){
  const dt=lastFrame?clamp(now-lastFrame,1,50):16;lastFrame=now;
  const alpha=1-Math.exp(-dt/58);
  az+=(desiredAz-az)*alpha;el+=(desiredEl-el)*alpha;radius+=(desiredRadius-radius)*alpha;target.lerp(desiredTarget,alpha);
  camera.position.set(target.x+radius*Math.cos(el)*Math.sin(az),target.y+radius*Math.sin(el),target.z+radius*Math.cos(el)*Math.cos(az));camera.lookAt(target);renderer.render(scene,camera);
  const moving=Math.abs(desiredAz-az)>.0004||Math.abs(desiredEl-el)>.0004||Math.abs(desiredRadius-radius)>.002||target.distanceToSquared(desiredTarget)>.000004;
  if(moving)requestAnimationFrame(frame);else{scheduled=false;lastFrame=0}
 });
}
function clear(g){
 for(const child of [...g.children]){g.remove(child);if(child.isInstancedMesh)child.dispose();else child.material?.dispose();if(child.userData.ownedGeometry)child.geometry?.dispose()}
}
function rebuildBatches(parts){
 clear(group);for(const material of materialPool.values())material.dispose();materialPool.clear();selectionMap.clear();
 const batches=new Map();
 for(const {p,locked} of parts){
  const geometry=capture.geometries.get(p.geometry);if(!geometry||p.glow&&!night)continue;
  const mk=JSON.stringify([p.color,p.finish,p.glow,night]),key=geometry.uuid+'|'+mk;
  if(!batches.has(key))batches.set(key,{geometry,mk,p,items:[]});batches.get(key).items.push({p,locked});
 }
 for(const {geometry,mk,p,items} of batches.values()){
  let material=materialPool.get(mk);
  if(!material){material=new THREE.MeshStandardMaterial({color:p.color,roughness:p.finish==='glass'?.22:p.finish==='metal'?.36:.78,metalness:p.finish==='metal'?.48:0,emissive:p.glow&&night?p.color:0x000000,emissiveIntensity:p.glow&&night?1.2:0,transparent:p.glow,opacity:p.glow?.9:1,depthWrite:!p.glow});materialPool.set(mk,material);}
  const mesh=new THREE.InstancedMesh(geometry,material,items.length);mesh.userData.partIds=[];
  items.forEach(({p,locked},i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx,p.sy,p.sz);dummy.rotation.set(p.rx,p.ry,p.rz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.userData.partIds[i]=locked?null:p.id;if(!locked)selectionMap.set(p.id,{geometry,matrix:dummy.matrix.clone()})});
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
 }
}
function updateSelection(){
 if(selectionBox){scene.remove(selectionBox);selectionBox.geometry.dispose();selectionBox.material.dispose();selectionBox=null}
 if(showOriginal||aiPreview)return;const part=selectionMap.get(selected);if(!part)return;
 if(!part.geometry.boundingBox)part.geometry.computeBoundingBox();
 const bounds=part.geometry.boundingBox.clone().applyMatrix4(part.matrix);
 selectionBox=new THREE.Box3Helper(bounds,0x57e9d2);selectionBox.material.depthTest=false;selectionBox.renderOrder=100;scene.add(selectionBox);
}
function marker(x,z,w,d,color){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.025,d),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.46,depthWrite:false}));m.position.set(x,.125,z);m.userData.ownedGeometry=true;overlay.add(m)}
function rebuild(){if(!capture)return;clear(overlay);rebuildBatches([...capture.locked.map(p=>({p,locked:true})),...(showOriginal?original:(aiPreview?.model.parts??draft)).map(p=>({p,locked:false}))]);updateSelection();
 const t=CATALOG[active],b={key:active,id:1,x:0,y:0,rotation:0};
 if(layers){for(const slot of lotSlots(b))marker(slot.u,slot.v,Math.max(.12,t.parkingPitch-.045),1.02,0xffd069);for(const rect of parkingVisuals(b))if(rect.color==='#58666a'||rect.color==='#465e65')marker(rect.u,rect.v,rect.w,rect.h,0x45aef5);for(const [u,c] of [[t.frontageEntranceU??.45,0x54e59b],...(t.dualParking?[[t.parkingExitA,0xff856a],[t.parkingExitB,0xff856a]]:[[t.frontageExitU??t.plotWidth-.45,0xff856a]])])marker(u,t.plotHeight-.15,.32,.30,c)}
 scene.background=new THREE.Color(night?0x101b32:0xa7b9c4);hemi.intensity=night?.42:2;sun.intensity=night?.25:2;
 $('viewMode').textContent=showOriginal?'ORIGINAL':aiPreview?'AI PREVIEW':'DRAFT';$('original').setAttribute('aria-pressed',String(showOriginal));$('night').setAttribute('aria-pressed',String(night));$('night').textContent=night?'☾ กลางคืน':'☀ กลางวัน';$('layers').setAttribute('aria-pressed',String(layers));$('layerLegend').hidden=!layers;$('metrics').textContent=t.name+' · '+t.plotWidth+' × '+t.plotHeight+' · '+t.parkingCapacity+' ช่องจอด · '+draft.length+' ชิ้นส่วน · '+(showOriginal?'Original':aiPreview?'AI Preview (ยังไม่บันทึก)':'Draft')+' · งบชิ้นส่วน '+ASSETS[active].limit+' · Functional layer: '+(layers?'ON':'OFF');rebuildTrafficOverlay();draw()
}
function syncPlotGrid(t){const layout=plotGrid(t.plotWidth,t.plotHeight);grid.position.set(layout.outerCenter[0],-.025,layout.outerCenter[1]);for(const [mesh,points] of [[plotLines,layout.inner],[plotBorder,layout.border]]){mesh.geometry.dispose();mesh.geometry=new THREE.BufferGeometry();mesh.geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));} $('plotSize').textContent=t.plotWidth+' × '+t.plotHeight+' ช่อง';}
function cameraHome(top=false){if(!active||!capture)return;const t=CATALOG[active];const bounds=new THREE.Box3().setFromObject(group);if(bounds.isEmpty())bounds.set(new THREE.Vector3(0,0,0),new THREE.Vector3(t.plotWidth,1,t.plotHeight));const size=bounds.getSize(new THREE.Vector3());bounds.getCenter(desiredTarget);const extent=Math.max(size.x,size.y,size.z,1);desiredRadius=clamp(extent*(camera.aspect<1?2.5/camera.aspect:1.65)+1.5,.6,500);desiredAz=top===true?0:.8;desiredEl=top===true?Math.PI/2-.002:.65;draw()}
function updateParts(){const el=$('parts');el.replaceChildren();const q=$('partSearch').value.trim().toLowerCase();for(const p of draft){if(q&&p.id!==selected&&![p.id,p.role,p.finish,p.color].some(v=>String(v).toLowerCase().includes(q)))continue;const o=new Option(p.id+' · '+p.finish+' · '+p.role,p.id);el.add(o)}el.value=selected;const p=draft.find(v=>v.id===selected);$('properties').replaceChildren();if(!p)return;
 for(const k of keys){const l=document.createElement('label'),i=document.createElement('input');l.textContent=k;i.type='number';i.step='.05';i.value=p[k];i.disabled=showOriginal||!!aiPreview;i.onchange=()=>{const n=Number(i.value);if(!Number.isFinite(n)||(k.startsWith('s')&&n<=0)){i.value=p[k];return}change(()=>p[k]=n)};l.append(i);$('properties').append(l)}
 for(const k of ['color','finish','role']){const l=document.createElement('label'),i=k==='role'?document.createElement('select'):document.createElement('input');l.textContent=k;if(k==='role')for(const v of roles)i.add(new Option(v,v));i.value=p[k];if(k==='color'&&/^#[0-9a-f]{6}$/i.test(p.color))i.type='color';i.disabled=showOriginal||!!aiPreview;i.onchange=()=>change(()=>p[k]=i.value);l.append(i);$('properties').append(l)}
}
function change(fn){if(showOriginal||loading||switching||!active||aiPreview)return;const old=clone(draft),oldSelection=selected;try{fn();validate(draft)}catch(e){draft=old;selected=oldSelection;notice(e.message);updateParts();return}history.push(old);if(history.length>35)history.shift();future=[];changed()}
function changed(){clearAIPreview(false);dirty=true;localDirty=true;editEpoch++;requestId=crypto.randomUUID();updateParts();rebuild();void persistLocal();}
async function persistLocal(){
 if(!active||!localDirty)return true;
 if(localFlight){const ok=await localFlight;if(!ok)return false;return localDirty?persistLocal():true}
 const key=active,epoch=editEpoch,record={key:draftKey(SOURCE_REVISION,key),model:envelope(),savedAt:Date.now(),requestId,lastSavedId,lastSavedFingerprint:lastSaved?modelFingerprint(JSON.parse(lastSaved)):null};
 localFlight=(async()=>{try{
  localDB??=await openDraftDB();await writeLocalDraft(localDB,record);
  if(key===active&&epoch===editEpoch){localDirty=false;status(dirty?'บันทึกในเครื่องแล้ว · ยังไม่ส่ง Supabase':'บันทึกในเครื่องและ Supabase แล้ว')}
  return true;
 }catch(e){if(key===active){status('ยังไม่ได้บันทึกในเครื่อง');notice('บันทึกในเครื่องไม่สำเร็จ: '+e.message+' · กรุณา Export JSON ก่อนออก')}return false;}})();
 let ok;try{ok=await localFlight}finally{localFlight=null}
 if(ok&&localDirty&&key===active&&epoch!==editEpoch)return persistLocal();
 return ok;
}
async function readDraftForAsset(key){try{localDB??=await openDraftDB();return await readLocalDraft(localDB,draftKey(SOURCE_REVISION,key))}catch(e){notice('อ่านแบบร่างในเครื่องไม่ได้: '+e.message);return null}}
function validate(parts){checkModel({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts});}
function envelope(){return {schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts:clone(draft)}}
function validateEnvelope(v){checkModel(v);if(v.assetKey!==active)throw Error('JSON ไม่ตรงกับอาคาร');return v.parts}
let kindFilter='all';
function picker(open){$('modelMenu').hidden=!open;$('modelPicker').setAttribute('aria-expanded',String(open));if(open){catalog();$('search').focus()}}
function showPanel(name){for(const node of document.querySelectorAll('[data-page]'))node.hidden=node.dataset.page!==name;for(const button of $('panelTabs').querySelectorAll('[data-panel]'))button.setAttribute('aria-pressed',String(button.dataset.panel===name));if(name==='history'&&active&&!loading&&!switching)void loadVersions();if(name==='final')void refreshPublisher();if(name==='traffic'||name==='functional')syncTrafficUI();rebuildTrafficOverlay();}
function catalog(){
 const q=$('search').value.trim().toLowerCase(),all=Object.values(CATALOG);
 const filters=$('kindFilters');filters.replaceChildren();
 for(const [kind,label] of [['all','ทั้งหมด'],...Object.entries(KINDS).map(([key,v])=>[key,v.name])]){
  const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed',String(kind===kindFilter));b.onclick=()=>{kindFilter=kind;catalog()};filters.append(b)
 }
 $('catalog').replaceChildren();let count=0;
 for(const t of all){if(kindFilter!=='all'&&t.kind!==kindFilter)continue;if(q&&![t.name,t.key,KINDS[t.kind]?.name||''].some(v=>v.toLowerCase().includes(q)))continue;
  const b=document.createElement('button');b.textContent=t.name;if(t.legacyOnly){const small=document.createElement('small');small.textContent=t.key+' · Legacy';b.append(small)}b.classList.toggle('active',t.key===active);b.onclick=()=>{picker(false);void selectAsset(t.key)};$('catalog').append(b);count++;
 }
 $('catalogCount').textContent=count+' / '+all.length+' โมเดล';
}
$('modelPicker').onclick=()=>picker($('modelMenu').hidden);$('closePicker').onclick=()=>picker(false);
document.addEventListener('pointerdown',e=>{if(!$('modelMenu').hidden&&!e.target.closest('.model-picker'))picker(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modelMenu').hidden){picker(false);$('modelPicker').focus()}});
$('panelTabs').addEventListener('click',e=>{const b=e.target.closest('[data-panel]');if(b)showPanel(b.dataset.panel)});
$('saveQuick').onclick=()=>saveRevision();
$('partSearch').oninput=updateParts;
async function selectAsset(key){
 if(key===active||loading||switching)return;
 if(aiPreview&&!confirm('ยกเลิก AI Preview ที่ยังไม่ยืนยันหรือไม่?'))return;
 clearAIPreview();switching=true;
 try{
  resetTraffic();if(layoutFlight)await layoutFlight;
  if(saveFlight)await saveFlight;
  if(localDirty||localFlight){if(!await persistLocal()||localDirty){notice('กรุณาบันทึกในเครื่องหรือ Export JSON ก่อนเปลี่ยนอาคาร');return;}}
  loading=true;const epoch=++selectEpoch;
  const next=captureStudioBuilding(key,CATALOG,KINDS,{lotPoint,lotSlots,parkingVisuals});
  active=key;capture=next;await loadFunctionalLayout(key);syncPlotGrid(CATALOG[key]);original=next.editable.map(p=>({...p,role:'architecture'}));draft=clone(original);selected=draft[0]?.id||'';
  history=[];future=[];dirty=false;localDirty=false;showOriginal=false;editEpoch++;requestId=null;lastSaved='';lastSavedId=null;
  const published=resolveFinal(key,STUDIO_FINAL_MODELS,capture);
  $('publishedState').textContent=published?'Final: '+published.id:'Final: Original';$('restoreFinal').disabled=!published;updateReleaseOptions();
  if(published){draft=clone(published.parts);selected=draft[0]?.id||'';}
  $('assetName').textContent=CATALOG[key].name;$('partSearch').value='';catalog();updateParts();rebuild();cameraHome();
  $('versions').replaceChildren(new Option('กดโหลดเวอร์ชัน Supabase',''));
  const local=await readDraftForAsset(key);if(epoch!==selectEpoch)return;
  if(local){try{draft=clone(validateEnvelope(local.model));const model=envelope();const fingerprint=modelFingerprint(model);lastSavedId=local.lastSavedId||null;lastSaved=lastSavedId&&fingerprint===local.lastSavedFingerprint?JSON.stringify(model):'';dirty=!lastSaved;requestId=local.requestId||null;selected=draft[0]?.id||'';updateParts();rebuild();cameraHome();}catch(e){notice('แบบร่างในเครื่องไม่ตรงกับรุ่นปัจจุบัน: '+e.message)}}
  status(local?'เปิดแบบร่างในเครื่องแล้ว':'เปิดโมเดลต้นฉบับ / Final แล้ว');syncTrafficUI();rebuildTrafficOverlay();
  if(!$('panelTabs').querySelector('[data-panel="history"]').getAttribute('aria-pressed')?.includes('false'))void loadVersions();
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
  return revisions;
 }catch(e){if(epoch===selectEpoch){notice('โหลดเวอร์ชัน Supabase ไม่ได้: '+e.message)}return []}
}
async function saveRevision(){
 if(!active||loading||switching||aiPreview||saveFlight)return;
 const payload=envelope(),signature=JSON.stringify(payload),epoch=editEpoch,key=active;
 if(signature===lastSaved&&lastSavedId){status('เวอร์ชันนี้อยู่ใน Supabase แล้ว');return;}
 const id=requestId||crypto.randomUUID();requestId=id;
 // This function is invoked only by the two explicit Supabase save buttons.
 saveFlight=(async()=>{try{
  checkModel(payload);status('กำลังบันทึก Supabase…');const r=await request('smgame-asset-studio','save',{model:payload,requestId:id});
  if(r.saved!==true||r.id!==id)throw Error('ไม่สามารถยืนยัน Revision ID');
  if(key===active){lastSaved=signature;lastSavedId=id;if(epoch===editEpoch){dirty=false;requestId=null;}localDirty=true;await persistLocal();status(epoch===editEpoch?'บันทึก Supabase แล้ว':'บันทึกเวอร์ชันก่อนหน้าแล้ว · แบบร่างใหม่อยู่ในเครื่อง');await loadVersions();}
 }catch(e){if(key===active){status('บันทึก Supabase ไม่สำเร็จ');notice(e.message+' · แบบร่างในเครื่องยังอยู่')}}})();
 try{await saveFlight}finally{saveFlight=null;}
}
$('refreshVersions').onclick=()=>loadVersions();
$('search').oninput=catalog;$('parts').onchange=()=>{selected=$('parts').value;updateParts();updateSelection();draw()};
$('original').onclick=()=>{showOriginal=!showOriginal;updateParts();rebuild()};$('night').onclick=()=>{night=!night;rebuild()};$('layers').onclick=()=>{layers=!layers;rebuild()};$('home').onclick=()=>cameraHome();$('topView').onclick=()=>cameraHome(true);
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
$('prepareFinal').onclick=async()=>{if(!active||loading||switching||aiPreview)return;const epoch=editEpoch,key=active;const b=$('prepareFinal');b.disabled=true;try{if(!confirm('เตรียมแพ็กเกจ Final ของอาคารนี้? เกมจริงยังไม่เปลี่ยนจนกว่าจะอนุมัติและเผยแพร่ผ่าน GitHub'))return;if(functionalChanged())throw Error('Layout ทดลองยังไม่รองรับการเผยแพร่');if(capture.effects?.length)throw Error('อาคารนี้มีเอฟเฟกต์พิเศษ ต้องตรวจการรองรับก่อนเผยแพร่');if(!draft.length)throw Error('โมเดลไม่มีชิ้นส่วน');if(localDirty&&!await persistLocal())throw Error('ยังบันทึกแบบร่างในเครื่องไม่สำเร็จ');if(epoch!==editEpoch||key!==active)throw Error('แบบร่างเปลี่ยนระหว่างเตรียม Final');const revisionId=lastSaved===JSON.stringify(envelope())&&lastSavedId?lastSavedId:requestId||crypto.randomUUID();const pkg={releaseVersion:1,revisionId,originalFingerprint:modelFingerprint({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:active,parts:original}),model:envelope()};downloadJSON(pkg,active+'.'+revisionId+'.final.json');$('releaseInfo').textContent='Final candidate: '+revisionId+' · '+key;notice('เตรียม Final แล้ว ส่ง Revision ID ให้ผู้ดูแลเพื่อทดสอบและอนุมัติ GitHub · ยังไม่เผยแพร่');}catch(e){notice(e.message)}finally{b.disabled=false}};
let publishBusy=false,publisherReady=false;
function updateReleaseOptions(){
 const record=Object.hasOwn(STUDIO_FINAL_MODELS,active)?STUDIO_FINAL_MODELS[active]:null;
 const select=$('gameVersions');select.replaceChildren(new Option('Original','original'));
 for(const id of Object.keys(record?.versions||{}))select.add(new Option(id.slice(0,8)+(id===record.active?' · ใช้งานอยู่':''),id));
 select.value=record?.active||'original';
}
async function refreshPublisher(){
 try{const out=await request('smgame-asset-publish','status');publisherReady=out.ready===true;$('publisherStatus').textContent=publisherReady?'พร้อมส่งเข้า GitHub':'ยังไม่ตั้งค่า GitHub ฝั่งเซิร์ฟเวอร์';}
 catch(e){publisherReady=false;$('publisherStatus').textContent='ตรวจระบบเผยแพร่ไม่ได้: '+e.message}
}
async function publishGame(rollback=false){
 if(!active||loading||switching||aiPreview||publishBusy)return;
 const key=active,epoch=editEpoch,record=Object.hasOwn(STUDIO_FINAL_MODELS,key)?STUDIO_FINAL_MODELS[key]:null,expectedActive=record?.active??null;
 const chosen=$('gameVersions').value;
 if(rollback&&chosen===(expectedActive||'original')){notice('เกมใช้เวอร์ชันนี้อยู่แล้ว');return}
 if(!rollback&&functionalChanged()){notice('Layout ทดลองยังไม่สามารถเผยแพร่เข้าเกมหลักได้ กรุณาคืน Layout ต้นฉบับก่อน');return}
 if(!rollback&&(capture.effects?.length||!draft.length)){notice('โมเดลนี้ยังไม่รองรับการเผยแพร่');return}
 if(!confirm(rollback?'สลับโมเดลเกมหลักกลับเป็น '+chosen+'?':'อัปเดต '+CATALOG[key].name+' เข้าเกมหลักจริง? เวอร์ชันเก่าจะยังอยู่ใน GitHub'))return;
 publishBusy=true;$('publishGame').disabled=true;$('rollbackGame').disabled=true;
 try{
  if(!publisherReady)await refreshPublisher();
  if(!publisherReady)throw Error('ยังไม่ได้ตั้งค่า SMGAME_STUDIO_GITHUB_TOKEN บน Supabase · ใช้ส่งออก Final JSON เพื่อเผยแพร่ผ่านผู้ดูแลได้');
  if(!rollback&&localDirty&&!await persistLocal())throw Error('ยังบันทึกในเครื่องไม่สำเร็จ');
  if(key!==active||epoch!==editEpoch)throw Error('แบบร่างเปลี่ยน กรุณากดยืนยันใหม่');
  const model=envelope();const revisionId=rollback?(chosen==='original'?null:chosen):(lastSaved===JSON.stringify(model)&&lastSavedId?lastSavedId:requestId||crypto.randomUUID());
  const input=rollback?{assetKey:key,expectedActive,revisionId}:{assetKey:key,expectedActive,revisionId,originalFingerprint:modelFingerprint({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:original}),model};
  status('กำลังอัปเดต GitHub…');const out=await request('smgame-asset-publish',rollback?'rollback':'publish',input);
  if(!out.published||!out.commit)throw Error('ยังยืนยัน Commit ไม่ได้');
  $('releaseInfo').textContent='GitHub commit '+out.commit+' · รอ GitHub Pages Deploy';notice('อัปเดต GitHub แล้ว · ยังไม่ยืนยัน Deploy · เปิด Studio ใหม่เพื่อโหลดทะเบียนล่าสุด');status('GitHub อัปเดตแล้ว');
 }catch(e){notice(e.message);status('ยังไม่ได้อัปเดตเกม')}
 finally{publishBusy=false;$('publishGame').disabled=false;$('rollbackGame').disabled=false;}
}
$('publishGame').onclick=()=>publishGame(false);$('rollbackGame').onclick=()=>publishGame(true);
let baseLayout=null,functionalLayout=null,layoutFlight=null,trafficGroup=null,routeGroup=null,labSim=null,labFrame=0,labLast=0,labDebt=0,labReportAt=0,labCarMesh=null,labCabMesh=null,labRunning=false;
const labColors={stalled:new THREE.Color(0xf44336),in:new THREE.Color(0x62b3ff),out:new THREE.Color(0xffb35d),parked:new THREE.Color(0xe8e9de)};
const layoutKey=key=>draftKey(SOURCE_REVISION,key)+':functional-lab-v1';
const functionalChanged=()=>!!(baseLayout&&functionalLayout&&JSON.stringify(baseLayout)!==JSON.stringify(functionalLayout));
async function loadFunctionalLayout(key){
 baseLayout=defaultLayout(CATALOG[key],lotSlots({key}));functionalLayout=clone(baseLayout);
 try{localDB??=await openDraftDB();const r=await readLocalDraft(localDB,layoutKey(key));if(r)functionalLayout=clone(validateLayout(CATALOG[key],baseLayout,r.layout));}catch(e){notice('อ่าน Layout ทดลองในเครื่องไม่ได้: '+e.message);}
}
async function storeFunctionalLayout(){
 const key=active,layout=clone(functionalLayout);if(layoutFlight)await layoutFlight;
 layoutFlight=(async()=>{try{localDB??=await openDraftDB();await writeLocalDraft(localDB,{key:layoutKey(key),layout,savedAt:Date.now()});notice('บันทึก Layout ทดลองในเครื่องแล้ว · ไม่ส่ง Supabase');return true}catch(e){notice('บันทึก Layout ในเครื่องไม่ได้: '+e.message);return false}})();
 try{return await layoutFlight}finally{layoutFlight=null}
}
const functionalFields=['entry','exit','spineIn','spineOut','frontage','width'];
function syncTrafficUI(){
 if(!functionalLayout||!active)return;
 const t=CATALOG[active],l=functionalLayout;
 for(const k of functionalFields){const el=$('func-'+k);el.value=l[k];el.min=k==='width'?.25:.1;el.max=k==='width'?2:k==='frontage'?t.plotHeight:t.plotWidth-.1;el.disabled=t.dualParking&&k==='exit';}
 const sel=$('funcSlot'),old=Number(sel.value)||0;sel.replaceChildren(...l.slots.map(s=>new Option('ช่อง '+(s.index+1),s.index)));if(l.slots.length)sel.value=String(Math.min(old,l.slots.length-1));
 updateSlotInputs();$('functionalState').textContent=functionalChanged()?'Layout ทดลอง · แยกจากเกมหลัก':'Layout ต้นฉบับ';
 const issues=layoutIssues(t,l,makeRoutes(t,l));$('functionalIssues').textContent=issues.length?issues.length+' ข้อสังเกต: '+issues.slice(0,4).join(' / '):'ไม่พบปัญหาในพิกัดและช่องจอดเบื้องต้น';
 $('trafficStart').disabled=!l.slots.length||labRunning;
}
function updateSlotInputs(){const s=functionalLayout?.slots[Number($('funcSlot').value)];for(const k of ['u','v','aisle']){$('slot-'+k).disabled=!s;$('slot-'+k).value=s?.[k]??'';}}
async function editLayout(fn){
 if(!functionalLayout||loading||switching||layoutFlight||publishBusy)return;
 const next=clone(functionalLayout);try{fn(next);validateLayout(CATALOG[active],baseLayout,next);}catch(e){notice(e.message);syncTrafficUI();return;}
 resetTraffic();const old=functionalLayout;functionalLayout=next;
 if(!await storeFunctionalLayout()){functionalLayout=old;}
 syncTrafficUI();rebuildTrafficOverlay();draw();
}
function routeLine(points,color,opacity=.65){
 const geo=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x-.5,.19,p.y-.5)));
 const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));line.userData.ownedGeometry=true;routeGroup.add(line);
}
function routeMarker(u,v,w,h,color){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,.035,h),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.65,depthWrite:false}));mesh.position.set(u,.17,v);mesh.userData.ownedGeometry=true;routeGroup.add(mesh);}
function rebuildTrafficOverlay(){
 if(!routeGroup||!functionalLayout||!active)return;
 clear(routeGroup);const isTool=['functional','traffic'].some(name=>!document.querySelector('[data-page="'+name+'"]').hidden);
 if(!isTool&&!labRunning){draw();return;}
 const t=CATALOG[active],l=functionalLayout,routes=makeRoutes(t,l),slot=Number($('funcSlot').value)||0;
 // Original parking surface stays visible; experimental road width is only a preview overlay.
 if(functionalChanged()&&l.slots.length){const lo=Math.min(...l.slots.map(s=>s.aisle),l.frontage),hi=Math.max(...l.slots.map(s=>s.aisle),l.frontage);routeMarker(l.spineIn,(lo+hi)/2,l.width,Math.max(.03,hi-lo),0x45aef5);routeMarker(l.spineOut,(lo+hi)/2,l.width,Math.max(.03,hi-lo),0x45aef5);for(const v of new Set(l.slots.map(s=>s.aisle).concat(l.frontage))){const us=[l.spineIn,l.spineOut,...l.slots.filter(s=>s.aisle===v).map(s=>s.u)],left=Math.min(...us),right=Math.max(...us);routeMarker((left+right)/2,v,Math.max(.03,right-left),l.width,0x45aef5)}}
 if(functionalChanged()||isTool){
  routeMarker(l.entry,t.plotHeight,.27,.30,0x54e59b);routeMarker(l.exit,t.plotHeight,.27,.30,0xff856a);
  for(const s of l.slots)routeMarker(s.u,s.v,Math.max(.12,t.parkingPitch-.045),.58,s.index===slot?0xffffff:0xf6cc62);
 }
 if($('showLabRoutes').checked){const selected=routes[slot];if(selected){routeLine(selected.in,0x56ffbf,1);routeLine(selected.out,0xff8e77,1)}
 for(const r of routes)if(r!==selected){routeLine(r.in,0x3ccba1,.14);routeLine(r.out,0xe48963,.14);}}
 draw();
}
function clearLabCars(){if(!trafficGroup)return;for(const mesh of [labCarMesh,labCabMesh])if(mesh)mesh.material.dispose();clear(trafficGroup);labCarMesh=null;labCabMesh=null;}
function initLabCars(count){
 clearLabCars();const n=Math.max(1,count);
 labCarMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.57,.15,.26),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.55}),n);
 labCabMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.27,.10,.22),new THREE.MeshStandardMaterial({color:0x344654,roughness:.35}),n);
 for(const mesh of [labCarMesh,labCabMesh]){mesh.userData.ownedGeometry=true;mesh.frustumCulled=false;mesh.count=0;trafficGroup.add(mesh);}
}
function updateLabCars(){
 if(!labSim)return;const cars=labSim.cars;if(!labCarMesh||labCarMesh.instanceMatrix.count<cars.length)initLabCars(Math.max(128,cars.length*2));
 for(let i=0;i<cars.length;i++){const c=cars[i],p=c.pose,angle=-Math.atan2(Math.sin(p.angle||0)/.78,Math.cos(p.angle||0));dummy.scale.set(1,1,1);dummy.rotation.set(0,angle,0);dummy.position.set(p.x-.5,.22,p.y-.5);dummy.updateMatrix();labCarMesh.setMatrixAt(i,dummy.matrix);labCarMesh.setColorAt(i,labColors[c.wait>=20?'stalled':c.phase]||labColors.parked);dummy.position.y=.33;dummy.updateMatrix();labCabMesh.setMatrixAt(i,dummy.matrix);}
 for(const mesh of [labCarMesh,labCabMesh]){mesh.count=cars.length;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
}
function reportTraffic(){
 if(!labSim)return;const x=labSim.snapshot();
 for(const [id,value] of Object.entries({labTime:x.time.toFixed(1)+' s',labIn:x.arrived,labOut:x.exited,labParked:x.parked,labQueue:x.queue,labStalled:x.stalled,labOverlap:x.overlapPairs,labAllowed:x.allowedPairs,labVisited:x.visited+'/'+labSim.routes.length,labWait:x.maxWait.toFixed(1)+' s'}))$(id).textContent=String(value);
}
function stopTraffic(){labRunning=false;if(labFrame)cancelAnimationFrame(labFrame);labFrame=0;labLast=0;labDebt=0;$('trafficStart').disabled=!functionalLayout?.slots.length;$('trafficStop').disabled=true;}
function resetTraffic(){stopTraffic();labSim=null;clearLabCars();for(const id of ['labTime','labIn','labOut','labParked','labQueue','labStalled','labOverlap','labAllowed','labVisited','labWait'])$(id).textContent='—';draw();}
function startTraffic(){
 if(!active||!functionalLayout?.slots.length||loading||switching||layoutFlight||labRunning)return;
 if(!labSim){labSim=new TrafficLab(CATALOG[active],functionalLayout,{rate:Number($('trafficRate').value),scenario:$('trafficScenario').value});initLabCars(Math.max(128,functionalLayout.slots.length*3));}
 labRunning=true;$('trafficStart').disabled=true;$('trafficStop').disabled=false;labLast=0;labDebt=0;labReportAt=0;
 function tick(now){
  if(!labRunning)return;
  const real=labLast?Math.min(.10,(now-labLast)/1000):.016;labLast=now;labDebt+=real*Number($('trafficSpeed').value);
  let steps=0;while(labDebt>=.05&&steps<24){labSim.step(.05);labDebt-=.05;steps++;}labDebt=Math.min(labDebt,.25);
  updateLabCars();if(now-labReportAt>250){reportTraffic();labReportAt=now;}draw();labFrame=requestAnimationFrame(tick);
 }
 labFrame=requestAnimationFrame(tick);rebuildTrafficOverlay();
}
for(const k of functionalFields)$('func-'+k).onchange=()=>editLayout(l=>l[k]=Number($('func-'+k).value));
$('funcSlot').onchange=()=>{updateSlotInputs();rebuildTrafficOverlay()};
for(const k of ['u','v','aisle'])$('slot-'+k).onchange=()=>editLayout(l=>{const s=l.slots[Number($('funcSlot').value)];if(s)s[k]=Number($('slot-'+k).value)});
$('resetLayout').onclick=()=>{if(baseLayout&&confirm('คืน Layout ต้นฉบับ? แบบร่างกราฟิกจะไม่เปลี่ยน'))void editLayout(l=>Object.assign(l,clone(baseLayout)))};
$('exportLayout').onclick=()=>{if(functionalLayout)downloadJSON(functionalLayout,active+'.functional-lab.json')};
$('showLabRoutes').onchange=rebuildTrafficOverlay;$('trafficStart').onclick=startTraffic;$('trafficStop').onclick=()=>{stopTraffic();reportTraffic()};$('trafficReset').onclick=resetTraffic;
$('trafficRate').oninput=()=>{$('trafficRateLabel').textContent=$('trafficRate').value+' คัน/นาที';if(labSim)labSim.rate=Number($('trafficRate').value)};
$('trafficScenario').onchange=resetTraffic;
window.addEventListener('beforeunload',e=>{if(localDirty||localFlight||saveFlight||publishBusy||aiPreview||layoutFlight){e.preventDefault();e.returnValue=''}});
try{const access=await request('smgame-creator-presence','access');if(access.developer!==true)throw Error('เฉพาะผู้สร้างเกมเท่านั้น');$('workspace').hidden=false;init3D();catalog();await selectAsset('home_starter')}catch(e){$('workspace').hidden=true;status('ไม่สามารถเปิด Studio');notice(e.message)}
