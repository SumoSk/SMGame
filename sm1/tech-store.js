import {techs,AI_PRICE,traits} from '../play/upgrades.js?v=r44.19';

const tr=(th,en)=>document.documentElement.lang==='en'?en:th;
const fmt=n=>Number(n||0).toLocaleString('en-US');
const money=n=>'฿'+fmt(Math.round(n));
const models={
 fly:['ลอยฟ้า','Hover','บินตามแนวถนน ข้ามคิวรถบนพื้น','Fly over queues along the road','#ffe479'],
 speed:['ความเร็ว','Speed','ความเร็วสูงสุด 3 เท่า ไม่แซง','Up to 3× speed, no overtaking','#ff8290'],
 smart:['อัจฉริยะ','Smart','ความเร็วสูงสุด 3 เท่า แซงเมื่อปลอดภัย','Up to 3× speed, passes when safe','#6bdfff'],
 warp:['วาร์ป','Warp','ชาร์จ 20 นาทีในเกม แล้ววาร์ปถึงที่จอด','Charge for 20 game minutes, then warp to parking','#71ffc4']
};
const groupName=i=>tr(traits[i],['Workers','Social','Leisure','Wealthy'][i]);
const modelName=k=>tr(models[k][0],models[k][1]);
const hero=(ai,title,caption)=>`<header class="ts-hero"><div><small>SM CITY　/　${ai?'TRAFFIC AI':'F1'}</small><h2>${title}</h2><div>${caption}</div></div>
<svg viewBox="0 0 114 76" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
${ai?`<path opacity=".5" d="M2 20h23l18 18h63M10 51h20l17-17h55M27 65l23-23h57"/><path d="M10 40h21l21-21h51M58 58v11m-10 0h20M36 16l8 9m36-9-8 9M36 32l8 9m36-9-8 9"/><rect x="44" y="4" width="28" height="54" rx="9" fill="#0a2334"/><g stroke="none"><circle cx="58" cy="17" r="5" fill="#ff8290"/><circle cx="58" cy="31" r="5" fill="#ffde81"/><circle cx="58" cy="45" r="5" fill="#65ffbd"/></g>`:
`<path opacity=".55" d="M1 26h28M6 17h43M2 36h12M8 61h38"/><ellipse cx="62" cy="61" rx="42" ry="4" opacity=".36"/><path fill="#20223f" d="M11 44l8-9 24-5 19-13 23 2 12 10 9 2 2 14-29 9-66-3Z"/><path d="M43 30l21 4 33-5M64 34l11-14m-36 26 23-1 12-7 24-3M15 41l18 2m47 4 18-5M26 55h15m27 3 14-2"/><path stroke="white" d="M18 38l15 1m20 1 10-2"/>`}</svg></header>`;
const balance=d=>`<div class="ts-balance">${tr('งบเมือง','City funds')}<b>${money(d.money)}</b></div>`;
const row=(label,value)=>`<div class="ts-row"><span>${label}</span><b>${value}</b></div>`;
const button=(id,label,disabled=false)=>`<button type="button" id="${id}" ${disabled?'disabled':''}>${label}</button>`;
const shell=(body,accent='#77f8da')=>`<section class="tech-store" data-no-localize style="--glow:${accent}">${body}</section>`;

