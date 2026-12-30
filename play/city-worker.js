import {ensureCityGates} from './city-gate.js?v=r44.44-joins';
import {sampleTrafficHeat} from './traffic-heat.js?v=r44.19';
import {smartSignal,signalList,syncSignals,changeSignal,controlSM1Signal,signalTimingTick} from './upgrades.js?v=r44.46-signals';
import {packCity} from './cloud-codec.js?v=r44.39-online-save';
// Play uses the same simulation as LAB. Only this entry point runs city management.
import {createCoreRuntime} from '../core/worker-runtime.js?v=r44.44-joins';
import {createLiveIntelligence} from '../core/live-intelligence.js?v=r44.34';
import {createLiveParking} from '../core/live-parking.js?v=r44.36';
import {PHASE,PATH_STATE,alignSavedQueues} from '../core/traffic-kernel.js?v=r44.27';
import {removeBuildingPortal} from '../core/road-network.js?v=r44.44-joins';
import {repairFrontages,repairRoutes,relocateLot} from './frontage-repair.js?v=r44.44-joins';
import {backupFrontages,decodePlaySave} from './local-save.js?v=r44.44-joins';
import {createManagement} from './management.js?v=r44.46-signals';
import {zoningError} from './buildings.js?v=r44.44-joins';
import {quote,purchase} from './city-rules.js?v=r44.19';

