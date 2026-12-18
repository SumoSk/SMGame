import test from 'node:test';
import assert from 'node:assert/strict';
import {createTravelLedger} from '../core/travel-ledger.js';
import {travelTaxRate} from '../play/management.js';
import {planForDay,profile,serviceWindow} from '../play/lifestyle.js';

function fixture(){
 let now=0;
 const trips=new Map(),ledger=createTravelLedger(trips,()=>now);
 return {ledger,trips,at(t){now=t;},begin(agent,resident={}){
  const t={agent,resident,state:'road'};trips.set(agent,t);ledger.begin(t);return t;
 },end(t,cancel=false){trips.delete(t.agent);ledger.finish(t,cancel);}};
}
test('06:00 partitions 201 minutes into 200 and 1, with a second 199 minute trip',()=>{
 const f=fixture();f.at(1240);const a=f.begin(1);
 f.at(1440);assert.equal(f.ledger.report(0).average,200);
 assert.equal(f.ledger.report().average,null);
 const b=f.begin(2,{tourist:true});f.at(1441);f.end(a);
 f.at(1639);f.end(b);
 const r=f.ledger.report();
 assert.equal(r.average,100);assert.equal(r.count,2);assert.equal(r.completed,2);
 assert.equal(a.fullTripDuration,201);assert.equal(r.longest.minutes,201);assert.equal(r.longest.overlap,1);
 assert.equal(f.ledger.report(0).active,1);assert.equal(r.byKind.tourist.minutes,199);
});
test('exact boundary completion belongs to the day with positive overlap only',()=>{
 const f=fixture();f.at(1400);const a=f.begin(1);f.at(1440);f.end(a);
 const b=f.begin(1);assert.equal(f.ledger.report(0).completed,1);
 assert.equal(f.ledger.report().count,0);assert.equal(f.ledger.report(1,false).average,null);
 f.at(1620);f.end(b);assert.equal(f.ledger.report().average,180);
 assert.equal(travelTaxRate(180),1.5);assert.equal(travelTaxRate(null),1);
});
test('multi-day jam, paused clock, restored active trip and cancellation retain elapsed time',()=>{
 const f=fixture();const a=f.begin(1,{tech:'smart'});
 f.at(4320);for(let day=0;day<3;day++)assert.equal(f.ledger.report(day).average,1440);
 f.at(4400);f.ledger.begin(a);const before=f.ledger.report();
 assert.deepEqual(before,f.ledger.report());
 const save=structuredClone({trips:f.trips,...f.ledger.capture()});
 const l=createTravelLedger(save.trips,()=>4400);l.restore(save);
 assert.deepEqual(l.report(),before);save.trips.clear();l.finish(a,true);l.finish(a,true);
 const r=l.report();assert.equal(r.count,1);assert.equal(r.cancelled,1);assert.equal(r.byKind.f1.minutes,80);
 assert.equal(a.fullTripDuration,4400);
});
test('legacy saves time only observable motion and retain pending queues',()=>{
 const f=fixture();f.at(400);
 f.trips.set(2,{state:'queued'});f.trips.set(3,{state:'road'});
 f.ledger.restore({});assert.equal(f.ledger.report().count,0);
 f.at(410);const r=f.ledger.report();
 assert.equal(r.average,10);assert.equal(r.partial,true);assert.equal(r.count,1);
});
test('same vehicle repeated trips and nonstandard save offset',()=>{
 const f=fixture();f.ledger.setOffset(480);
 for(const at of [100,200,300]){f.at(at);const t=f.begin(4);f.at(at+20);f.end(t);}
 f.at(1300);f.begin(4);f.at(1330);
 const r=f.ledger.report(0);assert.equal(r.count,4);assert.equal(r.minutes,80);
 assert.equal(f.ledger.report().minutes,10);
});
test('fast HUD totals equal detailed reports through 5000 mixed departures and arrivals',()=>{
 const f=fixture();
 for(let i=0;i<5000;i++){
  f.at(Math.floor(i/3)*2);
  const t=f.begin(i);
  if(i%2===0)f.end(t);
  if(i>50&&i%2===1)f.end(f.trips.get(i-50),i%5===0);
  if(i%19===0){
   const fast=f.ledger.report(undefined,false),full=f.ledger.report();
   for(const k of ['minutes','completed','active','cancelled','count','average'])assert.equal(fast[k],full[k],k+' at '+i);
  }
 }
});
test('12 stable resident combinations use four fixed windows and correct overnight opening',()=>{
 const pairs=new Set(),totals=[0,0,0,0];
 for(let id=1;id<=12;id++){
  const c={id,profile:profile(id),workId:2},p=planForDay(c,1),next=planForDay(c,2);
  pairs.add(p.style+'-'+p.habit);assert.equal(p.habit,next.habit);assert.equal(p.style,next.style);
  assert.equal(p.steps.length,4);
  p.steps.forEach((s,i)=>{
   assert.equal(s.until,720+i*360);assert.equal(s.deadline,540+i*360);
   assert.equal(s.deadline-s.at,[180,120,90][p.habit]);
   if(s.kind==='work')totals[i]++;
   if(!['home','work'].includes(s.kind))assert.ok(serviceWindow(s.kind,1440+s.deadline));
  });
  if(p.style===1)assert.notEqual(p.steps[0].kind,p.steps[2].kind);
  if(p.style>=2)assert.equal(p.steps[3].kind,'pub');
 }
 assert.equal(pairs.size,12);assert.deepEqual(totals,[3,6,0,0]);
 assert.ok(serviceWindow('pub',1799));assert.equal(serviceWindow('pub',1800),null);
});
