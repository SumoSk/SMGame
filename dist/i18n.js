// 7.4 preview: presentation-only localization. Never translate save data or game identifiers.
import { EN } from './locales/en.js?v=7.4-preview';
const KEY='smcity-language-v1';
let language='th',observer=null,dialog=null;
const originals=new WeakMap(),attributeOriginals=new WeakMap();
const ATTRS=['title','aria-label','placeholder','alt'];
const roots=['tools','subcategories','buildVariantPopup','dialogContent','inspectContent','toast','citySummaryStats','cityCommandBar','cityQuickModes','cityLevelButton','cityAdvisor','citizensDashboard','touristsDashboard','lessonChoice','planningCoverageTitle','missionFailureSummary','cityAiQuotaButton'];
const skip='script,style,textarea,input,[contenteditable],#developerChatOpen,#smcityLanguageDialog,[data-no-localize]';
const days={'วันจันทร์':'Monday','วันอังคาร':'Tuesday','วันพุธ':'Wednesday','วันพฤหัสบดี':'Thursday','วันศุกร์':'Friday','วันเสาร์':'Saturday','วันอาทิตย์':'Sunday','จ.':'Mon','อ.':'Tue','พ.':'Wed','พฤ.':'Thu','ศ.':'Fri','ส.':'Sat','อา.':'Sun'};
export function englishText(value){
 if(typeof value!=='string'||!/[\u0e00-\u0e7f]/.test(value))return value;
 const trimmed=value.trim();let out=EN[trimmed];
 if(out===undefined){
  const day=trimmed.match(/^(.+?)\s*·\s*วันที่\s*(\d+)$/);
  const count=trimmed.match(/^([\d,.]+)\s*(คน|ช่อง|ขนาด|รายการ|เลน|ครั้ง)$/);
  if(day&&days[day[1]])out=days[day[1]]+' · Day '+day[2];
  else if(count)out=count[1]+' '+({'คน':'people','ช่อง':'tiles','ขนาด':'sizes','รายการ':'items','เลน':'lanes','ครั้ง':'trips'}[count[2]]);
  else if(trimmed.startsWith('เลือกขนาด')&&EN[trimmed.slice(9)])out='Choose '+EN[trimmed.slice(9)].toLowerCase()+' size';
  else if(trimmed.startsWith('เลือก')&&EN[trimmed.slice(5)])out='Choose '+EN[trimmed.slice(5)].toLowerCase();
 }
 if(out===undefined)return value;
 return value.replace(trimmed,out);
}
function eligible(el){return !!el&&!el.closest(skip);}
function textNode(n){
 if(!eligible(n.parentElement))return;
 const old=originals.get(n),current=n.nodeValue;
 if(language==='th'){if(old&&current===old.translated)n.nodeValue=old.source;originals.delete(n);return;}
 if(old&&current===old.translated)return;
 const translated=englishText(current);
 if(translated!==current){originals.set(n,{source:current,translated});n.nodeValue=translated;}
 else originals.delete(n);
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
   else for(const n of r.addedNodes)localize(n);
  }
 });
 for(const id of roots){const el=document.getElementById(id);if(el)observer.observe(el,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});}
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
window.SMCityLanguage={choose:chooseLanguage,get:()=>language,refresh:localize};
