import {ensureCityGates} from '../play/city-gate.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG} from '../core/catalog.js';
import {starterCity,planRoad} from '../play/roads.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {planDemolition} from '../play/demolition.js';
import {mapOps} from '../render/scenarios.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {createLiveIntelligence} from '../core/live-intelligence.js';
import {createLiveParking} from '../core/live-parking.js';
import {createManagement} from '../play/management.js';
import {newLedger,quote,purchase,quota,roadInfo,landAvailable,newDay,performanceBreakdown} from '../play/city-rules.js';
import {decodePlaySave} from '../play/local-save.js';
import {profile,planForDay} from '../play/lifestyle.js';

const xy=(x,y)=>({x,y});
function town(){
 let m=planRoad(starterCity(),xy(195,55),xy(224,55),'medium').map;
 for(const [k,x,y] of [['home',202,51],['factory',210,51],['mall',218,51],['park',205,59],['restaurant',215,59]]){
  const plan=planBuilding(m,k+'_starter',xy(x,y));assert.ok(plan.lot,plan.error);m=plan.map;
 }
 return m;
}
function sim(m=town(),saved=null,payout=null,mood=null,gates=false){
 let city;
 const intel=createLiveIntelligence(),p=createLiveParking(intel,(...args)=>city.finish(...args));
 const r=createCoreRuntime([intel,p.plugin]);
 if(saved){
  r.restoreTraffic(saved.traffic);intel.restore(saved.intelligence);p.restore(saved.parking);
 }else{
  r.handleMessage({type:'editBatch',ops:[...mapOps({...m,lots:[]}),...m.lots.map(lotPortal)]},()=>{});
  for(const l of m.lots)p.add(l);
 }
 if(gates)ensureCityGates(r,p);
 p.setCommute(false,true);let tick=Math.round((saved?.seconds||0)*30);
 city=createManagement(p,m,tick/30,saved?.management,payout,mood);
 function advance(n){
  for(let i=0;i<n;i++){
   tick+=10;city.advance(tick/30);
   r.handleMessage({type:'step',simDt:1/30,steps:10},v=>{if(v.type==='frame')r.handleMessage({type:'returnBuffer',buffer:v.buffer},()=>{})});
  }
 }
 function capture(){
  const traffic=r.captureTraffic();
  return structuredClone({version:2,map:m,seconds:traffic.nowSeconds,speed:10,management:city.data,traffic,parking:p.capture(),intelligence:intel.capture(),camera:{center:xy(195,55),scale:16,yaw:0,tilt:.7}});
 }
 return {p,city,advance,capture,soa:r.soa};
}
test('original prices, tier rights, land and main bridge maintenance',()=>{
 const d=newLedger(starterCity());assert.equal(d.money,500000);assert.equal(d.roadUpkeep,0);
 const tower={lot:{...town().lots[0],key:'home_large'}};
 assert.ok(quote(tower,d).error);
 const a={lot:town().lots[0]};purchase(d,a);assert.equal(d.money,476000);assert.equal(quota('home_large',d).remaining,1);
 assert.equal(roadInfo(town()).upkeep,29);
 assert.ok(d.opened.has('9:2'));assert.ok(!landAvailable('9:2',d.opened));assert.ok(landAvailable('10:4',d.opened));
 const cost={road:{type:'large',a:xy(195,55),b:xy(205,55),length:10}};
 assert.equal(quote(cost,d).cost,6000);
 d.money=500;assert.ok(purchase(d,cost).error);assert.equal(d.money,500);
});
test('routines use original shifts, four stops and 180 minute spacing',()=>{
 for(let id=1;id<49;id++){
  const c={id,job:{key:'factory_starter'},slot:1,workId:2,profile:profile(id)};
  const plan=planForDay(c,0);assert.ok(plan.steps.length>=4);
  for(let i=1;i<plan.steps.length;i++)assert.ok(plan.steps[i].at-plan.steps[i-1].at>=180);
  if(c.profile.trait===3)assert.equal(plan.works,false);
 }
});
test('new residents, daily taxes and tourism survive a mid-trip save',()=>{
 const t=sim();assert.equal(t.city.snapshot().pop,6);assert.equal(t.city.snapshot().current.bonus,0);
 let s;for(let i=0;i<90;i++){t.advance(1);s=t.capture();if(s.parking.trips.size)break;}
 assert.ok(s.parking.trips.size,'expected a genuine in-flight trip within 30 seconds');assert.equal(decodePlaySave(s).version,2);
 const next=sim(s.map,s);next.advance(560);
 const v=next.city.snapshot(true);assert.ok(v.current.ontime>0);
 assert.equal(v.current.bonus,0);assert.equal(v.current.tourism,0);assert.ok(v.current.visits);
 assert.equal(v.money,500000+v.current.bonus+v.current.tourism+Math.round(v.current.net*100)/100);
 assert.equal(next.p.snapshot({}).accounting.invalidLots,0);
});
test('mayor decisions pay once and settlement is idempotent at 06:00',()=>{
 const {city}=sim();const issue=city.snapshot(true).duties[0];const action={op:'choose',id:issue.id,index:0};
 assert.equal(city.command(action),'');const cash=city.data.money;assert.ok(city.command(action));assert.equal(city.data.money,cash);
 const v=city.snapshot();city.advance(1440);city.advance(1440);
 assert.equal(city.data.history.length,1);assert.equal(city.data.money,cash+v.net*24);
});
test('full day with real trips, save and remove home with active cars',()=>{
 const t=sim();t.advance(4350);
 assert.equal(t.city.data.history.length,1);assert.ok(t.city.data.history[0].total>0);
 assert.equal(t.p.snapshot({}).accounting.invalidLots,0);assert.equal(decodePlaySave(t.capture()).version,2);
 t.p.removeMany([1]);t.city.sync();assert.equal(t.city.snapshot().pop,0);assert.equal(t.city.snapshot().employed,0);
 t.advance(100);assert.equal(t.p.snapshot({}).accounting.invalidLots,0);
});
test('worker charges exactly once and refuses an unaffordable road before mutating',async()=>{
 let last;globalThis.self={postMessage:m=>{last=structuredClone(m);}};
 try{
  await import('../play/city-worker.js');
  async function send(data){await self.onmessage({data});assert.notEqual(last.type,'labNotice',last.message);return last;}
  const m=town();await send({type:'editBatch',initial:m,ops:[...mapOps({...m,lots:[]}),...m.lots.map(lotPortal)]});
  const snapshot=await send({type:'savePlay',viaPage:true,city:{map:m,speed:1,camera:{center:xy(195,55),scale:16,yaw:0,tilt:.7}}});
  assert.equal(snapshot.type,'storeCity');
  assert.equal(decodePlaySave(snapshot.data).management.money,500000);
  const before=(await send({type:'summary'})).state;
  const lot=planBuilding(m,'park_starter',xy(210,59));assert.ok(lot.lot);
  const res=await send({type:'editBatch',ops:[lot.op],action:{lot:lot.lot}});
  assert.equal(res.state.money,497500);assert.equal(snapshot.data.management.money,500000);
  assert.equal(res.state.net,before.net-CATALOG.park_starter.maint/24);
  assert.ok(Math.abs(res.state.maintenance-before.maintenance-CATALOG.park_starter.maint/24)<1e-8);
  const del=planDemolition(lot.map,lot.lot);
  const denied=await send({type:'editBatch',ops:del.ops,action:{road:{a:xy(195,55),b:xy(205,55),type:'large',length:1000}}});
  assert.equal(denied.type,'refused');
  assert.ok((await send({type:'inspect',id:lot.lot.id})).info);
  const final=await send({type:'editBatch',ops:del.ops,action:{}});
  assert.equal(final.state.net,before.net);
  assert.equal(final.state.money,497500);assert.equal((await send({type:'inspect',id:lot.lot.id})).info,null);
 }finally{delete globalThis.self;}
});

