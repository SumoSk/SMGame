// Optional, read-only guidance. The existing worker owns rewards and purchases.
import {lessonTarget} from './lesson-targets.js?v=r44.21';
import {edgeCurve} from '../play/roads.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.45-utilities';

const en=()=>globalThis.window?.SMCityLanguage?.get?.()==='en';
const tr=(th,english)=>en()?english:th;
const step=(kind,title,titleEn,message,messageEn,extra={})=>({kind,title,titleEn,message,messageEn,...extra});
const lot=(building,title,titleEn,message,messageEn)=>{
 const kind=building==='home_large'?'smallHome':building==='factory_starter'?'work':CATALOG[building].kind;
 return step(kind,title,titleEn,message,messageEn,{building,category:CATALOG[building].utility?'utility':'buildings'});
};
export const LESSON_STEPS=[
 step('pan','เลื่อนและซูมแผนที่','Move and zoom','ลากพื้นเกาะเพื่อเลื่อนกล้อง ลองซูมเข้าหาถนนตรงทางเข้าเมืองด้วยสองนิ้วหรือล้อเมาส์ บนคอมใช้ WASD หรือปุ่มลูกศรเลื่อน กด Shift ค้างเพื่อเร่ง และ Z/X ซูม','Drag the island to pan. Pinch or scroll to zoom in on the entrance road. On PC use WASD or arrows to pan, Shift to move faster and Z/X to zoom.'),
 step('orbit','หมุนและก้มเงยในมุมมอง 3D','Look around in 3D','ลากสองนิ้วพร้อมกัน หรือกดเมาส์ซ้ายและขวาค้างแล้วลาก ซ้ายขวาเพื่อหมุน ขึ้นลงเพื่อก้มเงย บนคอมใช้ Q/E หมุนกล้อง และ R/F ก้มเงย','Drag with two fingers or hold both mouse buttons. Move sideways to rotate and up or down to tilt. On PC use Q/E to rotate and R/F to tilt.'),
 step('road','ลากถนนยาวออกจากเมือง','Draw one long road','เลือกถนนกลางแบบอิสระ สองทาง กดดูตำแหน่ง แล้วลากจาก 1 ไป 2 ครั้งเดียว เว้นปลายถนนไว้สร้างสาธารณูปโภค','Choose Medium, Free and Two-way. Tap Locate and drag once from 1 to 2. Keep the far end for utilities.'),
 lot('power_starter','โรงไฟฟ้าที่ปลายถนน','Power at the far end','เปิดสาธารณูปโภค เลือกโรงไฟฟ้าเล็ก วางที่ปลายถนน ห้ามสร้างโรงไฟฟ้า ศูนย์ขยะ และประปาใกล้ย่านบ้าน ต้องห่างจากบ้านอย่างน้อย 13 ช่อง','Open Utilities and place a small power plant at the far end. Keep power, waste and water facilities at least 13 tiles away from homes.'),
 lot('waste_starter','ตั้งศูนย์ขยะใกล้โรงไฟฟ้า','Place a waste centre','เลือกศูนย์จัดการขยะเล็ก วางใกล้โรงไฟฟ้าในกรอบสีเหลือง เว้นระยะจากบ้านอย่างน้อย 13 ช่อง','Place the small waste centre near the power plant. Leave at least 13 tiles between it and any home.'),
 lot('water_starter','จ่ายน้ำให้ทั้งเมือง','Supply water citywide','วางประปาเล็กฝั่งเดียวกับโรงไฟฟ้า ห่างจากบ้านอย่างน้อย 13 ช่อง น้ำ ไฟฟ้า และการจัดการขยะให้บริการได้ทั่วเมือง','Place a small water plant on the same side as the power plant, at least 13 tiles from homes. Water, power and waste services cover the whole city.'),
 lot('home_starter','บ้านหลังแรก','Your first home','กลับมาฝั่งทางเข้า เลือกอาคาร → บ้าน → บ้านเริ่มต้น วางห่างสาธารณูปโภคอย่างน้อย 13 ช่อง บ้านนี้รับได้ 6 คน','Return to the entrance. Choose Buildings → Housing → Starter. Keep this 6-person home at least 13 tiles from utilities.'),
 lot('factory_starter','สร้างงานใกล้บ้าน','Create nearby jobs','วางโรงงานเริ่มต้นใกล้บ้านเพื่อเปิดงาน 6 ตำแหน่ง ยิ่งอยู่ใกล้กัน คนยิ่งเดินทางสั้นลง','Place a starter factory near the homes. It provides 6 jobs and can shorten commutes.'),
 lot('restaurant_starter','ที่กินข้าว','A place to eat','วางร้านอาหารเริ่มต้นริมถนน ให้คนในย่านนี้มีที่กินข้าว','Place a starter restaurant along the street so residents have somewhere to eat.'),
 lot('mall_starter','ที่ซื้อของ','A place to shop','วางห้างเริ่มต้นในกรอบสีเหลือง หรือเลือกที่ว่างริมถนนเองก็ได้','Place a starter mall inside the yellow outline or choose another open roadside plot.'),
 lot('park_starter','ที่พักผ่อน','A place to relax','เลือกสวนเริ่มต้นในหมวดอาคาร แล้ววางใกล้บ้านให้คนเดินทางมาพักผ่อน','Choose the starter park in Buildings and place it near the homes.'),
 lot('pub_starter','ที่สังสรรค์','A place to meet','วางผับเริ่มต้นให้คนในเมืองมีที่สังสรรค์ แล้วเตรียมขยายย่านที่พัก','Place a starter pub for social outings. Next you’ll expand the neighbourhood.'),
 lot('home_large','ขยายย่านด้วยบ้านเล็ก','Add a small home','บ้านเริ่มต้นปลดล็อกบ้านเล็ก 1 หลัง วางบ้านเล็กเพื่อเพิ่มที่พักอีก 20 คน','Each starter home unlocks one small home. Place a small home to add room for 20 more residents.'),
 step('time','กลับมาดูเมือง','Watch your city grow','กดปิดเพื่อวางเครื่องมือ แล้วลากแผนที่ได้ตามเดิม แตะนาฬิกาเพื่อเลือกความเร็ว หรือกดค้างเพื่อหยุดและเล่นต่อ','Exit Build to pan again. Tap the clock to set the speed or hold it to pause and resume.',{selector:'#hudTime'}),
 step('level','เลเวลและกล่องรางวัล','Levels and rewards','เมืองขึ้นเลเวลเมื่อประชากรแตะ 20, 40, 60 คนต่อไปเรื่อย ๆ แตะ Lv. เพื่อดูความคืบหน้าและเปิดกล่อง','Your city levels up at 20, 40, 60 residents and so on. Tap Lv. to see progress and claim rewards.',{selector:'#hudLevel'}),
 step('needs','เมืองขาดอะไร','Read the capacity strip','ดูแถบเหนือปุ่มสร้าง ตัวเลขแรกคือความจุ สีเขียวคือที่ว่าง สีแดงคือจำนวนที่ขาด กดเข้าใจแล้วเพื่อไปต่อ','Above Build, the first number is capacity. Green shows spare places and red shows a shortage. Press Got it to continue.',{selector:'#hudNeed'}),
 step('hand','เคลียร์มือ','Clear your hand','ไอคอนมือขวาสุดของแถบความจุใช้ยกเลิกเครื่องมือ ในโหมดสร้างใช้ปุ่มมือ ปิด กดเข้าใจแล้วเพื่อไปต่อ','The hand at the right of the capacity strip clears tools. In Build, use the hand Exit button. Press Got it to continue.',{selector:'#hudHand'}),
 step('status','อ่านสัญลักษณ์บนแผนที่','Read map icons','เลือก “แสดงสถานะรถ” ในเมนูบริหารเมือง แล้วซูมเข้า ดูป้ายเหนืออาคาร เช่น กระเป๋าคืองาน ส้อมกับมีดคือร้านอาหาร','In City controls, enable Show statuses and zoom in. Look for a briefcase for jobs or cutlery for dining above buildings.',{selectors:['[data-hud="toggleCarDiamonds"]','#hudCity']}),
 step('people','ติดตามชีวิตคนในเมือง','Follow a resident','ใต้ยอดประชากร + คือคนย้ายเข้า − คือคนย้ายออกใน 60 นาทีล่าสุด แตะยอดรวมเพื่อดูการเดินทางรายคน','Below the population, + and − show arrivals and departures over the last 60 game minutes. Tap the total to follow a resident.',{selector:'#hudPopulation'}),
 step('mood','ดูความสุขของชาวเมือง','Check happiness','แตะไอคอนใบหน้าเพื่อดูความสุข เทียบกับแถบความจุ แล้วเลือกแก้สิ่งที่ขาดก่อน','Tap the face to inspect happiness. Compare it with the capacity strip and address shortages first.',{selector:'#hudTrip'}),
 step('utilities','เช็กไฟ น้ำ และขยะ','Check utilities','แตะมาตรวัดเพื่อดูปริมาณที่ใช้เทียบกับที่รองรับได้ ถ้าขึ้นสีแดง ให้เพิ่มบริการด้านนั้น','Tap the meters to compare usage with capacity. Expand any service showing a shortage in red.',{selector:'#hudUtilities'}),
 step('junction','ลองใช้ไฟแดง AI','Try an AI signal','เปิดเทคโนโลยี เลือกไฟแดง AI แล้วเลือกแยกที่ยังไม่ได้ติดตั้ง ใช้สิทธิ์ฟรีจากบทสอนได้ครั้งเดียวต่อเมือง','Open Technology and choose AI signals. Select an unupgraded junction and use the one-time tutorial credit for this city.',{reward:'ai',selectors:['[data-hud="signalStore"]','#hudTraffic']}),
 step('fleet','ดูรถ F1 ทั้ง 4 แบบ','Find your four F1 cars','เปิดเทคโนโลยี เลือกรถลอยฟ้า เมืองใหม่มีรถเร็ว รถฉลาด รถลอยฟ้า และรถวาร์ปอย่างละคัน เลือกรุ่นและกลุ่มคนขับเพื่อกดติดตาม','Open Technology → Hover cars. New cities get one Speed, Smart, Hover and Warp car. Pick a model and driver group to follow a car.',{selectors:['[data-hud="vehicleUpgrade"]','#hudTraffic']}),
 step('mayor','วันแรกในฐานะนายก','Your first day as mayor','เปิดสำนักงานนายก เลือกเรื่องรอจัดการเพื่อดูปัญหาประจำวัน อ่านผลของแต่ละทางเลือกก่อนตัดสินใจ ย้อนดูบทสอนได้จากเมนูหลัก','Open the Mayor’s office → Pending. Review the consequences before choosing a response. Replay this guide from the main menu.',{selectors:['[data-hud="mayor:issues"]','#hudMayor']})
];

