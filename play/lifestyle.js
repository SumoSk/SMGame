import {CATALOG} from '../core/catalog.js';
export function habitRandom(id,day,salt=0){
 let n=Math.imul((id|0)^0x6c8e9cf5,1597334677)^Math.imul((day|0)+11,3812015801)^Math.imul((salt|0)+29,1103515245);
 n=Math.imul(n^n>>>16,2246822507);n=Math.imul(n^n>>>13,3266489909);
 return((n^n>>>16)>>>0)/4294967296;
}
export function profile(i){
 const trait=i%4,early=habitRandom(i,0,9),shift=habitRandom(i,0,4);
 return{trait,leave:Math.round(395+early*140+(trait===2?35:0)),
  end:Math.round(1000+shift*155+(trait===2?30:0)),
  leisure:trait===0?['restaurant',null,'park',null][Math.floor(i/4)%4]:
   ['restaurant','mall',trait===1?'mall':'pub','park'][Math.floor(i/4)%4]};
}

// Lifestyle weights are weekday targets, conditioned on real employment and
// compatible shifts. They are never vehicle quotas or permanent citizen classes.
const LIFESTYLES=[
 ['regular','พนักงานทั่วไป',17],['early','คนทำงานเช้า',10],
 ['late','คนทำงานสาย',8],['night','คนทำงานกะค่ำ',5],
 ['food','สายทำงานและกิน',12],['social','สายทำงานและเที่ยว',9],
 ['flex','สายชีวิตยืดหยุ่น',8],['homebody','สายติดบ้าน',7],
 ['relax','สายพักผ่อน',7],['shopping','สายช็อปและใช้เงิน',6],
 ['nightlife','สายเที่ยวกลางคืน',6],['irregular','สายไม่มีตารางแน่นอน',5]
].map(([id,name,weight])=>({id,name,weight}));
export const SERVICE_HOURS={civic:[0,1440],restaurant:[360,1560],mall:[600,1440],park:[300,1380],pub:[1080,1620]};
export const SERVICE_STAY={restaurant:[40,75],mall:[60,120],park:[30,90],pub:[90,180]};
export function serviceWindow(kind,at){
 const hours=SERVICE_HOURS[kind];if(!hours)return null;
 if(kind==='civic')return{open:-Infinity,close:Infinity};
 const day=Math.floor(at/1440);
 for(const d of [day-1,day]){const open=d*1440+hours[0],close=d*1440+hours[1];if(at>=open&&at<close)return{open,close};}
 return null;
}
function weightedLifestyle(c,day,ids,salt){
 const r=ensureRoutine(c),weights=ids.map(i=>{
  let w=LIFESTYLES[i].weight;
  if(i===r.affinity)w*=2;
  if(c.profile.trait===0&&i===0)w*=1.7;
  // Trait 1: easygoing food, shopping and recreation.
  if(c.profile.trait===1&&[4,8,9].includes(i))w*=1.6;
  // Trait 2: partygoer prioritizes social and late-night outings without
  // replacing the citizen's job or forcing any particular trip.
  if(c.profile.trait===2&&i===5)w*=2;
  if(c.profile.trait===2&&i===10)w*=2.8;
  if(c.profile.trait===3&&i===9)w*=1.8;
  if(i===7)w*=1.5-r.sociability;
  return w;
 });
 let n=habitRandom(c.id,day,salt)*weights.reduce((a,b)=>a+b,0);
 for(let k=0;k<ids.length;k++){n-=weights[k];if(n<0)return ids[k];}return ids[ids.length-1];
}
function ensureRoutine(c){
 if(!c.routine)c.routine={seed:c.id,advance:0,lateStreak:0,earlyStreak:0,
  postPreference:Math.floor(habitRandom(c.id,0,33)*4),sociability:habitRandom(c.id,0,34),
  weekdayShift:Math.round((habitRandom(c.id,0,35)-.5)*24)};
 const r=c.routine;
 if(!Number.isFinite(r.advance))r.advance=0;
 if(!Number.isFinite(r.punctuality))r.punctuality=habitRandom(c.id,0,36);
 if(!Number.isFinite(r.trafficTolerance))r.trafficTolerance=habitRandom(c.id,0,37);
 if(!Number.isFinite(r.affinity)){
  let n=habitRandom(c.id,0,38)*100;r.affinity=11;
  for(let i=0;i<LIFESTYLES.length;i++){n-=LIFESTYLES[i].weight;if(n<0){r.affinity=i;break;}}
 }
 if(r.preferences){delete r.preferences.casino;delete r.preferences.shop;}
 if(c.profile.leisure==='shop')c.profile.leisure='mall';if(c.profile.leisure==='casino')c.profile.leisure='pub';
 if(!r.preferences)r.preferences=Object.fromEntries(Object.keys(SERVICE_STAY).map((k,i)=>[k,.2+habitRandom(c.id,0,40+i)+(c.profile.leisure===k?1:0)]));
 return r;
}
// Derive a preference boost from the permanent personality rather than
// modifying stored preferences: old city saves receive the new behavior too.
function citizenServicePreference(c,kind){
 const base=ensureRoutine(c).preferences?.[kind]||.3;
 if(c.profile?.trait===2&&kind==='pub')return base*2.6;
 if(c.profile?.trait===1&&kind==='mall')return base*1.4;
 if(c.profile?.trait===1&&kind==='restaurant')return base*1.2;
 return base;
}
function workRoutine(c){
 const b=c.job;if(!b||!CATALOG[b.key])return null;const kind=CATALOG[b.key].kind;
 const slot=(c.slot??c.id)%3;
 if(kind==='factory'){
  const start=[60,540,1020][slot];return{kind,shift:slot===0||slot===2?3:0,leave:start-65,end:start+480,open:0,close:2880};
 }
 if(kind==='pub')return{kind,shift:3,leave:1015,end:1620,open:960,close:1740};
 if(!SERVICE_HOURS[kind])return null;
 const starts=kind==='park'?[300,720,1080]:kind==='mall'?[600,900,1140]:kind==='restaurant'?[360,840,1200]:[420,780,1080];
 const start=starts[slot],end=Math.min(SERVICE_HOURS[kind][1],start+480);
 return{kind,shift:slot===2?2:0,leave:start-65,end,open:SERVICE_HOURS[kind][0]-60,close:SERVICE_HOURS[kind][1]};
}
// Regular weekly days off: stable per person, never rerolled every morning.
function worksOnDay(c,day,w=workRoutine(c)){
 if(c.profile.trait===3||!w||c.movingOut)return false;
 if(Number.isFinite(c.arrivedAt)&&Math.floor(c.arrivedAt/1440)===day&&c.arrivedAt%1440>w.leave+65)return false;
 const weekday=((day%7)+7)%7;
 const off=(w.kind==='factory'?c.id%7:c.id%5),second=(off+3)%7;
 return weekday!==off&&weekday!==second;
}