test('cloud codec restores a busy worker with original shared identities',async()=>{
 const {packCity,unpackCity}=await import('../play/cloud-codec.js');
 const t=sim();t.advance(70);
 const snap=t.capture(),packed=await packCity(snap);
 const copy=decodePlaySave(await unpackCity(packed));
 assert.ok(packed.size<15000000);
 assert.ok(copy.parking.trips.size>0);
 const restored=sim(copy.map,copy);restored.advance(600);
 assert.equal(restored.p.snapshot({}).accounting.invalidLots,0);
 assert.ok(restored.city.snapshot().current.ontime>0);
 await assert.rejects(unpackCity(packed.slice(0,-6)));
});

test('four F1 upgrades charge once and assign real residents by personality',()=>{
 const added=planBuilding(town(),'home_starter',xy(199,59));
 assert.ok(added.lot);const t=sim(added.map),d=t.city.data;d.money=6650000;
 assert.equal(d.cars,4);
 for(const [trait,key] of ['speed','smart','fly','warp'].entries()){
  t.city.command({op:'vehicle',key,trait});
  assert.ok([...d.people.values()].some(c=>c.tech===key&&c.profile.trait===trait));
 }
 assert.equal(d.money,500000);
 t.city.command({op:'vehicle',key:'warp',trait:1});assert.equal(d.money,500000);
 const snap=t.capture(),loaded=sim(snap.map,snap);
 assert.equal(loaded.city.data.cars,8);
 loaded.advance(3500);
 assert.equal(loaded.p.snapshot({}).accounting.invalidLots,0);
 assert.ok(loaded.city.snapshot().current.ontime>0);
});
test('air and warp reserve a bay, persist mid-flight, land and clean up on demolition',()=>{
 for(const tech of ['fly','warp']){
  const t=sim(),p=t.p;
  assert.equal(p.dispatch(1,1,2,{tech,home:1,at:1}),1);
  const tr=[...p.trips.values()][0];
  assert.equal(tr.state,'air');assert.equal(p.lots.get(2).reservedCount,1);
  if(tech==='warp')assert.equal(tr.air.duration,20);
  const snap=decodePlaySave(t.capture()),n=sim(snap.map,snap);
  assert.ok(n.p.moving().some(m=>m.air===tech&&Number.isFinite(m.x)));
  n.advance(Math.ceil((tr.air.duration+1)*3));
  assert.ok(!n.p.trips.has(tr.agent));assert.ok(n.p.lots.get(2).occupiedCount>=1);
  p.removeMany([1]);t.city.sync();
  assert.equal(p.lots.get(2).reservedCount,0);assert.equal(p.moving().length,0);
 }
});
test('F1 ground cars take LAB speed and overtake flags without changing ordinary vehicles',()=>{
 for(const tech of ['speed','smart',undefined]){
  const t=sim();assert.equal(t.p.dispatch(1,1,2,{tech,home:1,at:1}),1);
  const agent=[...t.p.trips.keys()][0];
  let slot=-1;
  for(let i=0;i<600&&slot<0;i++){t.advance(1);slot=t.soa.agentId.indexOf(agent);}
  assert.ok(slot>=0);assert.equal(t.soa.speedMul[slot],tech?3:1);
  assert.equal(t.soa.canOvertake[slot],tech==='speed'?0:1);
 }
});
test('adaptive lights choose a waiting arm and refund once even when a junction disappears',async()=>{
 const {changeSignal,smartSignal,syncSignals}=await import('../play/upgrades.js');
 const r=createCoreRuntime([]),ops=[...[[0,0],[0,18],[0,-18],[18,0],[-18,0]].map(([x,y],i)=>({op:'addNode',id:i+1,x,y})),
 ...[2,3,4,5].map(id=>({op:'addEdge',id,startNodeId:1,endNodeId:id,roadType:'medium'}))];
 r.handleMessage({type:'editBatch',ops},()=>{});
 const net=r.getNet(),d={money:1000000,ai:0,current:{spent:0}};
 syncSignals(net,d);
 const j=net.junctions[net.nodeToJunction.get(1)];changeSignal(net,d,1,'cash');
 assert.equal(j.mode,'smart');assert.equal(d.money,0);assert.equal(d.current.spent,1000000);
 j.approachQueueCount.set([4,1,10,0]);j.approachWaitSince.set([-1,2,56,-1]);j.phaseTimer=4;
 assert.equal(smartSignal(j,net,65,15),null);j.phaseTimer=6;
 assert.equal(smartSignal(j,net,65,15).nextGroup,1);
 changeSignal(net,d,1,'refund');changeSignal(net,d,1,'refund');assert.equal(d.ai,1);
 changeSignal(net,d,1,'credit');assert.equal(d.ai,0);assert.equal(j.mode,'smart');
 r.handleMessage({type:'editBatch',ops:[4,5].map(edgeId=>({op:'removeEdge',edgeId}))},()=>{});
 syncSignals(net,d);syncSignals(net,d);assert.equal(d.ai,1);
});

