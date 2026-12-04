// 7.4 preview: presentation-only localization. Never translate save data or game identifiers.
import { EN } from './locales/en.js?v=7.4-preview-city-e8c55e2';
import { EN_SUPPORT } from './locales/en-support.js?v=7.4-preview17';
const KEY='smcity-language-v1';
let language='th',observer=null,dialog=null;
const originals=new WeakMap(),attributeOriginals=new WeakMap();
const ATTRS=['title','aria-label','placeholder','alt'];
const roots=["tools","subcategories","buildVariantPopup","dialogContent","inspectContent","toast","citySummaryStats","cityCommandBar","cityQuickModes","cityLevelButton","cityAdvisor","citizensDashboard","touristsDashboard","lessonChoice","planningCoverageTitle","missionFailureSummary","cityAiQuotaButton","day","moneyDelta","status","news","hint","mayorRail","mayorScoreHud","mayorPanel","missionDailyAuto","cityLesson","demand","buildDock","buildingQuickActions","landscapeQuickActions","memberGate","cityLevelCelebration","cityName","citySub","cityLeftRail","creatorMenu","trafficPairDashboard","aiPinPopover","missionSuccessCount","missionFailedCount","missionMoodCollector","missionSuccessDetails","missionFailedDetails","cameraRotateHint","mapLabel","developerChatDialog","developerChatOpen"];
const skip='script,style,[contenteditable],#smcityLanguageDialog,[data-no-localize]';
const days={'วันจันทร์':'Monday','วันอังคาร':'Tuesday','วันพุธ':'Wednesday','วันพฤหัสบดี':'Thursday','วันศุกร์':'Friday','วันเสาร์':'Saturday','วันอาทิตย์':'Sunday','จ.':'Mon','อ.':'Tue','พ.':'Wed','พฤ.':'Thu','ศ.':'Fri','ส.':'Sat','อา.':'Sun'};
export function englishText(value){
 if(typeof value!=='string'||!/[\u0e00-\u0e7f]/.test(value))return value;
 const trimmed=value.trim();let out=EN[trimmed]??EN_SUPPORT[trimmed];
 if(out===undefined){
  const day=trimmed.match(/^(.+?)\s*·\s*วันที่\s*(\d+)$/);
  const count=trimmed.match(/^([\d,.]+)\s*(คน|ช่อง|ขนาด|รายการ|เลน|ครั้ง)$/);
  if(day&&days[day[1]])out=days[day[1]]+' · Day '+day[2];
  else if(count)out=count[1]+' '+({'คน':'people','ช่อง':'tiles','ขนาด':'sizes','รายการ':'items','เลน':'lanes','ครั้ง':'trips'}[count[2]]);
  else if(trimmed.startsWith('เลือกขนาด')&&EN[trimmed.slice('เลือกขนาด'.length)])out='Choose '+EN[trimmed.slice('เลือกขนาด'.length)].toLowerCase()+' size';
  else if(trimmed.startsWith('เลือก')&&EN[trimmed.slice('เลือก'.length)])out='Choose '+EN[trimmed.slice('เลือก'.length)].toLowerCase();
  else {
   let m;
   const errorPrefixes={'เข้าสู่ระบบไม่ได้:':'Could not sign in:','บันทึกเมืองไม่สำเร็จ:':'Could not save city:'};
   const errorPrefix=Object.keys(errorPrefixes).find(k=>trimmed.startsWith(k));
   if(errorPrefix)return value.replace(trimmed,()=>errorPrefixes[errorPrefix]+' '+englishText(trimmed.slice(errorPrefix.length).trim()));
   if((m=trimmed.match(/^เซิร์ฟเวอร์เซฟเกมตอบกลับ (\d+)$/)))return value.replace(trimmed,'Save server returned HTTP '+m[1]);
   if((m=trimmed.match(/^ดาวน์โหลดเซฟไม่สำเร็จ \(([^)]+)\)$/)))return value.replace(trimmed,'Save download failed ('+m[1]+')');
   const targetTitle=trimmed.match(/^(ด่วน! ไฟไหม้ที่|ด่วน! ไฟดับที่|แขกร้องเรียนที่) (.+)$/);
   if(targetTitle){const template=EN[targetTitle[1]+' {target}'];if(template)out=template.replace('{target}',()=>englishText(targetTitle[2]));}
   else if((m=trimmed.match(/^(.+?)\s+(#[0-9]+)$/))&&(EN[m[1]]??EN_SUPPORT[m[1]]))out=(EN[m[1]]??EN_SUPPORT[m[1]])+' '+m[2];
   else if((m=trimmed.match(/^(.+?) ([+−-]\d+)$/))&&(EN[m[1]]??EN_SUPPORT[m[1]]))out=(EN[m[1]]??EN_SUPPORT[m[1]])+' '+m[2];
   else if((m=trimmed.match(/^([\d,.]+)\s*(นาที|ชั่วโมง|ชม\.|วินาที)$/)))out=m[1]+' '+({'นาที':'min','ชั่วโมง':'h','ชม.':'h','วินาที':'sec'}[m[2]]);
   else if((m=trimmed.match(/^(จ\.|อ\.|พ\.|พฤ\.|ศ\.|ส\.|อา\.) · ([\d,]+)$/)))out=days[m[1]]+' · '+m[2];
   else if(trimmed==='THAILAND · สร้างเมืองในแบบคุณ')out='THAILAND · Build your city your way';
   else if((m=trimmed.match(/^เพิ่มประชาชนอีก ([\d,]+) คน • ภารกิจ 80%$/)))out='Add '+m[1]+' citizens • 80% missions';
   else if((m=trimmed.match(/^อีก ([\d,]+) • 80%$/)))out=m[1]+' more • 80%';
   else if((m=trimmed.match(/^เพิ่มประชาชนอีก ([\d,]+) คน และภารกิจสำเร็จ ≥80% \(ขณะนี้ (.+)\)$/)))out='Add '+m[1]+' citizens and reach ≥80% mission success (now '+m[2]+')';
   else if((m=trimmed.match(/^เลเวล (\d+) · ต้องมีประชากรสูงสุด ([\d,]+) คน \(อีก ([\d,]+) คน\) และภารกิจสำเร็จอย่างน้อย 80% ณ ขณะนี้ · คะแนน (.+) · กล่องที่ยังไม่เปิด (\d+)$/)))out='Level '+m[1]+' · Population target '+m[2]+' ('+m[3]+' more) · At least 80% mission success · Score '+m[4]+' · Unopened crates '+m[5];
   else if((m=trimmed.match(/^จัดการเซฟ (.+)$/)))out='Manage save '+m[1];
   else if((m=trimmed.match(/^(.+) · ความจุ ([\d,]+) · จองแล้ว ([\d,]+) · ขาดความจุจริง ([\d,]+)$/))&&EN[m[1]])out=EN[m[1]]+' · Capacity '+m[2]+' · Reserved '+m[3]+' · Shortage '+m[4];
   else if((m=trimmed.match(/^ใหม่ (\d+)$/)))out='New '+m[1];
   else if((m=trimmed.match(/^([+-−]?[\d,.]+) (บาท|แห่ง|จุด|คัน)$/)))out=m[2]==='บาท'?(m[1].startsWith('-')||m[1].startsWith('−')||m[1].startsWith('+')?m[1][0]+'฿'+m[1].slice(1):'฿'+m[1]):m[1]+' '+({'แห่ง':'buildings','จุด':'credits','คัน':'vehicles'}[m[2]]);
   else if((m=trimmed.match(/^(เงินในคลัง|เงินที่ต้องจ่าย|เงินสนับสนุน|ค่าก่อสร้าง) ([\d,.]+) บาท$/)))out=({'เงินในคลัง':'Treasury','เงินที่ต้องจ่าย':'Payment required','เงินสนับสนุน':'Funding','ค่าก่อสร้าง':'Construction cost'}[m[1]])+' ฿'+m[2];
   else if((m=trimmed.match(/^อัตราเดินทางสำเร็จตอนนี้ ([\d.]+)%$/)))out='Current travel success rate '+m[1]+'%';
   else if((m=trimmed.match(/^(.+) ที่มี ([\d,]+) แห่ง$/))&&EN[m[1]])out=EN[m[1]]+' available: '+m[2];
   else if((m=trimmed.match(/^(.+) · ว่าง ([\d,]+) \/ ([\d,]+) ที่ · ขาด ([\d,]+) ที่$/))&&EN[m[1]])out=EN[m[1]]+' · Free '+m[2]+' / '+m[3]+' · Shortage '+m[4];
   else if((m=trimmed.match(/^เป้าหมาย ([\d.]+)%$/)))out='Target '+m[1]+'%';
   else if((m=trimmed.match(/^ความคืบหน้า ([\d.% /]+)$/)))out='Progress '+m[1];
   else if((m=trimmed.match(/^จ่าย ([\d,]+) บาท · รับงบ ([\d,]+) บาท$/)))out='Paid ฿'+m[1]+' · Funding ฿'+m[2];
   else if((m=trimmed.match(/^(สายด่วน|วัดใจ) · (.+)$/))&&EN[m[2]])out=(m[1]==='สายด่วน'?'Hotline':'Ethics')+' · '+EN[m[2]];
   else if((m=trimmed.match(/^(.+) ([ABCDF]) ขึ้นไป$/))&&EN[m[1]])out=EN[m[1]]+' '+m[2]+' or higher';
   else if((m=trimmed.match(/^ต้องมี (.+) ([\d,]+) แห่ง$/))&&EN[m[1]])out='Requires '+m[2]+' × '+EN[m[1]];
   else if((m=trimmed.match(/^([\d,]+) ชม\. ([\d,]+) นาที$/)))out=m[1]+' h '+m[2]+' min';
   else if((m=trimmed.match(/^06:00 น\. วันที่ ([\d,]+)$/)))out='06:00 · Day '+m[1];
   else if((m=trimmed.match(/^ท่านนายก! ยังมีงานบริหารค้าง ([\d,]+) เรื่อง$/)))out='Mayor! '+m[1]+' tasks are pending.';
   else if((m=trimmed.match(/^(โหลดเมือง|ลบเซฟ) “(.+)”$/)))out=(m[1]==='โหลดเมือง'?'Load city':'Delete save')+' “'+m[2]+'”';
   else if((m=trimmed.match(/^โหลดเซฟแล้ว · เวลา (.+) · กด ▶ เพื่อเล่นต่อค่ะ$/)))out='Save loaded · Time '+m[1]+' · Press ▶ to resume.';
   else if((m=trimmed.match(/^โหลดสำเนาเซฟ “(.+)”$/)))out='Loaded save copy “'+m[1]+'”';
   else if((m=trimmed.match(/^([\d,]+) (กล่อง|ตึก|ชิ้น)$/)))out=m[1]+' '+({'กล่อง':'boxes','ตึก':'buildings','ชิ้น':'items'}[m[2]]);
   else if((m=trimmed.match(/^เมืองถึงเลเวล ([\d,]+)$/)))out='City reached level '+m[1];
   else if((m=trimmed.match(/^วางต้นไม้\/ของตกแต่ง ([\d,]+) ชิ้นแล้วค่ะ$/)))out='Placed '+m[1]+' trees or decorations.';
   else if((m=trimmed.match(/^(บันทึกไม่สำเร็จ|โหลดเซฟไม่ได้|ดาวน์โหลดไม่สำเร็จ|โหลดเมืองไม่สำเร็จ|นำเข้าไม่ได้|เปลี่ยนรหัสผ่านไม่สำเร็จ|เข้าสู่ระบบไม่ได้|บันทึกเมืองไม่สำเร็จ|เชื่อมต่อระบบสมาชิกไม่ได้|ลบเซฟไม่สำเร็จ|เอารถออกแล้ว แต่ส่งรายงานไม่สำเร็จ|อ่านรายงานไม่ได้):\s*(.+)$/)))out=(EN[m[1]+':']||({'เอารถออกแล้ว แต่ส่งรายงานไม่สำเร็จ':'Vehicle removed, but report submission failed:'}[m[1]])||m[1]+':')+' '+englishText(m[2]);
   else if((m=trimmed.match(/^กด (.+) เพื่อเลือกขนาด$/))&&EN[m[1]])out='Select '+EN[m[1]]+' to choose a size.';
   else if((m=trimmed.match(/^เลือก (.+)$/))&&EN[m[1]])out='Select '+EN[m[1]]+'.';
   else if((m=trimmed.match(/^วาง(.+)เริ่มต้นใกล้ปลายถนนกลางตามวง ให้ทางเข้าลานจอดติดถนน แล้วกดยืนยัน$/))&&EN[m[1]])out='Place the starter '+EN[m[1]].toLowerCase()+' near the marked end of the medium road, with parking access facing the road, then confirm.';
   else if((m=trimmed.match(/^ทุกวันเวลา 06:00 เกมจะดูภารกิจของแต่ละคน ใครทำสำเร็จต่ำกว่า 40% จะเตรียมย้ายออก เมื่อย้ายออกแล้ว ที่ว่างในบ้านของคนนั้นจะรับคนใหม่ได้อีกครั้งหลัง ([\d.]+) วันในเกม เมืองจะรับคนย้ายเข้าได้เมื่อคะแนนภารกิจรวมถึง ([\d.]+)%$/)))out='At 06:00 each day, the game reviews every citizen’s missions. Citizens below 40% success prepare to move out. Their homes can accept replacements after '+m[1]+' in-game days. Immigration opens at '+m[2]+'% overall mission success.';
   else if((m=trimmed.match(/^กดนักท่องเที่ยวเพื่อดูผู้มาเยือน เมืองจะเริ่มรับนักท่องเที่ยวได้เมื่อคะแนนภารกิจของชาวเมืองถึง ([\d.]+)% ทริปของนักท่องเที่ยวไม่นำมาคิดคะแนนนี้ เตรียมโรงแรมไว้สำหรับผู้ที่ต้องการค้างคืน$/)))out='Open Tourists to see visitors. Tourism starts when citizens reach '+m[1]+'% mission success. Tourist trips do not count toward this score. Build hotels for overnight visitors.';
   else if((m=trimmed.match(/^รอบวันที่ ([\d,]+) · 06:00–06:00$/)))out='Day '+m[1]+' · 06:00–06:00';
   else if((m=trimmed.match(/^ข้อมูลสด (\d\d:\d\d) น\.$/)))out='Live data · '+m[1];
   else if((m=trimmed.match(/^มีประชาชน ([\d,]+) คนที่ต้องติดตาม$/)))out=m[1]+' citizens need attention';
   else if((m=trimmed.match(/^([\d,]+) คนตามตัวกรอง · (.+)$/))&&EN[m[2]])out=m[1]+' citizens matching filter · '+EN[m[2]];
   else if((m=trimmed.match(/^รายชื่อนักท่องเที่ยว · ([\d,]+) คน$/)))out='Tourist list · '+m[1]+' people';
   else if((m=trimmed.match(/^ดูชีวิตประชาชน (\d+)$/)))out='View citizen '+m[1];
   else if((m=trimmed.match(/^([\d,]+) กิจกรรม$/)))out=m[1]+' activities';
   else if((m=trimmed.match(/^วันที่ ([\d,]+)$/)))out='Day '+m[1];
   else if((m=trimmed.match(/^วันที่ ([\d,]+) · (.+)$/))&&EN[m[2]])out='Day '+m[1]+' · '+EN[m[2]];
   else if((m=trimmed.match(/^สำเร็จ ([\d,]+) \/ ไม่สำเร็จ ([\d,]+)$/)))out='Success '+m[1]+' / Failed '+m[2];
   else if((m=trimmed.match(/^เงินสนับสนุนค้างคืน ([\d,]+) บาท$/)))out='Outstanding overnight grant ฿'+m[1];
   else if((m=trimmed.match(/^ถึง (\d\d:\d\d)$/)))out='Until '+m[1];
   else if((m=trimmed.match(/^ก่อน (\d\d:\d\d)$/)))out='Before '+m[1];
   else if((m=trimmed.match(/^ราคาแผ่นที่ ([\d,]+)$/)))out='Land price · Area '+m[1];
   else if((m=trimmed.match(/^เงินในเมือง (฿[\d,.−-]+) · แผ่นถัดไป (฿[\d,.−-]+)$/)))out='City funds '+m[1]+' · Next area '+m[2];
   else if((m=trimmed.match(/^เงินไม่พอ · ต้องเพิ่มอีก (฿[\d,.−-]+)$/)))out='Insufficient funds · Need '+m[1]+' more';
   else if((m=trimmed.match(/^เงินไม่พอซื้อแผ่นที่ดิน · ต้องใช้\s*(฿[\d,.−-]+)$/)))out='Insufficient funds for land · Requires '+m[1];
   else if((m=trimmed.match(/^ขยายเมืองอีก 1 แผ่น · ใช้เงิน\s*(฿[\d,.−-]+)$/)))out='Expand city by 1 area · Cost '+m[1];
   else if((m=trimmed.match(/^สลับไป (.+)$/))&&EN[m[1]])out='Switch to '+EN[m[1]].toLowerCase();
   else if((m=trimmed.match(/^บันทึก “(.+)” แล้วค่ะ$/)))out='Saved “'+m[1]+'”.';
   else if((m=trimmed.match(/^เขียนทับ “(.+)”$/)))out='Overwrite “'+m[1]+'”';
   else if((m=trimmed.match(/^โหลด “(.+)”$/)))out='Load “'+m[1]+'”';
   else if((m=trimmed.match(/^วันนี้ (฿[\d,.-]+)$/)))out='Today '+m[1];
   else if((m=trimmed.match(/^([\d,]+) แยกพร้อมดูแล$/)))out=m[1]+' junctions available';
   else if((m=trimmed.match(/^เหลือ ([\d,]+) นาทีในเกม$/)))out=m[1]+' in-game minutes remaining';
   else if((m=trimmed.match(/^เปิดเขียวทีละทิศ ทุกเลนออกพร้อมกัน · เหลือง (\d+) นาที · แดงเคลียร์ (\d+) นาที · รอบ ([\d.]+) นาทีเกม$/)))out='One approach at a time, all lanes together · Yellow '+m[1]+' min · All-red '+m[2]+' min · Cycle '+m[3]+' game min';
   else if((m=trimmed.match(/^ทีละทิศและทุกเลนพร้อมกัน · เหลือง (\d+) นาที และแดงเคลียร์แยก (\d+) นาทีต่อทิศ · ไม่ปล่อยรถจากฝั่งตรงข้ามสวนกัน$/)))out='One approach, all lanes together · Yellow '+m[1]+' min and all-red '+m[2]+' min per approach · No opposing traffic released together';
  }
 }
 if(out===undefined)return value;
 return value.replace(trimmed,()=>out);
}
function eligible(el){return !!el&&!el.closest(skip);}
function textNode(n){
 if(!eligible(n.parentElement)||n.parentElement.closest('textarea'))return;
 const old=originals.get(n),current=n.nodeValue;
 if(language==='th'){if(old&&current===old.translated)n.nodeValue=old.source;originals.delete(n);return;}
 if(old&&current===old.translated)return;
 const translated=englishText(current);
 if(translated!==current){originals.set(n,{source:current,translated});n.nodeValue=translated;}
 else originals.delete(n);
}
// Compare a UI text node against its untranslated source to avoid rewriting it every frame.
function setSourceText(el,source){
 if(!el)return false;
 source=String(source);
 const n=el.childNodes.length===1?el.firstChild:null,old=n?.nodeType===3?originals.get(n):null;
 if(el.textContent===source||(language==='en'&&old?.source===source&&n.nodeValue===old.translated))return false;
 el.textContent=source;return true;
}
function attributes(el){
 if(!eligible(el))return;
 let previous=attributeOriginals.get(el);
 for(const name of ATTRS){
  const current=el.getAttribute(name),old=previous?.[name];
  if(language==='th'){if(old&&current===old.translated)el.setAttribute(name,old.source);if(previous)delete previous[name];continue;}
  if(old&&current===old.translated)continue;
  const translated=englishText(current);
  if(translated!==current){previous??={};previous[name]={source:current,translated};attributeOriginals.set(el,previous);el.setAttribute(name,translated);}
  else if(previous)delete previous[name];
 }
}
function localize(root){
 if(!root)return;
 if(root.nodeType===3){textNode(root);return;}
 if(root.nodeType!==1||!eligible(root))return;
 attributes(root);
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode(n){if(n.nodeType===1&&!eligible(n))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}});
 for(let n=walk.nextNode();n;n=walk.nextNode()){if(n.nodeType===3)textNode(n);else attributes(n);}
}
function observe(){
 observer?.disconnect();observer=null;
 if(language!=='en')return;
 observer=new MutationObserver(records=>{
  for(const r of records){
   if(r.type==='characterData')textNode(r.target);
   else if(r.type==='attributes')attributes(r.target);
   else for(const n of r.addedNodes){
    if(r.target===document.body){
     if(n.nodeType!==1||!roots.includes(n.id))continue;
     observer.observe(n,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
    }
    localize(n);
   }
  }
 });
 const config={subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS};
 for(const id of roots){const el=document.getElementById(id);if(el)observer.observe(el,config);}
 // Mayor panels and daily reports are created after initialization. Observe
 // only new direct body children that are explicitly registered UI roots.
 observer.observe(document.body,{childList:true});
}
function welcome(){
 const img=document.getElementById('smcityWelcomeImage'),card=document.getElementById('smcityWelcomeCard');if(!img||!card)return;
 let english=card.querySelector('[data-en-welcome]');
 if(!english){
  english=document.createElement('button');english.type='button';english.dataset.enWelcome='';english.dataset.noLocalize='';english.style.cssText='display:block;width:100%;padding:clamp(22px,5vw,64px) 18px;border:1px solid #79bdb0;border-radius:14px;background:linear-gradient(145deg,#173f3a,#0b2426);color:#fff;text-align:center;cursor:pointer;box-shadow:0 20px 65px #0006';
  english.innerHTML='<strong style="display:block;font-size:clamp(28px,6vw,64px);letter-spacing:.08em;color:#f4d48e">SMCITY</strong><span style="display:block;font-size:clamp(15px,2.5vw,23px);margin:12px 0 24px">Build your city. Shape their lives.</span><span style="display:inline-block;border:1px solid #d8c38d;border-radius:10px;padding:10px 20px">Start playing</span>';
  english.addEventListener('click',()=>document.getElementById('smcityWelcomeClose')?.click());card.append(english);
 }
 img.style.display=language==='en'?'none':'';
 english.style.display=language==='en'?'block':'none';
}
export function setLanguage(next){
 if(next!=='en'&&next!=='th')return;
 observer?.disconnect();language=next;document.documentElement.lang=next;
 try{localStorage.setItem(KEY,next);}catch(_){}
 document.title=next==='en'?'SMCITY — Every journey matters':'SMCITY เมืองที่การเดินทางมีความหมาย';
 localize(document.body);welcome();observe();
}
export function chooseLanguage(){
 if(dialog?.open)return Promise.resolve(language);
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='smcityLanguageDialog';dialog.setAttribute('aria-labelledby','smcityLanguageTitle');
  dialog.style.cssText='width:min(440px,calc(100vw - 32px));max-width:440px;border:1px solid #77a99f;border-radius:18px;padding:24px;background:#163b37;color:white;box-shadow:0 20px 70px #0008;text-align:center;';
  dialog.innerHTML='<div style="letter-spacing:.16em;font-size:30px;font-weight:800;color:#efd49d">SMCITY</div><h2 id="smcityLanguageTitle" style="font-size:18px;margin:18px 0">เลือกภาษา / Select language</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><button type="button" data-lang="th" style="background:#28554d;color:white;border:1px solid #80a59a;padding:18px 8px;border-radius:12px;cursor:pointer">🇹🇭 ภาษาไทย</button><button type="button" data-lang="en" style="background:#28554d;color:white;border:1px solid #80a59a;padding:18px 8px;border-radius:12px;cursor:pointer">🇬🇧 English</button></div><p style="font-size:12px;opacity:.8;margin:18px 0 0">เปลี่ยนได้ในเมนูหลัก / Change anytime in the main menu</p>';
  document.body.append(dialog);dialog.addEventListener('cancel',e=>e.preventDefault());
 }
 return new Promise(resolve=>{
  const select=e=>{const btn=e.target.closest('[data-lang]');if(!btn)return;dialog.removeEventListener('click',select);setLanguage(btn.dataset.lang);dialog.close();resolve(language);};
  dialog.addEventListener('click',select);dialog.showModal();
 });
}
export async function initLanguage(){
 let saved;try{saved=localStorage.getItem(KEY);}catch(_){}
 if(saved==='th'||saved==='en')setLanguage(saved);else await chooseLanguage();
}
window.SMCityLanguage={choose:chooseLanguage,get:()=>language,refresh:localize,setSourceText,text:value=>language==='en'?englishText(value):value};
