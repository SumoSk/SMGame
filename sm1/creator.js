// Read-only creator statistics, using the original server-verified developer role.
import {attachCreatorSaves} from './creator-saves.js?v=r24-saves1';
const endpoint='https://jeqbyhzbpivscsduwkcj.supabase.co/functions/v1/smgame-creator-presence';
const apikey='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const sessionKey='smcity2.session.v1';
const devices={desktop:'คอมพิวเตอร์',ipad:'iPad',iphone:'iPhone',android:'Android',tablet:'แท็บเล็ต',other:'อื่น ๆ'};
const fmt=new Intl.NumberFormat('th-TH',{maximumFractionDigits:1});
const datefmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
const stamp=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}):'—';
const day=v=>v&&Number.isFinite(Date.parse(v))?datefmt.format(new Date(v)):'';
const num=v=>v==null||!Number.isFinite(Number(v))?'—':fmt.format(Number(v));
const nameAllowed=u=>String(u?.username||'').trim().toLowerCase()==='sumoskb';
async function request(token,action,fields={},signal){
 const headers={apikey,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({action,...fields}),cache:'no-store',signal:signal||AbortSignal.timeout(30000)});
 const data=await res.json();if(!res.ok)throw Error(data.message||'โหลดสถิติไม่สำเร็จ');return data;
}
export async function creatorAllowed(user,token){if(!token||!nameAllowed(user))return false;return (await request(token,'access')).developer===true;}
function getToken(){try{return localStorage.getItem(sessionKey)||'';}catch{return '';}}
const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=String(value??'—');return n;};
export async function openCreator(user,token){
 if(!await creatorAllowed(user,token))throw Error('เฉพาะบัญชีผู้สร้างที่ได้รับอนุญาต');
 if(getToken()!==token)throw Error('กรุณาเข้าสู่ระบบอีกครั้ง');
 if(document.getElementById('smcityCreator'))return;
 const d=document.createElement('dialog');d.id='smcityCreator';d.dataset.noLocalize='';d.setAttribute('aria-label','แดชบอร์ดผู้สร้าง');
 d.style.cssText='width:min(1260px,95vw);max-width:95vw;max-height:90dvh;overflow:auto;padding:0;border:1px solid #64748b;border-radius:16px;background:#171b22;color:#f1f5f9';
 d.innerHTML=`<style>
 #smcityCreator::backdrop{background:#0009}#smcityCreator .cr-wrap{padding:clamp(14px,3vw,28px);display:grid;gap:16px}#smcityCreator h2,#smcityCreator h3{margin:0;color:inherit}#smcityCreator p{margin:0;color:#b9c6d4;font-size:13px}#smcityCreator .cr-head,#smcityCreator .cr-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}#smcityCreator .cr-head>div{flex:1}#smcityCreator button,#smcityCreator input,#smcityCreator select{font:inherit;color:#f1f5f9;background:#272e39;border:1px solid #556171;border-radius:8px;padding:9px;min-width:0;box-sizing:border-box}#smcityCreator button:disabled{opacity:.45}#smcityCreator .cr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px}#smcityCreator article{padding:12px;background:#222933;border:1px solid #404b5a;border-radius:10px;min-width:0}#smcityCreator article b{display:block;font-size:25px;margin-top:6px;color:#a7f3d0}#smcityCreator small{color:#bac9d5}#smcityCreator label{display:grid;gap:5px;min-width:0;font-size:12px}#smcityCreator .cr-table{overflow:auto;max-height:46dvh;border:1px solid #485464;border-radius:10px}#smcityCreator table{border-collapse:collapse;min-width:860px;width:100%;font-size:13px}#smcityCreator td,#smcityCreator th{padding:9px;text-align:left;border-bottom:1px solid #394454;white-space:nowrap}#smcityCreator th{position:sticky;top:0;background:#2e3948;color:#fff}#smcityCreator meter{width:100%;accent-color:#5ee1ad}#smcityCreator .cr-bar{display:grid;grid-template-columns:1fr 1.4fr 45px;gap:6px;align-items:center;font-size:12px;margin-top:6px}#smcityCreator .cr-bar span{overflow-wrap:anywhere}
 </style><div class="cr-wrap"><div class="cr-head"><div><small>SM CITY · CREATOR</small><h2>สถิติผู้สร้าง</h2><p>ข้อมูลการเข้าเล่นเดิมและใหม่ · บัญชีผู้สร้างที่ยืนยันจากเซิร์ฟเวอร์</p></div><button data-close>ปิด ✕</button></div>
 <div class="cr-grid" data-kpi></div><div class="cr-actions"><button data-recent>รีเฟรช 30 วัน</button><button data-all>โหลดประวัติทั้งหมด</button><span data-status role="status" aria-live="polite">กำลังโหลด…</span></div>
 <div class="cr-grid"><label>ค้นหาผู้เล่นหรือเมือง<input data-search type="search"></label><label>อุปกรณ์<select data-device><option value="">ทั้งหมด</option></select></label><label>เมือง<select data-city><option value="">ทั้งหมด</option></select></label><label>ตั้งแต่วันที่<input data-from type="date"></label><label>ถึงวันที่<input data-to type="date"></label><label>บัญชี<select data-member><option value="">ทั้งหมด</option><option value="member">สมาชิก</option><option value="guest">ผู้เยี่ยมชม</option></select></label></div>
 <div class="cr-grid" data-charts></div><p>เวลาเล่นนับจากช่วงที่หน้าเกมอยู่ด้านหน้า ตามข้อมูลกิจกรรมล่าสุด ไม่ใช่สถานะออนไลน์สด · ข้อมูลที่ไม่เคยเก็บจะแสดง —</p>
 <h3>ประวัติการเข้าเล่น</h3><div class="cr-table"><table><thead><tr><th>ผู้เล่น</th><th>อุปกรณ์</th><th>เมือง</th><th>เข้าเกม</th><th>เวลาเล่น (นาที)</th><th>เลเวล</th><th>วันในเกม</th><th>กิจกรรมล่าสุด</th></tr></thead><tbody></tbody></table></div><div class="cr-actions"><button data-prev>ก่อนหน้า</button><span data-page></span><button data-next>ถัดไป</button></div></div>`;
 document.body.append(d);const $=s=>d.querySelector(s);let rows=[],total30=null,page=0,seq=0,controller=null,full=false;
 function valid(n){return d.open&&seq===n&&getToken()===token;}
 function selectOptions(el,values,label){const old=el.value;el.replaceChildren(new Option('ทั้งหมด',''),...values.map(v=>new Option(label(v),v)));if(values.includes(old))el.value=old;}
 function refreshOptions(){selectOptions($('[data-device]'),[...new Set(rows.map(r=>r.device).filter(Boolean))],v=>devices[v]||v);selectOptions($('[data-city]'),[...new Set(rows.map(r=>r.city).filter(Boolean))],v=>v);$('[data-member]').disabled=!full;if(!full)$('[data-member]').value='';}
 function draw(){
 const q=$('[data-search]').value.trim().toLowerCase(),dev=$('[data-device]').value,city=$('[data-city]').value,from=$('[data-from]').value,to=$('[data-to]').value,member=$('[data-member]').value;
 const found=rows.filter(r=>(!q||[r.display_name,r.city].some(v=>String(v||'').toLowerCase().includes(q)))&&(!dev||r.device===dev)&&(!city||r.city===city)&&(!from||day(r.started_at)>=from)&&(!to||day(r.started_at)<=to)&&(!member||(member==='member'?!!r.user_id:!r.user_id)));
 const levels=found.map(r=>r.metrics?.level).filter(v=>typeof v==='number'&&Number.isFinite(v)),unique=full?new Set(found.map(r=>r.user_id||r.visitor_id).filter(Boolean)).size:null;
 const kpis=[['เข้าเว็บ 30 วัน',total30],['รายการที่ตรงตัวกรอง',found.length],['ผู้เล่นไม่ซ้ำ',unique],['เวลาเล่นรวม (ชม.)',found.reduce((n,r)=>n+Math.max(0,Number(r.active_seconds)||0),0)/3600],['เลเวลเฉลี่ย',levels.length?levels.reduce((a,b)=>a+b,0)/levels.length:null],['เลเวลสูงสุด',levels.length?levels.reduce((a,b)=>Math.max(a,b),0):null]];
 $('[data-kpi]').replaceChildren(...kpis.map(([label,v])=>{const a=text('article','');a.append(text('small',label),text('b',num(v)));return a;}));
 const charts=[['รายวัน',r=>day(r.started_at)||'ไม่ระบุ'],['อุปกรณ์',r=>devices[r.device]||r.device||'ไม่ระบุ'],['เลเวล',r=>r.metrics?.level==null?'ยังไม่ได้เก็บ':'Lv. '+r.metrics.level]];
 $('[data-charts]').replaceChildren(...charts.map(([label,key])=>{const a=text('article','');a.append(text('h3',label));const counts=new Map();for(const r of found){const k=key(r);counts.set(k,(counts.get(k)||0)+1);}const entries=[...counts].sort((a,b)=>label==='รายวัน'?b[0].localeCompare(a[0]):b[1]-a[1]).slice(0,10),max=Math.max(1,...entries.map(e=>e[1]));for(const [k,n] of entries){const line=text('div','');line.className='cr-bar';const m=document.createElement('meter');m.max=max;m.value=n;m.setAttribute('aria-label',k+' '+n);line.append(text('span',k),m,text('span',num(n)));a.append(line);}if(!entries.length)a.append(text('p','ไม่มีข้อมูล'));return a;}));
 page=Math.min(page,Math.max(0,Math.ceil(found.length/50)-1));const body=$('tbody');body.replaceChildren(...found.slice(page*50,page*50+50).map(r=>{const tr=document.createElement('tr');for(const v of [r.display_name,devices[r.device]||r.device,r.city,stamp(r.started_at),num(r.active_seconds==null?null:r.active_seconds/60),num(r.metrics?.level),num(r.metrics?.gameDay),stamp(r.last_seen_at)])tr.append(text('td',v));return tr;}));
 $('[data-page]').textContent='หน้า '+(page+1)+' / '+Math.max(1,Math.ceil(found.length/50))+' · '+num(found.length)+' รายการ';$('[data-prev]').disabled=page===0;$('[data-next]').disabled=(page+1)*50>=found.length;
 }
 async function load(all){const n=++seq;controller?.abort();controller=new AbortController();const signal=controller.signal;const status=$('[data-status]');status.textContent='กำลังโหลด…';rows=[];page=0;full=all;refreshOptions();draw();
 try{if(!await creatorAllowed(user,token))throw Error('ไม่มีสิทธิ์ผู้สร้าง');if(!valid(n))return;
 const compact=await request(token,'dashboard-compact',{},signal);if(!valid(n))return;total30=compact.visits30d;
 if(!all){rows=Array.isArray(compact.recent)?compact.recent:[];status.textContent='ล่าสุด '+num(rows.length)+' ครั้ง · '+stamp(compact.checkedAt);}
 else{let before=null,cursor=null,lastCursor='';do{const p=await request(token,'dashboard-history',{before,cursor},signal);if(!valid(n))return;if(!Array.isArray(p.rows))throw Error('ข้อมูลประวัติไม่สมบูรณ์');rows.push(...p.rows);before=p.before;cursor=p.nextCursor;status.textContent='โหลดแล้ว '+num(rows.length)+' ครั้ง';const key=JSON.stringify(cursor);if(cursor&&key===lastCursor)throw Error('เซิร์ฟเวอร์ส่งหน้าซ้ำ');lastCursor=key;}while(cursor);status.textContent='โหลดประวัติครบ '+num(rows.length)+' ครั้ง';}
 refreshOptions();draw();
 }catch(e){if(valid(n)){status.textContent='โหลดไม่สำเร็จ: '+e.message;refreshOptions();draw();}}
 }
 $('[data-close]').onclick=()=>d.close();$('[data-recent]').onclick=()=>load(false);$('[data-all]').onclick=()=>load(true);$('[data-prev]').onclick=()=>{page--;draw();};$('[data-next]').onclick=()=>{page++;draw();};for(const s of ['search','device','city','from','to','member'])$('[data-'+s+']').addEventListener('input',()=>{page=0;draw();});
 d.addEventListener('close',()=>{seq++;controller?.abort();rows=[];d.remove();},{once:true});d.showModal();attachCreatorSaves(d,token);void load(false);
}
// Original event-based activity: no polling, no bug reports or city snapshots.
let tracker=null;
export function creatorActivity(state,reason='progress'){
 try{
 if(!tracker){if(!globalThis.crypto?.randomUUID)return;let visitorId;try{visitorId=localStorage.getItem('smcity-visitor-id-v1');if(!/^[0-9a-f-]{36}$/i.test(visitorId||'')){visitorId=crypto.randomUUID();localStorage.setItem('smcity-visitor-id-v1',visitorId);}}catch{visitorId=crypto.randomUUID();}
 const ua=navigator.userAgent||'',device=/iPad/i.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'ipad':/iPhone|iPod/i.test(ua)?'iphone':/Android/i.test(ua)?(/Mobile/i.test(ua)?'android':'tablet'):/Mobile|Tablet/i.test(ua)?'tablet':'desktop';
 const t=tracker={sessionId:crypto.randomUUID(),visitorId,device,seconds:0,at:Date.now(),visible:!document.hidden,metrics:{level:null,gameDay:null},key:'',pending:null,sending:false,closed:false};
 const tick=()=>{const now=Date.now();if(t.visible)t.seconds+=Math.max(0,(now-t.at)/1000);t.at=now;t.visible=!document.hidden;};
 t.payload=closed=>{tick();return {sessionId:t.sessionId,visitorId:t.visitorId,device:t.device,city:'phuket',activeSeconds:Math.floor(t.seconds),isVisible:!document.hidden,metrics:t.metrics,closed};};
 document.addEventListener('visibilitychange',tick);
 window.addEventListener('pagehide',e=>{if(e.persisted)return;t.closed=true;t.pending=null;const body=t.payload(true),token=getToken(),headers={apikey,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;fetch(endpoint,{method:'POST',headers,body:JSON.stringify({action:'activity',...body}),keepalive:true}).catch(()=>{});},{once:false});
 }
 const t=tracker;if(t.closed)return;if(state)t.metrics={level:state.level??null,gameDay:state.current?.day??null};
 const key=JSON.stringify(t.metrics);if(reason==='progress'&&key===t.key)return;t.key=key;t.pending=t.payload(false);if(t.sending)return;t.sending=true;
 Promise.resolve().then(async()=>{try{while(t.pending&&!t.closed){const body=t.pending;t.pending=null;try{await request(getToken(),'activity',body);}catch{}}}finally{t.sending=false;}});
 }catch{} // Analytics must never block gameplay.
}