test('arrival and tourism never pay cash immediately or on load',()=>{
 const fx=[];
 const t=sim(town(),null,(id,x,y,amount,tourist)=>fx.push({id,x,y,amount,tourist}));
 t.advance(570);
 const v=t.city.snapshot();
 for(const a of fx){
  const plot=t.p.lots.get(a.id).plot;
  assert.equal(a.x,plot.x);assert.equal(a.y,plot.y);
 }
 const total=items=>items.reduce((a,b)=>a+b.amount,0);
 assert.equal(v.current.bonus+v.current.tourism,0);assert.equal(fx.length,0);
 assert.equal(total(fx.filter(a=>!a.tourist)),v.current.bonus);
 assert.equal(total(fx.filter(a=>a.tourist)),v.current.tourism);
 const snap=t.capture(),n=fx.length;
 sim(snap.map,snap,()=>fx.push('duplicate'));
 assert.equal(fx.length,n);
});
test('multiple level awards survive dismissal and cannot be claimed twice',()=>{
 const t=sim(),d=t.city.data;
 d.peak=44;d.current.total=5;d.current.ontime=3;t.city.sync();
 assert.equal(d.level,3);assert.equal(d.gifts.length,2);
 d.current.ontime=4;t.city.sync();t.city.sync();
 assert.equal(d.level,3);assert.equal(t.city.snapshot().earned,2);
 d.gifts=['money','ai'];t.city.command({op:'later'});
 const s=t.capture(),next=sim(s.map,s).city;
 assert.equal(next.snapshot().earned,0);assert.equal(next.data.gifts.length,2);
 const action={op:'claim',remaining:2},before=next.data.money;
 assert.equal(next.command(action),'');assert.ok(next.command(action));
 assert.equal(next.data.money,before+1000000);assert.equal(next.data.gifts.length,1);
 next.command({op:'claim',remaining:1});assert.equal(next.data.ai,1);
 assert.equal(next.data.gifts.length,0);
});
test('distant plots, fixed prices, funds, rejection and saved boundaries',()=>{
 const t=sim(),d=t.city.data;d.money=800000;
 const cost={road:{type:'small',a:xy(251,101),b:xy(258,101),length:7}};
 assert.ok(quote(cost,d).error);
 assert.ok(t.city.command({op:'land',id:'70:70'}));
 const one={op:'land',id:'10:4',price:200000};
 assert.equal(t.city.command(one),'');assert.equal(d.money,600000);assert.equal(quote(cost,d).cost,350);
 assert.ok(t.city.command(one));assert.ok(t.city.command({...one,id:'11:4',price:400000}));
 assert.equal(t.city.command({op:'land',id:'11:4',price:200000}),'');
 assert.equal(d.money,400000);assert.equal(d.purchased,2);
 assert.ok(t.city.command({op:'land',id:'9:2',price:600000}));
 const s=t.capture(),next=sim(s.map,s).city;
 assert.equal(next.data.purchased,2);assert.equal(next.data.money,400000);
 assert.ok(next.data.opened.has('10:4')&&next.data.opened.has('9:2')&&!next.data.opened.has('12:4'));
});

test('retired lots cannot be built or assigned and old saves still open',()=>{
 const t=sim(),d=t.city.data;
 for(const k of ['hotel','casino','shop','office'])assert.ok(quote({lot:{key:k+'_starter'}},d).error);
 const s=t.capture();
 const former=s.map.lots.find(l=>l.key==='factory_starter');
 former.key='office_starter';s.parking.lots.get(former.id).plot.key=former.key;
 const next=sim(s.map,s);
 assert.ok(next.p.lots.has(former.id));
 assert.ok([...next.city.data.people.values()].every(c=>c.workId!==former.id));
 next.advance(1100);
 for(const c of next.city.data.people.values())assert.ok(!c.plan?.steps.some(a=>['shop','office','hotel','casino'].includes(a.kind)));
 assert.equal(next.p.snapshot({}).accounting.invalidLots,0);
});


test('skip day closes at 06:00 without income, restores all residents and clears live parking',()=>{
 const t=sim();for(let i=0;i<3600&&!t.p.trips.size;i++)t.advance(1);
 const d=t.city.data,prior=t.city.snapshot(),day=d.current.day,ids=[...d.people.values()].filter(c=>!c.tourist).map(c=>c.id);
 assert.ok(t.p.trips.size>0);
 const seconds=t.city.skipDay();
 assert.equal(d.now,seconds+d.start);assert.equal(d.now%1440,360);
 assert.equal(d.current.day,day+1);assert.equal(d.current.total,0);
 assert.equal(d.history[0].skippedDay,true);assert.equal(d.history[0].tax,0);assert.equal(d.history[0].business,0);
 assert.equal(d.money,Math.max(-10000,prior.money-prior.maintenance*24));
 assert.deepEqual([...d.people.keys()],ids);
 assert.ok([...d.people.values()].every(c=>c.at===c.homeId&&!c.flight&&!c.plan));
 assert.equal(t.p.trips.size,0);assert.equal(t.p.rests.size,0);assert.equal(t.soa.activeCount,0);
 const park=t.p.snapshot({});assert.equal(park.accounting.invalidLots,0);assert.equal(park.accounting.reserved,0);assert.equal(park.parked,ids.length);
 assert.equal(t.city.snapshot().travel.average,null);
 t.city.advance(seconds);assert.equal(d.history.length,1);
});

test('admission ignores low performance but honors explicit mayor policy and preserves saved economics',()=>{
 const m=town(),home=m.lots.find(l=>l.key==='home_starter');home.parked=1;
 const t=sim(m),d=t.city.data;
 assert.equal(t.city.snapshot().pop,1);
 d.current.total=10;d.current.ontime=0;d.lockedHomes.set(home.id,d.now+4320);
 d.mayor.effects.push({kind:'populationBlock',expires:d.now+4320});
 // Explicit mayor policy is not a satisfaction threshold. Preserve it,
 // then verify that poor performance alone does not stop admission.
 assert.equal(t.city.inspect(home.id).entryStatus,'ผลจากการตัดสินใจของนายก');
 t.advance(4);assert.equal(t.city.snapshot().pop,1);
 d.mayor.effects=d.mayor.effects.filter(e=>e.kind!=='populationBlock');
 assert.equal(t.city.inspect(home.id).entryStatus,'เปิดรับประชากร');
 t.advance(45);
 assert.equal(t.city.snapshot().pop,6);
 for(const c of d.people.values()){c.day.total=10;c.day.ontime=0;c.day.tax=250;c.retiring=false;}
 d.factor=.5;
 const saved=t.capture(),loaded=sim(saved.map,saved),next=loaded.city;
 assert.equal(next.data.factor,.5);assert.equal(next.data.lockedHomes.size,0);
 assert.ok([...next.data.people.values()].every(c=>!c.retiring&&c.day.tax===250));
 next.data.current.overdue=true;
 next.advance(next.data.now-next.data.start+1440);
 assert.equal(next.data.factor,1);assert.equal(next.data.history[0].factor,.5);
 assert.equal(next.snapshot().pop,6);
 assert.ok([...next.data.people.values()].every(c=>!c.retiring));
 assert.equal(next.snapshot().performancePenalties,true);
});

