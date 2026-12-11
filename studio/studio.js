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
import {defaultLayout,validateLayout} from './layout-drafts.js?v=20261211-sandbox1';
import {createTransformGizmo} from './transform-gizmo.js?v=20261212-editor2';
import {arrayCopies,alignParts,mirrorPositions} from './editor-operations.js?v=20261212-editor2';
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
let selectionBox=null,materialPool=new Map(),selectionMap=new Map(),gizmo=null,transformMode="move",editGesture=null;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
let extraSelection=new Set(),editorMeta={groups:[],names:{},hidden:[],locked:[]},isolated=null;
const emptyMeta=()=>({groups:[],names:{},hidden:[],locked:[]});
function readMeta(key){try{const v=JSON.parse(localStorage.getItem('smcity-editor-meta:'+SOURCE_REVISION+':'+key)||'null');return v&&Array.isArray(v.groups)&&Array.isArray(v.hidden)&&Array.isArray(v.locked)&&v.names&&typeof v.names==='object'?v:emptyMeta()}catch{return emptyMeta()}}
function saveMeta(){try{localStorage.setItem('smcity-editor-meta:'+SOURCE_REVISION+':'+active,JSON.stringify(editorMeta))}catch(e){notice('บันทึกข้อมูลกลุ่ม/ชื่อในเครื่องไม่ได้: '+e.message)}}
function editablePart(p){return p&&!editorMeta.locked.includes(p.id)&&!editorMeta.hidden.includes(p.id)&&(!isolated||isolated.has(p.id))}
function chosen(){const byId=new Map(draft.map(p=>[p.id,p]));return [...new Set([selected,...extraSelection])].map(id=>byId.get(id)).filter(editablePart)}
function setSelection(ids){const valid=new Set(draft.filter(editablePart).map(p=>p.id)),list=[...new Set(ids)].filter(id=>valid.has(id));selected=list[0]||'';extraSelection=new Set(list.slice(1))}
function selectHit(id,toggle=false){if(!id)return;const old=chosen().map(p=>p.id);setSelection(toggle?(old.includes(id)?old.filter(x=>x!==id):[...old,id]):old.includes(id)&&old.length>1?old:[id]);updateParts();updateSelection();draw()}
function refreshMeta(){saveMeta();updateParts();rebuild()}
function doMeta(fn){if(!canTransform()||editGesture)return;fn();setSelection(chosen().map(p=>p.id));refreshMeta()}
function selectGroup(id){const g=editorMeta.groups.find(g=>g.id===id);if(g){setSelection(g.parts);updateParts();updateSelection();draw()}}
function syncGeometry(){const el=$('geometryChoice');if(!capture||!active)return;const old=el.value;el.replaceChildren(...ASSETS[active].geometries.filter(id=>capture.geometries.has(id)).map(id=>{const g=capture.geometries.get(id);return new Option((id===capture.box?'Box':g.type||'Geometry')+' · '+id,id)}));el.value=[...el.options].some(o=>o.value===old)?old:capture.box}
function syncGroups(){const el=$('partGroups'),old=el.value;el.replaceChildren(new Option('เลือกกลุ่ม',''),...editorMeta.groups.filter(g=>g.parts.some(id=>draft.some(p=>p.id===id))).map(g=>new Option(g.name+' ('+g.parts.filter(id=>draft.some(p=>p.id===id)).length+')',g.id)));el.value=old}
function selectionBounds(){const b=new THREE.Box3();for(const p of chosen()){const item=selectionMap.get(p.id);if(!item)continue;if(!item.geometry.boundingBox)item.geometry.computeBoundingBox();b.union(item.geometry.boundingBox.clone().applyMatrix4(item.matrix))}return b}
function groupCandidates(g,p){
 const primary=g.original,origin=new THREE.Vector3(primary.x,primary.y,primary.z),dest=new THREE.Vector3(p.x,p.y,p.z);
 const oldQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(primary.rx,primary.ry,primary.rz)),newQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx,p.ry,p.rz)),deltaQ=newQ.clone().multiply(oldQ.clone().invert());
 const scale=new THREE.Vector3(p.sx/primary.sx,p.sy/primary.sy,p.sz/primary.sz);
 return g.members.map(m=>{if(m.id===primary.id)return p;const q={...m};let pos=new THREE.Vector3(m.x,m.y,m.z).sub(origin);
 if(g.drag.mode==='rotate'){pos.applyQuaternion(deltaQ);const r=new THREE.Euler().setFromQuaternion(deltaQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rx,m.ry,m.rz))));q.rx=r.x;q.ry=r.y;q.rz=r.z}
 if(g.drag.mode==='scale'){pos.applyQuaternion(oldQ.clone().invert()).multiply(scale).applyQuaternion(oldQ);const mq=new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rx,m.ry,m.rz));const basis=new THREE.Matrix4().makeRotationFromQuaternion(oldQ),inv=basis.clone().invert(),stretch=basis.clone().multiply(new THREE.Matrix4().makeScale(scale.x,scale.y,scale.z)).multiply(inv);const matrix=stretch.multiply(new THREE.Matrix4().compose(new THREE.Vector3(),mq,new THREE.Vector3(m.sx,m.sy,m.sz)));const rotation=new THREE.Quaternion(),sizes=new THREE.Vector3();matrix.decompose(new THREE.Vector3(),rotation,sizes);const rebuilt=new THREE.Matrix4().compose(new THREE.Vector3(),rotation,sizes);if(matrix.elements.some((v,i)=>Math.abs(v-rebuilt.elements[i])>1e-5*Math.max(1,Math.abs(v))))return null;const r=new THREE.Euler().setFromQuaternion(rotation);q.rx=r.x;q.ry=r.y;q.rz=r.z;q.sx=sizes.x;q.sy=sizes.y;q.sz=sizes.z}
 pos.add(dest);q.x=pos.x;q.y=pos.y;q.z=pos.z;return q})
}

