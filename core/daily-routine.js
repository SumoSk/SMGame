/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-25bb855d736e9b2f */
// SM CITY-inspired resident timetable. One simulation second is one game minute.
// Day plans are deterministic, and a trip advances only on actual parking arrival.
export const DAY_START=480;
export const SERVICE_KINDS=['restaurant','shop','mall','park','pub','casino'];
const hash=(a,b,c=0)=>{let n=Math.imul(a+1,0x9e3779b1)^Math.imul(b+7,0x85ebca6b)^Math.imul(c+11,0xc2b2ae35);n^=n>>>16;return (n>>>0)/4294967296;};
export function dailyPlan(home,index,day){
 const random=k=>hash(home,index+day*31,k),weekend=day%7>=5,works=!weekend||random(1)<.25;
 const leave=works?360+Math.floor(random(2)*240):540+Math.floor(random(2)*240);
 const end=works?Math.min(1260,leave+540+Math.floor(random(3)*90)):leave;
 const leisure=['shop','mall','park','pub','casino'][Math.floor(random(4)*5)];
 const serviceAt=Math.max(leave+60,end+5);
 return {day,works,leave,end,steps:works?[{kind:'work',at:leave,until:end},{kind:'restaurant',at:serviceAt,stay:35},{kind:leisure,at:serviceAt+45,stay:45},{kind:'home',at:serviceAt+90}]:[{kind:'restaurant',at:leave,stay:35},{kind:leisure,at:leave+45,stay:55},{kind:'home',at:leave+110}]};
}
export function activityTargets(step,lots,kind,home){
 if(step.kind==='home')return lots.filter(f=>f.id===home);
 if(step.kind==='work')return lots.filter(f=>['office','factory'].includes(kind(f)));
 if(step.kind==='restaurant')return lots.filter(f=>kind(f)==='restaurant');
 const exact=lots.filter(f=>kind(f)===step.kind);return exact.length?exact:lots.filter(f=>SERVICE_KINDS.includes(kind(f)));
}
