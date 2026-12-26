import {labCurveControls,labRoundaboutArcs,edgeCurve} from './roads.js?v=r44.19';
import {buildArcTable,evalCurve} from '../core/math-curves.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {lotRect} from './lot-access.js?v=r44.19';
import {coast} from './phuket-coast.js?v=r44.19';

export const retiredKind=kind=>['hotel','office','shop','casino'].includes(kind);
export const RATES={small:[50,.5],medium:[150,1],large:[600,5]};
export const CHAINS={};
for(const t of Object.values(CATALOG))(CHAINS[t.kind]??=[]).push(t.key);
export const money=n=>'฿'+Number(n).toLocaleString('en-US',{maximumFractionDigits:1});
export const sheet=(x,y)=>Math.floor(x/25)+':'+Math.floor(y/25);
export const landPrice=()=>200000;
export const dayAt=t=>Math.floor((t-360)/1440);
export const score=d=>d.total?100*d.ontime/d.total:null;
// Independent diagnostic counters; legacy totals cannot identify dispatched failures.
export const newDiagnostics=()=>({ontime:0,late:0,failed:0,ready:0,missing:0,full:0,dispatchRejected:0,scheduleMissed:0,closed:0,interrupted:0});
export function performanceBreakdown(day){
 const x=day?.diagnostics||newDiagnostics();
 const trips=x.ontime+x.late+x.failed,arrived=x.ontime+x.late,checks=x.ready+x.missing+x.full;
 return {...x,trips,arrived,checks,traffic:trips?100*x.ontime/trips:null,
  arrival:trips?100*arrived/trips:null,readiness:checks?100*x.ready/checks:null,satisfaction:day?score(day):null};
}
export const clock=t=>[Math.floor(t/60)%24,Math.floor(t)%60].map(x=>String(x).padStart(2,'0')).join(':');
export const labels={power:'ไฟฟ้า',water:'ประปา',waste:'ขยะ',home:'บ้าน',work:'ที่ทำงาน',office:'สำนักงาน',factory:'โรงงาน',shop:'ร้านค้า',hotel:'โรงแรม',restaurant:'ร้านอาหาร',mall:'ห้าง',park:'สวน',pub:'ผับ',casino:'คาสิโน'};
export function quota(key,d){
 if(!CATALOG[key]||retiredKind(CATALOG[key].kind))return {cost:0,remaining:0,requires:''};
 const t=CATALOG[key],chain=CHAINS[t.kind],i=chain.indexOf(key);
 if(t.utility&&!d.roadLab)return {cost:t.cost,remaining:Infinity,requires:""};
 if(d.roadLab===true)return {cost:0,remaining:Infinity,requires:''};
 return {cost:key==='home_mahanakhon'&&d.freeTower>0?0:t.cost,
   remaining:i?d.quota[key]||0:Infinity,requires:i?CATALOG[chain[i-1]].name:''};
}
export function sheetsFor(rect){
 const ids=[];
 for(let x=Math.floor(rect.x/25);x<=Math.floor((rect.x+rect.width-.0001)/25);x++)
  for(let y=Math.floor(rect.y/25);y<=Math.floor((rect.y+rect.height-.0001)/25);y++)ids.push(x+':'+y);
 return ids;
}
// Same 5-cell sample grid as SMGame. Resolve shoreline crossings once,
// including western tiles with negative coordinates. Never mark pure water.
let plots;
export function landPlots(){
 if(plots)return plots;
 const ys=coast.map(p=>p[1]),last=Math.max(...ys);
 const spans=coast.map(([ax,ay],i)=>{
  const [bx,by]=coast[(i+coast.length-1)%coast.length];
  return {ax,ay,bx,by,min:Math.min(ay,by),max:Math.max(ay,by)};
 });
 const ids=new Set();
 for(let y=Math.floor(Math.min(...ys)/5)*5+2;y<=last;y+=5){
  const cuts=[];
  for(const e of spans)if(y>=e.min&&y<e.max)cuts.push(e.ax+(e.bx-e.ax)*(y-e.ay)/(e.by-e.ay));
  cuts.sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i+=2){
   for(let x=Math.ceil((cuts[i-1]-2)/5)*5+2;x<cuts[i];x=(Math.floor(x/25)+1)*25+2)ids.add(sheet(x,y));
  }
 }
 return plots=ids;
}
export function landAvailable(id,opened){
 return !opened.has(id)&&landPlots().has(id);
}
export function roadPlot(a,b){
 return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x)+.001,height:Math.abs(a.y-b.y)+.001};
}
// Rebuild the drawn path for both the preview and the worker. Charge the
// actual centreline and check each crossed parcel, including the bend.
function groundQuote(road,d){
 const {a,b,type,bend,length}=road;
 if(!(Object.hasOwn(RATES,type)||type==='oneway')||!Number.isFinite(length)||!Number.isFinite(bend)||
    ![a?.x,a?.y,b?.x,b?.y].every(Number.isFinite)||a.elevation||b.elevation||road.extra||
    (bend===2?type!=='oneway':Math.abs(bend)>.5||Math.hypot(b.x-a.x,b.y-a.y)>240))return {error:'ข้อมูลถนนไม่ถูกต้อง'};
 const paths=bend===2?labRoundaboutArcs(a,b):[{a,b,controlPoints:bend?labCurveControls(a,b,bend):null}];
 let total=0;
 for(const part of paths){
  const c=edgeCurve(part,part.a,part.b);
  if(!Number.isFinite(c.length)||c.length<3||c.length>240)return {error:'ความยาวถนนไม่ถูกต้อง'};
  total+=c.length;
  const n=Math.ceil(c.length*2);
  for(let i=0;i<=n;i++){
   const p=evalCurve(c,c.length*i/n,{});
   if(!d.opened.has(sheet(p.x,p.y)))return {error:'อยู่นอกเขตเมือง · เปิดเมนูที่ดินเพื่อซื้อพื้นที่'};
  }
 }
 if(!paths.length||Math.abs(total-length)>1e-6)return {error:'ความยาวถนนไม่ถูกต้อง'};
 const cost=Math.ceil(total*RATES[type==='oneway'?'small':type][0]-1e-8);
 return cost>d.money?{error:'เงินไม่พอ · ต้องใช้ '+money(cost)}:{cost};
}
export function quote(action,d){
 if(!action)return {cost:0};
 const {lot,road,move}=action;
 let cost=0,rect;
 if(d.roadLab===true){if(road&&(!(Object.hasOwn(RATES,road.type)||road.type==='oneway')||!Number.isFinite(road.length)||road.length<=0||![road.a?.x,road.a?.y,road.b?.x,road.b?.y].every(Number.isFinite)))return {error:'ข้อมูลถนนไม่ถูกต้อง'};if((lot||move)&&(!CATALOG[(lot||move).key]||retiredKind(CATALOG[(lot||move).key].kind)))return {error:'อาคารไม่ถูกต้อง'};return {cost:0};}
 if(move){
  if(!CATALOG[move.key]||retiredKind(CATALOG[move.key].kind))return {error:'ไม่สามารถย้ายอาคารนี้'};
  rect=lotRect(move);
 }else if(lot){
  if(!CATALOG[lot.key]||retiredKind(CATALOG[lot.key].kind))return {error:'ยกเลิกอาคารประเภทนี้แล้ว'};
  const q=quota(lot.key,d);
  if(!q.remaining)return {error:'สร้าง'+q.requires+' อีก 1 หลังเพื่อปลดล็อก'};
  cost=q.cost;rect=lotRect(lot);
 }else if(road){
  if(road.bend!==undefined)return groundQuote(road,d);
  if(!Object.hasOwn(RATES,road.type)||!Number.isSafeInteger(road.length)||road.length<=0||
     ![road.a?.x,road.a?.y,road.b?.x,road.b?.y].every(Number.isFinite)||
     (road.a.x!==road.b.x&&road.a.y!==road.b.y)||road.length>Math.abs(road.a.x-road.b.x)+Math.abs(road.a.y-road.b.y))
   return {error:'ข้อมูลถนนไม่ถูกต้อง'};
  cost=road.length*RATES[road.type][0];rect=roadPlot(road.a,road.b);
  if(road.extra){
   const extra=road.extra;
   if(!Object.hasOwn(RATES,extra.type)||!Number.isInteger(extra.length)||extra.length<1||extra.length>2||
      ![extra.a?.x,extra.a?.y,extra.b?.x,extra.b?.y].every(Number.isFinite)||
      (extra.a.x!==extra.b.x&&extra.a.y!==extra.b.y)||extra.length!==Math.abs(extra.a.x-extra.b.x)+Math.abs(extra.a.y-extra.b.y))return {error:'จุดเชื่อมถนนไม่ถูกต้อง'};
   if(sheetsFor(roadPlot(extra.a,extra.b)).some(id=>!d.opened.has(id)))return {error:'อยู่นอกเขตเมือง · เปิดเมนูที่ดินเพื่อซื้อพื้นที่'};
   cost+=extra.length*RATES[extra.type][0];
  }
 }
 if(rect&&sheetsFor(rect).some(id=>!d.opened.has(id)))return {error:'อยู่นอกเขตเมือง · เปิดเมนูที่ดินเพื่อซื้อพื้นที่'};
 if(cost>0&&cost>d.money)return {error:'เงินไม่พอ · ต้องใช้ '+money(cost)};
 return {cost};
}
export function roadInfo(map){
 const nodes=new Map(map.nodes.map(n=>[n.id,n]));
 let upkeep=0,length=0;
 const opened=new Set();
 for(const e of map.edges){
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
  const c=e.controlPoints;
  let size=c?buildArcTable(a.x,a.y,c.c1x,c.c1y,c.c2x,c.c2y,b.x,b.y,64).length:Math.hypot(a.x-b.x,a.y-b.y);
  if(!c&&a.x===195&&b.x===195)size-=Math.max(0,Math.min(Math.max(a.y,b.y),55)-Math.max(Math.min(a.y,b.y),-8));
  length+=size;upkeep+=size*(e.roadType==='oneway'?.5:RATES[e.roadType][1]);
  for(const id of sheetsFor(roadPlot(a,b)))opened.add(id);
 }
 return {upkeep,length,opened};
}
export function newLedger(map,start=360){
 const info=roadInfo(map),opened=new Set(),quota={},counts={};
 // Center six free sheets on the actual LAB landfall. Preserve all legacy builds.
 for(let x=7;x<=8;x++)for(let y=1;y<=3;y++)opened.add(x+':'+y);
 // Twelve screenshot-marked neighbouring land sheets; never open water-only plots.
 for(const id of ['6:0','6:1','6:2','6:3','6:4','7:4','8:4','9:3','9:2','9:1','8:0','9:4'])if(landPlots().has(id))opened.add(id);
 for(const id of info.opened)opened.add(id);
 for(const lot of map.lots){
  for(const id of sheetsFor(lotRect(lot)))opened.add(id);
  counts[lot.key]=(counts[lot.key]||0)+1;
 }
 for(const chain of Object.values(CHAINS))for(let i=1;i<chain.length;i++)
  quota[chain[i]]=Math.max(0,(counts[chain[i-1]]||0)-(counts[chain[i]]||0));
 if(map.roadLab===true)for(const id of landPlots())opened.add(id);
 return {version:1,roadLab:map.roadLab===true,money:map.roadLab===true?1000000000:2000000,quota,opened,purchased:0,roadUpkeep:info.upkeep,
  freeTower:0,ai:0,cars:0,level:1,peak:0,gifts:[],start,now:start,official:100,factor:1,
  current:{...newDay(start),openingMoney:map.roadLab===true?1000000000:2000000},history:[],news:[],issues:new Map(),people:new Map(),nextId:1};
}
export function newDay(t){
 return {day:dayAt(t),total:0,ontime:0,late:0,missed:0,unavailable:0,bonus:0,tourism:0,spent:0,visits:0,populationIn:0,populationOut:0,touristsIn:0,touristsOut:0,tripsStarted:0,tripsArrived:0,byKind:{},overdue:false,diagnostics:newDiagnostics()};
}
export function purchase(d,a){
 const q=quote(a,d);if(q.error)return q;
 if(a?.lot){
  const key=a.lot.key,chain=CHAINS[CATALOG[key].kind],i=chain.indexOf(key);
  if(i&&!CATALOG[key].utility&&d.roadLab!==true)d.quota[key]--;
  if(key==='home_mahanakhon'&&d.freeTower)d.freeTower--;
  if(chain[i+1])d.quota[chain[i+1]]=(d.quota[chain[i+1]]||0)+1;
 }
 d.money-=q.cost;d.current.spent+=q.cost;
 if(a?.upkeep!=null)d.roadUpkeep=a.upkeep;
 return q;
}
