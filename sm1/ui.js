import {COASTAL} from './coastal-decor.js?v=r44.2';
import {happinessPanel} from './happiness.js?v=r44.12';
import {styles as CITIZEN_TRAITS,habits} from '../play/lifestyle.js?v=r33';
const minutes=n=>Number.isFinite(n)?n.toFixed(1)+' นาที':'N/A';
const rateText=n=>Number.isFinite(n)?Number((100*n).toFixed(1))+'%':'N/A';
const tripTime=c=>(c.partialTrip?'≥ ':'')+minutes(c.tripMinutes??c.lastTripMinutes);
const tripLabel=c=>Number.isFinite(c.tripMinutes)?'เที่ยวนี้':'เที่ยวล่าสุด';
import {demandRows} from './demand-rows.js?v=r16';
import {createMayorUI} from './mayor-ui.js?v=r44.1';
import {startLesson} from './lesson.js?v=r44.14';
import {mountHud} from './hud.js?v=r44.14';
import {CATALOG} from '../core/catalog.js?v=r44.11';
import {retiredKind,quota,clock,landPrice} from '../play/city-rules.js?v=r44.1';
const $=id=>document.getElementById(id),fmt=n=>Math.round(n).toLocaleString('th-TH'),money=n=>Number.isFinite(n)?'฿'+fmt(n):'—',escapeSaveText=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KINDS=Object.fromEntries(Object.entries({power:'โรงไฟฟ้า',water:'ประปา',waste:'ศูนย์ขยะ',home:'บ้าน',hotel:'โรงแรม',office:'สำนักงาน',factory:'โรงงาน',shop:'ร้านค้า',restaurant:'ร้านอาหาร',mall:'ห้าง',park:'สวน',pub:'ผับ',casino:'คาสิโน',civic:'พื้นที่เดิม'}).map(([key,name])=>[key,{name}]));
const ROADS={small:{name:'ถนนเล็ก',lanes:2,cost:50},medium:{name:'ถนนกลาง',lanes:4,cost:150},large:{name:'ถนนใหญ่',lanes:8,cost:600}};
const timeText=t=>clock(t);
export function cityPanel(send,onLand,canOpen=()=>true){
 const lifestyleName=p=>LIFESTYLES.find(l=>l.id===p?.lifestyle)?.name||'กิจวัตรเดิม';
 let data=null,api=null,tool='hand',category='roads',selected=null,heat=false,tab='',focusId=null,activeModal='',cancelModal=null,landscapeSnap=false,currentTreeKind='shade';
 let hud,stopLesson=null,signalPointerUntil=0;
 let reportDay='current',pendingPerson=null;let touristSearch='',touristFilter='all',touristPage=0,touristDashboardAt=0,records={people:null,travel:null},lastRequest=0,lastToolKey='';
 let state={money:500000,time:360,vehicleTechLevels:Array.from({length:4},()=>({speed:0,smart:0,fly:0,warp:0}))};
 const ready=()=>api?.ready&&canOpen();
 const toast=t=>{const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3000);};
 const unsupported=label=>toast(label+' · ยังไม่ได้เชื่อมเครื่องยนต์ SM2');
 const modal=html=>{const d=$('dialog');$('dialogContent').onclick=null;$('dialogContent').innerHTML=html;if(!d.open)d.showModal();};
 const closeModal=()=>{$('dialog').classList.remove('ai-upgrade-center');activeModal='';if(['tasks','level','mayor','vehicles'].includes(tab))tab='';if($('dialog').open)$('dialog').close();};
 function confirmAction(title,body,callback,onCancel){activeModal='confirm';cancelModal=onCancel;modal(`<span class="eyebrow">วางแผนเมือง</span><h2>${escapeSaveText(title)}</h2><p>${escapeSaveText(body)}</p><div class="actions"><button id="cancelDialog">ยกเลิก</button><button id="confirmDialog" class="primary">ยืนยัน</button></div>`);$('cancelDialog').onclick=()=>{cancelModal=null;closeModal();onCancel?.()};$('confirmDialog').onclick=()=>{cancelModal=null;closeModal();callback()};}
 const mayorUI=createMayorUI({send,showLevel:()=>show('level'),ready:()=>ready(),onOpen:()=>{pendingPerson=null;closeModal();hideCitizenDashboard();hideTouristDashboard();$('inspector').classList.add('hidden');tab='';tool='hand';api.select('hand');renderTools();}});
 const freeMahanakhonCount=()=>data?.freeTower||0;
 function buildingQuotaStatus(key){if(!CATALOG[key]||!data)return{locked:false,message:''};const q=quota(key,data);return{locked:!q.remaining,message:!q.remaining?'สร้าง'+q.requires+' ก่อน':''};}
 function buildingQuotaMarkup(key){if(!CATALOG[key]||!data)return '';const q=quota(key,data);return q.requires?'<small class="tool-quota">'+(q.remaining?'สิทธิ์ '+fmt(q.remaining):escapeSaveText(q.requires))+'</small>':'';}
 const landscapeGroupForTool=t=>LANDSCAPE_GROUPS.find(g=>g.keys.includes(t.replace('tree:','')))?.key;
 // Coverage needs the SM2 scene renderer integration. Do not paint a false overlay.
 let planningCoveragePanelKey='';const renderPlanningCoverageControls=()=>{$('planningCoverageControls').hidden=true};
 const bugReportDeveloperId=()=>false;
 const performanceDay=()=>data?.current?.day??0;
 function vehicleTechCounts(trait){return{population:data?.garage?.population?.[trait]??records.people?.traitCounts?.[trait]??0,counts:data?.assigned?.[trait]||{}};}
 function citizenDashboardData(){
  const r=records.people||{records:[],locations:{home:0,work:0,service:0,travel:0,other:0},traitCounts:[0,0,0,0]};
  const habitCounts=[0,0,0],rush=Array(12).fill(0),problems=new Map();
  const people=r.records.map(c=>{
   const plan={style:c.style,lifestyle:LIFESTYLES[c.style]?.id,steps:c.steps};
   if(habits[c.habit])habitCounts[c.habit]++;
   for(const s of c.steps||[])rush[Math.floor((((s.at-360)%1440+1440)%1440)/120)]++;
   if(c.problem)problems.set(c.problem,(problems.get(c.problem)||0)+1);
   const noJob=!c.work&&c.profile?.trait!==3;
   return {c:{...c,late:/ล่าช้า|พลาด|เกินกำหนด/.test(c.problem||''),state:c.problem||({home:'อยู่บ้าน',work:'ทำงาน',service:'ใช้บริการ',travel:'เดินทาง',other:'อื่น ๆ'}[c.location])},plan,noJob,issue:!!c.problem||noJob,vehicle:c.location==='travel'?{}:null};
  });
  return {people,traits:r.traitCounts,habitCounts,rush,problems:[...problems.entries()].sort((a,b)=>b[1]-a[1]),locations:r.locations,
   summary:{population:people.length,travelStats:r.travel||data?.travel,jobless:r.jobless??0,waiting:r.waiting??0,travel:r.locations.travel,
    issues:people.filter(p=>p.issue).length,long:people.filter(p=>p.c.tripMinutes>180).length}};
 }
 function touristDashboardData(){const r=records.travel||{records:[],locations:{home:0,service:0,travel:0,other:0,hotel:0},kinds:{}};const rec=r.records.map(c=>({c,service:c.location==='service',hotel:c.location==='hotel',traveling:c.location==='travel',waiting:c.queued,issue:!!c.problem}));const hotel=rec.filter(p=>p.hotel).length;return {records:rec,stats:{present:rec.length,service:r.locations.service,hotel,travel:r.locations.travel,waiting:r.waiting??0,idle:(r.locations.other||0)+(r.locations.home||0),reservedHotel:Math.max(0,(r.capacity?.booked||0)-hotel),problems:r.problems??0,missed:r.ledger?.missed??0},hotels:r.hotels||[],kinds:Object.entries(r.kinds).map(([k,count])=>({name:KINDS[k]?.name||k,count})),capacity:r.capacity||{beds:data?.beds||0,booked:0,limit:0},ledger:r.ledger||{fees:data?.current?.tourism||0,refunds:0}};}
 const touristCurrentActivity=p=>p.traveling?'กำลังเดินทาง':p.service?'ใช้บริการ':'รอกิจกรรม';
 function cityLifeForecast(tourists=false){const r=records[tourists?'travel':'people']?.records||[],hours=Array(24).fill(0),rows=LIFE_VIEW_KINDS.map(kind=>({kind,name:LIFE_VIEW_NAMES[kind],hours:Array(24).fill(0),total:0,capacity:0,used:0,buildings:0,waiting:0})),by=new Map(rows.map(x=>[x.kind,x]));let covered=0,unassigned=0;const places=new Map();for(const c of r){if(!c.steps?.length)continue;covered++;for(const s of c.steps){const row=by.get(s.kind);if(!row)continue;const h=Math.floor((((s.at-360)%1440+1440)%1440)/60);row.hours[h]++;row.total++;hours[h]++;if(!s.workId&&s.kind!=='home')unassigned++;const id=s.workId||(s.kind==='home'?c.home:null);if(id!=null){const name=buildingName(id);let q=places.get(id);if(!q)places.set(id,q={name,total:0,hours:Array(24).fill(0)});q.total++;q.hours[h]++;}}}for(const lot of api?.map?.lots||[]){const t=CATALOG[lot.key];if(!t||retiredKind(t.kind))continue;for(const [key,cap] of [[t.kind,t.beds||t.residents||t.service],['work',t.jobs]])if(cap&&by.has(key)){const row=by.get(key);row.capacity+=cap;row.buildings++;}}for(const row of rows){const d=data?.demand?.[row.kind];if(d){row.used=d.capacity-d.free;row.waiting=d.waiting;}}return{rows,demand:rows.filter(r=>r.kind!=="home"&&(r.total||r.waiting)).sort((a,b)=>b.waiting-a.waiting||b.total-a.total),hours,peaks:hours.map((count,h)=>({count,h})).filter(x=>x.count).sort((a,b)=>b.count-a.count),covered,people:r.length,unassigned,places:[...places.values()].sort((a,b)=>b.total-a.total).slice(0,8)};}
 function buildingName(id){const b=api?.map?.lots.find(l=>l.id===id);return b?(CATALOG[b.key]?.name||b.key)+' #'+id:'—';}
const categories=[['roads','ถนน'],['buildings','อาคาร'],['utility','สาธารณูปโภค'],['landscape','ตกแต่ง']];
/* Separate WHAT to do (main dock group) from WHICH tool to use.
   category and tool retain their original keys for save/simulation compatibility. */
const dockGroups=[
 {key:'build',icon:'🏗️',name:'สร้างเมือง',categories:categories.map(([key])=>key)}
];
let dockGroup='build';