export function garageView(d,key,selected){
 const {cost}=techs.find(t=>t.key===key),model=models[key];
 const drivers=d.garage?.drivers||[];
 const free=traits.map((_,i)=>Math.max(0,(d.garage?.population[i]||0)-Object.values(d.assigned?.[i]||{}).reduce((n,v)=>n+v,0)));
 const trait=selected??(free.some(Boolean)?free.findIndex(Boolean):Math.max(0,traits.findIndex((_,i)=>d.vehicles?.[i]?.[key])));
 const options=Object.keys(models).map(k=>`<button data-model="${k}" aria-pressed="${k===key}"><i style="background:${models[k][4]}"></i>${modelName(k)}</button>`).join('');
 const rows=traits.map((_,i)=>{
  const owned=d.vehicles?.[i]?.[key]||0,active=d.assigned?.[i]?.[key]||0;
  return `<button data-trait="${i}" aria-pressed="${trait===i}"><span>${groupName(i)}</span><b>${fmt(free[i])}</b><span>${active} / ${owned}</span></button>`;
 }).join('');
 const list=drivers.filter(c=>c.trait===trait&&c.key===key).map(c=>`<button data-f1-driver="${Number(c.id)}">${tr('ติดตาม','Follow')} #${Number(c.id)}</button>`).join('');
 const waiting=(d.vehicles?.[trait]?.[key]||0)-(d.assigned?.[trait]?.[key]||0);
 const blocked=!free[trait]||d.money<cost;
 const status=!free[trait]?tr('ไม่มีคนขับว่าง','No free drivers')+(d.money<cost?tr(' · ขาดอีก ',' · Short by ')+money(cost-d.money):''):d.money<cost?tr('ขาดอีก ','Short by ')+money(cost-d.money):tr('หลังซื้อเหลือ ','After purchase ')+money(d.money-cost);
 return shell(hero(false,tr('รถ','')+modelName(key)+' F1',tr(model[2],model[3]))+
  `<div class="ts-tabs">${options}</div>`+balance(d)+row(tr('ราคาต่อคัน','Price per car'),money(cost))+
  `<div class="ts-groups"><div><span>${tr('เลือกกลุ่ม','Group')}</span><span>${tr('คนขับว่าง','Available')}</span><span>${tr('ใช้ / ทั้งหมด','In use / owned')}</span></div>${rows}</div>
  <div class="ts-hint">${status}</div>
  <button class="ts-primary" data-tech-key="${key}" data-tech-trait="${trait}" ${blocked?'disabled':''}>${tr('ซื้อ 1 คันให้','Buy 1 for ')}${groupName(trait)} · ${money(cost)}</button>
  ${waiting>0?'<div class="ts-hint">'+tr('รอคนขับ ','Awaiting drivers · ')+waiting+tr(' คัน','')+'</div>':''}
  ${list?'<div class="ts-follow">'+list+'</div>':''}`,model[4]);
}

export function signalStore(d){
 const list=d.signals||[],active=list.filter(j=>j.smart).length;
 const rows=list.map(j=>`<button data-junction="${Number(j.id)}"><span>${tr('แยก','Junction')} #${j.id}<small>${tr('รถรอ ','Queued · ')}${j.approaches.reduce((sum,a)=>sum+a.queue,0)}${tr(' คัน','')}</small></span><b>${j.smart?tr('ติดตั้งแล้ว · จัดการ','Installed · Manage'):tr('เลือกติดตั้ง','Select')} ›</b></button>`).join('');
 return shell(hero(true,tr('ไฟแดง AI','AI signals'),tr('เลือกไฟเขียวตามคิวรถแต่ละทิศ','Adjust green lights to waiting traffic'))+
  balance(d)+row(tr('ราคาต่อแยก','Per junction'),money(AI_PRICE))+row(tr('สิทธิ์ติดตั้งฟรี','Free installations'),fmt(d.ai)+tr(' จุด',''))+
  `<div class="ts-title">${tr('เลือกทางแยก','Choose a junction')}<span>${tr('ใช้ AI แล้ว ','Installed ')}${active} / ${list.length}</span></div>
  <div class="ts-list">${rows||'<div class="ts-empty">'+tr('ยังไม่มีแยกที่ติดตั้งได้','No eligible junctions')+'<small>'+tr('สร้างสามแยกหรือสี่แยกก่อน แล้วกลับมาเลือกที่นี่','Build a T-junction or crossroads first')+'</small></div>'}</div>`+
  button('tsManual',tr('ตั้งเวลาไฟจราจรด้วยตัวเอง','Manual signal settings')));
}

export function checkoutView(d,id,fromStore){
 const free=d.ai>0,afford=d.money>=AI_PRICE;
 return shell(hero(true,tr('ติดตั้งไฟแดง AI','Install AI'),tr('ทางแยก','Junction')+' #'+id)+balance(d)+
  row(tr('สิทธิ์ติดตั้งฟรี','Free installations'),fmt(d.ai)+tr(' จุด',''))+
  (free?button('confirmAiCredit',tr('ใช้ 1 สิทธิ์ · ฟรี','Use 1 credit · Free')):'')+
  row(tr('ราคาต่อแยก','Price per junction'),money(AI_PRICE))+
  row(afford?tr('จ่ายเงินแล้วเหลือ','After payment'):tr('เงินยังขาด','Short by'),money(Math.abs(d.money-AI_PRICE)))+
  button('confirmDialog',tr('จ่าย ','Pay ')+money(AI_PRICE)+tr(' เพื่อติดตั้ง',' to install'),!afford)+
  button('cancelDialog',fromStore?tr('กลับไปเลือกแยก','Back to junctions'):tr('ยกเลิก','Cancel')));
}
