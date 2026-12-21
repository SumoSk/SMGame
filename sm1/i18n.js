import {R22_EN} from './locales/r22.js?v=r44.19';
import {R21_EN} from './locales/r21.js?v=r44.19';
// 7.4 preview: presentation-only localization. Never translate save data or game identifiers.
import {R19_EN} from './locales/r19.js?v=r44.19';
let EN={},englishReady,selection=0;
function loadEnglish(){
 return englishReady??=import('./locales/en.js?v=r44.19').then(module=>{EN=module.EN;})
  .catch(error=>{englishReady=null;throw error;});
}
// Headless translation consumers call englishText directly without a language dialog.
if(typeof document==='undefined')await loadEnglish();
import { EN_SUPPORT } from './locales/en-support.js?v=r44.19';
const KEY='smcity-language-v1';
let language='th',observer=null,dialog=null;
const originals=new WeakMap(),attributeOriginals=new WeakMap();
const ATTRS=['title','aria-label','placeholder','alt'];
const roots=["tools","subcategories","buildVariantPopup","dialogContent","inspectContent","toast","citySummaryStats","cityCommandBar","cityQuickModes","cityLevelButton","cityAdvisor","citizensDashboard","touristsDashboard","lessonChoice","planningCoverageControls","toggleDock","missionFailureNotice","cityAiQuotaButton","day","moneyDelta","status","news","hint","mayorRail","mayorScoreHud","mayorPanel","missionDailyAuto","cityLesson","demand","buildDock","buildingQuickActions","landscapeQuickActions","memberGate","cityLevelCelebration","cityName","citySub","cityLeftRail","creatorMenu","trafficPairDashboard","aiPinPopover","travelTotalCount","travelActiveCount","missionMoodCollector","travelTotalDetails","travelActiveDetails","cameraRotateHint","mapLabel","developerChatDialog","developerChatOpen","smcityCreator","guide","cancelMoveBuilding"];
const skip='script,style,[contenteditable],#smcityLanguageDialog,[data-no-localize]';
const days={'จันทร์':'Monday','อังคาร':'Tuesday','พุธ':'Wednesday','พฤหัส':'Thursday','ศุกร์':'Friday','เสาร์':'Saturday','อาทิตย์':'Sunday','วันจันทร์':'Monday','วันอังคาร':'Tuesday','วันพุธ':'Wednesday','วันพฤหัสบดี':'Thursday','วันศุกร์':'Friday','วันเสาร์':'Saturday','วันอาทิตย์':'Sunday','จ.':'Mon','อ.':'Tue','พ.':'Wed','พฤ.':'Thu','ศ.':'Fri','ส.':'Sat','อา.':'Sun'};
// 7.4 hotfix: composed UI text, not simulation or saved identifiers.
const HOTFIX_EN=Object.freeze({
 'สร้างถนนเล็ก':'Build small road',
 'สร้างถนนกลาง':'Build medium road',
 'สร้างถนนใหญ่':'Build large road',
 'อาคารจะวางทับพื้นที่ถนนไม่ได้':'Buildings cannot overlap roads.',
 'ขณะนี้':'Now',
 'เมื่อวาน':'Yesterday',
 'เรียงตามเวลาติดรวม':'Sort by congestion time',
 'เรียงตามจำนวนรถ':'Sort by vehicle count',
 'แชทผู้พัฒนา':'Dev chat'
});
const CLEANUP_EN=Object.freeze({
  "รอตารางกิจกรรม": "Awaiting activity schedules",
  "เมื่อมีประชาชนและแผนเดินทาง จะเห็นช่วงเวลาได้ที่นี่": "Peak times will appear once residents have travel plans.",
  "เมื่อมีนักท่องเที่ยวและแผนเดินทาง จะเห็นช่วงเวลาได้ที่นี่": "Peak times will appear once tourists have travel plans.",
  "🧱 เมืองควรเตรียมอะไร": "🧱 What the city needs",
  "🧱 เตรียมที่เที่ยวและที่พัก": "🧱 Attractions and accommodation needs",
  "แผนทั้งรอบ + สถานะตอนนี้": "Cycle forecast + current status",
  "จำนวนกิจกรรมที่เริ่มตามตารางในแต่ละชั่วโมง รวมกลับบ้าน · สีเข้ม = มีกิจกรรมมากในประเภทนั้น · เลื่อนดูได้ถึงเช้าวันถัดไป": "Scheduled activity starts per hour, including trips home. Darker cells mean more activities of that type. Scroll to the next morning.",
  "เป็นประมาณการจากตารางชีวิต ไม่ใช่ประวัติการใช้บริการจริง และจะเปลี่ยนเมื่อแผนเปลี่ยน": "Estimates from life schedules, not actual service usage. Updated when plans change.",
  "เป็นประมาณการจากตารางชีวิต ไม่ใช่ประวัติการใช้บริการจริง และจะเปลี่ยนเมื่อแผนเปลี่ยน · ไม่รวมผู้ที่จะเข้าเมืองในอนาคต": "Estimates from life schedules, not actual service usage. Updated when plans change; excludes future arrivals.",
  "🏢 ไปทำงาน": "🏢 Work",
  "🍜 ร้านอาหาร": "🍜 Restaurants",
  "🛍️ ร้านค้า": "🛍️ Shops",
  "🏬 ห้างสรรพสินค้า": "🏬 Shopping malls",
  "🌳 สวนสาธารณะ": "🌳 Parks",
  "🎵 ผับ": "🎵 Pubs",
  "🎲 คาสิโน": "🎲 Casinos",
  "🛎️ โรงแรม": "🛎️ Hotels",
  "🏡 กลับบ้าน": "🏡 Return home",
  "เตรียมไว้": "Available",
  "ยังไม่มี": "Not available",
  "ไปทำงาน": "Work",
  "กลับบ้าน": "Return home",
  "ทำงาน": "Work",
  "ไม่มีคำสั่งทันเวลา ต้องเบิกงบสำรอง": "No decision was made in time; emergency reserves were needed.",
  "ข้อร้องเรียนเพิ่มขึ้นเพราะไม่ได้รับคำตอบ": "Complaints increased because no response was given.",
  "เมืองถูกตำหนิว่าขาดการประสานงาน": "The city was criticized for poor coordination.",
  "ชุมชนไม่ได้คำตอบและร้องเรียนต่อสื่อ": "The community received no response and contacted the media.",
  "ข้อร้องเรียนแพร่กระจายโดยไม่มีคำชี้แจง": "Complaints spread without an official explanation.",
  "ข่าวถูกเผยแพร่โดยไม่มีคำชี้แจง": "The news was published without an official explanation.",
  "เหตุการณ์กลายเป็นข่าว ทั้งสองฝ่ายไม่พอใจ": "The incident made the news, leaving both sides dissatisfied.",
  "ขอให้เจ้าหน้าที่ตรวจเอกสารก่อนรับ": "Ask officials to review the documents before accepting.",
  "เอกสารผ่านการตรวจและเงินถูกโอนเข้าคลัง": "The documents passed review and the funds were transferred to the treasury.",
  "ขอให้ส่งรายละเอียดการใช้งานก่อน": "Request usage details first.",
  "เอกสารครบและเมืองได้รับโควตาตามสิทธิ์": "The paperwork was complete and the city received its eligible allocation.",
  "฿ เงิน 1 ล้าน": "฿ 1 million",
  "🏎️ รถ F1 ทั้ง 4 แบบ": "🏎️ All 4 F1 car types",
  "✦ แยก AI +1 โควต้า": "✦ +1 AI junction credit",
  "ใช้ 1 โควต้าแทนเงิน 1,000,000 บาทได้ที่ทางแยกที่ยังไม่มี AI · ถอด AI เพื่อคืนโควต้าไปติดตั้งที่แยกอื่นฟรี · โควต้าไม่หมดอายุ": "Use one credit instead of ฿1,000,000 at a junction without AI. Remove AI to reclaim the credit and install it elsewhere for free. Credits never expire.",
  "ทุกทริปน้ำหนักเท่ากัน · ถึงสาย = ไม่สำเร็จ · ต่ำกว่า 80% งดรับนักท่องเที่ยว ต่ำกว่า 70% งดรับประชาชนเพิ่ม": "All trips count equally. Late arrival means failure. Below 80%, tourist arrivals stop; below 70%, new resident arrivals stop.",
  "ภาษีปกติ 500 บาท ทำงานสาย 400 บาท พลาดงาน 250 บาท กิจกรรมอื่นไม่ลดภาษี ถนนหลักไม่มีค่าดูแล": "Standard tax: ฿500; late to work: ฿400; missed work: ฿250. Other activities do not reduce tax. Main roads have no maintenance cost.",
  "วินาที/บล็อก = เวลาเดินทางรวมของเที่ยวที่ถึง × 60 ÷ ระยะทางรวมที่วัดได้": "Seconds per tile = total travel time of completed trips × 60 ÷ total measured distance.",
  "เริ่มเมืองบนเกาะภูเก็ต พร้อมถนนหลัก 8 เลนและเงิน 500,000 บาท": "Start a city on Phuket Island with an eight-lane main road and ฿500,000.",
  "โอกาสออกรางวัลแต่ละประเภทเท่ากัน · 1 กล่องต่อ 1 เลเวล": "All reward types have equal odds · One crate per level",
  "กิจกรรมตามแผน": "Scheduled activities",
  "รอจริง": "Currently waiting",
  "มากสุด": "Peak",
  "ตำแหน่งงาน": "Jobs",
  "ความจุ": "Capacity",
  "ว่างตอนนี้": "Free now"
});