function panCamera(dx,dy){
 const height=Math.max(1,$('view').clientHeight),step=2*desiredRadius*Math.tan(camera.fov*Math.PI/360)/height;
 const right=new THREE.Vector3(Math.cos(desiredAz),0,-Math.sin(desiredAz));
 const up=new THREE.Vector3(-Math.sin(desiredAz)*Math.sin(desiredEl),Math.cos(desiredEl),-Math.cos(desiredAz)*Math.sin(desiredEl));
 desiredTarget.addScaledVector(right,-dx*step).addScaledVector(up,dy*step);
}

function manualOpen(){return !document.querySelector('[data-page="manual"]').hidden}
function functionalOpen(){return !document.querySelector('[data-page="functional"]').hidden}
function canTransform(){return !!active&&!showOriginal&&!aiPreview&&!loading&&!switching&&!publishBusy}
function syncGizmo(){
 if(!gizmo)return;
 const p=draft.find(x=>x.id===selected);
 if(!manualOpen()||!canTransform()||!p||!selectionMap.has(selected)||transformMode==='select'){gizmo.hide();return}
 gizmo.show(p,transformMode,$('axisSpace').value==='local'&&chosen().length===1);
}
function syncDock(){const on=manualOpen();$('dockManual').setAttribute('aria-pressed',String(on));for(const b of $('transformTools').querySelectorAll('[data-transform]'))b.setAttribute('aria-pressed',String(on&&b.dataset.transform===transformMode));}
function selectTransform(mode){
 transformMode=mode;
 syncDock();
 syncGizmo();draw();
}
function focusPart(){
 const p=selectionMap.get(selected);if(!p||!canTransform())return;
 if(!p.geometry.boundingBox)p.geometry.computeBoundingBox();
 const b=selectionBounds();if(b.isEmpty())return;
 b.getCenter(desiredTarget);const size=b.getSize(new THREE.Vector3());
 desiredRadius=clamp(Math.max(size.x,size.y,size.z,.3)*(camera.aspect<1?2.5/camera.aspect:1.8)+.7,.6,500);draw();
}
function pointerRay(e,c){
 const rect=c.getBoundingClientRect();scene.updateMatrixWorld(true);camera.updateMatrixWorld();
 ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);return ray.ray;
}
function previewPart(p){
 const item=selectionMap.get(p.id);if(!item)return;
 dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx,p.ry,p.rz);dummy.scale.set(p.sx,p.sy,p.sz);dummy.updateMatrix();
 item.matrix.copy(dummy.matrix);item.mesh.setMatrixAt(item.index,item.matrix);item.mesh.instanceMatrix.needsUpdate=true;item.mesh.computeBoundingSphere();

}
function installEditorGestures(c){
 const consume=e=>{e.preventDefault();e.stopImmediatePropagation()};
 c.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.shiftKey||e.ctrlKey||e.metaKey||pointers.size||editGesture||!canTransform())return;
  const rr=pointerRay(e,c);
  if(functionalOpen()&&functionalLayout&&!layoutFlight){
   const hit=ray.intersectObjects(routeGroup.children,false).find(x=>x.object.userData.layoutHandle);
   if(!hit)return;const handle=hit.object.userData.layoutHandle,plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.17);
   const start=rr.intersectPlane(plane,new THREE.Vector3());if(!start)return;
   if(handle.type==='slot'){$('funcSlot').value=String(handle.index);updateSlotInputs();rebuildTrafficOverlay()}
   editGesture={kind:'layout',id:e.pointerId,asset:active,handle,plane,start,original:clone(functionalLayout),candidate:null};
  }else if(manualOpen()&&transformMode!=='select'){
   const handle=gizmo.pick(ray);
   let p=draft.find(x=>x.id===selected),h=handle;
   if(!h&&transformMode==='move'){
    const hit=ray.intersectObjects(group.children,false)[0],id=hit&&hit.object.userData.partIds?.[hit.instanceId];
    if(!id)return;selectHit(id);p=draft.find(x=>x.id===selected);if(!p)return;h='ground';
   }
   if(!h||!p)return;
   // Freeze the orbit interpolation during an edit; screen-space axes remain stable.
   desiredAz=az;desiredEl=el;desiredRadius=radius;desiredTarget.copy(target);
   const drag=gizmo.begin(p,transformMode,h,e,rr,$('axisSpace').value==='local'&&chosen().length===1);if(!drag)return;
   editGesture={kind:'part',id:e.pointerId,asset:active,original:clone(p),members:clone(chosen()),candidate:null,drag};
  }else return;
  c.setPointerCapture(e.pointerId);c.classList.add('transforming');consume(e);
 },true);
 c.addEventListener('pointermove',e=>{
  const g=editGesture;if(!g||g.id!==e.pointerId)return;consume(e);
  if(g.asset!==active)return;
  const rr=pointerRay(e,c),snap=$('transformSnap').checked;
  if(g.kind==='part'){
   const p=gizmo.apply(g.drag,e,rr,snap);if(!p)return;
   const parts=groupCandidates(g,p);if(parts.some(v=>!v)){notice('ชิ้นส่วนต่างมุมกัน · ใช้ Scale ทุกแกนพร้อมกัน หรือหมุนให้ตรงแนวก่อน');return}if(parts.some(v=>keys.some(k=>!Number.isFinite(v[k])||Math.abs(v[k])>500||(k.startsWith('s')&&v[k]<=0))))return;g.candidate=parts;for(const v of parts)previewPart(v);if(selectionBox)selectionBox.box.copy(selectionBounds());gizmo.show(p,transformMode,$('axisSpace').value==='local'&&parts.length===1);draw();
  }else{
   const pt=rr.intersectPlane(g.plane,new THREE.Vector3());if(!pt)return;
   const next=clone(g.original),t=CATALOG[active],round=x=>Math.round(x*20)/20,dx=pt.x-g.start.x,dz=pt.z-g.start.z;
   if(g.handle.type==='slot'){const s=next.slots[g.handle.index];s.u=clamp(round(s.u+dx),.1,t.plotWidth-.1);s.v=clamp(round(s.v+dz),.1,t.plotHeight-.1)}
   else next[g.handle.type]=clamp(round(next[g.handle.type]+dx),.1,t.plotWidth-.1);
   try{validateLayout(t,baseLayout,next);g.candidate=next;functionalLayout=next;rebuildTrafficOverlay();functionalLayout=g.original;}catch{ /* Keep last valid preview. */ }
  }
 },true);
 function finish(e,commit){
  const g=editGesture;if(!g||g.id!==e.pointerId)return;consume(e);editGesture=null;c.classList.remove('transforming');
  if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId);
  if(g.asset!==active)return;
  if(g.kind==='part'){
   const parts=g.candidate;
   if(commit&&parts&&canTransform()&&parts.some((p,i)=>keys.some(k=>Math.abs(p[k]-g.members[i][k])>1e-7))){change(()=>{for(const p of parts){const part=draft.find(x=>x.id===p.id);if(!editablePart(part))throw Error('ชิ้นส่วนไม่พร้อมแก้ไข');for(const k of keys)part[k]=p[k]}});rebuild();}
   else rebuild();
  }else{
   if(commit&&g.candidate&&JSON.stringify(g.candidate)!==JSON.stringify(g.original))void editLayout(l=>Object.assign(l,g.candidate));
   else rebuildTrafficOverlay();
  }
 }
 c.addEventListener('pointerup',e=>finish(e,true),true);
 c.addEventListener('pointercancel',e=>finish(e,false),true);
 c.addEventListener('lostpointercapture',e=>finish(e,false),true);
 c.addEventListener('wheel',e=>{if(editGesture)consume(e)},{capture:true,passive:false});
 document.addEventListener('keydown',e=>{
  if(!manualOpen()||!canTransform()||editGesture||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;
  const k=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
  if(cmd&&['d','z','y'].includes(k)){e.preventDefault();$(k==='d'?'duplicate':k==='y'||e.shiftKey?'redo':'undo').click();return}
  if(cmd||e.altKey)return;
  if(k==='delete'){e.preventDefault();$('remove').click();return}
  if(k==='f'){e.preventDefault();focusPart();return}
  const mode={q:'select',w:'move',e:'rotate',r:'scale'}[k];if(mode){e.preventDefault();selectTransform(mode)}
 });
 for(const b of $('transformTools').querySelectorAll('[data-transform]'))b.onclick=()=>{if(!manualOpen())showPanel('manual');selectTransform(b.dataset.transform)};
 $('dockManual').onclick=()=>showPanel(manualOpen()?'ai':'manual');
 $('focusPart').onclick=()=>{if(!manualOpen())showPanel('manual');focusPart()};
}

