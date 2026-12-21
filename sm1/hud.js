import {face,moodLevel} from './happiness.js?v=r44.1';
import {audioEnabled,toggleAudio,getVolume,setVolume,sound as playSound} from './city-sound.js?v=roadlab18';
// R43. The map, worker and existing dialogs continue to own game actions.
// Keep original controls wired (including shortcuts used by the tutorial).
const byId=id=>document.getElementById(id);
const paths={
 move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
 heart:'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z',
 power:'M14 2 4 14h7l-1 8 10-13h-7Z',water:'M12 2Q-3 21 12 22Q27 21 12 2Z',waste:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 people:'M15 20v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2 M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M16 4a3.4 3.4 0 0 1 0 6.5M17 14q4 1 4 6',
 timer:'M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16M10 2h4m-2 0v4m6 2 2-2m-8 4v4l2 1',
 save:'M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM8 3v6h8V3M7 21v-8h10v8',
 person:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM4 21a8 6 0 0 1 16 0',
 plus:'M5 12h14M12 5v14', menu:'M3 5h18M3 12h18M3 19h18',
 pause:'M8 5v14M16 5v14',play:'M6 4l13 8-13 8Z',
 light:'M9 2h6q2 0 2 2v15q0 2-2 2H9q-2 0-2-2V4q0-2 2-2ZM4 6l3 3m13-3-3 3M4 12l3 3m13-3-3 3M12 6.5h.01M12 11.5h.01M12 16.5h.01',
 close:'M5 5l14 14M19 5 5 19',
 home:'M2 11l10-8 10 8m-18-1v11h5v-7h6v7h5V10',
 eye:'M1 12Q12-4 23 12 12 28 1 12ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
 work:'M3 21V4h4l1 9 6-5v5l7-5v13ZM7 17h1m4 0h1m4 0h1',
 mall:'M4 8h16l1 13H3ZM8 10V7a4 4 0 0 1 8 0v3',
 restaurant:'M3 3v6q0 3 4 3t4-3V3M7 3v18M20 3q-5 2-5 10h5zm0 0v18',
 park:'M12 2 5 11h3l-5 7h18l-5-7h3ZM12 18v4',
 pub:'M9 17V6l12-3v12M9 9l12-3M9 17a3 3 0 1 0-6 1 3 3 0 1 0 6-1M21 15a3 3 0 1 0-6 1 3 3 0 1 0 6-1',
 erase:'M4 7h16M9 7V3h6v4M6 7l1 14h10l1-14M10 11v6m4-6v6'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(k==='pause'?3:1.9)+'"><path d="'+paths[k]+'"/></svg>';
const labels={
 home:['บ้าน','Housing'],work:['งาน','Jobs'],mall:['ห้าง','Mall'],restaurant:['อาหาร','Dining'],park:['สวน','Parks'],pub:['ผับ','Clubs'],power:['ไฟฟ้า','Power'],water:['ประปา','Water'],waste:['ขยะ','Waste']
};
const services=['power','water','waste'];
export function utilityMeter(q){
 const ratio=q?.capacity?q.waiting/q.capacity:0;
 return {fill:q?.deficit>0?100:Math.min(100,Math.round(ratio*100)),tone:q?.deficit>0?'red':ratio>=.8?'yellow':'green'};
}
const group={power:'utility',water:'utility',waste:'utility',home:'buildings',work:'buildings',mall:'buildings',restaurant:'buildings',park:'buildings',pub:'buildings'};
const fmt=n=>Math.round(n||0).toLocaleString('en-US');
// Use the simulation's shortfall, including any overflow. Otherwise count
// only unclaimed places after waiting demand (including the housing reserve).
export function capacityBalance(q){
 if(!q)return null;
 return q.deficit>0?-q.deficit:Math.max(0,q.free-q.waiting);
}
const signed=n=>n==null?'—':n===0?'0':(n>0?'+':'−')+Math.abs(n);
const compact=n=>Math.abs(n)>=1e9?(n/1e9).toFixed(2)+'B':Math.abs(n)>=1e6?(n/1e6).toFixed(2)+'M':fmt(n);
const put=(node,text)=>{if(node.textContent!==String(text))node.textContent=text;};
const lang=()=>document.documentElement.lang==='en'?1:0;
const tr=(th,en)=>lang()?en:th;
const button=(id,body)=>'<button type="button" id="'+id+'">'+body+'</button>';
const tab=(id,th,en)=>'<button type="button" data-hud="'+id+'"><span lang="th">'+th+'</span><span lang="en">'+en+'</span></button>';
const pair=(th,en)=>'<span lang="th">'+th+'</span><span lang="en">'+en+'</span>';
const tips={
 hudPause:['หยุดหรือเล่นต่อ','Pause or resume'],hudTime:['เวลาและความเร็ว','Time and speed'],
 hudTraffic:['จราจร','Traffic'],saveGameQuick:['บันทึก / โหลด','Save / load'],accountQuick:['บัญชีผู้ใช้','Account'],
 hudMenu:['เมนู','Menu'],hudPopulation:['ประชาชน','Residents'],hudMoney:['งบประมาณ','Budget'],
 hudRestore:['กลับไปเล่น','Back to city'],hudMove:['ย้ายอาคารหรือของตกแต่ง','Move a building or decoration'],hudErase:['รื้อถอน','Demolish'],hudClose:['ปิด','Close'],
 hudLevel:['เลเวลและรางวัล','Level and rewards'],hudTrip:['ความพึงพอใจ','Happiness']
};
export function mountHud({choose,deselect,openCategory,openHappiness}){
 const top=byId('hudTop'),deck=byId('hudDeck'),sheet=byId('hudSheet');
 const root=document.documentElement;
 let data={},panel='',current='hand';
 top.innerHTML=button('hudLevel','<b>Lv.<span id="hudLv">1</span></b><i></i>')+
  button('hudPopulation',icon('people')+'<b>0</b>')+button('hudTrip',icon('heart')+'<b>—</b>')+
  button('hudUtilities',services.map(k=>'<span data-meter="'+k+'">'+icon(k)+'<i><b></b></i></span>').join(''))+
  button('hudMoney','<b>฿500,000</b><small class="hud-net">—</small>');
 const bar=document.createElement('nav');
 bar.dataset.noLocalize='';bar.id='hudBar';bar.className='hud-glass';
 bar.innerHTML=button('hudPause',icon('pause'))+button('hudTime','<b></b><small></small>')+
  button('hudBuild',icon('plus')+pair('สร้าง','Build'))+button('hudTraffic',icon('light'));
 for(const [id,symbol] of [['saveGameQuick','save'],['accountQuick','person']]){
  const b=byId(id);b.className='';b.innerHTML=icon(symbol);bar.append(b);
 }
 bar.insertAdjacentHTML('beforeend',button('hudMenu',icon('menu')));
 const builder=byId('buildDock');
 builder.className='hud-glass';
 const head=document.createElement('div');head.dataset.noLocalize='';head.id='hudBuildHead';
 head.innerHTML='<b id="hudBuildCost"><span></span><small class="hud-net">—</small></b><span id="hudActive"></span>'+button('hudMove',icon('move')+pair('ย้าย','Move'))+button('hudErase',icon('erase')+pair('รื้อ','Clear'))+button('hudExit',icon('close')+pair('ปิด','Exit'));
 builder.prepend(head);
 deck.append(bar,builder);
 const need=byId('hudNeed'),stop=byId('hudStopMap');
 const cells=Object.keys(labels).filter(k=>!services.includes(k)).map(kind=>{
  const cell=document.createElement('button');
  cell.type='button';cell.dataset.capacity=kind;
  cell.innerHTML=icon(kind)+'<span></span><b></b>';
  cell.onclick=()=>enter(kind);
  need.append(cell);
  return cell;
 });
 function syncStrip(){
  const hide=!stop.hidden||bar.hidden||!!panel||!data.demand;
  if(need.hidden!==hide)need.hidden=hide;
  if(!hide)updateStrip();
 }
 stop.onclick=deselect;
 function mapMode(mode){
  stop.hidden=isBuild()||!['land','erase'].includes(mode);
  if(!stop.hidden)stop.innerHTML=icon('close')+(mode==='land'?pair('ออกจากโหมดซื้อที่ดิน','Exit land purchase'):pair('หยุดรื้อถอน','Stop demolishing'));
  syncStrip();
 }
 const restore=byId('hudRestore');
 restore.innerHTML=icon('eye');
 sheet.innerHTML='<header><strong></strong><button type="button" id="hudBrand">SMCITY R43</button>'+button('hudClose',icon('close'))+'</header><div id="hudOptions"></div>';
 const content=byId('hudOptions');
 const isBuild=()=>root.dataset.hud==='build';
 const showMode=mode=>{
  root.dataset.hud=mode;
  builder.hidden=mode!=='build';bar.hidden=mode!=='city';
  top.hidden=bar.hidden;restore.hidden=mode!=='view';
  syncStrip();
 };
 const pressed=b=>b?.getAttribute('aria-pressed')==='true';
 function playback(){
  const speed=document.querySelector('.playback [data-speed][aria-pressed=true]');
  put(byId('hudTime').firstElementChild,byId('clock').textContent);
  put(byId('hudTime').lastElementChild,speed?.textContent||'1×');
  const paused=pressed(byId('pause')),b=byId('hudPause');
  if(pressed(b)!==paused){b.innerHTML=icon(paused?'play':'pause');b.setAttribute('aria-pressed',String(paused));}
  if(panel==='time')put(byId('hudDate'),byId('day').textContent);
 }
 function summary(d){
  data=d;
  put(byId('hudLv'),d.level||1);
  const progress=Math.max(0,Math.min(1,1-((d.level||1)*20-(d.peak??d.pop??0))/20));
  const line=byId('hudLevel').lastChild,value=100*progress+'%';
  if(line.style.getPropertyValue('--progress')!==value)line.style.setProperty('--progress',value);
  byId('hudLevel').classList.toggle('hud-notice',d.gifts>0);
  byId('hudMenu').classList.toggle('hud-notice',d.tasks>0);
  put(byId('hudPopulation').lastChild,fmt(d.pop));
  const mood=byId('hudTrip'),{n,tier,label}=moodLevel(d.happiness);
  if(mood.dataset.mood!==tier){
   mood.dataset.mood=tier;
   mood.innerHTML=face(tier)+'<b></b>';
  }
  put(mood.lastChild,n+'%');
  const title=tips.hudTrip[lang()]+' '+n+'% · '+label[lang()];
  if(mood.title!==title){mood.title=title;mood.setAttribute('aria-label',title);}
  // Use the same settlement preview as Budget, including waived upkeep.
  const cash='฿'+compact(d.money??500000),net=Number.isFinite(d.net)?Math.round(d.net):null;
  const sign=net>0?'+':net<0?'−':'',tone=net>0?'spare':net<0?'short':'even';
  const hourly=net==null?'—':sign+'฿'+compact(Math.abs(net))+'/hr';
  const description=tr('งบประมาณ','Budget')+' '+cash+' · '+tr('สุทธิต่อชั่วโมง','Net per hour')+' '+(net==null?'—':sign+'฿'+fmt(Math.abs(net)));
  for(const id of ['hudMoney','hudBuildCost']){
   const cell=byId(id);
   put(cell.firstElementChild,cash);put(cell.lastElementChild,hourly);
   if(cell.dataset.net!==tone)cell.dataset.net=tone;
   if(cell.title!==description){cell.title=description;cell.setAttribute('aria-label',description);}
  }
  syncStrip();
  const meters=byId('hudUtilities'),status=[];
  for(const item of meters.children){
   const k=item.dataset.meter,q=d.demand?.[k],{fill,tone}=utilityMeter(q);
   if(item.dataset.tone!==tone)item.dataset.tone=tone;
   if(item.style.getPropertyValue('--load')!==fill+'%')item.style.setProperty('--load',fill+'%');
   status.push(labels[k][lang()]+' '+(q?fmt(q.waiting)+' / '+fmt(q.capacity)+' ('+signed(capacityBalance(q))+')':'—'));
  }
  const details=status.join(' · ');
  if(meters.title!==details){meters.title=details;meters.setAttribute('aria-label',details);}
  if(panel==='needs'||panel==='utilities')updateRows();
 }
 function updateStrip(){
  for(const cell of cells){
   const k=cell.dataset.capacity,q=data.demand?.[k],net=capacityBalance(q);
   const stamp=[lang(),q?.capacity,net].join('/');
   if(cell.dataset.stamp===stamp)continue;
   cell.dataset.stamp=stamp;
   put(cell.children[1],q?.capacity??'—');
   put(cell.lastChild,signed(net));
   cell.dataset.balance=net>0?'spare':net<0?'short':'even';
   const status=net==null?'—':net<0?tr('ขาด ','Short ')+fmt(-net):net>0?tr('เหลือ ','Spare ')+fmt(net):tr('พอดี','At capacity');
   cell.title=labels[k][lang()]+' · '+tr('จุ ','Capacity ')+(q?fmt(q.capacity):'—')+' · '+status;
   cell.setAttribute('aria-label',cell.title);
  }
 }
 function updateRows(){
  for(const row of content.querySelectorAll('[data-need]')){
   const q=data.demand?.[row.dataset.need],net=capacityBalance(q);
   put(row.querySelector('span'),q?(panel==='utilities'?fmt(q.waiting)+' / ':'')+fmt(q.capacity):'—');
   put(row.lastChild,signed(net));
   row.dataset.balance=net>0?'spare':net<0?'short':'even';
  }
 }
 function close(){
  panel='';sheet.hidden=true;content.replaceChildren();syncStrip();
  byId('hudUtilities').setAttribute('aria-expanded','false');
  for(const b of bar.querySelectorAll('[aria-expanded]'))b.setAttribute('aria-expanded','false');
 }
 function enter(kind){
  close();deselect();showMode('build');
  if(kind)openCategory(group[kind],kind==='work'?'factory':kind);
 }
 function tools(key,title){
  current=key;
  byId('hudMove').setAttribute('aria-pressed',String(key==='move'));
  byId('hudErase').setAttribute('aria-pressed',String(key==='erase'));
  put(byId('hudActive'),(title&&window.SMCityLanguage?.text(title))||title||tr('เลือกเครื่องมือ','Select tool'));
  byId('hudTraffic').classList.toggle('hud-on',pressed(document.querySelector('[data-city-shortcut="trafficHeat"]')));
 }
 function exit(){
  close();showMode('city');
 }
 const levels=[
  ['master','เสียงรวม','Master'],['music','เพลง','Music'],
  ['effects','เอฟเฟกต์','Effects'],['ambience','บรรยากาศ','Ambience']
 ];
 const muteLabel=()=>audioEnabled()?tr('ปิดเสียงทั้งหมด','Mute all'):tr('เปิดเสียงทั้งหมด','Unmute all');
 function mixer(){
  const rows=levels.map(([id,th,en])=>{
   const value=getVolume(id);
   return '<label class="city-volume"><span>'+tr(th,en)+'</span>'+
    '<input type="range" min="0" max="100" step="1" data-volume="'+id+'" value="'+value+'" aria-label="'+tr(th,en)+'" aria-valuetext="'+value+'%">'+
    '<output>'+value+'%</output></label>';
  });
  return rows.join('')+'<button type="button" data-hud="mute">'+muteLabel()+'</button>'+tab('backMenu','กลับ','Back');
 }
 const pages={
  utilities:['ใช้ / รองรับ · เหลือ (+) / ขาด (−)','Used / capacity · Spare (+) / short (−)'],
  sound:['ปรับเสียง','Sound'],
  time:['เวลาและความเร็ว','Time and speed'],traffic:['การจราจร','Traffic'],
  menu:['เมืองของฉัน','My city'],needs:['ความจุ · เหลือ (+) / ขาด (−)','Capacity · Spare (+) / Short (−)'],
  mayor:['นายกและภารกิจ','Mayor and missions']
 };
 const anchors={utilities:'hudUtilities',time:'hudTime',traffic:'hudTraffic',menu:'hudMenu'};
 function options(key){
  if(key==='sound')return mixer();
  if(key==='time'){
   const speeds=[...document.querySelectorAll('.playback [data-speed]')].filter(b=>!b.hidden&&b.style.display!=='none');
   return '<strong id="hudDate"></strong><div class="hud-speeds">'+speeds.map(b=>'<button data-speed-choice="'+b.dataset.speed+'" aria-pressed="'+pressed(b)+'">'+b.textContent+'</button>').join('')+'</div>'+tab('skip','ข้ามวัน','Skip day');
  }
  if(key==='traffic')return tab('signalManage','ไฟจราจร','Signals')+tab('cityAiQuotaButton','โควตา AI · '+fmt(data.ai),'AI credits · '+fmt(data.ai))+
   tab('trafficHeat',pressed(document.querySelector('[data-city-shortcut="trafficHeat"]'))?'ปิดแผนที่รถติด':'แผนที่รถติด',pressed(document.querySelector('[data-city-shortcut="trafficHeat"]'))?'Hide traffic':'Traffic map')+tab('vehicleUpgrade','โรงรถและ F1','Garage & F1')+tab('missionDashboard','สรุปรายวัน','Daily report');
  if(key==='mayor')return tab('mayor:level','ภารกิจหลัก','Missions')+tab('mayor:status','สถานะนายก','Mayor status')+tab('mayor:issues','บริหาร · '+fmt(data.tasks),'Tasks · '+fmt(data.tasks))+tab('mayor:effects','สถานะพิเศษ','Effects')+tab('mayor:history','ประวัติ','History')+tab('missionDashboard','สรุปรายวัน','Daily report');
  if(key==='needs'||key==='utilities')return (key==='utilities'?services:Object.keys(labels)).map(k=>'<button type="button" data-need="'+k+'">'+labels[k][lang()]+'<span></span><b></b></button>').join('');
  return tab('mayor','นายกและภารกิจ','Mayor & missions')+tab('needs','ความต้องการ','City needs')+
   tab('citizenDashboard','ประชาชน','Residents')+tab('touristDashboard','นักท่องเที่ยว · '+fmt(data.visitors),'Tourists · '+fmt(data.visitors))+
   tab('view-2d','มุมมอง '+byId('view-2d').textContent,'View '+byId('view-2d').textContent)+
   tab('toggleCarDiamonds',pressed(byId('toggleCarDiamonds'))?'ซ่อนสถานะรถ':'แสดงสถานะรถ',pressed(byId('toggleCarDiamonds'))?'Hide statuses':'Show statuses')+
   tab('toggleEyeComfort',pressed(byId('toggleEyeComfort'))?'ธีมสว่าง':'ธีมมืด',pressed(byId('toggleEyeComfort'))?'Light theme':'Dark theme')+
   tab('sound','ปรับเสียง','Sound')+
   tab('view','ชมเมือง','City view')+tab('menu','เมนูหลักและตั้งค่า','Menu & settings');
 }
 function open(key){
  if(panel===key)return close();
  if(!panel)deselect();else close();
  panel=key;syncStrip();sheet.hidden=false;
  byId(anchors[key]||'hudMenu').setAttribute('aria-expanded','true');
  put(sheet.querySelector('strong'),pages[key][lang()]);
  byId('hudBrand').hidden=key!=='menu';
  content.innerHTML=options(key);
  if(key==='needs'||key==='utilities')updateRows();
  if(key==='time')playback();
  content.scrollTop=0;
 }
 content.oninput=e=>{
  const input=e.target,channel=input.dataset.volume;
  if(!channel)return;
  setVolume(channel,input.valueAsNumber);
  input.nextElementSibling.textContent=input.value+'%';
  input.setAttribute('aria-valuetext',input.value+'%');
 };
 content.onchange=e=>{
  if(e.target.dataset.volume==='effects')playSound('tap');
 };
 content.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const key=b.dataset.hud;
  if(key==='sound')return open('sound');
  if(key==='backMenu')return open('menu');
  if(key==='mute'){
   toggleAudio();
   b.textContent=muteLabel();
   return;
  }
  if(b.dataset.need)return enter(b.dataset.need);
  if(key==='needs'||key==='mayor')return open(key);
  close();
  if(b.dataset.speedChoice)return document.querySelector('.playback [data-speed="'+b.dataset.speedChoice+'"]').click();
  if(key==='view'){deselect();showMode('view');return;}
  if(key.startsWith('mayor:'))return document.querySelector('#mayorRail [data-mayor-tab="'+key.slice(6)+'"]').click();
  if(byId(key))byId(key).click();else choose(key);
 };
 byId('hudBrand').onclick=()=>document.querySelector('.dashboard-title').click();
 byId('hudClose').onclick=close;
 byId('hudPause').onclick=()=>{close();byId('pause').click();};
 for(const [key,id] of Object.entries(anchors)){
  const el=byId(id);el.setAttribute('aria-expanded','false');el.setAttribute('aria-controls','hudSheet');el.onclick=()=>open(key);
 }
 byId('hudLevel').onclick=()=>byId('cityLevelButton').click();
 byId('hudTrip').onclick=openHappiness;
 byId('hudPopulation').onclick=()=>choose('citizenDashboard');
 byId('hudMoney').onclick=()=>document.querySelector('[data-inspect="money"]').click();
 byId('hudBuild').onclick=()=>enter();
 for(const [id,key] of [['hudMove','move'],['hudErase','erase']])byId(id).onclick=()=>choose(current===key?'hand':key);
 byId('hudExit').onclick=deselect;
 restore.onclick=exit;
 document.addEventListener('pointerdown',e=>{
  if(panel&&!sheet.contains(e.target)&&!e.target.closest('#hudTime,#hudMenu,#hudTraffic,#hudUtilities'))close();
 },true);
 document.addEventListener('keydown',e=>{
  if(panel==='sound'&&e.key==='Escape'&&sheet.contains(e.target)){close();e.preventDefault();return;}
  if(e.key!=='Escape'||document.querySelector('dialog[open]')||e.target.closest('input,textarea,[contenteditable]'))return;
  if(panel)close();else if(isBuild())deselect();else if(root.dataset.hud==='view')exit();else return;
  e.preventDefault();
 },true);
 function localize(){
  need.setAttribute('aria-label',tr('ความจุและที่เหลือหรือขาด แตะเพื่อสร้าง','Capacity and balance. Select a category to build.'));
  for(const [id,v] of Object.entries(tips)){
   const b=byId(id);b.title=v[lang()];b.setAttribute('aria-label',b.title);
  }
  summary(data);close();
 }
 new MutationObserver(localize).observe(root,{attributes:true,attributeFilter:['lang']});
 const watcher=new MutationObserver(playback);
 for(const id of ['clock','day'])watcher.observe(byId(id),{childList:true,characterData:true,subtree:true});
 watcher.observe(document.querySelector('.playback'),{attributes:true,subtree:true,attributeFilter:['aria-pressed']});
 exit();localize();playback();
 return {summary,tools,exit,isBuild,mapMode};
}
