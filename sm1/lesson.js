// Short, optional guide. Only explicit, one-time tutorial credits are granted;
// construction and purchases still require real player actions.
import {lessonTarget} from './lesson-targets.js?v=r24-readability';
const home=({map})=>map?.lots?.some(b=>b.key.startsWith('home_'));
const work=({map})=>map?.lots?.some(b=>b.key.startsWith('factory_'));
const road=({map})=>map?.edges?.some(e=>e.roadType==='medium');
export const LESSON_STEPS=[
 {title:'มุมกล้องและเครื่องมือ',message:'ลากเพื่อเลื่อนกล้อง ใช้ล้อเมาส์หรือสองนิ้วเพื่อซูม กดมือเปล่าเพื่อยกเลิกเครื่องมือ',selector:'#view-2d'},
 {title:'สร้างถนน',message:'เลือกถนนกลาง แล้วลากเชื่อมถนนเดิมตามจุดที่ชี้',kind:'road',done:road},
 {title:'สร้างบ้าน',message:'เลือกบ้านเริ่มต้น วางในกรอบริมถนน แล้วกดยืนยัน',kind:'home',done:home},
 {title:'กฎประชาชน',message:'ประชาชนขับรถจากนอกเมืองเข้าบ้านเมื่อมีที่ว่างและเส้นทาง ไม่จำกัดคะแนนความพึงพอใจขั้นต่ำ',selector:'[data-city-shortcut="citizenDashboard"]'},
 {title:'สร้างงานและบริการ',message:'สร้างโรงงานข้างบ้านบนถนนสายเล็กหรือกลาง แล้วกดยืนยัน',kind:'work',done:work},
 {title:'อ่านความต้องการ',message:'ดูความจุ / จอง / ขาด เพื่อรู้ว่าควรสร้างอะไรเพิ่ม',selector:'#demand'},
 {title:'ภารกิจและคะแนน',message:'ดูยอดสำเร็จและสาเหตุที่ไม่สำเร็จด้านซ้ายบน',selector:'#missionFailedDetails'},
 {title:'จัดการจราจร',message:'รับโควต้า AI ฟรี 1 จุดจากบทสอน กดสี่แยกแล้วใช้โควต้าเพื่อติดตั้ง',reward:'ai',kind:'junction',selector:'[data-city-shortcut="signalManage"]'},
 {title:'ขยายเมืองและอัปเกรดรถ',message:'เปิดเมนูรถ เลือกกลุ่มประชาชน แล้วอัปเกรดรถ F1 ฟรี 1 คัน',reward:'speed',selector:'[data-city-shortcut="vehicleUpgrade"]'},
 {title:'บันทึกและเริ่มเล่น',message:'บันทึกเกมผ่านปุ่มเซฟ แล้วสร้างเมืองในแบบของคุณ',selector:'#saveGameQuick'}
];
export function practiceCompleted(step,baseline,state){
 const map=state.map;if(!map||!baseline)return false;
 if(step.kind==='road')return map.edges?.some(e=>e.roadType==='medium'&&!baseline.edges.has(edgeSignature(e)));
 if(step.kind==='home'||step.kind==='work'){const prefix=step.kind==='home'?'home_':'factory_';return map.lots?.some(l=>l.key.startsWith(prefix)&&!baseline.lots.has(l.id));}
 return false;
}
const edgeSignature=e=>[e.id,e.startNodeId,e.endNodeId,e.roadType].join(':');
export function lessonBaseline(map){return {edges:new Set((map?.edges||[]).map(edgeSignature)),lots:new Set((map?.lots||[]).map(l=>l.id))};}
export function lessonStage(step,state){
 const t=state.tool;
 if(step.kind==='road')return t==='medium'?{world:'road',hint:'ลากจากจุด 1 ไปจุด 2'}:{selectors:['#tools [data-tool="medium"]','#subcategories [data-category="roads"]'],hint:'เลือกถนนกลาง'};
 if(step.kind==='home'||step.kind==='work'){
  const k=step.kind==='home'?'home':'factory',key=k+'_starter';
  if(t===key)return {world:key,hint:'วางอาคารในกรอบที่ชี้'};
  return {selectors:[`#buildVariantPopup [data-tool="${key}"]`,`#tools [data-build-kind="${k}"]`,`#subcategories [data-category="${step.kind}"]`],hint:step.kind==='home'?'เลือกบ้านเริ่มต้น':'เลือกโรงงานเริ่มต้น'};
 }
 return {world:step.kind==='junction'?'junction':null,selectors:step.kind==='junction'?['#inspectContent [data-action="signal-cash"]',step.selector]:step.selector?[step.selector]:[],hint:step.kind==='junction'?'เลือกสี่แยกบนแผนที่':''};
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
   const money=state.data?.money??0,afford=money>=24000?2:money>=8000?1:0;
   if(stage.world!==targetKind||state.map!==targetMap||signature!==targetOpened||afford!==targetMoney){
    if(targetKind!==stage.world){dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');}
    targetKind=stage.world;targetMap=state.map;targetOpened=signature;targetMoney=afford;
    world=stage.world?lessonTarget(state.map,state.data,stage.world,options.center?.()):null;
   }
  }
  if(step.reward==='ai'&&state.data){if(smartBefore===null&&Array.isArray(state.data.signals))smartBefore=state.data.signals.filter(s=>s.smart).length;if(state.data.tutorialRewards?.ai&&state.data.ai>0)creditSeen=true;}
  if(step.reward==='speed'&&state.data?.tutorialRewards?.speed&&state.data.tutorialSpeedCredit===1)creditSeen=true;
  const upgraded=step.reward==='ai'&&creditSeen&&smartBefore!==null&&Array.isArray(state.data?.signals)&&state.data.signals.filter(s=>s.smart).length>smartBefore||step.reward==='speed'&&creditSeen&&state.data?.tutorialRewards?.speed&&state.data.tutorialSpeedCredit===0;
  const done=practiceCompleted(step,baseline,state)||upgraded;if(done&&!completedAt)completedAt=Date.now();
  set('.lesson-step',`${index+1} / ${LESSON_STEPS.length}`);set('.lesson-title',step.title);set('[role=status]',step.reward==='ai'&&state.data?.tutorialRewards?.ai&&state.data?.ai===0?'เลือกสี่แยกเพื่อดูการตั้งค่าไฟจราจร หากใช้โควต้าบทสอนไปแล้ว สามารถข้ามขั้นตอนนี้ได้':step.reward==='speed'&&state.data?.tutorialRewards?.speed&&state.data?.tutorialSpeedCredit!==1?'เปิดเมนูอัปเกรดรถเพื่อดูเทคโนโลยี หากใช้สิทธิ์ฟรีไปแล้ว สามารถข้ามขั้นตอนนี้ได้':step.message);
  set('.lesson-practice',done?'✓ สำเร็จแล้ว':stage.world&&!world?(stage.world==='junction'?'ยังไม่มีสี่แยก · ข้ามได้เลย':'ไม่พบจุดแนะนำ · เลือกพื้นที่ที่สร้างได้'):(stage.hint||''));set('.lesson-next',index===LESSON_STEPS.length-1?'จบบทสอน':'ต่อไป');
  box.querySelector('.lesson-progress i').style.width=`${(index+1)/LESSON_STEPS.length*100}%`;prev.disabled=index===0;next.disabled=false;locate.hidden=!world||done||modalOpen();
  if(done&&Date.now()-completedAt>=650){move(index+1);return;}
  if(done)world=null;
  if(done||box.classList.contains('lesson-collapsed')){clearMarks();return;}
  if(modalOpen()){
   ui.hidden=true;dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');
   const modal=document.querySelector('#dialog[open] #dialogContent');
   const selector=step.reward==='ai'?'#confirmAiCredit':step.reward==='speed'&&state.data?.tutorialSpeedCredit===1?'[data-garage-key="speed"] .garage-buy':index===LESSON_STEPS.length-1?'#saveNative':step.done?'#confirmDialog':null;
   const target=modal&&selector?[...modal.querySelectorAll(selector)].find(el=>visible(el)&&!el.disabled):null;
   if(highlighted!==target){highlighted?.classList.remove('lesson-focus');target?.classList.add('lesson-focus');highlighted=target;}
   if(target&&modal){const msg=step.reward==='ai'?'ใช้โควต้า AI ที่ได้รับฟรี':step.reward==='speed'?'เลือกกลุ่มประชาชน แล้วกดอัปเกรด F1 ฟรี':index===LESSON_STEPS.length-1?'กดบันทึกในเครื่อง':'ตรวจตำแหน่ง แล้วกดยืนยัน';if(!inlineHint?.isConnected){inlineHint=document.createElement('div');inlineHint.className='lesson-inline-hint';inlineHint.textContent=msg;modal.prepend(inlineHint);window.SMCityLanguage?.refresh(inlineHint);}}
   else{inlineHint?.remove();inlineHint=null;}return;
  }
  inlineHint?.remove();inlineHint=null;
  let target=null;
  if(stage.selectors?.length){if(document.getElementById('buildDock')?.classList.contains('is-collapsed')&&step.done)target=document.getElementById('toggleDock');else target=stage.selectors.map(s=>document.querySelector(s)).find(visible);}
  if(!visible(target))target=null;
  if(stage.world&&!world&&stage.world!=='junction'){dots.forEach(d=>d.hidden=true);polygon.removeAttribute('points');line.removeAttribute('points');}
  if(highlighted!==target){highlighted?.classList.remove('lesson-focus');target?.classList.add('lesson-focus');highlighted=target;}
  ui.hidden=!target;if(target){const r=target.getBoundingClientRect(),below=r.top<100;ui.classList.toggle('below',below);ui.style.transform=`translate(${Math.max(18,Math.min(innerWidth-18,r.left+r.width/2))}px,${below?r.bottom+8:r.top-8}px)`;}
 }
 box.querySelector('.lesson-minimize').onclick=()=>{const compact=box.classList.toggle('lesson-collapsed'),b=box.querySelector('.lesson-minimize');b.textContent=compact?'+':'−';b.setAttribute('aria-expanded',String(!compact));b.setAttribute('aria-label',compact?'ขยายคำแนะนำ':'ย่อคำแนะนำ');if(compact)clearMarks();else update();};
 box.querySelector('.lesson-exit').onclick=stop;prev.onclick=()=>move(index-1);next.onclick=()=>move(index+1);locate.onclick=()=>{if(world)options.focus?.(world.points);};
 stop.draw=draw;active=stop;window.SMCityLanguage?.refresh(box);update();timer=setInterval(update,180);return stop;
}