function dockItems(currentCategory){
 if(currentCategory==='civic')return []; // retired build category; never fall back to homes
 if(currentCategory==='reports')return bugReportDeveloperId()?[{key:'cityReport',name:'รายงานรถบัค',icon:'▤',price:'ดูหลักฐานที่ผู้เล่นส่ง'}]:[];
 let items=[];if(currentCategory==='roads'){items=['small','medium','large'].map(k=>({key:k,name:ROADS[k].name,icon:'═',price:fmt(ROADS[k].cost)}));}else if(currentCategory==='landscape'){items=[{key:'landscapeSelect',name:'จับ/ย้ายของตกแต่ง',icon:'✋',price:'แตะซ้ำเพื่อวนเลือกชิ้นที่ซ้อนกัน'},{key:'snapDecor',name:landscapeSnap?'Snap: เปิด':'Snap: ปิด',icon:landscapeSnap?'🧲':'🎯',price:landscapeSnap?'ยึดกึ่งกลางช่อง · กดเพื่อปิด':'วางอิสระละเอียด 0.01 ช่อง · กดเพื่อเปิด'},...LANDSCAPE_KINDS.map(t=>({key:'tree:'+t.key,name:t.name,icon:t.icon,sub:t.key.startsWith('coast_')?'ของตกแต่ง · ฟรี':'แตะเพื่อวางทีละชิ้น',price:'ตกแต่งฟรี'})),{key:'treeRow',name:'ปลูกเป็นแนว',icon:'🌱',sub:'ลากเพื่อปลูกเป็นแถว · '+LANDSCAPE_KINDS.find(t=>t.key===currentTreeKind).name,price:'ตกแต่งฟรี'},{key:'treeBrush',name:'ปลูกเป็นกลุ่ม',icon:'🌿',sub:'ลากเพื่อปลูกเป็นกลุ่ม · '+LANDSCAPE_KINDS.find(t=>t.key===currentTreeKind).name,price:'ตกแต่งฟรี'},{key:'eraseTree',name:'ลบต้นไม้',icon:'⌫',sub:'แตะเพื่อลบต้นไม้ที่ปลูก หรือเว้นบริเวณต้นไม้อัตโนมัติ',price:'ไม่มีค่ารื้อ'}];}else{const kinds=BUILD_DOCK_KINDS[currentCategory]||[];items=Object.values(CATALOG).filter(t=>!t.legacyOnly&&!retiredKind(t.kind)&&kinds.includes(t.kind)&&(t.kind!=='home'||['home_starter','home_large','home_dual','home_grand','home_mahanakhon'].includes(t.key))).sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)||(a.starterTier?0:1)-(b.starterTier?0:1)||(a.kind==='home'?a.residents-b.residents:0)).map(t=>({key:t.key,name:t.name,icon:cityKindIcon(t.kind),capacity:t.supply||t.beds||t.residents||t.service||t.jobs,price:t.key==='home_mahanakhon'&&freeMahanakhonCount()>0?'สร้างฟรี ×'+freeMahanakhonCount():fmt(t.cost)}));}
 return items.filter(t=>t.key!=='hand');
}
// Construction categories are always visible, without an extra top-level dock row.
// Reports remain available through dockItems('reports') for Main Menu > Report.
function loadLabel(key){
 const t=CATALOG[key];if(!t||t.utility)return '';
 const u=t.usage;
 return '<small class="utility-cost" data-no-localize>⚡'+u.power+' 💧'+u.water+' 🗑️'+u.waste+'</small>';
}
function dockSectionFor(currentCategory){
 return dockGroups.find(group=>group.categories.includes(currentCategory))||dockGroups[0];
}
// Reuse the original building cards, grouped by kind. Only category/type
// navigation changes; construction keys, quotas and simulation are untouched.
const BUILD_DOCK_KINDS={buildings:['home','factory','restaurant','mall','park','pub'],utility:['power','water','waste']};
let openBuildingKind=null;
let openLandscapeGroup=null;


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
 const commandTop=$('buildDock')?.getBoundingClientRect?.().top;
 const top=Math.min(rect.top,Number.isFinite(commandTop)?commandTop:rect.top);
 const bottom=Math.max(10,Math.ceil(innerHeight-top+8));
 const popupWidth=Math.min(category==='landscape'?270:228,Math.max(140,innerWidth-16));
 const left=Math.max(8,Math.min(innerWidth-popupWidth-8,rect.left+rect.width/2-popupWidth/2));
 popup.style.width=popupWidth+'px';
 popup.style.left=left+'px';
 popup.style.bottom=bottom+'px';
 popup.style.setProperty('max-height','min(400px, calc(100dvh - '+(bottom+10)+'px - env(safe-area-inset-top, 0px)))','important');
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
  variants.map(t=>'<button type="button" class="tool '+(buildingQuotaStatus(t.key).locked?'quota-locked ':'')+(tool===t.key?'active':'')+'" data-tool="'+t.key+'" aria-pressed="'+(tool===t.key)+'" aria-disabled="'+buildingQuotaStatus(t.key).locked+'" title="'+(buildingQuotaStatus(t.key).message||t.name)+'"><span class="tool-icon">'+t.icon+'</span><span class="build-variant-info"><strong class="tool-name">'+t.name+(t.capacity?' <span class="tool-capacity">'+t.capacity+'</span>':'')+'</strong><small class="tool-price">'+t.price+'</small>'+loadLabel(t.key)+buildingQuotaMarkup(t.key)+'</span></button>').join('');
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
 tray.dataset.buildSection=category;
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
   '<button class="tool '+(buildingQuotaStatus(t.key).locked?'quota-locked ':'')+((t.key==='trafficHeat'?heat:tool===t.key)?'active':'')+'" data-tool="'+t.key+'" data-category="'+t.category+'" aria-pressed="'+(t.key==='trafficHeat'?heat:tool===t.key)+'" aria-disabled="'+buildingQuotaStatus(t.key).locked+'" title="'+(buildingQuotaStatus(t.key).message||t.name)+'"><span class="tool-icon">'+t.icon+'</span><span><strong class="tool-name">'+t.name+(t.capacity?' <span class="tool-capacity">'+t.capacity+'</span>':'')+'</strong><small class="tool-price">'+t.price+'</small>'+loadLabel(t.key)+buildingQuotaMarkup(t.key)+'</span></button>').join('');
 }
 if(tray.dataset){tray.dataset.currentDockGroup=group.key;tray.dataset.currentDockCategory=category;}
 tray.scrollLeft=scroll;
 renderBuildingVariants();
 updateCityQuickModes();
 renderPlanningCoverageControls();
 const selectedName=LANDSCAPE_KINDS.find(t=>tool==='tree:'+t.key)?.name||CATALOG[tool]?.name||ROADS[tool]?.name||tray.querySelector('.active .tool-name')?.textContent;
 hud?.tools(tool,tool==='erase'?'รื้อถอน':tool==='move'?'ย้าย':selectedName);
 $('handTool')?.setAttribute('aria-pressed',String(tool==='hand'));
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

const LIFE_VIEW_KINDS=['work','restaurant','mall','park','pub','home'];
const LIFE_VIEW_ICONS={power:'⚡',water:'💧',waste:'♻️',work:'🏢',office:'🏢',factory:'🏭',restaurant:'🍜',shop:'🛍️',mall:'🏬',park:'🌳',pub:'🎵',casino:'🎲',hotel:'🛎️',home:'🏡'};
function cityKindIcon(kind){return LIFE_VIEW_ICONS[kind]||KINDS[kind]?.icon||'';}
const LIFE_VIEW_NAMES={work:'ไปทำงาน',restaurant:'ร้านอาหาร',shop:'ร้านค้า',mall:'ห้างสรรพสินค้า',park:'สวนสาธารณะ',pub:'ผับ',casino:'คาสิโน',hotel:'โรงแรม',home:'กลับบ้าน'};

const CITIZEN_FILTERS=[['all','ทั้งหมด'],['long','เกิน 180 นาที'],['queued','รอออก'],['issues','มีปัญหา'],['jobless','ไม่มีงาน'],['travel','กำลังเดินทาง'],['late','สาย / พลาดงาน']];
let citizenFilter='all',citizenSearch='',citizenPage=0,citizenDashboardUpdatedAt=0;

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
 const data=citizenDashboardData(),{summary:m,traits,habitCounts,rush,problems,locations}=data;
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
  const c=p.c,issue=citizenRiskText(p),score=c.tripMinutes>180?'low':'';
  return'<button class="citizen-person" data-citizen-id="'+c.id+'" title="ดูชีวิตประชาชน '+c.id+'"><span class="citizen-person-main"><b>'+
   escapeSaveText(citizenName(c))+'</b><small>'+escapeSaveText(habits[c.habit]||'ประชาชน')+
   ' · '+escapeSaveText(lifestyleName(p.plan))+' · '+escapeSaveText(issue)+'</small></span><span class="citizen-person-score"><strong class="'+score+'">'+tripTime(c)+'</strong><em>'+tripLabel(c)+'</em></span></button>';
 };
 const total=fmt(m.population),travel=m.travelStats;
 const focus=problems[0],hasIssues=m.issues>0;
 const currentFilterName=CITIZEN_FILTERS.find(([key])=>key===citizenFilter)?.[1]||'ทั้งหมด';
 const advancedBefore=$('citizensDashboardBody')?.querySelector?.('[data-citizen-advanced]')?.open===true;
 const html=lifePlannerMarkup(false)+'<div class="citizen-overview-heading"><span>ภาพรวมประชาชน</span><small>ข้อมูลสด '+timeText(state.time)+' น.</small></div>'+
  '<div class="citizen-kpis citizen-kpis-primary">'+
   tile(total,'ประชาชนในเมือง')+
   tile(minutes(travel?.average),'เวลาเฉลี่ยทั้งเมือง')+
   tile(fmt(m.travel),'กำลังเดินทาง')+
   tile(fmt(m.issues),'ควรติดตาม',hasIssues)+'</div>'+
  '<div class="citizen-mini-metrics">'+[
   ['จบเที่ยวแล้วทั้งเมือง',fmt(travel?.completed||0)+' เที่ยว'],['ไม่มีงาน',fmt(m.jobless)+' คน'],
   ['เดินทางเกิน 180 นาที',fmt(m.long)+' คน'],['รถรอออก',fmt(m.waiting)+' คัน']
  ].map(([label,value],i)=>'<div class="citizen-mini-metric'+((i===1&&m.jobless>0||i===2&&m.long>0||i===3&&m.waiting>0)?' needs-attention':'')+'"><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div>'+
  '<div class="citizen-focus'+(hasIssues?' needs-attention':' is-clear')+'">'+
   '<div class="citizen-focus-icon" aria-hidden="true">'+(hasIssues?'!':'✓')+'</div>'+
   '<div class="citizen-focus-text"><small>สิ่งที่ควรดูตอนนี้</small><strong>'+(hasIssues?'มีประชาชน '+fmt(m.issues)+' คนที่ต้องติดตาม':'ยังไม่พบประชาชนที่เข้าข่ายต้องติดตาม')+'</strong>'+
   '<span>'+(hasIssues&&focus?'พบมากสุด: '+escapeSaveText(focus[0])+' ('+fmt(focus[1])+' คน)':'ติดตามการเดินทางของชาวเมืองได้จากรายการด้านล่าง')+'</span></div>'+
   (hasIssues?'<button type="button" data-citizen-jump="issues">ดูรายชื่อ</button>':'')+'</div>'+
  section('ปัญหาที่ระบบตรวจพบ','นับตามเหตุที่กำลังพบ',
   '<div class="citizen-issues">'+(problems.length?problems.map(([label,count])=>'<span class="citizen-issue">'+escapeSaveText(label)+' <strong>'+fmt(count)+'</strong></span>').join(''):'<span class="citizen-note">ยังไม่มีปัญหาที่ตรวจพบในขณะนี้</span>')+'</div>')+
  section('รายชื่อประชาชนที่ต้องติดตาม',fmt(records.length)+' คนตามตัวกรอง · '+escapeSaveText(currentFilterName),
   '<div class="citizen-results">'+(shown.length?shown.map(card).join(''):'<div class="citizen-empty">ยังไม่พบประชาชนตามเงื่อนไขนี้ค่ะ</div>')+'</div>'+
    (shown.length<records.length?'<button class="citizen-more" data-citizen-more="1">ดูเพิ่มอีก 40 คน</button>':'')+
    '<p class="citizen-note">เรียงจากเที่ยวที่กำลังเดินทางนานที่สุด · เลือกประชาชนเพื่อดูการเดินทางและกิจวัตร</p>')+
  '<details class="citizen-advanced" data-citizen-advanced'+(advancedBefore?' open':'')+'><summary><span>▤ ข้อมูลเชิงลึก</span><small>สถานที่ · นิสัย · รูปแบบชีวิต · ช่วงเวลาเดินทาง</small></summary><div class="citizen-advanced-content">'+
    section('ชีวิตประจำวัน · อยู่ที่ไหน','นับตามสถานะปัจจุบัน','<div class="citizen-signal-grid">'+
      [['อยู่บ้าน',locations.home],['อยู่ที่ทำงาน',locations.work],['กำลังใช้บริการ',locations.service],['เดินทาง',locations.travel],['อื่น ๆ',locations.other],['รอออก',m.waiting]].map(([label,num])=>'<div><b>'+fmt(num)+'</b><small>'+label+'</small></div>').join('')+'</div>')+
    section('เวลาเผื่อเดินทาง','นิสัยประจำตัว',habitCounts.map((count,i)=>bar(habits[i]+' · '+[180,120,90][i]+' นาที',count,m.population)).join(''))+
    section('รูปแบบชีวิต','ประชาชนแต่ละกลุ่ม',traits.map((count,i)=>bar(CITIZEN_TRAITS[i],count,m.population,i===3?'cool':'')).join(''))+
    section('ช่วงเวลาเดินทางที่วางแผนไว้','ประมาณการกิจกรรม 06:00–06:00 · ไม่ใช่จำนวนรถจริง',
     '<div class="citizen-rush-chart">'+rush.map((count,i)=>'<div class="citizen-rush-col"><div class="citizen-rush-bar" title="'+fmt(count)+' กิจกรรม" style="height:'+
       Math.max(2,Math.round(count/Math.max(1,...rush)*61))+'px"></div><small>'+String((6+i*2)%24).padStart(2,'0')+'</small></div>').join('')+'</div>')+
    '<p class="citizen-note">ข้อความปัญหาอ้างอิงสถานะและผลการเดินทางของตัวละคร ไม่ใช่ความคิดเห็นที่ประชาชนพูดจริง</p>'+
  '</div></details>';
 refreshLifePanel($('citizensDashboardBody'),html);
}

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
 const signals='<div class="citizen-signal-grid">'+[['ใช้บริการอยู่',m.service],['กำลังเดินทาง',m.travel],['รอเข้าเมือง',m.waiting],['รอกิจกรรม/กลับ',m.idle]].map(([label,count])=>'<div><b>'+fmt(count)+'</b><small>'+label+'</small></div>').join('')+'</div>';
 
 const services=data.kinds.map(k=>bar(escapeSaveText(k.name),k.count,m.service)).join('');
 const cards=matches.slice(0,(touristPage+1)*40).map(p=>{
  const c=p.c;
  return '<button class="citizen-person" data-tourist-id="'+c.id+'"><span class="citizen-person-main"><b>'+escapeSaveText(citizenName(c))+'</b><small>'+escapeSaveText(touristCurrentActivity(p))+(p.issue?' · '+escapeSaveText(c.problem||'การเดินทางมีปัญหา'):'')+'</small></span><span class="citizen-person-score"><strong>'+tripTime(c)+'</strong><em>'+tripLabel(c)+'</em></span></button>';
 }).join('');
 const html=lifePlannerMarkup(true)+'<div class="citizen-kpis">'+tile(fmt(m.present),'อยู่ในเมือง')+tile(fmt(m.service),'ใช้บริการอยู่')+
  tile(fmt(m.travel),'กำลังเดินทาง')+
  tile(fmt(m.waiting),'รอเข้าเมือง')+tile(fmt(m.problems),'มีปัญหา',m.problems>0)+
  tile(money(data.ledger.fees-data.ledger.refunds),'รายได้ท่องเที่ยววันนี้')+tile(fmt(m.missed),'พลาดบริการเพราะรถติด')+'</div>'+
  section('ตอนนี้นักท่องเที่ยวทำอะไร',signals)+
  '<div class="citizen-pair">'+section('ใช้บริการอะไรอยู่',services)+'</div>'+
  section('โควตานักท่องเที่ยว','<div class="citizen-signal-grid">'+
   [['รับนักท่องเที่ยวได้สูงสุด',data.capacity.limit]].map(([label,count])=>'<div><b>'+fmt(count)+'</b><small>'+label+'</small></div>').join('')+'</div>')+
  section('รายชื่อนักท่องเที่ยว · '+fmt(matches.length)+' คน','<div class="citizen-results">'+(cards||'<div class="citizen-empty">ไม่มีนักท่องเที่ยวตามตัวกรอง</div>')+'</div>'+
   (matches.length>(touristPage+1)*40?'<button class="citizen-more" data-tourist-more>ดูเพิ่มอีก 40 คน</button>':''));
 refreshLifePanel($('touristsDashboardBody'),html);
}


