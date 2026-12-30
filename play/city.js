import {snapStreet,planStreet,previewAngles} from './road-drag.js?v=r44.43-frontage';
import {sound,soundscape} from '../sm1/city-sound.js?v=r44.19';
import {F1_COLORS,TOURIST_TAXI_COLOR,vehicleMotionKind,vehicleDisplayColor} from '../core/vehicle-visuals.js?v=r44.19';
import {pickSignal,signalOutline,junctionBounds} from './signal-hit.js?v=r44.22';
import {nextDrawTime,overlayDpr,panAnchor} from './frame-pacing.js?v=r44.19';
import {hasDecoration,decorationPoint,strokePoints,cellKey,MAX_DECORATIONS,MAX_HIDDEN_CELLS} from '../sm1/decoration.js?v=r44.22';
import {icon,labeled} from './legacy-icons.js?v=r44.19';
import {floatPlacement} from './ui-layout.js?v=r44.19';
import {focusPoint,followCenter,drawFleet} from './f1-view.js?v=r44.40-bifrost';
import {createMoodOverlay} from './mood-overlay.js?v=r44.41-traffic';
import {createEffects} from '../sm1/effects.js?v=r44.19';
import {setupCloud,creatorActivity} from '../sm1/account.js?v=r44.43-frontage';
import {verifyRoadLab,verifiedDeveloperToken,requireDeveloperToken,assertDeveloperSession} from '../sm1/account.js?v=r44.43-frontage';
import {downloadBackup,openBackup} from '../sm1/backup.js?v=r44.43-frontage';
import {cityPanel} from '../sm1/ui.js?v=r44.39-online-save';
import {get,query,queryAll,selectLane,readLane} from '../sm1/engine-controls.js?v=r44.19';
import {retiredKind,money,quote,quota,roadInfo,clock as formatClock} from './city-rules.js?v=r44.19';
import {CITY_YAW,CITY_TILT,MIN_CITY_TILT,MAX_CITY_TILT,CITY_START_CENTER,cityStartScale,cityZoom,projectGround,perspectiveProject,perspectiveUnproject,perspectiveUnprojectHeight,perspectiveSource} from '../render/camera.js?v=r44.19';
import {coast} from './phuket-coast.js?v=r44.19';
import { createCoreBridge } from '../core/core-bridge.js?v=r44.19';
import { mapOps } from '../render/scenarios.js?v=r44.19';
import { markDirty } from '../render/district.js?v=r44.23';

import {starterCity, snap, snapRoadTarget, planSnappedRoad, snapLabRoad, planLabRoad, planLabCurve, planLabRoundabout, planLabElevatedRoad, labRoundaboutArcs, labCurveControls, edgeCurve, onIsland, compactRoads} from './roads.js?v=r44.43-frontage';
import {demolitionTarget,planDemolition} from './demolition.js?v=r44.43-frontage';
import {lotRect,lotCorners} from './lot-access.js?v=r44.43-frontage';
import {halfRoad} from '../core/plots.js?v=r44.26';
import {buildStraightCurve,evalCurve} from '../core/math-curves.js?v=r44.19';
import {signalSites,junctionArt} from '../render/intersection.js?v=r44.33';

import {CATALOG,lotSlots} from '../core/catalog.js?v=r44.19';
import {point} from '../core/plots.js?v=r44.26';
import {roadFootprints} from './grid.js?v=r44.19';
import {planBuilding,lotPortal} from './buildings.js?v=r44.43-frontage';
import {takeCloudSave,stageCloudSave} from './local-save.js?v=r44.43-frontage';
import {unpackCity} from './cloud-codec.js?v=r44.39-online-save';
function labStorage(mode,blob){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('smcity-creator-roadlab-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('saves');
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result,tx=db.transaction('saves',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('saves');
   const q=mode==='get'?store.get('sumoskb'):mode==='delete'?store.delete('sumoskb'):store.put(blob,'sumoskb');
   tx.oncomplete=()=>{db.close();resolve(q.result);};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('เซฟห้องทดลองไม่ได้'));};
  };
 });
}
const roadLab=new URLSearchParams(location.search).get('roadlab')==='1';
if(roadLab&&!await verifyRoadLab())throw Error('ห้องทดลองสำหรับบัญชีผู้สร้างเท่านั้น');
let labBend=0,labOneWay=false,labTools=null,labStartLevel=0,labEndLevel=0;
if(roadLab){
 const exit=document.createElement('button');exit.textContent='ROAD LAB · กลับเกมหลัก';exit.style.cssText='position:fixed;top:env(safe-area-inset-top,0px);left:50%;transform:translateX(-50%);z-index:10000;background:#6d4218;color:white;border:1px solid #ffc36a;border-radius:8px;padding:8px;font:inherit';
 const leave=()=>{const u=new URL(location.href);u.searchParams.delete('roadlab');location.replace(u.href);};
 exit.onclick=()=>{if(confirm('ออกจากห้องทดลอง? การเปลี่ยนแปลงหลังเซฟล่าสุดจะหายไป'))leave();};
 window.addEventListener('storage',e=>{if(e.key==='smcity2.session.v1'||e.key===null)leave();});
 document.body.append(exit);
}
{
 labTools=document.createElement('section');labTools.id='lab-road-tools';labTools.className='hud-glass';labTools.dataset.noLocalize='';labTools.hidden=true;labTools.setAttribute('aria-label','เครื่องมือวาดถนน');
 labTools.style.cssText='display:none;align-items:center;justify-content:safe center;gap:4px;padding:5px;min-width:0;box-sizing:border-box;max-width:100%;overflow-x:auto;pointer-events:auto;';
 const buttons=[];
 let bendSize=.3;
 const strength=document.createElement('input');
 strength.type='range';strength.min='10';strength.max='50';strength.step='5';strength.value='30';
 strength.setAttribute('aria-label',window.SMCityLanguage?.get()==='en'?'Curvature':'ความโค้ง');strength.style.cssText='width:76px;flex:none';
 strength.oninput=()=>{if(confirmation||staged){strength.value=String(bendSize*100);return;}
   bendSize=Number(strength.value)/100;labBend=Math.sign(labBend)*bendSize;preview=null;};
 const sync=()=>{strength.hidden=!labBend||labBend===2;for(const {button,active} of buttons){const on=active();button.setAttribute('aria-pressed',String(on));button.style.background=on?'#267a8b':'transparent';button.style.color=on?'white':'inherit';}};
 const tool=(id,label,svg,active,action)=>{
  if(window.SMCityLanguage?.get()==='en')label=({free:'Free',left:'Left curve',right:'Right curve',ring:'Circle',two:'Two-way',one:'One-way'})[id]||label;
  const button=document.createElement('button');button.type='button';button.id='lab-road-'+id;button.title=label;button.setAttribute('aria-label',label);
  button.style.cssText='display:flex;flex:0 0 auto;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:42px;min-height:42px;border:1px solid #82949a55;border-radius:7px;padding:3px 5px;font:inherit;font-size:10px;cursor:pointer;touch-action:manipulation';
  button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+svg+'</svg><span>'+label+'</span>';
  button.onclick=()=>{if(!building||staged||confirmation)return;cancelConfirmation();roadDrag=null;action();sync();};buttons.push({button,active});labTools.append(button);
 };
 tool('free','อิสระ','<path d="M4 20L20 4M4 15v5h5M15 4h5v5"/>',()=>labBend===0,()=>{labBend=0;});
 tool('left','โค้งซ้าย','<path d="M5 20Q5 5 20 5M15 2l5 3-3 5"/>',()=>labBend===bendSize,()=>{labBend=bendSize;});
 tool('right','โค้งขวา','<path d="M4 5Q19 5 19 20M14 16l5 4 3-5"/>',()=>labBend===-bendSize,()=>{labBend=-bendSize;});
 labTools.append(strength);
 tool('ring','วงเวียน','<circle cx="12" cy="12" r="8"/><path d="M12 4l4 3-4 3M12 20l-4-3 4-3"/>',()=>labBend===2,()=>{labBend=2;});
 tool('two','สองทาง','<path d="M4 8h16l-4-4M20 16H4l4 4"/>',()=>!labOneWay&&labBend!==2,()=>{labOneWay=false;if(labBend===2)labBend=0;});
 tool('one','วันเวย์','<path d="M4 8h16l-4-4M4 16h16l-4-4"/>',()=>labOneWay||labBend===2,()=>{labOneWay=true;if(labBend===2)labBend=0;});
 const levelSelect=(id,label,change)=>{
  const wrap=document.createElement('label');wrap.style.cssText='display:flex;flex:0 0 auto;flex-direction:column;font-size:10px;gap:2px';
  wrap.textContent=label;const select=document.createElement('select');select.id=id;select.setAttribute('aria-label',label);
  for(let n=-3;n<=3;n++){const o=document.createElement('option');o.value=n;o.textContent=n===0?'พื้นดิน':(n>0?'+':'')+(n*5)+' ม.';select.append(o);}
  select.value='0';select.onchange=()=>{if(staged||confirmation){select.value=String(id.endsWith('start')?labStartLevel:labEndLevel);return;}change(Number(select.value));preview=null;};wrap.append(select);labTools.append(wrap);
 };
 if(roadLab)levelSelect('lab-level-start','ต้นทาง',n=>{labStartLevel=n;cancelConfirmation();roadDrag=null;});
 if(roadLab)levelSelect('lab-level-end','ปลายทาง',n=>{labEndLevel=n;hover=null;});
 sync();document.getElementById('hudDeck').prepend(labTools);
}
if(roadLab){
 const save=document.createElement('button');save.type='button';save.textContent='บันทึกห้องทดลอง';save.style.cssText=exit.style.cssText+';top:calc(env(safe-area-inset-top,0px) + 80px);';
 save.onclick=async()=>{save.disabled=true;try{await openCloud();}finally{save.disabled=false;}};document.body.append(save);
}
const gameBootKey=Symbol.for('smcity2.active-game');
if(globalThis[gameBootKey])throw Error('SM City is already running in this page');
globalThis[gameBootKey]=true;
let savedCity,loadProblem='';
let incoming=null,freshCity=false;
try{if(!roadLab){freshCity=sessionStorage.getItem('smcity2.fresh-once')==='1';sessionStorage.removeItem('smcity2.fresh-once');}}catch{}
try{if(!roadLab&&!freshCity)incoming=await takeCloudSave({authorizeDeveloper:verifyRoadLab});}catch(e){loadProblem='เปิดเมืองออนไลน์ไม่ได้ · '+e.message;}
// Only restore a save explicitly staged by the online menu or backup importer.
// Leave any legacy local snapshots untouched; do not automatically load them.
if(roadLab){try{const blob=await labStorage('get');if(blob){const data=await unpackCity(blob);if(data.version!==2||data.map?.roadLab!==true||data.management?.roadLab!==true)throw Error('เซฟไม่ใช่ของห้องทดลอง');incoming=data;}}catch(e){loadProblem='เปิดเซฟห้องทดลองไม่ได้ · '+e.message;}}
savedCity=incoming||null;
let map = savedCity?.map||starterCity();if(roadLab)map={...map,roadLab:true};else if(map.roadLab){map={...map};delete map.roadLab;}
// Old saves can contain an arbitrary number of construction seams. Show
// the compact geometry immediately. Preserve an active simulation byte for
// byte until the next edit, which already needs a network rebuild.
let deferredRoads=null;
map={...map,freeRoads:true};
if(savedCity&&!roadLab&&!savedCity.map.freeRoads){
  const compact=compactRoads(map);
  if(compact.ops?.length){
    if(savedCity.version===2)deferredRoads={map,ops:compact.ops};
    map=compact.map;
  }
}
function commitEdit(ops){
  const action={lot:staged.lot,road:staged.road,move:staged.move};
  if(staged.map.edges!==map.edges)action.upkeep=roadInfo(staged.map).upkeep;
  engine.send({type:'editBatch',action,ops:deferredRoads?deferredRoads.ops.concat(ops):ops});
}
let heatVisible=false,heatEdges=new Map(),heatGeometry=[];
let decorTool='',decorKind='shade',decorSnap=false,decorRotation=0,decorSelection=-1,decorMoving=false,decorDrag=null,decorAnchor=null;
const decorQuick=get('landscapeQuickActions');
let movePick=false,decorDestination=null;
const en=()=>document.documentElement.lang==='en';
const textFor=(th,eng)=>en()?eng:th;
const guide=document.createElement('div');
guide.id='editGuide';guide.hidden=true;guide.className='hud-glass';
guide.innerHTML='<span role="status"></span><button type="button" id="rotateDecor" hidden></button><button type="button" id="stopEdit"></button>';
get('hudDeck').prepend(guide);
const rotateButton=guide.querySelector('#rotateDecor');
rotateButton.onclick=decorRotate;
guide.lastChild.onclick=()=>office.resetTool();
let lastRoadError='',roadErrorUntil=0;
function roadGuideMessage(){
 const error=anchor&&hover?(preview?.plan.error||preview?.quoteError):
   !anchor&&performance.now()<roadErrorUntil?lastRoadError:'';
 if(error)return window.SMCityLanguage?.text(error)??error;
 return anchor?textFor('แตะปลายถนน','Tap the end of the road'):textFor('ลากถนน หรือแตะจุดเริ่มและปลาย','Drag or tap the start and end');
}
function updateEditGuide(){
 const active=!roadLab&&!office.open&&!landMode&&document.documentElement.dataset.hud!=='view'&&(movePick||movingLot||deleting||decorTool||building||lotMode);
 if(guide.hidden===!!active)guide.hidden=!active;
 if(!active)return;
 const canRotate=decorTool.startsWith('tree:')||decorTool==='treeRow'||decorTool==='treeBrush'||(decorTool==='landscapeSelect'&&decorSelection>=0);
 if(rotateButton.hidden===canRotate)rotateButton.hidden=!canRotate;
 if(canRotate){
  const label=textFor('↻ หมุน','↻ Rotate')+' · '+decorRotation*90+'°';
  if(rotateButton.textContent!==label)rotateButton.textContent=label;
 }
 const msg=movePick?textFor('แตะหรือลากอาคารและของตกแต่ง','Tap or drag a building or decoration'):
  decorMoving?textFor('แตะจุดใหม่ หรือลากไปวาง','Tap a destination or drag to move'):
  movingLot?(lotPreview?.error||textFor('แตะหรือลากไปยังที่ว่างริมถนน','Tap or drag to an open roadside plot')):
  deleting?textFor('แตะของตกแต่ง อาคาร หรือถนนที่จะรื้อ','Tap a decoration, building or road to remove'):
  decorTool==='landscapeSelect'?textFor('แตะชิ้นเดิมซ้ำเพื่อเลือกชิ้นที่ซ้อนกัน','Tap again to cycle through stacked decorations'):
  decorTool.startsWith('tree:')?(decorSelection>=0?textFor('หมุนชิ้นล่าสุด หรือแตะวางเพิ่ม','Rotate last or tap to add'):textFor('แตะเพื่อวาง','Tap to place')):
  decorTool==='eraseTree'?textFor('แตะของตกแต่งหรือต้นไม้ที่จะลบ','Tap a decoration or tree to remove'):
  decorTool?textFor('ลากเพื่อวางเป็นแนวหรือกลุ่ม','Drag to place a row or cluster'):
  building?roadGuideMessage():
  lotPreview?.error||textFor('แตะหรือลากเพื่อวางอาคารริมถนน','Tap or drag to place along a road');
 if(guide.firstChild.textContent!==msg)guide.firstChild.textContent=msg;
 const label=textFor('ยกเลิก','Cancel');
 if(guide.lastChild.textContent!==label)guide.lastChild.textContent=label;
}
get('landscapeQuickRotate').textContent=textFor('↻ หมุน','↻ Rotate');
get('landscapeQuickMove').textContent=textFor('ย้าย','Move');
get('landscapeQuickDelete').textContent=textFor('รื้อ','Remove');

