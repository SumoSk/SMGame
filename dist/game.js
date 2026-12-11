'use strict';
(() => {
const STUDIO_SANDBOX=window.SMGameStudioSandbox===true;
const $=id=>document.getElementById(id), canvas=$('world');
// Owned UI fragments compare their raw source, not the translated DOM.
const localizedHtmlSources=new WeakMap();
function setUIHtml(el,html,force=false){
 if(!el)return false;
 if(!force&&localizedHtmlSources.get(el)===html)return false;
 localizedHtmlSources.set(el,html);
 if(!force&&el.innerHTML===html)return false;
 el.innerHTML=html;return true;
}
function setUIText(el,value){
 if(!el)return;
 const setter=window.SMCityLanguage?.setSourceText;
 if(setter)setter(el,value);else if(el.textContent!==value)el.textContent=value;
}
let renderer3d=null;try{if(window.createTrafficRenderer)renderer3d=window.createTrafficRenderer(canvas);}catch(e){console.error('3D renderer:',e);}
const ctx=renderer3d?null:canvas.getContext('2d');
const GRAPHICS_KEY='smcity-graphics-quality-v1';
const GRAPHICS_LEVELS={veryHigh:'สูงมาก',medium:'กลาง',low:'ต่ำ'};
let graphicQuality='medium';
try{const saved=localStorage.getItem(GRAPHICS_KEY);if(GRAPHICS_LEVELS[saved])graphicQuality=saved;}catch{}
if(renderer3d)renderer3d.setGraphicQuality(graphicQuality);
function applyGraphicQuality(value){
 if(!GRAPHICS_LEVELS[value])return false;
 graphicQuality=value;
 try{localStorage.setItem(GRAPHICS_KEY,value);}catch{}
 if(renderer3d)renderer3d.setGraphicQuality(value);
 else resize();
 return true;
}
const W=300,H=300,T=18,DIR=[[1,0],[0,1],[-1,0],[0,-1]],fmt=n=>Math.round(n).toLocaleString('th-TH'),money=n=>'฿'+fmt(n);
const ROADS={small:{name:'ถนนเล็ก',lanes:2,cost:50,maint:.5,speed:3,width:1,clearanceWidth:2,visualWidth:1.175},medium:{name:'ถนนกลาง',lanes:4,cost:150,maint:1,speed:4.5,width:2,visualWidth:2.35},large:{name:'ถนนใหญ่',lanes:8,cost:600,maint:5,speed:6,width:4,visualWidth:3.72}};
const CAR_SPINE_HALF=.16,CAR_BODY_WIDTH=.32;
const TRAFFIC_RULES={stopLineOffset:.52,vehicleHalfLength:.28,maxIntersectionLookahead:3,maxIntersectionReservation:3};
const ROAD_TRAIN_SIGNAL_BUFFER=.12; // only intercity road trains need extra intersection clearance
// Never change lanes just because one is a little faster. Only react to real
// obstruction, with ample room before a turn/junction and a clear swept path.
const ADAPTIVE_LANE_RULES={minWait:2,obstacleAhead:2.2,turnBuffer:9,junctionBuffer:5,cooldown:8,sweep:3.1};
const GAME_MINUTES_PER_SECOND=.8;
const NORMAL_SPEED_SCALE=2; // UI 1x runs at the former 2x simulation speed.
const CITIES={phuket:{name:'ภูเก็ต',en:'PHUKET ISLAND',sub:'เกาะเล็ก ๆ กับความเป็นไปได้ที่ยิ่งใหญ่',terrain:'island'}};
const KINDS={civic:{name:'พื้นที่เดิมจากเซฟเก่า',icon:'▫',color:'#c8d4df',roof:'#516783'},casino:{name:'คาสิโน',icon:'♠',color:'#6250ac',roof:'#20223f'},hotel:{name:'โรงแรม',icon:'▣',color:'#b8dfe9',roof:'#4f93ad'},home:{name:'บ้าน',icon:'⌂',color:'#e9b871',roof:'#db8558'},shop:{name:'ร้านค้า',icon:'▤',color:'#f4c76c',roof:'#d79c3e'},restaurant:{name:'ร้านอาหาร',icon:'♨',color:'#eaa080',roof:'#c76251'},mall:{name:'ห้าง',icon:'▥',color:'#cee7db',roof:'#5d9c98'},office:{name:'สำนักงาน',icon:'▥',color:'#b9d5da',roof:'#4f8598'},factory:{name:'โรงงาน',icon:'⚙',color:'#c4c9b4',roof:'#7d8c81'},park:{name:'สวน',icon:'♧',color:'#8aba70',roof:'#5b9658'},pub:{name:'ผับ',icon:'♫',color:'#bfa6c8',roof:'#88618e'}};
const CATALOG={};
const catalogData={casino:[[4,90000,900,0,6,16],[5,200000,2000,0,12,32],[6,420000,4200,0,24,64]],hotel:[[2,3000,20,0,0,0,2],[3,17500,100,0,0,0,10],[4,65000,350,0,0,0,30]],home:[[2,6000,20,2],[3,35000,100,10],[4,130000,350,30]],shop:[[2,8000,100,0,3,12],[3,24000,250,0,8,35],[4,70000,650,0,18,80]],restaurant:[[3,12000,180,0,5,18],[4,35000,450,0,14,50],[5,85000,900,0,30,95]],mall:[[4,45000,450,0,12,45],[5,95000,1100,0,30,100],[6,190000,2300,0,65,180]],office:[[3,18000,250,0,18],[4,60000,700,0,50],[5,120000,1300,0,90]],factory:[[4,22000,450,0,25],[5,70000,1300,0,65],[6,140000,2400,0,110]],park:[[3,6000,40,0,1,20],[4,18000,140,0,3,60],[5,45000,350,0,8,130]],pub:[[3,14000,200,0,5,18],[4,38000,550,0,13,45],[5,85000,1200,0,28,85]]};
for(const [kind,rows] of Object.entries(catalogData))rows.forEach((r,i)=>{const key=kind+'_'+['small','medium','large'][i];CATALOG[key]={key,kind,name:KINDS[kind].name+['เล็ก','กลาง','ใหญ่'][i],size:r[0],cost:r[1],maint:r[2],residents:r[3]||0,jobs:r[4]||0,service:r[5]||0,beds:r[6]||0};});
// Version 6 of the parking layout is the new v5 architectural masterplan.
// There are exactly two facing stall rows, one continuous aisle, no inner banks.
// Preserve the previous home_large key, existing buildings and all v7 saves.
CATALOG.home_starter={key:'home_starter',kind:'home',name:'บ้านเริ่มต้น',size:3,cost:24000,maint:60,residents:6,jobs:0,service:0,beds:0,starterTier:true};
CATALOG.home_small.name='บ้านรุ่นเก่า 2 คน';
CATALOG.home_medium.name='บ้านรุ่นเก่า 10 คน';
CATALOG.home_large.name='บ้านเล็ก';
CATALOG.home_dual={key:'home_dual',kind:'home',name:'บ้านกลาง',size:5,cost:200000,maint:700,residents:60,jobs:0,service:0,beds:0,dualParking:true};
// New large home is an additional type: two complete small-home parking banks
// stacked front-to-back, not stretched sideways. Existing homes remain intact.
CATALOG.home_grand={key:'home_grand',kind:'home',name:'บ้านใหญ่',size:6,cost:285000,maint:980,residents:60,jobs:0,service:0,beds:0,stackedParking:true};
// Independent landmark residence, never alters the grand villa or legacy save layouts.
CATALOG.home_mahanakhon={key:'home_mahanakhon',kind:'home',name:'ตึกมหานคร',size:7,cost:500000,maint:0,residents:80,jobs:0,service:0,beds:0,stackedParking:true};
// Additional starter tiers; all existing building keys and saved plots remain intact.
const STARTER_PRICES={shop:[3000,40],restaurant:[5000,60],mall:[12000,100],office:[6000,70],factory:[8000,100],park:[2500,15],pub:[6000,70],casino:[30000,300],hotel:[2500,25]};
for(const [kind,[cost,maint]] of Object.entries(STARTER_PRICES)){
 const key=kind+'_starter',workplace=kind==='office'||kind==='factory',hotel=kind==='hotel';
 CATALOG[key]={key,kind,name:KINDS[kind].name+'เริ่มต้น',size:3,cost,maint,residents:0,
  jobs:workplace?6:1,service:workplace||hotel?0:5,beds:hotel?5:0,starterTier:true};
}
// New building occupancy schedule; hotel and costs are unchanged.
const CAPACITY_PLAN={"home_large":[20,0,0],"home_dual":[40,0,0],"home_grand":[60,0,0],"office_small":[0,15,0],"office_medium":[0,30,0],"office_large":[0,60,0],"factory_small":[0,20,0],"factory_medium":[0,40,0],"factory_large":[0,60,0],"shop_small":[0,2,8],"shop_medium":[0,4,16],"shop_large":[0,8,32],"restaurant_small":[0,3,10],"restaurant_medium":[0,6,20],"restaurant_large":[0,10,40],"mall_small":[0,3,12],"mall_medium":[0,6,24],"mall_large":[0,12,48],"park_small":[0,1,14],"park_medium":[0,2,28],"park_large":[0,4,56],"pub_small":[0,2,8],"pub_medium":[0,4,16],"pub_large":[0,8,32]};
for(const [key,[residents,jobs,service]] of Object.entries(CAPACITY_PLAN))Object.assign(CATALOG[key],{residents,jobs,service});
for(const t of Object.values(CATALOG))if(!t.starterTier&&((t.kind==='home'&&['home_large','home_dual'].includes(t.key))||(!['hotel','home'].includes(t.kind)))){t.plannedParking=true;t.modelTier=t.key==='home_large'?1:t.key==='home_dual'?2:t.key.endsWith('_small')?1:t.key.endsWith('_medium')?2:3;}
// The construction menu has exactly two civic tiers, with matching service and parking.
CATALOG.civic_starter={key:'civic_starter',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:3,cost:15000,maint:100,residents:0,jobs:0,service:5,beds:0,starterTier:true,modelTier:1,legacyOnly:true};
CATALOG.civic_small={key:'civic_small',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:4,cost:35000,maint:220,residents:0,jobs:0,service:20,beds:0,plannedParking:true,modelTier:2,legacyOnly:true};
// The former 60-space building survives strictly as a hidden legacy save tier.
CATALOG.civic_legacy={key:'civic_legacy',kind:'civic',name:'พื้นที่เดิมจากเซฟเก่า',size:6,cost:15000,maint:100,residents:0,jobs:0,service:60,beds:0,plannedParking:true,modelTier:1,legacyOnly:true};
const PARKING_VERSION=9,LOT_SPEED=1.35;
for(const t of Object.values(CATALOG)){
 t.parkingCapacity=t.starterTier?(t.kind==='civic'?5:6):t.beds||t.residents||t.jobs+t.service;
 t.parkingColumns=Math.ceil(t.parkingCapacity/2);
 t.parkingRows=1; // one double-sided bank = exactly two long parallel stall rows
 t.parkingPhysicalRows=2;
 t.parkingPitch=.55; // compact two-sided parallel rows
 t.parkingRowOffset=.94; // keep maneuvering clearance
 t.parkingAisle=t.size+2.13;
 t.plotWidth=Math.ceil(Math.max(t.size+2.5,2.45+t.parkingColumns*t.parkingPitch));
 t.plotHeight=Math.ceil(t.size+4.0);
 t.compactParking=false;
 t.parkingLayout=null;
 if(t.dualParking){t.parkingColumns=30;t.parkingRows=2;t.parkingPhysicalRows=2;t.parkingPitch=.59;t.parkingRowOffset=.88;t.plotWidth=20;t.plotHeight=11;t.parkingAisle=9.15;t.parkingUpperAisle=6.55;t.parkingExitA=18.95;t.parkingExitB=19.60;t.compactParking=true;}
 if(t.stackedParking){t.parkingColumns=15;t.parkingRows=2;t.parkingPhysicalRows=4;t.parkingPitch=.55;t.parkingRowOffset=.79;t.parkingAisle=4.90;t.parkingRearAisle=2.05;t.plotWidth=11;t.plotHeight=13;t.compactParking=true;t.frontageEntranceU=3.0;t.frontageExitU=8.0;t.frontageV=12.43;}
 // Four full-size rows of twenty vehicles on ONE ground level. Pitch .55
 // preserves actual maneuvering space and avoids compact 8x6 trapped bays.
 if(t.key==='home_mahanakhon'){
  t.parkingColumns=20;t.parkingRows=2;t.parkingPhysicalRows=4;
  t.parkingPitch=.55;t.parkingStartU=1.30;t.parkingRowOffset=.79;
  t.parkingAisle=4.90;t.parkingRearAisle=2.05;
  t.plotWidth=14;t.plotHeight=8;t.compactParking=true;
  t.frontageEntranceU=6.0;t.frontageExitU=8.0;t.frontageV=7.43;
  t.parkingWaitV=7.80;
 }
 if(t.starterTier){
  t.compactCottage=true;t.parkingColumns=t.kind==='civic'?5:6;t.parkingPhysicalRows=1;
  t.plotWidth=3;t.plotHeight=3;t.parkingStartU=.15;t.parkingPitch=.45;
  t.parkingAisle=2.70;t.parkingRowOffset=.80;
  t.frontageEntranceU=.20;t.frontageExitU=2.80;t.parkingExitU=2.80;
  if(t.key==='home_starter'){
   // Keep the complete car body inside the parcel while queued or turning.
   t.frontageExitU=2.65;t.parkingExitU=2.65;t.parkingAisle=2.50;t.parkingWaitV=2.65;
  }
 }
 if(t.plannedParking){
  // Parking is sized FIRST. Compare the one-bank and two-bank plot areas,
  // including real side-drive clearance. Building takes the other 50%.
  const candidate=banks=>{
   const columns=Math.ceil(t.parkingCapacity/(2*banks));
   const width=Math.max(6,Math.ceil(2.33+columns*.55));
   const height=banks===1?8:13;
   return {banks,columns,width,height,area:width*height};
  };
  const best=[candidate(1),candidate(2)].sort((a,b)=>a.area-b.area||a.banks-b.banks)[0];
  t.dualParking=false;t.stackedParking=true;t.compactParking=true;
  t.parkingRows=best.banks;t.parkingPhysicalRows=best.banks*2;
  t.parkingColumns=best.columns;t.parkingPitch=.55;t.parkingRowOffset=.79;
  t.parkingRearAisle=2.05;t.parkingAisle=best.banks===2?4.90:2.05;
  t.plotWidth=best.width;t.plotHeight=best.height;
  t.parkingZoneDepth=t.plotHeight/2;t.buildingZoneDepth=t.plotHeight/2;
  t.frontageEntranceU=+(t.plotWidth*.275).toFixed(2);
  t.frontageExitU=+(t.plotWidth-t.frontageEntranceU).toFixed(2);
  t.frontageV=t.plotHeight-.57;t.parkingLayout=null;
  // Large store: crop two cells of unused approach, preserving 40 full-size
  // stalls and both banks. Old saves retain their exact street-facing edge.
  if(t.key==='shop_large'){
   t.plotHeight=11;t.parkingZoneDepth=6.45;t.buildingZoneDepth=4.55;
   t.frontageV=t.plotHeight-.57;
  }
 }
}
// Older 8x6 plots remain available only for saves without room to enlarge.
// NEVER forcibly overwrite a neighbour or road. No new player can build this
// old footprint through the catalogue, and its 80 resident cars are retained.
CATALOG.home_mahanakhon_compact={...CATALOG.home_mahanakhon,
 key:'home_mahanakhon_compact',name:'ตึกมหานคร (พื้นที่เดิม)',
 legacyOnly:true,plotWidth:8,plotHeight:6,
 parkingPitch:.32,parkingStartU:.80,parkingRowOffset:.65,
 parkingAisle:3.80,parkingRearAisle:1.42,
 frontageEntranceU:3.0,frontageExitU:5.0,frontageV:5.43,
 parkingWaitV:5.80,parkingLayout:null};
// Construction quotas are separate for each building kind. A successful build
// spends one allowance and earns one for the next tier; demolition never refunds.
const BUILDING_CHAINS=Object.fromEntries(Object.keys(KINDS).filter(kind=>kind!=='civic').map(kind=>[kind,kind==='home'
 ?['home_starter','home_large','home_dual','home_grand','home_mahanakhon']
 :['starter','small','medium','large'].map(tier=>kind+'_'+tier)]));
function freeMahanakhonCount(){return Math.min(Math.max(0,state.freeMahanakhon||0),Math.max(0,state.buildingQuota?.home_mahanakhon||0));}
function buildingBuildCost(key){return key==="home_mahanakhon"&&freeMahanakhonCount()>0?0:CATALOG[key]?.cost||0;}
function grantFreeMahanakhon(n=1){if(!Number.isSafeInteger(n)||n<=0)return 0;const current=freeMahanakhonCount();state.buildingQuota??={};state.buildingQuota.home_mahanakhon=(state.buildingQuota.home_mahanakhon||0)+n;state.freeMahanakhon=current+n;buildingPlacementCache=null;return n;}
function buildingQuotaStatus(key){
 const t=CATALOG[key],chain=t&&BUILDING_CHAINS[t.kind],tier=chain?.indexOf(key)??-1;
 if(tier<=0)return{limited:false,remaining:Infinity,locked:false,message:''};
 const remaining=state.buildingQuota?.[key]||0,previous=CATALOG[chain[tier-1]].name;
 return{limited:true,remaining,locked:remaining<1,
  message:remaining<1?'ต้องสร้าง'+previous+'เพิ่มอีก 1 ตึก เพื่อปลดล็อก'+t.name+' 1 ตึก':''};
}
function recordBuildingQuota(key){
 const t=CATALOG[key],chain=BUILDING_CHAINS[t.kind],tier=chain.indexOf(key);
 if(tier<0)return;
 if(key==="home_mahanakhon"&&freeMahanakhonCount()>0)state.freeMahanakhon=freeMahanakhonCount()-1;
 if(tier>0)state.buildingQuota[key]--;
 if(tier<chain.length-1){const next=chain[tier+1];state.buildingQuota[next]=(state.buildingQuota[next]||0)+1;}
}
function restoreBuildingQuota(saved){
 // Quotas are transactional: a successful build earns one allowance at the
 // next tier, and neither moving nor demolishing refunds it.
 // Upgrade old saved cities WITHOUT rewriting existing balances. Older saves
 // predate the home_mahanakhon key because it was originally unrestricted.
 // For that one missing key, grant a fair one-time allowance for every
 // existing grand home not already matched by a Mahanakhon. Existing towers
 // remain untouched even when their earlier free build had no grand home.
 const counts={};for(const b of state.buildings.values())counts[b.key]=(counts[b.key]||0)+1;
 const legacyMahanakhon=Math.max(0,(counts.home_grand||0)-(counts.home_mahanakhon||0));
 if(saved!=null)return Object.fromEntries(Object.values(BUILDING_CHAINS).flatMap(chain=>chain.slice(1).map(key=>
  [key,key==='home_mahanakhon'&&!Object.prototype.hasOwnProperty.call(saved,key)?legacyMahanakhon:saved[key]||0])));
 // Existing buildings stay intact. Older cities without a quota section
 // receive only currently unused allowances, without retroactive debt.
 return Object.fromEntries(Object.values(BUILDING_CHAINS).flatMap(chain=>chain.slice(1).map((key,i)=>
  [key,Math.max(0,(counts[chain[i]]||0)-(counts[key]||0))])));
}
function showBuildingQuotaWarning(key){
 const q=buildingQuotaStatus(key),t=CATALOG[key];if(!q.locked||!t)return;
 const chain=BUILDING_CHAINS[t.kind],previous=chain[chain.indexOf(key)-1];
 modal('<section class="quota-warning" role="alert"><span class="quota-warning-icon" aria-hidden="true">🔒</span><h2>ยังสร้าง'+escapeSaveText(t.name)+'ไม่ได้</h2><p class="quota-warning-message">'+escapeSaveText(q.message)+'</p><p>สร้างตึกขั้นก่อนหน้า 1 ตึก จะได้สิทธิ์สร้างตึกนี้ 1 ตึกค่ะ</p></section><div class="actions"><button id="quotaBuildPrevious" class="primary">เลือก'+escapeSaveText(CATALOG[previous].name)+'</button><button id="quotaWarningClose">เข้าใจแล้ว</button></div>');
 $('quotaBuildPrevious').onclick=()=>{closeModal();selectTool(previous);};$('quotaWarningClose').onclick=closeModal;
}
function buildingQuotaMarkup(key){
 const q=buildingQuotaStatus(key);if(!q.limited)return '';
 return '<span class="tool-quota-count'+(q.locked?' is-locked':'')+'" aria-label="โควต้าสร้างได้อีก '+q.remaining+' ตึก">'+q.remaining+'</span>'+(q.locked?'<small class="tool-quota is-locked">'+q.message+'</small>':'');
}

function buildingBounds(b){const t=CATALOG[b.key];return (b.rotation||0)%2?{w:t.plotHeight,h:t.plotWidth}:{w:t.plotWidth,h:t.plotHeight};}
function lotPoint(b,u,v){const t=CATALOG[b.key];let x=u,y=v;switch(b.rotation||0){case 1:x=t.plotHeight-v;y=u;break;case 2:x=t.plotWidth-u;y=t.plotHeight-v;break;case 3:x=v;y=t.plotWidth-u;break;}return{x:b.x+x+.5,y:b.y+y+.5,...(b.key==='home_mahanakhon_compact'?{tightParking:true}:{})};}
function lotSlots(b){
 const t=CATALOG[b.key];if(t.parkingLayout)return t.parkingLayout;
 const slots=[];
 for(let n=0;n<t.parkingCapacity;n++){
  const row=Math.floor(n/t.parkingColumns),col=n%t.parkingColumns;
  const stackedBank=t.stackedParking?Math.floor(row/2):0;
  const aisle=t.stackedParking?(stackedBank?t.parkingAisle:t.parkingRearAisle):t.dualParking&&row?t.parkingUpperAisle:t.parkingAisle;
  const rowSide=t.stackedParking?row%2:row;
  slots.push({index:n,u:(t.parkingStartU??(t.dualParking?1:1.42))+(col+.5)*t.parkingPitch,
   v:aisle+(t.dualParking?-t.parkingRowOffset:rowSide?t.parkingRowOffset:-t.parkingRowOffset),
   aisle,row,zone:t.stackedParking?(stackedBank?'front':'rear'):t.dualParking?(row?'B':'A'):null});
 }
 return t.parkingLayout=slots;
}
function lotModel(b){const t=CATALOG[b.key],scale=t.plannedParking?Math.min(t.size,t.plotWidth-2,t.buildingZoneDepth-1.35):t.size,p=lotPoint(b,t.plotWidth/2,t.plannedParking?t.parkingZoneDepth+t.buildingZoneDepth/2:t.size/2+.1);return{...b,x:p.x-.5-scale/2,y:p.y-.5-scale/2,visualSize:scale};}
// Geometry-only caches are transient; moving/rotating a building invalidates its poses.
const parkingPoseCache=new WeakMap(),parkingIndexCache=new WeakMap();
function parkingSlotPose(b,index){
 const slots=lotSlots(b),slot=slots[index];if(!slot)return null;
 let memo=parkingPoseCache.get(b);
 if(!memo||memo.x!==b.x||memo.y!==b.y||memo.rotation!==b.rotation||memo.key!==b.key||memo.slots!==slots){
  memo={x:b.x,y:b.y,rotation:b.rotation,key:b.key,slots,poses:[]};parkingPoseCache.set(b,memo);
 }
 if(!memo.poses[index]){const p=lotPoint(b,slot.u,slot.v),theta=(CATALOG[b.key].dualParking?Math.PI/2:(slot.row%2?Math.PI/2:-Math.PI/2))+(b.rotation||0)*Math.PI/2;memo.poses[index]={...p,angle:Math.atan2(Math.sin(theta)*.78,Math.cos(theta))};}
 return memo.poses[index];
}
function parkingSlotIndex(b,cid){
 const slots=b.parkingSlots;let memo=parkingIndexCache.get(b),index=memo?.indexes.get(cid);
 if(memo?.slots===slots&&index!=null&&slots[index]===cid)return index;
 const indexes=new Map();for(let i=0;i<slots.length;i++)if(!indexes.has(slots[i]))indexes.set(slots[i],i);
 parkingIndexCache.set(b,{slots,indexes});return indexes.get(cid)??-1;
}
function citizenCarColor(id){if(state?.citizens.get(id)?.tourist)return '#ffd127';return ['#f0e8c7','#e5a861','#719ca5','#afc5a2','#bc8fa5','#c8c8c0'][Math.abs(id)%6];}
function parkingSpace(b,cid,allocate=false){
 if(!b.parkingSlots)b.parkingSlots=Array(CATALOG[b.key].parkingCapacity).fill(null);
 let index=parkingSlotIndex(b,cid);
 if(index<0&&allocate){
  const t=CATALOG[b.key],bankCount=Array(t.parkingRows).fill(0),bankCapacity=Array(t.parkingRows).fill(0);
  for(let i=0;i<b.parkingSlots.length;i++){
   const bank=t.dualParking?Math.floor(i/t.parkingColumns):Math.floor(i/(2*t.parkingColumns));
   bankCapacity[bank]++;
   if(b.parkingSlots[i]!==null)bankCount[bank]++;
  }
  // Balance parking across banks and stagger columns, instead of filling the
  // first row completely and blocking the next arrival's only approach aisle.
  let best=Infinity;
  const seed=((Math.imul(Number(cid)||0,2654435761)>>>0)%65536)/65536;
  for(let i=0;i<b.parkingSlots.length;i++){
   if(b.parkingSlots[i]!==null)continue;
   const bank=t.dualParking?Math.floor(i/t.parkingColumns):Math.floor(i/(2*t.parkingColumns)),col=i%t.parkingColumns;
   const occupancy=bankCount[bank]/Math.max(1,bankCapacity[bank]);
   const spread=Math.abs((col+.5)/t.parkingColumns-seed);
   const score=occupancy*100+spread*3+bank*.01;
   if(score<best){best=score;index=i;}
  }
  if(index>=0)b.parkingSlots[index]=cid;
 }
 return index;
}
function freeParkingSpace(b,cid){if(!b?.parkingSlots)return;const i=b.parkingSlots.indexOf(cid);if(i>=0)b.parkingSlots[i]=null;}
const incomingParkingIndexes=new WeakMap();
function incomingParkingKey(v){return v?.citizenId&&v.toId!=null?v.toId:null;}
function incomingParkingAdjust(index,key,delta){
 if(key==null)return;
 const n=(index.counts.get(key)||0)+delta;
 if(n>0)index.counts.set(key,n);else index.counts.delete(key);
}
function incomingParkingIndex(vehicles=state.vehicles){
 let index=incomingParkingIndexes.get(vehicles);
 if(index)return index;
 index={counts:new Map(),keys:new Map()};
 for(const [id,v]of vehicles){const key=incomingParkingKey(v);index.keys.set(id,key);incomingParkingAdjust(index,key,1);}
 incomingParkingIndexes.set(vehicles,index);
 return index;
}
function syncIncomingParkingVehicle(v){
 const vehicles=state.vehicles,index=incomingParkingIndexes.get(vehicles);
 if(!index||vehicles.get(v.id)!==v)return;
 const before=index.keys.get(v.id),after=incomingParkingKey(v);
 if(before===after)return;
 incomingParkingAdjust(index,before,-1);incomingParkingAdjust(index,after,1);index.keys.set(v.id,after);
}
function insertCityVehicle(id,v){
 const vehicles=state.vehicles,index=incomingParkingIndexes.get(vehicles);
 if(index){incomingParkingAdjust(index,index.keys.get(id),-1);const key=incomingParkingKey(v);index.keys.set(id,key);incomingParkingAdjust(index,key,1);}
 return vehicles.set(id,v);
}
function deleteCityVehicle(id){
 if(coreRoadSession?.city===state)coreRoadSession.remove(id);
 const vehicles=state.vehicles,index=incomingParkingIndexes.get(vehicles);
 if(index){incomingParkingAdjust(index,index.keys.get(id),-1);index.keys.delete(id);}
 return vehicles.delete(id);
}
function clearCityVehicles(){if(coreRoadSession?.city===state)for(const id of [...coreRoadSession.ids()])coreRoadSession.remove(id);incomingParkingIndexes.delete(state.vehicles);state.vehicles.clear();}
function parkingFree(b){
 const incoming=incomingParkingIndex().counts.get(b.id)||0;
 return Math.max(0,CATALOG[b.key].parkingCapacity-b.parked.size-incoming);
}
function parkingIsMoving(cid){const c=state.citizens.get(cid),v=state.vehicles.get(c?.vehicleId);return !!v&&(!!v.lotPath||['air_lift','air_cruise','air_land','warp_charge'].includes(v.phase));}
const parkingMotionPoses=new WeakMap();
function parkingPose(v){
 if(!v.lotPath)return null;
 if(v.lotPath.length<2)return lotPathPose(v.lotPath,v.lotDistance||0);
 const shape=parkingPathGeometry(v.lotPath),distance=v.lotDistance||0;let memo=parkingMotionPoses.get(v);
 if(!memo||memo.shape!==shape||memo.distance!==distance){memo={shape,distance,pose:lotPathPose(v.lotPath,distance)};parkingMotionPoses.set(v,memo);}
 // Callers receive their own value, as before; diagnostic or rendering code
 // cannot mutate a cached pose used by a later physical check.
 return {...memo.pose};
}
const parkingPathGeometries=new WeakMap();
function parkingPathGeometry(points){
 let shape=parkingPathGeometries.get(points);
 if(shape&&shape.coordinates.length===points.length*2){
  let same=true;for(let i=0;i<points.length;i++)if(shape.coordinates[i*2]!==points[i].x||shape.coordinates[i*2+1]!==points[i].y||shape.tightParking[i]!==!!points[i].tightParking){same=false;break;}
  if(same)return shape;
 }
 shape={coordinates:[],tightParking:[],lengths:[],bends:[]};
 for(let i=0;i<points.length;i++){
  const b=points[i];shape.coordinates.push(b.x,b.y);shape.tightParking.push(!!b.tightParking);
  if(i)shape.lengths[i-1]=Math.hypot(b.x-points[i-1].x,b.y-points[i-1].y);
  if(!i||i===points.length-1)continue;
  const a=points[i-1],c=points[i+1],x=b.x-a.x,y=b.y-a.y,p=c.x-b.x,q=c.y-b.y,la=Math.hypot(x,y),lb=Math.hypot(p,q);
  // 80 bays in 8x6 have only .32 lateral pitch. A wide .14-unit
  // turning arc physically catches the neighbouring parked car when it
  // emerges from its stall. Tighten ONLY Mahanakhon's bay/court turns.
  // All other buildings retain the original rounded parking geometry.
  const turnRadius=b.tightParking||a.tightParking||c.tightParking?.035:.14;
  shape.bends[i]=la<.12||lb<.12||Math.abs(x*q-y*p)<.08*la*lb?null:{r:Math.min(turnRadius,la*.25,lb*.25),ux:x/la,uy:y/la,vx:p/lb,vy:q/lb};
 }
 parkingPathGeometries.set(points,shape);return shape;
}
function lotPathPose(points,distance){
 let d=Math.max(0,distance);
 const shape=parkingPathGeometry(points);
 const curve=(a,b,c,t)=>{
  const u=1-t,x=u*u*a.x+2*u*t*b.x+t*t*c.x,y=u*u*a.y+2*u*t*b.y+t*t*c.y;
  const dx=u*(b.x-a.x)+t*(c.x-b.x),dy=u*(b.y-a.y)+t*(c.y-b.y);
  return{x,y,angle:Math.atan2(dy*.78,dx)};
 };
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],len=shape.lengths[i-1];
  const prev=shape.bends[i-1];
  const next=shape.bends[i];
  if(prev&&d<=prev.r){
   const r=prev.r,p={x:a.x-prev.ux*r,y:a.y-prev.uy*r},q={x:a.x+prev.vx*r,y:a.y+prev.vy*r};
   return curve(p,a,q,Math.max(0,Math.min(1,(d+r)/(2*r))));
  }
  if(d<=len||i===points.length-1){
   if(next&&d>=len-next.r){
    const r=next.r,p={x:b.x-next.ux*r,y:b.y-next.uy*r},q={x:b.x+next.vx*r,y:b.y+next.vy*r};
    return curve(p,b,q,Math.max(0,Math.min(1,(d-(len-r))/(2*r))));
   }
   const t=len?Math.max(0,Math.min(1,d/len)):1;
   return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,angle:Math.atan2((b.y-a.y)*.78,b.x-a.x)};
  }
  d-=len;
 }
 return{...points[0],angle:0};
}
function lotPathLength(points){let n=0;for(let i=1;i<points.length;i++)n+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);return n;}
// Each car occupies its physical space; unrelated aisles remain free.
const lotBodyAngleCache=new Map();
function lotBodyAxes(angle){
 const cacheable=typeof angle==='number'&&Number.isFinite(angle);
 const key=Object.is(angle,-0)?'-0':angle;
 if(cacheable){const saved=lotBodyAngleCache.get(key);if(saved)return saved;}
 const heading=Math.atan2(Math.sin(angle)/.78,Math.cos(angle)),axes={c:Math.cos(heading),s:Math.sin(heading)};
 if(cacheable){if(lotBodyAngleCache.size>=4096)lotBodyAngleCache.clear();lotBodyAngleCache.set(key,axes);}
 return axes;
}
function lotBodyIntersects(dx,dy,hl,hw,aa,ba){
 const ac=aa.c,as=aa.s,bc=ba.c,bs=ba.s;
 // Keep the original four axes, arithmetic and rejection order without
 // allocating an axes array for every pair. Angle values, never live poses
 // or lot membership, are memoized; mutation cannot leave a stale body.
 let x=ac,y=as,ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac),rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=-as;y=ac;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=bc;y=bs;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 x=-bs;y=bc;ra=hl*Math.abs(x*ac+y*as)+hw*Math.abs(-x*as+y*ac);rb=hl*Math.abs(x*bc+y*bs)+hw*Math.abs(-x*bs+y*bc);
 if(Math.abs(dx*x+dy*y)>=ra+rb)return false;
 return true;
}
function lotCarsOverlap(a,b,margin=.035){
 const dx=b.x-a.x,dy=b.y-a.y,hl=.285+margin,hw=.13+margin;
 // Keep this broad-phase wrapper small for distant-pair callers.
 if(dx*dx+dy*dy>4*(hl*hl+hw*hw))return false;
 return lotBodyIntersects(dx,dy,hl,hw,lotBodyAxes(a.angle),lotBodyAxes(b.angle));
}
// Starter parcels alone may share physical space inside their own lot.
// Require the whole car footprint to stay inside the rotated parcel; the
// driveway mouth, road merge, slot ownership and all other tiers stay solid.
function starterLotInterior(b,pose){
 const t=CATALOG[b?.key];if(!t?.starterTier||!pose)return false;
 const p=localParkingPoint(b,pose),angle=Math.atan2(Math.sin(pose.angle||0)/.78,Math.cos(pose.angle||0))-(b.rotation||0)*Math.PI/2;
 const cs=Math.abs(Math.cos(angle)),sn=Math.abs(Math.sin(angle)),u=.290*cs+.135*sn,v=.290*sn+.135*cs;
 return Number.isFinite(p.u)&&Number.isFinite(p.v)&&p.u>=u&&p.u<=t.plotWidth-u&&p.v>=v&&p.v<=t.plotHeight-v;
}
function starterLotOverlapAllowed(b,a,p){return !!CATALOG[b?.key]?.starterTier&&starterLotInterior(b,a)&&starterLotInterior(b,p);}
function starterParkingLotId(v){
 if(v?.phase==='parking_in')return v.lotBuilding??v.toId;
 if(v?.phase==='departing'||v?.phase==='parking_out')return v.lotBuilding??v.fromId;
 return null;
}
function starterParkingOverlapAllowed(a,b,pa=null,pb=null){
 const lot=starterParkingLotId(a);
 if(lot==null||lot!==starterParkingLotId(b))return false;
 const building=state.buildings.get(lot);if(!CATALOG[building?.key]?.starterTier)return false;
 return starterLotOverlapAllowed(building,pa||vehiclePosition(a),pb||vehiclePosition(b));
}
// Ghosting ends at a queued exit. Keep this small, transient queue with the
// building, and retain its leader until the rear clears the road merge.
const starterExitQueues=new WeakMap(),STARTER_EXIT_QUEUE_GAP=1.1;
function starterExitQueue(b){
 if(!CATALOG[b?.key]?.starterTier)return [];
 const t=CATALOG[b.key],slots=lotSlots(b);
 const active=v=>state.vehicles.get(v.id)===v&&v.fromId===b.id&&
  (v.phase==='departing'&&!v.departureNoRoute&&(!!v.lotPath||!!slots[parkingSpace(b,v.citizenId)])||v.phase==='parking_out'||v.phase==='driving'&&v.mergeExitActive);
 let queue=(starterExitQueues.get(b)||[]).filter(active);
 const joining=[...parkingLotCars(b.id)].filter(v=>active(v)&&!queue.includes(v));
 const remaining=v=>{
  if(v.phase!=='departing')return 0;
  if(v.lotPath)return lotPathLength(v.lotPath)-(v.lotDistance||0);
  const slot=slots[parkingSpace(b,v.citizenId)];
  return Math.abs(slot.aisle-slot.v)+Math.abs((t.parkingExitU??t.plotWidth-.45)-slot.u)+Math.abs((t.parkingWaitV??t.plotHeight-.15)-slot.aisle);
 };
 // Clear the bays nearest the mouth first when several requests begin in
 // one frame, so a waiting bay cannot sit across the lead car's connector.
 joining.sort((a,c)=>Number(c.phase!=='departing')-Number(a.phase!=='departing')||
  remaining(a)-remaining(c)||a.id-c.id);
 queue.push(...joining);
 // A corridor restored from a save already has priority over new requests.
 queue.sort((a,c)=>Number(c.phase!=='departing')-Number(a.phase!=='departing'));
 starterExitQueues.set(b,queue);return queue;
}
function starterExitQueueLimit(v,total){
 const b=state.buildings.get(v.fromId);
 if(!CATALOG[b?.key]?.starterTier||!['departing','parking_out'].includes(v.phase))return Infinity;
 const rank=starterExitQueue(b).indexOf(v);
 if(rank<=0)return Infinity;
 return v.phase==='departing'?Math.max(0,total-STARTER_EXIT_QUEUE_GAP*rank):(v.lotDistance||0);
}
function overlappingStarterExitLeader(v,other){
 if(v.fromId!==other.fromId||!['departing','parking_out'].includes(other.phase)||!v.lotPath||!other.lotPath)return false;
 const b=state.buildings.get(v.fromId);
 if(!CATALOG[b?.key]?.starterTier||starterExitQueue(b)[0]!==v)return false;
 // Old saves may already have two cars at the same waiting point. Freeze
 // the follower and let only the leader separate, without bypassing the road.
 const p=parkingPose(other);
 return starterLotInterior(b,p)&&lotCarsOverlap(parkingPose(v),p);
}
// A single shared driveway is an admission point, not a spawn pad. Keep a
// second arriving car on its road route until the first clears the entrance.
function parkingEntranceOccupied(v,b,entry){
 for(const other of parkingLotCars(b.id)){
  if(other.id===v.id||other.phase!=='parking_in'||other.toId!==b.id||!other.lotPath)continue;
  const pose=parkingPose(other);
  if(pose&&Math.hypot(pose.x-entry.x,pose.y-entry.y)<.92)return true;
  // A frontage path may bend back toward the entrance after its first leg.
  const p=other.lotPath,t=CATALOG[b.key];
  if(t.stackedParking&&other.parkingStage&&p.length===4&&Math.hypot(p[0].x-entry.x,p[0].y-entry.y)<.3){
   const clear=Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y)+Math.hypot(p[2].x-p[1].x,p[2].y-p[1].y)+.65;
   if((other.lotDistance||0)<clear)return true;
  }
 }
 return false;
}
function recoverArrivalFrontage(v){
 if(!v.parkingStage||v.lotPath?.length!==4||state.time-(v.lastMovedAt??state.time)<2)return false;
 const b=state.buildings.get(v.toId),t=CATALOG[b?.key];
 if(!t?.stackedParking)return false;
 const path=v.lotPath,d=v.lotDistance||0,total=lotPathLength(path);
 if(d>=total-1e-7||!maneuverRetryDue(v,'arrivalFrontage'))return false;
 const pose=parkingPose(v),next=lotPathPose(path,Math.min(total,d+.04));
 const local=localParkingPoint(b,pose),modelSize=Math.min(t.size,t.plotWidth-2,t.buildingZoneDepth-1.35);
 // Only use the open entrance-side strip, never route through the building.
 if(local.u<.4||local.u>t.plotWidth/2-modelSize/2-.33||Math.abs(local.v-t.frontageV)>.25)return false;
 for(const other of parkingLotCars(b.id)){
  if(other===v||other.phase!=='parking_in'||!other.parkingStage||other.toId!==b.id||other.lotPath?.length!==4||(other.lotDistance||0)>=d||state.time-(other.lastMovedAt??state.time)<2)continue;
  if(path.some((p,i)=>Math.hypot(p.x-other.lotPath[i].x,p.y-other.lotPath[i].y)>.03))continue;
  const op=parkingPose(other),on=lotPathPose(other.lotPath,Math.min(lotPathLength(other.lotPath),(other.lotDistance||0)+.04));
  if(lotCarsOverlap(pose,op)||!lotCarsOverlap(next,op)||!lotCarsOverlap(on,pose))continue;
  for(const offset of [.5,.7,.9]){
   const depth=local.v-offset;
   if(depth<=t.parkingAisle+.4)continue;
   const detour=[pose,lotPoint(b,local.u,depth),lotPoint(b,.45,depth),path[3]],len=lotPathLength(detour);
   let clear=true;
   // Check the same swept steps as advanceLot, with live and parked bodies.
   for(let at=0;at<=len+.04;at+=.04){
    const p=lotPathPose(detour,Math.min(at,len));
    if(!lotClear(v,p)||lotCarsOverlap(p,op)){clear=false;break;}
   }
   if(!clear)continue;
   v.lotPath=detour;v.lotDistance=0;v.stopReason='หลบรถที่ขวางทางเข้าลานจอด';
   return true;
  }
 }
 return false;
}
// Repair saves produced by older versions: two parking_in cars could be
// spawned at the exact same point. Let the older car clear the entrance,
// while the younger vehicle waits until their physical bodies separate.
function overlappingEntranceLeader(v,other){
 if(v.phase!=='parking_in'||other.phase!=='parking_in'||v.toId!==other.toId||!v.lotPath||!other.lotPath||v.id>=other.id)return false;
 if((other.lotDistance||0)>.12||(v.lotDistance||0)>1.4)return false;
 const a=v.lotPath[0],b=other.lotPath[0];
 return Math.hypot(a.x-b.x,a.y-b.y)<.24;
}
// The bay geometry is static, while its owner and parked membership stay live.
// Index each bay in the query cells that can reach it within one tile.
const parkedSlotGrids=new WeakMap();
function nearbyParkedCitizens(b,pose){
 const slots=lotSlots(b);if(!b.parkingSlots||!slots.length)return null;
 let memo=parkedSlotGrids.get(b);
 if(!memo||memo.x!==b.x||memo.y!==b.y||memo.rotation!==b.rotation||memo.key!==b.key||memo.slots!==slots||memo.length!==slots.length){
  const cells=new Map(),poses=[];
  for(let i=0;i<slots.length;i++){
   const p=parkingSlotPose(b,i);poses[i]=p;if(!p)continue;
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return null;
   const cx=Math.floor(p.x),cy=Math.floor(p.y);
   for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++){
    const key=x+','+y;let cell=cells.get(key);
    if(!cell){cell=[];cells.set(key,cell);}
    cell.push(i);
   }
  }
  memo={x:b.x,y:b.y,rotation:b.rotation,key:b.key,slots,length:slots.length,cells,poses};parkedSlotGrids.set(b,memo);
 }
 const nearby=new Set();if(!Number.isFinite(pose.x)||!Number.isFinite(pose.y))return nearby;
 const cell=memo.cells.get(Math.floor(pose.x)+','+Math.floor(pose.y));
 if(cell)for(const i of cell){
  const p=memo.poses[i];
  if(Math.abs(p.x-pose.x)<1&&Math.abs(p.y-pose.y)<1)nearby.add(b.parkingSlots[i]);
 }
 return nearby;
}
function parkedSlotBlocks(b,slot,pose){
 const p=parkingSlotPose(b,slot);
 return p&&Math.abs(p.x-pose.x)<1&&Math.abs(p.y-pose.y)<1&&
  !starterLotOverlapAllowed(b,pose,p)&&lotCarsOverlap(pose,p,CATALOG[b.key].dualParking?0:.015);
}
function firstParkedBlocker(b,v,pose){
 const nearby=nearbyParkedCitizens(b,pose);
 if(nearby){
  const index=parkingIndexCache.get(b);
  let first,needsParkingOrder=false;
  for(const cid of nearby){
   if(!b.parked.has(cid)||cid===v.citizenId||parkingIsMoving(cid))continue;
   const slot=index?.indexes.get(cid);
   // A lookup may refresh assignments after a move or in a legacy save.
   // Only the ordered scan may refresh them or break a tie between blockers.
   if(index?.slots!==b.parkingSlots||slot==null||b.parkingSlots[slot]!==cid){
    needsParkingOrder=true;break;
   }
   if(!parkedSlotBlocks(b,slot,pose))continue;
   if(first!==undefined){needsParkingOrder=true;break;}
   first=cid;
  }
  if(!needsParkingOrder)return first;
 }
 for(const cid of b.parked){
  if((nearby&&!nearby.has(cid))||cid===v.citizenId||parkingIsMoving(cid))continue;
  if(parkedSlotBlocks(b,parkingSpace(b,cid),pose))return cid;
 }
}
function lotClear(v,pose,ignoreRoadTraffic=false){
 const b=state.buildings.get(v.lotBuilding);
 for(const other of parkingLotCars(v.lotBuilding)){
  if(other.id===v.id||other.lotBuilding!==v.lotBuilding||!other.lotPath)continue;
  if(overlappingEntranceLeader(v,other))continue;
  const p=parkingPose(other);if(starterLotOverlapAllowed(b,pose,p))continue;
  if(lotCarsOverlap(pose,p)&&!overlappingStarterExitLeader(v,other))return noteParkingBlock(v,'lot_live_vehicle_overlap',{blockerVehicleId:other.id,checkedPose:pose,blockingPose:p,observedPhysical:true});
 }
 // The first/last metres of the driveway are shared with live road traffic.
 // A car leaving or entering the lot must not ignore vehicles on the street.
 if(!ignoreRoadTraffic&&b&&['departing','parking_out'].includes(v.phase)){
  const t=CATALOG[b.key],entrance=lotPoint(b,t.frontageEntranceU??.45,t.plotHeight),exit=lotPoint(b,t.frontageExitU??(t.dualParking?t.parkingExitB:t.plotWidth-.45),t.plotHeight);
  if(v.phase==='parking_out'||Math.min(Math.hypot(pose.x-entrance.x,pose.y-entrance.y),Math.hypot(pose.x-exit.x,pose.y-exit.y))<1.15)
   for(const other of nearbyParkingCars(pose,1.1)){
    if(other.id===v.id||isAirTraffic(other)||!['driving','stuck','parking_out','parking_in','departing'].includes(other.phase))continue;
    if(other.lotBuilding===b.id&&other.lotPath)continue;
    const p=vehiclePosition(other);
    if(p&&Math.hypot(p.x-pose.x,p.y-pose.y)<1.1&&lotCarsOverlap(pose,p,.045))return noteParkingBlock(v,'lot_road_vehicle_overlap',{blockerVehicleId:other.id,checkedPose:pose,blockingPose:p,observedPhysical:true});
   }
 }
 if(b?.parked.size){
  const cid=firstParkedBlocker(b,v,pose);
  if(cid!==undefined){
   const slot=parkingSpace(b,cid);
   return noteParkingBlock(v,'lot_parked_citizen_overlap',{blockerCitizenId:cid,blockerSlot:slot,checkedPose:pose,blockingPose:parkingSlotPose(b,slot),observedPhysical:true});
  }
 }
 return true;
}
// Cache only pure path samples, never admission decisions or live membership.
// Failed bay candidates are rebuilt as new arrays, so compare their values.
const parkingForecasts=new WeakMap();
function parkingForecastPath(v,points,building){
 const type=CATALOG[building?.key],starter=!!type?.starterTier,width=type?.plotWidth,height=type?.plotHeight;
 let memo=parkingForecasts.get(v);
 if(memo&&memo.state===state&&memo.building===building&&memo.x===building?.x&&memo.y===building?.y&&memo.rotation===(building?.rotation||0)&&memo.key===building?.key&&memo.starter===starter&&memo.width===width&&memo.height===height&&memo.phase===v.phase&&memo.citizenId===v.citizenId&&memo.fromId===v.fromId&&memo.toId===v.toId&&memo.lotBuilding===v.lotBuilding&&memo.coordinates.length===points.length*2){
  let same=true;for(let i=0;i<points.length;i++)if(memo.coordinates[i*2]!==points[i].x||memo.coordinates[i*2+1]!==points[i].y||memo.tightParking[i]!==!!points[i].tightParking){same=false;break;}
  if(same)return memo;
 }
 const coordinates=[],tightParking=[];let total=0,first=0;
 for(let i=0;i<points.length;i++){
  coordinates.push(points[i].x,points[i].y);tightParking.push(!!points[i].tightParking);
  if(i){const length=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);total+=length;if(i===1)first=length;}
 }
 memo={state,building,x:building?.x,y:building?.y,rotation:building?.rotation||0,key:building?.key,starter,width,height,phase:v.phase,citizenId:v.citizenId,fromId:v.fromId,toId:v.toId,lotBuilding:v.lotBuilding,coordinates,tightParking,total,mergeLength:first+.7,departure:null,upcoming:null};
 parkingForecasts.set(v,memo);return memo;
}
function parkingForecastSamples(memo,points,kind,distance,limit){
 const cached=memo[kind];if(cached&&cached.distance===distance&&cached.limit===limit)return cached;
 const samples=[],departure=kind==='departure',end=departure?memo.mergeLength:1.5,step=departure ? .12 : .15;
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(let d=0;d<=end;d+=step){
  const at=departure?Math.min(d,limit):Math.max(distance,Math.min(distance+d,limit)),pose=lotPathPose(points,at);samples.push(pose);
  minX=Math.min(minX,pose.x);minY=Math.min(minY,pose.y);maxX=Math.max(maxX,pose.x);maxY=Math.max(maxY,pose.y);
 }
 return memo[kind]={distance,limit,samples,minX,minY,maxX,maxY};
}
// A sample-set is replaced whenever its geometry, progress or queue limit
// changes. Reuse only the pure intersection of two unchanged sets; eligibility,
// membership and the first live blocker are still resolved on every call.
const parkingForecastPairs=new WeakMap();
function parkingForecastOverlap(building,own,theirs){
 let pairs=parkingForecastPairs.get(own);if(!pairs){pairs=new WeakMap();parkingForecastPairs.set(own,pairs);}
 const saved=pairs.get(theirs);if(saved!==undefined)return saved;
 const samples=own.samples,upcoming=theirs.samples;let result=null;
 outer:for(let k=0;k<samples.length;k++)for(let n=0;n<upcoming.length;n++)
  if(!starterLotOverlapAllowed(building,samples[k],upcoming[n])&&lotCarsOverlap(samples[k],upcoming[n],.06)){result={k,n};break outer;}
 pairs.set(theirs,result);return result;
}
function canLeaveParkingSpace(v,points){
 const building=state.buildings.get(v.lotBuilding);
 // Reserve enough room to clear the bay before joining the one-way aisle.
 const memo=parkingForecastPath(v,points,building),ownLimit=starterExitQueueLimit(v,memo.total);
 const own=parkingForecastSamples(memo,points,'departure',0,ownLimit),samples=own.samples;
 for(const other of parkingLotCars(v.lotBuilding)){
  if(other.id===v.id||other.lotBuilding!==v.lotBuilding||!other.lotPath)continue;
  const otherMemo=parkingForecastPath(other,other.lotPath,building),distance=other.lotDistance||0,limit=starterExitQueueLimit(other,otherMemo.total);
  const theirs=parkingForecastSamples(otherMemo,other.lotPath,'upcoming',distance,limit),upcoming=theirs.samples;
  // One block exceeds the collision routine's maximum center distance at .06.
  if(own.maxX+1<theirs.minX||theirs.maxX+1<own.minX||own.maxY+1<theirs.minY||theirs.maxY+1<own.minY)continue;
  const hit=parkingForecastOverlap(building,own,theirs);
  if(hit)return noteParkingBlock(v,'bay_exit_predicted_path_conflict',{blockerVehicleId:other.id,checkedPose:samples[hit.k],blockingPredictedPose:upcoming[hit.n],ownLookahead:hit.k*.12,blockerLookahead:hit.n*.15,forecastOnly:true});
 }return true;
}
function parkingAccess(b){
 const t=CATALOG[b.key],bounds=buildingBounds(b),center=lotPoint(b,t.plotWidth/2,t.plotHeight/2),entry=lotPoint(b,t.frontageEntranceU??.45,t.plotHeight),exit=lotPoint(b,t.frontageExitU??(t.dualParking?t.parkingExitB:t.plotWidth-.45),t.plotHeight),candidates=[];
 for(let y=b.y-1;y<=b.y+bounds.h;y++)for(let x=b.x-1;x<=b.x+bounds.w;x++){
  const side=(b.rotation||0)===0?y===b.y+bounds.h:(b.rotation||0)===1?x===b.x-1:(b.rotation||0)===2?y===b.y-1:x===b.x+bounds.w;
  if(!side||!valid(x,y))continue;const node=owner(id(x,y)),r=state.roads.get(node);if(!r||candidates.some(a=>a.node===node)||junction(node)>=3)continue;
  const [nx,ny]=xy(node),dx=center.x-(nx+.5),dy=center.y-(ny+.5),prev=[],next=[];
  for(const neighbor of r.links){const [px,py]=xy(neighbor),ax=nx-px,ay=ny-py;if(ay*dx-ax*dy>.1)prev.push(neighbor);const ex=px-nx,ey=py-ny;if(ey*dx-ex*dy>.1)next.push(neighbor);}
  if(prev.length&&next.length)candidates.push({node,prev,next,x:nx+.5,y:ny+.5});
 }
 const choose=(p,other)=>candidates.filter(a=>a.node!==other).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
 const a=choose(entry);if(!a)return [];
 const tangent=(p,a)=>(b.rotation||0)%2?Math.abs(p.y-a.y):Math.abs(p.x-a.x);
 if(tangent(entry,a)>1.1)return [];
 if(t.dualParking){
  const pa=lotPoint(b,t.parkingExitA,t.plotHeight),pb=lotPoint(b,t.parkingExitB,t.plotHeight);
  const first=candidates.filter(c=>c.node!==a.node).sort((x,y)=>Math.hypot(x.x-pa.x,x.y-pa.y)-Math.hypot(y.x-pa.x,y.y-pa.y))[0];
  const second=candidates.filter(c=>c.node!==a.node&&c.node!==first?.node).sort((x,y)=>Math.hypot(x.x-pb.x,x.y-pb.y)-Math.hypot(y.x-pb.x,y.y-pb.y))[0];
  if(!first||!second||tangent(pa,first)>1.1||tangent(pb,second)>1.1)return [];
  return [{...a,entry:true,exit:false},{...first,entry:false,exit:true,zone:'A'},{...second,entry:false,exit:true,zone:'B'}];
 }
 const z=choose(exit,a.node);if(!z||tangent(exit,z)>1.1)return [];
 return [{...a,entry:true,exit:false},{...z,entry:false,exit:true}];
}
// One road-free grid cell beside both sides of every building parcel.
// Rotation changes which parcel edges are sides; the front stays unrestricted.
const HOME_SIDE_CLEARANCE_BLOCKS=1;
const HOME_SIDE_CLEARANCE_ERROR='เว้นระยะจากอาคาร 1 ช่อง';
function homeSideClearanceCells(b){
 const {w,h}=buildingBounds(b),cells=[];
 for(let gap=1;gap<=HOME_SIDE_CLEARANCE_BLOCKS;gap++){
  // The frontage row is exempt: the entrance street is intentionally allowed
  // to run across both front corners, including its paved lip.
  if((b.rotation||0)%2===0){
   for(let y=b.y;y<b.y+h;y++){
    if(y===((b.rotation||0)===0?b.y+h-1:b.y))continue;
    for(const x of [b.x-gap,b.x+w-1+gap])if(valid(x,y))cells.push(id(x,y));
   }
  }else{
   for(let x=b.x;x<b.x+w;x++){
    if(x===((b.rotation||0)===1?b.x:b.x+w-1))continue;
    for(const y of [b.y-gap,b.y+h-1+gap])if(valid(x,y))cells.push(id(x,y));
   }
  }
 }
 return cells;
}
// One entire empty tile around each building parcel, including corners.
// Existing saves are never relocated: this check runs only on new placements
// and explicit building moves, not during load or footprint reconstruction.
const BUILDING_SPACING_ERROR='สิ่งปลูกสร้างต้องเว้นระยะห่างกันอย่างน้อย 1 ช่องค่ะ';
function buildingTooClose(b,ignoreId=null){
 const {w,h}=buildingBounds(b);
 for(let yy=b.y-1;yy<=b.y+h;yy++)for(let xx=b.x-1;xx<=b.x+w;xx++){
  if(xx>=b.x&&xx<b.x+w&&yy>=b.y&&yy<b.y+h)continue;
  if(!valid(xx,yy))continue;
  const other=state.buildGrid[id(xx,yy)];
  if(other>=0&&other!==ignoreId)return true;
 }
 return false;
}
// Reserve the junction surface and the immediately opposite roadside strips.
// A parcel at a diagonal corner remains legal if it does not meet the cross.
const BUILDING_JUNCTION_ERROR='ห้ามสร้างอาคารตรงทางแยกหรือฝั่งตรงข้ามแยกค่ะ';
const ROAD_BUILDING_JUNCTION_ERROR='เชื่อมถนนไม่ได้ · มีอาคารอยู่ตรงทางแยกหรือฝั่งตรงข้ามค่ะ';
const BUILDING_JUNCTION_REACH=3; // largest clearance width is four grid cells, plus one roadside cell
function junctionBuildingCells(node,kind,links,kindAt){
 if(new Set([...links].map(n=>dir(node,n))).size<3)return [];
 const [x,y]=xy(node),width=Math.max(roadClearanceWidth(ROADS[kind]),...[...links].map(n=>roadClearanceWidth(ROADS[kindAt(n)||kind]))),lo=Math.floor(width/2),hi=width-lo-1;
 const cells=[];
 for(let dy=-lo-1;dy<=hi+1;dy++)for(let dx=-lo-1;dx<=hi+1;dx++){
  // Do not reserve the four diagonal corner cells outside the road surface.
  if((dx<-lo||dx>hi)&&(dy<-lo||dy>hi))continue;
  if(valid(x+dx,y+dy))cells.push(id(x+dx,y+dy));
 }
 return cells;
}
function buildingMeetsJunction(b){
 if(!CATALOG[b.key])return false;
 const {w,h}=buildingBounds(b),kindAt=n=>state.roads.get(n)?.type;
 for(let yy=Math.max(0,b.y-BUILDING_JUNCTION_REACH);yy<Math.min(H,b.y+h+BUILDING_JUNCTION_REACH);yy++)for(let xx=Math.max(0,b.x-BUILDING_JUNCTION_REACH);xx<Math.min(W,b.x+w+BUILDING_JUNCTION_REACH);xx++){
  const node=id(xx,yy),r=state.roads.get(node);if(!r||r.links.size<3)continue;
  for(const tile of junctionBuildingCells(node,r.type,r.links,kindAt)){
   const [tx,ty]=xy(tile);if(tx>=b.x&&tx<b.x+w&&ty>=b.y&&ty<b.y+h)return true;
  }
 }
 return false;
}
function checkParkingBuilding(key,x,y,ignoreId=null,preferredRotation=null){
 const t=CATALOG[key];if(!t||(!ignoreId&&t.kind==='civic'))return{error:'นำอาคารบริการประชาชนออกจากระบบสร้างแล้วค่ะ'};if(!ignoreId&&['home_small','home_medium'].includes(key))return{error:'อาคารบ้านรุ่นนี้หยุดให้สร้างแล้วค่ะ'};
 const quota=buildingQuotaStatus(key);if(ignoreId==null&&quota.locked)return{error:quota.message};
 if(!ignoreId&&buildingBuildCost(key)>0&&(state.money<0||state.money-buildingBuildCost(key)< -10000))return{error:'งบประมาณไม่พอสำหรับอาคารนี้ค่ะ'};
 let error='วางด้านทางเข้าออกของลานจอดให้ชิดถนนที่ยาวพอค่ะ';
 for(const rotation of preferredRotation==null?[0,1,2,3]:[preferredRotation]){
  const b={key,x,y,rotation},bounds=buildingBounds(b);if(!valid(x,y)||!valid(x+bounds.w-1,y+bounds.h-1)){error='พื้นที่อาคารและลานจอดต้องอยู่ในแผนที่ค่ะ';continue;}
  if(!mapCanBuildRect(x,y,bounds.w,bounds.h)){error=MAP_SHEET_LOCK_MESSAGE;continue;}
  let inSea=false;for(let yy=y;yy<y+bounds.h&&!inSea;yy++)for(let xx=x;xx<x+bounds.w;xx++)if(isPhuketWaterTile(xx,yy)){inSea=true;break;}if(inSea){error='พื้นที่ในทะเลสร้างไม่ได้ค่ะ · สร้างเฉพาะบนเกาะภูเก็ตนะคะ';continue;}let blocked=false;for(let yy=y;yy<y+bounds.h&&!blocked;yy++)for(let xx=x;xx<x+bounds.w;xx++){const i=id(xx,yy);if(state.footprint[i]>=0||(state.buildGrid[i]>=0&&state.buildGrid[i]!==ignoreId)){blocked=true;break;}}
  if(blocked){error='พื้นที่อาคารและลานจอดทับถนนหรือสิ่งปลูกสร้างค่ะ';continue;}
  if(buildingMeetsJunction(b)){error=BUILDING_JUNCTION_ERROR;continue;}
  if(buildingTooClose(b,ignoreId)){error=BUILDING_SPACING_ERROR;continue;}
  if(homeSideClearanceCells(b).some(i=>state.homeSideRoadFootprint?.[i])){error=HOME_SIDE_CLEARANCE_ERROR;continue;}
  const access=parkingAccess(b);if(access.length)return{access,rotation,bounds};
 }
 return{error};
}
function markBuildingPlot(b,value){const {w,h}=buildingBounds(b);for(let yy=b.y;yy<b.y+h;yy++)for(let xx=b.x;xx<b.x+w;xx++)state.buildGrid[id(xx,yy)]=value;}
// Rebuild occupied plots from authoritative building positions after edits.
function rebuildBuildingGrid(){state.buildGrid.fill(-1);for(const b of state.buildings.values())if(CATALOG[b.key])markBuildingPlot(b,b.id);buildingPlacementCache=null;roadPreviewCache=null;}

// Parking exit arbitration: normal movement never ghosts. A recovery permit
// ignores exactly one mutually blocking parking car, never other road cars.
const PARKING_MERGE_RULES={priorityAfter:3,deadlockAfter:2,exitClearance:1.05};
let parkingMerges=[];
let parkingClaimMap=new Map(),parkingGateByVehicle=new Map();
// A pair tracker is deliberately separate from traffic incidents: a known
// opposite-driveway bug should not cancel either citizen's mission.
const OPPOSITE_EXIT_RESCUE_MINUTES=6;
let oppositeExitPairSince=new Map();
function oppositeSmallRoadExit(a,b){
 if(!a?.fromId||!b?.fromId||a.fromId===b.fromId||isAirTraffic(a)||isAirTraffic(b))return false;
 const aa=state.buildings.get(a.fromId),bb=state.buildings.get(b.fromId);
 if(!aa||!bb||((aa.rotation||0)+2)%4!==(bb.rotation||0))return false;
 const an=a.path?.[0],bn=b.path?.[0];
 if(state.roads.get(an)?.type!=='small'||state.roads.get(bn)?.type!=='small')return false;
 const [ax,ay]=xy(an),[bx,by]=xy(bn);
 // Both driveways face the same narrow road segment, not distant junctions.
 return (aa.rotation||0)%2===0?Math.abs(ay-by)<=1&&Math.abs(ax-bx)<=3
  :Math.abs(ax-bx)<=1&&Math.abs(ay-by)<=3;
}
function activeOppositeExit(v){
 // lotReady belongs to the earlier bay-to-exit step and is cleared when the
 // road corridor starts. Its actual path, not that old flag, marks an exit.
 return !!v&&((v.phase==='parking_out'&&v.lotPath?.length>1&&v.path?.length>1)
  ||(v.phase==='departing'&&v.lotReady&&!!v.lotPath)
  ||(v.phase==='driving'&&v.mergeExitActive));
}
function oppositeExitNextPose(v,step=.42){
 if(v.lotPath)return lotPathPose(v.lotPath,Math.min(lotPathLength(v.lotPath),(v.lotDistance||0)+step));
 const plan=motionPlan(v);
 return positionOnMotion(plan,Math.min(plan.total,motionDistance(v,plan)+step));
}
function oppositeExitPhysicalLock(a,b,pa,pb){
 if(Math.hypot(pa.x-pb.x,pa.y-pb.y)>1.65)return false;
 const forwardA=oppositeExitNextPose(a),forwardB=oppositeExitNextPose(b);
 const reciprocal=lotCarsOverlap(forwardA,pb,.10)&&lotCarsOverlap(forwardB,pa,.10);
 const recorded=a.lastPhysicalBlock?.ownerId===b.id&&b.lastPhysicalBlock?.ownerId===a.id
  &&state.time-(a.lastPhysicalBlock?.gameTime??-Infinity)<=1
  &&state.time-(b.lastPhysicalBlock?.gameTime??-Infinity)<=1;
 // A near stationary pair with mutually blocked forward sweeps is distinct
 // from independent queues behind a red light.
 return reciprocal||recorded;
}
function oppositeExitAdmissionBlocker(v){
 for(const other of state.vehicles.values()){
  if(other.id===v.id||!activeOppositeExit(other)||!oppositeSmallRoadExit(v,other))continue;
  if(other.phase==='driving'||other.mergeCommitted||other.id<v.id)return other;
 }
 return null;
}
function clearOppositeExitVehicleClaims(v){
 grandSignalRelease(v);
 release(v);
 for(const [key,ownerId]of state.occ)if(ownerId===v.id)state.occ.delete(key);
 for(const [key,claim]of state.reservations){
  if(claim.passes){
   claim.passes=claim.passes.filter(p=>p.id!==v.id);
   if(!claim.passes.length)state.reservations.delete(key);
   else if(claim.id===v.id){claim.id=claim.passes[0].id;claim.until=Math.max(...claim.passes.map(p=>p.until||0));}
  }else if(claim.id===v.id)state.reservations.delete(key);
 }
 for(const other of state.vehicles.values())if(other.id!==v.id){
  if(other.mergeEscapeId===v.id)other.mergeEscapeId=null;
  if(other.parkingEscapeFor===v.id)other.parkingEscapeFor=null;
  if(Array.isArray(other.mergeAdmitted))other.mergeAdmitted=other.mergeAdmitted.filter(id=>id!==v.id);
 }
}
function returnOppositeExitCarToLot(v,delay){
 const origin=state.buildings.get(v.fromId),citizen=state.citizens.get(v.citizenId);
 if(!origin||!citizen)return respawnVehicle(v,'opposite_exit_no_origin');
 // Do not erase an active trip or turn a simulation deadlock into a failed mission.
 // If the bay was refilled after this car left, preserve its trip via the
 // established gate-recovery path rather than overwriting another parked car.
 if(parkingSpace(origin,citizen.id,true)<0)return respawnVehicle(v,'opposite_exit_lot_full');
 const heldSince=Number.isFinite(v.lastMovedAt)?v.lastMovedAt:state.time;
 const compensation=Math.max(OPPOSITE_EXIT_RESCUE_MINUTES,state.time-heldSince)+delay;
 clearOppositeExitVehicleClaims(v);
 origin.parked.add(citizen.id);
 if(!origin.queue.includes(v.id))origin.queue.push(v.id);
 v.phase='departing';v.lotPath=null;v.lotDistance=0;v.lotBuilding=null;v.lotReady=false;
 v.grandCrossing=null;v.mergeCommitted=false;v.mergeExitActive=false;v.mergeGhostUntil=null;
 v.mergeEscapeId=null;v.parkingEscapeFor=null;v.mergeAdmitted=null;v.mergeDrainStarted=false;
 v.mergeBlockRoad=null;v.mergeBlockSeconds=0;v.mergeLastPose=null;v.mergeWaitSeconds=0;
 v.mergePolicy=2;v.heldPose=null;v.motionStartPose=null;v.motionSeedLane=null;
 v.pos=0;v.progress=0;v.speed=0;v.wait=0;v.lastMovedAt=state.time;
 v.retryAt=state.time+delay;v.oppositeExitRetryAt=state.time+delay;
 v.departureRouteVersion=-1;v.nextDepartureRouteRetry=state.time+delay;
 v.departureNoRoute=false;setRouteMissing(v,false);
 v.stopReason='กู้รถทางออกฝั่งตรงข้าม · รอลองออกใหม่';
 v.oppositeExitRescues=(v.oppositeExitRescues||0)+1;
 if(Number.isFinite(v.deadline))v.deadline+=compensation;
 if(v.life&&citizen.lifeRun?.day===v.life.day&&citizen.lifeRun.token===v.life.token){
  const step=citizen.lifeRun.plan?.steps?.[v.life.index];
  if(step&&Number.isFinite(step.actualDeadline))step.actualDeadline+=compensation;
 }
 citizen.locationId=origin.id;citizen.location=CATALOG[origin.key].kind;
 citizen.state='รอออกเดินทางใหม่หลังแก้รถติด';
 updateTrafficSpatial(v);
 return true;
}
function rescueOppositeExitPairs(){
 const ready=[];
 for(const v of state.vehicles.values()){
  if(activeOppositeExit(v)&&state.time-(v.lastMovedAt??state.time)>.3)ready.push(v);
 }
 if(ready.length<2){
  if(oppositeExitPairSince.size)oppositeExitPairSince.clear();
  return 0;
 }
 const zones=new Map(),still=new Set(),rescues=[];
 for(const v of ready){
  const p=vehiclePosition(v);if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  const cx=Math.floor(p.x/2),cy=Math.floor(p.y/2);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   for(const entry of zones.get((cx+dx)+':'+(cy+dy))||[]){
    const other=entry.v;
    if(!oppositeSmallRoadExit(v,other)||!oppositeExitPhysicalLock(v,other,p,entry.p))continue;
    const pair=[v.id,other.id].sort((a,b)=>a-b),key=pair.join(':');
    still.add(key);
    if(!oppositeExitPairSince.has(key))oppositeExitPairSince.set(key,state.time);
    if(state.time-oppositeExitPairSince.get(key)>=OPPOSITE_EXIT_RESCUE_MINUTES)
     rescues.push({key,pair});
   }
  }
  const bucket=cx+':'+cy;if(!zones.has(bucket))zones.set(bucket,[]);
  zones.get(bucket).push({v,p});
 }
 for(const key of oppositeExitPairSince.keys())if(!still.has(key))oppositeExitPairSince.delete(key);
 const recovered=new Set();
 for(const {key,pair}of rescues){
  if(pair.some(id=>recovered.has(id)))continue;
  const [a,b]=pair.map(id=>state.vehicles.get(id));
  if(!a||!b)continue;
  // Earlier ID gets first entry attempt; the other waits for road clearance.
  if(returnOppositeExitCarToLot(a,2)&&returnOppositeExitCarToLot(b,8)){
   recovered.add(a.id);recovered.add(b.id);
   addNews('กู้รถติดตายคู่หน้าทางออกถนนเล็ก 2 คัน · ไม่หักภารกิจ');
  }
  oppositeExitPairSince.delete(key);
 }
 return recovered.size;
}
function parkingEscapePair(road,otherId){
 const parked=state.vehicles.get(otherId);
 return !!parked&&road.parkingEscapeFor===otherId&&parked.mergeEscapeId===road.id;
}
// Cache only immutable road geometry; keep all live lot samples and collision decisions.
const mergeRoadSampleCache=new WeakMap();
function mergeSamples(v){
 const points=[];
 if(v.lotPath){const len=lotPathLength(v.lotPath);for(let s=v.lotDistance||0;s<len;s+=.12)points.push(lotPathPose(v.lotPath,s));points.push(lotPathPose(v.lotPath,len));}
 const plan=motionPlan(v),end=Math.min(plan.total,PARKING_MERGE_RULES.exitClearance);
 let cached=mergeRoadSampleCache.get(plan);
 if(!cached||cached.end!==end){
  const samples=[];for(let s=0;s<end;s+=.12)samples.push(positionOnMotion(plan,s));
  samples.push(positionOnMotion(plan,end));cached={end,samples};mergeRoadSampleCache.set(plan,cached);
 }
 return points.length?points.concat(cached.samples):cached.samples;
}
const mergeSampleBounds=new WeakMap();
function mergeBounds(samples){
 let b=mergeSampleBounds.get(samples);if(b)return b;
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const p of samples){if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return null;minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}
 if(!samples.length)return null;
 b={minX,minY,maxX,maxY};mergeSampleBounds.set(samples,b);return b;
}
function mergeTouches(samples,pose){
 if(!pose)return false;
 const b=mergeBounds(samples);
 if(b&&(pose.x<b.minX-1||pose.x>b.maxX+1||pose.y<b.minY-1||pose.y>b.maxY+1))return false;
 return samples.some(p=>lotCarsOverlap(p,pose,.07));
}
function mergeRoadKeys(v){
 const plan=motionPlan(v),keys=[];
 // Protect only the immediate driveway entry. Never reserve a downstream
 // signalized junction: a car queued behind the road leader must not lock it.
 for(let k=0;k<v.path.length&&(k===0||plan.nodes[k]<PARKING_MERGE_RULES.exitClearance);k++){
  const node=v.path[k];
  if(junction(node)>=3)break;
  keys.push(occKey(node,motionDirection(v.path,k),plannedLane(v,k)));
 }
 return keys;
}
function firstParkingClaimBlocker(key,v){
 const gates=parkingClaimMap.get(key);if(!gates)return undefined;
 // The diagnostic's first blocker must be in the exact sorted gate order.
 let first;
 for(const g of gates)if(g.v.id!==v.id&&g.v.mergeCommitted&&!parkingEscapePair(v,g.v.id)){
  if(!first||(g.order??Infinity)<(first.order??Infinity))first=g;
 }
 return first;
}
function parkingClaimed(key,vid){
 const gates=parkingClaimMap.get(key);
 if(!gates)return false;
 const road=state.vehicles.get(vid)||{};
 for(let i=0;i<gates.length;i++){
  const g=gates[i];
  if(g.v.id!==vid&&g.v.mergeCommitted&&!parkingEscapePair(road,g.v.id))return true;
 }
 return false;
}
function parkingRoadLimit(v,plan,s,lookahead){
 let limit=Infinity,current=null,poses=null;
 const end=Math.min(plan.total,s+lookahead);
 for(const gate of parkingMerges){
  const p=gate.v;
  if(p.id===v.id||!gate.priority||parkingEscapePair(v,p.id)||gate.admitted.includes(v.id))continue;
  // Same samples, same gate order and live admission rules. Only memoize pure
  // route poses for this synchronous call, never a collision or admission result.
  current??=positionOnMotion(plan,s);
  if(mergeTouches(gate.samples,current))continue;
  let i=0;
  poses??=[];
  for(let n=s+.08;n<=end+.079;n+=.08,i++){
   const at=Math.min(n,end);
   const pose=poses[i]??(poses[i]=positionOnMotion(plan,at));
   if(mergeTouches(gate.samples,pose)){limit=Math.min(limit,Math.max(s,at-.12));break;}
  }
 }
 return limit;
}
function prepareParkingMerges(dt){
 parkingMerges=[];
 parkingClaimMap.clear();parkingGateByVehicle.clear();
 for(const v of state.vehicles.values()){
  // Drop the old blanket ghost exception, including in existing saves.
  if(v.phase==='driving'&&v.mergeGhostUntil!=null)v.mergeExitActive=true;
  v.mergeGhostUntil=null;
  if(v.phase!=='parking_out'&&!(v.phase==='driving'&&v.mergeExitActive)){
   v.mergeEscapeId=null;v.mergeExitActive=false;v.mergeCommitted=false;continue;
  }
  if(v.phase==='driving'&&(isAirTraffic(v)||motionDistance(v)>=Math.min(motionPlan(v).total,PARKING_MERGE_RULES.exitClearance))){
   v.mergeExitActive=false;v.mergeCommitted=false;v.mergeEscapeId=null;v.mergeAdmitted=[];continue;
  }
  if(v.mergePolicy!==2){v.mergePolicy=2;v.mergeCommitted=!!(v.lotDistance>0||v.phase==='driving');v.mergeWaitSeconds=0;v.mergeAdmitted=null;}
  v.mergeWaitSeconds=(v.mergeWaitSeconds||0)+dt;
  const samples=mergeSamples(v),priority=v.mergeCommitted||v.mergeWaitSeconds>=PARKING_MERGE_RULES.priorityAfter;
  if(priority&&!v.mergeDrainStarted){
   v.mergeDrainStarted=true;
   const bounds=mergeBounds(samples);
   const nearby=bounds?parkingCarsInBounds(bounds.minX-1,bounds.minY-1,bounds.maxX+1,bounds.maxY+1):state.vehicles.values();
   v.mergeAdmitted=[];
   for(const o of nearby)if(o.id!==v.id&&['driving','stuck','parking_in'].includes(o.phase)&&mergeTouches(samples,vehiclePosition(o)))v.mergeAdmitted.push(o.id);
  }
  v.mergeAdmitted=(v.mergeAdmitted||[]).filter(id=>{const o=state.vehicles.get(id);return o&&mergeTouches(samples,vehiclePosition(o));});
  const keys=mergeRoadKeys(v);
  const gate={v,samples,priority,admitted:v.mergeAdmitted,keys};
  parkingMerges.push(gate);
  parkingGateByVehicle.set(v,gate);
  for(const key of gate.keys){let list=parkingClaimMap.get(key);if(!list){list=[];parkingClaimMap.set(key,list);}list.push(gate);}
 }
 // Resolve overlapping driveways deterministically: older request first.
 parkingMerges.sort((a,b)=>(b.v.mergeWaitSeconds||0)-(a.v.mergeWaitSeconds||0)||a.v.id-b.v.id);
 for(let i=0;i<parkingMerges.length;i++)parkingMerges[i].order=i;
 for(const gate of parkingMerges){
  const v=gate.v;
  if(v.mergeEscapeId){
   const road=state.vehicles.get(v.mergeEscapeId);
   if(!road||road.phase!=='driving'||!mergeTouches(gate.samples,vehiclePosition(road))){
    if(road)road.parkingEscapeFor=null;
    v.mergeEscapeId=null;v.mergeBlockSeconds=0;
   }else{road.parkingEscapeFor=v.id;continue;}
  }
  const pose=vehiclePosition(v),previous=v.mergeLastPose;
  v.mergeLastPose={x:pose.x,y:pose.y};
  if(!previous||Math.hypot(previous.x-pose.x,previous.y-pose.y)>.001){v.mergeBlockSeconds=0;v.mergeBlockRoad=null;continue;}
  const candidate=[...nearbyParkingCars(pose,2)].find(road=>{
   if(road.id===v.id||isAirTraffic(road)||road.phase!=='driving'||road.mergeExitActive||road.parkingEscapeFor||(road.speed||0)>.05)return false;
   const plan=motionPlan(road),s=motionDistance(road,plan);
   // Both vehicles' immediate forward footprints must block one another.
   const blockedByParking=[0,.12,.28,.48].some(d=>capsulesOverlap(positionOnMotion(plan,Math.min(plan.total,s+d)),pose));
   const next=v.lotPath?lotPathPose(v.lotPath,Math.min(lotPathLength(v.lotPath),(v.lotDistance||0)+.12)):positionOnMotion(motionPlan(v),Math.min(motionPlan(v).total,motionDistance(v)+.12));
   return blockedByParking&&lotCarsOverlap(next,vehiclePosition(road),.07);
  });
  if(!candidate){v.mergeBlockSeconds=0;v.mergeBlockRoad=null;continue;}
  if(v.mergeBlockRoad!==candidate.id){v.mergeBlockRoad=candidate.id;v.mergeBlockSeconds=0;}
  v.mergeBlockSeconds=(v.mergeBlockSeconds||0)+dt;
  if(v.mergeBlockSeconds<PARKING_MERGE_RULES.deadlockAfter)continue;
  // Merely waiting at a red light or behind another car is not a mutual lock.
  candidate.parkingEscapeFor=v.id;v.mergeEscapeId=candidate.id;
  const plan=motionPlan(candidate),s=motionDistance(candidate,plan),barrier=motionBarrier(candidate,plan,s,.15);
  if(barrier.limit<=s+.05){candidate.parkingEscapeFor=null;v.mergeEscapeId=null;continue;}
  gate.priority=true;
  if(!gate.admitted.includes(candidate.id))gate.admitted.push(candidate.id);
 }
 for(const road of state.vehicles.values())if(road.parkingEscapeFor&&!parkingEscapePair(road,road.parkingEscapeFor))road.parkingEscapeFor=null;
}
// Driveway admission now checks only the single road tile immediately ahead.
// Parking aisle collisions remain governed by advanceLot/lotClear as each car moves.
function canCommitParkingMerge(v){
 const b=state.buildings.get(v.fromId);
 if(CATALOG[b?.key]?.starterTier){const ahead=starterExitQueue(b)[0];if(ahead&&ahead!==v)return noteParkingBlock(v,'starter_exit_queue',{blockerVehicleId:ahead.id});}
 const opposite=oppositeExitAdmissionBlocker(v);
 if(opposite)return noteParkingBlock(v,'opposite_small_road_exit_priority',{blockerVehicleId:opposite.id});
 const own=parkingGateByVehicle.get(v);
 if(!own)return noteParkingBlock(v,'merge_claim_missing',{mergeCommitted:!!v.mergeCommitted});
 if(!parkingMergeClear(v))return false;
 v.mergeCommitted=true;own.priority=true;return true;
}
function parkingMergeClear(v){
 if(!v.lotPath||!v.path?.[1])return noteParkingBlock(v,'merge_missing_path',{pathLength:v.path?.length??0});
 const node=v.path[0],d=motionDirection(v.path,0),lane=plannedLane(v,0);
 if(!cellAvailable(node,d,lane,v.id))return noteParkingBlock(v,'merge_road_cell_unavailable',{roadNode:node,roadDirection:d,roadLane:lane,roadAdmission:bugCaptureEnabled?explainRoadTraversal(v,0):null});
 // Only check the physical merge point of that same tile, not the whole driveway or road ahead.
 const entry=positionOnMotion(motionPlan(v),0);
 for(const other of nearbyParkingCars(entry,.85)){
  if(other.id===v.id||isAirTraffic(other)||!['driving','stuck','parking_out','parking_in'].includes(other.phase))continue;
  const p=vehiclePosition(other);
  if(p&&Math.hypot(p.x-entry.x,p.y-entry.y)<.85&&lotCarsOverlap(entry,p,.04))return noteParkingBlock(v,'merge_live_vehicle_overlap',{blockerVehicleId:other.id,checkedPose:entry,blockingPose:p,observedPhysical:true});
 }
 return true;
}
// A real signal at the crossing of the rear-bank exit spine and the front
// parking aisle. Grant a single vehicle the junction until its rear bumper
// clears it, then prefer the waiting opposite approach. This uses game
// vehicle positions, not an animated light that can disagree with movement.
// A proper internal signalized T-junction at the RIGHT driveway of the two
// grand-home parking banks. A single crossing token covers the entire turn;
// vehicles wait on independent physical stop lines, never in the crossing.
// Queue priority is demand-actuated and alternates whenever both approaches
// have a car ready. The signal is intentionally independent of city roads.
function grandSignalMayCross(v){
 const crossing=v.grandCrossing,b=state.buildings.get(v.lotBuilding);
 if(!crossing||!b||!CATALOG[b.key]?.stackedParking||crossing.cleared)return true;
 const control=b.grandSignal||(b.grandSignal={green:'front',holder:null,lastServed:null});
 if(crossing.granted)return control.holder===v.id;
 if(control.holder!=null){
  const holder=state.vehicles.get(control.holder);
  if(holder?.lotBuilding===b.id&&holder.grandCrossing?.granted&&!holder.grandCrossing.cleared)return noteParkingBlock(v,'internal_crossing_held',{blockerVehicleId:holder.id,heldBySignal:true});
  control.holder=null; // Discard stale reservations recovered from old saves.
 }
 const ready=car=>car.lotBuilding===b.id&&car.phase==='departing'&&car.lotPath&&
  car.grandCrossing&&!car.grandCrossing.cleared&&!car.grandCrossing.granted&&
  (car.lotDistance||0)>=car.grandCrossing.stopAt-.10;
 const waiting=[...parkingLotCars(b.id)].filter(car=>ready(car));
 const towerQueue=['home_mahanakhon','home_mahanakhon_compact'].includes(b.key);
 const queueOrder=(a,b)=>(towerQueue?(a.grandCrossing.crossingAt-(a.lotDistance||0))-
  (b.grandCrossing.crossingAt-(b.lotDistance||0)):0)||a.id-b.id;
 const front=waiting.filter(car=>car.grandCrossing.approach==='front').sort(queueOrder);
 const rear=waiting.filter(car=>car.grandCrossing.approach==='rear').sort(queueOrder);
 // Only the first waiting vehicle from a direction may enter the crossing.
 const own=crossing.approach==='rear'?rear:front;
 if(own[0]&&own[0].id!==v.id)return noteParkingBlock(v,'internal_crossing_queue_priority',{blockerVehicleId:own[0].id,approach:crossing.approach});
 const opposite=crossing.approach==='rear'?front:rear;
 // When both queues are real and not moving, yield to the opposite approach
 // that missed the preceding green; if opposite cannot reach the stop line
 // it is NOT allowed to force this approach to wait forever.
 if(opposite.length&&control.lastServed===crossing.approach){
  control.green=opposite[0].grandCrossing.approach;
  return noteParkingBlock(v,'internal_crossing_alternate_priority',{blockerVehicleId:opposite[0].id,approach:crossing.approach});
 }
 // Protect the exit spine and actual junction footprint. Opposing vehicles
 // stopped BEFORE their respective setback are not an artificial conflict.
 for(const other of parkingLotCars(b.id)){
  if(other.id===v.id||other.lotBuilding!==b.id||!other.lotPath)continue;
  const their=parkingPose(other);
  if(!their)continue;
  const otherCrossing=other.grandCrossing;
  if(otherCrossing&&!otherCrossing.granted&&!otherCrossing.cleared&&
     (other.lotDistance||0)<=otherCrossing.stopAt+.06)continue;
  for(const d of [crossing.crossingAt,crossing.clearAt,crossing.clearAt+.18]){
   const our=lotPathPose(v.lotPath,Math.min(lotPathLength(v.lotPath),d));
   if(lotCarsOverlap(our,their,.06))return noteParkingBlock(v,'internal_crossing_live_overlap',{blockerVehicleId:other.id,checkedPose:our,blockingPose:their,observedPhysical:true});
  }
 }
 crossing.granted=true;control.holder=v.id;
 control.green=crossing.approach;
 return true;
}
function grandSignalRelease(v){
 const crossing=v.grandCrossing;if(!crossing||crossing.cleared)return;
 const b=state.buildings.get(v.lotBuilding);
 if(b?.grandSignal?.holder===v.id){
  b.grandSignal.holder=null;
  b.grandSignal.lastServed=crossing.approach;
  b.grandSignal.green=crossing.approach==='front'?'rear':'front';
 }
 crossing.cleared=true;crossing.granted=false;
}
function advanceLot(v,dt,maxDistance=Infinity,ignoreRoadTraffic=false){
 const total=lotPathLength(v.lotPath),queueLimit=starterExitQueueLimit(v,total),target=Math.min(total,maxDistance,queueLimit,(v.lotDistance||0)+LOT_SPEED*dt);let distance=v.lotDistance||0;
 // Small swept steps also protect queues when the game runs at high speed.
 while(distance<target-1e-8){
  const next=Math.min(target,distance+.04),crossing=v.grandCrossing;
  if(crossing&&!crossing.cleared&&next>=crossing.stopAt-1e-6&&!crossing.granted){
   if(!grandSignalMayCross(v)){v.stopReason='รอไฟแดงตรงแยกภายในบ้านใหญ่';break;}
  }
  if(crossing?.granted&&!crossing.cleared&&!grandSignalMayCross(v)){
   v.stopReason='รอแยกภายในว่าง';break;
  }
  if(!lotClear(v,lotPathPose(v.lotPath,next),ignoreRoadTraffic)){v.stopReason='รอรถข้างหน้าในลานจอด';break;}
  distance=next;v.lastMovedAt=state.time;
  if(crossing?.granted&&!crossing.cleared&&distance>=crossing.clearAt)grandSignalRelease(v);
 }
 if(queueLimit<total&&distance>=queueLimit-1e-7)v.stopReason='รอคิวทางออกจากลานจอด';
 v.lotDistance=distance;return distance>=total-1e-7&&queueLimit>=total;
}
function parkingBankBusy(b,index,arriving,requester=null){
 // A single continuous eastbound aisle carries inbound and outbound traffic.
 // Never lock the entire 100+ car strip for an opposing car in a distant bay.
 // Swept footprint collision checks in lotClear/canLeaveParkingSpace serialize
 // merges locally at the exact physical conflict, without cross-bank deadlocks.
 const target=lotSlots(b)[index];
 if(!target)return false;
 if(CATALOG[b.key]?.starterTier)return false;
 if(b.key==='home_mahanakhon'||b.key==='home_mahanakhon_compact'){
  // The compact court must not lock a whole row just because another car
  // was ASSIGNED a neighbouring bay. Check its ACTUAL current position:
  // departed cars may already be metres away on the exit connector.
  // Continuous swept collisions remain enforced by lotClear and
  // canLeaveParkingSpace, including against stationary parked residents.
  const bay=parkingSlotPose(b,index);
  for(const other of parkingLotCars(b.id)){
   if(other.id===requester?.id||!other.lotPath)continue;
   const moving=parkingPose(other);
   if(moving&&lotCarsOverlap(bay,moving,.09)){
   if(requester)noteParkingBlock(requester,arriving?'arrival_live_bay_busy':'departure_live_bay_busy',
    {blockerVehicleId:other.id,requestedSlot:index,observedPhysical:true});
   return true;
  }
  }
  return false;
 }
 for(const other of parkingLotCars(b.id)){
  if(!other.lotPath||other.lotBuilding!==b.id)continue;
  const otherIndex=b.parkingSlots?.indexOf(other.citizenId)??-1;
  if(otherIndex<0)continue;
  const occupied=lotSlots(b)[otherIndex];
  if(occupied&&(!(CATALOG[b.key].dualParking||CATALOG[b.key].stackedParking)||occupied.zone===target.zone)&&Math.abs(occupied.u-target.u)<.45&&occupied.index!==index){if(requester)noteParkingBlock(requester,arriving?'arrival_bank_busy':'departure_bank_busy',{blockerVehicleId:other.id,requestedSlot:index,blockerSlot:otherIndex,requestedZone:target.zone,blockerZone:occupied.zone});return true;}
 }
 return false;
}
function prepareLotDeparture(v,dt){
 if((v.oppositeExitRetryAt||0)>state.time){v.stopReason='รออีกฝั่งออกก่อนหลังการกู้รถ';return false;}
 const b=state.buildings.get(v.fromId);if(!b){traceDeparture(v,'origin_building_missing');return true;}
 if(v.lotReady){if(CATALOG[b.key]?.starterTier&&starterExitQueue(b)[0]!==v){v.stopReason='รอคิวทางออกจากลานจอด';return false;}return true;}
 if(!v.lotPath){
  // Independent starter bays may move together; the exit queue in advanceLot
  // keeps a full car gap before they reach the shared waiting point.
  const index=parkingSpace(b,v.citizenId,true),slot=lotSlots(b)[index];if(!slot){noteParkingBlock(v,'departure_missing_parking_slot',{requestedSlot:index});v.stopReason='ไม่พบช่องจอดของรถ';return false;}
  if(parkingBankBusy(b,index,false,v)){v.stopReason='รอรถเข้าจอดในแถวเดียวกัน';return false;}
  const t=CATALOG[b.key],exitU=t.dualParking?(slot.zone==='A'?t.parkingExitA:t.parkingExitB):(t.parkingExitU??t.plotWidth-.45);
  // Admit independent bay merges into a moving queue. The swept merge
  // reservation below protects adjacent bays and arriving cars locally;
  // another car elsewhere in the same bank no longer locks all forty bays.
  v.lotPath=[parkingSlotPose(b,index),lotPoint(b,slot.u,slot.aisle),lotPoint(b,exitU,slot.aisle)];
  // Rear court must physically cross the front aisle before leaving.
  if(t.stackedParking&&t.parkingRows>1&&slot.zone==='rear')v.lotPath.push(lotPoint(b,exitU,t.parkingAisle));
  if(b.key==='home_mahanakhon'||b.key==='home_mahanakhon_compact'){
   // Exit cars cross the inner-right spine to the dedicated center gate.
   v.lotPath.push(lotPoint(b,exitU,t.frontageV));
   v.lotPath.push(lotPoint(b,t.frontageExitU,t.frontageV));
   v.lotPath.push(lotPoint(b,t.frontageExitU,t.parkingWaitV));
  }else v.lotPath.push(lotPoint(b,exitU,t.parkingWaitV??(t.compactCottage?t.plotHeight-.15:t.plotHeight-.9)));
  v.lotDistance=0;v.lotBuilding=b.id;
  if(t.stackedParking&&t.parkingRows>1){
   const junctionSegment=slot.zone==='rear'?4:3;
   const crossingAt=lotPathLength(v.lotPath.slice(0,junctionSegment));
   // Release the junction after the vehicle body has cleared it. Followers
   // may join the downstream queue while the lead car awaits the road;
   // lotClear still enforces separation throughout the shared exit spine.
   const clearAt=crossingAt+1.02;
   v.grandCrossing={approach:slot.zone,crossingAt,stopAt:Math.max(0,crossingAt-1.12),clearAt,granted:false,cleared:false};
  }
  if(!canLeaveParkingSpace(v,v.lotPath)){grandSignalRelease(v);v.grandCrossing=null;v.lotPath=null;v.lotDistance=0;v.stopReason='รอทางว่างเพื่อออกจากช่องจอด';return false;}
 }
 v.stopReason='กำลังออกจากช่องจอด';if(!advanceLot(v,dt))return false;
 v.lotReady=true;v.stopReason='รอถนนว่างเพื่อออกจากลาน';traceDeparture(v,'parking_bay_exit_ready',{},'transition');return true;
}
// Keep parking claims exclusive, and replace one only after finding a viable
// forward bay. A car already in the one-way aisle must never reverse or teleport.
function localParkingPoint(b,p){
 const t=CATALOG[b.key],x=p.x-b.x-.5,y=p.y-b.y-.5;
 switch(b.rotation||0){
  case 1:return {u:y,v:t.plotHeight-x};
  case 2:return {u:t.plotWidth-x,v:t.plotHeight-y};
  case 3:return {u:t.plotWidth-y,v:x};
  default:return {u:x,v:y};
 }
}
function parkingArrivalPath(v,b,index,replan=false){
 const t=CATALOG[b.key],slot=lotSlots(b)[index];
 if(!slot)return null;
 const end=parkingSlotPose(b,index),aisle=lotPoint(b,slot.u,slot.aisle);
 if(!replan){
  const start=coreArrivalPoses.get(v)||positionOnMotion(motionPlan(v),motionPlan(v).total);
  if(t.compactCottage)return [start,lotPoint(b,t.frontageEntranceU,2.85),
   lotPoint(b,t.frontageEntranceU,slot.aisle),aisle,end];
  if(t.stackedParking)return [
   start,lotPoint(b,t.frontageEntranceU,t.frontageV),
   lotPoint(b,.45,t.frontageV),lotPoint(b,.45,slot.aisle),aisle,end];
  return [start,lotPoint(b,.45,t.plotHeight-.4),lotPoint(b,.45,slot.aisle),aisle,end];
 }
 const start=parkingPose(v);if(!start)return null;
 const local=localParkingPoint(b,start);
 if(slot.u<local.u+(b.key==='home_mahanakhon_compact'?.28:.8))return null;
 if(local.u>.85&&Math.abs(local.v-slot.aisle)>.65)return null;
 if(t.stackedParking&&Math.abs(local.v-slot.aisle)>.15)
  return [start,lotPoint(b,.45,slot.aisle),aisle,end];
 const approachU=Math.min(slot.u-.35,Math.max(local.u+.12,.75));
 if(t.dualParking&&local.u<.85&&Math.abs(local.v-slot.aisle)>.15)
  return [start,lotPoint(b,.45,slot.aisle),lotPoint(b,approachU,slot.aisle),aisle,end];
 return [start,lotPoint(b,approachU,slot.aisle),aisle,end];
}
function parkingBayObstructed(v,b,index){
 const pose=parkingSlotPose(b,index);if(!pose)return true;
 for(const cid of b.parked){
  if(cid===v.citizenId||parkingIsMoving(cid))continue;
  const other=parkingSlotPose(b,parkingSpace(b,cid));
  if(other&&!starterLotOverlapAllowed(b,pose,other)&&lotCarsOverlap(pose,other,CATALOG[b.key].dualParking?0:['home_mahanakhon','home_mahanakhon_compact'].includes(b.key)?.015:.03))return true;
 }
 for(const other of parkingLotCars(b.id)){
  if(other.id===v.id||other.lotBuilding!==b.id||!other.lotPath)continue;
  if(b.parkingSlots?.indexOf(other.citizenId)===index)return true;
  const actual=parkingPose(other);
  if(actual&&!starterLotOverlapAllowed(b,pose,actual)&&lotCarsOverlap(pose,actual,.06))return true;
 }
 return false;
}
function assignArrivalParking(v,replan=false,includeOld=false){
 const b=state.buildings.get(v.toId);if(!b||!v.citizenId)return false;
 if(!b.parkingSlots)b.parkingSlots=Array(CATALOG[b.key].parkingCapacity).fill(null);
 // Preserve the existing staggered allocation policy for the first choice.
 if(!replan&&!CATALOG[b.key].dualParking&&b.parkingSlots.indexOf(v.citizenId)<0)parkingSpace(b,v.citizenId,true);
 const old=b.parkingSlots.indexOf(v.citizenId),slots=lotSlots(b);
 const current=replan?localParkingPoint(b,parkingPose(v)):null;
 const options=[];
 for(let i=0;i<slots.length;i++){
  if(b.parkingSlots[i]!==null&&b.parkingSlots[i]!==v.citizenId)continue;
  if(replan&&i===old&&!includeOld)continue;
  if(replan&&slots[i].u<(current?.u??0)+(b.key==='home_mahanakhon_compact'?.28:.8))continue;
  options.push(i);
 }
 const dual=CATALOG[b.key].dualParking,stacked=CATALOG[b.key].stackedParking,zoneLoad=[0,0];
 const bankIndex=slot=>stacked?Math.floor(slot.row/2):slot.row;
 if(dual||stacked)for(let i=0;i<slots.length;i++)if(b.parkingSlots[i]!=null)zoneLoad[bankIndex(slots[i])]++;
 options.sort((a,b)=>{
  if(!replan){if(a===old)return -1;if(b===old)return 1;}
  if(stacked&&replan&&(current?.u??0)<=.85)
   return zoneLoad[bankIndex(slots[a])]-zoneLoad[bankIndex(slots[b])]||
    Math.abs(slots[a].aisle-current.v)-Math.abs(slots[b].aisle-current.v)||slots[a].u-slots[b].u||a-b;
  if(dual&&!replan)return zoneLoad[slots[a].row]-zoneLoad[slots[b].row]||slots[a].u-slots[b].u||a-b;
  if(dual&&replan&&current?.u>.85)return Math.abs(slots[a].aisle-current.v)-Math.abs(slots[b].aisle-current.v)||slots[a].u-slots[b].u||a-b;
  return (slots[a].u-(current?.u??.45))-(slots[b].u-(current?.u??.45))||a-b;
 });
 for(const i of options){
  if(parkingBankBusy(b,i,true,v)||parkingBayObstructed(v,b,i))continue;
  const path=parkingArrivalPath(v,b,i,replan);if(!path)continue;
  const prevPath=v.lotPath,prevDistance=v.lotDistance,prevBuilding=v.lotBuilding;
  v.lotPath=path;v.lotDistance=0;v.lotBuilding=b.id;
  if(!lotClear(v,parkingPose(v))){
   v.lotPath=prevPath;v.lotDistance=prevDistance;v.lotBuilding=prevBuilding;continue;
  }
  if(old>=0&&old!==i)b.parkingSlots[old]=null;
  b.parkingSlots[i]=v.citizenId;
  v.lotReady=false;v.parkingReplanAt=state.time+2;
  v.stopReason=old>=0&&old!==i?'เปลี่ยนช่องจอดใหม่อัตโนมัติ':'กำลังเข้าจอด';
  return true;
 }
 return false;
}
function beginParkingArrival(v){
 const b=state.buildings.get(v.toId);if(!b||!v.citizenId)return false;
 // Admit the car into the driveway before selecting a parking stall. The
 // entrance is not a parking queue, and lack of a bay must not block the road.
 const t=CATALOG[b.key],entry=coreArrivalPoses.get(v)||positionOnMotion(motionPlan(v),motionPlan(v).total);
 if(parkingEntranceOccupied(v,b,entry)){v.speed=0;v.stopReason='รอรถคันหน้าพ้นปากทางเข้า';return true;}
 if(t.compactCottage){
  // Select the bay BEFORE advancing beyond the first two compact spaces.
  // The generic staging/replanning rule needs .8 of forward clearance and
  // cannot reach these bays after the car has already entered the aisle.
  if(!assignArrivalParking(v,false)){v.speed=0;v.stopReason='รอช่องจอดว่าง';return true;}
  v.parkingStage=false;v.phase='parking_in';v.speed=0;return true;
 }

 v.lotPath=t.stackedParking?[
   entry,lotPoint(b,t.frontageEntranceU,t.frontageV),
   lotPoint(b,.45,t.frontageV),lotPoint(b,.45,t.parkingAisle)]
  :t.dualParking?[entry,lotPoint(b,.45,t.plotHeight-.4),lotPoint(b,.45,t.parkingAisle)]
  :[entry,lotPoint(b,.45,t.plotHeight-.4),lotPoint(b,.45,t.parkingAisle),lotPoint(b,.72,t.parkingAisle)];
 v.lotDistance=0;v.lotBuilding=b.id;v.parkingStage=true;v.parkingReplanAt=state.time;
 v.phase='parking_in';v.speed=0;v.stopReason='กำลังเข้าลานจอด';
 return true;
}
function cleanupParkingVehicle(v,keepDestination=false){
 
 const fromB=v.fromId!=null?state.buildings.get(v.fromId):null;
 if(fromB&&!fromB.parked.has(v.citizenId))freeParkingSpace(fromB,v.citizenId);
 if(!keepDestination&&v.toId!=null&&v.toId!==v.fromId){
  const toB=state.buildings.get(v.toId);
  if(toB&&!toB.parked.has(v.citizenId))freeParkingSpace(toB,v.citizenId);
 }
}
function syncParkingSlots(){
 const enteringByBuilding=new Map();
 for(const v of state.vehicles.values()){
  if(v.phase==='parking_in'&&v.toId!=null){
   let set=enteringByBuilding.get(v.toId);
   if(!set){set=new Set();enteringByBuilding.set(v.toId,set);}
   set.add(v.citizenId);
  }
 }
 for(const b of state.buildings.values()){
  if(!b.parkingSlots)b.parkingSlots=Array(CATALOG[b.key].parkingCapacity).fill(null);
  const entering=enteringByBuilding.get(b.id);
  for(let i=0;i<b.parkingSlots.length;i++){
   const cid=b.parkingSlots[i];
   if(cid!==null&&!b.parked.has(cid)&&!entering?.has(cid))b.parkingSlots[i]=null;
  }
  for(const cid of b.parked)parkingSpace(b,cid,true);
 }
}
function parkingVisuals(b){
 const t=CATALOG[b.key],rects=[];
 const rect=(u,v,w,h,color)=>rects.push({u,v,w,h,color});
 if(t.key==='home_mahanakhon'||t.key==='home_mahanakhon_compact'){
  // Asphalt is continuous under every tower support: no pale old podium.
  rect(t.plotWidth/2,t.plotHeight/2,t.plotWidth-.08,t.plotHeight-.08,'#515f62');
  for(const aisle of [t.parkingRearAisle,t.parkingAisle]){
   rect(t.plotWidth/2,aisle,t.plotWidth-.12,.66,'#58666a');
   for(let u=1.0;u<t.plotWidth-1.0;u+=1.50){
    rect(u,aisle,.36,.023,'#c5d2c2');
    rect(u+.12,aisle-.09,.15,.020,'#c5d2c2');
    rect(u+.12,aisle+.09,.15,.020,'#c5d2c2');
   }
  }
  for(const slot of lotSlots(b)){
   rect(slot.u-t.parkingPitch/2,slot.v,.018,1.06,'#e9e6cc');
   rect(slot.u+t.parkingPitch/2,slot.v,.018,1.06,'#e9e6cc');
   rect(slot.u,slot.v+(slot.row%2?.53:-.53),t.parkingPitch-.032,.023,'#e9e6cc');
  }
  // Side lanes are INTERNAL only; both city-road gates are center-front.
  const front=t.frontageV;
  for(const u of [.45,t.plotWidth-.45])
   rect(u,(t.parkingRearAisle+front)/2,.64,front-t.parkingRearAisle+.06,'#58666a');
  rect(t.plotWidth/2,front,t.plotWidth-.12,.65,'#58666a');
  for(const [u,color]of [[t.frontageEntranceU,'#94d9aa'],[t.frontageExitU,'#f3ca88']]){
   rect(u,(front+t.plotHeight-.045)/2,.59,t.plotHeight-front+.04,'#58666a');
   rect(u,t.plotHeight-.15,.47,.045,color);
  }
  for(const u of [1.6,4.0,6.4]){
   rect(u,front,.35,.024,'#c5d2c2');
   rect(u+.12,front-.09,.15,.02,'#c5d2c2');
   rect(u+.12,front+.09,.15,.02,'#c5d2c2');
  }
  return rects;
 }
 // Stop the underlay at the true outer edge of the rear parking bank.
 // The previous full-plot backing exposed a pale ~0.6-cell strip behind
 // every current model. This crops only that backing, never stalls or lanes.
 if(t.compactCottage){
  // Ground-level home behind a separate, single row of six compact bays.
  // Cars keep their usual size; only lateral clearance between bays is tighter.
  rect(1.5,.625,2.95,1.20,'#96af8f');
  const bayFront=t.parkingAisle-t.parkingRowOffset+.62,bayCenter=(1.28+bayFront)/2,bayDepth=bayFront-1.28;
  rect(1.5,bayCenter,2.70,bayDepth,'#515f62');
  rect(1.5,t.parkingAisle,2.94,.55,'#58666a');
  const bays=t.parkingColumns,start=t.parkingStartU,pitch=t.parkingPitch;
  for(let col=0;col<=bays;col++)rect(start+col*pitch,bayCenter,.025,bayDepth,'#e9e6cc');
  rect(start+bays*pitch/2,1.28,bays*pitch,.025,'#e9e6cc');
  for(const u of [t.frontageEntranceU,t.frontageExitU])rect(u,2.93,.34,.14,'#58666a');
  return rects;
 }
 const rearEdge=t.stackedParking?Math.max(.025,t.parkingRearAisle-t.parkingRowOffset-.64):.025;
 if(t.plannedParking){
  const end=t.parkingZoneDepth-.025;
  rect(t.plotWidth/2,(rearEdge+end)/2,t.plotWidth-.05,end-rearEdge,'#9baaa0');
  rect(t.plotWidth/2,t.parkingZoneDepth+t.buildingZoneDepth/2,t.plotWidth-.05,t.buildingZoneDepth-.05,'#96af8f');
 }else{
  const end=t.plotHeight-.025;
  rect(t.plotWidth/2,(rearEdge+end)/2,t.plotWidth-.05,end-rearEdge,t.key==='home_starter'?'#96af8f':'#bdc6ae');
 }
 if(t.stackedParking){
  // Shared grand-house banks, one for compact or two for large lots.
  const rear=t.parkingRearAisle,front=t.parkingRows>1?t.parkingAisle:t.parkingRearAisle;
  const aisles=t.parkingRows>1?[rear,front]:[rear];
  for(const aisle of aisles){
   const bottom=aisle-t.parkingRowOffset-.64,top=aisle+t.parkingRowOffset+.64;
   rect(t.plotWidth/2,(bottom+top)/2,t.plotWidth-.12,top-bottom,'#515f62');
  }
  // Both original side spines STOP at the new frontage road. They used
  // to extend all the way to the street, leaving orphan strips of the OLD
  // entrance/exit beside the new centered city-road gates.
  const forecourt=t.frontageV,sideL=.45,sideR=t.plotWidth-.45;
  for(const u of [sideL,sideR]){
   rect(u,(rear+forecourt)/2,.72,forecourt-rear+.08,'#58666a');
  }
  for(const [bank,aisle] of aisles.entries()){
   const rowStart=bank*2;
   for(let row=0;row<2;row++)for(let col=0;col<t.parkingColumns;col++){
    const slot=lotSlots(b)[(rowStart+row)*t.parkingColumns+col];
    if(!slot)continue; // the last row can be partly filled
    rect(slot.u-t.parkingPitch/2,slot.v,.025,1.24,'#e9e6cc');
    rect(slot.u+t.parkingPitch/2,slot.v,.025,1.24,'#e9e6cc');
    rect(slot.u,slot.v+(row?.62:-.62),t.parkingPitch-.04,.025,'#e9e6cc');
   }
   for(let u=1.1;u<t.plotWidth-1.1;u+=2.1){
    rect(u,aisle,.58,.035,'#c5d2c2');
    rect(u+.21,aisle-.11,.20,.03,'#c5d2c2');
    rect(u+.21,aisle+.11,.20,.03,'#c5d2c2');
   }
  }
  // Dedicated frontage connector: this SINGLE asphalt course joins the
  // side roads, while two short gate necks alone reach the main street.
  // Its ends align with the outer edges of the side lanes (no ragged tabs).
  const entranceU=t.frontageEntranceU,gateOut=t.frontageExitU;
  rect(t.plotWidth/2,forecourt,t.plotWidth-.18,.71,'#58666a');
  const gateEnd=t.plotHeight-.045; // keep the rendered road inside the plot
  for(const u of [entranceU,gateOut])
   rect(u,(gateEnd+forecourt)/2,.69,gateEnd-forecourt+.04,'#58666a');
  // Curbs on the long approach to the facade, broken where parking rows and
  // the turn into the frontage actually meet. Do NOT stripe the lane center.
  const curbStart=front+t.parkingRowOffset+.74,curbEnd=forecourt-.48;
  if(curbEnd>curbStart){
   for(const u of [sideL+.39,sideR-.39])
    rect(u,(curbStart+curbEnd)/2,.026,curbEnd-curbStart,'#bbc9b9');
  }
  // Inside corner radii are paved with the same material as the driveway,
  // giving a readable soft turn instead of a hard 90-degree road junction.
  for(const [u,dir] of [[sideL,1],[sideR,-1]]){
   for(let n=0;n<4;n++){
    const z=(n+.5)/4,spread=.17*Math.sqrt(1-z*z);
    rect(u+dir*(.36+spread/2),forecourt-.34+z*.34,spread+.014,.105,'#58666a');
   }
  }
  // Neat continuous curb above the forecourt, with clear openings at both
  // turning radii; a matching road-edge line only between the two gate necks.
  rect((sideL+entranceU)/2,forecourt-.39,entranceU-sideL-.72,.035,'#bbc9b9');
  rect((gateOut+sideR)/2,forecourt-.39,sideR-gateOut-.72,.035,'#bbc9b9');
  rect(t.plotWidth/2,forecourt+.39,gateOut-entranceU-.95,.032,'#bbc9b9');
  // Pavement striping follows actual travel direction (right-to-left along
  // this forecourt) and the real centered entrance and exit.
  for(const u of [Math.max(1.3,entranceU-.7),Math.min(t.plotWidth-1.3,gateOut+.7)]){
   rect(u,forecourt,.34,.027,'#c5d2c2');
   rect(u-.12,forecourt-.085,.13,.025,'#c5d2c2');
   rect(u-.12,forecourt+.085,.13,.025,'#c5d2c2');
  }
  // The middle frontage between the two street gates is decorative only.
  // Replace the visually-unused road patch with a lit welcome island and
  // planting bed while keeping the working entry and exit carriageways clear.
  const islandMid=(entranceU+gateOut)/2,islandGap=Math.max(0,gateOut-entranceU-1.30),islandTop=t.plotHeight-.10;
  if(islandGap>.25){
   rect(islandMid,(forecourt+islandTop)/2,islandGap,islandTop-forecourt-.12,'#d7cfbc');
   rect(islandMid,(forecourt+islandTop)/2,islandGap-.18,islandTop-forecourt-.24,'#e5ded0');
   rect(islandMid,forecourt+.17,islandGap-.36,.032,'#bbc9b9');
   rect(islandMid,islandTop-.16,islandGap-.46,.032,'#bbc9b9');
   rect(islandMid,(forecourt+islandTop)/2,islandGap-1.08,.28,'#7ea072');
   rect(islandMid,(forecourt+islandTop)/2,Math.max(.08,islandGap-1.46),.10,'#d7b38c');
   for(const u of [islandMid-1.05,islandMid+1.05])rect(u,(forecourt+islandTop)/2,.22,.22,'#f1ca85');
  }
  rect(entranceU,forecourt-.06,.17,.13,'#94d9aa');
  rect(gateOut,forecourt-.06,.17,.13,'#f3ca88');
  const exitU=t.plotWidth-.45;
  // Replace the old internal traffic-light stop bars with calmer threshold
  // markings so the junction stays readable without visible red/green lights.
  rect(exitU-.88,front,.26,.055,'#e5e6d0');
  rect(exitU,front-.86,.40,.055,'#e5e6d0');
  // Gate markers belong to the street-facing entry and exit.
  rect(entranceU,t.plotHeight-.18,.48,.050,'#94d9aa');
  rect(gateOut,t.plotHeight-.18,.48,.050,'#f3ca88');
  return rects;
 }
 if(t.dualParking){
  // TRUE independent parking zones: two vertical stall rows of 30, each with
  // its OWN eastbound aisle. Only the left-hand driveway is shared.
  const slots=lotSlots(b);
  for(const zone of ['A','B']){
   const aisle=zone==='A'?t.parkingAisle:t.parkingUpperAisle;
   const end=zone==='A'?t.parkingExitA:t.parkingExitB;
   const color=zone==='A'?'#515f62':'#465e65';
   rect((.78+end)/2,aisle,end-.78,1.02,color);
   // Painted longitudinal boundaries and directional arrows visibly divide zones.
   rect((.78+end)/2,aisle-.55,end-.78,.028,'#c5d2c2');
   rect((.78+end)/2,aisle+.55,end-.78,.028,'#c5d2c2');
   for(const slot of slots)if(slot.zone===zone){
    rect(slot.u-t.parkingPitch/2,slot.v,.023,1.05,'#e9e6cc');
    rect(slot.u+t.parkingPitch/2,slot.v,.023,1.05,'#e9e6cc');
    rect(slot.u,slot.v-.53,t.parkingPitch-.04,.024,'#e9e6cc');
   }
   for(let u=1.2;u<end-1;u+=2.1){
    rect(u,aisle,.46,.028,'#c5d2c2');
    rect(u+.18,aisle-.10,.19,.024,'#c5d2c2');
    rect(u+.18,aisle+.10,.19,.024,'#c5d2c2');
   }
   // Colour-coded A/B route markers at the shared driveway fork.
   rect(1.15,aisle, .35,.24,zone==='A'?'#f1ca85':'#86d1dc');
  }
  rect(.45,(t.parkingUpperAisle+t.plotHeight)/2,.67,t.plotHeight-t.parkingUpperAisle+.08,'#58666a');
  rect(.45,t.plotHeight-.43,.50,.09,'#94d9aa');
  // Zone B exit runs OUTSIDE the full end of Zone A's aisle, so the paths
  // remain parallel and never cross one another after the shared entrance.
  for(const [u,aisle,zone] of [[t.parkingExitA,t.parkingAisle,'A'],[t.parkingExitB,t.parkingUpperAisle,'B']]){
   rect(u,(aisle+t.plotHeight)/2,.52,t.plotHeight-aisle+.08,'#58666a');
   rect(u,(aisle+t.plotHeight)/2,.026,t.plotHeight-aisle,'#bbc9b9');
   rect(u,t.plotHeight-.43,.50,.09,'#f3ca88');
   rect(u,aisle,.31,.20,zone==='A'?'#f1ca85':'#86d1dc');
  }
  return rects;
 }
 const front=t.size+.22,bottom=t.plotHeight-.12,aisle=t.parkingAisle;
 rect(t.plotWidth/2,(front+bottom)/2,t.plotWidth-.12,bottom-front,'#515f62');
 // Exactly two perimeter stall rows. The center lane is a single continuous
 // eastbound aisle, with no crossroads, internal parking banks or crossovers.
 for(const row of (t.singleParkingRow?[0]:[0,1])){
  const rowV=aisle+(row?t.parkingRowOffset:-t.parkingRowOffset);
  for(let col=0;col<t.parkingColumns;col++){
   const stall=lotSlots(b)[row*t.parkingColumns+col];if(!stall)continue;
   rect(stall.u-t.parkingPitch/2,rowV,.025,1.24,'#e9e6cc');
   rect(stall.u+t.parkingPitch/2,rowV,.025,1.24,'#e9e6cc');
   rect(stall.u,rowV+(row?.62:-.62),t.parkingPitch-.04,.025,'#e9e6cc');
  }
 }
 // Directional lane markings and very long uninterrupted sight lines.
 for(let u=1.1;u<t.plotWidth-1.1;u+=2.1){
  rect(u,aisle,.58,.035,'#c5d2c2');
  rect(u+.21,aisle-.11,.20,.03,'#c5d2c2');
  rect(u+.21,aisle+.11,.20,.03,'#c5d2c2');
 }
 // Short lead-ins at opposite ends link the central strip to one road frontage.
 for(const u of [.45,t.plotWidth-.45]){
  rect(u,(aisle+t.plotHeight)/2,.85,t.plotHeight-aisle+.08,'#58666a');
  rect(u,(aisle+t.plotHeight)/2,.026,t.plotHeight-aisle,'#bbc9b9');
 }
 rect(.45,t.plotHeight-.45,.52,.08,'#94d9aa');
 rect(t.plotWidth-.45,t.plotHeight-.45,.52,.08,'#f3ca88');
 for(const u of [1.05,t.plotWidth-1.05])rect(u,t.plotHeight-.66,.12,.38,'#e5e6d0');
 return rects;
}
// Vehicle geometry is 80% of its previous size in 2D fallback too.
const CAR_VISUAL_SCALE_2D=.80;
function drawParking2D(b){for(const r of parkingVisuals(b)){const points=[[r.u-r.w/2,r.v-r.h/2],[r.u+r.w/2,r.v-r.h/2],[r.u+r.w/2,r.v+r.h/2],[r.u-r.w/2,r.v+r.h/2]].map(([u,v])=>{const p=lotPoint(b,u,v);return screen(p.x-.5,p.y-.5);});poly(points,r.color);}for(const cid of b.parked||[]){if(parkingIsMoving(cid))continue;const i=parkingSpace(b,cid),p=parkingSlotPose(b,i);if(p){const q=screen(p.x,p.y);drawTechCarShape(q[0],q[1],p.angle,citizenCarColor(cid),cam.z*CAR_VISUAL_SCALE_2D,state.citizens.get(cid)?.vehicleTech);}}}

const BUG_CAPTURE_STORAGE_KEY='smcity-bug-capture-v1';
let bugCaptureEnabled=false;
try{bugCaptureEnabled=localStorage.getItem(BUG_CAPTURE_STORAGE_KEY)==='on';}catch(_){}
const runtimeErrors=[];for(const type of ['error','unhandledrejection'])window.addEventListener(type,e=>{if(!bugCaptureEnabled)return;runtimeErrors.push({at:new Date().toISOString(),message:String(e.message||e.reason?.stack||e.reason||type).slice(0,4000)});if(runtimeErrors.length>20)runtimeErrors.shift();});
let state,cam={x:150,y:150,z:1.25,angle:Math.PI/4,elevation:Math.PI*50/180},view={w:innerWidth,h:innerHeight,dpr:1},tool='hand',category='roads',selected=null,hover=null,drag=null,pendingRoadPreview=null,pendingDemolitionPreview=null,roadPreviewCache=null,roadDrawAnchor=null,movingBuildingId=null,constructionAnchor=null,heat=false,debug=false,last=0,uiTick=0,news=[],toastTimer,follow=null;
const SIMULATION_GAME_STEP=.08,SIMULATION_MAX_STEPS=16,SIMULATION_CPU_BUDGET_MS=12;
const EVENT_ACTIONS_PER_MINUTE=280,EVENT_TRIPS_PER_MINUTE=112;
const EVENT_ACTION_CAP=42,EVENT_TRIP_CAP=14;
let simulationClock=null,eventDispatchBudget=null,eventTripSerial=0;
let vehicleRenderHistory=null;
function resetSimulationRuntime(){simulationClock=null;eventDispatchBudget=null;vehicleRenderHistory=null;}
const id=(x,y)=>y*W+x,xy=i=>[i%W,Math.floor(i/W)],valid=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const PHUKET_NORTH_ENTRY='north-single-v1',PHUKET_ENTRY_X=195,PHUKET_START_SHIFT=100;
function northPhuketEntry(){return state?.city==='phuket'&&state.entryLayout===PHUKET_NORTH_ENTRY;}
function initialRoadGraph(city,legacy=false){
 const roads=new Map(),add=(x,y)=>{const n=id(x,y);if(!roads.has(n))roads.set(n,{type:'large',main:true,links:new Set(),load:0,wait:0});return n;};
 const segment=(x,y,u,v)=>{let last=null;const dx=Math.sign(u-x),dy=Math.sign(v-y),len=Math.max(Math.abs(u-x),Math.abs(v-y));for(let k=0;k<=len;k++){const n=add(x+dx*k,y+dy*k);if(last!==null){roads.get(last).links.add(n);roads.get(n).links.add(last);}last=n;}};
 if(city==='phuket'&&!legacy){
  // Northern Phuket / Phang Nga is the upper-right of the default view.
  // One entry highway reaches the existing starter collector; no other edge roads.
  const mainY=150-PHUKET_START_SHIFT;
  segment(PHUKET_ENTRY_X,0,PHUKET_ENTRY_X,mainY+5);
  return {roads,gates:[id(PHUKET_ENTRY_X,0)],entryLayout:PHUKET_NORTH_ENTRY};
 }
 segment(150,0,150,299);segment(0,150,299,150);
 return {roads,gates:[id(150,0),id(299,150),id(150,299),id(0,150)],entryLayout:'legacy-four'};
}
function northHeadlandFront(x){const t=Math.max(0,1-((x-PHUKET_ENTRY_X)/32)**2);return -16+18*t**1.25;}
function northHeadlandBack(x){const t=Math.max(0,1-((x-PHUKET_ENTRY_X)/32)**2);return -16-24*t**.72;}
function phuketCoastX(y){
 const zn=(y-150)/165,taper=10*zn*zn;
 const bays=6.8*Math.sin(y*.046+.4)+4.2*Math.cos(y*.092-.7)+2.6*Math.sin(y*.15+1.1);
 const bridgeCape=northPhuketEntry()?0:-13.5*Math.exp(-(((y-150)/20)**2));
 const nMargin=-12*Math.exp(-((y/28)**2)),sMargin=-12*Math.exp(-(((y-300)/28)**2));
 return 123+taper+bays+bridgeCape+nMargin+sMargin;
}
function phuketCoastEastX(y){
 const zn=(y-150)/155,zn2=zn*zn,taper=-56*zn2-38*zn2*zn2;
 const chalong=-22*Math.exp(-(((y-258)/24)**2));
 const panwa=22*Math.exp(-(((y-216)/22)**2));
 const yamu=16*Math.exp(-(((y-95)/22)**2));
 const eastGate=14*Math.exp(-(((y-150)/20)**2));
 const waves=4.8*Math.sin(y*.039+1.1)+2.6*Math.cos(y*.082);
 return 295+taper+chalong+panwa+yamu+eastGate+waves;
}
function phuketCoastNorthY(x){
 const xn=(x-168)/115,xn2=xn*xn,arch=38*xn2+20*xn2*xn2;
 const northGate=northPhuketEntry()?12*Math.exp(-(((x-PHUKET_ENTRY_X)/30)**2)):-14*Math.exp(-(((x-150)/24)**2));
 const waves=3.2*Math.sin(x*.042+.7)+1.8*Math.cos(x*.088);
 return 4+arch+northGate+waves;
}
function phuketCoastSouthY(x){
 const xn=(x-168)/115,xn2=xn*xn,arch=-36*xn2-20*xn2*xn2;
 const phromthep=15*Math.exp(-(((x-150)/24)**2));
 const chalong=-15*Math.exp(-(((x-192)/20)**2));
 const panwa=18*Math.exp(-(((x-232)/20)**2));
 const waves=3.2*Math.sin(x*.038+2.1)+1.8*Math.cos(x*.081);
 return 296+arch+phromthep+chalong+panwa+waves;
}
function phuketIslandOutward(x,y){
 const r=18;
 const dx=Math.max(phuketCoastX(y)-x,x-phuketCoastEastX(y));
 const dz=Math.max(phuketCoastNorthY(x)-y,y-phuketCoastSouthY(x));
 const qx=dx+r,qz=dz+r;
 return Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-r;
}
function phangNgaShoreX(y){const t=Math.max(0,1-((y-150)/30)**2);return 22*Math.pow(t,1.25);}
function phangNgaWestX(y){const t=Math.max(0,1-((y-150)/30)**2);return -12*Math.pow(t,.72);}
function isPhuketWaterTile(x,y){return state?.city==='phuket'&&phuketIslandOutward(x,y)>-1.2;}
// SMCITY 5.1.1 — level up as soon as the highest-ever resident population
// meets the next milestone AND the live mission score is at least 80%.
// Use finished trips from the active game day, without waiting for 06:00.
// A day with no decided trips retains the score already visible in the UI.
const CITY_LEVEL_VERSION=51,CITY_LEVEL_FIRST=20,CITY_LEVEL_STEP=20,CITY_LEVEL_MIN_PERFORMANCE=80;
const CITY_CRATE_KINDS=['money','cars','ai'];
function cityLevelForPeak(peak){return peak<CITY_LEVEL_FIRST?1:2+Math.floor((peak-CITY_LEVEL_FIRST)/CITY_LEVEL_STEP);}
function cityNextLevelTarget(level){return CITY_LEVEL_FIRST+(Math.max(1,level)-1)*CITY_LEVEL_STEP;}
function newCityLevel(){return{version:CITY_LEVEL_VERSION,peakPopulation:0,level:1,pending:[],claimed:0,aiCredits:0,history:[],celebratedThrough:1};}
function ensureCityLevel(){if(!state.cityLevel||state.cityLevel.version!==CITY_LEVEL_VERSION)state.cityLevel=newCityLevel();return state.cityLevel;}
function restoreCityLevel(saved){
 if(saved?.version!==CITY_LEVEL_VERSION)return newCityLevel();
 return{version:CITY_LEVEL_VERSION,peakPopulation:saved.peakPopulation,level:saved.level,
  pending:saved.pending.map(x=>({level:x.level,kind:x.kind})),claimed:saved.claimed,
  aiCredits:saved.aiCredits,history:(saved.history||[]).slice(-25).map(x=>({...x})),celebratedThrough:Number.isSafeInteger(saved.celebratedThrough)?Math.max(1,Math.min(saved.level,saved.celebratedThrough)):(saved.pending.length?Math.max(1,saved.pending.reduce((n,x)=>Math.min(n,x.level),saved.level)-1):saved.level)};
}
function currentMissionScore(){
 // One 06:00–06:00 citizen journey ledger drives all displayed mission scores.
 const day=ensurePerformance().current;
 if(!day||!Number.isFinite(day.total)||day.total<=0)return null;
 const ontime=Number.isFinite(day.ontime)?day.ontime:0;
 return Math.max(0,Math.min(100,100*ontime/day.total));
}
function cityLevelMissionResult(){
 const rate=currentMissionScore();
 return{eligible:rate!==null,rate,passed:rate!==null&&rate>=CITY_LEVEL_MIN_PERFORMANCE};
}
function updateCityLevel(currentPopulation){
 const l=ensureCityLevel(),population=Math.max(0,Math.floor(Number(currentPopulation)||0));
 // Record the high-water mark even if the city is not yet eligible to level up.
 if(population>l.peakPopulation)l.peakPopulation=population;
 // Evaluate both requirements right now, even within the same game day.
 if(!cityLevelMissionResult().passed)return 0;
 const reached=cityLevelForPeak(l.peakPopulation),earned=Math.max(0,reached-l.level);
 for(let level=l.level+1;level<=reached;level++){
  l.pending.push({level,kind:CITY_CRATE_KINDS[Math.floor(Math.random()*CITY_CRATE_KINDS.length)]});
 }
 l.level=reached;
 if(earned){
  addNews('เมืองถึงเลเวล '+l.level+' · ได้กล่องรางวัล '+earned+' กล่อง');
  toast('🏆 เลเวล '+l.level+'! กล่องสุ่มใหม่ '+earned+' กล่อง');
  refreshCityLevelCelebration();
  window.SMGameCreatorActivity?.('progress');
 }
 return earned;
}
// The visual acknowledgement is independent of the saved crate entitlement.
// Never expire the prompt on a real-time timer; wait behind existing dialogs.
let cityLevelCelebrationSignature='';
function dismissCityLevelCelebration(){
 const pane=$('cityLevelCelebration');
 cityLevelCelebrationSignature='';
 if(pane){pane.hidden=true;pane.innerHTML='';}
}
function acknowledgeCityLevelCelebration(){
 const l=ensureCityLevel();
 l.celebratedThrough=l.level;
 dismissCityLevelCelebration();
}
function refreshCityLevelCelebration(){
 const l=ensureCityLevel(),pane=$('cityLevelCelebration');
 if(!pane)return;
 if((l.celebratedThrough||1)>=l.level||!l.pending.length){
  if(!pane.hidden)dismissCityLevelCelebration();
  return;
 }
 if(mayorEntryBlocked()||document.querySelector('dialog[open]')){
  if(!pane.hidden)dismissCityLevelCelebration();
  return;
 }
 const count=l.pending.filter(x=>x.level>(l.celebratedThrough||1)).length;
 if(!count){if(!pane.hidden)dismissCityLevelCelebration();return;}
 showCityLevelCelebration(l.level,count);
}
function showCityLevelCelebration(level,count=1){
 const pane=$('cityLevelCelebration');
 if(!pane)return;
 const signature=level+':'+count;
 if(!pane.hidden&&cityLevelCelebrationSignature===signature)return;
 cityLevelCelebrationSignature=signature;
 // A fixed, small particle set is created only on level change and removed
 // after the animation; never attached to the simulation or 3D renderer.
 const confetti=Array.from({length:40},(_,i)=>{
  const x=((i*47+13)%101),delay=((i*73)%830),duration=2500+(i%8)*185,tilt=((i*19)%150)-75;
  return '<i class="sm-level-confetti" style="--x:'+x+'%;--delay:'+delay+'ms;--duration:'+duration+'ms;--tilt:'+tilt+'deg;--tone:'+(i%5)+'"></i>';
 }).join('');
 pane.innerHTML='<div class="sm-level-celebration-halo" aria-hidden="true"></div>'+
 '<div class="sm-level-confetti-field" aria-hidden="true">'+confetti+'</div>'+
 '<div class="sm-level-celebration-card"><div class="sm-level-celebration-eyebrow">✦ SMCITY · CITY EVOLUTION ✦</div>'+
 '<div class="sm-level-celebration-rings" aria-hidden="true"><span class="sm-level-ring sm-level-ring-a"></span><span class="sm-level-ring sm-level-ring-b"></span><span class="sm-level-ring sm-level-ring-c"></span></div>'+
 '<div class="sm-level-celebration-crown" aria-hidden="true">👑</div>'+
 '<div class="sm-level-celebration-title">LEVEL UP!</div>'+
 '<div class="sm-level-celebration-number">'+level+'</div>'+
 '<div class="sm-level-celebration-subtitle">เมืองของคุณเติบโตขึ้นอีกขั้น!</div>'+
 '<div class="sm-level-celebration-chest">🎁 ได้รับกล่องสุ่มรางวัล <strong>+'+count+'</strong> กล่อง</div>'+
 '<button type="button" class="sm-level-celebration-open">เปิดกล่องรางวัล ✨</button>'+
 '<button type="button" class="sm-level-celebration-later">ไว้เปิดภายหลัง</button>'+
 '</div>';
 pane.hidden=false;
 pane.querySelector?.('.sm-level-celebration-open')?.addEventListener('click',()=>{
  acknowledgeCityLevelCelebration();openCityCrateModal();
 });
 pane.querySelector?.('.sm-level-celebration-later')?.addEventListener('click',acknowledgeCityLevelCelebration);
}
function cityLevelStatus(){
 const l=ensureCityLevel(),previous=l.level===1?0:cityNextLevelTarget(l.level-1),next=cityNextLevelTarget(l.level);
 const mission=cityLevelMissionResult();
 return{...l,previous,next,remaining:Math.max(0,next-l.peakPopulation),
  missionRate:mission.rate,missionReady:mission.eligible,missionPassed:mission.passed,
  progress:Math.max(0,Math.min(100,Math.round(100*(l.peakPopulation-previous)/Math.max(1,next-previous))))};
}
function updateCityLevelHud(currentPopulation){
 updateCityLevel(currentPopulation);
 refreshCityLevelCelebration();
 const l=cityLevelStatus(),set=(id,value)=>setUIText($(id),value);
 set('cityLevelValue',String(l.level));
 set('cityLevelProgress','เพิ่มประชาชนอีก '+fmt(l.remaining)+' คน • ภารกิจ 80%');
 set('cityLevelCompact','อีก '+fmt(l.remaining)+' • 80%');
 set('cityLevelNext','เพิ่มประชาชนอีก '+fmt(l.remaining)+' คน และภารกิจสำเร็จ ≥80% (ขณะนี้ '+(l.missionRate===null?'—':Math.round(l.missionRate)+'%')+')');
 set('cityAiQuotaValue',fmt(l.aiCredits));
 set('cityCrateBadge','🎁 '+fmt(l.pending.length));
 const meter=$('cityLevelBar');if(meter)meter.style.width=l.progress+'%';
 const button=$('cityLevelButton');if(button)button.setAttribute('aria-label','เลเวล '+l.level+' · ต้องมีประชากรสูงสุด '+l.next+' คน (อีก '+l.remaining+' คน) และภารกิจสำเร็จอย่างน้อย 80% ณ ขณะนี้ · คะแนน '+(l.missionRate===null?'—':Math.round(l.missionRate)+'%')+' · กล่องที่ยังไม่เปิด '+l.pending.length);
 const crate=$('cityCrateBadge');if(crate)crate.classList.toggle('has-crates',l.pending.length>0);
}
function grantCityLevelCars(){
 // One of EACH F1 technology on four distinct citizens when available.
 // Unused entitlements remain in the existing per-trait upgrade quotas.
 for(let k=0;k<VEHICLE_TECHS.length;k++){
  const key=VEHICLE_TECHS[k].key;
  let trait=k,most=0;
  for(let t=0;t<4;t++){
   let free=0;
   for(const c of state.citizens.values())if(c.resident&&!c.removed&&!c.tourist&&c.profile?.trait===t&&(!c.vehicleTech||c.vehicleTech==='normal'))free++;
   if(free>most){most=free;trait=t;}
  }
  state.vehicleTechLevels[trait][key]=(state.vehicleTechLevels[trait][key]||0)+1;
  syncCitizenVehicleTech();
 }
}
function claimCityCrate(){
 const l=ensureCityLevel(),reward=l.pending[0];if(!reward)return null;
 // Consume the entitlement before applying anything. It is persisted as
 // part of the same city snapshot as money/cars/AI quota.
 l.pending.shift();l.claimed++;
 if(reward.kind==='money'){state.money+=1000000;missionMoney('cityLevelReward',1000000);}
 else if(reward.kind==='cars')grantCityLevelCars();
 else if(reward.kind==='ai')l.aiCredits++;
 l.history.push({level:reward.level,kind:reward.kind,at:state.time});
 if(l.history.length>25)l.history.splice(0,l.history.length-25);
 updateUI();
 return reward;
}
function cityCrateRewardMeta(kind){
 return kind==='money'?{icon:'฿',label:'โบนัสเงินเมือง',value:'+฿1,000,000',detail:'เพิ่มเงินเข้าคลังเมืองทันที'}:
 kind==='cars'?{icon:'🏎️',label:'รถ F1 ครบ 4 เทคโนโลยี',value:'รถ F1 +4 สิทธิ์',detail:'รถเร็ว · รถอัจฉริยะ · รถบิน · รถวาร์ป อย่างละ 1 คัน หากคนยังไม่พร้อม สิทธิ์จะรอมอบให้คนใหม่'}:
 {icon:'✦',label:'โควต้า AI ทางแยก',value:'+1 โควต้า',detail:'อัปเกรดแยกหนึ่งจุดฟรี ไม่ต้องจ่าย ฿1,000,000'};
}
function openCityCrateResult(reward){
 const l=cityLevelStatus(),meta=cityCrateRewardMeta(reward.kind);
 modal('<div class="sm-level-reward"><div class="sm-level-kicker">SMCITY · LEVEL '+reward.level+'</div>'+
 '<div class="sm-level-shine" aria-hidden="true">✦</div><div class="sm-level-prize" aria-hidden="true">'+meta.icon+'</div>'+
 '<span class="sm-level-result-label">เปิดกล่องสำเร็จ!</span><h2>'+meta.label+'</h2><strong class="sm-level-result-value">'+meta.value+'</strong><p>'+meta.detail+'</p>'+
 '<div class="sm-level-reward-foot"><span>เลเวลเมือง '+l.level+'</span><span>เหลือ '+l.pending.length+' กล่อง</span></div>'+
 '<small class="sm-level-odds">อย่าลืมบันทึกเมืองเพื่อเก็บรางวัลในเซฟ</small>'+
 '<div class="sm-level-actions">'+(l.pending.length?'<button id="cityCrateContinue" class="primary">เปิดกล่องต่อ 🎁</button>':'')+
 '<button id="cityCrateSave">บันทึกเมือง</button>'+
 '<button id="cityCrateDone" class="'+(l.pending.length?'':'primary')+'">กลับไปสร้างเมือง</button></div></div>');
 if(l.pending.length)$('cityCrateContinue').onclick=openCityCrateModal;
 $('cityCrateSave').onclick=openCloudSaveDialog;
 $('cityCrateDone').onclick=closeModal;
}
function openCityCrateModal(){
 const l=cityLevelStatus(),has=l.pending.length>0;
 if(has)acknowledgeCityLevelCelebration();
 modal('<div class="sm-level-reward"><div class="sm-level-kicker">SMCITY · CITY LEVEL '+l.level+'</div>'+
 '<div class="sm-level-shine" aria-hidden="true">✦</div><div class="sm-level-chest" aria-hidden="true">🎁</div>'+
 '<h2>'+(has?'กล่องสุ่มรางวัลเมือง':'เลเวลเมือง '+l.level)+'</h2>'+
 '<p>'+(has?'คุณปลดล็อกกล่องแล้ว กดเปิดเพื่อรับ 1 จาก 3 รางวัล':'เพิ่มประชากรให้ถึงเป้า และทำภารกิจสำเร็จอย่างน้อย 80% เพื่อเลเวลอัปทันที ไม่ต้องรอปิดวัน')+'</p>'+
 '<div class="sm-level-reward-foot"><span>ประชากรสูงสุด '+fmt(l.peakPopulation)+' / '+fmt(l.next)+' คน</span><span>ภารกิจขณะนี้ '+Math.round(l.missionRate)+'% · เกณฑ์ ≥80%</span></div>'+
 '<div class="sm-level-reward-list"><span>฿ เงิน 1 ล้าน</span><span>🏎️ รถ F1 ทั้ง 4 แบบ</span><span>✦ แยก AI +1 โควต้า</span></div>'+
 '<small class="sm-level-odds">โอกาสออกรางวัลแต่ละประเภทเท่ากัน · 1 กล่องต่อ 1 เลเวล</small>'+
 '<div class="sm-level-actions">'+(has?'<button id="cityCrateOpen" class="primary">เปิดกล่อง ('+l.pending.length+' กล่อง) ✨</button>':'')+
 '<button id="cityCrateClose">กลับไปเล่น</button></div></div>');
 if(has)$('cityCrateOpen').onclick=()=>{const reward=claimCityCrate();if(reward)openCityCrateResult(reward);};
 $('cityCrateClose').onclick=closeModal;
}
function openAICreditInfo(){
 const l=cityLevelStatus();
 modal('<div class="sm-level-reward sm-ai-credit-info"><div class="sm-level-kicker">SMCITY · AI UPGRADE QUOTA</div>'+
 '<div class="sm-level-shine" aria-hidden="true">✦</div><div class="sm-level-prize" aria-hidden="true">✦</div>'+
 '<h2>โควต้าแยก AI</h2><strong class="sm-level-result-value">'+fmt(l.aiCredits)+' โควต้า</strong>'+
 '<p>ใช้ 1 โควต้าแทนเงิน 1,000,000 บาทได้ที่ทางแยกที่ยังไม่มี AI · ถอด AI เพื่อคืนโควต้าไปติดตั้งที่แยกอื่นฟรี · โควต้าไม่หมดอายุ</p>'+
 '<div class="sm-level-actions"><button type="button" id="cityAiCreditClose" class="primary">เลือกแยกบนแผนที่</button></div></div>');
 $('cityAiCreditClose').onclick=closeModal;
}

// SMCITY 5.0: a result day is 06:00–06:00; calendars and shifts keep running.
function performanceDay(at=state.time){return Math.floor((at-360)/1440);}
function newPerformanceDay(day=performanceDay()){return{day,total:0,ontime:0,late:0,missed:0,unavailable:0,cancelled:0,byKind:{},reportFailed:false};}
function ensurePerformance(){
 if(!state.performance||state.performance.version!==5)state.performance={version:5,current:newPerformanceDay(),previous:null,official:100,incomeFactor:1,complaints:{},nextCheck:state.time};
 const p=state.performance;
 // Existing v5 saves included tourist activity in city-wide Performance.
 // Remove only that known group, once, without discarding the citizen results.
 if(p.dailyCitizenOnly!==true){
  for(const d of [p.current,p.previous]){
   const tourist=d?.byKind?.tourist;
   if(!tourist)continue;
   d.total=Math.max(0,(d.total||0)-(tourist.total||0));
   d.ontime=Math.max(0,(d.ontime||0)-(tourist.ontime||0));
   delete d.byKind.tourist;
  }
  if(p.previous?.total>0)p.official=100*p.previous.ontime/p.previous.total;
  p.dailyCitizenOnly=true;
 }
 return p;
}

const MISSION_SUCCESS_BONUS=500;
let missionMoodActiveFlights=0;
let missionFailureSummaryCollapsed=false;
function missionFailureLabel(kind,reason){
 // Compact text reflects the exact result reason; no extra failures are inferred.
 const raw=String(reason||'').trim();
 const category=kind==='ใช้บริการ / พักผ่อน'&&raw.includes(' · ')?raw.split(' · ')[0].trim():kind;
 if(/บริการหรือที่จอดเต็ม|จำนวนผู้ใช้บริการและการจองเต็ม|ยังไม่มีอาคาร|ไม่มีอาคารที่มีทั้งบริการและที่จอดว่าง/.test(raw))return category+'ไม่พอ';
 if(raw.includes('ที่จอดปลายทางเต็ม'))return 'ที่จอด'+category+'ไม่พอ';
 if(raw.includes('ไม่มีสถานที่เปิด'))return category+'ปิด';
 if(raw.includes('ถนนเชื่อมไปไม่ถึง')||raw.includes('ไม่มีเส้นทาง'))return category+'ไปไม่ถึง';
 if(raw.includes('ที่จอดเต็ม'))return category+'ที่จอดเต็ม';
 if(raw.includes('เลยเวลา')||raw.includes('ช้ากว่า')||raw.includes('มาสาย')||raw.includes('ไปสาย')||raw.includes('ไม่ทัน'))return category+'สาย';
 if(raw.includes('เวลาในตารางไม่พอ')||raw.includes('หมดเวลา'))return category+'หมดเวลา';
 if(raw.includes('ยกเลิก'))return category+'ยกเลิก';
 return category==='อื่น ๆ'?'สาเหตุอื่น':(raw.split(' · ').pop()||'ไม่ระบุสาเหตุ').slice(0,42);
}
function groupMissionFailures(rows=[]){
 const groups=new Map();
 for(const item of rows){
  if(!(item.count>0))continue;
  const label=missionFailureLabel(item.kind,item.reason);
  const group=groups.get(label)||{count:0,reason:item.reason};
  group.count+=item.count;
  groups.set(label,group);
 }
 return [...groups].sort((a,b)=>b[1].count-a[1].count||a[0].localeCompare(b[0],'th'));
}
function renderMissionFailureSummary(day,failedCount){
 const holder=$('missionFailureSummary'),toggle=$('missionFailureToggle');
 if(!holder||!toggle)return;
 const show=failedCount>0;
 toggle.hidden=!show;
 const expanded=show&&!missionFailureSummaryCollapsed;
 toggle.setAttribute('aria-expanded',String(expanded));
 toggle.textContent=expanded?'⌃':'⌄';
 toggle.title=expanded?'หุบสาเหตุไม่สำเร็จ':'แสดงสาเหตุไม่สำเร็จ';
 holder.hidden=!expanded;
 if(!expanded)return;
 const record=day?.outcomeDetails?.failed;
 const groups=new Map();
 for(const [key,data] of groupMissionFailures(record?.groups))groups.set(key,data);
 const notRecorded=Math.max(0,failedCount-Math.max(0,record?.count||0));
 if(notRecorded)groups.set('ไม่ทราบสาเหตุย้อนหลัง',{count:notRecorded,reason:'ข้อมูลก่อนเริ่มบันทึกสาเหตุ'});
 const badges=[...groups].sort((a,b)=>b[1].count-a[1].count||a[0].localeCompare(b[0],'th')).map(([name,data])=>
  '<span class="city-mission-failure-badge" title="'+missionDetailEscape(data.reason)+'">'+
  missionDetailEscape(name)+' <b>'+fmt(data.count)+'</b> ครั้ง</span>').join('');
 const html=badges||'<span class="city-mission-failure-badge">ยังไม่มีรายละเอียดสาเหตุ</span>';
 setUIHtml(holder,html);
}
function updateMissionMoodHud(){
 // Every counter comes from the same decided resident journeys as the HUD score.
 const d=ensurePerformance().current;
 const completed=Math.max(0,Math.floor(d?.total||0));
 const successCount=Math.min(completed,Math.max(0,Math.floor(d?.ontime||0)));
 const failedCount=completed-successCount;
 const success=$('missionSuccessCount'),failed=$('missionFailedCount'),ratio=$('missionMoodValue'),toolbar=$('happy');
 if(success)success.textContent=fmt(successCount);
 if(failed)failed.textContent=fmt(failedCount);
 renderMissionFailureSummary(d,failedCount);
 const rate=currentMissionScore(),score=rate===null?'—':String(Math.round(rate));
 if(ratio)ratio.textContent=score+'%';
 if(toolbar)toolbar.innerHTML=score+'<em>%</em>';
}
function clearMissionMoodFlights(){
 const layer=$('missionMoodFlights');
 if(layer)layer.textContent='';
 missionMoodActiveFlights=0;
}
function showMissionMoodFlight(c,v,outcome){
 // Same visibility switch as vehicle status emojis. Never change rewards or
 // counters based on whether the effect is on, off or outside the viewport.
 if(!carStatusDiamondsVisible||typeof document.createElement!=='function'||document.hidden||missionMoodActiveFlights>=12)return;
 const layer=$('missionMoodFlights'),collector=$('missionMoodCollector');
 if(!layer||!collector||typeof layer.appendChild!=='function'||typeof collector.getBoundingClientRect!=='function')return;
 let pose=null;
 if(v&&v.id!=='unstarted'&&Number.isFinite(v.id))pose=vehiclePosition(v);
 if(!pose){
  const target=state.buildings.get(v?.toId)||state.buildings.get(c.locationId)||state.buildings.get(c.homeId);
  if(target)pose={x:target.x+1,y:target.y+1,altitude:0};
 }
 if(!pose||!Number.isFinite(pose.x)||!Number.isFinite(pose.y))return;
 const at=screen(pose.x,pose.y,(pose.altitude||0)*6.5),end=collector.getBoundingClientRect();
 if(!at||!Number.isFinite(at[0])||!Number.isFinite(at[1])||at[0]<0||at[0]>innerWidth||at[1]<0||at[1]>innerHeight||!end.width)return;
 const toX=end.left+end.width/2,toY=end.top+end.height/2;
 const flight=document.createElement('span');
 flight.className='smcity-mood-flight'+(outcome==='ontime'?' is-success':' is-failed');
 flight.textContent=outcome==='ontime'?'❤️ +500฿':'😡';
 flight.style.left=at[0]+'px';flight.style.top=at[1]+'px';
 if(typeof flight.style.setProperty!=='function')return;
 flight.style.setProperty('--mood-dx',(toX-at[0])+'px');
 flight.style.setProperty('--mood-dy',(toY-at[1])+'px');
 flight.style.setProperty('--mood-dx28',((toX-at[0])*.28)+'px');
 flight.style.setProperty('--mood-dy28',((toY-at[1])*.28)+'px');
 flight.style.setProperty('--mood-dx87',((toX-at[0])*.87)+'px');
 flight.style.setProperty('--mood-dy87',((toY-at[1])*.87)+'px');
 missionMoodActiveFlights++;
 layer.appendChild(flight);
 let done=false;
 const finish=()=>{
  if(done)return;
  done=true;flight.remove();missionMoodActiveFlights=Math.max(0,missionMoodActiveFlights-1);
  if(carStatusDiamondsVisible&&typeof collector.animate==='function')collector.animate([{transform:'scale(1)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:270,easing:'ease-out'});
 };
 flight.addEventListener('animationend',finish,{once:true});
 setTimeout(finish,1300); // Inactive browser tabs must never accumulate particles.
}
function personalPerformance(c){
 const p=c.performance;if(!p)return 100;
 const d=p.current?.total?p.current:p.previous;
 return d?.total?100*d.ontime/d.total:100;
}
function incomeFactor(){return ensurePerformance().incomeFactor;}
function recordPerformance(c,key,kind,outcome){
 const p=ensurePerformance(),day=p.closing?p.current.day:performanceDay();
 if(!c.performance)c.performance={current:newPerformanceDay(day),previous:null,keys:{}};
 const own=c.performance;
 if(own.current.day!==day){own.previous=own.current;own.current=newPerformanceDay(day);}
 const id=day+':'+key;if(own.keys[id])return false;own.keys[id]=true;
 for(const k of Object.keys(own.keys))if(+k.split(':')[0]<day-2)delete own.keys[k];
 // Tourist results remain in personal tourism records but never create citizen
 // hearts/angry-face outcomes or contribute to the city mission percentage.
 const cityMission=c.resident&&!c.tourist&&['work','leisure','home'].includes(kind);
 for(const d of cityMission?[p.current,own.current]:[own.current]){
  d.total++;d[outcome]=(d[outcome]||0)+1;
  const group=d.byKind[kind]||(d.byKind[kind]={total:0,ontime:0});group.total++;if(outcome==='ontime')group.ontime++;
 }
 return true;
}
function serviceAvailability(c,kind,origin=c.locationId||c.homeId,ignoreHours=false){
 const source=state.buildings.get(origin),all=[...state.buildings.values()].filter(b=>CATALOG[b.key].kind===kind&&b.id!==origin);
 if(!all.length)return{reason:'missing'};
 const open=all.filter(b=>ignoreHours||serviceWindow(kind,state.time));if(!open.length)return{reason:'closed'};
 const free=open.filter(b=>b.visitors.size+b.reservedService<CATALOG[b.key].service&&parkingFree(b)>0);
 if(!free.length)return{reason:'full',detail:open.every(b=>b.visitors.size+b.reservedService>=CATALOG[b.key].service)?'จำนวนผู้ใช้บริการและการจองเต็ม':open.every(b=>parkingFree(b)<=0)?'ที่จอดปลายทางเต็ม':'ไม่มีอาคารที่มีทั้งบริการและที่จอดว่าง'};
 free.sort((a,b)=>Math.abs(a.x-(source?.x||0))+Math.abs(a.y-(source?.y||0))+destinationRoadPenalty(a)-Math.abs(b.x-(source?.x||0))-Math.abs(b.y-(source?.y||0))-destinationRoadPenalty(b));
 for(const b of free){const path=tripRoute(origin,b.id,null,null,c.id);if(path)return{building:b,path,estimate:travelEstimate(path)};}
 return{reason:'route'};
}
function complaintReason(reason){return({missing:'ยังไม่มีอาคาร',full:'บริการหรือที่จอดเต็ม',route:'ถนนเชื่อมไปไม่ถึง',closed:'ไม่มีสถานที่เปิดในช่วงนี้'})[reason]||reason;}
function registerComplaint(c,kind,reason){
 const p=ensurePerformance(),key=kind+':'+reason+':'+c.homeId;
 let issue=p.complaints[key];
 if(!issue||issue.resolvedAt!=null){issue=p.complaints[key]={key,kind,reason,origin:c.locationId||c.homeId,homeId:c.homeId,firstAt:state.time,dueAt:state.time+1440,people:[],reports:0};addNews(KINDS[kind].name+' · '+complaintReason(reason)+' ใกล้บ้าน #'+c.homeId+' · แก้ภายใน 24 ชั่วโมง');}
 if(!issue.people.includes(c.id))issue.people.push(c.id);
 return issue;
}
function startComplaintTrip(c,step,reason,detail=null){
 const run=c.lifeRun;if(!run)return false;
 // No government building or reporter car. Every missing service is recorded
 // automatically as an unsuccessful mission and a 24-hour shortage notice.
 const issue=registerComplaint(c,step.kind,reason);
 step.complaintKey=issue.key;issue.reports++;
 c.problem=KINDS[step.kind].name+' · '+(detail||complaintReason(reason));
 unstartedResult(c,step,'unavailable',c.problem);
 lifeAdvance(c);return false;
}
function refreshComplaints(force=false){
 const p=ensurePerformance();if(!force&&state.time<p.nextCheck)return;p.nextCheck=state.time+15;
 const pending=Object.values(p.complaints).filter(i=>i.resolvedAt==null);
 const scan=force?pending:pending.slice(p.scanCursor||0,(p.scanCursor||0)+8);
 p.scanCursor=force||!pending.length?0:((p.scanCursor||0)+8)%pending.length;
 for(const issue of scan){
  if(issue.resolvedAt!=null)continue;
  const c=state.citizens.get(issue.people[0]);
  if(!c||!state.buildings.has(issue.origin)){issue.resolvedAt=state.time;continue;}
  const status=serviceAvailability(c,issue.kind,issue.origin,issue.reason!=='closed');
  if(!status.building&&issue.dueAt<=state.time)p.current.overdue=true;
  if(status.building){issue.resolvedAt=state.time;addNews('แก้ไขแล้ว · '+KINDS[issue.kind].name+' ใกล้บ้าน #'+issue.homeId);}
 }
 // Closed reports are retained for one round for inspection, never unbounded.
 for(const [key,issue]of Object.entries(p.complaints))if(issue.resolvedAt!=null&&state.time-issue.resolvedAt>1440)delete p.complaints[key];
}
function settleExpiredMissionResults(){
 const p=ensurePerformance();if(performanceDay()<=p.current.day)return;
 // Finalize attendance before tax is measured, while keeping the closing-day
 // score and the population that earned that day's income unchanged.
 const wasClosing=p.closing;p.closing=true;
 try{
  for(const v of state.vehicles.values()){
   const c=state.citizens.get(v.citizenId);
   if(c?.resident&&!c.removed&&!v.resultDone&&v.arrivedAt==null&&['work','leisure','home'].includes(v.kind)&&Number.isFinite(v.deadline)&&v.deadline<state.time){
    const b=state.buildings.get(v.toId),outcome=v.kind==='leisure'&&!b?'missed':arrivalOutcome(v,c,b);
    const reason=outcome==='missed'&&v.kind==='work'?'หมดกะทำงานก่อนปิดรอบ 06:00':'เลยเวลานัดหมายก่อนปิดรอบ 06:00';
    journeyResult(c,v,outcome,reason);
   }
  }
 }finally{p.closing=wasClosing;}
}
function closePerformanceDay(){
 const p=ensurePerformance(),day=performanceDay();if(day<=p.current.day)return false;
 // A passed deadline is already a known failure. Unexpired trips carry on.
 settleExpiredMissionResults();p.closing=true;
 refreshComplaints(true);p.closing=false;
 p.previous=p.current;
 if(p.previous.total)p.official=100*p.previous.ontime/p.previous.total;
 p.incomeFactor=p.previous.overdue?.5:1;
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed||c.tourist)continue;
  const stats=c.performance?.current;
  if(stats?.day===p.previous.day&&stats.total&&100*stats.ontime/stats.total<40&&!c.movingOut){c.movingOut=true;c.state='เตรียมย้ายออก · Performance ต่ำกว่า 40%';schedule(c,state.time+1,'moveOut');}
  if(c.performance){c.performance.previous=stats;c.performance.current=newPerformanceDay(day);}
 }
 p.current=newPerformanceDay(day);
 missionFailureSummaryCollapsed=false;
 // At 06:00, the citizen mission counter and displayed score start a fresh day
 // together. Clear only transient visuals; the previous day's ledger is saved.
 clearMissionMoodFlights();
 updateMissionMoodHud();
 addNews('ปิดรอบ 06:00 · Performance '+Math.round(p.official)+'% · รายได้รอบใหม่ '+Math.round(p.incomeFactor*100)+'%');
 return true;
}
function performanceInspector(){
 const p=ensurePerformance(),d=p.current,issues=Object.values(p.complaints).filter(i=>i.resolvedAt==null);
 return '<span class="tag">ประสิทธิภาพการเดินทาง</span><h2>ภารกิจ '+(currentMissionScore()===null?'—':Math.round(currentMissionScore()))+'%</h2>'+row('คะแนนขณะนี้','ทริปที่ตัดสินผลแล้วในวันนี้ · ไม่ต้องรอ 06:00')+row('ผลวันก่อน',Math.round(p.official)+'% (ปิดรอบเวลา 06:00)')+row('วันนี้ตรงเวลา',d.ontime+' / '+d.total+' ทริป')+row('วันนี้ไม่สำเร็จ',(d.total-d.ontime)+' ทริป')+row('รายได้รอบนี้',Math.round(p.incomeFactor*100)+'%')+'<p>เดินทางได้ 3 ชั่วโมงตั้งแต่เริ่มภารกิจ รวมรอออกจากอาคาร · ใช้บริการครบหลังจอดจึงสำเร็จ · งานต้องถึงก่อนหมดกะ</p><p>ทุกทริปน้ำหนักเท่ากัน · ถึงสาย = ไม่สำเร็จ · ต่ำกว่า 80% งดรับนักท่องเที่ยว ต่ำกว่า 70% งดรับประชาชนเพิ่ม</p><h3>เรื่องร้องเรียนค้าง '+issues.length+' เรื่อง</h3>'+issues.map(i=>'<p><b>'+KINDS[i.kind].name+' · '+complaintReason(i.reason)+'</b><br>ใกล้บ้าน #'+i.homeId+' · '+i.people.length+' คน · '+(i.dueAt>state.time?'เหลือ '+Math.ceil(i.dueAt-state.time)+' นาที':'เกินกำหนด')+'</p>').join('')+'<p>ระบบบันทึกปัญหาบริการอัตโนมัติ · หากค้างเกิน 24 ชั่วโมง รายได้วันถัดไป 50% · ค่าดูแลคิดเต็ม</p>';
}
function migratePerformance(saved){
 state.performance=saved?.version===5?saved:null;
 const p=ensurePerformance();
 if(![0,.5,1].includes(p.incomeFactor))p.incomeFactor=1;
 if(p.incomeFactor===0)p.incomeFactor=p.previous?.overdue?.5:1; // retired report-trip penalty
 if(!Number.isFinite(p.official))p.official=100;
 if(!p.complaints||typeof p.complaints!=='object')p.complaints={};
 p.nextCheck=state.time;
 // Preserve every live vehicle, reservation and itinerary. Only unused future
 // calendars adopt 5.0. Legacy result arrays never become retroactive failures.
 for(const c of state.citizens.values()){
  if(c.tourist||!c.resident||c.removed)continue;
  for(const key of Object.keys(c.lifePlans||{}))if(+key>Math.floor(state.time/1440)&&c.lifeRun?.day!==+key&&c.lifePlans[key]?.version!==500){c.scheduled.delete(+key);delete c.lifePlans[key];}
  c.performanceVersion=5;
 }
 state.events=state.events.filter(e=>e.action!=='lifeStart'||e.day<=Math.floor(state.time/1440)||state.citizens.get(e.citizenId)?.lifePlans?.[e.day]);eventHeapify();
 if(!saved)state.missionStats=newMissionStats();
}


/* Mayor 7.0 preview — isolated from route/vehicle simulation. */
const mayorModule=window.SMMayorCore;
const mayorEngine=mayorModule?.createMayorCore(
 mayorModule.MAYOR_EVENTS.filter(e=>!['admin-rain','people-welcome'].includes(e.id)),
 ()=>{state.mayorSeed=(Math.imul(state.mayorSeed||1723951,1664525)+1013904223)>>>0;return state.mayorSeed/4294967296;}
);
let mayorPanelMode='',mayorViewedIssue=null,mayorAutoCity=null,mayorAutoDay=null,mayorReport='',mayorRenderKey='',mayorNextTaskCheck=-Infinity;
let mayorSuspensionSeen=null,mayorSuspensionDetails=false;
// The first mayor question is the last entry popup, after the city is ready.
let mayorEntryPending=true;
function mayorEntryBlocked(){return mayorEntryPending||window.SMGameAuthLocked||$('smcityWelcome')?.hidden===false||$('lessonChoice')?.open||guide?.city===state;}
function mayorAutoBlocked(){return !!(mayorEntryBlocked()||$('missionDailyAuto')||document.querySelector('dialog[open]'));}
const mayorTitles={level:'ภารกิจหลัก',status:'สถานะนายก',issues:'บริหารเมือง',effects:'สถานะพิเศษ',history:'ประวัติ'};

const MAYOR_ICON_PATHS={
 level:'<path d="M5 21V4m0 1c5-4 9 4 15 0l-2 5 2 4c-6 4-10-4-15 0"/>',
 status:'<path d="m12 2 8 4v6c0 5-5 8-8 10-3-2-8-5-8-10V6Z"/><path d="m8 10 2.5 2 1.5-4 1.5 4 2.5-2-1 5H9Z"/>',
 issues:'<path d="M3 9h18l-9-6-9 6Zm2 11h14M7 11v6m5-6v6m5-6v6"/>',
 effects:'<path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z"/>',
 history:'<path d="M5 3h13v17H7a2 2 0 0 1-2-2V3Zm0 15c0-1 1-2 2-2h11M9 7h5m-5 4h4"/>',
 admin:'<path d="M4 20h16M6 20V8h12v12M4 8l8-5 8 5M10 12v5m4-5v5"/>',
 image:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M20 3v4m-2-2h4"/>',
 fame:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9L12 3Z"/>',
 government:'<path d="M3 20h18M5 17h14M7 17V9m5 8V9m5 8V9M3 9h18l-9-6-9 6Z"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
 business:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-11 0v2h4v-2"/>',
 integrity:'<path d="M12 3v18M4 21h16M4 7h16M7 7l-4 8h8L7 7Zm10 0-4 8h8l-4-8Z"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 next:'<path d="m9 5 7 7-7 7"/>',
 back:'<path d="m15 5-7 7 7 7"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};
const MAYOR_MODE_ART={level:'🚩',status:'🎖️',issues:'🏛️',effects:'⚡',history:'📜'};
function mayorModeIcon(mode){return '<span class="mayor-mode-art" aria-hidden="true">'+MAYOR_MODE_ART[mode]+'</span>';}
function mayorIcon(key){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(MAYOR_ICON_PATHS[key]||MAYOR_ICON_PATHS.issues)+'</svg>';}
function mayorCategoryLabel(id){return '<span class="mayor-category-icon" data-kind="'+id+'">'+mayorIcon(id)+'</span><span>'+mayorEsc(mayorModule.MAYOR_CATEGORIES[id]||id)+'</span>';}
function mayorOutcomeParts(o){
 const arr=[];if(!o)return arr;
 if(o.money)arr.push({text:(o.money>0?'+':'')+mayorFmt(o.money)+' บาท',tone:o.money>0?'good':'bad'});
 for(const [k,v] of Object.entries(o.scores||{}))if(v)arr.push({text:mayorModule.MAYOR_CATEGORIES[k]+' '+(v>0?'+':'')+v,tone:v>0?'good':'bad'});
 for(const e of o.effects||[])arr.push({text:mayorOutcome({effects:[e]}),tone:e.kind==='populationBlock'||e.kind==='touristBlock'||e.value<0?'bad':'good'});
 return arr;
}
function mayorChips(o){const a=mayorOutcomeParts(o);return a.length?a.map(v=>'<span class="mayor-chip '+v.tone+'">'+mayorEsc(v.text)+'</span>').join(''):'<span class="mayor-chip neutral">ไม่เปลี่ยนแปลง</span>';}
// Presentation only: stable per issue; preserve original indices used by choose() and saved tasks.
function mayorDisplayOptions(options,issue){
 const a=options.filter(o=>!o.legacyHidden);
 let seed=2166136261;
 const key=String(issue.eventId)+'|'+String(issue.id)+'|'+String(issue.day);
 for(let j=0;j<key.length;j++)seed=Math.imul(seed^key.charCodeAt(j),16777619)>>>0;
 for(let j=a.length-1;j>0;j--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const k=Math.floor(seed/4294967296*(j+1));[a[j],a[k]]=[a[k],a[j]];}
 return a.sort((x,y)=>Number(!!y.noRisk)-Number(!!x.noRisk));
}
const MAYOR_BRIEF_CONTEXT={
  "admin-rain": "ยังไม่รู้ว่าฝนจะตกหนักแค่ไหน แต่ต้องเตรียมอุปกรณ์ก่อนฝนมา",
  "image-interview": "ผู้ผลิตรายการเสนอเงิน 700,000 บาท แต่ยังไม่บอกว่าจะมีสิทธิ์ควบคุมเนื้อหามากแค่ไหน",
  "image-party": "ผู้สนับสนุนเสนอช่วยจัดงานและให้เงินเมืองอีก 80,000 บาท",
  "fame-food": "ผู้จัดเสนอเงิน 1,500,000 บาท หากได้เลือกร้านที่จะร่วมงานเอง",
  "fame-news": "ยังไม่ได้ตกลงกันว่าใครจะเป็นคนกำหนดเนื้อหาข่าว",
  "government-home": "สร้างให้ครบก่อน 06:00 น. วันถัดไป หากไม่สำเร็จต้องคืนเงินที่รับมา",
  "government-landmark": "สร้างให้เสร็จก่อน 06:00 น. วันถัดไป หากไม่สำเร็จต้องคืนเงินที่รับมา",
  "people-cost": "เครือข่ายค้าปลีกเสนอเงิน 1,400,000 บาท แลกกับการโปรโมตโครงการของเครือข่ายเพียงรายเดียว",
  "business-restaurant": "รายได้ปกติจากทริปที่สำเร็จคือ 500 บาท ก่อนคิดบัพหรือผลพิเศษอื่น ๆ",
  "integrity-donor": "เขาเสนอเงิน 150,000 บาท ขอให้เก็บเรื่องนี้เป็นความลับ แต่ยังไม่บอกว่าต้องการสิทธิพิเศษอะไร",
  "integrity-audit": "เงินที่ต้องตรวจและเรียกคืนคือ 50,000 บาท มีคนเสนอเงิน 150,000 บาทให้ปิดเรื่อง",
  "admin-crossing": "บริษัทอุปกรณ์จราจรเสนอเงิน 1,200,000 บาท หากได้ทดลองระบบก่อนบริษัทอื่น ยังไม่มีผลทดสอบเปรียบเทียบ",
  "admin-audit-cost": "ยังไม่รู้ว่ารายจ่ายรายการไหนผิดปกติ",
  "admin-bridge-review": "ยังไม่มีรายงานว่าสะพานเสียหาย การตรวจครั้งนี้เป็นการป้องกันไว้ก่อน",
  "admin-training": "สถาบันการศึกษาเสนอเงินช่วยอบรม 250,000 บาท ไม่บังคับให้เลือกผู้รับเหมา",
  "admin-city-fair": "เป้าหมายคือทำภารกิจเดินทางให้สำเร็จ 90% วันนี้ หรือขอคำแนะนำโดยไม่ชิงรางวัลก็ได้",
  "image-birthday": "กลุ่มทุนเสนอเงินเข้าเมือง 100,000 บาท หากจัดงานตามข้อเสนอของกลุ่ม",
  "image-photo": "ภาพรถหรูยังไม่ใช่หลักฐานว่าใช้เงินเมืองผิดปกติ",
  "image-award": "สมาคมเสนอเงิน 80,000 บาทพร้อมรางวัล หรือเงินสนับสนุน 50,000 บาทหากไม่ขึ้นเวที ยังไม่เปิดเผยวิธีตัดสินรางวัล",
  "image-rumor": "ยังไม่มีหลักฐานยืนยันว่าข่าวลือเป็นจริง",
  "fame-tour-film": "เมืองสามารถเรียกค่าถ่ายทำตามอัตราที่ประกาศไว้ 900,000 บาท",
  "fame-festival-sponsor": "ผู้จัดเสนอเงิน 200,000 บาทแลกพื้นที่โฆษณา หรือ 100,000 บาทหากปรับงานให้รบกวนชาวบ้านน้อยลง",
  "government-visit": "รัฐบาลมีข้อเสนอเงินช่วยเมือง 1,000,000 บาท ไม่ผูกกับการจัดซื้อ",
  "government-fund-return": "เลือกช่วยเงิน 100,000 หรือ 25,000 บาท หรือชวนคนอื่นร่วมบริจาคแทนได้",
  "people-petition": "คนที่ติดต่อมายังไม่ได้ยืนยันว่าจะย้ายเข้าเมือง",
  "people-recreation": "มูลนิธิเสนอเงิน 600,000 บาท ให้ทุกชุมชนเข้าร่วมได้โดยไม่ขอเลือกผู้เข้าร่วมเอง",
  "business-food-cost": "ผู้ค้าส่งเสนอเงิน 1,600,000 บาท หากเมืองแนะนำร้านค้าให้ซื้อจากเขาเพียงเจ้าเดียว",
  "business-mall-sponsor": "ผู้จัดมีอีกข้อเสนอคือจ่ายค่าจัดงาน 850,000 บาท ตามอัตราเดียวกับรายอื่น",
  "business-invest-office": "เงินจากนักลงทุนมีเงื่อนไขว่าต้องสร้างสำนักงานให้ครบ",
  "integrity-contract": "ข้อเสนอเดิมให้เงิน 120,000 บาท ส่วนข้อเสนอสูงสุด 2,000,000 บาท มีเงื่อนไขว่าต้องใช้สัญญาฉบับเดิม",
  "integrity-documents": "ยังไม่รู้ว่าเอกสารหายโดยตั้งใจหรือเป็นความผิดพลาด",
  "integrity-donation": "ผู้ติดต่อเสนอเงิน 90,000 บาท แต่ไม่ระบุชื่อผู้ให้",
  "integrity-tender": "บริษัทเสนอเงิน 150,000 บาทแลกสิทธิ์พิจารณาก่อนคู่แข่ง ยังไม่ได้ประกาศผู้ชนะ",
  "integrity-audit-government": "รัฐบาลมีเงินช่วยจัดทำเอกสารบัญชี 150,000 บาท ตามระเบียบปกติ",
  "government-liaison-daily": "รัฐบาลมีเงินสนับสนุน 200,000 บาทตามสิทธิของเมือง ไม่จำเป็นต้องมีโครงการก่อสร้าง",
  "business-new-market-daily": "สมาคมการค้าเสนอเงิน 450,000 บาทโดยไม่ขอสิทธิพิเศษเรื่องที่ดินหรือใบอนุญาต",
  "night-power": "ทีมช่างตามขั้นตอนปกติใช้งบ 65,000 บาท ส่วนบริษัทเดิมคิด 35,000 บาทหากไม่ต้องเทียบราคา",
  "night-road": "ยังไม่รู้ว่ารถจะกลับมาไหลได้เองหรือจำเป็นต้องส่งทีมไปช่วย",
  "night-tourist": "ทางเลือกหนึ่งใช้เงินชดเชย 65,000 บาทแบบเปิดเผย อีกข้อเสนอคือจ่าย 45,000 บาทแลกกับการไม่เผยแพร่เรื่อง",
  "night-leak": "เอกสารที่นักข่าวมีอยู่ยังไม่ครบ จึงยังสรุปไม่ได้ว่ามีความผิดจริงหรือไม่",
  "image-community": "เจ้าของกิจการในงานเสนอเงินสนับสนุน 40,000 บาท อีกข้อเสนอจากผู้จัดคือ 350,000 บาทสมทบกองทุนชุมชนโดยไม่ขอเปลี่ยนแผนงาน",
  "people-complaint": "คำร้องยังรอการจัดลำดับและคำตอบ องค์กรสาธารณประโยชน์เสนอเงินสมทบระบบรับเรื่อง 300,000 บาทโดยไม่ขอเข้าถึงข้อมูล",
  "business-casino-deal": "กลุ่มทุนเสนอเงิน 200,000 บาทในข้อเสนอหลัก หรือเจรจาข้อตกลงทั่วไปวงเงิน 80,000 บาท พร้อมขอสนับสนุนกิจการ",
  "business-monopoly": "ผู้ค้ารายใหญ่เสนอ 180,000 บาท หากเมืองลดการสนับสนุนร้านรายย่อย และมีทางเจรจาแบบไม่ผูกขาดวงเงิน 60,000 บาท",
  "integrity-gift-supplier": "ผู้รับเหมาเสนอ 160,000 บาทนอกข้อตกลง หรือเปลี่ยนเป็นเงินบริจาคเปิดเผย 50,000 บาท หากยอมปรับรูปแบบการสนับสนุน",
  "integrity-relative": "คนใกล้ชิดต้องการข้ามการพิจารณาตามปกติ และเสนอเงินเข้าคลัง 100,000 บาทหากอนุมัติผลประโยชน์",
  "integrity-public-ledger": "สื่อขอให้ประชาชนตรวจสอบรายการเงินเข้าออก มีกองทุนเสนอทุนระบบบัญชีเปิด 550,000 บาทพร้อมเปิดเผยผู้ให้ทุน",
  "integrity-secret-deal": "ตัวแทนเสนอเงิน 250,000 บาทแลกกับการพิจารณาเป็นพิเศษ หรือเจรจาเปลี่ยนเป็นสัญญาเปิดเผยวงเงิน 80,000 บาท",
  "integrity-clerk": "มีเงินที่ต้องเรียกคืน 50,000 บาท และข้อเสนอ 180,000 บาทหากยุติเรื่องโดยไม่เดินหน้าตรวจสอบ",
  "integrity-compensation": "กลุ่มธุรกิจเสนอ 120,000 บาทเข้าคลังเพื่อให้เทศบาลยุติเรื่องร้องเรียน โดยยังไม่มีข้อยุติจากการพิจารณาข้อพิพาทตามปกติ",
  "moral-envelope": "จำนวนที่เสนอเบื้องต้นคือ 750,000 บาทเข้าคลังเมือง ยังไม่มีเอกสารระบุชื่อผู้ให้หรือรายละเอียดที่มาของเงิน",
  "image-friend": "กิจกรรมที่ขอรับงบเป็นกิจกรรมส่วนตัวของเพื่อนนายก ยังไม่ได้ผ่านเกณฑ์การสนับสนุนสาธารณะ",
  "people-night-noise": "ชาวบ้านต้องการลดเสียงรบกวน ขณะผู้ประกอบการยังต้องดำเนินกิจการ ทั้งสองฝ่ายมีผลประโยชน์ที่ต้องนำมาพิจารณา",
  "people-casino": "ชุมชนตั้งคำถามเรื่องสิทธิสนับสนุนกิจการคาสิโน ไม่ใช่เพียงการเปิดหรือปิดกิจการ นายกต้องชั่งน้ำหนักระหว่างรายได้ธุรกิจกับข้อกังวลของชุมชน",
  "night-aid": "ความช่วยเหลือต้องดำเนินการคืนนี้ แต่ยังมีคำขอที่เอกสารไม่ครบ นายกต้องตัดสินใจทั้งเรื่องความเร็วและเกณฑ์การเข้าถึง",
  "moral-community": "ทั้งสองฝ่ายขอความช่วยเหลือจากงบก้อนเดียวกัน การอนุมัติให้ฝ่ายหนึ่งอาจทำให้อีกฝ่ายได้รับงบน้อยลง",
  "fame-visitor": "ผู้มาเยือนร้องเรียนคุณภาพบริการ ตัวแทนกลุ่มทัวร์ต้องการคำตอบและแนวทางจัดการ ไม่ใช่เพียงการประชาสัมพันธ์เมือง",
  "image-gift": "ของขวัญส่งถึงสำนักงานนายกจากผู้ประกอบการ ไม่ใช่รางวัลตามโครงการรัฐ นายกต้องกำหนดวิธีรับ คืน หรือบันทึกให้ตรวจสอบได้"
};
function mayorQuestionScoreMarkup(i,s){
 const score=Math.max(0,Math.min(100,Number(s.scores[i.category])||0)),grade=mayorGrade(score);
 return '<section class="mayor-question-score" data-grade="'+grade+'" aria-label="'+mayorEsc(mayorModule.MAYOR_CATEGORIES[i.category])+' '+score+' จาก 100"><div class="mayor-question-score-main"><div><small>หมวดการตัดสินใจ</small><h3>'+mayorEsc(mayorModule.MAYOR_CATEGORIES[i.category])+'</h3></div><div class="mayor-question-score-value"><small>คะแนนปัจจุบัน</small><strong>'+score+'<span>/100</span></strong></div></div><div class="mayor-question-score-track"><i style="width:'+score+'%"></i></div></section>';
}
function mayorQuestionMarkup(i,d,c){
 const story=String(d?.story||'').replaceAll('{target}',i.target?.name||'อาคารในเมือง');
 let extra=MAYOR_BRIEF_CONTEXT[i.eventId]||'';
 if(!extra&&i.eventId.startsWith('government-grant-'))extra='สร้างให้ครบก่อน 06:00 น. วันถัดไป หากไม่สำเร็จต้องคืนเงินที่รับมา';
 if(!extra&&i.eventId.startsWith('business-association-'))extra='ข้อเสนอส่วนลดมีผลเฉพาะวันนี้';
 const tasks=(d?.choices||[]).map(o=>o.task).filter(Boolean);
 const buildKeys=[...new Set(tasks.filter(t=>t.kind==='build').map(t=>t.key))];
 const facts=['เงินในคลัง '+mayorFmt(c.money)+' บาท'];
 if(tasks.some(t=>t.kind==='performance')&&Number.isFinite(c.performance))facts.push('อัตราเดินทางสำเร็จตอนนี้ '+Math.round(c.performance)+'%');
 for(const key of buildKeys){const name=c.catalog[key]?.name||key;facts.push(name+' ที่มี '+(c.buildingCounts[key]||0)+' แห่ง');const kind=c.catalog[key]?.kind,group=kind==='office'||kind==='factory'?'work':kind;const demand=c.capacityNeed?.(group);if(demand&&!facts.some(v=>v.startsWith('ความจุรวม '+group+' '))) {const label=group==='work'?'งาน':(KINDS[group]?.name||name);facts.push(label+' · ว่าง '+mayorFmt(demand.free)+' / '+mayorFmt(demand.capacity)+' ที่ · ขาด '+mayorFmt(demand.deficit)+' ที่');}}
 return '<p class="mayor-question-text">'+mayorEsc(story)+'</p>'+(extra?'<p class="mayor-question-extra">'+mayorEsc(extra)+'</p>':'')+'<div class="mayor-question-facts"><b>ข้อมูลเมือง</b>'+facts.map(v=>'<span>'+mayorEsc(v)+'</span>').join('')+'</div>';
}
function mayorChoiceMarkup(o,c,s){
 const req=Object.entries(o.requires||{}).map(([k,v])=>mayorModule.MAYOR_CATEGORIES[k]+' '+mayorGrade(v)+' ขึ้นไป').join(' · ');
 const need=Object.entries(o.requiresBuildings||{}).map(([key,n])=>(c.catalog[key]?.name||key)+' '+n+' แห่ง').join(' · ');
 const build=o.task?.kind==='build'?c.catalog[o.task.key]?.cost*o.task.count:0;
 const locked=!o.enabled||mayorLocked();
 const meta=(req?'<span>'+mayorEsc(req)+'</span>':'')+(need?'<span>ต้องมี '+mayorEsc(need)+'</span>':'')+(o.cost?'<span class="mayor-cost">เงินที่ต้องจ่าย '+mayorFmt(o.payable)+' บาท</span>':'')+(o.task&&o.grant?'<span>เงินสนับสนุน '+mayorFmt(o.grant)+' บาท</span>':'')+(build?'<span>ค่าก่อสร้าง '+mayorFmt(build)+' บาท</span>':'')+(o.task?.kind==='performance'?'<span>เป้าหมาย '+o.task.target+'%</span>':'')+(o.task?'<span>ก่อน 06:00 วันถัดไป</span>':'');
 let reason='';if(locked){if(mayorLocked())reason='พักอำนาจ';else if(Object.entries(o.requires||{}).some(([k,n])=>s.scores[k]<n))reason='คะแนนนายกยังไม่ถึงเกณฑ์';else if(Object.entries(o.requiresBuildings||{}).some(([key,n])=>(c.buildingCounts[key]||0)<n))reason='จำนวนอาคารยังไม่ครบ';else if(o.capacityBlock)reason=o.capacityBlock;else if(o.task?.kind==='build'&&!c.canBuild(o.task.key,o.task.count))reason='โควตาก่อสร้างไม่พอ';else reason='เงินหรือเงื่อนไขยังไม่พร้อม';}
 return '<button type="button" class="mayor-choice mayor-option mayor-blind-option" data-mayor-choice="'+o.index+'" '+(locked?'disabled':'')+'><span class="mayor-option-head"><span class="mayor-reply-icon" aria-hidden="true">'+(locked?mayorIcon('lock'):'<svg viewBox="0 0 20 20"><path fill="currentColor" d="M3 3h14v10H8l-4 4v-4H3z"/><path fill="#283349" d="M6 6h8v1H6zm0 3h5v1H6z"/></svg>')+'</span><b>'+mayorEsc(o.title)+'</b><span class="mayor-choice-type">'+(locked?'':mayorIcon('next'))+'</span></span>'+(meta?'<span class="mayor-meta">'+meta+'</span>':'')+(reason?'<small class="mayor-lock-reason">'+mayorEsc(reason)+'</small>':'')+'</button>';
}
function mayorIssueTitle(i,d=mayorModule.MAYOR_EVENTS.find(x=>x.id===i.eventId)){return (d?.title||'เหตุการณ์บริหารเมือง').replaceAll('{target}',i.target?.name||'อาคารในเมือง');}

const MAYOR_SHORT_LABELS={admin:'การบริหาร',image:'ภาพลักษณ์',fame:'ชื่อเสียงเมือง',government:'รัฐบาล',people:'ประชาชน',business:'เจ้าของกิจการ',integrity:'ความโปร่งใส'};
function mayorScoreHud(s){
 let hud=$('mayorScoreHud');
 if(!hud){hud=document.createElement('aside');hud.id='mayorScoreHud';hud.setAttribute('aria-label','คะแนนนายกทั้ง 7 ด้าน');document.body.appendChild(hud);}
 hud.hidden=false;
 const locked=mayorEngine.active(s,state.time),key=Object.values(s.scores).join(',')+'|'+locked+'|'+s.suspendedUntil;
 if(hud.dataset.renderKey===key)return;hud.dataset.renderKey=key;
 hud.innerHTML='<div class="mayor-hud-head">'+mayorIcon('status')+'<b>สถานะนายก</b><small> / 100</small></div>'+Object.keys(mayorModule.MAYOR_CATEGORIES).map(k=>{const value=s.scores[k],grade=mayorGrade(value);return '<div class="mayor-hud-row" data-grade="'+grade+'" title="'+mayorEsc(mayorModule.MAYOR_CATEGORIES[k])+'"><span class="mayor-hud-icon">'+mayorIcon(k)+'</span><span class="mayor-hud-name">'+mayorEsc(MAYOR_SHORT_LABELS[k])+'</span><strong>'+value+'</strong><b class="mayor-hud-grade">'+grade+'</b></div>';}).join('')+(locked?'<div class="mayor-hud-suspended">ถูกพักอำนาจ · ถึง 06:00 วันที่ '+(mayorEngine.dayAt(s.suspendedUntil)+1)+'</div>':'');
}
function mayorResultMarkup(i,log,s,progress=''){
 const status=i.status,d=log?.details||{},event=mayorModule.MAYOR_EVENTS.find(x=>x.id===i.eventId),choice=event?.choices?.[i.selected];
 const label=({success:'ดำเนินการสำเร็จ',failed:'ดำเนินการไม่สำเร็จ',expired:'หมดเวลาตัดสินใจ',skipped:'ไม่ได้รับงาน',working:'รับภารกิจแล้ว'})[status]||'ผลการตัดสินใจ';
 const tone=status==='success'?'good':status==='working'||status==='skipped'?'working':'bad';
 let out='<section class="mayor-result" data-tone="'+tone+'"><div class="mayor-result-hero"><div class="mayor-result-symbol">'+mayorIcon(status==='success'?'check':status==='working'?'clock':'close')+'</div><div><small>ผลการตัดสินใจ</small><h3>'+label+'</h3></div></div>';
 if(choice)out+='<div class="mayor-result-choice"><small>คุณเลือก</small><b>'+mayorEsc(choice.title)+'</b></div>';
 out+='<p class="mayor-result-report">'+mayorEsc(log?.report||(status==='working'?'รับภารกิจแล้ว':mayorReport||label))+'</p>';
 if(status==='working')out+='<div class="mayor-result-progress"><b>ความคืบหน้า '+mayorEsc(progress)+'</b><small>ต้องเสร็จก่อน 06:00 วันถัดไป</small></div>';
 const changes=d.scoreChanges?Object.entries(d.scoreChanges):Object.entries(d.scores||{}).map(([k,v])=>[k,{delta:v}]);
 if(changes.length)out+='<div class="mayor-result-section"><b>คะแนนนายก'+(d.scoreChanges?'':' · ตามเงื่อนไขเดิม')+'</b>'+changes.map(([k,v])=>'<div class="mayor-result-row"><span class="mayor-category-label">'+mayorCategoryLabel(k)+'</span>'+(Number.isFinite(v.before)?'<span class="mayor-result-transition">'+v.before+' → '+v.after+'</span>':'')+'<strong class="'+(v.delta>0?'good':v.delta<0?'bad':'neutral')+'">'+(v.delta>0?'+':'')+v.delta+'</strong></div>').join('')+'</div>';
 const known=Number.isFinite(d.cashDelta);
 if(known||d.money||d.paid||d.grant||status==='working'){
  const net=known?d.cashDelta:null;out+='<div class="mayor-result-section"><b>การเงินเมือง</b>';
  if(known)out+='<div class="mayor-result-row"><span>เงินที่เพิ่มหรือลด</span><strong class="'+(net>0?'good':net<0?'bad':'neutral')+'">'+(net>0?'+':'')+mayorFmt(net)+' บาท</strong></div>';
  else if(d.money)out+='<div class="mayor-result-row"><span>เงินจากผลการตัดสินใจ</span><strong class="'+(d.money>0?'good':'bad')+'">'+(d.money>0?'+':'')+mayorFmt(d.money)+' บาท</strong></div>';
  if((status==='working'||!choice?.task)&&d.paid)out+='<div class="mayor-result-row"><span>ค่าใช้จ่าย</span><b>−'+mayorFmt(d.paid)+' บาท</b></div>';
  if((status==='working'||!choice?.task)&&d.grant)out+='<div class="mayor-result-row"><span>เงินสนับสนุน</span><b>+'+mayorFmt(d.grant)+' บาท</b></div>';
  out+='</div>';
 }
 if(d.aiCredits)out+='<div class="mayor-result-section"><b>โควต้าแยก AI</b><div class="mayor-result-row"><span>โควต้าที่ได้รับจริง</span><strong class="good">+'+mayorFmt(d.aiCredits)+' จุด</strong></div></div>';
 if(d.freeMahanakhon)out+='<div class="mayor-result-section"><b>สิทธิ์ก่อสร้าง</b><div class="mayor-result-row"><span>ตึกมหานครฟรี</span><strong class="good">+'+mayorFmt(d.freeMahanakhon)+' แห่ง</strong></div></div>';
 if(d.hardworkingCars)out+='<div class="mayor-result-section"><b>รถยนต์สำหรับกลุ่มขยัน</b><div class="mayor-result-row"><span>รถเร็ว · รถอัจฉริยะ · รถบิน · รถวาร์ป</span><strong class="good">+'+mayorFmt(d.hardworkingCars)+' คัน</strong></div></div>';
 if(d.effects?.length)out+='<div class="mayor-result-section"><b>ผลต่อเมือง · ถึง 06:00</b><div class="mayor-result-chips">'+mayorChips({effects:d.effects})+'</div></div>';
 if(status==='working'&&!known&&(i.paid||i.grant))out+='<div class="mayor-result-section"><b>งบตอนรับภารกิจ</b><p>จ่าย '+mayorFmt(i.paid||0)+' บาท · รับงบ '+mayorFmt(i.grant||0)+' บาท</p></div>';
 if(!changes.length&&!d.effects?.length&&status!=='working')out+='<div class="mayor-result-neutral">ไม่มีการเปลี่ยนแปลงคะแนนหรือสถานะพิเศษ</div>';
 return out+'</section>';
}

function mayorState(){if(!mayorEngine||!state)return null;if(!state.mayor)state.mayor=mayorEngine.fresh(state.time);return state.mayor;}
// Reuse actual service demand (including incoming reservations), not building count.
function mayorCapacityDemand(){
 const d=cityDemand(),out={};
 const set=(kind,capacity,free,waiting)=>{capacity=Math.max(0,capacity||0);free=Math.max(0,free||0);waiting=Math.max(0,waiting||0);out[kind]={capacity,free,waiting,deficit:Math.max(0,waiting-free)};};
 const home=d.housing;
 // Keep a modest 10% housing buffer for the population already living here.
 set('home',home.capacity,home.free,home.people+Math.ceil(home.used*.1));
 set('work',d.jobs.capacity,d.jobs.free,d.jobs.people);
 const touristWaiting={};let hotelCapacity=0,hotelBooked=0,hotelWaiting=0;
 for(const b of state.buildings.values()){const t=CATALOG[b.key];if(t?.beds){hotelCapacity+=t.beds;hotelBooked+=b.guests?.size||0;}}
 for(const c of state.citizens.values()){
  if(!c.tourist||c.removed||c.enteredAt==null||c.returning)continue;
  if(!c.hotelId&&c.wantsHotel&&c.nights<c.maxNights)hotelWaiting++;
  const step=c.itinerary?.[c.tourIndex];
  if(!state.vehicles.get(c.vehicleId)&&c.tourRetries>0&&step&&step.at<=state.time&&state.time<c.tourEnd&&/เต็ม|ไม่มีอาคาร/.test(c.problem||'')&&!/ไม่มีเส้นทาง|ปิดบริการ/.test(c.problem||''))touristWaiting[step.kind]=(touristWaiting[step.kind]||0)+1;
 }
 for(const r of d.services)set(r.kind,r.capacity,r.free,r.missing+r.full+(touristWaiting[r.kind]||0));
 set('hotel',hotelCapacity,hotelCapacity-hotelBooked,hotelWaiting);
 return out;
}
function mayorCity(){
 const counts={},ids={};for(const b of state.buildings.values()){counts[b.key]=(counts[b.key]||0)+1;(ids[b.key]||=[]).push(b.id);}
 let capacity=null,people=null,road=null;const populationStats=()=>{if(people)return people;people={population:0,tourists:0};for(const c of state.citizens.values()){if(c.removed)continue;if(c.resident)people.population++;else if(c.tourist&&c.enteredAt!=null&&!c.returning)people.tourists++;}return people;};const roadStats=()=>{if(road)return road;road={vehicles:0,waiting:0};for(const v of state.vehicles.values()){if(v.arrivedAt!=null||!["driving","stuck"].includes(v.phase))continue;road.vehicles++;if((v.wait||0)>1&&state.time-(v.lastMovedAt??state.time)>2&&(v.congestionMinutes||0)>=3)road.waiting++;}return road;};const catalog={};for(const [k,t] of Object.entries(CATALOG))catalog[k]={name:t.name,kind:t.kind,cost:t.cost,residents:t.residents,jobs:t.jobs,service:t.service,beds:t.beds,unlocked:!t.legacyOnly&&!['home_small','home_medium'].includes(k)&&!buildingQuotaStatus(k).locked};
 return {get money(){return state.money},set money(v){state.money=v},get aiCredits(){return ensureCityLevel().aiCredits},set aiCredits(v){ensureCityLevel().aiCredits=v},grantFreeMahanakhon,grantHardworkingCars,level:ensureCityLevel().level,get population(){return populationStats().population},get tourists(){return populationStats().tourists},get roadVehicles(){return roadStats().vehicles},get trafficCongested(){const r=roadStats();return r.waiting>=3&&r.waiting>=Math.ceil(r.vehicles*.2)},get tripCount(){return ensurePerformance().current?.total||0},buildingCounts:counts,buildingIds:ids,catalog,capacityNeed:k=>(capacity??=mayorCapacityDemand())[k],performance:currentMissionScore(),canBuild:(k,n)=>{const q=buildingQuotaStatus(k);return !!catalog[k]?.unlocked&&(!q.limited||q.remaining>=n);}};
}
function mayorEffect(kind){const s=state?.mayor;return !!s?.effects.some(e=>e.kind===kind&&e.expires>state.time);}
function mayorLocked(){const s=state?.mayor;return !!(s&&mayorEngine.active(s,state.time));}
function mayorGuard(){return false;}
function mayorAdvance(){if(mayorEntryBlocked())return;const s=mayorState();if(!s)return;mayorEngine.advance(s,mayorCity(),state.time);mayorRenderKey='';}
function mayorTaskPulse(force=false){if(mayorEntryBlocked())return;const s=state?.mayor;if(!s||!s.issues.some(i=>i.status==='working'))return;if(!force&&state.time<mayorNextTaskCheck)return;mayorNextTaskCheck=state.time+1;const before=s.history.length;mayorEngine.checkTasks(s,mayorCity(),state.time);if(before!==s.history.length){mayorReport=s.history.at(-1).report;toast(mayorReport);mayorRenderKey='';}}
function mayorReward(base,kind,tourist=false){if(!state?.mayor)return base;if(tourist){const e=state.mayor.effects.filter(x=>x.kind==='touristMultiplier'&&x.expires>state.time);return Math.floor(base*Math.max(1,...e.map(x=>x.value)));}return mayorEngine.tripReward(state.mayor,base,kind,false,state.time);}
function mayorEsc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const mayorFmt=x=>Math.floor(x).toLocaleString('th-TH');
function mayorGrade(v){return mayorEngine.grade(v);}
function mayorOutcome(o){if(!o)return '';const a=[];if(o.money)a.push((o.money>0?'+':'')+mayorFmt(o.money)+' บาท');for(const [k,v] of Object.entries(o.scores||{}))a.push(mayorModule.MAYOR_CATEGORIES[k]+' '+(v>0?'+':'')+v);for(const e of o.effects||[]){const name=KINDS[e.scope]?.name||({all:'ทุกภารกิจ',tourist:'นักท่องเที่ยว',residents:'ประชากร'}[e.scope])||e.scope;a.push(e.kind==='populationBlock'?'งดรับประชาชนใหม่วันนี้':e.kind==='touristBlock'?'งดรับนักท่องเที่ยวใหม่วันนี้':e.kind==='tripDelta'?name+' '+e.value+' บาท วันนี้':name+' ×'+e.value+' วันนี้');}return a.join(' · ')||'ไม่เปลี่ยนแปลง';}
function mayorOpen(mode,id=null){mayorPanelMode=mode;mayorViewedIssue=id;mayorReport='';mayorRenderKey='';mayorUI(true);}
function mayorClose(){mayorPanelMode='';mayorViewedIssue=null;mayorReport='';mayorRenderKey='';const p=$('mayorPanel');if(p)p.hidden=true;}
function mayorLayout(){
 const rail=$('mayorRail'),left=$('cityLeftRail'),nav=$('cityQuickModes');if(!rail||!left||!nav||!window.getComputedStyle)return;
 const sample=nav.querySelector('button[data-city-shortcut="citizenDashboard"]'),first=nav.querySelector('button[data-city-shortcut]');if(!sample||!first)return;
 const st=getComputedStyle(sample),box=sample.getBoundingClientRect(),firstBox=first.getBoundingClientRect(),railbox=left.getBoundingClientRect(),navbox=nav.getBoundingClientRect(),ns=getComputedStyle(nav);
 if(!box.width||!box.height)return;
 // Match the visible left rail, not merely its unscaled CSS sizes.
 const mobile=window.matchMedia('(max-width:720px), (pointer:coarse)').matches;
 const scale=mobile&&sample.offsetWidth>0?box.width/sample.offsetWidth:1;
 const top=Math.max(railbox.top,firstBox.top,0);
 rail.style.top=top+'px';rail.style.right=Math.max(0,railbox.left)+'px';rail.style.width=ns.width;rail.style.gap=ns.gap;
 rail.style.transform='';rail.style.transformOrigin='';
 rail.style.maxHeight=Math.max(0,Math.min(innerHeight-top-115,railbox.bottom-top))+'px';
 const measured=['--mayor-mobile-button','--mayor-mobile-height','--mayor-mobile-width','--mayor-mobile-icon','--mayor-mobile-label','--mayor-mobile-gap','--mayor-mobile-radius','--mayor-mobile-padding-x','--mayor-mobile-padding-y','--mayor-mobile-inner-gap','--mayor-mobile-edge'];
 const leftIcon=sample.querySelector('.quick-mode-icon'),leftName=sample.querySelector('.quick-mode-name');
 const leftIconStyle=leftIcon?getComputedStyle(leftIcon):null;
 const leftNameStyle=leftName?getComputedStyle(leftName):null;
 if(mobile){
  const px=(v,fallback)=>Number.isFinite(parseFloat(v))?parseFloat(v):fallback;
  const values=[box.width,box.height,navbox.width,px(leftIconStyle?leftIconStyle.fontSize:st.fontSize,18)*scale,px(leftNameStyle?leftNameStyle.fontSize:st.fontSize,8)*scale,px(ns.rowGap||ns.gap,4)*scale,px(st.borderTopLeftRadius,10)*scale,px(st.paddingLeft,2)*scale,px(st.paddingTop,4)*scale,px(st.rowGap||st.gap,3)*scale,Math.max(0,railbox.left)];
  measured.forEach((k,i)=>rail.style.setProperty(k,values[i]+'px'));
  const pitch=$('cameraPitchRail');if(pitch)pitch.style.setProperty('--mayor-pitch-offset',(values[10]+values[2]+8)+'px');
 }else{measured.forEach(k=>rail.style.removeProperty(k));$('cameraPitchRail')?.style.removeProperty('--mayor-pitch-offset');}
 rail.style.setProperty('--mayor-rail-w',box.width+'px');rail.style.setProperty('--mayor-rail-h',box.height+'px');
 const hud=$('mayorScoreHud');if(hud){hud.style.top=Math.max(8,box.top)+'px';hud.style.right=Math.max(0,railbox.left+box.width+8)+'px';}
 const panel=$('mayorPanel');if(panel)panel.style.setProperty('--mayor-hud-top',Math.max(8,box.top)+'px');
 const props=['width','height','minWidth','minHeight','maxWidth','maxHeight','borderRadius','padding','gap','fontSize','lineHeight','fontFamily'];
 for(const btn of rail.querySelectorAll('button')){
  for(const prop of props)btn.style[prop]=st[prop];
  const icon=btn.querySelector('.quick-mode-icon'),name=btn.querySelector('.quick-mode-name');
  if(icon&&leftIconStyle)icon.style.fontSize=leftIconStyle.fontSize;
  if(name&&leftNameStyle)name.style.fontSize=leftNameStyle.fontSize;
  if(mobile){
   if(icon)icon.style.lineHeight=leftIconStyle?leftIconStyle.lineHeight:'1';
   if(name)name.style.lineHeight=leftNameStyle?leftNameStyle.lineHeight:'1.15';
  }else{
   if(icon)icon.style.lineHeight='';
   if(name)name.style.lineHeight='';
  }
 }
}
function mayorSuspensionInfo(s,t){
 const until=s.suspendedUntil,day=mayorEngine.dayAt(until)+1;
 const f=Object.keys(mayorModule.MAYOR_CATEGORIES).filter(k=>s.scores[k]<=25);
 const triggerDay=mayorEngine.dayAt(until)-2;
 const trigger=(s.history||[]).find(h=>mayorEngine.dayAt(h.at)===triggerDay&&Object.values(h.details?.scoreChanges||{}).some(v=>v.before>25&&v.after<=25));
 const causes=trigger?Object.keys(trigger.details.scoreChanges).filter(k=>trigger.details.scoreChanges[k].before>25&&trigger.details.scoreChanges[k].after<=25):f;
 const minutes=Math.max(0,Math.ceil(until-t));
 return {day,f,causes,trigger,remaining:Math.floor(minutes/60)+' ชม. '+minutes%60+' นาที'};
}
function mayorSuspensionMarkup(s,t){
 const x=mayorSuspensionInfo(s,t),names=x.causes.map(k=>mayorModule.MAYOR_CATEGORIES[k]||k).join(' และ ');
 const scores=x.f.map(k=>'<span>'+mayorEsc(mayorModule.MAYOR_CATEGORIES[k])+' <b>'+mayorFmt(s.scores[k])+'/100 · F</b></span>').join('');
 const headline=names?'คุณบริหารด้าน'+names+'ติด F':'คะแนนการบริหารต่ำกว่ามาตรฐาน';
 const reason=x.trigger?mayorEsc(x.trigger.report):'คะแนนหมวดใดหมวดหนึ่งลดลงถึงระดับ F (0–25 คะแนน) ระบบจึงระงับอำนาจบริหารชั่วคราว';
 return '<section class="mayor-suspension" role="region" aria-label="ประกาศพักอำนาจนายก"><div class="mayor-suspension-head"><span class="mayor-suspension-icon" aria-hidden="true">!</span><div><small>ประกาศระงับอำนาจบริหารเมือง</small><h3>คุณถูกพักงาน 1 วัน</h3></div></div><div class="mayor-suspension-body"><strong class="mayor-suspension-cause">'+mayorEsc(headline)+'</strong>'+(scores?'<div class="mayor-suspension-scores">'+scores+'</div>':'')+'<div class="mayor-suspension-time"><small>คืนอำนาจอีกครั้ง</small><b>06:00 น. วันที่ '+x.day+'</b><span>เหลือ '+x.remaining+' ในเกม</span></div><p>นับจากวันที่ถูกลงโทษ จะถูกพักอำนาจจนหมดวันนั้นและอีกหนึ่งวันเต็ม</p><p class="mayor-suspension-limit"><b>ระหว่างนี้คุณไม่สามารถ</b><span>สร้างหรือรื้อถอนถนน · สร้าง รื้อถอน หรือย้ายอาคาร · ขยายเมือง · ควบคุมไฟจราจร · ตัดสินใจบริหารเมือง</span></p><p>ประชาชนยังเดินทางตามปกติ และคะแนนเดิมจะไม่ถูกรีเซ็ตเมื่อพ้นโทษ</p>'+(mayorSuspensionDetails?'<div class="mayor-suspension-detail"><b>สาเหตุการพักอำนาจ</b><p>'+reason+'</p></div>':'')+'<div class="mayor-suspension-actions"><button type="button" data-mayor-action="suspension-details" aria-expanded="'+mayorSuspensionDetails+'">'+(mayorSuspensionDetails?'ซ่อนรายละเอียด':'ดูสาเหตุ')+'</button><button type="button" data-mayor-action="ack-suspension">รับทราบ</button></div></div></section>';
}
// Remind once per city day. Stored on the existing mayor save object.
function mayorAfternoonPending(s,t,locked){
 if(locked||t<mayorEngine.deadline(s.day)-120||t>=mayorEngine.deadline(s.day))return [];
 return s.issues.filter(i=>i.day===s.day&&i.status==='pending'&&i.source!=='night'&&t<mayorEngine.issueDeadline(i));
}
function mayorAfternoonMarkup(s,t,items){
 const minutes=Math.max(0,Math.ceil(mayorEngine.deadline(s.day)-t));
 const duration=Math.floor(minutes/60)+' ชม. '+minutes%60+' นาที';
 return '<section class="mayor-afternoon" role="region" aria-label="แจ้งเตือนงานบริหารค้าง"><div class="mayor-afternoon-head"><span aria-hidden="true">!</span><div><small>แจ้งเตือนก่อนหมดเวลาทำงาน</small><h3>ท่านนายก! ยังมีงานบริหารค้าง '+items.length+' เรื่อง</h3></div></div><p>กรุณาตัดสินใจภายใน 16:00 น. เหลือเวลา <b>'+duration+'</b> ในเกม</p><p>หากปล่อยให้หมดเวลา จะเสียคะแนนหมวดที่เกี่ยวข้อง <b>10 คะแนนต่อเรื่อง</b></p><button type="button" data-mayor-action="afternoon-now">แก้ปัญหาเดี๋ยวนี้ '+mayorIcon('next')+'</button></section>';
}

function mayorOptionalWorkMarkup(s,t){
 const daily=s.issues.filter(i=>i.source!=='explore'),extra=s.issues.filter(i=>i.source==='explore');
 const rank={pending:0,working:1,success:2,failed:3,expired:4,skipped:5};
 const sorted=rows=>rows.slice().sort((a,b)=>(rank[a.status]??9)-(rank[b.status]??9)||a.id-b.id);
 const closed=t>=mayorEngine.deadline(s.day);
 const statusText={pending:'เปิดดู',working:'กำลังทำ',success:'สำเร็จ',failed:'ไม่สำเร็จ',expired:'หมดเวลา',skipped:'ไม่ได้รับ'};
 const card=i=>'<button type="button" class="mayor-choice mayor-list-item mayor-work-item" data-state="'+i.status+'" data-mayor-open="'+i.id+'"><span class="mayor-work-item-icon">'+mayorIcon(i.source==='night'?'clock':i.category)+'</span><span class="mayor-work-item-text"><small>'+mayorEsc((i.source==='night'?'สายด่วน · ':i.source==='moral'?'วัดใจ · ':'')+(mayorModule.MAYOR_CATEGORIES[i.category]||i.category))+'</small><b>'+mayorEsc(mayorIssueTitle(i))+'</b></span><span class="mayor-work-state">'+(statusText[i.status]||'ดู')+' '+mayorIcon('next')+'</span></button>';
 const available=daily.filter(i=>i.status==='pending').length,done=daily.filter(i=>i.status==='success').length,working=s.issues.filter(i=>i.status==='working').length;
 let html='<div class="mayor-work-summary"><div><small>วันที่ '+(s.day+1)+'</small><strong>งานวันนี้</strong><p>เลือกทำได้ตามใจ · ไม่รับงานไม่เสียคะแนน</p></div><div class="mayor-work-count"><b>'+available+'</b><small>รอเลือก</small></div></div><div class="mayor-work-kpis"><span>สำเร็จ <b>'+done+'</b></span><span>กำลังทำ <b>'+working+'</b></span><span>ทั้งหมด <b>'+daily.length+'</b></span></div>';
 html+='<h3 class="mayor-work-heading">01 · งานประจำวัน <small>'+(closed?'ปิดรับงานวันนี้':'เลือกเรื่องที่สนใจ')+'</small></h3><div class="mayor-work-list">'+(daily.length?sorted(daily).map(card).join(''):'<p class="mayor-work-empty">ยังไม่มีงานประจำวัน</p>')+'</div>';
 html+='<h3 class="mayor-work-heading">02 · แก้ไขเพิ่มเติม <small>สมัครใจ</small></h3><p class="mayor-work-note">อยากพัฒนาเมืองต่อ เลือกหมวดที่สนใจ (สูงสุด 3 เรื่องต่อหมวด)</p><div class="mayor-extra-grid">';
 for(const [id,n] of Object.entries(mayorModule.MAYOR_CATEGORIES)){
  const remaining=mayorEngine.exploreRemaining(s,id),busy=extra.some(i=>i.category===id&&['pending','working'].includes(i.status));
  html+='<button type="button" class="mayor-extra-button" data-mayor-explore="'+id+'" '+(!remaining||closed||busy?'disabled':'')+'>'+mayorCategoryLabel(id)+'<small>'+(3-remaining)+'/3</small></button>';
 }
 html+='</div>';
 if(extra.length)html+='<div class="mayor-work-list mayor-extra-list">'+sorted(extra).map(card).join('')+'</div>';
 return html;
}

function mayorUI(force=false){
 if(!mayorEngine||!state||typeof document.createElement!=='function'||!document.body?.appendChild||!$('cityLeftRail'))return;
 if(mayorEntryBlocked()){mayorClose();if($('mayorRail'))$('mayorRail').hidden=true;if($('mayorScoreHud'))$('mayorScoreHud').hidden=true;return;}
 const s=mayorState();
 if(mayorEngine.needsAdvance(s,state.time))mayorAdvance();
 mayorTaskPulse();
 mayorScoreHud(s);
 let rail=$('mayorRail'),panel=$('mayorPanel');
 if(!rail){rail=document.createElement('nav');rail.id='mayorRail';rail.setAttribute('aria-label','เครื่องมือบริหารเมือง');rail.className='mayor-right-rail';rail.innerHTML=Object.keys(mayorTitles).map(k=>'<button type="button" data-mayor-tab="'+k+'" aria-label="'+mayorTitles[k]+'" title="'+mayorTitles[k]+'" aria-pressed="false"><span class="quick-mode-icon">'+mayorModeIcon(k)+'</span><span class="quick-mode-name">'+({level:'ภารกิจ',status:'นายก',issues:'บริหาร',effects:'สถานะ',history:'ประวัติ'}[k])+'</span></button>').join('');document.body.appendChild(rail);panel=document.createElement('aside');panel.id='mayorPanel';panel.hidden=true;document.body.appendChild(panel);
 rail.addEventListener('click',e=>{const k=e.target.closest('[data-mayor-tab]')?.dataset.mayorTab;if(k)mayorPanelMode===k?mayorClose():mayorOpen(k);});window.addEventListener('resize',mayorLayout);if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(mayorLayout);ro.observe($('cityLeftRail'));ro.observe($('cityQuickModes'));}mayorLayout();}
 const railWasHidden=rail.hidden;rail.hidden=false;if(railWasHidden)mayorLayout();
 const pending=s.issues.filter(i=>i.status==='pending');
 const urgent=pending.find(i=>i.source==='night'&&!i.alerted);
 const badge=rail.querySelector('[data-mayor-tab="issues"]');if(badge)badge.dataset.pending=pending.length||'';
 if(mayorAutoCity!==state){mayorAutoCity=state;mayorAutoDay=null;mayorSuspensionSeen=null;mayorSuspensionDetails=false;mayorClose();}
 // Daily work stays in the rail; do not interrupt city gameplay or open any question automatically.
 const locked=false,afternoon=[];
 if(badge)badge.dataset.suspended='false';
 if(urgent)urgent.alerted=true;
 for(const btn of rail.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.mayorTab===mayorPanelMode));
 if(!mayorPanelMode){panel.hidden=true;return;}
 const k=mayorPanelMode,signature=[k,mayorViewedIssue,mayorReport,s.day,s.history.length,s.issues.map(i=>i.status).join(','),s.effects.length,s.suspendedUntil,JSON.stringify(s.exploreQuota||{}),Math.floor(state.time/(locked||afternoon.length?1:10)),Math.floor(state.money),ensureCityLevel().level,mayorSuspensionDetails,Object.values(s.scores).join(','),afternoon.length,s.afternoonReminderDay].join('|');
 if(!force&&signature===mayorRenderKey)return;mayorRenderKey=signature;
 const scroll=panel.scrollTop;panel.hidden=false;panel.dataset.mode=k;panel.dataset.suspended=String(locked);panel.dataset.afternoon=String(afternoon.length>0);panel.dataset.detail=String(k==='issues'&&mayorViewedIssue!==null);panel.dataset.result=String(k==='issues'&&s.issues.some(i=>i.id===mayorViewedIssue&&i.status!=='pending'));panel.dataset.urgent=String(k==='issues'&&s.issues.some(i=>i.id===mayorViewedIssue&&i.source==='night'&&i.status==='pending'));let body='';
 const grade=(v)=>'<b class="mayor-grade" data-grade="'+mayorGrade(v)+'">'+mayorGrade(v)+'</b>';
 if(locked)body+=mayorSuspensionMarkup(s,state.time);
 else if(afternoon.length&&k==='issues'&&mayorViewedIssue===null)body+=mayorAfternoonMarkup(s,state.time,afternoon);
 if(k==='level'){const l=cityLevelStatus();body+='<div class="mayor-hero"><div><small>เลเวลเมือง</small><strong>LV '+l.level+' <i>→ '+(l.level+1)+'</i></strong></div><div class="mayor-hero-icon">'+mayorIcon('level')+'</div></div><div class="mayor-section"><div class="mayor-stat"><span>ประชาชนเพิ่มอีก</span><b>'+mayorFmt(l.remaining)+' คน</b></div><div class="mayor-meter"><i style="width:'+l.progress+'%"></i></div><div class="mayor-stat"><span>ภารกิจสำเร็จ</span><b>'+(l.missionRate===null?'—':Math.round(l.missionRate)+'%')+' / 80%</b></div><div class="mayor-meter"><i style="width:'+Math.min(100,Math.max(0,(l.missionRate||0)/80*100))+'%"></i></div></div><button class="mayor-primary" data-mayor-action="level">ดูรางวัลเลเวล</button>';}
 if(k==='status'){body+=Object.entries(mayorModule.MAYOR_CATEGORIES).map(([id,n])=>'<div class="mayor-status-row"><div class="mayor-stat"><span class="mayor-category-label">'+mayorCategoryLabel(id)+'</span><small>'+s.scores[id]+'/100</small>'+grade(s.scores[id])+'</div><div class="mayor-meter" data-grade="'+mayorGrade(s.scores[id])+'"><i style="width:'+s.scores[id]+'%"></i></div></div>').join('');}
 if(k==='effects'){body+=s.effects.length?s.effects.map(e=>'<div class="mayor-effect-row"><div class="mayor-outcomes">'+mayorChips({effects:[e]})+'</div><small>'+mayorIcon('clock')+' ถึง 06:00</small></div>').join(''):'<div class="mayor-empty">'+mayorIcon('effects')+'<span>ไม่มีสถานะพิเศษ</span></div>';if(s.unpaid)body+='<p>เงินสนับสนุนค้างคืน '+mayorFmt(s.unpaid)+' บาท</p>';}
 if(k==='history'){const recent=s.history.slice(-30);const sums={};for(const h of recent){const day=mayorEngine.dayAt(h.at)+1;const item=sums[day]||={ok:0,fail:0};if(h.status==='success')item.ok++;if(h.status==='failed'||(h.status==='expired'&&h.details))item.fail++;}const days=Object.entries(sums).slice(-7);if(days.length)body+='<small>ผลการบริหาร 7 วันล่าสุด</small>'+days.map(([d,r])=>'<div class="mayor-stat"><small>วันที่ '+d+'</small><span>สำเร็จ '+r.ok+' / ไม่สำเร็จ '+r.fail+'</span></div><div class="mayor-meter"><i style="width:'+(100*r.ok/Math.max(1,r.ok+r.fail))+'%"></i></div>').join('');body+=s.history.slice(-40).reverse().map(h=>'<p><small>วันที่ '+(mayorEngine.dayAt(h.at)+1)+' · '+mayorEsc(mayorModule.MAYOR_CATEGORIES[h.category])+'</small><br>'+mayorEsc(h.report)+'</p>').join('')||'<p>ยังไม่มีประวัติ</p>';}
 if(k==='issues'){
  const i=s.issues.find(x=>x.id===mayorViewedIssue);
  if(i){const d=mayorModule.MAYOR_EVENTS.find(x=>x.id===i.eventId);body+='<div class="mayor-issue-top"><button class="mayor-back" data-mayor-action="back">'+mayorIcon('back')+' รายการงาน</button><small>'+(s.issues.indexOf(i)+1)+' / '+s.issues.length+'</small></div>'+mayorQuestionScoreMarkup(i,s)+'<div class="mayor-story"><div class="mayor-scene"><h3>' +mayorEsc(mayorIssueTitle(i,d))+'</h3></div>'+(i.status==='pending'?mayorQuestionMarkup(i,d,mayorCity()):'')+'</div>';
   if(i.status==='pending'){if(i.source==='night')body+='<div class="mayor-urgent-call">'+mayorIcon('clock')+'<b>สายด่วนถึงนายก · นอกเวลางาน</b><small>เหลือ '+Math.max(0,Math.ceil(mayorEngine.issueDeadline(i)-state.time))+' นาทีในเกม</small></div>';body+='<div class="mayor-choice-bar"><b>คุณจะตัดสินใจอย่างไร?</b><small>'+mayorIcon('clock')+' ก่อน '+timeText(mayorEngine.issueDeadline(i))+'</small></div>';const c=mayorCity();body+='<div class="mayor-options">'+mayorDisplayOptions(mayorEngine.options(s,i,c),i).map(o=>mayorChoiceMarkup(o,c,s)).join('')+'</div>';}
   else if(i.status==='working'){const t=i.task,city=mayorCity();const progress=t.kind==='build'?(city.buildingIds[t.key]||[]).filter(x=>!i.baseline.includes(x)).length+'/'+t.count:Math.round(currentMissionScore()||0)+'% / '+t.target+'%';const log=s.history.filter(h=>h.id===i.id).at(-1);body+=mayorResultMarkup(i,log,s,progress);}
   else{const log=s.history.filter(h=>h.id===i.id).at(-1);body+=mayorResultMarkup(i,log,s);}
   const next=pending.find(x=>x.id!==i.id&&x.source!=='explore')||pending.find(x=>x.id!==i.id);if(next)body+='<button class="mayor-primary mayor-next" data-mayor-open="'+next.id+'">เรื่องถัดไป '+mayorIcon('next')+'</button>';
  }else{body+=mayorOptionalWorkMarkup(s,state.time);}

 }
 panel.innerHTML='<header><span class="mayor-header-icon">'+mayorModeIcon(k)+'</span><b>'+mayorTitles[k]+'</b><small class="mayor-time">'+mayorIcon('clock')+' '+timeText(state.time)+'</small><button class="mayor-close" data-mayor-action="close" aria-label="ปิด">'+mayorIcon('close')+'</button></header><div class="mayor-body">'+body+'</div>';panel.scrollTop=force?0:scroll;
 panel.onclick=e=>{const btn=e.target.closest('button');if(!btn||btn.disabled)return;const a=btn.dataset.mayorAction;if(a==='close'||a==='ack-suspension')return mayorClose();if(a==='suspension-details'){mayorSuspensionDetails=!mayorSuspensionDetails;mayorRenderKey='';mayorUI(false);return;}if(a==='afternoon-now'){const first=mayorAfternoonPending(s,state.time,mayorLocked())[0];if(first)return mayorOpen('issues',first.id);return mayorOpen('issues');}if(a==='back')return mayorOpen('issues');if(a==='level'){$('cityLevelButton')?.click();return mayorClose();}if(btn.dataset.mayorOpen)return mayorOpen('issues',Number(btn.dataset.mayorOpen));if(btn.dataset.mayorExplore){mayorAdvance();const current=mayorState(),i=mayorEngine.explore(current,mayorCity(),btn.dataset.mayorExplore,state.time);if(i)mayorOpen('issues',i.id);else{toast(mayorEngine.exploreRemaining(current,btn.dataset.mayorExplore)?'วันนี้ไม่มีเรื่องใหม่ที่เข้าเงื่อนไขในหมวดนี้':'ใช้สิทธิ์แก้ปัญหาเพิ่มครบ 3 ครั้งแล้ว');mayorUI(true);}return;}if(btn.dataset.mayorChoice!==undefined){mayorAdvance();const r=mayorEngine.choose(s,mayorViewedIssue,Number(btn.dataset.mayorChoice),mayorCity(),state.time);if(r.ok){renderTools();mayorReport=r.report||'รับภารกิจแล้ว';toast(mayorReport);mayorRenderKey='';mayorUI(true);}else toast('ตัวเลือกไม่พร้อมใช้งาน');}};
}

function reset(city='phuket',legacy=false){
 mayorEntryPending=true;mayorClose();mayorNextTaskCheck=-Infinity;
hideBuildingCapacityMood();
roadDrawAnchor=null;
resetSimulationRuntime();
trafficPairReset();
dismissCityLevelCelebration();
clearMissionMoodFlights();
if(travelRecording)travelLogStop('เปลี่ยนหรือโหลดเมือง');
movingLandscape=null;parkingMerges=[];parkingClaimMap.clear();parkingGateByVehicle.clear();oppositeExitPairSince.clear();incidentCases.clear();incidentForVehicle.clear();incidentScanAt=-Infinity;incidentRenderAt=0;
nextAISignalPoll=-Infinity;
state={city,mayorSeed:Math.floor(Math.random()*4294967296),mapExpansion:newMapExpansion(city,!legacy),buildingQuota:{},freeMahanakhon:0,demandNotices:{pending:{},acknowledged:{}},money:500000,cityLevel:newCityLevel(),deliveryRun:null,intercityHour:null,intercityRouteCache:null,vehicleTechLevels:freshVehicleTechLevels(),time:360,incidentRewards:{day:0,count:0},speed:1,roads:new Map(),buildings:new Map(),citizens:new Map(),vehicles:new Map(),signals:new Map(),signalDefaults:{eastWest:6,northSouth:6},footprint:new Int32Array(W*H).fill(-1),buildGrid:new Int32Array(W*H).fill(-1),nextId:1,profileSeq:0,version:0,routeCache:new Map(),occ:new Map(),reservations:new Map(),events:[],lastMinute:359,lastDay:0,lastImmigration:0,lastPass:0,stats:{},alerts:[],roadChanges:[],activeTraffic:new Set(),junctionCache:new Map(),skip:false};
ensurePerformance();state.plantedTrees=[];state.hiddenAutoTrees=[];state.landscapeVersion=0;missionAutoClose();state.missionStats=newMissionStats();
const initial=initialRoadGraph(city,legacy);state.roads=initial.roads;state.gates=initial.gates;state.entryLayout=initial.entryLayout;state.entryConnectionV2=!legacy;state.legacyHighwayTrimV1=!legacy;state.legacyBridgeStubV1=!legacy;rebuildFootprint();cam={x:149,y:149,z:innerWidth<700?.94:1.24,angle:Math.PI/4,elevation:Math.PI*50/180};selected=null;follow=null;news=[];tool='hand';movingBuildingId=null;$('cancelMoveBuilding').hidden=true;hideCitizenDashboard();hideTouristDashboard();touristSearch='';touristPage=0;touristDashboardAt=0;touristFilter='all';citizenFilter='all';citizenSearch='';citizenPage=0;if($('citizenSearch'))$('citizenSearch').value='';$('inspector').classList.add('hidden');$('cityName').textContent=CITIES[city].name;$('citySub').textContent=CITIES[city].sub;$('mapLabel').innerHTML=CITIES[city].en+'<small>'+'THAILAND'+' · สร้างเมืองในแบบคุณ</small>';addNews('เริ่มเมืองใหม่ เชื่อมถนน สร้างบ้าน และสร้างงาน');updateUI();renderTools();}
// Independent opt-in showcase: do not alter existing city presets or saves.
// New-city preset only. reset() remains the empty simulation initializer used
// by save loading; saved roads, buildings, citizens and camera are restored as-is.
let guide=null, guideTimer=0, highlighted=null;
const guideBox=()=>document.getElementById('cityLesson');
function stopGuide(){
 if(guideTimer)clearInterval(guideTimer);
 const previous=guide;guideTimer=0;guide=null;
 // Tutorial time is exempt from mayor deadlines.
 if(state&&previous?.city===state&&mayorEngine&&state.mayor?.started===false)state.mayor=mayorEngine.fresh(state.time);
 if(previous?.city===state&&state)for(const c of state.citizens.values())if(c.lessonFirstWork&&c.resident)scheduleDay(c,Math.floor(state.time/1440));
 highlighted?.classList.remove('lesson-focus');highlighted=null;
 guideBox()?.remove();document.getElementById('lessonPoint')?.remove();
}
function startNewCity(city='phuket'){
 if(STUDIO_SANDBOX)return setupStudioSandbox();
 stopGuide();reset(city);
 cam.x=184;cam.y=44;cam.z=innerWidth<700?.95:1.45;
 state.speed=0;
 const fresh=state;
 const offer=()=>{
  if(state!==fresh)return;
  const prompt=$('lessonChoice');
  const begin=teach=>{
   prompt.oncancel=null;prompt.close();
   if(state!==fresh)return;
   state.speed=1;if(teach)beginGuide();mayorEntryPending=false;updateUI();
  };
  $('lessonSkip').onclick=()=>begin(false);$('lessonStart').onclick=()=>begin(true);
  prompt.oncancel=e=>{e.preventDefault();begin(false);};
  if(!prompt.open)prompt.showModal();
 };
 if($('smcityWelcome')?.hidden===false)window.addEventListener('smcity-welcome-closed',offer,{once:true});
 else offer();
 return state;
}
function beginGuide(){
 guide={city:state,step:'road',node:null};
 if(mayorEngine){state.mayor=mayorEngine.fresh(state.time);mayorAutoDay=null;mayorClose();if($('mayorRail'))$('mayorRail').hidden=true;}
 const box=document.createElement('aside');box.id='cityLesson';
 box.innerHTML='<div class="lesson-head"><span class="lesson-step" aria-hidden="true"></span><strong class="lesson-title">สอนเล่น</strong><button type="button" class="lesson-minimize" aria-expanded="true" aria-label="ย่อคำแนะนำ">−</button><button type="button" class="lesson-exit" aria-label="จบบทสอน">ข้าม</button></div><div class="lesson-progress"><i></i></div><div class="lesson-content"><div role="status" aria-live="polite"></div><button type="button" class="lesson-next" hidden>ต่อไป</button></div>';
 box.querySelector('.lesson-minimize').onclick=()=>{const compact=box.classList.toggle('lesson-collapsed');const b=box.querySelector('.lesson-minimize');b.textContent=compact?'+':'−';b.setAttribute('aria-expanded',String(!compact));b.setAttribute('aria-label',compact?'ขยายคำแนะนำ':'ย่อคำแนะนำ');window.SMCityLanguage?.refresh(b);};
 const point=document.createElement('i');point.id='lessonPoint';point.hidden=true;
 document.body.append(box,point);window.SMCityLanguage?.refresh(box);box.querySelector('.lesson-exit').onclick=stopGuide;
 box.querySelector('.lesson-next').onclick=()=>{
  if(!guide)return;
  if(guide.step==='hotel'){cancelInteraction();guide.step='mayor';}
  else if(guide.step==='mayor'){finishCityGuide();return;}
  if(guide.step==='tourist'){cancelInteraction();guide.step='hotel';}
  if(guide.step==='score'){guide.step='signal';cancelInteraction();const [x,y]=xy(guide.node);cam.x=x;cam.y=y;}
  else if(guide.step==='trip')guide.step='score';
  else if(guide.step==='residentRules')guide.step='tourist';
  updateGuide();
 };
 updateGuide();guideTimer=setInterval(updateGuide,220);
}
function finishCityGuide(){
 if(!guide||guide.city!==state)return;
 cancelInteraction();stopGuide();
 if(!mayorEngine){$('cityLevelButton')?.click();return;}
 // Finish without opening a work question or blocking city play.
 mayorAutoDay=null;updateUI();
}
function updateGuide(){
 if(!guide||guide.city!==state){stopGuide();return;}
 const box=guideBox(),point=$('lessonPoint'),next=box.querySelector('.lesson-next');
 let message='',selector='',pos=null,manual=false;
 const step=guide.step;
 const lessonSteps=['road','cancel','home','office','factory','trip','score','signal','erase','people','residentRules','tourist','hotel','mayor'];
 const titles=['สร้างถนน','ออกจากเครื่องมือ','สร้างบ้าน','สร้างสำนักงาน','สร้างโรงงาน','ดูการเดินทาง','เป้าหมายเมือง','ไฟแดง AI','รื้อถอน','รู้จักประชาชน','กฎประชากร','นักท่องเที่ยว','โรงแรม','บริหารเมือง'];
 const stepIndex=lessonSteps.indexOf(step);
 if(box.dataset.step!==step){box.dataset.step=step;box.querySelector('.lesson-step').textContent=(stepIndex+1)+'/'+lessonSteps.length;box.querySelector('.lesson-title').textContent=titles[stepIndex]||'สอนเล่น';box.querySelector('.lesson-progress i').style.width=((stepIndex+1)/lessonSteps.length*100)+'%';}
 const categoryButton=k=>'#subcategories [data-category="'+k+'"]';
 const shortcut=k=>'[data-city-shortcut="'+k+'"]';
 const has=k=>[...state.buildings.values()].some(b=>b.key===k);
 function advance(s){guide.step=s;updateGuide();}
 if(step==='road'){
  if(state.version!==guide.version){
   guide.version=state.version;
   for(const [n,r] of state.roads)if(r.main&&junction(n)>=3&&[...r.links].some(k=>state.roads.get(k)?.type==='medium')){guide.node=n;break;}
  }
  if(guide.node!=null)return advance('cancel');
  if(category!=='roads'){selector=categoryButton('roads');message='กดหมวด ถนน';}
  else if(tool!=='medium'){selector='[data-tool="medium"]';message='เลือก ถนนกลาง เพื่อต่อจากถนนใหญ่';}
  else{
   const start=roadDrawAnchor?.node??id(PHUKET_ENTRY_X,44);
   pos=roadDrawAnchor?[174,xy(start)[1]]:xy(start);
   message=matchMedia('(pointer:coarse)').matches?'ลากจากวงบนถนนใหญ่ไปทางซ้ายประมาณ 20 ช่อง แล้วกดยืนยัน':'คลิกซ้ายที่วงบนถนนใหญ่ เลื่อนเมาส์ไปทางซ้ายประมาณ 20 ช่อง คลิกจุดปลาย แล้วกดยืนยัน';
  }
 }else if(step==='cancel'){
  if(tool==='hand')return advance('home');
  selector='[data-tool="medium"]';message='ลองออกจากเครื่องมือถนน กดปุ่มถนนกลางซ้ำ หรือคลิกขวาบนแผนที่หรือกด Esc';
 }else if(['home','office','factory'].includes(step)){
  const key=step+'_starter',cat=step==='home'?'home':'work',name=KINDS[step].name;
  if(has(key)){
   if(step==='home'){
    guide.home=[...state.buildings.values()].find(b=>b.key===key).id;
    immigration();
   }
   if(step==='factory'){cancelInteraction();guide.jobsReady=true;for(const c of state.citizens.values())if(c.resident&&c.homeId===guide.home)scheduleDay(c,Math.floor(state.time/1440));}
   return advance(({home:'office',office:'factory',factory:'trip'})[step]);
  }
  if(category!==cat){selector=categoryButton(cat);message='กดหมวด '+(cat==='home'?'ที่อยู่อาศัย':'งานและโรงงาน');}
  else if(tool===key){
   const cacheKey=key+':'+state.version+':'+state.buildingVisualVersion;
   if(guide.plotKey!==cacheKey){
    guide.plotKey=cacheKey;guide.plot=null;
    // Walk only the new collector connected to the tutorial junction.
    // Reverse breadth-first order tries plots furthest along that road first.
    const branch=[guide.node],seen=new Set(branch);
    for(let i=0;i<branch.length;i++){
     for(const neighbor of state.roads.get(branch[i])?.links||[]){
      const road=state.roads.get(neighbor);
      if(!seen.has(neighbor)&&road?.type==='medium'&&!road.main){
       seen.add(neighbor);branch.push(neighbor);
      }
     }
    }
    for(const n of branch.slice(1).reverse()){
     if(guide.plot)break;
     const [x,y]=xy(n);
     for(const [dx,dy] of [[0,-4],[0,2],[-4,0],[2,0],[0,-5],[0,1]]){
      if(!checkBuilding(key,x+dx,y+dy).error){guide.plot=[x+dx+1,y+dy+1];break;}
     }
    }
   }
   pos=guide.plot;message='วาง'+name+'เริ่มต้นใกล้ปลายถนนกลางตามวง ให้ทางเข้าลานจอดติดถนน แล้วกดยืนยัน';}
  else if(openBuildingKind!==step){selector='[data-build-kind="'+step+'"]';message='กด '+name+' เพื่อเลือกขนาด';}
  else{selector='[data-tool="'+key+'"]';message='เลือก '+CATALOG[key].name;}
 }else if(step==='trip'){
  const v=[...state.vehicles.values()].find(v=>v.kind==='work');
  if(v){const p=vehiclePosition(v);if(p)pos=[p.x,p.y];}
  message='แตะรถชาวเมืองที่กำลังไปทำงานเพื่อดูปลายทาง มีเวลาเดินทาง 3 ชั่วโมงในเกม ถ้าทัน เมืองได้เงิน 500 บาท ถ้าสายจะไม่ได้รางวัล';
  manual=ensurePerformance().current.ontime>0;
  if(manual)message='ภารกิจสำเร็จ เมืองได้รับ 500 บาท ถ้าไปสายจะไม่ได้รางวัล กดต่อไปเพื่อดูเป้าหมายเมือง';
 }else if(step==='score'){
  selector='#cityLevelButton';message='แตะเลเวลเมืองเพื่อดูเป้าหมาย ทุก ๆ 20 คน และภารกิจสำเร็จอย่างน้อย 80% จะขึ้นเลเวล ดูช่อง “ขาด” เพื่อเตรียมบริการที่แต่ละคนต้องการ';manual=true;
 }else if(step==='signal'){
  if(!guide.credit){ensureCityLevel().aiCredits++;guide.credit=true;updateUI();}
  if(!state.roads.has(guide.node)||junction(guide.node)<3){guide.node=null;guide.version=null;return advance('road');}
  if(signalSettings(guide.node).mode==='smart')return advance('erase');
  if($('dialog').open&&$('confirmAiCredit')){selector='#confirmAiCredit';message='กดใช้โควต้า AI ฟรี 1 จุด';}
  else if(selected?.kind==='road'&&selected.id===guide.node){selector='[data-action="signal-ai-buy"]';message='กดอัปเกรดแยก AI แล้วเลือกใช้โควต้าฟรี';}
  else{pos=xy(guide.node);message='แตะกลางสามแยกในวง เพื่อเปิดห้องควบคุมไฟแดง';}
 }else if(step==='erase'){
  if($('dialog').classList.contains('demolition-confirm')){selector='#cancelDialog';message='กด “ไม่ลบ” เพื่อเก็บอาคารไว้';guide.preview=true;}
  else if(guide.preview){cancelInteraction();return advance('people');}
  else if(tool!=='erase'){selector=shortcut('erase');message='กดเครื่องมือรื้อถอน เพื่อลองดูขั้นตอนก่อนยืนยัน';}
  else{message='แตะอาคารหนึ่งหลังเพื่อดูหน้าต่างยืนยันการรื้อถอน';}
 }else if(step==='people'){
  if(selected?.kind==='citizen')return advance('residentRules');
  if(tool==='citizenDashboard'){selector='[data-citizen-id]';message='กดชื่อประชาชนหนึ่งคน เพื่อดูตารางชีวิตและการเดินทาง';}
  else{selector=shortcut('citizenDashboard');message='กดประชาชน เพื่อดูตารางชีวิตของชาวเมือง';}
 }else if(step==='residentRules'){
  manual=true;message=`ทุกวันเวลา 06:00 เกมจะดูภารกิจของแต่ละคน ใครทำสำเร็จต่ำกว่า 40% จะเตรียมย้ายออก เมื่อย้ายออกแล้ว ที่ว่างในบ้านของคนนั้นจะรับคนใหม่ได้อีกครั้งหลัง ${EMIGRATION_QUOTA_COOLDOWN/1440} วันในเกม เมืองจะรับคนย้ายเข้าได้เมื่อคะแนนภารกิจรวมถึง ${TOURISM.residentHappiness}%`;
 }else if(step==='tourist'){
  selector=shortcut('touristDashboard');message=`กดนักท่องเที่ยวเพื่อดูผู้มาเยือน เมืองจะเริ่มรับนักท่องเที่ยวได้เมื่อคะแนนภารกิจของชาวเมืองถึง ${TOURISM.happiness}% ทริปของนักท่องเที่ยวไม่นำมาคิดคะแนนนี้ เตรียมโรงแรมไว้สำหรับผู้ที่ต้องการค้างคืน`;
  manual=tool==='touristDashboard';
 }else if(step==='hotel'){
  if(category!=='home'){selector=categoryButton('home');message='กดหมวดที่อยู่อาศัย เพื่อหาที่พักสำหรับนักท่องเที่ยว';}
  else{selector='[data-build-kind="hotel"]';message='กดโรงแรมเพื่อดูขนาดที่สร้างได้ แล้วกดต่อไป';manual=openBuildingKind==='hotel'||CATALOG[tool]?.kind==='hotel';}
 }else if(step==='mayor'){
  manual=true;message='เปิดเมนูบริหารด้านขวาเพื่อดูงานประจำวัน เลือกทำเฉพาะเรื่องที่สนใจ หรือเลือกแก้ไขเพิ่มเติมได้ ไม่รับงานไม่เสียคะแนนและไม่ถูกพักงาน ภารกิจที่รับเองยังมีเงื่อนไขของแต่ละเรื่อง กดจบบทสอนเพื่อกลับไปสร้างเมือง';
 }
 if($('dialog').open&&$('confirmDialog')&&!['signal','erase'].includes(step)){selector='#confirmDialog';pos=null;}
 const target=selector?document.querySelector(selector):null;
 if(highlighted!==target){highlighted?.classList.remove('lesson-focus');target?.classList.add('lesson-focus');highlighted=target;}
 const tr=value=>window.SMCityLanguage?.text(value)??value;
 const title=box.querySelector('.lesson-title'),titleText=tr(titles[stepIndex]||'สอนเล่น');if(title.textContent!==titleText)title.textContent=titleText;
 const label=box.querySelector('[role=status]'),translated=tr(message);if(label.textContent!==translated)label.textContent=translated;
 next.hidden=!manual;const nextText=tr(step==='mayor'?'จบบทสอน':'ต่อไป');if(next.textContent!==nextText)next.textContent=nextText;
 point.hidden=!pos;if(pos){const [x,y]=screen(...pos);point.style.left=x+'px';point.style.top=y+'px';}
}
function link(a,b){if(a===b)return;state.roads.get(a)?.links.add(b);state.roads.get(b)?.links.add(a);}
// Road centerlines sit on grid boundaries; the narrow carriageway still
// touches both adjacent plot cells. Clearance is independent of lane width.
function roadClearanceWidth(t){return t.clearanceWidth||t.width;}
// Keep vehicle/lot clearance unchanged. Home side setbacks instead use the
// full visual road surface, which can extend beyond its integer tile footprint.
function roadVisualCoveredCells(i,type){
 const [x,y]=xy(i),radius=(ROADS[type].visualWidth||ROADS[type].width)/2,reach=Math.ceil(radius+.5),cells=[];
 for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
  if(!valid(x+dx,y+dy)||Math.abs(dx)>=radius+.5||Math.abs(dy)>=radius+.5)continue;
  cells.push(id(x+dx,y+dy));
 }
 return cells;
}
function rebuildFootprint(){
 state.footprint.fill(-1);
 if(!state.homeSideRoadFootprint||state.homeSideRoadFootprint.length!==W*H)state.homeSideRoadFootprint=new Uint8Array(W*H);
 state.homeSideRoadFootprint.fill(0);
 for(const [i,r]of state.roads){
  const [x,y]=xy(i),w=roadClearanceWidth(ROADS[r.type]),lo=Math.floor(w/2);
  for(let dy=-lo;dy<w-lo;dy++)for(let dx=-lo;dx<w-lo;dx++)if(valid(x+dx,y+dy)){
   const p=id(x+dx,y+dy);
   if(state.footprint[p]<0||Math.hypot(dx,dy)<distance(p,state.footprint[p]))state.footprint[p]=i;
  }
  for(const tile of roadVisualCoveredCells(i,r.type))state.homeSideRoadFootprint[tile]=1;
 }
}
function distance(a,b){const p=xy(a),q=xy(b);return Math.hypot(p[0]-q[0],p[1]-q[1]);}
// Permanent 25x25 land sheets. Initial sheets are included with each map; saved
// purchases use an independent sequential price, regardless of location.
const MAP_SHEET_SIZE=25,MAP_SHEET_COLUMNS=W/MAP_SHEET_SIZE,MAP_SHEET_PRICE_STEP=200000;
const MAP_SHEET_LOCK_MESSAGE='พื้นที่ยังไม่เปิด · เลือกโหมดมือแล้วแตะแผ่นที่ดินเพื่อซื้อค่ะ';
const mapSheetId=(tx,ty)=>tx+':'+ty;
function defaultMapSheets(city,nearEntry=false){
 const opened=new Set();
 // Six complimentary sheets include every building of the starter village.
 const start=nearEntry?0:4;
 for(let ty=start;ty<=start+2;ty++)for(let tx=6;tx<=7;tx++)opened.add(mapSheetId(tx,ty));
 return opened;
}
function newMapExpansion(city,nearEntry=false){return{opened:defaultMapSheets(city,nearEntry),purchased:0,revision:0};}
function sheetAt(x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=W||y>=H)return null;
 const tx=Math.floor(x/MAP_SHEET_SIZE),ty=Math.floor(y/MAP_SHEET_SIZE);
 return{tx,ty,id:mapSheetId(tx,ty)};
}
function sheetHasLand(tx,ty){
 if(tx<0||ty<0||tx>=MAP_SHEET_COLUMNS||ty>=MAP_SHEET_COLUMNS)return false;
 if(state.city!=='phuket')return true;
 // Coastal sheets are purchasable when any useful part is on land. Sampling
 // matches the island-shaped visual cover and avoids purchasing pure ocean.
 for(let y=ty*MAP_SHEET_SIZE+2;y<(ty+1)*MAP_SHEET_SIZE;y+=5)
  for(let x=tx*MAP_SHEET_SIZE+2;x<(tx+1)*MAP_SHEET_SIZE;x+=5)
   if(!isPhuketWaterTile(x,y))return true;
 return false;
}
function sheetUnlocked(x,y){
 const sheet=sheetAt(x,y);
 return !!sheet&&!!state.mapExpansion?.opened.has(sheet.id);
}
function mapCanBuildRect(x,y,w,h){
 if(!state.mapExpansion)return true;
 for(let ty=Math.floor(y/MAP_SHEET_SIZE);ty<=Math.floor((y+h-.0001)/MAP_SHEET_SIZE);ty++)
  for(let tx=Math.floor(x/MAP_SHEET_SIZE);tx<=Math.floor((x+w-.0001)/MAP_SHEET_SIZE);tx++)
   if(!state.mapExpansion.opened.has(mapSheetId(tx,ty)))return false;
 return true;
}
function mapSheetNextPrice(){return (state.mapExpansion.purchased+1)*MAP_SHEET_PRICE_STEP;}
function unlockedLegacySheets(){
 // Previous save versions had unlimited buildable land. Grandfather every
 // sheet touched by user-created roads, buildings and decorations without cost.
 const nearEntry=northPhuketEntry()&&state.roads.has(id(164,150-PHUKET_START_SHIFT));
 const opened=defaultMapSheets(state.city,nearEntry),add=(x,y)=>{
  const tile=sheetAt(x,y);if(tile)opened.add(tile.id);
 };
 for(const [i,road] of state.roads)if(!road.main){
  for(const j of roadVisualCoveredCells(i,road.type)){const [x,y]=xy(j);add(x,y);}
 }
 for(const b of state.buildings.values()){
  const bounds=buildingBounds(b),x1=Math.floor((b.x+bounds.w-.001)/MAP_SHEET_SIZE),y1=Math.floor((b.y+bounds.h-.001)/MAP_SHEET_SIZE);
  for(let ty=Math.floor(b.y/MAP_SHEET_SIZE);ty<=y1;ty++)
   for(let tx=Math.floor(b.x/MAP_SHEET_SIZE);tx<=x1;tx++)opened.add(mapSheetId(tx,ty));
 }
 for(const t of state.plantedTrees||[])add(t.x,t.y);
 return opened;
}
function restoreMapExpansion(saved){
 if(!saved){state.mapExpansion={opened:unlockedLegacySheets(),purchased:0,revision:0};return;}
 state.mapExpansion={opened:new Set(saved.opened),purchased:saved.purchased,revision:0};
}
function buyMapSheet(sheetId){if(mayorGuard())return false;
 const parts=/^(\d{1,2}):(\d{1,2})$/.exec(sheetId||'');
 if(!parts)return false;
 const tx=+parts[1],ty=+parts[2],target=mapSheetId(tx,ty);
 if(!sheetHasLand(tx,ty)||state.mapExpansion.opened.has(target))return false;
 const price=mapSheetNextPrice();
 if(state.money<price){toast('เงินไม่พอซื้อแผ่นที่ดิน · ต้องใช้ '+money(price));return false;}
 state.money-=price;
 state.mapExpansion.opened.add(target);
 state.mapExpansion.purchased++;
 state.mapExpansion.revision++;
 mapCoverCache=null;
 buildingPlacementCache=null;
 roadPreviewCache=null;
 missionMoney('landCost',price);
 addNews('ขยายเมืองอีก 1 แผ่น · ใช้เงิน '+money(price));
 updateUI();
 toast('ซื้อแผ่นที่ดินสำเร็จ · เปิดพื้นที่ใหม่แล้วค่ะ');
 return true;
}
function openMapSheetPurchase(sheetId){
 const parts=/^(\d{1,2}):(\d{1,2})$/.exec(sheetId||'');
 if(!parts)return;
 const tx=+parts[1],ty=+parts[2];
 if(!sheetHasLand(tx,ty)){toast('พื้นที่ทะเลไม่สามารถซื้อได้ค่ะ');return;}
 if(state.mapExpansion.opened.has(sheetId)){toast('แผ่นนี้เปิดใช้งานอยู่แล้วค่ะ');return;}
 const price=mapSheetNextPrice(),affordable=state.money>=price;
 modal(`<div class="sheet-purchase-card"><span class="sheet-purchase-emblem" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="m3.5 6 5-2.4 7 2.4 5-2.4v13.5l-5 2.4-7-2.4-5 2.4V6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 3.7v13.4M15.5 6v13.5" stroke="currentColor" stroke-width="1.6"/><path d="m12 8.5 1.25 2.5 2.75.4-2 1.9.5 2.7-2.5-1.3-2.5 1.3.5-2.7-2-1.9 2.75-.4L12 8.5Z" fill="currentColor"/></svg></span><div><span class="eyebrow">CITY EXPANSION</span><h2>เปิดแผ่นที่ดินใหม่?</h2><p>ปลดล็อกพื้นที่ 25 × 25 ช่อง · ซื้อแล้วใช้งานได้ถาวร</p></div></div><div class="sheet-purchase-price"><span>ราคาแผ่นที่ ${state.mapExpansion.purchased+1}</span><strong>${money(price)}</strong><small>เงินในเมือง ${money(state.money)} · แผ่นถัดไป ${money(price+MAP_SHEET_PRICE_STEP)}</small></div>${affordable?'':`<p class="sheet-purchase-warning">เงินไม่พอ · ต้องเพิ่มอีก ${money(price-state.money)}</p>`}<div class="actions sheet-purchase-actions"><button type="button" id="cancelSheetPurchase">ไม่ซื้อ</button><button type="button" class="primary" id="confirmSheetPurchase" ${affordable?'':'disabled'}>ซื้อแผ่นนี้</button></div>`);
 $('cancelSheetPurchase').onclick=closeModal;
 $('confirmSheetPurchase').onclick=()=>{if(buyMapSheet(sheetId))closeModal();};
}
let mapCoverCacheState=null,mapCoverCacheKey='',mapCoverCache=null;
function mapCoverPreview(){
 const expansion=state.mapExpansion||newMapExpansion(state.city);
 const key=[state.city,expansion.revision,expansion.opened.size].join(':');
 if(mapCoverCache&&mapCoverCacheState===state&&mapCoverCacheKey===key)return mapCoverCache;
 mapCoverCacheState=state;mapCoverCacheKey=key;
 return mapCoverCache={size:MAP_SHEET_SIZE,opened:expansion.opened,key};
}
// A small floating purchase badge appears on hover; touching a locked sheet
// always opens the same confirmation without requiring the badge.
const mapBuyPin=document.createElement('button');
mapBuyPin.type='button';mapBuyPin.id='mapSheetBuyPin';mapBuyPin.className='map-sheet-buy-pin';
mapBuyPin.setAttribute('aria-label','ซื้อแผ่นที่ดิน');
mapBuyPin.innerHTML='<span class="map-sheet-buy-icon" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none"><path d="m3.5 6 5-2.4 7 2.4 5-2.4v13.5l-5 2.4-7-2.4-5 2.4V6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 3.7v13.4M15.5 6v13.5" stroke="currentColor" stroke-width="1.6"/><path d="m12 8.5 1.25 2.5 2.75.4-2 1.9.5 2.7-2.5-1.3-2.5 1.3.5-2.7-2-1.9 2.75-.4L12 8.5Z" fill="currentColor"/></svg></span><span class="map-sheet-buy-copy"><strong>เปิดพื้นที่</strong><small></small></span>';
mapBuyPin.hidden=true;document.body.append(mapBuyPin);
let mapPointerX=null,mapPointerY=null,mapPinAnchorSheet=null,mapPinAnchorX=null,mapPinAnchorY=null;
mapBuyPin.addEventListener('pointerdown',event=>event.stopPropagation());
mapBuyPin.onclick=()=>{const sheetId=mapBuyPin.dataset.sheet;if(sheetId)openMapSheetPurchase(sheetId);};
function updateMapBuyPin(){
 if(!state?.mapExpansion||!hover||tool!=='hand'||$('dialog').open){mapBuyPin.hidden=true;mapPinAnchorSheet=null;return;}
 const tile=sheetAt(hover.rawX??hover.x,hover.rawY??hover.y);
 if(!tile||state.mapExpansion.opened.has(tile.id)||isPhuketWaterTile(hover.rawX??hover.x,hover.rawY??hover.y)||!sheetHasLand(tile.tx,tile.ty)){
  mapBuyPin.hidden=true;mapPinAnchorSheet=null;return;
 }
 mapBuyPin.dataset.sheet=tile.id;
 mapBuyPin.querySelector('small').textContent=money(mapSheetNextPrice());
 // Anchor near the cursor, not the sheet center, which can be offscreen when zoomed in.
 if(mapPinAnchorSheet!==tile.id){
  mapPinAnchorSheet=tile.id;
  const center=screen((tile.tx+.5)*MAP_SHEET_SIZE,(tile.ty+.5)*MAP_SHEET_SIZE);
  mapPinAnchorX=mapPointerX??center[0];mapPinAnchorY=mapPointerY??center[1];
 }
 const x=mapPinAnchorX,y=mapPinAnchorY;
 mapBuyPin.style.left=Math.max(88,Math.min(innerWidth-88,x))+'px';
 mapBuyPin.style.top=Math.max(74,Math.min(innerHeight-95,y-45))+'px';
 mapBuyPin.hidden=false;
}
function drawMapCover2D(cover){
 // The fallback 2D renderer follows the same preview boundary. No input
 // handlers or build validators are affected by this tint.
 const size=cover.size,n=W/size;
 ctx.save();
 if(state.city==='phuket'){
  ctx.beginPath();
  for(let i=0;i<240;i++){
   const a=i/240*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);let lo=0,hi=240;
   for(let j=0;j<13;j++){const mid=(lo+hi)/2;if(phuketIslandOutward(198+ca*mid,150+sa*mid)<-1.6)lo=mid;else hi=mid;}
   const p=screen(198+ca*(lo+hi)/2,150+sa*(lo+hi)/2);
   if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);
  }
  ctx.closePath();ctx.clip();
 }
 for(let ty=0;ty<n;ty++)for(let tx=0;tx<n;tx++){
  if(cover.opened.has(tx+':'+ty))continue;
  const x=tx*size,y=ty*size;
  const p=[screen(x,y),screen(x+size,y),screen(x+size,y+size),screen(x,y+size)];
  poly(p,'rgba(74,93,105,.25)','rgba(219,235,224,.15)');
 }
 ctx.restore();
}
function screen(x,y,h=0){if(renderer3d)return renderer3d.screen(x,y,h);return[(x-cam.x)*T*cam.z+view.w/2,(y-cam.y)*T*cam.z*.78+view.h*.47-h*cam.z];}
function world(x,y){if(renderer3d)return renderer3d.world(x,y);return[(x-view.w/2)/(T*cam.z)+cam.x,(y-view.h*.47)/(T*cam.z*.78)+cam.y];}
function resize(){view={w:innerWidth,h:innerHeight,dpr:graphicQuality==='low'?.75:Math.min(devicePixelRatio||1,2)};if(renderer3d){renderer3d.resize();return;}canvas.width=Math.round(view.w*view.dpr);canvas.height=Math.round(view.h*view.dpr);ctx.setTransform(view.dpr,0,0,view.dpr,0,0);}
function poly(points,fill,stroke){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
function box(x,y,w,h,height,top,side='#bcbaa0',front='#d8d4b7'){
const a=screen(x,y),b=screen(x+w,y),c=screen(x+w,y+h),d=screen(x,y+h),at=screen(x,y,height),bt=screen(x+w,y,height),ct=screen(x+w,y+h,height),dt=screen(x,y+h,height);
poly([b,c,ct,bt],side);poly([d,c,ct,dt],front);poly([at,bt,ct,dt],top);return{a:at,b:bt,c:ct,d:dt};}
function tree(x,y,s=1){if(graphicQuality==='low')return;const [px,py]=screen(x,y),z=cam.z*s;ctx.fillStyle='#244c3330';ctx.beginPath();ctx.ellipse(px+7*z,py+3*z,10*z,5*z,0,0,7);ctx.fill();ctx.fillStyle='#927b50';ctx.fillRect(px-z,py-9*z,2*z,9*z);ctx.fillStyle='#548e59';ctx.beginPath();ctx.ellipse(px,py-13*z,8*z,10*z,0,0,7);ctx.fill();ctx.fillStyle='#74a966';ctx.beginPath();ctx.ellipse(px-2*z,py-17*z,6*z,6*z,0,0,7);ctx.fill();}
const terrainContourCache=new Map();
function phuketContourWorld(target){
 const key=(northPhuketEntry()?'N:':'L:')+target;
 let pts=terrainContourCache.get(key);
 if(pts)return pts;
 pts=[];
 for(let i=0;i<180;i++){
  const a=i/180*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);let lo=0,hi=240;
  for(let it=0;it<12;it++){const mid=(lo+hi)*.5;if(phuketIslandOutward(198+ca*mid,150+sa*mid)<target)lo=mid;else hi=mid;}
  const r=(lo+hi)*.5;pts.push([198+ca*r,150+sa*r]);
 }
 terrainContourCache.set(key,pts);return pts;
}
function phangNgaLandfallWorld(offset){
 const key='PN:'+offset;
 let pts=terrainContourCache.get(key);
 if(pts)return pts;
 const coast=[];for(let y=120;y<=180;y+=1)coast.push([phangNgaShoreX(y),y]);
 pts=[
  ...coast.map(([x,y])=>[x+offset*Math.max(0,1-((y-150)/30)**2),y]),
  ...coast.slice().reverse().map(([,y])=>[phangNgaWestX(y)-offset*Math.max(0,1-((y-150)/30)**2),y])
 ];
 terrainContourCache.set(key,pts);return pts;
}
function northLandfallWorld(offset){
 const key='NL:'+offset;
 let pts=terrainContourCache.get(key);
 if(pts)return pts;
 const coast=[];for(let x=PHUKET_ENTRY_X-32;x<=PHUKET_ENTRY_X+32;x++)coast.push(x);
 pts=[
  ...coast.map(x=>[x,northHeadlandFront(x)+offset*Math.max(0,1-((x-PHUKET_ENTRY_X)/32)**2)]),
  ...coast.slice().reverse().map(x=>[x,northHeadlandBack(x)-offset*Math.max(0,1-((x-PHUKET_ENTRY_X)/32)**2)])
 ];
 terrainContourCache.set(key,pts);return pts;
}
function drawTerrain(){
ctx.fillStyle='#8bc8c5';ctx.fillRect(0,0,view.w,view.h);const terrain=CITIES[state.city].terrain;
const topLeft=world(0,0),bottomRight=world(view.w,view.h),x0=Math.max(0,Math.floor(topLeft[0]-5)),x1=Math.min(300,Math.ceil(bottomRight[0]+5)),y0=Math.max(0,Math.floor(topLeft[1]-5)),y1=Math.min(300,Math.ceil(bottomRight[1]+8));
if(terrain==='island'){
poly(phuketContourWorld(2.2).map(([wx,wy])=>screen(wx,wy)),'#f1e0ad');
poly(phuketContourWorld(-1.6).map(([wx,wy])=>screen(wx,wy)),'#9fbd82');
if(northPhuketEntry()){
 poly(northLandfallWorld(2.2).map(([wx,wy])=>screen(wx,wy)),'#f1e0ad');poly(northLandfallWorld(-1.6).map(([wx,wy])=>screen(wx,wy)),'#9fbd82');
 const x=PHUKET_ENTRY_X,z=phuketCoastNorthY(x)+1.5;
 poly([[x-2.45,0],[x+2.45,0],[x+2.45,z],[x-2.45,z]].map(([a,b])=>screen(a,b)),'#d8dfd8','#516870');
 poly([[x-1.86,-18],[x+1.86,-18],[x+1.86,0],[x-1.86,0]].map(([a,b])=>screen(a,b)),'#555957');
 if(cam.z>.65){const [sx,sy]=screen(x-13,-5);ctx.fillStyle='#163e47';ctx.fillRect(sx-49,sy-14,98,28);ctx.fillStyle='#ffe1ac';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 12px Tahoma,sans-serif';ctx.fillText(window.SMCityLanguage?.get()==='en'?'Phang Nga Province':'จังหวัดพังงา',sx,sy,92);}
}else{
// A compact Phang Nga headland extends slightly beyond x=0 (the car gate).
poly(phangNgaLandfallWorld(2.2).map(([wx,wy])=>screen(wx,wy)),'#f1e0ad');
poly(phangNgaLandfallWorld(-1.6).map(([wx,wy])=>screen(wx,wy)),'#9fbd82');
poly([[phangNgaShoreX(150)-1.4,147.6],[phuketCoastX(150)+1.5,147.6],[phuketCoastX(150)+1.5,152.4],[phangNgaShoreX(150)-1.4,152.4]].map(([x,y])=>screen(x,y)),'#d8dfd8','#516870');
// Matching map plaque, offset north of the roadway. Visual only: no collider.
if(cam.z>.65){
 const [sx,sy]=screen(-4.2,163.5),w=100*Math.min(1.6,cam.z),h=28*Math.min(1.6,cam.z);
 ctx.fillStyle='#163e47';ctx.fillRect(sx-w/2,sy-h/2,w,h);
 ctx.strokeStyle='#d9b565';ctx.lineWidth=2;ctx.strokeRect(sx-w/2,sy-h/2,w,h);
 ctx.fillStyle='#ffe1ac';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font=`700 ${Math.max(10,13*Math.min(1.6,cam.z))}px Tahoma,sans-serif`;
 ctx.fillText(window.SMCityLanguage?.get()==='en'?'Phang Nga Province':'จังหวัดพังงา',sx,sy,w-8);
}
}
ctx.strokeStyle='#d0e9d68a';ctx.lineWidth=1;for(let yy=Math.max(0,y0);yy<Math.min(300,y1);yy+=5){const p=screen(phuketCoastX(yy)-6,yy);ctx.beginPath();ctx.moveTo(p[0]-32*cam.z,p[1]);ctx.quadraticCurveTo(p[0]-20*cam.z,p[1]-3,p[0]-8*cam.z,p[1]);ctx.stroke();}
}else{ctx.fillStyle=terrain==='mountain'?'#adc194':'#b4c99d';ctx.fillRect(0,0,view.w,view.h);if(terrain==='river'){ctx.strokeStyle='#93c9c4';ctx.lineWidth=12*T*cam.z;ctx.beginPath();for(let y=-10;y<=310;y+=4){const p=screen(112+Math.sin(y/29)*8,y);if(y===-10)ctx.moveTo(...p);else ctx.lineTo(...p);}ctx.stroke();}}
ctx.strokeStyle=debug||tool!=='hand'?'#4c743220':'#4c743207';ctx.lineWidth=.5;if(cam.z>.48)for(let y=y0;y<y1;y++){const a=screen(x0,y),b=screen(x1,y);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}if(cam.z>.48)for(let x=x0;x<x1;x++){ctx.beginPath();ctx.moveTo(...screen(x,y0));ctx.lineTo(...screen(x,y1));ctx.stroke();}
if(graphicQuality!=='low')for(let y=Math.floor(y0/3)*3;y<y1;y+=3)for(let x=Math.floor(x0/3)*3;x<x1;x+=3){const h=Math.abs(Math.sin(x*32.13+y*14.79)),tx=x+Math.sin(x*13+y)*1.1,ty=y+Math.cos(y*9+x)*.8,ix=Math.floor(tx),iy=Math.floor(ty);if(h<.67||!valid(ix,iy)||terrain==='island'&&tx<134||terrain==='river'&&Math.abs(tx-(112+Math.sin(ty/29)*8))<8)continue;if(state.footprint[id(ix,iy)]>=0||state.buildGrid[id(ix,iy)]>=0||(state.hiddenAutoTrees||[]).includes(id(ix,iy)))continue;tree(tx,ty,.6+h*.65);}
}
function dir(a,b){const x=a%W,y=Math.floor(a/W),u=b%W,v=Math.floor(b/W);return Math.abs(u-x)>=Math.abs(v-y)?u>x?0:2:v>y?1:3;}
function junctionDetails(i){
 if(state.junctionCache.has(i)&&state.junctionLayoutCache?.has(i))return state.junctionLayoutCache.get(i);
 const r=state.roads.get(i);if(!r)return{arms:[],hiddenEdges:[],halfX:0,halfY:0,ports:[],polygon:[]};
 const [cx,cy]=xy(i),raw=new Map(),hiddenEdges=[];
 const width=road=>roadVisualWidth(road?.type),threshold=Math.max(width(r),...[...r.links].map(n=>width(state.roads.get(n))))/2+.3;
 for(const n of r.links){const d=dir(i,n);let current=n,previous=i,travel=distance(i,n),edges=[[i,n]],steps=0;
  while(travel<threshold&&steps++<8){const next=[...(state.roads.get(current)?.links||[])].filter(k=>k!==previous&&dir(current,k)===d).sort((a,b)=>distance(i,b)-distance(i,a))[0];if(next==null)break;edges.push([current,next]);previous=current;current=next;travel=distance(i,current);}
  const continuesAroundBend=[...(state.roads.get(current)?.links||[])].some(k=>k!==previous&&dir(current,k)%2!==d%2);
  const arm={dir:d,node:n,width:width(state.roads.get(current)),reach:travel,edges,valid:travel>=threshold||continuesAroundBend||state.gates?.includes(current)};if(!raw.has(d)||raw.get(d).reach<travel)raw.set(d,arm);
 }
 let arms=[...raw.values()];if(arms.length>=3){const valid=arms.filter(a=>a.valid);if(valid.length>=2){for(const a of arms)if(!a.valid)hiddenEdges.push(...a.edges);arms=valid;}}
 const bend=arms.length===2&&arms[0].dir%2!==arms[1].dir%2;
 const rounding=arms.length>=3||bend?Math.min(.55,Math.min(...arms.map(a=>a.width))*.22):0;
 const get=d=>arms.find(a=>a.dir===d)?.width||0,halfX=Math.max(get(1),get(3),arms.length>=3?0:width(r))/2+rounding,halfY=Math.max(get(0),get(2),arms.length>=3?0:width(r))/2+rounding;
 const ports=[];for(const d of [3,0,1,2]){const arm=arms.find(a=>a.dir===d);if(!arm)continue;const h=arm.width/2,points=d===3?[[-h,-halfY],[h,-halfY]]:d===0?[[halfX,-h],[halfX,h]]:d===1?[[h,halfY],[-h,halfY]]:[[-halfX,h],[-halfX,-h]];ports.push({...arm,points,extent:d%2===0?halfX:halfY});}
 const polygon=[],borders=[];
 for(let k=0;k<ports.length;k++){const port=ports[k],next=ports[(k+1)%ports.length],a=port.points[1],b=next.points[0],edge=[a];polygon.push(...port.points);
 if(port.dir%2!==next.dir%2){const c=port.dir%2===0?[b[0],a[1]]:[a[0],b[1]],la=Math.hypot(c[0]-a[0],c[1]-a[1]),lb=Math.hypot(c[0]-b[0],c[1]-b[1]),r=Math.min(rounding,la,lb);
  if(r>1e-7){const p=[c[0]+(a[0]-c[0])*r/la,c[1]+(a[1]-c[1])*r/la],q=[c[0]+(b[0]-c[0])*r/lb,c[1]+(b[1]-c[1])*r/lb];edge.push(p);for(let n=1;n<=16;n++){const t=n/16,u=1-t;edge.push([u*u*p[0]+2*u*t*c[0]+t*t*q[0],u*u*p[1]+2*u*t*c[1]+t*t*q[1]]);}}
  else if(la>1e-8&&lb>1e-8)edge.push(c);
 }
 edge.push(b);polygon.push(...edge.slice(1,-1));borders.push(edge);
 }
 const result={node:i,x:cx,y:cy,arms,hiddenEdges,halfX,halfY,ports,polygon,borders,bend,rounding};
 if(!state.junctionLayoutCache)state.junctionLayoutCache=new Map();state.junctionLayoutCache.set(i,result);state.junctionCache.set(i,arms.length);return result;
}
function junction(i){return state.junctionCache.has(i)?state.junctionCache.get(i):junctionDetails(i).arms.length;}
function isLargeRoadBend(i){
 const road=state.roads.get(i);
 if(road?.type!=='large')return false;
 const layout=junctionDetails(i);
 return layout.bend===true&&layout.arms.length===2&&
  layout.arms.every(arm=>arm.width>=ROADS.large.visualWidth-.01);
}
// All routes through a plain bend use the same tangent points. A road edit
// replaces its cached layout, including its lane curves. Complex approaches keep
// the usual junction checks.
function parallelBendProfile(i){
 if(!isLargeRoadBend(i))return null;
 const layout=junctionDetails(i);
 if(layout.parallelProfile!==undefined)return layout.parallelProfile;
 layout.parallelProfile=null;
 const boundary=Math.min(layout.halfX,layout.halfY);
 let radius=boundary;
 const road=state.roads.get(i);
 if(road.links.size!==2)return null;
 for(const arm of layout.arms){
  let previous=i,current=arm.node;
  while(distance(i,current)<2*boundary){
   const nextRoad=state.roads.get(current);
   if(nextRoad?.type!=='large'||nextRoad.links.size!==2)return null;
   const next=[...nextRoad.links].find(n=>n!==previous);
   if(dir(current,next)!==arm.dir){
    if(!isLargeRoadBend(current))return null;
    radius=Math.min(radius,distance(i,current)/2);
    break;
   }
   previous=current;current=next;
  }
 }
 const lanes=ROADS.large.lanes/2,laneWidth=ROADS.large.visualWidth/(2*lanes);
 const offsets=Array.from({length:lanes},(_,lane)=>(lane+.5)*laneWidth);
 if(radius-offsets[lanes-1]<.2){
  // Pack the inner arcs from the curb outward. A rotating capsule sweeps
  // farther than its centerline by the length of its straight spine.
  let innerRadius=.18;
  for(let lane=lanes-1;lane>=0;lane--){
   offsets[lane]=radius-innerRadius;
   innerRadius=Math.hypot(innerRadius,CAR_SPINE_HALF)+CAR_BODY_WIDTH+.024;
  }
  if(offsets[0]*2<CAR_BODY_WIDTH+.024)return null;
 }
 return layout.parallelProfile={radius,offsets,curves:new Map()};
}
function laneChangeBoundary(i){return junction(i)>=3||isLargeRoadBend(i);}
function trafficConflictNode(i){return junction(i)>=3||isLargeRoadBend(i)&&!parallelBendProfile(i);}
junction.details=junctionDetails;

 // Real visible one-arm tips only: not gates, isolated tiles or hidden junction stubs.
 const turnaroundCache=new WeakMap();
 function turnaroundEnds(roadState=state,layoutFor=junctionDetails){
  const cached=turnaroundCache.get(roadState);
  if(cached&&cached.version===roadState.version&&cached.roads===roadState.roads&&cached.size===roadState.roads.size)return cached.ends;
  const roads=roadState.roads,gates=new Set(roadState.gates||[]),hidden=new Set(),ends=new Map();
  for(const [node,r]of roads)if(r.links.size>=3){
   for(const [a,b]of layoutFor(node)?.hiddenEdges||[]){if(roads.get(a)?.links.size===1)hidden.add(a);if(roads.get(b)?.links.size===1)hidden.add(b);}
  }
  for(const [node,r]of roads){
   if(r.links.size!==1||gates.has(node)||hidden.has(node))continue;
   const neighbor=r.links.values().next().value,other=roads.get(neighbor);
   if(!other?.links.has(node))continue;
   const [x,y]=xy(node),[nx,ny]=xy(neighbor);
   if(x!==nx&&y!==ny)continue;
   if(other.links.size>=3){const port=layoutFor(neighbor)?.ports.find(p=>p.node===node);if(port&&distance(neighbor,node)<=port.extent)continue;}
   const direction=dir(neighbor,node),width=roadVisualWidth(r.type);
   const lanes=Math.min(ROADS[r.type].lanes,ROADS[other.type].lanes)/2,laneWidth=width/ROADS[r.type].lanes;
   const reach=lanes>1?Math.max(.12,(lanes-.5)*laneWidth-.12):.12;
   const e={node,neighbor,x,y,direction,width,lanes,reach,depth:Math.min(.44,width*.5),paint:[],paintCuts:new Map()};
   if(lanes>1&&r.type===other.type){
    const [dx,dy]=DIR[direction],point=(along,across)=>[x+dx*along-dy*across,y+dy*along+dx*across];
    for(let k=1;k<lanes;k++){
     const radius=k*laneWidth,guide=[];
     for(let j=0;j<=28;j++){const t=j/28,u=1-t;guide.push(point(-reach+4*radius*u*t,radius*(1-6*t*t+4*t*t*t)));}
     e.paint.push(guide);
    }
    let a=node,prev=null,left=reach;
    while(left>1e-8){const next=[...(roads.get(a)?.links||[])].find(n=>n!==prev&&dir(n,a)===direction&&roads.get(n)?.type===r.type);if(next==null)break;
     const length=distance(a,next),cut=Math.min(1,left/length);e.paintCuts.set(a<next?a+':'+next:next+':'+a,a<next?[0,cut]:[1-cut,1]);left-=length;prev=a;a=next;}
   }
   ends.set(node,e);
  }
  turnaroundCache.set(roadState,{version:roadState.version,roads,size:roads.size,ends});return ends;
 }
 function isTurnaround(node){return turnaroundEnds().has(node);}
 function turnaroundPaintCuts(ends){const cuts=new Map();for(const e of ends.values())for(const [key,cut]of e.paintCuts||[]){const list=cuts.get(key)||[];list.push(cut);cuts.set(key,list);}return cuts;}
 function trimTurnaroundPaint(lo,hi,cuts){let ranges=[[lo,hi]];for(const [a,b]of cuts||[]){const next=[];for(const [x,y]of ranges){if(b<=x||a>=y)next.push([x,y]);else{if(a>x)next.push([x,a]);if(b<y)next.push([b,y]);}}ranges=next;}return ranges;}
 function turnaroundArc(end,margin=0){
  const [dx,dy]=DIR[end.direction],radius=end.width*.5+margin,depth=end.depth+margin,points=[];
  for(let k=0;k<=40;k++){const a=-Math.PI*.5+k*Math.PI/40;points.push([end.x+dx*Math.cos(a)*depth-dy*Math.sin(a)*radius,end.y+dy*Math.cos(a)*depth+dx*Math.sin(a)*radius]);}
  return points;
 }

junction.turnarounds=turnaroundEnds;junctionDetails.turnarounds=turnaroundEnds;junction.turnaroundPaintCuts=turnaroundPaintCuts;junction.trimTurnaroundPaint=trimTurnaroundPaint;

// Rendering-only curves: keep all simulation ports, lane widths, graph links,
// collision limits and motion plans intact. The two borders and lane paint
// share one tangent-matched quarter-ellipse construction.
const roadArtLayoutCache=new WeakMap(),roadArtTerminalCache=new WeakMap();
function roadArtQuarter(a,b,c,steps=32){
 const k=.5522847498307936,p=[a[0]+(c[0]-a[0])*k,a[1]+(c[1]-a[1])*k],q=[b[0]+(c[0]-b[0])*k,b[1]+(c[1]-b[1])*k],out=[];
 for(let i=0;i<=steps;i++){const t=i/steps,u=1-t;out.push([u*u*u*a[0]+3*u*u*t*p[0]+3*u*t*t*q[0]+t*t*t*b[0],u*u*u*a[1]+3*u*u*t*p[1]+3*u*t*t*q[1]+t*t*t*b[1]]);}
 return out;
}
function roadArtLayout(layout){
 if(!layout?.bend||layout.ports.length!==2)return layout;
 const old=roadArtLayoutCache.get(layout);if(old)return old;
 const ports=layout.ports,polygon=[],borders=[];
 for(let i=0;i<2;i++){
  const a=ports[i],b=ports[(i+1)%2],p=a.points[1],q=b.points[0],c=a.dir%2===0?[q[0],p[1]]:[p[0],q[1]];
  const edge=roadArtQuarter(p,q,c);polygon.push(...a.points,...edge.slice(1,-1));borders.push(edge);
 }
 const result={...layout,polygon,borders};roadArtLayoutCache.set(layout,result);return result;
}
function roadArtBendGuide(layout,oa,ob){
 const [a,b]=layout.ports,va=DIR[a.dir],vb=DIR[b.dir];
 const p=[va[0]*a.extent-va[1]*oa,va[1]*a.extent+va[0]*oa],q=[vb[0]*b.extent+vb[1]*ob,vb[1]*b.extent-vb[0]*ob],c=a.dir%2===0?[q[0],p[1]]:[p[0],q[1]];
 return roadArtQuarter(p,q,c).map(([x,y])=>[layout.x+x,layout.y+y]);
}
// The outer edge is a member of the same cubic family as the lane
// markings, not an added semicircle beyond the end of the road.
function roadArtTerminalArc(end,margin=0){
 if(!end.parallelCap)return turnaroundArc(end,margin);
 const [dx,dy]=DIR[end.direction],radius=end.width*.5+margin,points=[];
 for(let j=0;j<=40;j++){
  const t=j/40,u=1-t,along=-end.reach+4*radius*u*t,across=radius*(1-6*t*t+4*t*t*t);
  points.push([end.x+dx*along+dy*across,end.y+dy*along-dx*across]);
 }
 return points;
}
function roadArtTerminals(roadState,ends){
 const cached=roadArtTerminalCache.get(roadState);
 if(cached?.ends===ends)return cached.result;
 const result=new Map();
 for(const [node,e]of ends){
  if(!roadState.roads.has(node))continue;
  const r=roadState.roads.get(node),half=e.width*.5;
  let parallelCap=e.lanes>1&&e.paint?.length===e.lanes-1&&e.paintCuts?.size>0;
  // Leave tightly packed bends, junctions and width transitions alone.
  // Only trim an unbroken straight approach with sufficient clearance.
  let previous=null,current=node,length=0;
  const need=e.reach+half+.6;
  while(parallelCap&&length<need){
   const road=roadState.roads.get(current);
   const next=[...(road?.links||[])].filter(n=>n!==previous&&dir(n,current)===e.direction&&roadState.roads.get(n)?.type===r.type);
   if(next.length!==1||current!==node&&road.links.size!==2){parallelCap=false;break;}
   length+=distance(current,next[0]);previous=current;current=next[0];
  }
  result.set(node,{...e,parallelCap,depth:e.depth});
 }
 roadArtTerminalCache.set(roadState,{ends,result});return result;
}
function roadArtSurfaceCuts(ends){
 const parallel=new Map([...ends].filter(([,e])=>e.parallelCap));
 return turnaroundPaintCuts(parallel);
}
junction.roadArtLayout=roadArtLayout;junction.roadArtBendGuide=roadArtBendGuide;junction.roadArtTerminals=roadArtTerminals;junction.roadArtTerminalArc=roadArtTerminalArc;junction.roadArtSurfaceCuts=roadArtSurfaceCuts;

// Shared visual-only streetscape: no road graph, lanes, plots or prices change.
function sameCameraView(memo){
 const rv=renderer3d?.cameraViewVersion||0;
 if(memo.cx===cam.x&&memo.cy===cam.y&&memo.cz===cam.z&&memo.ca===cam.angle&&memo.ce===cam.elevation&&memo.vw===view.w&&memo.vh===view.h&&memo.rv===rv)return true;
 memo.cx=cam.x;memo.cy=cam.y;memo.cz=cam.z;memo.ca=cam.angle;memo.ce=cam.elevation;memo.vw=view.w;memo.vh=view.h;memo.rv=rv;
 return false;
}
const roadsideVisualCache=new WeakMap();
function roadsideVisuals(roadState=state,roadDetails=junctionDetails){
 const cached=roadsideVisualCache.get(roadState);
 if(cached&&cached.version===roadState.version&&cached.roadsSize===roadState.roads.size&&cached.details===roadDetails&&cached.buildings.length===roadState.buildings.size*4){
  let same=true,idx=0;
  for(const b of roadState.buildings.values()){
   if(cached.buildings[idx]!==b.id||cached.buildings[idx+1]!==b.x||cached.buildings[idx+2]!==b.y||cached.buildings[idx+3]!==(b.rotation||0)){same=false;break;}
   idx+=4;
  }
  if(same)return cached.faces;
 }
 const faces=[],layouts=new Map(),nearby=new Map(),hidden=new Set(),edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
 const artEnds=roadArtTerminals(roadState,roadDetails.turnarounds?.(roadState,roadDetails)||new Map()),surfaceCuts=roadArtSurfaceCuts(artEnds);
 faces.plants=[];
 const margin=w=>Math.abs(w-ROADS.small.visualWidth)<.01?(roadClearanceWidth(ROADS.small)-w)/2:.14;
 const blockers=new Map(),gates=[];
 const indexRect=rect=>{for(let x=Math.floor(rect.x0/8);x<=Math.floor(rect.x1/8);x++)for(let y=Math.floor(rect.y0/8);y<=Math.floor(rect.y1/8);y++){const key=x+':'+y;if(!blockers.has(key))blockers.set(key,[]);blockers.get(key).push(rect);}};
 for(const b of roadState.buildings.values()){
  const t=CATALOG[b.key];if(!t)continue;const bounds=buildingBounds(b);
  indexRect({x0:b.x,y0:b.y,x1:b.x+bounds.w,y1:b.y+bounds.h,building:b.id});
  const n=DIR[((b.rotation||0)+1)%4],side=[-n[1],n[0]];
  for(const access of b.access||[]){
   const road=roadState.roads.get(access.node);if(!road)continue;
   const u=access.entry?(t.frontageEntranceU??.45):(t.frontageExitU??(t.dualParking?(access.zone==='A'?t.parkingExitA:t.parkingExitB):t.parkingExitU??t.plotWidth-.45));
   const p=lotPoint(b,u,t.plotHeight),x=p.x-.5,y=p.y-.5,rx=access.node%W,ry=Math.floor(access.node/W),half=roadVisualWidth(road.type)/2;
   const gap=(rx-x)*n[0]+(ry-y)*n[1]-half,width=t.compactCottage?.36:t.dualParking?.54:.72;
   const a=-.08,z=Math.max(.06,gap+.035);
   // Widen toward the street with a curved shoulder on either side.
   const flare=Math.min(width*.20,Math.max(0,gap*.32));
   const edge=Array.from({length:7},(_,i)=>{
    const t=i/6;
    return [width/2+flare*t*t,a+(z-a)*t];
   });
   const corners=[...edge.map(([s,v])=>[-s,v]),...edge.reverse()].map(([s,v])=>[x+side[0]*s+n[0]*v,y+side[1]*s+n[1]*v]);
   const grade={x,y,nx:n[0],ny:n[1],start:a,end:z};
   for(let i=0;i<6;i++){
    const outline=[corners[i],corners[13-i],corners[12-i],corners[i+1]];
    const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
    indexRect({x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys),gate:true,outline});
    if(gap>1e-4)gates.push({corners:outline,building:b.id,grade});
   }
  }
 }
 const clip=(poly,axis,value,less)=>{
  if(!poly.length)return [];const output=[];let a=poly[poly.length-1],ai=less?a[axis]<=value:a[axis]>=value;
  for(const b of poly){const bi=less?b[axis]<=value:b[axis]>=value;if(ai!==bi){const t=(value-a[axis])/(b[axis]-a[axis]);output.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}if(bi)output.push(b);a=b;ai=bi;}
  return output;
 };
 const subtract=(poly,r)=>{
  let inside=poly;const outside=[];
  if(r.outline){
   for(let i=0;i<r.outline.length;i++){
    const a=r.outline[i],b=r.outline[(i+1)%r.outline.length];
    const distance=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    const kept=[],removed=[];
    for(let j=0;j<inside.length;j++){
     const p=inside[j],q=inside[(j+1)%inside.length],dp=distance(p),dq=distance(q);
     (dp<=0?kept:removed).push(p);
     if((dp<=0)!==(dq<=0)){
      const t=dp/(dp-dq),cross=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
      kept.push(cross);removed.push(cross);
     }
    }
    if(removed.length>=3)outside.push(removed);
    inside=kept;
    if(inside.length<3)break;
   }
   return outside;
  }
  for(const [axis,value,less] of [[0,r.x0,false],[0,r.x1,true],[1,r.y0,false],[1,r.y1,true]]){
   const part=clip(inside,axis,value,!less);if(part.length>=3)outside.push(part);inside=clip(inside,axis,value,less);if(inside.length<3)break;
  }
  return outside;
 };
 const emit=(points,color,height,thickness,role,ignoreBuilding=null,grade=null)=>{
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),obstacles=new Set();
  for(let x=Math.floor(x0/8);x<=Math.floor(x1/8);x++)for(let y=Math.floor(y0/8);y<=Math.floor(y1/8);y++)for(const r of blockers.get(x+':'+y)||[])if(!(r.building===ignoreBuilding||grade&&r.gate)&&r.x0<x1&&r.x1>x0&&r.y0<y1&&r.y1>y0)obstacles.add(r);
  let parts=[points];for(const r of obstacles){parts=parts.flatMap(poly=>subtract(poly,r));if(!parts.length)return;}
  for(const poly of parts){let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-a[1]*b[0];}if(Math.abs(area)>1e-7)faces.push({points:poly,color,height,thickness,role,grade});}
 };
 const strip=(points,inner,outer,color,height,thickness,role)=>{
  const pairs=[];
  for(let i=0;i<points.length;i++){
   const a=points[Math.max(0,i-1)],p=points[i],b=points[Math.min(points.length-1,i+1)],ax=p[0]-a[0],ay=p[1]-a[1],bx=b[0]-p[0],by=b[1]-p[1],al=Math.hypot(ax,ay),bl=Math.hypot(bx,by);
   if(al<1e-8&&bl<1e-8){pairs.push(null);continue;}
   const na=al?[ay/al,-ax/al]:[by/bl,-bx/bl],nb=bl?[by/bl,-bx/bl]:na;
   let nx=na[0]+nb[0],ny=na[1]+nb[1],length=Math.hypot(nx,ny)||1;nx/=length;ny/=length;const m=1/Math.max(.5,nx*nb[0]+ny*nb[1]);
   pairs.push([[p[0]+nx*inner*m,p[1]+ny*inner*m],[p[0]+nx*outer*m,p[1]+ny*outer*m]]);
  }
  for(let i=1;i<pairs.length;i++)if(pairs[i-1]&&pairs[i])emit([pairs[i-1][0],pairs[i][0],pairs[i][1],pairs[i-1][1]],color,height,thickness,role);
 };
 for(const [node] of roadState.roads){const l=roadDetails(node);if(!l)continue;for(const [a,b] of l.hiddenEdges||[])hidden.add(edgeKey(a,b));if(l.arms.length>=3||l.bend)layouts.set(node,roadArtLayout(l));}
 for(const l of layouts.values())for(let x=Math.floor(l.x-l.halfX-2);x<=Math.ceil(l.x+l.halfX+2);x++)for(let y=Math.floor(l.y-l.halfY-2);y<=Math.ceil(l.y+l.halfY+2);y++){const key=y*W+x;if(!nearby.has(key))nearby.set(key,[]);nearby.get(key).push(l);}
 for(const [i,r] of roadState.roads)for(const j of r.links){
  if(j<i||hidden.has(edgeKey(i,j)))continue;const x=i%W,y=Math.floor(i/W),nx=j%W,ny=Math.floor(j/W),dx=nx-x,dy=ny-y,len=Math.hypot(dx,dy);if(!len)continue;
  let wa=roadVisualWidth(r.type),wb=roadVisualWidth(roadState.roads.get(j)?.type),intervals=[[0,1]];
  for(const l of new Set([...(nearby.get(i)||[]),...(nearby.get(j)||[])])){
   const horizontal=Math.abs(dx)>Math.abs(dy),d=horizontal?((x+nx)/2>=l.x?0:2):((y+ny)/2>=l.y?1:3),arm=l.arms.find(a=>a.dir===d);
   if(!arm||(horizontal?Math.abs(y-l.y):Math.abs(x-l.x))>.01)continue;wa=wb=arm.width;
   let lo=0,hi=1;for(const [start,delta,min,max] of [[x,dx,l.x-l.halfX,l.x+l.halfX],[y,dy,l.y-l.halfY,l.y+l.halfY]]){if(Math.abs(delta)<1e-9){if(start<min||start>max)hi=-1;}else{const a=(min-start)/delta,b=(max-start)/delta;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}}
   if(hi>lo){const next=[];for(const [a,b] of intervals){if(hi<=a||lo>=b)next.push([a,b]);else{if(lo>a)next.push([a,lo]);if(hi<b)next.push([hi,b]);}}intervals=next;}
  }
  intervals=intervals.flatMap(([lo,hi])=>trimTurnaroundPaint(lo,hi,surfaceCuts.get(edgeKey(i,j))));
  const px=-dy/len,py=dx/len,p=(t,offset)=>[x+dx*t+px*offset,y+dy*t+py*offset];
  for(const [lo,hi] of intervals)for(const sign of [-1,1]){
   const inner=t=>(wa+(wb-wa)*t)/2,outer=t=>inner(t)+margin(wa)+(margin(wb)-margin(wa))*t;
   const quad=(a,b,from,to)=>[p(a,sign*from(a)),p(b,sign*from(b)),p(b,sign*to(b)),p(a,sign*to(a))];
   const garden=r.type==='small'&&roadState.roads.get(j)?.type==='small'&&Math.abs(wa-ROADS.small.visualWidth)<.01&&Math.abs(wb-wa)<.01;
   if(garden){
    emit(quad(lo,hi,t=>inner(t)+.025,outer),'#b2b5aa',.115,.035,'sidewalk');
    emit(quad(lo,hi,inner,t=>inner(t)+.025),'#929b87',.13,.035,'curb');
    // Rounded hedge groups are set back from junction corners.
    if(.5-.46/len>=lo&&.5+.46/len<=hi){
     const [cx,cy]=p(.5,sign*(inner(.5)+(outer(.5)-inner(.5))*.56)),ux=dx/len,uy=dy/len;
     const hx=Math.abs(ux)*.47+Math.abs(px)*.16,hy=Math.abs(uy)*.47+Math.abs(py)*.16;
     let clear=true;
     for(let bx=Math.floor((cx-hx)/8);bx<=Math.floor((cx+hx)/8)&&clear;bx++)for(let by=Math.floor((cy-hy)/8);by<=Math.floor((cy+hy)/8)&&clear;by++)for(const r of blockers.get(bx+':'+by)||[])
      {const pad=r.gate?.08:.005;if(cx+hx>r.x0-pad&&cx-hx<r.x1+pad&&cy+hy>r.y0-pad&&cy-hy<r.y1+pad){clear=false;break;}}
     if(clear){
      const seed=(Math.imul(i+1,1664525)^Math.imul(j+17,1013904223)^(sign<0?0x51a3:0x1297))>>>0;faces.plants.push({x:cx,y:cy,ux,uy,angle:-Math.atan2(dy,dx),seed,flower:seed%3!==0});
      // Rounded mulch is tucked under the foliage, not a repeated rectangular tray.
      emit(Array.from({length:10},(_,n)=>{const a=n*Math.PI/5;return [cx+ux*Math.cos(a)*.39+px*Math.sin(a)*.12,cy+uy*Math.cos(a)*.39+py*Math.sin(a)*.12];}),'#687b58',.118,.008,'planting-bed');
     }
    }
   }else{
    emit(quad(lo,hi,t=>inner(t)+.055,outer),'#c6c9c4',.135,.045,'sidewalk');
    emit(quad(lo,hi,inner,t=>inner(t)+.055),'#e1dfd5',.16,.065,'curb');
    for(const t of [.25,.75])if(t>lo&&t<hi&&outer(t)-inner(t)>.20){const dt=Math.min(.006/len,(hi-lo)/5);emit(quad(t-dt,t+dt,t=>inner(t)+.06,outer),'#a4aca5',.138,.004,'sidewalk-joint');}
   }
  }
 }
 for(const l of layouts.values()){
  const w=Math.min(...l.arms.map(a=>margin(a.width)));
  for(const border of l.borders||[]){const points=border.map(([x,y])=>[l.x+x,l.y+y]);
   if(l.arms.every(a=>Math.abs(a.width-ROADS.small.visualWidth)<.01)){
    strip(points,.025,w,'#b2b5aa',.115,.035,'sidewalk');strip(points,0,.025,'#929b87',.13,.035,'curb');
   }else{strip(points,.055,w,'#c6c9c4',.135,.045,'sidewalk');strip(points,0,.055,'#e1dfd5',.16,.065,'curb');}
  }
 }
 for(const [node,e]of artEnds){
  const small=roadState.roads.get(node)?.type==='small',points=roadArtTerminalArc(e);
  if(small){strip(points,.025,.12,'#b2b5aa',.115,.035,'sidewalk');strip(points,0,.025,'#929b87',.13,.035,'curb');}
  else{strip(points,.055,.14,'#c6c9c4',.135,.045,'sidewalk');strip(points,0,.055,'#e1dfd5',.16,.065,'curb');}
 }
 for(const gate of gates)emit(gate.corners,'#58666a',.103,.045,'driveway',gate.building,gate.grade);
 const buildingsSnap=new Int32Array(roadState.buildings.size*4);
 let snapIdx=0;
 for(const b of roadState.buildings.values()){
  buildingsSnap[snapIdx++]=b.id;buildingsSnap[snapIdx++]=b.x;buildingsSnap[snapIdx++]=b.y;buildingsSnap[snapIdx++]=b.rotation||0;
 }
 roadsideVisualCache.set(roadState,{version:roadState.version,roadsSize:roadState.roads.size,details:roadDetails,buildings:buildingsSnap,faces});return faces;
}
// Cache only static road geometry, never traffic or live signal colors.
let roadDrawGeometry2D=null;
function roadGeometryFor2D(roadState,roadDetails){
 const state=roadState,cacheable=roadState===currentRoadGeometryOwner2D();
 const old=roadDrawGeometry2D;
 if(cacheable&&old&&old.owner===state&&old.roads===state.roads&&old.version===state.version&&old.size===state.roads.size&&old.details===roadDetails)return old;
 const layouts=new Map(),nearby=new Map(),hidden=new Set(),edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(const [node]of state.roads){const layout=roadDetails(node);for(const [a,b]of layout.hiddenEdges)hidden.add(edgeKey(a,b));if(layout.arms.length>=3||layout.bend)layouts.set(node,roadArtLayout(layout));}
 for(const l of layouts.values())for(let yy=Math.floor(l.y-l.halfY-2);yy<=Math.ceil(l.y+l.halfY+2);yy++)for(let xx=Math.floor(l.x-l.halfX-2);xx<=Math.ceil(l.x+l.halfX+2);xx++){const key=id(xx,yy);if(!nearby.has(key))nearby.set(key,[]);nearby.get(key).push(l);}
 const ends=roadArtTerminals(state,roadDetails.turnarounds?.(state,roadDetails)||new Map()),paintCuts=turnaroundPaintCuts(ends),surfaceCuts=roadArtSurfaceCuts(ends);
 const segments=[];
 for(const [i,r]of state.roads)for(const n of r.links){if(n<i||hidden.has(edgeKey(i,n)))continue;const [x,y]=xy(i),[nx,ny]=xy(n),dx=nx-x,dy=ny-y,length=Math.hypot(dx,dy),other=state.roads.get(n);let wa=roadVisualWidth(r.type),wb=roadVisualWidth(other?.type),intervals=[[0,1]];
 for(const l of new Set([...(nearby.get(i)||[]),...(nearby.get(n)||[])])){const horizontal=Math.abs(dx)>Math.abs(dy),d=horizontal?((x+nx)/2>=l.x?0:2):((y+ny)/2>=l.y?1:3),arm=l.arms.find(a=>a.dir===d);if(!arm||(horizontal?Math.abs(y-l.y):Math.abs(x-l.x))>.01)continue;wa=wb=arm.width;let lo=0,hi=1;for(const [start,delta,min,max]of [[x,dx,l.x-l.halfX,l.x+l.halfX],[y,dy,l.y-l.halfY,l.y+l.halfY]]){if(Math.abs(delta)<1e-9){if(start<min||start>max)hi=-1;}else{const a=(min-start)/delta,b=(max-start)/delta;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}}if(hi>lo){const next=[];for(const [a,b]of intervals){if(hi<=a||lo>=b)next.push([a,b]);else{if(lo>a)next.push([a,lo]);if(hi<b)next.push([hi,b]);}}intervals=next;}}
 intervals=intervals.flatMap(([lo,hi])=>trimTurnaroundPaint(lo,hi,surfaceCuts.get(edgeKey(i,n))));
 const px=-dy/length,py=dx/length,point=(t,off)=>[x+dx*t+px*off,y+dy*t+py*off];segments.push({r,other,x,y,dx,dy,length,wa,wb,intervals,point,paintCuts:paintCuts.get(edgeKey(i,n))});
 }
 const result={owner:state,roads:state.roads,version:state.version,size:state.roads.size,details:roadDetails,layouts,nearby,ends,segments};
 if(cacheable)roadDrawGeometry2D=result;
 return result;
}
function currentRoadGeometryOwner2D(){return state;}
function drawRoads(roadState=state,roadDetails=junctionDetails){
 const state=roadState,PREMIUM_CONCRETE='#555957',CONCRETE_JOINT='#4e5250',PREMIUM_LANE='#f0ede4',PREMIUM_CENTER='#d6b36a',PREMIUM_EDGE='#cfd0ca';
 const {layouts,nearby,ends,segments:allSegments}=roadGeometryFor2D(state,roadDetails);
 // The segment surface and every lane guide lie within four world cells of
 // its endpoint bounding box. Add a screen-space margin for stroke edges.
 const [left,top]=world(-8,-8),[right,bottom]=world(view.w+8,view.h+8);
 const segments=allSegments.filter(s=>Math.max(s.x,s.x+s.dx)+4>=left&&Math.min(s.x,s.x+s.dx)-4<=right&&Math.max(s.y,s.y+s.dy)+4>=top&&Math.min(s.y,s.y+s.dy)-4<=bottom);
 for(const seg of segments){const {r,other,wa,wb,intervals,point}=seg;
 for(const [lo,hi]of intervals)for(const border of [.14,0]){const a=wa+(wb-wa)*lo,b=wa+(wb-wa)*hi;poly([point(lo,-a/2-border),point(hi,-b/2-border),point(hi,b/2+border),point(lo,a/2+border)].map(([x,y])=>screen(x+.5,y+.5)),border?'#c9c8b5':heat?roadColor(r):r.type==='large'&&other?.type==='large'?PREMIUM_CONCRETE:'#47565c');}}
 for(const [node,end]of ends){if(!state.roads.has(node))continue;const r=state.roads.get(node);for(const margin of [.14,0])poly(roadArtTerminalArc(end,margin).map(([x,y])=>screen(x+.5,y+.5)),margin?'#c9c8b5':heat?roadColor(r):r.type==='large'?PREMIUM_CONCRETE:'#47565c');}
 for(const l of layouts.values())poly(l.polygon.map(([x,y])=>screen(l.x+.5+x,l.y+.5+y)),!heat&&l.arms.length>=2&&l.arms.every(a=>Math.abs(a.width-ROADS.large.visualWidth)<.02)?PREMIUM_CONCRETE:'#47565c');
 // Purchased AI: illuminate only that intersection's center in 2D fallback.
 for(const [node,l]of layouts)if(state.signals.get(node)?.mode==='smart'){
  const [x,y]=screen(l.x+.5,l.y+.5);
  ctx.save();ctx.fillStyle='#36d4f466';ctx.strokeStyle='#9af4ff';ctx.lineWidth=Math.max(1,cam.z*1.5);
  ctx.beginPath();ctx.arc(x,y,Math.max(5,8*cam.z),0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.restore();
 }
 const roadside=roadsideVisuals(roadState,roadDetails);
 for(const face of roadside)poly(face.points.map(([x,y])=>screen(x+.5,y+.5)),face.color);
 for(const plant of roadside.plants||[]){
  const green=['#477b50','#568c57','#65975d','#73a563'];
  for(let n=0;n<4;n++){
   const along=[-.28,-.09,.11,.29][n],q=screen(plant.x+.5+plant.ux*along,plant.y+.5+plant.uy*along,.28+(n%2)*.025);
   ctx.fillStyle=green[(n+(plant.seed>>>6))%4];ctx.beginPath();ctx.ellipse(q[0],q[1],.15*T*cam.z,.125*T*cam.z,0,0,Math.PI*2);ctx.fill();
   if(plant.flower&&(n===1||n===3)){ctx.fillStyle=['#d97da2','#b28dd1','#e6bb56','#e89d78'][(plant.seed>>>8)%4];for(let k=0;k<5;k++){const a=k*Math.PI*2/5;ctx.beginPath();ctx.arc(q[0]+Math.cos(a)*.035*T*cam.z,q[1]+Math.sin(a)*.027*T*cam.z,Math.max(.8,.027*T*cam.z),0,Math.PI*2);ctx.fill();}}
  }
 }
 const stroke=(points,color,width=.025,dashed=false)=>{if(points.length<2)return;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(...screen(x+.5,y+.5)):ctx.moveTo(...screen(x+.5,y+.5)));ctx.strokeStyle=color;ctx.lineWidth=Math.max(.55,width*T*cam.z);ctx.lineJoin='round';ctx.lineCap='butt';ctx.setLineDash(dashed?[.45*T*cam.z,.55*T*cam.z]:[]);ctx.stroke();ctx.setLineDash([]);};
 for(const [node,end]of ends)if(state.roads.has(node))stroke(roadArtTerminalArc(end),state.roads.get(node).type==='large'?PREMIUM_EDGE:'#dce3d8',.025);
 // Match 3D concrete joints without a texture or an extra road tile.
 if(!heat)for(const s of segments){
  if(s.r.type!=='large'||s.other?.type!=='large'||s.intervals.length!==1||
    Math.abs(s.intervals[0][0])>1e-8||Math.abs(s.intervals[0][1]-1)>1e-8||
    nearby.has(id(s.x,s.y))||nearby.has(id(s.x+s.dx,s.y+s.dy))||
    (Math.abs(s.dx)>.5?s.x:s.y)%3!==0)continue;
  const half=Math.min(s.wa,s.wb)*.5-.045;
  stroke([s.point(.5,-half),s.point(.5,half)],CONCRETE_JOINT,.010);
 }
 const capacity=width=>Math.max(1,(Object.values(ROADS).find(t=>Math.abs(t.visualWidth-width)<.01)?.lanes||2)/2);
 for(const seg of segments){const ca=capacity(seg.wa),cb=capacity(seg.wb);
  const premium=seg.r.type==='large'&&seg.other?.type==='large'&&
    Math.abs(seg.wa-ROADS.large.visualWidth)<.02&&Math.abs(seg.wb-ROADS.large.visualWidth)<.02;
  for(const [lo,hi]of seg.intervals){
   const guide=(oa,ob,color,dashed=false)=>{const edge=Math.abs(oa-seg.wa/2)<1e-7||Math.abs(oa+seg.wa/2)<1e-7;for(const [a,b]of edge?[[lo,hi]]:trimTurnaroundPaint(lo,hi,seg.paintCuts))stroke([seg.point(a,oa+(ob-oa)*a),seg.point(b,oa+(ob-oa)*b)],color,color==='#ead78c'||color===PREMIUM_CENTER?.018:.025,dashed);};
   for(const sign of [-1,1]){
    guide(.035*sign,.035*sign,premium?PREMIUM_CENTER:'#ead78c');
    guide(seg.wa/2*sign,seg.wb/2*sign,premium?PREMIUM_EDGE:'#dce3d8');
    for(let k=1;k<Math.max(ca,cb);k++)guide(
     Math.min(seg.wa/2-.1,k*seg.wa/(ca*2))*sign,
     Math.min(seg.wb/2-.1,k*seg.wb/(cb*2))*sign,
     premium?PREMIUM_LANE:'#dce3d8',true);
   }
  }
 }
 for(const [node,e]of ends)if(state.roads.has(node))for(const guide of e.paint||[])stroke(guide,state.roads.get(node).type==='large'?PREMIUM_LANE:'#dce3d8',.025,true);
 for(const l of layouts.values()){
 const premiumLayout=l.arms.length>=2&&l.arms.every(a=>Math.abs(a.width-ROADS.large.visualWidth)<.02);
 for(const edge of l.borders){const points=edge.map(([x,y])=>[l.x+x,l.y+y]);stroke(points,'#c9c8b5',.28);stroke(points,premiumLayout?PREMIUM_EDGE:'#dce3d8');}
 if(l.bend){const [a,b]=l.ports,ca=capacity(a.width),cb=capacity(b.width),guide=(oa,ob,color,dashed=false)=>stroke(roadArtBendGuide(l,oa,ob),color,color==='#ead78c'||color===PREMIUM_CENTER?.018:.025,dashed);for(const sign of [-1,1]){guide(.035*sign,.035*sign,premiumLayout?PREMIUM_CENTER:'#ead78c');for(let k=1;k<Math.max(ca,cb);k++)guide(Math.min(a.width/2-.1,k*a.width/(ca*2))*sign,Math.min(b.width/2-.1,k*b.width/(cb*2))*sign,premiumLayout?PREMIUM_LANE:'#dce3d8',true);}}
 else if(cam.z>.4){for(const port of l.ports){const d=port.dir,[vx,vy]=DIR[d],px=-vy,py=vx,offset=port.extent+.13,point=(along,side)=>[l.x+vx*along+px*side,l.y+vy*along+py*side];stroke([point(offset,.06),point(offset,port.width/2-.06)],premiumLayout?PREMIUM_LANE:'#edf0df',.075);const [sx,sy]=screen(...point(offset,port.width/2+.3).map(v=>v+.5));ctx.fillStyle='#263e3a';ctx.fillRect(sx-2*cam.z,sy-4*cam.z,4*cam.z,8*cam.z);const light=signalColor(l.node,(d+2)%4);ctx.fillStyle=light==='green'?'#a4dc90':light==='yellow'?'#efd581':'#f08b75';ctx.beginPath();ctx.arc(sx,sy,1.7*cam.z,0,7);ctx.fill();}}
 }
 if(selected?.kind==='road'&&junction(selected.id)>=3){const [x,y]=xy(selected.id),p=screen(x+.5,y+.5);ctx.strokeStyle='#fff0a9';ctx.lineWidth=2.5*cam.z;ctx.beginPath();ctx.arc(p[0],p[1],Math.max(12,17*cam.z),0,Math.PI*2);ctx.stroke();}
 if(debug)for(const [i]of state.roads){const [x,y]=xy(i),p=screen(x+.5,y+.5);ctx.fillStyle='#fff';ctx.font=`${9*cam.z}px monospace`;ctx.fillText(String(occupancy(i)),p[0],p[1]);}
}

function roadColor(r){return r.wait>4?'#363b38':r.wait>1?'#e36351':r.load>.75?'#edaa51':r.load>.4?'#dbce68':'#67ab76';}
// Split phasing: one approach is green at a time, every lane from that approach.
const SIGNAL_YELLOW_MINUTES=1,SIGNAL_CLEAR_MINUTES=1,SIGNAL_MIN_GREEN=5,SIGNAL_MAX_GREEN=240;
const RECOMMENDED_SIGNAL_GREEN_MINUTES=6;
// Live queue pressure decides green duration, except for a continuously waiting red approach.
const AI_SIGNAL_PRICE=1000000,AI_MIN_GREEN=5,AI_POLL_MINUTES=.65,AI_MAX_WAIT_MINUTES=60;
let nextAISignalPoll=-Infinity;
// 'incoming' describes travel heading, so its source approach is opposite.
const SIGNAL_DIRECTION_NAMES=['จากทิศตะวันตก','จากทิศเหนือ','จากทิศตะวันออก','จากทิศใต้'];
const signalDefaults=()=>({...state.signalDefaults,mode:'auto',axis:0,holdUntil:0});
function signalSettings(i){return state.signals.get(i)||signalDefaults();}
function signalSlots(i){
 if(!state.roads.has(i)||junction(i)<3)return[];
 const cache=state.signalSlotCache??(state.signalSlotCache=new Map()),cached=cache.get(i);
 if(cached)return cached;
 const slots=[...junctionDetails(i).arms].sort((a,b)=>a.dir-b.dir).map(arm=>{
  const incoming=(arm.dir+2)%4;
  return{incoming,axis:incoming%2,lanes:laneCapacity(arm.node,incoming),node:arm.node};
 });
 cache.set(i,slots);return slots;
}
function signalDuration(setting,slot){return slot.axis===0?setting.eastWest:setting.northSouth;}
function signalCycle(i){const setting=signalSettings(i);return signalSlots(i).reduce((n,slot)=>n+(setting.mode==='smart'?12:signalDuration(setting,slot))+SIGNAL_YELLOW_MINUTES+SIGNAL_CLEAR_MINUTES,0);}
function signalProgress(i){const cycle=signalCycle(i);return cycle?(state.time+(i%17)*cycle/24)%cycle:0;}
function signalManualSlot(i,setting,slots=signalSlots(i)){
 if(!slots.length)return 0;
 if(setting.phaseModel==='approach'&&Number.isInteger(setting.slot)&&setting.slot>=0&&setting.slot<slots.length)return setting.slot;
 // v2.6.1's 'slot' was an individual lane. Convert its position using the
 // original sorted arm order and that arm's actual number of incoming lanes.
 if(Number.isInteger(setting.slot)&&setting.slot>=0){
  let total=0;
  for(let n=0;n<slots.length;n++){total+=slots[n].lanes;if(setting.slot<total)return n;}
 }
 return Math.max(0,slots.findIndex(slot=>slot.axis===setting.axis));
}
function signalStatus(i){
 const setting=signalSettings(i),slots=signalSlots(i),red=remaining=>({phase:-1,slotIndex:-1,incoming:-1,lane:-1,yellow:false,remaining});
 if(!slots.length)return red(null);
 if(setting.holdUntil>state.time)return red(setting.holdUntil-state.time);
 if(setting.mode==='smart'){
  const slotIndex=Number.isInteger(setting.smartSlot)?setting.smartSlot:-1;
  const slot=slots[slotIndex],remaining=Math.max(0,(setting.smartUntil??state.time)-state.time);
  if(setting.smartPhase==='green'&&slot)return{phase:slot.incoming,slotIndex,incoming:slot.incoming,lane:-1,yellow:false,remaining};
  if(setting.smartPhase==='yellow'&&slot)return{phase:4,slotIndex,incoming:slot.incoming,lane:-1,yellow:true,remaining};
  return red(remaining);
 }
 if(setting.mode==='manual'){
  const slotIndex=signalManualSlot(i,setting,slots),slot=slots[slotIndex];
  return{phase:slot.incoming,slotIndex,incoming:slot.incoming,lane:-1,yellow:false,remaining:null};
 }
 let elapsed=signalProgress(i);
 for(let n=0;n<slots.length;n++){
  const slot=slots[n],green=signalDuration(setting,slot);
  if(elapsed<green)return{phase:slot.incoming,slotIndex:n,incoming:slot.incoming,lane:-1,yellow:false,remaining:green-elapsed};
  elapsed-=green;
  if(elapsed<SIGNAL_YELLOW_MINUTES)return{phase:4,slotIndex:n,incoming:slot.incoming,lane:-1,yellow:true,remaining:SIGNAL_YELLOW_MINUTES-elapsed};
  elapsed-=SIGNAL_YELLOW_MINUTES;
  if(elapsed<SIGNAL_CLEAR_MINUTES)return red(SIGNAL_CLEAR_MINUTES-elapsed);
  elapsed-=SIGNAL_CLEAR_MINUTES;
 }
 return red(0);
}
function signalPhase(i){return signalStatus(i).phase;}
function signalColor(i,incoming,lane=0){const st=signalStatus(i);return st.incoming!==incoming?'red':st.yellow?'yellow':st.phase>=0?'green':'red';}
function signalAllows(i,incoming,lane=0){return signalColor(i,incoming,lane)==='green';}
function editSignal(i,changes){if(mayorGuard())return false;
 if(!state.roads.has(i)||junction(i)<3||signalSettings(i).mode==='smart')return false;
 const current=signalSettings(i),slots=signalSlots(i),oldSlot=signalManualSlot(i,current,slots),next={...current,...changes};
 if(changes.slot===undefined)next.slot=oldSlot;
 next.phaseModel='approach';
 if(!Number.isInteger(next.eastWest)||next.eastWest<SIGNAL_MIN_GREEN||next.eastWest>SIGNAL_MAX_GREEN||
 !Number.isInteger(next.northSouth)||next.northSouth<SIGNAL_MIN_GREEN||next.northSouth>SIGNAL_MAX_GREEN||
 !['auto','manual'].includes(next.mode)||![0,1].includes(next.axis)||
 !Number.isInteger(next.slot)||next.slot<0||next.slot>=slots.length)return false;
 // Recomputing the absolute auto cycle may select another approach immediately.
 // Use the same all-red clearance as a mode/approach change before applying it.
 const durationChanged=next.eastWest!==current.eastWest||next.northSouth!==current.northSouth;
 next.holdUntil=next.mode!==current.mode||next.slot!==oldSlot||next.axis!==current.axis||
  next.mode==='auto'&&durationChanged?
  Math.max(current.holdUntil||0,state.time+SIGNAL_CLEAR_MINUTES):current.holdUntil;
 state.signals.set(i,next);return true;
}
function controlSignal(i,action){if(mayorGuard())return false;
 const settings=signalSettings(i),slots=signalSlots(i);if(!slots.length)return false;
 if(action==='manual'){
  const active=signalStatus(i),slot=active.slotIndex>=0?active.slotIndex:signalManualSlot(i,settings,slots);
  return editSignal(i,{mode:'manual',slot,axis:slots[slot].axis});
 }
 if(action==='switch'&&settings.mode==='manual'){
  const slot=(signalManualSlot(i,settings,slots)+1)%slots.length;
  return editSignal(i,{slot,axis:slots[slot].axis});
 }
 if(action==='auto')return editSignal(i,{mode:'auto'});
 return false;
}
function setSignalDefaults(eastWest,northSouth,applyExisting=false){if(mayorGuard())return false;
 if(!Number.isInteger(eastWest)||eastWest<SIGNAL_MIN_GREEN||eastWest>SIGNAL_MAX_GREEN||
 !Number.isInteger(northSouth)||northSouth<SIGNAL_MIN_GREEN||northSouth>SIGNAL_MAX_GREEN)return false;
 if(!applyExisting)for(const [node]of state.roads)if(junction(node)>=3&&!state.signals.has(node))state.signals.set(node,signalDefaults());
 const previousDefaults={...state.signalDefaults};
 state.signalDefaults={eastWest,northSouth};
 if(applyExisting)for(const [node]of state.roads)if(junction(node)>=3){
  // Read an implicit signal from its old defaults, not the newly installed values.
  const current=state.signals.get(node)||{...previousDefaults,mode:'auto',axis:0,holdUntil:0};
  if(current.mode==='smart')continue;
  const changed=current.eastWest!==eastWest||current.northSouth!==northSouth;
  state.signals.set(node,{...current,eastWest,northSouth,holdUntil:
   changed&&current.mode==='auto'?Math.max(current.holdUntil||0,state.time+SIGNAL_CLEAR_MINUTES):current.holdUntil});
 }
 return true;
}
function restoreRecommendedSignals(){
 state.signalDefaults={eastWest:RECOMMENDED_SIGNAL_GREEN_MINUTES,northSouth:RECOMMENDED_SIGNAL_GREEN_MINUTES};
 let count=0;for(const [node]of state.roads)if(junction(node)>=3){
  if(signalSettings(node).mode!=='smart'){state.signals.set(node,{...signalDefaults(),holdUntil:state.time+SIGNAL_CLEAR_MINUTES});count++;}
 }
 return count;
}

// Shared AI initialization, used for purchases and the starter showcase.
function normalizeAISignalTopology(node,oldSlots=null){
 const st=state.signals.get(node);if(st?.mode!=='smart')return false;
 const incoming=signalSlots(node).map(slot=>slot.incoming);
 const previous=Array.isArray(st.smartIncoming)?st.smartIncoming:oldSlots?.map(slot=>slot.incoming);
 const changed=!previous||previous.length!==incoming.length||incoming.some((d,i)=>d!==previous[i]);
 if(!changed){st.smartIncoming=incoming;return false;}
 const oldLast=st.smartLast||[],oldWait=st.smartWaitSince||[],oldPhase=st.smartPhase,active=previous?.[st.smartSlot];
 st.smartWaitSince=incoming.map(d=>{const i=previous?.indexOf(d)??-1;return i>=0&&Number.isFinite(oldWait[i])?oldWait[i]:null;});
 st.smartLast=incoming.map(d=>{const i=previous?.indexOf(d)??-1;return i>=0&&Number.isFinite(oldLast[i])?oldLast[i]:state.time-12;});
 st.smartIncoming=incoming;st.smartSlot=incoming.indexOf(active);
 delete st.smartBatch;delete st.smartYieldSlot;
 st.smartPhase='clear';st.smartSince=state.time;
 st.smartUntil=Math.max(state.time+SIGNAL_CLEAR_MINUTES,st.holdUntil||0,oldPhase==='clear'?st.smartUntil||0:0);
 return true;
}
function installAISignal(i){
 if(!state.roads.has(i)||junction(i)<3)return false;
 state.signals.set(i,{
  ...signalSettings(i),mode:'smart',phaseModel:'approach',holdUntil:0,
  smartPhase:'clear',smartSlot:-1,smartUntil:state.time+SIGNAL_CLEAR_MINUTES,
  smartSince:state.time,smartLast:signalSlots(i).map(()=>state.time-12),
  smartWaitSince:signalSlots(i).map(()=>null),
  smartIncoming:signalSlots(i).map(slot=>slot.incoming)
 });
 state.signalVisualRevision=(state.signalVisualRevision||0)+1;
 nextAISignalPoll=-Infinity;
 return true;
}
function buyAISignal(i,payment='cash'){if(mayorGuard())return false;
 if(!state.roads.has(i)||junction(i)<3){toast('ตำแหน่งนี้ไม่มีไฟแดงที่อัปเกรดได้ค่ะ');return false;}
 if(signalSettings(i).mode==='smart'){toast('ทางแยกนี้ติดตั้ง AI แล้วค่ะ');return false;}
 if(payment!=='credit'&&payment!=='cash')return false;
 if(payment==='credit'&&ensureCityLevel().aiCredits<1){toast('ยังไม่มีโควต้า AI ค่ะ');return false;}
 if(payment==='cash'&&state.money<AI_SIGNAL_PRICE){toast('เงินเมืองไม่พอ ต้องมี 1,000,000 บาทเพื่อซื้อ AI ค่ะ');return false;}
 // Each installation consumes exactly one credit or one cash purchase.
 if(payment==='credit')ensureCityLevel().aiCredits--;
 else{state.money-=AI_SIGNAL_PRICE;missionMoney('aiSignalInvestment',AI_SIGNAL_PRICE);}
 installAISignal(i);
 updateUI();renderInspector(true);
 toast(payment==='credit'?'ติดตั้ง AI สำเร็จ · ใช้โควต้า 1 จุด':'ติดตั้ง AI ที่ทางแยกนี้แล้ว −฿1,000,000');
 return true;
}
// Return the installed unit, not its cash price. No duplication on repeat clicks.
function returnAISignalCredit(i){
 if(state.signals.get(i)?.mode!=='smart')return false;
 state.signals.delete(i);
 state.signalVisualRevision=(state.signalVisualRevision||0)+1;
 ensureCityLevel().aiCredits++;
 nextAISignalPoll=-Infinity;
 return true;
}
function detachAISignal(i){if(mayorGuard())return false;
 if(!state.roads.has(i)||junction(i)<3||state.signals.get(i)?.mode!=='smart')return false;
 const old=state.signals.get(i),defaults=signalDefaults();
 if(!returnAISignalCredit(i))return false;
 // Clear the intersection before the normal controller starts serving traffic.
 state.signals.set(i,{...defaults,eastWest:old.eastWest??defaults.eastWest,northSouth:old.northSouth??defaults.northSouth,phaseModel:'approach',holdUntil:Math.max(old.holdUntil||0,state.time+SIGNAL_YELLOW_MINUTES+SIGNAL_CLEAR_MINUTES)});
 updateUI();renderInspector(true);
 aiPinLast=-Infinity;updateAISignalPins();
 toast('ถอด AI แล้ว · คืนโควต้า 1 จุด นำไปติดตั้งแยกอื่นได้ฟรี');
 return true;
}
function openAISignalDetach(i){
 if(state.signals.get(i)?.mode!=='smart'||junction(i)<3)return false;
 confirmAction('ถอด AI จากทางแยกนี้?','คืนโควต้า AI 1 จุด เพื่อติดตั้งที่แยกอื่นฟรี · แยกเดิมกลับไปใช้ไฟอัตโนมัติ · ไม่คืนเงินสด',()=>detachAISignal(i));
 return true;
}
function aiSignalQueuePressure(){
 // Time-sliced city scan, not a per-car/per-frame route search.
 const demands=new Map();
 for(const [node,setting]of state.signals)if(setting.mode==='smart'&&state.roads.has(node)&&junction(node)>=3)
  demands.set(node,signalSlots(node).map(()=>({cars:0,queued:0,blocked:0,approaching:0,exitDenied:false,heads:[]})));
 if(!demands.size)return demands;
 for(const v of state.vehicles.values()){
  if(!['driving','stuck','departing'].includes(v.phase)||isAirTraffic(v)||!Array.isArray(v.path)||!v.path.length)continue;
  const start=Math.max(1,Math.floor(v.pos||0)),end=Math.min(v.path.length-1,start+9);
  for(let k=start;k<=end;k++){
   const node=v.path[k],entry=demands.get(node);
   if(!entry)continue;
   const incoming=motionDirection(v.path,k-1),idx=signalSlots(node).findIndex(slot=>slot.incoming===incoming);
   if(idx<0)continue;
   const q=entry[idx],distance=k-start,waiting=Number(v.wait)||0;
   if(k>v.pos&&v.phase==='driving'){
    q.approaching++;
    const lane=v.lane??0,head=q.heads[lane],ahead=k-v.pos-(v.progress||0);
    if(!head||ahead<head.ahead)q.heads[lane]={v,pos:k,ahead};
    const denial=v.lastJunctionDenial;
    if(waiting>0&&denial?.node===node&&denial.code==='junction_exit_blocked'&&
       state.time-denial.gameTime<=2*AI_POLL_MINUTES)q.exitDenied=true;
   }
   q.cars+=distance<=2?2:1;
   if(waiting>1||v.phase==='stuck')q.queued+=Math.min(8,1+waiting/4);
   const next=v.path[k+1],out=state.roads.get(next);
   if(out&&(out.load>3||out.wait>6))q.blocked++;
   break; // Only the nearest AI junction on this trip.
  }
 }
 return demands;
}
function aiSignalQueueScore(q){
 // Queue volume is primary until the separate maximum-red-wait override.
 // Retain the downstream blockage penalty.
 return q?.cars>0?Math.max(0,q.cars*4+q.queued-q.blocked*4):-Infinity;
}
function aiSignalQueueWinner(queues,last,lastServed,skip=-1,openExitOnly=false){
 let winner=-1,top=-Infinity,oldest=Infinity,nearest=Infinity;
 for(let j=0;j<queues.length;j++){
  if(j===skip||!queues[j].approaching)continue;
  if(openExitOnly&&!queues[j].heads.some(h=>h&&junctionExitAvailable(h.v,h.pos)))continue;
  const score=aiSignalQueueScore(queues[j]),served=Number.isFinite(lastServed[j])?lastServed[j]:-Infinity;
  const turn=(j-last+queues.length)%queues.length||queues.length;
  // Last-service time only breaks equal-pressure ties in normal scheduling.
  if(score>top||score===top&&(served<oldest||served===oldest&&turn<nearest)){
   winner=j;top=score;oldest=served;nearest=turn;
  }
 }
 return winner;
}
function aiUpdateWaitSince(st,queues,now){
 if(!Array.isArray(st.smartWaitSince)||st.smartWaitSince.length!==queues.length)st.smartWaitSince=queues.map(()=>null);
 for(let j=0;j<queues.length;j++){
  const green=st.smartPhase==='green'&&st.smartSlot===j;
  if(green||!queues[j].approaching)st.smartWaitSince[j]=null;
  else if(!Number.isFinite(st.smartWaitSince[j])||st.smartWaitSince[j]>now)st.smartWaitSince[j]=now;
 }
}
function aiOverdueApproach(st,queues,now,skip=-1){
 let winner=-1,oldest=Infinity;
 for(let j=0;j<queues.length;j++){
  const since=st.smartWaitSince?.[j];
  if(j===skip||!queues[j].approaching||!Number.isFinite(since)||now-since<AI_MAX_WAIT_MINUTES)continue;
  if(since<oldest){winner=j;oldest=since;}
 }
 return winner;
}
function startAIBatch(st,queue,now){
 st.smartBatch={initial:queue.approaching,passed:0,lastPass:now};
}
function aiShouldChangeGreen(st,queues,index,now){
 const current=queues[index],batch=st.smartBatch;
 const idle=now-batch.lastPass;
 // A verified blocked exit can yield to an approach with an open exit,
 // even when the blocked side still has the largest queue.
 if(current.exitDenied&&idle>=AI_MIN_GREEN&&aiSignalQueueWinner(queues,index,st.smartLast,index,true)>=0){
  st.smartYieldSlot=index;return true;
 }
 const rival=aiSignalQueueWinner(queues,index,st.smartLast,index);
 if(rival<0)return false;
 if(!current.approaching)return true;
 const score=aiSignalQueueScore(current),other=aiSignalQueueScore(queues[rival]);
 if(other<=score*1.2)return false;
 // Finish a productive batch. Allow reassignment if no car gets through
 // for a sustained interval, or a much larger queue forms during a stall.
 const served=batch.passed>=batch.initial||
  batch.passed>=Math.ceil(batch.initial/2)&&idle>=SIGNAL_YELLOW_MINUTES+SIGNAL_CLEAR_MINUTES;
 return served||idle>=2*AI_MIN_GREEN||
  idle>=AI_MIN_GREEN&&other>2.5*score;
}
function smartSignalStep(){
 if(state.time<nextAISignalPoll)return;
 nextAISignalPoll=state.time+AI_POLL_MINUTES;
 const demand=aiSignalQueuePressure(),now=state.time;
 for(const [node,queues]of demand){
  const st=state.signals.get(node),slots=signalSlots(node);
  if(!slots.length)continue;
  normalizeAISignalTopology(node);
  if(!Array.isArray(st.smartLast)||st.smartLast.length!==slots.length)st.smartLast=slots.map(()=>now-12);
  aiUpdateWaitSince(st,queues,now);
  const index=Math.max(0,Math.min(slots.length-1,st.smartSlot??-1));
  if(st.smartPhase==='green'){
   if(!st.smartBatch||!st.smartBatch.initial&&queues[index].approaching)startAIBatch(st,queues[index],now);
   const elapsed=Math.max(0,now-(st.smartSince??now));
   if(elapsed<AI_MIN_GREEN)continue;
   if(aiOverdueApproach(st,queues,now,index)<0&&!aiShouldChangeGreen(st,queues,index,now)){
    st.smartUntil=now+AI_POLL_MINUTES;continue;
   }
   st.smartPhase='yellow';st.smartUntil=now+SIGNAL_YELLOW_MINUTES;continue;
  }
  if(st.smartPhase==='yellow'){
   if(now<st.smartUntil)continue;
   st.smartPhase='clear';st.smartUntil=now+SIGNAL_CLEAR_MINUTES;continue;
  }
  if(now<st.smartUntil)continue;
  const last=st.smartSlot??-1;
  let winner=aiOverdueApproach(st,queues,now);
  if(winner<0&&st.smartYieldSlot!=null)winner=aiSignalQueueWinner(queues,last,st.smartLast,st.smartYieldSlot,true);
  delete st.smartYieldSlot;
  if(winner<0)winner=aiSignalQueueWinner(queues,last,st.smartLast);
  if(winner<0)winner=(last+1)%slots.length;
  st.smartPhase='green';st.smartSlot=winner;st.smartSince=now;
  startAIBatch(st,queues[winner],now);
  st.smartUntil=now+AI_MIN_GREEN;st.smartLast[winner]=now;st.smartWaitSince[winner]=null;
 }
}
function openAISignalUpgrade(i){
 if(!state.roads.has(i)||junction(i)<3)return false;
 if(signalSettings(i).mode==='smart'){selected={kind:'road',id:i};renderInspector(true);return true;}
 const afford=state.money>=AI_SIGNAL_PRICE,free=ensureCityLevel().aiCredits>0;
 modal('<div class="ai-checkout-v2"><header><div class="ai-checkout-icon">✦</div><small>SMCITY · AI TRAFFIC CONTROL</small><h2>อัปเกรดทางแยก AI</h2><p>ระบบควบคุมสัญญาณจราจรอัจฉริยะ</p></header>'+
 '<div class="ai-checkout-info"><span>แยกที่เลือก</span><strong>ติดตั้งระบบ AI 1 แยก</strong></div>'+
 '<div class="ai-checkout-info"><span>ราคาติดตั้ง</span><strong>'+money(AI_SIGNAL_PRICE)+'</strong></div>'+
 '<div class="ai-checkout-balance">งบประมาณหลังซื้อ <strong>'+money(state.money-AI_SIGNAL_PRICE)+'</strong></div>'+ 
 '<div class="ai-checkout-balance">โควต้า AI คงเหลือ <strong>'+fmt(ensureCityLevel().aiCredits)+' จุด</strong></div>'+
 '<div class="ai-checkout-actions"><button type="button" id="cancelDialog">ยกเลิก</button>'+ 
 (free?'<button type="button" id="confirmAiCredit" class="primary">ใช้โควต้า AI ฟรี 1 จุด</button>':'')+
 '<button type="button" id="confirmDialog" class="primary" '+(afford?'':'disabled')+'>ยืนยันการติดตั้ง</button></div>'+
 (!afford?'<p class="ai-checkout-warning">งบประมาณไม่เพียงพอค่ะ</p>':'')+'</div>');
 $('dialog').classList.add('ai-upgrade-center');
 $('cancelDialog').onclick=closeModal;
 if(free)$('confirmAiCredit').onclick=()=>{
  if(buyAISignal(i,'credit'))closeModal();
 };
 $('confirmDialog').onclick=()=>{
  // Recheck balance and ownership at confirmation; only this action charges money.
  if(!state.roads.has(i)||junction(i)<3||signalSettings(i).mode==='smart'){
   toast('ทางแยกนี้เปลี่ยนแปลงไปแล้วค่ะ');closeModal();return;
  }
  if(buyAISignal(i))closeModal();
 };
 return true;
}

// A junction tile stores the road used to build it, not the lane count of
// every movement through it. Use the connected outgoing arm for each direction.
function movementRoad(i,d){
 const r=state.roads.get(i);if(d==null||!r)return ROADS[r?.type||'small'];
 const layout=junctionDetails(i);
 const bend=layout.arms.length===2&&layout.arms[0].dir%2!==layout.arms[1].dir%2;
 if(layout.arms.length<3&&!bend)return ROADS[r.type];
 const arm=layout.arms.find(a=>a.dir===d)||layout.arms.find(a=>a.dir===(d+2)%4);
 return arm?Object.values(ROADS).reduce((best,t)=>Math.abs(t.visualWidth-arm.width)<Math.abs(best.visualWidth-arm.width)?t:best,ROADS.small):ROADS[r.type];
}
function laneCapacity(i,d){return Math.max(1,Math.floor(movementRoad(i,d).lanes/2));}
function roadVisualWidth(type){return ROADS[type]?.visualWidth||ROADS.small.visualWidth;}
function laneOffset(i,d,lane){const r=state.roads.get(i),type=movementRoad(i,d),cap=Math.max(1,Math.floor(type.lanes/2)),safeLane=Math.min(cap-1,Math.max(0,Number.isFinite(lane)?lane:0)),width=type.visualWidth,laneWidth=width/(cap*2),across=(safeLane+.5-cap/2)*laneWidth,side=width*.25,dirVector=DIR[d]||DIR[0],length=Math.hypot(dirVector[0],dirVector[1])||1;return{x:(dirVector[1]/length)*(side+across),y:(-dirVector[0]/length)*(side+across)};}
function angleDelta(a,b){return Math.atan2(Math.sin(b-a),Math.cos(b-a));}
function bezierPoint(p0,p1,p2,p3,t){const u=1-t,uu=u*u,tt=t*t;return{x:uu*u*p0.x+3*uu*t*p1.x+3*u*tt*p2.x+tt*t*p3.x,y:uu*u*p0.y+3*uu*t*p1.y+3*u*tt*p2.y+tt*t*p3.y};}
function bezierTangent(p0,p1,p2,p3,t){const u=1-t;return{x:3*u*u*(p1.x-p0.x)+6*u*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x),y:3*u*u*(p1.y-p0.y)+6*u*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y)};}

function stopProgress(v,pos){const node=v.path[pos],prev=v.path[Math.max(0,pos-1)];if(node==null||prev==null)return 0;const gap=Math.max(.05,1-TRAFFIC_RULES.stopLineOffset-TRAFFIC_RULES.vehicleHalfLength);return Math.min(.24,Math.max(.04,gap));}
function nextTurn(v,pos){for(let n=pos;n<Math.min(pos+4,v.path.length-2);n++){const d1=dir(v.path[n],v.path[n+1]),d2=dir(v.path[n+1],v.path[n+2]);if(d1!==d2)return(d2-d1+4)%4;}return 0;}
function occupancy(i){let n=0;for(let d=0;d<4;d++)for(let l=0;l<4;l++)if(state.occ.has(`${i}:${d}:${l}`))n++;return n;}
function drawBuilding(b,ghost=false){const plot=b;drawParking2D(plot);if(CATALOG[plot.key]?.kind==='civic')return;b=lotModel(plot);const t=CATALOG[b.key],k=KINDS[t.kind],s=b.visualSize||t.size,x=b.x,y=b.y,p=screen(x,y);if(p[0]<-180||p[0]>view.w+100||p[1]<-80||p[1]>view.h+180)return;ctx.save();if(ghost)ctx.globalAlpha=.62;
box(x+.06,y+.06,s-.12,s-.12,2,'#d9d7ba','#a3b38d','#bbc39e');
if(t.kind==='park'){box(x+.25,y+.25,s-.5,s-.5,3,'#8abb75','#739b66','#86aa72');poly([screen(x+.3,y+s*.45,4),screen(x+s-.3,y+s*.45,4),screen(x+s-.3,y+s*.63,4),screen(x+.3,y+s*.63,4)],'#e3d9b5');tree(x+s*.28,y+s*.3,1.1);tree(x+s*.73,y+s*.28,1.3);tree(x+s*.7,y+s*.8,.9);const f=screen(x+s*.45,y+s*.75,5);ctx.fillStyle='#d9d6b7';ctx.beginPath();ctx.ellipse(...f,9*cam.z,6*cam.z,0,0,7);ctx.fill();ctx.fillStyle='#83bfba';ctx.beginPath();ctx.ellipse(...f,6*cam.z,4*cam.z,0,0,7);ctx.fill();}
else{const tall=t.kind==='office'?s*8:t.kind==='mall'?s*4:t.kind==='home'?s*4+3:s*3.5,height=tall;const bx=x+.26,by=y+.3,bw=s-.55,bh=s-.8;const sh=[screen(bx+bw,by),screen(bx+bw+height/T*.65,by+.6),screen(bx+bw+height/T*.65,by+bh+.6),screen(bx,by+bh+.1)];poly(sh,'#294b3924');box(bx,by,bw,bh,height,k.color,'#76988d',t.kind==='home'?'#efdcb2':'#d9e1cf');
if(t.kind==='home'||t.kind==='restaurant'||t.kind==='pub'){const a=screen(bx-.1,by-.12,height),bb=screen(bx+bw+.1,by-.12,height),c=screen(bx+bw+.1,by+bh+.1,height),d=screen(bx-.1,by+bh+.1,height),m1=screen(bx-.1,by+bh*.46,height+8),m2=screen(bx+bw+.1,by+bh*.46,height+8);poly([a,bb,m2,m1],k.roof);poly([m1,m2,c,d],t.kind==='home'?'#e4a46c':k.roof);ctx.strokeStyle='#7f70514d';ctx.lineWidth=.65;for(let n=1;n<bw*3;n++){const xx=bx+n/3;ctx.beginPath();ctx.moveTo(...screen(xx,by+bh*.46,height+8));ctx.lineTo(...screen(xx,by+bh+.1,height));ctx.stroke();}}
else{box(bx+.15,by+.15,bw-.3,bh-.3,height+2,k.roof,'#64837e','#7a9890');if(t.kind==='office'||t.kind==='mall'){box(bx+bw*.4,by+.2,bw*.35,bh*.38,height+4,'#b7d1c4');}if(t.kind==='factory'){box(bx+bw*.7,by+.2,.35,.35,height+12,'#b9b99e','#77857a','#8b9a8a');}}
if(cam.z>.42){const floors=t.kind==='office'?Math.floor(s*1.3):1;for(let f=0;f<floors;f++)for(let w=0;w<Math.max(1,Math.floor(bw*1.4));w++){const px=bx+.2+w*.62,py=by+bh+.015;poly([screen(px,py,5+f*7),screen(px+.29,py,5+f*7),screen(px+.29,py,9+f*7),screen(px,py,9+f*7)],'#69979c');}if(['shop','restaurant'].includes(t.kind)){const py=by+bh+.08;for(let n=0;n<bw*4;n++){poly([screen(bx+n/4,py,8),screen(bx+(n+1)/4,py,8),screen(bx+(n+1)/4,py+.3,6),screen(bx+n/4,py+.3,6)],n%2?'#f6e7bc':k.roof);}}}
tree(x+s-.3,y+s-.3,.55);}

if(selected?.kind==='building'&&selected.id===b.id||ghost){ctx.strokeStyle=ghost?'#f6dc83':'#fff6b7';ctx.lineWidth=2;const bounds=buildingBounds(plot);poly([screen(plot.x,plot.y),screen(plot.x+bounds.w,plot.y),screen(plot.x+bounds.w,plot.y+bounds.h),screen(plot.x,plot.y+bounds.h)],null,ctx.strokeStyle);}
if(cam.z>1.1&&!ghost&&typeof document.createElement!=='function'){const p=screen(x+s*.5,y+s+.45);ctx.font=`500 ${Math.min(12,10*cam.z)}px 'Noto Sans Thai',Tahoma`;ctx.textAlign='center';ctx.fillStyle='#284a3e';ctx.fillText(t.name,p[0],p[1]);ctx.textAlign='start';}ctx.restore();}
function drawTechCarShape(x,y,angle,color,z,tech){
 if(tech==='smart'){
  ctx.save();ctx.shadowBlur=16*z;ctx.shadowColor='#40ddff';ctx.strokeStyle='#65e4ff';ctx.lineWidth=1.8*z;
  ctx.beginPath();ctx.ellipse(x,y,8*z,5*z,0,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 if(tech==='speed'){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.fillStyle='#f95029';ctx.beginPath();ctx.moveTo(6*z,0);ctx.lineTo(2*z,-1.45*z);ctx.lineTo(-4*z,-1.45*z);ctx.lineTo(-5*z,1.45*z);ctx.lineTo(2*z,1.45*z);ctx.closePath();ctx.fill();
  ctx.fillStyle='#263139';for(const xx of [-3.6,3.2])for(const yy of [-2.5,2.5])ctx.fillRect((xx-1.1)*z,(yy-.9)*z,2.2*z,1.8*z);
  ctx.fillStyle='#fe9a30';ctx.fillRect(4.4*z,-3.5*z,1.0*z,7*z);ctx.fillRect(-5.3*z,-3.5*z,1*z,7*z);
  ctx.fillStyle='#1f313d';ctx.fillRect(-.8*z,-.8*z,2.6*z,1.6*z);ctx.restore();return;
 }
 drawCarShape(x,y,angle,color,z);
}
function drawCarShape(x,y,angle,color,z){ctx.save();if(color==='#ffd127')z*=1.08;ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle='#173a3d40';ctx.fillRect(-5*z+2*z,-2.5*z+2*z,10*z,5*z);ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(-5*z,-2.4*z,10*z,4.8*z,1.4*z);ctx.fill();ctx.fillStyle='#466572';ctx.fillRect(0,-1.9*z,2.3*z,3.8*z);ctx.fillStyle='#dae7df';ctx.fillRect(-2.8*z,-1.9*z,2.2*z,3.8*z);ctx.fillStyle='#fff2b3';ctx.fillRect(3.5*z,-2.1*z,1*z,1*z);ctx.fillRect(3.5*z,1.1*z,1*z,1*z);ctx.restore();}
function drawDeliveryTruckShape(x,y,angle,color,z,axles){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 ctx.fillStyle='#172b34';ctx.fillRect(-5*z,-2.55*z,10*z,5.1*z);
 ctx.fillStyle=color;ctx.fillRect(-4.5*z,-2.2*z,6.6*z,4.4*z);
 ctx.fillStyle='#dce7eb';ctx.fillRect(-4.2*z,-1.9*z,5.9*z,3.8*z);
 ctx.fillStyle='#3b7e88';ctx.fillRect(-3.8*z,-1.8*z,5.0*z,.55*z);
 ctx.fillStyle=color;ctx.fillRect(2.05*z,-2.35*z,2.55*z,4.7*z);
 ctx.fillStyle='#294b5d';ctx.fillRect(3.20*z,-1.8*z,.75*z,3.6*z);
 ctx.fillStyle='#e6f4f0';ctx.fillRect(4.1*z,-1.75*z,.34*z,.90*z);ctx.fillRect(4.1*z,.85*z,.34*z,.90*z);
 ctx.fillStyle='#ea5760';for(const side of [-1,1])ctx.fillRect(-4.6*z,side*1.55*z,.4*z,.6*z);
 ctx.fillStyle='#17202a';const xs=axles===8?[-3.4,-2.2,.9,3.1]:[-3.4,-2.2,3.1];
 for(const xx of xs)for(const side of [-1,1])ctx.fillRect((xx-.58)*z,side*2.22*z,.9*z,.63*z);
 ctx.restore();
}

function drawIntercityRoadTrain(x,y,angle,color,z){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(.24,1);ctx.translate(5.25*z,0);
 const outline='#1a313e',cargo='#f3f6f3',glass='#36576c';
 // Road train has a separate tractor plus two visible cargo bodies.
 for(const [cx,w] of [[-15.0,12.8],[-0.5,12.8]]){
  ctx.fillStyle=outline;ctx.fillRect((cx-w/2)*z,-2.4*z,w*z,4.8*z);
  ctx.fillStyle=cargo;ctx.fillRect((cx-w/2+.35)*z,-2.15*z,(w-.7)*z,4.3*z);
  ctx.fillStyle=color;ctx.fillRect((cx-w/2+.7)*z,-1.94*z,(w-1.4)*z,.55*z);
 }
 ctx.fillStyle=outline;ctx.fillRect(5.6*z,-2.5*z,5.3*z,5*z);
 ctx.fillStyle=color;ctx.fillRect(6*z,-2.20*z,4.4*z,4.4*z);
 ctx.fillStyle=glass;ctx.fillRect(8.4*z,-1.8*z,1.25*z,3.6*z);
 ctx.fillStyle='#efdcad';ctx.fillRect(10.4*z,-1.8*z,.45*z,.9*z);ctx.fillRect(10.4*z,.9*z,.45*z,.9*z);
 ctx.fillStyle='#19242c';
 for(const xx of [-20,-16,-10,-5,-1,4,8])for(const sy of [-1,1])
  ctx.fillRect((xx-.6)*z,sy*2.15*z,1.2*z,.9*z);
 ctx.restore();
}

function drawTouristTaxiShape(x,y,angle,z){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 // Sedan taxi silhouette, consistent with high and low 3D model.
 ctx.fillStyle='#ffd127';ctx.beginPath();ctx.roundRect(-5.3*z,-2.25*z,10.6*z,4.5*z,1.2*z);ctx.fill();
 ctx.fillStyle='#2b4b61';ctx.fillRect(-1.6*z,-1.85*z,3.25*z,3.7*z);
 ctx.fillStyle='#ffd127';ctx.fillRect(-.20*z,-1.86*z,.40*z,3.72*z);
 ctx.fillStyle='#20303c';ctx.fillRect(1.0*z,-1.58*z,.65*z,3.15*z);
 ctx.fillStyle='#16232b';for(const side of [-1,1])for(const xx of [-3.1,3.0])
  ctx.fillRect((xx-.7)*z,(side*2.2-.45)*z,1.4*z,.9*z);
 for(const side of [-1,1])for(let i=0;i<6;i++){
  ctx.fillStyle='#142633';ctx.fillRect((-2.35+i*.65)*z,(side*1.99-(i%2)*.30)*z,.38*z,.28*z);
 }
 ctx.fillStyle='#fffdf0';ctx.fillRect(-.65*z,-1.40*z,1.3*z,2.8*z);
 ctx.fillStyle='#18313f';ctx.font=`${Math.max(3,3*z)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('TAXI',0,0);
 ctx.fillStyle='#fff3c7';ctx.fillRect(5.1*z,-1.64*z,.38*z,1.0*z);ctx.fillRect(5.1*z,.64*z,.38*z,1.0*z);
 ctx.fillStyle='#f54b4f';ctx.fillRect(-5.4*z,-1.64*z,.40*z,1.0*z);ctx.fillRect(-5.4*z,.64*z,.40*z,1.0*z);
 ctx.restore();
}
function drawVehicles(){for(const v of state.vehicles.values()){
 if(v.phase==='gate_waiting'||v.phase==='departing'&&!v.lotPath)continue;
 const pos=visualVehiclePosition(v);if(!pos)continue;
 const p=screen(pos.x,pos.y,(pos.altitude||0)*6.5);
 if(p[0]<-20||p[0]>view.w+20||p[1]<-20||p[1]>view.h+20)continue;
 if(v.phase==='warp_charge')for(const point of [v.airFrom,v.airTo]){
  if(!point)continue;const q=screen(point.x,point.y);
  ctx.save();ctx.fillStyle='#49d6ff33';ctx.strokeStyle='#a9efff';ctx.lineWidth=2*cam.z;
  ctx.fillRect(q[0]-7*cam.z,q[1]-95*cam.z,14*cam.z,95*cam.z);ctx.beginPath();ctx.arc(q[0],q[1],7*cam.z,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 if(v.kind==='delivery')drawDeliveryTruckShape(p[0],p[1],pos.angle,v.color,cam.z*CAR_VISUAL_SCALE_2D,v.delivery?.axles||6);
 else if(v.kind==='intercity')drawIntercityRoadTrain(p[0],p[1],pos.angle,v.color,cam.z*CAR_VISUAL_SCALE_2D);
 else if(state.citizens.get(v.citizenId)?.tourist)drawTouristTaxiShape(p[0],p[1],pos.angle,cam.z*CAR_VISUAL_SCALE_2D);
 else drawTechCarShape(p[0],p[1],pos.angle,v.color,cam.z*CAR_VISUAL_SCALE_2D,v.vehicleTech);
}}
// Lane geometry is immutable during a trip. It is rebuilt only after a route or
// road edit, rather than being recalculated from the car's new lane each frame.
const motionPlans=new WeakMap();
// Preserve an edited road vehicle in world space without serializing geometry.
// The original path indices keep any in-flight junction passes valid.
const roadEditAnchors=new WeakMap();
const pathDirections=new WeakMap();
function motionDirection(path,k){
 const first=Math.max(0,Math.min(k,path.length-2)),last=Math.max(1,Math.min(k+1,path.length-1)),a=path[first],b=path[last];
 let memo=pathDirections.get(path);if(!memo){memo=[];pathDirections.set(path,memo);}
 const saved=memo[first];if(saved&&saved.a===a&&saved.b===b)return saved.direction;
 const direction=dir(a,b);memo[first]={a,b,direction};return direction;
}
// Index existing plans by the exact junction/turn used by the original scoring.
// Candidate lane changes stay detached until committed; live occupancy checks are unchanged.
let turnLaneIndex=null,turnLaneIndexState=null,turnLaneIndexVersion=-1,turnLaneMembership=new WeakMap();
function invalidateTurnLaneIndex(){turnLaneIndex=null;}
function forgetTurnLaneVehicle(v){
 const entries=turnLaneMembership.get(v);if(!entries)return;
 for(const [key,peers]of entries){peers.delete(v);if(!peers.size&&turnLaneIndex?.get(key)===peers)turnLaneIndex.delete(key);}
 turnLaneMembership.delete(v);
}
function indexTurnLaneVehicle(v,plan){
 forgetTurnLaneVehicle(v);if(!turnLaneIndex||state.vehicles.get(v.id)!==v||!v.path?.length)return;
 const entries=[],seen=new Set();
 for(const t of plan.turns){const key=v.path[t.pos]+':'+t.incoming+':'+t.turn;if(seen.has(key))continue;seen.add(key);let peers=turnLaneIndex.get(key);if(!peers)turnLaneIndex.set(key,peers=new Set());peers.add(v);entries.push([key,peers]);}
 if(entries.length)turnLaneMembership.set(v,entries);
}
function turnLanePeers(node,incoming,turn){
 if(!turnLaneIndex||turnLaneIndexState!==state||turnLaneIndexVersion!==state.version){
  turnLaneIndex=new Map();turnLaneIndexState=state;turnLaneIndexVersion=state.version;turnLaneMembership=new WeakMap();
  for(const other of state.vehicles.values()){const plan=motionPlans.get(other);if(plan)indexTurnLaneVehicle(other,plan);}
 }
 return turnLaneIndex.get(node+':'+incoming+':'+turn)||[];
}
function rememberMotionPlan(v,plan){motionPlans.set(v,plan);if(turnLaneIndex)indexTurnLaneVehicle(v,plan);return plan;}
function turnLanePair(v,c,rank){
 const a=laneCapacity(v.path[c.pos-1],c.incoming),b=laneCapacity(v.path[c.pos+1],c.outgoing);
 if(c.laneLocked){const max=Math.min(a,b,laneCapacity(v.path[c.pos],c.incoming),laneCapacity(v.path[c.pos],c.outgoing))-1,lane=Math.max(0,Math.min(max,rank||0));return{incoming:lane,outgoing:lane};}if(c.turn===2)return{incoming:0,outgoing:0};
 const count=Math.min(2,a,b),r=Math.max(0,Math.min(count-1,rank));
 return c.turn===1?{incoming:r,outgoing:r}:{incoming:a-count+r,outgoing:b-count+r};
}
function chooseTurnLane(v,c){
 if(c.laneLocked||c.turn===2)return 0;
 const count=Math.min(2,laneCapacity(v.path[c.pos-1],c.incoming),laneCapacity(v.path[c.pos+1],c.outgoing));
 if(count===1)return 0;
 const pairs=Array.from({length:count},(_,r)=>turnLanePair(v,c,r));
 const scores=Array(count).fill(0),node=v.path[c.pos];
 for(const other of turnLanePeers(node,c.incoming,c.turn)){
  if(state.vehicles.get(other.id)!==other||other.id===v.id||!other.path?.length||((other.vehicleTech==='fly')!==(v.vehicleTech==='fly')))continue;
  const p=motionPlans.get(other);if(!p)continue;
  let lo=0,hi=p.turns.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(p.turns[mid].pos<other.pos)lo=mid+1;else hi=mid;}
  let turn=null;
  for(let j=lo;j<p.turns.length&&p.turns[j].pos<=other.pos+24;j++){const t=p.turns[j];if(other.path[t.pos]===node&&t.incoming===c.incoming&&t.turn===c.turn){turn=t;break;}}
  if(!turn)continue;
  for(let r=0;r<count;r++)if(p.lanes[Math.max(0,turn.pos-1)]===pairs[r].incoming)scores[r]+=1+(other.speed<.1?.5:0);
 }
 for(let r=0;r<count;r++){const pair=pairs[r];for(let k=c.pos+1;k<=Math.min(v.path.length-1,c.pos+4);k++){const key=(v.vehicleTech==='fly'?'air:':'')+occKey(v.path[k],c.outgoing,Math.min(pair.outgoing,laneCapacity(v.path[k],c.outgoing)-1));if(state.occ.has(key)||state.reservations.has(key))scores[r]+=2;}}
 const seed=Math.abs(v.laneSeed??v.id??0)%count;let best=seed;for(let r=0;r<count;r++)if(scores[r]<scores[best])best=r;return best;
}
function motionPlan(v){
 if(v.trafficModel==null)v.trafficModel=2;
 const cached=motionPlans.get(v);
 if(cached&&cached.path===v.path&&cached.version===state.version)return cached;
 const path=v.path,n=path.length,lanes=new Uint8Array(n),route=new Float64Array(n),corners=[];
 const savedAnchor=roadEditAnchors.get(v),roadAnchor=savedAnchor?.path===path?savedAnchor:null;
 for(let i=1;i<n;i++)route[i]=route[i-1]+distance(path[i-1],path[i]);
 for(let i=1;i<n-1;i++){const incoming=motionDirection(path,i-1),outgoing=motionDirection(path,i),turn=(outgoing-incoming+4)%4;if(turn){const terminal=turn===2&&(isTurnaround(path[i])||roadAnchor?.terminalPos===i),bend=turn!==2&&junctionDetails(path[i]).bend===true,locked=terminal||bend;corners.push({pos:i,incoming,outgoing,turn,u:route[i],laneLocked:locked,terminalMulti:terminal&&Math.min(laneCapacity(path[i-1],incoming),laneCapacity(path[i],outgoing),laneCapacity(path[i+1],outgoing))>1,bendLocked:bend});}}
 const legacy=v.trafficModel===1;
 if(!legacy){if(!v.turnLanes)v.turnLanes={};for(const c of corners){const key=c.pos+':'+path[c.pos]+':'+c.turn;if(c.laneLocked){c.lanePair=turnLanePair(v,c,0);continue;}const earlyLeft=state.buildings.has(v.fromId)&&c.turn===3&&c.u<9;if(earlyLeft)v.turnLanes[key]=Math.min(2,laneCapacity(path[c.pos-1],c.incoming),laneCapacity(path[c.pos+1],c.outgoing))-1;else if(v.turnLanes[key]==null)v.turnLanes[key]=chooseTurnLane(v,c);c.lanePair=turnLanePair(v,c,v.turnLanes[key]);}}
 let previousLane=Math.max(0,Math.floor(v.motionSeedLane??v.laneSeed??v.lane??v.id??0));
 if(corners[0]?.laneLocked){if(state.buildings.has(v.fromId))previousLane=laneCapacity(path[0],motionDirection(path,0))-1;if(v.emergencyInitialLane!=null)previousLane=Math.max(0,v.emergencyInitialLane);}
 let lastCorner=null,nextIndex=0,previousCap=laneCapacity(path[0],motionDirection(path,0));
 for(let i=0;i<n;i++){
  while(nextIndex<corners.length&&corners[nextIndex].pos<=i)lastCorner=corners[nextIndex++];
  const next=corners[nextIndex],cap=laneCapacity(path[i],motionDirection(path,i));
  const atLocked=lastCorner?.laneLocked&&lastCorner.pos===i;
  if(atLocked){const key=lastCorner.pos+':'+path[lastCorner.pos]+':'+lastCorner.turn,rank=roadAnchor?.terminalPos===i?v.turnLanes?.[key]??previousLane:previousLane;lastCorner.lanePair=turnLanePair(v,lastCorner,rank);(v.turnLanes??={})[key]=lastCorner.lanePair.incoming;}
  const hold=lastCorner&&route[i]-lastCorner.u<=Math.min(1.8,next?(next.u-lastCorner.u)*.3:1.8);
  // Choose a turn lane well before the stop line. Keep the final approach straight.
  const prepare=next&&(!lastCorner||next.u-route[i]<=Math.max(7,Math.min(13,4+cap*2)));
  const turn=hold?lastCorner.turn:prepare?next.turn:0;
  const normal=Math.min(cap-1,Math.floor((previousLane+.5)*cap/previousCap));
  if(atLocked||lastCorner?.laneLocked&&i===lastCorner.pos+1)lanes[i]=Math.min(cap-1,lastCorner.lanePair.outgoing);
  else if(prepare&&next.laneLocked&&!hold)lanes[i]=turnLanePair(v,next,normal).incoming;
  else lanes[i]=legacy?(turn===1?0:turn===3?cap-1:normal):hold?Math.min(cap-1,lastCorner.lanePair.outgoing):prepare?Math.min(cap-1,next.lanePair.incoming):normal;
  if(roadAnchor&&i===roadAnchor.pos)lanes[i]=Math.min(cap-1,roadAnchor.lane);
  previousLane=lanes[i];previousCap=cap;
 }
 if(state.buildings.has(v.fromId))lanes[0]=laneCapacity(path[0],motionDirection(path,0))-1;if(state.buildings.has(v.toId))lanes[n-1]=laneCapacity(path[n-1],motionDirection(path,n-1))-1;
 // An emergency move to the right is an actual new starting lane, not just
 // a rendered car displacement. Preserve it when rebuilding the route.
 if(v.emergencyInitialLane!=null&&n>1)lanes[0]=Math.min(laneCapacity(path[0],motionDirection(path,0))-1,Math.max(0,v.emergencyInitialLane));
 if(roadAnchor)lanes[roadAnchor.pos]=Math.min(laneCapacity(path[roadAnchor.pos],motionDirection(path,roadAnchor.pos))-1,roadAnchor.lane);
 const point=(i,d=motionDirection(path,i))=>{const p=xy(path[i]),off=laneOffset(path[i],d,lanes[i]);return{x:p[0]+.5+off.x,y:p[1]+.5+off.y};};
 const dot=(p,d)=>p.x*DIR[d][0]+p.y*DIR[d][1];
 const shift=(p,d,a)=>({x:p.x+DIR[d][0]*a,y:p.y+DIR[d][1]*a});
 for(let k=0;k<corners.length;k++){
  const c=corners[k],i=c.pos,p=xy(path[i]),center={x:p[0]+.5,y:p[1]+.5};
  const profile=c.bendLocked&&parallelBendProfile(path[i]);
  if(profile){
   const lane=c.lanePair.incoming,key=c.incoming*4+lane;
   let curve=profile.curves.get(key);
   if(!curve){
    const offset=profile.offsets[lane],radius=profile.radius+(c.turn===1?offset:-offset);
    const a=DIR[c.incoming],b=DIR[c.outgoing];
    const crossing={x:center.x+(a[1]+b[1])*offset,y:center.y-(a[0]+b[0])*offset};
    const p0=shift(crossing,c.incoming,-radius),p3=shift(crossing,c.outgoing,radius);
    curve={radius,p0,p1:shift(p0,c.incoming,radius*.5522847498),p2:shift(p3,c.outgoing,-radius*.5522847498),p3};
    profile.curves.set(key,curve);
   }
   c.p0=curve.p0;c.p1=curve.p1;c.p2=curve.p2;c.p3=curve.p3;
   c.radius=curve.radius;c.sharedBend=curve;c.node=path[i];
   c.rawStart=c.u-profile.radius;c.rawEnd=c.u+profile.radius;
   c.startU=Math.max(0,c.rawStart);c.endU=Math.min(route[n-1],c.rawEnd);
   continue;
  }
  const incoming=laneOffset(path[i-1],c.incoming,c.laneLocked?c.lanePair.incoming:lanes[i-1]),outgoing=laneOffset(path[i+1],c.outgoing,c.laneLocked?c.lanePair.outgoing:lanes[i+1]);
  const width=Math.min(roadVisualWidth(state.roads.get(path[i-1])?.type),roadVisualWidth(state.roads.get(path[i+1])?.type));
  let radius=Math.max(.75,width*.33),cutIn,cutOut;
  if(!legacy&&c.turn===1)radius+=(Math.hypot(incoming.x,incoming.y)+Math.hypot(outgoing.x,outgoing.y))*.5;
  if(c.turn===3){
   // Do not use the larger centre tile's radius on legacy narrower approaches.
   const bendLayout=!legacy&&isLargeRoadBend(path[i])&&state.roads.get(path[i-1])?.type===state.roads.get(path[i])?.type&&state.roads.get(path[i+1])?.type===state.roads.get(path[i])?.type?junctionDetails(path[i]):null;
   if(bendLayout){
    // The old edge-margin clamp narrowed the outer turn too quickly,
    // making adjacent lane trajectories cross. Keep one common tangent
    // boundary and offset each radius by precisely its lane-center offset.
    const boundary=Math.min(bendLayout.halfX,bendLayout.halfY);
    radius=Math.max(.28,boundary-Math.max(
     Math.hypot(incoming.x,incoming.y),Math.hypot(outgoing.x,outgoing.y)));
   }else{
    const inHalf=roadVisualWidth(state.roads.get(path[i-1])?.type)*.5,outHalf=roadVisualWidth(state.roads.get(path[i+1])?.type)*.5;
    const inMargin=Math.max(.04,inHalf-Math.hypot(incoming.x,incoming.y)-.13),outMargin=Math.max(.04,outHalf-Math.hypot(outgoing.x,outgoing.y)-.13);
    radius=Math.min(radius,.98*(inMargin+outMargin+Math.sqrt(2*inMargin*outMargin)));
   }
  }
  if(c.turn===2){c.deadEnd=isTurnaround(path[i]);c.terminalShape=c.deadEnd||roadAnchor?.terminalPos===i;if(c.terminalShape)radius=Math.max(.2,Math.hypot(outgoing.x-incoming.x,outgoing.y-incoming.y)*.5);const laneWidth=width/(2*Math.min(laneCapacity(path[i-1],c.incoming),laneCapacity(path[i+1],c.outgoing)));const reach=Math.max(.12,width*.5-laneWidth*.5-.12);cutIn=cutOut=c.terminalMulti?Math.min(reach,c.u,route[n-1]-c.u):c.terminalShape?.12:radius;}else if(c.bendLocked&&laneCapacity(path[i-1],c.incoming)>1&&state.roads.get(path[i-1])?.type===state.roads.get(path[i])?.type&&state.roads.get(path[i+1])?.type===state.roads.get(path[i])?.type){const layout=junctionDetails(path[i]),boundary=Math.min(layout.halfX,layout.halfY),offset=Math.hypot(incoming.x,incoming.y);radius=Math.max(.2,boundary+(c.turn===1?offset:-offset));cutIn=radius-dot(outgoing,c.incoming);cutOut=radius+dot(incoming,c.outgoing);}else{cutIn=radius-dot(outgoing,c.incoming);cutOut=radius+dot(incoming,c.outgoing);}
  // Concentric lanes share a center and tangent boundaries even when two
  // bends meet. Only the fallback geometry scales a lane's lateral offset.
  const before=k?c.u-corners[k-1].u:Infinity,after=k+1<corners.length?corners[k+1].u-c.u:Infinity;
  const fit=Math.min(1,before*.46/Math.max(.05,cutIn),after*.46/Math.max(.05,cutOut));
  radius*=fit;cutIn*=fit;cutOut*=fit;
  if(!c.terminalMulti){incoming.x*=fit;incoming.y*=fit;outgoing.x*=fit;outgoing.y*=fit;}
  if(c.turn===2){
   c.p0=shift({x:center.x+incoming.x,y:center.y+incoming.y},c.incoming,-cutIn);
   c.p3=shift({x:center.x+outgoing.x,y:center.y+outgoing.y},c.outgoing,cutOut);
   const handle=c.terminalMulti?Math.min((Math.min(cutIn,cutOut)+.12)*4/3,Math.hypot(outgoing.x-incoming.x,outgoing.y-incoming.y)*2/3):c.terminalShape?Math.min(.48,Math.max(.28,Math.hypot(outgoing.x-incoming.x,outgoing.y-incoming.y)*2/3))*fit:Math.max(.4,Math.hypot(outgoing.x-incoming.x,outgoing.y-incoming.y)*2/3)*fit;
   c.p1=shift(c.p0,c.incoming,handle);c.p2=shift(c.p3,c.outgoing,-handle);
  }else{
   const crossing={x:center.x+incoming.x+outgoing.x,y:center.y+incoming.y+outgoing.y};
   c.p0=shift(crossing,c.incoming,-radius);c.p3=shift(crossing,c.outgoing,radius);
   c.p1=shift(c.p0,c.incoming,radius*.5522847498);c.p2=shift(c.p3,c.outgoing,-radius*.5522847498);
  }
  c.radius=radius;c.node=path[i];c.rawStart=c.u-cutIn;c.rawEnd=c.u+cutOut;
  c.startU=Math.max(0,c.rawStart);c.endU=Math.min(route[n-1],c.rawEnd);
 }
 if(v.motionStartPose&&corners[0]?.startU<=1e-8){const c=corners[0],p=v.motionStartPose,h=Math.max(.2,Math.hypot(c.p3.x-p.x,c.p3.y-p.y)/3);c.p0={x:p.x,y:p.y};c.p1={x:p.x+(p.dx??DIR[c.incoming][0])*h,y:p.y+(p.dy??DIR[c.incoming][1])*h};c.rawStart=c.startU=0;}
 const pieces=[];
 function append(startU,endU,p0,p1,p2,p3,turn=null){
  if(endU-startU<1e-8)return;
  const startPose=!turn&&(roadAnchor&&Math.abs(startU-roadAnchor.u)<1e-8?roadAnchor.pose:startU===0?v.motionStartPose:null);
  if(startPose?.dx!=null){const h=Math.hypot(p1.x-p0.x,p1.y-p0.y);p1={x:p0.x+startPose.dx*h,y:p0.y+startPose.dy*h};}
  const dx=p3.x-p0.x,dy=p3.y-p0.y,length=Math.hypot(dx,dy);
  const line=!turn&&Math.abs(dx*(p1.y-p0.y)-dy*(p1.x-p0.x))<1e-8&&Math.abs(dx*(p2.y-p0.y)-dy*(p2.x-p0.x))<1e-8;
  const last=pieces[pieces.length-1];
  if(line&&last?.line&&Math.abs(last.endU-startU)<1e-8){
   const lx=last.p3.x-last.p0.x,ly=last.p3.y-last.p0.y;
   if(lx*dx+ly*dy>0&&Math.abs(lx*dy-ly*dx)<1e-8){last.endU=endU;last.p3=p3;last.length+=length;return;}
  }
  const piece={startU,endU,p0,p1,p2,p3,line,turn,length,arc:null};
  if(!line){
   const shared=turn?.sharedBend;
   const full=shared&&turn.p0===shared.p0&&startU===turn.rawStart&&endU===turn.rawEnd&&!(roadAnchor&&Math.abs(startU-roadAnchor.u)<1e-8);
   let arc=full&&shared.arc;
   if(!arc){
    arc=new Float64Array(129);let prev=p0;
    for(let k=1;k<arc.length;k++){const p=bezierPoint(p0,p1,p2,p3,k/128);arc[k]=arc[k-1]+Math.hypot(p.x-prev.x,p.y-prev.y);prev=p;}
    if(full)shared.arc=arc;
   }
   piece.arc=arc;piece.length=arc[128];
  }
  pieces.push(piece);
 }
 function straight(startU,endU,start,end){
  if(endU-startU<1e-8)return;
  let first=0;while(first<n-2&&route[first+1]<=startU)first++;
  let last=first;while(last<n-2&&route[last+1]<endU)last++;
  const d=motionDirection(path,first),types=new Set();for(let k=first;k<=Math.min(n-1,last+1);k++)types.add(state.roads.get(path[k])?.type);
  const forward=dot({x:end.x-start.x,y:end.y-start.y},d),lateral=Math.abs((end.x-start.x)*DIR[d][1]-(end.y-start.y)*DIR[d][0]);
  if(types.size===1&&forward>1e-8){
   const window=Math.min(forward,1);let a=start,u=startU;
   if(lateral>1e-8&&forward>window){
    // Perform the lateral manoeuvre in the FIRST part of the link, not the
    // last three cells immediately before the junction stop line.
    const settled=shift(end,d,-(forward-window)),settleU=startU+(endU-startU)*window/forward,h=window/3;
    append(startU,settleU,start,shift(start,d,h),shift(settled,d,-h),settled);
    a=settled;u=settleU;
   }
   const remaining=lateral>1e-8&&forward>window?forward-window:forward;
   const h=remaining/3;append(u,endU,a,shift(a,d,h),shift(end,d,-h),end);return;
  }
  const anchors=[{u:startU,p:start}];
  for(let i=first+1;i<n-1&&route[i]<endU-1e-8;i++)anchors.push({u:route[i],p:point(i)});
  anchors.push({u:endU,p:end});let k=first;
  for(let i=1;i<anchors.length;i++){
   const a=anchors[i-1],b=anchors[i];while(k<n-2&&route[k+1]<(a.u+b.u)/2)k++;
   const d=motionDirection(path,k),handle=Math.max(0,dot({x:b.p.x-a.p.x,y:b.p.y-a.p.y},d))/3;
   append(a.u,b.u,a.p,shift(a.p,d,handle),shift(b.p,d,-handle),b.p);
  }
 }
 let cursor=roadAnchor?.u||0,position=roadAnchor?.pose||v.motionStartPose|| (n?point(0):{x:0,y:0});
 for(const c of corners){
  const startU=Math.max(c.startU,cursor);
  if(c.endU<=startU)continue;
  const span=c.rawEnd-c.rawStart,t0=(startU-c.rawStart)/span,t1=(c.endU-c.rawStart)/span;
  const anchored=roadAnchor&&Math.abs(startU-roadAnchor.u)<1e-8;
  const a=anchored?roadAnchor.pose:bezierPoint(c.p0,c.p1,c.p2,c.p3,t0),b=bezierPoint(c.p0,c.p1,c.p2,c.p3,t1);
  straight(cursor,startU,position,a);
  // An edit can occur inside an existing turn. Preserve its live tangent
  // and path index instead of dropping the junction pass by slicing the path.
  const da=bezierTangent(c.p0,c.p1,c.p2,c.p3,t0),db=bezierTangent(c.p0,c.p1,c.p2,c.p3,t1),spanT=(t1-t0)/3;
  const handle=anchored?Math.hypot(b.x-a.x,b.y-a.y)/3:0;
  const first=anchored?{x:a.x+(a.dx??Math.cos(Math.atan2(Math.sin(a.angle)/.78,Math.cos(a.angle))))*handle,y:a.y+(a.dy??Math.sin(Math.atan2(Math.sin(a.angle)/.78,Math.cos(a.angle))))*handle}:{x:a.x+da.x*spanT,y:a.y+da.y*spanT};
  append(startU,c.endU,a,first,{x:b.x-db.x*spanT,y:b.y-db.y*spanT},b,c);
  cursor=c.endU;position=b;
 }
 if(n>1)straight(cursor,route[n-1],position,point(n-1,motionDirection(path,n-2)));
 let total=0;for(const p of pieces){p.startDistance=total;total+=p.length;p.endDistance=total;}
 function distanceAt(u){
  if(!pieces.length)return 0;
  let lo=0,hi=pieces.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(pieces[mid].endU<u)lo=mid+1;else hi=mid;}
  const p=pieces[lo],t=Math.max(0,Math.min(1,(u-p.startU)/(p.endU-p.startU)));
  return p.startDistance+t*p.length;
 }
 const nodes=new Float64Array(n);for(let i=0;i<n;i++)nodes[i]=distanceAt(route[i]);
 for(const c of corners){c.startDistance=distanceAt(c.startU);c.endDistance=distanceAt(c.endU);}
 const junctions=[];let junctionCornerIndex=0;
 for(let i=1;i<n-1;i++)if(trafficConflictNode(path[i])){
  while(junctionCornerIndex<corners.length&&corners[junctionCornerIndex].pos<i)junctionCornerIndex++;
  const turn=corners[junctionCornerIndex]?.pos===i?corners[junctionCornerIndex]:undefined;
  const layout=junctionDetails(path[i]),halfIn=motionDirection(path,i-1)%2===0?layout.halfX:layout.halfY,halfOut=motionDirection(path,i)%2===0?layout.halfX:layout.halfY;
  const endU=Math.min(route[n-1],route[i]+halfOut);
  if(roadAnchor&&endU+TRAFFIC_RULES.vehicleHalfLength<roadAnchor.u&&!ownsJunctionPass(v,i))continue;
  const boundaryIn=distanceAt(Math.max(0,route[i]-halfIn)),boundaryOut=distanceAt(endU);
  const start=turn?Math.min(turn.startDistance,boundaryIn):boundaryIn;
  const end=turn?Math.max(turn.endDistance,boundaryOut):boundaryOut;
  junctions.push({pos:i,node:path[i],entry:start,
   stop:Math.max(0,start-TRAFFIC_RULES.vehicleHalfLength-.1-(v.kind==='intercity'?ROAD_TRAIN_SIGNAL_BUFFER:0)),
   clear:end+TRAFFIC_RULES.vehicleHalfLength});
 }
 const plan={path,version:state.version,lanes,route,nodes,pieces,turns:roadAnchor?corners.filter(c=>c.endU>roadAnchor.u):corners,junctions,total,deadEndTurns:corners.filter(c=>c.deadEnd&&(!roadAnchor||c.endU>roadAnchor.u)),anchorPose:roadAnchor?.pose};return rememberMotionPlan(v,plan);
}
function motionDistance(v,plan=motionPlan(v)){const i=Math.max(0,Math.min(v.pos,plan.nodes.length-1));return plan.nodes[i]+Math.max(0,Math.min(1,v.progress||0))*((plan.nodes[i+1]??plan.nodes[i])-plan.nodes[i]);}
function positionOnMotion(plan,s,out=null){
 if(!plan.pieces.length){if(plan.anchorPose){if(out){Object.assign(out,plan.anchorPose);return out;}return{...plan.anchorPose};}const p=xy(plan.path[0]||0);if(out){out.x=p[0]+.5;out.y=p[1]+.5;out.angle=0;delete out.dx;delete out.dy;return out;}return{x:p[0]+.5,y:p[1]+.5,angle:0};}
 let lo=0,hi=plan.pieces.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(plan.pieces[mid].endDistance<s)lo=mid+1;else hi=mid;}
 const p=plan.pieces[lo],along=Math.max(0,Math.min(p.length,s-p.startDistance));let t=p.length?along/p.length:0;
 if(p.arc){let a=0,b=128;while(a+1<b){const m=(a+b)>>1;if(p.arc[m]<along)a=m;else b=m;}const fraction=(along-p.arc[a])/Math.max(1e-10,p.arc[b]-p.arc[a]);t=(a+fraction)/128;}
 let x,y,dx,dy;
 if(p.line){dx=p.p3.x-p.p0.x;dy=p.p3.y-p.p0.y;x=p.p0.x+dx*t;y=p.p0.y+dy*t;}
 else{const point=bezierPoint(p.p0,p.p1,p.p2,p.p3,t),tangent=bezierTangent(p.p0,p.p1,p.p2,p.p3,t);x=point.x;y=point.y;dx=tangent.x;dy=tangent.y;}
 const length=Math.hypot(dx,dy)||1,angle=Math.atan2(dy*.78,dx);
 if(out){out.x=x;out.y=y;out.angle=angle;out.dx=dx/length;out.dy=dy/length;return out;}
 return{x,y,angle,dx:dx/length,dy:dy/length};
}
// Reuse poses within one traffic step only; geometry and distance invalidate
// immediately when the car moves, changes route, or enters/leaves a driveway.
function vehiclePosition(v){
 const corePose=coreRoadPose(v);if(corePose)return corePose;
 if(!trafficSpatial||v.vehicleTech==='fly'||(!v.lotPath&&v.phase!=='driving')||v.phase==='delivery_unload')return computeVehiclePosition(v);
 const geometry=v.lotPath||motionPlan(v),distance=v.lotPath?(v.lotDistance||0):motionDistance(v,geometry);
 const memo=trafficSpatial.poseMemo.get(v);
 if(memo&&memo.geometry===geometry&&memo.distance===distance&&memo.phase===v.phase&&memo.tech===v.vehicleTech)return memo.pose;
 const pose=computeVehiclePosition(v);
 trafficSpatial.poseMemo.set(v,{geometry,distance,phase:v.phase,tech:v.vehicleTech,pose});
 return pose;
}
function computeVehiclePosition(v){
 if(v.phase==='delivery_unload'&&v.deliveryPose)return v.deliveryPose;
 if(v.vehicleTech==='fly'&&v.airFrom&&v.airTo){
  const f=v.airProgress||0,a=v.airFrom,b=v.airTo;
  if(v.phase==='air_lift')return{...a,altitude:Math.max(1.5,8*f)};
  if(v.phase==='air_cruise')return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,angle:Math.atan2((b.y-a.y)*.78,b.x-a.x),altitude:8};
  if(v.phase==='air_land')return{...b,altitude:Math.max(1.5,8*(1-f))};
 }
 if(v.phase==='warp_charge'&&v.airFrom)return{...v.airFrom,altitude:0};
 
 if(v.vehicleTech==='fly'&&v.phase==='departing'){const b=state.buildings.get(v.fromId);const p=b?parkingSlotPose(b,parkingSpace(b,v.citizenId)):null;return p?{...p,altitude:4}:null;}
 if(v.lotPath){const p=parkingPose(v);return v.vehicleTech==='fly'&&p?{...p,altitude:4}:p;}if(v.phase==='departing'){const b=state.buildings.get(v.fromId);return b?parkingSlotPose(b,parkingSpace(b,v.citizenId)):null;}if(v.phase==='stuck'&&v.heldPose)return v.vehicleTech==='fly'?{...v.heldPose,altitude:5}:v.heldPose;const ground=v.path?.length?positionOnMotion(motionPlan(v),motionDistance(v)):null;return v.vehicleTech==='fly'&&ground?{...ground,altitude:5}:ground;}
// Small fleets keep the safe fixed simulation step, but present motion between
// completed steps. This history is visual only and is never serialized.
function smallFleetVisualMotion(){
 if(heat||!state.vehicles.size||!(state.speed>0&&state.speed<=2)||state.vehicles.size>=100)return false;
 let count=state.vehicles.size;
 for(const b of state.buildings.values()){count+=b.parked.size;if(count>=100)return false;}
 return true;
}
function vehicleVisualSample(v){
 if(coreRoadOwned(v))return null;
 let pose,geometry=null,distance=0;
 if(v.vehicleTech==='fly'&&v.airFrom&&v.airTo&&['air_lift','air_cruise','air_land'].includes(v.phase))pose=computeVehiclePosition(v);
 else if(v.lotPath&&['departing','parking_in','parking_out'].includes(v.phase)){
  geometry=parkingPathGeometry(v.lotPath);distance=v.lotDistance||0;
  pose=lotPathPose(v.lotPath,distance);if(v.vehicleTech==='fly'&&pose)pose={...pose,altitude:4};
 }else if(v.phase==='driving'){
  // A cold motionPlan selects lanes from live traffic. Never create one early
  // for a rendering snapshot: wait until the normal simulation has built it.
  geometry=motionPlans.get(v);
  if(!geometry||geometry.path!==v.path||geometry.version!==state.version)return null;
  distance=motionDistance(v,geometry);pose=positionOnMotion(geometry,distance);
  if(v.vehicleTech==='fly'&&pose)pose={...pose,altitude:5};
 }else return null;
 if(!pose||![pose.x,pose.y,pose.angle,pose.altitude||0].every(Number.isFinite))return null;
 return {phase:v.phase,tech:v.vehicleTech,path:v.path,lotPath:v.lotPath,airFrom:v.airFrom,airTo:v.airTo,geometry,distance,pose:{...pose}};
}
function captureVehicleVisualStep(){
 if(!smallFleetVisualMotion())return null;
 const samples=new Map();for(const v of state.vehicles.values()){const sample=vehicleVisualSample(v);if(sample)samples.set(v,sample);}
 return {owner:state,version:state.version,speed:state.speed,samples};
}
function finishVehicleVisualStep(before){
 if(!before||before.owner!==state||before.version!==state.version||before.speed!==state.speed||!smallFleetVisualMotion()){vehicleRenderHistory=null;return;}
 const pairs=new Map();
 for(const [v,a]of before.samples){
  if(state.vehicles.get(v.id)!==v)continue;
  const b=vehicleVisualSample(v);
  if(!b||a.phase!==b.phase||a.tech!==b.tech||a.path!==b.path||a.lotPath!==b.lotPath||a.geometry!==b.geometry||a.airFrom!==b.airFrom||a.airTo!==b.airTo||b.distance<a.distance)continue;
  pairs.set(v,{a,b});
 }
 vehicleRenderHistory={owner:state,version:state.version,speed:state.speed,time:state.time,pairs};
}
function visualVehiclePosition(v){
 const actual=vehiclePosition(v),history=vehicleRenderHistory,clock=simulationClock;
 if(!actual||!history||!clock||history.owner!==state||history.version!==state.version||history.speed!==state.speed||history.time!==state.time||clock.time!==state.time||!(state.speed>0)||state.vehicles.size>=100||state.vehicles.get(v.id)!==v)return actual;
 const pair=history.pairs.get(v);if(!pair)return actual;const {a,b}=pair;
 if(v.phase!==b.phase||v.vehicleTech!==b.tech||v.path!==b.path||v.lotPath!==b.lotPath||v.airFrom!==b.airFrom||v.airTo!==b.airTo||actual.x!==b.pose.x||actual.y!==b.pose.y||actual.angle!==b.pose.angle||(actual.altitude||0)!==(b.pose.altitude||0))return actual;
 if(b.geometry&&(b.lotPath?parkingPathGeometry(b.lotPath)!==b.geometry:motionPlans.get(v)!==b.geometry))return actual;
 const alpha=Math.max(0,Math.min(1,clock.minutes/SIMULATION_GAME_STEP)),distance=a.distance+(b.distance-a.distance)*alpha;
 let pose;
 if(b.geometry)pose=b.lotPath?lotPathPose(b.lotPath,distance):positionOnMotion(b.geometry,distance);
 else{const angle=a.pose.angle+Math.atan2(Math.sin(b.pose.angle-a.pose.angle),Math.cos(b.pose.angle-a.pose.angle))*alpha;pose={x:a.pose.x+(b.pose.x-a.pose.x)*alpha,y:a.pose.y+(b.pose.y-a.pose.y)*alpha,angle};}
 if(a.pose.altitude!=null||b.pose.altitude!=null)pose.altitude=(a.pose.altitude||0)+((b.pose.altitude||0)-(a.pose.altitude||0))*alpha;
 return pose;
}
// Visual trip status only: never changes deadlines, happiness or vehicle motion.
const CAR_STATUS_COLORS={green:'#64c887',orange:'#efa54d',red:'#e36b6b'};
const CAR_STATUS_EMOJI={orange:'😥',red:'😡'};
function vehicleTimeliness(v,at=state.time){
 if(!v||!Number.isFinite(v.deadline))return 'green';
 const remaining=v.deadline-(v.arrivedAt??at);
 return remaining<0?'red':v.arrivedAt!=null?'green':remaining<=30?'orange':'green';
}
function normalizeSelectedCar(){
 if(selected?.kind==='vehicle'){
  const v=state.vehicles.get(selected.id);if(v){if(v.citizenId)selected.citizenId=v.citizenId;return;}
  const c=state.citizens.get(selected.citizenId),b=state.buildings.get(c?.locationId);
  if(c&&b?.parked.has(c.id))selected={kind:'parked',id:c.id,buildingId:b.id};
 }else if(selected?.kind==='parked'){
  const c=state.citizens.get(selected.id),v=state.vehicles.get(c?.vehicleId);
  if(v)selected={kind:'vehicle',id:v.id,citizenId:c.id};
 }
}
function selectedCarVehicle(){
 if(selected?.kind==='vehicle')return state.vehicles.get(selected.id)||null;
 if(selected?.kind==='parked')return state.vehicles.get(state.citizens.get(selected.id)?.vehicleId)||null;
 return null;
}
function trackingOrigin(v){const b=state.buildings.get(v.fromId);if(b)return `${CATALOG[b.key].name} #${b.id}`;const gate=state.gates.indexOf(v.fromGate);return gate>=0?(northPhuketEntry()?'ทางเข้าเมืองฝั่งพังงา':'ประตูเมืองทิศ'+['เหนือ','ตะวันออก','ใต้','ตะวันตก'][gate]):'จุดเริ่มเส้นทาง';}
function trackingEndpoint(v,origin=false){
 const b=state.buildings.get(origin?v.fromId:v.toId);
 if(b){const t=CATALOG[b.key];return {point:lotPoint(b,t.plotWidth/2,t.plotHeight/2),name:origin?trackingOrigin(v):trackingDestination(v)};}
 const node=(origin?v.fromGate:v.toGate)??v.path?.[origin?0:v.path.length-1];if(node==null)return null;
 const [x,y]=xy(node);return {point:{x:x+.5,y:y+.5},name:origin?trackingOrigin(v):trackingDestination(v)};
}
let canvasCarMarkerHits=[];
let carStatusDiamondsVisible=true;

const BUILDING_CAPACITY_EMOJIS=Object.freeze({work:'💼',shop:'🛒',restaurant:'🍴',mall:'🛍️',park:'🌳',pub:'🎵',casino:'♠️',hotel:'🏨'});
function capacityMoodKind(kind){return kind==='office'||kind==='factory'?'work':kind;}
// Show only actual unmet demand, not a category that is merely fully occupied.
function shortageBuildingCapacityKinds(buildings,catalog,citizens,vehicles,complaints,now,isOpen){
 const totals=Object.create(null),waiting=Object.create(null);
 let freeJobs=0,jobSeekers=0,hotelSeekers=0;
 const add=(kind,id)=>{if(Object.hasOwn(BUILDING_CAPACITY_EMOJIS,kind))(waiting[kind]||(waiting[kind]=new Set())).add(id);};
 for(const b of buildings){
  const t=catalog[b.key],kind=capacityMoodKind(t?.kind);if(!t)continue;
  freeJobs+=Math.max(0,(t.jobs||0)-(b.workers?.size||0));
  if(!Object.hasOwn(BUILDING_CAPACITY_EMOJIS,kind))continue;
  const capacity=kind==='hotel'?t.beds:kind==='work'?t.jobs:t.service;
  if(!(capacity>0))continue;
  const used=kind==='hotel'?(b.guests?.size||0):kind==='work'?(b.workers?.size||0):(b.visitors?.size||0)+(b.reservedService||0);
  const total=totals[kind]||(totals[kind]={capacity:0,free:0});
  total.capacity+=capacity;total.free+=Math.max(0,capacity-used);
 }
 if(!Object.keys(totals).length)return new Map();
 for(const c of citizens.values()){
  if(c.removed)continue;
  const v=vehicles.get(c.vehicleId);
  if(c.tourist){
   if(c.enteredAt==null||c.returning)continue;
   if(!c.hotelId&&c.wantsHotel&&c.nights<c.maxNights)hotelSeekers++;
   const step=c.itinerary?.[c.tourIndex];
   if(!v&&c.tourRetries>0&&step&&step.at<=now&&now<c.tourEnd&&/เต็ม/.test(c.problem||'')&&isOpen(step.kind))add(step.kind,c.id);
   continue;
  }
  if(!c.resident||c.movingOut)continue;
  if(c.profile?.trait!==3&&!c.workId)jobSeekers++;
  const p=c.pending;
  if(!v&&p?.action==='leisure'&&(!Number.isFinite(p.expires)||p.expires>=now)&&(!Number.isFinite(p.end)||p.end>now)&&!(/ไม่มีเส้นทาง|ถนนเชื่อม|ปิดบริการ|ไม่มีสถานที่เปิด/.test(c.problem||''))&&isOpen(p.kind))add(p.kind,c.id);
 }
 for(const issue of Object.values(complaints||{})){
  if(issue.resolvedAt!=null||issue.reason!=='full'||!isOpen(issue.kind))continue;
  for(const id of issue.people||[]){const c=citizens.get(id);if(c?.resident&&!c.removed&&!c.movingOut)add(issue.kind,id);}
 }
 const result=new Map();
 for(const [kind,t]of Object.entries(totals)){
  // These are category-wide unmet places, not separate deficits at each roof.
  // Keep the previous FULL eligibility rule and use unique waiting citizen IDs.
  const missing=kind==='work'?jobSeekers-freeJobs:kind==='hotel'?hotelSeekers-t.free:t.free===0?(waiting[kind]?.size||0):0;
  if(missing>0)result.set(kind,missing);
 }
 return result;
}

 // One transparent canvas and a bounded sprite cache: no per-building DOM or 3D meshes.
 let capacityMoodLayer=null,capacityMoodContext=null,capacityMoodOwner=null,capacityMoodAt=-Infinity,capacityMoodLayout=null,capacityMoodAnchors=[],capacityMoodCamMemo={},capacityMoodPoints=[];
 const capacityMoodSprites=new Map();
 function clearCapacityMoodLayer(){
  if(!capacityMoodLayer)return;
  const layer=capacityMoodLayer,c=capacityMoodContext;
  if(c){c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,layer.width,layer.height);}
  // Global canvas display:block overrides the browser's [hidden] rule.
  layer.hidden=true;layer.style.display='none';
 }
 function hideBuildingCapacityMood(){
  clearCapacityMoodLayer();
  capacityMoodOwner=null;capacityMoodAt=-Infinity;capacityMoodLayout=null;
  capacityMoodAnchors=[];capacityMoodPoints=[];capacityMoodCamMemo={};
 }
 function buildingCapacityIsFull(b,t,kind){
  const capacity=kind==='hotel'?t.beds:kind==='work'?t.jobs:t.service;
  const used=kind==='hotel'?(b.guests?.size||0):kind==='work'?(b.workers?.size||0):(b.visitors?.size||0)+(b.reservedService||0);
  return capacity>0&&used>=capacity;
 }
 function capacityMoodSprite(kind,missing){
  if(!Number.isSafeInteger(missing)||missing<=0)return null;
  const key=kind+':'+missing;
  if(capacityMoodSprites.has(key))return capacityMoodSprites.get(key);
  const sprite=document.createElement('canvas');sprite.width=240;sprite.height=104;
  const c=sprite.getContext('2d');if(!c)return null;
  // Preserve the existing icon, color and roof pointer; only the label changes.
  c.fillStyle='#d92335';c.strokeStyle='#fff5f5';c.lineWidth=4;c.lineJoin='round';
  c.beginPath();c.roundRect(5,5,230,76,17);c.fill();c.stroke();
  c.beginPath();c.moveTo(102,79);c.lineTo(120,99);c.lineTo(138,79);c.closePath();c.fill();
  c.beginPath();c.moveTo(102,81);c.lineTo(120,99);c.lineTo(138,81);c.stroke();
  c.textAlign='center';c.textBaseline='middle';
  c.font='62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  c.fillText(BUILDING_CAPACITY_EMOJIS[kind],48,44);
  const label='-'+missing;
  c.fillStyle='#ffffff';c.font='bold 47px Arial, sans-serif';
  while(c.measureText(label).width>135&&parseInt(c.font.split(' ')[1],10)>18){
   c.font='bold '+(parseInt(c.font.split(' ')[1],10)-2)+'px Arial, sans-serif';
  }
  c.fillText(label,151,45,135);
  if(capacityMoodSprites.size>=64)capacityMoodSprites.delete(capacityMoodSprites.keys().next().value);
  capacityMoodSprites.set(key,sprite);return sprite;
 }
 function updateBuildingCapacityMood(){
  if(!carStatusDiamondsVisible||heat||typeof document.createElement!=='function'){hideBuildingCapacityMood();return;}
  const now=performance.now(),bVer=state.buildingVisualVersion||0,bSize=state.buildings.size,rVer=renderer3d?.capacityAnchorVersion||0;
  let anchorsChanged=false;
  if(capacityMoodOwner!==state||!capacityMoodLayout||capacityMoodLayout.bVer!==bVer||capacityMoodLayout.bSize!==bSize||capacityMoodLayout.rVer!==rVer||now-capacityMoodAt>=200){
   capacityMoodOwner=state;capacityMoodLayout={bVer,bSize,rVer};capacityMoodAt=now;anchorsChanged=true;
   const full=shortageBuildingCapacityKinds(state.buildings.values(),CATALOG,state.citizens,state.vehicles,state.performance?.complaints,state.time,kind=>!!serviceWindow(kind,state.time)),anchors=[];
   if(full.size)for(const b of state.buildings.values()){
    const t=CATALOG[b.key],kind=capacityMoodKind(t?.kind);if(!t||!full.has(kind)||!buildingCapacityIsFull(b,t,kind))continue;
    const m=lotModel(b),size=m.visualSize||t.size;
    let x=m.x+size/2,z=m.y+size/2;
    let height=renderer3d?(t.kind==='office'?t.size*1.15+.7:t.kind==='park'?.85:t.kind==='home'?t.size*.62+1.2:t.size*.55+1)*18:t.kind==='office'?size*8+4:t.kind==='park'?12:t.kind==='home'?size*4+11:t.kind==='mall'?size*4+4:t.kind==='factory'?size*3.5+12:['restaurant','pub'].includes(t.kind)?size*3.5+8:size*3.5+4;
    const roof=renderer3d?.buildingCapacityAnchors?.get(b.id);
    if(roof){x=roof.x;z=roof.z;height=roof.y*18;}
    anchors.push({id:b.id,x,z,height,kind,missing:full.get(kind)});
   }
   capacityMoodAnchors=anchors;
  }
  if(!capacityMoodAnchors.length){clearCapacityMoodLayer();return;}
  if(!capacityMoodLayer){
   const layer=document.createElement('canvas'),context=layer.getContext('2d');if(!context)return;
   layer.setAttribute('aria-hidden','true');
   Object.assign(layer.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',display:'none'});
   layer.id='buildingCapacityMood';canvas.insertAdjacentElement('afterend',layer);capacityMoodLayer=layer;capacityMoodContext=context;
  }
  const layer=capacityMoodLayer,c=capacityMoodContext,dpr=Math.min(1.5,view.dpr||1),w=Math.round(view.w*dpr),h=Math.round(view.h*dpr);
  const resized=layer.width!==w||layer.height!==h;
  if(resized){layer.width=w;layer.height=h;}
  const camMoved=!sameCameraView(capacityMoodCamMemo);
  if(!anchorsChanged&&!camMoved&&!resized&&!layer.hidden)return;
  capacityMoodPoints=[];
  for(const a of capacityMoodAnchors){
   const p=renderer3d?renderer3d.projectCapacityAnchor(a.x,a.z,a.height):screen(a.x,a.z,a.height);
   if(p&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=0&&p[0]<=view.w&&p[1]>=0&&p[1]<=view.h)capacityMoodPoints.push({x:p[0],y:p[1],kind:a.kind,id:a.id,missing:a.missing});
  }
  if(!capacityMoodPoints.length){clearCapacityMoodLayer();return;}
  layer.hidden=false;layer.style.display='block';c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,view.w,view.h);
  const badgeW=Math.min(76,Math.max(48,60+(cam.z-.55)*10)),badgeH=badgeW*104/240;
  // Keep the tip fixed to the roof; avoid unreadable overlapping labels.
  const drawn=[];
  for(const p of capacityMoodPoints.slice().sort((a,b)=>b.y-a.y||a.id-b.id)){
   if(p.y<badgeH+2||p.x<badgeW/2||p.x>view.w-badgeW/2)continue;
   if(drawn.some(q=>Math.abs(q.x-p.x)<badgeW+3&&Math.abs(q.y-p.y)<badgeH+3))continue;
   const sprite=capacityMoodSprite(p.kind,p.missing);if(sprite){c.drawImage(sprite,p.x-badgeW/2,p.y-badgeH-1,badgeW,badgeH);drawn.push(p);}
  }
  if(!drawn.length)clearCapacityMoodLayer();
 }

function drawCarIndicators2D(){
 canvasCarMarkerHits=[];
 const add=(pose,v,cid,buildingId=null)=>{
  if(!pose)return;const p=screen(pose.x,pose.y,(pose.altitude||0)*6.5);if(p[0]<-15||p[0]>view.w+15||p[1]<-20||p[1]>view.h+20)return;
  const focus=v?selected?.kind==='vehicle'&&selected.id===v.id:selected?.kind==='parked'&&selected.id===cid;
  if(focus){ctx.save();ctx.translate(...p);ctx.rotate(pose.angle);ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;ctx.strokeRect(-6*cam.z,-3.5*cam.z,12*cam.z,7*cam.z);ctx.restore();}
  if(!carStatusDiamondsVisible||state.citizens.get(v?.citizenId??cid)?.tourist)return;
  const emoji=CAR_STATUS_EMOJI[vehicleTimeliness(v)];if(!emoji)return;
  const size=Math.min(18,Math.max(12,cam.z*12)),x=p[0],y=p[1]-5*cam.z-size*.5-3;
  ctx.save();ctx.font=size+'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(emoji,x,y);ctx.restore();
  canvasCarMarkerHits.push({x,y,selection:v?{kind:'vehicle',id:v.id,citizenId:v.citizenId}:{kind:'parked',id:cid,buildingId}});
 };
 for(const v of state.vehicles.values())if(['driving','stuck','parking_in','parking_out','air_lift','air_cruise','air_land','warp_charge'].includes(v.phase)||v.phase==='departing'&&v.lotPath)add(visualVehiclePosition(v),v,v.citizenId);
 for(const b of state.buildings.values())for(const cid of b.parked)if(!parkingIsMoving(cid)){const index=b.parkingSlots.indexOf(cid);if(index>=0)add(parkingSlotPose(b,index),state.vehicles.get(state.citizens.get(cid)?.vehicleId),cid,b.id);}
}
// Read-only overlay: sample the same lane plan used by vehicle movement.
const trackingSamples=new WeakMap();
function trackingRoute(v){
 if(v?.airFrom&&v?.airTo){
  const at=visualVehiclePosition(v)||v.airFrom;
  return [at,v.airTo];
 }
 if(!v?.path?.length||missingRoute(v))return [];
 const lot=[];
 if(v.lotPath){
  const total=lotPathLength(v.lotPath),start=v.lotDistance||0;
  for(let d=start;d<total;d+=.14)lot.push(lotPathPose(v.lotPath,d));lot.push(lotPathPose(v.lotPath,total));
  if(v.phase==='parking_in')return lot;
 }
 const plan=motionPlan(v),start=motionDistance(v,plan),pose=visualVehiclePosition(v);if(!pose)return lot;
 let samples=trackingSamples.get(plan);
 if(!samples){samples=[];for(let s=0;s<plan.total;s+=.4)samples.push({s,...positionOnMotion(plan,s)});samples.push({s:plan.total,...positionOnMotion(plan,plan.total)});trackingSamples.set(plan,samples);}
 if(lot.length)return [...lot,positionOnMotion(plan,0),...samples.filter(p=>p.s>0)];
 if(v.phase==='departing')return samples;
 const planned=positionOnMotion(plan,start);if(v.phase==='stuck'&&Math.hypot(pose.x-planned.x,pose.y-planned.y)>.25)return [];
 return [pose,...samples.filter(p=>p.s>start+1e-6)];
}
function trackingDestination(v){const b=state.buildings.get(v.toId);return b?`${CATALOG[b.key].name} #${b.id}`:v.kind==='pass'?'ทางออกเมือง':'ปลายทาง';}
let trackingLayer=null,trackingNodes=new Map(),trackingAt=-Infinity;
function updateTrackingOverlay(){
 const focusedVehicle=selectedCarVehicle()||state.vehicles.get(follow),enabled=tool==='tracking'||!!focusedVehicle;
 if(trackingLayer)trackingLayer.style.display=enabled?'block':'none';
 if(!enabled){trackingAt=-Infinity;return;}
 const now=performance.now();if(now-trackingAt<100)return;trackingAt=now;
 const ns='http://www.w3.org/2000/svg';
 if(!trackingLayer){trackingLayer=document.createElementNS(ns,'svg');trackingLayer.setAttribute('aria-hidden','true');Object.assign(trackingLayer.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'0',overflow:'hidden'});canvas.insertAdjacentElement('afterend',trackingLayer);}
 const visible=new Set(),project=p=>screen(p.x-(renderer3d?.5:0),p.y-(renderer3d?.5:0));
 for(const v of state.vehicles.values()){
  const focused=focusedVehicle?.id===v.id;
  if(!focused&&tool!=='tracking'||!focused&&!['driving','stuck'].includes(v.phase))continue;
  visible.add(v.id);let item=trackingNodes.get(v.id);
  if(!item){
   const group=document.createElementNS(ns,'g'),path=document.createElementNS(ns,'polyline');path.setAttribute('fill','none');path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');group.append(path);trackingLayer.appendChild(group);item={group,path,ends:[]};trackingNodes.set(v.id,item);
   for(let n=0;n<2;n++){
    const circle=document.createElementNS(ns,'circle'),label=document.createElementNS(ns,'text');circle.setAttribute('r','3');circle.setAttribute('stroke','#ffffff');circle.setAttribute('stroke-width','1');
    Object.assign(label.style,{fontSize:'10px',fontFamily:'Noto Sans Thai, Tahoma, sans-serif',paintOrder:'stroke',stroke:'#29443a',strokeWidth:'2.5px',fill:'#ffffff'});group.append(circle,label);item.ends.push({circle,label});
   }
  }
  const points=trackingRoute(v).map(project);item.path.setAttribute('points',points.map(p=>p.join(',')).join(' '));item.path.setAttribute('stroke',focused?'#ffffff':`hsl(${(v.id*137.508)%360} 95% 72%)`);item.path.setAttribute('stroke-width',focused?'2':'1.5');item.path.setAttribute('opacity',focused?'.92':'.55');
  for(let n=0;n<2;n++){
   const endpoint=focused?trackingEndpoint(v,n===0):null,parts=item.ends[n];parts.circle.style.display=parts.label.style.display=endpoint?'':'none';if(!endpoint)continue;
   const p=project(endpoint.point),right=p[0]>view.w*.72;parts.circle.setAttribute('cx',p[0]);parts.circle.setAttribute('cy',p[1]);parts.circle.setAttribute('fill',n?'#75cfa5':'#bac8c2');
   parts.label.setAttribute('x',p[0]+(right?-7:7));parts.label.setAttribute('y',p[1]-7);parts.label.setAttribute('text-anchor',right?'end':'start');parts.label.textContent=(n?'ปลายทาง · ':'ต้นทาง · ')+endpoint.name;
  }
  if(focused)trackingLayer.appendChild(item.group);
 }
 for(const [id,item]of trackingNodes)if(!visible.has(id)){item.group.remove();trackingNodes.delete(id);}
}

function buildingTraffic(b,incoming=null){
 const t=CATALOG[b.key];let approaching=0,inside=0;
 if(incoming){const count=incoming.get(b.id);if(typeof count==='number')approaching=count;else if(count){approaching=count.approaching;inside=count.inside;}}
 else for(const v of state.vehicles.values())if(v.toId===b.id){if(v.arrivedAt!=null){if(!b.parked.has(v.citizenId))inside++;}else approaching++;}
 return{name:t.name,approaching,parked:b.parked.size,arrived:b.parked.size+inside,max:t.beds||t.residents||t.jobs+t.service};
}
function buildingGaugeMetrics(b,approaching){
 const t=CATALOG[b.key];
 const used=t.service?b.visitors.size:t.residents?b.residents.size:b.workers.size;
 return serviceGaugeMetrics({traveling:approaching,used,capacity:t.service||t.residents||t.jobs});
}
let placeLabelLayer=null,placeLabelState=null,placeLabels=new Map(),placeLabelCounts=new Map(),placeLabelAt=0,placeLabelProjectionKey=null,routeWarningMarkers=new Map(),buildingLabelsVisible=false;
const NO_ROUTE_TIMEOUT=150;
const IMMOBILE_RESPAWN_TIMEOUT=120;
function missingRoute(v){return !!v&&(!!v.departureNoRoute||v.phase==='stuck'&&v.routeMissing!==false&&!/พบเส้นทางแล้ว/.test(v.stopReason||''));}
function setRouteMissing(v,missing){if(missing){if(v.routeMissing===false||!Number.isFinite(v.routeMissingSince))v.routeMissingSince=state.time;v.routeMissing=true;}else{v.routeMissing=false;v.routeMissingSince=null;}}
// Incident gameplay: detect the stopped root, not the queue behind it.
// This is diagnostic sampling, never a second vehicle simulation loop.
const INCIDENT_STALL_MINUTES=12,INCIDENT_AUTO_RESCUE_MINUTES=120,INCIDENT_LOG_KEY='smcity-manual-incident-log-v1';
const INCIDENT_REWARD_BAHT=5000,INCIDENT_REWARD_DAILY_LIMIT=3;
let incidentCases=new Map(),incidentForVehicle=new Map(),incidentScanAt=-Infinity;
let incidentMarkerLayer=null,incidentMarkers=new Map(),incidentRenderAt=0;
function incidentPosition(v){return vehiclePosition(v);}
function incidentStoppedFor(v){return Math.max(0,state.time-(Number.isFinite(v.lastMovedAt)?v.lastMovedAt:state.time));}
// Long normal queues are not vehicle faults. Missing routes override this filter.
function incidentNormalWait(v){
 if(missingRoute(v))return false;
 const reason=String(v.stopReason||'');
 return v.phase==='gate_waiting'||v.phase==='departing'||
  /^(ไฟแดง|คิวแยก|เว้นระยะรถ|รถคันหน้าขวาง)$/.test(reason)||
  /^(รอไฟแดง|รอแยก|รอรถ|รอช่อง|รอถนน|รอทาง|รอพื้นที่|ให้รถบนถนน|กำลังเข้า|กำลังออก|อยู่ในลานจอด|พบเส้นทางแล้ว)/.test(reason);
}
function incidentBlockingVehicle(v){
 const p=v.lastPhysicalBlock;
 if(!Number.isFinite(p?.gameTime)||state.time-p.gameTime>3||p.gameTime>state.time)return null;
 const other=state.vehicles.get(p.ownerId)||null;
 return other&&starterParkingOverlapAllowed(v,other)?null:other;
}
function incidentNearby(positions,pose){const near=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
 const key=(Math.floor(pose.x/2)+dx)+','+(Math.floor(pose.y/2)+dy);
 for(const item of positions.get(key)||[])if(Math.hypot(item.pose.x-pose.x,item.pose.y-pose.y)<2.8)near.push(item);
}return near;}
function scanIncidents(force=false){
 if(!state)return;
 if(!force&&state.time-incidentScanAt<3&&incidentScanAt<=state.time)return;
 incidentScanAt=state.time;const positions=new Map(),candidates=new Map(),stopped=[];
 for(const v of state.vehicles.values()){
  if(!['driving','stuck','parking_in','parking_out','departing','gate_waiting'].includes(v.phase))continue;
  const pose=incidentPosition(v);if(!pose)continue;
  const item={v,pose,stalled:incidentStoppedFor(v)};
  const key=Math.floor(pose.x/2)+','+Math.floor(pose.y/2);
  if(!positions.has(key))positions.set(key,[]);positions.get(key).push(item);
  if(item.stalled>=INCIDENT_STALL_MINUTES)stopped.push(item);
 }
 for(const item of stopped){
  const {v,pose,stalled}=item;
  if(v.kind==='pass'&&v.phase==='gate_waiting')continue;
  const noRoute=missingRoute(v),parking=['parking_in','parking_out'].includes(v.phase)||v.phase==='departing'&&!!v.fromId;
  const near=incidentNearby(positions,pose).filter(o=>o.v.id!==v.id&&sameTrafficLayer(v,o.v));
  // A center-distance threshold treats ordinary stopped traffic as a crash.
  // Use the same oriented physical footprint that the parking movement uses.
  const overlapped=near.filter(o=>o.stalled>=INCIDENT_STALL_MINUTES&&o.v.phase!=='gate_waiting'&&!starterParkingOverlapAllowed(v,o.v,pose,o.pose)&&lotCarsOverlap(pose,o.pose,0));
  const heading={x:pose.dx??Math.cos(pose.angle||0),y:pose.dy??Math.sin(pose.angle||0)};
  const followerOf=near.find(o=>{
   if(starterParkingOverlapAllowed(v,o.v,pose,o.pose))return false;
   const dx=o.pose.x-pose.x,dy=o.pose.y-pose.y;
   return (dx*heading.x+dy*heading.y)>.30&&dx*heading.x+dy*heading.y<2.2&&Math.abs(dx*heading.y-dy*heading.x)<.60&&o.stalled>=INCIDENT_STALL_MINUTES;
  });
  // Only independent root causes count. Ordinary traffic followers are not faults.
  const physicalLeader=incidentBlockingVehicle(v);
  const blockedByLeader=physicalLeader&&physicalLeader.id!==v.id&&incidentStoppedFor(physicalLeader)>=INCIDENT_STALL_MINUTES;
  const deadlocked=mutualPhysicalDeadlock(v);
  // A road queue, red signal, or gate queue cannot become an automatically
  // rescued 'fault' merely because the physical bodies are near each other.
  if(!noRoute&&v.phase==='gate_waiting')continue;
  if(!noRoute&&v.phase==='driving'&&incidentNormalWait(v)&&!deadlocked)continue;
  // A parking root must be physically blocking another stalled car in the
  // SAME lot, not merely waiting to merge into live road traffic.
  const lotOf=car=>car.lotBuilding??car.fromId??car.toId??null;
  const parkingOverlap=parking&&overlapped.some(o=>
   ['departing','parking_in','parking_out'].includes(o.v.phase)&&
   lotOf(v)!=null&&lotOf(v)===lotOf(o.v));
  if(!noRoute&&parking&&incidentNormalWait(v)&&!parkingOverlap)continue;
  if(!noRoute&&!overlapped.length&&!deadlocked&&(followerOf||blockedByLeader||incidentNormalWait(v)))continue;
  if(!noRoute&&!overlapped.length&&stalled<INCIDENT_STALL_MINUTES)continue;
  if(!noRoute&&v.phase==='gate_waiting'&&!overlapped.length)continue;
  if(!noRoute&&/^(ไฟแดง|คิวแยก)$/.test(v.stopReason||'')&&!overlapped.length)continue;
  const related=overlapped.map(o=>o.v.id);
  if(deadlocked&&physicalLeader)related.push(physicalLeader.id);
  if(v.mergeEscapeId&&state.vehicles.has(v.mergeEscapeId)&&incidentStoppedFor(state.vehicles.get(v.mergeEscapeId))>=INCIDENT_STALL_MINUTES)related.push(v.mergeEscapeId);
  candidates.set(v.id,{id:v.id,related,reason:noRoute?'ไม่มีเส้นทาง':overlapped.length?'รถทับซ้อนหรือแย่งช่องทาง':parking?'รถค้างในลานจอด / ทางออก':'รถหยุดผิดปกติ',place:parking?'ลานจอด':'ถนน',stalled});
 }
 // Merge only directly competing cars, never a complete stopped queue.
 const nextCases=new Map(),nextByVehicle=new Map(),seen=new Set();
 for(const c of candidates.values()){
  if(seen.has(c.id))continue;
  const members=[],stack=[c.id];
  while(stack.length&&members.length<8){const id=stack.pop();if(seen.has(id)||!state.vehicles.has(id))continue;
   seen.add(id);members.push(id);
   const entry=candidates.get(id);
   for(const linked of entry?.related||[])if(candidates.has(linked)&&!seen.has(linked))stack.push(linked);
  }
  if(!members.length)continue;members.sort((a,b)=>a-b);
  const root=members[0],entry=candidates.get(root)||c;
  const incident={id:root,vehicles:members,reason:entry.reason,place:entry.place,stalled:Math.max(...members.map(i=>incidentStoppedFor(state.vehicles.get(i))))};
  nextCases.set(root,incident);for(const id of members)nextByVehicle.set(id,incident);
 }
 incidentCases=nextCases;incidentForVehicle=nextByVehicle;
}
function incidentSummaryVehicle(v){
 if(!v)return null;const pose=incidentPosition(v);
 return{id:v.id,citizenId:v.citizenId??null,phase:v.phase,kind:v.kind,fromId:v.fromId??null,toId:v.toId??null,
  lotBuilding:v.lotBuilding??null,lotDistance:v.lotDistance??null,wait:v.wait??0,stalledMinutes:incidentStoppedFor(v),reason:v.stopReason||'',
  pose:pose?{x:+pose.x.toFixed(3),y:+pose.y.toFixed(3),angle:pose.angle??0}:null,
  node:v.path?.[v.pos]??null,lane:v.lane??null,path:(v.path||[]).slice(0,160),position:v.pos??0};
}
function incidentReservations(ids){const set=new Set(ids),found=[];
 for(const [key,record]of state.reservations){
  const passes=record.passes||[record];if(!passes.some(p=>set.has(p.id)))continue;
  found.push({key,owners:passes.map(p=>({id:p.id,until:p.until??null}))});if(found.length>=30)break;
 }return found;
}
// Grouped overlapping stopped cars are presented as an accident; other blocked cars as breakdowns.
function incidentEventType(incident){
 const cars=incident.vehicles.map(id=>state.vehicles.get(id)).filter(Boolean);
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
  const a=incidentPosition(cars[i]),b=incidentPosition(cars[j]);
  if(sameTrafficLayer(cars[i],cars[j])&&a&&b&&!starterParkingOverlapAllowed(cars[i],cars[j],a,b)&&lotCarsOverlap(a,b,.025))return 'collision';
 }
 return 'breakdown';
}
function incidentRescueVehicle(incident){
 if(!incident)return null;
 return incident.vehicles.map(id=>state.vehicles.get(id)).filter(Boolean).sort((a,b)=>
  Number(missingRoute(b))-Number(missingRoute(a))||
  incidentStoppedFor(b)-incidentStoppedFor(a)||b.id-a.id)[0]||null;
}
// On releasing a root blocker, its legitimate queue must get a fresh chance
// to move before it can be diagnosed as a separate new incident.
function incidentQueueFollowers(root){
 const origin=incidentPosition(root);if(!origin)return [];
 const candidates=[];
 for(const v of state.vehicles.values()){
  if(v.id===root.id||missingRoute(v)||!sameTrafficLayer(root,v))continue;
  if(incidentStoppedFor(v)<INCIDENT_STALL_MINUTES)continue;
  const pose=incidentPosition(v);if(pose)candidates.push({v,pose});
 }
 const frontier=[{v:root,pose:origin}],seen=new Set([root.id]),result=[];
 for(let i=0;i<frontier.length&&result.length<64;i++){
  const lead=frontier[i];
  for(const item of candidates){
   if(seen.has(item.v.id)||starterParkingOverlapAllowed(lead.v,item.v,lead.pose,item.pose))continue;
   const direction={x:item.pose.dx??Math.cos(item.pose.angle||0),y:item.pose.dy??Math.sin(item.pose.angle||0)};
   const dx=lead.pose.x-item.pose.x,dy=lead.pose.y-item.pose.y;
   const along=dx*direction.x+dy*direction.y;
   const across=Math.abs(dx*direction.y-dy*direction.x);
   if(incidentBlockingVehicle(item.v)?.id!==lead.v.id&&!(along>.25&&along<2.5&&across<.65))continue;
   seen.add(item.v.id);frontier.push(item);result.push(item.v);
  }
 }
 return result;
}
function incidentRewardStatus(){
 const day=Math.floor(state.time/1440),prev=state.incidentRewards||{};
 const count=prev.day===day?Math.min(INCIDENT_REWARD_DAILY_LIMIT,Math.max(0,Math.floor(prev.count||0))):0;
 return {day,count,available:count<INCIDENT_REWARD_DAILY_LIMIT};
}
function openTrafficIncident(vehicleId){
 scanIncidents(true);
 const incident=incidentForVehicle.get(vehicleId);
 if(!incident){toast('เหตุการณ์นี้สิ้นสุดแล้วค่ะ');return false;}
 const crash=incidentEventType(incident)==='collision',reward=incidentRewardStatus();
 const title=crash?'💥 รถชน!':'🚨 รถเสีย!';
 const detail=crash?'เกิดเหตุรถชนหรือทับซ้อน กีดขวางการจราจร ต้องการส่งเจ้าหน้าที่เข้าช่วยเหลือหรือไม่?':'พบรถหยุดนิ่งผิดปกติกีดขวางการจราจร ต้องการส่งเจ้าหน้าที่เข้าช่วยเหลือหรือไม่?';
 const award=reward.available?'ช่วยเหลือ +'+money(INCIDENT_REWARD_BAHT):'ช่วยเหลือ (ไม่มีเงินรางวัล)';
 const note=reward.available?'<p>เงินสนับสนุนการช่วยเหลือ <b>+'+money(INCIDENT_REWARD_BAHT)+'</b> · เหลือสิทธิ์ '+(INCIDENT_REWARD_DAILY_LIMIT-reward.count)+' เหตุการณ์วันนี้</p>':'<p>วันนี้รับเงินสนับสนุนครบ '+INCIDENT_REWARD_DAILY_LIMIT+' เหตุการณ์แล้ว แต่ยังส่งเจ้าหน้าที่ช่วยเหลือได้ค่ะ</p>';
 modal('<span class="eyebrow">TRAFFIC EMERGENCY</span><h2>'+title+'</h2><p>'+detail+'</p><p>บริเวณ: '+escapeSaveText(incident.place)+' · รถเกี่ยวข้อง '+incident.vehicles.length+' คัน · ช่วยเหลือรถต้นเหตุ 1 คัน</p>'+note+'<div class="actions"><button class="primary" id="incidentHelpBtn">'+award+'</button><button id="incidentIgnoreBtn">นิ่งเฉย</button></div>');
 $('incidentHelpBtn').onclick=()=>{
  $('incidentHelpBtn').disabled=true;
  if(resolveIncident(vehicleId))closeModal();
  else{closeModal();toast('เหตุการณ์เปลี่ยนไปแล้ว ตรวจสอบรถอีกครั้งค่ะ');}
 };
 $('incidentIgnoreBtn').onclick=closeModal;
 return true;
}
let incidentLogMemory=null;
function manualIncidentLogs(){
 if(incidentLogMemory===null){try{const value=JSON.parse(localStorage.getItem(INCIDENT_LOG_KEY)||'[]');incidentLogMemory=Array.isArray(value)?value:[];}catch{incidentLogMemory=[];}}
 return incidentLogMemory.map(e=>({...e}));
}
function saveManualIncidentCache(list){
 // Keep the upload queue alive even when browser storage is full or blocked.
 incidentLogMemory=list.slice(0,80).map(e=>({...e}));
 try{localStorage.setItem(INCIDENT_LOG_KEY,JSON.stringify(incidentLogMemory));return true;}catch{return false;}
}
function normalizeManualIncidentLogs(){
 const logs=manualIncidentLogs();let changed=false;
 for(const entry of logs)if(!entry.eventId){entry.eventId=crypto.randomUUID();changed=true;}
 if(changed)saveManualIncidentCache(logs);
 return logs;
}
function markIncidentLocal(eventId,patch){
 const logs=manualIncidentLogs(),entry=logs.find(e=>e.eventId===eventId);
 if(entry){Object.assign(entry,patch);saveManualIncidentCache(logs);}
}
let incidentCloudSyncing=null;
function syncManualIncidentLogs(){
 const account=window.SMGameAccount,user=account?.user;
 if(incidentCloudSyncing)return incidentCloudSyncing;
 if(!user||typeof account.saveIncidentLog!=='function')return Promise.resolve(false);
 incidentCloudSyncing=Promise.resolve().then(async()=>{
 try{
  for(let i=0;i<80;i++){
   if(account.user?.id!==user.id)break;
   const entry=normalizeManualIncidentLogs().slice().reverse().find(e=>!e.cloudSyncedFor&&(!e.userId||e.userId===user.id));
   if(!entry)break;
   markIncidentLocal(entry.eventId,{userId:user.id});
   await account.saveIncidentLog({...entry,userId:user.id});
   markIncidentLocal(entry.eventId,{cloudSyncedFor:user.id});
  }
 }catch(error){console.warn('SMCITY incident log cloud sync:',error);}
 finally{incidentCloudSyncing=null;}
 });
 return incidentCloudSyncing;
}
function writeManualIncidentLog(entry){
 try{
  entry.eventId=crypto.randomUUID();
  entry.userId=window.SMGameAccount?.user?.id||null;
  const list=normalizeManualIncidentLogs();list.unshift(entry);
  const saved=saveManualIncidentCache(list);
  if(entry.userId)void syncManualIncidentLogs();
  return saved;
 }catch(error){console.warn('Local incident log:',error);return false;}
}
function resolveIncident(id,automatic=false){
 scanIncidents(true);const found=incidentForVehicle.get(id);
 if(!found)return false;
 // One intervention per incident, even if a physical overlap involves two cars.
 const root=incidentRescueVehicle(found);
 if(!root)return false;
 const ids=[root.id],queueFollowers=incidentQueueFollowers(root);
 const before=ids.map(cid=>incidentSummaryVehicle(state.vehicles.get(cid)));
 const reservations=incidentReservations(ids),outcomes=[],eventType=incidentEventType(found);
 // Clear only the incident's own reservations and vehicles. Following traffic is untouched.
 for(const cid of ids){const v=state.vehicles.get(cid);if(!v)continue;
  const initial=v.phase;let method='ยกรถต้นเหตุออก';
  // A found forward route is only accepted when there is physical clearance NOW.
  if(initial==='stuck'){
   if(recoverVehicle(v,true)&&v.phase==='driving'&&!missingRoute(v)){
    const plan=motionPlan(v),d=motionDistance(v,plan),probe=physicalTrafficLimit(v,plan,d,.12);
    const pos=incidentPosition(v),physicalConflict=pos&&[...state.vehicles.values()].some(other=>{
     if(other.id===v.id||!sameTrafficLayer(v,other)||other.phase==='gate_waiting'||other.phase==='departing'&&!other.lotPath)return false;
     const p=incidentPosition(other);return p&&Math.hypot(pos.x-p.x,pos.y-p.y)<.72&&lotCarsOverlap(pos,p,.015);
    });
    if((probe===Infinity||probe>d+.08)&&!physicalConflict){method='เปลี่ยนเส้นทางและออกตัว';v.lastMovedAt=state.time;}
   }
  }
  // End the blocked trip if a safe reroute is impossible.
  if(method!=='เปลี่ยนเส้นทางและออกตัว'){
   if(respawnVehicle(v,'incident_recovery'))method='กู้รถ · ย้ายกลับประตูเมืองโดยคงภารกิจ';
   else towVehicle(cid,true);
  }
  outcomes.push({id:cid,method,remaining:state.vehicles.has(cid)});
 }
 // These cars waited because of this root, not because they were broken.
 // Clear only the diagnostic inactivity clock, never position/route/mission.
 for(const follower of queueFollowers)if(state.vehicles.has(follower.id)&&!missingRoute(follower)){
  follower.lastMovedAt=state.time;follower.wait=0;
 }
 // Clear any root that still has a detected issue; do not pay for a failed intervention.
 scanIncidents(true);
 for(const cid of ids)if(incidentForVehicle.has(cid)&&towVehicle(cid,true)){
  const outcome=outcomes.find(o=>o.id===cid);
  if(outcome){outcome.method='ยกรถต้นเหตุออก (ตรวจซ้ำ)';outcome.remaining=false;}
 }
 scanIncidents(true);
 if(ids.some(cid=>incidentForVehicle.has(cid))){toast('เหตุการณ์ยังไม่สิ้นสุดค่ะ');return false;}
 const reward=incidentRewardStatus(),awarded=!automatic&&reward.available?INCIDENT_REWARD_BAHT*incomeFactor():0;
 if(awarded){state.money+=awarded;missionMoney('incidentReward',awarded);state.incidentRewards={day:reward.day,count:reward.count+1};}
 const entry={format:'SMCITY-manual-incident',version:2,at:new Date().toISOString(),city:state.city,gameTime:state.time,
  eventType,automatic,award:awarded,reason:found.reason,place:found.place,vehicles:before,reservationsBefore:reservations,
  outcomes,reservationsAfter:incidentReservations(ids)};
 writeManualIncidentLog(entry);
 if(!automatic){
  selected=null;$('inspector').classList.add('hidden');updateUI();
  toast((eventType==='collision'?'รถชน':'รถเสีย')+' · ช่วยเหลือสำเร็จ '+ids.length+' คัน'+(awarded?' · ได้รับ '+money(awarded):reward.available?' · ไม่มีเงินรางวัล':' · ครบโควตารางวัลวันนี้แล้ว'));
 }
 return true;
}
function exportManualIncidentLogs(logs=normalizeManualIncidentLogs()){
 const payload={format:'SMCITY-manual-incidents',version:2,exportedAt:new Date().toISOString(),events:logs};
 const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='SMCITY-manual-incidents-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function incidentLogListMarkup(logs){
 return logs.slice(0,50).map((e,i)=>'<div style="padding:9px 0;border-bottom:1px solid #dce4de"><strong>#'+(logs.length-i)+' · '+(e.eventType==='collision'?'รถชน':e.eventType==='breakdown'?'รถเสีย':escapeSaveText(e.place||'เหตุจราจร'))+'</strong><p>'+escapeSaveText(e.reason||'')+' · '+(e.vehicles?.length||0)+' คัน · วันที่ '+escapeSaveText(new Date(e.at).toLocaleString('th-TH'))+' · เงินช่วยเหลือ '+money(e.award||0)+'</p><details><summary>รายละเอียดการระงับเหตุ</summary><p>'+escapeSaveText((e.outcomes||[]).map(x=>'รถ #'+x.id+': '+x.method).join(' · '))+'</p></details></div>').join('');
}
function openManualIncidentLog(){
 const account=window.SMGameAccount,user=account?.user,userId=user?.id;
 const local=normalizeManualIncidentLogs().filter(e=>!e.userId||e.userId===userId);
 let displayed=local;
 const status=user?'กำลังเชื่อม Supabase…':'กำลังเล่นแบบผู้เยี่ยมชม: Log จะเก็บในเครื่องและซิงก์เมื่อเข้าสู่ระบบ';
 modal('<span class="eyebrow">TRAFFIC INCIDENT LOG</span><h2>ดู Log รายงาน</h2><p>บันทึกเฉพาะเหตุที่ผู้เล่นกดช่วยเหลือ ไม่รวมเหตุที่ระบบแก้อัตโนมัติ</p><p id="incidentCloudStatus">'+status+'</p><p><b id="incidentLogCount">ระงับแล้ว '+local.length+' เหตุการณ์</b></p><div id="incidentLogRows">'+(incidentLogListMarkup(local)||'<p>ยังไม่มีประวัติการช่วยเหลือค่ะ</p>')+'</div><div class="actions"><button class="primary" id="downloadIncidentLogs">ส่งออก JSON</button><button id="syncIncidentLogsBtn" '+(user?'':'hidden')+'>ซิงก์ Supabase</button><button id="closeIncidentLogs">กลับไปเล่น</button></div>');
 const active=()=>$('dialog').open&&!!$('incidentLogRows');
 const render=(logs,message)=>{
  if(!active())return;
  displayed=logs;
  $('incidentCloudStatus').textContent=message;
  $('incidentLogCount').textContent='ระงับแล้ว '+logs.length+' เหตุการณ์';
  $('incidentLogRows').innerHTML=incidentLogListMarkup(logs)||'<p>ยังไม่มีประวัติการช่วยเหลือค่ะ</p>';
 };
 $('downloadIncidentLogs').onclick=()=>exportManualIncidentLogs(displayed);
 $('closeIncidentLogs').onclick=closeModal;
 async function loadCloud(){
  if(!userId||!account?.listIncidentLogs)return;
  await syncManualIncidentLogs();
  try{
   const remote=await account.listIncidentLogs();
   if(window.SMGameAccount?.user?.id!==userId)return;
   const cloud=remote.map(r=>({...r.details,eventId:r.id,userId,cloudSyncedFor:userId}));
   const unsynced=normalizeManualIncidentLogs().filter(e=>(!e.userId||e.userId===userId)&&e.cloudSyncedFor!==userId);
   const seen=new Set(),combined=[];
   for(const entry of [...cloud,...unsynced].sort((a,b)=>Date.parse(b.at||0)-Date.parse(a.at||0))){
    if(entry.eventId&&seen.has(entry.eventId))continue;
    if(entry.eventId)seen.add(entry.eventId);
    combined.push(entry);
   }
   const pending=unsynced.length;
   render(combined.slice(0,80),'Supabase · '+remote.length+' รายการ'+(pending?' · รอซิงก์ '+pending+' รายการ':' · ซิงก์แล้ว'));
  }catch(error){console.warn('SMCITY incident log cloud load:',error);render(normalizeManualIncidentLogs().filter(e=>!e.userId||e.userId===userId),'เชื่อม Supabase ไม่สำเร็จ · แสดง Log ที่อยู่ในเครื่อง');}
 }
 $('syncIncidentLogsBtn').onclick=()=>{if(active())$('incidentCloudStatus').textContent='กำลังซิงก์ Supabase…';void loadCloud();};
 if(userId)void loadCloud();
}
function updateIncidentMarkers(){
 // 5.3.1: one clickable marker per root incident, never per stopped follower.
 const now=Date.now();if(now-incidentRenderAt<150)return;incidentRenderAt=now;
 if(!incidentMarkerLayer){incidentMarkerLayer=document.createElement('div');incidentMarkerLayer.id='incidentMarkers';
  Object.assign(incidentMarkerLayer.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none',zIndex:'5'});
  canvas.insertAdjacentElement('afterend',incidentMarkerLayer);
 }
 const active=new Set();
 for(const incident of incidentCases.values()){
  const cars=incident.vehicles.map(i=>state.vehicles.get(i)).filter(Boolean);if(!cars.length)continue;
  const v=cars[0],pose=incidentPosition(v);if(!pose)continue;
  const p=screen(pose.x-(renderer3d?.5:0),pose.y-(renderer3d?.5:0),renderer3d?11:11);
  if(p[0]<16||p[0]>view.w-16||p[1]<65||p[1]>view.h-80)continue;
  active.add(incident.id);let marker=incidentMarkers.get(incident.id);
  if(!marker){marker=document.createElement('button');marker.type='button';marker.className='traffic-incident-marker';marker.textContent=incidentEventType(incident)==='collision'?'💥':'🚨';
   Object.assign(marker.style,{position:'absolute',transform:'translate(-50%,-100%)',width:'26px',height:'26px',display:'grid',placeItems:'center',borderRadius:'50%',background:'#de4349',border:'2px solid white',color:'white',font:'bold 16px/1 Arial,sans-serif',boxShadow:'0 2px 7px #7a1720aa',pointerEvents:'auto',padding:'0',zIndex:'5'});
   marker.onclick=()=>{const entry=incidentCases.get(Number(marker.dataset.incidentId));if(entry)openTrafficIncident(entry.vehicles[0]);};
   incidentMarkerLayer.append(marker);incidentMarkers.set(incident.id,marker);
  }
  marker.dataset.incidentId=incident.id;marker.textContent=incidentEventType(incident)==='collision'?'💥':'🚨';marker.title='แจ้งเหตุจราจร · รถต้นเหตุ '+incident.vehicles.length+' คัน · กดช่วยเหลือ';marker.setAttribute('aria-label',marker.title);
  marker.style.left=p[0]+'px';marker.style.top=p[1]+'px';
 }
 for(const [id,marker]of incidentMarkers)if(!active.has(id)){marker.remove();incidentMarkers.delete(id);}
}

function routeWarningPosition(v){
 if(v.phase==='stuck'){const p=vehiclePosition(v);return p?renderer3d?screen(p.x-.5,p.y-.5,18):screen(p.x,p.y,12):null;}
 if(!v.departureNoRoute)return null;
 if(v.fromId==null&&state.gates.includes(v.fromGate)){const [x,y]=xy(v.fromGate);return renderer3d?screen(x,y,18):screen(x+.5,y+.5,12);}
 const b=state.buildings.get(v.fromId),c=state.citizens.get(v.citizenId);if(!b||!c||!b.parked.has(c.id))return null;
 const n=[...b.parked].indexOf(c.id),s=CATALOG[b.key].size;
 if(renderer3d)return n<s-1?screen(b.x+.54+n*.53,b.y+s-.28,18):null;
 return n<Math.min(b.parked.size,Math.floor(s*2))?screen(b.x+.38+(n%Math.floor(s))*.62,b.y+s-.3-Math.floor(n/s)*.4,12):null;
}
// Detect unfinished joins from the live road graph, independent of building labels.
let roadJoinWarnings=null,roadJoinLayer=null;
function findRoadJoinWarnings(roads,gates,layoutFor=junctionDetails){
 const gateNodes=new Set(gates),hiddenEnds=new Set(),points=[],ends=turnaroundEnds(roads===state.roads?state:{roads,gates,version:0},layoutFor);
 for(const [node,road] of roads){
  if(road.links.size<3)continue;
  for(const [a,b] of layoutFor(node).hiddenEdges){
   if(roads.get(a)?.links.size===1)hiddenEnds.add(a);
   if(roads.get(b)?.links.size===1)hiddenEnds.add(b);
  }
 }
 for(const [node,road] of roads){
  if(road.main||gateNodes.has(node)||hiddenEnds.has(node)||road.links.size>1||ends.has(node))continue;
  const [neighbor]=road.links;
  if(neighbor!==undefined&&(roads.get(neighbor)?.links.size??0)>=3){
   const port=layoutFor(neighbor).ports.find(p=>p.node===node);
   if(port&&distance(neighbor,node)<=port.extent)continue;
  }
  points.push(xy(node));
 }
 return points;
}
let roadJoinCamMemo={},routeWarnCamMemo={},routeWarnScanAt=0,routeWarnCache=[],placeLabelCamMemo={};
function updateRoadJoinWarnings(){
 if(typeof document.createElement!=='function')return;
 const graphChanged=!roadJoinWarnings||roadJoinWarnings.state!==state||roadJoinWarnings.version!==state.version;
 if(graphChanged){
  const points=findRoadJoinWarnings(state.roads,state.gates);
  roadJoinWarnings={state,version:state.version,points};
  if(!roadJoinLayer&&points.length){
   roadJoinLayer=document.createElement('div');
   Object.assign(roadJoinLayer.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'});
   canvas.insertAdjacentElement('afterend',roadJoinLayer);
  }
  if(roadJoinLayer)roadJoinLayer.replaceChildren(...points.map(()=>{
   const sign=document.createElement('div');
   sign.textContent='⚠ ถนนยังไม่เชื่อม';
   Object.assign(sign.style,{position:'absolute',transform:'translate(-50%,-100%)',whiteSpace:'nowrap',padding:'4px 7px',borderRadius:'7px',background:'#552716',border:'1px solid #ffad65',color:'#fff3d9',font:'bold 11px/1.4 Tahoma,sans-serif',boxShadow:'0 2px 6px #0006'});
   return sign;
  }));
  roadJoinCamMemo={};
 }
 if(!roadJoinLayer||!roadJoinWarnings.points.length)return;
 if(!graphChanged&&sameCameraView(roadJoinCamMemo))return;
 roadJoinWarnings.points.forEach(([x,y],i)=>{
  const [sx,sy]=screen(x,y,18),sign=roadJoinLayer.children[i];
  const hide=sx<30||sx>view.w-30||sy<55||sy>view.h-85;
  if(sign._hidden!==hide){sign.hidden=hide;sign._hidden=hide;}
  if(hide)return;
  const lx=Math.round(sx)+'px',ty=Math.round(sy)+'px';
  if(sign._left!==lx){sign.style.left=lx;sign._left=lx;}
  if(sign._top!==ty){sign.style.top=ty;sign._top=ty;}
 });
}
function updateRouteWarnings(){
 if(!placeLabelLayer)return;
 const now=performance.now(),camMoved=!sameCameraView(routeWarnCamMemo);
 let scanned=false;
 if(now-routeWarnScanAt>=200){
  routeWarnScanAt=now;routeWarnCache=[];scanned=true;
  for(const v of state.vehicles.values())if(missingRoute(v))routeWarnCache.push(v);
 }
 if(!routeWarnCache.length&&!routeWarningMarkers.size)return;
 if(!camMoved&&!scanned)return;
 const visible=new Set();
 for(const v of routeWarnCache){
  if(!state.vehicles.has(v.id)||!missingRoute(v))continue;
  const p=routeWarningPosition(v);if(!p||p[0]<12||p[0]>view.w-12||p[1]<72||p[1]>view.h-100)continue;
  visible.add(v.id);let marker=routeWarningMarkers.get(v.id);
  if(!marker){marker=document.createElement('div');marker.textContent='!';marker.setAttribute('aria-label','รถ #'+v.id+' ไม่มีเส้นทาง');Object.assign(marker.style,{position:'absolute',transform:'translate(-50%,-100%)',width:'19px',height:'19px',display:'grid',placeItems:'center',borderRadius:'50%',background:'#df3543',border:'2px solid #fff',color:'#fff',font:'bold 12px/1 Arial,sans-serif',boxShadow:'0 2px 7px #5c172199',pointerEvents:'none'});placeLabelLayer.append(marker);routeWarningMarkers.set(v.id,marker);}
  const lx=Math.round(p[0])+'px',ty=Math.round(p[1])+'px';
  if(marker._left!==lx){marker.style.left=lx;marker._left=lx;}
  if(marker._top!==ty){marker.style.top=ty;marker._top=ty;}
 }
 for(const [id,marker]of routeWarningMarkers)if(!visible.has(id)){marker.remove();routeWarningMarkers.delete(id);}
}
function updatePlaceLabels(){
 if(!buildingLabelsVisible)return;
 if(typeof document.createElement!=='function')return;
 if(!placeLabelLayer){placeLabelLayer=document.createElement('div');placeLabelLayer.id='buildingLabels';placeLabelLayer.setAttribute('aria-label','สถานที่และจำนวนรถที่กำลังมา');Object.assign(placeLabelLayer.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden'});canvas.insertAdjacentElement('afterend',placeLabelLayer);}
 if(placeLabelState!==state){placeLabelLayer.replaceChildren();placeLabels.clear();routeWarningMarkers.clear();placeLabelState=state;placeLabelAt=0;placeLabelProjectionKey=null;placeLabelCamMemo={};}
 const bVer=state.buildingVisualVersion||0,bSize=state.buildings.size,bSig=bVer*100000+bSize;
 const project=!sameCameraView(placeLabelCamMemo)||placeLabelProjectionKey!==bSig||placeLabels.size!==bSize;
 const now=Date.now(),refresh=now-placeLabelAt>300||placeLabels.size!==bSize;
 if(!project&&!refresh)return;
 if(refresh){placeLabelCounts=new Map();for(const v of state.vehicles.values())if(v.toId!=null){const count=placeLabelCounts.get(v.toId)||{approaching:0,inside:0};if(v.arrivedAt!=null){if(!state.buildings.get(v.toId)?.parked.has(v.citizenId))count.inside++;}else count.approaching++;placeLabelCounts.set(v.toId,count);}placeLabelAt=now;}
 for(const [key,label]of placeLabels)if(!state.buildings.has(key)){label.element.remove();placeLabels.delete(key);}
 for(const b of state.buildings.values()){
  const t=CATALOG[b.key],height=renderer3d?(t.kind==='office'?t.size*1.15+.7:t.kind==='park'?.65:t.kind==='home'?t.size*.62+1.2:t.size*.55+1)*18:(t.kind==='office'?t.size*8:t.kind==='park'?6:t.kind==='home'?t.size*4+11:t.size*3.5+7);
  let label=placeLabels.get(b.id);
  if(!label){
   const element=document.createElement('div'),name=document.createElement('strong'),counts=document.createElement('span');
   element.className='place-building-label';
   Object.assign(element.style,{position:'absolute',transform:'translate(-50%,-100%)',pointerEvents:'none'});
   name.className='place-building-name';counts.className='place-building-arrivals';
   element.append(name,counts);placeLabelLayer.append(element);
   label={element,name,counts};placeLabels.set(b.id,label);
  }
  if(project||label.visible==null){
   const model=lotModel(b),p=screen(model.x+t.size/2,model.y+t.size/2,height);
   label.visible=p[0]>-40&&p[0]<view.w+40&&p[1]>65&&p[1]<view.h-95;
   if(label.element.hidden!==!label.visible)label.element.hidden=!label.visible;
   if(label.visible){
    const lx=Math.round(p[0])+'px',ty=Math.round(p[1]-4)+'px';
    if(label._left!==lx){label.element.style.left=lx;label._left=lx;}
    if(label._top!==ty){label.element.style.top=ty;label._top=ty;}
   }
  }
  if(!label.visible)continue;
  if(refresh||!label.name.textContent){
   const traffic=buildingTraffic(b,placeLabelCounts);
   if(label.name.textContent!==traffic.name)label.name.textContent=traffic.name;
   const text=traffic.approaching+' / '+traffic.arrived+' / '+traffic.max;if(label.counts.textContent!==text)label.counts.textContent=text;
   const aria=traffic.name+' กำลังมา '+traffic.approaching+' คัน ถึงอาคารแล้ว '+traffic.arrived+' คัน ความจุ '+traffic.max+' คัน';if(label.aria!==aria){label.element.setAttribute('aria-label',aria);label.aria=aria;}
  }
 }
 placeLabelProjectionKey=bSig;
}
// One contextual toolbar for buildings and cars; the details inspector opens
// only after an explicit "ดูข้อมูล" click, preventing overlapping panels.
const quickActionCache={kind:'',id:-1,label:'',parked:false,viewW:0,boxW:0,boxH:48,left:NaN,top:NaN};
function updateBuildingQuickActions(){
 const layer=$('buildingQuickActions');
 if(!layer)return;
 normalizeSelectedCar();
 const kind=selected?.kind;
 if(!['building','vehicle','parked'].includes(kind)||movingBuildingId!=null||
    $('dialog')?.open||$('memberGate')?.open||!$('inspector').classList.contains('hidden')){
  if(!layer.hidden){layer.hidden=true;quickActionCache.kind='';}
  return;
 }
 let label='',point=null;
 if(kind==='building'){
  const b=state.buildings.get(selected.id);
  if(!b||!CATALOG[b.key]){layer.hidden=true;quickActionCache.kind='';return;}
  const t=CATALOG[b.key],model=lotModel(b);
  const roof=renderer3d?(t.kind==='office'?t.size*1.15+.7:t.kind==='park'?.65:t.kind==='home'?t.size*.62+1.2:t.size*.55+1)*18:
   (t.kind==='office'?t.size*8:t.kind==='park'?6:t.kind==='home'?t.size*4+11:t.size*3.5+7);
  point=screen(model.x+t.size/2,model.y+t.size/2,roof*.60);
  label=t.name;
 }else if(kind==='vehicle'){
  const v=state.vehicles.get(selected.id),p=v&&visualVehiclePosition(v);
  if(!p){layer.hidden=true;quickActionCache.kind='';return;}
  const c=state.citizens.get(v.citizenId);
  label=c?'รถของ '+citizenName(c):'รถ #'+v.id;
  point=screen(p.x-(renderer3d?.5:0),p.y-(renderer3d?.5:0),renderer3d?1.2:0);
 }else{
  const c=state.citizens.get(selected.id),b=state.buildings.get(selected.buildingId);
  const slot=c&&b?parkingSpace(b,c.id):-1,p=slot>=0?parkingSlotPose(b,slot):null;
  if(!c||!b||!b.parked.has(c.id)||!p){layer.hidden=true;quickActionCache.kind='';return;}
  label='รถของ '+citizenName(c);
  point=screen(p.x-(renderer3d?.5:0),p.y-(renderer3d?.5:0),renderer3d?1.2:0);
 }
 if(!point||!Number.isFinite(point[0])||!Number.isFinite(point[1])||
    point[0]<-32||point[0]>view.w+32||point[1]<25||point[1]>view.h-45){
  if(!layer.hidden){layer.hidden=true;quickActionCache.kind='';}
  return;
 }
 const building=kind==='building',parked=kind==='parked';
 const needMeasure=layer.hidden||quickActionCache.kind!==kind||quickActionCache.id!==selected.id||
  quickActionCache.label!==label||quickActionCache.parked!==parked||quickActionCache.viewW!==view.w;
 if(needMeasure){
  layer.dataset.kind=kind;
  layer.dataset.selectionId=String(selected.id);
  layer.dataset.buildingId=building?String(selected.id):'';
  $('selectionQuickName').textContent=label;
  $('selectionQuickName').title=label;
  $('buildingQuickMove').hidden=!building;
  $('buildingQuickDemolish').hidden=!building;
  $('selectionQuickTow').hidden=building;
  $('selectionQuickTow').disabled=parked;
  $('selectionQuickTow').title=parked?'รถจอดอยู่ในลานแล้ว · เอารถออกใช้สำหรับรถที่กำลังเดินทาง':'เอารถออก';
  layer.hidden=false;
  quickActionCache.kind=kind;quickActionCache.id=selected.id;quickActionCache.label=label;
  quickActionCache.parked=parked;quickActionCache.viewW=view.w;
  quickActionCache.boxW=layer.offsetWidth||Math.min(building?350:240,view.w-16);
  quickActionCache.boxH=layer.offsetHeight||48;
  quickActionCache.left=NaN;quickActionCache.top=NaN;
 }
 const halfWidth=Math.min(quickActionCache.boxW/2,Math.max(0,(view.w-16)/2));
 const halfHeight=quickActionCache.boxH/2;
 const minX=Math.min(view.w/2,halfWidth+8),maxX=Math.max(minX,view.w-halfWidth-8);
 const x=Math.round(Math.min(maxX,Math.max(minX,point[0])));
 const minY=halfHeight+12,maxY=Math.max(minY,view.h-(view.w<700?112:72));
 const y=Math.round(Math.min(maxY,Math.max(minY,point[1]-(building?0:34))));
 if(quickActionCache.left!==x){layer.style.left=x+'px';quickActionCache.left=x;}
 if(quickActionCache.top!==y){layer.style.top=y+'px';quickActionCache.top=y;}
}
$('buildingQuickMove').onclick=()=>{
 const id=Number($('buildingQuickActions').dataset.buildingId);
 if(selected?.kind!=='building'||selected.id!==id||!state.buildings.has(id))return;
 beginMoveBuilding(id);
 updateBuildingQuickActions();
};
$('buildingQuickDemolish').onclick=()=>{
 const id=Number($('buildingQuickActions').dataset.buildingId);
 if(selected?.kind!=='building'||selected.id!==id||!state.buildings.has(id))return;
 demolishBuilding(state.buildings.get(id));
 updateBuildingQuickActions();
};
$('selectionQuickInfo').onclick=()=>{
 const layer=$('buildingQuickActions'),id=Number(layer.dataset.selectionId);
 if(layer.hidden||selected?.kind!==layer.dataset.kind||selected.id!==id)return;
 renderInspector();
 updateBuildingQuickActions();
};
$('selectionQuickTow').onclick=()=>{
 const layer=$('buildingQuickActions'),id=Number(layer.dataset.selectionId);
 if(layer.hidden||selected?.kind!==layer.dataset.kind||selected.id!==id)return;
 if(selected.kind==='vehicle')removeSelectedVehicle(id);
 else if(selected.kind==='parked')toast('รถคันนี้จอดอยู่ในลานแล้วค่ะ');
 updateBuildingQuickActions();
};
// Reuse the existing tow and optional bug-report flow from both the context
// toolbar and the inspector, so neither path loses diagnostic evidence.
function removeSelectedVehicle(id){
 if(selected?.kind!=='vehicle'||selected.id!==id)return false;
 const vehicle=state.vehicles.get(id),evidence=bugCaptureEnabled&&vehicle?captureTowedVehicleEvidence(vehicle):null;
 if(!towVehicle(id,false,true))return false;
 selected=null;$('inspector').classList.add('hidden');updateUI();
 if(!bugCaptureEnabled)toast('เอารถออกแล้ว · ไม่ได้เก็บหรือส่งรายงานบัค');
 else if(!evidence)toast('เอารถออกแล้ว · ยังไม่มีประวัติบัคหลังเปิดบันทึก');
 else if(typeof window.SMGameAccount?.submitVehicleBugReport!=='function')toast('เอารถออกแล้ว แต่ยังส่งรายงานไม่ได้ · ระบบรายงานไม่พร้อม');
 else{
  toast('เอารถออกแล้ว · กำลังส่งหลักฐานบัค…');
  void window.SMGameAccount.submitVehicleBugReport(evidence).then(()=>toast('ส่งรายงานรถบัคถึง Dev แล้วค่ะ')).catch(err=>{console.warn('Vehicle bug report upload failed:',err);toast('เอารถออกแล้ว แต่ส่งรายงานไม่สำเร็จ: '+(err?.message||'เชื่อมต่อไม่ได้'));});
 }
 return true;
}

// Show junction AI pins when a page session starts.
let aiPinsVisible=false;
let aiPinExpanded=null,aiPinPopover=null;
let aiPinState=null,aiPinVersion=-1,aiPinNodes=[],aiPinLast=-Infinity,aiPinCamMemo={};
let aiLastActivatedNode=null,aiLastActivatedAt=-Infinity;
const aiPinButtons=new Map();
function toggleAIPinLabels(){
 aiPinsVisible=!aiPinsVisible;
 collapseAISignalPin();
 const button=$('toggleAIPins'),label=$('toggleAIPinsText');
 if(button){
  button.classList.toggle('is-hidden',!aiPinsVisible);
  button.setAttribute('aria-pressed',String(!aiPinsVisible));
  button.setAttribute('aria-label',aiPinsVisible?'ซ่อนปุ่ม AI ที่ทางแยก':'เซ่อนปุ่ม AI ที่ทางแยก');
  button.title=aiPinsVisible?'ซ่อนป้าย AI (ยังใช้ระบบไฟแดงอัจฉริยะตามปกติ)':'แสดงปุ่ม AI ที่ทางแยก';
 }
 if(label)label.textContent=aiPinsVisible?'ปิด AI':'เปิด AI';
 const overlay=document.getElementById?.('aiJunctionOverlay');
 if(overlay)overlay.hidden=!aiPinsVisible;
 if(aiPinsVisible){aiPinLast=-Infinity;updateAISignalPins();}
}
const aiPinToggle=$('toggleAIPins');
if(aiPinToggle)aiPinToggle.onclick=toggleAIPinLabels;
function activateAISignalPin(node){
 if(!state.roads.has(node)||junction(node)<3)return false;
 const now=Date.now();
 if(aiLastActivatedNode===node&&now-aiLastActivatedAt<600)return false;
 aiLastActivatedNode=node;aiLastActivatedAt=now;
 if(aiPinExpanded===node){collapseAISignalPin();return true;}
 aiPinExpanded=node;
 updateAIPinPopover();
 return true;
}
function collapseAISignalPin(){
 aiPinExpanded=null;
 if(aiPinPopover)aiPinPopover.hidden=true;
 for(const button of aiPinButtons.values())button.setAttribute('aria-expanded','false');
}
function updateAIPinPopover(){
 const node=aiPinExpanded;
 if(node==null)return;
 const pin=aiPinButtons.get(node);
 if(!aiPinsVisible||aiPinState!==state||!pin||pin.hidden||!state.roads.has(node)||junction(node)<3){collapseAISignalPin();return;}
 if(!aiPinPopover){
  aiPinPopover=document.createElement('section');aiPinPopover.className='ai-pin-popover';aiPinPopover.id='aiPinPopover';
  aiPinPopover.setAttribute('role','region');aiPinPopover.setAttribute('aria-label','AI ทางแยก');
  aiPinPopover.addEventListener('pointerdown',e=>e.stopPropagation());
  document.getElementById('aiJunctionOverlay').appendChild(aiPinPopover);
 }
 const owned=signalSettings(node).mode==='smart';
 const content='<header><strong>AI ทางแยก</strong><button type="button" data-ai-close aria-label="หุบรายละเอียด">−</button></header>'+
 '<p>'+(owned?'ติดตั้งแล้ว · ปรับไฟตามคิวรถ':'ปรับไฟอัตโนมัติตามคิวรถ')+'</p>'+
 (owned?'':'<div class="ai-pin-price"><span>ติดตั้ง 1 แยก</span><b>'+money(AI_SIGNAL_PRICE)+'</b></div>')+
 '<button type="button" class="ai-pin-upgrade" data-ai-upgrade>'+(owned?'ดูสถานะทางแยก':'อัปเกรด AI')+'</button>'+ (owned?'<button type="button" class="ai-pin-upgrade" data-ai-detach>ถอด AI · คืน 1 โควต้า</button>':'');
 if(setUIHtml(aiPinPopover,content,aiPinPopover.dataset.node!==String(node))){
  aiPinPopover.dataset.node=String(node);
  aiPinPopover.querySelector('[data-ai-close]').onclick=()=>{collapseAISignalPin();pin.focus?.();};
  aiPinPopover.querySelector('[data-ai-upgrade]').onclick=()=>{collapseAISignalPin();openAISignalUpgrade(node);};
  const detach=aiPinPopover.querySelector('[data-ai-detach]');if(detach)detach.onclick=()=>{collapseAISignalPin();openAISignalDetach(node);};
 }
 aiPinPopover.hidden=false;
 const x=parseFloat(pin.style.left),y=parseFloat(pin.style.top);
 const width=Math.min(210,innerWidth-16),height=aiPinPopover.offsetHeight||145;
 aiPinPopover.style.width=width+'px';
 aiPinPopover.style.left=Math.max(8,Math.min(innerWidth-width-8,x-width/2))+'px';
 aiPinPopover.style.top=Math.max(8,y+height+12>innerHeight?y-height-pin.offsetHeight-16:y+12)+'px';
 for(const [id,button]of aiPinButtons)button.setAttribute('aria-expanded',String(id===node));
}
document.addEventListener?.('pointerdown',event=>{
 if(aiPinExpanded!=null&&!event.target.closest?.('.ai-junction-pin,.ai-pin-popover'))collapseAISignalPin();
},true);
document.addEventListener?.('keydown',event=>{if(event.key==='Escape')collapseAISignalPin();});
function updateAISignalPins(){
 const now=Date.now();
 let overlay=document.getElementById?.('aiJunctionOverlay');
 if(!aiPinsVisible){if(overlay)overlay.hidden=true;aiPinCamMemo={};return;}
 if(!overlay){
  if(!document.body?.appendChild||!document.createElement)return;
  overlay=document.createElement('div');overlay.id='aiJunctionOverlay';
  overlay.className='ai-junction-overlay';document.body.appendChild(overlay);
 }
 overlay.hidden=false;
 if(typeof overlay.appendChild!=='function')return;
 const topologyChanged=aiPinState!==state||aiPinVersion!==state.version;
 if(topologyChanged){
  if(aiPinState!==state)collapseAISignalPin();
  aiPinState=state;aiPinVersion=state.version;
  aiPinNodes=[...state.roads.keys()].filter(node=>junction(node)>=3);
  const validNodes=new Set(aiPinNodes);
  for(const [node,button]of aiPinButtons)if(!validNodes.has(node)||!state.roads.has(node)){button.remove();aiPinButtons.delete(node);}
  aiPinCamMemo={};
 }
 const camMoved=!sameCameraView(aiPinCamMemo);
 if(!topologyChanged&&!camMoved&&now-aiPinLast<180)return;
 aiPinLast=now;
 const visible=[];
 for(const node of aiPinNodes){
  const x=node%W,y=Math.floor(node/W);
  const p=renderer3d?renderer3d.projectCapacityAnchor(x,y,3):screen(x+.5,y+.5,0);
  if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1])||p[0]<20||p[0]>view.w-20||p[1]<36||p[1]>view.h-6)continue;
  visible.push({node,x:p[0],y:p[1]});
 }
 const shown=new Set(),size=Math.max(22,Math.min(30,22+Math.log2(Math.max(.25,cam.z))*4))+'px';
 for(const pin of visible){
  const node=pin.node,owned=signalSettings(node).mode==='smart';
  let button=aiPinButtons.get(node);
  if(!button){
   button=document.createElement('button');button.type='button';
   button.className='ai-junction-pin';button.dataset.node=String(node);
   button.setAttribute('aria-controls','aiPinPopover');button.setAttribute('aria-expanded','false');
   button.onpointerdown=event=>{
    event.stopPropagation?.();event.stopImmediatePropagation?.();
    if(event.pointerId!=null)try{button.setPointerCapture?.(event.pointerId);}catch{}
   };
   button.onpointerup=event=>{
    event.preventDefault?.();event.stopPropagation?.();event.stopImmediatePropagation?.();
    if(!button.hidden&&aiPinState===state)activateAISignalPin(node);
   };
   button.onclick=event=>{
    event.preventDefault?.();event.stopPropagation?.();event.stopImmediatePropagation?.();
    if(!button.hidden&&aiPinState===state)activateAISignalPin(node);
   };
   overlay.appendChild(button);aiPinButtons.set(node,button);
  }
  shown.add(node);button.hidden=false;
  if(button._size!==size){button.style.setProperty('--ai-pin-size',size);button._size=size;}
  button.classList.toggle('owned',owned);
  const label=owned?'AI ✓':'AI +';
  if(button.textContent!==label)button.textContent=label;
  const title=owned?'AI ติดตั้งแล้ว · แตะเพื่อกางรายละเอียด':'อัปเกรด AI ทางแยก · แตะเพื่อกางรายละเอียด';
  if(button._title!==title){button.title=title;button.setAttribute('aria-label',title);button._title=title;}
  const left=Math.round(pin.x)+'px',top=Math.round(pin.y)+'px';
  if(button._left!==left){button.style.left=left;button._left=left;}
  if(button._top!==top){button.style.top=top;button._top=top;}
 }
 for(const [node,button]of aiPinButtons)if(!shown.has(node))button.hidden=true;
 updateAIPinPopover();
}

let drawOrder2D=null;
function buildingsInDrawOrder2D(){
 const map=state.buildings,previous=drawOrder2D;
 if(previous?.map===map&&previous.items.length===map.size){
  let i=0,same=true;
  for(const b of map.values()){const item=previous.items[i++];if(item.b!==b||item.x!==b.x||item.y!==b.y){same=false;break;}}
  if(same)return previous.sorted;
 }
 const items=[],sorted=[];
 for(const b of map.values()){items.push({b,x:b.x,y:b.y});sorted.push(b);}
 sorted.sort((a,b)=>a.y-b.y||a.x-b.x);drawOrder2D={map,items,sorted};return sorted;
}
function draw(){updateMapBuyPin();updateLandscapeQuickActions();normalizeSelectedCar();const roadPreview=getRoadPreview(),placement=hover&&CATALOG[tool]?assistedBuildingPlacement(tool,hover.x,hover.y):null,visualHover=placement?{...hover,x:placement.x,y:placement.y,placement}:hover,demolitionPreview=getDemolitionPreview();
 if(activeRoadDraw()&&!$('dialog').open){const hint=roadDrawHint(tool,true,roadPreview?.error);setUIText($('hint'),hint);}
 // An invalid active road stroke warns once; mere hovering never spams a toast.
 if(drag&&!drag.pan&&ROADS[tool]&&roadPreview?.error===HOME_SIDE_CLEARANCE_ERROR&&!drag.sideGapNoticeShown){drag.sideGapNoticeShown=true;toast(HOME_SIDE_CLEARANCE_ERROR);}
 if(drag&&!drag.pan&&ROADS[tool]&&roadPreview?.error===ROAD_MIXED_BEND_ERROR&&!drag.mixedBendNoticeShown){drag.mixedBendNoticeShown=true;toast(ROAD_MIXED_BEND_ERROR);}
if(renderer3d){renderGame3D({state,cam,mapCover:mapCoverPreview(),hover:visualHover,drag,roadPreview,demolitionPreview,tool,selected,heat,debug,follow:tool==='tracking'?null:follow,CATALOG,ROADS,KINDS,junction,vehiclePosition:visualVehiclePosition,vehicleTimeliness,signalColor,checkBuilding,parking:{roadsideVisuals,buildingBounds,lotPoint,lotSlots,lotModel,parkingVisuals,parkingSlotPose,parkingIsMoving,citizenCarColor},showCarDiamonds:carStatusDiamondsVisible,planningCoverage:planningCoverageData(visualHover)});updateBuildingCapacityMood();updatePlaceLabels();updateRouteWarnings();updateRoadJoinWarnings();updateTrackingOverlay();updateIncidentMarkers();updateBuildingQuickActions();updateAISignalPins();return;}drawTerrain();drawMapCover2D(mapCoverPreview());drawPlanningCoverage2D(planningCoverageData(visualHover),'ground');drawPlantedTrees2D();drawRoads();if(roadPreview)drawRoads(roadPreview.state,roadPreview.junction.details);const bs=buildingsInDrawOrder2D();for(const b of bs)drawBuilding(b);if(!heat){drawVehicles();drawCarIndicators2D();}updateBuildingCapacityMood();updatePlaceLabels();updateRouteWarnings();updateRoadJoinWarnings();updateTrackingOverlay();updateIncidentMarkers();updateBuildingQuickActions();updateAISignalPins();
drawPlanningCoverage2D(planningCoverageData(visualHover),'highlights');
 drawDemolitionPreview2D(demolitionPreview);
if(hover&&tool!=='hand'&&!ROADS[tool]){if(CATALOG[tool])drawBuilding({key:tool,x:visualHover.x,y:visualHover.y,rotation:placement.rotation||0},true);else if(!demolitionPreview){const cells=drag?.cells||[owner(id(hover.x,hover.y))];for(const i of cells){const [x,y]=xy(i),s=screen(x,y);ctx.fillStyle=tool.startsWith('erase')?'#df7e6c99':'#fbe3989c';ctx.fillRect(s[0],s[1],T*cam.z,T*cam.z*.78);}}}
if(state.buildings.size===0){const p=screen(154,143);ctx.fillStyle='#214c3ac9';ctx.font=`500 ${Math.max(12,14*cam.z)}px 'Noto Sans Thai',Tahoma`;ctx.fillText(window.SMCityLanguage?.get()==='en'?'A new city starts with its first road':'เมืองใหม่ เริ่มจากถนนเส้นแรก',p[0],p[1]);ctx.font=`${Math.max(10,11*cam.z)}px 'Noto Sans Thai',Tahoma`;ctx.fillStyle='#3f6148';ctx.fillText(window.SMCityLanguage?.get()==='en'?'The eight-lane main road is ready · Connect a medium road':'ถนนหลัก 8 เลนพร้อมแล้ว · เลือกถนนกลางเพื่อต่อเข้าเมือง',p[0],p[1]+22*cam.z);}
}
function owner(i){return state.roads.has(i)?i:state.footprint[i]>=0?state.footprint[i]:i;}
function addNews(text){news.unshift({time:state.time,text});news=news.slice(0,15);}
// Persistent, tiny UI-only shortage reminders. No extra route, citizen or vehicle scans.
const DEMAND_NOTICE_KINDS=['home','work','shop','restaurant','mall','park','pub','casino','hotel'];
function demandNoticeState(){
 return state.demandNotices||(state.demandNotices={pending:{},acknowledged:{}});
}
function demandNoticeList(){
 const memory=demandNoticeState();
 return DEMAND_NOTICE_KINDS.filter(kind=>memory.pending[kind]).map(kind=>({kind,...memory.pending[kind]}));
}
function observeDemandNotices(rows){
 if(!Array.isArray(rows))return demandNoticeList();
 const memory=demandNoticeState();
 for(const item of rows){
  const kind=String(item?.kind||'');
  if(!DEMAND_NOTICE_KINDS.includes(kind))continue;
  const amount=Math.max(0,Math.floor(Number(item.amount)||0));
  if(!amount){delete memory.acknowledged[kind];if(memory.pending[kind])memory.pending[kind].latest=0;continue;}
  if(memory.acknowledged[kind])continue;
  const name=String(item.name||kind).slice(0,60),old=memory.pending[kind];
  if(old){old.peak=Math.max(old.peak,amount);old.latest=amount;old.name=name;}
  else memory.pending[kind]={name,peak:amount,latest:amount,at:state.time};
 }
 return demandNoticeList();
}
function clearDemandNoticeForBuild(building){
 if(!building)return;
 const memory=demandNoticeState(),kinds=[building.kind];
 if(building.jobs>0)kinds.push('work');
 for(const kind of kinds)if(memory.pending[kind]){
  delete memory.pending[kind];
  // Don't immediately re-open the same reminder while the shortage remains.
  // Once the city's unmet demand reaches zero, a future shortage can alert again.
  memory.acknowledged[kind]=true;
 }
}
function restoreDemandNotices(saved){
 const memory={pending:{},acknowledged:{}};
 if(!saved||typeof saved!=='object'||Array.isArray(saved))return memory;
 for(const kind of DEMAND_NOTICE_KINDS){
  const record=saved.pending?.[kind];
  if(record&&typeof record==='object'&&Number.isFinite(record.peak)&&record.peak>0){
   memory.pending[kind]={name:typeof record.name==='string'?record.name.slice(0,60):kind,
    peak:Math.min(100000000,Math.max(1,Math.floor(record.peak))),
    latest:Number.isFinite(record.latest)?Math.min(100000000,Math.max(0,Math.floor(record.latest))):0,
    at:Number.isFinite(record.at)?record.at:0};
  }
  if(saved.acknowledged?.[kind]===true&&!memory.pending[kind])memory.acknowledged[kind]=true;
 }
 return memory;
}
window.SMGameDemandNotices={observe:observeDemandNotices,list:demandNoticeList};

function toast(text){const notice=$('toast');notice.textContent=text;
 if(text===HOME_SIDE_CLEARANCE_ERROR)notice.classList.add('home-side-gap');
 else notice.classList.remove('home-side-gap');
 const roadSizeWarning=text===ROAD_SIZE_CONNECTION_ERROR;
 notice.classList.toggle('road-size-warning',roadSizeWarning);
 notice.classList.add('show');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>notice.classList.remove('show'),roadSizeWarning?5200:3800);}

// Counts represent unique citizens with an active unmet request, never building quotas.
function cityDemand(){
 const kinds=['shop','restaurant','mall','park','pub','casino'],rows=kinds.map(kind=>({kind,label:KINDS[kind].name,buildings:0,capacity:0,used:0,reserved:0,missing:new Set(),full:new Set(),unreachable:new Set(),retrying:new Set(),traveling:new Set(),visiting:new Set(),capacityRequests:new Set(),bookedVisitors:new Set()})),byKind=Object.fromEntries(rows.map(r=>[r.kind,r]));
 const jobs={kind:'work',label:'งาน · สำนักงาน / โรงงาน',people:new Set(),unreachable:new Set(),capacity:0,used:0,buildings:0},housing={kind:'home',label:'บ้าน',people:new Set(),incoming:new Set(),capacity:0,used:0,reserved:0,locked:0,buildings:0};
 for(const b of state.buildings.values()){const t=CATALOG[b.key];if(!t)continue;const r=byKind[t.kind];if(r){r.buildings++;r.capacity+=t.service;r.used+=b.visitors.size;r.reserved+=b.reservedService||0;for(const id of b.visitors){r.bookedVisitors.add(id);const c=state.citizens.get(id);if(c?.resident&&!c.removed)r.visiting.add(id);}}if(t.jobs){jobs.capacity+=t.jobs;jobs.used+=b.workers.size;jobs.buildings++;}if(t.residents){housing.buildings++;housing.capacity+=t.residents;housing.used+=b.residents.size;housing.reserved+=b.reservedResidents||0;housing.locked+=homeImmigrationLocks(b);}}
 // Only unreserved people with a current capacity request can contribute to
 // the compact construction deficit. A blocked trip already holds its seat.
 const capacityRequest=(r,c)=>{
  if(!r||!c||c.removed||c.movingOut||r.bookedVisitors.has(c.id))return;
  const v=state.vehicles.get(c.vehicleId),dest=state.buildings.get(v?.toId);
  if(v?.serviceReservation&&(v.serviceKind||CATALOG[dest?.key]?.kind)===r.kind)return;
  r.capacityRequests.add(c.id);
 };
 const noRoute=v=>v&&(v.departureNoRoute||v.phase==='stuck'&&/ไม่มีเส้นทาง|หาเส้นทาง|ห้ามกลับรถ|เส้นทางเดิมขาด|ถนนถูกลบ/.test(v.stopReason||''));
 for(const c of state.citizens.values()){if(c.removed)continue;const v=state.vehicles.get(c.vehicleId);
  if(c.tourist&&!c.resident){
   const step=c.itinerary?.[c.tourIndex];
   if(!v&&c.enteredAt!=null&&!c.returning&&c.tourRetries>0&&step&&step.at<=state.time&&state.time<c.tourEnd&&/เต็ม|ไม่มีอาคาร/.test(c.problem||'')&&!/ไม่มีเส้นทาง|ปิดบริการ/.test(c.problem||''))capacityRequest(byKind[step.kind],c);
  }
  if(!c.resident){if(v?.kind==='moveIn')housing.incoming.add(c.id);continue;}if(!state.buildings.has(c.homeId))housing.people.add(c.id);
  if(!c.movingOut&&c.profile.trait!==3&&!c.workId)jobs.people.add(c.id);if(v?.kind==='work'&&noRoute(v)||c.pending?.action==='work'&&!v&&(!Number.isFinite(c.pending.expires)||c.pending.expires>=state.time)&&c.workId&&/ไม่มีเส้นทาง/.test(c.problem||''))jobs.unreachable.add(c.id);
  let kind=null,blocked=false;if(v?.kind==='leisure'){kind=v.serviceKind||CATALOG[state.buildings.get(v.toId)?.key]?.kind;blocked=noRoute(v);if(!blocked&&byKind[kind])byKind[kind].traveling.add(c.id);}
  const p=c.pending,active=p&&(!Number.isFinite(p.expires)||p.expires>=state.time)&&(!Number.isFinite(p.end)||p.end>state.time);if(active&&p.action==='leisure'&&!v){kind=p.kind;blocked=/ไม่มีเส้นทาง/.test(c.problem||'');}else if(!blocked)continue;
  const r=byKind[kind];if(!r)continue;if(!r.buildings)r.missing.add(c.id);else if(blocked)r.unreachable.add(c.id);else if(r.capacity-r.used-r.reserved<=0)r.full.add(c.id);else r.retrying.add(c.id);
  if(active&&p.action==='leisure'&&!v&&!blocked&&!/ปิดบริการ|ไม่มีสถานที่เปิด/.test(c.problem||''))capacityRequest(r,c);
 }
 for(const issue of Object.values(ensurePerformance().complaints)){
  if(issue.resolvedAt!=null||!byKind[issue.kind])continue;
  const r=byKind[issue.kind],set=issue.reason==='missing'?r.missing:issue.reason==='full'?r.full:issue.reason==='route'?r.unreachable:r.retrying;
  for(const cid of issue.people)if(state.citizens.has(cid)){set.add(cid);const c=state.citizens.get(cid);if((issue.reason==='missing'||issue.reason==='full')&&c?.resident)capacityRequest(r,c);}
 }
 const count=r=>{const out={...r};for(const [key,value]of Object.entries(out))if(value instanceof Set)out[key]=value.size;return out;};
 return{services:rows.map(r=>({...count(r),waiting:new Set([...r.missing,...r.full,...r.unreachable,...r.retrying]).size,free:Math.max(0,r.capacity-r.used-r.reserved)})),jobs:{...count(jobs),free:Math.max(0,jobs.capacity-jobs.used)},housing:{...count(housing),free:Math.max(0,housing.capacity-housing.used-housing.reserved-housing.locked)}};
}
function cityAdvice(demand,stats){
 let stranded=0,blockedDepartures=0,moving=0,queued=0;
 const totalCars=state.vehicles.size;
 for(const v of state.vehicles.values()){
  if(v.phase==='stuck')stranded++;
  if(v.departureNoRoute)blockedDepartures++;
  if(v.phase==='driving'){if(v.speed>.1)moving++;if(v.wait>=24)queued++;}
 }
 const routePeople=demand.services.reduce((n,r)=>n+r.unreachable,0)+demand.jobs.unreachable,serviceWaiting=demand.services.reduce((n,r)=>n+r.waiting,0),shortages=demand.services.filter(r=>r.missing+r.full>0).sort((a,b)=>b.missing+b.full-a.missing-a.full),good=[],problems=[],next=[];
 const add=(key,text,category=null,report=false)=>{if(!next.some(a=>a.key===key))next.push({key,text,category,report});};
 if(!demand.housing.buildings)add('home','สร้างบ้านติดถนนที่มีทางเข้าออก เพื่อเริ่มรับคนย้ายเข้า','home');
 if(stranded+blockedDepartures+routePeople){problems.push('รถไม่มีเส้นทางหรือรอการกู้ '+stranded+' คัน และรอเส้นทางก่อนออก '+blockedDepartures+' คัน'+(routePeople?' · ผู้รอเดินทางไปบริการ/งาน '+routePeople+' คน':''));add('routes','ตรวจรถที่ไปต่อไม่ได้ เชื่อมถนนให้วนถึงจุดหมาย หรือลากรถที่ค้างออก',null,true);}
 if(queued){problems.push('รถ '+queued+' คันรอบนถนนอย่างน้อย 24 นาทีในเกม');if(!stranded&&!blockedDepartures)add('traffic','ตรวจคิวแยกและถนนปลายทางที่ระบายรถไม่ทัน',null,true);}
 if(demand.jobs.people){const shortage=Math.max(0,demand.jobs.people-demand.jobs.free);problems.push('ยังไม่มีงาน '+demand.jobs.people+' คน'+(demand.jobs.free?' · มีตำแหน่งว่าง '+demand.jobs.free+' ตำแหน่ง':' · ยังไม่มีตำแหน่งว่าง'));if(shortage)add('work','เพิ่มตำแหน่งงานให้คนว่างงาน '+shortage+' คน เช่น สำนักงาน โรงงาน หรือธุรกิจบริการ','work');else add('matching','มีตำแหน่งว่างอยู่แล้ว รอจับคู่งานและตรวจการเดินทางก่อนสร้างเพิ่ม',null,true);}
 for(const r of shortages){problems.push(r.label+': '+(r.missing?'ยังไม่มีบริการ ผู้รอ '+r.missing+' คน':'ความจุเต็ม ผู้รอ '+r.full+' คน'));add(r.kind,(r.missing?'เพิ่ม':'เพิ่มความจุ')+r.label+' สำหรับผู้รอ '+(r.missing+r.full)+' คน',r.kind==='shop'||r.kind==='restaurant'||r.kind==='mall'?'food':'leisure');}
 if(stats.pop&&stats.happy<70){problems.push('Performance '+Math.round(stats.happy)+'% · ระบบหยุดรับคนย้ายเข้าเมื่อPerformance ต่ำกว่า 70%');if(!shortages.length&&!routePeople&&!stranded)add('happiness','ดูปัญหาของประชาชนที่Performanceต่ำ แล้วแก้การเดินทาง งาน หรือบริการที่ยังขาด',null,true);}
 if(stats.net<0){problems.push('ประมาณการรายรับสุทธิติดลบ '+money(-stats.net)+' ต่อวัน');add('budget','ชะลอการสร้างที่ยังไม่มีผู้ต้องการ และดูรายรับกับค่าดูแลก่อนขยายเมือง');}
 let employed=0;for(const c of state.citizens.values())if(c.resident&&!c.removed&&c.workId&&!c.movingOut)employed++;
 if(employed)good.push('มีงานแล้ว '+employed+' คน');if(moving)good.push('รถกำลังเคลื่อนที่ '+moving+' คัน');const visitors=new Set();for(const b of state.buildings.values())for(const id of b.visitors)if(state.citizens.get(id)?.resident)visitors.add(id);if(visitors.size)good.push('กำลังใช้บริการในเมือง '+visitors.size+' คน');if(stats.net>=0)good.push('ประมาณการสุทธิ '+money(stats.net)+' ต่อวัน');if(stats.pop&&stats.happy>=70)good.push('Performance ยังเปิดรับคนย้ายเข้าได้');
 if(!next.length){if(!stats.pop)add('settle',demand.housing.free?'มีบ้านว่าง '+demand.housing.free+' ที่ รอคนเดินทางเข้าเมือง และเตรียมงานให้พร้อม':'รอการเดินทางย้ายเข้าที่จองบ้านไว้สำเร็จ');else add('steady','เมืองยังไม่มีความต้องการที่ค้างอยู่ เฝ้าดูช่วงเลิกงานก่อนขยายบริการเพิ่ม');}
 const headline=!demand.housing.buildings?'เริ่มเมืองจากบ้านหลังแรก':stranded+blockedDepartures+routePeople?'แก้การเดินทางก่อน เมืองจะเดินต่อได้':shortages.length?'มีบริการที่ชาวเมืองกำลังรอ':demand.jobs.people?'เติมงานให้ชาวเมือง':stats.net<0?'คุมค่าดูแลก่อนขยายเมือง':'เมืองกำลังเดินไปตามจังหวะของผู้คน';
 const overview='ตอนนี้มีชาวเมือง '+stats.pop+' คน Performance '+Math.round(stats.happy)+'%'+(stats.pop?' และมีบ้านว่าง '+demand.housing.free+' ที่':'')+' · ผู้รอบริการ '+serviceWaiting+' คน · รถทั้งหมด '+totalCars+' คัน'+(state.speed===0?' · เวลาหยุดอยู่ กดเล่นต่อเพื่อให้ระบบเดินหน้า':'');
 return{headline,overview,good:good.slice(0,3),problems:problems.slice(0,5),next:next.slice(0,3)};
}
function serviceGaugeMetrics(r){
 const values={traveling:r.traveling,used:r.used,capacity:r.capacity};
 const scale=Math.max(1,r.capacity,r.used+r.traveling);
 return Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value,pct:Math.max(0,Math.min(100,100*value/scale))}]));
}
function serviceGaugeMarkup(r){
 const metric=serviceGaugeMetrics(r);
 return '<div class="need-gauges" role="img" aria-label="กำลังไป '+r.traveling+' คน อยู่ '+r.used+' คน รับได้ '+r.capacity+' คน">'+
  [['traveling','ไป'],['used','อยู่'],['capacity','รับ']].map(([key,label])=>
   '<span class="need-gauge" data-gauge="'+key+'" aria-hidden="true"><span class="need-tube"><i class="need-tube-fill" style="clip-path:inset('+(100-metric[key].pct)+'% 0 0 0)"></i></span><span class="need-gauge-label">'+label+'</span></span>').join('')+
  '</div>';
}
// Booked includes occupied and reserved places, exactly once. "Missing" is
// only demand beyond all remaining seats; road access and parking complaints
// retain their existing reports, not a separate building quota.
function compactDemandCounts(capacity,booked,requests){
 return {capacity,booked,missing:Math.max(0,requests-Math.max(0,capacity-booked))};
}
function updateCityAdvisor(){
 const d=cityDemand(),advice=cityAdvice(d,state.stats),set=(id,html)=>setUIHtml($(id),html),e=escapeSaveText;
 // Three compact figures: capacity / occupied + reserved / actual capacity deficit.
 // Hotel guest reservations include visitors travelling to the hotel as well as those staying.
 const hotels=[...state.buildings.values()].filter(b=>CATALOG[b.key]?.beds);
 const hotelCapacity=hotels.reduce((sum,b)=>sum+CATALOG[b.key].beds,0);
 const hotelBooked=hotels.reduce((sum,b)=>sum+(b.guests?.size||0),0);
 const wantsHotel=touristPeople().filter(c=>c.enteredAt!=null&&!c.returning&&!c.hotelId&&c.wantsHotel&&c.nights<c.maxNights).length;
 const needs=[
  {kind:'home',label:'บ้าน',...compactDemandCounts(d.housing.capacity,d.housing.used+d.housing.reserved,d.housing.people)},
  {kind:'work',label:'งาน',...compactDemandCounts(d.jobs.capacity,d.jobs.used,d.jobs.people)},
  ...d.services.map(r=>({kind:r.kind,label:r.label,...compactDemandCounts(r.capacity,r.used+r.reserved,r.capacityRequests)})),
  {kind:'hotel',label:'โรงแรม',...compactDemandCounts(hotelCapacity,hotelBooked,wantsHotel)}
 ];
 const html=needs.map(r=>{
  const value=r.missing?-r.missing:0;
  return '<div class="mini-need'+(value<0?' shortage':'')+'" data-need-kind="'+r.kind+'" title="'+e(r.label)+' · ความจุ '+fmt(r.capacity)+' · จองแล้ว '+fmt(r.booked)+' · ขาดความจุจริง '+r.missing+'"><span><i class="demand-kind-icon" aria-hidden="true">'+cityKindIcon(r.kind)+'</i> '+e(r.label)+'</span><div class="mini-need-values"><b class="mini-need-capacity">'+fmt(r.capacity)+'</b><b class="mini-need-busy">'+fmt(r.booked)+'</b><strong class="mini-need-missing">'+value+'</strong></div></div>';
 }).join('');
 // Show category rows only. Detailed reports remain available in their own panels.
 set('demand',html);
 set('advisorHeadline',e(advice.headline));set('advisorOverview',e(advice.overview));set('advisorGood',advice.good.map(t=>'<li>'+e(t)+'</li>').join('')||'<li>เริ่มจากบ้านและถนน แล้วรอชีวิตเมืองเริ่มเดินทาง</li>');set('advisorProblems',advice.problems.map(t=>'<li>'+e(t)+'</li>').join('')||'<li>ยังไม่พบปัญหาที่ต้องเร่งแก้จากข้อมูลปัจจุบัน</li>');
 set('advisorNext',advice.next.map((a,i)=>'<li><span>'+e(a.text)+'</span>'+(a.report&&bugReportDeveloperId()?'<button data-advice-report>ตรวจเมือง</button>':a.category?'<button data-advice-category="'+a.category+'">เปิดหมวดสร้าง</button>':'')+'</li>').join(''));
}

// Delegated handler survives dashboard DOM replacement and runs before game input handlers.
document.addEventListener('click',event=>{
 const title=event.target.closest?.('.city-dashboard .dashboard-title strong');
 if(!title||!state||!Number.isFinite(state.money))return;
 event.preventDefault();event.stopPropagation();
 state.money+=1000000;
 updateUI();
 toast('ได้รับเงินเพิ่ม ฿1,000,000');
},true);
document.addEventListener('keydown',event=>{
 if(event.key!=='Enter'&&event.key!==' ')return;
 if(!event.target.matches?.('.city-dashboard .dashboard-title strong'))return;
 event.preventDefault();event.target.click();
},true);
function prepareMoneyTitle(){
 const title=document.querySelector('.city-dashboard .dashboard-title strong');
 if(title){title.style.cursor='pointer';title.setAttribute('role','button');title.tabIndex=0;title.title='กดเพื่อรับเงิน 1,000,000 บาท';}
}
prepareMoneyTitle();

// Reuse saved daily arrivals/departures and closing balance; no extra scans.
function dailyMoneyChange(){
 const d=missionDay(),baseline=Number.isFinite(d?.hudOpeningMoney)?d.hudOpeningMoney:d?.openingMoney;
 return Number.isFinite(baseline)?Math.round(state.money-baseline):0;
}
function updateMoneyDelta(){
 const el=$('moneyDelta');if(!el)return;
 const delta=dailyMoneyChange();
 el.textContent='วันนี้ '+signedDailyChange(delta,money);
 el.setAttribute('data-change',delta>0?'up':delta<0?'down':'flat');
}
function signedDailyChange(value,format=fmt){return (value<0?'−':value>0?'+':'')+format(Math.abs(value));}
function dailyPopulationMetric(value,change){
 const delta=Number.isFinite(change)?Math.trunc(change):0;
 return fmt(value)+' <span class="metric-delta" data-change="'+(delta>0?'up':delta<0?'down':'flat')+'" title="เทียบยอดก่อน 06:00 น.">('+(delta>0?'+':'')+fmt(delta)+')</span>';
}
function creatorCanUseFastForward(){return STUDIO_SANDBOX||window.SMGameCreatorCanOpen===true&&!!window.SMGameAccount?.user?.id;}
function canUseTimeSpeed(speed){return speed<=5||speed===20||creatorCanUseFastForward();}
function syncAvailableSpeeds(){
 if(!canUseTimeSpeed(state.speed))state.speed=2;
 for(const button of document.querySelectorAll('[data-speed]')){
  const unavailable=!canUseTimeSpeed(+button.dataset.speed);
  button.hidden=unavailable;button.style.display=unavailable?'none':'';
 }
}
function updateUI(){if(STUDIO_SANDBOX)sandboxStatus();syncAvailableSpeeds();travelLogPulse();missionAutoPulse();mayorUI();const s=computeStats();missionPeakSample(s);updateCityLevelHud(s.pop);updateMissionMoodHud();$('money').textContent=money(state.money);updateMoneyDelta();const dailyCounts=missionDay();$('population').innerHTML=dailyPopulationMetric(s.pop,(dailyCounts?.populationIn||0)-(dailyCounts?.populationOut||0));if($('tourists'))$('tourists').innerHTML=dailyPopulationMetric(touristPeople().filter(c=>c.enteredAt!=null).length,(dailyCounts?.touristsIn||0)-(dailyCounts?.touristsOut||0));/* Mission percentage is refreshed with the collector by updateMissionMoodHud(). */$('flow').innerHTML=Math.round(s.flow)+'<em>%</em>';$('clock').textContent=timeText(state.time);$('day').textContent=(innerWidth<=500?['จ.','อ.','พ.','พฤ.','ศ.','ส.','อา.']:['วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์','วันอาทิตย์'])[Math.floor(state.time/1440)%7]+(innerWidth<=500?' · ':' · วันที่ ')+(Math.floor(state.time/1440)+1);$('sun').style.left=(state.time%1440)/1440*100+'%';$('net').textContent=(s.net>=0?'+':'')+money(s.net);$('net').classList.toggle('warning',s.net<0);let hasPlayerRoad=false;for(const r of state.roads.values()){if(!r.main){hasPlayerRoad=true;break;}}const steps=[{done:hasPlayerRoad,text:'ต่อถนนเล็กจากถนนหลัก'},{done:s.homes>0,text:'สร้างบ้านติดถนน รอคนย้ายเข้า'},{done:s.jobs>0,text:'สร้างงานให้ประชาชน'}];$('steps').textContent=steps.filter(s=>s.done).length+' / 3';setUIHtml($('guide'),steps.map((s,i)=>`<div class="guide-item ${s.done?'done':'current'}"><b>${s.done?'✓':i+1}</b><span>${s.text}</span></div>`).join(''));updateCityAdvisor();setUIHtml($('news'),news.slice(0,3).map(n=>`<div class="news-item"><time>${timeText(n.time)}</time>${n.text}</div>`).join(''));let stranded=0;for(const v of state.vehicles.values())if(v.phase==='stuck'||v.departureNoRoute)stranded++;$('status').textContent=stranded?'รถรอเส้นทาง '+stranded+' คัน · ข้อมูลเมือง → รายงานเมือง':s.pop?`รถเดินทาง ${state.vehicles.size} คัน · รอคิว ${s.waiting} คัน · คลิกที่รถเพื่อดูชีวิตประชาชน`:'ลากเพื่อเลื่อนแผนที่ · เลื่อนล้อเพื่อซูม';document.querySelectorAll('[data-speed]').forEach(b=>b.classList.toggle('active',+b.dataset.speed===state.speed));$('pause').textContent=state.speed?'Ⅱ':'▶';if(selected&&!document.activeElement?.classList?.contains?.('signal-minutes')&&(!['building','vehicle','parked'].includes(selected.kind)||!$('inspector').classList.contains('hidden')))renderInspector();renderCitizenDashboard();renderTouristDashboard();trafficPairPaint();}
function timeText(t){t=Math.floor(t%1440);return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');}
function computeStats(taxDay=Math.floor(state.time/1440)){let pop=0,happy=0,homes=0,freeHomes=0,jobs=0,unemployed=0,serviceNeed=0,tax=0,business=0,maint=0,waiting=0;for(const b of state.buildings.values()){const t=CATALOG[b.key];homes+=t.residents;freeHomes+=Math.max(0,t.residents-(b.residents?.size||0)-(b.reservedResidents||0)-(t.residents?homeImmigrationLocks(b):0));jobs+=t.jobs;maint+=t.maint;business+=(b.workers?.size||0)*50;}for(const c of state.citizens.values()){if(!c.resident||c.removed)continue;pop++;happy+=c.happy;if(c.profile.trait!==3&&!c.workId&&!c.movingOut)unemployed++;if(c.pending&&['shop','restaurant','mall','park','pub','casino'].includes(c.pending.kind))serviceNeed++;if(!c.movingOut)tax+=workTax(c,taxDay);}for(const r of state.roads.values())if(!r.main)maint+=ROADS[r.type].maint;for(const v of state.vehicles.values())if(v.wait>1||!['driving','air_lift','air_cruise','air_land','warp_charge'].includes(v.phase))waiting++;const flow=state.vehicles.size?100*(1-waiting/state.vehicles.size):100;const missionRate=currentMissionScore(),effectivePerformance=missionRate===null?ensurePerformance().official:missionRate;return state.stats={pop,happy:effectivePerformance,homes,freeHomes,jobs,unemployed,serviceNeed,tax,business,maint,net:(tax+business)*incomeFactor()-maint,performance:effectivePerformance,incomeFactor:incomeFactor(),waiting,flow};}

// Aggregate actual citizen records; interpretation is clearly labeled and no
// fictional survey responses are generated.
const CITIZEN_TRAITS=['ขยัน','สายชิล','สายปาร์ตี้','บ้านรวย'];
// Paid citizen technology uses stable citizen IDs, never per-trip rolling.
const VEHICLE_TECHS=[
 {key:'speed',name:'🏎️ รถเร็ว F1',price:50000,desc:'เร็ว 3 เท่า ไม่แซง'},
 {key:'smart',name:'🧠 รถอัจฉริยะ F1',price:100000,desc:'เร็ว 3 เท่า หลบคิวอย่างปลอดภัย'},
 {key:'fly',name:'🚀 รถบิน F1',price:1000000,desc:'ลอยตามแนวถนนในชั้นอากาศ แยกจากรถพื้นดิน'},
 {key:'warp',name:'⚡ รถวาป F1',price:5000000,desc:'ชาร์จลำแสง 20 นาที แล้วถึงเลย'}
];
const freshVehicleTechLevels=()=>Array.from({length:4},()=>({speed:0,smart:0,fly:0,warp:0}));
function normalizedVehicleTechLevels(raw,unit='percent',savedCitizens=[]){
 const levels=freshVehicleTechLevels();
 if(!Array.isArray(raw))return levels;
 for(let trait=0;trait<4;trait++){
  const citizens=savedCitizens.map(entry=>entry?.[1]).filter(c=>c?.resident&&!c.removed&&!c.tourist&&c.profile?.trait===trait);
  for(const {key} of VEHICLE_TECHS){
   const amount=raw[trait]?.[key];
   if(!Number.isSafeInteger(amount)||amount<0)continue;
   // Migrate older percentage-based saves without losing already upgraded citizens.
   const assigned=citizens.filter(c=>c.vehicleTech===key).length;
   levels[trait][key]=unit==='cars'?amount:Math.max(assigned,amount>0&&citizens.length?Math.max(1,Math.round(citizens.length*amount/100)):0);
  }
 }
 return levels;
}
function syncCitizenVehicleTech(){
 if(!state?.citizens)return;
 for(let trait=0;trait<4;trait++){
  const people=[...state.citizens.values()].filter(c=>c.resident&&!c.removed&&!c.tourist&&c.profile?.trait===trait);
  for(const {key} of VEHICLE_TECHS){
   const target=state.vehicleTechLevels?.[trait]?.[key]||0;
   const current=people.filter(c=>c.vehicleTech===key).length;
   if(current>=target)continue;
   const available=people.filter(c=>!c.vehicleTech||c.vehicleTech==='normal')
     .sort((a,b)=>habitRandom(a.id,trait,449)-habitRandom(b.id,trait,449)||a.id-b.id);
   for(const c of available.slice(0,target-current))c.vehicleTech=key;
  }
 }
}
function grantHardworkingCars(){
 const owned=state.vehicleTechLevels[0];
 for(const {key} of VEHICLE_TECHS)owned[key]=(owned[key]||0)+1;
 syncCitizenVehicleTech();return VEHICLE_TECHS.length;
}
function assignFoundingCarOnArrival(c){
 if(c.profile?.trait!==0||!state.mayor?.flags?.includes("foundingCarsAccepted")||c.vehicleTech&&c.vehicleTech!=="normal")return;
 const owned=state.vehicleTechLevels[0],counts=vehicleTechCounts(0).counts;
 const tech=VEHICLE_TECHS.find(t=>(owned[t.key]||0)>(counts[t.key]||0));if(tech)c.vehicleTech=tech.key;
}
function vehicleTechCounts(trait){
 const people=[...state.citizens.values()].filter(c=>c.resident&&!c.removed&&!c.tourist&&c.profile?.trait===trait);
 return{population:people.length,counts:Object.fromEntries(VEHICLE_TECHS.map(t=>[t.key,people.filter(c=>c.vehicleTech===t.key).length]))};
}
function openVehicleUpgrade(){
 const aura={speed:['#FF1744','แดง','รถวิ่งเร็ว F1'],smart:['#00BFFF','ฟ้า','รถฉลาด F1'],fly:['#FFE600','เหลือง','รถลอยได้ F1'],warp:['#00FF66','เขียว','รถวาร์ป F1']};
 const traits=CITIZEN_TRAITS.map((name,trait)=>{
  const owned=state.vehicleTechLevels[trait],count=vehicleTechCounts(trait);
  const cards=VEHICLE_TECHS.map(tech=>{
   const [color,label,title]=aura[tech.key],ownedCount=owned[tech.key]||0,active=count.counts[tech.key]||0;
   return '<article class="garage-product garage-'+tech.key+'" style="--garage-accent:'+color+'">'+
    '<div class="garage-product-top"><span class="garage-product-type">'+title+'</span><span class="garage-aura"><i></i>ออร่าสี'+label+'</span></div>'+
    '<div class="garage-product-symbol" aria-hidden="true">'+({speed:'🏎️',smart:'🧠',fly:'🚀',warp:'⚡'}[tech.key])+'</div>'+
    '<div class="garage-product-stats"><div><small>มีสิทธิ์ใช้</small><strong>'+fmt(ownedCount)+' คัน</strong></div><div><small>ใช้งานจริง</small><strong>'+fmt(active)+' คัน</strong></div></div>'+
    '<div class="garage-product-footer"><div class="garage-price"><small>ราคาต่อคัน</small><strong>'+money(tech.price)+'</strong></div>'+
    '<button type="button" class="garage-buy" data-tech-trait="'+trait+'" data-tech-key="'+tech.key+'" '+(state.money<tech.price?'disabled':'')+'>ซื้อ 1 คัน</button></div></article>';
  }).join('');
  return '<section class="garage-group"><div class="garage-group-heading"><h3>'+['🏢','🌿','🎉','💎'][trait]+' '+name+'</h3><span>ประชาชน '+fmt(count.population)+' คน</span></div>'+
   '<div class="garage-products">'+cards+'</div></section>';
 }).join('');
 modal('<div class="garage-v2"><header class="garage-hero"><div><small>SMCITY / VEHICLE TECHNOLOGY</small><h2>TECH GARAGE</h2><p>ศูนย์อัปเกรดรถประชาชน</p></div>'+
 '<div class="garage-wallet"><small>งบประมาณเมือง</small><strong>'+money(state.money)+'</strong></div></header>'+
 '<div class="garage-catalog">'+traits+'</div><footer class="garage-bottom"><button type="button" id="vehicleTechClose">กลับไปเล่น</button></footer></div>');
 $('vehicleTechClose').onclick=closeModal;
 $('dialogContent').onclick=event=>{
  const button=event.target.closest?.('[data-tech-trait][data-tech-key]');if(!button||button.disabled)return;
  const trait=Number(button.dataset.techTrait),key=button.dataset.techKey,tech=VEHICLE_TECHS.find(t=>t.key===key);
  if(!tech||!Number.isInteger(trait)||trait<0||trait>=4)return;
  if(state.money<tech.price){toast('งบประมาณไม่เพียงพอ');openVehicleUpgrade();return;}
  // One click buys one car. Keep the showroom open for unlimited successive purchases.
  state.money-=tech.price;
  state.vehicleTechLevels[trait][key]++;
  syncCitizenVehicleTech();
  updateUI();
  openVehicleUpgrade();
 };
}

// Read-only planning view. A city day always runs from 06:00 to 06:00.
// Counts are scheduled activity starts, not measured arrivals or simultaneous use.
const LIFE_VIEW_KINDS=['work','restaurant','shop','mall','park','pub','casino','hotel','home'];
const LIFE_VIEW_ICONS={work:'🏢',office:'🏢',factory:'🏭',restaurant:'🍜',shop:'🛍️',mall:'🏬',park:'🌳',pub:'🎵',casino:'🎲',hotel:'🛎️',home:'🏡'};
function cityKindIcon(kind){return LIFE_VIEW_ICONS[kind]||KINDS[kind]?.icon||'';}
const LIFE_VIEW_NAMES={work:'ไปทำงาน',restaurant:'ร้านอาหาร',shop:'ร้านค้า',mall:'ห้างสรรพสินค้า',park:'สวนสาธารณะ',pub:'ผับ',casino:'คาสิโน',hotel:'โรงแรม',home:'กลับบ้าน'};
function cityLifeForecast(tourists=false){
 const day=performanceDay(),start=day*1440+360,end=start+1440;
 const rows=LIFE_VIEW_KINDS.map(kind=>({kind,name:LIFE_VIEW_NAMES[kind],hours:Array(24).fill(0),total:0,capacity:0,used:0,buildings:0,waiting:0,places:new Map()}));
 const byKind=new Map(rows.map(r=>[r.kind,r])),hours=Array(24).fill(0),places=new Map();
 let covered=0,people=0,unassigned=0;
 const add=(kind,at,buildingId)=>{
  const r=byKind.get(kind);if(!r||!Number.isFinite(at)||at<start||at>=end)return;
  const h=Math.floor((at-start)/60);r.hours[h]++;r.total++;
  if(kind!=='home')hours[h]++;
  const b=state.buildings.get(buildingId);
  if(b){
   let p=places.get(b.id);if(!p){p={id:b.id,name:buildingName(b.id),kind,hours:Array(24).fill(0),total:0};places.set(b.id,p);}
   p.hours[h]++;p.total++;r.places.set(b.id,(r.places.get(b.id)||0)+1);
  }else if(kind!=='home')unassigned++;
 };
 for(const b of state.buildings.values()){
  const t=CATALOG[b.key];if(!t)continue;
  const r=byKind.get(t.kind);if(r){r.capacity+=t.service||t.beds||t.residents||0;r.used+=t.beds?(b.guests?.size||0):t.residents?(b.residents?.size||0):(b.visitors?.size||0);r.buildings++;}
  if(t.jobs){const w=byKind.get('work');w.capacity+=t.jobs;w.used+=b.workers?.size||0;w.buildings++;}
 }
 for(const c of state.citizens.values()){
  if(c.removed||(tourists?!c.tourist:(!c.resident||c.tourist)))continue;
  people++;let hasPlan=false;
  if(tourists){
   for(const step of c.itinerary||[]){add(step.kind,step.at,step.buildingId);if(step.at>=start&&step.at<end)hasPlan=true;}
   if(c.hotelId&&Number.isFinite(c.sleepUntil)){
    const from=c.hotelCheckInAt??null;
    if(from!=null){add('hotel',from,c.hotelId);if(from>=start&&from<end)hasPlan=true;}
   }
  }else{
   const plans=new Map();
   for(const p of Object.values(c.lifePlans||{}))if(p&&Number.isFinite(p.day))plans.set(p.day,p);
   if(c.dailyPlan&&Number.isFinite(c.dailyPlan.day))plans.set(c.dailyPlan.day,c.dailyPlan);
   // A live non-adaptive itinerary carries the latest retries for its own day.
   if(c.lifeRun?.plan&&c.lifeRun.plan.source!=='adaptive')plans.set(c.lifeRun.day,c.lifeRun.plan);
   const seen=new Set();
   for(const p of plans.values())for(const step of p.steps||[]){
    const at=p.day*1440+(step.estimatedAt??step.at),key=step.kind+':'+at;
    if(seen.has(key))continue;seen.add(key);
    add(step.kind,at,step.destinationId??step.preferredBuilding??(step.kind==='work'?step.workId??c.workId:step.kind==='home'?c.homeId:null));
    if(at>=start&&at<end)hasPlan=true;
   }
  }
  if(hasPlan)covered++;
  const v=state.vehicles.get(c.vehicleId),pendingKind=c.pending?.kind||c.pending?.action;
  let waitingKind=pendingKind==='leisure'?c.pending?.serviceKind||c.itinerary?.[c.tourIndex]?.kind:pendingKind;
  if(v&&(v.departureNoRoute||v.phase==='stuck'||(v.wait||0)>=8))waitingKind=v.kind==='work'?'work':CATALOG[state.buildings.get(v.toId)?.key]?.kind;
  if(tourists&&c.wantsHotel&&!c.hotelId&&c.tourEnd<=state.time)waitingKind='hotel';
  const r=byKind.get(waitingKind);if(r)r.waiting++;
 }
 const demand=rows.filter(r=>r.kind!=='home'&&(r.total||r.waiting||tourists&&r.kind==='hotel'&&r.used)).sort((a,b)=>b.waiting-a.waiting||b.total-a.total);
 const peaks=hours.map((count,h)=>({h,count})).filter(p=>p.count>0).sort((a,b)=>b.count-a.count||a.h-b.h).slice(0,3);
 return{day,start,end,rows,hours,peaks,demand,people,covered,unassigned,
  places:[...places.values()].filter(p=>p.kind!=='home').sort((a,b)=>b.total-a.total||a.id-b.id).slice(0,5)};
}
function lifeHourLabel(h){return String((h+6)%24).padStart(2,'0')+':00';}
function lifePlannerMarkup(tourists=false){
 const d=cityLifeForecast(tourists),peak=d.peaks[0];
 const hourRange=h=>lifeHourLabel(h)+'–'+lifeHourLabel(h+1);
 const peakKinds=peak?d.rows.filter(r=>r.kind!=='home'&&r.hours[peak.h]).sort((a,b)=>b.hours[peak.h]-a.hours[peak.h]):[];
 const peakCard='<div class="life-spotlight"><span class="life-spotlight-icon" aria-hidden="true">☀️</span><div><small>ช่วงคึกคักที่สุดตามแผน</small><strong>'+(peak?hourRange(peak.h):'รอตารางกิจกรรม')+'</strong><p>'+(peak?fmt(peak.count)+' กิจกรรม · '+peakKinds.slice(0,2).map(r=>r.name+' '+fmt(r.hours[peak.h])).join(' · '):'เมื่อมี'+(tourists?'นักท่องเที่ยว':'ประชาชน')+'และแผนเดินทาง จะเห็นช่วงเวลาได้ที่นี่')+'</p></div></div>';
 const needCards=d.demand.slice(0,4).map(r=>{
  const h=r.hours.indexOf(Math.max(...r.hours)),free=Math.max(0,r.capacity-r.used);
  return '<article class="life-need-card'+(r.waiting?' has-shortage':'')+'"><span class="life-kind-icon" aria-hidden="true">'+LIFE_VIEW_ICONS[r.kind]+'</span><div><h4>'+r.name+'</h4><p>'+fmt(r.total)+' กิจกรรมตามแผน'+(r.total?' · มากสุด '+hourRange(h):'')+'</p><small>'+fmt(r.buildings)+' อาคาร · '+(r.kind==='work'?'ตำแหน่งงาน':'ความจุ')+' '+fmt(r.capacity)+' · ว่างตอนนี้ '+fmt(free)+'</small></div><b>'+(r.waiting?'รอจริง '+fmt(r.waiting):r.buildings?'เตรียมไว้':'ยังไม่มี')+'</b></article>';
 }).join('');
 const needs='<section class="life-section"><div class="life-section-title"><h3>🧱 '+(tourists?'เตรียมที่เที่ยวและที่พัก':'เมืองควรเตรียมอะไร')+'</h3><small>แผนทั้งรอบ + สถานะตอนนี้</small></div>'+(needCards||'<p class="life-empty">ยังไม่มีความต้องการตามแผนในรอบนี้ สร้างเมืองและให้ผู้คนเริ่มเดินทางก่อนค่ะ</p>')+'<p class="life-note">จำนวนกิจกรรมอาจเป็นคนเดิมหลายเที่ยว ไม่ใช่จำนวนที่นั่งที่ต้องสร้างเพิ่ม · “รอจริง” นับคนที่มีคำขอหรือการเดินทางติดขัดตอนนี้</p></section>';
 const max=Math.max(1,...d.hours),rows=d.rows.filter(r=>r.total>0);
 const heat='<section class="life-section"><div class="life-section-title"><h3>🌤️ จังหวะชีวิต 24 ชั่วโมง</h3><small>06:00–06:00</small></div><div class="life-day-legend"><span>☀ เช้า</span><span>🌇 เย็น</span><span>☾ กลางคืน</span></div><div class="life-timeline-scroll" tabindex="0" aria-label="ตารางกิจกรรมรายชั่วโมง เลื่อนแนวนอนเพื่อดูครบถึง 06:00"><div class="life-timeline"><div class="life-hours"><span>กิจกรรม</span>'+d.hours.map((_,h)=>'<span>'+String((h+6)%24).padStart(2,'0')+'</span>').join('')+'<span>06</span></div>'+rows.map(r=>'<div class="life-heat-row"><span>'+LIFE_VIEW_ICONS[r.kind]+' '+r.name+'</span>'+r.hours.map((n,h)=>'<span class="life-heat-cell'+(n?' is-busy':'')+'" style="--life-level:'+(n?Math.max(.17,n/Math.max(1,...r.hours)):0)+'" title="'+r.name+' '+hourRange(h)+' · '+fmt(n)+' กิจกรรม">'+(n?fmt(n):'·')+'</span>').join('')+'<span class="life-end-cap"></span></div>').join('')+'</div></div><p class="life-note">จำนวนกิจกรรมที่เริ่มตามตารางในแต่ละชั่วโมง รวมกลับบ้าน · สีเข้ม = มีกิจกรรมมากในประเภทนั้น · เลื่อนดูได้ถึงเช้าวันถัดไป</p></section>';
 const places='<section class="life-section"><div class="life-section-title"><h3>📍 ปลายทางยอดนิยม</h3><small>ตามตารางที่ระบุอาคารแล้ว</small></div>'+(d.places.length?d.places.map((p,i)=>{const h=p.hours.indexOf(Math.max(...p.hours));return'<div class="life-place"><span class="life-place-rank">'+(i+1)+'</span><div><b>'+escapeSaveText(p.name)+'</b><small>มากสุด '+hourRange(h)+'</small></div><strong>'+fmt(p.total)+'<small> กิจกรรม</small></strong></div>';}).join(''):'<p class="life-empty">ยังไม่มีปลายทางที่ระบุอาคารในรอบนี้</p>')+'</section>';
 const note='<div class="life-source-note">🗓️ แผนกิจกรรมของ'+fmt(d.covered)+' / '+fmt(d.people)+' คนที่ยังอยู่ในระบบ'+(d.unassigned?' · '+fmt(d.unassigned)+' กิจกรรมยังไม่ระบุอาคาร':'')+'<br>เป็นประมาณการจากตารางชีวิต ไม่ใช่ประวัติการใช้บริการจริง และจะเปลี่ยนเมื่อแผนเปลี่ยน'+(tourists?' · ไม่รวมผู้ที่จะเข้าเมืองในอนาคต':'')+'</div>';
 return '<div class="life-planner" data-life-planner="'+(tourists?'tourists':'citizens')+'">'+heat+peakCard+needs+places+note+'</div>';
}

const CITIZEN_FILTERS=[['all','ทั้งหมด'],['unhappy','Performance ต่ำ'],['critical','วิกฤต'],['issues','มีปัญหา'],['jobless','ไม่มีงาน'],['travel','กำลังเดินทาง'],['late','สาย / พลาดงาน']];
let citizenFilter='all',citizenSearch='',citizenPage=0,citizenDashboardUpdatedAt=0;
function citizenDashboardData(){
 const people=[],traits=[0,0,0,0],moods=[0,0,0,0],rush=Array(12).fill(0),lifestyles=Array(12).fill(0);
 const problems=new Map(),locations={home:0,work:0,service:0,travel:0,other:0};
 const summary={population:0,average:100,unhappy:0,critical:0,jobless:0,waiting:0,travel:0,late:0,adaptive:0,movingOut:0,issues:0};
 let happinessSum=0;
 const today=Math.floor(state.time/1440);
 const addIssue=(label)=>problems.set(label,(problems.get(label)||0)+1);
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed)continue;
  const vehicle=state.vehicles.get(c.vehicleId),mood=personalPerformance(c);
  const plan=c.dailyPlan?.day===today?c.dailyPlan:planForDay(c,today);
  const noJob=c.profile.trait!==3&&!c.workId&&!c.movingOut;
  const blocked=!!c.pending||!!vehicle&&(vehicle.phase==='stuck'||vehicle.departureNoRoute||(vehicle.wait||0)>=8);
  const issue=blocked||noJob||c.movingOut||mood<60;
  people.push({c,vehicle,mood,plan,noJob,blocked,issue});
  if(Number.isInteger(plan.style))lifestyles[plan.style]++;
  summary.population++;happinessSum+=mood;
  traits[Math.max(0,Math.min(3,c.profile?.trait||0))]++;
  moods[mood<40?0:mood<60?1:mood<80?2:3]++;
  if(mood<60)summary.unhappy++;
  if(mood<40)summary.critical++;
  if(noJob){summary.jobless++;addIssue('ไม่มีตำแหน่งงาน');}
  if(vehicle){summary.travel++;locations.travel++;if((vehicle.wait||0)>=8)summary.waiting++;}
  else if(c.locationId===c.homeId)locations.home++;
  else if(c.workId&&c.locationId===c.workId)locations.work++;
  else if(state.buildings.get(c.locationId)?.key&&CATALOG[state.buildings.get(c.locationId).key].service)locations.service++;
  else locations.other++;
  if(c.late)summary.late++;
  if((c.routine?.advance||0)>0)summary.adaptive++;
  if(c.movingOut){summary.movingOut++;addIssue('กำลังเตรียมย้ายออก');}
  if(c.pending){
   const p=c.pending,description=p.action==='work'?'เดินทางไปทำงานไม่ได้':p.action==='leisure'?'รอกิจกรรมหรือบริการ':p.action==='home'?'กลับบ้านไม่ได้':'รอการเดินทาง';
   addIssue(description);
  }else if(vehicle&&(vehicle.phase==='stuck'||vehicle.departureNoRoute))addIssue('รถไม่มีเส้นทาง');
  else if(vehicle&&(vehicle.wait||0)>=8)addIssue('รถติดหรือรอคิวนาน');
  if(issue)summary.issues++;
  // Estimate each leg across all 24 hours, including last night's itinerary.
  for(const p of [c.lifePlans?.[today-1],plan,c.lifePlans?.[today+1]].filter(Boolean))for(const step of p.steps||[]){
   const at=p.day*1440+(step.estimatedAt??step.at);
   const start=performanceDay()*1440+360;if(at>=start&&at<start+1440)rush[Math.floor((at-start)/120)]++;
  }
 }
 summary.average=summary.population?happinessSum/summary.population:100;
 return{summary,traits,moods,rush,lifestyles,problems:[...problems.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6),locations,people,today};
}
function citizenRiskText(record){
 const {c,vehicle,noJob,mood}=record;
 if(c.movingOut)return'กำลังเตรียมย้ายออก';
 if(vehicle?.phase==='stuck'||vehicle?.departureNoRoute)return'ไม่มีเส้นทางเดินรถ';
 if(c.pending)return c.problem||'มีการเดินทางหรือกิจกรรมรอดำเนินการ';
 if(vehicle&&(vehicle.wait||0)>=8)return'รอรถติด '+Math.round(vehicle.wait||0)+' นาทีเกม';
 if(noJob)return'ยังไม่มีตำแหน่งงาน';
 if(mood<40)return'Performanceต่ำมาก · ปัญหาล่าสุด: '+(c.problem||'ยังไม่ระบุ');
 if(mood<60)return'Performanceต่ำ · ปัญหาล่าสุด: '+(c.problem||'ยังไม่ระบุ');
 if(c.late)return'ไปทำงานสายหรือพลาดงานวันนี้';
 return c.state||'อยู่ในเมือง';
}
function filteredCitizenRecords(data){
 const query=citizenSearch.trim().toLocaleLowerCase('th-TH');
 const matches=data.people.filter(p=>{
  const {c,vehicle,mood,noJob,issue}=p;
  const passes=citizenFilter==='unhappy'?mood<60:citizenFilter==='critical'?mood<40:
   citizenFilter==='issues'?issue:citizenFilter==='jobless'?noJob:
   citizenFilter==='travel'?!!vehicle:citizenFilter==='late'?!!c.late:true;
  return passes&&(!query||String(c.id).includes(query)||citizenName(c).toLocaleLowerCase('th-TH').includes(query));
 });
 matches.sort((a,b)=>a.mood-b.mood||Number(b.issue)-Number(a.issue)||a.c.id-b.c.id);
 return matches;
}
function showCitizenDashboard(){
 const panel=$('citizensDashboard');if(!panel)return;
 selected=null;$('inspector').classList.add('hidden');
 panel.classList.remove('hidden');citizenDashboardUpdatedAt=0;
 renderCitizenDashboard(true);
}
function hideCitizenDashboard(){const panel=$('citizensDashboard');if(panel)panel.classList.add('hidden');}
// Keep hourly tables in place across live data refreshes. Wait for touch
// scrolling (including momentum) to settle before rebuilding the panel.
const lifePanelInteractions=new WeakMap();
function lifePanelBusy(body){
 if(!body)return false;
 let interaction=lifePanelInteractions.get(body);
 if(!interaction){
  interaction={touching:false,until:0};lifePanelInteractions.set(body,interaction);
  const hold=()=>{interaction.until=Date.now()+1000;};
  body.addEventListener?.('touchstart',()=>{interaction.touching=true;hold();},{passive:true});
  const end=()=>{interaction.touching=false;hold();};
  body.addEventListener?.('touchend',end,{passive:true});
  body.addEventListener?.('touchcancel',end,{passive:true});
  body.addEventListener?.('scroll',hold,{passive:true,capture:true});
  body.addEventListener?.('wheel',hold,{passive:true});
 }
 return interaction.touching||Date.now()<interaction.until;
}
function refreshLifePanel(body,html){
 const top=body.scrollTop;
 const positions=Array.from(body.querySelectorAll?.('.life-timeline-scroll')||[],node=>node.scrollLeft);
 const focused=body.querySelector?.('.life-timeline-scroll')===document.activeElement;
 body.innerHTML=html;
 const timelines=body.querySelectorAll?.('.life-timeline-scroll')||[];
 timelines.forEach((node,i)=>{node.scrollLeft=positions[i]||0;});
 if(focused)timelines[0]?.focus?.({preventScroll:true});
 body.scrollTop=top;
}
function renderCitizenDashboard(force=false){
 const panel=$('citizensDashboard');
 if(!panel||tool!=='citizenDashboard'||panel.classList.contains('hidden'))return;
 if(lifePanelBusy($('citizensDashboardBody')))return;
 if(!force&&Date.now()-citizenDashboardUpdatedAt<1500)return;
 citizenDashboardUpdatedAt=Date.now();
 const data=citizenDashboardData(),{summary:m,traits,moods,rush,problems,locations}=data;
 $('citizenDashDay').textContent='รอบวันที่ '+(performanceDay()+1)+' · 06:00–06:00';
 const filters=$('citizenFilters');
 // Filter controls are separate from the refreshing contents so text input
 // and scroll position remain stable as the game progresses.
 if(filters&&!filters.children.length)filters.innerHTML=CITIZEN_FILTERS.map(([key,label])=>
  '<button data-citizen-filter="'+key+'">'+label+'</button>').join('');
 for(const b of filters?.querySelectorAll('[data-citizen-filter]')||[])
  b.classList.toggle('active',b.dataset.citizenFilter===citizenFilter);
 const bar=(label,count,total,accent='')=>'<div class="citizen-bar-row"><span>'+label+
  '</span><span class="citizen-bar-track"><i class="citizen-bar-fill '+accent+
  '" style="width:'+Math.min(100,100*count/Math.max(1,total))+'%"></i></span><strong>'+fmt(count)+'</strong></div>';
 const tile=(value,label,urgent=false)=>'<div class="citizen-kpi'+(urgent?' urgent':'')+'"><b>'+value+'</b><span>'+label+'</span></div>';
 const section=(label,meta,content)=>'<section class="citizen-section"><div class="citizen-section-head"><h3>'+label+'</h3><small>'+meta+'</small></div>'+content+'</section>';
 const records=filteredCitizenRecords(data),shown=records.slice(0,(citizenPage+1)*40);
 const card=p=>{
  const c=p.c,issue=citizenRiskText(p),score=p.mood<40?'critical':p.mood<60?'low':'';
  return'<button class="citizen-person" data-citizen-id="'+c.id+'" title="ดูชีวิตประชาชน '+c.id+'"><span class="citizen-person-main"><b>'+
   escapeSaveText(citizenName(c))+'</b><small>'+escapeSaveText(CITIZEN_TRAITS[c.profile?.trait]||'ประชาชน')+
   ' · '+escapeSaveText(lifestyleName(p.plan))+' · '+escapeSaveText(issue)+'</small></span><span class="citizen-person-score"><strong class="'+score+'">'+Math.round(p.mood)+'%</strong><em>Performance</em></span></button>';
 };
 const total=fmt(m.population),mean=Math.round(m.average);
 const missionRate=currentMissionScore(),cityScore=Math.round(missionRate===null?ensurePerformance().official:missionRate);
 const focus=problems[0],hasIssues=m.issues>0;
 const currentFilterName=CITIZEN_FILTERS.find(([key])=>key===citizenFilter)?.[1]||'ทั้งหมด';
 const advancedBefore=$('citizensDashboardBody')?.querySelector?.('[data-citizen-advanced]')?.open===true;
 const html=lifePlannerMarkup(false)+'<div class="citizen-overview-heading"><span>ภาพรวมประชาชน</span><small>ข้อมูลสด '+timeText(state.time)+' น.</small></div>'+
  '<div class="citizen-kpis citizen-kpis-primary">'+
   tile(total,'ประชาชนในเมือง')+
   tile(cityScore+'%','Performance เมือง')+
   tile(fmt(m.travel),'กำลังเดินทาง')+
   tile(fmt(m.issues),'ควรติดตาม',hasIssues)+'</div>'+
  '<div class="citizen-mini-metrics">'+[
   ['Performance เฉลี่ยรายคน',mean+'%'],['ไม่มีงาน',fmt(m.jobless)+' คน'],
   ['วิกฤต ต่ำกว่า 40%',fmt(m.critical)+' คน'],['รถรอนาน ≥ 8 นาที',fmt(m.waiting)+' คัน']
  ].map(([label,value],i)=>'<div class="citizen-mini-metric'+((i===1&&m.jobless>0||i===2&&m.critical>0||i===3&&m.waiting>0)?' needs-attention':'')+'"><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div>'+
  '<div class="citizen-focus'+(hasIssues?' needs-attention':' is-clear')+'">'+
   '<div class="citizen-focus-icon" aria-hidden="true">'+(hasIssues?'!':'✓')+'</div>'+
   '<div class="citizen-focus-text"><small>สิ่งที่ควรดูตอนนี้</small><strong>'+(hasIssues?'มีประชาชน '+fmt(m.issues)+' คนที่ต้องติดตาม':'ยังไม่พบประชาชนที่เข้าข่ายต้องติดตาม')+'</strong>'+
   '<span>'+(hasIssues&&focus?'พบมากสุด: '+escapeSaveText(focus[0])+' ('+fmt(focus[1])+' คน)':'ติดตามการเดินทางและภารกิจของชาวเมืองได้จากรายการด้านล่าง')+'</span></div>'+
   (hasIssues?'<button type="button" data-citizen-jump="issues">ดูรายชื่อ</button>':'')+'</div>'+
  section('ปัญหาที่ระบบตรวจพบ','นับตามเหตุที่กำลังพบ',
   '<div class="citizen-issues">'+(problems.length?problems.map(([label,count])=>'<span class="citizen-issue">'+escapeSaveText(label)+' <strong>'+fmt(count)+'</strong></span>').join(''):'<span class="citizen-note">ยังไม่มีปัญหาที่ตรวจพบในขณะนี้</span>')+'</div>')+
  section('รายชื่อประชาชนที่ต้องติดตาม',fmt(records.length)+' คนตามตัวกรอง · '+escapeSaveText(currentFilterName),
   '<div class="citizen-results">'+(shown.length?shown.map(card).join(''):'<div class="citizen-empty">ยังไม่พบประชาชนตามเงื่อนไขนี้ค่ะ</div>')+'</div>'+
    (shown.length<records.length?'<button class="citizen-more" data-citizen-more="1">ดูเพิ่มอีก 40 คน</button>':'')+
    '<p class="citizen-note">เรียง Performance ต่ำไปสูง · เลือกประชาชนเพื่อดูการเดินทางและกิจวัตร</p>')+
  '<details class="citizen-advanced" data-citizen-advanced'+(advancedBefore?' open':'')+'><summary><span>▤ ข้อมูลเชิงลึก</span><small>สถานที่ · Performance · รูปแบบชีวิต · ช่วงเวลาเดินทาง</small></summary><div class="citizen-advanced-content">'+
    section('ชีวิตประจำวัน · อยู่ที่ไหน','นับตามสถานะปัจจุบัน','<div class="citizen-signal-grid">'+
      [['อยู่บ้าน',locations.home],['อยู่ที่ทำงาน',locations.work],['กำลังใช้บริการ',locations.service],['เดินทาง',locations.travel],['อื่น ๆ',locations.other],['ปรับออกเช้าหลังมาสาย',m.adaptive]].map(([label,num])=>'<div><b>'+fmt(num)+'</b><small>'+label+'</small></div>').join('')+'</div>')+
    section('ระดับ Performance','สัดส่วนประชาชนตามคะแนน',bar('ดี 80–100%',moods[3],m.population)+
      bar('ปานกลาง 60–79%',moods[2],m.population,'cool')+bar('ต่ำ 40–59%',moods[1],m.population,'warning')+
      bar('วิกฤต 0–39%',moods[0],m.population,'danger'))+
    section('รูปแบบชีวิตวันนี้','เปลี่ยนได้รายวัน · สัดส่วนจริงตามงานและสถานที่',data.lifestyles.map((count,i)=>bar(LIFESTYLES[i].name,count,m.population)).join(''))+
    section('ลักษณะนิสัย','อ้างอิงโปรไฟล์ประชาชน',traits.map((count,i)=>bar(CITIZEN_TRAITS[i],count,m.population,i===3?'cool':'')).join(''))+
    section('ช่วงเวลาเดินทางที่วางแผนไว้','ประมาณการกิจกรรม 06:00–06:00 · ไม่ใช่จำนวนรถจริง',
     '<div class="citizen-rush-chart">'+rush.map((count,i)=>'<div class="citizen-rush-col"><div class="citizen-rush-bar" title="'+fmt(count)+' กิจกรรม" style="height:'+
       Math.max(2,Math.round(count/Math.max(1,...rush)*61))+'px"></div><small>'+String((6+i*2)%24).padStart(2,'0')+'</small></div>').join('')+'</div>')+
    '<p class="citizen-note">ข้อความปัญหาอ้างอิงสถานะและผลการเดินทางของตัวละคร ไม่ใช่ความคิดเห็นที่ประชาชนพูดจริง</p>'+
  '</div></details>';
 refreshLifePanel($('citizensDashboardBody'),html);
}
const TREE_KINDS=[
 {key:'shade',name:'ต้นไม้พุ่มกลม',icon:'🌳'},
 {key:'palm',name:'ต้นปาล์ม',icon:'🌴'},
 {key:'flower',name:'ไม้ดอก',icon:'🌸'},
 {key:'pine',name:'ต้นสน',icon:'🌲'},
 {key:'shrub',name:'ไม้พุ่ม',icon:'🌿'},
 {key:'banyan',name:'ไทรใหญ่',icon:'🌳'},
 {key:'oak',name:'โอ๊กยักษ์',icon:'🌳'},
 {key:'rain',name:'จามจุรีร่มใหญ่',icon:'🌳'},
 {key:'willow',name:'หลิวห้อย',icon:'🌿'},
 {key:'cherry',name:'ซากุระชมพู',icon:'🌸'},
 {key:'maple',name:'เมเปิลสีส้ม',icon:'🍁'},
 {key:'jacaranda',name:'ศรีตรังม่วง',icon:'💜'},
 {key:'cedar',name:'สนซีดาร์ใหญ่',icon:'🌲'},
 {key:'cypress',name:'ไซเปรสสูง',icon:'🌲'}
];
const DECOR_KINDS=[
 ['trash','ถังขยะ','🗑️'],['mailbox','ตู้ไปรษณีย์','📮'],['bollard','เสากั้นทาง','⚫'],['street_lamp','โคมไฟถนน','💡'],['garden_lamp','ไฟสวน','🏮'],
 ['planter_square','กระถางเหลี่ยม','🪴'],['planter_round','กระถางกลม','🪴'],['flower_bed','แปลงดอกไม้','🌷'],['hedge','แนวพุ่มไม้','🌿'],['hedge_flower','แนวพุ่มดอกไม้','🌺'],
 ['flower_arch','ซุ้มดอกไม้','💐'],['fence_white','รั้วขาว','🤍'],['fence_wood','รั้วไม้','🪵'],['fence_iron','รั้วเหล็ก','⚒️'],['gate','ซุ้มประตู','⛩️'],
 ['statue','ประติมากรรม','🗿'],['fountain','น้ำพุกลม','⛲'],['pond','บ่อน้ำตกแต่ง','💧'],['rock_cluster','สวนหิน','🪨'],['flag','เสาธง','🚩'],['signpost','ป้ายบอกทาง','🪧'],['wood_deck','พื้นไม้','🟫'],['stone_path','แผ่นทางเดินหิน','🪨'],['tiles','พื้นลายตาราง','🔲'],

 ['flowers_round','แปลงดอกไม้ทรงกลม','🌸'],['flowers_ring','วงแหวนดอกไม้','🌼'],['flowers_red','พุ่มกุหลาบแดง','🌹'],['flowers_blue','สวนดอกไม้ฟ้า','🪻'],['flowers_white','พุ่มดอกไม้ขาว','🤍'],
 ['lavender','แปลงลาเวนเดอร์','🪻'],['sunflower','สวนทานตะวัน','🌻'],['tulips','แปลงทิวลิป','🌷'],['lotus','กอบัวประดับ','🪷'],['clover','พรมโคลเวอร์','🍀'],
 ['succulent','สวนไม้อวบน้ำ','🪴'],['cactus_round','กระบองเพชรกลม','🌵'],['cactus_tall','กระบองเพชรแขนง','🌵'],['agave','อากาเว่ประดับ','🌿'],['fern','กอเฟิร์น','🌿'],
 ['bamboo','กอไผ่','🎋'],['reed','กอธูปฤาษี','🌾'],['topiary_ball','พุ่มไม้ลูกบอล','🟢'],['topiary_spiral','พุ่มไม้เกลียว','🌲'],['topiary_cubes','พุ่มไม้ทรงเหลี่ยม','🌳'],
 ['pebble_bed','สวนกรวดขาว','⚪'],['rock_moss','หินมอส','🪨'],['rock_tall','หินตั้งประดับ','🪨'],['rock_stack','หินซ้อนสมดุล','🗿'],['sand_garden','สวนทรายญี่ปุ่น','🏜️'],
 ['pond_lotus','บ่อบัว','🪷'],['pond_reeds','บ่อน้ำกอหญ้า','💧'],['waterfall','น้ำตกสวนหิน','🏞️'],['stream','ลำธารประดับ','💦'],['crystal','กลุ่มผลึกประดับ','💎'],
 ['abstract_orbit','ประติมากรรมวงโคจร','🌀'],['abstract_obelisk','เสาประติมากรรม','🔷'],

 // Thai streetscape: decorative only, zero citizen or traffic effects.
 ['thai_grocery','ร้านโชห่วยไทย','🏪'],['thai_food_cart','รถเข็นอาหาร','🍜'],['thai_noodle_shop','ร้านก๋วยเตี๋ยว','🍲'],
 ['thai_coffee_shop','ร้านกาแฟเล็ก','☕'],['thai_fruit_stall','แผงผลไม้','🍍'],['thai_market_tables','โต๊ะและร่มร้านค้า','⛱️'],
 ['industrial_container','ตู้คอนเทนเนอร์','📦'],['industrial_pallets','กองพาเลทสินค้า','🪵'],['industrial_drums','ถังอุตสาหกรรม','🛢️'],
 ['industrial_guardhouse','ป้อมยามโรงงาน','🏭'],['industrial_loading_dock','ท่าโหลดสินค้า','🚚'],['industrial_fence','รั้วอุตสาหกรรม','🔩'],
 ['temple_gate','ซุ้มประตูวัด','⛩️'],['temple_ubosot','โบสถ์ไทย','🛕'],['temple_chedi','เจดีย์ไทย','🛕'],
 ['temple_sala','ศาลาวัด','🏯'],['temple_bell_tower','หอระฆัง','🔔'],['temple_guardians','สิงห์เฝ้าประตู','🦁'],
 ['temple_bodhi','ต้นโพธิ์','🌳'],
 ['landmark_city_gate','ประตูเมืองไทย','🏯'],['landmark_clocktower','หอนาฬิกาไทย','🕰️'],['landmark_monument','อนุสาวรีย์','🗿'],
 ['landmark_spirit_house','ศาลพระภูมิ','🏡'],['landmark_welcome_sign','ป้ายยินดีต้อนรับ','🪧'],['landmark_parliament','รัฐสภาไทย','🏛️'],

 // New themed decoration set: all are static, collision-free scene props.
 ['thai_canvas_awning','ผ้าใบบังแดดร้าน','⛱️'],['thai_cold_display','ตู้แช่เครื่องดื่ม','🧊'],['thai_icebox','ลังน้ำแข็ง','🧊'],
 ['thai_vegetable_baskets','เข่งผักและผลไม้','🥬'],['thai_drink_crates','ลังน้ำดื่ม','🥤'],['thai_motorbike','มอเตอร์ไซค์จอด','🛵'],
 ['thai_metal_table','โต๊ะเหล็กร้านอาหาร','🍽️'],['thai_plastic_chair','เก้าอี้พลาสติก','🪑'],
 ['industrial_forklift','โฟล์กลิฟต์จอด','🏗️'],['industrial_cone','กรวยจราจร','🚧'],['industrial_barrier','แบริเออร์โรงงาน','🚧'],
 ['industrial_zone_sign','ป้ายเขตโรงงาน','🪧'],['industrial_floodlight','ไฟสนามโรงงาน','💡'],['industrial_wrapped_pallet','พาเลทคลุมสินค้า','📦'],
 ['industrial_crates','ลังสินค้ากองซ้อน','📦'],['industrial_generator','เครื่องปั่นไฟ','⚙️'],
 ['temple_incense','กระถางธูป','🪔'],['temple_candles','เชิงเทียน','🕯️'],['temple_donation_box','ตู้บริจาค','💝'],
 ['temple_hanging_bell','ระฆังแขวน','🔔'],['temple_wall','กำแพงวัดไทย','🧱'],['temple_lantern','โคมวัด','🏮'],
 ['temple_naga','นาคประดับบันได','🐉'],['temple_shrine','ศาลาวัดเล็ก','🛕'],
 ['street_bus_stop','ป้ายรถเมล์พร้อมหลังคา','🚏'],['street_bench','ม้านั่งริมถนน','🪑'],['street_soi_sign','ป้ายซอย','🪧'],
 ['street_median_planter','กระบะต้นไม้เกาะกลาง','🌿'],['street_bollard_strip','แท่งกันรถเรียงแถว','🚧'],['street_vine_arch','ซุ้มไม้เลื้อย','🌿'],
 ['street_folding_barrier','แผงกั้นถนน','🚧'],['street_lightbox','กล่องไฟโฆษณา','💡'],
 ['nature_bush_pine','สนพุ่ม','🌲'],['nature_bush_banyan','ไทรพุ่ม','🌳'],['nature_thai_flower','พุ่มไม้ดอกไทย','🌺'],
 ['nature_lotus_bowl','บัวในอ่าง','🪷'],['nature_square_fountain','น้ำพุสี่เหลี่ยม','⛲'],['nature_zen_rocks','สวนหินขนาดเล็ก','🪨'],
 ['nature_park_cluster','สวนหย่อมสำเร็จรูป','🌱'],['nature_short_hedge','รั้วพุ่มไม้เตี้ย','🌿'],
].map(([key,name,icon])=>({key,name,icon}));
// Presentation-only groups. All existing decoration keys and save records remain unchanged.
const LANDSCAPE_GROUPS=[
 {key:'trees',name:'ต้นไม้',icon:'🌳',keys:TREE_KINDS.map(t=>t.key)},
 {key:'flowers',name:'ดอกไม้และแปลงดอก',icon:'🌺',keys:['flower_bed','flower_arch','flowers_round','flowers_ring','flowers_red','flowers_blue','flowers_white','lavender','sunflower','tulips','lotus','clover']},
 {key:'shrubs',name:'ไม้พุ่มและกระถาง',icon:'🪴',keys:['planter_square','planter_round','hedge','hedge_flower','fern','bamboo','reed','topiary_ball','topiary_spiral','topiary_cubes']},
 {key:'desert',name:'พืชทะเลทราย',icon:'🌵',keys:['succulent','cactus_round','cactus_tall','agave']},
 {key:'water',name:'บ่อน้ำและน้ำตก',icon:'💧',keys:['fountain','pond','pond_lotus','pond_reeds','waterfall','stream']},
 {key:'stone',name:'หินและสวนกรวด',icon:'🪨',keys:['rock_cluster','pebble_bed','rock_moss','rock_tall','rock_stack','sand_garden']},
 {key:'paths',name:'พื้นทางเดินและรั้ว',icon:'🧱',keys:['fence_white','fence_wood','fence_iron','gate','wood_deck','stone_path','tiles']},
 {key:'street',name:'อุปกรณ์ริมถนน',icon:'🚏',keys:['trash','mailbox','bollard','flag','signpost','street_bus_stop','street_bench','street_soi_sign','street_median_planter','street_bollard_strip','street_vine_arch','street_folding_barrier','street_lightbox']},
 {key:'lights',name:'โคมไฟ',icon:'💡',keys:['street_lamp','garden_lamp']},
 {key:'art',name:'งานศิลป์และรูปปั้น',icon:'🗿',keys:['statue','crystal','abstract_orbit','abstract_obelisk']},
 {key:'thai_street',name:'ร้านค้าไทย',icon:'🏪',keys:['thai_grocery','thai_food_cart','thai_noodle_shop','thai_coffee_shop','thai_fruit_stall','thai_market_tables','thai_canvas_awning','thai_cold_display','thai_icebox','thai_vegetable_baskets','thai_drink_crates','thai_motorbike','thai_metal_table','thai_plastic_chair']},
 {key:'thai_factory',name:'เขตโรงงาน',icon:'🏭',keys:['industrial_container','industrial_pallets','industrial_drums','industrial_guardhouse','industrial_loading_dock','industrial_fence','industrial_forklift','industrial_cone','industrial_barrier','industrial_zone_sign','industrial_floodlight','industrial_wrapped_pallet','industrial_crates','industrial_generator']},
 {key:'thai_temple',name:'วัดไทย',icon:'🛕',keys:['temple_gate','temple_ubosot','temple_chedi','temple_sala','temple_bell_tower','temple_guardians','temple_bodhi','temple_incense','temple_candles','temple_donation_box','temple_hanging_bell','temple_wall','temple_lantern','temple_naga','temple_shrine']},
 {key:'thai_landmark',name:'แลนด์มาร์กไทย',icon:'🏯',keys:['landmark_city_gate','landmark_clocktower','landmark_monument','landmark_spirit_house','landmark_welcome_sign','landmark_parliament']},
 {key:'nature_sets',name:'สวนและธรรมชาติ',icon:'🌱',keys:['nature_bush_pine','nature_bush_banyan','nature_thai_flower','nature_lotus_bowl','nature_square_fountain','nature_zen_rocks','nature_park_cluster','nature_short_hedge']},
 {key:'manage',name:'จัดวางและลบ',icon:'✋',keys:['landscapeSelect','treeRow','treeBrush','eraseTree','snapDecor']}
];
function landscapeGroupForTool(t){
 const key=t.startsWith('tree:')?t.slice(5):t;
 return LANDSCAPE_GROUPS.find(g=>g.keys.includes(key))?.key||null;
}
const RETIRED_DECOR_KINDS=["bench_wood","bench_iron","picnic","umbrella","play_swing","play_slide","gazebo","bike_rack"];
const LANDSCAPE_KINDS=[...TREE_KINDS,...DECOR_KINDS];
const LANDSCAPE_KIND_MAP=new Map(LANDSCAPE_KINDS.map(k=>[k.key,k]));
const DECOR_KIND_MAP=new Map(DECOR_KINDS.map(k=>[k.key,k]));
let movingLandscape=null,landscapeSnap=false,lastLandscapePick=null;
let landscapeRotation=0,landscapeQuickAnchor=null;
const landscapeQuickActions=$('landscapeQuickActions');
function rotateLandscape(recordOverride=null){if(mayorGuard())return false;
 const record=recordOverride||movingLandscape||(!tool.startsWith('tree:')&&selected?.kind==='landscape'&&selected.record);
 const item=record&&landscapeItem(record),kind=item?.kind||(tool.startsWith('tree:')?tool.slice(5):null);
 if(!LANDSCAPE_KIND_MAP.has(kind))return false;
 if(record?.auto&&!movingLandscape){
  const key=id(Math.floor(item.x),Math.floor(item.y)),rotations=state.autoTreeRotations??={};
  if(!(key in rotations)&&Object.keys(rotations).length>=6000){toast('บันทึกมุมหมุนต้นไม้ครบขีดจำกัดแล้วค่ะ');return false;}
  record.rotation=((rotations[key]||0)+1)%4;rotations[key]=record.rotation;state.landscapeVersion++;renderInspector();
 }
 else
 if(movingLandscape||!item)landscapeRotation=(landscapeRotation+1)%4;
 else{item.rotation=((item.rotation||0)+1)%4;state.landscapeVersion++;renderInspector();}
 if(hover){hover.decorationRotation=landscapeRotation;if(movingLandscape)hover.landscape={...landscapeItem(movingLandscape),rotation:landscapeRotation};}
 updateLandscapeQuickActions();return true;
}
const landscapeQuickCache={sig:'',w:180,h:48,left:NaN,top:NaN};
function updateLandscapeQuickActions(){
 if(!landscapeQuickActions)return;
 const placing=tool.startsWith('tree:'),moving=movingLandscape&&landscapeItem(movingLandscape);
 const record=!placing&&!moving&&selected?.kind==='landscape'?selected.record:null,item=record&&landscapeItem(record);
 const active=item||moving||(placing&&hover?{kind:tool.slice(5)}:null);
 if(!active||drag?.pan||$('dialog').open||window.SMGameAuthLocked){
  if(!landscapeQuickActions.hidden){landscapeQuickActions.hidden=true;landscapeQuickCache.sig='';}
  return;
 }
 const canRotate=LANDSCAPE_KIND_MAP.has(active.kind);
 if(!canRotate&&!item){landscapeQuickActions.hidden=true;landscapeQuickCache.sig='';return;}
 const rotation=item?.rotation??landscapeRotation;
 const sig=(canRotate?'1':'0')+(item?'1':'0')+':'+rotation+':'+view.w;
 if(landscapeQuickActions.hidden||landscapeQuickCache.sig!==sig){
  $('landscapeQuickRotate').hidden=!canRotate;$('landscapeQuickMove').hidden=!item;$('landscapeQuickDelete').hidden=!item;
  $('landscapeQuickRotate').setAttribute?.('aria-label','หมุนของตกแต่ง 90 องศา · ขณะนี้ '+(rotation*90)+' องศา');
  landscapeQuickActions.hidden=false;
  const rect=landscapeQuickActions.getBoundingClientRect?.();
  landscapeQuickCache.w=rect?.width||180;landscapeQuickCache.h=rect?.height||48;
  landscapeQuickCache.sig=sig;landscapeQuickCache.left=NaN;landscapeQuickCache.top=NaN;
 }
 const point=item?screen(item.x,item.y,8):hover?screen(hover.rawX??hover.x,hover.rawY??hover.y):null;
 if(!point){landscapeQuickActions.hidden=true;landscapeQuickCache.sig='';return;}
 const width=landscapeQuickCache.w,height=landscapeQuickCache.h;
 // Keep the controls still while the pointer approaches them, rather than chasing it.
 const near=placing&&!item&&landscapeQuickAnchor&&point[0]>=landscapeQuickAnchor.x-44&&point[0]<=landscapeQuickAnchor.x+width+36&&point[1]>=landscapeQuickAnchor.y-44&&point[1]<=landscapeQuickAnchor.y+height+36;
 if(!near)landscapeQuickAnchor={x:Math.round(Math.max(8,Math.min(view.w-width-8,point[0]+24))),y:Math.round(Math.max(8,Math.min(view.h-height-8,point[1]-height-12)))};
 if(landscapeQuickCache.left!==landscapeQuickAnchor.x){landscapeQuickActions.style.left=landscapeQuickAnchor.x+'px';landscapeQuickCache.left=landscapeQuickAnchor.x;}
 if(landscapeQuickCache.top!==landscapeQuickAnchor.y){landscapeQuickActions.style.top=landscapeQuickAnchor.y+'px';landscapeQuickCache.top=landscapeQuickAnchor.y;}
}
if(landscapeQuickActions){
 landscapeQuickActions.hidden=true;
 for(const name of ['pointerdown','pointerup','dblclick','contextmenu'])landscapeQuickActions.addEventListener(name,e=>e.stopPropagation());
 landscapeQuickActions.onclick=e=>{
  const action=e.target.closest?.('[data-landscape-action]')?.dataset.landscapeAction;if(!action)return;
  e.preventDefault?.();e.stopPropagation?.();
  if(action==='rotate')rotateLandscape();
  else if(action==='move'){const record=selected?.kind==='landscape'&&selected.record;if(record)beginMoveLandscape(record);}
  else if(action==='delete'){const record=selected?.kind==='landscape'&&selected.record;if(record&&deleteLandscape(record))toast('ลบของตกแต่งแล้วค่ะ');}
  updateLandscapeQuickActions();
 };
}
// Editor-only snap is OFF by default: new props can be placed freely to 0.01 world unit.
function landscapePlacement(x,y){
 return {x:landscapeSnap?Math.floor(x)+.5:Math.max(0,Math.min(W-.01,Math.round(x*100)/100)),
         y:landscapeSnap?Math.floor(y)+.5:Math.max(0,Math.min(H-.01,Math.round(y*100)/100))};
}
function landscapeItem(record){return record?.auto?record:state.plantedTrees.includes(record?.item)?record.item:null;}
function landscapeChoicesAt(x,y){
 if(renderer3d?.pickLandscapes)return renderer3d.pickLandscapes(x,y);
 if(renderer3d?.pickLandscape){const hit=renderer3d.pickLandscape(x,y);return hit?[hit]:[];}
 const hits=[];
 for(let i=state.plantedTrees.length-1;i>=0;i--){
  const item=state.plantedTrees[i],at=screen(item.x,item.y,DECOR_KIND_MAP.has(item.kind)?8:22),d=Math.hypot(at[0]-x,at[1]-y);
  if(d<18)hits.push({item,d});
 }
 hits.sort((a,b)=>a.d-b.d);
 return hits.map(hit=>({item:hit.item}));
}
function pickLandscapeAt(x,y){return landscapeChoicesAt(x,y)[0]||null;}
function selectLandscapeAt(x,y){
 const choices=landscapeChoicesAt(x,y);if(!choices.length){lastLandscapePick=null;return false;}
 const last=lastLandscapePick,same=last&&last.version===state.landscapeVersion&&
  Math.hypot(x-last.x,y-last.y)<15;
 const index=same?(last.index+1)%choices.length:0;
 lastLandscapePick={x,y,index,choices,version:state.landscapeVersion};
 selected={kind:'landscape',record:choices[index]};renderInspector();return true;
}
function selectNextLandscape(){
 if(!lastLandscapePick)return false;
 const {x,y}=lastLandscapePick;
 const choices=landscapeChoicesAt(x,y);if(choices.length<2)return false;
 const current=choices.findIndex(p=>p.item===selected?.record?.item&&p.auto===selected?.record?.auto);
 const index=(current+1)%choices.length;
 lastLandscapePick={x,y,index,choices,version:state.landscapeVersion};
 selected={kind:'landscape',record:choices[index]};renderInspector();return true;
}
function deleteLandscape(record){if(mayorGuard())return false;
 const item=landscapeItem(record);if(!item)return false;
 if(record.auto){const hidden=new Set(state.hiddenAutoTrees||[]);hidden.add(id(Math.floor(item.x),Math.floor(item.y)));state.hiddenAutoTrees=[...hidden].slice(-6000);}
 else state.plantedTrees.splice(state.plantedTrees.indexOf(item),1);
 state.landscapeVersion++;lastLandscapePick=null;selected=null;movingLandscape=null;$('cancelMoveBuilding').hidden=true;$('inspector').classList.add('hidden');return true;
}
function moveLandscape(record,x,y,rotation=null){if(mayorGuard())return false;
 const item=landscapeItem(record);if(!item||!landscapeClear(x,y)||!sheetUnlocked(x,y))return false;
 const {x:tx,y:ty}=landscapePlacement(x,y);
 let moved=item;
 if(record.auto){if(state.plantedTrees.length>=4000)return false;const hidden=new Set(state.hiddenAutoTrees||[]);hidden.add(id(Math.floor(item.x),Math.floor(item.y)));state.hiddenAutoTrees=[...hidden].slice(-6000);moved={x:tx,y:ty,kind:item.kind};state.plantedTrees.push(moved);}
 else{item.x=tx;item.y=ty;}
 if(rotation!==null&&LANDSCAPE_KIND_MAP.has(moved.kind))moved.rotation=((rotation%4)+4)%4;
 state.landscapeVersion++;selectTool('hand');selected={kind:'landscape',record:{item:moved}};renderInspector();return true;
}
function beginMoveLandscape(record){
 if(!landscapeItem(record))return false;
 selectTool('landscapeSelect');movingLandscape=record;landscapeRotation=landscapeItem(record).rotation||0;landscapeQuickAnchor=null;selected=null;$('inspector').classList.add('hidden');$('cancelMoveBuilding').hidden=false;
 $('hint').textContent='ย้ายต้นไม้หรือของตกแต่ง · แตะตำแหน่งใหม่บนแผนที่ · Esc เพื่อยกเลิก';return true;
}
function renderLandscapeInspector(){
 const record=selected?.record,item=landscapeItem(record);
 $('inspector').classList.add('hidden');$('inspectContent').innerHTML='';
 if(!item){selected=null;if(landscapeQuickActions)landscapeQuickActions.hidden=true;return;}
 if(landscapeQuickActions)landscapeQuickActions.setAttribute?.('aria-label','จัดการ'+(LANDSCAPE_KIND_MAP.get(item.kind)?.name||'ของตกแต่ง'));
 updateLandscapeQuickActions();
}
let currentTreeKind='shade';
function landscapeClear(x,y){
 return Number.isFinite(x)&&Number.isFinite(y)&&valid(Math.floor(x),Math.floor(y))&&!isPhuketWaterTile(x,y);
}
function plantLandscape(x,y,kind=currentTreeKind,rotation=landscapeRotation){if(mayorGuard())return false;
 if(!LANDSCAPE_KIND_MAP.has(kind)||!landscapeClear(x,y)||!sheetUnlocked(x,y)||state.plantedTrees.length>=4000)return false;
 const {x:tx,y:ty}=landscapePlacement(x,y);
 // Overlap is intentional. Only the total limit protects rendering and save size.
 state.plantedTrees.push({x:tx,y:ty,kind,rotation:((rotation%4)+4)%4});state.landscapeVersion++;
 return true;
}
function eraseLandscape(x,y){
 let nearest=-1,distance=1.8;
 state.plantedTrees.forEach((t,i)=>{const d=Math.hypot(t.x-x,t.y-y);if(d<distance){distance=d;nearest=i;}});
 if(nearest>=0){state.plantedTrees.splice(nearest,1);state.landscapeVersion++;return true;}
 // The automatic forest is procedural: store an exclusion mask, never delete a road or a building.
 const hidden=new Set(state.hiddenAutoTrees||[]);
 const xx=Math.floor(x),yy=Math.floor(y),before=hidden.size;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const ax=xx+dx,ay=yy+dy;if(valid(ax,ay))hidden.add(id(ax,ay));
 }
 if(hidden.size===before)return false;
 state.hiddenAutoTrees=[...hidden].slice(-6000);state.landscapeVersion++;return true;
}
function plantLandscapeStroke(d,x,y,spacing=2){
 const p=world(x,y),x1=Math.floor(p[0]),y1=Math.floor(p[1]),steps=Math.max(Math.abs(x1-d.x),Math.abs(y1-d.y)),count=Math.max(1,Math.ceil(steps/spacing));let planted=0;
 for(let i=0;i<=count;i++){const xx=Math.round(d.x+(x1-d.x)*i/count),yy=Math.round(d.y+(y1-d.y)*i/count);if(spacing<=1.2){
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    if(dx*dx+dy*dy>4||(i+dx*5+dy*3)%3===0)continue;
    if(plantLandscape(xx+dx,yy+dy))planted++;
   }
  }else if(plantLandscape(xx,yy))planted++;}
 return planted;
}
function drawPlantedTrees2D(){
 if(graphicQuality==='low')return;
 for(const t of state.plantedTrees||[]){if(!landscapeClear(t.x,t.y))continue;const a=screen(t.x,t.y);if(DECOR_KIND_MAP.has(t.kind)){ctx.save();ctx.font=Math.max(12,22*cam.z)+'px sans-serif';ctx.textAlign='center';ctx.fillText(DECOR_KIND_MAP.get(t.kind).icon,a[0],a[1]);ctx.restore();continue;}if(a[0]<-60||a[0]>view.w+60||a[1]<-60||a[1]>view.h+60)continue;tree(t.x,t.y,t.kind==='shrub'?.44:t.kind==='banyan'?1.4:t.kind==='palm'?1.15:1);}
}
const categories=[['roads','ถนน'],['home','ที่อยู่อาศัย'],['work','งานและโรงงาน'],['food','ร้านค้าและอาหาร'],['leisure','พักผ่อน'],['landscape','ต้นไม้และตกแต่ง']];
/* Separate WHAT to do (main dock group) from WHICH tool to use.
   category and tool retain their original keys for save/simulation compatibility. */
const dockGroups=[
 {key:'build',icon:'🏗️',name:'สร้างเมือง',categories:['roads','home','work','food','leisure','landscape']}
];
let dockGroup='build';
// Lightweight origin → destination congestion analytics (no routing or movement mutations).
const TRAFFIC_PAIR_MAX_ROUTES=3000,TRAFFIC_PAIR_MAX_TRIPS=16000,TRAFFIC_PAIR_SAMPLE_MINUTES=5;
const trafficPair={day:null,today:new Map(),previous:null,delays:new Map(),reported:new Set(),incidents:new Set(),lastSample:-Infinity,period:'now',sort:'minutes',panel:null,markers:null,focus:null,rows:[],lastDraw:0};


function trafficPairRoll(day){
 if(trafficPair.day===day)return;
 if(trafficPair.day!=null&&day>trafficPair.day){
  // Flush the closing day's unsampled tail before replacing its baseline.
  for(const v of state.vehicles.values())trafficPairCollectVehicle(v);
  const rows=[...trafficPair.today.values()].sort((a,b)=>b.minutes-a.minutes).slice(0,400);
  trafficPair.previous={day:trafficPair.day,rows};
 }else if(trafficPair.day!=null)trafficPair.previous=null;
 trafficPair.day=day;trafficPair.today=new Map();trafficPair.delays=new Map();
 trafficPair.reported=new Set();trafficPair.incidents=new Set();
 // Existing trips are a baseline, not freshly accumulated waiting time.
 for(const v of state.vehicles.values())if(Number.isFinite(v.congestionMinutes))trafficPair.delays.set(v.id,Math.max(0,v.congestionMinutes));
 trafficPair.lastSample=state.time-TRAFFIC_PAIR_SAMPLE_MINUTES;
}

function trafficPairReset(){
 trafficPair.day=null;trafficPair.today=new Map();trafficPair.previous=null;
 trafficPair.delays=new Map();trafficPair.reported=new Set();trafficPair.incidents=new Set();
 trafficPair.lastSample=-Infinity;trafficPair.period='now';trafficPair.focus=null;
 trafficPair.rows=[];trafficPair.lastDraw=0;
 if(trafficPair.markers){trafficPair.markers.remove();trafficPair.markers=null;}
 if(trafficPair.panel)trafficPair.panel.hidden=!heat;
}

// Share accumulation between periodic samples and a trip's final update.
function trafficPairCollectVehicle(v){
 if(!v||!state.buildings.has(v.fromId)||!state.buildings.has(v.toId)||v.fromId===v.toId)return;
 const delay=Number(v.congestionMinutes)||0;
 if(!Number.isFinite(delay)||delay<=0)return;
 const before=trafficPair.delays.get(v.id)||0,delta=Math.max(0,delay-before);
 if(delta<=0)return;
 const key=v.fromId+'>'+v.toId;
 let row=trafficPair.today.get(key);
 if(!row){
  if(trafficPair.today.size>=TRAFFIC_PAIR_MAX_ROUTES)return;
  row={fromId:v.fromId,toId:v.toId,from:buildingName(v.fromId),to:buildingName(v.toId),cars:0,minutes:0,incidents:0};
  trafficPair.today.set(key,row);
 }
 trafficPair.delays.set(v.id,delay);
 if(!trafficPair.reported.has(v.id)){trafficPair.reported.add(v.id);row.cars++;}
 row.minutes+=delta;
 if((v.phase==='stuck'||v.routeMissing||v.departureNoRoute)&&!trafficPair.incidents.has(v.id)){
  trafficPair.incidents.add(v.id);row.incidents++;
 }
}
function trafficPairFinalize(v){
 const first=trafficPair.day==null,day=performanceDay();
 if(trafficPair.day!==day)trafficPairRoll(day);
 if(first)trafficPair.delays.delete(v.id);
 trafficPairCollectVehicle(v);
}
function trafficPairCollect(){
 if(!state?.vehicles||state.time-trafficPair.lastSample<TRAFFIC_PAIR_SAMPLE_MINUTES)return;
 const day=performanceDay();if(trafficPair.day!==day)trafficPairRoll(day);
 trafficPair.lastSample=state.time;
 for(const v of state.vehicles.values())trafficPairCollectVehicle(v);
 // Bounded per-day memory: old completed IDs are never reused in a city.
 if(trafficPair.delays.size>TRAFFIC_PAIR_MAX_TRIPS){
  for(const vehicleId of trafficPair.delays.keys()){
   if(state.vehicles.has(vehicleId))continue;
   trafficPair.delays.delete(vehicleId);
   if(trafficPair.delays.size<=TRAFFIC_PAIR_MAX_TRIPS-1000)break;
  }
 }
}

function trafficPairSnapshot(){
 const saveRows=rows=>rows.slice(0,400).map(r=>({fromId:r.fromId,toId:r.toId,from:r.from,to:r.to,cars:r.cars,minutes:r.minutes,incidents:r.incidents}));
 return {version:1,day:trafficPair.day,today:saveRows([...trafficPair.today.values()].sort((a,b)=>b.minutes-a.minutes)),previous:trafficPair.previous?{day:trafficPair.previous.day,rows:saveRows(trafficPair.previous.rows)}:null,reported:[...trafficPair.reported].slice(-TRAFFIC_PAIR_MAX_TRIPS)};
}

function trafficPairRestore(raw){
 trafficPairReset();
 const safeRow=r=>r&&Number.isSafeInteger(r.fromId)&&Number.isSafeInteger(r.toId)&&r.fromId!==r.toId&&
 typeof r.from==='string'&&r.from.length<=120&&typeof r.to==='string'&&r.to.length<=120&&
 Number.isFinite(r.cars)&&r.cars>=0&&Number.isFinite(r.minutes)&&r.minutes>=0&&
 Number.isFinite(r.incidents)&&r.incidents>=0?
 {fromId:r.fromId,toId:r.toId,from:r.from,to:r.to,cars:Math.min(1e7,r.cars),minutes:Math.min(1e9,r.minutes),incidents:Math.min(1e7,r.incidents)}:null;
 const list=rows=>Array.isArray(rows)?rows.slice(0,400).map(safeRow).filter(Boolean):[];
 if(raw?.version===1&&Number.isSafeInteger(raw.day)){
  trafficPair.day=raw.day;
  trafficPair.today=new Map(list(raw.today).map(r=>[r.fromId+'>'+r.toId,r]));
  if(raw.previous&&Number.isSafeInteger(raw.previous.day))trafficPair.previous={day:raw.previous.day,rows:list(raw.previous.rows)};
  trafficPair.reported=new Set(Array.isArray(raw.reported)?raw.reported.slice(0,TRAFFIC_PAIR_MAX_TRIPS).filter(Number.isSafeInteger):[]);
 }else trafficPair.day=performanceDay();
 for(const v of state.vehicles.values())if(Number.isFinite(v.congestionMinutes))trafficPair.delays.set(v.id,Math.max(0,v.congestionMinutes));
 trafficPair.lastSample=state.time;
}

function trafficPairCurrent(){
 const rows=new Map();
 for(const v of state.vehicles.values()){
  if(!state.buildings.has(v.fromId)||!state.buildings.has(v.toId)||v.fromId===v.toId)continue;
  if(['air_lift','air_cruise','air_land','warp_charge'].includes(v.phase))continue;
  const wait=Math.max(0,Number(v.wait)||0);
  const incident=v.phase==='stuck'||v.routeMissing||v.departureNoRoute;
  if(!incident&&wait<3)continue;
  const key=v.fromId+'>'+v.toId;
  let row=rows.get(key);
  if(!row){row={fromId:v.fromId,toId:v.toId,from:buildingName(v.fromId),to:buildingName(v.toId),cars:0,minutes:0,incidents:0};rows.set(key,row);}
  row.cars++;row.minutes+=wait;if(incident)row.incidents++;
 }
 return [...rows.values()];
}

function trafficPairEnsurePanel(){
 if(trafficPair.panel?.isConnected)return trafficPair.panel;
 if(!document.getElementById('trafficPairStyle')){
  const style=document.createElement('style');style.id='trafficPairStyle';
  style.textContent=`
#trafficPairDashboard{position:fixed;z-index:120;right:14px;top:85px;width:min(398px,calc(100vw - 28px));max-height:min(76dvh,760px);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(175,198,217,.26);border-radius:19px;background:rgba(16,24,34,.95);box-shadow:0 14px 50px rgba(0,0,0,.38);color:#f2f7fc;font:13px system-ui,-apple-system,sans-serif;backdrop-filter:blur(18px)}
#trafficPairDashboard[hidden]{display:none!important}
#trafficPairDashboard button{font:inherit;cursor:pointer}
#trafficPairDashboard .tp-head{display:flex;align-items:flex-start;justify-content:space-between;padding:16px 15px 10px;gap:10px}
#trafficPairDashboard .tp-title{font-size:15px;font-weight:750;letter-spacing:.01em}
#trafficPairDashboard .tp-sub{font-size:11px;color:#9bb0c3;margin-top:4px}
#trafficPairDashboard .tp-close{border:0;background:#29384a;color:white;border-radius:9px;min-width:32px;min-height:32px}
#trafficPairDashboard .tp-tabs,#trafficPairDashboard .tp-sort{display:flex;gap:5px;padding:0 13px 10px}
#trafficPairDashboard .tp-tabs button,#trafficPairDashboard .tp-sort button{flex:1;padding:8px 5px;border:1px solid rgba(167,192,218,.17);border-radius:9px;color:#b9cad9;background:#223044;font-size:11px}
#trafficPairDashboard button.tp-active{background:#275a81;color:#fff;border-color:#4e9ed4}
#trafficPairDashboard button:disabled{opacity:.37;cursor:default}
#trafficPairDashboard .tp-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;padding:0 13px 10px}
#trafficPairDashboard .tp-metric{background:#202f40;border-radius:10px;padding:9px 6px;text-align:center}
#trafficPairDashboard .tp-number{font-size:16px;font-weight:740;font-variant-numeric:tabular-nums}
#trafficPairDashboard .tp-label{font-size:10px;color:#b2c3d2;margin-top:3px}
#trafficPairDashboard .tp-rows{overflow-y:auto;overscroll-behavior:contain;min-height:60px;padding:1px 12px 12px;flex:1}
#trafficPairDashboard .tp-route{display:block;width:100%;padding:10px 9px;margin-bottom:7px;text-align:left;border:1px solid rgba(157,180,204,.12);border-radius:10px;background:#1b2938;color:#edf5fb}
#trafficPairDashboard .tp-route:hover,#trafficPairDashboard .tp-route:focus-visible{border-color:#68acd4;background:#25384b}
#trafficPairDashboard .tp-route-top{display:flex;justify-content:space-between;gap:6px;align-items:center}
#trafficPairDashboard .tp-place{font-weight:600;font-size:12px;line-height:1.45;overflow-wrap:anywhere}
#trafficPairDashboard .tp-duration{color:#ffbc83;font-weight:750;white-space:nowrap}
#trafficPairDashboard .tp-route-small{margin-top:6px;color:#afc2d1;font-size:11px}
#trafficPairDashboard .tp-track{height:4px;border-radius:3px;background:#31455a;margin-top:8px;overflow:hidden}
#trafficPairDashboard .tp-bar{display:block;height:100%;background:linear-gradient(90deg,#5da7c9,#e99065);border-radius:3px}
#trafficPairDashboard .tp-empty{text-align:center;color:#a8bfcc;padding:24px 10px}
#trafficPairDashboard .tp-foot{padding:10px 13px 13px;border-top:1px solid rgba(175,198,217,.16);font-size:10px;color:#91aabe;line-height:1.45}
.traffic-pair-marker{position:fixed;z-index:85;pointer-events:none;transform:translate(-50%,-50%);border:2px solid #48b9ec;box-shadow:0 0 0 4px rgba(72,185,236,.22),0 0 18px rgba(40,172,234,.5);border-radius:50%;width:28px;height:28px}
.traffic-pair-marker:after{position:absolute;content:attr(data-label);display:block;white-space:nowrap;top:-26px;left:50%;transform:translateX(-50%);background:#103248;color:#fff;border-radius:6px;padding:3px 7px;font:700 11px system-ui}
.traffic-pair-marker.tp-end{border-color:#f2aa69;box-shadow:0 0 0 4px rgba(242,170,105,.2),0 0 18px rgba(242,170,105,.5)}
@media(max-width:640px){#trafficPairDashboard{top:auto;bottom:74px;left:9px;right:9px;width:auto;max-height:min(56dvh,470px);border-radius:16px}#trafficPairDashboard .tp-head{padding:12px 12px 8px}#trafficPairDashboard .tp-title{font-size:14px}#trafficPairDashboard .tp-route{padding:8px}}
`;document.head.appendChild(style);
 }
 const panel=document.createElement('aside');panel.id='trafficPairDashboard';panel.hidden=true;panel.setAttribute('aria-label','แดชบอร์ดวิเคราะห์รถติด');
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tpClose==='1'){if(heat)toggleTrafficHeat();return;}
  if(b.dataset.tpPeriod){trafficPair.period=b.dataset.tpPeriod;trafficPair.lastDraw=0;trafficPairPaint(true);return;}
  if(b.dataset.tpSort){trafficPair.sort=b.dataset.tpSort;trafficPair.lastDraw=0;trafficPairPaint(true);return;}
  if(b.dataset.tpFocus!=null){const row=trafficPair.rows[Number(b.dataset.tpFocus)];if(row)trafficPairFocus(row);}
 });
 document.body.appendChild(panel);trafficPair.panel=panel;return panel;
}

function trafficPairFocus(row){
 const from=state.buildings.get(row.fromId),to=state.buildings.get(row.toId);
 if(!from||!to){toast('ตึกต้นทางหรือปลายทางถูกรื้อไปแล้วค่ะ');return;}
 const center=b=>({x:b.x+(CATALOG[b.key]?.plotWidth||1)/2,y:b.y+(CATALOG[b.key]?.plotHeight||1)/2});
 const a=center(from),b=center(to);
 follow=null;cam.x=(a.x+b.x)/2;cam.y=(a.y+b.y)/2;
 trafficPair.focus={fromId:row.fromId,toId:row.toId};
 trafficPairPositionMarkers();toast('โฟกัสอาคารต้นทางและปลายทางแล้วค่ะ');
}

function trafficPairPositionMarkers(){
 if(!heat||!trafficPair.focus){
  if(trafficPair.markers){trafficPair.markers.remove();trafficPair.markers=null;}return;
 }
 if(!trafficPair.markers){
  trafficPair.markers=document.createElement('div');
  trafficPair.markers.innerHTML='<div class="traffic-pair-marker tp-start" data-label="ต้นทาง"></div><div class="traffic-pair-marker tp-end" data-label="ปลายทาง"></div>';
  document.body.appendChild(trafficPair.markers);
 }
 const nodes=trafficPair.markers.children;
 for(let i=0;i<2;i++){
  const bid=i?trafficPair.focus.toId:trafficPair.focus.fromId;
  const b=state.buildings.get(bid),node=nodes[i];
  if(!b){node.hidden=true;continue;}
  const p=screen(b.x+(CATALOG[b.key]?.plotWidth||1)/2,b.y+(CATALOG[b.key]?.plotHeight||1)/2);
  node.hidden=!p||!Number.isFinite(p[0])||!Number.isFinite(p[1])||p[0]<0||p[0]>innerWidth||p[1]<0||p[1]>innerHeight;
  if(!node.hidden){node.style.left=p[0]+'px';node.style.top=p[1]+'px';}
 }
}

function trafficPairPaint(force=false){
 if(!heat){if(trafficPair.panel)trafficPair.panel.hidden=true;trafficPairPositionMarkers();return;}
 const panel=trafficPairEnsurePanel();panel.hidden=false;
 trafficPairPositionMarkers();
 const now=performance.now();if(!force&&now-trafficPair.lastDraw<1400)return;
 trafficPair.lastDraw=now;
 const current=trafficPair.period==='now',prev=trafficPair.period==='previous';
 if(prev&&!trafficPair.previous)trafficPair.period='today';
 const rows=(trafficPair.period==='now'?trafficPairCurrent():trafficPair.period==='previous'?(trafficPair.previous?.rows||[]):[...trafficPair.today.values()]);
 rows.sort((a,b)=>trafficPair.sort==='cars'?b.cars-a.cars||b.minutes-a.minutes:b.minutes-a.minutes||b.cars-a.cars);
 const display=rows.slice(0,10),top=Math.max(1,...display.map(r=>trafficPair.sort==='cars'?r.cars:r.minutes));
 trafficPair.rows=display;
 const allCars=rows.reduce((sum,r)=>sum+r.cars,0),allMin=rows.reduce((sum,r)=>sum+r.minutes,0),allIncidents=rows.reduce((sum,r)=>sum+r.incidents,0);
 const fmtNum=n=>Math.round(n).toLocaleString('th-TH');
 const tab=(period,label,disabled=false)=>'<button type="button" data-tp-period="'+period+'"'+(trafficPair.period===period?' class="tp-active"':'')+(disabled?' disabled':'')+'>'+label+'</button>';
 const sort=(kind,label)=>'<button type="button" data-tp-sort="'+kind+'"'+(trafficPair.sort===kind?' class="tp-active"':'')+'>'+label+'</button>';
 const list=display.length?display.map((r,i)=>{
  const value=trafficPair.sort==='cars'?r.cars:r.minutes;
  const width=Math.max(4,Math.min(100,Math.round(value/top*100)));
  return '<button type="button" class="tp-route" data-tp-focus="'+i+'"><span class="tp-route-top"><span class="tp-place">'+(i+1)+'. '+escapeSaveText(r.from)+' → '+escapeSaveText(r.to)+'</span><span class="tp-duration">'+fmtNum(r.minutes)+' นาที</span></span><span class="tp-route-small">'+fmtNum(r.cars)+' คัน'+(r.cars?' · รอเฉลี่ย '+fmtNum(r.minutes/r.cars)+' นาที':'')+(r.incidents?' · ค้างผิดปกติ '+fmtNum(r.incidents)+' คัน':'')+'</span><span class="tp-track"><span class="tp-bar" style="width:'+width+'%"></span></span></button>';
 }).join(''):'<div class="tp-empty">ยังไม่พบรถติดระหว่างอาคารในช่วงเวลานี้</div>';
 const body='<div class="tp-head"><div><div class="tp-title">🚗 วิเคราะห์รถติดระหว่างตึก</div><div class="tp-sub">อันดับเส้นทางจากต้นทาง → ปลายทาง</div></div><button type="button" class="tp-close" data-tp-close="1" aria-label="ปิดแดชบอร์ด">✕</button></div>'+
 '<div class="tp-tabs">'+tab('now','ขณะนี้')+tab('today','วันนี้')+tab('previous','เมื่อวาน',!trafficPair.previous)+'</div>'+
 '<div class="tp-metrics"><div class="tp-metric"><div class="tp-number">'+fmtNum(allCars)+'</div><div class="tp-label">รถที่ได้รับผลกระทบ</div></div><div class="tp-metric"><div class="tp-number">'+fmtNum(allMin)+'</div><div class="tp-label">นาทีรถติดรวม</div></div><div class="tp-metric"><div class="tp-number">'+fmtNum(allIncidents)+'</div><div class="tp-label">ค้างผิดปกติ</div></div></div>'+
 '<div class="tp-sort">'+sort('minutes','เรียงตามเวลาติดรวม')+sort('cars','เรียงตามจำนวนรถ')+'</div>'+
 '<div class="tp-rows">'+list+'</div><div class="tp-foot">เฉพาะเที่ยวระหว่างอาคาร · '+(trafficPair.period==='now'?'รถที่รออย่างน้อย 3 นาทีเกมหรือค้างอยู่':trafficPair.period==='previous'?'ข้อมูลวันที่เก็บไว้ก่อนหน้า':'สะสมทุก 5 นาทีเกม ตั้งแต่เริ่มเก็บข้อมูล')+' · แตะรายการเพื่อโฟกัสอาคารบนแผนที่</div>';
 const oldScroll=panel.querySelector('.tp-rows')?.scrollTop||0;
 panel.innerHTML=body;
 const scroller=panel.querySelector('.tp-rows');if(scroller)scroller.scrollTop=oldScroll;
}

function trafficPairToggle(){
 if(!heat){if(trafficPair.panel)trafficPair.panel.hidden=true;trafficPair.focus=null;trafficPairPositionMarkers();return;}
 trafficPairEnsurePanel();trafficPairPaint(true);
}
function toggleTrafficHeat(){heat=!heat;renderTools();trafficPairToggle();}

// Admin-only, local diagnostics. Never included in city saves or sent to the cloud.
const TRAVEL_LOG_PREFIX='smcity-travel-log-v1:';
let travelLog=null,travelRecording=false,travelLogNotice='',travelLastSave=0,travelLastSample=-Infinity;
function travelLogAdmin(){return String(window.SMGameAccount?.user?.email||'').toLowerCase()==='sumoskb@hotmail.com';}
function travelLogStore(){
 if(!travelLogAdmin()||!travelLog)return false;
 try{localStorage.setItem(TRAVEL_LOG_PREFIX+travelLog.id,JSON.stringify(travelLog));travelLastSave=Date.now();return true;}
 catch(e){travelLogNotice='บันทึกในเบราว์เซอร์ไม่ได้หรือพื้นที่เต็ม กรุณาดาวน์โหลดไฟล์เก็บไว้';return false;}
}
function travelLogSample(){
 if(!travelRecording||!travelLogAdmin())return;
 if(travelLog.samples.length>=1000){travelLogStop('ครบขีดจำกัดตัวอย่างเมือง');return;}
 const s=computeStats(),problems={};
 for(const c of state.citizens.values())if(c.resident&&!c.removed&&c.problem)problems[c.problem]=(problems[c.problem]||0)+1;
 travelLog.samples.push({at:state.time,population:s.pop,happiness:s.happy,waiting:s.waiting,vehicles:state.vehicles.size,unemployed:s.unemployed,serviceNeed:s.serviceNeed,flow:s.flow,problems});
 travelLastSample=state.time;
}
function travelLogEvent(type,data){
 if(!travelRecording)return;
 if(!travelLogAdmin()){travelRecording=false;travelLog=null;return;}
 if(travelLog.events.length>=10000){travelLogStop('ครบ 10,000 เหตุการณ์ กรุณาเริ่มรอบใหม่');return;}
 travelLog.events.push({type,at:state.time,...data});
}
function travelLogVehicle(v){return{vehicleId:v.id,citizenId:v.citizenId??null,kind:v.kind,fromId:v.fromId??null,toId:v.toId??null,origin:trackingOrigin(v),destination:trackingDestination(v),startedAt:Number.isFinite(v.startedAt)?v.startedAt:null,deadline:Number.isFinite(v.deadline)?v.deadline:null,congestionMinutes:v.congestionMinutes||0,phase:v.phase||null,stopReason:v.stopReason||''};}
function travelLogResult(c,v,record){
 if(!travelRecording)return;
 travelLogEvent('result',{...travelLogVehicle(v),...record,citizenId:c.id,happiness:c.happy,duration:Number.isFinite(v.startedAt)?Math.max(0,(v.arrivedAt??state.time)-v.startedAt):null});
}
function travelLogStop(reason='หยุดโดยผู้ใช้'){
 if(!travelLog||!travelRecording)return;
 if(travelLogAdmin()&&travelLog.samples.length<1000)travelLogSample();
 travelRecording=false;travelLog.endedAt=new Date().toISOString();travelLog.endGameTime=state.time;travelLog.stopReason=reason;
 if(travelLogAdmin())travelLogStore();
}
function travelLogStart(){
 if(!travelLogAdmin()||travelRecording)return;
 if(travelLog&&!travelLogStore()){openTravelLog();return;}
 travelLog={format:'SMCityTravelLog',version:1,id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9),city:state.city,startedAt:new Date().toISOString(),startGameTime:state.time,endedAt:null,endGameTime:null,stopReason:'',events:[],samples:[]};
 travelLogNotice='';travelRecording=true;travelLastSample=-Infinity;travelLogSample();
 for(const v of state.vehicles.values())travelLogEvent('active_at_start',travelLogVehicle(v));
 if(!travelLogStore()){travelRecording=false;travelLog.stopReason='บันทึกในเครื่องไม่ได้';}
 openTravelLog();
}
function travelLogValidate(value){
 if(!value||value.format!=='SMCityTravelLog'||value.version!==1||!Array.isArray(value.events)||value.events.length>10000||!Array.isArray(value.samples)||value.samples.length>1000)throw Error('รูปแบบไฟล์ Log ไม่ถูกต้อง');
 const finite=n=>typeof n==='number'&&Number.isFinite(n),text=v=>typeof v==='string'&&v.length<=500;
 if(!text(value.city)||!text(value.startedAt)||!finite(value.startGameTime))throw Error('ข้อมูลหัวรายงานไม่ถูกต้อง');
 const types=['trip_start','active_at_start','result','arrival','cancel','happiness'];
 for(const e of value.events){
  if(!e||!types.includes(e.type)||!finite(e.at))throw Error('เหตุการณ์ในไฟล์ไม่ถูกต้อง');
  if(e.type==='happiness'&&!finite(e.delta))throw Error('ข้อมูลการเปลี่ยนPerformanceไม่ครบ');
  for(const k of ['duration','delta','happiness','before','after','congestionMinutes','startedAt','deadline'])if(e[k]!=null&&!finite(e[k]))throw Error('ตัวเลขในไฟล์ไม่ถูกต้อง');
  for(const k of ['reason','outcome','origin','destination','kind','stopReason'])if(e[k]!=null&&!text(e[k]))throw Error('ข้อความในไฟล์ยาวเกินกำหนด');
 }
 for(const s of value.samples)if(!s||!finite(s.at)||!finite(s.happiness)||!finite(s.population))throw Error('สถิติเมืองไม่ถูกต้อง');
 return value;
}
function travelLogSummary(log){
 const results=log.events.filter(e=>e.type==='result'),durations=results.filter(e=>['ontime','late','missed'].includes(e.outcome)&&Number.isFinite(e.duration)).map(e=>e.duration).sort((a,b)=>a-b);
 const changes=log.events.filter(e=>e.type==='happiness'),reasons=new Map();
 for(const e of changes)if(e.delta<0){const r=e.reason||'ไม่ระบุเหตุผล',old=reasons.get(r)||{count:0,loss:0};old.count++;old.loss-=e.delta;reasons.set(r,old);}
 return{results:results.length,late:results.filter(e=>e.outcome==='late').length,failed:results.filter(e=>['missed','cancelled','unavailable'].includes(e.outcome)).length,average:durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:null,p95:durations.length?durations[Math.ceil(durations.length*.95)-1]:null,delta:changes.reduce((s,e)=>s+e.delta,0),reasons:[...reasons].sort((a,b)=>b[1].loss-a[1].loss)};
}
function travelLogPanel(){
 if(!travelLogAdmin())return'';
 const log=travelLog,s=log?travelLogSummary(log):null,first=log?.samples[0],last=log?.samples.at(-1),num=n=>Number.isFinite(n)?n.toFixed(1):'—';
 return '<p role="status">'+(travelRecording?'🔴 กำลังบันทึก · กลับไปเล่นได้เลย':log?'บันทึกหยุดแล้ว':'พร้อมเริ่มบันทึก')+'</p>'+
 (log?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:16px 0">'+[
 ['เหตุการณ์',log.events.length],['ประชากร',last?.population??'—'],['Performance',num(first?.happiness)+' → '+num(last?.happiness)+'%'],['ผลการเดินทาง',s.results],['มาสาย / ไม่สำเร็จ',s.late+' / '+s.failed],['เวลาเฉลี่ย / P95',num(s.average)+' / '+num(s.p95)+' นาที']
 ].map(([title,val])=>'<div style="padding:12px;border:1px solid #8b9d9b55;border-radius:12px"><small>'+title+'</small><br><strong>'+val+'</strong></div>').join('')+'</div><p>'+escapeSaveText(log.city)+' · '+escapeSaveText(log.startedAt)+' · '+escapeSaveText(log.stopReason||'')+'</p><h3>สาเหตุที่เสียPerformance</h3>'+
 (s.reasons.length?s.reasons.slice(0,8).map(([reason,r])=>'<p>'+escapeSaveText(reason)+' · '+r.count+' ครั้ง · −'+num(r.loss)+' แต้มรวม</p>').join(''):'<p>ยังไม่พบเหตุการณ์ลดPerformanceในรอบนี้</p>'):'')+
 '<p style="font-size:12px;opacity:.8">ค่าเริ่มต้นปิด · เก็บ Log รายเที่ยวเฉพาะเมื่อกดเริ่มรอบใหม่เท่านั้น และหยุดทันทีเมื่อกดหยุด · หน่วยเวลาเป็นนาทีในเกม · P95 คือเวลาที่ 95% ของเที่ยวที่มีผลลัพธ์ใช้ไม่เกิน · ผลที่ยังไม่ออกจะไม่รวมค่าเฉลี่ย · แต้มPerformanceรวมไม่ใช่เปอร์เซ็นต์เฉลี่ยเมือง</p>'+
 (travelLogNotice?'<p role="alert">'+escapeSaveText(travelLogNotice)+'</p>':'');
}
function travelLogRefresh(){
 const body=$('travelLogBody');if(body&&travelLogAdmin()){body.innerHTML=travelLogPanel();for(const id of ['travelStart','travelSaved','travelImport'])if($(id))$(id).disabled=travelRecording;if($('travelStop'))$('travelStop').disabled=!travelRecording;}
}
function openTravelLog(){
 if(!travelLogAdmin()){toast('โหมดนี้ใช้ได้เฉพาะบัญชีแอดมิน');return;}
 const saved=[];
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(TRAVEL_LOG_PREFIX)){try{const item=JSON.parse(localStorage.getItem(key));if(item.format==='SMCityTravelLog')saved.push({key,at:item.startedAt,city:item.city});}catch{}}}}catch{travelLogNotice='อ่านข้อมูลในเบราว์เซอร์ไม่ได้ ยังดาวน์โหลดและนำเข้าไฟล์ได้';}
 saved.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 modal('<span class="tag">ADMIN · บันทึกในเครื่อง</span><h2>Log การเดินทาง</h2><div id="travelLogBody">'+travelLogPanel()+'</div><div class="actions"><button id="travelStart" class="primary" '+(travelRecording?'disabled':'')+'>เริ่มรอบใหม่</button><button id="travelStop" '+(!travelRecording?'disabled':'')+'>หยุดบันทึก</button><button id="travelExport" '+(!travelLog?'disabled':'')+'>ดาวน์โหลด JSON</button></div><hr><label for="travelSaved">รอบที่เก็บในเบราว์เซอร์</label><select id="travelSaved" style="width:100%;margin:8px 0" '+(travelRecording?'disabled':'')+'><option value="">เลือกรอบที่ต้องการโหลด</option>'+saved.map((x,i)=>'<option value="'+i+'">'+escapeSaveText(x.at+' · '+x.city)+'</option>').join('')+'</select><label for="travelImport">โหลดไฟล์ Log จากเครื่อง</label><input id="travelImport" type="file" accept=".json,application/json" '+(travelRecording?'disabled':'')+'><p>เก็บแยกจากเซปเมือง ไม่เปลี่ยนเมืองที่กำลังเล่น ขีดจำกัดรอบละ 10,000 เหตุการณ์</p><div class="actions"><button id="travelClose" class="primary">กลับไปเล่น</button></div>');
 $('travelStart').onclick=travelLogStart;
 $('travelStop').onclick=()=>{if(!travelLogAdmin())return;travelLogStop();openTravelLog();};
 $('travelClose').onclick=closeModal;
 $('travelExport').onclick=()=>{
  if(!travelLogAdmin()||!travelLog)return;travelLogStore();
  const url=URL.createObjectURL(new Blob([JSON.stringify(travelLog,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='SMCity-travel-'+travelLog.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
 };
 $('travelSaved').onchange=e=>{
  if(!travelLogAdmin()||travelRecording||e.target.value==='')return;
  try{const next=travelLogValidate(JSON.parse(localStorage.getItem(saved[+e.target.value].key)));travelLog=next;travelLogNotice='โหลดรอบที่บันทึกไว้แล้ว';openTravelLog();}catch(err){travelLogNotice=err.message;travelLogRefresh();}
 };
 $('travelImport').onchange=async e=>{
  const file=e.target.files?.[0],userId=window.SMGameAccount?.user?.id;
  if(!file||!travelLogAdmin()||travelRecording)return;
  try{
   if(file.size>8*1024*1024)throw Error('ไฟล์ใหญ่เกิน 8 MB');
   const next=travelLogValidate(JSON.parse(await file.text()));
   if(!travelLogAdmin()||window.SMGameAccount?.user?.id!==userId||travelRecording)return;
   next.id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
   next.stopReason=next.stopReason||'นำเข้าไฟล์เพื่อดูสถิติ';travelLog=next;travelLogNotice='โหลดไฟล์แล้ว';travelLogStore();openTravelLog();
  }catch(err){if(travelLogAdmin()){travelLogNotice=err.message;travelLogRefresh();}}
 };
}
function travelLogPulse(){
 if(!travelRecording)return;
 if(!travelLogAdmin()){travelRecording=false;travelLog=null;return;}
 if(state.time-travelLastSample>=15)travelLogSample();
 if(Date.now()-travelLastSave>=10000&&!travelLogStore()){travelLogStop('พื้นที่จัดเก็บไม่พร้อม');}
 travelLogRefresh();
}
window.addEventListener('pagehide',()=>{if(travelRecording)travelLogStop('ปิดหรือออกจากหน้าเกม');});

function dockItems(currentCategory){
 if(currentCategory==='civic')return []; // retired build category; never fall back to homes
 if(currentCategory==='reports')return bugReportDeveloperId()?[{key:'cityReport',name:'รายงานรถบัค',icon:'▤',price:'ดูหลักฐานที่ผู้เล่นส่ง'}]:[];
 let items=[];if(currentCategory==='roads'){items=['small','medium','large'].map(k=>({key:k,name:ROADS[k].name,icon:'═',price:fmt(ROADS[k].cost)}));}else if(currentCategory==='landscape'){items=[{key:'landscapeSelect',name:'จับ/ย้ายของตกแต่ง',icon:'✋',price:'แตะซ้ำเพื่อวนเลือกชิ้นที่ซ้อนกัน'},{key:'snapDecor',name:landscapeSnap?'Snap: เปิด':'Snap: ปิด',icon:landscapeSnap?'🧲':'🎯',price:landscapeSnap?'ยึดกึ่งกลางช่อง · กดเพื่อปิด':'วางอิสระละเอียด 0.01 ช่อง · กดเพื่อเปิด'},...LANDSCAPE_KINDS.map(t=>({key:'tree:'+t.key,name:t.name,icon:t.icon,sub:'แตะเพื่อวางทีละชิ้น',price:'ตกแต่งฟรี'})),{key:'treeRow',name:'ปลูกเป็นแนว',icon:'🌱',sub:'ลากเพื่อปลูกเป็นแถว · '+LANDSCAPE_KINDS.find(t=>t.key===currentTreeKind).name,price:'ตกแต่งฟรี'},{key:'treeBrush',name:'ปลูกเป็นกลุ่ม',icon:'🌿',sub:'ลากเพื่อปลูกเป็นกลุ่ม · '+LANDSCAPE_KINDS.find(t=>t.key===currentTreeKind).name,price:'ตกแต่งฟรี'},{key:'eraseTree',name:'ลบต้นไม้',icon:'⌫',sub:'แตะเพื่อลบต้นไม้ที่ปลูก หรือเว้นบริเวณต้นไม้อัตโนมัติ',price:'ไม่มีค่ารื้อ'}];}else{const kinds=currentCategory==='work'?['office','factory']:currentCategory==='food'?['shop','restaurant','mall']:currentCategory==='leisure'?['park','pub','casino']:currentCategory==='hotel'?['hotel']:currentCategory==='casino'?['casino']:['home','hotel'];items=Object.values(CATALOG).filter(t=>!t.legacyOnly&&kinds.includes(t.kind)&&(t.kind!=='home'||['home_starter','home_large','home_dual','home_grand','home_mahanakhon'].includes(t.key))).sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)||(a.starterTier?0:1)-(b.starterTier?0:1)||(a.kind==='home'?a.residents-b.residents:0)).map(t=>({key:t.key,name:t.name,icon:cityKindIcon(t.kind),capacity:t.beds||t.residents||t.service||t.jobs,price:t.key==='home_mahanakhon'&&freeMahanakhonCount()>0?'สร้างฟรี ×'+freeMahanakhonCount():fmt(t.cost)}));}
 return items.filter(t=>t.key!=='hand');
}
// Construction categories are always visible, without an extra top-level dock row.
// Reports remain available through dockItems('reports') for Main Menu > Report.
function dockSectionFor(currentCategory){
 return dockGroups.find(group=>group.categories.includes(currentCategory))||dockGroups[0];
}
// Reuse the original building cards, grouped by kind. Only category/type
// navigation changes; construction keys, quotas and simulation are untouched.
const BUILD_DOCK_KINDS={home:['home','hotel'],work:['office','factory'],food:['shop','restaurant','mall'],leisure:['park','pub','casino']};
let openBuildingKind=null;
let openLandscapeGroup=null;

// Visual planning reference only; the selected radius never changes trips,
// service reservations, job assignment, capacity, placement rules or saves.
const planningCoverage={enabled:false,kind:null,radius:25,opacity:.10};
const PLANNING_COVERAGE_REFERENCE_CAPACITY=20;
function planningCoverageCapacity(t){return Math.max(1,t?.service||t?.beds||t?.residents||t?.jobs||1);}
function planningCoverageRadiusFor(t){
 // Equal reference density: circle AREA, not radius, grows with capacity.
 return planningCoverage.radius*Math.sqrt(planningCoverageCapacity(t)/PLANNING_COVERAGE_REFERENCE_CAPACITY);
}
let planningCoverageCache=null,planningCoveragePanelKey='';
function setPlanningCoverage(kind=null,enabled=true){
 const kinds=BUILD_DOCK_KINDS[category];
 planningCoverage.enabled=!!enabled&&!!kinds;
 planningCoverage.kind=kinds?.includes(kind)?kind:null;
 renderPlanningCoverageControls();
}
function setPlanningCoverageRadius(value){
 const n=Number(value);if(!Number.isFinite(n))return false;
 planningCoverage.radius=Math.max(5,Math.min(60,Math.round(n/5)*5));
 const slider=$('planningCoverageRadius'),valueLabel=$('planningCoverageValue');
 if(slider)slider.value=String(planningCoverage.radius);
 if(valueLabel)valueLabel.textContent=planningCoverage.radius+' ช่อง';
 return true;
}
function setPlanningCoverageOpacity(value){
 const n=Number(value);if(!Number.isFinite(n))return false;
 const percent=Math.max(2,Math.min(80,Math.round(n/2)*2));
 planningCoverage.opacity=percent/100;
 const slider=$('planningCoverageOpacity'),label=$('planningCoverageOpacityValue');
 if(slider)slider.value=String(percent);
 if(label)label.textContent=percent+'%';
 return true;
}
function planningCoverageData(visualHover=null){
 const allowed=BUILD_DOCK_KINDS[category];
 if(!planningCoverage.enabled||!allowed)return null;
 const kinds=planningCoverage.kind&&allowed.includes(planningCoverage.kind)?[planningCoverage.kind]:allowed;
 const key=[category,kinds.join(','),planningCoverage.radius,state.buildings.size,state.buildingVisualVersion||0,movingBuildingId??''].join(':');
 if(planningCoverageCache?.state!==state||planningCoverageCache.key!==key){
  const targets=[],homes=[];
  for(const b of state.buildings.values()){
   const t=CATALOG[b.key];if(!t)continue;
   const bounds=buildingBounds(b),record={id:b.id,x:b.x+bounds.w/2,z:b.y+bounds.h/2,w:bounds.w,h:bounds.h,capacity:planningCoverageCapacity(t),radius:planningCoverageRadiusFor(t)};
   if(t.residents>0)homes.push(record);
   if(kinds.includes(t.kind)&&b.id!==movingBuildingId)targets.push(record);
  }
  planningCoverageCache={state,key,data:{radius:planningCoverage.radius,targets,homes}};
 }
 let preview=null;
 if(visualHover&&CATALOG[tool]&&kinds.includes(CATALOG[tool].kind)){
  const ghost={key:tool,x:visualHover.x,y:visualHover.y,rotation:visualHover.placement?.rotation||0};
  const bounds=buildingBounds(ghost);
  preview={x:ghost.x+bounds.w/2,z:ghost.y+bounds.h/2,radius:planningCoverageRadiusFor(CATALOG[tool]),capacity:planningCoverageCapacity(CATALOG[tool])};
 }
 return {data:planningCoverageCache.data,preview,opacity:planningCoverage.opacity};
}
function positionPlanningCoverageControls(){
 const panel=$('planningCoverageControls');if(!panel||panel.hidden)return;
 const command=$('cityCommandBar')?.getBoundingClientRect?.(),popup=$('buildVariantPopup');
 let top=Number.isFinite(command?.top)?command.top:innerHeight-160;
 if(popup&&!popup.hidden){const rect=popup.getBoundingClientRect?.();if(Number.isFinite(rect?.top))top=Math.min(top,rect.top);}
 const height=Math.max(120,panel.offsetHeight||174);
 const bottom=Math.max(12,Math.min(innerHeight-height-8,innerHeight-top+10));
 panel.style.bottom=bottom+'px';
}
function renderPlanningCoverageControls(){
 const panel=$('planningCoverageControls');if(!panel)return;
 const visible=planningCoverage.enabled&&!!BUILD_DOCK_KINDS[category];
 panel.hidden=!visible;if(!visible){planningCoveragePanelKey='';return;}
 const title=planningCoverage.kind?KINDS[planningCoverage.kind].name:(categories.find(([key])=>key===category)?.[1]||'อาคาร');
 const label=$('planningCoverageTitle');if(label)label.textContent=title;
 setPlanningCoverageRadius(planningCoverage.radius);
 setPlanningCoverageOpacity(planningCoverage.opacity*100);
 const key=[category,planningCoverage.kind,openBuildingKind,openLandscapeGroup,innerWidth,innerHeight,$('buildDock')?.classList.contains('is-collapsed')].join(':');
 if(key!==planningCoveragePanelKey){planningCoveragePanelKey=key;positionPlanningCoverageControls();}
}
function drawPlanningCoverage2D(coverage,layer='all'){
 if(!coverage)return;
 const {data,preview}=coverage,opacity=Math.max(.02,Math.min(.8,coverage.opacity??.10));
 ctx.save();
 const ring=(p,ghost=false)=>{
  const at=screen(p.x,p.z),rx=Math.abs(T*cam.z*(p.radius??data.radius)),ry=rx*.78;
  ctx.beginPath();ctx.ellipse(at[0],at[1],rx,ry,0,0,Math.PI*2);
  ctx.fillStyle='rgba(23,79,187,'+opacity+')';ctx.fill();
  ctx.strokeStyle=ghost?'#91c4ff':'#398bff';ctx.lineWidth=ghost?2:1.5;
  ctx.setLineDash(ghost?[6,4]:[]);ctx.stroke();ctx.setLineDash([]);
 };
 const plot=(p,home=false)=>{
  const pts=[[p.x-p.w/2,p.z-p.h/2],[p.x+p.w/2,p.z-p.h/2],[p.x+p.w/2,p.z+p.h/2],[p.x-p.w/2,p.z+p.h/2]].map(([x,z])=>screen(x,z));
  ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(...q):ctx.moveTo(...q));ctx.closePath();
  ctx.fillStyle=home?'rgba(42,225,139,.17)':'rgba(49,130,255,.13)';ctx.fill();
  ctx.strokeStyle=home?'#36e58c':'#5da6ff';ctx.lineWidth=2;ctx.stroke();
 };
 // Paint reference discs before roads/buildings; keep locator frames separate.
 if(layer!=='highlights'){
  for(const p of data.targets)ring(p);
  if(preview)ring(preview,true);
 }
 if(layer!=='ground'){
  for(const p of data.targets)plot(p);
  for(const p of data.homes)plot(p,true);
 }
 ctx.restore();
}

function dockVisibleItems(group,currentCategory){
 return dockItems(currentCategory).map(item=>({...item,category:currentCategory}));
}
function dockTypeItems(currentCategory){
 const variants=dockItems(currentCategory);
 return (BUILD_DOCK_KINDS[currentCategory]||[]).map(kind=>{
  const matches=variants.filter(t=>CATALOG[t.key]?.kind===kind);
  return matches.length?{kind,name:KINDS[kind].name,icon:cityKindIcon(kind),count:matches.length,category:currentCategory}:null;
 }).filter(Boolean);
}
function closeBuildingVariants(){
 openBuildingKind=null;
 openLandscapeGroup=null;
 const popup=$('buildVariantPopup');
 if(popup){popup.hidden=true;popup.innerHTML='';}
 const tray=$('tools');
 for(const button of tray?.querySelectorAll?.('[data-build-kind]')||[]){
  button.setAttribute('aria-expanded','false');
  button.classList.remove('expanded');
 }
}
function positionBuildingVariants(){
 const popup=$('buildVariantPopup'),tray=$('tools');
 if(!popup||popup.hidden||!tray?.querySelector)return;
 const groupKey=category==='landscape'?openLandscapeGroup:openBuildingKind;
 if(!groupKey)return;
 const anchor=tray.querySelector(category==='landscape'?'[data-landscape-group="'+groupKey+'"]':'[data-build-kind="'+groupKey+'"]');
 if(!anchor?.getBoundingClientRect)return;
 const rect=anchor.getBoundingClientRect();
 // A fixed popup must live outside the clipped bottom dashboard. Dock and
 // category cards keep their original size and never get taller.
 const commandTop=$('cityCommandBar')?.getBoundingClientRect?.().top;
 const top=Math.min(rect.top,Number.isFinite(commandTop)?commandTop:rect.top);
 const bottom=Math.max(10,Math.ceil(innerHeight-top+8));
 const popupWidth=Math.min(category==='landscape'?270:228,Math.max(140,innerWidth-16));
 const left=Math.max(8,Math.min(innerWidth-popupWidth-8,rect.left+rect.width/2-popupWidth/2));
 popup.style.width=popupWidth+'px';
 popup.style.left=left+'px';
 popup.style.bottom=bottom+'px';
 popup.style.maxHeight=Math.max(70,Math.min(400,Math.floor(innerHeight-bottom-10)))+'px';
}
function renderBuildingVariants(){
 const popup=$('buildVariantPopup');if(!popup)return;
 if(category==='landscape'){
  const group=LANDSCAPE_GROUPS.find(g=>g.key===openLandscapeGroup);
  if(!group){popup.hidden=true;popup.innerHTML='';return;}
  const all=dockItems('landscape'),variants=group.keys.map(key=>all.find(t=>t.key===(key==='landscapeSelect'||key==='treeRow'||key==='treeBrush'||key==='eraseTree'||key==='snapDecor'?key:'tree:'+key))).filter(Boolean);
  popup.hidden=false;
  popup.setAttribute('aria-label','เลือก'+group.name);
  popup.innerHTML='<header class="build-variants-header"><strong>'+group.icon+' '+group.name+'</strong><span>'+variants.length+' รายการ</span><button type="button" data-close-variants aria-label="ปิดรายการตกแต่ง">×</button></header>'+
   variants.map(t=>'<button type="button" class="tool '+(tool===t.key?'active':'')+'" data-tool="'+t.key+'" aria-pressed="'+(tool===t.key)+'" title="'+t.name+'"><span class="tool-icon">'+t.icon+'</span><span class="build-variant-info"><strong class="tool-name">'+t.name+'</strong><small class="tool-price">'+(t.sub||t.price)+'</small></span></button>').join('');
  positionBuildingVariants();return;
 }
 if(!openBuildingKind||!(BUILD_DOCK_KINDS[category]||[]).includes(openBuildingKind)){
  popup.hidden=true;popup.innerHTML='';return;
 }
 const variants=dockItems(category).filter(t=>CATALOG[t.key]?.kind===openBuildingKind);
 if(!variants.length){closeBuildingVariants();return;}
 popup.hidden=false;
 popup.setAttribute('aria-label','เลือกขนาด'+KINDS[openBuildingKind].name);
 popup.innerHTML='<header class="build-variants-header"><strong>'+cityKindIcon(openBuildingKind)+' '+KINDS[openBuildingKind].name+'</strong><span>'+variants.length+' ขนาด</span><button type="button" data-close-variants aria-label="ปิดรายการขนาด">×</button></header>'+
  variants.map(t=>'<button type="button" class="tool '+(buildingQuotaStatus(t.key).locked?'quota-locked ':'')+(tool===t.key?'active':'')+'" data-tool="'+t.key+'" aria-pressed="'+(tool===t.key)+'" aria-disabled="'+buildingQuotaStatus(t.key).locked+'" title="'+(buildingQuotaStatus(t.key).message||t.name)+'"><span class="tool-icon">'+t.icon+'</span><span class="build-variant-info"><strong class="tool-name">'+t.name+(t.capacity?' <span class="tool-capacity">'+t.capacity+'</span>':'')+'</strong><small class="tool-price">'+t.price+'</small>'+buildingQuotaMarkup(t.key)+'</span></button>').join('');
 positionBuildingVariants();
}
function updateCityQuickModes(){
 const rail=$('cityQuickModes');
 if(!rail?.querySelectorAll)return;
 for(const button of rail.querySelectorAll('[data-city-shortcut]')){
  const key=button.dataset.cityShortcut;
  const active=key==='trafficHeat'?heat:key==='missionDashboard'?false:tool===key;
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 }
}
function renderTools(){
 const group=dockSectionFor(category),tray=$('tools'),sub=$('subcategories');
 dockGroup=group.key;
 $('categories').innerHTML='';
 sub.hidden=false;
 sub.innerHTML=categories.filter(([key])=>group.categories.includes(key)).map(([key,name])=>
  '<button type="button" data-category="'+key+'" class="'+(category===key?'active':'')+'" aria-pressed="'+(category===key)+'">'+name+'</button>').join('');
 const previousGroup=tray.dataset?.currentDockGroup||'',previousCategory=tray.dataset?.currentDockCategory||'';
 const changed=previousGroup!==group.key||previousCategory!==category;
 const scroll=changed?0:tray.scrollLeft;
 if(category==='landscape'){
  tray.innerHTML=LANDSCAPE_GROUPS.map(g=>{
   const active=openLandscapeGroup===g.key,chosen=landscapeGroupForTool(tool)===g.key;
   return '<button type="button" class="tool build-kind-box '+(active||chosen?'active ':'')+(active?'expanded':'')+'" data-landscape-group="'+g.key+'" aria-haspopup="true" aria-controls="buildVariantPopup" aria-expanded="'+active+'" title="เลือก'+g.name+'"><span class="tool-icon">'+g.icon+'</span><span><strong class="tool-name">'+g.name+'</strong><small class="tool-price">'+g.keys.length+' รายการ</small></span></button>';
  }).join('');
 }else if(BUILD_DOCK_KINDS[category]){
  const types=dockTypeItems(category);
  tray.innerHTML=types.map(t=>{
   const active=openBuildingKind===t.kind,chosen=CATALOG[tool]?.kind===t.kind;
   return '<button type="button" class="tool build-kind-box '+(active||chosen?'active ':'')+(active?'expanded':'')+'" data-build-kind="'+t.kind+'" aria-haspopup="true" aria-controls="buildVariantPopup" aria-expanded="'+active+'" title="เลือกขนาด'+t.name+'"><span class="tool-icon">'+t.icon+'</span><span><strong class="tool-name">'+t.name+'</strong><small class="tool-price">'+t.count+' ขนาด</small></span></button>';
  }).join('');
 }else{
  const items=dockVisibleItems(group,category);
  tray.innerHTML=items.map(t=>
   '<button class="tool '+(buildingQuotaStatus(t.key).locked?'quota-locked ':'')+((t.key==='trafficHeat'?heat:tool===t.key)?'active':'')+'" data-tool="'+t.key+'" data-category="'+t.category+'" aria-pressed="'+(t.key==='trafficHeat'?heat:tool===t.key)+'" aria-disabled="'+buildingQuotaStatus(t.key).locked+'" title="'+(buildingQuotaStatus(t.key).message||t.name)+'"><span class="tool-icon">'+t.icon+'</span><span><strong class="tool-name">'+t.name+(t.capacity?' <span class="tool-capacity">'+t.capacity+'</span>':'')+'</strong><small class="tool-price">'+t.price+'</small>'+buildingQuotaMarkup(t.key)+'</span></button>').join('');
 }
 if(tray.dataset){tray.dataset.currentDockGroup=group.key;tray.dataset.currentDockCategory=category;}
 tray.scrollLeft=scroll;
 renderBuildingVariants();
 updateCityQuickModes();
 renderPlanningCoverageControls();
}
// The building/control dock is presentation-only; selected tools and the
// simulation remain untouched while the dock is folded.
function setDockCollapsed(collapsed){
 const dock=$('buildDock'),button=$('toggleDock'),icon=$('toggleDockIcon'),label=$('toggleDockText');
 if(!dock||!button)return;
 if(collapsed)closeBuildingVariants();
 dock.classList.toggle('is-collapsed',!!collapsed);
 dock.closest('.control-deck')?.classList.toggle('tools-collapsed',!!collapsed);
 button.setAttribute('aria-expanded',String(!collapsed));
 button.setAttribute('aria-label',collapsed?'กางแถบเครื่องมือ':'หุบแถบเครื่องมือ');
 if(icon)icon.textContent=collapsed?'⌃':'⌄';
 if(label)label.textContent=collapsed?'กางเครื่องมือ':'หุบเครื่องมือ';
 planningCoveragePanelKey='';renderPlanningCoverageControls();
}
function selectTool(t,existingBuilding=null){roadDrawAnchor=null;setPlanningCoverage(CATALOG[t]?.kind,!!CATALOG[t]);landscapeQuickAnchor=null;if(t.startsWith('tree:')&&t.slice(5)!==currentTreeKind)landscapeRotation=0;if(landscapeQuickActions)landscapeQuickActions.hidden=true;if(t==='hand')closeBuildingVariants();movingLandscape=null;const quota=buildingQuotaStatus(t);if(quota.locked&&!(existingBuilding&&state.buildings.get(existingBuilding.id)===existingBuilding&&existingBuilding.key===t)){showBuildingQuotaWarning(t);$('hint').textContent=quota.message;return false;}movingBuildingId=null;$('cancelMoveBuilding').hidden=true;if(t.startsWith('tree:'))currentTreeKind=t.slice(5);tool=t;trackingAt=-Infinity;if(t==='citizenDashboard')showCitizenDashboard();else hideCitizenDashboard();if(t==='touristDashboard')showTouristDashboard();else hideTouristDashboard();if(trackingLayer)trackingLayer.style.display=t==='tracking'?'block':'none';renderTools();$('hint').textContent=ROADS[t]?roadDrawHint(t):CATALOG[t]?`${CATALOG[t].name} · แปลง ${CATALOG[t].plotWidth}×${CATALOG[t].plotHeight} · ที่จอด ${CATALOG[t].parkingCapacity} คัน · ${t==='home_mahanakhon'&&freeMahanakhonCount()>0?'สร้างฟรี ×'+freeMahanakhonCount():money(buildingBuildCost(t))} · ค่าดูแล ${money(CATALOG[t].maint)} / วัน · เกมช่วยจัดตำแหน่งติดถนนใกล้เมาส์หรือนิ้ว`:t.startsWith('tree:')||t==='treeRow'||t==='treeBrush'?'วางต้นไม้ได้ทุกตำแหน่งในแผนที่ · ปลูกเป็นแนวหรือกลุ่มด้วยการลาก':t==='eraseTree'?'แตะต้นไม้เพื่อเอาออก · ไม่กระทบอาคารและถนน':t==='eraseRoad'?'ลากผ่านถนนที่จะรื้อ · ยืนยันครั้งเดียว · ข้ามถนนหลัก · รถบนถนนที่รื้อจะกลับเข้าเมืองใหม่':t==='erase'?'แตะตึกเพื่อรื้อ หรือลากตามถนนเพื่อลบต่อเนื่อง · ยืนยันก่อนรื้อทุกครั้ง':t==='tracking'?'โหมดติดตาม · เส้นสีจากรถไปตามเลนถึงปลายทาง · แตะรถดูรายละเอียด · Esc หรือแตะสองครั้งเพื่อปิด':t==='signalManage'?'โหมดไฟจราจร · คลิกที่ทางแยกเพื่อควบคุมไฟเอง หรือปรับค่าเริ่มต้นของทั้งเมือง':t==='citizenDashboard'?'โหมดประชาชน · ดูPerformance ปัญหา และกิจวัตรทั้งเมือง · กดรายชื่อเพื่อดูรายละเอียด':t==='hand'?'ลากแผนที่เพื่อเลื่อน · คลิกอาคารหรือรถแล้วกด ดูข้อมูล · หมุนล้อเพื่อซูม':'เลือกสิ่งที่ต้องการรื้อ · ระบบจะแสดงค่ารื้อก่อนยืนยัน';if(t==='signalManage'){selected={kind:'signals'};renderInspector();}if(t.startsWith('tree:')){const p=hover?[hover.rawX??hover.x,hover.rawY??hover.y]:[cam.x,cam.y];hover={x:Math.floor(p[0]),y:Math.floor(p[1]),rawX:p[0],rawY:p[1],snap:landscapeSnap,decorationRotation:landscapeRotation};$('inspector').classList.add('hidden');updateLandscapeQuickActions();}}
let dialogRevision=0;
function panelHeading(icon,title,subtitle=''){
 return '<header class="menu-heading"><span class="menu-logo" aria-hidden="true">'+icon+'</span><div><h2>'+title+'</h2>'+(subtitle?'<p class="panel-subtitle">'+subtitle+'</p>':'')+'</div></header>';
}
function tidyDialogHeading(html){
 return html.replace(/^(?:<span class="eyebrow">[^<]*<\/span>)?\s*<h2>([\s\S]*?)<\/h2>/,(_all,title)=>panelHeading('▦',title));
}
function modal(html){$('dialog').classList.remove('ai-upgrade-center');window.SMGameAccount?.closePanel?.();dialogRevision++;clearRoadPreview();$('dialogContent').onclick=null;$('dialogContent').innerHTML=tidyDialogHeading(html);if(!$('dialog').open)$('dialog').showModal();return dialogRevision;}
function clearRoadPreview(){roadDrawAnchor=null;$('dialog').classList.remove('road-preview-confirm');pendingRoadPreview=null;pendingDemolitionPreview=null;roadPreviewCache=null;constructionAnchor=null;$('dialog').classList.remove('construction-confirm','demolition-confirm');for(const key of ['margin','top','left','right','bottom','maxHeight'])$('dialog').style[key]='';}
// CSS zoom is explicitly disabled on the anchored construction dialog, so
// all measured positions are in the same viewport pixels as the pointer.
function constructionDialogPlacement(anchor,box,viewport){
 const margin=10,gap=14,w=Math.min(box.width,viewport.width-2*margin),h=Math.min(box.height,viewport.height-2*margin);
 const left=Math.max(margin,Math.min(viewport.width-w-margin,anchor.x-w/2));
 let top=anchor.y-h-gap;if(top<margin)top=anchor.y+gap;
 top=Math.max(margin,Math.min(viewport.height-h-margin,top));
 return{left,top,width:w,height:h};
}
function positionConstructionDialog(x,y){
 constructionAnchor={x,y};const dialog=$('dialog');dialog.classList.add('construction-confirm');
 const viewport={width:window.visualViewport?.width||innerWidth,height:window.visualViewport?.height||innerHeight};
 const dock=$('buildDock').getBoundingClientRect?.();if(dock?.top>150&&dock.top<viewport.height)viewport.height=dock.top-8;
 dialog.style.maxHeight=Math.max(90,viewport.height-20)+'px';
 const rect=dialog.getBoundingClientRect?.()||{width:Math.min(300,viewport.width-20),height:190};
 const position=constructionDialogPlacement({x,y},rect,viewport);
 Object.assign(dialog.style,{margin:'0',left:position.left+'px',top:position.top+'px',right:'auto',bottom:'auto'});dialog.scrollTop=0;
}
function positionConstructionAtWorld(x,y){const point=screen(x+(renderer3d?0:.5),y+(renderer3d?0:.5),.15);positionConstructionDialog(point[0],point[1]);}
window.addEventListener('resize',()=>{if(constructionAnchor&&$('dialog').open)positionConstructionDialog(constructionAnchor.x,constructionAnchor.y);});
function closeModal(){dialogRevision++;if($('dialog').open)$('dialog').close();clearRoadPreview();}
window.SMGameCloseDialog=closeModal;
$('dialogCloseTop').onclick=closeModal;
// For native HTML <dialog>, a backdrop click targets the dialog element,
// whereas clicks in the content or its padding remain inside its rectangle.
$('dialog').addEventListener('click',event=>{
 if(event.target!==$('dialog')||!$('dialog').open)return;
 const rect=$('dialog').getBoundingClientRect?.();
 if(!rect||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
 if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeModal();
});
$('dialog').addEventListener('close',clearRoadPreview);
$('dialog').addEventListener('cancel',()=>{dialogRevision++;clearRoadPreview();});
const row=(a,b)=>`<div class="detail-row"><span>${a}</span><strong>${b}</strong></div>`;
const action=(name,key,value)=>`<button class="action" data-action="${key}" data-value="${value??''}">${name}</button>`;
function signalSlotName(slot){return slot?SIGNAL_DIRECTION_NAMES[slot.incoming]+' · '+slot.lanes+' เลน':'แดงทุกทิศ';}
function globalSignalInspector(){
 const s=state.signalDefaults,count=[...state.roads.keys()].filter(i=>junction(i)>=3).length;
 return `<span class="tag">ระบบไฟจราจรทั้งเมือง</span><h2>🚦 ตั้งค่าไฟทุกแยก</h2><section class="game-signal-network"><span aria-hidden="true">🚦</span><div><small>ศูนย์ควบคุมเมือง</small><strong>${count} แยกพร้อมดูแล</strong><p>ตั้งจังหวะไฟให้เมืองเดินทางลื่นไหล</p></div></section>`+
 `<section class="signal-control"><h3>เวลาเขียวต่อทิศ · ทุกเลนออกพร้อมกัน</h3><div class="signal-times">`+
 `<label for="signalDefaultEW">ทิศแนวนอน <span><input class="signal-minutes" id="signalDefaultEW" type="number" inputmode="numeric" min="5" max="240" step="1" value="${s.eastWest}"> นาที</span></label>`+
 `<label for="signalDefaultNS">ทิศแนวตั้ง <span><input class="signal-minutes" id="signalDefaultNS" type="number" inputmode="numeric" min="5" max="240" step="1" value="${s.northSouth}"> นาที</span></label></div>`+
 `<p class="signal-note">ทีละทิศและทุกเลนพร้อมกัน · เหลือง ${SIGNAL_YELLOW_MINUTES} นาที และแดงเคลียร์แยก ${SIGNAL_CLEAR_MINUTES} นาทีต่อทิศ · ไม่ปล่อยรถจากฝั่งตรงข้ามสวนกัน</p>`+
 action('บันทึกเป็นค่าเริ่มต้นสำหรับแยกใหม่','signal-defaults-save')+
 action('ใช้เวลานี้กับทุกแยกในเมือง','signal-defaults-apply')+
 action('คืนค่าแนะนำทุกแยก (ทิศละ 6 นาที)','signal-defaults-reset')+
 `<p class="signal-note">ใช้เวลานี้กับทุกแยกจะคงโหมดควบคุมเองไว้ · คืนค่าแนะนำจะเปลี่ยนทุกแยกกลับเป็นอัตโนมัติ ไฟเขียวทิศละ 6 นาที พร้อมช่วงไฟเหลืองและแดงเคลียร์แยก · คลิกแยกบนแผนที่เพื่อปรับทีละจุด</p></section>`;
}

function signalInspector(i){
 const setting=signalSettings(i),status=signalStatus(i),manual=setting.mode==='manual',smart=setting.mode==='smart',slots=signalSlots(i);
 const active=slots[status.slotIndex],current=status.yellow?'ไฟเหลือง · '+signalSlotName(active):
  status.phase>=0?signalSlotName(active):'แดงทุกทิศ';
 const remaining=status.remaining==null?'รอสั่งสลับไฟ':Math.ceil(status.remaining)+' นาทีในเกม';
 const rows=slots.map((slot,n)=>{
  const color=signalColor(i,slot.incoming);
  return `<div class="signal-direction" data-slot="${n}" data-light="${color}"><span class="signal-lamp ${color}" aria-hidden="true"><i></i><i></i><i></i></span><span class="signal-arrow" aria-hidden="true">${["→","↓","←","↑"][slot.incoming]}</span>
  <span>${signalSlotName(slot)}</span><b>${color==='green'?'เขียว':color==='yellow'?'เหลือง':'แดง'}</b></div>`;
 }).join('');
 const next=slots.length?slots[(signalManualSlot(i,setting,slots)+1)%slots.length]:null;
 return `<section class="signal-control game-signal-console" data-node="${i}" data-phase="${status.yellow?"yellow":status.phase>=0?"green":"red"}"><h3>🚦 ห้องควบคุมแยก</h3>
  <div class="signal-current"><span class="signal-mode">${smart?'✦ AI อัจฉริยะ':manual?'ควบคุมเอง':'อัตโนมัติ'}</span><strong>${current}</strong><small>${remaining}</small></div><div class="signal-approaches">${rows}</div>
  <details class="inspect-section signal-settings"><summary>${smart?'เวลาไฟเดิม':'ตั้งเวลาและควบคุมไฟ'}</summary><div class="inspect-section-body"><div class="signal-times">
  <label for="signalEW">ทิศแนวนอน <span><input class="signal-minutes" id="signalEW" type="number" min="5" max="240" value="${setting.eastWest}"> นาที</span></label>
  <label for="signalNS">ทิศแนวตั้ง <span><input class="signal-minutes" id="signalNS" type="number" min="5" max="240" value="${setting.northSouth}"> นาที</span></label></div>
  <p class="signal-note">เปิดเขียวทีละทิศ ทุกเลนออกพร้อมกัน · เหลือง ${SIGNAL_YELLOW_MINUTES} นาที · แดงเคลียร์ ${SIGNAL_CLEAR_MINUTES} นาที · รอบ ${signalCycle(i)} นาทีเกม</p>`+
  (smart?'':action('บันทึกเวลาไฟแยกนี้','signal-save',i))+'</div></details>'+
  (smart?'<p class="signal-note">AI ให้ฝั่งรถติดมากไปก่อน · ฝั่งที่รอครบ 60 นาทีเกมได้สิทธิ์รอบถัดไป · คงไฟเหลืองและช่วงเคลียร์แยก</p>':
   action('AI + อัปเกรดแยก · ฿1,000,000','signal-ai-buy',i))+
  (smart?action('ถอด AI · คืนโควต้า 1 จุด','signal-ai-detach',i):manual?`<div class="signal-manual">${action('สลับไป '+signalSlotName(next),'signal-switch',i)}${action('กลับสู่ระบบอัตโนมัติ','signal-auto',i)}</div>`:
   action('ควบคุมไฟเอง','signal-manual',i))+
  (category==='signals'?action('ตั้งค่าไฟจราจรทั้งเมือง','signal-global',i):'')+`</section>`;
}
function refreshSignalInspector(i){
 const root=$('inspectContent').querySelector?.(`.signal-control[data-node="${i}"]`);
 if(!root)return false;
 const status=signalStatus(i),setting=signalSettings(i),slots=signalSlots(i),active=slots[status.slotIndex];
 root.dataset.phase=status.yellow?'yellow':status.phase>=0?'green':'red';
 root.querySelector('.signal-mode').textContent=setting.mode==='smart'?'✦ AI อัจฉริยะ':setting.mode==='manual'?'ควบคุมเอง':'อัตโนมัติ';
 root.querySelector('.signal-current strong').textContent=status.yellow?'ไฟเหลือง · '+signalSlotName(active):
  status.phase>=0?signalSlotName(active):'แดงทุกทิศ';
 root.querySelector('.signal-current small').textContent=status.remaining==null?'รอสั่งสลับไฟ':Math.ceil(status.remaining)+' นาทีในเกม';
 for(let n=0;n<slots.length;n++){
  const slot=slots[n],line=root.querySelector(`.signal-direction[data-slot="${n}"]`);if(!line)continue;
  const color=signalColor(i,slot.incoming);
  line.dataset.light=color;
  line.querySelector('.signal-lamp').className='signal-lamp '+color;
  line.querySelector('b').textContent=color==='green'?'เขียว':color==='yellow'?'เหลือง':'แดง';
 }
 return true;
}
function inspectorDisclosure(title,body,key){
 const content=$('inspectContent'),identity=selected.kind+':'+selected.id;
 const open=content.dataset?.selection===identity&&content.querySelector?.('details[data-inspect-section="'+key+'"]')?.open;
 return '<details class="inspect-section" data-inspect-section="'+key+'"'+(open?' open':'')+'><summary>'+title+'</summary><div class="inspect-section-body">'+body+'</div></details>';
}
function renderInspector(force=false){if(selected?.kind==='landscape'){renderLandscapeInspector();return;}
normalizeSelectedCar();if(!selected)return;const s=computeStats();let html='';
if(!force&&selected.kind==='road'&&state.roads.has(selected.id)&&junction(selected.id)>=3&&refreshSignalInspector(selected.id))return;
if(selected.kind==='signals')html=globalSignalInspector();
else if(selected.kind==='parked'){
 const c=state.citizens.get(selected.id),b=state.buildings.get(selected.buildingId);
 if(!c||!b||!b.parked.has(c.id)){selected=null;$('inspector').classList.add('hidden');return;}
 html='<span class="tag">รถในลานจอด</span><h2>รถของ '+escapeSaveText(citizenName(c))+'</h2>'+row('สถานะ','จอดปกติ')+row('อาคาร',escapeSaveText(CATALOG[b.key].name))+row('ช่องจอด',String(parkingSpace(b,c.id)+1))+action('ดูข้อมูลประชาชน','citizen',c.id);
}
else if(selected.kind==='building'){
 const b=state.buildings.get(selected.id);if(!b){selected=null;$('inspector').classList.add('hidden');return;}
 const t=CATALOG[b.key],traffic=buildingTraffic(b);
 html=`<span class="tag">${KINDS[t.kind].icon} อาคาร #${b.id}</span><h2>${t.name}</h2><div class="inspect-overview game-building-stats">`;
 if(t.residents)html+=row('ผู้อยู่อาศัย',b.residents.size+' / '+t.residents);
 if(t.jobs)html+=row('พนักงาน',b.workers.size+' / '+t.jobs);
 if(t.service)html+=row('ผู้ใช้บริการ',b.visitors.size+' / '+t.service);
 if(t.beds)html+=row('จองที่พัก',(b.guests?.size||0)+' / '+t.beds);
 html+=row('รถจอด',b.parked.size+' / '+traffic.max)+row('กำลังเดินทางมา',traffic.approaching+' คัน')+row('รอออก',b.queue.length+' คัน')+'</div>';
 let detail=row('พื้นที่รวมลานจอด',buildingBounds(b).w+' × '+buildingBounds(b).h)+row('ค่าดูแล / วัน',money(t.maint));
 if(t.residents)detail+=row('กำลังย้ายเข้า',b.reservedResidents+' คน');
 if(t.beds)detail+=row('กำลังพักโรงแรม',[...(b.guests||[])].filter(id=>state.citizens.get(id)?.sleepUntil>state.time).length+' คน');
 if(t.service&&t.kind!=='civic')detail+=row('จองเดินทางมา',b.reservedService+' คน')+row('เปิดบริการ',['casino','civic'].includes(t.kind)?'24 ชั่วโมง':timeText(SERVICE_HOURS[t.kind][0])+'–'+timeText(SERVICE_HOURS[t.kind][1]));
 detail+=row('รอเส้นทาง',[...b.queue].filter(id=>state.vehicles.get(id)?.departureNoRoute).length+' คัน')+row('เดินทางมาถึง',b.arrivals+' ครั้ง')+'<p>เข้าออกจากขอบทางฝั่งซ้ายตามทิศรถ หากอยู่คนละฝั่ง รถต้องวนกลับตามเส้นทาง</p>';
 const capacity=t.residents||t.beds||t.jobs||t.service||0,used=t.residents?b.residents.size:t.beds?(b.guests?.size||0):t.jobs?b.workers.size:b.visitors.size;
 if(capacity)html=html.replace('<div class="inspect-overview game-building-stats">','<section class="game-building-capacity"><span>'+(t.residents?'🏡 เพื่อนบ้าน':t.beds?'🛎️ ผู้เข้าพัก':t.jobs?'👷 ทีมงาน':'✨ ผู้ใช้บริการ')+'</span><strong>'+used+' <small>/ '+capacity+' คน</small></strong><div class="game-capacity-track" role="meter" aria-label="การใช้งานอาคาร" aria-valuemin="0" aria-valuemax="'+capacity+'" aria-valuenow="'+Math.min(used,capacity)+'"><i style="width:'+Math.max(0,Math.min(100,used/capacity*100))+'%"></i></div></section><div class="inspect-overview game-building-stats">');
 html+=inspectorDisclosure('สมุดอาคาร · รายละเอียดและการเดินทาง',detail,'building-info');
 const people=[...new Set([...b.residents,...b.workers,...b.visitors,...(b.guests||[])])].slice(0,24);
 if(people.length)html+=inspectorDisclosure('ประชาชน · '+people.length+' คน','<div class="inspect-list">'+people.map(c=>action(citizenName(state.citizens.get(c)),'citizen',c)).join('')+'</div>','building-people');
 html+='<div class="inspect-actions">'+action('ย้ายอาคาร','move-building',b.id)+action('รื้ออาคาร · ฟรี','demolish',b.id)+'</div>';
}
else if(selected.kind==='citizen'||selected.kind==='vehicle'){const v=selected.kind==='vehicle'?state.vehicles.get(selected.id):null,c=selected.kind==='citizen'?state.citizens.get(selected.id):v?.citizenId?state.citizens.get(v.citizenId):null;if(!c&&!v){html='<h2>เดินทางถึงจุดหมายแล้ว</h2><p>รถคันนี้เดินทางเสร็จแล้ว เลือกอาคารปลายทางเพื่อดูประชาชนต่อค่ะ</p>';}else if(c?.tourist){html=touristInspector(c);}else if(c){const cv=state.vehicles.get(c.vehicleId);html=`<span class="tag">ชีวิตประชาชน #${c.id}</span><h2>${citizenName(c)}</h2>`+row('บุคลิก',CITIZEN_TRAITS[c.profile.trait])+row('รูปแบบชีวิตวันนี้',lifestyleName(c.dailyPlan))+row('สถานะ',c.state)+row('Performance',Math.round(personalPerformance(c))+'%')+row('ผลทริปรอบนี้',(c.performance?.current?.ontime||0)+' / '+(c.performance?.current?.total||0))+row('ภาษีวันนี้',money(workTax(c)))+row('บ้าน',buildingName(c.homeId))+row('งาน',c.profile.trait===3?'ไม่ต้องทำงาน':buildingName(c.workId))+row('ปัญหาล่าสุด',c.problem||'ยังไม่มีปัญหา');if(cv)html+=row('การเดินทาง',TRIPS[cv.kind].name)+row('จุดหมาย',cv.toId?buildingName(cv.toId):'ประตูเมือง')+row('เวลารอ',Math.floor(cv.wait)+' นาที')+action(follow===cv.id?'หยุดติดตามรถ':'ติดตามรถและเส้นทาง','follow',cv.id)+vehicleRecoveryActions(cv);html+='<h3>ตารางชีวิต</h3>'+row('ออกทำงานวันนี้',c.dailyPlan?.works?timeText(c.dailyPlan.day*1440+c.dailyPlan.leave):'—')+row('เลิกงานวันนี้',c.dailyPlan?.works?timeText(c.dailyPlan.day*1440+c.dailyPlan.end):'—')+row('ปรับออกเร็วขึ้น',Math.round(c.routine?.advance||0)+' นาที')+row('กิจกรรมโปรด',KINDS[c.profile.leisure]?.name||'กลับบ้าน');if(c.dailyPlan?.steps?.length)html+='<h3>แผนกิจกรรมวันนี้</h3><p>'+c.dailyPlan.steps.map(s=>timeText(c.dailyPlan.day*1440+(s.estimatedAt??s.at))+' '+lifestyleStepName(s)+((s.estimatedAt??s.at)>=1440?' (วันถัดไป)':'')).join('<br>')+'</p><p>เวลาโดยประมาณ ปรับตามการเดินทางและเวลาถึงจริง</p>';if(c.lifeRun&&c.lifeRun.day!==c.dailyPlan?.day)html+=row('กิจกรรมต่อจากวันก่อน',lifestyleStepName(c.lifeRun.plan.steps[c.lifeRun.index]));if(c.history.length)html+='<h3>การเดินทางล่าสุด</h3><p>'+c.history.slice(-4).reverse().join('<br>')+'</p>';}
else html='<span class="tag">รถภายนอก</span><h2>เดินทางผ่านเมือง</h2><p>รถจากประตูเมืองหนึ่งไปอีกประตูเมืองหนึ่ง ไม่มีประชาชนเจ้าของในเมืองนี้</p>'+action('ติดตามเส้นทาง','follow',v.id)+vehicleRecoveryActions(v);}
else if(selected.kind==='road'){const r=state.roads.get(selected.id);if(!r){$('inspector').classList.add('hidden');return;}const t=ROADS[r.type],j=junction(selected.id);html='<span class="tag">โครงข่ายจราจร</span><h2>'+t.name+'</h2>'+row('จำนวนเลน',t.lanes+' เลน')+row('ความจุจริง',t.lanes+' คัน / ช่อง')+row('รถในช่องนี้',occupancy(selected.id)+' คัน')+row('ค่าดูแล / วัน',r.main?'ฟรี':money(t.maint))+row('ทางแยก',j===4?'สี่แยก · ไฟจราจร':j===3?'สามแยก · ไฟจราจร':j===1?(isTurnaround(selected.id)?'ปลายถนน · กลับรถได้':'ทางตัน · ยังเชื่อมไม่สมบูรณ์'):'ถนนต่อเนื่อง')+'<p>'+(r.main?'ถนนหลักเริ่มต้นของเมือง รื้อไม่ได้':'รถขับชิดซ้ายและใช้เลนตามเส้นทาง เมื่อเต็มจะรอคิว')+'</p>';if(j>=3){const heading=html.match(/^[\s\S]*?<\/h2>/)?.[0]||'';html=heading+signalInspector(selected.id)+inspectorDisclosure('ข้อมูลถนนที่แยกนี้',html.slice(heading.length),'junction-road');}}
else if(selected.kind==='money')html='<span class="tag">การคลังเมือง</span><h2>งบประมาณ</h2>'+row('เงินคงเหลือ',money(state.money))+row('เปลี่ยนแปลงตั้งแต่ 06:00 น.',signedDailyChange(dailyMoneyChange(),money))+row('ภาษีประชาชน / วัน',money(s.tax))+row('ภาษีธุรกิจ / วัน',money(s.business))+row('ท่องเที่ยวรับจริงวันนี้',money(tourismLedger().fees-tourismLedger().refunds))+row('ค่าดูแลทั้งหมด / วัน',money(s.maint))+row('สุทธิ / วัน',money(s.net))+'<p>ภาษีปกติ 500 บาท ทำงานสาย 400 บาท พลาดงาน 250 บาท กิจกรรมอื่นไม่ลดภาษี ถนนหลักไม่มีค่าดูแล</p>';
else if(selected.kind==='tourists')html='<span class="tag">การท่องเที่ยว</span><h2>นักท่องเที่ยว</h2>'+touristSummaryMarkup()+row('เปลี่ยนแปลงตั้งแต่ 06:00 น.',signedDailyChange((missionDay()?.touristsIn||0)-(missionDay()?.touristsOut||0))+' คน')+action('ดูรายชื่อนักท่องเที่ยว','tourist-dashboard');
else if(selected.kind==='population')html='<span class="tag">ผู้คนในเมือง</span><h2>ประชากร '+s.pop+' คน</h2>'+row('เปลี่ยนแปลงตั้งแต่ 06:00 น.',signedDailyChange((missionDay()?.populationIn||0)-(missionDay()?.populationOut||0))+' คน')+row('กำลังย้ายเข้า',[...state.citizens.values()].filter(c=>!c.resident&&!c.removed&&!c.tourist).length+' คน')+row('ที่ว่างในบ้าน',s.freeHomes+' คน')+row('ตำแหน่งงานทั้งหมด',s.jobs)+row('ว่างงาน',s.unemployed+' คน')+'<p>มีบ้านว่าง เส้นทางจากประตูเมือง และPerformanceตั้งแต่ 70% จึงจะมีคนย้ายเข้า คนจะนับเป็นประชากรเมื่อเดินทางถึงบ้านจริง</p><div class="inspect-list">'+[...state.citizens.values()].filter(c=>c.resident&&!c.removed).slice(0,40).map(c=>action(citizenName(c),'citizen',c.id)).join('')+'</div>';
else if(selected.kind==='happiness')html=performanceInspector();
else html='<span class="tag">การเดินทาง</span><h2>จราจรในเมือง</h2>'+row('รถทั้งหมด',state.vehicles.size+' คัน')+row('กำลังรอ',s.waiting+' คัน')+row('ความคล่องตัว',Math.round(s.flow)+'%')+'<p>คลิกที่รถเพื่อดูว่าของใคร กำลังไปไหน และติดอยู่เพราะอะไร เพิ่มเลนหรือกระจายงานและบริการให้ใกล้บ้านช่วยลดการเดินทาง</p>'+action(heat?'ปิดแผนที่รถติด':'เปิดแผนที่รถติด','heat');
$('inspector').classList.remove('hidden');
 // Keep the category label so each details panel has the same heading hierarchy.
 for(const note of ['การเข้าออกจากขอบทางฝั่งซ้ายตามทิศรถ หากอยู่คนละฝั่ง รถต้องวนกลับตามเส้นทาง','เวลาโดยประมาณ ปรับตามการเดินทางและเวลาถึงจริง','ถนนหลักเริ่มต้นของเมือง รื้อไม่ได้','รถขับชิดซ้ายและใช้เลนตามเส้นทาง เมื่อเต็มจะรอคิว','ภาษีปกติ 500 บาท ทำงานสาย 400 บาท พลาดงาน 250 บาท กิจกรรมอื่นไม่ลดภาษี ถนนหลักไม่มีค่าดูแล','มีบ้านว่าง เส้นทางจากประตูเมือง และPerformanceตั้งแต่ 70% จึงจะมีคนย้ายเข้า คนจะนับเป็นประชากรเมื่อเดินทางถึงบ้านจริง','ไปทำงานและใช้บริการทันเวลาช่วยให้มีPerformance รถติด ไปสาย ไม่มีงาน และขาดบริการทำให้Performanceลดลง','Performanceส่วนบุคคลต่ำกว่า 40% ประชาชนจะเตรียมย้ายออกทันที','คลิกที่รถเพื่อดูว่าของใคร กำลังไปไหน และติดอยู่เพราะอะไร เพิ่มเลนหรือกระจายงานและบริการให้ใกล้บ้านช่วยลดการเดินทาง'])html=html.replace('<p>'+note+'</p>','');
 if(['road','money','population','happiness','traffic','signals'].includes(selected.kind)){
  const notes=[];
  html=html.replace(/<p>([^<]+)<\/p>/g,(part,text)=>{notes.push(part);return '';});
  html=html.replace('<h3>การเข้าออก</h3>','');
  if(notes.length)html+='<details class="panel-help"><summary>รายละเอียดเพิ่มเติม</summary>'+notes.join('')+'</details>';
 }
 if(selected.kind==='vehicle'&&state.vehicles.has(selected.id)&&state.citizens.get(state.vehicles.get(selected.id).citizenId)?.tourist)html+=vehicleRecoveryActions(state.vehicles.get(selected.id));
if(['vehicle','citizen'].includes(selected.kind)){
 let section=0;
 html=html.replace(/<h3>([^<]*)<\/h3>([\s\S]*?)(?=<h3>|$)/g,(_all,title,body)=>inspectorDisclosure(title,body,'life-'+section++));
}
const journey=selectedCarVehicle();
 if(journey){const status=vehicleTimeliness(journey),remaining=Number.isFinite(journey.deadline)?journey.deadline-(journey.arrivedAt??state.time):null;
  const label=remaining==null?'ไม่มีเวลานัด':status==='red'?'สายแล้ว '+Math.ceil(-remaining)+' นาที':journey.arrivedAt!=null?'ถึงอาคารแล้ว':status==='orange'?'เหลือ '+Math.ceil(remaining)+' นาที ก่อนสาย':'ยังไม่สาย';
  html='<section class="selected-car-journey"><div class="game-trip-banner"><span aria-hidden="true">🚗</span><div><small>ภารกิจการเดินทาง</small><strong>'+escapeSaveText(TRIPS[journey.kind]?.name||'เดินทางในเมือง')+'</strong></div><span class="game-trip-status" data-status="'+status+'">'+escapeSaveText(label)+'</span></div>'+row('ต้นทาง',escapeSaveText(trackingOrigin(journey)))+row('ปลายทาง',escapeSaveText(trackingDestination(journey)))+row('สถานะเวลา',(CAR_STATUS_EMOJI[status]?CAR_STATUS_EMOJI[status]+' ':'')+label)+'</section>'+html;
 }
// Consistent, semantic headers across buildings, vehicles, roads and city metrics.
 const inspectorKinds={
  building:['▤','อาคารในเมือง'],vehicle:['↗','ข้อมูลรถและการเดินทาง'],
  parked:['▣','รถในลานจอด'],road:['═','ถนนและทางแยก'],
  citizen:['♙','ประชาชน'],signals:['●','ควบคุมไฟจราจร'],
  money:['฿','การเงินเมือง'],population:['♙','ประชากร'],
  happiness:['♡','คุณภาพชีวิต'],tourists:['✧','นักท่องเที่ยว'],
  traffic:['↗','การจราจร']
 };
 let [panelIcon,panelLabel]=inspectorKinds[selected.kind]||['▦','ข้อมูลเมือง'];
 if(selected.kind==='building'){const spec=CATALOG[state.buildings.get(selected.id)?.key];panelIcon=spec?.residents?'🏡':KINDS[spec?.kind]?.icon||'🏢';}
 else if(['vehicle','parked'].includes(selected.kind))panelIcon='🚗';
 else if(selected.kind==='signals'||selected.kind==='road'&&junction(selected.id)>=3)panelIcon='🚦';
 // Car routes appear below the header rather than interrupting the title.
 let towTop='';
 if(selected.kind==='vehicle'&&state.vehicles.has(selected.id)){
  const button=action(bugCaptureEnabled?'เอารถออก · ส่งรายงานบัค':'เอารถออก','tow',selected.id);
  html=html.replace(button,'');
  towTop=button;
 }
 let journeyCard='';
 html=html.replace(/<section class="selected-car-journey">[\s\S]*?<\/section>/,part=>{journeyCard=part;return '';});
 html=html.replace(/(<span class="tag">[^<]*<\/span>)?\s*(<h2>[\s\S]*?<\/h2>)/,
  (_all,tag,heading)=>'<header class="sm-inspector-heading"><span class="sm-inspector-mark" aria-hidden="true">'+panelIcon+
   '</span><div class="sm-inspector-heading-text">'+(tag||'<span class="tag">'+panelLabel+'</span>')+heading+'</div></header>'+towTop+journeyCard);
 if($('inspector').dataset)$('inspector').dataset.kind=selected.kind;
 const content=$('inspectContent'),scroll=towTop&&content.dataset?.selection!=='vehicle:'+selected.id?0:content.scrollTop;
 if(content.__inspectMarkup!==html){content.innerHTML=html;content.__inspectMarkup=html;}
 if(content.dataset)content.dataset.selection=selected.kind+':'+selected.id;
 content.scrollTop=scroll;
}
function buildingName(i){const b=state.buildings.get(i);return b?CATALOG[b.key].name+' #'+i:'ยังไม่มี';}
function citizenName(c){return c?['กานต์','ต้น','พลอย','มะลิ','นนท์','แพรว','ภูมิ','ฟ้า','บีม','อิง','พีท','ข้าวหอม'][c.id%12]+' #'+c.id:'ประชาชน';}
const TRIPS={intercity:{name:'รถพ่วงเชื่อมเมือง',color:'#ecba43'},delivery:{name:'ส่งสินค้ากลางคืน',color:'#15b9c1'},hotel:{name:'ไปพักโรงแรม',color:'#ffd127'},touristOut:{name:'กลับนอกเมือง',color:'#ffd127'},moveIn:{name:'ย้ายเข้า',color:'#8cdd91'},work:{name:'ไปทำงาน',color:'#70b4e8'},home:{name:'กลับบ้าน',color:'#f4f0dc'},leisure:{name:'พักผ่อน',color:'#e897bf'},moveOut:{name:'ย้ายออก',color:'#e57865'},pass:{name:'ผ่านเมือง',color:'#edc863'}};
function accessFor(b){return parkingAccess(b);}
// Equal-cost routes prefer progress toward the destination, avoiding a wide
// breadth-first plateau on long orthogonal streets without changing optimality.
function routeHeapBefore(a,b){return a.f<b.f||a.f===b.f&&a.g>b.g;}
class Heap{constructor(){this.items=[];}push(item){let a=this.items;a.push(item);let i=a.length-1;while(i){let p=(i-1)>>1;if(!routeHeapBefore(item,a[p]))break;a[i]=a[p];i=p;}a[i]=item;}pop(){let a=this.items,first=a[0],last=a.pop();if(a.length){let i=0;while(true){let c=i*2+1;if(c>=a.length)break;if(c+1<a.length&&routeHeapBefore(a[c+1],a[c]))c++;if(!routeHeapBefore(a[c],last))break;a[i]=a[c];i=c;}a[i]=last;}return first;}get length(){return this.items.length;}}
// Main-road preference uses static road classes and the existing route cache.
// Small roads remain fully reachable when they are the only legal approach.
const SMALL_ROAD_ROUTE_WEIGHT=6;
const SMALL_STREET_DESTINATION_PENALTY=36;
function roadWeight(node){
 const kind=state.roads.get(node)?.type;
 return kind==='small'?SMALL_ROAD_ROUTE_WEIGHT:kind==='medium'?1.2:1;
}
function destinationSmallStreetOnly(b){
 const accesses=b?.access?.filter(a=>a.entry)||[];
 return accesses.length>0&&accesses.every(a=>state.roads.get(a.node)?.type==='small');
}
function destinationRoadPenalty(b){
 return destinationSmallStreetOnly(b)?SMALL_STREET_DESTINATION_PENALTY:0;
}
const ROUTE_CACHE_LIMIT=1500;
// Component bounds are built once per road version. A stronger admissible
// heuristic makes complete searches cheap on large all-small road networks.
const routeGraphBounds=new WeakMap();
function routeComponentBounds(start){
 let cache=routeGraphBounds.get(state);
 if(!cache||cache.version!==state.version||cache.roads!==state.roads||cache.size!==state.roads.size){cache={version:state.version,roads:state.roads,size:state.roads.size,nodes:new Map()};routeGraphBounds.set(state,cache);}
 if(cache.nodes.has(start))return cache.nodes.get(start);
 const info={minimum:Infinity,orthogonal:true,members:new Set([start])},queue=[start];cache.nodes.set(start,info);
 for(let k=0;k<queue.length;k++){const node=queue[k],r=state.roads.get(node);if(!r)continue;info.minimum=Math.min(info.minimum,roadWeight(node));
  for(const next of r.links){if(!state.roads.has(next))continue;if(node%W!==next%W&&Math.floor(node/W)!==Math.floor(next/W))info.orthogonal=false;
   if(!info.members.has(next)){info.members.add(next);cache.nodes.set(next,info);queue.push(next);}
  }
 }
 return info;
}
function rememberRoute(key,path){
 const cache=state.routeCache;if(cache.has(key))cache.delete(key);
 while(cache.size>=ROUTE_CACHE_LIMIT)cache.delete(cache.keys().next().value);
 cache.set(key,path);return path;
}
// New Core routing is used first on this integration branch. Legacy route is a safety fallback.
// Core is the default public release. ?core=0 keeps the legacy engine available for rollback and older saves.
const coreRoadRequested=new URL(location.href).searchParams.get('core')!=='0';
let coreRouteBridge=null;
if(coreRoadRequested)import('./core/game-route-bridge.js').then(m=>{coreRouteBridge=m.createCityRouteBridge();state?.routeCache?.clear();}).catch(e=>console.warn('SMCITY Core route bridge unavailable',e));
let coreRoadModule=null,coreRoadSession=null,coreRoadError=null,coreRoadLastReject=null;
let coreRoadFrames=new WeakMap(),coreArrivalPoses=new WeakMap(),coreExternalGrid=null,coreLegacyTrips=new WeakSet(),coreFallbackCount=0;
if(coreRoadRequested)import('./core/game-traffic-session.js').then(m=>{coreRoadModule=m;}).catch(e=>{coreRoadError=String(e?.message||e);});
function coreRoadEligible(v){return !coreLegacyTrips.has(v)&&v.vehicleTech!=='fly'&&v.vehicleTech!=='warp'&&v.kind!=='delivery'&&v.kind!=='intercity';}
function coreRoadOwned(v){return !!(coreRoadSession&&coreRoadSession.city===state&&coreRoadSession.has(v.id));}
function coreRoadPose(v){return v.phase==='driving'?(coreRoadOwned(v)?coreRoadFrames.get(v)?.pose:v.coreRoadResume?.pose)||null:null;}
function coreRoadPause(reason){if(coreRoadError!==reason){coreRoadError=reason;console.warn('SMCITY Core:',reason);toast('Core ทดสอบหยุดเพื่อความปลอดภัย: '+reason);}state.speed=0;}
function coreExternalAdd(v){if(!coreExternalGrid||isAirTraffic(v)||!['driving','stuck','parking_in','parking_out','departing'].includes(v.phase))return;const p=vehiclePosition(v);if(!p)return;const key=Math.floor(p.x/2)+':'+Math.floor(p.y/2);let bucket=coreExternalGrid.get(key);if(!bucket)coreExternalGrid.set(key,bucket=[]);bucket.push({id:v.id,pose:p});}
function* coreExternalAround(p,r){if(!coreExternalGrid)return;for(let y=Math.floor((p.y-r)/2);y<=Math.floor((p.y+r)/2);y++)for(let x=Math.floor((p.x-r)/2);x<=Math.floor((p.x+r)/2);x++){const bucket=coreExternalGrid.get(x+':'+y);if(bucket)yield* bucket;}}
function coreRoadExternalNear(p,r){if(!coreExternalGrid)return true;for(const a of coreExternalAround(p,r))if(Math.abs(a.pose.x-p.x)<=r&&Math.abs(a.pose.y-p.y)<=r)return true;return false;}
function coreRoadExternalClear(id,p){
 if(coreExternalGrid){for(const a of coreExternalAround(p,1.15))if(a.id!==id&&capsulesOverlap(p,a.pose))return false;return true;}
 for(const other of nearbyParkingCars(p,1.15)){
  if(other.id===id||isAirTraffic(other)||coreRoadOwned(other)&&other.phase==='driving')continue;
  if(!['driving','stuck','parking_in','parking_out','departing'].includes(other.phase))continue;
  const q=vehiclePosition(other);if(q&&capsulesOverlap(p,q))return false;
 }return true;
}
function coreRoadCanApproach(id,pose){const v=state.vehicles.get(id),b=v&&state.buildings.get(v.toId);return !!v&&v.phase==='driving'&&(!b||!v.citizenId||!parkingEntranceOccupied(v,b,pose));}
function coreRoadArrival(id,pose){
 const v=state.vehicles.get(id);if(!v||v.phase!=='driving')return false;
 const b=state.buildings.get(v.toId);if(!b||!v.citizenId)return true;
 if(parkingEntranceOccupied(v,b,pose))return false;
 const previousPos=v.pos,previousProgress=v.progress;
 v.pos=v.path.length-1;v.progress=0;coreArrivalPoses.set(v,pose);
 const accepted=beginParkingArrival(v);
 if(accepted&&v.phase==='parking_in'){updateTrafficSpatial(v);coreExternalAdd(v);return true;}
 coreArrivalPoses.delete(v);v.pos=previousPos;v.progress=previousProgress;return false;
}
function ensureCoreRoad(){
 if(!coreRoadRequested||!coreRoadModule)return null;
 if(coreRoadSession?.city!==state){coreRoadSession=null;coreRoadFrames=new WeakMap();coreArrivalPoses=new WeakMap();coreLegacyTrips=new WeakSet();coreFallbackCount=0;coreRoadError=null;}
 if(coreRoadSession?.stale()){
  if(coreRoadSession.status().active)coreRoadTakeCheckpoints();
  coreRoadSession=null;
 }
 if(!coreRoadSession)coreRoadSession=coreRoadModule.createGameTrafficSession(state,W,{externalClear:coreRoadExternalClear,externalNear:coreRoadExternalNear,canArrive:coreRoadArrival,canApproachArrival:coreRoadCanApproach,hasSignal:node=>state.roads.has(node)&&signalRequired(node),signalColor:(node,previous)=>signalColor(node,dir(previous,node))});
 return coreRoadSession;
}
function coreRoadTakeCheckpoints(){
 if(!coreRoadSession||coreRoadSession.city!==state)return;
 for(const id of [...coreRoadSession.ids()]){const v=state.vehicles.get(id);if(v?.phase==='driving'){const cp=coreRoadSession.checkpoint(id);if(cp)v.coreRoadResume=cp;}coreRoadSession.remove(id);}
 coreRoadSession=null;coreRoadFrames=new WeakMap();
}
function coreRoadCheckpoint(v){return coreRoadOwned(v)?coreRoadSession.checkpoint(v.id):v.coreRoadResume||undefined;}
function coreRoadRestorePending(session){
 const waiting=[...state.vehicles.values()].filter(v=>v.phase==='driving'&&v.coreRoadResume);
 if(!waiting.length)return;
 // Freeze other cars at their present poses while mapping, so restoration cannot insert an overlap.
 coreExternalGrid=new Map();for(const v of state.vehicles.values())coreExternalAdd(v);
 try{for(const v of waiting){
  let cp=v.coreRoadResume;const original=cp.path;
  const validFrom=Math.max(0,Math.min(original.length-2,cp.pos||0));
  const valid=(path,start)=>path.length>start+1&&path.slice(start).every((id,k)=>state.roads.has(id)&&(k===0||state.roads.get(path[start+k-1])?.links.has(id)));
  if(!valid(original,0)&&valid(original,validFrom)){cp={...cp,path:original.slice(validFrom),pos:0};}
  let result=session.restore(v.id,cp);
  if(!result.ok){
   // The road under the vehicle or its route no longer exists. Keep the trip and its reservation.
   release(v);v.heldPose=cp.pose;v.phase='stuck';v.speed=0;v.stopReason='Core · '+result.reason;v.nextRouteRetry=state.time;v.recoveryVersion=-1;setRouteMissing(v,true);delete v.coreRoadResume;continue;
  }
  const frame=session.get(v.id);release(v);forgetTurnLaneVehicle(v);v.path=frame.path;v.pathSet=new Set(frame.path);v.pos=frame.pos;v.progress=frame.progress;v.lane=frame.lane;v.speed=frame.speed;v.heldPose=null;v.routeCheckedVersion=state.version;motionPlans.delete(v);delete v.coreRoadResume;coreRoadFrames.set(v,frame);occupy(v,v.pos);setRouteMissing(v,false);
 }}finally{coreExternalGrid=null;}
}
function coreCurbPose(path,pos){const node=path[pos],d=motionDirection(path,pos),lane=laneCapacity(node,d)-1,p=xy(node),o=laneOffset(node,d,lane);return{x:p[0]+.5+o.x,y:p[1]+.5+o.y};}
function tryCoreRoadStart(v){
 if(!coreRoadRequested||!coreRoadEligible(v))return true;
 const session=ensureCoreRoad();if(!session){v.stopReason='Core ยังไม่พร้อม';return false;}
 const plan=motionPlan(v),start=state.buildings.has(v.fromId)?positionOnMotion(plan,0):coreCurbPose(v.path,0),end=state.buildings.has(v.toId)?positionOnMotion(plan,plan.total):coreCurbPose(v.path,v.path.length-1);
 const result=session.admit({id:v.id,path:v.path,startPose:start,endPose:end,speedMul:['speed','smart'].includes(v.vehicleTech)?3:1,canOvertake:true});
 if(!result.ok){coreRoadLastReject={id:v.id,...result};
  // Structural incompatibility is not a traffic jam. Preserve the original trip
  // using its existing collision-safe road controller instead of blocking the gate.
  if(['unmapped_path','handoff_geometry','invalid_portal_order','invalid_handoff_pose','invalid_trip_id'].includes(result.reason)){coreLegacyTrips.add(v);coreFallbackCount++;return true;}
  v.stopReason='Core: '+result.reason;return false;}
 coreRoadFrames.set(v,session.get(v.id));return true;
}
function advanceCoreRoad(simDt,gameDt){
 if(!coreRoadRequested)return;
 const session=ensureCoreRoad();if(!session)return;
 try{
  // Cancelled trips are removed from the kernel before the next step.
  for(const id of [...session.ids()]){const v=state.vehicles.get(id);if(!v||v.phase!=='driving')session.remove(id);}
  coreExternalGrid=new Map();for(const v of state.vehicles.values())if(!coreRoadOwned(v))coreExternalAdd(v);
  let result;try{result=session.step(simDt);}finally{coreExternalGrid=null;}
  if(!result.ok){coreRoadPause(result.reason);return;}
  for(const id of session.ids()){
   const v=state.vehicles.get(id),f=session.get(id);if(!v||!f)continue;
   const previous=coreRoadFrames.get(v),oldNode=v.path[v.pos],oldLane=v.lane;
   if(v.path!==f.path){forgetTurnLaneVehicle(v);v.path=f.path;v.pathSet=new Set(f.path);motionPlans.delete(v);}
   v.pos=f.pos;v.progress=f.progress;v.speed=f.speed;v.lane=f.lane;
   coreRoadFrames.set(v,f);
   if(!previous||Math.hypot(f.pose.x-previous.pose.x,f.pose.y-previous.pose.y)>1e-5){v.lastMovedAt=state.time;v.wait=0;}else v.wait+=gameDt;
   v.stopReason=f.wait>.2?'Core · รอการจราจร':'';
   if(oldNode!==v.path[v.pos]){const road=state.roads.get(v.path[v.pos]);if(road){road.load=Math.min(1.2,road.load+.15);markRoadDecay(road);}}
   if(oldNode!==v.path[v.pos]||oldLane!==v.lane||!v.occKey){release(v,true);if(state.roads.has(v.path[v.pos]))occupy(v,v.pos);}
   updateTrafficSpatial(v);
  }
  for(const e of result.events){const v=state.vehicles.get(e.id);if(!v)continue;
   const old=coreRoadFrames.get(v);coreRoadFrames.delete(v);
   if(e.type==='arrived'){
    if(v.phase==='parking_in'){coreArrivalPoses.delete(v);updateTrafficSpatial(v);}
    else{v.pos=v.path.length-1;v.progress=0;arrive(v,true);}
   }else{release(v);v.phase='stuck';v.heldPose=e.pose||old?.pose;v.speed=0;v.stopReason='Core: '+e.reason;setRouteMissing(v,true);v.nextRouteRetry=state.time+2;v.recoveryVersion=-1;updateTrafficSpatial(v);}
  }
 }catch(e){coreRoadPause(String(e?.message||e));}
}
window.SMCityCoreStatus=()=>({routing:coreRouteBridge?'core-first':'legacy',movement:coreRoadRequested?(coreRoadModule?'core-opt-in':'loading'):'legacy',error:coreRoadError,lastReject:coreRoadLastReject,legacyTripFallbacks:coreFallbackCount,road:coreRoadSession?.status()||null,...(coreRouteBridge?.status()||{})});
function route(start,end,firstNext=null,finalPrev=null,previousNode=null){
if(!state.roads.has(start)||!state.roads.has(end))return null;
const cacheKey=[state.version,start,end,firstNext?.join('.')||'',finalPrev?.join('.')||'',previousNode??-1].join('|');if(state.routeCache.has(cacheKey)){const cached=state.routeCache.get(cacheKey);state.routeCache.delete(cacheKey);state.routeCache.set(cacheKey,cached);return cached;}
if(coreRouteBridge){const result=coreRouteBridge.route(state,W,start,end,firstNext,finalPrev,previousNode,isTurnaround);if(result)return rememberRoute(cacheKey,result);}
const bounds=routeComponentBounds(start);if(!bounds.members.has(end))return rememberRoute(cacheKey,null);
const heuristic=node=>bounds.minimum*(bounds.orthogonal?Math.abs(node%W-end%W)+Math.abs(Math.floor(node/W)-Math.floor(end/W)):distance(node,end));
const heap=new Heap(),g=new Map(),came=new Map(),origin=`${start}:${previousNode??-1}`;heap.push({node:start,prev:previousNode??-1,key:origin,g:0,f:heuristic(start)});g.set(origin,0);
// Positive edge costs and a consistent heuristic settle a finite directed-road
// state space. Only an exhausted heap proves unreachability; a work quota must
// never be cached as a missing connection.
while(heap.length){const cur=heap.pop();if(cur.g!==g.get(cur.key))continue;if(cur.node===end&&cur.key!==origin&&(!finalPrev||finalPrev.includes(cur.prev))){const path=[];let key=cur.key;while(key){path.push(+key.split(':')[0]);key=came.get(key);}path.reverse();return rememberRoute(cacheKey,path);}
const r=state.roads.get(cur.node);for(const n of r.links){if(!state.roads.has(n)||cur.key===origin&&firstNext&&!firstNext.includes(n))continue;const reverse=n===cur.prev;if(reverse&&(cur.key===origin||!isTurnaround(cur.node)))continue;const key=`${n}:${cur.node}`,cost=cur.g+distance(cur.node,n)*roadWeight(n)+(reverse?3:0);if(cost>=(g.get(key)??Infinity))continue;g.set(key,cost);came.set(key,cur.key);heap.push({node:n,prev:cur.node,key,g:cost,f:cost+heuristic(n)});}}
return rememberRoute(cacheKey,null);
}
// A driveway starts in the outer-left lane. If the first intersection is too close
// to cross over for a right turn, take an available left turn (or straight) and
// find another forward-only route to the same destination. Never force a U-turn.
function safeDeparturePath(path,access){
 if(!path||path.length<3)return path;
 let travelled=0;
 for(let i=1;i<path.length-1;i++){
  travelled+=distance(path[i-1],path[i]);if(travelled>=9)break;
  if(junction(path[i])<3)continue;
  const incoming=dir(path[i-1],path[i]),outgoing=dir(path[i],path[i+1]);
  if((outgoing-incoming+4)%4!==1)break; // no abrupt right-lane crossing needed
  const links=state.roads.get(path[i])?.links;if(!links)break;
  for(const wanted of [(incoming+3)%4,incoming]){
   const next=[...links].find(n=>dir(path[i],n)===wanted);
   if(next==null)continue;
   const alternative=route(path[i],access.node,[next],access.prev,path[i-1]);
   if(alternative?.length>1)return path.slice(0,i).concat(alternative);
  }
  break;
 }
 return path;
}
function tripRoute(fromId,toId,fromGate,toGate,citizenId=null){const from=state.buildings.get(fromId),to=state.buildings.get(toId),allExits=from?from.access.filter(a=>a.exit):null,assigned=from&&CATALOG[from.key].dualParking&&citizenId!=null?lotSlots(from)[parkingSpace(from,citizenId)]:null,aa=from?(assigned?allExits.filter(a=>a.zone===assigned.zone):allExits):[{node:fromGate,next:null}],bb=to?to.access.filter(a=>a.entry):[{node:toGate,prev:null}];if(!aa?.length||!bb?.length)return null;const candidates=[];for(const a of aa)for(const b of bb)candidates.push({a,b,d:distance(a.node,b.node)+(roadWeight(a.node)>2?6:0)+(roadWeight(b.node)>2?6:0)});candidates.sort((a,b)=>a.d-b.d);for(const pair of candidates.slice(0,32)){const p=route(pair.a.node,pair.b.node,pair.a.next,pair.b.prev);if(p)return from?safeDeparturePath(p,pair.b):p;}return null;}
// Citizen habits are stable, but the schedule varies by individual and day.
// Hashing is deterministic: reloads and high population counts cannot change
// the calendar or create per-frame random decisions.
function habitRandom(id,day,salt=0){
 let n=Math.imul((id|0)^0x6c8e9cf5,1597334677)^Math.imul((day|0)+11,3812015801)^Math.imul((salt|0)+29,1103515245);
 n=Math.imul(n^n>>>16,2246822507);n=Math.imul(n^n>>>13,3266489909);
 return((n^n>>>16)>>>0)/4294967296;
}
function profile(i){
 const trait=i%4,early=habitRandom(i,0,9),shift=habitRandom(i,0,4);
 return{trait,leave:Math.round(395+early*140+(trait===2?35:0)),
  end:Math.round(1000+shift*155+(trait===2?30:0)),
  leisure:trait===0?['restaurant',null,'park',null][Math.floor(i/4)%4]:
   ['restaurant','mall',trait===1?'shop':'pub','park'][Math.floor(i/4)%4]};
}

// Lifestyle weights are weekday targets, conditioned on real employment and
// compatible shifts. They are never vehicle quotas or permanent citizen classes.
const LIFESTYLES=[
 ['regular','พนักงานทั่วไป',17],['early','คนทำงานเช้า',10],
 ['late','คนทำงานสาย',8],['night','คนทำงานกะค่ำ',5],
 ['food','สายทำงานและกิน',12],['social','สายทำงานและเที่ยว',9],
 ['flex','สายชีวิตยืดหยุ่น',8],['homebody','สายติดบ้าน',7],
 ['relax','สายพักผ่อน',7],['shopping','สายช็อปและใช้เงิน',6],
 ['nightlife','สายเที่ยวกลางคืน',6],['irregular','สายไม่มีตารางแน่นอน',5]
].map(([id,name,weight])=>({id,name,weight}));
const SERVICE_HOURS={civic:[0,1440],restaurant:[360,1560],mall:[600,1440],shop:[420,1440],park:[300,1380],pub:[1080,1620],casino:[0,1440]};
const SERVICE_STAY={restaurant:[40,75],mall:[60,120],shop:[20,45],park:[30,90],pub:[90,180],casino:[60,150]};
function serviceWindow(kind,at){
 const hours=SERVICE_HOURS[kind];if(!hours)return null;
 if(kind==='casino'||kind==='civic')return{open:-Infinity,close:Infinity};
 const day=Math.floor(at/1440);
 for(const d of [day-1,day]){const open=d*1440+hours[0],close=d*1440+hours[1];if(at>=open&&at<close)return{open,close};}
 return null;
}
function weightedLifestyle(c,day,ids,salt){
 const r=ensureRoutine(c),weights=ids.map(i=>{
  let w=LIFESTYLES[i].weight;
  if(i===r.affinity)w*=2;
  if(c.profile.trait===0&&i===0)w*=1.7;
  // Trait 1: easygoing food, shopping and recreation.
  if(c.profile.trait===1&&[4,8,9].includes(i))w*=1.6;
  // Trait 2: partygoer prioritizes social and late-night outings without
  // replacing the citizen's job or forcing any particular trip.
  if(c.profile.trait===2&&i===5)w*=2;
  if(c.profile.trait===2&&i===10)w*=2.8;
  if(c.profile.trait===3&&i===9)w*=1.8;
  if(i===7)w*=1.5-r.sociability;
  return w;
 });
 let n=habitRandom(c.id,day,salt)*weights.reduce((a,b)=>a+b,0);
 for(let k=0;k<ids.length;k++){n-=weights[k];if(n<0)return ids[k];}return ids[ids.length-1];
}
function ensureRoutine(c){
 if(!c.routine)c.routine={seed:c.id,advance:0,lateStreak:0,earlyStreak:0,
  postPreference:Math.floor(habitRandom(c.id,0,33)*4),sociability:habitRandom(c.id,0,34),
  weekdayShift:Math.round((habitRandom(c.id,0,35)-.5)*24)};
 const r=c.routine;
 if(!Number.isFinite(r.advance))r.advance=0;
 if(!Number.isFinite(r.punctuality))r.punctuality=habitRandom(c.id,0,36);
 if(!Number.isFinite(r.trafficTolerance))r.trafficTolerance=habitRandom(c.id,0,37);
 if(!Number.isFinite(r.affinity)){
  let n=habitRandom(c.id,0,38)*100;r.affinity=11;
  for(let i=0;i<LIFESTYLES.length;i++){n-=LIFESTYLES[i].weight;if(n<0){r.affinity=i;break;}}
 }
 if(r.preferences&&r.preferences.casino==null)r.preferences.casino=.25+habitRandom(c.id,0,145)*1.2;
 if(!r.preferences)r.preferences=Object.fromEntries(Object.keys(SERVICE_STAY).map((k,i)=>[k,.2+habitRandom(c.id,0,40+i)+(c.profile.leisure===k?1:0)]));
 return r;
}
// Derive a preference boost from the permanent personality rather than
// modifying stored preferences: old city saves receive the new behavior too.
function citizenServicePreference(c,kind){
 const base=ensureRoutine(c).preferences?.[kind]||.3;
 if(c.profile?.trait===2&&kind==='pub')return base*2.6;
 if(c.profile?.trait===2&&kind==='casino')return base*2.4;
 if(c.profile?.trait===1&&kind==='shop')return base*1.4;
 if(c.profile?.trait===1&&kind==='restaurant')return base*1.2;
 return base;
}
function workRoutine(c){
 const b=state.buildings.get(c.workId);if(!b)return null;const kind=CATALOG[b.key].kind;
 const workerIndex=[...b.workers].sort((a,b)=>a-b).indexOf(c.id),slot=(workerIndex<0?c.id:workerIndex)%3;
 if(kind==='casino'||kind==='factory'||kind==='hotel'){
  const start=[60,540,1020][slot];return{kind,shift:slot===0||slot===2?3:0,leave:start-65,end:start+480,open:0,close:2880};
 }
 if(kind==='pub')return{kind,shift:3,leave:1015,end:1620,open:960,close:1740};
 if(kind==='office'){
  const start=480+Math.round(habitRandom(c.id,0,52)*90);return{kind,shift:0,leave:start-65,end:start+480,open:420,close:1200};
 }
 const starts=kind==='park'?[300,720,1080]:kind==='mall'?[600,900,1140]:kind==='restaurant'?[360,840,1200]:[420,780,1080];
 const start=starts[slot],end=Math.min(SERVICE_HOURS[kind][1],start+480);
 return{kind,shift:slot===2?2:0,leave:start-65,end,open:SERVICE_HOURS[kind][0]-60,close:SERVICE_HOURS[kind][1]};
}
// Regular weekly days off: stable per person, never rerolled every morning.
function worksOnDay(c,day,w=workRoutine(c)){
 if(c.profile.trait===3||!w||c.movingOut)return false;
 if(Number.isFinite(c.arrivedAt)&&Math.floor(c.arrivedAt/1440)===day&&c.arrivedAt%1440>w.leave+65)return false;
 const weekday=((day%7)+7)%7;
 if(w.kind==='office')return c.id%12===0?![1,2].includes(weekday):weekday<5;
 const off=(w.kind==='factory'?c.id%7:c.id%5),second=(off+3)%7;
 return weekday!==off&&weekday!==second;
}

// Planning units: road blocks and simulation minutes, independent of UI speed.
const RESIDENT_TRAVEL_MINUTES=180;
const TRAVEL_PLANNING={version:3,minutesPerBlock:2,accessMinutes:10,waitMinutes:10};
function travelEstimate(path){
 if(!Array.isArray(path)||!path.length)return null;
 let blocks=0;for(let i=1;i<path.length;i++)blocks+=distance(path[i-1],path[i]);
 const roadMinutes=blocks*TRAVEL_PLANNING.minutesPerBlock;
 return{blocks,roadMinutes,accessMinutes:TRAVEL_PLANNING.accessMinutes,waitMinutes:TRAVEL_PLANNING.waitMinutes,totalMinutes:Math.ceil(roadMinutes+TRAVEL_PLANNING.accessMinutes+TRAVEL_PLANNING.waitMinutes)};
}
// Daily plans share static travel estimates. Live trips still check routes and
// capacity afresh; a road edit or a changed driveway invalidates these entries.
const planningTravelCaches=new WeakMap();
function buildingTravelEstimate(c,from,to){
 if(from===to)return{blocks:0,roadMinutes:0,accessMinutes:0,waitMinutes:0,totalMinutes:0};
 const source=state.buildings.get(from),target=state.buildings.get(to);
 if(!source||!target)return travelEstimate(tripRoute(from,to,null,null,c?.locationId===from?c.id:null));
 const citizenId=c?.locationId===from?c.id:null;
 const assigned=CATALOG[source.key].dualParking&&citizenId!=null?lotSlots(source)[parkingSpace(source,citizenId)]:null;
 let cache=planningTravelCaches.get(state);
 if(!cache||cache.version!==state.version){cache={version:state.version,entries:new Map()};planningTravelCaches.set(state,cache);}
 const key=from+'|'+to+'|'+(assigned?.zone??'all'),entry=cache.entries.get(key);
 if(entry&&entry.source===source&&entry.target===target&&entry.fromAccess===source.access&&entry.toAccess===target.access)return entry.estimate?{...entry.estimate}:null;
 const estimate=travelEstimate(tripRoute(from,to,null,null,citizenId));
 if(cache.entries.size>=4096)cache.entries.delete(cache.entries.keys().next().value);
 cache.entries.set(key,{source,target,fromAccess:source.access,toAccess:target.access,estimate});
 return estimate?{...estimate}:null;
}
function nextPlannedWork(c,plan,index,at){
 const today=Math.floor(at/1440),plans=[plan,lifePlan(c,today),lifePlan(c,today+1)].filter(Boolean),options=[];
 for(const p of new Set(plans))for(let i=0;i<p.steps.length;i++){
  const step=p.steps[i];if(step.kind!=='work'||(p===plan&&i<=index))continue;
  const deadline=p.day*1440+step.deadline;
  if(deadline>at)options.push({deadline,buildingId:step.workId});
 }
 return options.sort((a,b)=>a.deadline-b.deadline)[0]||null;
}
function optionalActivityFits(c,plan,index,target,arrival,duration){
 const end=arrival+duration,next=nextPlannedWork(c,plan,index,state.time);
 if(next){const trip=buildingTravelEstimate(c,target,next.buildingId);if(!trip||end+trip.totalMinutes>next.deadline)return false;}
 if(Number.isFinite(plan.leisureEnd)){
  const home=buildingTravelEstimate(c,target,c.homeId);
  if(!home||end+home.totalMinutes>plan.day*1440+plan.leisureEnd)return false;
 }
 return true;
}
function skipOptionalActivity(c,reason){
 const run=c.lifeRun;if(!run)return;
 const step=run.plan.steps[run.index];
 unstartedResult(c,step,'missed',reason);c.pending=null;lifeAdvance(c);
}

function estimatePlanTravel(c,plan){
 let origin=c.homeId,cursor=-Infinity,lastStart=-Infinity;
 const finalized=[];
 for(const proposed of plan.steps){
  const step={...proposed};delete step.planningSkipped;
  let at=Math.max(step.at,cursor,lastStart+MIN_DAILY_ACTIVITY_GAP),target=step.kind==='work'?step.workId:step.kind==='home'?c.homeId:null;
  let estimate=target?buildingTravelEstimate(c,origin,target):null;
  if(SERVICE_STAY[step.kind]){
   // Choose a time-compatible activity before the itinerary becomes a promise.
   // Once promised, missing capacity/routes are reported instead of substituted.
   const eligible=Object.keys(SERVICE_STAY).filter(k=>k!==CATALOG[state.buildings.get(origin)?.key]?.kind).filter(k=>{const w=serviceWindow(k,plan.day*1440+at);return w&&w.close>=plan.day*1440+at+RESIDENT_TRAVEL_MINUTES+SERVICE_STAY[k][0];});
   if(!eligible.includes(step.kind))step.kind=eligible.sort((a,b)=>citizenServicePreference(c,b)-citizenServicePreference(c,a))[0]||'casino';
   step.duration=Math.max(SERVICE_STAY[step.kind][0],Math.min(SERVICE_STAY[step.kind][1],step.duration||SERVICE_STAY[step.kind][0]));
   const from=state.buildings.get(origin),choices=[...state.buildings.values()].filter(b=>CATALOG[b.key].kind===step.kind&&b.id!==origin).sort((a,b)=>Math.abs(a.x-(from?.x||0))+Math.abs(a.y-(from?.y||0))+destinationRoadPenalty(a)-Math.abs(b.x-(from?.x||0))-Math.abs(b.y-(from?.y||0))-destinationRoadPenalty(b));
   for(const b of choices){const t=buildingTravelEstimate(c,origin,b.id);if(t){target=b.id;estimate=t;break;}}
   const next=plan.steps.slice(plan.steps.indexOf(proposed)+1).find(s=>s.kind==='work'&&!s.resume);
   if(next?.kind==='work'&&!next.resume){
    const onward=target?buildingTravelEstimate(c,target,next.workId):null;
    if(at+RESIDENT_TRAVEL_MINUTES+step.duration+RESIDENT_TRAVEL_MINUTES>next.deadline)continue;
   }
  }
  const travel=RESIDENT_TRAVEL_MINUTES;
  if(step.kind==='work'){
   step.at=Math.max(at,Math.min(step.at,step.deadline-travel));
   step.estimatedAt=step.at;cursor=Math.max(step.at+travel,step.until);
  }else{
   step.at=at;step.estimatedAt=at;step.deadline=at+travel;
   if(SERVICE_STAY[step.kind])step.expires=step.deadline+step.duration;
   cursor=at+travel+(step.duration||step.rest||0);
  }
  step.travelEstimate=estimate;step.destinationId=target;finalized.push(step);lastStart=step.at;if(target)origin=target;
 }
 if(finalized.length<4){
  const home=finalized.pop()||{kind:'home',at:cursor,sleep:true};
  while(finalized.length<3){
   const at=Math.max(cursor+20,(finalized.at(-1)?.at??0)+MIN_DAILY_ACTIVITY_GAP),kinds=Object.keys(SERVICE_STAY).filter(k=>serviceWindow(k,plan.day*1440+at+45));
   const kind=kinds.sort((a,b)=>citizenServicePreference(c,b)-citizenServicePreference(c,a))[0]||'casino';
   finalized.push({kind,at,duration:SERVICE_STAY[kind][0],expires:at+240});cursor=at+45+SERVICE_STAY[kind][0];
  }
  finalized.push({...home,at:Math.max(home.at,cursor,(finalized.at(-1)?.at??0)+MIN_DAILY_ACTIVITY_GAP)});
  return estimatePlanTravel(c,{...plan,steps:finalized});
 }
 plan.steps=finalized;plan.travelPlanningVersion=TRAVEL_PLANNING.version;
 return plan;
}
function migrateTravelPlanning(){
 const day=Math.floor(state.time/1440);
 for(const c of state.citizens.values()){
  if(c.tourist||!c.resident||c.removed)continue;
  for(const d of [...c.scheduled]){
   if(d<=day||c.lifeRun?.day===d||c.lifePlans?.[d]?.travelPlanningVersion===TRAVEL_PLANNING.version)continue;
   c.scheduled.delete(d);if(c.lifePlans)delete c.lifePlans[d];
   state.events=state.events.filter(e=>!(e.citizenId===c.id&&e.day===d&&e.action==='lifeStart'));
  }
  scheduleDay(c,day+1);
 }
 eventHeapify();
}

// At least four destinations per day (returning home counts), with >=3
// simulation-hours between planned starts. Keep each citizen's lifestyle
// preferences and the real work shift; do not turn padding into fake trips.
const MIN_DAILY_ACTIVITY_GAP=180;
function spacedDailyActivities(c,day,steps,works,style){
 const wishes=steps.filter(s=>SERVICE_STAY[s.kind]).map(s=>s.kind);
 const lastHome=[...steps].reverse().find(s=>s.kind==='home')||{kind:'home'};
 const pick=(slot,at,previous=null)=>{
  const kinds=Object.keys(SERVICE_STAY).filter(kind=>{
   const window=serviceWindow(kind,day*1440+at+50);
   return window&&window.close>=day*1440+at+50+SERVICE_STAY[kind][0];
  });
  const choices=kinds.length?kinds:['casino'];
  const weights=choices.map(kind=>citizenServicePreference(c,kind)*(wishes.includes(kind)?3:1)*(kind===previous?.kind?.3:1));
  let roll=habitRandom(c.id,day,160+slot)*weights.reduce((sum,w)=>sum+w,0),kind=choices.at(-1);
  for(let i=0;i<choices.length;i++){roll-=weights[i];if(roll<0){kind=choices[i];break;}}
  const [min,max]=SERVICE_STAY[kind];
  const duration=Math.round(min+habitRandom(c.id,day,170+slot)*(Math.min(max,115)-min));
  return{kind,at,duration,expires:at+Math.max(260,duration+155)};
 };
 if(works){
  const firstWork=steps.find(s=>s.kind==='work'&&!s.resume);
  // Spacing collapses lunch/resume outings into one shift; retain its real end.
  const work=firstWork?{...firstWork,until:Math.max(...steps.filter(s=>s.kind==='work').map(s=>s.until))}:null;
  if(work){
   // Late/night shifts cannot fit two outings after work and still get home
   // before the next 06:00 boundary. Put the outings before that shift.
   if(work.until>1320&&work.at>=720){
    const firstAt=Math.max(360,Math.min(540,work.at-420));
    const secondAt=Math.max(firstAt+MIN_DAILY_ACTIVITY_GAP,work.at-220);
    const first=pick(0,firstAt),second=pick(1,secondAt,first);
    return[first,second,{...work},{...lastHome,at:Math.max(work.until+25,work.at+MIN_DAILY_ACTIVITY_GAP),sleep:true}];
   }
   const firstAt=Math.max(work.until+25,work.at+MIN_DAILY_ACTIVITY_GAP);
   const secondAt=firstAt+195,first=pick(0,firstAt),second=pick(1,secondAt,first);
   return[{...work},first,second,{...lastHome,at:secondAt+200,sleep:true}];
  }
 }
 const routine=ensureRoutine(c);
 const rested=(routine.lastHomeAt??day*1440)+360-day*1440;
 const start=Math.max(480,Math.min(840,rested),style===10||style===11?740:480+Math.round(habitRandom(c.id,day,181)*170));
 const gap=195+Math.round(habitRandom(c.id,day,182)*35);
 const first=pick(0,start),second=pick(1,start+gap,first),third=pick(2,start+gap*2,second);
 return[first,second,third,{...lastHome,at:start+gap*3,sleep:true}];
}
function planForDay(c,day){
 const r=ensureRoutine(c),w=workRoutine(c),weekday=((day%7)+7)%7,weekend=weekday>=5,works=worksOnDay(c,day,w);
 const random=s=>habitRandom(c.id,day,s),pick=(lo,hi,s)=>Math.round(lo+random(s)*(hi-lo));
 const style=works?(w.shift===3?3:weightedLifestyle(c,day,[0,1,2,4,5,6],55)):weightedLifestyle(c,day,[7,8,9,10,11],55);
 const steps=[],add=(kind,at,extra={})=>steps.push({kind,at,...extra});
 const prefer=(salt,allow=Object.keys(SERVICE_STAY))=>{
  let n=random(salt)*allow.reduce((sum,k)=>sum+citizenServicePreference(c,k),0);
  for(const k of allow){n-=citizenServicePreference(c,k);if(n<0)return k;}return allow[0];
 };
 let commuteDistance=0;const path=works?tripRoute(c.homeId,c.workId,null,null,c.id):null;
 if(path)for(let k=1;k<path.length;k++)commuteDistance+=distance(path[k-1],path[k]);
 const commuteMinutes=RESIDENT_TRAVEL_MINUTES;
 const workArrival=works?w.leave+65:null,end=works?w.end:null;
 const leave=works?Math.round(workArrival-commuteMinutes-r.advance-random(17)*(8+(1-r.punctuality)*16)):null;
 const nextW=workRoutine(c),nextWorks=worksOnDay(c,day+1,nextW);
 const finishBy=nextWorks?Math.min(1620,1440+nextW.leave+65-commuteMinutes-360):1620;
 const service=(kind,at,salt,limit=finishBy)=>{
  const hours=SERVICE_HOURS[kind],range=SERVICE_STAY[kind];
  // A casino remains open overnight, but a citizen still needs time to rest.
  if(at>=limit-25)return;
  const duration=pick(range[0],range[1],salt);
  add(kind,at,{duration,expires:Math.min(limit,at+Math.max(180,duration+100))});
 };
 const home=(at,rest,sleep=false)=>add('home',at,{...(rest?{rest}:{}),sleep});
 if(works){
  if(leave>480&&random(61)<.55)service('restaurant',Math.max(360,leave-85),62,leave-5);
  add('work',leave,{until:end,deadline:workArrival,workId:c.workId});
  if(style===4&&workArrival<660&&end>900){
   const lunch=pick(690,780,63);steps[steps.length-1].until=lunch;
   add('restaurant',lunch,{duration:pick(40,50,64),expires:lunch+120,lunch:true});
   add('work',lunch+75,{until:end,deadline:lunch+150,workId:c.workId,resume:true});
  }
  const after=end+pick(3,40,65),dayWorker=end<=1260;
  // Most day workers have more than one destination after their shift.
  if(after<finishBy-60){
   service('restaurant',after,66);
   service(prefer(68,after>=1440?['restaurant','casino']:['shop','mall','park','casino']),after+90,69);
   if(dayWorker&&random(70)<.8&&finishBy>1320){
    home(after+150,pick(35,70,71));
    service(prefer(72,['restaurant','pub','casino']),Math.max(1200,after+210),73);
    if((weekday===4||weekday===5)&&random(74)<.45)service(prefer(75,['pub','casino']),Math.max(1320,after+290),76);
   }
  }
  home(after,undefined,true);
 }else{
  const start=Math.max(540,Math.round((r.lastHomeAt||day*1440)+360-day*1440),pick(540,590,80));
  {
   service(prefer(85,['restaurant','shop','park']),start,86);
   service(prefer(87,['mall','shop','casino','park']),Math.max(610,start+75),88);
   service('restaurant',Math.max(720,start+170),89);
   home(start+240,pick(45,85,90));
   service(prefer(91,['mall','park','shop','casino']),start+pick(270,330,92),93);
   service('restaurant',pick(1080,1170,94),95);
   if(style===10||random(96)<(weekend?.9:.7)){
    home(1170,pick(35,65,97));service(prefer(98,['pub','casino','restaurant']),pick(1230,1350,99),100);
   }
   home(1260,undefined,true);
  }
 }
 // Every itinerary has at least four real destinations, including home.
// Keep the final home trip last; no same-building synthetic work score.
while(steps.length<4){
 const final=steps.pop(),last=steps.at(-1),at=Math.max(last?.at||600,last?.until||0)+(last?.duration||0)+90;
 const kinds=Object.keys(SERVICE_STAY).filter(k=>serviceWindow(k,day*1440+at));
 const kind=prefer(150+steps.length,kinds.length?kinds:['casino']);
 steps.push({kind,at,duration:pick(...SERVICE_STAY[kind],155+steps.length),expires:at+240});
 steps.push({...final,at:at+150});
}
 // Readiness is based on actual arrival, not a teleport to the next timetable slot.
 let cursor=0;for(const step of steps){step.estimatedAt=Math.max(step.at,cursor);cursor=step.kind==='work'?Math.max(step.estimatedAt,step.until):step.estimatedAt+(step.duration||step.rest||0)+15;}
 return estimatePlanTravel(c,{version:500,token:'500:'+day,day,works,weekend,lifestyle:LIFESTYLES[style].id,style,leave,end,postDelay:10,
  desiredArrival:workArrival,workId:c.workId,kind:steps.find(s=>SERVICE_STAY[s.kind])?.kind,
  leisureStart:steps.find(s=>SERVICE_STAY[s.kind])?.at??600,leisureEnd:finishBy,steps:spacedDailyActivities(c,day,steps,works,style)});
}

function lifestyleName(plan){return LIFESTYLES.find(l=>l.id===plan?.lifestyle)?.name||'กิจวัตรเดิม';}
function lifestyleStepName(s){return s.kind==='work'?(s.resume?'กลับเข้าทำงาน':'ทำงาน'):s.kind==='home'?'กลับบ้าน':KINDS[s.kind]?.name||s.kind;}
function lifePlan(c,day){return c.lifePlans?.[day]||(c.dailyPlan?.day===day?c.dailyPlan:null);}
const HOME_ACTIVITY_TARGETS=[{from:180,to:600,limit:null},{from:600,to:1080,limit:.20},{from:1080,to:1440,limit:.30},{from:0,to:180,limit:.50}];
function homeActivityLimit(at=state.time){const minute=((at%1440)+1440)%1440;return HOME_ACTIVITY_TARGETS.find(s=>minute>=s.from&&minute<s.to).limit;}
function activitySnapshot(){
 let population=0,home=0,pending=0;for(const c of state.citizens.values()){
  if(!c.resident||c.removed||c.movingOut)continue;population++;
  const b=state.buildings.get(c.homeId);if(b?.parked.has(c.id)&&c.locationId===c.homeId){home++;if(c.vehicleId||c.adaptiveRequest)pending++;}
 }
 const limit=homeActivityLimit();return{population,home,pending,ratio:population?home/population:0,limit,excess:limit==null?0:Math.max(0,home-pending-Math.floor(population*limit))};
}
function chooseCityOuting(c,requests=new Map()){
 const hour=(state.time%1440)/60,origin=state.buildings.get(c.locationId);if(!origin)return{reason:'ไม่มีอาคารต้นทาง'};
 const allowed=hour>=18||hour<3?['restaurant','pub','casino','shop','mall']:['restaurant','shop','mall','park','casino'];
 const kinds=allowed.filter(k=>serviceWindow(k,state.time)).sort((a,b)=>citizenServicePreference(c,b)-citizenServicePreference(c,a));
 let exists=false,space=false,incoming=null;
 for(const kind of kinds){
  const win=serviceWindow(kind,state.time),duration=Math.round(SERVICE_STAY[kind][0]+habitRandom(c.id,Math.floor(state.time/15),183)*30);
  const choices=[...state.buildings.values()].filter(b=>b.id!==origin.id&&CATALOG[b.key].kind===kind).sort((a,b)=>distance(id(a.x,a.y),id(origin.x,origin.y))+destinationRoadPenalty(a)-distance(id(b.x,b.y),id(origin.x,origin.y))-destinationRoadPenalty(b));
  for(const b of choices){exists=true;const held=requests.get(b.id)||0;
   if(b.visitors.size+b.reservedService+held>=CATALOG[b.key].service)continue;
   // This synchronous search cannot retarget vehicles. Count them only when
   // capacity first matters, and keep each destination's parked count live.
   if(!incoming)incoming=incomingParkingIndex().counts;
   if(Math.max(0,CATALOG[b.key].parkingCapacity-b.parked.size-(incoming.get(b.id)||0))<=held)continue;space=true;
   const path=tripRoute(origin.id,b.id,null,null,c.id);if(!path)continue;
   let length=0;for(let k=1;k<path.length;k++)length+=distance(path[k-1],path[k]);const eta=travelEstimate(path).totalMinutes;
   const day=Math.floor(state.time/1440),workPlans=[lifePlan(c,day),lifePlan(c,day+1)].filter(Boolean);
   const upcoming=workPlans.flatMap(plan=>plan.steps.filter(s=>s.kind==='work'&&s.at+plan.day*1440>state.time).map(step=>({at:step.at+plan.day*1440}))).sort((a,b)=>a.at-b.at)[0];
   const quiet=(hour<3?Math.floor(state.time/1440)*1440+180:(Math.floor(state.time/1440)+1)*1440+180);
   const end=Math.min(quiet,upcoming?upcoming.at:Infinity);
   const homeTrip=buildingTravelEstimate(c,b.id,c.homeId);if(!homeTrip||state.time+RESIDENT_TRAVEL_MINUTES+duration>win.close||state.time+RESIDENT_TRAVEL_MINUTES*2+duration>end)continue;
   return{kind,buildingId:b.id,duration,end};
  }
 }
 return{reason:!exists?'ไม่มีสถานที่เปิดรองรับ':!space?'บริการหรือที่จอดเต็ม':'ไม่มีเส้นทางหรือเวลาไม่พอ'};
}
function startCityOuting(c,extra){
 if(!c)return;const request=c.adaptiveRequest;if(!request||request.token!==extra.token)return;
 const readyAt=(c.lastMissionStartedAt??-Infinity)+MIN_DAILY_ACTIVITY_GAP;
 if(state.time<readyAt){schedule(c,readyAt,'cityOuting',extra);return;}
 c.adaptiveRequest=null;if(c.removed||c.movingOut||c.vehicleId||c.lifeRun||c.locationId!==c.homeId)return;
 const chosen=chooseCityOuting(c);if(chosen.reason)return; // no invented failed trip
 const day=Math.floor(state.time/1440),token=request.token,plan={version:251,token,source:'adaptive',day,steps:[
  {kind:chosen.kind,at:state.time-day*1440,duration:chosen.duration,deadline:state.time-day*1440+RESIDENT_TRAVEL_MINUTES,expires:state.time-day*1440+RESIDENT_TRAVEL_MINUTES+chosen.duration,preferredBuilding:chosen.buildingId},
  {kind:'home',at:state.time-day*1440+RESIDENT_TRAVEL_MINUTES+chosen.duration,deadline:state.time-day*1440+RESIDENT_TRAVEL_MINUTES*2+chosen.duration}]};
 c.lifeRun={day,index:0,retry:0,token,plan};c.lastAdaptiveOuting=state.time;
 runLifestyle(c,'life',{day,index:0,token});
}
function updateCityActivity(){
 const day=Math.floor(state.time/1440),minute=state.time%1440;
 if(minute>=360&&state.morningPlanningDay!==day){
  state.morningPlanningDay=day;
  for(const c of state.citizens.values())if(c.resident&&!c.removed&&!c.movingOut){scheduleDay(c,day);scheduleDay(c,day+1);}
 }
 if(state.time<(state.nextActivityCheck||0))return;
 state.nextActivityCheck=(Math.floor(state.time/15)+1)*15;
 const report=activitySnapshot(),blocked={},requests=new Map();
 for(const c of state.citizens.values())if(c.adaptiveRequest)requests.set(c.adaptiveRequest.buildingId,(requests.get(c.adaptiveRequest.buildingId)||0)+1);
 // Wake the next cohort ahead of 10:00 rather than ejecting everyone at 10:00.
 const proactive=minute>=555&&minute<600,needed=proactive?Math.max(0,report.home-report.pending-Math.floor(report.population*.2)):report.excess;
 let budget=Math.min(needed,Math.max(1,Math.ceil(report.population*.12))),queued=0;
 if(report.limit!=null||proactive){
  const candidates=[...state.citizens.values()].filter(c=>c.resident&&!c.removed&&!c.movingOut&&c.locationId===c.homeId&&!c.vehicleId&&!c.adaptiveRequest&&(!c.lifeRun||(c.lifeRun.plan.steps[c.lifeRun.index]?.kind==='home'&&c.lifeRun.plan.steps[c.lifeRun.index]?.rest&&SERVICE_STAY[c.lifeRun.plan.steps[c.lifeRun.index+1]?.kind])))
   .sort((a,b)=>habitRandom(a.id,Math.floor(state.time/15),181)-habitRandom(b.id,Math.floor(state.time/15),181));
  for(const c of candidates){
   if(budget<=0)break;
   if(c.sleepUntil>state.time){blocked['กำลังนอนพัก']=(blocked['กำลังนอนพัก']||0)+1;continue;}
   const rest=state.time-(c.routine?.lastHomeAt??state.time-360);
   if(rest<45||(state.time-(c.lastAdaptiveOuting??-Infinity))<120){blocked['กำลังพัก']=(blocked['กำลังพัก']||0)+1;continue;}
   const morningRest=minute<600&&rest<360;
   if(morningRest){blocked['พักจากกะดึก']=(blocked['พักจากกะดึก']||0)+1;continue;}
   const chosen=chooseCityOuting(c,requests);if(chosen.reason){blocked[chosen.reason]=(blocked[chosen.reason]||0)+1;continue;}
   if(c.lifeRun){
    const run=c.lifeRun,next=run.plan.steps[run.index+1];next.kind=chosen.kind;next.duration=chosen.duration;
    next.at=Math.max(run.plan.steps[run.index].at+MIN_DAILY_ACTIVITY_GAP,state.time-run.day*1440+1+habitRandom(c.id,Math.floor(state.time/15),182)*13);next.deadline=next.at+RESIDENT_TRAVEL_MINUTES;next.expires=next.deadline+chosen.duration;next.destinationId=chosen.buildingId;
    c.activityUntil=null;lifeAdvance(c);requests.set(chosen.buildingId,(requests.get(chosen.buildingId)||0)+1);budget--;queued++;continue;
   }
   const token='extra:'+day+':'+Math.floor(state.time/15)+':'+c.id;
   c.adaptiveRequest={...chosen,token};requests.set(chosen.buildingId,(requests.get(chosen.buildingId)||0)+1);
   schedule(c,state.time+1+habitRandom(c.id,Math.floor(state.time/15),182)*13,'cityOuting',{token});budget--;queued++;
  }
 }
 const resting=[...state.citizens.values()].filter(c=>c.resident&&!c.removed&&c.locationId===c.homeId&&!c.vehicleId&&c.lifeRun).length;if(resting)blocked['พักหรือรอตามแผน']=resting;
 state.homeActivityReport={...report,at:state.time,queued,blocked};
}
function migrateActivity251(){
 const day=Math.floor(state.time/1440),changed=[];
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed||c.activityVersion===251)continue;c.activityVersion=251;ensureRoutine(c);changed.push(c);
  // Keep every in-progress shift/trip; only unused future days are rebuilt.
  for(const d of [...c.scheduled])if(d>day){c.scheduled.delete(d);if(c.lifePlans)delete c.lifePlans[d];}
 }
 if(changed.length){const ids=new Set(changed.map(c=>c.id));state.events=state.events.filter(e=>!ids.has(e.citizenId)||e.action!=='lifeStart'||e.day<=day);eventHeapify();for(const c of changed)scheduleDay(c,day+1);}
 state.nextActivityCheck=state.time;
}

function scheduleDay(c,day){
 if(c.lessonFirstWork&&guide?.city===state&&!guide.jobsReady&&day===Math.floor(state.time/1440))return;
 if(c.scheduled.has(day)||c.removed||c.movingOut){if(day===Math.floor(state.time/1440)&&c.lifePlans?.[day])c.dailyPlan=c.lifePlans[day];return;}
 assignJob(c);c.scheduled.add(day);if(c.scheduled.size>4)c.scheduled.delete(Math.min(...c.scheduled));
 const plan=planForDay(c,day);
 if(c.lessonFirstWork&&c.workId&&day===Math.floor(state.time/1440)){
  const at=state.time-day*1440+1,until=at+240;
  plan.steps=[{kind:'work',at,until,deadline:at+180,workId:c.workId},{kind:'home',at:until,until:until+240}];
  delete c.lessonFirstWork;
 }
 if(day===Math.floor(state.time/1440)||!c.dailyPlan)c.dailyPlan=plan;
 if(!c.lifePlans)c.lifePlans={};c.lifePlans[day]=plan;
 for(const key of Object.keys(c.lifePlans))if(+key<day-1&&+key!==c.lifeRun?.day)delete c.lifePlans[key];
 if(plan.steps.length)schedule(c,Math.max(state.time+.5,day*1440+plan.steps[0].at),'lifeStart',{day,token:plan.token});
}
function lifeAdvance(c){
 const run=c.lifeRun;if(!run)return;
 c.pending=null;run.index++;run.retry=0;
 if(run.index>=run.plan.steps.length){c.lifeRun=null;c.activityUntil=null;return;}
 const step=run.plan.steps[run.index];
 schedule(c,Math.max(state.time+.5,run.day*1440+step.at),'life',{day:run.day,index:run.index,token:run.token});
}
function lifeRetry(c,step,problem){
 const run=c.lifeRun;if(!run)return;
 const end=run.day*1440+(step.expires??step.until??1740);
 if(step.kind==='home'){run.retry++;if(run.retry===4)unstartedResult(c,step,'unavailable',problem);}
 if(SERVICE_STAY[step.kind]&&state.time+15>=end){skipOptionalActivity(c,'หมดเวลารอก่อนออกเดินทาง');return;}
 if(step.kind!=='home'&&(++run.retry>=4||state.time+15>=end)){unstartedResult(c,step,'unavailable',problem);lifeAdvance(c);return;}
 const action=step.kind==='work'?'work':step.kind==='home'?'home':'leisure';
 c.pending={action,kind:SERVICE_STAY[step.kind]?step.kind:undefined,end,life:true,day:run.day,index:run.index,
  attempts:run.retry,next:state.time+15+habitRandom(c.id,run.day,80+run.retry)*15,expires:step.kind==='home'?state.time+1440:end};
 c.problem=problem;
 // Retries are heap events, not a scan of all residents every frame.
 schedule(c,c.pending.next,'life',{day:run.day,index:run.index,token:run.token});
}
function runLifestyle(c,action,extra){
 if(!c||!c.resident||c.removed||c.movingOut)return;
 if(action==='lifeStart'){
  const plan=lifePlan(c,extra.day);if(!plan||!plan.steps.length||extra.token!==plan.token)return;
  if(c.lifeRun?.day===extra.day&&c.lifeRun.token===plan.token)return;
  if(c.lifeRun||c.vehicleId){if(state.time<(extra.day+1)*1440)schedule(c,Math.max(state.time+30,c.activityUntil||0),'lifeStart',{day:extra.day,token:plan.token});return;}
  c.lifeRun={day:extra.day,index:0,plan,retry:0,token:plan.token};
 }
 const run=c.lifeRun;
 if(!run||extra.token!==run.token||extra.day!==run.day||(extra.index!=null&&extra.index!==run.index))return;
 if(c.vehicleId)return;
 if(action!=='lifeNext'&&state.time<(c.activityUntil||0))return;
  if(action==='lifeNext'){if(state.time<(c.activityUntil||0))return;finishResidentService(c);c.activityUntil=null;lifeAdvance(c);return;}
 const step=run.plan.steps[run.index],base=run.day*1440,meta={day:run.day,index:run.index,token:run.token};
 if(!step)return;
 if(step.kind!=='work'&&step.kind!=='home'&&c.locationId===c.homeId&&c.sleepUntil>state.time){schedule(c,c.sleepUntil,'life',meta);return;}
 const readyAt=Math.max(base+step.at,(c.lastMissionStartedAt??-Infinity)+MIN_DAILY_ACTIVITY_GAP);
 if(state.time<readyAt){schedule(c,readyAt,'life',meta);return;}
 c.pending=null;
 if(step.kind==='work'){
  assignJob(c);
  if(!c.workId||c.workId!==step.workId||state.time>=base+step.until){unstartedResult(c,step,state.time>=base+step.until?'missed':'unavailable',state.time>=base+step.until?'หมดกะทำงานก่อนเริ่มเดินทาง':!c.workId?'ไม่มีงานรองรับ':'สถานที่ทำงานเปลี่ยนจากแผน');lifeAdvance(c);return;}
  if(c.locationId===c.workId){c.state='อยู่ที่ทำงาน';c.activityUntil=base+step.until;schedule(c,c.activityUntil,'lifeNext',meta);return;}
  if(createTrip(c,'work',c.locationId||c.homeId,c.workId,null,null,base+step.deadline,{life:meta}))return;
  lifeRetry(c,step,parkingFree(state.buildings.get(c.workId))<=0?'ที่จอดที่ทำงานเต็ม':'ไม่มีเส้นทางไปทำงาน');return;
 }
 if(step.kind==='home'){
  if(c.locationId===c.homeId){c.state='อยู่บ้าน';if(step.rest){c.activityUntil=state.time+step.rest;schedule(c,c.activityUntil,'lifeNext',meta);}else lifeAdvance(c);return;}
  if(createTrip(c,'home',c.locationId,c.homeId,null,null,state.time+RESIDENT_TRAVEL_MINUTES,{life:meta}))return;
  lifeRetry(c,step,!state.buildings.has(c.homeId)?'ไม่มีบ้านปลายทาง':parkingFree(state.buildings.get(c.homeId))<=0?'ที่จอดบ้านเต็ม':'ไม่มีเส้นทางกลับบ้าน');return;
 }
 // Waiting for the previous activity must not consume this trip's allowance.
 const expires=state.time+RESIDENT_TRAVEL_MINUTES+step.duration;
 const origin=state.buildings.get(c.locationId)||state.buildings.get(c.homeId);
 if(!origin){unstartedResult(c,step,'unavailable','ไม่มีอาคารต้นทาง');lifeAdvance(c);return;}
 if(CATALOG[origin.key].kind===step.kind){c.state='อยู่'+KINDS[step.kind].name;c.activityUntil=state.time+step.duration;schedule(c,c.activityUntil,'lifeNext',meta);return;}
 const available=serviceAvailability(c,step.kind,origin.id);
 if(!available.building){startComplaintTrip(c,step,available.reason,available.detail);return;}
 const b=available.building,kind=step.kind,eta=available.estimate.totalMinutes;
 // An actual reservation must be attempted even when the venue is far away.
 // Late arrival fails normally; it cannot be replaced by a successful report.
 if(state.time+eta+step.duration>Math.min(serviceWindow(kind,state.time).close,expires)){
  const p=ensurePerformance(),note=kind+':'+c.homeId;
  p.distanceNotes??={};if(p.distanceNotes[note]!==performanceDay()){p.distanceNotes[note]=performanceDay();addNews(KINDS[kind].name+' อยู่ไกลหรือเวลาใช้บริการไม่พอ ใกล้บ้าน #'+c.homeId+' · เพิ่มสาขาหรือปรับการเดินทาง');}
 }
 if(createTrip(c,'leisure',origin.id,b.id,null,null,state.time+RESIDENT_TRAVEL_MINUTES,{life:meta,activityEnd:expires,serviceKind:kind,stay:step.duration,closeAt:serviceWindow(kind,state.time).close}))return;
 startComplaintTrip(c,step,'full');
}
function arriveLifestyle(c,v,b){
 const run=c.lifeRun;
 if(!run||v.life.token!==run.token||v.life.day!==run.day||v.life.index!==run.index){journeyResult(c,v,'cancelled','กิจกรรมถูกยกเลิกก่อนเริ่มใช้บริการ');schedule(c,state.time+.5,'home');return;}
 const step=run.plan.steps[run.index],meta={day:run.day,index:run.index,token:run.token};let until=state.time+.5;
 if(v.kind==='work'){
  c.state=v.arrivalResult==='missed'?'ถึงที่ทำงานหลังหมดช่วงงาน':v.late?'อยู่ที่ทำงาน · มาสาย':'อยู่ที่ทำงาน';
  until=Math.max(state.time+.5,run.day*1440+step.until);
 }else if(v.kind==='leisure'&&v.missionRuleVersion===3){
  until=startResidentService(c,v,b);
 }else if(v.kind==='leisure'){
  const at=v.arrivedAt??state.time,window=serviceWindow(v.serviceKind,at),duration=v.stay||step.duration;
  // Late traffic can invalidate a reservation. Do not admit visitors or reward
  // a closed/full venue; continue the itinerary from the actual arrival point.
  if(v.arrivalResult!=='missed'&&window&&at+duration<=Math.min(window.close,v.activityEnd)){
   b.visitors.add(c.id);c.state='อยู่'+KINDS[v.serviceKind].name;until=Math.max(state.time+.5,at+duration);
  }else{c.state='ถึงสถานที่แล้วแต่ใช้บริการไม่ได้';c.problem='ถึงช้ากว่าเวลาที่ใช้บริการได้';}
 }else{
  c.state='อยู่บ้าน';ensureRoutine(c).lastHomeAt=state.time;if(step.sleep){const minute=state.time%1440,nightWorker=c.workId&&workRoutine(c)?.shift===3;c.sleepUntil=minute<600||minute>=1380||(nightWorker&&minute<900)?state.time+360:null;}until=state.time+(step.rest||.5);
 }
 c.activityUntil=until;schedule(c,until,'lifeNext',meta);
}

// Visitors share the citizen/vehicle graph, but never become residents or workers.
const TOURISM={happiness:80,residentHappiness:70,populationRatio:.65,fee:1500,discount:500,minDuration:300,maxDuration:600};
const TOURIST_KINDS=['restaurant','mall','pub','shop','park','casino'];
let touristSearch='',touristPage=0,touristDashboardAt=0,touristFilter='all';
const TOURIST_FILTERS=[['all','ทั้งหมด'],['service','ใช้บริการ'],['hotel','พักโรงแรม'],['travel','เดินทาง'],['waiting','รอเข้าเมือง'],['issues','มีปัญหา']];
function tourismLedger(){
 const day=Math.floor(state.time/1440);
 if(!state.tourism)state.tourism={day,fees:0,refunds:0,arrivals:0,departures:0,totalFees:0,totalRefunds:0};
 if(state.tourism.day!==day){Object.assign(state.tourism,{day,fees:0,refunds:0,arrivals:0,departures:0});}
 return state.tourism;
}
function touristPeople(){return [...state.citizens.values()].filter(c=>c.tourist&&!c.removed);}
function tourismCapacity(){
 const stats=computeStats(),people=touristPeople(),residentDemand=new Set();let capacity=0,beds=0,booked=0;
 for(const b of state.buildings.values()){
  const t=CATALOG[b.key];if(t.beds){beds+=t.beds;booked+=b.guests?.size||0;}
  if(!TOURIST_KINDS.includes(t.kind)||!b.access.length)continue;
  capacity+=t.service;
  for(const cid of b.visitors)if(state.citizens.get(cid)?.resident)residentDemand.add(cid);
 }
 // Reserve capacity for residents whose actual plans overlap a visitor's 5–10 hour stay.
 const until=state.time+TOURISM.maxDuration;
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed)continue;
  if(c.pending?.action==='leisure'||state.vehicles.get(c.vehicleId)?.kind==='leisure'){residentDemand.add(c.id);continue;}
  for(const plan of Object.values(c.lifePlans||{}))if(plan?.steps?.some(s=>TOURIST_KINDS.includes(s.kind)&&plan.day*1440+(s.estimatedAt??s.at)>=state.time&&plan.day*1440+(s.estimatedAt??s.at)<=until)){residentDemand.add(c.id);break;}
 }
 const populationLimit=Math.floor(stats.pop*TOURISM.populationRatio),serviceLimit=Math.max(0,capacity-residentDemand.size),limit=Math.min(populationLimit,serviceLimit);
 return{population:stats.pop,happiness:stats.happy,populationLimit,capacity,residentDemand:residentDemand.size,serviceLimit,limit,total:people.length,
  present:people.filter(c=>c.enteredAt!=null).length,waiting:people.filter(c=>c.enteredAt==null).length,
  available:stats.happy>=TOURISM.happiness?Math.max(0,limit-people.length):0,beds,booked};
}
function touristSchedule(c,at){c.tourToken=(c.tourToken||0)+1;schedule(c,at,'touristStep',{token:c.tourToken});}
function touristCharge(c){
 if(c.enteredAt==null||c.returning)return;
 const last=c.feePeriods.at(-1);if(last&&state.time-last.at<1440)return;
 const ledger=tourismLedger(),factor=incomeFactor(),paid=mayorReward(TOURISM.fee*factor,'tourist',true);c.feePeriods.push({at:state.time,paid,factor:paid/TOURISM.fee,discounted:false});
 state.money+=paid;missionMoney('touristsRevenue',paid);ledger.fees+=paid;ledger.totalFees+=paid;
}
function touristEnter(c,v){
 if(!c?.tourist)return;
 if(c.enteredAt==null){missionCount('touristsIn');c.enteredAt=state.time;c.tourEnd=state.time+c.tourDuration;tourismLedger().arrivals++;}
 touristCharge(c);if(v&&v.tourFeePeriod==null)v.tourFeePeriod=c.feePeriods.length-1;
}
function touristTransitResult(c,v){
 if(v.performanceDone)return;v.performanceDone=true;
 const outcome=Number.isFinite(v.deadline)&&(v.arrivedAt??state.time)>v.deadline?'late':'ontime';
 if(recordPerformance(c,'tour-transit:'+v.id,'tourist',outcome))recordMissionResult('tourist',outcome,v);
}
function touristActivityResult(c,step,outcome){
 if(!c||!step||step.outcomeScored)return;step.outcomeScored=outcome;
 recordPerformance(c,'tour:'+c.id+':'+(c.tourSequence||0)+':'+c.itinerary.indexOf(step),'tourist',outcome);recordMissionResult('tourist',outcome,state.vehicles.get(c.vehicleId),step.kind);
 if(outcome!=='ontime'){const loss=outcome==='missed'?5:outcome==='late'?2:3;pain(c,loss,outcome==='missed'?'ไปไม่ทันใช้บริการ':outcome==='cancelled'?'เที่ยวเดินทางถูกยกเลิก':'ใช้บริการไม่ได้');}
}
function touristTrafficFailure(c,v,step){
 if(!step||step.status==='missed-traffic'||!(v?.congestionMinutes>=60))return false;
 touristActivityResult(c,step,'missed');step.status='missed-traffic';step.reason='รถติดจนใช้บริการไม่ทัน';c.trafficFailures=(c.trafficFailures||0)+1;c.problem=step.reason;
 const period=c.feePeriods[v.tourFeePeriod??c.feePeriods.length-1];
 if(period&&!period.discounted){period.discounted=true;const discount=TOURISM.discount*(period.factor??1);period.paid-=discount;state.money-=discount;missionMoney('touristsDiscount',discount);const ledger=tourismLedger();ledger.refunds+=discount;ledger.totalRefunds+=discount;}
 return true;
}
function touristPlan(c,at=state.time){c.tourSequence=(c.tourSequence||0)+1;
 const choices=[...state.buildings.values()].filter(b=>TOURIST_KINDS.includes(CATALOG[b.key].kind)&&b.access.length);
 const seed=c.id+(c.nights||0)*137;choices.sort((a,b)=>habitRandom(seed,a.id,6)-habitRandom(seed,b.id,6));
 const selected=[],used=new Set();let cursor=at;
 for(let pass=0;pass<2&&selected.length<4;pass++)for(const b of choices){
  const kind=CATALOG[b.key].kind;if(selected.some(s=>s.buildingId===b.id)||pass===0&&used.has(kind))continue;
  let win=serviceWindow(kind,cursor);let visitAt=cursor;
  if(!win){for(let delta=30;delta<=180;delta+=30){win=serviceWindow(kind,cursor+delta);if(win){visitAt=cursor+delta;break;}}}
  if(!win||visitAt>at+c.tourDuration-30||win.close-visitAt<20)continue;
  const range=SERVICE_STAY[kind],stay=Math.round(range[0]+habitRandom(seed,b.id,7)*(range[1]-range[0]));
  selected.push({buildingId:b.id,kind,stay,at:visitAt,status:'planned'});used.add(kind);cursor=visitAt+stay+30;
  if(selected.length>=4)break;
 }
 return selected;
}
function admitTourist(){
 if(mayorEffect('touristBlock'))return null;
 const cap=tourismCapacity();if(!cap.available)return null;
 const cid=state.nextId++,duration=Math.round(TOURISM.minDuration+habitRandom(cid,Math.floor(state.time),3)*(TOURISM.maxDuration-TOURISM.minDuration));
 const c={id:cid,tourist:true,profile:profile(cid),homeId:null,workId:null,resident:false,removed:false,movingOut:false,happy:85,
  state:'รอเข้าเมือง',location:'gate',locationId:null,vehicleId:null,queued:null,pending:null,late:false,unemployed:0,problem:'',history:[],scheduled:new Set(),pain:0,failKinds:new Set(),
  enteredAt:null,tourDuration:duration,tourEnd:state.time+duration,itinerary:[],tourIndex:0,feePeriods:[],nights:0,maxNights:habitRandom(cid,0,10)<.18?2:1,
  wantsHotel:habitRandom(cid,0,11)<.35,hotelId:null,returning:false,tourToken:0};
 c.itinerary=touristPlan(c);if(!c.itinerary.length)return null;
 state.citizens.set(cid,c);
 const first=c.itinerary[0],b=state.buildings.get(first.buildingId),win=serviceWindow(first.kind,state.time);
 if(!win||parkingFree(b)<=0||b.visitors.size+b.reservedService>=CATALOG[b.key].service){state.citizens.delete(cid);return null;}
 const gates=[...state.gates].sort((a,z)=>distance(a,id(b.x,b.y))-distance(z,id(b.x,b.y)));
 for(const gate of gates)if(createTrip(c,'leisure',null,b.id,gate,null,Math.min(c.tourEnd,win.close-10),{serviceKind:first.kind,stay:first.stay,closeAt:win.close})){
  const v=state.vehicles.get(c.vehicleId);v.tourIndex=0;first.status='travel';touristSchedule(c,state.time+15);return c;
 }
 state.citizens.delete(cid);return null;
}
function releaseHotel(c){const hotel=state.buildings.get(c.hotelId);hotel?.guests?.delete(c.id);c.hotelId=null;}
function prepareTouristDemolition(b){
 for(const c of state.citizens.values())if(c.serviceMission?.toId===b.id)finishResidentService(c,'อาคารถูกรื้อก่อนใช้บริการครบ');
 for(const c of touristPeople()){
  if(c.hotelId===b.id){releaseHotel(c);c.sleepUntil=null;}
  const v=state.vehicles.get(c.vehicleId);
  if(c.locationId===b.id&&(!v||['departing','parking_out','parking_in'].includes(v.phase))||v?.toId===b.id&&['gate_waiting','parking_in'].includes(v.phase)){
   if(c.enteredAt!=null)tourismLedger().departures++;removeCitizen(c);continue;
  }
  if(v?.toId===b.id){
   const step=c.itinerary[v.tourIndex];if(step){step.status='skipped';step.reason='จุดหมายถูกรื้อ';}
   if(v.phase==='departing'){
    const origin=state.buildings.get(v.fromId);cancelVehicle(v);c.locationId=origin?.id||null;
    c.tourIndex=Math.max(c.tourIndex,(v.tourIndex??c.tourIndex)+1);touristSchedule(c,state.time+1);
   }else{
    if(v.serviceReservation)b.reservedService=Math.max(0,b.reservedService-1);
    v.serviceReservation=false;freeParkingSpace(b,c.id);v.toId=null;syncIncomingParkingVehicle(v);v.toGate=state.gates.slice().sort((a,z)=>distance(a,v.path[v.pos])-distance(z,v.path[v.pos]))[0];
    v.kind='touristOut';v.deadline=null;c.returning=true;releaseHotel(c);strandVehicle(v,'จุดหมายถูกรื้อ · หาเส้นทางกลับนอกเมือง');recoverVehicle(v,true);
   }
  }
 }
}
function touristHotel(c){
 if(c.nights>=c.maxNights||!c.wantsHotel)return false;
 const origin=state.buildings.get(c.locationId);
 const hotels=[...state.buildings.values()].filter(b=>CATALOG[b.key].beds>(b.guests?.size||0)&&b.access.length&&parkingFree(b)>0);
 hotels.sort((a,b)=>origin?distance(id(a.x,a.y),id(origin.x,origin.y))-distance(id(b.x,b.y),id(origin.x,origin.y)):a.id-b.id);
 for(const hotel of hotels){
  if(createTrip(c,'hotel',c.locationId,hotel.id,null,null,null)){
   releaseHotel(c);c.hotelId=hotel.id;if(!hotel.guests)hotel.guests=new Set();hotel.guests.add(c.id);c.state='เดินทางไปโรงแรม';touristSchedule(c,state.time+15);return true;
  }
 }
 return false;
}
function touristLeave(c){
 c.returning=true;releaseHotel(c);
 if(c.vehicleId)return;
 if(!c.locationId){if(c.enteredAt!=null)tourismLedger().departures++;removeCitizen(c);return;}
 const b=state.buildings.get(c.locationId),gates=[...state.gates].sort((a,z)=>b?distance(a,id(b.x,b.y))-distance(z,id(b.x,b.y)):0);
 for(const gate of gates)if(createTrip(c,'touristOut',c.locationId,null,null,gate,null)){c.state='เดินทางกลับนอกเมือง';touristSchedule(c,state.time+15);return;}
 c.state='รอเส้นทางกลับนอกเมือง';c.problem='ยังไม่มีเส้นทางออกจากอาคาร';touristSchedule(c,state.time+15);
}
function touristStep(c,e={}){
 if(!c||c.removed||!c.tourist||e.token!=null&&e.token!==c.tourToken)return;
 const v=state.vehicles.get(c.vehicleId);touristCharge(c);
 if(v){
  const step=c.itinerary[v.tourIndex];
  if(v.arrivedAt==null&&v.kind==='leisure'&&v.deadline&&state.time>v.deadline)touristTrafficFailure(c,v,step);
  touristSchedule(c,state.time+15);return;
 }
 if(c.enteredAt==null){removeCitizen(c);return;}
 if(c.returning){touristLeave(c);return;}
 if(c.sleepUntil){
  if(state.time<c.sleepUntil){touristSchedule(c,Math.min(c.sleepUntil,state.time+60));return;}
  c.sleepUntil=null;releaseHotel(c);c.tourDuration=Math.round(300+habitRandom(c.id,c.nights,14)*300);c.tourEnd=state.time+c.tourDuration;
  c.wantsHotel=c.nights<c.maxNights&&habitRandom(c.id,c.nights,15)<.3;
  c.tourIndex=c.itinerary.length;c.itinerary.push(...touristPlan(c));c.activityUntil=null;
 }
 if(c.activityUntil>state.time){touristSchedule(c,Math.min(c.activityUntil,state.time+60));return;}
 c.activityUntil=null;
 if(state.time>=c.tourEnd){
  if(touristHotel(c))return;
  touristLeave(c);return;
 }
 let step=c.itinerary[c.tourIndex];
 if(!step){c.state='พักผ่อนระหว่างทริป';touristSchedule(c,c.tourEnd);return;}
 if(step.status==='visiting'||step.status==='done'){step.status='done';c.tourIndex++;touristSchedule(c,state.time+.5);return;}
 if(step.at>state.time){c.state='พักรอกิจกรรมถัดไป';touristSchedule(c,Math.min(step.at,c.tourEnd));return;}
 const b=state.buildings.get(step.buildingId),win=serviceWindow(step.kind,state.time);
 if(!b||!win){touristActivityResult(c,step,'unavailable');step.status='skipped';step.reason=b?'สถานที่ปิดบริการ':'สถานที่ถูกรื้อ';c.tourIndex++;touristSchedule(c,state.time+5);return;}
 if(step.at>state.time){c.state='พักรอกิจกรรมถัดไป';touristSchedule(c,Math.min(step.at,c.tourEnd));return;}
 if(c.locationId===b.id){b.visitors.add(c.id);step.status='visiting';c.state='เที่ยว'+KINDS[step.kind].name;c.activityUntil=Math.max(state.time+.5,Math.min(c.tourEnd,win.close,(v?.arrivedAt??state.time)+step.stay));touristSchedule(c,c.activityUntil);return;}
 if(createTrip(c,'leisure',c.locationId,b.id,null,null,Math.min(c.tourEnd,win.close-10),{serviceKind:step.kind,stay:step.stay,closeAt:win.close})){
  const trip=state.vehicles.get(c.vehicleId);trip.tourIndex=c.tourIndex;trip.tourFeePeriod=c.feePeriods.length-1;step.status='travel';c.tourRetries=0;touristSchedule(c,state.time+15);return;
 }
 c.tourRetries=(c.tourRetries||0)+1;c.state='รอไป'+KINDS[step.kind].name;c.problem=parkingFree(b)<=0||b.visitors.size+b.reservedService>=CATALOG[b.key].service?'บริการหรือลานจอดเต็ม':'ไม่มีเส้นทางไปจุดหมาย';
 if(c.tourRetries>=4){touristActivityResult(c,step,'unavailable');step.status='skipped';step.reason=c.problem;c.tourIndex++;c.tourRetries=0;}
 touristSchedule(c,state.time+15);
}
function arriveTourist(c,v,b){
 touristEnter(c,v);
 if(v.kind==='touristOut'||!b){touristTransitResult(c,v);tourismLedger().departures++;removeCitizen(c);return;}
 if(v.kind==='hotel'){
  touristTransitResult(c,v);c.nights++;c.state='พักโรงแรม';c.sleepUntil=state.time+360+Math.round(habitRandom(c.id,c.nights,21)*240);
  c.activityUntil=null;touristSchedule(c,state.time+60);return;
 }
 const step=c.itinerary[v.tourIndex];
 if(v.kind==='leisure'&&step){
  const at=v.arrivedAt??state.time,win=serviceWindow(step.kind,at),missed=at>=Math.min(c.tourEnd,v.closeAt||Infinity)-10;
  if(missed){touristActivityResult(c,step,'missed');touristTrafficFailure(c,v,step);if(step.status!=='missed-traffic'){step.status='skipped';step.reason='มาถึงหลังหมดเวลาเที่ยว';}c.tourIndex=Math.max(c.tourIndex,v.tourIndex+1);c.state='หมดเวลาใช้บริการ';touristSchedule(c,state.time+1);return;}
  if(!win){touristActivityResult(c,step,'missed');step.status='skipped';step.reason='สถานที่ปิดบริการ';c.tourIndex=v.tourIndex+1;touristSchedule(c,state.time+1);return;}
  touristActivityResult(c,step,Number.isFinite(v.deadline)&&(v.arrivedAt??state.time)>v.deadline?'late':'ontime');b.visitors.add(c.id);step.status='visiting';c.state='เที่ยว'+KINDS[step.kind].name;c.problem='';c.activityUntil=Math.max(state.time+.5,Math.min(c.tourEnd,win.close,(v?.arrivedAt??state.time)+step.stay));touristSchedule(c,c.activityUntil);return;
 }
 touristSchedule(c,state.time+1);
}
function updateTourism(gameDt){
 // Track queue time independently of native recovery, which may reset v.wait.
 // A tourist without an active trip cannot accumulate congestion.
 for(const v of state.vehicles.values()){
  if(v.kind!=='leisure'||v.arrivedAt!=null||v.phase==='gate_waiting')continue;
  const c=state.citizens.get(v.citizenId);
  if(c?.tourist&&!c.removed&&c.vehicleId===v.id&&c.enteredAt!=null&&!missingRoute(v)&&(v.wait>1||v.stopReason&&v.speed<.1))v.congestionMinutes=(v.congestionMinutes||0)+gameDt;
 }
 if(state.time<(state.nextTouristAt||0))return;
 state.nextTouristAt=state.time+2+habitRandom(state.nextId,Math.floor(state.time),24)*3;
 admitTourist();
}
function touristDashboardData(){
 const people=touristPeople(),capacity=tourismCapacity(),baseLedger=tourismLedger(),round=missionDay();
 // This screen shares the city-day boundary; the legacy ledger remains intact.
 const ledger={...baseLedger,fees:round?.touristsRevenue??baseLedger.fees,refunds:round?.touristsDiscount??baseLedger.refunds};
 const kinds=TOURIST_KINDS.map(kind=>({kind,name:KINDS[kind].name,count:0}));
 const hotels=new Map(),records=[];
 const stats={total:people.length,present:0,waiting:0,travel:0,service:0,hotel:0,idle:0,problems:0,reservedHotel:0,missed:0};
 for(const c of people){
  const vehicle=state.vehicles.get(c.vehicleId),step=c.itinerary?.[c.tourIndex];
  const waiting=c.enteredAt==null;
  const hotel=!!(!vehicle&&c.hotelId&&c.locationId===c.hotelId&&c.sleepUntil>state.time);
  const service=!!(!vehicle&&!hotel&&step?.status==='visiting'&&step.buildingId===c.locationId&&c.activityUntil>state.time);
  const traveling=!!vehicle&&!waiting;
  const issue=!!c.problem||!!vehicle&&(vehicle.phase==='stuck'||vehicle.departureNoRoute||(vehicle.wait||0)>=8);
  const kind=service?step.kind:null;
  if(waiting)stats.waiting++;else stats.present++;
  if(hotel){stats.hotel++;hotels.set(c.hotelId,(hotels.get(c.hotelId)||0)+1);}
  else if(service){stats.service++;const group=kinds.find(k=>k.kind===kind);if(group)group.count++;}
  else if(traveling)stats.travel++;
  else if(!waiting)stats.idle++;
  if(c.hotelId&&!hotel)stats.reservedHotel++;
  if(issue)stats.problems++;
  stats.missed+=c.trafficFailures||0;
  records.push({c,vehicle,step,waiting,hotel,service,traveling,issue,kind});
 }
 return{stats,records,kinds,hotels:[...hotels].map(([id,count])=>({id,name:buildingName(id),count})).sort((a,b)=>b.count-a.count),
  capacity,ledger};
}
function touristCurrentActivity(record){
 const {c,vehicle,step,waiting,hotel,service}=record;
 if(waiting)return'รอเข้าเมือง';
 if(hotel)return'พักโรงแรม '+buildingName(c.hotelId);
 if(service)return'ใช้บริการ'+KINDS[step.kind].name+' · '+buildingName(step.buildingId);
 if(vehicle)return'เดินทางไป'+(vehicle.toId?buildingName(vehicle.toId):'ประตูเมือง');
 return c.state||'รอกิจกรรมถัดไป';
}
function touristSummaryMarkup(){
 const c=tourismCapacity(),l=tourismLedger();return row('นักท่องเที่ยวในเมือง',c.present+' คน')+row('รอเข้าเมือง',c.waiting+' คน')+row('เพดาน 65% ของประชากร',c.populationLimit+' คน')+row('โควตาตามบริการ',c.serviceLimit+' คน')+row('ห้องพักที่จอง / เตียงทั้งหมด',c.booked+' / '+c.beds)+row('รายได้ท่องเที่ยววันนี้',money(l.fees-l.refunds))+row('คืนส่วนลดรถติดวันนี้',money(l.refunds));
}
function touristInspector(c){
 const v=state.vehicles.get(c.vehicleId),period=c.feePeriods.at(-1);
 let html='<span class="tag">นักท่องเที่ยว #'+c.id+'</span><h2>'+citizenName(c)+'</h2>'+row('สถานะ',escapeSaveText(c.state))+row('กำลังทำอะไร',escapeSaveText(touristCurrentActivity({c,vehicle:v,step:c.itinerary[c.tourIndex],waiting:c.enteredAt==null,hotel:!v&&c.hotelId&&c.locationId===c.hotelId&&c.sleepUntil>state.time,service:!v&&c.itinerary[c.tourIndex]?.status==='visiting'&&c.itinerary[c.tourIndex]?.buildingId===c.locationId&&c.activityUntil>state.time})))+row('ตำแหน่ง',c.locationId?buildingName(c.locationId):c.enteredAt==null?'รอประตูเมือง':'กำลังเดินทาง')+row('เข้าเมือง',c.enteredAt==null?'ยังไม่เข้า':timeText(c.enteredAt))+row('เวลาเที่ยวรอบนี้',Math.round(c.tourDuration/60*10)/10+' ชั่วโมง')+row('สิ้นสุดเวลาเที่ยว',timeText(c.tourEnd))+row('ที่พัก',c.hotelId?buildingName(c.hotelId):c.wantsHotel?'ต้องการค้างถ้ามีห้องว่าง':'ไปกลับ')+row('ค้างแล้ว',c.nights+' คืน')+row('ค่าเข้ารอบล่าสุด',money(period?.paid||0))+row('พลาดบริการเพราะรถติด',c.trafficFailures||0)+row('ปัญหาล่าสุด',escapeSaveText(c.problem||'ยังไม่มีปัญหา'));
 if(v)html+=row('จุดหมาย',v.toId?buildingName(v.toId):'กลับนอกเมือง')+row('เวลารอ',Math.floor(v.wait)+' นาที')+action(follow===v.id?'หยุดติดตามรถ':'ติดตามรถตู้สีฟ้า','follow',v.id)+vehicleRecoveryActions(v);
 const labels={planned:'วางแผน',travel:'กำลังไป',visiting:'ใช้บริการ',done:'เที่ยวแล้ว',skipped:'ข้าม', 'missed-traffic':'พลาดเพราะรถติด'};
 html+='<h3>แผนเที่ยว</h3><div class="tourist-itinerary">'+c.itinerary.map(s=>'<p>'+escapeSaveText(buildingName(s.buildingId))+' · '+labels[s.status]+(s.reason?' · '+escapeSaveText(s.reason):'')+'</p>').join('')+'</div>';
 if(c.history.length)html+='<h3>การเดินทางล่าสุด</h3><p>'+c.history.slice(-5).reverse().map(escapeSaveText).join('<br>')+'</p>';
 return html;
}
function hideTouristDashboard(){$('touristsDashboard')?.classList.add('hidden');}
function showTouristDashboard(){hideCitizenDashboard();selected=null;$('inspector').classList.add('hidden');$('touristsDashboard')?.classList.remove('hidden');renderTouristDashboard(true);}
function renderTouristDashboard(force=false){
 const panel=$('touristsDashboard');if(!panel||tool!=='touristDashboard'||panel.classList.contains('hidden'))return;
 if(lifePanelBusy($('touristsDashboardBody')))return;
 if(!force&&Date.now()-touristDashboardAt<1500)return;touristDashboardAt=Date.now();
 const data=touristDashboardData(),m=data.stats;
 const filters=$('touristFilters');
 if(filters&&!filters.children.length)filters.innerHTML=TOURIST_FILTERS.map(([key,label])=>'<button data-tourist-filter="'+key+'">'+label+'</button>').join('');
 for(const button of filters?.querySelectorAll('[data-tourist-filter]')||[])button.classList.toggle('active',button.dataset.touristFilter===touristFilter);
 const query=touristSearch.trim().toLocaleLowerCase('th-TH');
 const matches=data.records.filter(p=>{
  const passes=touristFilter==='service'?p.service:touristFilter==='hotel'?p.hotel:touristFilter==='travel'?p.traveling:touristFilter==='waiting'?p.waiting:touristFilter==='issues'?p.issue:true;
  return passes&&(!query||citizenName(p.c).toLocaleLowerCase('th-TH').includes(query)||String(p.c.id).includes(query));
 });
 const tile=(value,label,urgent=false)=>'<div class="citizen-kpi'+(urgent?' urgent':'')+'"><b>'+value+'</b><span>'+label+'</span></div>';
 const section=(title,content)=>'<section class="citizen-section"><div class="citizen-section-head"><h3>'+title+'</h3></div>'+content+'</section>';
 const bar=(name,count,total)=>'<div class="citizen-bar-row"><span>'+name+'</span><span class="citizen-bar-track"><i class="citizen-bar-fill" style="width:'+Math.min(100,100*count/Math.max(1,total))+'%"></i></span><strong>'+fmt(count)+'</strong></div>';
 const signals='<div class="citizen-signal-grid">'+[['ใช้บริการอยู่',m.service],['พักโรงแรมอยู่',m.hotel],['กำลังเดินทาง',m.travel],['รอเข้าเมือง',m.waiting],['รอกิจกรรม/กลับ',m.idle],['จองห้องแต่ยังไม่พัก',m.reservedHotel]].map(([label,count])=>'<div><b>'+fmt(count)+'</b><small>'+label+'</small></div>').join('')+'</div>';
 const hotels=data.hotels.length?data.hotels.map(h=>bar(escapeSaveText(h.name),h.count,m.hotel)).join(''):'<div class="citizen-empty">ยังไม่มีนักท่องเที่ยวที่กำลังพักโรงแรม</div>';
 const services=data.kinds.map(k=>bar(escapeSaveText(k.name),k.count,m.service)).join('');
 const cards=matches.slice(0,(touristPage+1)*40).map(p=>{
  const c=p.c;
  return '<button class="citizen-person" data-tourist-id="'+c.id+'"><span class="citizen-person-main"><b>'+escapeSaveText(citizenName(c))+'</b><small>'+escapeSaveText(touristCurrentActivity(p))+(p.issue?' · '+escapeSaveText(c.problem||'การเดินทางมีปัญหา'):'')+'</small></span><span class="citizen-person-score"><strong>'+Math.round(personalPerformance(c))+'%</strong><em>Performance</em></span></button>';
 }).join('');
 const html=lifePlannerMarkup(true)+'<div class="citizen-kpis">'+tile(fmt(m.present),'อยู่ในเมือง')+tile(fmt(m.service),'ใช้บริการอยู่')+
  tile(fmt(m.hotel),'พักโรงแรมอยู่')+tile(fmt(m.travel),'กำลังเดินทาง')+
  tile(fmt(m.waiting),'รอเข้าเมือง')+tile(fmt(m.problems),'มีปัญหา',m.problems>0)+
  tile(money(data.ledger.fees-data.ledger.refunds),'รายได้ท่องเที่ยววันนี้')+tile(fmt(m.missed),'พลาดบริการเพราะรถติด')+'</div>'+
  section('ตอนนี้นักท่องเที่ยวทำอะไร',signals)+
  '<div class="citizen-pair">'+section('ใช้บริการอะไรอยู่',services)+section('พักโรงแรมไหนอยู่',hotels)+'</div>'+
  section('ห้องพักและโควตา','<div class="citizen-signal-grid">'+
   [['เตียงโรงแรมทั้งหมด',data.capacity.beds],['จองห้องทั้งหมด',data.capacity.booked],['รับนักท่องเที่ยวได้สูงสุด',data.capacity.limit]].map(([label,count])=>'<div><b>'+fmt(count)+'</b><small>'+label+'</small></div>').join('')+'</div>')+
  section('รายชื่อนักท่องเที่ยว · '+fmt(matches.length)+' คน','<div class="citizen-results">'+(cards||'<div class="citizen-empty">ไม่มีนักท่องเที่ยวตามตัวกรอง</div>')+'</div>'+
   (matches.length>(touristPage+1)*40?'<button class="citizen-more" data-tourist-more>ดูเพิ่มอีก 40 คน</button>':''));
 refreshLifePanel($('touristsDashboardBody'),html);
}

function newCitizen(home){
 const cid=state.nextId++;
 const c={id:cid,profile:profile(state.profileSeq++),homeId:home.id,
  workId:null,location:'gate',locationId:null,resident:false,removed:false,
  movingOut:false,journeyRuleVersion:25,activityVersion:251,happy:82,state:'กำลังย้ายเข้า',vehicleId:null,queued:null,
  pending:null,late:false,unemployed:0,problem:'',history:[],scheduled:new Set(),
  pain:0,failKinds:new Set()};
 if(guide?.city===state&&guide.home===home.id&&guide.gifts!==6){
  const i=guide.gifts||0;guide.gifts=i+1;c.profile=profile(i%3);
  c.vehicleTech=['speed','smart','fly','warp','speed','smart'][i];
  state.vehicleTechLevels[c.profile.trait][c.vehicleTech]=(state.vehicleTechLevels[c.profile.trait][c.vehicleTech]||0)+1;
  c.lessonFirstWork=true;
 }
 ensureRoutine(c);state.citizens.set(c.id,c);return c;
}
// Priority heap avoids resorting thousands of events for every citizen.
function eventLess(a,b){return a.at<b.at||(a.at===b.at&&a.citizenId<b.citizenId);}
function eventPush(e){
 const q=state.events;let i=q.length;q.push(e);
 while(i>0){const p=(i-1)>>1;if(!eventLess(q[i],q[p]))break;[q[i],q[p]]=[q[p],q[i]];i=p;}
}
function eventPop(){
 const q=state.events;if(!q.length)return null;const first=q[0],end=q.pop();
 if(q.length){q[0]=end;let i=0;for(;;){let k=i,left=i*2+1,right=left+1;
  if(left<q.length&&eventLess(q[left],q[k]))k=left;
  if(right<q.length&&eventLess(q[right],q[k]))k=right;
  if(k===i)break;[q[k],q[i]]=[q[i],q[k]];i=k;}}
 return first;
}
function eventHeapify(){
 const events=state.events||[];state.events=[];for(const e of events)eventPush(e);
}
function schedule(c,at,action,extra={}){
 if(!c||c.removed||!Number.isFinite(at))return;
 // Retrying an event must use its new time, never extra.at from the old event.
 eventPush({...extra,citizenId:c.id,at,action});
}
function assignJob(c){if(c.tourist)return;if(c.profile.trait===3||c.movingOut||c.removed)return;const old=state.buildings.get(c.workId);if(old&&old.workers.has(c.id))return;const home=state.buildings.get(c.homeId);if(!home)return;let best=null,score=Infinity;for(const b of state.buildings.values()){const t=CATALOG[b.key];if(t.jobs<=b.workers.size)continue;const sc=Math.abs(b.x-home.x)+Math.abs(b.y-home.y)+destinationRoadPenalty(b)+b.workers.size/t.jobs*12;if(sc<score){score=sc;best=b;}}if(best){c.workId=best.id;best.workers.add(c.id);c.unemployed=0;}else c.workId=null;}
// v2.5: settle one outcome per activity; congestion has one capped surcharge.
const JOURNEY_RULES={version:500,stressAfter:0,stressStep:1,stressCap:0,
 work:{ontime:1,late:0,missed:0,unavailable:0,cancelled:0},
 leisure:{ontime:1,late:0,missed:0,unavailable:0,cancelled:0},
 home:{ontime:1,late:0,missed:0,unavailable:0,cancelled:0}};
const OUTCOME_NAMES={ontime:'สำเร็จตรงเวลา',late:'ไม่สำเร็จ · ถึงสาย',missed:'ทำกิจกรรมไม่สำเร็จ',unavailable:'ออกเดินทางไม่ได้',cancelled:'ยกเลิกเที่ยว'};
// Daily counters only: current game day and the most recently completed day.
const MISSION_KINDS=['work','leisure','home','tourist'];
const MISSION_OUTCOMES=['ontime','late','missed','unavailable','cancelled'];
const MISSION_TRIP_NAMES={moveIn:'ย้ายเข้า',moveOut:'ย้ายออก',work:'ไปทำงาน',leisure:'ใช้บริการ / เที่ยว',home:'กลับบ้าน',touristOut:'นักท่องเที่ยวออก',hotel:'โรงแรม',pass:'รถผ่านเมือง'};
function newMissionCounters(){return{total:0,ontime:0,late:0,missed:0,unavailable:0,cancelled:0,durationSum:0,durationCount:0,congestionSum:0,congestionCount:0,roadBlocks:0,blockDurationSum:0};}
function newMissionDay(day=performanceDay(),since=state.time){
 return{day,since,residentOnlyTotals:true,...newMissionCounters(),byKind:Object.fromEntries(MISSION_KINDS.map(k=>[k,newMissionCounters()])),
 tripsStarted:0,tripsArrived:0,tripsByKind:{},arrivalsByKind:{},serviceResults:{},peakCars:0,peakWaiting:0,peakPopulation:0,happyMin:100,happyMax:0,populationIn:0,populationOut:0,touristsIn:0,touristsOut:0,
 touristsRevenue:0,touristsDiscount:0,incidentReward:0,missionBonus:0,skipDayFee:0,skippedDay:0,roadCost:0,buildingCost:0,buildingsBuilt:0,buildingsRemoved:0,roadsBuilt:0,
 taxRevenue:0,businessRevenue:0,maintenanceCost:0,dailySettlement:0,taxAdjustments:0,hudOpeningMoney:state.money,openingMoney:state.money,endingMoney:state.money};
}
function newMissionStats(){return{version:2,current:newMissionDay(),previous:null,dismissedDay:-1};}
function restoreMissionStats(saved){
 const restored=newMissionStats();if(!saved||saved.version!==2)return restored;
 const now=performanceDay(),safe=n=>Number.isFinite(n)&&n>=0&&n<1e12?n:0;
 const readDay=(value,day)=>{
  if(!value||typeof value!=='object'||value.day!==day)return null;
  const result=newMissionDay(day,Number.isFinite(value.since)?Math.max(0,Math.min(value.since,state.time)):state.time);
  for(const key of Object.keys(result)){
   if(key==='byKind'||key==='tripsByKind'||key==='arrivalsByKind'||key==='serviceResults'||key==='day'||key==='since'||key==='cityEnd')continue;
   if(typeof result[key]==='number')result[key]=key==='hudOpeningMoney'||key==='openingMoney'||key==='endingMoney'||key==='dailySettlement'||key==='taxAdjustments'?Number.isFinite(value[key])?Math.max(-1e12,Math.min(1e12,value[key])):result[key]:safe(value[key]);
  }
  // Older saves already contain the opening balance; preserve their daily delta.
  if(!Number.isFinite(value.hudOpeningMoney))result.hudOpeningMoney=result.openingMoney;
  const readCounter=(dst,src)=>{if(!src||typeof src!=='object')return;for(const key of ['total',...MISSION_OUTCOMES,'durationSum','durationCount','congestionSum','congestionCount','roadBlocks','blockDurationSum'])dst[key]=safe(src[key]);};
  readCounter(result,value);
  for(const kind of MISSION_KINDS)readCounter(result.byKind[kind],value.byKind?.[kind]);
  for(const name of ['tripsByKind','arrivalsByKind'])if(value[name]&&typeof value[name]==='object'){
   for(const [kind,count] of Object.entries(value[name]))if(Object.hasOwn(MISSION_TRIP_NAMES,kind))result[name][kind]=safe(count);
  }
  if(value.serviceResults&&typeof value.serviceResults==='object')for(const [kind,row] of Object.entries(value.serviceResults))if(Object.hasOwn(KINDS,kind)&&row&&typeof row==='object'){
   const entry=result.serviceResults[kind]=newMissionCounters();readCounter(entry,row);
  }
  if(value.cityEnd&&typeof value.cityEnd==='object'){
   result.cityEnd={};for(const k of ['population','tourists','happy','unemployed','jobs','homes','serviceNeed','vehicles','waiting','flow','roads','buildings','hotels','trees','money','stranded','incidents'])result.cityEnd[k]=safe(value.cityEnd[k]);
  }
  if(value.residentOnlyTotals!==true){
   // Previous reports mixed tourist and resident outcomes; keep tourist detail
   // but subtract it from the visible aggregate citizen performance.
   const tourist=result.byKind.tourist;
   for(const key of ['total',...MISSION_OUTCOMES,'durationSum','durationCount','congestionSum','congestionCount','roadBlocks','blockDurationSum'])
    result[key]=Math.max(0,result[key]-(tourist[key]||0));
  }
  result.residentOnlyTotals=true;
  return result;
 };
 restored.current=readDay(saved.current,now)||newMissionDay(now);
 restored.previous=readDay(saved.previous,now-1);
 restored.dismissedDay=Number.isSafeInteger(saved.dismissedDay)?saved.dismissedDay:-1;
 return restored;
}
function missionDay(){return state.missionStats.current;}
function missionCount(key,value=1){const d=missionDay();if(d&&Number.isFinite(value))d[key]=(d[key]||0)+value;}
function missionMoney(key,value){if(Number.isFinite(value))missionCount(key,value);}
function missionPeakSample(s){const d=missionDay();if(!d)return;d.peakCars=Math.max(d.peakCars,state.vehicles.size);d.peakWaiting=Math.max(d.peakWaiting,s.waiting);d.peakPopulation=Math.max(d.peakPopulation,s.pop);d.happyMin=Math.min(d.happyMin,s.happy);d.happyMax=Math.max(d.happyMax,s.happy);}
function missionTripStart(kind){const d=missionDay();if(!d)return;d.tripsStarted++;d.tripsByKind[kind]=(d.tripsByKind[kind]||0)+1;}
function missionTripEnd(kind){const d=missionDay();if(!d)return;d.tripsArrived++;d.arrivalsByKind[kind]=(d.arrivalsByKind[kind]||0)+1;}
function recordMissionResult(kind,outcome,trip,serviceKind=null){
 if(!MISSION_KINDS.includes(kind)||!MISSION_OUTCOMES.includes(outcome))return;
 const stats=missionDay(),group=stats.byKind[kind];
 // Include tourists in their own report section, not the citizen mission total.
 const targets=kind==='tourist'?[group]:[stats,group];
 for(const target of targets){target.total++;target[outcome]++;}
 if(kind==='tourist'||kind==='leisure'){
  const target=state.buildings.get(trip?.toId),key=serviceKind||trip?.serviceKind||(target?CATALOG[target.key]?.kind:null);
  if(key&&Object.hasOwn(KINDS,key)){const item=stats.serviceResults[key]||(stats.serviceResults[key]=newMissionCounters());item.total++;item[outcome]++;}
 }
 if(trip&&Number.isFinite(trip.startedAt)&&Number.isFinite(trip.arrivedAt)&&trip.arrivedAt>=trip.startedAt){
  const duration=Math.min(1e6,trip.arrivedAt-trip.startedAt);
  for(const target of targets){target.durationSum+=duration;target.durationCount++;}
  const blocks=Array.isArray(trip.path)?Math.max(0,trip.path.length-1):0;
  if(blocks>0)for(const target of targets){target.roadBlocks+=Math.min(100000,blocks);target.blockDurationSum+=duration;}
 }
 if(trip&&Number.isFinite(trip.congestionMinutes)&&trip.congestionMinutes>=0){
  for(const target of targets){target.congestionSum+=Math.min(1e6,trip.congestionMinutes);target.congestionCount++;}
 }
}
function missionCitySnapshot(){
 const s=computeStats();let stranded=0;for(const v of state.vehicles.values())if(v.phase==='stuck'||v.departureNoRoute)stranded++;
 const touristCount=[...state.citizens.values()].filter(c=>c.tourist&&c.enteredAt!=null&&!c.removed).length;
 return{population:s.pop,tourists:touristCount,happy:s.happy,unemployed:s.unemployed,jobs:s.jobs,homes:s.homes,serviceNeed:s.serviceNeed,vehicles:state.vehicles.size,waiting:s.waiting,flow:s.flow,roads:state.roads.size,buildings:state.buildings.size,hotels:[...state.buildings.values()].filter(b=>CATALOG[b.key]?.beds>0).length,trees:state.plantedTrees.length,money:state.money,stranded,incidents:incidentCases.size};
}
function missionFinishDay(nextDay,settlement,paid){
 const stats=state.missionStats,done=stats.current;
 if(!stats||nextDay<=done.day)return;
 if(done.day===nextDay-1){
  done.taxRevenue=Math.max(0,settlement.tax);
  done.businessRevenue=Math.max(0,settlement.business);
  done.maintenanceCost=Math.max(0,settlement.maint);
  done.dailySettlement=paid;
  done.endingMoney=state.money;
  done.cityEnd=missionCitySnapshot();
  stats.previous=done;
 }else stats.previous=null;
 stats.current=newMissionDay(nextDay,nextDay*1440+360);
}
function missionStatsSummary(which='current'){
 const report=which==='previous'?state.missionStats.previous:missionDay();
 if(!report)return null;
 const success=report.ontime,failed=report.late+report.missed+report.unavailable+report.cancelled;
 let active=0;if(which!=='previous')for(const v of state.vehicles.values())if(['work','leisure','home'].includes(v.kind)&&v.citizenId!=null)active++;
 return{...report,success,failed,rate:report.total?success/report.total*100:null,average:report.durationCount?report.durationSum/report.durationCount:null,
  secondsPerBlock:report.roadBlocks?report.blockDurationSum*60/report.roadBlocks:null,
  congestionAverage:report.congestionCount?report.congestionSum/report.congestionCount:null,active};
}
function missionReportMarkup(which='current'){
 const s=missionStatsSummary(which);if(!s)return '<p>ยังไม่มีรายงานของเมื่อวานค่ะ</p>';
 const int=n=>fmt(Math.round(n||0)),fraction=n=>n==null?'—':Number(n).toFixed(1),moneySigned=n=>(n>=0?'+':'−')+money(Math.abs(n)),percent=n=>n==null?'—':n.toFixed(1)+'%';
 const summary=s.cityEnd||(which==='current'?missionCitySnapshot():null);
 const revenue=s.taxRevenue+s.businessRevenue+s.touristsRevenue+s.incidentReward+s.missionBonus+Math.max(0,s.taxAdjustments);
 const expense=s.maintenanceCost+s.touristsDiscount+s.roadCost+s.buildingCost+(s.skipDayFee||0)+Math.max(0,-s.taxAdjustments);
 const financeDelta=(which==='previous'?s.endingMoney:state.money)-s.openingMoney;
 const rows=items=>'<div class="daily-report-rows">'+items.map(([label,value])=>'<div><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div>';
 const panel=(name,items)=>'<section class="daily-report-section"><h3>'+name+'</h3>'+rows(items)+'</section>';
 const types=[['work','ทำงาน'],['leisure','ใช้บริการ / เที่ยว'],['home','กลับบ้าน'],['tourist','กิจกรรมนักท่องเที่ยว']];
 const typeRows=types.flatMap(([key,name])=>{const c=s.byKind[key];return [[name+' · สำเร็จ',int(c.ontime)+' / '+int(c.total)],[name+' · ไม่สำเร็จ',int(c.late+c.missed+c.unavailable+c.cancelled)]];});
 const tripRows=Object.entries(MISSION_TRIP_NAMES).map(([key,name])=>[name+' · เริ่ม / ถึง',int(s.tripsByKind[key]||0)+' / '+int(s.arrivalsByKind[key]||0)]);
 const serviceRows=Object.entries(s.serviceResults||{}).map(([key,c])=>[(KINDS[key]?.name||key)+' · สำเร็จ / ทั้งหมด',int(c.ontime)+' / '+int(c.total)]);
 const snapshotRows=summary?[
 ['ประชากรปลายวัน',int(summary.population)+' คน'],['นักท่องเที่ยวในเมือง',int(summary.tourists)+' คน'],
 ['Performance เฉลี่ย',fraction(summary.happy)+'%'],['ว่างงาน',int(summary.unemployed)+' คน'],['ตำแหน่งงานรองรับ',int(summary.jobs)],
 ['ความจุที่พักอาศัย',int(summary.homes)],['ความต้องการบริการค้าง',int(summary.serviceNeed)],
 ['รถที่ยังอยู่ในระบบ',int(summary.vehicles)+' คัน'],['รถที่กำลังรอ',int(summary.waiting)+' คัน'],['การไหลของจราจร',fraction(summary.flow)+'%'],
 ['รถติดเส้นทาง / ไม่มีทางไป',int(summary.stranded)+' คัน'],['เหตุจราจรที่กำลังตรวจพบ',int(summary.incidents)],
 ['ช่องถนนทั้งหมด',int(summary.roads)],['อาคารทั้งหมด',int(summary.buildings)],['โรงแรม',int(summary.hotels)],['ต้นไม้ที่ปลูกเอง',int(summary.trees)]
 ]:[];
 const isPrevious=which==='previous',dayLabel='วันที่ '+(s.day+1);
 const endingMoney=isPrevious?s.endingMoney:state.money;
 const netTone=financeDelta>0?'gain':financeDelta<0?'loss':'flat';
 const netValue=financeDelta===0?money(0):moneySigned(financeDelta);
 const rate=s.rate==null?0:Math.max(0,Math.min(100,s.rate));
 const missionHeadline=s.total===0?'ยังไม่มีผลการเดินทาง':s.rate>=80?'การเดินทางดีมาก':s.rate>=50?'ยังมีทริปที่ต้องปรับปรุง':'การเดินทางต้องเร่งแก้ไข';
 const trafficHeadline=s.peakWaiting>Math.max(5,Math.round(s.peakCars*.25))?'รถรอคิวหนาแน่น':'จราจรยังอยู่ในระดับควบคุมได้';
 const financialHeadline=financeDelta>0?'เงินในเมืองเพิ่มขึ้น':financeDelta<0?'เงินในเมืองลดลง':'เงินในเมืองยังไม่เปลี่ยน';
 const financialExplanation=isPrevious&&s.skippedDay?'ข้ามวัน · สละรายได้ภาษีและธุรกิจของวันที่ข้าม':isPrevious&&s.skipDayFee?'ข้ามวันครั้งก่อน · มีค่าข้ามวันที่จ่ายไปในอดีต':isPrevious?'ยอดสุทธิจริงจากเงินต้นวันถึงปิดบัญชี 06:00':'ยอดสุทธิตั้งแต่เริ่มรอบ · ยังไม่ปิดบัญชี';
 const insight=s.total===0?'ยังไม่มีภารกิจที่ตัดสินผลในรอบนี้':int(s.success)+' จาก '+int(s.total)+' ภารกิจถึงตรงเวลา';
 const trafficInsight=s.peakCars?'รถมากสุด '+int(s.peakCars)+' คัน · รอคิวสูงสุด '+int(s.peakWaiting)+' คัน':'ยังไม่มีรถที่บันทึกในรอบนี้';
 return '<div class="daily-report-body game-day-recap"><header class="sm-report-header"><span class="panel-heading-icon" aria-hidden="true">📖</span><div><h2>บันทึกเมือง '+dayLabel+'</h2><p class="mission-sub">'+(isPrevious?'จบอีกหนึ่งวันของเมืองเรา':'เรื่องราวของวันนี้ยังเดินต่อ')+' · 06:00–06:00</p></div></header>'+
 '<section class="sm-daily-hero game-recap-hero" aria-label="ผลงานเมืองรอบ 06:00–06:00"><div class="game-recap-skyline" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><span>☀</span></div><div class="sm-daily-hero-top"><span>SMCITY · DAY '+(s.day+1)+'</span><span class="sm-daily-period">'+(isPrevious?'จบรอบแล้ว':'กำลังเล่น')+'</span></div>'+
 '<div class="game-recap-medal" aria-hidden="true">'+(s.total===0?'🌱':rate>=80?'🏆':rate>=50?'🌟':'🛠️')+'</div><h3>'+(s.total===0?'เมืองของเรากำลังเติบโต':rate>=80?'อีกวันที่เมืองน่าอยู่!':rate>=50?'เมืองเริ่มเข้าที่แล้ว':'พรุ่งนี้มาช่วยเมืองกันต่อ')+'</h3>'+
 '<div class="game-recap-score"><strong>'+(s.total?Math.round(rate)+'%':'—')+'</strong><span>ภารกิจของชาวเมืองสำเร็จ</span></div>'+
 '<div class="sm-daily-hero-bottom"><span>'+insight+'</span><small>รอบเมือง 06:00 ถึง 06:00 วันถัดไป</small></div></section>'+
 '<div class="game-recap-loot">'+[['🎯',int(s.success),'ภารกิจสำเร็จ'],['🏡','+'+int(s.populationIn),'คนย้ายเข้า'],['🧱','+'+int(s.buildingsBuilt),'อาคารใหม่'],['🚐','+'+int(s.touristsIn),'แขกมาเที่ยว']].map(([icon,value,label])=>'<div><span aria-hidden="true">'+icon+'</span><strong>'+value+'</strong><small>'+label+'</small></div>').join('')+'</div>'+
 '<div class="game-recap-wallet"><span>🪙 เหรียญเมือง · '+financialHeadline+'</span><strong>'+netValue+'</strong><small>'+financialExplanation+'</small></div>'+
 '<div class="mission-grid daily-report-highlights sm-daily-finance-grid">'+[
 ['income','รายรับรวม','+'+money(revenue),'รวมเงินที่บันทึกแล้ว'],
 ['expense','รายจ่ายรวม','−'+money(expense),'ค่าดูแลและการก่อสร้าง'],
 ['balance','เงินคงเหลือ',money(endingMoney),'ยอดเงินปัจจุบัน']
 ].map(([tone,title,value,note])=>'<div class="mission-card sm-daily-finance sm-daily-finance-'+tone+'"><small>'+title+'</small><strong>'+value+'</strong><span>'+note+'</span></div>').join('')+'</div>'+
 '<div class="sm-daily-dashboard-stats">'+
 '<section class="sm-daily-mini"><div class="sm-daily-mini-top"><span>🎯 ผลภารกิจ</span><strong>'+percent(s.rate)+'</strong></div><div class="sm-daily-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(rate)+'" aria-label="อัตราภารกิจสำเร็จ"><span style="width:'+rate.toFixed(1)+'%"></span></div><b>'+missionHeadline+'</b><small>'+insight+' · ภารกิจไม่สำเร็จ '+int(s.failed)+'</small></section>'+
 '<section class="sm-daily-mini"><div class="sm-daily-mini-top"><span>🚗 ภาพรวมจราจร</span><strong>'+int(s.peakWaiting)+' คัน</strong></div><div class="sm-daily-traffic-caption">จำนวนรถรอสูงสุด</div><b>'+trafficHeadline+'</b><small>'+trafficInsight+'</small></section></div>'+
 '<details class="sm-daily-details"><summary><span>📚 เปิดสมุดเมืองฉบับเต็ม</span><small>ผู้คน · ภารกิจ · เส้นทาง · เหรียญเมือง</small></summary>'+
 '<div class="daily-report-sections">'+
 panel('👥 ประชากรและนักท่องเที่ยว',[['ย้ายเข้าใหม่',int(s.populationIn)+' คน'],['ย้ายออก / ถูกนำออก',int(s.populationOut)+' คน'],['นักท่องเที่ยวเข้าเมือง',int(s.touristsIn)+' คน'],['นักท่องเที่ยวออกเมือง',int(s.touristsOut)+' คน'],...snapshotRows.slice(0,7),['จำนวนประชากรสูงสุด',int(s.peakPopulation)+' คน'],['Performance ต่ำสุดระหว่างวัน',fraction(s.happyMin)+'%'],['Performance สูงสุดระหว่างวัน',fraction(s.happyMax)+'%']])+
 panel('🎯 ผลภารกิจทั้งหมด',[['ภารกิจตัดสินผลแล้ว',int(s.total)],['สำเร็จตามเป้าหมาย',int(s.success)],['ตรงเวลา',int(s.ontime)],['ไม่สำเร็จ · ถึงสาย',int(s.late)],['ไปไม่ทัน',int(s.missed)],['ไม่มีเส้นทาง / ใช้บริการไม่ได้',int(s.unavailable)],['ยกเลิกภารกิจ',int(s.cancelled)],['ยังเดินทางอยู่ ณ ตอนนี้',isPrevious?'—':int(s.active)],['กำลังใช้บริการ รอตัดสินผล',isPrevious?'—':int([...state.citizens.values()].filter(c=>c.serviceMission&&!c.serviceMission.resultDone).length)],...typeRows,...serviceRows])+
 panel('🚗 รายงานการเดินทาง',[['เริ่มเดินทางรวม',int(s.tripsStarted)+' เที่ยว'],['ถึงจุดหมายจริง',int(s.tripsArrived)+' เที่ยว'],['เวลาเฉลี่ยเมื่อถึง',fraction(s.average)+' นาทีในเกม'],['ความเร็วเฉลี่ย',fraction(s.secondsPerBlock)+' วินาทีในเกม/บล็อก'],['ระยะทางทริปที่มีผลและวัดได้',int(s.roadBlocks)+' บล็อก'],['เฉลี่ยเวลารถติด',fraction(s.congestionAverage)+' นาทีในเกม'],...tripRows,['รถที่มากที่สุดระหว่างวัน',int(s.peakCars)+' คัน'],['รถรอคิวสูงสุด',int(s.peakWaiting)+' คัน'],...snapshotRows.slice(7,12)])+
 panel('💰 การเงินและการก่อสร้าง',[['เงินต้นวัน',money(s.openingMoney)],['รายได้ภาษีที่ปิดบัญชี',isPrevious?money(s.taxRevenue):'สรุปเมื่อสิ้นวัน'],['รายได้ธุรกิจที่ปิดบัญชี',isPrevious?money(s.businessRevenue):'สรุปเมื่อสิ้นวัน'],['รายได้จากนักท่องเที่ยว',money(s.touristsRevenue)],['เงินคืน / ส่วนลดนักท่องเที่ยว',money(s.touristsDiscount)],['เงินรางวัลแก้จราจร',money(s.incidentReward)],['โบนัสภารกิจสำเร็จ',money(s.missionBonus)],['ปรับภาษีหลังปิดบัญชี',moneySigned(s.taxAdjustments)],['ค่าดูแลเมือง',isPrevious?money(s.maintenanceCost):'สรุปเมื่อสิ้นวัน'],...(s.skipDayFee?[['ค่าข้ามวันในอดีต',money(s.skipDayFee)]]:[]),['ก่อสร้างถนน',money(s.roadCost)],['สร้างอาคาร',money(s.buildingCost)],['ถนนเพิ่ม / ปรับปรุง',int(s.roadsBuilt)+' บล็อก'],['อาคารสร้างใหม่',int(s.buildingsBuilt)+' แห่ง'],['อาคารรื้อถอน',int(s.buildingsRemoved)+' แห่ง'],['ยอดเงินสุทธิเปลี่ยน',moneySigned(financeDelta)],['เงินคงเหลือ',money(isPrevious?s.endingMoney:state.money)]])+
 panel('🏙️ โครงสร้างเมืองและสภาพการจราจร',snapshotRows.slice(12))+
 '</div></details><details class="panel-help report-reading"><summary>วิธีอ่านรายงาน</summary><p>รายงานแสดงวันนี้และวันล่าสุด ไม่เก็บย้อนหลัง 7 วัน · ภาษีและรายได้ธุรกิจสรุปเมื่อจบวัน</p><p>วินาที/บล็อก = เวลาเดินทางรวมของเที่ยวที่ถึง × 60 ÷ ระยะทางรวมที่วัดได้</p></details></div>';
}

function missionDetailEscape(value){
 return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
// Read the identical 06:00–06:00 ledger as the two mission-counter buttons.
function openMissionOutcomeDetails(kind='failed',previous=false){
 const p=ensurePerformance(),d=previous?p.previous:p.current;
 if(!d)return;
 const successCount=Math.max(0,Math.min(d.total||0,d.ontime||0));
 const expected=kind==='success'?successCount:Math.max(0,(d.total||0)-successCount);
 const logged=d.outcomeDetails?.[kind],groups=(logged?.groups||[]).slice().sort((a,b)=>b.count-a.count);
 const unknown=Math.max(0,expected-(logged?.count||0));
 const escape=missionDetailEscape;
 const heading=kind==='success'?'ภารกิจสำเร็จ':'ภารกิจไม่สำเร็จ';
 const tone=kind==='success'?'success':'failed';
 const summaryRows=kind==='failed'?groupMissionFailures(groups):groups.map(row=>[row.kind+' · '+row.reason,row]);
 const summary=summaryRows.map(([label,row])=>'<li><span>'+escape(label)+'</span><b>'+fmt(row.count)+' ครั้ง</b></li>').join('');
 const samples=(logged?.recent||[]).slice().reverse().slice(0,35).map(entry=>
  '<li><div><strong>'+escape(entry.citizen)+'</strong><span>'+escape(entry.kind)+' · '+escape(entry.place)+'</span></div>'+
  '<p>'+escape(entry.reason)+(entry.congestion>0?' · รอจราจร '+fmt(entry.congestion)+' นาที':'')+'</p>'+
  '<small>เวลา '+escape(timeText(entry.at))+' น.'+(entry.deadline!=null?' · กำหนดถึง '+escape(timeText(entry.deadline))+' น.':'')+'</small></li>').join('');
 const rate=d.total?Math.round(100*successCount/d.total)+'%':'—';
 modal('<div class="mission-outcome-detail mission-scorecard '+tone+'">'+
  '<header class="mission-result-hero"><span class="mission-result-emblem" aria-hidden="true">'+(tone==='success'?'★':'!')+'</span>'+
  '<small>SMCITY · บันทึกภารกิจเมือง</small><h2>'+heading+'</h2>'+
  '<div class="mission-result-stats"><div><strong>'+fmt(expected)+'</strong><span>ภารกิจในหมวดนี้</span></div>'+
  '<div><strong>'+rate+'</strong><span>อัตราสำเร็จรวม</span></div></div>'+
  '<p class="mission-outcome-period">'+(previous?'รอบเมื่อวาน':'รอบวันนี้')+' · 06:00–06:00</p></header>'+
  '<h3>✦ สรุปภารกิจ</h3><ul class="mission-reason-groups">'+
  (summary||'<li>ยังไม่มีรายการในรอบนี้</li>')+
  (unknown?'<li><span>ผลภารกิจเดิมก่อนเริ่มเก็บรายละเอียดสาเหตุ</span><b>'+fmt(unknown)+' ครั้ง</b></li>':'')+'</ul>'+
  '<h3>◈ บันทึกการเดินทาง'+(samples?' · แสดงไม่เกิน 35 รายการ':'')+'</h3>'+
  '<ul class="mission-reason-events">'+(samples||'<li>ยังไม่มีรายละเอียดเหตุการณ์ที่บันทึกไว้</li>')+'</ul>'+
  '<div class="actions">'+(p.previous?'<button type="button" id="missionDetailPeriod">'+(previous?'ดูวันนี้':'ดูเมื่อวาน')+'</button>':'')+
  '<button type="button" class="primary" id="missionDetailClose">กลับเข้าเมือง</button></div></div>');
 $('missionDetailClose').onclick=closeModal;
 if($('missionDetailPeriod'))$('missionDetailPeriod').onclick=()=>openMissionOutcomeDetails(kind,!previous);
}
function openMissionDashboard(which='current'){
 if(missionAutoOpenDay>=0)missionAutoClose(true);
 const active=which==='previous'&&state.missionStats.previous?'previous':'current';
 modal('<div class="mission-dashboard daily-report-modal">'+missionReportMarkup(active)+
 '<div class="actions">'+(state.missionStats.previous?'<button id="missionPrevious">'+(active==='previous'?'ดูวันนี้':'ดูรายงานเมื่อวาน')+'</button>':'')+
 '<button id="missionClose" class="primary">กลับไปเล่น</button></div></div>');
 $('missionClose').onclick=closeModal;
 if($('missionPrevious')&&state.missionStats.previous)$('missionPrevious').onclick=()=>openMissionDashboard(active==='previous'?'current':'previous');
}
let missionAutoOpenDay=-1;
function missionAutoClose(dismiss=false){
 const element=document.getElementById('missionDailyAuto');
 if(element?.parentNode)element.parentNode.removeChild(element);
 if(dismiss&&state?.missionStats?.previous)state.missionStats.dismissedDay=state.missionStats.previous.day;
 missionAutoOpenDay=-1;
}
function missionAutoPulse(){
 const report=state?.missionStats?.previous,now=performanceDay(),minute=state.time%1440;
 const visible=report&&report.day===now-1&&minute>=360&&minute<600&&state.missionStats.dismissedDay!==report.day;
 if(!visible){if(missionAutoOpenDay>=0)missionAutoClose();return;}
 if(missionAutoOpenDay===report.day)return;
 if(mayorEntryPending||$('smcityWelcome')?.hidden===false||window.SMGameAuthLocked||document.querySelector('dialog[open]'))return;
 if(typeof document.createElement!=='function'||!document.body?.appendChild)return;
 missionAutoClose();
 const element=document.createElement('aside');
 element.id='missionDailyAuto';element.className='daily-report-auto';
 element.innerHTML='<div class="daily-report-topbar"><b>สรุปวันใหม่</b><small>เปิดถึง 10:00 น.</small><button type="button" id="missionAutoDismiss" aria-label="ปิดรายงาน">✕</button></div>'+
 missionReportMarkup('previous')+'<div class="actions"><button type="button" class="primary" id="missionAutoDismissBottom">ปิดรายงาน</button></div>';
 document.body.appendChild(element);missionAutoOpenDay=report.day;
 element.querySelector('#missionAutoDismiss').onclick=()=>{missionAutoClose(true);mayorUI(true);};
 element.querySelector('#missionAutoDismissBottom').onclick=()=>{missionAutoClose(true);mayorUI(true);};
}
function workTax(c,day=Math.floor(state.time/1440)){const r=c.workDays?.[day];return r?.missed?250:r?.late?400:500;}
function activityKey(c,v){return v.life?'life:'+(v.life.token?v.life.token+':':'')+v.life.day+':'+v.life.index:'trip:'+v.id;}

function recordMissionOutcomeDetail(c,v,outcome,reason){
 // Recording is independent of whether emoji animations are visible or in view.
 const d=ensurePerformance().current;
 if(!d.outcomeDetails)d.outcomeDetails={success:{count:0,groups:[],recent:[]},failed:{count:0,groups:[],recent:[]}};
 const key=outcome==='ontime'?'success':'failed',bucket=d.outcomeDetails[key];
 const destination=state.buildings.get(v.toId),serviceKind=v.serviceKind||CATALOG[destination?.key]?.kind;
 const kind=v.kind==='work'?'ไปทำงาน':v.kind==='home'?'กลับบ้าน':KINDS[serviceKind]?.name||'ใช้บริการ / พักผ่อน';
 const explanation=String(reason||OUTCOME_NAMES[outcome]||'ไม่ได้ระบุเหตุผล').slice(0,140);
 const tag=missionFailureLabel(kind,explanation);
 const existing=bucket.groups.find(item=>item.kind===kind&&item.reason===explanation);
 if(existing){existing.count++;if(!existing.tag)existing.tag=tag;}
 else if(bucket.groups.length<48)bucket.groups.push({kind,reason:explanation,tag,count:1});
 else{
  const other=bucket.groups.find(item=>item.kind==='อื่น ๆ');
  if(other)other.count++;else bucket.groups.push({kind:'อื่น ๆ',reason:'สาเหตุอื่น',count:1});
 }
 bucket.count++;
  bucket.recent.push({citizen:citizenName(c),kind,place:v.toId!=null?buildingName(v.toId):'ยังไม่ได้เลือกอาคารก่อนออกเดินทาง',reason:explanation,
  at:state.time,deadline:Number.isFinite(v.deadline)?v.deadline:null,congestion:Math.max(0,Math.round(v.congestionMinutes||0))});
 if(bucket.recent.length>60)bucket.recent.shift();
}
function journeyResult(c,v,outcome,reason,stress=true){
 if(!c||c.removed||c.tourist||!['work','leisure','home'].includes(v.kind)||v.resultDone)return;
 v.resultDone=true;const day=v.life?.day??Math.floor((v.startedAt??state.time)/1440),key=activityKey(c,v);
 if(!c.journeyResults)c.journeyResults=[];
 if(c.journeyResults.some(r=>r.key===key))return;
 const kind=v.kind;
 if(!recordPerformance(c,key,kind,outcome))return;
 recordMissionOutcomeDetail(c,v,outcome,reason);
 const delta=0,congestion=0;
 if(v.complaintKey&&outcome==='ontime'){const issue=ensurePerformance().complaints[v.complaintKey];if(issue)issue.reports++;} // old in-flight report only
 const record={key,day,at:state.time,kind,outcome,delta,stress:congestion,reason};
 c.journeyResults.push(record);c.journeyResults=c.journeyResults.slice(-40);c.lastJourneyResult=record;
 recordMissionResult(kind,outcome,v);
 travelLogResult(c,v,record);
 if(c.resident){
  if(outcome==='ontime'){
   const mayorPaid=mayorReward(MISSION_SUCCESS_BONUS,CATALOG[state.buildings.get(v.toId)?.key]?.kind||kind);
   state.money+=mayorPaid;
   missionMoney('missionBonus',mayorPaid);
  }
  updateMissionMoodHud();
  const cash=$('money');if(cash&&outcome==='ontime')cash.textContent=money(state.money);
  showMissionMoodFlight(c,v,outcome);
 }
 if(kind==='work'){
  if(!c.workDays)c.workDays={};const r=c.workDays[day]||(c.workDays[day]={success:0,late:0,missed:0});
  if(outcome==='ontime')r.success++;else if(outcome==='late')r.late++;else r.missed++;
  // Only work attendance changes tax and the dashboard's work-late flag.
  if(day===Math.floor(state.time/1440))c.late=!!(r.late||r.missed);
  const routine=ensureRoutine(c);
  if(outcome==='late'||outcome==='missed'){
   routine.lateStreak=Math.min(12,(routine.lateStreak||0)+1);routine.earlyStreak=0;
   routine.advance=Math.min(90,routine.advance+Math.round(5+(1-routine.trafficTolerance)*5));
  }else if(outcome==='ontime'){
   routine.lateStreak=0;if(++routine.earlyStreak>=3){routine.advance=Math.max(0,routine.advance-2);routine.earlyStreak=0;}
  }
  // Tax is settled once at 06:00; no off-round corrections or unscaled income.
  for(const d of Object.keys(c.workDays))if(+d<Math.floor(state.time/1440)-3)delete c.workDays[d];
 }
 c.problem=outcome==='ontime'?'':reason;
 c.history.push(timeText(state.time)+' '+TRIPS[kind].name+' · '+OUTCOME_NAMES[outcome]+' · '+(outcome==='ontime'?'1':'0')+' คะแนน');c.history=c.history.slice(-12);
}
function unstartedResult(c,step,outcome,reason){
 const run=c.lifeRun;if(!run)return;
 const toId=step.kind==='work'?step.workId:step.kind==='home'?c.homeId:step.destinationId??step.preferredBuilding;
 journeyResult(c,{id:'unstarted',toId,deadline:Number.isFinite(step.deadline)?run.day*1440+step.deadline:null,complaintKey:step.complaintKey,kind:step.kind==='work'?'work':step.kind==='home'?'home':'leisure',serviceKind:step.kind,life:{day:run.day,index:run.index,token:run.token}},outcome,reason,false);
}
function recordEntranceArrival(v){
 if(v.arrivedAt!=null)return;
 const c=state.citizens.get(v.citizenId),b=state.buildings.get(v.toId);if(!c||!b)return;
 v.arrivedAt=state.time;b.arrivals++;v.arrivalCounted=true;
 if(c.tourist){touristEnter(c,v);}
 else if(['work','leisure','home'].includes(v.kind)){
  const outcome=arrivalOutcome(v,c,b);v.arrivalResult=outcome;v.late=outcome==='late';
  if(!(v.missionRuleVersion===3&&v.kind==='leisure'&&outcome==='ontime'))journeyResult(c,v,outcome,residentArrivalReason(v,c,b,outcome));
 }
 if(v.kind==='moveIn'&&!c.resident){missionCount('populationIn');c.arrivedAt=state.time;c.resident=true;b.residents.add(c.id);assignFoundingCarOnArrival(c);if(v.residentReservation){b.reservedResidents=Math.max(0,b.reservedResidents-1);v.residentReservation=false;}}
 c.state='ถึงอาคารแล้ว · กำลังเข้าจอด';
}
function arrivalOutcome(v,c,b){
 const at=v.arrivedAt??state.time;
 if(v.kind==='home')return Number.isFinite(v.deadline)&&at>v.deadline?'late':'ontime';
 if(v.kind==='work'){
  const step=v.life&&(c.lifeRun?.day===v.life.day&&c.lifeRun.token===v.life.token?c.lifeRun.plan:lifePlan(c,v.life.day))?.steps[v.life.index];
  const end=step?v.life.day*1440+step.until:v.workEnd;
  if(Number.isFinite(end)&&at>=end)return'missed';
 }else if(v.kind==='leisure'){
  if(v.missionRuleVersion===3)return Number.isFinite(v.deadline)&&at>v.deadline?'late':'ontime';
  const kind=v.serviceKind||CATALOG[b.key].kind,win=serviceWindow(kind,at),duration=v.stay||30;
  if(!win||at+duration>Math.min(win.close,v.activityEnd??Infinity)||b.visitors.size>=CATALOG[b.key].service)return'missed';
 }
 return Number.isFinite(v.deadline)&&at>v.deadline?'late':'ontime';
}
function residentArrivalReason(v,c,b,outcome){
 if(outcome==='ontime')return 'ถึงทางเข้าอาคารภายในเวลาเดินทาง';
 if(outcome==='late')return v.missionRuleVersion===3?'ถึงทางเข้าเกินเวลาเดินทาง 3 ชั่วโมง':'ถึงทางเข้าช้ากว่ากำหนดของเที่ยวเดิม';
 if(v.kind==='work')return 'ถึงที่ทำงานหลังหมดกะ';
 const at=v.arrivedAt??state.time,win=serviceWindow(v.serviceKind||CATALOG[b.key].kind,at);
 if(!win)return 'สถานที่ปิดเมื่อถึงอาคาร';
 if(b.visitors.size>=CATALOG[b.key].service)return 'จำนวนผู้ใช้บริการเต็มเมื่อถึงอาคาร';
 return at+(v.stay||30)>win.close?'สถานที่จะปิดก่อนใช้บริการครบ':'เหลือเวลาในกิจกรรมไม่พอใช้บริการครบ';
}
function startResidentService(c,v,b){
 const duration=v.stay||30,win=serviceWindow(v.serviceKind||CATALOG[b.key].kind,state.time);
 const reason=!win?'สถานที่ปิดเมื่อจอดเสร็จ':b.visitors.size>=CATALOG[b.key].service?'จำนวนผู้ใช้บริการเต็มเมื่อจอดเสร็จ':state.time+duration>win.close?'สถานที่จะปิดก่อนใช้บริการครบ':null;
 if(reason){journeyResult(c,v,'missed',reason);c.state='ใช้บริการไม่ได้';c.problem=reason;return state.time+.5;}
 b.visitors.add(c.id);c.state='อยู่'+KINDS[v.serviceKind||CATALOG[b.key].kind].name;
 const until=state.time+duration;
 // Preserve only scoring evidence, not the vehicle/route/parking simulation.
 c.serviceMission={id:v.id,kind:v.kind,toId:v.toId,fromId:v.fromId,life:v.life,serviceKind:v.serviceKind,deadline:v.deadline,startedAt:v.startedAt,arrivedAt:v.arrivedAt??state.time,travelBudget:v.travelBudget,congestionMinutes:v.congestionMinutes,resultDone:v.resultDone,missionRuleVersion:3,serviceStartedAt:state.time,serviceUntil:until};
 return until;
}
function finishResidentService(c,cancelReason=null){
 const v=c.serviceMission;if(!v)return;
 if(!cancelReason&&state.time<v.serviceUntil)return;
 const b=state.buildings.get(v.toId);
 const valid=!cancelReason&&b&&c.locationId===v.toId&&b.visitors.has(c.id);
 journeyResult(c,v,valid?'ontime':'cancelled',valid?'ถึงภายใน 3 ชั่วโมงและใช้บริการครบ':cancelReason||'การใช้บริการถูกยกเลิกก่อนครบเวลา');
 if(b)b.visitors.delete(c.id);c.serviceMission=null;
}
function trackJourney(v,gameDt){
 if(v.arrivedAt!=null)return;
 const c=state.citizens.get(v.citizenId);if(!c||c.tourist)return;
 if((v.wait>1||v.stopReason)&&state.time-(v.lastMovedAt??state.time)>.5)v.congestionMinutes=(v.congestionMinutes||0)+gameDt;
 v.late=Number.isFinite(v.deadline)&&state.time>v.deadline;
 if(v.late)c.state=TRIPS[v.kind].name+' · เกินเวลานัดหมาย';
}
function resumeCancelledLife(c,v,reason){
 if(!c||c.removed||!c.resident)return;
 journeyResult(c,v,'cancelled',reason);
 c.pending=null;c.queued=null;c.activityUntil=null;
 if(c.movingOut||v.kind==='moveOut'){
  c.movingOut=true;c.lifeRun=null;c.state='รอเริ่มย้ายออกใหม่';
  state.events=state.events.filter(e=>e.citizenId!==c.id||e.action!=='moveOut');eventHeapify();
  schedule(c,state.time+5,'moveOut');return;
 }
 if(v.life&&c.lifeRun?.day===v.life.day&&c.lifeRun.token===v.life.token&&c.lifeRun.index===v.life.index){lifeAdvance(c);}
 if(!c.lifeRun&&c.locationId!==c.homeId)schedule(c,state.time+5,'home');
}

// A resident below 40% happiness chooses to leave immediately, without a multi-day wait.
// The existing moveOut trip handles actual departure via the road network.
function checkImmediateMoveOut(c){return false; /* evaluated once at 06:00 */}

function pain(c,amount,problem,key){if(!c||c.removed)return;if(key&&c.failKinds.has(key))return;if(key)c.failKinds.add(key);c.problem=problem;}

function reward(c,amount,cap){/* 5.0 uses equal-weight trip outcomes, not happiness. */}

function pending(c,action,extra={},problem='ไม่มีเส้นทาง'){const attempts=(c.pending?.attempts||0)+1;c.pending={action,...extra,attempts,next:state.time+Math.min(45,8+attempts*2)+(c.id%7),expires:state.time+360};c.problem=problem;}
function runAction(c,action,extra={}){
 if(c?.resident&&!c.tourist&&c.serviceMission&&!action.startsWith('life')){if(state.time<c.serviceMission.serviceUntil&&action!=='moveOut'){schedule(c,c.serviceMission.serviceUntil,action,extra);return;}finishResidentService(c,action==='moveOut'?'ย้ายออกก่อนใช้บริการครบ':null);}
 if(action==='cityOuting'){startCityOuting(c,extra);return;}
 if(c?.tourist){if(action==='touristStep')touristStep(c,extra);return;}
 if(action.startsWith('life')||extra.life)return runLifestyle(c,action.startsWith('life')?action:'life',extra);
 if(!c||c.removed||!c.resident)return;
 const day=Math.floor(state.time/1440),base=day*1440,plan=c.dailyPlan?.day===day?c.dailyPlan:planForDay(c,day);
 // Ignore stale events from a previous day; do not overwrite the new routine
 // or a queued destination while the citizen is already travelling.
 if(extra.day!=null&&extra.day!==day&&action!=='home')return;
 if(c.vehicleId){
  if(action==='work'&&c.queued?.action)return;
  if(action==='moveOut'||action==='afterWork'||action==='home'||!c.queued)c.queued={action,...extra};
  return;
 }
 if(c.movingOut&&action!=='moveOut')return;
 c.pending=null;
 if(action==='work'){
  assignJob(c);
  if(!c.workId){pending(c,'work',{},'ไม่มีตำแหน่งงานว่าง');return;}
  if(c.locationId===c.workId||state.time%1440>plan.end)return;
  // Deadline is based on this individual's schedule, not a fixed city-wide hour.
  attemptLife(c,'work',c.workId,base+plan.desiredArrival);
 }
 else if(action==='home'){
  if(c.locationId===c.homeId){c.state='อยู่บ้าน';return;}
  attemptLife(c,'home',c.homeId,null);
 }
 else if(action==='afterWork'){
  if(c.locationId===c.homeId)return;
  if(c.locationId!==c.workId){runAction(c,'home');return;}
  if(plan.kind&&state.time<base+1330){
   runAction(c,'leisure',{kind:plan.kind,end:Math.min(base+1430,Math.max(state.time+50,base+plan.end+plan.postDelay+100))});
  }else runAction(c,'home');
 }
 else if(action==='leisure'){
  const end=Number.isFinite(extra.end)?extra.end:base+1260;
  if(state.time>=end){runAction(c,'home');return;}
  const kind=extra.kind||plan.kind||c.profile.leisure;
  if(!kind||!KINDS[kind])return;
  const origin=state.buildings.get(c.locationId)||state.buildings.get(c.homeId);
  const nearby=b=>Math.abs(b.x-origin.x)+Math.abs(b.y-origin.y);
  function choices(k){
   return [...state.buildings.values()].filter(b=>CATALOG[b.key].kind===k&&
    b.visitors.size+b.reservedService<CATALOG[b.key].service&&parkingFree(b)>0)
    .sort((a,b)=>nearby(a)+destinationRoadPenalty(a)+(a.visitors.size+a.reservedService)/Math.max(1,CATALOG[a.key].service)*18-
      nearby(b)-destinationRoadPenalty(b)-(b.visitors.size+b.reservedService)/Math.max(1,CATALOG[b.key].service)*18);
  }
  // Prefer another destination of the same kind, otherwise a nearby
  // alternative activity, otherwise retry a few minutes later.
  let candidates=choices(kind),chosen=kind;
  if(!candidates.length&&state.time+35<end){
   for(const alt of ['restaurant','mall','shop','park','pub','casino']){
    if(alt===kind)continue;const picks=choices(alt);
    if(picks.length){candidates=picks;chosen=alt;break;}
   }
  }
  if(!candidates.length){
   journeyResult(c,{id:'blocked:leisure:'+day,kind:'leisure'},'unavailable','ไม่มีบริการหรือที่จอดรองรับ',false);
   if(state.time+30<end)pending(c,'leisure',{kind,end},'ร้านเต็มหรือไม่มีที่จอด');
   else runAction(c,'home');
   return;
  }
  const b=candidates[0];
  if(c.locationId===b.id){schedule(c,end,'home');return;}
  attemptLife(c,'leisure',b.id,Math.min(end,state.time+180),{activityEnd:end,serviceKind:chosen});
 }
 else if(action==='moveOut'){
  c.movingOut=true;c.state='เตรียมย้ายออก';
  const from=state.buildings.get(c.locationId)||state.buildings.get(c.homeId);
  if(!from)return;
  const gates=[...state.gates].sort((a,b)=>distance(id(from.x,from.y),a)-distance(id(from.x,from.y),b));
  for(const gate of gates)if(createTrip(c,'moveOut',from.id,null,null,gate,state.time+1440))return;
  pending(c,'moveOut',{},'ไม่มีเส้นทางออกจากเมือง');
 }
}
function attemptLife(c,kind,toId,deadline,extra={}){if(c.locationId===toId)return true;const target=state.buildings.get(toId);if(target&&parkingFree(target)<=0){journeyResult(c,{id:'blocked:'+kind+':'+Math.floor(state.time/1440),kind},'unavailable','ลานจอดปลายทางเต็ม',false);pending(c,kind==='leisure'?'leisure':kind,{kind:extra.serviceKind,end:extra.activityEnd},'ลานจอดปลายทางเต็ม');return false;}const from=c.locationId||c.homeId;if(createTrip(c,kind,from,toId,null,null,deadline,extra))return true;journeyResult(c,{id:'blocked:'+kind+':'+Math.floor(state.time/1440),kind},'unavailable','ไม่มีเส้นทางถึงจุดหมาย',false);pending(c,kind==='leisure'?'leisure':kind,{kind:extra.serviceKind,end:extra.activityEnd},c.problem);return false;}
function plannedLane(v,pos){const f=coreRoadOwned(v)&&coreRoadFrames.get(v);return f&&pos===v.pos?f.lane:motionPlan(v).lanes[pos]??0;}
function occKey(i,d,l){return `${i}:${d}:${l}`;}
// Flight traffic gets its own physical, logical and junction space. Driveways
// remain on the ground until parking_out commits; flight begins in driving.
function isAirTraffic(v){return v?.vehicleTech==='fly'&&(v.phase==='driving'||v.phase==='stuck');}
function sameTrafficLayer(a,b){return isAirTraffic(a)===isAirTraffic(b);}
function trafficCellKey(v,i,d,l){const key=occKey(i,d,l);return isAirTraffic(v)?'air:'+key:key;}
function trafficJunctionKey(v,node){return(isAirTraffic(v)?'air:':'')+'junction:'+node;}
function trafficQueueKey(v,node){return isAirTraffic(v)?'air:'+node:node;}
function trafficSpatialPrefix(v){return isAirTraffic(v)?'air:':'';}
function cellAvailable(i,d,l,vid){
 const r=state.roads.get(i);if(!r)return false;
 const v=state.vehicles.get(vid),air=isAirTraffic(v),key=trafficCellKey(v,i,d,l),o=state.occ.get(key),res=state.reservations.get(key);
 const conflicts=id=>id!=null&&id!==vid&&(!air&&!parkingEscapePair(v||{},id)||air);
 if(!air&&parkingClaimed(key,vid)||conflicts(o)||res&&conflicts(res.id))return false;
 const cap=laneCapacity(i,d);let same=0,total=0;
 for(let dd=0;dd<4;dd++)for(let ll=0;ll<4;ll++){
  const owner=state.occ.get((air?'air:':'')+occKey(i,dd,ll));
  if(conflicts(owner)){total++;if(dd===d)same++;}
 }
 return l>=0&&l<cap&&same<cap&&(junction(i)>=3||total<cap*2);
}
// Road traffic may pass a road tile held by another vehicle; a physical same-lane leader still governs spacing.
// Keep signalised intersections on the original exclusive admission rules.
function roadCellKey(v,pos){return trafficCellKey(v,v.path[pos],motionDirection(v.path,pos),plannedLane(v,pos));}
function canHoldRoadCell(v,key){
 const owner=state.occ.get(key),claim=state.reservations.get(key);
 return (owner==null||owner===v.id)&&(!claim||claim.id===v.id)&&
  (isAirTraffic(v)||!parkingClaimed(key,v.id));
}
function roadTraversalAvailable(v,pos){
 const node=v.path[pos],d=motionDirection(v.path,pos),lane=plannedLane(v,pos);
 if(!state.roads.has(node)||lane<0||lane>=laneCapacity(node,d))return false;
 const claim=state.reservations.get(trafficCellKey(v,node,d,lane));
 if(claim&&claim.id!==v.id)return false;
 return !trafficConflictNode(node)||ownsJunctionPass(v,pos)||cellAvailable(node,d,lane,v.id);
}
function occupy(v,pos,key=roadCellKey(v,pos)){
 if(!canHoldRoadCell(v,key))return false;
 if(v.occKey&&v.occKey!==key&&state.occ.get(v.occKey)===v.id)state.occ.delete(v.occKey);
 v.lane=plannedLane(v,pos);v.occKey=key;state.occ.set(key,v.id);return true;
}
// A flying car remains ground traffic inside its driveway. Transfer to the
// air layer only when its destination cell and physical entry are both free.
// occupy() releases its previous key only after the new key is acquired.
function occupyParkingExit(v){
 if(v.vehicleTech!=='fly'){if(!occupy(v,0))return false;if(!tryCoreRoadStart(v)){release(v);return false;}return true;}
 const previousPhase=v.phase;v.phase='driving';
 const node=v.path[0],direction=motionDirection(v.path,0),lane=plannedLane(v,0);
 // A same-step ground query cannot be reused after changing layers.
 if(trafficSpatial)trafficSpatial.physicalMemo=null;
 if(!cellAvailable(node,direction,lane,v.id)||
   !(physicalTrafficLimit(v,motionPlan(v),0,.01)>0)||!occupy(v,0)){
  v.phase=previousPhase;return false;
 }
 return true;
}
function release(v,keepIntersection=false){if(v.occKey&&state.occ.get(v.occKey)===v.id)state.occ.delete(v.occKey);v.occKey=null;if(!keepIntersection){clearVehicleReservations(v);v.junctionPasses=[];v.committedJunction=null;}}
// Sky travel bypasses the road graph entirely. It still uses the original
// trip/reservation and arrival bookkeeping so lifestyle outcomes remain intact.
function leaveSkyOrigin(v){
 if(v.techLeftOrigin)return;
 const b=state.buildings.get(v.fromId);if(!b)return;
 b.queue=b.queue.filter(i=>i!==v.id);
 b.parked.delete(v.citizenId);b.visitors.delete(v.citizenId);
 freeParkingSpace(b,v.citizenId);v.techLeftOrigin=true;
 const c=state.citizens.get(v.citizenId);
 if(c){c.location='travel';c.state=TRIPS[v.kind].name;}
}
function advanceSkyVehicle(v){
 if(v.phase==='warp_charge'){
  // Charge once, then immediately transfer to the destination without road routing.
  v.airProgress=Math.min(1,Math.max(0,(state.time-(v.phaseStartedAt??v.startedAt))/20));
  v.stopReason='ชาร์จวาป '+Math.round(v.airProgress*100)+'%';
  if(v.airProgress>=1){leaveSkyOrigin(v);v.phase='warp_arrival';v.lastMovedAt=state.time;arrive(v,true);}
  return;
 }
 if(!['air_lift','air_cruise','air_land'].includes(v.phase))return;
 const distance=Math.hypot(v.airTo.x-v.airFrom.x,v.airTo.y-v.airFrom.y);
 const duration=v.phase==='air_cruise'?Math.max(2,distance/2.6):3;
 v.airProgress=Math.min(1,(state.time-v.phaseStartedAt)/duration);
 if(v.airProgress<1)return;
 if(v.phase==='air_lift'){leaveSkyOrigin(v);v.phase='air_cruise';}
 else if(v.phase==='air_cruise')v.phase='air_land';
 else{arrive(v,true);return;}
 v.phaseStartedAt=state.time;v.airProgress=0;v.lastMovedAt=state.time;
}

// Scheduled, bounded night freight. One order means one truck visiting one
// building and then leaving through a city gate. No cargo inventory per frame.
const DELIVERY_START=22*60,DELIVERY_END=29*60,DELIVERY_SCHEDULE_VERSION=2;
const DELIVERY_KINDS=new Set(['shop','restaurant','hotel','mall']);
function deliveryNightAt(time){
 const day=Math.floor(time/1440),minute=time-day*1440;
 return minute>=DELIVERY_START?day:minute<5*60?day-1:null;
}
function buildDeliveryRun(night){
 const jobs=[];
 for(const b of state.buildings.values()){
  const t=CATALOG[b.key];
  if(!t||!DELIVERY_KINDS.has(t.kind)||!b.access?.some(a=>a.entry))continue;
  // Hotel capacity is beds; stores/food/malls use staff and service capacity.
  let remaining=Math.ceil((t.kind==='hotel'?t.beds:t.service+t.jobs)*.5);
  while(remaining>0){
   const axles=(t.kind==='mall'||t.kind==='hotel')&&remaining>=16?8:6;
   const units=Math.min(remaining,axles===8?24:12);
   jobs.push({buildingId:b.id,axles,units});
   remaining-=units;
  }
 }
 jobs.sort((a,b)=>habitRandom(a.buildingId+17*a.units+a.axles,night,211)-
                    habitRandom(b.buildingId+17*b.units+b.axles,night,211)||
                    a.buildingId-b.buildingId||a.axles-b.axles);
 // Split the exact job count over 7 hours. Differences between hourly
 // totals are at most one job, with departures evenly spaced within the hour.
 // No simultaneous truck cap: every connected building gets every planned run.
 const hours=(DELIVERY_END-DELIVERY_START)/60,nightStart=night*1440+DELIVERY_START;
 for(let i=0;i<jobs.length;i++){
  const hour=Math.floor(i*hours/jobs.length);
  const first=Math.ceil(hour*jobs.length/hours);
  const count=Math.ceil((hour+1)*jobs.length/hours)-first;
  jobs[i].at=nightStart+hour*60+(i-first+.5)*60/count;
 }
 return{night,plan:jobs,next:0,delivered:{},scheduleVersion:DELIVERY_SCHEDULE_VERSION};
}

// Intercity road trains drive ONLY on the four straight, original expressway
// arms: N<->S and E<->W. This never calls the general-purpose pathfinder.
function straightIntercityPath(fromGate,toGate){
 if(!Number.isInteger(fromGate)||!Number.isInteger(toGate)||fromGate===toGate)return null;
 if(state.intercityRouteCache?.version!==state.version)
  state.intercityRouteCache={version:state.version,paths:new Map()};
 const cache=state.intercityRouteCache.paths,key=fromGate+':'+toGate;
 if(cache.has(key))return cache.get(key);
 const [x,y]=xy(fromGate),[endX,endY]=xy(toGate);
 if(x!==endX&&y!==endY){cache.set(key,null);return null;}
 const step=x===endX?(endY>y?W:-W):(endX>x?1:-1);
 const path=[];
 for(let node=fromGate;path.length<W+1;node+=step){
  if(state.roads.get(node)?.type!=='large'||
   (path.length&&!state.roads.get(path[path.length-1])?.links?.has(node))){
   cache.set(key,null);return null;
  }
  path.push(node);
  if(node===toGate){cache.set(key,path);return path;}
 }
 cache.set(key,null);return null;
}
// Two percent of residents per game hour IN TOTAL (across all four gates).
// Trucks depart evenly within their hour without a simultaneous car limit.
const INTERCITY_RATE=.02,INTERCITY_QUOTA_VERSION=2;
// Temporarily suspend only through-city freight. Keep its routes and models
// available for a later return, without changing resident or delivery trips.
const INTERCITY_FREIGHT_ENABLED=false,intercityFreightStopped=new WeakSet();
function updateIntercityFreight(){
 if(!INTERCITY_FREIGHT_ENABLED||state.gates.length<2){
  // Run cleanup once per city, not a full vehicle scan on every frame.
  // cancelVehicle releases each old truck's actual lane/junction claims.
  if(!intercityFreightStopped.has(state)){
   for(const v of [...state.vehicles.values()])if(v.kind==='intercity')cancelVehicle(v);
   state.intercityHour=null;state.intercityRouteCache=null;
   intercityFreightStopped.add(state);
  }
  return;
 }
 const hour=Math.floor(state.time/60);
 if(state.intercityHour?.hour!==hour||state.intercityHour?.quotaVersion!==INTERCITY_QUOTA_VERSION){
  const population=computeStats().pop;
  const planned=Math.max(0,Math.ceil(population*INTERCITY_RATE));
  // A loaded 10% save may have already released more than today's new 2%
  // quota: keep those recorded departures but do not release extra trucks.
  const already=state.intercityHour?.hour===hour?state.intercityHour.next:0;
  state.intercityHour={hour,total:Math.max(planned,already),next:already,
   offset:(hour%4+4)%4,quotaVersion:INTERCITY_QUOTA_VERSION};
 }
 const plan=state.intercityHour;
 if(!plan.total)return;
 const start=hour*60;
 while(plan.next<plan.total&&state.time>=start+(plan.next+.5)*60/plan.total){
  const i=plan.next++,fromIndex=(i+plan.offset)%4;
  const gates=state.gates;
  const from=gates[fromIndex],to=gates[(fromIndex+2)%4];
  if(!straightIntercityPath(from,to))continue;
  const id=state.nextId;
  if(createTrip(null,'intercity',null,null,from,to,null)){
   const v=state.vehicles.get(id);
   if(v){v.intercity={hour,fromIndex};v.color=['#e9f1fc','#f4c75f','#6ccce0','#f6eee1'][fromIndex];}
  }
 }
}
function updateNightDeliveries(){
 const night=deliveryNightAt(state.time);
 if(night==null)return;
 if(state.deliveryRun?.night!==night)state.deliveryRun=buildDeliveryRun(night);
 const run=state.deliveryRun,now=state.time;
 if(now>=night*1440+DELIVERY_END)return;
 // Older saves retain already dispatched jobs. Rebalance the remaining
 // dispatches across the rest of this night without repeating past orders.
 if(run.scheduleVersion!==DELIVERY_SCHEDULE_VERSION){
  const remaining=run.plan.length-run.next;
  const end=night*1440+DELIVERY_END,span=Math.max(0,end-now);
  for(let i=run.next;i<run.plan.length;i++)
   run.plan[i].at=Math.min(end-.0001,now+(i-run.next+.5)*span/remaining);
  run.scheduleVersion=DELIVERY_SCHEDULE_VERSION;
 }
 // Release every order due at this game time. Traffic density is determined by
 // building demand, not an arbitrary active-vehicle or per-frame quota.
 while(run.next<run.plan.length){
  const order=run.plan[run.next];if(order.at>now)break;
  run.next++;
  const b=state.buildings.get(order.buildingId);
  if(!b||!DELIVERY_KINDS.has(CATALOG[b.key]?.kind))continue;
  const entry=b.access?.find(a=>a.entry)?.node;
  if(entry==null)continue;
  const gates=[...state.gates].sort((a,c)=>distance(a,entry)-distance(c,entry));
  for(const gate of gates){
   const before=state.nextId;
   if(!createTrip(null,'delivery',null,b.id,gate,null,null))continue;
   const truck=state.vehicles.get(before);
   if(!truck)break;
   truck.delivery={night,axles:order.axles,units:order.units,stage:'inbound'};
   truck.color=order.axles===8?'#f5b13f':'#19bac7';
   break;
  }
 }
}
function deliveryReturnRoute(v){
 const start=v.fromGate??v.path[0],end=v.toGate??v.path.at(-1);
 const next=(v.delivery?.exitNext||[]).filter(n=>state.roads.get(start)?.links.has(n));
 return next.length?route(start,end,next):null;
}
function startDeliveryReturn(v){
 const b=state.buildings.get(v.toId),exits=b?.access?.filter(a=>a.exit)||[],routes=[];
 for(const access of exits)for(const gate of state.gates){
  if(!state.roads.has(access.node)||!state.roads.has(gate))continue;
  routes.push({node:access.node,next:access.next,gate,d:distance(access.node,gate)});
 }
 routes.sort((a,b)=>a.d-b.d);
 let selected=null,routePath=null;
 for(const option of routes.slice(0,16)){
  routePath=route(option.node,option.gate,option.next);
  if(routePath?.length>1){selected=option;break;}
 }
 if(!selected){cancelVehicle(v);return;}
 release(v);
 v.fromId=null;v.toId=null;syncIncomingParkingVehicle(v);v.fromGate=selected.node;v.toGate=selected.gate;
 invalidateTurnLaneIndex();v.path=[...routePath];v.pathSet=new Set(routePath);
 v.pos=0;v.progress=0;v.lane=0;v.speed=0;v.wait=0;
 v.phase='gate_waiting';v.delivery.stage='outbound';v.deliveryPose=null;
 // Retain curb direction when a road edit rechecks this departure.
 v.delivery.exitNode=selected.node;v.delivery.exitNext=[...selected.next];
 v.motionStartPose=null;v.motionSeedLane=null;v.heldPose=null;
 v.turnLanes={};v.junctionQueueSince={};v.junctionPasses=[];
 v.routeCheckedVersion=-1;v.departureRouteVersion=-1;v.departureNoRoute=false;
 v.retryAt=0;v.lastMovedAt=state.time;v.stopReason='';
 forgetTurnLaneVehicle(v);motionPlans.delete(v);
}

function createTrip(c,kind,fromId,toId,fromGate,toGate,deadline,extra={}){if(kind==='intercity'&&!INTERCITY_FREIGHT_ENABLED)return false;if(c?.vehicleId)return false;const destination=state.buildings.get(toId);if(destination&&kind!=='delivery'&&parkingFree(destination)<=0)return false;if(kind==='pass'&&state.vehicles.size>=8000)return false;const fromBuilding=state.buildings.get(fromId);if(c&&fromBuilding&&CATALOG[fromBuilding.key].dualParking)parkingSpace(fromBuilding,c.id,true);
 const to=state.buildings.get(toId),from=state.buildings.get(fromId);
 const vehicleTech=c?.resident&&!c.tourist?(c.vehicleTech||'normal'):'normal';
 const skyTrip=!!from&&!!to&&vehicleTech==='warp';
 let path=skyTrip?[]:kind==='intercity'?straightIntercityPath(fromGate,toGate):tripRoute(fromId,toId,fromGate,toGate,c?.id);
 const restoredWaiting=!path&&extra.restoreMoveIn===true&&kind==='moveIn'&&c&&!c.resident&&to&&state.roads.has(fromGate);
 if(restoredWaiting)path=[fromGate];
 if(!path)return false;if(kind==='leisure'&&to.visitors.size+to.reservedService>=CATALOG[to.key].service)return false;
 const residentMission=!!(c?.resident&&!c.tourist&&['work','leisure','home'].includes(kind));
 if(residentMission){finishResidentService(c,c.serviceMission&&state.time<c.serviceMission.serviceUntil?'ออกจากสถานที่ก่อนใช้บริการครบ':null);deadline=state.time+RESIDENT_TRAVEL_MINUTES;c.lastMissionStartedAt=state.time;const step=extra.life&&c.lifeRun?.plan.steps[extra.life.index];if(step){step.destinationId=toId;step.startedAt=state.time;step.actualDeadline=deadline;}}
const v={id:state.nextId++,trafficModel:2,noUTurnPolicy:1,citizenId:c?.id||null,kind,fromId,toId,fromGate,toGate,path:[...path],pathSet:new Set(path),pos:0,progress:0,lane:0,laneSeed:Math.abs(state.nextId)%4,speed:0,vehicleTech,phase:skyTrip?(vehicleTech==='fly'?'air_lift':'warp_charge'):from?'departing':'gate_waiting',wait:0,lastPain:0,deadline,startedAt:state.time,congestionMinutes:0,workEnd:kind==='work'?(extra.life?extra.life.day*1440+c?.lifeRun?.plan.steps[extra.life.index]?.until:c?.dailyPlan?.day*1440+c?.dailyPlan?.end):null,late:false,color:c?citizenCarColor(c.id):TRIPS[kind].color,version:state.version,life:extra.life,stay:extra.stay,closeAt:extra.closeAt,activityEnd:extra.activityEnd,serviceKind:extra.serviceKind,complaintKey:extra.complaintKey,residentReservation:kind==='moveIn',serviceReservation:kind==='leisure',retryAt:0,occKey:null,stopReason:'',routeMissing:false,routeMissingSince:null,committedJunction:null,departureRouteVersion:state.version};insertCityVehicle(v.id,v);eventTripSerial++;updateParkingRoadSpatial(v);if(kind!=='intercity')missionTripStart(kind);if(kind==='moveIn')to.reservedResidents++;if(kind==='leisure')to.reservedService++;
v.lastMovedAt=state.time;v.respawns=0;if(residentMission)v.missionRuleVersion=3;
 if(restoredWaiting){v.departureNoRoute=true;v.departureRouteVersion=-1;setRouteMissing(v,true);v.stopReason='ไม่มีเส้นทางถึงบ้าน · รอเริ่มย้ายเข้าใหม่';}
 v.travelBudget=skyTrip?{totalMinutes:vehicleTech==='warp'?20:6+Math.hypot(to.x-from.x,to.y-from.y)/2.6}:travelEstimate(path);
 if(c?.tourist&&['hotel','touristOut'].includes(kind)&&!Number.isFinite(v.deadline))v.deadline=state.time+(v.travelBudget?.totalMinutes||60)+15;
 if(skyTrip){
  const index=parkingSpace(from,c.id,true);
  v.airFrom=parkingSlotPose(from,index)||lotPoint(from,CATALOG[from.key].plotWidth/2,CATALOG[from.key].plotHeight/2);
  v.airTo={...lotPoint(to,CATALOG[to.key].frontageEntranceU||CATALOG[to.key].plotWidth/2,CATALOG[to.key].parkingAisle||CATALOG[to.key].plotHeight/2),angle:v.airFrom.angle||0};
  v.phaseStartedAt=state.time;v.airProgress=0;
  v.stopReason=vehicleTech==='warp'?'ชาร์จวาป 20 นาทีเกม':'กำลังลอยตัวจากช่องจอด';
 }
if(travelRecording)travelLogEvent('trip_start',travelLogVehicle(v));
if(from){parkingSpace(from,c.id,true);from.queue.push(v.id);}if(c){c.vehicleId=v.id;c.location=from?CATALOG[from.key].kind:'travel';c.state=from?'รอออกเดินทาง':TRIPS[kind].name;c.history.push(timeText(state.time)+' '+TRIPS[kind].name+' → '+(to?CATALOG[to.key].name:'ประตูเมือง'));c.history=c.history.slice(-12);}return true;}
function arrive(v,instant=false){
 if(v.kind==='delivery'&&v.delivery?.stage==='inbound'){
  const destination=state.buildings.get(v.toId);
  if(destination){
   const t=CATALOG[destination.key];
   release(v);
   v.deliveryPose=lotPoint(destination,t.frontageEntranceU??.65,t.frontageV??(t.plotHeight-.5));
   v.phase='delivery_unload';v.delivery.stage='unloading';
   v.delivery.until=state.time+10+Math.floor(habitRandom(v.id,v.delivery.night,223)*11);
   v.speed=0;v.wait=0;v.stopReason='กำลังลงสินค้า';
   if(state.deliveryRun?.night===v.delivery.night){
    const delivered=state.deliveryRun.delivered;
    delivered[destination.id]=(delivered[destination.id]||0)+v.delivery.units;
   }
   updateTrafficSpatial(v);return;
  }
 }
 if(!instant&&v.phase!=='parking_in'&&beginParkingArrival(v))return;if(enginePerf.enabled)enginePerf.completedTrips++;trafficPairFinalize(v);if(travelRecording)travelLogEvent('arrival',{...travelLogVehicle(v),instant:!!instant});release(v);cleanupParkingVehicle(v,true);forgetTurnLaneVehicle(v);deleteCityVehicle(v.id);if(v.kind!=='intercity')missionTripEnd(v.kind);updateTrafficSpatial(v);const from=state.buildings.get(v.fromId);if(from)from.queue=from.queue.filter(i=>i!==v.id);const b=state.buildings.get(v.toId),c=state.citizens.get(v.citizenId);if(v.residentReservation&&b)b.reservedResidents=Math.max(0,b.reservedResidents-1);if(v.serviceReservation&&b)b.reservedService=Math.max(0,b.reservedService-1);if(!c)return;c.vehicleId=null;if(c.tourist&&!b){arriveTourist(c,v,b);return;}
if(v.kind==='moveOut'){removeCitizen(c,true);addNews(citizenName(c)+' ย้ายออกจากเมือง');return;}
// A low-happiness resident already en route will leave after the current trip.
if(c.movingOut){c.queued={action:'moveOut'};schedule(c,state.time+.5,'moveOut');}
if(!b){c.location='home';c.locationId=c.homeId;c.state='อยู่บ้าน';state.buildings.get(c.homeId)?.parked.add(c.id);return;}
if(!c.tourist&&v.arrivedAt==null&&['work','leisure','home'].includes(v.kind)){v.arrivedAt=state.time;const outcome=arrivalOutcome(v,c,b);v.late=outcome==='late';v.arrivalResult=outcome;if(!(v.missionRuleVersion===3&&v.kind==='leisure'&&outcome==='ontime'))journeyResult(c,v,outcome,residentArrivalReason(v,c,b,outcome));}
if(!v.arrivalCounted)b.arrivals++;b.parked.add(c.id);parkingSpace(b,c.id,true);c.locationId=b.id;c.location=CATALOG[b.key].kind;
if(c.tourist){arriveTourist(c,v,b);return;}if(v.life){arriveLifestyle(c,v,b);return;}
if(v.kind==='moveIn'){if(!c.resident)missionCount('populationIn');c.arrivedAt=v.arrivedAt??state.time;c.resident=true;b.residents.add(c.id);assignFoundingCarOnArrival(c);c.state='อยู่บ้าน';assignJob(c);scheduleDay(c,Math.floor(state.time/1440));scheduleDay(c,Math.floor(state.time/1440)+1);if(computeStats().pop<=5)addNews(citizenName(c)+' ย้ายมาถึงบ้านแล้ว');}
else if(v.kind==='work'){
 c.state=v.arrivalResult==='missed'?'ถึงที่ทำงานหลังหมดช่วงงาน':v.late?'อยู่ที่ทำงาน · มาสาย':'อยู่ที่ทำงาน';
 const plan=c.dailyPlan;if(!c.movingOut&&plan&&state.time>=plan.day*1440+plan.end+plan.postDelay)c.queued=plan.day===Math.floor(state.time/1440)?{action:'afterWork',day:plan.day,kind:plan.kind}:{action:'home'};
}
else if(v.kind==='leisure'&&v.missionRuleVersion===3){c.activityUntil=startResidentService(c,v,b);schedule(c,c.activityUntil,'home');}
else if(v.kind==='leisure'){if(v.arrivalResult!=='missed'){b.visitors.add(c.id);c.state='อยู่'+KINDS[CATALOG[b.key].kind].name;schedule(c,Math.max(state.time+.5,(v.arrivedAt??state.time)+(v.stay||30)),'home');}else{c.state='ถึงแล้วแต่ใช้บริการไม่ทัน';schedule(c,state.time+.5,'home');}}
else{c.state='อยู่บ้าน';}if(c.queued){const q=c.queued;c.queued=null;schedule(c,state.time+.5,q.action,q);}}
// Cool down each home quota vacated by low-happiness emigration for 3 game days.
const EMIGRATION_QUOTA_COOLDOWN=3*1440;
function homeImmigrationLocks(b){
 const list=b?.moveOutCooldowns;
 if(!Array.isArray(list)||!list.length)return 0;
 let n=0;
 for(const expiry of list)if(Number.isFinite(expiry)&&expiry>state.time)list[n++]=expiry;
 list.length=n;
 return n;
}
function removeCitizen(c,completedEmigration=false){
 finishResidentService(c,'ออกจากเมืองก่อนใช้บริการครบ');
 if(completedEmigration&&c.resident&&!c.tourist){
  const home=state.buildings.get(c.homeId);
  if(home&&CATALOG[home.key]?.residents){
   const locks=Array.isArray(home.moveOutCooldowns)?home.moveOutCooldowns:(home.moveOutCooldowns=[]);
   homeImmigrationLocks(home);
   if(locks.length<CATALOG[home.key].residents)locks.push(state.time+EMIGRATION_QUOTA_COOLDOWN);
  }
 }
 if(c.tourist){if(c.enteredAt!=null)missionCount('touristsOut');releaseHotel(c);}else if(c.resident)missionCount('populationOut');if(c.vehicleId)cancelVehicle(state.vehicles.get(c.vehicleId));for(const b of state.buildings.values()){b.residents.delete(c.id);b.workers.delete(c.id);b.visitors.delete(c.id);b.parked.delete(c.id);freeParkingSpace(b,c.id);}c.resident=false;c.removed=true;c.vehicleId=null;c.pending=null;c.queued=null;state.events=state.events.filter(e=>e.citizenId!==c.id);eventHeapify();state.citizens.delete(c.id);}
function cancelVehicle(v){if(!v)return;trafficPairFinalize(v);removeVehicleApproaches(v);trafficWaits.delete(v);if(travelRecording)travelLogEvent('cancel',travelLogVehicle(v));release(v);cleanupParkingVehicle(v);const b=state.buildings.get(v.toId),from=state.buildings.get(v.fromId);if(b&&v.residentReservation)b.reservedResidents=Math.max(0,b.reservedResidents-1);if(b&&v.serviceReservation)b.reservedService=Math.max(0,b.reservedService-1);if(from)from.queue=from.queue.filter(i=>i!==v.id);forgetTurnLaneVehicle(v);deleteCityVehicle(v.id);updateTrafficSpatial(v);const c=state.citizens.get(v.citizenId);if(c)c.vehicleId=null;}
// Route recovery is bounded per simulation step and respects the current heading.
function remainingRouteValid(v){for(let k=v.pos;k<v.path.length;k++){if(!state.roads.has(v.path[k])||k+1<v.path.length&&!state.roads.get(v.path[k]).links.has(v.path[k+1]))return false;if(k>v.pos&&k+1<v.path.length&&v.path[k-1]===v.path[k+1]&&!isTurnaround(v.path[k])){const old=motionPlans.get(v),active=old?.path===v.path&&old.turns?.find(t=>t.terminalShape&&t.pos===k&&motionDistance(v,old)>=t.startDistance&&motionDistance(v,old)<t.endDistance);if(!active)return false;}}return true;}
function strandVehicle(v,reason){const pose=vehiclePosition(v);release(v);v.phase='stuck';v.heldPose=pose;v.speed=0;v.stopReason=reason;setRouteMissing(v,true);v.nextRouteRetry=state.time;v.recoveryVersion=-1;if(state.roads.has(v.path[v.pos]))occupy(v,v.pos);}
function recoveryDue(v){return v.recoveryVersion!==state.version||!(v.nextRouteRetry>state.time);}
function recoverVehicle(v,force=false){
 if(!v||v.phase!=='stuck'||!force&&!recoveryDue(v))return false;
 if(v.kind==='intercity'){cancelVehicle(v);return true;}
 v.recoveryVersion=state.version;v.nextRouteRetry=state.time+8+v.id%3;
 const current=v.path[v.pos],previous=v.pos?v.path[v.pos-1]:null,next=v.path[v.pos+1],pose=vehiclePosition(v);let path=null;
 const forward=v.progress>1e-6&&next!=null?[next]:[...(state.roads.get(current)?.links||[])].filter(n=>{const d=DIR[dir(current,n)];return !pose||d[0]*(pose.dx??0)+d[1]*(pose.dy??0)>=-.05;}),target=state.buildings.get(v.toId);
 for(const access of target?.access?.filter(a=>a.entry)||(!v.toId?[{node:v.toGate??v.path.at(-1),prev:null}]:[])){path=route(current,access.node,forward,access.prev,previous);if(path)break;}
 if(!path){setRouteMissing(v,true);v.stopReason='ไม่มีเส้นทางที่ห้ามกลับรถ · รอเชื่อมถนนหรือลากรถออก';return false;}
 const probe={...v,path,pathSet:new Set(path),pos:0,progress:0,motionStartPose:pose,motionSeedLane:v.lane,turnLanes:{},junctionPasses:[],junctionQueueSince:{},trafficModel:2,heldPose:null,phase:'driving'};
 const lane=plannedLane(probe,0);if(!cellAvailable(path[0],dir(path[0],path[1]),lane,v.id)){setRouteMissing(v,false);v.stopReason='พบเส้นทางแล้ว · รอช่องถนนว่าง';return false;}
 if(coreRoadRequested&&coreRoadEligible(v)){const session=ensureCoreRoad();const cp={path,pos:0,progress:0,pose,endPose:coreCurbPose(path,path.length-1),speed:0,lane:v.lane,kind:0,oldLane:-1,speedMul:['speed','smart'].includes(v.vehicleTech)?3:1,canOvertake:true};const result=session?.restore(v.id,cp);if(!result?.ok){setRouteMissing(v,true);v.stopReason='Core · รอเส้นทางที่คืนตำแหน่งได้';return false;}const f=session.get(v.id);Object.assign(probe,{path:f.path,pathSet:new Set(f.path),pos:f.pos,progress:f.progress,lane:f.lane});coreRoadFrames.set(v,f);}
 release(v);Object.assign(v,probe);syncIncomingParkingVehicle(v);setRouteMissing(v,false);v.noUTurnPolicy=1;v.speed=0;v.wait=0;v.stopReason='';v.routeCheckedVersion=state.version;occupy(v,0);updateTrafficSpatial(v);return true;
}
function checkDepartureRoute(v){
 const path=v.kind==='intercity'?straightIntercityPath(v.fromGate??v.path[0],v.toGate??v.path.at(-1)):v.kind==='delivery'&&v.delivery?.stage==='outbound'&&v.delivery.exitNode===(v.fromGate??v.path[0])?deliveryReturnRoute(v):tripRoute(v.fromId,v.toId,v.fromGate??v.path[0],v.toGate??v.path.at(-1),v.citizenId);v.departureRouteVersion=state.version;v.nextDepartureRouteRetry=state.time+8+v.id%3;
 if(!path){traceDeparture(v,'departure_route_not_found',{},'observed_rejection');release(v);const from=state.buildings.get(v.fromId),c=state.citizens.get(v.citizenId);if(from&&c){from.parked.add(c.id);c.locationId=from.id;c.location=CATALOG[from.key].kind;c.state='รอเส้นทางออกจากอาคาร';}setRouteMissing(v,true);v.departureNoRoute=true;v.stopReason='ไม่มีเส้นทางออกไปยังจุดหมาย · รออยู่ในอาคาร/ประตู';return false;}
 invalidateTurnLaneIndex();v.path=[...path];v.pathSet=new Set(path);v.pos=0;v.progress=0;v.motionStartPose=null;v.heldPose=null;v.turnLanes={};v.junctionQueueSince={};v.departureNoRoute=false;setRouteMissing(v,false);v.stopReason='';v.noUTurnPolicy=1;return true;
}
// Relocate a blocked trip while preserving its destination reservation.
function respawnVehicle(v,reason='stalled'){
 if(!v||!state.vehicles.has(v.id))return false;
 if(v.kind==='intercity'){cancelVehicle(v);return true;}
 trafficPairFinalize(v);
 const gates=(state.gates||[]).filter(gate=>state.roads.has(gate));
 if(!gates.length)return false;
 if(coreRoadOwned(v))coreRoadSession.remove(v.id);delete v.coreRoadResume;coreRoadFrames.delete(v);
 const target=state.buildings.get(v.toId),end=target?.access?.[0]?.node??v.toGate??v.path.at(-1);
 const gateQueue=new Map(gates.map(gate=>[gate,0]));
 for(const other of state.vehicles.values())if(other.phase==='gate_waiting'&&gateQueue.has(other.fromGate))gateQueue.set(other.fromGate,gateQueue.get(other.fromGate)+1);
 gates.sort((a,b)=>gateQueue.get(a)-gateQueue.get(b)||distance(a,end)-distance(b,end)||a-b);
 let entrance=gates[0],path=null;
 for(const gate of gates){const candidate=tripRoute(null,v.toId,gate,v.toGate);if(candidate?.length>1){entrance=gate;path=candidate;break;}}
 const from=state.buildings.get(v.fromId),c=state.citizens.get(v.citizenId);
 // Release a held internal parking signal before relocating its owner.
 grandSignalRelease(v);v.grandCrossing=null;
 release(v);
 if(from){from.queue=from.queue.filter(id=>id!==v.id);if(c){from.parked.delete(c.id);from.visitors.delete(c.id);freeParkingSpace(from,c.id);}}
 v.fromId=null;v.fromGate=entrance;invalidateTurnLaneIndex();v.path=path?[...path]:[entrance];v.pathSet=new Set(v.path);
 v.pos=0;v.progress=0;v.lane=0;v.motionStartPose=null;v.motionSeedLane=null;v.emergencyInitialLane=null;v.heldPose=null;
 v.lotPath=null;v.lotDistance=0;v.lotBuilding=null;v.lotReady=false;v.grandCrossing=null;v.mergeCommitted=false;v.mergeGhostUntil=null;v.mergeExitActive=false;v.mergeEscapeId=null;v.parkingEscapeFor=null;v.mergeAdmitted=null;v.mergeDrainStarted=false;v.mergeWaitSeconds=0;cleanupParkingVehicle(v);
 v.turnLanes={};v.junctionPasses=[];v.junctionQueueSince={};v.committedJunction=null;
 v.phase='gate_waiting';v.speed=0;v.wait=0;v.lastMovedAt=state.time;v.respawns=(v.respawns||0)+1;
 v.retryAt=0;v.departureRouteVersion=path?state.version:-1;v.nextDepartureRouteRetry=state.time;
 v.departureNoRoute=!path;v.routeCheckedVersion=state.version;v.noUTurnPolicy=1;v.trafficModel=2;
 setRouteMissing(v,!path);v.stopReason=path?'กลับมาเริ่มเข้าที่ประตูเมืองใหม่':'กลับมาประตูเมืองแล้ว · ยังไม่มีเส้นทางถึงจุดหมาย';
 if(c){c.location='travel';c.state='รอเข้าเมืองใหม่';c.history.push(timeText(state.time)+(reason==='demolition'?' ถนนถูกรื้อ · กลับเข้าประตูเมืองใหม่':['paired_deadlock','junction_deadlock','junction_stall'].includes(reason)?' รถติดค้างในแยก · กู้กลับประตูเมืองโดยคงเที่ยวเดินทางเดิม':reason==='large_bend_deadlock'?' รถติดทับกันบนทางโค้งใหญ่ · ให้รถคันหนึ่งเข้าถนนใหม่':' รถติดครบ 150 นาที · กลับเข้าประตูเมืองใหม่'));c.history=c.history.slice(-12);}
 updateTrafficSpatial(v);if(enginePerf.enabled)enginePerf.respawnedVehicles++;return true;
}
// Constant-time deadlock detection: read the two blocking IDs already recorded by
// physicalTrafficLimit. No city-wide search, new geometry scan or ghost collisions.

const trafficWaits=new WeakMap();
let trafficWaitSerial=0,trafficCycleState=null,trafficCycleVersion=-1,trafficCycleCheck=-Infinity;
const trafficCycleSince=new Map();
function roadWaitOwner(v,pos){
 const key=roadCellKey(v,pos),claim=state.reservations.get(key),owner=state.occ.get(key);
 return claim&&claim.id!==v.id?claim.id:owner!=null&&owner!==v.id?owner:null;
}
function rememberTrafficWait(v,plan,distance,gate){
 if(gate?.ownerId==null||gate.ownerId===v.id||gate.limit>distance+.03){trafficWaits.delete(v);return;}
 trafficWaits.set(v,{state,version:state.version,path:v.path,plan,distance,
  ownerId:gate.ownerId,serial:trafficWaitSerial,at:state.time,reason:gate.reason,junctionNode:gate.junctionNode??null});
}
function processTrafficDeadlocks(simDt){
 if(!(simDt>0))return;
 if(trafficCycleState!==state||trafficCycleVersion!==state.version||state.time<trafficCycleCheck){
  trafficCycleState=state;trafficCycleVersion=state.version;trafficCycleCheck=-Infinity;trafficCycleSince.clear();
 }
 if(state.time-trafficCycleCheck<.5)return;
 trafficCycleCheck=state.time;
 const edges=new Map(),observations=new Map();
 for(const v of state.vehicles.values()){
  if(v.phase!=='driving'||isAirTraffic(v)||(v.speed||0)>.05||(v.wait||0)<6||incidentStoppedFor(v)<6)continue;
  const wait=trafficWaits.get(v);
  if(!wait||wait.state!==state||wait.version!==state.version||wait.path!==v.path||
    wait.serial<trafficWaitSerial-1||wait.at>state.time||state.time-wait.at>1||
    Math.abs(motionDistance(v,wait.plan)-wait.distance)>1e-6)continue;
  edges.set(v.id,wait.ownerId);observations.set(v.id,wait);
 }
 const done=new Set(),seenCycles=new Set();let recovered=false;
 for(const id of edges.keys()){
  if(done.has(id))continue;
  const chain=[],indices=new Map();let next=id;
  // Every edge has one successor and every visited node is marked done below.
  // Completing each chain therefore costs at most O(edges.size) across this scan;
  // an arbitrary per-chain cap would incorrectly discard longer closed cycles.
  while(edges.has(next)&&!done.has(next)&&!indices.has(next)){indices.set(next,chain.length);chain.push(next);next=edges.get(next);}
  for(const member of chain)done.add(member);
  if(!indices.has(next))continue;
  const cycle=chain.slice(indices.get(next));if(cycle.length<2)continue;
  // A normal queue ending at a red light/downstream leader has no cycle.
  const inside=cycle.some(member=>{const w=observations.get(member);return w.plan.junctions.some(g=>w.distance>=g.entry-.03&&w.distance<g.clear);});
  if(!inside){
   // Mixed queue/physical cycles also form BEFORE entry. Limit recovery to the
   // same nearby junction, with an observed queue edge and live green approaches.
   const queueMember=cycle.find(member=>{const w=observations.get(member);return w.reason==='คิวแยก'&&w.junctionNode!=null;});
   if(queueMember==null)continue;
   const node=observations.get(queueMember).junctionNode;
   if(!cycle.every(member=>{
    const w=observations.get(member),car=state.vehicles.get(member),g=w.plan.junctions.find(g=>g.node===node);
    return g&&w.distance>=g.stop-2.5&&w.distance<g.entry&&
     (!signalRequired(node)||signalAllows(node,motionDirection(car.path,g.pos-1),plannedLane(car,g.pos-1)));
   }))continue;
  }
  const members=[...cycle].sort((a,b)=>a-b),key=members.map(id=>id+'>'+edges.get(id)).join(':');seenCycles.add(key);
  let since=trafficCycleSince.get(key);
  if(!since||since.members.some(m=>{const w=observations.get(m.id);return !w||w.path!==m.path||w.plan!==m.plan||Math.abs(w.distance-m.distance)>1e-6;})){
   since={at:state.time,members:members.map(id=>({id,path:observations.get(id).path,plan:observations.get(id).plan,distance:observations.get(id).distance}))};
   trafficCycleSince.set(key,since);continue;
  }
  if(state.time-since.at<3||recovered)continue;
  const victim=state.vehicles.get(cycle.reduce((largest,id)=>Math.max(largest,id),-Infinity));
  // One intervention breaks a cycle; preserve the original trip and destination reservation.
  if(victim&&(respawnVehicle(victim,'junction_deadlock')||towVehicle(victim.id,true))){
   junctionTowLog.push({id:victim.id,time:state.time,reason:'verified_wait_cycle',members:[...cycle]});
   if(junctionTowLog.length>20)junctionTowLog.shift();
   trafficCycleSince.delete(key);recovered=true;
  }
 }
 for(const key of trafficCycleSince.keys())if(!seenCycles.has(key))trafficCycleSince.delete(key);
}
function mutualPhysicalDeadlock(v){
 if(v.phase!=='driving'||(v.wait||0)<6||v.stopReason!=='เว้นระยะรถ')return false;
 const mine=v.lastPhysicalBlock,age=state.time-(mine?.gameTime??-Infinity);
 if(mine?.reason!=='physical_capsule_overlap'||age<0||age>1)return false;
 const other=state.vehicles.get(mine.ownerId);
 // Break one pair once: the higher ID yields and keeps its existing trip.
 if(!other||v.id<other.id||other.phase!=='driving'||(other.wait||0)<6||other.stopReason!=='เว้นระยะรถ')return false;
 if(motionDirection(v.path,v.pos)!==motionDirection(other.path,other.pos))return false;
 const peer=other.lastPhysicalBlock,peerAge=state.time-(peer?.gameTime??-Infinity);
 return peer?.reason==='physical_capsule_overlap'&&peer.ownerId===v.id&&peerAge>=0&&peerAge<=1;
}
// Older saves can contain a pre-existing reciprocal collision in an
// unsignalized large bend. Relocate only ONE car after six game minutes.
// Unlike a tow, respawnVehicle keeps its destination and citizen trip.
function mutualLargeBendDeadlock(v){
 if(v.phase!=='driving'||(v.wait||0)<6||v.stopReason!=='เว้นระยะรถ')return false;
 const block=v.lastPhysicalBlock;
 if(block?.reason!=='physical_capsule_overlap'||state.time-(block.gameTime??-Infinity)>1)return false;
 const other=state.vehicles.get(block.ownerId);
 if(!other||v.id<=other.id||other.phase!=='driving'||(other.wait||0)<6||
   other.stopReason!=='เว้นระยะรถ')return false;
 const peer=other.lastPhysicalBlock;
 if(peer?.reason!=='physical_capsule_overlap'||peer.ownerId!==v.id||
   state.time-(peer.gameTime??-Infinity)>1)return false;
 const a=motionPlan(v),b=motionPlan(other),as=motionDistance(v,a),bs=motionDistance(other,b);
 const inBend=(turn,d)=>turn.sharedBend&&d>=turn.startDistance-.5&&d<turn.endDistance+.5;
 if(a.turns.some(t=>inBend(t,as)&&b.turns.some(u=>u.node===t.node&&inBend(u,bs))))return true;
 return a.junctions.some(g=>isLargeRoadBend(g.node)&&as>=g.entry-.5&&as<g.clear+.5&&
   b.junctions.some(h=>h.node===g.node&&bs>=h.entry-.5&&bs<h.clear+.5));
}
// Diagnostics are read-only: mirror every admission test without changing the traffic rules.
function explainRoadTraversal(v,pos){
 const node=v.path?.[pos],d=node!=null?motionDirection(v.path,pos):0,lane=node!=null?plannedLane(v,pos):-1;
 const road=state.roads.get(node),capacity=road?laneCapacity(node,d):0,key=trafficCellKey(v,node,d,lane);
 const o=state.occ.get(key),res=state.reservations.get(key);
 const escape=(other)=>other!=null&&parkingEscapePair(v,other);
 const blockers=[],directional=[],occupants=[];
 let same=0,total=0;
 for(let dd=0;dd<4;dd++)for(let ll=0;ll<4;ll++){
  const other=state.occ.get(trafficCellKey(v,node,dd,ll));
  if(other==null||other===v.id)continue;
  const exempt=escape(other);
  occupants.push({vehicleId:other,direction:dd,lane:ll,exists:state.vehicles.has(other),exempt});
  if(!exempt){total++;if(dd===d){same++;directional.push(other);}}
 }
 const parkingBlocker=!isAirTraffic(v)&&firstParkingClaimBlocker(key,v);
 if(!road)blockers.push({code:'road_missing',node});
 if(!Number.isInteger(lane)||lane<0||lane>=capacity)blockers.push({code:'invalid_lane',lane,capacity});
 if(parkingBlocker)blockers.push({code:'parking_merge_claim',vehicleId:parkingBlocker.v.id});
 if(o!=null&&o!==v.id&&!escape(o))blockers.push({code:'lane_occupied',vehicleId:o,exists:state.vehicles.has(o)});
 if(res&&res.id!==v.id&&!escape(res.id))blockers.push({code:'lane_reserved',vehicleId:res.id,exists:state.vehicles.has(res.id)});
 if(same>=capacity&&road)blockers.push({code:'directional_capacity_full',count:same,capacity,vehicleIds:directional.slice(0,8)});
 const junctionType=road?junction(node):0;
 if(junctionType<3&&total>=capacity*2&&road)blockers.push({code:'tile_capacity_full',count:total,capacity:capacity*2});
 const bypass=!!road&&junctionType<3?'non_signalized_tile':v.junctionPasses?.some(p=>p.pos===pos&&p.node===node)?'existing_junction_pass':null;
 const allowed=!!road&&lane>=0&&lane<capacity&&(bypass!=null||blockers.length===0);
 return{node,pos,direction:d,lane,key,roadType:road?.type||null,capacity,junctionArms:junctionType,bypass,
  occupant:o??null,reservationId:res?.id??null,occupants,capacityCounts:{sameDirection:same,total},
  blockers,allowed};
}
// Opt-in bug evidence is independent of physical traffic safety and routing.
let vehicleStopHistories=new WeakMap();
// Parking diagnostics live only in memory and only after the player opts in.
// A rejection record is made at the actual failed gate, not inferred at tow time.
let parkingStopHistories=new WeakMap(),parkingLastBlocks=new WeakMap();

let departureHistory=new WeakMap(),departureSampleTimes=new WeakMap();
// Optional departure evidence; bounded in memory, captured only on existing ticks.
function departureSnapshot(v){
 const b=state?.buildings?.get(v.fromId),q=Array.isArray(b?.queue)?b.queue:[];
 return {phase:v.phase,gameTime:state.time,
  immobileMinutes:Math.max(0,state.time-(Number.isFinite(v.lastMovedAt)?v.lastMovedAt:state.time)),
  lastMovedAt:v.lastMovedAt??null,fromId:v.fromId??null,originExists:!!b,
  queuePosition:q.indexOf(v.id),queueLength:q.length,queueHead:q[0]??null,
  originExitAccesses:(b?.access||[]).filter(a=>a.exit).slice(0,8).map(a=>({
   node:a.node,next:Array.isArray(a.next)?a.next.slice(0,6):a.next??null,
   roadExists:state.roads.has(a.node),roadType:state.roads.get(a.node)?.type??null})),
  citizenId:v.citizenId??null,slotIndex:b?.parkingSlots?.indexOf(v.citizenId)??-1,
  lotDistance:v.lotDistance??null,lotReady:!!v.lotReady,lotPathLength:v.lotPath?.length??0,
  mergeCommitted:!!v.mergeCommitted,mergeEscapeId:v.mergeEscapeId??null,
  roadNode:v.path?.[0]??null,nextRoadNode:v.path?.[1]??null,
  firstRoadExists:v.path?.[0]!=null&&state.roads.has(v.path[0]),
  nextRoadExists:v.path?.[1]!=null&&state.roads.has(v.path[1]),
  departureNoRoute:!!v.departureNoRoute,departureRouteVersion:v.departureRouteVersion??null,
  roadVersion:state.version,stopReason:v.stopReason||''};
}
function traceDeparture(v,code,proof={},decision='observation'){
 if(!bugCaptureEnabled||!v||!state?.vehicles?.has(v.id)||!['departing','parking_out','gate_waiting'].includes(v.phase))return;
 const list=departureHistory.get(v)||[],last=list[list.length-1],at=state.time;
 const blockerVehicleId=proof.blockerVehicleId??null,blockerCitizenId=proof.blockerCitizenId??null;
 if(last&&last.code===code&&last.phase===v.phase&&last.blockerVehicleId===blockerVehicleId&&
   last.blockerCitizenId===blockerCitizenId&&at>=last.gameTime&&at-last.gameTime<5){
  last.lastSeenAt=at;last.count++;return;
 }
 list.push({code,decision,phase:v.phase,gameTime:at,lastSeenAt:at,count:1,
  blockerVehicleId,blockerCitizenId,forecastOnly:!!proof.forecastOnly,
  observedPhysical:!!proof.observedPhysical,roadNode:proof.roadNode??null,
  roadLane:proof.roadLane??null,requestedSlot:proof.requestedSlot??null,
  snapshot:departureSnapshot(v)});
 if(list.length>24)list.shift();departureHistory.set(v,list);
}
function sampleDeparture(v){
 if(!bugCaptureEnabled||!['departing','parking_out','gate_waiting'].includes(v.phase)||
   !Number.isFinite(v.lastMovedAt)||state.time-v.lastMovedAt<4)return;
 const last=departureSampleTimes.get(v);
 if(last!=null&&state.time>=last&&state.time-last<5)return;
 departureSampleTimes.set(v,state.time);traceDeparture(v,'departure_stationary_sample');
}
function noteParkingBlock(v,code,detail={}){
 if(!bugCaptureEnabled||!v||!state?.vehicles?.has(v.id))return false;
 const now=state.time,blockerVehicleId=detail.blockerVehicleId??null,blockerCitizenId=detail.blockerCitizenId??null;
 const prior=parkingLastBlocks.get(v);
 if(prior&&prior.code===code&&prior.blockerVehicleId===blockerVehicleId&&prior.blockerCitizenId===blockerCitizenId&&
    now>=prior.gameTime&&now-prior.gameTime<.35)return false;
 const blocker=blockerVehicleId==null?null:state.vehicles.get(blockerVehicleId);
 const {blockerVehicleId:_vid,blockerCitizenId:_cid,...proof}=detail;
 const entry={code,gameTime:now,vehicleId:v.id,phase:v.phase,stopReason:v.stopReason||'',
  lotBuilding:v.lotBuilding??v.fromId??v.toId??null,lotDistance:v.lotDistance??null,
  ownPose:v.lotPath?parkingPose(v):vehiclePosition(v),blockerVehicleId,blockerCitizenId,
  blockerCurrentPose:blocker?vehiclePosition(blocker):null,
  blockerPhase:blocker?.phase??null,blockerStopReason:blocker?.stopReason??null,
  blockerLastMovedAt:blocker?.lastMovedAt??null,blockerLotDistance:blocker?.lotDistance??null,...proof};
 parkingLastBlocks.set(v,entry);
 const history=parkingStopHistories.get(v)||[],last=history[history.length-1];
 if(last&&last.code===code&&last.blockerVehicleId===blockerVehicleId&&last.blockerCitizenId===blockerCitizenId&&
    now-last.gameTime<4){last.lastSeenAt=now;last.observations=(last.observations||1)+1;}
 else{history.push({...entry,lastSeenAt:now,observations:1});if(history.length>18)history.shift();}
 parkingStopHistories.set(v,history);
 traceDeparture(v,code,detail,'observed_rejection');
 return false;
}
function parkingBlockChain(v){
 const links=[],visited=new Map();let current=v,cycleVehicleIds=null;
 for(let i=0;i<8&&current;i++){
  if(visited.has(current.id)){
   cycleVehicleIds=links.slice(visited.get(current.id)).map(x=>x.vehicleId);
   break;
  }
  const proof=parkingLastBlocks.get(current);
  if(!proof||state.time-proof.gameTime<0||state.time-proof.gameTime>5)break;
  visited.set(current.id,links.length);
  links.push({vehicleId:current.id,phase:current.phase,code:proof.code,blockerVehicleId:proof.blockerVehicleId,
   blockerCitizenId:proof.blockerCitizenId,gameTime:proof.gameTime,stopReason:current.stopReason||''});
  current=proof.blockerVehicleId==null?null:state.vehicles.get(proof.blockerVehicleId);
 }
 return {links,cycleVehicleIds,certainty:cycleVehicleIds?'observed_rejection_cycle_not_proven_collision':'not_proven'};
}
function setBugCaptureEnabled(enabled){
 enabled=!!enabled;
 if(enabled===bugCaptureEnabled)return;
 bugCaptureEnabled=enabled;
 // Reset immediately in both directions: no pre-toggle history can be reported.
 vehicleStopHistories=new WeakMap();parkingStopHistories=new WeakMap();parkingLastBlocks=new WeakMap();
 departureHistory=new WeakMap();departureSampleTimes=new WeakMap();runtimeErrors.length=0;
 if(state?.vehicles)for(const v of state.vehicles.values()){
  delete v.lastStoppedBarrier;delete v.lastRoadTraversalBlock;
  delete v.lastJunctionDenial;delete v.lastQueueDenial;delete v.lastJunctionExitCheck;
  // Keep the owner ID for live deadlock recovery, but discard detailed evidence on OFF.
  if(!enabled&&v.lastPhysicalBlock){delete v.lastPhysicalBlock.ownerPose;delete v.lastPhysicalBlock.distance;}
  // lastPhysicalBlock is a live traffic-safety signal for paired-deadlock recovery.
 }
 try{localStorage.setItem(BUG_CAPTURE_STORAGE_KEY,enabled?'on':'off');}catch(_){}
 if((selected?.kind==='vehicle'&&!$('inspector').classList.contains('hidden'))||selected?.kind==='citizen')renderInspector(true);
 toast(enabled?'เริ่มบันทึกหลักฐานบัคจากตอนนี้แล้วค่ะ':'ปิดบันทึกหลักฐานบัคแล้ว · ยังเอารถออกได้ตามปกติ');
}
function rememberVehicleStop(v,plan,s,blocked){
 if(!bugCaptureEnabled||!blocked||v.phase!=='driving')return;
 const g=plan.junctions.find(x=>x.clear>=s&&x.stop-s<3);
 const incoming=g?motionDirection(v.path,g.pos-1):null,lane=g?plan.lanes[g.pos-1]:null;
 const signal=g?signalColor(g.node,incoming,lane):null;
 const list=vehicleStopHistories.get(v)||[],previous=list[list.length-1];
 if(previous&&previous.reason===blocked&&previous.signal===signal&&previous.node===v.path[v.pos]&&state.time-previous.gameTime<4)return;
 const denial=v.lastJunctionDenial||null,road=v.lastRoadTraversalBlock||null,physical=v.lastPhysicalBlock||null;
 const valid=x=>x&&state.time-x.gameTime>=0&&state.time-x.gameTime<=2;
 const decision=blocked==='ไฟแดง'?{code:'red_signal'}:
   blocked==='คิวแยก'&&valid(denial)&&denial.node===g?.node?{...denial}:
   blocked==='รถคันหน้าขวาง'&&valid(road)?{...road}:
   blocked==='เว้นระยะรถ'&&valid(physical)?{...physical}:null;
 list.push({gameTime:state.time,node:v.path[v.pos],pos:v.pos,reason:blocked,
  speed:v.speed,wait:v.wait,stopDistance:s,junction:g?.node??null,signal,decision});
 if(list.length>18)list.shift();
 vehicleStopHistories.set(v,list);
}
function noteVehicleJunctionDenial(v,node,code,details={}){
 v.lastJunctionDenial=bugCaptureEnabled?{gameTime:state.time,node,code,...details}:
  {gameTime:state.time,node,code,ownerId:details.ownerId??null};
 return false;
}
function ownedRoadSpace(node,d,l,exclude){
 const key=trafficCellKey(state.vehicles.get(exclude),node,d,l),owner=state.occ.get(key),reservation=state.reservations.get(key);
 return {key,occupant:owner??null,reservationId:reservation?.id??null,
  occupantExists:owner!=null?state.vehicles.has(owner):null,
  reservationOwnerExists:reservation?.id!=null?state.vehicles.has(reservation.id):null};
}
// Only called for a player-requested tow. No city-wide logging, no automatic uploads.
function captureTowedVehicleEvidence(v){
 // Never reconstruct a report from pre-toggle data or an unobserved stop.
 if(!bugCaptureEnabled)return null;
 // Freshly observed state after enabling capture; never reconstruct earlier history.
 if(['departing','parking_out','gate_waiting'].includes(v.phase)&&!departureHistory.get(v)?.length)traceDeparture(v,'manual_departure_snapshot');
 if(!vehicleStopHistories.get(v)?.length&&!parkingStopHistories.get(v)?.length&&!departureHistory.get(v)?.length)return null;
 const plan=motionPlan(v),s=motionDistance(v,plan),pose=vehiclePosition(v),current=Number.isFinite(v.pos)?v.pos:0;
 const nextJunction=plan.junctions.find(g=>g.clear>=s);
 const direction=nextJunction?motionDirection(v.path,nextJunction.pos-1):motionDirection(v.path,current);
 const inLane=nextJunction?plan.lanes[nextJunction.pos-1]:plan.lanes[current];
 const road=v.path?.[current],nearby=[],roads=[];
 for(const other of state.vehicles.values()){
  if(other.id===v.id)continue;
  const p=vehiclePosition(other);if(!p||!pose||Math.hypot(p.x-pose.x,p.y-pose.y)>6)continue;
  nearby.push({id:other.id,phase:other.phase,trafficLayer:isAirTraffic(other)?'air':'ground',node:other.path?.[other.pos]??null,pos:other.pos,
   lane:other.lane??null,plannedLane:other.path?.length?plannedLane(other,other.pos):null,
   speed:other.speed??0,wait:other.wait??0,stopReason:other.stopReason||'',pose:p,
   recentRoute:other.path?.slice(Math.max(0,other.pos-2),other.pos+8)||[],
   lastJunctionDenial:other.lastJunctionDenial||null,lastJunctionExitCheck:other.lastJunctionExitCheck||null,
   lastQueueDenial:other.lastQueueDenial||null,lastStoppedBarrier:other.lastStoppedBarrier||null,
   lastRoadTraversalBlock:other.lastRoadTraversalBlock||null,lastPhysicalBlock:other.lastPhysicalBlock||null,
   stopHistory:vehicleStopHistories.get(other)?.slice(-10)||[],
   latestParkingBlock:parkingLastBlocks.get(other)||null,parkingStopHistory:(parkingStopHistories.get(other)||[]).slice(-4).map(x=>({
    code:x.code,gameTime:x.gameTime,lastSeenAt:x.lastSeenAt,observations:x.observations,
    blockerVehicleId:x.blockerVehicleId,blockerCitizenId:x.blockerCitizenId,forecastOnly:!!x.forecastOnly,observedPhysical:!!x.observedPhysical})),
   nextCellAdmission:other.path?.length>other.pos+1?explainRoadTraversal(other,other.pos+1):null});
  if(nearby.length>=24)break;
 }
 if(pose)for(let dx=-6;dx<=6;dx++)for(let dy=-6;dy<=6;dy++){
  const x=Math.floor(pose.x)+dx,y=Math.floor(pose.y)+dy;if(x<0||y<0||x>=W||y>=H)continue;
  const key=id(x,y),r=state.roads.get(key);if(r)roads.push({node:key,type:r.type,links:[...r.links]});
 }
 const pathAhead=v.path?.slice(current,current+12)||[],owned=[];
 for(let k=current;k<Math.min(v.path.length,current+10);k++){
  const node=v.path[k],d=motionDirection(v.path,k),lane=plan.lanes[k];
  const space=ownedRoadSpace(node,d,lane,v.id);
  owned.push({node,direction:d,lane,...space,admission:explainRoadTraversal(v,k)});
 }
 const junctionSpace=nextJunction?state.reservations.get(trafficJunctionKey(v,nextJunction.node)):null;
 const queues=nextJunction?(state.junctionQueues?.get(trafficQueueKey(v,nextJunction.node))||[]).slice(0,30).map(q=>({
  id:q.id,pos:q.pos,at:q.at,distance:q.distance,incoming:q.connector?.incoming,
  lane:q.connector?.laneIn,turn:q.connector?.turn
 })):[];
 const recent=v.lastJunctionDenial||null;
 const fresh=!!recent&&state.time-recent.gameTime>=0&&state.time-recent.gameTime<=2;
 const actualBarrier=v.lastStoppedBarrier||null;
 const lastParking=parkingLastBlocks.get(v)||null;
 const verifiedParking=!!lastParking&&state.time-lastParking.gameTime>=0&&state.time-lastParking.gameTime<=2;
 const physical=v.lastPhysicalBlock||null;
 const roadBlock=v.lastRoadTraversalBlock||null;
 const verifiedRoad=!!roadBlock&&state.time-roadBlock.gameTime>=0&&state.time-roadBlock.gameTime<=2&&actualBarrier?.reason==='รถคันหน้าขวาง';
 const verifiedPhysical=!!physical&&state.time-physical.gameTime>=0&&state.time-physical.gameTime<=2&&actualBarrier?.reason==='เว้นระยะรถ';
 const normalRed=fresh&&nextJunction?.node===recent.node&&actualBarrier?.reason==='ไฟแดง'&&recent.code==='red_signal'&&signalColor(nextJunction.node,direction,inLane)==='red';
 const departureEvents=departureHistory.get(v)||[];
 const directDeparture=[...departureEvents].reverse().find(e=>e.decision==='observed_rejection'&&state.time-e.lastSeenAt>=0&&state.time-e.lastSeenAt<=2);
 const stalledDeparture=['departing','parking_out','gate_waiting'].includes(v.phase)&&state.time-(Number.isFinite(v.lastMovedAt)?v.lastMovedAt:state.time)>=4;
 const diagnosis=verifiedParking?{certainty:'observed_rejection',code:lastParking.code,gameTime:lastParking.gameTime,proof:lastParking,
  explanation:lastParking.forecastOnly?'พบการปฏิเสธจากเส้นทางที่คาดว่าจะทับกัน ไม่ใช่หลักฐานว่าตัวถังรถชนกันจริง':
   'บันทึกตรงจุดที่ลานจอดหรือทางออกปฏิเสธการเคลื่อนที่จริง; โปรดดู blockerVehicleId และ parkingBlockChain'}:
 directDeparture?{certainty:'observed_rejection',code:directDeparture.code,gameTime:directDeparture.lastSeenAt,
  proof:directDeparture,explanation:'บันทึกจากการปฏิเสธรถจริงระหว่างออกจากอาคาร'}:
 normalRed?{certainty:'observed_signal',code:'red_signal',gameTime:recent.gameTime,proof:recent,
  explanation:'ขณะกดเอารถออกไฟแดงจริง แต่ข้อมูลนี้ยังไม่พิสูจน์ว่าการรอนานก่อนหน้านั้นปกติ'}:
 fresh&&nextJunction?.node===recent.node&&actualBarrier?.reason==='คิวแยก'&&recent.code!=='red_signal'?{
  certainty:'observed_rejection',code:recent.code,gameTime:recent.gameTime,
  proof:recent,explanation:'บันทึกจากเงื่อนไขที่ปฏิเสธรถจริงในรอบคำนวณล่าสุด'
 }:verifiedRoad?{
  certainty:'observed_rejection',code:'road_traversal_unavailable',gameTime:roadBlock.gameTime,
  proof:roadBlock,explanation:'การเคลื่อนที่ถูกปฏิเสธที่ช่องถนนถัดไปในรอบคำนวณจริง'
 }:verifiedPhysical?{
  certainty:'observed_rejection',code:'physical_body_blocked',gameTime:physical.gameTime,
  proof:physical,explanation:'พบรถคันที่ตรวจตัวถังแล้วขวางการเคลื่อนที่จริง'
 }:{
  certainty:'not_proven',code:stalledDeparture?'departure_unexplained':'insufficient_direct_trace',
  explanation:stalledDeparture?'รถไม่ออกจากอาคารจริง แต่ยังไม่มีหลักฐานยืนยันว่าเงื่อนไขไหนปฏิเสธ':'ไม่พบหลักฐานการปฏิเสธล่าสุดที่สัมพันธ์กับทางแยกนี้ ไม่สรุปสาเหตุจากภาพหรือข้อความหยุด'
 };
 const report={schemaVersion:1,kind:'manual_tow_only',capturedAt:new Date().toISOString(),
  build:document.documentElement?.dataset?.uiVersion||'unknown',city:state.city,gameTime:state.time,
  paused:state.speed===0,gameSpeed:state.speed,roadVersion:state.version,
  vehicle:{id:v.id,phase:v.phase,trafficLayer:isAirTraffic(v)?'air':'ground',node:road,pos:v.pos,progress:v.progress,speed:v.speed,wait:v.wait,
   stopReason:v.stopReason||'',lane:v.lane,plannedLane:plan.lanes[current],
   pathAhead,routeLength:v.path.length,pose,tech:v.vehicleTech||null,fromId:v.fromId??null,toId:v.toId??null,
   junctionPasses:(v.junctionPasses||[]).map(p=>({...p})),motionDistance:s,
   nextJunction:nextJunction?{node:nextJunction.node,pos:nextJunction.pos,entry:nextJunction.entry,stop:nextJunction.stop,clear:nextJunction.clear,
    direction,lane:inLane,signal:signalColor(nextJunction.node,direction,inLane)}:null},
  diagnosis,lastStoppedBarrier:actualBarrier,
  lastJunctionDenial:recent,lastQueueDenial:v.lastQueueDenial||null,latestRoadBlock:roadBlock,latestPhysicalBlock:v.lastPhysicalBlock||null,
  junctionLease:junctionSpace?JSON.parse(JSON.stringify(junctionSpace)):null,
  roadSpace:owned,queueAtClick:queues,stopHistory:vehicleStopHistories.get(v)||[],
  departureDiagnostics:{snapshot:['departing','parking_out','gate_waiting'].includes(v.phase)?departureSnapshot(v):null,
   history:departureEvents.slice(-24),firstRoadAdmission:v.path?.length>1?explainRoadTraversal(v,0):null},
  parkingDiagnostics:{latest:lastParking,history:parkingStopHistories.get(v)?.slice(-18)||[],blockChain:parkingBlockChain(v),
   fromBuilding:v.fromId??null,lotBuilding:v.lotBuilding??null,lotDistance:v.lotDistance??null,lotReady:!!v.lotReady,lotPath:v.lotPath||null,
   mergeCommitted:!!v.mergeCommitted,mergeEscapeId:v.mergeEscapeId??null,grandCrossing:v.grandCrossing||null},
  nearbyVehicles:nearby,nearbyRoads:roads, runtimeErrors:runtimeErrors.slice(-5),
  evidenceNotes:['observed_signal หมายถึงเห็นไฟแดงขณะรายงาน ไม่ได้ยืนยันว่ารอปกติตลอดช่วง','admission.blockers บอกข้อที่ทำให้ช่องถนนไม่ผ่าน รวมถึงจำนวนรถในทิศเดียวกัน','stopHistory และข้อมูลรถข้างเคียงเป็นรอบการตัดสินใจที่เก็บไว้ในเครื่อง ไม่ได้ส่งอัตโนมัติ','queueAtClick เป็นข้อมูล ณ เวลากดปุ่ม ไม่ใช่หลักฐานว่าคิวในเฟรมก่อนหน้าเหมือนกัน','parkingDiagnostics.history บันทึกเฉพาะการถูกปฏิเสธหลังเปิดสวิตช์ ไม่ได้ส่งข้อมูลอัตโนมัติ','forecastOnly เป็นเพียงการตรวจเส้นทางล่วงหน้า ไม่ใช่การชนจริง','blockChain.cycleVehicleIds คือวงจรของเงื่อนไขการปฏิเสธ ไม่ได้พิสูจน์ว่ารถชนกัน']};
 // Backend accepts schemaVersion 1 and limits each report to 170,000 JSON characters.
 // Compact secondary context only on manual submission; never drop primary blocker proof.
 const maxPayloadChars=165000,measure=()=>JSON.stringify(report).length;
 if(measure()>maxPayloadChars){
  report.evidenceTruncated=['nearbyStopHistory'];
  for(const car of report.nearbyVehicles){car.stopHistory=(car.stopHistory||[]).slice(-3);
   car.parkingStopHistory=(car.parkingStopHistory||[]).slice(-2);}
 }
 if(measure()>maxPayloadChars){
  report.evidenceTruncated.push('nearbyCarsAndRoadTiles');
  report.nearbyVehicles=report.nearbyVehicles.slice(0,10);
  report.nearbyRoads=report.nearbyRoads.slice(0,50);
  report.parkingDiagnostics.history=report.parkingDiagnostics.history.slice(-10);
 }
 if(measure()>maxPayloadChars){
  report.evidenceTruncated.push('secondaryContext');
  report.nearbyVehicles=report.nearbyVehicles.slice(0,5);
  report.nearbyRoads=[];report.roadSpace=report.roadSpace.slice(0,3);
  report.queueAtClick=[];report.vehicle.junctionPasses=report.vehicle.junctionPasses.slice(-6);
  report.parkingDiagnostics.history=report.parkingDiagnostics.history.slice(-5);
 }
 if(measure()>maxPayloadChars){report.evidenceTruncated??=[];report.evidenceTruncated.push('departureTraceHistory');
  report.departureDiagnostics.history=report.departureDiagnostics.history.slice(-4);
  report.nearbyVehicles=[];report.nearbyRoads=[];report.runtimeErrors=[];}
 return report;
}
function canTowVehicle(v){return !!v&&(v.phase==='stuck'||v.departureNoRoute||v.wait>=48);}
function towVehicle(id,incidentForce=false,playerForce=false){
 const v=state.vehicles.get(id);if(!v||(!incidentForce&&!playerForce&&!canTowVehicle(v)))return false;
 if(incidentForce){
  grandSignalRelease(v);
  for(const b of state.buildings.values())if(b.grandSignal?.holder===id)b.grandSignal.holder=null;
  for(const other of state.vehicles.values())if(other.id!==id){
   if(other.mergeEscapeId===id)other.mergeEscapeId=null;
   if(other.parkingEscapeFor===id)other.parkingEscapeFor=null;
   if(Array.isArray(other.mergeAdmitted))other.mergeAdmitted=other.mergeAdmitted.filter(x=>x!==id);
  }
 }
 const c=state.citizens.get(v.citizenId);cancelVehicle(v);
 if(incidentForce){
  // Remove only dead or self-owned occupancy/leases left by the incident.
  for(const [key,ownerId]of state.occ)if(ownerId===id||!state.vehicles.has(ownerId))state.occ.delete(key);
  for(const [key,claim]of state.reservations){
   if(claim.passes){claim.passes=claim.passes.filter(p=>p.id!==id&&state.vehicles.has(p.id));
    if(!claim.passes.length)state.reservations.delete(key);
    else{claim.id=claim.passes[0].id;claim.until=Math.max(...claim.passes.map(p=>p.until||0));}
   }else if(claim.id===id||!state.vehicles.has(claim.id))state.reservations.delete(key);
  }
 }
 if(c){if(c.tourist){touristActivityResult(c,c.itinerary[v.tourIndex],'cancelled');if(v.kind==='leisure')touristTrafficFailure(c,v,c.itinerary[v.tourIndex]);tourismLedger().departures++;removeCitizen(c);}else if(!c.resident){removeCitizen(c);}else{const origin=state.buildings.get(c.homeId);
  for(const b of state.buildings.values()){b.parked.delete(c.id);b.visitors.delete(c.id);freeParkingSpace(b,c.id);}if(origin){origin.parked.add(c.id);parkingSpace(origin,c.id,true);if(CATALOG[origin.key].service)origin.visitors.add(c.id);c.locationId=origin.id;c.location=CATALOG[origin.key].kind;}else{c.locationId=null;c.location='home';}
  c.state='ยกเลิกเที่ยวเดินทาง · อยู่'+(origin?CATALOG[origin.key].name:'ที่พัก');c.problem='รถถูกลากออก เที่ยวเดินทางไม่สำเร็จ';c.pending=null;c.queued=null;c.history.push(timeText(state.time)+' ยกเลิกเที่ยวเดินทาง · ลากรถออก');c.history=c.history.slice(-12);resumeCancelledLife(c,v,'รถถูกลากออก เที่ยวเดินทางไม่สำเร็จ');
 }}
 if(follow===id)follow=null;if(enginePerf.enabled)enginePerf.towedVehicles++;return true;
}
function vehicleRecoveryActions(v){if(!v)return '';const incident=incidentForVehicle.get(v.id);return (incident?row('⚠️ เหตุจราจร','ต้นเหตุ '+incident.vehicles.length+' คัน · หยุด '+Math.round(incident.stalled)+' นาที')+action('🚨 ดูเหตุการณ์','incident-resolve',v.id):'')+row('เหตุผลที่หยุด',escapeSaveText(v.stopReason||(['departing','gate_waiting'].includes(v.phase)?'รอออกเดินทาง':'กำลังเดินทาง')))+(v.phase==='stuck'||v.departureNoRoute?action('ลองหาเส้นทางใหม่','reroute',v.id):'') +action(bugCaptureEnabled?'เอารถออก · ส่งรายงานบัค':'เอารถออก','tow',v.id);}
function immigration(){if(mayorEffect('populationBlock'))return;if(computeStats().happy<TOURISM.residentHappiness)return;let n=0;for(const b of state.buildings.values()){const t=CATALOG[b.key];if(!t.residents||!b.access.length||b.failedRouteVersion===state.version)continue;const free=Math.max(0,t.residents-b.residents.size-b.reservedResidents-homeImmigrationLocks(b));for(let k=0;k<free&&n<16;k++){const c=newCitizen(b);const gates=[...state.gates].sort((a,z)=>distance(a,id(b.x,b.y))-distance(z,id(b.x,b.y)));let success=false;for(const gate of gates)if(createTrip(c,'moveIn',null,b.id,gate,null,state.time+1440)){success=true;n++;break;}if(!success){state.citizens.delete(c.id);b.failedRouteVersion=state.version;break;}}if(n>=16)break;}}
function junctionConnector(v,pos){
 const plan=motionPlan(v),g=plan.junctions.find(g=>g.pos===pos);if(!g)return null;
 if(g.connector)return g.connector;
 const samples=[],start=Math.max(0,g.entry-.35),end=Math.min(plan.total,g.clear+.35),n=Math.max(2,Math.ceil((end-start)/.12));
 for(let k=0;k<=n;k++)samples.push(positionOnMotion(plan,start+(end-start)*k/n));
 return g.connector={samples,node:g.node,incoming:motionDirection(v.path,pos-1),outgoing:motionDirection(v.path,pos),laneIn:plan.lanes[pos-1],laneOut:plan.lanes[Math.min(pos+1,plan.lanes.length-1)],turn:(motionDirection(v.path,pos)-motionDirection(v.path,pos-1)+4)%4,conflicts:new WeakMap()};
}
function pointSegmentDistance(p,a,b){const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);}
function segmentsNear(a,b,c,d){
 const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return true;
 return Math.min(pointSegmentDistance(a,c,d),pointSegmentDistance(b,c,d),pointSegmentDistance(c,a,b),pointSegmentDistance(d,a,b))<.4;
}
function connectorsConflict(a,b){
 if(!a||!b)return true;if(a.conflicts.has(b))return a.conflicts.get(b);
 let conflict=false;
 for(let i=1;i<a.samples.length&&!conflict;i++)for(let j=1;j<b.samples.length;j++){const p=a.samples[i-1],q=a.samples[i],r=b.samples[j-1],s=b.samples[j];if(Math.max(p.x,q.x)+.4<Math.min(r.x,s.x)||Math.max(r.x,s.x)+.4<Math.min(p.x,q.x)||Math.max(p.y,q.y)+.4<Math.min(r.y,s.y)||Math.max(r.y,s.y)+.4<Math.min(p.y,q.y))continue;if(segmentsNear(p,q,r,s)){conflict=true;break;}}
 a.conflicts.set(b,conflict);b.conflicts.set(a,conflict);return conflict;
}
const vehicleReservationKeys=new WeakMap();
function clearVehicleReservations(v){
 const tracked=vehicleReservationKeys.get(v);
 if(tracked){
  for(const key of tracked){
   const r=state.reservations.get(key);
   if(!r)continue;
   if(r.passes){
    let kept=0,maxUntil=0;
    for(let i=0;i<r.passes.length;i++){
     const p=r.passes[i];
     if(p.id!==v.id){r.passes[kept++]=p;if(p.until>maxUntil)maxUntil=p.until;}
    }
    r.passes.length=kept;
    if(!kept)state.reservations.delete(key);
    else{r.id=r.passes[0].id;r.until=maxUntil;}
   }else if(r.id===v.id)state.reservations.delete(key);
  }
  tracked.clear();
  return;
 }
 for(const [key,r]of state.reservations){if(r.passes){r.passes=r.passes.filter(p=>p.id!==v.id);if(!r.passes.length)state.reservations.delete(key);else{r.id=r.passes[0].id;r.until=Math.max(...r.passes.map(p=>p.until));}}else if(r.id===v.id)state.reservations.delete(key);}
 vehicleReservationKeys.set(v,new Set());
}
let junctionQueueMembership=new WeakMap();
const junctionRangeMemo=new WeakMap();
function junctionApproachRange(plan,s){
 const list=plan.junctions,n=list.length;
 if(n<8||!Number.isFinite(s))return [0,n];
 let monotone=junctionRangeMemo.get(plan);
 if(monotone===undefined){
  monotone=true;
  for(let i=0;i<n;i++)if(!Number.isFinite(list[i].entry)||!Number.isFinite(list[i].stop)||i&&(list[i-1].entry>list[i].entry||list[i-1].stop>list[i].stop)){monotone=false;break;}
  junctionRangeMemo.set(plan,monotone);
 }
 if(!monotone)return [0,n];
 let lo=0,hi=n;
 while(lo<hi){const m=(lo+hi)>>1;if(s>=list[m].entry)lo=m+1;else hi=m;}
 const first=lo;hi=n;
 while(lo<hi){const m=(lo+hi)>>1;if(list[m].stop-s>2.5)hi=m;else lo=m+1;}
 return [first,lo];
}
function prepareJunctionQueues(){
 state.junctionQueues=new Map();junctionQueueMembership=new WeakMap();
 for(const v of state.vehicles.values())if(v.phase==='driving'&&v.path?.length)queueVehicleApproaches(v);
}
function removeVehicleApproaches(v,pos=null){
 const entries=junctionQueueMembership.get(v);if(!entries)return;
 let keep=null;
 for(const entry of entries){
  const {key,request}=entry;
  if(pos!=null&&request.pos!==pos){(keep??=[]).push(entry);continue;}
  const queue=state.junctionQueues?.get(key),index=queue?.indexOf(request)??-1;
  if(index>=0){queue.splice(index,1);queue._index=null;if(!queue.length)state.junctionQueues.delete(key);}
 }
 if(keep)junctionQueueMembership.set(v,keep);else junctionQueueMembership.delete(v);
}
function queueVehicleApproaches(v){
 removeVehicleApproaches(v);
 if(state.vehicles.get(v.id)!==v||v.phase!=='driving'||!v.path?.length||coreRoadOwned(v))return;
 const plan=motionPlan(v);
 v.junctionQueueSince??={};
 // Plans without junctions still retire old waiting ages.
 if(!plan.junctions.length){for(const key of Object.keys(v.junctionQueueSince))delete v.junctionQueueSince[key];return;}
 const s=motionDistance(v,plan);let activeKeys=null,entries=null;
 const [first,last]=junctionApproachRange(plan,s);
 for(let i=first;i<last;i++){const g=plan.junctions[i];
  if(s>=g.entry||g.stop-s>2.5||ownsJunctionPass(v,g.pos))continue;
  const sinceKey=g.pos+':'+g.node;(activeKeys??=new Set()).add(sinceKey);
  if(v.junctionQueueSince[sinceKey]==null)v.junctionQueueSince[sinceKey]=state.time;
  if(!isAirTraffic(v)&&signalRequired(g.node)&&!signalAllows(g.node,motionDirection(v.path,g.pos-1)))continue;
  const key=trafficQueueKey(v,g.node),request={id:v.id,pos:g.pos,path:v.path,
   at:v.junctionQueueSince[sinceKey],distance:g.stop-s,connector:junctionConnector(v,g.pos)};
  let queue=state.junctionQueues.get(key);if(!queue)state.junctionQueues.set(key,queue=[]);
  queue.push(request);queue._index=null;(entries??=[]).push({key,request});
 }
 for(const key of Object.keys(v.junctionQueueSince))if(!activeKeys?.has(key))delete v.junctionQueueSince[key];
 if(entries)junctionQueueMembership.set(v,entries);
}
function junctionPriority(request,node){
 if(isLargeRoadBend(node))return -1; // First-arrived receives priority at an unsigned bend.
 const c=request.connector;let priority=c.turn===2?2:c.turn===1?1:0;
 // A movement that has waited a full signal cycle joins the oldest-first tier.
 // Long waits become first-come-first-served, but never override a red light.
  return state.time-request.at>=Math.min(signalCycle(node),18)?-1:priority;
}
// v4.4.2: one lane-head index per queue per simulation step, not per vehicle.
function queueIndex(queue){
 if(queue._index)return queue._index;
 const lanes=new Map(),byId=new Map();
 for(const q of queue){
  const key=q.connector.incoming+':'+q.connector.laneIn;
  let lane=lanes.get(key);if(!lane)lanes.set(key,lane=new Map());
  lane.set(q.id,Math.min(lane.get(q.id)??Infinity,q.distance));
  const idKey=q.id+':'+q.pos;if(!byId.has(idKey))byId.set(idKey,q);
 }
 const fronts=new Map();
 for(const [key,lane]of lanes){
  let first=null,second=null;
  for(const [id,distance]of lane){
   const item={id,distance};
   if(!first||distance<first.distance){second=first;first=item;}
   else if(!second||distance<second.distance)second=item;
  }
  fronts.set(key,{first,second});
 }
 return queue._index={fronts,byId};
}
// Followers inherit their lane-head ordering; only eligible vehicles need
// repeated live exit and conflict checks. Turning cars retain own movement rights.
function queueHeadBlocker(v,pos,connector){
 const queue=state.junctionQueues?.get(trafficQueueKey(v,v.path[pos]));if(!queue)return null;
 const {fronts,byId}=queueIndex(queue),own=byId.get(v.id+':'+pos);
 if(!own)return null;
 const heads=fronts.get(connector.incoming+':'+connector.laneIn);
 const front=heads?.first?.id===v.id?heads.second:heads?.first;
 return front&&front.distance<own.distance-.01?front:null;
}
function queuedBehindLeader(v,pos,connector){return !!queueHeadBlocker(v,pos,connector);}
// A clear exit does not mean an approach can advance. Only a rival which can
// reach entry NOW may hold up another movement; its waiting age is never reset.
function junctionQueueMobility(car,pos){
 if(!trafficSpatial)return {ready:true};
 if(car.phase!=='driving'||!car.path?.length)return {ready:false,ownerId:null};
 const plan=motionPlan(car),distance=motionDistance(car,plan),guard=plan.junctions.find(g=>g.pos===pos);
 if(!guard||distance>=guard.entry)return {ready:false,ownerId:null};
 // A car registered at two nearby junctions must first clear or acquire the
 // earlier one. Its downstream request cannot outrank a car which can enter.
 if(plan.junctions.some(g=>g.pos<pos&&distance<g.clear&&!ownsJunctionPass(car,g.pos)))
  return {ready:false,ownerId:null};
 const memo=(trafficSpatial.queueMobility??=new WeakMap()).get(car);
 const cached=memo&&memo.epoch===trafficSpatial.epoch&&memo.plan===plan&&memo.path===car.path&&
   memo.pos===pos&&memo.distance===distance?memo.result:null;
 const entry=Math.min(plan.total,guard.entry+.001),probe=Math.max(.12,entry-distance);
 let result=cached;
 if(!result){
  const savedBlock=car.lastPhysicalBlock;
  try{
   const limit=physicalTrafficLimit(car,plan,distance,probe);
   result={ready:limit>=entry-1e-6,ownerId:car.lastPhysicalBlock?.ownerId??null,limit,entry,distance};
  }finally{
   // Arbitration is a read-only probe, not this car's actual movement decision.
   car.lastPhysicalBlock=savedBlock;
  }
  trafficSpatial.queueMobility.set(car,{epoch:trafficSpatial.epoch,plan,path:car.path,pos,distance,result});
 }
 // Road claims can change without a spatial update. Cache physical geometry
 // only; every eligibility attempt must recheck the current approach claims.
 if(result.ready)for(let k=car.pos+1;k<=pos;k++){
  if(plan.nodes[k]-TRAFFIC_RULES.vehicleHalfLength*2-.08>entry)break;
  if(!roadTraversalAvailable(car,k))return {...result,ready:false,ownerId:roadWaitOwner(car,k)};
 }
 return result;
}
function noteQueueDenial(v,details){
 v.lastQueueDenial={gameTime:state.time,...details};return false;
}
function queueAllows(v,pos,connector,precheckedExit=null){
 v.lastQueueDenial=null;
 const node=v.path[pos],queue=state.junctionQueues?.get(trafficQueueKey(v,node));if(!queue)return true;
 const {fronts,byId}=queueIndex(queue),own=byId.get(v.id+':'+pos);
 if(!own)return true;
 const eligible=q=>{
  const car=state.vehicles.get(q.id),heads=fronts.get(q.connector.incoming+':'+q.connector.laneIn);
  const front=heads.first?.id===q.id?heads.second:heads.first;
  return car&&car.phase==='driving'&&car.path===q.path&&!ownsJunctionPass(car,q.pos)&&(!signalRequired(node)||isAirTraffic(car)||signalAllows(node,q.connector.incoming,q.connector.laneIn))&&
   (q.id===v.id&&precheckedExit!==null?precheckedExit:junctionExitAvailable(car,q.pos))&&
   !(front&&front.distance<q.distance-.01);
 };
 if(!eligible(own)){const head=queueHeadBlocker(v,pos,connector);return noteQueueDenial(v,{code:'self_not_eligible',headId:head?.id??null,blockerId:head?.id??null,ownDistance:own.distance});}
 const priority=junctionPriority(own,node);
 for(const other of queue){
  if(other.id===v.id||!eligible(other)||!connectorsConflict(connector,other.connector))continue;
  const p=junctionPriority(other,node);
  if(p<priority||p===priority&&(other.at<own.at||other.at===own.at&&
   (other.distance<own.distance-.01||Math.abs(other.distance-own.distance)<.01&&other.id<v.id))){
   const rival=state.vehicles.get(other.id);
   if(!junctionQueueMobility(rival,other.pos).ready)continue;
   return noteQueueDenial(v,{code:'other_vehicle_priority',blockerId:other.id,blockerPriority:p,ownPriority:priority,blockerDistance:other.distance,ownDistance:own.distance});
  }
 }
 return true;
}
function signalRequired(node){return junction(node)>=3;}
function junctionExitAvailable(v,pos){
 for(const key of junctionClaimKeys(v,pos))if(!canHoldRoadCell(v,key)){
  if(bugCaptureEnabled)v.lastJunctionExitCheck={gameTime:state.time,code:'exit_cell_held',key,occupant:state.occ.get(key)??null,reservationId:state.reservations.get(key)?.id??null};
  return false;
 }
 for(let k=pos;k<=Math.min(v.path.length-1,pos+TRAFFIC_RULES.maxIntersectionLookahead);k++){
  // The next signalized junction controls its own red light and exit queue.
  // Do not make entry into this junction depend on a downstream green light.
  if(k>pos&&trafficConflictNode(v.path[k]))break;
  if(!roadTraversalAvailable(v,k)){if(bugCaptureEnabled){const node=v.path[k],d=motionDirection(v.path,k),lane=plannedLane(v,k);v.lastJunctionExitCheck={gameTime:state.time,code:'road_space_unavailable',node,direction:d,lane,space:ownedRoadSpace(node,d,lane,v.id),admission:explainRoadTraversal(v,k)};}return false;}
 }
 // A free logical lane is not enough: protect the vehicle's rear until
 // it clears the junction, but DO NOT require a long empty downstream road.
 // Normal physicalTrafficLimit takes over after admission and safely meters
 // the following distance to cars farther down the outbound lane.
 if(trafficSpatial){
  const plan=motionPlan(v),junctionTurn=plan.junctions.find(g=>g.pos===pos);
  if(junctionTurn){
   for(const beyond of [.12,.35]){
    const pose=positionOnMotion(plan,Math.min(plan.total,junctionTurn.clear+beyond));
    const ix=Math.floor(pose.x/2),iy=Math.floor(pose.y/2),prefix=trafficSpatialPrefix(v);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
     for(const other of trafficSpatial.cells.get(prefix+(ix+dx)+':'+(iy+dy))?.values()||[])
      if(other.id!==v.id&&sameTrafficLayer(v,state.vehicles.get(other.id))&&Math.hypot(other.pose.x-pose.x,other.pose.y-pose.y)<.8&&capsulesOverlap(pose,other.pose)){if(bugCaptureEnabled)v.lastJunctionExitCheck={gameTime:state.time,code:'physical_exit_collision',ownerId:other.id,ownerPose:other.pose,ownerPhase:state.vehicles.get(other.id)?.phase??null};return false;}
   }
  }
 }
 if(bugCaptureEnabled)v.lastJunctionExitCheck={gameTime:state.time,code:'exit_clear'};return true;
}
// Retry only stalled green admissions; never scan the city or discard a live owner's claim.
const junctionClaimRetries=new WeakMap();
function recoverOrphanJunctionClaims(v,node){
 const last=junctionClaimRetries.get(v);
 if(last&&last.node===node&&last.version===state.version&&state.time>=last.at&&state.time-last.at<.5)return false;
 junctionClaimRetries.set(v,{node,version:state.version,at:state.time});
 let changed=false;
 for(let d=0;d<4;d++)for(let lane=0;lane<4;lane++){
  const key=occKey(node,d,lane),owner=state.occ.get(key),claim=state.reservations.get(key);
  if(owner!=null&&!state.vehicles.has(owner)){state.occ.delete(key);changed=true;}
  if(claim&&!state.vehicles.has(claim.id)){state.reservations.delete(key);changed=true;}
 }
 return changed;
}
// Only track owners identified by an actual conflicting green approach.
let junctionTowState=null,junctionTowClock=0;
const junctionTowCandidates=new Map();
const junctionTowDenials=new WeakMap();
const junctionTowLog=[];
function watchJunctionTow(v,owner,pos,node,approachPos){
 if(junctionTowState!==state||!trafficSpatial||isAirTraffic(v)||isAirTraffic(owner))return;
 const plan=motionPlan(v),distance=motionDistance(v,plan),guard=plan.junctions.find(g=>g.pos===approachPos);
 if(!guard||distance<guard.stop-.35||distance>guard.entry)return;
 if(!signalAllows(node,motionDirection(v.path,guard.pos-1),plannedLane(v,guard.pos-1)))return;
 const denial=junctionTowDenials.get(v);
 if(denial)Object.assign(denial,{owner,node,clock:junctionTowClock});
 else junctionTowDenials.set(v,{owner,node,clock:junctionTowClock});
 const current=junctionTowCandidates.get(owner.id);
 if(current?.owner===owner&&current.pos===pos&&current.node===node){current.seen=junctionTowClock;return;}
 if(junctionTowCandidates.size<64)junctionTowCandidates.set(owner.id,{owner,pos,node,seen:junctionTowClock,next:junctionTowClock});
}
function processJunctionTows(simDt){
 if(!(simDt>0))return;
 const count=Math.min(4,junctionTowCandidates.size);
 for(let i=0;i<count;i++){
  const [id,candidate]=junctionTowCandidates.entries().next().value;
  junctionTowCandidates.delete(id);
  const {owner,pos,node}=candidate;
  if(state.vehicles.get(id)!==owner||owner.phase!=='driving'||owner.path[pos]!==node||!ownsJunctionPass(owner,pos)||junctionTowClock-candidate.seen>20)continue;
  const plan=motionPlan(owner),guard=plan.junctions.find(g=>g.pos===pos),distance=motionDistance(owner,plan);
  if(!guard||distance<guard.entry||distance>=guard.clear)continue;
  junctionTowCandidates.set(id,candidate);
  if(candidate.plan!==plan||candidate.distance!==distance||owner.speed>1e-7){
   Object.assign(candidate,{plan,distance,still:junctionTowClock,open:null,cycle:null});
   continue;
  }
  if(junctionTowClock<candidate.next||junctionTowClock-candidate.still<7)continue;
  candidate.next=junctionTowClock+.5;
  const block=owner.lastPhysicalBlock,peer=state.vehicles.get(block?.ownerId),back=peer?.lastPhysicalBlock;
  const denial=peer&&junctionTowDenials.get(peer);
  const mixed=denial?.owner===owner&&denial.node===node&&denial.clock===junctionTowClock;
  const physical=back?.ownerId===id&&back.reason==='physical_capsule_overlap'&&state.time-back.gameTime>=0&&state.time-back.gameTime<=1;
  const reciprocal=peer?.phase==='driving'&&peer.speed<=1e-7&&peer.lastMovedAt!==state.time&&
   block?.reason==='physical_capsule_overlap'&&state.time-block.gameTime>=0&&state.time-block.gameTime<=1&&
   (physical||(mixed&&block.distance>=distance&&block.distance-distance<=.15));
  const clearDistance=Math.min(plan.total,guard.clear)-distance;
  const previousExit=owner.lastJunctionExitCheck;
  const open=clearDistance>0&&guard.clear<=plan.total&&junctionExitAvailable(owner,pos)&&computePhysicalTrafficLimit(owner,plan,distance,clearDistance+.001)>=guard.clear;
  owner.lastPhysicalBlock=block;
  owner.lastJunctionExitCheck=previousExit;
  candidate.open=open?(candidate.open??junctionTowClock):null;
  candidate.cycle=reciprocal&&candidate.peer===peer?(candidate.cycle??junctionTowClock):reciprocal?junctionTowClock:null;
  candidate.peer=reciprocal?peer:null;
  const clearStall=candidate.open!==null&&junctionTowClock-candidate.open>=3&&junctionTowClock-candidate.still>=10;
  const deadlock=candidate.cycle!==null&&junctionTowClock-candidate.cycle>=3&&junctionTowClock-candidate.still>=20;
  if(junctionTowClock-candidate.seen>1||(!clearStall&&!deadlock))continue;
  if(respawnVehicle(owner,'junction_stall')||towVehicle(id,false,true)){
   junctionTowCandidates.delete(id);
   junctionTowLog.push({id,node,time:state.time,reason:clearStall?'clear_exit_stall':mixed?'physical_lease_deadlock':'reciprocal_deadlock'});
   if(junctionTowLog.length>20)junctionTowLog.shift();
  }
  break;
 }
}
function intersectionAllowed(v,pos,ignoreSignal=false){
 v.lastJunctionDenial=null;v.lastQueueDenial=null;
 if(ownsJunctionPass(v,pos))return true;const i=v.path[pos];if(!trafficConflictNode(i))return true;
 const entering=motionDirection(v.path,pos-1),lane=plannedLane(v,pos-1);if(!isAirTraffic(v)&&signalRequired(i)&&!ignoreSignal&&!signalAllows(i,entering,lane))return noteVehicleJunctionDenial(v,i,'red_signal',{incoming:entering,lane,signal:signalColor(i,entering,lane)});
 const connector=junctionConnector(v,pos),lock=state.reservations.get(trafficJunctionKey(v,i));
 for(const pass of lock?.passes|| (lock?[lock]:[])){if(pass.id!==v.id){const other=state.vehicles.get(pass.id);if(other&&connectorsConflict(connector,junctionConnector(other,pass.pos??other.pos))){if(!ignoreSignal)watchJunctionTow(v,other,pass.pos??other.pos,i,pos);return noteVehicleJunctionDenial(v,i,'conflicting_junction_lease',{ownerId:pass.id,ownerPhase:other.phase,ownerPos:pass.pos??other.pos,ownerStopReason:other.stopReason||''});}}}
 // Exit clearance is dynamic: check on EVERY admission attempt, never cache
 // across simulation steps. Reuse this read-only result within this attempt.
 // A queued follower cannot pass the head of its lane. Avoid the expensive
 // downstream exit scan until its turn without weakening collision checks.
 // Keep the lane-head index live instead of bypassing arbitration after red.
 const head=!ignoreSignal?queueHeadBlocker(v,pos,connector):null;
 if(head)return noteVehicleJunctionDenial(v,i,'queued_behind_head',{ownerId:head.id,headVehicleId:head.id});
 let exitAvailable=junctionExitAvailable(v,pos);
 if(!exitAvailable&&(v.wait||0)>=.8&&recoverOrphanJunctionClaims(v,i))exitAvailable=junctionExitAvailable(v,pos);
 if(!exitAvailable)return noteVehicleJunctionDenial(v,i,'junction_exit_blocked',{exitCheck:v.lastJunctionExitCheck||null});
 if(!ignoreSignal&&!queueAllows(v,pos,connector,true))return noteVehicleJunctionDenial(v,i,'queue_arbitration_denied',
  {ownerId:v.lastQueueDenial?.blockerId??null,denial:bugCaptureEnabled?v.lastQueueDenial:null});
 v.lastJunctionDenial=null;return true;
}
function ownsJunctionPass(v,pos){return v.junctionPasses?.some(p=>p.pos===pos&&p.node===v.path[pos]);}
function junctionClaimKeys(v,pos){
 const keys=[roadCellKey(v,pos)];
 if(pos+1<v.path.length&&!trafficConflictNode(v.path[pos+1]))keys.push(roadCellKey(v,pos+1));
 return keys;
}
function reserveIntersection(v,pos){
 const node=v.path[pos];if(!trafficConflictNode(node))return true;
 const renew=ownsJunctionPass(v,pos),keys=junctionClaimKeys(v,pos);
 if(!renew){
  const plan=motionPlan(v),g=plan.junctions.find(g=>g.pos===pos);
  if(!g||!intersectionAllowed(v,pos,motionDistance(v,plan)>g.entry+1e-6))return false;
  const blockedKey=keys.find(key=>!canHoldRoadCell(v,key));
  if(blockedKey!=null){
   const claim=state.reservations.get(blockedKey),owner=state.occ.get(blockedKey);
   return noteVehicleJunctionDenial(v,node,'junction_claim_unavailable',
    {ownerId:claim&&claim.id!==v.id?claim.id:owner!=null&&owner!==v.id?owner:null,claimKey:blockedKey});
  }
 }
 let tracked=vehicleReservationKeys.get(v);
 if(!tracked&&!v.junctionPasses?.length){tracked=new Set();vehicleReservationKeys.set(v,tracked);}
 const key=trafficJunctionKey(v,node),old=state.reservations.get(key);
 const lock=old?.passes?old:{passes:old?[{...old}]:[]};
 const until=state.time+30,pass=lock.passes.find(p=>p.id===v.id);
 if(pass)Object.assign(pass,{pos,until});else lock.passes.push({id:v.id,pos,until});
 if(!renew)(v.junctionPasses??=[]).push({pos,node});
 let maxUntil=0;for(let i=0;i<lock.passes.length;i++)if(lock.passes[i].until>maxUntil)maxUntil=lock.passes[i].until;
 lock.id=lock.passes[0].id;lock.until=maxUntil;
 state.reservations.set(key,lock);
 if(tracked)tracked.add(key);
 // Legacy leases may overlap: renew only our own/free cells, never steal another owner.
 for(const cell of keys)if(canHoldRoadCell(v,cell)){state.reservations.set(cell,{id:v.id,until});if(tracked)tracked.add(cell);}
 removeVehicleApproaches(v,pos);v.committedJunction=node;return true;
}
function refreshMotionReservations(v,plan,s,previousDistance=s){
 if(!v.junctionPasses?.length)return;
  const active=v.junctionPasses.filter(p=>{
   const g=plan.junctions.find(g=>g.pos===p.pos&&g.node===p.node);
   if(!g)return false;
   if(s>=g.clear){
    if(previousDistance<g.clear&&!isAirTraffic(v)){
     const st=state.signals.get(p.node);
     if(st?.mode==='smart'&&st.smartPhase==='green'&&st.smartBatch&&
        st.smartIncoming?.[st.smartSlot]===motionDirection(v.path,p.pos-1)){
      st.smartBatch.passed++;st.smartBatch.lastPass=state.time;
     }
    }
    return false;
   }
   // A waiting approach must not retain a lease that blocks the car ahead.
   // Keep every lease once the owner has physically entered the junction.
   if(s<g.entry-1e-6&&trafficSpatial&&
     physicalTrafficLimit(v,plan,s,Math.max(.1,g.entry-s+.1))<g.entry-1e-6)return false;
   return true;
  });
 if(active.length!==v.junctionPasses.length){clearVehicleReservations(v);v.junctionPasses=active;}
 for(const p of active)reserveIntersection(v,p.pos);
 v.committedJunction=active.length?active[active.length-1].node:null;
}
let trafficSpatial=null;
// Containers belong to one synchronous simulation step. Refill them with live
// positions every step; never reuse a previous step's traffic decisions.
const trafficScratch={cells:new Map(),cars:new Map(),candidates:new Map(),cellPool:[]};
function beginTrafficSpatial(){
 const scratch=trafficScratch;
 scratch.cellPool.length=0;
 for(const cell of scratch.cells.values()){cell.clear();scratch.cellPool.push(cell);}
 scratch.cells.clear();scratch.cars.clear();scratch.candidates.clear();
 scratch.lots=null;scratch.poseMemo=new WeakMap();scratch.parkingGrid=null;
 scratch.physicalMemo=null;scratch.epoch=0;
 return scratch;
}
// Unlike the road-only index, this conservative grid also includes departing
// cars without a lotPath and stuck cars without heldPose. Exact checks stay live.
function updateParkingRoadSpatial(v){
 const grid=trafficSpatial?.parkingGrid;
 if(!grid)return;
 const old=grid.cars.get(v.id);
 let order=grid.orders.get(v);if(order==null){order=grid.nextOrder++;grid.orders.set(v,order);}
 const eligible=state.vehicles.get(v.id)===v&&['driving','stuck','parking_out','parking_in','departing'].includes(v.phase);
 const pose=eligible?vehiclePosition(v):null;
 const key=pose?Math.floor(pose.x/2)+':'+Math.floor(pose.y/2):null;
 if(old&&old.car===v&&old.pose===pose&&old.key===key)return;
 if(old){const cell=grid.cells.get(old.key);cell?.delete(v.id);if(!cell?.size)grid.cells.delete(old.key);grid.cars.delete(v.id);}
 if(!pose)return;
 const record={car:v,pose,key,order};
 let cell=grid.cells.get(key);if(!cell)grid.cells.set(key,cell=new Map());
 cell.set(v.id,record);grid.cars.set(v.id,record);
}
function* parkingCarsInBounds(minX,minY,maxX,maxY){
 if(!trafficSpatial||![minX,minY,maxX,maxY].every(Number.isFinite)){yield* state.vehicles.values();return;}
 if(!trafficSpatial.parkingGrid){
  trafficSpatial.parkingGrid={cells:new Map(),cars:new Map(),orders:new WeakMap(),nextOrder:0};
  for(const car of state.vehicles.values())updateParkingRoadSpatial(car);
 }
 const grid=trafficSpatial.parkingGrid,records=[];
 for(let x=Math.floor(minX/2);x<=Math.floor(maxX/2);x++)
  for(let y=Math.floor(minY/2);y<=Math.floor(maxY/2);y++){
   const cell=grid.cells.get(x+':'+y);if(!cell)continue;
   for(const record of cell.values())if(state.vehicles.get(record.car.id)===record.car)records.push(record);
  }
 records.sort((a,b)=>a.order-b.order);
 for(const record of records)yield record.car;
}
function* nearbyParkingCars(pose,radius){
 if(!pose){yield* state.vehicles.values();return;}
 yield* parkingCarsInBounds(pose.x-radius,pose.y-radius,pose.x+radius,pose.y+radius);
}
// Origin/destination membership includes cars before they acquire a lotPath.
// Keep original vehicle iteration order and read live objects after transitions.
function* parkingLotCars(buildingId){
 if(!trafficSpatial||buildingId==null){yield* state.vehicles.values();return;}
 if(!trafficSpatial.lots){trafficSpatial.lots=new Map();for(const car of state.vehicles.values())indexParkingLotCar(car);}
 for(const car of trafficSpatial.lots.get(buildingId)||[])
  if(state.vehicles.get(car.id)===car)yield car;
}
function indexParkingLotCar(v){
 if(!trafficSpatial?.lots||!state.vehicles.has(v.id))return;
 for(const buildingId of [v.lotBuilding,v.fromId,v.toId]){
  if(buildingId==null)continue;
  let cars=trafficSpatial.lots.get(buildingId);
  if(!cars)trafficSpatial.lots.set(buildingId,cars=new Set());
  cars.add(v);
 }
}
// Retry expensive failed maneuvers at most a few times per second. Safety and
// ordinary following still run every step. Transient state never enters saves.
const maneuverRetries=new WeakMap();
function maneuverRetryDue(v,kind){
 let memo=maneuverRetries.get(v);
 if(!memo||memo.version!==state.version||memo.path!==v.path||memo.pos!==v.pos||state.time<memo.at){
  memo={version:state.version,path:v.path,pos:v.pos,at:state.time};
  maneuverRetries.set(v,memo);
 }
 if(state.time<(memo[kind]??-Infinity))return false;
 memo[kind]=state.time+.5+Math.abs(v.id%4)*.05;
 return true;
}
function pointSegDistanceXY(px,py,ax,ay,bx,by){
 const x=bx-ax,y=by-ay,t=Math.max(0,Math.min(1,((px-ax)*x+(py-ay)*y)/(x*x+y*y||1)));
 return Math.hypot(px-ax-t*x,py-ay-t*y);
}
function capsule(p){const dx=p.dx??Math.cos(Math.atan2(Math.sin(p.angle)/.78,Math.cos(p.angle))),dy=p.dy??Math.sin(Math.atan2(Math.sin(p.angle)/.78,Math.cos(p.angle)));return [{x:p.x-dx*CAR_SPINE_HALF,y:p.y-dy*CAR_SPINE_HALF},{x:p.x+dx*CAR_SPINE_HALF,y:p.y+dy*CAR_SPINE_HALF}];}
function capsulesOverlap(p,q){
 const x=q.x-p.x,y=q.y-p.y;if(Math.abs(x)>.65||Math.abs(y)>.65)return false;
 if(p.dx!=null&&q.dx!=null&&Math.abs(p.dx*q.dy-p.dy*q.dx)<.01){const along=Math.abs(x*p.dx+y*p.dy),across=Math.abs(x*p.dy-y*p.dx);return Math.hypot(Math.max(0,along-2*CAR_SPINE_HALF),across)<CAR_BODY_WIDTH;}
 const a=p.dx==null||p.dy==null?lotBodyAxes(p.angle):null,b=q.dx==null||q.dy==null?lotBodyAxes(q.angle):null;
 const pdx=p.dx??a.c,pdy=p.dy??a.s,qdx=q.dx??b.c,qdy=q.dy??b.s;
 const ax=p.x-pdx*CAR_SPINE_HALF,ay=p.y-pdy*CAR_SPINE_HALF,bx=p.x+pdx*CAR_SPINE_HALF,by=p.y+pdy*CAR_SPINE_HALF;
 const cx=q.x-qdx*CAR_SPINE_HALF,cy=q.y-qdy*CAR_SPINE_HALF,dx=q.x+qdx*CAR_SPINE_HALF,dy=q.y+qdy*CAR_SPINE_HALF;
 const abx=bx-ax,aby=by-ay,cdx=dx-cx,cdy=dy-cy;
 if((abx*(cy-ay)-aby*(cx-ax))*(abx*(dy-ay)-aby*(dx-ax))<0&&(cdx*(ay-cy)-cdy*(ax-cx))*(cdx*(by-cy)-cdy*(bx-cx))<0)return true;
 return Math.min(pointSegDistanceXY(ax,ay,cx,cy,dx,dy),pointSegDistanceXY(bx,by,cx,cy,dx,dy),pointSegDistanceXY(cx,cy,ax,ay,bx,by),pointSegDistanceXY(dx,dy,ax,ay,bx,by))<CAR_BODY_WIDTH;
}
function updateTrafficSpatial(v){
 indexParkingLotCar(v);updateParkingRoadSpatial(v);
 if(!trafficSpatial)return;
 trafficSpatial.epoch++;
 const old=trafficSpatial.cars.get(v.id),eligible=state.vehicles.has(v.id)&&(['driving','parking_in','parking_out'].includes(v.phase)||v.phase==='departing'&&v.lotPath||v.phase==='stuck'&&v.heldPose);
 const pose=eligible?vehiclePosition(v):null,key=pose?trafficSpatialPrefix(v)+Math.floor(pose.x/2)+':'+Math.floor(pose.y/2):null;
 if(old){
  const cell=trafficSpatial.cells.get(old.key);cell?.delete(v.id);
  // Keep the bucket when this car is still inside it. Delete/reinsert the car
  // to preserve the original candidate order, using its newly computed pose.
  if(!cell?.size&&old.key!==key)trafficSpatial.cells.delete(old.key);
  trafficSpatial.cars.delete(v.id);
 }
 if(!pose)return;
 let cell=trafficSpatial.cells.get(key);if(!cell)trafficSpatial.cells.set(key,cell=trafficSpatial.cellPool.pop()||new Map());
 const record={id:v.id,pose,key};cell.set(v.id,record);trafficSpatial.cars.set(v.id,record);
}
// Only reciprocal, simultaneous lane swaps may phase through one another.
// Ordinary following, one-sided cut-ins, intersections and parking stay solid.
function laneChangeSegment(v,plan,s){
 if(v.phase!=='driving'||v.path?.length<2)return null;
 const d=motionDirection(v.path,v.pos),axis=DIR[d];
 let lo=0,hi=plan.pieces.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(plan.pieces[mid].endDistance<s-.08)lo=mid+1;else hi=mid;}
 for(let j=lo;j<plan.pieces.length;j++){const p=plan.pieces[j];
  if(p.startDistance>s+.12)break;
  if(p.turn||p.endDistance<s-.08)continue;
  const dx=p.p3.x-p.p0.x,dy=p.p3.y-p.p0.y;
  const forward=dx*axis[0]+dy*axis[1];
  const side=dx*axis[1]-dy*axis[0];
  if(forward<.25||Math.abs(side)<.22)continue;
  const crossesSignal=plan.junctions.some(g=>p.startDistance<g.clear&&p.endDistance>g.entry);
  if(crossesSignal)continue;
  const lateral=p=>p.x*axis[1]-p.y*axis[0];
  return {direction:d,start:lateral(p.p0),end:lateral(p.p3),side};
 }
 return null;
}
// Reciprocal lane swaps may cross only while BOTH cars are changing into
// different, fully separated lanes. A one-sided cut-in must yield instead.
function laneSwapClearance(a,b,longitudinalGap){
 if(!a||!b||a.direction!==b.direction||a.side*b.side>=0)return false;
 if((a.start-b.start)*(a.end-b.end)>=0)return false;
 if(Math.abs(a.start-b.start)<.36||Math.abs(a.end-b.end)<.36)return false;
 return Number.isFinite(longitudinalGap)&&Math.abs(longitudinalGap)<=.65;
}
function reciprocalLaneSwap(v,other,plan,s,otherPose,origin){
 if(v.phase!=='driving'||other.phase!=='driving'||v.id===other.id)return false;
 const a=laneChangeSegment(v,plan,s);
 if(!a)return false;
 const otherPlan=motionPlan(other),otherS=motionDistance(other,otherPlan);
 const b=laneChangeSegment(other,otherPlan,otherS);
 if(!b)return false;
 const d=DIR[a.direction];
 const ahead=(otherPose.x-origin.x)*d[0]+(otherPose.y-origin.y)*d[1];
 return laneSwapClearance(a,b,ahead);
}
// Already overlapping cars may clear in a stable front-to-back order.
function convergingLanePair(v,other,plan,s,otherPose,origin){
 if(v.phase!=='driving'||other.phase!=='driving')return null;
 const d=motionDirection(v.path,v.pos);
 if(d!==motionDirection(other.path,other.pos))return null;
 const axis=DIR[d],op=motionPlan(other),os=motionDistance(other,op);
 // Crossing traffic and actual turns keep their existing intersection rules.
 if(plan.turns.some(t=>t.endDistance>s-.2&&t.startDistance<s+3.5)||op.turns.some(t=>t.endDistance>os-.2&&t.startDistance<os+3.5))return null;
 const shifting=(p,at)=>{
  const shifts=p.laneShifts??=p.pieces.filter(t=>!t.turn&&!t.line);
  let lo=0,hi=shifts.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(shifts[mid].endDistance<=at-.5)lo=mid+1;else hi=mid;}
  for(let j=lo;j<shifts.length;j++){const t=shifts[j];if(t.startDistance>=at+3.5)break;if(Math.abs((t.p3.x-t.p0.x)*axis[1]-(t.p3.y-t.p0.y)*axis[0])>.08)return t;}
 };
 const shift=shifting(plan,s),otherShift=shifting(op,os);if(!shift&&!otherShift)return null;
 if(Math.abs((otherPose.x-origin.x)*axis[1]-(otherPose.y-origin.y)*axis[0])<.08)return null;
 let shared=false;
 for(let k=v.pos+1;k<plan.path.length&&plan.nodes[k]-s<=4.5;k++){
  for(let j=other.pos+1;j<op.path.length&&op.nodes[j]-os<=4.5;j++)if(plan.path[k]===op.path[j]&&plan.lanes[k]===op.lanes[j]){shared=true;break;}
  if(shared)break;
 }
 if(!shared)return null;
 const ahead=(otherPose.x-origin.x)*axis[0]+(otherPose.y-origin.y)*axis[1];
 return {wins:ahead< -1e-6||Math.abs(ahead)<=1e-6&&v.id<other.id,stop:Math.max(s,(shift?.startDistance??s)-.7)};
}
function overlapEscapePriority(v,other,plan,s,otherPose,merge,origin){
 if(v.phase!=='driving'||other.phase!=='driving')return false;
 // Release saved, mutually blocked merge pairs in one stable order. This
 // recovery is limited to the converging same-direction lane corridor.
 if(merge?.wins&&((v.wait||0)>=2&&(other.wait||0)>=2||capsulesOverlap(origin,otherPose)))return true;
 const sameDirection=origin.dx*otherPose.dx+origin.dy*otherPose.dy;
 if(!(sameDirection>.88)||!capsulesOverlap(origin,otherPose))return false;
 // The normal traffic limit still applies to cars that are not overlapping.
 const dx=otherPose.x-origin.x,dy=otherPose.y-origin.y,otherAhead=dx*origin.dx+dy*origin.dy;
 return otherAhead<-.06||(Math.abs(otherAhead)<=.06&&v.id<other.id);
}
function physicalTrafficLimit(v,plan,s,lookahead){
 if(!trafficSpatial)return Infinity;
 let memo=trafficSpatial.physicalMemo;
 if(!memo||memo.id!==v.id||memo.epoch!==trafficSpatial.epoch||memo.plan!==plan||memo.s!==s)
  memo=trafficSpatial.physicalMemo={id:v.id,epoch:trafficSpatial.epoch,plan,s,queries:new Map()};
 if(memo.queries.has(lookahead)){const cached=memo.queries.get(lookahead);v.lastPhysicalBlock=cached.block;return cached.limit;}
 const limit=computePhysicalTrafficLimit(v,plan,s,lookahead);
 memo.queries.set(lookahead,{limit,block:v.lastPhysicalBlock});return limit;
}

 function activeTerminalTurn(plan,s){return plan.deadEndTurns?.find(t=>s>=t.startDistance-1e-7&&s<=t.endDistance+1e-7)||null;}
 function terminalTurnPhase(t,s){return (s-t.startDistance)/Math.max(1e-7,t.endDistance-t.startDistance);}
 function terminalTurnLocal(t,pose){
  const [x,y]=xy(t.node),axis=DIR[t.incoming],dx=pose.x-x-.5,dy=pose.y-y-.5,along=dx*axis[0]+dy*axis[1];
  return along>=-Math.max(.36,(t.u-t.rawStart||.12)+.24)&&along<=.45&&Math.abs(dx*axis[1]-dy*axis[0])<=roadVisualWidth(state.roads.get(t.node)?.type)*.5+.03;
 }
 function terminalTurnOther(car){
  if(car.phase!=='driving'||!car.path?.length)return null;
  const i=car.pos,p=car.path;
  let nearby=false;for(let k=Math.max(1,i-3);k<=Math.min(p.length-2,i+4);k++)if(p[k-1]===p[k+1]){nearby=true;break;}if(!nearby)return null;
  const plan=motionPlan(car),s=motionDistance(car,plan),turn=activeTerminalTurn(plan,s);
  return turn?{turn,s}:null;
 }
 // Shared turnaround lane: preserve FIFO arc spacing even when the two halves face opposite ways.
 function terminalTurnPair(a,as,ap,b,bs,bp){
  const t=a||b;if(!t||!terminalTurnLocal(t,ap)||!terminalTurnLocal(t,bp))return 0;
  if(a&&b){
   if(a.node!==b.node||a.incoming!==b.incoming)return 0;
   const pa=terminalTurnPhase(a,as),pb=terminalTurnPhase(b,bs);
   const sameLane=(a.lanePair?.incoming??0)===(b.lanePair?.incoming??0);
   const gap=(pb-pa)*Math.min(a.endDistance-a.startDistance,b.endDistance-b.startDistance);
   if(sameLane&&gap>=0&&gap<.65)return -1;
   if(sameLane)return (pa<.5)!==(pb<.5)?1:0;
   return (ap.dx??0)*(bp.dx??0)+(ap.dy??0)*(bp.dy??0)<-.5?1:0;
  }
  const axis=DIR[t.incoming],phase=terminalTurnPhase(t,a?as:bs),turnDirection=phase<.5?1:-1;
  const p=a?bp:ap,heading=(p.dx??0)*axis[0]+(p.dy??0)*axis[1];
  return turnDirection*heading<-.6?1:0;
 }

function computePhysicalTrafficLimit(v,plan,s,lookahead){
 v.lastPhysicalBlock=null;
 if(!trafficSpatial)return Infinity;const end=Math.min(plan.total,s+lookahead),origin=positionOnMotion(plan,s),x=Math.floor(origin.x/2),y=Math.floor(origin.y/2),prefix=trafficSpatialPrefix(v),radius=Math.max(2,Math.ceil((lookahead+.7)/2)),key=prefix+x+':'+y+':'+radius;let cached=trafficSpatial.candidates.get(v.id),candidates=cached?.key===key&&cached.epoch===trafficSpatial.epoch?cached.ids:null;
 if(!candidates){
  candidates=[];
  for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
   const cell=trafficSpatial.cells.get(prefix+(x+dx)+':'+(y+dy));if(!cell)continue;
   for(const other of cell.values())if(other.id!==v.id)candidates.push(other.id);
  }
  trafficSpatial.candidates.set(v.id,{key,epoch:trafficSpatial.epoch,ids:candidates});
 }
 if(!candidates.length)return Infinity;
 let lo=0,hi=plan.pieces.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(plan.pieces[mid].endDistance<s)lo=mid+1;else hi=mid;}
 const at=plan.pieces[lo],piece=at?.line&&at.startDistance<=s&&at.endDistance>=end?at:null,near=[],nearIds=[],nearTurns=[];const terminalNearby=plan.deadEndTurns?.some(t=>t.endDistance>=s&&t.startDistance<=end);let mergeLimit=Infinity,mergeBlock=null;
 for(const id of candidates){
  const otherCar=state.vehicles.get(id);
  // Road cars ghost through parked, departing and route-stuck vehicles, not through moving same-lane leaders.
  if(!otherCar||!sameTrafficLayer(v,otherCar)||parkingEscapePair(v,id))continue;
  // A car entering this same destination is still physically at the road
  // gate. Only arriving traffic must yield; passing traffic keeps priority.
  if(otherCar.phase!=='driving'&&!(otherCar.phase==='stuck'&&otherCar.heldPose)&&!(otherCar.phase==='parking_in'&&v.toId!=null&&otherCar.toId===v.toId&&otherCar.lotPath))continue;
  const record=trafficSpatial.cars.get(id);if(!record)continue;
  const p=record.pose,x=p.x-origin.x,y=p.y-origin.y;
  if(x*x+y*y>(lookahead+.7)*(lookahead+.7))continue;
  const peerTurn=terminalTurnOther(otherCar),merge=convergingLanePair(v,otherCar,plan,s,p,origin);
  if(merge&&!merge.wins&&merge.stop<mergeLimit){mergeLimit=merge.stop;mergeBlock={gameTime:state.time,ownerId:id,distance:merge.stop,reason:'lane_merge_priority'};}
  // Only lateral crossings may ghost. Existing overlaps are released in
  // front-to-back order instead of forcing every vehicle to stop forever.
  if((!terminalNearby&&!peerTurn&&reciprocalLaneSwap(v,otherCar,plan,s,p,origin))
   ||overlapEscapePriority(v,otherCar,plan,s,p,merge,origin))continue;
  if(piece&&origin.dx!=null&&p.dx!=null&&Math.abs(origin.dx*p.dy-origin.dy*p.dx)<.01){
   const across=Math.abs(x*origin.dy-y*origin.dx);
   // On a straight stretch, cars in another parallel lane must not hold up the left lane.
   if(motionDirection(v.path,v.pos)===motionDirection(otherCar.path,otherCar.pos)&&plannedLane(v,v.pos)!==plannedLane(otherCar,otherCar.pos)&&across>=.32)continue;
   if(across>=.32)continue;
  }
  near.push(p);nearIds.push(id);nearTurns.push(peerTurn);
 }
 if(!near.length){v.lastPhysicalBlock=mergeBlock;return mergeLimit;}let safe=s;
 const sample={};
 for(let next=s+.1;next<=end+.099;next+=.1){const along=Math.min(end,next),p=positionOnMotion(plan,along,sample),turn=terminalNearby?activeTerminalTurn(plan,along):null;for(let j=0;j<near.length;j++){const peer=nearTurns[j],decision=turn||peer?terminalTurnPair(turn,along,p,peer?.turn,peer?.s,near[j]):0;if(decision<0||decision===0&&capsulesOverlap(p,near[j])){v.lastPhysicalBlock={gameTime:state.time,ownerId:nearIds[j],distance:along,reason:'physical_capsule_overlap',...(bugCaptureEnabled?{ownerPose:near[j]}:{})};const physicalLimit=Math.max(s,safe-.025);if(mergeLimit<=physicalLimit)v.lastPhysicalBlock=mergeBlock;return Math.min(mergeLimit,physicalLimit);}}safe=along;if(along===end)break;}
 v.lastPhysicalBlock=mergeBlock;return mergeLimit;
}
function motionBarrier(v,plan,s,budget=-1){
 const scan=Math.max(.8,Math.min(3,(v.speed||0)*(v.speed||0)/9.6+.3),budget>=0?budget+.1:0);
 // Cars already on the road have priority: the parking exit must yield, not stop all road traffic.
 const physical=physicalTrafficLimit(v,plan,s,scan);
 let limit=physical,reason=Number.isFinite(physical)?'เว้นระยะรถ':'',ownerId=Number.isFinite(physical)?v.lastPhysicalBlock?.ownerId??null:null,junctionNode=null;
 let junctionDenial=null,queueDenial=null;
 const selectJunction=(g)=>{junctionNode=g.node;junctionDenial=v.lastJunctionDenial;queueDenial=v.lastQueueDenial;};
 const nextPos=v.pos+1;
 if(nextPos<v.path.length&&!roadTraversalAvailable(v,nextPos)){
  const nextNode=v.path[nextPos],nextDirection=motionDirection(v.path,nextPos),nextLane=plannedLane(v,nextPos);
  if(bugCaptureEnabled)v.lastRoadTraversalBlock={gameTime:state.time,code:'road_traversal_unavailable',node:nextNode,direction:nextDirection,lane:nextLane,space:ownedRoadSpace(nextNode,nextDirection,nextLane,v.id),admission:explainRoadTraversal(v,nextPos)};
  const cellLimit=Math.max(s,plan.nodes[nextPos]-TRAFFIC_RULES.vehicleHalfLength*2-.08);if(cellLimit<limit){limit=cellLimit;reason='รถคันหน้าขวาง';ownerId=roadWaitOwner(v,nextPos);}
 }
 const lookahead=Math.max(4,(v.speed||0)*(v.speed||0)/9.6+1,budget>=0?budget+.5:0);
 for(const g of plan.junctions){
  if(s>=g.clear||g.stop>s+lookahead||ownsJunctionPass(v,g.pos))continue;
  // Cars from an older save can already be beyond the entry line. They may
  // clear a free junction, but are never rewound when the signal changes.
  const inside=s>g.entry+1e-6;
  const allowed=intersectionAllowed(v,g.pos,inside);
  if(!allowed){
   const stop=Math.max(s,g.stop);
   if(stop<limit){limit=stop;selectJunction(g);ownerId=v.lastJunctionDenial?.ownerId??null;reason=!isAirTraffic(v)&&signalRequired(g.node)&&!signalAllows(g.node,dir(v.path[g.pos-1],g.node),plannedLane(v,g.pos-1))?'ไฟแดง':'คิวแยก';}
  // Commit only when this step can reach the entry, not merely the stop line.
  // Otherwise a follower can lock out its leader while waiting behind it.
  }else if(inside||(budget>=0&&g.entry<=s+budget+1e-8&&g.entry<=limit)){
   if(!reserveIntersection(v,g.pos)){
    const stop=Math.max(s,g.stop);
    if(stop<limit){limit=stop;reason='คิวแยก';selectJunction(g);ownerId=v.lastJunctionDenial?.ownerId??roadWaitOwner(v,g.pos);}
   }
  }
 }
 v.lastJunctionDenial=junctionDenial;v.lastQueueDenial=queueDenial;
 return{limit,reason,ownerId,junctionNode};
}
function enforceNoUTurn(v){
 if(v.noUTurnPolicy===1||!v.path?.length)return;
 const plan=motionPlan(v),s=motionDistance(v,plan),turn=plan.turns.find(t=>t.turn===2&&!t.deadEnd&&t.endDistance>s);
 if(!turn){v.noUTurnPolicy=1;return;}
 const pose=vehiclePosition(v),current=v.path[v.pos],previous=v.pos?v.path[v.pos-1]:null,next=v.path[v.pos+1],target=state.buildings.get(v.toId);let replacement=null;
 if(s<=turn.startDistance+1e-6)for(const access of target?.access||[{node:v.toGate,prev:null}]){replacement=route(current,access.node,next==null?null:[next],access.prev,previous);if(replacement)break;}
 release(v);v.noUTurnPolicy=1;
 if(!replacement){v.heldPose=pose;v.phase='stuck';v.speed=0;v.stopReason='ห้ามกลับรถ · ต้องสร้างถนนวนให้ถึงปลายทาง';setRouteMissing(v,true);const from=state.buildings.get(v.fromId);if(from)from.queue=from.queue.filter(id=>id!==v.id);if(state.roads.has(current))occupy(v,v.pos);return;}
 v.motionStartPose=pose;v.motionSeedLane=v.lane;invalidateTurnLaneIndex();v.path=replacement;v.pathSet=new Set(replacement);v.pos=0;v.progress=0;v.turnLanes={};v.trafficModel=2;v.heldPose=null;setRouteMissing(v,false);v.stopReason='';
 if(v.phase==='driving')occupy(v,0);
}

// A car approaching an occupied parking entrance may jump to the next RIGHT
// lane. Search a new forward-only route at the same moment: the physical pose,
// route, planned lane and occupancy must all agree in this one synchronous step.
// Lane changes begin at the real current pose, not at a shifted/teleported one.
// The existing reciprocal-swap rule remains the only normal collision exception.
function laneChangeCorridorClear(v,plan,distance=ADAPTIVE_LANE_RULES.sweep){
 if(!trafficSpatial||!plan?.total)return false;
 const end=Math.min(plan.total,distance),sample={},prefix=trafficSpatialPrefix(v);
 let lastX=Infinity,lastY=Infinity,near=[];
 for(let travel=.12;travel<=end+.12;travel+=.12){
  const pose=positionOnMotion(plan,Math.min(end,travel),sample),cx=Math.floor(pose.x/2),cy=Math.floor(pose.y/2);
  if(cx!==lastX||cy!==lastY){
   near.length=0;lastX=cx;lastY=cy;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
    for(const other of trafficSpatial.cells.get(prefix+(cx+dx)+':'+(cy+dy))?.values()||[])
     if(other.id!==v.id&&sameTrafficLayer(v,state.vehicles.get(other.id)))near.push(other);
  }
  for(const other of near){
   if(Math.hypot(other.pose.x-pose.x,other.pose.y-pose.y)>1.15)continue;
   if(capsulesOverlap(pose,other.pose))return false;
  }
 }
 return true;
}
function commitSafeLaneChange(v,newLane,reason,newRoute=null){
 if(v.phase!=='driving'||v.mergeExitActive||v.parkingEscapeFor||v.path?.[v.pos+2]==null)return false;
 const oldPlan=motionPlan(v),oldDistance=motionDistance(v,oldPlan);
 if(oldPlan.junctions.some(g=>oldDistance>=g.entry-.4&&oldDistance<g.clear+.4)||oldPlan.turns.some(t=>t.laneLocked&&oldDistance>=t.startDistance-4&&oldDistance<t.endDistance+.8))return false;
 if(state.time<(v.adaptiveLaneUntil||0))return false;
 const direction=motionDirection(v.path,v.pos),oldLane=plannedLane(v,v.pos);
 if(Math.abs(newLane-oldLane)!==1||newLane<0||newLane>=laneCapacity(v.path[v.pos],direction))return false;
 // Own one route copy. Routes supplied by the route cache must stay untouched.
 const path=newRoute?[...newRoute]:v.path.slice(v.pos);
 if(path.length<3||path[0]!==v.path[v.pos]||path[1]!==v.path[v.pos+1])return false;
 for(let i=0;i<3;i++)
  if(!state.roads.has(path[i])||laneChangeBoundary(path[i])||laneCapacity(path[i],direction)<=newLane)return false;
 if(laneChangeBoundary(path[0])||laneChangeBoundary(path[1])||!cellAvailable(path[0],direction,newLane,v.id)||!cellAvailable(path[1],direction,newLane,v.id))return false;
 const actual=vehiclePosition(v);
 const proposal={...v,path,pos:0,progress:0,
  motionStartPose:{...actual},motionSeedLane:newLane,emergencyInitialLane:newLane,
  turnLanes:{},junctionPasses:[],junctionQueueSince:{},committedJunction:null};
 const plan=motionPlan(proposal);
 if(plan.turns.some(t=>t.laneLocked&&t.startDistance<4))return false;
 if(plan.lanes[0]!==newLane||plan.lanes[1]!==newLane||plan.total<1)return false;
 const forward=DIR[direction],ahead=positionOnMotion(plan,Math.min(1,plan.total));
 if((ahead.x-actual.x)*forward[0]+(ahead.y-actual.y)*forward[1]<.05)return false;
 if(!laneChangeCorridorClear(v,plan)||!canHoldRoadCell(v,roadCellKey(proposal,0)))return false;
 // Safety checks above only read the route; build its membership set on commit.
 proposal.pathSet=new Set(path);
 removeVehicleApproaches(v);release(v);Object.assign(v,proposal);syncIncomingParkingVehicle(v);rememberMotionPlan(v,plan);
 v.adaptiveLaneUntil=state.time+ADAPTIVE_LANE_RULES.cooldown;
 v.stopReason=reason;v.routeCheckedVersion=state.version;
 occupy(v,0);updateTrafficSpatial(v);queueVehicleApproaches(v);
 return true;
}
function attemptAdaptiveLaneChange(v){
 if(v.vehicleTech==='speed')return false; // F1 never changes lanes just to pass a slower leader.
 if(v.phase!=='driving'||v.mergeExitActive||v.parkingEscapeFor||v.path.length<8)return false;
 if((v.wait||0)<(v.vehicleTech==='smart'?ADAPTIVE_LANE_RULES.minWait*.3:ADAPTIVE_LANE_RULES.minWait)||(v.speed||0)>(v.vehicleTech==='smart'?1.7:.55)||state.time<(v.adaptiveLaneUntil||0))return false;
 if(v.pos<1||v.pos+5>=v.path.length)return false;
 if(!maneuverRetryDue(v,'adaptive'))return false;
 const plan=motionPlan(v),s=motionDistance(v,plan),d=motionDirection(v.path,v.pos);
 const current=plannedLane(v,v.pos),cap=laneCapacity(v.path[v.pos],d);
 if(cap<2||laneChangeSegment(v,plan,s))return false;
 if(plan.turns.some(t=>t.endDistance>s&&t.startDistance<s+ADAPTIVE_LANE_RULES.turnBuffer))return false;
 if(plan.junctions.some(g=>g.clear>s&&g.entry<s+ADAPTIVE_LANE_RULES.junctionBuffer))return false;
 for(let i=v.pos;i<Math.min(v.path.length,v.pos+5);i++)
  if(laneChangeBoundary(v.path[i])||laneCapacity(v.path[i],d)!==cap||motionDirection(v.path,i)!==d)return false;
 const limit=physicalTrafficLimit(v,plan,s,ADAPTIVE_LANE_RULES.obstacleAhead);
 if(!Number.isFinite(limit)||limit>s+ADAPTIVE_LANE_RULES.obstacleAhead-.05)return false;
 for(const lane of [current+1,current-1])if(lane>=0&&lane<cap&&commitSafeLaneChange(v,lane,'เปลี่ยนเลนหลบคิวอย่างปลอดภัย'))return true;
 return false;
}
function parkingGateAlerts(){
 const alerts=[],seen=new Set(),byDirCell=new Map();
 for(const car of state.vehicles.values()){
  const inLot=car.phase==='parking_in';
  const outLot=car.phase==='parking_out'||car.phase==='departing'&&car.lotReady||car.phase==='driving'&&car.mergeExitActive;
  const waitingInRoad=car.phase==='driving'&&!isAirTraffic(car)&&car.toId!=null&&(car.speed||0)<.3;
  if(!inLot&&!outLot&&!waitingInRoad)continue;
  const building=state.buildings.get(inLot||waitingInRoad?car.toId:car.fromId);
  if(!building)continue;
  const access=building.access?.find(a=>inLot||waitingInRoad?a.entry:a.exit);
  if(!access?.next?.length)continue;
  if(waitingInRoad){
   const p=vehiclePosition(car);
   if(!p||Math.hypot(p.x-access.x,p.y-access.y)>2.8)continue;
  }
  const d=dir(access.node,access.next[0]),key=access.node+':'+d;
  if(seen.has(key))continue;
  seen.add(key);
  const item={x:access.x,y:access.y,d,node:access.node};
  alerts.push(item);
  const bx0=Math.floor((item.x-3.6)/4),bx1=Math.floor((item.x+3.6)/4);
  const by0=Math.floor((item.y-3.6)/4),by1=Math.floor((item.y+3.6)/4);
  for(let bx=bx0;bx<=bx1;bx++)for(let by=by0;by<=by1;by++){
   const bk=d+':'+bx+':'+by;
   let list=byDirCell.get(bk);
   if(!list){list=[];byDirCell.set(bk,list);}
   list.push(item);
  }
 }
 alerts._byDirCell=byDirCell;
 return alerts;
}
function emergencyRightReroute(v,alerts){
 if(isAirTraffic(v)||v.phase!=='driving'||v.mergeExitActive||v.parkingEscapeFor||!v.path?.[v.pos+1]||state.time<(v.emergencyRightUntil||0))return false;
 const node=v.path[v.pos],next=v.path[v.pos+1],direction=dir(node,next);
 if(laneCapacity(node,direction)<2||junction(node)>=3||junction(next)>=3)return false;
 const oldLane=plannedLane(v,v.pos),rightLane=oldLane-1;
 // The outer (left) lane stays in its queue; it must not jump right to escape its leader.
 if(rightLane<0)return false; // Can use a neighboring lane on four-lane roads.
 const pose=vehiclePosition(v);
 if(!pose)return false;
 const bucket=alerts._byDirCell?alerts._byDirCell.get(direction+':'+Math.floor(pose.x/4)+':'+Math.floor(pose.y/4)):alerts;
 if(!bucket?.length)return false;
 const dirVec=DIR[direction],rx=dirVec[1],ry=-dirVec[0];
 let relevant=false;
 for(let i=0;i<bucket.length;i++){
  const a=bucket[i];
  if(a.d!==direction)continue;
  const x=a.x-pose.x,y=a.y-pose.y;
  const along=x*dirVec[0]+y*dirVec[1];
  if(along>=-.55&&along<3.5&&Math.abs(x*rx+y*ry)<3){relevant=true;break;}
 }
 if(!relevant)return false;
 // Only affected cars approaching the entry/exit should jump. Preserve
 // legitimate traffic heading INTO the lot rather than diverting it.
 if(v.toId!=null){
  const dest=state.buildings.get(v.toId);
  if(dest?.access?.some(a=>a.entry&&Math.hypot(a.x-pose.x,a.y-pose.y)<3.2))return false;
 }
 if(!maneuverRetryDue(v,'emergency'))return false;
 const currentOffset=laneOffset(node,direction,oldLane),nextOffset=laneOffset(node,direction,rightLane);
 const shift={x:nextOffset.x-currentOffset.x,y:nextOffset.y-currentOffset.y};
 const targetPose={x:pose.x+shift.x,y:pose.y+shift.y,angle:Math.atan2(dirVec[1]*.78,dirVec[0]),dx:dirVec[0],dy:dirVec[1]};
 // Check both logical lane reservations and physical bodies; even an instant
 // jump cannot overlap another car or intrude into the oncoming direction.
 if(!cellAvailable(node,direction,rightLane,v.id)||!cellAvailable(next,direction,rightLane,v.id))return false;
 for(const other of nearbyParkingCars(targetPose,1.5)){
  if(other.id===v.id||isAirTraffic(other))continue;
  const p=vehiclePosition(other);
  if(!p||Math.hypot(p.x-targetPose.x,p.y-targetPose.y)>1.5)continue;
  for(const offset of [-.45,0,.6]){
   const sample={...targetPose,x:targetPose.x+dirVec[0]*offset,y:targetPose.y+dirVec[1]*offset};
   if(lotCarsOverlap(sample,p,.08))return false;
  }
 }
 const previous=v.pos?v.path[v.pos-1]:null;
 const targets=state.buildings.get(v.toId)?.access?.filter(a=>a.entry)
  ||[{node:v.toGate??v.path.at(-1),prev:null}];
 let newPath=null;
 for(const access of targets){
  const option=route(node,access.node,[next],access.prev,previous);
  if(option?.length>1&&(!newPath||option.length<newPath.length))newPath=option;
 }
 if(!newPath)newPath=v.path.slice(v.pos);
 if(newPath.length<2||newPath[1]!==next)return false;
 if(!commitSafeLaneChange(v,rightLane,'หลบขวาฉุกเฉินและคำนวณเส้นทางใหม่',newPath))return false;
 v.speed=Math.min(v.speed||0,2);
 v.emergencyRightUntil=state.time+6;
 v.lastMovedAt=state.time;
 return true;
}
// Update a road leader before its followers so one step does not depend on
// Map insertion order. Parking and gate slots retain their existing order;
// all movement still checks live collision, occupancy and junction leases.
function roadMovementOrder(cars){
 const slots=[],lanes=new Map(),roads=[];
 for(let slot=0;slot<cars.length;slot++){const v=cars[slot];
  if(v.phase!=='driving'||!v.path?.length||coreRoadOwned(v))continue;
  const plan=motionPlan(v),s=motionDistance(v,plan),pose=vehiclePosition(v),d=motionDirection(v.path,v.pos),axis=DIR[d];
  const record={v,plan,s,pose,d,forward:pose.x*axis[0]+pose.y*axis[1],layer:isAirTraffic(v)?1:0,leader:null};
  slots.push(slot);roads.push(record);
  const key=trafficCellKey(v,v.path[v.pos],d,plan.lanes[v.pos]??0),lane=lanes.get(key);if(lane)lane.push(record);else lanes.set(key,[record]);
 }
 if(roads.length<2)return cars;
 roads.sort((a,b)=>a.layer-b.layer||a.d-b.d||b.forward-a.forward||a.pose.x-b.pose.x||a.pose.y-b.pose.y||a.v.id-b.v.id);
 for(const record of roads){
  const v=record.v,plan=record.plan;let nearest=Infinity;
  // Index only the next four route cells; do not run a second collision
  // simulation or copy the city. Curved leaders use the shared route lane.
  for(let i=v.pos;i<Math.min(v.path.length,v.pos+5);i++){
   const key=trafficCellKey(v,v.path[i],motionDirection(v.path,i),plan.lanes[i]??0),span=(plan.nodes[i+1]??plan.nodes[i])-plan.nodes[i],lane=lanes.get(key);
   if(!lane)continue;
   for(const leader of lane){
    const ahead=plan.nodes[i]+span*(leader.v.progress||0)-record.s;
    if(leader===record||ahead<=1e-7||ahead>nearest)continue;
    if(ahead===nearest&&leader.v.id>record.leader.v.id)continue;
    nearest=ahead;record.leader=leader;
   }
  }
 }
 const chain=[];let next=0;
 for(const root of roads){
  let record=root;
  while(record&&!record.visited){record.visited=true;chain.push(record);record=record.leader;}
  while(chain.length)cars[slots[next++]]=chain.pop().v;
 }
 return cars;
}
function advanceVehicles(realDt,gameDt){
 if(coreRoadRequested){if(!coreRoadModule){if(coreRoadError)coreRoadPause(coreRoadError);return;}try{const session=ensureCoreRoad();if(!session)return;coreRoadRestorePending(session);}catch(e){coreRoadPause(String(e?.message||e));return;}}
 trafficWaitSerial++;
 let routeBudget=2,respawnBudget=2;const gateAttempt=new Set(),simDt=Math.max(0,realDt*state.speed);let pairedDeadlocks=null;for(const car of state.vehicles.values()){if(coreRoadOwned(car))continue;if(mutualPhysicalDeadlock(car))(pairedDeadlocks??=new Set()).add(car.id);if(['departing','gate_waiting'].includes(car.phase)){if(car.noUTurnPolicy!==1){car.departureRouteVersion=-1;car.noUTurnPolicy=1;}}else if(car.phase==='driving'||car.phase==='stuck')enforceNoUTurn(car);}let reqA=null,reqB=null;for(const car of state.vehicles.values()){let at=null;if(car.phase==='stuck'&&recoveryDue(car))at=car.recoveryVersion!==state.version?-1:car.nextRouteRetry??-1;else if((car.phase==='gate_waiting'||car.phase==='departing'&&(car.lotReady||car.departureNoRoute||!state.buildings.has(car.fromId)))&&!(car.retryAt>state.time)&&(car.departureRouteVersion!==state.version||car.departureNoRoute&&!(car.nextDepartureRouteRetry>state.time)))at=car.departureRouteVersion!==state.version?-1:car.nextDepartureRouteRetry??-1;if(at==null)continue;if(!reqA||at<reqA.at||(at===reqA.at&&car.id<reqA.id)){reqB=reqA;reqA={id:car.id,at};}else if(!reqB||at<reqB.at||(at===reqB.at&&car.id<reqB.id)){reqB={id:car.id,at};}}const routeChecks=new Set();if(reqA)routeChecks.add(reqA.id);if(reqB)routeChecks.add(reqB.id);prepareJunctionQueues();trafficSpatial=beginTrafficSpatial();for(const car of state.vehicles.values())updateTrafficSpatial(car);
 prepareParkingMerges(simDt);
 rescueOppositeExitPairs();
 if(junctionTowState!==state){junctionTowState=state;junctionTowCandidates.clear();junctionTowLog.length=0;junctionTowClock=0;}
 junctionTowClock+=simDt;
 const emergencyAlerts=parkingGateAlerts();
 for(const v of roadMovementOrder([...state.vehicles.values()])){
  try{
  if(!state.vehicles.has(v.id))continue;
  if(coreRoadOwned(v)&&v.phase==='driving'){trackJourney(v,gameDt);continue;}
  if(v.phase==='delivery_unload'){if(state.time>=(v.delivery?.until??Infinity))startDeliveryReturn(v);continue;}
  if(!Number.isFinite(v.lastMovedAt))v.lastMovedAt=state.time-Math.max(0,Number.isFinite(v.wait)?v.wait:0);
  if(bugCaptureEnabled)sampleDeparture(v);
  if(missingRoute(v)&&Number.isFinite(v.routeMissingSince)&&state.time-v.routeMissingSince>=NO_ROUTE_TIMEOUT){towVehicle(v.id);continue;}
   // Restore one car from an observed two-car physical deadlock without collision bypass.
   // Remove only one vehicle to break the deadlock.
   if(respawnBudget>0&&pairedDeadlocks?.has(v.id)&&incidentStoppedFor(v)>=IMMOBILE_RESPAWN_TIMEOUT&&(respawnVehicle(v,'paired_deadlock')||towVehicle(v.id,true))){respawnBudget--;continue;}
  // Resolve only verified reciprocal overlap in an older large-bend save.
   if(respawnBudget>0&&mutualLargeBendDeadlock(v)&&
      respawnVehicle(v,'large_bend_deadlock')){respawnBudget--;continue;}
  // Apply the same 120-game-minute recovery to every moving/stalled trip,
  // INCLUDING parking_in, parking_out and departing without an active lotPath.
  // This check must precede the early continue branches for parking motion.
  if(respawnBudget>0&&['departing','parking_in','parking_out','driving','stuck'].includes(v.phase)
    &&state.time-v.lastMovedAt>=IMMOBILE_RESPAWN_TIMEOUT){
    // Roots are rescued after 120 minutes by tick(). Never respawn followers
    // simply for sitting in a long normal traffic queue.
    // A broken source parking slot is not a normal traffic queue. Previous
     // incidentNormalWait() classified every departing vehicle as normal and
     // permanently exempted these immobile cars from the 120-minute fallback.
     const brokenDepartureSlot=v.phase==='departing'&&!!v.fromId&&!v.lotPath&&
      (v.stopReason==='ไม่พบช่องจอดของรถ'||!state.buildings.has(v.fromId));
     if((brokenDepartureSlot||!incidentForVehicle.has(v.id))&&(brokenDepartureSlot||!incidentNormalWait(v))&&
       (brokenDepartureSlot||!incidentBlockingVehicle(v))){
     if(towVehicle(v.id,true)){respawnBudget--;continue;}
    }
   }
  trackJourney(v,gameDt);
  if(['air_lift','air_cruise','air_land','warp_charge'].includes(v.phase)){advanceSkyVehicle(v);continue;}
  if(v.phase==='parking_in'){
   if(v.parkingStage)recoverArrivalFrontage(v);
   const done=advanceLot(v,simDt);
   const gateDistance=Math.hypot(v.lotPath[1].x-v.lotPath[0].x,v.lotPath[1].y-v.lotPath[0].y);
   if(v.lotDistance>=gateDistance+.3){recordEntranceArrival(v);release(v);}
   if(v.parkingStage){
    // Once inside the aisle, choose a free forward stall. If none is
    // currently usable, wait IN the lot and retry without occupying the road.
    if(done&&state.time>=(v.parkingReplanAt||0)){
     if(assignArrivalParking(v,true,true))v.parkingStage=false;
     else{v.parkingReplanAt=state.time+2;v.stopReason='อยู่ในลานจอด · หาช่องว่าง';}
    }
    updateTrafficSpatial(v);continue;
   }
   if(done)arrive(v,true);
   else if(state.time-v.lastMovedAt>=2&&state.time>=(v.parkingReplanAt||0)){
    if(!assignArrivalParking(v,true)){v.parkingReplanAt=state.time+2;v.stopReason='หาช่องจอดถัดไป';}
   }
   updateTrafficSpatial(v);continue;
  }
  if(v.phase==='parking_out'){
   if(v.mergeEscapeId){noteParkingBlock(v,'merge_escape_yield',{blockerVehicleId:v.mergeEscapeId});v.stopReason='ให้รถบนถนนที่ขวางกันผ่านก่อน';updateTrafficSpatial(v);continue;}
   if(!v.mergeCommitted&&!canCommitParkingMerge(v)){traceDeparture(v,'parking_merge_commit_waiting');v.stopReason='รอช่องว่างตลอดทางออก';updateTrafficSpatial(v);continue;}
   if(advanceLot(v,simDt)){
    if(!occupyParkingExit(v)){v.speed=0;v.stopReason='รอช่องถนนว่างก่อนออกจากลานจอด';updateTrafficSpatial(v);continue;}
    traceDeparture(v,'parking_merge_completed',{},'transition');
    const b=state.buildings.get(v.fromId);
    if(b){b.queue=b.queue.filter(id=>id!==v.id);b.parked.delete(v.citizenId);b.visitors.delete(v.citizenId);freeParkingSpace(b,v.citizenId);}
    const c=state.citizens.get(v.citizenId);
    if(c){c.location='travel';c.state=TRIPS[v.kind].name;}
    grandSignalRelease(v);v.grandCrossing=null;v.lotPath=null;v.lotReady=false;v.mergeExitActive=true;v.mergeGhostUntil=null;
    v.phase='driving';v.speed=0;v.wait=0;v.stopReason='';v.lastMovedAt=state.time;
    // The correct ground/air road cell was acquired before releasing the parking slot.
   }
   updateTrafficSpatial(v);continue;
  }
  if(v.mergeExitActive&&v.mergeEscapeId){v.speed=0;v.stopReason='ให้รถบนถนนที่ขวางกันผ่านก่อน';updateTrafficSpatial(v);continue;}
  if(missingRoute(v)){

   if(!Number.isFinite(v.routeMissingSince))v.routeMissingSince=state.time;
   if(state.time-v.routeMissingSince>NO_ROUTE_TIMEOUT){towVehicle(v.id);continue;}
  }
  const c=state.citizens.get(v.citizenId);
  if(v.phase==='gate_waiting'||v.phase==='departing'){
   v.wait+=gameDt;if(v.phase==='departing'&&!v.departureNoRoute){if(!prepareLotDeparture(v,simDt)){updateTrafficSpatial(v);continue;}updateTrafficSpatial(v);}if(v.retryAt>state.time)continue;
   const from=state.buildings.get(v.fromId);
   if(v.departureRouteVersion!==state.version||v.departureNoRoute&&!(v.nextDepartureRouteRetry>state.time)){if(routeBudget<=0||!routeChecks.has(v.id)){traceDeparture(v,'departure_route_check_deferred');continue;}routeBudget--;if(!checkDepartureRoute(v))continue;}
   if(v.departureNoRoute)continue;
   v.retryAt=state.time+.35;
   if(from){const ahead=[...parkingLotCars(from.id)].find(car=>car.id!==v.id&&car.fromId===from.id&&car.phase==='parking_out');if(ahead){noteParkingBlock(v,'shared_driveway_exit_in_progress',{blockerVehicleId:ahead.id});continue;}}
   if(!from){if(gateAttempt.has(v.path[0])){traceDeparture(v,'gate_entry_serialized');continue;}gateAttempt.add(v.path[0]);}
   const i=v.path[0],next=v.path[1];if(next==null){arrive(v);continue;}
   const d=dir(i,next),lane=plannedLane(v,0);
   if(from){
    // Only one vehicle per lot is in the street-merge corridor at once.
    // Clearance and a temporary driveway claim are checked before moving.
    const start=parkingPose(v),end=positionOnMotion(motionPlan(v),0);
    const t=CATALOG[from.key];
    // This building has ALREADY reached the centre-front exit.
    // Never send it back to the far-right garage spine and turn around.
    v.lotPath=t.stackedParking&&!['home_mahanakhon','home_mahanakhon_compact'].includes(from.key)?[
     start,lotPoint(from,t.plotWidth-.45,t.frontageV),
     lotPoint(from,t.frontageExitU,t.frontageV),end]:[start,end];
    v.lotDistance=0;v.lotReady=false;
    traceDeparture(v,'parking_exit_corridor_created',{},'transition');
    v.mergeCommitted=false;v.mergePolicy=2;v.mergeWaitSeconds=0;v.mergeAdmitted=null;v.mergeDrainStarted=false;v.mergeEscapeId=null;v.phase='parking_out';v.stopReason='รอช่องทางออกสู่ถนน';
    updateTrafficSpatial(v);continue;
   }
   // Keep the original cell -> physical clearance short-circuit order.
   if(!cellAvailable(i,d,lane,v.id)){
    traceDeparture(v,'gate_road_cell_rejected',{roadNode:i,roadLane:lane},'observed_rejection');
   }else if(!(physicalTrafficLimit(v,motionPlan(v),0,.01)>0)){
    traceDeparture(v,'gate_physical_entry_rejected',{
     roadNode:i,roadLane:lane,blockerVehicleId:v.lastPhysicalBlock?.ownerId??null,
     observedPhysical:!!v.lastPhysicalBlock},'observed_rejection');
   }else if(!occupy(v,0)){traceDeparture(v,'gate_road_cell_rejected');
   }else if(!tryCoreRoadStart(v)){release(v);traceDeparture(v,'core_entry_rejected');
   }else{
    traceDeparture(v,'gate_road_entry_admitted',{},'transition');
    if(c){c.location='travel';c.state=TRIPS[v.kind].name;}
    v.phase='driving';v.speed=0;v.stopReason='';if(c?.tourist)touristEnter(c,v);
    occupy(v,0);v.wait=0;v.lastMovedAt=state.time;updateTrafficSpatial(v);
   }
   continue;
  }
  if(v.phase==='stuck'){v.wait+=gameDt;v.speed=0;if(routeBudget>0&&routeChecks.has(v.id)&&recoveryDue(v)){routeBudget--;recoverVehicle(v);}continue;}
  if(v.routeCheckedVersion!==state.version){v.routeCheckedVersion=state.version;if(!remainingRouteValid(v)){if(v.kind==='intercity')cancelVehicle(v);else strandVehicle(v,'เส้นทางเดิมขาด');continue;}}
  if(v.pos+1>=v.path.length){arrive(v);continue;}
  if(emergencyAlerts.length&&v.kind!=='intercity')emergencyRightReroute(v,emergencyAlerts);
  attemptAdaptiveLaneChange(v);
  if(v.mergeGhostUntil!=null&&motionDistance(v)>=v.mergeGhostUntil-1e-8)v.mergeGhostUntil=null;
  // Recover our own reservation as occupancy without stealing another owner's cell.
  if(!v.occKey&&state.roads.has(v.path[v.pos]))occupy(v,v.pos);
  const plan=motionPlan(v),initial=motionDistance(v,plan),type=ROADS[state.roads.get(v.path[v.pos]).type];
  let s=initial;refreshMotionReservations(v,plan,s);
  const barrier=motionBarrier(v,plan,s),braking=4.8*(['speed','smart'].includes(v.vehicleTech)?3:1),acceleration=2.8*(['speed','smart'].includes(v.vehicleTech)?3:1);
  let target=type.speed*.9*(['speed','smart'].includes(v.vehicleTech)?3:1);
  for(const turn of plan.turns){
   if(s>=turn.endDistance)continue;
   const cornerSpeed=Math.max(.65,Math.sqrt(2.8*turn.radius));
   target=Math.min(target,Math.sqrt(cornerSpeed*cornerSpeed+2*braking*Math.max(0,turn.startDistance-s)));
  }
  if(Number.isFinite(barrier.limit))target=Math.min(target,Math.sqrt(2*braking*Math.max(0,barrier.limit-s)));
  const oldSpeed=Math.max(0,v.speed||0);
  v.speed=target>oldSpeed?Math.min(target,oldSpeed+acceleration*simDt):Math.max(target,oldSpeed-braking*simDt);
  let budget=(oldSpeed+v.speed)*.5*simDt,blocked=barrier.limit<=s+1e-9?barrier.reason:'',transitions=0,blockingGate=barrier;
  while(budget>1e-10&&state.vehicles.has(v.id)&&transitions<64){
   if(v.pos+1>=v.path.length){arrive(v);break;}
   const gate=motionBarrier(v,plan,s,budget),end=plan.nodes[v.pos+1],remaining=Math.max(0,end-s);
   const step=Math.min(budget,remaining,Math.max(0,gate.limit-s));
   if(step>0){s+=step;budget-=step;v.progress=Math.min(1,(s-plan.nodes[v.pos])/Math.max(1e-10,end-plan.nodes[v.pos]));}
   if(s>=end-1e-9){
    const nextPos=v.pos+1,d=motionDirection(v.path,nextPos),lane=plannedLane(v,nextPos);
    if(!roadTraversalAvailable(v,nextPos)){blocked=gate.reason||'รถคันหน้าขวาง';v.speed=0;break;}
    // Pair-specific recovery never steals the parking car's logical lane.
    release(v,true);v.pos=nextPos;v.progress=0;
    const roadKey=trafficCellKey(v,v.path[nextPos],d,lane);
    occupy(v,v.pos,roadKey);
    transitions++;
    const loadedRoad=state.roads.get(v.path[v.pos]);loadedRoad.load=Math.min(1.2,loadedRoad.load+.15);markRoadDecay(loadedRoad);
    refreshMotionReservations(v,plan,s,initial);
    if(v.pos===v.path.length-1){arrive(v);break;}
   }else if(step<1e-10||s>=gate.limit-1e-9){
    blocked=gate.reason;blockingGate=gate;
    // Keep velocity from actual rolling progress when following a moving car.
    // A truly stopped car, red light or occupied junction still stops at zero.
    const rolled=s-initial;
    v.speed=rolled>1e-7&&simDt>1e-8&&
      (blocked==='เว้นระยะรถ'||blocked==='รถคันหน้าขวาง')
      ?Math.min(v.speed,rolled/simDt):0;
    break;
   }
  }
  if(!state.vehicles.has(v.id)||v.phase==='parking_in')continue;
  refreshMotionReservations(v,plan,s,initial);
  if(s-initial>1e-7)v.lastMovedAt=state.time;
  if(blocked&&s-initial<1e-7){
   v.wait+=gameDt;v.stopReason=blocked;rememberTrafficWait(v,plan,s,blockingGate);if(bugCaptureEnabled){v.lastStoppedBarrier={gameTime:state.time,reason:blocked,node:v.path[v.pos],distance:s,limit:barrier.limit,speed:v.speed};rememberVehicleStop(v,plan,s,blocked);}const waitingRoad=state.roads.get(v.path[v.pos]);waitingRoad.wait=Math.min(10,waitingRoad.wait+simDt);markRoadDecay(waitingRoad);
  }else{v.wait=0;v.stopReason=blocked||'';trafficWaits.delete(v);}
  updateTrafficSpatial(v);
  }finally{updateParkingRoadSpatial(v);queueVehicleApproaches(v);}
 }
 advanceCoreRoad(simDt,gameDt);
 processTrafficDeadlocks(simDt);processJunctionTows(simDt);
 trafficSpatial.lots=null;trafficSpatial.parkingGrid=null;trafficSpatial.physicalMemo=null;
 trafficSpatial=null;parkingMerges=[];parkingClaimMap.clear();parkingGateByVehicle.clear();
 for(const [key,res]of state.reservations){if(res.passes){res.passes=res.passes.filter(p=>p.until>=state.time&&state.vehicles.has(p.id));if(res.passes.length)res.id=res.passes[0].id;else state.reservations.delete(key);}else if(res.until<state.time||!state.vehicles.has(res.id))state.reservations.delete(key);}
}
function daily({forfeitIncome=false}={}){
 syncCitizenVehicleTech();reconcile();
 const p=ensurePerformance(),previousFactor=p.incomeFactor;
 if(performanceDay()<=p.current.day)return;
 settleExpiredMissionResults();
 const closedDay=Math.floor(state.time/1440)-1;
 const s=computeStats(closedDay),gross=s.tax+s.business;
 const paid=forfeitIncome?-s.maint:gross*previousFactor-s.maint;
 const hudOpeningMoney=state.money; // Closing balance immediately before the 06:00 settlement.
 state.money=Math.max(-10000,state.money+paid);
 closePerformanceDay();
 missionFinishDay(performanceDay(),{...s,tax:forfeitIncome?0:s.tax*previousFactor,business:forfeitIncome?0:s.business*previousFactor},paid);
 missionDay().hudOpeningMoney=hudOpeningMoney;
 for(const b of state.buildings.values())b.arrivals=0;
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed)continue;assignJob(c);
  if(c.profile.trait!==3&&!c.workId){c.unemployed++;c.problem='ไม่มีงานรองรับ';}else c.unemployed=0;
  c.lastTax=workTax(c,closedDay);c.pain=0;c.failKinds.clear();
  scheduleDay(c,Math.floor(state.time/1440));scheduleDay(c,Math.floor(state.time/1440)+1);
 }
 addNews(forfeitIncome?'ข้ามวัน · งดรายได้ประจำวัน · ค่าบำรุงรักษา '+money(s.maint)+' · สุทธิ '+money(paid):'สรุปรอบ 06:00 · รายได้ '+Math.round(previousFactor*100)+'% · สุทธิ '+money(paid));
 window.SMGameCreatorActivity?.('progress');
}

function reconcile(){syncParkingSlots();for(const b of state.buildings.values()){b.reservedResidents=0;b.reservedService=0;}for(const v of state.vehicles.values()){const b=state.buildings.get(v.toId);if(b){if(v.residentReservation)b.reservedResidents++;if(v.serviceReservation)b.reservedService++;}}}
function incidentParkingOverlap(v){
 const lot=v.lotBuilding??v.fromId??v.toId,pose=vehiclePosition(v);
 if(lot==null||!pose)return false;
 for(const other of parkingLotCars(lot)){
  if(other.id===v.id||!sameTrafficLayer(v,other)||
   !['departing','parking_in','parking_out'].includes(other.phase)||
   (other.lotBuilding??other.fromId??other.toId)!==lot||incidentStoppedFor(other)<INCIDENT_STALL_MINUTES)continue;
  const p=vehiclePosition(other);if(p&&!starterParkingOverlapAllowed(v,other,pose,p)&&lotCarsOverlap(pose,p,0))return true;
 }
 return false;
}
function autoRescueIncidents(){
 // The incident scan has already selected roots; max 2 interventions per tick.
 let budget=2;
 for(const incident of [...incidentCases.values()]){
  if(!budget)break;
  const root=incidentRescueVehicle(incident);
  if(!root||incidentStoppedFor(root)<INCIDENT_AUTO_RESCUE_MINUTES)continue;
  // Defensive recheck: an incident's root may have become an ordinary
  // moving-road queue between the last 3-minute scan and this tick.
  if(!missingRoute(root)&&(
    root.phase==='gate_waiting'||
    root.phase==='driving'&&incidentNormalWait(root)&&!mutualPhysicalDeadlock(root)
  ))continue;
  if(!missingRoute(root)&&['departing','parking_in','parking_out'].includes(root.phase)&&incidentNormalWait(root)&&!incidentParkingOverlap(root))continue;
  if(respawnVehicle(root,'incident_recovery')||towVehicle(root.id,true))budget--;
 }
}
function eventCanStartTrip(c,e){
 if(!c||c.removed||c.vehicleId||!c.resident&&!c.tourist)return false;
 if(e.action==='lifeNext')return false;
 if(!e.life&&e.action==='home'&&c.locationId===c.homeId)return false;
 if(!e.life&&e.action==='work'&&c.workId!=null&&c.locationId===c.workId&&state.buildings.get(c.workId)?.workers.has(c.id))return false;
 return true;
}
function dispatchDueEvents(gameDt,oldTime){
 // Credits follow elapsed game time, not render callbacks. Idle credit is
 // capped so a saved/quiet city cannot later release an unlimited trip burst.
 if(!eventDispatchBudget||eventDispatchBudget.owner!==state||Math.abs(eventDispatchBudget.time-oldTime)>1e-7)
  eventDispatchBudget={owner:state,time:oldTime,actions:0,trips:0};
 const budget=eventDispatchBudget;
 budget.time=state.time;
 budget.actions=Math.min(EVENT_ACTION_CAP,budget.actions+gameDt*EVENT_ACTIONS_PER_MINUTE);
 budget.trips=Math.min(EVENT_TRIP_CAP,budget.trips+gameDt*EVENT_TRIPS_PER_MINUTE);
 const deferred=[];let scanned=0,actions=0,trips=0;
 while(state.events.length&&state.events[0].at<=state.time&&scanned<EVENT_ACTION_CAP&&actions<EVENT_ACTION_CAP&&trips<EVENT_TRIP_CAP&&budget.actions>=1-1e-9){
  const e=eventPop(),c=state.citizens.get(e.citizenId);scanned++;
  if(eventCanStartTrip(c,e)&&(budget.trips<1-1e-9||trips>=EVENT_TRIP_CAP)){deferred.push(e);continue;}
  const before=eventTripSerial;
  runAction(c,e.action,e);
  const started=Math.max(0,eventTripSerial-before);
  budget.actions=Math.max(0,budget.actions-1);budget.trips=Math.max(0,budget.trips-started);
  actions++;trips+=started;
 }
 for(const e of deferred)eventPush(e);
}
// Only roads with a value above the original decay threshold need work.
let roadDecayIndex=null;
function markRoadDecay(road){
 if(roadDecayIndex?.roads===state.roads&&roadDecayIndex.version===state.version)roadDecayIndex.active.add(road);
}
function decayActiveRoads(loadDecay,waitDecay){
 if(roadDecayIndex?.roads!==state.roads||roadDecayIndex.version!==state.version){
  roadDecayIndex={roads:state.roads,version:state.version,active:new Set()};
  for(const r of state.roads.values())if(r.load>.001||r.wait>.001)roadDecayIndex.active.add(r);
 }
 for(const r of roadDecayIndex.active){
  if(r.load>.001)r.load*=loadDecay;
  if(r.wait>.001)r.wait*=waitDecay;
  if(!(r.load>.001||r.wait>.001))roadDecayIndex.active.delete(r);
 }
}
function tick(dt){if(STUDIO_SANDBOX)return studioSandboxTick(dt);if(!state.speed)return;const old=state.time,gameDt=dt*GAME_MINUTES_PER_SECOND*state.speed*NORMAL_SPEED_SCALE;state.time+=gameDt;smartSignalStep();if(performanceDay(old)!==performanceDay())daily();if(Math.floor(old/1440)!==Math.floor(state.time/1440))window.SMGameCreatorActivity?.('progress');if(guide?.city!==state&&mayorEngine&&mayorEngine.needsAdvance(state.mayor,state.time))mayorAdvance();dispatchDueEvents(gameDt,old);
if(state.time-state.lastImmigration>=1){state.lastImmigration=state.time;immigration();}
if(Math.floor(old/2)!==Math.floor(state.time/2)){let n=0;for(const c of state.citizens.values()){if(c.pending&&!c.pending.life&&c.pending.next<=state.time&&n++<80){const p=c.pending;if(p.expires<state.time){c.pending=null;continue;}runAction(c,p.action,p);}}}
if(state.time-state.lastPass>=90){state.lastPass=state.time;if(state.gates.length===4&&computeStats().pop<1200&&state.vehicles.size<3600){const index=Math.floor(state.time/90)%4;createTrip(null,'pass',null,null,state.gates[index],state.gates[(index+2)%4],null);}}
updateIntercityFreight();updateNightDeliveries();advanceVehicles(dt*NORMAL_SPEED_SCALE,gameDt);updateTourism(gameDt);updateCityActivity();refreshComplaints();scanIncidents();autoRescueIncidents();trafficPairCollect();const decayDt=gameDt/(GAME_MINUTES_PER_SECOND*NORMAL_SPEED_SCALE),loadDecay=Math.pow(.90,decayDt*4),waitDecay=Math.pow(.72,decayDt*4);decayActiveRoads(loadDecay,waitDecay);if(state.stats.happy<70&&state.time-(state.lastHappyAlert||0)>180){addNews('คนใหม่หยุดย้ายเข้า ช่วยแก้ปัญหาให้ Performance ตั้งแต่ 70%');state.lastHappyAlert=state.time;}}
// Road-width footprints can cover a missing centerline node. Do not snap
// interior gaps away when rebuilding a road.
function roadConstructionAnchor(i){
 if(state.roads.has(i))return i;
 const [x,y]=xy(i),has=(dx,dy)=>valid(x+dx,y+dy)&&state.roads.has(id(x+dx,y+dy));
 if((has(-1,0)&&has(1,0))||(has(0,-1)&&has(0,1)))return i;
 return owner(i);
}
function lineCells(a,b){
 let [x,y]=xy(a),[u,v]=xy(b);
 const horizontal=Math.abs(u-x)>=Math.abs(v-y);
 if(horizontal)v=y;else u=x;
 if(x===u&&y===v&&!state.roads.has(id(x,y))){
  for(const [dx,dy]of [[1,0],[0,1]])if(valid(x-dx,y-dy)&&valid(x+dx,y+dy)&&state.roads.has(id(x-dx,y-dy))&&state.roads.has(id(x+dx,y+dy)))return[id(x-dx,y-dy),id(x,y),id(x+dx,y+dy)];
 }
 const sx=Math.sign(u-x),sy=Math.sign(v-y);
 if(sx||sy){
  const start=owner(id(x,y)),end=owner(id(u,v)),[ax,ay]=xy(start),[bx,by]=xy(end);
  if(!state.roads.has(id(x,y))&&state.roads.has(start)&&(horizontal?ay===y&&(ax-x)*sx<0:ax===x&&(ay-y)*sy<0)){x=ax;y=ay;}
  else if(!state.roads.has(id(x,y))&&valid(x-sx,y-sy)&&state.roads.has(id(x-sx,y-sy))){x-=sx;y-=sy;}
  if(!state.roads.has(id(u,v))&&state.roads.has(end)&&(horizontal?by===v&&(bx-u)*sx>0:bx===u&&(by-v)*sy>0)){u=bx;v=by;}
  else if(!state.roads.has(id(u,v))&&valid(u+sx,v+sy)&&state.roads.has(id(u+sx,v+sy))){u+=sx;v+=sy;}
 }
 const steps=Math.max(Math.abs(u-x),Math.abs(v-y)),result=[];
 for(let n=0;n<=steps;n++){const xx=Math.round(x+(u-x)*(steps?n/steps:0)),yy=Math.round(y+(v-y)*(steps?n/steps:0));if(valid(xx,yy))result.push(id(xx,yy));}
 return result;
}
function roadHoverCells(i){const a=roadConstructionAnchor(i);return lineCells(a,a);}
// Validate the final road classes before construction or widening. Existing
// legacy links are not modified; only newly created incompatible links fail.
const ROAD_SIZE_CONNECTION_ERROR='ถนนเล็กไม่สามารถสร้างแยกกับถนนใหญ่ได้ โปรดเชื่อมถนนกลาง';
function roadSizeConnectionError(roads,cells,type){
 const selected=new Set(cells),kind=node=>{
  const old=roads.get(node)?.type;
  return selected.has(node)&&(!old||ROADS[type].lanes>ROADS[old].lanes)?type:old;
 };
 const forbidden=(a,b)=>(a==='small'&&b==='large')||(a==='large'&&b==='small');
 const affected=new Set(selected),added=new Map();
 for(const node of selected){
  const old=roads.get(node);
  if(!old||old.type===kind(node))continue;
  for(const next of old.links){
   affected.add(next);
   if(forbidden(kind(node),kind(next))&&!forbidden(old.type,roads.get(next)?.type))return ROAD_SIZE_CONNECTION_ERROR;
  }
 }
 // New direct transitions are checked in either direction.
 for(let i=1;i<cells.length;i++){
  const a=cells[i-1],b=cells[i];
  if(a===b)continue;
  if(forbidden(kind(a),kind(b))&&(!roads.get(a)?.links.has(b)||!forbidden(roads.get(a)?.type,roads.get(b)?.type)))return ROAD_SIZE_CONNECTION_ERROR;
  for(const [p,q]of [[a,b],[b,a]]){
   if(!added.has(p))added.set(p,new Set(roads.get(p)?.links||[]));
   added.get(p).add(q);
  }
 }
 // A medium tile at the center cannot hide a direct small/large
 // intersection. A separate stretch of medium road between junctions
 // is legal, and medium roads can connect to either size.
 for(const node of affected){
  const before=roads.get(node)?.links||new Set(),after=added.get(node)||before;
  if(after.size<3)continue;
  const members=[node,...after],small=members.filter(n=>kind(n)==='small'),large=members.filter(n=>kind(n)==='large');
  if(!small.length||!large.length)continue;
  for(const a of small)for(const b of large){
   // Do not dismantle legacy intersections. Reject only new mixed pairs
   // or a newly created junction, including a one-cell road upgrade.
   if(before.size<3||(a!==node&&!before.has(a))||(b!==node&&!before.has(b))||roads.get(a)?.type!=='small'||roads.get(b)?.type!=='large')return ROAD_SIZE_CONNECTION_ERROR;
  }
 }
 return null;
}

const ROAD_MIXED_BEND_ERROR='ถนนคนละประเภท ห้ามเชื่อมที่มุมโค้งหรือใกล้โค้งเกินไป · เว้นแนวตรงอย่างน้อย 3 บล็อกก่อนเปลี่ยนประเภท';
const ROAD_MIXED_BEND_MIN=3;
// Validate final road classes and links locally, without changing old saves.
function roadMixedBendError(roads,cells,type){
 const selected=new Set(cells),added=new Map(),changed=new Set();
 const beforeKind=n=>roads.get(n)?.type;
 const afterKind=n=>{const old=beforeKind(n);return selected.has(n)&&(!old||ROADS[type].lanes>ROADS[old].lanes)?type:old;};
 const beforeLinks=n=>roads.get(n)?.links||new Set();
 const afterLinks=n=>added.get(n)||beforeLinks(n);
 for(const n of selected)if(beforeKind(n)!==afterKind(n))changed.add(n);
 for(let i=1;i<cells.length;i++){
  const a=cells[i-1],b=cells[i];if(a===b||beforeLinks(a).has(b))continue;
  changed.add(a);changed.add(b);
  for(const [p,q] of [[a,b],[b,a]]){if(!added.has(p))added.set(p,new Set(beforeLinks(p)));added.get(p).add(q);}
 }
 if(!changed.size)return null;
 const local=new Set(changed);let frontier=[...changed];
 for(let k=0;k<ROAD_MIXED_BEND_MIN;k++){
  const next=[];for(const n of frontier)for(const q of new Set([...beforeLinks(n),...afterLinks(n)]))if(!local.has(q)){local.add(q);next.push(q);}
  frontier=next;
 }
 const delta=(a,b)=>{const [x,y]=xy(a),[u,v]=xy(b);return [u-x,v-y];};
 const straight=(a,b,c)=>{const [dx,dy]=delta(a,b),[ex,ey]=delta(b,c);return dx===ex&&dy===ey&&Math.abs(dx)+Math.abs(dy)===1;};
 function violations(node,kind,links){
  const arms=[...links(node)],out=new Map();
  if(arms.length!==2||straight(arms[0],node,arms[1]))return out;
  const [dx,dy]=delta(node,arms[0]),[ex,ey]=delta(node,arms[1]);
  if(Math.abs(dx)+Math.abs(dy)!==1||Math.abs(ex)+Math.abs(ey)!==1||dx*ex+dy*ey!==0)return out;
  for(const arm of arms){
   let a=node,b=arm;
   for(let distance=0;distance<ROAD_MIXED_BEND_MIN;distance++){
    const ka=kind(a),kb=kind(b);
    if(ka&&kb&&ka!==kb){const key=Math.min(a,b)+':'+Math.max(a,b)+':'+(a<b?ka+':'+kb:kb+':'+ka);out.set(key,distance);}
    const next=[...links(b)].find(c=>c!==a&&straight(a,b,c));
    if(next===undefined)break;
    a=b;b=next;
   }
  }
  return out;
 }
 for(const n of local){
  const after=violations(n,afterKind,afterLinks);if(!after.size)continue;
  const before=violations(n,beforeKind,beforeLinks);
  for(const [edge,distance] of after)if(!before.has(edge)||distance<before.get(edge))return ROAD_MIXED_BEND_ERROR;
 }
 return null;
}

// Evaluate the proposed graph, including links between already built tiles.
function roadBuildingJunctionError(cells,type,adds){
 const selected=new Set(cells),beforeKind=n=>state.roads.get(n)?.type;
 const afterKind=n=>{const old=beforeKind(n);return selected.has(n)&&(!old||ROADS[type].lanes>ROADS[old].lanes)?type:old;};
 const beforeLinks=n=>state.roads.get(n)?.links||new Set(),afterLinks=n=>adds.get(n)||beforeLinks(n);
 const affected=new Set(adds.keys());
 for(const n of selected)if(beforeKind(n)!==afterKind(n)){
  affected.add(n);for(const k of afterLinks(n))affected.add(k);
 }
 for(const node of affected){
  const after=afterLinks(node),before=beforeLinks(node),kind=afterKind(node);
  if(!kind||after.size<3)continue;
  const newLink=[...after].some(n=>!before.has(n));
  const beforeCells=new Set(beforeKind(node)?junctionBuildingCells(node,beforeKind(node),before,beforeKind):[]);
  const afterCells=junctionBuildingCells(node,kind,after,afterKind);
  for(const tile of afterCells){
   if(!newLink&&beforeCells.has(tile))continue; // leave unrelated legacy parcels untouched
   const buildingId=state.buildGrid[tile],b=state.buildings.get(buildingId);
   if(b&&CATALOG[b.key])return ROAD_BUILDING_JUNCTION_ERROR;
  }
 }
 return null;
}
function checkRoad(cells,type){let cost=0;const t=ROADS[type];if(!cells.length)return{error:'เลือกตำแหน่งถนนบนแผนที่'};const bendError=roadMixedBendError(state.roads,cells,type);if(bendError)return{error:bendError};const sizeError=roadSizeConnectionError(state.roads,cells,type);if(sizeError)return{error:sizeError};const centerline=new Set(cells);for(const i of cells)if(!state.roads.has(i)&&state.footprint[i]>=0&&!centerline.has(state.footprint[i]))return{error:'แนวถนนซ้อนขอบถนนเดิม ลากให้เชื่อมตรงกลางหรือขยับแนวถนนค่ะ'};const newRoadSideTiles=new Set();
for(const i of cells){
 const [x,y]=xy(i),r=state.roads.get(i),w=Math.max(roadClearanceWidth(t),r?roadClearanceWidth(ROADS[r.type]):0),lo=Math.floor(w/2);
 if((!r||ROADS[type].lanes>ROADS[r.type].lanes)&&roadVisualCoveredCells(i,type).some(j=>{const [xx,yy]=xy(j);return !sheetUnlocked(xx,yy);}))return{error:MAP_SHEET_LOCK_MESSAGE};
 if(!r&&isPhuketWaterTile(x,y))return{error:'พื้นที่ในทะเลสร้างถนนเพิ่มไม่ได้ค่ะ · เชื่อมจากถนนบนเกาะหรือสะพานหลักนะคะ'};
 const oldWidth=r?roadClearanceWidth(ROADS[r.type]):0,oldLo=Math.floor(oldWidth/2),expanding=!r||ROADS[type].lanes>ROADS[r.type].lanes;
 for(let yy=y-lo;yy<y+w-lo;yy++)for(let xx=x-lo;xx<x+w-lo;xx++){
  if(!valid(xx,yy))continue;
  const tile=id(xx,yy);
  if(state.buildGrid[tile]>=0&&(!r||(expanding&&!(xx>=x-oldLo&&xx<x+oldWidth-oldLo&&yy>=y-oldLo&&yy<y+oldWidth-oldLo))))return{error:'ถนนทับพื้นที่อาคาร เลือกแนวถนนใหม่ค่ะ'};
  // Existing building/parking overlap uses the same legacy clearance grid.
 }
 if(expanding){
  const oldVisual=r?new Set(roadVisualCoveredCells(i,r.type)):null;
  for(const tile of roadVisualCoveredCells(i,type))if(!oldVisual?.has(tile)&&!state.homeSideRoadFootprint?.[tile])newRoadSideTiles.add(tile);
 }
 cost+=r?Math.max(0,t.cost-ROADS[r.type].cost):t.cost;
}
// Newly occupied roadway is checked; legacy saves are not rewritten.
if(newRoadSideTiles.size)for(const b of state.buildings.values()){
 if(!CATALOG[b.key])continue;
 for(const tile of homeSideClearanceCells(b))if(newRoadSideTiles.has(tile))return{error:HOME_SIDE_CLEARANCE_ERROR};
}
const adds=new Map();for(let k=1;k<cells.length;k++){const a=cells[k-1],b=cells[k];if(a===b)continue;const pa=xy(a),pb=xy(b);if(pa[0]!==pb[0]&&pa[1]!==pb[1])return{error:'แนวถนนต้องตรงเข้าจุดเชื่อม ลองลากจากกลางถนนเดิมค่ะ'};for(const[p,q]of[[a,b],[b,a]]){if(!adds.has(p))adds.set(p,new Set(state.roads.get(p)?.links||[]));adds.get(p).add(q);if(adds.get(p).size>4)return{error:'จุดเชื่อมนี้มีถนนเกิน 4 แขนง ลองขยับแนวถนนค่ะ'};}}
const buildingJunctionError=roadBuildingJunctionError(cells,type,adds);if(buildingJunctionError)return{error:buildingJunctionError};
const minimumJunctionSpacing=4;
for(const [node,links] of adds){
 if(links.size<3||(state.roads.get(node)?.links.size??0)>=3)continue;
 const [x,y]=xy(node);
 for(let dy=1-minimumJunctionSpacing;dy<minimumJunctionSpacing;dy++){
  const reach=minimumJunctionSpacing-1-Math.abs(dy);
  for(let dx=-reach;dx<=reach;dx++){
   if((!dx&&!dy)||!valid(x+dx,y+dy))continue;
   const nearby=id(x+dx,y+dy);
   if((adds.get(nearby)?.size??state.roads.get(nearby)?.links.size??0)>=3)
    return{error:'แยกใกล้เกินไป · จุดกึ่งกลางแยกต้องห่างกันอย่างน้อย 4 บล็อกค่ะ'};
  }
 }
}
if(state.money<0||state.money-cost< -10000)return{error:'งบประมาณไม่พอ ลองถนนสั้นลงหรือรอรายรับวันถัดไปค่ะ'};return{cost};}
// A detached road graph gives both renderers the same geometry as construction.
// Never install preview nodes into the live city or charge until confirmation.
// Mouse/pen: click a start, move freely, then click the end.
// Touch retains the existing press-and-drag gesture.
function roadDrawHint(type,active=false,error=null){
 return error|| (active?'เลื่อนเมาส์ดูแนวถนน · คลิกจุดปลายเพื่อสร้าง · Esc ยกเลิก':`คลิกจุดเริ่ม แล้วเลื่อนเมาส์ · ${ROADS[type].name} ${ROADS[type].lanes} เลน · หน้าจอสัมผัสลากได้`);
}
function activeRoadDraw(){
 return roadDrawAnchor?.state===state&&roadDrawAnchor.type===tool?roadDrawAnchor:null;
}
function roadDrawCells(anchor,x,y){
 if(!anchor||!valid(x,y))return null;
 return lineCells(anchor.node,id(x,y));
}
function finishMouseRoad(d,x,y){
 const p=world(x,y),ix=Math.floor(p[0]),iy=Math.floor(p[1]);
 if(!valid(ix,iy))return;
 const current=activeRoadDraw();
 if(current){
  // Dragging the second press is only another preview, never a build.
  if(d.moved)return;
  const cells=roadDrawCells(current,ix,iy),check=checkRoad(cells,tool);
  if(check.error){toast(check.error);return;}
  roadDrawAnchor=null;roadPreviewCache=null;$('hint').textContent=roadDrawHint(tool);
  buildRoad(cells,tool);
  return;
 }
 if(!valid(d.x,d.y))return;
 const start=roadConstructionAnchor(id(d.x,d.y));
 roadDrawAnchor={state,type:tool,node:start};
 roadPreviewCache=null;$('hint').textContent=roadDrawHint(tool,true);
}
function getRoadPreview(){
 const anchor=activeRoadDraw(),mouseCells=anchor&&hover&&!drag?.pan?roadDrawCells(anchor,hover.x,hover.y):null;
 const request=pendingRoadPreview||(ROADS[tool]&&!drag?.pan?(mouseCells?.length?{type:tool,cells:mouseCells}:!anchor&&(drag?.cells?.length||(hover&&valid(hover.x,hover.y)))?{type:tool,cells:drag?.cells||roadHoverCells(id(hover.x,hover.y))}:null):null);
 if(!request)return null;
 const {cells,type}=request,key=[state.version,state.buildings.size,state.buildingVisualVersion||0,state.mapExpansion?.revision||0,type,cells.join(',')].join(':');
 if(roadPreviewCache?.source===state&&roadPreviewCache.key===key)return roadPreviewCache.plan;
 const live=state,roads=new Map(live.roads),xs=cells.map(i=>i%300),ys=cells.map(i=>Math.floor(i/300));
 for(const i of cells){const r=roads.get(i);roads.set(i,r?{...r,links:new Set(r.links)}:{type,main:false,links:new Set(),load:0,wait:0});if(ROADS[type].lanes>ROADS[roads.get(i).type].lanes)roads.get(i).type=type;}
 for(let k=1;k<cells.length;k++){roads.get(cells[k-1]).links.add(cells[k]);roads.get(cells[k]).links.add(cells[k-1]);}
 const planned={...live,roads,junctionCache:new Map(),junctionLayoutCache:new Map(),gates:live.gates},layouts=new Map(),counts=new Map();
 const minX=Math.min(...xs)-8,maxX=Math.max(...xs)+8,minY=Math.min(...ys)-8,maxY=Math.max(...ys)+8,local=new Map();
 try{state=planned;for(const [i,r]of roads){const x=i%300,y=Math.floor(i/300);if(x<minX||x>maxX||y<minY||y>maxY)continue;local.set(i,r);layouts.set(i,junctionDetails(i));counts.set(i,junction(i));}}finally{state=live;}
 // Layouts use the full graph; clip only boundary links in the local drawing.
 for(const [i,r]of local)local.set(i,{...r,links:new Set([...r.links].filter(n=>local.has(n)))});
 const junctionPreview=i=>counts.get(i)||0;junctionPreview.details=i=>layouts.get(i);
 const previewEnds=turnaroundEnds(planned,i=>layouts.get(i));junctionPreview.turnarounds=()=>previewEnds;junctionPreview.details.turnarounds=()=>previewEnds;junctionPreview.turnaroundPaintCuts=turnaroundPaintCuts;junctionPreview.trimTurnaroundPaint=trimTurnaroundPaint;junctionPreview.roadArtLayout=roadArtLayout;junctionPreview.roadArtBendGuide=roadArtBendGuide;junctionPreview.roadArtTerminals=roadArtTerminals;junctionPreview.roadArtTerminalArc=roadArtTerminalArc;junctionPreview.roadArtSurfaceCuts=roadArtSurfaceCuts;
 const upgrading=cells.some(i=>live.roads.has(i)&&ROADS[type].lanes>ROADS[live.roads.get(i).type].lanes);
 const plan={key,state:{...planned,roads:local},junction:junctionPreview,error:checkRoad(cells,type).error,cells,type,upgrading};
 roadPreviewCache={source:live,key,plan};return plan;
}
function buildRoad(cells,type,confirmed=false){if(mayorGuard())return false;const check=checkRoad(cells,type);if(check.error){toast(check.error);return false;}if(!confirmed){confirmAction('สร้าง'+ROADS[type].name,`ความยาว ${cells.length} ช่อง · ${ROADS[type].lanes} เลน<br>ค่าก่อสร้าง ${money(check.cost)}<br>อาคารจะวางทับพื้นที่ถนนไม่ได้`,()=>buildRoad(cells,type,true));pendingRoadPreview={cells:[...cells],type};$('dialog').classList.add('road-preview-confirm');const endpoint=cells[cells.length-1];positionConstructionAtWorld(endpoint%W,Math.floor(endpoint/W));return;}const changed=[];for(const i of cells){const r=state.roads.get(i);if(!r){state.roads.set(i,{type,main:false,links:new Set(),load:0,wait:0});changed.push(i);}else if(ROADS[type].lanes>ROADS[r.type].lanes){r.type=type;changed.push(i);}}for(let k=1;k<cells.length;k++)link(cells[k-1],cells[k]);state.money-=check.cost;missionMoney('roadCost',check.cost);missionCount('roadsBuilt',changed.length);roadChanged(changed);toast('สร้างถนนแล้ว · '+money(check.cost));updateUI();return true;}
function roadChanged(cells,removedRoads=null){
 if(coreRoadRequested)coreRoadTakeCheckpoints();
 const previousAISlots=new Map();
 for(const [node,st]of state.signals)if(st.mode==='smart')previousAISlots.set(node,state.signalSlotCache?.get(node)||null);
 // Construction mutates road classes before notifying us. Cached plans still
 // describe the pre-edit geometry and are the only authoritative live poses.
 const anchors=[];
 for(const v of state.vehicles.values())if(v.phase==='driving'&&!v.lotPath&&!v.coreRoadResume){
  const plan=motionPlans.get(v);if(!plan||plan.path!==v.path)continue;
  const s=motionDistance(v,plan),pose=positionOnMotion(plan,s),piece=plan.pieces.find(p=>s<=p.endDistance+1e-8);
  const u=piece?piece.startU+Math.max(0,Math.min(1,(s-piece.startDistance)/Math.max(1e-10,piece.length)))*(piece.endU-piece.startU):plan.route[v.pos]||0;
  anchors.push({v,path:v.path,pos:v.pos,u,pose,terminalPos:plan.turns.find(t=>t.terminalShape&&s>=t.startDistance&&s<t.endDistance)?.pos});
 }
 state.version++;roadPreviewCache=null;buildingPlacementCache=null;renderer3d?.invalidateRoads?.();state.routeCache.clear();state.junctionCache.clear();state.junctionLayoutCache?.clear();state.signalSlotCache?.clear();for(const node of state.signals.keys())if(junction(node)<3){if(!returnAISignalCredit(node))state.signals.delete(node);}nextAISignalPoll=-Infinity;rebuildFootprint();for(const b of state.buildings.values())b.access=accessFor(b);
 for(const node of previousAISlots.keys())normalizeAISignalTopology(node,previousAISlots.get(node));
 // Road removal is allowed under a car: transfer ONLY vehicles physically
 // occupying a deleted road tile to a city gate, keeping their destination.
 // Existing routes elsewhere retain their normal repair behaviour.
 if(removedRoads?.size)for(const car of [...state.vehicles.values()]){
  if(!['driving','stuck','parking_in','parking_out'].includes(car.phase))continue;
  const current=car.path?.[car.pos],occupied=car.occKey?Number(car.occKey.replace(/^air:/,'').split(':')[0]):null;
  if(removedRoads.has(current)||removedRoads.has(occupied)){delete car.coreRoadResume;respawnVehicle(car,'demolition');}
 }
 let budget=2;
 for(const v of state.vehicles.values()){if(['departing','gate_waiting'].includes(v.phase)){v.retryAt=0;continue;}if(v.phase==='parking_in'||v.phase==='parking_out'||v.coreRoadResume)continue;if(v.phase!=='stuck'&&!remainingRouteValid(v))strandVehicle(v,'เส้นทางเดิมขาด');if(v.phase==='stuck'){v.nextRouteRetry=state.time;if(budget-->0)recoverVehicle(v,true);}}
 // Preserve current position while connecting into the rebuilt lane geometry.
 // Release only our own cell claims, then reacquire without stealing another
 // vehicle's ownership. Existing junction passes keep their original indices.
 const anchored=[];
 for(const a of anchors){const v=a.v;if(v.phase!=='driving'||v.path!==a.path||!remainingRouteValid(v))continue;
  const d=motionDirection(v.path,v.pos),center=xy(v.path[v.pos]);let lane=0,best=Infinity;
  for(let l=0;l<laneCapacity(v.path[v.pos],d);l++){const off=laneOffset(v.path[v.pos],d,l),gap=Math.hypot(a.pose.x-center[0]-.5-off.x,a.pose.y-center[1]-.5-off.y);if(gap<best){best=gap;lane=l;}}
  roadEditAnchors.set(v,{...a,lane});motionPlans.delete(v);v.progress=0;
  if(v.occKey&&state.occ.get(v.occKey)===v.id)state.occ.delete(v.occKey);v.occKey=null;anchored.push(v);
 }
 if(anchored.length){const ids=new Set(anchored.map(v=>v.id));for(const [key,r]of state.reservations)if(!r.passes&&ids.has(r.id))state.reservations.delete(key);
  invalidateTurnLaneIndex();for(const v of anchored){const plan=motionPlan(v);occupy(v,v.pos);refreshMotionReservations(v,plan,motionDistance(v,plan));updateTrafficSpatial(v);}
  prepareJunctionQueues();
 }
 for(const c of state.citizens.values())if(c.pending)c.pending.next=state.time+.5;
}
function checkBuilding(key,x,y){return checkParkingBuilding(key,x,y,movingBuildingId);}
let buildingPlacementCache=null;
function assistedBuildingPlacement(key,x,y,ignoreId=movingBuildingId){
 x=Math.floor(x);y=Math.floor(y);
 const t=CATALOG[key];if(!t)return{x,y,error:'เลือกอาคารก่อนค่ะ'};
 const quota=buildingQuotaStatus(key);if(ignoreId==null&&quota.locked)return{x,y,error:quota.message};
 const cost=buildingBuildCost(key),affordable=!!ignoreId||cost===0||state.money>=0&&state.money-cost>=-10000;
 const cacheKey=[key,x,y,ignoreId,state.version,state.buildingVisualVersion||0,state.buildings.size,affordable].join(':');
 if(buildingPlacementCache?.state===state&&buildingPlacementCache.key===cacheKey)return buildingPlacementCache.result;
 const finish=result=>{buildingPlacementCache={state,key:cacheKey,result};return result;};
 if(!affordable)return finish({x,y,error:'งบประมาณไม่พอสำหรับอาคารนี้ค่ะ'});
 // Search nearby road edges, not every possible plot on the map. The pointer
 // is a preferred plot location; orientation and clearances remain authoritative.
 const radius=Math.min(22,Math.max(10,t.plotWidth,t.plotHeight)),near=[];
 for(const [node,road]of state.roads){
  const rx=node%W,ry=Math.floor(node/W),distance=(rx-x)*(rx-x)+(ry-y)*(ry-y);
  if(distance>radius*radius||!road.links.size)continue;
  near.push({node,road,rx,ry,distance});
 }
 near.sort((a,b)=>a.distance-b.distance||a.node-b.node);
 const candidates=[],seen=new Set();
 for(const item of near.slice(0,96)){
  const {node,road,rx,ry}=item,clearance=roadClearanceWidth(ROADS[road.type]),lo=Math.floor(clearance/2),hi=Math.ceil(clearance-lo);
  const horizontal=[...road.links].some(n=>Math.floor(n/W)===ry),vertical=[...road.links].some(n=>n%W===rx);
  for(let rotation=0;rotation<4;rotation++){
   if(rotation%2?!vertical:!horizontal)continue;
   const {w,h}=buildingBounds({key,rotation});
   const px=rotation===1?rx+hi:rotation===3?rx-lo-w:rx-Math.floor(w/2);
   const py=rotation===0?ry-lo-h:rotation===2?ry+hi:ry-Math.floor(h/2);
   const signature=px+':'+py+':'+rotation;if(seen.has(signature))continue;seen.add(signature);
   const dx=Math.max(px-x,0,x-(px+w)),dy=Math.max(py-y,0,y-(py+h));
   const score=dx*dx+dy*dy+item.distance*.35+((px+w/2-x)**2+(py+h/2-y)**2)*.08;
   candidates.push({x:px,y:py,rotation,score,roadNode:node});
  }
 }
 candidates.sort((a,b)=>a.score-b.score||a.roadNode-b.roadNode||a.rotation-b.rotation);
 for(const candidate of candidates){
  const check=checkParkingBuilding(key,candidate.x,candidate.y,ignoreId,candidate.rotation);
  if(!check.error)return finish({...candidate,...check,snapped:true});
 }
 // Keep a clearly invalid preview when no nearby slot exists; never force a
 // placement or move/demolish existing content to make it fit.
 const exact=checkParkingBuilding(key,x,y,ignoreId);
 return finish({x,y,...exact,snapped:false});
}
function getDemolitionPreview(){
 if(!['erase','eraseRoad','eraseBuilding'].includes(tool))return null;
 const stroke=pendingDemolitionPreview||drag;
 if(stroke?.pan)return null;
 let buildingId=stroke?.eraseBuildingId;
 if(buildingId==null&&tool!=='eraseRoad'&&!stroke&&hover&&valid(hover.x,hover.y)){
  const hit=state.buildGrid[id(hover.x,hover.y)];if(hit>=0)buildingId=hit;
 }
 const building=state.buildings.get(buildingId);
 if(building){const bounds=buildingBounds(building);return{key:'building:'+building.id+':'+building.x+':'+building.y+':'+building.rotation,roads:[],building:{...building,...bounds}};}
 if(tool==='eraseBuilding')return null;
 const cells=stroke?.cells||(hover&&valid(hover.x,hover.y)?roadEraseNodesAt(hover.rawX??hover.x,hover.rawY??hover.y):[]);
 const expanded=new Set([...cells,...roadRemovalSet(cells)]);
 const roads=[...expanded].filter(node=>state.roads.has(node)).map(node=>({node,type:state.roads.get(node).type,main:state.roads.get(node).main}));
 return roads.length?{key:'roads:'+state.version+':'+roads.map(r=>r.node).join(','),roads,building:null}:null;
}
function drawDemolitionPreview2D(preview){
 if(!preview)return;
 for(const road of preview.roads){const x=road.node%W,y=Math.floor(road.node/W),w=ROADS[road.type].visualWidth||ROADS[road.type].width;
  poly([[x-w/2,y-w/2],[x+w/2,y-w/2],[x+w/2,y+w/2],[x-w/2,y+w/2]].map(p=>screen(...p)),road.main?'#33333388':'#281717bb','#f47a74');
 }
 if(preview.building){const b=preview.building;poly([[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]].map(p=>screen(...p)),'#281717bb','#f47a74');}
}

function beginMoveBuilding(buildingId){
 const b=state.buildings.get(buildingId);if(!b)return false;
 selectTool(b.key,b);movingBuildingId=b.id;selected=null;const bounds=buildingBounds(b);hover={x:b.x+bounds.w/2,y:b.y+bounds.h/2};
 $('cancelMoveBuilding').hidden=false;$('inspector').classList.add('hidden');$('hint').textContent='ย้าย'+CATALOG[b.key].name+'ฟรี · เลือกตำแหน่งติดถนน · Esc หรือแตะสองครั้งเพื่อยกเลิก';return true;
}
function cancelBuildingMove(){if(movingLandscape){selectTool('hand');toast('ยกเลิกย้ายของตกแต่งแล้วค่ะ');return;}
 const buildingId=movingBuildingId;if($('dialog').open)closeModal();hover=null;drag=null;selectTool('hand');
 if(state.buildings.has(buildingId)){selected={kind:'building',id:buildingId};updateBuildingQuickActions();}
 toast('ยกเลิกย้ายอาคารแล้ว');
}
$('cancelMoveBuilding').onclick=cancelBuildingMove;
function moveBuilding(buildingId,x,y,confirmed=false,preferredRotation=null){if(mayorGuard())return false;
 const b=state.buildings.get(buildingId);if(!b)return false;
 const check=checkParkingBuilding(b.key,x,y,b.id,preferredRotation);if(check.error){toast(check.error);return false;}
 if(!confirmed){confirmAction('ย้าย'+CATALOG[b.key].name,'ย้ายอาคารพร้อมลานจอดฟรี · คงผู้อยู่อาศัย พนักงาน ผู้ใช้บริการและผู้จองเดิม',()=>moveBuilding(buildingId,x,y,true,preferredRotation));$('cancelDialog').textContent='ยกเลิกย้าย';$('cancelDialog').onclick=cancelBuildingMove;positionConstructionAtWorld(x+check.bounds.w/2,y+check.bounds.h/2);return true;}
 // Recheck on confirmation: the old plot is never cleared by a failed move.
 b.x=x;b.y=y;b.rotation=check.rotation;b.access=check.access;state.buildingVisualVersion=(state.buildingVisualVersion||0)+1;
 b.grandSignal=null;rebuildBuildingGrid();
 roadChanged([]);
 for(const v of [...state.vehicles.values()]){
  if(v.fromId===b.id&&['departing','parking_out'].includes(v.phase)){
   release(v);cleanupParkingVehicle(v);v.lotPath=null;v.lotReady=false;v.lotDistance=0;v.lotBuilding=null;v.parkingStage=false;v.heldPose=null;
   v.mergeCommitted=false;v.mergeExitActive=false;v.mergeEscapeId=null;v.parkingEscapeFor=null;v.mergeAdmitted=null;v.grandCrossing=null;
   v.phase='departing';v.departureRouteVersion=-1;v.retryAt=0;v.lastMovedAt=state.time;
   const c=state.citizens.get(v.citizenId);if(c){b.parked.add(c.id);parkingSpace(b,c.id,true);c.locationId=b.id;c.location=CATALOG[b.key].kind;}
   if(!b.queue.includes(v.id))b.queue.push(v.id);checkDepartureRoute(v);
  }else if(v.toId===b.id){
   if(v.phase==='parking_in'){respawnVehicle(v);}
   else if(['driving','stuck'].includes(v.phase)){strandVehicle(v,'อาคารย้ายตำแหน่ง · หาเส้นทางใหม่');recoverVehicle(v,true);}
   else{v.departureRouteVersion=-1;v.nextDepartureRouteRetry=state.time;checkDepartureRoute(v);}
  }
 }
 syncParkingSlots();movingBuildingId=null;hover=null;selectTool('hand');selected={kind:'building',id:b.id};updateBuildingQuickActions();updateUI();toast('ย้ายอาคารแล้ว · ฟรี');return true;
}

function buildBuilding(key,x,y,confirmed=false,preferredRotation=null){if(mayorGuard())return false;if(buildingQuotaStatus(key).locked){showBuildingQuotaWarning(key);return false;}const check=checkParkingBuilding(key,x,y,null,preferredRotation),t=CATALOG[key],cost=buildingBuildCost(key);if(check.error){toast(check.error);return false;}if(!confirmed){confirmAction('สร้าง'+t.name,`ค่าก่อสร้าง ${money(cost)}${key==='home_mahanakhon'&&freeMahanakhonCount()>0?' (ใช้สิทธิ์สร้างฟรี 1 แห่ง)':''} · ค่าดูแล ${money(t.maint)} / วัน<br>พื้นที่รวมลานจอด ${check.bounds.w} × ${check.bounds.h} ช่อง · ที่จอด ${t.parkingCapacity} คัน<br>${t.beds?'รองรับผู้พัก '+t.beds+' คน':t.residents?'รองรับผู้อยู่อาศัย '+t.residents+' คน':t.jobs+' ตำแหน่งงาน'+(t.service?' · บริการ '+t.service+' คน':'')}`,()=>buildBuilding(key,x,y,true,preferredRotation));positionConstructionAtWorld(x+check.bounds.w/2,y+check.bounds.h/2);return;}const b={id:state.nextId++,key,x,y,rotation:check.rotation,shopCompactLotV1:key==='shop_large',starterCompact:key==='home_starter',starterFrontRowV2:key==='home_starter',starterParkingV3:key==='home_starter',starterCottageV4:key==='home_starter',starterCottage3x3:key==='home_starter',starterGroundV6:key==='home_starter',starterExitV1:key==='home_starter',grandFrontLayout:!!t.stackedParking,grandFrontageV3:!!t.stackedParking,mahanakhonCompactPlotV2:key==='home_mahanakhon',mahanakhonExpandedPlotV3:key==='home_mahanakhon',compactLotV2:key==='home_dual'||!!t.dualParking,compactLotV3:key==='home_dual'||!!t.dualParking,parkingSlots:Array(t.parkingCapacity).fill(null),access:check.access,residents:new Set(),workers:new Set(),visitors:new Set(),guests:new Set(),parked:new Set(),reservedResidents:0,reservedService:0,moveOutCooldowns:[],queue:[],arrivals:0};state.buildings.set(b.id,b);if(guide?.city===state&&guide.step==='home'&&key==='home_starter'&&guide.home==null)guide.home=b.id;recordBuildingQuota(key);clearDemandNoticeForBuild(t);renderTools();state.buildingVisualVersion=(state.buildingVisualVersion||0)+1;markBuildingPlot(b,b.id);state.money-=cost;missionMoney('buildingCost',cost);missionCount('buildingsBuilt');for(const c of state.citizens.values()){if(c.resident)assignJob(c);if(c.pending)c.pending.next=state.time+.5;}addNews('เปิด'+t.name+'ใหม่'+(t.jobs?' · เพิ่ม '+t.jobs+' งาน':''));toast('สร้าง'+t.name+'แล้ว');mayorTaskPulse(true);updateUI();return b;}
function demolishBuilding(b,confirmed=false,anchor=null){if(mayorGuard())return false;if(!b||!state.buildings.has(b.id))return false;const t=CATALOG[b.key],fee=0;if(!confirmed){const details=t.residents?'ผู้อยู่อาศัยในบ้านนี้จะออกจากเมือง':'พนักงานต้องหางานใหม่ และการเดินทางมาที่นี่จะถูกยกเลิก';confirmDemolition('รื้อ'+t.name+'?',details,()=>demolishBuilding(b,true),anchor||screen(b.x+buildingBounds(b).w/2,b.y+buildingBounds(b).h/2));pendingDemolitionPreview={cells:[],eraseBuildingId:b.id};return true;}prepareTouristDemolition(b);if(t.residents)for(const c of [...state.citizens.values()])if(c.homeId===b.id)removeCitizen(c);for(const v of [...state.vehicles.values()])if(v.fromId===b.id||v.toId===b.id){const c=state.citizens.get(v.citizenId);if(c?.tourist)continue;cancelVehicle(v);if(c){c.locationId=c.homeId;c.location='home';c.state='อยู่บ้าน';state.buildings.get(c.homeId)?.parked.add(c.id);resumeCancelledLife(c,v,'อาคารต้นทางหรือปลายทางถูกรื้อ');}}for(const c of state.citizens.values()){if(c.tourist)continue;if(c.workId===b.id)c.workId=null;if(c.locationId===b.id){c.locationId=c.homeId;c.location='home';c.state='อยู่บ้าน';state.buildings.get(c.homeId)?.parked.add(c.id);}}
state.buildings.delete(b.id);rebuildBuildingGrid();state.buildingVisualVersion=(state.buildingVisualVersion||0)+1;state.money-=fee;missionCount('buildingsRemoved');for(const c of state.citizens.values())assignJob(c);reconcile();selected=null;$('inspector').classList.add('hidden');toast('รื้ออาคารแล้ว');updateUI();}
// Freehand demolition follows every crossed cell, even between sparse pointer samples.
let roadErasePickCache=null;
function roadEraseNodesAt(x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y)||!valid(Math.floor(x),Math.floor(y)))return[];
 if(!roadErasePickCache||roadErasePickCache.source!==state||roadErasePickCache.version!==state.version||roadErasePickCache.size!==state.roads.size){
  const buckets=new Map(),edges=new Set(),width=r=>(ROADS[r.type].visualWidth||ROADS[r.type].width)/2+.14;
  const add=part=>{const radius=Math.max(part.wa,part.wb);for(let yy=Math.max(0,Math.floor(Math.min(part.ay,part.by)-radius));yy<=Math.min(H-1,Math.floor(Math.max(part.ay,part.by)+radius));yy++)for(let xx=Math.max(0,Math.floor(Math.min(part.ax,part.bx)-radius));xx<=Math.min(W-1,Math.floor(Math.max(part.ax,part.bx)+radius));xx++){const key=id(xx,yy);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(part);}};
  for(const [a,r]of state.roads){
   const ax=a%W,ay=Math.floor(a/W),links=[...r.links].filter(b=>state.roads.has(b));
   if(!links.length)add({a,b:a,ax,ay,bx:ax,by:ay,wa:width(r),wb:width(r)});
   for(const b of links){const key=a<b?a+':'+b:b+':'+a;if(edges.has(key))continue;edges.add(key);add({a,b,ax,ay,bx:b%W,by:Math.floor(b/W),wa:width(r),wb:width(state.roads.get(b))});}
  }
  roadErasePickCache={source:state,version:state.version,size:state.roads.size,buckets};
 }
 const found=new Set();
 for(const p of roadErasePickCache.buckets.get(id(Math.floor(x),Math.floor(y)))||[]){
  const dx=p.bx-p.ax,dy=p.by-p.ay,length2=dx*dx+dy*dy;
  if(!length2){if(Math.abs(x-p.ax)<=p.wa&&Math.abs(y-p.ay)<=p.wa)found.add(p.a);continue;}
  const t=((x-p.ax)*dx+(y-p.ay)*dy)/length2;
  if(t<-.04/Math.sqrt(length2)||t>1+.04/Math.sqrt(length2))continue;
  const u=Math.max(0,Math.min(1,t)),distance=Math.abs((x-p.ax)*dy-(y-p.ay)*dx)/Math.sqrt(length2);
  if(distance<=p.wa+(p.wb-p.wa)*u)found.add(u<=.5?p.a:p.b);
 }
 return [...found];
}
function roadEraseSegmentCells(x0,y0,x1,y1){
 if(![x0,y0,x1,y1].every(Number.isFinite)||!valid(Math.floor(x0),Math.floor(y0))||!valid(Math.floor(x1),Math.floor(y1)))return[];
 const steps=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)*4)),found=new Set();
 for(let k=0;k<=steps;k++)for(const node of roadEraseNodesAt(x0+(x1-x0)*k/steps,y0+(y1-y0)*k/steps))found.add(node);
 return [...found];
}
// Remove only newly orphaned single tiles adjacent to the requested deletion.
 // Do not sweep other disconnected streets or protected starter highways.
function roadRemovalSet(nodes,roads=state.roads,gates=state.gates){
 const protectedNodes=new Set(gates||[]);
 const removing=new Set(nodes.filter(node=>roads.has(node)&&(!roads.get(node).main||roads.get(node).legacyRemovable===true)&&!protectedNodes.has(node)));
 if(!removing.size)return removing;
 const neighbors=new Set();
 for(const [node,road]of roads){
  if(removing.has(node)){for(const next of road.links)if(roads.has(next)&&!removing.has(next))neighbors.add(next);}
  else if([...road.links].some(next=>removing.has(next)))neighbors.add(node);
 }
 // Count incoming as well as outgoing surviving links, including old one-way saves.
 const surviving=new Set();
 for(const [node,road]of roads)if(!removing.has(node))for(const next of road.links)
  if(next!==node&&roads.has(next)&&!removing.has(next)){if(neighbors.has(node))surviving.add(node);if(neighbors.has(next))surviving.add(next);}
 for(const node of neighbors)if(!surviving.has(node)&&(!roads.get(node).main||roads.get(node).legacyRemovable===true)&&!protectedNodes.has(node))removing.add(node);
 return removing;
}
function removeRoadNodes(nodes){
 const removing=roadRemovalSet(nodes);
 for(const node of removing)state.roads.delete(node);
 // Old saves can contain one-way/stale links. Clear incoming links too.
 for(const road of state.roads.values())for(const next of road.links)if(removing.has(next))road.links.delete(next);
 return removing;
}
function appendRoadEraseStroke(d,x,y){
 if(!d||d.pan||!Number.isFinite(x)||!Number.isFinite(y))return;
 const fromX=d.eraseLastX,fromY=d.eraseLastY;d.eraseLastX=x;d.eraseLastY=y;
 if(!d.eraseSeen)d.eraseSeen=new Set(d.cells||[]);
 for(const node of roadEraseSegmentCells(fromX,fromY,x,y)){
  if(!d.eraseSeen.has(node)){d.eraseSeen.add(node);d.cells.push(node);}
 }
}
function roadErasePlan(cells){
 // One road per grid id. Visual widths are not additional road layers.
 const p={roads:[],fee:0,main:0,busy:0,missing:0,cars:0,orphans:0},seen=new Set();
 for(const node of cells||[]){
  if(!Number.isInteger(node)||seen.has(node))continue;seen.add(node);
  const road=state.roads.get(node);
  if(!road){p.missing++;continue;}
  if((road.main&&!road.legacyRemovable)||state.gates.includes(node)){p.main++;continue;}
  p.roads.push(node);
 }
 const removing=roadRemovalSet(p.roads);p.orphans=removing.size-p.roads.length;p.roads=[...removing];
 for(const car of state.vehicles.values()){
  if(!['driving','stuck','parking_in','parking_out'].includes(car.phase))continue;
  const occupied=car.occKey?Number(car.occKey.replace(/^air:/,'').split(':')[0]):null;
  if(removing.has(car.path?.[car.pos])||removing.has(occupied))p.cars++;
 }
 return p;
}
function demolishRoadStroke(cells,confirmed=false,anchor=null){if(mayorGuard())return false;
 const p=roadErasePlan(cells),skipped=p.main;
 if(!p.roads.length){
  toast(p.main?'ถนนหลักเริ่มต้นรื้อไม่ได้ค่ะ':'ลากผ่านถนนที่ต้องการรื้อค่ะ');
  return false;
 }
 if(!confirmed){
  confirmDemolition('รื้อถนน '+p.roads.length+' ช่อง?',(skipped?'ข้ามถนนหลัก '+skipped+' ช่อง · ':'')+(p.orphans?'รวมเศษถนนที่หลุด '+p.orphans+' ช่อง · ':'')+(p.cars?'รถ '+p.cars+' คันจะกลับเข้าเมืองใหม่ · ':'')+'ถนนที่ขาดอาจทำให้อาคารเข้าออกไม่ได้',()=>demolishRoadStroke(cells,true),anchor||screen(p.roads[0]%W,Math.floor(p.roads[0]/W)));
  pendingDemolitionPreview={cells:[...cells,...p.roads],eraseBuildingId:null};return true;
 }
 const removed=removeRoadNodes(p.roads);
 state.money-=p.fee;roadChanged([...removed],removed);updateUI();
 toast('รื้อถนนแล้ว '+removed.size+' ช่อง'+(skipped?' · ข้าม '+skipped+' ช่อง':''));
 return true;
}
function demolishRoad(i,confirmed=false,anchor=null){if(mayorGuard())return false;
 return demolishRoadStroke([i],confirmed,anchor);
}
// Demolition confirms at the center of the screen on every device.
// Existing callers may still pass a pointer anchor; it is intentionally ignored.
// Nothing is deleted until the user presses the red confirmation button.
function confirmDemolition(title,details,callback,anchor=null){
 modal('<div class="demolition-card"><span class="demolition-symbol" aria-hidden="true">×</span><div class="demolition-info"><h2>'+title+'</h2><p>'+details+'</p></div></div><div class="actions demolition-actions"><button type="button" id="cancelDialog">ไม่ลบ</button><button type="button" id="confirmDialog" class="danger">ลบ</button></div>');
 const dialog=$('dialog');dialog.classList.add('demolition-confirm');
 // No construction-confirm class or pointer positioning: CSS owns centering.
 $('cancelDialog').onclick=closeModal;
 $('confirmDialog').onclick=()=>{closeModal();callback();};
}
function confirmAction(title,body,callback){modal(`<span class="eyebrow">CITY PLANNING</span><h2>${title}</h2><p>${body}</p><div class="actions"><button id="cancelDialog">ยกเลิก</button><button id="confirmDialog" class="primary">ยืนยัน</button></div>`);$('cancelDialog').onclick=closeModal;$('confirmDialog').onclick=()=>{closeModal();callback();};}
function signalHitAt(x,y){const p=world(x,y),centerX=Math.round(p[0]-(renderer3d?0:.5)),centerY=Math.round(p[1]-(renderer3d?0:.5));let best=22,result=null;for(let yy=centerY-3;yy<=centerY+3;yy++)for(let xx=centerX-3;xx<=centerX+3;xx++){if(!valid(xx,yy))continue;const node=id(xx,yy);if(junction(node)<3)continue;const v=screen(xx+(renderer3d?0:.5),yy+(renderer3d?0:.5),renderer3d?.2:0),dist=Math.hypot(v[0]-x,v[1]-y);if(dist<best){best=dist;result=node;}}return result;}
function selectMapInspection(item){
 selected=item;
 if(!item){$('inspector').classList.add('hidden');updateBuildingQuickActions();return;}
 if(['building','vehicle','parked'].includes(item.kind)){
  $('inspector').classList.add('hidden');
  updateBuildingQuickActions();
 }else{
  renderInspector();
  updateBuildingQuickActions();
 }
}
function inspectAt(x,y){
 const point=world(x,y),sheet=sheetAt(point[0],point[1]);
 if(sheet&&!state.mapExpansion.opened.has(sheet.id)&&!isPhuketWaterTile(point[0],point[1])){openMapSheetPurchase(sheet.id);return;}
 if((tool==='hand'||tool==='landscapeSelect')&&selectLandscapeAt(x,y))return;
 const marker=renderer3d?.pickVehicleMarker?.(x,y)||canvasCarMarkerHits.find(p=>Math.hypot(p.x-x,p.y-y)<10)?.selection;
 if(marker){selectMapInspection({...marker});return;}
 const signal=tool==='tracking'?null:signalHitAt(x,y);
 if(signal!=null){selectMapInspection({kind:'road',id:signal});return;}
 let closest=null,best=15;
 for(const v of state.vehicles.values()){
  if(!['driving','stuck','parking_in','parking_out','air_lift','air_cruise','air_land','warp_charge'].includes(v.phase)&&!(v.phase==='departing'&&v.lotPath))continue;
  const p=visualVehiclePosition(v);if(!p)continue;
  const a=screen(p.x-(renderer3d?.5:0),p.y-(renderer3d?.5:0)),dist=Math.hypot(a[0]-x,a[1]-y);
  if(dist<best){best=dist;closest=v;}
 }
 if(closest){selectMapInspection({kind:'vehicle',id:closest.id,citizenId:closest.citizenId});return;}
 // Parked cars are selected by their real slot, before the building underneath.
 let parked=null,parkedBest=15;
 for(const b of state.buildings.values())for(const cid of b.parked){
  if(parkingIsMoving(cid)||!state.citizens.has(cid))continue;
  const slot=parkingSpace(b,cid);if(slot<0)continue;
  const p=parkingSlotPose(b,slot);if(!p)continue;
  const at=screen(p.x-(renderer3d?.5:0),p.y-(renderer3d?.5:0));
  const dist=Math.hypot(at[0]-x,at[1]-y);
  if(dist<parkedBest){parkedBest=dist;parked={id:cid,buildingId:b.id};}
 }
 if(parked){selectMapInspection({kind:'parked',...parked});return;}
 if(renderer3d){
  const hit=renderer3d.pickBuilding(x,y);
  if(hit!=null){selectMapInspection({kind:'building',id:hit});return;}
 }
 const p=world(x,y),ix=Math.floor(p[0]),iy=Math.floor(p[1]);
 if(!valid(ix,iy))return;
 const b=state.buildGrid[id(ix,iy)];
 if(b>=0){selectMapInspection({kind:'building',id:b});return;}
 const i=owner(id(ix,iy));
 if(state.roads.has(i))selectMapInspection({kind:'road',id:i});
 else selectMapInspection(null);
}
// Compact five-way 3D camera joystick. 3D pick/world projection already uses
// the live camera matrix, so construction and selection follow the rotated view.
const cameraDefaultAngle=Math.PI/4,cameraDefaultElevation=Math.PI*50/180;
let cameraJoystickHold=null;
function nudgeCamera(direction,amount=1){
 if(!renderer3d)return;
 const angle=cam.angle??cameraDefaultAngle,elevation=cam.elevation??cameraDefaultElevation;
 if(direction==='left'||direction==='right'){
  cam.angle=(angle+(direction==='left'?-1:1)*Math.PI/12*amount)%(Math.PI*2);
 }else if(direction==='up'||direction==='down'){
  cam.elevation=Math.max(Math.PI*35/180,Math.min(Math.PI*78/180,elevation+(direction==='up'?1:-1)*Math.PI/24*amount));
 }else return;
 renderer3d.updateCamera(cam);
}
function resetCameraAngle(){
 cam.angle=cameraDefaultAngle;cam.elevation=cameraDefaultElevation;
 cameraJoystickHold=null;
 if(renderer3d)renderer3d.updateCamera(cam);
}
function initCameraJoystick(){
 const joystick=$('cameraJoystick');
 if(!renderer3d){if(joystick)joystick.hidden=true;return;}
 const release=()=>{cameraJoystickHold=null;};
 document.querySelectorAll('[data-camera-direction]').forEach(button=>{
  const direction=button.dataset.cameraDirection;
  button.addEventListener('pointerdown',event=>{
   if(event.button!=null&&event.button!==0)return;
   event.preventDefault();
   cameraJoystickHold={direction,started:Date.now()};
   nudgeCamera(direction);
   button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener('pointerup',release);
  button.addEventListener('pointercancel',release);
  button.addEventListener('lostpointercapture',release);
  // Keyboard activation (Enter/Space), without double-firing a pointer tap.
  button.addEventListener('click',event=>{if(event.detail===0)nudgeCamera(direction);});
 });
 document.addEventListener?.('pointerup',release);
 document.addEventListener?.('pointercancel',release);
 window.addEventListener('blur',release);
 $('resetCameraAngle').onclick=resetCameraAngle;
}
initCameraJoystick();

// Right-edge slider controls elevation; pinch zoom is a separate map gesture.
const cameraPitchRail=$('cameraPitchRail'),cameraPitchTrack=$('cameraPitchTrack'),cameraPitchThumb=$('cameraPitchThumb');
const cameraPitchMin=Math.PI*35/180,cameraPitchMax=Math.PI*78/180;
let cameraPitchPointer=null,cameraPitchLast=NaN;
const pitchFraction=()=>Math.max(0,Math.min(1,((cam.elevation??cameraDefaultElevation)-cameraPitchMin)/(cameraPitchMax-cameraPitchMin)));
function syncCameraPitchRail(){
 if(!cameraPitchTrack||!cameraPitchThumb||cam.elevation===cameraPitchLast)return;
 cameraPitchLast=cam.elevation;
 const fraction=pitchFraction();
 cameraPitchThumb.style.top=(8+(1-fraction)*84)+'%';
 cameraPitchTrack.setAttribute('aria-valuenow',String(Math.round(cam.elevation*180/Math.PI)));
}
function setCameraPitchFraction(fraction){
 if(!renderer3d)return;
 const next=clampCameraElevation(cameraPitchMin+Math.max(0,Math.min(1,fraction))*(cameraPitchMax-cameraPitchMin));
 if(Math.abs(cam.elevation-next)<1e-8)return;
 cam.elevation=next;renderer3d.updateCamera(cam);syncCameraPitchRail();
}
function initCameraPitchRail(){
 if(!cameraPitchRail||!cameraPitchTrack||!cameraPitchThumb||!renderer3d)return;
 cameraPitchRail.hidden=false;
 const fractionAt=y=>{
  const rect=cameraPitchTrack.getBoundingClientRect();
  return rect.height?(rect.bottom-y-rect.height*.08)/(rect.height*.84):pitchFraction();
 };
 cameraPitchTrack.addEventListener('pointerdown',event=>{
  if(event.button!=null&&event.button!==0)return;
  event.preventDefault();event.stopPropagation();
  cameraPitchPointer=event.pointerId;cameraPitchTrack.setPointerCapture?.(event.pointerId);
  setCameraPitchFraction(fractionAt(event.clientY));
 });
 cameraPitchTrack.addEventListener('pointermove',event=>{
  if(cameraPitchPointer!==event.pointerId)return;
  event.preventDefault();setCameraPitchFraction(fractionAt(event.clientY));
 });
 const end=event=>{if(cameraPitchPointer===event.pointerId)cameraPitchPointer=null;};
 cameraPitchTrack.addEventListener('pointerup',end);
 cameraPitchTrack.addEventListener('pointercancel',end);
 cameraPitchTrack.addEventListener('lostpointercapture',end);
 cameraPitchTrack.addEventListener('keydown',event=>{
  const value=event.key==='ArrowUp'||event.key==='ArrowRight'?pitchFraction()+.04:
   event.key==='ArrowDown'||event.key==='ArrowLeft'?pitchFraction()-.04:
   event.key==='Home'?0:event.key==='End'?1:null;
  if(value===null)return;
  event.preventDefault();setCameraPitchFraction(value);
 });
 $('cameraPitchReset').onclick=resetCameraAngle;syncCameraPitchRail();
}
initCameraPitchRail();
// Every speed consumes the same game-time quantum. Retain only a fractional
// quantum between frames; on slow devices discard excess wall time rather
// than skipping collision checks or accumulating an unlimited catch-up debt.
// Opt-in local developer profiler. Inclusive timings may overlap; never sum them.
const enginePerf={enabled:false,frames:[],steps:[],sections:new Map(),longFrames:0,expectedMinutes:0,actualMinutes:0,frameCount:0,completedTrips:0,respawnedVehicles:0,towedVehicles:0,prevFrame:null,city:null};
function enginePerfPush(a,n){if(!Number.isFinite(n))return;if(a.length>=6000)a.splice(0,1000);a.push(n);}
function enginePerfTime(name,fn,args){
 if(!enginePerf.enabled)return fn(...args);
 const t=performance.now();try{return fn(...args);}finally{
  let row=enginePerf.sections.get(name);if(!row){row={count:0,total:0,max:0};enginePerf.sections.set(name,row);}
  const ms=performance.now()-t;row.count++;row.total+=ms;row.max=Math.max(row.max,ms);if(name==='tick')enginePerfPush(enginePerf.steps,ms);
 }
}
function renderGame3D(args){return enginePerf.enabled?enginePerfTime('renderer3d CPU',renderer3d.render.bind(renderer3d),[args]):renderer3d.render(args);}
function enginePerfReset(){enginePerf.frames.length=0;enginePerf.steps.length=0;enginePerf.sections.clear();enginePerf.longFrames=0;enginePerf.expectedMinutes=0;enginePerf.actualMinutes=0;enginePerf.frameCount=0;enginePerf.completedTrips=0;enginePerf.respawnedVehicles=0;enginePerf.towedVehicles=0;enginePerf.prevFrame=null;enginePerf.city=state;}
function enginePerfSummary(a){
 if(!a.length)return {samples:0,mean:null,p50:null,p95:null,p99:null,max:null};
 const b=a.slice().sort((x,y)=>x-y),q=p=>b[Math.max(0,Math.ceil(p*b.length)-1)],mean=b.reduce((x,y)=>x+y,0)/b.length;
 return {samples:b.length,mean,p50:q(.5),p95:q(.95),p99:q(.99),max:b[b.length-1]};
}
window.SMCityPerf=Object.freeze({
 start(){enginePerfReset();enginePerf.enabled=true;return 'SMCityPerf enabled (local only)';},
 stop(){enginePerf.enabled=false;return this.report();},
 report(){const f=enginePerfSummary(enginePerf.frames),slow=enginePerf.frames.slice().sort((a,b)=>b-a).slice(0,Math.max(1,Math.ceil(enginePerf.frames.length*.01))),slowMean=slow.length?slow.reduce((a,b)=>a+b,0)/slow.length:null;
 return {enabled:enginePerf.enabled,frameCount:enginePerf.frameCount,fps:f.mean>0?1000/f.mean:null,onePercentLowFPS:slowMean>0?1000/slowMean:null,frameMs:f,stepMs:enginePerfSummary(enginePerf.steps),longFramesOver50ms:enginePerf.longFrames,expectedGameMinutes:enginePerf.expectedMinutes,actualGameMinutes:enginePerf.actualMinutes,completedTrips:enginePerf.completedTrips,respawnedVehicles:enginePerf.respawnedVehicles,towedVehicles:enginePerf.towedVehicles,simulationRatio:enginePerf.expectedMinutes>0?enginePerf.actualMinutes/enginePerf.expectedMinutes:null,vehicles:state?.vehicles.size,buildings:state?.buildings.size,citizens:state?.citizens.size,heapBytes:performance.memory?.usedJSHeapSize??null,rendererMode:renderer3d?'3D':'2D',rendererInfo:renderer3d?.renderer?.info?{...renderer3d.renderer.info.render,...renderer3d.renderer.info.memory}:null,sections:[...enginePerf.sections].map(([name,r])=>({name,...r,mean:r.total/r.count})).sort((a,b)=>b.total-a.total)};
 }
});

function simulateFrame(dt,wallDt=dt){
 if(!(state.speed>0)){resetSimulationRuntime();return;}
 if(!simulationClock||simulationClock.owner!==state||Math.abs(simulationClock.time-state.time)>1e-7){
  simulationClock={owner:state,time:state.time,minutes:0};eventDispatchBudget=null;vehicleRenderHistory=null;
 }
 if(!smallFleetVisualMotion())vehicleRenderHistory=null;
 const clock=simulationClock,rate=GAME_MINUTES_PER_SECOND*state.speed*NORMAL_SPEED_SCALE;
 const accepted=Math.min(Math.max(0,Number.isFinite(dt)?dt:0)*rate,SIMULATION_GAME_STEP*SIMULATION_MAX_STEPS);
 clock.minutes+=accepted;
 const steps=Math.min(SIMULATION_MAX_STEPS,Math.floor((clock.minutes+1e-9)/SIMULATION_GAME_STEP));
 const started=performance.now();let completed=0;
 if(enginePerf.enabled)enginePerf.expectedMinutes+=Math.max(0,wallDt)*rate;
 for(;completed<steps;){
  const visualBefore=captureVehicleVisualStep();
  tick(SIMULATION_GAME_STEP/rate);completed++;
  if(enginePerf.enabled)enginePerf.actualMinutes+=SIMULATION_GAME_STEP;
  if(visualBefore)finishVehicleVisualStep(visualBefore);else vehicleRenderHistory=null;
  // Check between complete safe steps. One heavy step may itself exceed the
  // budget; never skip its collision/lease checks or advance an unrun clock.
  if(performance.now()-started>=SIMULATION_CPU_BUDGET_MS)break;
 }
 clock.minutes=Math.max(0,clock.minutes-completed*SIMULATION_GAME_STEP);
 if(clock.minutes>=SIMULATION_GAME_STEP)clock.minutes%=SIMULATION_GAME_STEP;
 if(clock.minutes<1e-9||SIMULATION_GAME_STEP-clock.minutes<1e-9)clock.minutes=0;
 clock.time=state.time;
}
function frame(ts){if(enginePerf.enabled){if(enginePerf.city!==state)enginePerfReset();if(enginePerf.prevFrame!=null){const ms=ts-enginePerf.prevFrame;if(ms>0){enginePerfPush(enginePerf.frames,ms);enginePerf.frameCount++;if(ms>50)enginePerf.longFrames++;}}enginePerf.prevFrame=ts;}const wallDt=last?Math.max(0,(ts-last)/1000||0):0,dt=Math.min(.08,(ts-last)/1000||0);last=ts;if(cameraJoystickHold&&Date.now()-cameraJoystickHold.started>260)nudgeCamera(cameraJoystickHold.direction,dt*3);if(!$('dialog').open&&!window.SMGameAuthLocked&&!mayorEntryPending&&$('smcityWelcome')?.hidden!==false&&!$('lessonChoice')?.open)simulateFrame(dt,document.hidden?dt:wallDt);else resetSimulationRuntime();if(follow){const v=state.vehicles.get(follow);if(v){const p=visualVehiclePosition(v);if(p){cam.x+=(p.x-cam.x)*.06;cam.y+=(p.y-cam.y)*.06;}}else follow=null;}draw();syncCameraPitchRail();uiTick+=dt;if(uiTick>.75){uiTick=0;updateUI();}requestAnimationFrame(frame);}
window.addEventListener('resize',resize);
$('categories').onclick=()=>{}; // Redundant group row retired; construction tabs are direct.
$('subcategories').onclick=e=>{
 const button=e.target.closest('[data-category]');if(!button)return;
 // Direct construction category tabs, including landscaping.
 if(!dockGroups[0].categories.includes(button.dataset.category))return;
 const next=button.dataset.category;
 closeBuildingVariants();category=next;
 selectTool('hand');
 setPlanningCoverage(null,!!BUILD_DOCK_KINDS[next]);
};
$('tools').onclick=e=>{
 const landscape=e.target.closest('[data-landscape-group]');
 if(landscape&&category==='landscape'){
  if(tool!=='hand'&&dockItems('landscape').some(item=>item.key===tool)&&landscapeGroupForTool(tool)===landscape.dataset.landscapeGroup){cancelInteraction();return;}
  openLandscapeGroup=openLandscapeGroup===landscape.dataset.landscapeGroup?null:landscape.dataset.landscapeGroup;
  openBuildingKind=null;renderTools();return;
 }
 const type=e.target.closest('[data-build-kind]');
 if(type){
  if(CATALOG[tool]?.kind===type.dataset.buildKind){cancelInteraction();return;}
  const kind=type.dataset.buildKind,closing=openBuildingKind===kind;
  if(!closing)selectTool('hand');
  openBuildingKind=closing?null:kind;
  setPlanningCoverage(openBuildingKind,!closing);
  renderTools();
  return;
 }
 const b=e.target.closest('[data-tool]');if(!b)return;
 if(b.dataset.tool==='missionDashboard'){openMissionDashboard();return;}
 if(b.dataset.tool==='travelLog'){openTravelLog();return;}
 if(b.dataset.tool==='cityReport'){openCityReport();return;}
  if(b.dataset.tool==='sendAi'){sendCurrentMapToAi();return;}
 if(b.dataset.tool==='incidentLog'){openManualIncidentLog();return;}
 if(b.dataset.category)category=b.dataset.category;
 if(b.dataset.tool==='trafficHeat'){
  // Heatmap is a view toggle; it must not replace a construction tool in hand.
  toggleTrafficHeat();return;
 }
 // Re-clicking the active placement tool returns to the empty hand.
 if(tool===b.dataset.tool&&tool!=='hand'){cancelInteraction();return;}
 selectTool(b.dataset.tool);
};
$('buildVariantPopup').onclick=e=>{
 if(e.target.closest('[data-close-variants]')){closeBuildingVariants();renderTools();return;}
 const button=e.target.closest('[data-tool]');if(!button)return;
 const key=button.dataset.tool;
 if(category==='landscape'){
  if(!dockItems('landscape').some(t=>t.key===key))return;
  if(key==='snapDecor'){landscapeSnap=!landscapeSnap;renderTools();if(selected?.kind==='landscape')renderInspector();return;}
  if(tool===key){cancelInteraction();return;}
  closeBuildingVariants();selectTool(key);return;
 }
 if(!CATALOG[key]||!BUILD_DOCK_KINDS[category]?.includes(CATALOG[key].kind))return;
 if(tool===key){cancelInteraction();return;}
 // Keep the same box list available for placing another building; selection
 // and all quota confirmations go through the existing selectTool() path.
 selectTool(key);
};
document.addEventListener('pointerdown',e=>{
 if(!openBuildingKind&&!openLandscapeGroup)return;
 if(e.target.closest?.('#buildVariantPopup,#tools,#subcategories,#planningCoverageControls'))return;
 closeBuildingVariants();
 renderTools();
});
window.addEventListener('resize',positionBuildingVariants);
window.addEventListener('resize',()=>{planningCoveragePanelKey='';renderPlanningCoverageControls();});
$('planningCoverageRadius').oninput=e=>setPlanningCoverageRadius(e.target.value);
$('planningCoverageOpacity').oninput=e=>setPlanningCoverageOpacity(e.target.value);
$('planningCoverageClose').onclick=()=>setPlanningCoverage(null,false);
$('tools').addEventListener('scroll',positionBuildingVariants,{passive:true});
$('cityQuickModes').onclick=event=>{
 const button=event.target.closest('[data-city-shortcut]');
 if(!button)return;
 const key=button.dataset.cityShortcut;
 if(key==='missionDashboard'){openMissionDashboard();return;}
 if(key==='vehicleUpgrade'){openVehicleUpgrade();return;}
 if(key==='trafficHeat'){toggleTrafficHeat();return;}
 if(!['citizenDashboard','touristDashboard','signalManage','erase'].includes(key))return;
 if(tool===key){
  selectTool('hand');
  if(key==='signalManage'){selected=null;$('inspector').classList.add('hidden');}
 }else selectTool(key);
};
$('toggleDock').onclick=()=>setDockCollapsed(!$('buildDock').classList.contains('is-collapsed'));
// Removing label nodes is decisive: CSS-only hiding was not reliable here.
function toggleCarStatusDiamonds(){carStatusDiamondsVisible=!carStatusDiamondsVisible;syncCarStatusDiamondVisibility();}
function syncCarStatusDiamondVisibility(){
 const hidden=!carStatusDiamondsVisible,button=$('toggleCarDiamonds');
 if(!button)return;
 button.classList.toggle('is-hidden',hidden);
 button.setAttribute('aria-pressed',String(carStatusDiamondsVisible));
 button.setAttribute('aria-label',hidden?'แสดงสถานะรถ อาคาร และเอฟเฟกต์ภารกิจ':'ซ่อนสถานะรถ อาคาร และเอฟเฟกต์ภารกิจ');
 button.title=hidden?'แสดงสถานะรถ อาคาร และหัวใจ/หน้าโกรธจากภารกิจ':'ซ่อนสถานะรถ อาคาร และหัวใจ/หน้าโกรธจากภารกิจ';
 const caption=$('toggleCarDiamondsText');
 if(caption)caption.textContent=hidden?'สถานะอีโมจิ':'ซ่อนสถานะ';
 // Do not change trips, tracking, incident warnings or selected car outline.
 if(renderer3d&&hidden&&renderer3d.carMarkerMesh){
  renderer3d.carMarkerMesh.count=0;
  renderer3d.carMarkerMesh.visible=false;
  renderer3d.carIndicatorHits=[];
 }
 if(hidden){canvasCarMarkerHits=[];clearMissionMoodFlights();hideBuildingCapacityMood();}
}
const diamondToggle=$('toggleCarDiamonds');
if(diamondToggle){diamondToggle.onclick=toggleCarStatusDiamonds;syncCarStatusDiamondVisibility();}

$('closeTouristsDashboard').onclick=()=>{category='roads';dockGroup='roads';selectTool('hand');};
$('touristSearch').oninput=e=>{touristSearch=e.target.value.slice(0,80);touristPage=0;renderTouristDashboard(true);};
$('touristFilters').onclick=e=>{const b=e.target.closest('[data-tourist-filter]');if(b){touristFilter=b.dataset.touristFilter;touristPage=0;renderTouristDashboard(true);}};
$('touristsDashboardBody').onclick=e=>{const person=e.target.closest('[data-tourist-id]');if(person){hideTouristDashboard();selected={kind:'citizen',id:Number(person.dataset.touristId)};renderInspector(true);}else if(e.target.closest('[data-tourist-more]')){touristPage++;renderTouristDashboard(true);}};
$('closeCitizensDashboard').onclick=()=>{category='roads';dockGroup='roads';selectTool('hand');};
$('citizenSearch').oninput=e=>{citizenSearch=e.target.value.slice(0,80);citizenPage=0;renderCitizenDashboard(true);};
$('citizenFilters').onclick=e=>{const b=e.target.closest('[data-citizen-filter]');if(b){citizenFilter=b.dataset.citizenFilter;citizenPage=0;renderCitizenDashboard(true);}};
$('citizensDashboardBody').onclick=e=>{
 const person=e.target.closest('[data-citizen-id]');
 if(person){const id=Number(person.dataset.citizenId);if(state.citizens.has(id)){hideCitizenDashboard();selected={kind:'citizen',id};renderInspector(true);}return;}
 const jump=e.target.closest('[data-citizen-jump]');
 if(jump?.dataset.citizenJump==='issues'){citizenFilter='issues';citizenPage=0;renderCitizenDashboard(true);$('citizensDashboardBody').querySelector?.('.citizen-results')?.scrollIntoView?.({block:'nearest'});return;}
 if(e.target.closest('[data-citizen-more]')){citizenPage++;renderCitizenDashboard(true);}
};$('pause').onclick=()=>{state.speed=state.speed?0:1;updateUI();};document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{const speed=+b.dataset.speed;if(!canUseTimeSpeed(speed))return;state.speed=speed;updateUI();});$('closeInspector').onclick=()=>{selected=null;$('inspector').classList.add('hidden');follow=null;updateBuildingQuickActions();};document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>{selected={kind:b.dataset.inspect};renderInspector();});
let pointers=new Map(),pinch=null,pendingTap=null,lastTap=null;
let mouseOrbit=null,mouseChordHeld=false,mouseRightPending=false;
// Count completed two-button mouse rotations, not frames or stationary clicks.
// This is UI-only onboarding, persisted per browser and independent of city saves.
const ORBIT_HINT_KEY='smcity-camera-mouse-rotations-v1';
let orbitHintCount=0,orbitHintTravel=0;
try{
 const saved=Number(localStorage.getItem(ORBIT_HINT_KEY));
 if(Number.isFinite(saved))orbitHintCount=Math.max(0,Math.min(3,Math.floor(saved)));
}catch{}
function syncMouseOrbitHint(){
 const hint=$('cameraRotateHint');
 if(hint)hint.hidden=orbitHintCount>=3;
}
function finishMouseOrbitHint(){
 if(orbitHintTravel>=14&&orbitHintCount<3){
  orbitHintCount++;
  try{localStorage.setItem(ORBIT_HINT_KEY,String(orbitHintCount));}catch{}
  syncMouseOrbitHint();
 }
 orbitHintTravel=0;
}
syncMouseOrbitHint();
const clampCameraElevation=value=>Math.max(Math.PI*35/180,Math.min(Math.PI*78/180,value));
function beginMouseOrbit(event){
 if(!renderer3d)return false;
 event.preventDefault?.();clearPendingTap();drag=null;hover=null;follow=null;mouseRightPending=false;
 if(!mouseOrbit){mouseOrbit={x:event.clientX,y:event.clientY};orbitHintTravel=0;}
 mouseChordHeld=true;
 if(event.pointerId!=null){canvas.setPointerCapture(event.pointerId);pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});}
 return true;
}
function moveMouseOrbit(event){
 const dx=event.clientX-mouseOrbit.x,dy=event.clientY-mouseOrbit.y;
 if(orbitHintCount<3)orbitHintTravel+=Math.hypot(dx,dy);
 cam.angle=(cam.angle??cameraDefaultAngle)-dx*.0085;
 cam.elevation=clampCameraElevation((cam.elevation??cameraDefaultElevation)+dy*.004);
 mouseOrbit={x:event.clientX,y:event.clientY};renderer3d.updateCamera(cam);
}
function beginTouchOrbit(){
 const entries=[...pointers.entries()].slice(0,2),a=entries[0][1],b=entries[1][1];
 pinch={ids:entries.map(e=>e[0]),a:{...a},b:{...b},distance:Math.max(12,Math.hypot(b.x-a.x,b.y-a.y)),
  rotation:Math.atan2(b.y-a.y,b.x-a.x),x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:cam.z,
  angle:cam.angle??cameraDefaultAngle,elevation:cam.elevation??cameraDefaultElevation};
 clearPendingTap();drag=null;hover=null;follow=null;
}
function moveTouchOrbit(){
 const a=pointers.get(pinch.ids[0]),b=pointers.get(pinch.ids[1]);if(!a||!b||!renderer3d)return;
 const dxA=a.x-pinch.a.x,dyA=a.y-pinch.a.y,dxB=b.x-pinch.b.x,dyB=b.y-pinch.b.y;
 const movedA=Math.hypot(dxA,dyA),movedB=Math.hypot(dxB,dyB);
 const centerX=(a.x+b.x)/2,centerY=(a.y+b.y)/2;
 const distance=Math.max(12,Math.hypot(b.x-a.x,b.y-a.y));
 const difference=Math.abs(distance-pinch.distance);
 const delta=Math.atan2(b.y-a.y,b.x-a.x)-pinch.rotation;
 const twist=Math.atan2(Math.sin(delta),Math.cos(delta));
 const centroidMove=Math.hypot(centerX-pinch.x,centerY-pinch.y);
 // Each finger reports asynchronously; avoid a zoom misfire on the first drag.
 if(!pinch.mode){
  const bothMoved=movedA>3&&movedB>3;
  const similarity=bothMoved?(dxA*dxB+dyA*dyB)/(movedA*movedB):0;
  const dragging=bothMoved&&similarity>.72&&centroidMove>6&&difference<Math.max(18,centroidMove*.55);
  const spreading=bothMoved&&difference>Math.max(8,pinch.distance*.045)&&
   (similarity<.35||difference>centroidMove*1.15);
  const anchoredSpread=!bothMoved&&difference>Math.max(60,pinch.distance*.35)&&Math.abs(twist)<.10;
  const twisting=bothMoved&&Math.abs(twist)>.08&&difference<Math.max(20,pinch.distance*.15);
  if(dragging){pinch.mode='orbit';pinch.orbitKind='drag';}
  else if(spreading||anchoredSpread)pinch.mode='zoom';
  else if(twisting){pinch.mode='orbit';pinch.orbitKind='twist';}
  else return;
 }
 if(pinch.mode==='zoom'){
  // Lock the pinch: spreading fingers never affects yaw or pitch.
  const next=Math.max(.15,Math.min(5.2,pinch.z*distance/pinch.distance));
  if(Math.abs(cam.z-next)<1e-7)return;
  cam.z=next;
 }else if(pinch.orbitKind==='twist'){
  cam.angle=pinch.angle+twist;
 }else{
  // 0.0085 rad/px: 42% faster left-right rotation, without twist noise.
  cam.angle=pinch.angle-(centerX-pinch.x)*.0085;
  cam.elevation=clampCameraElevation(pinch.elevation+(centerY-pinch.y)*.004);
 }
 renderer3d.updateCamera(cam);
}
const ignoredTouchPointers=new Set(),doubleTapDelay=320,doubleTapRadius=44;
function clearPendingTap(perform=false){if(!pendingTap)return;clearTimeout(pendingTap.timer);const action=pendingTap.action;pendingTap=null;lastTap=null;if(perform)action();}
function cancelInteraction(){clearPendingTap();for(const pointerId of pointers.keys())if(canvas.hasPointerCapture?.(pointerId))canvas.releasePointerCapture(pointerId);pointers.clear();pinch=null;mouseOrbit=null;mouseChordHeld=false;mouseRightPending=false;orbitHintTravel=0;drag=null;hover=null;roadDrawAnchor=null;selected=null;follow=null;selectTool('hand');$('inspector').classList.add('hidden');}
canvas.addEventListener('mousedown',e=>{
 if((e.buttons&3)===3&&beginMouseOrbit(e))return;
 if(e.button===2)e.preventDefault();
});
canvas.addEventListener('mouseup',e=>{
 if(mouseChordHeld){if((e.buttons&3)!==3)finishMouseOrbitHint();drag=null;mouseOrbit=null;if(!e.buttons){mouseChordHeld=false;mouseRightPending=false;}return;}
 if(e.button===2&&mouseRightPending){e.preventDefault();cancelInteraction();}
});
function demolitionBuildingAt(clientX,clientY){
 const picked=renderer3d?.pickBuilding?.(clientX,clientY);
 if(picked!=null&&state.buildings.has(picked))return picked;
 const p=world(clientX,clientY),x=Math.floor(p[0]),y=Math.floor(p[1]);
 if(!valid(x,y))return null;
 const buildingId=state.buildGrid[id(x,y)];
 return buildingId>=0&&state.buildings.has(buildingId)?buildingId:null;
}
canvas.addEventListener('pointerdown',e=>{
 mapPointerX=e.clientX;mapPointerY=e.clientY;
 if(e.pointerType!=='touch'&&(e.buttons&3)===3&&beginMouseOrbit(e))return;
 if(e.button===2){e.preventDefault();mouseRightPending=true;canvas.setPointerCapture(e.pointerId);return;}
 if(e.pointerType!=='touch'&&mouseChordHeld)return;
 if(e.pointerType==='touch'&&pendingTap&&pointers.size===0){
  const doubleTap=lastTap&&Date.now()-lastTap.at<=doubleTapDelay&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<=doubleTapRadius;
  if(doubleTap){e.preventDefault();cancelInteraction();ignoredTouchPointers.add(e.pointerId);return;}
  clearPendingTap(true);
 }
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(e.pointerType==='touch'&&activeRoadDraw()){roadDrawAnchor=null;roadPreviewCache=null;$('hint').textContent=roadDrawHint(tool);}
 if(e.pointerType==='touch'&&pointers.size>=2){if(!pinch||!pinch.ids.every(id=>pointers.has(id)))beginTouchOrbit();return;}
 const p=world(e.clientX,e.clientY),x=Math.floor(p[0]),y=Math.floor(p[1]);hover={x,y,rawX:p[0],rawY:p[1],snap:landscapeSnap,decorationRotation:landscapeRotation};
 const landscapeDrag=tool==='hand'&&e.button===0&&!e.shiftKey&&selected?.kind==='landscape'&&landscapeChoicesAt(e.clientX,e.clientY).some(p=>p.item===selected.record.item)?selected.record:null;
 const pan=!landscapeDrag&&(tool==='hand'||tool==='tracking'||tool==='signalManage'||tool==='citizenDashboard'||e.button===1||e.shiftKey);
 const eraseBuildingId=tool==='erase'&&!pan?demolitionBuildingAt(e.clientX,e.clientY):null;
 const initialRoads=(tool==='eraseRoad'||tool==='erase')&&!pan&&eraseBuildingId==null?roadEraseSegmentCells(p[0],p[1],p[0],p[1]):null;
 drag={mouseRoad:!!ROADS[tool]&&!pan&&e.pointerType!=='touch'&&e.button===0,landscape:landscapeDrag,sx:e.clientX,sy:e.clientY,lastX:e.clientX,lastY:e.clientY,x,y,pan,moved:false,
  cells:initialRoads!==null?initialRoads:(valid(x,y)?(ROADS[tool]?roadHoverCells(id(x,y)):[owner(id(x,y))]):[]),
  eraseLastX:p[0],eraseLastY:p[1],eraseBuildingId,eraseSeen:new Set(initialRoads||[])};
});
canvas.addEventListener('pointermove',e=>{
 mapPointerX=e.clientX;mapPointerY=e.clientY;
 if(e.pointerType!=='touch'){
  if((e.buttons&3)===3){if(!mouseOrbit){if(beginMouseOrbit(e))return;}else{e.preventDefault();moveMouseOrbit(e);return;}}
  if(mouseChordHeld){mouseOrbit=null;drag=null;if(!e.buttons){mouseChordHeld=false;mouseRightPending=false;pointers.delete(e.pointerId);}return;}
 }
 const p=world(e.clientX,e.clientY);hover={x:Math.floor(p[0]),y:Math.floor(p[1]),rawX:p[0],rawY:p[1],snap:landscapeSnap,decorationRotation:landscapeRotation,landscape:movingLandscape?{...landscapeItem(movingLandscape),rotation:landscapeRotation}:null};if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch){moveTouchOrbit();hover=null;return;}if(!drag)return;if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>(e.pointerType==='touch'?10:5))drag.moved=true;if(drag.pan){if(renderer3d){const a=world(drag.lastX,drag.lastY),b=world(e.clientX,e.clientY);cam.x-=b[0]-a[0];cam.y-=b[1]-a[1];renderer3d.updateCamera(cam);}else{cam.x-=(e.clientX-drag.lastX)/(T*cam.z);cam.y-=(e.clientY-drag.lastY)/(T*cam.z*.78);}cam.x=Math.max(-20,Math.min(320,cam.x));cam.y=Math.max(-20,Math.min(320,cam.y));follow=null;}else if(ROADS[tool]&&valid(drag.x,drag.y)&&valid(hover.x,hover.y))drag.cells=lineCells(roadConstructionAnchor(id(drag.x,drag.y)),id(hover.x,hover.y));
 else if((tool==='eraseRoad'||tool==='erase')&&drag.eraseBuildingId==null)appendRoadEraseStroke(drag,hover.rawX,hover.rawY);
 drag.lastX=e.clientX;drag.lastY=e.clientY;});
function finishCanvasInteraction(d,x,y,activeTool){
 if(tool!==activeTool)return;
 if(d.landscape){if(d.moved){const p=world(x,y);if(!moveLandscape(d.landscape,p[0],p[1]))toast('ย้ายไม่ได้ · จุดนี้อยู่นอกแผนที่หรือเต็มขีดจำกัดค่ะ');}else inspectAt(x,y);return;}
 if(tool==='landscapeSelect'){if(movingLandscape){const p=world(x,y);if(!moveLandscape(movingLandscape,p[0],p[1],landscapeRotation))toast('ย้ายไม่ได้ · จุดนี้อยู่นอกแผนที่หรือเต็มขีดจำกัดค่ะ');}else inspectAt(x,y);return;}
 if(d.pan){if(!d.moved)inspectAt(x,y);return;}
 if(ROADS[tool]){if(d.mouseRoad)finishMouseRoad(d,x,y);else buildRoad(d.cells,tool);}
 else if(tool==='eraseRoad'||tool==='erase'){
  // Building tap and road drag share a single destructive mode.
  if(d.eraseBuildingId!=null){if(!d.moved)demolishBuilding(state.buildings.get(d.eraseBuildingId),false,{x,y});return;}
  const p=world(x,y);appendRoadEraseStroke(d,p[0],p[1]);
  demolishRoadStroke(d.cells,false,{x,y});
 }
 else if(tool.startsWith('tree:')||tool==='treeRow'||tool==='treeBrush'||tool==='eraseTree'){
  const p=world(x,y);let count=0;
  if(tool==='eraseTree'){const hit=pickLandscapeAt(x,y);toast((hit?deleteLandscape(hit):eraseLandscape(p[0],p[1]))?'ลบต้นไม้/ของตกแต่งแล้วค่ะ':'ไม่พบของตกแต่งที่ต้องลบค่ะ');return;}
  if(tool==='treeRow')count=plantLandscapeStroke(d,x,y,2.8);
  else if(tool==='treeBrush')count=plantLandscapeStroke(d,x,y,1.1);
  else count=plantLandscape(p[0],p[1],tool.slice(5))?1:0;
  toast(count?'วางต้นไม้/ของตกแต่ง '+count+' ชิ้นแล้วค่ะ':!sheetUnlocked(world(x,y)[0],world(x,y)[1])?MAP_SHEET_LOCK_MESSAGE:'วางไม่ได้ · อยู่นอกแผนที่หรือครบ 4,000 ชิ้นแล้วค่ะ');return;
 }
 else if(CATALOG[tool]){if(!movingBuildingId&&buildingQuotaStatus(tool).locked){showBuildingQuotaWarning(tool);return;}const p=world(x,y),placement=assistedBuildingPlacement(tool,p[0],p[1]);if(placement.error){toast(placement.error);return;}if(movingBuildingId)moveBuilding(movingBuildingId,placement.x,placement.y,false,placement.rotation);else buildBuilding(tool,placement.x,placement.y,false,placement.rotation);}
 else{const p=world(x,y),ix=Math.floor(p[0]),iy=Math.floor(p[1]);if(!valid(ix,iy))return;if(tool==='eraseBuilding')demolishBuilding(state.buildings.get(state.buildGrid[id(ix,iy)]),false,{x,y});}
}
canvas.addEventListener('pointerup',e=>{
 if(e.pointerType!=='touch'&&mouseChordHeld){if((e.buttons&3)!==3)finishMouseOrbitHint();e.preventDefault();drag=null;mouseOrbit=null;if(!e.buttons){mouseChordHeld=false;mouseRightPending=false;pointers.delete(e.pointerId);}return;}
 if(e.pointerType!=='touch'&&e.button===2&&mouseRightPending){e.preventDefault();cancelInteraction();return;}
 pointers.delete(e.pointerId);if(ignoredTouchPointers.delete(e.pointerId))return;
 if(pinch){if(pointers.size===0)pinch=null;drag=null;return;}
 if(!drag)return;
 const d=drag,activeTool=tool,x=e.clientX,y=e.clientY;drag=null;
 const action=()=>finishCanvasInteraction(d,x,y,activeTool);
 // Delay only stationary touch taps so the second tap can cancel BEFORE a
 // building/road/demolition confirmation opens. Drags and mouse input stay instant.
 if(e.pointerType==='touch'&&!d.moved){lastTap={x,y,at:Date.now()};pendingTap={action,timer:setTimeout(()=>{pendingTap=null;lastTap=null;action();},doubleTapDelay)};return;}
 action();
});
canvas.addEventListener('pointercancel',e=>{ignoredTouchPointers.delete(e.pointerId);pointers.delete(e.pointerId);drag=null;pinch=null;mouseOrbit=null;mouseChordHeld=false;mouseRightPending=false;orbitHintTravel=0;});canvas.addEventListener('contextmenu',e=>e.preventDefault());
for(const id of ['tools','subcategories','buildVariantPopup'])$(id).addEventListener('contextmenu',e=>{
 if(tool==='hand'||$('dialog').open)return;
 e.preventDefault();cancelInteraction();
});canvas.addEventListener('pointerleave',event=>{if(!event.relatedTarget?.closest?.('#landscapeQuickActions, #mapSheetBuyPin')){hover=null;mapBuyPin.hidden=true;mapPinAnchorSheet=null;}});
canvas.addEventListener('wheel',e=>{e.preventDefault();const before=world(e.clientX,e.clientY);cam.z=Math.max(.15,Math.min(5.2,cam.z*(e.deltaY<0?1.12:.89)));if(renderer3d)renderer3d.updateCamera(cam);const after=world(e.clientX,e.clientY);cam.x+=before[0]-after[0];cam.y+=before[1]-after[1];},{passive:false});
// Close nonmodal city panels when the user touches anywhere else.
// Do not consume the pointer event: map and toolbar remain immediately usable.
// Main dialogs and the login gate handle their own backdrops instead.
document.addEventListener?.('pointerdown',event=>{
 if($('dialog')?.open||$('memberGate')?.open||event.target?.closest?.('#buildingQuickActions,#landscapeQuickActions'))return;
 const daily=document.getElementById('missionDailyAuto');
 if(daily&&!daily.contains?.(event.target))missionAutoClose(true);
 for(const [id,close] of [['inspector','closeInspector'],['citizensDashboard','closeCitizensDashboard'],['touristsDashboard','closeTouristsDashboard']]){
  const panel=$(id);
  if(panel&&!panel.classList.contains('hidden')&&!panel.contains?.(event.target))$(close)?.onclick?.();
 }
},true);
window.addEventListener('keydown',e=>{if($('dialog').open)return;if(e.key==='Escape'){cancelInteraction();return;}if(e.target?.matches?.('input,textarea,select,[contenteditable="true"]'))return;if(e.key?.toLowerCase()==='r'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&rotateLandscape()){e.preventDefault();return;}if(e.code==='Space'){e.preventDefault();state.speed=state.speed?0:1;updateUI();}if(['1','2','5'].includes(e.key)){state.speed=+e.key;updateUI();}if(e.key.toLowerCase()==='h')toggleTrafficHeat();if(e.key.toLowerCase()==='b'){category='roads';selectTool('small');}if(e.key.toLowerCase()==='s'&&(e.ctrlKey||e.metaKey)){e.preventDefault();openCloudSaveDialog();}});
$('inspectContent').onclick=e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,v=+b.dataset.value;
 if(selected?.kind==='landscape'&&a.endsWith('-landscape')){const record=selected.record,item=landscapeItem(record);if(a==='next-landscape'){selectNextLandscape();return;}if(a==='move-landscape')beginMoveLandscape(record);else if(a==='rotate-landscape'&&item){rotateLandscape();}else if(a==='delete-landscape'){if(deleteLandscape(record))toast('ลบของตกแต่งแล้วค่ะ');}return;}
 if(a==='signal-defaults-reset'){
  if(selected?.kind!=='signals')return;const count=restoreRecommendedSignals();
  toast('คืนค่าแนะนำแล้ว '+count+' แยก · กลับสู่ไฟอัตโนมัติทั้งหมด');renderInspector(true);return;
 }
 if(a==='signal-defaults-save'||a==='signal-defaults-apply'){
  if(selected?.kind!=='signals')return;const rawEW=String($('signalDefaultEW').value).trim(),rawNS=String($('signalDefaultNS').value).trim();
  if(!rawEW||!rawNS||!setSignalDefaults(Number(rawEW),Number(rawNS),a==='signal-defaults-apply')){toast('เวลาไฟเขียวต้องเป็นจำนวนเต็ม 5–240 นาทีค่ะ');return;}
  toast(a==='signal-defaults-apply'?'ปรับเวลาไฟเขียวทุกแยกแล้วค่ะ':'บันทึกค่าเริ่มต้นสำหรับแยกใหม่แล้วค่ะ');renderInspector(true);return;
 }
 if(a==='signal-global'){selected={kind:'signals'};renderInspector(true);return;}
 if(a==='signal-ai-buy'){if(selected?.kind==='road'&&selected.id===v)openAISignalUpgrade(v);return;}
 if(a==='signal-ai-detach'){if(selected?.kind==='road'&&selected.id===v)openAISignalDetach(v);return;}
 if(a.startsWith('signal-')){if(selected?.kind!=='road'||selected.id!==v)return;if(a==='signal-save'){const rawEW=String($('signalEW').value).trim(),rawNS=String($('signalNS').value).trim(),eastWest=Number(rawEW),northSouth=Number(rawNS);if(!rawEW||!rawNS||!editSignal(v,{eastWest,northSouth})){toast('ตั้งเวลาไฟเขียวต่อทิศ 5–240 นาที (จำนวนเต็ม) ค่ะ');return;}toast('บันทึกเวลาไฟแยกนี้แล้วค่ะ');}else{const key=a==='signal-manual'?'manual':a==='signal-switch'?'switch':a==='signal-auto'?'auto':'';if(!controlSignal(v,key))return;toast(key==='manual'?'เปิดโหมดควบคุมไฟเองแล้วค่ะ':key==='switch'?'สลับไฟแล้ว · รอแดงทุกทิศ '+SIGNAL_CLEAR_MINUTES+' นาที':'กลับสู่ไฟอัตโนมัติแล้วค่ะ');}renderInspector(true);return;}
 if(a==='incident-resolve'){openTrafficIncident(v);return;}
 if(a==='tow'){removeSelectedVehicle(v);return;}
if(a==='reroute'){const car=state.vehicles.get(v),ok=car?.phase==='stuck'?recoverVehicle(car,true):car?checkDepartureRoute(car):false;toast(ok?'พบเส้นทางแล้ว จะออกเดินทางเมื่อถนนว่าง':'ยังไม่มีเส้นทางที่ไปต่อได้ค่ะ');renderInspector();}if(a==='citizen'){selected={kind:'citizen',id:v};renderInspector();}if(a==='tourist-dashboard'){category='tourists';selectTool('touristDashboard');return;}if(a==='follow'){follow=follow===v?null:v;renderInspector();}if(a==='move-building'){beginMoveBuilding(v);return;}if(a==='demolish')demolishBuilding(state.buildings.get(v));if(a==='heat')toggleTrafficHeat();};

function snapshot(){return JSON.stringify({format:2,coreRoadVersion:coreRoadRequested?1:undefined,mayor:state.mayor,mayorSeed:state.mayorSeed,entryLayout:state.entryLayout,entryConnectionV2:state.entryConnectionV2===true,legacyHighwayTrimV1:state.legacyHighwayTrimV1===true,legacyBridgeStubV1:state.legacyBridgeStubV1===true,trafficPairStats:trafficPairSnapshot(),mapExpansion:{opened:[...state.mapExpansion.opened],purchased:state.mapExpansion.purchased},performance:ensurePerformance(),cityLevel:ensureCityLevel(),buildingQuota:state.buildingQuota,freeMahanakhon:freeMahanakhonCount(),demandNotices:state.demandNotices,intercityHour:state.intercityHour,deliveryRun:state.deliveryRun,vehicleTechUnit:'cars',vehicleTechLevels:state.vehicleTechLevels,morningPlanningDay:state.morningPlanningDay,parkingVersion:PARKING_VERSION,missionStats:state.missionStats,city:state.city,money:state.money,incidentRewards:state.incidentRewards,time:state.time,nextId:state.nextId,profileSeq:state.profileSeq,tourism:state.tourism,plantedTrees:state.plantedTrees,hiddenAutoTrees:state.hiddenAutoTrees,autoTreeRotations:state.autoTreeRotations||{},nextTouristAt:state.nextTouristAt,roads:[...state.roads].map(([i,r])=>[i,{...r,links:[...r.links]}]),buildings:[...state.buildings].map(([i,b])=>[i,{...b,residents:[...b.residents],workers:[...b.workers],visitors:[...b.visitors],parked:[...b.parked],guests:[...(b.guests||[])]}]),citizens:[...state.citizens].map(([i,c])=>[i,{...c,scheduled:[...c.scheduled],failKinds:[...c.failKinds]}]),vehicles:[...state.vehicles].map(([i,v])=>[i,{...v,pathSet:[...v.pathSet],coreRoadResume:coreRoadRequested?coreRoadCheckpoint(v):undefined}]),signals:[...state.signals],signalDefaults:state.signalDefaults,events:state.events,cam,news});}
// Compact, lossless cloud saves. Old uncompressed saves still load unchanged.
const SM_CITY_COMPRESSION='smcity-gzip-json-v1';
async function encodeCloudCity(raw){
 if(typeof raw!=='string'||!raw)throw Error('ข้อมูลเซฟไม่ถูกต้อง');
 if(raw.startsWith('{"__smcityPacked":'))return raw;
 if(raw.length<32768||typeof CompressionStream!=='function'||typeof Blob!=='function'||typeof Response!=='function'||typeof btoa!=='function')return raw;
 try{
  const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  const packed=JSON.stringify({__smcityPacked:SM_CITY_COMPRESSION,payload:btoa(binary)});
  return packed.length<raw.length*.95?packed:raw;
 }catch(error){console.warn('City save compression unavailable:',error);return raw;}
}
async function decodeCloudCity(raw){
 if(typeof raw!=='string'||!raw)throw Error('ข้อมูลเซฟไม่ถูกต้อง');
 const obj=JSON.parse(raw);
 if(!obj||typeof obj!=='object'||!Object.hasOwn(obj,'__smcityPacked'))return raw;
 if(obj.__smcityPacked!==SM_CITY_COMPRESSION||typeof obj.payload!=='string'||obj.payload.length>32000000)throw Error('ไฟล์เซฟบีบอัดไม่ถูกต้อง');
 if(typeof DecompressionStream!=='function'||typeof Blob!=='function'||typeof Response!=='function'||typeof atob!=='function')throw Error('เบราว์เซอร์ไม่รองรับเซฟบีบอัด');
 const bytes=Uint8Array.from(atob(obj.payload),ch=>ch.charCodeAt(0));
 const cityRaw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 if(cityRaw.length>64000000||JSON.parse(cityRaw)?.format!==2)throw Error('ข้อมูลเมืองไม่ถูกต้อง');
 return cityRaw;
}
window.SMGameSaveCodec={encode:encodeCloudCity,decode:decodeCloudCity};
function downloadCityBackup(raw,name){
 const blob=new Blob([raw],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download='SMCITY-'+String(name||'city').replace(/[^a-z0-9\u0e00-\u0e7f_-]+/gi,'-').slice(0,45)+'-'+Date.now()+'.json';
 document.body.appendChild(anchor);anchor.click();anchor.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const SAVE_KEY='traffic-fixer-thailand-saves-v2',LEGACY_SAVE_KEY='traffic-fixer-thailand-v1';
const escapeSaveText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function readLocalSaveSlots(){
 const raw=localStorage.getItem(SAVE_KEY);let slots=[];
 if(raw!==null&&raw!==undefined){const store=JSON.parse(raw);if(store.format!==2||!Array.isArray(store.slots))throw Error('Invalid save collection');slots=store.slots;if(slots.some(s=>!s||typeof s.id!=='string'||typeof s.name!=='string'||typeof s.data!=='string')||new Set(slots.map(s=>s.id)).size!==slots.length)throw Error('Invalid save slots');}
 const legacy=localStorage.getItem(LEGACY_SAVE_KEY);
 if(legacy&&!slots.some(s=>s.id==='legacy'))slots.push({id:'legacy',name:'เซฟเดิม',savedAt:null,data:legacy});
 return slots.sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
}
let saveDBPromise=null,durableSlots=[],durableSlotsReady=false;
function openSaveDB(){
 if(STUDIO_SANDBOX)return Promise.reject(Error('Sandbox storage disabled'));
 if(typeof indexedDB==='undefined')return Promise.reject(new Error('IndexedDBUnavailable'));
 if(!saveDBPromise)saveDBPromise=new Promise((resolve,reject)=>{const request=indexedDB.open('traffic-fixer-thailand',1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('saves'))request.result.createObjectStore('saves',{keyPath:'id'});};request.onerror=()=>reject(request.error||new Error('DatabaseOpenFailed'));request.onblocked=()=>reject(new Error('DatabaseBlocked'));request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();saveDBPromise=null;};resolve(db);};}).catch(e=>{saveDBPromise=null;throw e;});
 return saveDBPromise;
}
function saveDBOperation(db,mode,record){return new Promise((resolve,reject)=>{const tx=db.transaction('saves',mode),store=tx.objectStore('saves');let value;const request=record?store.put(record):store.getAll();request.onsuccess=()=>{value=request.result;};tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(tx.error||request.error||new Error('DatabaseWriteFailed'));});}
function readSaveSlots(){let local=[];try{local=readLocalSaveSlots();}catch(e){if(!durableSlotsReady)throw e;console.warn('Legacy saves unavailable:',e);}const merged=new Map(local.map(s=>[s.id,s]));for(const slot of durableSlots){const old=merged.get(slot.id);if(!old||(slot.savedAt||0)>=(old.savedAt||0))merged.set(slot.id,slot);}return [...merged.values()].sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));}
async function readDurableSaveSlots(){try{const db=await openSaveDB();durableSlots=await saveDBOperation(db,'readonly');durableSlotsReady=true;}catch(e){console.warn('Save database unavailable:',e);return readSaveSlots();}return readSaveSlots();}
function saveFailureMessage(error){const code=error?.name||'Error',message=error?.message||'Unknown';if(code==='QuotaExceededError')return 'พื้นที่บันทึกในเบราว์เซอร์เต็มค่ะ ('+code+')';if(code==='SecurityError'||code==='NotAllowedError')return 'เบราว์เซอร์ไม่อนุญาตให้เก็บข้อมูลเว็บไซต์ค่ะ ('+code+')';return 'บันทึกไม่สำเร็จ: '+code+' · '+message;}
async function saveDurableGame(name,slotId){
 if(STUDIO_SANDBOX)throw Error('Sandbox cannot save cities');
 const clean=String(name).trim().slice(0,80);if(!clean)throw Error('กรุณาใส่ชื่อเซฟ');
 const record={id:slotId,name:clean,savedAt:Date.now(),data:snapshot()};
 try{const db=await openSaveDB();await saveDBOperation(db,'readwrite',record);durableSlots=durableSlots.filter(s=>s.id!==slotId);durableSlots.push(record);durableSlotsReady=true;}
 catch(databaseError){try{const slots=readLocalSaveSlots(),index=slots.findIndex(s=>s.id===slotId);if(index<0)slots.push(record);else slots[index]=record;const raw=JSON.stringify({format:2,slots});localStorage.setItem(SAVE_KEY,raw);if(localStorage.getItem(SAVE_KEY)!==raw)throw Error('Save verification failed');}catch(localError){console.error('Save database failed:',databaseError,'Local save failed:',localError);throw localError;}}
 return record;
}
async function commitDialogSave(name,slotId,button){const error=$('saveError');error.textContent='กำลังบันทึก…';button.disabled=true;try{await saveDurableGame(name,slotId);closeModal();toast('บันทึก “'+String(name).trim().slice(0,80)+'” แล้วค่ะ');}catch(e){error.textContent=saveFailureMessage(e);console.error('Save failed:',e);}finally{button.disabled=false;}}
function saveGame(silent=false,name='บันทึกด่วน',slotId='quick'){
 if(STUDIO_SANDBOX)return false;
 try{const slots=readSaveSlots(),clean=String(name).trim().slice(0,80);if(!clean)throw Error('Missing name');const record={id:slotId,name:clean,savedAt:Date.now(),data:snapshot()},index=slots.findIndex(s=>s.id===slotId);if(index<0)slots.push(record);else slots[index]=record;const raw=JSON.stringify({format:2,slots});localStorage.setItem(SAVE_KEY,raw);if(localStorage.getItem(SAVE_KEY)!==raw)throw Error('Save verification failed');if(!silent)toast('บันทึก “'+clean+'” แล้วค่ะ');return true;}catch(e){console.error('Save failed:',e);if(!silent)toast('บันทึกไม่สำเร็จ เบราว์เซอร์อาจไม่อนุญาตหรือพื้นที่เต็มค่ะ');return false;}
}
function savedBuildingBounds(b){
 if(b.key==='home_mahanakhon'&&!b.mahanakhonExpandedPlotV3){
  if(!b.mahanakhonCompactPlotV2)return{w:10,h:10};
  return (b.rotation||0)%2?{w:6,h:8}:{w:8,h:6};
 }
 return buildingBounds(b);
}
function validateSave(s){
 if(!s||s.format!==2||s.parkingVersion!==PARKING_VERSION)throw Error('เมืองนี้เป็นระบบลานจอดรุ่นเก่า กรุณาเริ่มเมืองใหม่');
 if(s.cityLevel!==undefined){const l=s.cityLevel;
  if(!l||l.version!==CITY_LEVEL_VERSION||!Number.isSafeInteger(l.peakPopulation)||l.peakPopulation<0||l.peakPopulation>1000000||!Number.isSafeInteger(l.level)||(l.level<1||l.level>cityLevelForPeak(l.peakPopulation))||!Number.isSafeInteger(l.claimed)||l.claimed<0||!Number.isSafeInteger(l.aiCredits)||l.aiCredits<0||l.aiCredits>100000||!Array.isArray(l.pending)||l.pending.length>100000||l.pending.some(x=>!x||!Number.isSafeInteger(x.level)||x.level<2||x.level>l.level||!CITY_CRATE_KINDS.includes(x.kind))||!Array.isArray(l.history)||l.history.length>25||l.history.some(x=>!x||!Number.isSafeInteger(x.level)||x.level<2||!CITY_CRATE_KINDS.includes(x.kind)||!Number.isFinite(x.at)))throw Error('Invalid city level save');
 }
 if(s.mapExpansion!==undefined){const m=s.mapExpansion;if(!m||!Array.isArray(m.opened)||m.opened.length>MAP_SHEET_COLUMNS**2||new Set(m.opened).size!==m.opened.length||m.opened.some(k=>typeof k!=='string'||!/^\d{1,2}:\d{1,2}$/.test(k)||k.split(':').some(n=>+n>=MAP_SHEET_COLUMNS))||!Number.isSafeInteger(m.purchased)||m.purchased<0||m.purchased>MAP_SHEET_COLUMNS**2)throw Error('Invalid map expansion');}
 if(s.freeMahanakhon!=null&&(!Number.isSafeInteger(s.freeMahanakhon)||s.freeMahanakhon<0||s.freeMahanakhon>(s.buildingQuota?.home_mahanakhon||0)))throw Error('Invalid free Mahanakhon quota');
 if(s.buildingQuota!=null&&(typeof s.buildingQuota!=='object'||Array.isArray(s.buildingQuota)||Object.values(s.buildingQuota).some(n=>!Number.isSafeInteger(n)||n<0)))throw Error('Invalid building quota');
 if(s.entryLayout!==undefined&&!['north-single-v1','legacy-four'].includes(s.entryLayout))throw Error('Invalid city entrance layout');
 if(s.city!=='phuket')throw Error('ปัจจุบันเปิดให้เล่นเฉพาะแผนที่ภูเก็ต · เซฟเมืองอื่นยังถูกเก็บไว้');
 if(!CITIES[s.city]||!Number.isFinite(s.time)||!Number.isFinite(s.money)||!Number.isInteger(s.nextId)||!Array.isArray(s.events))throw Error('Invalid save');
 if(s.signalDefaults!==undefined){const d=s.signalDefaults;if(!d||!Number.isInteger(d.eastWest)||d.eastWest<SIGNAL_MIN_GREEN||d.eastWest>SIGNAL_MAX_GREEN||!Number.isInteger(d.northSouth)||d.northSouth<SIGNAL_MIN_GREEN||d.northSouth>SIGNAL_MAX_GREEN)throw Error('Invalid default signal setting');}
 if(s.plantedTrees!==undefined&&(!Array.isArray(s.plantedTrees)||s.plantedTrees.length>4000||s.plantedTrees.some(t=>!t||!Number.isFinite(t.x)||!Number.isFinite(t.y)||!valid(Math.floor(t.x),Math.floor(t.y))||(!LANDSCAPE_KINDS.some(k=>k.key===t.kind)&&!RETIRED_DECOR_KINDS.includes(t.kind))||(t.rotation!==undefined&&(!Number.isInteger(t.rotation)||t.rotation<0||t.rotation>3)))))throw Error('Invalid planted trees');
 if(s.vehicleTechLevels!==undefined&&(!Array.isArray(s.vehicleTechLevels)||s.vehicleTechLevels.length!==4||s.vehicleTechLevels.some(g=>!g||VEHICLE_TECHS.some(t=>!Number.isSafeInteger(g[t.key])||g[t.key]<0||(s.vehicleTechUnit!=='cars'&&g[t.key]>25)))))throw Error('Invalid vehicle technology levels');
 if(s.autoTreeRotations!==undefined&&(!s.autoTreeRotations||typeof s.autoTreeRotations!=='object'||Array.isArray(s.autoTreeRotations)||Object.keys(s.autoTreeRotations).length>6000||Object.entries(s.autoTreeRotations).some(([key,angle])=>!/^\d+$/.test(key)||!Number.isInteger(+key)||+key<0||+key>=W*H||!Number.isInteger(angle)||angle<0||angle>3)))throw Error('Invalid tree rotations');
 if(s.hiddenAutoTrees!==undefined&&(!Array.isArray(s.hiddenAutoTrees)||s.hiddenAutoTrees.length>6000||s.hiddenAutoTrees.some(i=>!Number.isInteger(i)||i<0||i>=W*H)))throw Error('Invalid tree clearings');
 for(const key of ['roads','buildings','citizens','vehicles'])if(!Array.isArray(s[key])||s[key].some(e=>!Array.isArray(e)||e.length!==2||!Number.isInteger(e[0])||!e[1])||new Set(s[key].map(e=>e[0])).size!==s[key].length)throw Error('Invalid '+key);
 for(const [i,r]of s.roads)if(i<0||i>=W*H||!ROADS[r.type]||!Array.isArray(r.links)||r.links.some(n=>!Number.isInteger(n)||n<0||n>=W*H))throw Error('Invalid road');
 if(s.city==='phuket'&&s.entryLayout===PHUKET_NORTH_ENTRY&&!s.roads.some(([i,r])=>i===id(PHUKET_ENTRY_X,0)&&r.main))throw Error('Missing Phang Nga entrance');
 if(s.signals!==undefined){if(!Array.isArray(s.signals)||s.signals.length>s.roads.length||new Set(s.signals.map(e=>e?.[0])).size!==s.signals.length)throw Error('Invalid signals');const roads=new Set(s.roads.map(e=>e[0]));for(const e of s.signals){if(!Array.isArray(e)||e.length!==2||!Number.isInteger(e[0])||!roads.has(e[0]))throw Error('Invalid signal node');const c=e[1];if(!c||!Number.isInteger(c.eastWest)||c.eastWest<SIGNAL_MIN_GREEN||c.eastWest>SIGNAL_MAX_GREEN||!Number.isInteger(c.northSouth)||c.northSouth<SIGNAL_MIN_GREEN||c.northSouth>SIGNAL_MAX_GREEN||!['auto','manual','smart'].includes(c.mode)||![0,1].includes(c.axis)||!Number.isFinite(c.holdUntil)||(c.slot!==undefined&&(!Number.isInteger(c.slot)||c.slot<0||c.slot>15))||(c.phaseModel!==undefined&&c.phaseModel!=='approach')||
 (c.mode==='smart'&&(!['green','yellow','clear'].includes(c.smartPhase)||
 !Number.isInteger(c.smartSlot)||c.smartSlot< -1||c.smartSlot>3||
 !Number.isFinite(c.smartUntil)||!Number.isFinite(c.smartSince)||
 !Array.isArray(c.smartLast)||c.smartLast.length>4||
 c.smartLast.some(x=>!Number.isFinite(x))||
 (c.smartWaitSince!==undefined&&(!Array.isArray(c.smartWaitSince)||c.smartWaitSince.length>4||c.smartWaitSince.some(x=>x!==null&&!Number.isFinite(x)))))))throw Error('Invalid signal setting');}}
 for(const [,b]of s.buildings)if(!CATALOG[b.key]||!Number.isInteger(b.x)||!Number.isInteger(b.y)||!valid(b.x,b.y)||!valid(b.x+savedBuildingBounds(b).w-1,b.y+savedBuildingBounds(b).h-1)||!Number.isInteger(b.rotation)||b.rotation<0||b.rotation>3||!Array.isArray(b.parkingSlots)||(b.parkingSlots.length!==CATALOG[b.key].parkingCapacity&&!(b.key==='civic_starter'&&b.parkingSlots.length===60))||['residents','workers','visitors','parked','access'].some(k=>!Array.isArray(b[k])))throw Error('Invalid building');
 for(const [,c]of s.citizens)if(!Array.isArray(c.scheduled)||!Array.isArray(c.failKinds))throw Error('Invalid citizen');
 for(const [,v]of s.vehicles)if(!Array.isArray(v.pathSet)||!Array.isArray(v.path))throw Error('Invalid vehicle');
}
// Existing medium houses were 24x15. Shift each plot *inside its original
// footprint*, toward the unchanged roadside edge, so old saves keep access.
function migrateCompactHomes(){
 // Keep the roadside front edge fixed across both prior home_dual layouts:
 // original 24x15 -> 20x11, or interim 20x8 -> 20x11.
 const moved=new Set(),newHeight=CATALOG.home_dual.plotHeight;
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterCompact){
  // Shrink 6x7 to 5x6 inside the old plot, holding the street edge fixed.
  const rotation=b.rotation||0;
  if(rotation===2||rotation===3)b.x+=1;
  if(rotation===0||rotation===3)b.y+=1;
  b.starterCompact=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterFrontRowV2){
  b.starterFrontRowV2=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterParkingV3){
  b.starterParkingV3=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterCottageV4){
  // 5x6 -> 4x5, entirely inside the previous plot; preserve its street edge.
  const rotation=b.rotation||0;
  if(rotation===2||rotation===3)b.x+=1;
  if(rotation===0||rotation===3)b.y+=1;
  b.starterCottageV4=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterCottage3x3){
  // 4x5 -> 3x3; retain street edge and remain inside the existing plot.
  const rotation=b.rotation||0;
  if(rotation===0)b.y+=2;
  if(rotation===2)b.x+=1;
  if(rotation===3){b.x+=2;b.y+=1;}
  b.starterCottage3x3=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterGroundV6){
  b.starterGroundV6=true;moved.add(b.id);
 }
 for(const b of state.buildings.values())if(b.key==='home_starter'&&!b.starterExitV1){
  // Rebuild saved manoeuvres against the inset exit without moving the plot.
  b.starterExitV1=true;moved.add(b.id);
 }
 for(const b of state.buildings.values()){
  if(b.key!=='home_dual'||b.compactLotV3)continue;
  // New home_dual plots already use the current stacked-parking footprint.
  // Earlier constructors missed compactLotV3 because plannedParking disables
  // dualParking. Do not shift these plots on load: their saved x/y are correct.
  if(b.grandFrontLayout===true||b.grandFrontageV3===true){
   b.compactLotV2=true;
   b.compactLotV3=true;
   continue;
  }
  const previousHeight=b.compactLotV2?8:15,delta=previousHeight-newHeight;
  if(b.rotation===0)b.y+=delta;
  if(b.rotation===3)b.x+=delta;
  b.compactLotV2=true;b.compactLotV3=true;moved.add(b.id);
 }
 // Previous 10x10 Mahanakhon saves are gently contracted INSIDE the
 // original parcel with its street-facing edge unchanged.
 for(const b of state.buildings.values())if(b.key==='home_mahanakhon'&&!b.mahanakhonCompactPlotV2){
  if(b.rotation===0){b.x+=1;b.y+=4;}
  else if(b.rotation===1)b.y+=1;
  else if(b.rotation===2)b.x+=1;
  else if(b.rotation===3){b.x+=4;b.y+=1;}
  b.mahanakhonCompactPlotV2=true;moved.add(b.id);
 }
 // Crop 8x13 to 8x11 inside the former parcel, preserving street access.
 for(const b of state.buildings.values())if(b.key==='shop_large'&&!b.shopCompactLotV1){
  if(b.rotation===0)b.y+=2;
  if(b.rotation===3)b.x+=2;
  b.shopCompactLotV1=true;moved.add(b.id);
 }
 if(!moved.size)return;
 for(const v of state.vehicles.values()){
  if(!moved.has(v.lotBuilding)&&!moved.has(v.fromId)&&!moved.has(v.toId))continue;
  if(moved.has(v.lotBuilding)&&v.lotPath){
   v.lotPath=null;v.lotDistance=0;v.lotReady=false;v.lotBuilding=null;v.parkingStage=false;v.heldPose=null;
   v.mergeCommitted=false;v.mergeExitActive=false;v.mergeEscapeId=null;
   v.parkingStage=false;v.parkingReplanAt=0;v.occKey=null;v.stopReason='';
   if(v.phase==='parking_in'){v.phase='driving';v.speed=0;}
   else if(v.phase==='parking_out'){v.phase='departing';v.speed=0;v.departureRouteVersion=-1;v.retryAt=0;}
  }
  if(moved.has(v.fromId)&&v.phase==='departing'){v.departureRouteVersion=-1;v.retryAt=0;}
 }
}
// Do not let a dimension upgrade overwrite roads, homes or the map edge.
// Expand old 8x6 saves around the same FRONT pair of driveway nodes.
// If the room is unavailable, preserve the exact original 80-car footprint
// under a hidden legacy catalogue key, rather than corrupt the saved city.
function migrateMahanakhonSpaciousLots(){
 rebuildFootprint();
 const oldBounds=b=>b.key==='home_mahanakhon'&&!b.mahanakhonExpandedPlotV3
  ?((b.rotation||0)%2?{w:6,h:8}:{w:8,h:6}):buildingBounds(b);
 let changed=0;
 for(const b of state.buildings.values()){
  if(b.key!=='home_mahanakhon'||b.mahanakhonExpandedPlotV3)continue;
  const rotation=b.rotation||0;
  const nx=b.x-(rotation===0||rotation===2?3:rotation===3?2:0);
  const ny=b.y-(rotation===1||rotation===3?3:rotation===0?2:0);
  const wider={...b,x:nx,y:ny,mahanakhonExpandedPlotV3:true};
  const bounds=buildingBounds(wider);
  let clear=valid(nx,ny)&&valid(nx+bounds.w-1,ny+bounds.h-1);
  if(clear)for(let y=ny;y<ny+bounds.h&&clear;y++)for(let x=nx;x<nx+bounds.w;x++){
   if(state.footprint[id(x,y)]>=0){clear=false;break;}
   for(const other of state.buildings.values()){
    if(other.id===b.id)continue;
    const o=oldBounds(other);
    if(x>=other.x&&x<other.x+o.w&&y>=other.y&&y<other.y+o.h){clear=false;break;}
   }
   if(!clear)break;
  }
  if(clear&&homeSideClearanceCells(wider).some(i=>state.homeSideRoadFootprint?.[i]))clear=false;
  if(clear){b.x=nx;b.y=ny;}
  else b.key='home_mahanakhon_compact';
  b.mahanakhonExpandedPlotV3=true;b.grandSignal=null;changed++;
  for(const v of state.vehicles.values()){
   if(v.lotBuilding!==b.id)continue;
   grandSignalRelease(v);v.grandCrossing=null;v.lotPath=null;v.lotDistance=0;
   v.lotReady=false;v.lotBuilding=null;v.parkingStage=false;
   v.mergeCommitted=false;v.mergeExitActive=false;v.mergeEscapeId=null;v.heldPose=null;
   if(v.phase==='parking_in'){v.phase='driving';v.speed=0;v.parkingReplanAt=0;}
   else if(v.phase==='parking_out'){v.phase='departing';v.speed=0;v.departureRouteVersion=-1;v.retryAt=0;}
  }
 }
 return changed;
}
function migrateJourneyRules(){
 for(const c of state.citizens.values()){
  if(c.tourist||c.journeyRuleVersion===25)continue;
  c.journeyRuleVersion=25;c.late=false;c.pain=0;c.lowHappyDays=0;
  const plans=new Set([c.dailyPlan,c.lifeRun?.plan,...Object.values(c.lifePlans||{})]);
  for(const plan of plans){if(!plan||plan.version>=25)continue;
   const oldAdvance=ensureRoutine(c).advance;
   for(const step of plan.steps||[])if(step.kind==='work'&&!step.resume)step.deadline=Math.min(step.until,(step.deadline??step.at+65)+oldAdvance);
   const work=(plan.steps||[]).find(step=>step.kind==='work'&&!step.resume);if(work)plan.desiredArrival=work.deadline;
   plan.version=25;
  }
  const v=state.vehicles.get(c.vehicleId);if(v){v.late=false;v.startedAt=state.time;v.congestionMinutes=0;
   if(v.kind==='home')v.deadline=null;
   const step=v.life&&(c.lifeRun?.day===v.life.day&&c.lifeRun.token===v.life.token?c.lifeRun.plan:lifePlan(c,v.life.day))?.steps[v.life.index];if(step&&v.kind==='work'){v.deadline=v.life.day*1440+step.deadline;v.workEnd=v.life.day*1440+step.until;}
  }
 }
}
// Saved cities always restart at the following 06:00. Do NOT call daily()
// here: an offline load is not a simulated day and cannot mint tax income.
function advanceLoadedCityToMorning(){
 const savedTime=state.time,next=(performanceDay(savedTime)+1)*1440+360;
 const day=Math.floor(next/1440);
 // Remove transient visitors, trips, lane claims and temporary traffic
 // reservations. Permanent roads, buildings, citizens, money and upgrades
 // are never changed by the clock conversion.
 for(const c of [...state.citizens.values()])if(c.tourist)removeCitizen(c);
 clearCityVehicles();state.occ.clear();state.reservations.clear();
 state.activeTraffic.clear();parkingMerges=[];parkingClaimMap.clear();parkingGateByVehicle.clear();
 oppositeExitPairSince.clear();incidentCases.clear();incidentForVehicle.clear();
 incidentScanAt=-Infinity;state.events=[];state.time=next;
 state.lastMinute=next-1;state.lastDay=day;state.lastImmigration=next;
 state.lastPass=next;state.morningPlanningDay=null;state.nextActivityCheck=next;
 state.intercityHour=null;state.intercityRouteCache=null;state.deliveryRun=null;
 state.nextTouristAt=next+3;state.incidentRewards={day,count:0};
 for(const road of state.roads.values()){road.load=0;road.wait=0;}
 for(const b of state.buildings.values()){
  b.queue=[];b.grandSignal=null;b.reservedResidents=0;b.reservedService=0;
  b.visitors.clear();b.guests.clear();b.parked.clear();
  b.parkingSlots=Array(CATALOG[b.key].parkingCapacity).fill(null);
  b.arrivals=0;
  if(Array.isArray(b.moveOutCooldowns))b.moveOutCooldowns=b.moveOutCooldowns.filter(at=>at>next);
 }
 for(const c of state.citizens.values()){
  if(c.removed||!c.resident)continue;
  c.vehicleId=null;c.pending=null;c.queued=null;c.lifeRun=null;
  c.activityUntil=null;c.sleepUntil=null;c.dailyPlan=null;c.serviceMission=null;
  c.scheduled=new Set();c.lifePlans={};
  c.locationId=c.homeId;c.location='home';c.state='อยู่บ้าน';
  c.lastTax=workTax(c,day-1);
  c.pain=0;c.failKinds?.clear();
  const home=state.buildings.get(c.homeId);
  if(home){home.residents.add(c.id);home.parked.add(c.id);}
  if(!c.profile)c.profile=profile(c.id);
  ensureRoutine(c);
 }
 // Restart unadmitted residents through the same trip/reservation bookkeeping.
 // A disconnected home gets a bounded no-route gate wait instead of an orphan.
 for(const c of [...state.citizens.values()]){
  if(c.resident||c.removed||c.tourist)continue;
  c.vehicleId=null;c.pending=null;c.queued=null;c.lifeRun=null;
  c.locationId=null;c.location='gate';c.state='รอเริ่มย้ายเข้าใหม่';
  const home=state.buildings.get(c.homeId),gates=home?[...state.gates].filter(n=>state.roads.has(n)).sort((a,b)=>distance(a,id(home.x,home.y))-distance(b,id(home.x,home.y))):[];
  let restored=false;
  for(const gate of gates)if(createTrip(c,'moveIn',null,c.homeId,gate,null,next+1440)){restored=true;break;}
  if(!restored&&gates.length)restored=createTrip(c,'moveIn',null,c.homeId,gates[0],null,next+1440,{restoreMoveIn:true});
  if(!restored)removeCitizen(c);
 }
 syncParkingSlots();
 // Close old score snapshots, but explicitly skip tax/maintenance settlement:
 // loading the same city repeatedly must never create money.
 closePerformanceDay();
 missionFinishDay(performanceDay(),{tax:0,business:0,maint:0},0);
 for(const c of state.citizens.values()){
  if(!c.resident||c.removed||c.tourist)continue;
  if(c.movingOut){schedule(c,next+1,'moveOut');continue;}
  scheduleDay(c,day);scheduleDay(c,day+1);
 }
 reconcile();syncCitizenVehicleTech();
 addNews('โหลดเซฟ · เริ่มเช้าวันใหม่ 06:00');
}
// One-time conversion of the original four edge highways. The layout marker is
// persisted by snapshot(); the original cloud/backup save is never overwritten.
function migrateLegacyPhuketEntrance(s){
 const roads=new Map(s.roads.map(([n,r])=>[n,{...r,links:[...r.links]}]));
 const protectedAccess=new Set();
 for(const [,b] of s.buildings)for(const a of b.access||[]){
  const n=typeof a==='number'?a:a?.node;if(Number.isInteger(n))protectedAccess.add(n);
 }
 const originalAxes=(x,y)=>x===150||y===150;
 const oldMain=n=>{const r=roads.get(n),[x,y]=xy(n);return !!r?.main&&r.type==='large'&&originalAxes(x,y);};
 const landRoad=(n,type)=>{
  const [x,y]=xy(n);
  return x>0&&x<W-1&&y>0&&y<H-1&&roadVisualCoveredCells(n,type).every(k=>{const [u,v]=xy(k);return !isPhuketWaterTile(u,v);});
 };
 const removed=new Set();
 // Walk inward only from each former gate; keep all inland roads, branches
 // and saved building access. Removing a gate does not remove a player's road.
 for(const [x,y,dx,dy] of [[150,0,0,1],[W-1,150,-1,0],[150,H-1,0,-1],[0,150,1,0]]){
  for(let k=0;k<150;k++){
   const n=id(x+dx*k,y+dy*k),r=roads.get(n);
   if(!oldMain(n)||protectedAccess.has(n)||landRoad(n,r.type))break;
   if(r.links.some(j=>roads.has(j)&&!oldMain(j)))break;
   removed.add(n);
  }
 }
 for(const n of removed)roads.delete(n);
 for(const r of roads.values())r.links=r.links.filter(n=>!removed.has(n));
 // Construct only the new bridge approach, not the starter village or the
 // starter east-west collector: the old city's location remains untouched.
 const occupied=new Set();
 for(const [,b] of s.buildings){
  const {w,h}=savedBuildingBounds(b);
  for(let y=b.y;y<b.y+h;y++)for(let x=b.x;x<b.x+w;x++)occupied.add(id(x,y));
 }
 const approach=[],mainY=150-PHUKET_START_SHIFT;
 for(let y=0;y<=mainY;y++){
  const n=id(PHUKET_ENTRY_X,y),r=roads.get(n);
  if(roadVisualCoveredCells(n,'large').some(k=>occupied.has(k)))break;
  if(r&&r.type!=='large')break;
  if(!r)roads.set(n,{type:'large',main:true,links:[],load:0,wait:0});
  if(y===0)roads.get(n).main=true;
  if(approach.length){
   const p=approach[approach.length-1],a=roads.get(p),b=roads.get(n);
   if(!a.links.includes(n))a.links.push(n);
   if(!b.links.includes(p))b.links.push(p);
  }
  approach.push(n);
  // A compatible existing road already provides a connection; do not extend
  // the new road through an established town.
  if(r&&y>0&&landRoad(n,'large'))break;
 }
 if(!approach.length||!approach.some(n=>landRoad(n,'large')))throw Error('ไม่สามารถวางทางเข้าใหม่โดยไม่ทับเมืองเดิม');
 // Unlock only the new land approach, without charging for or changing the
 // user's purchased sheets. Older pre-expansion saves use legacy restoration.
 const opened=new Set(s.mapExpansion?.opened||[]);
 for(const n of approach){const [x,y]=xy(n);if(!isPhuketWaterTile(x,y))opened.add(mapSheetId(Math.floor(x/MAP_SHEET_SIZE),Math.floor(y/MAP_SHEET_SIZE)));}
 return {...s,entryLayout:PHUKET_NORTH_ENTRY,roads:[...roads],
  signals:(s.signals||[]).filter(([n])=>!removed.has(n)),
  ...(s.mapExpansion?{mapExpansion:{...s.mapExpansion,opened:[...opened]}}:{}),
  // Existing load-to-06:00 behavior clears transient trips anyway. Avoid
  // restoring lane reservations from routes that referenced removed gates.
  vehicles:[]};
}

// Repair the disconnected approach on both original and already migrated saves.
// Use the normal construction validator against a temporary graph, never move
// a building or change money, and persist the repair marker on the next save.
function repairLegacyPhuketConnection(s){
 // Old V2 flags were not proof of a coastal connection. Inspect topology.
 const roads=new Map(s.roads.map(([n,r])=>[n,{...r,links:new Set(r.links)}]));
 const gate=id(PHUKET_ENTRY_X,0);
 if(!roads.has(gate))return s;
 const legacyNodes=[...roads].filter(([n,r])=>{const [x,y]=xy(n);return r.main&&r.type==='large'&&(x===150||y===150);}).map(([n])=>n);
 if(!legacyNodes.length)return {...s,entryConnectionV2:true};
 const component=(start,seen=new Set())=>{
  const list=[start];seen.add(start);
  for(let i=0;i<list.length;i++)for(const n of roads.get(list[i])?.links||[])
   if(!seen.has(n)&&roads.get(n)?.links.has(list[i])){seen.add(n);list.push(n);}
  return list;
 };
 const gateNodes=component(gate),gateSet=new Set(gateNodes),seen=new Set(gateNodes),groups=[];
 const accessCounts=new Map();
 for(const [,b] of s.buildings)for(const a of b.access||[]){
  const n=typeof a==='number'?a:a?.node;
  if(roads.has(n))accessCounts.set(n,(accessCounts.get(n)||0)+1);
 }
 const score=nodes=>nodes.reduce((n,k)=>n+(accessCounts.get(k)||0),0);
 for(const n of legacyNodes)if(!seen.has(n)){const nodes=component(n,seen);groups.push({nodes,score:score(nodes)});}
 groups.sort((a,b)=>b.score-a.score||b.nodes.length-a.nodes.length);
 const gateHasOld=legacyNodes.some(n=>gateSet.has(n));
 const gateCity={nodes:gateNodes,score:score(gateNodes)};
 const city=gateHasOld&&(!groups.length||gateCity.score>=groups[0].score)?gateCity:groups[0];
 if(!city)return s;
 // Even if a previous shortcut reached the city, join the old coastal end
 // if it is still a dead end. Never remove the player's existing shortcut.
 const oldNorthEnds=city.nodes.filter(n=>{
  const r=roads.get(n),[x,y]=xy(n);
  return r.main&&r.type==='large'&&r.links.size===1&&x===150&&y<150&&!accessCounts.has(n);
 });
 if(!oldNorthEnds.length&&gateHasOld&&city===gateCity)return {...s,entryConnectionV2:true};
 const live=state,allSheets=new Set();
 for(let y=0;y<MAP_SHEET_COLUMNS;y++)for(let x=0;x<MAP_SHEET_COLUMNS;x++)allSheets.add(mapSheetId(x,y));
 const temporary={...live,roads,buildings:new Map(s.buildings),footprint:new Int32Array(W*H).fill(-1),buildGrid:new Int32Array(W*H).fill(-1),homeSideRoadFootprint:new Uint8Array(W*H),mapExpansion:{opened:allSheets},money:Number.MAX_SAFE_INTEGER};
 let chosen=null;
 const occupied=new Set();
 for(const [,b] of s.buildings){
  const bounds=savedBuildingBounds(b);
  for(let y=b.y;y<b.y+bounds.h;y++)for(let x=b.x;x<b.x+bounds.w;x++)if(valid(x,y)){const n=id(x,y);temporary.buildGrid[n]=b.id??0;occupied.add(n);}
 }
 const planted=new Set((s.plantedTrees||[]).map(t=>id(Math.floor(t.x),Math.floor(t.y))));
 const line=(a,b)=>{
  const [x,y]=xy(a),[u,v]=xy(b),dx=Math.sign(u-x),dy=Math.sign(v-y);
  if(dx&&dy)return [];
  return Array.from({length:Math.max(Math.abs(u-x),Math.abs(v-y))+1},(_,k)=>id(x+k*dx,y+k*dy));
 };
 const fits=(path,type)=>{
  if(path.length<2||new Set(path).size!==path.length)return false;
  // Do not convert any existing street, touch the water, buildings or planted
  // decorations. Only the two selected endpoints may be existing road nodes.
  if(path.slice(1,-1).some(n=>roads.has(n)||roadVisualCoveredCells(n,type).some(k=>occupied.has(k)||planted.has(k)||isPhuketWaterTile(...xy(k)))))return false;
  if(ROADS[roads.get(path[0]).type].lanes<ROADS[type].lanes||ROADS[roads.get(path.at(-1)).type].lanes<ROADS[type].lanes)return false;
  return !checkRoad(path,type).error;
 };
 try{
  state=temporary;rebuildFootprint();
  // Prefer the old north-facing highway end. Follow the north coast on land,
  // keeping the original eight-lane width and avoiding new junctions in town.
  const oldEnds=oldNorthEnds.length?oldNorthEnds:city.nodes.filter(n=>{
   const r=roads.get(n),[x,y]=xy(n);
   return r.main&&r.type==='large'&&x===150&&y<75&&r.links.size<=2&&!accessCounts.has(n)&&!isPhuketWaterTile(x,y);
  }).sort((a,b)=>xy(a)[1]-xy(b)[1]).slice(0,8);
  const bridgeNodes=gateNodes.filter(n=>{
   const r=roads.get(n),[x,y]=xy(n);
   return x===PHUKET_ENTRY_X&&y>0&&r.type==='large'&&r.main&&r.links.size<=2&&!accessCounts.has(n)&&!isPhuketWaterTile(x,y);
  });
  const coastal=[];
  const polyline=points=>{
   const p=[points[0]];
   for(let i=1;i<points.length;i++){
    if(points[i]===points[i-1])continue;
    const seg=line(points[i-1],points[i]);if(!seg.length)return [];
    p.push(...seg.slice(1));
   }
   return p;
  };
  const addCoastal=(points,source)=>{
   const compact=points.filter((n,i)=>i===0||n!==points[i-1]);
   // Give large-road bends room for the existing rounded road renderer.
   for(let i=1;i<compact.length;i++)if(compact.length>2&&distance(compact[i-1],compact[i])<5)return;
   const path=polyline(compact);
   if(path.length<2||path.length>180||new Set(path).size!==path.length)return;
   let coastCost=0;
   for(const n of path){const [x,y]=xy(n);coastCost+=Math.max(0,y-phuketCoastNorthY(x));}
   // End-to-end joins are preferable to leaving a redundant approach stub.
   const endPenalty=roads.get(source).links.size===1?0:14;
   coastal.push({path,cost:coastCost/path.length*3+path.length*.45+endPenalty+(compact.length-2)*3});
  };
  for(const end of oldEnds)for(const source of bridgeNodes){
   const [x,y]=xy(end),[u,v]=xy(source);
   if(x>=u)continue;
   if(end===source)continue;
   if(y===v)addCoastal([end,source],source);
   else{
    addCoastal([end,id(u,y),source],source);
    addCoastal([end,id(x,v),source],source);
    // Two sweeping right-angle bends approximate the north-coast contour.
    for(let mx=x+5;mx<=u-5;mx++)addCoastal([end,id(mx,y),id(mx,v),source],source);
   }
   // Try a deeper coastal shelf when the beach contour or existing
   // decorations block the simplest bend. Still stay north of the city.
   for(let cy=Math.max(y,v)+5;cy<=Math.min(75,Math.max(y,v)+20);cy+=5){
    addCoastal([end,id(x,cy),id(u,cy),source],source);
    for(let mx=x+5;mx<=u-10;mx+=5)
     addCoastal([end,id(mx,y),id(mx,cy),id(u-5,cy),id(u-5,v),source],source);
   }
  }
  coastal.sort((a,b)=>a.cost-b.cost);
  for(const {path} of coastal)if(fits(path,'large')){chosen={path,type:'large'};break;}
  // No inland shortcut: if the coastal corridor is blocked, preserve the
  // saved city and let the player decide where to connect it.
 }finally{state=live;}
 if(!chosen)return s;
 const {path,type}=chosen;
 for(const n of path)if(!roads.has(n))roads.set(n,{type,main:false,links:new Set(),load:0,wait:0});
 for(let i=1;i<path.length;i++){roads.get(path[i-1]).links.add(path[i]);roads.get(path[i]).links.add(path[i-1]);}
 const connected=component(gate);
 if(!connected.includes(path[0])||!connected.includes(path.at(-1)))return s;
 const opened=new Set(s.mapExpansion?.opened||[]);
 for(const n of path)for(const k of roadVisualCoveredCells(n,roads.get(n).type)){
  const [x,y]=xy(k);opened.add(mapSheetId(Math.floor(x/MAP_SHEET_SIZE),Math.floor(y/MAP_SHEET_SIZE)));
 }
 return {...s,entryConnectionV2:true,roads:[...roads].map(([n,r])=>[n,{...r,links:[...r.links]}]),vehicles:[],
  ...(s.mapExpansion?{mapExpansion:{...s.mapExpansion,opened:[...opened]}}:{})};
}

// One-time cleanup of unused ends of the original four-way starter highway.
// Retain the north approach, new bridge, player roads and building frontage.
function trimLegacyPhuketHighways(s){
 if(s.legacyHighwayTrimV1===true)return s;
 const roads=new Map(s.roads.map(([n,r])=>[n,{...r,links:new Set(r.links)}]));
 const gate=id(PHUKET_ENTRY_X,0);
 const old=n=>{const r=roads.get(n),[x,y]=xy(n);return !!r?.main&&r.type==='large'&&(x===150||y===150);};
 const legacy=[...roads.keys()].filter(old);
 if(!legacy.length)return {...s,legacyHighwayTrimV1:true};
 const adjacent=new Map([...roads.keys()].map(n=>[n,new Set()]));
 for(const [n,r] of roads)for(const k of r.links)if(k!==n&&roads.has(k)){adjacent.get(n).add(k);adjacent.get(k).add(n);}
 const reached=new Set([gate]),queue=[gate];
 for(let i=0;i<queue.length;i++)for(const k of roads.get(queue[i])?.links||[])if(!reached.has(k)&&roads.get(k)?.links.has(queue[i])){reached.add(k);queue.push(k);}
 if(!legacy.some(n=>reached.has(n)))return s;
 const protectedNodes=new Set([gate,...(s.signals||[]).map(([n])=>n)]);
 const nearBuildings=new Set();
 for(const [,b] of s.buildings){
  for(const a of b.access||[]){const n=typeof a==='number'?a:a?.node;if(Number.isInteger(n))protectedNodes.add(n);}
  const {w,h}=savedBuildingBounds(b);
  for(let y=b.y-5;y<b.y+h+5;y++)for(let x=b.x-5;x<b.x+w+5;x++)if(valid(x,y))nearBuildings.add(id(x,y));
 }
 for(const n of legacy){
  const ns=adjacent.get(n),[x,y]=xy(n);
  if(ns.size>=3||[...ns].some(k=>!old(k))||nearBuildings.has(n)||(x===150&&y<=150))protectedNodes.add(n);
 }
 const removed=new Set();
 for(const end of legacy){
  const [x,y]=xy(end);
  if(x===150&&y<=150||adjacent.get(end).size>1||protectedNodes.has(end))continue;
  const chain=[];let n=end,prev=null;
  while(old(n)&&!protectedNodes.has(n)&&!removed.has(n)){
   const ns=adjacent.get(n);if(ns.size>2)break;
   chain.push(n);const next=[...ns].find(k=>k!==prev);if(next==null)break;
   prev=n;n=next;
  }
  // Keep five cells past the last used segment for the rounded turnaround.
  for(const k of chain.slice(0,Math.max(0,chain.length-5)))removed.add(k);
 }
 for(const n of removed)roads.delete(n);
 for(const [n,r] of roads){
  for(const k of r.links)if(removed.has(k))r.links.delete(k);
  if(old(n))r.legacyRemovable=true;
 }
 return {...s,legacyHighwayTrimV1:true,roads:[...roads].map(([n,r])=>[n,{...r,links:[...r.links]}]),
  ...(removed.size?{vehicles:[],signals:(s.signals||[]).filter(([n])=>!removed.has(n))}:{})};
}

// The old migration built a straight bridge approach as far as y=50.
// Once the coastal road branches off that approach, remove only its unused
// inland tail, so the former T-junction becomes the normal rounded bend.
function trimLegacyBridgeStub(s){
 if(s.legacyBridgeStubV1===true)return s;
 const roads=new Map(s.roads.map(([n,r])=>[n,{...r,links:new Set(r.links)}]));
 const gate=id(PHUKET_ENTRY_X,0),limit=150-PHUKET_START_SHIFT;
 const original=n=>{const r=roads.get(n),[x,y]=xy(n);return !!r?.main&&r.type==='large'&&x===PHUKET_ENTRY_X&&y>0&&y<=limit;};
 const oldCity=n=>{const r=roads.get(n),[x,y]=xy(n);return !!r?.main&&r.type==='large'&&(x===150||y===150);};
 if(![...roads.keys()].some(oldCity))return {...s,legacyBridgeStubV1:true};
 const adjacent=new Map([...roads.keys()].map(n=>[n,new Set()]));
 for(const [n,r] of roads)for(const k of r.links)if(k!==n&&roads.has(k)){adjacent.get(n).add(k);adjacent.get(k).add(n);}
 const protectedNodes=new Set((s.signals||[]).map(([n])=>n));
 for(const [,b] of s.buildings){
  for(const a of b.access||[]){const n=typeof a==='number'?a:a?.node;if(Number.isInteger(n))protectedNodes.add(n);}
  const {w,h}=savedBuildingBounds(b);
  for(let y=b.y-5;y<b.y+h+5;y++)for(let x=b.x-5;x<b.x+w+5;x++)if(valid(x,y))protectedNodes.add(id(x,y));
 }
 const reach=(start,excluded=new Set())=>{
  const seen=new Set([start]),q=[start];
  for(let i=0;i<q.length;i++)for(const k of roads.get(q[i])?.links||[])
   if(!excluded.has(k)&&!seen.has(k)&&roads.get(k)?.links.has(q[i])){seen.add(k);q.push(k);}
  return seen;
 };
 const ends=[...roads.keys()].filter(n=>original(n)&&adjacent.get(n).size===1).sort((a,b)=>b-a);
 for(const end of ends){
  let n=end;const chain=[];
  while(original(n)&&!protectedNodes.has(n)){
   const [x,y]=xy(n),prev=id(x,y-1),next=id(x,y+1),ns=adjacent.get(n);
   if(!ns.has(prev)||[...ns].some(k=>k!==prev&&k!==next)||ns.size!==(chain.length?2:1))break;
   chain.push(n);n=prev;
  }
  if(!chain.length||!original(n)||adjacent.get(n).size!==3)continue;
  // A junction must have the approach back to the bridge and a separate
  // westward coastal connector. No deletion if a city road uses the tail.
  const [x,y]=xy(n),up=id(x,y-1),side=id(x-1,y);
  if(!adjacent.get(n).has(up)||!adjacent.get(n).has(side))continue;
  const removed=new Set(chain),after=reach(gate,removed);
  if(!after.has(n)||!after.has(side)||![...after].some(oldCity))continue;
  const before=reach(gate);
  if([...before].some(k=>!after.has(k)&&!removed.has(k)))continue;
  const invalidSignals=new Set([n,...chain]);
  const refund=(s.signals||[]).filter(([k,r])=>invalidSignals.has(k)&&r.mode==='smart').length;
  // Only the obsolete junction signal is removed; its purchased AI quota
  // is returned by the same rule as a normal player demolition.
  for(const k of removed)roads.delete(k);
  for(const r of roads.values())for(const k of r.links)if(removed.has(k))r.links.delete(k);
  return {...s,legacyBridgeStubV1:true,roads:[...roads].map(([k,r])=>[k,{...r,links:[...r.links]}]),
   signals:(s.signals||[]).filter(([k])=>!invalidSignals.has(k)),vehicles:[],
   ...(refund?{cityLevel:{...(s.cityLevel||newCityLevel()),aiCredits:Math.min(100000,(s.cityLevel?.aiCredits||0)+refund)}}:{})};
 }
 return s;
}
function loadGame(silent=false,slotId=null,rawOverride=null,options={}){const previous={state,cam,news,mayorEntryPending};try{const slots=rawOverride===null?readSaveSlots():[],slot=slotId?slots.find(s=>s.id===slotId):slots[0],raw=rawOverride??slot?.data;if(!raw){if(!silent)toast('ยังไม่มีเมืองที่บันทึกไว้ค่ะ');return false;}let s=JSON.parse(raw);validateSave(s);if(coreRoadRequested&&s.coreRoadVersion!==1)throw Error('เซฟเดิมใช้กับ Core ใหม่ไม่ได้ กรุณาเริ่มเมืองใหม่');if(!coreRoadRequested&&s.coreRoadVersion===1)throw Error('กรุณาเปิดโหมด Core เพื่อโหลดเซฟนี้');const legacyEntrance=s.city==='phuket'&&s.entryLayout!==PHUKET_NORTH_ENTRY;reset(s.city,false);if(legacyEntrance){s=migrateLegacyPhuketEntrance(s);validateSave(s);}if(s.legacyHighwayTrimV1!==true)s=repairLegacyPhuketConnection(s);s=trimLegacyPhuketHighways(s);s=trimLegacyBridgeStub(s);validateSave(s);state.entryConnectionV2=s.entryConnectionV2===true;state.legacyHighwayTrimV1=s.legacyHighwayTrimV1===true;state.legacyBridgeStubV1=s.legacyBridgeStubV1===true;state.intercityHour=s.intercityHour&&Number.isInteger(s.intercityHour.hour)&&Number.isInteger(s.intercityHour.total)&&s.intercityHour.total>=0&&Number.isInteger(s.intercityHour.next)&&s.intercityHour.next>=0&&s.intercityHour.next<=s.intercityHour.total?{hour:s.intercityHour.hour,total:s.intercityHour.total,next:s.intercityHour.next,offset:Math.floor(s.intercityHour.offset||0)%4}:null;state.deliveryRun=s.deliveryRun&&Number.isInteger(s.deliveryRun.night)&&Array.isArray(s.deliveryRun.plan)&&Number.isInteger(s.deliveryRun.next)&&s.deliveryRun.plan.length<=3000?{...s.deliveryRun,next:Math.max(0,Math.min(s.deliveryRun.plan.length,s.deliveryRun.next)),delivered:s.deliveryRun.delivered||{}}:null;state.money=s.money;state.vehicleTechLevels=normalizedVehicleTechLevels(s.vehicleTechLevels,s.vehicleTechUnit,s.citizens);state.time=s.time;state.mayor=mayorEngine&&s.mayor?mayorEngine.restore(s.mayor,s.time):undefined;state.mayorSeed=Number.isInteger(s.mayorSeed)?s.mayorSeed:state.mayorSeed;state.morningPlanningDay=s.morningPlanningDay;const savedRewards=s.incidentRewards||{};state.incidentRewards={day:Math.floor(s.time/1440),count:savedRewards.day===Math.floor(s.time/1440)&&Number.isFinite(savedRewards.count)?Math.max(0,Math.min(INCIDENT_REWARD_DAILY_LIMIT,Math.floor(savedRewards.count))):0};state.nextId=s.nextId;state.profileSeq=s.profileSeq??s.citizens.length;state.lastImmigration=s.time;state.lastPass=s.time;state.tourism=s.tourism;state.plantedTrees=(s.plantedTrees||[]).filter(t=>!RETIRED_DECOR_KINDS.includes(t.kind));state.hiddenAutoTrees=s.hiddenAutoTrees||[];state.autoTreeRotations=s.autoTreeRotations||{};state.landscapeVersion=0;state.nextTouristAt=s.nextTouristAt||s.time+3;state.missionStats=restoreMissionStats(s.missionStats);missionAutoClose();state.roads=new Map(s.roads.map(([i,r])=>[i,{...r,links:new Set(r.links)}]));state.buildings=new Map(s.buildings.map(([i,b])=>[i,{...b,residents:new Set(b.residents),workers:new Set(b.workers),visitors:new Set(b.visitors),parked:new Set(b.parked),guests:new Set(b.guests||[]),moveOutCooldowns:Array.isArray(b.moveOutCooldowns)?b.moveOutCooldowns.filter(expiry=>Number.isFinite(expiry)&&expiry>s.time).slice(0,CATALOG[b.key]?.residents||0):[]}]));// Preserve old civic plots, parked cars and active trips without shrinking old saves.
 restoreMapExpansion(s.mapExpansion);
 if(legacyEntrance&&!s.mapExpansion)for(let y=0;y<=150-PHUKET_START_SHIFT;y++){const x=PHUKET_ENTRY_X;if(state.roads.has(id(x,y))&&!isPhuketWaterTile(x,y))state.mapExpansion.opened.add(mapSheetId(Math.floor(x/MAP_SHEET_SIZE),Math.floor(y/MAP_SHEET_SIZE)));}
 for(const b of state.buildings.values())if(b.key==='civic_starter'&&b.parkingSlots.length===60)b.key='civic_legacy';
 state.buildingQuota=restoreBuildingQuota(s.buildingQuota);state.freeMahanakhon=Math.min(s.freeMahanakhon||0,state.buildingQuota.home_mahanakhon||0);state.demandNotices=restoreDemandNotices(s.demandNotices);state.citizens=new Map(s.citizens.map(([i,c])=>[i,{...c,scheduled:new Set(c.scheduled),failKinds:new Set(c.failKinds)}]));state.cityLevel=restoreCityLevel(s.cityLevel);state.vehicles=new Map(s.vehicles.map(([i,v])=>[i,{...v,trafficModel:v.trafficModel??1,pathSet:new Set(v.pathSet)}]));trafficPairRestore(s.trafficPairStats);state.signals=new Map(s.signals||[]);nextAISignalPoll=-Infinity;state.signalDefaults=s.signalDefaults||state.signalDefaults;state.events=s.events;eventHeapify();cam=s.cam||cam;news=s.news||[];migrateCompactHomes();migrateMahanakhonSpaciousLots();migrateJourneyRules();migrateActivity251();rebuildFootprint();state.buildGrid.fill(-1);for(const b of state.buildings.values()){markBuildingPlot(b,b.id);b.access=accessFor(b);}// Previously saved grand homes share the exact same 11x13 footprint, so
 // relocate only internal geometry and reset in-flight lot manoeuvres.
 // Preserve citizens, parking reservations and every existing save.
 for(const b of state.buildings.values())if(b.key==='home_grand'&&!b.grandFrontageV3){
  b.grandFrontageV3=true;
  b.grandSignal=null;
  for(const v of state.vehicles.values())if(v.lotBuilding===b.id&&v.lotPath){
   grandSignalRelease(v);v.grandCrossing=null;v.lotPath=null;v.lotDistance=0;
   v.lotReady=false;v.lotBuilding=null;v.parkingStage=false;
   if(v.phase==='parking_in'){v.phase='driving';v.speed=0;v.parkingReplanAt=0;}
   else if(v.phase==='parking_out'){v.phase='departing';v.mergeCommitted=false;v.departureRouteVersion=-1;v.speed=0;}
  }
 }
 for(const b of state.buildings.values())if(b.key==='home_grand'&&!b.grandFrontLayout){
  b.grandFrontLayout=true;b.grandSignal=null;
  for(const v of state.vehicles.values())if(v.lotBuilding===b.id&&v.lotPath){
   grandSignalRelease(v);v.grandCrossing=null;v.lotPath=null;v.lotDistance=0;
   v.lotReady=false;v.parkingReplanAt=0;v.lotBuilding=null;
   if(v.phase==='parking_in'){v.phase='driving';v.speed=0;}
   else if(v.phase==='parking_out'){v.phase='departing';v.mergeCommitted=false;v.departureRouteVersion=-1;v.speed=0;}
  }
 }
 for(const v of state.vehicles.values())if(['driving','parking_out'].includes(v.phase)||v.phase==='parking_in'&&v.occKey)occupy(v,v.pos);for(const v of state.vehicles.values())if(v.phase==='driving'&&!v.coreRoadResume)refreshMotionReservations(v,motionPlan(v),motionDistance(v));reconcile();
 for(const c of state.citizens.values()){
  if(c.tourist)continue;
  if(!c.profile)c.profile=profile(c.id);
  ensureRoutine(c);
  if(!c.dailyPlan||!Number.isFinite(c.dailyPlan.day))c.dailyPlan=planForDay(c,Math.floor(state.time/1440));
 }
 syncCitizenVehicleTech();migratePerformance(s.performance);migrateTravelPlanning();const resumeMayor=s.coreRoadVersion===1||options.studioResume===true||!!(mayorEngine&&s.mayor?.version===1);if(!resumeMayor)advanceLoadedCityToMorning();else{state.lastMinute=Math.floor(state.time)-1;state.lastDay=Math.floor(state.time/1440);state.nextActivityCheck=state.time;resetSimulationRuntime();addNews('โหลดเซฟ · เล่นต่อ ณ เวลาที่บันทึก');}mayorEntryPending=false;const lessonPrompt=$('lessonChoice');if(lessonPrompt?.open){lessonPrompt.oncancel=null;lessonPrompt.close();}if(mayorEngine)mayorAdvance();state.speed=0;scanIncidents(true);renderTools();updateUI();window.SMGameCreatorActivity?.('load');if(!silent)toast(resumeMayor?'โหลดเซฟแล้ว · เวลา '+timeText(state.time)+' · กด ▶ เพื่อเล่นต่อค่ะ':'โหลดเซฟแล้ว · เริ่มวันใหม่ 06:00 กด ▶ เพื่อเล่นต่อค่ะ');return true;}catch(e){state=previous.state;cam=previous.cam;news=previous.news;mayorEntryPending=previous.mayorEntryPending;console.error('Load failed:',e);$('cityName').textContent=CITIES[state.city].name;$('citySub').textContent=CITIES[state.city].sub;$('mapLabel').innerHTML=CITIES[state.city].en+'<small>'+'THAILAND'+' · สร้างเมืองในแบบคุณ</small>';renderTools();updateUI();if(!silent)toast(e.message?.includes('Core')?e.message:e.message?.includes('เฉพาะแผนที่ภูเก็ต')?e.message:e.message?.includes('ลานจอดรุ่นเก่า')?'เมืองเก่าใช้กับลานจอดระบบใหม่ไม่ได้ กรุณาเริ่มเมืองใหม่ค่ะ':'โหลดเซฟนี้ไม่ได้ เมืองปัจจุบันและข้อมูลเซฟยังอยู่ค่ะ');return false;}}
// A developer can load a copy into the current session; no other user's save is changed.
window.SMGameLoadCreatorSave=(raw,name)=>{
 if(!window.SMGameCreatorCanOpen||!window.SMGameAccount?.user||typeof raw!=='string'||!raw)return false;
 const cleanName=escapeSaveText(String(name||'เมืองผู้เล่น').slice(0,80));
 confirmAction('โหลดสำเนาเซฟ “'+cleanName+'”',
  'เมืองปัจจุบันที่ยังไม่ได้บันทึกจะถูกแทนที่ด้วยสำเนาเซฟ แต่เซฟต้นฉบับของผู้เล่นจะไม่เปลี่ยนแปลง',
  async()=>{try{const city=await decodeCloudCity(raw);if(loadGame(false,null,city))toast('โหลดสำเนาเซฟผู้เล่นสำเร็จค่ะ');}catch(error){console.error('Creator save decoding failed:',error);toast('โหลดเซฟไม่ได้: '+(error?.message||'ข้อมูลเมืองไม่ถูกต้อง'));}});
 return true;
};
// Serialize only on a creator-triggered request; never send the full city in regular heartbeats.
window.SMGameCaptureLiveSnapshot=()=>snapshot();
window.SMGameLiveNotice=message=>toast(String(message||'สำเนาเมืองถูกส่งเพื่อวิเคราะห์ปัญหา'));
function saveSlotSummary(slot){try{const s=JSON.parse(slot.data);return escapeSaveText(CITIES[s.city]?.name||'เมือง')+' · อาคาร '+(s.buildings?.length||0)+' แห่ง · '+(slot.savedAt?escapeSaveText(new Date(slot.savedAt).toLocaleString('th-TH')):'บันทึกจากเวอร์ชันเดิม');}catch{return 'ข้อมูลเซฟอ่านไม่ได้';}}
function saveSlotRows(slots,mode){return slots.map((slot,i)=>`<div style="padding:10px 0;border-bottom:1px solid #dce4de"><strong data-no-localize style="overflow-wrap:anywhere">${escapeSaveText(slot.name)}</strong><p style="margin:4px 0">${saveSlotSummary(slot)}</p><div class="actions"><button id="slotAction${i}">${mode==='save'?'เขียนทับเซฟนี้':'โหลดเซฟนี้'}</button></div></div>`).join('');}
async function openSaveDialog(){
 let slots;try{slots=await readDurableSaveSlots();}catch{toast('อ่านรายการเซฟไม่ได้ ข้อมูลเดิมยังเก็บอยู่ค่ะ');return;}
 modal(`<span class="eyebrow">SAVE CITY</span><h2>บันทึกเมือง</h2><label for="saveName">ชื่อเซฟ</label><input id="saveName" maxlength="80" autocomplete="off" style="display:block;box-sizing:border-box;width:100%;margin:8px 0" value="${escapeSaveText((CITIES[state.city].name+' วันที่ '+(Math.floor(state.time/1440)+1)))}"><p id="saveError" role="status" aria-live="polite" style="overflow-wrap:anywhere"></p><div class="actions"><button id="createSave" class="primary">บันทึกเป็นเซฟใหม่</button><button id="saveClose">กลับไปเล่น</button></div>${slots.length?'<h3>เซฟที่มีอยู่</h3>'+saveSlotRows(slots,'save'):''}`);
 $('saveClose').onclick=closeModal;
 $('createSave').onclick=()=>{const name=$('saveName').value.trim();if(!name){toast('ใส่ชื่อเซฟก่อนค่ะ');$('saveName').focus();return;}const slotId='save-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);return commitDialogSave(name,slotId,$('createSave'));};
 slots.forEach((slot,i)=>$('slotAction'+i).onclick=()=>{closeModal();confirmAction('เขียนทับ “'+escapeSaveText(slot.name)+'”','ข้อมูลในเซฟนี้จะเปลี่ยนเป็นเมืองที่กำลังเล่น',()=>{modal('<h2>บันทึกเมือง</h2><p id="saveError" role="status" aria-live="polite"></p><div class="actions"><button id="retrySave">ลองอีกครั้ง</button><button id="saveBack">กลับไปเล่น</button></div>');$('saveBack').onclick=closeModal;$('retrySave').onclick=()=>commitDialogSave(slot.name,slot.id,$('retrySave'));commitDialogSave(slot.name,slot.id,$('retrySave'));});});
}
async function openLoadDialog(){
 let slots;try{slots=await readDurableSaveSlots();}catch{toast('อ่านรายการเซฟไม่ได้ ข้อมูลเดิมยังเก็บอยู่ค่ะ');return;}
 modal(`<span class="eyebrow">LOAD CITY</span><h2>เลือกเซฟที่ต้องการโหลด</h2>${slots.length?saveSlotRows(slots,'load'):'<p>ยังไม่มีเซฟ กดบันทึกเมืองเพื่อตั้งชื่อและสร้างเซฟก่อนค่ะ</p>'}<div class="actions"><button id="loadClose">กลับไปเล่น</button></div>`);
 $('loadClose').onclick=closeModal;
 slots.forEach((slot,i)=>$('slotAction'+i).onclick=()=>{closeModal();confirmAction('โหลด “'+escapeSaveText(slot.name)+'”','เมืองที่ยังไม่ได้บันทึกจะถูกแทนที่ด้วยเซฟที่เลือก',()=>loadGame(false,slot.id));});
}
// All visible save operations use the authenticated Supabase account.
// Historic local saves are left on the device but are never read or written by the game menus.
window.SMGameOnCloudSaved=()=>{toast('บันทึกเกมออนไลน์แล้วค่ะ');window.SMGameCreatorActivity?.('save');};
// After guest registration and the first cloud save, show the regular Save/Load panel.
// Share the same entry point with registered players to avoid duplicate menus.
window.SMGameOpenSaveDialog=()=>openCloudSaveDialog();
let cloudSaveOperation=null;
function showCloudSaveStatus(operation){
 const saving=operation.status==='saving',success=operation.status==='success';
 const heading=saving?'กำลังบันทึก':success?'บันทึกสำเร็จ':'บันทึกไม่สำเร็จ';
 operation.revision=modal('<div class="save-workspace save-operation"><div class="save-status-row '+operation.status+'" role="status" aria-live="polite" aria-busy="'+saving+'">'+
  '<span class="save-status-symbol" aria-hidden="true">'+(saving?'◌':success?'✓':'!')+'</span><div class="save-status-copy"><h2>'+heading+'</h2><strong>'+escapeSaveText(operation.name)+'</strong>'+
  '<p id="cloudSaveStateText">'+(saving?'กำลังเตรียมและส่งข้อมูลเมือง…':success?'เซิร์ฟเวอร์ยืนยันว่าบันทึกเมืองแล้วค่ะ':escapeSaveText(operation.error||'กรุณาลองอีกครั้งค่ะ'))+'</p></div></div>'+
  (saving?'<p class="save-hint">รอจนกว่าจะขึ้นว่าบันทึกสำเร็จ ก่อนปิดหรือรีเฟรชเกม</p>':'')+
  '<div class="save-operation-actions">'+
  (!saving&&!success?'<button id="cloudSaveRetry" class="primary">ลองอีกครั้ง</button><button id="cloudSaveBackup">ดาวน์โหลดสำรอง</button>':'')+
  (!saving?'<button id="cloudSaveList" class="'+(success?'primary':'')+'">รายการเซฟ</button>':'')+
  '<button id="cloudSaveBack">'+(saving?'กลับไปเล่น':'ปิด')+'</button></div></div>');
 $('cloudSaveBack').onclick=closeModal;
 if(!saving)$('cloudSaveList').onclick=openCloudSaveDialog;
 if(!saving&&!success){
  $('cloudSaveRetry').onclick=()=>saveCloudCity(operation.name,operation.slotId,operation);
  $('cloudSaveBackup').onclick=()=>{try{downloadCityBackup(operation.serialized||snapshot(),operation.name);toast('ดาวน์โหลดสำเนาเมืองแล้ว เก็บไฟล์นี้ไว้ค่ะ');}catch(error){toast('ดาวน์โหลดไม่สำเร็จ: '+(error?.message||'กรุณาลองอีกครั้ง'));}};
 }
}
async function saveCloudCity(name,slotId,retry=null){
 if(cloudSaveOperation?.status==='saving'){showCloudSaveStatus(cloudSaveOperation);return false;}
 const api=window.SMGameAccount,accountId=api?.user?.id;
 if(!accountId){toast('กรุณาเข้าสู่ระบบก่อนบันทึกค่ะ');return false;}
 if(retry&&retry.accountId!==accountId){toast('กรุณาใช้บัญชีเดิมเพื่อลองบันทึกอีกครั้งค่ะ');return false;}
 const operation={name,slotId,accountId,status:'saving',serialized:retry?.serialized||null,error:''};
 cloudSaveOperation=operation;showCloudSaveStatus(operation);
 try{
  // Paint the waiting state before serializing a large city on the main thread.
  if(typeof window.requestAnimationFrame==='function')await new Promise(resolve=>window.requestAnimationFrame(()=>setTimeout(resolve,0)));
  if(api.user?.id!==accountId)throw Error('บัญชีผู้ใช้เปลี่ยน กรุณาเข้าสู่ระบบอีกครั้งค่ะ');
  operation.serialized??=snapshot();
  if(dialogRevision===operation.revision)$('cloudSaveStateText').textContent='กำลังบันทึกเมืองบนเซิร์ฟเวอร์…';
  const packed=await encodeCloudCity(operation.serialized);
  if(dialogRevision===operation.revision)$('cloudSaveStateText').textContent='กำลังส่งข้อมูลเมืองแบบบีบอัด…';
  await api.save(name,slotId,packed);
  operation.status='success';
  window.SMGameCreatorActivity?.('save');
  if(dialogRevision===operation.revision)showCloudSaveStatus(operation);
  toast('บันทึกสำเร็จ: '+name);return true;
 }catch(error){
  console.error('Cloud save failed:',error);operation.status='error';operation.error=error?.message||'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองอีกครั้งค่ะ';
  if(dialogRevision===operation.revision)showCloudSaveStatus(operation);
  toast('บันทึกไม่สำเร็จ: '+operation.error);return false;
 }
}
function confirmSaveAction(title,body,confirmText,callback,danger=false){
 modal('<div class="save-workspace save-confirm"><h2>'+escapeSaveText(title)+'</h2><p>'+escapeSaveText(body)+'</p>'+
 '<div class="save-operation-actions"><button id="cancelDialog">ยกเลิก</button><button id="confirmDialog" class="'+(danger?'danger':'primary')+'">'+escapeSaveText(confirmText)+'</button></div></div>');
 $('cancelDialog').onclick=openCloudSaveDialog;
 $('confirmDialog').onclick=()=>{closeModal();callback();};
}
async function openCloudSaveDialog(){
 if(cloudSaveOperation?.status==='saving'){showCloudSaveStatus(cloudSaveOperation);return;}
 const api=window.SMGameAccount;
 if(!api?.user){if(api?.openPanel)api.openPanel();else if(api?.requestSaveLogin)api.requestSaveLogin(snapshot(),'');else toast('กรุณาเข้าสู่ระบบก่อนเซฟค่ะ');return;}
 const accountId=api.user.id;
 const revision=modal('<div class="save-workspace save-compact"><header class="save-panel-head"><h2>เซฟเกม</h2></header><p class="save-mini-state" role="status">กำลังโหลดรายการเซฟ…</p><div class="save-panel-footer"><button id="saveLoadingClose">ปิด</button></div></div>');
 $('saveLoadingClose').onclick=closeModal;
 let slots;
 try{slots=await api.listSaves();if(dialogRevision!==revision||api.user?.id!==accountId)return;}
 catch(e){
  console.error('Online saves:',e);
  if(dialogRevision===revision){
   $('dialogContent').innerHTML='<div class="save-workspace save-compact"><header class="save-panel-head"><h2>เซฟเกม</h2></header><p class="save-mini-state" role="alert">อ่านรายการเซฟไม่สำเร็จ กรุณาลองใหม่ค่ะ</p><div class="save-operation-actions"><button id="saveListRetry" class="primary">ลองอีกครั้ง</button><button id="saveListClose">ปิด</button></div></div>';
   $('saveListRetry').onclick=openCloudSaveDialog;$('saveListClose').onclick=closeModal;
  }return;
 }
 const rows=slots.map((slot,i)=>{
  const when=Number.isFinite(slot.savedAt)?new Date(slot.savedAt).toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'}):'ไม่ระบุเวลา';
  return '<article class="save-slot-card" role="listitem"><div class="save-slot-heading"><div><h3 data-no-localize title="'+escapeSaveText(slot.name)+'">'+escapeSaveText(slot.name)+'</h3><time>'+escapeSaveText(when)+'</time></div></div>'+
   '<div class="save-slot-controls"><button type="button" class="primary" id="onlineLoad'+i+'">โหลด</button>'+
   '<details class="save-slot-more"><summary aria-label="จัดการเซฟ '+escapeSaveText(slot.name)+'" title="จัดการเซฟ">⋯</summary>'+
   '<div class="save-slot-actions"><button type="button" id="onlineOverwrite'+i+'">เขียนทับ</button><button type="button" class="danger" id="onlineDelete'+i+'">ลบเซฟ</button></div></details></div></article>';
 }).join('');
 const defaultName=CITIES[state.city].name+' วันที่ '+(Math.floor(state.time/1440)+1);
 modal('<div class="save-workspace save-compact"><header class="save-panel-head"><div><h2>เซฟเกม</h2><p>บันทึกและโหลดเมืองของคุณ</p></div></header>'+
  '<section class="save-create-compact"><label for="onlineSaveName">บันทึกเมืองปัจจุบัน</label>'+
  '<div class="save-create-row"><input id="onlineSaveName" maxlength="80" autocomplete="off" value="'+escapeSaveText(defaultName)+'">'+
  '<button id="onlineCreate" type="button" class="primary">บันทึก</button></div>'+
  '<p id="onlineSaveError" role="status" aria-live="polite"></p></section>'+
  '<section class="save-list-section"><div class="save-list-heading"><h3>เซฟของฉัน</h3><span>'+fmt(slots.length)+' รายการ</span></div>'+
  '<div class="save-slot-list" role="list">'+(rows||'<p class="save-mini-state">ยังไม่มีเซฟเกม</p>')+'</div></section>'+
  '<details class="save-backup"><summary>ไฟล์สำรอง <span>นำเข้า / ดาวน์โหลด</span></summary>'+
  '<div class="save-backup-body"><label for="onlineImport">นำเข้าไฟล์เมือง (.json)</label>'+
  '<input id="onlineImport" type="file" accept=".json,application/json"><p id="onlineImportError" role="status" aria-live="polite"></p>'+
  '<button type="button" id="onlineExport">ดาวน์โหลดเมืองปัจจุบัน</button></div></details>'+
  '<div class="save-panel-footer"><button id="onlineClose">ปิด</button></div></div>');
 $('onlineClose').onclick=closeModal;
 $('onlineExport').onclick=()=>{try{downloadCityBackup(snapshot(),CITIES[state.city].name);toast('ดาวน์โหลดสำเนาเมืองปัจจุบันแล้วค่ะ');}catch(error){toast('ดาวน์โหลดไม่ได้: '+(error?.message||'กรุณาลองอีกครั้ง'));}};
 $('onlineImport').onchange=async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try{
   if(file.size>64000000)throw Error('ไฟล์ใหญ่เกิน 64 MB');
   const raw=await decodeCloudCity(await file.text());
   validateSave(JSON.parse(raw));
   confirmSaveAction('เปิดเมืองจากไฟล์สำรอง','เมืองที่กำลังเล่นและยังไม่บันทึกจะถูกแทนที่ เซฟออนไลน์เดิมไม่เปลี่ยนแปลง','เปิดเมือง',()=>loadGame(false,null,raw));
  }catch(error){console.error('City backup import failed:',error);$('onlineImportError').textContent='นำเข้าไม่ได้: '+(error?.message||'ไฟล์ไม่ถูกต้อง');}
 };
 const newSlotId='cloud-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
 $('onlineCreate').onclick=async()=>{
  const button=$('onlineCreate'),error=$('onlineSaveError'),name=$('onlineSaveName').value.trim().slice(0,80);
  if(!name){error.textContent='กรุณาตั้งชื่อเซฟค่ะ';$('onlineSaveName').focus();return;}
  button.disabled=true;
  try{await saveCloudCity(name,newSlotId);}
  finally{button.disabled=false;}
 };
 slots.forEach((slot,i)=>{
  $('onlineLoad'+i).onclick=()=>{
   confirmSaveAction('โหลดเมือง “'+slot.name+'”','เมืองที่กำลังเล่นและยังไม่บันทึกจะถูกแทนที่','โหลดเมือง',async()=>{
    if(typeof api.getSave!=='function'){if(loadGame(false,null,slot.data))toast('โหลดเซฟออนไลน์แล้วค่ะ');return;}
    const loading=modal('<div class="save-workspace save-operation"><div class="save-status-row saving"><span class="save-status-symbol" aria-hidden="true">◌</span><div class="save-status-copy"><h2>กำลังโหลดเมือง</h2><p>กำลังอ่านข้อมูลเซฟ…</p></div></div><div class="save-operation-actions"><button id="saveLoadCancel">กลับไปเล่น</button></div></div>');
    $('saveLoadCancel').onclick=closeModal;
    try{const raw=await decodeCloudCity(await api.getSave(slot.id));if(dialogRevision!==loading||api.user?.id!==accountId)return;closeModal();if(loadGame(false,null,raw))toast('โหลดเซฟออนไลน์แล้วค่ะ');}
    catch(e){console.error('Online load failed:',e);if(dialogRevision!==loading)return;closeModal();toast('โหลดเมืองไม่สำเร็จ: '+(e.message||'กรุณาลองใหม่'));}
   });
  };
  $('onlineOverwrite'+i).onclick=()=>{
   confirmSaveAction('เขียนทับ “'+slot.name+'”','ข้อมูลเดิมในเซฟนี้จะถูกแทนที่ด้วยเมืองปัจจุบัน','เขียนทับ',async()=>{await saveCloudCity(slot.name,slot.id);});
  };
  $('onlineDelete'+i).onclick=()=>{
   confirmSaveAction('ลบเซฟ “'+slot.name+'”','ลบเซฟออนไลน์นี้ถาวร และไม่สามารถกู้จากเกมได้','ลบเซฟ',async()=>{
    const currentRevision=dialogRevision;try{await api.deleteSave(slot.id);toast('ลบเซฟออนไลน์แล้วค่ะ');if(dialogRevision===currentRevision)await openCloudSaveDialog();}
    catch(e){console.error('Cloud delete failed:',e);toast('ลบเซฟไม่สำเร็จ: '+(e.message||'กรุณาลองใหม่'));if(dialogRevision===currentRevision)await openCloudSaveDialog();}
   },true);
  };
 });
}
function openNewCityDialog(){
 modal('<span class="eyebrow">NEW CITY</span><h2>เริ่มเมืองใหม่ · ภูเก็ต</h2><p>เริ่มเมืองบนเกาะภูเก็ต พร้อมถนนหลัก 8 เลนและเงิน 500,000 บาท</p><div class="actions"><button id="newCity" class="primary">เริ่มเมืองใหม่</button><button id="newCityCancel">ยกเลิก</button></div>');
 $('newCityCancel').onclick=closeModal;
 $('newCity').onclick=()=>confirmAction('เริ่มเมืองใหม่','เมืองปัจจุบันที่ยังไม่ได้บันทึกจะหายไป เซฟเดิมที่บันทึกไว้ไม่เปลี่ยนแปลง',()=>startNewCity('phuket'));
}
function openAccountDialog(){
 const api=window.SMGameAccount;
 if(!api?.user){api?.openSignIn?.();return;}
 modal(`<span class="eyebrow">MY ACCOUNT</span><h2>บัญชีผู้ใช้</h2>
 <p class="account-identity"><span class="account-avatar">◉</span><strong>${escapeSaveText(api.displayName||api.user.email||'ผู้เล่น')}</strong><small>เชื่อมต่อบัญชีแล้ว</small></p>
 <details class="account-password"><summary>เปลี่ยนรหัสผ่าน</summary>
 <label for="accountOldPassword">รหัสผ่านปัจจุบัน</label>
 <input id="accountOldPassword" type="password" autocomplete="current-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <label for="accountNewPassword">รหัสผ่านใหม่</label>
 <input id="accountNewPassword" type="password" autocomplete="new-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <label for="accountConfirmPassword">ยืนยันรหัสผ่านใหม่</label>
 <input id="accountConfirmPassword" type="password" autocomplete="new-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <p id="accountChangeNotice" role="status" aria-live="polite"></p>
 <div class="actions"><button id="accountChangePassword" class="primary">บันทึกรหัสผ่านใหม่</button></div></details><div class="actions account-footer"><button id="accountSignOut">ออกจากระบบ</button><button id="accountClose" class="primary">กลับไปเล่น</button></div>`);
 $('accountClose').onclick=closeModal;
 $('accountChangePassword').onclick=async()=>{
  const oldPw=$('accountOldPassword').value,newPw=$('accountNewPassword').value,confirm=$('accountConfirmPassword').value;
  const error=$('accountChangeNotice'),button=$('accountChangePassword'),revision=dialogRevision;
  if(!newPw){error.textContent='กรุณากรอกรหัสผ่านใหม่ค่ะ';return;}
  if(newPw!==confirm){error.textContent='ยืนยันรหัสผ่านใหม่ไม่ตรงกันค่ะ';return;}
  if(newPw===oldPw){error.textContent='กรุณาตั้งรหัสผ่านใหม่ที่ต่างจากเดิมค่ะ';return;}
  button.disabled=true;error.textContent='กำลังเปลี่ยนรหัสผ่าน…';
  try{await api.changePassword(oldPw,newPw);if(dialogRevision!==revision)return;$('accountOldPassword').value='';$('accountNewPassword').value='';$('accountConfirmPassword').value='';error.textContent='เปลี่ยนรหัสผ่านสำเร็จแล้วค่ะ';}
  catch(e){error.textContent='เปลี่ยนรหัสผ่านไม่สำเร็จ: '+(e.message||'กรุณาตรวจสอบรหัสผ่านเดิม');}
  finally{button.disabled=false;}
 };
 $('accountSignOut').onclick=()=>{
  confirmAction('ออกจากระบบ','ออกจากบัญชีโดยไม่ปิดเมืองปัจจุบัน ถ้ายังไม่เซฟออนไลน์ เมืองนี้อาจหายเมื่อปิดหน้าเว็บ',async()=>{
   try{await api.signOut();closeModal();}
   catch(e){console.error('Sign out:',e);toast('ออกจากระบบไม่สำเร็จค่ะ');}
  });
 };
}
window.SMGameAuthReset=()=>{}; // Authentication must never erase the active guest city.
function cityBugReport(){
 // Use the root-cause incident map refreshed by tick() every three game minutes.
 // Do not rescan from the report: motion planning can initialize vehicle fields.

 const reasons={},categories={},vehicles=[],issues=[],suspected=[],normalQueues=[];
 for(const v of state.vehicles.values()){
  const reason=v.phase==='stuck'?(v.stopReason||'ไม่มีเส้นทาง'):v.phase==='gate_waiting'||v.phase==='departing'?'รอออกจากอาคาร/ประตู':v.stopReason||'กำลังเดินทาง';
  reasons[reason]=(reasons[reason]||0)+1;
  const incident=incidentForVehicle.get(v.id),noRoute=missingRoute(v),stalled=incidentStoppedFor(v);
  const parking=['parking_in','parking_out'].includes(v.phase)||v.phase==='departing'&&!!v.fromId;
  const category=noRoute?'ไม่มีเส้นทาง':incident?.reason==='รถทับซ้อนหรือแย่งช่องทาง'?'รถซ้อนทับ/เปลี่ยนเลนขัดแย้ง':incident&&parking?'รถค้างผิดปกติในลานจอด':incident?'รถหยุดผิดปกติ':reason==='ไฟแดง'?'รอไฟแดงตามปกติ':reason==='คิวแยก'?'รอคิวทางแยก':/เว้นระยะ|คันหน้าขวาง|รอรถข้างหน้า/.test(reason)?'รถติดตามปกติ':parking?'กำลังเข้าออกลานจอด':v.phase==='gate_waiting'?'รอเข้าเมือง':v.phase==='departing'?'รอออกอาคาร':'กำลังเดินทาง';
  const suspicious=!!incident||noRoute;
  categories[category]=(categories[category]||0)+1;
  const pose=vehiclePosition({...v,turnLanes:{...v.turnLanes}});
  const data={id:v.id,phase:v.phase,reason,category,suspicious,stalledMinutes:stalled,incidentId:incident?.id??null,adaptiveLaneUntil:v.adaptiveLaneUntil??null,
   wait:v.wait||0,speed:v.speed||0,node:v.path[v.pos],pos:v.pos,lane:v.lane,pose,nextRouteRetry:v.nextRouteRetry??null,departureNoRoute:!!v.departureNoRoute,junctionPasses:v.junctionPasses||[]};
  vehicles.push(data);
  if(suspicious)suspected.push({id:v.id,category,reason,stalledMinutes:stalled});
  else if((v.wait||0)>=12||stalled>=12)normalQueues.push({id:v.id,category,reason,stalledMinutes:stalled});
  // Preserve manual towing for long queues, but do not call them bugs.
  if(canTowVehicle(v))issues.push({id:v.id,reason,category,suspicious,wait:v.wait||0,node:v.path[v.pos],pose});
 }
 issues.sort((a,b)=>Number(b.suspicious)-Number(a.suspicious)||Number(state.vehicles.get(b.id)?.phase==='stuck')-Number(state.vehicles.get(a.id)?.phase==='stuck')||b.wait-a.wait);
 const orphanReservations=[];for(const [key,r]of state.reservations)if((r.passes||[r]).some(p=>!state.vehicles.has(p.id)))orphanReservations.push(key);
 const brokenLinks=[];for(const [node,r]of state.roads)for(const n of r.links)if(!state.roads.get(n)?.links.has(node))brokenLinks.push([node,n]);
 return{format:'SMGame-city-bug-report',version:2,createdAt:new Date().toISOString(),build:'traffic-rules-v2',city:state.city,time:state.time,paused:state.speed===0,speed:state.speed,
  summary:{roads:state.roads.size,buildings:state.buildings.size,vehicles:state.vehicles.size,reasons,categories,incidents:incidentCases.size,suspectedVehicles:suspected.length,normalQueueVehicles:normalQueues.length},
  issues,suspected,normalQueues,orphanReservations,brokenLinks,vehicles,reservations:[...state.reservations],runtimeErrors:[...runtimeErrors],save:JSON.parse(snapshot())};
}
// Read-only, on-demand snapshot for AI-assisted city bug investigation.
// The save inside cityBugReport contains the full road graph, buildings,
// vehicles with current routes/lanes, signals, residents, events and camera.
function aiMapReport(){
 const data=cityBugReport();
 return {...data,format:'SMCITY-AI-map-diagnostics',version:1,
  sourceFormat:data.format,generatedFor:'วิเคราะห์สาเหตุบัคจากสถานะเมืองปัจจุบัน (ไม่ใช่ข้อมูลการฝึกโมเดล)',
  focus:selected?{kind:selected.kind,id:selected.id,buildingId:selected.buildingId??null}:null,
  camera:{...cam},gameVersion:document.title||null,
  detectedIncidents:[...incidentCases.values()].map(i=>({
   id:i.id??null,reason:i.reason||'',place:i.place||'',vehicles:[...(i.vehicles||[])],
  })),
  analysisInstructions:[
   'วิเคราะห์ไฟล์ JSON นี้เพื่อหาสาเหตุรถค้าง รถซ้อนทับ เปลี่ยนเลนผิด ถนน/แยก/ลานจอดและเส้นทางผิดปกติ',
   'แยกข้อเท็จจริงในไฟล์ออกจากข้อสันนิษฐาน และระบุ ID รถ/อาคาร/ช่องถนนที่เป็นหลักฐาน',
   'ตรวจปัญหา reservations, lane changes, queue, parking และสัญญาณไฟจาก snapshot ปัจจุบัน',
   'ถ้าระบุสาเหตุแน่ชัดไม่ได้ ให้บอกข้อมูลหรือ log เพิ่มเติมที่ต้องใช้ ห้ามเดาว่าเป็นบัคอะไร',
   'ข้อมูลนี้เป็นภาพขณะกดส่ง ไม่ใช่การบันทึกย้อนหลังทั้งช่วงเวลา'
  ]};
}
function aiMapFilename(report){
 return 'SMCITY-send-AI-'+String(report.city).replace(/[^a-zA-Z0-9_-]/g,'_')+'-day-'+(Math.floor(report.time/1440)+1)+'-'+new Date(report.createdAt).toISOString().replace(/[:.]/g,'-')+'.json';
}
function downloadAiMapFile(file,blob){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=file;document.body.appendChild(link);link.click();
 link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function showAiMapSendGuide(file,blob,downloaded=false){
 modal('<span class="eyebrow">CITY DIAGNOSTICS</span><h2>ส่ง AI</h2>'+
  '<p>'+ (downloaded?'บันทึกไฟล์รายงานเมืองลงเครื่องแล้วค่ะ':'เตรียมไฟล์รายงานเมืองเรียบร้อยแล้วค่ะ')+
  ' นำไฟล์ JSON นี้แนบในแชต ChatGPT เพื่อให้ช่วยวิเคราะห์บัคได้</p>'+
  '<p><b>ไฟล์:</b> '+escapeSaveText(file)+'</p>'+
  '<p>ไฟล์มีสถานะถนน อาคาร รถ เส้นทาง เลน จุดจอด ไฟจราจร และรายการปัญหาที่ตรวจพบ ณ เวลาที่กดปุ่ม ไม่ได้ส่งข้อมูลขึ้นเซิร์ฟเวอร์โดยอัตโนมัติ</p>'+
  '<div class="actions"><button class="primary" id="sendAiDownload">'+(downloaded?'ดาวน์โหลดอีกครั้ง':'ดาวน์โหลด JSON')+
  '</button><button id="sendAiChat">เปิด ChatGPT</button><button id="sendAiClose">กลับไปเล่น</button></div>');
 $('sendAiDownload').onclick=()=>{try{downloadAiMapFile(file,blob);toast('ดาวน์โหลดรายงานแมปแล้วค่ะ');}catch(e){toast('ดาวน์โหลดไม่ได้: '+(e?.message||'เบราว์เซอร์ไม่รองรับ'));}};
 $('sendAiChat').onclick=()=>{const tab=window.open?.('https://chatgpt.com/','_blank','noopener,noreferrer');if(!tab)toast('เปิด ChatGPT ไม่ได้ กรุณาเปิดแชตแล้วแนบไฟล์เองค่ะ');};
 $('sendAiClose').onclick=closeModal;
}
async function sendCurrentMapToAi(){
 // Capture synchronously on the user click; do not change gameplay or saves.
 let report,json,filename,blob;
 try{
  report=aiMapReport();
  json=JSON.stringify(report,null,2);
  filename=aiMapFilename(report);
  blob=new Blob([json],{type:'application/json'});
 }catch(e){console.error('SMCITY AI map:',e);toast('จัดเตรียมข้อมูลแมปไม่สำเร็จ: '+(e?.message||'ไม่ทราบสาเหตุ'));return;}
 // Web Share is explicitly user-mediated; select an app (e.g. ChatGPT)
 // if the operating system offers it. This cannot silently attach a file.
 try{
  if(typeof File==='function'&&typeof navigator!=='undefined'&&typeof navigator.share==='function'){
   const file=new File([blob],filename,{type:'application/json'});
   if(typeof navigator.canShare!=='function'||navigator.canShare({files:[file]})){
    await navigator.share({files:[file],title:'SMCITY ส่ง AI วิเคราะห์แมป',text:'ช่วยวิเคราะห์สาเหตุบัค SMCITY จากไฟล์แมปที่แนบ โดยระบุหลักฐานจริงและไม่เดา'});
    return;
   }
  }
 }catch(e){
  // Cancelling the share sheet is not an error and must not download.
  if(e?.name==='AbortError')return;
  console.warn('SMCITY share unavailable:',e);
 }
 try{downloadAiMapFile(filename,blob);showAiMapSendGuide(filename,blob,true);}
 catch(e){console.error('SMCITY download failed:',e);showAiMapSendGuide(filename,blob,false);}
}
function bugReportDeveloperId(){
 return window.SMGameCreatorCanOpen===true?window.SMGameAccount?.user?.id:null;
}
function openCityReport(){
 const developerId=bugReportDeveloperId();
 if(!developerId)return;
 modal('<div class="menu-heading"><span class="menu-logo">⚠</span><div><span class="eyebrow">SMCITY · BUG REPORTS</span><h2>รายงานรถบัค</h2></div></div>'+
 '<div class="smcity-menu-list" role="group" aria-label="ตั้งค่าบันทึกหลักฐานบัค"><button type="button" id="bugCaptureToggle" role="switch" aria-checked="'+String(bugCaptureEnabled)+'"><span class="menu-symbol">'+(bugCaptureEnabled?'●':'○')+'</span><span><b>บันทึกหลักฐานบัค · '+(bugCaptureEnabled?'เปิด':'ปิด')+'</b><small>'+(bugCaptureEnabled?'เก็บเหตุผลจากถนนและลานจอด · กดเอารถออกเพื่อส่งรายงาน':'ไม่บันทึกหลักฐานและไม่ส่งรายงาน · เกมทำงานปกติ')+'</small></span><span class="menu-chevron">'+(bugCaptureEnabled?'✓':'›')+'</span></button></div>'+
 '<p>เปิดแล้วจะบันทึกช่วงออกจากอาคาร คิวทางออก ลานจอด และเงื่อนไขถนนปฏิเสธรถ พร้อมตัวอย่างรถค้างทุก 5 นาทีเกม · ส่งรายงานเฉพาะเมื่อกด <b>เอารถออก · ส่งรายงานบัค</b></p>'+
 '<p>Dev เท่านั้น · ข้อมูลจาก Supabase</p><div id="vehicleBugReportItems">กำลังโหลดรายงาน…</div><div class="actions"><button id="vehicleBugRefresh" class="primary">รีเฟรช</button><button id="vehicleBugClose">กลับไปเล่น</button></div>');
 $('vehicleBugReportItems').dataset.developerId=developerId;
 $('vehicleBugClose').onclick=closeModal;
 $('bugCaptureToggle').onclick=()=>{if(bugReportDeveloperId()!==developerId)return;setBugCaptureEnabled(!bugCaptureEnabled);openCityReport();};
 let generation=0;
 const refresh=async()=>{
  const token=++generation,el=$('vehicleBugReportItems');
  if(!el||bugReportDeveloperId()!==developerId)return;
  el.textContent='กำลังโหลดรายงานจาก Supabase…';
  try{
   const rows=await window.SMGameAccount?.listVehicleBugReports?.();
   if(token!==generation||$('vehicleBugReportItems')!==el||bugReportDeveloperId()!==developerId)return;
   if(!rows){el.textContent='ยังเชื่อมต่อ Supabase ไม่ได้';return;}
   el.innerHTML=rows.length?rows.map(r=>{
    const d=r.details||{},diagnosis=d.diagnosis||{};
    const note=diagnosis.certainty==='observed_rejection'?'พบเงื่อนไขที่ปฏิเสธจริง':diagnosis.certainty==='observed_signal'?'ยืนยันไฟแดงเฉพาะขณะรายงาน':'ต้องตรวจหลักฐานรถที่เกี่ยวข้อง';
    return '<details class="panel-help"><summary>รถ #'+Number(r.vehicle_id)+' · '+escapeSaveText(r.city)+' · '+escapeSaveText(new Date(r.created_at).toLocaleString('th-TH'))+'</summary>'+
      '<p><b>เหตุผล:</b> '+escapeSaveText(r.stop_reason||'ไม่มี')+' · '+escapeSaveText(note)+' · '+escapeSaveText(r.trace_code||'—')+'</p>'+
      '<pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;font-size:11px">'+escapeSaveText(JSON.stringify(d,null,2))+'</pre></details>';
   }).join(''):'ยังไม่มีรายงานรถบัคที่ผู้เล่นส่ง';
  }catch(err){if(token===generation&&$('vehicleBugReportItems')===el&&bugReportDeveloperId()===developerId)el.textContent='อ่านรายงานไม่ได้: '+(err?.message||'เกิดข้อผิดพลาด');}
 };
 $('vehicleBugRefresh').onclick=()=>void refresh();
 void refresh();
}

$('advisorNext').onclick=e=>{const button=e.target.closest('button');if(!button)return;if(button.hasAttribute('data-advice-report'))openCityReport();else if(button.dataset.adviceCategory){category=button.dataset.adviceCategory;renderTools();}};
if($('accountQuick'))$('accountQuick').onclick=openAccountDialog;
if($('saveGameQuick'))$('saveGameQuick').onclick=openCloudSaveDialog;

window.SMGameOnAuthChanged=loggedIn=>{
 const report=$('vehicleBugReportItems')||$('reportMenu');
 if(report&&(!loggedIn||report.dataset.developerId!==bugReportDeveloperId()))closeModal();
 if(!travelLogAdmin()){travelRecording=false;travelLog=null;if($('travelLogBody'))closeModal();}
 syncAvailableSpeeds();
 renderTools();
 if(loggedIn)void syncManualIncidentLogs();
 const account=$('accountQuick');
 if(account){
  account.classList.toggle('is-signed-in',!!loggedIn);
  account.title=loggedIn?'บัญชีผู้ใช้':'เข้าสู่ระบบ / สมัครสมาชิก';
  account.setAttribute('aria-label',account.title);
 }
};
function openReportMenu(){openCityReport();}

function openGraphicsMenu(){
 const levels=[
  {value:'veryHigh',label:'สูงมาก',desc:'รถและบ้านรายละเอียดเต็มทุกระยะ เปิดต้นไม้'},
  {value:'medium',label:'กลาง',desc:'ลดรายละเอียดรถเร็วขึ้น บ้านลดรายละเอียดเล็กน้อยเมื่อซูมออก'},
  {value:'low',label:'ต่ำ',desc:'ภาพนุ่มลง รถโมเดลเบาทุกระยะ ลดรายละเอียดบ้านและไม่แสดงต้นไม้'}
 ];
 modal('<div class="menu-heading"><span class="menu-logo">◈</span><div><span class="eyebrow">SMCITY</span><h2>ตั้งค่ากราฟิก</h2></div></div>'+
 '<div class="smcity-menu-list" role="group" aria-label="เลือกระดับกราฟิก">'+
 levels.map(p=>'<button type="button" data-graphics-quality="'+p.value+'" aria-pressed="'+String(graphicQuality===p.value)+'"><span class="menu-symbol">'+(graphicQuality===p.value?'●':'○')+'</span><span><b>'+p.label+'</b><small>'+p.desc+'</small></span><span class="menu-chevron">'+(graphicQuality===p.value?'✓':'›')+'</span></button>').join('')+
 '</div><button type="button" class="primary menu-resume" id="graphicsBack">กลับเมนูหลัก</button>');
 $('graphicsBack').onclick=openMainMenu;
 for(const button of document.querySelectorAll('[data-graphics-quality]')){
  button.onclick=()=>{
   if(applyGraphicQuality(button.dataset.graphicsQuality))openGraphicsMenu();
  };
 }
}
function openMainMenu(){
 if(STUDIO_SANDBOX){modal('<h2>Traffic Sandbox</h2><p>เมืองทดสอบชั่วคราว ไม่บันทึกเซฟ</p><button id="sandboxMenuResume">เล่นต่อ</button><button id="sandboxMenuReset">เริ่มสนามใหม่</button>');$('sandboxMenuResume').onclick=closeModal;$('sandboxMenuReset').onclick=()=>{closeModal();setupStudioSandbox()};return;}
 const developerId=bugReportDeveloperId();
 modal('<div class="menu-heading"><span class="menu-logo">S</span><div><span class="eyebrow">SMCITY</span><h2>เมนูหลัก</h2></div></div><div class="smcity-menu-list" role="group" aria-label="เมนูหลัก"><button type="button" id="lessonMenu"><span class="menu-symbol">▷</span><b>สอนเล่น</b></button><button type="button" id="newCityMenu"><span class="menu-symbol">＋</span><span><b>เริ่มเมืองใหม่</b></span><span class="menu-chevron">›</span></button><button type="button" id="saveMenu"><span class="menu-symbol">▣</span><span><b>เซป/โหลด</b></span><span class="menu-chevron">›</span></button><button type="button" id="accountMenu"><span class="menu-symbol">♙</span><span><b>บัญชีผู้ใช้</b></span><span class="menu-chevron">›</span></button>'+(developerId?'<button type="button" id="reportMenu"><span class="menu-symbol">▤</span><span><b>รายงานรถบัค</b><small>บันทึกหลักฐาน: '+(bugCaptureEnabled?'เปิด':'ปิด')+'</small></span><span class="menu-chevron">›</span></button>':'')+'<button type="button" id="languageMenu"><span class="menu-symbol">🌐</span><span><b>ภาษา / Language</b><small>เปลี่ยนภาษาโดยไม่โหลดเซฟใหม่</small></span><span class="menu-chevron">›</span></button><button type="button" id="graphicsMenu"><span class="menu-symbol">◈</span><span><b>ตั้งค่ากราฟิก</b></span><span class="menu-chevron">›</span></button></div><button type="button" class="primary menu-resume" id="menuClose">กลับไปเล่น</button>');
 const creatorAnchor=$('reportMenu');
 if(creatorAnchor){
  creatorAnchor.dataset.developerId=developerId;
  const button=document.createElement('button');
  button.id='creatorMenu';button.type='button';
  button.innerHTML='<span class="menu-symbol">✦</span><span><b>Studio</b><small>ออกแบบกราฟิกและอาคาร</small></span><span class="menu-chevron">›</span>';
  creatorAnchor.before(button);
  button.onclick=async()=>{
   if(!creatorCanUseFastForward()||button.disabled)return;
   if(!confirm('บันทึกเมืองและออกไปยัง Studio หรือไม่?'))return;
   button.disabled=true;const oldSpeed=state.speed;state.speed=0;
   try{
    // Use the very same live credential as the creator dashboard, including memory-only sessions.
    const token=window.SMGameSimpleSessionToken?.()||await window.SMGameLegacyAccessToken?.();
    if(!token)throw Error('เซสชันผู้สร้างหมดอายุ กรุณาเปิดบัญชีในเกมอีกครั้ง');
    const access=await window.SMGameCreatorRequest?.('access');
    if(access?.developer!==true)throw Error('บัญชีนี้ไม่มีสิทธิ์ผู้สร้าง');
    const id='studio-resume-'+crypto.randomUUID();
    await saveDurableGame('ก่อนเข้า Studio',id);
    sessionStorage.setItem('smcity-studio-resume',id);
    // Same-origin, tab-scoped bridge only; never pass credentials in the URL.
    sessionStorage.setItem('smcity-studio-auth-bridge-v1',JSON.stringify({token,expiresAt:Date.now()+3600000}));
    location.assign(new URL('studio/index.html',location.href).href);
   }catch(e){try{sessionStorage.removeItem('smcity-studio-auth-bridge-v1');}catch{}state.speed=oldSpeed;button.disabled=false;toast(e.message||'เปิด Studio ไม่สำเร็จ');}
  };
  const creatorInfo=document.createElement('button');creatorInfo.type='button';
  creatorInfo.innerHTML='<span class="menu-symbol">▤</span><span><b>ข้อมูลผู้สร้าง</b><small>สถิติและเซฟผู้เล่นเดิม</small></span><span class="menu-chevron">›</span>';
  creatorAnchor.before(creatorInfo);creatorInfo.onclick=()=>window.SMGameCreatorOpen?.();
 }
 $('menuClose').onclick=closeModal;
 $('accountMenu').onclick=openAccountDialog;
 $('saveMenu').onclick=openCloudSaveDialog;
 if(creatorAnchor)creatorAnchor.onclick=openReportMenu;
 $('newCityMenu').onclick=openNewCityDialog;
 $('lessonMenu').onclick=()=>confirmAction('เริ่มบทสอนในเมืองใหม่?','เมืองที่ยังไม่ได้บันทึกจะถูกแทนที่ กรุณาบันทึกก่อนหากต้องการเก็บเมืองนี้',()=>{startNewCity();$('lessonStart').click();});
 $('graphicsMenu').onclick=openGraphicsMenu;
 $('languageMenu').onclick=()=>window.SMCityLanguage?.choose();
}
$('menu').onclick=openMainMenu;
$('cityLevelButton').onclick=openCityCrateModal;
$('cityAiQuotaButton').onclick=openAICreditInfo;
function creatorMetrics(){
 return{city:state.city,metrics:{level:state.cityLevel?.level??null,gameDay:Math.floor(state.time/1440)+1}};
}
window.SMGameCreatorMetrics=creatorMetrics;
$('skip').onclick=()=>confirmAction(
 'ข้ามวัน',
 '⚠️ การข้ามวันไม่มีค่าธรรมเนียม แต่คุณจะสละรายได้ภาษีและธุรกิจทั้งหมดที่ควรได้รับจากวันที่ข้าม (รายได้ปิดรอบ 0 บาท) และยังมีค่าบำรุงรักษาตามปกติ ยืนยันข้ามไปเช้า 06:00 ของวันถัดไปหรือไม่?',
 ()=>{
  // Day-skipping is a recovery option, not a paid feature.
  // Keep the regular 06:00 day close, score reports and next-day schedules.
  missionDay().skippedDay=1;
  for(const c of state.citizens.values())finishResidentService(c,'ข้ามวันก่อนใช้บริการครบ');
  const target=(performanceDay(state.time)+1)*1440+360;
  for(const v of [...state.vehicles.values()]){
   if(v.citizenId&&['work','leisure','home'].includes(v.kind)){
    const c=state.citizens.get(v.citizenId);
    if(!c?.tourist)journeyResult(c,v,'cancelled','ข้ามวันระหว่างเดินทาง');
   }
   arrive(v,true);
  }
  state.events=state.events.filter(e=>e.at>=target);eventHeapify();
  state.time=target;
  daily({forfeitIncome:true});
  if(mayorEngine)mayorAdvance();
  missionAutoPulse();
  for(const c of [...state.citizens.values()]){
   if(c.removed)continue;
   if(c.tourist){removeCitizen(c);continue;}
   for(const b of state.buildings.values()){b.visitors.delete(c.id);b.parked.delete(c.id);}
   state.buildings.get(c.homeId)?.parked.add(c.id);
   c.locationId=c.homeId;c.location='home';c.state='อยู่บ้าน';
   c.queued=null;c.pending=null;c.lifeRun=null;c.activityUntil=null;
   c.scheduled.delete(Math.floor(target/1440));scheduleDay(c,Math.floor(target/1440));
  }
  syncParkingSlots();state.lastImmigration=target;state.lastPass=target;state.speed=1;
  renderTools();addNews('ข้ามวัน · สละรายได้ภาษีและธุรกิจของวันที่ข้าม · เริ่มวันใหม่ 06:00');
  updateUI();toast('ข้ามวันสำเร็จ · ไม่หักค่าข้ามวัน แต่สละรายได้ของวันที่ข้ามค่ะ');
 }
);
if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'read_city_status',title:'อ่านสถานะเมือง',description:'อ่านงบประมาณ ประชากร Performance จราจร และความต้องการของเมืองที่กำลังเล่น',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute(input){if(!input||Object.keys(input).length)throw Error('Expected empty object');return{city:CITIES[state.city].name,time:timeText(state.time),money:state.money,...computeStats()};}})).catch(()=>{});}catch{}}
// Read-only diagnostics and exact game actions are exposed only in the local test harness.
if(typeof window.__TRAFFIC_TEST_HARNESS__==='function')window.__TRAFFIC_TEST_HARNESS__({creatorMetrics,roadEraseNodesAt,removeRoadNodes,rotateLandscape,updateLandscapeQuickActions,get landscapeRotation(){return landscapeRotation;},cityLifeForecast,lifePlannerMarkup,showCityLevelCelebration,dismissCityLevelCelebration,cityLevelForPeak,cityNextLevelTarget,ensureCityLevel,updateCityLevel,updateCityLevelHud,cityLevelStatus,updateMissionMoodHud,journeyResult,claimCityCrate,openCityCrateModal,openCityCrateResult,openAICreditInfo,performanceDay,ensurePerformance,personalPerformance,recordPerformance,closePerformanceDay,serviceAvailability,startComplaintTrip,refreshComplaints,incomeFactor,DECOR_KINDS,LANDSCAPE_KINDS,moveLandscape,deleteLandscape,beginMoveLandscape,pickLandscapeAt,landscapeChoicesAt,selectLandscapeAt,selectNextLandscape,landscapePlacement,get landscapeSnap(){return landscapeSnap;},BUILDING_CHAINS,buildingQuotaStatus,beginMoveBuilding,moveBuilding,straightIntercityPath,updateIntercityFreight,deliveryNightAt,buildDeliveryRun,updateNightDeliveries,startDeliveryReturn,assistedBuildingPlacement,getDemolitionPreview,finishCanvasInteraction,get state(){return state;},mapSheetNextPrice,sheetAt,sheetUnlocked,buyMapSheet,openMapSheetPurchase,mapCanBuildRect,get cam(){return cam;},get selected(){return selected;},get carStatusDiamondsVisible(){return carStatusDiamondsVisible;},get aiPinsVisible(){return aiPinsVisible;},toggleAIPinLabels,activateAISignalPin,updateAISignalPins,buyAISignal,openAISignalUpgrade,smartSignalStep,aiSignalQueuePressure,get graphicQuality(){return graphicQuality;},applyGraphicQuality,openGraphicsMenu,get canvasCarMarkerHits(){return canvasCarMarkerHits;},screen,get incidentCases(){return incidentCases;},scanIncidents,resolveIncident,openTrafficIncident,incidentEventType,incidentRewardStatus,openManualIncidentLog,manualIncidentLogs,syncManualIncidentLogs,incidentSummaryVehicle,updateIncidentMarkers,nudgeCamera,resetCameraAngle,TOURISM,tourismCapacity,admitTourist,touristStep,touristEnter,touristCharge,touristTrafficFailure,touristLeave,touristHotel,arriveTourist,updateTourism,tourismLedger,touristPeople,touristDashboardData,touristCurrentActivity,touristInspector,renderTouristDashboard,showTouristDashboard,releaseHotel,prepareTouristDemolition,daily,LIFESTYLES,CITIZEN_TRAITS,VEHICLE_TECHS,openVehicleUpgrade,syncCitizenVehicleTech,vehicleTechCounts,vehiclePosition,advanceSkyVehicle,citizenServicePreference,SERVICE_STAY,serviceWindow,workRoutine,runLifestyle,lifeAdvance,newCitizen,scheduleDay,planForDay,ensureRoutine,habitRandom,eventPush,eventPop,eventHeapify,citizenDashboardData,filteredCitizenRecords,renderCitizenDashboard,showCitizenDashboard,hideCitizenDashboard,TREE_KINDS,landscapeClear,plantLandscape,eraseLandscape,plantLandscapeStroke,lotCarsOverlap,advanceLot,parkingFree,parkingSpace,lotSlots,lotPoint,lotModel,buildingBounds,parkingSlotPose,parkingPose,parkingVisuals,syncParkingSlots,beginParkingArrival,prepareLotDeparture,arrive,trackingRoute,trackingDestination,trackingOrigin,trackingEndpoint,vehicleTimeliness,selectedCarVehicle,normalizeSelectedCar,updateTrackingOverlay,drawCarIndicators2D,reset,startNewCity,id,xy,route,tripRoute,buildRoad,buildBuilding,checkBuilding,checkRoad,demolishRoad,demolishBuilding,createTrip,missingRoute,routeWarningPosition,updatePlaceLabels,updateRouteWarnings,recoverVehicle,checkDepartureRoute,canTowVehicle,towVehicle,strandVehicle,cancelVehicle,immigration,tick,computeStats,cityDemand,cityAdvice,updateCityAdvisor,observeDemandNotices,demandNoticeList,clearDemandNoticeForBuild,runAction,drawRoads,advanceVehicles,junctionDetails,cityBugReport,openCityReport,captureTowedVehicleEvidence,explainRoadTraversal,rememberVehicleStop,setBugCaptureEnabled,get bugCaptureEnabled(){return bugCaptureEnabled;},updateCityQuickModes,aiMapReport,sendCurrentMapToAi,aiMapFilename,recordMissionResult,missionStatsSummary,openMissionDashboard,missionFinishDay,missionAutoPulse,missionAutoClose,missionReportMarkup,renderInspector,renderTools,dockItems,openMainMenu,openReportMenu,inspectAt,updateBuildingQuickActions,signalHitAt,signalSettings,signalSlots,signalCycle,signalProgress,signalStatus,signalPhase,signalColor,signalAllows,editSignal,controlSignal,setSignalDefaults,restoreRecommendedSignals,selectTool,snapshot,loadGame,saveGame,buildingTraffic,buildingGaugeMetrics,readSaveSlots,readDurableSaveSlots,saveDurableGame,validateSave,prepareJunctionQueues,junctionConnector,connectorsConflict,enforceNoUTurn,capsulesOverlap,mergeRoadKeys,parkingClaimed,prepareParkingMerges,oppositeSmallRoadExit,oppositeExitAdmissionBlocker,rescueOppositeExitPairs,returnOppositeExitCarToLot,get oppositeExitPairSince(){return oppositeExitPairSince;},laneSwapClearance,laneChangeCorridorClear,commitSafeLaneChange,attemptAdaptiveLaneChange,queueAllows,reserveIntersection,release,accessFor,dir,junction,plannedLane,intersectionAllowed,stopProgress,roadChanged,occupancy,vehiclePosition,motionPlan,motionDistance,positionOnMotion,laneOffset,lineCells,roadEraseSegmentCells,appendRoadEraseStroke,roadErasePlan,demolishRoadStroke,demolitionBuildingAt,setDockCollapsed,getRoadPreview,closeModal,get pendingRoadPreview(){return pendingRoadPreview;},beginParkingArrival,recordEntranceArrival,constructionDialogPlacement,positionConstructionDialog,cancelBuildingMove,touristActivityResult,worksOnDay,updateCityActivity,startCityOuting,chooseCityOuting,migrateActivity251,homeActivityLimit,activitySnapshot,HOME_ACTIVITY_TARGETS,SERVICE_HOURS,SERVICE_STAY,scheduleDay,lifePlan,migrateJourneyRules,lifeRetry,arriveLifestyle,respawnVehicle,NO_ROUTE_TIMEOUT,IMMOBILE_RESPAWN_TIMEOUT,journeyResult,arrivalOutcome,trackJourney,travelEstimate,buildingTravelEstimate,TRAVEL_PLANNING,optionalActivityFits,estimatePlanTravel,migrateTravelPlanning,resumeCancelledLife,workTax,JOURNEY_RULES,beginMoveBuilding,moveBuilding,get movingBuildingId(){return movingBuildingId;},roadsideVisuals,roadVisualWidth,bezierPoint,bezierTangent,TRIPS,ROADS,CATALOG});
const missionSuccessDetails=$('missionSuccessDetails'),missionFailedDetails=$('missionFailedDetails');
if(missionSuccessDetails)missionSuccessDetails.onclick=()=>openMissionOutcomeDetails('success');
if(missionFailedDetails)missionFailedDetails.onclick=()=>openMissionOutcomeDetails('failed');
const missionFailureToggle=$('missionFailureToggle');
if(missionFailureToggle)missionFailureToggle.onclick=()=>{
 missionFailureSummaryCollapsed=!missionFailureSummaryCollapsed;
 updateMissionMoodHud();
};
// Profile the actual call sites, without touching game state or save formats.
const perfJunctionQueues=prepareJunctionQueues,perfTick=tick,perfVehicles=advanceVehicles,perfRoute=route,perfDraw=draw,perfUI=updateUI,perfParking=prepareParkingMerges,perfOrder=roadMovementOrder,perfIncidents=scanIncidents,perfSignals=smartSignalStep;
prepareJunctionQueues=function(){return enginePerf.enabled?enginePerfTime('junctionQueues',perfJunctionQueues,[]):perfJunctionQueues();};
tick=function(dt){return enginePerf.enabled?enginePerfTime('tick',perfTick,[dt]):perfTick(dt);};
advanceVehicles=function(a,b){return enginePerf.enabled?enginePerfTime('traffic',perfVehicles,[a,b]):perfVehicles(a,b);};
route=function(a,b,c,d,e){return enginePerf.enabled?enginePerfTime('pathfinding',perfRoute,[a,b,c,d,e]):perfRoute(a,b,c,d,e);};
draw=function(){return enginePerf.enabled?enginePerfTime('draw+overlays',perfDraw,[]):perfDraw();};
updateUI=function(){return enginePerf.enabled?enginePerfTime('ui',perfUI,[]):perfUI();};
prepareParkingMerges=function(dt){return enginePerf.enabled?enginePerfTime('parkingMerges',perfParking,[dt]):perfParking(dt);};
roadMovementOrder=function(cars){return enginePerf.enabled?enginePerfTime('movementOrder',perfOrder,[cars]):perfOrder(cars);};
scanIncidents=function(force){return enginePerf.enabled?enginePerfTime('incidents',perfIncidents,[force]):perfIncidents(force);};
smartSignalStep=function(){return enginePerf.enabled?enginePerfTime('signals',perfSignals,[]):perfSignals();};

 // Studio scenario controls only. All movement, pathfinding, queues, parking,
 // collisions, merging, signals and recovery use the ordinary city functions.
 let sandboxNextDispatch=0,sandboxRound=0,sandboxSpawning=true,sandboxRate=60,sandboxFailed=0,sandboxStarted=0;
 function setupStudioSandbox(){
  stopGuide();reset('phuket',true);state.speed=1;state.money=1e9;for(let ty=0;ty<MAP_SHEET_COLUMNS;ty++)for(let tx=0;tx<MAP_SHEET_COLUMNS;tx++)state.mapExpansion.opened.add(mapSheetId(tx,ty));
  state.buildingQuota=Object.fromEntries(Object.keys(CATALOG).map(k=>[k,10000]));
  bugCaptureEnabled=false;mayorEntryPending=false;window.SMGameAuthLocked=false;
  $('smcityWelcome').hidden=true;if($('lessonChoice').open)$('lessonChoice').close();
  state.roads.clear();state.gates=[id(153,148),id(207,148)];
  for(let x=153;x<=207;x++){const node=id(x,148);state.roads.set(node,{type:'small',main:false,links:new Set(),load:0,wait:0});if(x>153)link(id(x-1,148),node)}
  roadChanged([]);cam.x=179;cam.y=143;cam.z=innerWidth<700?1.6:2.6;
  sandboxNextDispatch=state.time;sandboxRound=0;sandboxFailed=0;sandboxStarted=0;sandboxSpawning=true;
  if($('studioSandboxToggle'))$('studioSandboxToggle').textContent='หยุดสร้างรถ';
  $('cityName').textContent='Traffic Sandbox';$('citySub').textContent='เมืองทดสอบ · ไม่บันทึกเซฟ';
  selectTool('hand');updateUI();sandboxStatus();
  return state;
 }
 function sandboxSeed(b){
  if(parkingFree(b)<=0)return null;
  const c=newCitizen(b);c.resident=false;c.vehicleTech='normal';c.locationId=b.id;c.location=CATALOG[b.key].kind;c.state='จอดรถในสนามทดสอบ';
  if(parkingSpace(b,c.id,true)<0){removeCitizen(c);return null;}
  b.parked.add(c.id);return c;
 }
 function sandboxGates(b){
  // Only actual road endpoints, reachable through the city's normal route solver.
  const entries=new Set(b.access.map(a=>a.node)),list=[];
  for(const [node,r] of state.roads)if(r.links.size===1&&!entries.has(node))list.push(node);
  list.sort((a,c)=>distance(a,b.access[0]?.node??a)-distance(c,b.access[0]?.node??c));
  return list.slice(0,12);
 }
 function sandboxDepart(b,c){
  if(!c||c.vehicleId||!b.parked.has(c.id))return false;
  for(const gate of sandboxGates(b))if(createTrip(c,'moveOut',b.id,null,null,gate,state.time+100000)){sandboxStarted++;return true;}
  sandboxFailed++;return false;
 }
 function sandboxArrival(b){
  if(parkingFree(b)<=0)return false;
  const c=newCitizen(b);c.vehicleTech='normal';
  for(const gate of sandboxGates(b))if(createTrip(c,'home',null,b.id,gate,null,state.time+100000)){sandboxStarted++;return true;}
  removeCitizen(c);sandboxFailed++;return false;
 }
 function sandboxDispatch(){
  const buildings=[...state.buildings.values()].filter(b=>CATALOG[b.key].parkingCapacity>0&&b.access.some(a=>a.entry)&&b.access.some(a=>a.exit));
  if(!buildings.length||state.vehicles.size>=400)return;
  const b=buildings[Math.floor(sandboxRound/2)%buildings.length],arrival=(sandboxRound++%2===1);
  if(arrival&&sandboxArrival(b))return;
  const parked=[...b.parked].map(cid=>state.citizens.get(cid)).find(c=>c&&!c.vehicleId);
  sandboxDepart(b,parked||sandboxSeed(b));
 }
 function sandboxBurst(){
  if(!STUDIO_SANDBOX)return;
  const b=selected?.kind==='building'?state.buildings.get(selected.id):null;
  const targets=b?[b]:[...state.buildings.values()];
  for(const building of targets){if(!building.access.some(a=>a.exit))continue;
   while(parkingFree(building)>0&&sandboxSeed(building)){}
   for(const cid of [...building.parked])sandboxDepart(building,state.citizens.get(cid));
  }sandboxStatus();
 }
 function sandboxStatus(){
  if(!STUDIO_SANDBOX||!$('studioSandboxStats'))return;
  const d=missionDay(),arrived=d?.arrivalsByKind?.home||0,exited=d?.arrivalsByKind?.moveOut||0;
  const parked=[...state.buildings.values()].reduce((n,b)=>n+b.parked.size,0);
  const waiting=[...state.vehicles.values()].filter(v=>v.wait>=20||v.phase==='stuck'||v.departureNoRoute).length;
  $('studioSandboxStats').textContent='เริ่ม '+sandboxStarted+' · เข้าจอด '+arrived+' · ออกสำเร็จ '+exited+' · รถบนทาง '+state.vehicles.size+' · จอด '+parked+' · รอ ≥20 นาทีเกม/ขาดเส้นทาง '+waiting+' · สร้างทริปไม่สำเร็จ '+sandboxFailed;
 }
 function studioSandboxTick(dt){
  if(!state.speed)return;
  const gameDt=dt*GAME_MINUTES_PER_SECOND*state.speed*NORMAL_SPEED_SCALE;state.time+=gameDt;
  smartSignalStep();
  if(sandboxSpawning&&state.time>=sandboxNextDispatch){sandboxNextDispatch=state.time+60/sandboxRate;sandboxDispatch();}
  advanceVehicles(dt*NORMAL_SPEED_SCALE,gameDt);
  scanIncidents();autoRescueIncidents();trafficPairCollect();
  const decayDt=gameDt/(GAME_MINUTES_PER_SECOND*NORMAL_SPEED_SCALE);decayActiveRoads(Math.pow(.90,decayDt*4),Math.pow(.72,decayDt*4));
 }
 function setupSandboxControls(){
  const cfg=window.SMGameStudioSandboxConfig||{};
  if(cfg.model&&renderer3d&&typeof window.SMGameStudioPrepareModel==='function'){
   const release=window.SMGameStudioPrepareModel(cfg.model,CATALOG,KINDS,{lotPoint,lotSlots,parkingVisuals});
   renderer3d.studioSandboxAsset=release;
  }
  $('studioSandboxBar').hidden=false;
  $('studioSandboxBuild').textContent='วาง '+(CATALOG[cfg.assetKey]?.name||'โมเดลทดสอบ');
  $('studioSandboxBuild').onclick=()=>{if(CATALOG[cfg.assetKey])selectTool(cfg.assetKey)};
  $('studioSandboxRoad').onclick=()=>selectTool('small');
  $('studioSandboxToggle').onclick=()=>{sandboxSpawning=!sandboxSpawning;$('studioSandboxToggle').textContent=sandboxSpawning?'หยุดสร้างรถ':'เริ่มสร้างรถ';};
  $('studioSandboxBurst').onclick=sandboxBurst;
  $('studioSandboxReset').onclick=()=>{if(confirm('ล้างสนามทดสอบทั้งหมด?'))setupStudioSandbox();};
  $('studioSandboxRate').oninput=()=>{sandboxRate=Number($('studioSandboxRate').value);$('studioSandboxRateLabel').textContent=sandboxRate+' / นาทีเกม';};
  $('studioSandboxBack').onclick=()=>window.parent.postMessage({type:'smcity-sandbox-close'},location.origin);
 }

resize();
if(STUDIO_SANDBOX){try{setupSandboxControls();setupStudioSandbox();requestAnimationFrame(frame);}catch(e){$('studioSandboxBar').hidden=false;$('studioSandboxStats').textContent='เปิดสนามทดสอบไม่ได้: '+e.message;state&&(state.speed=0);}}
else{startNewCity();
(async()=>{
 try{
  const url=new URL(location.href);
  let pendingStudioResume=null;
  try{pendingStudioResume=sessionStorage.getItem('smcity-studio-resume');sessionStorage.removeItem('smcity-studio-auth-bridge-v1');}catch{}
  if(url.searchParams.get('studioReturn')==='1'||pendingStudioResume){
   const id=pendingStudioResume;
   if(!id)throw Error('ไม่พบจุดกู้คืน Studio กรุณาเลือกเซฟก่อนเข้า Studio');
   if(id){await readDurableSaveSlots();if(!loadGame(false,id,null,{studioResume:true}))throw Error('ไม่สามารถโหลดเมืองก่อนเข้า Studio ได้ กรุณาเลือกเซฟ ก่อนเข้า Studio');sessionStorage.removeItem('smcity-studio-resume');}
   url.searchParams.delete('studioReturn');history.replaceState(null,'',url.href);
  }
 }catch(e){state.speed=0;toast(e.message||'ไม่สามารถกู้เมืองก่อนเข้า Studio');}
 requestAnimationFrame(frame);
})();
}

})();