function citizenName(c){return c?['กานต์','ต้น','พลอย','มะลิ','นนท์','แพรว','ภูมิ','ฟ้า','บีม','อิง','พีท','ข้าวหอม'][c.id%12]+' #'+c.id:'ประชาชน';}
function openVehicleUpgrade(){
 // Keep the showroom's DOM stable during worker updates: no interrupted clicks,
 // reset scroll position or recreated buttons just because the budget changes.
 const groups=new Map();
 for(const driver of data?.garage?.drivers||[]){
  const k=driver.trait+'-'+driver.key;
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(driver);
 }
 const full=count=>count.population<=Object.values(count.counts).reduce((n,v)=>n+v,0);
 const tracking=(trait,key,owned)=>{
  const drivers=groups.get(trait+'-'+key)||[];
  const buttons=drivers.map(c=>'<button type="button" class="f1-watch" data-f1-driver="'+Number(c.id)+'"><span>ติดตาม</span> #'+Number(c.id)+'</button>').join('');
  const waiting=owned-drivers.length;
  return buttons+(waiting>0?'<small><span>รอคนขับ</span> '+fmt(waiting)+'</small>':'');
 };
 const content=$('dialogContent'),existing=$('dialog').open&&content.querySelector('.garage-v2');
 if(existing){
  const set=(el,value)=>{if(el&&el.textContent!==String(value))el.textContent=value;};
  set(existing.querySelector('.garage-wallet strong'),money(state.money));
  for(const group of existing.querySelectorAll('[data-garage-trait]')){
   const trait=Number(group.dataset.garageTrait),owned=state.vehicleTechLevels[trait]||{},count=vehicleTechCounts(trait);
   set(group.querySelector('.garage-group-heading span'),'ประชาชน '+fmt(count.population)+' คน');
   for(const card of group.querySelectorAll('[data-garage-key]')){
    const key=card.dataset.garageKey,tech=VEHICLE_TECHS.find(t=>t.key===key);if(!tech)continue;
    const stats=card.querySelectorAll('.garage-product-stats strong');set(stats[0],fmt(owned[key]||0)+' คัน');set(stats[1],fmt(count.counts[key]||0)+' คัน');
    const button=card.querySelector('.garage-buy');if(button){button.disabled=full(count)||state.money<tech.price;const label=full(count)?'ไม่มีคนขับว่าง':'ซื้อ 1 คัน';if(button.dataset.label!==label){button.dataset.label=label;set(button,label);window.SMCityLanguage?.refresh(button);}}
    const list=card.querySelector('.f1-drivers'),links=tracking(trait,key,owned[key]||0);
    if(list&&list.dataset.links!==links){list.dataset.links=links;list.innerHTML=links;window.SMCityLanguage?.refresh(list);}
   }
  }
  return;
 }
 const aura={speed:['#FF1744','แดง','รถวิ่งเร็ว F1'],smart:['#00BFFF','ฟ้า','รถฉลาด F1'],fly:['#FFE600','เหลือง','รถลอยได้ F1'],warp:['#00FF66','เขียว','รถวาร์ป F1']};
 const traits=CITIZEN_TRAITS.map((name,trait)=>{
  const owned=state.vehicleTechLevels[trait]||{},count=vehicleTechCounts(trait);
  const cards=VEHICLE_TECHS.map(tech=>{
   const [color,label,title]=aura[tech.key],ownedCount=owned[tech.key]||0,active=count.counts[tech.key]||0;
   return '<article data-garage-key="'+tech.key+'" class="garage-product garage-'+tech.key+'" style="--garage-accent:'+color+'">'+
    '<div class="garage-product-top"><span class="garage-product-type">'+title+'</span><span class="garage-aura"><i></i>ออร่าสี'+label+'</span></div>'+
    '<div class="garage-product-symbol" aria-hidden="true">'+({speed:'🏎️',smart:'🧠',fly:'🚀',warp:'⚡'}[tech.key])+'</div>'+
    '<div class="garage-product-stats"><div><small>รถที่มี</small><strong>'+fmt(ownedCount)+' คัน</strong></div><div><small>มีคนขับ</small><strong>'+fmt(active)+' คัน</strong></div></div>'+
    '<div class="f1-drivers">'+tracking(trait,tech.key,ownedCount)+'</div>'+
    '<div class="garage-product-footer"><div class="garage-price"><small>ราคาต่อคัน</small><strong>'+money(tech.price)+'</strong></div>'+
    '<button type="button" class="garage-buy" data-tech-trait="'+trait+'" data-tech-key="'+tech.key+'" '+(full(count)||state.money<tech.price?'disabled':'')+'>'+(full(count)?'ไม่มีคนขับว่าง':'ซื้อ 1 คัน')+'</button></div></article>';
  }).join('');
  return '<section data-garage-trait="'+trait+'" class="garage-group"><div class="garage-group-heading"><h3>'+['🏢','🌿','🎉','💎'][trait]+' '+name+'</h3><span>ประชาชน '+fmt(count.population)+' คน</span></div>'+
   '<div class="garage-products">'+cards+'</div></section>';
 }).join('');
 modal('<div class="garage-v2"><header class="garage-hero"><div><small>SMCITY / เทคโนโลยีรถ</small><h2>โรงรถเทคโนโลยี</h2><p>รับ F1 ฟรีแบบละ 1 คันแล้ว · แตะติดตามเพื่อดูรถบนแผนที่</p></div>'+
 '<div class="garage-wallet"><small>งบประมาณเมือง</small><strong>'+money(state.money)+'</strong></div></header>'+
 '<div class="garage-catalog">'+traits+'</div><footer class="garage-bottom"><button type="button" id="vehicleTechClose">กลับไปเล่น</button></footer></div>');
 $('vehicleTechClose').onclick=closeModal;
 $('dialogContent').onclick=event=>{
  const watch=event.target.closest?.('[data-f1-driver]');
  if(watch?.dataset.f1Driver){
   const id=Number(watch.dataset.f1Driver);
   if(data?.garage?.drivers.some(c=>c.id===id)){closeModal();api.followF1(id);}
   return;
  }
  const button=event.target.closest?.('[data-tech-trait][data-tech-key]');if(!button||button.disabled)return;
  const trait=Number(button.dataset.techTrait),key=button.dataset.techKey,tech=VEHICLE_TECHS.find(t=>t.key===key);
  if(!tech||!Number.isInteger(trait)||trait<0||trait>=4)return;
  if(state.money<tech.price){toast('งบประมาณไม่เพียงพอ');openVehicleUpgrade();return;}
  send({type:"cityAction",op:"vehicle",trait,key,payment:'cash'});
 };
}


function citizenRiskText(record){
 const {c,vehicle,noJob}=record;
 if(c.movingOut)return'กำลังเตรียมย้ายออก';
 if(vehicle?.phase==='stuck'||vehicle?.departureNoRoute)return'ไม่มีเส้นทางเดินรถ';
 if(c.pending)return c.problem||'มีการเดินทางหรือกิจกรรมรอดำเนินการ';
 if(vehicle&&(vehicle.wait||0)>=8)return'รอรถติด '+Math.round(vehicle.wait||0)+' นาทีเกม';
 if(noJob)return'ยังไม่มีตำแหน่งงาน';
 if(c.late)return'ไปทำงานสายหรือพลาดงานวันนี้';
 return c.state||'อยู่ในเมือง';
}
function filteredCitizenRecords(data){
 const query=citizenSearch.trim().toLocaleLowerCase('th-TH');
 const matches=data.people.filter(p=>{
  const {c,vehicle,noJob,issue}=p;
  const passes=citizenFilter==='long'?c.tripMinutes>180:citizenFilter==='queued'?c.queued:
   citizenFilter==='issues'?issue:citizenFilter==='jobless'?noJob:
   citizenFilter==='travel'?!!vehicle:citizenFilter==='late'?!!c.late:true;
  return passes&&(!query||String(c.id).includes(query)||citizenName(c).toLocaleLowerCase('th-TH').includes(query));
 });
 matches.sort((a,b)=>(b.c.tripMinutes??-1)-(a.c.tripMinutes??-1)||Number(b.issue)-Number(a.issue)||a.c.id-b.c.id);
 return matches;
}