const RUNTIME_EN=Object.freeze({
  "ติดตั้งแล้ว · ปรับไฟตามคิวรถ": "Installed · Adapts signals to traffic queues",
  "ปรับไฟอัตโนมัติตามคิวรถ": "Automatically adjust signals to traffic queues",
  "ดูสถานะทางแยก": "Junction status",
  "อัปเกรด AI": "Upgrade AI",
  "🔴 กำลังบันทึก · กลับไปเล่นได้เลย": "🔴 Recording · You can resume playing",
  "บันทึกหยุดแล้ว": "Recording stopped",
  "พร้อมเริ่มบันทึก": "Ready to record",
  "เดินทางมาถึง": "Arrivals",
  "🏡 เพื่อนบ้าน": "🏡 Residents",
  "🛎️ ผู้เข้าพัก": "🛎️ Guests",
  "👷 ทีมงาน": "👷 Staff",
  "✨ ผู้ใช้บริการ": "✨ Visitors",
  "รื้ออาคาร · ฟรี": "Demolish building · Free",
  "บุคลิก": "Personality",
  "ติดตามรถและเส้นทาง": "Track vehicle and route",
  "ออกทำงานวันนี้": "Departed for work today",
  "จำนวนเลน": "Lanes",
  "ความจุจริง": "Actual capacity",
  "รถในช่องนี้": "Vehicles in this tile",
  "ฟรี": "Free",
  "ทางแยก": "Junction",
  "สี่แยก · ไฟจราจร": "Four-way junction · Traffic signals",
  "สามแยก · ไฟจราจร": "Three-way junction · Traffic signals",
  "ปลายถนน · กลับรถได้": "Road end · U-turn allowed",
  "ทางตัน · ยังเชื่อมไม่สมบูรณ์": "Dead end · Incomplete connection",
  "ถนนต่อเนื่อง": "Continuous road",
  "ภาษีประชาชน / วัน": "Resident tax / day",
  "ภาษีธุรกิจ / วัน": "Business tax / day",
  "ท่องเที่ยวรับจริงวันนี้": "Actual tourism revenue today",
  "ค่าดูแลทั้งหมด / วัน": "Total maintenance / day",
  "สุทธิ / วัน": "Net / day",
  "ที่ว่างในบ้าน": "Housing vacancies",
  "ตำแหน่งงานทั้งหมด": "Total jobs",
  "รถทั้งหมด": "Total vehicles",
  "กำลังรอ": "Waiting",
  "ความคล่องตัว": "Traffic flow",
  "เดินทางในเมือง": "City travel",
  "สถานะเวลา": "Timing status",
  "รอบเมื่อวาน · 06:00–06:00": "Previous cycle · 06:00–06:00",
  "รอบวันนี้ · 06:00–06:00": "Current cycle · 06:00–06:00",
  "◈ บันทึกการเดินทาง · แสดงไม่เกิน 35 รายการ": "◈ Travel log · Up to 35 entries",
  "เก็บเหตุผลจากถนนและลานจอด · กดเอารถออกเพื่อส่งรายงาน": "Record road and parking causes · Remove a vehicle to submit a report",
  "ไม่บันทึกหลักฐานและไม่ส่งรายงาน · เกมทำงานปกติ": "No evidence recorded or reports submitted · Game runs normally",
  "ไม่มี": "None",
  "/ ไม่สำเร็จ": " / Failed",
  "คัน / ช่อง": "vehicles / tile"
});

