import {roundaboutEdges} from '../core/roundabout.js?v=r44.22';
import {evalCurve} from '../core/math-curves.js?v=r44.19';
import {resolveLaneSignal,LANE_SIGNAL,TL_STATE} from '../core/traffic-kernel.js?v=r44.19';
export const techs=[
 {key:'speed',name:'รถเร็ว',cost:50000,description:'ความเร็วสูงสุด 3 เท่า ไม่แซงเพื่อทำความเร็ว'},
 {key:'smart',name:'รถอัจฉริยะ',cost:100000,description:'ความเร็วสูงสุด 3 เท่า แซงเมื่อปลอดภัย'},
 {key:'fly',name:'รถบิน',cost:1000000,description:'บินตามแนวถนน ข้ามคิวบนพื้น'},
 {key:'warp',name:'รถวาร์ป',cost:5000000,description:'ชาร์จ 20 นาทีเกมแล้วไปยังที่จอดปลายทาง'}
];
import {styles as traits} from './lifestyle.js?v=r44.19';
export {traits};
export const AI_PRICE=1000000;
const empty=()=>({speed:0,smart:0,fly:0,warp:0});
export function fleet(d){
 const owned=d.vehicles??=traits.map(empty);
 const counts=traits.map(empty);
 let unassigned=0;
 const techKeys=techs.map(t=>t.key);
 // The starter gift is one car per type, including tutorial claims in older cities.
 // Only unclaimed credits are converted. An assigned or paid car stays with its driver.
 function starters(){
  if(d.starterFleet===1)return;
  const rewards=d.tutorialRewards??={};
  const preferred=[2,3,1,0];
  for(const [i,key] of techKeys.entries()){
   const granted=key==='speed'?rewards.speed:rewards.fleet;
   const unused=key==='speed'?d.tutorialSpeedCredit:d.tutorialFleetCredits?.[key];
   if(granted&&unused!==1&&owned.some(row=>row[key]>0))continue;
   owned[preferred[i]][key]++;d.cars++;
  }
  d.tutorialFleetCredits={smart:0,fly:0,warp:0};d.tutorialSpeedCredit=0;
  rewards.fleet=rewards.speed=true;d.starterFleet=1;
 }
 function offer(c,overflow=true){
  if(c.tourist||c.retiring||c.tech||!unassigned)return;
  const t=c.profile.trait;
  function assign(src,key){
   if(counts[src][key]>=owned[src][key])return false;
   if(src!==t){owned[src][key]--;owned[t][key]++;}
   counts[t][key]++;c.tech=key;unassigned--;return true;
  }
  for(const key of techKeys)if(assign(t,key))return;
  if(!overflow)return;
  // An idle car may move groups. Never take an active driver's car.
  for(const key of techKeys)for(let i=0;i<4;i++)if(assign(i,key))return;
 }
 function release(c){
  if(c.tech){counts[c.profile.trait][c.tech]--;unassigned++;delete c.tech;}
 }
 function sync(){
  for(const row of counts)Object.assign(row,empty());
  for(const c of d.people.values())if(c.tech&&!c.tourist)counts[c.profile.trait][c.tech]++;
  unassigned=0;
  for(let i=0;i<4;i++)for(const key of techKeys)unassigned+=Math.max(0,owned[i][key]-counts[i][key]);
  // Honor the selected group before distributing its unused cars elsewhere.
  for(const overflow of [false,true]){
   if(!unassigned)break;
   for(const busy of [false,true])for(const c of d.people.values()){
    if(!unassigned)break;
    if(!!c.flight===busy)offer(c,overflow);
   }
  }
 }
 function grant(workers=false){
  const free=[0,0,0,0];
  if(!workers)for(const c of d.people.values())if(!c.tourist&&!c.tech)free[c.profile.trait]++;
  for(const [i,{key}] of techs.entries()){
   const n=Math.max(...free),trait=workers?0:n>0?free.indexOf(n):i;
   owned[trait][key]++;free[trait]--;d.cars++;
  }
  sync();return 4;
 }
 function purchase(trait,key,payment){
  const t=techs.find(t=>t.key===key);
  if(!t||!Number.isInteger(trait)||!owned[trait])return 'เลือกกลุ่มประชากรและรถก่อน';
  if(payment==='tutorial'){if(key==='speed'){if(d.tutorialSpeedCredit!==1)return 'ไม่มีสิทธิ์อัปเกรดรถฟรี';d.tutorialSpeedCredit=0;}else{if(d.tutorialFleetCredits?.[key]!==1)return 'ไม่มีสิทธิ์อัปเกรดรถฟรี';d.tutorialFleetCredits[key]=0;}}
  else{if(payment!=='cash'&&payment!=null)return 'เลือกกลุ่มประชากรและรถก่อน';
   if(![...d.people.values()].some(c=>!c.tourist&&!c.retiring&&!c.tech&&c.profile.trait===trait))return 'กลุ่มนี้ไม่มีคนขับว่าง';
   if(d.money<t.cost)return 'เงินเมืองไม่พอ';d.money-=t.cost;d.current.spent+=t.cost;}
  owned[trait][key]++;d.cars++;sync();
  return 'ซื้อ'+t.name+'ให้กลุ่ม'+traits[trait]+'แล้ว';
 }
 // Convert unallocated crates from the first LAB builds once.
 const prior=d.cars||0;
 if(prior&&!owned.some(row=>Object.values(row).some(Boolean))){
  for(let i=0;i<prior;i++)owned[i%4][techs[i%4].key]++;
 }
 starters();sync();
 return {offer,release,grant,purchase,sync,counts,owned};
}