function showCitizenDashboard(){
 const panel=$('citizensDashboard');if(!panel)return;
 selected=null;$('inspector').classList.add('hidden');
 panel.classList.remove('hidden');citizenDashboardUpdatedAt=0;
 renderCitizenDashboard(true);
}
function hideCitizenDashboard(){const panel=$('citizensDashboard');if(panel)panel.classList.add('hidden');}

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
 const needs='<section class="life-section"><div class="life-section-title"><h3>🧱 '+(tourists?'เตรียมสถานที่ท่องเที่ยว':'เมืองควรเตรียมอะไร')+'</h3><small>แผนทั้งรอบ + สถานะตอนนี้</small></div>'+(needCards||'<p class="life-empty">ยังไม่มีความต้องการตามแผนในรอบนี้ สร้างเมืองและให้ผู้คนเริ่มเดินทางก่อนค่ะ</p>')+'<p class="life-note">จำนวนกิจกรรมอาจเป็นคนเดิมหลายเที่ยว ไม่ใช่จำนวนที่นั่งที่ต้องสร้างเพิ่ม · “รอจริง” นับคนที่มีคำขอหรือการเดินทางติดขัดตอนนี้</p></section>';
 const max=Math.max(1,...d.hours),rows=d.rows.filter(r=>r.total>0);
 const heat='<section class="life-section"><div class="life-section-title"><h3>🌤️ จังหวะชีวิต 24 ชั่วโมง</h3><small>06:00–06:00</small></div><div class="life-day-legend"><span>☀ เช้า</span><span>🌇 เย็น</span><span>☾ กลางคืน</span></div><div class="life-timeline-scroll" tabindex="0" aria-label="ตารางกิจกรรมรายชั่วโมง เลื่อนแนวนอนเพื่อดูครบถึง 06:00"><div class="life-timeline"><div class="life-hours"><span>กิจกรรม</span>'+d.hours.map((_,h)=>'<span>'+String((h+6)%24).padStart(2,'0')+'</span>').join('')+'<span>06</span></div>'+rows.map(r=>'<div class="life-heat-row"><span>'+LIFE_VIEW_ICONS[r.kind]+' '+r.name+'</span>'+r.hours.map((n,h)=>'<span class="life-heat-cell'+(n?' is-busy':'')+'" style="--life-level:'+(n?Math.max(.17,n/Math.max(1,...r.hours)):0)+'" title="'+r.name+' '+hourRange(h)+' · '+fmt(n)+' กิจกรรม">'+(n?fmt(n):'·')+'</span>').join('')+'<span class="life-end-cap"></span></div>').join('')+'</div></div><p class="life-note">จำนวนกิจกรรมที่เริ่มตามตารางในแต่ละชั่วโมง รวมกลับบ้าน · สีเข้ม = มีกิจกรรมมากในประเภทนั้น · เลื่อนดูได้ถึงเช้าวันถัดไป</p></section>';
 const places='<section class="life-section"><div class="life-section-title"><h3>📍 ปลายทางยอดนิยม</h3><small>ตามตารางที่ระบุอาคารแล้ว</small></div>'+(d.places.length?d.places.map((p,i)=>{const h=p.hours.indexOf(Math.max(...p.hours));return'<div class="life-place"><span class="life-place-rank">'+(i+1)+'</span><div><b>'+escapeSaveText(p.name)+'</b><small>มากสุด '+hourRange(h)+'</small></div><strong>'+fmt(p.total)+'<small> กิจกรรม</small></strong></div>';}).join(''):'<p class="life-empty">ยังไม่มีปลายทางที่ระบุอาคารในรอบนี้</p>')+'</section>';
 const note='<div class="life-source-note">🗓️ แผนกิจกรรมของ'+fmt(d.covered)+' / '+fmt(d.people)+' คนที่ยังอยู่ในระบบ'+(d.unassigned?' · '+fmt(d.unassigned)+' กิจกรรมยังไม่ระบุอาคาร':'')+'<br>เป็นประมาณการจากตารางชีวิต ไม่ใช่ประวัติการใช้บริการจริง และจะเปลี่ยนเมื่อแผนเปลี่ยน'+(tourists?' · ไม่รวมผู้ที่จะเข้าเมืองในอนาคต':'')+'</div>';
 return '<div class="life-planner" data-life-planner="'+(tourists?'tourists':'citizens')+'">'+heat+peakCard+needs+places+note+'</div>';
}


const TOURIST_FILTERS=[['all','ทั้งหมด'],['service','ใช้บริการ'],['travel','เดินทาง'],['waiting','รอเข้าเมือง'],['issues','มีปัญหา']];

// Paid citizen technology uses stable citizen IDs, never per-trip rolling.
const VEHICLE_TECHS=[
 {key:'speed',name:'🏎️ รถเร็ว F1',price:50000,desc:'เร็ว 3 เท่า ไม่แซง'},
 {key:'smart',name:'🧠 รถอัจฉริยะ F1',price:100000,desc:'เร็ว 3 เท่า หลบคิวอย่างปลอดภัย'},
 {key:'fly',name:'🚀 รถบิน F1',price:1000000,desc:'ลอยตามแนวถนนในชั้นอากาศ แยกจากรถพื้นดิน'},
 {key:'warp',name:'⚡ รถวาป F1',price:5000000,desc:'ชาร์จลำแสง 20 นาที แล้วถึงเลย'}
];

const LIFESTYLES=CITIZEN_TRAITS.map((name,id)=>({id,name}));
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

const LANDSCAPE_KINDS=[...COASTAL,...TREE_KINDS,...DECOR_KINDS];