let decorCursor=null;
function previewDecor(){
 if(!decorTool||pointers.size>1||office.open||cloud.open||effects.open||staged)return [];
 const p=decorDestination||decorCursor;if(!p)return [];
 const d=decorMoving&&map.decorations?.[decorSelection];
 const row=decorTool==='treeRow'||decorTool==='treeBrush';
 if(!d&&!row&&!decorTool.startsWith('tree:'))return [];
 const points=row?strokePoints(decorDrag?.start||p,p,decorTool==='treeBrush'):[p];
 const limit=d?1:MAX_DECORATIONS-(map.decorations?.length||0);
 const out=[];
 for(const pt of points){
   if(out.length>=limit)break;
   const q=decorPosition(pt);if(q)out.push({...q,kind:d?d.kind:decorKind,rotation:decorRotation});
 }
 return out.length<=32?out:Array.from({length:32},(_,i)=>out[Math.round(i*(out.length-1)/31)]);
}
function clearDecor(){decorCursor=null;movePick=false;decorDestination=null;decorTool='';decorSelection=-1;decorMoving=false;decorDrag=null;decorAnchor=null;decorQuick.hidden=true;}
function replaceDecor(decorations,hiddenDecorCells=map.hiddenDecorCells||[]){
 map={...map,decorations,hiddenDecorCells};
 if(deferredRoads)deferredRoads.map={...deferredRoads.map,decorations,hiddenDecorCells};
 markDirty();
}
function decorPosition(p){if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!onIsland(p)||effects.locked(p))return null;const q=decorationPoint(p,decorSnap);return onIsland(q)&&!effects.locked(q)?q:null;}
function plantDecor(points){const list=[...(map.decorations||[])];let changed=false;
 for(const p of points){if(list.length>=MAX_DECORATIONS)break;const q=decorPosition(p);if(!q)continue;list.push({...q,kind:decorKind,rotation:decorRotation});changed=true;}
 if(changed){
  if(decorTool.startsWith('tree:')){decorSelection=list.length-1;decorAnchor=list[decorSelection];}
  sound('node');replaceDecor(list);
 }else notifySave(list.length>=MAX_DECORATIONS?'จำนวนของตกแต่งเต็มแล้ว':'เลือกพื้นที่บนเกาะที่ซื้อแล้ว');
}
function decorPick(p,cycle=true){
 const items=map.decorations||[],hits=[],v=view(),target=project(p,v);
 for(let i=items.length-1;i>=0;i--){
  const t=items[i],dist=Math.hypot(t.x-p.x,t.y-p.y);
  if(dist>Math.max(3,36/scale))continue;
  const q=project(t,v),pixels=Math.hypot(q.x-target.x,q.y-target.y);
  if(q.depth>0&&(dist<.65||pixels<=21))hits.push({i,pixels});
 }
 hits.sort((a,b)=>a.pixels-b.pixels);
 if(!hits.length)return -1;
 const old=cycle?hits.findIndex(t=>t.i===decorSelection):-1;
 return hits[(old+1)%hits.length].i;
}
function selectDecor(i,move=false){
 hideQuick();movePick=false;decorTool='landscapeSelect';decorSelection=i;
 const d=map.decorations?.[i];
 decorAnchor=d;decorRotation=d.rotation;decorMoving=move;decorDestination=null;
 resetFloat(decorQuick);
}
function removeDecor(i){
 const d=map.decorations?.[i];if(!d||staged)return;
 const prev=decorSelection;decorSelection=i;
 office.confirm(textFor('รื้อของตกแต่ง','Remove decoration'),office.decorationName(d.kind),()=>{
  if(map.decorations?.[i]!==d||staged)return;
  const list=map.decorations.slice();list.splice(i,1);replaceDecor(list);
  decorSelection=-1;decorMoving=false;decorAnchor=decorDestination=null;decorQuick.hidden=true;
  if(!deleting&&decorTool!=='eraseTree')office.resetTool();
  sound('dozeSmall');
 },()=>{decorSelection=prev;});
}
function dropDecor(p){
 const q=decorPosition(p),i=decorSelection,d=map.decorations?.[i];
 if(!d||!q){decorDestination=null;notifySave(textFor('เลือกจุดบนเกาะในพื้นที่ที่เปิดแล้ว','Choose unlocked land'));return;}
 decorDestination=q;
 office.confirm(textFor('ย้ายของตกแต่ง','Move decoration'),office.decorationName(d.kind)+textFor(' · ฟรี',' · Free'),()=>{
  if(map.decorations?.[i]!==d||staged)return;
  const list=map.decorations.slice();list[i]={...d,...q,rotation:decorRotation};
  replaceDecor(list);office.resetTool();sound('node');
 },()=>{decorDestination=null;});
}
function decorTap(p){
 if(decorTool==='eraseTree'){
  const i=decorPick(p,false);
  if(i>=0)return removeDecor(i);
  if(decorPosition(p))office.confirm(textFor('ลบต้นไม้ธรรมชาติ','Clear natural trees'),textFor('บริเวณ 3 × 3 ช่อง','3 × 3 cells'),()=>{
   const hidden=new Set(map.hiddenDecorCells||[]);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)hidden.add(cellKey(p.x+dx,p.y+dy));
   replaceDecor(map.decorations||[],[...hidden].slice(-MAX_HIDDEN_CELLS));
  });
  return;
 }
 if(decorTool==='landscapeSelect'){
  if(decorMoving)return dropDecor(p);
  const i=decorPick(p);
  if(i>=0)selectDecor(i);
  else{clearDecor();showQuick(demolitionTarget(map,p,0),p);}
  return;
 }
 if(decorTool.startsWith('tree:'))plantDecor([p]);
 else if(decorTool==='treeRow'||decorTool==='treeBrush')plantDecor(strokePoints(p,p,decorTool==='treeBrush'));
}
// A move is provisional until confirmed. Cache the preview so the district
// mesh rebuilds only when the user changes the angle or the source changes.
let rotationCache=null;
function rotationPreview(){
 const item=map.decorations?.[decorSelection];
 if(!decorMoving||!item||item.rotation===decorRotation){rotationCache=null;return map;}
 if(rotationCache?.source===map&&rotationCache.index===decorSelection&&rotationCache.angle===decorRotation)return rotationCache.preview;
 const decorations=map.decorations.slice();
 decorations[decorSelection]={...item,rotation:decorRotation};
 const preview={...map,decorations};
 rotationCache={source:map,index:decorSelection,angle:decorRotation,preview};
 return preview;
}
function decorRotate(){
 if(!decorTool||staged||office.open||decorTool==='eraseTree')return;
 const item=map.decorations?.[decorSelection];
 if(!item&&decorTool==='landscapeSelect')return;
 decorRotation=(decorRotation+1)%4;
 if(item&&!decorMoving){
  const list=map.decorations.slice();
  list[decorSelection]={...item,rotation:decorRotation};
  decorAnchor=list[decorSelection];replaceDecor(list);
 }
 sound('node');
}
get('landscapeQuickRotate').onclick=decorRotate;
get('landscapeQuickMove').onclick=()=>{const item=map.decorations?.[decorSelection];if(!item)return;decorMoving=true;decorRotation=item.rotation;hint.textContent='แตะตำแหน่งใหม่เพื่อย้ายของตกแต่ง';};
get('landscapeQuickDelete').onclick=()=>removeDecor(decorSelection);
let movingLot=null;
let lotMode=false,lotKey=null,lotPreview=null,lotLocked=false,lotDrag=null,lotFootprints=[];
const cityClock=query('#city-clock');
const lotButton=query('#lot-build'),catalog=query('#lot-catalog'),lotConfirm=query('#lot-confirm');
let hoveredSignal=null;
let showGrid=false, sites,signalBounds=new Map(), staged=null, building=false, deleting=false, anchor=null, hover=null, preview=null, confirmation=null, roadDrag=null;
let islandOverview=false;
let center=savedCity?.camera.center||{...CITY_START_CENTER}, scale=savedCity?.camera.scale||0;
const build=query('#build'), erase=query('#erase'), hint=query('#hint');
const eraseHint='แตะของตกแต่ง อาคาร หรือถนนที่จะรื้อ';
const confirmYes=query('#road-confirm-yes');
const confirmBox=query('#road-confirm'), confirmText=query('#road-confirm-text');
const quickBox=get('buildingQuickActions'),quickName=get('selectionQuickName');
const quickMove=get('buildingQuickMove');
const quickInfo=get('selectionQuickInfo'),quickDemolish=get('buildingQuickDemolish');
let quickTarget=null,confirmPoint=null,lotConfirmPoint=null,pendingBuildingInspect=null;
const floatMemo=new WeakMap(),floatSizes=new WeakMap();
function hideQuick(){quickTarget=null;quickBox.hidden=true;floatMemo.delete(quickBox);floatSizes.delete(quickBox);}
function resetFloat(el){floatMemo.delete(el);floatSizes.delete(el);el.style.removeProperty('left');el.style.removeProperty('top');}
function positionFloat(el,p,v,centered=false){
 if(el.hidden||(!p&&!centered))return;
 let q=centered?{x:v.w/2,y:(v.h-deckHeight)/2,depth:1}:project(p,v);
 const visible=q.depth>0&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.x<=v.w&&q.y>=0&&q.y<=v.h;
 if(!visible&&el===quickBox){hideQuick();return;}
 if(!visible){centered=true;q={x:v.w/2,y:(v.h-deckHeight)/2};}
 const old=floatMemo.get(el);
 let size=floatSizes.get(el);
 if(!size||size.vw!==v.w||size.vh!==v.h||size.deck!==deckHeight){
  const rect=el.getBoundingClientRect();
  size={width:rect.width,height:rect.height,vw:v.w,vh:v.h,deck:deckHeight};floatSizes.set(el,size);
 }
 const pos=floatPlacement(q,size,v,deckHeight,centered);
 if(old&&old.x===pos.x&&old.y===pos.y)return;
 el.style.left=pos.x+'px';el.style.top=pos.y+'px';floatMemo.set(el,pos);
}
function drawEditSelection(v,dpr){
 const selected=map.decorations?.[decorSelection];
 const lot=movingLot||quickTarget?.id!=null&&map.lots.find(l=>l.id===quickTarget.id);
 if(!selected&&!lot)return;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
 if(lot)worldPolygon(lotCorners(lot).map(([x,y])=>({x,y})),v,'#49e9cd36','#74ffda');
 if(selected){
  const a=project(selected,v),b=decorDestination&&project(decorDestination,v);
  ctx.lineWidth=2.5;ctx.strokeStyle=deleting||decorTool==='eraseTree'?'#ff796d':'#6affd1';
  if(a.depth>0){
   ctx.beginPath();ctx.ellipse(a.x,a.y,21,14,0,0,Math.PI*2);ctx.stroke();
   if(!deleting&&decorTool!=='eraseTree'){
    // Show orientation even for rotationally symmetric objects.
    const angle=v.yaw-decorRotation*Math.PI/2;
    ctx.save();ctx.translate(a.x,a.y);ctx.scale(1,14/21);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(0,32);ctx.lineTo(-6,20);ctx.lineTo(6,20);ctx.closePath();
    ctx.fillStyle=ctx.strokeStyle;ctx.fill();ctx.restore();
   }
   if(b?.depth>0){
    ctx.setLineDash([6,5]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    ctx.setLineDash([]);ctx.beginPath();ctx.arc(b.x,b.y,15,0,Math.PI*2);ctx.stroke();
   }
  }
 }
 ctx.restore();
}
function updateFloating(v){
 updateEditGuide();
 if(quickTarget){
  if(quickTarget.map!==map||office.open||effects.open||cloud.open||staged||landMode||building||deleting||lotMode)hideQuick();
  else positionFloat(quickBox,quickTarget.anchor,v);
 }
 if(!confirmBox.hidden)positionFloat(confirmBox,confirmPoint,v,confirmBox.classList.contains('demolition'));
 if(!lotConfirm.hidden)positionFloat(lotConfirm,lotConfirmPoint,v);
 const d=map.decorations?.[decorSelection],placing=decorTool.startsWith('tree:');
 const p=d||decorAnchor,q=p&&project(p,v);decorQuick.hidden=decorMoving||!decorTool||(!roadLab&&placing)||(!d&&!placing)||!q||q.depth<=0||q.x<0||q.y<0||q.x>v.w||q.y>v.h||office.open||cloud.open||effects.open;
 if(!decorQuick.hidden){const move=get('landscapeQuickMove'),del=get('landscapeQuickDelete'),hidden=!d||decorMoving;if(move.hidden!==hidden||del.hidden!==hidden){move.hidden=del.hidden=hidden;resetFloat(decorQuick);}positionFloat(decorQuick,p,v);}
}
function showQuick(hit,p,signal=null){
 const lot=!hit.edge&&hit.lots?.[0],edge=hit.edge;
 if(!lot&&!edge&&!signal){hideQuick();return;}
 quickTarget={map,point:p,anchor:lot?{x:lot.x,y:lot.y}:signal?{x:signal.x,y:signal.y}:p,id:lot?.id,signal:signal?.id};
 quickMove.hidden=!lot||retiredKind(CATALOG[lot.key].kind);quickInfo.hidden=!lot&&!signal;quickDemolish.hidden=!!hit.error||(!lot&&!edge);
 if(quickInfo.hidden&&quickDemolish.hidden){hideQuick();return;}
 quickName.textContent=lot?CATALOG[lot.key].name:signal?'แยก #'+signal.id:'ถนน '+({small:2,medium:4,large:8,oneway:2}[edge?.roadType]||'')+' เลน';
 quickBox.hidden=false;resetFloat(quickBox);positionFloat(quickBox,quickTarget.anchor,view());
}
quickMove.onclick=()=>officeMove(quickTarget&&map.lots.find(l=>l.id===quickTarget.id));
function officeMove(l){if(!l||retiredKind(CATALOG[l.key]?.kind)||!ready||staged||skipping)return;setMode('lot');movingLot=l;lotKey=l.key;catalog.hidden=true;get('cancelMoveBuilding').hidden=true;get('dock-idle').hidden=false;hint.textContent='ย้าย'+CATALOG[l.key].name+'ฟรี · เลือกตำแหน่งริมถนน';labeled(get('lot-confirm-yes'),'move','ย้าย');};
get('cancelMoveBuilding').onclick=()=>setMode('');
quickInfo.onclick=()=>{const t=quickTarget;if(!t||t.map!==map||!ready||staged)return;hideQuick();if(t.signal!=null)office.show('signals',t.signal);else if(t.id!=null){pendingBuildingInspect=t.id;engine.send({type:'inspect',id:t.id});}};
quickDemolish.onclick=()=>{const t=quickTarget;if(!t||t.map!==map||!ready||staged)return;hideQuick();setMode('erase');requestDemolition(t.point);};
get('quick-close').onclick=hideQuick;
document.addEventListener('pointerdown',e=>{if(quickTarget&&!quickBox.contains(e.target))hideQuick();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideQuick();});
const curves = new Map();
const canvas = query('#map');
const ctx = canvas.getContext('2d');
// Andaman is the only active renderer. The 2D canvas is input/HUD only.
const graphicsStatus=document.createElement('div');
graphicsStatus.hidden=true;
graphicsStatus.setAttribute('role','status');
graphicsStatus.style.cssText='position:fixed;inset:40% auto auto 50%;transform:translateX(-50%);z-index:2147483647;background:#102132;color:white;padding:16px;border-radius:12px;text-align:center';
const graphicsMessage=document.createElement('span'),graphicsRetry=document.createElement('button');
const graphicsEnglish=()=>document.documentElement.lang==='en';
graphicsRetry.textContent=graphicsEnglish()?'Reload page':'โหลดหน้าใหม่';
graphicsRetry.onclick=()=>location.reload();
graphicsStatus.append(graphicsMessage,' ',graphicsRetry);
document.body.append(graphicsStatus);
let islandView=null,recovering=false,retryTimer;
function graphicsFailed(error){
  clearTimeout(retryTimer);
  console.error('Andaman renderer unavailable',error);
  islandView?.canvas.remove();islandView=null;
  graphicsMessage.textContent=graphicsEnglish()?'Cannot start WebGL 2.':'Andaman เปิดกราฟิกไม่ได้ · ตรวจสอบ WebGL 2';
  graphicsRetry.hidden=false;graphicsStatus.hidden=false;
}
import('./andaman.js?v=r44.34').then(({andaman})=>{
  const surface=document.createElement('canvas');
  function rebuild(){
    // Restoring the context invalidates every GPU handle, including cached buffers.
    const view=andaman(canvas,surface);
    if(!view)throw Error('WebGL 2 unavailable');
    view.setQuality(graphicQuality);
    islandView=view;
    recovering=false;
    clearTimeout(retryTimer);
    lastTime=null;debt=0;
  }
  surface.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if(!surface.isConnected)return;
    recovering=true;
    graphicsMessage.textContent=graphicsEnglish()?'Restoring graphics…':'กำลังกู้คืนกราฟิก…';
    graphicsRetry.hidden=true;graphicsStatus.hidden=false;
    clearTimeout(retryTimer);
    retryTimer=setTimeout(()=>{graphicsRetry.hidden=false;},12000);
  });
  surface.addEventListener('webglcontextrestored',()=>{
    if(recovering&&surface.isConnected)try{rebuild();}catch(error){graphicsFailed(error);}
  });
  rebuild();
}).catch(graphicsFailed);