// The kernel owns yellow, clearance, reservations and all transitions. Only
// choose the next green on intersections where the player installed AI.
const FORCE_WAIT_MINUTES=120;
export function smartSignal(j,net,now,total){
 if(!total||j.phaseTimer<5||now<(j.nextPoll??0))return null;
 j.nextPoll=now+.65;
 let best=-1,value=-Infinity,longest=-1,forced=-1;
 for(let i=0;i<j.approachGroupIds.length;i++){
  const q=j.approachQueueCount[i];if(!q||i===j.currentGroup)continue;
  const wait=j.approachWaitSince[i]<0?0:now-j.approachWaitSince[i];
  if(wait>=FORCE_WAIT_MINUTES&&wait>longest){longest=wait;forced=i;}
  const rank=q+wait*.5;
  if(rank>value){best=i;value=rank;}
 }
 if(forced!==-1)return {nextGroup:forced};
 if(best<0||j.phaseTimer<18&&value<=j.approachQueueCount[j.currentGroup])return null;
 return {nextGroup:best};
}
const key=n=>n.x+','+n.y;
// Count physical arms separately from controlled entries. A one-way exit
// completes a T, while a bend, a split with one inlet or a rotary needs no light.
function eligible(net,j){
 if(!j||j.approachGroupIds.length<2)return false;
 const n=net.nodes.get(j.nodeId);
 return n.edgeIds.size>=3&&n.outgoingGroups.length>0&&!j.rotary;
}
export function signalList(net){
 return net.junctions.filter(j=>eligible(net,j)).map(j=>{
  const n=net.nodes.get(j.nodeId);
  return {id:n.id,x:n.x,y:n.y,smart:j.mode==='smart',mode:j.mode,green:j.greenSeconds,setting:j.sm1Setting||{eastWest:j.greenSeconds,northSouth:j.greenSeconds},currentGroup:j.currentGroup,phaseTimer:j.phaseTimer,approaches:j.approachGroupIds.map((id,i)=>{
   const light=resolveLaneSignal(j,i);
   return {index:i+1,axis:signalAxis(net,j,i),light:light===LANE_SIGNAL.GO?'green':light===LANE_SIGNAL.SAFE_STOP?'yellow':'red',queue:j.approachQueueCount[i]};
  })};
 });
}
export function syncSignals(net,d){
 d.smartSignals??=new Set();
 const active=new Set(),ring=roundaboutEdges(net.edges.values(),net.nodes);
 for(const j of net.junctions){
  const n=net.nodes.get(j.nodeId),k=key(n);
  j.rotary=ring.size>0&&[...n.edgeIds].some(id=>ring.has(id));
  if(!eligible(net,j)){j.mode='none';delete j.sm1Setting;continue;}
  if(d.smartSignals.has(k)){active.add(k);j.mode='smart';}
  else if(j.mode!=='manual')j.mode='auto';
  applySetting(net,j,d);
 }
 d.ai+=d.smartSignals.size-active.size;d.smartSignals=active;
}
export function changeSignal(net,d,id,payment){
 const j=net.junctions[net.nodeToJunction.get(id)];
 if(!eligible(net,j))return 'ไม่พบไฟจราจรที่แยกนี้';
 const k=key(net.nodes.get(id));
 if(payment==='refund'){
  if(!d.smartSignals.delete(k))return 'ยังไม่ได้ติดตั้ง AI';
  d.ai++;j.mode='auto';if(d.signalSettings?.has(k))d.signalSettings.get(k).mode='auto';applySetting(net,j,d);return 'คืนโควต้า AI แล้ว 1 จุด';
 }
 if(d.smartSignals.has(k))return 'แยกนี้ติดตั้ง AI แล้ว';
 if(payment==='credit'&&d.ai>0)d.ai--;
 else if(payment==='cash'&&d.money>=AI_PRICE){d.money-=AI_PRICE;d.current.spent+=AI_PRICE;}
 else return 'เงินหรือโควต้า AI ไม่เพียงพอ';
 d.smartSignals.add(k);j.mode='smart';j.nextPoll=0;return 'ติดตั้งแยก AI แล้ว';
}

