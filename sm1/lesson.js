// Short, optional guide. The starter fleet is allocated independently of the guide.
// construction and purchases still require real player actions.
import {lessonTarget} from './lesson-targets.js?v=r26-mayor';
const home=({map})=>map?.lots?.some(b=>b.key.startsWith('home_'));
const work=({map})=>map?.lots?.some(b=>b.key.startsWith('factory_'));
const road=({map})=>map?.edges?.some(e=>e.roadType==='medium');
export const LESSON_STEPS=[
 {"title":"เลื่อนกล้อง","message":"ลากพื้นแผนที่เพื่อเลื่อนซ้ายขวาและขึ้นลง ใช้สองนิ้วถ่างหรือหุบเพื่อซูม หรือใช้ล้อเมาส์บนคอมพิวเตอร์"},
 {"title":"หมุนและก้มเงยกล้อง","message":"มือถือ: ลากสองนิ้วไปทางซ้ายขวาเพื่อหมุน และขึ้นลงเพื่อก้มเงย ในโหมด 3D คอมพิวเตอร์: กดเมาส์ซ้ายและขวาพร้อมกันแล้วลาก","selector":"#view-2d"},
 {"title":"ใช้มือเปล่า","message":"แตะสร้างเพื่อเปิดเครื่องมือ แล้วแตะยกเลิกเพื่อกลับมาเลื่อนกล้อง บนคอมพิวเตอร์ใช้คลิกขวาหรือ Esc ได้เช่นกัน","messageEn":"Tap Build to open construction tools. Tap Exit to return to the map, or right-click or press Esc on desktop.","selector":"#handTool"},
 {"title":"สร้างถนนสายแรก","message":"เลือกถนนกลาง ลากจากจุด 1 ไปจุด 2 แล้วกดยืนยัน เพื่อเชื่อมเมืองกับถนนหลัก","kind":"road","done":road},
 {"title":"สร้างถนนอีกสาย","message":"สร้างถนนกลางอีกสายตามลูกศร เพื่อให้มีพื้นที่พอสำหรับอาคารและบ้านเล็กในตอนท้าย","kind":"road","done":road},
 {"title":"สร้างบ้านเริ่มต้น","message":"เลือกบ้านเริ่มต้น วางในกรอบริมถนน แล้วกดยืนยัน รับประชาชนได้ 6 คน","kind":"home","building":"home_starter","category":"home","done":({map})=>map?.lots?.some(b=>b.key==="home_starter")},
 {"title":"สร้างโรงงานเริ่มต้น","message":"เลือกโรงงานเริ่มต้น วางข้างบ้านบนถนนสายเดียวกัน แล้วกดยืนยัน เพื่อให้ประชาชนมีงาน","kind":"work","building":"factory_starter","category":"work","done":({map})=>map?.lots?.some(b=>b.key==="factory_starter")},
 {"title":"สร้างร้านอาหารเริ่มต้น","message":"เปิดหมวดอาหารและห้าง เลือกร้านอาหารเริ่มต้น วางตามกรอบแล้วกดยืนยัน","kind":"restaurant","building":"restaurant_starter","category":"food","done":({map})=>map?.lots?.some(b=>b.key==="restaurant_starter")},
 {"title":"สร้างห้างเริ่มต้น","message":"เลือกห้างเริ่มต้นในหมวดอาหารและห้าง แล้ววางตามกรอบ เพื่อเพิ่มแหล่งซื้อสินค้า","kind":"mall","building":"mall_starter","category":"food","done":({map})=>map?.lots?.some(b=>b.key==="mall_starter")},
 {"title":"สร้างสวนเริ่มต้น","message":"เปิดหมวดพักผ่อน เลือกสวนเริ่มต้น แล้ววางตามกรอบ เพื่อให้ประชาชนมีที่พักผ่อน","kind":"park","building":"park_starter","category":"leisure","done":({map})=>map?.lots?.some(b=>b.key==="park_starter")},
 {"title":"สร้างผับเริ่มต้น","message":"เลือกผับเริ่มต้นในหมวดพักผ่อน แล้ววางตามกรอบ เพื่อเติมสถานที่สำหรับกิจกรรมยามค่ำ","kind":"pub","building":"pub_starter","category":"leisure","done":({map})=>map?.lots?.some(b=>b.key==="pub_starter")},
 {"title":"กฎประชาชน","message":"ประชาชนเริ่มที่บ้าน มี 4 รูปแบบชีวิต แต่ละคนเผื่อเวลาเดินทาง 180, 120 หรือ 90 นาที เปิดรายชื่อเพื่อดูแผนของแต่ละคน","selector":"[data-city-shortcut=\"citizenDashboard\"]"},
 {"title":"เวลาเดินทางและภาษี","message":"ทุก 06:00 เมืองจะรวมเวลาเดินทางในรอบวันแล้วหารด้วยจำนวนเที่ยว รวมรถที่ยังเดินทางอยู่ด้วย เฉลี่ย 180 นาที ได้ภาษี 150% แตะดูรายงานได้ที่แถบด้านบน","selector":"#missionMoodCollector"},
 {"title":"จัดการจราจร","message":"รับโควต้า AI ฟรี 1 จุดจากบทสอน กดสี่แยกแล้วใช้โควต้าเพื่อติดตั้ง","reward":"ai","kind":"junction","selector":"[data-city-shortcut=\"signalManage\"]"},
 {"title":"ติดตามรถ F1 ทั้ง 4 แบบ","message":"เมืองได้รับรถเร็ว รถฉลาด รถบิน และรถวาร์ปฟรีแบบละ 1 คัน ระบบจัดคนขับให้เอง เปิดโรงรถแล้วแตะติดตามเพื่อดูรถแต่ละคัน ถ้าคนขับไม่พอ รถจะรอคนย้ายเข้า","selector":"[data-city-shortcut=\"vehicleUpgrade\"]"},
 {"title":"สร้างบ้านเล็ก","message":"เลือกบ้านเล็ก วางตามกรอบแล้วกดยืนยัน บ้านนี้รองรับประชาชนเพิ่มอีก 20 คน ประชาชนจะเริ่มที่บ้านเมื่อมีช่องจอดว่าง","kind":"smallHome","building":"home_large","category":"home","done":({map})=>map?.lots?.some(b=>b.key==="home_large")},
 {"title":"เมืองเติบโต · เลเวลอัป","message":"ปล่อยเวลาเดินให้ประชาชนทยอยเข้าบ้าน เมื่อประชากรเพิ่มครบทุก 20 คน เมืองจะขึ้นเลเวลและได้กล่องรางวัล แตะแถบ LV ด้านซ้ายบนเพื่อดูเลเวลหรือเปิดกล่องรางวัล","selector":"#cityLevelButton"},
 {"title":"ดูว่าเมืองขาดอะไร","message":"สังเกตป้ายไอคอนสีแดงเหนืออาคาร เช่น 💼 งาน 🍴 ร้านอาหาร 🛍️ ห้าง 🌳 สวน 🎵 ผับ ตัวเลขติดลบคือจำนวนที่ขาด ให้สร้างอาคารประเภทนั้นเพิ่ม หากไม่เห็นป้าย ให้เปิดสถานะอีโมจิและซูมเข้า แถบเหนือปุ่มสร้างแสดงความจุ สีเขียวคือที่เหลือ สีแดงคือที่ขาด แตะไอคอนเพื่อเลือกอาคาร","messageEn":"Icons above buildings show shortages. The strip above Build shows capacity and spare places (+) or shortages (−). Tap an icon to build. Turn on statuses and zoom in if the icons are hidden.","selector":"#demand","statusIcons":true},
 {"title":"บริหารเมืองในฐานะนายก","message":"เปิดเมนูแล้วแตะนายกและภารกิจเพื่อดูสถานะและคะแนนของคุณ แล้วกดบริหารเพื่อดูงานประจำวัน ทุกวันในเกมจะมีปัญหาและงานใหม่ให้เลือกแก้ไข อ่านรายละเอียดแล้วเลือกวิธีจัดการ ไม่รับงานไม่เสียคะแนน เมื่อพร้อมแล้วก็เริ่มบริหารเมืองของคุณได้เลยค่ะ","messageEn":"Open the menu and choose Mayor & missions. Check your scores or open Tasks to review daily issues. You can skip any task without penalty.","selector":"#mayorRail [data-mayor-tab=\u0022issues\u0022]"}
];
export function practiceCompleted(step,baseline,state){
 const map=state.map;if(!map||!baseline)return false;
 if(step.kind==='road')return map.edges?.some(e=>e.roadType==='medium'&&!baseline.edges.has(edgeSignature(e)));
 if(step.building)return map.lots?.some(l=>l.key===step.building&&!baseline.lots.has(l.id));
 return false;
}
const edgeSignature=e=>[e.id,e.startNodeId,e.endNodeId,e.roadType].join(':');
export function lessonBaseline(map){return {edges:new Set((map?.edges||[]).map(edgeSignature)),lots:new Set((map?.lots||[]).map(l=>l.id))};}
export function lessonStage(step,state){
 const t=state.tool;
 if(step.kind==='road')return t==='medium'?{world:'road',hint:'ลากจากจุด 1 ไปจุด 2'}:{selectors:['#tools [data-tool="medium"]','#subcategories [data-category="roads"]'],hint:'เลือกถนนกลาง'};
 if(step.building){
  const key=step.building,k=key.split('_')[0];
  if(t===key)return {world:key,hint:'วางอาคารในกรอบที่ชี้'};
  return {selectors:[`#buildVariantPopup [data-tool="${key}"]`,`#tools [data-tool="${key}"]`,`#tools [data-build-kind="${k}"]`,`#subcategories [data-category="${step.category}"]`],hint:'เลือกอาคารตามลูกศร'};
 }
 return {world:step.kind==='junction'?'junction':null,selectors:step.kind==='junction'?['#inspectContent [data-action="signal-cash"]',step.selector]:step.statusIcons?['#toggleCarDiamonds[aria-pressed="false"]',step.selector]:step.selector?[step.selector]:[],hint:step.kind==='junction'?'เลือกสี่แยกบนแผนที่':''};
}
let active=null;
export function startLesson(read,options={}){
 active?.();
 const box=document.createElement('aside');box.id='cityLesson';box.setAttribute('aria-label','สอนเล่น');
 box.innerHTML='<div class="lesson-head"><span class="lesson-step"></span><strong class="lesson-kicker">คู่มือเริ่มต้น</strong><button type="button" class="lesson-minimize" aria-expanded="true" aria-label="ย่อคำแนะนำ">−</button><button type="button" class="lesson-exit">ข้ามบทสอน</button></div><div class="lesson-progress"><i></i></div><div class="lesson-content"><strong class="lesson-title"></strong><div role="status" aria-live="polite"></div><small class="lesson-practice"></small><div class="lesson-actions"><button type="button" class="lesson-prev">ย้อนกลับ</button><button type="button" class="lesson-locate" hidden>ดูตำแหน่ง</button><button type="button" class="lesson-next">ต่อไป</button></div></div>';
 const overlay=document.createElement('div');overlay.id='lessonMarkers';overlay.setAttribute('aria-hidden','true');
 overlay.innerHTML='<div class="lesson-ui-pointer" hidden><i></i></div><svg class="lesson-world-shape" width="100%" height="100%" aria-hidden="true"><polygon/><polyline/></svg><div class="lesson-world-point" hidden><span>1</span><i></i></div><div class="lesson-world-point" hidden><span>2</span><i></i></div>';
 document.body.append(box,overlay);
 const next=box.querySelector('.lesson-next'),prev=box.querySelector('.lesson-prev'),locate=box.querySelector('.lesson-locate'),ui=overlay.querySelector('.lesson-ui-pointer'),dots=[...overlay.querySelectorAll('.lesson-world-point')],polygon=overlay.querySelector('polygon'),line=overlay.querySelector('polyline');
 const rewardSent=new Set();
 let index=0,baseline=lessonBaseline(read().map),highlighted=null,timer,closed=false,completedAt=0,world=null,targetMap=null,targetKind=null,targetOpened=null,targetMoney=null,stage=null,creditSeen=false,smartBefore=null,inlineHint=null;
 const set=(selector,text)=>{const el=box.querySelector(selector),lang=window.SMCityLanguage;if(lang?.setSourceText){if(lang.setSourceText(el,text))lang.refresh(el);}else if(el.textContent!==text)el.textContent=text;};
 function visible(el){if(!el||el.closest('[hidden]'))return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&getComputedStyle(el).visibility!=='hidden';}
 function clearMarks(){highlighted?.classList.remove('lesson-focus');highlighted=null;inlineHint?.remove();inlineHint=null;ui.hidden=true;dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');}
 function modalOpen(){return !!document.querySelector('dialog[open]')||document.getElementById('cityLevelCelebration')?.hidden===false;}
 function stop(){if(closed)return;closed=true;clearInterval(timer);clearMarks();box.remove();overlay.remove();stop.draw=null;options.onStop?.();if(active===stop)active=null;}
 function move(to){if(to>=LESSON_STEPS.length){stop();return;}index=Math.max(0,to);baseline=lessonBaseline(read().map);completedAt=0;creditSeen=false;smartBefore=null;targetKind=null;world=null;clearMarks();update();}
 function draw(project){
  if(closed)return;
  if(!world||box.classList.contains('lesson-collapsed')||modalOpen())return;
  const valid=p=>p&&p.depth>0&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  const points=world.points.map(project),onScreen=p=>valid(p)&&p.x>=18&&p.x<=innerWidth-18&&p.y>=30&&p.y<=innerHeight-30;
  dots.forEach((d,i)=>{const p=points[i];d.hidden=!onScreen(p);if(!d.hidden){d.style.transform=`translate(${p.x}px,${p.y}px)`;d.querySelector('span').hidden=points.length===1;}});
  line.setAttribute('points',points.length>1&&points.every(valid)?points.map(p=>`${p.x},${p.y}`).join(' '):'');
  const r=world.rect,ps=r?[{x:r.x,y:r.y},{x:r.x+r.width,y:r.y},{x:r.x+r.width,y:r.y+r.height},{x:r.x,y:r.y+r.height}].map(project):[];
  polygon.setAttribute('points',ps.length&&ps.every(valid)?ps.map(p=>`${p.x},${p.y}`).join(' '):'');
 }
 function update(){
  if(closed||!box.isConnected){stop();return;}const step=LESSON_STEPS[index],state=read();if(!step)return stop();
  stage=lessonStage(step,state);
  if(step.reward&&state.data&&!state.data.tutorialRewards?.[step.reward]&&!rewardSent.has(step.reward)&&options.reward?.(step.reward))rewardSent.add(step.reward);
  if(stage.world!==targetKind||state.map!==targetMap||state.data?.opened!==targetOpened||state.data?.money!==targetMoney){
   // The worker sends new snapshots frequently. Only replan on topology, tool,
   // ownership changes or insufficient funds becoming sufficient; not each frame.
   const opened=state.data?.opened,signature=opened?[...opened].sort().join('|'):'';
   const money=state.data?.money??0,afford=[2500,4500,5000,6000,8000,12000,24000,130000].filter(n=>money>=n).length;
   if(stage.world!==targetKind||state.map!==targetMap||signature!==targetOpened||afford!==targetMoney){
    if(targetKind!==stage.world){dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');}
    targetKind=stage.world;targetMap=state.map;targetOpened=signature;targetMoney=afford;
    world=stage.world?lessonTarget(state.map,state.data,stage.world,options.center?.()):null;
   }
  }
  if(step.reward==='ai'&&state.data){if(smartBefore===null&&Array.isArray(state.data.signals))smartBefore=state.data.signals.filter(s=>s.smart).length;if(state.data.tutorialRewards?.ai&&state.data.ai>0)creditSeen=true;}
  const upgraded=step.reward==='ai'&&creditSeen&&smartBefore!==null&&Array.isArray(state.data?.signals)&&state.data.signals.filter(s=>s.smart).length>smartBefore;
  const done=practiceCompleted(step,baseline,state)||upgraded;if(done&&!completedAt)completedAt=Date.now();
  set('.lesson-step',`${index+1} / ${LESSON_STEPS.length}`);set('.lesson-title',step.title);set('[role=status]',step.reward==='ai'&&state.data?.tutorialRewards?.ai&&state.data?.ai===0?'เลือกสี่แยกเพื่อดูการตั้งค่าไฟจราจร หากใช้โควต้าบทสอนไปแล้ว สามารถข้ามขั้นตอนนี้ได้':step.messageEn&&window.SMCityLanguage?.get()==='en'?step.messageEn:step.message);
  set('.lesson-practice',done?'✓ สำเร็จแล้ว':stage.world&&!world?(stage.world==='junction'?'ยังไม่มีสี่แยก · ข้ามได้เลย':'ไม่พบจุดแนะนำ · เลือกพื้นที่ที่สร้างได้'):(stage.hint||''));set('.lesson-next',index===LESSON_STEPS.length-1?'จบบทสอน':'ต่อไป');
  box.querySelector('.lesson-progress i').style.width=`${(index+1)/LESSON_STEPS.length*100}%`;prev.disabled=index===0;next.disabled=false;locate.hidden=!world||done||modalOpen();
  if(done&&Date.now()-completedAt>=900&&!modalOpen()){move(index+1);return;}
  if(done)world=null;
  if(done||box.classList.contains('lesson-collapsed')){clearMarks();return;}
  if(modalOpen()){
   ui.hidden=true;dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');
   const modal=document.querySelector('#dialog[open] #dialogContent');
   const selector=step.reward==='ai'?'#confirmAiCredit':step.done?'#confirmDialog':null;
   const target=modal&&selector?[...modal.querySelectorAll(selector)].find(el=>visible(el)&&!el.disabled):null;
   if(highlighted!==target){highlighted?.classList.remove('lesson-focus');target?.classList.add('lesson-focus');highlighted=target;}
   if(target&&modal){const msg=step.reward==='ai'?'ใช้โควต้า AI ที่ได้รับฟรี':'ตรวจตำแหน่ง แล้วกดยืนยัน';if(!inlineHint?.isConnected){inlineHint=document.createElement('div');inlineHint.className='lesson-inline-hint';inlineHint.textContent=msg;modal.prepend(inlineHint);window.SMCityLanguage?.refresh(inlineHint);}}
   else{inlineHint?.remove();inlineHint=null;}return;
  }
  inlineHint?.remove();inlineHint=null;
  let target=null;
  if(stage.selectors?.length){
   const build=document.documentElement.dataset.hud==='build';
   const follow=step.kind==='road'||step.building;
   const paths={
    '#handTool':['#hudExit','#hudBuild'],'#view-2d':['[data-hud="view-2d"]','#hudMenu'],
    '#cityLevelButton':['#hudLevel'],'#missionMoodCollector':['#hudTrip'],
    '#demand':['[data-hud="needs"]','#hudMenu'],
    '#toggleCarDiamonds[aria-pressed="false"]':document.querySelector('#toggleCarDiamonds[aria-pressed="false"]')?['[data-hud="toggleCarDiamonds"]']:[],
    '[data-city-shortcut="citizenDashboard"]':['#hudPopulation'],
    '[data-city-shortcut="signalManage"]':['[data-hud="signalManage"]','#hudTraffic'],
    '[data-city-shortcut="vehicleUpgrade"]':['[data-hud="vehicleUpgrade"]','#hudTraffic'],
    '#mayorRail [data-mayor-tab="issues"]':['[data-hud="mayor:issues"]','[data-hud="mayor"]','#hudMenu']
   };
   const selectors=follow&&!build?['#hudBuild']:!follow&&build?['#hudExit']:stage.selectors.flatMap(s=>paths[s]||[s]);
   target=selectors.map(s=>document.querySelector(s)).find(visible);
  }
  if(!visible(target))target=null;
  if(stage.world&&!world&&stage.world!=='junction'){dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');}
  if(highlighted!==target){highlighted?.classList.remove('lesson-focus');target?.classList.add('lesson-focus');highlighted=target;}
  ui.hidden=!target;if(target){const r=target.getBoundingClientRect(),below=r.top<110;ui.classList.toggle('below',below);ui.style.transform=`translate(${Math.max(30,Math.min(innerWidth-30,r.left+r.width/2))}px,${below?r.bottom+12:r.top-12}px)`;}
 }
 box.querySelector('.lesson-minimize').onclick=()=>{const compact=box.classList.toggle('lesson-collapsed'),b=box.querySelector('.lesson-minimize');b.textContent=compact?'+':'−';b.setAttribute('aria-expanded',String(!compact));b.setAttribute('aria-label',compact?'ขยายคำแนะนำ':'ย่อคำแนะนำ');if(compact)clearMarks();else update();};
 box.querySelector('.lesson-exit').onclick=stop;prev.onclick=()=>move(index-1);next.onclick=()=>move(index+1);locate.onclick=()=>{if(world)options.focus?.(world.points);};
 stop.draw=draw;active=stop;window.SMCityLanguage?.refresh(box);update();timer=setInterval(update,180);return stop;
}