let yaw=savedCity?.camera.yaw??CITY_YAW, tilt=savedCity?.camera.tilt??CITY_TILT, topDown=false;

function view() {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w&&h&&!islandOverview)scale=cityZoom(scale||cityStartScale(w,h),w,h);
  const cameraTilt=topDown?1:tilt,cameraYaw=topDown?0:yaw;
  const p=projectGround(center.x,center.y,0,0,scale,cameraTilt,cameraYaw);
  return {w,h,ox:w/2-p.x,oy:h/2-p.y,scale,tilt:cameraTilt,yaw:cameraYaw,perspective:!topDown};
}

const parkingViews=new Map(),parkedGeometry=new WeakMap();let lotCars=[];
const nativeDpr=Math.min(2,devicePixelRatio||1);
let reduceLights=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
try{const pref=localStorage.getItem('smcity.reduceLights');if(pref!==null)reduceLights=pref==='1'}catch{}
let graphicQuality='medium';try{const q=localStorage.getItem('smcity2.graphics');if(['veryHigh','medium','low'].includes(q))graphicQuality=q;}catch{}
let minDpr=Math.min(nativeDpr,graphicQuality==='low'?0.75:1.25);
// Give 1x screens a modest sampling margin. Adaptive resolution can
// still return to native, and overlayDpr retains the same pixel budget.
const maxDpr=()=>graphicQuality==='low'?Math.min(nativeDpr,1):Math.max(nativeDpr,graphicQuality==='veryHigh'?1.5:1.25);
let targetDpr=Math.min(maxDpr(),matchMedia('(pointer:coarse)').matches?1.5:2),lastDraw=null,frameN=0,fpsAt=performance.now(),lowFps=0,highFps=0,lastDprChange=0;
let prevPos=new Map(),nextPos=new Map(),poseAt=0,poseSpan=33,poseClock=-1,poseSimSpan=1/30;
// Two independent frame buffers. Never mutate a pose used by interpolation.
let previousPool=[],currentPool=[];
const drawnPose={x:0,y:0,angle:0};let roadIds=null;const activeF1=new Map(),f1Fx=new Map();
function resetMotion(){activeF1.clear();f1Fx.clear();roadIds=null;prevPos.clear();nextPos.clear();previousPool.length=currentPool.length=0;poseAt=0;poseClock=-1;poseSimSpan=1/30;}
function recordPose(index,id,x,y,angle,color,kind,roadHeight=0){
  let item=currentPool[index];
  if(!item)currentPool[index]=item={x,y,angle,color,kind};
  else {item.x=x;item.y=y;item.angle=angle;item.color=color;item.kind=kind;}
  item.roadHeight=roadHeight;
  nextPos.set(id,item);
}
function receivePoses(f,u,count,ids,s){
  const now=performance.now(),simClk=s?.simSeconds??-1;
  if(simClk<poseClock)resetMotion();
  // If the next worker frame arrives early, rebase on the actually displayed pose.
  // Reuse existing objects; no allocation or extra work for a completed frame.
  if(poseAt&&now-poseAt<poseSpan)nextPos.forEach((n,id)=>pose(id,n.x,n.y,n.angle,n.kind,n.color,now,n,n.roadHeight));
  const rawSpan=poseAt?Math.max(16,Math.min(100,now-poseAt)):33;
  poseSpan=poseAt?poseSpan+(rawSpan-poseSpan)*0.35:33;
  poseSimSpan=poseClock>=0&&simClk>poseClock?Math.min(0.5,simClk-poseClock):1/30;
  poseAt=now;poseClock=simClk;
  const reuse=prevPos;prevPos=nextPos;nextPos=reuse;nextPos.clear();
  const reusePool=previousPool;previousPool=currentPool;currentPool=reusePool;
  let index=0;
  if(ids?.length===count)for(let i=0;i<count;i++){
    const o=i*6,id=ids[i];
    if(id)recordPose(index++,id,f[o],f[o+1],f[o+2],u[o+5],0,roadLab?f[o+3]:0);
  }
  for(const v of s?.lotCars||[])if(v.agent)recordPose(index++,v.agent,v.x,v.y,v.angle,v.colorRGBA,vehicleMotionKind(v));
}
function pose(id,x,y,a,kind,color,t,out=drawnPose,roadHeight=0){
  out.x=x;out.y=y;out.angle=a;out.roadHeight=roadHeight;
  if(!id)return out;
  const p=prevPos.get(id),n=nextPos.get(id);
  if(!p||!n||p.color!==color||n.color!==color||kind===3||p.kind===3||n.kind===3)return out;
  if((color>>>0)===TOURIST_TAXI_COLOR&&(p.kind!==kind||n.kind!==kind))return out;
  const dx=x-p.x,dy=y-p.y,same=p.kind===kind;
  const limit=same?Math.min(2.5,Math.max(1.2,poseSimSpan*8.0)):.8;
  if(dx*dx+dy*dy>limit*limit)return out;
  let da=a-p.angle;
  if(da>Math.PI||da< -Math.PI)da-=2*Math.PI*Math.round(da/(2*Math.PI));
  if(Math.abs(da)>(same?2.0:1.2))return out;
  const q=Math.max(0,Math.min(1,(t-poseAt)/poseSpan));
  out.x=p.x+dx*q;out.y=p.y+dy*q;out.angle=p.angle+da*q;
  if(roadLab)out.roadHeight=p.roadHeight+(roadHeight-p.roadHeight)*q;
  return out;
}
function readParking(stats){if(!stats)return;for(const id of stats.removedLots||[])parkingViews.delete(id);for(const l of stats.lots||[])parkingViews.set(l.id,l);lotCars=stats.lotCars||[];}
let seconds = savedCity?.seconds||0;
let ready = false;
let lastTime = null;
let debt = 0,simulationSpeed=savedCity?.speed||1;
const saveNote=query('#save-note');
let noteTimer;
function notifySave(msg){saveNote.textContent=msg;saveNote.classList.add('show');clearTimeout(noteTimer);noteTimer=setTimeout(()=>saveNote.classList.remove('show'),3500);}
if(incoming){incoming=null;notifySave('เปิดเมืองที่เลือกแล้ว');}
const cloud={get open(){return get('memberGate').open}};
let cloudRequest,cloudSerial=0;
const captureBackup=()=>new Promise((resolve,reject)=>{
  if(!ready||staged||skipping||cloudRequest)throw Error('รอให้เกมพร้อมก่อน');
  const requestId=++cloudSerial;
  const timer=setTimeout(()=>{if(cloudRequest?.requestId===requestId)cloudRequest=null;reject(Error('เตรียมเซฟไม่สำเร็จ'));},60000);
  cloudRequest={resolve,reject,timer,requestId};
  engine.send({type:'savePlay',cloud:true,requestId,city:{map:deferredRoads?.map??map,camera:{center,scale,yaw,tilt},speed:simulationSpeed}});
});
const openCloud=roadLab?async()=>{try{const token=await requireDeveloperToken(),blob=await captureBackup();assertDeveloperSession(token);await labStorage('put',blob);notifySave('บันทึกห้องทดลองในเครื่องแล้ว');}catch(e){notifySave(e.message);}}:setupCloud(captureBackup);
function openCloudMenu(mode='saves'){
 if(!ready||staged||skipping)return notifySave('รอให้เกมพร้อมก่อน');
 if(cloud.open)return;
 openCloud(typeof mode==='string'?mode:'saves');
}
for(const id of ['cloud-open','cloud-shortcut','cloud-save-menu'])
 get(id).onclick=openCloudMenu;
