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

export const styles=['สายทำงาน','สายสังคม','สายพักผ่อน','บ้านรวย'];
export const habits=['ขยัน','ชิล ๆ','สายรวย'];
export const departureHabit=id=>Math.floor(id/4)%3;
export const PLAN_VERSION=534;
export const SERVICE_HOURS={civic:[0,1440],restaurant:[360,1560],mall:[600,1440],park:[300,1380],pub:[1080,1800]};
export const SERVICE_STAY={restaurant:[40,75],mall:[60,120],park:[30,90],pub:[90,180]};
export function serviceWindow(kind,at){
 const hours=SERVICE_HOURS[kind];if(!hours)return null;
 if(kind==='civic')return{open:-Infinity,close:Infinity};
 const day=Math.floor(at/1440);
 for(const d of [day-1,day]){const open=d*1440+hours[0],close=d*1440+hours[1];if(at>=open&&at<close)return{open,close};}
 return null;
}
// Each resident keeps their own daily start. The city ledger still resets at 06:00.
export const SLOT_MINUTES=180,TRAVEL_MINUTES=120;
export function planForDay(c,day){
 const style=c.profile.trait,habit=departureHabit(c.id);
 const first=360+[0,60,90][habit],steps=[],used=new Set();
 const workIndex=[0,2,3,-1][style];
 for(let i=0;i<8;i++){
  const at=first+i*SLOT_MINUTES,deadline=at+TRAVEL_MINUTES,until=at+SLOT_MINUTES;
  let kind=i===7?'home':i===workIndex?'work':'leisure';
  if(kind==='leisure'){
   const allowed=['restaurant','park','mall','pub'].filter(k=>{
    const win=serviceWindow(k,day*1440+at);
    return win&&win.close>=day*1440+until;
   });
   let choices=allowed.filter(k=>!used.has(k));
   if(!choices.length){used.clear();choices=allowed;}
   const varied=choices.filter(k=>k!==steps.at(-1)?.kind);
   if(varied.length)choices=varied;
   kind=choices.length?choices[Math.floor(habitRandom(c.id,day,100+i)*choices.length)]:'home';
   used.add(kind);
  }
  steps.push({kind,at,deadline,until,expires:until,fixedSlot:true,workId:kind==='work'?c.workId:undefined});
 }
 const work=steps.find(s=>s.kind==='work');
 return {version:PLAN_VERSION,leave:work?.at,end:work?.until,token:PLAN_VERSION+':'+day,day,style,lifestyle:['work','social','relax','wealthy'][style],habit,works:style!==3,workId:c.workId,steps};
}
