import {CATALOG} from '../core/catalog.js?v=r44.19';
import {quota} from '../play/city-rules.js?v=r44.19';
// Event definitions and options come from the single worker-owned mayor engine.
let MAYOR_EVENTS=[],MAYOR_CATEGORIES={};
const $=id=>document.getElementById(id),mayorModule={get MAYOR_EVENTS(){return MAYOR_EVENTS},get MAYOR_CATEGORIES(){return MAYOR_CATEGORIES}};
const mayorEsc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mayorFmt=x=>Math.floor(x||0).toLocaleString('th-TH');
const mayorGrade=v=>v>=86?'A':v>=71?'B':v>=51?'C':v>=26?'D':'F';
const mayorLocked=()=>false;
const KINDS={home:{name:'บ้าน'},factory:{name:'โรงงาน'},restaurant:{name:'ร้านอาหาร'},mall:{name:'ห้าง'},park:{name:'สวน'},pub:{name:'ผับ'}};
const timeText=t=>String(Math.floor(((t%1440)+1440)%1440/60)).padStart(2,'0')+':'+String(Math.floor(((t%60)+60)%60)).padStart(2,'0');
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
  "admin-city-fair": "ขอคำแนะนำได้โดยไม่ต้องเข้าชิงรางวัล",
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
 if(tasks.some(t=>t.kind==='travel')){
  facts.push('เวลาเฉลี่ยวันนี้ '+(Number.isFinite(c.travel?.average)?c.travel.average.toFixed(1)+' นาที':'N/A'));
  extra='หลังรับงาน ต้องมีรถจบเที่ยวเพิ่มและเวลาเฉลี่ยของเมืองไม่เกินเป้าก่อน 06:00 วันถัดไป';
 }
 if(tasks.some(t=>t.kind==='performance')&&Number.isFinite(c.performance))facts.push('อัตราเดินทางสำเร็จตอนนี้ '+Math.round(c.performance)+'%');
 for(const key of buildKeys){const name=c.catalog[key]?.name||key;facts.push(name+' ที่มี '+(c.buildingCounts[key]||0)+' แห่ง');const kind=c.catalog[key]?.kind,group=kind==='office'||kind==='factory'?'work':kind;const demand=c.capacityNeed?.(group);if(demand&&!facts.some(v=>v.startsWith('ความจุรวม '+group+' '))) {const label=group==='work'?'งาน':(KINDS[group]?.name||name);facts.push(label+' · ว่าง '+mayorFmt(demand.free)+' / '+mayorFmt(demand.capacity)+' ที่ · ขาด '+mayorFmt(demand.deficit)+' ที่');}}
 return '<p class="mayor-question-text">'+mayorEsc(story)+'</p>'+(extra?'<p class="mayor-question-extra">'+mayorEsc(extra)+'</p>':'')+'<div class="mayor-question-facts"><b>ข้อมูลเมือง</b>'+facts.map(v=>'<span>'+mayorEsc(v)+'</span>').join('')+'</div>';
}
function mayorChoiceMarkup(o,c,s){
 const req=Object.entries(o.requires||{}).map(([k,v])=>mayorModule.MAYOR_CATEGORIES[k]+' '+mayorGrade(v)+' ขึ้นไป').join(' · ');
 const need=Object.entries(o.requiresBuildings||{}).map(([key,n])=>(c.catalog[key]?.name||key)+' '+n+' แห่ง').join(' · ');
 const build=o.task?.kind==='build'?c.catalog[o.task.key]?.cost*o.task.count:0;
 const locked=!o.enabled||mayorLocked();
 const meta=(req?'<span>'+mayorEsc(req)+'</span>':'')+(need?'<span>ต้องมี '+mayorEsc(need)+'</span>':'')+(o.cost?'<span class="mayor-cost">เงินที่ต้องจ่าย '+mayorFmt(o.payable)+' บาท</span>':'')+(o.task&&o.grant?'<span>เงินสนับสนุน '+mayorFmt(o.grant)+' บาท</span>':'')+(build?'<span>ค่าก่อสร้าง '+mayorFmt(build)+' บาท</span>':'')+(o.task?.kind==='travel'?'<span>เฉลี่ยไม่เกิน '+o.task.target+' นาที</span>':'')+(o.task?.kind==='performance'?'<span>เป้าหมาย '+o.task.target+'%</span>':'')+(o.task?'<span>ก่อน 06:00 วันถัดไป</span>':'');
 let reason='';if(locked){if(mayorLocked())reason='พักอำนาจ';else if(Object.entries(o.requires||{}).some(([k,n])=>s.scores[k]<n))reason='คะแนนนายกยังไม่ถึงเกณฑ์';else if(Object.entries(o.requiresBuildings||{}).some(([key,n])=>(c.buildingCounts[key]||0)<n))reason='จำนวนอาคารยังไม่ครบ';else if(o.capacityBlock)reason=o.capacityBlock;else if(o.task?.kind==='build'&&!c.canBuild(o.task.key,o.task.count))reason='โควตาก่อสร้างไม่พอ';else reason='เงินหรือเงื่อนไขยังไม่พร้อม';}
 return '<button type="button" class="mayor-choice mayor-option mayor-blind-option" data-mayor-choice="'+o.index+'" '+(locked?'disabled':'')+'><span class="mayor-option-head"><span class="mayor-reply-icon" aria-hidden="true">'+(locked?mayorIcon('lock'):'<svg viewBox="0 0 20 20"><path fill="currentColor" d="M3 3h14v10H8l-4 4v-4H3z"/><path fill="#283349" d="M6 6h8v1H6zm0 3h5v1H6z"/></svg>')+'</span><b>'+mayorEsc(o.title)+'</b><span class="mayor-choice-type">'+(locked?'':mayorIcon('next'))+'</span></span>'+(meta?'<span class="mayor-meta">'+meta+'</span>':'')+(reason?'<small class="mayor-lock-reason">'+mayorEsc(reason)+'</small>':'')+'</button>';
}
function mayorIssueTitle(i,d=mayorModule.MAYOR_EVENTS.find(x=>x.id===i.eventId)){return (d?.title||'เหตุการณ์บริหารเมือง').replaceAll('{target}',i.target?.name||'อาคารในเมือง');}