for(const b of queryAll('#speed-controls button')){b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===simulationSpeed));b.classList.toggle('active',Number(b.dataset.speed)===simulationSpeed);}
if(loadProblem||savedCity?.warning)notifySave(loadProblem||savedCity.warning);
for(const b of queryAll('#speed-controls button'))b.onclick=()=>{
  simulationSpeed=Number(b.dataset.speed);debt=0;lastTime=null;
  for(const p of queryAll('#speed-controls button')){p.setAttribute('aria-pressed',String(p===b));p.classList.toggle('active',p===b);}
};
let pending=false,paused=false,landMode=false,skipping=false;
const skipDayBtn=query('#skip-day');
skipDayBtn.onclick=()=>{
 if(!ready||pending||staged||confirmation||lotLocked||skipping||cloudRequest||!office.data)return notifySave('รอให้เมืองพร้อมก่อน');
 const message='ข้ามไป 06:00 วันถัดไป? ไม่มีค่าธรรมเนียม แต่จะไม่ได้รับภาษีและรายได้ธุรกิจของวันที่ข้าม ยังจ่ายค่าดูแลตามปกติ และรถจะกลับบ้าน';if(!confirm(window.SMCityLanguage?.text(message)??message))return;
 hideQuick();skipping=true;skipDayBtn.disabled=true;debt=0;lastTime=null;
 engine.send({type:'skipDay',day:office.data.current.day});
};
const office=cityPanel(m=>engine.send(m),()=>setMode('land'),()=>ready&&!staged&&!skipping);
// Both UI versions use the worker-owned city balance.
for(const control of queryAll('.dashboard-title, #cityVersion'))control.addEventListener('click',()=>{
 if(ready&&!staged&&!skipping&&!cloudRequest)engine.send({type:'brandBonus'});
});
const pause=query('#pause');
pause.onclick=()=>{
  paused=!paused;lastTime=null;debt=0;
  pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-pressed',String(paused));
};
const effects=createEffects(fields=>engine.send({type:'cityAction',...fields}),()=>office.data,notifySave);
const mood=createMoodOverlay();
const moodBtn=get('toggleCarDiamonds'),themeBtn=get('toggleEyeComfort');
let moodVisible=true;
try{moodVisible=localStorage.getItem('smcity2-mood-visible')!=='off';}catch(_){}
function syncMood(){
 moodBtn.setAttribute('aria-pressed',String(moodVisible));moodBtn.title=moodVisible?'ซ่อนสถานะรถและอาคาร · แจ้งรถติดเมื่อเดินทางเกิน 120 นาที':'แสดงสถานะรถและอาคาร · แจ้งรถติดเมื่อเดินทางเกิน 120 นาที';
 moodBtn.setAttribute('aria-label',moodBtn.title);get('toggleCarDiamondsText').textContent=moodVisible?'ซ่อนสถานะ':'สถานะอีโมจิ';
 if(!moodVisible){mood.clear();effects.clearMood();}
}
syncMood();
moodBtn.onclick=()=>{moodVisible=!moodVisible;try{localStorage.setItem('smcity2-mood-visible',moodVisible?'on':'off');}catch(_){}syncMood();engine.send({type:'moodVisibility',visible:moodVisible});};
function syncTheme(){
 const dark=document.documentElement.classList.contains('smcity-gray-ui');
 themeBtn.setAttribute('aria-pressed',String(dark));themeBtn.querySelector('[aria-hidden]').textContent=dark?'🌙':'☀️';
 themeBtn.querySelector('.command-theme-label').textContent=dark?'มืด':'สว่าง';themeBtn.title=dark?'สลับเป็นโหมดสว่าง':'สลับเป็นโหมดมืด';
 themeBtn.setAttribute('aria-label',themeBtn.title);query('meta[name="theme-color"]').content=dark?'#172736':'#edf5fa';
}
syncTheme();
themeBtn.onclick=()=>{const dark=document.documentElement.classList.toggle('smcity-gray-ui');try{localStorage.setItem('smcity-theme-light-default-v1',dark?'dark':'light');}catch(_){}syncTheme();};
window.addEventListener('storage',e=>{if(e.key==='smcity-theme-light-default-v1'){document.documentElement.classList.toggle('smcity-gray-ui',e.newValue==='dark');syncTheme();}});
const exitLand=query('#exit-land');
get('land-tool').onclick=()=>setMode(landMode?'':'land');
exitLand.onclick=()=>setMode('');
function refreshState(state,receipt=null){
 if(!state)return;
 const previous=office.data;
 if(receipt?.gift||receipt?.land!=null)sound('register');
 else if(previous&&state.level>previous.level)sound('upgrade');
 office.update(state);effects.update(state,receipt);
 if(!roadLab)creatorActivity(state);
 if(lotMode&&!movingLot&&state.opened&&previous)refreshCatalog();
}
function fail(message) {
  ready = false;
  if(cloudRequest){clearTimeout(cloudRequest.timer);cloudRequest.reject(Error(message));cloudRequest=null;}
  skipping=false;pending=false;skipDayBtn.disabled=false;hideQuick();cancelConfirmation();clearLot();
  staged=null; build.disabled=erase.disabled=lotButton.disabled=true;
  const error = query('#error');
  error.textContent = 'เปิดพื้นที่เล่นไม่ได้ · ' + message;
  error.hidden = false;
}


let watchId=0,watchTarget=null,watchPoint=null,landingFx=[];
const watchBar=get('f1-follow'),watchLabel=get('f1-id'),watchState=get('f1-status');
function followF1(id=0){
 if(!id&&!watchId)return;
 watchId=id;watchTarget=watchPoint=null;watchBar.hidden=true;
 if(id){setMode('');islandOverview=false;scale=cityZoom(Math.max(scale,46),canvas.clientWidth,canvas.clientHeight);}
 engine.send({type:'followF1',id});
}
function readFollow(m){
 if(!watchId||m.followId!==watchId)return;
 if(!m.target){followF1();notifySave('รถคันนี้ไม่มีคนขับแล้ว');return;}
 watchTarget=m.target;
 watchLabel.textContent='F1 #'+watchId;
 watchLabel.style.color=({speed:'#ff839b',smart:'#71dcff',fly:'#ffe600',warp:'#4effa0'})[watchTarget.key];
 watchBar.hidden=false;
}
function moveFollow(){
 if(!watchTarget)return;
 const t=watchTarget;
 watchPoint=focusPoint(t,nextPos,lotCars);
 if(!watchPoint)return;
 const p=watchPoint;
 if(t.agent&&nextPos.has(t.agent)){
  const a=nextPos.get(t.agent),smooth=pose(t.agent,a.x,a.y,a.angle,a.kind,a.color,performance.now());
  p.x=smooth.x;p.y=smooth.y;
 }
 center=followCenter(p,topDown?1:tilt,topDown?0:yaw);
 const label=t.next?'เริ่มใช้เที่ยวหน้า':t.state==='parked'?'จอดอยู่':t.state==='queued'?'รอออก':p.air?.air==='warp'?'ชาร์จวาร์ป':p.air?.air==='fly'?'กำลังบิน':'กำลังเดินทาง';
 if(watchState.dataset.source!==label){
  watchState.dataset.source=label;
  watchState.textContent=label;window.SMCityLanguage?.refresh(watchState);
 }
}
get('f1-stop').onclick=()=>followF1();
document.addEventListener('keydown',e=>{if(e.key==='Escape')followF1();});
const engine = createCoreBridge(new URL('./city-worker.js?v=r44.39-online-save', import.meta.url), {
  onTopologyReady(message) {
    if(moodVisible&&message.mood)mood.update(message.mood);
    refreshState(message.state);readParking(message.stats);
    if (staged) {

      if(staged.removed?.size){
        for(const id of staged.removed)parkingViews.delete(id);
        lotCars=lotCars.filter(c=>!staged.removed.has(c.facility));
      }
      const wasMove=!!staged.move;
      if(staged.lot)sound('commit',Math.min(1,CATALOG[staged.lot.key].plotWidth/12));
      else if(wasMove)sound('node');
      else if(staged.road)sound('commit',Math.min(1,staged.road.length/18));
      else if(staged.removed?.size)sound('doze');
      else if(staged.map!==map)sound('dozeSmall');
      map=staged.map;deferredRoads=null;

      clearLot();
      anchor=null;
      staged=null; hover=null; preview=null;
      if(message.plotsOnly){lotFootprints=roadFootprints(map);markDirty();}else rebuildRoads();
      if(wasMove){office.resetTool();notifySave('ย้ายอาคารแล้ว · ฟรี');return;}
      if (building) hint.textContent='ลากถนน หรือแตะจุดเริ่มและปลายถนน';
      if(lotMode)hint.textContent='สร้างอาคารแล้ว · เลือกตำแหน่งถัดไป';
      if (deleting) hint.textContent='รื้อถอนแล้ว · '+eraseHint;
      return;
    }
    ready = true; build.disabled=erase.disabled=lotButton.disabled=false;
  },
  onFrame(f,u,count,_signals,frame) {
    if(moodVisible&&frame.mood)mood.update(frame.mood);
    refreshState(frame.state);seconds = frame.lab.simSeconds;readParking(frame.lab);
    if(skipping)resetMotion();
    activeF1.clear();for(const [id,tech] of frame.f1||[])activeF1.set(id,tech);
    f1Fx.clear();for(const [id,speed,changing] of frame.f1Fx||[])f1Fx.set(id,{speed,changing});
    receivePoses(f,u,count,frame.roadIds,frame.lab);roadIds=frame.roadIds;
    readFollow(frame);
    if(frame.warpLandings&&!skipping){
      const at=performance.now();
      for(const p of frame.warpLandings)landingFx.push({...p,at});
      if(landingFx.length>48)landingFx.splice(0,landingFx.length-48);
    }
    pending = false;
    if(frame.payouts&&!skipping)effects.fly(frame.payouts,view(),moodVisible);
  },
  onError: fail,
  async onMessage(message) {
    if(message.type==='f1Target'){readFollow(message);return;}
    if(message.type==='playRestored'){followF1();landingFx=[];}
    if(message.type==='cloudReady'||message.type==='cloudError'){
      if(cloudRequest&&message.requestId===cloudRequest.requestId){
        clearTimeout(cloudRequest.timer);
        if(message.blob)cloudRequest.resolve(message.blob);else cloudRequest.reject(Error(message.message));
        cloudRequest=null;
      }
      return;
    }
    if(moodVisible&&message.mood)mood.update(message.mood);
    refreshState(message.state,message.receipt);
    if(message.type==='refused'){sound('deny');staged=null;hint.textContent=message.error;notifySave(message.error);}
    if(message.type==='notice'){sound('deny');effects.error();notifySave(message.message);}
    if(message.type==='daySkipped'||message.type==='daySkipRefused'){
      hideQuick();mood.clear();effects.clearMood();skipping=false;skipDayBtn.disabled=false;debt=0;lastTime=null;
      if(message.type==='daySkipped'){
        simulationSpeed=1;for(const b of queryAll('#speed-controls button')){const active=Number(b.dataset.speed)===1;b.setAttribute('aria-pressed',String(active));b.classList.toggle('active',active);}
        notifySave('เริ่มวันใหม่ 06:00 · งดรายได้เฉพาะเวลาที่ข้าม');
      }else notifySave(message.message);
    }
    if(message.type==='trafficHeat'&&heatVisible){heatEdges=new Map(message.edges.map(e=>[e.id,e.color]));}
    if(message.type==='lifeView')office.lifeUpdate(message);
    if(message.type==='building'&&pendingBuildingInspect!=null&&(message.info?.id===pendingBuildingInspect||message.info==null)){
      pendingBuildingInspect=null;if(message.info&&!office.open&&!cloud.open&&!effects.open&&!staged){inspectedPlant=message.info.id;office.inspect(message.info);}
    }
    if(message.type==='playRestored'){
      resetMotion();
      readParking(message.stats);
      ready=true;build.disabled=erase.disabled=lotButton.disabled=false;
      if(deferredRoads && !message.stats.accounting.activeTrips){
        staged={map};commitEdit([]);
      }
    }

    if(message.type==='labStatus')readParking(message.stats);
    if (message.type === 'labNotice' && message.message.startsWith('ERROR:')) fail(message.message);
  }
});

function advanceClock(now){
  if(ready)soundscape(now,roadIds?.length||0,scale,paused||skipping);
  if(effects.due&&!office.open&&!cloud.open&&!effects.open&&!staged&&!landMode&&!pointers.size&&!confirmation&&!lotLocked)effects.celebrate();
  if(skipping||paused||office.open||cloud.open||effects.open||staged){lastTime=null;return;}
  if (ready && !document.hidden) {
    if (lastTime !== null) debt = Math.min(simulationSpeed*7/30, debt + Math.min(.1,Math.max(0,(now-lastTime)/1000))*simulationSpeed);
    const steps = Math.min(10,Math.floor(debt * 30 + .01));
    if (!pending && steps > 0 && debt*30 >= simulationSpeed-.01) {
      pending = true;
      debt = Math.max(0,debt-steps/30);
      engine.requestStep(steps, 1 / 30);
    }
    lastTime = now;
  }
}

function render(now) {
  requestAnimationFrame(render);
  if(document.hidden){lastTime=null;debt=0;return;}
  if(!islandView||recovering||islandView.isLost()){lastTime=null;debt=0;return;}
  advanceClock(now);
  if(now-fpsAt>=1000){
    const fps=frameN*1000/(now-fpsAt);frameN=0;fpsAt=now;
    if(ready&&!staged&&!pointers.size){
      lowFps=fps<32?lowFps+1:0;highFps=fps>52?highFps+1:0;
      if(now-lastDprChange>5000&&lowFps>=4&&targetDpr>minDpr){targetDpr=Math.max(minDpr,targetDpr-.25);lastDprChange=now;lowFps=0;}
      else if(now-lastDprChange>6000&&highFps>=4&&targetDpr<maxDpr()){targetDpr=Math.min(maxDpr(),targetDpr+.25);lastDprChange=now;highFps=0;}
    }
  }
  // Preserve phase on high-refresh displays instead of dropping every other frame.
  const drawTime=nextDrawTime(lastDraw,now);if(drawTime===null)return;lastDraw=drawTime;frameN++;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if(w<2||h<2)return;
  const dpr = overlayDpr(w,h,targetDpr);
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const minute=Math.floor(seconds+(office.data?.start??360));
  const clockLabel=['จันทร์','อังคาร','พุธ','พฤหัส','ศุกร์','เสาร์','อาทิตย์'][Math.floor(minute/1440)%7]+' · วันที่ '+(Math.floor(minute/1440)+1)+' · '+formatClock(minute);
  if(cityClock.textContent!==formatClock(minute))cityClock.textContent=formatClock(minute);const dayLabel=clockLabel.split(' · ').slice(0,2).join(' · '),dayEl=get('day');if(window.SMCityLanguage?.setSourceText)window.SMCityLanguage.setSourceText(dayEl,dayLabel);else if(dayEl.textContent!==dayLabel)dayEl.textContent=dayLabel;
  if (!scale) scale=cityStartScale(w,h);
  moveByKeys(now,w,h);
  moveFollow();
  const v=view(),{tilt,yaw}=v;
  effects.paint(v,dpr,now);
  if(building&&anchor&&hover){
    const type=laneType(),pkey=roadPreviewKey(anchor,hover,type);
    if(preview?.key!==pkey)preview=makePreview(pkey,anchor,hover,type);
    if(roadDrag&&!confirmation){
      const message=preview.plan.error||preview.quoteError||'เชื่อมถนนได้ · ปล่อยนิ้วเพื่อยืนยัน';
      if(window.SMCityLanguage?.setSourceText)window.SMCityLanguage.setSourceText(hint,message);else if(hint.textContent!==message)hint.textContent=message;
    }
  }
  const planned=building&&anchor&&hover&&preview&&!preview.plan.error?preview:null;
  const lotPlan=lotMode&&lotPreview?.map?lotPreview:null;
  const renderMap=lotPlan?lotPlan.map:planned?planned.plan.map:rotationPreview();
  const needed=topDown?{x:0,y:0,w,h}:perspectiveSource(w,h,tilt);
  const cars=collectCars({...v,w:needed.w,h:needed.h,ox:v.ox-needed.x,oy:v.oy-needed.y},now);
  try{
    islandView.frame(renderMap,planned?planned.curves:curves,v,center,dpr,cars,
      building||deleting||lotMode,showGrid||(!map.freeRoads&&(building||deleting)),engine.getRenderViews().signals,sites,office.data?.signals, !landMode,minute,now,paused||office.open||cloud.open||effects.open||!!staged,reduceLights,office.data?.flags,previewDecor());
    ctx.resetTransform();ctx.clearRect(0,0,width,height);
    // Air and warp cars are already rendered by islandView; no oversized progress rings.
    if(moodVisible&&!landMode){
      const sprites=[];
      mood.draw(ctx,v,dpr,cars,seconds+(office.data?.start??360),map,{
        drawCar:(sprite,q,anchor,size)=>sprites.push({sprite,q,anchor,size})
      });
      islandView.drawMood(sprites,v);
    }
    islandView.present();
    if(islandView.isLost())return;
    graphicsStatus.hidden=true;
  }catch(error){if(!islandView?.isLost())graphicsFailed(error);return;}
  if(landingFx.length)landingFx=landingFx.filter(p=>now-p.at<640);
  if(!landMode)drawFleet(ctx,v,dpr,cars,watchPoint,landingFx,now);
  if(heatVisible)drawTrafficHeat(v,dpr);
  drawCivic(v,dpr);
  drawSignalOutline(v,dpr);
  if(lotMode&&lotPreview?.rect)drawLotGuide(v,dpr);
  if(building||deleting)drawGuide(v,dpr,cars);
  drawEditSelection(v,dpr);
  updateFloating(v);
  if(office.tutorialActive)office.drawTutorial(p=>project(p,v));
}