const BUILD_EN=Object.freeze({
  "สร้างตึกขั้นก่อนหน้า 1 ตึก จะได้สิทธิ์สร้างตึกนี้ 1 ตึกค่ะ": "Build one building of the previous tier to unlock one of this tier.",
  "กางแถบเครื่องมือ": "Expand construction tools",
  "หุบแถบเครื่องมือ": "Collapse construction tools",
  "ปิดรายการตกแต่ง": "Close decorations",
  "ปิดรายการขนาด": "Close size options",
  "เลือกขนาดอาคาร": "Choose building size",
  "วงอ้างอิงสำหรับวางอาคาร": "Building planning radius",
  "อาคารหมวดนี้": "Buildings in this category",
  "บ้านพัก": "Housing",
  "ระยะฐาน · 20 คน": "Base radius · 20 people",
  "ความเข้มสีน้ำเงิน": "Blue overlay opacity",
  "ขนาดวงเปลี่ยนตามจำนวนคนที่อาคารรองรับ": "Radius scales with building capacity",
  "ระยะฐานของวงอ้างอิงสำหรับความจุ 20 คน หน่วยช่อง": "Reference radius for 20 people, in tiles",
  "ความเข้มสีน้ำเงินของวงอ้างอิง เปอร์เซ็นต์": "Blue reference overlay opacity, percent",
  "ซ่อนวงอ้างอิง": "Hide reference radius",
  "วางแผน ·": "Plan ·",
  "เครื่องมือของหมวดที่เลือก": "Tools for selected category",
  "หมวดย่อย": "Subcategories",
  "เครื่องมือที่เลือกได้": "Available tools",
  "หมวดเครื่องมือหลัก": "Main tool categories",
  "✕ ยกเลิกย้ายอาคาร": "✕ Cancel moving building",
  "แตะเพื่อวางทีละชิ้น": "Tap to place one item",
  "แตะซ้ำเพื่อวนเลือกชิ้นที่ซ้อนกัน": "Tap again to cycle overlapping items",
  "ยึดกึ่งกลางช่อง · กดเพื่อปิด": "Snap to tile center · Tap to disable",
  "วางอิสระละเอียด 0.01 ช่อง · กดเพื่อเปิด": "Free placement to 0.01 tiles · Tap to enable",
  "แตะเพื่อลบต้นไม้ที่ปลูก หรือเว้นบริเวณต้นไม้อัตโนมัติ": "Tap to remove planted trees or clear automatic trees",
  "ตกแต่งฟรี": "Free decor",
  "ไม่มีค่ารื้อ": "No demolition cost",
  "Snap: เปิด": "Snap: On",
  "Snap: ปิด": "Snap: Off",
  "จับ/ย้ายของตกแต่ง": "Select / move decor",
  "ปลูกเป็นแนว": "Plant in rows",
  "ปลูกเป็นกลุ่ม": "Plant in groups",
  "ลบต้นไม้": "Remove trees",
  "♠ คาสิโน": "♠ Casino",
  "▣ โรงแรม": "▣ Hotel",
  "⌂ บ้าน": "⌂ Home",
  "▤ ร้านค้า": "▤ Shop",
  "♨ ร้านอาหาร": "♨ Restaurant",
  "▥ ห้าง": "▥ Mall",
  "▥ สำนักงาน": "▥ Office",
  "⚙ โรงงาน": "⚙ Factory",
  "♧ สวน": "♧ Park",
  "♫ ผับ": "♫ Pub",
  "🌳 ต้นไม้": "🌳 Trees",
  "🌺 ดอกไม้และแปลงดอก": "🌺 Flowers and flowerbeds",
  "🪴 ไม้พุ่มและกระถาง": "🪴 Shrubs and planters",
  "🌵 พืชทะเลทราย": "🌵 Desert plants",
  "💧 บ่อน้ำและน้ำตก": "💧 Ponds and waterfalls",
  "🪨 หินและสวนกรวด": "🪨 Rocks and gravel gardens",
  "🧱 พื้นทางเดินและรั้ว": "🧱 Paths and fences",
  "🚏 อุปกรณ์ริมถนน": "🚏 Roadside fixtures",
  "💡 โคมไฟ": "💡 Lights",
  "🗿 งานศิลป์และรูปปั้น": "🗿 Art and statues",
  "🏪 ร้านค้าไทย": "🏪 Thai shops",
  "🏭 เขตโรงงาน": "🏭 Industrial area",
  "🛕 วัดไทย": "🛕 Thai temples",
  "🏯 แลนด์มาร์กไทย": "🏯 Thai landmarks",
  "🌱 สวนและธรรมชาติ": "🌱 Gardens and nature",
  "✋ จัดวางและลบ": "✋ Place and remove",
  "🏡 บ้าน": "🏡 Home",
  "🏢 สำนักงาน": "🏢 Office",
  "🏭 โรงงาน": "🏭 Factory",
  "🛍️ ร้านค้า": "🛍️ Shop",
  "🍜 ร้านอาหาร": "🍜 Restaurant",
  "🏬 ห้าง": "🏬 Mall",
  "🌳 สวน": "🌳 Park",
  "🎵 ผับ": "🎵 Pub",
  "🎲 คาสิโน": "🎲 Casino",
  "🛎️ โรงแรม": "🛎️ Hotel"
});