const RESIDENT_TRAVEL_MINUTES=180;
const MIN_DAILY_ACTIVITY_GAP=180;
function spacedDailyActivities(c,day,steps,works,style){
 const wishes=steps.filter(s=>SERVICE_STAY[s.kind]).map(s=>s.kind);
 const lastHome=[...steps].reverse().find(s=>s.kind==='home')||{kind:'home'};
 const pick=(slot,at,previous=null)=>{
  const kinds=Object.keys(SERVICE_STAY).filter(kind=>{
   const window=serviceWindow(kind,day*1440+at+50);
   return window&&window.close>=day*1440+at+50+SERVICE_STAY[kind][0];
  });
  if(!kinds.length)return{kind:'home',at,rest:60,expires:at+180};
  const choices=kinds;
  const weights=choices.map(kind=>citizenServicePreference(c,kind)*(wishes.includes(kind)?3:1)*(kind===previous?.kind?.3:1));
  let roll=habitRandom(c.id,day,160+slot)*weights.reduce((sum,w)=>sum+w,0),kind=choices.at(-1);
  for(let i=0;i<choices.length;i++){roll-=weights[i];if(roll<0){kind=choices[i];break;}}
  const [min,max]=SERVICE_STAY[kind];
  const duration=Math.round(min+habitRandom(c.id,day,170+slot)*(Math.min(max,115)-min));
  return{kind,at,duration,expires:at+Math.max(260,duration+155)};
 };
 if(works){
  const firstWork=steps.find(s=>s.kind==='work'&&!s.resume);
  // Spacing collapses lunch/resume outings into one shift; retain its real end.
  const work=firstWork?{...firstWork,until:Math.max(...steps.filter(s=>s.kind==='work').map(s=>s.until))}:null;
  if(work){
   // Late/night shifts cannot fit two outings after work and still get home
   // before the next 06:00 boundary. Put the outings before that shift.
   if(work.until>1320&&work.at>=720){
    const firstAt=Math.max(360,Math.min(540,work.at-420));
    const secondAt=Math.max(firstAt+MIN_DAILY_ACTIVITY_GAP,work.at-220);
    const first=pick(0,firstAt),second=pick(1,secondAt,first);
    return[first,second,{...work},{...lastHome,at:Math.max(work.until+25,work.at+MIN_DAILY_ACTIVITY_GAP),sleep:true}];
   }
   const firstAt=Math.max(work.until+25,work.at+MIN_DAILY_ACTIVITY_GAP);
   const secondAt=firstAt+195,first=pick(0,firstAt),second=pick(1,secondAt,first);
   return[{...work},first,second,{...lastHome,at:secondAt+200,sleep:true}];
  }
 }
 const routine=ensureRoutine(c);
 const rested=(routine.lastHomeAt??day*1440)+360-day*1440;
 const start=Math.max(480,Math.min(840,rested),style===10||style===11?740:480+Math.round(habitRandom(c.id,day,181)*170));
 const gap=195+Math.round(habitRandom(c.id,day,182)*35);
 const first=pick(0,start),second=pick(1,start+gap,first),third=pick(2,start+gap*2,second);
 return[first,second,third,{...lastHome,at:start+gap*3,sleep:true}];
}
export function planForDay(c,day){
 const r=ensureRoutine(c),w=workRoutine(c),weekday=((day%7)+7)%7,weekend=weekday>=5,works=worksOnDay(c,day,w);
 const random=s=>habitRandom(c.id,day,s),pick=(lo,hi,s)=>Math.round(lo+random(s)*(hi-lo));
 const style=works?(w.shift===3?3:weightedLifestyle(c,day,[0,1,2,4,5,6],55)):weightedLifestyle(c,day,[7,8,9,10,11],55);
 const steps=[],add=(kind,at,extra={})=>steps.push({kind,at,...extra});
 const prefer=(salt,allow=Object.keys(SERVICE_STAY))=>{
  let n=random(salt)*allow.reduce((sum,k)=>sum+citizenServicePreference(c,k),0);
  for(const k of allow){n-=citizenServicePreference(c,k);if(n<0)return k;}return allow[0];
 };
 const commuteMinutes=RESIDENT_TRAVEL_MINUTES;
 const workArrival=works?w.leave+65:null,end=works?w.end:null;
 const leave=works?Math.round(workArrival-commuteMinutes-r.advance-random(17)*(8+(1-r.punctuality)*16)):null;
 const nextW=workRoutine(c),nextWorks=worksOnDay(c,day+1,nextW);
 const finishBy=nextWorks?Math.min(1620,1440+nextW.leave+65-commuteMinutes-360):1620;
 const service=(kind,at,salt,limit=finishBy)=>{
  const hours=SERVICE_HOURS[kind],range=SERVICE_STAY[kind];if(!hours||!range)return;
  // Services are constrained by real operating hours.
  if(at>=limit-25)return;
  const duration=pick(range[0],range[1],salt);
  add(kind,at,{duration,expires:Math.min(limit,at+Math.max(180,duration+100))});
 };
 const home=(at,rest,sleep=false)=>add('home',at,{...(rest?{rest}:{}),sleep});
 if(works){
  if(leave>480&&random(61)<.55)service('restaurant',Math.max(360,leave-85),62,leave-5);
  add('work',leave,{until:end,deadline:workArrival,workId:c.workId});
  if(style===4&&workArrival<660&&end>900){
   const lunch=pick(690,780,63);steps[steps.length-1].until=lunch;
   add('restaurant',lunch,{duration:pick(40,50,64),expires:lunch+120,lunch:true});
   add('work',lunch+75,{until:end,deadline:lunch+150,workId:c.workId,resume:true});
  }
  const after=end+pick(3,40,65),dayWorker=end<=1260;
  // Most day workers have more than one destination after their shift.
  if(after<finishBy-60){
   service('restaurant',after,66);
   service(prefer(68,after>=1440?['restaurant','pub']:['mall','park']),after+90,69);
   if(dayWorker&&random(70)<.8&&finishBy>1320){
    home(after+150,pick(35,70,71));
    service(prefer(72,['restaurant','pub']),Math.max(1200,after+210),73);
    if((weekday===4||weekday===5)&&random(74)<.45)service(prefer(75,['pub','restaurant']),Math.max(1320,after+290),76);
   }
  }
  home(after,undefined,true);
 }else{
  const start=Math.max(540,Math.round((r.lastHomeAt||day*1440)+360-day*1440),pick(540,590,80));
  {
   service(prefer(85,['restaurant','mall','park']),start,86);
   service(prefer(87,['mall','restaurant','park']),Math.max(610,start+75),88);
   service('restaurant',Math.max(720,start+170),89);
   home(start+240,pick(45,85,90));
   service(prefer(91,['mall','park','restaurant']),start+pick(270,330,92),93);
   service('restaurant',pick(1080,1170,94),95);
   if(style===10||random(96)<(weekend?.9:.7)){
    home(1170,pick(35,65,97));service(prefer(98,['pub','restaurant']),pick(1230,1350,99),100);
   }
   home(1260,undefined,true);
  }
 }
 // Every itinerary has at least four real destinations, including home.
// Keep the final home trip last; no same-building synthetic work score.
while(steps.length<4){
 const final=steps.pop(),last=steps.at(-1),at=Math.max(last?.at||600,last?.until||0)+(last?.duration||0)+90;
 const kinds=Object.keys(SERVICE_STAY).filter(k=>serviceWindow(k,day*1440+at));
 const kind=prefer(150+steps.length,kinds.length?kinds:['restaurant']);
 steps.push({kind,at,duration:pick(...SERVICE_STAY[kind],155+steps.length),expires:at+240});
 steps.push({...final,at:at+150});
}
 // Readiness is based on actual arrival, not a teleport to the next timetable slot.
 let cursor=0;for(const step of steps){step.estimatedAt=Math.max(step.at,cursor);cursor=step.kind==='work'?Math.max(step.estimatedAt,step.until):step.estimatedAt+(step.duration||step.rest||0)+15;}
 return estimatePlanTravel(c,{version:500,token:'500:'+day,day,works,weekend,lifestyle:LIFESTYLES[style].id,style,leave,end,postDelay:10,
  desiredArrival:workArrival,workId:c.workId,kind:steps.find(s=>SERVICE_STAY[s.kind])?.kind,
  leisureStart:steps.find(s=>SERVICE_STAY[s.kind])?.at??600,leisureEnd:finishBy,steps:spacedDailyActivities(c,day,steps,works,style)});
}


function estimatePlanTravel(c,plan){
 let cursor=-Infinity,prev=-Infinity;
 for(const step of plan.steps){
   step.at=Math.max(step.at,cursor,prev+MIN_DAILY_ACTIVITY_GAP);
   prev=step.at;
   if(step.kind!=='work')step.deadline=step.at+RESIDENT_TRAVEL_MINUTES;
   cursor=Math.max(step.until||0,step.at+RESIDENT_TRAVEL_MINUTES+(step.duration||step.rest||0));
 }
 return plan;
}