test('retired destination in an old save clears only affected traffic and keeps the model',()=>{
 const t=sim(),s=t.capture(),factory=s.map.lots.find(l=>l.key==='factory_starter');
 const home=s.map.lots.find(l=>l.key==='home_starter');
 // Use a real trip from the actual runtime before retiring its destination.
 const c=[...t.city.data.people.values()][0];
 assert.equal(t.p.dispatch(1,home.id,factory.id,{home:home.id,at:home.id,cityId:c.id}),1);
 c.flight={kind:'work',to:factory.id,deadline:t.city.data.now+180};
 const saved=t.capture(),legacy=saved.map.lots.find(l=>l.id===factory.id);
 legacy.key='office_starter';saved.parking.lots.get(factory.id).plot.key=legacy.key;
 const loaded=sim(saved.map,saved);
 assert.equal(loaded.city.snapshot().pop,t.city.snapshot().pop);
 assert.ok(loaded.p.lots.has(factory.id));
 assert.equal(loaded.p.lots.get(factory.id).occupiedCount,0);
 assert.equal(loaded.p.lots.get(factory.id).reservedCount,0);
 assert.ok([...loaded.p.trips.values()].every(x=>x.to!==factory.id&&x.from!==factory.id));
 assert.equal(loaded.city.data.people.get(c.id).at,home.id);
 assert.equal(loaded.p.snapshot({}).accounting.invalidLots,0);
});
test('missing active service produces a complaint, retired demand is discarded',()=>{
 const m=town();const home=m.lots.find(l=>l.key==='home_starter');
 m.lots=m.lots.filter(l=>l.key==='home_starter');
 const events=[];const t=sim(m,null,null,(...e)=>events.push(e)),d=t.city.data,c=[...d.people.values()][0];
 d.issues.set(home.id+':casino',{home:home.id,kind:'casino',reason:'ไม่มีอาคาร',due:d.now+1440,reports:1});
 c.plan={day:0,steps:[{kind:'restaurant',at:360,deadline:540}]};c.index=0;c.ready=d.now;c.due=d.now;
 t.city.sync();t.advance(8);
 assert.ok(!d.issues.has(home.id+':casino'));
 assert.equal(d.issues.get(home.id+':restaurant')?.reason,'ไม่มีอาคาร');
 assert.ok(d.current.unavailable>0);
 assert.ok(events.some(e=>e[3]==='unavailable'&&e[4]?.kind==='restaurant'&&e[4]?.reason==='ไม่มีอาคาร'&&!e[4]?.tourist),'mission event must carry the actual unavailable reason');
});

test('separate traffic, capacity and mission percentages; legacy saves have no invented samples',()=>{
 const day=newDay(360);Object.assign(day,{total:10,ontime:4,late:2,missed:2,unavailable:2});
 Object.assign(day.diagnostics,{ontime:4,late:2,failed:1,ready:8,missing:1,full:1,scheduleMissed:1,interrupted:5});
 const m=performanceBreakdown(day);
 assert.equal(m.traffic,400/7);assert.equal(m.arrival,600/7);assert.equal(m.readiness,80);assert.equal(m.satisfaction,40);
 delete day.diagnostics;
 const old=performanceBreakdown(day);
 assert.equal(old.traffic,null);assert.equal(old.readiness,null);assert.equal(old.satisfaction,40);
 assert.equal(performanceBreakdown(newDay(1800)).traffic,null);
});
test('missing service is not a failed dispatched trip',()=>{
 const m=town();m.lots=m.lots.filter(l=>l.key==='home_starter');
 const t=sim(m),d=t.city.data,c=[...d.people.values()][0];
 c.plan={day:0,steps:[{kind:'restaurant',at:360,deadline:540}]};c.index=0;c.ready=d.now;c.due=d.now;
 t.city.sync();t.advance(8);
 const p=t.city.snapshot().performance;
 assert.ok(p.missing>0);assert.equal(p.trips,0);assert.equal(p.traffic,null);assert.equal(p.readiness,0);
});

test('HUD demand uses only the nine active categories and refreshes after city sync',()=>{
 const t=sim(),d=t.city.data,first=t.city.snapshot(true).demand;
 assert.deepEqual(Object.keys(first),['home','work','mall','park','restaurant','pub','power','water','waste']);
 assert.equal(first.home.capacity,6);assert.equal(first.home.free,0);
 d.issues.set('1:pub',{kind:'pub',home:1,reports:3,reason:'ไม่มีอาคาร',due:d.now+1440});
 d.issues.set('1:hotel',{kind:'hotel',home:1,reports:99,reason:'ไม่มีอาคาร',due:d.now+1440});
 const next=t.city.snapshot(true).demand;
 assert.equal(next.pub.capacity,0);assert.equal(next.pub.deficit,3);assert.equal(next.hotel,undefined);
 t.city.sync();assert.equal(t.city.snapshot().demand.pub.deficit,3);
});

test('R33.2 resident emoji appears strictly after the scheduled arrival, without changing city data',async()=>{
 const {tripMood}=await import('../play/mood-overlay.js');
 for(const now of [69,70,99.999,100,NaN,Infinity])assert.equal(tripMood(100,now),null);
 for(const deadline of [null,undefined,NaN,Infinity,-Infinity])assert.equal(tripMood(deadline,101),null);
 assert.equal(tripMood(100,100+1/30),'😡');
 for(const id of [0,4,8]){
  const plan=planForDay({id,profile:profile(id)},3);
  const {at,deadline}=plan.steps[0];
  assert.equal(deadline-at,[180,120,90][id/4]);
  for(const step of plan.steps){
   const due=plan.day*1440+step.deadline;
   assert.equal(tripMood(due,due-30),null);
   assert.equal(tripMood(due,due),null);
   assert.equal(tripMood(due,due+1),'😡');
  }
 }
 const t=sim();const before=structuredClone(t.city.data);const visual=t.city.visualStatus();assert.ok(Array.isArray(visual.deadlines));assert.ok(Array.isArray(visual.shortages));assert.deepEqual(t.city.data,before);
});

test('R44 tourism itinerary has no admission fee and records actual trips',()=>{
 const t=sim();t.advance(100);const d=t.city.data;
 const tourists=[...d.people.values()].filter(c=>c.tourist);assert.ok(tourists.length);
 for(const c of tourists){assert.ok(c.tourDuration>=300&&c.tourDuration<=600);assert.equal(c.feePeriods.length,0);const dest=c.plan.steps.filter(s=>s.buildingId!=null).map(s=>s.buildingId);assert.equal(new Set(dest).size,dest.length);assert.ok(!dest.includes(c.homeId));}
 assert.equal(d.current.tourism,0);assert.ok(d.current.tripsStarted>0);assert.equal(t.p.snapshot({}).accounting.invalidLots,0);
 const restored=sim(town(),t.capture());restored.advance(300);assert.equal(restored.city.data.current.tourism,0);assert.equal(restored.p.snapshot({}).accounting.invalidLots,0);
});
test('SM1 citizen details and report use real identity, results and accounting',()=>{
 const t=sim();t.advance(560);const d=t.city.data,people=t.city.lifeSnapshot();
 assert.equal(people.records.length,t.city.snapshot().pop);assert.ok(people.records.some(c=>c.history.length));
 assert.ok(people.records.every(c=>c.day&&c.profile&&c.planInfo));assert.equal(d.current.openingMoney,500000);
 assert.ok(d.current.tripsStarted>=d.current.tripsArrived);const b=t.city.inspect(1);assert.ok(b.people.length);assert.ok(Number.isInteger(b.approaching));
 const before=d.money;t.city.advance(1440);assert.equal(d.history[0].endingMoney,d.current.openingMoney);assert.equal(d.money,d.current.openingMoney+d.current.bonus+d.current.tourism-d.current.spent);assert.ok(Number.isFinite(before));
});

