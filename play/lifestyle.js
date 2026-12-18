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
export const PLAN_VERSION=533;
export const SERVICE_HOURS={civic:[0,1440],restaurant:[360,1560],mall:[600,1440],park:[300,1380],pub:[1080,1800]};
export const SERVICE_STAY={restaurant:[40,75],mall:[60,120],park:[30,90],pub:[90,180]};
export function serviceWindow(kind,at){
 const hours=SERVICE_HOURS[kind];if(!hours)return null;
 if(kind==='civic')return{open:-Infinity,close:Infinity};
 const day=Math.floor(at/1440);
 for(const d of [day-1,day]){const open=d*1440+hours[0],close=d*1440+hours[1];if(at>=open&&at<close)return{open,close};}
 return null;
}
// R33: stable independent departure habit, four fixed six-hour slots.
export function planForDay(c,day){
 const style=c.profile.trait,habit=departureHabit(c.id);
 const offset=[0,60,90][habit],steps=[],used=new Set();
 const slots=[['work','leisure','leisure','home'],['leisure','work','leisure','home'],['home','work','leisure','leisure'],['home','leisure','leisure','leisure']][style];
 for(let i=0;i<4;i++){
  const start=360+i*360,at=start+offset,deadline=start+180,until=start+360;
  let kind=slots[i];
  if(kind==='leisure'){
   const allowed=(i===3?['pub','restaurant','park','mall']:['restaurant','park','mall']).filter(k=>serviceWindow(k,day*1440+deadline));
   const fresh=allowed.filter(k=>!used.has(k)),choices=fresh.length?fresh:allowed;
   kind=choices.length?choices[Math.floor(habitRandom(c.id,day,100+i)*choices.length)]:'home';
   used.add(kind);
  }
  steps.push({kind,at,deadline,until,expires:until,fixedSlot:true,workId:kind==='work'?c.workId:undefined});
 }
 const work=steps.find(s=>s.kind==='work');
 return {version:PLAN_VERSION,leave:work?.at,end:work?.until,token:PLAN_VERSION+':'+day,day,style,lifestyle:['work','social','relax','wealthy'][style],habit,works:style!==3,workId:c.workId,steps};
}