const LANDSCAPE_GROUPS=[
 {key:'coastal',name:'เมืองชายฝั่ง',icon:'🌊',keys:COASTAL.map(t=>t.key)},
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
 // SM1 inspector markup/classes, adapted only at the data boundary.
 const row=(a,b)=>`<div class="detail-row"><span>${escapeSaveText(a)}</span><strong>${escapeSaveText(b??'—')}</strong></div>`;
 const action=(name,key,value)=>`<button class="action" data-action="${escapeSaveText(key)}" data-value="${escapeSaveText(value??'')}">${escapeSaveText(name)}</button>`;
 function inspectorDisclosure(title,body,key){return '<details class="inspect-section" data-inspect-section="'+key+'"><summary>'+escapeSaveText(title)+'</summary><div class="inspect-section-body">'+body+'</div></details>';}
 function nativeInspector(kind,icon,tag,title,body,handler=null){const box=$('inspector'),content=$('inspectContent');box.classList.remove('hidden');box.dataset.kind=kind;content.innerHTML='<header class="sm-inspector-heading"><span class="sm-inspector-mark" aria-hidden="true">'+icon+'</span><div class="sm-inspector-heading-text"><span class="tag">'+escapeSaveText(tag)+'</span><h2>'+escapeSaveText(title)+'</h2></div></header>'+body;content.onclick=handler;}
 function showPerson(id,tourist=false){const c=records[tourist?'travel':'people']?.records.find(x=>x.id===id);if(!c){pendingPerson={id,tourist};send({type:'summary',life:tourist?'travel':'people'});return;}pendingPerson=null;hideCitizenDashboard();hideTouristDashboard();tab='';activeModal='';const plan=c.planInfo||{},stateLabel=({home:'อยู่บ้าน',work:'ทำงาน',service:'ใช้บริการ',hotel:'พักโรงแรม',travel:'เดินทาง',other:'อื่น ๆ'}[c.location]||'—');let body='';
 if(tourist){body=row('สถานะ',stateLabel)+row('ตำแหน่ง',buildingName(c.at))+row('เข้าเมือง',c.enteredAt==null?'—':clock(c.enteredAt))+row('เวลาเที่ยวรอบนี้',c.tourDuration==null?'—':Math.round(c.tourDuration/6)/10+' ชั่วโมง')+row('สิ้นสุดเวลาเที่ยว',c.tourEnd==null?'—':clock(c.tourEnd))+row(tripLabel(c),tripTime(c))+row('ค่าเข้ารอบล่าสุด',money(c.feePeriods?.at(-1)?.paid))+row('ปัญหาล่าสุด',c.problem||'ยังไม่มีปัญหา');}
 else{body=row('ความพึงพอใจ',fmt(c.happiness??60)+'%')+row('นิสัยการเดินทาง',habits[c.habit])+row('รูปแบบชีวิตวันนี้',LIFESTYLES[c.style]?.name)+row('สถานะ',stateLabel)+row(tripLabel(c),tripTime(c))+row('ภาษีประมาณการ /hr',money(data.residentTax*data.taxMultiplier))+row('ภาษีชั่วโมงล่าสุด',money(c.lastTax))+row('บ้าน',buildingName(c.home))+row('งาน',c.profile?.trait===3?'ไม่ต้องทำงาน':buildingName(c.work))+row('ปัญหาล่าสุด',c.problem||'ยังไม่มีปัญหา');body+=inspectorDisclosure('ตารางชีวิต',row('ออกทำงานวันนี้',plan.works&&Number.isFinite(plan.leave)?clock(plan.leave):'—')+row('เลิกงานวันนี้',plan.works&&Number.isFinite(plan.end)?clock(plan.end):'—')+row('เผื่อเดินทาง',[180,120,90][c.habit]+' นาที'),'life-0');}
 if(c.to!=null)body+=row('จุดหมาย',buildingName(c.to));if(c.steps?.length)body+=inspectorDisclosure(tourist?'แผนเที่ยว':'แผนกิจกรรมวันนี้','<p>'+c.steps.map(s=>escapeSaveText(clock(s.at)+' '+(LIFE_VIEW_NAMES[s.kind]||s.kind)+(s.buildingId!=null?' · '+buildingName(s.buildingId):'')+(s.at>=1440?' (วันถัดไป)':''))).join('<br>')+'</p>','life-1');if(c.history?.length)body+=inspectorDisclosure('การเดินทางล่าสุด','<p>'+c.history.slice(-5).reverse().map(escapeSaveText).join('<br>')+'</p>','life-2');nativeInspector('citizen',tourist?'🚐':'♙',(tourist?'นักท่องเที่ยว #':'ชีวิตประชาชน #')+id,citizenName(c),body);}
 function hideTouristDashboard(){$('touristsDashboard').classList.add('hidden');}
 function showTouristDashboard(){hideCitizenDashboard();$('inspector').classList.add('hidden');$('touristsDashboard').classList.remove('hidden');renderTouristDashboard(true);}
 function choose(t){if(t==='move'||t==='erase'||t==='hand')closeBuildingVariants();mayorUI.close();if(!ready())return toast('รอให้เมืองพร้อมก่อน');pendingPerson=null;activeModal='';if(t==='citizenDashboard'||t==='touristDashboard'){tool=t;api.select('hand');tab=t==='citizenDashboard'?'people':'travel';if(tab==='people'){hideTouristDashboard();showCitizenDashboard();}else showTouristDashboard();send({type:'summary',life:tab});renderTools();return;}
 hideCitizenDashboard();hideTouristDashboard();$('inspector').classList.add('hidden');tab='';if(t==='vehicleUpgrade'){api.select('hand');tool=t;activeModal='vehicles';send({type:'summary',garage:true});openVehicleUpgrade();return;}if(t==='signalManage'){api.select('hand');tool=t;tab='signals';show('signals');renderTools();return;}if(t==='missionDashboard'){api.select('hand');show('tasks');return;}if(t==='trafficHeat'){if(api.trafficHeat?.(!heat)){heat=!heat;renderTools();}return;}if(t==='developerChat'){unsupported('แชทกับผู้พัฒนา');return;}if(t==='snapDecor'){landscapeSnap=!landscapeSnap;api.decorSnap?.(landscapeSnap);renderTools();return;}if(t.startsWith('tree:')||['landscapeSelect','treeRow','treeBrush','eraseTree'].includes(t)){if(t.startsWith('tree:'))currentTreeKind=t.slice(5);if(api.decorTool?.(t,currentTreeKind,landscapeSnap)){tool=t;renderTools();}return;}if(CATALOG[t]&&retiredKind(CATALOG[t].kind))return toast('ยกเลิกอาคารประเภทนี้แล้ว');if(buildingQuotaStatus(t).locked)return toast(buildingQuotaStatus(t).message);if(api.select(t)){tool=t;renderTools();}else unsupported(t);}
 const MISSION_TRIP_NAMES={work:'ทำงาน',leisure:'ใช้บริการ / เที่ยว',home:'กลับบ้าน',tourist:'นักท่องเที่ยว'};
 function missionCitySnapshot(){const d=data||{};return{population:d.pop,tourists:d.visitors,unemployed:d.unemployed,jobs:d.jobs,homes:d.housing,serviceNeed:Object.values(d.demand||{}).reduce((n,q)=>n+(q.deficit||0),0),vehicles:d.roadVehicles,waiting:d.waiting,buildings:api?.map?.lots?.length,hotels:api?.map?.lots?.filter(b=>CATALOG[b.key]?.kind==='hotel').length};}
 function missionStatsSummary(which='current'){const previous=which==='previous',m=previous?data?.history?.[0]:data?.current;if(!m)return null;return {...m,travel:previous?m.travel:data.travel,taxMultiplier:previous?m.taxMultiplier:data.taxMultiplier,taxRevenue:m.tax||0,businessRevenue:m.business||0,maintenanceCost:m.maintenance||0,touristsRevenue:m.tourism||0,missionBonus:m.bonus||0,spent:m.spent||0,cityEnd:previous?{population:m.pop}:null};}
function missionReportMarkup(which='current'){
 if(which==='history'){
  const days=data?.history||[];
  return '<div class="daily-report-body"><h2>ประวัติการเดินทาง</h2><p>รอบ 06:00–06:00 · สูงสุด 30 วัน</p><div class="daily-report-rows">'+
   (days.length?days.map(d=>'<div><span>วันที่ '+fmt(d.day+1)+' · '+(d.travel?fmt(d.travel.count)+' เที่ยว':'ไม่มีข้อมูล')+'</span><strong>'+minutes(d.travel?.average)+' · '+(d.skippedDay?'ข้ามวัน':fmt(d.happiness??60)+'%')+'</strong></div>').join(''):'<p>ยังไม่จบรอบวันแรก</p>')+'</div></div>';
 }

 const s=missionStatsSummary(which);if(!s)return '<p>ยังไม่มีรายงานของเมื่อวานค่ะ</p>';
 const int=n=>Number.isFinite(n)?fmt(Math.round(n)):'—',fraction=n=>Number.isFinite(n)?Number(n).toFixed(1):'—',moneySigned=n=>Number.isFinite(n)?(n>=0?'+':'−')+money(Math.abs(n)):'—';
 const summary=s.cityEnd||(which==='current'?missionCitySnapshot():null);
 const revenue=s.taxRevenue+s.businessRevenue+s.touristsRevenue+s.missionBonus;
 const expense=s.maintenanceCost+s.spent;
 const financeDelta=Number.isFinite(s.openingMoney)?(which==='previous'?s.endingMoney:state.money)-s.openingMoney:NaN;
 const rows=items=>'<div class="daily-report-rows">'+items.map(([label,value])=>'<div><span>'+label+'</span><strong>'+value+'</strong></div>').join('')+'</div>';
 const panel=(name,items)=>'<section class="daily-report-section"><h3>'+name+'</h3>'+rows(items)+'</section>';
 const travel=s.travel,slow=travel?.longest;
 const tripRows=[['resident','รถประชาชนทั่วไป'],['tourist','นักท่องเที่ยว'],['f1','รถ F1']].map(([k,name])=>{
  const v=travel?.byKind?.[k];
  return [name,v?int(v.count)+' เที่ยว · '+minutes(v.average):'N/A'];
 });
 const tripSummary=travel?.count?minutes(travel.minutes)+' ÷ '+int(travel.count)+' เที่ยว':'ยังไม่มีข้อมูลเวลาเดินทาง';
 const scores=which==='current'?data:s;
 const names={power:'ไฟฟ้า',water:'ประปา',waste:'ขยะ',work:'งาน',traffic:'การเดินทาง',mall:'ห้าง',restaurant:'ร้านอาหาร',park:'สวน',pub:'ผับ'};
 const taxLabel=s.skippedDay?'ข้ามวัน · คงยอดที่รับแล้ว':scores.grace?'สาธารณูปโภคฟรีอีก '+scores.grace+' วัน':scores.happiness<45?'เริ่มย้ายออก':scores.happiness<60?'ย้ายเข้าช้า':scores.happiness>=90?'ย้ายเข้าเร็วมาก':scores.happiness>=75?'ย้ายเข้าเร็ว':'ย้ายเข้าปกติ';
 const snapshotRows=summary?[
 ['ประชากรปลายวัน',int(summary.population)+' คน'],['นักท่องเที่ยวในเมือง',int(summary.tourists)+' คน'],
 ['เวลาเดินทางเฉลี่ย',minutes(s.travel?.average)],['ว่างงาน',int(summary.unemployed)+' คน'],['ตำแหน่งงานรองรับ',int(summary.jobs)],
 ['ความจุที่พักอาศัย',int(summary.homes)],['ความต้องการบริการค้าง',int(summary.serviceNeed)],
 ['รถที่ยังอยู่ในระบบ',int(summary.vehicles)+' คัน'],['รถที่กำลังรอ',int(summary.waiting)+' คัน'],['การไหลของจราจร',fraction(summary.flow)+'%'],
 ['รถติดเส้นทาง / ไม่มีทางไป',int(summary.stranded)+' คัน'],['เหตุจราจรที่กำลังตรวจพบ',int(summary.incidents)],
 ['ช่องถนนทั้งหมด',int(summary.roads)],['อาคารทั้งหมด',int(summary.buildings)],['ต้นไม้ที่ปลูกเอง',int(summary.trees)]
 ]:[];
 const isPrevious=which==='previous',dayLabel='วันที่ '+(s.day+1);
 const endingMoney=isPrevious?s.endingMoney:state.money;
 const netTone=financeDelta>0?'gain':financeDelta<0?'loss':'flat';
 const netValue=financeDelta===0?money(0):moneySigned(financeDelta);
 const trafficHeadline=s.peakWaiting>Math.max(5,Math.round(s.peakCars*.25))?'รถรอคิวหนาแน่น':'จราจรยังอยู่ในระดับควบคุมได้';
 const financialHeadline=!Number.isFinite(financeDelta)?'ไม่มียอดต้นวันในเซฟเดิม':financeDelta>0?'เงินในเมืองเพิ่มขึ้น':financeDelta<0?'เงินในเมืองลดลง':'เงินในเมืองยังไม่เปลี่ยน';
 const financialExplanation=isPrevious&&s.skippedDay?'ข้ามวัน · งดรายได้ช่วงที่ข้าม คงยอดที่รับแล้ว':isPrevious&&s.skipDayFee?'ข้ามวันครั้งก่อน · มีค่าข้ามวันที่จ่ายไปในอดีต':isPrevious?'ยอดสุทธิจริงจากเงินต้นวันถึงปิดบัญชี 06:00':'ยอดสุทธิตั้งแต่เริ่มรอบ · ยังไม่ปิดบัญชี';
 const trafficInsight=s.peakCars?'รถมากสุด '+int(s.peakCars)+' คัน · รอคิวสูงสุด '+int(s.peakWaiting)+' คัน':'ยังไม่มีรถที่บันทึกในรอบนี้';
 return '<div class="daily-report-body game-day-recap"><header class="sm-report-header"><span class="panel-heading-icon" aria-hidden="true">📖</span><div><h2>บันทึกเมือง '+dayLabel+'</h2><p class="mission-sub">'+(isPrevious?'จบอีกหนึ่งวันของเมืองเรา':'เรื่องราวของวันนี้ยังเดินต่อ')+' · 06:00–06:00</p></div></header>'+
 '<section class="sm-daily-hero game-recap-hero" aria-label="ผลงานเมืองรอบ 06:00–06:00"><div class="game-recap-skyline" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><span>☀</span></div><div class="sm-daily-hero-top"><span>SMCITY · วันที่ '+(s.day+1)+'</span><span class="sm-daily-period">'+(isPrevious?'จบรอบแล้ว':'กำลังเล่น')+'</span></div>'+
 '<div class="game-recap-medal" aria-hidden="true">♥</div><h3>ความพึงพอใจประชาชน</h3>'+
 '<div class="game-recap-score"><strong>'+int(scores.happiness)+'%</strong><span>'+taxLabel+'</span></div>'+
 '<div class="sm-daily-hero-bottom"><span>'+tripSummary+'</span><small>'+(travel?.partial?'บางเที่ยวนับตั้งแต่โหลดเซฟเดิม':'นับเฉพาะเวลาที่อยู่ในรอบวันนี้')+'</small></div></section>'+
 panel('คุณภาพชีวิต · ประเมินทุก 06:00',[
 ['ย้ายเข้า / ออก',int(s.populationIn)+' / '+int(s.populationOut)],
 ['คะแนนรอบก่อน',int(scores.previous)+'%'],
 ...(scores.reasons||[]).filter(([k,n])=>names[k]&&Math.abs(n)>=.05).map(([k,n])=>[names[k],(n>0?'+':'')+fraction(n)])
 ])+'<button type="button" class="action" id="homeMoodMap">แผนที่ความสุข · เขียว ดี / เหลือง ปานกลาง / แดง ต่ำ</button>'+
 '<div class="game-recap-loot">'+[['🚗',int(travel?.count),'เที่ยวรวม'],['🏁',int(travel?.completed),'จบเที่ยว'],['🛣️',int(travel?.active),'ระหว่างทาง'],['↩',int(travel?.cancelled),'ยกเลิก']].map(([icon,value,label])=>'<div><span aria-hidden="true">'+icon+'</span><strong>'+value+'</strong><small>'+label+'</small></div>').join('')+'</div>'+
 '<div class="game-recap-wallet"><span>🪙 เหรียญเมือง · '+financialHeadline+'</span><strong>'+netValue+'</strong><small>'+financialExplanation+'</small></div>'+
 '<div class="mission-grid daily-report-highlights sm-daily-finance-grid">'+[
 ['income','รายรับรวม','+'+money(revenue),'ภาษีประชาชนและธุรกิจที่ปิดบัญชีแล้ว'],
 ['expense','รายจ่ายรวม','−'+money(expense),'ค่าดูแลและรายจ่ายที่บันทึกแล้ว'],
 ['balance','เงินคงเหลือ',money(endingMoney),'ยอดเงินปัจจุบัน']
 ].map(([tone,title,value,note])=>'<div class="mission-card sm-daily-finance sm-daily-finance-'+tone+'"><small>'+title+'</small><strong>'+value+'</strong><span>'+note+'</span></div>').join('')+'</div>'+
 '<div class="sm-daily-dashboard-stats">'+
 '<section class="sm-daily-mini"><div class="sm-daily-mini-top"><span>⏱ เวลาเดินทางรวม</span><strong>'+minutes(travel?.minutes)+'</strong></div><b>เที่ยวที่นานที่สุด</b><small>'+(slow?'#'+int(slow.cityId??slow.agent)+' · '+(slow.partial?'≥ ':'')+minutes(slow.minutes):'N/A')+'</small></section>'+
 '<section class="sm-daily-mini"><div class="sm-daily-mini-top"><span>🚗 ภาพรวมจราจร</span><strong>'+int(s.peakWaiting)+' คัน</strong></div><div class="sm-daily-traffic-caption">จำนวนรถรอสูงสุด</div><b>'+trafficHeadline+'</b><small>'+trafficInsight+'</small></section></div>'+
 '<details class="sm-daily-details"><summary><span>📚 เปิดสมุดเมืองฉบับเต็ม</span><small>ผู้คน · เส้นทาง · เหรียญเมือง</small></summary>'+
 '<div class="daily-report-sections">'+
 panel('👥 ประชากรและนักท่องเที่ยว',[['ย้ายเข้าใหม่',int(s.populationIn)+' คน'],['ย้ายออก / ถูกนำออก',int(s.populationOut)+' คน'],['นักท่องเที่ยวเข้าเมือง',int(s.touristsIn)+' คน'],['นักท่องเที่ยวออกเมือง',int(s.touristsOut)+' คน'],...snapshotRows.slice(0,7),['จำนวนประชากรสูงสุด',int(s.peakPopulation)+' คน']])+
 panel('🚗 เวลาเดินทาง',[['รวมในรอบวันนี้',minutes(travel?.minutes)],['เที่ยวที่นำมาคิด',int(travel?.count)],['จบแล้ว / ค้าง / ยกเลิก',[travel?.completed,travel?.active,travel?.cancelled].map(int).join(' / ')],...tripRows,['เที่ยวที่นานที่สุด',slow?'#'+int(slow.cityId??slow.agent)+' · '+(slow.partial?'≥ ':'')+minutes(slow.minutes):'N/A'],['เฉพาะส่วนของเที่ยวนี้ในรอบวัน',minutes(slow?.overlap)],['รถมากที่สุดระหว่างวัน',int(s.peakCars)+' คัน'],['รถรอคิวสูงสุด',int(s.peakWaiting)+' คัน']])+
 panel('💰 การเงินและการก่อสร้าง',[['เงินต้นวัน',money(s.openingMoney)],['รายได้ภาษีที่ปิดบัญชี',money(s.taxRevenue)],['รายได้ธุรกิจที่ปิดบัญชี',money(s.businessRevenue)],['ค่าดูแลเมือง',money(s.maintenanceCost)],...(s.skipDayFee?[['ค่าข้ามวันในอดีต',money(s.skipDayFee)]]:[]),['ก่อสร้างถนน',money(s.roadCost)],['สร้างอาคาร',money(s.buildingCost)],['ถนนเพิ่ม / ปรับปรุง',int(s.roadsBuilt)+' บล็อก'],['อาคารสร้างใหม่',int(s.buildingsBuilt)+' แห่ง'],['อาคารรื้อถอน',int(s.buildingsRemoved)+' แห่ง'],['ยอดเงินสุทธิเปลี่ยน',moneySigned(financeDelta)],['เงินคงเหลือ',money(isPrevious?s.endingMoney:state.money)]])+
 panel('🏙️ โครงสร้างเมืองและสภาพการจราจร',snapshotRows.slice(12))+
 '</div></details><details class="panel-help report-reading"><summary>วิธีอ่านรายงาน</summary><p>รายงานแสดงวันนี้และวันล่าสุด · ยอดรวมจากการปิดบัญชีทุกต้นชั่วโมง · — หมายถึงข้อมูลที่ยังไม่ได้เชื่อมจากเครื่องยนต์ หรือไม่มีในเซฟเดิม</p><p>นำเวลาบนทางของทุกเที่ยวในรอบ 06:00–06:00 มารวมกัน แล้วหารด้วยจำนวนเที่ยวที่ใช้เวลาในรอบนั้น รวมเที่ยวค้างและเที่ยวที่ยกเลิก หากไม่มีเที่ยวจะแสดง N/A</p></details></div>';
}

 function renderSimple(title,entries,footer=''){modal('<h2>'+escapeSaveText(title)+'</h2><div class="daily-report-rows">'+entries.map(([k,v])=>'<div><span>'+escapeSaveText(k)+'</span><strong>'+escapeSaveText(v??'—')+'</strong></div>').join('')+'</div>'+footer+'<div class="actions"><button type="button" class="primary" id="panelClose">กลับไปเล่น</button></div>');$('panelClose').onclick=closeModal;}
 function show(key,id=null){if(!ready())return;pendingPerson=null;if(key==='signals'&&$('dialog').open)closeModal();if(key==='mayor'){mayorUI.open('issues');return;}mayorUI.close();hideCitizenDashboard();hideTouristDashboard();$('inspector').classList.add('hidden');tab=key;focusId=id;activeModal=key;send({type:'summary'});renderPanel();}
 function openAISignalUpgrade(i){const j=data?.signals?.find(x=>x.id===i);if(!j||j.smart)return;const afford=(data?.money||0)>=1000000,free=(data?.ai||0)>0;activeModal='ai-checkout';
 modal('<div class="ai-checkout-v2"><header><div class="ai-checkout-icon">✦</div><small>SMCITY · ควบคุมจราจร AI</small><h2>อัปเกรดทางแยก AI</h2><p>ระบบควบคุมสัญญาณจราจรอัจฉริยะ</p></header>'+
 '<div class="ai-checkout-info"><span>แยกที่เลือก</span><strong>ติดตั้งระบบ AI 1 แยก</strong></div>'+
 '<div class="ai-checkout-info"><span>ราคาติดตั้ง</span><strong>'+money(1000000)+'</strong></div>'+
 '<div class="ai-checkout-balance"><span>งบประมาณหลังซื้อ</span> <strong>'+money((data?.money||0)-1000000)+'</strong></div>'+ 
 '<div class="ai-checkout-balance"><span>โควต้า AI คงเหลือ</span> <strong>'+fmt((data?.ai||0))+' <span>จุด</span></strong></div>'+
 '<div class="ai-checkout-actions"><button type="button" id="cancelDialog">ยกเลิก</button>'+ 
 (free?'<button type="button" id="confirmAiCredit" class="primary">ใช้โควต้า AI ฟรี 1 จุด</button>':'')+
 '<button type="button" id="confirmDialog" class="primary" '+(afford?'':'disabled')+'>ยืนยันการติดตั้ง</button></div>'+
 (!afford?'<p class="ai-checkout-warning">งบประมาณไม่เพียงพอค่ะ</p>':'')+'</div>');
 $('dialog').classList.add('ai-upgrade-center');window.SMCityLanguage?.refresh($('dialogContent'));$('cancelDialog').onclick=()=>{closeModal();if(tab==='signals'&&!$('inspector').classList.contains('hidden'))activeModal='signals';};let submitted=false;const submit=payment=>{if(submitted)return;submitted=true;closeModal();const deck=$('buildDock')?.closest('.control-deck');if(deck)deck.hidden=false;activeModal='signals';send({type:'cityAction',op:'signal',id:i,payment});};if(free)$('confirmAiCredit').onclick=()=>submit('credit');$('confirmDialog').onclick=()=>submit('cash');}
 function renderPanel(){if(!data)return;const d=data,m=d.current||{},perf=d.performance||{};
 if(activeModal==='vehicles'){openVehicleUpgrade();return;}
 if(tab==='tasks'){modal('<nav class="mission-tabs"><button class="action" data-report="current">วันนี้</button><button class="action" data-report="previous">เมื่อวาน</button><button class="action" data-report="history">ประวัติ</button></nav>'+missionReportMarkup(reportDay));$('dialogContent').onclick=e=>{const b=e.target.closest('[data-report]');if(b){reportDay=b.dataset.report;renderPanel();}};return;}
 if(tab==='budget'){
  const en=document.documentElement.lang==='en',tr=(th,eng)=>en?eng:th;
  const delta=Number.isFinite(m.openingMoney)?d.money-m.openingMoney:null;
  const amount=n=>Number.isFinite(n)?(n<0?'−':'')+'฿'+Math.abs(n).toLocaleString('en-US',{maximumFractionDigits:2}):'—';
  nativeInspector('money','฿',tr('การคลังเมือง','City finances'),tr('งบประมาณ','Budget'),
   row(tr('เงินคงเหลือ','Cash'),money(d.money))+row(tr('เปลี่ยนแปลงตั้งแต่ 06:00 น.','Since 06:00'),delta==null?'—':(delta>=0?'+':'')+amount(delta))+
   row(tr('เวลาเฉลี่ยวันนี้','Average travel today'),minutes(d.travel?.average))+
   row(tr('ตัวคูณภาษีประชาชน','Resident tax multiplier'),Math.floor(d.happiness)+'% → ×'+d.taxMultiplier.toFixed(1))+
   row(tr('ภาษีประชาชน /hr','Resident tax /hr'),amount(d.tax))+
   row(tr('ภาษีธุรกิจสะสมชั่วโมงนี้','Business tax this hour'),amount(d.business))+
   (d.utilityWaiver?row(tr('ยกเว้นค่าดูแล วันที่ 1–2 /hr','Utility waiver (days 1–2) /hr'),amount(d.utilityWaiver)):'')+
   row(tr('ค่าดูแลทั้งหมด /hr','Upkeep /hr'),amount(d.maintenance))+
   row(tr('สุทธิ /hr','Net /hr'),amount(d.net))+
   (d.utilityWaiver?row(tr('สุทธิเมื่อหมดช่วงยกเว้น /hr','After waiver /hr'),amount(d.net-d.utilityWaiver)):'')+
   row(tr('คาดว่าจะรับหรือจ่ายตอน ','Estimated at ')+clock(d.nextHour),amount(d.nextNet))+
   (d.lastHour?row(tr('รอบล่าสุด ','Last settlement ')+clock(d.lastHour.at),amount(d.lastHour.net)):'')+
   row(tr('สุทธิที่ลงบัญชีตั้งแต่ 06:00','Operating net since 06:00'),amount(m.net)));
  return;
 }
 if(tab==='signals'){
 const list=d.signals||[],j=list.find(j=>j.id===focusId),defaults=d.signalDefaults||{eastWest:8,northSouth:8};
 const inputs=(v,prefix)=>`<div class="signal-times"><label for="${prefix}EW">ทิศแนวนอน <span><input class="signal-minutes" id="${prefix}EW" type="number" inputmode="numeric" min="5" max="240" step="1" value="${v.eastWest}"> นาที</span></label><label for="${prefix}NS">ทิศแนวตั้ง <span><input class="signal-minutes" id="${prefix}NS" type="number" inputmode="numeric" min="5" max="240" step="1" value="${v.northSouth}"> นาที</span></label></div>`;
 let body;
 if(!j){body=`<section class="game-signal-network"><span aria-hidden="true">🚦</span><div><small>ศูนย์ควบคุมเมือง</small><strong>${list.length} แยกพร้อมดูแล</strong><p>ตั้งจังหวะไฟให้เมืองเดินทางลื่นไหล</p></div></section><section class="signal-control"><h3>เวลาเขียวต่อทิศ · ทุกเลนออกพร้อมกัน</h3>${inputs(defaults,'signalDefault')}<p class="signal-note">ทีละทิศและทุกเลนพร้อมกัน · ระบบควบคุมช่วงไฟเหลืองและไฟแดงทุกทิศโดยอัตโนมัติ</p>${action('บันทึกเป็นค่าเริ่มต้นสำหรับแยกใหม่','signal-defaults-save')}${action('ใช้เวลานี้กับทุกแยกในเมือง','signal-defaults-apply')}${action('คืนค่าแนะนำทุกแยก (ทิศละ 6 นาที)','signal-defaults-reset')}<p class="signal-note">คลิกแยกบนแผนที่เพื่อปรับทีละจุด · โควต้า AI ${fmt(d.ai)}</p></section><section class="signal-control"><h3>เลือกทางแยก</h3>${list.length?list.map(s=>action('แยก #'+s.id+(s.smart?' · AI ✓':' · ติดตั้ง AI'),'signal-open',s.id)).join(''):'<p class="signal-note">ยังไม่มีทางแยกที่รองรับ AI</p>'}</section>`;}
 else{const manual=j.mode==='manual',smart=j.smart,active=j.approaches[j.currentGroup],next=(j.currentGroup+1)%j.approaches.length;
 const rows=j.approaches.map((a,n)=>`<div class="signal-direction" data-slot="${n}" data-light="${a.light}"><span class="signal-lamp ${a.light}" aria-hidden="true"><i></i><i></i><i></i></span><span class="signal-arrow" aria-hidden="true">${a.axis==='northSouth'?'↕':'↔'}</span><span>ทิศทาง ${a.index}</span><b>${{green:'เขียว',yellow:'เหลือง',red:'แดง'}[a.light]} · รอ ${a.queue}</b></div>`).join('');
 body=`<section class="signal-control game-signal-console" data-node="${j.id}"><h3>🚦 ห้องควบคุมแยก</h3><div class="signal-current"><span class="signal-mode">${smart?'✦ AI อัจฉริยะ':manual?'ควบคุมเอง':'อัตโนมัติ'}</span><strong>${active?.light==='green'?'ทิศทาง '+active.index:active?.light==='yellow'?'ไฟเหลือง · ทิศทาง '+active.index:'แดงทุกทิศ'}</strong><small>${manual?'รอสั่งสลับไฟ':smart?'AI เลือกจังหวะไฟ':'ไฟเขียว '+j.green+' นาที'}</small></div><div class="signal-approaches">${rows}</div><details class="inspect-section signal-settings"><summary>${smart?'เวลาไฟเดิม':'ตั้งเวลาและควบคุมไฟ'}</summary><div class="inspect-section-body">${inputs(j.setting,'signal')}<p class="signal-note">เปิดเขียวทีละทิศ ทุกเลนออกพร้อมกัน · ระบบควบคุมช่วงไฟเหลืองและไฟแดงทุกทิศโดยอัตโนมัติ</p>${smart?'':action('บันทึกเวลาไฟแยกนี้','signal-save',j.id)}</div></details>${smart?'<p class="signal-note">AI เลือกฝั่งที่มีรถรอ</p>':action('✦ อัปเกรดทางแยก AI','signal-cash',j.id)}${smart?action('ถอด AI · คืนโควต้า 1 จุด','signal-refund',j.id):manual?'<div class="signal-manual">'+action('สลับไปทิศทาง '+(next+1),'signal-switch',j.id)+action('กลับสู่ระบบอัตโนมัติ','signal-auto',j.id)+'</div>':action('ควบคุมไฟเอง','signal-manual',j.id)}${action('ตั้งค่าไฟจราจรทั้งเมือง','signal-global',j.id)}</section>`;}
 nativeInspector('signals','🚦','ระบบไฟจราจรทั้งเมือง',j?'ห้องควบคุมแยก':'🚦 ตั้งค่าไฟทุกแยก',body,e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action.replace('signal-',''),id=Number(b.dataset.value);if(a==='global'){show('signals');return;}if(a==='open'){show('signals',id);return;}if(a==='refund'){confirmAction('ถอด AI จากทางแยกนี้?','คืนโควต้า AI 1 จุด เพื่อติดตั้งที่แยกอื่นฟรี · แยกเดิมกลับไปใช้ไฟอัตโนมัติ · ไม่คืนเงินสด',()=>{activeModal='signals';send({type:'cityAction',op:'signal',id,payment:'refund'});});return;}if(a==='credit'||a==='cash'){openAISignalUpgrade(id);return;}const prefix=a.startsWith('defaults-')?'signalDefault':'signal';send({type:'cityAction',op:'signal-control',action:a,id,eastWest:Number($(prefix+'EW')?.value),northSouth:Number($(prefix+'NS')?.value)});});return;}

 if(tab==='level'){const l={level:d.level,pending:{length:d.gifts},peakPopulation:d.peak,next:d.level*20};const has=l.pending.length>0;modal('<div class="sm-level-reward"><div class="sm-level-kicker">SMCITY · เลเวลเมือง '+l.level+'</div><div class="sm-level-shine" aria-hidden="true">✦</div><div class="sm-level-chest" aria-hidden="true">🎁</div><h2>'+(has?'กล่องสุ่มรางวัลเมือง':'เลเวลเมือง '+l.level)+'</h2><p>'+(has?'คุณปลดล็อกกล่องแล้ว กดเปิดเพื่อรับ 1 จาก 3 รางวัล':'เมื่อประชากรสูงสุดเพิ่มครบทุก 20 คน เมืองจะขึ้นเลเวลทันที')+'</p><div class="sm-level-reward-foot"><span>ประชากรสูงสุด '+fmt(l.peakPopulation)+' / '+fmt(l.next)+' คน</span><span>อีก '+fmt(Math.max(0,l.next-l.peakPopulation))+' คนถึงเลเวลถัดไป</span></div><div class="sm-level-reward-list"><span>฿ เงิน 1 ล้าน</span><span>🏎️ รถ F1 ทั้ง 4 แบบ</span><span>✦ แยก AI +1 โควต้า</span></div><small class="sm-level-odds">โอกาสออกรางวัลแต่ละประเภทเท่ากัน · 1 กล่องต่อ 1 เลเวล</small><div class="sm-level-actions">'+(has?'<button id="cityCrateOpen" class="primary">เปิดกล่อง ('+l.pending.length+' กล่อง) ✨</button>':'')+'<button id="cityCrateClose">กลับไปเล่น</button></div></div>');if(has)$('cityCrateOpen').onclick=()=>send({type:'cityAction',op:'claim',remaining:d.gifts});$('cityCrateClose').onclick=closeModal;return;}

 }
 function refreshTools(){const key=[tool,category,openBuildingKind,openLandscapeGroup,JSON.stringify(data?.quota||{}),data?.freeTower].join('|');if(key!==lastToolKey){lastToolKey=key;renderTools();}}
 function update(d,receipt){if(!d)return;const old=data;data={...data,...d};mayorUI.update(data,!!d.categories);hud?.summary(data);
 if(activeModal==='happiness'&&$('dialog').open&&old?.current?.day!==data.current?.day)openHappiness();
 state.money=d.money;state.time=d.now;state.vehicleTechLevels=data.vehicles||state.vehicleTechLevels;const m=d.current||{};const set=(id,value)=>{const e=$(id);if(!e)return;const lang=window.SMCityLanguage;if(lang?.setSourceText)lang.setSourceText(e,value);else if(e.textContent!==String(value))e.textContent=value;};set('money',money(d.money));set('population',fmt(d.pop));set('tourists',fmt(d.visitors));set('cityLevelValue',d.level);set('cityLevelProgress','เพิ่มประชาชนอีก '+Math.max(0,d.level*20-d.pop)+' คน');set('cityLevelNext','เลเวล '+(d.level+1));set('cityLevelCompact','อีก '+Math.max(0,d.level*20-d.pop)+' คน');set('cityCrateBadge','🎁 '+d.gifts);set('cityAiQuotaValue',d.ai);set('travelTotalCount',fmt(d.travel?.count??0));set('travelActiveCount',fmt(d.travel?.active??0));set('missionMoodValue',Number.isFinite(d.travel?.average)?fmt(d.travel.average)+' นาที':'N/A');set('travelTax','ภาษีประชาชน ×'+d.taxMultiplier.toFixed(1));set('advisorOverview','ประชาชน '+fmt(d.pop)+' คน · งาน '+fmt(d.jobs)+' ตำแหน่ง');set('advisorHeadline',d.unemployed?'ประชาชนต้องการงาน':'มาดูเมืองของเรากันค่ะ');const delta=Number.isFinite(m.openingMoney)?d.money-m.openingMoney:null;set('moneyDelta',delta==null?'วันนี้ —':'วันนี้ '+(delta>=0?'+':'−')+money(Math.abs(delta)));set('status','รถรอ '+fmt(d.waiting||0)+' คัน');const dem=$('demand');const dh=demandRows(d.demand,cityKindIcon,k=>LIFE_VIEW_NAMES[k]||KINDS[k]?.name||k);if(dem.dataset.last!==dh){dem.dataset.last=dh;dem.innerHTML=dh;}if(activeModal==='vehicles'&&$('dialog').open){
  if(d.vehicles)openVehicleUpgrade();
  if(!d.garage&&old&&(old.pop!==d.pop||old.cars!==d.cars))send({type:'summary',garage:true});
 }else if(tab==='budget'&&activeModal==='budget'&&!$('inspector').classList.contains('hidden')&&(old?.money!==data.money||old?.net!==data.net||old?.nextHour!==data.nextHour||old?.nextNet!==data.nextNet||old?.utilityWaiver!==data.utilityWaiver||old?.current?.day!==data.current?.day)){renderPanel();
 }else if(d.opened&&((['tasks','level'].includes(activeModal)&&$('dialog').open)||(['budget','signals'].includes(activeModal)&&!$('inspector').classList.contains('hidden')))){const focused=document.activeElement;const signalEditing=activeModal==='signals'&&(Date.now()<signalPointerUntil||focused?.matches?.('input.signal-minutes')||$('inspectContent').querySelector?.('.signal-settings[open]'));if(!signalEditing)renderPanel();}if(tab==='signals'&&focusId!=null&&!$('inspector').classList.contains('hidden')&&!$('dialog').open&&Date.now()-lastRequest>1500&&!$('inspectContent').querySelector?.('.signal-settings[open]')){lastRequest=Date.now();send({type:'summary'});}if((tab==='people'||tab==='travel')&&!$(tab==='people'?'citizensDashboard':'touristsDashboard').classList.contains('hidden')&&Date.now()-lastRequest>1500){lastRequest=Date.now();send({type:'summary',life:tab});}refreshTools();}
 
 function lifeUpdate(m){records[m.life]=m.records;if(pendingPerson&&m.life===(pendingPerson.tourist?'travel':'people')){const p=pendingPerson;pendingPerson=null;if(m.records.records.some(c=>c.id===p.id))showPerson(p.id,p.tourist);else toast('ไม่พบประชาชนคนนี้ในเมืองแล้ว');return;}if(m.life==='people')renderCitizenDashboard(true);else renderTouristDashboard(true);if(activeModal==='vehicles'&&$('dialog').open)openVehicleUpgrade();}
 function inspect(info){if(!info)return;pendingPerson=null;mayorUI.close();hideCitizenDashboard();hideTouristDashboard();tab='';activeModal='';const t=CATALOG[info.key];if(!t)return;let body='',detail='';if(!t.utility)body+=row(document.documentElement.lang==='en'?'Daily demand':'ใช้ต่อวัน','⚡'+t.usage.power+' 💧'+t.usage.water+' 🗑️'+t.usage.waste);if(t.utility)body+=row('รองรับ',t.supply+(document.documentElement.lang==='en'?' units':' หน่วย'))+row('ระยะห่างจากบ้าน',t.clearance+' ช่อง')+(t.radius?row('รัศมีบริการ',t.radius+' ช่อง'):'');
 const cap=t.residents||t.beds||t.jobs||t.service||0,used=t.residents?info.occupants:t.beds?info.guests:t.jobs?info.workers:info.service;if(cap)body+='<section class="game-building-capacity"><span>'+ (t.residents?'🏡 เพื่อนบ้าน':t.beds?'🛎️ ผู้เข้าพัก':t.jobs?'👷 ทีมงาน':'✨ ผู้ใช้บริการ')+'</span><strong>'+escapeSaveText(used??'—')+' <small>/ '+cap+'</small></strong></section>';body+='<div class="inspect-overview game-building-stats">';if(t.residents)body+=row('ผู้อยู่อาศัย',info.occupants+' / '+t.residents);if(t.jobs)body+=row('พนักงาน',info.workers+' / '+t.jobs);if(t.service)body+=row('ผู้ใช้บริการ',info.service+' / '+t.service)+row('สิทธิ์ใช้บริการที่จอง',(info.serviceReserved??'—')+' / '+t.service);if(t.beds)body+=row('จองที่พัก',(info.guests??'—')+' / '+t.beds);body+=row('รถจอด',info.parked+' / '+t.parkingCapacity)+row('กำลังเดินทางมา',info.approaching+' คัน')+row('รอออก',info.departing+' คัน')+'</div>';detail=row('พื้นที่รวมลานจอด',t.plotWidth+' × '+t.plotHeight)+row(document.documentElement.lang==='en'?'Upkeep /hr':'ค่าดูแล /hr','฿'+((t.utility||t.kind==='park'?t.maint:0)/24).toLocaleString('en-US',{maximumFractionDigits:2}))+row('จองช่องจอด',info.reserved)+row('สถานะ',info.entryStatus);body+=inspectorDisclosure('สมุดอาคาร · รายละเอียดและการเดินทาง',detail,'building-info');const people=info.people.slice(0,24);if(people.length)body+=inspectorDisclosure('ประชาชน · '+people.length+' คน','<div class="inspect-list">'+people.map(c=>action(citizenName(c),'citizen',c.id)).join('')+'</div>','building-people');body+='<div class="inspect-actions">'+(retiredKind(t.kind)?'':action('ย้ายอาคาร','move-building',info.id))+action('รื้ออาคาร · ฟรี','demolish',info.id)+'</div>';nativeInspector('building',cityKindIcon(t.kind),'อาคาร #'+info.id,t.name,body,e=>{const b=e.target.closest('[data-action]');if(!b)return;const id=Number(b.dataset.value);if(b.dataset.action==='citizen'){const c=people.find(x=>x.id===id);if(c){pendingPerson={id,tourist:c.tourist};send({type:'summary',life:c.tourist?'travel':'people'});}}else if(b.dataset.action==='move-building'){api.moveBuilding?.(id);}else if(b.dataset.action==='demolish'){api.demolishBuilding?.(id);}});}
 function openSaveMenu(){pendingPerson=null;activeModal='';tab='';modal('<div class="menu-heading"><span class="menu-logo">▣</span><div><span class="eyebrow">SMCITY</span><h2>บันทึก/โหลด</h2></div></div><div class="smcity-menu-list"><button id="cloudNative"><span class="menu-symbol">☁</span><b>เซฟออนไลน์</b><span class="menu-chevron">›</span></button><button id="backupExport"><span class="menu-symbol">↓</span><b>ดาวน์โหลดเมืองปัจจุบัน</b><span class="menu-chevron">›</span></button><button id="backupImport"><span class="menu-symbol">↑</span><b>เปิดเมืองจากไฟล์สำรอง</b><span class="menu-chevron">›</span></button><input type="file" id="backupFile" accept=".gz,application/gzip" hidden><p id="backupStatus" role="status" aria-live="polite"></p></div><button class="primary menu-resume" id="menuClose">กลับไปเล่น</button>');$('cloudNative').onclick=()=>{closeModal();api.cloud()};
 const input=$('backupFile'),status=$('backupStatus'),exp=$('backupExport'),imp=$('backupImport');let busy=false;
 async function backupRun(fn){if(busy)return;busy=true;exp.disabled=imp.disabled=true;status.textContent='กำลังอ่านข้อมูลเซฟ…';try{await fn();status.textContent='ดำเนินการสำเร็จ';}catch(e){status.textContent=e.message;}finally{busy=false;exp.disabled=imp.disabled=false;}}
 exp.onclick=()=>backupRun(()=>api.exportBackup());imp.onclick=()=>{if(!busy)input.click();};input.onchange=()=>{const f=input.files?.[0];input.value='';if(f&&confirm('เปิดเมืองจากไฟล์สำรอง? เมืองที่กำลังเล่นและยังไม่บันทึกจะถูกแทนที่ เซฟเดิมไม่เปลี่ยนแปลง'))backupRun(()=>api.importBackup(f));};$('menuClose').onclick=closeModal;}
 function openNewCityDialog(){modal('<span class="eyebrow">เมืองใหม่</span><h2>เริ่มเมืองใหม่ · ภูเก็ต</h2><p>เริ่มเมืองบนเกาะภูเก็ต พร้อมถนนหลัก 8 เลนและเงิน 500,000 บาท</p><div class="actions"><button id="newCity" class="primary">เริ่มเมืองใหม่</button><button id="newCityCancel">ยกเลิก</button></div>');$('newCityCancel').onclick=closeModal;$('newCity').onclick=()=>confirmAction('เริ่มเมืองใหม่','เมืองปัจจุบันที่ยังไม่ได้บันทึกจะหายไป เซฟเดิมที่บันทึกไว้ไม่เปลี่ยนแปลง',()=>api.newCity());}
 function openGraphicsMenu(){
 const dim=api.reducedLights(),english=window.SMCityLanguage?.get()==='en';
 const button='<button type="button" data-no-localize id="reduceLights" aria-pressed="'+dim+'"><span class="menu-symbol">✧</span><span><b>'+(english?'Reduce flashing lights':'ลดไฟกะพริบ')+'</b><small>'+(english?'Steady beams and stage lights':'ให้ลำแสงและไฟเวทีสว่างคงที่')+'</small></span><span class="menu-chevron">'+(dim?'✓':'○')+'</span></button>';
 const levels=[{value:'veryHigh',label:'สูงมาก',desc:'เพิ่มระยะการแสดงรายละเอียดอาคารและต้นไม้'},{value:'medium',label:'กลาง',desc:'ปรับรายละเอียดตามระยะซูม'},{value:'low',label:'ต่ำ',desc:'ลดความละเอียดภาพและอาคาร ปิดต้นไม้ตามธรรมชาติ'}],graphicQuality=api.graphicsQuality?.()||'medium';
 modal('<div class="menu-heading"><span class="menu-logo">◈</span><div><span class="eyebrow">SMCITY</span><h2>ตั้งค่ากราฟิก</h2></div></div><div class="smcity-menu-list" role="group" aria-label="เลือกระดับกราฟิก">'+levels.map(p=>'<button type="button" data-graphics-quality="'+p.value+'" aria-pressed="'+String(graphicQuality===p.value)+'"><span class="menu-symbol">'+(graphicQuality===p.value?'●':'○')+'</span><span><b>'+p.label+'</b><small>'+p.desc+'</small></span><span class="menu-chevron">'+(graphicQuality===p.value?'✓':'›')+'</span></button>').join('')+button+'</div><button type="button" class="primary menu-resume" id="graphicsBack">กลับเมนูหลัก</button>');
 $('reduceLights').onclick=()=>{api.setReducedLights(!dim);openGraphicsMenu()};
 $('graphicsBack').onclick=openMainMenu;for(const b of document.querySelectorAll('[data-graphics-quality]'))b.onclick=()=>{if(api.setGraphicsQuality?.(b.dataset.graphicsQuality))openGraphicsMenu();};
 }
 function openMapMenu(){
 modal('<div class="menu-heading"><h2>เครื่องมือแผนที่</h2></div><div class="smcity-menu-list"><button id="mapLand">ซื้อที่ดิน · ฿200,000/แผ่น</button><button id="mapGrid">เปิด/ปิดกริด</button><button id="mapFit">ดูทั้งเกาะ</button></div><button class="primary menu-resume" id="mapBack">กลับเมนูหลัก</button>');
 $('mapLand').onclick=()=>{closeModal();api.land();};$('mapGrid').onclick=()=>{closeModal();api.grid();};$('mapFit').onclick=()=>{closeModal();api.fit();};$('mapBack').onclick=openMainMenu;
 }
 function openMainMenu(){pendingPerson=null;activeModal='';tab='';mayorUI.close();hideCitizenDashboard();hideTouristDashboard();$('inspector').classList.add('hidden');
 modal('<div class="menu-heading"><span class="menu-logo">S</span><div><span class="eyebrow">SMCITY</span><h2>เมนูหลัก</h2></div></div><div class="smcity-menu-list" role="group" aria-label="เมนูหลัก"><button type="button" id="lessonMenu"><span class="menu-symbol">▷</span><b>สอนเล่น</b></button><button type="button" id="newCityMenu"><span class="menu-symbol">＋</span><span><b>เริ่มเมืองใหม่</b></span><span class="menu-chevron">›</span></button><button type="button" id="saveMenu"><span class="menu-symbol">▣</span><span><b>บันทึก/โหลด</b></span><span class="menu-chevron">›</span></button><button type="button" id="accountMenu"><span class="menu-symbol">♙</span><span><b>บัญชีผู้ใช้</b></span><span class="menu-chevron">›</span></button><button type="button" id="languageMenu"><span class="menu-symbol">🌐</span><span><b>ภาษา / Language</b><small>เปลี่ยนภาษาโดยไม่โหลดเซฟใหม่</small></span><span class="menu-chevron">›</span></button><button type="button" id="mapToolsMenu"><span class="menu-symbol">▧</span><b>เครื่องมือแผนที่</b><span class="menu-chevron">›</span></button><button type="button" id="soundMenu" data-no-localize><span class="menu-symbol"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q6 7 0 14"/></svg></span><b>'+(document.documentElement.lang==='en'?'Sound':'ปรับเสียง')+'</b><span class="menu-chevron">›</span></button><button type="button" id="graphicsMenu"><span class="menu-symbol">◈</span><span><b>ตั้งค่ากราฟิก</b></span><span class="menu-chevron">›</span></button></div><button type="button" class="primary menu-resume" id="menuClose">กลับไปเล่น</button>');
 $('menuClose').onclick=closeModal;$('lessonMenu').onclick=()=>{closeModal();startTutorial();};$('accountMenu').onclick=()=>{closeModal();api.account();};$('soundMenu').onclick=()=>{closeModal();hud.sound();};$('graphicsMenu').onclick=openGraphicsMenu;$('mapToolsMenu').onclick=openMapMenu;$('languageMenu').onclick=()=>{closeModal();window.SMCityLanguage?.choose()};$('saveMenu').onclick=openSaveMenu;$('newCityMenu').onclick=openNewCityDialog;
 }

 function openHappiness(){
  if(!data)return;
  activeModal='happiness';tab='';
  modal(happinessPanel(data,document.documentElement.lang==='en'));
  $('moodReport').onclick=()=>{closeModal();$('missionMoodCollector').click();};
 }
 function connect(a){api=a;$('handTool').onclick=deselect;$('inspectContent').addEventListener('pointerdown',()=>{if(tab==='signals')signalPointerUntil=Date.now()+1000;});mayorUI.connect();
 hud=mountHud({choose,deselect,openHappiness,openCategory(next,kind){
  category=next;openBuildingKind=kind;renderTools();
  document.querySelector('#subcategories .active')?.scrollIntoView({inline:'nearest',block:'nearest'});
 }});
 $('dialog').addEventListener('click',e=>{if(e.target.closest('#homeMoodMap')){closeModal();window.dispatchEvent(new Event('home-mood-map'));}});
 renderTools();$('subcategories').onclick=e=>{const b=e.target.closest('[data-category]');if(!b)return;
 if(category!==b.dataset.category&&tool!=='hand'){api.select('hand');tool='hand';}
 category=b.dataset.category;closeBuildingVariants();renderTools();
 $('subcategories').querySelector('.active')?.scrollIntoView({inline:'nearest',block:'nearest'});};$('tools').onclick=e=>{const b=e.target.closest('[data-tool],[data-build-kind],[data-landscape-group]');if(!b)return;if((b.dataset.buildKind||b.dataset.landscapeGroup)&&tool!=='hand'){api.select('hand');tool='hand';}if(b.dataset.buildKind){openBuildingKind=openBuildingKind===b.dataset.buildKind?null:b.dataset.buildKind;renderTools();}else if(b.dataset.landscapeGroup){openLandscapeGroup=openLandscapeGroup===b.dataset.landscapeGroup?null:b.dataset.landscapeGroup;renderTools();}else choose(b.dataset.tool);};$('buildVariantPopup').onclick=e=>{if(e.target.closest('[data-close-variants]'))return closeBuildingVariants();const b=e.target.closest('[data-tool]');if(b){choose(b.dataset.tool);closeBuildingVariants();}};
 $('cityQuickModes').onclick=e=>{const b=e.target.closest('[data-city-shortcut]');if(b)choose(b.dataset.cityShortcut);};$('toggleDock').onclick=()=>setDockCollapsed(!$('buildDock').classList.contains('is-collapsed'));$('closeInspector').onclick=deselect;$('closeCitizensDashboard').onclick=deselect;$('closeTouristsDashboard').onclick=deselect;$('citizenSearch').oninput=e=>{citizenSearch=e.target.value;citizenPage=0;renderCitizenDashboard(true);};$('touristSearch').oninput=e=>{touristSearch=e.target.value;touristPage=0;renderTouristDashboard(true);};$('citizenFilters').onclick=e=>{const b=e.target.closest('[data-citizen-filter]');if(b){citizenFilter=b.dataset.citizenFilter;citizenPage=0;renderCitizenDashboard(true);}};$('touristFilters').onclick=e=>{const b=e.target.closest('[data-tourist-filter]');if(b){touristFilter=b.dataset.touristFilter;touristPage=0;renderTouristDashboard(true);}};$('citizensDashboardBody').onclick=e=>{const b=e.target.closest('[data-citizen-id],[data-citizen-more],[data-citizen-jump]');if(!b)return;if(b.dataset.citizenId)showPerson(Number(b.dataset.citizenId));else if(b.dataset.citizenMore){citizenPage++;renderCitizenDashboard(true);}else{citizenFilter='issues';renderCitizenDashboard(true);}};$('touristsDashboardBody').onclick=e=>{const b=e.target.closest('[data-tourist-id],[data-tourist-more]');if(!b)return;if(b.dataset.touristId)showPerson(Number(b.dataset.touristId),true);else{touristPage++;renderTouristDashboard(true);}};for(const b of document.querySelectorAll('[data-inspect]'))b.onclick=()=>b.dataset.inspect==='money'?show('budget'):choose(b.dataset.inspect==='population'?'citizenDashboard':'touristDashboard');$('cityLevelButton').onclick=()=>show('level');$('cityAiQuotaButton').onclick=()=>{modal('<div class="sm-level-reward sm-ai-credit-info"><div class="sm-level-kicker">SMCITY · โควต้าอัปเกรด AI</div><div class="sm-level-shine" aria-hidden="true">✦</div><div class="sm-level-prize" aria-hidden="true">✦</div><h2>โควต้าแยก AI</h2><strong class="sm-level-result-value">'+fmt(data?.ai||0)+' โควต้า</strong><p>ใช้ 1 โควต้าแทนเงิน 1,000,000 บาทได้ที่ทางแยกที่ยังไม่มี AI · ถอด AI เพื่อคืนโควต้าไปติดตั้งที่แยกอื่นฟรี · โควต้าไม่หมดอายุ</p><div class="sm-level-actions"><button type="button" id="cityAiCreditClose" class="primary">เลือกแยกบนแผนที่</button></div></div>');$('cityAiCreditClose').onclick=()=>{closeModal();choose('signalManage');};};for(const id of ['missionMoodCollector','travelTotalDetails','travelActiveDetails'])if($(id))$(id).onclick=()=>{reportDay='current';show('tasks');};$('dialogCloseTop').onclick=()=>{const c=cancelModal;cancelModal=null;closeModal();c?.();};$('dialog').addEventListener('cancel',e=>{e.preventDefault();if(activeModal==='confirm')$('cancelDialog').click();else deselect();});$('dialog').addEventListener('close',()=>{if(!$('dialog').open){$('dialog').classList.remove('ai-upgrade-center');if(activeModal!=='signals')activeModal='';}});$('saveGameQuick').onclick=openSaveMenu;$('accountQuick').onclick=api.account;$('menu').onclick=openMainMenu;window.addEventListener('resize',positionBuildingVariants);}
 function startTutorial(){stopLesson?.();stopLesson=startLesson(()=>({map:api.map,tool,data}),{center:()=>api.lessonCenter?.(),focus:points=>api.lessonFocus?.(points),reward:reward=>{if(!ready()||!data)return false;send({type:'cityAction',op:'tutorial-reward',reward});return true;},onStop:()=>{stopLesson=null;}});}
 function drawTutorial(project){if(stopLesson?.draw)stopLesson.draw(project);}
 function deselect(){hud?.exit();mayorUI.close();const cancel=cancelModal;cancelModal=null;pendingPerson=null;activeModal='';if($('dialog').open)closeModal();cancel?.();hideCitizenDashboard();hideTouristDashboard();$('inspector').classList.add('hidden');tab='';focusId=null;tool='hand';closeBuildingVariants();api?.select('hand');renderTools();}
 return {resetTool(){if(!hud?.isBuild())return deselect();tool='hand';closeBuildingVariants();api.select('hand');renderTools();},
 decorationName(key){return LANDSCAPE_KINDS.find(t=>t.key===key)?.name||'ของตกแต่ง';},get buildMode(){return !!hud?.isBuild()},mapMode(mode){hud?.mapMode(mode)},get tutorialActive(){return !!stopLesson?.draw},startTutorial,drawTutorial,deselect,upgradeAI:openAISignalUpgrade,detachAI(id){const j=data?.signals?.find(x=>x.id===id);if(!j?.smart)return;confirmAction('ถอด AI จากทางแยกนี้?','คืนโควต้า AI 1 จุด · ไม่คืนเงินสด',()=>{send({type:'cityAction',op:'signal',id,payment:'refund'});});},get data(){return data},get selectedSignal(){return tab==='signals'&&!$('inspector').classList.contains('hidden')?focusId:null},get open(){return $('dialog').open},show,update,inspect,lifeUpdate,connect,refreshTools,confirm:confirmAction};
}
