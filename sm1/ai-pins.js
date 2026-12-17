// SM1 world-anchored AI pin presentation, bound to SM2's real signal IDs.
// Disabled by default; no per-frame work or new simulation when hidden.
export function createAIPins({overlay,toggle,project,show,upgrade,detach}){
 let visible=false,expanded=null,popover=null,last=-Infinity,signature='';const buttons=new Map();
 const close=()=>{expanded=null;if(popover)popover.hidden=true;for(const b of buttons.values())b.setAttribute('aria-expanded','false');};
 const label=()=>{toggle.classList.toggle('is-hidden',!visible);toggle.setAttribute('aria-pressed',String(visible));toggle.setAttribute('aria-label',visible?'ซ่อนปุ่ม AI ที่ทางแยก':'แสดงปุ่ม AI ที่ทางแยก');toggle.querySelector('span:last-child').textContent=visible?'ปิด AI':'เปิด AI';overlay.hidden=!visible;};
 toggle.onclick=()=>{visible=!visible;last=-Infinity;label();if(!visible){close();for(const b of buttons.values())b.remove();buttons.clear();popover?.remove();popover=null;signature='';}};label();
 document.addEventListener('pointerdown',e=>{if(expanded!==null&&!e.target.closest?.('.ai-junction-pin,.ai-pin-popover'))close();},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 function panel(j,b){
  if(!popover){popover=document.createElement('section');popover.id='aiPinPopover';popover.className='ai-pin-popover';popover.setAttribute('role','region');popover.setAttribute('aria-label','AI ทางแยก');overlay.appendChild(popover);}
  const key=j.id+':'+j.smart;
  if(signature!==key){signature=key;popover.innerHTML='<header><strong>AI ทางแยก</strong><button type="button" data-ai-close aria-label="หุบรายละเอียด">−</button></header><p>'+(j.smart?'ติดตั้งแล้ว · ปรับไฟตามคิวรถ':'ปรับไฟอัตโนมัติตามคิวรถ')+'</p>'+(j.smart?'':'<div class="ai-pin-price"><span>ติดตั้ง 1 แยก</span><b>฿1,000,000</b></div>')+'<button type="button" class="ai-pin-upgrade" data-ai-upgrade>'+(j.smart?'ดูสถานะทางแยก':'อัปเกรด AI')+'</button>'+(j.smart?'<button type="button" class="ai-pin-upgrade" data-ai-detach>ถอด AI · คืน 1 โควต้า</button>':'');
   popover.querySelector('[data-ai-close]').onclick=()=>{close();b.focus();};
   popover.querySelector('[data-ai-upgrade]').onclick=()=>{close();j.smart?show(j.id):upgrade(j.id);};
   const remove=popover.querySelector('[data-ai-detach]');if(remove)remove.onclick=()=>{close();detach(j.id);};
  }
  popover.hidden=false;const x=parseFloat(b.style.left),y=parseFloat(b.style.top),width=Math.min(210,innerWidth-16),height=popover.offsetHeight||145;
  popover.style.width=width+'px';popover.style.left=Math.max(8,Math.min(innerWidth-width-8,x-width/2))+'px';popover.style.top=Math.max(8,y+height+12>innerHeight?y-height-b.offsetHeight-16:y+12)+'px';
  b.setAttribute('aria-expanded','true');
 }
 return {close,update(signals,v,now){
  if(!visible)return;if(now-last<100)return;last=now;
  const valid=new Set();let selected=null;
  for(const j of signals||[]){valid.add(j.id);let b=buttons.get(j.id);const p=project(j,v),inView=p.depth>0&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=20&&p.x<=v.w-20&&p.y>=36&&p.y<=v.h-6;
   if(!inView){if(b)b.hidden=true;continue;}
   if(!b){b=document.createElement('button');b.type='button';b.className='ai-junction-pin';b.setAttribute('aria-controls','aiPinPopover');b.setAttribute('aria-expanded','false');const id=j.id;b.onclick=e=>{e.stopPropagation();if(expanded===id)close();else{close();expanded=id;last=-Infinity;}};overlay.appendChild(b);buttons.set(id,b);}
   b.hidden=false;b.classList.toggle('owned',!!j.smart);const text=j.smart?'AI ✓':'AI +';if(b.textContent!==text)b.textContent=text;
   const title=j.smart?'AI ติดตั้งแล้ว · แตะเพื่อกางรายละเอียด':'อัปเกรด AI ทางแยก · แตะเพื่อกางรายละเอียด';if(b.title!==title){b.title=title;b.setAttribute('aria-label',title);}
   const x=Math.round(p.x)+'px',y=Math.round(p.y)+'px';if(b.style.left!==x)b.style.left=x;if(b.style.top!==y)b.style.top=y;
   if(expanded===j.id)selected=[j,b];
  }
  for(const [id,b] of buttons)if(!valid.has(id)){b.remove();buttons.delete(id);}
  if(expanded!==null){if(selected)panel(...selected);else close();}
 }};
}