function mediumLength(map){
 const nodes=new Map(map.nodes.map(n=>[n.id,n]));
 let length=0;
 for(const e of map.edges)if(e.roadType==='medium'){
  length+=edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId)).length;
 }
 return length;
}
export function lessonBaseline(map,camera){
 return {map,camera};
}
export function practiceCompleted(step,base,{map,camera}){
 if(!base)return false;
 const c=base.camera;
 if(c&&camera){
  if(step.kind==='pan')return Math.hypot(c.x-camera.x,c.y-camera.y)>1||Math.abs(c.scale-camera.scale)>1;
  if(step.kind==='orbit')return !camera.topDown&&(Math.abs(c.yaw-camera.yaw)>.08||Math.abs(c.tilt-camera.tilt)>.035);
 }
 if(!map||map===base.map||!base.map)return false;
 // Cutting an existing medium road with a different road changes its IDs, not its length.
 if(step.kind==='road')return mediumLength(map)>mediumLength(base.map)+.01;
 if(step.building){
  const existing=new Set(base.map.lots.map(l=>l.id));
  return map.lots.some(l=>l.key===step.building&&!existing.has(l.id));
 }
 return false;
}
export function lessonStage(step,state){
 const {tool,camera,data}=state;
 const build=state.build??(tool==='medium'||!!CATALOG[tool]);
 const point=(selector,th,english)=>({selectors:[selector],hint:tr(th,english)});
 if(state.viewOnly)return point('#hudRestore','กลับมาแสดงเครื่องมือ','Restore controls');
 if(step.kind==='road'||step.building){
  if(!build)return point('#hudBuild','แตะสร้าง','Tap Build');
  if(step.kind==='road'){
   if(tool!=='medium')return {selectors:['#tools [data-tool="medium"]','#subcategories [data-category="roads"]'],hint:tr('ถนน → ถนนกลาง 4 เลน','Roads → Medium (4 lanes)')};
   if(state.bend)return point('#lab-road-free','เลือกอิสระเพื่อวาดทางตรง','Choose Free for a straight street');
   if(state.oneWay)return point('#lab-road-two','เปลี่ยนเป็นสองทาง','Switch to Two-way');
   return {world:'road',hint:tr('ลากยาวตามแนวสีเหลืองแล้วกดยืนยัน','Follow the yellow line, then confirm')};
  }
  const key=step.building,kind=CATALOG[key].kind;
  if(key==='home_large'&&data?.quota&&!data.quota[key])return {hint:tr('ต้องสร้างบ้านเริ่มต้นอีก 1 หลังเพื่อปลดล็อก หรือข้ามขั้นนี้','Build a starter home to unlock this size or skip this step.')};
  if(key==='factory_starter'&&state.map&&!state.map.lots.some(l=>CATALOG[l.key]?.kind==='home'))return {hint:tr('สร้างบ้านก่อนเพื่อแนะนำที่ตั้งโรงงานใกล้บ้าน','Build a home first for a factory suggestion nearby.')};
  if(data?.money<CATALOG[key].cost)return {hint:tr('งบยังไม่พอ รอรายได้หรือข้ามขั้นนี้','Wait for more funds or skip this step.')};
  if(tool===key)return {world:key,hint:tr('แตะกลางกรอบ แล้วกดยืนยัน','Tap the outline’s centre and confirm')};
  return {selectors:['#buildVariantPopup [data-tool="'+key+'"]','#tools [data-tool="'+key+'"]','#tools [data-build-kind="'+kind+'"]','#subcategories [data-category="'+step.category+'"]'],
   hint:CATALOG[key].utility?tr('สาธารณูปโภค → '+CATALOG[key].name,'Utilities → '+({power:'Power',water:'Water',waste:'Waste'})[kind]+' → Small'):tr('อาคาร → '+CATALOG[key].name,'Buildings → '+({home:'Home',factory:'Factory',restaurant:'Restaurant',mall:'Mall',park:'Park',pub:'Pub'})[kind]+(key==='home_large'?' → Small':' → Starter'))};
 }
 if(build)return point('#hudExit','กดปิดเพื่อวางเครื่องมือ','Tap Exit to put the tool away');
 if(step.kind==='orbit'&&camera?.topDown)return {selectors:['[data-hud="view-2d"]','#hudCity'],hint:tr('บริหารเมือง → มุมมอง 3D','City controls → 3D view')};
 if(step.kind==='status'&&state.statusOn)return {hint:tr('เปิดสถานะแล้ว ลองซูมเข้า','Statuses are on. Zoom in to see them.')};
 if(step.kind==='level'&&data){
  const left=Math.max(0,data.level*20-data.pop);
  return {selectors:['#hudLevel'],hint:data.gifts?tr('มีกล่องรางวัล '+data.gifts+' กล่อง','Rewards available · '+data.gifts):tr('อีก '+left+' คนถึงเลเวลถัดไป',left+' more residents to level up')};
 }
 if(step.kind==='junction'&&data?.tutorialRewards?.ai){
  if(!data.ai)return {hint:tr('รับสิทธิ์ไปแล้ว ไม่มีสิทธิ์ฟรีเหลือ ข้ามได้เลย','Credit already claimed. No free credits left. You can move on.')};
  if(Array.isArray(data.signals)&&!data.signals.some(s=>!s.smart))return {hint:tr('ยังไม่มีแยกที่ติดตั้งได้ เก็บสิทธิ์ไว้ใช้ภายหลัง','No eligible junction yet. Keep the credit for later.')};
 }
 return {selectors:step.selectors||(step.selector?[step.selector]:[]),hint:''};
}