// SM1 signal settings at the worker boundary; kernel retains its yellow/clearance FSM.
const validMinutes=n=>Number.isInteger(n)&&n>=5&&n<=240;
function signalAxis(net,j,i){
 const g=net.edgeGroups[j.approachGroupIds[i]],e=g&&net.edges.get(g.edgeId);
 if(!e)return 'eastWest';
 const p=evalCurve(e.centerCurve,e.startNodeId===j.nodeId?0:e.centerCurve.length,{});
 return Math.abs(p.dy)>Math.abs(p.dx)?'northSouth':'eastWest';
}
function applySetting(net,j,d){
 const k=key(net.nodes.get(j.nodeId));const s=d.signalSettings?.get(k)||d.signalDefaults;
 if(!s){delete j.sm1Setting;return;}
 j.sm1Setting={eastWest:s.eastWest,northSouth:s.northSouth};
 if(j.mode!=='smart')j.mode=s.mode==='manual'?'manual':'auto';
 updateSignalDuration(net,j);
}
function updateSignalDuration(net,j){if(j.sm1Setting)j.greenSeconds=j.sm1Setting[signalAxis(net,j,j.currentGroup)]||8;}
export function signalTimingTick(net){for(const j of net.junctions)if(j.sm1Setting&&j.mode!=='smart')updateSignalDuration(net,j);}
export function controlSM1Signal(net,d,m){
 const list=net.junctions.filter(j=>eligible(net,j));
 d.signalSettings??=new Map();
 const defaults=d.signalDefaults||{eastWest:8,northSouth:8,mode:'auto'};
 const id=j=>key(net.nodes.get(j.nodeId));
 const existing=j=>({...defaults,...d.signalSettings.get(id(j)),mode:j.mode==='manual'?'manual':'auto'});
 if(['defaults-save','defaults-apply','defaults-reset','save'].includes(m.action)){
  const reset=m.action==='defaults-reset',ew=reset?6:Number(m.eastWest),ns=reset?6:Number(m.northSouth);
  if(!validMinutes(ew)||!validMinutes(ns))return 'เวลาไฟเขียวต้องเป็นจำนวนเต็ม 5–240 นาที';
  if(m.action==='save'){const j=list.find(j=>j.nodeId===m.id);if(!j||j.mode==='smart')return 'เลือกแยกที่ไม่ได้ใช้ AI';d.signalSettings.set(id(j),{...existing(j),eastWest:ew,northSouth:ns});applySetting(net,j,d);return '';}
  // Saving defaults alone must not alter existing junctions.
  for(const j of list){const old=existing(j);if(m.action==='defaults-save'){if(!d.signalSettings.has(id(j)))d.signalSettings.set(id(j),old);}else if(j.mode!=='smart'){d.signalSettings.set(id(j),{...old,eastWest:ew,northSouth:ns,mode:reset?'auto':old.mode});}}
  d.signalDefaults={eastWest:ew,northSouth:ns,mode:'auto'};for(const j of list)applySetting(net,j,d);return '';
 }
 const j=list.find(j=>j.nodeId===m.id);if(!j||j.mode==='smart')return 'เลือกแยกที่ไม่ได้ใช้ AI';
 const s=existing(j);
 if(m.action==='manual'||m.action==='auto'){s.mode=m.action;d.signalSettings.set(id(j),s);applySetting(net,j,d);return '';}
 if(m.action==='switch'&&j.mode==='manual'){if(![TL_STATE.ONGOING,TL_STATE.EXTENDING,TL_STATE.EXTENDED].includes(j.state))return 'รอไฟเหลืองและเคลียร์แยกก่อน';j.nextGroup=(j.currentGroup+1)%j.approachGroupIds.length;j.state=TL_STATE.ENDING;j.phaseTimer=0;return '';}
 return 'คำสั่งไฟจราจรไม่ถูกต้อง';
}