test('R5 removes hotel stays even when an old save requests one',()=>{
 let m=planRoad(town(),xy(224,55),xy(244,55),'medium').map;
 const added=planBuilding(m,'hotel_starter',xy(232,51));assert.ok(added.lot,added.error);m=added.map;
 const t=sim(m);t.advance(100);const c=[...t.city.data.people.values()].find(c=>c.tourist);assert.ok(c);
 c.wantsHotel=true;c.maxNights=1;c.tourEnd=t.city.data.now;c.plan.steps.length=0;c.index=0;
 t.advance(1800);
 assert.ok([...t.city.data.people.values()].every(p=>!p.sleepUntil&&p.flight?.kind!=='hotel'));
 assert.equal(t.city.inspect(added.lot.id).guests,0);
 assert.equal(t.p.lots.get(added.lot.id).occupiedCount,0);
 assert.equal(t.p.snapshot({}).accounting.invalidLots,0);
});

test('Resident tax ignores individual legacy work penalties',()=>{
 const t=sim();t.advance(5);const d=t.city.data,people=[...d.people.values()].filter(c=>!c.tourist);assert.equal(people.length,6);
 // Seed recorded work outcomes to isolate the accounting boundary from traffic timing.
 people[0].workDays={0:{success:0,late:1,missed:0}};people[1].workDays={0:{success:0,late:0,missed:1}};
 d.current.overdue=true;
 const preview=t.city.snapshot(),oldMoney=d.money;
 t.city.advance(1440);
 assert.equal(d.history[0].tax,preview.tax*24);assert.equal(d.history[0].tax,6*4700);
 assert.equal(people[0].lastTax,people[1].lastTax);assert.equal(d.factor,1);
 assert.ok(Math.abs(d.money-oldMoney-preview.net*24)<1e-6);
 const paid=d.money;t.city.advance(1440);assert.equal(d.money,paid);assert.equal(d.history.length,1);
});

test('SM1 service reservations stay within capacity and survive save/load',()=>{
 const t=sim();t.advance(1800);
 const verify=city=>{for(const lot of town().lots){const info=city.inspect(lot.id);assert.ok(info.service<=info.serviceReserved);assert.ok(info.serviceReserved>=0&&info.serviceReserved<=CATALOG[lot.key].service);}};
 verify(t.city);const loaded=sim(town(),t.capture());verify(loaded.city);loaded.advance(100);verify(loaded.city);assert.equal(loaded.p.snapshot({}).accounting.invalidLots,0);
});

test('R44 missed tourist activity records failure without refund after measured congestion',()=>{
 const t=sim();let c,trip;for(let i=0;i<800&&!trip;i++){t.advance(1);c=[...t.city.data.people.values()].find(c=>c.tourist&&c.flight?.service);trip=c&&[...t.p.trips.values()].find(x=>x.resident?.cityId===c.id);}
 assert.ok(trip,'expected actual tourist service dispatch');const d=t.city.data,cash=d.money-Math.round(d.current.net*100)/100;assert.equal(c.feePeriods.length,0);
 // Inject 60 minutes of already measured road queue evidence and an expired deadline;
 // let the real parking callback settle the missed activity.
 trip.congestionMinutes=60;c.flight.deadline=d.now-1;const prev=d.current.touristRefunds||0;
 let i=0;while(!c.trafficFailures&&i++<3000)t.advance(1);
 assert.equal(d.current.touristRefunds||0,prev);assert.equal(c.trafficFailures,1);
 t.advance(100);assert.equal(d.money,cash+Math.round(d.current.net*100)/100);
});

test('SM1 resident service result is deferred until activity completion',()=>{
 const t=sim();let c;for(let i=0;i<5000&&!c;i++){t.advance(1);c=[...t.city.data.people.values()].find(c=>!c.tourist&&c.serviceMission);}
 assert.ok(c,'expected actual resident service trip');const activity=c.serviceMission,prior=c.day.total;assert.ok(activity.until>t.city.data.now);
 const loaded=sim(town(),t.capture()),lc=loaded.city.data.people.get(c.id);assert.deepEqual(lc.serviceMission,activity);
 while(loaded.city.data.now+1/3<activity.until-1e-6)loaded.advance(1);assert.ok(lc.serviceMission);loaded.advance(2);assert.equal(lc.serviceMission,null);assert.ok(lc.day.total>prior||lc.previousDay?.total>prior);
});

test('R9 backup validates a live city with a flying or warp trip and rejects damaged files before staging',async()=>{
 const {packCity}=await import('../play/cloud-codec.js');const {openBackup,readBackup}=await import('../sm1/backup.js');
 for(const tech of ['fly','warp']){
  const t=sim();assert.equal(t.p.dispatch(1,1,2,{tech,home:1,at:1}),1);t.advance(5);
  const before=t.capture(),packed=await packCity(before);let staged;
  const restored=await openBackup(packed,async s=>{staged=s;});assert.equal(staged,restored);assert.deepEqual(restored,before);
  const n=sim(restored.map,restored);assert.ok(n.p.moving().some(x=>x.air===tech));n.advance(400);assert.equal(n.p.snapshot({}).accounting.invalidLots,0);
  let calls=0;await assert.rejects(openBackup(new Blob(['invalid']),async()=>{calls++;}));assert.equal(calls,0);
  const corrupt=structuredClone(before);corrupt.map.nodes[0].x=10;await assert.rejects(readBackup(await packCity(corrupt)));
 }
});

test('R33.3 auto fleet and tutorial AI are one-time gifts with no budget change across reloads',()=>{
 const t=sim(),c=t.city,d=c.data,budget=d.money,spent=d.current.spent,ai=d.ai;
 assert.equal(c.command({op:'tutorial-reward',reward:'invalid'}),'');
 c.command({op:'tutorial-reward',reward:'ai'});c.command({op:'tutorial-reward',reward:'ai'});assert.equal(d.ai,ai+1);
 assert.equal(d.cars,4);assert.equal(d.tutorialSpeedCredit,0);
 const techs=['speed','smart','fly','warp'];
 const owners=[...d.people.values()].filter(p=>p.tech);
 assert.equal(owners.length,4);assert.deepEqual(new Set(owners.map(p=>p.tech)),new Set(techs));
 assert.equal(new Set(owners.map(p=>p.bay)).size,4);
 for(const key of techs){
  c.command({op:'tutorial-reward',reward:'fleet'});c.command({op:'tutorial-reward',reward:'speed'});
  c.command({op:'vehicle',trait:1,key,payment:'tutorial'});
 }
 assert.equal(d.money,budget);assert.equal(d.current.spent,spent);assert.equal(d.cars,4);
 const s=t.capture(),next=sim(s.map,s).city;next.command({op:'tutorial-reward',reward:'ai'});
 assert.equal(next.data.ai,ai+1);assert.equal(next.data.cars,4);assert.deepEqual(next.data.vehicles,d.vehicles);
 assert.equal(next.data.money,budget);
});