function constructionEnglish(t){
 let m;
 const lookup=x=>R19_EN[x]??BUILD_EN[x]??RUNTIME_EN[x]??CLEANUP_EN[x]??HOTFIX_EN[x]??EN[x]??EN_SUPPORT[x];
 const n='[\\d,.]+';
 if((m=t.match(/^ต้องสร้าง(.+?)เพิ่มอีก 1 ตึก เพื่อปลดล็อก(.+?) 1 ตึก$/))&&lookup(m[1])&&lookup(m[2]))return 'Build 1 more '+lookup(m[1]).toLowerCase()+' to unlock 1 '+lookup(m[2]).toLowerCase();
 if((m=t.match(/^ยังสร้าง(.+?)ไม่ได้$/))&&lookup(m[1]))return 'Cannot build '+lookup(m[1]).toLowerCase()+' yet';
 if((m=t.match(/^สร้าง(.+?)(แล้ว)?$/))&&lookup(m[1]))return m[2]?'Built '+lookup(m[1]).toLowerCase():'Build '+lookup(m[1]).toLowerCase();
 if((m=t.match(/^เปิด(.+?)ใหม่(?: · เพิ่ม ([\d,.]+) งาน)?$/))&&lookup(m[1]))return 'New '+lookup(m[1]).toLowerCase()+' opened'+(m[2]?' · '+m[2]+' jobs added':'');
 if((m=t.match(/^สร้างฟรี ×([\d,.]+)$/)))return 'Free build ×'+m[1];
 if((m=t.match(/^สร้างถนนแล้ว · (฿[\d,.]+)$/)))return 'Road built · '+m[1];
 if((m=t.match(/^ค่าก่อสร้าง (฿[\d,.]+)( \(ใช้สิทธิ์สร้างฟรี 1 แห่ง\))? · ค่าดูแล (฿[\d,.]+) \/ วัน$/)))return 'Construction cost '+m[1]+(m[2]?' (uses 1 free building credit)':'')+' · Maintenance '+m[3]+' / day';
 if((m=t.match(/^พื้นที่รวมลานจอด ([\d,.]+) × ([\d,.]+) ช่อง · ที่จอด ([\d,.]+) คัน$/)))return 'Plot incl. parking: '+m[1]+' × '+m[2]+' tiles · '+m[3]+' parking spaces';
 if((m=t.match(/^รองรับ(ผู้พัก|ผู้อยู่อาศัย) ([\d,.]+) คน$/)))return 'Capacity: '+m[2]+' '+(m[1]==='ผู้พัก'?'guests':'residents');
 if((m=t.match(/^([\d,.]+) ตำแหน่งงาน(?: · บริการ ([\d,.]+) คน)?$/)))return m[1]+' jobs'+(m[2]?' · Service capacity '+m[2]:'');
 if((m=t.match(/^(.+?) · แปลง ([\d,.]+)×([\d,.]+) · ที่จอด ([\d,.]+) คัน · (฿[\d,.]+|สร้างฟรี ×[\d,.]+) · ค่าดูแล (฿[\d,.]+) \/ วัน · เกมช่วยจัดตำแหน่งติดถนนใกล้เมาส์หรือนิ้ว$/))&&lookup(m[1]))return lookup(m[1])+' · Plot '+m[2]+'×'+m[3]+' · Parking '+m[4]+' · '+(m[5].startsWith('฿')?m[5]:constructionEnglish(m[5]))+' · Maintenance '+m[6]+' / day · Automatically aligns to a nearby road';
 if((m=t.match(/^ลากเพื่อปลูกเป็น(แถว|กลุ่ม) · (.+)$/))&&lookup(m[2]))return 'Drag to plant '+(m[1]==='แถว'?'a row':'a group')+' · '+lookup(m[2]);
 return undefined;
}