const MAYOR_SHORT_LABELS={admin:'การบริหาร',image:'ภาพลักษณ์',fame:'ชื่อเสียงเมือง',government:'รัฐบาล',people:'ประชาชน',business:'เจ้าของกิจการ',integrity:'ความโปร่งใส'};
function mayorOptionalWorkMarkup(s,t,mayorEngine){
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


function mayorOutcomeParts(o){
 const arr=[];if(!o)return arr;
 if(o.money)arr.push({text:(o.money>0?'+':'')+mayorFmt(o.money)+' บาท',tone:o.money>0?'good':'bad'});
 for(const [k,v] of Object.entries(o.scores||{}))if(v)arr.push({text:mayorModule.MAYOR_CATEGORIES[k]+' '+(v>0?'+':'')+v,tone:v>0?'good':'bad'});
 for(const e of o.effects||[])arr.push({text:mayorOutcome({effects:[e]}),tone:e.kind==='populationBlock'||e.kind==='touristBlock'||e.value<0?'bad':'good'});
 return arr;
}
function mayorChips(o){const a=mayorOutcomeParts(o);return a.length?a.map(v=>'<span class="mayor-chip '+v.tone+'">'+mayorEsc(v.text)+'</span>').join(''):'<span class="mayor-chip neutral">ไม่เปลี่ยนแปลง</span>';}
// Presentation only: stable per issue; preserve original indices used by choose() and saved tasks.
function mayorOutcome(o){if(!o)return '';const a=[];if(o.money)a.push((o.money>0?'+':'')+mayorFmt(o.money)+' บาท');for(const [k,v] of Object.entries(o.scores||{}))a.push(mayorModule.MAYOR_CATEGORIES[k]+' '+(v>0?'+':'')+v);for(const e of o.effects||[]){const name=KINDS[e.scope]?.name||({all:'ทุกภารกิจ',tourist:'นักท่องเที่ยว',residents:'ประชากร'}[e.scope])||e.scope;a.push(e.kind==='populationBlock'?'งดรับประชาชนใหม่วันนี้':e.kind==='touristBlock'?'งดรับนักท่องเที่ยวใหม่วันนี้':e.kind==='tripDelta'?name+' '+e.value+' บาท วันนี้':name+' ×'+e.value+' วันนี้');}return a.join(' · ')||'ไม่เปลี่ยนแปลง';}
function mayorResultMarkup(i,log,s,progress=''){
 const status=i.status,d=log?.details||{},event=mayorModule.MAYOR_EVENTS.find(x=>x.id===i.eventId),choice=event?.choices?.[i.selected];
 const label=({success:'ดำเนินการสำเร็จ',failed:'ดำเนินการไม่สำเร็จ',expired:'หมดเวลาตัดสินใจ',skipped:'ไม่ได้รับงาน',working:'รับภารกิจแล้ว'})[status]||'ผลการตัดสินใจ';
 const tone=status==='success'?'good':status==='working'||status==='skipped'?'working':'bad';
 let out='<section class="mayor-result" data-tone="'+tone+'"><div class="mayor-result-hero"><div class="mayor-result-symbol">'+mayorIcon(status==='success'?'check':status==='working'?'clock':'close')+'</div><div><small>ผลการตัดสินใจ</small><h3>'+label+'</h3></div></div>';
 if(choice)out+='<div class="mayor-result-choice"><small>คุณเลือก</small><b>'+mayorEsc(choice.title)+'</b></div>';
 out+='<p class="mayor-result-report">'+mayorEsc(log?.report||(status==='working'?'รับภารกิจแล้ว':label))+'</p>';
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


export function createMayorUI({send,showLevel,ready,onOpen}){
 let data={},mode='',viewed=null,last='',requestAt=0;let rail,panel;
 function connect(){if(!document.createElement||!document.body)return;
 rail=document.createElement('nav');rail.id='mayorRail';rail.className='mayor-right-rail';rail.setAttribute('aria-label','เครื่องมือบริหารเมือง');rail.innerHTML=Object.keys(mayorTitles).map(k=>'<button type="button" data-mayor-tab="'+k+'" aria-label="'+mayorTitles[k]+'" title="'+mayorTitles[k]+'" aria-pressed="false"><span class="quick-mode-icon">'+mayorModeIcon(k)+'</span><span class="quick-mode-name">'+({level:'ภารกิจ',status:'นายก',issues:'บริหาร',effects:'สถานะ',history:'ประวัติ'}[k])+'</span></button>').join('');document.body.appendChild(rail);
 panel=document.createElement('aside');panel.id='mayorPanel';panel.hidden=true;document.body.appendChild(panel);
 rail.onclick=e=>{const k=e.target.closest('[data-mayor-tab]')?.dataset.mayorTab;if(k)mode===k?close():open(k);};
 panel.onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const a=b.dataset.mayorAction;if(a==='close')return close();if(a==='back'){viewed=null;last='';return render();}if(a==='level'){close();return showLevel();}if(b.dataset.mayorOpen){viewed=Number(b.dataset.mayorOpen);last='';return render();}if(b.dataset.mayorExplore){b.disabled=true;last='';send({type:'cityAction',op:'explore',category:b.dataset.mayorExplore});return;}if(b.dataset.mayorChoice!=null&&viewed!=null){b.disabled=true;last='';send({type:'cityAction',op:'choose',id:viewed,index:Number(b.dataset.mayorChoice)});}};
 const layout=()=>{const sample=$('cityQuickModes')?.querySelector('button[data-city-shortcut="citizenDashboard"]');if(!sample)return;const r=sample.getBoundingClientRect();rail.style.top=r.top+'px';rail.style.width=r.width+'px';rail.style.maxHeight=Math.max(60,innerHeight-r.top-115)+'px';for(const b of rail.querySelectorAll('button')){b.style.width=r.width+'px';b.style.height=r.height+'px';}panel.style.top=r.top+'px';panel.style.right=(r.width+17)+'px';};window.addEventListener('resize',layout);layout();if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(layout);ro.observe($('cityLeftRail'));}
 }
 function close(){mode='';viewed=null;last='';if(panel)panel.hidden=true;for(const b of rail?.querySelectorAll('button')||[])b.setAttribute('aria-pressed','false');}
 function open(k){if(!ready()||!rail)return;onOpen();mode=k;viewed=null;last='';send({type:'summary'});render();}
 function update(d,full){data=d;if(full){MAYOR_CATEGORIES=d.categories||{};MAYOR_EVENTS=d.mayorDefinitions||[];}if(!rail)return;const badge=rail.querySelector('[data-mayor-tab="issues"]');if(badge)badge.dataset.pending=d.tasks||'';
 if(mode){if(full)render();else if(Date.now()-requestAt>1800){requestAt=Date.now();send({type:'summary'});}}
 }
 function render(){if(!mode||!panel)return;const d=data,s={day:d.mayorDay??0,scores:d.scores||{},issues:d.duties||[],history:d.mayorHistory||[],effects:d.effects||[]};const k=mode;const signature=JSON.stringify([k,viewed,s.day,s.scores,s.issues,s.history,s.effects,d.mayorExplore,Math.floor(d.now/10),d.money,d.level,d.pop,Math.round(d.travel?.average??-1)]);if(last===signature)return;last=signature;const scroll=panel.scrollTop;
 const grade=v=>'<b class="mayor-grade" data-grade="'+mayorGrade(v)+'">'+mayorGrade(v)+'</b>';
 let body='';if(!d.scores)body='<p>กำลังโหลดสถานะนายก…</p>';
 else if(k==='status'){body=Object.entries(MAYOR_CATEGORIES).map(([id,n])=>'<div class="mayor-status-row"><div class="mayor-stat"><span class="mayor-category-label">'+mayorCategoryLabel(id)+'</span><small>'+s.scores[id]+'/100</small>'+grade(s.scores[id])+'</div><div class="mayor-meter" data-grade="'+mayorGrade(s.scores[id])+'"><i style="width:'+s.scores[id]+'%"></i></div></div>').join('');}
 else if(k==='level'){const next=d.level*20,remaining=Math.max(0,next-d.peak);body='<div class="mayor-hero"><div><small>เลเวลเมือง</small><strong>LV '+d.level+' <i>→ '+(d.level+1)+'</i></strong></div><div class="mayor-hero-icon">'+mayorIcon('level')+'</div></div><div class="mayor-section"><div class="mayor-stat"><span>ประชาชนเพิ่มอีก</span><b>'+mayorFmt(remaining)+' คน</b></div><div class="mayor-meter"><i style="width:'+Math.min(100,100*d.peak/Math.max(1,next))+'%"></i></div><div class="mayor-stat"><span>เวลาเดินทางเฉลี่ย</span><b>'+(Number.isFinite(d.travel?.average)?d.travel.average.toFixed(1)+' นาที':'N/A')+'</b></div></div><button class="mayor-primary" data-mayor-action="level">ดูเลเวลและรางวัล</button>';}
 else if(k==='effects'){body=s.effects.length?s.effects.map(e=>'<div class="mayor-effect-row"><div class="mayor-outcomes">'+mayorChips({effects:[e]})+'</div><small>'+mayorIcon('clock')+' ถึง '+timeText(e.expires)+'</small></div>').join(''):'<div class="mayor-empty">'+mayorIcon('effects')+'<span>ไม่มีสถานะพิเศษ</span></div>';if(d.mayorUnpaid)body+='<p>เงินสนับสนุนค้างคืน '+mayorFmt(d.mayorUnpaid)+' บาท</p>';}
 else if(k==='history'){body=s.history.length?s.history.map(h=>'<div class="mayor-effect-row"><div><b>'+mayorEsc(MAYOR_EVENTS.find(x=>x.id===h.eventId)?.title||h.title||'ผลการบริหาร')+'</b><p>'+mayorEsc(h.report||h.status)+'</p><small>'+timeText(h.at)+'</small></div></div>').join(''):'<div class="mayor-empty">'+mayorIcon('history')+'<span>ยังไม่มีประวัติ</span></div>';}
 else if(k==='issues'){const i=s.issues.find(x=>x.id===viewed);if(!i)body=mayorOptionalWorkMarkup(s,d.now,{deadline:()=>d.mayorDeadline??Infinity,exploreRemaining:(_,id)=>d.mayorExplore?.[id]??0});else{const ev=MAYOR_EVENTS.find(x=>x.id===i.eventId)||{title:i.title,story:i.story};const c={money:d.money,travel:d.travel,performance:d.legacyMissionRate,catalog:CATALOG,buildingCounts:d.mayorBuildingCounts||{},capacityNeed:k=>d.demand?.[k],canBuild:(k,n)=>quota(k,d).remaining>=n};body='<div class="mayor-issue-top"><button class="mayor-back" data-mayor-action="back">'+mayorIcon('back')+' รายการงาน</button></div>'+mayorQuestionScoreMarkup(i,s)+'<div class="mayor-story"><div class="mayor-scene"><h3>'+mayorEsc(mayorIssueTitle(i,ev))+'</h3></div>'+(i.status==='pending'?mayorQuestionMarkup(i,ev,c):'')+'</div>';if(i.status==='pending')body+='<div class="mayor-choice-bar"><b>คุณจะตัดสินใจอย่างไร?</b><small>'+mayorIcon('clock')+' ก่อน '+timeText(i.deadline)+'</small></div><div class="mayor-options">'+mayorDisplayOptions(i.choices||[],i).map(o=>mayorChoiceMarkup(o,c,s)).join('')+'</div>';else{const h=s.history.find(h=>h.id===i.id);const t=i.task,progress=t?.kind==='build'?((d.mayorBuildingIds?.[t.key]||[]).filter(x=>!(i.baseline||[]).includes(x)).length+'/'+t.count):t?.kind==='travel'?((Number.isFinite(d.travel?.average)?d.travel.average.toFixed(1):'N/A')+' / '+t.target+' นาที'):t?.kind==='performance'?(Math.round(d.legacyMissionRate||0)+'% / '+t.target+'%'):'';body+=mayorResultMarkup(i,h,s,progress);}}}
 panel.hidden=false;panel.dataset.mode=k;panel.dataset.detail=String(k==='issues'&&viewed!==null);panel.innerHTML='<header><span class="mayor-header-icon">'+mayorModeIcon(k)+'</span><b>'+mayorTitles[k]+'</b><small class="mayor-time">'+mayorIcon('clock')+' '+timeText(d.now||360)+'</small><button class="mayor-close" data-mayor-action="close" aria-label="ปิด">'+mayorIcon('close')+'</button></header><div class="mayor-body">'+body+'</div>';panel.scrollTop=scroll;for(const b of rail.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mayorTab===k));
 }
 return {connect,close,open,update};
}