test('R33 late arrivals retain 10 or 1 minutes, with no extension beyond noon',()=>{
 for(const arrival of [450,710,719,720,740]){
  const t=sim(),c=t.city.data.people.get(1),to=4;
  c.plan=planForDay(c,0);c.index=0;c.serviceId=to;
  c.flight={kind:'park',to,deadline:540,until:720,fixedSlot:true,service:true};
  t.city.data.now=arrival;
  t.city.finish({resident:{cityId:c.id},to,agent:7,fullTripDuration:arrival-360},0);
  assert.equal(c.at,to);assert.equal(c.index,1);assert.equal(c.flight,null);
  assert.equal(c.ready,Math.max(arrival,720));
  if(arrival<720)assert.equal(c.serviceMission.until,720);
  else{assert.ok(!c.serviceMission);assert.equal(c.last,'missed');}
 }
});
test('R33 demolition keeps measured minutes and releases the F1 reservation',()=>{
 const t=sim();assert.equal(t.p.dispatch(1,1,2,{tech:'warp',home:1,at:1}),1);
 t.advance(12);const before=t.p.travelReport().byKind.f1;
 t.p.removeMany([2]);t.city.sync();
 const after=t.p.travelReport().byKind.f1;
 assert.equal(after.cancelled,1);assert.equal(after.minutes,before.minutes);
 assert.ok(after.minutes>0);assert.equal(t.p.snapshot({}).accounting.invalidLots,0);
});
test('R33 active mayor time challenge needs a new arrival and preserves an old accepted contract',()=>{
 const t=sim(),d=t.city.data;
 const issue={eventId:'admin-traffic',id:9000,day:0,status:'pending',source:'daily',category:'admin'};
 d.mayor.issues.push(issue);
 const opt=t.city.snapshot(true).duties.find(x=>x.id===issue.id).choices.find(o=>o.task?.kind==='travel');
 assert.equal(opt.task.target,180);assert.equal(t.city.command({op:'choose',id:issue.id,index:opt.index}),'');
 t.city.advance(1);assert.equal(issue.status,'working');
 const save=t.capture(),old=save.management.mayor.issues.find(x=>x.id===issue.id);
 old.task={kind:'performance',target:80};save.management.current.ontime=save.management.current.total=1;
 const loaded=sim(save.map,save);loaded.city.advance(2);
 assert.equal(loaded.city.data.mayor.issues.find(x=>x.id===issue.id).status,'success');
 const report=t.p.travelReport;
 t.p.travelReport=()=>({average:181,completed:1});t.city.advance(3);assert.equal(issue.status,'working');
 t.p.travelReport=()=>({average:180,completed:2});t.city.advance(4);assert.equal(issue.status,'success');
 t.p.travelReport=report;
});

test('R33 rejects corrupt travel data without rejecting earlier saves',()=>{
 const t=sim();t.advance(60);
 const s=t.capture();
 assert.ok(s.parking.trips.size);
 const broken=structuredClone(s);
 broken.parking.trips.values().next().value.travelStartedAt=broken.seconds+1;
 assert.throws(()=>decodePlaySave(broken),/ข้อมูล/);
 const bad=structuredClone(s);bad.parking.travelDays.set(0,{minutes:NaN,count:1});
 assert.throws(()=>decodePlaySave(bad),/ข้อมูล/);
 delete s.parking.travelDays;delete s.parking.travelOffset;
 for(const v of s.parking.trips.values())delete v.travelStartedAt;
 const n=sim(s.map,decodePlaySave(s));assert.equal(n.p.travelReport().average,null);
 n.advance(12);assert.equal(n.p.travelReport().partial,true);assert.ok(n.p.travelReport().average<=4.01);
});

test('R33 cloud snapshot preserves finished aggregate and in-flight timers together',async()=>{
 const {packCity,unpackCity}=await import('../play/cloud-codec.js');
 const t=sim();t.advance(600);
 const before=t.p.travelReport();assert.ok(before.completed>0);
 const snap=decodePlaySave(await unpackCity(await packCity(t.capture())));
 const n=sim(snap.map,snap);assert.deepEqual(n.p.travelReport(),before);
 assert.equal(n.city.snapshot().travel.count,before.count);
 assert.ok(Math.abs(n.city.snapshot().travel.minutes-before.minutes)<1e-6);
});

test('R33 worker closes on the 06:00 tick inside a speed batch without duplicate payout',async()=>{
 let last;globalThis.self={postMessage:m=>{last=m;}};
 try{
  await import('../play/city-worker.js?time-boundary');
  const send=async data=>{await self.onmessage({data});assert.notEqual(last.type,'labNotice',last.message);return last;};
  const map=town(),s=sim(map);s.advance(270);
  s.city.advance(1439.9); // Keep the hourly ledger aligned with the synthetic traffic clock.
  const saved=s.capture(),offset=1439.9-saved.seconds;
  saved.seconds=saved.traffic.nowSeconds=saved.parking.elapsed=1439.9;
  for(const t of saved.parking.trips.values())if(Number.isFinite(t.travelStartedAt))t.travelStartedAt+=offset;
  const details=await send({type:'restorePlay',save:saved});
  assert.equal(details.state.current.day,0);
  await send({type:'step',steps:12,simDt:1/30});
  const view=(await send({type:'summary'})).state;
  assert.equal(view.history.length,1);assert.equal(view.current.day,1);
  assert.ok(view.history[0].travel.count>0);
  const frozen=(await send({type:'summary'})).state;
  assert.deepEqual(frozen.travel,view.travel);assert.equal(frozen.money,view.money);
  await send({type:'step',steps:8,simDt:1/30});
  assert.equal((await send({type:'summary'})).state.history.length,1);
 }finally{delete globalThis.self;}
});

test('R33.2 overlay draws only the overdue car and clears its icon after arrival',async()=>{
 const {createMoodOverlay}=await import('../play/mood-overlay.js');
 const old=globalThis.document;
 try{
  globalThis.document={createElement:()=>({getContext(){return {fillText:text=>this.text=text}}})};
  const mood=createMoodOverlay(),map={lots:[]},ctx={save(){},restore(){},setTransform(){}};
  const v={perspective:false,scale:12,w:480,h:320,ox:100,oy:100,tilt:1,yaw:0};
  const cars=[{id:3,x:1,y:1},{id:5,x:6,y:1},{id:7,x:10,y:1}];
  const render=now=>{const calls=[];mood.draw(ctx,v,1,cars,now,map,{drawCar:(sprite,q)=>calls.push([sprite.text,q.x])});return calls};
  mood.update({deadlines:[[3,540],[5,560]]});
  assert.deepEqual(render(510),[]);
  assert.deepEqual(render(540),[]);
  assert.deepEqual(render(541),[['😡',112]]);
  mood.update({deadlines:[[5,560]]});
  assert.deepEqual(render(542),[]);
  assert.deepEqual(render(561),[['😡',172]]);
  mood.clear();assert.deepEqual(render(562),[]);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old}
});

