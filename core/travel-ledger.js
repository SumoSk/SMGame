// All times are simulation minutes relative to the save's start.
// A day owns only its positive intersection with a trip, including cancellations.
const DAY=1440, EPS=1e-7;
const empty=()=>({minutes:0,count:0,completed:0,cancelled:0,active:0});
const kindOf=t=>t.resident?.tourist?'tourist':t.resident?.tech?'f1':'resident';
const mean=a=>a.count?a.minutes/a.count:null;
function add(a,duration,outcome){
 a.minutes+=duration;a.count++;a[outcome]++;
}
function include(a,t,duration,outcome,full){
 add(a,duration,outcome);
 const kind=kindOf(t);
 add(a.byKind[kind]??=empty(),duration,outcome);
 if(!a.longest||full>a.longest.minutes){
  a.longest={agent:t.agent,cityId:t.resident?.cityId,kind,minutes:full,overlap:duration,outcome,partial:!!t.travelPartial};
 }
 if(t.travelPartial)a.partial=true;
}
function copy(source){
 const a={...empty(),...source,byKind:{}};
 for(const [k,v] of Object.entries(source?.byKind||{}))a.byKind[k]={...v};
 return a;
}
export function createTravelLedger(trips,clock){
 let offset=360,live=null;
 const days=new Map();
 const boundary=day=>day*DAY+360-offset;
 const dayOf=t=>Math.floor((t+offset-360+EPS)/DAY);
 function index(t,sign){
  if(!live||!Number.isFinite(t.travelStartedAt))return;
  const start=Math.max(live.start,t.travelStartedAt);
  live.count+=sign;live.starts+=sign*(start-live.start);
  if(start>live.latest){live.latest=start;live.fresh=0;}
  if(start===live.latest)live.fresh+=sign;
  if(!live.count)live.starts=0;
 }
 function begin(t){
  if(Number.isFinite(t.travelStartedAt))return;
  t.travelStartedAt=clock();
  index(t,1);
 }
 function finish(t,cancelled=false){
  if(!Number.isFinite(t.travelStartedAt)||t.travelRecorded)return;
  index(t,-1);
  t.travelRecorded=true;
  const end=t.travelEndedAt=clock(),start=t.travelStartedAt;
  t.fullTripDuration=Math.max(0,end-start);
  const last=dayOf(end);
  for(let day=Math.max(dayOf(start),last-30);day<=last;day++){
   const stop=Math.min(end,boundary(day+1)),duration=stop-Math.max(start,boundary(day));
   if(duration<=EPS)continue;
   const a=days.get(day)||{...empty(),byKind:{}};
   const outcome=end>stop+EPS?'active':cancelled?'cancelled':'completed';
   include(a,t,duration,outcome,stop-start);
   days.set(day,a);
  }
  if(days.size>31)for(const d of days.keys())if(d<last-30)days.delete(d);
 }
 function report(day=dayOf(clock()),detail=true){
  const start=boundary(day),end=Math.min(clock(),boundary(day+1));
  const fast=!detail&&day===dayOf(clock());
  const a=fast?{...empty(),...days.get(day)}:copy(days.get(day));
  if(fast){
   // One rebuild per rollover or restore. Starts at the current tick have zero weight.
   if(live?.day!==day){
    live={day,start,count:0,starts:0,latest:start,fresh:0};
    for(const t of trips.values())index(t,1);
   }
   const count=live.count-(end<=live.latest+EPS?live.fresh:0);
   a.active+=count;a.count+=count;
   if(count)a.minutes+=Math.max(0,live.count*(end-start)-live.starts);
   delete a.byKind;delete a.longest;
  }else{
   for(const t of trips.values()){
    const from=t.travelStartedAt;
    if(!Number.isFinite(from))continue;
    const duration=end-Math.max(start,from);
    if(duration>EPS)include(a,t,duration,'active',end-from);
   }
   for(const v of Object.values(a.byKind))v.average=mean(v);
  }
  a.average=mean(a);
  return a;
 }
 function restore(s){
  days.clear();live=null;offset=s.travelOffset??360;
  for(const [k,v] of s.travelDays??[])days.set(k,copy(v));
  // R32 did not save departure times. Start at load and mark incomplete samples.
  for(const t of trips.values())if((t.state!=='queued'||t.resident?.gateEntry)&&!Number.isFinite(t.travelStartedAt)){
   t.travelStartedAt=clock();t.travelPartial=true;
  }
 }
 return {begin,finish,report,restore,setOffset(v){offset=v;live=null;},
  capture:()=>({travelOffset:offset,travelDays:days})};
}