let active=null;
export function startLesson(read,options={}){
 active?.();
 const box=document.createElement('aside');box.id='cityLesson';box.dataset.noLocalize='';box.setAttribute('aria-label','สอนเล่น');
 box.innerHTML='<div class="lesson-head"><span class="lesson-step"></span><strong class="lesson-kicker">คู่มือเริ่มต้น</strong><button type="button" class="lesson-minimize" aria-expanded="true" aria-label="ย่อคำแนะนำ">−</button><button type="button" class="lesson-exit">ข้ามบทสอน</button></div><div class="lesson-progress"><i></i></div><div class="lesson-content"><strong class="lesson-title"></strong><div role="status" aria-live="polite"></div><small class="lesson-practice"></small><div class="lesson-actions"><button type="button" class="lesson-prev" aria-label="ย้อนกลับหนึ่งขั้น">ย้อนกลับ</button><button type="button" class="lesson-skip">ข้ามขั้น</button><button type="button" class="lesson-locate" hidden>ดูตำแหน่ง</button><button type="button" class="lesson-next">ต่อไป</button></div></div>';
 const overlay=document.createElement('div');overlay.id='lessonMarkers';overlay.setAttribute('aria-hidden','true');
 overlay.innerHTML='<div class="lesson-ui-pointer" hidden><i></i></div><svg class="lesson-world-shape" width="100%" height="100%" aria-hidden="true"><polygon/><polyline/></svg><div class="lesson-world-point" hidden><span>1</span><i></i></div><div class="lesson-world-point" hidden><span>2</span><i></i></div>';
 document.body.append(box,overlay);
 const next=box.querySelector('.lesson-next'),prev=box.querySelector('.lesson-prev'),skip=box.querySelector('.lesson-skip'),locate=box.querySelector('.lesson-locate'),ui=overlay.querySelector('.lesson-ui-pointer'),dots=[...overlay.querySelectorAll('.lesson-world-point')],polygon=overlay.querySelector('polygon'),line=overlay.querySelector('polyline');
 const rewardSent=new Set();
 const completed=new Set();
 let index=0,baseline,highlighted=null,timer,closed=false,completedAt=0,world=null,cache=null,smartBefore=null,inlineHint=null,compactForMap=false,reviewing=false;
 const set=(selector,text)=>{const el=box.querySelector(selector);if(el.textContent!==text)el.textContent=text;};
 const compact=()=>box.classList.contains('lesson-collapsed');
 function collapse(value){
  box.classList.toggle('lesson-collapsed',value);
  const b=box.querySelector('.lesson-minimize');
  b.textContent=value?'+':'−';
  b.setAttribute('aria-expanded',String(!value));
  if(value)clearMarks();
 }
 function mark(el){
  if(highlighted===el)return;
  highlighted?.classList.remove('lesson-focus');
  highlighted=el;
  highlighted?.classList.add('lesson-focus');
 }
 function clearWorld(){
  dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');
 }
 function clearMarks(){
  mark(null);inlineHint?.remove();inlineHint=null;ui.hidden=true;clearWorld();
 }
 function visible(el){if(!el||el.closest('[hidden]'))return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&getComputedStyle(el).visibility!=='hidden';}
 function modalOpen(){return !!document.querySelector('dialog[open]')||document.getElementById('cityLevelCelebration')?.hidden===false;}
 function stop(){if(closed)return;closed=true;clearInterval(timer);document.removeEventListener('click',onCapacityClick,true);clearMarks();box.remove();overlay.remove();stop.draw=null;stop.roadPoints=null;options.onStop?.();if(active===stop)active=null;}
 function move(to,review=false){
  if(to>=LESSON_STEPS.length){stop();return;}
  const target=Math.max(0,to);
  reviewing=!!review&&completed.has(target);
  index=target;
  const state=read();
  baseline=lessonBaseline(state.map,state.camera);
  completedAt=0;smartBefore=null;cache=null;world=null;clearMarks();
  if(compactForMap){collapse(false);compactForMap=false;}
  update();
 }
 function draw(project){
  if(closed)return;
  if(!world||(compact()&&!compactForMap)||modalOpen())return;
  const valid=p=>p&&p.depth>0&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  const points=world.points.map(project),onScreen=p=>valid(p)&&p.x>=18&&p.x<=innerWidth-18&&p.y>=30&&p.y<=innerHeight-30;
  dots.forEach((d,i)=>{const p=points[i];d.hidden=!onScreen(p);if(!d.hidden){d.style.transform=`translate(${p.x}px,${p.y}px)`;d.querySelector('span').hidden=points.length===1;}});
  line.setAttribute('points',points.length>1&&points.every(valid)?points.map(p=>`${p.x},${p.y}`).join(' '):'');
  const ps=world.corners?.map(project)||[];
  polygon.setAttribute('points',ps.length&&ps.every(valid)?ps.map(p=>`${p.x},${p.y}`).join(' '):'');
 }
 function plan(kind,{map,data}){
  if(!kind||!data?.opened){if(world)clearWorld();world=null;cache=null;return;}
  // Wait for a topology, land, quota or affordability change instead of
  // running the planners again on every worker balance update.
  const funds=kind==='road'?Math.min(31,Math.floor(data.money/150)):Number(data.money>=CATALOG[kind].cost);
  const signature=[kind,data.opened.size,funds,data.quota?.[kind]].join('/');
  if(cache?.map===map&&cache.signature===signature)return;
  cache={map,signature};clearWorld();
  world=lessonTarget(map,data,kind,options.center?.());
 }
 function pointAt(selectors){
  let target=null;
  for(const selector of selectors||[]){
   const el=document.querySelector(selector);
   if(!el||el.closest('[hidden]')||el.disabled)continue;
   // Horizontal tool trays may put the next category outside the phone screen.
   if(el!==highlighted&&el.closest('#tools,#subcategories,#buildVariantPopup,#hudOptions')){
    el.scrollIntoView?.({inline:'nearest',block:'nearest'});
   }
   if(visible(el)){target=el;break;}
  }
  mark(target);ui.hidden=!target;
  if(!target)return;
  const r=target.getBoundingClientRect(),below=r.top<110;
  ui.classList.toggle('below',below);
  ui.style.transform='translate('+Math.max(30,Math.min(innerWidth-30,r.left+r.width/2))+'px,'+(below?r.bottom+12:r.top-12)+'px)';
 }
 function guideDialog(step,state){
  ui.hidden=true;clearWorld();
  const modal=document.querySelector('#dialog[open] #dialogContent');
  let target=null,msg='';
  if(modal){
   // Never point at a demolition, a cash purchase or an unrelated confirmation.
   if(state.modal==='confirm'&&state.pending&&(step.building||step.kind==='road')&&state.pending===(step.building||'medium')){
    target=modal.querySelector('#confirmDialog');
    msg=tr('ตรวจตำแหน่งและราคาก่อนยืนยัน','Check the location and cost before confirming.');
   }else if(step.reward==='ai'&&state.data?.ai>0){
    if(state.modal==='ai-checkout'){
     target=modal.querySelector('#confirmAiCredit');
     msg=tr('เลือกใช้ 1 สิทธิ์ ฟรี','Use one free credit.');
    }else if(state.modal==='signal-store'){
     const j=state.data.signals?.find(s=>!s.smart);
     if(j)target=modal.querySelector('[data-junction="'+j.id+'"]');
     msg=tr('เลือกแยกที่ยังไม่ได้ติดตั้ง AI','Choose a junction without AI.');
    }
   }else if(step.kind==='fleet'&&state.modal==='vehicles'){
    target=modal.querySelector('[data-f1-driver]')||modal.querySelector('[data-model][aria-pressed="true"]');
    msg=tr('เลือกรุ่นและกลุ่มที่มีคนขับ แล้วกดติดตามได้เลย ไม่ต้องซื้อเพิ่ม','Pick a model and a group with a driver, then Follow. No purchase needed.');
   }
  }
  if(!target||target.disabled){
   mark(null);inlineHint?.remove();inlineHint=null;return;
  }
  mark(target);
  if(!inlineHint?.isConnected){
   inlineHint=document.createElement('div');inlineHint.className='lesson-inline-hint';inlineHint.dataset.noLocalize='';
   modal.prepend(inlineHint);
  }
  if(inlineHint.textContent!==msg)inlineHint.textContent=msg;
 }
 function update(){
  if(closed||!box.isConnected){stop();return;}
  const step=LESSON_STEPS[index],state=read(),{data}=state;
  const stage=lessonStage(step,state);
  const dialog=modalOpen();
  const practice=step.building||step.kind==='road'||step.kind==='pan'||step.kind==='orbit';
  if(step.reward&&data){
   if(smartBefore===null&&Array.isArray(data.signals))smartBefore=data.signals.filter(j=>j.smart).length;
   if(!dialog&&!data.tutorialRewards?.[step.reward]&&!rewardSent.has(step.reward)&&options.reward?.(step.reward))rewardSent.add(step.reward);
  }
  const upgraded=step.reward&&smartBefore!==null&&data?.signals?.filter(j=>j.smart).length>smartBefore;
  if(!completed.has(index)&&(practiceCompleted(step,baseline,state)||upgraded)){
   completed.add(index);completedAt=Date.now();
  }
  if(state.map!==baseline.map&&!completed.has(index))baseline.map=state.map;
  const done=completed.has(index)&&!reviewing;
  if(completedAt&&Date.now()-completedAt>=950&&!dialog&&!state.camera?.dragging){move(index+1);return;}
  if(!dialog)plan(done?null:stage.world,state);
  const action=step.kind==='road'||step.building;
  const missing=stage.world&&!world&&!dialog;
  const tip=done?tr('✓ สำเร็จแล้ว','✓ Completed'):missing?
   (step.building?tr('พื้นที่ไม่พอ ลองต่อถนนให้ยาวขึ้น หรือเลือกที่ว่างริมถนน','Extend the street or choose another roadside plot.'):tr('ลองเลือกจุดอื่นบนถนน หรือข้ามขั้นนี้','Choose another point on the road or skip this step.')):stage.hint;
  box.setAttribute('aria-label',tr('สอนเล่น','Tutorial'));
  set('.lesson-kicker',index<2?tr('กล้อง','Camera'):action?tr('สร้างเมือง','Build'):tr('บริหารเมือง','Manage'));
  set('.lesson-step',(index+1)+' / '+LESSON_STEPS.length);
  set('.lesson-title',en()?step.titleEn:step.title);
  set('[role=status]',en()?step.messageEn:step.message);
  set('.lesson-practice',tip||'');
  set('.lesson-exit',tr('ออกจากบทสอน','Exit guide'));
  set('.lesson-prev',tr('ย้อนกลับ','Back'));
  set('.lesson-skip',tr('ข้ามขั้น','Skip step'));
  set('.lesson-locate',tr('ดูตำแหน่ง','Locate'));
  set('.lesson-next',index===LESSON_STEPS.length-1?tr('จบบทสอน','Finish'):['needs','hand'].includes(step.kind)&&!reviewing?tr('เข้าใจแล้ว →','Got it →'):tr('ต่อไป','Next'));
  skip.hidden=index===LESSON_STEPS.length-1;
  next.disabled=index<LESSON_STEPS.length-1&&practice&&!done&&!reviewing;
  box.querySelector('.lesson-minimize').setAttribute('aria-label',compact()?tr('ขยายคำแนะนำ','Expand guide'):tr('ย่อคำแนะนำ','Minimize guide'));
  box.querySelector('.lesson-progress i').style.width=(index+1)/LESSON_STEPS.length*100+'%';
  prev.disabled=index===0;locate.hidden=!world||done||dialog;
  if(done||(compact()&&!compactForMap)){clearMarks();return;}
  if(dialog){guideDialog(step,state);return;}
  inlineHint?.remove();inlineHint=null;
  pointAt(stage.selectors);
 }
 box.querySelector('.lesson-minimize').onclick=()=>{compactForMap=false;collapse(!compact());update();};
 box.querySelector('.lesson-exit').onclick=stop;
 prev.onclick=()=>move(index-1,true);
 skip.onclick=()=>move(index+1,false);
 next.onclick=()=>move(index+1,false);
 const onCapacityClick=e=>{if(LESSON_STEPS[index]?.kind==='needs'&&e.target.closest('#hudNeed [data-capacity]')){e.preventDefault();e.stopPropagation();move(index+1);}};
 document.addEventListener('click',onCapacityClick,true);
 locate.onclick=()=>{
  if(!world)return;
  options.focus?.(world.points);
  if(innerHeight<520||innerWidth<520){compactForMap=true;collapse(true);update();}
 };
 stop.roadPoints=()=>world?.points.length===2&&(!compact()||compactForMap)?world.points:null;
 stop.draw=draw;active=stop;move(0);timer=setInterval(update,180);return stop;
}