document.addEventListener('visibilitychange', () => { lastTime=null;debt=0;lastDraw=null;fpsAt=performance.now();frameN=0;resetMotion(); });
rebuildRoads();
if(savedCity?.version===2){
  engine.send({type:'restorePlay',save:savedCity});
  savedCity=null;
}else engine.send({type:'editBatch',initial:map,seconds,ops:[...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]});
engine.send({type:'moodVisibility',visible:moodVisible});
requestAnimationFrame(render);

function rebuildRoads() {
  const nodes=new Map(map.nodes.map(n=>[n.id,n]));
  curves.clear();
  for (const e of map.edges) {
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
    curves.set(e.id,edgeCurve(e,a,b));
  }
  lotFootprints=roadFootprints(map);
  heatGeometry=map.edges.map(e=>{
    if(map.freeRoads&&e.controlPoints){
      const c=curves.get(e.id),r=halfRoad(e.roadType)*.80,n=Math.max(8,Math.min(96,Math.ceil(c.length))),left=[],right=[];
      for(let i=0;i<=n;i++){const p=evalCurve(c,c.length*i/n,{});left.push({x:p.x-p.dy*r,y:p.y+p.dx*r});right.push({x:p.x+p.dy*r,y:p.y-p.dx*r});}
      return {id:e.id,points:left.concat(right.reverse())};
    }
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),len=Math.hypot(b.x-a.x,b.y-a.y)||1,r=halfRoad(e.roadType)*.80,dx=(b.x-a.x)/len*r,dy=(b.y-a.y)/len*r;return {id:e.id,points:[{x:a.x-dy,y:a.y+dx},{x:b.x-dy,y:b.y+dx},{x:b.x+dy,y:b.y-dx},{x:a.x+dy,y:a.y-dx}]};});
  preview=null;markDirty();const art=junctionArt(map,curves);sites=signalSites(map,curves,art);signalBounds=junctionBounds(art);
}
function project(p,v) {if(topDown)return {...projectGround(p.x,p.y,v.ox,v.oy,v.scale,v.tilt,v.yaw),depth:1};return perspectiveProject(p.x,p.y,roadLab?(p.elevation||0)/8:0,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);}
function laneType(){return map.freeRoads&&(labOneWay||labBend===2)?'oneway':readLane();}
function worldLine(a,b,v,color,width=1){
  const p=project(a,v),q=project(b,v);if(p.depth<=0||q.depth<=0)return;
  ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function worldPolygon(points,v,fill,stroke=null){
  const pp=points.map(p=>project(p,v));if(pp.some(p=>p.depth<=0||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return;
  ctx.beginPath();pp.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.3;ctx.stroke();}
}
let inspectedPlant=null,homeHeat=false;
window.addEventListener('home-mood-map',()=>{homeHeat=!homeHeat;});
canvas.addEventListener('pointerdown',()=>{homeHeat=false;inspectedPlant=null;});
function drawCivic(v,dpr){
 const data=office.data;if(!data||landMode||roadLab)return;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
 function buffer(l,r,color,line){
  const pts=[],corners=lotCorners(l);
  for(let i=0;i<4;i++){
   const [x,y]=corners[i];
   for(let j=0;j<=10;j++){
    const a=l.angle+Math.PI*(1+i/2+j/20);
    pts.push({x:x+r*Math.cos(a),y:y+r*Math.sin(a)});
   }
  }
  worldPolygon(pts,v,color,line);
 }
 const selected=lotMode?(lotPreview?.lot||lotPreview?.candidate):inspectedPlant&&!get('inspector').classList.contains('hidden')?map.lots.find(l=>l.id===inspectedPlant):null;
 const choice=CATALOG[lotMode?lotKey:selected?.key];
 if(choice||homeHeat)for(const l of map.lots){
  const t=CATALOG[l.key];
  if(homeHeat&&t.kind==='home'){
   const n=data.homes?.[l.id]??60;
   buffer(l,0,n<45?'#ff5549af':n<75?'#ffcb4bab':'#39ed94ad','#ffffff90');
  }
  if(lotMode&&((choice?.utility&&t.kind==='home')||(choice?.kind==='home'&&t.utility)))
   buffer(l,t.clearance||choice.clearance,'#ed363416','#ff7259b0');
 }
 if(selected&&choice?.utility){
  if(choice.radius){
   const ring=Array.from({length:80},(_,i)=>({x:selected.x+choice.radius*Math.cos(i*Math.PI/40),y:selected.y+choice.radius*Math.sin(i*Math.PI/40)}));
   worldPolygon(ring,v,'#17d5bb24','#61ffe1');
  }
  buffer(selected,choice.clearance,'#ed36342b','#ff795f');
  buffer(selected,0,'#63efb538','#a6ffda');
 }
 if(moodVisible&&!lotMode){
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 15px sans-serif';
  let left=100;
  for(const f of data.flags||[]){
   const p=project(f,v);if(!(p.depth>0)||p.x<0||p.y<0||p.x>v.w||p.y>v.h)continue;
   const icons=(f.power?'⚡':'')+(f.water?'💧':'')+(f.waste?'🗑️':'');
   const w=ctx.measureText(icons).width+10;
   ctx.fillStyle='#492729eb';ctx.beginPath();ctx.roundRect(p.x-w/2,p.y-39,w,24,10);ctx.fill();
   ctx.fillStyle='#fff';ctx.fillText(icons,p.x,p.y-27);
   if(!--left)break;
  }
 }
 ctx.restore();
}
function drawTrafficHeat(v,dpr){
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalAlpha=.58;
 for(const e of heatGeometry){const color=heatEdges.get(e.id);if(color)worldPolygon(e.points,v,color);}
 ctx.restore();
}
function ghost(a,b,type,v,color,real=false){
  const len=Math.hypot(b.x-a.x,b.y-a.y);if(len<.001)return;
  const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len,r=halfRoad(type)+.19;
  const corners=[{x:a.x-dy*r,y:a.y+dx*r},{x:b.x-dy*r,y:b.y+dx*r},
    {x:b.x+dy*r,y:b.y-dx*r},{x:a.x+dy*r,y:a.y-dx*r}].map(p=>project(p,v));
  if(corners.some(p=>p.depth<=0||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return;
  if(real){
    const normal=(p,o)=>({x:p.x-dy*o,y:p.y+dx*o});
    const poly=r=>[normal(a,r),normal(b,r),normal(b,-r),normal(a,-r)];
    const width=halfRoad(type),large=type==='large',lanes=large?4:type==='medium'?2:1;
    worldPolygon(poly(r),v,'#c9c8b5',color);
    worldPolygon(poly(width),v,large?'#555957':'#47565c');
    for(const sign of [-1,1]){
      worldLine(normal(a,.035*sign),normal(b,.035*sign),v,'#ead78c',1);
      worldLine(normal(a,(width-.02)*sign),normal(b,(width-.02)*sign),v,'#dce3d8',1);
      const stride=Math.max(1,len/180);
      for(let k=1;k<lanes;k++)for(let d=0;d<len;d+=stride){
        const start={x:a.x+dx*d,y:a.y+dy*d},end={x:a.x+dx*Math.min(len,d+.45),y:a.y+dy*Math.min(len,d+.45)};
        worldLine(normal(start,width*k/lanes*sign),normal(end,width*k/lanes*sign),v,'#f0ede4',1);
      }
    }
    return;
  }
  ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.closePath();ctx.fillStyle=color+'66';ctx.strokeStyle=color;ctx.fill();ctx.stroke();
  const p=project(a,v),q=project(b,v);
  ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([]);
}
function labGhost(a,b,type,v,color){
  if(labBend===2){for(const arc of labRoundaboutArcs(a,b))labGhostArc(arc.a,arc.b,arc.controlPoints,type,v,color);return;}
  labGhostArc(a,b,labBend?labCurveControls(a,b,labBend):null,type,v,color);
}
function labGhostArc(a,b,controlPoints,type,v,color){
  const c=edgeCurve({controlPoints},a,b);
  if(!Number.isFinite(c.length)||c.length<.001)return;
  const r=halfRoad(type)+.19,n=Math.max(8,Math.min(96,Math.ceil(c.length))),left=[],right=[];
  for(let i=0;i<=n;i++){const p=evalCurve(c,c.length*i/n,{}),elevation=(a.elevation||0)+((b.elevation||0)-(a.elevation||0))*i/n;left.push({x:p.x-p.dy*r,y:p.y+p.dx*r,elevation});right.push({x:p.x+p.dy*r,y:p.y-p.dx*r,elevation});}
  worldPolygon(left.concat(right.reverse()),v,color+'66',color);
}
function drawGuide(v,dpr,cars) {
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineWidth=2;
  if(roadLab&&(labStartLevel<0||labEndLevel<0)){
    const level=(deleting||!anchor?labStartLevel:labEndLevel)*5;
    if(level<0){
      const nodes=new Map(map.nodes.map(n=>[n.id,n]));
      for(const e of map.edges){
        const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
        if(!a||!b||Math.min(a.elevation||0,b.elevation||0)>level||Math.max(a.elevation||0,b.elevation||0)<level)continue;
        labGhostArc(a,b,e.controlPoints,e.roadType,v,'#389cdd');
      }
      // The surface pass hides underground cars. Show only the selected 5 m band.
      ctx.fillStyle='#d7faff';ctx.strokeStyle='#073953';ctx.lineWidth=1.25;
      for(const car of cars){
        if(!(car.roadHeight<0)||Math.round(-car.roadHeight*8/5)!==-level/5)continue;
        const p=project({x:car.x,y:car.y,elevation:car.roadHeight*8},v);
        if(p.depth<=0||!Number.isFinite(p.x+p.y))continue;
        ctx.beginPath();ctx.arc(p.x,p.y,Math.min(5,Math.max(2,v.scale*.14)),0,Math.PI*2);ctx.fill();ctx.stroke();
      }
    }
  }
  if(deleting){
    if(hover&&!staged){
      if(!confirmation&&(preview?.point!==hover||preview?.scale!==scale))
        preview={point:hover,scale,target:demolitionTarget(map,hover,Math.min(1,7/scale))};
      const {edge,range,error,lots}=confirmation?.plan.target||preview.target;
      if(map.freeRoads&&edge&&!range.bridge){labGhostArc(range.a,range.b,edge.controlPoints,edge.roadType,v,error?'#e5ad42':'#d84949');}
      else if(edge?.controlPoints&&!range.bridge){
        const c=edgeCurve(edge,range.a,range.b),r=halfRoad(edge.roadType)+.19,n=Math.max(8,Math.min(96,Math.ceil(c.length))),points=[];
        for(const side of [1,-1])for(let i=0;i<=n;i++){const p=evalCurve(c,c.length*(side===1?i:n-i)/n,{});points.push({x:p.x-p.dy*r*side,y:p.y+p.dx*r*side});}
        worldPolygon(points,v,error?'#e5ad4266':'#e64b4b66',error?'#e5ad42':'#d84949');
      }else if(edge)ghost(range.a,range.b,edge.roadType,v,error?'#e5ad42':'#d84949');
      for(const lot of lots||[]){
        const {x,y,width:w,height:h}=lotRect(lot);
        worldPolygon(map.freeRoads?lotCorners(lot).map(([x,y])=>({x,y})):[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],v,'#e64b4b66','#d84949');
      }
    }
    ctx.restore();return;
  }
  const guide=anchor&&hover&&preview?.plan.map||map;
  ctx.strokeStyle='#165746';ctx.fillStyle='#fff9df';
  for (const p of guide.nodes) {
    if(roadLab&&(p.elevation||0)!==(anchor?labEndLevel:labStartLevel)*5)continue;
    const q=project(p,v);if(q.depth<=0) continue;
    ctx.beginPath();ctx.arc(q.x,q.y,4,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  if (anchor) {
    const {x,y,depth}=project(preview?.plan?.start||anchor,v);
    if(depth<=0){ctx.restore();return;}
    if (hover) {
      const type=laneType(),key=roadPreviewKey(anchor,hover,type);
      if(preview?.key!==key) preview=makePreview(key,anchor,hover,type);
      const plan=preview.plan;
      if(plan.error){
         const start=hover.sourceJoin||anchor;
         if(map.freeRoads)labGhost(start,hover,type,v,'#d84949');else{ghost(start,hover,type,v,'#d84949',true);ghost(start,hover,type,v,'#d84949');}
         if(hover.sourceJoin){const e=map.edges.find(e=>e.id===hover.sourceJoin.edgeId);if(e)ghost(anchor,start,e.roadType,v,'#d84949',true);}
         if(hover.terminalJoin){const n=map.nodes.find(n=>n.id===hover.terminalJoin.nodeId),e=map.edges.find(e=>e.id===hover.terminalJoin.edgeId);if(n&&e)ghost(n,hover,e.roadType,v,'#d84949',true);}
       }
      else {
        // The actual planned topology is painted by the same renderer as the final map.
         if(roadLab&&((anchor.elevation||0)<0||(hover.elevation||0)<0))labGhost(anchor,hover,type,v,'#57b8e6');
         if(preview.quoteError){if(map.freeRoads)labGhost(anchor,hover,type,v,'#d84949');else ghost(hover.sourceJoin||anchor,hover,type,v,'#d84949');if(plan.extraRoad)ghost(plan.extraRoad.a,plan.extraRoad.b,plan.extraRoad.type,v,'#d84949');}
        for(const end of [plan.start||anchor,plan.end||hover]){
          const p=project(end,v);if(p.depth<=0)continue;
          ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fillStyle='#76d497';ctx.fill();
          ctx.strokeStyle='#205749';ctx.lineWidth=1.5;ctx.stroke();
        }
      }
    }
    if(hover&&preview?.plan&&!confirmation)drawJoinAngles(preview,anchor,hover,v);
    ctx.strokeStyle='#165746';ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
function drawJoinAngles(preview,a,b,v){
  const from=preview.plan.start||a,to=preview.plan.end||b;
  preview.angles??=previewAngles(map,from,to,labBend);
  const points=[project(from,v),project(to,v)];
  ctx.save();ctx.font='bold 14px system-ui';ctx.textBaseline='middle';ctx.textAlign='center';
  for(let i=0;i<2;i++){
    const angle=preview.angles[i],p=points[i],q=points[1-i];
    if(angle==null||p.depth<=0||p.x<0||p.y<0||p.x>v.w||p.y>v.h)continue;
    const x=Math.max(30,Math.min(v.w-30,p.x+(p.x<q.x?-46:46)));
    const y=Math.max(18,Math.min(v.h-18,p.y+(p.y<44?31:-26)));
    ctx.beginPath();ctx.roundRect(x-25,y-13,50,26,8);
    ctx.fillStyle='#102530ed';ctx.fill();ctx.lineWidth=1.5;
    ctx.strokeStyle=angle===90||angle===0?'#65efb0':'#ffda77';ctx.stroke();
    ctx.fillStyle='#fff';ctx.fillText(angle+'°',x,y);
  }
  ctx.restore();
}
function roadPreviewKey(a,b,type){return [a.x,a.y,b.x,b.y,type,labBend,a.elevation||0,b.elevation||0,b.terminalJoin?.edgeId,b.terminalJoin?.nodeId,b.sourceJoin?.edgeId,b.sourceJoin?.nodeId,b.sourceJoin?.x,b.sourceJoin?.y,b.hitNode].join('/');}
function roadAction(plan,a,b,type){return {a:plan.start||a,b:plan.end||b,type,length:plan.addedLength,bend:labBend,...(plan.extraRoad?{extra:plan.extraRoad}:{})};}
function makePreview(key,a,b,type){
  const elevated=roadLab&&((a.elevation||0)!==0||(b.elevation||0)!==0);
  const plan=map.freeRoads&&!roadLab&&labBend!==2?planStreet(map,a,b,type,labBend)
    :map.freeRoads?(labBend===2?(elevated?{error:'วงเวียนรองรับเฉพาะพื้นดิน'}:planLabRoundabout(map,a,b)):elevated?planLabElevatedRoad(map,a,b,type,(a.elevation||0)/5,(b.elevation||0)/5,8,labBend):labBend?planLabCurve(map,a,b,type,labBend):planLabRoad(map,a,b,type)):planSnappedRoad(map,a,b,type);
  if(plan.error)return {key,plan};
  const nodes=new Map(plan.map.nodes.map(n=>[n.id,n])),cs=new Map();
  for(const e of plan.map.edges){
    const u=nodes.get(e.startNodeId),v=nodes.get(e.endNodeId);
    cs.set(e.id,curves.get(e.id)||edgeCurve(e,u,v));
  }
  const q=office.data?quote({road:roadAction(plan,a,b,type)},office.data):{};
  return {key,plan,curves:cs,quoteError:q.error};
}
function requestDemolition(p){
  const plan=planDemolition(map,p,Math.min(1,7/scale));
  hover=p;
  if(plan.error){sound('deny');notifySave(plan.error);hint.textContent=plan.error;return;}
  const {edge,lots}=plan.target;
  const names=new Map();
  for(const lot of lots){
    const name=CATALOG[lot.key].name;
    names.set(name,(names.get(name)||0)+1);
  }
  const list=Array.from(names,([name,count])=>name+(count>1?' × '+count:'')).join(' · ');
  const road=edge?'ถนน '+({small:2,medium:4,large:8,oneway:2}[edge.roadType])+' เลน':'';
  confirmText.textContent=edge?road+(lots.length?' พร้อมอาคาร '+lots.length+' หลัง\n'+list:''):list;
  confirmation={plan};
  confirmPoint=p;confirmBox.classList.add('demolition');labeled(confirmYes,'trash','รื้อถอน');get('road-confirm-icon').textContent='×';get('road-confirm-caption').textContent='ยืนยันการรื้อถอน';
  office.confirm('รื้อถอน',confirmText.textContent,()=>confirmYes.click(),()=>cancelConfirmation());
  hint.textContent=lots.some(l=>CATALOG[l.key].kind==='home')?'ตรวจพื้นที่สีแดง · รถของบ้านที่รื้อจะหายไป':'ตรวจพื้นที่สีแดงก่อนรื้อถอน';
}
function cancelConfirmation(clear=true){
  confirmBox.classList.remove('demolition');labeled(confirmYes,'check','สร้าง');get('road-confirm-icon').textContent='🏗️';get('road-confirm-caption').textContent='CITY PLANNING';confirmPoint=null;resetFloat(confirmBox);
  confirmation=null;confirmBox.hidden=true;preview=null;
  if(clear)anchor=hover=null;
}
function requestConstruction(end){
  const type=laneType(),key=roadPreviewKey(anchor,end,type);
  if(preview?.key!==key)preview=makePreview(key,anchor,end,type);
  if(preview.plan.error){sound('deny');hover=end;notifySave(preview.plan.error);hint.textContent=preview.plan.error;return false;}
  const plan=preview.plan;
  const road=roadAction(plan,anchor,end,type);
  const q=quote({road},office.data);
  if(q.error){sound('deny');notifySave(q.error);hint.textContent=q.error;return false;}
  sound('snap');hover=end;confirmation={plan,end,type,road};
  confirmText.textContent='ถนน '+({small:2,medium:4,large:8,oneway:2}[type])+' เลน · '+(map.freeRoads?Number((plan.addedLength+(plan.extraRoad?.length||0)).toFixed(2)):(plan.addedLength+(plan.extraRoad?.length||0)))+' ช่อง · '+money(q.cost);
  confirmPoint=plan.end||end;office.confirm('สร้างถนน',confirmText.textContent,()=>confirmYes.click(),()=>cancelConfirmation());hint.textContent='ตรวจแนวถนน แล้วกดสร้างหรือยกเลิก';
  return true;
}
confirmYes.onclick=()=>{
  if(!confirmation||staged||skipping||!ready)return;
  const {plan,end,road}=confirmation;cancelConfirmation();staged={map:plan.map,end:plan.end||end,road,removed:plan.removed};
  commitEdit(plan.ops);
};
query('#road-confirm-no').onclick=()=>{
  cancelConfirmation();hint.textContent=deleting?eraseHint:'ลากถนน หรือแตะจุดเริ่มและปลายถนน';
};
query('#lanes').addEventListener('change',()=>{
  if(confirmation)cancelConfirmation();
  preview=null;
});
function setMode(mode) {
  if(mode)followF1();
  if(mode&&(!ready||staged||skipping))return;
  clearSignalHover();clearDecor();office.mapMode(mode);
  movingLot=null;lotKey=null;pendingBuildingInspect=null;get('cancelMoveBuilding').hidden=true;labeled(get('lot-confirm-yes'),'check','สร้าง');
  hideQuick();cancelConfirmation();roadDrag=null;clearLot();
  landMode=mode==='land';effects.mode(landMode);
  if(landMode){
   islandOverview=false;
   scale=cityZoom(Math.min(scale,Math.min(canvas.clientWidth,canvas.clientHeight)/106),canvas.clientWidth,canvas.clientHeight);
  }
  lotMode=mode==='lot';catalog.hidden=!lotMode;lotButton.setAttribute('aria-pressed',String(lotMode));
  roadErrorUntil=0;
  building=mode==='build';deleting=mode==='erase';anchor=hover=preview=null;
  if(labTools){labTools.hidden=!(building||roadLab&&deleting);labTools.style.display=building||roadLab&&deleting?'flex':'none';for(const b of labTools.querySelectorAll('button'))b.disabled=!building;
    if(roadLab)labTools.querySelector('#lab-level-end').disabled=deleting;
    if(deleting)labTools.scrollLeft=labTools.scrollWidth;else labTools.scrollLeft=0;}
  build.setAttribute('aria-pressed',String(building));erase.setAttribute('aria-pressed',String(deleting));
  get('erase-shortcut').setAttribute('aria-pressed',String(deleting));
  get('dock-idle').hidden=building||lotMode;
  canvas.classList.toggle('building',building);canvas.classList.toggle('deleting',deleting);
  query('#lanes').hidden=!building;
  canvas.classList.toggle('lot-mode',lotMode);
  if(lotMode)refreshCatalog();
  hint.hidden=!(building||deleting||lotMode);
  if(landMode)return;
  hint.textContent=lotMode?'เลือกหมวดและอาคารจากแคตตาล็อก':deleting?eraseHint:'ลากสร้างถนน หรือแตะต้นทางและปลายทาง · ใช้สองนิ้วหมุน/ซูม';
}
build.onclick=()=>setMode(building?'':'build');
erase.onclick=()=>setMode(deleting?'':'erase');
const eraseShortcut=get('erase-shortcut');
eraseShortcut.onclick=()=>erase.click();
new MutationObserver(()=>{eraseShortcut.disabled=erase.disabled;}).observe(erase,{attributes:true,attributeFilter:['disabled']});
const bottomDeck=get('hudDeck');
let deckHeight=0;
const measureDeck=()=>{deckHeight=Math.ceil(bottomDeck.getBoundingClientRect().height);document.documentElement.style.setProperty('--deck-clearance',deckHeight+'px');};
if(typeof ResizeObserver==='function')new ResizeObserver(measureDeck).observe(bottomDeck);
else window.addEventListener('resize',measureDeck);
measureDeck();
lotButton.onclick=()=>setMode(lotMode?'':'lot');
let refreshCatalog=initCatalog();
document.addEventListener('keydown',e=>{if(e.defaultPrevented||office.open||effects.open||cloud.open)return;if(decorTool&&(e.code==='KeyR'||e.key==='r'||e.key==='R')){decorRotate();return;}if(decorTool&&e.key==='Escape'){office.deselect();return;}if(e.key==='Escape'&&landMode){setMode('');return;}if(e.key==='Escape'&&lotMode){if(lotLocked)clearLot();else setMode('');return;}if(e.key==='Escape'&&(building||deleting)){if(confirmation||anchor){cancelConfirmation();roadDrag=null;hint.textContent=deleting?eraseHint:'ลากถนน หรือแตะจุดเริ่มและปลายถนน';}else setMode('');}});
function world(x,y,elevation=0) {
  const v=view();if(topDown){const c=Math.cos(v.yaw),s=Math.sin(v.yaw),u=(x-v.ox)/v.scale,z=(y-v.oy)/(v.scale*v.tilt);return {x:c*u+s*z,y:-s*u+c*z};}return perspectiveUnprojectHeight(x,y,elevation/8,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);
}
function zoomAt(f,x,y) {
  const fixed=world(x,y);
  islandOverview=false;
  scale=cityZoom(scale*f,canvas.clientWidth,canvas.clientHeight);
  const after=world(x,y);
  center.x+=fixed.x-after.x;center.y+=fixed.y-after.y;
}
function fitIsland(){
  followF1();
  islandOverview=true;
  const outline=[...coast,[195,-42]];
  const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  center={x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2};
  scale=Math.min(canvas.clientWidth,canvas.clientHeight)/100;
  for(let i=0;i<60;i++,scale*=.9){
    const v=view();
    if(outline.every(([x,y])=>{
      const p=project({x,y},v);
      return p.depth>0 && p.x>=14 && p.x<=v.w-14 && p.y>=12 && p.y<=v.h-Math.min(v.h*.4,bottomDeck.getBoundingClientRect().height+16);
    }))break;
  }
}
import {bindCamera} from './key-camera.js?v=r44.22';
const readCamera=bindCamera(code=>!ready||staged||skipping||confirmation||pointers.size||office.open||effects.open||cloud.open||
 (decorTool&&code==='KeyR')||document.querySelector('dialog[open]'));
function moveByKeys(now,w,h){
 const delta=readCamera(now,topDown?0:yaw,scale,h);if(!delta)return;
 clearSignalHover();followF1();
 if(!topDown){
  yaw=(yaw+delta.turn)%(2*Math.PI);
  tilt=clampElevation(Math.asin(tilt)+delta.tilt);
 }
 if(delta.zoom){islandOverview=false;scale=cityZoom(scale*Math.exp(delta.zoom),w,h);}
 center.x+=delta.x;center.y+=delta.y;
}
// Keep reset/fit available on desktop without restoring the removed screen controls.
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||pointers.size||staged||office.open||effects.open||cloud.open||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;
  if(e.key==='Home'&&!topDown){e.preventDefault();yaw=CITY_YAW;tilt=CITY_TILT;}
  if(e.key==='End'){e.preventDefault();fitIsland();}
});
canvas.addEventListener('wheel',e=>{
  clearSignalHover();e.preventDefault();zoomAt(Math.exp(-Math.sign(e.deltaY)*.16),e.clientX,e.clientY);
},{passive:false});

function pickStreet(raw,x,y){
  // Match the yellow tutorial circles in screen space at any zoom level.
  const points=office.lessonRoadPoints;
  if(points&&labBend===0&&!labOneWay&&laneType()==='medium'){
    const v=view();
    let best=null,limit=18;
    for(const p of points){
      const q=project(p,v),d=Math.hypot(x-q.x,y-q.y);
      if(q.depth>0&&d<=limit){best=p;limit=d;}
    }
    if(best)return best;
  }
  return snapStreet(map,raw,Math.min(.85,Math.max(.35,10/scale)));
}
function target(x,y) {
  const p=world(x,y,roadLab?(anchor?labEndLevel:labStartLevel)*5:0),radius=Math.min(4,12/scale);
  if(map.freeRoads&&!roadLab&&labBend!==2)return pickStreet(p,x,y);
  return map.freeRoads?(labBend===2?{x:Math.round(p.x*64)/64,y:Math.round(p.y*64)/64,elevation:(anchor?labEndLevel:labStartLevel)*5}:snapLabRoad(map,p,(anchor?labEndLevel:labStartLevel)*5)):anchor?snapRoadTarget(map,anchor,p,radius):snap(map,p,radius);
}
function clearSignalHover(){
 if(hoveredSignal!==null){hoveredSignal=null;canvas.style.removeProperty('cursor');}
}
function signalAt(x,y,point=null,hit=null){
 const j=pickSignal(office.data?.signals,project,view(),x,y,24,signalBounds);
 if(!j)return null;
 point=point||world(x,y);
 if(effects.locked(point))return null;
 hit=hit||demolitionTarget(map,point,0);
 return !hit.lots?.length||hit.edge?j:null;
}
function updateSignalHover(x,y){
 if(!ready||staged||skipping||office.open||landMode||decorTool||building||deleting||lotMode){clearSignalHover();return;}
 const j=signalAt(x,y);
 if(!j){clearSignalHover();return;}
 if(hoveredSignal!==j.id){hoveredSignal=j.id;canvas.style.cursor='pointer';}
}
function drawSignalOutline(v,dpr){
 if(!ready||staged||skipping||office.open||landMode||decorTool||building||deleting||lotMode)return;
 const selected=office.selectedSignal,id=hoveredSignal??selected;
 if(id==null)return;
 const j=office.data?.signals?.find(s=>s.id===id);if(!j)return;
 const box=signalOutline(j,project,v,36,signalBounds);if(!box)return;
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.beginPath();if(box.points){box.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}else ctx.rect(box.x,box.y,box.size,box.size);
 ctx.strokeStyle='#172b37b3';ctx.lineWidth=4;ctx.stroke();
 ctx.strokeStyle=selected===id?'#ffd16d':'#e1faff';ctx.lineWidth=2;ctx.stroke();
 ctx.restore();
}
function editTarget(point){
 const hit=demolitionTarget(map,point,0),i=decorPick(point,false);
 // Keep road and lot taps precise when a large touch radius includes a nearby prop.
 const decor=i>=0&&(!(hit.edge||hit.lots?.length)||Math.hypot(map.decorations[i].x-point.x,map.decorations[i].y-point.y)<.65);
 return {hit,i,decor};
}
function place(x,y) {
  if(!ready||staged||skipping||office.open||document.documentElement.dataset.hud==='view')return;
  if(landMode){sound('node');effects.choose(world(x,y));return;}
  if(!roadLab&&(movePick||deleting||(!decorTool&&!building&&!lotMode))){
   const p=world(x,y),{hit,i,decor:pickDecor}=editTarget(p);
   if(pickDecor){
    if(deleting)return removeDecor(i);
    selectDecor(i,movePick);return;
   }
   if(movePick){
    if(hit.lots?.length&&!hit.edge)return officeMove(hit.lots[0]);
    notifySave(hit.edge?textFor('ถนนย้ายไม่ได้ · ใช้รื้อแล้ววาดใหม่','Roads must be removed and redrawn'):textFor('แตะฐานอาคารหรือของตกแต่ง','Tap the building base or decoration'));
    return;
   }
  }
  if(decorTool){sound('snap');decorTap(world(x,y));return;}
  if(!building&&!deleting&&!lotMode){

   const point=world(x,y);
   if(effects.locked(point)){hideQuick();effects.choose(point);return;}
   const hit=demolitionTarget(map,point,0);
   // A click on the projected junction opens the native SM1 signal inspector.
   // No requirement to hit a road segment first; keep actual building footprints selectable.
   if(!hit.lots?.length||hit.edge){
    const chosen=signalAt(x,y,point,hit);
    if(chosen){sound('signalChange');hideQuick();office.show('signals',chosen.id);return;}
   }
   if(hit.lots?.length||hit.edge)sound('node');
   showQuick(hit,point);
   return;
  }
  if ((!building&&!deleting) || !ready || staged || confirmation) return;
  if(deleting){requestDemolition({...world(x,y,roadLab?labStartLevel*5:0),...(roadLab?{elevation:labStartLevel*5}:{})});return;}
  const p=target(x,y);
  if (!onIsland(p)) {hint.textContent="เลือกจุดบนเกาะภูเก็ต";return;}
  if (!anchor) {anchor=p;hint.textContent='แตะปลายถนน';return;}
  requestConstruction(p);
}
const pointers=new Map();
let dragged=false,multiGesture=false,pinch=null,mouseChord=false;
const clampElevation=e=>Math.sin(Math.max(Math.asin(MIN_CITY_TILT),Math.min(Math.asin(MAX_CITY_TILT),e)));
function gesture(){
  const [a,b]=pointers.values();
  if(!b)return {...a,span:0};
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(b.x-a.x,b.y-a.y)};
}
function cancelCameraConstruction(){
  roadDrag=null;lotDrag=null;decorDrag=null;decorDestination=null;
  if(lotMode&&!lotLocked)lotPreview=null;
  if(!confirmation)anchor=hover=preview=null;
}
function beginTouchOrbit(){
  const entries=[...pointers.entries()].slice(0,2),a=entries[0][1],b=entries[1][1];
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  pinch={ids:entries.map(e=>e[0]),a:{...a},b:{...b},distance:Math.max(12,Math.hypot(b.x-a.x,b.y-a.y)),
    rotation:Math.atan2(b.y-a.y,b.x-a.x),x,y,z:scale,angle:yaw,elevation:Math.asin(tilt),fixed:world(x,y),mode:null};
}
function moveTouchOrbit(){
  if(!pinch)return;
  const a=pointers.get(pinch.ids[0]),b=pointers.get(pinch.ids[1]);if(!a||!b)return;
  const dxA=a.x-pinch.a.x,dyA=a.y-pinch.a.y,dxB=b.x-pinch.b.x,dyB=b.y-pinch.b.y;
  const movedA=Math.hypot(dxA,dyA),movedB=Math.hypot(dxB,dyB);
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  const distance=Math.max(12,Math.hypot(b.x-a.x,b.y-a.y)),difference=Math.abs(distance-pinch.distance);
  const delta=Math.atan2(b.y-a.y,b.x-a.x)-pinch.rotation;
  const twist=Math.atan2(Math.sin(delta),Math.cos(delta)),centroidMove=Math.hypot(x-pinch.x,y-pinch.y);
  // Original SM CITY gesture lock: asynchronous finger reports must not
  // convert the beginning of a two-finger drag into a zoom or vice versa.
  if(!pinch.mode){
    const bothMoved=movedA>3&&movedB>3;
    const similarity=bothMoved?(dxA*dxB+dyA*dyB)/(movedA*movedB):0;
    const dragging=bothMoved&&similarity>.72&&centroidMove>6&&difference<Math.max(18,centroidMove*.55);
    const spreading=bothMoved&&difference>Math.max(8,pinch.distance*.045)&&(similarity<.35||difference>centroidMove*1.15);
    const anchoredSpread=!bothMoved&&difference>Math.max(60,pinch.distance*.35)&&Math.abs(twist)<.10;
    const twisting=bothMoved&&Math.abs(twist)>.08&&difference<Math.max(20,pinch.distance*.15);
    if(dragging)pinch.mode=topDown?'pan':'drag';
    else if(spreading||anchoredSpread)pinch.mode='zoom';
    else if(twisting&&!topDown)pinch.mode='twist';
    else return;
  }
  if(pinch.mode==='zoom'){
    // Absolute starting scale; no rotation or pitch changes during a pinch.
    islandOverview=false;
    scale=cityZoom(pinch.z*distance/pinch.distance,canvas.clientWidth,canvas.clientHeight);
    const p=world(pinch.x,pinch.y);
    center.x+=pinch.fixed.x-p.x;center.y+=pinch.fixed.y-p.y;
  }else if(pinch.mode==='pan'){
    const p=world(x,y);center.x+=pinch.fixed.x-p.x;center.y+=pinch.fixed.y-p.y;
  }else if(pinch.mode==='twist'){
    yaw=(pinch.angle+twist)%(2*Math.PI);
  }else{
    yaw=(pinch.angle-(x-pinch.x)*.0085)%(2*Math.PI);
    tilt=clampElevation(pinch.elevation+(y-pinch.y)*.004);
  }
}
canvas.onpointerdown=e=>{
  if(decorTool)decorCursor=world(e.clientX,e.clientY);
  followF1();
  if((skipping&&e.button!==2)||(e.button!==0&&e.button!==2&&e.button!==1)||pointers.size>=2)return;
  clearSignalHover();
  if(!pointers.size){dragged=false;multiGesture=false;pinch=null;mouseChord=false;}
  else{dragged=true;multiGesture=true;cancelCameraConstruction();}
  pointers.set(e.pointerId,{rotate:false,idleRight:e.button===2,pan:e.button===1||e.shiftKey,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,ground:world(e.clientX,e.clientY)});
  canvas.setPointerCapture(e.pointerId);
  if(pointers.size===2){beginTouchOrbit();return;}
  if(e.pointerType!=='touch'&&(e.buttons&3)===3){mouseChord=true;dragged=true;cancelCameraConstruction();return;}
  if(e.button===0&&!e.shiftKey&&decorMoving&&!staged)decorDrag={id:e.pointerId,move:true};
  if(e.button===0&&!e.shiftKey&&['treeRow','treeBrush'].includes(decorTool)&&!staged){sound('penDown');decorDrag={id:e.pointerId,start:world(e.clientX,e.clientY)};}
  if(e.button===0&&!e.shiftKey&&lotMode&&lotKey&&!staged){sound('equip');lotDrag=e.pointerId;lotLocked=false;lotConfirm.hidden=true;previewLot(e.clientX,e.clientY);}
  if(e.button===0&&!e.shiftKey&&building&&ready&&!staged&&!confirmation){
    const raw=world(e.clientX,e.clientY,labStartLevel*5);
    const start=labBend===2?{x:Math.round(raw.x*64)/64,y:Math.round(raw.y*64)/64,elevation:labStartLevel*5}:roadLab?snapLabRoad(map,raw,labStartLevel*5):pickStreet(raw,e.clientX,e.clientY),origin=anchor||start;
    if(!onIsland(origin)){notifySave('เลือกจุดเริ่มถนนบนเกาะ');return;}
    roadErrorUntil=0;
    sound('penDown');roadDrag={id:e.pointerId,start,previous:anchor};anchor=origin;hover=roadDrag.previous?target(e.clientX,e.clientY):null;preview=null;
  }
};
canvas.onpointermove=e=>{
  if(decorTool)decorCursor=world(e.clientX,e.clientY);
  const p=pointers.get(e.pointerId);
  if(!p){
    if(e.pointerType!=='touch')updateSignalHover(e.clientX,e.clientY);
    if(!confirmation&&!staged){
      if(lotMode&&lotKey&&!lotLocked)previewLot(e.clientX,e.clientY);
      if(deleting)hover={...world(e.clientX,e.clientY,roadLab?labStartLevel*5:0),...(roadLab?{elevation:labStartLevel*5}:{})};
      else if(building&&anchor)hover=target(e.clientX,e.clientY);
    }
    return;
  }
  // Mouse chord may begin after the left pointerdown; intercept before building drag.
  const chord=e.pointerType!=='touch'&&(e.buttons&3)===3;
  if(chord&&!mouseChord){mouseChord=true;dragged=true;cancelCameraConstruction();p.x=e.clientX;p.y=e.clientY;return;}
  if(mouseChord){
    const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
    if(chord&&!topDown){yaw=(yaw-dx*.0085)%(2*Math.PI);tilt=clampElevation(Math.asin(tilt)+dy*.004);}
    return;
  }
  if(p.idleRight)return;
  if(multiGesture){
    p.x=e.clientX;p.y=e.clientY;dragged=true;
    if(pointers.size===2)moveTouchOrbit();
    return; // no construction or accidental pan after lifting just one finger
  }
  const before=gesture();
  if(!dragged&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<5)return;
  if(!dragged&&movePick&&!p.pan&&!p.idleRight&&!staged&&!skipping){
   const {hit,i,decor}=editTarget(p.ground);
   if(decor){selectDecor(i,true);decorDrag={id:e.pointerId,move:true};}
   else if(!hit.edge&&hit.lots?.length){officeMove(hit.lots[0]);if(movingLot)lotDrag=e.pointerId;}
  }
  dragged=true;p.x=e.clientX;p.y=e.clientY;
  if(decorDrag?.id===e.pointerId){if(decorDrag.move)decorDestination=decorPosition(world(e.clientX,e.clientY));return;}
  if(lotDrag===e.pointerId){previewLot(e.clientX,e.clientY);return;}
  if(roadDrag?.id===e.pointerId){
     if(roadDrag.previous&&onIsland(roadDrag.start)){anchor=roadDrag.start;roadDrag.previous=null;preview=null;}
     hover=target(e.clientX,e.clientY);return;
   }
  if(!confirmation)hover=null;
  const after=gesture(),dx=after.x-before.x,dy=after.y-before.y;
  if(p.rotate&&!topDown){
    yaw=(yaw-dx*.0085)%(2*Math.PI);
    tilt=clampElevation(Math.asin(tilt)+dy*.004);
  }else{
    panAnchor(center,p.ground,world(after.x,after.y));
  }
};
canvas.onpointerup=e=>{
  if(e.pointerType==='touch')decorCursor=null;
  const p=pointers.get(e.pointerId);if(!p)return;
  pointers.delete(e.pointerId);
  if(multiGesture||mouseChord){if(!pointers.size){multiGesture=false;pinch=null;mouseChord=false;}roadDrag=null;lotDrag=null;return;}
  if(p.idleRight){office.deselect();return;}
  if(decorDrag?.id===e.pointerId){const d=decorDrag;decorDrag=null;if(d.move)return dropDecor(world(e.clientX,e.clientY));plantDecor(strokePoints(d.start,world(e.clientX,e.clientY),decorTool==='treeBrush'));return;}
  if(lotDrag===e.pointerId){lotDrag=null;previewLot(e.clientX,e.clientY);if(lotPreview?.error)sound('deny');if(lotPreview?.lot){sound('snap');lotLocked=true;lotConfirmPoint={x:lotPreview.lot.x,y:lotPreview.lot.y};office.confirm(movingLot?'ย้ายอาคาร':'สร้างอาคาร',get('lot-confirm-text').textContent,()=>get('lot-confirm-yes').click(),()=>clearLot());resetFloat(lotConfirm);positionFloat(lotConfirm,lotConfirmPoint,view());}return;}
  if(roadDrag?.id===e.pointerId){
    const d=roadDrag;roadDrag=null;
    const moved=dragged||Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>=5;
    if(moved&&d.previous&&onIsland(d.start)){anchor=d.start;d.previous=null;preview=null;}
     if(moved||d.previous){
      if(!requestConstruction(target(e.clientX,e.clientY))&&!d.previous&&!preview?.plan.folded){
        lastRoadError=preview?.plan.error||preview?.quoteError||hint.textContent;
        roadErrorUntil=performance.now()+3500;
        anchor=hover=preview=null;
      }
    }else{hover=null;hint.textContent='แตะปลายถนน หรือลากจากจุดนี้';}
    return;
  }
  if(!dragged&&e.button===0&&!p.pan&&!p.rotate)place(e.clientX,e.clientY);
};
canvas.onpointerleave=()=>{decorCursor=null;clearSignalHover();};
canvas.onpointercancel=e=>{
  if(e.pointerType==='touch')decorCursor=null;
  clearSignalHover();pointers.delete(e.pointerId);dragged=true;roadDrag=null;lotDrag=null;decorDrag=null;decorDestination=null;if(lotMode&&!lotLocked)lotPreview=null;
  if(!confirmation){anchor=hover=preview=null;}
  if(!pointers.size){multiGesture=false;pinch=null;mouseChord=false;}
};
canvas.onlostpointercapture=e=>{
  if(pointers.has(e.pointerId))canvas.onpointercancel(e);
};

canvas.addEventListener('mousedown',e=>{if((e.buttons&3)===3&&!mouseChord){mouseChord=true;dragged=true;cancelCameraConstruction();for(const p of pointers.values()){p.x=e.clientX;p.y=e.clientY;}}});
canvas.oncontextmenu=e=>e.preventDefault();
// A modal dialog lives above the canvas; right click cancels pending construction there too.
document.addEventListener('contextmenu',e=>{
 if(e.target===canvas||e.target.closest?.('input,textarea,[contenteditable=true]'))return;
 if(e.target.closest?.('#memberGate'))return; // keep account form isolated
 e.preventDefault();office.deselect();
});

// Camera mode changes presentation only. Keep existing save schema and 3D angles.
query('#view-2d').onclick=e=>{
  if(pointers.size)return;
  topDown=!topDown;
  e.currentTarget.setAttribute('aria-pressed',String(topDown));
  e.currentTarget.textContent=topDown?'3D':'2D';
  e.currentTarget.title=topDown?'กลับมุมมอง 3D':'มุมมอง 2D จากด้านบน';
  e.currentTarget.setAttribute('aria-label',e.currentTarget.title);
  markDirty();
};

// One world grid; construction always shows it, even when the optional overlay is off.
query('#grid-toggle').onclick=e=>{
  showGrid=!showGrid;e.currentTarget.setAttribute('aria-pressed',String(showGrid));
};

function clearLot(){lotPreview=null;lotLocked=false;lotDrag=null;lotConfirmPoint=null;lotConfirm.hidden=true;resetFloat(lotConfirm);}
function initCatalog(){return ()=>office.refreshTools();}
function previewLot(x,y){
  if(!lotKey||!lotMode||!ready||staged||skipping||retiredKind(CATALOG[lotKey]?.kind))return;
  const p=world(x,y);if(!Number.isFinite(p.x)||!Number.isFinite(p.y)){clearLot();return;}
  const key=[lotKey,movingLot?.id??0,Math.round(p.x*16),Math.round(p.y*16)].join('/');
  if(lotPreview?.key===key)return;
  lotPreview={...planBuilding(map,lotKey,p,lotFootprints,movingLot),key};
  const q=lotPreview.lot&&quote(movingLot?{move:lotPreview.lot}:{lot:lotPreview.lot},office.data);
  if(q?.error){lotPreview.error=q.error;lotPreview.lot=null;lotPreview.map=null;}
  hint.textContent=lotPreview.error||CATALOG[lotKey].name+(CATALOG[lotKey].utility?' · แดง ห้ามสร้างบ้าน'+(CATALOG[lotKey].radius?' · เขียว เขตจ่ายน้ำ':''):' · วางได้');
  const marker=get('lot-confirm-icon');marker.replaceChildren(icon(CATALOG[lotKey].kind));
  query('#lot-confirm-text').textContent=(movingLot?'ย้าย ':'')+CATALOG[lotKey].name+' · '+(movingLot?'ฟรี':money(q?.cost||0));
}
function drawLotGuide(v,dpr){
  const {x,y,width,height}=lotPreview.rect,ok=!lotPreview.error;
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
  worldPolygon(map.freeRoads&&lotPreview.lot?lotCorners(lotPreview.lot).map(([x,y])=>({x,y})):[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}],v,ok?'#65d89b25':'#e64b4b66',ok?'#76d497':'#e64b4b');
  // While placing buildings, preview the actual road-local one-unit cells.
  // The road centerline retains its integer grid; only the lot row shifts.
  if(!map.freeRoads&&v.scale>=8){
   ctx.beginPath();
   const line=(a,b)=>{const p=project(a,v),q=project(b,v);if(p.depth>0&&q.depth>0){ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);}};
   for(let i=1;i<width;i++)line({x:x+i,y},{x:x+i,y:y+height});
   for(let i=1;i<height;i++)line({x,y:y+i},{x:x+width,y:y+i});
   ctx.strokeStyle=ok?'#e8f8d78c':'#f3adad99';ctx.lineWidth=.65;ctx.stroke();
  }
  ctx.restore();
}
query('#lot-confirm-yes').onclick=()=>{
  if(!lotLocked||!lotPreview?.lot||staged||skipping||!ready)return;
  const {lot,map:next,op}=lotPreview;clearLot();if(movingLot){staged={map:next,move:lot};commitEdit([{op:'removePortal',portalId:lot.id},op]);}else{staged={map:next,lot};commitEdit([op]);}
};
query('#lot-confirm-no').onclick=()=>{clearLot();hint.textContent='เลือกพื้นที่ริมถนนอีกครั้ง';};
function collectCars(v,now){
  const cars=[];
  const cs=Math.cos(v.yaw),sn=Math.sin(v.yaw);
  const inView=(x,y,m=2)=>{const u=v.ox+(cs*x-sn*y)*v.scale,z=v.oy+(sn*x+cs*y)*v.scale*v.tilt;return u>=-m*v.scale&&u<=v.w+m*v.scale&&z>=-m*v.scale&&z<=v.h+m*v.scale;};
  const draw=(x,y,a,color,id=0,kind=0,air=null,roadHeight=0)=>{
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(a))return;
    const p=pose(id,x,y,a,kind,color,now,drawnPose,roadHeight);
    if(air||inView(p.x,p.y))cars.push({x:p.x,y:p.y,angle:p.angle,color:vehicleDisplayColor(F1_COLORS[activeF1.get(id)]||color),f1:activeF1.has(id),fx:f1Fx.get(id),air,id,roadHeight:p.roadHeight});
  };
  for(const l of map.lots){
    const p=parkingViews.get(l.id);if(!p||!inView(l.x,l.y,Math.hypot(CATALOG[l.key].plotWidth,CATALOG[l.key].plotHeight)/2+2))continue;
    let bays=parkedGeometry.get(l);if(!bays){bays=lotSlots(l).map(b=>({...point(l,b.u,b.v),angle:l.angle+Math.sign(b.v-b.aisle)*Math.PI/2}));parkedGeometry.set(l,bays);}
    for(let i=0;i<bays.length;i++)if(p.states[i]===2&&!(p.movingBays||[p.movingBay]).includes(i)){const b=bays[i];draw(b.x,b.y,b.angle,p.colors[i]);}
  }
  for(const l of lotCars)draw(l.x,l.y,l.angle,l.colorRGBA,l.agent,vehicleMotionKind(l),l.air?l:null);
  const {f32,u32,count}=engine.getRenderViews();
  for(let i=0;f32&&i<count;i++){const k=i*6;draw(f32[k],f32[k+1],f32[k+2],u32[k+5],roadIds?.[i],0,null,roadLab?f32[k+3]:0);}
  for(const f of office.data?.flags||[])if(f.waste&&inView(f.x,f.y)){
   const u=.45-f.w/2,v=f.h/2-.45,c=Math.cos(f.angle),s=Math.sin(f.angle);
   cars.push({x:f.x+u*c-v*s,y:f.y+u*s+v*c,angle:f.angle,waste:true,color:0x444444ff});
  }
  return cars;
}


// UI boundary. Only worker owns traffic, parking, topology and simulation.
office.connect({
 followF1,
 decorSnap(s){decorSnap=!!s;},
 decorTool(t,k,s){if(!ready||staged||skipping||!hasDecoration(k))return false;setMode('');decorTool=t;decorKind=k;decorCursor=world(innerWidth/2,innerHeight/2);decorSnap=!!s;hint.hidden=false;hint.textContent=t==='landscapeSelect'?'แตะของตกแต่งเพื่อเลือก · หมุน ย้าย หรือลบ':t==='eraseTree'?'แตะต้นไม้หรือของตกแต่งเพื่อลบ':t.startsWith('tree:')?'แตะเพื่อวาง · R หมุน 90°':'ลากเพื่อปลูกต้นไม้';return true;},
 trafficHeat(visible){heatVisible=!!visible;heatEdges.clear();engine.send({type:"trafficHeat",visible:heatVisible});return true;},
 select(t){if(t!=='hand'&&(!ready||staged||skipping))return false;if(['small','medium','large'].includes(t)){selectLane(t);setMode('build');return true;}if(CATALOG[t]&&!retiredKind(CATALOG[t].kind)){setMode('lot');lotKey=t;hint.textContent=CATALOG[t].name+' · แตะพื้นที่ริมถนน';return true;}if(t==='move'){setMode('');movePick=true;return true;}if(t==='erase'||t==='eraseRoad'){setMode('erase');return true;}if(t==='hand'){setMode('');return true;}return false;},
 moveBuilding(id){const l=map.lots.find(b=>b.id===id);if(!l||retiredKind(CATALOG[l.key]?.kind)||!ready||staged||skipping)return;showQuick({lots:[l]}, {x:l.x,y:l.y});quickMove.click();get('inspector').classList.add('hidden');},
 demolishBuilding(id){const l=map.lots.find(b=>b.id===id);if(!l||!ready||staged||skipping)return;get('inspector').classList.add('hidden');setMode('erase');requestDemolition({x:l.x,y:l.y});},
 newCity(){if(roadLab){if(confirm('ลบเซฟห้องทดลองและเริ่มใหม่?'))labStorage('delete').then(()=>location.reload()).catch(e=>notifySave(e.message));return;}try{sessionStorage.setItem('smcity2.fresh-once','1');location.reload();}catch{notifySave('เริ่มเมืองใหม่ไม่ได้ในเบราว์เซอร์นี้');}},
 canUseLocalBackup:async()=>!!(await verifiedDeveloperToken()),
 async exportBackup(){
  if(roadLab){await openCloud();return;}
  const token=await requireDeveloperToken(),blob=await captureBackup();
  assertDeveloperSession(token);downloadBackup(blob);
 },
 async importBackup(file){
  if(roadLab)throw Error('ห้องทดลองไม่โหลดเซฟเมืองจริง');
  const token=await requireDeveloperToken();
  if(!ready||staged||skipping||cloudRequest)throw Error('รอให้เกมพร้อมก่อน');
  await openBackup(file,data=>{assertDeveloperSession(token);return stageCloudSave(data,{developerOnly:true});});
  assertDeveloperSession(token);location.reload();
 },
 account:()=>openCloudMenu('account'),cloud:()=>openCloudMenu('saves'),land:()=>setMode(landMode?'':'land'),
 nudge(dir){if(dir==='left')yaw+=.10;else if(dir==='right')yaw-=.10;else if(dir==='up')tilt=clampElevation(Math.asin(tilt)+.06);else if(dir==='down')tilt=clampElevation(Math.asin(tilt)-.06);else{yaw=CITY_YAW;tilt=CITY_TILT;}},
 reducedLights:()=>reduceLights,
 setReducedLights(value){reduceLights=!!value;try{localStorage.setItem('smcity.reduceLights',reduceLights?'1':'0')}catch{}},
 graphicsQuality:()=>graphicQuality,setGraphicsQuality(q){if(!['veryHigh','medium','low'].includes(q))return false;graphicQuality=q;try{localStorage.setItem('smcity2.graphics',q)}catch{}minDpr=Math.min(nativeDpr,q==='low'?.75:1.25);targetDpr=maxDpr();islandView?.setQuality(q);markDirty();return true;},
 fit:fitIsland,top:()=>get('view-2d').click(),grid:()=>get('grid-toggle').click(),
 lessonCenter:()=>({...center}),
 lessonState:()=>({
  camera:{...center,scale,yaw,tilt,topDown,dragging:pointers.size>0},
  bend:labBend,oneWay:labOneWay,
  pending:confirmation?.road?.type??(lotLocked&&!movingLot?lotPreview?.lot?.key:null)
 }),
 lessonFocus(points){
  if(!points?.length)return;
  center={x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length};
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const span=points.length>1?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):12;
  islandOverview=false;
  scale=cityZoom(Math.min(w*.72,h*.52)/Math.max(span,12),w,h);
  markDirty();
 },
 get map(){return map;},get ready(){return ready;},get parking(){return parkingViews;}
});

export function startOnboardingLesson(){office.startTutorial();}