function init3D(){
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.025,1200);
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75));$('view').append(renderer.domElement);
 hemi=new THREE.HemisphereLight(0xffffff,0x647587,2);sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(10,18,7);scene.add(hemi,sun);
 group=new THREE.Group();overlay=new THREE.Group();scene.add(group,overlay);routeGroup=new THREE.Group();scene.add(routeGroup);grid=new THREE.GridHelper(60,60,0x74828c,0x72838b);grid.position.y=-.025;grid.material.transparent=true;grid.material.opacity=.23;grid.material.depthWrite=false;scene.add(grid);
 plotLines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xc0efff,transparent:true,opacity:.68,depthWrite:false}));plotLines.position.y=.144;plotLines.renderOrder=2;scene.add(plotLines);
 plotBorder=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x61e8c4,transparent:true,opacity:1,depthWrite:false}));plotBorder.position.y=.15;plotBorder.renderOrder=3;scene.add(plotBorder);
 new ResizeObserver(()=>{const v=$('view');renderer.setSize(Math.max(1,v.clientWidth),Math.max(1,v.clientHeight),false);camera.aspect=Math.max(1,v.clientWidth)/Math.max(1,v.clientHeight);camera.updateProjectionMatrix();draw();}).observe($('view'));
 const c=renderer.domElement;
 gizmo=createTransformGizmo(THREE,scene,camera,c);
 installEditorGestures(c);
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
   if(id)selectHit(id,e.ctrlKey||e.metaKey);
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
  camera.position.set(target.x+radius*Math.cos(el)*Math.sin(az),target.y+radius*Math.sin(el),target.z+radius*Math.cos(el)*Math.cos(az));camera.lookAt(target);camera.updateMatrixWorld();gizmo?.resize();renderer.render(scene,camera);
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
 for(const item of parts){const p=item.p;if(!item.locked&&!showOriginal&&!aiPreview&&(editorMeta.hidden.includes(p.id)||(isolated&&!isolated.has(p.id))))continue;const locked=item.locked||(!showOriginal&&!aiPreview&&editorMeta.locked.includes(p.id));
  const geometry=capture.geometries.get(p.geometry);if(!geometry||p.glow&&!night)continue;
  const mk=JSON.stringify([p.color,p.finish,p.glow,night]),key=geometry.uuid+'|'+mk;
  if(!batches.has(key))batches.set(key,{geometry,mk,p,items:[]});batches.get(key).items.push({p,locked});
 }
 for(const {geometry,mk,p,items} of batches.values()){
  let material=materialPool.get(mk);
  if(!material){material=new THREE.MeshStandardMaterial({color:p.color,roughness:p.finish==='glass'?.22:p.finish==='metal'?.36:.78,metalness:p.finish==='metal'?.48:0,emissive:p.glow&&night?p.color:0x000000,emissiveIntensity:p.glow&&night?1.2:0,transparent:p.glow,opacity:p.glow?.9:1,depthWrite:!p.glow});materialPool.set(mk,material);}
  const mesh=new THREE.InstancedMesh(geometry,material,items.length);mesh.userData.partIds=[];
  items.forEach(({p,locked},i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx,p.sy,p.sz);dummy.rotation.set(p.rx,p.ry,p.rz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.userData.partIds[i]=locked?null:p.id;if(!locked)selectionMap.set(p.id,{geometry,matrix:dummy.matrix.clone(),mesh,index:i})});
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
 }
}
function updateSelection(){
 if(selectionBox){scene.remove(selectionBox);selectionBox.geometry.dispose();selectionBox.material.dispose();selectionBox=null}
 gizmo?.hide();if(showOriginal||aiPreview)return;const bounds=selectionBounds();if(bounds.isEmpty())return;
 selectionBox=new THREE.Box3Helper(bounds,0x57e9d2);selectionBox.material.depthTest=false;selectionBox.renderOrder=100;scene.add(selectionBox);syncGizmo();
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
function updateParts(){
 const ids=new Set(chosen().map(p=>p.id)),el=$('parts');el.replaceChildren();const q=$('partSearch').value.trim().toLowerCase();
 for(const p of draft){const name=editorMeta.names[p.id]||p.id;if(q&&!ids.has(p.id)&&![name,p.id,p.role,p.finish,p.color].some(v=>String(v).toLowerCase().includes(q)))continue;
 const o=new Option((editorMeta.hidden.includes(p.id)?'◌ ':editorMeta.locked.includes(p.id)?'🔒 ':'')+name+' · '+p.finish+' · '+p.role,p.id);o.selected=ids.has(p.id);o.disabled=!editablePart(p);el.add(o)}
 $('selectionSummary').textContent=ids.size+' ชิ้นที่เลือก · '+editorMeta.hidden.filter(id=>draft.some(p=>p.id===id)).length+' ซ่อน · '+editorMeta.locked.filter(id=>draft.some(p=>p.id===id)).length+' ล็อก';
 syncGroups();const p=draft.find(v=>v.id===selected&&editablePart(v));$('properties').replaceChildren();if(!p)return;
 for(const k of keys){const l=document.createElement('label'),i=document.createElement('input');l.textContent=k;i.type='number';i.step='.05';i.value=p[k];i.disabled=showOriginal||!!aiPreview||ids.size>1;i.title=ids.size>1?'ใช้แกนจับลากเพื่อปรับหลายชิ้น':'';i.onchange=()=>{const n=Number(i.value);if(!Number.isFinite(n)||(k.startsWith('s')&&n<=0)){i.value=p[k];return}change(()=>p[k]=n)};l.append(i);$('properties').append(l)}
 for(const k of ['color','finish','role']){const l=document.createElement('label'),i=k==='role'?document.createElement('select'):document.createElement('input');l.textContent=k;if(k==='role')for(const v of roles)i.add(new Option(v,v));i.value=p[k];if(k==='color'&&/^#[0-9a-f]{6}$/i.test(p.color))i.type='color';i.disabled=showOriginal||!!aiPreview;i.onchange=()=>change(()=>{for(const part of chosen())part[k]=i.value});l.append(i);$('properties').append(l)}
}
function change(fn){if(!canTransform()||editGesture)return false;const old=clone(draft),oldSelection=selected,oldExtra=new Set(extraSelection),oldIsolation=isolated&&new Set(isolated);try{fn();validate(draft)}catch(e){draft=old;selected=oldSelection;extraSelection=oldExtra;isolated=oldIsolation;notice(e.message);updateParts();rebuild();return false}if(JSON.stringify(old)===JSON.stringify(draft)){updateParts();rebuild();return true}history.push(old);if(history.length>35)history.shift();future=[];changed();return true}
function changed(){setSelection(chosen().map(p=>p.id));clearAIPreview(false);dirty=true;localDirty=true;editEpoch++;requestId=crypto.randomUUID();updateParts();rebuild();void persistLocal();}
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
function showPanel(name){for(const node of document.querySelectorAll('[data-page]'))node.hidden=node.dataset.page!==name;for(const button of $('panelTabs').querySelectorAll('[data-panel]'))button.setAttribute('aria-pressed',String(button.dataset.panel===name));if(name==='history'&&active&&!loading&&!switching)void loadVersions();if(name==='final')void refreshPublisher();if(name==='traffic'||name==='functional')syncTrafficUI();rebuildTrafficOverlay();syncDock();syncGizmo();draw();}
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
 if(key===active||loading||switching||editGesture)return;
 if(aiPreview&&!confirm('ยกเลิก AI Preview ที่ยังไม่ยืนยันหรือไม่?'))return;
 clearAIPreview();switching=true;
 try{
  if(layoutFlight)await layoutFlight;
  if(saveFlight)await saveFlight;
  if(localDirty||localFlight){if(!await persistLocal()||localDirty){notice('กรุณาบันทึกในเครื่องหรือ Export JSON ก่อนเปลี่ยนอาคาร');return;}}
  loading=true;const epoch=++selectEpoch;
  const next=captureStudioBuilding(key,CATALOG,KINDS,{lotPoint,lotSlots,parkingVisuals});
  active=key;capture=next;editorMeta=readMeta(key);extraSelection.clear();isolated=null;syncGeometry();await loadFunctionalLayout(key);syncPlotGrid(CATALOG[key]);original=next.editable.map(p=>({...p,role:'architecture'}));draft=clone(original);selected=draft[0]?.id||'';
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
 finally{loading=false;switching=false;syncGizmo();draw()}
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
$('search').oninput=catalog;$('parts').onchange=()=>{setSelection([...$('parts').selectedOptions].map(o=>o.value));updateParts();updateSelection();draw()};
$('original').onclick=()=>{showOriginal=!showOriginal;updateParts();rebuild()};$('night').onclick=()=>{night=!night;rebuild()};$('layers').onclick=()=>{layers=!layers;rebuild()};$('home').onclick=()=>cameraHome();$('topView').onclick=()=>cameraHome(true);
$('undo').onclick=()=>{if(!history.length||showOriginal||loading||switching||aiPreview)return;future.push(clone(draft));draft=history.pop();changed()};$('redo').onclick=()=>{if(!future.length||showOriginal||loading||switching||aiPreview)return;history.push(clone(draft));draft=future.pop();changed()};
function freshId(){return 'new-'+crypto.randomUUID()}
function addCopies(copies){if(!copies.length)return;if(draft.length+copies.length>ASSETS[active].limit)throw Error('เกินงบชิ้นส่วนของอาคาร');const next=copies.map(p=>({...p,id:freshId()}));draft.push(...next);if(isolated)for(const p of next)isolated.add(p.id);setSelection(next.map(p=>p.id))}
$('add').onclick=()=>{if(!canTransform())return;if(!manualOpen())showPanel('manual');change(()=>{const t=CATALOG[active];const id=freshId();draft.push({id,layer:'visual',geometry:$('geometryChoice').value||capture.box,role:'architecture',color:'#a3b2bc',finish:'matte',glow:false,x:t.plotWidth/2,y:1,z:t.plotHeight/2,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0});isolated=null;setSelection([id])})};
$('duplicate').onclick=()=>change(()=>addCopies(chosen()));
$('remove').onclick=()=>{const ids=new Set(chosen().map(p=>p.id));if(!ids.size)return;if(ids.size>1&&!confirm('ลบ '+ids.size+' ชิ้น? Undo ได้'))return;change(()=>{draft=draft.filter(p=>!ids.has(p.id));setSelection([])})};
$('advancedDock').onclick=()=>{showPanel('manual');$('advancedTools').open=true;$('advancedTools').scrollIntoView({block:'nearest'})};
$('selectAllParts').onclick=()=>{if(!canTransform())return;setSelection(draft.filter(editablePart).map(p=>p.id));updateParts();updateSelection();draw()};
$('clearParts').onclick=()=>{setSelection([]);updateParts();updateSelection();draw()};
$('groupParts').onclick=()=>{if(!canTransform()||chosen().length<2)return;const name=prompt('ชื่อกลุ่ม','กลุ่ม '+(editorMeta.groups.length+1));if(!name?.trim())return;doMeta(()=>editorMeta.groups.push({id:crypto.randomUUID(),name:name.trim().slice(0,80),parts:chosen().map(p=>p.id)}))};
$('ungroupParts').onclick=()=>{const id=$('partGroups').value;if(id)doMeta(()=>{editorMeta.groups=editorMeta.groups.filter(g=>g.id!==id)})};
$('partGroups').onchange=()=>selectGroup($('partGroups').value);
$('hideParts').onclick=()=>doMeta(()=>{editorMeta.hidden=[...new Set([...editorMeta.hidden,...chosen().map(p=>p.id)])]});
$('lockParts').onclick=()=>doMeta(()=>{editorMeta.locked=[...new Set([...editorMeta.locked,...chosen().map(p=>p.id)])]});
$('isolateParts').onclick=()=>doMeta(()=>{const ids=chosen().map(p=>p.id);if(ids.length)isolated=new Set(ids)});
$('showParts').onclick=()=>doMeta(()=>{editorMeta.hidden=[];isolated=null});
$('unlockParts').onclick=()=>doMeta(()=>{editorMeta.locked=[]});
$('renamePart').onclick=()=>{if(!canTransform()||chosen().length!==1)return;const p=chosen()[0],name=prompt('ชื่อชิ้นส่วน',editorMeta.names[p.id]||p.id);if(name!==null)doMeta(()=>{editorMeta.names[p.id]=name.trim().slice(0,80)})};
$('axisSpace').onchange=()=>{syncGizmo();draw()};
const materials={concrete:{color:'#a3a7aa',finish:'matte'},glass:{color:'#6da9c7',finish:'glass'},metal:{color:'#a4b1be',finish:'metal'},wood:{color:'#9c704e',finish:'matte'},white:{color:'#f0eee7',finish:'matte'}};
$('applyMaterial').onclick=()=>{const m=materials[$('materialChoice').value];if(m&&chosen().length)change(()=>{for(const p of chosen())Object.assign(p,m)})};
$('arrayParts').onclick=()=>{if(!chosen().length)return;change(()=>addCopies(arrayCopies(chosen(),['X','Y','Z'].map(a=>Number($('array'+a).value)),['X','Y','Z'].map(a=>Number($('arrayD'+a).value)),ASSETS[active].limit-draft.length)))};
for(const [id,mode] of [['alignMin','min'],['alignMid','mid'],['alignMax','max'],['distributeParts','distribute']])$(id).onclick=()=>{if(chosen().length<2)return;change(()=>alignParts(chosen(),$('alignAxis').value,mode))};
$('mirrorParts').onclick=()=>{if(!chosen().length)return;change(()=>{const axis=$('alignAxis').value,parts=mirrorPositions(chosen(),axis,Number($('mirrorPlane').value));for(const p of parts){if(p.geometry!==capture.box)continue;const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx,p.ry,p.rz));for(const k of ['x','y','z'])if(k!==axis)q[k]*=-1;const r=new THREE.Euler().setFromQuaternion(q);p.rx=r.x;p.ry=r.y;p.rz=r.z}addCopies(parts)})};
$('blankDraft').onclick=()=>{if(!canTransform()||editGesture||!confirm('ล้างชิ้นส่วนกราฟิกทั้งหมดของ '+CATALOG[active].name+' เพื่อเริ่มใหม่? Undo ได้ และไม่เปลี่ยนเกมหลัก'))return;if(change(()=>{draft=[];extraSelection.clear();selected='';isolated=null}))notice('พื้นที่กราฟิกว่างแล้ว · เพิ่มวัตถุจากแถบลอย · Undo ได้')};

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
function restoreOriginalDraft(){if(!active||!capture||loading||switching||aiPreview||editGesture||publishBusy)return;const name=CATALOG[active].name;if(!confirm('เริ่มแก้โมเดล '+name+' ใหม่จากต้นฉบับ?\nเปลี่ยนเฉพาะ Draft กราฟิกของอาคารนี้ในเครื่อง ย้อนกลับด้วย Undo ได้ ไม่เปลี่ยน Layout, Supabase หรือเกมหลัก'))return;showOriginal=false;if(change(()=>{draft=clone(original);extraSelection.clear();isolated=null;selected=draft.find(editablePart)?.id||''})){editorMeta.hidden=[];editorMeta.locked=[];setSelection([draft[0]?.id]);refreshMeta();notice('คืนโมเดล '+name+' เป็นต้นฉบับแล้ว · Undo ได้ · ยังไม่ส่ง Supabase')}}
$('restoreOriginal').onclick=restoreOriginalDraft;$('resetModelDraft').onclick=restoreOriginalDraft;
$('restoreFinal').onclick=()=>{if(!active||loading||switching||aiPreview)return;const released=resolveFinal(active,STUDIO_FINAL_MODELS,capture);if(!released)return;if(!confirm('นำ Final ที่เผยแพร่อยู่กลับมาเป็น Draft?'))return;showOriginal=false;change(()=>{draft=clone(released.parts);extraSelection.clear();isolated=null;selected=draft.find(editablePart)?.id||''});};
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
let baseLayout=null,functionalLayout=null,layoutFlight=null,routeGroup=null,sandboxFrame=null,sandboxConfig=null;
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
 $('functionalIssues').textContent=functionalChanged()?'พิกัดทดลองยังไม่เชื่อมเข้ากฎการเดินรถของเกมจริง':'พิกัดเดิมของเกม · เปิดสนามทดสอบได้';
}
function updateSlotInputs(){const s=functionalLayout?.slots[Number($('funcSlot').value)];for(const k of ['u','v','aisle']){$('slot-'+k).disabled=!s;$('slot-'+k).value=s?.[k]??'';}}
async function editLayout(fn){
 if(!functionalLayout||loading||switching||layoutFlight||publishBusy)return;
 const next=clone(functionalLayout);try{fn(next);validateLayout(CATALOG[active],baseLayout,next);}catch(e){notice(e.message);syncTrafficUI();return;}
 const old=functionalLayout;functionalLayout=next;
 if(!await storeFunctionalLayout()){functionalLayout=old;}
 syncTrafficUI();rebuildTrafficOverlay();draw();
}
function routeMarker(u,v,w,h,color,handle=null){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,.035,h),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.65,depthWrite:false}));mesh.position.set(u,.17,v);mesh.userData.ownedGeometry=true;mesh.userData.layoutHandle=handle;routeGroup.add(mesh);}
function rebuildTrafficOverlay(){
 if(!routeGroup||!functionalLayout||!active)return;clear(routeGroup);
 if(document.querySelector('[data-page="functional"]').hidden){draw();return;}
 const t=CATALOG[active],l=functionalLayout,slot=Number($('funcSlot').value)||0;
 if(functionalChanged()&&l.slots.length){const lo=Math.min(...l.slots.map(s=>s.aisle),l.frontage),hi=Math.max(...l.slots.map(s=>s.aisle),l.frontage);for(const u of [l.spineIn,l.spineOut])routeMarker(u,(lo+hi)/2,l.width,Math.max(.03,hi-lo),0x45aef5);for(const v of new Set(l.slots.map(s=>s.aisle).concat(l.frontage))){const us=[l.spineIn,l.spineOut,...l.slots.filter(s=>s.aisle===v).map(s=>s.u)],left=Math.min(...us),right=Math.max(...us);routeMarker((left+right)/2,v,Math.max(.03,right-left),l.width,0x45aef5)}}
 routeMarker(l.entry,t.plotHeight,.27,.30,0x54e59b,{type:"entry"});routeMarker(l.exit,t.plotHeight,.27,.30,0xff856a,t.dualParking?null:{type:"exit"});
 for(const s of l.slots)routeMarker(s.u,s.v,Math.max(.12,t.parkingPitch-.045),.58,s.index===slot?0xffffff:0xf6cc62,{type:"slot",index:s.index});draw();
}
async function openSandbox(){
 if(!active||loading||switching||aiPreview||sandboxFrame)return;
 if(functionalChanged()&&!confirm('Layout ที่แก้ไว้ยังไม่เชื่อมกับกฎเกมจริง สนามนี้จะใช้ Layout เดิมเพื่อทดสอบเครื่องยนต์จริง เปิดต่อหรือไม่?'))return;
 if(localDirty&&!await persistLocal())return;
 const key=active,model=envelope();
 const isOriginal=modelFingerprint(model)===modelFingerprint({schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:original});
 if(!isOriginal&&capture.effects?.length){notice('โมเดลที่มีเอฟเฟกต์พิเศษยังไม่รองรับ Draft ในสนามทดสอบ');return;}
 sandboxConfig={assetKey:key,model:isOriginal?null:model};
 const f=document.createElement('iframe');f.title='SM CITY Traffic Sandbox';f.setAttribute('sandbox','allow-scripts allow-same-origin allow-modals');f.src='../?studioSandbox=1';sandboxFrame=f;
 $('sandboxHost').hidden=false;$('sandboxViewport').replaceChildren(f);
}
function closeSandbox(){
 if(sandboxFrame){sandboxFrame.remove();sandboxFrame=null;}sandboxConfig=null;$('sandboxHost').hidden=true;draw();
}
window.addEventListener('message',e=>{
 if(!sandboxFrame||e.source!==sandboxFrame.contentWindow||e.origin!==location.origin)return;
 if(e.data?.type==='smcity-sandbox-ready')e.source.postMessage({type:'smcity-sandbox-config',config:sandboxConfig},location.origin);
 if(e.data?.type==='smcity-sandbox-close')closeSandbox();
});
$('openSandbox').onclick=openSandbox;$('closeSandbox').onclick=closeSandbox;
for(const k of functionalFields)$('func-'+k).onchange=()=>editLayout(l=>l[k]=Number($('func-'+k).value));
$('funcSlot').onchange=()=>{updateSlotInputs();rebuildTrafficOverlay()};
for(const k of ['u','v','aisle'])$('slot-'+k).onchange=()=>editLayout(l=>{const s=l.slots[Number($('funcSlot').value)];if(s)s[k]=Number($('slot-'+k).value)});
$('resetLayout').onclick=()=>{if(baseLayout&&confirm('คืน Layout ต้นฉบับ? แบบร่างกราฟิกจะไม่เปลี่ยน'))void editLayout(l=>Object.assign(l,clone(baseLayout)))};
$('exportLayout').onclick=()=>{if(functionalLayout)downloadJSON(functionalLayout,active+'.functional-lab.json')};
window.addEventListener('beforeunload',e=>{if(localDirty||localFlight||saveFlight||publishBusy||aiPreview||layoutFlight){e.preventDefault();e.returnValue=''}});
try{const access=await request('smgame-creator-presence','access');if(access.developer!==true)throw Error('เฉพาะผู้สร้างเกมเท่านั้น');$('workspace').hidden=false;init3D();catalog();await selectAsset('home_starter')}catch(e){$('workspace').hidden=true;status('ไม่สามารถเปิด Studio');notice(e.message)}