test('R33.3 old tutorial cars in a full group are reassigned, unused credits are redeemed once',async()=>{
 const {packCity,unpackCity}=await import('../play/cloud-codec.js');
 const {F1_COLORS}=await import('../core/vehicle-visuals.js');
 for(const used of [0,1,2,4]){
  const prev=sim().capture(),d=prev.management;delete d.starterFleet;
  const keys=['speed','smart','fly','warp'];d.cars=used;
  for(const c of d.people.values()){delete c.tech;delete c.bay}
  d.tutorialRewards={speed:true,fleet:true};d.tutorialSpeedCredit=used?0:1;
  for(const [i,k] of keys.entries()){
   if(i)d.tutorialFleetCredits[k]=i<used?0:1;
   for(const [t,row] of d.vehicles.entries())row[k]=Number(t===1&&i<used);
  }
  if(used)d.people.get(1).tech='speed';if(used>1)d.people.get(5).tech='smart';
  const t=sim(prev.map,prev),loaded=t.city.data;
  assert.equal(loaded.cars,4);
  assert.equal(loaded.money,500000);
  if(used)assert.equal(loaded.people.get(1).tech,'speed');
  if(used>1)assert.equal(loaded.people.get(5).tech,'smart');
  const active=[...loaded.people.values()].filter(c=>c.tech);
  assert.deepEqual(new Set(active.map(c=>c.tech)),new Set(keys));assert.equal(active.length,4);
  for(const c of active)assert.equal(t.p.lots.get(c.homeId).bayColors[c.bay],F1_COLORS[c.tech]);
  const packed=await packCity(t.capture()),copy=decodePlaySave(await unpackCity(packed));
  const restored=sim(copy.map,copy);assert.equal(restored.city.data.cars,4);
  assert.deepEqual(restored.city.data.vehicles,loaded.vehicles);
  restored.city.skipDay();
  for(const c of restored.city.data.people.values())if(c.tech)assert.equal(restored.p.lots.get(c.homeId).bayColors[c.bay],F1_COLORS[c.tech]);
 }
});

test('R33.3 waiting fleet excludes tourists and reuses only unassigned cars',async()=>{
 const {fleet}=await import('../play/upgrades.js');
 const d={cars:0,people:new Map(),money:8000000,current:{spent:0}};
 const cars=fleet(d);assert.equal(d.cars,4);
 const add=(id,tourist=false)=>{const c={id,profile:{trait:1},tourist};d.people.set(id,c);cars.offer(c);return c;};
 assert.equal(add(1,true).tech,undefined);
 const list=[add(2),add(3),add(4),add(5)];
 assert.equal(new Set(list.map(c=>c.tech)).size,4);assert.ok(list.every(c=>c.tech));
 const extra=add(6);assert.equal(extra.tech,undefined);
 const old=list[0].tech;cars.release(list[0]);d.people.delete(2);cars.sync();assert.equal(extra.tech,old);
 assert.equal(d.cars,4);assert.equal(d.money,8000000);
 cars.purchase(1,'warp','cash');assert.equal(d.money,8000000);assert.equal(d.cars,4);
});

test('R33.3 worker tracks all starter cars, fly and warp use the real F1 mesh, charge and land',async()=>{
 const {fleetBatch}=await import('../render/fleet-selection.js');
 const {vehicleDisplayColor}=await import('../core/vehicle-visuals.js');
 const {originalVehicle,fleet}=await import('../render/original-fleet.js');
 const {focusPoint,followCenter}=await import('../play/f1-view.js');
 const {perspectiveProject,projectGround}=await import('../render/camera.js');
 assert.equal(fleet[9].name,'f1');assert.equal(originalVehicle(9).indices.length,3888);
 let last,frame;
 globalThis.self={postMessage:m=>{last=m;if(m.type==='frame')frame=m;}};
 try{
  await import('../play/city-worker.js?f1-check');
  const send=async data=>{await self.onmessage({data});assert.notEqual(last.type,'labNotice',last.message);return last};
  const m=town();
  await send({type:'editBatch',initial:m,ops:[...mapOps({...m,lots:[]}),...m.lots.map(lotPortal)]});
  const {drivers}=(await send({type:'summary',garage:true})).state.garage;
  assert.equal(drivers.length,4);
  for(const c of drivers){
   const {target}=await send({type:'followF1',id:c.id});
   assert.equal(target.id,c.id);assert.equal(target.state,'parked');assert.ok(Number.isFinite(target.x));
  }
  const fly=drivers.find(c=>c.key==='fly'),warp=drivers.find(c=>c.key==='warp');
  await send({type:'followF1',id:fly.id});
  let airborne=false,charging=false,arrived=false,chargeAt,xy0;
  const observed=new Set();
  for(let j=0;j<4320;j++){
   if(j===162)await send({type:'followF1',id:warp.id});
   frame=null;await send({type:'step',steps:10,simDt:1/30});assert.ok(frame);
   const lab=frame.lab;
   for(const c of lab.lotCars){
    const col=vehicleDisplayColor(c.colorRGBA);
    if(fleetBatch(col,24,'medium',100)===12)observed.add(col);
    if(!c.air)continue;
    assert.equal(fleetBatch(col,24,'medium',100),12);
    if(c.air==='fly'&&c.altitude>.8&&frame.followId===fly.id){
     assert.equal(col,0xffe600ff);assert.equal(frame.target.agent,c.agent);
     const p=focusPoint(frame.target,new Map([[c.agent,c]]),lab.lotCars);
     const center=followCenter(p,.74,.47),o=projectGround(center.x,center.y,0,0,46,.74,.47);
     const q=perspectiveProject(p.x,p.y,p.z,390,844,195-o.x,422-o.y,46,.74,.47);
     assert.ok(Math.hypot(q.x-195,q.y-422)<1e-6);airborne=true;
    }
    if(c.air==='warp'&&!arrived){
     assert.equal(col,0x00ff66ff);assert.equal(frame.target.agent,c.agent);assert.equal(c.altitude,0);
     xy0??=[c.x,c.y];assert.deepEqual([c.x,c.y],xy0);chargeAt??=lab.simSeconds;charging=true;
    }
   }
   if(frame.warpLandings&&!arrived){
    assert.ok(Math.abs(lab.simSeconds-chargeAt-20)<.51);assert.equal(frame.target.state,'parked');
    assert.equal(frame.target.x,frame.warpLandings[0].x);assert.notDeepEqual([frame.target.x,frame.target.y],xy0);
    arrived=true;
   }
   await send({type:'returnBuffer',buffer:frame.buffer});
  }
  assert.ok(airborne&&charging&&arrived);
  assert.deepEqual(observed,new Set([0xff1744ff,0x00bfffff,0xffe600ff,0x00ff66ff]));
  await send({type:'followF1',id:0});await send({type:'step',steps:1,simDt:1/30});assert.equal(frame.target,undefined);
 }finally{delete globalThis.self}
});

test('R33.3 aircraft, warp and tracker effects use finite mobile coordinates and restore canvas state',async()=>{
 const {drawFleet}=await import('../play/f1-view.js');
 const calls=[];
 const ctx=new Proxy({},{get:(o,k)=>o[k]??((...args)=>{
  assert.ok(args.every(Number.isFinite),k);calls.push(k);
 })});
 const v={w:390,h:844,ox:195,oy:422,scale:46,tilt:.74,yaw:.47};
 const cars=[{x:0,y:0,angle:0,air:{air:'fly',altitude:1}},{x:1,y:1,air:{air:'warp',fraction:.5}}];
 drawFleet(ctx,v,3,cars,{key:'fly',x:0,y:0,z:5},[{x:0,y:1,at:0}],300);
 assert.equal(calls[0],'save');assert.equal(calls.at(-1),'restore');
 assert.equal(calls.filter(x=>x==='arc').length,4);
 assert.ok(calls.includes('ellipse')&&calls.includes('closePath'));
});