function runtimeEnglish(t){
 let m;
 if((m=t.match(/^(\d[\d,.]*) คัน \/ ช่อง$/)))return m[1]+' vehicles / tile';
 if((m=t.match(/^\/ ([\d,.]+) คน$/)))return '/ '+m[1]+' people';
 if((m=t.match(/^ช่วยเหลือ \+(฿[\d,.]+)$/)))return 'Assist +'+m[1];
 if((m=t.match(/^คืนค่าแนะนำแล้ว ([\d,.]+) แยก · กลับสู่ไฟอัตโนมัติทั้งหมด$/)))return 'Restored recommended timings at '+m[1]+' junctions · All returned to automatic signals';
 if((m=t.match(/^Performance ([\d.]+)% · ระบบหยุดรับคนย้ายเข้าเมื่อPerformance ต่ำกว่า 70%$/)))return 'Performance '+m[1]+'% · New resident arrivals stop below 70%';
 if((m=t.match(/^ประมาณการรายรับสุทธิติดลบ (฿[\d,.]+) ต่อวัน$/)))return 'Estimated net deficit '+m[1]+' per day';
 if((m=t.match(/^พบมากสุด: (.+) \(([\d,.]+) คน\)$/)))return 'Most common: '+englishText(m[1])+' ('+m[2]+' people)';
 if((m=t.match(/^([\d,.]+) คัน(?: · รอเฉลี่ย ([\d,.]+) นาที)?(?: · ค้างผิดปกติ ([\d,.]+) คัน)?$/)))return m[1]+' vehicles'+(m[2]?' · Average wait '+m[2]+' min':'')+(m[3]?' · '+m[3]+' abnormal stalls':'');
 if((m=t.match(/^เวลา (.+?) น\.(?: · กำหนดถึง (.+?) น\.)?$/)))return 'Time '+m[1]+(m[2]?' · Due '+m[2]:'');
 if((m=t.match(/^(.+) · รอจราจร ([\d,.]+) นาที$/)))return englishText(m[1])+' · Traffic wait '+m[2]+' min';
 if((m=t.match(/^ชีวิตประชาชน #(\d+)$/)))return 'Citizen life #'+m[1];
 if((m=t.match(/^ยกเลิกเที่ยวเดินทาง · อยู่(.+)$/)))return 'Trip cancelled · At '+englishText(m[1]);
 if((m=t.match(/^คุณบริหารด้าน(.+)ติด F$/)))return 'Grade F in '+englishText(m[1]);
 return undefined;
}

function lifeEnglish(t){
 let m;
 const n='[\\d,.]+', time='\\d{2}:\\d{2}–\\d{2}:\\d{2}';
 const kinds={'ไปทำงาน':'Work','ทำงาน':'Work','ร้านอาหาร':'Restaurants','ร้านค้า':'Shops','ห้างสรรพสินค้า':'Shopping malls','สวนสาธารณะ':'Parks','ผับ':'Pubs','คาสิโน':'Casinos','โรงแรม':'Hotels','กลับบ้าน':'Return home'};
 const kindLabel=k=>kinds[k]??EN[k]??EN_SUPPORT[k];
 if((m=t.match(/^🗓️\s*แผนกิจกรรมของ\s*([\d,.]+) \/ ([\d,.]+) คนที่ยังอยู่ในระบบ(?: · ([\d,.]+) กิจกรรมยังไม่ระบุอาคาร)?$/u)))return '🗓️ Activity plans for '+m[1]+' / '+m[2]+' people in the city'+(m[3]?' · '+m[3]+' activities without an assigned building':'');
 if((m=t.match(/^([\d,.]+) กิจกรรมตามแผน(?: · มากสุด (\d{2}:\d{2}–\d{2}:\d{2}))?$/)))return m[1]+' scheduled activities'+(m[2]?' · Peak '+m[2]:'');
 if((m=t.match(/^([\d,.]+) อาคาร · (ตำแหน่งงาน|ความจุ) ([\d,.]+) · ว่างตอนนี้ ([\d,.]+)$/)))return m[1]+' buildings · '+(m[2]==='ตำแหน่งงาน'?'Jobs':'Capacity')+' '+m[3]+' · Free now '+m[4];
 if((m=t.match(/^รอจริง ([\d,.]+)$/)))return 'Currently waiting: '+m[1];
 if((m=t.match(/^มากสุด (\d{2}:\d{2}–\d{2}:\d{2})$/)))return 'Peak '+m[1];
 if((m=t.match(/^(.+?) (\d{2}:\d{2}–\d{2}:\d{2}) · ([\d,.]+) กิจกรรม$/))&&kindLabel(m[1]))return kindLabel(m[1])+' '+m[2]+' · '+m[3]+' activities';
 if((m=t.match(/^([\d,.]+) กิจกรรม · (.+)$/))){
  const parts=m[2].split(' · ').map(part=>{const x=part.match(/^(.+?) ([\d,.]+)$/);return x&&kindLabel(x[1])?kindLabel(x[1])+' '+x[2]:null;});
  if(parts.every(Boolean))return m[1]+' activities · '+parts.join(' · ');
  if(!m[2].trim())return m[1]+' activities';
 }
 if((m=t.match(/^([\d,.]+) กิจกรรม ·$/)))return m[1]+' activities';
 if((m=t.match(/^โควต้าสร้างได้อีก ([\d,.]+) ตึก$/)))return m[1]+' building credits remaining';
 if((m=t.match(/^ประชากรสูงสุด ([\d,.]+) \/ ([\d,.]+) คน$/)))return 'Peak population '+m[1]+' / '+m[2];
 if((m=t.match(/^ภารกิจขณะนี้ ([\d.]+|NaN)% · เกณฑ์ ≥80%$/)))return 'Current mission success '+(m[1]==='NaN'?'—':m[1]+'%')+' · Target ≥80%';
 if((m=t.match(/^เปิดกล่อง \(([\d,.]+) กล่อง\) ✨$/)))return 'Open crate ('+m[1]+') ✨';
 if((m=t.match(/^รอรถติด ([\d,.]+) นาทีเกม$/)))return 'Waiting in traffic for '+m[1]+' game minutes';
 if((m=t.match(/^Performance(ต่ำมาก|ต่ำ) · ปัญหาล่าสุด: (.+)$/)))return (m[1]==='ต่ำมาก'?'Very low performance':'Low performance')+' · Latest issue: '+englishText(m[2]);
 if((m=t.match(/^เรื่องร้องเรียนค้าง ([\d,.]+) เรื่อง$/)))return m[1]+' unresolved complaints';
 return undefined;
}

function composedEnglish(t){
 let m;
 if((m=t.match(/^ความยาว ([\d,.]+) ช่อง · ([\d,.]+) เลน$/)))return 'Length '+m[1]+' tiles · '+m[2]+' lanes';
 if((m=t.match(/^ค่าก่อสร้าง (฿[\d,.]+)$/)))return 'Construction cost '+m[1];
 if((m=t.match(/^บันทึกเมือง วันที่ ([\d,]+)$/)))return 'City journal · Day '+m[1];
 if((m=t.match(/^(เรื่องราวของวันนี้ยังเดินต่อ|จบอีกหนึ่งวันของเมืองเรา) · (06:00–06:00)$/)))return EN[m[1]]+' · '+m[2];
 if((m=t.match(/^(🪙\s*)?เหรียญเมือง · (เงินในเมืองเพิ่มขึ้น|เงินในเมืองลดลง|เงินในเมืองยังไม่เปลี่ยน)$/u)))return (m[1]||'')+'City coins · '+EN[m[2]];
 if((m=t.match(/^เฉพาะเที่ยวระหว่างอาคาร · (รถที่รออย่างน้อย 3 นาทีเกมหรือค้างอยู่|ข้อมูลวันที่เก็บไว้ก่อนหน้า|สะสมทุก 5 นาทีเกม ตั้งแต่เริ่มเก็บข้อมูล) · แตะรายการเพื่อโฟกัสอาคารบนแผนที่$/))){
  const period={'รถที่รออย่างน้อย 3 นาทีเกมหรือค้างอยู่':'Vehicles waiting at least 3 game minutes or stalled','ข้อมูลวันที่เก็บไว้ก่อนหน้า':'Recorded previous-day data','สะสมทุก 5 นาทีเกม ตั้งแต่เริ่มเก็บข้อมูล':'Accumulated every 5 game minutes since tracking began'};
  return 'Inter-building trips only · '+period[m[1]]+' · Tap a route to focus buildings on the map';
 }
 return undefined;
}
export function englishText(value){
 if(typeof value!=='string'||!/[\u0e00-\u0e7f]/.test(value))return value;
 const trimmed=value.trim();let out=R22_EN[trimmed]??R21_EN[trimmed]??R19_EN[trimmed]??BUILD_EN[trimmed]??RUNTIME_EN[trimmed]??CLEANUP_EN[trimmed]??HOTFIX_EN[trimmed]??EN[trimmed]??EN_SUPPORT[trimmed]??composedEnglish(trimmed)??lifeEnglish(trimmed)??runtimeEnglish(trimmed)??constructionEnglish(trimmed);
 if(out===undefined){
  const tax=trimmed.match(/^(ภาษี|อัตราภาษี|ภาษีประมาณการ) ([0-9.,]+%)$/);
  if(tax)return value.replace(trimmed,(tax[1]==='ภาษีประมาณการ'?'Est. tax ':'Tax ')+tax[2]);
  const avg=trimmed.match(/^([0-9.,]+) นาที ÷ ([0-9,]+) เที่ยว$/);
  if(avg)return value.replace(trimmed,avg[1]+' min ÷ '+avg[2]+(avg[2]==='1'?' trip':' trips'));
  const longest=trimmed.match(/^(#[0-9,]+ · (?:≥ )?[0-9.,]+) นาที$/);
  if(longest)return value.replace(trimmed,longest[1]+' min');
  const trips=trimmed.match(/^([0-9,]+) เที่ยว · จบแล้ว ([0-9,]+) · ค้าง ([0-9,]+) · ยกเลิก ([0-9,]+)$/);
  if(trips)return value.replace(trimmed,trips[1]+' trips · '+trips[2]+' completed · '+trips[3]+' active · '+trips[4]+' cancelled');
  const reasons={'ไม่ทราบสาเหตุย้อนหลัง':'Unknown historical reason','ข้อมูลก่อนเริ่มบันทึกสาเหตุ':'Recorded before failure logging','หุบสาเหตุไม่สำเร็จ':'Collapse failure reasons','แสดงสาเหตุไม่สำเร็จ':'Show failure reasons','ยกเลิกกิจกรรม':'Activity cancelled','ไม่สามารถใช้บริการได้':'Service unavailable','เวลาใช้บริการไม่เพียงพอก่อนปิด':'Not enough time before closing','สถานบริการปิดแล้ว':'Venue closed','ถึงหลังเวลาที่กำหนด':'Arrived after the deadline','เลยเวลาทำกิจกรรม':'Activity deadline passed','เดินทางไม่ทันก่อนสิ้นวัน':'Did not arrive before day end','การเดินทางไม่สำเร็จ':'Trip failed','ไม่มีอาคาร':'No building available','ปิดบริการ':'Service closed','ระบบควบคุมสัญญาณจราจรอัจฉริยะ':'Intelligent traffic signal control','จุด':'credits','ครั้ง':'times'};
  if(Object.hasOwn(reasons,trimmed))return value.replace(trimmed,()=>reasons[trimmed]);
  const categories={'ที่ทำงาน':'Work','บ้าน':'Home','โรงงาน':'Factory','ร้านอาหาร':'Restaurant','ห้าง':'Mall','สวน':'Park','ผับ':'Pub'};
  for(const [k,en] of Object.entries(categories)){for(const [suffix,t] of Object.entries({'ไม่พอ':' unavailable','ปิด':' closed','ไปไม่ถึง':' unreachable','ที่จอดเต็ม':' parking full','สาย':' late','หมดเวลา':' out of time','ยกเลิก':' cancelled'})){if(trimmed===k+suffix)return value.replace(trimmed,()=>en+t);}if(trimmed==='ที่จอด'+k+'ไม่พอ')return value.replace(trimmed,()=>en+' parking shortage');}
  const day=trimmed.match(/^(.+?)\s*·\s*วันที่\s*(\d+)$/);
  const count=trimmed.match(/^([\d,.]+)\s*(คน|ช่อง|ขนาด|รายการ|เลน|ครั้ง)$/);
  if(day&&days[day[1]])out=days[day[1]]+' · Day '+day[2];
  else if(count)out=count[1]+' '+({'คน':'people','ช่อง':'tiles','ขนาด':'sizes','รายการ':'items','เลน':'lanes','ครั้ง':'trips'}[count[2]]);
  else if(trimmed.startsWith('เลือกขนาด')&&EN[trimmed.slice('เลือกขนาด'.length)])out='Choose '+EN[trimmed.slice('เลือกขนาด'.length)].toLowerCase()+' size';
  else if(trimmed.startsWith('เลือก')&&EN[trimmed.slice('เลือก'.length)])out='Choose '+EN[trimmed.slice('เลือก'.length)].toLowerCase();
  else {
   let m;
   if((m=trimmed.match(/^ซื้อที่ดินแปลง (.+) · (฿[\d,]+)\?$/)))return value.replace(trimmed,()=>`Buy land tile ${m[1]} · ${m[2]}?`);
   if((m=trimmed.match(/^ซื้อแปลง (.+) แล้ว$/)))return value.replace(trimmed,()=>`Purchased tile ${m[1]}`);
   if((m=trimmed.match(/^ภารกิจ(นักท่องเที่ยว)?ไม่สำเร็จ · (.+) · (.+)$/)))return value.replace(trimmed,()=>`${m[1]?'Tourist mission failed':'Mission failed'} · ${englishText(m[2])} · ${englishText(m[3])}`);
   if((m=trimmed.match(/^😡 (.+)$/)))return value.replace(trimmed,()=>`😡 ${englishText(m[1])}`);
   if((m=trimmed.match(/^รถรอ ([\d,]+) คัน$/)))return value.replace(trimmed,()=>`${m[1]} vehicles waiting`);
   if((m=trimmed.match(/^ประชาชน ([\d,]+) คน · งาน ([\d,]+) ตำแหน่ง$/)))return value.replace(trimmed,()=>`${m[1]} residents · ${m[2]} jobs`);
   if((m=trimmed.match(/^เพิ่มประชาชนอีก ([\d,]+) คน · ภารกิจ 80%$/)))return value.replace(trimmed,()=>`Add ${m[1]} residents · 80% missions`);
   if((m=trimmed.match(/^เลเวล (\d+)$/)))return value.replace(trimmed,()=>`Level ${m[1]}`);
   if((m=trimmed.match(/^อีก ([\d,]+) คน$/)))return value.replace(trimmed,()=>`${m[1]} more residents`);
   if((m=trimmed.match(/^แยก #(\d+)( · ติดตั้ง AI)?$/)))return value.replace(trimmed,()=>`Junction #${m[1]}${m[2]?' · Install AI':''}`);
   if((m=trimmed.match(/^SMCITY · วันที่ (\d+)$/)))return value.replace(trimmed,()=>`SMCITY · Day ${m[1]}`);
   if((m=trimmed.match(/^SMCITY · เลเวลเมือง (\d+)$/)))return value.replace(trimmed,()=>`SMCITY · City level ${m[1]}`);
   if((m=trimmed.match(/^(.+?) · ความจุ ([\d,]+) \/ จอง ([\d,]+) \/ ขาด ([\d,]+)$/)))return value.replace(trimmed,()=>`${englishText(m[1])} · Capacity ${m[2]} / Reserved ${m[3]} / Needed ${m[4]}`);
   if((m=trimmed.match(/^เขียนทับเซฟออนไลน์ช่อง (\d+)\?$/)))return value.replace(trimmed,()=>`Overwrite online save slot ${m[1]}?`);
   if((m=trimmed.match(/^โหลดเซฟช่อง (\d+)\?$/)))return value.replace(trimmed,()=>`Load save slot ${m[1]}?`);
   if((m=trimmed.match(/^ลบเซฟช่อง (\d+) ถาวร\?$/)))return value.replace(trimmed,()=>`Permanently delete save slot ${m[1]}?`);
   if((m=trimmed.match(/^(.+?) · (\d+) กิจกรรม$/)))return value.replace(trimmed,()=>`${englishText(m[1])} · ${m[2]} activities`);
   const errorPrefixes={'เข้าสู่ระบบไม่ได้:':'Could not sign in:','บันทึกเมืองไม่สำเร็จ:':'Could not save city:'};
   const errorPrefix=Object.keys(errorPrefixes).find(k=>trimmed.startsWith(k));
   if(errorPrefix)return value.replace(trimmed,()=>errorPrefixes[errorPrefix]+' '+englishText(trimmed.slice(errorPrefix.length).trim()));
   if((m=trimmed.match(/^เซิร์ฟเวอร์เซฟเกมตอบกลับ (\d+)$/)))return value.replace(trimmed,'Save server returned HTTP '+m[1]);
   if((m=trimmed.match(/^ดาวน์โหลดเซฟไม่สำเร็จ \(([^)]+)\)$/)))return value.replace(trimmed,'Save download failed ('+m[1]+')');
   if((m=trimmed.match(/^เลเวล (\d+) · ต้องมีประชากรสูงสุด (\d+) คน \(อีก (\d+) คน\) และภารกิจสำเร็จอย่างน้อย 80% ณ ขณะนี้ · คะแนน (.+) · กล่องที่ยังไม่เปิด (\d+)$/)))return value.replace(trimmed,'Level '+m[1]+' · Peak population target '+m[2]+' ('+m[3]+' more) · At least 80% current mission success · Score '+m[4]+' · Unopened boxes '+m[5]);
   if((m=trimmed.match(/^รถเดินทาง (\d+) คัน · รอคิว (\d+) คัน · คลิกที่รถเพื่อดูชีวิตประชาชน$/)))return value.replace(trimmed,'Traveling vehicles '+m[1]+' · Queued '+m[2]+' · Select a vehicle to view resident life');
   if((m=trimmed.match(/^รถรอเส้นทาง (\d+) คัน · ข้อมูลเมือง → รายงานเมือง$/)))return value.replace(trimmed,'Vehicles awaiting routes '+m[1]+' · City data → City report');
   if((m=trimmed.match(/^รถ (\d+) คันรอบนถนนอย่างน้อย 24 นาทีในเกม$/)))return value.replace(trimmed,m[1]+' vehicles waiting on roads for at least 24 game minutes');
   if((m=trimmed.match(/^เพิ่มตำแหน่งงานให้คนว่างงาน (\d+) คน เช่น สำนักงาน โรงงาน หรือธุรกิจบริการ$/)))return value.replace(trimmed,'Add jobs for '+m[1]+' unemployed residents, such as offices, factories or service businesses');
   if((m=trimmed.match(/^มีบ้านว่าง (\d+) ที่ รอคนเดินทางเข้าเมือง และเตรียมงานให้พร้อม$/)))return value.replace(trimmed,m[1]+' vacant homes · Wait for new residents to arrive and prepare jobs');
   if((m=trimmed.match(/^ยังไม่มีงาน (\d+) คน · (?:มีตำแหน่งว่าง (\d+) ตำแหน่ง|ยังไม่มีตำแหน่งว่าง)$/)))return value.replace(trimmed,m[1]+' unemployed · '+(m[2]?m[2]+' vacancies':'No vacancies'));
   if((m=trimmed.match(/^รถไม่มีเส้นทางหรือรอการกู้ (\d+) คัน และรอเส้นทางก่อนออก (\d+) คัน(?: · ผู้รอเดินทางไปบริการ\/งาน (\d+) คน)?$/)))return value.replace(trimmed,'Vehicles without routes or awaiting recovery: '+m[1]+' · Awaiting departure routes: '+m[2]+(m[3]?' · Residents awaiting service/work trips: '+m[3]:''));
   if((m=trimmed.match(/^ตอนนี้มีชาวเมือง (\d+) คน Performance (\d+)%(?: และมีบ้านว่าง (\d+) ที่)? · ผู้รอบริการ (\d+) คน · รถทั้งหมด (\d+) คัน( · เวลาหยุดอยู่ กดเล่นต่อเพื่อให้ระบบเดินหน้า)?$/)))return value.replace(trimmed,'Residents '+m[1]+' · Performance '+m[2]+'%'+(m[3]?' · Vacant housing '+m[3]:'')+' · Awaiting services '+m[4]+' · Vehicles '+m[5]+(m[6]?' · Simulation paused. Press play to resume.':''));
   if((m=trimmed.match(/^กำลังไป (\d+) คน อยู่ (\d+) คน รับได้ (\d+) คน$/)))return value.replace(trimmed,'On the way '+m[1]+' · Present '+m[2]+' · Capacity '+m[3]);
   if((m=trimmed.match(/^ประตูเมืองทิศ(เหนือ|ตะวันออก|ใต้|ตะวันตก)$/)))return value.replace(trimmed,EN[m[1]]+' city gate');
   if((m=trimmed.match(/^หมุนของตกแต่ง 90 องศา · ขณะนี้ (\d+) องศา$/)))return value.replace(trimmed,'Rotate decoration 90° · Current '+m[1]+'°');
   if((m=trimmed.match(/^แจ้งเหตุจราจร · รถต้นเหตุ (\d+) คัน · กดช่วยเหลือ$/)))return value.replace(trimmed,'Traffic incident · '+m[1]+' affected vehicles · Tap to assist');
   if((m=trimmed.match(/^(.+) กำลังมา (\d+) คัน ถึงอาคารแล้ว (\d+) คัน ความจุ (\d+) คัน$/)))return value.replace(trimmed,englishText(m[1])+' · Incoming '+m[2]+' · Arrived '+m[3]+' · Capacity '+m[4]);
   if((m=trimmed.match(/^สรุปรอบ 06:00 · รายได้ (\d+)% · สุทธิ (.+)$/)))return value.replace(trimmed,'06:00 settlement · Revenue '+m[1]+'% · Net '+m[2]);
   if((m=trimmed.match(/^ข้ามวัน · งดรายได้ประจำวัน · ค่าบำรุงรักษา (.+) · สุทธิ (.+)$/)))return value.replace(trimmed,'Day skipped · Daily income forfeited · Maintenance '+m[1]+' · Net '+m[2]);
   if((m=trimmed.match(/^รื้อถนน (\d+) ช่อง\?$/)))return value.replace(trimmed,'Demolish '+m[1]+' road tiles?');
   if(trimmed.endsWith('ถนนที่ขาดอาจทำให้อาคารเข้าออกไม่ได้')&&/^(ข้ามถนนหลัก|รวมเศษถนนที่หลุด|รถ \d+ คันจะกลับเข้าเมืองใหม่)/.test(trimmed))return value.replace(trimmed,trimmed.replace(/ข้ามถนนหลัก (\d+) ช่อง · /g,'Skip $1 main road tiles · ').replace(/รวมเศษถนนที่หลุด (\d+) ช่อง · /g,'Include $1 disconnected road tiles · ').replace(/รถ (\d+) คันจะกลับเข้าเมืองใหม่ · /g,'$1 vehicles will re-enter the city · ').replace('ถนนที่ขาดอาจทำให้อาคารเข้าออกไม่ได้',EN['ถนนที่ขาดอาจทำให้อาคารเข้าออกไม่ได้']));
   if((m=trimmed.match(/^(.+) · อาคาร (\d+) แห่ง · (.+)$/)))return value.replace(trimmed,englishText(m[1])+' · Buildings '+m[2]+' · '+englishText(m[3]));
   if((m=trimmed.match(/^พื้นที่บันทึกในเบราว์เซอร์เต็มค่ะ \((.+)\)$/)))return value.replace(trimmed,'Browser storage is full ('+m[1]+')');
   if((m=trimmed.match(/^เบราว์เซอร์ไม่อนุญาตให้เก็บข้อมูลเว็บไซต์ค่ะ \((.+)\)$/)))return value.replace(trimmed,'Browser does not allow website storage ('+m[1]+')');
   if((m=trimmed.match(/^จัดการเซฟ (.+)$/)))return value.replace(trimmed,'Manage save '+m[1]);
   if((m=trimmed.match(/^(.+) ↕$/))&&EN[m[1]])return value.replace(trimmed,EN[m[1]]+' ↕');
   if((m=trimmed.match(/^หน้า ([\d,]+) \/ ([\d,]+) · ([\d,]+) จาก ([\d,]+) ครั้งที่โหลด( \(กำลังโหลด\))?$/)))return value.replace(trimmed,'Page '+m[1]+' / '+m[2]+' · '+m[3]+' of '+m[4]+' loaded visits'+(m[5]?' (Loading)':''));
   if((m=trimmed.match(/^โหลดแล้ว ([\d,]+) \/ ([\d,]+) ครั้ง$/)))return value.replace(trimmed,'Loaded '+m[1]+' / '+m[2]+' visits');
   if((m=trimmed.match(/^โหลดครบ ([\d,]+) ครั้ง · อัปเดต (.+)$/)))return value.replace(trimmed,'Loaded all '+m[1]+' visits · Updated '+m[2]);
   if((m=trimmed.match(/^แสดง 10 อันดับจาก ([\d,]+) กลุ่ม$/)))return value.replace(trimmed,'Top 10 of '+m[1]+' groups');
   if((m=trimmed.match(/^พบ ([\d,]+) เซฟ \(สูงสุด ([\d,]+) รายการ\)$/)))return value.replace(trimmed,m[1]+' saves found (up to '+m[2]+')');
   if((m=trimmed.match(/^พบ ([\d,]+) บัญชี \(แสดงสูงสุด 200 รายการ\)$/)))return value.replace(trimmed,m[1]+' accounts found (up to 200)');
   if((m=trimmed.match(/^อัปเดต (.+)$/)))return value.replace(trimmed,'Updated '+m[1]);
   if((m=trimmed.match(/^โหลดเซฟ (.+) ของ (.+)$/)))return value.replace(trimmed,'Load save '+m[1]+' by '+m[2]);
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
 if(out===undefined){
  let m;
  if((m=trimmed.match(/^ทิศทาง (\d+)$/)))out='Direction '+m[1];
  else if((m=trimmed.match(/^ไฟเขียว ([\d.]+) นาที$/)))out='Green light: '+m[1]+' min';
  else if((m=trimmed.match(/^โควต้า AI ([\d,.]+)$/)))out='AI credits: '+m[1];
  else if((m=trimmed.match(/^รอ ([\d,.]+)$/)))out=m[1]+' waiting';
  else if((m=trimmed.match(/^สลับไปทิศทาง (\d+)$/)))out='Switch to direction '+m[1];
  else if((m=trimmed.match(/^ดูชีวิตประชาชน (\d+)$/)))out='View resident '+m[1];
  else if((m=trimmed.match(/^ปัญหาล่าสุด:\s*(.+)$/)))out='Latest issue: '+englishText(m[1]);
  else if((m=trimmed.match(/^([✦🚦⚡✓✕❌]\s*)(.+)$/u))){const t=englishText(m[2]);if(t!==m[2])out=m[1]+t;}
  else if(trimmed.includes(' · ')){const parts=trimmed.split(' · ');const translated=parts.map(englishText);if(translated.some((p,i)=>p!==parts[i]))out=translated.join(' · ');}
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
export async function setLanguage(next){
 if(next!=='en'&&next!=='th')return;
 const request=++selection;
 if(next==='en'){
  try{await loadEnglish();}
  catch(error){
   console.warn('English dictionary unavailable',error);
   if(request!==selection)return false;
   if(dialog?.open){dialog.querySelector('.language-note').textContent='Could not load English. Try again or select Thai.';return false;}
   return chooseLanguage();
  }
 }
 if(request!==selection)return false;
 observer?.disconnect();language=next;document.documentElement.lang=next;
 try{localStorage.setItem(KEY,next);}catch(_){}
 document.title=next==='en'?'SMCITY — Every journey matters':'SMCITY เมืองที่การเดินทางมีความหมาย';
 localize(document.body);welcome();observe();
}
export function chooseLanguage(){
 if(dialog?.open)return Promise.resolve(language);
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='smcityLanguageDialog';dialog.setAttribute('aria-labelledby','smcityLanguageTitle');
  dialog.innerHTML=`<div class="language-hero" aria-hidden="true"><div class="language-wordmark">SM CITY</div><span class="language-island">PHUKET · CITY SIMULATION</span><svg class="language-skyline" viewBox="0 0 400 78"><path d="M0 72H400" stroke="#c9e4d7" stroke-opacity=".55"/><path d="M12 72V45L35 25L58 45V72M69 72V39H99V72M112 72V18H146V72M157 72V33H183V72M197 72V8H232V72M244 72V25H275V72M286 72V47L310 28L334 47V72" fill="#b1d8c8" fill-opacity=".26" stroke="#d0eee1" stroke-width="1.3"/><path d="M120 29H138M120 39H138M120 49H138M205 20H224M205 31H224M205 42H224M205 53H224M251 37H268M251 48H268" stroke="#e2f5eb" stroke-opacity=".7"/><path d="M352 72V48M377 72V40" stroke="#b1d8c8" stroke-width="3"/><circle cx="352" cy="42" r="12" fill="#95c9b0"/><circle cx="377" cy="31" r="16" fill="#95c9b0"/></svg></div><div class="language-body"><h2 id="smcityLanguageTitle" lang="th">เลือกภาษา</h2><p class="language-subtitle" lang="en">Choose your language</p><div class="language-options"><button type="button" data-lang="th" lang="th"><span class="language-code">TH</span><span><strong>ภาษาไทย</strong><small lang="en">Thai</small></span><span class="language-arrow" aria-hidden="true">›</span></button><button type="button" data-lang="en" lang="en"><span class="language-code">EN</span><span><strong>English</strong><small lang="th">ภาษาอังกฤษ</small></span><span class="language-arrow" aria-hidden="true">›</span></button></div><p class="language-note"><span lang="th">เปลี่ยนภาษาได้ในเมนูหลัก</span><span lang="en">You can change the language in the main menu.</span></p></div>`;
  document.body.append(dialog);dialog.addEventListener('cancel',e=>e.preventDefault());
 }
 return new Promise(resolve=>{
  const select=async e=>{
   const btn=e.target.closest('[data-lang]');
   if(!btn||await setLanguage(btn.dataset.lang)===false)return;
   dialog.removeEventListener('click',select);dialog.close();resolve(language);
  };
  dialog.addEventListener('click',select);dialog.showModal();
 });
}
export async function initLanguage(){
 let saved;try{saved=localStorage.getItem(KEY);}catch(_){}
 if(saved==='th'||saved==='en')await setLanguage(saved);else await chooseLanguage();
}
window.SMCityLanguage={choose:chooseLanguage,get:()=>language,refresh:localize,setSourceText,text:value=>language==='en'?englishText(value):value};