let city,seconds=0,lastView=-Infinity,lastLevel=0,lastLedgerHour=-1;
let heatEnabled=false,lastHeat=-Infinity;
function publishHeat(force=false){if(!heatEnabled||!city)return;const now=performance.now();if(!force&&now-lastHeat<500)return;lastHeat=now;post({type:"trafficHeat",edges:sampleTrafficHeat(core.getNet(),core.soa)});}
const warpLandings=[];
const intel=createLiveIntelligence(),parking=createLiveParking(intel,(t,b,reason)=>{
 if(t.resident?.tech==='warp'&&b>=0&&warpLandings.length<48){
  const bay=parking.lots.get(t.to)?.bays[b];if(bay)warpLandings.push({x:bay.x,y:bay.y});
 }
 city?.finish(t,b,reason);
});
// Sample only real road congestion, not parking, route requests or elapsed trip time.
let congestionSample=-Infinity;
const gameplayObserver={onPreStep(dt,frame,now,r){if(city)city.data.now=city.data.start+now;if(frame%4===0&&(city?.data.signalSettings?.size||city?.data.signalDefaults))signalTimingTick(r.getNet());if(now-congestionSample<1&&now>=congestionSample)return;congestionSample=now;if(!city?.hasTourists()||!parking.trips.size)return;const s=r.soa;for(let i=0;i<s.highWater;i++){if(!s.active[i]||s.phase[i]!==PHASE.DRIVING||s.pathState[i]!==PATH_STATE.READY||s.waitSeconds[i]<=1)continue;const t=parking.trips.get(s.agentId[i]);if(!t||t.state!=='road')continue;const c=city.data.people.get(t.resident?.cityId);if(!c?.tourist||!c.flight||!c.flight.service)continue;t.congestionMinutes=(t.congestionMinutes||0)+Math.min(1,s.waitSeconds[i]-1);}}};
// Settle on the exact hour even when an accelerated batch crosses it.
let settledAt=-1;
const settlement={onPostStep(dt,frame,now){
 if(city&&now+city.data.start+1e-7>=city.data.current.meter.next){city.advance(now);settledAt=now;}
}};
const core=createCoreRuntime([intel,gameplayObserver,parking.plugin,settlement],{motionFactor:2}),cache=new Map();
core.hooks.signalPolicy=smartSignal;
function detail(){return {...city.snapshot(true),signals:signalList(core.getNet()),signalDefaults:city.data.signalDefaults||{eastWest:8,northSouth:8}};}
const post=(msg,transfer)=>self.postMessage(msg,transfer||[]);
// Effects are transient and travel on existing frames. The ledger is never
// limited or replayed when the user restores a saved game.
const payouts=new Map();let showMood=true;
const failures=[];
function onMood(id,x,y,outcome,detail={}){if(showMood&&failures.length<12)failures.push({x,y,amount:0,outcome,...detail});}
function status(){return showMood?city.visualStatus():{tripStarts:[],shortages:[]};}
function onPayout(id,x,y,amount,tourist,f1=false){
 if(!showMood&&!tourist&&!f1)return;
 const key=(f1?'f1:':tourist?'tour:':'mission:')+id;
 const prev=payouts.get(key);
 if(prev)prev.amount+=amount;
 else if(payouts.size<12)payouts.set(key,{x,y,amount,tourist,f1});
}
// Only the garage requests a roster. Follow at most one driver per frame.
let followed=0,agentHint=0;
function garage(){
 const drivers=[],population=[0,0,0,0];
 for(const c of city.data.people.values()){
  if(c.tourist||c.retiring)continue;
  const trait=c.profile.trait;population[trait]++;
  if(c.tech)drivers.push({id:c.id,trait,key:c.tech});
 }
 return {drivers,population};
}
function target(){
 const c=city.data.people.get(followed);
 if(!c?.tech||c.tourist)return null;
 let trip=null;
 if(c.flight){
  trip=parking.trips.get(agentHint||c.agent);
  if(trip?.resident?.cityId!==c.id){
   trip=null;
   for(const t of parking.trips.values())if(t.resident?.cityId===c.id){trip=t;agentHint=t.agent;break;}
  }
 }
 const f=parking.lots.get(c.at),bay=f?.bays[trip?.fromBay??c.bay];
 return {id:c.id,key:c.tech,agent:trip?.agent||0,state:trip?.state||'parked',
  next:!!trip&&trip.resident.tech!==c.tech,x:bay?.x??f?.x,y:bay?.y??f?.y};
}
function view(full=false,receipt=null,withGarage=false){
 const state=full?detail():city.snapshot();
 if(withGarage)state.garage=garage();
 post({type:'ledger',state,receipt});
}
function ready(msg,m){
 if(m.initial){
  seconds=m.seconds||0;core.restoreClock(seconds);parking.setElapsed(seconds);
  parking.setCommute(false,true);
  for(const l of m.initial.lots)parking.add(l);
  ensureCityGates(core,parking);
  city=createManagement(parking,m.initial,seconds,null,onPayout,onMood);
 }else{
  const a=m.action;
  if(a?.lot)parking.add({...a.lot,parked:0});
  purchase(city.data,a);city.sync();
 }
 syncSignals(core.getNet(),city.data);cache.clear();
 post({...msg,state:detail(),mood:status(),stats:parking.snapshot({},cache)});publishHeat(true);
}
function edit(m){
 if(!m.initial){
  const candidate=m.action?.lot||m.action?.move;
  const error=quote(m.action,city.data).error||(candidate&&!city.data.roadLab&&zoningError(candidate,[...parking.lots.values()].map(f=>f.plot)));
  if(error){post({type:'refused',error});return;}
 }
 if(m.action?.move){
  const l=m.action.move,f=parking.lots.get(l.id);
  if(!f?.plot||f.plot.key!==l.key||f.capacity!==l.capacity){post({type:'refused',error:'ไม่พบอาคารเดิม'});return;}
  if(m.ops.length>2){
   // Legacy saves can defer a road compaction until their first edit.
   core.handleMessage({...m,ops:m.ops.slice(0,-2)},()=>{});
  }
  if(!relocateLot(core,parking,l)){post({type:'refused',error:'ตำแหน่งใหม่ไม่มีทางเข้าออกที่เชื่อมกับถนน'});return;}
  ready({type:'topologyReady',plotsOnly:m.ops.length===2},m);return;
 }
 const ids=m.ops.filter(o=>o.op==='removePortal'&&o.demolish).map(o=>o.portalId);
 if(ids.length){
  parking.removeMany(ids);
  if(ids.length===m.ops.length){
   for(const id of ids)removeBuildingPortal(core.getNet(),id);
   ready({type:'topologyReady',plotsOnly:true},m);return;
  }
 }
 core.handleMessage(m,msg=>ready(msg,m));
}
function emit(msg,transfer){
 if(msg.type==='frame'){
  publishHeat();
  seconds=msg.nowSeconds;
  // Carry the assigned upgrade independently of the base paint in the render packet.
  const f1=[];
  for(const t of parking.trips.values()){
    const r=t.resident;
    if(!r||r.tourist)continue;
    const tech=r.tech;
    if(tech)f1.push([t.agent,tech]);
  }
  msg.f1=f1;
  const s=core.soa,ids=new Uint32Array(msg.count),fx=[],techById=new Map(f1);
  for(let i=0,k=0;i<s.highWater&&k<msg.count;i++)
   if(s.active[i]&&s.phase[i]===PHASE.DRIVING&&s.laneId[i]>=0){const id=s.agentId[i];ids[k++]=id;const tech=techById.get(id);if(tech==='speed'||tech==='smart')fx.push([id,s.speed[i],s.changeFromLaneId[i]>=0]);}
  msg.f1Fx=fx;
  const lab=parking.snapshot(msg,cache);
  lab.simSeconds=seconds;msg.roadIds=ids;msg.lab=lab;
  if(warpLandings.length)msg.warpLandings=warpLandings.splice(0);
  if(followed){msg.followId=followed;msg.target=target();}
  const now=performance.now();
  if(payouts.size||failures.length){
   // Keep at least one failure in a busy frame; success effects never starve reasons.
   const wins=[...payouts.values()],bad=failures.slice(0,wins.length?6:12);
   msg.payouts=[...bad,...wins.slice(0,12-bad.length)];payouts.clear();failures.length=0;
  }
  if(now-lastView>=400||city.data.level!==lastLevel||city.data.current.meter.next!==lastLedgerHour){lastLedgerHour=city.data.current.meter.next;lastView=now;lastLevel=city.data.level;msg.state=city.snapshot(false,lab.waiting);msg.mood=status();}
 }
 post(msg,transfer);
}
self.onmessage=async({data:m})=>{
 try{
  switch(m.type){
   case 'followF1':{
    followed=Number.isSafeInteger(m.id)&&m.id>0?m.id:0;agentHint=0;
    if(followed)post({type:'f1Target',followId:followed,target:target()});
    return;
   }
   case 'trafficHeat':heatEnabled=!!m.visible;if(heatEnabled)publishHeat(true);return;
   case 'moodVisibility':showMood=!!m.visible;failures.length=0;for(const [k,v] of payouts)if(!v.tourist&&!v.f1)payouts.delete(k);if(city)post({type:'moodStatus',mood:status()});return;
   case 'restorePlay':{
    followed=agentHint=warpLandings.length=0;
    const s=m.save;
    const {entries}=await repairFrontages(s,backupFrontages);
    seconds=s.seconds;congestionSample=-Infinity;core.restoreTraffic(s.traffic);intel.restore(s.intelligence);
    parking.restore(s.parking);parking.setCommute(false,true);ensureCityGates(core,parking);cache.clear();
    city=createManagement(parking,s.map,seconds,s.management,onPayout,onMood);
    syncSignals(core.getNet(),city.data);
    repairRoutes(core,entries);
    alignSavedQueues(s.traffic);
    post({type:'playRestored',stats:parking.snapshot({},cache),state:detail(),mood:status()});return;
   }
   case 'savePlay':{
    try{
     const traffic=core.captureTraffic();
     // One clone keeps all queue identities and the cash ledger on the same tick.
     const data={...m.city,version:2,traffic,savedAt:Date.now(),seconds:traffic.nowSeconds,
       parking:parking.capture(),intelligence:intel.capture(),management:city.data};
     // Check the same captured state the loader will see before replacing a slot.
     if(!data.map.roadLab)decodePlaySave(data);
     if(m.cloud){post({type:'cloudReady',requestId:m.requestId,blob:await packCity(data)});return;}
     if(m.viaPage){post({type:"storeCity",data});return;}
     throw Error('กรุณาบันทึกออนไลน์ หรือใช้เมนูไฟล์สำรองของบัญชีผู้สร้าง');
    }catch(e){post({type:m.cloud?'cloudError':'playSaveError',requestId:m.requestId,message:e.message});}
    return;
   }
   case 'editBatch':edit(m);return;
   case 'brandBonus':{
    if(city){city.data.money+=1000000;view(true);}
    return;
   }
   case 'cityAction':{
    const gift=m.op==='claim'?city.data.gifts[0]:null;
    const message=m.op==='signal'?changeSignal(core.getNet(),city.data,m.id,m.payment):m.op==='signal-control'?controlSM1Signal(core.getNet(),city.data,m):city.command(m);if(message)post({type:'notice',message});
    view(true,!message&&gift?{gift}:!message&&m.op==='land'?{land:m.id}:null,m.op==='vehicle');return;
   }
   case 'skipDay':{
    if(!city||m.day!==city.data.current.day){post({type:'daySkipRefused',message:'วันเปลี่ยนแล้วหรือเมืองยังไม่พร้อม'});return;}
    // Resolve queued route callbacks before disposing their trips.
    core.captureTraffic();
    seconds=city.skipDay();congestionSample=-Infinity;core.restoreClock(seconds);cache.clear();payouts.clear();failures.length=0;lastView=-Infinity;
    // Publish a fresh traffic frame even if the player had paused.
    core.handleMessage({type:'step',steps:1,simDt:1/30},emit);
    post({type:'daySkipped',state:detail()});return;
   }
   case 'inspect':if(city)post({type:'building',info:city.inspect(m.id)});return;
   case 'summary':if(city){if(m.life==='people'||m.life==='travel')post({type:'lifeView',life:m.life,records:city.lifeSnapshot(m.life==='travel')});else view(true,null,!!m.garage);}return;
   case 'step':{
    // Settle the 06:00 ledger after the last movement, including arrivals on the boundary.
    core.handleMessage(m,(frame,transfer)=>{
     if(frame.type==='frame'&&city&&frame.nowSeconds!==settledAt)city.advance(frame.nowSeconds);
     emit(frame,transfer);
    });
    return;
   }
  }
  core.handleMessage(m,emit);
 }catch(e){post({type:'labNotice',message:'ERROR: '+e.message});}
};