test('R44 real gate admissions, employment at a water plant, save and departure',async()=>{
 let m=planRoad(starterCity(),xy(195,55),xy(234,55),'medium').map;
 for(const [k,x] of [['home',202],['water',226]]){
  const q=planBuilding(m,k+'_starter',xy(x,51));assert.ok(q.lot,q.error);m=q.map;
 }
 m.lots[0].parked=0;
 const t=sim(m,null,null,null,true);
 t.advance(3);
 assert.ok(t.city.data.gatePending.size);assert.equal(t.city.snapshot().pop,0);
 assert.equal(decodePlaySave(t.capture()).version,2);
 t.advance(1300);
 const d=t.city.data;
 assert.equal(t.city.snapshot().pop,6);
 assert.equal(t.city.inspect(2).workers,3);
 assert.ok([...d.people.values()].some(c=>c.history.some(v=>v.includes('ประปา'))));
 assert.equal(t.city.snapshot().demand.water.capacity,200);
 const c=[...d.people.values()].find(c=>!c.flight&&c.at===1);
 assert.ok(c);d.civic.score=30;c.retiring=true;
 const snap=t.capture();
 const loaded=sim(m,decodePlaySave(snap),null,null,true);
 assert.ok(loaded.city.data.people.get(c.id).retiring);
 loaded.advance(3100);
 assert.ok(loaded.city.data.current.populationOut||loaded.city.data.history[0]?.populationOut);
 assert.equal(loaded.p.snapshot({}).accounting.invalidLots,0);
});
test('R43 saves keep funds, jobs and population with one seven-day grace period',()=>{
 const t=sim(),saved=t.capture();delete saved.management.civic;
 const old=sim(town(),decodePlaySave(saved));
 assert.equal(old.city.snapshot().grace,7);assert.equal(old.city.snapshot().money,t.city.snapshot().money);
 assert.equal(old.city.snapshot().employed,t.city.snapshot().employed);
 assert.equal(old.city.snapshot().pop,6);
 old.advance(4321);
 assert.equal(sim(town(),decodePlaySave(old.capture())).city.snapshot().grace,6);
});

test('R44.7 waives only utilities for two ledger days, including across reload',()=>{
 let map=town();
 for(const [i,kind] of ['power','water','waste'].entries()){
  const plan=planBuilding(map,kind+'_starter',xy(191,30+i*3));
  assert.ok(plan.map,plan.error);map=plan.map;
  assert.equal(CATALOG[kind+'_large'].maint,[204000,136000,170000][i]);
 }
 let t=sim(map);
 const base=roadInfo(map).upkeep+CATALOG.park_starter.maint;
 assert.ok(base>0);
 for(let day=0;day<3;day++){
  const bill=base+(day<2?0:75000);
  const view=t.city.snapshot();
  assert.equal(view.maintenance,bill/24);
  assert.equal(view.utilityWaiver,day<2?75000/24:0);
  assert.equal(view.tax,view.pop*Math.round(4700*view.taxMultiplier)/24);
  assert.equal(view.net,view.tax+view.business-bill/24);
  t.advance(4320);
  const h=t.city.data.history[0];
  assert.equal(h.day,day);
  assert.equal(h.maintenance,bill);
  assert.equal(h.tax,h.pop*Math.round(4700*h.taxMultiplier));
  assert.equal(h.net,h.tax+h.business-bill);
  const saved=t.capture();
  t=sim(map,saved);
  assert.equal(t.city.data.history[0].net,h.net);
 }
 assert.equal(t.city.snapshot().maintenance,(base+75000)/24);
});

test('R44.8 outgoing happiness applies only to resident tax across all tier boundaries',()=>{
 for(const [score,rate,amount] of [[0,.5,2350],[19.99,.5,2350],[20,.7,3290],[39.99,.7,3290],[40,.9,4230],[59.99,.9,4230],[60,1,4700],[74.99,1,4700],[75,1.2,5640],[89.99,1.2,5640],[90,1.5,7050],[100,1.5,7050]]){
  const t=sim();t.advance(5);
  const d=t.city.data;
  d.civic.score=score;d.current.businessTax=8740;
  const preview=t.city.snapshot(),cash=d.money;
  assert.equal(preview.taxMultiplier,rate);
  assert.equal(preview.tax,6*amount/24);
  assert.equal(preview.net,6*amount/24+8740-preview.maintenance);
  t.city.advance(1440);
  const h=d.history[0];
  assert.equal(h.taxHappiness,score);
  assert.equal(h.taxMultiplier,rate);
  assert.equal(h.business,8740);
  assert.equal(h.net,6*amount+8740-preview.maintenance*24);
  assert.equal(d.money,cash+h.net);
  for(const c of d.people.values())if(!c.tourist)assert.equal(c.lastTax,amount/24);
 }
});

test('hourly settlements credit actual business once and prorate mid-hour upkeep across a reload',()=>{
 const t=sim(),d=t.city.data;
 t.advance(90);
 assert.equal(d.money,500000);
 d.current.businessTax=240;
 d.roadUpkeep+=2400;t.city.sync();
 const forecast=t.city.snapshot();
 assert.equal(forecast.nextHour,420);
 assert.equal(forecast.nextNet,1363.17);
 assert.equal(forecast.business,240);
 const save=t.capture(),u=sim(save.map,decodePlaySave(save));
 u.advance(90);
 const end=u.city.snapshot();
 assert.equal(end.business,0);
 assert.equal(end.money,501463.17);
 assert.equal(end.current.business,340);
 assert.equal(end.current.tax,1175);
 assert.equal(end.lastHour.net,forecast.nextNet+100);
 const reloaded=u.capture(),v=sim(reloaded.map,decodePlaySave(reloaded));
 v.city.advance(60);
 assert.equal(v.city.data.money,end.money);
 v.city.advance(120);
 assert.equal(v.city.data.money,502536.33);
 assert.equal(v.city.data.current.business,340);
});

test('skip preserves paid hours and charges only outstanding upkeep',()=>{
 const {city}=sim();
 city.data.current.businessTax=120;city.advance(60);
 city.data.current.businessTax+=100;
 city.skipDay();
 assert.equal(city.data.money,500000+1175+120-44);
 assert.equal(city.data.history[0].tax,1175);
 assert.equal(city.data.history[0].business,120);
 assert.equal(city.snapshot().business,0);
});

test('legacy unpaid daily saves catch up once at the next hour',()=>{
 const t=sim();t.advance(270);
 const s=t.capture(),d=s.management;
 delete d.current.meter;
 d.money=500000;d.current.businessTax=120;
 const u=sim(s.map,decodePlaySave(s));
 assert.equal(u.city.data.money,500000);
 u.city.advance(120);
 assert.equal(u.city.data.money,502466.33);
 u.city.advance(120);
 assert.equal(u.city.data.money,502466.33);
});
